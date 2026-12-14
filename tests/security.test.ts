import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { createSession, validSession, verifyPassword } from '../lib/security.ts';
test('sessions require a signature and expire after eight hours', () => {
  const now = 100000000; const token = createSession('secret', now);
  assert.equal(validSession(token, 'secret', now + 1), true);
  assert.equal(validSession(token, 'other', now + 1), false);
  assert.equal(validSession(token.replace(/.$/, token.endsWith('a') ? 'b' : 'a'), 'secret', now + 1), false);
  assert.equal(validSession(token, 'secret', now + 28800000), false);
  assert.equal(validSession(undefined, 'secret', now), false);
  assert.equal(validSession('malformed', 'secret', now), false);
});
test('password verification rejects incorrect and unconfigured passwords', () => {
  const hash = `salt:${scryptSync('correct', 'salt', 64).toString('hex')}`;
  assert.equal(verifyPassword('correct', hash), true);
  assert.equal(verifyPassword('wrong', hash), false);
  assert.equal(verifyPassword('anything', ''), false);
});
