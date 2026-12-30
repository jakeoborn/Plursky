#!/usr/bin/env node
// photo-credits.html: every openly licensed or official photo Plursky shows,
// with who took it, where it came from, its licence and what was changed.
// Pictures in the app and on the site carry no line of their own; the licences
// ask for the names, so each page with a photo links to its row here. Built from the three photo ledgers, never typed by hand.
//   node scripts/gen-photo-credits.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { loadRegistry } from './lib/load-registry.mjs';
import { loadGallery, seriesOf } from './lib/festival-gallery.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'photo-credits.html');
const read = f => readFileSync(path.join(ROOT, f), 'utf8');
const win = f => { const w = {}; vm.runInNewContext(read(f), { window: w }); return w; };
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const reg = loadRegistry(ROOT).REG;
const nameOf = id => { const c = reg.find(e => e.config.id === id)?.config; return c ? c.name : id; };
const seriesName = s => nameOf(reg.map(e => e.config.id).filter(id => seriesOf(id) === s).sort().pop() || s).replace(/\s+\d{4}$/, '');
const link = (u, t, rel = 'noopener') => `<a href="${esc(u)}" rel="${rel}">${esc(t)}</a>`;
// "CC-BY-SA-3.0-DE" prints "CC BY-SA 3.0 DE".
const licenseLabel = id => String(id || '').replace(/^CC0-/, 'CC0 ').replace(/^CC-/, 'CC ').replace(/-(\d)/, ' $1').replace(/-DE$/, ' DE').replace(/^(Public|Press)-/, '$1 ');
// The photo's own title, read from its Commons address, and the words its author
// asks to be credited with, where those differ from the name.
const WORDING = JSON.parse(read('data/photo-attribution.json')).files;
const fileOf = u => { const m = /commons\.wikimedia\.org\/wiki\/(File:[^?#]+)/.exec(u || ''); return m ? decodeURIComponent(m[1]).replace(/_/g, ' ') : ''; };
const titleOf = u => fileOf(u).replace(/^File:/, '').replace(/\.[a-z0-9]{2,4}$/i, '');
const licensed = (author, src, lic, licUrl, changes) => {
  const title = titleOf(src), words = WORDING[fileOf(src)];
  return `${title ? `<cite>${esc(title)}</cite> by ` : ''}${link(src, author)}, ${link(licUrl, licenseLabel(lic), 'license noopener')}${words ? `. Credit: ${esc(words)}` : ''}${changes ? `. ${esc(changes)}` : ''}`;
};

const small = JSON.parse(read('data/artist-photos/small.json')).map(r => [path.basename(r.asset, '.webp'), { ...r, source: 'commons', changes: 'Cropped to a small square.' }]);
const artists = [...Object.entries(win('data/artist-photos.js').PLURSKY_ARTIST_PHOTOS), ...small]
  .filter(([, p]) => p.author && p.sourceUrl && p.asset)
  .sort((a, b) => a[1].artist.localeCompare(b[1].artist, 'en'))
  .map(([k, p]) => `  <li id="a-${esc(k)}"><b>${esc(p.artist)}</b> ${p.source === 'official'
    ? `${p.photographer ? `${esc(p.author)}, via ` : 'Source: '}${link(p.sourceUrl, p.publisher)}${p.changes ? `. ${esc(p.changes)}` : ''}`
    : licensed(p.author, p.sourceUrl, p.license, p.licenseUrl, p.changes)}</li>`);
const gallery = Object.entries(loadGallery(ROOT)).filter(([, ps]) => ps.length)
  .map(([s, ps]) => [seriesName(s), s, ps]).sort((a, b) => a[0].localeCompare(b[0], 'en'))
  .map(([n, s, ps]) => `  <li id="g-${esc(s)}"><b>${esc(n)}</b><ol>${ps.map(p => `<li>${licensed(p.author, p.sourcePage, p.license, p.licenseUrl, p.changes)}</li>`).join('')}</ol></li>`);
const art = Object.entries(win('data/festival-art.js').PLURSKY_FESTIVAL_ART)
  .filter(([, r]) => r.author && r.licenseId && r.licenseUrl)
  .map(([id, r]) => [nameOf(id), id, r]).sort((a, b) => a[0].localeCompare(b[0], 'en'))
  .map(([n, id, r]) => `  <li id="f-${esc(id)}"><b>${esc(n)}</b> ${licensed(r.author, r.sourcePage, r.licenseId, r.licenseUrl, r.changes)}</li>`);

const style = read('privacy.html').match(/<style>[\s\S]*?<\/style>/)[0]
  .replace('</style>', '  ul.cr{list-style:none;margin-left:0}\n  ul.cr>li{padding:9px 0;border-top:1px solid rgba(242,243,235,.15);margin:0;overflow-wrap:anywhere}\n  ul.cr>li:target{background:#1E2829;padding-left:12px}\n  ul.cr b{display:block;font-weight:600}\n  ul.cr ol{margin:0 0 0 20px}\n</style>');
const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Photo credits · Plursky</title>
<meta name="description" content="Who took the photos on Plursky, and the licences they are shared under.">
<meta name="robots" content="noindex">
<link rel="canonical" href="https://plursky.com/photo-credits.html">
<link rel="icon" type="image/png" href="./apple-touch-icon.png">
${style}
</head>
<body>
<h1>Photo credits</h1>
<p class="lede">Thank you to the photographers. Each name links to the original, and each licence to its terms. Cropped or resized CC BY-SA photos are shared under the same licence.</p>

<h2>Artists</h2>
<ul class="cr">
${artists.join('\n')}
</ul>

<h2>Festival galleries</h2>
<ul class="cr">
${gallery.join('\n')}
</ul>

<h2>Festival pictures</h2>
<ul class="cr">
${art.join('\n')}
</ul>

<footer><a href="/">← Back to Plursky</a></footer>
</body>
</html>
`;
const n = `${artists.length} artists, ${gallery.length} galleries, ${art.length} festival pictures`;
if (process.argv.includes('--check')) {
  let cur = ''; try { cur = readFileSync(OUT, 'utf8'); } catch {}
  if (cur !== html) { console.error('✗ photo-credits.html is stale: node scripts/gen-photo-credits.mjs'); process.exit(1); }
  console.log(`✓ photo credits: page matches the ledgers (${n})`);
} else { writeFileSync(OUT, html); console.log(`[photo-credits] ${n}`); }
