import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, desc } from 'drizzle-orm';
import { Pool } from 'pg';
import { contacts, tasks } from '../db/schema.ts';

export type PgOwnerScope = { ownerId: string; workspaceId: string };
export type PgRepository = {
  listContacts(scope: PgOwnerScope): Promise<typeof contacts.$inferSelect[]>;
  listTasks(scope: PgOwnerScope): Promise<typeof tasks.$inferSelect[]>;
  close(): Promise<void>;
};

export function createPgRepository(connectionString: string): PgRepository {
  if (!connectionString) throw new Error('DATABASE_URL is required for PostgreSQL mode');
  const pool = new Pool({ connectionString, max: 5, idleTimeoutMillis: 10_000 });
  const database: NodePgDatabase = drizzle(pool);
  return {
    async listContacts(scope) {
      return database.select().from(contacts).where(and(eq(contacts.ownerId, scope.ownerId), eq(contacts.workspaceId, scope.workspaceId))).orderBy(desc(contacts.createdAt));
    },
    async listTasks(scope) {
      return database.select().from(tasks).where(and(eq(tasks.ownerId, scope.ownerId), eq(tasks.workspaceId, scope.workspaceId))).orderBy(desc(tasks.createdAt));
    },
    async close() { await pool.end(); },
  };
}
