#!/usr/bin/env node
// Career films as finished files, for posting. The page at /film/ draws the
// same film live, so nobody has to render 29,000 of them.
//   node scripts/render-career-films.mjs <out dir> <artist-key>... [--fps=30] [--stills] [--as-of=YYYY-MM-DD]
// Needs ffmpeg and @napi-rs/canvas (CANVAS=<path to it> if it is installed elsewhere).
import { readFileSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), args = process.argv.slice(2), opt = k => (args.find(a => a.startsWith(`--${k}=`)) || "").split("=")[1];
const [out, ...keys] = args.filter(a => !a.startsWith("--")); if (!out || !keys.length) { console.log("usage: render-career-films.mjs <out dir> <artist-key>..."); process.exit(1); }
const { createCanvas, GlobalFonts } = createRequire(import.meta.url)(process.env.CANVAS || "@napi-rs/canvas");
GlobalFonts.register(readFileSync(join(ROOT, "fonts/sora-latin.woff2")), "Sora"); GlobalFonts.register(readFileSync(join(ROOT, "fonts/sora-latin-ext.woff2")), "Sora Ext"); GlobalFonts.loadSystemFonts();
(0, eval)(readFileSync(join(ROOT, "film/film.js"), "utf8").replace(/fam = "Sora, /, 'fam = "Sora, Sora Ext, ')); const F = globalThis.PlurskyFilm;
const C = JSON.parse(readFileSync(join(ROOT, "data/artists/careers.json"), "utf8")), asOf = opt("as-of") || new Date().toISOString().slice(0, 10), fps = +(opt("fps") || 30); mkdirSync(out, { recursive: true });
for (const key of keys) {
  const a = C.artists[key], d = a && F.facts(key, a.n, a.b, C.festivals, asOf); if (!d) { console.log(`- ${key}: no sets played yet`); continue; }
  const cv = createCanvas(1080, 1920), c = cv.getContext("2d"), t0 = Date.now(); F.still(c, d); writeFileSync(join(out, key + ".jpg"), cv.toBuffer("image/jpeg", 88)); if (args.includes("--stills")) continue;
  const pcm = join(out, key + ".f32"), s = F.sound(d, 44100); writeFileSync(pcm, Buffer.from(s.buffer));
  const v = createCanvas(720, 1280), vc = v.getContext("2d"), ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", "720x1280", "-r", String(fps), "-i", "-", "-f", "f32le", "-ar", "44100", "-ac", "1", "-i", pcm, "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-threads", "2", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", join(out, key + ".mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  for (let i = 0; i < F.DUR * fps; i++) { F.draw(vc, i / fps, d); if (!ff.stdin.write(Buffer.from(v.data()))) await new Promise(r => ff.stdin.once("drain", r)); }
  ff.stdin.end(); const code = await new Promise(r => ff.on("close", r)); rmSync(pcm); if (code) process.exit(code); console.log(`✓ ${key} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}
