import test from 'node:test';
import assert from 'node:assert/strict';
import { closePostgresPool, getPostgresPool, postgresConfigured } from '../lib/pg-store.ts';

test('PostgreSQL store remains lazy and requires explicit configuration', async () => {
  const previous = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    assert.equal(postgresConfigured(), false);
    assert.throws(() => getPostgresPool(), /DATABASE_URL/);
    process.env.DATABASE_URL = 'postgres://localhost:1/jobbot-disposable';
    assert.equal(postgresConfigured(), true);
    assert.ok(getPostgresPool());
    await closePostgresPool();
  } finally {
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
