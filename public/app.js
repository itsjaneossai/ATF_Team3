const app = document.getElementById('app');
let email = null;
const BTN = 'rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:ring-offset-2';
const LINK = 'rounded-md px-2 py-2 text-sm text-stone-600 hover:bg-stone-200 focus:outline-none focus:ring-2 focus:ring-emerald-600';
const FIELD = 'w-full rounded-lg border border-stone-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-600';
function requireTrimmed(input, message) { input.setCustomValidity(input.value.trim() ? '' : message); }
function validateOnInput(input) { input.addEventListener('input', () => input.setCustomValidity('')); }
function passwordField(placeholder, autocomplete) {
  const wrap = h('div', 'relative');
  const input = h('input', FIELD + ' pr-14', null, { type: 'password', placeholder, autocomplete, ariaLabel: placeholder, required: true, minLength: 8, maxLength: 128 });
  const toggle = h('button', 'absolute inset-y-0 right-0 px-3 text-sm font-medium text-emerald-800 hover:text-emerald-950 focus:outline-none focus:ring-2 focus:ring-emerald-600 rounded-r-lg', 'Show', { type: 'button', ariaLabel: 'Show password' });
  toggle.onclick = () => { const visible = input.type === 'password'; input.type = visible ? 'text' : 'password'; toggle.textContent = visible ? 'Hide' : 'Show'; toggle.setAttribute('aria-label', visible ? 'Hide password' : 'Show password'); };
  validateOnInput(input); wrap.append(input, toggle); return { wrap, input };
}
function h(tag, cls, text, props = {}) { const el = document.createElement(tag); el.className = cls || ''; if (text != null) el.textContent = text; return Object.assign(el, props); }
async function api(path, method = 'GET', body) { const res = await fetch('/api' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined }); const data = res.status === 204 ? null : await res.json().catch(() => ({})); if (!res.ok) throw Object.assign(new Error(data?.error || 'Something went wrong.'), { status: res.status }); return data; }
async function act(fn) { try { await fn(); } catch (e) { if (e.status === 401) return showAuth(); alert(e.message); } }
function shell(...content) { const header = h('header', 'mb-6 flex items-center justify-between'); header.append(h('h1', 'text-2xl font-bold tracking-tight', 'Tick')); if (email) { const out = h('button', LINK, 'Log out', { type: 'button' }); out.onclick = () => act(async () => { await api('/logout', 'POST'); email = null; showAuth(); }); header.append(out); } app.replaceChildren(header, ...content); }
function showAuth(mode = 'login') {
  const signup = mode === 'signup'; const form = h('form', 'space-y-3 rounded-xl border border-stone-200 bg-white p-5');
  const emailIn = h('input', FIELD, null, { type: 'email', placeholder: 'Email address', autocomplete: 'email', ariaLabel: 'Email address', required: true, maxLength: 254 });
  validateOnInput(emailIn);
  const password = passwordField('Password', signup ? 'new-password' : 'current-password');
  password.input.minLength = signup ? 8 : 1;
  const confirm = signup ? passwordField('Retype password', 'new-password') : null;
  const err = h('p', 'min-h-5 text-sm text-red-700', '', { role: 'alert' });
  const switchBtn = h('button', 'text-sm text-emerald-800 underline', signup ? 'Have an account? Log in' : 'New here? Create an account', { type: 'button' }); switchBtn.onclick = () => showAuth(signup ? 'login' : 'signup');
  form.onsubmit = async (e) => { e.preventDefault(); err.textContent = ''; requireTrimmed(emailIn, 'Enter your email address.'); requireTrimmed(password.input, 'Enter your password.'); if (confirm) { confirm.input.setCustomValidity(confirm.input.value === password.input.value ? '' : 'Passwords do not match.'); } if (!form.reportValidity()) return; try { const u = await api(signup ? '/signup' : '/login', 'POST', { email: emailIn.value.trim(), password: password.input.value, confirmPassword: confirm?.input.value }); email = u.email; showLists(); } catch (x) { err.textContent = x.message; } };
  form.append(h('h2', 'text-lg font-semibold', signup ? 'Create your account' : 'Log in'), emailIn, password.wrap); if (confirm) form.append(confirm.wrap); form.append(err, h('button', BTN + ' w-full', signup ? 'Create account' : 'Log in', { type: 'submit' }), switchBtn); shell(form);
}
async function showLists() {
  let lists; try { lists = await api('/lists'); } catch (e) { return e.status === 401 ? showAuth() : alert(e.message); }
  const form = h('form', 'mb-4 flex gap-2'); const nameIn = h('input', FIELD, null, { placeholder: 'New list name', ariaLabel: 'New list name', required: true, maxLength: 100 }); validateOnInput(nameIn);
  form.append(nameIn, h('button', BTN + ' shrink-0', 'Add list', { type: 'submit' }));
  form.onsubmit = (e) => { e.preventDefault(); requireTrimmed(nameIn, 'List name cannot be empty.'); if (!form.reportValidity()) return; act(async () => { await api('/lists', 'POST', { name: nameIn.value.trim() }); showLists(); }); };
  const ul = h('ul', 'space-y-2'); if (!lists.length) ul.append(h('li', 'py-6 text-center text-stone-500', 'No lists yet. Name your first list above.'));
  for (const l of lists) {
    const open = h('button', 'min-w-0 flex-1 rounded-md p-2 text-left focus:outline-none focus:ring-2 focus:ring-emerald-600', null, { type: 'button' }); open.append(h('span', 'block truncate font-medium', l.name), h('span', 'block text-sm text-stone-500', `${l.open} open`)); open.onclick = () => showList(l);
    const rename = h('button', LINK, 'Rename', { type: 'button' }); rename.onclick = () => { const name = prompt('Rename list', l.name); if (name && name.trim()) act(async () => { await api('/lists/' + l.id, 'PATCH', { name }); showLists(); }); };
    const del = h('button', LINK + ' text-red-700', 'Delete', { type: 'button' }); del.onclick = () => { if (confirm(`Delete "${l.name}" and all its items? This cannot be undone.`)) act(async () => { await api('/lists/' + l.id, 'DELETE'); showLists(); }); };
    const li = h('li', 'flex items-center gap-1 rounded-xl border border-stone-200 bg-white px-2 py-1'); li.append(open, rename, del); ul.append(li);
  }
  shell(form, ul); nameIn.focus();
}
async function showList(list) {
  let items; try { items = await api(`/lists/${list.id}/items`); } catch (e) { return e.status === 401 ? showAuth() : (alert(e.message), showLists()); }
  const reload = () => showList(list); const openCount = items.filter((i) => !i.done).length;
  const back = h('button', LINK + ' -ml-2', '← All lists', { type: 'button' }); back.onclick = showLists;
  const title = h('div', 'mb-4'); title.append(h('h2', 'break-words text-xl font-semibold', list.name), h('p', 'text-sm text-stone-500', `${openCount} open`));
  const form = h('form', 'mb-4 flex gap-2'); const textIn = h('input', FIELD, null, { placeholder: 'Add an item', ariaLabel: 'New item', required: true, maxLength: 500 }); validateOnInput(textIn); form.append(textIn, h('button', BTN + ' shrink-0', 'Add', { type: 'submit' }));
  form.onsubmit = (e) => { e.preventDefault(); requireTrimmed(textIn, 'Item text cannot be empty.'); if (!form.reportValidity()) return; act(async () => { await api(`/lists/${list.id}/items`, 'POST', { text: textIn.value.trim() }); reload(); }); };
  const ul = h('ul', 'space-y-2'); if (!items.length) ul.append(h('li', 'py-6 text-center text-stone-500', 'Nothing here yet. Add your first item above.'));
  for (const it of items) {
    const box = h('input', 'h-5 w-5 shrink-0 accent-emerald-700', null, { type: 'checkbox', checked: it.done, ariaLabel: `Mark "${it.text}" as done` }); box.onchange = () => act(async () => { await api('/items/' + it.id, 'PATCH', { done: box.checked }); reload(); });
    const label = h('span', 'min-w-0 flex-1 break-words ' + (it.done ? 'text-stone-400 line-through' : ''), it.text);
    const edit = h('button', LINK, 'Edit', { type: 'button' }); edit.onclick = () => { const text = prompt('Edit item', it.text); if (text && text.trim()) act(async () => { await api('/items/' + it.id, 'PATCH', { text }); reload(); }); };
    const del = h('button', LINK + ' text-red-700', 'Delete', { type: 'button', ariaLabel: `Delete "${it.text}"` }); del.onclick = () => act(async () => { await api('/items/' + it.id, 'DELETE'); reload(); });
    const li = h('li', 'flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-3 py-1 ' + (it.done ? 'bg-stone-100' : '')); li.append(box, label, edit, del); ul.append(li);
  }
  shell(back, title, form, ul); textIn.focus();
}
(async () => { try { email = (await api('/me')).email; showLists(); } catch { showAuth(); } })();