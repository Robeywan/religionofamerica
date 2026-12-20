import fs from 'node:fs';
import {MILESTONE_ID} from '../yearly-index.js';

const file = new URL('../assets/events.json', import.meta.url);
const events = JSON.parse(fs.readFileSync(file, 'utf8'));
const used = new Set();

for (const event of events.flatMap(event => [event, ...(event.duplicateEntries ?? [])])) {
  if (event.id === undefined) continue;
  if (typeof event.id !== 'string' || !MILESTONE_ID.test(event.id) || used.has(event.id)) {
    throw new Error(`Invalid or duplicate milestone ID: ${event.id}`);
  }
  used.add(event.id);
}

let assigned = 0;
for (const event of events) {
  if (event.id !== undefined) continue;
  const stem = event.title.normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, 76)
    .replace(/-+$/, '') || 'milestone';
  let id = stem;
  for (let suffix = 2; used.has(id); suffix++) id = `${stem}-${suffix}`;
  event.id = id;
  used.add(id);
  assigned++;
}

if (assigned) fs.writeFileSync(file, JSON.stringify(events, null, 2) + '\n');
console.log(`Assigned ${assigned} permanent milestone IDs.`);
