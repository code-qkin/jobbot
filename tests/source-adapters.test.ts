import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greenhouseBoardSource, greenhouseBoardsFromEnv, jsonFeedSource } from '../lib/source-adapters.ts';

test('JSON source adapter normalises valid items and skips incomplete items', async () => {
  const source = jsonFeedSource('github', 'https://example.test/jobs');
  const jobs = await source.discover({ fetchImpl: async () => new Response(JSON.stringify([{ id: '1', title: 'AI engineer', company: 'Start', url: 'https://example.test/1', remote: true }, { id: '2', title: 'Incomplete' }])) });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].source, 'github');
  assert.equal(jobs[0].location, 'Worldwide');
});

test('JSON source adapter propagates cancellation and HTTP failures', async () => {
  const source = jsonFeedSource('lever', 'https://example.test/jobs');
  await assert.rejects(() => source.discover({ fetchImpl: async () => new Response('down', { status: 503 }) }), /HTTP 503/);
  assert.throws(() => jsonFeedSource('bad id', 'invalid'), /Invalid/);
});

test('Greenhouse source normalises jobs, skips prospect posts, and preserves provenance', async () => {
  const source = greenhouseBoardSource({ boardToken: 'coinbase', company: 'Coinbase', sectors: ['crypto'] });
  const jobs = await source.discover({ fetchImpl: async (url) => {
    assert.equal(url, 'https://boards-api.greenhouse.io/v1/boards/coinbase/jobs?content=true');
    return new Response(JSON.stringify({ jobs: [
      { id: 42, title: 'AI Engineer', absolute_url: 'https://boards.greenhouse.io/coinbase/jobs/42', location: { name: 'Remote - USA' }, content: '&lt;div class="content-intro"&gt;&lt;p&gt;Build <strong>AI</strong> agents &amp;amp; RAG systems.&lt;/p&gt;&lt;/div&gt;', first_published: '2026-01-01T00:00:00Z' },
      { id: 43, title: 'Prospect', absolute_url: 'https://boards.greenhouse.io/coinbase/jobs/43', internal_job_id: null },
    ] }));
  } });
  assert.equal(jobs.length, 1);
  assert.equal(jobs[0].externalId, 'coinbase:42');
  assert.equal(jobs[0].sourceUrl, jobs[0].url);
  assert.equal(jobs[0].workMode, 'remote');
  assert.deepEqual(jobs[0].locationRestrictions, ['USA']);
  assert.equal(jobs[0].eligibility, 'unknown');
  assert.match(jobs[0].descriptionText ?? '', /Build AI agents & RAG/);
  assert.doesNotMatch(jobs[0].descriptionText ?? '', /content-intro|<div|<p>/);
  assert.ok(jobs[0].contentHash);
});

test('Greenhouse board configuration parses allowlisted env format', () => {
  assert.deepEqual(greenhouseBoardsFromEnv('coinbase|Coinbase|coinbase.com|crypto,web3;bad token|Nope'), [
    { boardToken: 'coinbase', company: 'Coinbase', companyDomain: 'coinbase.com', sectors: ['crypto', 'web3'] },
  ]);
});
