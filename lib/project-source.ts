import { createHash } from 'node:crypto';

export type ProjectConfidence = 'low' | 'medium' | 'high';
export type LaunchStage = 'pre_launch' | 'launching' | 'newly_launched';
export type LaunchEvidence = { kind: 'launch_announcement' | 'beta' | 'testnet' | 'mainnet' | 'product_release' | 'founding_announcement' | 'launch_bounty'; summary: string; sourceUrl: string; observedAt: string; eventAt?: string };
export type PublicContact = { label: string; value: string; sourceUrl: string; observedAt: string; verification: 'public_source' };
export type Project = {
  source: 'github' | 'producthunt' | 'hackernews' | 'rss'; externalId: string; name: string; organization: string; url: string; description: string;
  topics: string[]; sectors: string[]; primaryLanguage?: string; createdAt?: string; updatedAt?: string; lastPushedAt?: string;
  stars: number; forks: number; openIssues: number; archived: boolean; activityEvidence: string[]; stageSignals: string[];
  confidence: ProjectConfidence; fetchedAt: string; contentHash: string;
  launchStage?: LaunchStage; launchEvidence?: LaunchEvidence[]; publicContacts?: PublicContact[];
  hiringStatus?: 'unknown' | 'hiring' | 'not_hiring'; hiringEvidence?: string[]; hiringUrl?: string;
};
export type GitHubWatch = { repository: string; sectors: string[] };
export type ProjectSourceContext = { fetchImpl?: typeof fetch; signal?: AbortSignal };

const repoPattern = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const sectorTerms = ['AI', 'web3', 'crypto', 'blockchain', 'NFT', 'trading', 'fintech', 'technology'];

function confidenceFor(evidence: string[], signals: string[]): ProjectConfidence {
  if (signals.length >= 2 && evidence.length >= 3) return 'high';
  if (signals.length >= 1 || evidence.length >= 2) return 'medium';
  return 'low';
}

export function githubWatchlistFromEnv(value = process.env.GITHUB_WATCHLIST ?? ''): GitHubWatch[] {
  return value.split(';').map(entry => entry.trim()).filter(Boolean).flatMap(entry => {
    const [repository, sectors] = entry.split('|');
    if (!repository || !repoPattern.test(repository)) return [];
    return [{ repository, sectors: (sectors ?? '').split(',').map(s => s.trim()).filter(Boolean) }];
  });
}

export async function discoverGitHubProject(watch: GitHubWatch, context: ProjectSourceContext = {}): Promise<Project> {
  const [owner, repo] = watch.repository.split('/');
  const fetcher = context.fetchImpl ?? fetch;
  const response = await fetcher(`https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`, { signal: context.signal, headers: { accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  if (!response.ok) throw new Error(`Source github:${watch.repository} returned HTTP ${response.status}`);
  const body = await response.json() as Record<string, unknown>;
  const topics = Array.isArray(body.topics) ? body.topics.filter((value): value is string => typeof value === 'string') : [];
  const description = typeof body.description === 'string' ? body.description : '';
  const combined = `${watch.repository} ${description} ${topics.join(' ')}`;
  const detected = sectorTerms.filter(term => new RegExp(`\\b${term}\\b`, 'i').test(combined));
  const sectors = [...new Set([...watch.sectors, ...detected])];
  const evidence: string[] = [];
  if (body.pushed_at) evidence.push(`Last pushed ${String(body.pushed_at)}`);
  if (Number(body.stargazers_count) > 0) evidence.push(`${Number(body.stargazers_count)} public stars`);
  if (Number(body.open_issues_count) > 0) evidence.push(`${Number(body.open_issues_count)} open issues`);
  const signals: string[] = [];
  if (body.created_at && Date.now() - Date.parse(String(body.created_at)) < 1000 * 60 * 60 * 24 * 730) signals.push('recent repository');
  if (body.pushed_at && Date.now() - Date.parse(String(body.pushed_at)) < 1000 * 60 * 60 * 24 * 90) signals.push('recent activity');
  if (topics.length) signals.push('public topics');
  const fetchedAt = new Date().toISOString();
  const project = { source: 'github' as const, externalId: watch.repository.toLowerCase(), name: typeof body.name === 'string' ? body.name : repo, organization: owner, url: typeof body.html_url === 'string' ? body.html_url : `https://github.com/${watch.repository}`, description, topics, sectors, primaryLanguage: typeof body.language === 'string' ? body.language : undefined, createdAt: typeof body.created_at === 'string' ? body.created_at : undefined, updatedAt: typeof body.updated_at === 'string' ? body.updated_at : undefined, lastPushedAt: typeof body.pushed_at === 'string' ? body.pushed_at : undefined, stars: Number(body.stargazers_count) || 0, forks: Number(body.forks_count) || 0, openIssues: Number(body.open_issues_count) || 0, archived: Boolean(body.archived), activityEvidence: evidence, stageSignals: signals, confidence: confidenceFor(evidence, signals), fetchedAt, contentHash: '' };
  project.contentHash = createHash('sha256').update(JSON.stringify(project)).digest('hex');
  return project;
}

type ProductHuntPost = { id?: string; name?: string; tagline?: string; description?: string; url?: string; website?: string; createdAt?: string; topics?: { edges?: Array<{ node?: { name?: string } }> }; votesCount?: number };

export async function discoverProductHuntProjects(token = process.env.PRODUCT_HUNT_API_TOKEN, context: ProjectSourceContext = {}): Promise<Project[]> {
  if (!token) return [];
  const fetcher = context.fetchImpl ?? fetch;
  const response = await fetcher('https://api.producthunt.com/v2/api/graphql', { method: 'POST', signal: context.signal, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ query: '{ posts(first: 20, order: RANKING) { edges { node { id name tagline description url website createdAt votesCount topics { edges { node { name } } } } } } }' }) });
  if (!response.ok) throw new Error(`Source producthunt returned HTTP ${response.status}`);
  const body = await response.json() as { data?: { posts?: { edges?: Array<{ node?: ProductHuntPost }> } } };
  const fetchedAt = new Date().toISOString();
  return (body.data?.posts?.edges ?? []).flatMap(edge => { const post = edge.node; if (!post?.id || !post.name || !post.url) return []; const topics = (post.topics?.edges ?? []).flatMap(topic => topic.node?.name ? [topic.node.name] : []); const description = post.tagline || post.description || ''; const project: Project = { source: 'producthunt', externalId: post.id, name: post.name, organization: 'Product Hunt maker', url: post.website || post.url, description, topics, sectors: topics, createdAt: post.createdAt, updatedAt: post.createdAt, stars: Number(post.votesCount) || 0, forks: 0, openIssues: 0, archived: false, activityEvidence: [`Product Hunt launch: ${post.url}`, `${Number(post.votesCount) || 0} Product Hunt votes`], stageSignals: ['public product launch'], launchStage: 'newly_launched', launchEvidence: [{ kind: 'launch_announcement', summary: 'Product Hunt launch', sourceUrl: post.url, observedAt: fetchedAt, eventAt: post.createdAt }], confidence: 'medium', fetchedAt, contentHash: '' }; project.contentHash = createHash('sha256').update(JSON.stringify(project)).digest('hex'); return [project]; });
}

export async function discoverHackerNewsProjects(context: ProjectSourceContext = {}): Promise<Project[]> {
  const fetcher = context.fetchImpl ?? fetch;
  const response = await fetcher('https://hacker-news.firebaseio.com/v0/newstories.json', { signal: context.signal });
  if (!response.ok) throw new Error(`Source hackernews returned HTTP ${response.status}`);
  const ids = (await response.json() as unknown[]).filter((id): id is number => typeof id === 'number').slice(0, 40);
  const stories = await Promise.all(ids.map(async id => { const item = await fetcher(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { signal: context.signal }); return item.ok ? await item.json() as Record<string, unknown> : null; }));
  const fetchedAt = new Date().toISOString();
  return stories.flatMap(item => { const title = typeof item?.title === 'string' ? item.title : ''; if (!/^show hn:/i.test(title) || typeof item?.id !== 'number') return []; const url = typeof item.url === 'string' ? item.url : `https://news.ycombinator.com/item?id=${item.id}`; const name = title.replace(/^show hn:\s*/i, '').trim() || title; const eventAt = typeof item.time === 'number' ? new Date(item.time * 1000).toISOString() : undefined; const project: Project = { source: 'hackernews', externalId: String(item.id), name, organization: 'Hacker News maker', url, description: typeof item.text === 'string' ? item.text.replace(/<[^>]+>/g, ' ') : title, topics: ['technology'], sectors: ['technology'], createdAt: eventAt, updatedAt: eventAt, stars: typeof item.score === 'number' ? item.score : 0, forks: 0, openIssues: 0, archived: false, activityEvidence: [`Show HN story: https://news.ycombinator.com/item?id=${item.id}`], stageSignals: ['public launch discussion'], launchStage: 'newly_launched', launchEvidence: [{ kind: 'launch_announcement', summary: 'Show HN launch discussion', sourceUrl: `https://news.ycombinator.com/item?id=${item.id}`, observedAt: fetchedAt, eventAt }], confidence: 'medium', fetchedAt, contentHash: '' }; project.contentHash = createHash('sha256').update(JSON.stringify(project)).digest('hex'); return [project]; });
}

function xmlValue(block: string, tag: string): string { const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i')); return match?.[1]?.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() ?? ''; }

export function feedUrlsFromEnv(value = process.env.EARLY_PROJECT_FEEDS ?? ''): string[] { return value.split(';').map(item => item.trim()).filter(item => { try { const url = new URL(item); return url.protocol === 'https:'; } catch { return false; } }); }

export async function discoverFeedProjects(feeds: string[], context: ProjectSourceContext = {}): Promise<Project[]> {
  const fetcher = context.fetchImpl ?? fetch; const fetchedAt = new Date().toISOString(); const results = await Promise.all(feeds.map(async feedUrl => { const response = await fetcher(feedUrl, { signal: context.signal, headers: { accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml' } }); if (!response.ok) throw new Error(`Source rss:${feedUrl} returned HTTP ${response.status}`); const xml = await response.text(); const blocks = [...xml.matchAll(/<(?:item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/(?:item|entry)>/gi)].map(match => match[1]); const host = new URL(feedUrl).hostname.replace(/^www\./, ''); return blocks.slice(0, 30).flatMap(block => { const title = xmlValue(block, 'title'); const linkMatch = block.match(/<link(?:\s[^>]*)?>([\s\S]*?)<\/link>/i); const hrefMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i); const url = (hrefMatch?.[1] || linkMatch?.[1] || '').trim(); const description = xmlValue(block, 'description') || xmlValue(block, 'summary') || xmlValue(block, 'content'); const dateText = xmlValue(block, 'pubDate') || xmlValue(block, 'published') || xmlValue(block, 'updated'); const parsedDate = dateText ? Date.parse(dateText) : Number.NaN; const eventAt = Number.isFinite(parsedDate) ? new Date(parsedDate).toISOString() : undefined; if (!title || !url || (eventAt && Date.now() - parsedDate > 1000 * 60 * 60 * 24 * 120)) return []; const combined = `${title} ${description}`; const sectors = sectorTerms.filter(term => new RegExp(`\\b${term}\\b`, 'i').test(combined)); const hiring = /\b(we(?:'re| are) hiring|hiring|join (?:our|the) team|careers?|job openings?)\b/i.test(combined); const project: Project = { source: 'rss', externalId: createHash('sha256').update(`${feedUrl}:${url}`).digest('hex').slice(0, 24), name: title, organization: host, url, description, topics: sectors, sectors: sectors.length ? sectors : ['technology'], createdAt: eventAt, updatedAt: eventAt, stars: 0, forks: 0, openIssues: 0, archived: false, activityEvidence: [`Feed announcement: ${url}`], stageSignals: ['official feed announcement'], launchStage: 'newly_launched', launchEvidence: [{ kind: 'launch_announcement', summary: title, sourceUrl: url, observedAt: fetchedAt, eventAt }], hiringStatus: hiring ? 'hiring' : 'unknown', hiringEvidence: hiring ? [`Hiring signal found in official feed: ${url}`] : [], hiringUrl: hiring ? url : undefined, confidence: 'medium', fetchedAt, contentHash: '' }; project.contentHash = createHash('sha256').update(JSON.stringify(project)).digest('hex'); return [project]; }); })); return results.flat();
}
