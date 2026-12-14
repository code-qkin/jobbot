import { z } from 'zod';
import { authenticated, sameOrigin } from '../../../lib/auth';
import { approveApplication, beginManualSubmission, confirmManualSubmission, createApplication, listApplications, markManualActionRequired, reviseApplication, setFollowUp, withdrawApplication } from '../../../lib/applications';
import { listOpportunities } from '../../../lib/opportunity-queue';
import { currentCvVersion, listCvVersions } from '../../../lib/cv-versions';
import { prepareApplicationBrief } from '../../../lib/application-prep';
import { listCandidateFacts } from '../../../lib/candidate-facts';
import { setting, type Profile } from '../../../lib/store';
import { buildTailoredCv } from '../../../lib/tailored-cv';
import { findWatchEntry } from '../../../lib/watchlist';

const actionSchema = z.object({ action: z.enum(['prepare', 'revise', 'approve', 'begin-manual-submission', 'confirm-manual-submission', 'mark-manual-action-required', 'set-follow-up', 'withdraw']) });
const revision = z.number().int().positive();
const id = z.string().min(1).max(200);
const boundedText = z.string().max(500);
const webUrl = z.string().url().refine(value => ['http:', 'https:'].includes(new URL(value).protocol), 'URL must use HTTP or HTTPS');
const briefSchema = z.object({ opportunity: z.object({ source: boundedText.min(1), externalId: boundedText.min(1), title: boundedText.min(1), company: boundedText.min(1), url: webUrl }), matchedSkills: z.array(boundedText).max(200), missingSkills: z.array(boundedText).max(200), cvGuidance: z.string().max(10000), coverLetterOutline: z.array(z.string().max(2000)).max(30), eligibilityChecklist: z.array(z.object({ label: boundedText.min(1), status: z.enum(['ready', 'review']), detail: z.string().max(2000) })).max(20).optional(), screeningPrompts: z.array(z.string().max(500)).max(20).optional(), requiresApproval: z.literal(true) });
function conflict(error: unknown, applicationId?: string, attemptId?: string) { const application = listApplications().find(item => item.id === applicationId || item.attempts.some(attempt => attempt.id === attemptId)); return Response.json({ error: error instanceof Error ? error.message : 'Application changed; refresh and try again', application }, { status: 409 }); }

export async function GET() { if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 }); return Response.json(listApplications(), { headers: { 'Cache-Control': 'no-store' } }); }

export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  const parsed = actionSchema.extend({
    id: id.optional(), opportunityId: id.optional(), watchEntryId: id.optional(), versionId: id.optional(), manifestSha256: z.string().regex(/^[a-f0-9]{64}$/).optional(), expectedRevision: revision.optional(),
    attemptId: id.optional(), evidenceRef: z.string().trim().min(1).max(1000).optional(), reason: z.string().trim().min(1).max(200).optional(), followUpAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), followUpNote: z.string().max(1000).optional(),
    brief: briefSchema.optional(), sourceCvVersionId: id.optional(), coverLetter: z.string().max(100000).optional(), screeningAnswers: z.record(z.string().max(500), z.string().max(10000)).optional(), portfolioUrl: webUrl.optional(), referenceNotes: z.string().max(10000).optional(), destinationUrl: webUrl.optional(), channel: z.literal('manual').optional(),
  }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Invalid application action' }, { status: 400 });
  const body = parsed.data;
  try {
    if (body.action === 'approve' && body.id && body.versionId && body.manifestSha256 && body.expectedRevision) {
      const item = approveApplication(body.id, body.versionId, body.manifestSha256, body.expectedRevision);
      return item ? Response.json(item) : Response.json({ error: 'Application not found' }, { status: 404 });
    }
    if (body.action === 'prepare' && body.opportunityId) {
      if (!body.watchEntryId) return Response.json({ error: 'Add this opportunity to your Watchlist before preparing an application' }, { status: 409 });
      const watch = findWatchEntry(body.watchEntryId); if (!watch || watch.sourceKind !== 'opportunity' || watch.sourceId !== body.opportunityId || !['watching', 'applied'].includes(watch.state)) return Response.json({ error: 'This Watchlist entry is not active' }, { status: 409 });
      const opportunity = listOpportunities().find(item => item.id === body.opportunityId); const profile = setting<Profile>('profile'); const cv = currentCvVersion();
      if (!opportunity || !profile) return Response.json({ error: 'Opportunity or profile not found' }, { status: 404 });
      if (!cv) return Response.json({ error: 'Upload a CV before preparing an application' }, { status: 409 });
      const allFacts = listCandidateFacts(); const confirmed = allFacts.filter(fact => fact.state === 'confirmed' && fact.kind === 'skill').map(fact => fact.label);
      const brief = prepareApplicationBrief(opportunity, profile, confirmed.length ? confirmed : Object.keys(profile.skills));
      return Response.json(createApplication(brief, cv.id, await buildTailoredCv(brief, allFacts)));
    }
    if (body.action === 'revise' && body.id && body.expectedRevision && body.brief) {
      if (body.sourceCvVersionId && !listCvVersions().some(version => version.id === body.sourceCvVersionId)) return Response.json({ error: 'CV version not found' }, { status: 404 });
      const item = reviseApplication(body.id, { brief: body.brief, sourceCvVersionId: body.sourceCvVersionId, coverLetter: body.coverLetter, screeningAnswers: body.screeningAnswers, portfolioUrl: body.portfolioUrl, referenceNotes: body.referenceNotes, destinationUrl: body.destinationUrl, channel: body.channel }, body.expectedRevision);
      return item ? Response.json(item) : Response.json({ error: 'Application not found' }, { status: 404 });
    }
    if (body.action === 'begin-manual-submission' && body.id && body.expectedRevision) {
      const result = beginManualSubmission(body.id, body.expectedRevision); return result ? Response.json(result) : Response.json({ error: 'Application not found' }, { status: 404 });
    }
    if (body.action === 'confirm-manual-submission' && body.attemptId && body.evidenceRef && body.expectedRevision) {
      const item = confirmManualSubmission(body.attemptId, body.evidenceRef, body.expectedRevision); return item ? Response.json(item) : Response.json({ error: 'Submission attempt not found' }, { status: 404 });
    }
    if (body.action === 'mark-manual-action-required' && body.attemptId && body.reason && body.expectedRevision) {
      const item = markManualActionRequired(body.attemptId, body.reason, body.expectedRevision); return item ? Response.json(item) : Response.json({ error: 'Submission attempt not found' }, { status: 404 });
    }
    if (body.action === 'set-follow-up' && body.id && body.followUpAt && body.expectedRevision) {
      const item = setFollowUp(body.id, body.followUpAt, body.followUpNote ?? '', body.expectedRevision); return item ? Response.json(item) : Response.json({ error: 'Application not found' }, { status: 404 });
    }
    if (body.action === 'withdraw' && body.id && body.expectedRevision) {
      const item = withdrawApplication(body.id, body.expectedRevision); return item ? Response.json(item) : Response.json({ error: 'Application not found' }, { status: 404 });
    }
    return Response.json({ error: 'Invalid application action' }, { status: 400 });
  } catch (error) { return conflict(error, body.id, body.attemptId); }
}
