import { randomUUID } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import type { Opportunity } from './discovery.ts';

export type ReviewState = 'new' | 'saved' | 'rejected' | 'approved';
export type QueuedOpportunity = Opportunity & { id: string; state: ReviewState; discoveredAt: string };
const read = () => setting<QueuedOpportunity[]>('opportunities') ?? [];
const write = (items: QueuedOpportunity[]) => setSetting('opportunities', items.slice(0, 2000));

export function upsertOpportunities(items: Opportunity[]): QueuedOpportunity[] {
  const existing = read(); const byKey = new Map(existing.map(item => [`${item.source}:${item.externalId}`, item]));
  for (const item of items) { const key = `${item.source}:${item.externalId}`; const existingItem = byKey.get(key); if (existingItem) byKey.set(key, { ...existingItem, ...item, id: existingItem.id, state: existingItem.state, discoveredAt: existingItem.discoveredAt }); else byKey.set(key, { ...item, id: randomUUID(), state: 'new', discoveredAt: new Date().toISOString() }); }
  const next = [...byKey.values()]; write(next); return next;
}
export function listOpportunities(state?: ReviewState): QueuedOpportunity[] { return read().filter(item => !state || item.state === state); }
export function setOpportunityState(id: string, state: ReviewState): QueuedOpportunity | null { const items = read(); const item = items.find(entry => entry.id === id); if (!item) return null; item.state = state; write(items); return item; }
