import { Pool } from 'pg';

export type StoredRecord = { id: string; kind: string; payload: unknown };
export type StoredSetting = { key: string; payload: unknown };

let pool: Pool | undefined;

export function postgresConfigured() { return Boolean(process.env.DATABASE_URL?.trim()); }

export function getPostgresPool() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) throw new Error('DATABASE_URL is required for PostgreSQL mode');
  if (!pool) pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000, ssl: connectionString.includes('localhost') ? undefined : { rejectUnauthorized: false } });
  return pool;
}

export async function readPgSetting<T>(key: string): Promise<T | null> {
  const result = await getPostgresPool().query<{ payload: T }>('SELECT payload FROM app_settings WHERE key=$1', [key]);
  return result.rows[0]?.payload ?? null;
}

export async function writePgSetting(key: string, payload: unknown) {
  await getPostgresPool().query('INSERT INTO app_settings (key, payload, updated_at) VALUES ($1, $2::jsonb, now()) ON CONFLICT (key) DO UPDATE SET payload=excluded.payload, updated_at=now()', [key, JSON.stringify(payload)]);
}

export async function listPgRecords(kind: string): Promise<StoredRecord[]> {
  const result = await getPostgresPool().query<StoredRecord>('SELECT id, kind, payload FROM app_records WHERE kind=$1 ORDER BY updated_at DESC', [kind]);
  return result.rows;
}

export async function writePgRecord(id: string, kind: string, payload: unknown) {
  await getPostgresPool().query('INSERT INTO app_records (id, kind, payload, updated_at) VALUES ($1, $2, $3::jsonb, now()) ON CONFLICT (id) DO UPDATE SET kind=excluded.kind, payload=excluded.payload, updated_at=now()', [id, kind, JSON.stringify(payload)]);
}

export async function deletePgRecord(kind: string, id: string) {
  const client = await getPostgresPool().connect();
  try {
    await client.query('BEGIN');
    const result = await client.query('DELETE FROM app_records WHERE kind=$1 AND id=$2', [kind, id]);
    if (result.rowCount && (kind === 'teams' || kind === 'clients')) {
      await client.query("UPDATE app_records SET payload=jsonb_set(payload, '{relatedId}', to_jsonb(''::text), true), updated_at=now() WHERE kind='tasks' AND payload->>'relatedId'=$1", [id]);
    }
    await client.query('COMMIT');
    return Boolean(result.rowCount);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closePostgresPool() { if (pool) { const current = pool; pool = undefined; await current.end(); } }
