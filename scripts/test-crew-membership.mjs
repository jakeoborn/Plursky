#!/usr/bin/env node
// A crew lasts from Join until Leave. Joining used to live inside the crew card
// on Me, so opening another tab dropped the crew, and the card came back asking
// to start one. And Leave did not leave: the 25 s timer kept posting this
// person's name and saved sets, because supabase-js sends a broadcast over plain
// HTTP once its channel is closed.
//
//   node scripts/test-crew-membership.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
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
      plursky_display_name: "Bo", user_name: "Bo", plursky_group_code: "CREW12" })) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    // The 25 s timer, on a clock the test can wait for.
    const every = window.setInterval;
    window.setInterval = (fn, ms, ...a) => every(fn, ms === 25000 ? 200 : ms, ...a);
    window.__sent = []; window.__open = new Set(); window.__hear = {};
    let real;
    Object.defineProperty(window, "supabase", { configurable: true, set(v) { real = v; }, get() {
      return real && { ...real, createClient: (...a) => {
        const c = real.createClient(...a);
        c.channel = (name) => {
          const ch = { name, on(type, f, cb) { if (/^(group-|crew-CREW12:)/.test(name)) (window.__hear[f.event] ||= []).push(cb); return ch; },
            subscribe(cb) { window.__open.add(name); if (cb) setTimeout(() => cb("SUBSCRIBED"), 0); return ch; },
            send(m) { if (name.startsWith("group-")) window.__sent.push(m); }, track: async () => {}, unsubscribe() { window.__open.delete(name); }, presenceState: () => ({}) };
          return ch;
        };
        c.removeChannel = ch => { window.__open.delete(ch.name); };
        return c;
      } };
    } });
  });
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  const go = async tab => { await page.goto(`http://127.0.0.1:${port}/index.html?f=edc-lv-2026&tab=${tab}`, { waitUntil: "domcontentloaded" }); await page.locator(".ps-tab").first().waitFor({ timeout: 30000 }); await page.waitForTimeout(700); };
  const tab = async name => { await page.locator(".ps-tab:visible", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().click(); await page.waitForTimeout(500); };
  const inCrew = () => page.evaluate(() => window.__open.has("group-CREW12"));
  const hear = (event, payload) => page.evaluate(([e, p]) => (window.__hear[e] || []).forEach(cb => cb({ payload: p })), [event, payload]);

  // The map's invite row opens the crew card on Me.
  await go("map");
  assert.equal(await page.getByText(/ping code/i).count(), 0, "no ping codes on the map");
  await page.getByRole("button", { name: "More options" }).first().click();
  assert.equal(await page.getByText(/ping code/i).count(), 0, "no ping codes in the map's menu");
  await page.locator("[data-map-invite]").click();
  const start = page.getByRole("button", { name: /START CREW/ });
  await start.waitFor({ timeout: 8000 });
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  assert.equal(await inCrew(), false, "opening the card joins nothing");
  assert.equal(await page.getByText(/friend code/i).count(), 0, "no friend code on Me");

  await start.click();
  await page.waitForTimeout(400);
  assert.equal(await inCrew(), true, "Start joins the crew");
  await hear("lineup", { pid: "p_ana", name: "Ana", artistIds: [] });
  await page.getByText("2 IN CREW").waitFor({ timeout: 4000 });

  // Every control on the crew card takes a whole fingertip, and Share and
  // Leave read on its inverted ground (they were ink on ink).
  const crewCard = page.getByText("CREW CODE").locator("xpath=ancestor::div[2]");
  const card = await crewCard.evaluate(c => {
    const lum = v => { const [r, g, b] = v.match(/[\d.]+/g).slice(0, 3).map(x => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
    const bg = getComputedStyle(c).backgroundColor, own = e => { const b = getComputedStyle(e).backgroundColor; return /, 0\)$|transparent/.test(b) ? bg : b; };
    return [...c.querySelectorAll("button")].map(b => { const a = lum(getComputedStyle(b).color), g = lum(own(b)); return { name: b.getAttribute("aria-label") || b.innerText, h: b.getBoundingClientRect().height, contrast: (Math.max(a, g) + .05) / (Math.min(a, g) + .05) }; });
  });
  assert.deepEqual(card.filter(b => b.h < 44 || b.contrast < 4.5), [], "a crew button is small or hard to read");
  // Another tab, then back.
  await tab("Lineup");
  assert.equal(await inCrew(), true, "opening the Lineup does not leave the crew");
  // Each set says who in the crew saved it, and stops when they un-save it.
  const act = await page.evaluate(() => ARTISTS.find(a => [...document.querySelectorAll("[data-set-name]")].some(e => e.textContent === a.name)).id);
  await hear("lineup", { pid: "p_ana", name: "Ana", artistIds: [act] });
  await hear("lineup", { pid: "p_max", name: "Max", artistIds: [act] });
  await page.locator(`[data-crew-saved="${act}"]`).filter({ hasText: "Ana and Max saved this" }).waitFor({ timeout: 4000 });
  if (process.env.SHOT) { await page.locator(`[data-crew-saved="${act}"]`).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await page.screenshot({ path: process.env.SHOT.replace(".png", "-lineup.png") }); }
  await hear("left", { pid: "p_max" });
  await page.locator(`[data-crew-saved="${act}"]`).filter({ hasText: /^Ana saved this$/ }).waitFor({ timeout: 4000 });
  await tab("Me");
  await page.getByText("2 IN CREW").waitFor({ timeout: 4000 });

  // A new save reaches the crew from any tab, and so does a reload.
  await page.evaluate(() => { const id = ARTISTS[0].id; localStorage.setItem("edc-lv-2026_saved_v1", JSON.stringify([id])); });
  await go("lineup");
  assert.equal(await inCrew(), true, "a reload picks the crew up again");
  const sent = await page.evaluate(() => window.__sent.filter(m => m.event === "lineup").at(-1)?.payload);
  assert.ok(sent?.name === "Bo" && Array.isArray(sent.artistIds), "the crew hears this person after a reload");

  // Someone else leaves; then I do.
  await tab("Me");
  await hear("lineup", { pid: "p_ana", name: "Ana", artistIds: [] });
  await page.getByText("2 IN CREW").waitFor({ timeout: 4000 });
  await hear("left", { pid: "p_ana" });
  await page.getByText("1 IN CREW").waitFor({ timeout: 4000 });
  // Leave clears the crew: the stage share, and find-me cards sent or waiting.
  const now = await page.evaluate(() => {
    const at = Date.now(), b = ts => `[BEACON edc-lv-2026 kinetic ${ts}]`;
    window.__posted = [];
    window._sbCrewInsertRaw = async (code, pid, name, body) => { window.__posted.push({ code, body }); return { error: null }; };
    localStorage.setItem("plursky_share_state", JSON.stringify({ active: true, includeStage: true, stageOnly: 2, expiresAt: at + 3600e3 }));
    sbPresenceJoin({ name: "Bo", stageId: "kinetic" });
    sbBeaconNote("CREW12", b(at - 60e3)); sbBeaconNote("CREW12", b(at));
    sbOutboxAdd({ type: "crew_msg", code: "CREW12", pid: "p_me", name: "Bo", body: b(at) });
    sbOutboxAdd({ type: "crew_msg", code: "CREW12", pid: "p_me", name: "Bo", body: "see you at the gate" });
    return at;
  });
  await page.waitForTimeout(200);
  assert.ok(await page.evaluate(() => [...window.__open].some(n => n.startsWith("crew-CREW12:"))), "the stage share is on");
  await page.getByRole("button", { name: "LEAVE", exact: true }).click();
  await page.waitForTimeout(300);
  assert.equal(await inCrew(), false, "Leave closes the crew's channel");
  assert.equal(await page.evaluate(() => window.__sent.at(-1).event), "left", "Leave tells the crew");
  const left = await page.evaluate(() => ({ open: [...window.__open].filter(n => /CREW12/.test(n)), share: _crewShareActive(), to: sbCrewSendCode(), posted: window.__posted.map(p => p.body), waiting: sbOutboxList().map(e => e.body) }));
  assert.deepEqual([left.open, left.share, left.to], [[], false, ""], "no share is left running, and nothing can be sent to that crew");
  assert.ok(left.posted.includes(`[BEACON edc-lv-2026 kinetic ${now - 60e3 - 15 * 60e3}]`), `the find-me that went out is ended (${left.posted})`);
  assert.ok(![...left.posted, ...left.waiting].some(x => x.includes(`${now}]`) || x.includes(`${now - 15 * 60e3}]`)), "the waiting find-me never goes");
  assert.ok([...left.posted, ...left.waiting].includes("see you at the gate"), "a written message is kept");
  // Everyone who reads the thread sees it ended, whichever row came first.
  assert.deepEqual(await page.evaluate(at => {
    const row = (id, ts, pid = "p_bo") => ({ id, sender_pid: pid, body: `[BEACON edc-lv-2026 kinetic ${ts}]`, created_at: new Date(at + id * 1000).toISOString() });
    const e = beaconsEnded([row(2, at - 15 * 60e3), row(1, at), row(3, at, "p_ana")]);
    return [[...e.at.keys()], [...e.rows]];
  }, now), [[1], [2]], "only that person's find-me ends, and the ending row is not shown");
  const after = await page.evaluate(() => window.__sent.length);
  await page.waitForTimeout(3200);   // past every repeat and many timer ticks
  assert.equal(await page.evaluate(() => window.__sent.length), after, "nothing is sent after Leave");
  await page.getByRole("button", { name: /START CREW/ }).click();
  assert.equal(await page.evaluate(() => sbCrewSendCode()), "CREW12", "coming back turns sending on again");
  assert.equal(await page.evaluate(() => _crewShareActive()), false, "but not the stage share");
  const ending = `[BEACON edc-lv-2026 kinetic ${now - 15 * 60e3 - 7}]`;
  await page.evaluate(body => { window.__posted = []; window._sbCrewInsertRaw = async () => ({ error: { message: "Failed to fetch" } }); sbOutboxAdd({ type: "crew_msg", code: "CREW12", pid: "p_me", name: "Bo", body }); }, ending);
  await page.getByRole("button", { name: "LEAVE", exact: true }).click();
  assert.ok(await page.evaluate(b => sbOutboxList().some(e => e.body === b), ending), "an ending still waiting is kept on the next Leave");
  await go("me");
  assert.equal(await inCrew(), false, "a reload does not rejoin a crew you left");
  // The "crew gathered" banner lies over the top of the map. The map's own
  // buttons wait below it, and a crewmate's chat names the stage they share.
  await page.getByRole("button", { name: /Crew Mode/ }).click();
  await page.getByRole("button", { name: /START CREW/ }).click();
  await go("map");
  await page.evaluate(() => { localStorage.setItem("plursky_share_state", JSON.stringify({ active: true, includeStage: true, stageOnly: 2, expiresAt: Date.now() + 3600e3 })); sbPresenceJoin({ name: "Bo", stageId: "kinetic" }); });
  for (const [pid, name] of [["p_ana", "Ana"], ["p_max", "Max"]]) await hear("loc", { pid, name, fid: "edc-lv-2026", stageId: "kinetic", color: "#30D158", ts: Date.now() });
  await page.getByText("CREW GATHERED").waitFor({ timeout: 8000 });
  assert.ok(await page.getByRole("button", { name: "Show me on the map" }).evaluate(b => { const r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }), "the crew banner covers the map's locate button");
  await page.getByRole("button", { name: "Chat with Ana" }).first().click();
  await page.getByText(/Kinetic Field · just now/i).waitFor({ timeout: 4000 });
  await page.getByTitle("Meet here").click();
  await page.locator(".duo-headline", { hasText: /^Kinetic Field$/ }).first().waitFor({ timeout: 4000 }); // was "Pinned spot"
  assert.deepEqual(errors, [], "no page errors");
  console.log("ok: a crew lasts from Join until Leave, and Leave stops the sharing");
} finally { await browser?.close(); server.kill(); }
