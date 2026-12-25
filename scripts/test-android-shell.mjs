#!/usr/bin/env node
// The shared app code inside the Android app: a stand-in for the Android
// bridge, the real pages. Back closes what is open, then goes back, then
// leaves; sign-in returns through plursky://auth; the Apple store key is
// never used; the words say Android.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require("playwright")); } catch { console.error("playwright is missing"); process.exit(1); }
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html")); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}/`;
let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c) { bad++; console.log("  ✗", w); } };
const b = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : fs.existsSync("/opt/pw-browsers/chromium") ? { executablePath: "/opt/pw-browsers/chromium" } : {}), ctx = await b.newContext({ viewport: { width: 412, height: 892 } });
await ctx.route((u) => !u.href.startsWith(base), (r) => r.abort());
await ctx.addInitScript(() => {
  const calls = (window.__calls = []), on = (window.__on = {});
  const plug = (name) => new Proxy({}, { get: (_, m) => m === "then" ? undefined : m === "addListener" ? (e, f) => { (on[name + "." + e] ||= []).push(f); return Promise.resolve({ remove() { on[name + "." + e] = on[name + "." + e].filter((x) => x !== f); } }); } : (...a) => { calls.push([name, m, a[0]]); return Promise.resolve({}); } });
  const P = {}; for (const k of ["App", "Browser", "Purchases", "SignInWithApple", "SplashScreen", "StatusBar", "Haptics", "Share", "LocalNotifications", "PhotoScan"]) P[k] = plug(k);
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", isPluginAvailable: (k) => !!P[k], Plugins: P };
});
const p = await ctx.newPage(), errs = []; p.on("pageerror", (e) => errs.push(e.message)); await p.goto(base); await p.waitForFunction(() => document.querySelector("#root")?.children.length > 0, null, { timeout: 30000 }); await p.waitForTimeout(1200);
ok(!errs.length, "opens without an error: " + errs[0]);
ok(await p.evaluate(() => _isAndroidApp()), "knows it is the Android app");
ok(await p.evaluate(() => (window.__on["App.backButton"] || []).length === 1), "listens for Back once");
ok(await p.evaluate(async () => { const r = _androidBack(false); await new Promise((q) => setTimeout(q, 150)); const left = window.__calls.some((c) => c[1] === "minimizeApp"); window.__calls.length = 0; return r === "dialog" && left; }), "Back on the welcome screen leaves the app");
const words = await p.evaluate(() => document.querySelector("#root").innerText); ok(!/iPhone|iOS|App Store/.test(words), "the welcome screen says nothing about iPhone: " + words.replace(/\s+/g, " ").slice(0, 300));
if (process.env.ANDROID_SHOT) await p.screenshot({ path: process.env.ANDROID_SHOT });
await p.evaluate(() => localStorage.setItem("onboarded", ONBOARD_VERSION)); await p.reload(); await p.waitForFunction(() => document.querySelector("#root")?.children.length > 0, null, { timeout: 30000 }); await p.waitForTimeout(1200);
ok(await p.evaluate(() => _storeName() === "Google Play" && /play\.google\.com/.test(PLUS_MANAGE_URL)), "the store is called Google Play");
ok(await p.evaluate(() => { const r = _androidBack(false); return r === "leave" && window.__calls.some((c) => c[1] === "minimizeApp"); }), "Back on the first screen leaves the app");
ok(await p.evaluate(async () => { const d = document.createElement("div"); d.setAttribute("role", "dialog"); d.textContent = "x"; document.body.append(d); const f = (e) => { if (e.key === "Escape") d.remove(); }; addEventListener("keydown", f); const r = _androidBack(true), h = history.length; await new Promise((q) => setTimeout(q, 150)); removeEventListener("keydown", f); return r === "dialog" && !d.isConnected && history.length === h; }), "Back closes what is open and nothing else");
ok(await p.evaluate(async () => { history.pushState({}, "", "#/x"); const had = new Promise((q) => { addEventListener("popstate", () => q(true), { once: true }); setTimeout(() => q(false), 1500); }); return _androidBack(true) === "back" && await had; }), "Back goes back a screen");
await p.evaluate(async () => { try { await _initRevenueCat(); } catch {} });
ok(await p.evaluate(() => !window.__calls.some((c) => c[0] === "Purchases" && c[1] === "configure")), "the Apple store key is never used on Android");
// Sign-in: Apple's page opens over the app; the address it returns to carries the session.
const signed = await p.evaluate(async () => {
  if (typeof _sb === "undefined" || !_sb) return "no client"; let got = null, asked = null;
  _sb.auth.signInWithOAuth = async (o) => { asked = o; return { data: { url: "https://example.test/apple" } }; }; _sb.auth.setSession = async (t) => { got = t; return { error: null }; };
  const w = sbSignInWithApple(); await new Promise((q) => setTimeout(q, 300)); const opened = window.__calls.some((c) => c[0] === "Browser" && c[1] === "open" && c[2]?.url === "https://example.test/apple");
  for (const f of window.__on["App.appUrlOpen"] || []) f({ url: "plursky://auth#access_token=A&refresh_token=R" }); const r = await w;
  const w2 = sbSignInWithApple(); await new Promise((q) => setTimeout(q, 300)); for (const f of window.__on["Browser.browserFinished"] || []) f({}); const r2 = await w2;
  return { opened, to: asked?.options?.redirectTo, got, r, r2, native: window.__calls.some((c) => c[0] === "SignInWithApple") };
});
ok(signed.opened && signed.to === "plursky://auth" && signed.got?.access_token === "A" && signed.got?.refresh_token === "R" && signed.r?.error === null, "sign-in returns with a session: " + JSON.stringify(signed));
ok(signed.r2?.cancelled === true, "closing the page is a cancel, not an error"); ok(signed.native === false, "the iPhone sheet is not called");
await b.close(); srv.close(); console.log(`${bad ? "✗" : "✓"} android shell: ${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
