# Jobbot information architecture

This is the product boundary for the private V1 dashboard. It resolves the distinction between early projects, broad opportunities, the shared watchlist and application preparation.

## 1. Early Projects

Early Projects is a strict launch-stage view. It contains only projects with dated public evidence that they are:

- pre-launch and actively preparing a public launch;
- in the launch window; or
- newly launched with a clear continuation of launch activity.

An ordinary active repository, established company or general startup is not enough. If the evidence only shows ongoing development, it stays out of Early Projects. Evidence may include a launch announcement, public roadmap with a near-term launch, product testnet/beta release, founding announcement, grant or bounty tied to launch, or a public request for launch contributors. Every stage label stores its source and observation date. The page must say when a result is a potential outreach lead rather than a confirmed opening.

Early Projects can cover Web3, crypto, NFTs, trading, AI and other sectors relevant to the candidate. It is a discovery surface, not an investment recommendation and not proof that a team is hiring.

## 2. Opportunities

Opportunities is the broad openings feed. It includes sourced, actionable opportunities across every relevant industry and worldwide location:

- full-time and part-time jobs;
- internships, apprenticeships and graduate roles;
- freelance, contract and consulting work;
- hackathons, competitions and build challenges;
- bounties, grants, collaborations and other paid or defined contribution openings;
- confirmed employer openings and clearly labelled potential outreach leads.

Every record has an `opportunityType`, and filters can combine type, sector, seniority, work mode, location, eligibility, company stage and source. A potential outreach lead must never appear as a confirmed job opening. Early Projects can create an opportunity lead only when its source evidence supports that relationship; the lead retains the project ID and provenance.

## 2a. Hackathons

Hackathons have a separate `/hackathons` page because their discovery and preparation fields differ from ordinary job openings. The page can filter by theme, technology, deadline, prize, online/in-person format, team size and eligibility. A hackathon detail view contains the organiser, rules, judging criteria, required deliverables and official submission link.

Every hackathon must be saved to the shared Watchlist before application preparation is available. The page shows `Add to Watchlist` first; after saving, it shows `Open in Watchlist` and then `Apply`. This creates one auditable path for matching, review, reminders and application history.

## 3. Shared Watchlist

Watchlist is one owner-only queue containing records saved from either Early Projects or Opportunities. It stores a typed reference rather than copying the record:

- `sourceKind`: `project` or `opportunity`;
- `sourceId`, `savedAt`, `priority`, `notes`, `lastViewedAt`;
- `watchState`: `watching`, `applied`, `dismissed`, `archived`.

The same source record can have only one active watch entry. Refreshes update the source record and preserve watch history. Watchlist cards show whether the item came from Early Projects or Opportunities, its current evidence freshness and the next action. Each card has an Apply button that opens application preparation for that exact source item.

## 4. Detail views

Clicking any project, opportunity or watchlist card opens a detail view with a stable URL and the complete available evidence.

Opportunity details show the title, company or organiser, public company domain, public company or CEO contact when verified, opportunity type, seniority, sector, description, requirements, salary or prize when known, location, remote rules, relocation or sponsorship evidence, event dates and submission deadline when relevant, team-size rules, source links, freshness, eligibility and application channel.

Project details show the name, team or company, public founder/CEO contact when verified, sector, launch-stage evidence, launch dates or milestones, activity timeline, public links, open contribution or hiring signals, confidence, and the reason it qualified for the strict Early Projects view.

Unknown values remain unknown. Jobbot may show a public email address with its source and date; it must not guess an executive email or infer contact information from a domain.

Both details include a deterministic profile match generated from confirmed candidate facts and preferences:

- matching skills and evidence;
- related experience, tools and sectors;
- location, work-mode and eligibility fit;
- seniority and opportunity-type fit;
- missing or uncertain requirements;
- a clear explanation of why the item matches.

AI may explain the deterministic result using the cited fact and source IDs, but it cannot add a claim, change eligibility, or promote a lead to a confirmed opening.

## 5. Application preparation

Apply from Watchlist, Opportunities or a detail page creates or opens one application for that source item. The application page starts with a summary of the opportunity and a preparation guide:

1. Review the source requirements, eligibility and match gaps.
2. Choose the current master CV or an immutable tailored CV version.
3. Preview the exact CV, cover letter and screening answers.
4. Select the channel:
   - `manual_form`: a step-by-step guide and the approved documents for the owner to submit;
   - `cold_email`: an editable draft to a verified public contact, requiring separate send approval;
   - `supported_auto`: only a source adapter explicitly marked as capable, with exact-version approval immediately before the action.
5. Record the outcome and evidence.

No application is sent automatically merely because it is on the watchlist. Auto-capable channels still require owner approval of the exact version and destination. Unsupported forms, CAPTCHA, login requirements and unknown outcomes become manual steps and never claim success.

## 6. Interview and assessment preparation

The Interview page reads the connected Gmail mailbox through the bounded sync and looks for interview, assessment, scheduling and deadline signals. Each invitation retains the source message/thread ID, extracted dates, timezone evidence, confidence and owner correction state.

For a confirmed or owner-corrected invitation, Jobbot creates a preparation workspace containing:

- company and role research with source links;
- a study guide tailored to the submitted application and invitation format;
- technical and behavioural quizzes;
- a text mock interview with follow-up questions and feedback;
- a schedule and reminders for deadlines and practice.

Messages that are ambiguous stay in review. The system never invents a date or timezone, and it never completes an employer's live assessment for the candidate.

## Acceptance checks

1. A normal active repository does not appear in Early Projects without launch-stage evidence.
2. Opportunities can be filtered by opportunity type, including hackathons, and distinguish confirmed openings from outreach leads.
3. Saving from either surface creates one shared Watchlist entry and preserves provenance.
4. Every source card opens a detail view with evidence, contact data only when public and verified, eligibility and match reasons.
5. A hackathon cannot enter application preparation until it has an active Watchlist entry.
6. Apply from Watchlist reaches one application preparation record for that source item.
7. Manual, cold-email and supported-auto channels show distinct approval and completion rules.
8. An unverified CEO email is never generated or displayed as fact.
9. Gmail invitations retain message evidence and support study plans, quizzes and text mock interviews.
