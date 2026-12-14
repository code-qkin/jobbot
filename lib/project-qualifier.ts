import type { Project } from './project-source';

export const EARLY_PROJECT_WINDOW_DAYS = Number(process.env.EARLY_PROJECT_WINDOW_DAYS ?? 90);

export function isEarlyProject(project: Project, now = Date.now()): boolean {
  return (project.launchEvidence ?? []).some(item => {
    const event = Date.parse(item.eventAt ?? item.observedAt);
    return Number.isFinite(event) && now - event >= 0 && now - event <= EARLY_PROJECT_WINDOW_DAYS * 24 * 60 * 60 * 1000;
  });
}

export function filterEarlyProjects<T extends Project>(projects: T[], now = Date.now()): T[] {
  return projects.filter(project => isEarlyProject(project, now));
}
