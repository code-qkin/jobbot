import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const base = process.env.JOBBOT_CHECK_URL ?? 'http://127.0.0.1:3000';
const password = readFileSync('LOCAL_LOGIN.txt', 'utf8').match(/password: (.+)/)[1].trim();
let cookie = '';
async function call(path, method = 'GET', body, origin = base) {
  const response = await fetch(base + path, { method, headers: { origin, ...(cookie ? { cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  return response;
}
assert.equal((await call('/api/records/tasks')).status, 401);
assert.equal((await call('/api/cv')).status, 401);
assert.equal((await call('/api/auth', 'POST', { password }, 'https://example.com')).status, 403);
const login = await call('/api/auth', 'POST', { password }); assert.equal(login.status, 200); cookie = login.headers.get('set-cookie').split(';')[0];
const record = { name: 'Verification task', email: '', details: 'Temporary check', status: 'todo', priority: 'normal', due: '2026-12-01', relatedId: '' };
assert.equal((await call('/api/records/tasks', 'POST', { ...record, name: '' })).status, 400);
assert.equal((await call('/api/records/tasks', 'POST', record, 'https://example.com')).status, 403);
const created = await call('/api/records/tasks', 'POST', record); assert.equal(created.status, 200); const task = await created.json();
try {
  const tasks = await (await call('/api/records/tasks')).json(); assert.ok(tasks.some(t => t.id === task.id));
  const edited = await call(`/api/records/tasks?id=${task.id}`, 'POST', { ...record, status: 'done' }); assert.equal(edited.status, 200);
  const persisted = await (await call('/api/records/tasks')).json(); assert.equal(persisted.find(t => t.id === task.id).status, 'done');
} finally { assert.equal((await call(`/api/records/tasks?id=${task.id}`, 'DELETE')).status, 200); }
assert.equal((await call('/api/auth', 'DELETE')).status, 200);
assert.equal((await call('/api/records/tasks')).status, 401);
console.log('PASS: unauthenticated access blocked, origin protection, login, validation, persistent task create/edit/delete and copied-cookie rejection after logout.');
