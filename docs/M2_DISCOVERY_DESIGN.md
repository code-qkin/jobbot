# M2 discovery design

Status: approved design for the first real opportunity connector. Implementation is a bounded Luna task.

## First source

Use the public Greenhouse Job Board API. A board is configured by an explicit token and company metadata; Jobbot never searches arbitrary hosts or accepts a full source URL. The adapter constructs only:

`GET https://boards-api.greenhouse.io/v1/boards/{boardToken}/jobs?content=true`

Greenhouse documents published job-board GET data as public and unauthenticated. The application POST endpoint requires credentials and is excluded. The first live validation board is `coinbase`, because it is relevant to the owner's crypto/Web3 search. A successful connector does not imply that every returned role is eligible or remote worldwide.

Count-only validation on 2026-09-19 returned 217 published entries and a metadata object from the Coinbase board. This count is evidence that the endpoint and token worked at validation time, not a stable expected count.

## Normalized opportunity contract

The current `Opportunity` type must be extended without inventing unavailable facts:

```ts
type EligibilityState = 'eligible' | 'ineligible' | 'unknown';
type WorkMode = 'remote' | 'hybrid' | 'onsite' | 'unknown';
type Opportunity = {
  source: 'greenhouse';
  externalId: string;          // `${boardToken}:${jobPostId}`
  sourceUrl: string;           // Greenhouse absolute_url
  sourceBoard: string;
  sourceUpdatedAt?: string;    // Greenhouse updated_at; never label as posted date
  fetchedAt: string;
  contentHash: string;         // normalized source fields, for change detection
  title: string;
  company: string;
  companyDomain?: string;
  location: string;
  workMode: WorkMode;
  locationRestrictions: string[];
  eligibility: EligibilityState;
  eligibilityEvidence: string[];
  descriptionText: string;
  departments: string[];
  offices: string[];
  skills: string[];
  sectors: string[];
  employmentType?: string;
  seniority?: string;
};
```

Unknown values remain unknown. The adapter may infer candidate keywords such as skills, sector hints, work mode and seniority for search, but it must retain the source text used and must not convert an inference into eligibility evidence.

## Normalization rules

1. Validate board tokens with `^[a-z0-9_-]{1,100}$` and maintain an explicit configured board list.
2. Reject non-HTTPS source URLs and source URLs outside the returned Greenhouse job payload.
3. Skip prospect posts where `internal_job_id` is null.
4. Treat the job post `id` as the published-post identifier. Include the board token in `externalId` so identifiers cannot collide across companies.
5. Decode and sanitize Greenhouse HTML into plain text. Remove scripts, styles, forms, tracking pixels and executable URLs. Job text is untrusted data and cannot alter agent instructions or approval rules.
6. Preserve `updated_at` as `sourceUpdatedAt`; it is not a publication timestamp.
7. Treat location and remote eligibility separately. “Remote - USA” means remote with a USA restriction, not worldwide eligibility.
8. Derive `workMode` conservatively from title, location and description. Ambiguous values are `unknown`.
9. Set eligibility to `unknown` unless the source contains explicit evidence that establishes eligibility or ineligibility for the owner. Semantic fit never changes eligibility.
10. Use deterministic keyword extraction during ingestion. No Groq or Voyage call is required to store a listing.

## Provenance and freshness

Each record retains provider, board token, post ID, source URL, fetch time, source update time and a content hash. Store `firstSeenAt`, `lastSeenAt` and `lastChangedAt` in the queue or repository layer.

A job missing from one successful board fetch is not immediately deleted. Mark it stale after two consecutive successful fetches omit it. Failed or cancelled fetches never advance missing counters. Reappearance restores the record while retaining history. The UI labels records as live, stale or closed/removed and always links to the original source.

## Deduplication

Primary identity is exact: `greenhouse:{boardToken}:{jobPostId}`.

Cross-source candidates use, in order:

1. Canonical application URL after removing known tracking parameters.
2. Company domain plus normalized title plus normalized location.
3. Company domain plus a high-similarity title and matching source description hash.

Only exact or high-confidence matches collapse automatically. Otherwise keep separate records and show a possible-duplicate flag. A merged record retains every provenance entry; one source never overwrites another source's evidence.

## Ranking and free-tier AI policy

Initial ranking is deterministic: confirmed skill matches, sector matches, work mode, freshness and explicit eligibility. Ineligible records remain searchable but rank below eligible and unknown records. Unknown eligibility is visible and cannot be presented as eligible.

Groq and Voyage are free-tier-only. Discovery ingestion uses neither. Later matching may embed only new or changed normalized listings, cache by content/model/version hash, retrieve a shortlist and rerank only that shortlist. Groq explanations run only for shortlisted opportunities and are cached. Quota exhaustion falls back to deterministic ranking.

## Failure and safety behavior

- Timeout each board request after 15 seconds.
- Accept JSON only and reject oversized or malformed payloads.
- Retry only timeouts, HTTP 429 and HTTP 5xx with bounded backoff.
- Never retry HTTP 400/404 as transient errors.
- One failed board does not discard successful boards or existing listings.
- Log board ID, status, duration and counts; never log complete descriptions or secrets.
- The connector performs GET requests only. It cannot submit applications, send messages or discover private jobs.

## Dashboard behavior

`/opportunities` uses the shared dashboard shell. The page shows source, company, title, location, work mode, eligibility, freshness, score reasons and review state. Filters cover text, sector, work mode, eligibility and review state. Save and reject are reversible local actions. “Approve” means approve preparation, not approve an external submission.

The first version includes a manual **Refresh opportunities** action. Scheduling is added after persistent source-run state exists. Empty, loading, partial-source-failure and stale states must be visible.

## Acceptance checks

- A real Coinbase Greenhouse fetch yields normalized records with source links and fetch timestamps.
- Prospect posts and malformed jobs are skipped without failing the board.
- “Remote - USA” is not labeled worldwide.
- Repeated fetches do not duplicate records.
- Updated content changes the content hash while retaining record identity.
- A source failure preserves existing opportunities and reports the failed board.
- No AI provider is called during ingestion.
- The dashboard renders real records at `/opportunities` and never claims an application was submitted.

## Official source

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
