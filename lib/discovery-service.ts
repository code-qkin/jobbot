import { rankOpportunities, type DiscoveryPreferences, type RankedOpportunity } from './discovery.ts';
import type { OpportunitySource } from './source-adapters.ts';

export type DiscoveryRun = { opportunities: RankedOpportunity[]; sourceErrors: Array<{ source: string; message: string }> };

export async function discoverAndRank(sources: OpportunitySource[], preferences: DiscoveryPreferences, signal?: AbortSignal): Promise<DiscoveryRun> {
  const results = await Promise.allSettled(sources.map(source => source.discover({ signal })));
  const opportunities = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  const sourceErrors = results.flatMap((result, index) => result.status === 'rejected' ? [{ source: sources[index].id, message: result.reason instanceof Error ? result.reason.message : 'Source failed' }] : []);
  return { opportunities: rankOpportunities(opportunities, preferences), sourceErrors };
}
