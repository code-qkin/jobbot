import { randomUUID, createHash } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import { listOpportunities, type QueuedOpportunity } from './opportunity-queue.ts';
import { listProjects, type QueuedProject } from './project-queue.ts';

export type WatchSourceKind = 'opportunity' | 'project';
export type WatchState = 'watching' | 'applied' | 'dismissed' | 'archived';
export type WatchEntry = { id: string; sourceKind: WatchSourceKind; sourceId: string; sourceSnapshotHash: string; state: WatchState; priority: 'low' | 'normal' | 'high'; notes: string; savedAt: string; updatedAt: string; lastViewedAt?: string };

const read = () => setting<WatchEntry[]>('watchlist') ?? [];
const write = (items: WatchEntry[]) => setSetting('watchlist', items.slice(0, 2000));
const snapshot = (source: QueuedOpportunity | QueuedProject) => source.contentHash || createHash('sha256').update(JSON.stringify(source)).digest('hex');

export function listWatchlist(state?: WatchState): WatchEntry[] {
  const existing = read(); const keys = new Set(existing.map(item => `${item.sourceKind}:${item.sourceId}`)); const migrated = [...existing]; const now = new Date().toISOString();
  for (const item of listOpportunities('saved')) if (!keys.has(`opportunity:${item.id}`)) migrated.push({ id: randomUUID(), sourceKind: 'opportunity', sourceId: item.id, sourceSnapshotHash: snapshot(item), state: 'watching', priority: 'normal', notes: '', savedAt: now, updatedAt: now });
  for (const item of listProjects('watching')) if (!keys.has(`project:${item.id}`)) migrated.push({ id: randomUUID(), sourceKind: 'project', sourceId: item.id, sourceSnapshotHash: snapshot(item), state: 'watching', priority: 'normal', notes: '', savedAt: now, updatedAt: now });
  if (migrated.length !== existing.length) write(migrated);
  return migrated.filter(item => !state || item.state === state);
}

export function findWatchEntry(id: string): WatchEntry | null { return listWatchlist().find(item => item.id === id) ?? null; }
export function findActiveWatchForSource(sourceKind: WatchSourceKind, sourceId: string): WatchEntry | null { return listWatchlist().find(item => item.sourceKind === sourceKind && item.sourceId === sourceId && ['watching', 'applied'].includes(item.state)) ?? null; }

export function addWatchEntry(sourceKind: WatchSourceKind, sourceId: string, priority: WatchEntry['priority'] = 'normal'): WatchEntry {
  const current = findActiveWatchForSource(sourceKind, sourceId); if (current) return current;
  const source = sourceKind === 'opportunity' ? listOpportunities().find(item => item.id === sourceId) : listProjects().find(item => item.id === sourceId); if (!source) throw new Error('Source record not found');
  const now = new Date().toISOString(); const entry: WatchEntry = { id: randomUUID(), sourceKind, sourceId, sourceSnapshotHash: snapshot(source), state: 'watching', priority, notes: '', savedAt: now, updatedAt: now }; write([...read(), entry]); return entry;
}

export function updateWatchEntry(id: string, patch: Partial<Pick<WatchEntry, 'state' | 'priority' | 'notes' | 'lastViewedAt'>>): WatchEntry | null { const items = read(); const index = items.findIndex(item => item.id === id); if (index < 0) return null; items[index] = { ...items[index], ...patch, updatedAt: new Date().toISOString() }; write(items); return items[index]; }
