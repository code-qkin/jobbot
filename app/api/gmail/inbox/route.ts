import { authenticated } from '../../../../lib/auth';
import { gmailConfig, gmailStatus, readRecentGmail } from '../../../../lib/gmail-oauth';
import { classifyMessages } from '../../../../lib/email-classifier';
import { upsertGmailMessages } from '../../../../lib/gmail-records';
import { upsertNotifications } from '../../../../lib/notifications';
import { upsertInvitationSignal } from '../../../../lib/invitation-signals';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!gmailStatus().connected) return Response.json({ error: 'Connect Gmail first' }, { status: 409 });
  const requested = Number(new URL(request.url).searchParams.get('limit') ?? 20);
  const limit = Number.isInteger(requested) ? Math.min(25, Math.max(1, requested)) : 20;
  try {
    const messages = await readRecentGmail(gmailConfig(), limit);
    const classified = await classifyMessages(messages);
    const records = upsertGmailMessages(classified); upsertNotifications(records); for (const record of records) upsertInvitationSignal(record);
    return Response.json({ messages: records, fetchedAt: new Date().toISOString() }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[gmail-inbox]', error instanceof Error ? error.message : 'unknown');
    return Response.json({ error: 'Gmail inbox could not be loaded. Reconnect Gmail if the problem continues.' }, { status: 502, headers: { 'Cache-Control': 'private, no-store' } });
  }
}
