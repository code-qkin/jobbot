import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getRecordRepository, postgresRepository, sqliteRepository } from '../lib/repository.ts';

test('repository defaults to SQLite and opts into PostgreSQL explicitly', () => {
  const previous = process.env.STORAGE_MODE;
  try {
    delete process.env.STORAGE_MODE;
    assert.equal(getRecordRepository(), sqliteRepository);
    process.env.STORAGE_MODE = 'postgres';
    assert.equal(getRecordRepository(), postgresRepository);
  } finally {
    if (previous === undefined) delete process.env.STORAGE_MODE; else process.env.STORAGE_MODE = previous;
  }
});

test('repository atomically unlinks tasks when a contact is deleted', async () => {
  const teamId = `repo-team-${Date.now()}`;
  const team = await sqliteRepository.save('teams', { name: 'Repository test', email: '', details: '', status: 'active', priority: 'normal', due: '', relatedId: '' });
  assert.ok(team);
  const task = await sqliteRepository.save('tasks', { name: 'Linked task', email: '', details: '', status: 'todo', priority: 'normal', due: '', relatedId: team.id });
  assert.ok(task);
  assert.equal(await sqliteRepository.delete('teams', team.id), true);
  const unlinked = (await sqliteRepository.list('tasks')).find(item => item.id === task.id);
  assert.equal(unlinked?.relatedId, '');
  assert.equal(await sqliteRepository.delete('tasks', task.id), true);
});
