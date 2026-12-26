#!/usr/bin/env node
// Artist screen: an act with no day (billed, not yet placed by any official
// schedule) renders instead of crashing.
//
// On main at e334e97 every one of Escape Halloween 2026's 20 lineup-card acts
// threw "Cannot read properties of undefined (reading 'label')" on its artist
// screen: DAYS.find(d => d.n === a.day).label with a.day null. The fix (first
// written in #240) says "DAY + SET TIME NOT PUBLISHED", pills "DAY TBA" and
// drops the SCHEDULE jump, which has no day to jump to.
//
// A FIXTURE act, not Escape's live data: Escape's acts gain days the moment
// its set times publish, and a test pinned to them would go vacuous then.
// Cases: no day; a day but no set time; a control act with both; a
// lineup-only act (provisional, no stage) whose day the festival announced.
// Then every festival in the app: an act's day is announced unless its lineup
// is the one bucket labelled "TBA" (no day split published) or it has no day.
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
function check(ok, msg) { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } }

const reservePort = () => new Promise((resolve, reject) => { const s = createServer(); s.once("error", reject); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(e => e ? reject(e) : resolve(a.port)); }); });
const PORT = await reservePort();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const FID = "acl-2026";
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 } });
  await wireVendor(ctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
  await ctx.addInitScript(fid => {
    localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
    localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
  }, FID);
  const page = await ctx.newPage();
  // The clock is PINNED before ACL (Sep 20). On the real clock this gate went
  // red on Oct 2, ACL's first day, through a different path: Home's stage
  // board ran toNightMin(null) on a live night. That path has its own case
  // below, pinned inside a live night, so neither depends on today's date.
  await page.clock.setFixedTime(new Date("2026-09-20T17:00:00Z"));
  // React catches a render crash and logs it, so a pageerror alone misses it.
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error" && /TypeError|Cannot read|is not a function|The above error/.test(m.text())) errors.push(m.text().slice(0, 160)); });
  await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid && window.ARTISTS?.length && typeof window._pushNav === "function", FID, { timeout: 60000 });

  const control = await page.evaluate(() => window.ARTISTS.find(a => a.day != null && a.start));
  const fixtures = await page.evaluate(() => {
    const stage = window.STAGES[0].id;
    const base = { stage, genre: "house", tier: 1, img: "linear-gradient(#222,#444)" };
    const noDay  = { ...base, id: "fixture-no-day-act",  name: "Fixture No Day Act",  day: null, start: null, end: null };
    const noTime = { ...base, id: "fixture-no-time-act", name: "Fixture No Time Act", day: window.DAYS[0].n, start: null, end: null };
    // W11: no stage either (a lineup-only festival's act). The card says what is missing once.
    const noStage = { ...base, stage: null, id: "fixture-no-stage-act", name: "Fixture No Stage Act", day: null, start: null, end: null };
    // Lollapalooza India 2027's shape: the poster splits the days, no stages or times.
    const lineupDay = { ...base, stage: null, id: "fixture-lineup-day-act", name: "Fixture Lineup Day Act", day: window.DAYS[0].n, start: "", end: "", provisional: true };
    window.ARTISTS = [...window.ARTISTS, noDay, noTime, noStage, lineupDay];
    return { noDay, noTime, noStage, lineupDay };
  });

  const open = async (a) => {
    const before = errors.length;
    await page.evaluate(id => window._pushNav({ artist: id }), a.id);
    await page.waitForTimeout(800);
    const s = await page.evaluate(() => ({
      text: document.body.innerText,
      // The board's chip is sentence case ("Schedule"); the gate is about the jump existing.
      schedule: [...document.querySelectorAll("button")].some(b => /^schedule$/i.test(b.innerText.trim())),
      // Exact text of the hero pill. A substring match let "DAY TBA · —" pass.
      pill: [...document.querySelectorAll("[data-artist-day-pill]")].map(e => e.textContent.trim()),
      card: document.querySelector("[data-artist-set-card]")?.innerText || "",
      onMap: [...document.querySelectorAll("[data-artist-set-card] button")].some(b => /^on map$/i.test(b.innerText.trim())),
    }));
    await page.evaluate(() => window._popNav && window._popNav());
    await page.waitForTimeout(300);
    return { ...s, errs: errors.slice(before) };
  };

  const nd = await open(fixtures.noDay);
  check(nd.errs.length === 0, `no-day act: the artist screen throws nothing (got ${JSON.stringify(nd.errs)})`);
  check(nd.text.toUpperCase().includes("FIXTURE NO DAY ACT"), "no-day act: its artist screen renders the act");
  check(nd.text.includes("DAY + SET TIME NOT PUBLISHED"), "no-day act: says the day and set time are not published");
  check(nd.pill.length === 1 && nd.pill[0] === "DAY TBA", `no-day act: the hero pill is exactly "DAY TBA", no separator and no placeholder time (got ${JSON.stringify(nd.pill)})`);
  check(!/DAY null|DAY undefined/.test(nd.text), "no-day act: no 'null'/'undefined' leaks into the copy");
  check(!nd.schedule, "no-day act: no SCHEDULE jump (there is no day to jump to)");

  check(!/TBA/i.test(nd.card) && nd.onMap, `no-day act with a stage: the set card names its stage, says once what is missing, and keeps On map (got ${JSON.stringify(nd.card)})`);

  const ns = await open(fixtures.noStage);
  check(ns.errs.length === 0, `no-stage act: the artist screen throws nothing (got ${JSON.stringify(ns.errs)})`);
  const tbaCount = (ns.card.match(/TBA|NOT PUBLISHED/gi) || []).length;
  check(tbaCount === 1 && ns.card.includes("DAY, STAGE + SET TIME NOT PUBLISHED"), `no-stage act: the set card says once that day, stage and set time are not published (got ${JSON.stringify(ns.card)})`);
  check(!ns.onMap, "no-stage act: no On map jump (there is no stage to show)");
  check(!ns.schedule, "no-stage act: no SCHEDULE jump");

  const nt = await open(fixtures.noTime);
  check(nt.errs.length === 0, `no-time act: the artist screen throws nothing (got ${JSON.stringify(nt.errs)})`);
  check(nt.text.includes("SET TIME NOT PUBLISHED") && !nt.text.includes("DAY + SET TIME NOT PUBLISHED"), "no-time act: names its day and says the set time is not published");
  check(nt.schedule, "no-time act: keeps the SCHEDULE jump to its day");
  check(nt.pill.length === 1 && nt.pill[0] === `DAY ${fixtures.noTime.day}`, `no-time act: the hero pill is exactly its day, no placeholder time (got ${JSON.stringify(nt.pill)})`);

  const ld = await open(fixtures.lineupDay);
  const dayName = await page.evaluate(n => FESTIVAL_CONFIG.dayDates[n].name, fixtures.lineupDay.day);
  check(ld.errs.length === 0, `lineup-only act: the artist screen throws nothing (got ${JSON.stringify(ld.errs)})`);
  check(ld.pill.length === 1 && ld.pill[0] === `DAY ${fixtures.lineupDay.day}`, `lineup-only act: the hero pill is its announced day (got ${JSON.stringify(ld.pill)})`);
  check(ld.card.includes(dayName) && ld.card.includes("STAGE + SET TIME NOT PUBLISHED") && !/DAY, STAGE|Not on the schedule/i.test(ld.card), `lineup-only act: the set card names ${dayName} and says only the stage and set time are missing (got ${JSON.stringify(ld.card)})`);

  const sweep = await page.evaluate(() => {
    const out = { festivals: 0, announced: 0, bucket: 0, none: 0, wrong: [] };
    for (const [id, ds] of Object.entries(_DATA_SETS)) {
      const days = _daysFor(ds.config); out.festivals++;
      for (const a of ds.artists || []) {
        const kind = a.day == null ? "none" : ds.config.dayDates?.[a.day]?.short === "TBA" ? "bucket" : "announced";
        out[kind]++;
        const got = announcedDay(a, days);
        if ((kind === "announced") !== !!got || (got && got.n !== a.day)) out.wrong.push(`${id}: ${a.name}`);
      }
    }
    return out;
  });
  check(sweep.wrong.length === 0, `every festival: the announced day shows, and only that (wrong: ${JSON.stringify(sweep.wrong.slice(0, 5))})`);
  check(sweep.announced > 0 && sweep.bucket > 0 && sweep.none > 0, `every festival: the sweep saw all three cases (${JSON.stringify(sweep)})`);

  const c = await open(control);
  check(c.errs.length === 0, "control: a timed act's screen throws nothing");
  check(c.schedule, "control: a timed act keeps its SCHEDULE jump");
  check(!c.text.includes("NOT PUBLISHED"), "control: a timed act shows no 'not published' copy");
  const controlTime = await page.evaluate(t => fmt12(t), control.start);
  check(c.pill.length === 1 && c.pill[0] === `DAY ${control.day} · ${controlTime}`, `control: a timed act keeps its day and time in the pill (got ${JSON.stringify(c.pill)})`);

  // Live night: an act with a day but no set time, on TONIGHT's night. Home's
  // stage board ("next on this stage") and Tonight's Plan both sort tonight's
  // acts by start; a null start threw and took the whole Home screen down.
  // Pinned to ACL W1 Saturday 20:00 CDT, with the fixture saved.
  {
    const lctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 } });
    await wireVendor(lctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
    await lctx.addInitScript(fid => {
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("active_festival_id", fid);
      localStorage.setItem("active_festival_explicit", "1"); localStorage.setItem("cloud_nudge_seen", "1");
    }, FID);
    const lp = await lctx.newPage();
    await lp.clock.setFixedTime(new Date("2026-10-04T01:00:00Z"));
    const lerr = []; lp.on("pageerror", e => lerr.push(e.message));
    lp.on("console", m => { if (m.type() === "error" && /TypeError|Cannot read|is not a function|The above error/.test(m.text())) lerr.push(m.text().slice(0, 160)); });
    await lp.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}&tab=home`, { waitUntil: "domcontentloaded" });
    await lp.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid && window.ARTISTS?.length && typeof window._pushNav === "function", FID, { timeout: 60000 });
    const night = await lp.evaluate(() => { try { return NOW.night; } catch { return undefined; } });
    check(night != null, `live night: the pinned clock is inside an ACL night (NOW.night = ${night})`);
    await lp.evaluate(n => {
      const a = { id: "fixture-tonight-no-time", name: "Fixture Tonight No Time", stage: window.STAGES[0].id, genre: "house", tier: 1, img: "linear-gradient(#222,#444)", day: n, start: null, end: null };
      window.ARTISTS = [...window.ARTISTS, a];
      try { localStorage.setItem(`${window.FESTIVAL_CONFIG.id}_saved_v1`, JSON.stringify([a.id])); } catch {}
    }, night);
    // Re-render Home over the new lineup: open an artist and come back.
    await lp.evaluate(() => window._pushNav({ artist: window.ARTISTS[0].id }));
    await lp.waitForTimeout(500);
    await lp.evaluate(() => window._popNav && window._popNav());
    await lp.waitForTimeout(800);
    const home = await lp.evaluate(() => ({ kids: document.querySelector("#root")?.childElementCount || 0, text: document.body.innerText.length }));
    check(lerr.length === 0, `live night: Home throws nothing with an untimed act tonight (got ${JSON.stringify(lerr)})`);
    check(home.kids > 0 && home.text > 200, `live night: Home still renders (root children ${home.kids}, ${home.text} chars of text)`);
    await lctx.close();
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(`  ${failed ? "✗" : "✓"}  artist no-day: ${checks - failed}/${checks} checks`);
process.exit(failed ? 1 : 0);
