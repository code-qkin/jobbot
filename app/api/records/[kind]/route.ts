import { z } from 'zod';
import { authenticated, sameOrigin } from '../../../../lib/auth';
import { getRecordRepository } from '../../../../lib/repository';
import type { Kind } from '../../../../lib/store';
const kinds = ['teams', 'clients', 'tasks'];
const schema = z.object({ name: z.string().trim().min(1).max(160), email: z.union([z.email(), z.literal('')]), details: z.string().max(4000), status: z.enum(['todo', 'in-progress', 'done', 'active']), priority: z.enum(['low', 'normal', 'high']), due: z.union([z.iso.date(), z.literal('')]), relatedId: z.string().max(100) });
async function access(request: Request, kind: string) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!kinds.includes(kind)) return Response.json({ error: 'Unknown record type' }, { status: 404 });
  if (request.method !== 'GET' && !sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
}
type Context = { params: Promise<{ kind: string }> };
export async function GET(request: Request, context: Context) {
  const { kind } = await context.params; const denied = await access(request, kind);
  const repository = getRecordRepository();
  return denied || Response.json(await repository.list(kind as Kind), { headers: { 'Cache-Control': 'no-store' } });
}
export async function POST(request: Request, context: Context) {
  const { kind } = await context.params; const denied = await access(request, kind); if (denied) return denied;
  const repository = getRecordRepository();
  const data = schema.safeParse(await request.json().catch(() => null));
  if (!data.success) return Response.json({ error: 'Check the required name, email and date fields.' }, { status: 400 });
  if ((kind === 'tasks' && data.data.status === 'active') || (kind !== 'tasks' && data.data.status !== 'active')) return Response.json({ error: 'Invalid status for record type' }, { status: 400 });
  const id = new URL(request.url).searchParams.get('id') || undefined;
  if (data.data.relatedId && !(await repository.list('teams')).concat(await repository.list('clients')).some(r => r.id === data.data.relatedId)) return Response.json({ error: 'Linked contact no longer exists.' }, { status: 400 });
  const record = await repository.save(kind as Kind, data.data, id);
  return record ? Response.json(record) : Response.json({ error: 'Record not found' }, { status: 404 });
}
export async function DELETE(request: Request, context: Context) {
  const { kind } = await context.params; const denied = await access(request, kind); if (denied) return denied;
  const repository = getRecordRepository();
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !(await repository.delete(kind as Kind, id))) return Response.json({ error: 'Record not found' }, { status: 404 });
  return Response.json({ ok: true });
}

