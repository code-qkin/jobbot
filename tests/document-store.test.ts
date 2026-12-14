import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDocument, putDocument } from '../lib/document-store.ts';

test('document store writes immutable content with a digest', async () => {
  const bytes = Buffer.from('cv fixture');
  const stored = await putDocument(bytes, 1024);
  assert.equal(stored.size, bytes.length);
  assert.equal((await openDocument(stored.key)).toString(), bytes.toString());
  await assert.rejects(() => openDocument('../escape.bin'), /Invalid document key/);
});
