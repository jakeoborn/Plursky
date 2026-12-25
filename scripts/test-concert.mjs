#!/usr/bin/env node
// /concert/ end to end: four "phones" film one made-up show whose picture
// carries a frame number. The finished film is opened and the numbers read
// back, so sound and picture are both checked against the same clock.
import { spawnSync, spawn } from "node:child_process"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import http from "node:http"; import { fileURLToPath } from "node:url"; import { createRequire } from "node:module";
const require = createRequire(import.meta.url), { chromium } = require("playwright"), P = require("../clips/sync.js"), ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), TMP = fs.mkdtempSync(path.join(os.tmpdir(), "concert-"));
const T0 = Date.now(), mark = (w) => process.env.TIMES && console.log(`  ${((Date.now() - T0) / 1000).toFixed(1)} s ${w}`); let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c) { bad++; console.log("  ✗", w); } };
const R = 48000, SEC = 24, FPS = 30; let sd = 3; const r = () => { sd = sd * 16807 % 2147483647; return sd / 2147483647; };
const song = new Float32Array(R * SEC); { const ph = [0, 0, 0]; let f = [220, 440, 660]; for (let i = 0; i < song.length; i++) { if (i % 12000 === 0 && r() < 0.8) f = f.map(() => 110 * 2 ** (Math.floor(r() * 36) / 12)); let v = 0; for (let k = 0; k < 3; k++) { ph[k] += 2 * Math.PI * f[k] / R; v += Math.sin(ph[k]) * 0.15; } const b = i % 24000; song[i] = v + 0.8 * Math.sin(2 * Math.PI * 55 * b / R) * Math.exp(-b / 5000) + (r() - 0.5) * 0.5 * Math.exp(-(i % 12000) / 1500); } }
// name, starts at, seconds, background, loudness, noise
const CAM = [["front.webm", 0, 11, [150, 40, 60], 1, 0.02], ["left.webm", 5.37, 12, [40, 90, 150], 2.5, 0.05], ["back.webm", 9.1, 13, [60, 130, 70], 0.6, 0.08], ["far.webm", 12.733, 11, [140, 110, 40], 1.5, 0.04]], W = 96, H = 170, BITS = 10;
const jobs = CAM.map(([name, at, sec, bg, g, nz]) => new Promise((done) => {
  const a = new Float32Array(R * sec); for (let i = 0; i < a.length; i++) a[i] = Math.tanh(song[Math.round(at * R) + i] * g * 1.2) * 0.8 + (r() - 0.5) * nz; fs.writeFileSync(path.join(TMP, name + ".f32"), Buffer.from(a.buffer));
  const raw = Buffer.alloc(W * H * 3 * sec * FPS, Buffer.from(bg));
  for (let k = 0; k < sec * FPS; k++) { const f = Math.floor((at + k / FPS) * FPS + 1e-6), o = k * W * H * 3; for (let q = 0; q < BITS; q++) { const v = (f >> q) & 1 ? 255 : 0, x0 = 8 + q * 8; for (let y = 64; y < 96; y++) { const z = o + (y * W + x0) * 3; raw.fill(v, z, z + 24); } } }
  const f0 = path.join(TMP, name + ".raw"); fs.writeFileSync(f0, raw);
  spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-r", String(FPS), "-i", f0, "-f", "f32le", "-ar", String(R), "-ac", "1", "-i", path.join(TMP, name + ".f32"), "-c:v", "libvpx", "-b:v", "600k", "-deadline", "realtime", "-cpu-used", "8", "-g", "15", "-c:a", "libopus", path.join(TMP, name)], { stdio: "inherit" }).on("close", done);
})); await Promise.all(jobs);
mark("clips made");
// another show, to be left out
spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=purple:s=180x320:r=30:d=8", "-f", "lavfi", "-i", "anoisesrc=d=8:a=0.3", "-c:v", "libvpx", "-c:a", "libopus", path.join(TMP, "other.webm")]);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2" }, out = [];
const srv = http.createServer((q, z) => { const f = path.join(ROOT, new URL(q.url, "http://x").pathname.replace(/\/$/, "/index.html")); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { z.writeHead(404); return z.end(); } z.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(z); }); await new Promise((z) => srv.listen(0, "127.0.0.1", z));
const exe = "/opt/pw-browsers/chromium", b = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"], ...(fs.existsSync(exe) ? { executablePath: exe } : {}) }), p = await b.newPage({ viewport: { width: 390, height: 844 } }); const errs = []; p.on("pageerror", (e) => errs.push(e.message)); p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); }); p.on("request", (q) => { if (!/^(http:\/\/127|blob:|data:)/.test(q.url())) out.push(q.url()); });
await p.goto(`http://127.0.0.1:${srv.address().port}/concert/`); await p.setInputFiles("#files", [...CAM.map((c) => c[0]), "other.webm"].map((f) => path.join(TMP, f)));
await p.waitForFunction(() => window.__concert, null, { timeout: 60000 }); const got = (await p.evaluate(() => window.__concert)).clips; const zero = got[0].at; mark("lined up");
CAM.forEach((c, i) => ok(got[i].at !== null && Math.abs(got[i].at - zero - c[1]) < 0.02, `${c[0]} lands at ${c[1]}: ${got[i].at}`)); ok(got[4].at === null, "the other show is left out"); if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "concert-1.png"), fullPage: true });
await p.click("#make"); if (process.env.SHOTS) { await p.waitForTimeout(9000); await p.screenshot({ path: path.join(process.env.SHOTS, "concert-2.png"), fullPage: true }); }
await p.waitForSelector("#save:not([hidden])", { timeout: 60000 }).catch(() => {}); mark("filmed"); const film = (await p.evaluate(() => window.__concert)).film; ok(!!film, "the film is made: " + errs[0]);
if (film) {
  if (process.env.SHOTS) await p.screenshot({ path: path.join(process.env.SHOTS, "concert-3.png"), fullPage: true });
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#save")]), file = path.join(TMP, "film"); await dl.saveAs(file); if (process.env.SHOTS) fs.copyFileSync(file, path.join(process.env.SHOTS, dl.suggestedFilename()));
  const a = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], { maxBuffer: 1e9 }).stdout, x = new Float32Array(a.buffer.slice(a.byteOffset, a.byteOffset + (a.length & ~3))), m = spawnSync("ffmpeg", ["-v", "error", "-f", "f32le", "-ar", String(R), "-ac", "1", "-i", "-", "-ar", "8000", "-f", "f32le", "-"], { input: Buffer.from(song.buffer), maxBuffer: 1e9 }).stdout, y = new Float32Array(m.buffer.slice(m.byteOffset, m.byteOffset + (m.length & ~3)));
  const l = P.line([{ id: 0, x: y }, { id: 1, x }]), off = l[1].at === null ? NaN : l[1].at - l[0].at; ok(Number.isFinite(off), "the film's sound is the show's sound");
  const v = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `fps=30,scale=${W}:${H}`, "-pix_fmt", "gray", "-f", "rawvideo", "-"], { maxBuffer: 1e9 }).stdout, F = Math.floor(v.length / (W * H)), e = [];
  for (let k = 15; k < F - 30; k++) { let f = 0, sure = true; for (let q = 0; q < BITS; q++) { const g = v[k * W * H + 80 * W + 12 + q * 8]; if (g > 90 && g < 165) sure = false; if (g > 128) f |= 1 << q; } if (sure) e.push((f / 30 - (k / 30 + off)) * 1000); }
  const s = e.map(Math.abs).sort((q, w) => q - w), md = [...e].sort((q, w) => q - w)[e.length >> 1]; console.log(`  film ${(F / 30).toFixed(1)} s, ${film.shots.length} shots from ${new Set(film.shots.map((q) => q.clip)).size} phones, ${e.length}/${F} frames read, picture against sound: typical ${md.toFixed(0)} ms, 95% within ${s[Math.floor(s.length * 0.95)].toFixed(0)} ms`);
  ok(e.length > F * 0.6, "frames are readable"); ok(s[Math.floor(s.length * 0.9)] < 120, "picture stays with the sound"); ok(new Set(film.shots.map((q) => q.clip)).size >= 3, "it cuts between phones"); ok(F / 30 > 20, "it covers the whole show");
}
ok(!out.length, "nothing leaves the page: " + out[0]); ok(!errs.length, "no errors: " + errs[0]); await b.close(); srv.close(); fs.rmSync(TMP, { recursive: true, force: true });
console.log(`${bad ? "✗" : "✓"} concert film: ${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
