#!/usr/bin/env node
// Pictures carry no credit line, so one page has to name
// everybody: photo-credits.html. This holds it to the three ledgers, row by
// row, and holds the app and the build to the link that reaches it.
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import vm from 'node:vm';
import { loadGallery } from './lib/festival-gallery.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const read = f => readFileSync(join(ROOT, f), 'utf8');
const win = f => { const w = {}; vm.runInNewContext(read(f), { window: w }); return w; };
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PHOTOS = win('data/artist-photos.js').PLURSKY_ARTIST_PHOTOS, ART = win('data/festival-art.js').PLURSKY_FESTIVAL_ART, GALLERY = loadGallery(ROOT);

const WORDING = JSON.parse(read('data/photo-attribution.json')).files;
const file = u => /commons\.wikimedia\.org/.test(u || '') ? decodeURIComponent(u.split('/wiki/')[1]).replace(/_/g, ' ') : '';
const extra = u => file(u) ? [file(u).replace(/^File:/, '').replace(/\.[a-z0-9]{2,4}$/i, ''), ...(WORDING[file(u)] ? [`Credit: ${WORDING[file(u)]}`] : [])] : [];
const want = [];
for (const [k, p] of Object.entries(PHOTOS)) want.push([`a-${k}`, p.source === 'official'
  ? [p.publisher, p.sourceUrl, ...(p.photographer ? [p.author] : [])] : [p.author, p.sourceUrl, p.licenseUrl, ...extra(p.sourceUrl)]]);
for (const r of JSON.parse(read('data/artist-photos/small.json'))) want.push([`a-${r.asset.split('/').pop().replace('.webp', '')}`, [r.author, r.sourceUrl, r.licenseUrl, 'small square', ...extra(r.sourceUrl)]]);
for (const [k, ps] of Object.entries(GALLERY)) for (const p of ps) want.push([`g-${k}`, [p.author, p.sourcePage, p.licenseUrl, p.changes, ...extra(p.sourcePage)]]);
for (const [k, r] of Object.entries(ART)) if (r.licenseId) want.push([`f-${k}`, [r.author, r.sourcePage, r.licenseUrl, r.changes, ...extra(r.sourcePage)]]);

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
// A billing's link lands on the row of the photo it shows: "Boys Noize Live" on Boys Noize.
{
  const src = read('chrome.jsx'), part = n => new RegExp(`function ${n}\\(name\\) \\{[\\s\\S]*?\\n\\}`).exec(src)[0];
  await import('../data/artist-key.js');
  const key = new Function('window', `${part('photoLookupName')}\n${part('permanentArtistKey')}\nreturn permanentArtistKey`)({ PlurskyArtistKey: globalThis.PlurskyArtistKey, PLURSKY_ARTIST_PHOTOS: PHOTOS });
  for (const [billed, want] of [['Boys Noize Live', 'boys-noize'], ['Kaskade DJ Set', 'kaskade'], ['Hardwell', 'hardwell'], ['Nobody We Know', '']])
    if (key(billed) !== want || (want && !html.includes(`id="a-${want}"`))) bad.push(`"${billed}" links to the credit of "${key(billed)}", not "${want}"`);
  if (!src.includes('"#a-" + permanentArtistKey(artist)')) bad.push('the Photo credit link is not built from the photo it shows');
}
const jsx = ['app', 'artist', 'home', 'home-hub', 'landing', 'lineup', 'spotify', 'recap-engine', 'map'].map(n => [n, read(`${n}.jsx`)]);
for (const [n, s] of jsx) if (/<PhotoCredit\b/.test(s)) bad.push(`${n}.jsx: a credit line on a picture`);
// Every screen that shows ledger photos carries the text link at its foot.
const LINKED = { artist: '<PhotoCreditLink artist={activeName} />', home: '<PhotoCreditLink', lineup: '<PhotoCreditLink', artists: '<PhotoCreditLink', 'home-hub': 'data-photo-credits-link' };
for (const [n, link] of Object.entries(LINKED)) if (!read(`${n}.jsx`).includes(link)) bad.push(`${n}.jsx shows ledger photos without the Photo credits link`);
// And so does every part of the app that draws a face: in itself, or in the
// screen it sits in.
const INSIDE = { LineupHeadliners: 'LineupScreen', LibraryGroupCard: 'MemoriesScreen', F1TonightHero: 'HomeScreen', FriendLineupBanner: 'HomeScreen', PostFestivalRecap: 'HomeScreen', DuoPlanCard: 'HomeScreen', DuoStageBoard: 'HomeScreen', NpSaved: 'HomeScreen', FollowedNudge: 'SpotifyScreen', GridSetBlock: 'TimelineGrid', PlanRow: 'TonightsPlan' };
const LINK = /<PhotoCreditLink\b|data-photo-credits-link/, FACE = /<(?:DuoAvatar|DuoFace|ArtistSwatch)\b|\buseArtistPhoto\(/;
function faceless(files) {
  const parts = new Map(), out = []; let faces = 0;
  for (const s of files) { const at = [...s.matchAll(/^(?:async )?function (\w+)/gm)]; at.forEach((m, i) => parts.set(m[1], s.slice(m.index, at[i + 1]?.index))); }
  for (const [n, s] of parts) if (/^[A-Z]/.test(n) && FACE.test(s)) { faces++; if (!LINK.test(s) && !LINK.test(parts.get(INSIDE[n]) || '')) out.push(`${n} draws artist photos with no Photo credits link on its screen`); }
  return [out, faces];
}
const APP = ['app', 'artist', 'artists', 'home', 'landing', 'lineup', 'map', 'spotify', 'home-hub'].map(n => read(`${n}.jsx`)), [unlinked, faces] = faceless(APP);
bad.push(...unlinked);
for (const [n, i] of [['TimelineGrid', 5], ['SpotifyScreen', 7], ['StageLineupSheet', 6]]) { // each link is needed
  const from = APP[i].indexOf(`function ${n}(`), at = APP[i].indexOf('<PhotoCreditLink', from), cut = APP.with(i, APP[i].slice(0, at) + '<No' + APP[i].slice(at + 1));
  if (from < 0 || at < 0 || !faceless(cut)[0].length) bad.push(`a lost link is not noticed: ${n}`);
} if (faces < 13) bad.push(`only ${faces} parts with faces read (the scan broke?)`);
for (const f of Object.keys(WORDING)) if (!want.some(([, x]) => x.includes(`Credit: ${WORDING[f]}`))) bad.push(`data/photo-attribution.json: ${f} belongs to no photo`);
// And every web page that shows one.
for (const dir of ['artists', 'f', 'genres', 'past', 'welcome']) for (const e of readdirSync(join(ROOT, dir), { recursive: true })) {
  if (!String(e).endsWith('index.html')) continue;
  const h = read(join(dir, String(e)));
  if (/(?:artist-photos|festival-gallery|festival-art)\//.test(h) && !h.includes('/photo-credits.html#')) bad.push(`${dir}/${e}: a ledger photo without its Photo credits link`);
}
if (!read('spotify.jsx').includes('href="https://plursky.com/photo-credits.html"')) bad.push('Me: no Photo credits link');
if (!read('scripts/build.mjs').includes("'photo-credits.html'")) bad.push('build.mjs does not copy the page');
if (want.length < 1000) bad.push(`only ${want.length} photos read (the scan broke?)`);

const official = Object.entries(PHOTOS).find(([, p]) => p.source === 'official')?.[0], cc = Object.entries(PHOTOS).find(([, p]) => p.license)[0];
const mutants = [
  ['a missing row', h => h.replace(new RegExp(`^  <li id="a-${cc}">.*\\n`, 'm'), '')],
  ['a dropped licence link', h => h.replace(new RegExp(`(id="a-${cc}">.*?)<a href="[^"]*" rel="license noopener">[^<]*</a>`), '$1')],
  ['a photographer\'s own wording dropped', h => h.replace('. Credit: Foto: Stefan Brending', '')],
  ['a gallery photo dropped', h => h.replace(/<ol><li>.*?<\/li>/, '<ol>')],
  ...(official ? [['an official photo without its publisher', h => h.replace(new RegExp(`(id="a-${official}"><b>[^<]*</b>).*?</li>`), '$1</li>')]] : []),
];
let caught = 0;
for (const [name, f] of mutants) { const m = f(html); if (m === html) bad.push(`mutation did not apply: ${name}`); else if (problems(m).length) caught++; else bad.push(`mutation not caught: ${name}`); }
if (bad.length) { console.error(`✗ photo credits: ${bad.length} problems`); for (const b of bad.slice(0, 12)) console.error('  ' + b); process.exit(1); }
console.log(`✓ photo credits: ${want.length} photos named on one page, none on a picture, ${caught}/${mutants.length} mutations caught`);
