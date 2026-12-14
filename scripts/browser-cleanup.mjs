import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const expression = `(async () => { const tasks = await (await fetch('/api/records/tasks')).json(); const target = tasks.find(t => t.name === 'Browser verification task' && t.details === 'Temporary record for persistence verification'); if (target) { const response = await fetch('/api/records/tasks?id=' + target.id, { method: 'DELETE' }); if (!response.ok) throw Error('Cleanup failed'); } return 'Temporary browser task removed'; })()`;
const result = spawnSync('node', ['node_modules/agent-browser/bin/agent-browser.js', '--session', 'jobbot-check', 'eval', expression], { encoding: 'utf8' });
console.log(result.stdout); if (result.status !== 0) { console.error(result.stderr); process.exit(1); }
