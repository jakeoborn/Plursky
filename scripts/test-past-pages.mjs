#!/usr/bin/env node
// Past festival year pages (/past/), read from the committed files, no browser.
//
//   - exactly the editions pastPageIds() names have a page, and no other;
//   - each page's schedule lists every set the edition file holds (day,
//     stage, start), and its lineup every act, so nothing is dropped or added;
//   - a year with set times never says where they were read and never calls
//     them official; a lineup-only edition links its lineup source, says set
//     times were not verified and prints no schedule;
//   - canonical, h1 and title name the edition; every internal link lands on
//     a file on disk; each page opens its edition in Plursky;
//   - sitemap-past.xml lists exactly the pages in search + the index, robots.txt points
//     at it, and festival pages link each paged year to its /past/ page.
// Mutations at the end prove the main checks can fail.
import { pastPhotoSource } from './lib/past-photos.mjs';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pastPageIds, INDEX_MIN_ACTS } from './lib/past-pages.mjs';

const ROOT = process.cwd();
const H = p => JSON.parse(readFileSync(join(ROOT, 'data/historical', p), 'utf8'));
const idx = H('index.json').editions;
const want = pastPageIds(ROOT);
const SHORT = { dwp: 'DWP', acl: 'ACL', 'governors-ball': 'Gov Ball', lollapalooza: 'Lolla', 'lights-all-night': 'LAN', 'lightning-in-a-bottle': 'LIB' };
const UNTRUSTED = { 'boom-festival-2010': 'noon', 'beyond-wonderland-socal-2023': 'kaku' };
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; if (failed <= 30) console.log(`  ✗  ${msg}`); } return ok; };
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');

const dirs = new Set(readdirSync(join(ROOT, 'past'), { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name));
check(want.size > 700, `only ${want.size} editions qualify for a page`);
for (const id of want) check(dirs.has(id), `${id} qualifies but has no page`);
for (const d of dirs) check(want.has(d), `past/${d}/ is not an edition that qualifies`);

// Everything the record says about where its set times were read: each link, and
// the words that would name a source or call the times official.
function sourceSaid(ed, html) {
  const out = [], pv = ed.provenance || {};
  const urls = [pv.source?.url, pv.official, pv.sources?.scheduleSource?.url, pv.billedWithoutTime?.lineupSource?.url,
    ...(pv.captures || []).flatMap(c => [c.archivedUrl, c.imageArchivedUrl, c.pageArchivedUrl, c.url, c.pageUrl, c.foundAt]), ...(ed.notes || []).flatMap(n => [n.report, n.source])];
  const hrefs = new Set([...html.matchAll(/href="([^"]+)"/g)].map(m => unesc(m[1])));
  for (const u of urls) if (u && hrefs.has(u)) out.push(`links ${u}, where the set times were read`);
  if (html.includes('id="src-h"')) out.push('a year with set times has a source section');
  const said = html.slice(html.indexOf('<main>')).replace(/<li>[\s\S]*?<\/li>/g, ' ').replace(/<[^>]+>/g, ' ');
  const word = /clashfinder|community source|official (schedule|set times|timetable|times)|own timetable|\b(set times|schedule|timetable|times?|stage|set) (are |is |was |were )?(read )?from\b|the source\b|wayback machine/i.exec(said);
  if (word) out.push(`says where its set times were read: "${word[0]}"`);
  return out;
}

function problems(row, html) {
  const out = [];
  const ed = H(`editions/${row.id}.json`);
  const timed = row.completeness !== 'lineup_only' && ed.sets.length > 0;
  const name = `${row.festivalName} ${row.year}`;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  if (!html.includes(`<link rel="canonical" href="https://plursky.com/past/${row.id}/">`)) out.push('canonical');
  // Out of search exactly when there are no set times and the bill is short, counted from the edition itself.
  const robots = (/<meta name="robots"[^>]*>/.exec(html) || [''])[0];
  if (robots !== (timed || ed.artists.length >= INDEX_MIN_ACTS ? '' : '<meta name="robots" content="noindex, follow">')) out.push(`robots meta is ${robots || 'missing'}`);
  if (!html.includes(`<h1>${esc(name)}</h1>`)) out.push('h1');
  // The title names the festival and year, with the short name people search for where there is one.
  const short = SHORT[row.festivalId];
  if (!html.includes(`<title>${esc(short ? `${row.festivalName} (${short}) ${row.year}` : name)} `)) out.push('title');
  // "N of the M acts are on the 2014 bill too": counted here from both editions.
  for (const [, n, of, year] of html.matchAll(/<p class="shared"><strong>(\d+) of the (\d+) acts?<\/strong>[^\n]*?>(\d{4}) bill<\/a>/g)) {
    const other = idx.find(e => e.festivalId === row.festivalId && e.year === +year);
    const keys = e => new Set(H(`editions/${e.id}.json`).artists.flatMap(a => a.performers || []).filter(k => UNTRUSTED[e.id] !== k));
    const mine = keys(row), theirs = other ? keys(other) : new Set();
    const both = ed.artists.filter(a => (a.performers || []).some(k => mine.has(k) && theirs.has(k))).length;
    if (+n !== both || +of !== ed.artists.length) out.push(`says ${n} of ${of} acts are on the ${year} bill, the editions say ${both} of ${ed.artists.length}`);
  }
  if (!html.includes(`href="/?tab=past&amp;edition=${row.id}"`)) out.push('no Open in Plursky link');
  const intro = (/<p class="intro">([\s\S]*?)<\/p>/.exec(html) || [])[1] || '';
  // Jake, 2026-12-29: "remove any recognition of where we got timetables". A
  // lineup-only year credits its lineup source in one section and nowhere above it.
  const srcAt = html.indexOf('<section aria-labelledby="src-h">');
  if (timed) out.push(...sourceSaid(ed, html));
  else if (row.unofficialSource) {
    const name = esc(row.unofficialSource.name), above = html.slice(html.indexOf('<main>'), srcAt).replace(/<[^>]+>/g, ' ');
    if (srcAt < 0 || !html.slice(srcAt).includes(name)) out.push(`Lineup source does not name ${row.unofficialSource.name}`);
    if (above.includes(name)) out.push(`names ${row.unofficialSource.name} above Lineup source`);
    if (/official lineup/i.test(intro)) out.push('intro calls a lineup read elsewhere official');
  }
  if (/fan-made/i.test(html)) out.push('page says "fan-made"');
  // Jake, 2026-12-11: "Don't say unofficial". The word is never shown.
  if (/unofficial/i.test(html)) out.push('page says "unofficial"');
  if (!timed && !intro.includes('Set times were not verified')) out.push('lineup-only intro does not say set times were not verified');
  if (!timed && html.includes('id="sched-h"')) out.push('lineup-only page prints a schedule');
  // Schedule: every set, under its day and stage, with its start.
  const sched = (/<section aria-labelledby="sched-h">([\s\S]*?)<\/section>/.exec(html) || [])[1] || '';
  const got = [];
  let day = null, stage = null;
  for (const line of sched.split('\n')) {
    let m;
    if ((m = /<h3 id="day-(\d+)">/.exec(line))) day = +m[1];
    else if ((m = /<h4>(.*)<\/h4>/.exec(line))) stage = unesc(m[1]);
    else if ((m = /<li><time (?:datetime="[^"]+T([0-9:]+)"|class="untimed")>/.exec(line))) {
      const act = unesc((/<span>(?:<a [^>]+>)?([^<]*)/.exec(line) || [])[1] || '');
      // "Bill from" is a shared bill's start, told apart from an act's own.
      got.push(`${day}|${stage}|${/>Bill from /.test(line) ? 'bill ' : ''}${m[1] || ''}|${act}`);
    }
  }
  if (timed) {
    const stageName = new Map(ed.stages.map(s => [s.id, s.name])), actName = new Map(ed.artists.map(a => [a.id, a.name]));
    const exp = ed.sets.map(s => `${s.day}|${stageName.get(s.stageId) || 'Stage'}|${s.billStart ? `bill ${s.billStart}` : s.start || ''}|${actName.get(s.artistId) || s.artistId}`).sort();
    const g = [...got].sort();
    if (g.length !== exp.length || g.some((x, i) => x !== exp[i])) out.push(`schedule has ${g.length} sets, edition has ${exp.length}${g.find((x, i) => x !== exp[i]) ? ` (first diff ${g.find((x, i) => x !== exp[i])})` : ''}`);
  }
  // Lineup: every act once.
  const lineup = (/<section aria-labelledby="lineup-h">([\s\S]*?)<\/section>/.exec(html) || [])[1] || '';
  const acts = [...lineup.matchAll(/<li>(?:<a [^>]+>)?([^<]*)/g)].map(m => unesc(m[1])).sort();
  const expActs = ed.artists.map(a => a.name).sort();
  if (acts.length !== expActs.length || acts.some((x, i) => x !== expActs[i])) out.push(`lineup has ${acts.length} acts, edition has ${expActs.length}`);
  // A lineup with no times still says the day and stage the source printed, and nothing else.
  const shownOn = [...lineup.matchAll(/<li>(?:<a [^>]+>)?([^<]*)(?:<\/a>)?<span class="on">([^<]*)/g)].map(m => `${unesc(m[1])}|${unesc(m[2])}`).sort();
  const dayName = new Map(ed.days.map(d => [d.day, d.label])), stName = new Map(ed.stages.map(s => [s.id, s.name]));
  const expOn = timed ? [] : ed.artists.map(a => [a.name, [...new Set((a.appearances || []).map(x => [dayName.get(x.day), stName.get(x.stageId)].filter(Boolean).join(', ')).filter(Boolean))].join('; ')]).filter(x => x[1]).map(x => x.join('|')).sort();
  if (shownOn.join('\n') !== expOn.join('\n')) out.push(`lineup says a day or stage for ${shownOn.length} acts, the source for ${expOn.length}${shownOn.find((x, i) => x !== expOn[i]) ? ` (first diff ${shownOn.find((x, i) => x !== expOn[i])})` : ''}`);
  // Google asks every Event for a description: the page's own summary line.
  const meta = unesc((/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '');
  const evs = [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)].map(m => { try { return JSON.parse(m[1]); } catch { return null; } }).flat().filter(d => d?.['@type'] === 'MusicEvent');
  if (!evs.length) out.push('no MusicEvent in JSON-LD');
  for (const ev of evs) if (!ev.description || ev.description !== meta) out.push('MusicEvent description is missing or not the page summary');
  // Internal links land on files.
  for (const [, h] of html.matchAll(/href="(\/[^"#?]*)(?:#[^"]*)?"/g)) {
    if (h === '/' || h.startsWith('/?')) continue;
    const f = join(ROOT, decodeURIComponent(h), h.endsWith('/') ? 'index.html' : '');
    if (!existsSync(f)) out.push(`dead link ${h}`);
  }
  return out;
}

const byId = new Map(idx.map(e => [e.id, e]));
let sample = null;
for (const id of [...want].sort()) {
  const f = join(ROOT, 'past', id, 'index.html');
  if (!existsSync(f)) continue;
  const html = readFileSync(f, 'utf8');
  for (const p of problems(byId.get(id), html)) check(false, `past/${id}/: ${p}`);
  checks++;
  if (!sample && byId.get(id).unofficialSource && byId.get(id).completeness !== 'lineup_only') sample = [byId.get(id), html];
}

// Ambiguous historical billings stay visible as text, even if a same-slug
// artist page goes live. A verified historical billing can still link normally.
for (const [edition, key, billedName] of [
  ['boom-festival-2010', 'noon', 'Noon'],
  ['beyond-wonderland-socal-2023', 'kaku', 'Kaku'],
]) {
  const html = readFileSync(join(ROOT, 'past', edition, 'index.html'), 'utf8');
  check(html.includes(`<li>${billedName}</li>`) && !html.includes(`href="/artists/${key}/"`),
    `${edition}: ${billedName} must be visible without an unverified artist link`);
}
{
  const html = readFileSync(join(ROOT, 'past', 'edc-thailand-2025', 'index.html'), 'utf8');
  const links = [...html.matchAll(/<a href="\/artists\/lisitsyn\/">Lisitsyn<\/a>/g)];
  check(links.length === 2, 'edc-thailand-2025: verified Lisitsyn links in both schedule and lineup');
}

// An act links to the artist its billing is filed under: a page that says it
// played this edition, never one that only shares the letters of its name.
{
  const careers = JSON.parse(readFileSync(join(ROOT, 'data/artists/careers.json'), 'utf8')).artists;
  const played = new Map();   // billing id -> artist keys
  for (const [k, a] of Object.entries(careers)) for (const [id] of a.b) (played.get(id) || played.set(id, new Set()).get(id)).add(k);
  const wrongLinks = (id, html) => {
    const ed = H(`editions/${id}.json`), byName = new Map();
    const add = (name, ids) => { for (const b of ids) for (const k of played.get(b) || []) (byName.get(name) || byName.set(name, new Set()).get(name)).add(k); };
    const names = new Map(ed.artists.map(a => [a.id, a.name]));
    for (const a of ed.artists) add(a.name, [a.id]);
    for (const s of ed.sets) add(names.get(s.artistId), [s.id]);
    const out = [];
    for (const [, key, text] of html.matchAll(/<a href="\/artists\/([^"/]+)\/">([^<]*)<\/a>/g)) {
      const known = byName.get(unesc(text));
      if (known && !known.has(decodeURIComponent(key))) out.push(`${unesc(text)} -> ${key}`);
    }
    return out;
  };
  const pageOf = id => readFileSync(join(ROOT, 'past', id, 'index.html'), 'utf8');
  for (const id of want) if (dirs.has(id)) { const w = wrongLinks(id, pageOf(id)); check(!w.length, `past/${id}/ links another artist's page: ${w.slice(0, 5).join(', ')}`); }
  const mv = pageOf('movement-2018');
  check(mv.includes('Ø [Phase]') && !mv.includes('href="/artists/phase/"'), 'movement-2018: Ø [Phase] links the other act called Phase');
  check(pageOf('movement-2017').includes('<a href="/artists/hazmat/">Hazmat (Live)</a>'), 'movement-2017: "Hazmat (Live)" does not link Hazmat')
  check(pageOf('portola-2024').includes('<a href="/artists/barry-can-t-swim/">Barry Can\'t Swim (Live)</a>'), 'portola-2024: "Barry Can\'t Swim (Live)" does not link Barry Can\'t Swim');
  check(wrongLinks('movement-2018', mv.replace('Ø [Phase]', '<a href="/artists/phase/">Ø [Phase]</a>')).length === 1, 'control: a link to the wrong Phase was not caught');
}

// The index links every edition: a page when it has one, the app otherwise.
const index = readFileSync(join(ROOT, 'past/index.html'), 'utf8');
// Each festival's tile shows its own photo when we hold one, and says who took it.
for (const fid of new Set(idx.map(e => e.festivalId))) {
  const li = index.slice(index.indexOf(`<li id="${fid}">`)).split('</summary>')[0], has = !!pastPhotoSource(ROOT, fid);
  check(li.includes(`src="/past-photos/${fid}.webp"`) === has && existsSync(join(ROOT, 'past-photos', `${fid}.webp`)) === has, `/past/: ${fid} ${has ? 'has a photo but its tile shows none; run scripts/build-past-thumbs.mjs' : 'shows a photo we hold no source for'}`);
}
check(index.includes('href="/photo-credits.html#g-'), '/past/ shows photos without a Photo credits link');
for (const e of idx) check(index.includes(`href="/past/${e.id}/"`) || index.includes(`href="/f/${e.id}/"`) || index.includes(`href="/f/${e.festivalId}-${e.year}/"`) || index.includes(`href="/?tab=past&amp;edition=${e.id}"`), `/past/ does not link ${e.id}`);

// Sitemap and robots.
const sm = readFileSync(join(ROOT, 'sitemap-past.xml'), 'utf8');
const locs = new Set([...sm.matchAll(/<loc>https:\/\/plursky\.com\/past\/([^<]*)<\/loc>/g)].map(m => m[1].replace(/\/$/, '')));
const thin = new Set([...dirs].filter(d => readFileSync(join(ROOT, 'past', d, 'index.html'), 'utf8').includes('<meta name="robots" content="noindex, follow">')));
check(locs.has('') && locs.size === dirs.size - thin.size + 1 && [...dirs].every(d => locs.has(d) !== thin.has(d)), `sitemap-past.xml lists ${locs.size} URLs for ${dirs.size - thin.size} pages in search + the index`);
check(thin.size > 0 && thin.size < dirs.size / 10, `${thin.size} of ${dirs.size} past pages are out of search`);
{
  const at = id => [idx.find(e => e.id === id), readFileSync(join(ROOT, 'past', id, 'index.html'), 'utf8')], [a, b] = [at([...thin][0]), at([...dirs].find(d => !thin.has(d)))];
  check(problems(a[0], a[1].replace(/<meta name="robots"[^>]*>\n/, '')).length > 0, 'mutation not caught: a thin year without its noindex');
  check(problems(b[0], b[1].replace('<link rel="canonical"', '<meta name="robots" content="noindex, follow">\n<link rel="canonical"')).length > 0, 'mutation not caught: noindex on a full year');
}
check(/^Sitemap: https:\/\/plursky\.com\/sitemap-past\.xml$/m.test(readFileSync(join(ROOT, 'robots.txt'), 'utf8')), 'robots.txt does not point at sitemap-past.xml');

// Festival pages link each paged year to its page, never to the app instead.
for (const d of readdirSync(join(ROOT, 'f'))) {
  const f = join(ROOT, 'f', d, 'index.html');
  if (!existsSync(f)) continue;
  const html = readFileSync(f, 'utf8');
  const ribbon = (/<ul class="ribbon">([\s\S]*?)<\/ul>/.exec(html) || [])[1] || '';
  for (const [, id] of ribbon.matchAll(/href="\/\?tab=past&amp;edition=([^"]+)"/g)) check(!want.has(id), `f/${d}/ links ${id} to the app, not its /past/ page`);
  for (const [, id] of ribbon.matchAll(/href="\/past\/([^"/]+)\/"/g)) check(dirs.has(id), `f/${d}/ links /past/${id}/, which has no page`);
}

// Mutations: each must be caught.
if (sample) {
  const [row, html] = sample;
  const MUTANTS = [
    ['a dropped set', h => h.replace(/\n      <li><time [^\n]*/, '')],
    ['the timetable linked', h => h.replace('</main>', `<a href="${H(`editions/${row.id}.json`).provenance.source.url.replace(/&/g, '&amp;')}">x</a></main>`)],
    ['the timetable named', h => h.replace('<p class="intro">', '<p class="intro">The day, stage and time of each set are from Clashfinder. ')],
    ['the times called official', h => h.replace('<p class="intro">', "<p class=\"intro\">As the festival's official schedule printed them. ")],
    ['a dropped act', h => h.replace(/(<section aria-labelledby="lineup-h">[\s\S]*?)\n      <li>[^\n]*/, '$1')],
    ['the word unofficial', h => h.replace('<p class="intro">', '<p class="intro">Unofficial. ')],
    ['a dead link', h => h.replace('href="/past/"', 'href="/pasts/"')],
    ['an event with no description', h => h.replace(/\n\s*"description": "[^"]*",/, '')],
    ['no app link', h => h.replaceAll(`href="/?tab=past&amp;edition=${row.id}"`, 'href="/"')],
  ];
  for (const [what, mut] of MUTANTS) check(problems(row, mut(html)).length > 0, `mutation not caught: ${what}`);
  const dwp = byId.get('dwp-2015'), dh = readFileSync(join(ROOT, 'past/dwp-2015/index.html'), 'utf8');
  check(problems(dwp, dh.replace(/<strong>(\d+) of the/, (m, n) => `<strong>${+n + 1} of the`)).length > 0, 'mutation not caught: a wrong count of shared acts');
  check(problems(dwp, dh.replace(' (DWP) 2015 ', ' 2015 ')).length > 0, 'mutation not caught: a title without the short name');
} else check(false, 'no unofficial timed edition to mutate');
// A lineup whose source printed days and stages.
{
  const cf = byId.get('creamfields-2011'), ch = readFileSync(join(ROOT, 'past/creamfields-2011/index.html'), 'utf8');
  check(problems(cf, ch.replace('<span class="on">Sunday, Cream</span>', '')).length > 0, 'mutation not caught: a printed day and stage left out');
  check(problems(cf, ch.replace('<span class="on">Sunday, Cream</span>', '<span class="on">Saturday, Cream</span>')).length > 0, 'mutation not caught: a wrong day beside an act');
}
{ // A shared bill's start shown as each act's own time must fail.
  const row = idx.find(r => r.id === 'summerfest-2022'), html = row && readFileSync(join(ROOT, 'past', row.id, 'index.html'), 'utf8');
  check(!!html && problems(row, html).length === 0 && problems(row, html.replace('>Bill from 19:30<', '>19:30<')).length > 0, "mutation not caught: a shared bill's start as an act's own");
}

{ // A street address is printed only where venue-addresses.json has one, in the text and the event data alike.
  // An event status is printed only where the same file sets one.
  const ADDR = H('venue-addresses.json').editions;
  const addressProblems = (id, html) => {
    const out = [], want = ADDR[id]?.address;
    const ev = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap(m => JSON.parse(m[1])).find(x => x['@type'] === 'MusicEvent');
    const status = ADDR[id]?.eventStatus;
    if (ev?.eventStatus !== (status && `https://schema.org/${status}`)) out.push(`event status is ${ev?.eventStatus || 'missing'}`);
    const { '@type': type, ...got } = ev?.location?.address || {};
    if (!want) { if (type) out.push('an address with no source'); return out; }
    if (type !== 'PostalAddress' || JSON.stringify(got) !== JSON.stringify(want)) out.push('event address');
    if (ev?.location?.name !== ADDR[id].venue) out.push('venue name');
    const meta = unesc((/<p class="meta">([^<]*)/.exec(html) || [])[1] || '');
    for (const v of [want.streetAddress, want.addressLocality, want.addressRegion, want.postalCode]) if (v && !meta.includes(v)) out.push(`"${v}" not shown`);
    return out;
  };
  const page = id => readFileSync(join(ROOT, 'past', id, 'index.html'), 'utf8');
  for (const [id, a] of Object.entries(ADDR)) {
    check(dirs.has(id), `${id} has an address but no page`);
    check([a.editionSource, ...(a.addressSources || [])].every(u => /^https:\/\//.test(u || '')) && a.addressSources?.length > 0, `${id}: address without a source link`);
  }
  for (const id of dirs) { const p = addressProblems(id, page(id)); check(!p.length, `${id}: ${p.join('; ')}`); }
  const [id] = Object.keys(ADDR), bare = [...dirs].find(d => !ADDR[d] && page(d).includes('"@type": "Place"'));
  check(addressProblems(id, page(id).replace(ADDR[id].address.streetAddress, '1 Wrong St')).length > 0, 'mutation not caught: a wrong street');
  check(addressProblems('dwp-2025', page('dwp-2025').replace(/\s*"eventStatus": "[^"]*",/, '')).length > 0, 'mutation not caught: a missing event status');
  check(addressProblems(bare, page(bare).replace('"@type": "MusicEvent",', '"@type": "MusicEvent", "eventStatus": "https://schema.org/EventScheduled",')).length > 0, 'mutation not caught: an unsourced event status');
  check(addressProblems(bare, page(bare).replace('"@type": "Place",', '"@type": "Place", "address": {"@type": "PostalAddress"},')).length > 0, 'mutation not caught: an unsourced address');
}

if (failed) { console.log(`✗ past pages: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ past pages: ${checks} checks (${dirs.size} edition pages, every set and act, no timetable source named, links resolve, sitemap + robots, festival pages link them; 16 mutations caught)`);
