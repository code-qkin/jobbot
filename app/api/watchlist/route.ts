import { authenticated, sameOrigin } from '../../../lib/auth';
import { addWatchEntry, listWatchlist, updateWatchEntry } from '../../../lib/watchlist';

export async function GET() {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  return Response.json(listWatchlist(), { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || typeof body.action !== 'string') return Response.json({ error: 'Invalid watchlist action' }, { status: 400 });
  try {
    if (body.action === 'add' && (body.sourceKind === 'opportunity' || body.sourceKind === 'project') && typeof body.sourceId === 'string') return Response.json(addWatchEntry(body.sourceKind, body.sourceId, body.priority === 'low' || body.priority === 'high' ? body.priority : 'normal'));
    if (body.action === 'update' && typeof body.id === 'string') {
      const patch: Record<string, unknown> = {};
      if (['watching', 'applied', 'dismissed', 'archived'].includes(String(body.state))) patch.state = body.state;
      if (['low', 'normal', 'high'].includes(String(body.priority))) patch.priority = body.priority;
      if (typeof body.notes === 'string') patch.notes = body.notes;
      if (body.lastViewedAt === true) patch.lastViewedAt = new Date().toISOString();
      const item = updateWatchEntry(body.id, patch); return item ? Response.json(item) : Response.json({ error: 'Watch entry not found' }, { status: 404 });
    }
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'Unable to update watchlist' }, { status: 404 }); }
  return Response.json({ error: 'Invalid watchlist action' }, { status: 400 });
}
