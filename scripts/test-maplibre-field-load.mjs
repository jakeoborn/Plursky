#!/usr/bin/env node
// M1 (Oct 16 spec): at III Points Jake's Map tab drew its header and venue
// cards and NO map. Two causes, one gate each:
//   1. The service worker precached React, ReactDOM, supabase-js and the fonts
//      but not MapLibre, which map.jsx then loaded from unpkg on first Map open — on
//      festival 5G. Static check: every PACK_LIB file is in sw.js's LOCAL list.
//   2. On a mapMode:"real" festival (no festival map to fall back to) a load
//      failure showed a 7-second note and then nothing. Offline-at-mount and
//      the boot timeout set no error card at all, and the card's RETRY cleared
//      the card without re-running the map setup. Browser check on two
//      mapMode "real" festivals: the library failing AND offline-at-mount with
//      nothing to draw each leave a persistent card past the old 7 s, and RETRY brings the map up.
// MapLibre and React come from vendor/ (wireVendor), never the live CDN.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor, runtimeAssets } from "./lib/vendor-cdn.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
function check(ok, msg) { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } }

// ── 1. precache covers PACK_LIB ─────────────────────────────────────────────
const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
const localBlock = sw.match(/const LOCAL = \[([\s\S]*?)\n\];/);
check(!!localBlock, "sw.js: the LOCAL precache list is found");
const precached = new Set(localBlock ? [...localBlock[1].matchAll(/'(\.\/vendor\/[^']+)'/g)].map(m => m[1]) : []);
const lib = runtimeAssets(join(ROOT, "map.jsx"));
check(lib.length === 2, `map.jsx: PACK_LIB names a script and a stylesheet (found ${lib.length})`);
for (const a of lib) check(precached.has(a.url), `sw.js precaches ${a.url} (PACK_LIB)`);

// ── 2. REAL_MAP_ONLY failure: persistent card + working RETRY ───────────────
const reservePort = () => new Promise((resolve, reject) => { const s = createServer(); s.once("error", reject); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(e => e ? reject(e) : resolve(a.port)); }); });
const PORT = await reservePort();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
const TILE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPo6OgAAAM0AZnBrMCxAAAAAElFTkSuQmCC", "base64");
const BLANK_STYLE = JSON.stringify({ version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "#888" } }] });
const FID = "crssd-fall-2026", AT = "2026-09-27T01:00:00Z";
const JS_URL = lib.find(a => /\.js$/.test(a.url))?.route;

const CASES = [
  { name: "library fails to load", block: true },
  // Coachella 2027 has no fitted art and no surveyed outline yet, so offline it
  // has nothing to draw. (Festivals that do draw it: test-map-no-signal.mjs.)
  { name: "offline at mount", offline: true, fid: "coachella-2027", at: "2027-04-10T01:00:00Z" },
];
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  for (const C of CASES) {
    const fid = C.fid || FID, tag = `${fid} (${C.name})`;
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 } });
    await ctx.route(/server\.arcgisonline\.com|tiles\.openfreemap\.org\/planet/, r => r.fulfill({ status: 200, contentType: "image/png", body: TILE }));
    await ctx.route(/tiles\.openfreemap\.org\/styles\//, r => r.fulfill({ status: 200, contentType: "application/json", body: BLANK_STYLE }));
    await wireVendor(ctx);
    // Registered last, so it wins over wireVendor's MapLibre route until removed.
    const refuse = r => r.abort("internetdisconnected");
    if (C.block) await ctx.route(JS_URL, refuse);
    await ctx.clock.install({ time: new Date(C.at || AT) });
    await ctx.addInitScript(fid => {
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
      localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
    }, fid);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${fid}&tab=lineup`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid, fid, { timeout: 60000 });
    check(await page.evaluate(() => window.FESTIVAL_CONFIG.mapMode === "real"), `${tag}: the fixture festival is mapMode "real"`);
    if (C.offline) await ctx.setOffline(true);
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "Map")?.click());
    const card = await page.waitForFunction(() => /MAP UNAVAILABLE/.test(document.body.innerText), null, { timeout: 30000 }).then(() => true, () => false);
    check(card, `${tag}: an error card shows`);
    // Past the old 7-second note: the card is still there, with RETRY.
    await page.clock.runFor(9000);
    await page.waitForTimeout(300);
    const later = await page.evaluate(() => ({
      card: /MAP UNAVAILABLE/.test(document.body.innerText),
      retry: [...document.querySelectorAll("button")].some(b => b.innerText.trim() === "RETRY"),
      note: /CHECK YOUR CONNECTION/.test(document.body.innerText),
    }));
    check(later.card && later.retry, `${tag}: the card and RETRY are still on screen after 9 s`);
    check(!later.note, `${tag}: no transient "check your connection" note`);
    // The network comes back; RETRY brings the map up on the same screen.
    if (C.block) await ctx.unroute(JS_URL, refuse);
    if (C.offline) await ctx.setOffline(false);
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "RETRY")?.click());
    const up = await page.waitForFunction(() => !!window.__plurskyRealMap && window.__plurskyRealMap.loaded?.() && !/MAP UNAVAILABLE/.test(document.body.innerText),
      null, { timeout: 30000, polling: 250 }).then(() => true, () => false);
    if (!up) await page.clock.runFor(2000);
    const upNow = up || await page.evaluate(() => !!window.__plurskyRealMap && !/MAP UNAVAILABLE/.test(document.body.innerText));
    check(upNow, `${tag}: RETRY loads the map and clears the card`);
    check(!errors.length, `${tag}: no page errors (${errors.slice(0, 2).join(" | ")})`);
    await ctx.close();
  }
  // ── 3. Failure AFTER the map was usable: RETRY re-adds loaded-keyed markers ─
  // The map loads, a saved set puts a ★ on its stage, then a tile error raises
  // the card. RETRY builds a new map; the ★ (an effect keyed on `loaded`) must
  // come back on it. With `loaded` left true across the retry it never did.
  {
    const F3 = "lollapalooza-2026", AT3 = "2026-08-01T01:00:00Z";   // checked geometry: the real map draws its stages
    const tag = `${F3} (error after load)`;
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 } });
    await ctx.route(/server\.arcgisonline\.com|tiles\.openfreemap\.org\/planet/, r => r.fulfill({ status: 200, contentType: "image/png", body: TILE }));
    await ctx.route(/tiles\.openfreemap\.org\/styles\//, r => r.fulfill({ status: 200, contentType: "application/json", body: BLANK_STYLE }));
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date(AT3) });
    await ctx.addInitScript(fid => {
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
      localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
    }, F3);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    const URL = `http://127.0.0.1:${PORT}/index.html?f=${F3}&tab=lineup`;
    await page.goto(URL, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid, F3, { timeout: 60000 });
    const pick = await page.evaluate(fid => {
      // The ★ needs a stage the real map draws (REAL_MAP_STAGES), not just a set.
      const drawn = new Set((REAL_MAP_STAGES || []).map(st => st.id));
      const a = ARTISTS.find(x => Object.keys(savedStarsByStage([x.id])).some(id => drawn.has(id)));
      if (a) localStorage.setItem(`${fid}_saved_v1`, JSON.stringify([a.id]));
      return a?.id || null;
    }, F3);
    check(!!pick, `${tag}: fixture has a saved set that earns a ★ tonight`);
    await page.goto(URL, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid, F3, { timeout: 60000 });
    // RETRY lives on mapMode "real" festivals; none has checked stages yet
    // (III Points' are pending), so this fixture flips Lollapalooza in-page.
    await page.evaluate(() => { window.FESTIVAL_CONFIG.mapMode = "real"; });
    await page.evaluate(() => [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "Map")?.click());
    const stars = () => page.evaluate(() => [...document.querySelectorAll(".maplibregl-marker")].filter(m => m.textContent === "★").length);
    const starUp = () => page.waitForFunction(() => [...document.querySelectorAll(".maplibregl-marker")].some(m => m.textContent === "★"),
      null, { timeout: 30000, polling: 250 }).then(() => true, () => false);
    check(await starUp(), `${tag}: the map loads with the saved set's ★`);
    await page.evaluate(() => window.__plurskyRealMap.fire("error", { error: new Error("tile load failed") }));
    const card = await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.innerText.trim() === "RETRY"),
      null, { timeout: 10000 }).then(() => true, () => false);
    check(card, `${tag}: a tile error after load raises the card with RETRY`);
    await page.evaluate(() => { window.__oldMap = window.__plurskyRealMap; [...document.querySelectorAll("button")].find(b => b.innerText.trim() === "RETRY")?.click(); });
    const fresh = await page.waitForFunction(() => window.__plurskyRealMap && window.__plurskyRealMap !== window.__oldMap,
      null, { timeout: 30000, polling: 250 }).then(() => true, () => false);
    check(fresh, `${tag}: RETRY builds a new map`);
    check(await starUp(), `${tag}: the ★ is back on the new map after RETRY (got ${await stars()})`);
    check(!errors.length, `${tag}: no page errors (${errors.slice(0, 2).join(" | ")})`);
    await ctx.close();
  }
  await browser.close();
} finally {
  server.kill();
}

if (failed) { console.log(`✗ maplibre field load: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ maplibre field load: ${checks} checks (SW precaches PACK_LIB; REAL_MAP_ONLY failure keeps a card, RETRY recovers, re-adds loaded-keyed markers)`);
