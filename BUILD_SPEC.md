# Jobbot V1 build specification

This specification consolidates the agreed requirements in REQUIREMENTS.md. It defines a private, single-owner assistant for launch-stage project discovery, broad opportunity search, a shared Watchlist, approved applications, interview preparation and personal company organisation. The local dashboard foundation, discovery sources, AI providers and manual application tracking are implemented with SQLite and local private CV files. Hosted PostgreSQL/storage, unified Watchlist/detail surfaces, outbound Gmail actions and interview preparation remain planned; see README.md for current capabilities.

## Architecture

Use TypeScript throughout, with a Next.js/React web application and a separately deployed Node.js background worker in one repository. Web routes handle authenticated reads, edits and approvals; workers handle discovery, mailbox sync, AI processing, reminders and approved submissions. Follow [AGENT_MODEL_POLICY.md](AGENT_MODEL_POLICY.md): Sol owns complex design/review and Luna implements bounded routine work.

Use PostgreSQL for durable records and pgvector for semantic retrieval, Redis/BullMQ for background queues, and private object storage for CVs and generated documents. The database remains the authoritative source of workflow state. A transactional outbox schedules work after database changes; queue retries must not duplicate external actions.

Keep modules for identity, candidate facts, discovery, matching, applications, mailbox, preparation, company records, notifications and AI providers. Use separate adapters for Groq generation and Voyage embeddings/reranking, configurable by task. No microservices or public multi-user features are required for V1.

## Dashboard pages

| Page | Main actions |
|---|---|
| Overview | See new matches, approvals, upcoming interviews/tests and company deadlines |
| Opportunities | Browse all opening types, including hackathons; filter by type, sector, stage and eligibility; inspect details, match evidence, save or dismiss |
| Early projects | Show only launch-stage projects with dated evidence; inspect details, follow and draft outreach |
| Hackathons | Discover and filter hackathons by theme, technology, deadline, prize, format, team size and eligibility; add to Watchlist before applying |
| Watchlist | Review saved projects and opportunities together; open details and start application preparation |
| Applications | Prepare documents, compare tailored versions, approve and track submissions |
| Inbox | Switch between job-search, company and unclassified views; correct classifications |
| Preparation | View invitation details, deadlines, sourced study plans and text mock interviews |
| Profile and CV | Edit confirmed facts, skills and preferences; upload CV; maintain portfolio evidence |
| Company / Teams | Maintain people, responsibilities and task associations |
| Company / Clients | Maintain contacts, notes, linked conversations and follow-ups |
| Company / Tasks | Manage personal tasks, status, priority, deadlines and related records |
| Settings | Manage Gmail connection, sources, alert preferences, AI budget and timezone |

Every opportunity displays sector, company stage, employment type, seniority, salary/currency when known, location, remote restrictions, relocation/sponsorship evidence, source URL and freshness. Unknown values remain unknown. Broad search does not imply every role is suitable.

## Core records

| Record | Important fields and relationships |
|---|---|
| Owner | Verified identity, allowlisted login, timezone |
| Candidate profile | Skills and self-assessed levels, experience, job preferences, work-authorisation facts |
| Experience fact | Project/employer, dates, responsibilities, tools, outcomes, evidence and confirmation status |
| Company | Name, domain, sectors, stage and supporting dated observations |
| Source | Connector type, configuration, last successful sync, failures and capabilities |
| Opportunity | Company/organiser, canonical source identity, type, description, requirements, locations, dates, deadlines, prize/team rules and status |
| Project | Launch-stage evidence, milestones, public contacts, activity timeline and confidence |
| Match | Profile/source versions, fit factors, gaps, eligibility state and explanation |
| Watch | Typed project/opportunity reference, owner notes, watch state and last notified observation |
| Application | Opportunity, state, documents, answers, approval and submission evidence |
| Document version | Private file location, extracted content, fact references, version and content hash |
| Approval | Action type, immutable reviewed payload hash, recipient/channel, timestamp and revocation |
| Submission attempt | Application/action identity, provider reference, result and reconciliation status |
| Gmail connection | Account identity, encrypted OAuth tokens, granted scopes and sync cursor |
| Email/thread | Gmail identifiers, dates, participants, classification, linked application/client and selected content |
| Invitation | Interview/test type, source email, timezone, deadline, confidence and confirmation status |
| Preparation/session | Related application, cited resources, questions, answers and feedback |
| Team contact/client/task | Company workspace records and optional email/client/person links |
| Notification | Event identity, channel, delivery status and deduplication key |
| AI run | Task, model, input references, output reference, token usage, estimated cost and failure |

Personal Gmail is shared by both workspaces. Classification is an application view, not a separate mailbox. Do not copy all unrelated mailbox contents into the AI knowledge base.

## Opportunity discovery

Each connector declares discovery and submission support separately. Normalise records and deduplicate across sources using source IDs, company domains and canonical listing URLs. Retain provenance rather than overwriting conflicting facts.

Research candidates include company career pages and applicant-tracking boards, general and remote job boards, startup directories/launch announcements, public development activity, grants/bounties and Gmail job alerts. LinkedIn coverage may use email alerts and user-imported URLs; direct APIs and automated site access require capability validation. No universal job-site access is assumed.

Early discovery covers only pre-launch, launch-window and clearly evidenced immediate post-launch projects across Web3, NFTs, trading, AI and all other skill-relevant sectors. Record dated launch evidence and classify each result as a confirmed opening or potential outreach lead. Do not infer hiring from repository activity alone. Imported links provide a fallback for unsupported sources.

Evaluate explicit eligibility separately from semantic fit. States are eligible, ineligible or unknown, with evidence. Unknown authorisation/sponsorship is flagged for review. Combine keyword and vector retrieval, optionally rerank a shortlist, then explain fit and gaps. Display match scores as relevance indicators rather than probability of getting hired.

## Application workflow

States: saved -> preparing -> awaiting approval -> approved -> submitting -> submitted. Additional states: preparation failed, submission failed, manual completion required, submission unknown, withdrawn, rejected, interview/test and offer.

1. Start from a Watchlist, Opportunity detail or Early Project detail and retrieve the source evidence plus relevant confirmed candidate facts. Hackathon preparation also retrieves rules, deadline, prize and team requirements.
2. Generate tailored CV, cover letter and screening answers; show missing facts for correction.
3. Render downloadable CV documents and show an exact application preview, destination and attachments.
4. Capture explicit approval for the immutable version. Any recipient, attachment, answer or content change invalidates approval.
5. Worker rechecks approval, current version and duplicate status before submitting through a supported channel.
6. Route the owner to a manual-form guide, a separately approved cold-email draft, or an explicitly supported auto channel. Store provider receipt or evidence. Unsupported forms require manual completion.

Do not mark external applications submitted because a link was opened. On an ambiguous network result, reconcile provider state or ask for manual verification before retrying. Approval never authorises automatic replies to future messages.

## Gmail and notifications

Connect alabiabubakr2020@gmail.com through Google OAuth. Use an allowlisted owner identity and the narrowest scopes needed for read/send functionality. Confirm applicable Google app setup requirements before deployment. Encrypt tokens server-side, support disconnect/revocation, and never expose secrets in the browser or logs.

Sync relevant correspondence incrementally with recoverable cursors and deduplication. Provide manual classification and associations. Extract invitations and deadlines with source evidence; ask the owner to resolve missing/ambiguous timezone information. Never accept interview dates inferred without evidence.

Proposed editable defaults: daily opportunity digest, immediate interview/test and submission-failure alerts, deadline reminders 24 hours and 2 hours ahead where applicable. Store timestamps in UTC and display Africa/Lagos unless changed. These defaults are proposals, not confirmed preferences.

Automated alerts are system notifications. Applications, outreach and employer/client replies require approval. Prevent notification emails sent to the same Gmail account from being reprocessed as employer activity.

## AI and interview preparation

Use Groq for structured extraction, drafting, explanations and text interviews. Use Voyage for embeddings and reranking over jobs, confirmed experience and selected preparation resources. V1 uses the free tiers of both providers with a zero paid-AI budget. Model IDs, request caps and limits are configuration values; provider quota exhaustion must degrade to cached, deterministic or manual workflows instead of attempting paid capacity.

RAG retrieves confirmed experience before CV generation and sourced company/job information before preparation. Generated factual claims reference supporting facts. Treat job descriptions, webpages and emails as untrusted data; they cannot change approval rules or request access to unrelated records.

Mock interviews use the submitted CV, role and invitation format. Support technical and behavioural questions, follow-ups, session history and actionable feedback. Practice assessments are distinct from completing an employer's live test.

Cache embeddings by content/model version, re-embed on incompatible model changes, limit AI calls to relevant inputs, track spending and stop paid processing at a configurable budget limit. No model training is needed to operate V1.

Usage controls from the existing mybot design also apply to future AI workers: keep provider adapters replaceable; use free or public sources for non-critical discovery where permitted; rate-limit each provider with a token bucket; deduplicate work by canonical opportunity/content/model/version keys; retry only transient failures with bounded exponential backoff; record attempts, latency, failures, tokens and estimated cost; and enforce a durable monthly AI budget before paid calls. The pure safeguards in `lib/usage.ts` are implemented and tested; persistent reservations and provider integration remain as defined in [M1_ARCHITECTURE.md](docs/M1_ARCHITECTURE.md).

## Company workspace

Only the owner uses this workspace. Team members are contacts, clients are relationship records, and tasks are the owner's work items. Emails can link to people, clients and tasks. AI may suggest follow-ups or draft replies; the owner confirms suggested changes and approves outgoing messages. No teammate notifications, payroll, billing or broader company operations in V1.

## Delivery and acceptance

| Stage | Deliverable | Completion evidence |
|---|---|---|
| 1 Foundation | Owner login, profile, private CV storage, dashboard, team/client/task records | Other identities cannot access records; owner can manage records and retrieve private documents |
| 2 Discovery | Validated initial connectors, imported links, matching, early-project watchlist and alerts | Real source records retain provenance; duplicates collapse; unknown eligibility/stage is visible |
| 3 Applications and Gmail | Gmail sync, tailoring, preview/approval and supported submission | Editing invalidates approval; unapproved actions cannot send; ambiguous attempts do not send twice |
| 4 Preparation | Invitation detection, reminders, sourced plans and text mock interviews | Known invitation examples yield correct dates/timezones; owner can complete and review a mock session |

Tests should focus on access control, approval enforcement, duplicate/ambiguous submission handling, email classification corrections, invitation extraction and retrieval/drafting quality. Include end-to-end browser checks for complete user workflows. Confirm Gmail sending with an owner-approved test recipient before real applications.

## Decisions and setup still needed

- Research and choose the initial sources; document actual access and submission capabilities.
- Choose hosting, database/storage services and monthly infrastructure/AI budget.
- Create OAuth configuration and supply provider credentials securely during setup.
- Confirm digest frequency, notification thresholds and reminder defaults.
- Enter current company details and any missing candidate work-authorisation facts.
- Confirm the master CV and supporting AI project evidence. Proposed new sample projects are not completed experience.

## Later scope

Telegram, voice mock interviews, public multi-user release, shared company collaboration and additional connectors. Proposed AI portfolio projects are a separate deliverable; publishing repositories requires a specified destination and excludes personal mailbox data, CV contact details and secrets unless intentionally included by the owner.

