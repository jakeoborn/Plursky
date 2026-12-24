#!/usr/bin/env node
// A video clip in the recap video fills its frame, in both shapes and in the
// Plus overlay layer. The clip is recorded in the page, so no media file is
// needed, and it goes through the app's own loader and frame painter.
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
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const PORT = await new Promise((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 } });
  await wireVendor(ctx);
  await ctx.route(u => !["127.0.0.1", "localhost"].includes(u.hostname) && !/unpkg|jsdelivr|cdnjs|googleapis|gstatic/.test(u.hostname), r => r.fulfill({ status: 200, contentType: "application/json", body: "{}" }));
  await ctx.addInitScript(() => localStorage.setItem("onboarded", "v1"));
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => window.ARTISTS?.length && typeof window._renderRecapVideo === "function" && typeof _recapSources === "function", null, { timeout: 60000 });
  const { out: got, said } = await page.evaluate(async () => {
    const record = (w, h) => new Promise(done => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"), rec = new MediaRecorder(c.captureStream(20)), parts = [];
      const paint = () => { x.fillStyle = "#00c800"; x.fillRect(0, 0, w, h); };
      paint(); const id = setInterval(paint, 40);
      rec.ondataavailable = e => parts.push(e.data);
      rec.onstop = () => { clearInterval(id); done(new Blob(parts, { type: rec.mimeType })); };
      rec.start(); setTimeout(() => rec.stop(), 900);
    });
    const still = await new Promise(done => { const c = document.createElement("canvas"); c.width = 120; c.height = 90; const x = c.getContext("2d"); x.fillStyle = "#00c800"; x.fillRect(0, 0, 120, 90); c.toBlob(done, "image/png"); });
    const blobs = { photo: still, wide: await record(320, 180), tall: await record(180, 320) };
    window._getPhoto = async id => blobs[id];
    const out = {};
    const plus = window._isPlusSub;
    for (const isPlus of [false, true]) {
      window._isPlusSub = () => isPlus;
      const srcs = await _recapSources([{ photoId: "photo" }, { photoId: "wide", kind: "video" }, { photoId: "tall", kind: "video" }], 12, { playable: true });
      for (const s of srcs) {
        if (s.isVideo) await new Promise(r => setTimeout(r, 250));   // let the seek land
        const c = document.createElement("canvas"); c.width = 270; c.height = 480;
        const x = c.getContext("2d", { willReadFrequently: true });
        const tmpl = _VIDEO_TEMPLATES.highlight;
        for (let i = 0; i < 4; i++) { _renderVideoFrame(x, 270, 480, 1, [{ start: 0, end: 2, photo: s, transition: tmpl.transition }], { title: "", subtitle: "", accent: "#fff" }, tmpl); await new Promise(r => setTimeout(r, 60)); }
        // Left and right edges, a third of the way down: clear of the captions.
        out[`${s.moment.photoId}${isPlus ? " plus" : ""}`] = [6, 135, 263].map(px => { const [r, g, b] = x.getImageData(px, 160, 1, 1).data; return g > 90 && g > r * 2 && g > b * 2; });
      }
    }
    window._isPlusSub = plus;
    // A clip this browser cannot play: say so, whether it was the only one or not.
    blobs.bad = new Blob(["not a video"], { type: "video/mp4" });
    const said = []; window.plurskyToast = m => said.push(m);
    const realRender = window._renderRecapVideo;
    const go = moments => _shareRecapVideo({ moments, template: "highlight", title: "", subtitle: "" });
    const bad = { photoId: "bad", kind: "video" };
    await go([bad]); await go([]);
    await go([{ photoId: "missing" }]);   // a photo that will not load
    window._renderRecapVideo = async () => { throw new Error("broke early"); };
    await go([]);
    // Photos loaded, one clip did not, and then the recorder failed.
    window._renderRecapVideo = async o => { o.onUnplayable(); o.onLoaded(3); return null; };
    await go([]);
    window._renderRecapVideo = async o => { o.onUnplayable(); o.onLoaded(3); return new Blob(["x"], { type: "video/mp4" }); };
    Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true });
    Object.defineProperty(navigator, "share", { value: async () => { said.push("SHEET"); await new Promise(r => setTimeout(r, 50)); said.push("CLOSED"); }, configurable: true });
    await go([]);
    window._renderRecapVideo = realRender;
    return { out, said };
  });
  check(Object.keys(got).length === 6, `a photo and two clips load, with and without Plus (got ${Object.keys(got)})`);
  for (const [name, px] of Object.entries(got)) check(px.every(Boolean), `${name}: fills the frame at the left, middle and right (got ${px})`);
  const again = "Couldn't make the video. Try again";
  const want = ["Couldn't make the video: 1 clip can't be played here", "Nothing to make a video from yet", again, again, again, "SHEET", "CLOSED", "1 clip can't be played here, so the video leaves it out"];
  want.forEach((w, i) => check(said[i] === w, `message ${i + 1} is "${w}" (got "${said[i]}")`));
  await browser.close();
} finally { server.kill(); }
console.log(`  ${failed ? "✗" : "✓"}  recap clip draw: ${checks - failed}/${checks} checks`);
process.exit(failed ? 1 : 0);
