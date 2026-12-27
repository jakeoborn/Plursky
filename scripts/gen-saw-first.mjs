#!/usr/bin/env node
// Writes first/data.json, what /first/ ("Saw them first") reads: for every past
// festival with set times, the acts it had early. Rules: scripts/lib/saw-first.mjs.
//
//   node scripts/gen-saw-first.mjs          write it
//   node scripts/gen-saw-first.mjs --check  exit 1 when it is stale
//
// build-artist-registry.mjs runs this after it writes careers.json, so adding
// set times needs no extra step.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pageData } from './lib/saw-first.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
const OUT = path.join(root, 'first', 'data.json');

// Up to the last day the library holds, never today: the same rule as the
// artist pages, so --check answers the same on any day.
let last = '';
for (const f of readdirSync(path.join(root, 'data/historical/editions')).filter(f => f.endsWith('.json'))) for (const d of read(`data/historical/editions/${f}`).days || []) if (d.date > last) last = d.date;
const asOf = new Date(Date.parse(`${last}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

const data = pageData(read('data/artists/careers.json'), read('data/artists/facts.json'), read('data/historical/index.json'), asOf);
const text = JSON.stringify(data) + '\n';
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) { console.error('✗ first/data.json is stale. Run: node scripts/gen-saw-first.mjs'); process.exit(1); }
  console.log('✓ first/data.json current');
} else {
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  const eds = data.series.flatMap(s => s.eds);
  console.log(`[first] ${eds.reduce((n, e) => n + e[2].length, 0)} finds in ${eds.filter(e => e[2].length).length} of ${eds.length} editions, ${Object.keys(data.acts).length} acts, ${Math.round(text.length / 1024)} KB`);
}
