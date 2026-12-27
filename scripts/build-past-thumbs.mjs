#!/usr/bin/env node
// Small photos for the tiles on /past/: past-photos/<festival>.webp, 480 px
// wide, one per festival series that has a photo of its own.
//
//   node scripts/build-past-thumbs.mjs     write any that are missing (needs Chrome)
//
// Source, in order: the festival's first gallery photo (openly licensed, the
// same one the app's archive uses), else its card photo. Never key art or a
// logo. Credits are the source photo's own row on photo-credits.html.
// Gate: scripts/test-past-pages.mjs.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { pastPhotoSource } from './lib/past-photos.mjs';

const ROOT = process.cwd(), OUT = path.join(ROOT, 'past-photos');
const series = [...new Set(JSON.parse(readFileSync(path.join(ROOT, 'data/historical/index.json'), 'utf8')).editions.map(e => e.festivalId))];
mkdirSync(OUT, { recursive: true });
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage();
let made = 0;
for (const fid of series) {
  const src = pastPhotoSource(ROOT, fid), out = path.join(OUT, `${fid}.webp`);
  if (!src || existsSync(out)) continue;
  const data = await page.evaluate(async uri => {
    const img = new Image(); img.src = uri; await img.decode();
    const c = document.createElement('canvas'), k = Math.min(1, 480 / img.naturalWidth);
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/webp', .72).split(',')[1];
  }, `data:image/webp;base64,${readFileSync(path.join(ROOT, src)).toString('base64')}`);
  writeFileSync(out, Buffer.from(data, 'base64')); made++;
}
await browser.close();
console.log(`[past-thumbs] ${made} written, ${series.filter(f => !pastPhotoSource(ROOT, f)).length} festivals have no photo of their own`);
