import { test } from 'node:test';
import assert from 'node:assert/strict';
import { discoverGitHubProject, githubWatchlistFromEnv } from '../lib/project-source.ts';

test('GitHub watchlist parsing and project evidence are deterministic', async () => {
  assert.deepEqual(githubWatchlistFromEnv('owner/repo|AI,web3;bad value'), [{ repository: 'owner/repo', sectors: ['AI', 'web3'] }]);
  const project = await discoverGitHubProject({ repository: 'owner/repo', sectors: ['AI'] }, { fetchImpl: async url => { assert.equal(url, 'https://api.github.com/repos/owner/repo'); return new Response(JSON.stringify({ name: 'repo', html_url: 'https://github.com/owner/repo', description: 'AI agents', topics: ['ai'], language: 'TypeScript', stargazers_count: 12, forks_count: 2, open_issues_count: 3, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), pushed_at: new Date().toISOString(), archived: false })); } });
  assert.equal(project.externalId, 'owner/repo');
  assert.equal(project.confidence, 'high');
  assert.ok(project.activityEvidence.length >= 2);
  assert.ok(project.contentHash);
});
