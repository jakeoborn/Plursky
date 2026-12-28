// The /f/<id>/ page inputs that live OUTSIDE the registry: the map plate,
// past editions and the amenity summary. One module, read by BOTH
// gen-festival-pages.mjs (to render) and sitemap-fingerprint.mjs (to hash), so
// a page section can never change without its <lastmod> seeing it.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creditKeys } from '../historical/night-closers.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// Anything served on a page image budget: an image over this is not rendered.
export const MAX_PAGE_IMAGE_BYTES = 150 * 1024;

// A stage that exists only to hold acts until the schedule places them
// (EDC Orlando's "Schedule TBA"). It is not a stage the festival has.
export const isPlaceholderStage = (s) => !s || s.id === 'tba' || /^PROVISIONAL\b/.test(s.desc || '');

// A Plursky-generated plate is an SVG we drew from our own coordinates. Every
// other mapImage (jpg/webp) is the festival's patron-map art, which is linked
// to, never embedded: official publication is provenance, not reuse rights.
export function plateFor(cfg, root = ROOT) {
  const file = cfg && cfg.mapImage;
  if (!file || !/\.svg$/i.test(file)) return null;
  const abs = path.join(root, file);
  if (!existsSync(abs)) return null;
  const svg = readFileSync(abs, 'utf8');
  const vb = /viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)\s*"/.exec(svg);
  const desc = /<desc[^>]*>([\s\S]*?)<\/desc>/.exec(svg);
  if (!vb || !desc) return null;   // a plate that cannot label itself honestly is not shown
  return {
    file, w: Math.round(+vb[1]), h: Math.round(+vb[2]),
    desc: desc[1].replace(/\s+/g, ' ').trim(),
    bytes: Buffer.byteLength(svg), svg,
  };
}

// Past editions held in data/historical, matched on the festival id without
// its year ("acl-2026" -> "acl"), from EARLIER years only, newest first: a
// page never lists its own year or a later one as "past", so a 2026 edition
// cannot appear under a 2027 label as anything but a look-back. The /f/ page
// is an index into Past Festivals, never a copy of it, so only the summary
// travels, plus the date the newest official source was archived.
// When an edition's record was last checked against its official source, and
// how to say it. A Wayback capture is "archived"; an official_sources edition
// also counts a re-hosted graphic's publish date, which is not an archive
// date, so it says "latest source". historical.jsx's look-back header states
// the same rule; test-past-lookbacks.mjs states it a third time, on purpose,
// and holds the page and the app to it.
export function sourceDate(edition) {
  const pv = edition?.provenance || {};
  const ts = (pv.captures || []).map(c => c.captureTimestamp || c.pageCapture || c.imageCapture || (c.published || c.fetchedAt)?.replace(/-/g, ''))
    .filter(t => /^\d{8}/.test(t || '')).sort().pop();
  if (!ts) {
    // A 2026 edition kept from the app's live schedule: when that was read. Its
    // summary already names the source, so it has no label of its own.
    const at = pv.extractionMethod === 'live_dataset' ? pv.sources?.scheduleSource?.observedAt || '' : '';
    return /^\d{4}-\d{2}-\d{2}$/.test(at) ? { date: at, label: null } : null;
  }
  const latest = pv.extractionMethod === 'official_sources';
  // A lineup or timetable read elsewhere claims nothing here: the edition's own
  // page lists where it was read, under Sources (Jake, 2026-12-27).
  return { date: `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`,
    label: pv.unofficial ? (pv.source?.kind === 'festival_site' ? 'From the festival\'s own timetable' : null) : latest ? 'From official sources' : 'Official source archived' };
}

function emptyDaysOf(id, root) {
  const f = path.join(root, 'data', 'historical', 'ledger', `${id}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')).emptyDays || []).length : 0;
}

// Last year's own festival page, when it shows a stage layout this year's lacks.
// Read by the map answer and by the page's fingerprint, so both move together.
export function lastYearsMap(cfg, DS) {
  const was = DS[`${cfg.id.replace(/-\d{4}$/, '')}-${cfg.year - 1}`]?.config;
  return was && plateFor(was) ? was : null;
}

// The set hours of the last two years' editions: a page with no times of its own
// answers "first and last sets" from one of them, so a corrected hour moves it.
export function pastSetHours(id, root = ROOT) {
  const year = +(/-(\d{4})$/.exec(String(id)) || [])[1];
  return pastEditionsFor(id, root).filter(e => e.year >= year - 2 && !e.lineupOnly).map(e => {
    const file = path.join(root, 'data', 'historical', 'editions', `${e.id}.json`);
    const ed = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
    return [e.id, ed.rolloverHour ?? null, (ed.sets || []).map(x => [x.day, x.start, x.end])];
  });
}

export function pastEditionsFor(id, root = ROOT) {
  const idx = path.join(root, 'data', 'historical', 'index.json');
  if (!existsSync(idx)) return [];
  const m = /^(.*)-(\d{4})$/.exec(String(id));
  const base = m ? m[1] : String(id), year = m ? +m[2] : Infinity;
  return (JSON.parse(readFileSync(idx, 'utf8')).editions || [])
    .filter(e => e.festivalId === base && e.year < year)
    .map(e => {
      const lineupOnly = e.completeness === 'lineup_only';
      const file = path.join(root, 'data', 'historical', 'editions', `${e.id}.json`);
      const src = existsSync(file) ? sourceDate(JSON.parse(readFileSync(file, 'utf8'))) : null;
      return {
        id: e.id, name: e.name, year: e.year, lineupOnly,
        // Stages the official schedule had that are not imported (selected_stages).
        // Only such an edition adds the key, so every other page keeps its fp.
        ...(e.missingStages && { missingStages: e.missingStages }),
        // An unofficial lineup names its source; only such an edition adds the key.
        ...(e.unofficialSource && { unofficial: e.unofficialSource.name, ...(e.unofficialSource.kind === 'festival_site' && { ownSite: true }) }),
        // A 2026 edition kept from the app's own live schedule; only such an
        // edition adds the key.
        ...(e.liveSource && { liveSource: e.liveSource }),
        // Days the census dates but the source listed no acts for (the ledger's
        // emptyDays). Printing the listed days alone would pass a part of the
        // run off as all of it. Only such an edition adds the key.
        ...((n => n && { listedDays: { n: e.days?.length ?? 0, of: (e.days?.length ?? 0) + n } })(emptyDaysOf(e.id, root))),
        first: e.days?.[0]?.date ?? null, last: e.days?.[e.days.length - 1]?.date ?? null,
        stages: lineupOnly ? null : e.counts?.stages ?? null,
        artists: e.counts?.artists ?? null,
        // A lineup_only edition has no sets because none were archived, not
        // because the festival had none: it never says "0 sets".
        sets: lineupOnly ? null : e.counts?.sets ?? null,
        archived: src?.date ?? null, sourceLabel: src?.label ?? null,
      };
    })
    .sort((a, b) => b.year - a.year);
}

// The festival's other past years: the ones the photo scan's calendar
// (data/historical/scan-calendar.json, built from the census and supplement
// with sources) knows the dates and venue of, but whose lineup is not in the
// Past Festivals library yet. Each opens at the same ?tab=past&edition=<id>
// link, where the app shows its dates, venue and the user's photos from it
// (historical.jsx _HistCalendarYear) until the lineup lands under that id.
// Never a year the library already holds, nor the page's own year or later.
export function calendarYearsFor(id, root = ROOT) {
  const cal = path.join(root, 'data', 'historical', 'scan-calendar.json');
  const idx = path.join(root, 'data', 'historical', 'index.json');
  if (!existsSync(cal)) return [];
  const m = /^(.*)-(\d{4})$/.exec(String(id));
  const base = m ? m[1] : String(id), year = m ? +m[2] : Infinity;
  const held = new Set(existsSync(idx) ? (JSON.parse(readFileSync(idx, 'utf8')).editions || []).filter(e => e.festivalId === base).map(e => e.year) : []);
  return (JSON.parse(readFileSync(cal, 'utf8')).editions || [])
    .filter(e => e.festivalId === base && e.year < year && !held.has(e.year) && e.days?.length)
    .map(e => ({
      id: e.id, name: e.name, year: e.year, datesOnly: true,
      first: e.days[0].date, last: e.days[e.days.length - 1].date, venue: e.venue || null,
    }))
    .sort((a, b) => b.year - a.year);
}

// Every past year a festival page and the welcome page list: the library's
// editions and the calendar's dates-only years, newest first.
export function pastYearsFor(id, root = ROOT) {
  return [...pastEditionsFor(id, root), ...calendarYearsFor(id, root)].sort((a, b) => b.year - a.year);
}

// ── Index state ──────────────────────────────────────────────────────
// ONE rule decides whether a festival page asks search engines to index it,
// and the page's robots meta, sitemap.xml, llms.txt and the page test all
// read it, so they can never disagree.
//
// A page is indexable when it answers what a searcher came for:
//   1. it carries a lineup (any named act), or
//   2. it is a gated (not-yet-open) edition whose dates the festival's OWN
//      site published (officialEvent.website plus a dated observedAt read,
//      and a `dates` string with a real start day, so "Dates TBA" never
//      qualifies). "<festival> 2027 dates" is a real query, and the page
//      answers it from the official source.
// Jake, 2026-12-04: "each festival should have its own festival page that is
// indexed". Until then a dated preview also had to lead with a past edition's
// lineup, which left ten official-dated 2027 pages out of search. A page with
// no lineup and no official dates ("Dates TBA") still stays noindex and out
// of the sitemap: it has nothing true to answer yet.
export function pageIndexable(entry, ds, root = ROOT) {
  const cfg = entry && entry.config;
  if (!cfg) return false;
  if ((ds?.artists || []).some(a => a && a.name)) return true;
  if (entry.available) return false;
  const site = cfg.officialEvent;
  if (!(site && /^https:\/\//.test(String(site.website || '')) && /^\d{4}-\d{2}-\d{2}$/.test(String(site.observedAt || '')))) return false;
  return !!editionStart(cfg.dates);
}

const AMENITY_LABELS = {
  water: 'Water', toilet: 'Restrooms', med: 'Medical', food: 'Food', info: 'Info',
  charge: 'Charging', locker: 'Lockers', art: 'Art',
};

// The edition gate: hours count only when they quote the official page's own
// dated block (hours.dated, verbatim) and that block is for THIS edition: its
// first year is the edition's year and it names the edition's start day.
// Countdown's page still printed "December 31, 2025 + January 1" for the 2026
// edition; those hours were last year's and must never print.
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export function editionStart(dates) {
  const m = String(dates || '').match(/^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})\b[\s\S]*?\b(\d{4})\b/);
  return m && MON.includes(m[1].toLowerCase()) ? { mon: m[1].toLowerCase(), day: +m[2], year: +m[3] } : null;
}
export function hoursMatchEdition(h, dates) {
  const ed = editionStart(dates);
  if (!h || !h.dated || !ed) return false;
  const q = String(h.dated), year = (q.match(/\b(?:19|20)\d{2}\b/) || [])[0];
  const days = [...q.matchAll(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b/g)].filter(m => MON.includes(m[1].toLowerCase()));
  return +year === ed.year && days.some(m => m[1].toLowerCase() === ed.mon && +m[2] === ed.day);
}
export const editionHours = cfg => (cfg && hoursMatchEdition(cfg.hours, cfg.dates) ? cfg.hours : null);

// Organizer schedule links are separate from ingested scheduleSource data.
// The edition key prevents a rolling organizer URL from wiring other years.
export function officialScheduleLink(id) {
  return id === 'edc-thailand-2026'
    ? { url: 'https://thailand.edc.com/en/set-times/', observedAt: '2026-12-13' }
    : null;
}

// Amenity TYPES and counts, never positions: a list of what the app carries
// says nothing about where anything is, so it needs no verified geometry.
// Gated festivals are not in the app yet, so their pages list none.
export function amenitySummary(DS, id, available) {
  if (!available) return [];
  const counts = new Map();
  for (const a of (DS[id]?.amenities || [])) {
    const k = AMENITY_LABELS[a && a.type] || null;
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// The Plan-your-day hours line, from cfg.hours only (see gen-festival-pages).
const clock = hm => {
  const [h, m] = String(hm).split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
export function hoursLine(h) {
  if (!h || !h.url || !h.open) return '';
  const win = h.close ? `${clock(h.open)} – ${clock(h.close)}` : null;
  const main = h.label === 'Gates'
    ? `Gates open ${clock(h.open)}${h.close ? `, close ${clock(h.close)}` : ''}`
    : `${h.label} hours: ${win || `from ${clock(h.open)}`}`;
  return `${main}${h.daily ? ' each day' : ''}${h.musicStart ? `; music starts ${clock(h.musicStart)}` : ''}.`;
}

// ── Status chip ──────────────────────────────────────────────────────
// Upcoming / This weekend / Happening now / Past, from the printed dates
// ({ start, end }, YYYY-MM-DD) and the days the festival actually runs.
// Between two blocks of days (ACL's weekends, Summerfest's three runs) nothing
// is playing, so a gap day is never "live".
//
// `dayBuckets` is how many entries the festival's dayDates has. ONE bucket
// under printed dates that run longer means the day split is not published
// (III Points, Dreamstate, Countdown: every act sits in a single bucket dated
// the first day). That is an unpublished split, not a one-day festival: it
// runs every printed day. Read literally, the second day fell through to
// "This weekend" while the festival was on.
const _DAY_MS = 86400000;
// The date a festival is on, at its own venue: until 6 AM there it is still the
// night before. The UTC date called a US festival past at 4 PM on its last
// afternoon, and took its ticket links down with the music still to come. A
// festival with no time zone in its data yet reads as US West Coast, the last to
// finish: a page a few hours slow is better than one that ends a night early.
const NIGHT_ENDS_MS = 6 * 3600000;
export function festivalToday(cfg, nowMs = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: cfg?.tz || 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date(nowMs - NIGHT_ENDS_MS));
}
export function pageStatus(dates, eventDays, today, dayBuckets) {
  if (today > dates.end) return 'past';
  let days = eventDays.filter(d => d >= dates.start && d <= dates.end).sort();
  if (dayBuckets === 1 && days.length === 1 && dates.end > dates.start) {
    days = [];
    for (let t = Date.parse(dates.start); t <= Date.parse(dates.end); t += _DAY_MS) days.push(new Date(t).toISOString().slice(0, 10));
  }
  if (days.includes(today) || (!days.length && today >= dates.start)) return 'live';
  const next = days.find(d => d > today) || dates.start;
  // "This weekend" stays truthful twice over: the next festival day falls
  // inside the current week (this Sunday or earlier - a fixed N-day horizon
  // lies at the edge, calling next Friday "This weekend" on a Saturday; #726,
  // EDC Thailand on Dec 12 for Dec 18), AND that day is itself a weekend-ish
  // start. Thursday counts, the same call the Countdown NYE pin already makes;
  // a Monday-Wednesday start never reads "This weekend".
  const t = Date.parse(today), n = Date.parse(next);
  const sunday = t + ((7 - new Date(t).getUTCDay()) % 7) * _DAY_MS;
  const dow = new Date(n).getUTCDay();
  return n <= sunday && (dow === 0 || dow >= 4) ? 'soon' : 'upcoming';
}

// Official stage/day billings separate from timed app acts. A running order
// cannot become a synthetic set or a now-playing window.
export function stageProgrammingFor(id, root = ROOT) {
  if (id !== 'iii-points-2026') return null;
  const file = path.join(root, 'data', 'programming', `${id}.json`);
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
}

// ── A festival's story across its years ──────────────────────────────
// What the page's poster sections read: the year ribbon (every year from the
// first one on record to the page's own, with the census saying which years
// were canceled or skipped), the festival in numbers (acts per year), and the
// regulars (performers billed in the most years). Everything comes from the
// Past Festivals library (data/historical/editions) and the census
// (data/historical/census), never written by hand, and only years BEFORE the
// page's own, the same rule pastEditionsFor follows.
// An act and every performer it credits; `solo` is the one performer the act's
// own name stands for, when it is one act.
function libraryActs(e) {
  const credits = creditKeys(e);
  return (e.artists || []).map(a => {
    const own = a.performers?.length ? a.performers : a.key ? [a.key] : [];
    return { name: a.name, performers: credits.get(a.id), solo: own.length === 1 ? own[0] : null };
  });
}
const _editionsByFamily = new Map();
function libraryEditions(root) {
  if (_editionsByFamily.has(root)) return _editionsByFamily.get(root);
  const dir = path.join(root, 'data', 'historical', 'editions');
  const out = new Map();
  if (existsSync(dir)) for (const f of readdirSync(dir).filter(f => f.endsWith('.json')).sort()) {
    const e = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
    if (!e.festivalId || !Number.isInteger(e.year)) continue;
    if (!out.has(e.festivalId)) out.set(e.festivalId, []);
    out.get(e.festivalId).push({ id: e.id, year: e.year, acts: libraryActs(e) });
  }
  _editionsByFamily.set(root, out);
  return out;
}
const _census = new Map();
function censusRows(root) {
  if (_census.has(root)) return _census.get(root);
  const file = path.join(root, 'data', 'historical', 'census', 'coverage-2010-2026.tsv');
  const out = new Map();
  if (existsSync(file)) {
    const [head, ...rows] = readFileSync(file, 'utf8').split('\n').filter(Boolean);
    const cols = head.split('\t');
    for (const r of rows) {
      const v = Object.fromEntries(r.split('\t').map((x, i) => [cols[i], x]));
      if (!out.has(v.family)) out.set(v.family, new Map());
      out.get(v.family).set(+v.year, { lifecycle: v.lifecycle, evidence: /^https:\/\/[^\s"<>]+$/.test(v.evidence_url || '') ? v.evidence_url : null });
    }
  }
  _census.set(root, out);
  return out;
}
// Years the census says no edition happened. A year with a library edition
// is never one of these, whatever the census row says.
const GAP_LABEL = { canceled: 'Canceled', hiatus: 'No edition that year' };

// Ages, camping and a tickets page for an edition, read from the festival's
// own official site (data/festival-facts.json, each fact with the page that
// says it and the edition that page is about). Jake, 2026-12-05: "Yes,
// gather them" (2027 tickets, ages and camping). A fact the file lacks is
// absent, never guessed.
const _facts = new Map();
export function festivalFacts(id, root = ROOT) {
  if (!_facts.has(root)) {
    const f = path.join(root, 'data', 'festival-facts.json');
    _facts.set(root, existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { festivals: {} });
  }
  const all = _facts.get(root);
  const e = all.festivals?.[id];
  return e ? { checked: all.checked, ...e } : null;
}

// A ticket price or a sold-out notice read from the festival's own ticket
// page (festival-facts.json `offer`: pass, price, currency, fees,
// availability, the page it was read on and the day). Prices move with tiers,
// so a reading is shown only for OFFER_DAYS after the day it was read; after
// that the page drops back to the bare ticket link until someone reads the
// page again. Never a guessed or carried-forward price.
export const OFFER_DAYS = 14;
// The price as the page prints it ("$270.99", "€135", "ZAR 1,095").
export const offerPriceText = o => new Intl.NumberFormat('en-US', { style: 'currency', currency: o.currency, minimumFractionDigits: /\./.test(o.price) ? 2 : 0 }).format(Number(o.price));
export function offerIsCurrent(offer, today) {
  if (!offer || !/^\d{4}-\d{2}-\d{2}$/.test(offer.checked || '')) return false;
  const age = (Date.parse(today) - Date.parse(offer.checked)) / 864e5;
  return age >= 0 && age <= OFFER_DAYS;
}

export function festivalStory(id, root = ROOT) {
  const m = /^(.*)-(\d{4})$/.exec(String(id));
  const base = m ? m[1] : String(id), pageYear = m ? +m[2] : Infinity;
  const eds = (libraryEditions(root).get(base) || []).filter(e => e.year < pageYear).sort((a, b) => a.year - b.year);
  // Performer -> the years billed. A b2b counts for each performer in it.
  const per = new Map();
  for (const e of eds) for (const a of e.acts) for (const k of a.performers) {
    if (!per.has(k)) per.set(k, { key: k, name: null, years: new Set() });
    const p = per.get(k);
    if (a.solo === k && !p.name) p.name = a.name;
    p.years.add(e.year);
  }
  const regulars = [...per.values()].filter(p => p.years.size >= 2)
    .map(p => ({ key: p.key, name: p.name, years: [...p.years].sort((a, b) => a - b) }))
    .sort((a, b) => b.years.length - a.years.length || b.years[b.years.length - 1] - a.years[a.years.length - 1] || String(a.name || a.key).localeCompare(String(b.name || b.key)));
  const census = censusRows(root).get(base) || new Map();
  const held = new Set(eds.map(e => e.year));
  const gaps = [...census.entries()]
    .filter(([y, c]) => y < pageYear && !held.has(y) && GAP_LABEL[c.lifecycle])
    .map(([y, c]) => ({ year: y, label: GAP_LABEL[c.lifecycle], evidence: c.evidence }))
    .sort((a, b) => b.year - a.year);
  // The page's own year, when the library already holds it (a finished
  // edition's page): its lineup and set times open in Past Festivals.
  const own = (libraryEditions(root).get(base) || []).find(e => e.year === pageYear);
  return {
    ...(own && { own: { id: own.id, year: own.year, acts: own.acts.length } }),
    perYear: eds.map(e => ({ id: e.id, year: e.year, acts: e.acts.length })),
    performers: per.size,
    regulars: regulars.slice(0, 10),
    gaps,
  };
}
