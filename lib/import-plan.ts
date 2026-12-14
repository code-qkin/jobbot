import { createHash } from 'node:crypto';
import type { Entity } from './store.ts';

export type LegacySnapshot = { teams: Entity[]; clients: Entity[]; tasks: Entity[] };
export type ImportIssue = { code: 'invalid-record' | 'missing-contact'; kind: string; id?: string; message: string };
export type ImportPlan = { snapshotHash: string; contacts: Array<Entity & { kind: 'team' | 'client' }>; tasks: Entity[]; imports: Array<{ legacyKind: string; legacyId: string; targetId: string }>; issues: ImportIssue[] };

function validId(id: unknown): id is string { return typeof id === 'string' && id.length > 0; }
function validEntity(value: Entity): boolean { return validId(value.id) && typeof value.name === 'string' && value.name.trim().length > 0; }

export function createImportPlan(snapshot: LegacySnapshot): ImportPlan {
  const snapshotHash = createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');
  const issues: ImportIssue[] = [];
  const contacts: ImportPlan['contacts'] = [];
  const imports: ImportPlan['imports'] = [];
  const contactIds = new Set<string>();
  for (const kind of ['teams', 'clients'] as const) for (const record of snapshot[kind]) {
    if (!validEntity(record)) { issues.push({ code: 'invalid-record', kind, id: record?.id, message: 'Contact requires a stable id and non-empty name.' }); continue; }
    if (contactIds.has(record.id)) { issues.push({ code: 'invalid-record', kind, id: record.id, message: 'Duplicate contact id across legacy kinds.' }); continue; }
    contactIds.add(record.id);
    contacts.push({ ...record, kind: kind === 'teams' ? 'team' : 'client' });
    imports.push({ legacyKind: kind, legacyId: record.id, targetId: record.id });
  }
  const tasks: Entity[] = [];
  for (const record of snapshot.tasks) {
    if (!validEntity(record)) { issues.push({ code: 'invalid-record', kind: 'tasks', id: record?.id, message: 'Task requires a stable id and non-empty name.' }); continue; }
    if (record.relatedId && !contactIds.has(record.relatedId)) { issues.push({ code: 'missing-contact', kind: 'tasks', id: record.id, message: 'Task references a contact that is not present in the snapshot.' }); continue; }
    tasks.push(record);
    imports.push({ legacyKind: 'tasks', legacyId: record.id, targetId: record.id });
  }
  return { snapshotHash, contacts, tasks, imports, issues };
}
