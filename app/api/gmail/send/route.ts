import { authenticated, sameOrigin } from '../../../../lib/auth';
import { createSendAttempt, markSendAttempt } from '../../../../lib/gmail-drafts';
import { gmailAccessToken, gmailConfig, gmailStatus } from '../../../../lib/gmail-oauth';
import { GmailProviderError, sendGmailMessage } from '../../../../lib/gmail-provider';

export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  if (process.env.GMAIL_SEND_RECONNECT_ENABLED !== 'true') return Response.json({ error: 'Live Gmail dispatch is disabled' }, { status: 403 });
  const body = await request.json().catch(() => null) as { draftId?: unknown; expectedRevision?: unknown } | null;
  if (typeof body?.draftId !== 'string' || typeof body.expectedRevision !== 'number') return Response.json({ error: 'Invalid send request' }, { status: 400 });
  try {
    const status = gmailStatus(); const config = gmailConfig();
    if (!status.connected || !status.sendEnabled || status.email !== config.email) return Response.json({ error: 'Reconnect the configured Gmail account with send permission' }, { status: 409 });
    const created = createSendAttempt(body.draftId, body.expectedRevision);
    if (!created) return Response.json({ error: 'Draft not found' }, { status: 404 });
    if (created.attempt.state === 'sent') return Response.json(created);
    if (created.attempt.state !== 'created') return Response.json({ error: `Send attempt is ${created.attempt.state}; reconcile it instead of retrying` }, { status: 409 });
    const draftVersion = created.draft.versions.find(item => item.id === created.attempt.draftVersionId);
    if (!draftVersion) return Response.json({ error: 'Approved draft version not found' }, { status: 409 });
    markSendAttempt(created.attempt.id, 'sending');
    try {
      const token = await gmailAccessToken(config); const provider = await sendGmailMessage(token, config.email, draftVersion, { ...created.attempt, state: 'sending' });
      markSendAttempt(created.attempt.id, 'sent', provider);
      return Response.json({ draftId: created.draft.id, attemptId: created.attempt.id, state: 'sent', ...provider });
    } catch (error) {
      const state = error instanceof GmailProviderError ? error.outcome : 'unknown';
      markSendAttempt(created.attempt.id, state, { errorCode: error instanceof Error ? error.message : 'Gmail send failed' });
      return Response.json({ error: state === 'unknown' ? 'Gmail send outcome is unknown. Reconcile before trying again.' : 'Gmail rejected the message.', attemptId: created.attempt.id, state }, { status: state === 'unknown' ? 202 : 502 });
    }
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'Gmail send failed' }, { status: 409 }); }
}
