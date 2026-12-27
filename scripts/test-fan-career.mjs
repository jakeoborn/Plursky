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
{ // One year per festival first: three DWP Decembers don't fill the row.
  const dec = (id, name, y) => ({ ...EDITIONS[0], id, festivalId: name.toLowerCase(), festivalName: name, year: y, days: [day(1, `${y}-12-07`)] });
  const w = _histThisWeek([dec("dwp-2024", "DWP", 2024), dec("dwp-2019", "DWP", 2019), dec("dwp-2017", "DWP", 2017), dec("x-2015", "Other", 2015)], new Date(2026, 11, 7));
  ok(JSON.stringify(w.map(e => e.id)) === '["dwp-2024","x-2015","dwp-2019","dwp-2017"]', `this week repeats a festival before showing another: ${w.map(e => e.id).join(", ")}`);
}
const ny = [{ ...EDITIONS[0], id: "nye-2019", year: 2019, days: [day(1, "2019-12-31")] }];
ok(_histThisWeek(ny, new Date(2026, 0, 2)).length === 1, "this week does not wrap across New Year");
ok(_histShortRange(EDITIONS[0].days) === "May 17–18", `short range: ${_histShortRange(EDITIONS[0].days)}`);
ok(_histShortRange([day(1, "2019-05-31"), day(2, "2019-06-02")]) === "May 31 – Jun 2", `short range across months: ${_histShortRange([day(1, "2019-05-31"), day(2, "2019-06-02")])}`);
ok(_histTileLine(EDITIONS[2]) === "120 acts · lineup only", `tile line: ${_histTileLine(EDITIONS[2])}`);
ok(_histTileLine({ ...EDITIONS[2], unofficialSource: { name: "jambase.com" } }) === "120 acts · lineup only", "a lineup-only tile from an article says unofficial");
ok(_histTileLine(EDITIONS[0]) === "2 days · 240 sets", `tile line: ${_histTileLine(EDITIONS[0])}`);
// Jake, 2026-12-11: "Don't say unofficial". No tile carries the word.
ok(_histTileLine({ ...EDITIONS[0], liveSource: { official: false, site: "fan.example" } }) === "2 days · 240 sets", "a year scheduled from a fan site says unofficial");
ok(_histTileLine({ ...EDITIONS[0], unofficialSource: { kind: "fan_timetable", name: "Clashfinder" } }) === "2 days · 240 sets", "a year from a fan timetable says unofficial");
ok(_histTileLine({ ...EDITIONS[0], liveSource: { official: true, site: "festival.example" } }) === "2 days · 240 sets", "a year from the festival's own schedule gains a label");

// ── a tile's big names are the top of its year poster's bill ──
// The index's top acts (build-editions.mjs topActs) and the cover's bill
// (historical.jsx _histBill) rank the same way, so the tile and the poster
// it opens never disagree on who leads.
{
  const { existsSync } = await import("node:fs");
  const hist = vm.createContext({});
  vm.runInContext([...["_histMinutes", "_histKeys", "_histReach", "_histClosers", "_HIST_NOT_ACTS", "_histNotAct", "_HIST_NEAR", "_histHeadsNear", "_histBill"].map(n => lift(H, n)), "Object.assign(globalThis, { _histNotAct, _histHeadsNear, _HIST_NEAR });", "Object.assign(globalThis, { _histBill });"].join("\n"), hist);
  const D = f => new URL(`../data/historical/${f}`, import.meta.url);
  const index = JSON.parse(read("data/historical/index.json")).editions;
  ok(index.every(e => !e.top || (e.top.length >= 1 && e.top.length <= 3)), "a tile names more than three acts");
  ok(index.filter(e => e.top).length / index.length > 0.95, "most tiles name no acts");
  // Every row, so a tile can never drift from its poster.
  for (const m of index) {
    if (!existsSync(D(`editions/${m.id}.json`)) || !existsSync(D(`history/${m.festivalId}.json`))) continue;
    const bill = hist._histBill(JSON.parse(readFileSync(D(`editions/${m.id}.json`), "utf8")), JSON.parse(readFileSync(D(`history/${m.festivalId}.json`), "utf8")), m.completeness === "lineup_only", m.year);
    const want = bill ? bill.xl.map(x => x.a.name) : [];
    ok(JSON.stringify(m.top || []) === JSON.stringify(want), `${m.id}: the tile names ${JSON.stringify(m.top)}, its poster leads with ${JSON.stringify(want)}`);
  }

  // ── the bill leads with each night's headline slots (2026-12-16) ──
  // Jake: ACL 2025 led with Zeds Dead over Sabrina Carpenter and Hozier,
  // because archive bookings favour DJs. The set times say who closed.
  vm.runInContext(["_histClosers"].map(n => lift(H, n)).join("\n") + "\nObject.assign(globalThis, { _histClosers });", hist);
  const { nightClosers } = await import("./historical/night-closers.mjs");
  const S = (artistId, day, stageId, start, end) => ({ artistId, day, stageId, start, end });
  const fx = { rolloverHour: 6, sets: [
    S("a", 1, "main", "18:00", "19:00"), S("b", 1, "main", "19:15", "20:15"), S("head", 1, "main", "20:30", "22:15"),
    S("tent1", 1, "tent", "19:00", "20:00"), S("tentclose", 1, "tent", "21:00", "22:00"),
    S("early", 1, "kids", "15:00", "16:00"),
    S("dj1", 1, "dj", "20:00", "21:00"), S("dj2", 1, "dj", "21:00", "22:00"), S("sunrise", 1, "dj", "22:00", "01:00"),
    S("late", 2, "main", "23:00", "01:00"), S("x", 2, "main", "20:30", "21:30"), S("y", 2, "main", "21:45", "22:45"),
    S("open", 3, "main", "20:00", null), S("z", 3, "main", "18:45", "19:45"),
    S("blank", 3, "main", "", ""), S("nostart", 3, "tent", null, null),
  ] };
  const app = hist._histClosers(fx), node = nightClosers(fx);
  ok(app.get("head") && app.get("head").head, "a long last set on its stage is not a headline slot");
  ok(app.get("tentclose") && !app.get("tentclose").head, "a stage's closer at its usual length is a headline slot, or not a closer");
  ok(!app.has("early"), "a stage that shut at dinner counts as closing the night");
  ok(!app.has("a") && !app.has("b") && !app.has("tent1"), "an earlier set counts as closing the night");
  ok(app.get("late") && app.get("late").head, "a set past midnight (before the rollover) is not the night's close");
  ok(app.has("open") && app.get("open").head, "a closing set with no end time on a band stage is not a headline slot");
  ok(app.get("sunrise") && !app.get("sunrise").head, "a long closing set on a back-to-back DJ stage reads as a headline slot");
  ok(!app.has("blank") && !app.has("nostart"), "a set with a blank start time reads as midnight and closes the night");
  ok(JSON.stringify([...app]) === JSON.stringify([...node]), `the app and the tiles read closers differently: ${JSON.stringify([...app])} vs ${JSON.stringify([...node])}`);
  ok(hist._histClosers({ sets: [] }).size === 0 && hist._histClosers({ artists: [] }).size === 0, "a year without set times has closers");
  // Every year: the app's rule and the build's rule agree.
  for (const m of index) {
    if (!existsSync(D(`editions/${m.id}.json`))) continue;
    const ed = JSON.parse(readFileSync(D(`editions/${m.id}.json`), "utf8"));
    ok(JSON.stringify([...hist._histClosers(ed)]) === JSON.stringify([...nightClosers(ed)]), `${m.id}: the app and the tiles read its closers differently`);
  }
  // The case Jake raised: ACL 2025's headliners lead its bill, Zeds Dead does not.
  if (existsSync(D("editions/acl-2025.json")) && existsSync(D("history/acl.json"))) {
    const bill = hist._histBill(JSON.parse(readFileSync(D("editions/acl-2025.json"), "utf8")), JSON.parse(readFileSync(D("history/acl.json"), "utf8")));
    const big = [...bill.xl, ...bill.l].map(x => x.a.name);
    ok(["SABRINA CARPENTER", "HOZIER", "THE STROKES", "THE KILLERS", "LUKE COMBS", "JOHN SUMMIT"].every(n => big.includes(n)), `ACL 2025's headliners are not its two biggest rows: ${big.join(", ")}`);
    ok(!bill.xl.some(x => x.a.name === "ZEDS DEAD"), "ACL 2025 still leads with Zeds Dead");
    ok(bill.byNight === true, "a year with headline slots does not say they lead its bill");
  }
  // The review's cases (2026-12-17): main stage first, and a dance festival
  // whose stages all close at sunrise keeps its archive order.
  const top = id => (index.find(e => e.id === id) || {}).top || null;
  const has = (id, names) => { const t = top(id); if (t) ok(names.every(n => t.includes(n)), `${id} leads with ${t.join(", ")}, not ${names.join(", ")}`); };
  has("coachella-2023", ["Bad Bunny", "Frank Ocean"]);
  has("outside-lands-2024", ["The Killers", "Sabrina Carpenter"]);
  has("edc-las-vegas-2025", ["Armin van Buuren", "Tiësto"]);
  // A lineup-only year leads with acts that headlined other years (2026-12-17):
  // archive bookings alone led ACL 2010 with deadmau5 over The Strokes.
  // Only headline slots within two years count: Mumford & Sons, a small act
  // in 2010 who headlined from 2015, does not lead Lollapalooza 2010.
  has("acl-2010", ["The Strokes", "The Black Keys"]);
  // Lollapalooza 2010 has its set times now (2026-12-26): it leads with the
  // acts that closed its two biggest stages with two-hour sets.
  has("lollapalooza-2010", ["Green Day", "Lady Gaga", "Soundgarden"]);
  { const t = top("lollapalooza-2010"); if (t) ok(!t.includes("Mumford & Sons"), "Lollapalooza 2010 leads with Mumford & Sons, who headlined years later"); }
  has("sziget-2022", ["Dua Lipa"]);
  ok(hist._histHeadsNear([2023, 2015, 2012], 2010) === 1 && hist._histHeadsNear(null, 2010) === 0, "headline years count outside two years of the year shown");
  { const nc = await import("./historical/night-closers.mjs"); ok(nc.NEAR === hist._HIST_NEAR, "the app and the tiles count headline years over different windows"); }
  // Festival attractions and placeholders are never acts on a bill.
  for (const n of ["Donavan's Yard", "Psychedelic Friendship Bingo", "Special Guest", "TBA", "Silent Disco"]) ok(hist._histNotAct(n), `${n} reads as an act`);
  for (const n of ["Bingo Players", "Ceremony", "Silent Servant", "Special Request", "Closing Time"]) ok(!hist._histNotAct(n), `${n} reads as not an act`);
  if (existsSync(D("editions/coachella-2023.json")) && existsSync(D("history/coachella.json"))) {
    const b = hist._histBill(JSON.parse(readFileSync(D("editions/coachella-2023.json"), "utf8")), JSON.parse(readFileSync(D("history/coachella.json"), "utf8")), false, 2023);
    ok(![...b.xl, ...b.l, ...b.m].some(x => /donavan/i.test(x.a.name)), "Coachella 2023's bill lists Donavan's Yard");
  }
  {
    const nc = await import("./historical/night-closers.mjs");
    for (const n of ["Donavan's Yard", "Bingo Players", "Special Guest: Sub Focus", "SURPRISE TBA", "Surprise (possibly X)", "The Performer Plug In Showcase", "MKE Live Groove: Friday", "School of Rock", "School of Rock AllStars", "Old School of Rock Band", "Ceremony"]) ok(nc.notAct(n) === hist._histNotAct(n), `the app and the tiles disagree on whether ${n} is an act`);
  }
  if (existsSync(D("editions/edc-las-vegas-2025.json")) && existsSync(D("history/edc-lv.json")))
    ok(hist._histBill(JSON.parse(readFileSync(D("editions/edc-las-vegas-2025.json"), "utf8")), JSON.parse(readFileSync(D("history/edc-lv.json"), "utf8"))).byNight === false, "EDC 2025, with no headline slot, says headline slots lead its bill");
  // A tent's headline slot ranks below the main stage's.
  const fx2 = { rolloverHour: 6, sets: [
    S("m0", 1, "main", "16:00", "16:45"), S("m1", 1, "main", "17:30", "18:15"), S("mHead", 1, "main", "20:00", "22:00"),
    S("t0", 1, "tent", "17:00", "17:45"), S("t1", 1, "tent", "18:00", "18:45"), S("tHead", 1, "tent", "20:00", "21:15"),
  ] };
  const c2 = hist._histClosers(fx2);
  ok(c2.get("mHead").head && c2.get("tHead").head && c2.get("mHead").stage > c2.get("tHead").stage, `the main stage's headliner does not outrank the tent's: ${JSON.stringify([...c2])}`);
  ok(JSON.stringify([...c2]) === JSON.stringify([...nightClosers(fx2)]), "the app and the tiles size stages differently");
  // A tent's one-off long closer (one night of three) and an after-midnight
  // slot lift no one.
  const fx3 = { rolloverHour: 6, sets: [1, 2, 3].flatMap(d => [
    S(`m0${d}`, d, "main", "17:00", "17:45"), S(`m1${d}`, d, "main", "18:30", "19:15"), S(`mh${d}`, d, "main", "22:00", "00:00"),
    S(`t0${d}`, d, "tent", "17:00", "17:45"), S(`t1${d}`, d, "tent", "18:30", "19:15"), S(`th${d}`, d, "tent", "22:00", d === 1 ? "01:00" : "22:45"),
  ]).concat([S("after0", 1, "club", "21:30", "22:30"), S("after1", 1, "club", "22:45", "23:45"), S("after", 1, "club", "00:00", "02:00")]) };
  const c3 = hist._histClosers(fx3);
  ok(c3.get("mh1").head && c3.get("mh2").head && c3.get("mh3").head, "the main stage's nightly headliners are not headline slots");
  ok(!c3.get("th1").head, "a tent's one-off long closer is a headline slot");
  ok(c3.has("after") && !c3.get("after").head, "an after-midnight closer is a headline slot");
  ok(JSON.stringify([...c3]) === JSON.stringify([...nightClosers(fx3)]), "the app and the tiles read a one-off slot differently");
}

if (fails.length) {
  console.error(`✗ fan career: ${fails.length} of ${checks} checks failed`);
  for (const f of fails) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(`✓ fan career: ${checks} checks`);
