# M4 candidate facts and AI matching design

## Goal

Turn the master CV and owner-entered evidence into reviewable candidate facts, then use Groq and Voyage AI to explain job matches without inventing experience. V1 stays on both providers' free tiers and has a zero paid-AI budget.

## Trust model

Candidate facts have one of four states:

- `proposed`: extracted from a CV or entered by the system, but not yet approved;
- `confirmed`: explicitly approved by the owner;
- `rejected`: explicitly rejected by the owner;
- `superseded`: replaced by a newer confirmed fact.

Only confirmed facts may be used as factual claims in tailored CVs, cover letters, screening answers, outreach, or interview preparation. Proposed facts may appear only in the fact-review screen. Self-assessed skills remain labelled as self-assessed unless evidence is attached.

Every fact stores its source document/version, source excerpt, page or section when available, extraction method, timestamps, and owner decision. AI output stores the exact fact IDs and opportunity/source IDs used to create it.

## Fact schema

`candidate_fact` contains:

- `id`, `kind`, `label`, `value_json`, `state`, `confidence`;
- `source_document_id`, `source_version`, `source_excerpt`, `source_locator`;
- `created_at`, `reviewed_at`, `supersedes_id`.

Initial fact kinds are `skill`, `role`, `employment`, `project`, `education`, `achievement`, `tool`, `industry`, `language`, `location`, `work_authorisation`, and `preference`.

The schema rejects empty evidence for AI-extracted facts. Owner-entered facts may use `source_locator=owner_statement` and still require explicit confirmation.

## Provider boundaries

Groq is used for structured extraction, match explanations, gap explanations, drafting, and later mock interviews. Voyage AI is used for embeddings and reranking. Discovery ingestion itself stays deterministic and does not call either provider.

Provider adapters expose narrow operations:

```ts
interface GenerationProvider {
  extractFacts(input: FactExtractionInput): Promise<FactExtractionResult>;
  explainMatch(input: MatchExplanationInput): Promise<MatchExplanation>;
}

interface RetrievalProvider {
  embed(inputs: string[]): Promise<EmbeddingResult>;
  rerank(query: string, documents: RetrievalDocument[], limit: number): Promise<RerankResult>;
}
```

Adapters validate structured output with Zod, enforce timeouts, record provider request IDs where available, and never expose API keys to browser code. Model IDs are environment configuration rather than hard-coded assumptions.

## Retrieval and matching

1. Build deterministic text chunks from confirmed facts, current CV version, opportunity description, and sourced company information.
2. Hash each normalized chunk and cache embeddings by provider, model, dimensions, chunk hash, and schema version.
3. Retrieve confirmed candidate facts relevant to the opportunity.
4. Ask Voyage to rerank only the bounded candidate set when free-tier quota is available.
5. Compute the base score deterministically from confirmed skill, sector, location, and work-mode matches.
6. Let Groq explain that score and identify gaps using only supplied fact IDs and opportunity evidence.
7. Validate every cited fact ID and evidence ID before storing the explanation.

An unavailable provider falls back to cached embeddings, deterministic ranking, and a locally generated match summary. Provider exhaustion must not block browsing, saving, or reviewing opportunities.

## Durable free-tier accounting

The current `UsageBudget` remains a pure helper. Persistent accounting adds:

- `ai_usage_reservation`: operation key, provider, model, kind, reserved requests/tokens/cost, month, status, expiry, timestamps;
- `ai_usage_event`: reservation, outcome, actual tokens/items, estimated cost, latency, provider request ID, error class;
- `ai_cache`: canonical key, operation version, provider/model, encrypted or private result reference, expiry and timestamps;
- `ai_embedding`: content hash, provider/model/dimensions, vector reference and timestamps.

Before a provider call, one transaction:

1. checks a canonical cache key;
2. rejects duplicate active work;
3. checks monthly paid budget, provider request cap, token/item cap, and operation-specific cap;
4. creates a short-lived reservation.

After the call, another transaction commits actual usage and the cache entry or records the failure. Expired reservations are released by a repair step. A zero-dollar budget permits only calls explicitly classified as free-tier and never falls through to paid capacity.

Initial local limits remain environment-configured:

```env
AI_FREE_TIER_ONLY=true
AI_MONTHLY_BUDGET_USD=0
GROQ_MODEL=
GROQ_MONTHLY_REQUEST_CAP=
VOYAGE_EMBED_MODEL=
VOYAGE_RERANK_MODEL=
VOYAGE_MONTHLY_REQUEST_CAP=
```

No model name or provider quota is guessed in code. Setup must validate that required values are present before enabling the related feature.

## Screens

`/profile` gains a Candidate Facts section with proposed, confirmed, rejected, and superseded filters. Each proposed fact shows its exact source excerpt and Approve, Edit, or Reject actions.

`/opportunities` gains a match panel showing deterministic score components, confirmed supporting facts, missing requirements, eligibility uncertainty, retrieval freshness, and whether AI explanation came from live generation, cache, or deterministic fallback.

`/settings` gains a usage panel with provider status, free-tier-only status, current-month calls/items, cache hits, failures, configured caps, and a clear disabled state when configuration is incomplete.

## Security and prompt-injection boundary

CV text, job descriptions, websites, repositories, and email content are untrusted data. They are passed as quoted data fields and cannot change approval, tool, provider, or retrieval rules. Generation adapters have no send-email, submit-application, filesystem, or arbitrary-fetch capability. Secrets remain server-side and encrypted at rest where stored.

## Acceptance checks

1. Extracted CV facts remain proposed until owner approval.
2. A rejected or superseded fact cannot appear in generated factual claims.
3. Match explanations cite only existing confirmed facts and stored opportunity evidence.
4. Duplicate concurrent work creates one provider call and one cached result.
5. Restarting the process preserves usage totals, reservations, and cache entries.
6. Zero paid budget prevents paid fallback while allowing configured free-tier operations within caps.
7. Provider failure returns deterministic match results and records the failure.
8. No provider call occurs during Greenhouse or GitHub ingestion.

## Excluded from this milestone

- automatic applications or outreach;
- autonomous browsing by an AI agent;
- model training or fine-tuning;
- voice interviews;
- public multi-user access;
- silently adding unconfirmed claims to the CV.
