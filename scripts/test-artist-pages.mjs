#!/usr/bin/env node
// Gate: the public /artists/ pages (SPEC-206 B) say what the data proves, and
// nothing the artist repository spec §6 rules out. Derived from the data here,
// not from the generator's own helpers.
//
//   - a page exists exactly for each key that is not under review and has a
//     timed set since 2026 or billings at two or more festival editions;
//   - every billing of that key is a row on its page, and every archived row
//     carries "as published", without a date;
//   - the page never says final, complete, confirmed, full schedule, every set
//     or all sets (the spec's one footnote is the exception);
//   - an image appears only for a ledger photo with a recorded licence, and
//     it links its row on photo-credits.html and has no line of its own;
//   - JSON-LD parses, with no sameAs (no links ledger yet) and no offers;
//   - sitemap-artists.xml lists exactly the pages billed at INDEX_MIN_EDITIONS
//     or more editions, every other page is noindex, follow, and robots.txt
//     points at the sitemap.
// Then each check meets a mutation, in memory, that it has to catch.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { INDEX_MIN_EDITIONS } from './lib/artist-pages.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIR = join(ROOT, 'artists');
const careers = JSON.parse(readFileSync(join(ROOT, 'data/artists/careers.json'), 'utf8'));
const ctx = { window: {} };
vm.runInNewContext(readFileSync(join(ROOT, 'data/artist-photos.js'), 'utf8'), ctx);
const PHOTO_ROWS = ctx.window.PLURSKY_ARTIST_PHOTOS || {};

let checks = 0, failed = 0;
const fail = m => { checks++; failed++; console.log(`  ✗  ${m}`); };
const ok = () => { checks++; };
if (!existsSync(DIR) || Object.keys(careers.artists).length < 1000) { console.log('  ✗  HARNESS DEAD: artists/ missing or careers.json is short'); process.exit(1); }

const FOOT = "Past schedules are shown as they were printed at the time. Each year's page lists where its times come from under Sources. They may differ from what was played on the night.";
const NEVER = /\b(final|complete|confirmed|official final)\b|full schedule|every set|all sets/i;
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const visible = h => decode(h.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

const FROM = 2026;   // the first live year, stated here and not read from the generator
const yearOf = r => careers.festivals[r[1]]?.year;
const timedIn = (k, y) => careers.artists[k].b.some(r => yearOf(r) === y && r[4]);
const newestOf = k => Math.max(0, ...careers.artists[k].b.map(yearOf).filter(y => y >= FROM));
const want = k => {
  const a = careers.artists[k];
  if (!a || a.pending) return false;
  return a.b.some(r => yearOf(r) >= FROM && r[4]) || new Set(a.b.map(r => r[1])).size >= 2;
};

// The links in the photo's own caption, as a browser reads them: the generator
// HTML-escapes each href ("&" becomes "&amp;"), so the check decodes before it
// compares (Codex, #785: a two-parameter source URL failed against the raw text).
const unescape = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// Counted here from the billings, not through the generator's own rule.
const listed = k => new Set(careers.artists[k].b.map(r => r[1])).size >= INDEX_MIN_EDITIONS;
const minsFrom = (x, y) => { const m = t => +t.slice(0, 2) * 60 + +t.slice(3); return (m(y) - m(x) + 1440) % 1440; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// No page says when we last looked at a source.
const CHECK_DATE = /(?:last (?:checked|updated)|(?:checked|read|confirmed|observed|as of)(?: on)? (?:\d{4}-\d{2}|[A-Z][a-z]{2,8} \d))/i;
function checkPage(k, html, PHOTOS = PHOTO_ROWS) {
  const out = [], a = careers.artists[k];
  if (!html.includes('<meta name="apple-itunes-app" content="app-id=6768888507, affiliate-data=pt=128699342&amp;ct=web-artist">')) out.push(`${k}: no Smart App Banner meta`);
  const robots = (html.match(/<meta name="robots" content="([^"]*)">/g) || []).join('');
  if (robots !== (listed(k) ? '' : '<meta name="robots" content="noindex, follow">')) out.push(`${k}: ${listed(k) ? 'enough editions to list, yet it carries' : 'below the index floor, yet its robots meta is'} ${robots || 'missing'}`);
  const rows = (html.match(/<ul class="sets">[\s\S]*?<\/ul>/g) || []).join('').match(/<li>/g) || [];
  if (rows.length !== a.b.length) out.push(`${k}: ${rows.length} set rows, the data holds ${a.b.length} billings`);
  const archived = a.b.filter(r => r[11] && careers.festivals[r[1]]?.year < 2026).length;
  const pub = (html.match(/class="pub">as published<\/span>/g) || []).length;
  if (pub !== archived) out.push(`${k}: ${pub} "as published" labels for ${archived} archived billings`);
  if (/ class="via"|clashfinder|fan-made|tryhumble/i.test(html)) out.push(`${k}: names a timetable's source, which belongs on the year's own page`);
  if (archived && !html.includes(FOOT.replace(/'/g, '&#39;')) && !html.includes(FOOT)) out.push(`${k}: archived billings without the snapshot footnote`);
  // Release titles and act names under Releases and background sit in <cite>:
  // "The Final Frontier" or "The Complete Works" is the title, not our claim.
  // test-artist-facts.mjs holds each one to data/artists/facts.json.
  html = html.replace(/<cite>[\s\S]*?<\/cite>/g, ' ').replace(/(<h2 id="music-h">[\s\S]*?)<a href="https:\/\/musicbrainz\.org[^>]*>[^<]*<\/a>/, '$1');
  const text = visible(html).replace(FOOT, '');
  // The alias note prints other billing names as the source printed them
  // ("The Final Elixir"), so the wording check skips it.
  const bad = visible(html.replace(/<p class="note">Also billed as [\s\S]*?<\/p>/, ' ')).replace(FOOT, '').match(NEVER);
  if (bad) out.push(`${k}: says "${bad[0]}"`);
  for (const r of a.b) { const f = careers.festivals[r[1]]; if (f && !text.includes(f.name)) { out.push(`${k}: ${f.name} billing not on the page`); break; } }
  const checkDate = CHECK_DATE.exec(visible(html));
  if (checkDate) out.push(`${k}: says when we checked ("${checkDate[0]}")`);
  const imgs = html.match(/<img [^>]*>/g) || [];
  const p = PHOTOS[k];
  if (imgs.length) {
    if (!(p && p.author && (p.source === 'official' ? p.publisher : p.license && p.licenseUrl))) out.push(`${k}: an image with no reviewed ledger row`);
    else if (!html.includes(`/${p.asset}`) || !html.includes(`href="/photo-credits.html#a-${k}"`)) out.push(`${k}: image without its photo credits link`);
    else if (html.includes(p.sourceUrl) || /<figure class="pic">(?:(?!<\/figure>)[\s\S])*<figcaption/.test(html)) out.push(`${k}: a credit line on the photo`);
  } else if (!/class="tile"/.test(html)) out.push(`${k}: neither a photo nor the letter tile`);
  const ldTypes = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)) {
    let d; try { d = JSON.parse(m[1]); } catch { out.push(`${k}: JSON-LD does not parse`); continue; }
    const s = JSON.stringify(d);
    ldTypes.push(d['@type']);
    if (/"@type":"[A-Za-z]*Event"|"event":/.test(s)) out.push(`${k}: event markup on an artist profile`);
    if (/"sameAs"/.test(s)) out.push(`${k}: sameAs with no links ledger`);
    if (/"offers"/.test(s)) out.push(`${k}: offers in JSON-LD`);
  }
  if (ldTypes.sort().join() !== 'BreadcrumbList,MusicGroup') out.push(`${k}: JSON-LD is ${ldTypes.join(', ') || 'missing'}, not one MusicGroup and one BreadcrumbList`);
  // Every billing row carries its day: a <time> whose datetime is the day it
  // prints, or plain text where the festival has not published the day.
  const rowsAll = [...html.matchAll(/<ul class="sets">([\s\S]*?)<\/ul>/g)].flatMap(m => m[1].match(/<li>[^\n]*/g) || []);
  for (const r of rowsAll) {
    if (/^<li><span class="tba">[^<]*\(day TBA\)<\/span>/.test(r)) continue;
    const t = r.match(/^<li><time datetime="(\d{4})-(\d\d)-(\d\d)">([^<]*)<\/time>/);
    if (!t || t[4] !== `${MON[+t[2] - 1]} ${+t[3]}, ${t[1]}`) { out.push(`${k}: a row with a known day and no matching <time datetime>: ${r.slice(0, 80)}`); break; }
  }
  // The artist's own name may hold one of these words (Sónar 2012 billed an act
  // named Clip), so it is taken out before the check.
  const own = (a.n || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const copy = own ? text.replace(new RegExp(own, 'gi'), ' ') : text;
  if (/people saw|you've seen|attended|\bclips?\b/i.test(copy)) out.push(`${k}: personal or popularity copy`);
  // The intro's edition count is a claim: it must equal the data's distinct past editions.
  const m = text.match(/is billed at (\d+) past festival editions? in Plursky's records/);
  if (m) {
    const pastN = new Set(a.b.filter(r => careers.festivals[r[1]]?.year < 2026).map(r => r[1])).size;
    if (+m[1] !== pastN) out.push(`${k}: intro says ${m[1]} past editions, the data holds ${pastN}`);
  }
  // A one-year span reads "in 2022", never "2022 to 2022".
  const span = text.match(/in Plursky's records, (\d{4}) to (\d{4})/);
  if (span && span[1] === span[2]) out.push(`${k}: intro reads "${span[1]} to ${span[2]}", a one-year range`);
  // "set times" is a promise, and it names its year: a title or heading may
  // make it only for a year with a timed row.
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const heads = [title, ...[...html.matchAll(/<h[12][^>]*>([^<]*)<\/h[12]>/g)].map(m => m[1])];
  for (const h of heads) {
    const ys = [...h.matchAll(/set times (20\d\d)|(20\d\d) set times/gi)].map(m => +(m[1] || m[2]));
    if ((h.match(/set times/gi) || []).length !== ys.length || ys.some(y => !timedIn(k, y))) out.push(`${k}: "${h}" says "set times" for a year with no timed set`);
  }
  // "right before" and "right after" name an act whose set on that stage, that
  // night, ends or starts within half an hour of this artist's, read here from
  // the billings.
  for (const li of html.match(/<li>[^\n]*class="near"[^\n]*/g) || []) {
    const day = (li.match(/<time datetime="([^"]*)"/) || [])[1];
    for (const part of (li.match(/class="near">Same stage: ([\s\S]*?)<\/span>/) || ['', ''])[1].split(/(?<=right before), /)) {
      const after = / right after$/.test(part), other = (part.match(/href="\/artists\/([^"/]+)\/"/) || [])[1];
      const good = other && a.b.some(r => r[2] === day && r[4] && r[5] && careers.artists[other].b.some(q => q[1] === r[1] && q[2] === day && q[3] === r[3] && q[4] && q[5] && q[0] !== r[0]
        && (after ? minsFrom(r[5], q[4]) : minsFrom(q[5], r[4])) <= 30));
      if (!good) out.push(`${k}: "${visible(part)}" on ${day} is not what the set times say`);
    }
  }
  // The title leads with the newest live year the artist is billed in.
  const newest = newestOf(k);
  if (newest && !title.replace(/ \+ 20\d\d set times/, '').includes(` ${newest}`)) out.push(`${k}: the title does not name ${newest}, the newest year billed`);
  return out;
}

// Coverage both ways.
const dirs = new Set(readdirSync(DIR, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name));
const expected = Object.keys(careers.artists).filter(want);
for (const k of expected) { if (!dirs.has(k)) fail(`${k}: qualifies but has no page`); else ok(); }
for (const k of dirs) { if (!want(k)) fail(`${k}: has a page but ${careers.artists[k]?.pending ? 'is under review' : 'does not meet the thin-content rule'}`); else ok(); }

let pages = 0, withPhoto = 0, withArchive = 0, untimedNew = 0;
for (const k of expected) {
  if (!dirs.has(k)) continue;
  const html = readFileSync(join(DIR, k, 'index.html'), 'utf8');
  pages++; if (newestOf(k) && !timedIn(k, newestOf(k))) untimedNew++; if (/<img /.test(html)) withPhoto++; if (/class="pub"/.test(html)) withArchive++;
  const probs = checkPage(k, html);
  if (probs.length) probs.slice(0, 3).forEach(fail); else ok();
}

const sm = existsSync(join(ROOT, 'sitemap-artists.xml')) ? readFileSync(join(ROOT, 'sitemap-artists.xml'), 'utf8') : '';
const locs = new Set([...sm.matchAll(/<loc>https:\/\/plursky\.com\/artists\/([^<]*)<\/loc>/g)].map(m => m[1].replace(/\/$/, '')));
const smWant = [...dirs].filter(d => careers.artists[d] && listed(d));
const smOk = locs.has('') && locs.size === smWant.length + 1 && smWant.every(d => locs.has(d));
if (!smOk) fail(`sitemap-artists.xml lists ${locs.size} URLs for ${smWant.length} pages at ${INDEX_MIN_EDITIONS}+ editions + the index`); else ok();
if (!/^Sitemap: https:\/\/plursky\.com\/sitemap-artists\.xml$/m.test(readFileSync(join(ROOT, 'robots.txt'), 'utf8'))) fail('robots.txt does not point at sitemap-artists.xml'); else ok();

// ── Mutations: each must be caught ──────────────────────────────────
const pick = f => expected.find(k => dirs.has(k) && f(k, readFileSync(join(DIR, k, 'index.html'), 'utf8')));
const archivedK = pick((k, h) => /class="pub"/.test(h) && careers.artists[k].b.length > 2);
const tileK = pick((k, h) => /class="tile"/.test(h));
const photoK = pick((k, h) => /<img /.test(h));
const pastOnlyK = pick((k, h) => /is billed at \d+ past festival edition/.test(h));
const thinK = pick(k => !listed(k)), listedK = pick(k => listed(k));
const untimedK = pick(k => newestOf(k) && !timedIn(k, newestOf(k)));
const twoYearK = pick(k => newestOf(k) > FROM && timedIn(k, FROM));
{ // A past set whose bill start is known says so, never "time TBA".
  const h = readFileSync(join(DIR, 'halsey', 'index.html'), 'utf8'), li = (h.match(/<li>[^\n]*Summerfest 2022[^\n]*/) || [''])[0];
  if (/on a bill from 7:30 PM/.test(li) && !/time TBA/.test(li)) ok(); else fail(`Halsey's Summerfest 2022 row does not say when the bill started: ${li}`);
}
{ // The look-back and the history say the same of one set, in every artist page.
  const bad = []; let seen = 0;
  for (const [k, { b: rows }] of Object.entries(careers.artists)) {
    const known = rows.filter(r => !r[4] && r[15] != null);
    if (!known.length || !existsSync(join(ROOT, 'artists', k, 'index.html'))) continue;
    const page = readFileSync(join(ROOT, 'artists', k, 'index.html'), 'utf8'), chips = page.match(/<span class="tm">[^<]*<\/span>/g) || [];
    const all = rows.filter(r => !r[4]);
    if (all.length === known.length && chips.length) { seen++; if (chips.some(c => /time TBA/.test(c))) bad.push(k); }
  }
  if (seen >= 5 && !bad.length) ok(); else fail(`the look-back says "time TBA" where the history knows more (${seen} pages checked): ${bad.slice(0, 5).join(', ')}`);
}
const untimedDayK = pick((k, h) => /<li><time datetime="[^"]*">[^\n]*billed, time TBA/.test(h));
const read = k => readFileSync(join(DIR, k, 'index.html'), 'utf8');
const mutants = [
  ['a page below the index floor without its noindex', thinK, h => h.replace(/<meta name="robots"[^>]*>\n/, '')],
  ['noindex on a page with enough editions', listedK, h => h.replace('<meta property="og:type"', '<meta name="robots" content="noindex, follow">\n<meta property="og:type"')],
  ['the Smart App Banner dropped', archivedK, h => h.replace(/<meta name="apple-itunes-app"[^>]*>\n/, '')],
  ['a dropped billing row', archivedK, h => h.replace(/\n      <li><time[^\n]*<\/li>/, '')],
  ['an archived row without its "as published" label', archivedK, h => h.replace(/ · <span class="pub">as published<\/span>/, '')],
  ['the word "confirmed"', archivedK, h => h.replace('</h1>', '</h1><p>Set times confirmed.</p>')],
  ['an image on a letter-tile artist', tileK, h => h.replace('<div class="tile"', '<img src="/x.webp" alt=""><div class="tile"')],
  ['a check date', photoK, h => h.replace('</h1>', '</h1><p>Set times from the official site, checked 2026-08-28.</p>')],
  ['a photo without its credits link', photoK, h => h.replace(/ · <a href="\/photo-credits[^\n]*?<\/a>/, '')],
  ['a credit line back on the photo', photoK, h => h.replace(/(<figure class="pic">.*?)<\/figure>/, '$1<figcaption>Photo: x</figcaption></figure>')],
  ['sameAs in JSON-LD', archivedK, h => h.replace('"@type": "MusicGroup",', '"@type": "MusicGroup", "sameAs": ["https://example.com"],')],
  ['event markup on a profile', archivedK, h => h.replace('"@type": "MusicGroup",', '"@type": "MusicGroup", "event": [{ "@type": "MusicEvent", "name": "x" }],')],
  ['the MusicGroup markup dropped', archivedK, h => h.replace(/<script type="application\/ld\+json">\s*\{[^}]*"MusicGroup"[\s\S]*?<\/script>/, '')],
  ['a known day with no datetime, untimed set', untimedDayK, h => h.replace(/<li><time datetime="[^"]*">([^<]*)<\/time>(?=[^\n]*billed, time TBA)/, '<li><span class="tba">$1</span>')],
  ['a blank date cell', archivedK, h => h.replace(/<li><time datetime="[^"]*">[^<]*<\/time>/, '<li><time datetime=""></time>')],
  ['a datetime that is not the day printed', archivedK, h => h.replace(/<li><time datetime="[^"]*">/, '<li><time datetime="2001-01-01">')],
  ['"set times" for a year with none', untimedK, h => h.replace(/<title>([^<]*?) (20\d\d) lineup:/, '<title>$1 set times $2:')],
  ['the acts before and after swapped', pick((k, h) => /right before, .*right after/.test(h)), h => h.replace(/Same stage: (.*?) right before, (.*?) right after/, 'Same stage: $2 right before, $1 right after')],
  ['a title that names an older year', twoYearK, h => h.replace(/<title>([^<]*?) 20\d\d lineup:/, `<title>$1 ${FROM} lineup:`)],
  ['a one-year range in the intro', pick((k, h) => /in Plursky's records, all in \d{4}/.test(h)), h => h.replace(/(<p class="intro">[^<]*in Plursky's records, )all in (\d{4})/, '$1$2 to $2')],
  ['an inflated edition count in the intro', pastOnlyK, h => h.replace(/(<p class="intro">[^<]*?is billed at )(\d+)( past festival edition)/, (x, p, n, q) => `${p}${+n + 1}${q}`)],
  ['popularity copy', archivedK, h => h.replace('</h1>', '</h1><p>1,204 people saw this set.</p>')],
];
let caught = 0;
for (const [label, k, mut] of mutants) {
  if (!k) { fail(`mutation "${label}": no fixture page`); continue; }
  const base = read(k), m = mut(base);
  if (m === base) { fail(`mutation "${label}" did not land on ${k}`); continue; }
  if (checkPage(k, m).length) { caught++; ok(); } else fail(`mutation "${label}" on ${k}: NOT caught`);
}
// A festival that published its lineup with no day split (one dayDates
// bucket, short "TBA") is never shown as an opening-day appearance (Codex,
// #798): its rows read "<festival dates> (day TBA)", outside any <time>,
// whose datetime would state one exact day to a machine.
{
  const { loadRegistry } = await import('./lib/load-registry.mjs');
  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const tba = loadRegistry(ROOT).REG.map(e => e.config).filter(c => { const v = Object.values(c.dayDates || {}); return v.length === 1 && v[0].short === 'TBA'; });
  const reOf = c => { const d = c.dayDates[1]; const nm = c.name.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return new RegExp(`>${MONS[d.m]} ${d.d}, ${d.y}</time><span><strong>(<a href="/f/${c.id}/">)?${nm}<`); };
  const scan = html => tba.filter(c => reOf(c).test(html)).map(c => c.id);
  const stamped = html => /<time[^>]*>[^<]*\(day TBA\)/.test(html);
  let rows = 0, wrong = [], dated = [];
  for (const k of dirs) {
    const h = read(k);
    if (!/\(day TBA\)/.test(h) && !tba.some(c => h.includes(`/f/${c.id}/`))) continue;
    rows += (h.match(/<span class="tba">[^<]*\(day TBA\)<\/span>/g) || []).length;
    if (stamped(h)) dated.push(k);
    for (const id of scan(h)) wrong.push(`${k} (${id})`);
  }
  if (wrong.length) fail(`${wrong.length} page(s) show a no-day-split festival as an opening-day date: ${wrong.slice(0, 3).join(', ')}`); else ok();
  if (dated.length) fail(`${dated.length} page(s) give a day-TBA row a machine-readable day: ${dated.slice(0, 3).join(', ')}`); else ok();
  if (tba.length && !rows) fail('no page prints "(day TBA)" though festivals publish no day split'); else ok();
  const k = [...dirs].find(k => tba.some(c => new RegExp(`\\(day TBA\\)</span><span><strong><a href="/f/${c.id}/"`).test(read(k))));
  if (k) {
    const c = tba.find(c => read(k).includes(`/f/${c.id}/`)), d = c && c.dayDates[1];
    const m = d && read(k).replace(/<span class="tba">[^<]*\(day TBA\)<\/span>/, `<time>${MONS[d.m]} ${d.d}, ${d.y}</time>`);
    if (m && scan(m).length) { caught++; ok(); } else fail(`mutation "an opening-day date for a no-day-split festival" on ${k}: NOT caught`);
    if (stamped(read(k).replace(/<span class="tba">([^<]*\(day TBA\))<\/span>/, '<time datetime="2027-01-01">$1</time>'))) { caught++; ok(); } else fail(`mutation "a machine-readable day on a day-TBA row" on ${k}: NOT caught`);
  }
}
{
  // "Open in Plursky" goes to a festival still ahead when the act has one there, never
  // to one that ended: 488 pages opened last season's. "Ahead" is ahead of the
  // newest edition in the library, plus about a week, so the answer never depends on today.
  const { loadRegistry } = await import('./lib/load-registry.mjs');
  const cfg = new Map(loadRegistry(ROOT).REG.filter(e => e.available).map(e => [e.config.id, e.config]));
  let last = '';
  for (const fn of readdirSync(join(ROOT, 'data/historical/editions')).filter(f => f.endsWith('.json')))
    for (const d of JSON.parse(readFileSync(join(ROOT, 'data/historical/editions', fn), 'utf8')).days || []) if (d.date > last) last = d.date;
  const ahead = c => !!c && c.endMs > Date.parse(last) + 8 * 864e5;
  const target = html => /class="btn primary" href="\/\?f=([a-z0-9-]+)&amp;artist=/.exec(html)?.[1];
  let asked = 0;
  const stale = [];
  const wrong = (k, html) => { const t = target(html); return !!t && !ahead(cfg.get(t)) && careers.artists[k].b.some(r => r[13] && ahead(cfg.get(careers.festivals[r[1]]?.id))); };
  for (const k of dirs) if (careers.artists[k]) { const h = read(k); if (target(h)) asked++; if (wrong(k, h)) stale.push(k); }
  if (asked < 1000) fail(`only ${asked} pages open the app on the act`); else ok();
  if (stale.length) fail(`${stale.length} page(s) open the app on a festival that ended though the act plays one ahead: ${stale.slice(0, 3).join(', ')}`); else ok();
}
const pendingK = Object.keys(careers.artists).find(k => careers.artists[k].pending);
if (pendingK && !want(pendingK)) { caught++; ok(); } else fail('mutation "a page for a key under review": the coverage rule would not catch it');

if (failed) { console.log(`  ✗ artist pages: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ artist pages: ${checks} checks across ${pages} pages (${withPhoto} with a licensed photo, ${withArchive} with archived billings, ${untimedNew} whose newest year has no set times yet; ${caught}/${mutants.length + 3} mutations caught)`);
