#!/usr/bin/env node
// festival-watch.mjs — keeps Plursky current on every upcoming festival's
// lineup, stages and set times by watching the organizers' own pages.
// Run hourly by .github/workflows/festival-watch.yml; see docs/festival-watch.md.
//
// For every festival edition in the registry that has not ended, it reads the
// pages listed in data/watch/sources.json (the official lineup, set-times and
// timetable pages, found by --discover and reviewed by a person), turns each
// into a signal (scripts/lib/festival-watch.mjs: the known artists the page
// prints, how many clock times, which years) and compares it with the last
// read, kept in a state file outside main. It reports:
//
//   lineup-announced     a festival Plursky has no lineup for now prints one
//   lineup-added         new names on a lineup Plursky already has
//   lineup-dropped       acts Plursky lists that the page stopped printing
//   set-times-published  a timetable went up for a festival with no set times
//   set-times-changed    the printed times moved on a timetable already in
//   insomniac-set-times  the exact Insomniac-platform set-times pages went live
//   old-lineup-on-page   (info) the page still shows the last edition's lineup
//   names-to-check       (info) a one-word name that may be an act or only a word
//
// It never writes festival data. A person (or a Claude thread) imports with
// fetch-insomniac-settimes.mjs / import-set-times.mjs, which validate every row,
// and the change ships through a reviewed PR like any other.
//
//   node scripts/festival-watch.mjs --state state.json [--report-dir dir] [--all] [--only id,id] [--now ISO]
//   node scripts/festival-watch.mjs --discover [--only id,id]   rewrite data/watch/sources.json
//   --sources FILE  read (or with --discover, write) another sources file
//   node scripts/festival-watch.mjs --replay before.html after.html --edition <id>   one comparison, offline
//   node scripts/festival-watch.mjs --self-test
//
// Exit 0 always on a completed run (events are in the report and alerts.json);
// exit 1 only when the watch itself broke (no editions, unreadable state).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { freshFetch } from "./lib/fresh-fetch.mjs";
import { buildNameIndex, pageSignal, compareSignals, isDue, cadenceHours, knownHits, hitsNotInActs, actsOnPage, posterImages, READER, T } from "./lib/festival-watch.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const has = k => argv.includes(k);
const UA = "PlurskyFestivalWatch/1.0 (+https://plursky.com; checks official lineup pages a few times a day)";
const SOURCES = arg("--sources", join(ROOT, "data", "watch", "sources.json"));

// ---------- editions ----------
export async function loadEditions(nowMs) {
  const { loadRegistry } = await import("./lib/load-registry.mjs");
  const { REG, DS } = loadRegistry(ROOT);
  const ix = JSON.parse(readFileSync(join(ROOT, "data", "historical", "index.json"), "utf8")).editions;
  const out = [];
  for (const e of REG) {
    const c = e.config || {};
    const dd = Object.values(c.dayDates || {}).map(d => Date.UTC(d.y, d.m, d.d)).sort((a, b) => a - b);
    const endMs = Number.isFinite(c.endMs) ? c.endMs : dd.length ? dd[dd.length - 1] + 864e5 : null;
    if (endMs != null && endMs < nowMs) continue;
    const year = +(String(c.id).match(/(\d{4})$/) || [])[1] || c.year;
    const series = String(c.id).replace(/-\d{4}$/, "");
    const artists = (DS[c.id] || {}).artists || [];
    const prev = ix.filter(x => x.festivalId === series && x.year < year).sort((a, b) => b.year - a.year)[0];
    let prevLineup = [];
    if (prev) try { prevLineup = JSON.parse(readFileSync(join(ROOT, "data", "historical", "editions", prev.id + ".json"), "utf8")).artists.map(a => a.name); } catch {}
    out.push({
      id: c.id, name: c.name, series, year, live: !!e.available,
      startMs: Number.isFinite(c.startMs) ? c.startMs : dd[0] ?? Date.UTC(year, 0, 1),
      dayUtcMs: dd, acts: artists.map(a => a.name), timed: artists.filter(a => a.start).length,
      website: c.officialEvent?.website || null, lineupSource: c.lineupSource || null,
      prevEdition: prev?.id || null, prevLineup,
    });
  }
  return out;
}

// ---------- fetch: 1 request per second per host, 30 s timeout ----------
const lastHit = new Map();
async function get(url) {
  const host = new URL(url).host, wait = (lastHit.get(host) || 0) + 1000 - Date.now();
  lastHit.set(host, Date.now() + Math.max(wait, 0));
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  try {
    const r = await freshFetch(url, { headers: { "user-agent": UA, accept: "text/html,*/*" }, redirect: "follow", signal: AbortSignal.timeout(30000) });
    const html = r.ok ? await r.text() : "";
    return { status: r.status, url: r.url, html };
  } catch (e) { return { status: 0, url, html: "", error: String(e.message || e).slice(0, 120) }; }
}
// ---------- render: pages that build their lineup in the browser ----------
// Some official pages (Primavera Sound, Sziget, Lollapalooza Argentina/India,
// Kappa...) send an empty shell and fill the lineup in with JavaScript, so a
// plain read finds no names. When a plain read finds fewer than RENDER_BELOW
// known artists, the page is opened once in headless Chromium (Playwright)
// and the rendered page is read instead, if it shows more names. Without
// Playwright installed (a laptop, the self-test) the plain read stands.
const RENDER_BELOW = 3;
let browserP = null;
async function browser() {
  if (browserP === null) browserP = import(process.env.WATCH_PLAYWRIGHT || "playwright").then(m => {
    // GitHub's runner image carries Google Chrome; Playwright's own browser download does not support every runner OS.
    const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
    return m.chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  }).catch(e => { console.log(`No browser for rendering: ${String(e.message || e).split("\n")[0].slice(0, 160)}`); return false; });
  return browserP;
}
export async function closeBrowser() { const b = await browserP; if (b) await b.close(); }
async function rendered(url) {
  const b = await browser();
  if (!b) return null;
  let page = null;
  try {
    page = await b.newPage({ userAgent: UA }); // throws too if the browser has died: the plain read stands
    await page.goto(url, { waitUntil: "networkidle", timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(2000);
    return await page.content();
  } catch { return null; } finally { await page?.close().catch(() => {}); }
}

// Hosts run in parallel, pages on one host in order.
async function byHost(jobs, fn) {
  const groups = new Map();
  for (const j of jobs) { const h = new URL(j.url).host; groups.set(h, [...(groups.get(h) || []), j]); }
  const results = [];
  await Promise.all([...groups.values()].map(async list => { for (const j of list) results.push(await fn(j)); }));
  return results;
}

// ---------- discover: where each festival publishes ----------
const LINEUP_PATHS = ["/lineup", "/lineup/", "/line-up", "/line-up/", "/en/lineup/", "/en/line-up/", "/artists", "/en/artists/"];
const TIMES_PATHS = ["/lineup/set-times/day-1/", "/en/set-times/day-1/", "/set-times/", "/timetable", "/en/timetable/", "/schedule"];

async function discover(eds, index) {
  const old = existsSync(SOURCES) ? JSON.parse(readFileSync(SOURCES, "utf8")) : { editions: {} };
  const jobs = [];
  for (const ed of eds) {
    const cands = new Set();
    const src = ed.lineupSource?.url;
    if (src && /^https?:/.test(src) && !/\.(jpe?g|png|webp|gif|pdf)(\?|$)/i.test(src)) cands.add(src);
    if (ed.website) {
      const u = new URL(ed.website), base = u.pathname.replace(/\/[^/]*\.[a-z]+$/, "").replace(/\/(info|info-faq|festival-info)\/?$/, "").replace(/\/$/, "");
      cands.add(ed.website);
      for (const p of [...LINEUP_PATHS, ...TIMES_PATHS]) { cands.add(u.origin + base + p); cands.add(u.origin + p); }
    }
    for (const url of cands) jobs.push({ ed, url });
  }
  const years = [...new Set(eds.flatMap(e => [e.year - 1, e.year]))];
  const results = await byHost(jobs, async j => {
    const r = await get(j.url);
    const sig = r.status === 200 ? pageSignal(r.html, index, years) : null;
    return { id: j.ed.id, asked: j.url, status: r.status, url: r.url, error: r.error, sig, insomniacTimes: /data-timestamp-start=/.test(r.html) };
  });
  const out = { note: "Written by `node scripts/festival-watch.mjs --discover`, then reviewed. Per edition: the official pages the hourly watch reads. Hand edits stay (pinned: true keeps an entry from being rewritten).", editions: {} };
  for (const ed of eds) {
    if (old.editions?.[ed.id]?.pinned) { out.editions[ed.id] = old.editions[ed.id]; continue; }
    const mine = results.filter(r => r.id === ed.id && r.status === 200);
    const seen = new Map(); // final URL → best read; and content hash → first URL
    const byHash = new Set();
    for (const r of mine.sort((a, b) => a.url.length - b.url.length)) {
      if (seen.has(r.url) || byHash.has(r.sig.textHash)) continue;
      seen.set(r.url, r); byHash.add(r.sig.textHash);
    }
    const pages = [...seen.values()].filter(r => !/\.(jpe?g|png|webp|gif|pdf)(\?|$)/i.test(r.url));
    const lineup = pages.filter(r => /line-?up|artist/i.test(r.url) || r.url === ed.lineupSource?.url).map(r => r.url);
    const times = pages.filter(r => /set-?times|timetable|schedule/i.test(r.url)).map(r => r.url);
    const home = ed.website && pages.find(r => r.url.replace(/\/$/, "") === ed.website.replace(/\/$/, ""));
    out.editions[ed.id] = {
      lineup: lineup.length ? lineup : home ? [home.url] : [],
      setTimes: times,
      insomniac: mine.some(r => r.insomniacTimes) || undefined,
      // What each page printed when discovered, for the person reviewing this file.
      seen: Object.fromEntries(pages.map(r => [r.url, `${r.sig.hits.length} known artists, ${r.sig.times} clock times, years ${Object.entries(r.sig.years).filter(([, n]) => n).map(([y, n]) => `${y}×${n}`).join(" ") || "none"}`])),
      unread: !pages.length ? (results.filter(r => r.id === ed.id).map(r => `${r.status || r.error}`).filter((v, i, a) => a.indexOf(v) === i).join(", ") || "no website") : undefined,
    };
    console.log(`${ed.id}: lineup ${out.editions[ed.id].lineup.length}, set-times ${times.length}${out.editions[ed.id].unread ? ` · UNREAD (${out.editions[ed.id].unread})` : ""}`);
  }
  mkdirSync(dirname(SOURCES), { recursive: true });
  writeFileSync(SOURCES, JSON.stringify(out, null, 1) + "\n");
  return { out, results };
}

// ---------- one watch run ----------
// A page last read rendered that now gives almost no names did not render this time: a failed
// read, so the last good one is kept and what changes in between is still reported.
export const lostRender = (prev, cur) => !!prev?.rendered && prev.hits.length >= RENDER_BELOW && cur.hits.length < RENDER_BELOW;
export function comparable(prev, cur) { return prev?.hits && !!prev.rendered === !!cur.rendered ? prev : null; }
async function run(eds, index, state, nowMs, all) {
  const sources = JSON.parse(readFileSync(SOURCES, "utf8")).editions || {};
  const years = [...new Set(eds.flatMap(e => [e.year - 1, e.year]))];
  const jobs = [];
  for (const ed of eds) {
    const s = sources[ed.id];
    if (!s) continue;
    const last = state.editions?.[ed.id]?.checkedAt;
    if (!all && !isDue(ed, last && Date.parse(last), nowMs)) continue;
    for (const url of new Set([...(s.lineup || []), ...(s.setTimes || [])])) jobs.push({ ed, url });
  }
  const reads = await byHost(jobs, async j => ({ ...j, r: await get(j.url) }));
  // Thin plain reads are rendered, four at a time.
  const thin = reads.filter(x => x.r.status === 200 && pageSignal(x.r.html, index, years).hits.length < RENDER_BELOW);
  for (let i = 0; i < thin.length; i += 4)
    await Promise.all(thin.slice(i, i + 4).map(async x => { x.r.renderedHtml = await rendered(x.r.url || x.url); }));
  await closeBrowser();
  if (thin.length) console.log(`Rendered ${thin.length} thin page(s)${(await browserP) ? "" : " (no browser: plain reads kept)"}:\n` + thin.map(x =>
    `  ${x.ed.id} ${x.url}: plain ${pageSignal(x.r.html, index, years).hits.length}, rendered ${x.r.renderedHtml ? pageSignal(x.r.renderedHtml, index, years).hits.length + ` (${x.r.renderedHtml.length} bytes)` : "failed"}`).join("\n"));
  const events = [], checked = new Set(), unrendered = [];
  state.editions ||= {}; state.pages ||= {};
  for (const { ed, url, r } of reads) {
    checked.add(ed.id);
    const key = `${ed.id} ${url}`;
    const prev = state.pages[key] || null;
    if (r.status !== 200) {
      state.pages[key] = { ...(prev || {}), lastStatus: r.status || r.error, failedAt: new Date(nowMs).toISOString(), fails: (prev?.fails || 0) + 1 };
      continue;
    }
    const every = !!sources[ed.id]?.everyImage;
    let cur = pageSignal(r.html, index, years, every);
    if (r.renderedHtml) {
      const r2 = pageSignal(r.renderedHtml, index, years, every);
      const posters = [...new Set([...cur.posters, ...r2.posters])];
      if (r2.hits.length > cur.hits.length) { cur = { ...r2, rendered: true }; r.html = r.renderedHtml; }
      cur.posters = posters; cur.pictured = true; // the pictures a browser adds are in too
    }
    if (lostRender(prev, cur)) {
      state.pages[key] = { ...prev, lastStatus: "not rendered", failedAt: new Date(nowMs).toISOString(), fails: (prev.fails || 0) + 1 };
      unrendered.push(`${ed.id} ${url} (not rendered)`);
      continue;
    }
    // A failed read in between does not count as the "before": compare with the last good read.
    // compareSignals sets its names aside if older reading rules made it.
    // The first rendered read of a page that was read plain before is a first read
    // ("already there"), not an announcement: the names were there, unseen.
    const before = comparable(prev, cur);
    for (const e of compareSignals(ed, url, before, cur)) events.push({ edition: ed.id, name: ed.name, ...e });
    if (/data-timestamp-start=/.test(r.html) && !ed.timed) {
      const { parseDay } = await import("./fetch-insomniac-settimes.mjs");
      const { setTimesEdition } = await import("./audit-lineup-drift.mjs");
      const sets = parseDay(r.html);
      const v = setTimesEdition(r.html, ed.dayUtcMs);
      if (sets.length && v.verdict === "this-edition" && !prev?.insomniacLive)
        events.push({ edition: ed.id, name: ed.name, type: "insomniac-set-times", url, sets: sets.length, firstSight: !before });
      cur.insomniacLive = sets.length > 0 && v.verdict === "this-edition";
    }
    // A picture that was up before is not news when it comes back.
    cur.posters = [...new Set([...cur.posters, ...(prev?.posters || [])])].slice(0, 120);
    if (prev?.pictured) cur.pictured = true;
    state.pages[key] = { ...cur, lastStatus: 200, readAt: new Date(nowMs).toISOString(), fails: 0 };
  }
  for (const id of checked) state.editions[id] = { checkedAt: new Date(nowMs).toISOString() };
  state.lastRun = new Date(nowMs).toISOString();
  return { events, checked: [...checked], reads: reads.length, failed: reads.filter(x => x.r.status !== 200).map(x => `${x.ed.id} ${x.url} (${x.r.status || x.r.error})`).concat(unrendered) };
}

// ---------- report ----------
const LABEL = {
  "lineup-announced": "Lineup announced", "lineup-added": "New names on the lineup", "lineup-dropped": "Acts no longer on the lineup",
  "set-times-published": "Set times published", "set-times-changed": "Set times changed", "insomniac-set-times": "Official set times live (Insomniac pages)",
  "old-lineup-on-page": "Page still shows last edition's lineup", "names-to-check": "May be an act or only a word, please look",
  "poster-new": "New lineup or set-times image",
};
const EDITION = { this: "the page names this edition", other: "the page names another edition or says coming soon", unknown: "the page does not name the edition" };
export const ALERT_TYPES = new Set(["lineup-announced", "lineup-added", "lineup-dropped", "set-times-published", "set-times-changed", "insomniac-set-times", "poster-new"]);
export function renderReport(res, nowIso) {
  const alerts = res.events.filter(e => ALERT_TYPES.has(e.type) && !e.firstSight);
  const already = res.events.filter(e => ALERT_TYPES.has(e.type) && e.firstSight);
  const info = res.events.filter(e => !ALERT_TYPES.has(e.type));
  const line = e => {
    const what = e.names ? `${e.names.length}: ${(e.type === "names-to-check" ? e.names : e.names.slice(0, 30)).join(" · ")}`
      : e.sample ? `${e.count} known artists on the page (${e.newNames} new)${e.overlapWithLastEdition ? `, ${Math.round(e.overlapWithLastEdition * 100)}% also on the last edition` : ""}; ${EDITION[e.edition] || ""}${e.heading ? ` ("${e.heading.slice(0, 60)}")` : ""}: ${e.sample.slice(0, 15).join(" · ")}`
      : e.sets ? `${e.sets} sets on day 1` : e.times ? `${e.times} printed times${e.before ? ` (was ${e.before})` : ""}` : "";
    return `- **${e.name}** (\`${e.edition}\`) — ${LABEL[e.type] || e.type}: ${what}\n  ${e.url}`;
  };
  const md = [`# Festival watch — ${nowIso}`, "",
    `Checked ${res.checked.length} festival editions (${res.reads} page reads${res.failed.length ? `, ${res.failed.length} failed` : ""}). Read-only: nothing in the app changed.`, ""];
  md.push(`## New since the last check (${alerts.length})`, "", ...(alerts.length ? alerts.map(line) : ["Nothing new."]), "");
  if (already.length) md.push(`## Already on the page when the watch first looked (${already.length})`, "",
    "Not alerts: these were there before the watch's first read. Check each against Plursky once.", "", ...already.map(line), "");
  if (info.length) md.push(`## For information (${info.length})`, "", ...info.map(line), "");
  if (res.failed.length) md.push(`## Pages that did not load`, "", ...res.failed.map(f => `- ${f}`), "");
  return { md: md.join("\n"), alerts, already };
}

// ---------- self-test (no network) ----------
async function selfTest() {
  let pass = 0, fail = 0;
  const ok = (l, c) => { if (c) pass++; else { fail++; console.error(`  ✗ ${l}`); } };
  const reg = ["Fred again..", "Peggy Gou", "Sara Landry", "John Summit", "Charlotte de Witte", "Above & Beyond", "Kaskade", "Subtronics",
    "Dom Dolla", "Fisher", "Chris Lake", "Mau P", "Odesza", "Zedd", "Tiësto", "Martin Garrix", "Love", "Ocean", "RL Grime", "ISOxo", "Level Up"]
    .map(name => ({ name, kind: "performer" }));
  const index = buildNameIndex(reg);
  const page = names => `<html><body><nav>Tickets Lineup FAQ Love</nav><h1>Festival 2027</h1>${names.map(n => `<div class="tile">${n}</div>`).join("")}<script>{"old":"Kaskade"}</script></body></html>`;
  const sig = (names, extra = "") => pageSignal(page(names) + extra, index, [2026, 2027]);
  const s = sig(["TIËSTO", "above &amp; beyond", "Chris-Lake"]);
  ok("accents, case, entities and dashes all read the registry name", ["Above & Beyond", "Chris Lake", "Tiësto"].every(n => s.hits.includes(n)));
  ok("a name only inside <script> is not on the page (Kaskade)", !s.hits.includes("Kaskade"));
  ok("a one-word name that is a page word is ignored (Love)", !s.hits.includes("Love"));
  ok("a name is matched word for word, never inside another word (Fisher in 'Fishermen')", !sig(["Fishermen"]).hits.includes("Fisher"));
  ok("a one-word name under 5 letters is not counted (Zedd): too many page words look like one", !sig(["Zedd"]).hits.includes("Zedd"));
  // Real lines from dayzerofestival.com/tulum/ and mexico.edc.com (2026-12-23).
  const lineIndex = buildNameIndex(["Share", "Movement", "SACRED", "THE CHANGE", "Title", "Chlöe", "Chloé Caillet", "Raresh", "Rhadoo", "Satori", "Simon Patterson", "Echoes", "Secret Echoes", "Versa", "FuntCase"].map(name => ({ name, kind: "performer" })));
  const reads = html => knownHits(html, lineIndex).join();
  ok("REAL: a sentence that contains a word an act is named after names no act",
     reads("<p>We are thrilled to share with you an exclusive livestream.</p><p>Firelight, first light, music, movement and human connection come together.</p><p>A sacred ritual where sound, nature and humans meet.</p><p>click the “change sector” button</p>") === "");
  ok("REAL: an unfilled {title} placeholder is not an act", reads("<h3>{title}</h3>") === "");
  ok("REAL: CHLOÉ CAILLET is not Chlöe, and SECRET ECHOES (LIVE) is not Echoes", reads("<li>CHLOÉ CAILLET</li><li>SECRET ECHOES (LIVE)</li>") === "Chloé Caillet,Secret Echoes");
  ok("REAL: names set apart on one line all count (parentheses, commas, B2B, a leading +)",
     reads("<li>RPR SOUNDSYSTEM (RARESH, RHADOO, PETRE INSPIRESCU)</li><li>SATORI (LIVE)</li><li>+ Simon Patterson</li><li>DPMO Presents: beastboi. B2B FuntCase B2B Versa</li>") === "FuntCase,Raresh,Rhadoo,Satori,Simon Patterson,Versa");
  {
    const li = buildNameIndex(["Milagres", "Merchandise", "Damian Lazarus"].map(name => ({ name, kind: "performer" })));
    const hits = html => pageSignal(html, li, [2027]).hits.join();
    const bill = "<li>DAMIAN LAZARUS</li>";
    const menu = `<li id="menu-item-109" class="menu-item menu-item-type-post_type"><a href="https://x.test/milagres/"><span>Milagres</span></a></li>`;
    const footer = `<p><a href="https://x.test/bali/">Bali</a><br /> <a href="https://x.test/milagres/">Milagres</a></p>`;
    ok("REAL: a menu link is not an act, in the menu or repeated in the footer (Day Zero's Milagres)", hits(menu + bill + footer) === "Damian Lazarus");
    ok("a <nav> link is a menu link too (Merchandise)", hits(`<nav><a href="/shop">Merchandise</a></nav>${bill}`) === "Damian Lazarus");
    ok("an act on the bill survives a menu link with the same name", hits(`${menu}${bill}<li>MILAGRES</li>${footer}`) === "Damian Lazarus,Milagres");
    ok("...also when the bill links the act to its own page", hits(`${menu}${bill}<li><a href="https://x.test/artists/milagres/">Milagres</a></li>${footer}`) === "Damian Lazarus,Milagres");
  }
  {
    const li = buildNameIndex(["Chris Lake", "Chris Lorenzo", "Donato Dozzy", "Batu Khan", "Born Dirty", "Cassius", "Jayceeoh", "Clips x Ahoy", "Collabs3000 (Chris Liebing & Speedy J)", "Chris Liebing", "Speedy J",
      "Kaskade", "Subtronics", "Charlotte de Witte", "12th Planet", "Tyler, The Creator", "DPMO Presents: beastboi.", "FuntCase", "Ben Nicky Presents Xtreme", "Ben Nicky", "The Martinez Brothers", "Martinez Brothers",
      "Bonobo", "Bonobo DJ Set", "AKA AKA", "Sterac", "Steve Rachmad", "Above & Beyond", "Movement", "Share", "Dubba D"].map(name => ({ name, kind: "performer" })));
    const is = (label, html, want) => { const got = pageSignal(html, li, [2027]).hits.join(" | "); ok(`${label} (read: ${got || "nothing"})`, got === want); };
    is("A & B names both", "<li>Chris Lake &amp; Chris Lorenzo</li>", "Chris Lake | Chris Lorenzo");
    is("REAL: A & B with one act Plursky does not know names the other", "<li>Donato Dozzy &amp; Batu</li>", "Donato Dozzy");
    is("A & B & C", "<li>Born Dirty &amp; Jaw &amp; Cassius</li>", "Born Dirty | Cassius");
    is("an x inside a name beside an &", "<li>Jayceeoh &amp; Clips x Ahoy</li>", "Clips x Ahoy | Jayceeoh");
    is("REAL: a named project also names its members", "<li>Collabs3000 (Chris Liebing &amp; Speedy J)</li>", "Chris Liebing | Collabs3000 (Chris Liebing & Speedy J) | Speedy J");
    is("an act whose own name has an & is one act", "<li>Above &amp; Beyond</li>", "Above & Beyond");
    is("an act whose own name has a comma, inside a comma list", "<p>Tyler, The Creator, Kaskade, Subtronics</p>", "Kaskade | Subtronics | Tyler, The Creator");
    is("REAL: a name holding 'Presents', in a B2B", "<li>DPMO Presents: beastboi. B2B FuntCase</li>", "DPMO Presents: beastboi. | FuntCase");
    is("REAL: 'A Presents B' names A", "<li>Ben Nicky Presents Xtreme</li>", "Ben Nicky | Ben Nicky Presents Xtreme");
    is("REAL: with and without 'The'", "<li>The Martinez Brothers</li>", "Martinez Brothers | The Martinez Brothers");
    is("REAL: 'aka' separates two names, and is part of one", "<li>Sterac aka Steve Rachmad</li><li>AKA AKA feat. Thalstroem</li>", "AKA AKA | Sterac | Steve Rachmad");
    is("REAL: a line that starts with B2B", "<div>Kaskade</div><div>B2B Dubba D</div>", "Dubba D | Kaskade");
    is("a clock time beside the name", "<li>21:00 Kaskade</li><li>Subtronics 9:30 PM</li>", "Kaskade | Subtronics");
    is("a name wrapped in the source, over spans, or over a <br>", "<h3>Charlotte\n   de Witte</h3>", "Charlotte de Witte");
    is("...over spans", "<h3><span>Charlotte</span> <span>de Witte</span></h3>", "Charlotte de Witte");
    is("...over a <br>", "<h3>Charlotte<br>de Witte</h3>", "Charlotte de Witte");
    is("<br> also sets two acts apart", "<p>Kaskade<br>Subtronics<br>Chris Lake</p>", "Chris Lake | Kaskade | Subtronics");
    is("buttons, bold runs, definition lists and opening blocks end a line", "<button>Kaskade</button><button>Subtronics</button><strong>Chris Lake</strong><strong>Born Dirty</strong><dl><dt>Cassius</dt><dd>Jayceeoh</dd></dl><div>Hello there everyone <h3>Speedy J</h3></div>", "Born Dirty | Cassius | Chris Lake | Jayceeoh | Kaskade | Speedy J | Subtronics");
    is("a name that starts with a digit", "<p>12th Planet, Subtronics, Kaskade</p>", "12th Planet | Kaskade | Subtronics");
    is("a day and a stage beside the name", "<li>Kaskade | Saturday | Main Stage</li><li>Subtronics (Main Stage, Friday)</li>", "Kaskade | Subtronics");
    is("w/ separates two names", "<li>Kaskade w/ Subtronics</li>", "Kaskade | Subtronics");
    is("a set label after the name, bracketed or not", "<li>Kaskade Sunrise Set</li><li>Subtronics (Extended Set)</li><li>Bonobo DJ Set</li>", "Bonobo | Bonobo DJ Set | Kaskade | Subtronics");
    is("a menu that lists the bill's own acts leaves the bill alone", `<nav><a href="/artists/kaskade">Kaskade</a></nav><p><a href="/artists/kaskade">Kaskade</a></p>`, "Kaskade");
    is("an old '<!--' inside a script does not swallow the page", "<script><!--\nx</script><li>Kaskade</li><!-- end -->", "Kaskade");
    is("two ordinary words, one of them an act's name, are not a bill", "<p>Yoga, Movement</p><p>Share: Facebook</p><button>Share</button>", "");
    // One bill, however a site marks it up: every way must read the same names.
    const names = ["Kaskade", "Chris Lake", "Subtronics", "12th Planet"], want = [...names].sort((x, y) => x.localeCompare(y)).join(" | ");
    for (const sep of [", ", " / ", " | ", " • ", " &bull; ", " &middot; ", " &ndash; ", " - ", " ★ ", " * ", " ~ ", " ∙ ", " ► ", " + ", " &amp; ", " and ", " x ", " b2b ", "<br>", "<br/>", '<br class="mobile">', "</span><span>", "</strong> <strong>", "</a><a href=\"/x\">", "</small><small>", "</li><li>", "\n"])
      is(`a bill set apart by ${JSON.stringify(sep)}`, sep === "\n" ? `<pre>${names.join(sep)}</pre>` : `<p>${names.join(sep)}</p>`, want);
    for (const [label, html] of [["a country", "<h3>Kaskade <span>US</span></h3>"], ["a stage", "<li>Kaskade <small>Main Stage</small></li>"], ["a day", "<li>Friday <strong>Kaskade</strong></li>"], ["a kind of set", "<li>Kaskade (K-Pop Set)</li>"]]) is(`${label} beside a name`, html, "Kaskade");
    is("an ordinary word beside a page word", "<p>Music and Movement</p><p>Art, Movement</p><p>Stay connected with Friends</p>", "");
    is("a longer name is not also the shorter one inside it", "<li>Kaskade Chris</li><li>The Movement Project</li>", "");
    is("a biography names acts that are not on the bill", "<p>His music has been supported by Chris Lake, and he has shared the stage with some of the biggest names in the world, from Miami to Ibiza.</p>", "");
    is("a list in <nav> that is the bill", `<nav>${["Kaskade", "Chris Lake", "Subtronics", "12th Planet", "Jayceeoh"].map(n => `<a href="/${n}">${n}</a>`).join("")}</nav>`, "12th Planet | Chris Lake | Jayceeoh | Kaskade | Subtronics");
    is("a menu link to a headliner leaves a full name on the bill", `<nav><a href="/x">Tickets</a><a href="/chris-lake/">Chris Lake</a></nav><p><a href="/chris-lake/">Chris Lake</a></p>`, "Chris Lake");
    // Markup of the lineup pages of Nocturnal Wonderland and Forbidden Kingdom (2026-12-23).
    const song = (name, artist) => `<div class="song amplitude-song-container amplitude-play-pause" data-amplitude-song-index="0"><div class="song__meta"><div class="song__name">${name}</div><div class="song__artist">${artist}</div></div></div>`;
    const player = `<div class="mp__song-playlist">${song("Bass Kick", "Jayceeoh &amp; Clips x Ahoy")}${song("Lose It", "Born Dirty &amp; Jaw &amp; Cassius")}</div>`;
    is("REAL: the artists of the page's music player are not on the bill", `${player}<li>Kaskade</li>`, "Kaskade");
    is("...and one of them billed elsewhere on the page is", `<li>Born Dirty</li>${player}<li>Kaskade</li>`, "Born Dirty | Kaskade");
    is("a player element that is never closed does not hide the bill", `<div class="song"><li>Kaskade</li>`, "Kaskade");
    is("a time, a label or a stage beside a name with an &", "<li>21:00 Above &amp; Beyond</li>", "Above & Beyond");
    is("...after it", "<li>Above &amp; Beyond DJ Set</li>", "Above & Beyond");
    is("a one-word act with its hours and stage", "<li><span>Kaskade</span><span>21:00 - 22:00</span><span>Kinetic Field</span></li>", "Kaskade");
    is("a one-word act with its country, or as a guest", "<li>Kaskade (IE)</li><li>Subtronics (Special Guest)</li><li>Cassius (Day 1)</li>", "Cassius | Kaskade | Subtronics");
    is("a sentence above the bill, in the same paragraph", "<p>The first acts for our 2027 edition are:<br>Kaskade<br>Subtronics<br>Chris Lake<br>Cassius<br>Jayceeoh</p>", "Cassius | Chris Lake | Jayceeoh | Kaskade | Subtronics");
    is("a comment that mentions a script", "<!-- moved the <script> down --><li>Kaskade</li><script>x</script>", "Kaskade");
    is("a WordPress menu inside <nav> that is the bill", `<nav><ul>${["Kaskade", "Cassius", "Subtronics", "Jayceeoh", "Chris Lake"].map(n => `<li class="menu-item"><a href="/${n}">${n}</a></li>`).join("")}</ul></nav>`, "Cassius | Chris Lake | Jayceeoh | Kaskade | Subtronics");
    is("a name printed over two elements", "<div>Charlotte</div><div>de Witte</div>", "Charlotte de Witte");
    is("a biography that lists one-word acts", "<p>His music has been supported by Tiësto, Kaskade, Subtronics, Cassius and Jayceeoh</p>", "");
    is("a page or an act's card that only mentions a playlist is not a player", `<body class="page has-playlist"><section class="lineup playlist"><li class="artist has-song">Kaskade</li></section></body>`, "Kaskade");
    {
      const ix = buildNameIndex(["HOAX (BE)", "BONES (UK)", "Bones", "Da Tweekaz", "Darren Styles", "Da Tweekaz & Darren Styles"].map(name => ({ name, kind: "performer" })));
      ok("a country that is part of a registry name stays part of it", knownHits("<li>HOAX (BE)</li><li>BONES (UK)</li>", ix).join() === "BONES (UK),HOAX (BE)");
      ok("two acts listed one after the other are not also their joint billing", knownHits("<li>Da Tweekaz</li><li>Darren Styles</li>", ix).join() === "Da Tweekaz,Darren Styles");
    }
    is("a set in brackets still names the act, where the registry also has the set", "<li>Bonobo (DJ Set)</li>", "Bonobo");
    {
      // Skyline and Nocturnal Wonderland lineup pages, 2026-12-23.
      const names = ["Future", "future.666", "Nikita", "Nikita, the Wicked", "Tyler", "Skrillex", "Kaskade", "Skrillex, Kaskade"];
      const read = (html, list = names) => knownHits(html, buildNameIndex(list.map(name => ({ name, kind: "performer" })))).join(" | ");
      const page = `<li><a href="/artists/future666/">future.666</a></li><li>Nikita, the Wicked</li>`;
      ok("REAL: future.666 is not also Future, nor Nikita, the Wicked also Nikita", read(page) === "future.666 | Nikita, the Wicked", read(page));
      ok("...nor Future where the registry has no future.666", read("<li>future.666</li>", ["Future"]) === "");
      ok("...and Future and Nikita billed beside them are read", read(page + "<li>Future</li><li>Nikita</li>") === "Future | future.666 | Nikita | Nikita, the Wicked");
      ok("acts joined by a comma are each read", read("<li>Skrillex, Kaskade</li>") === "Kaskade | Skrillex | Skrillex, Kaskade");
    }
    is("an introduction and its list in one sentence", "<p>The first acts for our 2027 edition are: Kaskade, Subtronics, Cassius, Jayceeoh, Chris Lake</p>", "Cassius | Chris Lake | Jayceeoh | Kaskade | Subtronics");
    is("...or with bullets and no colon", "<p>These are the first acts of the 2027 edition • Kaskade • Subtronics • Cassius • Jayceeoh</p>", "Cassius | Jayceeoh | Kaskade | Subtronics");
    for (const c of ["wp-playlist wp-audio-playlist", "artist-playlist", "playlist-wrapper", "artist-modal__playlist"]) is(`a player with the class "${c}"`, `<div class="${c}"><li>Cassius</li></div><li>Kaskade</li>`, "Kaskade");
    {
      const names = ["BONES (UK)", "Bones", "Rhome", "RHOME, TFTI", "RPR SOUNDSYSTEM (RARESH, RHADOO, PETRE INSPIRESCU)", "Raresh", "Rhadoo", "Petre Inspirescu"];
      const read = html => knownHits(html, buildNameIndex(names.map(name => ({ name, kind: "performer" })))).join(" | ");
      ok("a name over two elements, half of it an act", read("<div>BONES</div><div>(UK)</div>").includes("BONES (UK)"));
      ok("REAL: two acts linked apart on Skyline, with a comma", read(`<li><a href="/artists/rhome/">RHOME</a>, <a href="/artists/tfti/">TFTI</a></li>`).includes("Rhome"));
      ok("a named project also names its one-word members", /Raresh.*Rhadoo|Rhadoo.*Raresh/.test(read("<li>RPR SOUNDSYSTEM (RARESH, RHADOO, PETRE INSPIRESCU)</li>").replace(/\([^)]*\)/, "")));
    }
    is("a biography with a colon in it", "<p>She has been a rising force in the scene since 2012. Her sound is built on many styles: house, techno and garage, with support from Kaskade, Cassius, Subtronics and Chris Lake for all of her releases</p>", "");
    is("acts named in the sentence before a colon", "<p>Chris Lake, Speedy J and Donato Dozzy are the first headliners of 2027: tickets on sale Friday</p>", "Chris Lake | Donato Dozzy | Speedy J");
    is("a short line about an act's taste", "<p>For fans of: Kaskade, Subtronics, Cassius</p><p>He has played with: Kaskade, Subtronics, Cassius</p>", "");
    {
      const names = ["Catalyst (Warface)", "Warface", "Rhome", "RHOME, TFTI"];
      const read = html => knownHits(html, buildNameIndex(names.map(name => ({ name, kind: "performer" })))).join(" | ");
      ok("an act with its group in brackets is not also the group", read("<li>Catalyst (Warface)</li>") === "Catalyst (Warface)", read("<li>Catalyst (Warface)</li>"));
      ok("two acts in plain text with a comma, one too short for the index", read("<li>RHOME, TFTI</li>").includes("Rhome"));
    }
    {
      const names = ["Hybrid Minds", "Hybrid Minds (w/ Tempza)", "Myd", "Bonobo", "Bonobo (live band)", "Max Cooper", "Max Cooper (Live/AV)"];
      const read = html => knownHits(html, buildNameIndex(names.map(name => ({ name, kind: "performer" })))).join(" | ");
      ok("an act with a guest or a format in brackets is still the act", read("<li>Hybrid Minds (w/ Tempza)</li><li>Bonobo (live band)</li><li>Max Cooper (Live/AV)</li>")
        === "Bonobo | Bonobo (live band) | Hybrid Minds | Hybrid Minds (w/ Tempza) | Max Cooper | Max Cooper (Live/AV)", read("<li>Hybrid Minds (w/ Tempza)</li><li>Bonobo (live band)</li><li>Max Cooper (Live/AV)</li>"));
    }
    {
      // Introductions and promo lines, each with one-word names, full names and both.
      const lists = [["Kaskade", "Subtronics", "Cassius"], ["Chris Lake", "Speedy J", "Donato Dozzy"], ["Kaskade", "Chris Lake", "Cassius", "Speedy J"]];
      const marks = [l => l.join(", "), l => l.slice(0, -1).join(", ") + " and " + l.at(-1), l => l.join(" • "), l => l.join("<br>")];
      const bills = ["The first DJs to join us are: ", "The first acts for our 2027 edition are: ", "Joining us in 2027: ", "First names for 2027: ", "Phase one of the lineup: ", "We are proud to announce: ", "Say hello to your 2027 headliners: ",
        "Meet the artists of Saturday: ", "Playing at the main stage: ", "Lineup: ", "Calling all fans of techno: ", "This year we welcome:<br>", "<b>Here is who will be with you in May:</b> "];
      const promos = ["For fans of: ", "For fans of ", "If you like: ", "If you like ", "Sounds like: ", "Similar to: ", "He has played with: ", "She has shared the stage with ", "Influences: ", "Influenced by ", "They have collaborated with ", "Has remixed: ", "Remixes for "];
      const wrong = [];
      for (const list of lists) for (const mark of marks) {
        const want = [...list].sort((a, b) => a.localeCompare(b)).join(" | ");
        for (const t of bills) { const got = knownHits(`<p>${t}${mark(list)}</p>`, li).join(" | "); if (got !== want) wrong.push(`${t}${mark(list)} => ${got}`); }
        for (const t of promos) { const got = knownHits(`<p>${t}${mark(list)}</p>`, li).join(" | "); if (got) wrong.push(`${t}${mark(list)} => ${got}`); }
      }
      const links = ["artists like: ", "artists like ", "acts such as: ", "house acts such as ", "names including: ", "the likes of ", "the likes of: ", "other great DJs like: "];
      for (const list of lists) for (const mark of marks) for (const t of promos) for (const link of links) {
        const line = `<p>${t.replace(/[:\s]+$/, " ")}${link}${mark(list)}</p>`, got = knownHits(line, li).join(" | ");
        if (got) wrong.push(`${line} => ${got}`);
        const also = knownHits(line + "<li>Chris Lorenzo</li><li>Speedy J</li>", li).join(" | ");
        if (also !== "Chris Lorenzo | Speedy J") wrong.push(`${line} + billed => ${also}`);
      }
      ok(`${(bills.length + promos.length * (1 + links.length)) * lists.length * marks.length} introductions and promo lines`, !wrong.length, `${wrong.length} wrong:\n      ` + wrong.slice(0, 14).join("\n      "));
      const read = line => knownHits(`<p>${line}</p>`, li).join(" | "), theme = [
        ["Fans of techno can look forward to Chris Lake, Speedy J and Donato Dozzy.", "Chris Lake | Donato Dozzy | Speedy J"], ["If you love house, don't miss Chris Lake", "Chris Lake"],
        ["A new stage inspired by nature, with Chris Lake and Speedy J", "Chris Lake | Speedy J"], ["Fans of Speedy J will love Chris Lake", "Chris Lake"], ["Fans of techno will love acts like Chris Lake and Speedy J", "Chris Lake | Speedy J"], ["Influenced by artists like Speedy J and Chris Lake", ""],
        ["Collaborations with Rihanna, Drake and Chris Lake", ""], ["Shared stages with the legendary Chris Lake", ""], ["In collaboration with Factory 93, we present Chris Lake and Speedy J", "Chris Lake | Speedy J"], ["In collaboration with Speedy J, we present Chris Lake", "Chris Lake"], ["Has remixed Rihanna, Drake, Speedy J and Chris Lake", ""]];
      const off = theme.filter(([line, want]) => read(line) !== want).map(([line]) => line + " => " + read(line));
      ok("a promo line about a genre or a theme still bills its acts", !off.length, off.join("; "));
      const both = knownHits("<p>Chris Lake is back. For fans of Kaskade, Cassius and Speedy J.</p><li>Kaskade</li>", li).join(" | ");
      ok("an act named in a promo line and billed elsewhere counts, as does the act before it", both === "Chris Lake | Kaskade", both);
    }
    {
      const t0 = Date.now();
      for (const t of ["he has also ".repeat(20000), "fans of the big sound ".repeat(20000), "word ".repeat(60000)]) knownHits(`<p>${t}</p>`, li);
      ok("very long text is read in seconds, not minutes", Date.now() - t0 < 10000);
    }
    const crowd = n => Array.from({ length: n }, (_, i) => `Nobody Knows${i}`);
    for (const n of [9, 10, 11, 14]) ok(`one more unknown act does not empty a line (${n} unknown)`, knownHits(`<p>${["Kaskade", "Subtronics", "Cassius", "Jayceeoh", "Bonobo", "Sterac", "Chris Lake", "Born Dirty", "Speedy J", "FuntCase", ...crowd(n)].join(", ")}</p>`, li).length === 10);
    ok("members of a project are split on + too", hitsNotInActs(["Crankdat", "Wooli"], ["Wankdat (Crankdat + Wooli)"]).length === 0);
  }
  {
    // Links to an act's own page, acts named after ordinary words, and words that stand alone.
    const acts = ["Alesso", "Diplo", "Kaskade", "Subtronics", "Chris Lake", "Movement", "HEALTH", "Wednesday", "April", "Merchandise", "Share", "JUNE OF 44", "La June"];
    const li = buildNameIndex(acts.map(name => ({ name, kind: "performer" })));
    const read = html => pageSignal(html, li, [2027]).hits.join(" | ");
    const is = (label, html, want) => { const got = read(html); ok(`${label} (read: ${got || "nothing"})`, got === want); };
    // Not counted, and not lost: listed for a person to look at.
    const unsure = (label, html, names) => { const got = pageSignal(html, li, [2027]).unclear.join(" | "); ok(`${label} (to check: ${got || "nothing"})`, got === names); };
    const link = n => `<a href="/artists/${n.toLowerCase().replace(/ /g, "-")}/">${n}</a>`;
    const items = names => names.map(n => `<li>${n}</li>`).join("");
    const sorted = names => [...names].sort((a, b) => a.localeCompare(b)).join(" | ");
    for (const names of [["Alesso"], ["Alesso", "Diplo", "Kaskade"], ["Alesso", "Diplo", "Kaskade", "Subtronics"], ["HEALTH", "Movement"]])
      is(`${names.length} links to acts' own pages in a menu`, `<nav><a href="/">Home</a><a href="/tickets/">Tickets</a>${names.map(link).join("")}</nav>`, sorted(names));
    is("...in a WordPress menu", `<ul>${["Alesso", "Diplo"].map(n => `<li class="menu-item">${link(n)}</li>`).join("")}</ul>`, "Alesso | Diplo");
    is("a menu link whose address is not that act's page", `<nav><a href="/artists/">Movement</a><a href="/artists/wellness/">Movement</a><a href="/lineup/wednesday/">Wednesday</a></nav>`, "");
    {
      const ed = { id: "x-2027", year: 2027, acts: ["Chris Lake"], timed: 0, prevLineup: [] };
      const at = names => pageSignal(`<nav>${names.map(link).join("")}</nav>`, li, [2027]);
      const ev = compareSignals(ed, "u", at(["Chris Lake"]), at(["Chris Lake", "Alesso", "Diplo", "Kaskade"]));
      ok("three acts added to a menu of artist links are LINEUP-ADDED", ev.length === 1 && ev[0].type === "lineup-added" && ev[0].names.length === 3);
    }
    for (const n of ["HEALTH", "Wednesday", "April", "Merchandise", "Share", "JUNE OF 44", "La June"]) {
      const want = sorted(["Chris Lake", "Kaskade", "Subtronics", n]);
      is(`${n} billed in a list`, items(["Chris Lake", n, "Kaskade", "Subtronics"]), want);
      is(`${n} billed between commas`, `<p>Chris Lake, ${n}, Kaskade, Subtronics</p>`, want);
      const first = `<p>${n}, Chris Lake, Kaskade, Subtronics</p>`;
      if (/^(Wednesday|April)$/.test(n)) unsure(`${n} first on a line may be its day`, first, n);
      else is(`${n} billed first`, first, want);
      is(`${n} billed last in a list`, items(["Chris Lake", "Kaskade", "Subtronics", n]), want);
      if (n === "Share") unsure("a Share link", `<div>${link(n)}</div>`, n);
      else is(`${n} linked to its own page`, `<div>${link(n)}</div>`, n);
    }
    is("the same words as labels", items(["Health", "Safety", "Wednesday", "April", "Merchandise", "Share"]) + "<p>Health, Safety, Merchandise</p><button>Share</button>", "");
    is("a day over its acts", "<h3>Wednesday</h3><ul>" + items(["Kaskade", "Alesso"]) + "</ul><h3>Thursday</h3><ul>" + items(["Diplo"]) + "</ul>", "Alesso | Diplo | Kaskade");
    is("a day before its acts on one line", "<p>Wednesday: Kaskade, Alesso, Diplo</p><p>Wednesday<br>Kaskade<br>Alesso<br>Diplo</p>", "Alesso | Diplo | Kaskade");
    is("days between acts in the same markup", ["Kaskade", "Wednesday", "Alesso", "Thursday", "Diplo"].map(n => `<div>${n}</div>`).join(""), "Alesso | Diplo | Kaskade");
    is("...set apart by line breaks", "<p>Kaskade<br>Wednesday<br>Alesso<br>Thursday<br>Diplo</p>", "Alesso | Diplo | Kaskade");
    is("a Share button on every act's card", ["Kaskade", "Alesso", "Diplo"].map(n => `<div>${n}</div><div>Share</div>`).join(""), "Alesso | Diplo | Kaskade");
    is("a shop heading under the bill", items(["Kaskade", "Alesso"]) + "<h2>Merchandise</h2><h2>Health</h2>", "Alesso | Kaskade");
    is("a heading that is only a word", "<h2>Movement</h2><p>Join our wellness team for yoga and breathwork.</p>", "");
    is("...with a remark, among other headings", "<h2>Movement (wellness)</h2><h2>Yoga</h2><h2>Movement</h2><h2>Food</h2>", "");
    is("...on a page with a bill", items(["Chris Lake", "Kaskade", "Alesso"]) + "<h2>Movement</h2><p>Join our wellness team.</p>", "Alesso | Chris Lake | Kaskade");
    is("...in a list of activities", items(["Yoga", "Movement", "Sauna"]), "");
    unsure("...and it is listed to check", items(["Yoga", "Movement", "Sauna"]), "Movement");
    unsure("a heading right over a bill: a headliner or a stage", `<h1>Movement</h1><ul>${items(["Chris Lake", "Kaskade"])}</ul>`, "Movement");
    is("acts as headings, each over its biography", ["Kaskade", "Movement", "Chris Lake"].map(n => `<h3>${n}</h3><p>Plays on the main stage.</p>`).join(""), "Chris Lake | Kaskade | Movement");
    is("two stages named like acts, each over its own", `<h2>Movement</h2><ul>${items(["Alesso", "Diplo"])}</ul><h2>Subtronics</h2><ul>${items(["Kaskade"])}</ul>`, "Alesso | Diplo | Kaskade");
    is("REAL: the date of a set-times tab (Forbidden Kingdom)", `<div><a href="/lineup/set-times/day-1/">Saturday, April 25</a><a href="/lineup/set-times/day-2/">Sunday, April 26</a></div>`, "");
    is("REAL: a stage named like an act, over its acts (Countdown NYE's Nebula)", `<ul>${items(["Alesso", "Diplo"])}</ul><h2 class="lineup__stage_name">Movement</h2><ul>${items(["Kaskade"])}</ul>`, "Alesso | Diplo | Kaskade");
    const card = n => `<div><a href="/en/lineup/${n.toLowerCase()}"><img alt=""><div>${n}</div><div>Rap</div><div>USA</div><div>Friday</div><div>Main Stage</div></a></div>`;
    is("REAL: one-word acts on cards, far apart among acts Plursky does not know (bbno$)", ["Movement", "Zqx One", "Kaskade", "Zqx Two", "Alesso"].map(card).join(""), "Alesso | Kaskade | Movement");
    // Found by review of the first version of these rules, 2026-12-24.
    const bill = `<ul>${items(["Chris Lake", "Kaskade", "Alesso", "Diplo"])}</ul>`, four = "Alesso | Chris Lake | Diplo | Kaskade", plus = n => sorted(["Alesso", "Chris Lake", "Diplo", "Kaskade", n]);
    is("a stage link in the menu", `<nav><a href="/lineup/movement/">Movement</a></nav>${bill}`, four);
    unsure("...and menu links under /lineup/ that may be stages", `<nav>${["alesso", "diplo", "movement"].map(n => `<a href="/lineup/${n}/">${n}</a>`).join("")}</nav>`, "Alesso | Diplo | Movement");
    is("...with full names among them, so a bill", `<nav>${["chris-lake", "la-june", "june-of-44", "alesso", "movement"].map(n => `<a href="/lineup/${n}/">${n.replace(/-/g, " ")}</a>`).join("")}</nav>`, "Alesso | Chris Lake | JUNE OF 44 | La June | Movement");
    is("an application form and days under /artists/", `<nav>${link("Share")}${link("Wednesday")}<a href="/artists/thursday/">Thursday</a></nav>${bill}`, four);
    for (const n of ["Merchandise", "Share"]) is(`${n} right after the last act`, `<div>Kaskade</div><div>Alesso</div><div>${n}</div><p>Kaskade<br>Alesso<br>Diplo<br>${n}</p>`, "Alesso | Diplo | Kaskade");
    is("Wednesday on Friday's bill", `<h2>Friday</h2><ul>${items(["Chris Lake", "Wednesday", "Kaskade"])}</ul>`, "Chris Lake | Kaskade | Wednesday");
    is("...between commas", "<h2>Friday</h2><p>Chris Lake, Wednesday, Kaskade, Alesso</p>", "Alesso | Chris Lake | Kaskade | Wednesday");
    { const once = `<ul>${items(["Chris Lake", "HEALTH", "Kaskade"])}</ul>`, want = "Chris Lake | HEALTH | Kaskade";
      is("a bill printed twice, for phones and computers", once + once, want);
      is("the same word in the footer", once + "<footer><p>Health</p></footer>", want); }
    is("a label in a B2B", `<ul>${items(["HEALTH b2b Kaskade", "Alesso"])}</ul>`, "Alesso | HEALTH | Kaskade");
    is("a label among acts Plursky does not know", "<p>Kaskade, HEALTH, Alesso, Zqx Aa, Zqx Bb, Chris Lake</p>", "Alesso | Chris Lake | HEALTH | Kaskade");
    is("...in a list", `<ul>${items(["Chris Lake", "Kaskade", "HEALTH", "Zqx Aa"])}</ul>`, "Chris Lake | HEALTH | Kaskade");
    unsure("a label beside one act", "<p>Kaskade, HEALTH</p>", "HEALTH");
    for (const [how, html] of [["marks", "<p>Wednesday | Kaskade | Alesso | Diplo</p>"], ["list items", `<ul>${items(["Wednesday", "Kaskade", "Alesso", "Diplo"])}</ul>`], ["blocks", ["Wednesday", "Kaskade", "Alesso", "Diplo"].map(n => `<div>${n}</div>`).join("")]])
      is(`a day over its acts, in the same ${how}`, html, "Alesso | Diplo | Kaskade");
    for (const [how, html] of [["after the name", items(["Chris Lake 20:00", "HEALTH 21:00", "Kaskade 22:00"])], ["before it", items(["9:00 PM Chris Lake", "10:00 PM HEALTH", "11:00 PM Kaskade"])],
      ["in a tag of its own", ["Chris Lake", "HEALTH", "Kaskade"].map(n => `<li><span>21:00</span><span>${n}</span></li>`).join("")]])
      is(`a label with its set time ${how}`, `<table>${html}</table>`, "Chris Lake | HEALTH | Kaskade");
    unsure("a label in a table cell", ["Chris Lake", "HEALTH", "Kaskade"].map(n => `<tr><td>21:00</td><td>${n}</td></tr>`).join(""), "HEALTH");
    unsure("a label in a block of its own, outside a list", ["Kaskade", "HEALTH", "Alesso"].map(n => `<div class="artist artist-${n.toLowerCase()}">${n}</div>`).join(""), "HEALTH");
    for (const href of ["/artists/m%C3%B6vement/", "/artists/movement-2/", "/artists/movement.html"]) is(`an artist page at ${href}`, `<h2><a href="${href}">Movement</a></h2>`, "Movement");
    is("...without quotes around the address", "<nav><a href=/artists/movement/>Movement</a></nav>", "Movement");
    {
      const ed = { id: "x-2027", year: 2027, acts: ["Chris Lake", "HEALTH", "Kaskade", "Alesso"], timed: 0, prevLineup: [] };
      const at = html => pageSignal(html, li, [2027]), was = at("<p>Chris Lake, HEALTH, Kaskade, Alesso</p>");
      const now = at("<p>Chris Lake, Kaskade, Alesso</p><p>Health</p>"), gone = at("<p>Chris Lake, Kaskade, Alesso</p>");
      const said = (a, b, of = ed) => compareSignals(of, "u", a, b).map(e => `${e.type}: ${e.names}`).join("; ");
      ok("an act still printed, no longer clearly billed, is listed to check, not LINEUP-DROPPED", was.hits.includes("HEALTH") && said(was, now) === "names-to-check: HEALTH", said(was, now));
      ok("...and is listed again when the page stops printing it", said(now, gone) === "names-to-check: HEALTH", said(now, gone));
      // Third review: every change is an alert or listed to check, and words alone are never an alert.
      const bill = `<ul>${items(["Chris Lake", "Kaskade", "Alesso", "HEALTH"])}</ul>`, plusWords = html => said(at(bill), at(bill + html));
      for (const [how, html] of [["a footer", `<footer><ul>${items(["Movement", "Diplo", "Subtronics", "Contact"])}</ul></footer>`], ["stages with a description", ["Movement", "Diplo", "Subtronics"].map(n => `<h3>${n}</h3><p>A new home for house.</p>`).join("")],
        ["stages with one act each", ["Movement", "Diplo", "Subtronics"].map(n => `<h2>${n}</h2><ul><li>Kaskade</li></ul>`).join("")]])
        ok(`words that are also acts, in ${how}, are listed to check and no alert`, plusWords(html) === "names-to-check: Diplo,Movement,Subtronics", plusWords(html));
      ok("three acts added, one by its full name, are LINEUP-ADDED", plusWords(`<ul>${items(["La June", "Diplo", "Subtronics"])}</ul>`) === "lineup-added: Diplo,La June,Subtronics", plusWords(`<ul>${items(["La June", "Diplo", "Subtronics"])}</ul>`));
      const linkedBill = n => `<ul>${["Chris Lake", "La June", "JUNE OF 44"].map(x => `<li><a href="/lineup/${x.toLowerCase().replace(/ /g, "-")}/">${x}</a></li>`).join("")}</ul>${n}`, all = { ...ed, acts: ["Chris Lake", "La June", "JUNE OF 44"] };
      const st = said(at(linkedBill("")), at(linkedBill(`<nav>${["movement", "diplo", "subtronics"].map(n => `<a href="/lineup/${n}/">${n}</a>`).join("")}</nav>`)), all);
      ok("stage links under /lineup/ beside a linked bill are no alert", st === "names-to-check: Diplo,Movement,Subtronics", st);
      const heads = at(["Movement", "Diplo", "Subtronics"].map(n => `<h3>${n}</h3><ul>${items(["Chris Lake", "Kaskade", "Alesso", "HEALTH"])}</ul>`).join("")), full = at(`<ul>${items(["Chris Lake", "Kaskade", "Alesso", "HEALTH", "Movement", "Diplo", "Subtronics"])}</ul>`);
      ok("headliners over a support list, later billed in the list, are listed to check", said(heads, full) === "names-to-check: Diplo,Movement,Subtronics", said(heads, full));
      // Fourth review.
      const shared = { ...ed, acts: ["Chris Lake", "Kaskade", "Alesso", "HEALTH", "Movement B2B Zedd"] }, solo = said(at(bill + "<ul><li>Movement B2B Zedd</li></ul>"), at(bill), shared);
      ok("an act gone from a shared set whose partner the reader does not know", solo === "names-to-check: Movement", solo);
      const none = { ...ed, acts: [] }, tease = said(at("<p>Soon</p>"), at(`<ul>${items(["Kaskade", "Subtronics", "Movement"])}</ul>`), none);
      ok("a few one-word acts on a page Plursky has no lineup for", tease === "names-to-check: Kaskade,Movement,Subtronics", tease);
      const { reader, unclear, own, single, ...old } = at(bill), turn = said({ ...old, reader: 1 }, at(bill + `<ul>${items(["Movement", "Diplo", "Subtronics"])}</ul>`));
      ok("one-word acts added since a read by the older rules", turn === "names-to-check: Diplo,Movement,Subtronics", turn);
      ok("...and nothing when none were", said({ ...old, reader: 1 }, at(bill)) === "", said({ ...old, reader: 1 }, at(bill)));
      {
        const many = [..."ABCDEFGHIJKLMN"].map(c => `Zqword${c}`), more = buildNameIndex([...acts, ...many, "New York"].map(name => ({ name, kind: "performer" })).concat({ name: "Bjarki - Live", aliases: ["BJARKI"], kind: "performer" }));
        const see = (a, b, of) => compareSignals(of, "u", pageSignal(a, more, [2027]), pageSignal(b, more, [2027])).map(e => e.type + ":" + (e.names || []).length).join();
        ok("an act printed as one word, whatever its registry name", see(bill, bill + "<ul><li>BJARKI</li></ul>", ed) === "names-to-check:1", see(bill, bill + "<ul><li>BJARKI</li></ul>", ed));
        for (const n of ["BJARKI", "New York"]) { const got = see(bill, bill + `<ul>${items([n, "Movement", "Diplo"])}</ul>`, ed); ok(`${n} does not make two other words an alert`, got.startsWith("names-to-check:"), got); }
        const words = see("<p>Soon</p>", `<ul>${items(many)}</ul>`, none), real = see("<p>Soon</p>", `<ul>${items([...many, "Chris Lake"])}</ul>`, none);
        ok("one-word names alone never announce a lineup", words === "names-to-check:14", words);
        ok("...and with a full name among them they do", real.startsWith("lineup-announced"), real);
        // Fifth review.
        const far = buildNameIndex([...acts, ...many, "Doors Open", "Overmono", "Fjaak"].map(name => ({ name, kind: "performer" })).concat([["2manydjs - DJ set", "2MANYDJS"], ["Overmono", "Overmono Live"], ["Fjaak", "Fjaak Live"]].map(([name, a]) => ({ name, aliases: [a], kind: "performer" }))));
        const page = html => pageSignal(html, far, [2027]), ul = names => `<ul>${items(names)}</ul>`, tell = (a, b, of) => compareSignals(of, "u", a, b).map(e => `${e.type}: ${e.names || e.newNames}`).join("; ");
        const door = tell(page(bill), page(bill + ul(["Doors Open", "Movement", "Diplo"])), ed);
        ok("an everyday phrase that is also an act does not make an alert", door === "names-to-check: Diplo,Doors Open,Movement", door);
        const step = page(ul(many)), later = tell(step, page(ul([...many, "Chris Lake", "La June"])), none);
        ok("a lineup published in two steps, one-word names first, is announced in full", later === "lineup-announced: 16", later);
        ok("...and once only", tell(page(ul([...many, "Chris Lake"])), page(ul([...many, "Chris Lake", "La June"])), none) === "");
        const prose = "<p>Fjaak live is a show you must not miss, it will be at the club and you can see it there</p>", talk = tell(page(prose + bill), page(prose + bill + ul(["Fjaak", "Movement", "Diplo"])), ed);
        ok("a longer name in a sentence does not make the one word sure", talk === "names-to-check: Diplo,Fjaak,Movement", talk);
        const { reader: r1, unclear: u1, own: o1, single: s1, ...was14 } = step, rules = tell({ ...was14, reader: 1 }, page(ul([...many, "Movement", "Diplo"])), none);
        ok("one-word names added across a change of rules, on a page with no lineup in Plursky", rules === "names-to-check: Diplo,Movement", rules);
        for (const card of ["<li>Overmono (Live)</li>", "<h3>Overmono</h3><p>Live</p>"]) { const got = tell(page(bill), page(bill + card), ed); ok(`a set label is not a second word: ${card}`, got === "names-to-check: Overmono", got); }
        const alias = tell(page(bill), page(bill + `<ul><li><a href="/artists/2manydjs/">2MANYDJS</a></li>${items(["Movement", "Diplo"])}</ul>`), ed);
        ok("an artist page linked under another spelling of the name", alias.startsWith("lineup-added"), alias);
        // Ultra Europe and Insomniac's sites carry a country picker once rendered, and many countries are acts too.
        const world = buildNameIndex(["Chris Lake", "Dom Dolla", "Jordan", "Afghanistan", "Djibouti", "Indian Ocean", "Czech"].map(name => ({ name, kind: "performer" })));
        const names = new Intl.DisplayNames(["en"], { type: "region" }), lands = [..."AF AL DZ AD AO AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BR BN BG BI KH CM CA CL CN CO CR HR CU CY DK DJ DM EC EG SV".split(" ").map(c => names.of(c)), "Czech Republic", "British Indian Ocean Territory", "Jordan"].sort();
        for (const [what, picker] of [["a country picker", `<select>${lands.map(n => `<option>${n}</option>`).join("")}</select>`], ["a phone-code picker", `<ul>${lands.map(n => `<li><span>${n}</span><span>+253</span></li>`).join("")}</ul>`]]) {
          const got = pageSignal(`${items(["Chris Lake", "Dom Dolla", "Jordan"]).replace(/^/, "<ul>")}</ul><form>${picker}</form>`, world, [2027]);
          ok(`${what} is no bill, and the bill beside it is read`, got.hits.join() === "Chris Lake,Dom Dolla,Jordan" && !(got.unclear || []).length, `${got.hits} / ${got.unclear}`);
        }
        const few = pageSignal(`<ul>${items(["Chris Lake", "Dom Dolla", "Jordan", "Djibouti", "Afghanistan"])}</ul>`, world, [2027]).hits.join();
        ok("acts named for countries still count on a bill", few === "Afghanistan,Chris Lake,Djibouti,Dom Dolla,Jordan", few);
        // Sixth review: real bills that were lost whole.
        const wide = buildNameIndex(["Chris Lake", "Dom Dolla", "Sara Landry", "Alesso", "Disco Lines", "ACRAZE", "Alok", "Above & Beyond", "OceanLab", "Chase & Status", "Kaskade", "The Change", "The Wedding Present", "Icona Pop & Zqa"].map(name => ({ name, kind: "performer" })));
        const read = html => pageSignal(html, wide, [2027]).hits.join();
        const latin = ["Los Rivera de Chile", "Chris Lake", "Hijos de la Luna", "Banda del Sol", "Dom Dolla", "Los Primos por Vida", "Sara Landry", "Grupo de la Costa", "Voces del Rio"];
        for (const mark of ["<br>", " • ", ", "]) ok(`a bill in one paragraph, most of its acts unknown (${mark})`, read(`<p>${latin.join(mark)}</p>`) === "Chris Lake,Dom Dolla,Sara Landry", read(`<p>${latin.join(mark)}</p>`));
        const join = read("<p>Join us February 20-21, 2027 at Julian B. Lane Riverfront Park for an intimate, 21+ waterfront experience featuring Alesso, Disco Lines, ACRAZE, Alok, &amp; MORE!</p>");
        ok("an announcement sentence that ends in its bill", join === "ACRAZE,Alesso,Disco Lines", join);
        for (const bio of ["He has spent a decade on the road and in the studio, and his debut album featuring Alesso, Disco Lines, Chris Lake, and Dom Dolla was out in 2019.", "She was born in Leeds, raised by her aunt, and has been on tour for most of her life with the band that she and her brother founded, Chris Lake says."])
          ok("a biography still bills nobody: " + bio.slice(0, 30), read(`<p>${bio}</p>`) === "", read(`<p>${bio}</p>`));
        const songs = `<p>Zq Oaks makes energetic, celebratory music blending Euro-dance, electro-house, trance, garage, disco, funk, soul, techno, jazz, dub, rap, grime, folk, rock, ska, punk, metal, blues, and pop. The Austrian-born, Berlin-based producer emerged in 2021, but his career truly took off a few years later, when songs like 2023's "Spectrum (Chris Lake) " and 2024's "Tsunami" (with Alok) streamed in the millions. He scored success in the U.K. and Germany with his 2025 singles "Running" and<br>"Borderline" (with Lavinia), and continued issuing songs like "Oh's" (with Dom Dolla)</p>`;
        ok("a biography of many short pieces is still a biography", read(songs) === "", read(songs));
        // Seventh review: Ultra's own news pages.
        const tracks = ["Chris Lake vs. Da Zq – Meet Her", "Dom Dolla &amp; Zqo – Maldad", "Alesso – In the Zq", "Sara Landry – Of the Night", "Zq One – To Be", "Kaskade – On It", "Zq Two – By You", "OceanLab – Her"];
        const others = "Hijos de la Luna, Banda del Sol, Voces del Rio, Los Primos, Grupo de la Costa, Zq Uno";
        for (const [what, news] of [["a numbered track list", tracks.map((t, i) => `${i + 1}. ${t}`).join("<br>")], ["a track list", tracks.join("<br>")], ["the acts of an album", `The new album, Chris Lake, Dom Dolla, ${others}, Alesso`],
          ["a sentence of linked names", `Out now is the one that you and they have been on: <a>Chris Lake</a> <a>Dom Dolla</a> <a>Alesso</a> <a>Zq</a> <a>of the</a> <a>Zqa</a> <a>for you</a> <a>Zqb</a> <a>by</a> <a>Zqc</a> <a>to the</a> <a>Zqd</a> <a>from</a> <a>Zqe</a>`],
          ["short tracks", ["Chris Lake – To Her", "Dom Dolla – Of It", "Alesso – In the Zq", "Sara Landry – By You", "Zqa – To Be", "Kaskade – On It", "Zqb – By You", "OceanLab – For Her"].join("<br>")],
          ["a sentence with one long part", "Chris Lake, Zqa, Zqb, Zqc, Zqd, Zqe, Zqf, Zqg, Zqh, Zqi, Zqj, Zqk, and that is all we can say for now of the plans they have for this year in the city by the sea with you"],
          ["a sentence of middling parts", "It was for the Zqa team, Chris Lake, and for the Zqb team, Dom Dolla, but they were of one mind, and she had to go, so he was in the lead, as it is in life, for they are what they are"],
          ["a film", "Go behind the scenes with the people who built it for you, featuring Chris Lake, Dom Dolla, Alesso."],
          ["a video series", "Part 2 of the Zq TV show, UNCUT MIAMI is out now featuring Chris Lake, Dom Dolla, Alesso, Zq James. They unveil their lives before they become the legendary DJs they are today."]])
          ok(`not a bill: ${what}`, read(`<p>${news}</p>`) === "", read(`<p>${news}</p>`));
        ok("an act named for its songs hides no bill", read(`<p>${latin.concat("Lemurian Folk Songs").join(", ")}</p>`) === "Chris Lake,Dom Dolla,Sara Landry");
        const run = "Out for you – Chase &amp; Status Zq it is – Icona Pop &amp; Zqa Zq of it – Above &amp; Beyond Zq to the";
        ok("a track list with no marks between its tracks bills nobody", read(`<p>${run}</p>`) === "", read(`<p>${run}</p>`));
        const long = "Join us June 5, she has been with you and for the " + "with them of the ".repeat(8000), began = Date.now(); read(`<p>${long}</p>`);
        ok("a long text is read in good time", Date.now() - began < 3000, `${Date.now() - began} ms`);
        const withs = "Chris Lake, Dom Dolla, Zq One, Sara Landry, Zq Two, with Alesso, Kaskade, ACRAZE, and Disco Lines";
        ok("a bill that says with before its last names keeps them all", read(`<p>${withs}</p>`) === read(`<p>${withs.replace("with ", "")}</p>`) && read(`<p>${withs}</p>`).split(",").length === 7, read(`<p>${withs}</p>`));
        for (const [text, want] of [["Above &amp; Beyond Acoustic", "Above & Beyond"], ["Above &amp; Beyond present OceanLab", "Above & Beyond,OceanLab"], ["Fri Chase &amp; Status", "Chase & Status"], ["Fri The Wedding Present", "The Wedding Present"], ["Chase &amp; Status present RTRN II Jungle", "Chase & Status"], ['The "change sector" button', ""]])
          ok(`a name with a mark in it, beside another word: ${text}`, read(`<li>${text}</li>`) === want, read(`<li>${text}</li>`));
        for (const open of ["A weekend inspired by nature with", "A new stage inspired by Berlin with", "A weekend inspired by nature,", "For lovers of techno,", "FOR FANS OF TECHNO,"])
          ok(`a theme before the bill: ${open}`, read(`<p>${open} Chris Lake, Dom Dolla, Sara Landry, Alesso</p>`) === "Alesso,Chris Lake,Dom Dolla,Sara Landry", read(`<p>${open} Chris Lake, Dom Dolla, Sara Landry, Alesso</p>`));
        for (const taste of ["For fans of: Zqunknown, Chris Lake, Dom Dolla", "Inspired by Zqunknown, Chris Lake and Dom Dolla"]) ok(`acts named for taste: ${taste}`, read(`<p>${taste}</p>`) === "", read(`<p>${taste}</p>`));
        const row = renderReport({ events: [{ type: "names-to-check", name: "X", edition: "x", url: "u", names: Array.from({ length: 45 }, (_, i) => "N" + i) }], checked: [], failed: [], reads: 0 }, "now").md;
        ok("the report prints every name to check", row.includes("N44"));
      }
      const topic = "<h2>Movement</h2><p>Join us</p>", oursToo = { ...ed, acts: [...ed.acts, "Movement"] };
      ok("one of our acts that stays unclear is listed once, not on every read", said(at(bill + topic), at(bill + topic + "<p>News</p>"), oursToo) === "");
      ok("after a change of rules, an unclear word or act is not news", said({ ...old, reader: 1 }, at(bill + topic)) === "" && said({ ...old, reader: 1, hits: [...old.hits, "Movement"] }, at(bill + topic), oursToo) === "");
      const lost = said(at(bill + "<h1>Movement</h1><ul><li>La June</li><li>JUNE OF 44</li></ul>"), at("<p>Page not found</p>"), { ...ed, acts: [...ed.acts, "Movement", "La June", "JUNE OF 44"] });
      ok("a page that lost most of its names broke, and lists nothing", lost === "", lost);
      const nav = `<nav><a href="/movement/">Movement</a></nav>`, mine = { ...ed, acts: [...ed.acts, "Movement"] }, off = said(at(nav + `<ul>${items(["Chris Lake", "Kaskade", "Alesso", "HEALTH", "Movement"])}</ul>`), at(nav + bill), mine);
      ok("an act taken off the bill, its name still in the menu, is listed to check", off === "names-to-check: Movement", off);
      { const g = compareSignals(ed, "u", was, gone).map(e => `${e.type}: ${e.names}`).join("; "); ok("...and a one-word act the page no longer prints is listed to check, not reported as dropped", g === "names-to-check: HEALTH", g); }
      // Seventh review: no one-word name goes unseen, and none is reported as dropped.
      {
        const wide = buildNameIndex(["Chris Lake", "Dom Dolla", "Sara Landry", "Alesso", "Diplo", "Kaskade", "Subtronics", "Doors Open"].map(name => ({ name, kind: "performer" })));
        const page = html => pageSignal(html, wide, [2027]), sureBill = "<p>Chris Lake, Dom Dolla, Sara Landry</p>", of = { ...ed, acts: ["Chris Lake", "Dom Dolla", "Sara Landry"] };
        const tell = (a, b, e = of) => compareSignals(e, "u", page(a), page(b)).map(x => `${x.type}: ${x.names || x.newNames}`).join("; ");
        for (const row of ["Diplo Kaskade Subtronics", "DIPLO KASKADE SUBTRONICS", "2027 Lineup Diplo Kaskade Subtronics", "Friday Diplo Kaskade Subtronics", "Diplo Zqunknown Kaskade Subtronics", "Diplo+Kaskade+Subtronics", "Joining us are Diplo, Kaskade and Subtronics",
          "diplo kaskade subtronics", "2027 lineup diplo kaskade subtronics", "friday diplo kaskade subtronics", "diplo zqunknown kaskade subtronics", "Zqunknown diplo kaskade subtronics", "joining us are diplo, kaskade and subtronics"]) {
          const got = tell(sureBill, sureBill + `<p>${row}</p>`); ok(`one-word names in a plain line: ${row}`, got === "names-to-check: Diplo,Kaskade,Subtronics", got);
        }
        for (const row of ["we love the diplo sound and more to come", "all of our kaskade fans will be in the front for subtronics"]) {
          const got = tell(sureBill, sureBill + `<p>${row}</p>`); ok(`lowercase names in a sentence are no list: ${row}`, got === "", got);
        }
        const same = tell(sureBill, "<p>Chris Lake, Dom Dolla, Sara Landry, Diplo Kaskade Subtronics</p>");
        ok("one-word names added to the end of a sure bill", same === "names-to-check: Diplo,Kaskade,Subtronics", same);
        const list = names => `<ul>${items(names)}</ul>`, rest = ["Chris Lake", "Dom Dolla", "Sara Landry"], four = { ...of, acts: ["Alesso", ...rest] };
        const lost = tell(list(["Alesso", ...rest]), list(rest), four);
        ok("a one-word act gone from a sure bill is listed to check, and is no alert", lost === "names-to-check: Alesso", lost);
        const phrase = tell(list(["Doors Open", ...rest]), list(rest), { ...of, acts: ["Doors Open", ...rest] });
        ok("an everyday phrase gone from the bill is listed to check", phrase === "names-to-check: Doors Open", phrase);
        const own = tell(list(rest) + '<a href="/artists/alesso/">Alesso</a>', list(rest), four);
        ok("one that was linked to its own artist page is LINEUP-DROPPED", own === "lineup-dropped: Alesso", own);
        const full = tell(list(["Alesso", ...rest]), list(["Alesso", "Chris Lake", "Dom Dolla"]), four);
        ok("a full name gone from the bill is LINEUP-DROPPED", full === "lineup-dropped: Sara Landry", full);
      }
      const check = compareSignals(ed, "u", gone, at("<p>Chris Lake, Kaskade, Alesso</p><h2>Movement</h2><p>Join us</p>"));
      ok("a new word that may be an act is listed to check, and is no alert", check.length === 1 && check[0].type === "names-to-check" && check[0].names.join() === "Movement" && !ALERT_TYPES.has("names-to-check"));
    }
    is("a set label beside a word that is also a label", "<li>HEALTH (LIVE)</li><li>Kaskade</li><li>Chris Lake</li>", "Chris Lake | HEALTH | Kaskade");
    // Found by the second review, 2026-12-24.
    for (const nl of ["&#10;", "&#xA;", "&#13;&#10;"]) is(`acts set apart by ${nl}`, `<p>Kaskade${nl}Subtronics${nl}Alesso</p>`, "Alesso | Kaskade | Subtronics");
    for (const [how, html] of [["words after the other day", ["Tuesday Pre-Party", "Kaskade", "Wednesday", "Alesso", "Chris Lake", "Thursday - Day 2", "Diplo"].map(n => `<div>${n}</div>`).join("")],
      ["a list with short days", `<ul>${items(["Thu", "Kaskade", "Alesso", "Wednesday", "Chris Lake", "Diplo"])}</ul>`], ["short days in a paragraph", "<p>Tue: Kaskade, Alesso<br>Wednesday: Chris Lake, Diplo</p>"]])
      { is(`a day header, ${how}`, html, four); unsure("...and the day is listed to check", html, "Wednesday"); }
    unsure("a month header", ["Chris Lake", "April", "Kaskade", "May 2027", "Alesso"].map(n => `<div>${n}</div>`).join(""), "April");
    is("a footer with a word that is also an act", `${bill}<ul>${items(["Contact", "Movement", "Merchandise", "Health"])}</ul>`, plus("Movement"));
    is("...in blocks after the acts", ["Chris Lake", "Kaskade", "Alesso", "Diplo", "Health", "Zqx", "Contact"].map(n => `<div>${n}</div>`).join(""), four);
    is("a shop heading inside a paragraph", "<p>Chris Lake, Kaskade<br>Merchandise: Alesso, Diplo</p>", four);
    unsure("...set apart by another mark than the acts", "<p>Chris Lake, Kaskade - Merchandise: Alesso, Diplo</p>", "Merchandise");
    unsure("two days between commas", "<p>Chris Lake, Thu, Kaskade, Wednesday, Alesso, Diplo</p>", "Wednesday");
    unsure("a list of one-word names only, as footers have", `${bill}<ul>${items(["Movement", "Subtronics", "Merchandise"])}</ul>`, "Merchandise");
    is("a day's programme", `<ul>${items(["Wednesday feat. Chris Lake", "Friday feat. Kaskade"])}</ul><p>April w/ Alesso</p><p>Wednesday presents Diplo</p>`, four);
    is("a shop menu of words that are also acts", `<nav><ul>${["Movement", "Merchandise", "Health", "Share", "April", "Tickets", "FAQ"].map(n => `<li><a href="/${n.toLowerCase()}">${n}</a></li>`).join("")}</ul></nav>${bill}`, four);
    is("a sentence with a label after a taste phrase", "<p>If you love Wednesday nights, come see Chris Lake</p><p>If you like April showers, join Chris Lake</p>", "Chris Lake");
    unsure("an act on the bill that the menu links to the same address", `<nav><a href=/kaskade/>Kaskade</a></nav><li><a href=/kaskade/>Kaskade</a></li><li>Chris Lake</li><li>Alesso</li>`, "Kaskade");
    {
      const few = ["Kaskade", "Alesso", "Diplo", "Subtronics", "Movement"], more = [...acts.map(name => ({ name, kind: "performer" })), { name: "House Music", kind: "performer" }];
      const cards = pageSignal(few.map(n => `<h3>${n}</h3><p>House Music</p>`).join(""), buildNameIndex(more), [2027]).hits.join(" | ");
      ok("acts on cards, each over a genre that is also an act's name", few.every(n => cards.includes(n)), cards);
      const ed = { id: "x-2027", year: 2027, acts: ["Chris Lake", "La June", "Kaskade", "JUNE OF 44"], timed: 0, prevLineup: [] }, at = html => pageSignal(html, li, [2027]);
      const stages = under => ["Movement", "Alesso", "Diplo"].map(n => `<h2>${n}</h2>${under}<ul>${items(["Chris Lake", "La June", "Kaskade", "JUNE OF 44"])}</ul>`).join("");
      for (const under of ["<div>14:00 - 23:00</div>", "<p>Hosted by us</p>"]) {
        ok("a line under a stage's name does not make it an act", at(stages(under)).unclear.length === 3, at(stages(under)).hits.join());
        ok("...and is no alert", compareSignals(ed, "u", at(stages("")), at(stages(under))).length === 0);
      }
      const was = at("<h1>Movement</h1><ul>" + items(["Chris Lake", "Kaskade"]) + "</ul>"), sure = { ...was, hits: [...was.hits, "Movement", "Alesso", "Diplo"], single: ["Kaskade", "Movement", "Alesso", "Diplo"], unclear: [] };
      ok("names listed to check that now count are no alert", !compareSignals(ed, "u", { ...was, unclear: ["Movement", "Alesso", "Diplo"] }, sure).some(e => ALERT_TYPES.has(e.type)));
      ok("stage links in a menu are no alert", !compareSignals(ed, "u", at(bill), at(`<nav>${["movement", "subtronics", "diplo"].map(n => `<a href="/lineup/${n}/">${n}</a>`).join("")}</nav>${bill}`)).some(e => ALERT_TYPES.has(e.type)));
    }
    for (const [how, html] of [["in a list", items(["Chris Lake 8PM", "Wednesday 9PM", "Kaskade 10PM"])], ["on one line", "<p>Chris Lake 8PM, Wednesday 9PM, Kaskade 10PM</p>"]]) {
      const got = pageSignal(html, li, [2027]); ok(`an act named after a day, with its hour ${how}, is never lost`, [...got.hits, ...got.unclear].includes("Wednesday"));
    }
    unsure("a label the menu links to the same address as the bill", `<nav><a href="/health">HEALTH</a></nav><ul>${items(["Chris Lake", '<a href="/health">HEALTH</a>', "Kaskade"])}</ul>`, "HEALTH");
    for (const tag of ["div", "h3", "p"]) is(`a bill whose items wrap the name in <${tag}>`, `<ul>${["Chris Lake", "HEALTH", "Kaskade", "Alesso"].map(n => `<li><${tag}>${n}</${tag}></li>`).join("")}</ul>`, "Alesso | Chris Lake | HEALTH | Kaskade");
    is("a list inside a list item", `<ul><li>Chris Lake<ul><li>Yoga</li></ul></li>${items(["HEALTH", "Kaskade", "Alesso"])}</ul>`, "Alesso | Chris Lake | HEALTH | Kaskade");
    for (const rest of [" - deep hypnotic grooves", " | Melodic Techno | Berlin based duo"]) is(`a linked act with "${rest}" beside it`, `<p>${link("Movement")}${rest}</p>`, "Movement");
    is("a heading linked to the act's own page", `<h2>${link("Movement")}</h2><p>Plays on the main stage.</p>`, "Movement");
  }
  ok("one word of a comma list of ordinary things is not an act", reads("<p>Yoga, Movement, workshops, food</p>") === "");
  ok("REAL: an act billed as A + B is on the page when A and B are listed apart", actsOnPage(["John Askew + Simon Patterson"], ["John Askew", "Simon Patterson"]).length === 1 && !actsOnPage(["John Askew + Simon Patterson"], ["John Askew"]).length);
  ok("a member of a billed project is not a new name", hitsNotInActs(["Raresh", "Rhadoo", "Satori"], ["RPR SOUNDSYSTEM (RARESH, RHADOO, PETRE INSPIRESCU)"]).join() === "Satori");
  ok("every read says which rules made it", sig([]).reader === READER);
  ok("clock times are counted; years, prices and scores are not", sig([], "<p>9:30 PM 21:30 10h15 2027 $129.99 3-1 24:00</p>").times === 3);
  const stub = { id: "x-2027", year: 2027, acts: [], timed: 0, prevLineup: ["Kaskade", "Zedd", "RL Grime", "ISOxo", "Level Up", "Ocean", "Odesza", "Fisher", "Mau P", "Subtronics", "Dom Dolla", "Chris Lake", "Charlotte de Witte"] };
  const teaser = sig(["Fred again..", "Peggy Gou"]);
  const full = sig(["Fred again..", "Peggy Gou", "Sara Landry", "John Summit", "Charlotte de Witte", "Above & Beyond", "Subtronics", "Dom Dolla", "Fisher", "Chris Lake", "Mau P", "Odesza", "Tiësto", "Martin Garrix"]);
  ok("a teaser of two headliners is not an announcement", compareSignals(stub, "u", null, teaser).length === 0);
  const ann = compareSignals(stub, "u", teaser, full);
  ok("the lineup drop on a stub is LINEUP-ANNOUNCED, new since the last read", ann.length === 1 && ann[0].type === "lineup-announced" && !ann[0].firstSight && ann[0].newNames === 12);
  ok("MUTATION: the same page read again is not announced twice", compareSignals(stub, "u", full, full).length === 0);
  const lastYear = pageSignal(page(stub.prevLineup).replace("2027", "2026"), index, [2026, 2027]);
  ok("MUTATION: last year's bill with no year printed is still not announced on first sight",
     compareSignals(stub, "u", null, pageSignal(page(stub.prevLineup).replace("2027", ""), index, [2026, 2027]))[0]?.type === "old-lineup-on-page");
  const ly = compareSignals(stub, "u", null, lastYear);
  ok("MUTATION: last year's lineup still on the page is NOT an announcement", ly.length === 1 && ly[0].type === "old-lineup-on-page");
  const first = compareSignals(stub, "u", null, full);
  ok("a lineup already up on first sight is reported as already there", first[0].type === "lineup-announced" && first[0].firstSight);
  const tt = n => Array.from({ length: n }, (_, i) => `<span>${(i % 12) + 1}:${i % 2 ? "30" : "00"} PM</span>`).join("");
  // Shapes of the real pages read on 2026-12-22 (docs/festival-watch.md).
  const shaped = (title, h2, body = "") => pageSignal(`<title>${title}</title><h2>${h2}</h2>${body}${full.hits.map(n => `<li>${n}</li>`).join("")}`, index, [2026, 2027]);
  const edcLike = compareSignals(stub, "u", null, shaped("2026 Lineup – EDC Las Vegas 2027", "2027 LINEUP COMING SOON!"));
  ok("REAL: 'title 2026 Lineup – EDC Las Vegas 2027' over 'COMING SOON' is last year's page", edcLike[0]?.type === "old-lineup-on-page" && edcLike[0].edition === "other");
  ok("REAL: 'Stay tuned for the Year 6 lineup' (Sueños) is not an announcement",
     compareSignals(stub, "u", null, shaped("2027 Lineup | Sueños Chicago", "Year 5", "<p>Stay tuned for the Year 6 lineup.</p>"))[0]?.type === "old-lineup-on-page");
  const ultraLike = compareSignals(stub, "u", null, shaped("Ultra Miami 2027 Lineup - Ultra Music Festival", "Ultra Miami 2027"));
  ok("REAL: 'Ultra Miami 2027 Lineup' is this edition's lineup", ultraLike[0]?.type === "lineup-announced" && ultraLike[0].edition === "this");
  ok("MUTATION: the same EDC page, once its title says 2027 Lineup, is announced",
     compareSignals(stub, "u", shaped("2026 Lineup – EDC Las Vegas 2027", "2027 LINEUP COMING SOON!"), shaped("2027 Lineup – EDC Las Vegas 2027", "Friday"))[0]?.type === "lineup-announced");
  const epochs = (y) => Array.from({ length: 24 }, (_, i) => `<a data-timestamp-start="${Date.UTC(y, 4, 15, 18 + (i % 6)) / 1000}">${(i % 12) + 1}:00 PM</a>`).join("");
  const edDays = { ...stub, acts: ["Fisher"], dayUtcMs: [Date.UTC(2027, 4, 14), Date.UTC(2027, 4, 15), Date.UTC(2027, 4, 16)] };
  ok("REAL: an Insomniac set-times page whose epochs are last May's is not 'published'",
     !compareSignals(edDays, "u", null, shaped("Set Times – EDC Las Vegas 2027", "Friday", epochs(2026))).some(e => e.type === "set-times-published"));
  ok("an Insomniac set-times page dated inside the edition is 'published'",
     compareSignals(edDays, "u", null, shaped("Set Times – EDC Las Vegas 2027", "Friday", epochs(2027))).some(e => e.type === "set-times-published" && e.edition === "this"));
  ok("REAL: an Insomniac set-times page whose active day is last edition's ('Friday, May 15') is not 'published'",
     !compareSignals(edDays, "u", null, shaped("Set Times – EDC Las Vegas 2027", "Friday", `<a class="button-blocks--active">Friday, May 15</a>` + tt(24))).some(e => e.type === "set-times-published"));
  ok("...and one whose active day is this edition's first day is",
     compareSignals(edDays, "u", null, shaped("Set Times – EDC Las Vegas 2027", "Friday", `<a class="button-blocks--active">Friday, May 14</a>` + tt(24))).some(e => e.type === "set-times-published"));
  ok("REAL: a template title ('Set Times – EDC Las Vegas 2027') alone does not make last May's timetable this edition's",
     compareSignals(edDays, "u", null, pageSignal(`<title>Set Times – EDC Las Vegas 2027</title><h1>Set Times</h1>${tt(24)}${full.hits.map(n => `<li>${n}</li>`).join("")}`, index, [2026, 2027]))
       .find(e => e.type === "set-times-published")?.edition === "unknown");
  {
    const page = extra => pageSignal(`<title>Set Times – EDC Las Vegas 2027</title><h1>Set Times</h1>${extra}${full.hits.map(n => `<li>${n}</li>`).join("")}`, index, [2026, 2027]);
    ok("an Insomniac timetable replaced in place (last May's → this May's) is SET-TIMES-PUBLISHED",
       compareSignals(edDays, "u", page(tt(24)), page(tt(23) + "<span>11:45 PM</span>")).some(e => e.type === "set-times-published" && !e.firstSight));
  }
  ok("REAL: a title naming only last year ('Line-Up Artists | Electric Love Festival 2026') is last year's page",
     compareSignals(stub, "u", null, shaped("Line-Up Artists | Electric Love Festival 2026", "Line-Up"))[0]?.type === "old-lineup-on-page");
  const have = { id: "y-2027", year: 2027, acts: ["Fred again..", "Peggy Gou", "Sara Landry", "Subtronics B2B Level Up"], timed: 0 };
  const p1 = sig(["Fred again..", "Peggy Gou", "Sara Landry", "Subtronics", "Level Up"]);
  const p2 = sig(["Fred again..", "Peggy Gou", "Subtronics", "Level Up", "Dom Dolla", "Fisher", "Odesza"]);
  const ch = compareSignals(have, "u", p1, p2);
  ok("phase two adds names: LINEUP-ADDED lists them", ch.some(e => e.type === "lineup-added" && e.names.join() === "Dom Dolla,Fisher,Odesza"));
  ok("an act that left the page is LINEUP-DROPPED; a B2B billed as its members stays", ch.some(e => e.type === "lineup-dropped" && e.names.join() === "Sara Landry"));
  ok("MUTATION: a page that lost most names (broke) drops nothing", !compareSignals(have, "u", p1, sig(["Fred again.."])).some(e => e.type === "lineup-dropped"));
  const withTimes = sig(["Fred again..", "Peggy Gou", "Sara Landry", "John Summit", "Charlotte de Witte", "Above & Beyond", "Subtronics", "Dom Dolla", "Fisher", "Chris Lake"], tt(24));
  const noTimes = sig(["Fred again..", "Peggy Gou", "Sara Landry", "John Summit", "Charlotte de Witte", "Above & Beyond", "Subtronics", "Dom Dolla", "Fisher", "Chris Lake"], tt(2));
  ok("a timetable going up is SET-TIMES-PUBLISHED", compareSignals({ ...have, acts: ["Fisher"] }, "u", noTimes, withTimes).some(e => e.type === "set-times-published"));
  ok("MUTATION: a festival with times in does not get 'published' again", !compareSignals({ ...have, timed: 40 }, "u", noTimes, withTimes).some(e => e.type === "set-times-published"));
  const moved = sig(["Fred again..", "Peggy Gou", "Sara Landry", "John Summit", "Charlotte de Witte", "Above & Beyond", "Subtronics", "Dom Dolla", "Fisher", "Chris Lake"], tt(23) + "<span>11:45 PM</span>");
  ok("an imported timetable whose times moved is SET-TIMES-CHANGED", compareSignals({ ...have, timed: 40 }, "u", withTimes, moved).some(e => e.type === "set-times-changed"));
  {
    const old = r => ({ ...r, reader: READER - 1 });
    const c = compareSignals({ ...have, timed: 40 }, "u", old(withTimes), moved);
    ok("after a change of reading rules, a moved timetable is still reported", c.length === 1 && c[0].type === "set-times-changed");
    const p = compareSignals({ ...have, acts: ["Fisher"] }, "u", old(noTimes), withTimes).find(e => e.type === "set-times-published");
    ok("...and a timetable that goes up in that same hour is news, not 'already there'", p && !p.firstSight);
    const names = compareSignals(have, "u", old(p1), p2);
    ok("...a name added in that hour is reported; one the new rules no longer read is not reported as dropped", names.some(e => e.type === "lineup-added") && !names.some(e => e.type === "lineup-dropped"));
    ok("...a lineup that drops in that hour is news", compareSignals(stub, "u", old(teaser), full)[0]?.type === "lineup-announced" && !compareSignals(stub, "u", old(teaser), full)[0].firstSight);
    ok("...a bill the older rules already read is not", compareSignals(stub, "u", old(full), full).every(e => e.firstSight));
  }
  const ed = (acts, timed, days) => ({ acts, timed, startMs: Date.UTC(2027, 0, 1) + days * 864e5 });
  const now = Date.UTC(2027, 0, 1);
  ok("cadence: a stub inside 240 days every 2 h, beyond every 12 h", cadenceHours(ed([], 0, 100), now) === 2 && cadenceHours(ed([], 0, 300), now) === 12);
  ok("cadence: untimed within 30 days hourly, 90 days 6 h; timed live hourly", cadenceHours(ed(["a"], 0, 10), now) === 1 && cadenceHours(ed(["a"], 0, 60), now) === 6 && cadenceHours(ed(["a"], 5, 0), now) === 1);
  ok("isDue: never checked is due; checked 30 min ago at 2 h is not", isDue(ed([], 0, 100), null, now) && !isDue(ed([], 0, 100), now - 18e5, now));
  const rep = renderReport({ events: [...ann, ...ly].map(e => ({ edition: "x-2027", name: "X", ...e })), checked: ["x-2027"], reads: 2, failed: [] }, "2027-01-01T00:00Z");
  ok("the report alerts only on news, not on what was already there or info", rep.alerts.length === 1 && rep.already.length === 0 && /Lineup announced/.test(rep.md) && /last edition's lineup/.test(rep.md));
  {
    const plain = { hits: [] }, plain2 = { hits: ["A"] }, shown = { hits: ["A", "B"], rendered: true }, shown2 = { hits: ["A", "B", "C"], rendered: true };
    ok("render: the first rendered read of a page read plain before is a first read, not news", comparable(plain, shown) === null);
    ok("render: plain after plain and rendered after rendered compare as before", comparable(plain, plain2) === plain && comparable(shown, shown2) === shown);
    const bill = { hits: ["A", "B", "C"], rendered: true }, scrap = { hits: ["A"], rendered: true };
    ok("render: a rendered lineup that comes back almost empty is a failed read, rendered or not", lostRender(bill, plain) && lostRender(bill, scrap));
    ok("render: any other read is kept", !lostRender(plain, plain2) && !lostRender(bill, shown2) && !lostRender(scrap, scrap) && !lostRender(bill, { hits: ["A", "B", "C"] }) && !lostRender(null, scrap));
    ok("render: a rendered page that falls back to a plain read is a first read again", comparable(shown, plain2) === null);
  }
  {
    // Real file names, 2026-12-27.
    const lan = f => `<img src="https://x.imgix.net/2026/09/${f}?w=1024&fm=webp"><img src="https://x.imgix.net/logo.png">`, first = "dac358a4-lan-lineup-day-locals.jpg";
    const wp = ["", "-225x300", "-768x1024", "-1152x1536", "-scaled", "-scaled-768x1024"].map(z => `https://veldmusicfestival.com/wp-content/uploads/2026/11/VELD27-LINEUP-3x4-2${z}.png 300w`).join(", ");
    ok("posters: one picture in several sizes is one picture", posterImages(`<img srcset="${wp}">`).join() === "VELD27-LINEUP-3x4-2.png");
    ok("posters: an escaped address in a script is read, a logo is not", posterImages('{"img":"https:\\/\\/a.com\\/2026%2FSet-Times_Fri.jpg"} <img src="/img/logo.png">').join() === "Set-Times_Fri.jpg");
    ok("posters: an address with no folder is read", posterImages('<img src="set-times.jpg"><img src=poster.webp>').join() === "poster.webp,set-times.jpg");
    ok("posters: a site that names its pictures nothing is read in full on request", posterImages('<img src="https://a.com/x/6ae9_FEED.avif">', true).join() === "6ae9_FEED.avif" && !posterImages('<img src="https://a.com/x/6ae9_FEED.avif">').length);
    const ed0 = { id: "lan-2026", name: "LAN", year: 2026, acts: ["Kaskade"], timed: false, prevLineup: [] }, sig = f => pageSignal(lan(f), index, [2026]);
    const got = compareSignals(ed0, "u", sig(first), pageSignal(lan(first) + lan("c1-lan-set-times-night1.jpg"), index, [2026]));
    ok("posters: a set-times picture going up is news", got.length === 1 && got[0].type === "poster-new" && got[0].names.join() === "c1-lan-set-times-night1.jpg" && ALERT_TYPES.has("poster-new"));
    ok("posters: pictures only a browser shows are not news the first time it reads the page", !compareSignals(ed0, "u", sig(""), { ...sig(first), pictured: true }).length && compareSignals(ed0, "u", { ...sig(""), pictured: true }, { ...sig(first), pictured: true }).length === 1);
    ok("posters: the same picture, a first read, or a read saved without pictures is not", !compareSignals(ed0, "u", sig(first), sig(first)).length && !compareSignals(ed0, "u", null, sig(first)).length && !compareSignals(ed0, "u", { ...sig(first), posters: undefined }, sig(first)).length);
  }
  console.log(`festival-watch self-test: ${pass}/${pass + fail} (thresholds: announce ${T.announceMin}, added ${T.addedMin}, timetable ${T.timesOn})`);
  process.exit(fail ? 1 : 0);
}

// ---------- main ----------
async function main() {
  if (has("--self-test")) return selfTest();
  const nowMs = arg("--now") ? Date.parse(arg("--now")) : Date.now();
  const only = (arg("--only", "") || "").split(",").filter(Boolean);
  let eds = await loadEditions(nowMs);
  if (only.length) eds = eds.filter(e => only.includes(e.id));
  if (!eds.length) { console.error("✗ no festival editions to watch"); process.exit(1); }
  const index = buildNameIndex(JSON.parse(readFileSync(join(ROOT, "data", "artists", "registry.json"), "utf8")));
  if (has("--replay")) {
    const i = argv.indexOf("--replay"), [a, b] = [argv[i + 1], argv[i + 2]];
    const ed = eds.find(e => e.id === arg("--edition")) || (() => { console.error("✗ --edition <id> of a current edition"); process.exit(2); })();
    const years = [ed.year - 1, ed.year];
    const before = a === "-" ? null : pageSignal(readFileSync(a, "utf8"), index, years), after = pageSignal(readFileSync(b, "utf8"), index, years);
    console.log(JSON.stringify({ before: before && { hits: before.hits.length, times: before.times, years: before.years }, after: { hits: after.hits.length, times: after.times, years: after.years },
      events: compareSignals(has("--as-stub") ? { ...ed, acts: [], timed: 0 } : ed, b, before, after) }, null, 1));
    return;
  }
  if (has("--discover")) { await discover(eds, index); return; }
  const statePath = arg("--state", join(ROOT, "reports", "festival-watch-state.json"));
  let state = {};
  if (existsSync(statePath)) try { state = JSON.parse(readFileSync(statePath, "utf8")); } catch (e) { console.error(`✗ state file unreadable: ${e.message}`); process.exit(1); }
  const res = await run(eds, index, state, nowMs, has("--all"));
  const nowIso = new Date(nowMs).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  const rep = renderReport(res, nowIso);
  mkdirSync(dirname(statePath), { recursive: true });
  writeFileSync(statePath, JSON.stringify(state, null, 1) + "\n");
  const dir = arg("--report-dir", join(ROOT, "reports"));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "festival-watch.md"), rep.md + "\n");
  writeFileSync(join(dir, "festival-watch-alerts.json"), JSON.stringify({ at: new Date(nowMs).toISOString(), alerts: rep.alerts, already: rep.already }, null, 1) + "\n");
  console.log(rep.md);
  console.log(`\n${rep.alerts.length} new · ${rep.already.length} already up · ${res.checked.length} editions checked`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
