import { readRuntimeSetting, writeRuntimeSetting } from './runtime-settings.ts';
import type { CvVersion } from './cv-versions.ts';

export async function addRuntimeCvVersion(version: CvVersion): Promise<void> {
  const history = await readRuntimeSetting<CvVersion[]>('cv_versions') ?? [];
  await writeRuntimeSetting('cv_versions', [version, ...history.filter(item => item.id !== version.id)].slice(0, 50));
  await writeRuntimeSetting('current_cv_version', version.id);
}

export async function listRuntimeCvVersions(): Promise<CvVersion[]> {
  return await readRuntimeSetting<CvVersion[]>('cv_versions') ?? [];
}

export async function currentRuntimeCvVersion(): Promise<CvVersion | null> {
  const [id, history] = await Promise.all([
    readRuntimeSetting<string>('current_cv_version'),
    listRuntimeCvVersions(),
  ]);
  return history.find(item => item.id === id) ?? history[0] ?? null;
}
