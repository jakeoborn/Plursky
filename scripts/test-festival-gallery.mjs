#!/usr/bin/env node
// Festival photo galleries (Jake 2026-12-11: "Need a photo for every festival
// ideally a gallery"). data/festival-gallery.js is the ledger: openly licensed
// Wikimedia Commons photos, picked by eye, keyed by festival series.
//   Ledger: every photo is a festival-gallery/<series>/<n>.webp that exists,
//   matches its recorded size, fits the budget and carries author, CC licence
//   id + deed, Commons page and changes; every series is a registry series.
//   Never official festival-art/ on a public page.
//   Pages: every /f/ page of a series with photos has the Photos section with
//   one credited figure per photo and the first photo as the poster's art;
//   pages without photos have neither.
//   Wiring: index.html loads the ledger, sw.js precaches it, build.mjs copies
//   it (the photos stay on the web), and the Today page renders the strip
//   with a PhotoCredit per frame (rendered at 390 and 320).
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, readFileSync, statSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";
import { loadGallery, seriesOf } from "./lib/festival-gallery.mjs";
import { loadRegistry } from "./lib/load-registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

// The /f/ page image budget (lib/festival-page-data.mjs MAX_PAGE_IMAGE_BYTES).
const PHOTO_BUDGET = 150 * 1024, TOTAL_BUDGET = 16 * 1024 * 1024, MAX_PER_SERIES = 6;
const webpSize = (buf) => {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  const kind = buf.toString("ascii", 12, 16);
  if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
  if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: (b & 0x3fff) + 1, h: ((b >> 14) & 0x3fff) + 1 }; }
  if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
  return null;
};

// ── Ledger ──────────────────────────────────────────────────────────────
const G = loadGallery(ROOT);
const { REG } = loadRegistry(ROOT);
const series = new Set(REG.map(f => seriesOf(f.config.id)));
const keys = Object.keys(G);
check(keys.length >= 30, `ledger has galleries (${keys.length})`);
let total = 0, photos = 0;
for (const k of keys) {
  check(series.has(k), `${k}: is a registry festival series`);
  const arr = G[k];
  check(Array.isArray(arr) && arr.length >= 1 && arr.length <= MAX_PER_SERIES, `${k}: 1 to ${MAX_PER_SERIES} photos (${arr?.length})`);
  const pages = new Set();
  for (const [i, p] of (arr || []).entries()) {
    photos++;
    const tag = `${k} #${i + 1}`;
    check(p.file === `festival-gallery/${k}/${i + 1}.webp`, `${tag}: file is festival-gallery/${k}/${i + 1}.webp (${p.file})`);
    const f = join(ROOT, p.file || "-");
    if (!existsSync(f)) { check(false, `${tag}: file exists`); continue; }
    const sz = statSync(f).size; total += sz;
    const dim = webpSize(readFileSync(f));
    check(dim && dim.w === p.width && dim.h === p.height, `${tag}: recorded size matches the webp (${dim?.w}x${dim?.h} vs ${p.width}x${p.height})`);
    check(p.width <= 960 && p.width >= 600, `${tag}: 600 to 960 px wide (${p.width})`);
    check(sz <= PHOTO_BUDGET, `${tag}: within ${PHOTO_BUDGET} B (${sz})`);
    check(typeof p.author === "string" && p.author.length > 0 && p.author.length <= 60, `${tag}: names its author`);
    check(/^CC(0-1\.0|-BY(-SA)?-\d\.\d)$/.test(p.license || ""), `${tag}: an open licence id (${p.license})`);
    check(/^https:\/\/creativecommons\.org\/(licenses|publicdomain)\//.test(p.licenseUrl || ""), `${tag}: links its licence deed`);
    check(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(p.sourcePage || ""), `${tag}: links its Commons page`);
    check(typeof p.changes === "string" && p.changes.length > 0, `${tag}: states its changes`);
    check(typeof p.alt === "string", `${tag}: alt is a string (empty = "<festival> photo n of N")`);
    check(!pages.has(p.sourcePage), `${tag}: not a repeat within the gallery`);
    pages.add(p.sourcePage);
  }
  const onDisk = existsSync(join(ROOT, "festival-gallery", k)) ? readdirSync(join(ROOT, "festival-gallery", k)).length : 0;
  check(onDisk === (arr || []).length, `${k}: no stray files in festival-gallery/${k}/ (${onDisk} on disk)`);
}
for (const d of readdirSync(join(ROOT, "festival-gallery"))) check(G[d], `festival-gallery/${d}/ has a ledger entry`);
check(total <= TOTAL_BUDGET, `all photos within ${TOTAL_BUDGET} B (${total})`);

// ── Pages ───────────────────────────────────────────────────────────────
let withPhotos = 0;
for (const f of REG) {
  const id = f.config.id, file = join(ROOT, "f", id, "index.html");
  if (!existsSync(file)) continue;
  const html = readFileSync(file, "utf8"), pics = G[seriesOf(id)] || [];
  check(!/festival-art\//.test(html), `/f/${id}/: no official festival-art/ image (rights)`);
  if (!pics.length) {
    check(!/class="photos"/.test(html) && !/has-photo/.test(html), `/f/${id}/: no Photos section without a gallery`);
    continue;
  }
  withPhotos++;
  const sec = html.slice(html.indexOf('<section class="photos"'), html.indexOf("</section>", html.indexOf('<section class="photos"')));
  check(sec.length > 50, `/f/${id}/: has the Photos section`);
  const figs = sec.match(/<figure>/g) || [];
  check(figs.length === pics.length, `/f/${id}/: one figure per photo (${figs.length} of ${pics.length})`);
  for (const p of pics) {
    check(sec.includes(`src="/${p.file}"`) && sec.includes(p.licenseUrl), `/f/${id}/: ${p.file} shown with its licence deed`);
  }
  check(!/alt=""/.test(sec), `/f/${id}/: every photo has alt text`);
  check(html.includes(`class="poster-art has-photo"`) && html.includes(`<img class="photo" src="/${pics[0].file}"`), `/f/${id}/: the poster's art is the first photo`);
  check(html.includes('href="#photos-h"'), `/f/${id}/: the jump bar links Photos`);
}
check(withPhotos >= 30, `festival pages with photos (${withPhotos})`);

// ── Wiring ──────────────────────────────────────────────────────────────
const indexHtml = readFileSync(join(ROOT, "index.html"), "utf8");
const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
const build = readFileSync(join(ROOT, "scripts/build.mjs"), "utf8");
const home = readFileSync(join(ROOT, "home.jsx"), "utf8");
check(indexHtml.includes('<script src="data/festival-gallery.js?v=v0000000000"></script>'), "index.html loads data/festival-gallery.js");
check(sw.includes("`./data/festival-gallery.js?v=${APP_VER}`"), "sw.js precaches data/festival-gallery.js");
check(!/'\.\/festival-gallery\//.test(sw), "sw.js does not precache the photos (they load on demand)");
check(build.includes("'data/festival-gallery.js'") && !/festival-gallery\//.test(build.replace(/\/\/.*$/gm, "")), "build.mjs copies the ledger, not the photos");
check(/<NpGallery \/>/.test(home) && /function NpGallery\(/.test(home), "the Today page renders NpGallery");

// ── Rendered ────────────────────────────────────────────────────────────
const FEST = "coachella-2027", AT = "2026-12-13T18:00:00Z";
const reservePort = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const a = s.address(); s.close(e => e ? rej(e) : res(a.port)); }); });
const PORT = await reservePort();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  for (const w of [390, 320]) {
    const tag = `Today ${w}`;
    const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: w, height: 900 } });
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date(AT) });
    // Seeded once per tab: the boot opens the festival's Today page only when
    // the landing handed it over (plursky_landing_entered), as a tap would.
    await ctx.addInitScript((id) => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1"); sessionStorage.setItem("plursky_landing_entered", id);
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("user_name", "Test");
      localStorage.setItem("active_festival_id", id); localStorage.setItem("active_festival_explicit", "1");
    }, FEST);
    const page = await ctx.newPage();
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: "domcontentloaded" });
    const ok = await page.waitForSelector("[data-np-gallery]", { timeout: 60000 }).then(() => true, () => false);
    check(ok, `${tag}: the Photos strip renders on ${FEST}`);
    if (ok) {
      await page.locator("[data-np-gallery]").scrollIntoViewIfNeeded();
      await page.clock.runFor(800); await page.waitForTimeout(800);
      const r = await page.evaluate(() => {
        const sec = document.querySelector("[data-np-gallery]");
        const items = [...sec.querySelectorAll("[data-np-gallery-photo]")];
        return {
          n: items.length,
          credited: items.filter(li => li.querySelector('[aria-label^="Photo credit:"] a[href*="commons.wikimedia.org"]') && li.querySelector('a[href*="creativecommons.org"]')).length,
          alts: items.filter(li => (li.querySelector("img")?.alt || "").length > 3).length,
          loaded: items.slice(0, 1).every(li => li.querySelector("img").complete && li.querySelector("img").naturalWidth > 0),
          heading: sec.querySelector("h2")?.textContent || "", name: String(window.FESTIVAL_CONFIG?.name || "").replace(/\s+\d{4}$/, "").toUpperCase(),
          pan: document.documentElement.scrollWidth > innerWidth,
        };
      });
      const want = (G[seriesOf(FEST)] || []).length;
      check(r.n === want, `${tag}: one frame per photo (${r.n} of ${want})`);
      check(r.credited === r.n, `${tag}: every frame carries its PhotoCredit (${r.credited})`);
      check(r.alts === r.n, `${tag}: every frame has alt text`);
      check(r.loaded, `${tag}: the first photo loads`);
      check(r.name && r.heading.trim() === `PHOTOS FROM ${r.name}`, `${tag}: heading names the festival (${r.heading})`);
      check(!r.pan, `${tag}: no sideways pan of the page`);
    }
    check(!errors.length, `${tag}: no page errors (${errors.slice(0, 2).join(" | ")})`);
    await ctx.close();
  }
  await browser.close();
} finally { server.kill(); }
if (failed) { console.log(`✗ festival gallery: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ festival gallery: ${checks} checks (${photos} Commons photos in ${keys.length} galleries, credited on ${withPhotos} festival pages and the Today page)`);
