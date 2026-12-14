import test from 'node:test';
import assert from 'node:assert/strict';
import { correctGmailCategory, upsertGmailMessages } from '../lib/gmail-records.ts';
import { listNotifications, upsertNotifications } from '../lib/notifications.ts';
import { listInvitationSignals, upsertInvitationSignal } from '../lib/invitation-signals.ts';

const makeMessage = (id: string) => ({ id, threadId: `thread-${id}`, from: 'Recruiter <jobs@example.test>', subject: 'Interview invitation', date: '2026-09-20T10:00:00Z', snippet: 'Interview on 2026-09-24T14:00:00+01:00 WAT', unread: true, classification: { category: 'interview' as const, confidence: 0.9, reason: 'Interview signal', source: 'rules' as const } });

test('Gmail sync is idempotent and preserves owner correction', () => {
  const message = makeMessage('gmail-1'); const first = upsertGmailMessages([message])[0];
  const corrected = correctGmailCategory(first.recordId, 'company', first.revision)!;
  const second = upsertGmailMessages([{ ...message, snippet: 'Updated preview' }])[0];
  assert.equal(second.recordId, first.recordId);
  assert.equal(second.ownerCategory, 'company');
  assert.equal(second.revision, corrected.revision);
});

test('notification reconciliation resolves a superseded category', () => {
  const record = upsertGmailMessages([makeMessage('gmail-2')]).find(item => item.id === 'gmail-2')!; upsertNotifications([record]);
  const corrected = correctGmailCategory(record.recordId, 'company', record.revision)!; upsertNotifications([corrected]);
  const alerts = listNotifications();
  assert.equal(alerts.filter(item => item.kind === 'interview' && item.state === 'resolved').length, 1);
  assert.equal(alerts.filter(item => item.kind === 'company_follow_up' && item.state === 'new').length, 1);
});

test('invitation extraction is persisted and idempotent', () => {
  const record = upsertGmailMessages([makeMessage('gmail-3')]).find(item => item.id === 'gmail-3')!;
  const first = upsertInvitationSignal(record)!; const second = upsertInvitationSignal(record)!;
  assert.equal(first.id, second.id);
  assert.equal(listInvitationSignals().filter(item => item.messageRecordId === record.recordId).length, 1);
  assert.equal(first.timezone, 'WAT');
});
