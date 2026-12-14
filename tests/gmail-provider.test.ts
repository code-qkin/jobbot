import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRawMime, findSentMessageByMessageId, sendGmailMessage } from '../lib/gmail-provider.ts';
import type { EmailDraftVersion, EmailSendAttempt } from '../lib/gmail-drafts.ts';

const draft: EmailDraftVersion = { id: 'draft-version', draftId: 'draft', number: 1, purpose: 'cold_outreach', to: ['person@example.test'], cc: [], recipientProvenance: { 'person@example.test': 'owner source' }, subject: 'Hello', textBody: 'Line one\nLine two', manifestSha256: 'a'.repeat(64), createdAt: new Date().toISOString() };
const attempt: EmailSendAttempt = { id: 'attempt', draftVersionId: draft.id, approvalId: 'approval', idempotencyKey: 'b'.repeat(64), messageId: '<jobbot-b@example.test>', state: 'sending', startedAt: new Date().toISOString() };

test('MIME construction is deterministic, plain text and includes the attempt Message-ID', () => {
  const raw = buildRawMime('owner@example.test', draft, attempt); const decoded = Buffer.from(raw.replaceAll('-', '+').replaceAll('_', '/') + '==', 'base64').toString('utf8');
  assert.match(decoded, /Message-ID: <jobbot-b@example.test>/); assert.match(decoded, /Line one\r\nLine two/); assert.equal(buildRawMime('owner@example.test', draft, attempt), raw);
});

test('provider adapter returns provider IDs and searches Sent mail by deterministic Message-ID', async () => {
  const calls: string[] = []; const fetchImpl: typeof fetch = async (input, init) => { calls.push(String(input)); if (String(input).includes('/send')) return Response.json({ id: 'gmail-1', threadId: 'thread-1' }); return Response.json({ messages: [{ id: 'gmail-1', threadId: 'thread-1' }] }); };
  const sent = await sendGmailMessage('token', 'owner@example.test', draft, attempt, fetchImpl); assert.deepEqual(sent, { providerMessageId: 'gmail-1', providerThreadId: 'thread-1' });
  const match = await findSentMessageByMessageId('token', attempt.messageId, fetchImpl); assert.deepEqual(match, sent); assert.match(calls[1], /rfc822msgid/);
});
