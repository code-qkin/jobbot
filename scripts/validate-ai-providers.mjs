import {
  commitAiWork,
  failAiWork,
  groqProvider,
  reserveAiWork,
  voyageProvider,
} from '../lib/ai-runtime.ts';

async function validateGroq() {
  const model = process.env.GROQ_MODEL;
  if (!model) throw new Error('GROQ_MODEL is missing');

  const work = reserveAiWork({
    provider: 'groq',
    kind: 'generation',
    model,
    operation: 'provider_validation_v2',
    payload: { expected: 'ok' },
  });

  if (work.cached) return { provider: 'groq', model, status: 'cached' };
  if (!work.reservation) return { provider: 'groq', model, status: 'in-flight' };

  try {
    const value = await groqProvider().generateJSON(
      'Return only a JSON object with one property named status whose value is "ok".',
    );
    commitAiWork(work.reservation.id, value, { inputUnits: 17, outputUnits: 4 });
    return { provider: 'groq', model, status: 'ok' };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Groq error';
    failAiWork(work.reservation.id, message);
    return { provider: 'groq', model, status: 'failed', error: message };
  }
}

async function validateVoyage() {
  const model = process.env.VOYAGE_EMBED_MODEL;
  if (!model) throw new Error('VOYAGE_EMBED_MODEL is missing');

  const work = reserveAiWork({
    provider: 'voyage',
    kind: 'embedding',
    model,
    operation: 'provider_validation_embedding_v1',
    payload: { text: 'job match' },
  });

  if (work.cached) return { provider: 'voyage', model, status: 'cached' };
  if (!work.reservation) return { provider: 'voyage', model, status: 'in-flight' };

  try {
    const [embedding] = await voyageProvider().embed(['job match']);
    commitAiWork(work.reservation.id, { dimensions: embedding.length }, {
      inputUnits: 2,
      outputUnits: 0,
    });
    return { provider: 'voyage', model, status: 'ok', dimensions: embedding.length };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown Voyage error';
    failAiWork(work.reservation.id, message);
    return { provider: 'voyage', model, status: 'failed', error: message };
  }
}

const results = [];
for (const validate of [validateGroq, validateVoyage]) {
  results.push(await validate());
}

console.log(JSON.stringify(results, null, 2));
if (results.some((result) => result.status === 'failed')) process.exitCode = 1;
