import { randomUUID } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import { usageCacheKey, type UsageKind } from './usage.ts';

export type AiProvider = 'groq' | 'voyage';
export type AiReservation = { id: string; key: string; provider: AiProvider; kind: UsageKind; model: string; estimatedCostUsd: number; createdAt: string; expiresAt: string; status: 'reserved' | 'committed' | 'failed' };
export type AiUsageEvent = { reservationId: string; provider: AiProvider; kind: UsageKind; model: string; inputUnits: number; outputUnits: number; estimatedCostUsd: number; status: 'committed' | 'failed'; error?: string; createdAt: string };
export type AiCacheEntry = { key: string; provider: AiProvider; model: string; value: unknown; createdAt: string; expiresAt?: string };
const reservations = () => setting<AiReservation[]>('ai_reservations') ?? [];
const events = () => setting<AiUsageEvent[]>('ai_usage_events') ?? [];
const cache = () => setting<AiCacheEntry[]>('ai_cache') ?? [];
const now = () => new Date();

function persistReservations(value: AiReservation[]) { setSetting('ai_reservations', value.slice(-5000)); }
function persistEvents(value: AiUsageEvent[]) { setSetting('ai_usage_events', value.slice(-10000)); }
function persistCache(value: AiCacheEntry[]) { setSetting('ai_cache', value.slice(-5000)); }
function capFor(provider: AiProvider) { const raw = process.env[provider === 'groq' ? 'GROQ_MONTHLY_REQUEST_CAP' : 'VOYAGE_MONTHLY_REQUEST_CAP']; return raw ? Number(raw) : Number.POSITIVE_INFINITY; }
function monthStart() { const date = now(); return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-01`; }

export function reserveAiWork(input: { provider: AiProvider; kind: UsageKind; model: string; operation: string; payload: unknown; estimatedCostUsd?: number; ttlMs?: number }) {
  const key = usageCacheKey(input.kind, input.model, { operation: input.operation, payload: input.payload });
  const cached = cache().find(item => item.key === key && (!item.expiresAt || new Date(item.expiresAt) > now()));
  if (cached) return { key, cached: cached.value, reservation: null };
  const current = reservations().filter(item => item.status === 'reserved' && new Date(item.expiresAt) > now() && item.key === key)[0];
  if (current) return { key, cached: undefined, reservation: null, inFlight: true };
  const monthlyEvents = events().filter(item => item.createdAt >= monthStart() && item.provider === input.provider);
  if (monthlyEvents.length >= capFor(input.provider)) throw new Error(`${input.provider} request cap reached`);
  const cost = input.estimatedCostUsd ?? 0;
  const budget = Number(process.env.AI_MONTHLY_BUDGET_USD ?? 0);
  const spent = monthlyEvents.reduce((sum, item) => sum + item.estimatedCostUsd, 0);
  if (spent + cost > budget && !(process.env.AI_FREE_TIER_ONLY === 'true' && cost === 0)) throw new Error('AI paid budget exceeded');
  const created = now(); const reservation = { id: randomUUID(), key, provider: input.provider, kind: input.kind, model: input.model, estimatedCostUsd: cost, createdAt: created.toISOString(), expiresAt: new Date(created.getTime() + (input.ttlMs ?? 60_000)).toISOString(), status: 'reserved' as const };
  persistReservations([...reservations(), reservation]); return { key, cached: undefined, reservation, inFlight: false };
}

export function commitAiWork(reservationId: string, value: unknown, usage: { inputUnits: number; outputUnits: number }) { const list = reservations(); const reservation = list.find(item => item.id === reservationId); if (!reservation || reservation.status !== 'reserved') throw new Error('AI reservation is not active'); reservation.status = 'committed'; persistReservations(list); persistEvents([...events(), { reservationId, provider: reservation.provider, kind: reservation.kind, model: reservation.model, inputUnits: usage.inputUnits, outputUnits: usage.outputUnits, estimatedCostUsd: reservation.estimatedCostUsd, status: 'committed', createdAt: now().toISOString() }]); persistCache([...cache(), { key: reservation.key, provider: reservation.provider, model: reservation.model, value, createdAt: now().toISOString() }]); return value; }
export function failAiWork(reservationId: string, error: string) { const list = reservations(); const reservation = list.find(item => item.id === reservationId); if (!reservation || reservation.status !== 'reserved') return; reservation.status = 'failed'; persistReservations(list); persistEvents([...events(), { reservationId, provider: reservation.provider, kind: reservation.kind, model: reservation.model, inputUnits: 0, outputUnits: 0, estimatedCostUsd: 0, status: 'failed', error: error.slice(0, 500), createdAt: now().toISOString() }]); }
export function aiUsageSummary() { const start = monthStart(); const list = events().filter(item => item.createdAt >= start); return { month: start.slice(0, 7), events: list.length, byProvider: { groq: list.filter(item => item.provider === 'groq').length, voyage: list.filter(item => item.provider === 'voyage').length }, estimatedCostUsd: list.reduce((sum, item) => sum + item.estimatedCostUsd, 0), cacheEntries: cache().length, freeTierOnly: process.env.AI_FREE_TIER_ONLY === 'true' }; }

export type ProviderFetch = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
export function groqProvider(fetchImpl: ProviderFetch = fetch) { return { async generateJSON<T>(prompt: string): Promise<T> { const apiKey = process.env.GROQ_API_KEY; const model = process.env.GROQ_MODEL; if (!apiKey || !model) throw new Error('Groq provider is not configured'); const response = await fetchImpl('https://api.groq.com/openai/v1/chat/completions', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, temperature: 0, response_format: { type: 'json_object' }, messages: [{ role: 'user', content: prompt }] }), signal: AbortSignal.timeout(20_000) }); if (!response.ok) throw new Error(`Groq request failed (${response.status})`); const body = await response.json() as { choices?: Array<{ message?: { content?: string } }> }; const content = body.choices?.[0]?.message?.content; if (!content) throw new Error('Groq returned no content'); return JSON.parse(content) as T; } }; }
export function voyageProvider(fetchImpl: ProviderFetch = fetch) { return { async embed(input: string[]): Promise<number[][]> { const apiKey = process.env.VOYAGE_API_KEY; const model = process.env.VOYAGE_EMBED_MODEL; if (!apiKey || !model) throw new Error('Voyage provider is not configured'); const response = await fetchImpl('https://api.voyageai.com/v1/embeddings', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, input }), signal: AbortSignal.timeout(20_000) }); if (!response.ok) throw new Error(`Voyage embedding request failed (${response.status})`); const body = await response.json() as { data?: Array<{ embedding?: number[] }> }; if (!Array.isArray(body.data) || body.data.some(item => !Array.isArray(item.embedding))) throw new Error('Voyage returned invalid embeddings'); return body.data.map(item => item.embedding as number[]); }, async rerank(query: string, documents: string[], topK = 5) { const apiKey = process.env.VOYAGE_API_KEY; const model = process.env.VOYAGE_RERANK_MODEL; if (!apiKey || !model) throw new Error('Voyage reranker is not configured'); const response = await fetchImpl('https://api.voyageai.com/v1/rerank', { method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' }, body: JSON.stringify({ model, query, documents, top_k: topK }), signal: AbortSignal.timeout(20_000) }); if (!response.ok) throw new Error(`Voyage rerank request failed (${response.status})`); const body = await response.json() as { data?: unknown[] }; if (!Array.isArray(body.data)) throw new Error('Voyage returned invalid rerank results'); return body.data; } }; }
