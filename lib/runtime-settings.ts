import { readPgSetting, writePgSetting } from './pg-store.ts';
import { setting, setSetting } from './store.ts';

/** Async settings boundary. PostgreSQL is opt-in; SQLite remains the local default. */
export async function readRuntimeSetting<T>(key: string): Promise<T | null> {
  return process.env.STORAGE_MODE === 'postgres' ? readPgSetting<T>(key) : setting<T>(key);
}

export async function writeRuntimeSetting(key: string, value: unknown): Promise<void> {
  if (process.env.STORAGE_MODE === 'postgres') await writePgSetting(key, value);
  else setSetting(key, value);
}
