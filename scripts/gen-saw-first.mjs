#!/usr/bin/env node
// Writes data/historical/climbs.json (the acts each past year had before they
// blew up, for the past pages and the app) and first/data.json, what /first/ ("Saw them first") reads: for every past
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
import { climbData, pageData } from './lib/saw-first.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
const OUT = path.join(root, 'first', 'data.json'), CLIMBS = path.join(root, 'data/historical/climbs.json');

// Up to the last day the library holds, never today: the same rule as the
// artist pages, so --check answers the same on any day.
let last = '';
for (const f of readdirSync(path.join(root, 'data/historical/editions')).filter(f => f.endsWith('.json'))) for (const d of read(`data/historical/editions/${f}`).days || []) if (d.date > last) last = d.date;
const asOf = new Date(Date.parse(`${last}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

const careers = read('data/artists/careers.json'), facts = read('data/artists/facts.json'), index = read('data/historical/index.json');
const data = pageData(careers, facts, index, asOf), climbs = climbData(careers, facts, index, asOf);
// A festival still ahead links to its page where it has one.
for (const p of data.next) for (const f of p[7]) if (existsSync(path.join(root, 'f', f[0], 'index.html'))) f.push(1);
// One edition a line, so a change to one festival reads as one line.
const files = [[OUT, JSON.stringify(data) + '\n'], [CLIMBS, `{\n${Object.entries(climbs).map(([id, l]) => `${JSON.stringify(id)}:${JSON.stringify(l)}`).join(',\n')}\n}\n`]];
if (process.argv.includes('--check')) {
  const stale = files.filter(([p, text]) => !existsSync(p) || readFileSync(p, 'utf8') !== text).map(([p]) => path.relative(root, p));
  if (stale.length) { console.error(`✗ ${stale.join(' and ')} stale. Run: node scripts/gen-saw-first.mjs`); process.exit(1); }
  console.log('✓ first/data.json and data/historical/climbs.json current');
} else {
  for (const [p, text] of files) { mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); }
  const eds = data.series.flatMap(s => s.eds);
  console.log(`[first] ${eds.reduce((n, e) => n + e[2].length, 0)} finds in ${eds.filter(e => e[2].length).length} of ${eds.length} editions, ${Object.keys(data.acts).length} acts, ${Math.round(files[0][1].length / 1024)} KB; ${Object.values(climbs).flat().length} climbs in ${Object.keys(climbs).length} editions, ${Math.round(files[1][1].length / 1024)} KB`);
}
