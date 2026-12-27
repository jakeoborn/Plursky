#!/usr/bin/env node
// Public artist pages, /artists/<key>/ (SPEC-206 B; artist repository spec §6, M7).
//
//   node scripts/gen-artist-pages.mjs          write artists/, sitemap-artists.xml
//   node scripts/gen-artist-pages.mjs --check  exit 1 when anything differs from a fresh build
//
// Everything comes from files already in the repo, never from the web:
//   data/artists/careers.json   billings per artist (the in-app career arc's data)
//   data/artists/registry.json  kind, parents and projects ("also plays as")
//   data.jsx registry            festival names, venues, zones, set-time sources
//   data/artist-photos.js        the photo ledger (documented-reuse rows only)
//   data/artists/facts.json      where an act is from, first release, albums, labels and
//                                side projects (MusicBrainz and Wikidata, public domain)
//
// Rules (each one is asserted by scripts/test-artist-pages.mjs):
//   1. One page per registry key. Keys already fold case, accents and style
//      variants (Fcukers / FCUKERS), and b2b billings are one set with several
//      performers, so the dedupe is the registry's, not redone here.
//   2. A key under review (careers `pending`) gets no page.
//   3. Thin content: a page is generated only for a performer with a timed
//      set since 2026 or billings at two or more festival editions. The rest are
//      listed in the build report, not generated. Of the generated pages, one
//      with fewer than INDEX_MIN_EDITIONS editions is noindex, follow and out of
//      the sitemap (pageListed, scripts/lib/artist-pages.mjs).
//   4. Archived billings carry "as published <date>"; untimed ones read
//      "billed, time TBA". The page never says final, complete, confirmed,
//      every set or all sets.
//   5. A photo shows only from a ledger row with a recorded licence, with its
//      credit line. Otherwise the letter tile.
//   6. No bios, no news, no popularity, no user data. Official links wait for
//      the links ledger (§6.4), which does not exist yet, so there are none
//      and no sameAs.
//   7. <lastmod> moves only when the artist's own page content changes, kept
//      in artists/lastmod.json, never on a version bump.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import { loadRegistry } from './lib/load-registry.mjs';
import '../data/artist-key.js';
import { pageEligible, pageListed, INDEX_MIN_EDITIONS, LIVE_FROM } from './lib/artist-pages.mjs';
import { appStoreHref, appBannerMeta } from './lib/app-store-link.mjs';
import { lookback, chartFrame, clockOfNight, nightMinutes, stageFold, yearRange, careerMap, brandContext, runText } from './lib/career-lookback.mjs';
import { sourceShort } from './historical/unofficial.mjs';

const { artistKey } = globalThis.PlurskyArtistKey;
const ROOT = process.cwd();
const CHECK = process.argv.includes('--check');
const ORIGIN = 'https://plursky.com';
const OUT = path.join(ROOT, 'artists');
const LEDGER = path.join(OUT, 'lastmod.json');
const TODAY = new Date().toISOString().slice(0, 10);

const careers = JSON.parse(readFileSync(path.join(ROOT, 'data/artists/careers.json'), 'utf8'));
const registry = JSON.parse(readFileSync(path.join(ROOT, 'data/artists/registry.json'), 'utf8'));
const regByKey = new Map(registry.map(r => [r.key, r]));
const { REG, DS } = loadRegistry(ROOT);
const cfgOf = new Map(REG.map(e => [e.config.id, e]));
const photoCtx = { window: {} };
vm.runInNewContext(readFileSync(path.join(ROOT, 'data/artist-photos.js'), 'utf8'), photoCtx);
const PHOTOS = photoCtx.window.PLURSKY_ARTIST_PHOTOS || {};
// Links go only to pages that exist, so a half-written f/ (the festival generator empties it first)
// would quietly drop thousands of them. Stop instead.
{
  const made = REG.filter(e => existsSync(path.join(ROOT, 'f', e.config.id, 'index.html'))).length;
  const listed = (readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').match(/\/f\/[a-z0-9-]+\/<\/loc>/g) || []).length;
  if (made < listed) { console.error(`[artists] f/ holds ${made} festival pages and the sitemap lists ${listed}: run gen-festival-pages.mjs first, not at the same time`); process.exit(1); }
}
// Each act's own Spotify artist id, as Wikidata records it. artist-face.js
// shows a Spotify photo only when Spotify's answer is this artist, or the only
// one by that name.
const SPOTIFY_IDS = JSON.parse(readFileSync(path.join(ROOT, 'data/artist-photos/spotify-ids.json'), 'utf8'));
// Acts a festival lists as unlinked (chrome.jsx nameLookupHeld): never looked up by name.
// Nor are the billings a person found to share a better-known act's name (hold.json).
const HELD = new Set([
  ...Object.values(DS).flatMap(d => (d.artists || []).filter(a => a.unlinked).map(a => artistKey(a.name))),
  ...JSON.parse(readFileSync(path.join(ROOT, 'data/artist-photos/hold.json'), 'utf8')).keys,
]);
const FACTS = JSON.parse(readFileSync(path.join(ROOT, 'data/artists/facts.json'), 'utf8')).artists;
const hasFestPage = id => existsSync(path.join(ROOT, 'f', id, 'index.html'));
// A past edition's own page (/past/<id>/), once that generator has written it.
const hasPastPage = id => existsSync(path.join(ROOT, 'past', id, 'index.html'));
const festHref = id => hasFestPage(id) ? `/f/${id}/` : hasPastPage(id) ? `/past/${id}/` : null;
const festLink = f => { const h = festHref(f.id); return h ? `<a href="${esc(h)}">${esc(f.name)}</a>` : esc(f.name); };

// The library's edition files say where a past year's times came from. A
// year read from a fan timetable or an article names that source on its row.
const HIST = path.join(ROOT, 'data/historical/editions');
const viaOf = new Map();
let LIB_LAST = '';
for (const fn of readdirSync(HIST).filter(f => f.endsWith('.json'))) {
  const ed = JSON.parse(readFileSync(path.join(HIST, fn), 'utf8'));
  for (const d of ed.days || []) if (d.date > LIB_LAST) LIB_LAST = d.date;
  if (ed.provenance?.unofficial && ed.provenance.source && ed.sets?.length) viaOf.set(ed.id, sourceShort(ed.provenance.source));
}
// The look-back compares only what has been played: rows dated up to the last
// day the library holds. Read from the data, never from today, so --check
// gives the same answer on any day.
const AS_OF = (() => { const d = new Date(`${LIB_LAST}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();

const BRANDS = brandContext(careers, AS_OF);

// careers billing row: [id, festIdx, date, stage, start, end, setTag, role, closing,
//   mainStage, partners, published, openEnd, liveId, date2?]
const B = r => ({ id: r[0], fest: careers.festivals[r[1]], date: r[2], stage: r[3], start: r[4], end: r[5], setTag: r[6],
  role: r[7], partners: r[10] || [], published: r[11], openEnd: !!r[12], liveId: r[13], bill: r[15] });

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayLabel = d => { const [y, m, dd] = String(d).split('-').map(Number); return y && m && dd ? `${MON[m - 1]} ${dd}, ${y}` : ''; };
const clock = t => { if (!t) return ''; const [h, m] = t.split(':').map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const nameOf = k => careers.artists[k]?.n || careers.names[k] || k;

// Rule 2 and rule 3, shared with gen-festival-pages.mjs (scripts/lib/artist-pages.mjs).
const keys = Object.keys(careers.artists).sort();
const pages = [], skipped = { 'under review': 0, 'one edition, no timed set since 2026': 0 };
for (const k of keys) {
  const e = pageEligible(careers.artists[k], careers.festivals);
  if (e.ok) pages.push(k); else skipped[e.why]++;
}
const onSite = new Set(pages);

// Lineup mates: who else with a page is billed at the same edition. Bigger
// careers (more editions) first, then name, so the pick is stable between
// builds. Gives each page links to its neighbours, for visitors and crawlers.
const MATES_PER_ED = 8, MATES_EDS = 3;
const edCount = new Map(pages.map(k => [k, new Set(careers.artists[k].b.map(r => r[1])).size]));
const byEdition = new Map();
for (const k of pages) for (const r of careers.artists[k].b) {
  const f = careers.festivals[r[1]]; if (!f) continue;
  if (!byEdition.has(f.id)) byEdition.set(f.id, new Set());
  byEdition.get(f.id).add(k);
}
const rankMates = (x, y) => edCount.get(y) - edCount.get(x) || nameOf(x).localeCompare(nameOf(y)) || (x < y ? -1 : 1);
function matesOf(key, fests, skip) {
  const out = [], seen = new Set([key, ...skip]);
  for (const f of fests) {
    if (out.length >= MATES_EDS) break;
    const ks = [...(byEdition.get(f.id) || [])].filter(k => !seen.has(k)).sort(rankMates).slice(0, MATES_PER_ED);
    if (!ks.length) continue;
    ks.forEach(k => seen.add(k));
    out.push({ fest: f, ks });
  }
  return out;
}
// A title names at most three festivals, so Google shows it whole.
const TITLE_FESTS = 3;
const bareName = f => f.name.replace(/ 20\d{2}$/, '');
const festList = (fs, max = TITLE_FESTS) => {
  const names = fs.map(bareName);
  return names.length > max ? `${names.slice(0, max).join(', ')} & ${names.length - max} more` : names.join(', ');
};

function photoFor(key) {
  const p = PHOTOS[key];
  if (!p || !p.author || !p.sourceUrl || !p.asset) return null;
  // An official publication carries no licence (the page is not a grant); every other row does.
  return (p.source === 'official' ? p.publisher : p.license && p.licenseUrl) ? p : null;
}

// A festival that published its lineup without a day split carries one
// day bucket labelled TBA (dayDates[1].short === "TBA"). Its date is the
// festival's first day only as a placeholder, so an artist page prints the
// festival's dates and "day TBA", never an opening-day appearance.
function tbaDates(festId) {
  const c = cfgOf.get(festId)?.config, v = Object.values(c?.dayDates || {});
  return v.length === 1 && v[0].short === 'TBA' && c.dates ? c.dates : null;
}
// The date cell of a row. <time datetime> states one exact day to anything
// reading the markup, so a row whose day is not published carries none: the
// festival has no day split (tbaDates), or this act has no day in it.
function whenCell(b) {
  const t = b.fest && (tbaDates(b.fest.id) || (!b.date && cfgOf.get(b.fest.id)?.config?.dates));
  return t ? `<span class="tba">${esc(t)} (day TBA)</span>` : `<time datetime="${esc(b.date)}">${esc(dayLabel(b.date))}</time>`;
}

// Up to this many past billings are listed open; more fold by year.
const HISTORY_OPEN = 8;
// Who is on the same stage right before and right after a set, for the years
// the app carries live. Named only where both sets have a start and an end, the
// gap is half an hour or less, nothing else overlaps the set on that stage, and
// an act in the neighbouring set has a page here. The set-time tables have
// this; an artist page is where someone looks for it.
const NEAR_GAP = 30;
const stageNight = b => `${b.fest.id}|${b.date}|${stageFold(b.stage)}`;
const slotOf = b => { const from = nightMinutes(b.start); let to = nightMinutes(b.end); if (from == null || to == null || b.openEnd) return null; if (to <= from) to += 1440; return { from, to }; };
const onStage = new Map();
for (const k of keys) for (const row of careers.artists[k].b) {
  const b = B(row);
  if (!(b.fest?.year >= LIVE_FROM) || !b.start || !b.stage) continue;
  const at = stageNight(b);
  if (!onStage.has(at)) onStage.set(at, new Map());
  const sets = onStage.get(at);
  if (!sets.has(b.id)) sets.set(b.id, { id: b.id, slot: slotOf(b), ks: [] });
  sets.get(b.id).ks.push(k);
}
function neighbours(key, b) {
  const me = b.start && b.stage && slotOf(b);
  const sets = me && [...onStage.get(stageNight(b)).values()].filter(s => s.id !== b.id);
  if (!sets || sets.some(s => !s.slot || (s.slot.from < me.to && s.slot.to > me.from))) return '';
  const pick = xs => { const [s, tie] = xs; return s && !(tie && tie.gap === s.gap) && s.gap <= NEAR_GAP && !s.ks.includes(key) && s.ks.some(k => onSite.has(k)) ? s.ks.map(link).join(' and ') : ''; };
  const near = f => pick(sets.map(s => ({ ...s, gap: f(s.slot) })).filter(s => s.gap >= 0).sort((x, y) => x.gap - y.gap));
  const before = near(t => me.from - t.to), after = near(t => t.from - me.to);
  return before || after ? ` <span class="near">Same stage: ${[before && `${before} right before`, after && `${after} right after`].filter(Boolean).join(', ')}</span>` : '';
}

function setLine(b) {
  const time = b.start ? `${clock(b.start)}${b.end && !b.openEnd ? `–${clock(b.end)}` : ''}` : untimed(b.bill) || 'billed, time TBA';
  return [b.stage, time].filter(Boolean).join(' · ');
}

function artistPage(key) {
  const a = careers.artists[key], r = regByKey.get(key) || {};
  const name = a.n, bs = a.b.map(B);
  // Years the app carries live (LIVE_FROM on) get a section each, newest
  // first, and the newest one names the page. The year comes from the
  // billings, never the clock, so no page goes stale on New Year's Day.
  const now = bs.filter(b => b.fest?.year >= LIVE_FROM);
  const past = bs.filter(b => b.fest?.year < LIVE_FROM);
  const seasons = [...new Set(now.map(b => b.fest.year))].sort((x, y) => y - x).map(year => {
    const rows = now.filter(b => b.fest.year === year);
    // "set times" only where a row of that year is actually timed; untimed
    // billings are a lineup, not a schedule (Instinct #480 review: 65 pages overclaimed).
    return { year, rows, timed: rows.some(b => b.start), fests: [...new Map(rows.map(b => [b.fest.id, b.fest])).values()] };
  });
  const [top] = seasons, olderTimed = top && !top.timed && seasons.find(s => s.timed);
  const title = top
    ? `${name} ${top.timed ? `set times ${top.year}` : `${top.year} lineup`}: ${festList(top.fests, olderTimed ? 2 : TITLE_FESTS)}${olderTimed ? ` + ${olderTimed.year} set times` : ''} · Plursky`
    : `${name} festival history · Plursky`;
  const pastEds = new Set(past.map(b => b.fest.id)).size;
  const years = past.map(b => b.fest.year).filter(Boolean);
  const intro = top
    ? `${name} is billed at ${seasons.map(s => `${s.fests.map(bareName).join(', ').replace(/, ([^,]*)$/, ' and $1')} in ${s.year}`).join(', and at ')}.`
    : `${name} is billed at ${pastEds} past festival edition${pastEds === 1 ? '' : 's'} in Plursky's records, ${Math.min(...years) === Math.max(...years) ? `${pastEds === 1 ? '' : 'all '}in ${years[0]}` : `${Math.min(...years)} to ${Math.max(...years)}`}.`;

  // The search result's text answers when and where: each set's day, start and
  // stage, as many as fit. The page's own intro stays the short list.
  const DESC_MAX = 158;
  const timedSeason = seasons.find(s => s.timed);
  let desc = intro;
  if (!top && years.length) {
    const eds = [...new Map([...past].sort((x, y) => y.fest.year - x.fest.year || (y.date > x.date ? 1 : -1)).map(b => [b.fest.id, b.fest])).values()];
    const tail = `${past.some(b => b.start) ? ' Stages and set times' : ' Lineups'} by year, ${yearRange([...new Set(years)])}.`;
    let n = Math.min(4, eds.length);
    const line = n => `${name} on festival lineups: ${eds.slice(0, n).map(f => f.name).join(', ')}${eds.length > n ? ` and ${eds.length - n} more` : ''}.${tail}`;
    while (n > 1 && line(n).length > DESC_MAX) n--;
    desc = line(n);
  }
  if (timedSeason) {
    const lead = top.timed ? '' : `${top.year} lineup: ${festList(top.fests, 2)}. `;
    const bits = timedSeason.rows.filter(b => b.start).map(b => `${bareName(b.fest)}, ${tbaDates(b.fest.id) || !b.date ? '' : `${dayLabel(b.date).replace(/,.*/, '')}, `}${clock(b.start)}${b.stage ? `, ${b.stage}` : ''}`);
    const head = `${name} ${lead}${timedSeason.year} set times: `;
    let n = 1;
    while (n < bits.length && `${head}${bits.slice(0, n + 1).join('; ')}${n + 1 < bits.length ? ` and ${bits.length - n - 1} more` : ''}.`.length <= DESC_MAX) n++;
    desc = `${head}${bits.slice(0, n).join('; ')}${n < bits.length ? ` and ${bits.length - n} more` : ''}.`;
  }

  // 1. One section per live year, one block per festival, with its zone and source line.
  const festBlock = f => {
    const e = cfgOf.get(f.id), cfg = e?.config || {};
    const rows = now.filter(b => b.fest.id === f.id);
    const src = cfg.scheduleSource || cfg.lineupSource;
    const srcLine = src?.url
      ? `${cfg.scheduleSource?.url && rows.some(b => b.start) ? 'Set times' : 'Lineup'} from <a href="${esc(src.url)}" rel="noopener">${src.official === true ? 'the official site' : 'a community source'}</a>.`
      : '';
    const head = hasFestPage(f.id) ? `<a href="/f/${esc(f.id)}/">${esc(f.name)}</a>` : esc(f.name);
    return `    <h3>${head}</h3>
    <ul class="sets">
${rows.map(b => `      <li>${whenCell(b)}<span>${esc(setLine(b))}${cfg.tzAbbr && b.start ? ` <span class="tz">${esc(cfg.tzAbbr)}</span>` : ''}${b.partners.length ? ` <span class="with">with ${b.partners.map(link).join(', ')}</span>` : ''}${neighbours(key, b)}</span></li>`).join('\n')}
    </ul>
${srcLine ? `    <p class="note">${srcLine}</p>\n` : ''}`;
  };
  const seasonHtml = seasons.map(s => `  <section aria-labelledby="y${s.year}-h">\n    <h2 id="y${s.year}-h">${s.timed ? `${s.year} set times` : `${s.year} lineup`}</h2>\n${s.fests.map(festBlock).join('')}  </section>\n`).join('');

  // 2. History by year, newest first. Archived rows carry their snapshot date.
  const byYear = new Map();
  for (const b of past) { const y = b.fest.year; if (!byYear.has(y)) byYear.set(y, []); byYear.get(y).push(b); }
  const archived = past.some(b => b.published);
  // A long history folds by year; a short one stays open.
  const fold = past.length > HISTORY_OPEN && byYear.size > 1;
  const yearHead = y => { const n = new Set(byYear.get(y).map(b => b.fest.id)).size; return `<h3>${y}</h3> <span>${n} festival${n === 1 ? '' : 's'}</span>`; };
  const history = [...byYear.keys()].sort((x, y) => y - x).map(y => `${fold ? `    <details class="more yr"><summary>${yearHead(y)}</summary>` : `    <h3>${y}</h3>`}
    <ul class="sets">
${byYear.get(y).map(b => `      <li>${whenCell(b)}<span><strong>${festLink(b.fest)}</strong> · ${esc(setLine(b))}${b.published ? ` · <span class="pub">as published</span>` : ''}${viaOf.has(b.fest.id) ? ` <span class="via">via ${esc(viaOf.get(b.fest.id))}</span>` : ''}${b.partners.length ? ` <span class="with">with ${b.partners.map(link).join(', ')}</span>` : ''}</span></li>`).join('\n')}
    </ul>
${fold ? '    </details>\n' : ''}`).join('');

  // 3. Billed partners (b2b and co-billed sets), most shared first.
  const pc = new Map();
  for (const b of bs) for (const p of b.partners) pc.set(p, (pc.get(p) || 0) + 1);
  const partners = [...pc].sort((x, y) => y[1] - x[1] || nameOf(x[0]).localeCompare(nameOf(y[0])));
  const also = [...(r.parents || []), ...(r.projects || [])].filter(k => k !== key);

  // Lineup mates: live years first, then the past, newest first.
  const edOrder = [...new Map([...seasons.flatMap(s => s.rows), ...[...past].sort((x, y) => y.fest.year - x.fest.year || (y.date > x.date ? 1 : -1))]
    .map(b => [b.fest.id, b.fest])).values()];
  const mates = matesOf(key, edOrder, [...partners.map(([k]) => k), ...also]);
  const matesHtml = mates.length ? `  <section aria-labelledby="mates-h">
    <h2 id="mates-h">Also on these lineups</h2>
${mates.map(m => `    <p class="mates"><strong>${festLink(m.fest)}</strong> · ${m.ks.map(link).join(', ')}</p>`).join('\n')}
  </section>
` : '';

  const L = lookback(a.b, careers.festivals, AS_OF, BRANDS), facts = FACTS[key];
  const look = lookbackHtml(name, L);

  const photo = photoFor(key);
  const ask = !photo && r.kind === 'performer' && !HELD.has(key);
  const tile = `<div class="tile"${ask ? ` data-face="${esc(name)}"${SPOTIFY_IDS[key] ? ` data-spotify="${esc(SPOTIFY_IDS[key].id)}"` : ''}` : ''} aria-hidden="true">${esc((name.match(/[\p{L}\p{N}]/u) || ['?'])[0].toUpperCase())}</div>`;
  const pic = photo
    ? `<figure class="pic"><img src="/${esc(photo.asset)}" alt="${esc(name)}" width="160" height="160" loading="eager"></figure>`
    : tile;
  // The name is as large as its longest word allows, and the photo is held on the
  // face the ledger measured.
  const longest = Math.max(...name.split(/\s+/).map(w => [...w].length));
  const [fx, fy, fw] = photo?.face || [];
  const heroVars = `--w:${longest}` + (photo?.face ? `;--fp:${Math.round((fx + fw / 2) * 100)}% ${Math.round(Math.max(0, fy - .05) * 100)}%` : '');
  // The next festival they play, or the last one when none is ahead. Counted from a
  // week after AS_OF: the library adds an edition some days after it ends, and a
  // rerun on another day must write the same page.
  const openable = now.filter(b => b.liveId && cfgOf.get(b.fest.id)?.available)
    .map(b => ({ ...b, at: cfgOf.get(b.fest.id).config })).sort((x, y) => (x.at.startMs || 0) - (y.at.startMs || 0));
  const open = openable.find(b => b.at.endMs >= Date.parse(AS_OF) + 7 * 864e5) || openable.at(-1);
  const openHref = open ? `/?f=${esc(open.fest.id)}&amp;artist=${esc(open.liveId)}` : '/';

  const url = `${ORIGIN}/artists/${key}/`;
  // A profile, not an event page: the sets are listed as text, and event
  // markup belongs to the festival guides (/f/, /past/).
  const ld = { '@context': 'https://schema.org', '@type': 'MusicGroup', name, ...(r.was ? { alternateName: r.was } : {}), url };
  const crumbs = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Plursky', item: `${ORIGIN}/` },
    { '@type': 'ListItem', position: 2, name: 'Artists', item: `${ORIGIN}/artists/` },
    { '@type': 'ListItem', position: 3, name, item: url }] };

  const body = `<main>
<div class="hero act${photo ? ' pix' : ''}" style="${heroVars}"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <a href="/artists/">Artists</a> › <span aria-current="page">${esc(name)}</span></nav>
  <div class="head">${pic}<div>
  <h1>${esc(name)}</h1>
  <p class="intro">${esc(intro)}</p>
${r.was ? `  <p class="note">Formerly billed as ${esc(r.was)}.</p>\n` : ''}${facts ? backgroundLine(facts) : ''}${heroStats(L, bs)}${also.length ? `  <p class="note">Also billed as ${also.map(link).join(', ')}.</p>\n` : ''}  <p class="go"><a class="btn primary" href="${openHref}">Open in Plursky</a></p>
  </div></div>
</div></div>
<div class="wrap">
${seasonHtml}${look}${facts ? musicHtml(name, facts, L) : ''}${history ? `  <section aria-labelledby="hist-h">\n    <h2 id="hist-h">Festival history in Plursky's records</h2>\n${history}  </section>\n` : ''}${partners.length ? `  <section aria-labelledby="with-h">\n    <h2 id="with-h">Billed with</h2>\n    <ul class="partners">\n${partners.map(([k, n]) => `      <li>${link(k)} <span class="note">${n} set${n === 1 ? '' : 's'}</span></li>`).join('\n')}\n    </ul>\n  </section>\n` : ''}${matesHtml}${archived ? `  <p class="note foot">Past schedules are shown as each festival printed them on its official site or its own social account, or, where a row names one, as the fan-made timetable or article it was read from. They may differ from what was played on the night.</p>\n` : ''}  <footer><p><a href="/artists/">All artists</a> · <a href="/welcome/#festivals">All festivals</a> · <a href="${appStoreHref('web-artist')}">Get the app</a>${photo ? ` · <a href="/photo-credits.html#a-${esc(key)}">Photo credit</a>` : ''}</p></footer>
</div>
</main>`;
  return { title, desc, url, ld: [ld, crumbs], body, listed: pageListed(a, careers.festivals) };
}

// ── The career look-back (scripts/lib/career-lookback.mjs) ────────────
// Hero numbers, the start-time chart, the claims and one timeline per
// festival played in two or more years. Markup only: no <ul class="sets">,
// so the billing rows below stay the one list the page gate counts.
function heroStats(L, bs) {
  const brands = new Set(bs.map(b => b.fest.brand)).size, eds = new Set(bs.map(b => b.fest.id)).size;
  const ys = L.played.map(x => x.year).filter(Boolean);
  const cells = [[brands, brands === 1 ? 'festival' : 'festivals'], [eds, eds === 1 ? 'festival edition' : 'festival editions']];
  if (ys.length) cells.push([Math.min(...ys) === Math.max(...ys) ? `${ys[0]}` : `${Math.min(...ys)}–${String(Math.max(...ys)).slice(2)}`, 'years on lineups']);
  if (L.timed.length) cells.push([L.timed.length, L.timed.length === 1 ? 'timed set played' : 'timed sets played']);
  return `  <dl class="stats">${cells.map(([v, k]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>\n`;
}

// Behind the chart, the sky at each hour: afternoon at the foot, night, then sunrise.
const SKY = [[12, '#35566E'], [16, '#3A4F70'], [18.5, '#6E3F63'], [20, '#46284F'], [22, '#18193A'], [24, '#0B1226'], [28, '#0E1A33'], [30, '#55405C'], [32, '#8A5B50']];
const sky = fr => `linear-gradient(0deg,${SKY.map(([h, c]) => `${c} ${((h * 60 - fr.lo) / (fr.hi - fr.lo) * 100).toFixed(0)}%`).join(',')})`;

function chartHtml(name, L) {
  if (L.byYear.length < 2) return '';
  const fr = chartFrame(L.timed), y0 = L.byYear[0].year, y1 = L.byYear[L.byYear.length - 1].year, N = y1 - y0 + 1;
  const top = n => ((fr.hi - n) / (fr.hi - fr.lo) * 100).toFixed(2), left = i => ((i + 0.5) / N * 100).toFixed(2);
  const hours = [];
  for (let h = fr.lo; h <= fr.hi; h += 60) hours.push(h);
  const step = hours.length > 8 ? 2 : 1;
  const dots = L.byYear.flatMap(b => {
    const k = b.sets.length, band = 100 / N, gap = Math.min(band * 0.55 / Math.max(k, 1), 1.8);
    return [...b.sets].sort((p, q) => String(p.date).localeCompare(String(q.date))).map((x, j) => {
      const l = (Number(left(b.year - y0)) + (j - (k - 1) / 2) * gap).toFixed(2);
      const t = `${x.fest.name}${x.stage ? `, ${x.stage}` : ''}, ${clockOfNight(x.n)}${x.main ? ', main stage' : ''}${x.closing ? ', closed the stage' : ''}`;
      return `<span class="dot${x.main ? ' main' : ''}${x.closing ? ' close' : ''}" style="left:${l}%;top:${top(x.n)}%" title="${esc(t)}"></span>`;
    });
  });
  const pts = L.byYear.map(b => `${(Number(left(b.year - y0)) * 10).toFixed(1)},${(Number(top(b.median)) * 10).toFixed(1)}`).join(' ');
  const yrs = [];
  for (let y = y0; y <= y1; y++) yrs.push(y);
  const lab = (y, i) => (N > 10 && i % 2 === 1 && y !== y1) ? '' : (N > 6 ? `’${String(y).slice(2)}` : `${y}`);
  const a = L.byYear[0], z = L.byYear[L.byYear.length - 1];
  const aria = `${name}'s set start times by year, ${y0} to ${y1}. Median start ${clockOfNight(a.median)} in ${a.year}, ${clockOfNight(z.median)} in ${z.year}.`;
  return `    <figure class="chart" aria-label="${esc(aria)}">
      <div class="plot" style="--sky:${sky(fr)}">
${hours.map((h, i) => `        <span class="grid" style="top:${top(h)}%"></span>${i % step === 0 ? `<span class="yl" style="top:${top(h)}%">${esc(clockOfNight(h).replace(':00', ''))}</span>` : ''}`).join('\n')}
        <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" fill="none" vector-effect="non-scaling-stroke"/></svg>
        ${dots.join('')}
      </div>
      <div class="xl" aria-hidden="true">${yrs.map((y, i) => `<span style="left:${left(i)}%">${lab(y, i)}</span>`).join('')}</div>
      <figcaption><span><i class="k dot-k"></i>a timed set</span><span><i class="k line-k"></i>median start that year</span>${L.timed.some(x => x.closing) ? '<span><i class="k close-k"></i>closed the stage</span>' : ''}${L.timed.some(x => x.main) ? '<span><i class="k main-k"></i>main stage</span>' : ''}<span>Later sets sit higher. A set after midnight counts with the night before.</span></figcaption>
    </figure>
`;
}

// One line per distinct set in a year: a set printed the same on both
// weekends (ACL, Coachella) reads once, with "both weekends" or "×N".
// What is known of a set with no start of its own: when its bill began, or
// that published times differ. One wording for the history and the look-back.
function untimed(bill) {
  return bill ? `on a bill from ${clock(bill)}` : bill === 0 ? 'published times differ' : '';
}
function setChips(sets) {
  const groups = [];
  for (const x of sets) {
    const g = groups.find(g => g.x.stage === x.stage && g.x.start === x.start && g.x.end === x.end && g.x.bill === x.bill && g.x.closing === x.closing && g.x.main === x.main);
    if (g) { g.n++; g.dates.push(x.date); } else groups.push({ x, n: 1, dates: [x.date] });
  }
  return groups.map(({ x, n, dates }) => {
    const weeks = n === 2 && dates[0] && dates[1] && Math.abs(Date.parse(dates[1]) - Date.parse(dates[0])) === 7 * 864e5;
    const t = x.start ? `${clock(x.start)}${x.end && !x.openEnd ? `–${clock(x.end)}` : ''}` : untimed(x.bill) || 'time TBA';
    return `<span class="set"><span class="stg">${esc(x.stage || 'Stage TBA')}</span><span class="tm">${esc(t)}</span>${weeks ? '<span class="rep">both weekends</span>' : n > 1 ? `<span class="rep">×${n}</span>` : ''}${x.main ? '<span class="tag">main stage</span>' : ''}${x.closing ? '<span class="tag close">closed the stage</span>' : ''}</span>`;
  }).join('');
}

function festTimeline(F) {
  const head = F.steps[F.steps.length - 1].sets[0].fest;
  return `      <article class="fest">
        <h4>${esc(F.name)} <span>${F.years.length} years · ${esc(yearRange(F.years))}</span></h4>
        <p class="run">${esc(runText(F.run).replace(/^on/, 'On'))}.</p>
        <ol class="steps">
${F.steps.map(st => {
    const mv = st.move, bits = [];
    if (mv?.text) bits.push(mv.shift >= 15 ? `<b class="up">↑ ${esc(mv.text)}</b>` : mv.shift <= -15 ? `<b class="dn">↓ ${esc(mv.text)}</b>` : `<b>${esc(mv.text)}</b>`);
    if (mv?.stageChange) bits.push('new stage');
    if (mv?.toMain) bits.push('to the main stage');
    const yr = festHref(st.sets[0].fest.id) ? `<a href="${esc(festHref(st.sets[0].fest.id))}">${st.year}</a>` : `${st.year}`;
    return `          <li><span class="yr">${yr}</span><span class="body">${bits.length ? `<span class="mv">${bits.join(' · ')}</span>` : ''}${setChips(st.sets)}</span></li>`;
  }).join('\n')}
        </ol>
      </article>
`;
}

// Every festival and year at a glance: one row per festival, one column per
// year, the cell the strongest slot that year (careerMap in the lib). A table,
// so a screen reader reads festival, year and slot together.
const TIER_TEXT = { close: 'closed the stage', timed: 'a timed set', billed: 'billed, time not published' };
function mapHtml(name, L) {
  const M = careerMap(L);
  if (!M || M.y1 === M.y0) return '';
  const yrs = [];
  for (let y = M.y0; y <= M.y1; y++) yrs.push(y);
  const N = yrs.length, lab = (y, i) => (N > 9 && i % 2 === 1 && y !== M.y1) ? '' : `’${String(y).slice(2)}`;
  const used = new Set(M.rows.flatMap(r => [...r.cells.values()].map(c => c.tier)));
  const cell = (r, y) => {
    const c = r.cells.get(y);
    if (!c) return '<td></td>';
    const x = c.sets[0], what = c.sets.map(s => [r.once ? s.fest.name : '', s.stage, s.start ? clock(s.start) : ''].filter(Boolean).join(' ')).filter(Boolean);
    const t = `${r.once ? y : `${r.name} ${y}`}: ${TIER_TEXT[c.tier]}${what.length ? ` (${[...new Set(what)].slice(0, 3).join(', ')}${new Set(what).size > 3 ? ', …' : ''})` : ''}`;
    const h = r.once && new Set(c.sets.map(s => s.fest.id)).size > 1 ? null : festHref(x.fest.id);
    const dot = `<span class="m ${c.tier}" aria-hidden="true"></span><span class="vh">${esc(TIER_TEXT[c.tier])}</span>`;
    return `<td title="${esc(t)}">${h ? `<a href="${esc(h)}">${dot}</a>` : dot}</td>`;
  };
  return `    <figure class="cmap${N > 13 ? ' dense' : ''}">
      <table>
        <colgroup><col class="nm">${yrs.map(() => '<col>').join('')}</colgroup>
        <caption class="vh">${esc(name)}'s festivals by year, ${M.y0} to ${M.y1}</caption>
        <thead><tr><th scope="col"><span class="vh">Festival</span></th>${yrs.map((y, i) => `<th scope="col"><abbr title="${y}">${lab(y, i)}</abbr></th>`).join('')}</tr></thead>
        <tbody>
${M.rows.map(r => `          <tr${r.once ? ' class="once"' : ''}><th scope="row">${esc(r.name)}</th>${yrs.map(y => cell(r, y)).join('')}</tr>`).join('\n')}
        </tbody>
      </table>
      <figcaption>${['close', 'timed', 'billed'].filter(t => used.has(t)).map(t => `<span><i class="m ${t}"></i>${esc(TIER_TEXT[t])}</span>`).join('')}<span>A blank year is one with no billing in Plursky's records.</span></figcaption>
    </figure>
`;
}

function lookbackHtml(name, L) {
  if (L.played.length < 2) return '';
  const facts = L.facts.length ? `    <dl class="facts">
${L.facts.map(f => `      <div data-fact="${f.k}"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd><dd class="sub">${esc(f.sub)}</dd></div>`).join('\n')}
    </dl>
` : '';
  // The map above already gives each festival and year; the full timelines open on request.
  const n = L.festivals.length;
  const fests = n ? `    <details class="more"><summary>Year by year at ${n === 1 ? esc(L.festivals[0].name) : `${n} festivals`}</summary>
    <p class="note">Each year's stages and start times. The arrow compares that year's latest set with the year before's. Times are as each source printed them, in the festival's own time zone.</p>
    <div class="fests">
${L.festivals.map(festTimeline).join('')}    </div>
    </details>
` : '';
  const chart = chartHtml(name, L), cmap = mapHtml(name, L);
  return `  <section aria-labelledby="look-h" class="look">
    <h2 id="look-h">Career look-back</h2>
    <p class="lede">When and where ${esc(name)} has played, from ${new Set(L.played.map(x => x.fest.id)).size} festival editions in Plursky's records.</p>
${facts}${cmap ? `    <h3>Every festival, every year</h3>\n${cmap}` : ''}${chart ? `    <h3>Start time by year</h3>\n${chart}` : ''}${fests}  </section>
`;
}

// ── Releases and background (data/artists/facts.json) ─────────────────
// Who the act is off the festival grounds: where they are from, the first
// release, labels, side projects, and each album beside that year's lineups.
// Titles sit in <cite>, so the wording gates read our words and not theirs.
const factName = p => (p[1] ? link2(p[1], p[0]) : esc(p[0]));
const link2 = (k, label) => (onSite.has(k) ? `<a href="/artists/${esc(k)}/">${esc(label)}</a>` : esc(label));
const andList = xs => xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
function backgroundLine(f) {
  const bits = [];
  if (f.from && f.from[0] !== 'Home base') bits.push(`${f.from[0]} ${esc(f.from[1])}${f.since && f.from[0] === 'Formed in' ? ` in ${f.since}` : ''}.`);
  if (f.first) bits.push(`Releases back to ${f.first[2]}.`);
  return bits.length ? `  <p class="note bg">${bits.join(' ')}</p>\n` : '';
}
const ALBUMS_OPEN = 8, NAMES_MAX = 6;
function musicHtml(name, f, L) {
  const cards = [];
  const add = (k, label, value, sub) => cards.push(`      <div data-music="${k}"><dt>${label}</dt><dd>${value}</dd>${sub ? `<dd class="sub">${sub}</dd>` : ''}</div>`);
  if (f.from) add('from', f.from[0], esc(f.from[1].replace(/\bthe /, '')), f.since ? `together since ${f.since}` : '');
  if (f.first) add('first', 'Earliest release listed', `<cite>${esc(f.first[0])}</cite>`, `${f.first[1]}, ${f.first[2]}`);
  if (f.labels) add('labels', f.labels.length === 1 ? 'Founded the label' : 'Founded the labels', `<cite>${andList(f.labels.slice(0, NAMES_MAX).map(esc))}</cite>`);
  if (f.projects) add('projects', 'Bands and side projects', `<cite>${andList(f.projects.slice(0, NAMES_MAX).map(factName))}</cite>`);
  if (f.aliases) add('aliases', 'Also records as', `<cite>${andList(f.aliases.slice(0, NAMES_MAX).map(factName))}</cite>`);
  const eds = y => new Set(L.played.filter(x => x.year === y).map(x => x.fest.id)).size;
  const row = ([t, y]) => { const n = eds(y); return `        <li><span class="yr">${y}</span><span><cite>${esc(t)}</cite>${n ? ` <span class="fy">on ${n} festival lineup${n === 1 ? '' : 's'} that year</span>` : ''}</span></li>`; };
  const albums = [...(f.albums || [])].reverse(), rest = albums.slice(ALBUMS_OPEN);
  const list = xs => `      <ol class="albums">\n${xs.map(row).join('\n')}\n      </ol>\n`;
  return `  <section aria-labelledby="music-h" class="music">
    <h2 id="music-h">Releases and background</h2>
    <dl class="facts">
${cards.join('\n')}
    </dl>
${albums.length ? `    <h3>Albums and that year's festivals</h3>\n${list(albums.slice(0, ALBUMS_OPEN))}${rest.length ? `    <details class="more"><summary>${rest.length} earlier album${rest.length === 1 ? '' : 's'}</summary>\n${list(rest)}    </details>\n` : ''}` : ''}    <p class="note">Release and background facts from <a href="https://musicbrainz.org/artist/${esc(f.mb)}" rel="noopener">${esc(name)} on MusicBrainz</a>, which may leave some out. Festival counts from Plursky's records.</p>
  </section>
`;
}

function link(k) { return onSite.has(k) ? `<a href="/artists/${esc(k)}/">${esc(nameOf(k))}</a>` : esc(nameOf(k)); }

// iOS Safari's Smart App Banner, the same tag the festival pages and the home
// page carry. It is page chrome, not page content, so the lastmod fingerprint
// leaves it out: adding it must not restamp every page's <lastmod>.
const APP_BANNER = appBannerMeta('web-artist') + '\n';
// The Spotify photo lookup is page chrome too: it fills the letter tile after
// the page opens, so wiring it up is not a content change either.
const FACE_SCRIPT = '<script src="/artist-face.js" defer></script>\n';
const withoutChrome = html => html.replace(APP_BANNER, '').replace(NOINDEX, '').replace(FACE_SCRIPT, '')
  .replace(/(<div class="tile")(?: data-face="[^"]*")?(?: data-spotify="[^"]*")?/, '$1');
// Like the banner, it is an instruction to crawlers and not page content, so a
// changed floor must not restamp thousands of <lastmod> dates.
const NOINDEX = '<meta name="robots" content="noindex, follow">\n';
function shell({ title, desc, url, ld, body, listed = true }, lastmod) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${APP_BANNER}<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(url)}">
${listed ? '' : NOINDEX}<meta property="og:type" content="website">
<meta property="og:site_name" content="Plursky">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${ORIGIN}/og-card.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/apple-touch-icon.png">
<meta name="theme-color" content="#151C1D">
<link rel="stylesheet" href="/artists/artists.css">
${ld.map(x => `<script type="application/ld+json">\n${JSON.stringify(x, null, 2)}\n</script>`).join('\n')}
</head>
<body>
<header class="top"><div class="wrap"><a class="wordmark" href="/welcome/">PLURSKY<sup>®</sup></a><nav aria-label="Plursky"><a class="lnk" href="/artists/">Artists</a><a class="btn primary" href="${appStoreHref('web-artist')}">Get the app</a></nav></div></header>
${body}
${body.includes('data-face="') ? FACE_SCRIPT : ''}<script src="/analytics.js" defer></script>
</body>
</html>
`;
}

function indexPage() {
  const groups = new Map();
  for (const k of pages) {
    const n = nameOf(k), c = (n.normalize('NFD').match(/[A-Za-z]/) || ['#'])[0].toUpperCase();
    const g = /[A-Z]/.test(c) && /^[^\p{L}]*[A-Za-z]/u.test(n.normalize('NFD')) ? c : '#';
    if (!groups.has(g)) groups.set(g, []); groups.get(g).push(k);
  }
  const order = [...groups.keys()].sort((x, y) => (x === '#') - (y === '#') || x.localeCompare(y));
  // The faces billed at the most editions, from the openly licensed photos.
  const wall = pages.map(k => [k, photoFor(k)]).filter(([, p]) => p?.face && p.source === 'commons')
    .sort((x, y) => edCount.get(y[0]) - edCount.get(x[0]) || x[0].localeCompare(y[0])).slice(0, 12);
  const wallHtml = `  <section aria-labelledby="wall-h">
    <h2 id="wall-h">On the most lineups</h2>
    <ul class="wall">
${wall.map(([k, p]) => `      <li><a href="/artists/${esc(k)}/"><img src="/${esc(p.asset)}" alt="" width="240" height="240" loading="lazy" style="object-position:${Math.round((p.face[0] + p.face[2] / 2) * 100)}% ${Math.round((p.face[1] + p.face[3] / 2) * 100)}%"><strong>${esc(nameOf(k))}</strong><span>${edCount.get(k)} editions</span></a></li>`).join('\n')}
    </ul>
  </section>
`;
  const body = `<main>
<div class="hero"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <span aria-current="page">Artists</span></nav>
  <h1>Artists</h1>
  <p class="intro">${pages.length.toLocaleString('en-US')} artists with a set time since ${LIVE_FROM} or billings at two or more festival editions in Plursky's records.</p>
  <nav class="letters" aria-label="Jump to letter">${order.map(g => `<a href="#l-${g === '#' ? 'num' : g}">${g}</a>`).join('')}</nav>
</div></div>
<div class="wrap">
${wallHtml}${order.map(g => `  <section aria-labelledby="l-${g === '#' ? 'num' : g}">
    <h2 id="l-${g === '#' ? 'num' : g}">${g}</h2>
    <ul class="az">
${groups.get(g).sort((x, y) => nameOf(x).localeCompare(nameOf(y), 'en', { sensitivity: 'base' }) || x.localeCompare(y)).map(k => `      <li><a href="/artists/${esc(k)}/">${esc(nameOf(k))}</a></li>`).join('\n')}
    </ul>
  </section>`).join('\n')}
  <footer><p><a href="/welcome/#festivals">All festivals</a> · <a href="${appStoreHref('web-artist')}">Get the app</a> · <a href="/photo-credits.html#a-${esc(wall[0][0])}">Photo credits</a></p></footer>
</div>
</main>`;
  return { title: 'Festival artists · Plursky', desc: `${pages.length} festival artists with their billings, set times where published, and festival history in Plursky's records.`,
    url: `${ORIGIN}/artists/`, ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Artists', url: `${ORIGIN}/artists/` }], body };
}

const CSS = `/* Generated by scripts/gen-artist-pages.mjs. Charcoal paper, signal teal; night.css is appended below. */
:root { color-scheme:dark; --paper:#151C1D; --paper-2:#1E2829; --ink:#F2F3EB; --text-2:#B9C4BE; --text-3:#A6B4AF; --line:rgba(242,243,235,.15); --line-2:rgba(242,243,235,.25);
        --signal:#88D7C8; --on-signal:#152624; --flare:#FFC545; --f-ui:Geologica,-apple-system,BlinkMacSystemFont,'Helvetica Neue',system-ui,sans-serif; }
* { box-sizing:border-box; }
html { background:var(--paper); -webkit-text-size-adjust:100%; }
body { margin:0; background:var(--paper); color:var(--ink); font:400 16px/1.6 var(--f-ui); -webkit-font-smoothing:antialiased; overflow-x:hidden; }
:focus-visible { outline:2px solid var(--signal); outline-offset:3px; }
a { color:var(--signal); text-underline-offset:3px; }
.wrap { max-width:880px; margin:0 auto; padding-left:max(16px,env(safe-area-inset-left,0px)); padding-right:max(16px,env(safe-area-inset-right,0px)); }
.top { position:sticky; top:0; z-index:20; background:var(--paper); border-bottom:3px solid var(--signal); }
.top .wrap { display:flex; align-items:center; gap:16px; min-height:60px; }
.wordmark { color:var(--ink); font-weight:600; font-size:14px; letter-spacing:.14em; text-decoration:none; }
.wordmark sup { font-size:8px; letter-spacing:0; margin-left:2px; }
.top nav { margin-left:auto; display:flex; align-items:center; gap:22px; }
.top nav a.lnk { color:var(--text-2); text-decoration:none; font-size:12px; font-weight:500; letter-spacing:.12em; text-transform:uppercase; }
.btn { display:inline-flex; align-items:center; justify-content:center; min-height:40px; padding:0 16px; border-radius:4px; border:1px solid var(--line-2); color:var(--ink); text-decoration:none; font-weight:600; font-size:13px; white-space:nowrap; }
.btn.primary { background:var(--signal); border-color:var(--signal); color:var(--on-signal); }
.hero { padding:28px 0 26px; border-bottom:1px solid var(--line); }
nav.crumbs { font-size:12px; color:var(--text-3); margin:0 0 18px; }
nav.crumbs a { color:var(--text-3); }
.head { display:flex; gap:20px; align-items:flex-start; flex-wrap:wrap; }
.tile { width:120px; height:120px; flex:none; border-radius:8px; background:var(--paper-2); border:1px solid var(--line); display:flex; align-items:center; justify-content:center; font-size:52px; font-weight:600; color:var(--text-2); }
figure.pic { margin:0; width:160px; flex:none; }
figure.pic img { display:block; width:160px; height:160px; object-fit:cover; border-radius:8px; background:var(--paper-2); }
figure.pic.sp img { height:auto; object-fit:initial; border-radius:4px; }
figure.sp a { display:inline-block; padding:4px 0; color:var(--ink); }
figure.sp svg { display:block; fill:currentColor; }
figure.pic figcaption { color:var(--text-3); font-size:11px; line-height:1.4; margin-top:6px; overflow-wrap:anywhere; }
h1 { font-size:clamp(30px,6vw,52px); font-weight:600; line-height:1.05; letter-spacing:-.02em; margin:0 0 12px; overflow-wrap:anywhere; }
.intro { font-size:18px; margin:0 0 8px; max-width:40ch; }
.go { margin:18px 0 0; }
.go .btn { min-height:48px; padding:0 20px; font-size:15px; }
h2 { font-size:clamp(21px,3vw,26px); font-weight:600; margin:44px 0 10px; padding-top:22px; border-top:1px solid var(--line); }
h2::before { content:""; display:block; width:28px; height:3px; background:var(--flare); margin:0 0 14px; }
h3 { font-size:18px; font-weight:600; margin:26px 0 6px; }
.note { color:var(--text-2); font-size:14px; }
.foot { margin-top:36px; }
ul.sets { list-style:none; padding:0; margin:4px 0 0; border-top:1px solid var(--line); }
ul.sets li { padding:9px 4px; border-bottom:1px solid var(--line); font-size:15px; display:flex; gap:14px; }
ul.sets li time, ul.sets li .tba { color:var(--text-3); font-size:13px; font-weight:500; font-variant-numeric:tabular-nums; min-width:104px; flex:none; padding-top:1px; }
ul.sets + .note { margin:8px 0 0; font-size:13px; }
.tz, .pub, .with { color:var(--text-2); font-size:13px; }
.near { display:block; color:var(--text-2); font-size:13px; margin-top:2px; }
.via { color:var(--text-3); font-size:12px; font-style:italic; }
dl.stats { display:flex; flex-wrap:wrap; gap:10px 28px; margin:16px 0 0; }
dl.stats div { display:flex; flex-direction:column-reverse; }
dl.stats dt { color:var(--text-3); font-size:11px; font-weight:500; letter-spacing:.12em; text-transform:uppercase; }
dl.stats dd { margin:0; font-size:26px; font-weight:600; line-height:1.15; font-variant-numeric:tabular-nums; }
.look .lede { color:var(--text-2); margin:0 0 18px; }
dl.facts { display:grid; grid-template-columns:repeat(auto-fit,minmax(190px,1fr)); gap:10px; margin:0 0 8px; }
dl.facts div { background:var(--paper-2); border:1px solid var(--line); border-radius:8px; padding:14px 16px; }
dl.facts dt { color:var(--text-3); font-size:11px; font-weight:500; letter-spacing:.12em; text-transform:uppercase; }
dl.facts dd { margin:4px 0 0; font-size:19px; font-weight:600; line-height:1.25; overflow-wrap:anywhere; }
dl.facts dd.sub { font-size:13px; font-weight:400; color:var(--text-2); }
dl.facts div[data-fact="shift"] { border-color:var(--signal); }
cite { font-style:normal; }
.music dl.facts { grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); }
.note.bg { margin:0 0 4px; }
.fest .run { margin:-4px 0 10px; color:var(--text-2); font-size:13px; }
ol.albums { list-style:none; margin:4px 0 0; padding:0; border-top:1px solid var(--line); }
ol.albums li { display:flex; gap:16px; padding:10px 4px; border-bottom:1px solid var(--line); }
ol.albums .yr { flex:none; width:44px; color:var(--text-3); font-variant-numeric:tabular-nums; }
ol.albums cite { font-weight:600; overflow-wrap:anywhere; }
ol.albums .fy { display:block; color:var(--text-2); font-size:13px; }
figure.chart { margin:10px 0 0; padding:18px 16px 14px 0; background:var(--paper-2); border:1px solid var(--line); border-radius:8px; }
.plot { position:relative; height:240px; margin:8px 8px 0 64px; }
.plot .grid { position:absolute; left:0; right:0; border-top:1px solid var(--line); }
.plot .yl { position:absolute; left:-58px; width:50px; text-align:right; transform:translateY(-50%); color:var(--text-3); font-size:11px; font-variant-numeric:tabular-nums; white-space:nowrap; }
.plot svg { position:absolute; inset:0; width:100%; height:100%; overflow:visible; }
.plot polyline { stroke:var(--signal); stroke-width:2; stroke-linejoin:round; opacity:.9; }
.plot .dot { position:absolute; width:10px; height:10px; margin:-5px 0 0 -5px; border-radius:50%; background:var(--text-2); opacity:.85; }
.plot .dot.main { background:var(--signal); opacity:1; }
.plot .dot.close { box-shadow:0 0 0 2px var(--paper-2), 0 0 0 3.5px var(--flare); }
.xl { position:relative; height:22px; margin:6px 8px 0 64px; }
.xl span { position:absolute; transform:translateX(-50%); color:var(--text-3); font-size:11px; font-variant-numeric:tabular-nums; white-space:nowrap; top:4px; }
figure.chart figcaption { display:flex; flex-wrap:wrap; gap:4px 16px; margin:8px 0 0 16px; color:var(--text-3); font-size:12px; }
figure.chart figcaption span { display:inline-flex; align-items:center; gap:6px; }
.k { display:inline-block; flex:none; }
.dot-k { width:9px; height:9px; border-radius:50%; background:var(--text-2); }
.main-k { width:9px; height:9px; border-radius:50%; background:var(--signal); }
.close-k { width:9px; height:9px; border-radius:50%; border:1.5px solid var(--flare); }
.line-k { width:16px; height:2px; background:var(--signal); }
.vh { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
figure.cmap { margin:10px 0 0; }
figure.cmap table { width:100%; table-layout:fixed; border-collapse:collapse; }
figure.cmap col.nm { width:38%; }
@media (min-width:760px) { figure.cmap col.nm { width:240px; } }
figure.cmap tr.once th { color:var(--text-2); font-weight:400; font-style:italic; }
figure.cmap thead th { color:var(--text-3); font-size:11px; font-weight:500; font-variant-numeric:tabular-nums; padding:0 0 6px; text-align:center; white-space:nowrap; overflow:visible; }
figure.cmap thead th abbr { text-decoration:none; }
figure.cmap tbody th { text-align:left; font-size:13px; font-weight:500; padding:7px 8px 7px 0; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
figure.cmap tbody tr { border-top:1px solid var(--line); }
figure.cmap tbody tr:last-child { border-bottom:1px solid var(--line); }
figure.cmap td { text-align:center; padding:0; height:32px; }
figure.cmap td a { display:flex; align-items:center; justify-content:center; height:32px; text-decoration:none; }
figure.cmap td a:focus-visible { outline:2px solid var(--signal); outline-offset:-2px; border-radius:4px; }
.m { display:inline-block; width:12px; height:12px; border-radius:50%; flex:none; vertical-align:middle; }
.m.close { background:var(--ink); box-shadow:0 0 0 2px var(--paper), 0 0 0 3.5px var(--flare); }
.m.timed { background:var(--text-2); width:9px; height:9px; }
.m.billed { border:1.5px solid var(--text-3); width:9px; height:9px; }
figure.cmap figcaption { display:flex; flex-wrap:wrap; gap:6px 16px; margin:10px 0 0; color:var(--text-3); font-size:12px; }
figure.cmap figcaption span { display:inline-flex; align-items:center; gap:7px; }
@media (max-width:520px) { figure.cmap.dense .m { width:8px; height:8px; } figure.cmap.dense .m.close { box-shadow:0 0 0 1.5px var(--paper), 0 0 0 2.75px var(--flare); } figure.cmap.dense .m.timed, figure.cmap.dense .m.billed { width:6px; height:6px; } }
@media (max-width:420px) { figure.cmap tbody th { font-size:12px; } .m { width:10px; height:10px; } .m.timed, .m.billed { width:8px; height:8px; } }
.fests { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,380px),1fr)); gap:12px; margin-top:12px; }
article.fest { background:var(--paper-2); border:1px solid var(--line); border-radius:8px; padding:14px 16px 6px; min-width:0; }
article.fest h4 { margin:0 0 10px; font-size:16px; font-weight:600; display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 10px; }
article.fest h4 span { color:var(--text-3); font-size:12px; font-weight:500; }
ol.steps { list-style:none; margin:0; padding:0; position:relative; }
ol.steps li { display:flex; gap:12px; padding:0 0 12px; position:relative; }
ol.steps li::before { content:""; position:absolute; left:21px; top:22px; bottom:0; width:2px; background:var(--line-2); }
ol.steps li:last-child::before { display:none; }
ol.steps .yr { flex:none; width:44px; height:22px; border-radius:11px; background:var(--paper); border:1px solid var(--line-2); font-size:12px; font-weight:600; display:flex; align-items:center; justify-content:center; font-variant-numeric:tabular-nums; position:relative; z-index:1; }
ol.steps .yr a { color:var(--ink); text-decoration:none; }
ol.steps .body { display:flex; flex-direction:column; gap:3px; min-width:0; padding-top:1px; }
ol.steps .mv { font-size:12px; color:var(--text-2); }
ol.steps .mv b { font-weight:600; color:var(--text-2); }
ol.steps .mv b.up { color:var(--signal); }
ol.steps .mv b.dn { color:var(--flare); }
.set { display:flex; flex-wrap:wrap; gap:2px 8px; font-size:14px; line-height:1.4; }
.set .stg { font-weight:500; overflow-wrap:anywhere; }
.set .tm { color:var(--text-2); font-variant-numeric:tabular-nums; }
.set .rep { color:var(--text-3); font-size:12px; }
.set .tag.close { background:transparent; color:var(--flare); border:1px solid var(--flare); }
.set .tag { font-size:11px; font-weight:600; letter-spacing:.06em; text-transform:uppercase; color:var(--on-signal); background:var(--signal); border-radius:3px; padding:1px 6px; align-self:center; }
details.more { margin-top:12px; }
details.yr { margin:0; border-top:1px solid var(--line); }
details.yr:last-child { border-bottom:1px solid var(--line); }
details.yr summary { gap:10px; min-height:52px; }
details.yr summary h3 { margin:0; color:var(--ink); }
details.yr summary span { color:var(--text-2); font-size:14px; font-weight:400; }
details.more > summary { list-style:none; }
details.more > summary::-webkit-details-marker { display:none; }
details.more > summary::after { content:"+"; margin-left:auto; font-size:24px; font-weight:400; color:var(--text-2); }
details.more[open] > summary::after { content:"\\2212"; }
details.more summary { cursor:pointer; min-height:44px; display:flex; align-items:center; font-weight:600; color:var(--signal); }
ul.partners { padding-left:18px; columns:2 220px; }
ul.partners li { padding:4px 0; break-inside:avoid; }
nav.letters { display:flex; flex-wrap:wrap; gap:6px; margin-top:12px; }
nav.letters a { min-width:36px; min-height:36px; display:inline-flex; align-items:center; justify-content:center; border:1px solid var(--line); border-radius:4px; text-decoration:none; font-weight:600; font-size:14px; }
ul.az { list-style:none; padding:0; columns:3 200px; column-gap:24px; }
ul.az li { padding:4px 0; break-inside:avoid; font-size:15px; }
ul.az a { color:var(--ink); text-decoration:none; }
ul.az a:hover { color:var(--signal); text-decoration:underline; }
footer { margin-top:48px; padding-top:18px; border-top:1px solid var(--line); color:var(--text-2); font-size:14px; }
footer a { color:var(--text-2); }
@media (max-width:640px) { .plot { height:200px; margin-left:52px; } .plot .yl { left:-48px; width:42px; } .xl { margin-left:52px; } dl.stats dd { font-size:22px; } .top nav a.lnk { display:none; } .tile { width:84px; height:84px; font-size:38px; } figure.pic, figure.pic img { width:120px; } figure.pic img { height:120px; } }
`;

// ── Build, with a content-fingerprinted lastmod per page ─────────────
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {};
const nextLedger = {};
const files = new Map();
const hash = s => createHash('sha256').update(s).digest('hex').slice(0, 16);
const emitPage = (rel, model, k) => {
  const h = hash(withoutChrome(shell(model, null)));
  const prev = ledger[k];
  const lastmod = prev && prev.h === h ? prev.d : TODAY;
  nextLedger[k] = { h, d: lastmod };
  files.set(rel, shell(model, lastmod));
  return lastmod;
};
const rows = [];
rows.push([`${ORIGIN}/artists/`, emitPage('index.html', indexPage(), '_index')]);
for (const k of pages) {
  const model = artistPage(k), lastmod = emitPage(`${k}/index.html`, model, k);
  if (model.listed) rows.push([`${ORIGIN}/artists/${k}/`, lastmod]);
}
// The shared night look goes last so it wins, then what only artist pages have.
// An artist without a photo gets the empty booth, not a tile with their initials.
files.set('artists.css', `${CSS}
${readFileSync(path.join(ROOT, 'night.css'), 'utf8')}
.hero .tile { display:none; }
.hero .head { display:block; }
.hero figure.pic figcaption, .hero dl.stats dt { color:#F5F3ED; }
.hero dl.stats dt { font:500 14px/1.4 var(--f-ui); letter-spacing:0; text-transform:none; }
.hero dl.stats dd { font:800 40px/1 var(--f-title); }
/* An artist's page. The photo opens it and fades into the same night field; with
   no photo, the name stands over the empty booth. */
.hero.act { min-height:0; padding:0 0 34px; overflow:hidden; background:linear-gradient(180deg,rgba(11,20,32,.45),rgba(11,20,32,.12) 40%,rgba(21,28,29,.66) 78%,var(--paper)), var(--scene,url(/night-booth.webp)) 82% 70% / cover no-repeat #0B1420; }
/* Behind a photo, only the empty side of the field: no decks under someone who never played them. */
.hero.pix { background-position:0 0,0 82%; background-size:auto,auto 92%; }
.hero.act .wrap { position:static; }
.hero.act nav.crumbs { position:relative; z-index:2; padding-top:18px; }
.hero.act .head > div { position:relative; z-index:1; padding-top:46px; }
.hero.act h1 { font-size:clamp(26px,min(15.5vw,calc(138vw / var(--w))),124px); line-height:.94; max-width:none; margin:0 0 14px; text-wrap:balance; }
.hero.act dl.stats { display:grid; grid-template-columns:repeat(4,auto); justify-content:space-between; gap:14px 12px; margin:22px 0 24px; }
.hero.act dl.stats div { justify-content:flex-end; }
.hero.act dl.stats dd { font-size:clamp(23px,6.6vw,44px); white-space:nowrap; }
.hero.act dl.stats dt { font-size:12.5px; line-height:1.25; margin-top:3px; }
.hero.pix figure.pic { position:absolute; inset:0 0 auto; width:100%; margin:0; }
.hero.pix figure.pic img { width:100%; height:auto; aspect-ratio:1/1.04; object-fit:cover; object-position:var(--fp,50% 20%); border-radius:0; background:none; filter:brightness(.86); -webkit-mask-image:linear-gradient(180deg,#000 50%,transparent 94%); mask-image:linear-gradient(180deg,#000 50%,transparent 94%); }
.hero.pix figure.pic::after { content:""; position:absolute; inset:0; background:linear-gradient(180deg,rgba(11,20,32,.78),rgba(11,20,32,.5) 13%,transparent 30%,transparent 44%,rgba(14,22,26,.74) 78%,transparent); }
.hero.pix .head > div { padding-top:calc(100vw - 118px); }
/* Spotify's own photo, when artist-face.js finds one: whole, with their logo under
   it. Its room is kept, so nothing moves when it arrives. */
.hero:has([data-face],.sp) .tile { display:block; visibility:hidden; width:160px; height:196px; margin-top:20px; }
.hero:has([data-face],.sp) figure.pic.sp { position:relative; z-index:1; width:160px; min-height:196px; margin-top:20px; }
.hero:has([data-face],.sp) figure.pic.sp img { width:160px; }
.hero:has([data-face],.sp) figure.sp a { color:#F5F3ED; }
.hero:has([data-face],.sp) .head > div { padding-top:22px; }
/* The words sit lower here, where the sky glows, so the sky is dimmer behind them. */
@media (max-width:759px) { .hero.act:has([data-face],.sp) { background:linear-gradient(180deg,rgba(11,20,32,.4),rgba(11,20,32,.1) 170px,rgba(11,20,32,.56) 300px,rgba(21,28,29,.7) 78%,var(--paper)), var(--scene,url(/night-booth.webp)) 82% 70% / cover no-repeat #0B1420; } }
@media (max-width:359px) { .hero.act dl.stats { grid-template-columns:auto auto; justify-content:start; gap:14px 36px; } }
@media (min-width:760px) {
  .hero.act .head > div { padding-top:150px; max-width:600px; }
  .hero.pix { min-height:640px; background-size:auto,170% auto; background-position:0 0,0 72%; }
  .hero.act h1 { font-size:clamp(56px,min(8.4vw,calc(900px / var(--w))),124px); }
  .hero.act dl.stats { justify-content:start; gap:0 40px; }
  .hero.pix figure.pic { left:auto; right:0; width:min(50vw,640px); }
  .hero.pix figure.pic img { aspect-ratio:1; -webkit-mask-image:linear-gradient(90deg,transparent,#000 42%),linear-gradient(180deg,#000 60%,transparent 98%); -webkit-mask-composite:source-in; mask-composite:intersect; }
  .hero.pix figure.pic::after { content:none; }
  .hero:has([data-face],.sp) .tile { display:none; }
  .hero:has([data-face],.sp) figure.pic.sp { position:absolute; top:96px; right:max(24px,calc(50vw - 456px)); width:min(32vw,320px); margin:0; }
  .hero:has([data-face],.sp) figure.pic.sp img { width:100%; }
  .hero:has([data-face],.sp) .head > div { padding-top:150px; max-width:min(56vw,600px); }
  .hero.act:has([data-face],.sp) h1 { font-size:clamp(30px,min(8.4vw,calc(82vw / var(--w)),calc(900px / var(--w))),124px); }
}
.hero nav.letters { margin-top:22px; }
@media (min-width:1040px) { .hero nav.letters { flex-wrap:nowrap; gap:4px; } .hero nav.letters a { flex:1; min-width:0; } }
.hero nav.letters a { background:rgba(11,20,32,.72); border-color:rgba(245,243,237,.4); color:#F5F3ED; text-shadow:none; }
${readFileSync(path.join(ROOT, 'scripts/templates/artist-look.css'), 'utf8')}`);
files.set('lastmod.json', JSON.stringify(nextLedger, null, 0).replace(/},"/g, '},\n"') + '\n');
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${rows.map(([u, d]) => `  <url><loc>${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}
</urlset>
`;

if (CHECK) {
  // In --check, a page whose content is unchanged keeps its committed lastmod,
  // so any difference is a real one.
  let bad = 0;
  const want = new Set([...files.keys()]);
  for (const [rel, body] of files) {
    const p = path.join(OUT, rel);
    if (!existsSync(p) || readFileSync(p, 'utf8') !== body) { if (bad++ < 5) console.error(`[artists] ✗ stale: artists/${rel}`); }
  }
  if (existsSync(OUT)) for (const d of readdirSync(OUT, { withFileTypes: true })) {
    if (d.isDirectory() && !want.has(`${d.name}/index.html`)) { if (bad++ < 5) console.error(`[artists] ✗ orphan: artists/${d.name}/`); }
  }
  const sm = path.join(ROOT, 'sitemap-artists.xml');
  if (!existsSync(sm) || readFileSync(sm, 'utf8') !== sitemap) { bad++; console.error('[artists] ✗ stale: sitemap-artists.xml'); }
  if (bad) { console.error(`[artists] ✗ ${bad} file(s) differ. Run: node scripts/gen-artist-pages.mjs`); process.exit(1); }
  console.log(`[artists] ✓ ${pages.length} artist pages + index + sitemap are current`);
  process.exit(0);
}

mkdirSync(OUT, { recursive: true });
const want = new Set([...files.keys()].map(r => r.split('/')[0]));
for (const d of readdirSync(OUT, { withFileTypes: true })) if (d.isDirectory() && !want.has(d.name)) rmSync(path.join(OUT, d.name), { recursive: true });
for (const [rel, body] of files) { const p = path.join(OUT, rel); mkdirSync(path.dirname(p), { recursive: true }); if (!existsSync(p) || readFileSync(p, 'utf8') !== body) writeFileSync(p, body); }
writeFileSync(path.join(ROOT, 'sitemap-artists.xml'), sitemap);
console.log(`[artists] ${pages.length} artist pages + index, ${rows.length - 1} in the sitemap (${INDEX_MIN_EDITIONS} or more editions; the rest are noindex) · not generated: ${skipped['under review']} under review, ${skipped['one edition, no timed set since 2026']} with one edition and no timed set since ${LIVE_FROM}`);
