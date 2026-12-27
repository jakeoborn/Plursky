#!/usr/bin/env node
// Writes birthday/data.json, what /birthday/ ("Who played on your birthday?")
// reads: for every day of the year, each past festival day with published set
// times and up to three acts who had the last set on a stage that night.
//
//   node scripts/gen-birthday.mjs          write it
//   node scripts/gen-birthday.mjs --check  exit 1 when it is stale
//
// build-artist-registry.mjs runs this after it writes careers.json.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artistPageKeys } from './lib/artist-pages.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => JSON.parse(readFileSync(path.join(root, p), 'utf8'));
const OUT = path.join(root, 'birthday', 'data.json');
export const PER_FESTIVAL = 3;

// Finished editions only: every one is in the past library with its last day.
const careers = read('data/artists/careers.json'), index = read('data/historical/index.json');
const past = new Set(index.editions.filter(e => e.completeness !== 'lineup_only').map(e => e.id));
const pages = new Set(artistPageKeys(careers));
const festivals = a => new Set(a.b.map(r => careers.festivals[r[1]].id)).size;

// One entry per last set: everyone billed on it, at one stage and start.
const sets = new Map();
for (const [key, a] of Object.entries(careers.artists)) for (const r of a.b) {
  const f = careers.festivals[r[1]];
  if (!past.has(f.id) || !r[2] || !r[3] || !r[4] || r[8] !== true || !['performer', 'b2b', 'cobilled'].includes(r[7])) continue;
  const id = [r[2], f.id, r[3], r[4]].join('|');
  if (!sets.has(id)) sets.set(id, { date: r[2], f, stage: r[3], start: r[4], acts: [], b2b: false });
  const s = sets.get(id); if (!s.acts.includes(key)) s.acts.push(key);
  if (r[7] === 'b2b') s.b2b = true;
}
const nights = new Map();
for (const s of sets.values()) {
  s.acts.sort((x, y) => festivals(careers.artists[y]) - festivals(careers.artists[x]) || (x < y ? -1 : 1));
  s.known = festivals(careers.artists[s.acts[0]]);
  const id = `${s.date}|${s.f.id}`;
  nights.set(id, [...(nights.get(id) || []), s]);
}
const data = { fests: {}, acts: {}, days: {} };
for (const id of [...nights.keys()].sort().reverse()) {
  const [date, fest] = id.split('|'), day = date.slice(5);
  const top = nights.get(id).sort((x, y) => y.known - x.known || (x.stage < y.stage ? -1 : 1) || (x.start < y.start ? 1 : -1));
  data.fests[fest] = [top[0].f.name, existsSync(path.join(root, 'past', fest, 'index.html')) ? 1 : 0];
  for (const s of top.slice(0, PER_FESTIVAL)) for (const k of s.acts) data.acts[k] = pages.has(k) ? [careers.artists[k].n, 1] : [careers.artists[k].n];
  (data.days[day] ||= []).push([+date.slice(0, 4), fest, top.slice(0, PER_FESTIVAL).map(s => [s.acts, s.stage, s.start, s.known, ...(s.b2b ? [1] : [])])]);
}
const sorted = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1));
// One day a line, so a change to one festival reads as a few lines.
const lines = o => `{\n${Object.entries(sorted(o)).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(',\n')}\n}`;
const text = `{"fests":${lines(data.fests)},\n"acts":${lines(data.acts)},\n"days":${lines(data.days)}}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) { console.error('✗ birthday/data.json stale. Run: node scripts/gen-birthday.mjs'); process.exit(1); }
  console.log('✓ birthday/data.json current');
} else {
  writeFileSync(OUT, text);
  console.log(`[birthday] ${Object.keys(data.days).length} days of the year, ${nights.size} festival nights, ${Object.keys(data.acts).length} acts, ${Math.round(text.length / 1024)} KB`);
}
