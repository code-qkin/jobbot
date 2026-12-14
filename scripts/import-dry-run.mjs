import { readFile } from 'node:fs/promises';
import { createImportPlan } from '../lib/import-plan.ts';

const input = process.argv[2];
if (!input) { console.error('Usage: node scripts/import-dry-run.mjs <snapshot.json>'); process.exit(2); }
const snapshot = JSON.parse(await readFile(input, 'utf8'));
const plan = createImportPlan(snapshot);
console.log(JSON.stringify({ snapshotHash: plan.snapshotHash, contacts: plan.contacts.length, tasks: plan.tasks.length, imports: plan.imports.length, issues: plan.issues }, null, 2));
process.exit(plan.issues.length ? 1 : 0);
