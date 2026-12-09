// test-landing-finder.mjs: General Home's "where and when" finder.
//
// Jake 2026-12-08: picking a festival meant scrolling ~80 rows. The finder
// (landing.jsx LandingFinder) groups festivals still to come by region and by
// start month. This gate holds it to the registry:
//   · every festival maps to a named region (none drop to "Elsewhere"),
//   · the region chips and the month chips each add up to "Everywhere",
//   · tapping a region (chip or map pin) lists exactly that many festivals,
//     each of them in that region, and "Show all" brings the full list back,
//   · the world map draws, and nothing pans sideways at 320 / 393 / 1280.
// Mutation: a festival with no region field and an unreadable location must
// surface as "Elsewhere" in its own chip, never vanish.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { join, dirname } from "node:path";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const port = await new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
const BASE = `http://127.0.0.1:${port}/index.html`;
// Pinned clock: the counts must not drift as festivals end.
const AT = "2026-12-08T18:00:00Z";
try {
  await serverReady(BASE);
  // CI has no Playwright browser download; use the runner's Chrome, as every
  // other browser gate does.
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const open = async (w, h, init) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date(AT) });
    await ctx.addInitScript(() => { localStorage.setItem("onboarded", "v1"); localStorage.setItem("plursky_get_app_dismissed_at", String(Date.now())); });
    if (init) await ctx.addInitScript(init);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-landing-finder]", { timeout: 60000 });
    await page.clock.runFor(500);
    return { ctx, page, errors };
  };
  const num = s => +(String(s).match(/·\s*(\d+)/) || [])[1];

  for (const [w, h] of [[320, 700], [393, 852], [1280, 900]]) {
    const tag = `${w}px`;
    const { ctx, page, errors } = await open(w, h);
    const s = await page.evaluate(() => ({
      unread: FESTIVALS_REGISTRY.filter(f => _festivalRegion(f) === "other").map(f => f.config.id),
      regions: [...document.querySelectorAll("[data-landing-region]")].map(b => ({ id: b.getAttribute("data-landing-region"), t: b.textContent })),
      months: [...document.querySelectorAll("[data-landing-month]")].map(b => b.textContent),
      every: [...document.querySelectorAll('[data-landing-finder] [role="group"][aria-label="Region"] button')][0]?.textContent || "",
      pins: document.querySelectorAll("[data-landing-pin]").length,
      dots: (document.querySelector("[data-landing-world] path")?.getAttribute("d") || "").length,
      hscroll: document.documentElement.scrollWidth > innerWidth,
    }));
    const every = num(s.every);
    check(s.unread.length === 0, `${tag}: every festival has a named region (unread: ${s.unread.join(", ") || "none"})`);
    check(every > 0, `${tag}: "Everywhere" counts the festivals to come (${s.every})`);
    check(s.regions.reduce((n, r) => n + num(r.t), 0) === every, `${tag}: region chips add up to Everywhere (${s.regions.map(r => r.t).join(" | ")})`);
    check(s.months.reduce((n, m) => n + num(m), 0) === every, `${tag}: month chips add up to Everywhere (${s.months.join(" | ")})`);
    check(s.pins === s.regions.length, `${tag}: one map pin per region chip (${s.pins} pins, ${s.regions.length} chips)`);
    check(s.dots > 5000, `${tag}: the dotted world draws (${s.dots} chars of path)`);
    check(!s.hscroll, `${tag}: no sideways pan`);

    // Each region, through its chip: exactly that many rows, all in that region.
    for (const r of s.regions) {
      await page.click(`[data-landing-region="${r.id}"]`);
      await page.clock.runFor(200);
      const got = await page.evaluate((id) => {
        const rows = [...document.querySelectorAll("[data-landing-row]")].map(x => x.getAttribute("data-landing-row"));
        const upcoming = rows.filter(rid => { const f = FESTIVALS_REGISTRY.find(e => e.config.id === rid); const ph = _festivalPhase(f, Date.now()); return ph === "live" || ph === "upcoming"; });
        const off = rows.filter(rid => _festivalRegion(FESTIVALS_REGISTRY.find(e => e.config.id === rid)) !== id);
        return { upcoming: upcoming.length, off, summary: document.querySelector("[data-landing-filter-summary]")?.textContent || "" };
      }, r.id);
      check(got.upcoming === num(r.t), `${tag}: ${r.id}: lists ${num(r.t)} festivals to come (${got.upcoming})`);
      check(got.off.length === 0, `${tag}: ${r.id}: lists nothing from another region (${got.off.join(", ") || "none"})`);
      check(/Show all/.test(got.summary), `${tag}: ${r.id}: says what is filtered and offers Show all ("${got.summary}")`);
    }
    // The map pin does the same as its chip, and Show all restores everything.
    const first = s.regions[0];
    await page.click('button:has-text("Show all")');
    await page.click(`[data-landing-pin="${first.id}"]`);
    await page.clock.runFor(200);
    const viaPin = await page.$$eval("[data-landing-row]", rs => rs.length);
    await page.click('button:has-text("Show all")');
    await page.clock.runFor(200);
    const restored = await page.evaluate(() => ({ rows: document.querySelectorAll("[data-landing-row]").length, all: FESTIVALS_REGISTRY.length }));
    check(viaPin > 0 && viaPin < restored.rows, `${tag}: the ${first.id} map pin filters like its chip (${viaPin} of ${restored.rows})`);
    check(restored.rows === restored.all, `${tag}: Show all lists every festival again (${restored.rows} of ${restored.all})`);
    check(errors.length === 0, `${tag}: no page errors (${errors.slice(0, 2).join(" | ")})`);
    await ctx.close();
  }

  // Mutation: strip one festival's region and location. It must show up as
  // "Elsewhere", counted, not disappear from the finder.
  {
    const { ctx, page } = await open(393, 852, () => {
      const t = setInterval(() => {
        const R = window.FESTIVALS_REGISTRY;
        const f = R && R.find(e => e.config && e.config.id === "sziget-2027");
        if (f) { delete f.region; f.config.location = "Somewhere"; clearInterval(t); }
      }, 1);
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-landing-finder]", { timeout: 60000 });
    await page.clock.runFor(500);
    const m = await page.evaluate(() => ({
      other: document.querySelector('[data-landing-region="other"]')?.textContent || "",
      unread: FESTIVALS_REGISTRY.filter(f => _festivalRegion(f) === "other").map(f => f.config.id),
    }));
    check(m.unread.includes("sziget-2027"), `mutation: a festival with no region reads as Elsewhere (${m.unread.join(", ") || "none"})`);
    check(/Elsewhere · 1/.test(m.other), `mutation: Elsewhere gets its own counted chip ("${m.other}")`);
    await ctx.close();
  }
  await browser.close();
} catch (e) {
  check(false, `finder: ${String(e.message || e).split("\n")[0]}`);
} finally { server.kill(); }
if (failed) { console.log(`  ✗ landing finder: ${checks - failed}/${checks} checks`); process.exit(1); }
console.log(`  ✓ landing finder: ${checks} checks (regions and months add up, every region filters to itself, the map pin matches its chip, Show all restores; mutation caught)`);
