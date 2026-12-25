#!/usr/bin/env node
// What another person can put in front of this one: a crew invitation link, a
// crewmate's name on the map, a sign-in link.
//   - opening ?crew=CODE joins nothing and shares nothing until Join is pressed
//   - a crewmate's name or colour never reaches the map marker as markup
//   - a sign-in finishes only in the browser that started it (pkce)
//   node scripts/test-outside-input.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

// The real marker code, sliced from map.jsx.
const MAP = readFileSync(ROOT + "map.jsx", "utf8");
const from = MAP.indexOf("      const text = (v) => String(v)"), to = MAP.indexOf("        entry.sig = sig;", from);
assert.ok(from > 0 && to > from, "marker code found in map.jsx");
const marker = new Function("f", "seen", "_presColor", "wrap", `const live = { [f.id]: { wrap, sig: "" } }, window = {}, map = {}, lat = 0, lng = 0;
  ${MAP.slice(from, to)} }`);
const wrap = {}, seen = { color: "#fff", freshness: "fresh", label: "" };
marker({ id: "p1", name: `<img src=x onerror="alert(1)">`, color: `red"><script>1</script>` }, seen, () => "#30D158", wrap);
assert.ok(!/<img|<script/i.test(wrap.innerHTML), "markup in a name or colour is not markup on the map");
assert.ok(wrap.innerHTML.includes("#30D158"), "a colour that is not one falls back to the person's own");
marker({ id: "p1", name: "Ana", color: "#FFD60A" }, seen, () => "", wrap);
assert.ok(wrap.innerHTML.includes(">ANA<") && wrap.innerHTML.includes("background:#FFD60A;"), "an ordinary name and colour are unchanged");

const port = await new Promise((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
let browser;
try {
  await serverReady(`http://127.0.0.1:${port}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 } });
  await wireVendor(ctx);
  await ctx.route(/supabase\.co/, r => r.abort());
  await ctx.addInitScript(() => {
    for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: "edc-lv-2026", active_festival_explicit: "1", cloud_nudge_seen: "1",
      plursky_display_name: "Bo", user_name: "Bo", plursky_group_code: "MINE12",
      plursky_share_state: JSON.stringify({ active: true, includeGps: false, includeStage: true, stageOnly: 2, expiresAt: Date.now() + 3600e3 }) })) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    window.__chans = [];
    let real;
    Object.defineProperty(window, "supabase", { configurable: true, set(v) { real = v; }, get() {
      return real && { ...real, createClient: (...a) => {
        window.__auth = a[2]?.auth;
        const c = real.createClient(...a);
        c.channel = (name) => { window.__chans.push(name); const ch = { on: () => ch, subscribe(cb) { if (cb) setTimeout(() => cb("SUBSCRIBED"), 0); return ch; }, send() {}, track: async () => {}, unsubscribe() {}, presenceState: () => ({}) }; return ch; };
        c.removeChannel = () => {};
        return c;
      } };
    } });
  });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  const visit = async () => { await page.goto(`http://127.0.0.1:${port}/index.html?crew=EVIL99`, { waitUntil: "domcontentloaded" }); await page.getByText("Join crew EVIL99?").waitFor({ timeout: 60000 }); await page.waitForTimeout(800); };
  const now = () => page.evaluate(() => ({ code: localStorage.getItem("plursky_group_code"), chans: window.__chans.filter(n => n.includes("EVIL99")) }));
  await visit();
  assert.deepEqual(await now(), { code: "MINE12", chans: [] }, "opening the link joins and shares nothing");
  assert.equal(await page.evaluate(() => window.__auth?.flowType), "pkce", "sign-in uses pkce");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.getByRole("button", { name: "NOT NOW" }).click();
  await page.waitForTimeout(400);
  assert.equal(await page.getByText("Join crew EVIL99?").count(), 0);
  assert.deepEqual(await now(), { code: "MINE12", chans: [] }, "Not now joins nothing");
  await visit();
  await page.getByRole("button", { name: "JOIN CREW" }).click();
  await page.waitForFunction(() => window.__chans.some(n => n.includes("EVIL99")), null, { timeout: 8000 });
  assert.equal((await now()).code, "EVIL99", "Join joins that crew");
  assert.deepEqual(errors, [], "no page errors");
  console.log("ok: links and names from other people ask first and stay text");
} finally { await browser?.close(); server.kill(); }
