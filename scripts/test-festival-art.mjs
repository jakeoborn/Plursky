#!/usr/bin/env node
// Item 6 (Oct 16 spec): festival list rows carry official art and a state chip.
//   Ledger (data/festival-art.js): every entry is complete (official source
//   page, retrieval date, licence note, credit), its 168x168 webp tile exists,
//   is tracked in the SW precache and fits the file budget; no tile is map art,
//   and FestivalThumb reads art only through the ledger.
//   Coverage: every festival live or starting within 90 days of the pinned
//   date has a tile, or a named fallback reason.
//   Rendered (Find a festival, Sat Oct 17 2026, 390, 320 and 1280, Dark and
//   Light): every festival to come has a picture that loads, a whole name on
//   at most two lines (three at 320), a date, and a "going" button of at least 44 px; no
//   sideways pan. The state chips that were here went with the old list.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

const TILE_BUDGET = 16 * 1024, TOTAL_BUDGET = 570 * 1024;   // 83 tiles at ~6.7 KB (2026-12-29: Jackpot and EDC Thailand 2027 joined, and photos replaced flat key art; was 540 KiB for 80. 2026-12-13: five 2027 editions got Commons or 2026 art; was 492 KiB for 75, 484 for 72, 432 for 55)
// Every listed festival carries art (Jake 2026-10-18: "a visual based app,
// lots of photos"). A festival allowed the tinted letter tile goes here, with
// why.
const FALLBACK = {   // 2026-12-18: FVDED and EDC Orlando 2027 got festival-site art on Jake's pick
  "crssd-spring-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "breakaway-tampa-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "rolling-loud-florida-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "glastonbury-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "lollapalooza-berlin-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "let-it-roll-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "elements-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "ultra-japan-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
  "seismic-2027": "added 2026-12-31 from the festival's own site; no licensed photo picked yet",
};
// Sat Oct 17, 4 pm ET: III Points is live.
const AT = "2026-10-17T20:00:00Z";

// ── Ledger ──────────────────────────────────────────────────────────────
const win = {};
vm.runInNewContext(readFileSync(join(ROOT, "data/festival-art.js"), "utf8"), { window: win });
const ART = win.PLURSKY_FESTIVAL_ART || {};
const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
const webpSize = (buf) => {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  return null;
};
let total = 0;
const ids = Object.keys(ART);
check(ids.length >= 8, `ledger has entries (${ids.length})`);
for (const id of ids) {
  const r = ART[id];
  for (const k of ["tile", "sourcePage", "credit", "retrieved", "license", "kind"])
    check(typeof r[k] === "string" && r[k].length > 0, `${id}: ${k} is recorded`);
  check(/^https:\/\//.test(r.sourcePage || ""), `${id}: sourcePage is an https URL`);
  check(r.assetUrl === null || /^https:\/\//.test(r.assetUrl || ""), `${id}: assetUrl is https or explicitly null`);
  check(/^\d{4}-\d{2}-\d{2}$/.test(r.retrieved || ""), `${id}: retrieval date is YYYY-MM-DD`);
  check(["photo", "key-art", "logo"].includes(r.kind), `${id}: kind is photo / key-art / logo (${r.kind})`);
  check(!/map/i.test(r.tile || "") && !/map/i.test(r.card || ""), `${id}: no map art in the tile or card`);
  check(r.tile === `festival-art/tiles/${id}.webp`, `${id}: tile path is festival-art/tiles/${id}.webp`);
  const f = join(ROOT, r.tile || "-");
  if (!existsSync(f)) { check(false, `${id}: tile file exists`); continue; }
  const sz = statSync(f).size; total += sz;
  const dim = webpSize(readFileSync(f));
  check(dim && dim.w === 168 && dim.h === 168 && r.width === 168 && r.height === 168, `${id}: tile is 168x168 webp (${dim?.w}x${dim?.h})`);
  check(sz <= TILE_BUDGET, `${id}: tile within ${TILE_BUDGET} B (${sz})`);
  check(sw.includes(`'./${r.tile}'`), `${id}: tile is in the SW precache`);
  if (r.card) check(existsSync(join(ROOT, r.card)) && sw.includes(`'./${r.card}'`), `${id}: card file exists and is precached`);
  // A Commons photo is shown with its credit: author, licence deed, changes.
  if (/commons\.wikimedia\.org/.test(r.sourcePage || "")) {
    check(typeof r.author === "string" && r.author.length > 0 && r.author.length <= 40, `${id}: Commons photo names its author`);
    check(/^CC(0-1\.0|-BY(-SA)?-\d\.\d)$/.test(r.licenseId || ""), `${id}: Commons photo has a licence id (${r.licenseId})`);
    check(/^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//.test(r.licenseUrl || ""), `${id}: Commons photo links its licence deed`);
    check(typeof r.changes === "string" && r.changes.length > 0, `${id}: Commons photo states its changes`);
  }
}
for (const id of Object.keys(FALLBACK)) check(!ART[id], `${id}: a fallback festival has no ledger art (${FALLBACK[id]})`);
check(total <= TOTAL_BUDGET, `all tiles within ${TOTAL_BUDGET} B (${total})`);
// One door: FestivalThumb resolves art only through the ledger.
const chrome = readFileSync(join(ROOT, "chrome.jsx"), "utf8");
const thumb = chrome.slice(chrome.indexOf("function FestivalThumb("), chrome.indexOf("\n}\n", chrome.indexOf("function FestivalThumb(")));
check(thumb.length > 100 && /festivalArtFor\(/.test(thumb), "FestivalThumb reads art through festivalArtFor (the ledger)");
check(!/mapImage|festival-art\/[a-z]/.test(thumb), "FestivalThumb names no map image and no art path of its own");

// ── Rendered ────────────────────────────────────────────────────────────
const reservePort = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(e => e ? rej(e) : res(a.port)); }); });
const PORT = await reservePort();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  for (const mode of ["dark", "light"]) for (const w of [390, 320, 1280]) {
    const tag = `${mode} ${w}`;
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: w, height: 900 } });
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date(AT) });
    await ctx.addInitScript((mode) => {
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("user_name", "Test");
      localStorage.setItem("plursky.appearance", mode);
    }, mode);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?tab=find`, { waitUntil: "domcontentloaded" });
    const ok = await page.waitForSelector("[data-landing-row]", { timeout: 60000 }).then(() => true, () => false);
    check(ok, `${tag}: Find lists festivals`);
    const unnamed = await page.evaluate(() => (typeof festivalPhotoCredits === "function" ? festivalPhotoCredits() : [{ id: "no festivalPhotoCredits" }]).filter(c => !c.name || c.name === c.id).map(c => c.id));
    check(unnamed.length === 0, `${tag}: every Photo credits row names its festival (unnamed: ${unnamed.join(", ")})`);
    if (!ok) { await ctx.close(); continue; }
    await page.clock.runFor(1200); await page.waitForTimeout(600);
    // Measure the face users get: the app's faces are bundled (font-display:
    // swap), and a line count taken while the runner's wider fallback still
    // shows is a count of the wrong font (CI read 3 lines where the app's face
    // sets 2). Read the name's own first family and wait for it.
    const face = await page.evaluate(async () => {
      await document.fonts.ready;
      const n = document.querySelector("[data-landing-row] .vx-text b");
      const cs = n && getComputedStyle(n);
      const fam = cs ? cs.fontFamily.split(",")[0].trim().replace(/^["']|["']$/g, "") : "";
      return { fam, loaded: !!fam && document.fonts.check(`${cs.fontWeight} ${cs.fontSize} "${fam}"`) };
    });
    check(face.loaded, `${tag}: the names' face (${face.fam}) is loaded before the rows are measured`);
    await page.clock.runFor(400); await page.waitForTimeout(300);
    // Pictures load as they come near: walk the list once.
    await page.evaluate(() => document.querySelectorAll("[data-landing-row] img").forEach(i => { i.loading = "eager"; }));
    await page.waitForFunction(() => [...document.querySelectorAll("[data-landing-row] img")].every(i => i.complete && i.naturalWidth > 0), null, { timeout: 40000 }).catch(() => {});
    const res = await page.evaluate(() => ({
      hscroll: document.documentElement.scrollWidth > innerWidth,
      rows: [...document.querySelectorAll("[data-landing-row]")].map(row => {
        const id = row.getAttribute("data-landing-row"), img = row.querySelector("img"), name = row.querySelector(".vx-text b"), m = row.querySelector("[data-home-mark]").getBoundingClientRect(), tile = row.getBoundingClientRect(), text = row.querySelector(".vx-text").getBoundingClientRect();
        return { id, imgOk: img.complete && img.naturalWidth > 0, src: img.getAttribute("src"), when: row.querySelector(".vx-text b+span")?.textContent || "",
          whole: name.scrollWidth <= name.clientWidth + 1 && text.top >= tile.top && text.bottom <= tile.bottom + 1, lines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)),
          mark: Math.min(m.width, m.height), hasLedger: !!window.PLURSKY_FESTIVAL_ART?.[id] };
      }) }));
    check(res.rows.length >= 10, `${tag}: festivals listed (${res.rows.length})`);
    check(!res.hscroll, `${tag}: no sideways pan`);
    for (const r of res.rows) {
      check(r.imgOk, `${tag}: ${r.id}: its picture loads (${r.src})`);
      check(r.whole, `${tag}: ${r.id}: the name is whole and inside the tile`);
      // Two columns leave 119 px at 320: "Beyond Wonderland at The Gorge" needs three.
      check(r.lines >= 1 && r.lines <= (w === 320 ? 3 : 2), `${tag}: ${r.id}: the name takes at most ${w === 320 ? "three" : "two"} lines (${r.lines})`);
      check(r.when.length > 0, `${tag}: ${r.id}: says when`);
      check(r.mark >= 44, `${tag}: ${r.id}: the "going" button is ${r.mark} px`);
      check(r.hasLedger || FALLBACK[r.id], `${tag}: ${r.id}: every listed festival has its art (or a named fallback)`);
    }
    check(!errors.length, `${tag}: no page errors (${errors.slice(0, 2).join(" | ")})`);
    await ctx.close();
  }
  await browser.close();
} finally { server.kill(); }
if (failed) { console.log(`✗ festival art: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ festival art: ${checks} checks (official art from the ledger, every picture loads, names whole on at most two lines (three at 320), 390, 320 and 1280, both modes)`);
