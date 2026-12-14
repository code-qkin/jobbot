export type CompanyResearchPerson = { name: string; role: string; email?: string; source?: string };
export type CompanyResearch = {
  company: string;
  domain?: string;
  summary?: string;
  websiteTitle?: string;
  websiteDescription?: string;
  publicEmails: string[];
  people: CompanyResearchPerson[];
  identifiers?: { jurisdiction?: string; companyNumber?: string; status?: string };
  sources: Array<{ label: string; url: string }>;
  warnings: string[];
};
type WikidataEntity = { claims?: Record<string, Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>>; labels?: { en?: { value?: string } } };

const timeout = (ms: number) => AbortSignal.timeout(ms);
const clean = (value: string) => value.replace(/\s+/g, ' ').trim();
const decode = (value: string) => value.replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/&lt;/gi, '<').replace(/&gt;/gi, '>');

async function json<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { signal: timeout(8000), headers: { accept: 'application/json', 'user-agent': 'Jobbot research client' }, cache: 'no-store' });
    return response.ok ? await response.json() as T : null;
  } catch { return null; }
}

async function websiteResearch(domain?: string) {
  if (!domain) return { title: undefined, description: undefined, emails: [] as string[] };
  const normalized = domain.replace(/^https?:\/\//i, '').replace(/\/$/, '').split('/')[0];
  try {
    const response = await fetch(`https://${normalized}`, { signal: timeout(8000), headers: { accept: 'text/html', 'user-agent': 'Jobbot research client' }, cache: 'no-store' });
    if (!response.ok) return { title: undefined, description: undefined, emails: [] as string[] };
    const html = (await response.text()).slice(0, 500000);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
    const description = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i)?.[1] ?? html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i)?.[1];
    const emails = [...new Set((html.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) ?? []).map(value => value.toLowerCase()).filter(value => !value.endsWith(`@${normalized}`) || value.startsWith('contact@') || value.startsWith('hello@') || value.startsWith('info@') || value.startsWith('careers@')))].slice(0, 8);
    return { title: title ? clean(decode(title)) : undefined, description: description ? clean(decode(description)) : undefined, emails };
  } catch { return { title: undefined, description: undefined, emails: [] as string[] }; }
}

async function wikidataResearch(company: string) {
  const search = await json<{ search?: Array<{ id: string }> }>(`https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(company)}&language=en&format=json&limit=1`);
  const id = search?.search?.[0]?.id;
  if (!id) return { people: [] as CompanyResearchPerson[], summary: undefined as string | undefined };
  const entity = await json<{ entities?: Record<string, WikidataEntity> }>(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${id}&props=claims&format=json`);
  const claims = entity?.entities?.[id]?.claims ?? {};
  const ids = [...new Set(['P169', 'P112'].flatMap(property => (claims[property] ?? []).map(claim => claim.mainsnak?.datavalue?.value?.id).filter((value): value is string => Boolean(value))))];
  if (!ids.length) return { people: [] as CompanyResearchPerson[], summary: undefined as string | undefined };
  const labels = await json<{ entities?: Record<string, WikidataEntity> }>(`https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${ids.join('|')}&props=labels&languages=en&format=json`);
  const people: CompanyResearchPerson[] = [];
  for (const property of ['P169', 'P112']) for (const claim of claims[property] ?? []) {
    const personId = claim.mainsnak?.datavalue?.value?.id;
    const name = personId ? labels?.entities?.[personId]?.labels?.en?.value : undefined;
    if (name) people.push({ name, role: property === 'P169' ? 'CEO / chief executive' : 'Founder', source: `https://www.wikidata.org/wiki/${id}` });
  }
  return { people: people.slice(0, 6), summary: undefined as string | undefined };
}

export async function researchCompany(company: string, domain?: string): Promise<CompanyResearch> {
  const query = encodeURIComponent(company.trim());
  const website = await websiteResearch(domain);
  const [corporate, wiki, wikidata] = await Promise.all([
    json<{ results?: { companies?: Array<{ name?: string; jurisdiction_code?: string; company_number?: string; current_status?: string; opencorporates_url?: string }> } }>(`https://api.opencorporates.com/v0.4/companies/search?q=${query}&per_page=3`),
    json<{ extract?: string; content_urls?: { desktop?: { page?: string } } }>(`https://en.wikipedia.org/api/rest_v1/page/summary/${query.replace(/%20/g, '_')}`),
    wikidataResearch(company),
  ]);
  const match = corporate?.results?.companies?.[0];
  const sources: CompanyResearch['sources'] = [];
  if (domain) sources.push({ label: 'Official website', url: `https://${domain.replace(/^https?:\/\//i, '')}` });
  if (wiki?.content_urls?.desktop?.page) sources.push({ label: 'Wikipedia', url: wiki.content_urls.desktop.page });
  if (match?.opencorporates_url) sources.push({ label: 'OpenCorporates', url: match.opencorporates_url });
  sources.push({ label: 'Wikidata', url: `https://www.wikidata.org/wiki/Special:Search?search=${query}` });
  return {
    company,
    domain,
    summary: wiki?.extract,
    websiteTitle: website.title,
    websiteDescription: website.description,
    publicEmails: website.emails,
    people: wikidata.people,
    identifiers: match ? { jurisdiction: match.jurisdiction_code, companyNumber: match.company_number, status: match.current_status } : undefined,
    sources,
    warnings: ['Leadership and email data are public-source matches and must be verified before outreach.', ...(website.emails.length ? [] : ['No public company email was found on the official homepage.'])],
  };
}
