import { randomUUID } from 'node:crypto';
import type { GmailMessageRecord } from './gmail-records.ts';
import { setting, setSetting } from './store.ts';

export type InvitationSignal = { id: string; messageRecordId: string; messageId: string; threadId: string; kind: 'interview' | 'assessment' | 'scheduling' | 'deadline'; candidateDateTime?: string; timezone?: string; sourceExcerpt: string; confidence: number; state: 'review' | 'confirmed' | 'corrected' | 'rejected'; revision: number; createdAt: string; reviewedAt?: string };
const read = () => setting<InvitationSignal[]>('invitation-signals') ?? [];
const write = (items: InvitationSignal[]) => setSetting('invitation-signals', items.slice(0, 2000));
const datePattern = /\b(20\d{2}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:Z|[+-]\d{2}:?\d{2})?)?)\b/;
export function extractInvitationSignal(message: GmailMessageRecord, bodyText = ''): InvitationSignal | null {
  const text = `${message.subject}\n${message.snippet}\n${bodyText}`.slice(0, 50_000); const category = message.ownerCategory ?? message.classification.category;
  if (category !== 'interview' && category !== 'assessment') return null;
  const candidateDateTime = text.match(datePattern)?.[1]; const timezone = text.match(/\b(?:UTC|GMT|WAT|EST|PST|CET|EAT)(?:[+-]\d{1,2})?\b/i)?.[0];
  return { id: randomUUID(), messageRecordId: message.recordId, messageId: message.id, threadId: message.threadId, kind: category, candidateDateTime, timezone, sourceExcerpt: text.slice(0, 500), confidence: candidateDateTime ? (timezone ? 0.9 : 0.72) : 0.5, state: 'review', revision: 1, createdAt: new Date().toISOString() };
}
export function upsertInvitationSignal(message: GmailMessageRecord): InvitationSignal | null { const items = read(); const existing = items.find(item => item.messageRecordId === message.recordId); if (existing) return existing; const signal = extractInvitationSignal(message); if (!signal) return null; write([signal, ...items]); return signal; }
export function listInvitationSignals() { return read(); }
export function reviewInvitationSignal(id: string, state: InvitationSignal['state'], expectedRevision: number, correction?: { candidateDateTime?: string; timezone?: string }) { const items = read(); const item = items.find(signal => signal.id === id); if (!item) return null; if (item.revision !== expectedRevision) throw new Error('Invitation changed; refresh before reviewing'); if (state === 'corrected' && !correction?.candidateDateTime) throw new Error('A corrected date and time is required'); Object.assign(item, correction ?? {}, { state, revision: item.revision + 1, reviewedAt: new Date().toISOString() }); write(items); return item; }
