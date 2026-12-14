# Jobbot build roadmap

This roadmap defines the build order and the development model to choose for each task. Sol and Luna refer to the coding agent; Groq and Voyage AI are the providers inside the finished product.

## How to choose the model

Use Sol to settle complex design, security, integration behaviour and difficult bugs. Use Luna for a bounded implementation task once its inputs, scope and acceptance checks are written. Return to Sol for review at milestones involving private data, spending or external actions. Routine work does not need a Sol review every time.

Before work starts, the agent states: task, recommended model, reason and completion checks. The user chooses the model in this task. A recommendation does not automatically switch the active model or create a new task. If a switch is needed, provide a short handoff with the files, decisions and next action.

## Current position

- Requirements and source research documented.
- Local dashboard foundation implemented: password login, profile/skills, CV file storage and team/client/task records.
- Gmail read-only sync, Greenhouse discovery, GitHub watchlists, Groq generation, Voyage embeddings and draft applications are connected locally.
- AI reservations, monthly caps and cached results persist across process restarts in local SQLite. Multi-worker coordination remains part of the hosted PostgreSQL cutover.
- The local foundation has passed the checks reported in README.md. A production security/storage review remains outstanding.

## Milestones and model assignments

| Milestone | Sol tasks | Luna tasks after design | Completion condition |
|---|---|---|---|
| M1: Architecture and foundation review | Review current code; define PostgreSQL schema, migration, private storage, owner access, worker contracts and deployment constraints | Implement settled schema/migrations, repository adapters and small dashboard fixes | Existing local data has a tested migration path; records and CVs stay private; deployment architecture is documented |
| M2: First working job discovery | Define normalisation, provenance, deduplication, safe link fetching, eligibility states and source capabilities | Implement imported jobs and one validated public ATS connector; job list/detail/filter screens | Real listings reach dashboard with source evidence, freshness and clear unknown values; retries do not duplicate records |
| M3: Early-project discovery | Define stage evidence, confidence, watch events and confirmed-opening versus potential-lead rules | Implement bounded GitHub watchlist integration, project cards and curated/imported launch/bounty links | Building-stage projects appear across relevant sectors; observed activity is not presented as proof of hiring |
| M4: Candidate facts and AI matching | Design fact-backed CV extraction, RAG retrieval, Groq/Voyage adapters, evaluation and persistent usage accounting | Implement approved provider interfaces, fact-review screens, retrieval/matching views and usage display | Candidate approves extracted facts; matches explain gaps; provider calls use durable cache, rate limits and spending reservations |
| M5: Gmail and notifications | Design OAuth/token handling, incremental sync, classification, disconnect, approved sending and alert deduplication | Implement settled inbox views, associations, draft review and editable alert preferences | One personal Gmail supports both workspaces; correction persists; reconnect recovers; sends require approval; alerts do not loop |
| M6: Tailored applications and submission | Define immutable approval versions, application state machine, external submission reconciliation and document validation | Implement application preview, version history, status UI and bounded supported-channel adapters | Tailored CV uses confirmed facts; edits invalidate approval; retries cannot submit twice; unsupported forms show manual completion |
| M7: Interview and assessment preparation | Design evidence-backed invitation/date extraction, resource sourcing and mock-interview feedback criteria | Implement preparation workspace, study plans, reminders, text interview UI and session history | Invitations retain source/timezone evidence; materials fit submitted application; text mock sessions give useful feedback |
| M8: Hosted private V1 | Review production access, secrets, backups/restores, spending controls and end-to-end failure recovery; choose hosting within budget | Implement settled deployment configuration, onboarding and final UI fixes | Full owner journey works on persistent hosting; backups restore; spending survives restarts; approved test sends succeed |

## Smaller tasks and handoffs

Each milestone is split into reviewable tasks rather than implemented in one large change. For example:

1. Sol defines the M2 opportunity schema and connector contract.
2. Luna implements imported jobs and the screens using that contract.
3. Luna implements a single read-only connector with pagination, provenance and failure checks.
4. Sol reviews shared deduplication and eligibility behaviour before more connectors are added.

A Luna task handoff includes the relevant files, settled interfaces, acceptance checks and excluded scope. If implementation exposes an unresolved architectural or security question, pause that dependent portion and recommend Sol to resolve it.

## Dependencies and useful checkpoints

- M1 provides durable storage and worker boundaries for later milestones.
- M2 yields a usable job tracker before AI is connected.
- M3 yields a useful early-company watchlist alongside advertised roles.
- M4 supplies confirmed experience, retrieval and cost controls for M6 and M7.
- M5 supplies email history, invitation events and approved email sending for M6 and M7.
- M6 must preserve exact submitted documents before preparation can reliably use them.
- M8 is the release gate. A dashboard preview alone does not count as a working private V1.

## Inputs required when each integration begins

| Stage | Owner input |
|---|---|
| M1 / M8 | Hosting preference and infrastructure budget when choosing services |
| M2 / M3 | Optional initial companies/projects to watch; source access credentials only where needed |
| M4 | Groq/Voyage credentials provided securely; free-tier-only and zero paid-AI budget confirmed; master CV and real project evidence |
| M5 | Google OAuth configuration/consent and notification preferences |
| M6 | Missing screening/work-authorisation answers and approval of each application |
| Company workspace | Current company name, contacts, clients and tasks as the owner adds them |

## Later and separate work

Telegram, voice interviews, additional job/community connectors and a public multi-user release follow private V1. Small AI portfolio projects can be built separately: Sol defines meaningful evaluation/design where needed; Luna implements bounded demos. They enter the CV only after completion, and GitHub publishing waits for an identified destination.

## Next task

M2 is implemented locally: the Greenhouse connector, authenticated refresh endpoint and `/opportunities` dashboard are live-validated. M3 is implemented locally: the bounded GitHub watchlist connector, project queue and `/projects` dashboard are live-validated. M4 now has candidate facts, deterministic extraction, approval UI, persistent AI reservations/cache, provider-neutral adapters, deterministic matching, usage display, controlled explanations, and application-preparation integration. Groq `openai/gpt-oss-20b` generation and Voyage `voyage-4-lite` embeddings are live-validated under the five-request monthly provider caps and zero paid budget.

M6 approval and local manual submission are implemented and Sol-reviewed: exact-version approvals, edit invalidation, durable idempotent attempts, stale-update recovery, owner-confirmed evidence, withdrawal and append-only history. Real external submission remains disabled.

The product information architecture is clarified in `docs/PRODUCT_INFORMATION_ARCHITECTURE.md`: Early Projects is launch-stage only; Opportunities contains the broad opening types; Hackathons has a separate discovery page but must pass through Watchlist before Apply; Watchlist unifies saved projects and opportunities; detail views show evidence and profile match; application preparation supports manual, cold-email and explicitly supported auto channels; Interview turns Gmail invitations into sourced preparation workspaces.

The section-by-section delivery sequence is recorded in `docs/SECTION_PLAN.md`. Current product focus is Inbox and Gmail UX before advancing to the next discovery section.

The unified discovery UI is implemented locally: typed opportunity categories, strict dated launch evidence, dedicated Hackathons and Watchlist pages inside the dashboard workspace, stable detail routes and a Watchlist-only application gate.

The M5 Gmail read-only pipeline is implemented and Sol-reviewed: bounded durable sync, owner category corrections, reconciled notifications, persistent invitation evidence, revision-checked confirmation/rejection and inbox/preparation views. Repeated sync and extraction are idempotent. Gmail still uses the read-only scope; sending stays disabled until its separate approval and reconnect gate.

The bounded M7 preparation workspace is implemented locally: confirmed invitation evidence and a successful manual submission are required before a workspace can be created; study-plan progress, role-specific quiz prompts, text mock sessions, revision checks and session feedback persist in SQLite. The route is `/preparation`; voice, calendar writes and external Gmail sends remain disabled.

The Sol sending/reconnect review and local post-implementation gate are complete in `docs/SOL_M5_GMAIL_SEND_REVIEW.md`. The local slice now enforces immutable drafts, To/CC provenance, header-injection rejection, exact idempotent approval, durable idempotent attempts, explicit state transitions, provider evidence for `sent`, access-token cache invalidation after reconnect and an explicit send-enabled OAuth mode gated by `GMAIL_SEND_RECONNECT_ENABLED=true`. The `/api/gmail/send` route remains fail-closed; no send scope was requested and no email was sent.

Luna also added isolated MIME/send and Sent-mail search adapters, a fail-closed reconciliation route, and the Inbox draft review panel. `GMAIL_SEND_RECONNECT_ENABLED` remains disabled; no send scope was requested and no email was sent.

The final Sol gate reviewed the provider adapter, MIME construction, Sent-mail search and Inbox draft approval flow. Focused provider tests and live Inbox rendering pass. The gate is **not approved for a real send yet** because `GMAIL_SEND_RECONNECT_ENABLED` is absent from the current `.env.local`; no send-enabled OAuth reconnect or outbound message has occurred.

**Next: owner decision for one controlled real-account test.** If approved later, enable the flag deliberately, reconnect Gmail with `gmail.send`, send one owner-authored plain-text message to an owner-confirmed address, reconcile it in Sent mail and review the provider evidence. Durable PostgreSQL cutover remains required before hosted V1.

The controlled real-account Gmail test succeeded with a stored Gmail provider message ID. The first PostgreSQL cutover slice is also complete: generic `app_settings` and `app_records` tables, a lazy PostgreSQL client, and a transactional SQLite-to-PostgreSQL migration command are in place. The company-record API plus all dashboard page loaders now run through an explicit storage boundary, and CV metadata/version pointers use the same boundary while document bytes remain private local files: SQLite remains the default, while `STORAGE_MODE=postgres` opts into the PostgreSQL adapter. SQLite remains the active runtime until a Neon database is provisioned and the migrated data is verified. Next, move the remaining domain queues and settings behind the asynchronous storage interface, then add private CV object storage and deployment health checks.
