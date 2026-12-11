#!/usr/bin/env node
// Registry display text reads one way on every festival row (walkthrough W04,
// W05, 2026-12-08). The Browse list printed "Apr 30, 2027 – May 2, 2027" next
// to "Jul 30 – Aug 1, 2027", and "Tinker Field · Orlando" (no state) next to
// "Las Vegas Motor Speedway · Nevada" (a state, no city).
//
//   dates:    the year once, at the end, unless the range crosses a year
//             ("Dec 31, 2026 – Jan 1, 2027" keeps both).
//   location: "Venue · City, Region" or "City, Region/Country". A US venue
//             names its city and two-letter state; Canada its province code.
//             A bare country ("Hungary") is allowed only when the festival's
//             own page names no site (Ozora, Ultra South Africa), so it is
//             listed here by id rather than passed by a pattern.
//   JSON-LD:  a Canadian province is an addressRegion of CA, never a country.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./lib/load-registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const { REG } = loadRegistry(ROOT);
let checks = 0, failed = 0;
const ok = (c, m) => { checks++; if (!c) { failed++; console.log(`  ✗ ${m}`); } };

const COUNTRY_ONLY = new Set(["ozora-2027", "ultra-south-africa-2027"]);
const US = /^(AL|AK|AZ|AR|CA|CO|CT|DE|DC|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)$/;
const CA = /^(AB|BC|MB|NB|NL|NS|NT|NU|ON|PE|QC|SK|YT)$/;

for (const f of REG) {
  const c = f.config, id = c.id;
  const d = String(c.dates || "");
  const yrs = d.match(/\b20\d\d\b/g) || [];
  if (yrs.length > 1) ok(new Set(yrs).size === yrs.length, `${id}: dates "${d}" repeats the year; write it once at the end`);
  const loc = String(c.location || "");
  if (!loc) continue;
  const where = loc.includes("·") ? loc.split("·").pop().trim() : loc.trim();
  const parts = where.split(",").map(s => s.trim()).filter(Boolean);
  if (COUNTRY_ONLY.has(id)) { ok(parts.length === 1, `${id}: listed as country-only but location is "${loc}"`); continue; }
  ok(parts.length >= 2, `${id}: location "${loc}" names no city and region/country`);
  if (f.region === "North America" && parts.length >= 2) {
    ok(US.test(parts[1]) || CA.test(parts[1]) || parts[1] === "Mexico", `${id}: North American location "${loc}" should end in a state or province code`);
  }
}

// JSON-LD on the generated pages: no province as a country.
for (const dir of readdirSync(join(ROOT, "f"), { withFileTypes: true }).filter(e => e.isDirectory())) {
  const p = join(ROOT, "f", dir.name, "index.html");
  if (!existsSync(p)) continue;
  const html = readFileSync(p, "utf8");
  for (const m of html.matchAll(/"addressCountry":\s*"([^"]+)"/g)) ok(!CA.test(m[1]) || m[1] === "CA", `/f/${dir.name}/: addressCountry "${m[1]}" is a province`);
}

// Mutation: the rule must catch the old strings.
{
  const before = failed;
  const yrs = "Apr 30, 2027 – May 2, 2027".match(/\b20\d\d\b/g);
  if (new Set(yrs).size === yrs.length) failed++;
  const parts = "Tinker Field · Orlando".split("·").pop().split(",").filter(Boolean);
  if (parts.length >= 2) failed++;
  ok(failed === before, "mutation: the old strings would pass the rule");
}

if (failed) { console.log(`  ✗ registry text: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ registry text: ${checks} checks (dates name the year once, locations name city and region, no province as a country; mutation caught)`);
