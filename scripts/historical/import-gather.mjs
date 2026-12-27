#!/usr/bin/env node
// import-gather.mjs — a reviewed gather edition (official_sources) into the
// repo's source sheet, ledger and visual-review manifest.
//
//   node scripts/historical/import-gather.mjs <edition-id> <gather-dir>
//
// <gather-dir> is the research folder for one edition, kept outside the
// repo. It holds:
//   sheet.tsv      one row per printed set: day, date, stage, start, end,
//                  artist, source_kind, source_ref, note
//   receipts.json  the edition's sources, each with its receipt:
//     page    { kind, match, url, captureTimestamp, printed: {day: tab} }
//             re-read here through wayback.mjs and re-parsed with the
//             Insomniac parser; the rows must equal the sheet's, row for row.
//             format "day-tabs": one page prints every day (Dreamstate 2016)
//     graphic { kind, match, file, imageUrl, foundAt, published, rehostedBy,
//               fetchedAt, printed: {day: header}, stageAs?, when?, review }
//             the local file's sha256 is what the ledger and review record.
//             Its receipt is a Wayback capture of `foundAt` that cites the
//             image (citeToken); the earliest such capture is recorded
//   plus `exclude` (note patterns for printed rows that are not the
//   edition's, e.g. a pre-event slot the final page re-filled),
//   `notUsedGraphics` ([{cites, reason}]: a set-times graphic a receipt page
//   shows that is not the edition's, e.g. an after-party's) and `reviewedAt`.
//
// Every sheet row must belong to exactly one source. Nothing is fetched from
// a non-Wayback host and no image enters the repo: only public URLs, hashes
// and counts. Local file names and folder paths stay in the gather folder.

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITIONS, PROGRAMME } from "./editions.mjs";
import { fetchCapture, listCaptures } from "./wayback.mjs";
import { citeToken, postSlides, setTimesGraphics, sameGraphic, receiptGaps } from "./lib.mjs";
import { parseDay } from "../fetch-insomniac-settimes.mjs";
import { sheetRow } from "./extract-insomniac.mjs";
import { readSheet } from "./build-editions.mjs";
import { parseAclSchedule } from "./acl-schedule.mjs";
import { parseTomorrowland } from "./tml-schedule.mjs";
import { parseElectricForest } from "./ef-schedule.mjs";
import { parseCoachella, parseCoachellaData, parseCoachella2012 } from "./coachella-lineup.mjs";
import { parseShambhala } from "./shambhala-schedule.mjs";
import { parseDoStuff, parseDoStuffBand, timeDay } from "./dostuff-schedule.mjs";
import { parseMyScheduler, restoreSets } from "./myscheduler-schedule.mjs";
import { parseEfScheduler } from "./ef-scheduler-schedule.mjs";
import { parseGovBallWp } from "./govball-wp-schedule.mjs";
import { parsePrimaveraHorarios } from "./primavera-horarios-schedule.mjs";
import { parsePrimaveraCompletos } from "./primavera-completos-schedule.mjs";
import { parseInsomniacMusic } from "./insomniac-music-schedule.mjs";
import { parseTmlCms } from "./tml-cms-schedule.mjs";
import { parseDoStuffEmbed, embedPageOk, pageLoadsScript, scriptSetsSrc, EMBED_PAGES } from "./dostuff-embed-schedule.mjs";
import { parseHardWp } from "./hard-wp-schedule.mjs";
import { parseLollaLineup } from "./lolla-lineup.mjs";
import { parseTmlDrupal } from "./tml-drupal-schedule.mjs";
import { parseShambhalaWebflow, readDatesPost } from "./shambhala-webflow-schedule.mjs";
import { parseSonarSchedule } from "./sonar-schedule.mjs";
import { parseSzigetDays } from "./sziget-days-schedule.mjs";
import { parseDefqonAreas } from "./defqon-schedule.mjs";
import { parseDefqonLogos } from "./defqon-logos-schedule.mjs";
import { parseDefqon2016 } from "./defqon-2016-schedule.mjs";

const WEEKDAY_OF = date => ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"][new Date(date + "T12:00:00Z").getUTCDay()];

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const sha256 = buf => createHash("sha256").update(buf).digest("hex");
// Pages that print a set with a start and no end: Electric Forest's grid
// ("2:15am - Close"), Coachella's lineup cards and 2012 overlays (no end
// times at all), Coachella 2017's lineup data (a few sets without an end) and
// Shambhala's schedule tables (a start under each block, no end), Governors
// Ball 2011's "???", Primavera Sound's start-only blocks ("(03:00)") and
// Sziget's day programme (a start on each set, no end).
const OPEN_END_FORMATS = new Set(["ef-grid", "coachella-cards", "coachella-data", "coachella-overlays", "shambhala-table", "govball-wp", "primavera-horarios", "primavera-completos", "sziget-days", "defqon-logos"]);

const rowKey = r => [r.day, r.stage, r.start, r.end, r.artist].join("|");

// The public review label: who checked the pixels and how, never a session.
export const REVIEWER = "Plursky history review (Claude Plur): Vision OCR cross-check and by-eye reading on 2x crops";

// The earliest Wayback capture of the page a graphic was found on that cites
// the graphic: the proof that the re-host's page carried this image.
// Wayback holds no Instagram post, so an Instagram slide's receipt is the
// post's logged-out embed, read once and kept in the gather folder
// (`receiptCopy`, read on `receiptReadAt`).
async function receiptFor(s, dir) {
  const token = citeToken(s.imageUrl);
  if (new URL(s.imageUrl).hostname.endsWith("cdninstagram.com")) {
    const buf = readFileSync(join(dir, s.receiptCopy));
    if (!buf.toString("utf8").includes(token)) throw new Error(`${s.foundAt}: the post's embed does not cite ${token}`);
    // Every slide of the post, so the edition is held to all of them.
    const slides = postSlides(buf.toString("utf8"));
    if (!slides) throw new Error(`${s.foundAt}: the post's embed shows neither a carousel nor a single image`);
    if (!slides.includes(token)) throw new Error(`${s.foundAt}: cites ${token}, but it is not one of the post's slides (${slides.join(", ")})`);
    return { url: `${s.foundAt}embed/captioned/`, fetchedAt: s.receiptReadAt, sha256: sha256(buf), cites: token, setTimesGraphics: slides };
  }
  for (const c of await listCaptures(s.foundAt, "2010", "2026")) {
    const cap = await fetchCapture(c.timestamp, s.foundAt);
    if (!cap.text.includes(token)) continue;
    const receipt = { archivedUrl: cap.archivedUrl, captureTimestamp: cap.captureTimestamp, sha256: cap.sha256, cites: token };
    // An EDM Identity post also records every set-times graphic it shows, so
    // the edition can be held to all of them, not just the one cited here.
    if (new URL(s.foundAt).hostname === "edmidentity.com") {
      const shown = setTimesGraphics(cap.text);
      if (!shown) throw new Error(`${cap.archivedUrl}: no article body found to list its set-times graphics`);
      if (!shown.some(t => sameGraphic(t, token))) throw new Error(`${cap.archivedUrl}: cites ${token}, but not among the set-times graphics it shows (${shown.join(", ") || "none"})`);
      receipt.setTimesGraphics = shown;
    }
    return receipt;
  }
  throw new Error(`${s.foundAt}: no archived capture cites ${token}`);
}

// The same stage printed two ways: case, spacing and a leading "The" aside
// ("The Rose Garden" / "Rose Garden", "Garden of madness" / "Garden of Madness").
export const stageFold = x => String(x).replace(/^the\s+/i, "").replace(/\s+/g, "").toLowerCase();

// stageAs: a string renames every row of a source (a separately printed
// section); a map carries a graphic's styled stage name onto the edition's
// other printing, only where the two differ by case and spacing alone
// (Orlando 2023's "kineticFIELD" graphic beside its "Kinetic Field" pages).
export function stageFor(s, printed) {
  if (typeof s.stageAs === "string") return s.stageAs;
  const as = s.stageAs?.[printed];
  if (!as) return printed;
  if (stageFold(as) !== stageFold(printed)) throw new Error(`stageAs "${printed}" → "${as}" is not the same name: only case, spacing and a leading "The" may differ`);
  return as;
}

// The day a set-times capture shows is its active day tab. The page's
// _siteTranslations carry other years' dates (Orlando 2024's Feb 2025
// captures print 2025's), so only the tab counts.
export const activeTab = html => /class="[^"]*button-blocks--active[^"]*"[^>]*>([^<]+)</.exec(html)?.[1].trim();

// Dreamstate's 2016 theme prints every day on one page: a tab pane per day,
// a header naming the stages in order, then one ds-stage column per stage.
// Each pane comes back under its own tab label, with ranges as printed.
const plain = s => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&#8217;/g, "'").replace(/\s+/g, " ").trim();
export function parseDayTabs(html) {
  // Pane ids are snake case on Dreamstate 2016 ("friday_november_25") and
  // camel case on Countdown 2015 ("ThursdayDecember31").
  const labels = new Map([...html.matchAll(/<li id="day_([A-Za-z0-9_]+)"[^>]*>([^<]+)</g)].map(m => [m[1], plain(m[2])]));
  const panes = [...html.matchAll(/<div role="tabpanel" class="tab-pane[^"]*" id="([A-Za-z0-9_]+)">/g)];
  return panes.map((p, i) => {
    const seg = html.slice(p.index, panes[i + 1]?.index ?? html.length);
    const stages = [...seg.matchAll(/<div(?: [a-z-]+="[^"]*")* class="stg(?: [^"]*)?"[^>]*>([^<]*)<\/div>/g)].map(m => plain(m[1]));
    const cols = seg.split(/<div class="ds-stage[ "]/).slice(1);
    if (cols.length !== stages.length) throw new Error(`pane ${p[1]}: ${stages.length} stage headers, ${cols.length} stage columns`);
    const sets = cols.flatMap((c, j) => [...c.matchAll(/<strong class="ds-event-title">([\s\S]*?)<\/strong>\s*<span class="ds-time-range">([\s\S]*?)<\/span>/g)]
      .map(m => ({ stage: stages[j], artist: plain(m[1]), printed: plain(m[2]) })));
    return { tab: labels.get(p[1]), sets };
  });
}

export async function importGather(id, dir) {
  const ed = EDITIONS[id];
  if (!ed || ed.method !== "official_sources") throw new Error(`${id} is not an official_sources edition`);
  const rc = JSON.parse(readFileSync(join(dir, "receipts.json"), "utf8"));
  if (rc.id !== id) throw new Error(`receipts.json is for ${rc.id}, not ${id}`);
  const rows = readSheet(join(dir, "sheet.tsv"));
  const excluded = [], bySource = new Map(rc.sources.map((s, i) => [i, []]));

  for (const r of rows) {
    const ex = (rc.exclude || []).find(x => new RegExp(x.note).test(r.note || ""));
    // A row of a cancelled day (ACL 2013's flooded Sunday) is not a day of the
    // edition: it must be excluded as cancelled, and is recorded by its date.
    if ((ed.cancelledDays || []).some(c => c.date === r.date)) {
      // (A row an earlier capture printed and the final page replaced stays
      // excluded as superseded; only the final page's blocks are "cancelled".)
      if (!ex) throw new Error(`row ${r.artist}: ${r.date} is a cancelled day, but the row is not excluded`);
      excluded.push({ date: r.date, stage: r.stage, start: r.start, end: r.end, billing: r.artist, reason: ex.reason, ...(ex.canceled && { canceled: true }) });
      continue;
    }
    // A row the page printed under a day that is not one of the edition's
    // (Tomorrowland's Thursday "The Gathering", before the festival's
    // Friday): excluded as off-day, recorded by its date, and the page must
    // print it there (checked against the page below).
    if (!ed.dates.some(([d]) => d === r.date)) {
      if (!ex?.offDay || r.day) throw new Error(`row ${r.artist}: ${r.date} is not a day of ${id}, and the row is not an excluded off-day row with no day`);
      excluded.push({ date: r.date, stage: r.stage, start: r.start, end: r.end, billing: r.artist, reason: ex.reason, offDay: true });
      continue;
    }
    const date = ed.dates[+r.day - 1]?.[0];
    if (r.date !== date) throw new Error(`row ${r.artist}: day ${r.day} is ${r.date}, the edition says ${date}`);
    if (ex) { excluded.push({ day: +r.day, stage: r.stage, start: r.start, end: r.end, billing: r.artist, reason: ex.reason, ...(ex.canceled && { canceled: true }), ...(ex.duplicate && { duplicate: true }), ...(ex.repeat && { repeat: true }), ...(ex.untimed && { untimed: true }), ...(ex.misprint && { misprint: true }), ...(ex.incomplete && { incomplete: true }), ...(ex.comedy && { comedy: true }), ...(ex.food && { food: true }), ...(ex.programme && { programme: true }), ...(ex.overlay && { overlay: true }), ...(ex.moved && { moved: true }) }); continue; }
    const hits = rc.sources.map((s, i) => [s, i]).filter(([s]) => (r.source_ref || "").includes(s.match)
      && (!s.when?.stage || new RegExp(s.when.stage).test(r.stage)) && (!s.when?.stageNot || !new RegExp(s.when.stageNot).test(r.stage)));
    if (hits.length !== 1) throw new Error(`row d${r.day} ${r.stage} ${r.start} ${r.artist}: ${hits.length} sources match its source_ref`);
    const [s, i] = hits[0];
    // Only a day the edition registry marks untimed may carry blank times.
    // An open end (openEnd 1: a start and no end) only where the source's
    // own page prints one ("2:15am - Close"), checked against the page below.
    const open = r.openEnd === "1";
    if (open && (!r.start || r.end || !OPEN_END_FORMATS.has(s.format))) throw new Error(`row ${r.artist}: openEnd needs a start, a blank end and a page that prints open ends`);
    if ((!r.start || (!r.end && !open)) && !(ed.untimedDays || []).includes(+r.day)) throw new Error(`row ${r.artist}: blank time`);
    bySource.get(i).push({ day: +r.day, stage: stageFor(s, r.stage), start: r.start, end: r.end, artist: r.artist, ...(open && { openEnd: "1" }), source: s.match, note: r.note || "" });
  }

  const ledgerDays = ed.dates.map(([date], i) => ({ day: i + 1, date, sources: [] }));
  const cancelledLedger = [], offDayLedger = [], unscheduledLedger = [];
  const reviewDays = [], out = [];
  for (const [i, s] of rc.sources.entries()) {
    const got = bySource.get(i);
    const days = [...new Set(got.map(r => r.day))].sort();
    if (!days.length) throw new Error(`source ${s.match} contributes no rows`);
    if (s.kind === "page") {
      const cap = await fetchCapture(s.captureTimestamp, s.url);
      if (cap.captureTimestamp !== s.captureTimestamp) throw new Error(`${s.url}: Wayback served ${cap.captureTimestamp}, not ${s.captureTimestamp}`);
      const agree = (day, parsed) => {
        const mine = got.filter(r => r.day === day);
        // An untimed day lists an act once per stage: a second set by the same
        // act on the same stage is an excluded repeat, and the sheet must
        // exclude exactly the page's second and later sets, one for one.
        if ((ed.untimedDays || []).includes(day)) {
          const seen = new Set(), later = [];
          parsed = parsed.filter(x => { const k = `${x.stage}|${x.artist}`; if (!seen.has(k)) { seen.add(k); return true; } later.push(x); return false; });
          const k = x => [x.stage, x.start, x.artist ?? x.billing].join("|");
          const pageRep = later.map(k).sort().join("\n"), sheetRep = excluded.filter(x => x.day === day && x.repeat).map(k).sort().join("\n");
          if (pageRep !== sheetRep) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${later.length} repeat set(s) on an untimed day, the sheet excludes others\n  page: ${pageRep}\n  sheet: ${sheetRep}`);
        } else if (excluded.some(x => x.day === day && x.repeat)) throw new Error(`day ${day}: a repeat set is excluded, but the day is timed`);
        const want = mine.map(rowKey).sort(), have = parsed.map(x => ({ day, ...sheetRow(day, x) })).map(rowKey).sort();
        const missing = want.filter(k => !have.includes(k)), extra = have.filter(k => !want.includes(k));
        if (missing.length || extra.length) throw new Error(`${s.url} @${s.captureTimestamp}: the archived page and the reviewed sheet disagree\n  sheet only: ${missing.join("\n  ")}\n  page only: ${extra.join("\n  ")}`);
        ledgerDays[day - 1].sources.push({ kind: "page", url: s.url, archivedUrl: cap.archivedUrl, captureTimestamp: cap.captureTimestamp,
          printed: s.printed[day], sha256: cap.sha256, bytes: cap.bytes, rows: mine.length, ...(s.format && { format: s.format }),
          // A capture the research relay filed (wayback.mjs with
          // PLURSKY_WAYBACK_RELAY=1) names the relay that fetched it.
          ...(cap.via && { relayedVia: cap.via }) });
      };
      if (s.format === "acl-grid") {
        // One page per weekend: every day it prints is cited, each read off
        // its own hour axis (acl-schedule.mjs). A cancelled block (2014's
        // "*canceled*") is not a set: it must be a sheet row excluded as
        // cancelled, one for one.
        const page = parseAclSchedule(cap.text);
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const key = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        // A cancelled day the page still prints: the page must print the
        // cancellation banner, and every block of it is a cancelled sheet row.
        for (const c of ed.cancelledDays || []) {
          const d = page.days.find(x => x.date === c.date);
          if (!d) continue;
          if (!cap.text.includes(c.banner)) throw new Error(`${s.url} @${s.captureTimestamp}: prints cancelled day ${c.date} without the banner "${c.banner}"`);
          const blocks = d.sets.map(key).sort(), ex = excluded.filter(x => x.date === c.date && x.canceled).map(key).sort();
          if (blocks.join("\n") !== ex.join("\n")) throw new Error(`${s.url} @${s.captureTimestamp}: cancelled day ${c.date} prints ${blocks.length} block(s), the sheet excludes ${ex.length}`);
          cancelledLedger.push({ date: c.date, banner: c.banner, archivedUrl: cap.archivedUrl, captureTimestamp: cap.captureTimestamp, blocks: blocks.length });
        }
        page.days = page.days.filter(d => !(ed.cancelledDays || []).some(c => c.date === d.date));
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date), tab = page.tabs.find(t => t.date === d.date);
          if (tab?.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day}'s tab prints "${tab?.label}", the receipt says "${s.printed[day]}"`);
          // A day the page itself cannot read (a misprinted range on it, as on
          // Lollapalooza 2013's Saturday) ships untimed, and only when the
          // edition registry says so; the misprints are kept in the ledger.
          if (!d.timed && !(ed.untimedDays || []).includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} cannot be read off its hour axis, and the edition does not list it as untimed`);
          // A block printed twice (once off the axis) is one set: the sheet
          // must exclude its second row as a duplicate, one for one.
          const dupKey = x => [x.stage, x.artist ?? x.billing].join("|");
          const dups = d.duplicates.map(dupKey).sort(), dupRows = excluded.filter(x => x.day === day && x.duplicate).map(dupKey).sort();
          if (dups.join("\n") !== dupRows.join("\n")) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${dups.length} duplicate off-axis block(s) (${d.duplicates.map(x => `${x.artist} ${x.printed}`).join(", ")}), the sheet excludes ${dupRows.length} as duplicates`);
          const cancelled = d.sets.filter(x => x.canceled).map(key).sort();
          const excludedHere = excluded.filter(x => x.day === day && x.canceled).map(key).sort();
          if (cancelled.join("\n") !== excludedHere.join("\n")) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${cancelled.length} cancelled block(s), the sheet excludes ${excludedHere.length} as cancelled\n  page: ${cancelled.join("\n  page: ")}\n  sheet: ${excludedHere.join("\n  sheet: ")}`);
          agree(day, d.sets.filter(x => !x.canceled).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const misprints = d.sets.filter(x => x.rangeMismatch).map(x => `${x.stage}: ${x.artist} ${x.printed}`);
          if (!d.timed && !misprints.length) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is unreadable for no reason the parser can name`);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { meridiem: d.timed ? "printed hour axis" : "unreadable: a printed range disagrees with its block",
            ...(misprints.length && { misprints }),
            axis: `${d.axis.labels[0]} … ${d.axis.labels.at(-1)}`, emPerMinute: Math.round(page.scale * 1e4) / 1e4,
            ...(cancelled.length && { cancelled: cancelled.length }), ...(dups.length && { duplicateBlocks: dups.length }),
            ...((ed.untimedDays || []).includes(day) && { timesConfirmed: false }) });
        }
      } else if (s.format === "tml-stages") {
        // One page prints every day of every weekend (tml-schedule.mjs). Each
        // edition day it prints is cited and must equal its rows; a day it
        // prints that is not the edition's must equal the excluded off-day
        // rows of that date, one for one. Stage hosts and empty slots are
        // kept in the ledger.
        const page = parseTomorrowland(cap.text, { stageFrom: s.stageFrom });
        // The receipt's stageFrom must be the reading that names the fewer
        // stages: a physical stage recurs every day, a host changes daily.
        const other = parseTomorrowland(cap.text, { stageFrom: s.stageFrom === "location" ? "heading" : "location" });
        const n = p => new Set(p.days.flatMap(d => d.stages.map(x => x.name))).size;
        if (n(page) > n(other)) throw new Error(`${s.url} @${s.captureTimestamp}: stageFrom "${s.stageFrom}" names ${n(page)} stages, the other reading ${n(other)}`);
        const key = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date)).filter(Boolean);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (!day) {
            const pr = d.sets.map(key).sort().join("\n"), sh = excluded.filter(x => x.offDay && x.date === d.date).map(key).sort().join("\n");
            if (pr !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: off-day ${d.label} prints ${d.sets.length} set(s), the sheet excludes others`);
            continue;
          }
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints "${d.label}", the receipt says "${s.printed[day]}"`);
          // A set printed twice in the same slot is one set: the sheet must
          // exclude each second copy as a duplicate, one for one.
          const seen = new Set(), twice = [];
          const sets = d.sets.filter(x => { const k = key(x); if (seen.has(k)) { twice.push(k); return false; } seen.add(k); return true; });
          const dupRows = excluded.filter(x => x.day === day && x.duplicate).map(key).sort();
          if (twice.sort().join("\n") !== dupRows.join("\n")) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${twice.length} set(s) twice, the sheet excludes ${dupRows.length} as duplicates`);
          agree(day, sets.map(x => ({ ...x, stage: stageFor(s, x.stage) })));
          const hosts = Object.fromEntries(d.stages.filter(x => x.host).map(x => [stageFor(s, x.name), x.host]));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { stages: d.stages.length, ...(Object.keys(hosts).length && { hosts }),
            ...(d.empty.length && { emptySlots: d.empty.length }), ...(twice.length && { duplicateSets: twice.length }), ...(s.stageAs && typeof s.stageAs === "object" && { stagesAs: s.stageAs }) });
        }
        const off = new Set(page.days.filter(d => !dayOf(d.date)).map(d => d.date));
        const stray = excluded.filter(x => x.offDay && !off.has(x.date));
        if (stray.length) throw new Error(`${s.url} @${s.captureTimestamp}: off-day rows on ${[...new Set(stray.map(x => x.date))].join(", ")}, a date the page does not print`);
        for (const date of off) offDayLedger.push({ date, printed: page.days.find(d => d.date === date).label, archivedUrl: cap.archivedUrl,
          captureTimestamp: cap.captureTimestamp, sets: page.days.find(d => d.date === date).sets.length });
      } else if (s.format === "ef-grid") {
        // One page prints every day on its own 15-minute grid
        // (ef-schedule.mjs: each block's place checks its printed time). Every
        // day it prints is the edition's and is cited; an entry printed with
        // no time, or whose range disagrees with its block, must be an
        // excluded row of that day, one for one.
        const page = parseElectricForest(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day}'s tab prints "${d.label}", the receipt says "${s.printed[day]}"`);
          for (const [flag, list, k] of [["untimed", d.untimed, x => [x.stage, x.artist ?? x.billing].join("|")],
            ["misprint", d.misprints, x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|")]]) {
            const pg = list.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x[flag]).map(k).sort().join("\n");
            if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${list.length} ${flag} entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          }
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const groups = [...new Set(d.sets.filter(x => x.group).map(x => x.group))];
          Object.assign(ledgerDays[day - 1].sources.at(-1), { stages: d.stages.length, axis: d.axis, blocksOnGrid: d.placed,
            ...(d.sets.some(x => x.openEnd) && { openEnded: d.sets.filter(x => x.openEnd).length }), ...(groups.length && { groups }),
            ...(d.untimed.length && { untimed: d.untimed.map(x => `${x.artist}: ${x.printed}`) }),
            ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.misprint}`) }) });
        }
      } else if (s.format === "coachella-cards" || s.format === "coachella-data" || s.format === "coachella-overlays") {
        // One page lists every act's sets on both weekends, each with its
        // printed date, start and stage, and no end (coachella-lineup.mjs).
        // Every day it prints is the edition's and is cited; every set is
        // open-ended, and the sheet must say so row for row. Acts whose card
        // lists no set are kept in the ledger, never as sets.
        // The 2017 page (coachella-data) holds the same sets as data, with
        // an end where it has one: a row is open-ended exactly when its set
        // has no end.
        const data = s.format === "coachella-data";
        const page = (data ? parseCoachellaData : s.format === "coachella-overlays" ? parseCoachella2012 : parseCoachella)(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        if (!data && got.some(r => r.openEnd !== "1")) throw new Error(`${s.url} @${s.captureTimestamp}: the page prints no end times, so every row must be open-ended`);
        if (data) {
          const ok = (d, x) => [d, x.stage, x.start, x.artist].join("|");
          const pg = page.days.flatMap(d => d.sets.filter(x => x.openEnd).map(x => ok(dayOf(d.date), x))).sort().join("\n");
          const sh = got.filter(r => r.openEnd === "1").map(r => ok(r.day, r)).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: the open-ended rows are not the sets the data gives no end\n  page: ${pg}\n  sheet: ${sh}`);
        }
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints "${d.label}", the receipt says "${s.printed[day]}"`);
          // A set printed without its time or its stage is not a set: the
          // sheet must exclude it as incomplete, one for one.
          const k = x => [x.stage, x.start, x.artist ?? x.billing].join("|");
          const pg = d.incomplete.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.incomplete).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.incomplete.length} incomplete entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { stages: d.stages.length, openEnded: d.sets.filter(x => x.openEnd).length,
            ...(d.incomplete.length && { incomplete: d.incomplete.map(x => `${x.artist}: ${x.printed}`) }),
            ...(d.duplicates && { duplicateSets: d.duplicates }), ...(d.respelled && { respelled: d.respelled }) });
        }
        if (page.unscheduled.length) unscheduledLedger.push({ archivedUrl: cap.archivedUrl, captureTimestamp: cap.captureTimestamp, acts: page.unscheduled });
      } else if (s.format === "shambhala-table") {
        // One page prints every day as its own table (shambhala-schedule.mjs).
        // Every day it prints is the edition's and is cited. A set is
        // open-ended exactly when its billing prints no range of its own; a
        // set in a table's last row (the next day's first row printed again)
        // must be an excluded duplicate row of that day, one for one.
        const page = parseShambhala(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        const ok = (d, x) => [d, x.stage, x.start, x.artist].join("|");
        const pgOpen = page.days.flatMap(d => d.sets.filter(x => x.openEnd).map(x => ok(dayOf(d.date), x))).sort().join("\n");
        const shOpen = got.filter(r => r.openEnd === "1").map(r => ok(r.day, r)).sort().join("\n");
        if (pgOpen !== shOpen) throw new Error(`${s.url} @${s.captureTimestamp}: the open-ended rows are not the sets whose billing prints no range`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day}'s tab prints "${d.label}", the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.start, x.artist ?? x.billing].join("|");
          const pg = d.overlap.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.duplicate).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.overlap.length} set(s) in its repeated last row, the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const ranged = d.sets.filter(x => x.printedRange);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { firstSlot: d.firstSlot, stages: d.stages.length, axis: d.axis, slots: d.slots,
            openEnded: d.sets.filter(x => x.openEnd).length, ...(ranged.length && { printedRanges: ranged.map(x => `${x.artist}: ${x.printedRange}`) }),
            ...(d.joined.length && { joined: d.joined.map(x => `${x.joinedTo} + "${x.artist}"`) }),
            ...(d.closed && { closedBlocks: d.closed }), ...(d.overlap.length && { repeatedNextDaySets: d.overlap.length }) });
        }
      } else if (s.format === "dostuff-grid") {
        // One page per day (Outside Lands' and Lollapalooza 2012's lineup
        // site, dostuff-schedule.mjs),
        // its times printed with no am/pm. The receipt's anchor, one act's own
        // page on the same site, prints that act's set with its meridiem and
        // fixes the day's axis; every set's clock time must then be a reading
        // of its own print. Shows in the comedy tent, shows on the food stage
        // (GastroMagic) and misprinted blocks
        // must be excluded rows of that day, one for one.
        if (days.length !== 1) throw new Error(`page ${s.match} is cited for ${days.length} days; a day grid shows one`);
        const day = days[0], page = parseDoStuff(cap.text);
        if (page.festival !== ed.festivalId || page.year !== ed.year || page.date !== ed.dates[day - 1][0]) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${page.title} ${page.date}, the sheet cites it for day ${day}`);
        if (page.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: the day tab prints "${page.label}", the receipt says "${s.printed[day]}"`);
        const acap = await fetchCapture(s.anchor.captureTimestamp, s.anchor.url);
        if (acap.captureTimestamp !== s.anchor.captureTimestamp) throw new Error(`${s.anchor.url}: Wayback served ${acap.captureTimestamp}, not ${s.anchor.captureTimestamp}`);
        const band = parseDoStuffBand(acap.text);
        if (band.festival !== ed.festivalId || (band.year !== null && band.year !== ed.year)) throw new Error(`${s.anchor.url}: "${band.title}" is not an act's page of ${ed.name}`);
        const t = timeDay(page, band, /\/band\/([^/?#]+)/.exec(s.anchor.url)?.[1]);
        const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        const funny = t.sets.filter(x => s.comedyStage && x.stage === s.comedyStage);
        const pgC = funny.map(k).sort().join("\n"), shC = excluded.filter(x => x.day === day && x.comedy).map(k).sort().join("\n");
        if (pgC !== shC) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${funny.length} show(s) in ${s.comedyStage || "no comedy tent"}, the sheet excludes others`);
        const mk = x => [x.stage, x.artist ?? x.billing].join("|");
        const pgM = page.misprints.map(mk).sort().join("\n"), shM = excluded.filter(x => x.day === day && x.misprint).map(mk).sort().join("\n");
        if (pgM !== shM) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${page.misprints.length} misprinted block(s), the sheet excludes others`);
        const fed = t.sets.filter(x => s.foodStage && x.stage === s.foodStage);
        const pgF = fed.map(k).sort().join("\n"), shF = excluded.filter(x => x.day === day && x.food).map(k).sort().join("\n");
        if (pgF !== shF) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${fed.length} show(s) on ${s.foodStage || "no food stage"}, the sheet excludes others`);
        // A set the edition's movedSets says the festival moved is an excluded
        // row of the day it was printed on, one for one; it counts where it was played.
        const mv = t.sets.filter(x => (ed.movedSets || []).some(m => m.date === page.date && m.stage === x.stage && m.start === x.start && m.artist === x.artist));
        const pgV = mv.map(k).sort().join("\n"), shV = excluded.filter(x => x.day === day && x.moved).map(k).sort().join("\n");
        if (pgV !== shV) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${mv.length} moved set(s), the sheet excludes others`);
        agree(day, t.sets.filter(x => !funny.includes(x) && !fed.includes(x) && !mv.includes(x)).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { stages: page.stages.length, axis: `${page.axis.first} … ${page.axis.last}`, pxPerMinute: page.scale,
          axisStart: t.axisStart, meridiem: "read off the anchor act's own page on the lineup site",
          anchor: { url: s.anchor.url, archivedUrl: acap.archivedUrl, captureTimestamp: acap.captureTimestamp, sha256: acap.sha256, bytes: acap.bytes, printed: t.anchor.text },
          ...(page.lower && { signingsNotSets: page.lower }),
          ...(funny.length && { comedyShows: funny.length, comedyStage: s.comedyStage }),
          ...(fed.length && { foodShows: fed.length, foodStage: s.foodStage }),
          ...(page.misprints.length && { misprints: page.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
      } else if (s.format === "myscheduler-data") {
        // One page writes every day's sets as data, each with its date, its
        // 24-hour start and its length (Outside Lands 2010-2011,
        // myscheduler-schedule.mjs). Every day it schedules is the edition's
        // and is cited. Shows on the comedy-and-variety stage must be the
        // sheet's excluded rows of that day, one for one; a billing whose
        // letters the capture cannot decode is read by one of the receipt's
        // restored names, and entries with no stage or time stay in the
        // ledger, never as sets.
        const page = restoreSets(parseMyScheduler(cap.text, { year: ed.year }), s.restore || []);
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: schedules a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: schedules days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        if (page.festivalStart !== ed.dates[0][0]) throw new Error(`${s.url} @${s.captureTimestamp}: festivalStart is ${page.festivalStart}, the edition starts ${ed.dates[0][0]}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is written as ${d.label}, the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
          const funny = d.sets.filter(x => s.comedyStage && x.stage === s.comedyStage);
          const pg = funny.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.comedy).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} schedules ${funny.length} show(s) on ${s.comedyStage || "no comedy and variety stage"}, the sheet excludes others`);
          const music = d.sets.filter(x => !funny.includes(x));
          const sub = music.find(x => x.subtitle);
          if (sub) throw new Error(`${s.url} @${s.captureTimestamp}: "${sub.artist}" on ${sub.stage} prints a subtitle, which no music set does`);
          agree(day, music.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const restored = d.sets.filter(x => x.undecoded);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { firstStart: d.firstStart, stages: d.stages.length, festivalStart: page.festivalStart,
            times: "written as data: each set's date, 24-hour start and length in minutes",
            ...(funny.length && { comedyShows: funny.length, comedyStage: s.comedyStage }),
            ...(restored.length && { restored: restored.map(x => `${x.undecoded} → ${x.artist}`) }) });
        }
        if (page.unscheduled.length) unscheduledLedger.push({ archivedUrl: cap.archivedUrl, captureTimestamp: cap.captureTimestamp, acts: page.unscheduled });
      } else if (s.format === "ef-scheduler") {
        // One page draws every day: a tab with its date, one row per stage,
        // each set a block on one minute scale (Electric Forest 2014-2015,
        // ef-scheduler-schedule.mjs). Every day it prints is the edition's
        // and is cited. Rows on a programme-only stage, and blocks whose
        // place disagrees with their printed range, must be the sheet's
        // excluded rows of that day, one for one.
        const page = parseEfScheduler(cap.text, { year: ed.year, programme: PROGRAMME[id] || [] });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        const progStages = s.programmeStages || [];
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day}'s tab prints "${d.label}", the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
          const prog = d.sets.filter(x => progStages.includes(x.stage));
          for (const [flag, list] of [["programme", prog], ["misprint", d.misprints]]) {
            const pg = list.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x[flag]).map(k).sort().join("\n");
            if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${list.length} ${flag} entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          }
          agree(day, d.sets.filter(x => !prog.includes(x)).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { tabDate: d.date, stages: d.stages.length, axisStart: d.axisStart, pxPerMinute: page.scale,
            times: "each block's place on the page's minute scale checked against its printed range",
            ...(prog.length && { programmeShows: prog.length, programmeStages: progStages.filter(x => d.stages.includes(x)) }),
            ...(d.repeats.length && { drawnTwice: d.repeats.map(x => `${x.artist} (${x.stage} ${x.printed})`) }),
            ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
        }
      } else if (s.format === "dostuff-embed") {
        // The official lineup widget's embed script (Outside Lands 2018-2019 and 2022-2025,
        // Lightning in a Bottle 2018-2019, dostuff-embed-schedule.mjs): one
        // capture holds every day. Its own name and time zone must be the
        // edition's, every set's offset the zone's, the edition's days the
        // run's days it prints sets on, and the capture must postdate the
        // festival. The official lineup page that loads it (embeddedBy) was
        // captured on the festival's own site close to it (EMBED_PAGES), and
        // its HTML loads this very script, itself or through the site's own
        // script (via). Shows in the comedy tent, on the food-and-drink stages
        // and on programme stages must be the sheet's excluded rows of each
        // day, one for one.
        const w = parseDoStuffEmbed(cap.text, { rolloverHour: ed.rolloverHour });
        if (w.name !== ed.name && !ed.name.startsWith(w.name + " ")) throw new Error(`${s.url} @${s.captureTimestamp}: the widget is "${w.name}", not ${ed.name}`);
        if (w.setDays.join() !== ed.dates.map(([d]) => d).join() || s.run !== `${w.startDate} to ${w.endDate}`) throw new Error(`${s.url} @${s.captureTimestamp}: the widget's run is ${w.startDate} to ${w.endDate} with sets on ${w.setDays.join(", ")}, the edition's days ${ed.dates.map(([d]) => d).join(", ")}, the receipt says "${s.run}"`);
        if (w.timezone !== ed.timezone) throw new Error(`${s.url} @${s.captureTimestamp}: the widget's time zone is ${w.timezone}, not ${ed.timezone}`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        const eb = s.embeddedBy || {};
        if (!embedPageOk(ed.festivalId, s.captureTimestamp, eb)) throw new Error(`${s.url} @${s.captureTimestamp}: embeddedBy ${eb.url} @${eb.captureTimestamp} is not the official lineup page ${EMBED_PAGES[ed.festivalId]?.label || "(no rule for this festival)"}`);
        const pcap = await fetchCapture(eb.captureTimestamp, eb.url);
        if (pcap.captureTimestamp !== eb.captureTimestamp) throw new Error(`${eb.url}: Wayback served ${pcap.captureTimestamp}, not ${eb.captureTimestamp}`);
        if (eb.via) {
          // The page is an app shell: it loads the site's own script, which
          // adds the widget's <script> on the lineup route.
          const vcap = await fetchCapture(eb.via.captureTimestamp, eb.via.url);
          if (vcap.captureTimestamp !== eb.via.captureTimestamp || !pageLoadsScript(pcap.text, eb.via.url, eb.url) || !scriptSetsSrc(vcap.text, s.url))
            throw new Error(`${eb.url} @${eb.captureTimestamp}: the page does not load ${s.url} through ${eb.via.url} @${eb.via.captureTimestamp}`);
        } else if (!pageLoadsScript(pcap.text, s.url, eb.url)) throw new Error(`${eb.url} @${eb.captureTimestamp}: the page does not load ${s.url}`);
        const progStages = s.programmeStages || [], foodStages = s.foodStages || (s.foodStage ? [s.foodStage] : []);
        for (const st of [...foodStages, s.comedyStage, ...progStages].filter(Boolean)) if (!w.stages.includes(st)) throw new Error(`${s.url} @${s.captureTimestamp}: no stage "${st}"`);
        for (const [i, [date]] of ed.dates.entries()) {
          const day = i + 1, d = w.days.find(x => x.date === date);
          if (!days.includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, the sheet does not cite it`);
          if (d.date !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is ${d.date}, the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
          const fed = d.sets.filter(x => foodStages.includes(x.stage)), prog = d.sets.filter(x => progStages.includes(x.stage)), funny = d.sets.filter(x => x.stage === s.comedyStage);
          for (const [flag, list, what] of [["food", fed, foodStages.join(", ") || "no food stage"], ["comedy", funny, s.comedyStage || "no comedy tent"], ["programme", prog, progStages.join(", ") || "no programme stage"]]) {
            const pg = list.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x[flag]).map(k).sort().join("\n");
            if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${list.length} show(s) on ${what}, the sheet excludes others`);
          }
          agree(day, d.sets.filter(x => !fed.includes(x) && !funny.includes(x) && !prog.includes(x)).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const twice = w.drawnTwice.filter(x => x.date === date);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { run: s.run, timezone: w.timezone, grouping: w.grouping, stages: new Set(d.sets.map(x => x.stage)).size,
            embeddedBy: { url: eb.url, archivedUrl: `https://web.archive.org/web/${eb.captureTimestamp}/${eb.url}`, captureTimestamp: eb.captureTimestamp, loads: s.url,
              ...(eb.via && { via: { url: eb.via.url, archivedUrl: `https://web.archive.org/web/${eb.via.captureTimestamp}/${eb.via.url}`, captureTimestamp: eb.via.captureTimestamp, setsSrc: s.url } }) },
            times: "each set's start and end with its UTC offset, which is the festival's time zone's; a set shared by two acts is drawn under each with one id and counted once",
            ...(w.byAct && { billing: "the widget's options print show_performance_titles false, so each set is drawn under its act's name, not its title, and billed as that act; a set drawn under several acts is billed as its title, the festival's one name for the shared set" }),
            ...(d.sets.some(x => x.billedUnder.length > 1) && { sharedSets: d.sets.filter(x => x.billedUnder.length > 1).map(x => `${x.artist} (under ${x.billedUnder.join(", ")})`) }),
            ...(twice.length && { drawnTwice: twice.map(x => `${x.artist} (${x.stage} ${x.start}-${x.end}${x.title ? `, titled "${x.title}"` : ""})`) }),
            ...(fed.length && (foodStages.length > 1 ? { foodShows: fed.length, foodStages: foodStages.filter(x => d.sets.some(y => y.stage === x)) } : { foodShows: fed.length, foodStage: foodStages[0] })),
            ...(funny.length && { comedyShows: funny.length, comedyStage: s.comedyStage }),
            ...(prog.length && { programmeShows: prog.length, programmeStages: progStages.filter(x => d.sets.some(y => y.stage === x)) }) });
        }
      } else if (s.format === "lolla-cards") {
        // One page lists every act's sets, each with its printed day, start
        // and stage, and no end (Lollapalooza 2018's lineup cards,
        // lolla-lineup.mjs). Every day it prints is the edition's and is
        // cited, and must be untimed: the page prints no end, and its only
        // capture predates the festival. A day a card's own day titles list
        // but no set it shows prints is kept in the ledger, never as a set.
        const page = parseLollaLineup(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        if (s.captureTimestamp.slice(0, 8) >= ed.dates[0][0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: a capture taken during or after the festival; this format is read only from a pre-festival page, untimed`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (!(ed.untimedDays || []).includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is read off a page that prints no end times, captured before the festival, and the edition does not list it as untimed`);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${d.label}", the receipt says "${s.printed[day]}"`);
          if (got.some(r => r.day === day && r.end)) throw new Error(`${s.url} @${s.captureTimestamp}: the page prints no end times, but a day ${day} row has one`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const hid = page.hidden.filter(x => x.date === d.date);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { stages: d.stages.length, cards: page.cards, timesConfirmed: false,
            times: "each card prints its set's start and no end; the capture predates the festival",
            ...(d.duplicates && { duplicateSets: d.duplicates }),
            ...(hid.length && { notShown: hid.map(x => `${x.artist}: listed for "${x.title}", its set behind the card's "View more set times" link`) }) });
        }
      } else if (s.format === "govball-wp") {
        // One page prints every day: a grid per day, one column per stage,
        // each set a name and a range with its own am or pm (Governors Ball
        // 2011-2012, govball-wp-schedule.mjs). Every day it prints is the
        // edition's and is cited. A range that cannot be a set on the day
        // must be the sheet's excluded misprint row of that day, one for one.
        const page = parseGovBallWp(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${d.label}", the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.artist ?? x.billing].join("|");
          const pg = d.misprints.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.misprint).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.misprints.length} misprint(s), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { dateFrom: d.dateFrom, stages: d.stages.length, axis: d.axis,
            times: "each range printed with its own am or pm",
            ...(d.sets.some(x => x.openEnd) && { openEnded: d.sets.filter(x => x.openEnd).map(x => `${x.artist}: ${x.printed}`) }),
            ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
        }
      } else if (s.format === "primavera-horarios") {
        // One page per day: Primavera Sound's Parc del Fòrum timetable
        // (primavera-horarios-schedule.mjs). Its day tabs must be the
        // edition's days, in order, each weekday falling on its date in the
        // edition's year; the page's own tab is the day it prints. Every
        // block's start sits on its row plus its offset, and every printed
        // range is drawn two pixels a minute, or the parser throws.
        const page = parsePrimaveraHorarios(cap.text, { year: ed.year });
        if (page.tabDates.join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: its day tabs print ${page.tabDates.join(", ")}, not the edition's days`);
        const day = ed.dates.findIndex(([d]) => d === page.date) + 1;
        if (days.join() !== String(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, the sheet cites it for ${days.join(",")}`);
        if (page.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${page.label}", the receipt says "${s.printed[day]}"`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        agree(day, page.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        // The 2012 template prints each start alone, on its own 15-minute
        // row, and can draw an empty slot that names no act: that slot is
        // listed, never read as a set.
        Object.assign(ledgerDays[day - 1].sources.at(-1), { heading: page.heading, tabs: page.tabs, stages: page.stages.length, axis: page.axis, template: page.template,
          times: page.template === "2012" ? "each block prints its start alone on the 24-hour clock, inside its own 15-minute row; no block prints an end"
            : "each block prints its range on the 24-hour clock, drawn on its own 15-minute row and two pixels a minute tall",
          ...(page.sets.some(x => x.openEnd) && { openEnded: page.sets.filter(x => x.openEnd).map(x => `${x.artist}: ${x.printed}`) }),
          ...(page.blanks.length && { emptySlots: page.blanks.map(x => `${x.stage}: ${x.printed}, no act named`) }) });
      } else if (s.format === "sziget-days") {
        // One page per day: Sziget's own English day programme
        // (sziget.hu/festival_english/programs/-/days?day=<date>,
        // sziget-days-schedule.mjs), drawing the stages its address selects.
        // Its day tabs must be the edition's days, in order, each weekday
        // falling on its date in the edition's year; the page's own tab is the
        // day it prints, and its address asks for that day. The page must be
        // captured after the night it prints was over: a day already played
        // can no longer change (2010's Monday survives only in a capture from
        // the festival's last weekend). Every set prints its start alone, in
        // its stage's own column, and every set links to the stage it sits
        // under, or the parser throws. An entry billing several acts under one
        // start must be the sheet's excluded untimed row of that day, one for
        // one.
        const page = parseSzigetDays(cap.text, { year: ed.year });
        if (page.tabDates.join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: its day tabs print ${page.tabDates.join(", ")}, not the edition's days`);
        const day = ed.dates.findIndex(([d]) => d === page.date) + 1;
        if (days.join() !== String(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, the sheet cites it for ${days.join(",")}`);
        if (!s.url.includes(`day=${page.date}&`)) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${page.date}, not the day its address asks for`);
        if (page.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${page.label}", the receipt says "${s.printed[day]}"`);
        // Over: the next morning's rollover hour, read as UTC (Budapest is
        // ahead of UTC, so this is the stricter reading).
        const over = new Date(Date.parse(page.date + "T00:00:00Z") + 864e5 + ed.rolloverHour * 36e5).toISOString().replace(/\D/g, "").slice(0, 14);
        if (s.captureTimestamp < over) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the night of ${page.date} was over`);
        const k = x => [x.stage, x.artist ?? x.billing].join("|");
        const pg = page.bills.map(b => k({ stage: b.stage, artist: b.lines.join(" / ") })).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.untimed).map(k).sort().join("\n");
        if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${page.bills.length} bill(s), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
        agree(day, page.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { template: page.template, tabs: page.tabs, stages: page.stages.length,
          otherStages: page.unshown.length, otherVenues: page.venues.length,
          times: "each set prints its start alone on the 24-hour clock, in its stage's column; no set prints an end, and a set after midnight is that night's",
          ...(page.bills.length && { bills: page.bills.map(b => `${b.stage} from ${b.start}: ${b.lines.join(" / ")}`) }) });
      } else if (s.format === "sonar-calendar") {
        // One page prints the whole edition: Sónar Barcelona's own timetable
        // (sonar.es/en/<year>/schedules, sonar-schedule.mjs), one calendar per
        // session (Sónar by Day, Sónar by Night), each dated by the page and
        // headed with its weekday and day of the month. The page must name the
        // edition's year, print exactly the edition's days, and be captured
        // after the festival ended (a capture during the festival can hold a
        // draft: 2018's of 15 June draws two SonarDôme sets at once). Every
        // day it prints is cited. Rows on Sónar+D's programme stages (talks,
        // masterclasses, installations) must be the sheet's excluded rows of
        // that day, one for one.
        const progStages = s.programmeStages || [];
        const page = parseSonarSchedule(cap.text, { year: ed.year, programme: progStages });
        if (page.days.map(d => d.date).join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${page.days.map(d => d.date).join(", ")}, not the edition's days`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        if (days.join() !== ed.dates.map((_, i) => i + 1).join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints every day, the sheet cites it for ${days.join(",")}`);
        for (const st of progStages) if (!page.stages.includes(st)) throw new Error(`${s.url} @${s.captureTimestamp}: no stage "${st}"`);
        const named = [page.title, page.logo].find(x => new RegExp(`Sónar Barcelona ${ed.year}\\b`).test(x));
        const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        for (const [i, d] of page.days.entries()) {
          const day = i + 1;
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is headed "${d.label}", the receipt says "${s.printed[day]}"`);
          const prog = d.sets.filter(x => x.programme);
          const pg = prog.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.programme).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${prog.length} programme entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.filter(x => !x.programme).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const ss = page.sessions.filter(x => x.date === d.date);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { named, sessions: ss.map(x => `${x.label}: ${x.hours}`), stages: new Set(d.sets.filter(x => !x.programme).map(x => x.stage)).size,
            times: "24-hour ranges, each inside its session's own hours; a night set after midnight is that night's",
            ...(prog.length && { programmeShows: prog.length, programmeStages: progStages.filter(x => prog.some(y => y.stage === x)) }) });
        }
      } else if (s.format === "primavera-completos") {
        // One page per day: Primavera Sound's full timetable, Parc del Fòrum
        // beside the city venues (primavera-completos-schedule.mjs). Its day
        // tabs must name one run of days in the edition's year that holds the
        // edition's days in a row; the page's own tab is the day it prints.
        // Only the Fòrum's stages are read as sets; every block's start sits
        // on its row plus its offset and every printed range is drawn two
        // pixels a minute, in the city's columns too, or the parser throws.
        const page = parsePrimaveraCompletos(cap.text, { year: ed.year });
        if (!`,${page.tabDates.join()},`.includes(`,${ed.dates.map(([d]) => d).join()},`)) throw new Error(`${s.url} @${s.captureTimestamp}: its day tabs print ${page.tabDates.join(", ")}, which do not hold the edition's days in a row`);
        const day = ed.dates.findIndex(([d]) => d === page.date) + 1;
        if (day < 1) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${page.date}, not one of the edition's days`);
        if (days.join() !== String(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, the sheet cites it for ${days.join(",")}`);
        if (page.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${page.label}", the receipt says "${s.printed[day]}"`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        agree(day, page.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { heading: page.heading, active: page.active, tabs: page.tabs, stages: page.stages.length, axis: page.axis,
          cityStages: page.cityStages, citySets: page.citySets,
          times: "each block prints its range on the 24-hour clock, drawn on its own 15-minute row and two pixels a minute tall; the city venues' columns are not read as sets",
          ...(page.sets.some(x => x.openEnd) && { openEnded: page.sets.filter(x => x.openEnd).map(x => `${x.artist}: ${x.printed}`) }) });
      } else if (s.format === "insomniac-music") {
        // One page prints every day by stage (EDC Las Vegas 2012-2013,
        // insomniac-music-schedule.mjs): each day's heading prints its weekday
        // and date, and every range its own am or pm. Every day it prints is
        // the edition's and is cited. A range that cannot be a set must be
        // the sheet's excluded misprint row of that day, one for one.
        const page = parseInsomniacMusic(cap.text, { year: ed.year });
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${d.label}", the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.artist ?? x.billing].join("|");
          const pg = d.misprints.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.misprint).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.misprints.length} misprint(s), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { template: page.template, yearFrom: page.yearFrom, place: page.place, stages: page.stages.length,
            times: "each range printed with its own am or pm; a time before noon is the night of the day above",
            ...(d.hosts.length && { hosts: d.hosts }), ...(d.repeats && { drawnTwice: d.repeats }),
            ...(page.blank.length && { stagesWithNoSets: page.blank }),
            ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
        }
      } else if (s.format === "hard-wp") {
        // One page draws both days (HARD Summer 2012, hard-wp-schedule.mjs):
        // each day's heading prints its weekday, the date is the run the
        // page's essential info prints, and every block's height and place on
        // its column agree with its printed range. Every day it prints is the
        // edition's and is cited. A block the drawing cannot confirm must be
        // the sheet's excluded misprint row of that day, one for one.
        const page = parseHardWp(cap.text, { year: ed.year });
        if (page.run !== s.dateFrom) throw new Error(`${s.url} @${s.captureTimestamp}: prints its run as "${page.run}", the receipt says "${s.dateFrom}"`);
        const dayOf = date => ed.dates.findIndex(([d]) => d === date) + 1;
        const printedDays = page.days.map(d => dayOf(d.date));
        if (printedDays.some(d => d < 1)) throw new Error(`${s.url} @${s.captureTimestamp}: prints a day that is not the edition's (${page.days.map(d => d.date).join(", ")})`);
        if (printedDays.join() !== days.join()) throw new Error(`${s.url} @${s.captureTimestamp}: prints days ${printedDays.join(",")}, the sheet cites it for ${days.join(",")}`);
        for (const d of page.days) {
          const day = dayOf(d.date);
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is printed as "${d.label}", the receipt says "${s.printed[day]}"`);
          const k = x => [x.stage, x.artist ?? x.billing].join("|");
          const pg = d.misprints.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.misprint).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.misprints.length} misprint(s), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { dateFrom: page.run, stages: d.stages.length, axis: d.axis, pxPerMinute: d.pxPerMinute, columnTops: d.columnTops,
            times: "ranges print no am or pm: each is the one reading inside the day's own hour grid, and each block's height and place on its column agree with it",
            ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
        }
      } else if (s.format === "tml-cms") {
        // One page per day (Tomorrowland 2010-2012, tml-cms-schedule.mjs): its
        // own day tab prints the day, every set a 24-hour range. Misprints,
        // blocks printed across other sets (an MC, a live percussionist) and
        // blocks named as their own stage must be the sheet's excluded rows
        // of that day, one for one.
        if (days.length !== 1) throw new Error(`page ${s.match} is cited for ${days.length} days; a Tomorrowland day page shows one`);
        const day = days[0], d = parseTmlCms(cap.text, { year: ed.year });
        if (d.date !== ed.dates[day - 1][0]) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${d.date}, the sheet cites it for day ${day} (${ed.dates[day - 1][0]})`);
        if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: its day tab prints "${d.label}", the receipt says "${s.printed[day]}"`);
        const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        for (const [flag, list] of [["misprint", d.misprints], ["overlay", d.overlays], ["programme", d.stageBlocks]]) {
          const pg = list.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x[flag]).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${list.length} ${flag} entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
        }
        agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { template: d.template, tabs: d.tabs, stages: d.stages.length,
          times: "24-hour ranges; a time before 6 AM is the night of the day above",
          ...(d.repeats && { drawnTwice: d.repeats }), ...(d.blank.length && { stagesWithNoSets: d.blank }),
          ...(d.overlays.length && { acrossOtherSets: d.overlays.map(x => `${x.stage}: ${x.artist} ${x.printed}`) }),
          ...(d.stageBlocks.length && { stageBlocks: d.stageBlocks.map(x => `${x.stage}: ${x.artist} ${x.printed}`) }),
          ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
      } else if (s.format === "tml-drupal") {
        // One page per day (Tomorrowland 2013-2016, tml-drupal-schedule.mjs):
        // its title prints the day, and every slot's width and gap on the
        // hour axis agree with its printed range. Rows on a broadcast-only
        // stage, and ranges the page's drawing cannot confirm, must be the
        // sheet's excluded rows of that day, one for one.
        if (days.length !== 1) throw new Error(`page ${s.match} is cited for ${days.length} days; a Tomorrowland day page shows one`);
        const day = days[0], d = parseTmlDrupal(cap.text, { year: ed.year });
        if (d.date !== ed.dates[day - 1][0]) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${d.date}, the sheet cites it for day ${day} (${ed.dates[day - 1][0]})`);
        if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: its title prints "${d.label}", the receipt says "${s.printed[day]}"`);
        const progStages = s.programmeStages || [];
        const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        const prog = d.sets.filter(x => progStages.includes(x.stage));
        for (const [flag, list] of [["programme", prog], ["misprint", d.misprints]]) {
          const pg = list.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x[flag]).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${list.length} ${flag} entr(ies), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
        }
        agree(day, d.sets.filter(x => !prog.includes(x)).map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { titleDate: d.date, stages: d.stages.length, axis: d.axis, pxPerHour: d.pxPerHour,
          times: "24-hour ranges, each checked against its slot's width and gap on the page's hour axis",
          ...(d.blank.length && { stagesWithNoSlot: d.blank }),
          ...(prog.length && { programmeShows: prog.length, programmeStages: progStages.filter(x => d.stages.includes(x)) }),
          ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
      } else if (s.format === "shambhala-webflow") {
        // One page per weekday (Shambhala 2024-2025,
        // shambhala-webflow-schedule.mjs): it prints its weekday and no date,
        // and its "Last Published" stamp must be in the edition's year. The
        // date is the run the festival's dated post prints, re-read here off
        // the official host. Every block's printed time, its data and its
        // place on the hour axis agree; two acts drawn in one slot must be
        // the sheet's excluded misprint rows of that day, one for one.
        if (days.length !== 1) throw new Error(`page ${s.match} is cited for ${days.length} days; a Shambhala day page shows one`);
        const day = days[0], d = parseShambhalaWebflow(cap.text, { year: ed.year, stageByLogo: s.stageByLogo || {} });
        if (d.weekday !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: prints ${d.weekday}, the receipt says "${s.printed[day]}"`);
        if (d.published !== s.published) throw new Error(`${s.url} @${s.captureTimestamp}: last published ${d.published}, the receipt says ${s.published}`);
        const f = s.datesFrom || {};
        if (!f.url || new URL(f.url).hostname !== new URL(s.url).hostname) throw new Error(`${s.url}: the dates come from ${f.url || "nowhere"}, not the festival's own site`);
        const dcap = await fetchCapture(f.captureTimestamp, f.url);
        if (dcap.captureTimestamp !== f.captureTimestamp) throw new Error(`${f.url}: Wayback served ${dcap.captureTimestamp}, not ${f.captureTimestamp}`);
        const post = readDatesPost(dcap.text, ed.year);
        if (post.printed !== f.printed) throw new Error(`${f.url} @${f.captureTimestamp}: prints "${post.printed}", the receipt says "${f.printed}"`);
        if (post.days[d.weekday] !== ed.dates[day - 1][0]) throw new Error(`${s.url} @${s.captureTimestamp}: the post dates ${d.weekday} ${post.days[d.weekday]}, the sheet cites the page for day ${day} (${ed.dates[day - 1][0]})`);
        const k = x => [x.stage, x.start, x.end, x.artist ?? x.billing].join("|");
        const pg = d.misprints.map(k).sort().join("\n"), sh = excluded.filter(x => x.day === day && x.misprint).map(k).sort().join("\n");
        if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${d.misprints.length} misprint(s), the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
        agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
        Object.assign(ledgerDays[day - 1].sources.at(-1), { weekday: d.weekday, published: d.published, stages: d.stages.length, axis: d.axis, pxPerHour: d.pxPerHour,
          datesFrom: { url: f.url, archivedUrl: dcap.archivedUrl, captureTimestamp: dcap.captureTimestamp, sha256: dcap.sha256, printed: post.printed },
          times: "each block's 24-hour data, its printed 12-hour time and its place on the page's hour axis agree",
          ...(d.blank.length && { stagesWithNoSets: d.blank }),
          ...(d.renamed.length && { stagesRenamed: d.renamed.map(x => `${x.column} column, its logo printed "${x.printed}": ${x.as}`) }),
          ...(d.repeats.length && { drawnTwice: d.repeats.map(x => `${x.artist} (${x.stage} ${x.printed})`) }),
          ...(d.unnamed.length && { unnamedSlots: d.unnamed.map(x => `${x.stage} ${x.printed}: "${x.artist}"`) }),
          ...(d.misprints.length && { misprints: d.misprints.map(x => `${x.artist}: ${x.printed} (${x.misprint})`) }) });
      } else if (s.format === "defqon-areas") {
        // One page prints the whole weekend: Defqon.1's own timetable
        // (defqon1.nl/en/timetable/, defqon-schedule.mjs). Its title must
        // name the edition's year, its dated headings must be exactly the
        // edition's days, and it must be captured after the festival ended.
        // Every set prints its range on the 24-hour clock; an area's host is
        // its MC, never a set; an area printed as a block (one range over
        // acts with no time of their own) must be the sheet's excluded
        // untimed rows of that day, one for one.
        const page = parseDefqonAreas(cap.text, { year: ed.year, rolloverHour: ed.rolloverHour });
        if (page.days.map(d => d.date).join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: its headings print ${page.days.map(d => d.date).join(", ")}, not the edition's days`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        const k = x => [x.stage, x.artist ?? x.billing].join("|");
        for (const [i, d] of page.days.entries()) {
          const day = i + 1;
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is headed "${d.label}", the receipt says "${s.printed[day]}"`);
          const pg = page.bills.filter(b => b.date === d.date).flatMap(b => b.acts.map(a => k({ stage: b.stage, artist: a }))).sort().join("\n");
          const sh = excluded.filter(x => x.day === day && x.untimed).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${pg ? pg.split("\n").length : 0} act(s) in a block, the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          if (!days.includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, which the sheet does not cite it for`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          Object.assign(ledgerDays[day - 1].sources.at(-1), { named: page.title, stages: [...new Set(d.sets.map(x => x.stage))].length,
            areas: page.areas.filter(a => d.sets.some(x => x.stage === a.stage) && a.weekday === WEEKDAY_OF(d.date)).map(a => `${a.stage}: ${a.heading}${a.section === d.label ? "" : ` (${a.section})`}`),
            times: "each set prints its range on the 24-hour clock under its area; an area's host prints no time and is not a set",
            ...(page.hosts.some(h => h.weekday === WEEKDAY_OF(d.date)) && { hosts: page.hosts.filter(h => h.weekday === WEEKDAY_OF(d.date)).map(h => `${h.stage}: ${h.host}`) }),
            ...(page.bills.some(b => b.date === d.date) && { blocks: page.bills.filter(b => b.date === d.date).map(b => `${b.stage}: "${b.heading}": ${b.acts.join(", ")}`) }) });
        }
      } else if (s.format === "defqon-logos") {
        // One page prints the whole weekend: Defqon.1's own 2014 timetable
        // (defqon1.nl/nl/timetable/, defqon-logos-schedule.mjs), one box per
        // area and day. Its title must name the edition's year, its dated
        // subtitles must be exactly the edition's days, and it must be
        // captured after the festival ended. A set the page prints with an end
        // past the next set's start is open-ended in the sheet; a block's acts
        // must be the sheet's excluded untimed rows of that day, one for one.
        const page = parseDefqonLogos(cap.text, { year: ed.year, rolloverHour: ed.rolloverHour });
        if (page.days.map(d => d.date).join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: its subtitles print ${page.days.map(d => d.date).join(", ")}, not the edition's days`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        const k = x => [x.stage, x.artist ?? x.billing].join("|");
        for (const [i, d] of page.days.entries()) {
          const day = i + 1;
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is headed "${d.label}", the receipt says "${s.printed[day]}"`);
          const pg = page.bills.filter(b => b.date === d.date).flatMap(b => b.acts.map(a => k({ stage: b.stage, artist: a }))).sort().join("\n");
          const sh = excluded.filter(x => x.day === day && x.untimed).map(k).sort().join("\n");
          if (pg !== sh) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} prints ${pg ? pg.split("\n").length : 0} act(s) in a block, the sheet excludes others\n  page: ${pg}\n  sheet: ${sh}`);
          if (!days.includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, which the sheet does not cite it for`);
          const ok = x => [x.stage, x.start, x.artist].join("|");
          const pgOpen = d.sets.filter(x => x.openEnd).map(ok).sort().join("\n"), shOpen = got.filter(r => r.day === day && r.openEnd === "1").map(ok).sort().join("\n");
          if (pgOpen !== shOpen) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day}'s open ends differ\n  page: ${pgOpen}\n  sheet: ${shOpen}`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const of = list => list.filter(x => x.date === d.date);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { named: page.title, stages: [...new Set(d.sets.map(x => x.stage))].length,
            times: "each set prints its range on the 24-hour clock under its area's logo; an area's host prints no time and is not a set",
            origins: "the countries each act's line prints in brackets are lifted off its name",
            ...(of(page.hosts).length && { hosts: of(page.hosts).map(h => `${h.stage}: ${h.host}`) }),
            ...(of(page.segments).length && { segments: of(page.segments).map(x => `${x.stage}: "${x.printed}" ${x.start} ${x.end}`) }),
            ...(of(page.joined).length && { joined: of(page.joined).map(x => `${x.stage}: "${x.lines.join('" + "')}"`) }),
            ...(of(page.misprints).length && { misprints: of(page.misprints).map(x => `${x.stage}: "${x.printed}" (${x.misprint})`) }),
            ...(of(page.endsDropped).length && { endsDropped: of(page.endsDropped).map(x => `${x.stage}: ${x.artist} printed ${x.printed}, ${x.next} starts ${x.nextStart}`) }),
            ...(of(page.untranslated).length && { untranslated: of(page.untranslated).map(x => `${x.stage}: "${x.printed}"`) }),
            ...(of(page.bills).length && { blocks: of(page.bills).map(b => `${b.stage}: "${b.heading}" ${b.start} ${b.end}: ${b.acts.join(", ")}`) }) });
        }
      } else if (s.format === "defqon-2016") {
        // One page prints the whole weekend: Defqon.1's own 2016 timetable
        // (defqon1.nl/en/timetable/, defqon-2016-schedule.mjs), one article
        // per area with a box per day. Its title must name the edition's
        // year, its dated boxes must be exactly the edition's days, and it
        // must be captured after the festival ended. A part of the show with
        // a range but no act, and an area's host, are not sets.
        const page = parseDefqon2016(cap.text, { year: ed.year, rolloverHour: ed.rolloverHour });
        if (page.days.map(d => d.date).join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${s.url} @${s.captureTimestamp}: its boxes print ${page.days.map(d => d.date).join(", ")}, not the edition's days`);
        if (s.captureTimestamp.slice(0, 8) <= ed.dates.at(-1)[0].replace(/-/g, "")) throw new Error(`${s.url} @${s.captureTimestamp}: captured before the festival ended`);
        for (const [i, d] of page.days.entries()) {
          const day = i + 1;
          if (d.label !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: day ${day} is headed "${d.label}", the receipt says "${s.printed[day]}"`);
          if (!days.includes(day)) throw new Error(`${s.url} @${s.captureTimestamp}: prints day ${day}, which the sheet does not cite it for`);
          agree(day, d.sets.map(x => ({ stage: x.stage, start: x.start, end: x.end, artist: x.artist })));
          const of = list => list.filter(x => x.date === d.date);
          Object.assign(ledgerDays[day - 1].sources.at(-1), { named: page.title, stages: [...new Set(d.sets.map(x => x.stage))].length,
            areas: of(page.areas).map(a => `${a.stage}: ${a.heading}${a.section === "Weekend" ? "" : ` (${a.section})`}`),
            times: "each set prints its range on the 24-hour clock under its area's day; an area's host prints no time and is not a set",
            ...(of(page.hosts).length && { hosts: of(page.hosts).map(h => `${h.stage}: ${h.host}`) }),
            ...(of(page.segments).length && { segments: of(page.segments).map(x => `${x.stage}: "${x.printed}" ${x.start}-${x.end}`) }),
            ...(of(page.respelled).length && { respelled: of(page.respelled).map(x => `${x.stage}: ${x.artist} printed "${x.printed}"`) }) });
        }
      } else if (s.format === "day-tabs") {
        // Every day is on the page; each day's rows must equal its own pane.
        const panes = parseDayTabs(cap.text);
        for (const day of days) {
          const pane = panes.find(p => p.tab === s.printed[day]);
          if (!pane) throw new Error(`${s.url} @${s.captureTimestamp}: no day tab prints "${s.printed[day]}" (tabs: ${panes.map(p => p.tab).join(" / ")})`);
          agree(day, pane.sets);
        }
      } else {
        if (days.length !== 1) throw new Error(`page ${s.match} is cited for ${days.length} days; a set-times page shows one`);
        const day = days[0];
        // The receipt's day tab is what the page itself shows as the active tab,
        // not the page's script data (Orlando 2024's _siteTranslations carry 2025).
        const tab = activeTab(cap.text);
        if (tab !== s.printed[day]) throw new Error(`${s.url} @${s.captureTimestamp}: the active day tab prints "${tab}", the receipt says "${s.printed[day]}"`);
        agree(day, parseDay(cap.text));
      }
      // An untimed day (ACL 2017's pre-weekend W2 capture) keeps its lineup
      // and drops the times: they were checked against the page above, but
      // the page cannot confirm them (Instinct's ruling, 2026-11-04).
      out.push(...got.map(r => ({ ...r, ...((ed.untimedDays || []).includes(r.day) && { start: "", end: "" }), source: `page ${cap.captureTimestamp}` })));
    } else if (s.kind === "graphic") {
      const buf = readFileSync(join(dir, s.file)), hash = sha256(buf), receipt = await receiptFor(s, dir);
      for (const day of days) {
        const n = got.filter(r => r.day === day).length;
        ledgerDays[day - 1].sources.push({ kind: "graphic", imageUrl: s.imageUrl, foundAt: s.foundAt, published: s.published,
          rehostedBy: s.rehostedBy, fetchedAt: s.fetchedAt, printed: s.printed[day], sha256: hash, bytes: buf.length, rows: n, receipt,
          ...(s.stageAs && typeof s.stageAs === "object" && { stagesAs: s.stageAs }) });
        const rv = s.review || {};
        const onDay = l => (l || []).filter(x => x.startsWith(`d${day} `));
        reviewDays.push({ day, date: ed.dates[day - 1][0], sha256: hash, imageUrl: s.imageUrl, reviewer: REVIEWER, reviewedAt: rc.reviewedAt,
          rowsConfirmed: n, note: `Header read off the graphic: ${s.printed[day]}`,
          method: "every row checked against the graphic: Vision OCR of the whole graphic at 1x and 2x matched each billing and its printed range; every row OCR could not match on both was read by eye on a 2x crop",
          ocrMatchedBoth: n - onDay(rv.byEye).length, byEye: onDay(rv.byEye),
          printedReadings: got.filter(r => r.day === day && /PRINTED|sic/i.test(r.note)).map(r => `${r.artist}: ${r.note}`) });
      }
      out.push(...got.map(r => ({ ...r, source: `graphic ${hash.slice(0, 12)}` })));
    } else throw new Error(`source ${s.match}: kind ${s.kind}`);
  }

  // Sheet order: day, then stage as first printed, then start on the festival night.
  const night = t => { const [h, m] = t.split(":").map(Number); return (h < ed.rolloverHour ? h + 24 : h) * 60 + m; };
  const stageOrder = [...new Set(out.map(r => r.stage))];
  out.sort((a, b) => a.day - b.day || stageOrder.indexOf(a.stage) - stageOrder.indexOf(b.stage) || night(a.start) - night(b.start));
  const cols = ["day", "stage", "start", "end", "artist", "openEnd", "source"];
  writeFileSync(join(ROOT, `data/historical/sheets/${id}.tsv`), [cols.join("\t"), ...out.map(r => cols.map(c => r[c] ?? "").join("\t"))].join("\n") + "\n");
  // Every set-times graphic a receipt page shows is used by a source or
  // excluded in receipts.json `notUsedGraphics` with the reason.
  const notUsedGraphics = rc.notUsedGraphics || [];
  const { unused, stale } = receiptGaps(ledgerDays.flatMap(d => d.sources), notUsedGraphics);
  if (unused.length) throw new Error(`set-times graphics no source uses and none excludes:\n  ${unused.map(u => `${u.cites} (${u.page})`).join("\n  ")}`);
  if (stale.length) throw new Error(`notUsedGraphics entries that are used, on no receipt page, or have no reason: ${stale.map(n => n.cites).join(", ")}`);
  for (const c of ed.cancelledDays || []) if (!cancelledLedger.some(x => x.date === c.date)) throw new Error(`no source prints cancelled day ${c.date} with its banner`);
  // Each moved set: excluded where it was printed, listed where it was
  // played, and the festival's own archived page says so in the quoted words.
  const movedRows = excluded.filter(x => x.moved);
  if (movedRows.length !== (ed.movedSets || []).length) throw new Error(`${movedRows.length} row(s) excluded as moved, the edition's movedSets has ${(ed.movedSets || []).length}`);
  for (const m of ed.movedSets || []) {
    const from = ed.dates.findIndex(([d]) => d === m.date) + 1, to = ed.dates.findIndex(([d]) => d === m.to.date) + 1;
    if (!movedRows.some(x => x.day === from && x.stage === m.stage && x.start === m.start && x.billing === m.artist)) throw new Error(`moved set ${m.artist} ${m.date} ${m.start}: not an excluded moved row of that day`);
    if (!out.some(r => r.day === to && r.stage === m.to.stage && r.start === m.to.start && r.artist === m.artist)) throw new Error(`moved set ${m.artist}: no set on ${m.to.date} ${m.to.start} at ${m.to.stage}`);
    const cap = await fetchCapture(m.source.captureTimestamp, m.source.url);
    if (cap.captureTimestamp !== m.source.captureTimestamp) throw new Error(`${m.source.url}: Wayback served ${cap.captureTimestamp}, not ${m.source.captureTimestamp}`);
    const text = cap.text.replace(/<[^>]+>/g, " ").replace(/&#8217;|&rsquo;/g, "'").replace(/&nbsp;|\s+/g, " ");
    for (const q of m.quotes || []) if (!text.includes(q)) throw new Error(`moved set ${m.artist}: ${m.source.url} @${m.source.captureTimestamp} does not print "${q}"`);
    if (!(m.quotes || []).length) throw new Error(`moved set ${m.artist}: no quote from the official page`);
  }
  const ledger = { id, method: "official_sources", official: rc.official, days: ledgerDays, excluded,
    ...(cancelledLedger.length && { cancelledDays: cancelledLedger }), ...(offDayLedger.length && { offDays: offDayLedger }), ...(unscheduledLedger.length && { unscheduledActs: unscheduledLedger }), ...(notUsedGraphics.length && { notUsedGraphics }) };
  writeFileSync(join(ROOT, `data/historical/ledger/${id}.json`), JSON.stringify(ledger, null, 2) + "\n");
  if (reviewDays.length) {
    mkdirSync(join(ROOT, "data/historical/review"), { recursive: true });
    writeFileSync(join(ROOT, `data/historical/review/${id}.json`), JSON.stringify({ id, days: reviewDays }, null, 1) + "\n");
  }
  return { out, ledger, reviewDays, excluded };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [id, dir] = process.argv.slice(2);
  if (!id || !dir) { console.error("usage: import-gather.mjs <edition-id> <gather-dir>"); process.exit(2); }
  try {
    const { out, ledger, excluded } = await importGather(id, dir);
    console.log(`▸ ${id}: ${out.length} printed rows · ${excluded.length} excluded`);
    for (const d of ledger.days) console.log(`  day ${d.day} ${d.date}: ${d.sources.map(s => `${s.kind} ${s.captureTimestamp || s.sha256.slice(0, 12)} ${s.rows}`).join(" + ")}`);
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
}
