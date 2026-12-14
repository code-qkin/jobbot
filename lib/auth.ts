import { cookies } from 'next/headers';
import { sessions } from './sessions';
export async function authenticated() {
  return sessions().valid((await cookies()).get('jobbot_session')?.value);
}
export function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return parsed.host === host && parsed.protocol === new URL(request.url).protocol;
  } catch { return false; }
}
