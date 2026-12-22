const fs = require('fs');
const path = require('path');
const express = require('express');
const { Pool } = require('pg');
const { createRemoteJWKSet, jwtVerify } = require('jose');

const { DATABASE_URL, NEON_AUTH_BASE_URL, NEON_AUTH_JWKS_URL } = process.env;
if (!DATABASE_URL || !NEON_AUTH_BASE_URL || !NEON_AUTH_JWKS_URL) {
  console.error('DATABASE_URL, NEON_AUTH_BASE_URL and NEON_AUTH_JWKS_URL must be set');
  process.exit(1);
}
const pool = new Pool({ connectionString: DATABASE_URL });
const jwks = createRemoteJWKSet(new URL(NEON_AUTH_JWKS_URL));
const issuer = new URL(NEON_AUTH_BASE_URL).origin;
const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
const clean = (v) => (typeof v === 'string' ? v.trim() : '');
const fail = (res, code, error) => res.status(code).json({ error });
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const UUID = /^[0-9a-f-]{36}$/i;

app.param('id', (req, res, next, id) => UUID.test(id) ? next() : fail(res, 404, 'Not found.'));
app.get('/health', (req, res) => res.send('ok'));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', (req, res, next) => {
  if (req.path === '/health') return res.send('ok');
  return wrap(async () => {
    const header = req.get('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return fail(res, 401, 'Please log in.');
    let payload;
    try {
      const verified = await jwtVerify(token, jwks, { issuer });
      payload = verified.payload;
    } catch {
      return fail(res, 401, 'Your session has expired. Please log in again.');
    }
    const authId = clean(payload.sub);
    const email = clean(payload.email).toLowerCase();
    if (!authId || !email || email.length > 254) return fail(res, 401, 'Your session is missing account details. Please log in again.');

    const linked = await pool.query(
      `insert into users (email, auth_user_id)
       values ($1, $2)
       on conflict (email) do update
       set auth_user_id = coalesce(users.auth_user_id, excluded.auth_user_id)
       where users.auth_user_id is null or users.auth_user_id = excluded.auth_user_id
       returning id`,
      [email, authId]
    );
    let userId = linked.rows[0]?.id;
    if (!userId) {
      const existing = await pool.query('select id from users where auth_user_id = $1', [authId]);
      userId = existing.rows[0]?.id;
    }
    if (!userId) return fail(res, 409, 'This email is already linked to another account. Contact support.');
    req.userId = userId;
    req.userEmail = email;
    next();
  })(req, res, next);
});

app.get('/api/me', (req, res) => res.json({ email: req.userEmail }));
app.get('/api/lists', wrap(async (req, res) => {
  const result = await pool.query('select l.id, l.name, count(i.id) filter (where not i.done)::int as open from lists l left join items i on i.list_id = l.id where l.user_id = $1 group by l.id order by l.created_at', [req.userId]);
  res.json(result.rows);
}));
app.post('/api/lists', wrap(async (req, res) => {
  const name = clean(req.body.name).slice(0, 100);
  if (!name) return fail(res, 400, 'List name cannot be empty.');
  const result = await pool.query('insert into lists (user_id, name) values ($1, $2) returning id, name, 0 as open', [req.userId, name]);
  res.status(201).json(result.rows[0]);
}));
app.patch('/api/lists/:id', wrap(async (req, res) => {
  const name = clean(req.body.name).slice(0, 100);
  if (!name) return fail(res, 400, 'List name cannot be empty.');
  const result = await pool.query('update lists set name = $1 where id = $2 and user_id = $3 returning id, name', [name, req.params.id, req.userId]);
  result.rows[0] ? res.json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.delete('/api/lists/:id', wrap(async (req, res) => {
  const result = await pool.query('delete from lists where id = $1 and user_id = $2', [req.params.id, req.userId]);
  result.rowCount ? res.status(204).end() : fail(res, 404, 'Not found.');
}));
app.get('/api/lists/:id/items', wrap(async (req, res) => {
  const list = await pool.query('select 1 from lists where id = $1 and user_id = $2', [req.params.id, req.userId]);
  if (!list.rowCount) return fail(res, 404, 'Not found.');
  const result = await pool.query('select id, text, done from items where list_id = $1 and user_id = $2 order by done, created_at', [req.params.id, req.userId]);
  res.json(result.rows);
}));
app.post('/api/lists/:id/items', wrap(async (req, res) => {
  const value = clean(req.body.text).slice(0, 500);
  if (!value) return fail(res, 400, 'Item text cannot be empty.');
  const result = await pool.query('insert into items (list_id, user_id, text) select id, user_id, $3 from lists where id = $1 and user_id = $2 returning id, text, done', [req.params.id, req.userId, value]);
  result.rows[0] ? res.status(201).json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.patch('/api/items/:id', wrap(async (req, res) => {
  const value = req.body.text === undefined ? null : clean(req.body.text).slice(0, 500);
  if (value === '') return fail(res, 400, 'Item text cannot be empty.');
  const done = typeof req.body.done === 'boolean' ? req.body.done : null;
  const result = await pool.query('update items set text = coalesce($1, text), done = coalesce($2, done) where id = $3 and user_id = $4 returning id, text, done', [value, done, req.params.id, req.userId]);
  result.rows[0] ? res.json(result.rows[0]) : fail(res, 404, 'Not found.');
}));
app.delete('/api/items/:id', wrap(async (req, res) => {
  const result = await pool.query('delete from items where id = $1 and user_id = $2', [req.params.id, req.userId]);
  result.rowCount ? res.status(204).end() : fail(res, 404, 'Not found.');
}));
app.use((err, req, res, next) => {
  const code = err.status >= 400 && err.status < 500 ? err.status : 500;
  if (code === 500) console.error(err);
  fail(res, code, code === 500 ? 'Something went wrong. Please try again.' : 'Bad request.');
});

pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'))
  .then(() => app.listen(process.env.PORT || 3000, '0.0.0.0', () => console.log('Listening')))
  .catch((e) => { console.error(e); process.exit(1); });
