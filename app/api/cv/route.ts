import { authenticated, sameOrigin } from '../../../lib/auth';
import { openDocument, putDocument } from '../../../lib/document-store';
import { currentRuntimeCvVersion, addRuntimeCvVersion, listRuntimeCvVersions } from '../../../lib/runtime-cv';
import { readRuntimeSetting, writeRuntimeSetting } from '../../../lib/runtime-settings';
import { extractTextFacts } from '../../../lib/candidate-facts';
type CV = { name: string; file: string; mime: string; uploaded: string; sha256: string; size: number };
export async function POST(request: Request) {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  if (!sameOrigin(request)) return Response.json({ error: 'Invalid request origin' }, { status: 403 });
  if (Number(request.headers.get('content-length')) > 11 * 1024 * 1024) return Response.json({ error: 'Maximum file size is 10 MB' }, { status: 413 });
  const form = await request.formData().catch(() => null); const file = form?.get('cv');
  if (!(file instanceof File) || file.size === 0 || file.size > 10 * 1024 * 1024) return Response.json({ error: 'Choose a non-empty CV up to 10 MB' }, { status: 400 });
  const ext = file.name.split('.').pop()?.toLowerCase(); const buffer = Buffer.from(await file.arrayBuffer());
  if (!['pdf', 'docx', 'txt'].includes(ext || '') || (ext === 'pdf' && buffer.subarray(0, 5).toString() !== '%PDF-') || (ext === 'docx' && buffer.subarray(0, 2).toString() !== 'PK') || (ext === 'txt' && buffer.includes(0))) return Response.json({ error: 'Upload a PDF, DOCX or text CV.' }, { status: 400 });
  const stored = await putDocument(buffer, 10 * 1024 * 1024);
  const cv = { name: file.name.replace(/[\r\n]/g, '').slice(0, 200), file: stored.key, mime: ext === 'pdf' ? 'application/pdf' : ext === 'docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'text/plain', uploaded: new Date().toISOString(), sha256: stored.sha256, size: stored.size };
  await addRuntimeCvVersion({ ...cv, id: stored.key });
  if (ext === 'txt') extractTextFacts(buffer.toString('utf8'), `cv:${stored.key}`);
  await writeRuntimeSetting('cv', cv);
  return Response.json({ name: cv.name, uploaded: cv.uploaded });
}
export async function GET() {
  if (!await authenticated()) return Response.json({ error: 'Sign in required' }, { status: 401 });
  const cv = await currentRuntimeCvVersion() ?? await readRuntimeSetting<CV>('cv'); if (!cv) return Response.json({ error: 'No CV uploaded' }, { status: 404 });
  const buffer = await openDocument(cv.file);
  return new Response(new Uint8Array(buffer), { headers: { 'Content-Type': cv.mime, 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(cv.name)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export async function HEAD() {
  if (!await authenticated()) return new Response(null, { status: 401 });
  return Response.json({ current: (await currentRuntimeCvVersion())?.id ?? null, versions: (await listRuntimeCvVersions()).length });
}
