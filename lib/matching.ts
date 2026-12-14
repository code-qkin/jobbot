import type { CandidateFact } from './candidate-facts.ts';
import type { Opportunity } from './discovery.ts';

export type MatchResult = { score: number; supportingFacts: string[]; gaps: string[]; reasons: string[] };
export function matchOpportunity(opportunity: Opportunity, facts: CandidateFact[]): MatchResult {
  const confirmed = facts.filter(fact => fact.state === 'confirmed');
  const skillFacts = confirmed.filter(fact => fact.kind === 'skill');
  const supportingFacts = skillFacts.filter(fact => opportunity.skills.some(skill => skill.toLowerCase() === fact.label.toLowerCase())).map(fact => fact.id);
  const matchedSkills = supportingFacts.length;
  const gaps = opportunity.skills.filter(skill => !skillFacts.some(fact => fact.label.toLowerCase() === skill.toLowerCase())).slice(0, 8);
  const reasons = [`${matchedSkills} confirmed skill match${matchedSkills === 1 ? '' : 'es'}`];
  if (opportunity.remote) reasons.push('remote role');
  if (opportunity.eligibility === 'unknown') reasons.push('eligibility needs review');
  return { score: matchedSkills * 5 + (opportunity.remote ? 1 : 0), supportingFacts, gaps, reasons };
}
