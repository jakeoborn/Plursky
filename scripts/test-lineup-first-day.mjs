#!/usr/bin/env node
// Lineup must never open on a day with no acts while other acts are listed.
// Before the day split is out, some or all acts have no day (Sonar 2027: none
// has one; Creamfields 2027: nobody on Thursday yet), and day 1 looked empty.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const PORT = await new Promise((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  // The last two are controls: every day has acts, so day 1 stays the start.
  for (const fid of ["sonar-2027", "creamfields-2027", "awakenings-2027", "dwp-2026"]) {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 } });
    await wireVendor(ctx);
    await ctx.addInitScript(f => {
      for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: f, active_festival_explicit: "1", cloud_nudge_seen: "1", plursky_lineup_view: "list" })) localStorage.setItem(k, v);
    }, fid);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${fid}&tab=lineup`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(f => window.FESTIVAL_CONFIG?.id === f && !!document.querySelector('[role="tablist"][aria-label="Festival day"]'), fid, { timeout: 60000 });
    await page.waitForSelector("[data-set-name]", { timeout: 8000 }).catch(() => {});
    const got = await page.evaluate(() => {
      const n = [...new Set(window.ARTISTS.map(a => a.day))], first = window.DAYS.find(d => n.includes(d.n));
      const tab = document.querySelector('[aria-label="Festival day"] [aria-selected="true"]');
      return { rows: document.querySelectorAll("[data-set-name]").length, tab: tab?.textContent.trim() || "", want: first ? first.label : "TBA" };
    });
    check(got.rows > 0, `${fid}: Lineup opens on "${got.tab}" with no acts`);
    check(got.tab.toLowerCase().startsWith(got.want.toLowerCase()) , `${fid}: opens on "${got.tab}", wanted "${got.want}"`);
    check(!errors.length, `${fid}: page errors ${errors.slice(0, 2).join(" / ")}`);
    await ctx.close();
  }
  await browser.close();
} catch (e) { check(false, `harness: ${e.message.split("\n")[0]}`); }
finally { server.kill(); }
if (failed) { console.log(`  ✗ lineup first day: ${failed}/${checks} failed`); process.exit(1); }
console.log(`  ✓ lineup first day: ${checks} checks`);
