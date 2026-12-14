import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { createRequire } from 'node:module';
const seed = createRequire(import.meta.url)('../candidate-profile.json') as { name: string; focus: string; skills: Record<string, string> };

export type Entity = { id: string; name: string; email: string; details: string; status: string; priority: string; due: string; relatedId: string };
export type Kind = 'teams' | 'clients' | 'tasks';
export type Profile = { name: string; focus: string; skills: Record<string, string>; company: string };
let database: DatabaseSync | undefined;
const dataRoot = process.env.NODE_TEST_CONTEXT ? mkdtempSync(join(tmpdir(), 'jobbot-test-')) : join(process.cwd(), 'data');
function db() {
  if (database) return database;
  mkdirSync(join(dataRoot, 'cvs'), { recursive: true });
  database = new DatabaseSync(join(dataRoot, 'jobbot.sqlite'));
  database.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, payload TEXT NOT NULL);');
  database.prepare('INSERT OR IGNORE INTO settings VALUES (?, ?)').run('profile', JSON.stringify({ name: seed.name, focus: seed.focus, skills: seed.skills, company: '' }));
  return database;
}
export function list(kind: string): Entity[] {
  return db().prepare('SELECT payload FROM records WHERE kind=? ORDER BY rowid DESC').all(kind).map(r => JSON.parse(String(r.payload)));
}
export function save(kind: Kind, value: Omit<Entity, 'id'>, id?: string) {
  if (id && !db().prepare('SELECT id FROM records WHERE id=? AND kind=?').get(id, kind)) return null;
  const record = { ...value, id: id || randomUUID() };
  db().prepare('INSERT INTO records VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(record.id, kind, JSON.stringify(record));
  return record;
}
export function remove(kind: Kind, id: string) { return db().prepare('DELETE FROM records WHERE id=? AND kind=?').run(id, kind).changes > 0; }
export function removeWithUnlinkedTasks(kind: Kind, id: string) {
  const database = db();
  database.exec('BEGIN IMMEDIATE');
  try {
    const deleted = database.prepare('DELETE FROM records WHERE id=? AND kind=?').run(id, kind).changes > 0;
    if (deleted && (kind === 'teams' || kind === 'clients')) {
      for (const task of list('tasks')) if (task.relatedId === id) {
        const { id: taskId, ...value } = task;
        database.prepare('UPDATE records SET payload=? WHERE id=? AND kind=?').run(JSON.stringify({ ...value, id: taskId, relatedId: '' }), taskId, 'tasks');
      }
    }
    database.exec('COMMIT');
    return deleted;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
export function setting<T>(key: string): T | null {
  const row = db().prepare('SELECT payload FROM settings WHERE key=?').get(key);
  return row ? JSON.parse(String(row.payload)) : null;
}
export function setSetting(key: string, value: unknown) {
  db().prepare('INSERT INTO settings VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload').run(key, JSON.stringify(value));
}
/** Atomic single-use claim, used for OAuth state replay protection. */
export function takeSetting<T>(key: string): T | null {
  const row = db().prepare('DELETE FROM settings WHERE key=? RETURNING payload').get(key);
  return row ? JSON.parse(String(row.payload)) : null;
}
