import { cookies } from 'next/headers';
import { authenticated, sameOrigin } from '../../../../lib/auth';
import { beginGmail, gmailConfig, type GmailConnectMode } from '../../../../lib/gmail-oauth';
export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  try {
    const config = gmailConfig();
    if (request.headers.get('origin') !== config.origin) return Response.json({ error: 'Use the configured app address' }, { status: 403 });
    const mode = new URL(request.url).searchParams.get('mode') === 'send' ? 'send' : 'readonly' as GmailConnectMode;
    if (mode === 'send' && process.env.GMAIL_SEND_RECONNECT_ENABLED !== 'true') return Response.json({ error: 'Send-enabled Gmail reconnect is not enabled yet' }, { status: 403 });
    const jar = await cookies(); const attempt = beginGmail(config, jar.get('jobbot_session')!.value, Date.now(), mode);
    jar.set('gmail_oauth_binding', attempt.binding, { httpOnly: true, sameSite: 'lax', secure: config.origin.startsWith('https:'), path: '/api/gmail/callback', maxAge: 600 });
    return Response.redirect(attempt.url, 303);
  } catch { return Response.json({ error: 'Configure Gmail OAuth before connecting' }, { status: 503 }); }
}
