import { test } from 'node:test';
import assert from 'node:assert/strict';
import { beginGmail, consumeGmailAttempt, finishGmail, GMAIL_SCOPE, GMAIL_SEND_SCOPE, gmailStatus, readRecentGmail, seal, unseal } from '../lib/gmail-oauth.ts';
import { setting } from '../lib/store.ts';
import { classifyByRules, classifyMessages } from '../lib/email-classifier.ts';
const config = { clientId: 'fixture', clientSecret: 'fixture-secret', origin: 'http://127.0.0.1:3000', email: 'owner@example.test', encryptionKey: 'ab'.repeat(32) };

test('Gmail encryption authenticates content and rejects wrong keys', () => {
  const encrypted = seal('refresh-token', config.encryptionKey);
  assert.equal(unseal(encrypted, config.encryptionKey), 'refresh-token');
  assert.ok(!encrypted.includes('refresh-token'));
  assert.throws(() => unseal(encrypted, 'cd'.repeat(32)));
  assert.throws(() => unseal(encrypted.slice(0, -2) + '00', config.encryptionKey));
});
test('OAuth requires browser binding, expires, and is single-use', () => {
  const attempt = beginGmail(config, 'session-fixture', 1000);
  const url = new URL(attempt.url);
  assert.equal(url.searchParams.get('scope'), GMAIL_SCOPE);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.throws(() => consumeGmailAttempt(config, attempt.state, 'cc'.repeat(32), 1001));
  assert.equal(consumeGmailAttempt(config, attempt.state, attempt.binding, 1001).session, 'session-fixture');
  assert.throws(() => consumeGmailAttempt(config, attempt.state, attempt.binding, 1002));
  const expired = beginGmail(config, 'session', 1000);
  assert.throws(() => consumeGmailAttempt(config, expired.state, expired.binding, 601000));
});
test('send-enabled reconnect records both required scopes without changing the default', () => {
  const readonly = new URL(beginGmail(config, 'readonly', 2000).url); assert.equal(readonly.searchParams.get('scope'), GMAIL_SCOPE);
  const send = beginGmail(config, 'send', 2000, 'send'); const url = new URL(send.url); assert.deepEqual(url.searchParams.get('scope')?.split(' ').sort(), [GMAIL_SCOPE, GMAIL_SEND_SCOPE].sort());
  assert.deepEqual(consumeGmailAttempt(config, send.state, send.binding, 2001).requiredScopes.sort(), [GMAIL_SCOPE, GMAIL_SEND_SCOPE].sort());
});
test('OAuth verifies Gmail identity and stores only an encrypted refresh token', async () => {
  let account = 'wrong@example.test';
  const fetchImpl: typeof fetch = async input => new Response(JSON.stringify(String(input).includes('/token') ? { access_token: 'access-secret', refresh_token: 'refresh-secret', scope: GMAIL_SCOPE } : { emailAddress: account }));
  await assert.rejects(() => finishGmail(config, 'code', 'verifier', fetchImpl), /Wrong Gmail account/);
  assert.equal(gmailStatus().connected, false);
  account = config.email;
  await finishGmail(config, 'code', 'verifier', fetchImpl);
  assert.equal(gmailStatus().connected, true);
  assert.ok(!JSON.stringify(setting('gmail-connection')).includes('refresh-secret'));
  assert.ok(!JSON.stringify(setting('gmail-connection')).includes('access-secret'));
});
test('send-enabled OAuth stores the full granted scope set', async () => {
  const fetchImpl: typeof fetch = async input => Response.json(String(input).includes('/token') ? { access_token: 'send-access', refresh_token: 'send-refresh', scope: `${GMAIL_SCOPE} ${GMAIL_SEND_SCOPE}` } : { emailAddress: config.email });
  await finishGmail(config, 'code', 'verifier', fetchImpl, [GMAIL_SCOPE, GMAIL_SEND_SCOPE]);
  assert.equal(gmailStatus().sendEnabled, true);
});
test('Gmail inbox refreshes access and returns bounded message metadata', async () => {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async input => {
    const url = String(input); calls.push(url);
    if (url.includes('oauth2.googleapis.com/token')) return Response.json({ access_token: 'short-lived-access', expires_in: 3600 });
    if (url.includes('/messages?')) return Response.json({ messages: [{ id: 'message-1', threadId: 'thread-1' }] });
    return Response.json({
      id: 'message-1', threadId: 'thread-1', internalDate: '1760000000000', labelIds: ['INBOX', 'UNREAD'], snippet: 'Interview invitation preview',
      payload: { headers: [{ name: 'From', value: 'Recruiter <recruiter@example.test>' }, { name: 'Subject', value: 'Interview invitation' }] },
    });
  };
  const messages = await readRecentGmail(config, 10, fetchImpl);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].subject, 'Interview invitation');
  assert.equal(messages[0].unread, true);
  assert.match(calls.find(call => call.includes('/messages?')) ?? '', /maxResults=10/);
  assert.equal(calls.filter(call => call.includes('oauth2.googleapis.com/token')).length, 1);
  await assert.rejects(() => readRecentGmail(config, 26, fetchImpl), /between 1 and 25/);
});
test('email classification handles obvious signals and caps Groq fallback calls', async () => {
  const base = { id: '1', threadId: '1', from: 'Recruiting team <jobs@example.test>', subject: 'Interview invitation', date: '', snippet: 'Please schedule your interview.', unread: true };
  assert.equal(classifyByRules(base).category, 'interview');
  const ambiguous = { ...base, id: '2', subject: 'Hello', from: 'newsletter@example.test', snippet: 'A general update.' };
  const seen: string[] = [];
  const previousKey = process.env.GROQ_API_KEY;
  process.env.GROQ_API_KEY = 'test-key';
  try {
    const classified = await classifyMessages([ambiguous, { ...ambiguous, id: '3' }], { maxAi: 1, fetchImpl: async input => {
      seen.push(String(input));
      return Response.json({ choices: [{ message: { content: JSON.stringify({ category: 'company', confidence: 0.8, reason: 'Company update.' }) } }] });
    } });
    assert.equal(classified[0].classification.category, 'company');
    assert.equal(classified[0].classification.source, 'groq');
    assert.equal(classified[1].classification.source, 'rules');
    assert.equal(seen.length, 1);
  } finally {
    if (previousKey === undefined) delete process.env.GROQ_API_KEY; else process.env.GROQ_API_KEY = previousKey;
  }
});
