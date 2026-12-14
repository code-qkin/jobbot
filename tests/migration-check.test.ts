import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('generated migration includes the M1 foundation tables', async () => {
  const sql = await readFile('db/migrations/0000_m1-foundation.sql', 'utf8');
  for (const table of ['owners', 'workspaces', 'contacts', 'tasks', 'candidate_profiles']) assert.match(sql, new RegExp(`CREATE TABLE .*\\b${table}\\b`, 'i'));
});
