#!/usr/bin/env node
// gather-defqon-2016.mjs — a gather folder (sheet.tsv + receipts.json) for a
// Defqon.1 edition read from the festival's own 2016 timetable page (format
// "defqon-2016", defqon-2016-schedule.mjs: one page prints the whole weekend,
// one article per area with a box per day), from the research cache.
// import-gather.mjs then re-reads the page and must agree.
//
//   node scripts/historical/gather-defqon-2016.mjs <edition-id> <out-dir> <official-url> <ts> <url>
//
// Every set the page prints becomes a sheet row, its range as printed. A part
// of the show with a range but no act (the Power Hour, the Endshow, the
// Closing Ceremony) and an area's host are not sets and give no row.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EDITIONS } from "./editions.mjs";
import { fetchCapture } from "./wayback.mjs";
import { parseDefqon2016 } from "./defqon-2016-schedule.mjs";

const [id, out, official, ts, url] = process.argv.slice(2);
const ed = EDITIONS[id];
if (!ed || !out || !official || !ts || !url) { console.error("usage: gather-defqon-2016.mjs <edition-id> <out-dir> <official-url> <ts> <url>"); process.exit(2); }
const cap = await fetchCapture(ts, url);
if (cap.captureTimestamp !== ts) throw new Error(`${url}: Wayback served ${cap.captureTimestamp}, not ${ts}`);
const page = parseDefqon2016(cap.text, { year: ed.year, rolloverHour: ed.rolloverHour });
if (page.days.map(d => d.date).join() !== ed.dates.map(([d]) => d).join()) throw new Error(`${url} @${ts}: prints ${page.days.map(d => d.date).join(", ")}, not the days of ${id}`);
const ref = `page ${ts}`, rows = [], printed = {};
for (const [i, d] of page.days.entries()) {
  printed[i + 1] = d.label;
  for (const x of d.sets) rows.push({ day: i + 1, date: d.date, stage: x.stage, start: x.start, end: x.end, artist: x.artist, source_ref: ref });
}
mkdirSync(out, { recursive: true });
const cols = ["day", "date", "stage", "start", "end", "artist", "source_kind", "source_ref", "note"];
writeFileSync(join(out, "sheet.tsv"), [cols.join("\t"), ...rows.map(r => cols.map(c => c === "source_kind" ? "page" : r[c] ?? "").join("\t"))].join("\n") + "\n");
writeFileSync(join(out, "receipts.json"), JSON.stringify({ id, official,
  sources: [{ kind: "page", match: ref, url, captureTimestamp: ts, format: "defqon-2016", printed }],
  reviewedAt: new Date().toISOString().slice(0, 10) }, null, 1) + "\n");
console.log(`▸ ${id}: ${rows.length} rows (${page.segments.length} show segments, ${page.hosts.length} hosts left out) → ${out}`);
