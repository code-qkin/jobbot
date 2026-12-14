import { z } from 'zod';
import { authenticated, sameOrigin } from '../../../lib/auth';
import { listApplications } from '../../../lib/applications';
import { listInvitationSignals } from '../../../lib/invitation-signals';
import { answerMockSession, createPreparationWorkspace, finishMockSession, listPreparationWorkspaces, startMockSession, toggleStudyItem } from '../../../lib/preparation';

const id = z.string().min(1).max(200);
const revision = z.number().int().positive();
export async function GET() { if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 }); return Response.json({ workspaces: listPreparationWorkspaces(), invitations: listInvitationSignals().filter(item => ['confirmed', 'corrected'].includes(item.state)), applications: listApplications().filter(item => item.state === 'submitted') }, { headers: { 'Cache-Control': 'private, no-store' } }); }
export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 }); if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const parsed = z.object({ action: z.enum(['create', 'toggle-study', 'start-session', 'answer', 'finish-session']), id: id.optional(), signalId: id.optional(), applicationId: id.optional(), itemId: id.optional(), sessionId: id.optional(), questionId: id.optional(), answer: z.string().max(5000).optional(), expectedRevision: revision.optional() }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid preparation action' }, { status: 400 }); const body = parsed.data;
  try {
    if (body.action === 'create' && body.signalId && body.applicationId) { const signal = listInvitationSignals().find(item => item.id === body.signalId); const application = listApplications().find(item => item.id === body.applicationId); if (!signal || !application) return Response.json({ error: 'Invitation or application not found' }, { status: 404 }); return Response.json(createPreparationWorkspace(signal, application)); }
    if (!body.id || !body.expectedRevision) return Response.json({ error: 'Workspace and revision are required' }, { status: 400 });
    if (body.action === 'toggle-study' && body.itemId) return Response.json(toggleStudyItem(body.id, body.itemId, body.expectedRevision));
    if (body.action === 'start-session') return Response.json(startMockSession(body.id, body.expectedRevision));
    if (body.action === 'answer' && body.sessionId && body.questionId && body.answer !== undefined) return Response.json(answerMockSession(body.id, body.sessionId, body.questionId, body.answer, body.expectedRevision));
    if (body.action === 'finish-session' && body.sessionId) return Response.json(finishMockSession(body.id, body.sessionId, body.expectedRevision));
    return Response.json({ error: 'Invalid preparation action' }, { status: 400 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : 'Preparation update failed' }, { status: 409 }); }
}
