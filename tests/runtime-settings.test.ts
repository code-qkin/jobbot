import test from 'node:test';
import assert from 'node:assert/strict';
import { readRuntimeSetting, writeRuntimeSetting } from '../lib/runtime-settings.ts';

test('runtime settings use SQLite by default', async () => {
  const previous = process.env.STORAGE_MODE;
  try {
    delete process.env.STORAGE_MODE;
    await writeRuntimeSetting('runtime-settings-test', { enabled: true });
    assert.deepEqual(await readRuntimeSetting('runtime-settings-test'), { enabled: true });
  } finally {
    if (previous === undefined) delete process.env.STORAGE_MODE; else process.env.STORAGE_MODE = previous;
  }
});
