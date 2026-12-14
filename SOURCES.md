# Discovery source plan

Research date: 2026-09-17. These are documentation-backed integration candidates, not implemented or live-tested connectors. Discovery and submission capabilities must be tested separately.

## First connector group

| Source | Discovery approach | Application approach | Limitation |
|---|---|---|---|
| Greenhouse | Public job-board GET endpoints for known company board tokens | Hosted application page initially | API submission needs the employer's Job Board API key, which a candidate normally does not have |
| Lever | Public postings API for known company site handles | Hosted apply URL initially | Validate current submission credentials, custom fields and rate limits before enabling direct sending |
| Ashby | Public job-posting API for known company boards | Returned apply URL initially | Public listing access is distinct from authenticated employer APIs |
| Gmail alerts | Read connected account's relevant job alerts | Original listing or approved email where accepted | Alert content is not proof that the job is still open |
| Imported URLs | User adds a job or project URL with optional pasted details | Hosted form or explicitly accepted email | Parsing support varies; show manual fallback |

These ATS endpoints list jobs per company, not across every employer. Maintain a company/board registry and expand it through company discovery and owner-imported sources.

Documentation:

- [Greenhouse Job Board API](https://docs.greenhouse.io/job-board.html)
- [Lever Postings API](https://github.com/lever/postings-api)
- [Ashby public job postings](https://developers.ashbyhq.com/docs/public-job-posting-api)
- [Gmail API](https://developers.google.com/workspace/gmail/api/guides)

## Early project discovery group

| Source | Value | Initial integration plan |
|---|---|---|
| GitHub public repositories and organisations | Public development activity and project links, including pre-launch teams | API-based watchlist and bounded searches; review rate limits and exclude private repositories |
| Product Hunt | Launch announcements and product/company leads | Optional authenticated GraphQL connector after checking applicable use conditions; imported links as fallback |
| Y Combinator company directory | Startup discovery across industries and batches | Curated company links and career-page registry; no public API assumed |
| Superteam Earn | Web3 bounties and freelance opportunities, particularly Solana | Imported listing links initially; verify supported feeds/APIs before automated collection |
| Company announcements/career pages | First-party evidence of stage, roles and building activity | Per-domain adapters or available feeds after validation |

Development activity and launch announcements produce potential leads. Only explicit hiring, bounty, grant or collaboration evidence produces a confirmed opening. Do not infer company age from repository creation or use activity as an investment signal.

Documentation and source pages:

- [GitHub repository API](https://docs.github.com/en/rest/repos/repos)
- [GitHub repository search](https://github.com/github/docs/blob/main/content/search-github/searching-on-github/searching-for-repositories.md)
- [Product Hunt API](https://www.producthunt.com/v2/docs)
- [YC company directory example](https://www.ycombinator.com/companies/industry/b2b)
- [Superteam Earn](https://superteam.fun/earn/)
- [Superteam participation flow](https://docs.superteam.fun/the-superteam-handbook/community/faqs/superteam-earn-faq)

## Additional coverage

- LinkedIn: Gmail alerts and imported job URLs first. Partner-restricted API access is not assumed. [API access documentation](https://learn.microsoft.com/sv-se/linkedin/shared/authentication/getting-access).
- Remotive: optional public remote-jobs feed after reviewing attribution, freshness, usage and redistribution rules. [Official API help](https://support.remotive.com/en/article/list-remote-jobs-public-api-105pww2/).
- Wellfound, other Web3 boards, grant portals, accelerators and sector-specific boards: further research queue. Do not advertise automated coverage until an integration is validated.
- Social and community announcements: future connectors subject to supported access; imported links available in V1.

## Connector acceptance checklist

1. Verify endpoint/credentials, access conditions, supported usage and request limits.
2. Fetch real records and validate IDs, descriptions, application URLs and pagination.
3. Store source URL, fetched time, source-provided dates and raw provenance. A fetched time is not a posting date.
4. Check country restrictions and distinguish missing salary/sponsorship from explicit negatives.
5. Test duplicates, stale listings, changed content, upstream failures and recovery.
6. Publish discovery/submission/manual capability labels separately in settings.

All initial external ATS applications use a reviewable manual completion route unless a supported submission integration is proven. Approved Gmail applications are available only when the listing explicitly accepts email at the reviewed destination.
