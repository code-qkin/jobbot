import { randomUUID } from 'node:crypto';
import { setting, setSetting } from './store.ts';
import type { Project } from './project-source';
export type ProjectState = 'new' | 'watching' | 'dismissed' | 'contacted';
export type QueuedProject = Project & { id: string; state: ProjectState; firstSeenAt: string; lastSeenAt: string };
const read = () => setting<QueuedProject[]>('projects') ?? [];
export function upsertProjects(projects: Project[]): QueuedProject[] { const existing = read(); const byKey = new Map(existing.map(item => [item.externalId, item])); const now = new Date().toISOString(); for (const project of projects) { const old = byKey.get(project.externalId); byKey.set(project.externalId, old ? { ...old, ...project, lastSeenAt: now } : { ...project, id: randomUUID(), state: 'new', firstSeenAt: now, lastSeenAt: now }); } const next = [...byKey.values()]; setSetting('projects', next.slice(0, 1000)); return next; }
export function listProjects(state?: ProjectState): QueuedProject[] { return read().filter(item => !state || item.state === state); }
export function setProjectState(id: string, state: ProjectState): QueuedProject | null { const items = read(); const item = items.find(project => project.id === id); if (!item) return null; item.state = state; setSetting('projects', items); return item; }
