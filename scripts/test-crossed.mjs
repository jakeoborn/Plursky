#!/usr/bin/env node
// "Did we cross paths?" (/crossed/): the same match.js and photos.js the page
// loads, over every edition in the archive, then the whole flow in a browser.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:net";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
for (const f of ["match.js", "photos.js"]) (0, eval)(readFileSync(join(ROOT, "crossed", f), "utf8"));
const X = globalThis.PlurskyCrossed, P = globalThis.PlurskyPhotos;
let checks = 0, failed = 0; const ok = (c, m) => { checks++; if (!c) { failed++; if (failed < 25) console.log("  ✗ " + m); } };

ok(/current/.test(execFileSync(process.execPath, ["scripts/gen-crossed-data.mjs", "--check"], { cwd: ROOT, encoding: "utf8" })), "editions.json is current");
const data = JSON.parse(readFileSync(join(ROOT, "crossed/editions.json"), "utf8")).editions;
const files = readdirSync(join(ROOT, "data/historical/editions")).map(f => f.slice(0, -5));
const ix = {}, edCodes = new Map(); let n = 0;
for (const e of data) {
  ok(files.includes(e[0]), `${e[0]}: its schedule file exists`);
  const i = ix[e[0]] = X.index(JSON.parse(readFileSync(join(ROOT, `data/historical/editions/${e[0]}.json`), "utf8")));
  ok(!edCodes.has(X.code(e[0])), `${e[0]}: link code is its own`); edCodes.set(X.code(e[0]), e[0]);
  ok(Object.keys(i.byCode).length === i.list.length, `${e[0]}: every set has its own link code (${Object.keys(i.byCode).length} of ${i.list.length})`);
  n += i.list.length;
}
const byCode = Object.fromEntries([...edCodes].map(([c, id]) => [c, ix[id]]));

// Random pairs of people drawn from real schedules, checked against a second,
// slower way of asking the same question. A fixed seed, so a failure repeats.
let seed = 20261225; const R = () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }, pick = a => a[Math.floor(R() * a.length)];
const ids = data.map(e => e[0]), kinds = {};
const person = (pool) => { const sets = [], days = []; for (let k = 0, m = 1 + Math.floor(R() * 3); k < m; k++) { const id = pick(pool), L = ix[id].list; if (!L.length) continue; for (let q = 0, c = 1 + Math.floor(R() * 8); q < c; q++) { const s = pick(L); if (!sets.some(x => x.s === s.id)) sets.push({ e: id, s: s.id }); } if (R() < .4) days.push({ e: id, d: 1 + Math.floor(R() * ix[id].days.length) }); } return { name: "Zoë.J", sets, days }; };
for (let t = 0; t < 20000; t++) {
  const pool = R() < .7 ? [pick(ids), pick(ids)] : ids, A = person(pool), B = person(pool);
  if (![A, B].every(p => p.sets.length + p.days.length)) continue;
  const link = X.decode(X.encode(B)); if (!link) { ok(false, "a made link opens"); continue; }
  const a = X.resolve(X.decode(X.encode(A)), byCode), b = X.resolve(link, byCode);
  ok(a.missing === 0 && b.missing === 0 && b.name === "Zoë.J" && b.sets.map(s => s.id).sort().join() === B.sets.map(s => s.s).sort().join() && b.days.length === new Set(B.days.map(d => d.e + d.d)).size, "a link carries exactly what was picked");
  const r = X.match(a, b), back = X.match(b, a); kinds[r.kind] = (kinds[r.kind] || 0) + 1;
  const shared = A.sets.filter(x => B.sets.some(y => y.s === x.s)).length;
  ok((r.kind === "together") === (shared > 0) && (!shared || r.count === shared), `"both here" only for a set both picked (${r.kind}, ${shared})`);
  ok(r.kind === back.kind, `the same answer from either phone (${r.kind} / ${back.kind})`);
  if (r.kind === "stage" || r.kind === "sametime") {
    ok(r.a.e === r.b.e && r.a.day === r.b.day, `${r.kind}: same festival day`);
    if (r.kind === "stage") { const [f, l] = r.a.start <= r.b.start ? [r.a, r.b] : [r.b, r.a]; ok(r.a.stageId === r.b.stageId && r.gap === Math.max(0, l.start - (f.end ?? f.start)), `stage: ${r.gap} minutes is the gap between the two sets`); }
    else ok(r.a.stageId !== r.b.stageId && r.at < Math.min(r.a.end, r.b.end) && r.at >= Math.max(r.a.start, r.b.start), "sametime: both sets are on at that minute");
  }
  const w = X.words(r, "", "Zoë"); ok(!/undefined|NaN|null/.test(JSON.stringify(w)) && w.head && w.big, `words for ${r.kind}: ${JSON.stringify(w)}`); ok(!!w.yes === (r.kind === "together"), "only a shared set says yes");
}
for (const k of ["together", "stage", "sametime", "sameday", "sameedition", "artist", "festival", "none"]) ok(kinds[k] > 0, `the pairs include "${k}" (${JSON.stringify(kinds)})`);

// Named awkward cases.
const one = (e, s) => ({ name: "", sets: [ix[e].sets[s]], days: [] });
{ const L = ix["edc-las-vegas-2023"].list, late = L.find(s => s.clock && +s.clock.slice(0, 2) < 5); ok(late && X.dateWords(late.date).length && late.start - Date.parse(late.date) / 60000 >= 1440, "a 1 AM set belongs to the night before"); }
{ const L = ix["coachella-2018"].list, a = L.find(s => s.artist === "Beyoncé" && s.day === 2), b = L.find(s => s.artist === "Beyoncé" && s.day === 5); ok(a && b, "Beyoncé plays both 2018 weekends"); const r = X.match({ sets: [a], days: [] }, { sets: [b], days: [] }); ok(r.kind === "sameedition" && r.gapDays === 7, `two weekends of one festival are not the same set (${r.kind})`); }
for (const bad of ["", "#", "#1", "#1.a", "#1.a.x", "#2.a.AAAAA", "#1.%E0%A4%A.AAAAA", "#1.a.AAAAA~0", "#1.a." + "A".repeat(4000), "#1.<b>x</b>.AAAAA"]) { const d = X.decode(bad); ok(!d || !/[<>]/.test(d.name), `a broken link is refused: ${bad.slice(0, 24)}`); }
ok(X.decode("#1.a." + "A".repeat(2010)) === null, "an oversized link is refused");

// A photo with a real Exif block, built here byte by byte.
function exif(t, gps, le = true) {
  const b = new ArrayBuffer(400), v = new DataView(b), u8 = new Uint8Array(b); "\xff\xd8\xff\xe1\x01\x80Exif\0\0".split("").forEach((c, i) => u8[i] = c.charCodeAt(0)); const o = 12, S = (p, x) => v.setUint16(o + p, x, le), L = (p, x) => v.setUint32(o + p, x, le);
  v.setUint16(o, le ? 0x4949 : 0x4d4d); S(2, 42); L(4, 8); const ent = (p, tag, ty, n, x) => { S(p, tag); S(p + 2, ty); L(p + 4, n); L(p + 8, x); };
  S(8, gps ? 2 : 1); ent(10, 0x8769, 4, 1, 60); if (gps) ent(22, 0x8825, 4, 1, 120);
  S(60, 1); ent(62, 0x9003, 2, 20, 90); (t + "\0").split("").forEach((c, i) => u8[o + 90 + i] = c.charCodeAt(0));
  if (gps) { S(120, 4); const A = [[1, gps[0] < 0 ? 83 : 78], [3, gps[1] < 0 ? 87 : 69]]; ent(122, 1, 2, 2, 0); u8[o + 130] = A[0][1]; ent(134, 2, 5, 3, 200); ent(146, 3, 2, 2, 0); u8[o + 154] = A[1][1]; ent(158, 4, 5, 3, 230); gps.forEach((g, k) => { g = Math.abs(g); const d = Math.floor(g), m = Math.floor((g - d) * 60), s = ((g - d) * 60 - m) * 60; [d, m, Math.round(s * 1000)].forEach((x, i) => { L(200 + k * 30 + i * 8, x); L(204 + k * 30 + i * 8, i === 2 ? 1000 : 1); }); }); }
  return b;
}
for (const le of [true, false]) { const r = P.parse(exif("2023:05:21 01:12:09", [36.2716, -115.0103], le)); ok(r && r.t === "2023-05-21T01:12" && Math.abs(r.gps[0] - 36.2716) < 1e-4 && Math.abs(r.gps[1] + 115.0103) < 1e-4, `Exif time and place are read (${JSON.stringify(r)})`); }
ok(P.parse(exif("2023:05:21 01:12:09", null)).gps === null, "a photo with its place removed still gives the time"); ok(P.parse(new ArrayBuffer(100)) === null, "a file with no Exif gives nothing"); ok(P.parse(exif("0000:00:00 00:00:00", null)) === null, "an unset camera clock gives nothing");
const rows = data.map(e => ({ id: e[0], days: e[4].map((d, i) => ({ d: i + 1, date: d.split("|")[0] })), gps: e[5] ? [e[5][0], e[5][1]] : null, km: e[5] ? e[5][2] : 0 }));
{ const p = P.place({ t: "2023-05-21T01:12", gps: [36.2716, -115.0103] }, rows); ok(p.length === 1 && p[0].id === "edc-las-vegas-2023" && p[0].d === 2 && p[0].sure, `1:12 AM on the 21st at the Speedway is EDC's Saturday night (${JSON.stringify(p)})`); ok(!P.place({ t: "2023-05-21T01:12", gps: [40.7, -74] }, rows).length, "the same minute in New York is no festival"); }
console.log(`  ✓ matching: ${data.length} festival years, ${n} sets, 20000 pairs ${JSON.stringify(kinds)}`);

// ── The page itself ───────────────────────────────────────────────────────
if (!process.argv.includes("--logic")) {
  const { chromium } = await import("playwright"); const { existsSync, mkdirSync } = await import("node:fs");
  const SHOTS = process.env.CROSSED_SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const port = await new Promise(r => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
  const srv = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" }); await new Promise(r => setTimeout(r, 700));
  const exe = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync), browser = await chromium.launch({ headless: true, ...(exe ? { executablePath: exe } : {}) });
  try {
    const U = `http://127.0.0.1:${port}/crossed/`, sent = [];
    const phone = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] }); await c.route(u => u.hostname !== "127.0.0.1", r => { sent.push(r.request().url()); r.abort(); }); const p = await c.newPage(); p.errs = []; p.on("pageerror", e => p.errs.push(e.message)); p.on("request", r => { if (r.method() !== "GET" || /#/.test(r.url())) sent.push(r.method() + r.url()); }); return p; };
    const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: join(SHOTS, n + ".png"), fullPage: false }); const w = await p.evaluate(() => document.documentElement.scrollWidth); ok(w <= 390, `${n}: nothing runs off the side (${w})`); };
    // Person one: three photos from EDC 2023, then a name.
    const a = await phone(); await a.goto(U); await a.waitForSelector("#photos"); await shot(a, "1-start");
    await a.setInputFiles("#file", ["2023:05:20 23:40:00", "2023:05:21 01:12:09", "2023:05:21 04:10:00"].map((t, i) => ({ name: `p${i}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(exif(t, [36.2716, -115.0103])) })));
    await a.waitForSelector('[data-ed="edc-las-vegas-2023"][aria-pressed="true"]'); await shot(a, "2-found"); await a.click("#next"); await a.waitForSelector("[data-m]"); await shot(a, "3-who");
    ok(await a.locator("[data-m]").count() === 4, "three photo moments and the full lineup"); const first = await a.getAttribute("[data-set]", "data-set"); await a.click("[data-set]"); await a.waitForTimeout(500); ok(await a.getAttribute('[data-m="1"]', "aria-selected") === "true", "a pick moves on to the next moment");
    await a.click("#next"); await a.waitForSelector("#name"); await a.fill("#name", "Maya"); await shot(a, "4-send"); await a.click("#copy"); const link = await a.evaluate(() => navigator.clipboard.readText()); ok(/#1\.Maya\.[\w-]{10}/.test(link) && link.length < 200, `the link is short (${link.length} characters)`);
    // Person two: opens it, taps the festival and the same set.
    const two = async (act, name) => { const b = await phone(); await b.goto(link); await b.waitForSelector("h1"); ok(/Maya thinks you two crossed paths/.test(await b.innerText("h1")), "the invite says who sent it"); if (name === "yes") await shot(b, "5-invited"); await b.click("#pick"); await b.fill("#q", "electric daisy 2023"); await b.click('#res [data-ed="edc-las-vegas-2023"]'); await b.click("#next"); await b.waitForSelector("#aq"); await b.fill("#aq", act); await b.click(typeof act === "string" ? `[data-set]` : act); await b.click("#next"); await b.waitForSelector("#film"); await b.waitForTimeout(400); const t = await b.innerText("#words"); await shot(b, "6-" + name); ok(!b.errs.length, "no page errors: " + b.errs[0]); return { b, t }; };
    const S = ix["edc-las-vegas-2023"].sets[first], other = ix["edc-las-vegas-2023"].list.filter(s => s.day === S.day && s.stageId === S.stageId && s.id !== S.id && s.start >= S.end).sort((x, y) => x.start - y.start)[1];
    const yes = await two(S.artist, "yes"); ok(yes.t.startsWith("You were both here.") && yes.t.includes(S.artist) && yes.t.includes(S.stage), `both here: ${yes.t}`);
    const miss = await two(other.artist, "miss"); ok(/Same stage\./.test(miss.t) && miss.t.includes("Maya saw " + S.artist), `near miss: ${miss.t}`);
    await miss.b.click("#img"); const film = await yes.b.evaluate(async () => { const F = window.PlurskyCrossedFilm; const v = await F.record({ yes: true, head: "You were both here.", big: "Test", line: "x", when: "y", names: "A and B", me: "A", them: "B", opener: "Before you met…", where: "EDC" }); return v && { size: v.blob.size, type: v.type }; });
    ok(film && film.size > 100000, `the ten-second film records (${JSON.stringify(film)})`); console.log(`  ✓ page: two phones, link ${link.length} characters, film ${film && Math.round(film.size / 1024)} KB ${film && film.type}`);
    ok(!a.errs.length, "no page errors: " + a.errs[0]); const leaks = sent.filter(u => /Maya|#|POST/.test(u)); ok(!leaks.length, "nothing about either person leaves the page: " + leaks[0]);
  } finally { await browser.close(); srv.kill(); }
}
if (failed) { console.log(`✗ crossed: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ crossed: ${checks} checks`);
