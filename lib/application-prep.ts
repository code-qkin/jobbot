import type { Opportunity } from './discovery.ts';
import type { Profile } from './store.ts';

export type ApplicationBrief = {
  opportunity: Pick<Opportunity, 'source' | 'externalId' | 'title' | 'company' | 'url'>;
  matchedSkills: string[];
  missingSkills: string[];
  cvGuidance: string;
  coverLetterOutline: string[];
  eligibilityChecklist?: Array<{ label: string; status: 'ready' | 'review'; detail: string }>;
  screeningPrompts?: string[];
  requiresApproval: true;
};

export function prepareApplicationBrief(opportunity: Opportunity, profile: Profile, confirmedFactLabels = Object.keys(profile.skills)): ApplicationBrief {
  const profileSkills = confirmedFactLabels;
  const matchedSkills = opportunity.skills.filter(skill => profileSkills.some(candidate => candidate.toLowerCase() === skill.toLowerCase()));
  const missingSkills = opportunity.skills.filter(skill => !matchedSkills.includes(skill));
  return {
    opportunity: { source: opportunity.source, externalId: opportunity.externalId, title: opportunity.title, company: opportunity.company, url: opportunity.url },
    matchedSkills, missingSkills,
    cvGuidance: `Emphasise verified experience in ${matchedSkills.length ? matchedSkills.join(', ') : profile.focus}. Do not add unsupported claims.`,
    coverLetterOutline: [`Why ${opportunity.company} and this role`, 'Relevant evidence from your profile', 'How you can contribute in the first months'],
    eligibilityChecklist: [
      { label: 'Location and work mode', status: opportunity.locationRestrictions?.length || opportunity.workMode === 'unknown' ? 'review' : 'ready', detail: opportunity.locationRestrictions?.join(' · ') || opportunity.remote ? 'Review the listed location and remote policy.' : opportunity.location || 'Location was not specified.' },
      { label: 'Role requirements', status: missingSkills.length ? 'review' : 'ready', detail: missingSkills.length ? `Review gaps: ${missingSkills.join(', ')}` : 'Your confirmed skills cover the listed requirements.' },
      { label: 'Employment eligibility', status: opportunity.eligibility === 'eligible' ? 'ready' : 'review', detail: opportunity.eligibilityEvidence?.join(' · ') || 'Confirm work authorization and any country restrictions on the employer form.' },
      { label: 'Deadline and documents', status: 'review', detail: 'Confirm the deadline and whether a portfolio, references, or additional documents are required.' },
    ],
    screeningPrompts: ['Why are you interested in this role?', 'Which experience best prepares you to contribute in this role?'],
    requiresApproval: true,
  };
}
