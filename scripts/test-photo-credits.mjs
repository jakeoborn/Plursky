#!/usr/bin/env node
// Pictures carry no credit line (Jake, 2026-12-24), so one page has to name
// everybody: photo-credits.html. This holds it to the three ledgers, row by
// row, and holds the app and the build to the link that reaches it.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { loadGallery } from './lib/festival-gallery.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const win = f => { const w = {}; vm.runInNewContext(read(f), { window: w }); return w; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PHOTOS = win('data/artist-photos.js').PLURSKY_ARTIST_PHOTOS, ART = win('data/festival-art.js').PLURSKY_FESTIVAL_ART, GALLERY = loadGallery(ROOT);

const want = [];
for (const [k, p] of Object.entries(PHOTOS)) want.push([`a-${k}`, p.source === 'official'
  ? [p.publisher, p.sourceUrl, ...(p.photographer ? [p.author] : [])] : [p.author, p.sourceUrl, p.licenseUrl]]);
for (const [k, ps] of Object.entries(GALLERY)) for (const p of ps) want.push([`g-${k}`, [p.author, p.sourcePage, p.licenseUrl, p.changes]]);
for (const [k, r] of Object.entries(ART)) if (r.licenseId) want.push([`f-${k}`, [r.author, r.sourcePage, r.licenseUrl, r.changes]]);

function problems(html) {
  const out = [], rows = new Map();
  for (const m of html.matchAll(/^  <li id="([^"]+)">(.*)<\/li>$/gm)) { if (rows.has(m[1])) out.push(`${m[1]}: two rows`); rows.set(m[1], m[2]); }
  for (const [id, parts] of want) for (const x of parts) {
    if (!x) out.push(`${id}: the ledger row lacks a name, source, licence or change note`);
    else if (!(rows.get(id) || '').includes(esc(x))) out.push(`${id}: "${x}" is not on the page`);
  }
  return out;
}
const html = read('photo-credits.html'), bad = problems(html);
const jsx = ['app', 'artist', 'home', 'landing', 'lineup', 'spotify', 'recap-engine', 'map'].map(n => [n, read(`${n}.jsx`)]);
for (const [n, s] of jsx) if (/<PhotoCredit\b/.test(s)) bad.push(`${n}.jsx: a credit line on a picture`);
if (!read('spotify.jsx').includes('href="https://plursky.com/photo-credits.html"')) bad.push('Me: no Photo credits link');
if (!read('scripts/build.mjs').includes("'photo-credits.html'")) bad.push('build.mjs does not copy the page');
if (want.length < 1000) bad.push(`only ${want.length} photos read (the scan broke?)`);

const official = Object.entries(PHOTOS).find(([, p]) => p.source === 'official')?.[0], cc = Object.entries(PHOTOS).find(([, p]) => p.license)[0];
const mutants = [
  ['a missing row', h => h.replace(new RegExp(`^  <li id="a-${cc}">.*\\n`, 'm'), '')],
  ['a dropped licence link', h => h.replace(new RegExp(`(id="a-${cc}">.*?)<a href="[^"]*" rel="license noopener">[^<]*</a>`), '$1')],
  ['a gallery photo dropped', h => h.replace(/<ol><li>.*?<\/li>/, '<ol>')],
  ...(official ? [['an official photo without its publisher', h => h.replace(new RegExp(`(id="a-${official}"><b>[^<]*</b>).*?</li>`), '$1</li>')]] : []),
];
let caught = 0;
for (const [name, f] of mutants) { const m = f(html); if (m === html) bad.push(`mutation did not apply: ${name}`); else if (problems(m).length) caught++; else bad.push(`mutation not caught: ${name}`); }
if (bad.length) { console.error(`✗ photo credits: ${bad.length} problems`); for (const b of bad.slice(0, 12)) console.error('  ' + b); process.exit(1); }
console.log(`✓ photo credits: ${want.length} photos named on one page, none on a picture, ${caught}/${mutants.length} mutations caught`);
