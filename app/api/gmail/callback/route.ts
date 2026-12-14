import { cookies } from 'next/headers';
import { consumeGmailAttempt, finishGmail, gmailConfig } from '../../../../lib/gmail-oauth';
import { sessions } from '../../../../lib/sessions';
export async function GET(request: Request) {
  let origin: string | undefined;
  try {
    const config = gmailConfig(); origin = config.origin; const params = new URL(request.url).searchParams; const jar = await cookies();
    const attempt = consumeGmailAttempt(config, params.get('state') ?? '', jar.get('gmail_oauth_binding')?.value);
    jar.set('gmail_oauth_binding', '', { httpOnly: true, sameSite: 'lax', secure: config.origin.startsWith('https:'), path: '/api/gmail/callback', maxAge: 0 });
    if (!sessions().valid(attempt.session) || !params.get('code')) {
      const error = params.get('error') === 'access_denied' ? 'test-user-required' : 'cancelled';
      return Response.redirect(`${config.origin}/settings?gmailError=${error}`, 303);
    }
    await finishGmail(config, params.get('code')!, attempt.verifier, fetch, attempt.requiredScopes);
    return Response.redirect(`${config.origin}/settings?gmail=connected`, 303);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'unknown';
    console.error('[gmail-oauth]', detail);
    if (origin) {
      const code = detail.includes('Wrong Gmail account') ? 'wrong-account'
        : detail.includes('Required Gmail authorization') ? 'scope'
          : detail.includes('Could not verify Gmail account') ? 'gmail-api'
          : detail.includes('Google authorization exchange') ? 'token-exchange'
            : detail.includes('OAuth') || detail.includes('state') ? 'oauth-session'
              : 'failed';
      return Response.redirect(`${origin}/settings?gmailError=${code}`, 303);
    }
    return Response.json({ error: 'Gmail configuration is incomplete. Check .env.local and restart the app.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
