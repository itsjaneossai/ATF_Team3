const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieSession = require('cookie-session');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');
const { DATABASE_URL, SESSION_SECRET } = process.env;
if (!DATABASE_URL || !SESSION_SECRET) { console.error('DATABASE_URL and SESSION_SECRET must be set'); process.exit(1); }
const pool = new Pool({ connectionString: DATABASE_URL });
const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(cookieSession({ name: 'sid', keys: [SESSION_SECRET], httpOnly: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 }));
const clean = (v) => (typeof v === 'string' ? v.trim() : '');
const fail = (res, code, error) => res.status(code).json({ error });
const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const uid = (req) => req.session.userId;
const UUID = /^[0-9a-f-]{36}$/i;
app.param('id', (req, res, next, id) => UUID.test(id) ? next() : fail(res, 404, 'Not found.'));
app.get('/health', (req, res) => res.send('ok'));
app.use(express.static(path.join(__dirname, 'public')));
app.post('/api/signup', wrap(async (req, res) => {
  const email = clean(req.body.email).toLowerCase(); const password = req.body.password;
  if (!email || !password) return fail(res, 400, 'Please fill in both fields.');
  if (email.length > 254 || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return fail(res, 400, 'Enter a valid email address.');
  if (typeof password !== 'string' || password.length < 8) return fail(res, 400, 'Password must be at least 8 characters.');
  if (password !== req.body.confirmPassword) return fail(res, 400, 'Passwords do not match.');
  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query('insert into users (email, password_hash) values ($1, $2) returning id', [email, hash]);
    req.session.userId = result.rows[0].id; res.status(201).json({ email });
  } catch (e) { if (e.code === '23505') return fail(res, 409, 'An account with this email already exists.'); throw e; }
}));
app.post('/api/login', wrap(async (req, res) => {
  const email = clean(req.body.email).toLowerCase(); const password = req.body.password;
  if (!email || !password) return fail(res, 400, 'Please fill in both fields.');
  const result = await pool.query('select id, password_hash from users where email = $1', [email]);
  const ok = result.rows[0] && typeof password === 'string' && await bcrypt.compare(password, result.rows[0].password_hash);
  if (!ok) return fail(res, 401, 'Wrong email or password.');
  req.session.userId = result.rows[0].id; res.json({ email });
}));
app.post('/api/logout', (req, res) => { req.session = null; res.status(204).end(); });
app.use('/api', (req, res, next) => uid(req) ? next() : fail(res, 401, 'Please log in.'));
app.get('/api/me', wrap(async (req, res) => {
  const result = await pool.query('select email from users where id = $1', [uid(req)]);
  if (!result.rows[0]) { req.session = null; return fail(res, 401, 'Please log in.'); } res.json(result.rows[0]);
}));
app.get('/api/lists', wrap(async (req, res) => {
  const result = await pool.query('select l.id, l.name, count(i.id) filter (where not i.done)::int as open from lists l left join items i on i.list_id = l.id where l.user_id = $1 group by l.id order by l.created_at', [uid(req)]); res.json(result.rows);
}));
app.post('/api/lists', wrap(async (req, res) => {
  const name = clean(req.body.name).slice(0, 100); if (!name) return fail(res, 400, 'List name cannot be empty.');
  const result = await pool.query('insert into lists (user_id, name) values ($1, $2) returning id, name, 0 as open', [uid(req), name]); res.status(201).json(result.rows[0]);
}));
app.patch('/api/lists/:id', wrap(async (req, res) => {
  const name = clean(req.body.name).slice(0, 100); if (!name) return fail(res, 400, 'List name cannot be empty.');
  const result = await pool.query('update lists set name = $1 where id = $2 and user_id = $3 returning id, name', [name, req.params.id, uid(req)]);
  result.rows[0] ? res.json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.delete('/api/lists/:id', wrap(async (req, res) => {
  const result = await pool.query('delete from lists where id = $1 and user_id = $2', [req.params.id, uid(req)]); result.rowCount ? res.status(204).end() : fail(res, 404, 'Not found.');
}));
app.get('/api/lists/:id/items', wrap(async (req, res) => {
  const list = await pool.query('select 1 from lists where id = $1 and user_id = $2', [req.params.id, uid(req)]); if (!list.rowCount) return fail(res, 404, 'Not found.');
  const result = await pool.query('select id, text, done from items where list_id = $1 and user_id = $2 order by done, created_at', [req.params.id, uid(req)]); res.json(result.rows);
}));
app.post('/api/lists/:id/items', wrap(async (req, res) => {
  const value = clean(req.body.text).slice(0, 500); if (!value) return fail(res, 400, 'Item text cannot be empty.');
  const result = await pool.query('insert into items (list_id, user_id, text) select id, user_id, $3 from lists where id = $1 and user_id = $2 returning id, text, done', [req.params.id, uid(req), value]);
  result.rows[0] ? res.status(201).json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.patch('/api/items/:id', wrap(async (req, res) => {
  const value = req.body.text === undefined ? null : clean(req.body.text).slice(0, 500); if (value === '') return fail(res, 400, 'Item text cannot be empty.');
  const done = typeof req.body.done === 'boolean' ? req.body.done : null;
  const result = await pool.query('update items set text = coalesce($1, text), done = coalesce($2, done) where id = $3 and user_id = $4 returning id, text, done', [value, done, req.params.id, uid(req)]);
  result.rows[0] ? res.json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.delete('/api/items/:id', wrap(async (req, res) => {
  const result = await pool.query('delete from items where id = $1 and user_id = $2', [req.params.id, uid(req)]); result.rowCount ? res.status(204).end() : fail(res, 404, 'Not found.');
}));
app.use((err, req, res, next) => { const code = err.status >= 400 && err.status < 500 ? err.status : 500; if (code === 500) console.error(err); fail(res, code, code === 500 ? 'Something went wrong. Please try again.' : 'Bad request.'); });
pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8')).then(() => app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Listening'))).catch((e) => { console.error(e); process.exit(1); });