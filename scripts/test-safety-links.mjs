#!/usr/bin/env node
// Safety & care on the Me tab (board C54). Until 2026-12-26 every Insomniac
// festival opened one EDC Las Vegas page, which had gone 404, next to rows with
// no source (Amnesty Boxes, a consent line) and a Medical row on maps with no
// medical pin. Runs the app's own safetyLinks() for every registry festival:
//   - every festival series has an entry in data/festival-safety.js;
//   - the first row opens that series' own page, on a link no other series uses;
//   - "Health & safety" is only said of a page of kind "safety";
//   - Ground Control and Medical show only where they hold;
//   - every link is clean https, and the old dead links are gone.
// Offline. The live read is scripts/check-safety-links.mjs.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { loadSafety } from './lib/festival-safety.mjs';
import { seriesOf } from './lib/festival-gallery.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const { REG, DS } = loadRegistry(ROOT);
const safety = loadSafety(ROOT);
let checks = 0, failed = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.log(`  ✗ ${m}`); } };
const clean = u => /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s?#"<>]*)?$/i.test(u || '');

// ── The data ──
const byUrl = new Map();
for (const [k, e] of Object.entries(safety)) {
  ok(['safety', 'guide', 'none'].includes(e.kind), `${k}: unknown kind "${e.kind}"`);
  if (e.kind === 'none') {
    ok(!e.url && !e.ground && !!e.note, `${k}: kind "none" carries a note and no link`);
    continue;
  }
  ok(clean(e.url), `${k}: ${e.url} is not a clean https link`);
  ok(typeof e.proof === 'string' && e.proof.length > 2, `${k}: no proof words`);
  ok(!byUrl.has(e.url), `${k}: opens the same page as ${byUrl.get(e.url)}`);
  byUrl.set(e.url, k);
}
const series = new Set(REG.map(f => seriesOf(f.config.id)));
for (const s of series) ok(safety[s], `${s}: no entry in data/festival-safety.js. Find its own safety page, or say kind "none"`);
for (const k of Object.keys(safety)) ok(series.has(k), `${k}: not a festival series in the registry`);

// ── The rows the app builds ──
const app = read('spotify.jsx');
const fn = app.match(/function safetyLinks\(\) \{[\s\S]*?\n\}/);
if (!fn) { console.log('  ✗ spotify.jsx has no safetyLinks()'); process.exit(1); }
const rowsFor = (config, amenities, ledger = safety) => {
  const ctx = { window: { FESTIVAL_CONFIG: config, AMENITIES: amenities, PLURSKY_FESTIVAL_SAFETY: ledger } };
  return vm.runInNewContext(`${fn[0]}\nsafetyLinks()`, ctx);
};
let withPage = 0;
for (const { config: c } of REG) {
  const e = safety[seriesOf(c.id)] || { kind: 'none' };
  const am = (DS[c.id] && DS[c.id].amenities) || [];
  const rows = rowsFor(c, am);
  const row = id => rows.find(r => r.id === id);
  const site = (c.officialEvent || {}).website;
  ok(rows[0].id === 'guide' && rows[0].href === (e.url || site), `${c.id}: the first row opens ${rows[0].href}, not its own page`);
  ok((rows[0].title === 'Health & safety') === (e.kind === 'safety'), `${c.id}: "${rows[0].title}" does not match kind "${e.kind}"`);
  ok(!!row('ground') === !!e.ground, `${c.id}: Ground Control shows without the festival naming it`);
  ok(!!row('medical') === am.some(a => a.type === 'med'), `${c.id}: the Medical row does not match the map's pins`);
  ok(!!row('dancesafe'), `${c.id}: no DanceSafe row`);
  for (const r of rows) ok(r.href ? clean(r.href) : r.tab === 'map', `${c.id}: ${r.id} opens nothing`);
  ok(new Set(rows.map(r => r.href || r.tab)).size === rows.length, `${c.id}: two rows open the same place`);
  if (e.url) withPage++;
}
// A festival the ledger has never heard of still opens its own site, or no row.
const unknown = rowsFor({ id: 'new-fest-2030', officialEvent: { website: 'https://example.com/' } }, []);
ok(unknown[0].href === 'https://example.com/' && unknown.length === 2, 'an unlisted festival opens its own official site');
ok(rowsFor({ id: 'new-fest-2030' }, []).length === 1, 'no site known: only DanceSafe');

// ── Nothing old left, and the file ships ──
for (const f of ['spotify.jsx', 'build/spotify.js']) {
  const t = read(f);
  ok(!/festival\/edc-las-vegas\/2026\/info|insomniac\.com\/cares|Amnesty Boxes",|Consent Reporting/.test(t), `${f}: an old unsourced or dead row is back`);
  ok(/PLURSKY_FESTIVAL_SAFETY/.test(t), `${f}: does not read the ledger`);
}
ok(/<script src="data\/festival-safety\.js\?v=[^"]+"><\/script>/.test(read('index.html')), 'index.html loads data/festival-safety.js');
ok(read('sw.js').includes('`./data/festival-safety.js?v=${APP_VER}`'), 'sw.js precaches data/festival-safety.js');
ok(read('scripts/build.mjs').includes("'data/festival-safety.js'"), 'build.mjs ships data/festival-safety.js in the app');

if (failed) { console.log(`  ✗ safety links: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ safety links: ${REG.length} festivals, ${withPage} with their own page, ${checks} checks`);
