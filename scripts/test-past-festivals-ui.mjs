#!/usr/bin/env node
// test-past-festivals-ui.mjs — the Past Festivals screens (historical.jsx)
// render the library honestly at phone width (verify gate 1z-c6).
//
// Every expected number is read from data/historical, never typed here, so the
// gate follows the data. It proves: the switcher opens the library without
// changing the active festival or the saved plan; each edition row carries its
// real counts; an edition renders every set of a day under its printed stage,
// sorted across midnight; open-ended closers show no invented end; ACL's six
// days group into two weekends; search spans every day; the provenance sheet
// lists every archived capture, each row readable apart from the others
// (several graphics on one day are numbered); a lineup_only edition with no
// printed days (a fixture served by route interception) shows names and no
// times; the real lineup_only editions show each day's artists under the stage
// their official lineup printed, an All tab with every billing (including one
// printed without a day), and no times; a failed fetch offers a retry; and
// nothing scrolls sideways at 393pt.
//
//   PLURSKY_PAST_SHOTS=<dir> node scripts/test-past-festivals-ui.mjs   # also writes a screenshot of each state
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';

const ROOT = process.cwd();
const H = p => JSON.parse(readFileSync(join(ROOT, "data/historical", p), "utf8"));
const INDEX = H("index.json");
const ED = Object.fromEntries(INDEX.editions.map(e => [e.id, H(`editions/${e.id}.json`)]));
const SHOTS = process.env.PLURSKY_PAST_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });

// A lineup_only edition whose page printed no days: names only, no stages,
// no sets. No real edition has this shape, so the gate brings its own.
const FIXTURE = {
  id: "fixture-fest-2024", festivalId: "fixture", name: "Fixture Fest 2024", year: 2024, timezone: "America/Chicago", rolloverHour: 6,
  completeness: "lineup_only", days: [{ day: 1, date: "2024-06-01", label: "Saturday" }], stages: [], sets: [],
  artists: ["ZEBRA KATZ", "ÁRNI & THE LONG NAME THAT HAS TO WRAP AT THREE NINETY THREE", "ALPHA"].map((n, i) => ({ id: `fixture-fest-2024:a${i}`, name: n, key: `a${i}`, performers: [`a${i}`] })),
  provenance: { extractionMethod: "structured_html", official: "https://example.invalid/lineup", captures: [] },
};
const FIXTURE_META = { id: FIXTURE.id, festivalId: "fixture", festivalName: "Fixture Fest", name: FIXTURE.name, year: 2024, timezone: FIXTURE.timezone,
  completeness: "lineup_only", days: FIXTURE.days, counts: { stages: 0, artists: 3, sets: 0 } };

const PORT = await port();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
let browser;
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, timezoneId: "America/Chicago", serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem("__seeded")) return;
    sessionStorage.setItem("__seeded", "1");
    localStorage.setItem("onboarded", "v1"); localStorage.setItem("user_name", "Test");
    localStorage.setItem("active_festival_id", "edc-lv-2026"); localStorage.setItem("active_festival_explicit", "1");
    localStorage.setItem("edc-lv-2026_saved_v1", JSON.stringify(["n4"]));
    localStorage.setItem("cloud_nudge_seen", "1");
  });
  let failEdition = null;
  await ctx.route("**/data/historical/index.json", async r => {
    const resp = await r.fetch(); const j = await resp.json();
    await r.fulfill({ response: resp, json: { editions: [...j.editions, FIXTURE_META] } });
  });
  await ctx.route(`**/data/historical/editions/${FIXTURE.id}.json`, r => r.fulfill({ json: FIXTURE }));
  // Main's data replaced the lineup-only Dreamstate and Escape 2025 editions
  // with complete schedules, so no real edition still prints days without
  // stages, or a billing without a day. Those two shapes are served as
  // variants of the real Creamfields 2022 file (Untold 2025 now has set times).
  let nocVariant = null;
  await ctx.route("**/data/historical/editions/creamfields-2022.json", async r => {
    if (!nocVariant) return r.fallback();
    const resp = await r.fetch(); await r.fulfill({ response: resp, json: nocVariant(await resp.json()) });
  });
  await ctx.route("**/data/historical/editions/*.json", r => failEdition && r.request().url().includes(failEdition) ? r.abort() : r.fallback());
  await wireVendor(ctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN

  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/?tab=home`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Array.isArray(window.ARTISTS) && window.ARTISTS.length > 0, null, { timeout: 30000 });
  ok(await page.evaluate(() => typeof PastFestivalsScreen === "function" && typeof HistoricalEditionView === "function"), "historical.jsx did not load");
  const before = await page.evaluate(() => ({ fest: FESTIVAL_CONFIG.id, active: localStorage.getItem("active_festival_id"), saved: localStorage.getItem("edc-lv-2026_saved_v1") }));
  const noSideScroll = async where => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll("section, ul, nav")].every(el => el.scrollWidth <= el.clientWidth + 1)), `${where}: something scrolls sideways at 393pt`);
  const shot = async name => { if (SHOTS) { await sleep(400); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };

  // ── the door: switcher → library ──
  await page.getByRole("button", { name: /switch festival/ }).first().click();
  const row = page.getByRole("button", { name: /^Past festivals/ });
  await row.waitFor({ timeout: 10000 });
  await row.click();
  await page.getByRole("heading", { name: "Past festivals", level: 1 }).waitFor({ timeout: 10000 });
  await page.getByText(INDEX.editions[0].festivalName, { exact: true }).first().waitFor({ timeout: 10000 });
  for (const e of INDEX.editions) {
    // No row says "unofficial" (Jake 2026-12-11: "Don't say unofficial").
    const want = (e.completeness === "lineup_only" ? `${e.counts.artists} acts · lineup only` : `${e.days.length} ${e.days.length === 1 ? "day" : "days"} · ${e.counts.sets} sets${e.completeness === "selected_stages" ? " · some stages" : ""}`);
    ok(await page.getByText(want, { exact: true }).count() >= 1, `library row for ${e.id} does not read "${want}"`);
  }
  // Scoped to the fixture's own tile: real editions can also read
  // "3 acts · lineup only" now that no row carries an "unofficial" suffix.
  ok(await (await page.locator('[data-library-edition="fixture-fest-2024"] .hist-tile-line').allInnerTexts()).join("|") === "3 acts · lineup only", "the lineup_only row does not say it is lineup only");
  // Each tile leads with its year's biggest names, in the order its poster does.
  {
    const e = INDEX.editions.find(x => x.top && x.top.length >= 2);
    const bill = page.locator(`[data-library-edition="${e.id}"] [data-tile-bill]`);
    ok(await bill.locator("b").textContent() === e.top[0] && (await bill.textContent()).includes(e.top.slice(1).join(" / ")), `the ${e.id} tile does not lead with ${e.top.join(", ")}`);
    ok((await page.locator(`[data-library-edition="${e.id}"]`).getAttribute("aria-label")).includes(`with ${e.top.join(", ")}`), `the ${e.id} tile's name leaves out its acts`);
  }
  await noSideScroll("library");
  // Years start folded, all but the newest.
  const openYear = async y => { const t = page.locator(`[data-year-toggle="${y}"]`); if (await t.getAttribute("aria-expanded") === "false") await t.click(); };
  await shot("1-library");

  // ── the archive's cover counts what the library holds; an empty career
  // invites a scan in the app (this is the web, with no photo bridge) ──
  {
    const listed = [...INDEX.editions.filter(e => e.status !== "canceled"), FIXTURE_META];
    const want = [listed.length, new Set(listed.map(e => e.festivalId)).size, listed.filter(e => e.completeness !== "lineup_only").length].map(n => n.toLocaleString("en-US"));
    const got = await page.locator("[data-library-stats] dd").allTextContents();
    ok(JSON.stringify(got) === JSON.stringify(want), `the archive cover counts ${got.join(", ")}, the library holds ${want.join(", ")}`);
    ok(await page.locator('[data-career="empty"] [data-career-app]').count() === 1, "with no photos or seen sets, the career does not invite a scan in the app");
    // The empty passport shows a sample of what it becomes, marked as one and
    // hidden from screen readers, and never as the user's own years.
    ok(await page.locator('[data-career="empty"] .hist-pass-sample[aria-hidden="true"] .hist-stamp').count() === 3, "the empty passport shows no sample stamps");
    // A one-word festival name stays on one line, on a stamp of either size.
    const broken = await page.evaluate(() => {
      const names = [...document.querySelectorAll(".hist-pass-sample .hist-stamp-f")];
      const real = document.createElement("div");
      real.className = "hist-stamps";
      real.innerHTML = '<div class="hist-stamp-cell"><span class="hist-stamp"><span class="hist-stamp-f">Tomorrowland</span></span></div>';
      document.querySelector('[data-career="empty"]').append(real);
      const lines = n => { const r = document.createRange(); r.selectNodeContents(n); return new Set([...r.getClientRects()].map(b => Math.round(b.top))).size; };
      const bad = [...names, real.querySelector(".hist-stamp-f")].filter(n => !/\s/.test(n.textContent.trim()) && lines(n) > 1).map(n => n.textContent);
      real.remove();
      return bad;
    });
    ok(broken.length === 0, `a passport stamp breaks a festival name inside a word: ${broken.join(", ")}`);
    ok(await page.locator('[data-career="empty"]').getByText("A sample. Yours fills in from your own photos.", { exact: true }).count() === 1, "the sample passport is not captioned as a sample");
    ok(await page.locator('[data-career="empty"] button.hist-stamp, [data-career="empty"] [data-career-year]').count() === 0, "a sample stamp reads as one of the user's years");
    ok(await page.locator("a[data-birthday]").getAttribute("href") === "/birthday/", "the way into Who played on your birthday? is missing");
    ok(await page.locator("a[data-saw-first]").getAttribute("href") === "/first/", "with no career, the way into Who did you see first? is not the plain page");
    ok(await page.locator(".hist-tile.is-mine").count() === 0, "a tile says you were there with no career");
    // search narrows the grid to matching festivals, and clears back to all
    const search = page.getByRole("searchbox", { name: "Search past festivals" });
    await search.fill("austin city");
    const acls = INDEX.editions.filter(e => e.festivalId === "acl" && e.status !== "canceled").length;
    ok(await page.locator("[data-library-edition]").count() === acls, `searching "austin city" shows ${await page.locator("[data-library-edition]").count()} tiles, ACL has ${acls} years`);
    await search.fill("");
    ok(await page.locator("[data-library-edition]").count() === listed.length, "clearing the search does not bring every year back");
  }

  // ── ACL: two weekends of day tabs, day 1 in full ──
  const acl = ED["acl-2025"];
  // ACL has several past editions now; each row names its year.
  await openYear(2025);
  await page.getByRole("button", { name: /^Austin City Limits .*\b2025\b/ }).click();
  await page.getByText("Official 2025 schedule", { exact: true }).waitFor({ timeout: 10000 });
  await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
  const groups = [...new Set(acl.days.map(d => d.label.split(" · ")[0]))];
  for (const g of groups) ok(await page.getByRole("group", { name: g }).getByRole("button").count() === acl.days.filter(d => d.label.startsWith(g + " · ")).length, `ACL day tabs are not grouped under ${g}`);
  const d1 = acl.sets.filter(s => s.day === 1);
  const d1Stages = acl.stages.filter(st => d1.some(s => s.stageId === st.id));
  ok(await page.locator("[data-stage]").count() === d1Stages.length, `ACL day 1 shows ${await page.locator("[data-stage]").count()} stage sections, data has ${d1Stages.length}`);
  ok(await page.locator("[data-stage] li").count() === d1.length, `ACL day 1 renders ${await page.locator("[data-stage] li").count()} sets, data has ${d1.length}`);
  ok(JSON.stringify(await page.locator("[data-stage] h2").allTextContents()) === JSON.stringify(d1Stages.map(s => s.name)), "stage sections are not in printed order with printed names");
  ok(await page.getByRole("navigation", { name: "Stages" }).getByRole("button").count() === d1Stages.length, "the stage index does not list every stage of the day");
  // No live controls: the only buttons in the scroll body are the stage index.
  ok(await page.locator("[data-stage] button, [data-stage] input").count() === 0, "an archived set row carries a control (save, remind, rate…)");
  ok(await page.getByText(/save|remind|add to plan|live now|up next/i).count() === 0, "an archived edition shows live-schedule copy");
  await noSideScroll("ACL day 1");
  await shot("2-acl-w1-friday");

  // Day 6: every open-ended closer says so and invents no end.
  const d6 = acl.sets.filter(s => s.day === 6);
  await page.getByRole("group", { name: groups[groups.length - 1] }).getByRole("button").last().click();
  await page.waitForFunction(n => document.querySelectorAll("[data-stage] li").length === n, d6.length, { timeout: 5000 }).catch(() => {});
  ok(await page.locator("[data-stage] li").count() === d6.length, `ACL day 6 renders ${await page.locator("[data-stage] li").count()} sets, data has ${d6.length}`);
  ok(await page.getByText("no end time printed", { exact: true }).count() === d6.filter(s => s.openEnd).length, "open-ended closers are not all marked, or a timed set is");

  // ── ACL 2017: Weekend 2 is lineup-only (Instinct's ruling 2026-11-04) ──
  // Its sets say "Time not confirmed" under the dated note; Weekend 1 keeps
  // its times and shows no such note.
  const a17 = ED["acl-2017"];
  if (a17) {
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(2017);
  await page.getByRole("button", { name: /^Austin City Limits .*\b2017\b/ }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    const note = a17.notes.find(n => n.days?.includes(4)).text;
    ok(await page.getByText(note).count() === 0 && await page.getByText("Time not confirmed").count() === 0, "ACL 2017 W1 shows the W2 note or an unconfirmed time");
    const w2 = a17.sets.filter(s => s.day === 4);
    await page.getByRole("group", { name: "Weekend 2" }).getByRole("button").first().click();
    await page.waitForFunction(n => document.querySelectorAll("[data-stage] li").length === n, w2.length, { timeout: 5000 }).catch(() => {});
    ok(await page.getByText(note).count() === 1, "ACL 2017 W2 Friday does not show the dated note on its untimed day");
    ok(await page.getByText("Time not confirmed", { exact: true }).count() === w2.length, `ACL 2017 W2 Friday: ${await page.getByText("Time not confirmed", { exact: true }).count()} rows say "Time not confirmed", data has ${w2.length} untimed sets`);
    ok(await page.locator("[data-stage] li").getByText(/\d:\d\d [AP]M/).count() === 0, "ACL 2017 W2 Friday shows a clock time on an untimed day");
    await noSideScroll("ACL 2017 W2 Friday");
    await shot("2b-acl-2017-w2-untimed");
  }

  // ── EDC: overnight sets sort after the evening, not before noon ──
  await page.getByRole("button", { name: "Back", exact: true }).click();
  // EDC LV has several past editions; this block reads 2025's data, so open 2025's row.
  await openYear(2025);
  await page.getByRole("button", { name: /^EDC Las Vegas\b.*\b2025\b/ }).click();
  await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
  const edc = ED["edc-las-vegas-2025"];
  const firstStage = edc.stages.find(st => edc.sets.some(s => s.day === 1 && s.stageId === st.id));
  const times = await page.locator(`[data-stage="${firstStage.id}"] li > div:first-child`).allTextContents();
  const pm = times.findIndex(t => / PM/.test(t)), am = times.findIndex(t => /^(12|[1-5]):\d\d AM/.test(t));
  ok(pm >= 0 && am > pm, `EDC ${firstStage.name}: after-midnight sets are not listed after the evening (${times.slice(0, 3).join(" | ")} …)`);
  await noSideScroll("EDC day 1");
  await shot("3-edc-friday");

  // ── the year cover: a poster per year, the bill, the years ribbon, Also here ──
  {
    // The bill leads with headline slots, main stage first, then archive
    // bookings (night-closers.mjs); the index's top acts are that order, and
    // test-fan-career checks the rule itself on every year.
    const want = INDEX.editions.find(e => e.id === "edc-las-vegas-2025").top || [];
    ok(await page.locator('[data-edition-cover="edc-las-vegas-2025"]').count() === 1, "EDC 2025 opens with no year cover");
    ok(await page.getByRole("heading", { level: 1, name: "EDC Las Vegas 2025" }).count() === 1, "the cover's heading does not name the festival and the year");
    await page.locator("[data-edition-bill]").waitFor({ timeout: 10000 });
    const xl = await page.locator(".hist-bill-xl > span").allTextContents();
    ok(want.length === 3 && JSON.stringify(xl) === JSON.stringify(want), `the bill's top line is ${xl.join(", ")}, its tile names ${want.join(", ")}`);
    // EDC's stages all close at sunrise with no changeovers, so no headline
    // slot leads and the note says the bill is sized by the archive alone.
    ok(/^Sized by how many of the [\d,]+ festival years in Plursky list each act\.$/.test(await page.locator(".hist-bill-note").textContent()), "EDC 2025's bill claims headline slots lead it");
    const yrs = INDEX.editions.filter(e => e.festivalId === "edc-lv");
    ok(await page.locator("[data-edition-years] .hist-y").count() === yrs.length, `the years ribbon shows ${await page.locator("[data-edition-years] .hist-y").count()} years, the library has ${yrs.length}`);
    ok((await page.locator('[data-edition-years] [aria-current="page"]').textContent()).includes("2025"), "the years ribbon does not mark 2025 as this page");
    const also = await page.locator("[data-stage] [data-also-here]").allTextContents();
    ok(also.length > 0 && also.every(t => /^Also here (\d{4}( · \d{4})*|\d+ other years · \d{4}–\d{4})$/.test(t)), `Also here lines are missing or malformed: ${also.slice(0, 3).join(" | ")}`);
    ok(await page.locator("[data-stage] [data-also-here]").filter({ hasText: "2025" }).count() === 0, "an Also here line lists the year on screen");
    await noSideScroll("EDC cover");
    // the list scrolls under the pinned days and search
    await page.evaluate(() => { const sc = document.querySelector("[data-past-edition] [data-scroll-body]"), tb = document.querySelector(".hist-tools"); sc.scrollTop = tb.offsetTop + 160; });
    await sleep(200);
    ok(await page.evaluate(() => { const tb = document.querySelector(".hist-tools"), sc = document.querySelector("[data-past-edition] [data-scroll-body]"); return Math.abs(tb.getBoundingClientRect().top - sc.getBoundingClientRect().top) < 2; }), "days and search do not stay pinned over the list");
    await shot("3a-edc-2025-list");
    // the ribbon switches year in place: a set-times year, then a lineup-only one
    const other = yrs.filter(e => e.id !== "edc-las-vegas-2025" && e.completeness !== "lineup_only").sort((a, b) => a.year - b.year)[0];
    const lineup = yrs.find(e => e.completeness === "lineup_only");
    await page.evaluate(() => document.querySelector("[data-past-edition] [data-scroll-body]").scrollTo({ top: 0 }));
    await page.getByRole("button", { name: `${other.year}, set times` }).click();
    await page.locator(`[data-edition-cover="${other.id}"]`).waitFor({ timeout: 10000 });
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    await noSideScroll(`${other.id} cover`);
    await shot(`3b-${other.id}-cover`);
    // Before they blew up: three acts, then the rest, and a mark on each set.
    {
      const id = "edc-las-vegas-2011", want = H("climbs.json")[id];
      if (other.id !== id) await page.getByRole("button", { name: "2011, set times" }).click();
      await page.locator(`[data-edition-cover="${id}"]`).waitFor({ timeout: 10000 });
      const rows = page.locator("[data-blew-up] li"); await rows.first().waitFor({ timeout: 10000 });
      ok(await rows.count() === 3, `${id} opens on ${await rows.count()} acts before they blew up, not 3`);
      await page.locator("[data-blew-up]").getByRole("button", { name: `Show all ${want.length}` }).click();
      ok(await rows.count() === want.length, `${id} lists ${await rows.count()} of ${want.length} acts before they blew up`);
      const text = (await rows.first().textContent()) || "";
      ok(text.includes("Alesso") && text.includes("8:00 PM") && text.includes(want[0][5]), `the first act before it blew up reads "${text}"`);
      const day1 = ED[id].sets.filter(x => x.day === ED[id].days[0].day), marked = await page.locator("[data-blew-tag]").count();
      const due = want.filter(w => day1.some(x => x.start === w[2] && ED[id].artists.find(y => y.id === x.artistId)?.performers?.join() === w[0])).length;
      ok(marked === due, `${id}, first day: ${marked} sets are marked, the data has ${due}`);
      await noSideScroll(`${id} climbs`);
      await page.locator("[data-blew-up]").scrollIntoViewIfNeeded();
      await shot("3b2-before-they-blew-up");
    }
    if (lineup) {
      await page.getByRole("button", { name: `${lineup.year}, lineup` }).click();
      await page.locator(`[data-edition-cover="${lineup.id}"]`).waitFor({ timeout: 10000 });
      await page.locator("[data-edition-bill]").waitFor({ timeout: 10000 });
      ok(await page.locator('[data-edition-stamp]').getAttribute("aria-label") === "Lineup", `${lineup.id}'s stamp does not say Lineup`);
      // No set times, so no night's closer: past headliners may lead, said so.
      ok(/^(?:Sized|Acts that headlined festivals in Plursky within two years of this one lead\. The rest are sized) by how many of the [\d,]+ festival years in Plursky list each act\.$/.test(await page.locator(".hist-bill-note").textContent()), `${lineup.id}, a lineup-only year, claims headline slots lead its bill`);
      ok(await page.getByText(/\d:\d\d [AP]M/).count() === 0, `${lineup.id}, a lineup-only year, shows a time`);
      await noSideScroll(`${lineup.id} cover`);
      await shot(`3c-${lineup.id}-lineup-cover`);
    }
    // a computer-width look at one cover, then back to the phone
    await page.setViewportSize({ width: 1440, height: 900 });
    await sleep(300);
    await shot(`3d-${(lineup || other).id}-wide`);
    await page.setViewportSize({ width: 393, height: 852 });
    await page.getByRole("button", { name: "2025, set times" }).click();
    await page.locator('[data-edition-cover="edc-las-vegas-2025"]').waitFor({ timeout: 10000 });
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
  }

  // ── search spans every day ──
  const needle = edc.artists.find(a => edc.sets.filter(s => s.artistId === a.id).length > 1) || edc.artists[0];
  const hits = edc.sets.filter(s => edc.artists.find(a => a.id === s.artistId).name.toLowerCase().includes(needle.name.toLowerCase()));
  await page.getByRole("searchbox", { name: "Search artists" }).fill(needle.name.toLowerCase());
  await page.waitForFunction(() => !document.querySelector("[data-stage]"), null, { timeout: 5000 });
  ok(await page.locator("section li").count() === hits.length, `search "${needle.name}" shows ${await page.locator("section li").count()} sets, data has ${hits.length}`);
  ok(await page.getByRole("group", { name: "Days" }).count() === 0, "day tabs stay up while search spans every day");
  await shot("4-edc-search");
  await page.getByRole("searchbox", { name: "Search artists" }).fill("");

  // ── provenance ──
  await page.getByRole("button", { name: "About this schedule" }).click();
  const sheet = page.getByRole("dialog", { name: "About this schedule" });
  await sheet.waitFor({ timeout: 5000 });
  ok(await sheet.getByRole("link").count() === edc.provenance.captures.length, `provenance lists ${await sheet.getByRole("link").count()} captures, ledger has ${edc.provenance.captures.length}`);
  ok(await sheet.getByText(edc.provenance.official.replace(/^https?:\/\//, "")).count() === 1, "provenance does not name the official source");
  await shot("5-edc-provenance");
  await page.keyboard.press("Escape");

  // ── several graphics on one day: each source row reads differently ──
  const multi = Object.values(ED).find(e => (e.provenance.captures || []).some((c, i, all) =>
    c.kind === "graphic" && all.filter(x => x.kind === "graphic" && x.day === c.day).length > 1));
  if (multi) {
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(multi.year);
    await page.locator("section", { has: page.getByRole("heading", { name: String(multi.year), exact: true }) })
      .getByRole("button", { name: new RegExp("^" + INDEX.editions.find(e => e.id === multi.id).festivalName) }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "About this schedule" }).click();
    const about = page.getByRole("dialog", { name: "About this schedule" });
    await about.waitFor({ timeout: 5000 });
    const rows = await about.getByRole("link").evaluateAll(as => as.map(a => a.parentElement.parentElement.textContent));
    ok(rows.length === multi.provenance.captures.length && new Set(rows).size === rows.length,
      `${multi.id}: the About sheet has ${rows.length} source rows, ${new Set(rows).size} distinct (ledger has ${multi.provenance.captures.length})`);
    await shot("5b-multi-graphic-provenance");
    await page.keyboard.press("Escape");
  }

  // ── undated Instagram posts: the sheet renders, no date shown ──
  for (const id of ["dreamstate-socal-2023", "dreamstate-socal-2025"]) {
    const ed = ED[id], undated = ed.provenance.captures.filter(c => c.kind === "graphic" && c.published == null);
    ok(undated.length > 0, `${id}: expected undated Instagram sources`);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(ed.year);
    await page.locator("section", { has: page.getByRole("heading", { name: String(ed.year), exact: true }) })
      .getByRole("button", { name: new RegExp("^" + INDEX.editions.find(e => e.id === id).festivalName) }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    await page.getByRole("button", { name: "About this schedule" }).click();
    const about = page.getByRole("dialog", { name: "About this schedule" });
    await about.waitFor({ timeout: 5000 });
    const rows = await about.getByRole("link").allTextContents();
    ok(rows.length === ed.provenance.captures.length, `${id}: ${rows.length} source rows, ledger has ${ed.provenance.captures.length}`);
    ok(!rows.some(t => /\b20\d\d\b|no printed date/.test(t)), `${id}: a source row shows the day it was read: ${rows.join(" | ")}`);
    await shot(`5c-${id}-undated-provenance`);
    await page.keyboard.press("Escape");
  }

  // ── a 2026 edition kept from the app's live schedule: says where it was
  // read, and plainly when that was not the festival's own pages ──
  for (const id of ["governors-ball-2026", "lost-lands-2026"]) {
    const ed = ED[id];
    ok(ed?.provenance?.extractionMethod === "live_dataset", `${id}: expected a live_dataset edition`);
    if (!ed) continue;
    const s = ed.provenance.sources.scheduleSource, site = new URL(s.url).hostname.replace(/^www\./, "");
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(ed.year);
    await page.locator("section", { has: page.getByRole("heading", { name: String(ed.year), exact: true }) })
      .getByRole("button", { name: new RegExp("^" + INDEX.editions.find(e => e.id === id).festivalName) }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    const head = `${ed.year} schedule`;
    ok(await page.getByText(head, { exact: true }).count() === 1, `${id}: the header does not read "${head}"`);
    ok(await page.getByText(/^Official \d{4} schedule/).count() === 0, `${id}: a live-schedule edition is called official`);
    await page.getByRole("button", { name: "About this schedule" }).click();
    const about = page.getByRole("dialog", { name: "About this schedule" });
    await about.waitFor({ timeout: 5000 });
    const text = (await about.locator("[data-live-dataset-source]").textContent()) || "";
    ok(/Plursky showed while the festival was on/.test(text) && (s.official ? /the festival's own schedule\./.test(text) : text.includes(`read from ${site}.`)),
      `${id}: the About sheet says "${text.slice(0, 200)}"`);
    ok(!/Wayback/.test((await about.textContent()) || ""), `${id}: the About sheet claims a Wayback archive`);
    ok(await about.getByRole("link").count() === (s.official ? 1 : 0), `${id}: the About sheet links ${await about.getByRole("link").count()} sources (want ${s.official ? 1 : 0}: only the festival's own page is linked)`);
    await shot(`5d-${id}-live-provenance`);
    await page.keyboard.press("Escape");
  }

  // ── a year read from a fan timetable or an article: the sheet names the
  // source and never the day it was read ──
  for (const id of ["arc-2022", "arc-2021"]) {
    const src = ED[id]?.provenance?.source;
    ok(!!src?.fetchedAt, `${id}: expected an edition with a read date to hide`);
    if (!src) continue;
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(ED[id].year);
    await page.locator("section", { has: page.getByRole("heading", { name: String(ED[id].year), exact: true }) })
      .getByRole("button", { name: new RegExp("^" + INDEX.editions.find(e => e.id === id).festivalName) }).click();
    await page.locator("[data-edition-cover]").waitFor({ timeout: 10000 });
    ok(!/clashfinder|tryhumble|fan-made|unofficial|every source/i.test(await page.locator(".hist-page").innerText()), `${id}: the page names its source outside the About sheet`);
    await page.getByRole("button", { name: /^About this (schedule|lineup)$/ }).click();
    const about = page.getByRole("dialog", { name: /^About this (schedule|lineup)$/ });
    await about.waitFor({ timeout: 5000 });
    const text = (await about.textContent()) || "";
    ok(await about.getByRole("link").count() > 0, `${id}: the About sheet links no source`);
    ok(!/\bread (in )?([A-Z][a-z]+ \d|\d)/.test(text), `${id}: the About sheet says when we read the source: ${text.slice(0, 300)}`);
    await page.keyboard.press("Escape");
    ok(await page.getByText(/\(noted /).count() === 0, `${id}: a note says when we wrote it`);
  }

  // ── lineup_only fixture: names, no times, no day tabs ──
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await openYear(2024);
  await page.getByRole("button", { name: /^Fixture Fest/ }).click();
  await page.getByText("Official 2024 lineup", { exact: true }).waitFor({ timeout: 10000 });
  await page.getByRole("list", { name: "Lineup" }).waitFor({ timeout: 10000 });
  ok(await page.getByRole("list", { name: "Lineup" }).getByRole("listitem").count() === FIXTURE.artists.length, "lineup_only does not list every artist");
  ok(await page.getByText(/\d:\d\d [AP]M/).count() === 0, "lineup_only shows a time");
  ok(await page.locator("[aria-pressed]").count() === 0, "lineup_only shows day tabs");
  await noSideScroll("lineup_only");
  ok(await page.locator('[data-edition-cover="fixture-fest-2024"]').count() === 1, "a lineup_only edition opens with no year cover");
  ok(await page.locator("[data-edition-bill], [data-also-here], [data-edition-years]").count() === 0, "a festival with no history file (and one year) shows a bill, Also here lines or a years ribbon");
  await shot("6-lineup-only");

  // ── real lineup_only editions: the day and stage the official lineup printed, no times ──
  const openEdition = async (name, id) => {
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await page.evaluate(() => { for (const k of Object.keys(_histCache)) if (k.includes("creamfields-2022")) delete _histCache[k]; });
    await openYear(ED[id].year);
    await page.locator("section", { has: page.getByRole("heading", { name: String(ED[id].year), exact: true }) })
      .getByRole("button", { name: new RegExp(`^${name}`) }).click();
    await page.getByText(`Official ${ED[id].year} lineup`, { exact: true }).waitFor({ timeout: 10000 });
    await page.getByText(/^Set times not verified for this edition: no official set times survive/).waitFor({ timeout: 10000 });
  };
  const onDay = (e, d) => e.artists.filter(a => a.appearances.some(x => x.day === d));
  {
    const noc = ED["creamfields-2022"];
    await openEdition("Creamfields", noc.id);
    ok(await page.getByRole("button", { pressed: true }).count() === 1 && await page.locator("[aria-pressed]").count() === noc.days.length + 1,
      `Creamfields shows ${await page.locator("[aria-pressed]").count()} tabs, want ${noc.days.length} days + All`);
    const d1Stages = noc.stages.filter(st => noc.artists.some(a => a.appearances.some(x => x.day === 1 && x.stageId === st.id)));
    ok(JSON.stringify(await page.locator("[data-stage] h2").allTextContents()) === JSON.stringify(d1Stages.map(s => s.name)), "Creamfields day 1 stage sections are not the printed stages in printed order");
    const d1Rows = noc.artists.reduce((n, a) => n + a.appearances.filter(x => x.day === 1).length, 0);
    ok(await page.locator("[data-stage] li").count() === d1Rows, `Creamfields day 1 renders ${await page.locator("[data-stage] li").count()} rows, data has ${d1Rows}`);
    ok(await page.getByText(/\d:\d\d ?[AP]M/).count() === 0, "a lineup-only edition shows a time");
    ok(await page.getByText("Days and stages are as the official lineup printed them.", { exact: false }).count() === 1, "the lineup note does not say where days and stages come from");
    await noSideScroll("Creamfields day 1");
    await shot("7-lineup-creamfields-day1");
    await page.getByRole("button", { name: "The whole lineup" }).click();
    ok(await page.getByRole("list", { name: "Lineup" }).getByRole("listitem").count() === noc.artists.length, "the All tab does not list every artist");
    const sample = noc.artists.find(a => a.appearances.length === 1 && a.appearances[0].stageId);
    const sub = `${noc.days.find(d => d.day === sample.appearances[0].day).label} · ${noc.stages.find(s => s.id === sample.appearances[0].stageId).name}`;
    ok(await page.getByRole("listitem").filter({ hasText: sample.name }).getByText(sub, { exact: true }).count() >= 1, `All does not show ${sample.name} as "${sub}"`);
    await page.getByRole("searchbox", { name: "Search artists" }).fill(sample.name.toLowerCase());
    ok(await page.getByRole("list", { name: "Lineup" }).getByRole("listitem").count() === noc.artists.filter(a => a.name.toLowerCase().includes(sample.name.toLowerCase())).length, "lineup search does not filter by name");
    ok(await page.locator("[aria-pressed]").count() === 0, "day tabs stay up while a lineup search spans every day");
    await page.getByRole("searchbox", { name: "Search artists" }).fill("");
  }
  {
    // Days but no stages printed (was Dreamstate 2025's lineup page).
    nocVariant = e => ({ ...e, stages: [], artists: e.artists.map(a => ({ ...a, appearances: a.appearances.filter(x => x.day).map(({ day }) => ({ day })) })) });
    const ds = nocVariant(ED["creamfields-2022"]);
    await openEdition("Creamfields", ds.id);
    ok(await page.locator("[data-stage] h2").count() === 0, "a lineup with no printed stages shows stage headers");
    ok(await page.locator("[data-stage] li").count() === onDay(ds, 1).length, `no-stage day 1 renders ${await page.locator("[data-stage] li").count()} artists, data has ${onDay(ds, 1).length}`);
    ok(await page.getByText("Days are as the official lineup printed them.", { exact: false }).count() === 1, "the no-stage note claims stages");
    await noSideScroll("no-stage day 1");
  }
  {
    // A billing printed under a stage but no day (was Escape 2025's lineup page).
    let moved = null;
    nocVariant = e => ({ ...e, artists: e.artists.map(a => {
      if (moved && moved !== a.name) return a;
      const x = a.appearances.find(y => y.stageId);
      if (!x) return a;
      moved = a.name; return { ...a, appearances: [{ stageId: x.stageId }] };
    }) });
    const esc = nocVariant(ED["creamfields-2022"]);
    await openEdition("Creamfields", esc.id);
    const dayless = esc.artists.filter(a => !a.appearances.some(x => x.day));
    ok(dayless.length > 0, "control: the variant has no billing printed without a day");
    await page.getByRole("button", { name: "The whole lineup" }).click();
    for (const a of dayless) {
      const st = esc.stages.find(s => s.id === a.appearances[0]?.stageId)?.name;
      ok(await page.getByRole("listitem").filter({ hasText: a.name }).getByText(st, { exact: true }).count() >= 1, `${a.name} (printed only under ${st}) is missing from All, or shows an invented day`);
    }
    await noSideScroll("dayless All");
    nocVariant = null;
  }
  {
    // Main's complete schedules stay complete: Dreamstate 2025 opens with times.
    const ds = ED["dreamstate-socal-2025"];
    ok(ds.completeness === "complete_schedule" && ds.sets.length === 84, `Dreamstate 2025 is ${ds.completeness} with ${ds.sets.length} sets (want complete_schedule, 84)`);
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(2025);
    await page.locator("section", { has: page.getByRole("heading", { name: "2025", exact: true }) })
      .getByRole("button", { name: /^Dreamstate SoCal/ }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    ok(await page.getByText(/\d:\d\d ?[AP]M/).count() > 0, "Dreamstate 2025 day 1 shows no set times");
  }
  {
    // selected_stages: the header says so and the note names what is missing,
    // on every day; a complete schedule (Dreamstate 2025, open now) says neither.
    ok(await page.getByText(/Not every stage is here yet/).count() === 0, "Dreamstate 2025, a complete schedule, carries the selected-stages note");
    ok(await page.getByText(/selected stages/).count() === 0, "Dreamstate 2025, a complete schedule, is labelled selected stages");
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await openYear(2014);
    await page.locator("section", { has: page.getByRole("heading", { name: "2014", exact: true }) })
      .getByRole("button", { name: /^Coachella/ }).click();
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    ok(await page.getByText("Official 2014 schedule · some stages", { exact: true }).count() === 1, "Coachella 2014's header does not say some stages");
    const note = page.getByText(/Not every stage is here yet\. The official schedule also listed Heineken House \(both weekends\) and Do Lab \(Weekend 1\)/);
    ok(await note.count() === 1, "Coachella 2014 does not name Heineken House and the Weekend 1 Do Lab as missing");
    await shot("selected-stages-coachella-2014");
  }

  // ── a failed edition fetch offers a retry that recovers ──
  await page.getByRole("button", { name: "Back", exact: true }).click();
  failEdition = "hard-summer-2025";
  await page.evaluate(() => { for (const k of Object.keys(_histCache)) if (k.includes("hard-summer")) delete _histCache[k]; });
  await openYear(2025);
  await page.getByRole("button", { name: /^HARD Summer .*\b2025\b/ }).click();
  await page.getByRole("button", { name: "Try again" }).waitFor({ timeout: 10000 });
  failEdition = null;
  await page.getByRole("button", { name: "Try again" }).click();
  await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
  ok(await page.locator("[data-stage] li").count() === ED["hard-summer-2025"].sets.filter(s => s.day === 1).length, "retry did not load HARD Summer day 1");

  // ── back out: nothing about the live app moved ──
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  const after = await page.evaluate(() => ({ fest: FESTIVAL_CONFIG.id, active: localStorage.getItem("active_festival_id"), saved: localStorage.getItem("edc-lv-2026_saved_v1") }));
  ok(JSON.stringify(after) === JSON.stringify(before), `browsing the library changed the live app: ${JSON.stringify(before)} → ${JSON.stringify(after)}`);
  ok(await page.getByRole("heading", { name: "Past festivals", level: 1 }).count() === 0, "Back from the library did not return to the app");

  // ── your festival career: two photos from a past-edition scan, an unsure
  // one, and a set marked seen at the live festival ──
  {
    const lv = INDEX.editions.filter(e => e.festivalId === "edc-lv" && e.status !== "canceled" && e.completeness !== "lineup_only" && e.year < 2026).sort((a, b) => a.year - b.year)[0];
    const arts = ED[lv.id].artists.slice(0, 2);
    const live = await page.evaluate(() => { const a = _DATA_SETS["edc-lv-2026"].artists.find(x => x.id && x.name); return { id: a.id, name: a.name }; });
    const lv26 = INDEX.editions.find(e => e.festivalId === "edc-lv" && e.year === 2026);
    await page.evaluate(({ ed, a, live, at }) => {
      const m = (id, artistId, extra) => ({ id, kind: "photo", festivalId: ed, artistId, festivalStampSource: "past-edition", tagSource: "time", takenAt: at, ...extra });
      localStorage.setItem("plursky_moments_v1", JSON.stringify({ "1": [m("career-1", a[0]), m("career-2", a[0]), m("career-3", a[1], { tagAmbiguous: true })] }));
      const att = JSON.parse(localStorage.getItem("plursky_attended_v2") || "{}");
      att["edc-lv-2026"] = { "1": [live.id] };
      localStorage.setItem("plursky_attended_v2", JSON.stringify(att));
    }, { ed: lv.id, a: arts.map(x => x.id), live, at: `${lv.days[0].date}T22:00:00` });
    await page.goto(`http://127.0.0.1:${PORT}/?tab=past`, { waitUntil: "domcontentloaded" });
    const career = page.locator("[data-career]");
    await career.waitFor({ timeout: 30000 });
    await page.locator("[data-career-year]").first().waitFor({ timeout: 15000 }).catch(() => {});
    const yrs = await page.locator("[data-career-year]").evaluateAll(els => els.map(e => e.getAttribute("data-career-year")));
    ok(JSON.stringify(yrs) === JSON.stringify(["edc-lv-2026", `edc-lv-${lv.year}`]), `the passport stamps ${yrs.join(", ")}, want EDC Las Vegas 2026 and ${lv.year}`);
    await page.locator("[data-career-acts] li").first().waitFor({ timeout: 15000 }).catch(() => {});
    const acts = await page.locator("[data-career-acts] li b").allTextContents();
    ok(acts.includes(arts[0].name) && acts.includes(live.name), `caught most lists ${acts.join(", ")}, want ${arts[0].name} and ${live.name}`);
    ok(!acts.includes(arts[1].name) || arts[1].name === live.name, `the unsure photo of ${arts[1].name} names an act`);
    ok(await page.locator(`[data-library-edition="${lv.id}"].is-mine`).count() === 1, `the ${lv.year} tile does not say you were there`);
    if (lv26) ok(await page.locator(`[data-library-edition="${lv26.id}"].is-mine`).count() === 1, "the 2026 tile does not say you were there (a set marked seen)");
    ok(await page.locator("[data-career-stats] dd").first().textContent() === "1", "the career does not count one festival");
    await noSideScroll("career");
    // The years you were there go along to /first/, already picked.
    const first = await page.locator("a[data-saw-first]").getAttribute("href");
    ok((first.split("#add=")[1] || "").split(",").includes(lv.id), `the way into Who did you see first? carries ${first}, without ${lv.id}`);
    const tab = await ctx.newPage();
    await tab.goto(`http://127.0.0.1:${PORT}${first}`, { waitUntil: "domcontentloaded" });
    await tab.locator("#results:not([hidden])").waitFor({ timeout: 15000 }).catch(() => {});
    ok((await tab.locator("#res-n").textContent()).includes(`EDC Las Vegas ${lv.year}`), "Who did you see first? does not open with your year picked");
    await tab.close();
    await shot("2-career");
    await page.getByRole("button", { name: `You were at EDC Las Vegas ${lv.year}` }).click();
    await page.getByRole("heading", { level: 1, name: `EDC Las Vegas ${lv.year}` }).waitFor({ timeout: 15000 }).catch(() => {});
    ok(await page.getByRole("heading", { level: 1, name: `EDC Las Vegas ${lv.year}` }).count() === 1, `the ${lv.year} stamp does not open that year`);
  }
  ok(!errors.length, `page errors: ${errors.join(" | ")}`);
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
if (fails.length) { fails.forEach(f => console.error(`  ✗ ${f}`)); console.error(`  ${fails.length} of ${checks} Past Festivals UI checks failed`); process.exit(1); }
console.log(`  ✓ Past Festivals UI: ${INDEX.editions.length} editions + a lineup_only fixture render from their files at 393pt, ${checks} checks`);
