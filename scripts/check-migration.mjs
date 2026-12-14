import { readFile, readdir } from 'node:fs/promises';

const files = (await readdir('db/migrations')).filter(file => file.endsWith('.sql')).sort();
const sql = (await Promise.all(files.map(file => readFile(`db/migrations/${file}`, 'utf8')))).join('\n');
const required = ['owners', 'workspaces', 'contacts', 'tasks', 'candidate_profiles', 'app_records', 'app_settings'];
const missing = required.filter(table => !new RegExp(`CREATE TABLE .*\\b${table}\\b`, 'i').test(sql));
if (missing.length) { console.error(JSON.stringify({ ok: false, missing })); process.exit(1); }
console.log(JSON.stringify({ ok: true, files, tables: required, statementCount: sql.split(';').filter(Boolean).length }, null, 2));
