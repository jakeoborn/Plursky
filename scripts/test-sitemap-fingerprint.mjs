#!/usr/bin/env node
// Regression mutants for the sitemap content fingerprint.
//
// What this proves, per field class: changing a source field that the festival
// page RENDERS moves that festival's fingerprint and NO other festival's. That
// is the whole promise of the ledger — lastmodFor() is a pure function of
// (stored fp, new fp), so a festival whose fingerprint is unchanged keeps its
// stored date by construction. Proving "exactly one fingerprint moved" is
// therefore proving "exactly one <lastmod> moved, every other url stable".
//
// It also proves the inverse, which is the half that is easy to lose: a config
// field the page does NOT render moves nothing. Without that control a
// fingerprint could pass every positive test by simply hashing the whole
// config, which would reintroduce the daily wolf from the other direction.
//
// And it reads the generator's own render path to catch the defect class
// itself: any cfg.* / entry.* field used by place / dayLabel / scheduleGrid /
// stagesSection / stub / JSON-LD / scheduleFeed that is neither fingerprinted
// nor explicitly excluded fails the gate by name. That is the detector, not
// just the instance — a future field added to the renderer cannot silently
// leave lastmod frozen.

import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { pastSetHours } from './lib/festival-page-data.mjs';
import {
  fingerprintInput,
  festivalFingerprint, templateFingerprint,
  FINGERPRINTED_CONFIG_FIELDS, FINGERPRINTED_ENTRY_FIELDS,
  EXCLUDED_CONFIG_FIELDS, EXCLUDED_ENTRY_FIELDS,
} from './lib/sitemap-fingerprint.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { REG, DS, scheduleActs, eventDates } = loadRegistry(root);

// Pinned, not `new Date()`: the fingerprint's only clock-sensitive field is
// isPast, and a regression test that changes its verdict with the calendar is
// the exact wolf this whole design exists to avoid.
const TODAY = '2026-09-16';
const deps = (ds) => ({ DS: ds || DS, scheduleActs, eventDates, TODAY });

let failures = 0;
const fail = (msg) => { console.error(`  ✗ ${msg}`); failures++; };
const pass = (msg) => console.log(`  ✓ ${msg}`);

// ── Baseline ──────────────────────────────────────────────────────────
const base = new Map(REG.map(e => [e.config.id, festivalFingerprint(e, deps())]));

// Determinism: the same input twice must hash identically, or every result
// below is noise (Set iteration order, object key order, a stray Date).
for (const e of REG) {
  if (festivalFingerprint(e, deps()) !== base.get(e.config.id)) {
    fail(`fingerprint is not deterministic for ${e.config.id}`);
  }
}
if (!failures) pass(`deterministic across ${REG.length} festivals`);

// ── Helpers ───────────────────────────────────────────────────────────
const cfgPatch = (e, patch) => ({ ...e, config: { ...e.config, ...patch } });
const entPatch = (e, patch) => ({ ...e, ...patch });
const dsPatch = (id, patch) => ({ ...DS, [id]: { ...(DS[id] || {}), ...patch } });

const withCfg = (f) => {
  const e = REG.find(x => x.config[f] != null && x.config[f] !== '');
  if (!e) throw new Error(`no fixture festival carries config.${f}`);
  return e;
};
const withDS = (k) => {
  const e = REG.find(x => (DS[x.config.id]?.[k] || []).length > 0);
  if (!e) throw new Error(`no fixture festival carries a non-empty ${k} set`);
  return e;
};

// Swap one mutated entry into the registry and report which festivals moved.
function moved(mutant, mutDS) {
  const d = deps(mutDS);
  const out = [];
  for (const e of REG) {
    const use = (mutant && e.config.id === mutant.config.id) ? mutant : e;
    if (festivalFingerprint(use, d) !== base.get(e.config.id)) out.push(e.config.id);
  }
  return out;
}

function expectOnly(label, mutant, mutDS) {
  const id = mutant ? mutant.config.id : null;
  const got = moved(mutant, mutDS);
  if (got.length === 1 && got[0] === id) {
    pass(`${label} → moved ${id} only (${REG.length - 1} urls stable)`);
  } else if (!got.length) {
    fail(`${label} → fingerprint did NOT move; the field is rendered but unhashed`);
  } else {
    fail(`${label} → expected only ${id}, moved ${got.length}: ${got.join(', ')}`);
  }
}

function expectNone(label, mutant, mutDS) {
  const got = moved(mutant, mutDS);
  if (!got.length) pass(`${label} → moved nothing, as intended`);
  else fail(`${label} → moved ${got.length} url(s) (${got.join(', ')}) but is not rendered`);
}

// ── 0. The parser is an input too ─────────────────────────────────────
// The real failure, replayed: before the cross-month parser, VELD 2027's
// "Jul 30 – Aug 1, 2027" read as nothing. Teaching the parser that string
// added JSON-LD start/endDate, the Upcoming chip and the hotel checkin, with
// the `dates` string untouched, and the page's lastmod stayed frozen. Undo
// the parse for VELD alone: its fingerprint must move, and nothing else's.
// (isPast is false both ways and VELD has no embeds window to move through,
// so without `span` in the hash this check fails; mutating a festival with
// embeds would pass through embedWindowStart instead, vacuously.)
{
  const id = 'veld-2027';
  const e = REG.find(x => x.config.id === id);
  if (!e || !eventDates(e.config)) fail(`${id} is missing or unparsed; the parser check has no fixture`);
  else {
    const d = { ...deps(), eventDates: (cfg) => cfg.id === id ? null : eventDates(cfg) };
    const got = REG.filter(x => festivalFingerprint(x, d) !== base.get(x.config.id)).map(x => x.config.id);
    if (got.length === 1 && got[0] === id) pass(`parsed span (same string, parser change) → moved ${id} only`);
    else fail(`parsed span → expected only ${id}, moved ${got.length ? got.join(', ') : 'nothing'}`);
  }
}

// ── 1. Render-driving field classes: each moves exactly its own festival ──
console.log('▸ Render-driving fields move exactly one url');

for (const [label, build] of [
  ['cfg.name', () => { const e = withCfg('name'); return cfgPatch(e, { name: `${e.config.name} MUTANT` }); }],
  ['cfg.dates', () => { const e = withCfg('dates'); return cfgPatch(e, { dates: 'Jan 1–2, 2099' }); }],
  ['cfg.location', () => { const e = withCfg('location'); return cfgPatch(e, { location: 'Mutant Grounds · Nowhere, NV' }); }],
  ['cfg.locationShort', () => { const e = withCfg('locationShort'); return cfgPatch(e, { locationShort: 'MUTANT SHORT' }); }],
  ['cfg.tagline', () => { const e = withCfg('tagline'); return cfgPatch(e, { tagline: 'MUTANT TAGLINE' }); }],
  ['cfg.brand', () => { const e = withCfg('brand'); return cfgPatch(e, { brand: 'MUTANT BRAND' }); }],
  ['cfg.tzAbbr', () => { const e = withCfg('tzAbbr'); return cfgPatch(e, { tzAbbr: 'ZZT' }); }],
  // Both gate the product note's "find stages on a live map" clause.
  ['cfg.mapImage', () => { const e = withCfg('mapImage'); return cfgPatch(e, { mapImage: '/mutant-map.png' }); }],
  ['cfg.mapMode', () => { const e = withCfg('mapMode'); return cfgPatch(e, { mapMode: 'MUTANT-MAP-MODE' }); }],
  ['cfg.dayDates', () => {
    const e = withCfg('dayDates');
    const dd = e.config.dayDates;
    const k = Object.keys(dd)[0];
    return cfgPatch(e, { dayDates: { ...dd, [k]: { ...dd[k], name: 'Mutantday' } } });
  }],
  ['cfg.stageScope', () => {
    const e = withCfg('stageScope');
    return cfgPatch(e, { stageScope: 'in its MUTANT timetable' });
  }],
  ['cfg.setTimesProvisional', () => {
    const e = withCfg('setTimesProvisional');
    return cfgPatch(e, { setTimesProvisional: !e.config.setTimesProvisional });
  }],
  ['cfg.scheduleSource', () => {
    const e = withCfg('scheduleSource');
    return cfgPatch(e, { scheduleSource: { ...e.config.scheduleSource, observedAt: '2099-01-01' } });
  }],
  ['entry.available', () => { const e = REG.find(x => x.available); return entPatch(e, { available: !e.available }); }],
  ['entry.scheduleTBA', () => { const e = REG.find(x => x.scheduleTBA != null); return entPatch(e, { scheduleTBA: !e.scheduleTBA }); }],
  ['entry.region', () => { const e = REG.find(x => x.region); return entPatch(e, { region: 'Mutantia' }); }],
]) {
  try { expectOnly(label, build()); }
  catch (err) { fail(`${label} → fixture error: ${err.message}`); }
}

// Lineup-data classes live in _DATA_SETS, so they mutate DS rather than entry.
try {
  const e = withDS('stages');
  const st = DS[e.config.id].stages;
  expectOnly('stages[].name', e,
    dsPatch(e.config.id, { stages: [{ ...st[0], name: 'MUTANT STAGE' }, ...st.slice(1)] }));
} catch (err) { fail(`stages[].name → fixture error: ${err.message}`); }

// Coordinate PRESENCE gates the product note's "find stages on a live map"
// clause, so dropping one stage's coordinates changes what the page says.
// The fixture is chosen by finding a PLACED stage rather than trusting list
// order: nulling coordinates that were already null would prove nothing.
try {
  const e = REG.find(x => (DS[x.config.id]?.stages || []).some(s => s.x != null && s.y != null));
  if (!e) throw new Error('no festival carries a placed stage');
  const st = DS[e.config.id].stages;
  const i = st.findIndex(s => s.x != null && s.y != null);
  expectOnly('stages[].coords (presence)', e,
    dsPatch(e.config.id, { stages: st.map((s, n) => n === i ? { ...s, x: null, y: null } : s) }));
} catch (err) { fail(`stages[].coords presence → fixture error: ${err.message}`); }

// ...and the other direction, which is the whole reason presence is hashed
// instead of the numbers: moving a stage by a little changes no rendered text,
// so it must NOT redate the page. Without this control, someone could "fix"
// the hash to cover raw coordinates and every nudge would redate 25 pages.
try {
  const e = REG.find(x => (DS[x.config.id]?.stages || []).some(s => s.x != null && s.y != null));
  if (!e) throw new Error('no festival carries a placed stage');
  const st = DS[e.config.id].stages;
  const i = st.findIndex(s => s.x != null && s.y != null);
  expectNone('stages[].coords VALUE (presence is what renders)', e,
    dsPatch(e.config.id, { stages: st.map((s, n) => n === i ? { ...s, x: s.x + 1.5, y: s.y - 1.5 } : s) }));
} catch (err) { fail(`stages[].coords value → fixture error: ${err.message}`); }

try {
  const e = withDS('artists');
  const ar = DS[e.config.id].artists;
  expectOnly('artists[].name', e,
    dsPatch(e.config.id, { artists: [{ ...ar[0], name: 'MUTANT ARTIST' }, ...ar.slice(1)] }));
} catch (err) { fail(`artists[].name → fixture error: ${err.message}`); }

try {
  const e = REG.find(x => (DS[x.config.id]?.artists || []).some(a => a.start));
  if (!e) throw new Error('no festival has a timed act');
  const ar = DS[e.config.id].artists;
  const i = ar.findIndex(a => a.start);
  expectOnly('artists[].start (set time)', e,
    dsPatch(e.config.id, { artists: ar.map((a, n) => n === i ? { ...a, start: '23:59' } : a) }));
} catch (err) { fail(`artists[].start → fixture error: ${err.message}`); }

// ── 2. Negative controls: unrendered config fields move nothing ───────
console.log('▸ Unrendered fields move nothing');

for (const [label, field, value] of [
  // cfg.venue left for the same reason as mapImage: the hours line and the
  // PostalAddress print its street address. The declared-means-hashed guard below covers it.
  // cfg.mapImage USED to live here. It does not any more: the product note's
  // "find stages on a live map" clause is gated on map art, so the renderer
  // reads it and it now has a POSITIVE mutant above. Leaving it here would have
  // asserted the opposite of the truth.
  ['cfg.shortName', 'shortName', 'MUTANT SHORT NAME'],
]) {
  try {
    const e = withCfg(field);
    expectNone(`${label} (not read by the renderer)`, cfgPatch(e, { [field]: value }));
  } catch (err) { fail(`${label} → fixture error: ${err.message}`); }
}

// ── 3. Coverage: the renderer cannot grow a field the hash does not see ──
console.log('▸ Every cfg.*/entry.* in the render path is accounted for');

const gen = readFileSync(path.join(root, 'scripts/gen-festival-pages.mjs'), 'utf8');
const from = gen.indexOf('function place(');
const to = gen.indexOf('const rows = [];');
if (from === -1 || to === -1 || to <= from) {
  fail('could not slice the render path out of gen-festival-pages.mjs — '
     + 'the anchors moved; fix this test rather than deleting it');
} else {
  const region = gen.slice(from, to);
  const seen = new Set();
  for (const m of region.matchAll(/\bcfg\.([A-Za-z_]\w*)/g)) seen.add(`config.${m[1]}`);
  for (const m of region.matchAll(/\bentry\.([A-Za-z_]\w*)/g)) seen.add(`entry.${m[1]}`);

  const known = new Set([
    ...FINGERPRINTED_CONFIG_FIELDS.map(f => `config.${f}`),
    ...Object.keys(EXCLUDED_CONFIG_FIELDS).map(f => `config.${f}`),
    ...FINGERPRINTED_ENTRY_FIELDS.map(f => `entry.${f}`),
    ...Object.keys(EXCLUDED_ENTRY_FIELDS).map(f => `entry.${f}`),
  ]);

  const unknown = [...seen].filter(f => !known.has(f)).sort();
  if (unknown.length) {
    fail(`the render path reads ${unknown.length} field(s) the fingerprint does not account for: `
       + `${unknown.join(', ')} — add each to FINGERPRINTED_* (it changes the page) or to `
       + `EXCLUDED_* with a reason (it does not), in scripts/lib/sitemap-fingerprint.mjs`);
  } else {
    pass(`${seen.size} render-path field(s) all fingerprinted or explicitly excluded`);
  }
}

// ── 3b. Declared ⇒ hashed. The list is a CONTRACT, not documentation. ──
// Section 3 proves the renderer reads nothing the lists OMIT. It does not
// prove the hash contains what the lists CLAIM — FINGERPRINTED_* is consumed
// by this test alone, while fingerprintInput() is a hand-written object
// literal. So a field can be listed, silence the coverage detector, and still
// be unhashed.
//
// That is not hypothetical: cfg.mapImage and cfg.mapMode were added to the
// list and section 3 went green while the fingerprint did not move a byte.
// Only a per-field mutant caught it — and per-field mutants exist only where
// somebody remembered to write one. Same failure shape as the hand-bumped
// TEMPLATE_VERSION: a contract kept by memory instead of by construction.
console.log('▸ Every declared FINGERPRINTED_* field actually moves the hash');

const perturb = (v) => {
  if (typeof v === 'boolean') return !v;
  if (typeof v === 'number') return v + 7;
  if (v && typeof v === 'object') {
    return Array.isArray(v) ? [...v, '__FP_GUARD__'] : { ...v, __fpGuard: '__FP_GUARD__' };
  }
  return `${v == null ? '' : v}__FP_GUARD__`;
};

for (const f of FINGERPRINTED_CONFIG_FIELDS) {
  try {
    const e = withCfg(f);
    const base = festivalFingerprint(e, deps());
    const mut = festivalFingerprint(cfgPatch(e, { [f]: perturb(e.config[f]) }), deps());
    if (base === mut) {
      fail(`config.${f} is DECLARED fingerprinted but changing it moves NOTHING — `
         + `the list and fingerprintInput() have drifted; put it in the hash body, `
         + `not just the list`);
    } else pass(`config.${f} declared and actually hashed`);
  } catch (err) { fail(`config.${f} → declared-vs-hashed guard fixture error: ${err.message}`); }
}

for (const f of FINGERPRINTED_ENTRY_FIELDS) {
  try {
    const e = REG.find(x => x[f] != null);
    if (!e) throw new Error(`no fixture festival carries entry.${f}`);
    const base = festivalFingerprint(e, deps());
    const mut = festivalFingerprint(entPatch(e, { [f]: perturb(e[f]) }), deps());
    if (base === mut) {
      fail(`entry.${f} is DECLARED fingerprinted but changing it moves NOTHING — `
         + `the list and fingerprintInput() have drifted; put it in the hash body, `
         + `not just the list`);
    } else pass(`entry.${f} declared and actually hashed`);
  } catch (err) { fail(`entry.${f} → declared-vs-hashed guard fixture error: ${err.message}`); }
}

// ── 4. The TEMPLATE moves every festival url, and nothing else ────────
// The field lists above cannot watch this door: a template edit reads no new
// cfg.*/entry.* field, so section 3 sees nothing while every page changes.
// The first attempt at a fix was a hand-bumped constant, which only restated
// the contract — a forgotten bump still froze all 25 dates. The contribution
// is now DERIVED from the render-path source, and these mutants are what make
// that claim checkable instead of merely asserted.
console.log('▸ A template-only edit moves every festival url and no others');

const realTpl = templateFingerprint(gen);
const TPL_ANCHOR = '<h2 id="answers-h">';
const landed = gen.split(TPL_ANCHOR).length - 1;
if (landed !== 1) {
  fail(`template mutation anchor is not unique (${landed} occurrences) — every result below would be meaningless`);
} else {
  const mutTpl = templateFingerprint(gen.replace(TPL_ANCHOR, '<h2 id="answers-h" data-mutant="1">'));
  if (mutTpl === realTpl) {
    fail('a crawler-visible markup edit did NOT move the template fingerprint — the contract is unenforced');
  } else {
    pass('crawler-visible markup edit moves the template fingerprint');
    const movedIds = REG.filter(e =>
      festivalFingerprint(e, { ...deps(), templateFp: mutTpl }) !== base.get(e.config.id)
    ).map(e => e.config.id);
    if (movedIds.length === REG.length) {
      pass(`template edit moved all ${REG.length} festival urls`);
    } else {
      const missing = REG.map(e => e.config.id).filter(i => !movedIds.includes(i));
      fail(`template edit moved only ${movedIds.length}/${REG.length} festival urls — frozen: ${missing.join(', ')}`);
    }
  }

  // The other direction: documentation must stay free. Without this, the hash
  // would redate 25 urls for a comment edit — crying wolf, which is the exact
  // noise the ledger was built to remove.
  const cmtTpl = templateFingerprint(gen.replace('// ── Page template', '// ── Page template (comment edit)'));
  if (cmtTpl === realTpl) pass('a comment-only edit moves nothing');
  else fail('a comment-only edit MOVED the template fingerprint — 25 urls would be redated for nothing');
  // A comment ABOVE the slice that quotes its anchors must not move the slice
  // (2026-11-12: one did, and every festival <lastmod> moved).
  const quoted = gen.replace("const OUT_DIR", "// the slice runs from `function place(` to `const rows = [];`\nconst OUT_DIR");
  if (quoted === gen) fail('fixture: no OUT_DIR line to put the quoting comment above');
  else if (templateFingerprint(quoted) === realTpl) pass('a comment quoting the slice anchors moves nothing');
  else fail('a comment quoting the slice anchors MOVED the template fingerprint — the slice anchors are not line-anchored');
}

// The homepage, terms and privacy never pass through fingerprintInput at all —
// they are hashed from file content — so a template edit cannot reach them.
// Proven from the generator's source: recomputing the same input twice and
// finding it unchanged would be vacuous.
for (const needle of ["fileFp('first/index.html')", "fileFp('birthday/index.html')", "fileFp('about.html')", "fileFp('terms.html')", "fileFp('privacy.html')", 'fp(idx)']) {
  if (gen.includes(needle)) pass(`non-festival url hashed from file content — ${needle}`);
  else fail(`the generator no longer hashes a non-festival url via ${needle} — re-prove template isolation`);
}

// ── An earlier year's set hours ───────────────────────────────────────
// A page with no times of its own prints the hours of a recent year. Correct
// one end in a copy of that archive: the page's hours input must move.
{
  const e = REG.find(x => fingerprintInput(x, deps(DS)).pastSetHours && pastSetHours(x.config.id).some(r => r[2].length));
  if (!e) fail('no festival page takes hours from an earlier year: that input never ran');
  else {
    const id = e.config.id, was = pastSetHours(id).find(r => r[2].length)[0], tmp = mkdtempSync(path.join(tmpdir(), 'plk-hours-'));
    const from = path.join(root, 'data/historical'), to = path.join(tmp, 'data/historical');
    mkdirSync(path.join(to, 'editions'), { recursive: true });
    writeFileSync(path.join(to, 'index.json'), readFileSync(path.join(from, 'index.json')));
    const put = edit => { const ed = JSON.parse(readFileSync(path.join(from, 'editions', `${was}.json`), 'utf8')); edit(ed); writeFileSync(path.join(to, 'editions', `${was}.json`), JSON.stringify(ed)); return JSON.stringify(pastSetHours(id, tmp)); };
    const same = put(() => {}), moved = put(ed => { ed.sets[0].end = '23:59'; });
    rmSync(tmp, { recursive: true, force: true });
    if (same === moved) fail(`${id}: a corrected end in ${was} does not move its hours input`);
    else pass(`${id}: a corrected end in ${was} moves its hours input`);
  }
}

// ── Last year's map ───────────────────────────────────────────────────
// A page with no map of its own links last year's layout: take that layout away
// and this year's page, and only it, must move.
{
  const e = REG.find(x => fingerprintInput(x, deps(DS)).lastYearsMap);
  if (!e) fail('no festival page links last year\'s map: that input never ran');
  else {
    const was = `${e.config.id.replace(/-\d{4}$/, '')}-${e.config.year - 1}`;
    const got = moved(null, dsPatch(was, { config: { ...DS[was].config, mapImage: '' } }));
    if (got.length === 1 && got[0] === e.config.id) pass(`${was} losing its map moves ${e.config.id} only`);
    else fail(`${was} losing its map should move ${e.config.id} only, moved: ${got.join(', ') || 'nothing'}`);
  }
}

// ── Verdict ───────────────────────────────────────────────────────────
if (failures) {
  console.error(`[fingerprint] FAILED — ${failures} check(s)`);
  process.exit(1);
}
console.log(`[fingerprint] ✓ ${REG.length} festivals — render-driving fields move one url each, `
  + 'unrendered fields move none, render path fully covered');
