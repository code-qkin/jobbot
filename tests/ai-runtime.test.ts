import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commitAiWork, groqProvider, reserveAiWork, voyageProvider } from '../lib/ai-runtime.ts';

test('AI reservations persist a single cached result and block duplicate work', () => {
  const operation = `test-${Date.now()}`;
  const first = reserveAiWork({ provider: 'groq', kind: 'generation', model: 'test', operation, payload: { value: 1 } });
  assert.ok(first.reservation);
  const duplicate = reserveAiWork({ provider: 'groq', kind: 'generation', model: 'test', operation, payload: { value: 1 } });
  assert.equal(duplicate.inFlight, true);
  commitAiWork(first.reservation!.id, { ok: true }, { inputUnits: 2, outputUnits: 1 });
  const cached = reserveAiWork({ provider: 'groq', kind: 'generation', model: 'test', operation, payload: { value: 1 } });
  assert.deepEqual(cached.cached, { ok: true });
});

test('provider adapters validate configuration and response shapes', async () => {
  const oldGroq = process.env.GROQ_API_KEY; const oldModel = process.env.GROQ_MODEL;
  delete process.env.GROQ_API_KEY; delete process.env.GROQ_MODEL;
  await assert.rejects(() => groqProvider().generateJSON('x'), /not configured/);
  if (oldGroq) process.env.GROQ_API_KEY = oldGroq; if (oldModel) process.env.GROQ_MODEL = oldModel;
  const voyage = voyageProvider(async () => new Response(JSON.stringify({ data: [{ embedding: [1, 0] }] })));
  const oldKey = process.env.VOYAGE_API_KEY; const oldEmbed = process.env.VOYAGE_EMBED_MODEL;
  process.env.VOYAGE_API_KEY = 'test'; process.env.VOYAGE_EMBED_MODEL = 'test';
  assert.deepEqual(await voyage.embed(['x']), [[1, 0]]);
  if (oldKey) process.env.VOYAGE_API_KEY = oldKey; else delete process.env.VOYAGE_API_KEY;
  if (oldEmbed) process.env.VOYAGE_EMBED_MODEL = oldEmbed; else delete process.env.VOYAGE_EMBED_MODEL;
});
