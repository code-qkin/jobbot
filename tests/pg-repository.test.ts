import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPgRepository } from '../lib/pg-repository.ts';

test('PostgreSQL adapter requires explicit configuration and does not connect on construction', async () => {
  assert.throws(() => createPgRepository(''), /DATABASE_URL/);
  const repository = createPgRepository('postgres://localhost:1/jobbot-disposable');
  await repository.close();
});
