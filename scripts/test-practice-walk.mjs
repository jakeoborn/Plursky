#!/usr/bin/env node
// The testers' link and practice walk on the REAL app, in a browser, with a
// stand-in for the iPhone's SetTrack plugin and a moved clock:
//   1. A regular phone sees neither: no row, no sheet, nothing stored.
//   2. plursky://?yourWeekend=1 (launch link, General Home) turns it on for this
//      phone, says so, and turns no location on. =0 turns it off.
//   3. Two stages too close together are refused, with how much further to go.
//   4. The whole walk with the phone locked: full, half, walk-by, late. Four of
//      four right, also when it runs past midnight.
//   5. A cold launch on General Home still arms and drains the session.
//   6. The pretend festival never reaches the switcher, the lineup data or the
//      export, and Delete leaves nothing of it.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

let checks = 0, bad = 0;
const check = (ok, msg) => { checks++; if (!ok) { bad++; console.log(`  ✗  ${msg}`); } };
const PORT = await new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { stdio: "ignore" });
const LAT = 10, LNG = 20;                       // nowhere anyone lives: open sea of the test
const M = 60000, m2lat = m => m / 111320;

function phone({ link }) {
  Object.defineProperty(document, "visibilityState", { get: () => sessionStorage.vis || "visible" });
  window.__vis = v => { sessionStorage.vis = v; document.dispatchEvent(new Event("visibilitychange")); };
  // Where the tester is at a time: { from, lat, lng } steps, the last one that began.
  window.__at = t => { const w = JSON.parse(localStorage.__walk || "[]"); let p = w[0]; for (const x of w) if (x.from <= t) p = x; return { lat: p.lat, lng: p.lng, accuracy: 12, timestamp: t, atMs: t }; };
  Object.defineProperty(navigator, "geolocation", { value: { watchPosition: () => 1, clearWatch() {}, getCurrentPosition: ok => { const f = window.__at(Date.now()); ok({ coords: { latitude: f.lat, longitude: f.lng, accuracy: f.accuracy }, timestamp: f.timestamp }); } } });
  const get = () => JSON.parse(localStorage.__nat || '{"on":false,"held":[],"next":0,"w":[],"fid":null}');
  const run = n => { const now = Date.now(); while (n.on && n.next <= now) { if (n.w.some(w => n.next >= w.from && n.next <= w.to)) n.held.push({ ...window.__at(n.next), festivalId: n.fid }); n.next += 120000; } return n; };
  const P = f => async a => { const n = run(get()); const r = f(n, a || {}); localStorage.__nat = JSON.stringify(n); return r; };
  const inSpan = n => n.w.some(w => Date.now() >= w.from - 6 * 36e5 && Date.now() <= w.to);
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", isPluginAvailable: () => false, Plugins: {
    App: { getLaunchUrl: async () => (link ? { url: link } : null), addListener: (n, f) => { if (n === "appUrlOpen") (window.__open = window.__open || []).push(f); return Promise.resolve({ remove() {} }); } },
    SetTrack: {
      status: P(n => ({ tracking: n.on, festivalId: n.fid, held: n.held.length, internal: false })),
      arm: P((n, a) => { n.fid = a.festivalId; n.w = a.windows; if (!inSpan(n)) n.on = false; else if (!n.on) { n.on = true; n.next = Date.now(); } return { tracking: n.on }; }),
      disarm: P(n => { n.on = false; n.held = []; n.fid = null; return {}; }),
      drain: P(n => { const h = n.held; n.held = []; return { festivalId: n.fid, fixes: h }; }),
      clear: P(n => { n.held = []; return {}; }),
    } } };
}

try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/pw-browsers/chromium", "/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const open = async ({ link, at, tab }) => {
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 852 }, timezoneId: "America/Chicago" });
    await wireVendor(ctx);
    await ctx.route(/supabase\.co/, r => r.abort());
    await ctx.addInitScript(phone, { link });
    await ctx.addInitScript(() => { for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: "ultra-miami-2026", active_festival_explicit: "1", cloud_nudge_seen: "1", battery_saver_mode: "off" })) if (localStorage.getItem(k) == null) localStorage.setItem(k, v); });
    const page = await ctx.newPage();
    page.on("pageerror", e => check(false, `page error: ${e.message}`));
    await page.clock.setFixedTime(new Date(at));
    const load = async t => {
      await page.goto(`http://127.0.0.1:${PORT}/index.html${t ? `?f=ultra-miami-2026&tab=${t}` : ""}`, { waitUntil: "domcontentloaded" });
      await page.waitForFunction(() => typeof window.PracticeWalkSheet === "function" && document.querySelector("#root")?.children.length > 0, null, { timeout: 60000 });
      await page.waitForTimeout(700);
    };
    await load(tab);
    return { ctx, page, load };
  };
  const click = (page, sel) => page.locator(sel).first().evaluate(e => e.click());
  const count = (page, sel) => page.locator(sel).count();
  const settings = async page => { await page.locator('button[aria-expanded="false"]', { hasText: "Settings" }).first().evaluate(e => e.click()); await page.waitForTimeout(300); };
  // The app's own once-a-minute drain is on the page's clock; a hide and a show do the same.
  const look = async page => { await page.evaluate(() => { __vis("hidden"); }); await page.waitForTimeout(80); await page.evaluate(() => { __vis("visible"); }); await page.waitForTimeout(350); };

  // ── 1. A regular phone ──
  {
    const { ctx, page } = await open({ at: "2026-07-04T18:00:00Z", tab: "me" });
    await settings(page);
    check(await count(page, "[data-set-tracking-card]") === 1, "positive control: the set tracking card is on the page");
    check(await count(page, "[data-practice-row]") === 0 && await count(page, "[data-tester-on]") === 0, "a regular phone sees no practice walk and no tester sheet");
    check(await page.evaluate(() => !localStorage.plursky_flag_your_weekend && !localStorage.plursky_set_practice_v1), "and nothing is stored for them");
    await ctx.close();
  }

  // ── 2b. The link opened while Plursky already sits on General Home ──
  {
    const { ctx, page } = await open({ at: "2026-07-04T18:00:00Z" });
    await page.waitForTimeout(1500);                 // let every start-up redraw finish
    check(await count(page, "[data-tester-on]") === 0, "[open app] nothing before the link");
    await page.evaluate(() => { for (const f of window.__open) f({ url: "plursky://?yourWeekend=1" }); }); await page.waitForTimeout(250);
    check(await count(page, "[data-tester-on]") === 1, "[open app] the link shows its sheet at once");
    await ctx.close();
  }

  // ── 2 to 6. The link, then a walk: an afternoon one and one past midnight ──
  for (const [name, at] of [["afternoon", "2026-07-04T18:00:10Z"], ["past midnight", "2026-07-05T03:40:10Z"]]) {
    const { ctx, page, load } = await open({ link: "plursky://?yourWeekend=1", at });
    const T = new Date(at).getTime();
    const tag = `[${name}]`;
    check(await page.evaluate(() => localStorage.plursky_flag_your_weekend) === "on", `${tag} the launch link turns it on`);
    check(await count(page, "[data-tester-on]") === 1, `${tag} and says so on General Home`);
    check(await page.evaluate(() => getSetTracking("ultra-miami-2026") === null && !JSON.parse(localStorage.__nat || "{}").on), `${tag} and starts no location`);
    await click(page, "[data-tester-walk]"); await page.waitForTimeout(200);
    const A = { lat: LAT, lng: LNG }, B = { lat: LAT + m2lat(130), lng: LNG }, C = { lat: LAT, lng: LNG + m2lat(130) / Math.cos(LAT * Math.PI / 180) };
    const place = async (id, p) => { await page.evaluate(w => { localStorage.__walk = JSON.stringify([{ from: 0, ...w }]); }, p); await click(page, `[data-practice-place="${id}"]`); await page.waitForTimeout(250); };
    await place("a", A);
    await place("b", { lat: LAT + m2lat(40), lng: LNG });
    check(/Too close to Stage A\. Walk about 50 meters further/.test(await page.locator("[data-practice-note]").innerText().catch(() => "")), `${tag} a stage 40 m away is refused with how far to go`);
    check(await page.locator("[data-practice-start]").isDisabled(), `${tag} no start before three stages`);
    await place("b", B); await place("c", C);
    await click(page, "[data-practice-start]"); await page.waitForTimeout(400);
    const S = await page.evaluate(() => JSON.parse(localStorage.plursky_set_practice_v1).startMs);
    check(S - T >= 5 * M && S - T <= 6 * M, `${tag} the first set starts in five minutes`);
    // What the steps ask for, two minutes of walking between them.
    await page.evaluate(w => { localStorage.__walk = JSON.stringify(w); }, [
      { from: 0, ...A }, { from: S + 33 * M, ...B }, { from: S + 50 * M, lat: LAT + m2lat(65), lng: LNG + 0.004 },
      { from: S + 78 * M, ...C }, { from: S + 80 * M, lat: LAT - 0.004, lng: LNG }, { from: S + 105 * M, ...A }]);
    await look(page);
    check(await page.evaluate(() => { const n = JSON.parse(localStorage.__nat); return n.on && n.fid === "practice-walk" && n.w.length === 1; }), `${tag} the iPhone's session is armed for the walk, one window`);
    await page.evaluate(() => { __vis("hidden"); });
    await page.clock.setFixedTime(new Date(S + 60 * M));
    await page.evaluate(() => { sessionStorage.vis = "visible"; });
    await load();                                    // iOS closed the page: a cold launch, on General Home
    check(await page.evaluate(() => Object.keys(getSetTrackIntervals("practice-walk")).length) > 0, `${tag} a cold launch on General Home picks up what the locked phone held`);
    await page.evaluate(() => { __vis("hidden"); });
    await page.clock.setFixedTime(new Date(S + 128 * M));
    await page.evaluate(() => { __vis("visible"); }); await page.waitForTimeout(400);
    const rs = await page.evaluate(() => practiceWalkResults().map(r => ({ id: r.id, ok: r.ok, over: r.over, said: r.said, min: r.min })));
    check(rs.length === 4 && rs.every(r => r.ok && r.over), `${tag} four of four sets right (${JSON.stringify(rs)})`);
    const night = await page.evaluate(() => yourWeekendNights(setReviewRows(practiceWalkSet().config), practiceWalkSet().config).map(n => `${n.label}:${n.sets.length}`).join("|"));
    check(night === "Sat, Jul 4:3", `${tag} Your weekend files all three caught sets under one night (${night})`);
    const report = await page.evaluate(() => practiceWalkReport());
    check(/OK · Practice set 1/.test(report) && !/\b(10|20)\.\d{2,}/.test(report) && !/\b(lat|lng)\b/i.test(report), `${tag} the report has results and no place`);
    check(await page.evaluate(() => !window._DATA_SETS["practice-walk"] && !FESTIVALS_REGISTRY.some(f => f.config.id === "practice-walk") && !/practice|"lat"/.test(JSON.stringify(ARTISTS))), `${tag} it is in no lineup, data set or switcher`);
    check(await page.evaluate(() => { const c = _STORAGE_KEY_CLASSES; return c.device.includes("plursky_set_practice_*") && !_EXPORTED_CLASSES.includes("device"); }).catch(() => false), `${tag} the three spots are never exported`);
    await load("me"); await settings(page);
    await click(page, "[data-practice-open]"); await page.waitForTimeout(300);
    check(/4 of 4 sets came out right/.test(await page.locator("[data-practice-status]").innerText()), `${tag} the sheet says 4 of 4`);
    if (process.env.OUT) await page.screenshot({ path: `${process.env.OUT}/practice-${name.replace(/ /g, "-")}.png` });
    await click(page, "[data-practice-clear]"); await page.waitForTimeout(300);
    check(await page.evaluate(() => Object.keys(localStorage).filter(k => /^plursky_/.test(k) && /practice|"spots"/.test(localStorage[k])).length === 0), `${tag} Delete leaves nothing of it`);
    await page.evaluate(() => { for (const f of window.__open) f({ url: "plursky://?yourWeekend=0" }); }); await page.waitForTimeout(250);
    check(await page.evaluate(() => !localStorage.plursky_flag_your_weekend), `${tag} the off link turns it off`);
    await ctx.close();
  }
  await browser.close();
} finally { server.kill(); }
console.log(`${bad ? "✗" : "✓"} practice walk: ${checks - bad}/${checks} checks`);
process.exit(bad ? 1 : 0);
