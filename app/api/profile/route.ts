import { z } from 'zod';
import { authenticated, sameOrigin } from '../../../lib/auth';
import { writeRuntimeSetting } from '../../../lib/runtime-settings';
export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const data = z.object({ name: z.string().trim().min(1).max(160), focus: z.string().trim().min(1).max(300), company: z.string().max(160), skills: z.record(z.string().min(1).max(100), z.enum(['beginner', 'intermediate', 'strong'])).refine(v => Object.keys(v).length <= 100) }).safeParse(await request.json().catch(() => null));
  if (!data.success) return Response.json({ error: 'Invalid profile fields' }, { status: 400 });
  await writeRuntimeSetting('profile', data.data); return Response.json(data.data);
}
