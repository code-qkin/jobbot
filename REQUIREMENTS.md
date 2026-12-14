# Jobbot working requirements

Status: local dashboard foundation, discovery pages, shared Watchlist/detail surfaces, free-tier AI activation, Gmail read-only preview and owner-confirmed manual application tracking are implemented locally. Durable Gmail sync/notifications, approved outbound Gmail actions and interview preparation remain next stages.

## Product access

- V1 is a private, single-user application used only by the candidate.
- Require secure owner authentication; do not provide teammate accounts, invitations or shared workspace access in V1.
- Teams represent people the user works with, recorded for personal organisation rather than collaboration inside the app.
- A public, multi-user release is a possible future phase, outside V1 scope.

## Candidate and search

- Use the candidate CV, portfolio, experience and user-confirmed skills, including AI skills.
- Search worldwide for remote work from Nigeria and relocation opportunities.
- Include all relevant seniority levels and full-time, part-time, internship, freelance and contract opportunities.
- Include every relevant industry; prioritise newly launched companies, early-stage startups and AI startups.
- Clearly display seniority, employment type, sector, company stage, location, salary when known, eligibility and match explanation.

## Early project discovery

- Keep **Early Projects** strictly for projects that are pre-launch, actively launching, or in a clearly evidenced immediate launch window. Ongoing ordinary development is not enough.
- Cover Web3, crypto, NFTs, trading, AI and equivalent early opportunities across other industries.
- Keep the broad **Opportunities** surface for all relevant openings: jobs, internships, contracts, freelance work, hackathons, competitions, build challenges, bounties, grants, collaborations and clearly labelled potential outreach leads.
- Provide one shared owner-only **Watchlist** containing saved projects and opportunities with source provenance and an Apply action.
- Provide a separate Hackathons page for discovery, but require every hackathon to be added to Watchlist before the Apply action becomes available.
- Every project, opportunity and watchlist item opens a detail view with the available company/contact information, eligibility, evidence, freshness, profile match, matched skills and gaps.
- Identify engineering and other skill-relevant opportunities rather than treating early projects as investment recommendations.
- Record sources, observed dates, development activity, opportunity status and confidence in company-stage assessments.
- Distinguish a confirmed opening from a inferred outreach opportunity; do not claim a team is hiring without evidence.
- Let the user watch projects and receive meaningful-change alerts.
- Require approval for outreach and applications.

## Applications and Gmail

- Provide a web dashboard and email alerts; add Telegram later.
- Integrate Gmail to read job-related messages, track threads and send approved emails.
- Use the user's personal Gmail account, alabiabubakr2020@gmail.com, for both job-search and company correspondence in V1.
- Maintain one Gmail connection with separate dashboard views and record associations for personal job-search and company correspondence. Allow manual correction of classification and flag ambiguous threads for review.
- Emails sent from either workspace use the connected personal Gmail identity; dashboard separation does not create separate mailboxes or company-domain sender identities.
- Tailor each CV, cover letter and screening answer using actual candidate experience.
- Apply from a Watchlist item, Opportunity detail or Early Project detail. Show a guided manual-form flow, a separately approved cold-email draft, or a supported auto-submission flow; automatic submission always requires approval of the exact version and destination.
- Match hackathons to the candidate's skills and show rules, dates, deadline, prize, location/online format, team-size requirements and submission steps before applying.
- Require approval of the exact application version before submission; material changes invalidate approval.
- Store submitted documents, prevent duplicates and show submission success, failure or required manual steps.

## Interview and assessment preparation

- Detect interview and assessment invitations, deadlines and scheduling requests.
- Provide sourced company research, study materials, practice questions and preparation schedules.
- Scan Gmail invitations and assessments with source message evidence, then create study guides, quizzes, text mock interviews and feedback.
- Offer text mock interviews and feedback in V1; add voice later.

## AI architecture proposal

- TypeScript, Next.js/React dashboard, Node.js backend and separate background workers.
- PostgreSQL with pgvector, private file storage, BullMQ and Redis.
- Groq for extraction, drafting and mock interviews; Voyage AI for embeddings and reranking.
- Model choices remain configurable and require task-specific quality evaluation.

## Current-employer workspace

- Include a workspace for managing the company the user currently works for.
- V1 scope: teams, clients, company emails and the user's tasks for that company.
- Teams: team directory, responsibilities and task ownership, managed only by the user; no member login or shared access in V1.
- Clients: contact details, notes, linked email threads and follow-up tasks.
- Company emails: shared personal Gmail connection, thread organisation, client/team linking, summaries and draft replies. Sending requires user approval.
- Personal company tasks: title, description, priority, deadline, status and optional team/client/email links.
- Keep company reminders and activity visible in the company workspace.
- Gmail integration details remain to be defined; the provider and shared account choice are confirmed.
- Keep personal job-search and company records in distinct dashboard workspaces backed by the same personal Gmail account; only the user can access either workspace in V1.

