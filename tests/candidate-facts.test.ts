import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractTextFacts, setFactState, syncProfileSkills } from '../lib/candidate-facts.ts';

test('candidate facts distinguish confirmed profile skills from proposed CV facts', () => {
  const profile = { name: 'A', focus: 'AI', skills: { TypeScript: 'strong' }, company: '' };
  syncProfileSkills(profile);
  const facts = extractTextFacts('Built a RAG system with TypeScript and React.', 'cv:1:skills');
  const proposed = facts.find(fact => fact.source === 'cv_text');
  assert.ok(proposed);
  assert.equal(proposed?.state, 'proposed');
  assert.equal(facts.find(fact => fact.source === 'owner_profile')?.state, 'confirmed');
  assert.equal(setFactState(proposed!.id, 'confirmed')?.state, 'confirmed');
});
