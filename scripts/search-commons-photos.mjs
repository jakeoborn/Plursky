#!/usr/bin/env node
// Second pass for acts the Wikidata match (find-commons-photos.mjs) leaves
// without a photo: search Wikimedia Commons' own files for the act's name.
// A name in a caption proves little, so nothing here is automatic:
//   --collect <names.json>   list each act's candidate files (reads only)
//   --shortlist <names.json> the same, plus small previews of the likeliest files,
//                            for a person to look at (kept out of the repo)
//   --thumbs  <picks.json>   fetch the shortlisted files, to be looked at
//   --add     <picks.json>   add the ones a person confirmed to the ledger
// Every file keeps the ledger's rules: an admitted license, a usable credit,
// no deletion or permission flag on its Commons page, not a logo. Quality rules:
// scripts/lib/photo-quality.mjs.
//
//   names.json  [{ "key", "name", "q" }]   q = the words to search for, or with
//               "file": a Commons file of the act: its categories named after the
//               act are read instead, which spares Commons' (often busy) search
//   picks.json  [{ "key", "name", "title" }]  title = "File:…", one or more per act;
//               "crop": [left, top, width, height] as fractions keeps that part
//   --offset N --limit N   a slice of the list   --out <path>   where to write
//   --minutes N   stop collecting after N minutes and save (240)
// Wikimedia allows about ten requests a minute, so this runs in GitHub Actions
// (.github/workflows/commons-photos.yml, args starting `search`).
import { readFileSync, writeFileSync, mkdirSync, unlinkSync, rmSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import '../data/artist-key.js';
import { validatePhoto } from './lib/artist-photo-ledger.mjs';
import { WIDTH, isRejected, bigEnough, toWebp } from './lib/photo-quality.mjs';
import { api, wmFetch, flagPages, commonsFlag, mapLicense, cleanAuthor, COMMONS } from './find-commons-photos.mjs';

const { artistKey } = globalThis.PlurskyArtistKey;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LEDGER = join(ROOT, 'data/artist-photos/ledger.json');
const text = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&[a-z]+;|&#\d+;/gi, ' ').replace(/\s+/g, ' ').trim();
const squash = s => ` ${String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ø/g, 'o').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

// One Commons page as a candidate for an act, or null when the ledger could
// not take it or the act's whole name is nowhere on it.
export function candidate(q, page) {
  const ii = page.imageinfo?.[0], md = ii?.extmetadata || {};
  if (!ii || !/^image\/(jpeg|png|webp|tiff)$/.test(ii.mime || '') || !bigEnough(ii.width, ii.height) || isRejected(page.title)) return null;
  const lic = mapLicense(md.LicenseShortName?.value), author = cleanAuthor(md.Artist?.value);
  if (!lic || !author) return null;
  const title = page.title, desc = text(md.ImageDescription?.value).slice(0, 300), cats = String(md.Categories?.value || '').split('|');
  const name = squash(q), at = [title.replace(/^File:/, '').replace(/\.\w+$/, ''), desc, ...cats].map(squash);
  const where = at[0].includes(name) ? 'title' : at[1].includes(name) ? 'text' : at.slice(2).some(c => c.includes(name)) ? 'category' : null;
  if (!where) return null;
  return { title, where, desc, cats: cats.filter(c => !/^(CC-|Self-pub|Files? |Flickr|Uploaded|Pages |Taken with|Images? |Photographs? (by|taken))/i.test(c)).slice(0, 8), date: text(md.DateTimeOriginal?.value).slice(0, 20), license: lic.license, author, w: ii.width, h: ii.height };
}

const fileInfo = (titles, width = WIDTH) => api(COMMONS, { action: 'query', titles: titles.join('|'), prop: 'imageinfo', iiprop: 'url|extmetadata|mime|size', iiurlwidth: String(width) });

const DETAILS = { prop: 'imageinfo', iiprop: 'extmetadata|mime|size', iiextmetadatalanguage: 'en', iiextmetadatafilter: 'LicenseShortName|Artist|ImageDescription|Categories|DateTimeOriginal' };
// The categories named after the act that its known file sits in.
async function categoriesOf(rows) {
  const by = new Map(rows.map(r => [r.key, []])), files = rows.filter(r => r.file);
  for (let i = 0; i < files.length; i += 50) {
    const part = files.slice(i, i + 50), q = { action: 'query', titles: [...new Set(part.map(r => 'File:' + r.file))].join('|'), prop: 'categories', cllimit: '500', clshow: '!hidden' };
    for (let cont = {}; cont;) {
      const j = await api(COMMONS, { ...q, ...cont });
      for (const p of Object.values(j.query?.pages || {})) for (const r of part) if ('File:' + r.file === p.title)
        by.get(r.key).push(...(p.categories || []).map(c => c.title).filter(c => squash(c.replace(/^Category:/, '')).includes(squash(r.q))));
      cont = j.continue || null;
    }
  }
  return by;
}
// Every file in those categories and in up to six of their own named after the act.
async function filesIn(q, cats) {
  const pages = new Map(), todo = [...new Set(cats)], seen = new Set();
  while (todo.length && seen.size < 7) {
    const cat = todo.shift();
    if (seen.has(cat)) continue;
    seen.add(cat);
    const j = await api(COMMONS, { action: 'query', generator: 'categorymembers', gcmtitle: cat, gcmtype: 'file|subcat', gcmlimit: '100', gcmsort: 'timestamp', gcmdir: 'desc', ...DETAILS });
    let k = j;
    for (let n = 0; ; n++) {
      for (const p of Object.values(k.query?.pages || {})) {
        if (p.ns === 14) { if (squash(p.title).includes(squash(q))) todo.push(p.title); } else pages.set(p.title, { ...pages.get(p.title), ...p });
      }
      if (n > 3 || !k.continue || k.continue.gcmcontinue) break;
      k = await api(COMMONS, { action: 'query', generator: 'categorymembers', gcmtitle: cat, gcmtype: 'file|subcat', gcmlimit: '100', gcmsort: 'timestamp', gcmdir: 'desc', ...DETAILS, ...k.continue });
    }
  }
  return [...pages.values()];
}

// Which files to look at first: recent, close-up, sharp enough to fill a page.
export function likely(f, q) {
  const y = +(/(?:19|20)\d\d/.exec(f.date || '') || /20\d\d/.exec(f.title) || [2010])[0];
  const t = (f.title + ' ' + f.desc).toLowerCase(), r = f.h / f.w;
  return (y - 2010) * 0.35 + (f.where === 'title' ? 2 : 0) + (r > 1.1 && r < 1.7 ? 2 : 0) + (Math.min(f.w, f.h) >= 1500 ? 1 : 0)
    + (/portrait|cropped|crop\b|headshot|press|interview/.test(t) ? 2 : 0)
    - (/logo|stage|crowd|audience|fans|poster|setlist|sign|album|cover|festival ground|fireworks|screen/.test(t) ? 2 : 0)
    - (/\band\b|&| with /.test(f.title.toLowerCase().replace(q.toLowerCase(), '')) ? 1 : 0);
}
// At most two from one shoot, so that one bad night cannot fill the list.
export function shortlisted(files, q, n = 5) {
  const from = new Map();
  return [...files].sort((a, b) => likely(b, q) - likely(a, q)).filter(f => {
    const k = f.date.slice(0, 10) + '|' + f.author, seen = from.get(k) || 0;
    from.set(k, seen + 1);
    return seen < 2;
  }).slice(0, n);
}
async function preview(title, to) {
  const t = title.replace(/^File:/, '').replace(/ /g, '_'), h = createHash('md5').update(t).digest('hex'), e = encodeURIComponent(t);
  const res = await wmFetch(`https://upload.wikimedia.org/wikipedia/commons/thumb/${h[0]}/${h.slice(0, 2)}/${e}/500px-${e}${/\.tiff?$/i.test(t) ? '.jpg' : ''}`);
  writeFileSync(to, Buffer.from(await res.arrayBuffer()));
}
async function shortlist(rows, out, minutes) {
  const dir = dirname(out);
  mkdirSync(dir, { recursive: true });
  await collect(rows, out, minutes, async row => {
    row.shown = [];
    for (const f of shortlisted(row.files, row.q)) {
      const img = `${row.key}--${row.shown.length}.img`;
      try { await preview(f.title, join(dir, img)); row.shown.push({ title: f.title, img }); } catch (e) { console.log('no preview', f.title, e.message); }
    }
    row.total = row.files.length;
    row.files = row.files.filter(f => row.shown.some(x => x.title === f.title));
  });
}

async function collect(rows, out, minutes, each = async () => {}) {
  const found = [], stopAt = Date.now() + minutes * 60000;
  mkdirSync(dirname(out), { recursive: true });
  const cats = await categoriesOf(rows);
  for (const r of rows) {
    // A busy day must not cost the work done so far: stop in time to save it.
    if (Date.now() > stopAt) { console.log(`out of time after ${found.length} of ${rows.length}`); break; }
    if (r.file) {
      const pages = cats.get(r.key).length ? await filesIn(r.q, cats.get(r.key)) : [];
      found.push({ ...r, hits: pages.length, cats: cats.get(r.key).slice(0, 4), files: pages.map(p => candidate(r.q, p)).filter(Boolean) });
      await each(found.at(-1));
      if (found.length % 25 === 0) { console.log(`${found.length}/${rows.length}, ${found.filter(f => f.files.length).length} with candidates`); writeFileSync(out, JSON.stringify(found, null, 1) + '\n'); }
      continue;
    }
    // The file details of one search can come in several answers (the API's
    // `continue`), and a refused search says so in `error`, not in the status.
    const q = { action: 'query', generator: 'search', gsrsearch: `"${r.q.replace(/"/g, '')}" filetype:bitmap`, gsrnamespace: '6', gsrlimit: '50', ...DETAILS };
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
    await each(found.at(-1));
    if (found.length % 25 === 0) console.log(`${found.length}/${rows.length}, ${found.filter(f => f.files.length).length} with candidates`);
  }
  writeFileSync(out, JSON.stringify(found, null, 1) + '\n');
}

// The Wikimedia size whose cropped part still fills an artist page.
const cropWidth = ([, , w], full) => { const need = [1280, 1920, 3840].find(s => s * w >= WIDTH) || 3840; return Math.min(need, full); };
async function fetchThumb(title, page, to, crop) {
  // A picture smaller than the size asked for comes whole: Commons may answer
  // with another width than the one it names.
  const ii = page.imageinfo[0].thumbwidth >= page.imageinfo[0].width ? { ...page.imageinfo[0], thumburl: '', thumbwidth: 0, thumbheight: 0 } : page.imageinfo[0];
  const res = await wmFetch(ii.thumburl || ii.url), tmp = to + '.src';
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  toWebp(tmp, to, ii.thumbwidth || ii.width, ii.thumbheight || ii.height, crop);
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
    const [cw, ch] = p.crop ? p.crop.slice(2) : [1, 1], full = page.imageinfo[0];
    if (isRejected(p.title) || !bigEnough(full.width * cw, full.height * ch)) { console.log('refused:', p.name, p.title, 'turned down before, or too small'); continue; }
    const asset = `artist-photos/${artistKey(p.name)}.webp`;
    if (existsSync(join(ROOT, asset))) { console.log('file exists:', asset); continue; }
    try {
      const big = p.crop ? Object.values((await fileInfo([p.title], cropWidth(p.crop, full.width))).query.pages)[0] : page;
      await fetchThumb(p.title, big, join(ROOT, asset), p.crop);
    } catch (e) { rmSync(join(ROOT, asset), { force: true }); console.log('failed', p.title, e.message); continue; }
    const row = { artist: p.name, author, source: 'commons', ...lic,
      sourceUrl: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p.title.replace(/^File:/, '').replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%28/g, '(').replace(/%29/g, ')'),
      reviewedBy: "Commons pipeline: chosen by eye from the act's Commons files", reviewedAt: new Date().toISOString(), allowExport: false, asset,
      sha256: createHash('sha256').update(readFileSync(join(ROOT, asset))).digest('hex'),
      changes: `${p.crop ? 'Cropped from the original, resized' : `Wikimedia ${WIDTH}px thumbnail`}, converted to WebP. Display may crop and overlay.`, online: true };
    try { validatePhoto(row, ROOT); } catch (e) { unlinkSync(join(ROOT, asset)); console.log('refused:', p.name, e.message); continue; }
    ledger.push(row); have.add(artistKey(p.name));
  }
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const a = {}, argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 2) {
    const k = argv[i].replace(/^--/, '');
    if (!['collect', 'shortlist', 'thumbs', 'add', 'offset', 'limit', 'out', 'minutes'].includes(k) || argv[i + 1] === undefined) throw new Error('unknown or empty option ' + argv[i]);
    a[k] = argv[i + 1];
  }
  const file = a.collect || a.shortlist || a.thumbs || a.add;
  if (!file || (!a.add && !a.out)) throw new Error('pass --collect, --shortlist, --thumbs (all with --out) or --add');
  const rows = JSON.parse(readFileSync(join(ROOT, file), 'utf8')).slice(+a.offset || 0, a.limit ? (+a.offset || 0) + +a.limit : undefined);
  await (a.collect ? collect(rows, join(ROOT, a.out), +a.minutes || 240) : a.shortlist ? shortlist(rows, join(ROOT, a.out), +a.minutes || 240) : a.thumbs ? thumbs(rows, join(ROOT, a.out)) : add(rows));
}
