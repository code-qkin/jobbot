# Jobbot foundation

Gmail OAuth connection foundation is available at `/gmail`. See [GMAIL_SETUP.md](docs/GMAIL_SETUP.md) for Google Cloud setup and encrypted credential configuration. This step requests read-only access; mailbox sync and approved sending are not active yet.

Local login now uses durable hashed session tokens with eight-hour expiry and immediate logout revocation. Existing signed-cookie sessions require a fresh login. PostgreSQL sessions and hosted authentication configuration remain follow-up work.

Private local Next.js dashboard for the agreed Jobbot V1. Requires Node.js 24+.

Development model routing is defined in [AGENT_MODEL_POLICY.md](AGENT_MODEL_POLICY.md): Sol handles complex thinking and review; Luna handles bounded implementation. This is separate from the product's planned Groq/Voyage runtime providers.

## Run locally

1. `npm install`
2. `npm run setup`
3. `npm run dev`
4. Open http://127.0.0.1:3000 and use the password in LOCAL_LOGIN.txt.

Setup generates a salted password hash and session signing secret in .env.local. Both configuration and the local credential file are excluded from Git. Setup does not overwrite existing credentials. Keep LOCAL_LOGIN.txt private; remove it after storing the password safely.

## Working features

- Password-protected owner access and eight-hour signed sessions.
- Editable profile and skill proficiency; initial skills seeded from candidate-profile.json.
- Private master CV upload/download (PDF, DOCX or text, up to 10 MB).
- Team contacts, clients and tasks: create, edit, delete, search and status filtering.
- Tasks can link to a contact/client. Deleting a contact clears linked task associations.
- Persistent local SQLite storage and responsive dashboard.
- Provider-neutral Groq and Voyage adapters use durable request reservations, monthly caps and cached results. Run `npm run ai:validate` to check both configured providers with one bounded request each; successful checks are served from cache on later runs.
- Immutable application versions, hash-bound owner approval, idempotent manual submission attempts, owner-confirmed receipts, withdrawal and append-only history.

## Current limits

This is a local foundation, not a hosted deployment. SQLite lives in data/jobbot.sqlite and CV files in data/cvs; these contain personal data and are excluded from Git. Back up both together. The deployed architecture still calls for PostgreSQL, private object storage and background workers. Do not deploy this local SQLite foundation to an ephemeral hosting filesystem.

Gmail is connected through read-only OAuth, and the inbox can classify recent messages with local rules plus an optional capped Groq fallback. Groq and Voyage are configured and live-validated for free-tier-only use in V1: paid AI budget is zero, calls are bounded, and provider exhaustion falls back without breaking core workflows. Greenhouse job discovery, GitHub project discovery, deterministic matching, draft application tailoring and owner-confirmed manual application tracking are active. Email notifications, external automated submission and mock interviews remain future stages. No external messages or applications are sent by Jobbot.

CV contents are stored, not parsed or indexed yet. The owner password login is for this local single-user version; hosted access will require HTTPS and persistent rate limiting/production identity setup. Fonts request Google's font CDN and fall back to system fonts when unavailable.

## Verification

`npm run typecheck`, `npm test`, `npm run build`.

See [ROADMAP.md](ROADMAP.md) for build order and Sol/Luna assignments. BUILD_SPEC.md, REQUIREMENTS.md and SOURCES.md cover the full scope and discovery research.

## Branching & Deployment Workflow

This repository follows a three-environment release flow:

- **`dev`** — Active development and feature integration (local/preview builds, dev credentials).
- **`staging`** — Pre-production verification environment mirroring production configuration.
- **`main`** — Protected production branch; updated via pull requests from `staging` once CI (`typecheck`, `test`, `build`) passes.
