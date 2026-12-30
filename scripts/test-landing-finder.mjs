// test-landing-finder.mjs: Find a festival, by month and by region.
//
// Jake 2026-12-08: picking a festival meant scrolling ~80 rows. The finder
// (home-hub.jsx FindFestivalScreen, ?tab=find) groups festivals still to come
// by region and by start month. This gate holds it to the registry:
//   · every festival maps to a named region (none drop to "Elsewhere"),
//   · the region chips and the month chips each add up to "Everywhere",
//   · tapping a region lists exactly that many festivals, each of them in that
//     region, and "Everywhere" brings the full list back,
//   · marking one "going" sticks, and nothing pans sideways at 320 / 393 / 1280.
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
    await page.goto(`${BASE}?tab=find`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-landing-finder]", { timeout: 60000 });
    await page.clock.runFor(500);
    return { ctx, page, errors };
  };

  for (const [w, h] of [[320, 700], [393, 852], [1280, 900]]) {
    const tag = `${w}px`;
    const { ctx, page, errors } = await open(w, h);
    const s = await page.evaluate(() => ({
      unread: FESTIVALS_REGISTRY.filter(f => _festivalRegion(f) === "other").map(f => f.config.id),
      regions: [...document.querySelectorAll("[data-landing-region]")].map(b => ({ id: b.getAttribute("data-landing-region"), n: +b.dataset.n })),
      months: [...document.querySelectorAll("[data-landing-month]")].map(b => +b.dataset.n),
      every: [...document.querySelectorAll('[data-landing-finder] [role="group"][aria-label="Region"] button')][0]?.dataset.n,
      hscroll: document.documentElement.scrollWidth > innerWidth,
    }));
    const every = +s.every;
    check(s.unread.length === 0, `${tag}: every festival has a named region (unread: ${s.unread.join(", ") || "none"})`);
    check(every > 0, `${tag}: "Everywhere" counts the festivals to come (${s.every})`);
    check(s.regions.reduce((n, r) => n + r.n, 0) === every, `${tag}: region chips add up to Everywhere (${s.regions.map(r => `${r.id} ${r.n}`).join(" | ")})`);
    check(s.months.reduce((n, m) => n + m, 0) === every, `${tag}: month chips add up to Everywhere (${s.months.join(" | ")})`);
    check(!s.hscroll, `${tag}: no sideways pan`);

    // Each region, through its chip: exactly that many rows, all in that region.
    for (const r of s.regions) {
      await page.click(`[data-landing-region="${r.id}"]`);
      await page.clock.runFor(200);
      const got = await page.evaluate((id) => {
        const rows = [...document.querySelectorAll("[data-landing-row]")].map(x => x.getAttribute("data-landing-row"));
        const upcoming = rows.filter(rid => { const f = FESTIVALS_REGISTRY.find(e => e.config.id === rid); const ph = _festivalPhase(f, Date.now()); return ph === "live" || ph === "upcoming"; });
        const off = rows.filter(rid => _festivalRegion(FESTIVALS_REGISTRY.find(e => e.config.id === rid)) !== id);
        return { upcoming: upcoming.length, off, on: document.querySelector(`[data-landing-region="${id}"]`).getAttribute("aria-pressed") };
      }, r.id);
      check(got.upcoming === r.n, `${tag}: ${r.id}: lists ${r.n} festivals to come (${got.upcoming})`);
      check(got.off.length === 0, `${tag}: ${r.id}: lists nothing from another region (${got.off.join(", ") || "none"})`);
      check(got.on === "true", `${tag}: ${r.id}: its chip reads as on`);
    }
    // Everywhere brings back every festival that has not ended.
    await page.click('[data-landing-finder] [aria-label="Region"] button');
    await page.clock.runFor(200);
    const restored = await page.evaluate(() => ({ rows: document.querySelectorAll("[data-landing-row]").length, all: FESTIVALS_REGISTRY.filter(f => _festivalPhase(f, Date.now()) !== "ended").length }));
    check(restored.rows === restored.all && restored.rows > 40, `${tag}: Everywhere lists every festival to come (${restored.rows} of ${restored.all})`);
    // The corner marks it; the mark survives a reload.
    const mark = page.locator("[data-landing-row] [data-home-mark]").nth(1), id = (await mark.getAttribute("data-home-mark")).slice(3);
    await mark.click(); await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector("[data-landing-finder]", { timeout: 60000 });
    check(await page.getAttribute(`[data-home-mark="id:${id}"]`, "aria-pressed") === "true", `${tag}: ${id} stays marked as going after a reload`);
    // The other list: past festivals, marked with a year.
    await page.click('[data-home-mode="been"]');
    await page.click('[data-home-mark="been:ultra-miami"]');
    const been = await page.evaluate(() => ({ years: JSON.parse(localStorage.getItem("plursky_been_festivals_v1") || "{}").years, ask: !!document.querySelector('[data-home-years="ultra-miami"] [aria-pressed="true"]') }));
    check(been.ask && been.years?.["ultra-miami"]?.length === 1, `${tag}: I've been marks Ultra Miami's last year and asks which years (${JSON.stringify(been)})`);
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
      other: document.querySelector('[data-landing-region="other"]')?.dataset.n || "",
      unread: FESTIVALS_REGISTRY.filter(f => _festivalRegion(f) === "other").map(f => f.config.id),
    }));
    check(m.unread.includes("sziget-2027"), `mutation: a festival with no region reads as Elsewhere (${m.unread.join(", ") || "none"})`);
    check(m.other === "1", `mutation: Elsewhere gets its own counted chip ("${m.other}")`);
    await ctx.close();
  }
  await browser.close();
} catch (e) {
  check(false, `finder: ${String(e.message || e).split("\n")[0]}`);
} finally { server.kill(); }
if (failed) { console.log(`  ✗ landing finder: ${checks - failed}/${checks} checks`); process.exit(1); }
console.log(`  ✓ landing finder: ${checks} checks (regions and months add up, every region filters to itself, Everywhere restores, going and been marks stick; mutation caught)`);
