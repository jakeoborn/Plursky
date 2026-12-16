#!/usr/bin/env node
// test-fan-career.mjs — the Past Festivals "festival career" model, in Node.
//
// The career (historical.jsx _fanCareer) and what it is read from
// (photo-tag.jsx _histCareerSource) are pure enough to run without a browser:
// their source is lifted out of the .jsx files and run in a sandbox with a
// fake localStorage. It proves: a past-edition photo and a live festival's
// "seen" set land on the same festival year when both name it; an unsure tag
// names no act; a photo stamped with the festival on screen for want of a
// match, held for review, or placed off the venue is not a year you were
// there; a year that has not started is never counted; an act caught in two
// years ranks first; the archive snapshot's attendance counts too; and the
// "this week in festival history" pick and the tile line read as the library
// shows them.
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const fails = [];
let checks = 0;
const ok = (c, m) => { checks++; if (!c) fails.push(m); };

// The text of one top-level `function NAME(` or `const NAME =` in a file,
// up to its closing brace or semicolon.
function lift(src, name) {
  const fn = src.indexOf(`\nfunction ${name}(`);
  if (fn >= 0) {
    let i = src.indexOf("{", src.indexOf(")", fn)), depth = 0;
    // Default parameters hold braces: start from the body's own brace, the
    // first "{" after the parameter list closes at depth 0.
    let p = src.indexOf("(", fn), pd = 0;
    for (; p < src.length; p++) { if (src[p] === "(") pd++; else if (src[p] === ")" && --pd === 0) break; }
    i = src.indexOf("{", p);
    for (let j = i; j < src.length; j++) {
      if (src[j] === "{") depth++;
      else if (src[j] === "}" && --depth === 0) return src.slice(fn + 1, j + 1);
    }
  }
  const c = src.indexOf(`\nconst ${name} =`);
  if (c >= 0) return src.slice(c + 1, src.indexOf(";\n", c) + 1);
  throw new Error(`${name} not found`);
}

const H = read("historical.jsx"), P = read("photo-tag.jsx");
const code = [
  ...["_histFold", "_histNameKey", "_histTileLine"].map(n => lift(H, n)),
  ...["_histDate", "_histDateRange", "_histShortRange", "_histThisWeek", "_fanCareer"].map(n => lift(H, n)),
  lift(P, "_histCareerSource"),
  "Object.assign(globalThis, { _fanCareer, _histThisWeek, _histShortRange, _histTileLine, _histCareerSource, _histNameKey });",
].join("\n");

const store = {};
const sandbox = {
  localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } },
  getAttendedStore: () => JSON.parse(store.plursky_attended_v2 || "{}"),
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { _fanCareer, _histThisWeek, _histShortRange, _histTileLine, _histCareerSource, _histNameKey } = sandbox;

// ── fixtures: two EDC Las Vegas years in the library, one calendar-only
// year, and a live festival whose own data set names its acts ──
const day = (n, date) => ({ day: n, date, label: "Friday" });
const EDITIONS = [
  { id: "edc-las-vegas-2019", festivalId: "edc-lv", festivalName: "EDC Las Vegas", name: "EDC Las Vegas 2019", year: 2019, completeness: "complete_schedule", days: [day(1, "2019-05-17"), day(2, "2019-05-18")], counts: { stages: 8, artists: 200, sets: 240 } },
  { id: "edc-las-vegas-2026", festivalId: "edc-lv", festivalName: "EDC Las Vegas", name: "EDC Las Vegas 2026", year: 2026, completeness: "complete_schedule", days: [day(1, "2026-05-15")], counts: { stages: 8, artists: 210, sets: 250 } },
  { id: "acl-2024", festivalId: "acl", festivalName: "Austin City Limits", name: "Austin City Limits 2024", year: 2024, completeness: "lineup_only", days: [day(1, "2024-10-04")], counts: { stages: 0, artists: 120, sets: 0 } },
];
const CAL = { editions: [{ id: "das-energi-2018", festivalId: "das-energi", festivalName: "Das Energi", name: "Das Energi 2018", year: 2018, days: [day(1, "2018-08-10")] }] };
const DATA_SETS = {
  "edc-lv-2026": { config: { name: "EDC Las Vegas 2026", dayDates: { 1: { y: 2026, m: 4, d: 15 } } }, artists: [{ id: "n4", name: "Fisher" }, { id: "n9", name: "Kaskade" }] },
  "lost-lands-2027": { config: { name: "Lost Lands 2027", dayDates: { 1: { y: 2027, m: 8, d: 17 } } }, artists: [{ id: "x1", name: "Excision" }] },
  "ubbi-dubbi-2026": { config: { name: "Ubbi Dubbi 2026", dayDates: { 1: { y: 2026, m: 3, d: 25 } } }, artists: [{ id: "u1", name: "Kaskade" }] },
};
const NAMES = { "edc-las-vegas-2019": new Map([["edc-las-vegas-2019:fisher", "FISHER"], ["edc-las-vegas-2019:zedd", "Zedd"]]) };

const past = (fid, artistId, extra = {}) => ({ id: Math.random().toString(36).slice(2), kind: "photo", festivalId: fid, artistId, festivalStampSource: "past-edition", ...extra });
store.plursky_moments_v1 = JSON.stringify({
  "1": [
    past("edc-las-vegas-2019", "edc-las-vegas-2019:fisher"),
    past("edc-las-vegas-2019", "edc-las-vegas-2019:fisher"),
    past("edc-las-vegas-2019", "edc-las-vegas-2019:zedd", { tagAmbiguous: true }),   // unsure: a photo, no act
    past("das-energi-2018", null),                                                    // calendar-only year
    { id: "live1", kind: "photo", festivalId: "edc-lv-2026", artistId: "n9", festivalStampSource: "capture-time" },
    { id: "fb", kind: "photo", festivalId: "acl-2024", artistId: null, festivalStampSource: "active-fallback" },        // not placed
    { id: "rv", kind: "photo", festivalId: "acl-2024", artistId: null, festivalStampSource: "capture-time", festivalReview: { reason: "no-claimant" } },
    { id: "ov", kind: "photo", festivalId: "acl-2024", artistId: null, festivalStampSource: "capture-time", tagSource: "off_venue" },
    { id: "junk", festivalId: "not a year" },
  ],
});
store.plursky_attended_v2 = JSON.stringify({ "edc-lv-2026": { "1": ["n4"] }, "lost-lands-2027": { "1": ["x1"] } });
store.plursky_festival_archive_v1 = JSON.stringify({ "ubbi-dubbi-2026": { id: "ubbi-dubbi-2026", attended: { "1": ["u1"] } } });

const src = _histCareerSource();
ok(src.moments.length === 5, `source: ${src.moments.length} moments, want 5 (fallback, review, off-venue and junk left out)`);
ok(src.moments.filter(m => m.guess).length === 1, "source: the ambiguous tag is not marked a guess");
ok(JSON.stringify(src.attended["ubbi-dubbi-2026"]) === '["u1"]', "source: the archive snapshot's attendance is missing");

const today = new Date(2026, 11, 5);
const c = _fanCareer(src, { editions: EDITIONS, calendar: CAL, dataSets: DATA_SETS, names: NAMES, today });
const keys = c.years.map(y => y.key);
ok(JSON.stringify(keys) === JSON.stringify(["edc-lv-2026", "ubbi-dubbi-2026", "edc-lv-2019", "das-energi-2018"]), `years: ${keys.join(", ")}`);
const lv26 = c.years.find(y => y.key === "edc-lv-2026");
ok(lv26 && lv26.editionId === "edc-las-vegas-2026", "the live EDC year does not open its library edition");
ok(lv26 && lv26.photos === 1 && lv26.seen === 1 && lv26.acts.size === 2, `EDC 2026: ${lv26 && `${lv26.photos} photos, ${lv26.seen} seen, ${lv26.acts.size} acts`}`);
const lv19 = c.years.find(y => y.key === "edc-lv-2019");
ok(lv19 && lv19.photos === 3 && lv19.acts.size === 1, `EDC 2019: ${lv19 && `${lv19.photos} photos, ${lv19.acts.size} acts`} (the unsure Zedd photo must name no act)`);
ok(!c.years.some(y => y.key === "lost-lands-2027"), "a year that has not started is counted");
ok(!c.years.some(y => y.festivalId === "acl"), "a photo not placed at the festival made a year");
const ubbi = c.years.find(y => y.key === "ubbi-dubbi-2026");
ok(ubbi && ubbi.editionId === null && ubbi.festivalName === "Ubbi Dubbi", `a live-only year: ${ubbi && ubbi.festivalName}`);
ok(c.top[0] && c.top[0].name.toLowerCase() === "fisher" && c.top[0].years.length === 2 && c.repeat, `top act: ${c.top[0] && c.top[0].name} in ${c.top[0] && c.top[0].years.join(",")}`);
const kas = c.top.find(a => a.name === "Kaskade");
ok(kas && JSON.stringify(kas.years) === "[2026]", `Kaskade at Ubbi Dubbi and EDC in 2026 is one year, not two: ${kas && kas.years.join(",")}`);
ok(c.top[0] && c.top[0].name.toLowerCase() === "fisher", "an act at two festivals in one year outranks one caught across two years");
ok(c.festivals === 3 && c.photos === 5 && c.first && c.first.key === "das-energi-2018", `totals: ${c.festivals} festivals, ${c.photos} photos, first ${c.first && c.first.key}`);
ok(c.home && c.home.name === "EDC Las Vegas" && c.home.years.length === 2, "the home festival is not EDC Las Vegas, 2 years");

ok(_histNameKey("Rüfüs Du Sol") === _histNameKey("RUFUS DU SOL") && _histNameKey("きゃりーぱみゅぱみゅ") !== "", "an act's key folds accents and keeps a name in another script");
const empty = _fanCareer({ moments: [], attended: {} }, { editions: EDITIONS, today });
ok(empty.years.length === 0 && empty.top.length === 0 && !empty.first && !empty.home, "an empty source makes a career");

// ── this week in festival history, and a tile's words ──
const wk = _histThisWeek(EDITIONS, new Date(2026, 4, 15));
ok(JSON.stringify(wk.map(e => e.id)) === '["edc-las-vegas-2019"]', `this week (May 15, 2026): ${wk.map(e => e.id).join(", ")} (the 2026 edition is this year, not history)`);
ok(_histThisWeek(EDITIONS, new Date(2026, 6, 1)).length === 0, "this week picks a festival months away");
const ny = [{ ...EDITIONS[0], id: "nye-2019", year: 2019, days: [day(1, "2019-12-31")] }];
ok(_histThisWeek(ny, new Date(2026, 0, 2)).length === 1, "this week does not wrap across New Year");
ok(_histShortRange(EDITIONS[0].days) === "May 17–18", `short range: ${_histShortRange(EDITIONS[0].days)}`);
ok(_histShortRange([day(1, "2019-05-31"), day(2, "2019-06-02")]) === "May 31 – Jun 2", `short range across months: ${_histShortRange([day(1, "2019-05-31"), day(2, "2019-06-02")])}`);
ok(_histTileLine(EDITIONS[2]) === "120 acts · lineup only", `tile line: ${_histTileLine(EDITIONS[2])}`);
ok(_histTileLine({ ...EDITIONS[2], unofficialSource: { name: "jambase.com" } }) === "120 acts · lineup only", "a lineup-only tile from an article says unofficial");
ok(_histTileLine(EDITIONS[0]) === "2 days · 240 sets", `tile line: ${_histTileLine(EDITIONS[0])}`);
// Jake, 2026-12-11: "Don't say unofficial". No tile carries the word.
ok(_histTileLine({ ...EDITIONS[0], liveSource: { official: false, site: "fan.example" } }) === "2 days · 240 sets", "a year scheduled from a fan site says unofficial");
ok(_histTileLine({ ...EDITIONS[0], unofficialSource: { kind: "fan_timetable", name: "Clashfinder (fan-made)" } }) === "2 days · 240 sets", "a year from a fan timetable says unofficial");
ok(_histTileLine({ ...EDITIONS[0], liveSource: { official: true, site: "festival.example" } }) === "2 days · 240 sets", "a year from the festival's own schedule gains a label");

// ── a tile's big names are the top of its year poster's bill ──
// The index's top acts (build-editions.mjs topActs) and the cover's bill
// (historical.jsx _histBill) rank the same way, so the tile and the poster
// it opens never disagree on who leads.
{
  const { existsSync } = await import("node:fs");
  const hist = vm.createContext({});
  vm.runInContext([...["_histKeys", "_histReach", "_histBill"].map(n => lift(H, n)), "Object.assign(globalThis, { _histBill });"].join("\n"), hist);
  const D = f => new URL(`../data/historical/${f}`, import.meta.url);
  const index = JSON.parse(read("data/historical/index.json")).editions;
  ok(index.every(e => !e.top || (e.top.length >= 1 && e.top.length <= 3)), "a tile names more than three acts");
  ok(index.filter(e => e.top).length / index.length > 0.95, "most tiles name no acts");
  // Every row, so a tile can never drift from its poster.
  for (const m of index) {
    if (!existsSync(D(`editions/${m.id}.json`)) || !existsSync(D(`history/${m.festivalId}.json`))) continue;
    const bill = hist._histBill(JSON.parse(readFileSync(D(`editions/${m.id}.json`), "utf8")), JSON.parse(readFileSync(D(`history/${m.festivalId}.json`), "utf8")));
    const want = bill ? bill.xl.map(x => x.a.name) : [];
    ok(JSON.stringify(m.top || []) === JSON.stringify(want), `${m.id}: the tile names ${JSON.stringify(m.top)}, its poster leads with ${JSON.stringify(want)}`);
  }
}

if (fails.length) {
  console.error(`✗ fan career: ${fails.length} of ${checks} checks failed`);
  for (const f of fails) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`✓ fan career: ${checks} checks`);
