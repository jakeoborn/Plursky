#!/usr/bin/env node
// "In N days" means calendar days to a festival's first printed day (board W02).
//
// The bug: the landing carousel floored whole 24-hour periods to startMs, and
// startMs is gates for some festivals (Tomorrowland Thailand, 13:00 ICT) and
// local midnight for others (DWP). At 21:53 UTC on Dec 8 2026 the two cards,
// both "Dec 11–13", read "In 1 day" and "In 2 days" side by side.
//
// Runs the compiled build/data.js + build/landing.js in a vm (the harness the
// landing gates use), once per viewer time zone, re-spawning itself with TZ.
// Fixtures, not live data; a registry-wide pass then requires every pair of
// festivals with the same printed start day to read the same label.
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const SELF = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SELF), "..");
const ZONES = ["America/Chicago", "America/Los_Angeles", "Asia/Jakarta", "Europe/Berlin", "Pacific/Kiritimati"];

if (!process.env.DAYS_TO_GO_CHILD) {
  let failed = 0, checks = 0;
  for (const tz of ZONES) {
    try {
      const out = execFileSync(process.execPath, [SELF], { env: { ...process.env, TZ: tz, DAYS_TO_GO_CHILD: "1" }, encoding: "utf8" });
      const m = /checks=(\d+)/.exec(out); checks += m ? +m[1] : 0;
    } catch (e) { failed++; process.stdout.write(String(e.stdout || "")); console.log(`  ✗  ${tz}: failed`); }
  }
  if (failed || !checks) { console.log(`✗ Days to go: ${failed} of ${ZONES.length} time zones failed`); process.exit(1); }
  console.log(`  ✓ Days to go: ${checks} checks across ${ZONES.length} viewer time zones (calendar days to the first printed day)`);
  process.exit(0);
}

const tz = process.env.TZ;
const MODS = readdirSync(join(ROOT, "data", "festivals")).filter(f => f.endsWith(".js")).sort()
  .map(f => readFileSync(join(ROOT, "data", "festivals", f), "utf8")).join("\n");
const noop = () => {};
const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop,
                    classList: { add: noop, remove: noop, toggle: noop, contains: () => false } });
const ctx = {
  console: { log: noop, warn: noop, error: noop }, Intl, fetch: () => new Promise(noop),
  setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop,
  URLSearchParams, URL, location: { search: "", hash: "", pathname: "/", href: "http://x/", protocol: "http:" },
  localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  navigator: { userAgent: "node", geolocation: {}, vibrate: noop, onLine: true },
  document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} }, body: el(),
              createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: { appendChild: noop } },
  React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
  ReactDOM: { createRoot: () => ({ render: noop }), createPortal: () => null },
  CustomEvent: function CustomEvent(type) { this.type = type; },
};
ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
ctx.addEventListener = noop; ctx.removeEventListener = noop; ctx.dispatchEvent = noop;
ctx.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
vm.createContext(ctx);
vm.runInContext(MODS, ctx);
for (const n of ["data", "landing", "poster"]) vm.runInContext(readFileSync(join(ROOT, "build", `${n}.js`), "utf8"), ctx, { filename: `build/${n}.js` });
const S = vm.runInContext(`({ _spotlightWhen, _festivalDaysToGo, _calendarDaysUntil, posterCountdownModel, FESTIVALS_REGISTRY })`, ctx);

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  [${tz}] ${msg}`); } };
for (const fn of ["_spotlightWhen", "_festivalDaysToGo", "_calendarDaysUntil", "posterCountdownModel"]) {
  if (typeof S[fn] !== "function") { console.log(`  ✗  [${tz}] HARNESS DEAD: ${fn} not in the build`); process.exit(1); }
}

// The viewer's local calendar date at an instant, in this process's TZ.
const localYmd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayDiff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);

// Fixtures shaped like the two real festivals (dwp-2026.js:98, tomorrowland-thailand-2026.js:426).
const dwp = { available: true, config: { id: "fx-dwp", dates: "Dec 11–13, 2026",
  startMs: Date.UTC(2026, 11, 10, 17, 0, 0), endMs: Date.UTC(2026, 11, 13, 17, 0, 0) } };
const tl = { available: true, config: { id: "fx-tl", dates: "Dec 11–13, 2026",
  startMs: Date.UTC(2026, 11, 11, 6, 0, 0), endMs: Date.UTC(2026, 11, 13, 17, 0, 0) } };
const NOW = Date.UTC(2026, 11, 8, 21, 53, 0);   // the walkthrough read

// Positive control: the OLD rule (floor of 24h periods to startMs) reproduces the bug on these fixtures.
const oldDays = (e) => Math.floor((e.config.startMs - NOW) / 864e5);
check(oldDays(dwp) !== oldDays(tl), `control: the old rule no longer splits the fixtures (${oldDays(dwp)} vs ${oldDays(tl)}), so this test would prove nothing`);

const want = dayDiff(localYmd(NOW), "2026-12-11");
check(S._festivalDaysToGo(dwp.config, NOW) === want && S._festivalDaysToGo(tl.config, NOW) === want,
  `same printed start day, same count: DWP ${S._festivalDaysToGo(dwp.config, NOW)}, TL ${S._festivalDaysToGo(tl.config, NOW)}, want ${want} (viewer date ${localYmd(NOW)})`);
const a = S._spotlightWhen(dwp, NOW).label, b = S._spotlightWhen(tl, NOW).label;
check(a === b, `the carousel cards agree: DWP "${a}" vs Tomorrowland Thailand "${b}"`);
check(a === (want === 1 ? "Tomorrow" : `In ${want} days`), `the card says ${want} calendar day(s): got "${a}"`);

// The countdown poster above the cards says the same number for the same festival.
for (const [n, e] of [["DWP", dwp], ["Tomorrowland Thailand", tl]]) {
  const pm = S.posterCountdownModel(e, NOW);
  check(pm && pm.big === String(want) && pm.cells.length === 0,
    `poster for ${n}: ${pm && pm.big} ${pm && pm.unit} with ${pm && pm.cells.length} grid cells, want ${want} and no hours grid`);
}

// Edges: the day before is "Tomorrow", the first day itself counts hours (never "In 0 days").
const eve = Date.parse("2026-12-10T12:00:00") ;   // local noon, Dec 10
check(S._festivalDaysToGo(tl.config, eve) === 1, `local noon Dec 10 is 1 day before Dec 11 (got ${S._festivalDaysToGo(tl.config, eve)})`);
const dayOf = Date.parse("2026-12-11T00:30:00");
const lab = S._spotlightWhen(tl, dayOf).label;
check(!/In 0|NaN|undefined/.test(lab), `on the first day the card never says "In 0" (got "${lab}")`);
check(S._calendarDaysUntil("not-a-date", NOW) === null && S._festivalDaysToGo({ dates: "Dates TBA" }, NOW) === null,
  "no printed date, no count (null, never a number)");

// Registry-wide: festivals sharing a printed first day never read differently.
const byStart = new Map();
for (const e of S.FESTIVALS_REGISTRY) {
  const d = S._festivalDaysToGo(e.config, NOW);
  if (d == null || d < 2 || !e.config.startMs || e.config.startMs <= NOW) continue;
  const label = S._spotlightWhen(e, NOW).label;
  const k = String(d);
  if (!byStart.has(k)) byStart.set(k, new Set());
  byStart.get(k).add(label);
}
check(byStart.size >= 5, `registry pass saw ${byStart.size} distinct start days (the scan broke?)`);
for (const [d, labels] of byStart) check(labels.size === 1, `festivals ${d} calendar days out read ${[...labels].join(" / ")}`);

if (failed) process.exit(1);
console.log(`checks=${checks}`);
