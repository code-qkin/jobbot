import { test } from 'node:test';
import assert from 'node:assert/strict';
import { matchOpportunity } from '../lib/matching.ts';
test('deterministic matching uses confirmed facts and exposes gaps', () => {
  const result = matchOpportunity({ source: 'test', externalId: '1', title: 'AI', company: 'Co', url: 'https://example.test', location: 'Worldwide', remote: true, skills: ['TypeScript', 'Python'], sectors: ['AI'], eligibility: 'unknown' }, [{ id: 'fact-1', kind: 'skill', label: 'TypeScript', value: 'strong', state: 'confirmed', confidence: 1, source: 'owner_profile', sourceExcerpt: 'TypeScript', sourceLocator: 'profile', createdAt: new Date().toISOString() }, { id: 'fact-2', kind: 'skill', label: 'Python', value: 'mentioned', state: 'proposed', confidence: .8, source: 'cv_text', sourceExcerpt: 'Python', sourceLocator: 'cv', createdAt: new Date().toISOString() }]);
  assert.deepEqual(result.supportingFacts, ['fact-1']);
  assert.deepEqual(result.gaps, ['Python']);
  assert.equal(result.score, 6);
});
