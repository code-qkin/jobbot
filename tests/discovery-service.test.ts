import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverAndRank } from '../lib/discovery-service.ts';

test('discovery coordinator combines successful sources and reports failures', async () => {
  const run = await discoverAndRank([
    { id: 'good', discover: async () => [{ source: 'good', externalId: '1', title: 'RAG role', company: 'AI Co', url: 'https://example.test/1', location: 'Worldwide', remote: true, skills: ['RAG'], sectors: ['AI'] }] },
    { id: 'broken', discover: async () => { throw new Error('HTTP 503'); } },
  ], { skills: ['RAG'], sectors: ['AI'], worldwide: true, remoteOnly: true, earlyStage: true });
  assert.equal(run.opportunities.length, 1);
  assert.deepEqual(run.sourceErrors, [{ source: 'broken', message: 'HTTP 503' }]);
});
