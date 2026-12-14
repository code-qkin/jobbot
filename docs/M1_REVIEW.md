# M1 foundation review

Review date: 2026-09-17. Scope: current local application, durable data design and worker boundaries. This is a code/design review, not a production deployment or a completed security audit. Runtime code and personal data were not changed by this review.

## Findings

| Finding | Evidence | Required change / release gate |
|---|---|---|
| Nested cache inputs collide | `usageCacheKey()` in `lib/usage.ts` passes top-level keys as a JSON replacer. Different nested job titles produced identical hashes in a read-only check. | Recursively canonicalise every object; preserve array order; reject unsupported input values. Must pass nested-input regression checks before caching AI outputs. |
| Budget is process-local | `UsageBudget.spent` and its records are in memory. A new instance starts at zero; no calendar period or durable reservations exist. | PostgreSQL ledger, UTC month boundaries and atomic pre-call reservations. Helpers currently do not enforce a monthly production spending cap. |
| Rate limiting is permissive and process-local | `tryAcquire()` returns true for an unknown provider; a misspelled provider was allowed. Numeric config checks also allow non-finite values. | Fail closed for unknown providers; validate finite capacity/refill; coordinate worker rate limits in Redis. |
| Cancellation and wait cleanup are incomplete | `acquire()` attempts acquisition before checking cancellation; an already-aborted request acquired capacity. Each delay adds an abort listener without removing it on normal completion. | Check before token acquisition and before provider dispatch. Remove listeners on both success and cancellation. |
| Generic retry is unsafe for future external sends | `withRetry()` retries all errors by default and has no cancellation, jitter or Retry-After policy. | Restrict helper to explicitly retryable read-only work. Separate send attempts and reconciliation; never blindly retry an ambiguous send. |
| Contact deletion is not atomic | Records route deletes a contact, then loops over task updates outside a transaction. JSON records have no database relationship constraint. | Database foreign keys and transactional unlink/delete. Validate contact and task workspace ownership. |
| CV replacement removes history | `app/api/cv/route.ts` replaces one settings value and unlinks the previous file. | Immutable document versions and a current-master pointer; submitted documents remain available after later uploads. |
| Upload/download need production handling | Upload buffers multipart data before complete size validation; DOCX accepts only a ZIP prefix. Missing files throw an unstructured error. | Enforce streamed byte limits independent of Content-Length; validate DOCX structure with bounded expansion; return controlled errors and file states. |
| Logout does not revoke a copied session | Current signed cookie remains valid until expiry if retained; logout only clears the browser cookie. Login attempt limits disappear on restart. | Persist hashed opaque session tokens, expiry and revocation; use durable/shared login throttling before hosted access. |
| Origin/cookie behaviour needs deployment configuration | `sameOrigin()` compares Host and request URL scheme. Secure cookie flag uses the request URL scheme, which may differ behind TLS termination. | Configured APP_ORIGIN and explicit production secure cookies; test the selected proxy path rather than trusting forwarded headers indiscriminately. |
| Candidate preferences are mostly presentation-only | Store seed retains name/focus/skills/company but not the jobPreferences object; dashboard scope text is hard-coded. | Persist preferences and display saved values; import agreed preferences without inventing work-authorisation facts. |
| CV server metadata reaches client props | `app/page.tsx` passes the raw settings value; a TypeScript type containing only name/date does not strip file/mime fields at runtime. | Return explicit document DTOs, separating storage metadata from client state. |
| Dashboard is difficult to extend safely | Profile, CRUD, modals, settings and roadmap placeholders share `app/dashboard.tsx`. | Extract bounded view/form components after data interfaces are fixed; avoid a full visual redesign. |

The login/session signature code, authenticated API gates, prepared SQL statements and server-generated file names provide a useful local baseline. They do not resolve the hosted or multi-worker concerns above.

## Checks performed

Inspected storage, authentication, usage helpers, CRUD/profile/CV routes, setup and dashboard code. Read-only checks reproduced nested cache collisions, unknown-provider acceptance and already-aborted capacity acquisition. Confirmed budget/state limitations by inspecting their storage lifecycle. Earlier build/browser results remain recorded in README.md; this review did not repeat those unrelated checks or assert that PostgreSQL migrations have run.

## Implementation order

1. Fix the pure usage helpers with targeted tests; keep their names/API stable where possible.
2. Add typed async repository boundaries and persist search preferences.
3. Implement PostgreSQL schema and a non-destructive SQLite import.
4. Add immutable private documents and hosted session revocation.
5. Implement outbox/worker delivery and durable cost reservations before external providers.

See M1_ARCHITECTURE.md and LUNA_M1_HANDOFF.md for settled design and acceptance checks.
