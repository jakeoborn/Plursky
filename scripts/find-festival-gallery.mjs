#!/usr/bin/env node
// Festival photo galleries from Wikimedia Commons (Jacob 2026-12-11: "Need a
// photo for every festival ideally a gallery").
//
// WHERE A PHOTO MAY COME FROM. Only Wikimedia Commons, only under a license
// the artist-photo ledger already admits (CC0, public domain, CC BY, CC BY-SA:
// mapLicense in find-commons-photos.mjs), only a file whose page carries no
// deletion, permission or dispute flag (commonsFlag), and only with an author
// credit that fits one line (cleanAuthor). Openly licensed photos may appear
// on the public /f/ pages, unlike festival-art/ (official site art whose reuse
// was never granted). Never generated art.
//
// TWO STEPS, with a person between them:
//   --collect   reads data/festival-gallery/sources.json (Commons categories
//               and title phrases per festival series), keeps the files that
//               pass the rules above and are photos of a usable size, and
//               writes data/festival-gallery/candidates.json (git-ignored:
//               3+ MB of Commons metadata; rerun --collect before --build).
//   --build     reads data/festival-gallery/review.json, the picks a person
//               made by LOOKING at the candidates (an off-topic photo, a
//               poster, a stranger's portrait never ships because a rule let it
//               through), downloads each pick at 1280 px, writes
//               festival-gallery/<series>/<n>.webp (960 px, under 140 KiB)
//               and data/festival-gallery.js. Also read the file description:
//               an uploader credited with someone else's photo is dropped
//               (Mysteryland 2018 aerial, 2026-12-13).
//
// Usage: node scripts/find-festival-gallery.mjs --collect [--only a,b]
//        node scripts/find-festival-gallery.mjs --build
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { mapLicense, commonsFlag, cleanAuthor } from './find-commons-photos.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const UA = 'FestivalGalleryBot/1.0 (openly licensed festival photos; low rate)';
const API = 'https://commons.wikimedia.org/w/api.php';
const SRC = join(ROOT, 'data/festival-gallery/sources.json');
const CAND = join(ROOT, 'data/festival-gallery/candidates.json');
const REVIEW = join(ROOT, 'data/festival-gallery/review.json');
const OUT_JS = join(ROOT, 'data/festival-gallery.js');
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function api(params) {
  const q = new URLSearchParams({ format: 'json', maxlag: '5', ...params });
  for (let i = 0; i < 6; i++) {
    const r = await fetch(`${API}?${q}`, { headers: { 'User-Agent': UA } });
    const t = await r.text();
    try { const j = JSON.parse(t); if (!j.error) return j; } catch {}
    await sleep(2500 * (i + 1));
  }
  throw new Error(`Commons API kept failing: ${q}`);
}

async function catFiles(cat, depth = 1) {
  const files = new Set();
  let cont = {};
  for (let n = 0; n < 10; n++) {
    const j = await api({ action: 'query', list: 'categorymembers', cmtitle: `Category:${cat}`, cmtype: 'file|subcat', cmlimit: '500', ...cont });
    for (const m of j.query?.categorymembers || []) {
      if (m.ns === 6) files.add(m.title);
      else if (m.ns === 14 && depth > 0) for (const f of await catFiles(m.title.replace(/^Category:/, ''), depth - 1)) files.add(f);
    }
    if (!j.continue) break; cont = j.continue; await sleep(300);
  }
  return files;
}
async function searchFiles(phrase) {
  const j = await api({ action: 'query', list: 'search', srnamespace: '6', srlimit: '100', srsearch: `intitle:"${phrase}"` });
  return new Set((j.query?.search || []).map(s => s.title));
}
const text = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim();

async function details(titles) {
  const out = [];
  for (let i = 0; i < titles.length; i += 40) {
    const j = await api({ action: 'query', titles: titles.slice(i, i + 40).join('|'), prop: 'imageinfo|templates|categories', iiprop: 'url|size|mime|extmetadata', iiurlwidth: '1280', tllimit: 'max', cllimit: 'max' });
    for (const p of Object.values(j.query?.pages || {})) out.push(p);
    await sleep(400);
  }
  return out;
}

function judge(p) {
  const ii = (p.imageinfo || [])[0];
  if (!ii) return { skip: 'no-imageinfo' };
  if (ii.mime !== 'image/jpeg') return { skip: `mime ${ii.mime}` };
  if (ii.width < 1000) return { skip: `small ${ii.width}px` };
  if (ii.height / ii.width > 1.35) return { skip: 'tall portrait' };
  const flag = commonsFlag(p); if (flag) return { skip: flag.reason };
  const md = ii.extmetadata || {};
  const lic = mapLicense(md.LicenseShortName?.value);
  if (!lic) return { skip: `license ${md.LicenseShortName?.value || 'none'}` };
  const author = cleanAuthor(md.Artist?.value);
  if (!author) return { skip: 'author' };
  return {
    title: p.title, sourceUrl: ii.descriptionurl, thumb: ii.thumburl, width: ii.width, height: ii.height,
    author, license: lic.license, licenseUrl: lic.licenseUrl,
    description: text(md.ImageDescription?.value).slice(0, 220), date: text(md.DateTimeOriginal?.value).slice(0, 10),
  };
}

async function collect(only) {
  const src = JSON.parse(readFileSync(SRC, 'utf8'));
  const prev = existsSync(CAND) ? JSON.parse(readFileSync(CAND, 'utf8')) : {};
  for (const [series, s] of Object.entries(src)) {
    if (series.startsWith('_') || (only && !only.includes(series))) continue;
    const titles = new Set();
    for (const c of s.cats || []) for (const t of await catFiles(c)) titles.add(t);
    for (const ph of s.search || []) for (const t of await searchFiles(ph)) titles.add(t);
    const ds = await details([...titles]);
    const keep = [], skips = {};
    for (const p of ds) { const r = judge(p); if (r.skip) skips[r.skip.split(' ')[0]] = (skips[r.skip.split(' ')[0]] || 0) + 1; else keep.push(r); }
    prev[series] = { found: titles.size, kept: keep, skips };
    console.log(`${series}: ${titles.size} files, ${keep.length} kept ${JSON.stringify(skips)}`);
    writeFileSync(CAND, JSON.stringify(prev, null, 1) + '\n');
  }
}

// A plain description from the Commons file name, used when review.json
// gives no alt: "File:Tomorrowland 2018 mainstage.jpg" -> "Tomorrowland 2018 mainstage".
export function altFromTitle(title) {
  return title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '').replace(/_/g, ' ')
    .replace(/\s*\((?:\d{6,}|[^)]*nomad|unsplash|cropped)\)/gi, '').replace(/[-\s]+\d{1,4}$/, '')
    .replace(/\s+/g, ' ').trim();
}
// Only a file name that reads as a description becomes alt text; short or
// run-together names ("Forest", "EDCMX22(3)") are left empty and the UI says
// "<festival> photo n of N" instead.
function altFor(title) {
  const a = altFromTitle(title);
  return a.split(' ').length >= 3 && !/\(\d\)$/.test(a) ? a : '';
}

async function build() {
  const review = JSON.parse(readFileSync(REVIEW, 'utf8'));
  const cand = JSON.parse(readFileSync(CAND, 'utf8'));
  const ledger = {};
  for (const [series, picks] of Object.entries(review)) {
    if (series.startsWith('_') || !Array.isArray(picks) || !picks.length) continue;
    const dir = join(ROOT, 'festival-gallery', series);
    rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
    ledger[series] = [];
    for (const [i, pick] of picks.entries()) {
      const title = typeof pick === 'string' ? pick : pick.title;
      const c = Object.values(cand).flatMap(x => x.kept).find(k => k.title === title);
      if (!c) throw new Error(`${series}: ${title} is not a collected candidate`);
      const tmp = join('/tmp', `fg-${series}-${i}.jpg`);
      const r = await fetch(c.thumb, { headers: { 'User-Agent': UA } });
      if (!r.ok) throw new Error(`${series}: download ${r.status} ${c.thumb}`);
      writeFileSync(tmp, Buffer.from(await r.arrayBuffer()));
      const file = `festival-gallery/${series}/${i + 1}.webp`;
      execFileSync('python3', ['-I', join(ROOT, 'scripts/lib/gallery-webp.py'), tmp, join(ROOT, file)]);
      const [w, h] = execFileSync('python3', ['-I', '-c', 'import sys;from PIL import Image;im=Image.open(sys.argv[1]);print(im.width,im.height)', join(ROOT, file)]).toString().trim().split(' ').map(Number);
      ledger[series].push({ file, width: w, height: h, alt: (typeof pick === 'object' && pick.alt) || altFor(title), author: c.author, license: c.license, licenseUrl: c.licenseUrl, sourcePage: c.sourceUrl, changes: 'Resized' });
      await sleep(500);
    }
    console.log(`${series}: ${ledger[series].length} photos`);
  }
  const body = `// Festival photo galleries: openly licensed photos from Wikimedia Commons,
// picked by eye (data/festival-gallery/review.json) and written by
// scripts/find-festival-gallery.mjs --build. Keyed by festival series (the
// registry id without its year). Every photo carries its author, license and
// Commons page; shown with PhotoCredit in the app and on /f/ pages.
// Gate: scripts/test-festival-gallery.mjs.
window.PLURSKY_FESTIVAL_GALLERY = Object.freeze(${JSON.stringify(ledger, null, 1)});
`;
  writeFileSync(OUT_JS, body);
}

const args = process.argv.slice(2);
const onlyIdx = args.indexOf('--only');
const only = onlyIdx >= 0 ? args[onlyIdx + 1].split(',') : null;
if (args.includes('--collect')) await collect(only);
else if (args.includes('--build')) await build();
else { console.log('usage: --collect [--only a,b] | --build'); process.exit(1); }
