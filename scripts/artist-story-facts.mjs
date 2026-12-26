#!/usr/bin/env node
// Checked facts for an artist story clip, from the same functions the artist
// page uses, so a clip and the page never disagree.
//   node scripts/artist-story-facts.mjs tiesto            both stories for one act
//   node scripts/artist-story-facts.mjs --festival edc-lv longest runs at one festival
// Say "on the timetable" or "scheduled", never "played": the records hold what
// festivals published, and a published set can be cancelled on the night.
import { readFileSync, readdirSync } from 'node:fs';
import { lookback, brandContext, runText, yearRange, clock } from './lib/career-lookback.mjs';

const json = f => JSON.parse(readFileSync(f, 'utf8'));
const careers = json('data/artists/careers.json'), facts = json('data/artists/facts.json').artists;
let last = '';
for (const f of readdirSync('data/historical/editions')) if (f.endsWith('.json')) for (const d of json(`data/historical/editions/${f}`).days || []) if (d.date > last) last = d.date;
const asOf = new Date(Date.parse(`${last}T12:00:00Z`) + 864e5).toISOString().slice(0, 10), ctx = brandContext(careers, asOf);
const of = k => lookback(careers.artists[k].b, careers.festivals, asOf, ctx);

const [a, b] = process.argv.slice(2);
if (a === '--festival') {
  const runs = Object.keys(careers.artists).filter(k => !careers.artists[k].pending)
    .map(k => [k, new Set(careers.artists[k].b.map(r => careers.festivals[r[1]]).filter(f => f.brand === b).map(f => f.year)).size]).filter(x => x[1] >= 3).sort((x, y) => y[1] - x[1]).slice(0, 15);
  if (!runs.length) { console.error(`no act has three years at "${b}"`); process.exit(1); }
  for (const [k] of runs) { const F = of(k).festivals.find(f => f.brand === b); if (F) console.log(`${careers.artists[k].n} (${k}): ${runText(F.run)}`); }
} else {
  if (!careers.artists[a]) { console.error(`no artist "${a}"`); process.exit(1); }
  const L = of(a), f = facts[a] || {};
  const inYear = y => new Set(L.played.filter(x => x.year === y).map(x => x.fest.id)).size;
  console.log(JSON.stringify({
    name: careers.artists[a].n,
    overall: { ...Object.fromEntries(L.facts.map(x => [x.label, `${x.value} (${x.sub})`])), ...(f.from && { [f.from[0]]: f.from[1] }), ...(f.first && { 'First release': f.first.join(', ') }), ...(f.labels && { 'Founded labels': f.labels.join(', ') }),
      ...(f.albums && { Albums: f.albums.map(([t, y]) => `${y} ${t}${inYear(y) ? ` (${inYear(y)} festival lineup${inYear(y) === 1 ? '' : 's'} that year)` : ''}`) }) },
    festivals: L.festivals.slice(0, 5).map(F => ({ festival: F.name, run: runText(F.run), years: yearRange(F.years),
      sets: F.steps.flatMap(s => s.sets.map(x => `${s.year}: ${[x.stage, x.start && clock(x.start), x.closing && 'closed the stage'].filter(Boolean).join(', ')}`)) })),
    source: f.mb ? `https://musicbrainz.org/artist/${f.mb}` : null,
  }, null, 2));
}
