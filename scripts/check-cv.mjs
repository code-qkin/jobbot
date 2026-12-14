import assert from 'node:assert/strict';
import { readFileSync, unlinkSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
const base = 'http://127.0.0.1:3000';
const password = readFileSync('LOCAL_LOGIN.txt', 'utf8').match(/password: (.+)/)[1].trim();
const login = await fetch(base + '/api/auth', { method: 'POST', headers: { origin: base, 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }); assert.equal(login.status, 200);
const cookie = login.headers.get('set-cookie').split(';')[0];
const existing = await fetch(base + '/api/cv', { headers: { cookie } });
if (existing.status === 200) { console.log('CV test skipped to preserve existing user CV.'); process.exit(0); }
assert.equal(existing.status, 404);
const invalid = new FormData(); invalid.append('cv', new Blob(['not a PDF']), 'invalid.pdf');
assert.equal((await fetch(base + '/api/cv', { method: 'POST', headers: { origin: base, cookie }, body: invalid })).status, 400);
const content = 'Temporary CV upload verification'; const name = 'verification-only-cv.txt';
const body = new FormData(); body.append('cv', new Blob([content], { type: 'text/plain' }), name);
try {
  assert.equal((await fetch(base + '/api/cv', { method: 'POST', headers: { origin: base, cookie }, body })).status, 200);
  const response = await fetch(base + '/api/cv', { headers: { cookie } }); assert.equal(response.status, 200); assert.equal(await response.text(), content);
} finally {
  const db = new DatabaseSync(join(process.cwd(), 'data', 'jobbot.sqlite'));
  const row = db.prepare('SELECT payload FROM settings WHERE key=?').get('cv');
  if (row) { const cv = JSON.parse(row.payload); if (cv.name === name && /^[a-f0-9-]+\.txt$/.test(cv.file)) { unlinkSync(join(process.cwd(), 'data', 'cvs', cv.file)); db.prepare('DELETE FROM settings WHERE key=?').run('cv'); } }
  db.close();
}
console.log('PASS: invalid PDF rejected, private CV upload/download matches bytes. Temporary CV removed.');
