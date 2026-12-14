# PostgreSQL cutover

Jobbot still uses local SQLite by default. The PostgreSQL tables and migration command are ready, but the app must not switch until the migrated row counts and owner login are verified.

## Provision

1. Create a Neon Postgres database through the Vercel Marketplace.
2. Pull the Vercel environment into `.env.local`, or add its pooled connection string as `DATABASE_URL`.
3. Keep `STORAGE_MODE=sqlite` during the copy and verification stages.

## Create the schema

Run the SQL migrations against the provisioned database with Drizzle. The generated migrations create the structured M1 tables plus `app_settings` and `app_records`, which preserve all current SQLite payloads during the staged cutover.

## Copy current local data

Run:

```text
npm run db:migrate:sqlite
```

The command opens `data/jobbot.sqlite` read-only, copies settings and records in one PostgreSQL transaction, and rolls back the entire copy if any row fails. Re-running it is safe because keys and IDs are upserted.

To migrate a different SQLite backup, set `SQLITE_SOURCE_PATH` to its exact path for that command.

## Verify before switching

Compare the reported settings and record counts with SQLite. Then verify login, profile, CV metadata, Gmail connection state, opportunities, watchlist, applications and preparation history against PostgreSQL. Do not enable PostgreSQL mode until these checks pass.

## Remaining implementation

The next slice replaces synchronous SQLite reads throughout the application with the asynchronous storage interface, adds a database health check, and enables `STORAGE_MODE=postgres` only when `DATABASE_URL` is present. CV file bytes also need private object storage before hosted V1; only CV metadata belongs in PostgreSQL.
