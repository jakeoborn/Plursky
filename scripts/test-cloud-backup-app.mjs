#!/usr/bin/env node
// The cloud backup in the real app, against an in-page user_data row: a new
// browser gets the account's saves next to one tapped before they arrived, an
// un-save sticks, and a settled app stops writing.
//   node scripts/test-cloud-backup-app.mjs
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), FID = "edc-lv-2026";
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
  await ctx.addInitScript((fid) => {
    for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: fid, active_festival_explicit: "1", cloud_nudge_seen: "1", user_name: "Bo", plursky_display_name: "Bo" })) if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    window.__hold = new Promise(r => { window.__release = r; });
    let real;
    Object.defineProperty(window, "supabase", { configurable: true, set(v) { real = v; }, get() {
      return real && { ...real, createClient: (...a) => {
        const c = real.createClient(...a), user = { get id() { return localStorage.getItem("__uid") || "u1"; }, email: "bo@example.com" }, at = () => user.id === "u1" ? "__row" : "__row_" + user.id;
        c.auth.getUser = async () => ({ data: { user }, error: null });
        c.auth.getSession = async () => ({ data: { session: { user, access_token: "t" } }, error: null });
        const from = c.from.bind(c);
        c.from = (t) => {
          if (t !== "user_data") return from(t);
          const q = { select: () => q, eq: () => q,
            maybeSingle: async () => { await window.__hold; return { data: JSON.parse(localStorage.getItem(at())), error: null }; },
            insert: async (row) => { localStorage.setItem(at(), JSON.stringify(row)); return { error: null }; },
            update: (row) => { const u = { eq: () => u, is: () => u, select: async () => { localStorage.setItem(at(), JSON.stringify(row)); window.__writes = (window.__writes || 0) + 1; return { data: [{}], error: null }; } }; return u; } };
          return q;
        };
        return c;
      } };
    } });
  }, FID);
  const page = await ctx.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
  const row = () => page.evaluate(() => JSON.parse(localStorage.getItem("__row")));
  const mine = () => page.evaluate(fid => JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]"), FID);
  const until = (f, arg) => page.waitForFunction(f, arg, { timeout: 15000 });
  await page.goto(`http://127.0.0.1:${port}/index.html?f=${FID}&tab=lineup`, { waitUntil: "domcontentloaded" });
  await until(() => window.FESTIVAL_CONFIG && Array.isArray(window.ARTISTS) && window.ARTISTS.length > 5 && document.querySelector('#root button'));
  // Tapped while the account's row is still on its way.
  const star = page.locator('button[aria-label^="Save "]').first(); await star.waitFor({ timeout: 15000 });
  const name = (await star.getAttribute("aria-label")).slice(5); await star.click();
  await until(fid => JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]").length === 1, FID);
  const [tapped] = await mine();
  // The account already has three saves, from an app that kept one flat list.
  const ids = (await page.evaluate(() => window.ARTISTS.map(a => a.id))).filter(id => id !== tapped).slice(0, 3);
  await page.evaluate(a => { localStorage.setItem("__row", JSON.stringify({ user_id: "u1", artist_ids: a, notes: { [a[0]]: "front left" }, meta: {}, updated_at: "2026-12-01T00:00:00+00:00" })); window.__release(); }, ids);
  await until(([fid, n]) => JSON.parse(localStorage.getItem("__row")).meta.saved_by_festival?.[fid]?.length === n, [FID, 4]);
  assert.deepEqual((await mine()).sort(), [...ids, tapped].sort(), "the account's saves arrive, and the tap stays");
  assert.equal((await row()).notes[ids[0]], "front left");

  await page.getByRole("button", { name: `Unsave ${name}`, exact: true }).first().click();
  await until(([fid, id]) => !JSON.parse(localStorage.getItem("__row")).meta.saved_by_festival[fid].includes(id), [FID, tapped]);
  await page.reload({ waitUntil: "domcontentloaded" });
  await until(() => window.ARTISTS?.length > 5); await page.evaluate(() => window.__release()); await page.waitForTimeout(4000);
  assert.deepEqual((await mine()).sort(), [...ids].sort(), "an un-save sticks after a reload");
  const quiet = await page.evaluate(() => window.__writes || 0); await page.waitForTimeout(4000);
  assert.ok(await page.evaluate(() => window.__writes || 0) <= quiet, "and the app goes quiet, with no push loop");

  // Someone else signs in on the same browser, with no reload of their own.
  const as = async (uid) => {
    const shown = page.waitForEvent("load"); // the app starts the page again itself
    await page.evaluate(u => { localStorage.setItem("__uid", u); window.sbMergeCloud({ id: u }); }, uid);
    await shown; await until(() => window.ARTISTS?.length > 5); await page.evaluate(() => window.__release());
  };
  const first = await row(); await as("u2");
  await until(() => localStorage.getItem("__row_u2"));
  assert.deepEqual(await mine(), [], "the second account starts with no saves");
  const theirs = await page.evaluate(() => JSON.parse(localStorage.getItem("__row_u2")));
  assert.deepEqual([theirs.artist_ids, theirs.notes, Object.values(theirs.meta.saved_by_festival).flat()], [[], {}, []], "and backs up none of the first one's");
  assert.equal(await page.locator('button[aria-label^="Unsave "]').count(), 0, "nor sees them on screen");
  assert.deepEqual(await row(), first, "the first account's backup is untouched");
  await as("u1"); await until(([fid, n]) => JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]").length === n, [FID, 3]);
  assert.deepEqual((await mine()).sort(), [...ids].sort(), "and its saves are back when it signs in again");

  // Back from Spotify: kept only for the account that set out to connect it.
  let asked = 0; await ctx.route(/accounts\.spotify\.com/, r => { asked++; return r.fulfill({ json: { access_token: "T", refresh_token: "R", expires_in: 3600 } }); });
  await ctx.route(/api\.spotify\.com/, r => r.fulfill({ json: { id: "S" } }));
  const back = async (starter) => {
    await page.evaluate(o => { sessionStorage.setItem("spotify_pkce_owner", o); sessionStorage.setItem("spotify_pkce_verifier", "v"); localStorage.removeItem("spotify_token"); }, starter);
    await page.goto(`http://127.0.0.1:${port}/callback.html?code=c`); await page.waitForFunction(() => /CONNECTED/.test(document.getElementById("label").textContent));
    return [asked, await page.evaluate(() => localStorage.getItem("spotify_token"))];
  };
  assert.deepEqual(await back('"u2"'), [0, null], "Spotify connected by the last account is not given to this one");
  assert.deepEqual(await back('"u1"'), [1, "T"], "and the person who asked for it gets it");
  assert.deepEqual(errors, [], "no page errors");
  console.log("ok: cloud backup in the app");
} finally { await browser?.close(); server.kill(); }
