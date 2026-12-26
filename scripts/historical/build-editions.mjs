#!/usr/bin/env node
// build-editions.mjs — source sheets + ledgers → immutable edition files.
//
//   node scripts/historical/build-editions.mjs [--check]
//
// Reads data/historical/sheets/<id>.tsv (the reviewed source sheet) and
// data/historical/ledger/<id>.json (where every row came from), and writes
// data/historical/editions/<id>.json. An edition with no set sheet is emitted
// as lineup_only only if a lineup sheet (sheets/<id>.lineup.tsv) exists;
// otherwise it is skipped and reported, never guessed. --check rebuilds in memory and fails if a checked-in
// edition file differs (so a hand edit to generated data cannot pass).
//
// These files live apart from data/festivals/ and _DATA_SETS on purpose: a
// historical edition can never become the active festival.

import "../../data/artist-key.js";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITIONS, dropReason, lineupDropReason, setDropReason, assertPublicationExclusions } from "./editions.mjs";
import { slug } from "./lib.mjs";
import { METHOD as UNOFFICIAL_METHOD, SCHEDULE_METHOD, sourceShort } from "./unofficial.mjs";
import { METHOD as LIVE_METHOD } from "./live-dataset.mjs";
import { writeHistory } from "./build-artist-history.mjs";
import { creditKeys, nightClosers, billOrder, headYears, headsNear, notAct } from "./night-closers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const H = p => join(ROOT, "data/historical", p);

export function readSheet(file) {
  const [head, ...lines] = readFileSync(file, "utf8").split("\n").filter(Boolean);
  const cols = head.split("\t");
  return lines.map(l => Object.fromEntries(l.split("\t").map((v, i) => [cols[i], v])));
}

// The key an artist keeps across editions: billing, case- and accent-folded.
// A B2B billing is one set but several performers; each gets its own key so a
// later solo slot joins their history. An unnamed partner (Orlando 2021's
// "DRINKURWATER B2B Special Guest") stays in the billing but is no performer.
// A renamed act files under its first name, as everywhere (data/artist-key.js);
// its id and name in an edition stay as that edition printed them.
export const artistKey = name => globalThis.PlurskyArtistKey.filedAs(slug(name));
export const performerKeys = name => name.split(/\s+(?:B2B|B3B)\s+/i).filter(p => !dropReason(p, "")).map(p => slug(p) && artistKey(p)).filter(Boolean);

// Printed rows the library does not keep (editions.mjs DROP_RULES/ACTIVITIES),
// with the reason, in sheet order. build writes them to ledger/<id>.json.
export const droppedRows = (rows, id) => rows.flatMap(r => {
  const why = setDropReason(id, r);
  return why ? [{ day: +r.day, stage: r.stage, start: r.start, end: r.end || null, billing: r.artist, ...why }] : [];
});

// A fan timetable can print every act in a house style ("Diplo (Moombahton/
// Electronic/Trap House)", Groove Cruise 2024). Each such billing is ruled in
// data/artists/overrides.json, citing the timetable itself: one act, a duo,
// a b2b (each artist credited) or an act with a guest. The artist is filed
// under the ruled name(s); the set keeps its printed billing. Only a ruling
// that cites this edition's own timetable is applied here.
const RULINGS = (() => {
  const f = join(ROOT, "data/artists/overrides.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")).billing || [] : [];
})();
// The ruled reading, written the way a lineup would print it.
export function ruledBilling(o) {
  const by = r => o.performers.filter(p => p.role === r).map(p => p.name);
  const roles = new Set(o.performers.map(p => p.role));
  if (o.performers.length === 1 && roles.has("performer")) return o.performers[0].name;
  if ([...roles].every(r => r === "b2b")) return by("b2b").join(" b2b ");
  if ([...roles].every(r => r === "performer" || r === "guest") && by("performer").length === 1) return [by("performer")[0], ...by("guest")].join(" w/ ");
  return null;
}
// The page a fan timetable's rows were recorded from, or null. Only a fan
// timetable (a press schedule is not one) and only a one-page one: a multipart
// timetable (Tomorrowland 2025's two weekends) does not say which page each
// row came from, so it files nothing by house style.
export function filingSource(source) {
  return source?.kind === "fan_timetable" && source.url && !(source.parts && source.parts.length) ? source.url : null;
}

// A ruling a fan timetable can back: no set tag, and a shape a lineup prints
// (one act, a b2b, or a performer with guests). The registry applies the same
// test, so both sides agree on what a fan page can rule.
export function fanFilable(o) {
  return !o.setTag && ruledBilling(o) !== null;
}

// The rulings a fan timetable files by house style, by printing: only those
// citing this edition's own page, in a shape a lineup prints.
export function houseStyleRulings(src, rulings = RULINGS) {
  const m = new Map();
  if (src) for (const o of rulings) if ([].concat(o.source).includes(src) && fanFilable(o)) m.set(o.printed, o);
  return m;
}
export function houseStyleNames(src, rulings = RULINGS) {
  return new Map([...houseStyleRulings(src, rulings)].map(([k, o]) => [k, ruledBilling(o)]));
}

// Who each billing credits, whatever order the rows came in. A ruled billing
// credits the ruling's own performers (host and guest each, as the registry
// does); any other row reads its name as printed. An act every row of which is
// ruled carries the ruling's credits. When a plain row prints the same name,
// the act keeps the plain reading and each ruled set carries its own
// `performers`: one act on the bill, each set credited as its source says.
export function settleCredits(artists, sets, ruledKeys) {
  for (const a of artists) {
    const mine = sets.filter(s => s.artistId === a.id), ruled = mine.filter(s => ruledKeys.has(s));
    if (!ruled.length) continue;
    if (ruled.length === mine.length) a.performers = ruled.map(s => ruledKeys.get(s)).sort((x, y) => x.join("+") < y.join("+") ? -1 : 1)[0];
    for (const s of ruled) if (ruledKeys.get(s).join("+") !== a.performers.join("+")) s.performers = ruledKeys.get(s);
  }
}

export function buildEdition(id, rows, ledger, rulings = RULINGS) {
  const ed = EDITIONS[id];
  const ruledBy = houseStyleRulings(ed.method === SCHEDULE_METHOD ? filingSource(ledger?.source) : null, rulings);
  const stages = [], artists = [], sets = [];
  const stageId = name => {
    let s = stages.find(x => x.name === name);
    if (!s) stages.push(s = { id: `${id}:${slug(name)}`, name });
    return s.id;
  };
  // One act, one artist, however a source cased it: Escape 2019's page prints
  // "NuKid" on Friday and its graphic "NUKID" on Saturday. The artist keeps
  // its first printing; a set printed differently keeps its own `billing`.
  // Its credits are settled after the last row (settleCredits), so they never
  // depend on which row came first.
  const artistId = name => {
    let a = artists.find(x => x.key === artistKey(name));
    if (!a) artists.push(a = { id: `${id}:${slug(name)}`, name, key: artistKey(name), performers: performerKeys(name) });
    return a;
  };
  const ruledKeys = new Map();   // set → the performers its ruling credits
  assertPublicationExclusions(id, rows);
  // A row the source files under the wrong stage (the registry's stageFixes,
  // each naming the report that has it right); the sheet keeps what it printed.
  for (const f of ed.stageFixes || []) {
    const hit = rows.filter(r => +r.day === f.day && r.start === f.start && r.artist === f.billing && r.stage === f.from);
    if (hit.length !== 1 || !f.why || !/^https:\/\//.test(f.report || "") || !rows.some(r => r.stage === f.to)) throw new Error(`${id}: the stage fix for ${f.billing} must match one printed row, name a stage the source prints, and cite its report`);
    rows = rows.map(r => r === hit[0] ? { ...r, stage: f.to } : r);
  }
  // A stage whose source prints one time per bill and repeats it for every
  // act on it (the registry's sharedBills): the acts that share a printed
  // start carry it as billStart, with no start of their own.
  const unconfirmedBill = (e, r) => (e.sharedBills?.stages || []).includes(r.stage) && (e.sharedBills.unconfirmed || []).some(u => u.day === +r.day && u.start === r.start);
  for (const u of ed.sharedBills?.unconfirmed || []) if (!u.why || !rows.some(r => unconfirmedBill({ sharedBills: { stages: ed.sharedBills.stages, unconfirmed: [u] } }, r))) throw new Error(`${id}: the unconfirmed bill on day ${u.day} at ${u.start} matches no printed row or has no why`);
  const billKey = r => `${r.day}|${r.stage}|${r.start}`, onBill = new Map();
  for (const r of rows) if (r.start && !setDropReason(id, r) && (ed.sharedBills?.stages || []).includes(r.stage)) onBill.set(billKey(r), (onBill.get(billKey(r)) || 0) + 1);
  for (const r of rows) {
    if (setDropReason(id, r)) continue;
    const day = +r.day, stage = stageId(r.stage);
    // An untimed day's sets (ACL 2017 W2) carry no start or end at all.
    // A billed act the timetable printed no time for (extract-unofficial-
    // lineup.mjs, billedWithoutTime) carries no start or end either, and says
    // it was billed only.
    const billedOnly = r.untimed === "1";
    if (billedOnly && (r.start || r.end || ed.method !== SCHEDULE_METHOD || !ed.billedWithoutTime)) throw new Error(`${id}: ${r.artist} is marked billed with no set time, which only an unofficial schedule with billedWithoutTime may carry, without a time`);
    const untimed = billedOnly || (ed.untimedDays || []).includes(day);
    if (untimed && (r.start || r.end)) throw new Error(`${id}: day ${day} is untimed but ${r.artist} carries ${r.start}-${r.end}`);
    const base = untimed ? { day, stageId: stage, start: null, end: null, ...(billedOnly && { billedOnly: true }) } : { day, stageId: stage, start: r.start, end: r.end || null };
    if (!untimed && onBill.get(billKey(r)) > 1) {
      if (r.end) throw new Error(`${id}: ${r.artist} is on a shared bill but has its own end ${r.end}`);
      base.start = null; base.billStart = r.start;
    }
    // Where other published schedules disagree on the bill or its time, or
    // name openers this source leaves out, the act carries no time at all.
    if (!untimed && unconfirmedBill(ed, r)) {
      if (r.end) throw new Error(`${id}: ${r.artist} is on an unconfirmed bill but has its own end ${r.end}`);
      base.start = null; delete base.billStart; base.timeUnconfirmed = true;
    } else if (base.billStart) { /* a shared bill: no open end of its own */ } else if (r.openEnd === "1") base.openEnd = true;
    // A billed-only act came from a separate lineup sheet, not the timetable,
    // so the timetable's rulings do not file it.
    const ruled = !billedOnly && ruledBy.get(r.artist) || null;
    const a = artistId(ruled ? ruledBilling(ruled) : r.artist);
    sets.push({ id: `${id}:d${day}:${slug(r.stage)}:${billedOnly ? "billed" : untimed ? "untimed" : r.start.replace(":", "")}:${slug(r.artist)}`, artistId: a.id, ...base, ...(a.name !== r.artist && { billing: r.artist }) });
    if (ruled) ruledKeys.set(sets[sets.length - 1], ruled.performers.map(p => artistKey(p.name)));
  }
  settleCredits(artists, sets, ruledKeys);
  const days = ed.dates.map(([date, weekday], i) => ({ day: i + 1, date, label: ed.dayLabels?.[i] || weekday,
    ...((ed.untimedDays || []).includes(i + 1) && { untimed: true }) }));
  // A live_dataset edition (live-dataset.mjs) names the live dataset it was
  // derived from, the hash of the derived rows, the dataset's own sources
  // and source notes verbatim, and every act left out for want of a time.
  // An unofficial schedule (unofficial.mjs) names its one source and the hash
  // of the text its sets were read from, as an unofficial lineup does.
  const provenance = ed.method === SCHEDULE_METHOD ? unofficialProvenance(ed, ledger) : ed.method === LIVE_METHOD ? {
    extractionMethod: ed.method,
    dataset: { registryId: ledger.registryId, file: ledger.file, sha256: ledger.rowsSha256 },
    sources: ledger.sources, sourceComments: ledger.sourceComments,
    captures: [{ page: "dataset", file: ledger.file, registryId: ledger.registryId, sha256: ledger.rowsSha256 }],
    ...(ledger.unconfirmed && { unconfirmed: ledger.unconfirmed.map(u => ({ day: u.day, stage: u.stage, billing: u.artist, why: u.why })) }),
  } : {
    extractionMethod: ed.method,
    official: ledger.official,
    captures: ed.method === "official_sources"
      ? ledger.days.flatMap(d => d.sources.map(s => s.kind === "page"
        ? { day: d.day, kind: "page", archivedUrl: s.archivedUrl, captureTimestamp: s.captureTimestamp, printed: s.printed, sha256: s.sha256, rows: s.rows,
            ...(s.firstSlot && { firstSlot: s.firstSlot }), ...(s.firstStart && { firstStart: s.firstStart }), ...(s.tabDate && { tabDate: s.tabDate }), ...(s.format === "govball-wp" && { format: s.format, dateFrom: s.dateFrom }), ...(s.format === "primavera-horarios" && { format: s.format, heading: s.heading, tabs: s.tabs }), ...(s.format === "primavera-completos" && { format: s.format, heading: s.heading, active: s.active, tabs: s.tabs }), ...(s.format === "insomniac-music" && { format: s.format, yearFrom: s.yearFrom, place: s.place }), ...(s.format === "tml-cms" && { format: s.format }), ...(s.format === "hard-wp" && { format: s.format, dateFrom: s.dateFrom }), ...(s.format === "lolla-cards" && { format: s.format }), ...(s.format === "dostuff-embed" && { format: s.format, run: s.run, embeddedBy: s.embeddedBy }), ...(s.format === "tml-drupal" && { format: s.format, titleDate: s.titleDate }), ...(s.format === "sonar-calendar" && { format: s.format, named: s.named, sessions: s.sessions }), ...(s.format === "sziget-days" && { format: s.format, tabs: s.tabs }), ...(s.format === "defqon-areas" && { format: s.format, named: s.named, areas: s.areas, ...(s.blocks && { blocks: s.blocks }) }), ...(s.format === "defqon-2016" && { format: s.format, named: s.named, ...(s.segments && { segments: s.segments }), ...(s.respelled && { respelled: s.respelled }) }), ...(s.format === "defqon-logos" && { format: s.format, named: s.named, ...(s.blocks && { blocks: s.blocks }), ...(s.untranslated && { untranslated: s.untranslated }), ...(s.endsDropped && { endsDropped: s.endsDropped }), ...(s.misprints && { misprints: s.misprints }) }),
            ...(s.format === "shambhala-webflow" && { format: s.format, weekday: s.weekday, published: s.published, datesFrom: { archivedUrl: s.datesFrom.archivedUrl, captureTimestamp: s.datesFrom.captureTimestamp, printed: s.datesFrom.printed, sha256: s.datesFrom.sha256 } }),
            ...(s.anchor && { meridiemFrom: { archivedUrl: s.anchor.archivedUrl, captureTimestamp: s.anchor.captureTimestamp, printed: s.anchor.printed, sha256: s.anchor.sha256 } }) }
        : { day: d.day, kind: "graphic", imageUrl: s.imageUrl, foundAt: s.foundAt, published: s.published, rehostedBy: s.rehostedBy,
            fetchedAt: s.fetchedAt, printed: s.printed, sha256: s.sha256, rows: s.rows, receipt: s.receipt, reviewManifest: `data/historical/review/${id}.json`,
            ...(s.stagesAs && { stagesAs: s.stagesAs }) }))
      : ledger.days.filter(d => !d.blocked).map(d => ed.method === "structured_html"
      ? { day: d.day, archivedUrl: d.archivedUrl, captureTimestamp: d.chosen, sha256: d.sha256 }
      : { day: d.day, pageArchivedUrl: d.pageArchivedUrl, pageCapture: d.pageCapture, imageArchivedUrl: d.imageArchivedUrl,
          imageCapture: d.imageCapture, sha256: d.sha256, reviewManifest: `data/historical/review/${id}.json` }),
    ...(ledger.notUsedGraphics && { notUsedGraphics: ledger.notUsedGraphics }),
    ...(ledger.cancelledDays && { cancelledDays: ledger.cancelledDays }),
  };
  return {
    id, festivalId: ed.festivalId, name: ed.name, year: ed.year, timezone: ed.timezone, rolloverHour: ed.rolloverHour,
    // An edition whose official schedule had stages we have not imported says
    // so (coverage.missing, from the registry) instead of claiming every stage.
    completeness: !sets.length ? "lineup_only" : ed.coverage ? "selected_stages" : "complete_schedule",
    ...(sets.length && ed.coverage && { coverage: ed.coverage }),
    // An unofficial source that leaves some of the festival out says what.
    ...(ed.partial && { partial: ed.partial }),
    // A canceled edition keeps every row it printed and says why it never ran.
    ...(ed.status && { status: ed.status, canceled: ed.canceled }),
    days, stages, artists, sets, provenance,
    // Dated notes the schedule needs to be read right (a cancelled day, a
    // weekend whose times the archive cannot confirm), each with its source.
    ...(ed.notes && { notes: ed.notes }),
  };
}

// An unofficial source (unofficial.mjs): no official page, the source itself
// named, and the one text the lineup or schedule was read from.
function unofficialProvenance(ed, ledger) {
  // A billed act the registry excludes from publication (it never played) is
  // not listed, so the note does not count it.
  const billed = (ledger.billedWithoutTime?.acts || []).filter(a => !(ed.publicationExclusions?.sets || []).some(s => s.start === "" && s.day === a.day && s.billing === a.billing));
  return { extractionMethod: ed.method, unofficial: true, source: ledger.source,
    // One capture per page the timetable was read from (a weekend each).
    captures: [ledger.source, ...(ledger.source.parts || [])].map(s => ({ page: ed.method === SCHEDULE_METHOD ? "schedule" : "lineup", url: s.url, fetchedAt: s.fetchedAt, sha256: s.sha256 })),
    // A day the festival cancelled: left out of `days`, its billings dropped.
    ...(ledger.cancelledDays && { cancelledDays: ledger.cancelledDays.map(c => ({ date: c.date, weekday: c.weekday, reason: c.reason, quote: c.quote, source: c.source, dropped: c.dropped })) }),
    // Acts the edition's own lineup billed that the timetable printed no time
    // for: kept with no time, the lineup's source named beside the timetable's.
    ...(ledger.billedWithoutTime && { billedWithoutTime: { lineupSource: ledger.billedWithoutTime.lineup.source, acts: billed.length, ...(billed.some(a => a.stage) && { onStage: billed.filter(a => a.stage).length }) } }) };
}

// A lineup sheet (extract-insomniac-lineup.mjs: one row per billing and
// appearance) → a lineup_only edition. Each artist carries the day and stage
// its official lineup page printed, where it printed them; there are no sets
// and no times, because none were archived.
export function buildLineupEdition(id, rows, ledger) {
  const ed = EDITIONS[id];
  const stages = [], artists = [];
  for (const r of rows) {
    if (lineupDropReason(r.artist, r.stage)) continue;
    let a = artists.find(x => x.name === r.artist);
    if (!a) artists.push(a = { id: `${id}:${slug(r.artist)}`, name: r.artist, key: artistKey(r.artist), performers: performerKeys(r.artist), appearances: [] });
    let stageId;
    if (r.stage) {
      let s = stages.find(x => x.name === r.stage);
      if (!s) stages.push(s = { id: `${id}:${slug(r.stage)}`, name: r.stage });
      stageId = s.id;
    }
    const day = +r.day || undefined;
    if (day || stageId) a.appearances.push({ ...(day ? { day } : {}), ...(stageId ? { stageId } : {}) });
  }
  // Stages in the order the page's By Stage tab printed them, not the order
  // their first billing happens to appear in the alphabetical sheet.
  const order = ledger.stageOrder || [];
  stages.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  return {
    id, festivalId: ed.festivalId, name: ed.name, year: ed.year, timezone: ed.timezone, rolloverHour: ed.rolloverHour,
    completeness: "lineup_only",
    // The page printed no days, so no artist carries one (validate.mjs).
    ...(ed.undated && { undated: true }),
    days: ed.dates.map(([date, weekday], i) => ({ day: i + 1, date, label: ed.dayLabels?.[i] || weekday })),
    stages, artists, sets: [],
    provenance: ed.method === UNOFFICIAL_METHOD ? unofficialProvenance(ed, ledger)
      : { extractionMethod: ed.method, official: ledger.official,
        captures: [{ page: "lineup", archivedUrl: ledger.archivedUrl, captureTimestamp: ledger.chosen, sha256: ledger.sha256 }] },
    ...(ed.notes && { notes: ed.notes }),
  };
}

// Printed lineup rows the library does not keep, with the reason.
export const droppedLineupRows = rows => rows.flatMap(r => {
  const why = lineupDropReason(r.artist, r.stage);
  return why ? [{ day: +r.day || null, stage: r.stage || null, billing: r.artist, ...why }] : [];
});

// The library's table of contents: what the Past Festivals list needs to draw
// every edition row without fetching every edition file. Generated, and
// --check fails on drift like the editions themselves.
// An edition that never ran (status "canceled") is not listed: its file and
// rows are kept as evidence, but nothing the app or the artist registry reads
// treats it as a festival that happened.
export const listedEdition = e => e.status !== "canceled";

// The site a live_dataset edition's schedule was read from ("aclfestival.com"),
// and whether it was the festival's own.
export function liveSourceOf(pv) {
  const s = pv?.sources?.scheduleSource || {};
  let site = "";
  try { site = new URL(s.url).hostname.replace(/^www\./, ""); } catch {}
  return { official: s.official === true, site };
}

// A tile's top line in the Past Festivals grid: up to three solo acts,
// headline slots first (night-closers.mjs: headline-length closing sets, main
// stage first), then most booked across the whole archive, ties by
// years at this festival, then name — the same order as the top of the year
// poster's bill (_histBill in historical.jsx), so the tile and its cover agree.
export function topActs(editions) {
  const keysOf = a => (a.performers && a.performers.length ? a.performers : a.key ? [a.key] : []);
  const total = new Map(), here = new Map();      // performer key → editions listing it; festivalId|key → years
  for (const e of editions.filter(listedEdition)) {
    const fid = e.festivalId || e.id.replace(/-\d{4}$/, "");
    const seen = new Set();
    for (const ks of creditKeys(e).values()) for (const k of ks) seen.add(k);
    for (const k of seen) {
      total.set(k, (total.get(k) || 0) + 1);
      const hk = `${fid}|${k}`;
      if (!here.has(hk)) here.set(hk, new Set());
      here.get(hk).add(e.year);
    }
  }
  const out = new Map(), heads = headYears(editions);
  for (const e of editions.filter(listedEdition)) {
    const fid = e.festivalId || e.id.replace(/-\d{4}$/, "");
    const closers = nightClosers(e), lineupOnly = e.completeness === "lineup_only";
    const ranked = (e.artists || []).filter(a => keysOf(a).length === 1 && !notAct(a.name)).map(a => {
      const k = keysOf(a)[0], c = closers.get(a.id);
      return { name: a.name, head: c && c.head ? 1 : 0, stage: c ? c.stage : 0, h: lineupOnly ? headsNear(heads.get(k), e.year) : 0, n: total.get(k) || 0, here: (here.get(`${fid}|${k}`) || new Set()).size };
    }).filter(x => x.n > 0).sort(billOrder);
    out.set(e.id, ranked.slice(0, 3).map(x => x.name));
  }
  return out;
}

export function editionIndex(editions) {
  const top = topActs(editions);
  return {
    editions: editions.filter(listedEdition).map(e => ({
      id: e.id, festivalId: e.festivalId, festivalName: e.name.replace(/\s+\d{4}$/, ""), name: e.name, year: e.year,
      timezone: e.timezone, completeness: e.completeness,
      ...(e.coverage && { missingStages: e.coverage.missing.map(m => ({ stage: m.stage, when: m.when })) }),
      // An unofficial lineup names its source in the list, not only inside.
      ...(e.provenance?.unofficial && { unofficialSource: { kind: e.provenance.source.kind, name: sourceShort(e.provenance.source), scope: e.provenance.source.scope } }),
      // A 2026 edition kept from the app's own live schedule says so in the
      // list, and whether that schedule came from the festival's own pages.
      ...(e.provenance?.extractionMethod === "live_dataset" && { liveSource: liveSourceOf(e.provenance) }),
      days: e.days.map(d => ({ day: d.day, date: d.date, label: d.label })),
      // A billed act with no set time (billedOnly) is counted apart: it is
      // not a set, and its "No set time found" heading is not a stage.
      counts: { stages: e.stages.filter(st => { const on = e.sets.filter(x => x.stageId === st.id); return !on.length || !on.every(x => x.billedOnly); }).length, artists: e.artists.length, sets: e.sets.filter(x => !x.billedOnly).length,
        ...(e.sets.some(x => x.billedOnly) && { billedOnly: e.sets.filter(x => x.billedOnly).length }) },
      ...(top.get(e.id)?.length && { top: top.get(e.id) }),
    })).sort((a, b) => a.festivalName.localeCompare(b.festivalName) || b.year - a.year),
  };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const check = process.argv.includes("--check");
  let bad = 0;
  const built = [];
  mkdirSync(H("editions"), { recursive: true });
  for (const id of Object.keys(EDITIONS)) {
    const sheet = H(`sheets/${id}.tsv`), lineupSheet = H(`sheets/${id}.lineup.tsv`), led = H(`ledger/${id}.json`);
    const lineup = !existsSync(sheet) && existsSync(lineupSheet);
    if ((!existsSync(sheet) && !lineup) || !existsSync(led)) { console.log(`  · ${id}: no reviewed sheet yet — not emitted`); continue; }
    const rows = readSheet(lineup ? lineupSheet : sheet), ledger = JSON.parse(readFileSync(led, "utf8"));
    const edition = lineup ? buildLineupEdition(id, rows, ledger) : buildEdition(id, rows, ledger);
    built.push(edition);
    const out = JSON.stringify(edition, null, 1) + "\n";
    const ledOut = JSON.stringify({ ...ledger, dropped: lineup ? droppedLineupRows(rows) : droppedRows(rows, id) }, null, 2) + "\n";
    const file = H(`editions/${id}.json`);
    if (check) {
      const same = existsSync(file) && readFileSync(file, "utf8") === out;
      if (!same) { bad++; console.error(`  ✗ ${id}: editions/${id}.json is not what its sheet builds — rerun build-editions.mjs`); }
      else console.log(`  ✓ ${id}: generated file matches its sheet`);
      if (readFileSync(led, "utf8") !== ledOut) { bad++; console.error(`  ✗ ${id}: ledger/${id}.json does not record exactly the rows the build drops — rerun build-editions.mjs`); }
    } else {
      writeFileSync(file, out);
      writeFileSync(led, ledOut);
      const e = JSON.parse(out), d = JSON.parse(ledOut).dropped;
      console.log(`  ✓ ${id}: ${e.completeness} · ${e.days.length} days · ${e.stages.length} stages · ${e.artists.length} artists · ${e.sets.length} sets · ${d.length} dropped · ${out.length} B`);
    }
  }
  const idx = JSON.stringify(editionIndex(built), null, 1) + "\n", idxFile = H("index.json");
  if (check) {
    if (!existsSync(idxFile) || readFileSync(idxFile, "utf8") !== idx) { bad++; console.error("  ✗ index.json is not what the editions build — rerun build-editions.mjs"); }
    else console.log(`  ✓ index.json matches ${built.length} editions`);
  } else { writeFileSync(idxFile, idx); console.log(`  ✓ index.json: ${built.length} editions · ${idx.length} B`); }
  // The per-festival artist history (Also here, the poster bill) reads the
  // edition files just written, so it can never fall behind a new year.
  bad += writeHistory({ check });
  process.exit(bad ? 1 : 0);
}
