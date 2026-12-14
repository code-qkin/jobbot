import test from 'node:test';
import assert from 'node:assert/strict';
import { approveDraft, createDraft, createSendAttempt, markSendAttempt, reviseDraft } from '../lib/gmail-drafts.ts';
import { GMAIL_SCOPE, GMAIL_SEND_SCOPE } from '../lib/gmail-oauth.ts';
import { setSetting } from '../lib/store.ts';

const draftInput = { purpose: 'cold_outreach' as const, to: ['Hiring@example.test'], recipientProvenance: { 'hiring@example.test': 'Owner-confirmed company contact from the company site' }, subject: 'A question about the AI role', textBody: 'Hello, I would like to share a concise introduction and ask about the role.' };

test('Gmail drafts are immutable versions and exact approvals', () => {
  const draft = createDraft(draftInput); const version = draft.versions[0];
  const revised = reviseDraft(draft.id, { ...draftInput, subject: 'A revised question about the AI role' }, draft.revision)!;
  assert.equal(revised.approvals[0]?.status, undefined);
  assert.equal(revised.versions.length, 2);
  assert.throws(() => approveDraft(revised.id, version.id, version.manifestSha256, revised.revision), /current draft version/);
  const approved = approveDraft(revised.id, revised.currentVersionId, revised.versions[1].manifestSha256, revised.revision)!;
  assert.equal(approved.approvals[0].status, 'active');
  assert.throws(() => createSendAttempt(approved.id, approved.revision), /Send-enabled Gmail reconnect is required/);
});

test('Gmail drafts require provenance for every recipient', () => {
  assert.throws(() => createDraft({ ...draftInput, to: ['a@example.test', 'b@example.test'], recipientProvenance: { 'a@example.test': 'source' } }), /Every recipient requires stored provenance/);
  assert.throws(() => createDraft({ ...draftInput, cc: ['cc@example.test'] }), /Every recipient requires stored provenance/);
  assert.throws(() => createDraft({ ...draftInput, subject: 'Hello\r\nBcc: hidden@example.test' }), /single line/);
});

test('send attempts are idempotent and sent state requires provider evidence', () => {
  setSetting('gmail-connection', { email: 'owner@example.test', encryptedRefreshToken: 'fixture', connectedAt: new Date().toISOString(), scope: `${GMAIL_SCOPE} ${GMAIL_SEND_SCOPE}` });
  const draft = createDraft(draftInput); const version = draft.versions[0]; const approved = approveDraft(draft.id, version.id, version.manifestSha256, draft.revision)!;
  const first = createSendAttempt(approved.id, approved.revision)!; const duplicate = createSendAttempt(approved.id, approved.revision)!;
  assert.equal(first.attempt.id, duplicate.attempt.id); assert.equal(first.attempt.messageId, duplicate.attempt.messageId);
  markSendAttempt(first.attempt.id, 'sending');
  assert.throws(() => markSendAttempt(first.attempt.id, 'sent'), /provider message ID/);
  const sent = markSendAttempt(first.attempt.id, 'sent', { providerMessageId: 'gmail-message-1', providerThreadId: 'gmail-thread-1' })!;
  assert.equal(sent.providerMessageId, 'gmail-message-1'); assert.match(sent.messageId, /^<jobbot-/);
  assert.throws(() => markSendAttempt(first.attempt.id, 'sending'), /Invalid send transition/);
});
