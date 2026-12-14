# M3 early-project discovery design

## Goal

Find early AI, Web3, crypto, NFT, trading and other emerging projects that may become relevant employers or outreach leads. The system must distinguish public activity from evidence of hiring.

## First source: GitHub

The first bounded source is the public GitHub REST API. Search and repository reads use a server-side allowlist of query terms and the official API host. A token is optional for public data, but a future token must be stored encrypted and rate-limited. GitHub documents repository events and activity endpoints for public activity signals ([activity API](https://docs.github.com/en/rest/activity), [REST API overview](https://docs.github.com/en/rest)).

The first implementation should support an owner-configured watchlist rather than broad crawling:

```env
GITHUB_WATCHLIST=owner/repository|AI,web3;another/project|crypto
```

This keeps requests bounded and makes every result explainable. Search across GitHub and launch directories can follow after the watchlist path is stable.

## Project record

Each project stores `source`, `externalId`, `name`, `organization`, `url`, `description`, `topics`, `sectors`, `primaryLanguage`, `createdAt`, `updatedAt`, `lastPushedAt`, `stars`, `forks`, `openIssues`, `license`, `archived`, `activityEvidence`, `stageSignals`, `confidence`, `firstSeenAt`, `lastSeenAt`, and `state`.

`state` is `new`, `watching`, `dismissed`, or `contacted`. Contacted remains a manual label; the bot never sends outreach automatically.

## Evidence rules

Signals are descriptive and timestamped:

- recent pushes, releases, open issues and pull requests show public development activity;
- a new repository, active topics, a public roadmap, grants, bounties or a hiring page may indicate an emerging project;
- none of these signals prove that the team is hiring;
- only an explicit job post or owner-confirmed contact becomes an opportunity or application lead.

The UI must show the evidence links and collection time. If evidence is missing or stale, the value is `unknown`, not false.

## Confidence

Confidence is a deterministic band based on observed signals, not an AI opinion:

- `low`: one weak signal or stale activity;
- `medium`: at least two recent activity signals or one strong stage signal;
- `high`: several recent signals plus an explicit public hiring or bounty link.

AI may summarize evidence later through the existing free-tier budget controls, but AI cannot promote a project to a job opportunity without a source link.

## Refresh and safety

Refresh is manual in V1, authenticated, same-origin and bounded to the configured watchlist. Results are upserted by `source:externalId`; repeated refreshes update freshness and evidence without duplicates. HTTP errors are reported per source. No repository cloning, code execution, private repository access, or automatic messaging is included.

## Dashboard

Add `/projects` to the shared dashboard. Each card shows project, sectors, recent activity, confidence, evidence links and actions for Watch, Dismiss and Mark contacted. A separate label makes clear that a project is a potential lead rather than a confirmed job.

## Acceptance checks

1. A valid public repository fixture becomes one project record with evidence and a deterministic confidence band.
2. Archived or malformed repositories are handled safely.
3. Two refreshes do not duplicate records.
4. Source failures are visible without losing successful results.
5. The dashboard never labels project activity as proof of hiring.
6. No Groq or Voyage call occurs during ingestion.
