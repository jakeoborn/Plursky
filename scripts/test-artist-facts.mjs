#!/usr/bin/env node
// Gate: "Releases and background" on /artists/<key>/ says only what
// data/artists/facts.json holds, and facts.json holds only what it may.
//   - facts belong to a key with a career that is neither under review nor held
//     for a shared name, one MusicBrainz artist per key, matched by a named rule;
//   - only the listed fields exist: no birth date, legal name or relative;
//   - years run forward and end no later than the snapshot;
//   - the page prints each fact once, counts that year's festival lineups from
//     careers.json, and links the MusicBrainz artist the facts came from;
//   - an act with no facts has no section and no background line;
//   - "more years there than any other act" is recounted from careers.json.
// Then each check meets a mutation it has to catch.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'), DIR = join(ROOT, 'artists');
const json = f => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const careers = json('data/artists/careers.json'), facts = json('data/artists/facts.json'), held = new Set([...json('data/artist-photos/hold.json').keys, ...json('data/artists/facts-overrides.json').hold.map(h => h.key)]);
const libLast = readdirSync(join(ROOT, 'data/historical/editions')).filter(f => f.endsWith('.json')).flatMap(f => (json(`data/historical/editions/${f}`).days || []).map(d => d.date)).sort().pop();
let checks = 0, failed = 0;
const fail = m => { checks++; failed++; if (failed <= 25) console.log(`  ✗  ${m}`); };
const ok = () => { checks++; };

const FIELDS = new Set(['mb', 'by', 'from', 'since', 'first', 'albums', 'labels', 'projects', 'aliases']);
const LAST = Number(facts.asOf.slice(0, 4));
function checkFact(k, f, seen) {
  const out = [], a = careers.artists[k];
  if (!a) return [`${k}: facts for an act with no career`];
  if (a.pending || held.has(k)) out.push(`${k}: facts for an act under review or held for a shared name`);
  if (!/^[0-9a-f-]{36}$/.test(f.mb || '')) out.push(`${k}: no MusicBrainz id`);
  else if (seen.has(f.mb)) out.push(`${k}: shares its MusicBrainz artist with ${seen.get(f.mb)}`); else seen.set(f.mb, k);
  if (!['reviewed', 'festival', 'dance', 'confirmed'].includes(f.by)) out.push(`${k}: matched by "${f.by}"`);
  for (const p of Object.keys(f)) if (!FIELDS.has(p)) out.push(`${k}: field "${p}" is not one the page may show`);
  if (f.from && !['Born in', 'Formed in', 'Home base'].includes(f.from[0])) out.push(`${k}: from "${f.from[0]}"`);
  const ys = [f.since, f.first?.[2], ...(f.albums || []).map(x => x[1])].filter(y => y != null);
  if (ys.some(y => !(y >= 1850 && y <= LAST))) out.push(`${k}: a year outside 1850 to ${LAST}`);
  if ((f.albums || []).some((x, i, xs) => i && x[1] < xs[i - 1][1])) out.push(`${k}: albums out of order`);
  if (f.first && f.albums && f.albums[0][1] < f.first[2]) out.push(`${k}: an album before the first release`);
  if (f.first && f.first[2] > Math.min(...a.b.map(r => careers.festivals[r[1]].year))) out.push(`${k}: first release ${f.first[2]}, after the act was already on a lineup`);
  return out;
}

const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const text = h => decode(h.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
const played = (r, f) => (r[2] ? r[2] <= libLast : f.year < Number(libLast.slice(0, 4)));
const yearsAt = new Map();   // brand -> key -> years played
for (const [k, a] of Object.entries(careers.artists)) for (const r of a.b) {
  const f = careers.festivals[r[1]]; if (!played(r, f)) continue;
  if (!yearsAt.has(f.brand)) yearsAt.set(f.brand, new Map());
  const m = yearsAt.get(f.brand); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(f.year);
}
const top = new Map([...yearsAt].map(([b, m]) => [b, [...m].filter(([k]) => !careers.artists[k].pending).map(([, y]) => y.size).sort((x, y) => y - x)]));
function checkPage(k, html) {
  const out = [], f = facts.artists[k], a = careers.artists[k];
  const sec = (html.match(/<section aria-labelledby="music-h" class="music">[\s\S]*?<\/section>/) || [''])[0], line = (html.match(/<p class="note bg">([\s\S]*?)<\/p>/) || [])[1];
  // The record lines, whether or not the act has release facts.
  for (const m of html.matchAll(/<h4>[^<]*<span>(\d+) years[^<]*<\/span><\/h4>\s*<p class="run">([^<]*)<\/p>/g)) {
    const n = +m[1], mine = [...yearsAt].filter(([, v]) => v.get(k)?.size === n).map(([b]) => b);
    if (/more years there than any other act/.test(m[2]) && !mine.some(b => top.get(b)[0] === n && top.get(b)[1] !== n)) out.push(`${k}: "${m[2]}" is not a record`);
    if (/level with the most/.test(m[2]) && !mine.some(b => top.get(b)[0] === n)) out.push(`${k}: "${m[2]}" is not level with the most`);
    const c = m[2].match(/^On (?:both|all (\d+)|(\d+) of the (\d+)) timetables/);
    if (!c || (c[1] ? +c[1] !== n : c[2] ? +c[2] !== n || +c[3] <= n : n !== 2)) out.push(`${k}: "${m[2]}" for ${n} years`);
  }
  if (!f) { if (sec || line) out.push(`${k}: release facts with none on file`); return out; }
  if (!sec) return [...out, `${k}: facts on file and no section`];
  const card = c => { const m = sec.match(new RegExp(`data-music="${c}"><dt>[^<]*</dt><dd>([\\s\\S]*?)</dd>(?:<dd class="sub">([^<]*)</dd>)?`)); return m ? [text(m[1]), text(m[2] || '')] : null; };
  const want = { from: f.from && [f.from[1].replace(/\bthe /, ''), f.since ? `together since ${f.since}` : ''], first: f.first && [f.first[0].replace(/\s+/g, ' ').trim(), `${f.first[1]}, ${f.first[2]}`] };
  for (const [c, w] of Object.entries(want)) if (JSON.stringify(card(c)) !== JSON.stringify(w || null)) out.push(`${k}: the ${c} card reads ${JSON.stringify(card(c))}, the facts say ${JSON.stringify(w)}`);
  for (const c of ['labels', 'projects', 'aliases']) if (!!card(c) !== !!f[c]) out.push(`${k}: ${c} card shown ${!!card(c)}`);
  const li = [...sec.matchAll(/<li><span class="yr">(\d{4})<\/span><span><cite>([\s\S]*?)<\/cite>(?: <span class="fy">on (\d+) festival lineups? that year<\/span>)?<\/span><\/li>/g)];
  if (li.length !== (f.albums || []).length) out.push(`${k}: ${li.length} album rows for ${(f.albums || []).length} albums`);
  for (const [, y, , n] of li) {
    const w = new Set(a.b.filter(r => careers.festivals[r[1]].year === +y && played(r, careers.festivals[r[1]])).map(r => r[1])).size;
    if (Number(n || 0) !== w) { out.push(`${k}: ${n || 0} lineups in ${y}, the records hold ${w}`); break; }
  }
  if (!sec.includes(`href="https://musicbrainz.org/artist/${f.mb}"`)) out.push(`${k}: no link to its MusicBrainz source`);
  if (f.first && !(line || '').includes(`back to ${f.first[2]}.`)) out.push(`${k}: the background line misses the first release year`);
  if (/\b(headlin\w*|biggest|debut\w*|first ever|best|legend\w*|famous)\b/i.test(text(sec.replace(/<cite>[\s\S]*?<\/cite>/g, ' ').replace(/<a [\s\S]*?<\/a>/g, ' ')).replace(a.n, ''))) out.push(`${k}: hype in our own words`);
  return out;
}

const seen = new Map();
for (const [k, f] of Object.entries(facts.artists)) { const p = checkFact(k, f, seen); if (p.length) p.slice(0, 2).forEach(fail); else ok(); }
if (seen.size < 2000) fail(`HARNESS DEAD: facts for ${seen.size} acts`);
const read = k => readFileSync(join(DIR, k, 'index.html'), 'utf8');
const dirs = readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory() && careers.artists[d.name] && existsSync(join(DIR, d.name, 'index.html'))).map(d => d.name);
let withFacts = 0;
for (const k of dirs) { if (facts.artists[k]) withFacts++; const p = checkPage(k, read(k)); if (p.length) p.slice(0, 2).forEach(fail); else ok(); }

const pick = re => dirs.find(k => facts.artists[k] && re.test(read(k))), albumK = pick(/class="fy">on \d/), recK = pick(/more years there than any other act/), notRecK = dirs.find(k => /class="run">On \d+ of the \d+ [^<]*\d\.</.test(read(k)));
const pageMut = [
  ['a wrong first release year', albumK, h => h.replace(/(data-music="first">[\s\S]*?<dd class="sub">[^<]*?)\d{4}/, '$11901')],
  ['an inflated lineup count', albumK, h => h.replace(/class="fy">on (\d+)/, (x, n) => `class="fy">on ${+n + 1}`)],
  ['a dropped album', albumK, h => h.replace(/<li><span class="yr">\d{4}<\/span><span><cite>[\s\S]*?<\/li>/, '')],
  ['another act\'s MusicBrainz link', albumK, h => h.replace(/musicbrainz\.org\/artist\/[0-9a-f-]{36}/, 'musicbrainz.org/artist/00000000-0000-0000-0000-000000000000')],
  ['the section dropped', albumK, h => h.replace(/<section aria-labelledby="music-h"[\s\S]*?<\/section>/, '')],
  ['a record nobody holds', notRecK, h => h.replace(/(class="run">On \d+ of the \d+ [^<]*?\d)\.</, '$1, more years there than any other act.<')],
  ['an inflated run', recK, h => h.replace(/class="run">On (all )?(\d+)/, (x, p, n) => `class="run">On ${p || ''}${+n + 1}`)],
];
const sample = Object.keys(facts.artists).find(k => facts.artists[k].albums?.length > 1), g = facts.artists[sample];
const factMut = [
  ['a birth date', { ...g, born: '1990-01-01' }], ['a first release after the first lineup', { ...g, albums: null, first: ['x', 'single', LAST] }], ['no match rule', { ...g, by: 'name' }], ['an album before the first release', { ...g, first: ['x', 'single', g.albums[0][1] + 1] }],
];
let caught = 0;
for (const [label, k, mut] of pageMut) {
  if (!k) { fail(`mutation "${label}": no fixture page`); continue; }
  const base = read(k), m = mut(base);
  if (m === base) fail(`mutation "${label}" did not land on ${k}`); else if (checkPage(k, m).length > checkPage(k, base).length) { caught++; ok(); } else fail(`mutation "${label}" on ${k}: NOT caught`);
}
for (const [label, f] of factMut) if (checkFact(sample, f, new Map()).length) { caught++; ok(); } else fail(`mutation "${label}": NOT caught`);
if (failed) { console.log(`  ✗ artist facts: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ artist facts: ${checks} checks, ${Object.keys(facts.artists).length} acts with facts, ${withFacts} of ${dirs.length} pages show them; ${caught}/${pageMut.length + factMut.length} mutations caught`);
