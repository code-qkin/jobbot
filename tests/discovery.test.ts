import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opportunityKey, rankOpportunities } from '../lib/discovery.ts';

test('discovery ranks skill matches, filters remote, and removes duplicates', () => {
  const items = [
    { source: 'GitHub', externalId: '1', title: 'AI engineer', company: 'Early AI', url: 'https://example.test/1', location: 'Worldwide', remote: true, skills: ['RAG', 'TypeScript'], sectors: ['AI'] },
    { source: 'github', externalId: '1', title: 'duplicate', company: 'Early AI', url: 'https://example.test/1', location: 'Worldwide', remote: true, skills: [], sectors: [] },
    { source: 'Jobs', externalId: '2', title: 'Engineer', company: 'Local', url: 'https://example.test/2', location: 'Lagos', remote: false, skills: ['RAG'], sectors: ['Tech'] },
  ];
  const ranked = rankOpportunities(items, { skills: ['rag', 'typescript'], sectors: ['ai'], worldwide: true, remoteOnly: true, earlyStage: true });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].score, 13);
  assert.equal(opportunityKey({ source: ' GitHub ', externalId: '1' }), 'github:1');
});
