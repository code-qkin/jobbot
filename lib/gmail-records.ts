import { createHash, randomUUID } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import type { EmailCategory, ClassifiedEmail } from './email-classifier.ts';

export type GmailMessageRecord = ClassifiedEmail & { recordId: string; firstSeenAt: string; lastSeenAt: string; revision: number; ownerCategory?: EmailCategory; ownerCorrectedAt?: string };
const read = () => setting<GmailMessageRecord[]>('gmail-messages') ?? [];
const write = (items: GmailMessageRecord[]) => setSetting('gmail-messages', items.slice(0, 5000));

export function upsertGmailMessages(messages: ClassifiedEmail[]): GmailMessageRecord[] {
  const existing = read(); const byProviderId = new Map(existing.map(item => [item.id, item])); const now = new Date().toISOString();
  for (const message of messages) {
    const old = byProviderId.get(message.id);
    byProviderId.set(message.id, old ? { ...old, ...message, recordId: old.recordId, firstSeenAt: old.firstSeenAt, lastSeenAt: now, revision: old.revision } : { ...message, recordId: randomUUID(), firstSeenAt: now, lastSeenAt: now, revision: 1 });
  }
  const next = [...byProviderId.values()]; write(next); return next;
}
export function listGmailMessages(category?: EmailCategory): GmailMessageRecord[] { return read().filter(item => !category || (item.ownerCategory ?? item.classification.category) === category); }
export function correctGmailCategory(recordId: string, category: EmailCategory, expectedRevision: number): GmailMessageRecord | null { const items = read(); const index = items.findIndex(item => item.recordId === recordId); if (index < 0) return null; const item = items[index]; if (item.revision !== expectedRevision) throw new Error('Message changed; refresh before correcting it'); items[index] = { ...item, ownerCategory: category, ownerCorrectedAt: new Date().toISOString(), revision: item.revision + 1 }; write(items); return items[index]; }
export function messageCategory(item: GmailMessageRecord): EmailCategory { return item.ownerCategory ?? item.classification.category; }
export function messageFingerprint(item: GmailMessageRecord, suffix = '') { return createHash('sha256').update(`gmail:${item.id}:${messageCategory(item)}:${suffix}`).digest('hex'); }
