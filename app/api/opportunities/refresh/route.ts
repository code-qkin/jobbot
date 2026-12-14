import { authenticated, sameOrigin } from '../../../../lib/auth';
import { discoverAndRank } from '../../../../lib/discovery-service';
import { ashbyBoardSource, greenhouseBoardSource, greenhouseBoardsFromEnv, leverBoardSource, publicJobBoardsFromEnv, usajobsKeywordsFromEnv, usajobsSource, workableAccountSource } from '../../../../lib/source-adapters';
import { upsertOpportunities } from '../../../../lib/opportunity-queue';
import { setting } from '../../../../lib/store';
import type { Profile } from '../../../../lib/store';

export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const boards = greenhouseBoardsFromEnv(); const leverBoards = publicJobBoardsFromEnv(process.env.LEVER_BOARDS ?? '', 'lever'); const ashbyBoards = publicJobBoardsFromEnv(process.env.ASHBY_BOARDS ?? '', 'ashby'); const workableAccounts = publicJobBoardsFromEnv(process.env.WORKABLE_ACCOUNTS ?? '', 'workable'); const usaKeywords = usajobsKeywordsFromEnv();
  const sources = [...boards.map(greenhouseBoardSource), ...leverBoards.map(leverBoardSource), ...ashbyBoards.map(ashbyBoardSource), ...workableAccounts.map(workableAccountSource), ...usaKeywords.map(keyword => usajobsSource(keyword))];
  if (!sources.length) return Response.json({ error: 'Configure a job source first' }, { status: 503 });
  const profile = setting<Profile>('profile');
  const preferences = { skills: Object.keys(profile?.skills ?? {}), sectors: ['AI', 'technology', 'crypto', 'web3', 'blockchain', 'NFT', 'trading'], worldwide: true, earlyStage: true };
  const result = await discoverAndRank(sources, preferences);
  const opportunities = upsertOpportunities(result.opportunities);
  return Response.json({ opportunities, sourceErrors: result.sourceErrors, fetchedSources: sources.map(source => source.id) });
}
