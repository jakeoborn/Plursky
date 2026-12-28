#!/usr/bin/env node
// Bugs this app has shipped that only a running screen can show, and that no
// other gate looks at. One browser, a few seconds a case.
//
//   node scripts/test-past-breakages.mjs
//
//   calendar   exported and reminded times are the festival's, whatever time
//              zone the phone is on, second weekend and non-US zones included
//   credit     a song credited to two acts on different nights recovers neither (#44)
//   card time  a photo card prints when it was taken, not when it was imported
//   filters    no "Live" filter before set times exist (#693), no "TBA 20" tab (#449)
//   search     a weekday finds that weekday, on a festival that opens on a Wednesday
//   spelling   "tiesto" finds Tiësto and "above and beyond" finds Above & Beyond
//   covered    nothing floats over a paywall button (#101) or the last row of a tab
//   return     coming back from an artist keeps the chosen day
//   back       Back always goes somewhere: from a link, after a tab tap, and to the screen an artist was opened from
//   taps       a control that cannot do its job says why; small buttons take a whole fingertip
//   targets    every control on the main screens takes a finger, 28px at the very least; main links take 44
//   live       My plan on a live night keeps Share in reach (#540)
//   grid       the first hour is not under the stage names (#553)
//   toast      a nudge waits for the message on screen instead of wiping it (#196)
//   wellness   the map's wellness panel reads on paper, in Light and Dark, at every level
//   satellite  the map's style button changes the map
//   untimed    a festival night with no published set times is not "all done"
//   soon       a saved set about to start says so on every screen, once (M35)
//   words      the festival switcher and the home list say the same status words (W03)
//   recap      Recap opens from Me, and with no photos it asks which sets you saw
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
let browser;

async function open(fid, { tab = "", storage = {}, timezoneId = "America/New_York", now } = {}) {
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 }, timezoneId });
  await wireVendor(ctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
  await ctx.addInitScript(([f, extra]) => {
    for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: f, active_festival_explicit: "1", cloud_nudge_seen: "1", ...extra })) localStorage.setItem(k, v);
  }, [fid, storage]);
  const page = await ctx.newPage();
  if (now) await page.clock.setFixedTime(new Date(now));
  page.errors = []; page.on("pageerror", e => page.errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${fid}${tab ? `&tab=${tab}` : ""}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(f => window.FESTIVAL_CONFIG?.id === f && window.ARTISTS?.length && typeof window._pushNav === "function", fid, { timeout: 60000 });
  return page;
}
const text = page => page.evaluate(() => document.body.innerText);

const CASES = {
  async wellness() {
    const page = await open("lost-lands-2026");
    const bad = await page.evaluate(async () => {
      const out = [], px = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
      const rgb = c => { px.clearRect(0, 0, 1, 1); px.fillStyle = c; px.fillRect(0, 0, 1, 1); return [...px.getImageData(0, 0, 1, 1).data]; };
      const lum = c => { const [r, g, b] = c.map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const was = document.documentElement.getAttribute("data-mode");
      for (const theme of ["light", "dark"]) for (const mins of [0, 80, 150]) {
        document.documentElement.setAttribute("data-mode", theme);
        localStorage.setItem("wellness", JSON.stringify({ lastDrink: Date.now() - mins * 60000, lastRest: Date.now() - mins * 60000 }));
        const box = document.body.appendChild(document.createElement("div")), root = ReactDOM.createRoot(box);
        root.render(React.createElement(WellnessPill));
        await new Promise(r => setTimeout(r, 150));
        box.querySelector("button").click();
        await new Promise(r => setTimeout(r, 150));
        const labels = [...document.querySelectorAll("span")] /* the panel opens in the sheet host, not in the box */.filter(e => /^(HYDRATION|ON FEET)$/.test(e.textContent));
        if (labels.length !== 2) out.push(`${theme}: the panel did not open`);
        for (const l of labels) for (const e of [l, l.nextElementSibling]) {
          let p = e; while (p && !rgb(getComputedStyle(p).backgroundColor)[3]) p = p.parentElement;
          const bg = rgb(getComputedStyle(p).backgroundColor).slice(0, 3), [r, g, b, a] = rgb(getComputedStyle(e).color);
          const [x, y] = [lum([r, g, b].map((v, i) => v * a / 255 + bg[i] * (1 - a / 255))), lum(bg)].sort((m, n) => n - m);
          const ratio = (x + 0.05) / (y + 0.05);
          if (ratio < 4.5) out.push(`${theme}, ${mins} min: "${e.textContent}" ${ratio.toFixed(2)}:1`);
        }
        root.unmount(); box.remove();
      }
      if (was === null) document.documentElement.removeAttribute("data-mode"); else document.documentElement.setAttribute("data-mode", was);
      return out;
    });
    check(!bad.length, `wellness: too faint on the panel: ${bad.join("; ")}`);
    // Nothing logged: the chip leaves with the map's closed sheet and comes back
    // to the same clocks, not to 100% and 0 minutes.
    const back = await page.evaluate(async () => {
      localStorage.removeItem("wellness");
      const now = Date.now, read = async () => {
        const box = document.body.appendChild(document.createElement("div")), root = ReactDOM.createRoot(box);
        root.render(React.createElement(WellnessPill));
        await new Promise(r => setTimeout(r, 150));
        const label = box.querySelector("button").getAttribute("aria-label");
        root.unmount(); box.remove(); return label;
      };
      const first = await read();
      Date.now = () => now() + 90 * 60000;
      const later = await read(); Date.now = now;
      return { first, later };
    });
    check(/Water 100%/.test(back.first) && !/Water 100%/.test(back.later) && /1h30/.test(back.later), `wellness: opening the sheet reset the clocks (${back.first} → ${back.later} after 90 min)`);
    await page.context().close();
  },
  async toast() {
    const page = await open("edc-lv-2026");
    const seen = await page.evaluate(async () => {
      const shows = t => document.body.innerText.includes(t);
      const until = async t => { for (let i = 0; i < 60 && !shows(t); i++) await new Promise(r => setTimeout(r, 100)); return shows(t); };
      plurskyToast("Import result"); plurskyToast("Nudge to back up", { defer: true });
      const result = await until("Import result"), early = shows("Nudge to back up");
      return { result, early, later: await until("Nudge to back up") };
    });
    check(seen.result && !seen.early, "toast: a nudge wiped the import result off the screen");
    check(seen.later, "toast: the nudge that waited never showed");
    await page.context().close();
  },
  async calendar() {
    // Tokyo and New York phones, a festival outside the US, and a second weekend.
    for (const [fid, timezoneId] of [["edc-lv-2026", "Asia/Tokyo"], ["tomorrowland-thailand-2026", "America/New_York"], ["acl-2026", "Europe/London"]]) {
      const page = await open(fid, { timezoneId });
      const r = await page.evaluate(async () => {
        const timed = ARTISTS.filter(a => a.start && a.end && a.day != null && setTimeStatus(a) === "confirmed");
        const pick = [timed[0], timed.find(a => Number(a.start.slice(0, 2)) < 8), timed.find(a => a.weekend === "W2")].filter(Boolean);
        const w = FESTIVAL_CONFIG.weekendStartMs;
        const want = Object.fromEntries(pick.map(a => {
          const [h, m] = a.start.split(":").map(Number);
          return [a.id, FESTIVAL_CONFIG.dayDates[a.day].midnightUtc + ((h < 8 ? h + 24 : h) * 60 + m) * 60000 + (a.weekend === "W2" ? w.W2 - w.W1 : 0)];
        }));
        let file; navigator.canShare = () => true; navigator.share = async d => { file = d.files[0]; };
        await exportLineupICS({ saved: pick.map(a => a.id) });
        const ics = file ? await file.text() : "", got = {};
        for (const ev of ics.split("BEGIN:VEVENT").slice(1)) {
          const s = /DTSTART:(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z/.exec(ev);
          got[pick.find(a => ev.includes(`UID:plursky-${a.id}-`))?.id] = s ? Date.UTC(s[1], s[2] - 1, s[3], s[4], s[5], s[6]) : ev.slice(0, 120);
        }
        return { want, got, ring: Object.fromEntries(pick.map(a => [a.id, _setStartRealMs(a)])), w2: pick.some(a => a.weekend === "W2") };
      });
      check(Object.keys(r.want).length > 0, `${fid}: no confirmed set to export`);
      for (const id in r.want) {
        check(r.got[id] === r.want[id], `${fid} on a ${timezoneId} phone: ${id} exports at ${r.got[id]}, not ${r.want[id]}`);
        check(r.ring[id] === r.want[id], `${fid} on a ${timezoneId} phone: ${id} reminds for ${r.ring[id]}, not ${r.want[id]}`);
      }
      await page.context().close();
    }
  },

  async credit() {
    const page = await open("edc-lv-2026");
    const r = await page.evaluate(() => {
      const once = ARTISTS.filter(a => a.day != null && !/b2b|&|,|\+/i.test(a.name) && a.name.length > 7 && _slotsForShazamArtist(a.name).length === 1);
      const a = once[0], b = once.find(x => x.day !== a.day), m = { night: 9, dateUnverified: true };
      return { one: _songRecoveryFor(m, a, a.name)?.artistId === a.id, two: _songRecoveryFor(m, a, `${a.name}, ${b.name} & Someone Else`) };
    });
    check(r.one, "credit: a song by one act no longer recovers its night");
    check(r.two === null, `credit: a song by two acts on different nights was given to ${r.two?.name}`);
    const card = await page.evaluate(async () => {
      const box = document.body.appendChild(document.createElement("div"));
      const day = FESTIVAL_CONFIG.dayDates[1], a = ARTISTS.find(x => x.day === 1);
      const taken = new Date(day.y, day.m, day.d, 21, 17), at = `${day.y}-${String(day.m + 1).padStart(2, "0")}-${String(day.d).padStart(2, "0")}T21:17:00`;
      ReactDOM.createRoot(box).render(React.createElement(MomentCard, { moment: { id: "m1", night: 1, artistId: a.id, takenAt: at, createdAt: taken.getTime() + 40 * 86400e3 + 5 * 3600e3 }, idx: 0, total: 1, savedArtistIds: [], groupMoments: [] }));
      await new Promise(r => setTimeout(r, 400));
      return box.innerText;
    });
    check(/9:17/.test(card), `card time: a photo taken at 9:17 PM prints "${card.replace(/\s+/g, " ").slice(0, 90)}"`);
    await page.context().close();
  },

  async filters() {
    const page = await open("lost-lands-2026", { tab: "lineup" });
    const chips = () => page.evaluate(() => [...document.querySelectorAll("button")].map(b => b.innerText.trim()));
    // Once a festival has ended nothing can be live either; before that the filter is there.
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.innerText.trim() === "My plan"), null, { timeout: 15000 }).catch(() => {});
    check(!(await chips()).includes("Live"), "filters: a Live filter is offered after the festival has ended");
    await page.evaluate(() => { FESTIVAL_CONFIG.endMs = Date.now() + 864e5; window._pushNav({ tab: "home" }); });
    await page.waitForTimeout(300);
    await page.evaluate(() => window._pushNav({ tab: "lineup" }));
    await page.waitForFunction(() => [...document.querySelectorAll("button")].some(b => b.innerText.trim() === "Live"), null, { timeout: 15000 }).catch(() => {});
    check((await chips()).includes("Live"), "filters: a festival with set times has no Live filter");
    // The same festival with its times taken away, so no case waits on a real announcement.
    await page.evaluate(() => { window.ARTISTS = ARTISTS.map(a => ({ ...a, start: null, end: null })); window._pushNav({ tab: "home" }); });
    await page.waitForTimeout(300);
    await page.evaluate(() => window._pushNav({ tab: "lineup" }));
    await page.waitForTimeout(600);
    check(!(await chips()).includes("Live"), "filters: a Live filter is offered with no set times");
    check(await page.evaluate(() => _lineupUnsplit([{ label: "TBA" }]) && !_lineupUnsplit([{ label: "FRI" }, { label: "SAT" }])), "filters: an unsplit lineup is not recognised, so its tab reads \"TBA 20\"");
    await page.context().close();
  },

  async untimed() {
    // Night 2 of a festival whose set times were never published: Countdown, Lights All
    // Night and Decadence Colorado two days before New Year's Eve 2026. The times are taken
    // away here, so the case never waits on a real announcement.
    const ids = await (async () => { const p = await open("lost-lands-2026"); const v = await p.evaluate(() => [1, 2].map(d => ARTISTS.find(a => a.day === d).id)); await p.context().close(); return v; })();
    const at = async (hhmm, saved) => {
      const [y, m, d] = [2026, 9, 17];   // night 2 of Lost Lands 2026
      const page = await open("lost-lands-2026", { now: `${y}-0${m}-${d}T${hhmm}:00-04:00`, storage: { "lost-lands-2026_saved_v1": JSON.stringify(saved) } });
      await page.evaluate(() => { window.ARTISTS = ARTISTS.map(a => ({ ...a, start: "", end: "" })); FESTIVALS_REGISTRY.find(f => f.config.id === "lost-lands-2026").scheduleTBA = true; window._pushNav({ tab: "lineup" }); });
      await page.clock.setFixedTime(new Date(Date.parse(`${y}-0${m}-${d}T${hhmm}:00-04:00`) + 31000));   // past NOW's 30 s cache
      await page.waitForTimeout(300);
      await page.evaluate(() => window._pushNav({ tab: "home" }));
      await page.waitForTimeout(500);
      const out = { text: await text(page), name: await page.evaluate(id => ARTISTS.find(a => a.id === id).name, ids[1]), day: await page.evaluate(() => NOW.day), night: await page.evaluate(() => NOW.night), errors: page.errors };
      await page.context().close();
      return out;
    };
    const on = await at("22:30", ids), off = await at("22:30", []), noon = await at("09:00", ids);
    check(on.night === 2 && on.day === 2, `untimed: on night 2 the day reads ${on.day}, night ${on.night}`);
    check(!/all done/i.test(on.text), "untimed: saved sets read \"all done\" though no set time was published");
    check(/hasn.t published set times/i.test(on.text) && on.text.toLowerCase().includes(on.name.toLowerCase()), "untimed: Today does not list tonight's saved artist");
    check(!/live now|on now/i.test(off.text) && /set times not out yet/i.test(off.text), "untimed: with nothing saved, Today points at an act that is on now");
    check(/STARTS \d/i.test(noon.text) && !/your night is on/i.test(noon.text), "untimed: the night reads as on hours before it opens");
    // Over, and the times never came: the lineup no longer promises them.
    const over = await open("lost-lands-2026", { now: "2026-09-25T16:00:00Z" });
    await over.evaluate(() => { window.ARTISTS = ARTISTS.map(a => ({ ...a, start: "", end: "" })); FESTIVALS_REGISTRY.find(f => f.config.id === "lost-lands-2026").scheduleTBA = true; window._pushNav({ tab: "lineup" }); });
    await over.waitForTimeout(500);
    const after = await over.evaluate(() => document.querySelector("[data-sched-tba]")?.innerText || "");
    check(/no set times/i.test(after) && !/pending|we add set times/i.test(after), `untimed: a week after the festival the lineup says "${after.slice(0, 80)}"`);
    await over.context().close();
    // A day festival: Governors Ball's Sunday opens before noon, so at 4 PM it is on.
    const day = await open("governors-ball-2026", { now: "2026-06-07T16:00:00-04:00" });
    const early = await day.evaluate(() => ({ night: NOW.night, first: ARTISTS.filter(a => a.day === NOW.night && a.start).map(a => a.start).sort().find(t => t >= "08:00"), starts: tonightStartsAt() }));
    check(early.first < "12:00" && early.starts === null, `untimed: at 4 PM a festival that opened at ${early.first} still reads "starts ${early.starts}"`);
    await day.context().close();
    check(![...on.errors, ...off.errors, ...noon.errors].length, `untimed: ${[...on.errors, ...off.errors, ...noon.errors][0]}`);
  },

  async soon() {
    const fid = "decadence-arizona-2026", probe = await open(fid);
    const set = await probe.evaluate(() => { const a = ARTISTS.filter(x => x.day === 2 && x.start).sort((x, y) => toNightMin(x.start) - toNightMin(y.start))[8]; return { id: a.id, name: a.name, at: _artistStartMs(a) }; });
    await probe.context().close();
    const at = async (minBefore, saved = [set.id], extra = {}) => {
      const page = await open(fid, { tab: "lineup", now: set.at - minBefore * 60000 + 5000, storage: { [`${fid}_saved_v1`]: JSON.stringify(saved), ...extra } });
      await page.waitForTimeout(700);
      return page;
    };
    const say = page => page.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(e => e.innerText).find(t => /in \d+ min/i.test(t)) || "");
    const near = await at(4);
    const words = await say(near);
    check(words.includes(set.name) && /starts in 4 min/.test(words), `soon: 4 minutes before a saved set the lineup says "${words}"`);
    await near.getByRole("button", { name: "View" }).click(); await near.waitForTimeout(500);
    check(await near.evaluate(() => new URLSearchParams(location.search).get("artist")) === set.id, "soon: View does not open the act");
    await near.evaluate(() => window._pushNav({ tab: "me", artist: null })); await near.waitForTimeout(500);
    check(!await say(near), "soon: the same set is announced twice");
    check(!near.errors.length, `soon: ${near.errors[0]}`);
    await near.context().close();
    for (const [why, page] of [["12 minutes out", await at(12)], ["nothing saved", await at(4, [])], ["a 5-minute push reminder is set", await at(4, [set.id], { reminders_v1: JSON.stringify([{ id: set.id, leadMin: 5, fireMs: 0 }]) })]]) {
      check(!await say(page), `soon: a notice with ${why}`);
      await page.context().close();
    }
  },

  async words() {
    const page = await open("decadence-arizona-2026");
    await page.getByRole("button", { name: /switch festival/i }).first().click();
    await page.waitForTimeout(600);
    const seen = await page.evaluate(() => {
      const sheet = [...document.querySelectorAll("button")].map(b => b.innerText || "");
      return Object.values(FESTIVALS_REGISTRY).filter(f => f.config.id !== FESTIVAL_CONFIG.id && f.available && !["live", "ended", "tba"].includes(_festivalPhase(f, Date.now()))).map(f => {
        const row = sheet.find(t => t.includes(f.config.name) && t.includes(f.config.dates));
        return { name: f.config.name, home: _landingFestivalState(f, Date.now(), false).label, row };
      }).filter(x => x.row);
    });
    const off = seen.filter(x => !x.row.includes(x.home));
    check(seen.length > 5, `words: only ${seen.length} upcoming festivals read from the switcher`);
    check(!off.length, `words: ${off[0]?.name} is "${off[0]?.home}" at home and "${off[0]?.row.replace(/\s+/g, " ")}" in the switcher (${off.length} differ)`);
    await page.context().close();
  },

  async recap() {
    // The morning after, three saved sets, no photos. One act has no known genre.
    const fid = "lost-lands-2026", now = "2026-09-21T16:00:00Z";
    const probe = await open(fid);
    const ids = await probe.evaluate(() => ARTISTS.filter(a => a.day === 1 && a.start).slice(0, 3).map(a => a.id));
    await probe.context().close();
    const page = await open(fid, { now, storage: { [`${fid}_saved_v1`]: JSON.stringify(ids) } });
    await page.evaluate(ids => ids.forEach(id => { ARTISTS.find(a => a.id === id).genre = "—"; }), ids);
    const go = async tab => { await page.evaluate(t => window._pushNav({ tab: t }), tab); await page.waitForTimeout(500); };
    await go("me"); await go("recap");
    check(/which sets did you see/i.test(await text(page)), "recap: Recap opened from Me went somewhere else, or did not ask which sets you saw");
    await page.goBack(); await page.waitForTimeout(500);
    check(await page.evaluate(() => /tab=me/.test(location.search)), "recap: browser Back from Recap did not return to Me");
    await go("memories");
    const ask = page.locator("[data-mem-mark-sets]");
    check(await ask.count() === 1, "recap: Memories with no photos has no way to mark the sets you saw");
    if (await ask.count()) await ask.click();
    const rows = page.locator("[data-recap-start] section button");
    await rows.first().waitFor({ timeout: 5000 }).catch(() => {});
    check(await rows.count() === 3, `recap: ${await rows.count()} of 3 saved sets offered`);
    for (let i = 0; i < await rows.count(); i++) await rows.nth(i).click();
    check(await rows.count() === 3, "recap: the list left the screen before you were done ticking");
    if (await rows.count()) await page.locator("[data-recap-see]").click();
    await page.waitForTimeout(500);
    const filled = await text(page);
    check(/that was your weekend/i.test(filled) && /sets caught/i.test(filled), "recap: marked sets did not fill the recap");
    check(!/went deep on —|festival was —/i.test(filled), "recap: an unknown genre is reported as \"—\"");
    // Genres that are known read as words, never as an object.
    await page.evaluate(ids => ids.forEach(id => { ARTISTS.find(a => a.id === id).genre = "Dubstep"; }), ids);
    await go("me"); await go("recap");
    await page.getByText("Your Story").first().click().catch(() => {});
    const seen = [];
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(150); seen.push(await text(page)); await page.mouse.click(330, 500); }
    check(seen.some(t => /top genre/i.test(t)) && !seen.some(t => /\[object/i.test(t)), "recap: the story's genre card prints [object Object]");
    check(!page.errors.length, `recap: ${page.errors[0]}`);
    // A festival that never published times: no crash, no "0m on dancefloors".
    await page.evaluate(ids => ids.forEach(id => { const a = ARTISTS.find(x => x.id === id); a.start = ""; a.end = ""; }), ids);
    await go("me"); await go("recap");
    const bare = await text(page);
    check(/sets caught/i.test(bare) && !/\b0m\b/i.test(bare), "recap: sets without times add up to 0m on dancefloors");
    await page.context().close();
    // Between ACL's two weekends: the first weekend's sets have played, the second's have not.
    const acl = await open("acl-2026", { now: "2026-10-05T17:00:00Z" });
    const between = await acl.evaluate(() => {
      const pick = w => ARTISTS.find(a => a.day === 1 && (a.weekend || "") === w);
      const both = ARTISTS.find(a => a.day === 1 && a.weekend !== "W1" && a.weekend !== "W2");
      return { w1: caughtSetsAsk([pick("W1").id]).length, w2: caughtSetsAsk([pick("W2").id]).length, both: caughtSetsAsk([both.id]).length };
    });
    check(between.w1 === 1 && between.both === 1 && between.w2 === 0, `recap: between two weekends the played sets read ${JSON.stringify(between)}`);
    await acl.context().close();
  },

  async search() {
    const page = await open("lost-lands-2026");
    const found = await page.evaluate(async () => {
      const box = document.body.appendChild(document.createElement("div"));
      ReactDOM.createRoot(box).render(React.createElement(SearchModal, { onClose() {}, onSelectArtist() {}, saved: [] }));
      await new Promise(r => setTimeout(r, 300));
      const input = box.querySelector("input"), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const chips = box.innerText;
      set.call(input, "wed"); input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise(r => setTimeout(r, 300));
      const wed = box.innerText, hit = ARTISTS.find(a => a.day === 1).name, miss = ARTISTS.find(a => a.day === 3).name;
      set.call(input, "fri"); input.dispatchEvent(new Event("input", { bubbles: true }));
      await new Promise(r => setTimeout(r, 300));
      const fri = box.innerText;
      box.remove();
      return { chips, wed: wed.includes(hit), wedLabel: /\bWED\b/.test(wed) && !/\bFRI\b/.test(wed), fri: fri.includes(miss) && !fri.includes(hit) };
    });
    check(found.wed && found.wedLabel, "search: \"wed\" does not find Wednesday's acts at Lost Lands");
    check(found.fri, "search: \"fri\" finds Wednesday's acts at Lost Lands");
    check(/Wednesday/.test(found.chips) && !/Kinetic/.test(found.chips), "search: the suggestions are another festival's");
    await page.context().close();
  },

  async spelling() {
    // Search and the Lineup tab, on a festival with set times: EDC bills Tiësto and Above & Beyond.
    const page = await open("edc-lv-2026", { tab: "lineup" });
    const found = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
      const box = document.body.appendChild(document.createElement("div"));
      ReactDOM.createRoot(box).render(React.createElement(SearchModal, { onClose() {}, onSelectArtist() {}, saved: [] }));
      await wait(300);
      const input = box.querySelector("input"), out = {};
      for (const q of ["tiesto", "above and beyond"]) {
        set.call(input, q); input.dispatchEvent(new Event("input", { bubbles: true }));
        await wait(300);
        out[q] = box.innerText;
      }
      box.remove();
      return out;
    });
    check(/Tiësto/i.test(found.tiesto), "spelling: Search does not find Tiësto for \"tiesto\"");
    check(/Above & Beyond/i.test(found["above and beyond"]), "spelling: Search does not find Above & Beyond for \"above and beyond\"");
    await page.locator('button[aria-label*="earch"]').first().click();
    await page.getByPlaceholder("Search artists, stages, genres…").fill("tiesto");
    await page.waitForTimeout(400);
    check(/Tiësto|other day/i.test(await text(page)), "spelling: the Lineup tab does not find Tiësto for \"tiesto\"");
    // A live, clashing, top billed row has three words before its stage: it wraps, the stage is never cut off.
    await page.getByPlaceholder("Search artists, stages, genres…").fill("");
    await page.waitForTimeout(400);
    const cut = await page.evaluate(() => { const m = document.querySelector("[data-set-meta]"); if (!m) return "no row"; m.style.width = "90px"; m.append(" Live · Clash · Top billed · A long stage name"); return m.scrollWidth > m.clientWidth ? "cut off" : ""; });
    check(!cut, `spelling: a lineup row's stage name is ${cut}`);
    await page.context().close();
  },

  async covered() {
    const page = await open("edc-lv-2026", { tab: "lineup" });
    // What is really on top at a button's middle, not what z-index promises.
    const over = sel => page.evaluate(async s => {
      const bad = [];
      for (const b of document.querySelectorAll(s)) {
        b.scrollIntoView({ block: "center" }); await new Promise(r => requestAnimationFrame(r));
        const q = b.getBoundingClientRect(); if (!q.width || !q.height) continue;
        const top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
        if (!top || !(b.contains(top) || top.contains(b))) bad.push(`${(b.getAttribute("aria-label") || b.innerText).trim().slice(0, 30)} is under ${top?.getAttribute("aria-label") || top?.className || top?.tagName}`);
      }
      return bad;
    }, sel);
    await page.evaluate(() => { const box = document.body.appendChild(document.createElement("div")); box.id = "t-pay"; window.__pay = ReactDOM.createRoot(box); window.__pay.render(React.createElement(PlusSheet, { feature: "Set reminders", onClose() {} })); });
    await page.waitForSelector('[role="dialog"][aria-label^="Plursky+"]', { timeout: 10000 });
    await page.waitForTimeout(500);
    const pay = await over('[role="dialog"][aria-label^="Plursky+"] button');
    check(!pay.length, `covered: paywall: ${pay.join("; ")}`);
    await page.evaluate(() => window.__pay.unmount());
    for (const tab of ["home", "lineup", "memories", "me"]) {
      await page.evaluate(t => window._pushNav({ tab: t }), tab);
      await page.waitForTimeout(700);
      const last = await page.evaluate(async () => {
        const sc = [...document.querySelectorAll("*")].filter(e => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 40 && e.clientWidth > 300).sort((a, b) => b.clientHeight - a.clientHeight)[0];
        if (!sc) return [];
        for (let i = 0; i < 12; i++) { sc.scrollTop = sc.scrollHeight; await new Promise(r => setTimeout(r, 60)); }
        const buttons = [...sc.querySelectorAll("button, a[href]")].filter(b => b.getBoundingClientRect().height > 8 && getComputedStyle(b).position !== "fixed" && !b.closest("[inert]"));
        return buttons.slice(-3).flatMap(b => {
          const q = b.getBoundingClientRect(), top = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2);
          return top && (b.contains(top) || top.contains(b)) ? [] : [`"${(b.getAttribute("aria-label") || b.innerText).trim().slice(0, 30)}" is under ${top?.getAttribute("aria-label") || top?.innerText?.slice(0, 20) || "the edge"}`];
        });
      });
      check(!last.length, `covered: the end of ${tab}: ${last.join("; ")}`);
    }
    check(!page.errors.length, `covered: ${page.errors[0]}`);
    await page.context().close();
  },

  async return() {
    const page = await open("lost-lands-2026", { tab: "lineup" });
    const tab = () => page.evaluate(() => document.querySelector('[role="tab"][aria-selected="true"]')?.innerText.replace(/\s+/g, " ").trim());
    await page.click('[role="tab"][aria-label^="SAT"]');
    await page.waitForTimeout(300);
    const before = await tab();
    await page.evaluate(() => window._pushNav({ artist: ARTISTS.find(a => a.day === 4).id }));
    await page.waitForTimeout(600);
    await page.goBack();
    await page.waitForTimeout(600);
    check(/^SAT/.test(before || "") && (await tab()) === before, `return: back from an artist the day is "${await tab()}", not "${before}"`);
    await page.context().close();
  },

  async back() {
    const fid = "edc-lv-2026", settle = p => p.waitForTimeout(500);
    const shown = p => p.evaluate(() => new URLSearchParams(location.search).get("tab") || "home");
    for (const tab of ["artists", "past", "recap"]) {
      const page = await open(fid, { tab });
      await page.locator('button[aria-label="Back"]').first().click(); await settle(page);
      check(await shown(page) === "me", `back: Back on ${tab}, opened from a link, went to "${await shown(page)}"`);
      await page.context().close();
    }
    const page = await open(fid, { tab: "me" });
    const stray = () => page.locator('button[aria-label="Go back"], button[aria-label="Back"]').count();
    const tap = async name => { await page.evaluate(n => [...document.querySelectorAll("button")].find(b => b.innerText.trim() === n).click(), name); await settle(page); };
    await page.evaluate(() => window._pushNav({ tab: "artists" })); await settle(page);
    await tap("Lineup");
    check(await stray() === 0, "back: a tab tap left a back arrow on Lineup");
    await tap("Me");
    await page.evaluate(() => window._pushNav({ tab: "artists" })); await settle(page);
    await page.goBack(); await settle(page); await tap("Lineup");
    check(await stray() === 0, "back: the browser's Back left a back arrow on Lineup");
    await page.context().close();
    const music = await open(fid, { tab: "spotify" });
    await music.locator('[data-music-faces] .vx-tile').first().click(); await settle(music);
    check(/artist=/.test(music.url()), "back: a pick on Music did not open its artist");
    await music.locator('button[aria-label="Back"]').first().click(); await settle(music);
    check(await shown(music) === "spotify", `back: an artist opened from Music went back to "${await shown(music)}"`);
    await music.context().close();
  },

  async targets() {
    // DESIGN.md, section 1. The stage chart and the A to Z strip are its two exceptions.
    for (const [tab, exact] of [["artist", '[data-artist-link],[data-artist-hero-label="back"]'], ["map", '[data-realmap-style-switch] button,input[placeholder^="Search stages"]'], ["memories", "button"], ["me", ".duo-seg>button"], ["lineup", ".duo-chip"]]) {
      const page = await open("edc-lv-2026", tab === "artist" ? {} : { tab });
      if (tab === "artist") await page.evaluate(() => window._pushNav && location.assign("?f=edc-lv-2026&artist=k1"));
      await page.waitForSelector(exact, { timeout: 60000 }); await page.waitForTimeout(800);
      const { small, short, seen } = await page.evaluate(exact => {
        const small = [], short = []; let seen = 0;
        const controls = [...document.querySelectorAll("button,a[href],input,[role=tab],[role=switch]")].filter(e => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().width > 1);
        for (const e of new Set([...document.querySelectorAll(exact), ...controls.slice(0, 60)])) {
          if (e.closest("[data-lineup-overview]")) continue;
          e.scrollIntoView({ block: "center", inline: "center" });
          const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
          const own = (dx, dy) => { const h = document.elementFromPoint(x + dx, y + dy); return !!h && (h === e || e.contains(h)); };
          if (!own(0, 0)) continue;
          seen++;
          const takes = n => [-n, n].every(d => own(0, d) && own(d, 0)), name = (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.tagName).trim().slice(0, 30);
          if (!takes(13)) small.push(name); else if (e.matches(exact) && !takes(20)) short.push(name);
        }
        return { small, short, seen };
      }, exact);
      check(seen > 0, `targets: nothing to tap was found on ${tab}`);
      check(!small.length, `targets: under 28px on ${tab}: ${small.join(", ")}`);
      check(!short.length, `targets: under 44px on ${tab}: ${short.join(", ")}`);
      await page.context().close();
    }
  },

  async taps() {
    const fid = "edc-lv-2026", said = p => p.evaluate(() => [...document.querySelectorAll('[role="status"]')].map(e => e.innerText).join(" "));
    const page = await open(fid, { tab: "map", storage: { plursky_use_realmap: "0" } });
    const more = page.getByRole("button", { name: "More options" });
    await more.waitFor();
    const reach = await more.evaluate(b => { const r = b.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return [-20, 20].every(d => b === document.elementFromPoint(x, y + d) && b === document.elementFromPoint(x + d, y)); });
    check(reach, "taps: the map's More button takes less than a 40px fingertip");
    await more.click();
    check(await page.getByText("Rideshare").count() === 1, "taps: More options did not open");
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    check(await page.getByText("Rideshare").count() === 0, "taps: Escape left the map menu open");
    // A sheet over a sheet: Escape takes the top one only.
    const sheet = name => page.getByRole("dialog", { name, exact: true }).count();
    await page.getByRole("button", { name: "Map layers" }).click();
    await page.getByRole("button", { name: /offline/i }).first().click();
    await page.getByRole("dialog", { name: "Offline map" }).getByRole("button", { name: "SAVE", exact: true }).first().click();
    await page.getByRole("dialog", { name: "Plursky+" }).waitFor();
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    check(await sheet("Plursky+") === 0, "taps: Escape left the Plursky+ sheet open");
    check(await sheet("Offline map") === 1, "taps: Escape on the Plursky+ sheet closed the sheet under it too");
    await page.keyboard.press("Escape"); await page.waitForTimeout(200);
    check(await sheet("Offline map") === 0, "taps: Escape left the offline map sheet open");
    await page.evaluate(() => { Object.defineProperty(window, "Notification", { value: undefined, configurable: true }); });
    await page.getByRole("button", { name: "Map layers" }).click();
    await page.getByRole("button", { name: "Reminders" }).click(); await page.waitForTimeout(200);
    check(/reminders are in Me/i.test(await said(page)), "taps: the map's Reminders switch did nothing and did not say why");
    await page.context().close();
    // A closed share sheet is a no, not a download; a download says so.
    const art = await open(fid);
    const r = await art.evaluate(async () => {
      const c = document.createElement("canvas"); c.width = c.height = 4;
      const blob = await new Promise(res => c.toBlob(res));
      let saved = 0; HTMLAnchorElement.prototype.click = function () { if (this.download) saved++; };
      navigator.canShare = () => true;
      navigator.share = async () => { throw new DOMException("closed", "AbortError"); };
      window._renderFestivalPassport = async () => c;
      const shared = await window._shareFestivalPassport({ saved: [] });
      const afterClose = saved;
      navigator.canShare = () => false;
      await _shareBlobAsImage(blob, { filename: "x.png", title: "x" });
      return { shared, afterClose, saved };
    });
    await art.waitForTimeout(200);
    check(r.shared === false && r.afterClose === 0, `taps: closing the share sheet still saved a file ${JSON.stringify(r)}`);
    check(r.saved === 1 && /saved to your downloads/i.test(await said(art)), "taps: a download gave no sign of itself");
    // The same in the iPhone app: a closed sheet opened a second one.
    const again = await art.evaluate(async () => {
      let web = 0; navigator.canShare = () => true; navigator.share = async () => { web++; };
      const was = window.Capacitor;
      window.Capacitor = { isNativePlatform: () => true, Plugins: { Share: { share: async () => { throw new Error("Share canceled"); } } } };
      await window._shareCrewCollage({ crewNames: ["Sam"], avatars: [], crewArtistIds: [], overlapIds: [] });
      await exportSavedSetsICS([ARTISTS[0].id]);
      window.Capacitor = was; return web;
    });
    check(again === 0, `taps: closing the iPhone share sheet opened ${again} more`);
    // The live card is inverted: its words must read on it, in both modes.
    await art.context().close();
    for (const mode of ["dark", "light"]) {
      const me = await open(fid, { tab: "me", storage: { "plursky.appearance": mode, plursky_display_name: "Sam" } });
      await me.getByRole("button", { name: "Go live" }).click(); await me.waitForTimeout(500);
      const low = await me.evaluate(() => {
        const lum = c => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
        const label = [...document.querySelectorAll(".duo-label")].find(e => /current stage/i.test(e.textContent));
        const card = label.parentElement.parentElement, bg = lum(getComputedStyle(card).backgroundColor);
        return [label, ...card.querySelectorAll(".duo-headline, .duo-body-s")].map(e => { const f = lum(getComputedStyle(e).color); return (Math.max(f, bg) + .05) / (Math.min(f, bg) + .05); }).filter(x => x < 4.5).length;
      });
      check(low === 0, `taps: ${low} lines on the live card are hard to read in ${mode}`);
      await me.context().close();
    }
  },

  async live() {
    // The lineup opens scrolled to now, which folds its header.
    const saved = await (async () => { const p = await open("edc-lv-2026"); const id = await p.evaluate(() => ARTISTS.find(a => a.day === 1 && a.start).id); await p.context().close(); return id; })();
    const page = await open("edc-lv-2026", { tab: "lineup", now: "2026-05-16T05:00:00Z", storage: { "edc-lv-2026_saved_v1": JSON.stringify([saved]) } });
    const folded = await page.waitForSelector('[data-lineup-compact][data-collapsed="1"]', { timeout: 15000 }).catch(() => null);
    check(folded, "live: the lineup no longer opens at the current hour on a live night");
    await page.click('[data-mini-show="saved"]', { timeout: 5000 });
    await page.waitForTimeout(500);
    const reach = await page.evaluate(() => { const b = document.querySelector("[data-share-lineup]"), r = b?.getBoundingClientRect(); return !!r?.height && b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); });
    check(reach, "live: My plan on a live night leaves Share under the list");
    await page.context().close();
  },

  async grid() {
    const page = await open("lost-lands-2026", { tab: "lineup", storage: { plursky_lineup_view: "grid" } });
    await page.waitForSelector("[data-grid-scroll] [data-stage-head]", { timeout: 15000 });
    await page.waitForTimeout(500);
    const g = await page.evaluate(() => {
      const box = document.querySelector("[data-grid-scroll]"), y = e => e.getBoundingClientRect();
      const head = box.querySelector("[data-stage-head]"), at = { hour: y(box.querySelector("[data-grid-hour]")).top, head: y(head).bottom };
      box.scrollTop = 300;
      return new Promise(r => setTimeout(() => r({ ...at, stuck: Math.abs(y(head).bottom - at.head) < 3, scrolled: box.scrollTop > 200 }), 200));
    });
    check(g.hour >= g.head - 1, `grid: the first hour (${g.hour}) is under the stage names (${g.head})`);
    check(g.scrolled && g.stuck, "grid: the stage names scroll away");
    await page.context().close();
  },

  async satellite() {
    const page = await open("edc-lv-2026", { storage: { plursky_real_map_style: "stylized" } });
    // A stand-in map: what matters is that the button reaches it, before it has loaded.
    const styles = await page.evaluate(async () => {
      const seen = [], any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === "then" ? undefined : any), apply: () => any, construct: () => any });
      window.maplibregl = new Proxy({}, { get: (t, k) => (k === "then" ? undefined : k === "Map" ? function () { return new Proxy({}, { get: (m, f) => (f === "then" ? undefined : f === "setStyle" ? s => { seen.push(1); } : f === "loaded" || f === "isStyleLoaded" ? () => false : f === "on" || f === "once" ? () => {} : any) }); } : any) });
      const box = document.body.appendChild(document.createElement("div")); box.style.cssText = "position:fixed;inset:0;z-index:9999";
      ReactDOM.createRoot(box).render(React.createElement(RealMap, { avatar: { x: 50, y: 50 }, stages: STAGES }));
      await new Promise(r => setTimeout(r, 900));
      const buttons = [...box.querySelectorAll("[data-realmap-style-switch] button")];
      for (const b of [...buttons, buttons[0]]) { b?.click(); await new Promise(r => setTimeout(r, 200)); }
      return { buttons: buttons.length, seen: seen.length };
    });
    check(styles.buttons >= 2 && styles.seen >= 2, `satellite: ${styles.buttons} style buttons, ${styles.seen} style changes reached the map`);
    await page.context().close();
  },
};

try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const only = process.argv.slice(2);
  await Promise.all(Object.entries(CASES).filter(([k]) => !only.length || only.includes(k)).map(([k, run]) => run().catch(e => check(false, `${k}: ${e.message.split("\n")[0]}`))));
} finally { await browser?.close(); server.kill(); }
if (failed) { console.error(`✗ past breakages: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ past breakages: ${checks} checks`);
