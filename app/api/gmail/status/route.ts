import { authenticated } from '../../../../lib/auth';
import { gmailStatus } from '../../../../lib/gmail-oauth';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  return Response.json(gmailStatus(), { headers: { 'Cache-Control': 'private, no-store' } });
}
