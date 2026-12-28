#!/usr/bin/env node
// The set receipt and set-tracking retention, on the REAL compiled build in a
// vm (data.js + chrome.js). Synthetic festival only, so a lineup flip never
// moves it.
//   1. attendanceReceipt: full, late arrival, early leave, both (wording A),
//      a gap in the middle, unknown length, brief pass, a correction. Rounded
//      to 5; never a clock time, a stage or a place.
//   2. Retention: 29 days after the festival ends nothing changes; 31 days
//      after, every set keeps the same verdict, label and receipt while its
//      runs, taps and stage calibration are gone. Corrections stay. The kept
//      receipt holds no timestamp, stage or coordinate. A festival whose
//      lineup is not loaded, or that ended under 30 days ago, is untouched.
//      Clear removes kept receipts too.
//   3. Mutations: each rule nudged in the compiled source must fail a check.
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODS = readdirSync(join(ROOT, "data", "festivals")).filter(f => f.endsWith(".js")).sort()
  .map(f => readFileSync(join(ROOT, "data", "festivals", f), "utf8")).join("\n");
const DATA = readFileSync(join(ROOT, "build", "data.js"), "utf8");
const CHROME = readFileSync(join(ROOT, "build", "chrome.js"), "utf8");
const MACHINE = readFileSync(join(ROOT, "build", "machine.js"), "utf8");
const noop = () => {};

function load(dataSrc, chromeSrc) {
  const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop,
                      classList: { add: noop, remove: noop, toggle: noop, contains: () => false } });
  const store = {};
  const ctx = {
    console: { log: noop, warn: noop, error: noop }, Intl, fetch: () => new Promise(noop),
    setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop,
    URLSearchParams, URL, location: { search: "", hash: "", pathname: "/", href: "http://x/", protocol: "http:" },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: "node", geolocation: {}, vibrate: noop, onLine: true },
    document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} }, body: el(),
                createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: { appendChild: noop } },
    React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
    ReactDOM: { createRoot: () => ({ render: noop }), createPortal: () => null },
    CustomEvent: function CustomEvent() {},
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.addEventListener = noop; ctx.removeEventListener = noop; ctx.dispatchEvent = noop;
  ctx.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
  vm.createContext(ctx);
  vm.runInContext(MODS, ctx);
  vm.runInContext(dataSrc, ctx, { filename: "build/data.js" });
  vm.runInContext(MACHINE, ctx, { filename: "build/machine.js" });
  vm.runInContext(chromeSrc, ctx, { filename: "build/chrome.js" });
  ctx.__store = store;
  return ctx;
}

const H = 3600000, M = 60000, D = 86400000;
const MID = Date.UTC(2026, 9, 2, 5);                       // Fri Oct 2 2026 00:00 CDT
const at = (hh, mm) => MID + (hh < 8 ? hh + 24 : hh) * H + mm * M;
const END = MID + 30 * H;                                  // the festival's last moment
const cfg = {
  id: "fixture-fest", tz: "America/Chicago", startMs: MID + 12 * H, endMs: END,
  dayDates: { 1: { midnightUtc: MID, m: 9, d: 2 } },
  gpsAnchors: [{ stageId: "main", lat: 30.2650, lng: -97.7700, src: "osm" }, { stageId: "side", lat: 30.2680, lng: -97.7700, src: "osm" }],
};
const set = (id, stage = "main") => ({ id, name: id, day: 1, stage, start: "20:00", end: "21:00" });
const ARTISTS = [set("full"), set("late", "side"), set("early", "s3"), set("both", "s4"), set("gap", "s5"), set("brief", "s6"), set("edit", "s7"), set("none", "s8"), set("absent", "s9")];
const art = id => ARTISTS.find(a => a.id === id);
const CLOCK = /\d{1,2}:\d{2}|\b(AM|PM)\b|main|side|s\d|lat|lng/i;

function run(S) {
  let checks = 0, failed = 0;
  const fails = [];
  const check = (ok, msg) => { checks++; if (!ok) { failed++; fails.push(msg); } };
  S.FESTIVAL_CONFIG = cfg; S.ARTISTS = ARTISTS;
  if (typeof S.toNightMin !== "function") S.toNightMin = s => S._hhmmNightMin(s);   // lineup.jsx owns it; not loaded here
  S._DATA_SETS = { ...(S._DATA_SETS || {}), [cfg.id]: { config: cfg, artists: ARTISTS, stages: [] } };

  const runs = (from, to, stage, step = M) => { const o = []; for (let t = from; t <= to; t += step) o.push({ ms: t, stageId: stage }); return S.attendFixesToIntervals(o); };
  const iv = S.attendMergeEvidence(
    runs(at(20, 0), at(21, 0), "main"),
    runs(at(20, 25), at(21, 0), "side"),
    runs(at(20, 0), at(20, 35), "s3"),
    runs(at(20, 25), at(20, 55), "s4"),
    runs(at(20, 0), at(20, 20), "s5"), runs(at(20, 40), at(21, 0), "s5"),
    runs(at(20, 10), at(20, 13), "s6"),
    runs(at(20, 0), at(21, 0), "s7"),
  );
  const V = id => S.attendanceVerdict(art(id), iv, cfg);
  const R = id => S.attendanceReceipt(V(id));

  // ── 1. The receipt ──
  check(V("full").verdict === "full" && R("full") === "start to finish", `full set → "start to finish" (${R("full")})`);
  check(S.attendanceVerdictLabel(V("both")) === "≈ 30 of 60 min" && R("both") === "arrived 25 min in, left 5 min early",
    `wording A: "≈ 30 of 60 min · arrived 25 min in, left 5 min early" (${S.attendanceVerdictLabel(V("both"))} · ${R("both")})`);
  check(R("late") === "arrived 25 min in, stayed to the end", `late arrival (${R("late")})`);
  check(R("early") === "there from the start, left 25 min early", `early leave (${R("early")})`);
  check(V("gap").verdict === "partial" && R("gap") === "", `there at both ends with a gap: no receipt, the label says the minutes (${R("gap")})`);
  check(V("brief").verdict === "brief" && R("brief") === "", "a brief pass has no receipt");
  check(S.attendanceReceipt({ verdict: "unknown", caught: true, minutes: 20, setMin: 60 }) === "", "unknown length: no receipt");
  check(S.attendanceReceipt(S.attendanceVerdict(art("edit"), iv, cfg, { manual: "full" })) === "", "a correction has no receipt");
  check(S.attendanceReceipt({ verdict: "unknown", caught: true, arrivedMin: 25, leftEarlyMin: 5 }) === "", "only a full or part set gets a receipt, even with minutes on it");
  check(S.attendanceReceipt(null) === "" && S.attendanceReceipt({ verdict: "full" }) === "", "no verdict, or no timed run: no receipt");
  check(S.attendanceReceipt({ verdict: "partial", arrivedMin: 23, leftEarlyMin: 2 }) === "arrived 25 min in, stayed to the end", "minutes round to 5 (23 → 25, 2 → 0)");
  check(S.attendanceReceipt({ verdict: "partial", arrivedMin: 12, leftEarlyMin: 38 }) === "arrived 10 min in, left 40 min early", "12 → 10, 38 → 40");
  const all = ARTISTS.map(a => R(a.id)).join(" | ");
  check(!CLOCK.test(all), `no receipt names a clock time, a stage or a place (${all})`);

  // ── 2. Retention ──
  const ST = (k, v) => S.localStorage.setItem(k, JSON.stringify(v));
  const GET = k => JSON.parse(S.localStorage.getItem(k) || "{}");
  const entry = runsByStage => ({ last: { ms: at(21, 0), stageId: "main" }, runs: runsByStage });
  const ivRuns = {};
  for (const [k, v] of Object.entries(iv)) ivRuns[k] = v;
  ST("plursky_set_intervals_v1", { [cfg.id]: entry(ivRuns), "unloaded-fest": entry({ main: [{ from: 1, to: 2, src: "gps" }] }), "recent-fest": entry({}), "bare-fest": entry({ main: [{ from: 1, to: 2, src: "gps" }] }) });
  ST("plursky_set_taps_v1", { [cfg.id]: [{ ms: at(20, 30), stageId: "s8" }] });
  ST("plursky_stage_calib_v1", { [cfg.id]: { pending: { s8: { ms: at(19, 0), lat: 30.1, lng: -97.1 } }, anchors: {} } });
  S.setSetManual(cfg.id, "edit", "partial");
  const recent = { ...cfg, id: "recent-fest", startMs: END + 20 * D, endMs: END + 21 * D };
  S._DATA_SETS["recent-fest"] = { config: recent, artists: [] };
  S._DATA_SETS["bare-fest"] = { config: { ...cfg, id: "bare-fest" } };   // config loaded, lineup not
  const read = () => Object.fromEntries(ARTISTS.map(a => { const v = S.setTrackVerdict(a, cfg); return [a.id, v && { verdict: v.verdict, label: v.label, receipt: v.receipt, minutes: v.minutes }]; }));
  const before = read();
  check(before.none && before.none.verdict === "unknown", `a "Still here" tap alone reads as there, length unknown (${JSON.stringify(before.none)})`);
  check(before.both && before.both.receipt === "arrived 25 min in, left 5 min early", "setTrackVerdict carries the receipt");
  check(before.edit && /your edit/.test(before.edit.label) && before.edit.receipt === "", `a correction reads as yours, no receipt (${JSON.stringify(before.edit)})`);

  const early = S.setTrackRetain(END + 29 * D);
  check(Array.isArray(early) && early.length === 0 && GET("plursky_set_intervals_v1")[cfg.id], "29 days after the end: nothing collapses");
  const done = S.setTrackRetain(END + 31 * D);
  check(JSON.stringify(done) === JSON.stringify([cfg.id]), `31 days after: only the ended, loaded festival collapses (${JSON.stringify(done)})`);
  check(!(cfg.id in GET("plursky_set_intervals_v1")), "its runs are deleted");
  check(!(cfg.id in GET("plursky_set_taps_v1")), "its Still here taps are deleted");
  check(!(cfg.id in GET("plursky_stage_calib_v1")), "its stage calibration (with lat/lng) is deleted");
  check("unloaded-fest" in GET("plursky_set_intervals_v1"), "a festival whose lineup is not loaded keeps its runs (no receipt written, nothing deleted)");
  check("bare-fest" in GET("plursky_set_intervals_v1"), "a festival with a config but no lineup keeps its runs");
  check("recent-fest" in GET("plursky_set_intervals_v1"), "a festival that ended under 30 days ago keeps its runs");
  check(S.getSetManual(cfg.id, "edit") === "partial", "corrections stay");
  const after = read();
  check(JSON.stringify(after) === JSON.stringify(before), `every set reads the same after the collapse\n      before ${JSON.stringify(before)}\n      after  ${JSON.stringify(after)}`);
  const kept = S.localStorage.getItem("plursky_set_summary_v1") || "";
  const nums = (kept.match(/\d+(\.\d+)?/g) || []).map(Number);
  check(kept.length > 2 && !nums.some(n => n > 100000), `the kept receipts hold no timestamp (${kept.slice(0, 120)})`);
  check(!/"(from|to|span|stage|stageId|lat|lng|ms)"/.test(kept), "the kept receipts hold no time, stage or coordinate field");
  check(!("absent" in JSON.parse(kept)[cfg.id]) && !/"verdict":"none"/.test(kept), "a set with no evidence keeps no row");
  check(S.setReviewRows(cfg).some(r => r.a.id === "full" && r.verdict && r.verdict.label === "Full set"), "the review list still lists a collapsed set");
  check(JSON.stringify(S.setTrackRetain(END + 32 * D)) === "[]", "a second launch changes nothing");
  check(S._setTrackHasAny(), "kept receipts count as set-tracking data (the Clear button shows)");
  S.clearSetTrack(cfg.id);
  check(S.getSetSummary(cfg.id) === null && S.setTrackVerdict(art("full"), cfg) === null, "Clear removes the kept receipts");
  return { S, checks, failed, fails };
}

const base = run(load(DATA, CHROME));
for (const f of base.fails) console.log(`  ✗  ${f}`);

// ── 3. Mutations ──
const MUT = [
  ["data", "leftEarlyMin: Math.max(0, Math.round((w.endMs - last) / 60000))", "leftEarlyMin: 0"],
  ["data", "arrivedMin: Math.max(0, Math.round((first - w.startMs) / 60000))", "arrivedMin: 0"],
  ["data", "var r5 = n => Math.round(n / 5) * 5;", "var r5 = n => n;"],
  ["data", 'if (v.verdict !== "partial") return "";', ""],
  ["chrome", "!(nowMs > w.endMs + SET_RETAIN_MS)", "!(nowMs > w.endMs)"],
  ["chrome", "delete runs[fid];", ""],
  ["chrome", "delete calib[fid];", ""],
  ["chrome", "|| !Array.isArray(ds.artists)", ""],
  // The compiler numbers this loop's variable, so its name is read, not written here.
  ["chrome", (CHROME.match(/for \(var (_k\d*) of _SET_SUMMARY_FIELDS\) if \(v\[\1\] !== undefined\) row\[\1\] = v\[\1\];/) || ["the summary field loop"])[0], "Object.assign(row, v);"],
  ["chrome", "if (kept && kept[a.id]) {", "if (false) {"],
  ["chrome", "delete kept[festivalId];", ""],
  ["chrome", "!kept[a.id] && !attended.has(a.id)", "!attended.has(a.id)"],
];
let caught = 0, mutFail = 0;
for (const [file, from, to] of MUT) {
  const src = file === "data" ? DATA : CHROME;
  const n = src.split(from).length - 1;
  if (n !== 1) { mutFail++; console.log(`  ✗  mutation target not found exactly once in ${file} (${n}): ${from}`); continue; }
  let r;
  try {
    const S = file === "data" ? load(src.replace(from, to), CHROME) : load(DATA, src.replace(from, to));
    r = run(S).failed;
  } catch { r = 1; }
  if (r > 0) caught++; else { mutFail++; console.log(`  ✗  mutation survived: ${from} → ${to}`); }
}
const failed = base.failed + mutFail;
console.log(`${failed ? "✗" : "✓"} set receipt: ${base.checks - base.failed}/${base.checks} checks, ${caught}/${MUT.length} mutations caught`);
process.exit(failed ? 1 : 0);
