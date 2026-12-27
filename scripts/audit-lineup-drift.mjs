#!/usr/bin/env node
// audit-lineup-drift.mjs — READ-ONLY. For every festival starting within the
// window, compare what the ORGANIZER publishes with what Plursky has:
//
//   1. lineup drift   names on the official lineup page that Plursky lacks
//                     (where the site has a parser) and Plursky names the page
//                     no longer prints (any site: a text search of the page)
//   2. set times out  Insomniac-platform sites publish machine-readable set
//                     times; a festival with none imported is checked at every
//                     known address pattern, so a release is seen the day it
//                     lands (EDC Thailand's were live at /en/set-times/ while
//                     an audit probing /lineup/set-times/ reported a 404)
//
// Why: the truth audit (audit-festival-truth.mjs) never diffs lineups (finding
// f5). On 2026-12-13 a hand diff found EDC Thailand 30 acts short with 127
// unimported set times, Decadence Colorado 3 short and Decadence Arizona 60
// locals short. This makes that diff a job instead of a chore.
//
//   node scripts/audit-lineup-drift.mjs [--days 45] [--date YYYY-MM-DD] [--only id,id] [--strict]
//   node scripts/audit-lineup-drift.mjs --self-test
//
// Writes reports/lineup-drift-<date>.md + .json. Exit 0 = report written;
// --strict exits 1 when anything drifted (for a scheduled job). A page that
// cannot be read is UNREAD, never "no drift". Never writes app data.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { freshFetch, bustUrl, cleanUrl, FRESH_HEADERS, BUSTER } from "./lib/fresh-fetch.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const UA = "PlurskyLineupDrift/1.0 (+https://plursky.com; read-only data check)";

// ---------- names ----------
const ENT = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " ", rsquo: "’", lsquo: "‘", eacute: "é", uuml: "ü", ouml: "ö", aacute: "á", oslash: "ø" };
export const decode = s => String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
  e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m));
export const fold = s => decode(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
  .replace(/[øØ]/g, "o").replace(/\$/g, "s").replace(/[^a-z0-9]/g, "");
// "A B2B B", "A b3b B C": the people on a billing. "(Hardstyle Set)" style
// tags and "Wankdat (Crankdat + Wooli)" style project notes are dropped, so a
// project is matched on its billed name.
// Insomniac's data-artist-name joins a group act's members with a BARE "&"
// ("Level Up&Subtronics"); "Above & Beyond", spaced, is one name.
export const performers = name => decode(name).replace(/\s*\([^)]*\)\s*/g, " ")
  .split(/\s+(?:b2b|b3b|b4b|vs\.?)\s+|(?<=\S)&(?=\S)/i).map(s => s.trim()).filter(Boolean);

// The people inside a billed PROJECT, for matching only: "Leveltronics
// (Subtronics B2B Level Up)", "S.Y.N (Svdden Death, yvm3, NIMDA)", "Space 92 x
// Popof Present: Turbulences". A page that lists the members separately is
// not reporting a missing act.
export const members = name => {
  const d = decode(name), out = [];
  for (const m of d.matchAll(/\(([^)]*)\)/g)) out.push(...m[1].split(/\s*,\s*|\s+(?:b2b|b3b|x|&|\+)\s+/i));
  out.push(...d.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+presents?:?.*$/i, "").split(/\s+(?:x|\+)\s+/i));
  return out.map(s => s.trim()).filter(Boolean);
};

// Does the page's ACTIVE day button name the edition's first day (weekday + month + day)?
// Fallback for set-times pages that carry no timestamps (see setTimesEdition).
const MONTHS = "January February March April May June July August September October November December".split(" ");
export const printedEdition = (html, startYmd) => {
  const btn = decode((/button-blocks--active"[^>]*>([^<]+)</.exec(html) || /href="[^"]*set-times\/day-1\/?"[^>]*>([^<]+)</.exec(html) || [])[1] || "").trim();
  const d = new Date(startYmd + "T12:00:00Z");
  const want = `${d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })}, ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, "0")}`;
  const norm = x => x.replace(/\b0(\d)\b/, "$1");
  return { ok: !!btn && norm(btn) === norm(want), printed: btn || null, want };
};

// ---------- official page parsers (one per site family) ----------
// Each returns { names: [printed…], perPerformer } or null when the page is
// not that family. perPerformer: the page bills B2B partners separately.
export const PARSERS = [
  // The PRINTED billing is the link text ("MADVKTM", "Wujackers"); the
  // data-artist-name attribute lists its members ("Mad Dubz&VKTM"). Reading
  // the attribute as the name reported two acts Plursky already had (2026-12-14).
  { id: "insomniac", perPerformer: true, test: h => /data-artist-name="/.test(h),
    parse: h => [...h.matchAll(/data-artist-name="([^"]+)"[^>]*>([^<]*)</g)].map(m => {
      const printed = decode(m[2]).trim() || decode(m[1]).trim(), attr = decode(m[1]).trim();
      return fold(attr) === fold(printed) ? printed : { name: printed, members: performers(attr) };
    }) },
  { id: "artist-container", perPerformer: false, test: h => /class="artist-container"/.test(h),
    parse: h => [...h.matchAll(/class="artist-name">\s*<span>([^<]+)<\/span>/g)].map(m => decode(m[1]).trim()) },
  { id: "lineup-tile", perPerformer: false, test: h => /lineup-tile__name/.test(h),
    parse: h => [...h.matchAll(/lineup-tile__name[^"]*">([^<]+)</g)].map(m => decode(m[1]).trim()) },
];
export function parseLineup(html) {
  const p = PARSERS.find(x => x.test(html));
  if (!p) return null;
  const seen = new Map();
  for (const x of p.parse(html)) { const e = typeof x === "string" ? { name: x, members: [] } : x; if (!seen.has(fold(e.name))) seen.set(fold(e.name), e); }
  return { parser: p.id, perPerformer: p.perPerformer, entries: [...seen.values()], names: [...seen.values()].map(e => e.name) };
}

// ---------- the diff ----------
// acts: Plursky's printed billings. page: the raw official HTML.
// Dropped is judged on every site (does the page still print the act?); missing
// only where a parser read the page's own list.
export function diffLineup(acts, html) {
  // Visible text only: a <script> payload keeps old slugs ("brayden-terzo")
  // after the printed name changed, and would hide a drop.
  const text = fold(decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ")));
  const parsed = parseLineup(html);
  const dropped = acts.filter(a => !performers(a).every(p => text.includes(fold(p))) && !text.includes(fold(a)));
  // A page that renders its lineup with JavaScript prints none of it in HTML:
  // that is an unread page, not a lineup that dropped everyone.
  if (!parsed && acts.length >= 4 && dropped.length > acts.length / 2)
    return { parser: null, officialCount: null, missing: null, dropped: [], unread: `page prints ${acts.length - dropped.length} of ${acts.length} acts in its HTML (rendered by script?)` };
  let missing = null;
  if (parsed) {
    const have = new Set();
    for (const a of acts) { have.add(fold(a)); for (const p of [...performers(a), ...members(a)]) have.add(fold(p)); }
    missing = parsed.entries.filter(e => !have.has(fold(e.name)) && !performers(e.name).every(p => have.has(fold(p)))
      && !(e.members.length && e.members.every(p => have.has(fold(p))))).map(e => e.name);
  }
  return { parser: parsed?.parser || null, officialCount: parsed?.names.length ?? null, missing, dropped };
}

// ---------- fetch (polite: 1 request/second/host) ----------
const lastHit = new Map();
async function get(url) {
  const host = new URL(url).host, wait = (lastHit.get(host) || 0) + 1000 - Date.now();
  if (wait > 0) await new Promise(r => setTimeout(r, wait));
  lastHit.set(host, Date.now());
  try {
    const r = await freshFetch(url, { headers: { "user-agent": UA }, redirect: "follow", signal: AbortSignal.timeout(30000) });
    return { status: r.status, url: r.url, html: r.ok ? await r.text() : "" };
  } catch (e) { return { status: 0, url, html: "", error: e.message }; }
}
// A set-times page can still be LAST year's: mexico.edc.com/lineup/set-times/
// served "Set Times – EDC Mexico 2026" (Feb 20-22, 2026) on 2026-12-16 while
// Plursky held the 2027 edition, and this audit called it "set times out".
// The epochs carry the printed wall clock encoded as UTC, so their UTC date is
// the show date. A page counts only if its sets fall on the edition's own days
// (one day of slack each side for after-midnight sets); otherwise it is
// reported as another edition's page, never as published times.
export function setTimesEdition(html, dayUtcMs) {
  const ts = [...String(html).matchAll(/data-timestamp-start="(\d+)"/g)].map(m => +m[1] * 1000);
  if (!ts.length || !dayUtcMs.length) return { verdict: "undated", sample: null };
  const lo = Math.min(...dayUtcMs) - 864e5, hi = Math.max(...dayUtcMs) + 2 * 864e5;
  const inside = ts.filter(t => t >= lo && t < hi).length;
  const sample = new Date(ts[0]).toISOString().slice(0, 10);
  return { verdict: inside === ts.length ? "this-edition" : inside === 0 ? "other-edition" : "mixed", sample, inside, total: ts.length };
}

// Imported times drift too: EDC Thailand's organizer moved 17 of 127 sets after
// the 2026-12-13 import (13 openers 30 min earlier, 3 closers +2 min, one end
// +1 h) and this audit, which only probed festivals with NO times, never saw
// it; a person found it by hand. Compare each shipped set with the official
// day pages by act name + day: start/end only (stage labels are ids here and
// printed names there; the importer owns stage matching).
const normAct = s => String(s).toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/\([^)]*\)/g, "").replace(/[^a-z0-9]/g, "");
export function compareTimes(shipped, official) {
  const idx = new Map();
  for (const o of official) { const k = o.day + "|" + normAct(o.artist); idx.set(k, [...(idx.get(k) || []), o]); }
  const changed = [], unmatched = [];
  for (const a of shipped) {
    if (!a.start) continue;
    const hits = idx.get(a.day + "|" + normAct(a.name)) || [];
    if (hits.length !== 1) { unmatched.push(`${a.name} (day ${a.day}${hits.length ? `, ${hits.length} official rows` : ""})`); continue; }
    const o = hits[0];
    // Stages compare only when the caller resolved ours to a printed name.
    const moved = a.stageName && o.stage && normAct(a.stageName) !== normAct(o.stage);
    if (o.start && o.end && (o.start !== a.start || o.end !== a.end || moved))
      changed.push({ day: a.day, name: a.name, ours: `${a.start}-${a.end}${moved ? ` ${a.stageName}` : ""}`, official: `${o.start}-${o.end}${moved ? ` ${o.stage}` : ""}` });
  }
  return { compared: shipped.filter(a => a.start).length - unmatched.length, changed, unmatched };
}

// Relentless Beats sites (decadencearizona.com/schedule) carry the whole
// schedule as data in the page's script stream:
// "schedule":{"days":[…],"byDay":{"day_1":{"<stage>":[{name,startISO,endISO}]}}}.
// The ISO stamps are local wall clock + offset, so the clock is read as printed.
// null = the page is not that family (never "no sets").
export function parseRelentlessSchedule(html) {
  let data = "";
  for (const m of String(html).matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) try { data += JSON.parse(m[1]); } catch { return null; }
  const at = data.indexOf('"byDay":{"day_1"');
  if (at < 0) return null;
  let i = at + 8, depth = 0, str = false;
  const from = i;
  for (; i < data.length; i++) {
    const c = data[i];
    if (str) { if (c === "\\") i++; else if (c === '"') str = false; }
    else if (c === '"') str = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) { i++; break; }
  }
  let byDay; try { byDay = JSON.parse(data.slice(from, i)); } catch { return null; }
  const clock = iso => (/T(\d{2}:\d{2})/.exec(iso || "") || [])[1] || "";
  const out = [];
  for (const [d, stages] of Object.entries(byDay)) for (const [stage, sets] of Object.entries(stages)) for (const s of sets)
    out.push({ day: +d.replace("day_", ""), stage, artist: s.name, start: clock(s.startISO), end: clock(s.endISO), date: String(s.startISO || "").slice(0, 10) });
  return out.length ? out : null;
}

// Insomniac sites have used both patterns; try each before saying "not out".
const SET_TIME_PATHS = ["/lineup/set-times/day-1/", "/en/set-times/day-1/", "/set-times/day-1/"];

async function main() {
  const { loadRegistry } = await import("./lib/load-registry.mjs");
  const { parseDay } = await import("./fetch-insomniac-settimes.mjs");
  const DATE = arg("--date", new Date().toISOString().slice(0, 10));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(DATE)) { console.error(`--date must be YYYY-MM-DD, got "${DATE}"`); process.exit(2); }
  const DAYS = +arg("--days", 45), ONLY = (arg("--only", "") || "").split(",").filter(Boolean);
  const today = Date.parse(DATE + "T00:00:00Z"), horizon = today + DAYS * 864e5;
  const { REG, DS } = loadRegistry(ROOT);
  const rows = [];
  for (const e of REG) {
    const c = e.config || {}, id = c.id;
    if (ONLY.length && !ONLY.includes(id)) continue;
    const dd = Object.values(c.dayDates || {}).map(d => Date.UTC(d.y, d.m, d.d)).sort((a, b) => a - b);
    if (!dd.length || dd[dd.length - 1] < today || dd[0] > horizon) continue;
    const acts = ((DS[id] || {}).artists || []).map(a => a.name);
    const timed = ((DS[id] || {}).artists || []).filter(a => a.start).length;
    const row = { id, name: c.name, starts: new Date(dd[0]).toISOString().slice(0, 10), acts: acts.length, timed };
    const src = c.lineupSource?.url;
    if (src) {
      const r = await get(src);
      row.lineup = r.status === 200 ? { url: r.url, ...diffLineup(acts, r.html) } : { url: src, unread: `HTTP ${r.status}${r.error ? ` ${r.error}` : ""}` };
      if (row.lineup.unread == null) delete row.lineup.unread;
      row.lineup.official = c.lineupSource.official === true;
    } else row.lineup = { unread: "no lineupSource recorded" };
    const site = c.officialEvent?.website;
    if (!timed && site && /^https:/.test(site)) {
      const origin = new URL(site).origin, base = new URL(site).pathname.replace(/\/$/, "");
      for (const p of [...new Set(SET_TIME_PATHS.flatMap(x => [base + x, x]))]) {
        const r = await get(origin + p);
        if (r.status !== 200) continue;
        const sets = parseDay(r.html);
        if (!sets.length) continue;
        const ed = setTimesEdition(r.html, dd);
        const pe = ed.verdict === "undated" ? printedEdition(r.html, row.starts) : null;
        if (ed.verdict === "this-edition" || pe?.ok) { row.setTimes = { url: r.url, day1Sets: sets.length, dated: pe ? "printed day" : "timestamps" }; break; }
        if (pe) { row.staleSetTimes = { url: r.url, verdict: "other-edition", sample: `printed "${pe.printed}"`, inside: 0, total: sets.length }; break; }
        row.staleSetTimes = { url: r.url, verdict: ed.verdict, sample: ed.sample, inside: ed.inside, total: ed.total };
        break;
      }
    }
    // A festival whose times came from its own schedule page: re-read that page.
    if (timed && /^https:/.test(c.scheduleSource?.url || "")) {
      const r = await get(c.scheduleSource.url), sets = r.status === 200 ? parseRelentlessSchedule(r.html) : null;
      const near = d => dd.some(t => Math.abs(Date.parse(d + "T00:00:00Z") - t) <= 864e5);
      if (sets && !sets.every(s => near(s.date))) row.timesCheck = { url: r.url, unread: "the schedule page is another edition's" };
      else if (sets) {
        const names = Object.fromEntries(((DS[id] || {}).stages || []).map(s => [s.id, s.name]));
        const ours = ((DS[id] || {}).artists || []).map(a => ({ ...a, stageName: names[a.stage] }));
        row.timesCheck = { url: r.url, officialSets: sets.length, ...compareTimes(ours, sets) };
        // The schedule bills the whole night, locals included; the lineup page may not.
        const billed = new Set(sets.map(s => normAct(s.artist)));
        if (row.lineup.dropped) row.lineup.dropped = row.lineup.dropped.filter(n => !billed.has(normAct(n)));
        const have = new Set(ours.map(a => normAct(a.name)));
        const added = sets.map(s => s.artist).filter(n => !have.has(normAct(n)));
        if (row.lineup.unread == null) row.lineup.missing = [...new Set([...(row.lineup.missing || []), ...added])];
        else row.timesCheck.unmatched.push(...added.map(n => `${n} (official only)`));
      }
    }
    if (timed && !row.timesCheck && site && /^https:/.test(site)) {
      // Page day-k is config day k (as fetch-insomniac-settimes assumes without --first-day).
      const origin = new URL(site).origin, base = new URL(site).pathname.replace(/\/$/, "");
      for (const p of [...new Set(SET_TIME_PATHS.flatMap(x => [base + x, x]))]) {
        const r1 = await get(origin + p);
        if (r1.status !== 200 || !parseDay(r1.html).length) continue;
        if (setTimesEdition(r1.html, dd).verdict === "other-edition") { row.timesCheck = { url: r1.url, unread: "the set-times page is another edition's" }; break; }
        const pages = [r1];
        for (let k = 2; k <= dd.length; k++) pages.push(await get(origin + p.replace("day-1", `day-${k}`)));
        const bad = pages.findIndex(r => r.status !== 200);
        if (bad >= 0) { row.timesCheck = { url: r1.url, unread: `day-${bad + 1} HTTP ${pages[bad].status}` }; break; }
        const official = pages.flatMap((r, i) => parseDay(r.html).map(s => ({ ...s, day: i + 1 })));
        row.timesCheck = { url: r1.url, officialSets: official.length, ...compareTimes((DS[id] || {}).artists || [], official) };
        break;
      }
      if (!row.timesCheck) row.timesCheck = { unread: "no official set-times page found at the known paths" };
    }
    rows.push(row);
    const l = row.lineup;
    console.log(`${id}: ${l.unread ? `lineup UNREAD (${l.unread})` : `missing ${l.missing ? l.missing.length : "n/a"} · dropped ${l.dropped.length}`}${row.setTimes ? ` · SET TIMES OUT (${row.setTimes.day1Sets} on day 1) at ${row.setTimes.url}` : ""}${row.staleSetTimes ? ` · set-times page is ANOTHER EDITION (${row.staleSetTimes.sample}) at ${row.staleSetTimes.url}` : ""}${row.timesCheck ? (row.timesCheck.unread ? ` · imported times UNCHECKED (${row.timesCheck.unread})` : ` · imported times: ${row.timesCheck.changed.length} changed of ${row.timesCheck.compared} compared${row.timesCheck.unmatched.length ? `, ${row.timesCheck.unmatched.length} unmatched` : ""}`) : ""}`);
  }
  const drift = rows.filter(r => (r.lineup.missing?.length || r.lineup.dropped?.length || r.setTimes || r.timesCheck?.changed?.length || r.timesCheck?.unmatched?.length));
  const out = join(ROOT, "reports"); mkdirSync(out, { recursive: true });
  const md = [`# Lineup drift — ${DATE}`, "", `Festivals starting within ${DAYS} days: ${rows.length}. With drift: ${drift.length}. Read-only; nothing in the app changed.`, ""];
  for (const r of [...drift, ...rows.filter(x => !drift.includes(x))]) {
    const l = r.lineup;
    md.push(`## ${r.name} (\`${r.id}\`) — starts ${r.starts}`, "");
    md.push(`- Plursky: ${r.acts} acts, ${r.timed} timed`);
    if (l.unread) md.push(`- Lineup: **UNREAD** — ${l.unread}`);
    else {
      md.push(`- Lineup: ${l.url}${l.official === false ? " — ⚠ NOT the organizer's page (community source): drift here is against a copy" : ""}${l.parser ? ` (parser ${l.parser}, ${l.officialCount ?? ""} names)` : " (no parser for this site: dropped names only)"}`);
      if (l.missing?.length) md.push(`- **Official, not in Plursky (${l.missing.length}):** ${l.missing.join(" · ")}`);
      if (l.dropped.length) md.push(`- **In Plursky, not on the official page (${l.dropped.length}):** ${l.dropped.join(" · ")}`);
    }
    if (r.setTimes) md.push(`- **Official set times are published:** ${r.setTimes.url} (${r.setTimes.day1Sets} sets on day 1${r.setTimes.dated === "printed day" ? "; no timestamps, edition judged by the printed day button" : ""}). Import with fetch-insomniac-settimes.mjs → import-set-times.mjs.`);
    if (r.timesCheck?.unread) md.push(`- Imported set times **UNCHECKED**: ${r.timesCheck.unread}${r.timesCheck.url ? ` (${r.timesCheck.url})` : ""}`);
    else if (r.timesCheck) {
      md.push(`- Imported set times vs ${r.timesCheck.url}: **${r.timesCheck.changed.length} changed** of ${r.timesCheck.compared} compared (${r.timesCheck.officialSets} official sets)${r.timesCheck.unmatched.length ? `; unmatched: ${r.timesCheck.unmatched.join(" · ")}` : ""}`);
      for (const x of r.timesCheck.changed) md.push(`  - day ${x.day} ${x.name}: Plursky ${x.ours} → official ${x.official}`);
    }
    if (r.staleSetTimes) md.push(`- Set-times page is **another edition's** (${r.staleSetTimes.verdict}, sets dated ${r.staleSetTimes.sample}, ${r.staleSetTimes.inside}/${r.staleSetTimes.total} inside this edition): ${r.staleSetTimes.url}. Not published for this edition; do not import.`);
    md.push("");
  }
  writeFileSync(join(out, `lineup-drift-${DATE}.md`), md.join("\n"));
  writeFileSync(join(out, `lineup-drift-${DATE}.json`), JSON.stringify({ date: DATE, days: DAYS, rows }, null, 1));
  console.log(`\n${drift.length} of ${rows.length} festival(s) drifted → reports/lineup-drift-${DATE}.md`);
  process.exit(process.argv.includes("--strict") && drift.length ? 1 : 0);
}

function selfTest() {
  let pass = 0, fail = 0;
  const ok = (l, c) => { if (c) pass++; else { fail++; console.error(`  ✗ ${l}`); } };
  const ins = names => names.map(n => `<a data-artist-name="${n}" aria-label="view artist details for ${n}">${n}</a>`).join("\n");
  const acts = ["Above &amp; Beyond".replace("&amp;", "&"), "Adiel B2B Annē", "Showtek (Hardstyle Set)", "Mr. Sour B2B Sachi Moki"];
  const page = ins(["Above &amp; Beyond", "Adiel", "Annē", "Showtek", "Mr. Sour", "Sacha Muki", "Peekaboo"]);
  const d = diffLineup(acts, page);
  ok("insomniac parser is chosen", d.parser === "insomniac");
  ok("an act the page added is MISSING", d.missing.includes("Peekaboo"));
  ok("a renamed partner is MISSING (Sacha Muki)", d.missing.includes("Sacha Muki"));
  ok("B2B partners billed separately are matched (Adiel, Annē)", !d.missing.includes("Adiel") && !d.missing.includes("Annē"));
  ok("entities decode (Above & Beyond is not missing)", !d.missing.includes("Above & Beyond"));
  ok("a set tag does not hide the act (Showtek)", !d.dropped.includes("Showtek (Hardstyle Set)"));
  ok("an act whose partner left the page is DROPPED", d.dropped.includes("Mr. Sour B2B Sachi Moki"));
  const co = `<a href="/artist/ac-slater/" class="artist-container"><div class="artist-name"> <span>AC Slater</span> </div></a>`;
  const dc = diffLineup(["Krewella"], co);
  ok("artist-container parser: added act missing, absent act dropped", dc.parser === "artist-container" && dc.missing[0] === "AC Slater" && dc.dropped[0] === "Krewella");
  const az = `<div class="lineup-tile__name lineup-tile__name--xs">Braydon Terzo</div>`;
  const da = diffLineup(["Brayden Terzo"], az);
  ok("a misspelling shows both ways (Braydon missing, Brayden dropped)", da.missing[0] === "Braydon Terzo" && da.dropped[0] === "Brayden Terzo");
  const plain = diffLineup(["Zedd", "Gone Act"], "<p>Zedd</p><p>Someone New</p>");
  ok("no parser: missing is n/a, dropped still judged", plain.parser === null && plain.missing === null && plain.dropped.join() === "Gone Act");
  {
    // Real case 2026-12-16: mexico.edc.com served EDC Mexico 2026 (Feb 20-22, 2026) for the 2027 edition.
    const days2027 = [Date.UTC(2027, 1, 19), Date.UTC(2027, 1, 20), Date.UTC(2027, 1, 21)];
    const pg = (...ts) => ts.map(t => `<a data-settime-id="${t}" data-timestamp-start="${t}">x</a>`).join("");
    const t2026 = Date.UTC(2026, 1, 20, 22, 49) / 1000, t2027 = Date.UTC(2027, 1, 19, 22, 49) / 1000, late = Date.UTC(2027, 1, 22, 1, 30) / 1000;
    ok("last year's set-times page is another edition, not published times", setTimesEdition(pg(t2026), days2027).verdict === "other-edition");
    ok("this edition's set-times page counts, after-midnight sets included", setTimesEdition(pg(t2027, late), days2027).verdict === "this-edition");
    ok("a page mixing editions is flagged mixed", setTimesEdition(pg(t2026, t2027), days2027).verdict === "mixed");
    ok("a page with no timestamps is undated, not dated", setTimesEdition("<a data-settime-id=1>x</a>", days2027).verdict === "undated");
    ok("MUTATION: last year's schedule under new branding is NOT this edition's set times (printed day)",
       printedEdition('<a href="/lineup/set-times/day-1/" class="button-blocks--active">Friday, February 20</a>', "2027-02-19").ok === false);
    ok("the edition's own first day is accepted (printed day)", printedEdition('<a class="button-blocks--active">Friday, December 18</a>', "2026-12-18").ok === true);
    ok("MUTATION: members of a '+' billing listed separately are not missing acts (EDC Mexico 2027 'Maho + Alzada')",
       members("John Askew + Simon Patterson").join("|") === "John Askew|Simon Patterson");
  }
  {
    // Real case 2026-12-15: EDC Thailand's organizer moved openers 16:00 → 15:30 after import.
    const shipped = [{ name: "Ana Rova", day: 1, start: "16:00", end: "17:15" }, { name: "Dom Dolla", day: 1, start: "21:24", end: "22:54" },
      { name: "Siren (TH)", day: 1, start: "22:30", end: "23:30" }, { name: "Untimed Act", day: 2 }, { name: "Gone Act", day: 3, start: "18:00", end: "19:00" }];
    const official = [{ artist: "Ana Rova", day: 1, start: "15:30", end: "17:15" }, { artist: "Dom Dolla", day: 1, start: "21:24", end: "22:54" },
      { artist: "Siren (TH)", day: 1, start: "22:30", end: "23:30" }, { artist: "Ana Rova", day: 2, start: "12:00", end: "13:00" }];
    const t = compareTimes(shipped, official);
    ok("a moved imported set is CHANGED (Ana Rova 16:00 → 15:30)", t.changed.length === 1 && t.changed[0].name === "Ana Rova" && t.changed[0].official === "15:30-17:15");
    ok("an unchanged set is not reported; same name on another day is not a match", t.changed.every(x => x.name !== "Dom Dolla") && t.compared === 3);
    ok("an imported act the pages no longer print is UNMATCHED, never 'unchanged'", t.unmatched.length === 1 && /Gone Act/.test(t.unmatched[0]));
  }
  {
    // decadencearizona.com/schedule, as its page streams it.
    const flight = byDay => { const s = JSON.stringify({ schedule: { days: ["day_1"], byDay } }); const cut = s.indexOf("Palace"); // a chunk can end inside the data
      return [s.slice(0, cut), s.slice(cut)].map(p => `<script>self.__next_f.push([1,${JSON.stringify(p)}])</script>`).join(""); };
    const set = (name, a, b, d = "30") => ({ name, startISO: `2026-12-${d}T${a}:00-07:00`, endISO: `2026-12-31T${b}:00-07:00` });
    const rows = parseRelentlessSchedule(flight({ day_1: { "Grand Palace": [set('A "Quoted" } Act', "22:50", "00:05"), set("Roz", "00:10", "01:40", "31")] } }));
    ok("schedule data split across chunks reads, quotes and braces in a name included", rows?.length === 2 && rows[0].artist === 'A "Quoted" } Act' && rows[0].start === "22:50" && rows[0].end === "00:05" && rows[1].stage === "Grand Palace");
    ok("a page with no schedule data is null, never an empty schedule", parseRelentlessSchedule("<html></html>") === null && parseRelentlessSchedule(flight({ day_1: { "Grand Palace": [] } })) === null);
    const us = (stageName, start) => [{ name: "Roz", day: 1, start, end: "01:40", stageName }];
    ok("same slot, same stage: nothing changed", compareTimes(us("Grand Palace", "00:10"), rows).changed.length === 0);
    ok("MUTATION: a set moved to another stage is CHANGED", compareTimes(us("The Bazaar", "00:10"), rows).changed[0]?.official === "00:10-01:40 Grand Palace");
    ok("MUTATION: a set moved in time is CHANGED", compareTimes(us("Grand Palace", "23:10"), rows).changed.length === 1);
  }
  ok("an empty page with one act drops it and claims nothing missing", (() => { const x = diffLineup(["A1"], "<html></html>"); return x.dropped.length === 1 && x.missing === null; })());
  ok("performers splits b2b/b3b and drops parentheticals", performers("A b3b B b3b C (Sunrise Set)").join("|") === "A|B|C");
  ok("a bare & splits a group act; a spaced & does not", performers("Level Up&Subtronics").join("|") === "Level Up|Subtronics" && performers("Above & Beyond").length === 1);
  ok("a project's parenthetical members match the page's group act",
     diffLineup(["Leveltronics (Subtronics B2B Level Up)", "S.Y.N (Svdden Death, yvm3, NIMDA)", "Space 92 x Popof Present: Turbulences"],
       ins(["Level Up&amp;Subtronics", "Svdden Death&amp;yvm3&amp;NIMDA", "Space 92&amp;Popof"])).missing.length === 0);
  ok("MUTATION: a group the data does not bill is still MISSING (Wukong&Bassjackers)",
     diffLineup(["Wukong"], ins(["Wukong&amp;Bassjackers"])).missing[0] === "Wukong&Bassjackers");
  const tile = (attr, text) => `<a data-artist-name="${attr}" aria-label="view artist details for ${attr}">${text}</a>`;
  ok("the PRINTED billing is the act: MADVKTM (members Mad Dubz&VKTM) matches Plursky's MADVKTM",
     diffLineup(["MADVKTM"], tile("Mad Dubz&amp;VKTM", "MADVKTM")).missing.length === 0);
  ok("a printed project name matches by name (Wujackers)", diffLineup(["Wujackers"], tile("Wukong&amp;Bassjackers", "Wujackers")).missing.length === 0);
  ok("MUTATION: a printed project Plursky lacks is MISSING by its printed name",
     diffLineup(["Zedd"], tile("Wukong&amp;Bassjackers", "Wujackers")).missing[0] === "Wujackers");
  ok("a group act's members match a B2B billing", diffLineup(["Mad Dubz B2B VKTM"], ins(["Mad Dubz&amp;VKTM"])).missing.length === 0);
  ok("MUTATION: an old name kept only in a <script> payload is still DROPPED",
     diffLineup(["Brayden Terzo"], `<script>{"slug":"brayden-terzo","name":"Brayden Terzo"}</script><div class="lineup-tile__name">Braydon Terzo</div>`).dropped[0] === "Brayden Terzo");
  ok("a script-rendered page is UNREAD, not a mass drop",
     (() => { const x = diffLineup(["A1", "B2", "C3", "D4"], "<div id=root></div><script>render()</script>"); return x.unread && x.dropped.length === 0; })());
  // cache-busting (Instinct lesson 2026-12-15: a cached fetch returned stale bytes)
  const b1 = bustUrl("https://thailand.edc.com/en/set-times/day-1/"), b2 = bustUrl("https://thailand.edc.com/en/set-times/day-1/");
  ok("every source read carries a query buster", new URL(b1).searchParams.has(BUSTER));
  ok("two reads of the same page never share a cache key", b1 !== b2);
  ok("the buster is stripped from the URL reports cite", cleanUrl(b1) === "https://thailand.edc.com/en/set-times/day-1/");
  ok("a page's own query survives the buster", cleanUrl(bustUrl("https://x.test/p?day=2")) === "https://x.test/p?day=2");
  ok("requests ask caches to revalidate", /no-cache/.test(FRESH_HEADERS["cache-control"]) && FRESH_HEADERS.pragma === "no-cache");
  ok("get() reads through freshFetch, not a bare fetch", /freshFetch\(url/.test(get.toString()) && !/[^h]fetch\(url/.test(get.toString().replace(/freshFetch/g, "")));
  console.log(`audit-lineup-drift self-test: ${pass}/${pass + fail}`);
  process.exit(fail ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes("--self-test")) selfTest(); else await main();
}
