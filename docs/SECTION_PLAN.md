# Product build sequence

We will finish one user-facing section at a time. Each section gets its data contract, page UI, detail flow, approval rules, and verification before the next section starts.

## 1. Inbox and Gmail

Completed for this pass. The inbox is focused on triage: job-related filtering, search, category filtering, unread state, notification review, visible classification confidence, expandable message details, and Gmail deep links. Draft and sent application records now live in the Applications section; Gmail remains the provider and notification source. Sending always requires explicit approval and confirmation.

## 2. Opportunities

All job openings and role types live here: remote, internship, contract, full-time, relocation, and worldwide roles. Each detail view must show source, company, contact information when available, eligibility, matched skills, gaps, and the next action.

## 3. Early projects

This section is limited to launch-stage or actively building projects. It is for discovery signals and outreach leads, not confirmed job openings. Every item must show evidence and a reason it qualifies as early-stage.

## 4. Hackathons

Hackathons have their own discovery page and deadline-focused details. They enter the Watchlist before any application workflow starts.

## 5. Watchlist

This is the shared shortlist for saved opportunities, early projects, and hackathons. Each item has a detail view and an Apply action that opens the correct application guide.

## 6. Applications

The application workspace explains how to apply manually, preview the current CV and tailored materials, prepare a cold email, review draft and sent application emails, or request an explicitly supported automated flow. Automated submission remains approval-gated.

## 7. Interview preparation

Gmail invitation evidence creates a preparation workspace with study materials, quizzes, mock interviews, and progress history. Voice and calendar integrations follow the text workflow.

## 8. Company workspace

Teams, clients, and personal company tasks stay separate from job-search data. This remains owner-only in V1.

After these sections are stable, we finish PostgreSQL provisioning, private CV object storage, scheduled discovery, email notifications, and deployment health checks.
