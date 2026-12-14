import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareApplicationBrief } from '../lib/application-prep.ts';

test('application preparation matches profile skills and requires approval', () => {
  const brief = prepareApplicationBrief({ source: 'test', externalId: '1', title: 'AI engineer', company: 'Build AI', url: 'https://example.test', location: 'Worldwide', remote: true, skills: ['RAG', 'Go'], sectors: ['AI'] }, { name: 'A', focus: 'AI engineering', skills: { RAG: 'strong', TypeScript: 'strong' }, company: '' });
  assert.deepEqual(brief.matchedSkills, ['RAG']);
  assert.deepEqual(brief.missingSkills, ['Go']);
  assert.equal(brief.requiresApproval, true);
  assert.match(brief.cvGuidance, /RAG/);
});
