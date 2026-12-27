#!/usr/bin/env node
// Writes data/historical/climbs.json (the acts each past year had before they
// blew up, for the past pages and the app) and first/data.json, what /first/ ("Saw them first") reads: for every past
// festival with set times, the acts it had early. Rules: scripts/lib/saw-first.mjs.
//
//   node scripts/gen-saw-first.mjs          write it
//   node scripts/gen-saw-first.mjs --check  exit 1 when it is stale
//
// build-artist-registry.mjs runs this after it writes careers.json, so adding
// set times needs no extra step. It also writes data/artists/climbing.json, the
// "Climbing now" acts for the app: each act's two sets, and its lineup id at
// every festival still ahead (a B2B or another spelling included).
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { climbData, pageData } from './lib/saw-first.mjs';
import { performersByAct } from './lib/artist-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
const OUT = path.join(root, 'first', 'data.json'), CLIMBS = path.join(root, 'data/historical/climbs.json'), NOW = path.join(root, 'data/artists/climbing.json');

// Up to the last day the library holds, never today: the same rule as the
// artist pages, so --check answers the same on any day.
let last = '';
for (const f of readdirSync(path.join(root, 'data/historical/editions')).filter(f => f.endsWith('.json'))) for (const d of read(`data/historical/editions/${f}`).days || []) if (d.date > last) last = d.date;
const asOf = new Date(Date.parse(`${last}T12:00:00Z`) + 864e5).toISOString().slice(0, 10);

const careers = read('data/artists/careers.json'), facts = read('data/artists/facts.json'), index = read('data/historical/index.json');
const data = pageData(careers, facts, index, asOf), climbs = climbData(careers, facts, index, asOf);
// A festival still ahead links to its page where it has one.
for (const p of data.next) for (const f of p[7]) if (existsSync(path.join(root, 'f', f[0], 'index.html'))) f.push(1);
const now = { acts: {}, at: {} };
for (const [key, n, , , , then, latest] of data.next) now.acts[key] = { n, then, latest };
for (const id of [...new Set(data.next.flatMap(p => p[7].map(f => f[0])))].sort()) {
  const mine = {};
  for (const [act, keys] of performersByAct(careers, id, Object.keys(now.acts))) mine[act] = [...keys];
  now.at[id] = mine;
}
// One edition a line, so a change to one festival reads as one line.
const files = [[OUT, JSON.stringify(data) + '\n'], [CLIMBS, `{\n${Object.entries(climbs).map(([id, l]) => `${JSON.stringify(id)}:${JSON.stringify(l)}`).join(',\n')}\n}\n`], [NOW, JSON.stringify(now) + '\n']];
if (process.argv.includes('--check')) {
  const stale = files.filter(([p, text]) => !existsSync(p) || readFileSync(p, 'utf8') !== text).map(([p]) => path.relative(root, p));
  if (stale.length) { console.error(`✗ ${stale.join(' and ')} stale. Run: node scripts/gen-saw-first.mjs`); process.exit(1); }
  console.log('✓ first/data.json, data/historical/climbs.json and data/artists/climbing.json current');
} else {
  for (const [p, text] of files) { mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, text); }
  const eds = data.series.flatMap(s => s.eds);
  console.log(`[first] ${eds.reduce((n, e) => n + e[2].length, 0)} finds in ${eds.filter(e => e[2].length).length} of ${eds.length} editions, ${Object.keys(data.acts).length} acts, ${Math.round(files[0][1].length / 1024)} KB; ${Object.values(climbs).flat().length} climbs in ${Object.keys(climbs).length} editions, ${Math.round(files[1][1].length / 1024)} KB`);
}
