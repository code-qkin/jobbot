import { list, removeWithUnlinkedTasks, save, type Entity, type Kind } from './store.ts';
import { deletePgRecord, listPgRecords, writePgRecord } from './pg-store.ts';
import { randomUUID } from 'node:crypto';

export type RecordInput = Omit<Entity, 'id'>;

export interface RecordRepository {
  list(kind: Kind): Promise<Entity[]>;
  save(kind: Kind, value: RecordInput, id?: string): Promise<Entity | null>;
  delete(kind: Kind, id: string): Promise<boolean>;
}

/** Async boundary for the current SQLite adapter; the API does not depend on SQLite details. */
export const sqliteRepository: RecordRepository = {
  async list(kind) { return list(kind); },
  async save(kind, value, id) { return save(kind, value, id); },
  async delete(kind, id) { return removeWithUnlinkedTasks(kind, id); },
};

/** PostgreSQL adapter for the generic company records API. It is selected only when explicitly enabled. */
export const postgresRepository: RecordRepository = {
  async list(kind) {
    return (await listPgRecords(kind)).map((record) => ({ id: record.id, ...(record.payload as Omit<Entity, 'id'>) })) as Entity[];
  },
  async save(kind, value, id) {
    const recordId = id || randomUUID();
    await writePgRecord(recordId, kind, value);
    return { id: recordId, ...value } as Entity;
  },
  async delete(kind, id) {
    return deletePgRecord(kind, id);
  },
};

/** Runtime storage boundary. SQLite remains the default until STORAGE_MODE=postgres is configured. */
export function getRecordRepository(): RecordRepository {
  return process.env.STORAGE_MODE === 'postgres' ? postgresRepository : sqliteRepository;
}
