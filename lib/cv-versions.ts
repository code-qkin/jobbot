import { setting, setSetting } from './store.ts';

export type CvVersion = { id: string; name: string; file: string; mime: string; uploaded: string; sha256: string; size: number };
export function addCvVersion(version: CvVersion): void {
  const history = setting<CvVersion[]>('cv_versions') ?? [];
  setSetting('cv_versions', [version, ...history.filter(item => item.id !== version.id)].slice(0, 50));
  setSetting('current_cv_version', version.id);
}
export function listCvVersions(): CvVersion[] { return setting<CvVersion[]>('cv_versions') ?? []; }
export function currentCvVersion(): CvVersion | null {
  const id = setting<string>('current_cv_version');
  return listCvVersions().find(item => item.id === id) ?? listCvVersions()[0] ?? null;
}
