import { test } from 'node:test';
import assert from 'node:assert/strict';
import { approveApplication, beginManualSubmission, confirmManualSubmission, createApplication, markManualActionRequired, reviseApplication, withdrawApplication } from '../lib/applications.ts';

test('application records bind a tailored brief to a CV version and require approval', () => {
  const brief = { opportunity: { source: 'test', externalId: `app-${Date.now()}`, title: 'Engineer', company: 'Build', url: 'https://example.test' }, matchedSkills: ['RAG'], missingSkills: [], cvGuidance: 'Use evidence', coverLetterOutline: ['Why role'], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-version-1');
  assert.equal(application.state, 'draft');
  assert.equal(application.cvVersionId, 'cv-version-1');
  const version = application.versions[0];
  assert.equal(approveApplication(application.id, version.id, version.manifestSha256, application.revision)?.state, 'approved');
});

test('approval is bound to an immutable version and manual submission is idempotent', () => {
  const brief = { opportunity: { source: 'test', externalId: `version-${Date.now()}`, title: 'Researcher', company: 'Evidence', url: 'https://example.test/apply' }, matchedSkills: ['RAG'], missingSkills: [], cvGuidance: 'Use evidence', coverLetterOutline: ['Why role'], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-version-2');
  const version = application.versions[0];
  const approved = approveApplication(application.id, version.id, version.manifestSha256, application.revision)!;
  assert.equal(approved.state, 'approved');
  const started = beginManualSubmission(approved.id, approved.revision)!;
  const duplicate = beginManualSubmission(approved.id, approved.revision)!;
  assert.equal(duplicate.attempt.id, started.attempt.id);
  const submitted = confirmManualSubmission(started.attempt.id, 'owner confirmed at 2026-09-20T12:00Z', started.application.revision)!;
  assert.equal(submitted.state, 'submitted');
  assert.equal(submitted.approvals[0].status, 'consumed');
  assert.equal(submitted.attempts[0].evidenceKind, 'owner-confirmed');
  assert.throws(() => markManualActionRequired(started.attempt.id, 'try again', submitted.revision), /completed application/);
});

test('revising an approved application creates a new version and invalidates approval', () => {
  const brief = { opportunity: { source: 'test', externalId: `revise-${Date.now()}`, title: 'Engineer', company: 'Change', url: 'https://example.test' }, matchedSkills: ['AI'], missingSkills: [], cvGuidance: 'Use evidence', coverLetterOutline: ['Why role'], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-version-3');
  const version = application.versions[0];
  const approved = approveApplication(application.id, version.id, version.manifestSha256, application.revision)!;
  const revised = reviseApplication(approved.id, { brief: { ...brief, cvGuidance: 'Use newer evidence' }, coverLetter: 'New letter' }, approved.revision)!;
  assert.equal(revised.state, 'draft');
  assert.equal(revised.versions.length, 2);
  assert.equal(revised.approvals[0].status, 'invalidated');
  assert.equal(revised.versions[0].brief.cvGuidance, 'Use evidence');
  assert.equal(revised.versions[1].brief.cvGuidance, 'Use newer evidence');
});

test('approval rejects stale revisions and incorrect manifests', () => {
  const brief = { opportunity: { source: 'test', externalId: `stale-${Date.now()}`, title: 'Analyst', company: 'Guard', url: 'https://example.test' }, matchedSkills: [], missingSkills: [], cvGuidance: 'Facts only', coverLetterOutline: [], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-version-4'); const version = application.versions[0];
  assert.throws(() => approveApplication(application.id, version.id, '0'.repeat(64), application.revision), /does not match/);
  assert.throws(() => approveApplication(application.id, version.id, version.manifestSha256, application.revision + 1), /refresh before approving/);
});

test('preparation stays deduplicated after withdrawal', () => {
  const brief = { opportunity: { source: 'test', externalId: `withdraw-${Date.now()}`, title: 'Builder', company: 'One', url: 'https://example.test' }, matchedSkills: [], missingSkills: [], cvGuidance: 'Facts only', coverLetterOutline: [], requiresApproval: true as const };
  const application = createApplication(brief, 'cv-version-5');
  const withdrawn = withdrawApplication(application.id, application.revision)!;
  const duplicate = createApplication(brief, 'cv-version-new');
  assert.equal(duplicate.id, withdrawn.id);
  assert.equal(duplicate.state, 'withdrawn');
});
