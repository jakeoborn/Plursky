#!/usr/bin/env node
// Fetch a sharper copy of every ledger photo that was saved small (500 px wide
// until Dec 2026) while its original on Wikimedia Commons is larger. The picture
// is the same file, so the credit, license and face box stay as they are.
//   node scripts/sharpen-artist-photos.mjs [--minutes N] [--limit N]
// Runs in Actions (commons-photos.yml, args `sharpen --minutes 300`): Wikimedia
// allows about ten requests a minute. It saves as it goes and can be run again.
// Originals too small to fill an artist page are listed at the end; the photo is
// dropped by adding its file to data/artist-photos/rejected.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { api, wmFetch, COMMONS } from './find-commons-photos.mjs';
import { WIDTH, fileName, toWebp, webpSize } from './lib/photo-quality.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url)), LEDGER = join(ROOT, 'data/artist-photos/ledger.json');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; };
const stopAt = Date.now() + arg('minutes', 300) * 60000;
const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
const save = () => writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
// A photo cut to one part of the original stays: the whole original would undo the cut.
const cut = r => /^Cropped from the original/.test(r.changes || '');
const small = ledger.filter(r => r.source === 'commons' && !cut(r) && r.asset.endsWith('.webp') && webpSize(readFileSync(join(ROOT, r.asset)))[0] < 790).slice(0, arg('limit', Infinity));
console.log(`${small.length} photos under 790 px wide`);
let done = 0, failed = 0; const originalsTooSmall = [];
for (let i = 0; i < small.length && Date.now() < stopAt; i += 50) {
  const part = small.slice(i, i + 50), info = new Map();
  const j = await api(COMMONS, { action: 'query', titles: part.map(r => 'File:' + fileName(r.sourceUrl)).join('|'), prop: 'imageinfo', iiprop: 'url|size', iiurlwidth: String(WIDTH) });
  for (const p of Object.values(j.query?.pages || {})) info.set(fileName(p.title), p.imageinfo?.[0]);
  for (const r of part) {
    if (Date.now() > stopAt) break;
    const ii = info.get(fileName(r.sourceUrl)), file = join(ROOT, r.asset);
    if (!ii) { failed++; console.log('no file:', r.artist, r.sourceUrl); continue; }
    if (ii.width < 640 || Math.min(ii.width, ii.height) < 500) originalsTooSmall.push([r.artist, ii.width, ii.height]);
    if (ii.width <= webpSize(readFileSync(file))[0] + 60) continue;
    try {
      const res = await wmFetch(ii.width > WIDTH ? ii.thumburl : ii.url);
      writeFileSync(file + '.src', Buffer.from(await res.arrayBuffer()));
      toWebp(file + '.src', file, Math.min(ii.width, WIDTH), Math.round(ii.height * Math.min(1, WIDTH / ii.width)));
    } catch (e) { failed++; console.log('failed:', r.artist, String(e.message).slice(0, 160)); continue; }
    r.sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
    r.changes = `Wikimedia ${WIDTH}px thumbnail, resized and converted to WebP. Display may crop and overlay.`;
    done++;
  }
  save(); console.log(`${Math.min(i + 50, small.length)}/${small.length}: ${done} sharper, ${failed} failed`);
}
save();
console.log('originals too small:', JSON.stringify(originalsTooSmall));
