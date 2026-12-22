#!/usr/bin/env node
// A fan timetable's house style ("Diplo (Moombahton/Electronic/Trap House)")
// is ruled per billing in data/artists/overrides.json, citing the timetable.
// build-editions.mjs files such a billing under its ruled name, and only when
// the ruling cites THIS edition's own timetable: each fan timetable stands on
// its own, never a blanket acceptance across editions.
//
// Checks the two helpers, then mutates build-editions.mjs to show each check
// fails when the rule it guards is broken.
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC_FILE = join(ROOT, "scripts/historical/build-editions.mjs");
const A = "https://clashfinder.com/m/edition-a/", B = "https://clashfinder.com/m/edition-b/";
const RULINGS = [
  { printed: "Solo (House)", performers: [{ name: "Solo", role: "performer" }], source: A },
  { printed: "One b2b Two (Techno)", performers: [{ name: "One", role: "b2b" }, { name: "Two", role: "b2b" }], source: A },
  { printed: "Host w/ Guest (Trance)", performers: [{ name: "Host", role: "performer" }, { name: "Guest", role: "guest" }], source: A },
  { printed: "Left + Right (House)", performers: [{ name: "Left", role: "cobilled" }, { name: "Right", role: "cobilled" }], source: A },
  { printed: "Other (Bass)", performers: [{ name: "Other", role: "performer" }], source: B },
];

function checks({ ruledBilling, houseStyleNames, filingSource }) {
  const bad = [];
  const want = (cond, msg) => { if (!cond) bad.push(msg); };
  want(ruledBilling(RULINGS[0]) === "Solo", "one performer files under its name");
  want(ruledBilling(RULINGS[1]) === "One b2b Two", "a b2b files as each artist, joined by b2b");
  want(ruledBilling(RULINGS[2]) === "Host w/ Guest", "a guest files after the performer with w/");
  want(ruledBilling(RULINGS[3]) === null, "a shape with no lineup spelling (cobilled) is not filed");
  const a = houseStyleNames(A, RULINGS), b = houseStyleNames(B, RULINGS), none = houseStyleNames(null, RULINGS);
  want(a.get("Solo (House)") === "Solo" && a.size === 3, `edition A files its own three rulings (got ${a.size})`);
  want(!a.has("Other (Bass)"), "a ruling citing edition B never files rows on edition A");
  want(b.size === 1 && b.get("Other (Bass)") === "Other", "edition B files only its own ruling");
  want(none.size === 0, "an edition with no fan timetable (official) files nothing by house style");
  want(filingSource({ url: A }) === A, "a one-page fan timetable files from its own page");
  const M2 = "https://clashfinder.com/m/edition-m-w2/";
  const multi = { url: A, parts: [{ url: A }, { url: M2 }] };
  want(filingSource(multi) === null, "a multipart timetable files nothing (it cannot say which page a row came from)");
  want(houseStyleNames(filingSource(multi), [...RULINGS, { printed: "Weekend Two (House)", performers: [{ name: "Weekend Two", role: "performer" }], source: M2 }]).size === 0,
    "second-part witness: a ruling citing a multipart edition's second page files nothing");
  return bad;
}

async function load(text) {
  const tmp = join(dirname(SRC_FILE), `.house-style-mutant-${process.pid}.mjs`);
  writeFileSync(tmp, text);
  try { return await import(pathToFileURL(tmp).href + `?t=${Date.now()}`); } finally { rmSync(tmp, { force: true }); }
}

const src = readFileSync(SRC_FILE, "utf8");
const real = checks(await import(pathToFileURL(SRC_FILE).href));
if (real.length) { console.error(`  ✗ house-style filing: ${real.join("; ")}`); process.exit(1); }

const MUTANTS = [
  ["any ruling applies to any edition", "if ([].concat(o.source).includes(src))", "if (true)"],
  ["a ruling with no lineup spelling is filed anyway", "{ const b = ruledBilling(o); if (b) m.set(o.printed, b); }", "{ m.set(o.printed, ruledBilling(o)); }"],
  ["b2b files under the first name only", 'return by("b2b").join(" b2b ");', 'return by("b2b")[0];'],
  ["a guest is dropped", 'return [by("performer")[0], ...by("guest")].join(" w/ ");', 'return by("performer")[0];'],
  ["a multipart timetable files from its first page", "return source?.url && !(source.parts && source.parts.length) ? source.url : null;", "return source?.url || null;"],
  ["every shape is filed", "  return null;\n}", '  return o.performers.map(p => p.name).join(" + ");\n}'],
];
let caught = 0;
for (const [name, from, to] of MUTANTS) {
  if (!src.includes(from)) { console.error(`  ✗ house-style filing: mutation "${name}" no longer matches the source`); process.exit(1); }
  const failed = checks(await load(src.replace(from, to))).length > 0;
  if (failed) caught++; else console.error(`  ✗ house-style filing: mutation "${name}" was not caught`);
}
if (caught !== MUTANTS.length) process.exit(1);
console.log(`  ✓ house-style filing: per-edition only, b2b and guests spelled as a lineup prints them; ${caught}/${MUTANTS.length} mutations caught`);
