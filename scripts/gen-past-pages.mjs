#!/usr/bin/env node
// Past festival year pages, /past/ and /past/<edition-id>/.
//
//   node scripts/gen-past-pages.mjs          write past/, sitemap-past.xml
//   node scripts/gen-past-pages.mjs --check  exit 1 when anything differs from a fresh build
//
// Why: the Past Festivals library (data/historical/editions, 800+ editions)
// opened only inside the app (/?tab=past&edition=<id>), a client-rendered
// screen a crawler sees as an empty #root. "<festival> <year> lineup" and
// "<festival> <year> set times" are evergreen searches, so each edition gets
// one real HTML page, built only from the library's own files.
//
// Rules (asserted by scripts/test-past-pages.mjs):
//   1. Everything printed comes from the edition file, the library index, the
//      scan calendar (venue) and the per-festival history file. Nothing typed
//      here by hand, nothing guessed.
//   2. The source is always on the page, in its Sources section at the foot,
//      and never in the intro (Jake, 2026-12-27). The intro calls a schedule
//      official only when it is, and a lineup-only edition says set times
//      were not verified.
//   3. An edition that already has a /f/ festival page (a finished 2026
//      edition) gets no /past/ page: the festival page is that edition's one
//      canonical page, and the index links there instead (lib/past-pages.mjs).
//   4. An edition with fewer than MIN_ACTS acts gets no page (too thin to
//      answer the search); it stays in the app.
//   5. <lastmod> moves only when a page's content changes (past/lastmod.json).
import { fold, findBox, FOLD_CSS, FOLD_JS, FOLD_OVER_SETS } from './lib/page-folds.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { appStoreHref, appBannerMeta } from './lib/app-store-link.mjs';
import { artistPageKeys } from './lib/artist-pages.mjs';
import { yearRange } from './lib/career-lookback.mjs';
import { pastPageIds, pastPageListed, MIN_ACTS, INDEX_MIN_ACTS, SHORT_NAMES } from './lib/past-pages.mjs';
import { loadRegistry } from './lib/load-registry.mjs';
import '../data/artist-key.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHECK = process.argv.includes('--check');
const ORIGIN = 'https://plursky.com';
const OUT = path.join(ROOT, 'past');
const TODAY = new Date().toISOString().slice(0, 10);
const CT = 'web-past';
const HIST = path.join(ROOT, 'data', 'historical');

const readJson = p => JSON.parse(readFileSync(p, 'utf8'));
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const INDEX = readJson(path.join(HIST, 'index.json')).editions;
const CAL = new Map((existsSync(path.join(HIST, 'scan-calendar.json')) ? readJson(path.join(HIST, 'scan-calendar.json')).editions : []).map(e => [e.id, e]));
// Street addresses, each with its sources. A row must name an edition's venue exactly.
const ADDRESSES = readJson(path.join(HIST, 'venue-addresses.json')).editions;
for (const [id, a] of Object.entries(ADDRESSES)) {
  if (CAL.get(id)?.venue !== a.venue) throw new Error(`venue-addresses.json: ${id} is at "${CAL.get(id)?.venue || 'no recorded venue'}", not "${a.venue}"`);
  if (!a.editionSource || !a.addressSources?.length) throw new Error(`venue-addresses.json: ${id} has no source`);
  if (a.eventStatus && a.eventStatus !== 'EventScheduled') throw new Error(`venue-addresses.json: ${id} has an unknown eventStatus "${a.eventStatus}"`);
}
// Every registry festival has a /f/<id>/ page (gen-festival-pages.mjs).
const FEST_PAGES = new Set(loadRegistry(ROOT).REG.map(e => e.config.id));
const PAGED = pastPageIds(ROOT, FEST_PAGES);
const CAREERS = readJson(path.join(ROOT, 'data', 'artists', 'careers.json'));
const ARTIST_PAGES = new Set(artistPageKeys(CAREERS));
// Keep these billings visible, but do not infer performer identity from the slug.
// Boom 2010 names a French psytrance act; EDC's NOON has no identity metadata.
// Beyond 2023 confirms the Kaku billing without a matching artist identifier.
const UNVERIFIED_HISTORICAL_ARTIST_LINKS = new Map([
  ['boom-festival-2010', 'noon'],
  ['beyond-wonderland-socal-2023', 'kaku'],
]);
// Which artist an act on a past bill is: the artist registry's own answer for
// that billing, read back from careers.json. The slug in the edition file is
// only the printed name, so "Ø [Phase]" led to another act called Phase, and
// "Lost Frequencies (Live)" led nowhere. A billing filed under several artists
// (a b2b) links to none. An edition careers.json does not carry (a lineup with
// no published times) falls back to the key the app itself uses for a name.
const BILLED_AS = new Map();
for (const [key, a] of Object.entries(CAREERS.artists)) for (const [id] of a.b) (BILLED_AS.get(id) || BILLED_AS.set(id, new Set()).get(id)).add(key);
function artistKeysOf(ed) {
  const keys = new Map(ed.artists.map(a => [a.id, new Set(BILLED_AS.get(a.id))]));
  for (const s of ed.sets) for (const k of BILLED_AS.get(s.id) || []) keys.get(s.artistId)?.add(k);
  return a => {
    const known = keys.get(a.id);
    if (known.size) return known.size === 1 ? [...known][0] : null;
    return a.performers?.length === 1 ? globalThis.PlurskyArtistKey.artistKey(a.name) : null;
  };
}
const _hist = new Map();
const historyOf = fid => {
  if (!_hist.has(fid)) { const f = path.join(HIST, 'history', `${fid}.json`); _hist.set(fid, existsSync(f) ? readJson(f) : { artists: {} }); }
  return _hist.get(fid);
};

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const ymd = s => s.split('-').map(Number);
function rangeLabel(a, b) {
  if (!a) return '';
  const [ya, ma, da] = ymd(a), [yb, mb, db] = ymd(b || a);
  if (a === (b || a)) return `${MON[ma - 1]} ${da}, ${ya}`;
  if (ya === yb && ma === mb) return `${MON[ma - 1]} ${da}–${db}, ${ya}`;
  return ya === yb ? `${MON[ma - 1]} ${da} – ${MON[mb - 1]} ${db}, ${ya}` : `${MON[ma - 1]} ${da}, ${ya} – ${MON[mb - 1]} ${db}, ${yb}`;
}
// A two-weekend edition reads "Oct 4–6 & 11–13, 2019", never "Oct 4–13".
function datesLabel(days) {
  const ds = days.map(d => d.date).filter(Boolean).sort();
  if (!ds.length) return '';
  const runs = [[ds[0], ds[0]]];
  for (const d of ds.slice(1)) { const r = runs[runs.length - 1]; if (Date.parse(d) - Date.parse(r[1]) <= 86400000) r[1] = d; else runs.push([d, d]); }
  if (runs.length === 1) return rangeLabel(runs[0][0], runs[0][1]);
  const y = ymd(ds[0])[0], sameYear = ds.every(d => ymd(d)[0] === y);
  if (!sameYear) return runs.map(r => rangeLabel(r[0], r[1])).join(' & ');
  const short = ([a, b], prevMonth) => { const [, ma, da] = ymd(a), [, mb, db] = ymd(b); const head = ma === prevMonth ? `${da}` : `${MON[ma - 1]} ${da}`; return a === b ? head : ma === mb ? `${head}–${db}` : `${head} – ${MON[mb - 1]} ${db}`; };
  return runs.map((r, i) => short(r, i ? ymd(runs[i - 1][1])[1] : null)).join(' & ') + `, ${y}`;
}
const dayHeading = d => { const [, m, dd] = ymd(d.date); return `${d.label}, ${MONTH[m - 1]} ${dd}`; };
const actsN = n => `${n} act${n === 1 ? '' : 's'}`;
const listJoin = xs => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const appHref = id => `/?tab=past&amp;edition=${esc(id)}`;
const regIdOf = id => { const e = INDEX.find(x => x.id === id); return FEST_PAGES.has(id) ? id : e && FEST_PAGES.has(`${e.festivalId}-${e.year}`) ? `${e.festivalId}-${e.year}` : null; };
const pageHref = id => PAGED.has(id) ? `/past/${id}/` : regIdOf(id) ? `/f/${regIdOf(id)}/` : appHref(id);
const familyOf = fid => INDEX.filter(e => e.festivalId === fid).sort((a, b) => b.year - a.year);
// The festival's newest /f/ page (its upcoming or latest edition), if it has one.
const festPageFor = fid => [...FEST_PAGES].filter(id => new RegExp(`^${fid.replace(/[-]/g, '\\-')}-\\d{4}$`).test(id)).sort().pop() || null;

// What the source is, said once, under Sources. Same wording rules as the /f/
// pages' editionSummary: a billing line is an ACT, never "artists".
function sourceSentence(row, ed) {
  const pv = ed.provenance || {};
  const lineupOnly = row.completeness === 'lineup_only';
  const un = row.unofficialSource;
  if (lineupOnly) return un
    ? `The lineup is from ${esc(un.name)}. Set times were not verified for this edition.`
    : `The lineup is from the festival's official lineup. Set times were not verified for this edition.`;
  // A schedule graphic is read twice; a slot the readings disagreed on is
  // named as missing, never left to read as if it never happened.
  if (un && un.kind === 'schedule_graphic') return `The day, stage and time of each set are from the festival's printed set times, as posted on ${esc(un.name)}, read twice and checked against each other.${pv.source?.heldOut ? ` ${esc(pv.source.heldOut)}` : ''}`;
  if (un && un.kind === 'festival_site') return `The day, stage and time of each set are from the festival's own timetable on ${esc(un.name)}.`;
  if (un) {
    const b = pv.billedWithoutTime, ls = b?.lineupSource || {};
    // An act whose lineup names its stage stays on that stage with no time
    // (onStage); any other is under "No set time found".
    const on = b?.onStage || 0, one = b?.acts === 1;
    const more = b ? ` ${one ? 'One act' : `${b.acts} acts`} on the lineup from ${esc((ls.publisher || ls.site || 'another source').replace(/^www\./, ''))} ${on && on === b.acts ? `${one ? 'has' : 'have'} no time on that timetable, so ${one ? 'it is listed on its stage' : 'they are listed on their stages'} with no time.` : `${one ? 'is' : 'are'} not on that timetable, so ${on ? `${on} ${on === 1 ? 'is' : 'are'} listed on ${on === 1 ? 'its stage' : 'their stages'} with no time and the rest are` : one ? 'it is' : 'they are'} listed under “No set time found”.`}` : '';
    const bill = (ed.sets || []).some(s => s.billStart) ? ' “Bill from” is the start of a bill several acts shared; the source gives no time for each act.' : '';
    return `The day, stage and time of each set are from ${esc(un.name)}.${bill}${ed.partial ? ` ${esc(ed.partial.text)}` : ''}${(ed.notes || []).filter(n => n.report).map(n => ` ${esc(n.text)}`).join('')}${more}`;
  }
  if (row.liveSource) return `This is the schedule Plursky showed during the festival, read from ${row.liveSource.official ? "the festival's own schedule" : esc(row.liveSource.site)}.`;
  if (!(ed.sets || []).some(s => s.start)) return `The day and stage of each set are as the festival's official schedule printed them, without set times.`;
  const miss = row.missingStages?.length ? ` Selected stages: the official schedule also listed ${listJoin(row.missingStages.map(m => `${esc(m.stage)} (${esc(m.when)})`))}, not included yet.` : '';
  return `The day, stage and time of each set are as the festival's official schedule printed them.${miss}`;
}

// The intro's last words: what a reader has to know about the record itself.
// Where it was read is under Sources, so only a schedule the festival printed
// says so here.
function introNote(row, ed) {
  const un = row.unofficialSource;
  if (row.completeness === 'lineup_only') return un ? 'Set times were not verified for this edition.' : sourceSentence(row, ed);
  if (row.liveSource) return 'This is the schedule Plursky showed during the festival.';
  if (!un || un.kind === 'festival_site') return un ? "The day, stage and time of each set are from the festival's own timetable." : sourceSentence(row, ed);
  return [ed.provenance?.source?.heldOut, ed.partial?.text, ...(ed.notes || []).filter(n => n.report).map(n => n.text)].filter(Boolean).map(esc).join(' ');
}

// Every source link the edition records, deduplicated, archive copies first.
function sourceLinks(ed) {
  const pv = ed.provenance || {}, out = new Map();
  const add = (url, label) => { if (/^https?:\/\/[^\s"<>]+$/.test(url || '') && !out.has(url)) out.set(url, label); };
  if (pv.source?.url) add(pv.source.url, pv.source.title || pv.source.publisher || pv.source.site);
  for (const c of pv.captures || []) add(c.archivedUrl || c.url || c.pageUrl, c.archivedUrl ? 'Archived official page' : 'Source page');
  if (typeof pv.official === 'string') add(pv.official, 'Official site');
  if (pv.billedWithoutTime?.lineupSource?.url) add(pv.billedWithoutTime.lineupSource.url, pv.billedWithoutTime.lineupSource.title || 'Lineup source');
  // The reports a note or a corrected stage rests on.
  for (const n of ed.notes || []) if (n.report) add(n.report, `Report on ${new URL(n.report).hostname.replace(/^www\./, '')}`);
  return [...out].slice(0, 12);
}

const CSS = `<style>
  :root { color-scheme:dark; --paper:#151C1D; --paper-2:#1E2829; --ink:#F2F3EB; --text-2:#B9C4BE; --text-3:#A6B4AF; --line:rgba(242,243,235,.15); --signal:#88D7C8; --flare:#FFC545;
          --f-ui:Geologica,-apple-system,BlinkMacSystemFont,'Helvetica Neue',system-ui,sans-serif; }
  * { box-sizing:border-box; } html { background:var(--paper); -webkit-text-size-adjust:100%; }
  body { margin:0; background:var(--paper); color:var(--ink); font:400 16px/1.6 var(--f-ui); -webkit-font-smoothing:antialiased; overflow-x:hidden; }
  a { color:var(--signal); text-underline-offset:3px; }
  .wrap { max-width:880px; margin:0 auto; padding-left:max(16px,env(safe-area-inset-left,0px)); padding-right:max(16px,env(safe-area-inset-right,0px)); }
  .top { border-bottom:3px solid var(--signal); } .top .wrap { display:flex; align-items:center; min-height:60px; }
  .wordmark { color:var(--ink); font-weight:600; font-size:14px; letter-spacing:.14em; text-decoration:none; } .wordmark sup { font-size:8px; }
  .top nav { margin-left:auto; } .btn { display:inline-flex; align-items:center; min-height:44px; padding:0 16px; border-radius:4px; background:var(--signal); color:#152624; text-decoration:none; font-weight:600; font-size:13px; }
  .btn.ghost { background:transparent; color:var(--ink); border:1px solid var(--line); }
  .hero { padding:28px 0 6px; }
  .ctas { display:flex; flex-wrap:wrap; gap:10px; margin:16px 0 4px; }
  nav.crumbs { font-size:12px; color:var(--text-3); margin:0 0 18px; } nav.crumbs a { color:var(--text-3); }
  .stamp { display:inline-block; font-size:11px; font-weight:600; letter-spacing:.12em; text-transform:uppercase; color:var(--flare); border:1px solid var(--flare); border-radius:3px; padding:1px 7px; margin:0 0 12px; }
  h1 { font-size:clamp(30px,6vw,52px); font-weight:600; line-height:1.05; letter-spacing:-.02em; margin:0 0 12px; }
  .meta { color:var(--text-2); margin:0 0 10px; } .intro { font-size:17px; margin:0 0 8px; max-width:60ch; } .note { color:var(--text-2); font-size:14px; }
  h2 { font-size:clamp(21px,3vw,26px); font-weight:600; margin:40px 0 10px; padding-top:22px; border-top:1px solid var(--line); }
  h2::before { content:""; display:block; width:28px; height:3px; background:var(--flare); margin:0 0 14px; }
  h3 { font-size:18px; margin:28px 0 6px; } h4 { font-size:13px; font-weight:600; letter-spacing:.08em; text-transform:uppercase; color:var(--text-2); margin:18px 0 4px; }
  ul.sets, ul.acts, ul.years, ul.regs, ul.src, ul.fests { padding-left:0; list-style:none; margin:0; }
  ul.sets li { display:flex; gap:12px; padding:5px 0; border-bottom:1px solid var(--line); } ul.sets time.untimed { color:var(--text-3); } ul.sets time { flex:0 0 112px; color:var(--text-2); font-variant-numeric:tabular-nums; font-size:14px; padding-top:1px; }
  ul.acts { columns:2 240px; column-gap:28px; } ul.acts li, ul.regs li { padding:4px 0; break-inside:avoid; }
  .on { display:block; color:var(--text-2); font-size:13px; }
  .also { display:block; color:var(--text-3); font-size:12px; }
  /* The index: each festival a name you can spot; its years unfold below it. */
  ul.fests { margin-top:20px; } ul.fests > li { scroll-margin-top:16px; } ul.fests summary { min-height:64px; padding:10px 0; } ul.fests strong { min-width:0; font:800 clamp(20px,5.4vw,26px)/1.12 var(--f-title); letter-spacing:-.02em; }
  ul.fests .yrs { display:grid; grid-template-columns:repeat(auto-fill,minmax(54px,1fr)); gap:0 4px; padding:10px 0; } ul.fests .yrs a { display:flex; align-items:center; min-height:44px; color:var(--ink); font-size:16px; font-variant-numeric:tabular-nums; text-decoration:none; } ul.fests .yrs a:hover { color:var(--signal); text-decoration:underline; } ul.fests .note { margin:0 0 18px; }
  ul.years { display:flex; flex-wrap:wrap; gap:8px; } ul.years li a, ul.years li strong { display:inline-flex; min-height:40px; align-items:center; padding:0 12px; border:1px solid var(--line); border-radius:4px; text-decoration:none; font-variant-numeric:tabular-nums; }
  ul.years li strong { border-color:var(--signal); color:var(--signal); } ul.years li a.next { border-color:var(--flare); color:var(--flare); }
  .shared { margin:14px 0 0; font-size:15px; }
  ul.src li { padding:4px 0; font-size:14px; word-break:break-word; }
${FOLD_CSS}  footer { margin-top:48px; padding:18px 0 32px; border-top:1px solid var(--line); color:var(--text-2); font-size:14px; } footer a { color:var(--text-2); }
</style>`;

// iOS Safari's Smart App Banner. Page chrome, not content: the lastmod hash
// leaves it out, the same as the genre and artist pages.
const APP_BANNER = appBannerMeta(CT) + '\n';
// A thin year stays on the site and out of search (lib/past-pages.mjs). Left out of
// the lastmod hash too: the page's content did not change.
const NOINDEX = '<meta name="robots" content="noindex, follow">\n';
function shell({ title, desc, url, ld, body, css = '', listed = true }, lastmod) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${APP_BANNER}<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
${listed ? '' : NOINDEX}<link rel="canonical" href="${esc(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Plursky">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${ORIGIN}/og-card.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/apple-touch-icon.png">
<meta name="theme-color" content="#151C1D">
${CSS}
<link rel="stylesheet" href="/night.css">
${css}<style>.hero { --scene:url(/night-morning.webp); }</style>
<script type="application/ld+json">
${JSON.stringify(ld, null, 2).replace(/</g, '\\u003c')}
</script>
</head>
<body>
<header class="top"><div class="wrap"><a class="wordmark" href="/welcome/">PLURSKY<sup>®</sup></a><nav aria-label="Plursky"><a class="btn" href="${appStoreHref(CT)}">Get the app</a></nav></div></header>
${body}
<footer class="wrap"><p><a href="/past/">All past festivals</a> · <a href="/welcome/#festivals">Upcoming festivals</a> · <a href="/artists/">Artists</a></p></footer>
${body.includes('<details') ? FOLD_JS : ''}<script src="/analytics.js" defer></script>
</body>
</html>
`;
}

// Which performers an edition bills, for "also on the 2014 bill". A key the
// link rule above does not trust on that edition is left out.
const _bill = new Map();
const billOf = id => {
  // An index row with no edition file (a year without a page) has no bill to compare.
  const file = path.join(HIST, 'editions', `${id}.json`);
  if (!_bill.has(id)) _bill.set(id, new Set((existsSync(file) ? readJson(file).artists : []).flatMap(a => a.performers || []).filter(k => UNVERIFIED_HISTORICAL_ARTIST_LINKS.get(id) !== k)));
  return _bill.get(id);
};
const SHARED_SHOWN = 8;

function editionPage(row) {
  const ed = readJson(path.join(HIST, 'editions', `${row.id}.json`));
  const fest = row.festivalName, year = row.year, fid = row.festivalId;
  const cal = CAL.get(row.id) || {};
  const venue = cal.venue || null;
  const address = ADDRESSES[row.id]?.address, eventStatus = ADDRESSES[row.id]?.eventStatus;
  const street = address ? (address.addressRegion ? [address.streetAddress, address.addressLocality, [address.addressRegion, address.postalCode].filter(Boolean).join(' ')]
    : [address.streetAddress, [address.postalCode, address.addressLocality].filter(Boolean).join(' ')]).join(', ') : '';
  const first = ed.days[0]?.date, last = ed.days[ed.days.length - 1]?.date;
  const when = datesLabel(ed.days);
  const timed = row.completeness !== 'lineup_only' && ed.sets.length > 0;
  // A schedule whose source printed no time at all (Lollapalooza 2019's only
  // capture is from before the festival) is a day-and-stage list, never
  // titled "set times".
  const anyTime = timed && ed.sets.some(s => s.start);
  // A billed act the timetable never placed is listed, but it is not a set
  // and its "No set time found" heading is not a stage.
  const nSets = ed.sets.filter(s => !s.billedOnly).length;
  const nStages = ed.stages.filter(st => { const on = ed.sets.filter(s => s.stageId === st.id); return !on.length || !on.every(s => s.billedOnly); }).length;
  const hist = historyOf(fid).artists || {};
  const url = `${ORIGIN}/past/${row.id}/`;
  const stageName = new Map(ed.stages.map(s => [s.id, s.name]));
  const actById = new Map(ed.artists.map(a => [a.id, a]));
  const keyOf = artistKeysOf(ed);
  const actLink = a => {
    const key = keyOf(a);
    return ARTIST_PAGES.has(key) && UNVERIFIED_HISTORICAL_ARTIST_LINKS.get(row.id) !== key
      ? `<a href="/artists/${encodeURIComponent(key)}/">${esc(a.name)}</a>` : esc(a.name);
  };
  // An act's other years at THIS festival, from the history file (one
  // performer only: a b2b's years are each performer's own).
  const otherYears = a => {
    if (a.performers?.length !== 1) return [];
    return (hist[a.performers[0]]?.y || []).filter(y => y !== year).sort((x, y) => x - y);
  };
  const alsoHtml = a => { const ys = otherYears(a); return ys.length ? `<span class="also">Also here ${yearRange(ys)}</span>` : ''; };

  // The acts this year had before they blew up (climbs.json): a mark on the
  // set in the schedule, and a short list under it.
  const ups = (timed && CLIMBS[row.id] || []).map(([key, stage, start, pos, of, fest2, stage2, start2]) => ({ key, stage, start, pos, of, fest2, stage2, start2, act: ed.artists.find(a => a.performers?.length === 1 && a.performers[0] === key) })).filter(u => u.act);
  const blewTag = (a, s, stage) => ups.some(u => u.act === a && u.start === s.start && u.stage === stage) ? '<a class="up" href="#blew-h">Before they blew up</a>' : '';
  const upRow = u => `      <li>${actLink(u.act)}<span class="note"><b>${esc(u.start)}</b> ${u.pos === 1 ? 'First set' : `${ordinal(u.pos)} of ${u.of} sets`} on ${esc(u.stage)}</span><span class="note"><b class="hot">${esc(u.start2)}</b> Last set on ${esc(u.stage2)}, ${esc(u.fest2)}</span></li>`;
  const blew = ups.length ? `
  <section aria-labelledby="blew-h">
    <h2 id="blew-h">Before they blew up</h2>
    <p class="note">Small slots at ${esc(fest)} ${year}, then the last set on a big stage. <a href="/first/#how">How we count</a></p>
    <ul class="ups">
${ups.slice(0, ups.length > UPS_SHOWN + 1 ? UPS_SHOWN : ups.length).map(upRow).join('\n')}
    </ul>
${ups.length > UPS_SHOWN + 1 ? `    <details class="more">
    <summary>Show the other ${ups.length - UPS_SHOWN} acts</summary>
    <ul class="ups">
${ups.slice(UPS_SHOWN).map(upRow).join('\n')}
    </ul>
    </details>
` : ''}  </section>` : '';

  // Schedule: day, then stage in the edition's stage order, then start time
  // (a set after midnight belongs to the night before, by rolloverHour).
  const roll = (ed.rolloverHour ?? 6) * 60;
  const mins = t => { const [h, m] = String(t).split(':').map(Number); const v = h * 60 + m; return v < roll ? v + 1440 : v; };
  const stageIx = new Map(ed.stages.map((s, i) => [s.id, i]));
  let schedule = '';
  if (timed) {
    const dayCount = new Set(ed.sets.map(s => s.day)).size, folded = ed.sets.length > FOLD_OVER_SETS;
    let firstDay = true;
    schedule = `
  <section aria-labelledby="sched-h">
    <h2 id="sched-h">${esc(fest)} ${year} ${anyTime ? 'set times' : 'by day and stage'}</h2>
    <p class="note">${nSets} sets on ${nStages} stage${nStages === 1 ? '' : 's'}. All times local${ed.timezone ? ` (${esc(ed.timezone.split('/').pop().replace(/_/g, ' '))} time)` : ''}.</p>
${folded ? findBox('Find a set') + '\n' : ''}${ed.days.map(d => {
      const sets = ed.sets.filter(s => s.day === d.day);
      if (!sets.length) return '';
      const sts = [...new Set(sets.map(s => s.stageId))].sort((a, b) => (stageIx.get(a) ?? 99) - (stageIx.get(b) ?? 99));
      // A set the source printed with no time (a day the edition marks
      // untimed, or one misprinted range) is listed on its stage, untimed,
      // after the timed sets: never dropped and never given a time.
      const untimedDay = sets.every(s => !s.start && !s.billStart);
      const untimedNote = untimedDay ? '    <p class="note">The source lists this day by stage, without set times.</p>\n' : '';
      const body = sts.map(st => {
        const rows = sets.filter(s => s.stageId === st);
        const head = `<h4>${esc(stageName.get(st) || 'Stage')}</h4>`;
        const list = `    <ul class="sets">
${rows.sort((a, b) => (a.start || a.billStart ? mins(a.start || a.billStart) : 1e9) - (b.start || b.billStart ? mins(b.start || b.billStart) : 1e9) || (a.billStart && b.billStart ? 0 : String(a.id).localeCompare(String(b.id)))).map(s => {
        const a = actById.get(s.artistId) || { name: s.artistId };
        const t = s.start ? `<time datetime="${d.date}T${esc(s.start)}">${esc(s.start)}${s.end ? ` – ${esc(s.end)}` : ''}</time>` : s.billStart ? `<time datetime="${d.date}T${esc(s.billStart)}">Bill from ${esc(s.billStart)}</time>` : '<time class="untimed">No time</time>';
        return `      <li>${t}<span>${actLink(a)}${blewTag(a, s, stageName.get(s.stageId))}${alsoHtml(a)}</span></li>`;
      }).join('\n')}
    </ul>`;
        return folded && sts.length > 1 ? fold({ kind: 'stage', head, count: rows.length, body: list }) : `    ${head}\n${list}`;
      }).join('\n');
      const head = `<h3 id="day-${d.day}">${esc(dayHeading(d))}</h3>`;
      if (!folded || dayCount < 2) return `    ${head}\n${untimedNote}${body}`;
      const open = firstDay; firstDay = false;
      return fold({ kind: 'day', head, count: sets.length, body: untimedNote + body, open });
    }).filter(Boolean).join('\n')}
  </section>`;
  }

  const sortedActs = [...ed.artists].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  // Where the schedule above already lists every act, the A to Z is a glance.
  // A lineup with no set times can still have printed who played which day, or
  // on which stage: said beside the act, and only what was printed.
  const dayOf = new Map(ed.days.map(d => [d.day, d.label]));
  const printed = a => timed ? '' : [...new Set((a.appearances || []).map(x => [dayOf.get(x.day), stageName.get(x.stageId)].filter(Boolean).join(', ')).filter(Boolean))].map(esc).join('; ');
  const onHtml = a => { const p = printed(a); return p ? `<span class="on">${p}</span>` : ''; };
  const said = timed ? '' : [ed.artists.some(a => a.appearances?.some(x => dayOf.has(x.day))) && 'day', ed.artists.some(a => a.appearances?.some(x => stageName.has(x.stageId))) && 'stage'].filter(Boolean).join(' and ');
  const actRows = sortedActs.map(a => `      <li>${actLink(a)}${onHtml(a)}${alsoHtml(a)}</li>`);
  const open = timed ? 12 : 30, shown = actRows.length > open + 6 ? open : actRows.length;
  const lineup = `
  <section aria-labelledby="lineup-h">
    <h2 id="lineup-h">${esc(fest)} ${year} lineup</h2>
    <p class="note">${actsN(ed.artists.length)}, A to Z.${timed ? ' Each act\'s set is in the schedule above.' : said ? ` The ${said} beside an act ${said.includes(' and ') ? 'are' : 'is'} as the lineup printed ${said.includes(' and ') ? 'them' : 'it'}.` : ''}</p>
    <ul class="acts">
${actRows.slice(0, shown).join('\n')}
    </ul>
${shown < actRows.length ? `    <details class="more">
    <summary>Show the other ${actRows.length - shown} acts</summary>
    <ul class="acts">
${actRows.slice(shown).join('\n')}
    </ul>
    </details>
` : ''}  </section>`;

  // The acts on this bill with the most years at this festival (2 or more in all).
  const regs = ed.artists.map(a => ({ a, ys: otherYears(a) })).filter(r => r.ys.length >= 1)
    .sort((x, y) => y.ys.length - x.ys.length || x.a.name.localeCompare(y.a.name)).slice(0, 10);
  const regulars = regs.length >= 3 ? `
  <section aria-labelledby="regs-h">
    <h2 id="regs-h">Regulars on the ${year} bill</h2>
    <p class="note">Acts from this lineup with the most other years at ${esc(fest)} in Plursky's archive.</p>
    <ul class="regs">
${regs.map(r => `      <li>${actLink(r.a)} <span class="note">${r.ys.length + 1} years: ${yearRange([...r.ys, year].sort((x, y) => x - y))}</span></li>`).join('\n')}
    </ul>
  </section>` : '';

  const fam = familyOf(fid);
  // The editions on either side: who was on both bills, in one line each.
  const mine = billOf(row.id), at = fam.findIndex(e => e.id === row.id);
  const sharedWith = e => {
    if (!e) return '';
    const theirs = billOf(e.id);
    const both = sortedActs.filter(a => (a.performers || []).some(k => mine.has(k) && theirs.has(k)));
    if (!both.length) return '';
    // Two names over the limit are shown rather than counted.
    const shown = both.length > SHARED_SHOWN + 2 ? both.slice(0, SHARED_SHOWN) : both;
    const names = shown.map(actLink);
    return `    <p class="shared"><strong>${both.length} of the ${actsN(ed.artists.length)}</strong> ${both.length === 1 ? 'is' : 'are'} on the <a href="${pageHref(e.id)}">${e.year} bill</a> too: ${shown.length < both.length ? `${names.join(', ')} and ${both.length - shown.length} more` : listJoin(names)}.</p>\n`;
  };
  const shared = sharedWith(fam[at + 1]) + sharedWith(fam[at - 1]);
  const festPage = festPageFor(fid);
  const festPageYear = festPage ? +festPage.slice(-4) : null;
  const years = `
  <section aria-labelledby="years-h">
    <h2 id="years-h">${esc(fest)} through the years</h2>
    <ul class="years">
${festPage && festPageYear > year && !fam.some(e => e.id === festPage) ? `      <li><a class="next" href="/f/${festPage}/">${festPageYear}</a></li>\n` : ''}${fam.map(e => e.id === row.id ? `      <li><strong aria-current="page">${e.year}</strong></li>` : `      <li><a href="${pageHref(e.id)}">${e.year}</a></li>`).join('\n')}
    </ul>
${shared}  </section>`;

  const links = sourceLinks(ed);
  const sources = `
  <section aria-labelledby="src-h">
    <h2 id="src-h">Sources</h2>
    <p class="note">${sourceSentence(row, ed)}</p>
${links.length ? `    <ul class="src">\n${links.map(([u, l]) => `      <li><a href="${esc(u)}" rel="nofollow noopener">${esc(l || u)}</a></li>`).join('\n')}\n    </ul>` : ''}
  </section>`;

  const topActs = ed.artists.filter(a => (row.top || []).includes(a.name)), top = topActs.map(a => a.name);
  const short = SHORT_NAMES[fid], full = short ? `${fest} (${short})` : fest;
  const withTop = topActs.length ? `, with ${listJoin(topActs.map(actLink))}` : '';
  const lead = timed
    ? `${nSets} sets on ${nStages} stage${nStages === 1 ? '' : 's'}${venue ? ` at ${esc(venue)}` : ''}, ${esc(when)}${withTop}.`
    : `${actsN(ed.artists.length)}${venue ? ` at ${esc(venue)}` : ''}, ${esc(when)}${withTop}.`;
  const body = `<main>
<div class="hero"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <a href="/past/">Past festivals</a> › <a href="/past/#${esc(fid)}">${esc(fest)}</a> › <span aria-current="page">${year}</span></nav>
  <span class="stamp">Past edition</span>
  <h1>${esc(fest)} ${year}</h1>
  <p class="meta">${esc(when)}${venue ? ` · ${esc(venue)}` : ''}${street ? ` · ${esc(street)}` : ''}</p>
  <p class="intro">${anyTime ? `${esc(full)} ${year} set times and lineup: ` : timed ? `${esc(full)} ${year} lineup by day and stage: ` : `${esc(full)} ${year} lineup: `}${[lead, introNote(row, ed)].filter(Boolean).join(' ')}</p>
  <div class="ctas"><a class="btn" href="${appHref(row.id)}">Open ${esc(fest)} ${year} in Plursky</a>${festPage && festPageYear > year ? `<a class="btn ghost" href="/f/${festPage}/">${esc(fest)} ${festPageYear}</a>` : ''}${sawFirstLink(row.id)}</div>
</div></div>
<div class="wrap">${schedule}${blew}${lineup}${regulars}${years}${sources}
  <p class="note">In Plursky, Past Festivals keeps this edition with the sets you saw and the photos you took there.</p>
</div>
</main>`;

  const title = anyTime ? `${full} ${year} Set Times & Lineup · Plursky` : `${full} ${year} Lineup · Plursky`;
  const desc = timed
    ? `${full} ${year} ${anyTime ? 'set times' : 'lineup by day and stage'}: ${nSets} sets on ${nStages} stages${venue ? ` at ${venue}` : ''}, ${when}. ${ed.partial ? 'The main stages by day' : 'Every day and stage'}${top.length ? `, with ${listJoin(top)}` : ''}.`
    : `${full} ${year} lineup: ${actsN(ed.artists.length)}${venue ? ` at ${venue}` : ''}, ${when}${top.length ? `, with ${listJoin(top)}` : ''}.`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Plursky', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Past festivals', item: `${ORIGIN}/past/` },
      { '@type': 'ListItem', position: 3, name: `${fest} ${year}`, item: url },
    ] },
    // Google asks every Event for a description: the page's own summary line.
    { '@context': 'https://schema.org', '@type': 'MusicEvent', name: `${fest} ${year}`, url, description: desc,
      startDate: first, endDate: last, eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      ...(eventStatus && { eventStatus: `https://schema.org/${eventStatus}` }),
      ...(venue && { location: { '@type': 'Place', name: venue, ...(address && { address: { '@type': 'PostalAddress', ...address } }) } }),
      performer: sortedActs.filter(a => top.includes(a.name)).concat(sortedActs.filter(a => !top.includes(a.name))).slice(0, 25).map(a => ({ '@type': 'PerformingGroup', name: a.name })) },
  ];
  return { title, desc, url, ld, body, css: ups.length ? UPS_CSS : '', listed: pastPageListed(row) };
}

// Years that had enough acts early link to /first/ with that year picked. Left
// out of the page's fingerprint, like the app banner, so <lastmod> holds still.
const SAW_FIRST_MIN = 3, UPS_SHOWN = 4;
const CLIMBS = readJson(path.join(ROOT, 'data/historical/climbs.json'));
// Only on the pages that have the list, so the others keep their <lastmod>.
const UPS_CSS = '<style>\n  ul.ups { list-style:none; margin:0; padding:0; } ul.ups li { padding:10px 0; border-bottom:1px solid var(--line); } ul.ups li > a, ul.ups li { font-size:17px; font-weight:600; } ul.ups .note { display:grid; grid-template-columns:3.6em minmax(0,1fr); margin:0; font-size:14px; font-weight:400; } ul.ups b { font-variant-numeric:tabular-nums; } ul.ups .hot, a.up { color:var(--flare); } a.up { display:block; width:max-content; font-size:12px; }\n</style>\n';
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const EARLY = new Map(readJson(path.join(ROOT, 'first/data.json')).series.flatMap(s => s.eds.map(e => [e[0], e[2].length])));
function sawFirstLink(id) { return EARLY.get(id) >= SAW_FIRST_MIN ? `<a class="btn ghost" href="/first/#add=${id}">Were you there? See who you saw first</a>` : ''; }
const SAW_FIRST_LINKS = /<a class="btn ghost" href="\/first\/[^>]*>[^<]*<\/a>/g;

// Only on the index, so the edition pages keep their <lastmod>. Each festival is
// a photo tile, two across on a phone; the open one takes the full row and its
// years unfold under the photo.
const TILE_CSS = `<style>
  ul.fests { display:grid; grid-template-columns:repeat(auto-fill,minmax(136px,1fr)); grid-auto-flow:dense; gap:8px; }
  ul.fests > li:has(details[open]) { grid-column:1/-1; }
  ul.fests summary { position:relative; isolation:isolate; display:flex; flex-direction:column; justify-content:flex-end; align-items:flex-start; gap:3px; height:128px; min-height:0; padding:12px; border:0; border-radius:14px; overflow:hidden; background:#1E2829; color:#F5F3ED; }
  ul.fests summary > img { position:absolute; inset:0; z-index:-2; width:100%; height:100%; object-fit:cover; }
  ul.fests summary::before { content:""; position:absolute; inset:0; z-index:-1; background:linear-gradient(180deg,rgba(10,10,10,.06) 20%,rgba(10,10,10,.66) 62%,rgba(10,10,10,.92)); }
  ul.fests strong { font-size:18px; line-height:1.08; max-width:100%; overflow-wrap:break-word; }
  ul.fests summary .n { margin:0; color:#E3DFD5; font-size:13px; }
  ul.fests details.fold > summary::after { position:absolute; right:10px; top:8px; width:26px; height:26px; border-radius:50%; background:rgba(10,10,10,.62); color:#F5F3ED; font-size:19px; line-height:25px; }
  ul.fests summary:focus-visible { outline:3px solid var(--signal); outline-offset:2px; }
  ul.fests details[open] > summary { height:180px; } ul.fests details[open] strong { font-size:26px; }
</style>
`;
const photoOf = fid => existsSync(path.join(ROOT, 'past-photos', `${fid}.webp`)) ? `<img src="/past-photos/${fid}.webp" alt="" width="480" height="320" loading="lazy" decoding="async">` : '';

function indexPage() {
  const fams = [...new Set(INDEX.map(e => e.festivalId))]
    .map(fid => ({ fid, name: INDEX.find(e => e.festivalId === fid).festivalName, eds: familyOf(fid) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  const total = INDEX.length;
  const body = `<main>
<div class="hero"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <span aria-current="page">Past festivals</span></nav>
  <h1>Past festivals</h1>
  <p class="intro">${total} past editions of ${fams.length} festivals: lineups, and set times by day and stage where a schedule was published.</p>
  <div class="ctas"><a class="btn ghost" href="/first/">Who did you see first?</a><a class="btn ghost" href="/birthday/">Who played on your birthday?</a></div>
</div></div>
<div class="wrap">
  <section aria-labelledby="all-h">
    <h2 id="all-h">Every festival, every year</h2>
    <ul class="fests">
${fams.map(f => `      <li id="${esc(f.fid)}"><details class="fold fest"><summary>${photoOf(f.fid)}<strong>${esc(f.name)}</strong> <span class="n">${f.eds.length} year${f.eds.length === 1 ? '' : 's'}</span></summary>
        <div class="yrs">${f.eds.map(e => `<a href="${pageHref(e.id)}">${e.year}</a>`).join(' ')}</div>${festPageFor(f.fid) ? `<p class="note"><a href="/f/${festPageFor(f.fid)}/">${esc(f.name)} ${festPageFor(f.fid).slice(-4)} festival page</a></p>` : ''}</details></li>`).join('\n')}
    </ul>
    <p class="note">A year with fewer than ${MIN_ACTS} acts on record opens in the Plursky app. <a href="/photo-credits.html#g-acl">Photo credits</a></p>
  </section>
</div>
</main>`;
  return { title: 'Past festival lineups & set times · Plursky', desc: `${total} past editions of ${fams.length} festivals: lineups and set times by day and stage.`, url: `${ORIGIN}/past/`, css: TILE_CSS,
    ld: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Past festivals', url: `${ORIGIN}/past/` }, body };
}

const LEDGER = path.join(OUT, 'lastmod.json');
const ledger = existsSync(LEDGER) ? readJson(LEDGER) : {};
const next = {}, files = new Map(), rows = [];
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16);
const emit = (rel, model, k) => {
  const h = hash(shell(model, null).replace(APP_BANNER, '').replace(NOINDEX, '').replace(SAW_FIRST_LINKS, '')), d = ledger[k]?.h === h ? ledger[k].d : TODAY;
  next[k] = { h, d }; files.set(rel, shell(model, d)); if (model.listed !== false) rows.push([model.url, d]);
};
emit('index.html', indexPage(), '_index');
for (const row of INDEX.filter(e => PAGED.has(e.id)).sort((a, b) => a.id.localeCompare(b.id))) emit(`${row.id}/index.html`, editionPage(row), row.id);
files.set('lastmod.json', JSON.stringify(next, null, 1) + '\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.map(([u, d]) => `  <url><loc>${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}
</urlset>
`;

if (CHECK) {
  let bad = 0;
  for (const [rel, body] of files) { const p = path.join(OUT, rel); if (!existsSync(p) || readFileSync(p, 'utf8') !== body) { bad++; if (bad <= 10) console.error(`[past] ✗ stale: past/${rel}`); } }
  if (existsSync(OUT)) for (const d of readdirSync(OUT, { withFileTypes: true })) if (d.isDirectory() && !files.has(`${d.name}/index.html`)) { bad++; console.error(`[past] ✗ orphan: past/${d.name}/`); }
  const sm = path.join(ROOT, 'sitemap-past.xml');
  if (!existsSync(sm) || readFileSync(sm, 'utf8') !== sitemap) { bad++; console.error('[past] ✗ stale: sitemap-past.xml'); }
  if (bad) { console.error(`[past] ✗ ${bad} file(s) differ. Run: node scripts/gen-past-pages.mjs`); process.exit(1); }
  console.log(`[past] ✓ ${PAGED.size} past edition pages + index + sitemap are current`);
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
for (const d of readdirSync(OUT, { withFileTypes: true })) if (d.isDirectory() && !files.has(`${d.name}/index.html`)) rmSync(path.join(OUT, d.name), { recursive: true });
for (const [rel, body] of files) { const p = path.join(OUT, rel); mkdirSync(path.dirname(p), { recursive: true }); writeFileSync(p, body); }
writeFileSync(path.join(ROOT, 'sitemap-past.xml'), sitemap);
console.log(`[past] ${PAGED.size} past edition pages of ${INDEX.length} editions (${INDEX.length - PAGED.size} without a page: under ${MIN_ACTS} acts or already a festival page), ${rows.length - 1} in the sitemap (the rest have no set times and under ${INDEX_MIN_ACTS} acts: noindex)`);
