import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listOpportunities, setOpportunityState, upsertOpportunities } from '../lib/opportunity-queue.ts';

test('opportunity queue deduplicates and requires explicit review state changes', () => {
  const item = { source: `test-${Date.now()}`, externalId: '1', title: 'Agent', company: 'Build', url: 'https://example.test', location: 'Worldwide', remote: true, skills: ['RAG'], sectors: ['AI'] };
  const first = upsertOpportunities([item, item]);
  assert.equal(first.filter(entry => entry.source === item.source).length, 1);
  const queued = first.find(entry => entry.source === item.source)!;
  assert.equal(queued.state, 'new');
  assert.equal(setOpportunityState(queued.id, 'saved')?.state, 'saved');
  assert.equal(listOpportunities('saved').some(entry => entry.id === queued.id), true);
});
