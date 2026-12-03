#!/usr/bin/env node
// extract-live-dataset.mjs — a finished 2026 festival's edition from the app's
// own live dataset (live-dataset.mjs), for a year whose schedule the app
// already carries row for row.
//
//   node scripts/historical/extract-live-dataset.mjs <edition-id>
//
// The edition must be registered in editions.mjs with method "live_dataset"
// and `dataset` naming the live registry id (edc-las-vegas-2026 → edc-lv-2026).
// Its registered dates, day labels and timezone must be the ones the live
// registry gives, or nothing is written.
//
// Writes data/historical/sheets/<id>.tsv (one row per set the app shows a
// time for, with the live act id), data/historical/ledger/<id>.json (the
// dataset's file, its own source notes verbatim, the hash of the derived
// rows, and every act left out because the app shows no time for it), and
// the edition's line in data/historical/expected-counts.json. Then run
// build-editions.mjs. Nothing in the live data is changed.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITIONS, dropReason } from "./editions.mjs";
import { METHOD, derive, sheetText, ledgerOf } from "./live-dataset.mjs";
import { buildEdition, droppedRows, readSheet } from "./build-editions.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const H = p => join(ROOT, "data/historical", p);

// What an edition's registry entry must agree with: the live dataset's days.
export function registryProblems(id, d) {
  const ed = EDITIONS[id], p = [];
  if (JSON.stringify(ed.dates) !== JSON.stringify(d.dates)) p.push(`${id}: registered dates ${JSON.stringify(ed.dates)}, the live dataset has ${JSON.stringify(d.dates)}`);
  if (JSON.stringify(ed.dayLabels || null) !== JSON.stringify(d.dayLabels)) p.push(`${id}: registered day labels differ from the live dataset's weekends`);
  if (ed.timezone !== d.timezone) p.push(`${id}: registered timezone ${ed.timezone}, the live dataset's is ${d.timezone}`);
  if (ed.year !== 2026 || d.dates.some(([x]) => !x.startsWith("2026-"))) p.push(`${id}: a live dataset edition is a 2026 edition`);
  return p;
}

// The locked counts the rows give: stages and sets kept per day, printed rows
// the founder rulings drop per day.
export function countsOf(id, d) {
  const n = EDITIONS[id].dates.length, kept = d.rows.filter(r => !dropReason(r.artist, r.stage));
  return {
    stages: new Set(kept.map(r => r.stage)).size,
    setsPerDay: Array.from({ length: n }, (_, i) => kept.filter(r => r.day === i + 1).length),
    droppedPerDay: Array.from({ length: n }, (_, i) => d.rows.filter(r => r.day === i + 1 && dropReason(r.artist, r.stage)).length),
  };
}

// The edition, sheet, ledger and counts the live dataset gives today, built in
// memory exactly as extract + build-editions.mjs would write them.
export function rederive(id, opts) {
  const d = derive(EDITIONS[id].dataset, opts);
  const sheet = sheetText(d), rows = parseSheet(sheet), ledger = ledgerOf(d);
  return { derived: d, problems: registryProblems(id, d), sheet, ledger: { ...ledger, dropped: droppedRows(rows) },
    edition: buildEdition(id, rows, ledger), counts: countsOf(id, d) };
}
const parseSheet = text => {
  const [head, ...lines] = text.split("\n").filter(Boolean), cols = head.split("\t");
  return lines.map(l => Object.fromEntries(l.split("\t").map((v, i) => [cols[i], v])));
};

// Every way a held live_dataset edition differs from what its live dataset
// gives today: its registry entry, sheet, ledger, edition file or locked
// counts. Empty means it re-derives exactly. `held` is { edition, sheet,
// ledger, expected } as checked in (sheet as text, the rest parsed).
export function driftOf(id, held, rebuilt = rederive(id)) {
  const p = [...rebuilt.problems];
  if (held.sheet !== rebuilt.sheet) p.push(`${id}: sheets/${id}.tsv is not what ${EDITIONS[id].dataset} gives today`);
  if (JSON.stringify(held.ledger) !== JSON.stringify(rebuilt.ledger)) p.push(`${id}: ledger/${id}.json is not what ${EDITIONS[id].dataset} gives today`);
  if (JSON.stringify(held.edition) !== JSON.stringify(rebuilt.edition)) {
    const a = held.edition || {}, b = rebuilt.edition, diff = [];
    for (const k of ["days", "stages", "artists", "sets", "provenance"]) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) diff.push(k);
    p.push(`${id}: editions/${id}.json is not what ${EDITIONS[id].dataset} gives today (${diff.join(", ") || "edition fields"} differ)`);
  }
  if (JSON.stringify(held.expected) !== JSON.stringify(rebuilt.counts)) p.push(`${id}: expected counts are not what ${EDITIONS[id].dataset} gives today`);
  return p;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const id = process.argv[2], ed = EDITIONS[id];
  if (!ed) { console.error(`${id}: not a registered edition (editions.mjs)`); process.exit(1); }
  if (ed.method !== METHOD || !ed.dataset) { console.error(`${id}: registered as ${ed.method}, not ${METHOD} with a dataset`); process.exit(1); }
  const d = derive(ed.dataset);
  const bad = registryProblems(id, d);
  if (bad.length) { bad.forEach(x => console.error("  ✗ " + x)); process.exit(1); }
  writeFileSync(H(`sheets/${id}.tsv`), sheetText(d));
  writeFileSync(H(`ledger/${id}.json`), JSON.stringify(ledgerOf(d), null, 2) + "\n");
  // The expected-counts line, replaced in place or added before the closing brace.
  const c = countsOf(id, d), file = H("expected-counts.json");
  const line = ` ${JSON.stringify(id)}: { "stages": ${c.stages}, "setsPerDay": [${c.setsPerDay.join(", ")}], "droppedPerDay": [${c.droppedPerDay.join(", ")}] }`;
  const lines = readFileSync(file, "utf8").replace(/\n$/, "").split("\n");
  const at = lines.findIndex(l => l.startsWith(` ${JSON.stringify(id)}:`));
  if (at >= 0) lines[at] = line + (lines[at].trimEnd().endsWith(",") ? "," : "");
  else {
    const close = lines.length - 1;
    if (lines[close] !== "}") throw new Error("expected-counts.json does not end with a closing brace");
    lines[close - 1] = lines[close - 1].replace(/,?$/, ",");
    lines.splice(close, 0, line);
  }
  const out = lines.join("\n") + "\n";
  JSON.parse(out);
  writeFileSync(file, out);
  console.log(`  ✓ ${id}: ${d.rows.length} rows from ${d.file} (${ed.dataset}), ${d.unconfirmed.length} without a time left out · ${c.stages} stages · sets/day ${c.setsPerDay.join(",")} · dropped/day ${c.droppedPerDay.join(",")}`);
}
