#!/usr/bin/env node
// extract-dwp-lineup.mjs — a past Djakarta Warehouse Project's own lineup page
// (djakartawarehouse.com/lineup), read from the Wayback Machine as a LINEUP:
// one card per act, with no day, stage or time.
//
//   node scripts/historical/extract-dwp-lineup.mjs dwp-2018
//
// The page proves the edition by its header image, whose alt text prints the
// run and the venue ("10th Anniversary Edition 7,8,9 December 2018, GWK
// Cultural Park, …"), and by its title. The address serves every year, so an
// edition names its own window. The first capture taken after the last day is
// used; earlier ones in the window are diffed against it.
//
// Writes data/historical/sheets/<id>.lineup.tsv and data/historical/ledger/<id>.json.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { listCaptures, fetchCapture } from "./wayback.mjs";
import { EDITIONS } from "./editions.mjs";
import { plain } from "./awakenings-lineup.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const DWP_EDITIONS = {
  "dwp-2018": { url: "http://www.djakartawarehouse.com/lineup", from: "20181201", to: "20181211" },
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
// "… 7,8,9 December 2018, GWK …" in `year` → its dates, or null.
export function printedDays(text, year) {
  const m = /(?:^|\s)(\d{1,2}(?:,\s?\d{1,2})*) ([A-Z][a-z]+) (\d{4})(?:,|$)/.exec(String(text || ""));
  if (!m || +m[3] !== +year || !MONTHS.includes(m[2])) return null;
  const out = m[1].split(",").map(d => `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, "0")}-${d.trim().padStart(2, "0")}`);
  return out.every(d => { const t = new Date(d + "T12:00:00Z"); return !isNaN(t) && t.toISOString().slice(0, 10) === d; }) ? out : null;
}

export function parseDwpLineup(html, { year } = {}) {
  const text = String(html), title = plain(/<title>([\s\S]*?)<\/title>/i.exec(text)?.[1] || "");
  if (!/^Lineup - .*Djakarta Warehouse Project$/.test(title)) throw new Error(`dwp-lineup: the title "${title}" is not the festival's lineup page`);
  const printed = plain(/<img src="[^"]*event-info[^"]*" alt="([^"]*)"/.exec(text)?.[1] || ""), dates = printedDays(printed, year);
  if (!dates) throw new Error(`dwp-lineup: the header "${printed}" prints no dates in ${year}`);
  const cards = (text.match(/<div class="card-content">/g) || []).length;
  const acts = [...text.matchAll(/<h2 class="h2 card-content-heading">([\s\S]*?)<\/h2>/g)].map(m => plain(m[1]));
  if (!acts.length || acts.length !== cards || acts.some(a => !a)) throw new Error(`dwp-lineup: ${cards} cards, ${acts.filter(Boolean).length} names`);
  const dup = acts.find((a, i) => acts.indexOf(a) !== i);
  if (dup) throw new Error(`dwp-lineup: ${dup} is listed twice`);
  return { title, printed, dates, acts };
}

export async function extract(id) {
  const want = DWP_EDITIONS[id], ed = EDITIONS[id];
  if (!want || !ed) throw new Error(`unknown Djakarta Warehouse Project lineup edition ${id}`);
  const last = ed.dates.at(-1)[0].replace(/-/g, ""), considered = [];
  for (const c of await listCaptures(want.url.replace(/^https?:\/\//, ""), want.from, want.to)) {
    const got = await fetchCapture(c.timestamp, want.url);
    let page, why;
    try { page = parseDwpLineup(got.text, { year: ed.year }); } catch (e) { why = e.message; }
    const dated = !!page && JSON.stringify(page.dates) === JSON.stringify(ed.dates.map(([d]) => d));
    considered.push({ captureTimestamp: got.captureTimestamp, archivedUrl: got.archivedUrl, sha256: got.sha256, bytes: got.bytes,
      ...(got.via ? { via: got.via } : {}), title: page?.title ?? null, printedRun: page?.printed ?? null, dated, valid: dated,
      ...(why && { unread: why }), billings: dated ? page.acts.length : 0, page });
  }
  const chosen = considered.find(c => c.valid && c.captureTimestamp.slice(0, 8) > last);
  if (!chosen) throw new Error(`${id}: no capture taken after the festival proves the edition`);
  const diff = c => [...chosen.page.acts.filter(x => !c.page.acts.includes(x)).map(x => `added by the final: ${x}`), ...c.page.acts.filter(x => !chosen.page.acts.includes(x)).map(x => `removed by the final: ${x}`)];
  const ledger = { id, method: "official_lineup_html", official: want.url, format: "dwp-lineup",
    window: { from: want.from, to: want.to, why: "the address serves every year; the first capture after the last day is used" },
    chosen: chosen.captureTimestamp, archivedUrl: chosen.archivedUrl, sha256: chosen.sha256, title: chosen.title,
    ...(chosen.via ? { relayedVia: chosen.via } : {}),
    datesFrom: { page: "header", printed: chosen.printedRun, dates: `${chosen.page.dates[0]}..${chosen.page.dates.at(-1)}` },
    // The page prints no stage for any act.
    stageOrder: [],
    considered: considered.map(({ page, ...c }) => ({ ...c, diffVsChosen: page === chosen.page || !c.valid ? undefined : diff({ page }) })) };
  const rows = chosen.page.acts.map(artist => ({ artist, day: "", stage: "" })), cols = ["artist", "day", "stage"];
  mkdirSync(join(ROOT, "data/historical/sheets"), { recursive: true });
  mkdirSync(join(ROOT, "data/historical/ledger"), { recursive: true });
  writeFileSync(join(ROOT, `data/historical/sheets/${id}.lineup.tsv`), [cols.join("\t"), ...rows.map(r => cols.map(k => r[k]).join("\t"))].join("\n") + "\n");
  writeFileSync(join(ROOT, `data/historical/ledger/${id}.json`), JSON.stringify(ledger, null, 2) + "\n");
  return { ledger, rows };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ids = process.argv.slice(2);
  if (!ids.length) { console.error("usage: extract-dwp-lineup.mjs <edition-id>…"); process.exit(2); }
  for (const id of ids) {
    const { ledger, rows } = await extract(id);
    console.log(`▸ ${id} @${ledger.chosen}: ${rows.length} billings (${ledger.datesFrom.printed})`);
    for (const c of ledger.considered) console.log(`   ${c.captureTimestamp} valid=${c.valid} billings=${c.billings}${c.diffVsChosen ? ` diffs=${c.diffVsChosen.length}` : ""}`);
  }
}
