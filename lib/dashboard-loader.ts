import { getRecordRepository } from './repository.ts';
import { readRuntimeSetting } from './runtime-settings.ts';
import type { Profile } from './store.ts';

export async function loadDashboardInitial() {
  const repository = getRecordRepository();
  const [teams, clients, tasks, profile, cv] = await Promise.all([
    repository.list('teams'), repository.list('clients'), repository.list('tasks'),
    readRuntimeSetting<Profile>('profile'), readRuntimeSetting<{ name: string; uploaded: string }>('cv'),
  ]);
  return { teams, clients, tasks, profile: profile!, cv, opportunities: [], applications: [], projects: [] };
}
