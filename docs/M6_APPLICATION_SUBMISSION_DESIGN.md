# M6 application approval and submission design

Status: approved architecture for private V1. Implementation is split into bounded Luna tasks. This design does not enable automatic external submission by itself.

## Safety properties

1. Approval always names one immutable application version and its manifest hash.
2. Editing a CV, cover letter, screening answer, opportunity destination, or submission field creates a new version. It never mutates an approved version.
3. A newer version invalidates the older approval before it can be submitted.
4. A submission attempt is created durably before any external side effect.
5. An attempt with an uncertain outcome is reconciled. It is never blindly retried.
6. Only provider evidence, a stored receipt, or an explicit owner confirmation may mark an application submitted.
7. One idempotency key represents one application version, destination, and submission channel.
8. Submitted document bytes and their hashes remain available after the master CV or candidate facts change.

## Records

### Application

The application is the stable aggregate for one opportunity:

- `id`, `opportunity_key`, `company`, `role`, `destination_url`;
- `state`, `current_version_id`, `revision`;
- `created_at`, `updated_at`, `withdrawn_at`.

An application is reused when the owner revises its documents. Preparing the same opportunity must not create parallel active applications. A withdrawn application remains in history and requires an explicit owner action before preparation resumes.

### Application version

Every version is immutable and contains:

- `id`, `application_id`, monotonically increasing `number`;
- `source_cv_version_id`, `opportunity_snapshot`, `source_fact_ids`;
- exact tailored CV content and SHA-256;
- exact cover-letter content and SHA-256 when present;
- ordered screening questions and exact answers, including unanswered items;
- destination URL and submission channel;
- `manifest_sha256`, `created_at`, `created_by`.

The manifest hash is computed from canonical JSON containing all submission-relevant fields and document hashes. Display-only metadata is excluded. The application version stores a snapshot rather than pointers to mutable profile or opportunity records.

### Approval

An approval is an immutable decision:

- `id`, `application_id`, `application_version_id`, `manifest_sha256`;
- `status`: `active`, `invalidated`, or `consumed`;
- `approved_at`, `invalidated_at`, `invalidation_reason`.

Only one approval can be active for an application. Approval succeeds only when the version is still current and its freshly computed manifest hash matches the stored hash. Creating a new version invalidates the active approval in the same transaction. Starting an attempt keeps the approval active but locks it to that exact version. Success consumes it; a proven pre-submit failure allows a deliberate retry of the same version. An uncertain attempt keeps the version locked until reconciliation and cannot silently switch versions.

### Submission attempt

Each external or manual attempt contains:

- `id`, `application_id`, `application_version_id`, `approval_id`;
- `channel`: initially `manual`; later an allowlisted adapter name;
- `destination`, `idempotency_key`;
- `state`: `created`, `in_progress`, `succeeded`, `failed`, `unknown`, or `manual_action_required`;
- bounded safe request metadata, provider request/receipt ID, receipt hash;
- `started_at`, `finished_at`, `last_reconciled_at`, `error_code`.

The idempotency key is a SHA-256 of the application ID, version ID, canonical destination, channel, and operation schema version. It has a unique database constraint. Secrets, cookies, access tokens, raw provider responses, and arbitrary HTML never enter request metadata.

### Application event

Append-only events explain every visible transition: version created, approved, approval invalidated, submission started, outcome recorded, owner confirmed manual submission, reconciliation updated, and withdrawn. Each event stores actor, timestamp, application revision, and structured reason.

## State machine

| Application state | Meaning | Allowed next states |
|---|---|---|
| `draft` | Current version needs review | `approved`, `withdrawn` |
| `approved` | Current version has an active exact-version approval | `draft`, `submitting`, `manual_action_required`, `withdrawn` |
| `submitting` | A durable attempt is in progress | `submitted`, `submission_failed`, `submission_unknown` |
| `manual_action_required` | Owner must complete an unsupported form or external step | `submitted`, `draft`, `withdrawn` |
| `submission_failed` | Evidence proves the attempt failed before submission | `approved`, `draft`, `withdrawn` |
| `submission_unknown` | An external side effect may have happened | `submitted`, `submission_failed`, `manual_action_required`, `withdrawn` |
| `submitted` | Receipt or explicit owner confirmation is stored | `withdrawn` |
| `withdrawn` | Application is closed | none without explicit reopen support |

Creating a new version from `approved`, `manual_action_required`, or `submission_failed` moves the application to `draft` and invalidates active approval. New versions are blocked while an attempt is `in_progress` or `unknown`. Submitted documents cannot be edited; a correction is a separate follow-up event.

## Submission transaction and reconciliation

1. The server reloads the application, current version and active approval.
2. It recomputes the manifest hash and validates destination, channel and approval freshness.
3. In one database transaction, it inserts the unique attempt, appends the event, and sets the application to `submitting` or `manual_action_required`.
4. A supported adapter receives the immutable version plus the attempt idempotency key. It cannot read unrelated candidate data or choose another destination.
5. The result is classified:
   - explicit receipt: `succeeded` and `submitted`;
   - explicit pre-submit rejection: `failed` and `submission_failed`;
   - timeout, connection loss after dispatch, or ambiguous response: `unknown` and `submission_unknown`;
   - unsupported CAPTCHA, login, dynamic form, or required human answer: `manual_action_required`.
6. Reconciliation first queries a provider status endpoint when supported, then checks a stored receipt or strongly matched Gmail acknowledgement. Otherwise it asks the owner to confirm what happened.

Unknown attempts are never automatically retried. The owner can retry only after reconciliation proves that the previous attempt did not submit. The new attempt keeps the same application version but receives a new attempt ID; adapter-level idempotency uses the stable operation key where the provider supports it.

## Manual V1 flow

The first implementation remains manual and reviewable:

1. Prepare an immutable version from confirmed candidate facts.
2. Preview the exact CV content, cover letter, answers, destination and manifest hash.
3. Approve that exact version.
4. Create a manual attempt before opening the external application page.
5. Download or copy only the approved version.
6. After the owner completes the external form, require either a receipt upload/reference or an explicit confirmation with submission time.
7. Store that evidence and show the result as `Owner confirmed` unless later provider or Gmail evidence verifies it.

Opening an external link is not proof of submission. Gmail acknowledgement may suggest a match, but automatic verification requires matching the company/opportunity plus a bounded time window and no conflicting active application.

## API contract

Initial authenticated same-origin actions:

- `prepare`: creates the first immutable version or returns the existing active application;
- `revise`: creates a new version from explicitly supplied editable fields and invalidates approval;
- `approve`: requires `applicationId`, `versionId`, and `manifestSha256`;
- `begin-manual-submission`: creates or returns the idempotent manual attempt;
- `confirm-manual-submission`: requires `attemptId`, timestamp, and owner attestation or receipt reference;
- `mark-manual-action-required`: records why the external flow could not be completed;
- `withdraw`: closes the application while preserving all versions and attempts.

Every mutation requires the expected application revision. A stale revision returns HTTP 409 with the latest application state. Browser input cannot set `submitted`, choose an approval record, or replace stored document hashes.

## Storage and security

- Local V1 may store metadata in the existing private SQLite settings store, but it must preserve append-only arrays and atomic write behavior.
- Hosted V1 moves these records to PostgreSQL with foreign keys, unique idempotency constraints, transactions, and optimistic revisions.
- Rendered CV and cover-letter files use private object storage with encryption at rest. Database rows store object IDs, hashes, MIME types and sizes.
- Logs contain IDs, states, error classes and provider request IDs only. They exclude CV text, answers, email bodies, tokens and raw external responses.
- External job descriptions, questions, webpages and emails are untrusted data. They cannot alter approval rules, select tools, change destinations, or authorize submission.

## Acceptance checks

1. Approval with a stale version ID, stale revision, or wrong manifest hash fails.
2. Revising any submission-relevant field creates a new version and invalidates active approval.
3. The approved version stays byte-for-byte available after later edits or master CV replacement.
4. Preparing the same opportunity twice returns one active application.
5. Starting the same manual attempt twice returns one attempt.
6. A timeout after dispatch produces `submission_unknown` and no automatic retry.
7. Opening the destination URL does not mark an application submitted.
8. Manual confirmation stores evidence and identifies the result as owner-confirmed.
9. Unsupported forms become `manual_action_required` without claiming success.
10. State changes and their reasons appear in append-only history.

## Excluded from the first implementation

- automated browser form filling;
- CAPTCHA solving or bypass;
- credential collection for job sites;
- LinkedIn or other prohibited submission automation;
- sending email or submitting an application without exact-version approval;
- deleting historical versions, approvals, attempts or receipts.
