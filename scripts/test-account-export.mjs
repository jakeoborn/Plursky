#!/usr/bin/env node
// Account data export (supabase.jsx _STORAGE_KEY_CLASSES / _accountExportPayload).
//   1. Coverage: every localStorage key the source names (scripts/lib/storage-keys.mjs
//      reads literals, bound constants, key-building functions and the
//      helpers that pass their own parameter through) is sorted into a class,
//      and every rule still matches a key the source names (no dead rules).
//   2. Policy (vm on the REAL supabase.jsx slice): a storage holding every
//      key, plus the Supabase sign-in session, a key no rule knows, and friends'
//      message/status keys, exports exactly the mine + setting keys. A unique
//      marker planted in every other key's value appears nowhere in the file.
//      Any key named like a token, verifier, salt or code, or holding other
//      people's data, is never exported. data:/blob: URLs are replaced, and a
//      credential-named field (token, secret, api key, session, authorization,
//      cookie, code) nested in an exported value is dropped. Moments go
//      through cloud sync's _slimMomentsForSync: no capture location, heading
//      or device file path.
//   3. Mutations on the policy slice must each fail a check.
//   4. App (headless Chrome, Supabase blocked, signed out): the Cloud account
//      card shows EXPORT MY DATA, and tapping it saves a JSON file holding the
//      planted moments, saved sets and settings and no token.
import vm from "node:vm";
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { scanStorageKeys } from "./lib/storage-keys.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SUPA = readFileSync(join(ROOT, "supabase.jsx"), "utf8");
const slice = (src, from, to) => { const i = src.indexOf(from), j = src.indexOf(to, i); return i >= 0 && j > i ? src.slice(i, j) : ""; };
// The export reuses cloud sync's moment slimming, so the policy slice carries it.
const SLIM = slice(SUPA, "const _MOMENT_LOCAL_FIELDS", "// Ceiling on the moments blob");
const POLICY = SLIM + "\n" + slice(SUPA, "const _STORAGE_KEY_CLASSES = {", "async function sbExportUserData");

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
check(/function _slimMomentsForSync/.test(SLIM) && /parsedGps/.test(SLIM), "positive control: the slice carries the moment slimming");

// A concrete key for a scanned glob: "*" becomes an id-like run.
const sample = g => g.replace(/\*/g, "fest-1");
const { keys: scanned, unresolved } = scanStorageKeys(ROOT);
const globs = [...scanned.keys()].sort();
check(globs.length >= 100, `positive control: the scan finds the app's keys (${globs.length})`);
for (const known of ["plursky_moments_v1", "*_saved_v1", "spotify_refresh_token", "msg_*", "plursky_set_manual_v1", "setlist_*_v4", "plursky_aside_v1~*~*~"])
  check(scanned.has(known), `positive control: the scan finds ${known}`);
check(unresolved.length === 0, `every localStorage read/write in the source resolves to a key (${unresolved.slice(0, 3).join(" | ")})`);

// Never exported, whatever a rule says: credentials, other people, and set
// tracking's location evidence (test-set-tracking.mjs: only chrome.jsx reads it).
const NEVER = /token|refresh|pkce|verifier|salt|(^|_)code$|^msg_|^status_(?!me$)|blocked|^plursky_set_(intervals|taps|manual|practice)_|^plursky_stage_calib_/;

function load(src) {
  const store = new Map();
  const localStorage = {
    get length() { return store.size; },
    key: i => [...store.keys()][i] ?? null,
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  };
  const ctx = { localStorage, APP_VERSION: "v0123456789", console };
  vm.createContext(ctx);
  vm.runInContext(src + "\nthis.__cls = _storageKeyClass; this.__pay = _accountExportPayload; this.__classes = _STORAGE_KEY_CLASSES; this.__exp = _EXPORTED_CLASSES;", ctx);
  return { ctx, store };
}

// Runs every policy check against one copy of the slice; returns failures.
function run(src, log) {
  let n = 0, bad = 0;
  const c = (ok, msg) => { n++; if (!ok) { bad++; if (log) console.log(`  ✗  ${msg}`); } };
  let env; try { env = load(src); } catch (e) { c(false, `slice loads (${e.message})`); return { n, bad }; }
  const { ctx, store } = env;
  const exported = new Set(ctx.__exp);
  const rules = Object.entries(ctx.__classes).flatMap(([cls, gs]) => gs.map(g => [cls, g]));
  // 1. coverage
  for (const g of globs) c(ctx.__cls(sample(g)) != null, `source key ${g} is sorted into a class`);
  // A rule is live when it IS a scanned key or, as a glob, matches one: an
  // `artist_images_v*` rule stays live for the `artist_images_v1` key that only
  // chrome.jsx may name (Spotify image compliance gate).
  const globRe = g => new RegExp(`^${g.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*")}$`);
  for (const [cls, g] of rules) c(globs.some(k => k === g || globRe(g).test(k)), `rule ${cls}:${g} matches a key the source names`);
  const seen = new Map();
  for (const [cls, g] of rules) { c(!seen.has(g), `${g} is sorted once (${seen.get(g)} and ${cls})`); seen.set(g, cls); }
  for (const g of globs) if (NEVER.test(sample(g))) c(!exported.has(ctx.__cls(sample(g))), `${g} is never exported`);
  // 2. one storage with every key
  const planted = new Map();
  for (const g of globs) planted.set(sample(g), JSON.stringify({ v: `MARK-${sample(g)}` }));
  const extra = {
    "sb-pzoijbqsbbwyuyjinjtj-auth-token": "{\"access_token\":\"MARK-session\",\"refresh_token\":\"MARK-session-r\"}",
    "brand_new_key_v1": "MARK-unknown",
    "msg_friend-42": "[{\"text\":\"MARK-friend-msg\"}]",
    "status_friend-42": "{\"stage\":\"MARK-friend-status\"}",
    // A friend's id is free text, so a friend's key can also look like one of
    // ours; the never-exported class wins the overlap.
    "msg_fest-1_attend_v1": "MARK-overlap",
  };
  for (const [k, v] of [...planted, ...Object.entries(extra)]) store.set(k, v);
  // The stored shape: { [night]: [moment] }. Capture location, heading and the
  // device file path ride a real import (photo-tag.jsx) and must not leave.
  store.set("plursky_moments_v1", JSON.stringify({ fri: [{ photoId: "p1", thumb: "data:image/jpeg;base64,AAAA", nested: [{ u: "blob:x" }],
    parsedGps: { lat: 36.2719, lng: -115.0106 }, gpsAccM: 4.7, heading: 211.5, headingRef: "T", nativePath: "file:///var/mobile/MARKPATH.heic",
    artistId: "a-1", location: { label: "near Kinetic", m: 40 } }] }));
  store.set("battery_saver_mode", "on");
  // A value the class lets through can still nest a credential field.
  store.set("plursky_meetups_v1", JSON.stringify([{ id: "mt1", stage: "kinetic", crew_code: "MARK-nested-code", code: "MARK-nested-code2", auth: { refresh_token: "MARK-nested-token" },
    api_key: "MARK-nested-apikey", apiKey: "MARK-nested-apikey2", session: { user: "MARK-nested-session" }, Authorization: "Bearer MARK-nested-authz", cookie: "MARK-nested-cookie", set_cookie: "MARK-nested-cookie2" }]));
  const pay = ctx.__pay({ id: "u-1", email: "a@b.c", app_metadata: { provider: "apple" } });
  const json = JSON.stringify(pay);
  const inFile = new Set([...Object.keys(pay.data || {}), ...Object.keys(pay.settings || {})]);
  const want = [...store.keys()].filter(k => exported.has(ctx.__cls(k)));
  c(want.length >= 40, `positive control: ${want.length} keys are the person's own`);
  c(inFile.size === want.length && want.every(k => inFile.has(k)), `the file holds exactly the mine + setting keys (${inFile.size} vs ${want.length})`);
  for (const k of store.keys()) if (!exported.has(ctx.__cls(k))) {
    const marks = (store.get(k).match(/MARK-[\w.-]+/g) || []);
    c(!inFile.has(k) && marks.every(m => !json.includes(m)), `${k} (${ctx.__cls(k) || "no rule"}) stays out of the file`);
  }
  // Named here, not by the slice's own classes, so a slice that starts
  // exporting unknown keys cannot vouch for itself.
  for (const k of Object.keys(extra)) c(!inFile.has(k) && !json.includes(String(extra[k]).match(/MARK-[\w-]+/)[0]), `${k} never reaches the file`);
  const m0 = pay.data?.plursky_moments_v1?.fri?.[0] || {};
  c(m0.photoId === "p1" && m0.artistId === "a-1" && m0.location?.label === "near Kinetic", "moments keep their photo ids, artist and place label");
  c(!("parsedGps" in m0) && !("gpsAccM" in m0) && !("heading" in m0) && !("headingRef" in m0) && !/36\.2719|-115\.0106|211\.5|MARKPATH/.test(json),
    "a moment's capture location, heading and file path stay out of the file");
  c(!/data:image|blob:/.test(json), "data: and blob: URLs are replaced");
  c(!/MARK-nested/.test(json) && pay.data?.plursky_meetups_v1?.[0]?.stage === "kinetic", "a credential field nested in an exported value is dropped, the rest stays");
  c(pay.settings?.battery_saver_mode === "on" && pay.data?.status_me && !pay.settings?.status_me, "settings and data land in their own sections");
  c(pay.format === "plursky-export" && pay.formatVersion === 2 && pay.appVersion === "v0123456789", "the file names its format and app version");
  c(JSON.stringify(pay.account) === JSON.stringify({ id: "u-1", email: "a@b.c" }), "only the account's id and email go in");
  c(ctx.__pay(null).account === null, "signed out: no account block, the export still runs");
  return { n, bad };
}

const base = run(POLICY, true);
checks += base.n; failed += base.bad;

const MUT = [
  ["a token class flips to exported", `"spotify_token", "spotify_refresh_token",`, `"spotify_token",`, `"spotify_refresh_token",`],
  ["a key no rule knows is exported", `?.cls || null;`, `?.cls || "mine";`],
  ["a pattern overlap goes to the exported class", `(hits.find(r => !_EXPORTED_CLASSES.includes(r.cls)) || hits[0])`, `hits[0]`],
  ["data: URLs are kept", `/^(data|blob):/i.test(v)`, `false`],
  ["nested credential fields are kept", `if (!_EXPORT_DROP_FIELD.test(k)) o[k]`, `o[k]`],
  ["a key loses its rule", `"wellness", `, ``],
  ["settings export without their section", `(cls === "setting" ? settings : data)[k]`, `data[k]`],
  ["moments export with their capture location", `if (k === "plursky_moments_v1" && v`, `if (false && v`],
  ["the account carries its whole user record", `{ id: cloudUser.id || null, email: cloudUser.email || null }`, `cloudUser`],
];
let caught = 0;
for (const [name, from, to, extra] of MUT) {
  let src = POLICY;
  if ((src.split(from).length - 1) !== 1) { failed++; console.log(`  ✗  mutation target not found exactly once: ${name}`); continue; }
  src = src.replace(from, to);
  if (extra) src = src.replace(`mine: [`, `mine: [${extra} `);
  const r = run(src, false);
  if (r.bad > 0) caught++; else { failed++; console.log(`  ✗  mutation survived: ${name}`); }
}

// App
let appChecks = 0;
const aCheck = (ok, msg) => { appChecks++; checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const { chromium } = await import("playwright");
const { serverReady } = await import("./lib/server-ready.mjs");
const { wireVendor } = await import("./lib/vendor-cdn.mjs");
const reservePort = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(e => e ? rej(e) : res(a.port)); }); });
const PORT = await reservePort();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
const FID = "edc-lv-2026";
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 }, acceptDownloads: true });
  await wireVendor(ctx);
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.addInitScript(fid => {
    if (sessionStorage.getItem("__seeded")) return; sessionStorage.setItem("__seeded", "1");
    localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
    localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
    localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(["planted-act"]));
    localStorage.setItem("plursky_moments_v1", JSON.stringify({ fri: [{ photoId: "planted-photo", parsedGps: { lat: 36.2719, lng: -115.0106 }, heading: 211.5 }] }));
    localStorage.setItem("spotify_refresh_token", "PLANTED-SECRET");
    localStorage.setItem("battery_saver_mode", "off");
  }, FID);
  const page = await ctx.newPage();
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  // Headless Chrome has no share sheet, so the export takes its download path.
  await page.addInitScript(() => { try { delete Navigator.prototype.share; delete Navigator.prototype.canShare; } catch {} });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}&tab=home`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid && typeof window.AccountCard === "function", FID, { timeout: 60000 });
  await page.evaluate(() => {
    const host = document.createElement("div"); host.id = "__t"; host.style.cssText = "position:fixed;inset:0;overflow:auto;z-index:2147483000;background:var(--paper);padding:12px";
    document.body.appendChild(host);
    ReactDOM.createRoot(host).render(React.createElement(AccountCard, { state: { saved: [] }, setState() {} }));
  });
  await page.locator("#__t button").first().click();
  const btn = page.locator("#__t [data-account-export]");
  await btn.waitFor({ timeout: 10000 }).catch(() => {});
  if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "account-export-card.png") });
  aCheck(await btn.count() === 1, "signed out, the Cloud account card shows EXPORT MY DATA");
  if (await btn.count() === 1) {
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }).catch(() => null), btn.click()]);
    aCheck(!!dl && /^plursky-export-\d{4}-\d{2}-\d{2}\.json$/.test(dl?.suggestedFilename() || ""), `tapping it saves a dated JSON file (${dl?.suggestedFilename()})`);
    if (dl) {
      const text = readFileSync(await dl.path(), "utf8");
      let f = null; try { f = JSON.parse(text); } catch {}
      aCheck(f?.format === "plursky-export", "the file parses as a Plursky export");
      aCheck(JSON.stringify(f?.data?.[`${FID}_saved_v1`]) === '["planted-act"]' && f?.data?.plursky_moments_v1?.fri?.[0]?.photoId === "planted-photo", "it holds the saved sets and moments on this phone");
      aCheck(!!f && !/parsedGps|36\.2719|211\.5/.test(JSON.stringify(f)), "a moment's capture location and heading are not in the saved file");
      aCheck(f?.settings?.battery_saver_mode === "off", "it holds the settings");
      aCheck(!text.includes("PLANTED-SECRET") && !/auth-token/.test(text), "no token reaches the file");
    }
    if (process.env.SHOT_DIR) await page.screenshot({ path: join(process.env.SHOT_DIR, "account-export.png") });
  }
  aCheck(errors.length === 0, `no page errors (${errors.slice(0, 2).join(" | ")})`);
  await browser.close();
} finally { server.kill(); }

console.log(`${failed ? "✗" : "✓"} account export: ${checks - failed}/${checks} checks (${appChecks} app), ${caught}/${MUT.length} mutations caught`);
process.exit(failed ? 1 : 0);
