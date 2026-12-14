import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addCvVersion, currentCvVersion, listCvVersions } from '../lib/cv-versions.ts';

test('CV versions retain history and expose the current pointer', () => {
  const suffix = Date.now().toString();
  const first = { id: `v1-${suffix}`, name: 'master.txt', file: `f1-${suffix}.bin`, mime: 'text/plain', uploaded: new Date().toISOString(), sha256: 'a', size: 1 };
  const second = { ...first, id: `v2-${suffix}`, file: `f2-${suffix}.bin`, sha256: 'b' };
  addCvVersion(first); addCvVersion(second);
  assert.equal(currentCvVersion()?.id, second.id);
  assert.ok(listCvVersions().some(item => item.id === first.id));
});
