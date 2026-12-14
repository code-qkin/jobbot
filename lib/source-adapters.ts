import type { Opportunity } from './discovery.ts';
import { createHash } from 'node:crypto';

export type SourceContext = { signal?: AbortSignal; fetchImpl?: typeof fetch };
export interface OpportunitySource { readonly id: string; discover(context?: SourceContext): Promise<Opportunity[]>; }

type FeedItem = Partial<Opportunity> & { id?: string };
export function jsonFeedSource(id: string, endpoint: string): OpportunitySource {
  if (!/^[a-z0-9-]+$/.test(id) || !URL.canParse(endpoint)) throw new Error('Invalid opportunity source configuration');
  return {
    id,
    async discover(context = {}) {
      const response = await (context.fetchImpl ?? fetch)(endpoint, { signal: context.signal, headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`Source ${id} returned HTTP ${response.status}`);
      const body = await response.json() as unknown;
      if (!Array.isArray(body)) throw new Error(`Source ${id} returned an invalid feed`);
      return body.flatMap((item: FeedItem) => {
        const externalId = item.externalId ?? item.id;
        if (!externalId || !item.title || !item.company || !item.url) return [];
        return [{ source: id, externalId, title: item.title, company: item.company, url: item.url, location: item.location ?? 'Worldwide', remote: item.remote ?? false, skills: item.skills ?? [], sectors: item.sectors ?? [], postedAt: item.postedAt }];
      });
    },
  };
}

export type GreenhouseBoardConfig = { boardToken: string; company: string; companyDomain?: string; sectors?: string[] };
type GreenhouseJob = { id?: number | string; title?: string; absolute_url?: string; content?: string; updated_at?: string; first_published?: string; internal_job_id?: number | string | null; location?: { name?: string }; departments?: Array<{ name?: string }>; offices?: Array<{ name?: string }>; metadata?: unknown };

const greenhouseToken = /^[a-z0-9_-]{1,100}$/;
const skillTerms = ['TypeScript', 'JavaScript', 'Python', 'React', 'Next.js', 'Node.js', 'AI', 'RAG', 'blockchain', 'crypto', 'Solidity', 'SQL', 'PostgreSQL', 'AWS', 'Docker', 'prompt engineering', 'agents', 'LLM'];
const sectorTerms = ['AI', 'technology', 'crypto', 'web3', 'blockchain', 'NFT', 'trading', 'fintech'];

function htmlToText(value: string): string {
  const decode = (input: string) => input.replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
  const decoded = decode(decode(value));
  return decoded.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 50000);
}

function workModeFor(text: string): { mode: Opportunity['workMode']; remote: boolean; restrictions: string[] } {
  const lower = text.toLowerCase();
  const remote = /\bremote\b/.test(lower);
  const hybrid = /\bhybrid\b/.test(lower);
  const onsite = /on[- ]?site|in office|office-based/.test(lower);
  const restrictions = /\b(?:usa|u\.s\.a\.?|united states)\b/.test(lower) ? ['USA'] : [];
  return { mode: remote ? 'remote' : hybrid ? 'hybrid' : onsite ? 'onsite' : 'unknown', remote, restrictions };
}

function contentMatches(text: string, terms: string[]): string[] {
  return terms.filter(term => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\b`, 'i').test(text));
}

export function greenhouseBoardSource(config: GreenhouseBoardConfig): OpportunitySource {
  if (!greenhouseToken.test(config.boardToken) || !config.company.trim()) throw new Error('Invalid Greenhouse board configuration');
  const endpoint = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(config.boardToken)}/jobs?content=true`;
  return {
    id: `greenhouse:${config.boardToken}`,
    async discover(context = {}) {
      const response = await (context.fetchImpl ?? fetch)(endpoint, { signal: context.signal ?? AbortSignal.timeout(15000), headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(`Source greenhouse:${config.boardToken} returned HTTP ${response.status}`);
      const body = await response.json() as { jobs?: GreenhouseJob[] };
      if (!Array.isArray(body.jobs)) throw new Error(`Source greenhouse:${config.boardToken} returned an invalid feed`);
      const fetchedAt = new Date().toISOString();
      return body.jobs.flatMap(job => {
        if (job.internal_job_id === null || !job.id || !job.title || !job.absolute_url) return [];
        const location = job.location?.name || (job.offices ?? []).map(o => o.name).filter(Boolean).join(', ') || 'Unknown';
        const descriptionText = htmlToText(job.content ?? '');
        const combined = `${job.title} ${location} ${descriptionText}`;
        const mode = workModeFor(combined);
        const skills = contentMatches(combined, skillTerms);
        const sectors = [...new Set([...(config.sectors ?? []), ...contentMatches(combined, sectorTerms)])];
        const contentHash = createHash('sha256').update(JSON.stringify({ title: job.title, content: descriptionText, location, updated: job.updated_at })).digest('hex');
        return [{ source: 'greenhouse', externalId: `${config.boardToken}:${job.id}`, title: job.title, company: config.company, url: job.absolute_url, sourceUrl: job.absolute_url, sourceBoard: config.boardToken, companyDomain: config.companyDomain, location, remote: mode.remote, workMode: mode.mode, locationRestrictions: mode.restrictions, eligibility: 'unknown', eligibilityEvidence: [], skills, sectors, descriptionText, departments: (job.departments ?? []).map(d => d.name).filter((x): x is string => Boolean(x)), offices: (job.offices ?? []).map(o => o.name).filter((x): x is string => Boolean(x)), sourceUpdatedAt: job.updated_at, postedAt: job.first_published, fetchedAt, contentHash } satisfies Opportunity];
      });
    },
  };
}

export function greenhouseBoardsFromEnv(value = process.env.GREENHOUSE_BOARDS ?? ''): GreenhouseBoardConfig[] {
  return value.split(';').map(entry => entry.trim()).filter(Boolean).flatMap(entry => {
    const [boardToken, company, companyDomain, sectors] = entry.split('|');
    if (!boardToken || !company || !greenhouseToken.test(boardToken)) return [];
    return [{ boardToken, company, companyDomain: companyDomain || undefined, sectors: sectors ? sectors.split(',').map(s => s.trim()).filter(Boolean) : [] }];
  });
}

export type PublicJobBoardConfig = { boardToken: string; company: string; companyDomain?: string; sectors?: string[] };
function publicJobConfigFromEnv(value: string, source: string): PublicJobBoardConfig[] { return value.split(';').map(entry => entry.trim()).filter(Boolean).flatMap(entry => { const [boardToken, company, companyDomain, sectors] = entry.split('|'); if (!boardToken || !company) return []; return [{ boardToken, company, companyDomain: companyDomain || undefined, sectors: sectors ? sectors.split(',').map(s => s.trim()).filter(Boolean) : [] }]; }); }
function normalizedPublicJob(source: string, config: PublicJobBoardConfig, item: Record<string, unknown>, id: string, title: string, url: string, description: string, location: string, postedAt?: string, remote = false): Opportunity {
  const combined = `${title} ${location} ${description}`; const mode = workModeFor(combined); const fetchedAt = new Date().toISOString(); return { source, externalId: `${config.boardToken}:${id}`, title, company: config.company, url, sourceUrl: url, sourceBoard: config.boardToken, companyDomain: config.companyDomain, location: location || 'Worldwide', remote: remote || mode.remote, workMode: remote ? 'remote' : mode.mode, locationRestrictions: mode.restrictions, eligibility: 'unknown', eligibilityEvidence: [], skills: contentMatches(combined, skillTerms), sectors: [...new Set([...(config.sectors ?? []), ...contentMatches(combined, sectorTerms)])], descriptionText: description, employmentType: typeof item.employmentType === 'string' ? item.employmentType : undefined, postedAt, fetchedAt, contentHash: createHash('sha256').update(JSON.stringify({ source, id, title, url, description, location, postedAt })).digest('hex') };
}

export function leverBoardSource(config: PublicJobBoardConfig): OpportunitySource { return { id: `lever:${config.boardToken}`, async discover(context = {}) { const response = await (context.fetchImpl ?? fetch)(`https://api.lever.co/v0/postings/${encodeURIComponent(config.boardToken)}?mode=json`, { signal: context.signal ?? AbortSignal.timeout(15000), headers: { accept: 'application/json' } }); if (!response.ok) throw new Error(`Source lever:${config.boardToken} returned HTTP ${response.status}`); const body = await response.json() as Array<Record<string, unknown>>; return body.flatMap(item => { const id = typeof item.id === 'string' ? item.id : ''; const title = typeof item.text === 'string' ? item.text : ''; const url = typeof item.hostedUrl === 'string' ? item.hostedUrl : typeof item.applyUrl === 'string' ? item.applyUrl : ''; const categories = item.categories as Record<string, unknown> | undefined; const location = typeof categories?.location === 'string' ? categories.location : ''; const description = htmlToText(typeof item.descriptionPlain === 'string' ? item.descriptionPlain : typeof item.description === 'string' ? item.description : ''); return id && title && url ? [normalizedPublicJob('lever', config, item, id, title, url, description, location, typeof item.createdAt === 'number' ? new Date(item.createdAt).toISOString() : undefined, item.workplaceType === 'remote')] : []; }); } }; }

export function ashbyBoardSource(config: PublicJobBoardConfig): OpportunitySource { return { id: `ashby:${config.boardToken}`, async discover(context = {}) { const response = await (context.fetchImpl ?? fetch)(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(config.boardToken)}?includeCompensation=true`, { signal: context.signal ?? AbortSignal.timeout(15000), headers: { accept: 'application/json' } }); if (!response.ok) throw new Error(`Source ashby:${config.boardToken} returned HTTP ${response.status}`); const body = await response.json() as { jobs?: Array<Record<string, unknown>> }; return (body.jobs ?? []).flatMap(item => { const id = typeof item.id === 'string' ? item.id : ''; const title = typeof item.title === 'string' ? item.title : ''; const url = typeof item.jobUrl === 'string' ? item.jobUrl : ''; const description = htmlToText(typeof item.descriptionPlain === 'string' ? item.descriptionPlain : typeof item.descriptionHtml === 'string' ? item.descriptionHtml : ''); const location = typeof item.location === 'string' ? item.location : ''; return id && title && url ? [normalizedPublicJob('ashby', config, item, id, title, url, description, location, typeof item.publishedAt === 'string' ? item.publishedAt : undefined, item.isRemote === true)] : []; }); } }; }

export function workableAccountSource(config: PublicJobBoardConfig): OpportunitySource { return { id: `workable:${config.boardToken}`, async discover(context = {}) { const response = await (context.fetchImpl ?? fetch)(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(config.boardToken)}`, { signal: context.signal ?? AbortSignal.timeout(15000), headers: { accept: 'application/json' } }); if (!response.ok) throw new Error(`Source workable:${config.boardToken} returned HTTP ${response.status}`); const body = await response.json() as { jobs?: Array<Record<string, unknown>> }; return (body.jobs ?? []).flatMap(item => { const id = typeof item.shortcode === 'string' ? item.shortcode : typeof item.id === 'string' ? item.id : ''; const title = typeof item.title === 'string' ? item.title : ''; const url = typeof item.url === 'string' ? item.url : `https://apply.workable.com/${config.boardToken}/j/${id}`; const description = htmlToText(typeof item.description === 'string' ? item.description : ''); const location = typeof item.location === 'string' ? item.location : typeof item.city === 'string' ? item.city : ''; return id && title ? [normalizedPublicJob('workable', config, item, id, title, url, description, location, typeof item.created_at === 'string' ? item.created_at : undefined, item.remote === true)] : []; }); } }; }

export function publicJobBoardsFromEnv(value: string, source: string): PublicJobBoardConfig[] { return publicJobConfigFromEnv(value, source); }

export function usajobsSource(keyword: string, apiKey = process.env.USAJOBS_API_KEY, email = process.env.USAJOBS_EMAIL): OpportunitySource { return { id: `usajobs:${keyword}`, async discover(context = {}) { if (!apiKey || !email) return []; const endpoint = `https://data.usajobs.gov/api/Search?Keyword=${encodeURIComponent(keyword)}&ResultsPerPage=100`; const response = await (context.fetchImpl ?? fetch)(endpoint, { signal: context.signal ?? AbortSignal.timeout(15000), headers: { Host: 'data.usajobs.gov', 'User-Agent': email, 'Authorization-Key': apiKey, accept: 'application/json' } }); if (!response.ok) throw new Error(`Source usajobs:${keyword} returned HTTP ${response.status}`); const body = await response.json() as { SearchResult?: { SearchResultItems?: Array<Record<string, unknown>> } }; return (body.SearchResult?.SearchResultItems ?? []).flatMap(item => { const matched = item.MatchedObjectDescriptor as Record<string, unknown> | undefined; const id = typeof matched?.PositionID === 'string' ? matched.PositionID : ''; const title = typeof matched?.PositionTitle === 'string' ? matched.PositionTitle : ''; const url = typeof matched?.PositionURI === 'string' ? matched.PositionURI : ''; const location = Array.isArray(matched?.PositionLocation) ? (matched.PositionLocation[0] as Record<string, unknown> | undefined)?.LocationName : ''; const description = typeof matched?.UserArea === 'string' ? matched.UserArea : ''; const itemData = matched ?? {}; return id && title && url ? [normalizedPublicJob('usajobs', { boardToken: 'USAJOBS', company: 'USAJOBS', sectors: ['government', 'public sector'] }, itemData, id, title, url, description, typeof location === 'string' ? location : '', typeof matched?.PublicationStartDate === 'string' ? matched.PublicationStartDate : undefined)] : []; }); } }; }

export function usajobsKeywordsFromEnv(value = process.env.USAJOBS_KEYWORDS ?? ''): string[] { return value.split(',').map(item => item.trim()).filter(Boolean); }
