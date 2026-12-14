import { createHash } from 'node:crypto';

export type UsageKind = 'generation' | 'embedding' | 'rerank';
export type UsageRecord = { key: string; kind: UsageKind; model: string; inputTokens: number; outputTokens: number; estimatedCostUsd: number; createdAt: string };

/** Provider-neutral guard used before making a paid AI call. */
export class UsageBudget {
  private spent = 0;
  private readonly records: UsageRecord[] = [];
  private readonly limitUsd: number;
  private readonly now: () => string;
  constructor(limitUsd: number, now: () => string = () => new Date().toISOString()) {
    this.limitUsd = limitUsd; this.now = now;
    if (!Number.isFinite(limitUsd) || limitUsd < 0) throw new Error('Usage budget must be a non-negative number');
  }
  get totalUsd() { return this.spent; }
  get history() { return [...this.records]; }
  canSpend(cost: number) { return Number.isFinite(cost) && cost >= 0 && this.spent + cost <= this.limitUsd; }
  record(input: Omit<UsageRecord, 'createdAt'>) {
    if (!input.key || !input.model || !['generation', 'embedding', 'rerank'].includes(input.kind)) throw new Error('Invalid AI usage metadata');
    if (!Number.isSafeInteger(input.inputTokens) || input.inputTokens < 0 || !Number.isSafeInteger(input.outputTokens) || input.outputTokens < 0 || !Number.isFinite(input.estimatedCostUsd) || input.estimatedCostUsd < 0) throw new Error('Invalid AI usage metadata');
    if (!this.canSpend(input.estimatedCostUsd)) throw new Error(`AI usage budget exceeded (${this.limitUsd.toFixed(2)} USD)`);
    this.spent += input.estimatedCostUsd; this.records.push({ ...input, createdAt: this.now() });
  }
}

export function usageCacheKey(kind: UsageKind, model: string, input: unknown, version = 'v1') {
  const canonical = canonicalise(input);
  return createHash('sha256').update(JSON.stringify([version, kind, model, canonical])).digest('hex');
}

function canonicalise(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') { if (!Number.isFinite(value)) throw new Error('Cache input contains a non-finite number'); return value; }
  if (typeof value !== 'object') throw new Error('Cache input must contain only JSON-compatible values');
  if (seen.has(value)) throw new Error('Cache input cannot contain cycles');
  const prototype = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && prototype !== Object.prototype && prototype !== null) throw new Error('Cache input must contain only JSON-compatible values');
  seen.add(value);
  let result: unknown;
  if (Array.isArray(value)) result = value.map(item => canonicalise(item, seen));
  else result = Object.fromEntries(Object.keys(value).sort().map(key => [key, canonicalise((value as Record<string, unknown>)[key], seen)]));
  seen.delete(value);
  return result;
}

export type RateLimit = { capacity: number; refillPerSecond: number };
type Bucket = RateLimit & { tokens: number; updated: number };
export class UsageRateLimiter {
  private readonly buckets = new Map<string, Bucket>();
  private readonly now: () => number;
  constructor(limits: Record<string, RateLimit>, now: () => number = () => Date.now()) {
    this.now = now;
    for (const [provider, limit] of Object.entries(limits)) {
      if (!Number.isSafeInteger(limit.capacity) || limit.capacity < 1 || !Number.isFinite(limit.refillPerSecond) || limit.refillPerSecond <= 0) throw new Error(`Invalid rate limit for ${provider}`);
      this.buckets.set(provider, { ...limit, tokens: limit.capacity, updated: this.now() });
    }
  }
  tryAcquire(provider: string) {
    const bucket = this.buckets.get(provider); if (!bucket) throw new Error(`Unknown rate-limited provider: ${provider}`);
    const now = this.now(); bucket.tokens = Math.min(bucket.capacity, bucket.tokens + Math.max(0, now - bucket.updated) / 1000 * bucket.refillPerSecond); bucket.updated = now;
    if (bucket.tokens < 1) return false; bucket.tokens -= 1; return true;
  }
  async acquire(provider: string, signal?: AbortSignal) {
    if (!this.buckets.has(provider)) throw new Error(`Unknown rate-limited provider: ${provider}`);
    if (signal?.aborted) throw signal.reason;
    while (!this.tryAcquire(provider)) {
      if (signal?.aborted) throw signal.reason;
      await abortableDelay(1000, signal);
    }
  }
}

export async function withRetry<T>(operation: (attempt: number) => Promise<T>, options: { attempts?: number; baseDelayMs?: number; jitterRatio?: number; retryAfterMs?: number | ((error: unknown) => number | undefined); signal?: AbortSignal; shouldRetry?: (error: unknown) => boolean } = {}) {
  const attempts = options.attempts ?? 1; const base = options.baseDelayMs ?? 250; const jitterRatio = options.jitterRatio ?? 0.1;
  if (!Number.isSafeInteger(attempts) || attempts < 1 || attempts > 8 || !Number.isFinite(base) || base < 0 || !Number.isFinite(jitterRatio) || jitterRatio < 0 || jitterRatio > 1) throw new Error('Invalid retry options');
  if (typeof options.retryAfterMs === 'number' && (!Number.isFinite(options.retryAfterMs) || options.retryAfterMs < 0)) throw new Error('Invalid retry options');
  if (attempts > 1 && !options.shouldRetry) throw new Error('A transient-error predicate is required for retries');
  for (let attempt = 1; attempt <= attempts; attempt++) {
    if (options.signal?.aborted) throw options.signal.reason;
    try { return await operation(attempt); } catch (error) {
      if (attempt === attempts || !options.shouldRetry?.(error)) throw error;
      const retryAfter = typeof options.retryAfterMs === 'function' ? options.retryAfterMs(error) : options.retryAfterMs;
      if (retryAfter !== undefined && (!Number.isFinite(retryAfter) || retryAfter < 0)) throw new Error('Invalid retry-after delay');
      const jitter = 1 + (Math.random() * 2 - 1) * jitterRatio;
      const delay = Math.max(base * 2 ** (attempt - 1) * jitter, retryAfter ?? 0);
      await abortableDelay(Math.min(30_000, Math.max(0, delay)), options.signal);
    }
  }
  throw new Error('Unreachable retry state');
}

async function abortableDelay(delayMs: number, signal?: AbortSignal) {
  if (signal?.aborted) throw signal.reason;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const done = () => { if (!settled) { settled = true; signal?.removeEventListener('abort', onAbort); resolve(); } };
    const onAbort = () => { clearTimeout(timer); if (!settled) { settled = true; reject(signal?.reason); } };
    const timer = setTimeout(done, delayMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
