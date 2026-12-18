#!/usr/bin/env node
// build-artist-history.mjs — edition files → one small history file per festival.
//
//   node scripts/historical/build-artist-history.mjs [--check]
//
// Writes data/historical/history/<festivalId>.json:
//   { festivalId, years: [2026, 2025, …],
//     artists: { <performer key>: { y: [years at this festival], n: bookings in the whole archive,
//                                   h: years it played a headline slot, archive-wide (left out when 0) } } }
//
// The past-edition page reads it for two things only: the "Also here" years
// under each act (y, other years of the same festival that Plursky holds), and
// how large an act is set on the year's poster bill (n, how many editions
// across every festival in the archive list that performer). Both are counts
// of what the archive holds, never a claim about a debut or a headline slot:
// many years are partial lineups. h (headline slots read from set times, see
// night-closers.mjs) leads a lineup-only year's bill, where no set times say
// who closed the night. Generated, so a hand edit fails --check.
// build-editions.mjs runs this after it writes the editions, so a new year
// can never leave the history stale.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, unlinkSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { headCounts } from "./night-closers.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const H = p => join(ROOT, "data/historical", p);

export function buildHistory(editions) {
  const total = new Map();                    // performer key → editions listing it, archive-wide
  const byFest = new Map();                   // festivalId → { years:Set, keys: Map<key, Set<year>> }
  for (const e of editions) {
    if (e.status === "canceled") continue;    // never ran: not a year the library lists
    const fid = e.festivalId || e.id.replace(/-\d{4}$/, "");
    if (!byFest.has(fid)) byFest.set(fid, { years: new Set(), keys: new Map() });
    const f = byFest.get(fid);
    f.years.add(e.year);
    const seen = new Set();
    for (const a of e.artists || []) for (const k of (a.performers && a.performers.length ? a.performers : [a.key])) {
      if (!k || seen.has(k)) continue;
      seen.add(k);
      if (!f.keys.has(k)) f.keys.set(k, new Set());
      f.keys.get(k).add(e.year);
    }
    for (const k of seen) total.set(k, (total.get(k) || 0) + 1);
  }
  const heads = headCounts(editions);
  const out = {};
  for (const [fid, f] of [...byFest].sort((a, b) => a[0].localeCompare(b[0]))) {
    const artists = {};
    for (const k of [...f.keys.keys()].sort()) artists[k] = { y: [...f.keys.get(k)].sort((a, b) => b - a), n: total.get(k), ...(heads.get(k) && { h: heads.get(k) }) };
    out[fid] = { festivalId: fid, years: [...f.years].sort((a, b) => b - a), artists };
  }
  return out;
}

export function readEditions() {
  const dir = H("editions");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter(f => f.endsWith(".json")).sort()
    .map(f => JSON.parse(readFileSync(join(dir, f), "utf8")));
}

// Returns the number of files that differ (check) or 0 after writing.
export function writeHistory({ check = false, log = console.log } = {}) {
  const built = buildHistory(readEditions());
  const dir = H("history");
  if (!check) mkdirSync(dir, { recursive: true });
  let bad = 0;
  const want = new Set();
  for (const [fid, h] of Object.entries(built)) {
    const file = join(dir, `${fid}.json`), body = JSON.stringify(h) + "\n";
    want.add(`${fid}.json`);
    if (check) {
      if (!existsSync(file) || readFileSync(file, "utf8") !== body) { bad++; console.error(`  ✗ history/${fid}.json is not what the editions build — rerun build-artist-history.mjs`); }
    } else writeFileSync(file, body);
  }
  for (const f of (existsSync(dir) ? readdirSync(dir) : []).filter(f => f.endsWith(".json") && !want.has(f))) {
    if (check) { bad++; console.error(`  ✗ history/${f} has no edition — rerun build-artist-history.mjs`); }
    else unlinkSync(join(dir, f));
  }
  log(`  ✓ artist history: ${Object.keys(built).length} festivals${check ? (bad ? "" : " match their editions") : " written"}`);
  return bad;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(writeHistory({ check: process.argv.includes("--check") }) ? 1 : 0);
}
