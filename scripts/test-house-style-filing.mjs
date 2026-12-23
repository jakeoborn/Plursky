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

// A fixture edition for the end-to-end check through buildEdition.
const { EDITIONS } = await import(pathToFileURL(join(ROOT, "scripts/historical/editions.mjs")).href);
const FIX = "house-style-fixture-2024";
EDITIONS[FIX] = { ...EDITIONS["groove-cruise-2025"], id: FIX, billedWithoutTime: true, exclude: {} };

// The registry's key for a performer name, to check both paths credit the same artists.
const { keyOf } = await import(pathToFileURL(join(ROOT, "scripts/build-artist-registry.mjs")).href);
const REAL = JSON.parse(readFileSync(join(ROOT, "data/artists/overrides.json"), "utf8")).billing || [];

function checks({ ruledBilling, houseStyleNames, filingSource, fanFilable, buildEdition, artistKey }) {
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
  want(filingSource({ kind: "fan_timetable", url: A }) === A, "a one-page fan timetable files from its own page");
  want(filingSource({ kind: "press", url: A }) === null, "a press schedule is not a fan timetable and files nothing");
  want(!fanFilable({ ...RULINGS[0], setTag: "Sunrise Set" }) && houseStyleNames(A, [{ ...RULINGS[0], setTag: "Sunrise Set" }]).size === 0, "a set-tag ruling is not filed by house style");
  const M2 = "https://clashfinder.com/m/edition-m-w2/";
  const multi = { kind: "fan_timetable", url: A, parts: [{ url: A }, { url: M2 }] };
  want(filingSource(multi) === null, "a multipart timetable files nothing (it cannot say which page a row came from)");
  want(houseStyleNames(filingSource(multi), [...RULINGS, { printed: "Weekend Two (House)", performers: [{ name: "Weekend Two", role: "performer" }], source: M2 }]).size === 0,
    "second-part witness: a ruling citing a multipart edition's second page files nothing");
  // End to end: the timetable's timed row files under the ruled name; the same
  // act billed only (from a separate lineup sheet) keeps its printed name.
  const ed = buildEdition(FIX, [{ day: "1", stage: "Main", artist: "Solo (House)", start: "20:00", end: "21:00" },
    { day: "1", stage: "Main", artist: "Solo (House)", untimed: "1" }], { source: { kind: "fan_timetable", url: A } }, RULINGS);
  const setOf = kind => ed.sets.find(x => x.id === `${FIX}:d1:main:${kind}:solo-house`);
  want(setOf("2000")?.artistId === `${FIX}:solo` && setOf("2000")?.billing === "Solo (House)", "a timed timetable row files under the ruled name and keeps its printing");
  want(setOf("billed")?.artistId === `${FIX}:solo-house`, "a billed-only row (from a lineup sheet) is not filed by the timetable's ruling");
  // Host w/ guest and b2b: the edition credits each ruled performer, the same
  // keys the registry credits for that ruling (not one composite key).
  const shapes = buildEdition(FIX, [{ day: "1", stage: "Main", artist: "Host w/ Guest (Trance)", start: "20:00", end: "21:00" },
    { day: "1", stage: "Main", artist: "One b2b Two (Techno)", start: "21:00", end: "22:00" }], { source: { kind: "fan_timetable", url: A } }, RULINGS);
  const perf = name => shapes.artists.find(x => x.name === name)?.performers?.join("+");
  want(perf("Host w/ Guest") === ["Host", "Guest"].map(keyOf).join("+"), `a host-with-guest ruling credits host and guest as the registry does (got ${perf("Host w/ Guest")})`);
  want(perf("One b2b Two") === ["One", "Two"].map(keyOf).join("+"), `a b2b ruling credits each artist as the registry does (got ${perf("One b2b Two")})`);
  // The same act name as a plain row and as a ruled one: each row keeps its own
  // credits, whichever the source lists first, and the artist ids do not move.
  const plain = { day: "1", stage: "Main", artist: "Host w/ Guest", start: "18:00", end: "19:00" };
  const ruledRow = { day: "1", stage: "Main", artist: "Host w/ Guest (Trance)", start: "20:00", end: "21:00" };
  const both = [[plain, ruledRow], [ruledRow, plain]].map(rows => {
    const e = buildEdition(FIX, rows, { source: { kind: "fan_timetable", url: A } }, RULINGS);
    return Object.fromEntries(e.sets.map(s => { const a = e.artists.find(x => x.id === s.artistId); return [s.start, `${a.id}|${a.performers.join("+")}`]; }));
  });
  const credits = x => String(x).split("|")[1];
  for (const [i, first] of ["plain", "ruled"].entries()) {
    want(credits(both[i]["20:00"]) === ["Host", "Guest"].map(keyOf).join("+"), `${first} row first: the ruled row credits host and guest (got ${both[i]["20:00"]})`);
    want(credits(both[i]["18:00"]) === artistKey("Host w/ Guest"), `${first} row first: the plain row keeps its own reading (got ${both[i]["18:00"]})`);
  }
  want(both[0]["18:00"] === both[1]["18:00"] && both[0]["20:00"] === both[1]["20:00"], "artist ids and credits do not depend on row order");
  // Every real ruling a fan page could back keys its performers the same way on both paths.
  const off = REAL.filter(fanFilable).flatMap(o => o.performers).filter(p => artistKey(p.name) !== keyOf(p.name)).map(p => p.name);
  want(off.length === 0, `edition and registry key these ruled performers differently: ${off.slice(0, 5).join(", ")}`);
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
  ["any ruling applies to any edition", "[].concat(o.source).includes(src) && fanFilable(o)", "fanFilable(o)"],
  ["a ruling with no lineup spelling is filed anyway", "return !o.setTag && ruledBilling(o) !== null;", "return !o.setTag;"],
  ["a set-tag ruling is filed", "return !o.setTag && ruledBilling(o) !== null;", "return ruledBilling(o) !== null;"],
  ["a press schedule files like a fan timetable", 'return source?.kind === "fan_timetable" && source.url', "return source?.url"],
  ["b2b files under the first name only", 'return by("b2b").join(" b2b ");', 'return by("b2b")[0];'],
  ["a guest is dropped", 'return [by("performer")[0], ...by("guest")].join(" w/ ");', 'return by("performer")[0];'],
  ["a multipart timetable files from its first page", "source.url && !(source.parts && source.parts.length) ? source.url : null;", "source.url ? source.url : null;"],
  ["billed-only rows are filed too", "const ruled = !billedOnly && ruledBy.get(r.artist) || null;", "const ruled = ruledBy.get(r.artist) || null;"],
  ["a ruled billing is keyed as one composite act", "performers = ruled ? ruled.performers.map(p => artistKey(p.name)) : read;", "performers = read;"],
  ["a ruled act shares the plain act of its name (first row wins)", "own ? x.id === own : x.key === artistKey(name) && !apart.has(x.id)", "x.key === artistKey(name)"],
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
