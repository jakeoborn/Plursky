// test-festival-title.mjs: the festival's name on Lineup and Map, and the
// passport on Me (home-hub.jsx FestivalTitle, YourFestivalsSheet, MePassport).
//
// Lineup and Map used to show a festival without saying which one, and the
// first set row sat at the foot of the phone under a tall card. Held here:
//   · both screens name the open festival, and the name opens your festivals,
//   · picking one keeps you on the same screen, inside that festival,
//   · Lineup shows two whole set rows without a scroll at 393 and one at 320,
//   · Me has a stamp for each festival you marked, a stamp opens it on Home,
//     and with no marks it offers to add the first; nothing pans sideways.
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
const HERE = "decadence-arizona-2026";
const MARKS = {
  plursky_saved_festivals_v1: JSON.stringify({ v: 1, ids: [HERE, "edc-lv-2027"] }),
  plursky_been_festivals_v1: JSON.stringify({ v: 1, years: { "ultra-miami": [2026, 2025], coachella: [2025], "lights-all-night": [2025] } }),
};
try {
  await serverReady(BASE);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const open = async (tab, w, h, marks) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", reducedMotion: "reduce" });
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date("2026-12-20T20:00:00Z") });
    await ctx.addInitScript(kv => {
      if (sessionStorage.getItem("__s")) return; sessionStorage.setItem("__s", "1");
      for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
    }, { onboarded: "v1", plursky_get_app_dismissed_at: String(Date.parse("2026-12-20T20:00:00Z")), active_festival_id: HERE, active_festival_explicit: "1", plursky_display_name: "Test Raver", ...marks });
    const page = await ctx.newPage(); page.setDefaultTimeout(60000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`${BASE}?f=${HERE}&tab=${tab}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(tab === "me" ? "[data-me-passport]" : "[data-festival-title]");
    await page.clock.runFor(1500); await page.waitForTimeout(300);
    return { ctx, page, errors };
  };
  const flat = (page, tag, errors) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    .then(x => { check(x <= 0, `${tag}: pans ${x}px sideways`); check(!errors.length, `${tag}: ${errors.join(" | ")}`); });

  const screens = async (tab, w, h) => {
    const tag = `${tab} ${w}`, { ctx, page, errors } = await open(tab, w, h, MARKS);
    const title = page.locator(`[data-${tab}-header] [data-festival-title]`);
    check(/^Decadence Arizona/.test(await title.innerText()), `${tag}: the header does not name the festival`);
    check((await title.boundingBox()).height >= 44, `${tag}: the name is under 44px tall to tap`);
    if (tab === "lineup") {
      const rows = await page.evaluate(() => {
        const nav = Math.min(...[...document.querySelectorAll("nav")].filter(n => n.getBoundingClientRect().top > innerHeight / 2).map(n => n.getBoundingClientRect().top), innerHeight);
        return [...document.querySelectorAll('[data-lineup-scroll] .duo-add')].filter(b => { const r = b.getBoundingClientRect(); return r.top > 0 && r.bottom <= nav; }).length;
      });
      check(rows >= (w < 390 ? 1 : 2), `${tag}: ${rows} set rows show without a scroll`);
    }
    await flat(page, tag, errors);
    await title.click();
    const sheet = page.locator("[data-your-festivals]");
    check(await sheet.getAttribute("data-your-festivals") === "5", `${tag}: the sheet does not hold the 5 marked festivals`);
    check(await sheet.locator("[aria-current]").getAttribute("data-switch-to") === `id:${HERE}`, `${tag}: the open festival is not the one checked`);
    check(/No lineup yet|Early access/.test(await sheet.locator('[data-switch-to="id:edc-lv-2027"]').innerText()), `${tag}: a festival with no lineup does not say so`);
    await flat(page, `${tag} sheet`, errors);
    await sheet.locator('[data-switch-to="been:ultra-miami"]').click();
    await page.waitForFunction(() => window.FESTIVAL_CONFIG?.id === "ultra-miami-2026" && document.querySelector("[data-festival-title]"));
    check(await page.locator(`[data-${tab}-header] [data-festival-title="ultra-miami-2026"]`).count() === 1, `${tag}: switching did not stay on ${tab}`);
    await ctx.close();
  };
  const find = async () => {
    const { ctx, page } = await open("map", 393, 852, {});
    await page.click("[data-festival-title]");
    check(await page.locator("[data-switch-to]").count() === 1, "no marks: the sheet does not list just the open festival");
    await page.click("[data-switch-find]");
    await page.waitForSelector("[data-landing-finder]");
    check(true, "find opens");
    await ctx.close();
  };
  const me = async (w, h) => {
    const tag = `me ${w}`, { ctx, page, errors } = await open("me", w, h, MARKS);
    check(/3 festivals been to · 2 coming up/.test(await page.locator("[data-me-count]").innerText()), `${tag}: the count under the name is wrong`);
    if (await page.locator("[data-passport-all]").count()) await page.click("[data-passport-all]");
    const keys = await page.locator("[data-stamp]").evaluateAll(els => els.map(e => e.dataset.stamp));
    check(keys.length === 5 && keys.slice(0, 3).every(k => k.startsWith("been:")), `${tag}: stamps are ${keys.join(", ")}`);
    check(/2026, 2025/.test(await page.locator('[data-stamp="been:ultra-miami"]').innerText()), `${tag}: a stamp does not show every year`);
    check(await page.locator("[data-stamp]").evaluateAll(els => els.every(e => e.querySelector("img"))), `${tag}: a stamp has no picture`);
    await flat(page, tag, errors);
    await page.click('[data-stamp="been:coachella"]');
    await page.waitForSelector('[data-home-pick="been:coachella"]');
    check(await page.evaluate(id => FESTIVAL_CONFIG.id === id, HERE), `${tag}: looking at a stamp switched the open festival`);
    await ctx.close();
  };
  // The poster's place line never says the town twice ("Indio, Indio, CA").
  const place = async () => {
    const { ctx, page } = await open("map", 393, 852, {});
    const twice = await page.evaluate(() => FESTIVALS_REGISTRY.map(f => npPlace(f.config.locationShort, String(f.config.location || "").split(" · ").pop().trim()))
      .filter(p => { const w = p.toLowerCase().split(",").map(s => s.trim()); return new Set(w).size !== w.length; }));
    check(!twice.length, `place lines say a name twice: ${twice.join(" | ")}`);
    await ctx.close();
  };
  // Small phones: the welcome picture keeps its stage and crowd (the lower half of the art).
  const welcome = async () => {
    const { ctx, page } = await open("map", 320, 568, {});
    await page.evaluate(() => { localStorage.clear(); sessionStorage.removeItem("__s"); });
    await ctx.addInitScript(() => localStorage.removeItem("onboarded"));
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hh-sun");
    const r = await page.evaluate(() => { const i = document.querySelector(".hh-sun"), b = document.querySelector(".hh-words").getBoundingClientRect(); return { h: i.clientHeight, pos: getComputedStyle(i).objectPosition, over: b.bottom - innerHeight }; });
    check(r.h >= 230 && r.pos === "50% 100%" && r.over <= 1, `welcome 320x568: ${JSON.stringify(r)}`);
    await ctx.close();
  };
  const empty = async () => {
    const { ctx, page, errors } = await open("me", 393, 852, {});
    check(await page.locator("[data-stamp]").count() === 0 && await page.locator("[data-passport-add]").count() === 1, "no marks: the passport does not offer to add the first");
    await flat(page, "me empty", errors);
    await page.click("[data-passport-add]");
    await page.waitForSelector('[data-home-mode="been"][aria-pressed="true"], [data-home-mode="been"][aria-selected="true"], [data-home-mode="been"][aria-checked="true"]');
    check(true, "opens on I've been");
    await ctx.close();
  };
  await Promise.all([
    screens("lineup", 393, 852), screens("map", 393, 852), screens("lineup", 320, 700), screens("map", 1280, 900),
    find(), me(393, 852), me(320, 640), me(1280, 900), empty(), place(), welcome(),
  ]);
  await browser.close();
} catch (e) { check(false, String(e.message || e).split("\n").slice(0, 3).join(" ")); }
finally { server.kill(); }
console.log(failed ? `\n${failed} of ${checks} checks failed` : `✓ festival title and passport: ${checks} checks`);
process.exit(failed ? 1 : 0);
