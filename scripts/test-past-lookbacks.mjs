#!/usr/bin/env node
// test-past-lookbacks.mjs — a festival's past editions, on the festival
// itself (verify gate, after the Past Festivals UI gate).
//
// A gated registry entry (next year's festival, nothing to open yet) whose
// earlier edition is in the library opens that edition as a clearly labelled
// look-back instead of sitting disabled; an entry with no edition stays
// disabled with no placeholder. It proves, reading every expectation from
// data/historical and the registry:
//   - the /f/ page of a qualified stub leads with "Look back: <year>", a Past
//     edition chip, the edition's own dates, its source date (sourceDate) and a link that
//     opens that edition; no other stub page has one; no page lists an
//     edition of its own year or later;
//   - in the app, the stub row reads "Look back: <year>" and opens the edition
//     directly, without switching festival or touching the plan, and Back
//     returns where the user was, not to the library;
//   - an edition of the stub's own year or later is never offered (injected);
//   - a lineup-only look-back says its set times are not verified (injected,
//     since no real one exists yet);
//   - ?tab=past&edition=<id> opens that edition; an unknown id says so;
//   - Home lists the active festival's past editions, and nothing when it has
//     none; a library that fails to load leaves every stub disabled and Home
//     unchanged, with no error on the page;
//   - nothing scrolls sideways at 393pt.
//
//   PLURSKY_PAST_SHOTS=<dir> node scripts/test-past-lookbacks.mjs   # also writes screenshots
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";
import { pastEditionsFor, sourceDate } from "./lib/festival-page-data.mjs";
import { loadRegistry } from "./lib/load-registry.mjs";

const ROOT = process.cwd();
const H = p => JSON.parse(readFileSync(join(ROOT, "data/historical", p), "utf8"));
// What a look-back may claim about its source, stated here and not read from
// the generator: a Wayback capture is "archived"; an official_sources edition
// can date from a re-hosted graphic's publish date, so it says "latest source".
// A record read elsewhere (a timetable site, an article) claims nothing here:
// its source is on the year's own page and in the app's (i) sheet (Jake, 2026-12-27).
const wording = ed => ed.provenance?.unofficial ? { page: ed.provenance.source?.kind === "festival_site" ? "From the festival's own timetable" : null }
  : ed.provenance?.extractionMethod === "official_sources"
  ? { page: "From official sources" } : { page: "Official source archived" };
// A live_dataset edition is the schedule the app itself showed during the
// festival: it was read, not archived, and its source may be a third-party
// site. Its read date can be a whole day or only a month ("May 2026").
const live = ed => ed.provenance?.extractionMethod === "live_dataset" ? (() => {
  const s = ed.provenance.sources?.scheduleSource || {};
  let site = ""; try { site = new URL(s.url).hostname.replace(/^www\./, ""); } catch {}
  return { official: s.official === true, site };
})() : null;
// The app's header: "Official" only for a schedule read from the festival
// itself, and never where a record was read (that is in the (i) sheet).
const frozenLabel = (ed, year) => `${ed.provenance?.unofficial || live(ed) ? "" : "Official "}${year} ${ed.completeness === "lineup_only" ? "lineup" : "schedule"}${ed.completeness === "selected_stages" ? " · some stages" : ""}`;
const INDEX = H("index.json");
const SHOTS = process.env.PLURSKY_PAST_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });

// The registry, read the way the generator reads it.
const { REG, DS } = loadRegistry(ROOT);
const stubs = REG.filter(f => !f.available && !f.previewOnly);
const yearOf = id => +(/-(\d{4})$/.exec(id) || [])[1];
const baseOf = id => id.replace(/-\d{4}$/, "");
const lookBackOf = id => INDEX.editions.filter(e => e.festivalId === baseOf(id) && e.year < yearOf(id)).sort((a, b) => b.year - a.year)[0] || null;
const qualified = stubs.filter(f => lookBackOf(f.config.id));
const unqualified = stubs.filter(f => !lookBackOf(f.config.id));
ok(stubs.length >= 6, `expected the gated stubs in the registry, found ${stubs.length}`);
ok(qualified.length >= 1, "no gated stub has a past edition in the library; this gate would pass vacuously");

// ── 1. the /f/ pages ──
let partial = 0;
for (const f of REG) {
  const id = f.config.id, html = readFileSync(join(ROOT, `f/${id}/index.html`), "utf8");
  const listed = pastEditionsFor(id);
  ok(listed.every(e => e.year < yearOf(id)), `/f/${id}/ lists an edition from its own year or later: ${listed.map(e => e.id).join(", ")}`);
  // A source that listed only part of the census's run must say so on the
  // page, read straight from the ledger (not from pastEditionsFor, which is the
  // code under test): "Jan 11, 2014" alone passes one day off as the whole run.
  for (const e of listed) {
    const lf = join(ROOT, "data/historical/ledger", `${e.id}.json`);
    const empty = existsSync(lf) ? (JSON.parse(readFileSync(lf, "utf8")).emptyDays || []).length : 0;
    // The past-years row, or the look-back panel's date line when it leads.
    const li = (new RegExp(`<li>(?:<span class="yr" aria-hidden="true">\\d{4}</span>)?<a href="(?:/\\?tab=past&amp;edition=${e.id}|/past/${e.id}/)">[^\\n]*`).exec(html) || [])[0]
      || html.split("\n").find(l => l.includes(`chip-past">Past edition</span>${e.name} · `)) || "";
    const n = H(`editions/${e.id}.json`).days.length, note = `(the source listed ${n} of the ${n + empty} days)`;
    ok(empty ? li.includes(note) : !li.includes("(the source listed"), `/f/${id}/ ${e.id}: ${empty ? `missing "${note}"` : "claims a partial source with no empty day"}`);
    if (empty) partial++;
  }
  const lb = !f.available ? lookBackOf(id) : null;
  const section = (/<section class="lookback"[\s\S]*?<\/section>/.exec(html) || [])[0];
  if (!lb) { ok(!section, `/f/${id}/ has a look-back panel but no qualified past edition`); continue; }
  ok(!!section, `/f/${id}/ has no look-back panel for ${lb.id}`);
  if (!section) continue;
  ok(section.includes(`Look back: ${lb.year}</h2>`), `/f/${id}/ look-back is not headed "Look back: ${lb.year}"`);
  ok(section.includes(`<span class="chip chip-past">Past edition</span>${lb.name}`), `/f/${id}/ look-back does not name ${lb.name} as a Past edition`);
  ok(section.includes(`href="/?tab=past&amp;edition=${lb.id}"`), `/f/${id}/ look-back does not link to ${lb.id}`);
  const lbEd = H(`editions/${lb.id}.json`), lv = live(lbEd), src = sourceDate(lbEd);
  const NAMED = /clashfinder|tryhumble|fan-made|unofficial/i;
  ok(!NAMED.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), `/f/${id}/ names a past year's timetable source`);
  const want = lv ? `the schedule Plursky showed during the festival, read from ${lv.official ? "the festival's own schedule" : lv.site}.`
    : src && wording(lbEd).page && `${wording(lbEd).page}.`;
  ok(!/\b(read|checked|archived|source) (on )?[A-Z][a-z]{2} \d/.test(section), `/f/${id}/ look-back prints the day its source was read`);
  ok(want ? section.includes(want) : !/official/i.test(section), `/f/${id}/ look-back says the wrong thing about its source (want ${want || "no claim"})`);
  if (lv) ok(!/archived|Official source/.test(section), `/f/${id}/ look-back calls a schedule read during the festival archived or official`);
  ok(lb.completeness === "lineup_only" ? section.includes("Set times not verified for this edition") : section.includes(`${lb.counts.sets} sets on ${lb.counts.stages} stages`),
    `/f/${id}/ look-back misstates what the ${lb.year} record holds`);
  ok(html.indexOf('class="lookback"') < html.indexOf('id="answers-h"'), `/f/${id}/ look-back is not the first thing after the header`);
  // The 2026 lineup is never presented as the stub's own: the JSON-LD
  // performer list names none of the edition's artists.
  const ed = H(`editions/${lb.id}.json`);
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => m[1]).join("\n");
  // An act billed again in the stub's own announced lineup is a real performer
  // of that event, so it is not evidence of a leak.
  const own = new Set((DS[id]?.artists || []).map(a => a.name));
  ok(!ed.artists.filter(a => !own.has(a.name)).slice(0, 20).some(a => ld.includes(JSON.stringify(a.name))), `/f/${id}/ JSON-LD carries ${lb.year} artists under the ${yearOf(id)} event`);
}

// A lineup-only look-back and a same-year/later edition, injected: the app
// must say "not verified" for the first and never offer the second.
const U = unqualified[0]?.config.id;
const FX_YEAR = U ? yearOf(U) - 1 : 2026;
const FX = U && {
  id: `${baseOf(U)}-${FX_YEAR}`, festivalId: baseOf(U), name: `${unqualified[0].config.brand || "Fixture"} ${FX_YEAR}`, year: FX_YEAR, timezone: "America/Chicago", rolloverHour: 6,
  completeness: "lineup_only", days: [{ day: 1, date: `${FX_YEAR}-04-10`, label: "Friday" }], stages: [], sets: [],
  artists: ["FIXTURE ONE", "FIXTURE TWO"].map((n, i) => ({ id: `fx:a${i}`, name: n, key: `a${i}`, performers: [`a${i}`] })),
  provenance: { extractionMethod: "structured_html", official: "https://example.invalid/lineup", captures: [] },
};
const FX_META = FX && { id: FX.id, festivalId: FX.festivalId, festivalName: FX.name.replace(/\s+\d{4}$/, ""), name: FX.name, year: FX.year, timezone: FX.timezone,
  completeness: "lineup_only", days: FX.days, counts: { stages: 0, artists: 2, sets: 0 } };
// The in-app look-back checks read sets, so they need a look-back with a full
// schedule; lineup-only look-backs are covered by the injected fixture (FX).
const Q = qualified.find(f => lookBackOf(f.config.id).completeness !== "lineup_only")?.config;
ok(!!Q, "no gated stub has a full-schedule look-back; the in-app checks would pass vacuously");
const SAME_YEAR = Q && { ...INDEX.editions.find(e => e.id === lookBackOf(Q.id).id), id: `${baseOf(Q.id)}-${yearOf(Q.id)}`, name: `${Q.brand} ${yearOf(Q.id)}`, year: yearOf(Q.id) };

const PORT = await port();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
let browser;
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const newCtx = async (active = "edc-lv-2026") => {
    const c = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, timezoneId: "America/Chicago", serviceWorkers: "block" });
    await wireVendor(c);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
    await c.addInitScript(a => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("user_name", "Test");
      localStorage.setItem("active_festival_id", a); localStorage.setItem("active_festival_explicit", "1");
      localStorage.setItem(`${a}_saved_v1`, JSON.stringify(["n4"]));
      localStorage.setItem("cloud_nudge_seen", "1");
    }, active);
    return c;
  };
  const errorsOf = page => { const e = []; page.on("pageerror", x => e.push(String(x))); return e; };
  const ready = page => page.waitForFunction(() => Array.isArray(window.ARTISTS) && window.ARTISTS.length > 0, null, { timeout: 30000 });
  const noSideScroll = async (page, where) => ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
    [...document.querySelectorAll("section, ul, nav")].every(el => el.scrollWidth <= el.clientWidth + 1)), `${where}: something scrolls sideways at 393pt`);
  const shot = async (page, name) => { if (SHOTS) { await sleep(400); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };
  const openSwitcher = async page => {
    await page.getByRole("button", { name: /switch festival/ }).first().click();
    await page.getByRole("dialog").first().waitFor({ timeout: 10000 });
  };
  const stubRow = (page, cfg) => page.getByRole("button", { name: new RegExp(`^${cfg.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) });

  // ── 2. switcher: a qualified stub opens its look-back ──
  try {

    const c = await newCtx();
    await c.route("**/data/historical/index.json", async r => {
      const resp = await r.fetch(); const j = await resp.json();
      await r.fulfill({ response: resp, json: { editions: [...j.editions, ...(FX_META ? [FX_META] : []), ...(SAME_YEAR ? [SAME_YEAR] : [])] } });
    });
    if (FX) await c.route(`**/data/historical/editions/${FX.id}.json`, r => r.fulfill({ json: FX }));
    const page = await c.newPage(), errors = errorsOf(page);
    await page.goto(`http://127.0.0.1:${PORT}/?tab=home`, { waitUntil: "domcontentloaded" });
    await ready(page);
    const before = await page.evaluate(() => ({ fest: FESTIVAL_CONFIG.id, active: localStorage.getItem("active_festival_id"), saved: localStorage.getItem("edc-lv-2026_saved_v1") }));
    await openSwitcher(page);
    for (const f of qualified) {
      const lb = lookBackOf(f.config.id), row = stubRow(page, f.config);
      await row.waitFor({ timeout: 10000 });
      await page.waitForFunction(n => [...document.querySelectorAll("button")].some(b => b.textContent.startsWith(n) && !b.disabled), f.config.name, { timeout: 10000 }).catch(() => {});
      ok(await row.isEnabled(), `${f.config.id}: the stub row is still disabled although ${lb.id} is in the library`);
      ok((await row.textContent()).includes(`Look back: ${lb.year}`), `${f.config.id}: the stub row does not read "Look back: ${lb.year}"`);
      ok(!(await row.textContent()).includes(`Look back: ${yearOf(f.config.id)}`), `${f.config.id}: the stub row offers an edition of its own year`);
    }
    for (const f of unqualified) {
      const row = stubRow(page, f.config);
      if (!(await row.count())) continue;
      const text = await row.textContent(), fx = FX && f.config.id === U;
      if (fx) { ok(await row.isEnabled() && text.includes(`Look back: ${FX_YEAR}`), `${f.config.id}: an injected ${FX_YEAR} lineup-only edition is not offered`); continue; }
      ok(await row.isDisabled(), `${f.config.id}: a stub with no past edition is enabled`);
      ok(!/Look back/.test(text), `${f.config.id}: a stub with no past edition offers a look-back`);
    }
    await noSideScroll(page, "switcher");


    const lb = lookBackOf(Q.id), ed = H(`editions/${lb.id}.json`);
    await stubRow(page, Q).click();
    await page.locator("[data-edition-status]").waitFor({ timeout: 10000 });
    await page.locator("[data-stage]").first().waitFor({ timeout: 10000 });
    const status = await page.locator("[data-edition-status]").textContent();
    ok(status.startsWith("Past edition · ") && status.includes(String(lb.year)) && !/source|read|archived|checked/i.test(status),
      `the look-back does not say Past edition and its dates, with no day the source was read: "${status}"`);
    ok(await page.getByText(frozenLabel(ed, lb.year), { exact: true }).count() === 1, `the look-back is not labelled "${frozenLabel(ed, lb.year)}"`);
    ok(await page.getByText(String(yearOf(Q.id))).count() === 0, `the ${lb.year} look-back shows the year ${yearOf(Q.id)}`);
    const d1 = ed.sets.filter(s => s.day === 1).length;
    ok(await page.locator("[data-stage] li").count() === d1, `the look-back renders ${await page.locator("[data-stage] li").count()} day-1 sets, the edition has ${d1}`);
    await noSideScroll(page, "look-back edition");
    await shot(page, "lookback-2-edition");
    await page.getByRole("button", { name: "Back" }).click();
    await sleep(300);
    ok(await page.getByRole("heading", { name: "Past festivals", level: 1 }).count() === 0, "Back from a look-back opened on a festival lands in the library, not where the user was");
    ok(await page.locator("[data-edition-status]").count() === 0, "Back did not leave the look-back");
    const after = await page.evaluate(() => ({ fest: FESTIVAL_CONFIG.id, active: localStorage.getItem("active_festival_id"), saved: localStorage.getItem("edc-lv-2026_saved_v1") }));
    ok(JSON.stringify(after) === JSON.stringify(before), `opening a look-back changed the live app: ${JSON.stringify(before)} → ${JSON.stringify(after)}`);

    if (FX) {
      await openSwitcher(page);
      await stubRow(page, unqualified[0].config).click();
      await page.getByRole("list", { name: "Lineup" }).waitFor({ timeout: 10000 });
      ok(await page.getByText(/^Set times not verified for this edition/).count() === 1, "a lineup-only look-back does not say its set times are not verified");
      ok(await page.getByText(/\d:\d\d [AP]M/).count() === 0, "a lineup-only look-back shows a time");
      await shot(page, "lookback-3-FIXTURE-lineup-only");
    }
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    await c.close();
  } catch (e) { ok(false, `switcher: ${String(e.message || e).split("\n")[0]}`); }

  // ── 3. deep links ──
  try {

    const c = await newCtx();
    const page = await c.newPage(), errors = errorsOf(page);
    const lb = lookBackOf(Q.id);
    // The real library, nothing injected: the switcher as a user sees it.
    await page.goto(`http://127.0.0.1:${PORT}/?tab=home`, { waitUntil: "domcontentloaded" });
    await ready(page);
    await openSwitcher(page);
    await page.waitForFunction(n => [...document.querySelectorAll("button")].some(b => b.textContent.startsWith(n) && !b.disabled), Q.name, { timeout: 10000 }).catch(() => {});
    await stubRow(page, Q).scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, "lookback-1-switcher");
    await page.goto(`http://127.0.0.1:${PORT}/?tab=past&edition=${lb.id}`, { waitUntil: "domcontentloaded" });
    await ready(page);
    await page.locator("[data-edition-status]").waitFor({ timeout: 15000 }).catch(() => {});
    ok(await page.getByText(frozenLabel(H(`editions/${lb.id}.json`), lb.year), { exact: true }).count() === 1, `?tab=past&edition=${lb.id} does not open that edition`);
    await page.goto(`http://127.0.0.1:${PORT}/?tab=past&edition=${baseOf(Q.id)}-1999`, { waitUntil: "domcontentloaded" });
    await ready(page);
    await page.getByText("That edition isn't in the library.").waitFor({ timeout: 15000 }).catch(() => {});
    ok(await page.getByText("That edition isn't in the library.").count() === 1, "an unknown edition id does not say it is not in the library");
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    await c.close();
  } catch (e) { ok(false, `deep links: ${String(e.message || e).split("\n")[0]}`); }

  // ── 4. Home: the active festival's past editions, or nothing ──
  try {

    // Prefer a festival with a long archive, so the fold (W17) is exercised.
    const withEd = REG.find(f => f.available && pastEditionsFor(f.config.id).length > 7) || REG.find(f => f.available && pastEditionsFor(f.config.id).length);
    const without = REG.find(f => f.available && !pastEditionsFor(f.config.id).length && !f.config.id.startsWith("edc-orlando"));
    for (const [f, want] of [[withEd, true], [without, false]]) {
      if (!f) { ok(false, `no available festival ${want ? "with" : "without"} past editions to test Home on`); continue; }
      const c = await newCtx(f.config.id);
      const page = await c.newPage(), errors = errorsOf(page);
      await page.goto(`http://127.0.0.1:${PORT}/?tab=home`, { waitUntil: "domcontentloaded" });
      await ready(page);
      const eds = pastEditionsFor(f.config.id);
      if (want) {
        await page.getByRole("heading", { name: "Past editions" }).waitFor({ timeout: 15000 }).catch(() => {});
        // The newest year leads and the rest are three across: no card
        // names its source, and a long archive folds behind one tile (W17).
        const sec = page.locator('section[aria-labelledby="past-editions-h"]');
        ok(!/clashfinder|tryhumble|fan-made|unofficial|\bfrom\b/i.test(await sec.innerText()), `${f.config.id} Home names a past year's source`);
        const h = await sec.evaluate(el => el.getBoundingClientRect().height);
        ok(h < 660, `${f.config.id} Home's past editions are ${Math.round(h)}px tall`);
        ok(await sec.locator(".pe-lead").count() === 1 && (await sec.locator(".pe-lead").getAttribute("data-past-year")) === String(eds[0].year), `${f.config.id} Home does not lead with ${eds[0].year}`);
        const more = page.locator("[data-past-more]");
        if (eds.length > 7) {
          ok(await more.count() === 1 && await more.getAttribute("aria-label") === `Show all ${eds.length} years`, `${f.config.id} Home does not fold ${eds.length} past editions`);
          ok(await page.getByRole("button", { name: /^Look back: / }).count() === 6, `${f.config.id} Home shows more than six past editions before the fold`);
          await more.click().catch(() => {});
        } else ok(await more.count() === 0, `${f.config.id} Home folds ${eds.length} past editions`);
        for (const e of eds) ok(await page.getByRole("button", { name: new RegExp(`^Look back: ${e.year}`) }).count() === 1, `${f.config.id} Home does not offer "Look back: ${e.year}"`);
        console.log(`  · Home past editions checked on ${f.config.id} (${eds.length} editions)`);
        await page.getByRole("heading", { name: "Past editions" }).scrollIntoViewIfNeeded().catch(() => {});
        await noSideScroll(page, `${f.config.id} Home`);
        await shot(page, "lookback-4-home");
      } else {
        await sleep(2500);
        ok(await page.getByRole("heading", { name: "Past editions" }).count() === 0, `${f.config.id} Home shows a Past editions section with no edition`);
      }
      ok(!errors.length, `${f.config.id} Home page errors: ${errors.join(" | ")}`);
      await c.close();
    }
  } catch (e) { ok(false, `Home: ${String(e.message || e).split("\n")[0]}`); }

  // ── 5. the library does not load: nothing pretends ──
  try {

    const c = await newCtx();
    await c.route("**/data/historical/index.json", r => r.abort());
    const page = await c.newPage(), errors = errorsOf(page);
    await page.goto(`http://127.0.0.1:${PORT}/?tab=home`, { waitUntil: "domcontentloaded" });
    await ready(page);
    await openSwitcher(page);
    await sleep(1500);
    for (const f of stubs) {
      const row = stubRow(page, f.config);
      if (!(await row.count())) continue;
      ok(await row.isDisabled() && !/Look back/.test(await row.textContent()), `${f.config.id}: with the library unreachable, the stub row is enabled or offers a look-back`);
    }
    ok(!errors.length, `page errors with the library unreachable: ${errors.join(" | ")}`);
    await c.close();
  } catch (e) { ok(false, `the library: ${String(e.message || e).split("\n")[0]}`); }
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
if (fails.length) { fails.forEach(f => console.error(`  ✗ ${f}`)); console.error(`  ${fails.length} of ${checks} past look-back checks failed`); process.exit(1); }
console.log(`  ✓ Past look-backs: ${qualified.length} of ${stubs.length} gated stubs open a past edition (${qualified.map(f => f.config.id).join(", ")}), ${unqualified.length} stay gated, ${partial} partial-source past years say so, ${checks} checks`);
