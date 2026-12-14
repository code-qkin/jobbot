export type WorkMode = 'remote' | 'hybrid' | 'onsite' | 'unknown';
export type EligibilityState = 'eligible' | 'ineligible' | 'unknown';
export type OpportunityType = 'job' | 'internship' | 'apprenticeship' | 'contract' | 'freelance' | 'bounty' | 'grant' | 'collaboration' | 'hackathon' | 'outreach_lead';
export type OpeningStatus = 'confirmed_opening' | 'potential_lead';
export type PublicContact = { label: string; value: string; sourceUrl: string; observedAt: string; verification: 'public_source' };
export type HackathonDetails = { organiser?: string; themes?: string[]; technologies?: string[]; format?: 'online' | 'in_person' | 'hybrid' | 'unknown'; startsAt?: string; endsAt?: string; registrationDeadline?: string; prize?: string; minTeamSize?: number; maxTeamSize?: number; rulesUrl?: string; judgingCriteria?: string[]; requiredDeliverables?: string[] };
export type Opportunity = {
  source: string; externalId: string; title: string; company: string; url: string; location: string; remote: boolean; skills: string[]; sectors: string[]; postedAt?: string;
  sourceUrl?: string; sourceBoard?: string; sourceUpdatedAt?: string; fetchedAt?: string; contentHash?: string;
  workMode?: WorkMode; locationRestrictions?: string[]; eligibility?: EligibilityState; eligibilityEvidence?: string[];
  descriptionText?: string; departments?: string[]; offices?: string[]; employmentType?: string; seniority?: string; companyDomain?: string;
  firstSeenAt?: string; lastSeenAt?: string; lastChangedAt?: string;
  opportunityType?: OpportunityType; openingStatus?: OpeningStatus; publicContacts?: PublicContact[]; hackathonDetails?: HackathonDetails;
};
export type DiscoveryPreferences = { skills: string[]; sectors: string[]; worldwide: boolean; remoteOnly?: boolean; earlyStage: boolean };
export type RankedOpportunity = Opportunity & { score: number; reasons: string[] };

export function opportunityKey(item: Pick<Opportunity, 'source' | 'externalId'>): string { return `${item.source.trim().toLowerCase()}:${item.externalId.trim()}`; }

export function rankOpportunities(items: Opportunity[], preferences: DiscoveryPreferences): RankedOpportunity[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = opportunityKey(item); if (seen.has(key)) return false; seen.add(key); return !preferences.remoteOnly || item.remote;
  }).map(item => {
    const matchedSkills = item.skills.filter(skill => preferences.skills.some(target => target.toLowerCase() === skill.toLowerCase()));
    const matchedSectors = item.sectors.filter(sector => preferences.sectors.some(target => target.toLowerCase() === sector.toLowerCase()));
    const reasons = [`${matchedSkills.length} skill match${matchedSkills.length === 1 ? '' : 'es'}`];
    if (matchedSectors.length) reasons.push(`${matchedSectors.length} sector match${matchedSectors.length === 1 ? '' : 'es'}`);
    if (item.remote) reasons.push('remote');
    return { ...item, score: matchedSkills.length * 5 + matchedSectors.length * 2 + (item.remote ? 1 : 0), reasons };
  }).sort((a, b) => b.score - a.score || a.company.localeCompare(b.company));
}
