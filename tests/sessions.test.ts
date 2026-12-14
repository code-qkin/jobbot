import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { SessionStore, SESSION_LIFETIME_MS } from '../lib/sessions.ts';

test('durable sessions persist, expire, revoke copied tokens, and store hashes only', () => {
  const directory = mkdtempSync(join(tmpdir(), 'jobbot-session-test-'));
  const path = join(directory, 'fixture.sqlite');
  let store = new SessionStore(path);
  try {
    const now = 1_000_000;
    const token = store.create(now);
    assert.equal(store.valid(token, now), true);
    assert.equal(store.valid(undefined, now), false);
    assert.equal(store.valid('malformed', now), false);
    assert.equal(store.valid('a'.repeat(64), now), false);
    assert.equal(store.valid(token, now + SESSION_LIFETIME_MS), false);
    const db = new DatabaseSync(path);
    const row = db.prepare('SELECT * FROM owner_sessions').get()!;
    assert.notEqual(row.token_hash, token);
    assert.equal(typeof row.owner_id, 'string');
    assert.ok(!JSON.stringify(row).includes(token));
    db.close();
    store.close();
    store = new SessionStore(path);
    assert.equal(store.valid(token, now + 1), true);
    store.revoke(token, now + 2);
    assert.equal(store.valid(token, now + 3), false);
    store.close();
    store = new SessionStore(path);
    assert.equal(store.valid(token, now + 4), false);
  } finally { store.close(); rmSync(directory, { recursive: true, force: true }); }
});
