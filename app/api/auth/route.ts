import { cookies } from 'next/headers';
import { verifyPassword } from '../../../lib/security';
import { sessions } from '../../../lib/sessions';
import { sameOrigin } from '../../../lib/auth';
const failures = new Map<string, { count: number; until: number }>();
export async function POST(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  if (!process.env.OWNER_PASSWORD_HASH || !process.env.SESSION_SECRET) return Response.json({ error: 'Run npm run setup, then restart the app.' }, { status: 503 });
  // Global limit suits a single-owner local app; avoids trusting forwarded IP headers.
  const attempt = failures.get('owner');
  if (attempt && attempt.until > Date.now() && attempt.count >= 5) return Response.json({ error: 'Too many attempts. Try again in 15 minutes.' }, { status: 429 });
  const body = await request.json().catch(() => null);
  if (typeof body?.password !== 'string' || body.password.length > 256 || !verifyPassword(body.password, process.env.OWNER_PASSWORD_HASH)) {
    failures.set('owner', { count: attempt && attempt.until > Date.now() ? attempt.count + 1 : 1, until: attempt && attempt.until > Date.now() ? attempt.until : Date.now() + 900000 });
    return Response.json({ error: 'Incorrect password' }, { status: 401 });
  }
  failures.delete('owner');
  // OAuth providers return to the app through a top-level cross-site navigation.
  // Lax preserves the session on that return while remaining unavailable to
  // cross-site subrequests and forms.
  (await cookies()).set('jobbot_session', sessions().create(), { httpOnly: true, secure: new URL(request.url).protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 28800 });
  return Response.json({ ok: true });
}
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const jar = await cookies();
  sessions().revoke(jar.get('jobbot_session')?.value);
  jar.delete('jobbot_session');
  return Response.json({ ok: true });
}
