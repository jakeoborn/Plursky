#!/usr/bin/env node
// Keeps the guardrails themselves from rotting:
//
//   1. Every lint rule, type check, data rule and platform rule still fires on
//      the mistake it was written for, and stays quiet on the fixed version.
//   2. ops/regressions.json, the list of every breakage this app has shipped,
//      names the check that would stop each one. Every check it names must
//      exist and still be run by CI, so deleting or unwiring a gate fails here
//      with the bug it was holding back.
//   3. At least 90% of the list is covered.
//
//   node scripts/test-guardrails.mjs
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { checkFestival } from "./check-festival-data.mjs";
import { checkPlatform, readPlatform } from "./check-platform.mjs";
import { compare, NEVER, typeErrorsIn } from "./check-types.mjs";
import { loadRegistry } from "./lib/load-registry.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// How many old findings may still be listed. Lower these as the lists shrink;
// raising one means a new problem was filed away instead of fixed.
const MAX_OLD = { types: 454, lint: 191 };
const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); };

// ── 1a. Lint: [the mistake as it shipped (or several), the fixed version] ────────────────
const LINT = {
  "plursky/no-unchecked-find": ["const l = DAYS.find(d => d.n === a.day).label;", "const l = DAYS.find(d => d.n === a.day)?.label;"],
  "plursky/no-detached-native": ["(window.crypto?.getRandomValues || fill)(a);", "window.crypto?.getRandomValues ? window.crypto.getRandomValues(a) : fill(a);"],
  "plursky/no-unguarded-api": ["async function h(d) { return crypto.subtle.digest('SHA-256', d); }", "async function h(d) { if (!crypto.subtle) return js(d); return crypto.subtle.digest('SHA-256', d); }"],
  "plursky/no-silent-http-failure": ["async function s() { const r = await fetch(u); if (!r.ok) return []; return r.json(); }", "async function s() { const r = await fetch(u); if (!r.ok) throw new Error('search ' + r.status); return r.json(); }"],
  "plursky/no-unbounded-wait": [["const p = new Promise(r => { v.onseeked = r; v.currentTime = 1; });", "async function b() { return await Purchases.getOfferings(); }"], "const p = new Promise(r => { v.onseeked = r; v.currentTime = 1; setTimeout(r, 4000); });"],
  "plursky/no-stale-spread": ["setState({ ...state, saved: next });", "setState(s => ({ ...s, saved: next }));"],
  "plursky/no-festival-literal": [["const t = <b>LAS VEGAS · EDC</b>;", "const d = { desc: 'Save 3+ Quantum Valley sets' };", "const l = ['FRI', 'SAT', 'SUN'][a.day - 1];", "const f = 'my-edc-2026.png';", "const z = 'TZOFFSETFROM:-0800';"], "const t = <b>{FESTIVAL_CONFIG.shortName}</b>;"],
  "plursky/no-registry-order": ["const id = FESTIVALS_REGISTRY[0].config.id;", "const id = _resolveDefaultFestivalId();"],
  "plursky/no-device-clock": ["const h = new Date(ms).getHours();", "const h = _statusClock(ms, FESTIVAL_CONFIG.tz).h;"],
  "plursky/no-unknown-storage-key": ["localStorage.setItem('plursky-moments', x);", "localStorage.setItem('plursky_moments_v1', x);"],
  "plursky/no-fixed-ink": ["const s = { background: 'rgba(10,10,12,.8)', color: 'var(--ink)' };", "const s = { background: 'rgba(10,10,12,.8)', color: 'var(--media-ink)' };"],
  "react-hooks/rules-of-hooks": ["function _Grid({ a }) { return a.map(x => { const r = React.useRef(null); return <i key={x} ref={r}/>; }); }", "function _Grid({ a }) { const r = React.useRef({}); return a.map(x => <i key={x} ref={n => { r.current[x] = n; }}/>); }"],
  "react-hooks/exhaustive-deps": ["function _C({ id }) { const [d, setD] = React.useState(0); React.useEffect(() => { load(id).then(setD); }, []); return d; }", "function _C({ id }) { const [d, setD] = React.useState(0); React.useEffect(() => { load(id).then(setD); }, [id]); return d; }"],
  "no-dupe-keys": ["const s = { top: 1, top: 2 };", "const s = { top: 1, left: 2 };"],
};
const eslint = new ESLint({ cwd: ROOT });
const lint = async code => (await eslint.lintText(code + "\n", { filePath: path.join(ROOT, "home.jsx") }))[0].messages;
for (const [rule, [bad, good]] of Object.entries(LINT)) {
  for (const code of [bad].flat()) check((await lint(code)).some(m => m.ruleId === rule), `lint ${rule} no longer fires on: ${code}`);
  const extra = (await lint(good)).filter(m => m.ruleId === rule || m.fatal);
  check(!extra.length, `lint ${rule} fires on correct code: ${good} (${extra[0]?.message})`);
}
const rules = (await eslint.calculateConfigForFile(path.join(ROOT, "home.jsx"))).rules;
for (const rule in rules) if (/^(plursky|react-hooks)\//.test(rule)) check(LINT[rule], `lint ${rule} has no example in test-guardrails.mjs`);
for (const rule in LINT) check([2, "error"].includes([rules[rule]].flat()[0]), `lint ${rule} is switched off`);

// ── 1b. Types ───────────────────────────────────────────────────────────────
const DECL = "function Thing({ state, tone = 'a' }) { return <i>{state.id}{tone}</i>; }\n/** @type {FestivalConfig} */ const CFG = window.x;\n";
const TYPES = [
  ["TS2304", "const m = () => (iso ? 1 : 2);", "const iso = true; const m = () => (iso ? 1 : 2);"],
  ["TS2552", "function _polygon(n) { return n; } const m = () => _polygn(3);", "function _polygon(n) { return n; } const m = () => _polygon(3);"],
  ["TS2554", "function share(a, b, c, d) { return a.id + b.id + c + d; } const m = () => share({ id: 1 });", "function share(a, b, c, d) { return a.id + (b ? b.id : 0) + c + d; } const m = () => share({ id: 1 });"],
  ["TS2554", "function draw(a, b) { return b.saved; } function share(a, b) { return draw(a, b); } const m = () => window.share?.(1);", "function draw(a, b) { return b.saved; } function share(a, b) { return draw(a, b); } const m = () => window.share?.(1, {});"],
  ["TS2451", "const twice = 1; const twice = 2;", "const once = 1; const two = 2;"],
  ["TS2322", DECL + "const m = <Thing tone=\"b\" />;", DECL + "const m = <Thing state={{ id: 1 }} />;"],
  ["TS2532", DECL + "const m = CFG.sunTimes[1];", DECL + "const m = CFG.sunTimes?.[1];"],
  ["TS2339", DECL + "const m = CFG.shutleTimes;", DECL + "const m = CFG.shortName;"],
  ["TS1308", "const m = () => { const x = await fetch('/'); return x; };", "const m = async () => { const x = await fetch('/'); return x; };"],
];
for (const [code, bad, good] of TYPES) {
  const same = c => `TS${c}` === code || (code === "TS2532" && [18048, 2532].includes(c)) || (code === "TS2339" && c === 2551) || (code === "TS2451" && c === 2300);
  check(typeErrorsIn(ROOT, bad).some(e => same(e.code)), `types: ${code} no longer fires on: ${bad}`);
  const extra = typeErrorsIn(ROOT, good);
  check(!extra.length, `types: correct code is refused: ${good} (${extra[0]?.text})`);
}
{
  const e = (file, code, at) => ({ file, code, line: 1, text: "", key: `${file} TS${code} ${at}` });
  const known = { "a.jsx TS18047 hit": 2 };
  check(compare([e("a.jsx", 18047, "hit"), e("a.jsx", 18047, "hit")], known).fresh.length === 0, "types: a listed error is reported as new");
  check(compare([e("a.jsx", 18047, "hit"), e("a.jsx", 18047, "hit"), e("a.jsx", 18047, "hit")], known).fresh.length === 1, "types: one more of a listed error gets through");
  check(compare([e("a.jsx", 18047, "hit"), e("b.jsx", 18047, "hit")], known).fresh.length === 0, "types: code moved to another file is reported as new");
  check(compare([e("a.jsx", 2304, "iso")], { "a.jsx TS2304 iso": 1 }).fresh.length === 1, "types: an error that crashes can be put on the known list");
  check(compare([], known).stale["a.jsx TS18047 hit"] === 2, "types: a fixed error stays on the list unnoticed");
  const list = JSON.parse(readFileSync(path.join(ROOT, "scripts/lint/known-type-errors.json"), "utf8"));
  const old = Object.values(list).reduce((a, b) => a + b, 0), lintList = JSON.parse(readFileSync(path.join(ROOT, "eslint-suppressions.json"), "utf8"));
  const oldLint = Object.values(lintList).flatMap(Object.values).reduce((n, x) => n + x.count, 0);
  check(old <= MAX_OLD.types, `types: the list of old errors grew to ${old}; the most allowed is ${MAX_OLD.types}`);
  check(oldLint <= MAX_OLD.lint, `lint: the list of old findings grew to ${oldLint}; the most allowed is ${MAX_OLD.lint}`);
  for (const k in list) check(!NEVER[/TS(\d+)/.exec(k)?.[1]], `types: ${k} can never be on the known list`);
}

// ── 1c. Festival data ───────────────────────────────────────────────────────
const { REG, DS, eventDates } = loadRegistry(ROOT);
const sample = () => {
  const entry = REG.find(e => e.available && DS[e.config.id]?.artists.some(a => a.start && a.end) && DS[e.config.id].stages.filter(s => s.x != null).length > 1);
  return { entry: { ...entry, config: structuredClone(entry.config) }, data: structuredClone(DS[entry.config.id]), eventDates };
};
const timed = f => f.data.artists.find(a => a.start && a.end);
const DATA = [
  ["before it starts", f => { Object.assign(timed(f), { start: "19:00", end: "18:30" }); }],
  ["share the id", f => { f.data.artists[1].id = f.data.artists[0].id; }],
  ["not one of its stages", f => { f.data.artists[0].stage = "honda-missing"; }],
  ["same spot", f => { const [a, b] = f.data.stages.filter(s => s.x != null); b.x = a.x; b.y = a.y; }],
  ["not in dayDates", f => { f.data.artists[0].day = 9; }],
  [".name is", f => { Object.values(f.entry.config.dayDates)[0].name = "Dec"; }],
  ["is not midnight", f => { Object.values(f.entry.config.dayDates)[0].midnightUtc += 3600e3; }],
  ["utcOffsetHours is", f => { f.entry.config.utcOffsetHours += 1; }],
  ["cannot read the dates", f => { f.entry.config.dates = "Jul 30 to Aug 1 2027"; f.entry.config.dayDates = null; }],
  ["config.gps is missing", f => { delete f.entry.config.gps; }],
  ["gpsAnchors", f => { f.entry.config.gpsAnchors = [{ stageId: "x", lat: 1, lng: 1 }]; }],
];
check(checkFestival(sample()).length === 0, "festival data: the sample festival is not clean");
for (const [says, breakIt] of DATA) { const f = sample(); breakIt(f); check(checkFestival(f).some(w => w.includes(says)), `festival data: no longer reports "${says}"`); }

// ── 1d. iPhone and install settings ─────────────────────────────────────────
const plat = readPlatform(ROOT);
const PLATFORM = [
  ["not on the 1.x train", f => { f.pbxproj = f.pbxproj.replace(/MARKETING_VERSION = [^;]+/g, "MARKETING_VERSION = 1.0.7"); }],
  ["already exists", f => { f.pbxproj = f.pbxproj.replace(/CURRENT_PROJECT_VERSION = [^;]+/g, "CURRENT_PROJECT_VERSION = 3"); }],
  ["entitlement com.apple.developer.shazamkit", f => { f.entitlements = f.entitlements.replace("<dict>", "<dict><key>com.apple.developer.shazamkit</key><true/>"); }],
  ["contentInset", f => { f.capacitor = f.capacitor.replace("contentInset: 'never'", "contentInset: 'always'"); }],
  ["run pod install", f => { f.podfileLock = f.podfileLock.replace("PurchasesHybridCommon (13.26.0)", "PurchasesHybridCommon (17.1.0)"); }],
  ["Podfile changed", f => { f.podfile += "\n# x"; }],
  ["NSPhotoLibraryAddUsageDescription", f => { f.plist = f.plist.replace("NSPhotoLibraryAddUsageDescription", "X"); }],
  ["does not link manifest.json", f => { f.html = f.html.replace('rel="manifest"', 'rel="x"'); }],
  ["which is not in the repo", f => { f.jsx += '\nconst m = "edc-map-overlay-2.png";'; }],
];
for (const [says, breakIt] of PLATFORM) { const f = { ...plat }; breakIt(f); check(checkPlatform(f).some(w => w.includes(says)), `platform: no longer reports "${says}"`); }

// ── 2 and 3. Every past breakage names a check that still runs ──────────────
const bugs = JSON.parse(readFileSync(path.join(ROOT, "ops/regressions.json"), "utf8")).bugs;
const verify = readFileSync(path.join(ROOT, "scripts/verify.mjs"), "utf8"), ci = readFileSync(path.join(ROOT, ".github/workflows/sanity.yml"), "utf8");
const LAYER = { types: "scripts/check-types.mjs", data: "scripts/check-festival-data.mjs", platform: "scripts/check-platform.mjs" };
const runner = readFileSync(path.join(ROOT, "scripts/check.mjs"), "utf8");
check(/node scripts\/check\.mjs/.test(ci), "sanity.yml no longer runs scripts/check.mjs");
function guardProblem(g) {
  const [kind, name] = [g.split(":")[0], g.slice(g.indexOf(":") + 1)];
  if (LAYER[kind]) return runner.includes(LAYER[kind]) ? null : `${LAYER[kind]} is not run by check.mjs`;
  if (kind === "lint") return LINT[name] || ["error", 2].includes([rules[name]].flat()[0]) ? null : `lint rule ${name} is off`;
  if (kind === "test") return !existsSync(path.join(ROOT, `scripts/${name}.mjs`)) ? `scripts/${name}.mjs is gone` : (verify + ci + runner).includes(`${name}.mjs`) ? null : `scripts/${name}.mjs is run by neither verify.mjs nor check.mjs`;
  if (kind === "verify") return verify.includes(name) ? null : `verify.mjs has no gate saying "${name}"`;
  if (kind === "ci") return ci.includes(name) ? null : `sanity.yml has no "${name}"`;
  return `unknown kind of check: ${g}`;
}
const seen = new Set();
let covered = 0, fast = 0;
for (const b of bugs) {
  check(!seen.has(b.id), `regressions.json lists ${b.id} twice`); seen.add(b.id);
  check(b.what && (b.guards.length || b.why), `regressions.json ${b.id} has neither a check nor a reason there is none`);
  const broken = b.guards.map(guardProblem).filter(Boolean);
  for (const p of broken) check(false, `${b.id} (${b.what}): ${p}`);
  if (b.guards.length && !broken.length) covered++;
  if (b.guards.some(g => /^(types|data|platform|lint)\b/.test(g))) fast++;
}
const pct = Math.round((covered / bugs.length) * 1000) / 10;
check(pct >= 90, `only ${pct}% of past breakages are covered; the floor is 90%`);

if (failures.length) { for (const f of failures) console.log(`✗ ${f}`); console.error(`\n✗ guardrails: ${failures.length} problem(s)`); process.exit(1); }
console.log(`✓ guardrails: ${covered} of ${bugs.length} past breakages covered (${pct}%), ${fast} of them by types, lint, data or platform checks`);
