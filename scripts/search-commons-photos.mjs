#!/usr/bin/env node
// Second pass for acts the Wikidata match (find-commons-photos.mjs) leaves
// without a photo: search Wikimedia Commons' own files for the act's name.
// A name in a caption proves little, so nothing here is automatic:
//   --collect <names.json>   list each act's candidate files (reads only)
//   --thumbs  <picks.json>   fetch the shortlisted files, to be looked at
//   --add     <picks.json>   add the ones a person confirmed to the ledger
// Every file keeps the ledger's rules: an admitted license, a usable credit,
// no deletion or permission flag on its Commons page, not a logo.
//
//   names.json  [{ "key", "name", "q" }]   q = the words to search for
//   picks.json  [{ "key", "name", "title" }]  title = "File:…", one or more per act
//   --offset N --limit N   a slice of the list   --out <path>   where to write
//   --minutes N   stop collecting after N minutes and save (240)
// Wikimedia allows about ten requests a minute, so this runs in GitHub Actions
// (.github/workflows/commons-photos.yml, args starting `search`).
import { readFileSync, writeFileSync, mkdirSync, unlinkSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../data/artist-key.js';
import { validatePhoto } from './lib/artist-photo-ledger.mjs';
import { api, wmFetch, flagPages, commonsFlag, mapLicense, cleanAuthor, COMMONS } from './find-commons-photos.mjs';

const { artistKey } = globalThis.PlurskyArtistKey;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LEDGER = join(ROOT, 'data/artist-photos/ledger.json');
const WIDTH = 500;
const text = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim();
const squash = s => ` ${String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

// One Commons page as a candidate for an act, or null when the ledger could
// not take it or the act's whole name is nowhere on it.
export function candidate(q, page) {
  const ii = page.imageinfo?.[0], md = ii?.extmetadata || {};
  if (!ii || !/^image\/(jpeg|png|webp|tiff)$/.test(ii.mime || '') || Math.min(ii.width, ii.height) < 200) return null;
  const lic = mapLicense(md.LicenseShortName?.value), author = cleanAuthor(md.Artist?.value);
  if (!lic || !author) return null;
  const title = page.title, desc = text(md.ImageDescription?.value).slice(0, 300), cats = String(md.Categories?.value || '').split('|');
  const name = squash(q), at = [title.replace(/^File:/, '').replace(/\.\w+$/, ''), desc, ...cats].map(squash);
  const where = at[0].includes(name) ? 'title' : at[1].includes(name) ? 'text' : at.slice(2).some(c => c.includes(name)) ? 'category' : null;
  if (!where) return null;
  return { title, where, desc, cats: cats.filter(c => !/^(CC-|Self-pub|Files? |Flickr|Uploaded|Pages |Taken with|Images? |Photographs? (by|taken))/i.test(c)).slice(0, 8), date: text(md.DateTimeOriginal?.value).slice(0, 20), license: lic.license, author, w: ii.width, h: ii.height };
}

const fileInfo = titles => api(COMMONS, { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(WIDTH) });

async function collect(rows, out, minutes) {
  const found = [], stopAt = Date.now() + minutes * 60000;
  mkdirSync(dirname(out), { recursive: true });
  for (const r of rows) {
    // A busy day must not cost the work done so far: stop in time to save it.
    if (Date.now() > stopAt) { console.log(`out of time after ${found.length} of ${rows.length}`); break; }
    // The file details of one search can come in several answers (the API's
    // `continue`), and a refused search says so in `error`, not in the status.
    const q = { action: 'query', generator: 'search', gsrsearch: `"${r.q.replace(/"/g, '')}" filetype:bitmap`, gsrnamespace: '6', gsrlimit: '50',
      prop: 'imageinfo', iiprop: 'extmetadata|mime|size', iiextmetadatalanguage: 'en', iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription|Categories|DateTimeOriginal' };
    const byTitle = new Map();
    let cont = {}, problem = null;
    for (let n = 0; n < 5 && cont; n++) {
      let j = await api(COMMONS, { ...q, ...cont });
      // The search answers "too busy" to many requests: wait and ask again.
      for (let t = 1; t <= 4 && /too-busy|ratelimited|timed-?out/.test(j.error?.code || ''); t++) {
        await new Promise(done => setTimeout(done, Math.min(60, 10 * t) * 1000));
        j = await api(COMMONS, { ...q, ...cont });
      }
      if (j.error || j.warnings) problem = JSON.stringify(j.error || j.warnings).slice(0, 200);
      for (const p of Object.values(j.query?.pages || {})) byTitle.set(p.title, { ...byTitle.get(p.title), ...p });
      cont = j.continue && !j.continue.gsroffset ? j.continue : null;
    }
    if (problem) console.log(`${r.q}: ${problem}`);
    const pages = [...byTitle.values()].sort((x, y) => x.index - y.index);
    const files = pages.map(p => candidate(r.q, p)).filter(Boolean);
    found.push({ ...r, hits: pages.length, ...(problem ? { problem } : {}), files });
    if (found.length % 25 === 0) console.log(`${found.length}/${rows.length}, ${found.filter(f => f.files.length).length} with candidates`);
  }
  writeFileSync(out, JSON.stringify(found, null, 1) + '\n');
}

async function fetchThumb(title, page, to) {
  const res = await wmFetch(page.imageinfo[0].thumburl || page.imageinfo[0].url);
  const tmp = to + '.src';
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  try { execFileSync('cwebp', ['-quiet', '-q', '78', '-metadata', 'none', tmp, '-o', to]); } finally { unlinkSync(tmp); }
}
async function pagesOf(titles) {
  const all = new Map();
  for (let i = 0; i < titles.length; i += 50) for (const p of Object.values((await fileInfo(titles.slice(i, i + 50))).query?.pages || {})) all.set(p.title, p);
  return all;
}

async function thumbs(picks, out) {
  mkdirSync(out, { recursive: true });
  const pages = await pagesOf([...new Set(picks.map(p => p.title))]), n = {};
  for (const p of picks) {
    const page = pages.get(p.title), i = n[p.key] = (n[p.key] || 0) + 1;
    if (!page?.imageinfo) { console.log('missing', p.title); continue; }
    try { await fetchThumb(p.title, page, join(out, `${p.key}--${i}.webp`)); } catch (e) { console.log('failed', p.title, e.message); }
  }
  writeFileSync(join(out, 'picks.json'), JSON.stringify(picks) + '\n');
}

// An unread page is not a clean one: Commons may be asking to delete the file.
export const addFlag = page => page ? commonsFlag(page) : { reason: 'commons-flags-unread', detail: 'run it again' };

async function add(picks) {
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')), have = new Set(ledger.map(r => artistKey(r.artist)));
  const titles = picks.map(p => p.title), pages = await pagesOf(titles), flags = await flagPages(titles);
  for (const p of picks) {
    if (have.has(artistKey(p.name))) { console.log('already has a photo:', p.name); continue; }
    const page = pages.get(p.title), md = page?.imageinfo?.[0]?.extmetadata || {};
    const lic = mapLicense(md.LicenseShortName?.value), author = cleanAuthor(md.Artist?.value), flag = addFlag(flags.get(p.title.replace(/^File:/, '')));
    if (!lic || !author || flag) { console.log('refused:', p.name, p.title, flag ? `${flag.reason} ${flag.detail}` : 'license or credit'); continue; }
    const asset = `artist-photos/${artistKey(p.name)}.webp`;
    if (existsSync(join(ROOT, asset))) { console.log('file exists:', asset); continue; }
    try { await fetchThumb(p.title, page, join(ROOT, asset)); } catch (e) { console.log('failed', p.title, e.message); continue; }
    const row = { artist: p.name, author, source: 'commons', ...lic,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p.title.replace(/^File:/, '').replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')'),
      reviewedBy: "Commons pipeline: chosen by eye from the act's Commons files", reviewedAt: new Date().toISOString(), allowExport: false, asset,
      sha256: createHash('sha256').update(readFileSync(join(ROOT, asset))).digest('hex'),
      changes: `Wikimedia ${WIDTH}px thumbnail, converted to WebP. Display may crop and overlay.`, online: true };
    try { validatePhoto(row, ROOT); } catch (e) { unlinkSync(join(ROOT, asset)); console.log('refused:', p.name, e.message); continue; }
    ledger.push(row); have.add(artistKey(p.name));
  }
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = {}, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, '');
    if (!['collect', 'thumbs', 'add', 'offset', 'limit', 'out', 'minutes'].includes(k) || argv[i + 1] === undefined) throw new Error('unknown or empty option ' + argv[i]);
    a[k] = argv[i + 1];
  }
  const file = a.collect || a.thumbs || a.add;
  if (!file || (!a.add && !a.out)) throw new Error('pass --collect, --thumbs (both with --out) or --add');
  const rows = JSON.parse(readFileSync(join(ROOT, file), 'utf8')).slice(+a.offset || 0, a.limit ? (+a.offset || 0) + +a.limit : undefined);
  await (a.collect ? collect(rows, join(ROOT, a.out), +a.minutes || 240) : a.thumbs ? thumbs(rows, join(ROOT, a.out)) : add(rows));
}
