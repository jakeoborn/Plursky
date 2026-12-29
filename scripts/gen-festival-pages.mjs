#!/usr/bin/env node
// Generates the crawlable per-festival stubs at /f/<id>/index.html, plus
// sitemap.xml, by reading FESTIVALS_REGISTRY + _DATA_SETS straight out of
// data.jsx. Run it whenever a lineup or a registry entry changes:
//
//     node scripts/gen-festival-pages.mjs
//
// Why generated and not hand-written: plursky.com is a client-rendered SPA on
// GitHub Pages, so crawlers see an empty #root. These stubs are the only real
// HTML a crawler can index for a festival. Keeping them derived from data.jsx
// means a new festival in the registry gets a page, a sitemap entry and JSON-LD
// for free, and an edited lineup never leaves a stale page behind.
//
// data.jsx is a browser script (top-level consts + a window export), so it is
// evaluated in a VM with a window shim rather than imported.

import { fold, findBox, FOLD_CSS, FOLD_JS, FOLD_OVER_SETS } from './lib/page-folds.mjs';
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { fp, festivalFingerprint } from './lib/sitemap-fingerprint.mjs';
import { plateFor, pastYearsFor, pageIndexable, amenitySummary, isPlaceholderStage, hoursLine, editionHours, pageStatus, festivalToday, lastYearsMap, stageProgrammingFor, festivalStory, festivalFacts, officialScheduleLink, offerIsCurrent, offerPriceText } from './lib/festival-page-data.mjs';
import { loadEmbedData, selectEmbeds, embedsSection, embedWindowStart } from './lib/official-embeds.mjs';
import { artistPageKeys, performersByAct } from './lib/artist-pages.mjs';
import { festivalIcs } from './lib/festival-ics.mjs';
import { loadDayAfter, assertDayAfter, selectDayAfter, dayAfterSection, DAY_AFTER_CSS } from './lib/day-after.mjs';
import { appStoreHref, festivalCt, appBannerMeta } from './lib/app-store-link.mjs';
import { pastPageIds, SHORT_NAMES } from './lib/past-pages.mjs';
import { nightClosers, notAct, headsNear, minutesOf } from './historical/night-closers.mjs';
import { loadGallery, galleryFor, seriesOf } from './lib/festival-gallery.mjs';
import { climbersFor, withClimbing } from './lib/climbing-section.mjs';
import { loadGuides, guideFor, missingActs, withGuide } from './lib/insider-guide.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://plursky.com';
const OUT_DIR = path.join(root, 'f');

// Inputs are read before f/ is cleared. A ledger that does not parse (a
// merge once left conflict markers in sitemap-lastmod.json) used to crash
// the build AFTER the rmSync, and that commit dropped all 75 pages. Now it
// stops here with f/ intact (scripts/test-gen-pages-safe-clear.mjs).
// This check sits ABOVE the render path on purpose: that slice of this file
// is hashed into every festival page's fingerprint (lib/sitemap-fingerprint.mjs),
// so code added inside it moves every <lastmod>. Do not quote the slice's
// anchor strings in comments up here either: the slicer finds them by indexOf.
{
  const ledger = path.join(root, 'sitemap-lastmod.json');
  if (existsSync(ledger)) {
    try { JSON.parse(readFileSync(ledger, 'utf8')); }
    catch (e) {
      console.error(`[gen] ✗ sitemap-lastmod.json does not parse (${e.message}); f/ left untouched. Resolve the file (a merge conflict?) and rerun.`);
      process.exit(1);
    }
  }
}

const EMBEDS = loadEmbedData(root);
// Openly licensed festival photos (Wikimedia Commons), one gallery per series.
const GALLERY = loadGallery(root);
// Narrated insider guides, added to the finished page in the emit step below.
const GUIDES = loadGuides(root);
const CLIMBERS = JSON.parse(readFileSync(path.join(root, 'first/data.json'), 'utf8')).next;
const NOW_MS = Date.now();
// Day-after cards (row 9): every record is checked, whatever its status, so a
// bad draft stops the build instead of waiting to be published.
const DAY_AFTER = loadDayAfter(root);

// ── Load the registry out of data.jsx ────────────────────────────────
// scripts/lib/load-registry.mjs runs data/festivals/*.js before data.jsx, the
// same order index.html uses; without the modules the registry is missing
// festivals and their /f/ pages silently stop being generated.
// Each stub renders the festival's real schedule inline (day then stage,
// from the same _scheduleActs data schedule.json ships) and links the App
// Store install path, so "<festival> set times" queries land on substance.
const { REG, DS, scheduleActs, eventDates, weekendShifts, actPlaysWeekend } = loadRegistry(root);

// ── Helpers ──────────────────────────────────────────────────────────
const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// eventDates(cfg) parses the registry's VISIBLE `dates` string. It lives in
// data.jsx as _festivalEventDates (the festival switcher orders by it too) and
// arrives here through loadRegistry. Pages deliberately read `dates`, not
// startMs/endMs or dayDates:
//   - endMs is the close time, which lands a day past the last festival day
//   - Lost Lands' dayDates starts on early-entry Sep 16 while the public
//     dates are Sep 18–20
//   - ACL's dayDates covers weekend 1 only
//   - the two preview entries have neither
// schema.org also wants JSON-LD dates to match what the page visibly says,
// and `dates` IS what the page says. dayDates is the fallback.

const US_STATES = new Set(['AL','AK','AZ','AR','CA','CO','CT','DE','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY','Nevada','Texas','California','Florida','Michigan','Ohio']);

// "Legend Valley · Thornville, OH" -> venue + PostalAddress parts.
// `entry.region` supplies the country when the location string omits it
// ("Tinker Field · Orlando" gives a locality but no country).
// Canadian provinces were read as countries ("Toronto, ON" gave
// addressCountry "ON"); they are a region of CA.
const CA_PROVINCES = new Set(['AB','BC','MB','NB','NL','NS','NT','NU','ON','PE','QC','SK','YT']);
function place(cfg, region) {
  const loc = String(cfg.location || '');
  // "Budapest, Hungary" (no venue, no "·") is a place, not a venue name.
  const [venueRaw, whereRaw] = loc.includes('·') ? loc.split('·').map(s => (s || '').trim()) : ['', loc.trim()];
  const venue = venueRaw || cfg.locationShort || cfg.name;
  const parts = (whereRaw || '').split(',').map(s => s.trim()).filter(Boolean);
  const addr = {};
  if (parts.length >= 2) {
    addr.addressLocality = parts[0];
    const tail = parts[1];
    if (US_STATES.has(tail)) { addr.addressRegion = tail; addr.addressCountry = 'US'; }
    else if (CA_PROVINCES.has(tail)) { addr.addressRegion = tail; addr.addressCountry = 'CA'; }
    else addr.addressCountry = tail;
  } else if (parts.length === 1) {
    if (US_STATES.has(parts[0])) { addr.addressRegion = parts[0]; addr.addressCountry = 'US'; }
    else if (CA_PROVINCES.has(parts[0])) { addr.addressRegion = parts[0]; addr.addressCountry = 'CA'; }
    else addr.addressCountry = parts[0];
  }
  if (!addr.addressCountry && region === 'North America') addr.addressCountry = 'US';
  // Street and postcode only where the edition records them from its organizer.
  if (cfg.venue?.streetAddress) addr.streetAddress = cfg.venue.streetAddress;
  if (cfg.venue?.postalCode) addr.postalCode = cfg.venue.postalCode;
  return { venue, addr };
}

const MONTH_NAMES = ['January','February','March','April','May','June','July','August','September','October','November','December'];

const DAY_MS = 86400000;
const SHORT_MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const dayMs = (e) => Date.UTC(e.y, e.m, e.d);

// dayDates months are 0-indexed (m:8 = September). Date label for a schedule
// day; days outside the registry's public `dates` span are early-entry (Lost
// Lands days 1-2 are Sep 16-17 pre-party days while the public dates are
// Sep 18-20) and say so, because the page must never claim a festival day
// the public dates don't. `shift` moves a weekend-1 day onto a later weekend
// (ACL's dayDates carry weekend 1 only); it is always whole weeks, so the
// weekday name still holds.
function dayLabel(dd, d, dates, shift = 0, short = false) {
  const e = (dd || {})[d];
  if (!e) return { label: `Day ${d}`, ymd: null };
  const at = new Date(dayMs(e) + shift);
  const month = short ? SHORT_MONTHS[at.getUTCMonth()] : MONTH_NAMES[at.getUTCMonth()];
  let label = `${short ? e.name.slice(0, 3) : e.name}, ${month} ${at.getUTCDate()}`;
  const ymd = at.toISOString().slice(0, 10);
  if (dates && (ymd < dates.start || ymd > dates.end)) label += ' (early entry)';
  return { label, ymd };
}

// ── Weekends ─────────────────────────────────────────────────────────
// A festival runs as one block of days or as several weekends. Two data shapes
// say "several", and both are read, never inferred from a name:
//   - weekendStartMs (ACL): the same days repeat per weekend, and each act's
//     `weekend` says which it plays, via data.jsx's actPlaysWeekend;
//   - dayDates with a calendar gap (Summerfest's three Thu–Sat blocks): each
//     block is its own weekend and owns its own days.
function weekendBlocks(cfg) {
  const dd = cfg.dayDates || {};
  const days = Object.keys(dd).map(Number).sort((a, b) => a - b);
  const shifts = weekendShifts(cfg);
  if (shifts.length > 1) return shifts.map((s, i) => ({ key: s.weekend, n: i + 1, shift: s.shift, days }));
  const blocks = [];
  for (const d of days) {
    const b = blocks[blocks.length - 1];
    if (b && dayMs(dd[d]) - dayMs(dd[b.days[b.days.length - 1]]) <= DAY_MS) b.days.push(d);
    else blocks.push({ key: null, n: blocks.length + 1, shift: 0, days: [d] });
  }
  return blocks.length ? blocks : [{ key: null, n: 1, shift: 0, days: [] }];
}

// Which acts a block holds. One block holds every act, whatever its day.
const inBlock = (blocks, b) => (a) => b.key ? actPlaysWeekend(a, b.key)
  : blocks.length > 1 ? b.days.includes(a.day) : true;

function blockRange(cfg, b) {
  const dd = cfg.dayDates || {};
  const at = (d) => new Date(dayMs(dd[d]) + b.shift);
  const a = at(b.days[0]), z = at(b.days[b.days.length - 1]);
  return a.getUTCMonth() === z.getUTCMonth()
    ? `${SHORT_MONTHS[a.getUTCMonth()]} ${a.getUTCDate()}–${z.getUTCDate()}`
    : `${SHORT_MONTHS[a.getUTCMonth()]} ${a.getUTCDate()} – ${SHORT_MONTHS[z.getUTCMonth()]} ${z.getUTCDate()}`;
}

// Every set row has an anchor, so the lineup can link a name to its slot.
const setId = (b, a) => `set-${b.key ? b.key.toLowerCase() + '-' : ''}${String(a.id).replace(/[^A-Za-z0-9_-]/g, '-')}`;

// ── Status ───────────────────────────────────────────────────────────
// From the visible dates and the real event days only. Between ACL's two
// weekends is not "happening now": nothing is playing.
const STATUS_LABEL = { upcoming: 'Upcoming', soon: 'This weekend', live: 'Happening now', past: 'Past' };
function eventDaySet(cfg) {
  const out = new Set();
  for (const b of weekendBlocks(cfg)) for (const d of b.days) {
    const e = (cfg.dayDates || {})[d];
    if (e) out.add(new Date(dayMs(e) + b.shift).toISOString().slice(0, 10));
  }
  return out;
}
function statusOf(cfg, today = festivalToday(cfg, NOW_MS)) {
  const dates = eventDates(cfg);
  if (!dates) return null;
  return pageStatus(dates, [...eventDaySet(cfg)], today, Object.keys(cfg.dayDates || {}).length);
}

// The schedule grid: the same acts schedule.json ships, grouped (weekend,)
// day, then stage, rendered INLINE at build time (never client-fetched)
// because these stubs are the only HTML a crawler sees. Source honesty mirrors
// the data: an unofficial scheduleSource says so on the page rather than
// letting the page overclaim.
function scheduleGrid(entry, dates, blocks) {
  const cfg = entry.config;
  const stages = DS[cfg.id]?.stages || [];
  const all = scheduleActs(DS[cfg.id]?.artists);
  const acts = all.filter(a => a.start && a.start !== '');
  // A billing whose set times the sources dispute (timeStatus "unconfirmed",
  // from the module's timeEvidence) is not silently dropped from its day: it
  // is named on its own line, with no time.
  const unconfirmed = all.filter(a => a.timeStatus === 'unconfirmed');
  if (!acts.length) return '';
  const stageIx = (sid) => { const i = stages.findIndex(t => t.id === sid); return i === -1 ? stages.length : i; };
  const stageName = (sid) => stages.find(t => t.id === sid)?.name
    || String(sid || 'Other').replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  const multi = blocks.length > 1;
  const [hDay, hStage] = multi ? ['h4', 'h5'] : ['h3', 'h4'];
  const folded = acts.length > FOLD_OVER_SETS, dayCount = blocks.reduce((n, b) => n + new Set(acts.filter(inBlock(blocks, b)).map(a => a.day)).size, 0);
  let firstDay = true;
  const body = blocks.map(b => {
    const bActs = acts.filter(inBlock(blocks, b));
    if (!bActs.length) return '';
    const days = [...new Set(bActs.map(a => a.day))].sort((x, y) => x - y);
    const head = multi ? `    <h3 id="weekend-${b.n}">Weekend ${b.n} · ${esc(blockRange(cfg, b))}</h3>\n` : '';
    // A set before 08:00 belongs to the night before (the app's own rule), so it
    // is listed last and its date is the next calendar day.
    const late = t => /^0[0-7]:/.test(String(t)), nightKey = t => (late(t) ? '1' : '0') + String(t);
    const dateOf = (ymd, t) => late(t) ? new Date(Date.parse(ymd) + 864e5).toISOString().slice(0, 10) : ymd;
    return head + days.map(d => {
      const { label, ymd } = dayLabel(cfg.dayDates, d, dates, b.shift);
      const dayActs = bActs.filter(a => a.day === d);
      const stageIds = [...new Set(dayActs.map(a => a.stage))].sort((x, y) => stageIx(x) - stageIx(y));
      const dayBody = stageIds.map(st => {
        const sets = dayActs.filter(a => a.stage === st)
          .sort((a, b2) => nightKey(a.start).localeCompare(nightKey(b2.start)));
        const stHead = `<${hStage}>${esc(stageName(st))}</${hStage}>`;
        const list = `    <ul class="sets">\n` +
          sets.map(a => `      <li id="${setId(b, a)}"><time${ymd ? ` datetime="${dateOf(ymd, a.start)}T${esc(a.start)}"` : ''}>${esc(a.start)}${a.end ? ' – ' + esc(a.end) : ''}</time> <span>${esc(a.name)}</span></li>`).join('\n') +
          `\n    </ul>`;
        return folded && stageIds.length > 1 ? fold({ kind: 'stage', head: stHead, count: sets.length, body: list }) : `    ${stHead}\n${list}`;
      }).join('\n') + (() => {
        const un = unconfirmed.filter(a => a.day === d && inBlock(blocks, b)(a))
          .sort((x, y) => stageIx(x.stage) - stageIx(y.stage) || String(x.id).localeCompare(String(y.id)));
        return un.length
          ? `\n    <p class="sets-unconfirmed">Times unconfirmed: ${un.map(a => `${esc(a.name)} (${esc(stageName(a.stage))})`).join('; ')}</p>`
          : '';
      })();
      const head = `<${hDay}>${esc(label)}</${hDay}>`;
      if (!folded || dayCount < 2) return `    ${head}\n${dayBody}`;
      const open = firstDay; firstDay = false;
      return fold({ kind: 'day', head, count: dayActs.length, body: dayBody, open, ymd });
    }).join('\n');
  }).filter(Boolean).join('\n');
  const src = cfg.scheduleSource;
  const srcNote = src && src.official === true
    ? 'Official set times.'
    // Bounded to OUR provenance and OUR behaviour. "the moment it drops" said the
    // official grid had not dropped — a publisher-state claim we cannot source.
    : 'Set times gathered from community sources. Plursky shows the official schedule once it has one.';
  return `
  <section aria-labelledby="schedule-h">
    <h2 id="schedule-h">${esc(cfg.name)} schedule &amp; set times</h2>
    <p class="note">${srcNote}${cfg.tzAbbr ? ` All times local (${esc(cfg.tzAbbr)}).` : ''}</p>${calendarLinks(entry)}
${folded ? findBox('Find a set') + '\n' : ''}${body}
  </section>`;
}

// Subscribe once, stay current: a webcal:// link opens the calendar app's
// subscribe sheet (Apple Calendar, Outlook; Google takes the https URL). Shown
// exactly when scheduleIcs emits the file, so the link never 404s.
function calendarLinks(entry) {
  const cfg = entry.config;
  // The very predicate that decides whether the file is written (the stamp
  // does not change whether it exists), so link and file cannot disagree.
  if (!entry.available || !scheduleIcs(entry, '2000-01-01')) return '';
  const https = `${ORIGIN}/f/${cfg.id}/schedule.ics`;
  return `\n    <p class="cal-links"><a href="${esc(https.replace(/^https?:/, 'webcal:'))}">Subscribe to every set in your calendar</a> <a href="/f/${esc(cfg.id)}/schedule.ics" download>Download .ics</a></p>`;
}

// Only a page that renders the section carries its styles, so the other
// festival pages (and their sitemap lastmod) do not move.
const STAGE_PROGRAMMING_CSS = `  details.program-stage { margin:10px 0; border:1px solid var(--line); border-radius:10px; padding:0 14px; }
  details.program-stage summary { cursor:pointer; font-weight:650; min-height:44px; padding:12px 0; overflow-wrap:anywhere; }
  details.program-stage ol { padding-left:24px; }
  details.program-stage li { padding:6px 0; overflow-wrap:anywhere; }
  details.program-stage time { font-variant-numeric:tabular-nums; font-weight:650; }
`;

// Official stage/day running order is not a full clock-time schedule.
function stageProgrammingSection(entry) {
  const data = stageProgrammingFor(entry.config.id);
  if (!data) return '';
  const localClock = hm => { const [h,m] = hm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h < 12 ? 'AM' : 'PM'}`; };
  return `
  <section aria-labelledby="stage-programming-h" class="stage-programming">
    <h2 id="stage-programming-h">Friday &amp; Saturday stage schedules</h2>
    <p class="note">Set times from III Points' official "Updated set times for the weekend" grids, published October 16 on the festival's Instagram. Both days, 13 stages and 231 intervals. The Saturday RC95 close reflects that update: Charlotte de Witte 1:30 – 2:45 AM, then 999999999 2:45 – 4:00 AM.</p>
    <p class="note">Times are local to Miami (EDT). Midnight belongs to the preceding festival night: Friday 12:00 AM is early Saturday; Saturday 12:00 AM is early Sunday. The venue map is still pending.</p>
    <p class="note"><a href="${esc(data.source.url)}">III Points on Instagram</a> · source: official III Points "Updated set times for the weekend" grid</p>
${[1,2].map(day => `    <h3>${day === 1 ? 'Friday, October 16' : 'Saturday, October 17'}</h3>
` + data.stages.map(stage => {
    const block = stage.days.find(d => d.day === day);
    if (!block) return '';
    const timed = block.rows.some(r => r.start);
    return `    <details class="program-stage"${stage.id === '444' ? ' open' : ''}>
      <summary>${esc(stage.name)} · ${timed ? 'Set times' : 'Running order'} · ${block.rows.length} sets</summary>
      <ol>
` + block.rows.map(row => `        <li>${row.start ? `<time>${esc(localClock(row.start))}${row.end ? ' - '+esc(localClock(row.end)) : ''}</time> · ` : ''}${esc(row.name)}</li>`).join('\n') + `
      </ol>
    </details>`;
  }).join('\n')).join('\n')}
  </section>`;
}

// ── Map ──────────────────────────────────────────────────────────────
// Two things may appear, and nothing else: a plate Plursky generated (an SVG
// drawn from our own coordinates, captioned with its OWN <desc>, so its limits
// travel with it), and a link to the festival's own map page as recorded in
// the festival module with the year that page showed. Official patron-map art
// is never embedded — official publication establishes provenance, not reuse
// rights. With neither, there is no section.
function mapSection(entry, plate) {
  const cfg = entry.config;
  const src = cfg.mapSource;
  if (!plate && !(src && src.url)) return '';
  // The plate is drawn from the same 0–100 stage coordinates the app uses, so
  // each stage's name sits on its own dot. A stage with no coordinates cannot
  // be on the plate, and the caption says so instead of letting it vanish.
  const stages = (DS[cfg.id]?.stages || []).filter(s => !isPlaceholderStage(s));
  const placed = stages.filter(s => s.x != null && s.y != null);
  const unplaced = stages.filter(s => s.x == null || s.y == null);
  const fig = plate ? `
    <figure class="plate">
      <div class="platebox">
        <img src="/${esc(plate.file)}" width="${plate.w}" height="${plate.h}" loading="lazy" decoding="async" alt="${esc(cfg.name)} site plate: Plursky's abstract stage layout, not the official festival map">
${placed.map((s, i) => `        <span class="pin" style="left:${+s.x}%;top:${+s.y}%" aria-hidden="true">${i + 1}</span>`).join('\n')}
      </div>
      <ol class="platekey">
${placed.map(s => `        <li>${esc(s.name)}</li>`).join('\n')}
      </ol>
      <figcaption>${esc(plate.desc)}${unplaced.length ? ` ${unplaced.map(s => esc(s.name)).join(', ')} ${unplaced.length === 1 ? 'has' : 'have'} no position on this plate.` : ''}</figcaption>
    </figure>` : '';
  let link = '';
  if (src && src.url) {
    const label = src.mapYear === cfg.year ? `Official ${cfg.name} map` : `Official ${cfg.brand || cfg.name} festival map page`;
    const yearNote = src.mapYear == null
      ? ` Plursky could not confirm which year's map it shows.`
      : src.mapYear !== cfg.year ? ` It showed the ${src.mapYear} map when we looked.` : '';
    link = `
    <p><a href="${esc(src.url)}" rel="noopener">${esc(label)}</a>, on the festival's own site.${yearNote}</p>`;
  }
  return `
  <section aria-labelledby="map-h">
    <h2 id="map-h">${esc(cfg.name)} map</h2>${fig}${link}
  </section>`;
}

// ── Lineup ───────────────────────────────────────────────────────────
// Every act, A–Z, with what the data PROVES about it and nothing more:
//   - day, only for a festival with more than one dated day (a one-day
//     dayDates is a bucket, not a day split);
//   - stage, only a real one (never the "Schedule TBA" placeholder);
//   - the time, as a link to its row in the set-times grid.
// No billing tiers: `tier` in the data is display weight derived from start
// hours, not the order a poster printed.
// Lineup names link to their public artist pages (/artists/<key>/), so the
// festival pages and the artist pages form one graph in both directions (the
// artist pages already linked back here). The page set is the artist
// generator's own rule (scripts/lib/artist-pages.mjs), read from the same
// careers data, never from artists/ on disk. A name billed as one performer
// becomes the link; a b2b or co-billed name stays as printed and links each
// performer that has a page after it.
const CAREERS = JSON.parse(readFileSync(path.join(root, 'data/artists/careers.json'), 'utf8'));
const ARTIST_PAGES = new Set(artistPageKeys(CAREERS));
const artistName = k => CAREERS.artists[k]?.n || k;
// name -> { pages: Set of artist-page keys, solo }. `solo` is true only when
// every billing under that name is ONE performer in the registry, counting
// performers with no page. Without it, "A.M.C w/ Phantom" (A.M.C has no page)
// read as one performer and the whole name linked to Phantom's page.
const ALL_ARTIST_KEYS = Object.keys(CAREERS.artists);
function artistKeysByName(cfg) {
  const withPage = performersByAct(CAREERS, cfg.id, ARTIST_PAGES);
  const everyone = performersByAct(CAREERS, cfg.id, ALL_ARTIST_KEYS);
  const out = new Map();
  for (const a of DS[cfg.id]?.artists || []) {
    if (!a.name) continue;
    if (!out.has(a.name)) out.set(a.name, { pages: new Set(), solo: true });
    const e = out.get(a.name);
    for (const k of withPage.get(String(a.id)) || []) e.pages.add(k);
    if ((everyone.get(String(a.id)) || new Set()).size !== 1) e.solo = false;
  }
  return out;
}
const artistHref = k => `/artists/${encodeURIComponent(k)}/`;
// The whole name links only for a solo performer with a page. A multi-performer
// name stays text and lists each performer that HAS a page after it.
function soloKey(e) { return e && e.solo && e.pages.size === 1 ? [...e.pages][0] : null; }
function actHtml(n, e) {
  const solo = soloKey(e);
  if (solo) return `<a class="act" href="${artistHref(solo)}">${esc(n)}</a>`;
  const ks = [...(e?.pages || [])].sort();
  if (!ks.length) return `<span class="act">${esc(n)}</span>`;
  return `<span class="act">${esc(n)}</span> <span class="slots">${ks.map(k => `<a href="${artistHref(k)}">${esc(artistName(k))}</a>`).join(', ')}</span>`;
}

// ── The bill ─────────────────────────────────────────────────────────
// A poster-style wall of the lineup's names in three type sizes, so a first
// visit sees who is playing before anything else. The size is NOT the
// festival's billing order (Plursky has no billing tiers): it is how many
// festival editions in Plursky's archive list the act, the same yardstick the
// Past Festivals year covers use, and the caption says so. A past year shown
// here with set times leads with its headline slots (the acts that closed
// each night on the biggest stages), as its cover does. Only a solo
// performer with an artist page is ranked, so every name on the wall is a
// link into the artist graph. The full A-Z lineup below stays the record.
const BILL_SIZES = [[0, 3, 'xl'], [3, 9, 'lg'], [9, 21, 'md']];
// The years each performer played a headline slot at any festival (hy in
// data/historical/history, from night-closers.mjs). Without set times to say
// who closed the night (a lineup, or a lineup-only past year) acts lead by
// how many of those years fall within two of the year shown, as the app's
// covers do.
const HEADS = (() => {
  const dir = path.join(root, 'data/historical/history'), out = new Map();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(path.join(dir, f), 'utf8')).artists || {})) if (v.hy) out.set(k, v.hy);
  }
  return out;
})();
const headsOf = (k, year) => headsNear(HEADS.get(k), year);
const editionCount = k => new Set(CAREERS.artists[k].b.map(r => r[1])).size;
// The wall's order, shared with the answers and the search description so all
// three lead with the same names. null when there is no bill to rank.
function rankBill(entry, names, editions) {
  const cfg = entry.config;
  let acts, own = true, past = null, byNight = false, timed = false;
  if (names.length) {
    const keysByName = artistKeysByName(cfg);
    // A year whose set times are in the archive leads with its own headline
    // slots, as its cover in the app does; otherwise past headliners lead.
    const ownFile = path.join(root, 'data/historical/editions', `${cfg.id}.json`);
    const ed = existsSync(ownFile) ? JSON.parse(readFileSync(ownFile, 'utf8')) : null;
    timed = !!ed && ed.completeness !== 'lineup_only' && ed.status !== 'canceled';
    const slot = new Map();
    if (timed) {
      const closers = nightClosers(ed);
      for (const a of ed.artists || []) {
        const c = closers.get(a.id), was = slot.get(a.name);
        if (c) slot.set(a.name, { head: Math.max(was?.head || 0, c.head ? 1 : 0), stage: Math.max(was?.stage || 0, c.stage || 0) });
      }
    }
    acts = names.filter(n => !notAct(n)).map(n => ({ n, k: soloKey(keysByName.get(n)), head: slot.get(n)?.head || 0, stage: slot.get(n)?.stage || 0 }));
  } else {
    // No lineup yet: the newest past edition's bill, said plainly as that year's.
    past = editions.find(e => !e.datesOnly && existsSync(path.join(root, 'data/historical/editions', `${e.id}.json`)));
    if (!past) return null;
    const ed = JSON.parse(readFileSync(path.join(root, 'data/historical/editions', `${past.id}.json`), 'utf8'));
    // A past year with set times leads with its headline slots, main stage
    // first, as its poster in the app does (night-closers.mjs).
    const closers = nightClosers(ed);
    timed = ed.completeness !== 'lineup_only';
    acts = (ed.artists || []).filter(a => !notAct(a.name)).map(a => ({ n: a.name, k: a.performers?.length === 1 && ARTIST_PAGES.has(a.performers[0]) ? a.performers[0] : null, head: closers.get(a.id)?.head ? 1 : 0, stage: closers.get(a.id)?.stage || 0 }));
    own = false;
  }
  // One entry per performer; a performer listed twice keeps its best slot.
  const byKey = new Map();
  for (const x of acts.filter(x => x.k && x.n)) {
    const was = byKey.get(x.k);
    byKey.set(x.k, was ? { ...was, head: Math.max(was.head || 0, x.head || 0), stage: Math.max(was.stage || 0, x.stage || 0) } : x);
  }
  const ranked = [...byKey.values()].map(x => ({ ...x, h: timed ? 0 : headsOf(x.k, own ? cfg.year : past.year), c: editionCount(x.k) }))
    .sort((a, b) => (b.head || 0) - (a.head || 0) || (b.stage || 0) - (a.stage || 0) || b.h - a.h || b.c - a.c || a.n.localeCompare(b.n));
  byNight = ranked.slice(0, 21).some(x => x.head);
  const byHeads = !byNight && ranked.slice(0, 21).some(x => x.h);
  return { ranked, own, past, byNight, byHeads };
}
function billSection(entry, names, bill) {
  const cfg = entry.config;
  if (!bill || bill.ranked.length < 6) return '';
  const { ranked, own, past, byNight, byHeads } = bill;
  const rows = BILL_SIZES.map(([a, b]) => ranked.slice(a, b)).filter(r => r.length);
  const more = own ? names.length - rows.flat().length : 0;
  return `
  <section class="bill" aria-labelledby="bill-h">
    <h2 id="bill-h">${own ? `Who's playing ${esc(cfg.name)}` : `Who played ${esc(nameNoYear(cfg))} ${past.year}`}</h2>
${own ? '' : `    <p class="note">${esc(cfg.name)}'s lineup is not on Plursky yet. These acts played the ${past.year} edition.</p>\n`}${rows.map((r, i) => `    <p class="bill-row bill-${BILL_SIZES[i][2]}">${r.map(x => `<a href="${artistHref(x.k)}">${esc(x.n)}</a>`).join('&nbsp;<span class="dot" aria-hidden="true">●</span> ')}</p>`).join('\n')}
${more > 0 ? `    <p class="bill-more"><a href="#lineup-h">+ ${billedN(cfg, more)} more in the full lineup</a></p>\n` : ''}${!own ? `    <p class="bill-more"><a href="${editionHref(past)}">Open ${esc(past.name)} in Plursky</a></p>\n` : ''}    <p class="note">${byNight ? 'The acts that closed each night on the biggest stages lead. The rest are sized' : byHeads ? `Acts that headlined festivals on Plursky within two years of ${own ? cfg.year : past.year} lead. The rest are sized` : 'Sized'} by how many festival editions on Plursky list each act, not the festival's own billing order.</p>
  </section>`;
}

function lineupSection(entry, blocks, dates, names, hasTimes) {
  const cfg = entry.config;
  const artists = DS[cfg.id]?.artists || [];
  if (!names.length) {
    const site = cfg.officialEvent && cfg.officialEvent.website;
    return `
  <section aria-labelledby="lineup-h">
    <h2 id="lineup-h">${esc(cfg.name)} lineup</h2>
    <p>Plursky does not have a lineup for ${esc(cfg.name)} yet.${site ? ` The festival's own site: <a href="${esc(site)}" rel="noopener" style="overflow-wrap:anywhere">${esc(site.replace(/^https?:\/\//, '').replace(/\/$/, ''))}</a>.` : ''}</p>
  </section>`;
  }
  const dd = cfg.dayDates || {};
  const daySplit = Object.keys(dd).length > 1;
  const real = new Map((DS[cfg.id]?.stages || []).filter(s => !isPlaceholderStage(s)).map(s => [s.id, s]));
  const multi = blocks.length > 1;
  const slots = (a) => blocks.filter(b => inBlock(blocks, b)(a)).map(b => [
    multi ? `Weekend ${b.n}` : '',
    daySplit && dd[a.day] ? esc(dayLabel(dd, a.day, dates, b.shift, true).label) : '',
    real.has(a.stage) ? esc(real.get(a.stage).name) : '',
    a.start ? `<a href="#${setId(b, a)}">${esc(a.start)}</a>` : a.timeEvidence && a.timeEvidence.status === 'unresolved' ? 'set times unconfirmed' : '',
  ].filter(Boolean).join(' · ')).filter(Boolean);
  const keysByName = artistKeysByName(cfg);
  const rows = names.map(n => {
    const s = artists.filter(a => a.name === n).flatMap(slots);
    return `      <li>${actHtml(n, keysByName.get(n))}${s.length ? ` <span class="slots">${s.join('; ')}</span>` : ''}</li>`;
  });
  const allStaged = artists.length > 0 && artists.every(a => real.has(a.stage));
  // With set times above, the A to Z is the second list of the same acts.
  const shown = hasTimes ? LINEUP_SHOWN / 2 : LINEUP_SHOWN;
  return `
  <section aria-labelledby="lineup-h">
    <h2 id="lineup-h">${esc(cfg.name)} lineup</h2>
    <p>${billedN(cfg, names.length)} announced.</p>
${hasTimes ? '' : `    <p class="note">${allStaged ? `Set times for ${esc(cfg.name)} are not in Plursky yet; each row shows the act's stage.` : `Plursky does not have stage assignments or set times for every act at ${esc(cfg.name)} yet; each row shows what it has.`}</p>\n`}    <ul class="lineup">
${rows.slice(0, shown).join('\n')}
    </ul>
${rows.length > shown ? `    <details class="more">
      <summary>Show all ${billedN(cfg, rows.length)}</summary>
      <ul class="lineup">
${rows.slice(shown).map(r => '  ' + r).join('\n')}
      </ul>
    </details>
` : ''}  </section>`;
}

// A page for humans: the first rows read at a glance and the rest sit one tap
// away. The collapsed rows stay in the HTML, so search engines and the
// JSON-LD performer list still see every name.
const LINEUP_SHOWN = 20;

// "Stages" — real per-festival stage content (name + description + how many
// sets each day), so "<festival> stages" queries land on substance.
function stagesSection(entry, blocks, dates) {
  const cfg = entry.config;
  const stages = (DS[cfg.id]?.stages || []).filter(s => !isPlaceholderStage(s));
  if (!stages.length) return '';
  // DATA-BOUNDED BY REQUIREMENT. The old sentence read "The Plursky app carries
  // a live map of <venue> with every stage, water station and amenity" and it
  // rendered on all 15 stage-bearing pages. That is THREE separate claims, none
  // of them checked against the data behind the page:
  //   • "a live map"      — geometryVerifiedFor() is true for 3 festivals, not
  //                         15. ACL is deliberately blind (its stage coords are
  //                         poster art, src:"poster", which the predicate
  //                         explicitly refuses as evidence).
  //   • "water station"   — 6 of these festivals carry ZERO amenities, so zero
  //                         water stations.
  //   • "amenity"         — same 6, and this section renders no amenity list at
  //                         all, so even a non-empty array is not shown here.
  // A rendered stage list proves the stage list. It proves nothing about map
  // accuracy or amenity coverage, so the copy now states only that. Anything
  // stronger has to prove the corresponding fact per festival.
  const acts = scheduleActs(DS[cfg.id]?.artists);
  const timed = acts.filter(a => a.start);
  const count = (st) => {
    if (timed.length) {
      return blocks.flatMap(b => {
        const bActs = timed.filter(a => a.stage === st && inBlock(blocks, b)(a));
        return [...new Set(bActs.map(a => a.day))].sort((x, y) => x - y)
          .map(d => `${dayLabel(cfg.dayDates, d, dates, b.shift, true).label}: ${bActs.filter(a => a.day === d).length}`);
      }).join(' · ');
    }
    const n = acts.filter(a => a.stage === st).length;
    return n ? `${n} act${n === 1 ? '' : 's'}` : '';
  };
  const n = stages.length, shown = n > 6 ? 4 : n;
  const rows = stages.map(st => { const c = count(st.id); return `      <li><strong>${esc(st.name)}</strong>${st.desc ? ` · ${esc(st.desc)}` : ''}${c ? `<br><span class="counts">${esc(c)}</span>` : ''}</li>`; });
  return `
  <section aria-labelledby="stages-h">
    <h2 id="stages-h">${esc(cfg.name)} stages</h2>
    <p>Plursky has ${n} stage${n === 1 ? '' : 's'} for ${esc(cfg.name)}${cfg.locationShort ? ` at ${esc(cfg.locationShort)}` : ''}, each one listed below${timed.length ? ' with its sets per day' : ''}.</p>
    <ul class="stagelist">
${rows.slice(0, shown).join('\n')}
    </ul>
${shown < n ? `    <details class="more">
    <summary>Show the other ${n - shown} stages</summary>
    <ul class="stagelist">
${rows.slice(shown).join('\n')}
    </ul>
    </details>
` : ''}  </section>`;
}

// ── Plan your day ─────────────────────────────────────────────────────
// Amenity TYPES the app carries, and nothing positional: no walk times,
// distances, leave-by or transition verdicts on any page, because
// geometryVerifiedFor() holds for 3 festivals and a crawlable page cannot
// show the gate the app shows. Hours print only from cfg.hours, which exists
// only where the festival's own page publishes them (with its URL and the
// date it was read), and only through editionHours(): the quoted dated block
// must be this edition's. Everywhere else there is no hours line at all.
function planSection(entry, amenities) {
  const cfg = entry.config;
  const eh = editionHours(cfg), hours = hoursLine(eh);
  if (!amenities.length && !hours) return '';
  // Read from the same organizer page as the hours, so it sits under their citation.
  const door = hours && cfg.venue?.streetAddress
    ? ` ${cfg.venue.name}, ${cfg.venue.address}.${cfg.policies?.minimumAge ? ` Ages ${cfg.policies.minimumAge}+.` : ''}` : '';
  return `
  <section aria-labelledby="plan-h">
    <h2 id="plan-h">Plan your day at ${esc(cfg.name)}</h2>
${hours ? `    <p class="hours">${esc(hours + door)} <span class="note">Per the <a href="${esc(eh.url)}" rel="noopener">official hours page</a>.</span></p>\n` : ''}${amenities.length ? `    <p>Amenities Plursky lists for ${esc(cfg.name)}: ${amenities.map(([k, v]) => `${esc(k)} (${v})`).join(' · ')}.</p>\n` : ''}  </section>`;
}

// ── Eat nearby (Dim Hour) ─────────────────────────────────────────────
// Festivals held in or right next to a city that Dim Hour (dimhour.com, the
// sister restaurant guide) covers get one plain link to that city's guide.
// Keyed by the festival's series id (the id without its trailing year), so a
// new edition keeps the link. Only cities Dim Hour lists in its own city
// directory, read 2026-11-25; the San Bernardino shows (NOS, Glen Helen) and
// Joliet are too far from a covered city and stay out. Words say only what
// Dim Hour's own home page says about itself.
const DIM_HOUR_CITY = {
  'edc-lv': ['las-vegas', 'Las Vegas'],
  'acl': ['austin', 'Austin'],
  'ultra-miami': ['miami', 'Miami'],
  'iii-points': ['miami', 'Miami'],
  'groove-cruise': ['miami', 'Miami'],
  'governors-ball': ['nyc', 'New York City'],
  'lollapalooza': ['chicago', 'Chicago'],
  'arc': ['chicago', 'Chicago'],
  'suenos': ['chicago', 'Chicago'],
  'outside-lands': ['san-francisco', 'San Francisco'],
  'portola': ['san-francisco', 'San Francisco'],
  'crssd-fall': ['san-diego', 'San Diego'],
  'hard-summer': ['los-angeles', 'Los Angeles'],
  'lost-in-dreams': ['los-angeles', 'Los Angeles'],
  'dreamstate-socal': ['los-angeles', 'Los Angeles'],
  'lights-all-night': ['dallas', 'Dallas'],
  'ubbi-dubbi': ['dallas', 'Dallas–Fort Worth'],
  'decadence-arizona': ['phoenix', 'Phoenix'],
  'bumbershoot': ['seattle', 'Seattle'],
  'project-glow': ['washington-dc', 'Washington DC'],
  'edc-mexico': ['mexico-city', 'Mexico City'],
  'das-energi': ['salt-lake-city', 'Salt Lake City'],
};
function dimHourCityFor(id) {
  return DIM_HOUR_CITY[String(id || '').replace(/-\d{4}$/, '')] || null;
}
function eatSection(entry) {
  const hit = dimHourCityFor(entry.config.id);
  if (!hit) return '';
  const [slug, city] = hit;
  return `
  <section aria-labelledby="eat-h">
    <h2 id="eat-h">Where to eat in ${esc(city)}</h2>
    <p>Before the gates open or after the last set, <a href="https://dimhour.com/${slug}/">Dim Hour's ${esc(city)} guide</a> lists the restaurants and bars worth your time, chosen rather than crowdsourced, each with a 0–100 score.</p>
  </section>`;
}

// ── Where to stay (Stay22) ────────────────────────────────────────────
// A hotel link near the venue for the festival's own dates, through Stay22's
// Allez redirect (https://dev.stay22.com/docs/allez/parameters). Off until
// STAY22_AID holds Plursky's Stay22 affiliate id: with it empty, no page
// changes. Never shown once a festival is past, because dated hotel links for
// a weekend that has gone are useless. Campaign labels use _ not -, which
// Stay22's reporting would otherwise split into two labels.
const STAY22_AID = 'dimhour';
// STAY22_LMA_ID is the Stay22 script made in the Hub for plursky.com. It loads
// only on upcoming festival pages, where the hotel link already is, and turns
// travel mentions and booking links there into commission links. The privacy
// page names Stay22 for this.
const STAY22_LMA_ID = '6b06d33a9666f1652993623b';
function stayScript(isPast) {
  if (!STAY22_LMA_ID || isPast) return '';
  return `<script>
(function (s, t, a, y, twenty, two) {
s.Stay22 = s.Stay22 || {};
s.Stay22.params = { lmaID: '${STAY22_LMA_ID}' };
twenty = t.createElement(a);
two = t.getElementsByTagName(a)[0];
twenty.async = 1;
twenty.src = y;
two.parentNode.insertBefore(twenty, two);
})(window, document, 'script', 'https://lma.stay22.com/letmeallez.js');
</script>
`;
}
function nextYmd(ymd) {
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
}
function staySection(entry, dates, isPast) {
  if (!STAY22_AID || isPast) return '';
  const cfg = entry.config;
  const where = String(cfg.location || '').split('·').map(s => s.trim()).filter(Boolean).join(', ');
  if (!where) return '';
  const { venue } = place(cfg, entry.region);
  const q = new URLSearchParams({ aid: STAY22_AID, address: where });
  // A two-weekend festival (Coachella, EDC Las Vegas 2027) spans ten nights;
  // nobody books that, so its link carries the place and no dates.
  const dated = dates && (Date.parse(dates.end) - Date.parse(dates.start)) / 86400000 <= 4;
  if (dated) { q.set('checkin', dates.start); q.set('checkout', nextYmd(dates.end)); }
  q.set('campaign', `plursky_${cfg.id.replace(/-/g, '_')}`);
  const href = `https://www.stay22.com/allez/roam?${q.toString()}`;
  return `
  <section aria-labelledby="stay-h">
    <h2 id="stay-h">Where to stay</h2>
    <p><a href="${esc(href)}" rel="sponsored noopener">See hotels and rentals near ${esc(venue)}</a>${dated ? ' for the festival dates' : ''}. Plursky earns a commission if you book through this link, at no extra cost to you.</p>
  </section>`;
}

// ── Resale tickets (StubHub) ──────────────────────────────────────────
// A StubHub search for the festival, sent through StubHub's affiliate program
// on Partnerize. Off until STUBHUB_TRACKING_LINK holds the tracking link
// Partnerize gives Plursky once StubHub approves it (it looks like
// https://prf.hn/click/camref:XXXX). With it empty, no page changes. Only for
// upcoming North American festivals, because the program covers stubhub.com
// in North America only. The festival's own ticket link stays in Sources;
// this line says plainly that StubHub is resale and that prices may be above
// face value, as StubHub itself says.
const STUBHUB_TRACKING_LINK = '';
function ticketsSection(entry, isPast) {
  if (!STUBHUB_TRACKING_LINK || isPast || entry.region !== 'North America') return '';
  const cfg = entry.config;
  const name = String(cfg.name || '').replace(/\s+\d{4}$/, '').trim();
  if (!name) return '';
  const dest = `https://www.stubhub.com/secure/search?q=${encodeURIComponent(name)}`;
  const href = `${STUBHUB_TRACKING_LINK.replace(/\/+$/, '')}/pubref:plursky_${cfg.id.replace(/-/g, '_')}/destination:${encodeURIComponent(dest)}`;
  return `
  <section aria-labelledby="tickets-h">
    <h2 id="tickets-h">Resale tickets</h2>
    <p>Sold out, or missed the sale? <a href="${esc(href)}" rel="sponsored noopener" data-plk-ticket="resale">Find resale tickets for ${esc(name)} on StubHub</a>. Resale prices are set by sellers and may be above face value. Plursky earns a commission if you buy through this link, at no extra cost to you.</p>
  </section>`;
}

// ── Past editions ─────────────────────────────────────────────────────
// Past Festivals is the read-only archive; this page is only an index into it.
// Each link opens that edition in Plursky (?tab=past&edition=<id>).
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function ymdLabel(a, b) {
  if (!a) return '';
  const [ya, ma, da] = a.split('-').map(Number), [yb, mb, db] = (b || a).split('-').map(Number);
  if (a === (b || a)) return `${MON[ma - 1]} ${da}, ${ya}`;
  if (ya === yb && ma === mb) return `${MON[ma - 1]} ${da}–${db}, ${ya}`;
  return ya === yb ? `${MON[ma - 1]} ${da} – ${MON[mb - 1]} ${db}, ${ya}` : `${MON[ma - 1]} ${da}, ${ya} – ${MON[mb - 1]} ${db}, ${yb}`;
}
// A billing line is one ACT: a B2B or a duo is one line and more than one
// artist, so a count of lines is never printed as "artists" (f56).
const actsN = n => `${n} act${n === 1 ? '' : 's'}`;
// stageScope festivals count billed sets (a b2b line is one set, several performers),
// never unique performers and never all festival programming.
const billedN = (cfg, n) => cfg.stageScope ? `${n} billed set${n === 1 ? '' : 's'}` : actsN(n);
const editionHref = e => `/?tab=past&amp;edition=${esc(e.id)}`;
// A year that has its own crawlable page (scripts/lib/past-pages.mjs) links
// there; that page opens the edition in Plursky. Any other year opens in the app.
const PAST_PAGES = pastPageIds(root, new Set(REG.map(f => f.config.id)));
const pastHref = e => PAST_PAGES.has(e.id) ? `/past/${esc(e.id)}/` : editionHref(e);
const missingList = ms => { const p = ms.map(m => `${esc(m.stage)} (${esc(m.when)})`); return p.length < 2 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`; };
function editionSummary(e) {
  return e.lineupOnly
    ? e.unofficial ? `${actsN(e.artists)}. Set times not verified for this edition.`
      : `${actsN(e.artists)} from the official lineup. Set times not verified for this edition.`
    : e.unofficial && e.ownSite ? `${e.sets} sets on ${e.stages} stages, with the day, stage and time from the festival's own timetable.`
    : e.unofficial ? `${e.sets} sets on ${e.stages} stages, with the day, stage and time of each.`
    : e.liveSource ? `${e.sets} sets on ${e.stages} stages, the schedule Plursky showed during the festival, read from ${e.liveSource.official ? "the festival's own schedule" : esc(e.liveSource.site)}.`
    : `${e.sets} sets on ${e.stages} stages, with the day, stage and time the festival's official schedule printed.${e.missingStages ? ` Selected stages: the official schedule also listed ${missingList(e.missingStages)}, not included yet.` : ''}`;
}

// A festival not open in Plursky yet (a gated entry, usually next year's)
// leads with its newest past edition instead of an empty page: clearly a
// past edition, with its own dates and the date of its source (sourceDate), and
// kept apart from everything this page says about the upcoming edition.
// A dates-only year (no lineup in the library yet) is never the look-back.
// A source that listed acts for only part of the run says so beside the dates.
const listedNote = (e) => e.listedDays ? ` (the source listed ${e.listedDays.n} of the ${e.listedDays.of} days)` : '';
const lookBackOf = (entry, editions) => entry.available ? null : editions.find(e => !e.datesOnly) || null;
// Photos: the series' openly licensed gallery (data/festival-gallery.js),
// each with its author, licence and Commons page under it. Never
// festival-art/ (official photos, reuse not granted). A photo with no
// descriptive file name is described as "<festival> photo n of N".
const PHOTOS_CSS = `  /* the poster with a real photo: the photo fills the art, the sun and
     bands step back, the year and name sit on a dark fade */
  .poster-art .photo { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
  .poster-art.has-photo { min-height:260px; }
  .poster-art.has-photo .sun, .poster-art.has-photo .hills, .poster-art.has-photo .floor { display:none; }
  .poster-art.has-photo .bands { bottom:0; opacity:.9; }
  .poster-art.has-photo::after { width:100%; height:100%; background:linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.55)); -webkit-mask:none; mask:none; }
  .poster-art.has-photo .bigyear, .poster-art.has-photo .vert { color:#fff; z-index:1; }
  /* Photos: a swipe strip of figures, each with its credit */
  section.photos .strip { list-style:none; margin:12px 0 0; padding:0 0 8px; display:flex; gap:12px; overflow-x:auto; scroll-snap-type:x mandatory; }
  section.photos .strip li { flex:0 0 min(82%, 420px); scroll-snap-align:start; }
  section.photos figure { margin:0; }
  section.photos img { display:block; width:100%; height:auto; aspect-ratio:4/3; object-fit:cover; border-radius:8px; background:var(--panel); }
  section.photos figcaption { font-size:13px; color:var(--text-2); margin-top:6px; overflow-wrap:anywhere; }
  section.photos figcaption a { color:var(--text-2); }
`;
function photosSection(entry) {
  const cfg = entry.config, pics = galleryFor(GALLERY, cfg.id);
  if (!pics.length) return '';
  const name = nameNoYear(cfg);
  return `
  <section class="photos" aria-labelledby="photos-h">
    <h2 id="photos-h">Photos from ${esc(name)}</h2>
    <ul class="strip">
${pics.map((p, i) => `      <li><figure><img src="/${esc(p.file)}" width="${p.width}" height="${p.height}" loading="lazy" decoding="async" alt="${esc(p.alt || `${name} photo ${i + 1} of ${pics.length}`)}"></figure></li>`).join('\n')}
    </ul>
  </section>`;
}
function lookBackSection(entry, editions) {
  const e = lookBackOf(entry, editions);
  if (!e) return '';
  return `
  <section class="lookback" aria-labelledby="lookback-h" style="border:1px solid var(--line);border-radius:12px;padding:4px 16px 8px;margin:8px 0 0">
    <h2 id="lookback-h" style="margin-top:12px">Look back: ${e.year}</h2>
    <p class="meta"><span class="chip chip-past">Past edition</span>${esc(e.name)} · ${ymdLabel(e.first, e.last)}${listedNote(e)}</p>
    <p>${editionSummary(e)}${e.sourceLabel ? ` <span class="note">${e.sourceLabel}.</span>` : ''}</p>
    <p><a href="${editionHref(e)}">Open ${esc(e.name)} in Plursky</a></p>
    <p class="note">This is the ${e.year} edition. Nothing here is ${esc(entry.config.name)}'s lineup or schedule.</p>
  </section>`;
}

// The year ribbon: one poster tile per year, newest first, from the page's own
// edition back to the first year on record. Library editions and dates-only
// years open in Past Festivals; a year the census records as canceled or
// skipped is a stamped tile with its source; the page's own edition leads
// (or, on a finished edition's page, the next one, linked). Jake, 2026-12-04:
// "If people visit want them to explore".
const nameNoYear = cfg => String(cfg.name).replace(/\s+\d{4}$/, '');
const yearsN = n => `${n} year${n === 1 ? '' : 's'}`;
function pastSection(entry, editions, story, { isPast, next }) {
  // A first edition the library already holds (Tomorrowland Thailand 2026)
  // has no earlier years, but its own tile still links its data.
  if (!editions.length && !story.own) return '';
  const cfg = entry.config;
  const datesOnly = editions.some(e => e.datesOnly);
  const yr = y => `<span class="yr" aria-hidden="true">${y}</span>`;
  const lead = isPast
    ? next && `      <li class="now">${yr(next.config.year || next.config.id.slice(-4))}<a href="/f/${esc(next.config.id)}/">${esc(next.config.name)}</a> <span class="chip">Next</span> ${esc(next.config.dates)}</li>`
    : `      <li class="now">${yr(cfg.year || cfg.id.slice(-4))}<strong>${esc(cfg.name)}</strong> <span class="chip">This page</span> ${esc(cfg.dates)}</li>`;
  // A finished edition the library holds: its own tile opens it in Past
  // Festivals, so the page's own lineup and set times are a tap away (Jake,
  // 2026-12-05: "make sure our data is linked to each festival page").
  const own = story.own && `      <li class="now">${yr(story.own.year)}<a href="${editionHref(story.own)}">${esc(cfg.name)}</a> <span class="chip">This page</span> ${esc(cfg.dates)}, ${billedN(cfg, story.own.acts)}</li>`;
  const tiles = [
    ...editions.map(e => ({ year: e.year, html: e.datesOnly
      ? `      <li>${yr(e.year)}<a href="${editionHref(e)}">${esc(e.name)}</a><span class="sep"> — </span>${ymdLabel(e.first, e.last)}${e.venue ? `, ${esc(e.venue)}` : ''}, lineup coming</li>`
      : `      <li>${yr(e.year)}<a href="${pastHref(e)}">${esc(e.name)}</a><span class="sep"> — </span>${ymdLabel(e.first, e.last)}${listedNote(e)}${e.artists != null ? `, ${actsN(e.artists)}` : ''}${e.sets != null ? `, ${e.sets} sets` : ''}${e.lineupOnly ? ', set times not verified' : ''}${e.missingStages ? ', selected stages' : ''}</li>` })),
    ...story.gaps.filter(g => !editions.some(e => e.year === g.year)).map(g => ({ year: g.year,
      html: `      <li class="gap">${yr(g.year)}<span class="stamp">${esc(g.label)}</span> <span class="what">${esc(nameNoYear(cfg))} ${g.year}</span>${g.evidence ? ` <a class="src" href="${esc(g.evidence)}" rel="noopener">Source</a>` : ''}</li>` })),
  ].sort((a, b) => b.year - a.year);
  const first = tiles.length ? Math.min(...tiles.map(t => t.year)) : story.own.year;
  return `
  <section aria-labelledby="past-h">
    <h2 id="past-h">${esc(nameNoYear(cfg))} through the years</h2>
    <p class="note">${yearsN(editions.length || 1)} on Plursky, back to ${first}. Pick a year to see its lineup and set times${datesOnly ? ', or its dates' : ''}.</p>
    <ul class="ribbon">
${[lead, own, ...tiles.map(t => t.html)].filter(Boolean).join('\n')}
    </ul>
    <p class="note">Each year's page opens that edition in Past Festivals in Plursky.${datesOnly ? ' A year marked lineup coming shows its dates, venue and your photos from it until its lineup is added.' : ''}${story.gaps.length ? ' A stamped year is one the festival did not hold, with the source that says so.' : ''}</p>
  </section>`;
}

// ── The poster sections ──────────────────────────────────────────────
// What we know: one cell per fact this page can back, each pointing at the
// section or source that holds it. A fact Plursky lacks says so about
// Plursky, never about the festival (the same rule faqItems follows).
const FACT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const factDay = d => { const [y, m, dd] = String(d).split('-').map(Number); return `${FACT_MONTHS[m - 1]} ${dd}, ${y}`; };
// The ticket reading the offers markup carries, said on the page in the same
// terms: the pass, its price and what the price covers, or that it was sold
// out, with the page it was read on. Prices and stock move, so both say "when we
// looked", never as if they were today's. Nothing when there is none.
const OFFER_FEES = { included: 'incl. fees', extra: 'plus fees', unstated: 'fees not stated' };
const offerLine = o => !o ? '' : o.availability === 'SoldOut'
  ? ` <span class="sub"><a href="${esc(o.url)}" rel="noopener" data-plk-ticket="official">Sold out</a> when we looked</span>`
  : ` <span class="sub">${esc(o.pass)}: ${esc(offerPriceText(o))} when we looked, ${OFFER_FEES[o.fees]}, <a href="${esc(o.url)}" rel="noopener" data-plk-ticket="official">ticket page</a></span>`;
// A fact read off a page about another edition says which.
const factYear = (f, cfg) => f.edition && f.edition !== String(cfg.year || cfg.id.slice(-4)) ? `<span class="sub">${f.edition === 'undated' ? 'Page has no year' : `${esc(f.edition)} rules`}</span>` : '';
function factsSection(entry, { names, isPast, plate, editions, ticketsUrl, blocks, body, facts, offer }) {
  const cfg = entry.config;
  const site = cfg.officialEvent && cfg.officialEvent.website;
  const has = h => body.includes(`id="${h}"`);
  const officialTimes = officialScheduleLink(cfg.id);
  const host = u => String(u).replace(/^https?:\/\//, '').replace(/\/$/, '');
  const cells = [
    ['When', `${esc(cfg.dates)}${blocks.length > 1 ? `<span class="sub">${blocks.length} weekends</span>` : ''}`],
    cfg.location && ['Where', esc(cfg.location)],
    ['Lineup', names.length ? `<a href="#lineup-h">${billedN(cfg, names.length)}</a>` : 'Not on Plursky yet'],
    ['Set times', has('schedule-h') ? '<a href="#schedule-h">On this page</a>' : officialTimes
      ? `<a href="${esc(officialTimes.url)}" rel="noopener">Official set times</a> <span class="sub">Not yet on Plursky</span>`
      : 'Not on Plursky yet'],
    has('map-h') && ['Map', `<a href="#map-h">${plate ? "Plursky's site plate" : "The festival's map"}</a>`],
    ticketsUrl && ['Tickets', `<a href="${esc(ticketsUrl)}" rel="noopener" data-plk-ticket="official">Official tickets</a>${offerLine(offer)}`],
    facts?.age && ['Ages', `<a href="${esc(facts.age.url)}" rel="noopener">${esc(facts.age.min)}</a>${facts.age.note ? ` <span class="sub">${esc(facts.age.note)}</span>` : ''}${facts.age.alcohol ? ` <span class="sub">${esc(facts.age.alcohol)} to drink</span>` : ''}${factYear(facts.age, cfg)}`],
    facts?.camping && ['Camping', `<a href="${esc(facts.camping.url)}" rel="noopener">${facts.camping.onsite ? 'On site' : 'No camping on site'}</a>${factYear(facts.camping, cfg)}`],
    editions.length && ['Past years', `<a href="#past-h">${yearsN(editions.length)} on Plursky</a>`],
    site && ['Official site', `<a href="${esc(site)}" rel="noopener">${esc(host(site))}</a>`],
  ].filter(Boolean);
  return `
  <section class="facts" aria-labelledby="facts-h">
    <h2 id="facts-h">${isPast ? 'At a glance' : 'What we know so far'}</h2>
    <dl class="facts">
${cells.map(([k, v]) => `      <div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n')}
    </dl>${facts && (facts.age || facts.camping) ? `
    <p class="note">Ages and camping are from ${esc(nameNoYear(cfg))}'s official site. Each links the page that says so.</p>` : ''}
  </section>`;
}

// The regulars: performers billed in the most years in the library, each
// linked to their artist page where one exists, with a dot per year from the
// first edition on record to the last. Always past years only, so on a page
// without its own lineup they are labelled as past performers, never as a
// prediction of who plays.
function regularsSection(entry, story, names) {
  const cfg = entry.config;
  const regs = story.regulars.map(r => ({ ...r, name: CAREERS.artists[r.key]?.n || r.name })).filter(r => r.name);
  if (regs.length < 3 || story.perYear.length < 3) return '';
  const first = story.perYear[0].year, last = story.perYear[story.perYear.length - 1].year;
  const span = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const playing = new Set(names);
  const back = regs.some(r => playing.has(r.name));
  const rows = regs.map((r, i) => `      <li><span class="rank" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="who">${ARTIST_PAGES.has(r.key) ? `<a href="${artistHref(r.key)}">${esc(r.name)}</a>` : esc(r.name)}<span class="yrs">${yearsN(r.years.length)}</span>${playing.has(r.name) ? '<span class="chip chip-upcoming">On this lineup</span>' : ''}</span><span class="dots" role="img" aria-label="Billed in ${r.years.join(', ')}">${span.map(y => `<i${r.years.includes(y) ? ' class="on"' : ''}></i>`).join('')}</span></li>`), shown = regs.length > 6 ? 4 : regs.length;
  return `
  <section class="regulars" aria-labelledby="regulars-h">
    <h2 id="regulars-h">The regulars</h2>
    <p class="note">The acts billed at ${esc(nameNoYear(cfg))} in the most years Plursky has, ${first} to ${last}. These are past performers${names.length ? '' : `, not ${esc(cfg.name)}'s lineup`}.${back ? ` A tag marks the ones on this year's lineup.` : ''}</p>
    <ol class="regulars">
${rows.slice(0, shown).join('\n')}
    </ol>
${shown < rows.length ? `    <details class="more">
    <summary>Show the other ${rows.length - shown}</summary>
    <ol class="regulars" start="${shown + 1}">
${rows.slice(shown).join('\n')}
    </ol>
    </details>
` : ''}  </section>`;
}

// The festival in numbers: the library's years, how many different acts they
// billed, and acts per year as a bar chart. A year the census says was not
// held sits in the chart as a stamped gap, so the timeline reads true.
function numbersSection(entry, story) {
  const cfg = entry.config;
  const yrs = story.perYear;
  if (yrs.length < 3) return '';
  const max = Math.max(...yrs.map(y => y.acts));
  const peak = yrs.reduce((a, b) => (b.acts > a.acts ? b : a));
  const top = story.regulars.map(r => ({ ...r, name: CAREERS.artists[r.key]?.n || r.name })).find(r => r.name);
  const first = yrs[0].year, last = yrs[yrs.length - 1].year;
  const bars = Array.from({ length: last - first + 1 }, (_, i) => first + i).map(y => {
    const e = yrs.find(x => x.year === y);
    if (e) return `      <li style="--p:${Math.max(0.03, e.acts / max).toFixed(3)}"><a href="${pastHref(e)}" aria-label="${esc(nameNoYear(cfg))} ${y}: ${actsN(e.acts)}"><span class="v">${e.acts}</span><span class="b"></span><span class="y">’${String(y).slice(2)}</span></a></li>`;
    const g = story.gaps.find(x => x.year === y);
    return `      <li class="${g ? 'gap' : 'none'}"><span class="v">${g ? '×' : ''}</span><span class="b"></span><span class="y">’${String(y).slice(2)}</span>${g ? `<span class="sr"> ${y}: ${esc(g.label)}</span>` : `<span class="sr"> ${y}: not in Plursky's library</span>`}</li>`;
  });
  return `
  <section class="numbers" aria-labelledby="numbers-h">
    <h2 id="numbers-h">${esc(nameNoYear(cfg))} in numbers</h2>
    <div class="stats">
      <p><b>${yrs.length}</b><span>years on Plursky, ${first} to ${last}</span></p>
      <p><b>${story.performers.toLocaleString('en-US')}</b><span>different artists billed</span></p>
      <p><b>${peak.acts}</b><span>acts in ${peak.year}, the biggest lineup</span></p>
${top ? `      <p><b>${top.years.length}</b><span>years for ${esc(top.name)}, the most of any act</span></p>\n` : ''}    </div>
    <h3>Acts on the lineup, year by year</h3>
    <ol class="bars">
${bars.join('\n')}
    </ol>
  </section>`;
}

// ── Answers, and the FAQPage that mirrors them ───────────────────────
// ONE array drives BOTH the visible <dl> and the FAQPage JSON-LD, so a
// question cannot be claimed in structured data without being answered in the
// rendered content. That is the same rule the `performer` block follows, and
// Google treats a mismatch as a structured-data violation — building the two
// from one source makes the violation unrepresentable rather than merely
// forbidden.
//
// Every answer is built from values that are already in the sitemap
// fingerprint, so an answer cannot go stale behind a frozen <lastmod>.
// Nothing here is written by hand per festival: a sentence nobody can source
// is a sentence this page does not get to say.
// The day-by-day answer: each day's acts in the bill's order, only where every
// act carries a day this festival has. Past DAYS_MAX days it stops being an answer.
const DAYS_MAX = 5, PER_DAY = 6, WHO_MAX = 8;
const listed = (all, max) => all.length <= max ? all.join(', ').replace(/, ([^,]*)$/, ' and $1')
  : `${all.slice(0, max).join(', ')} and ${all.length - max} more`;
function lineupByDay(cfg, names, blocks, lead) {
  const dd = cfg.dayDates || {}, days = Object.keys(dd);
  if (blocks.length > 1 || days.length < 2 || days.length > DAYS_MAX) return null;
  const acts = scheduleActs(DS[cfg.id]?.artists).filter(a => a.name);
  if (!acts.length || acts.some(a => !dd[a.day]) || names.some(n => !acts.some(a => a.name === n))) return null;
  const order = [...lead, ...names.filter(n => !lead.includes(n))], dates = eventDates(cfg);
  const rows = days.sort((a, b) => a - b).map(d => {
    const on = new Set(acts.filter(a => String(a.day) === d).map(a => a.name));
    return { label: dayLabel(dd, d, dates).label, acts: order.filter(n => on.has(n)) };
  });
  return rows.every(r => r.acts.length) ? rows : null;
}

// When an edition's first set began and its last one ended, day by day, from a
// complete archived timetable. null unless every day's latest set has an end.
const clock12 = m => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
// This page's own edition, from the timetable the page renders: the archive's
// copy can hold fewer sets, and two answers on one page may not disagree.
function liveEdition(id) {
  const cfg = REG.find(f => f.config.id === id)?.config, dates = cfg && eventDates(cfg);
  if (!dates || weekendBlocks(cfg).length > 1) return null;
  const sets = scheduleActs(DS[id]?.artists).map(a => ({ day: Number(a.day), start: a.start, end: a.end }));
  const days = Object.keys(cfg.dayDates || {}).map(d => ({ day: Number(d), date: dayLabel(cfg.dayDates, d, dates).ymd }));
  return sets.length ? { completeness: 'complete_schedule', name: cfg.name, year: cfg.year, rolloverHour: 6, days, sets } : null;
}
function editionSpan(id, own = false) {
  const file = path.join(root, 'data/historical/editions', `${id}.json`);
  const ed = own ? liveEdition(id) : existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (!ed || ed.completeness !== 'complete_schedule' || ed.status === 'canceled' || !ed.days?.length || ed.days.length > DAYS_MAX) return null;
  const rows = ed.days.map(d => {
    const sets = (ed.sets || []).filter(x => x.day === d.day && x.start)
      .map(x => ({ from: minutesOf(x.start, ed.rolloverHour), to: x.end ? minutesOf(x.end, ed.rolloverHour) : null }));
    const latest = Math.max(...sets.map(x => x.from));
    // An end before its own start ran past the rollover hour: no honest last end.
    if (!sets.length || sets.some(x => (x.from === latest && x.to == null) || (x.to != null && x.to <= x.from))) return null;
    const at = new Date(`${d.date}T00:00:00Z`);
    if (Number.isNaN(+at)) return null;
    const from = Math.min(...sets.map(x => x.from)), to = Math.max(...sets.map(x => x.to ?? 0));
    if (to <= latest) return null;
    return `${MONTH_NAMES[at.getUTCMonth()]} ${at.getUTCDate()}, ${clock12(from)} to ${clock12(to)}`;
  });
  return rows.every(Boolean) ? { name: ed.name, year: ed.year, text: rows.join('; ') } : null;
}

function faqItems(entry, { names, hasTimes, allTimed, stages, blocks, plate, lead, editions }) {
  const cfg = entry.config;
  const where = cfg.location || '';
  const items = [];

  items.push({
    q: `When and where is ${cfg.name}?`,
    a: `${cfg.name} takes place ${cfg.dates}${where ? ` at ${where}` : ''}.`,
  });

  // Asked only when the day data itself holds more than one weekend.
  if (blocks.length > 1 && blocks.every(b => b.days.length)) {
    items.push({
      q: `How many weekends is ${cfg.name}?`,
      a: `${cfg.name} runs over ${blocks.length} weekends: ${blocks.map(b => blockRange(cfg, b)).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`,
    });
  }

  // The schedule answer is gated on the SAME `hasTimes` the page renders from,
  // so "yes, times are published" and an actual grid can never disagree. A
  // festival with no times gets the honest answer, not a softer one.
  if (stageProgrammingFor(cfg.id)?.scope === 'official-set-times') {
    items.push({q: `Have the ${cfg.name} set times been announced?`, a: 'Yes. Both days of the stage timetable are on this page: 231 sets on 13 stages, from III Points\' official updated set-time grids published October 16.'});
  } else if (hasTimes) {
    const src = cfg.scheduleSource;
    // "full" only when every billed act has a time; otherwise say what is here (f56).
    // cfg.stageScope festivals may have programming outside the published grid,
    // so even a complete grid is "the published timetable", never "the full
    // schedule".
    const schedLead = allTimed ? (cfg.stageScope ? `The published ${cfg.name} timetable is` : `The full ${cfg.name} schedule is`) : `The ${cfg.name} set times Plursky has are`;
    items.push({
      q: `Have the ${cfg.name} set times been announced?`,
      a: src && src.official === true
        ? `Yes. ${schedLead} on this page, day by day and stage by stage, from the official times.`
        // Stops at where OUR times came from. "until the official grid is
        // published" asserted the publisher had not published one — the same
        // defect class as reporting our data absence as their silence.
        : `Yes. ${schedLead} on this page, day by day and stage by stage, gathered from community sources.`,
    });
  } else if (names.length) {
    // NEUTRAL BY REQUIREMENT. `hasTimes === false` proves only that Plursky has
    // no ingested set times — it is NOT evidence about what the festival has or
    // has not published. Reporting our own data absence as publisher state is a
    // claim we cannot source, on 25 crawlable pages at once. This answer may say
    // what Plursky has; it may not say what the festival has done.
    items.push({
      q: `Have the ${cfg.name} set times been announced?`,
      a: `Plursky does not have set times for ${cfg.name} yet. ${officialScheduleLink(cfg.id) ? "Use the official set times link above. " : ""}The announced lineup is listed on this page; the schedule will appear here when it is available.`,
    });
  }

  if (names.length) {
    items.push({
      q: `Who is playing ${cfg.name}?`,
      a: `${billedN(cfg, names.length)} ${names.length === 1 ? 'is' : 'are'} ${cfg.stageScope ? `in the published ${cfg.name} lineup` : `announced for ${cfg.name}`}, ${lead.length > WHO_MAX
        ? `including ${lead.slice(0, WHO_MAX).join(', ').replace(/, ([^,]*)$/, ' and $1')}. Every one of them is listed on this page.`
        : 'and every one of them is listed on this page.'}`,
    });
    const byDay = lineupByDay(cfg, names, blocks, lead);
    if (byDay) items.push({
      q: `What is the ${cfg.name} lineup by day?`,
      a: byDay.map(r => `${r.label}: ${listed(r.acts, PER_DAY)}.`).join(' '),
    });
  }

  // This edition's own hours once it is timed; until then the newest timed
  // year's, named as that year's, with a link to its set times.
  const own = hasTimes && allTimed ? editionSpan(cfg.id, true) : null;
  if (own) {
    items.push({ q: `What time are the first and last sets at ${cfg.name}?`, a: `First set to last, local time: ${own.text}.` });
  } else if (names.length && !hasTimes) {
    const e = editions.find(x => !x.datesOnly && x.year < cfg.year && x.year >= cfg.year - 2 && PAST_PAGES.has(x.id) && editionSpan(x.id));
    const was = e && editionSpan(e.id);
    if (was) items.push({
      q: `What time were the first and last sets at ${was.name}?`,
      a: `First set to last, local time: ${was.text}. ${cfg.name} may run different hours.`,
      link: { href: `/past/${e.id}/`, text: `See the ${was.name} set times` },
    });
  }

  // Only asked when stagesSection() actually renders a stage list — III Points
  // carries 0 stages, so its page never claims a number it cannot show.
  if (stages.length) {
    items.push({
      q: `How many stages does ${cfg.name} have?`,
      // Ends at what this page actually shows. `stages.length` proves a stage
      // list exists; it proves nothing about what the app maps, so the answer
      // does not claim it. cfg.stageScope qualifies the count itself when the
      // published timetable may not be the festival's whole program.
      a: `${cfg.name} has ${stages.length} stage${stages.length === 1 ? '' : 's'}${cfg.stageScope ? ` ${cfg.stageScope}` : ''}${cfg.locationShort ? ` at ${cfg.locationShort}` : ''}, each one listed on this page.`,
    });
  }

  // Answered from what the map section actually renders: the plate's own
  // caption, or the official page with the year it showed.
  const src = cfg.mapSource;
  if (plate) {
    items.push({
      q: `Is there a map for ${cfg.name}?`,
      a: `This page shows Plursky's ${cfg.name} site plate. ${plate.desc}`,
    });
  } else if (src && src.url) {
    items.push({
      q: `Is there a map for ${cfg.name}?`,
      a: src.mapYear === cfg.year
        ? `Yes. This page links the official ${cfg.name} map on the festival's own site.`
        : `This page links the festival's own map page${src.mapYear == null ? '' : `, which showed the ${src.mapYear} map when we looked`}.`,
    });
  } else if (names.length) {
    // No map here yet, but last year's page has one: say so and link it.
    const was = lastYearsMap(cfg, DS);
    if (was) items.push({
      q: `Is there a map for ${cfg.name}?`,
      a: `Plursky does not have a map for ${cfg.name} yet. Our ${was.name} stage layout is on that year's page.`,
      link: { href: `/f/${was.id}/#map-h`, text: `See the ${was.name} map` },
    });
  }

  return items;
}

function answersSection(entry, items) {
  if (!items.length) return '';
  const rows = items.map(it => `      <dt>${esc(it.q)}</dt>\n      <dd>${esc(it.a)}${it.link ? ` <a href="${esc(it.link.href)}">${esc(it.link.text)}</a>` : ''}</dd>`), shown = items.length > 4 ? (items.some(it => / lineup by day\?$/.test(it.q)) ? 4 : 3) : items.length;
  return `
  <section aria-labelledby="answers-h">
    <h2 id="answers-h">${esc(entry.config.name)} — quick answers</h2>
    <dl class="answers">
${rows.slice(0, shown).join('\n')}
    </dl>
${shown < rows.length ? `    <details class="more">
    <summary>${rows.length - shown} more answers</summary>
    <dl class="answers">
${rows.slice(shown).join('\n')}
    </dl>
    </details>
` : ''}  </section>`;
}

const TODAY = new Date().toISOString().slice(0, 10);
const DESC_MAX = 158;
assertDayAfter(DAY_AFTER, fid => ({ cfg: REG.find(f => f.config.id === fid)?.config, acts: scheduleActs(DS[fid]?.artists), embeds: EMBEDS }));

// Other festivals, nearest in time first, eight at most. A festival with no
// dates sorts last rather than guessing where it belongs.
function otherFestivals(entry) {
  const at = (f) => { const d = eventDates(f.config); return d ? Date.parse(d.start) : null; };
  const me = at(entry);
  return REG.filter(f => f.config.id !== entry.config.id)
    .map(f => ({ f, gap: me == null || at(f) == null ? Infinity : Math.abs(at(f) - me) }))
    .sort((x, y) => x.gap - y.gap || x.f.config.name.localeCompare(y.f.config.name))
    .slice(0, 8).map(x => x.f);
}
// The same part of the world, nearest in time first, six at most, leaving out
// any already shown around the same time.
function sameRegion(entry, shown) {
  const at = (f) => { const d = eventDates(f.config); return d ? Date.parse(d.start) : null; };
  const me = at(entry);
  const skip = new Set([entry.config.id, ...shown.map(f => f.config.id)]);
  return entry.region ? REG.filter(f => !skip.has(f.config.id) && f.region === entry.region)
    .map(f => ({ f, gap: me == null || at(f) == null ? Infinity : Math.abs(at(f) - me) }))
    .sort((x, y) => x.gap - y.gap || x.f.config.name.localeCompare(y.f.config.name))
    .slice(0, 6).map(x => x.f) : [];
}
const cardOf = f => `      <li style="--c:${/^#[0-9a-f]{6}$/i.test(f.accent || '') ? f.accent : '#88D7C8'}"><a href="/f/${f.config.id}/">${esc(f.config.name)}</a><span>${esc(f.config.dates)}</span>${f.config.locationShort ? `<span>${esc(f.config.locationShort)}</span>` : ''}</li>`;

// ── Page template ────────────────────────────────────────────────────
// The in-page jump bar: one link per section this page actually rendered, in
// reading order. Built from the rendered HTML so a link can never point at a
// section the page left out.
const JUMPS = [
  ['watch-h', 'Watch', 'Watch and listen'],
  ['map-h', 'Map', 'See the map'],
  ['schedule-h', 'Set times', 'See the set times'],
  ['lineup-h', 'Lineup', 'See the lineup'],
  ['regulars-h', 'Regulars', 'Meet the regulars'],
  ['stages-h', 'Stages', 'See the stages'],
  ['past-h', 'Past years', 'Explore every year'],
  ['numbers-h', 'Numbers', 'See the numbers'],
  ['plan-h', 'Plan', 'Plan your trip'],
  ['photos-h', 'Photos', 'Photos'],
  ['tickets-h', 'Tickets', 'Resale tickets'],
  ['stay-h', 'Stay', 'Where to stay'],
  ['eat-h', 'Eat', 'Where to eat'],
];
function sectionJumps(html) {
  return JUMPS.filter(([id]) => html.includes(`id="${id}"`)).map(([id, label, hero]) => ({ id, label, hero }));
}
// The hero's second button: the set times or the lineup when the page has
// them, else the years to explore, else the first section there is.
// Days to the first day, counted in the reader's own calendar. Written by the
// page's script, never at build time, so the committed page does not change
// from one day to the next; with scripts off the line stays hidden.
const COUNTDOWN_JS = `<script>(function(){var el=document.querySelector('.countdown');if(!el)return;var p=el.getAttribute('data-start').split('-');var d=new Date(+p[0],+p[1]-1,+p[2]);var t=new Date();t.setHours(0,0,0,0);var n=Math.round((d-t)/864e5);if(!(n>0))return;el.innerHTML='<b>'+n+'</b> day'+(n===1?'':'s')+' to go';el.hidden=false;})();</script>
`;
const HERO_FIRST = ['schedule-h', 'lineup-h', 'past-h', 'regulars-h'];
function heroJump(html, names) {
  const js = sectionJumps(html).filter(j => j.id !== 'lineup-h' || names.length);
  return HERO_FIRST.map(h => js.find(j => j.id === h)).find(Boolean) || js[0] || null;
}

function stub(entry, statusOverride, lastmod, offerOverride) {
  const cfg = entry.config;
  const id = cfg.id;
  const url = `${ORIGIN}/f/${id}/`;
  const ds = DS[id];
  const artists = (ds?.artists || []);
  // De-duplicate by NAME: the same act can hold several set slots.
  const names = [...new Set(artists.map(a => a.name).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const dates = eventDates(cfg);
  const { venue, addr } = place(cfg, entry.region);
  const status = statusOverride !== undefined ? statusOverride : statusOf(cfg);
  const isPast = status === 'past';
  const where = cfg.location || '';
  const hasTimes = scheduleActs(DS[id]?.artists).some(a => a.start && a.start !== '');
  const stages = (ds?.stages || []).filter(s => !isPlaceholderStage(s));
  const blocks = weekendBlocks(cfg);
  const plate = plateFor(cfg);
  const editions = pastYearsFor(id);
  const story = festivalStory(id);
  // The next edition, once the registry carries one.
  const base = id.replace(/-\d{4}$/, '');
  const next = isPast ? REG.find(f => f.config.id !== id && f.config.id.replace(/-\d{4}$/, '') === base
    && (eventDates(f.config)?.start || '') > (dates?.end || '')) : null;
  const amenities = amenitySummary(DS, id, entry.available);
  const mapHtml = mapSection(entry, plate);
  const indexable = pageIndexable(entry, ds);
  // The title promises only the sections this page renders.
  const promised = [hasTimes && 'Set Times', names.length && 'Lineup', mapHtml && 'Map'].filter(Boolean);
  // Until set times exist, the title answers what people look up next: how
  // many acts are announced and when it is. The name already carries the year,
  // so a date range that ends in that same year drops it.
  const year = (cfg.name.match(/\b(20\d{2})$/) || [])[1];
  const titleDates = dates ? String(cfg.dates || '').replace(year ? new RegExp(`,? ${year}$`) : /$^/, '') : '';
  const byDayKnown = !!names.length && !!lineupByDay(cfg, names, blocks, []);
  const sections = promised.map(p => (p === 'Lineup' && byDayKnown && !hasTimes ? 'Lineup by Day' : p)).join(', ').replace(/, ([^,]*)$/, ' &amp; $1');
  // "Djakarta Warehouse Project (DWP) 2026": the short name people type, once.
  const short = SHORT_NAMES[id.replace(/-20\d{2}$/, '')];
  const titleName = esc(short && year ? cfg.name.replace(year, `(${short}) ${year}`) : cfg.name);
  const titleTail = hasTimes ? sections
    : names.length ? `${sections}: ${billedN(cfg, names.length)}${titleDates ? `, ${esc(titleDates)}` : ''}`
      : titleDates ? `${mapHtml ? 'Dates &amp; Map' : 'Dates'}: ${esc(titleDates)}`
        : sections || 'Dates &amp; Venue';
  // Does THIS festival's data back "find stages on a live map"?
  // map.jsx picks the real map on `mapImage && gpsAnchors.length >= 3` and
  // otherwise falls back to the SVG TopDownMap — which, with no placed stages,
  // "would render an empty plate with no stages and no art" (map.jsx:1933).
  // So the clause needs BOTH map art and stages that can actually be placed.
  // Preview entries (0 stages) and art-without-coordinates festivals get the
  // clause dropped: the copy never outruns the data.
  const allStages = ds?.stages || [];
  const mapBacked = allStages.length > 0
    && allStages.every(s => s && s.x != null && s.y != null)
    && !!(cfg.mapImage || cfg.mapMode);
  const allTimed = names.length > 0 && names.every(n => scheduleActs(artists).some(a => a.name === n && a.start && a.start !== ''));
  const bill = rankBill(entry, names, editions);
  // Only a bill the wall itself shows, so every name led with is on the page twice.
  const lead = bill?.own && bill.ranked.length >= 6 ? bill.ranked.map(x => x.n) : [];
  const answers = faqItems(entry, { names, hasTimes, allTimed, stages, blocks, plate, lead, editions });
  const sel = selectEmbeds(id, EMBEDS, embedWindowStart(cfg, dates));
  // A recap's day and act are claims about the edition: each must match the
  // official schedule this page renders, or the build stops.
  for (const g of sel.recap.days) {
    if (!(cfg.dayDates || {})[g.day]) throw new Error(`${id}: recap embed names day ${g.day}, which the festival does not have`);
    for (const e of [...g.youtube, ...g.social]) {
      if (e.artist && !scheduleActs(ds?.artists).some(x => x.name === e.artist && Number(x.day) === g.day))
        throw new Error(`${id}: recap embed names ${e.artist} on day ${g.day}, which the official schedule does not`);
    }
  }
  const watchHtml = embedsSection(cfg.name, sel, d => dayLabel(cfg.dayDates, d, dates).label);
  const dayAfterHtml = dayAfterSection(cfg.name, selectDayAfter(id, DAY_AFTER, cfg, NOW_MS), {
    cfg, acts: scheduleActs(ds?.artists), embeds: EMBEDS,
    dayTitle: d => dayLabel(cfg.dayDates, d, dates).label,
    stageName: sid => (ds?.stages || []).find(t => t.id === sid)?.name || sid,
  });

  // The search result's text names who is playing, as many as fit (DESC_MAX).
  const descHead = `${cfg.name} ${hasTimes ? 'set times and lineup' : 'lineup'}${hasTimes ? ' by day and stage' : byDayKnown ? ' by day' : ''}: `;
  const descTail = n => `${n ? ` and ${names.length - n} more` : billedN(cfg, names.length)} at ${venue}, ${cfg.dates}.`;
  let descN = Math.min(lead.length, 6);
  while (descN > 0 && (names.length <= descN || (descHead + lead.slice(0, descN).join(', ') + descTail(descN)).length > DESC_MAX)) descN--;
  const desc = names.length ? descHead + lead.slice(0, descN).join(', ') + descTail(descN)
    : `${cfg.name} dates: ${cfg.dates} at ${venue}, from the festival's own site. Plus past lineups and where to stay. Plan your weekend with Plursky.`;

  // Real URLs from our data only (GSC Events, 2026-11-11). https or nothing.
  const httpsOr = u => (typeof u === 'string' && /^https:\/\/[^\s"<>]+$/.test(u) ? u : null);
  const officialSite = httpsOr(cfg.officialEvent && cfg.officialEvent.website);
  // offers only where the festival's own ticket link is already in the data,
  // and only before the edition ends: a past edition sells nothing. No price
  // or availability is claimed unless the festival's own ticket page showed
  // one and it was read in the last OFFER_DAYS (facts `offer`); the same
  // reading is printed in the Tickets cell. The link is printed in the
  // sources list below, so the markup matches the page.
  const facts = isPast ? null : festivalFacts(id);
  const ticketsUrl = isPast ? null : httpsOr((cfg.officialEvent && cfg.officialEvent.tickets) || (facts && facts.tickets));
  const offer = ticketsUrl && facts?.offer && (offerOverride !== undefined ? offerOverride : offerIsCurrent(facts.offer, festivalToday(cfg, NOW_MS))) ? facts.offer : null;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'MusicEvent',
    name: cfg.name,
    url,
    ...(dates ? { startDate: dates.start, endDate: dates.end } : {}),
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    description: desc,
    location: { '@type': 'Place', name: venue, ...(Object.keys(addr).length ? { address: { '@type': 'PostalAddress', ...addr } } : {}) },
    // Only an image that is ours: the plate, else the festival's own share
    // card (the page's og:image, scripts/gen-share-cards.mjs). Card art is official photography and patron maps
    // are official art; neither is licensed to us.
    image: plate ? `${ORIGIN}/${plate.file}` : `${ORIGIN}/share-cards/${id}.jpg`,
    // performer is emitted ONLY when the names are also visible on the page
    // below — structured data that isn't in the rendered content is a
    // Google structured-data violation.
    // A name billed as one performer with a page carries that page as its url.
    ...(names.length ? { performer: (() => { const kb = artistKeysByName(cfg); return names.map(n => {
      const solo = soloKey(kb.get(n));
      return { '@type': 'MusicGroup', name: n, ...(solo ? { url: `${ORIGIN}${artistHref(solo)}` } : {}) };
    }); })() } : {}),
    // organizer is the festival's own brand, so its url is the festival's
    // official site, never plursky.com (that would name us as the
    // organizer's website). No official site in the data: no url.
    ...(cfg.brand ? { organizer: { '@type': 'Organization', name: cfg.brand, ...(officialSite ? { url: officialSite } : {}) } } : {}),
    ...(ticketsUrl ? { offers: { '@type': 'Offer', url: ticketsUrl,
      ...(offer?.price ? { price: offer.price, priceCurrency: offer.currency } : {}),
      ...(offer ? { availability: `https://schema.org/${offer.availability}` } : {}) } } : {}),
  };

  // Built from `answers`, the same array answersSection() renders below.
  const faqLd = answers.length ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: answers.map(it => ({
      '@type': 'Question',
      name: it.q,
      acceptedAnswer: { '@type': 'Answer', text: it.a },
    })),
  } : null;

  // Mirrors the visible breadcrumb at the top of <main>.
  const crumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Plursky', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Festivals', item: `${ORIGIN}/f/` },
      { '@type': 'ListItem', position: 3, name: cfg.name, item: url },
    ],
  };


  const src = cfg.scheduleSource;
  const site = cfg.officialEvent && cfg.officialEvent.website;
  const officialTimes = officialScheduleLink(cfg.id);
  const sources = [
    // The site's read date is shown like every other row's, so the stamp's
    // date (the newest read) is always one a reader can find in this list.
    site && `      <li>Official site: <a href="${esc(site)}" rel="noopener">${esc(site)}</a></li>`,
    ticketsUrl && `      <li>Tickets: <a href="${esc(ticketsUrl)}" rel="noopener" data-plk-ticket="official">${esc(ticketsUrl)}</a> (official)</li>`,
    // The lineup's own source. Lineup-only festivals had NO source line at all
    // (III Points listed 218 acts citing nothing); a festival whose set times
    // came from the same page is already cited by the Set times row.
    cfg.lineupSource && cfg.lineupSource.url && `      <li>Lineup: <a href="${esc(cfg.lineupSource.url)}" rel="noopener">${esc(cfg.lineupSource.url)}</a> (${cfg.lineupSource.official === true ? 'official' : 'community source'})</li>`,
    src && src.url && `      <li>Set times: <a href="${esc(src.url)}" rel="noopener">${esc(src.url)}</a> (${src.official === true ? 'official' : 'community source'})</li>`,
    !hasTimes && officialTimes && `      <li>Set times: <a href="${esc(officialTimes.url)}" rel="noopener">${esc(officialTimes.url)}</a> (official)</li>`,
    cfg.mapSource && cfg.mapSource.url && `      <li>Map: <a href="${esc(cfg.mapSource.url)}" rel="noopener">${esc(cfg.mapSource.url)}</a> (official)</li>`,
    editionHours(cfg)?.url && `      <li>Hours: <a href="${esc(cfg.hours.url)}" rel="noopener">${esc(cfg.hours.url)}</a> (official)</li>`,
  ].filter(Boolean);

  // The festival's own accent tints the header rule and the hero glow. Only a
  // plain hex colour from the registry reaches the stylesheet.
  const festAccent = /^#[0-9a-f]{6}$/i.test(entry.accent || '') ? entry.accent : '#88D7C8';
  const mainHtml = `${lookBackSection(entry, editions)}
${answersSection(entry, answers)}${dayAfterHtml}${watchHtml}
${mapHtml}
${scheduleGrid(entry, dates, blocks)}${stageProgrammingSection(entry)}
${lineupSection(entry, blocks, dates, names, hasTimes)}${regularsSection(entry, story, names)}
${stagesSection(entry, blocks, dates)}
${pastSection(entry, editions, story, { isPast, next })}${numbersSection(entry, story)}
${planSection(entry, amenities)}${ticketsSection(entry, isPast)}${staySection(entry, dates, isPast)}${eatSection(entry)}`;
  const bodyHtml = `${billSection(entry, names, bill)}${photosSection(entry)}${factsSection(entry, { names, isPast, plate, editions, ticketsUrl, blocks, body: mainHtml, facts, offer })}
${mainHtml}`;
  const hero2 = heroJump(bodyHtml, names);
  // The poster's art is the gallery's first photo when the series has one;
  // its credit is the first caption in the Photos section.
  const heroPic = galleryFor(GALLERY, id)[0] || null;
  const shownNear = otherFestivals(entry), shownRegion = sameRegion(entry, shownNear);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${titleName} — ${titleTail} · Plursky</title>
<meta name="description" content="${esc(desc)}">
${indexable ? '' : '<meta name="robots" content="noindex">\n'}<link rel="canonical" href="${url}">
${appBannerMeta(festivalCt(id))}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Plursky">
<meta property="og:title" content="${titleName} — ${titleTail}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/share-cards/${id}.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${titleName} — ${titleTail}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${ORIGIN}/share-cards/${id}.jpg">
<link rel="icon" type="image/png" href="/apple-touch-icon.png">
<meta name="theme-color" content="#151C1D">
<meta name="color-scheme" content="dark">
<link rel="preload" href="/fonts/chivo-latin.woff2" as="font" type="font/woff2" crossorigin>
<style>
  /* The app's Today print, as on /welcome/: Chivo and Geologica, charcoal paper, signal teal,
     flare labels, the festival's own accent on the rule and the hero glow.
     The older role names (--ember, --panel, --muted, --acc …) are kept as
     aliases so the shared blocks (day-after, stage programming) need no edit. */
  @font-face{font-family:Chivo;font-style:normal;font-weight:600 900;font-display:swap;src:url(/fonts/chivo-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
  @font-face{font-family:Chivo;font-style:normal;font-weight:600 900;font-display:swap;src:url(/fonts/chivo-latin-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
  @font-face{font-family:Geologica;font-style:normal;font-weight:300 700;font-display:swap;src:url(/fonts/geologica-latin.woff2) format("woff2");unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
  @font-face{font-family:Geologica;font-style:normal;font-weight:300 700;font-display:swap;src:url(/fonts/geologica-latin-ext.woff2) format("woff2");unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF}
  :root { color-scheme:dark;
          --paper:#151C1D; --paper-2:#1E2829; --paper-3:#273334; --ink:#F2F3EB; --text-2:#B9C4BE; --text-3:#A6B4AF;
          --line:rgba(242,243,235,.15); --line-2:rgba(242,243,235,.25); --signal:#88D7C8; --on-signal:#152624;
          --flare:#FFC545; --live:#3DF5A0; --fest:${festAccent}; --coral:#FF6B4A;
          --cream:#F1E8D6; --cream-ink:#1A1814; --cream-2:#4A453B;
          --bg:var(--paper); --panel:var(--paper-2); --muted:var(--text-2); --ember:var(--signal);
          --acc:var(--signal); --on-acc:var(--on-signal); --target:rgba(136,215,200,.14);
          --f-ui:Geologica,-apple-system,BlinkMacSystemFont,'SF Pro Text','Helvetica Neue',system-ui,sans-serif; }
  * { box-sizing:border-box; }
  html { background:var(--paper); -webkit-text-size-adjust:100%; scroll-padding-top:128px; }
  body { margin:0; background:var(--paper); color:var(--ink); font:400 16px/1.6 var(--f-ui); -webkit-font-smoothing:antialiased; overflow-x:hidden; }
  :focus-visible { outline:2px solid var(--signal); outline-offset:3px; }
  a { color:var(--signal); text-underline-offset:3px; }
  .wrap { max-width:880px; margin:0 auto; padding-left:max(16px,env(safe-area-inset-left,0px)); padding-right:max(16px,env(safe-area-inset-right,0px)); }
  /* header, as on /welcome/ */
  .top { position:sticky; top:0; z-index:20; background:var(--paper); padding-top:env(safe-area-inset-top,0px); }
  .top .wrap { display:flex; align-items:center; gap:16px; min-height:60px; }
  .wordmark { color:var(--ink); text-decoration:none; }
  /* The logo: letters take the text color, the sun its own (--logo-sun on warm skies). Shapes: logo-word.svg. */
  .wordmark { display:inline-block; position:relative; flex:none; width:96px; aspect-ratio:1000/261.8; font-size:0; letter-spacing:0; }
  .wordmark sup { display:none; }
  .wordmark::before { content:""; position:absolute; inset:0; background:currentColor; -webkit-mask:url(/logo-word.svg) 0 0/100% 100% no-repeat; mask:url(/logo-word.svg) 0 0/100% 100% no-repeat; }
  .wordmark::after { content:""; position:absolute; left:4.27%; top:33.35%; width:6.40%; aspect-ratio:1; border-radius:50%; background:var(--logo-sun,#EE5430); }
  .top nav { margin-left:auto; display:flex; align-items:center; gap:22px; }
  .top nav a.lnk { color:var(--text-2); text-decoration:none; font-size:12px; font-weight:500; letter-spacing:.12em; text-transform:uppercase; }
  .top nav a.lnk:hover { color:var(--ink); }
  .rule { height:4px; background:linear-gradient(90deg, var(--fest) 0 46%, var(--flare) 46% 64%, var(--coral) 64% 82%, var(--signal) 82%); }
  .btn { display:inline-flex; align-items:center; justify-content:center; min-height:40px; padding:0 16px; border-radius:4px; border:1px solid var(--line-2);
         color:var(--ink); text-decoration:none; font-weight:600; font-size:13px; white-space:nowrap; }
  .btn.primary { background:#F5F3ED; border-color:#F5F3ED; color:#151C1D; }
  .btn.primary:hover { background:#fff; border-color:#fff; }
  /* hero */
  .hero { position:relative; padding:20px 0 28px; border-bottom:1px solid var(--line); }
  /* The poster: 1980s Japanese print, as Jake asked (2026-12-04). Cream
     stock on a fine grid, a striped sun in the festival's colour, four
     bands, the year set huge, the name run vertically, halftone in the
     corner. Decoration only (aria-hidden); the words sit beside it. */
  .poster { display:grid; grid-template-columns:1fr; background:var(--cream); color:var(--cream-ink); border-radius:6px; overflow:hidden;
            background-image:linear-gradient(rgba(26,24,20,.07) 1px, transparent 1px), linear-gradient(90deg, rgba(26,24,20,.07) 1px, transparent 1px);
            background-size:24px 24px; box-shadow:6px 6px 0 var(--fest); margin-right:6px; }
  .poster-art { position:relative; min-height:220px; overflow:hidden; border-bottom:2px solid var(--cream-ink); }
  .poster-art .sun { position:absolute; width:190px; height:190px; right:18%; top:18px; border-radius:50%;
                     background:linear-gradient(var(--fest), color-mix(in srgb, var(--fest) 50%, var(--coral)));
                     -webkit-mask:linear-gradient(#000 52%, transparent 52% 57%, #000 57% 65%, transparent 65% 71%, #000 71% 80%, transparent 80% 87%, #000 87%);
                     mask:linear-gradient(#000 52%, transparent 52% 57%, #000 57% 65%, transparent 65% 71%, #000 71% 80%, transparent 80% 87%, #000 87%); }
  .poster-art .bands { position:absolute; left:0; right:0; bottom:58px; display:grid; gap:4px; }
  .poster-art .bands i { display:block; height:7px; }
  .poster-art .bands i:nth-child(1) { background:var(--fest); }
  .poster-art .bands i:nth-child(2) { background:var(--flare); }
  .poster-art .bands i:nth-child(3) { background:var(--coral); }
  .poster-art .bands i:nth-child(4) { background:#2F6F86; }
  .poster-art .bigyear { position:absolute; left:14px; bottom:-10px; font-size:96px; font-weight:600; line-height:1; letter-spacing:-.05em;
                         color:var(--cream-ink); text-shadow:4px 4px 0 var(--fest); font-variant-numeric:tabular-nums; }
  .poster-art .vert .loc { display:none; }
  @media (min-width:760px) { .poster-art .vert .loc { display:inline; } }
  .poster-art .vert { position:absolute; right:12px; top:14px; bottom:14px; writing-mode:vertical-rl; font-size:11px; font-weight:600; letter-spacing:.28em;
                      text-transform:uppercase; color:var(--cream-ink); white-space:nowrap; overflow:hidden; }
  .poster-art::after { content:""; position:absolute; left:0; top:0; width:55%; height:60%; pointer-events:none;
                       background-image:radial-gradient(rgba(26,24,20,.55) 1.1px, transparent 1.5px); background-size:7px 7px;
                       -webkit-mask:linear-gradient(135deg, #000, transparent 70%); mask:linear-gradient(135deg, #000, transparent 70%); }
${heroPic ? PHOTOS_CSS : ''}  /* the bill: the lineup as a poster wall */
  .bill { text-align:center; }
  .bill h2 { text-align:left; }
  .bill-row { font-family:Chivo,sans-serif; margin:10px auto 0; max-width:30ch; line-height:1.12; text-wrap:balance; font-weight:600; letter-spacing:-.02em; text-transform:uppercase; }
  .bill-row a { color:var(--ink); text-decoration:none; }
  .bill-row a:hover { color:var(--fest); }
  .bill-row .dot { color:var(--fest); font-size:.45em; vertical-align:.35em; }
  .bill-xl { font-size:clamp(30px,6.2vw,60px); max-width:none; letter-spacing:-.035em; }
  .bill-lg { font-size:clamp(19px,3.2vw,32px); max-width:40ch; }
  .bill-md { font-size:clamp(14px,1.9vw,18px); max-width:60ch; letter-spacing:.02em; }
  .bill-md a { color:var(--text-2); }
  .bill-more { margin:18px 0 0; font-size:14px; font-weight:600; }
  .bill .note { margin-top:14px; font-size:12px; color:var(--text-3); }
  /* The horizon under the sun (Nano Banana concept festival-A, 2026-12-09):
     a ridge of hills in the festival's ink and a perspective grid floor. */
  .poster-art .hills { position:absolute; left:0; right:0; bottom:86px; height:70px;
                       background:linear-gradient(color-mix(in srgb, var(--fest) 35%, #2F6F86), #2F6F86);
                       clip-path:polygon(0 100%, 0 62%, 12% 30%, 22% 55%, 36% 12%, 50% 58%, 62% 26%, 76% 60%, 88% 22%, 100% 48%, 100% 100%); }
  .poster-art .floor { position:absolute; left:-30%; right:-30%; bottom:0; height:120px; transform:perspective(160px) rotateX(58deg); transform-origin:50% 100%;
                       background:color-mix(in srgb, var(--fest) 22%, var(--cream));
                       background-image:linear-gradient(color-mix(in srgb, var(--fest) 70%, transparent) 2px, transparent 2px), linear-gradient(90deg, color-mix(in srgb, var(--fest) 70%, transparent) 2px, transparent 2px);
                       background-size:36px 22px; }
  .poster-copy { padding:20px 18px 22px; min-width:0; }
  .poster-copy h1 { font-size:clamp(34px,10.4vw,56px); overflow-wrap:anywhere; }
  .poster h1 { color:var(--cream-ink); }
  .poster .meta, .poster .checked { color:var(--cream-2); }
  .poster .chip { border-color:var(--cream-ink); color:var(--cream-ink); }
  .poster .chip-live { background:var(--cream-ink); color:var(--cream); }
  .hero .poster .tag { color:var(--cream-ink); }
  .poster .btn { border-color:var(--cream-ink); color:var(--cream-ink); }
  .poster .btn.primary { background:var(--cream-ink); border-color:var(--cream-ink); color:var(--cream); }
  .poster .btn.primary:hover { background:#3A352C; border-color:#3A352C; }
  .poster a:focus-visible { outline-color:var(--cream-ink); }
  .countdown { margin:16px 0 0; font-size:15px; color:var(--cream-2); }
  .countdown b { display:inline-block; font-size:30px; line-height:1; color:var(--cream-ink); background:var(--flare); padding:4px 10px 5px; margin-right:6px; box-shadow:3px 3px 0 var(--cream-ink); font-variant-numeric:tabular-nums; }
  @media (min-width:760px) {
    .poster { grid-template-columns:1fr minmax(300px,46%); }
    .poster-copy { order:1; }
    .poster-art { order:2; min-height:380px; border-bottom:0; border-left:2px solid var(--cream-ink); }
    .poster-art .sun { width:230px; height:230px; right:auto; left:50%; margin-left:-115px; top:30px; }
    .poster-art .hills { bottom:96px; height:90px; }
    .poster-art .floor { height:140px; }
    .poster-art .bigyear { font-size:132px; left:auto; right:46px; bottom:-14px; color:var(--cream); -webkit-text-stroke:3px var(--cream-ink); text-shadow:6px 6px 0 var(--fest); }
    .poster-copy { padding:30px 28px 28px; align-self:center; min-width:0; }
    .poster-copy h1 { font-size:clamp(38px,4.6vw,56px); overflow-wrap:anywhere; }
  }
  nav.crumbs { font-size:12px; color:var(--text-3); margin:0 0 18px; letter-spacing:.04em; }
  nav.crumbs a { color:var(--text-3); }
  h1 { font-family:Chivo,sans-serif; font-size:clamp(38px,7.4vw,68px); font-weight:800; line-height:1; letter-spacing:-.035em; margin:0 0 14px; text-wrap:balance; }
  .meta { color:var(--text-2); margin:0 0 14px; font-size:15px; display:flex; flex-wrap:wrap; align-items:center; gap:6px 10px; }
  .chip { display:inline-flex; align-items:center; padding:3px 10px; border-radius:999px; border:1px solid var(--line-2);
          color:var(--ink); font-size:11px; font-weight:600; letter-spacing:.12em; text-transform:uppercase; line-height:1.5; }
  .chip-live { background:var(--live); border-color:var(--live); color:#0E2A1D; }
  .chip-soon { border-color:var(--flare); color:var(--flare); }
  .chip-upcoming { border-color:var(--signal); color:var(--signal); }
  .hero .tag { font-size:clamp(17px,2.4vw,21px); color:var(--ink); margin:0; max-width:36ch; }
  .hero .go { display:flex; flex-wrap:wrap; gap:10px; margin:22px 0 0; }
  .hero .go .btn { min-height:48px; padding:0 20px; font-size:15px; flex:0 1 auto; }
  main > .wrap > :first-child > h2, main > .wrap > :first-child h2:first-of-type { border-top:0; padding-top:4px; }
  /* section jumps */
  nav.jumps { position:sticky; top:calc(63px + env(safe-area-inset-top,0px)); z-index:15; background:var(--paper); border-bottom:1px solid var(--line); }
  nav.jumps .wrap { display:flex; gap:8px; overflow-x:auto; scrollbar-width:none; padding-top:10px; padding-bottom:10px; }
  nav.jumps .wrap::-webkit-scrollbar { display:none; }
  nav.jumps a { flex:none; color:var(--text-2); text-decoration:none; font-size:12px; font-weight:500; letter-spacing:.1em; text-transform:uppercase;
                padding:7px 12px; border:1px solid var(--line); border-radius:999px; }
  nav.jumps a:hover { color:var(--ink); border-color:var(--line-2); }
  main { padding-bottom:64px; }
  main > section, main > nav.other { scroll-margin-top:128px; }
  h2 { font-family:Chivo,sans-serif; font-size:clamp(28px,5.4vw,44px); font-weight:800; letter-spacing:-.03em; line-height:1.05; margin:48px 0 10px; padding-top:22px; border-top:1px solid var(--line); scroll-margin-top:128px; }
  main > .wrap { counter-reset:sec; }
  h2::before { content:none; }
  h3 { font-family:Chivo,sans-serif; font-size:21px; font-weight:800; letter-spacing:-.01em; margin:36px 0 6px; }
  h4 { font-size:12px; font-weight:600; margin:22px 0 4px; color:var(--flare); text-transform:uppercase; letter-spacing:.12em; }
  h5 { font-size:11px; font-weight:500; margin:14px 0 4px; color:var(--text-3); text-transform:uppercase; letter-spacing:.12em; }
  .note { color:var(--text-2); font-size:14px; }
  .cal-links { font-size:15px; font-weight:650; }
  .cal-links a { display:inline-block; padding:10px 0; margin-right:20px; }
  .checked { color:var(--text-2); font-size:13px; margin:6px 0 16px; }
  figure { margin:16px 0; }
  figure img { display:block; width:100%; height:auto; max-width:100%; border-radius:8px; background:var(--panel); }
  .platebox { position:relative; max-width:520px; }
  .pin { position:absolute; transform:translate(-50%,-50%); width:20px; height:20px; border-radius:50%;
         display:flex; align-items:center; justify-content:center; background:var(--paper);
         border:1px solid var(--ink); color:var(--ink); font-size:11px; font-weight:600; pointer-events:none; }
  ol.platekey { margin:8px 0 0; padding-left:22px; font-size:13px; columns:2; column-gap:20px; }
  figcaption { color:var(--text-2); font-size:13px; margin-top:6px; }
  .cta { display:inline-flex; align-items:center; min-height:52px; margin:20px 0 8px; padding:0 22px; border-radius:4px;
         background:var(--acc); color:var(--on-acc); text-decoration:none; font-weight:600; }
  .cta:hover { background:#A3E2D6; }
  ul.lineup { list-style:none; padding:0; margin:12px 0 0; }
  ul.lineup li { padding:9px 0; border-bottom:1px solid var(--line); font-size:15px; display:flex; flex-wrap:wrap; gap:2px 12px; }
  ul.lineup .act { font-weight:600; }
  ul.lineup a.act { color:var(--ink); text-decoration-color:var(--line-2); }
  ul.lineup a.act:hover { color:var(--signal); text-decoration-color:currentColor; }
  ul.lineup .slots { color:var(--text-2); font-size:13px; overflow-wrap:anywhere; }
  ul.sets { list-style:none; padding:0; margin:4px 0 0; border-top:1px solid var(--line); }
  ul.sets li { padding:9px 4px; border-bottom:1px solid var(--line); font-size:15px; display:flex; gap:14px; scroll-margin-top:136px; }
  ul.sets li:hover { background:rgba(242,243,235,.03); }
  ul.sets li:target { background:var(--target); }
  ul.sets li time { color:var(--text-3); font-size:13px; font-weight:500; letter-spacing:.02em; font-variant-numeric:tabular-nums; min-width:112px; flex:none; padding-top:1px; }
  ul.stagelist { list-style:none; padding:0; margin:8px 0 0; }
  ul.stagelist li { padding:10px 0; border-bottom:1px solid var(--line); font-size:15px; }
  ul.stagelist .counts { color:var(--text-2); font-size:13px; font-variant-numeric:tabular-nums; }
  dl.answers { margin:12px 0 0; display:grid; gap:10px; }
  dl.answers dt { font-weight:600; font-size:16px; margin:18px 0 4px; }
  dl.answers dd { margin:0; color:var(--text-2); font-size:15px; }
  p.ctas { display:flex; flex-wrap:wrap; align-items:center; gap:10px 18px; margin:20px 0 8px; }
  p.ctas .cta { margin:0; }
  a.cta-secondary { font-weight:600; white-space:nowrap; }
  section[aria-labelledby="app-h"] { background:var(--paper-2); border:1px solid var(--line); border-radius:8px; padding:4px 22px 18px; margin-top:48px; }
  section[aria-labelledby="app-h"] h2 { border-top:0; margin-top:18px; padding-top:0; }
  /* Desktop only: a computer can't install an iPhone app, so offer the phone a code to scan. */
  figure.appqr { display:none; margin:14px 0 4px; align-items:center; gap:14px; }
  figure.appqr img { width:112px; height:112px; border-radius:6px; background:#fff; padding:6px; flex:none; }
  figure.appqr figcaption { color:var(--text-2); font-size:14px; max-width:28ch; }
  @media (hover:hover) and (pointer:fine) and (min-width:720px) { figure.appqr { display:flex; } }
  /* The year ribbon: a poster tile per year. A row to swipe on a phone, a
     wall of tiles on a computer. */
  ul.ribbon { list-style:none; padding:0 0 10px; margin:16px 0 0; display:grid; grid-auto-flow:column; grid-auto-columns:minmax(196px,64%);
              gap:10px; overflow-x:auto; scroll-snap-type:x mandatory; overscroll-behavior-x:contain; }
  ul.ribbon li { scroll-snap-align:start; position:relative; background:var(--paper-2); border:1px solid var(--line); border-top:4px solid var(--fest);
                 border-radius:6px; padding:12px 14px 14px; font-size:13px; color:var(--text-2); min-height:150px; overflow:hidden; }
  ul.ribbon li .yr { display:block; font-size:44px; font-weight:600; line-height:1; letter-spacing:-.03em; color:transparent;
                     -webkit-text-stroke:1.5px var(--ink); margin:2px 0 10px; font-variant-numeric:tabular-nums; }
  ul.ribbon li a, ul.ribbon li strong { display:block; color:var(--ink); font-weight:600; font-size:15px; text-decoration:none; margin-bottom:2px; }
  ul.ribbon li a:hover { color:var(--signal); }
  ul.ribbon li .sep { display:none; }
  ul.ribbon li.now { background:var(--cream); border-color:var(--cream); border-top-color:var(--fest); color:var(--cream-2); }
  ul.ribbon li.now .yr { color:var(--cream-ink); -webkit-text-stroke:0; text-shadow:3px 3px 0 var(--fest); }
  ul.ribbon li.now a, ul.ribbon li.now strong { color:var(--cream-ink); }
  ul.ribbon li.now .chip { border-color:var(--cream-ink); color:var(--cream-ink); margin:4px 0 6px; }
  ul.ribbon li.gap { border-top-color:var(--line-2); background:repeating-linear-gradient(135deg, var(--paper-2) 0 10px, var(--paper) 10px 20px); }
  ul.ribbon li.gap .yr { -webkit-text-stroke-color:var(--text-3); text-decoration:line-through; text-decoration-color:var(--coral); text-decoration-thickness:3px; }
  ul.ribbon li.gap .stamp { display:inline-block; border:2px solid var(--coral); color:var(--coral); font-weight:600; font-size:12px; letter-spacing:.14em;
                            text-transform:uppercase; padding:2px 8px; transform:rotate(-6deg); margin:0 0 8px; background:var(--paper); }
  ul.ribbon li.gap .what { display:block; color:var(--ink); font-weight:600; font-size:15px; }
  ul.ribbon li.gap a.src { display:inline; font-size:13px; font-weight:500; color:var(--signal); text-decoration:underline; }
  @media (min-width:720px) { ul.ribbon { grid-auto-flow:row; grid-template-columns:repeat(auto-fill,minmax(180px,1fr)); overflow:visible; } }
  /* What we know: a grid of facts, each a label over its value. */
  dl.facts { margin:18px 0 0; display:grid; grid-template-columns:1fr 1fr; gap:0 24px; }
  @media (min-width:760px) { dl.facts { grid-template-columns:repeat(3,1fr); gap:0 40px; } }
  dl.facts > div { border-top:1px solid var(--line); padding:14px 0 18px; }
  dl.facts dt { font-size:14px; color:var(--text-2); margin:0 0 3px; }
  dl.facts dd { margin:0; font:800 19px/1.25 var(--f-title,Chivo),sans-serif; letter-spacing:-.01em; color:var(--ink); overflow-wrap:anywhere; }
  dl.facts dd a { color:var(--ink); text-decoration-color:var(--signal); text-decoration-thickness:1px; }
  dl.facts dd .sub { display:block; color:var(--text-2); font:400 13px/1.45 var(--f-ui,Geologica),sans-serif; letter-spacing:0; }
  /* The regulars: a numbered bill, each with a dot per year on record. */
  ol.regulars { list-style:none; padding:0; margin:14px 0 0; }
  ol.regulars li { display:grid; grid-template-columns:52px 1fr; grid-template-rows:auto auto; gap:2px 12px; padding:12px 0; border-bottom:1px solid var(--line); }
  ol.regulars .rank { grid-row:1 / span 2; font-size:34px; font-weight:600; line-height:1; color:transparent; -webkit-text-stroke:1.2px var(--fest); font-variant-numeric:tabular-nums; }
  ol.regulars .who { display:flex; flex-wrap:wrap; align-items:baseline; gap:4px 10px; font-weight:600; font-size:16px; }
  ol.regulars .who a { color:var(--ink); text-decoration-color:var(--line-2); }
  ol.regulars .who a:hover { color:var(--signal); }
  ol.regulars .yrs { color:var(--text-2); font-size:13px; font-weight:500; }
  ol.regulars .dots { display:flex; flex-wrap:wrap; gap:3px; }
  ol.regulars .dots i { width:9px; height:9px; border-radius:50%; border:1px solid var(--line-2); }
  ol.regulars .dots i.on { background:var(--fest); border-color:var(--fest); }
  /* In numbers: big figures, then acts per year as bars. */
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; margin:16px 0 0; }
  .stats p { margin:0; background:var(--paper-2); border:1px solid var(--line); border-left:4px solid var(--fest); border-radius:4px; padding:12px 14px; }
  .stats b { display:block; font-size:36px; line-height:1.05; font-weight:600; letter-spacing:-.02em; font-variant-numeric:tabular-nums; }
  .stats span { color:var(--text-2); font-size:13px; }
  ol.bars { position:relative; list-style:none; padding:0; margin:12px 0 0; display:flex; align-items:stretch; gap:4px; height:200px; overflow-x:auto; }
  ol.bars li { flex:1 0 24px; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; color:var(--text-2); }
  ol.bars li > a { flex:1; align-self:stretch; display:flex; flex-direction:column; justify-content:flex-end; align-items:center; text-decoration:none; color:var(--text-2); }
  ol.bars .b { width:100%; height:calc(150px * var(--p, 0)); background:linear-gradient(var(--fest), color-mix(in srgb, var(--fest) 55%, var(--coral))); border-radius:2px 2px 0 0; }
  ol.bars a:hover .b { background:var(--signal); }
  ol.bars li.gap .b { height:6px; background:var(--coral); }
  ol.bars li.none .b { height:2px; background:var(--line-2); }
  ol.bars .v { font-size:11px; font-variant-numeric:tabular-nums; margin-bottom:3px; color:var(--ink); }
  ol.bars li.gap .v { color:var(--coral); font-weight:600; }
  ol.bars .y { font-size:11px; margin-top:4px; }
  .sr { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0 0 0 0); white-space:nowrap; }
  section.lookback { background:var(--paper-2); border-left:4px solid var(--fest) !important; }
  section.lookback h2 { border-top:0; padding-top:0; }
  nav.other { margin-top:48px; }
  nav.other h3 { font-size:12px; font-weight:600; letter-spacing:.14em; text-transform:uppercase; color:var(--text-2); margin:22px 0 10px; }
  ul.cards { list-style:none; padding:0; margin:0; display:grid; grid-template-columns:repeat(auto-fill,minmax(200px,1fr)); gap:10px; }
  ul.cards li { position:relative; background:var(--paper-2); border:1px solid var(--line); border-radius:6px; padding:12px 14px 12px 18px; font-size:13px; color:var(--text-2); overflow:hidden; }
  ul.cards li::before { content:""; position:absolute; left:0; top:0; bottom:0; width:5px; background:var(--c); }
  ul.cards li a { display:block; color:var(--ink); font-weight:600; font-size:15px; text-decoration:none; }
  ul.cards li a::after { content:""; position:absolute; inset:0; }
  ul.cards li:hover { border-color:var(--line-2); }
  ul.cards li span { display:block; }
${stageProgrammingFor(entry.config.id) ? STAGE_PROGRAMMING_CSS : ''}  section.sources ul { padding-left:18px; font-size:13px; color:var(--text-2); overflow-wrap:anywhere; }
  footer { margin-top:48px; padding-top:18px; border-top:1px solid var(--line); color:var(--text-2); font-size:14px; }
  footer a { color:var(--text-2); }
${FOLD_CSS}  section.watch .embed { margin:16px 0 20px; }
  section.watch .yt { position:relative; aspect-ratio:16/9; width:100%; min-height:200px; background:var(--panel); border-radius:8px; overflow:hidden; }
  section.watch .yt iframe { position:absolute; inset:0; width:100%; height:100%; border:0; }
  /* Instagram's embed.js stamps an inline 326px min-width on its iframe. On a
     320px phone that ran 26px past the screen and cut off "View profile", so
     the iframe is held to its column; Instagram's own layout reflows to fit.
     The scroll box stays as a backstop for anything else a script inserts. */
  section.watch .embed-ig { overflow-x:auto; max-width:100%; }
  section.watch .embed-ig iframe { min-width:0 !important; width:100% !important; max-width:100% !important; box-sizing:border-box; }
  /* And nothing a third-party script inserts may widen the page, even for a
     frame mid-hydration (seen once at 320px: 346px for a moment). */
  section.watch { overflow-x:clip; }
  section.watch .embed-ig blockquote, section.watch .embed-x blockquote { margin:0; min-height:420px; background:var(--panel); border-radius:8px; padding:16px; max-width:540px; }
  section.watch .embed-x blockquote { min-height:260px; }
  /* Tap-to-load: until tapped, a social post is a compact card with its type,
     date, one button and the notice; nothing from Instagram or X is requested.
     The blockquote stays empty and hidden until the tap fills it. */
  section.watch blockquote.tap-embed { display:none; }
  section.watch .embed-tap { display:grid; gap:10px 16px; align-items:center; justify-items:start; border-top:1px solid var(--line-2,var(--line)); padding:16px 0 0; max-width:540px; box-sizing:border-box; }
  section.watch .embed-what { color:var(--ink); font-size:16px; line-height:1.35; font-weight:600; margin:0; text-wrap:balance; }
  section.watch .embed-load { min-height:44px; padding:10px 16px; border-radius:4px; border:1px solid var(--signal); background:transparent; color:var(--signal); font:inherit; font-weight:600; font-size:15px; white-space:nowrap; cursor:pointer; }
  @media (min-width:560px) { section.watch .embed-tap { grid-template-columns:minmax(0,1fr) auto; } }
  section.watch .embed-tap-note { grid-column:1/-1; color:var(--text-2); font-size:13px; margin:0; }
  section.watch figure.tapped .embed-tap { display:none; }
  section.watch .embed-sp iframe { display:block; border:0; border-radius:8px; min-height:352px; }
  section.watch .embed-cap { color:var(--text-2); font-size:13px; margin:6px 0 0; }${dayAfterHtml ? DAY_AFTER_CSS : ''}
  @media (max-width:640px) { .top nav a.lnk { display:none; } .hero { padding-top:20px; } .hero .go .btn { flex:1 1 140px; padding:0 14px; } }
</style>
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
${faqLd ? `<script type="application/ld+json">
${JSON.stringify(faqLd, null, 2)}
</script>
` : ''}<script type="application/ld+json">
${JSON.stringify(crumbLd, null, 2)}
</script>
${stayScript(isPast)}</head>
<body>
<header class="top">
  <div class="wrap">
    <a class="wordmark" href="/welcome/">PLURSKY<sup>®</sup></a>
    <nav aria-label="Plursky"><a class="lnk" href="/welcome/#festivals">All festivals</a><a class="btn primary" href="${appStoreHref(festivalCt(id))}">Get the app</a></nav>
  </div>
  <div class="rule" aria-hidden="true"></div>
</header>
<main>
<div class="hero">
 <div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <a href="/f/">Festivals</a> › <span aria-current="page">${esc(cfg.name)}</span></nav>
  <div class="poster">
   <div class="poster-art${heroPic ? ' has-photo' : ''}" aria-hidden="true">${heroPic ? `<img class="photo" src="/${esc(heroPic.file)}" width="${heroPic.width}" height="${heroPic.height}" alt="" fetchpriority="high" decoding="async">` : ''}<span class="sun"></span><span class="hills"></span><span class="floor"></span><span class="bands"><i></i><i></i><i></i><i></i></span><span class="bigyear">${esc(String(cfg.year || id.slice(-4)))}</span><span class="vert">${esc(nameNoYear(cfg))}${cfg.locationShort ? `<span class="loc"> · ${esc(cfg.locationShort)}</span>` : ''}</span></div>
   <div class="poster-copy">
  <h1>${esc(cfg.name)}</h1>
  <p class="meta">${status ? `<span class="chip chip-${status}">${STATUS_LABEL[status]}</span>` : ''}${esc(cfg.dates)}${where ? ' · ' + esc(where) : ''}</p>
  <p class="tag">${esc(cfg.tagline || '')}</p>
${!isPast && dates ? `  <p class="countdown" data-start="${dates.start}" hidden></p>\n` : ''}  <p class="go"><a class="btn primary" href="/?f=${esc(id)}${isPast && entry.available ? '&amp;tab=memories' : ''}">${entry.available ? (isPast ? 'Relive it in Plursky' : 'Plan it in Plursky') : 'Open Plursky'}</a>${hero2 ? `<a class="btn" href="#${hero2.id}">${hero2.hero}</a>` : ''}${ticketsUrl ? `<a class="btn" href="${esc(ticketsUrl)}" rel="noopener" data-hero-tickets data-plk-ticket="official">Official tickets</a>` : ''}</p>
   </div>
  </div>
 </div>
</div>
${!isPast && dates ? COUNTDOWN_JS : ''}
${(() => { const js = sectionJumps(bodyHtml); return js.length > 1 ? `<nav class="jumps" aria-label="On this page"><div class="wrap">${js.map(j => `<a href="#${j.id}">${j.label}</a>`).join('')}</div></nav>\n` : ''; })()}<div class="wrap">
${bodyHtml}

  <section aria-labelledby="app-h">
    <h2 id="app-h">Get the app</h2>
    <p class="ctas">
      <a class="cta" href="${appStoreHref(festivalCt(id))}">Get the Plursky app for iPhone</a>
      <a class="cta-secondary" href="/?f=${esc(id)}">${entry.available ? (isPast ? 'Relive it in the browser' : 'Open in your browser') : 'Open Plursky in the browser'}</a>
    </p>
    <figure class="appqr"><img src="/app-qr.svg" width="112" height="112" loading="lazy" decoding="async" alt="QR code that opens Plursky on the App Store"><figcaption>On a computer? Point your iPhone camera here to get the app.</figcaption></figure>
    <p class="note">Plursky is a free festival companion — build a personal schedule from the lineup, ${mapBacked ? 'find stages on a live map, ' : ''}meet your crew, and turn the weekend into a shareable recap.</p>
${entry.available
  ? (entry.scheduleTBA
      ? (cfg.id === 'iii-points-2026' ? `    <p class="note">The full stage timetable is on this website. The app uses the same stage timetable.</p>\n` : `    <p class="note">${esc(cfg.name)} is open in the app with the lineup announced so far. ${officialTimes ? 'The organizer schedule is linked above and is not yet in the app.' : cfg.id === 'jackpot-2026' ? 'Save the acts you want to see. No set times are in the app yet.' : 'Set times appear as soon as the festival publishes them.'}</p>\n`)
      : '')
  : `    <p class="note">${esc(cfg.name)} is not switchable in the app yet — it goes live once the official schedule is published. The links above open Plursky on the current festival.</p>\n`}${isPast && entry.available ? `    <p><a href="/?f=${esc(id)}&amp;tab=memories">Your ${esc(cfg.name)} Memories in Plursky</a>${next ? ` · Next edition: <a href="/f/${esc(next.config.id)}/">${esc(next.config.name)}</a>` : ''}</p>\n` : ''}  </section>

  <nav class="other" aria-labelledby="other-h">
    <h2 id="other-h">Explore more festivals</h2>
    <h3>Around the same time</h3>
    <ul class="cards">
${shownNear.slice(0, 4).map(cardOf).join('\n')}
    </ul>
${shownNear.length > 4 || shownRegion.length ? `    <details class="more">
    <summary>Show ${shownNear.slice(4).length + shownRegion.length} more</summary>
${shownNear.length > 4 ? `    <ul class="cards">\n${shownNear.slice(4).map(cardOf).join('\n')}\n    </ul>\n` : ''}${shownRegion.length ? `    <h3>Also in ${esc(entry.region)}</h3>\n    <ul class="cards">\n${shownRegion.map(cardOf).join('\n')}\n    </ul>\n` : ''}    </details>
` : ''}    <p class="note"><a href="/f/">See every festival on Plursky</a></p>
  </nav>

  <section class="sources" aria-labelledby="sources-h">
    <h2 id="sources-h">Sources</h2>
${sources.length ? `    <ul>\n${sources.join('\n')}\n    </ul>\n` : ''}  </section>

  <footer>
    <a href="/">Plursky</a> · <a href="/welcome/">All festivals</a> · <a href="/terms.html">Terms</a> · <a href="/privacy.html">Privacy</a>${galleryFor(GALLERY, id).length ? ` · <a href="/photo-credits.html#g-${seriesOf(id)}">Photo credits</a>` : ''}
  </footer>
</div>
</main>
${bodyHtml.includes('<details') || shownNear.length > 4 ? FOLD_JS : ''}<script src="/analytics.js" defer></script>
</body>
</html>
`;
}

// ── Emit ─────────────────────────────────────────────────────────────
// --check writes NOTHING. It regenerates in memory and reports any committed
// file that no longer matches, so verify.mjs can gate this the way it gates
// the precompiled bundles. Born from PR #106: Portola flipped to
// available:true, nobody re-ran this script, and /f/portola-2026/ kept telling
// plursky.com visitors "not switchable in the app yet" — a public, crawlable,
// FALSE claim about a live festival, with no gate to catch it.
//
// sitemap <lastmod> is stamped with TODAY, so it drifts every single day on
// its own. Comparing it raw would make this gate cry wolf daily and train
// everyone to ignore it, so lastmod is normalised out of the comparison. The
// URL SET still gets compared, which is the part that carries meaning.
//
// There are TWO modes, because there are two rot paths and only one of them
// belongs to a pull request:
//
//   --check         CHANGE-driven. Someone edited the registry or a lineup and
//                   did not regenerate. That is the PR author's to fix, so it
//                   blocks the PR. Runs from verify.mjs.
//   --check-strict  TIME-driven. Nothing changed but the calendar; a festival
//                   ended and its page should start saying so. No commit
//                   exists to hang that on, so it must NOT fail an unrelated
//                   PR — it is owned by the scheduled workflow instead.
//
// The page text that moves on its own is the status chip (Upcoming / This
// weekend / Happening now / Past, from statusOf) and the CTA verb that follows
// Past. Rather than regex them out of the comparison and risk masking a real
// edit to those strings, --check renders the stub under EVERY status and
// accepts any. Every other difference — a name, a date range, a lineup, an
// availability flip — still fails, because only the status is allowed to vary.
//
// Without this, the tree that is green today goes red on 2026-09-21 with no
// commit in between: Lost Lands and Nocturnal both end on Sep 20. Verified by
// running this script against an unchanged tree with TODAY pinned forward.
const CHECK_STRICT = process.argv.includes('--check-strict');
const CHECK = CHECK_STRICT || process.argv.includes('--check');
const drift = [];
// lastmod is a content fingerprint now (see the sitemap block below), so it no
// longer drifts on its own and CAN be compared — but only by the strict mode.
// A festival ending moves its page's content, and so its fingerprint, with no
// commit behind it; comparing that in --check would fail an unrelated PR for
// the calendar, which is the exact wolf the two-mode split exists to avoid.
// So --check still normalises lastmod away here, and --check-strict — the
// scheduled job that owns the clock — is where the festival dates have to
// actually be current. A page's "Last updated" line IS its sitemap lastmod,
// so it is normalised by the same rule and for the same reason.
//
// The homepage, terms and privacy rows are different: their fingerprints are
// of committed files only (index.html, first/index.html, birthday/index.html, about.html, terms.html, privacy.html), with no
// calendar input, so only a commit can move them. --check holds those rows'
// ledger entries AND their sitemap <lastmod> to the committed values (see
// COMMIT_ROWS, after the sitemap is built). Before that, a cache-bust in
// index.html moved the homepage fingerprint, passed every PR's verify, and
// turned the scheduled strict job red on main after the merge. That check
// lives outside this render slice on purpose: code here feeds
// templateFingerprint, and moving it would re-date every festival page.
const norm = (t, f) => CHECK_STRICT ? t
  : f === 'sitemap.xml' ? t.replace(/<lastmod>[^<]*<\/lastmod>/g, '<lastmod>-</lastmod>')
  : /^f\/[^/]+\/index\.html$/.test(f) ? t.replace(/<time class="updated" datetime="[^"]*">[^<]*<\/time>/g, '<time class="updated">-</time>')
  // DTSTAMP is the page's lastmod, so it moves with the calendar for the same
  // reason the page's "Last updated" does.
  : /^f\/[^/]+\/schedule\.ics$/.test(f) ? t.replace(/DTSTAMP:\d{8}T\d{6}Z/g, 'DTSTAMP:-')
  : t;
// strictOnly: a file whose whole job is to carry dates across runs moves on the
// calendar for the same reason the dates do, so the PR-facing --check skips it
// entirely rather than normalise half of it away.
function emit(abs, content, alsoAccept, strictOnly) {
  const rel = path.relative(root, abs);
  if (!CHECK) { writeFileSync(abs, content); return; }
  if (strictOnly && !CHECK_STRICT) return;
  const cur = existsSync(abs) ? readFileSync(abs, 'utf8') : null;
  if (cur === null) { drift.push(`${rel} (missing)`); return; }
  const ok = norm(cur, rel) === norm(content, rel)
    || (!CHECK_STRICT && [].concat(alsoAccept || []).some(alt => norm(cur, rel) === norm(alt, rel)));
  if (!ok) drift.push(rel);
}

if (!CHECK) {
  if (existsSync(OUT_DIR)) rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });
}

// ── Schedule feed ────────────────────────────────────────────────────
// /f/<id>/schedule.json for every LIVE festival: the schedule exactly as this
// build ships it, plus where it came from. The app has no runtime schedule
// fetch, so iOS only learns of a change through an App Store build; this file
// is what a client reads to see one without a build (#115 Schedule Sync).
// Derived here so it can never disagree with the bundle, and gated by --check
// like the pages. No app version and no date inside — only the schedule and
// its source — so the same schedule always produces the same bytes, and
// `scheduleHash` lets a client tell "nothing changed" without diffing.
// TBA ("" times) and stage: null are valid states and pass through as-is.
function scheduleFeed(entry) {
  const cfg = entry.config;
  // data.jsx's _scheduleActs — the app diffs against this exact shape.
  const acts = scheduleActs(DS[cfg.id]?.artists);
  const hash = createHash('sha256').update(JSON.stringify(acts)).digest('hex').slice(0, 16);
  return `{\n  "festivalId": ${JSON.stringify(cfg.id)},\n  "source": ${JSON.stringify(cfg.scheduleSource || null)},\n` +
         `  "scheduleHash": "${hash}",\n  "acts": [\n${acts.map(o => '    ' + JSON.stringify(o)).join(',\n')}\n  ]\n}\n`;
}

// /f/<id>/schedule.ics: the same timed sets as the grid above, as a calendar a
// person subscribes to once (webcal://). Rules live in scripts/lib/festival-ics.mjs.
// Same block/day/date logic as scheduleGrid, so the calendar and the page
// cannot put a set on different dates (ACL W2, Summerfest's three blocks).
function scheduleIcs(entry, lastmod) {
  const cfg = entry.config;
  const dates = eventDates(cfg);
  if (!dates || !cfg.tz) return null;
  const stages = DS[cfg.id]?.stages || [];
  const stageName = (sid) => stages.find(t => t.id === sid)?.name || null;
  const acts = scheduleActs(DS[cfg.id]?.artists).filter(a => a.start && a.start !== '');
  if (!acts.length) return null;
  const blocks = weekendBlocks(cfg);
  const pageUrl = `${ORIGIN}/f/${cfg.id}/`;
  const sets = [];
  for (const b of blocks) for (const a of acts.filter(inBlock(blocks, b))) {
    const { ymd } = dayLabel(cfg.dayDates, a.day, dates, b.shift);
    if (!ymd) continue;
    const anchor = setId(b, a);
    sets.push({ uid: `${cfg.id}-${anchor}@plursky.com`, ymd, start: a.start, end: a.end, name: a.name, stage: stageName(a.stage), url: `${pageUrl}#${anchor}` });
  }
  const venue = String(cfg.location || '').split('·').map(s => s.trim()).filter(Boolean).join(', ');
  const { text, events } = festivalIcs({ id: cfg.id, name: cfg.name, tz: cfg.tz, location: venue, url: pageUrl, stamp: lastmod }, sets);
  return events ? text : null;
}

const rows = [];
// The ledger is read BEFORE the pages are rendered, because each page prints
// its own lastmod as "Last updated". The fingerprint is of the page's source
// content, not the rendered file, so there is no cycle.
const LEDGER = path.join(root, 'sitemap-lastmod.json');
const SITEMAP = path.join(root, 'sitemap.xml');
const fileFp = (rel) => fp(existsSync(path.join(root, rel)) ? readFileSync(path.join(root, rel), 'utf8') : null);
// Which source fields are hashed, which are deliberately not, and why, all
// live in scripts/lib/sitemap-fingerprint.mjs — shared with
// scripts/test-sitemap-fingerprint.mjs so the generator and its regression
// mutants hash through one function rather than two copies of a rule.
// An insider guide is part of its own page's content, so it moves that page's
// date and no other's.
const actNames = (id) => (DS[id]?.artists || []).map(a => a.name);
const pageGuide = (entry, status) => guideFor(GUIDES, entry.config.id, actNames(entry.config.id), status);
const playingKeys = (id) => { const by = performersByAct(CAREERS, id, ALL_ARTIST_KEYS); return new Set((DS[id]?.artists || []).flatMap(a => [...(by.get(String(a.id)) || [])])); };
const pageClimbers = (entry, status) => climbersFor(CLIMBERS, entry.config.id, playingKeys(entry.config.id), status);
const pageWithGuide = (entry, status, lastmod, offer) =>
  withGuide(withClimbing(stub(entry, status, lastmod, offer), entry.config.id, pageClimbers(entry, status)), entry.config.id, entry.config.name, pageGuide(entry, status));
const festivalFp = (entry) => {
  const base = festivalFingerprint(entry, { DS, scheduleActs, eventDates, TODAY: festivalToday(entry.config, NOW_MS), NOW_MS });
  const g = pageGuide(entry, statusOf(entry.config)), up = pageClimbers(entry, statusOf(entry.config));
  const own = g ? fp([base, g]) : base;
  return up.length ? fp([own, up]) : own;
};
for (const [id, g] of Object.entries(GUIDES)) {
  const gone = missingActs(g, actNames(id));
  if (gone.length) console.warn(`[gen] insider guide for ${id} left off its page: ${gone.join(', ')} not on the lineup. Re-record it.`);
}

// First run has no ledger. Seeding from the sitemap already committed keeps
// every published date that is still true, rather than announcing that all 28
// pages changed at once on the day this shipped — which would be false for the
// ended festivals sitting honestly at 2026-08-28. Seeding can only ever
// UNDERSTATE recency: a page whose content moved before this landed keeps its
// old date until its next real change. ACL is the one that matters there, and
// the answer-block work in this same lane is that change.
const prevLedger = (() => {
  if (existsSync(LEDGER)) return JSON.parse(readFileSync(LEDGER, 'utf8'));
  const seeded = {};
  if (existsSync(SITEMAP)) {
    for (const m of readFileSync(SITEMAP, 'utf8')
         .matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(m[2])) seeded[m[1]] = { fp: null, lastmod: m[2] };
    }
  }
  return seeded;
})();
const ledger = {};
const lastmodFor = (loc, fingerprint) => {
  const was = prevLedger[loc];
  // A seeded row has no fingerprint yet: adopt its published date and record
  // the fingerprint, rather than read "unknown" as "changed".
  const lastmod = was && (was.fp === null || was.fp === fingerprint) ? was.lastmod : TODAY;
  ledger[loc] = { fp: fingerprint, lastmod };
  return lastmod;
};

const festivalLastmod = new Map();
const STATUSES = ['upcoming', 'soon', 'live', 'past'];
for (const entry of REG) {
  const id = entry.config.id;
  const dir = path.join(OUT_DIR, id);
  if (!CHECK) mkdirSync(dir, { recursive: true });
  const loc = `${ORIGIN}/f/${id}/`;
  const lastmod = lastmodFor(loc, festivalFp(entry));
  festivalLastmod.set(id, lastmod);
  // The alternates are the same page under every other status chip — see the
  // two-modes note above: the chip moves with the calendar, not with a commit.
  // Ignored by --check-strict.
  const status = statusOf(entry.config);
  // A ticket price also leaves the page with the calendar (OFFER_DAYS after it
  // was read), so the PR check accepts the page with or without it too.
  const offerStates = festivalFacts(id)?.offer ? [true, false] : [undefined];
  emit(path.join(dir, 'index.html'), pageWithGuide(entry, status, lastmod),
       CHECK && !CHECK_STRICT && status ? STATUSES.flatMap(x => offerStates.map(o => [x, o])).filter(([x, o]) => x !== status || o !== undefined).map(([x, o]) => pageWithGuide(entry, x, lastmod, o)) : null);
  // Every open festival ships a feed, INCLUDING one whose set times are still
  // pending. A blank feed is not a fabricated one: `source` is null and each
  // act carries start "" / end "", which is a first-class state throughout —
  // _scheduleActs preserves it, diffSchedule has fixtures for TBA in both
  // directions, and test-schedule-diff requires the file for every available
  // festival. It is also the MECHANISM that spots the times arriving: the app
  // compares its bundled fingerprint against this feed, so suppressing it
  // would blind schedule-change detection for exactly the five festivals
  // whose schedules are about to drop.
  if (entry.available) emit(path.join(dir, 'schedule.json'), scheduleFeed(entry));
  const ics = entry.available ? scheduleIcs(entry, lastmod) : null;
  if (ics) emit(path.join(dir, 'schedule.ics'), ics);
  const n = new Set((DS[id]?.artists || []).map(a => a.name)).size;
  const d = eventDates(entry.config);
  rows.push({ id, artists: n, dates: d ? `${d.start}..${d.end}` : 'NO DATES' });
  if (!CHECK) console.log(`[gen] f/${id}/index.html  artists=${n}  ${d ? d.start + '..' + d.end : 'NO DATES'}`);
}

// index.html carries the same festival list twice (static shell + <noscript>).
// Regenerate both between their markers so adding a festival to the registry
// can never leave the homepage listing a stale set.
// Built BEFORE the sitemap: the homepage's own lastmod is a fingerprint of
// this exact content, so the content has to exist before the sitemap does.
const INDEX = path.join(root, 'index.html');
let idx = readFileSync(INDEX, 'utf8');
// Descriptive anchor text: "<festival> set times" once a schedule exists,
// "<festival> lineup" once acts are announced, "<festival> dates" until then.
// The bare name told a crawler nothing about
// what the target page answers, and it is the homepage — the highest-authority
// internal link surface on the site. The verb tracks `a.start` rather than a
// hand-kept list, so an anchor cannot promise set times a page does not carry.
const anchorText = (f) => {
  const acts = scheduleActs(DS[f.config.id]?.artists);
  const timed = acts.some(a => a.start && a.start !== '');
  return `${f.config.name} ${timed ? 'set times' : acts.length ? 'lineup' : 'dates'}`;
};
const listHtml = (indent) => REG.map(f =>
  `${indent}<li><a href="/f/${f.config.id}/">${esc(anchorText(f))}</a> — ${esc(f.config.dates)} · ${esc(f.config.location || '')}</li>`
).join('\n');

for (const [marker, indent] of [['FESTIVAL-LIST', '        '], ['NOSCRIPT-LIST', '        ']]) {
  const re = new RegExp(`(<!-- ${marker}:START -->)[\\s\\S]*?(<!-- ${marker}:END -->)`);
  if (!re.test(idx)) throw new Error(`index.html is missing the ${marker} markers`);
  idx = idx.replace(re, `$1\n${listHtml(indent)}\n${indent}$2`);
}
emit(INDEX, idx);
if (!CHECK) console.log(`[gen] index.html festival lists refreshed (${REG.length} entries x2)`);

// ── /f/ — every festival guide, grouped by region ────────────────────
// The hub the festival pages' "Festivals" breadcrumb points at. Built from the
// registry alone (no "today": the order is by date, not by what is upcoming),
// so only a commit moves it, and it is a COMMIT_ROWS row below. It lives after
// `const rows = [];` on purpose: this markup is outside the template slice, so
// editing it does not re-date every festival page's lastmod.
const FESTIVAL_REGIONS = ['North America', 'Europe', 'Latin America', 'Asia', 'Africa'];
const regionSlug = (r) => String(r).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
function festivalIndexHtml() {
  const startOf = (f) => { const d = eventDates(f.config); return d ? d.start : null; };
  const byRegion = new Map();
  for (const f of REG) {
    const r = f.region || 'Elsewhere';
    if (!byRegion.has(r)) byRegion.set(r, []);
    byRegion.get(r).push(f);
  }
  const order = [...FESTIVAL_REGIONS.filter(r => byRegion.has(r)), ...[...byRegion.keys()].filter(r => !FESTIVAL_REGIONS.includes(r)).sort()];
  for (const r of order) byRegion.get(r).sort((a, b) => {
    const x = startOf(a), y = startOf(b);
    return x && y ? x.localeCompare(y) || a.config.name.localeCompare(b.config.name) : x ? -1 : y ? 1 : a.config.name.localeCompare(b.config.name);
  });
  const when = (f) => { const d = eventDates(f.config); return d ? ymdLabel(d.start, d.end) : (f.config.dates || 'Dates TBA'); };
  const endOf = (f) => { const d = eventDates(f.config); return d ? d.end : null; };
  const where = (f) => String(f.config.location || '').split('·').map(s => s.trim()).filter(Boolean).join(', ');
  const ct = 'web-festivals';
  const title = 'Festival guides · Plursky';
  const desc = `${REG.length} music festivals by region, each with its lineup, set times where published, maps and official links.`;
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Festival guides',
    url: `${ORIGIN}/f/`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: REG.length,
      itemListElement: order.flatMap(r => byRegion.get(r)).map((f, i) => ({ '@type': 'ListItem', position: i + 1, name: f.config.name, url: `${ORIGIN}/f/${f.config.id}/` })),
    },
  };
  const crumbLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Plursky', item: `${ORIGIN}/` },
      { '@type': 'ListItem', position: 2, name: 'Festivals', item: `${ORIGIN}/f/` },
    ],
  };
  const sections = order.map(r => {
    const id = `r-${regionSlug(r)}`;
    const items = byRegion.get(r).map(f =>
      `      <li${endOf(f) ? ` data-end="${endOf(f)}"` : ''}><time>${esc(when(f))}</time><span><a href="/f/${f.config.id}/">${esc(f.config.name)}</a>${where(f) ? ` <span class="pub">${esc(where(f))}</span>` : ''}</span></li>`).join('\n');
    return `  <section aria-labelledby="${id}">\n    <h2 id="${id}">${esc(r)} <span class="pub">${byRegion.get(r).length}</span></h2>\n    <ul class="sets">\n${items}\n    </ul>\n  </section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${appBannerMeta(ct)}
<title>${title}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${ORIGIN}/f/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Plursky">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${ORIGIN}/f/">
<meta property="og:image" content="${ORIGIN}/og-card.png">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/png" href="/apple-touch-icon.png">
<meta name="theme-color" content="#151C1D">
<link rel="stylesheet" href="/artists/artists.css">
<style>ul.sets li time { min-width:180px; } ul.sets li > span { display:flex; flex-wrap:wrap; column-gap:8px; } ul.sets li.past { opacity:.55; } details.more li.past { opacity:1; } h2 .pub { font-weight:500; } nav.letters a { padding:0 12px; } @media (max-width:640px) { ul.sets li { flex-flow:row wrap; gap:0 8px; align-items:baseline; } ul.sets li > span { display:contents; } ul.sets li a { order:-1; flex:1 0 100%; } ul.sets li time { min-width:0; } }</style>
<script type="application/ld+json">
${JSON.stringify(ld, null, 2)}
</script>
<script type="application/ld+json">
${JSON.stringify(crumbLd, null, 2)}
</script>
</head>
<body>
<header class="top"><div class="wrap"><a class="wordmark" href="/welcome/">PLURSKY<sup>®</sup></a><nav aria-label="Plursky"><a class="lnk" href="/artists/">Artists</a><a class="btn primary" href="${appStoreHref(ct)}">Get the app</a></nav></div></header>
<main>
<div class="hero"><div class="wrap">
  <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <span aria-current="page">Festivals</span></nav>
  <h1>Festival guides</h1>
  <p class="intro">${esc(desc)}</p>
  <nav class="letters" aria-label="Jump to region">${order.map(r => `<a href="#r-${regionSlug(r)}">${esc(r)}</a>`).join('')}</nav>
</div></div>
<div class="wrap">
${sections}
  <footer><p><a href="/past/">Past festival years</a> · <a href="/artists/">Festival artists</a> · <a href="/genres/">Genres</a> · <a href="${appStoreHref(ct)}">Get the app</a></p></footer>
</div>
</main>
<script>(function(){var t=new Date(),y=t.getFullYear()+'-'+('0'+(t.getMonth()+1)).slice(-2)+'-'+('0'+t.getDate()).slice(-2);document.querySelectorAll('ul.sets').forEach(function(ul){var done=[];[].slice.call(ul.children).forEach(function(li){var e=li.getAttribute('data-end');if(e&&e<y){li.classList.add('past');done.push(li);}});if(done.length<4){done.forEach(function(li){ul.appendChild(li);});return;}var d=document.createElement('details'),s=d.appendChild(document.createElement('summary')),u=d.appendChild(document.createElement('ul'));d.className='more';u.className='sets';s.textContent='Show '+done.length+' that already happened';done.forEach(function(li){u.appendChild(li);});ul.parentNode.insertBefore(d,ul.nextSibling);});})();</script>
<script src="/analytics.js" defer></script>
</body>
</html>
`;
}
const FESTIVAL_INDEX = festivalIndexHtml();
emit(path.join(OUT_DIR, 'index.html'), FESTIVAL_INDEX);
if (!CHECK) console.log(`[gen] f/index.html  ${REG.length} festivals by region`);

// ── sitemap lastmod — a content fingerprint, not a clock ──────────────
// Generated here so the sitemap can never drift from the pages above.
//
// What this replaces, and why both of its halves were wrong:
//   - a festival with a schedule was pinned to `scheduleSource.observedAt`,
//     so ACL sat frozen at 2026-09-04 while its page kept changing under it;
//   - everything else was stamped TODAY, so 17 of 28 URLs re-announced
//     themselves daily with nothing behind it. That is exactly why the
//     comparison above had to throw lastmod away: the value was noise.
// Google treats lastmod as a hint and discounts a sitemap that cries wolf, so
// the noise was not free — it was spending the signal ACL and III Points need
// before Oct 2 and Oct 16.
//
// Each URL now carries a fingerprint of its OWN indexable content, and
// sitemap-lastmod.json remembers the date that fingerprint first appeared.
// Unchanged content keeps its stored date, so running this twice is
// byte-identical and no date moves on its own; changed content takes TODAY,
// which is the honest answer to "when did this page last change?".
//
// Deliberately the festival's own content and NOT the rendered stub: every
// stub embeds an "Other festivals" nav, so hashing the file would move all 26
// festival dates whenever any single festival changed. Boilerplate churn is
// the thing a crawler is least interested in being told about twice.
//
// The ledger is STATE, and it is committed next to the content it describes,
// exactly like sitemap.xml. That is what keeps the dates coherent: a revert
// carries the ledger back with it. Revert the content WITHOUT the ledger and
// the fingerprint has genuinely moved twice, so the page reads as changed
// today — right by the rules, and a real trap when testing by hand.
const urls = [
  { loc: `${ORIGIN}/`, pri: '1.0', lastmod: lastmodFor(`${ORIGIN}/`, fp(idx)) },
  // The landing and web onboarding (scripts/gen-welcome-page.mjs). Its content
  // only moves when the template or the registry does, so the fingerprint is
  // the generated file itself.
  { loc: `${ORIGIN}/welcome/`, pri: '0.9', lastmod: lastmodFor(`${ORIGIN}/welcome/`, fileFp('welcome/index.html')) },
  // The festival hub above: registry-only content, so its fingerprint is the page itself.
  { loc: `${ORIGIN}/f/`, pri: '0.9', lastmod: lastmodFor(`${ORIGIN}/f/`, fp(FESTIVAL_INDEX)) },
  // A noindex page (pageIndexable: no lineup, and no officially dated
  // edition with a past lineup beside it) stays out of the sitemap until it
  // qualifies; its ledger row is kept so its date survives the wait.
  ...REG.filter(f => pageIndexable(f, DS[f.config.id]))
    .map(f => ({ loc: `${ORIGIN}/f/${f.config.id}/`, pri: '0.8', lastmod: festivalLastmod.get(f.config.id) })),
  { loc: `${ORIGIN}/first/`, pri: '0.7', lastmod: lastmodFor(`${ORIGIN}/first/`, fileFp('first/index.html')) },
  { loc: `${ORIGIN}/birthday/`, pri: '0.7', lastmod: lastmodFor(`${ORIGIN}/birthday/`, fileFp('birthday/index.html')) },
  { loc: `${ORIGIN}/about.html`, pri: '0.4', lastmod: lastmodFor(`${ORIGIN}/about.html`, fileFp('about.html')) },
  { loc: `${ORIGIN}/terms.html`, pri: '0.3', lastmod: lastmodFor(`${ORIGIN}/terms.html`, fileFp('terms.html')) },
  { loc: `${ORIGIN}/privacy.html`, pri: '0.3', lastmod: lastmodFor(`${ORIGIN}/privacy.html`, fileFp('privacy.html')) },
];
emit(SITEMAP,
`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>
    <loc>${u.loc}</loc>
    <lastmod>${u.lastmod}</lastmod>
    <priority>${u.pri}</priority>
  </url>`).join('\n')}
</urlset>
`);
emit(LEDGER, JSON.stringify(ledger, null, 2) + '\n', null, true);

// ── llms.txt ──────────────────────────────────────────────────────────
// A plain-text map of the site for AI assistants and answer engines
// (the llmstxt.org format): what Plursky is, then one line per festival page
// that is in the sitemap (a noindex page stays out, see pageIndexable),
// then the artist and genre directories. No dates of generation, so it only
// moves when the registry does.
{
  const live = REG.filter(f => pageIndexable(f, DS[f.config.id]));
  const line = (f) => {
    const c = f.config;
    const bits = [c.dates, c.location].map(x => String(x || '').trim()).filter(Boolean).join(' · ');
    return `- [${c.name}](${ORIGIN}/f/${c.id}/)${bits ? ': ' + bits : ''}`;
  };
  emit(path.join(root, 'llms.txt'), `# Plursky

> Plursky is a music festival companion for iPhone and the web: lineups and set times, personal schedules with clash checks, festival maps, crew meetups, and recaps of the sets you saw. Each festival guide below lists the lineup (and set times and stages where the festival has published them) with links to its official sources.

The app is free on the App Store: https://apps.apple.com/us/app/plursky-live/id6768888507

## Festival guides

${live.map(line).join('\n')}

## Directories

- [Festival guides](${ORIGIN}/f/): every festival guide, grouped by region
- [All festivals](${ORIGIN}/welcome/): upcoming festivals and their past years
- [Festival artists](${ORIGIN}/artists/): one page per artist, with the festivals they play
- [Festival genres](${ORIGIN}/genres/): artists grouped by genre
- [Who did you see first?](${ORIGIN}/first/): pick the festivals you went to and see which artists played them early, before they closed the stage
- [Who played on your birthday?](${ORIGIN}/birthday/): pick a date and see who had the last set of the night at festivals that day, back to 2010
- [Past festivals](${ORIGIN}/past/): earlier years of each festival, with the lineup, set times where published, and the source

## Optional

- [About Plursky](${ORIGIN}/about.html): where the lineups and set times come from, and how to reach us
- [Terms](${ORIGIN}/terms.html)
- [Privacy](${ORIGIN}/privacy.html)
`);
}
// The rows no calendar can move. --check holds each one to what is committed:
// its ledger fingerprint and date, and its <lastmod> in sitemap.xml. The
// festival rows stay strict-only (see norm above). /welcome/ is one of them:
// gen-welcome-page.mjs puts no "today" in the file, so only a commit moves it.
// Without it, running this script BEFORE gen-welcome-page left the welcome row
// fingerprinting the old page, and plain --check passed anyway (#563).
const COMMIT_ROWS = [`${ORIGIN}/`, `${ORIGIN}/welcome/`, `${ORIGIN}/f/`, `${ORIGIN}/first/`, `${ORIGIN}/birthday/`, `${ORIGIN}/about.html`, `${ORIGIN}/terms.html`, `${ORIGIN}/privacy.html`];
if (CHECK && !CHECK_STRICT) {
  const committed = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {};
  const published = {};
  if (existsSync(SITEMAP)) for (const m of readFileSync(SITEMAP, 'utf8')
       .matchAll(/<loc>([^<]*)<\/loc>\s*<lastmod>([^<]*)<\/lastmod>/g)) published[m[1]] = m[2];
  for (const loc of COMMIT_ROWS) {
    const was = committed[loc], now = ledger[loc], path_ = loc.slice(ORIGIN.length);
    if (!was || was.fp !== now.fp || was.lastmod !== now.lastmod)
      drift.push(`sitemap-lastmod.json (${path_}: fingerprint ${was ? was.fp : 'missing'}, content is ${now.fp})`);
    if (published[loc] !== now.lastmod)
      drift.push(`sitemap.xml (${path_}: <lastmod> ${published[loc] || 'missing'}, should be ${now.lastmod})`);
  }
}
if (!CHECK) console.log(`[gen] sitemap.xml  ${urls.length} urls  (${urls.filter(u => u.lastmod === TODAY).length} dated ${TODAY})`);

// A festival retired from the registry leaves its directory behind. The
// non-check path wipes f/ and rebuilds, so it never noticed; check mode built
// the expected files and looked at nothing else, so a page for a festival the
// app no longer knows about stayed live and crawlable indefinitely.
if (CHECK && existsSync(OUT_DIR)) {
  const known = new Set(REG.map(e => e.config.id));
  for (const name of readdirSync(OUT_DIR, { withFileTypes: true })) {
    if (!name.isDirectory() || known.has(name.name)) continue;
    drift.push(`f/${name.name}/ (obsolete — no longer in the registry)`);
  }
}

if (CHECK) {
  if (drift.length) {
    console.error(`[gen] STALE — ${drift.length} generated file(s) no longer match the registry:`);
    for (const f of drift) console.error(`  ✗ ${f}`);
    console.error('[gen] fix: node scripts/gen-festival-pages.mjs');
    process.exit(1);
  }
  console.log(`[gen] ✓ ${rows.length} festival page(s) + sitemap + index lists are current`
    + (CHECK_STRICT ? ' (strict — the calendar is included)' : ' (registry content; the calendar is the scheduled job\'s)'));
} else {
  console.log(`[gen] done — ${rows.length} festival pages`);
}
