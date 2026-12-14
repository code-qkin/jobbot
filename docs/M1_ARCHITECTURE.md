# M1 durable foundation design

Status: implementation blueprint. PostgreSQL, private object storage, Redis and workers have not been connected by this design task. Service vendor choice and hosting budget remain open; they do not prevent implementing interfaces and local fixtures.

## Decisions

- Keep one TypeScript repository with a Next.js web process and a separate Node.js worker process.
- Use PostgreSQL as durable source of truth. Choose Drizzle with node-postgres for typed schema, migrations and explicit transactions; migration execution is a separate command, never an automatic web request side effect.
- Keep SQLite as a local development adapter during transition; hosted mode requires PostgreSQL explicitly and must not silently fall back to local files.
- Use private document storage behind one adapter: local filesystem for development, private object storage for hosting. Storage objects are immutable; the database decides which version is current.
- Use Redis/BullMQ for scheduling and shared rate limiting. Work records, approval state and spending remain authoritative in PostgreSQL, so losing Redis does not lose business history.
- Keep a single owner with career/company workspaces. Team members are contacts, not users. Every repository call has authenticated owner scope; clients never supply the acting owner ID.
- Defer embeddings/vector tables to M4; M1 does not need a vector index or extra AI infrastructure to manage contacts/tasks.

Drizzle supports typed database queries while keeping SQL-oriented operations available. PostgreSQL supports foreign keys, unique constraints and transactional row locks; those are the foundation for relationships and spending reservations. [Drizzle](https://orm.drizzle.team/docs/overview), [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html), [PostgreSQL locking](https://www.postgresql.org/docs/current/explicit-locking.html).

## Schema contracts

Use application-generated UUIDs, timestamptz timestamps and integer revision fields. Due dates without a time remain SQL dates. Empty optional strings become NULL. Never store plaintext session/OAuth secrets in ordinary records.

| Table | Fields / constraints |
|---|---|
| owners | id, singleton boolean fixed true and unique, display_name, timezone, created_at. Exactly one seeded owner for V1; no signup route. |
| workspaces | id, owner_id FK, kind career/company, name, revision, timestamps; unique(owner_id, kind); unique(owner_id, id). |
| candidate_profiles | owner_id PK/FK, focus, current_master_document_id nullable, preferences JSONB validated by schema, revision, timestamps. |
| candidate_skills | owner_id, normalised_key, display_name, level beginner/intermediate/strong, assessment_source user, timestamps; PK(owner_id, normalised_key). |
| contacts | id, owner_id, workspace_id, kind team/client, name, nullable email, notes, revision, timestamps. Composite workspace FK keeps owner scope aligned; unique(owner_id, workspace_id, id). |
| tasks | id, owner_id, workspace_id, title, notes, status todo/in-progress/done, priority low/normal/high, due_date nullable, related_contact_id nullable, revision, timestamps. Contact must share owner/workspace; clear link transactionally on contact deletion, then delete. Keep a FK preventing orphan references. |
| documents | id, owner_id, workspace_id, purpose master-cv/tailored-cv/cover-letter, storage_key unique, original_name, mime, size_bytes, sha256, state staged/ready/failed, created_at. Size must be positive and within configured upload policy. Never expose storage_key in web DTOs. |
| sessions | id, owner_id, token_hash unique, expires_at, revoked_at nullable, created_at; validate expiry/revocation on each authenticated request. |
| login_windows | configured throttle scope, window_start, failure_count, locked_until; updates atomic across instances. No untrusted IP header is used as identity. |
| work_items | id, owner_id, workspace_id, type, idempotency_key unique, payload_version, input_refs JSONB, state queued/running/succeeded/failed/unknown/cancelled, attempts, lease_owner/until, next_attempt_at, output_ref, error_code, timestamps. |
| outbox_events | id, work_item_id FK, available_at, lease_until, published_at nullable, attempts. Insert in the same transaction as the originating change. |
| ai_runs | id, work_item_id FK, attempt_no, task/model/provider/prompt/schema versions, input_hash, status, input/output tokens, provider_request_id, latency, price_version, actual_or_estimated_cost_micro_usd, timestamps. Unique(work_item_id, attempt_no). |
| usage_months | owner_id, UTC period_start date, limit_micro_usd, committed_micro_usd, reserved_micro_usd; PK(owner_id, period_start); amounts nonnegative. |
| usage_reservations | id, owner_id, period_start, ai_run_id unique FK, maximum_cost_micro_usd, state reserved/settled/released/unknown, timestamps; usage_month FK. |
| ai_cache | owner_id, task, provider, model, prompt/schema versions, input_hash, private_output_ref, expires_at, created_at; unique over full cache scope. |
| migration_imports | source_snapshot_hash, legacy kind/id, target_id, imported_at; unique(snapshot_hash, legacy_kind, legacy_id). |

M2 adds companies, sources, opportunities, observations and watches. M5 adds an encrypted Gmail connection, threads and message associations. M6 adds application versions, approvals and submission attempts. Those get their own migrations and design review rather than speculative unused tables in M1.

Repository writes use optimistic revision checks: an outdated edit returns 409 rather than overwriting a newer value. Contact deletion and task unlinking happen in one transaction. List calls use bounded pagination and stable ordering, not unbounded full-table scans.

## Repository and storage boundary

Define serialisable DTOs separately from database/storage rows. Use async APIs for both adapters so the web layer need not change again when PostgreSQL arrives.

```ts
type OwnerScope = { ownerId: string; workspaceId: string };
type PageRequest = { cursor?: string; limit: number };
type WriteVersion = { expectedRevision: number };

interface DocumentStore {
  put(key: string, stream: ReadableStream<Uint8Array>, maximumBytes: number): Promise<{ sha256: string; size: number }>;
  open(key: string): Promise<ReadableStream<Uint8Array>>;
  removeUnreferenced(key: string): Promise<void>;
}

// Repository methods validate owner/workspace, not just an arbitrary record ID.
// Example: contacts.update(scope, id, patch, expectedRevision)
// Example: contacts.deleteAndUnlinkTasks(scope, id, expectedRevision)
// Example: profile.replaceSkills(ownerId, skills, expectedRevision)
```

Return typed errors: validation, unauthenticated, forbidden/not-found, conflict, dependency-unavailable and internal. JSON routes produce structured errors with a request ID; logs omit CV/email content and credentials.

## Non-destructive migration

1. Freeze local writes for the final cutover; allow normal reads until verified. Use SQLite's backup API or a stopped/checkpointed database snapshot; copying only the main file while WAL writes are active is not a valid backup strategy.
2. Keep a recoverable database snapshot plus CV objects and a SHA-256 manifest. Protect these as private data and never commit them. Dry-run reports counts, invalid records, missing files and orphan relationships without writing the target.
3. Seed the singleton owner and career/company workspaces. Import profile settings and skills from stored edits. Populate missing job preferences from candidate-profile.json, record that provenance and preserve unknown salary/authorisation values. Company workspace name comes from saved profile.company.
4. Map legacy teams/clients to contacts and tasks to company tasks; preserve valid UUIDs. Validate kind, state, date and contact scope; report invalid rows for correction instead of silently dropping them. Preserve task associations through an explicit ID map.
5. Import the current CV as an immutable ready document after matching its hash; mark missing objects as repair-needed, not a successful migration. Historical CVs deleted by the old implementation cannot be reconstructed by this import.
6. Record snapshot/row identities in migration_imports so reruns do not duplicate data. Import does not overwrite a target already modified by the owner; report conflicts. Stage files first, commit DB import transaction, then clean only proven unreferenced staging objects.
7. Verify counts, values, relationships, CV hashes and owner-only retrieval against the source. Switch backend configuration only after acceptance checks. Invalidate local cookie sessions and require a fresh login. Retain the source snapshot; do not delete SQLite as part of cutover.
8. If PostgreSQL validation fails before enabling new writes, return to the local source. After new target writes begin, freeze writes and reconcile/export them before any rollback; do not discard new records by merely changing the backend variable.

No migration runs until DATABASE_URL and private storage are available. The first implementation must test this procedure against synthetic SQLite fixtures and a disposable PostgreSQL database, not the owner's only copy.

## Private documents and owner access

Authenticate before database/file reads. Persist hashed random session tokens with eight-hour expiry and immediate logout revocation. Password hashes remain server-side; setup credentials are never imported into client-visible profile rows. Configure APP_ORIGIN explicitly and enforce secure cookies in production behind the selected HTTPS proxy. Preserve local HTTP only in explicit local mode.

Stream-limit uploads independently of Content-Length and reject unsupported formats. Validate DOCX package structure with bounded ZIP entry counts/expanded sizes. Keep parsing/extraction in a bounded worker later. New CV upload creates a new document; update the profile's pointer in a transaction after the object is ready. Application document versions never point to a mutable master file.

Object keys are server-generated. Downloads recheck ownership, return private/no-store attachment responses and controlled missing-object errors. A later short-lived signed download URL must be issued only after the same ownership check. Orphan cleanup uses age limits and database-reference checks, not immediate deletion of earlier master CVs.

## Worker delivery contract

Queue payload: `{ workItemId, payloadVersion }`; avoid secrets, raw emails or CVs in Redis. Workers fetch authorised references from PostgreSQL, validate task version and acquire a database execution lease before work. Renew long-running leases; stale workers may not commit an output after losing the lease.

The outbox publisher leases ready rows and adds jobs with stable IDs. A crash between enqueue and published marking can enqueue again, so workers must deduplicate against durable work_items. Queue job IDs alone are insufficient once completed jobs are removed. BullMQ recommends designing jobs so retries do not change the intended final result. [Idempotent jobs](https://docs.bullmq.io/patterns/idempotent-jobs).

Separate queues for read-only ingestion, AI generation, external sending and reminders. Retry bounded transient reads with jitter/Retry-After and cancellation. Do not retry credential/validation failures or unknown paid/send outcomes indiscriminately. External sending remains disabled until M5/M6 approval and reconciliation designs are implemented.

On success, persist output/state and any next outbox event in one transaction. On restart, reconcile expired execution leases. Provider requests already dispatched are not assumed free or unsent because a lease expired.

## Spending and cache contract

Amounts are integer micro-USD, represented by bigint/decimal strings across JS/JSON boundaries. UTC month is the accounting period; owner-visible times remain Africa/Lagos. Price versions and provider/model choices are configuration, not hard-coded billing claims. The example $5 limit is a placeholder pending owner confirmation.

Before each billable attempt: validate model configuration and supported token limits; obtain shared rate-limit capacity; in a transaction lock the usage_month row, check committed + reserved + conservative maximum cost <= limit, insert one reservation and increment reserved; commit before dispatch. A unique ai_run attempt prevents duplicate reservation/dispatch. Do not hold a DB transaction open during network I/O.

On a confirmed response, atomically settle cost, decrement the reservation and increment committed. Count each billable retry separately. On a provably undispatched request, release the reservation. On timeout/unknown billing, retain conservative reserved spend until reconciled. Crossing a month boundary does not move an old in-flight attempt into the new month.

Use conservative input/output bounds and a configured price version. If cost cannot be bounded, block automated paid processing. This controls spending against those bounds; it is not a guarantee against provider price changes or incorrect provider billing. Unexpected actual cost above reservation is recorded, raises an alert and pauses further paid work.

Cache key includes owner/data scope, task, provider/model, prompt/schema versions, locale and recursive canonical input hash. Preserve array order, sort all object keys and reject undefined/functions/non-finite numbers. Eligibility/profile/document changes invalidate the relevant input version. Cache access still requires ownership. Embedding model changes require a new compatible index/version in M4.

Durable unique work claims plus a lease prevent duplicate concurrent processing. Recheck cache after obtaining the claim. Cache successes only after validating output and persisting its private reference; failed or partial generations never become successful cache entries.

## Deployment acceptance

Production mode requires HTTPS APP_ORIGIN, PostgreSQL, private storage and worker configuration. Introduce Redis when queues/shared controls are implemented; do not add provider calls before those controls pass. Back up PostgreSQL and referenced objects together and test restoration. Keep credentials outside repository and queue payloads. Logs/metrics report IDs, duration, attempts, token counts and costs without document bodies.

Vendor provisioning, credential entry and release are separate tasks; this blueprint does not purchase services or move personal records.
