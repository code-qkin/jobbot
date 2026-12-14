import { authenticated, sameOrigin } from '../../../../../../lib/auth';
import { findSendAttempt, markSendAttempt } from '../../../../../../lib/gmail-drafts';
import { gmailAccessToken, gmailConfig, gmailStatus } from '../../../../../../lib/gmail-oauth';
import { findSentMessageByMessageId } from '../../../../../../lib/gmail-provider';

export async function POST(request: Request, { params }: { params: Promise<{ attemptId: string }> }) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  if (process.env.GMAIL_SEND_RECONNECT_ENABLED !== 'true') return Response.json({ error: 'Live Gmail reconciliation is disabled' }, { status: 403 });
  try {
    const { attemptId } = await params; const found = findSendAttempt(attemptId);
    if (!found) return Response.json({ error: 'Send attempt not found' }, { status: 404 });
    if (found.attempt.state !== 'unknown') return Response.json({ error: `Only unknown attempts can be reconciled; this attempt is ${found.attempt.state}` }, { status: 409 });
    const body = await request.json().catch(() => null) as { action?: unknown } | null;
    if (body?.action === 'mark-failed') { const attempt = markSendAttempt(attemptId, 'failed', { errorCode: 'Owner confirmed no matching Sent-mail message.' }); return Response.json({ attemptId, state: attempt?.state, resolved: true }); }
    const status = gmailStatus(); const config = gmailConfig();
    if (!status.connected || !status.sendEnabled || status.email !== config.email) return Response.json({ error: 'Reconnect the configured Gmail account with send permission' }, { status: 409 });
    const token = await gmailAccessToken(config); const match = await findSentMessageByMessageId(token, found.attempt.messageId);
    if (!match) return Response.json({ attemptId, state: 'unknown', matched: false });
    const attempt = markSendAttempt(attemptId, 'sent', match);
    return Response.json({ attemptId, state: attempt?.state, matched: true, ...match });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'Gmail reconciliation failed' }, { status: 502 }); }
}
