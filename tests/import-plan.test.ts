import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImportPlan } from '../lib/import-plan.ts';

const base = (id: string, relatedId = '') => ({ id, name: id, email: '', details: '', status: 'todo', priority: 'normal', due: '', relatedId });

test('import plan is deterministic, idempotency-keyed and reports broken links', () => {
  const first = createImportPlan({ teams: [base('team-1')], clients: [], tasks: [base('task-1', 'team-1'), base('task-2', 'missing')] });
  const second = createImportPlan({ teams: [base('team-1')], clients: [], tasks: [base('task-1', 'team-1'), base('task-2', 'missing')] });
  assert.equal(first.snapshotHash, second.snapshotHash);
  assert.deepEqual(first.imports, second.imports);
  assert.equal(first.tasks.length, 1);
  assert.equal(first.issues[0]?.code, 'missing-contact');
});
