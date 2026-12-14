import { redirect } from 'next/navigation';
import { authenticated } from '../../lib/auth';
import { gmailStatus } from '../../lib/gmail-oauth';
export const dynamic = 'force-dynamic';
export default async function GmailPage({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  if (!await authenticated()) redirect('/');
  const status = gmailStatus();
  const params = await searchParams;
  const errorMessage = params.error === 'test-user-required'
    ? 'Google is still in testing mode. Add the Gmail account you are connecting as a Test user in Google Cloud Console, then try again.'
    : params.error === 'wrong-account'
      ? 'Google authorized a different account. Sign in with the Gmail address configured in GMAIL_EXPECTED_EMAIL.'
      : params.error === 'gmail-api'
        ? 'Google granted access, but the Gmail API could not verify the mailbox. Enable Gmail API in the same Google Cloud project as this OAuth client, then reconnect.'
      : params.error === 'scope'
        ? 'Gmail read permission was not granted. Reconnect and approve the requested read-only permission.'
        : params.error === 'token-exchange'
          ? 'Google rejected the callback. Check that the redirect URI exactly matches http://127.0.0.1:3000/api/gmail/callback, then restart Jobbot.'
          : params.error === 'oauth-session'
            ? 'The OAuth session expired or its browser cookie was lost. Start a fresh connection from this page.'
            : params.error === 'failed'
              ? 'Google returned an unexpected authorization result. Start a fresh connection from this page.'
    : params.error === 'cancelled'
      ? 'Gmail authorization was cancelled or your Jobbot session expired.'
      : null;
  return <main className="content"><section className="panel"><a href="/">Back to dashboard</a><h1>Connect Gmail</h1><p>Connect your personal mailbox for job-search and company work.</p>{errorMessage && <p role="alert">{errorMessage}</p>}<p>{status.connected ? `Connected: ${status.email}` : 'Gmail is not connected.'}</p><p>This stage permits reading mail. Sending and deleting messages are disabled.</p>{status.connected && <p><a href="/gmail/inbox">View recent inbox</a></p>}<form action="/api/gmail/connect" method="post"><button type="submit">{status.connected ? 'Reconnect Gmail' : 'Connect Gmail'}</button></form></section></main>;
}
