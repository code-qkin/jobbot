import type { EmailDraftVersion, EmailSendAttempt } from './gmail-drafts.ts';

export type GmailProviderResult = { providerMessageId: string; providerThreadId?: string };
export type GmailSentMatch = { providerMessageId: string; providerThreadId?: string };
export class GmailProviderError extends Error { readonly outcome: 'failed' | 'unknown'; constructor(message: string, outcome: 'failed' | 'unknown') { super(message); this.outcome = outcome; } }

function header(value: string) { if (/[\r\n]/.test(value)) throw new Error('Email header contains a line break'); return value; }
function base64Url(value: string) { return Buffer.from(value, 'utf8').toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, ''); }
export function buildRawMime(from: string, draft: EmailDraftVersion, attempt: EmailSendAttempt) {
  const recipients = [...draft.to.map(item => `To: ${item}`), ...draft.cc.map(item => `Cc: ${item}`)];
  const body = draft.textBody.replace(/\r?\n/g, '\r\n');
  const lines = [`From: ${header(from)}`, ...recipients.map(header), `Subject: ${header(draft.subject)}`, `Message-ID: ${header(attempt.messageId)}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: 8bit'];
  if (draft.inReplyTo) lines.push(`In-Reply-To: ${header(draft.inReplyTo)}`, `References: ${header(draft.inReplyTo)}`);
  return base64Url(`${lines.join('\r\n')}\r\n\r\n${body}\r\n`);
}

export async function sendGmailMessage(accessToken: string, from: string, draft: EmailDraftVersion, attempt: EmailSendAttempt, fetchImpl: typeof fetch = fetch): Promise<GmailProviderResult> {
  if (!accessToken) throw new Error('Gmail access token is required');
  let response: Response;
  try { response = await fetchImpl('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: buildRawMime(from, draft, attempt) }), signal: AbortSignal.timeout(15_000), cache: 'no-store' }); }
  catch { throw new GmailProviderError('Gmail send outcome is unknown', 'unknown'); }
  if (!response.ok) throw new GmailProviderError(`Gmail send failed (${response.status})`, 'failed');
  const result = await response.json() as { id?: string; threadId?: string };
  if (!result.id) throw new GmailProviderError('Gmail send returned no provider message ID', 'unknown');
  return { providerMessageId: result.id, providerThreadId: result.threadId };
}

export async function findSentMessageByMessageId(accessToken: string, messageId: string, fetchImpl: typeof fetch = fetch): Promise<GmailSentMatch | null> {
  if (!accessToken) throw new Error('Gmail access token is required');
  const query = `in:sent rfc822msgid:${messageId}`;
  const listUrl = new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages'); listUrl.searchParams.set('q', query); listUrl.searchParams.set('maxResults', '2');
  const response = await fetchImpl(listUrl, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
  if (!response.ok) throw new Error(`Gmail sent search failed (${response.status})`);
  const result = await response.json() as { messages?: Array<{ id?: string; threadId?: string }> };
  const match = result.messages?.find(item => typeof item.id === 'string');
  return match?.id ? { providerMessageId: match.id, providerThreadId: match.threadId } : null;
}
