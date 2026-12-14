import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const password = readFileSync('LOCAL_LOGIN.txt', 'utf8').match(/password: (.+)/)[1].trim();
const result = spawnSync('node', ['node_modules/agent-browser/bin/agent-browser.js', '--session', 'jobbot-check', 'fill', process.argv[2] || '@e8', password], { encoding: 'utf8' });
if (result.status !== 0) throw Error('Could not fill login field');
console.log('Login password entered without logging credentials.');

