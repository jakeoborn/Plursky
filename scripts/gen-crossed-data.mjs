#!/usr/bin/env node
// crossed/editions.json: every past festival year on one small list, for the
// picker on /crossed/. The schedules themselves are the archive's own files
// (data/historical/editions/), fetched one at a time.  --check only compares.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const J = p => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const cal = new Map(J("data/historical/scan-calendar.json").editions.map(e => [e.id, e]));
const r5 = n => Math.round(n * 1e4) / 1e4;
const rows = J("data/historical/index.json").editions.map(e => {
  const c = cal.get(e.id) || {}, g = c.gps;
  // days as "date|label", in day order (day numbers are 1..n without gaps, checked here)
  e.days.forEach((d, i) => { if (d.day !== i + 1) throw new Error(`${e.id}: day ${d.day} at position ${i + 1}`); });
  return [e.id, e.name, e.festivalName, e.year, e.days.map(d => `${d.date}|${d.label || ""}`), g ? [r5(g.lat), r5(g.lng), Math.round((g.onSiteRadiusMi || 0.5) * 1.609 * 100) / 100] : 0, e.completeness === "lineup_only" ? 0 : 1, (e.counts || {}).sets || (e.counts || {}).artists || 0];
}).sort((a, b) => b[3] - a[3] || a[2].localeCompare(b[2]) || a[0].localeCompare(b[0]));
const out = `{"v":1,"editions":[\n${rows.map(r => JSON.stringify(r)).join(",\n")}\n]}\n`;
const file = join(ROOT, "crossed/editions.json");
if (process.argv.includes("--check")) {
  if (!existsSync(file) || readFileSync(file, "utf8") !== out) { console.log("✗ crossed data: crossed/editions.json is stale — run node scripts/gen-crossed-data.mjs"); process.exit(1); }
  console.log(`✓ crossed data: ${rows.length} festival years current`);
} else { writeFileSync(file, out); console.log(`crossed/editions.json: ${rows.length} festival years, ${(out.length / 1024).toFixed(0)} KB`); }
