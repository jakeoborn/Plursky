// unofficial.mjs — lineups that come from somewhere other than the festival's
// own pages: a fan-run timetable (Clashfinder), a news article, Wikipedia, a
// social post or a poster. Jake approved these on 2026-11-27 for the years no
// official page survives, as long as every such year says where its lineup
// came from. A lineup read this way (METHOD) is lineup_only.
//
// Set times (SCHEDULE_METHOD): on 2026-12-04 Jake asked for set times and
// stages for every past year "however possible", for the artist career
// look-back. A year no archived official timetable covers may take its sets
// from a fan-made Clashfinder timetable, the festival's own timetable page as
// it reads now, or an article that prints the times. Such an edition is a
// schedule, and says everywhere it appears that its times come from that
// source, not from an archived official page. Its source lives apart from a
// lineup source: <cache>/schedule/<edition-id>/.
//
// Each edition's source is fetched once into the research cache (never
// committed): <cache>/unofficial/<edition-id>/source.json (what it is) and
// source.txt (the text as fetched). Its rows are either read by a parser for
// the source's format (Clashfinder's line-up view) or listed by hand in
// rows.tsv; either way every billing must appear in the saved text, and the
// ledger keeps the text's hash.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CACHE_DIR } from "./wayback.mjs";
import { parseDates, expandDays } from "./build-scan-calendar.mjs";

export const METHOD = "unofficial_lineup";
export const SCHEDULE_METHOD = "unofficial_schedule";
export const UNOFFICIAL_METHODS = [METHOD, SCHEDULE_METHOD];
export const sourceDir = (id, method = METHOD) => join(CACHE_DIR, method === SCHEDULE_METHOD ? "schedule" : "unofficial", id);

// What a source is, and how the app names it. `label` reads after "From".
export const KINDS = {
  fan_timetable: { label: site => `a fan-made timetable on ${site}`, short: site => `${site} (fan-made)` },
  press: { label: site => `an article on ${site}`, short: site => site },
  wikipedia: { label: () => "Wikipedia", short: () => "Wikipedia" },
  social: { label: site => `a post on ${site}`, short: site => site },
  poster: { label: site => `a lineup poster found on ${site}`, short: site => `${site} (poster)` },
  // The festival's own timetable page, read as it is now rather than from an
  // archived capture (set times only).
  festival_site: { label: (site, src) => `the festival's own timetable on ${site}, read in ${String(src?.fetchedAt || "").slice(0, 4)}`, short: (site, src) => `${site}, read in ${String(src?.fetchedAt || "").slice(0, 4)}` },
  // The festival's own printed set times (the day-by-day schedule graphic it
  // released), as a news post republished the picture, read by eye twice
  // (set times only; see SCHEDULE_GRAPHIC below).
  schedule_graphic: { label: site => `the festival's printed set times, as posted on ${site}`, short: site => site },
};
// Kinds a set-time source may be: never a poster, Wikipedia or a social post.
// A lineup poster names acts; a schedule graphic prints each set's stage and
// time, so it is a set-time source when it is read as SCHEDULE_GRAPHIC says.
export const SCHEDULE_KINDS = ["fan_timetable", "press", "festival_site", "schedule_graphic"];
// Kinds read for set times only, never for a lineup.
export const SCHEDULE_ONLY_KINDS = ["festival_site", "schedule_graphic"];

// ── A schedule graphic (kind schedule_graphic, format rows) ──
// On 2026-12-25 Jake asked to find other ways to get set times; many years'
// set times survive only as the festival's schedule graphic, republished in
// a news post. The picture is read in a browser, not downloaded, so there is
// no file to hash. Instead it is read twice, separately, each time zoomed in,
// and written out as rows (artist, day, stage, start, end):
//   source.txt  the first reading, with a "Headings:" line giving the day
//               words the graphic prints;
//   read2.txt   the second reading, in the same columns;
//   rows.tsv    exactly the rows the two readings agree on, nothing else.
// A slot the readings disagree on is held out; source.json's `heldOut` says
// in a sentence which slots are missing, and that sentence is shown wherever
// the year's source is named, so a missing slot never reads as if it never
// happened. source.json also names the picture (`image`: https address,
// width, height; or `images`, one a day) and both readings (`reads`: when, and how far zoomed).
const ISO_AT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?Z$/;
export const GRAPHIC_COLUMNS = ["artist", "day", "stage", "start", "end"];
export function graphicReadRows(text) {
  const lines = text.split("\n").map(l => l.replace(/\r$/, "")).filter(l => l.trim() && !/^(#|Headings:)/.test(l));
  if (!lines.length || lines[0] !== GRAPHIC_COLUMNS.join("\t")) throw new Error(`a reading must start with the header ${GRAPHIC_COLUMNS.join(" ")}`);
  return lines.slice(1).map(l => { const c = l.split("\t"); return Object.fromEntries(GRAPHIC_COLUMNS.map((k, i) => [k, (c[i] || "").trim()])); });
}
const rowKey = r => GRAPHIC_COLUMNS.map(k => String(r[k] ?? "").trim()).join("\t");
// The rows both readings give, in the first reading's order, and every row
// only one of them gives (held out). `kept` (rows.tsv) must be exactly the
// agreed rows: a row both readings give may not be dropped silently, and a
// row only one gives may not be kept.
export function graphicReadsAgree(read1, read2, kept) {
  const p = [], k2 = new Set(read2.map(rowKey)), k1 = new Set(read1.map(rowKey));
  for (const [i, rs] of [read1, read2].entries()) {
    const seen = new Set();
    for (const r of rs) { const k = rowKey(r); if (seen.has(k)) p.push(`reading ${i + 1} gives the row "${k}" twice`); seen.add(k); }
  }
  const agreed = read1.filter(r => k2.has(rowKey(r)));
  const heldOut = [...read1.filter(r => !k2.has(rowKey(r))).map(r => ({ reading: 1, ...r })), ...read2.filter(r => !k1.has(rowKey(r))).map(r => ({ reading: 2, ...r }))];
  const want = agreed.map(rowKey), got = kept.map(rowKey);
  for (const k of got) if (!want.includes(k)) p.push(`rows.tsv keeps "${k}", which the two readings do not both give`);
  for (const k of want) if (!got.includes(k)) p.push(`rows.tsv leaves out "${k}", which both readings give`);
  return { agreed, heldOut, problems: p };
}
function graphicProblems(src, tag) {
  // A post that prints one picture a day names them all, in order (images).
  const p = [], imgs = Array.isArray(src.images) ? src.images : [src.image || {}];
  if ("images" in src && ("image" in src || imgs.length < 2 || new Set(imgs.map(i => i?.url)).size !== imgs.length)) p.push(`${tag}: images is two or more different pictures, in place of image`);
  for (const img of imgs.map(i => i || {})) {
    if (!/^https:\/\/[^/\s]+\/\S+$/.test(img.url || "")) p.push(`${tag}: a schedule graphic names no https picture address`);
    if (/[?&](user|token|session|sid|auth|day)[^=]*=/i.test(img.url || "")) p.push(`${tag}: the picture address carries a user, session or day parameter`);
    if (!(Number.isInteger(img.width) && Number.isInteger(img.height) && img.width >= 500 && img.height >= 500)) p.push(`${tag}: the picture's size is missing or under 500 pixels a side`);
  }
  const reads = Array.isArray(src.reads) ? src.reads : [];
  if (reads.length !== 2) p.push(`${tag}: a schedule graphic is read exactly twice`);
  if (reads.some(r => !ISO_AT.test(r?.at || ""))) p.push(`${tag}: a reading has no time (UTC, ISO)`);
  if (reads.some(r => !(typeof r?.zoom === "number" && r.zoom >= 2))) p.push(`${tag}: each reading is zoomed in at least 2x`);
  if (reads.length === 2 && reads[0].at === reads[1].at) p.push(`${tag}: the two readings are one reading`);
  if (!/^[0-9a-f]{64}$/.test(src.read2Sha256 || "")) p.push(`${tag}: the second reading's hash is missing`);
  if (src.read2Sha256 && src.read2Sha256 === src.sha256) p.push(`${tag}: the second reading is the first, copied`);
  if (src.fetchedVia !== "browser") p.push(`${tag}: a schedule graphic is read in a browser`);
  if (src.heldOut != null && !(typeof src.heldOut === "string" && src.heldOut.trim().length > 10)) p.push(`${tag}: heldOut is not a sentence`);
  return p;
}
// Display names for the hosts a source can sit on; anything else is shown as
// its bare host name.
export const SITE_NAMES = {
  "clashfinder.com": "Clashfinder", "en.wikipedia.org": "Wikipedia", "instagram.com": "Instagram", "facebook.com": "Facebook",
  "x.com": "X", "twitter.com": "X", "residentadvisor.net": "Resident Advisor", "ra.co": "Resident Advisor",
  "edm.com": "EDM.com", "billboard.com": "Billboard", "mixmag.net": "Mixmag", "dancingastronaut.com": "Dancing Astronaut",
  "youredm.com": "Your EDM", "edmtunes.com": "EDMTunes", "rollingstone.com": "Rolling Stone", "pitchfork.com": "Pitchfork",
  "consequence.net": "Consequence", "nme.com": "NME", "djmag.com": "DJ Mag", "edmidentity.com": "EDM Identity",
  "efestivals.co.uk": "eFestivals", "festicket.com": "Festicket", "songkick.com": "Songkick", "setlist.fm": "setlist.fm",
  "1001tracklists.com": "1001Tracklists", "musicfestivalwizard.com": "Music Festival Wizard", "edmmaniac.com": "EDM Maniac",
};
export const hostOf = u => { try { return new URL(u).hostname.replace(/^(www|m|mobile)\./, ""); } catch { return ""; } };
export const siteName = host => SITE_NAMES[host] || host;
export const sourceLabel = src => KINDS[src.kind]?.label(siteName(src.site), src) || siteName(src.site);
export const sourceShort = src => KINDS[src.kind]?.short(siteName(src.site), src) || siteName(src.site);

// The fields a ledger's source must carry. Returns a list of problems.
const DAY = /^\d{4}-\d{2}-\d{2}$/;
export function sourceProblems(src, tag) {
  const p = [];
  if (!src || typeof src !== "object") return [`${tag}: no source`];
  if (!KINDS[src.kind]) p.push(`${tag}: unknown source kind "${src.kind}"`);
  if (!/^https:\/\/[^/\s]+\/\S*$/.test(src.url || "")) p.push(`${tag}: source url ${src.url || "(none)"} is not an https address`);
  else if (hostOf(src.url) !== src.site) p.push(`${tag}: source url ${src.url} is not on ${src.site}`);
  if (/[?&](user|token|session|sid|auth)[^=]*=/i.test(src.url || "")) p.push(`${tag}: source url carries a user or session parameter`);
  if (!src.title) p.push(`${tag}: source has no title`);
  if (!DAY.test(src.fetchedAt || "")) p.push(`${tag}: source has no fetch date`);
  if (src.edited && !(DAY.test(src.edited) && src.edited <= src.fetchedAt)) p.push(`${tag}: the source's edit date is not a date before it was read`);
  if (src.published != null && !DAY.test(src.published)) p.push(`${tag}: source published "${src.published}" is not a date`);
  if (!["full", "partial"].includes(src.scope)) p.push(`${tag}: source scope "${src.scope}" is neither full nor partial`);
  if (!/^[0-9a-f]{64}$/.test(src.sha256 || "")) p.push(`${tag}: source text hash missing`);
  if (src.kind === "schedule_graphic") p.push(...graphicProblems(src, tag));
  else if (["image", "images", "reads", "read2Sha256", "heldOut"].some(k => k in src)) p.push(`${tag}: only a schedule graphic names a picture, readings or held-out slots`);
  return p;
}

// A billing appears in a text when its letters and digits do, in order, with
// only spacing, punctuation and case between: "Martin Garrix" is in
// "MARTIN GARRIX," and "Chase & Status" in "Chase &amp; Status".
const fold = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/&amp;/g, "&").toLowerCase().replace(/[^\p{L}\p{N}&+]+/gu, " ").trim();
export const billedIn = (text, billing) => {
  const b = fold(billing);
  return !!b && ` ${fold(text)} `.includes(` ${b} `);
};

// The census's dated run for a year, every day in order with its label. A
// festival held over two or more weekends ("W1 a..b; W2 c..d") runs over the
// days of each weekend only, each labelled "Weekend N · <weekday>"; a single
// run's days are labelled with their weekday.
export function censusRun(cen) {
  const blocks = cen?.dates ? parseDates(cen.dates) : null;
  if (!blocks) return { dates: [], labels: [], weekends: 0 };
  const days = expandDays(blocks);
  return { dates: days.map(d => d.date), labels: days.map(d => d.label), weekends: blocks.length };
}

export function readSource(id, method = METHOD) {
  const dir = sourceDir(id, method), meta = join(dir, "source.json"), txt = join(dir, "source.txt");
  if (!existsSync(meta) || !existsSync(txt)) throw new Error(`${id}: no saved source in ${dir} (source.json and source.txt)`);
  return { meta: JSON.parse(readFileSync(meta, "utf8")), text: readFileSync(txt, "utf8"), dir };
}

// ── Clashfinder's line-up view (/m/<event>/), as markdown ──
// "# <title>", then either per day "## Wednesday 7th August" with per stage
// "### Stage" under it, or per stage "## Stage" with per day "### Friday 28th
// August" under it (the view prints whichever its editor chose); then one
// line per set "16:00 - 17:15The Act". A day heading carries no year; its
// weekday must be true of the edition's date with that day and month. The
// fetch may insert zero-width spaces inside a weekday, and escape an
// underscore in a stage name ("Sub\_Aural").
const MONTHS = ["january","february","march","april","may","june","july","august","september","october","november","december"];
const WEEKDAYS = ["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
const ZW = /[\u200B-\u200D\uFEFF]/g;
// A day heading prints its weekday and day of the month, with the month
// before or after the day ("Friday 28th August", "Thursday Jun 25th") or not
// at all ("Thursday 18th"); without a month it must still name exactly one
// of the edition's dates. A printed year must be the date's.
const DAY_HEADING = /^([A-Za-z]+)\s+(?:([A-Za-z]+)\s+)?(\d{1,2})(?:st|nd|rd|th)?(?:\s+([A-Za-z]+))?(?:\s+(\d{4}))?$/;
const monthOf = w => { if (!w) return -1; const x = w.toLowerCase(); return x.length >= 3 ? MONTHS.findIndex(m => m.startsWith(x)) : -1; };
function readDayHeading(h) {
  const m = DAY_HEADING.exec(h.replace(ZW, "").trim());
  if (!m || !WEEKDAYS.includes(m[1].toLowerCase()) || (m[2] && m[4])) return null;
  const word = m[2] || m[4], mon = monthOf(word);
  if (word && mon < 0) return null;
  return { wd: m[1].toLowerCase(), dom: +m[3], mon, year: m[5] ? +m[5] : null };
}
// Some views print the date alone, month first ("9/19/2025") or day first
// ("28/3/2025", "24/5/25"): it names a day only when exactly one of the two
// readings is one of the edition's dates.
const NUM_HEADING = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/;
const isDayHeading = h => !!readDayHeading(h) || NUM_HEADING.test(h.replace(ZW, "").trim());
export function clashfinderDay(heading, dates) {
  const n = NUM_HEADING.exec(heading.replace(ZW, "").trim());
  if (n) {
    const y = n[3].length === 2 ? `20${n[3]}` : n[3];
    const iso = (m, d) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const hits = [...new Set([dates.indexOf(iso(n[1], n[2])), dates.indexOf(iso(n[2], n[1]))])].filter(i => i >= 0);
    return hits.length === 1 ? hits[0] + 1 : null;
  }
  const r = readDayHeading(heading);
  if (!r) return null;
  const hits = dates.map((d, i) => [new Date(d + "T12:00:00Z"), i]).filter(([t]) => t.getUTCDate() === r.dom && (r.mon < 0 || t.getUTCMonth() === r.mon) && (!r.year || t.getUTCFullYear() === r.year) && WEEKDAYS[t.getUTCDay()] === r.wd);
  return hits.length === 1 ? hits[0][1] + 1 : null;
}
// The saved page's HTML (source.html, the same fetch as source.txt) carries
// each set's start and end as a timestamp beside the time it prints:
// <div class="act …" data-start-time="ms" data-end-time="ms"><span
// class="actTime">4:50 - 5:50</span><span class="actNm">Name</span>.
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = s => s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e.toLowerCase()] ?? m);
export function clashfinderTimes(html) {
  const out = [], re = /<div class="act[^"]*"[^>]*?data-start-time="(\d+)" data-end-time="(\d+)"[^>]*><span class="actTime">([^<]*)<\/span><span class="actNm">([\s\S]*?)<\/span>/g;
  let m;
  // A slot the editor left without a name ("noname" ids, a blank actNm) is
  // not a set: the page's text prints nothing for it.
  while ((m = re.exec(html))) out.push({ start: +m[1], end: +m[2], printed: m[3].trim(), act: decode(m[4].replace(/<[^>]+>/g, "")).replace(ZW, "").trim() });
  return out.filter(x => x.act);
}
// "HH:MM" of a timestamp in a time zone.
export const localHHMM = (ms, tz) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(ms));
const unescape = s => s.replace(/\\([\\`*_{}\[\]()#+\-.!|])/g, "$1");
// The line-up view's own heading (<h1 id="festName">) in the HTML saved from
// the same fetch: newer reads of the page leave it out of the text.
export function clashfinderHeading(html) {
  const m = /<h1 id="festName">([^<]*)</.exec(html || "");
  return m ? decode(m[1]).replace(ZW, "").trim() : "";
}
export function parseClashfinder(md, html) {
  const lines = md.replace(/\r/g, "").split("\n").map(l => l.replace(ZW, "").trim()).filter(Boolean);
  const title = unescape((lines.find(l => /^# /.test(l)) || "").slice(2).trim()) || clashfinderHeading(html);
  // Stage-major when more "###" headings than "##" headings read as days (a
  // day-first page may open on a warm-up night whose heading is not a date).
  const daysAt = re => lines.filter(l => re.test(l) && isDayHeading(l.replace(/^#+ /, ""))).length;
  const stageMajor = daysAt(/^### /) > daysAt(/^## /);
  const days = [], byHeading = new Map();
  const dayOf = h => { if (!byHeading.has(h)) { const d = { heading: h, stages: [] }; byHeading.set(h, d); days.push(d); } return byHeading.get(h); };
  let day = null, stage = null, outer = null, twelveHour = false;
  for (const l of lines) {
    let m;
    if ((m = /^## (.+)$/.exec(l))) {
      const h = unescape(m[1].trim());
      if (stageMajor) { outer = h; day = null; stage = null; }
      else { day = dayOf(h); stage = null; }
      continue;
    }
    if ((m = /^### (.+)$/.exec(l))) {
      const h = unescape(m[1].trim());
      if (stageMajor) {
        if (!outer) throw new Error(`day "${h}" before any stage`);
        day = dayOf(h);
        day.stages.push(stage = { name: outer, acts: [] });
      } else {
        if (!day) throw new Error(`stage "${h}" before any day`);
        day.stages.push(stage = { name: h, acts: [] });
      }
      continue;
    }
    // A view set to a 12-hour clock prints "12:45 - 1:45" with no am or pm;
    // the page marks it twelveHour, and its times are read from the saved
    // page's own timestamps (clashfinderTimes) instead.
    if ((m = /^(\d{1,2}:\d{2}) - (\d{1,2}:\d{2})\s*(.+)$/.exec(l))) {
      if (!/^\d{2}:/.test(m[1]) || !/^\d{2}:/.test(m[2])) twelveHour = true;
      if (!stage) throw new Error(`set "${l}" outside a stage`);
      // A stray comma after a name ("LAURENT GARNIER,") is the page's
      // punctuation, not part of the billing.
      stage.acts.push({ start: m[1], end: m[2], act: unescape(m[3].trim()).replace(/\s*,$/, "") });
    }
  }
  if (!title) throw new Error("no title");
  if (!days.length || !days.some(d => d.stages.some(s => s.acts.length))) throw new Error("no sets");
  return { title, days, stageMajor, twelveHour };
}
