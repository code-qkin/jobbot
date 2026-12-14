import test from 'node:test';
import assert from 'node:assert/strict';
import { approveApplication, beginManualSubmission, confirmManualSubmission, createApplication } from '../lib/applications.ts';
import { createPreparationWorkspace, finishMockSession, startMockSession, toggleStudyItem } from '../lib/preparation.ts';

test('preparation binds confirmed invitation to the exact submitted version and keeps mock history', () => {
  const brief = { opportunity: { source: 'prep-test', externalId: `prep-${Date.now()}`, title: 'AI Engineer', company: 'Evidence Co', url: 'https://example.test/apply' }, matchedSkills: ['RAG', 'TypeScript'], missingSkills: [], cvGuidance: 'Use evidence', coverLetterOutline: [], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-prep'); const version = application.versions[0]; const approved = approveApplication(application.id, version.id, version.manifestSha256, application.revision)!; const started = beginManualSubmission(approved.id, approved.revision)!; const submitted = confirmManualSubmission(started.attempt.id, 'owner receipt', started.application.revision)!;
  const signal = { id: `signal-${Date.now()}`, messageRecordId: 'message-prep', messageId: 'message-prep', threadId: 'thread-prep', kind: 'interview' as const, candidateDateTime: '2026-09-25T10:00:00Z', timezone: 'UTC', sourceExcerpt: 'Interview invitation', confidence: 0.9, state: 'confirmed' as const, revision: 2, createdAt: new Date().toISOString() };
  const workspace = createPreparationWorkspace(signal, submitted); assert.equal(workspace.applicationVersionId, started.attempt.applicationVersionId); assert.equal(createPreparationWorkspace(signal, submitted).id, workspace.id); assert.equal(workspace.studyPlan.length, 3); assert.equal(workspace.quiz.length, 3);
  const checked = toggleStudyItem(workspace.id, workspace.studyPlan[0].id, workspace.revision)!; const session = startMockSession(workspace.id, checked.revision)!; const finished = finishMockSession(workspace.id, session.session.id, session.workspace.revision)!;
  assert.equal(finished.sessions[0].status, 'completed'); assert.equal(finished.sessions[0].score, 0);
});

test('preparation rejects unconfirmed invitations and unsubmitted applications', () => {
  const brief = { opportunity: { source: 'prep-test', externalId: `blocked-${Date.now()}`, title: 'Researcher', company: 'Blocked Co', url: 'https://example.test/apply' }, matchedSkills: [], missingSkills: [], cvGuidance: 'Facts only', coverLetterOutline: [], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-blocked'); const signal = { id: `signal-${Date.now()}`, messageRecordId: 'message-blocked', messageId: 'message-blocked', threadId: 'thread-blocked', kind: 'assessment' as const, sourceExcerpt: 'Assessment invitation', confidence: 0.7, state: 'review' as const, revision: 1, createdAt: new Date().toISOString() };
  assert.throws(() => createPreparationWorkspace(signal, application), /Confirm the invitation/);
});
