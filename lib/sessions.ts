import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const SESSION_LIFETIME_MS = 8 * 60 * 60 * 1000;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const wellFormed = (token: string | undefined): token is string => typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);

/** Raw tokens leave this adapter only at creation; persisted rows contain hashes. */
export class SessionStore {
  private readonly database: DatabaseSync;
  private readonly ownerId: string;
  constructor(path: string) {
    mkdirSync(dirname(path), { recursive: true });
    this.database = new DatabaseSync(path);
    this.database.exec(`PRAGMA journal_mode=WAL;
      PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS session_owner (singleton INTEGER PRIMARY KEY CHECK(singleton=1), id TEXT NOT NULL UNIQUE);
      CREATE TABLE IF NOT EXISTS owner_sessions (token_hash TEXT PRIMARY KEY, owner_id TEXT NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, created_at INTEGER NOT NULL);`);
    this.database.prepare('INSERT OR IGNORE INTO session_owner VALUES (1, ?)').run(randomUUID());
    this.ownerId = String(this.database.prepare('SELECT id FROM session_owner WHERE singleton=1').get()!.id);
  }
  create(now = Date.now()): string {
    const token = randomBytes(32).toString('hex');
    this.database.prepare('INSERT INTO owner_sessions VALUES (?, ?, ?, NULL, ?)').run(hashToken(token), this.ownerId, now + SESSION_LIFETIME_MS, now);
    return token;
  }
  valid(token: string | undefined, now = Date.now()): boolean {
    if (!wellFormed(token)) return false;
    return !!this.database.prepare('SELECT 1 FROM owner_sessions WHERE token_hash=? AND owner_id=? AND expires_at>? AND revoked_at IS NULL').get(hashToken(token), this.ownerId, now);
  }
  revoke(token: string | undefined, now = Date.now()): void {
    if (wellFormed(token)) this.database.prepare('UPDATE owner_sessions SET revoked_at=? WHERE token_hash=? AND owner_id=? AND revoked_at IS NULL').run(now, hashToken(token), this.ownerId);
  }
  close(): void { this.database.close(); }
}

let singleton: SessionStore | undefined;
export function sessions(): SessionStore {
  return singleton ??= new SessionStore(join(process.cwd(), 'data', 'jobbot.sqlite'));
}
