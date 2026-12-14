import { DatabaseSync } from 'node:sqlite';
import { Pool } from 'pg';
import { resolve } from 'node:path';

const connectionString = process.env.DATABASE_URL?.trim();
if (!connectionString) throw new Error('DATABASE_URL is required');
const source = resolve(process.env.SQLITE_SOURCE_PATH || 'data/jobbot.sqlite');
const sqlite = new DatabaseSync(source, { readOnly: true });
const postgres = new Pool({ connectionString, max: 2, ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false } });

try {
  const settings = sqlite.prepare('SELECT key, payload FROM settings ORDER BY key').all();
  const records = sqlite.prepare('SELECT id, kind, payload FROM records ORDER BY id').all();
  const client = await postgres.connect();
  try {
    await client.query('BEGIN');
    for (const row of settings) await client.query('INSERT INTO app_settings (key, payload, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET payload=excluded.payload, updated_at=now()', [String(row.key), String(row.payload)]);
    for (const row of records) await client.query('INSERT INTO app_records (id, kind, payload, updated_at) VALUES ($1, $2, $3::jsonb, now()) ON CONFLICT (id) DO UPDATE SET kind=excluded.kind, payload=excluded.payload, updated_at=now()', [String(row.id), String(row.kind), String(row.payload)]);
    await client.query('COMMIT');
    console.log(`Migrated ${settings.length} settings and ${records.length} records from ${source}.`);
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
} finally { sqlite.close(); await postgres.end(); }
