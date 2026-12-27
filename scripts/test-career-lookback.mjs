#!/usr/bin/env node
// Gate: the career look-back on /artists/<key>/ (scripts/lib/career-lookback.mjs)
// says only what the billing rows prove. Recomputed here from careers.json,
// not from the generator's output helpers:
//   - a set after midnight counts with the night before (1:00 AM > 11:00 PM);
//   - "Latest start" is the latest timed set played, by that rule;
//   - "Closed the stage" counts the rows the registry flags as closing;
//   - a year-to-year move's minutes equal the two latest sets' difference,
//     and "new stage" appears only when the two years share no stage;
//   - the look-back never says headliner, headlined, biggest, debut, first
//     ever or best;
//   - the career map marks each festival-year with the strongest slot the
//     rows prove and never claims a main stage;
//   - every page with two or more played billings has the section, and the
//     chart appears exactly when two or more years have timed sets.
// Then each check meets a mutation it has to catch.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nightMinutes, lookback, stageFold, clock, span, brandContext, runText, BRAND_COUNTRY } from './lib/career-lookback.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const careers = JSON.parse(readFileSync(join(ROOT, 'data/artists/careers.json'), 'utf8'));
let checks = 0, failed = 0;
const fail = m => { checks++; failed++; if (failed <= 25) console.log(`  ✗  ${m}`); };
const ok = () => { checks++; };
const expect = (c, m) => (c ? ok() : fail(m));

// ── Units ────────────────────────────────────────────────────────────
expect(nightMinutes('23:00') < nightMinutes('01:00'), '1:00 AM is not later than 11:00 PM');
expect(nightMinutes('07:59') > nightMinutes('23:59') && nightMinutes('08:00') < nightMinutes('12:00'), 'the 08:00 rollover is off');
expect(nightMinutes(null) === null && nightMinutes('TBA') === null, 'an untimed row got a time');
expect(stageFold('kineticFIELD') === stageFold('Kinetic Field') && stageFold('Motherboard Stage') === stageFold('Motherboard'), 'stage fold misses a restyle');
expect(stageFold('Neon Garden') !== stageFold('Kinetic Field'), 'stage fold merges two stages');
expect(span(150) === '2h 30m' && span(-45) === '45m' && span(120) === '2h', 'span wording');

// A small career, by hand.
const F = [{ id: 'x-2022', brand: 'x', name: 'X Fest 2022', year: 2022 }, { id: 'x-2023', brand: 'x', name: 'X Fest 2023', year: 2023 }, { id: 'x-2027', brand: 'x', name: 'X Fest 2027', year: 2027 }];
const row = (id, f, date, stage, start, closing = false) => [id, f, date, stage, start, null, null, 'performer', closing, null, [], null, false, null];
const L = lookback([row('a', 0, '2022-05-01', 'Tent', '21:00'), row('b', 1, '2023-05-01', 'Main', '01:30', true), row('c', 2, '2027-05-01', 'Main', '02:00')], F, '2026-12-01');
expect(L.played.length === 2, 'an upcoming row was counted as played');
expect(L.facts.find(f => f.k === 'latest')?.ids[0] === 'b', 'latest start is not the after-midnight set');
expect(L.festivals[0]?.steps[1]?.move?.shift === 270 && L.festivals[0].steps[1].move.stageChange === true, 'the 2022 → 2023 move is wrong');
expect(L.facts.find(f => f.k === 'closing')?.value === '1 time', 'closing count');

// How a run compares: an upcoming year is not a timetable held, a tie of two is "level", and every series names its country.
{
  const G = [2020, 2021, 2022, 2023, 2024].map(y => ({ id: `y-${y}`, brand: 'y', name: `Y ${y}`, year: y })), all = [0, 1, 2, 3].map(i => row(`r${i}`, i, `${2020 + i}-05-01`, 'Main', '21:00'));
  const run = (arts, k) => lookback(arts[k].b, G, '2024-01-01', brandContext({ festivals: G, artists: arts }, '2024-01-01')).festivals[0].run;
  const up = row('u', 4, '2024-05-01', 'Main', '21:00');
  const alone = { a: { n: 'A', b: [...all, up] }, b: { n: 'B', b: all.slice(1) } };
  expect(runText(run(alone, 'a')) === 'on all 4 timetables Plursky has since 2020, more years there than any other act', `run wording: ${runText(run(alone, 'a'))}`);
  expect(run(alone, 'b').record === null, 'three years counted as a record');
  expect(run({ ...alone, b: { n: 'B', b: all } }, 'a').record === 'level', 'a tie of two is not "level"');
}
for (const f of careers.festivals) if (!(f.brand in BRAND_COUNTRY)) fail(`${f.brand}: no country in BRAND_COUNTRY (career-lookback.mjs)`); else ok();

// ── Pages ────────────────────────────────────────────────────────────
const BAD = /\b(headlin\w*|biggest|debut\w*|first ever|best)\b/i;
const DIR = join(ROOT, 'artists');
const libLast = (() => { let m = ''; for (const fn of readdirSync(join(ROOT, 'data/historical/editions'))) { if (!fn.endsWith('.json')) continue; for (const d of JSON.parse(readFileSync(join(ROOT, 'data/historical/editions', fn), 'utf8')).days || []) if (d.date > m) m = d.date; } return m; })();
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

function checkPage(k, html) {
  const out = [], a = careers.artists[k];
  const rows = a.b.map(r => ({ r, f: careers.festivals[r[1]] })).filter(({ r, f }) => (r[2] ? r[2] <= libLast : f.year < 2026));
  const sec = (html.match(/<section aria-labelledby="look-h" class="look">[\s\S]*?<\/section>/) || [''])[0];
  if (rows.length >= 2 && !sec) return [`${k}: ${rows.length} played billings but no look-back`];
  if (rows.length < 2 && sec) return [`${k}: a look-back from ${rows.length} played billing`];
  if (!sec) return out;
  const text = decode(sec.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ');
  // Names print as billed (Best Coast), so the act's own name is set aside.
  const bad = text.split(a.n).join(' ').match(BAD); if (bad) out.push(`${k}: the look-back says "${bad[0]}"`);
  const timed = rows.filter(({ r }) => nightMinutes(r[4]) != null);
  const late = sec.match(/data-fact="latest"><dt>[^<]*<\/dt><dd>([^<]*)<\/dd>/);
  if (timed.length) {
    const max = Math.max(...timed.map(({ r }) => nightMinutes(r[4])));
    const want = timed.find(({ r }) => nightMinutes(r[4]) === max).r[4];
    if (!late || decode(late[1]) !== clock(want)) out.push(`${k}: latest start reads ${late ? late[1] : '(none)'}, the rows say ${clock(want)}`);
  } else if (late) out.push(`${k}: a latest start with no timed set`);
  const closes = rows.filter(({ r }) => r[8] === true).length;
  const cl = sec.match(/data-fact="closing"><dt>[^<]*<\/dt><dd>(\d+) times?<\/dd>/);
  if ((cl ? +cl[1] : 0) !== closes) out.push(`${k}: closed the stage ${cl ? cl[1] : 0}, the rows say ${closes}`);
  const lands = new Set(rows.map(({ f }) => BRAND_COUNTRY[f.brand]).filter(Boolean)).size;
  const cn = sec.match(/data-fact="countries"><dt>[^<]*<\/dt><dd>(\d+)<\/dd>/);
  if ((cn ? +cn[1] : 0) !== (lands >= 3 ? lands : 0)) out.push(`${k}: ${cn ? cn[1] : 0} festival countries, the rows say ${lands}`);
  const years = new Set(timed.map(({ f }) => f.year));
  if ((years.size >= 2) !== /<figure class="chart"/.test(sec)) out.push(`${k}: chart shown ${/<figure class="chart"/.test(sec)} with ${years.size} timed years`);
  if (/<ul class="sets">/.test(sec)) out.push(`${k}: the look-back uses the billing-row list markup`);
  // The career map: one marked cell per festival-year (festivals played once
  // share a row), the cell's mark the strongest the rows prove: closed its
  // stage, then a timed set, then billed. Recounted here from the rows.
  const ys = rows.map(({ f, r }) => f.year || Number(String(r[2] || '').slice(0, 4))).filter(Boolean);
  const mapEl = (sec.match(/<figure class="cmap[^"]*">[\s\S]*?<\/figure>/) || [''])[0];
  const span1 = ys.length && Math.min(...ys) !== Math.max(...ys);
  if (!!span1 !== !!mapEl) out.push(`${k}: career map shown ${!!mapEl} for ${ys.length ? Math.min(...ys) + '–' + Math.max(...ys) : 'no years'}`);
  if (mapEl) {
    const yearsOf = new Map();
    for (const { f } of rows) if (f.brand && f.year) { if (!yearsOf.has(f.brand)) yearsOf.set(f.brand, new Set()); yearsOf.get(f.brand).add(f.year); }
    const cells = new Map();
    for (const { f, r } of rows) {
      if (!f.brand || !f.year) continue;
      const key = `${yearsOf.get(f.brand).size >= 2 ? f.brand : '(once)'}|${f.year}`;
      const t = r[8] === true ? 0 : nightMinutes(r[4]) != null ? 1 : 2;
      cells.set(key, Math.min(cells.get(key) ?? 9, t));
    }
    const want = [0, 0, 0];
    for (const t of cells.values()) want[t]++;
    const body = (mapEl.match(/<tbody>[\s\S]*<\/tbody>/) || [''])[0];
    const got = ['close', 'timed', 'billed'].map(t => (body.match(new RegExp(`<span class="m ${t}"`, 'g')) || []).length);
    if (got.join() !== want.join()) out.push(`${k}: career map marks close/timed/billed ${got.join('/')}, the rows say ${want.join('/')}`);
    if (/class="m main/.test(mapEl) || /main stage/i.test(((mapEl.match(/<figcaption>[\s\S]*?<\/figcaption>/) || [''])[0]).replace(/<[^>]+>/g, ' '))) out.push(`${k}: the career map claims a main stage`);
  }
  return out;
}

const dirs = readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
let pages = 0, withLook = 0, withChart = 0, withMap = 0;
for (const k of dirs) {
  if (!careers.artists[k]) continue;
  const html = readFileSync(join(DIR, k, 'index.html'), 'utf8');
  pages++; if (/class="look"/.test(html)) withLook++; if (/<figure class="chart"/.test(html)) withChart++; if (/<figure class="cmap/.test(html)) withMap++;
  const p = checkPage(k, html);
  if (p.length) p.slice(0, 2).forEach(fail); else ok();
}

// ── Mutations ────────────────────────────────────────────────────────
const read = k => readFileSync(join(DIR, k, 'index.html'), 'utf8');
const pick = f => dirs.find(k => careers.artists[k] && existsSync(join(DIR, k, 'index.html')) && f(read(k)));
const chartK = pick(h => /<figure class="chart"/.test(h) && /data-fact="closing"/.test(h));
const lookK = pick(h => /class="look"/.test(h));
const mapK = pick(h => /<figure class="cmap/.test(h) && /<span class="m timed"/.test(h));
const mutants = [
  ['a wrong latest start', chartK, h => h.replace(/(data-fact="latest"><dt>[^<]*<\/dt><dd>)[^<]*/, '$111:11 AM')],
  ['an inflated closing count', chartK, h => h.replace(/(data-fact="closing"><dt>[^<]*<\/dt><dd>)(\d+)/, (x, p, n) => `${p}${+n + 1}`)],
  ['an inflated country count', pick(h => /data-fact="countries"/.test(h)), h => h.replace(/(data-fact="countries"><dt>[^<]*<\/dt><dd>)(\d+)/, (x, p, n) => `${p}${+n + 1}`)],
  ['the word "headlined"', lookK, h => h.replace('<h2 id="look-h">Career look-back</h2>', '<h2 id="look-h">Career look-back</h2><p>Headlined the main stage.</p>')],
  ['the chart dropped', chartK, h => h.replace(/<figure class="chart"[\s\S]*?<\/figure>/, '')],
  ['a timed year marked as a closing slot', mapK, h => h.replace(/<span class="m timed"/, '<span class="m close"')],
  ['the career map dropped', mapK, h => h.replace(/<figure class="cmap[\s\S]*?<\/figure>/, '')],
  ['the look-back dropped', lookK, h => h.replace(/<section aria-labelledby="look-h" class="look">[\s\S]*?<\/section>/, '')],
];
let caught = 0;
for (const [label, k, mut] of mutants) {
  if (!k) { fail(`mutation "${label}": no fixture page`); continue; }
  const base = read(k), m = mut(base);
  if (m === base) { fail(`mutation "${label}" did not land on ${k}`); continue; }
  if (checkPage(k, m).length) { caught++; ok(); } else fail(`mutation "${label}" on ${k}: NOT caught`);
}

if (failed) { console.log(`  ✗ career look-back: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ career look-back: ${checks} checks across ${pages} pages (${withLook} with a look-back, ${withChart} with the start-time chart, ${withMap} with the career map; ${caught}/${mutants.length} mutations caught)`);
