import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateLedger, smallPhotos } from './lib/artist-photo-ledger.mjs';
const { artistKey } = globalThis.PlurskyArtistKey;
const root = fileURLToPath(new URL('../', import.meta.url));
const ledger = validateLedger(JSON.parse(readFileSync(new URL('../data/artist-photos/ledger.json', import.meta.url))), root);
// An act that got a good photo needs its small one no more.
const smallFile = new URL('../data/artist-photos/small.json', import.meta.url);
let smallRows = JSON.parse(readFileSync(smallFile));
if (!process.argv.includes('--check')) {
  const keep = smallRows.filter(r => !ledger[artistKey(r.artist)]);
  for (const r of smallRows) if (!keep.includes(r) && existsSync(new URL('../' + r.asset, import.meta.url))) rmSync(new URL('../' + r.asset, import.meta.url));
  if (keep.length < smallRows.length) writeFileSync(smallFile, '[\n' + keep.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  smallRows = keep;
}
const small = smallPhotos(smallRows, ledger, root);
// The app downloads this file on every first visit, so it carries only what a
// screen shows. The receipts (hash, review time, Wikidata item) stay in ledger.json.
const shown = ({ sha256, reviewedAt, wikidata, ...row }) => row;
const output = 'window.PLURSKY_ARTIST_PHOTOS = {\n' + Object.entries(ledger)
  .map(([key, row]) => JSON.stringify(key) + ':' + JSON.stringify(shown(row))).join(',\n') + '\n};\n'
  // Photos too weak to show big, kept as 160 px squares for the small circles in lists
  // (the owner's choice, Dec 30 2026). Their credits are on photo-credits.html.
  + 'window.PLURSKY_SMALL_PHOTOS = ' + JSON.stringify(Object.keys(small).join(' ')) + ';\n';
const target = new URL('../data/artist-photos.js', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== output) throw new Error('Artist photo runtime ledger is stale');
} else writeFileSync(target, output);
console.log('Artist photo ledger: ' + Object.keys(ledger).length + ' reviewed assets, ' + Object.keys(small).length + ' for small circles only');
