import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export type StoredDocument = { key: string; sha256: string; size: number };
const root = () => join(process.cwd(), 'data', 'cvs');

export async function putDocument(bytes: Uint8Array, maximumBytes: number): Promise<StoredDocument> {
  if (!Number.isSafeInteger(maximumBytes) || maximumBytes < 1 || bytes.byteLength < 1 || bytes.byteLength > maximumBytes) throw new Error('Document exceeds the configured size limit');
  await mkdir(root(), { recursive: true });
  const key = `${randomUUID()}.bin`;
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  await writeFile(join(root(), key), bytes, { flag: 'wx' });
  return { key, sha256, size: bytes.byteLength };
}

export async function openDocument(key: string): Promise<Buffer> {
  if (!/^[a-f0-9-]+\.bin$/i.test(key)) throw new Error('Invalid document key');
  return readFile(join(root(), key));
}
