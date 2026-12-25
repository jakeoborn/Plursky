#!/usr/bin/env node
// Cold start with no internet: the app as the phone ships it (dist/, from
// build.mjs), a fresh profile with nothing cached and no service worker (the
// iPhone app has none), and every outside server refused. The lineup and the
// festival map must both be on screen, every time.
//
//   node scripts/test-offline-cold-start.mjs [runs=3] [--cpu=4] [--json]
//
// --cpu throttles the processor (4 = Playwright's stand-in for a mid-range
// phone). The time reported is navigation start to the first named act of the
// lineup being visible, and then tap on Map to the map being drawn.
import { chromium } from "playwright";
import { existsSync, statSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join, dirname, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "dist");
const RUNS = +(process.argv[2] || 3) || 3;
const CPU = +((process.argv.find(a => a.startsWith("--cpu=")) || "--cpu=1").slice(6)) || 1;
if (!existsSync(join(DIST, "index.html"))) { console.log("✗ offline cold start: dist/ missing — run node scripts/build.mjs"); process.exit(1); }

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  const p = join(DIST, decodeURIComponent(req.url.split("?")[0]).replace(/\/$/, "/index.html"));
  if (!p.startsWith(DIST) || !existsSync(p) || !statSync(p).isFile()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream", "cache-control": "no-store" });
  res.end(readFileSync(p));
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// One festival with a drawn plate and one on the street map (mapMode "real").
const FESTS = [
  { fid: "edc-lv-2026", at: "2026-05-16T04:00:00Z" },
  { fid: "crssd-fall-2026", at: "2026-09-27T01:00:00Z" },
];
const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const times = [], fails = [], asked = new Set();

async function one(i) {
  const f = FESTS[i % FESTS.length], tag = `run ${i + 1} (${f.fid})`;
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 } });
  await ctx.route(u => u.origin !== BASE, r => { asked.add(new URL(r.request().url()).host); r.abort("internetdisconnected"); });
  await ctx.addInitScript(({ fid, at }) => {
    // Pin the date without touching performance timing.
    const D = Date, shift = D.parse(at) - D.now();
    window.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(D.now() + shift); } static now() { return D.now() + shift; } };
    Object.defineProperty(navigator, "onLine", { get: () => false });
    localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
    localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
  }, f);
  const page = await ctx.newPage();
  const errs = []; page.on("pageerror", e => errs.push(e.message));
  if (CPU > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU }); }
  try {
    await page.goto(`${BASE}/index.html?f=${f.fid}&tab=lineup`, { waitUntil: "commit" });
    const lineup = await page.waitForFunction(() => {
      const names = (window.ARTISTS || []).map(a => a.name), t = document.getElementById("root")?.innerText || "";
      return names.length && names.filter(n => t.includes(n)).length >= 3 ? performance.now() : 0;
    }, null, { timeout: 30000, polling: 50 }).then(h => h.jsonValue());
    const t0 = Date.now();
    await page.getByRole("button", { name: /^Map$/ }).first().click();
    await page.waitForFunction(() => {
      if (window.__plurskyRealMap) return true;
      return [...document.querySelectorAll("img, svg image")].some(im => /\.(svg|webp|jpg)/.test(im.src || im.href?.baseVal || "") && im.getBoundingClientRect().width > 200 && (im.naturalWidth === undefined || im.naturalWidth > 0));
    }, null, { timeout: 30000, polling: 50 });
    times.push({ fid: f.fid, lineup, map: Date.now() - t0 });
    if (errs.length) fails.push(`${tag}: page error ${errs[0]}`);
  } catch (e) {
    fails.push(`${tag}: ${e.message.split("\n")[0]} ${errs[0] || ""} | ${(await page.evaluate(() => document.body.innerText.slice(0, 160)).catch(() => "")).replace(/\s+/g, " ")}`);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT }).catch(() => {});
  }
  await ctx.close();
}
try {
  // Timed runs go one at a time so they never compete for the processor.
  const lanes = CPU > 1 ? 1 : 3; let n = 0;
  await Promise.all(Array.from({ length: lanes }, async () => { while (n < RUNS) await one(n++); }));
} finally { await browser.close(); server.close(); }

const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(p * s.length))]) : null; };
const L = times.map(t => t.lineup), M = times.map(t => t.map);
if (process.argv.includes("--json")) console.log(JSON.stringify({ runs: RUNS, cpu: CPU, ok: times.length, fails, lineup: { p50: q(L, .5), max: q(L, 1) }, map: { p50: q(M, .5), max: q(M, 1) }, refused: [...asked] }));
fails.forEach(f => console.log(`  ✗ ${f}`));
if (fails.length || times.length !== RUNS) { console.log(`✗ offline cold start: ${times.length - 0} of ${RUNS} opened with no internet`); process.exit(1); }
console.log(`  ✓ offline cold start: ${RUNS} of ${RUNS} opened with no internet; lineup ${q(L, .5)} ms (slowest ${q(L, 1)}), map ${q(M, .5)} ms (slowest ${q(M, 1)})${CPU > 1 ? `, processor slowed ${CPU}x` : ""}`);
