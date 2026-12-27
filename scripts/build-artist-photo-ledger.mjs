import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateLedger } from './lib/artist-photo-ledger.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const ledger = validateLedger(JSON.parse(readFileSync(new URL('../data/artist-photos/ledger.json', import.meta.url))), root);
// The app downloads this file on every first visit, so it carries only what a
// screen shows. The receipts (hash, review time, Wikidata item) stay in ledger.json.
const shown = ({ sha256, reviewedAt, wikidata, ...row }) => row;
const output = 'window.PLURSKY_ARTIST_PHOTOS = {\n' + Object.entries(ledger)
  .map(([key, row]) => JSON.stringify(key) + ':' + JSON.stringify(shown(row))).join(',\n') + '\n};\n';
const target = new URL('../data/artist-photos.js', import.meta.url);
if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== output) throw new Error('Artist photo runtime ledger is stale');
} else writeFileSync(target, output);
console.log('Artist photo ledger: ' + Object.keys(ledger).length + ' reviewed assets');
