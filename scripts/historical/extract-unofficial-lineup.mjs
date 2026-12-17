#!/usr/bin/env node
// extract-unofficial-lineup.mjs — a past edition's lineup from an unofficial
// source (unofficial.mjs): a fan-made Clashfinder timetable, an article,
// Wikipedia, a social post or a poster, for years no official page survives.
//
//   node scripts/historical/extract-unofficial-lineup.mjs <edition-id>
//
// Reads <cache>/unofficial/<id>/source.json and source.txt. source.json:
//   { kind, url, title, fetchedAt, fetchedVia, scope: "full"|"partial",
//     format: "clashfinder" | "rows", publisher?, published?, note? }
// format "clashfinder" parses the line-up view (clashfinder.com/m/<event>/):
// each day heading must name one of the edition's dates; each act is billed
// on its day and stage, never with its time. format "rows" reads rows.tsv
// beside it (artist, day, stage; day and stage may be blank), listed by hand
// from the source; a row's day needs `days` in source.json, the words the
// source prints for that day ({ "1": "Friday" }), which must appear in the text.
//
// Every billing must appear in the saved text (billedIn), whatever the
// format. Dates come from the census's dated run for the year (datesFrom).
// Day numbers in the source (rows.tsv `day`, source.json `days`, Clashfinder
// headings) count over that whole run. A day the festival cancelled is
// registered in `cancelledDays` (date, weekday, reason and a saved article
// that says so, cancelled-<date>.txt beside the source, quoting it); it is
// left out of the edition's dates and every billing on it is dropped, so no
// act is credited with a day that never happened. The first or last day of
// the run may carry no acts (an arrival or departure day); a day between
// them may not; such an empty day is left out of the registry's dates.
// An act printed two ways that read as one name (Sven Väth / Sven Vath) is
// kept under its first spelling; the ledger lists the other (`spellings`).
//
// A set-time edition (method unofficial_schedule, unofficial.mjs) is read the
// same way from <cache>/schedule/<id>/, keeping each set's printed start and
// end: Clashfinder's times as printed, or rows.tsv's `start` and `end`
// columns (24-hour, festival-local; a set after midnight keeps the night it
// belongs to, as the source lists it). A blank end is a set printed with only
// a start (openEnd), never an invented one.
//
// Writes data/historical/sheets/<id>.lineup.tsv (a lineup) or
// data/historical/sheets/<id>.tsv (a schedule, plus its line in
// expected-counts.json), and data/historical/ledger/<id>.json.

import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { EDITIONS, dropReason } from "./editions.mjs";
import { sha256 } from "./wayback.mjs";
import { censusRow, CENSUS } from "./extract-creamfields.mjs";
import { METHOD, SCHEDULE_METHOD, UNOFFICIAL_METHODS, SCHEDULE_KINDS, readSource, hostOf, billedIn, sourceProblems, parseClashfinder, clashfinderDay, clashfinderTimes, localHHMM, censusRun } from "./unofficial.mjs";
import { slug } from "./lib.mjs";

const readSheet = file => {
  const [head, ...lines] = readFileSync(file, "utf8").split("\n").filter(Boolean);
  const cols = head.split("\t");
  return lines.map(l => Object.fromEntries(l.split("\t").map((v, i) => [cols[i], v])));
};

const editDistance = (a, b) => {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
};

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

// Each registered cancelled day: a date in the run, and a saved article
// (cancelled-<date>.txt) that quotes the cancellation.
function cancelledDays(id, ed, run) {
  return (ed.cancelledDays || []).map(c => {
    const s = c.source || {};
    if (!run.includes(c.date)) throw new Error(`${id}: cancelled day ${c.date} is not in the census run`);
    const wd = new Date(c.date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
    if (c.weekday !== wd) throw new Error(`${id}: cancelled day ${c.date} is a ${wd}, not ${c.weekday}`);
    if (!c.reason) throw new Error(`${id}: cancelled day ${c.date} has no reason`);
    if (!/^https:\/\/[^/\s]+\/\S*$/.test(s.url || "") || !s.title || !s.publisher || !/^\d{4}-\d{2}-\d{2}$/.test(s.published || "") || !/^\d{4}-\d{2}-\d{2}$/.test(s.fetchedAt || ""))
      throw new Error(`${id}: cancelled day ${c.date} needs a source with an https url, title, publisher, published and fetchedAt`);
    if (s.published < c.date) throw new Error(`${id}: cancelled day ${c.date}: the source was published ${s.published}, before the day`);
    const file = join(readSource(id, ed.method).dir, `cancelled-${c.date}.txt`);
    if (!existsSync(file)) throw new Error(`${id}: cancelled day ${c.date} needs the article saved as ${file}`);
    const text = readFileSync(file, "utf8");
    if (!c.quote || !billedIn(text, c.quote)) throw new Error(`${id}: cancelled day ${c.date}: the quote is not in the saved article`);
    return { date: c.date, weekday: c.weekday, reason: c.reason, quote: c.quote,
      source: { url: s.url, site: hostOf(s.url), title: s.title, publisher: s.publisher, published: s.published, fetchedAt: s.fetchedAt,
        sha256: sha256(Buffer.from(text, "utf8")) } };
  });
}

// Every edition day carries an act, and a run day left out of the edition
// (an empty arrival or departure day) carries none.
function everyDay(id, rows, run, cancelled, kept) {
  run.forEach((d, i) => {
    if (cancelled.some(c => c.date === d)) return;
    const has = rows.some(r => r.day === i + 1);
    if (kept.includes(d) && !has) throw new Error(`${id}: no act is on day ${i + 1} (${d}); an empty first or last day is left out of the registry's dates`);
    if (!kept.includes(d) && has) throw new Error(`${id}: acts are billed on ${d}, which the registry leaves out`);
  });
}

export function extract(id) {
  const ed = EDITIONS[id];
  if (!ed) throw new Error(`unknown edition ${id}`);
  if (!UNOFFICIAL_METHODS.includes(ed.method)) throw new Error(`${id} is registered as ${ed.method}, not ${UNOFFICIAL_METHODS.join(" or ")}`);
  const timed = ed.method === SCHEDULE_METHOD;
  const { meta, text, dir } = readSource(id, ed.method);
  const cen = censusRow(ed.festivalId, ed.year);
  if (!cen || !["occurred", "scheduled_unverified", "partly_canceled"].includes(cen.lifecycle) || !cen.dates) throw new Error(`${id}: the census has no dated ${ed.year} run for ${ed.festivalId}`);
  const { dates: run, labels, weekends } = censusRun(cen);
  // `dates` below is the whole run: source day numbers count over it.
  const dates = run;
  const cancelled = cancelledDays(id, ed, run);
  const ran = run.filter(d => !cancelled.some(c => c.date === d));
  // The registry's dates: the days that ran, less at most an empty first and
  // an empty last day (checked against the rows below).
  const kept = ed.dates.map(([d]) => d);
  const trims = [ran, ran.slice(1), ran.slice(0, -1), ran.slice(1, -1)];
  if (!ed.undated && !trims.some(t => t.length && JSON.stringify(t) === JSON.stringify(kept))) throw new Error(`${id}: registry dates ${kept.join(",")} are not the census run ${cen.dates}${cancelled.length ? ` without its cancelled days` : ""} (only an empty first or last day may be left out)`);
  // A festival held over several weekends labels each day with its weekend,
  // as the census run does; a single run carries no labels of its own.
  const want = kept.map(d => labels[run.indexOf(d)]);
  if (weekends > 1 && JSON.stringify(ed.dayLabels || []) !== JSON.stringify(want)) throw new Error(`${id}: the census run has ${weekends} weekends, so the registry's dayLabels must be ${JSON.stringify(want)}`);
  if (weekends <= 1 && ed.dayLabels) throw new Error(`${id}: dayLabels are only for a festival held over several weekends`);
  const source = { kind: meta.kind, site: hostOf(meta.url), url: meta.url, title: meta.title, ...(meta.publisher && { publisher: meta.publisher }),
    ...(meta.published && { published: meta.published }), ...(timed && meta.editDate && { edited: meta.editDate }), fetchedAt: meta.fetchedAt, fetchedVia: meta.fetchedVia, scope: meta.scope,
    sha256: sha256(Buffer.from(text, "utf8")), bytes: Buffer.byteLength(text, "utf8") };
  const bad = sourceProblems(source, id);
  // A timetable that misses stages or days the festival had would claim a
  // complete schedule it does not have.
  if (timed && source.scope !== "full") bad.push(`${id}: a ${source.scope} timetable cannot make a schedule; keep its lineup`);
  if (!timed && source.kind === "festival_site") bad.push(`${id}: the festival's own site is read for a lineup from its archived captures, not as an unofficial source`);
  if (timed && !SCHEDULE_KINDS.includes(source.kind)) bad.push(`${id}: a ${source.kind} source is not trusted for set times (${SCHEDULE_KINDS.join(", ")} only)`);
  // A festival held over two weekends may keep each weekend on its own
  // Clashfinder page (tml2025w1, tml2025w2). source.json's `parts` names a
  // folder beside it for each further page, saved the same way; the pages
  // are read as one timetable and the ledger keeps each page's own hash.
  const parts = (meta.parts || []).map(name => {
    const pd = join(dir, name), pm = join(pd, "source.json"), pt = join(pd, "source.txt");
    if (!/^[\w-]+$/.test(name) || !existsSync(pm) || !existsSync(pt)) throw new Error(`${id}: part "${name}" has no saved source in ${pd}`);
    const m = JSON.parse(readFileSync(pm, "utf8")), t = readFileSync(pt, "utf8");
    if (m.kind !== meta.kind || m.format !== meta.format || meta.format !== "clashfinder") throw new Error(`${id}: part "${name}" is not another page of the same Clashfinder timetable`);
    if (m.scope !== meta.scope || (m.publisher || null) !== (meta.publisher || null)) throw new Error(`${id}: part "${name}" does not have the first page's scope and publisher`);
    const ps = { url: m.url, title: m.title, ...(m.editDate && { edited: m.editDate }), fetchedAt: m.fetchedAt, fetchedVia: m.fetchedVia, sha256: sha256(Buffer.from(t, "utf8")), bytes: Buffer.byteLength(t, "utf8") };
    bad.push(...sourceProblems({ ...source, ...ps }, `${id} part ${name}`));
    if (hostOf(m.url) !== source.site) bad.push(`${id}: part "${name}" is on ${hostOf(m.url)}, not ${source.site}`);
    return { name, dir: pd, text: t, meta: m, source: ps };
  });
  if (!timed && parts.length) bad.push(`${id}: a timetable kept on several pages is only read for its set times`);
  if (parts.length) source.parts = parts.map(pt => pt.source);
  if (bad.length) throw new Error(bad.join("\n"));
  const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
  // A timetable prints a set's time against its billing, stage or day
  // ("18:00 - 18:30Niva", "sáb., 14 de mar13:00"): the checks read them apart.
  const allText = [text, ...parts.map(pt => pt.text)].join("\n");
  const readable = timed || meta.format === "clashfinder" ? allText.replace(/(\d{1,2}:\d{2})/g, " $1 ") : allText;
  // A listing app prints a tag against the name ("KygoHeadliner",
  // "PADRE GUILHERMEElectronic"); a schedule's billing may also be read with
  // such a join split, never instead of the text as printed.
  const unjoined = timed && meta.format === "rows" ? readable.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2").replace(/(\p{Lu})(\p{Lu}\p{Ll})/gu, "$1 $2") : readable;
  const inText = s => billedIn(readable, s) || billedIn(unjoined, s);

  let rows, stageOrder = [], printed;
  const outside = [];
  if (meta.format === "clashfinder") {
    const pages = [{ name: null, dir, text, url: source.url }, ...parts.map(pt => ({ name: pt.name, dir: pt.dir, text: pt.text, url: pt.source.url }))];
    for (const pg of pages) if (!/^https:\/\/clashfinder\.com\/m\/[\w-]+\/$/.test(pg.url) || hostOf(pg.url) !== "clashfinder.com") throw new Error(`${id}: a Clashfinder source must be a line-up view (clashfinder.com/m/<event>/)`);
    const read = pages.map(pg => { const hf = join(pg.dir, "source.html"); return { ...pg, page: parseClashfinder(pg.text, existsSync(hf) ? readFileSync(hf, "utf8") : "") }; });
    // A title may give the year as two digits ("Lollapalooza Chile 25") when
    // the page's own address names it in full (/m/lollapaloozachile2025/).
    const namesYear = (t, url) => t.includes(String(ed.year)) || t.includes(`'${String(ed.year).slice(2)}`) || (new RegExp(`(^|\\s)${String(ed.year).slice(2)}$`).test(t.replace(/ Line-Up$/, "")) && url.includes(`${ed.year}/`));
    for (const { page: pp, url } of read) if (!namesYear(pp.title, url)) throw new Error(`${id}: the timetable's title "${pp.title}" does not name ${ed.year}`);
    const page = { title: read[0].page.title, days: read.flatMap(r => r.page.days), twelveHour: read.some(r => r.page.twelveHour) };
    const headings = page.days.map(d => d.heading);
    if (new Set(headings).size !== headings.length) throw new Error(`${id}: two pages print the same day heading`);
    rows = [];
    printed = { title: page.title, days: headings, ...(parts.length && { titles: read.map(r => r.page.title) }) };
    // A 12-hour view: each set's time is its own timestamp in the saved page
    // (source.html, the same fetch), read at the page's own offset where it
    // declares one, and in the festival's time zone where it does not. It is
    // matched by its printed time and name, must fall on the night of the
    // day it is printed under, and must agree with the printed hour and minute.
    let clock = null, times = null, pageOffset = null;
    if (page.twelveHour) {
      if (!timed) throw new Error(`${id}: a 12-hour timetable is only read for its set times`);
      times = []; const files = [], offsets = new Set();
      for (const r of read) {
        const hf = join(r.dir, "source.html");
        if (!existsSync(hf)) throw new Error(`${id}: the timetable prints 12-hour times with no am or pm; save the page's HTML from the same fetch as ${hf}`);
        const html = readFileSync(hf, "utf8"), own = clashfinderTimes(html);
        // The page keeps its timestamps against the offset its editor set
        // (tzOffset, in seconds); its printed clock is that offset's wall time,
        // which is read here even where the editor set another zone than the
        // festival's (ARC 2025 printed Chicago's day against UTC+1).
        const offs = [...new Set([...html.matchAll(/["']?\btzOffset["']?\s*:\s*(-?\d+)/g)].map(m => +m[1]))];
        if (offs.length > 1) throw new Error(`${id}: ${hf} declares several tzOffset values (${offs.join(", ")})`);
        if (offs.length && (Math.abs(offs[0]) > 14 * 3600 || offs[0] % 60)) throw new Error(`${id}: ${hf} declares tzOffset ${offs[0]}, not an offset in seconds`);
        const off = offs.length ? offs[0] : null;
        offsets.add(off);
        const n = r.page.days.reduce((x, d) => x + d.stages.reduce((y, st) => y + st.acts.length, 0), 0);
        if (own.length !== n) throw new Error(`${id}: ${hf} has ${own.length} timed sets, the text ${n}`);
        times.push(...own.map(t => ({ ...t, off })));
        files.push({ file: r.name ? `${r.name}/source.html` : "source.html", sha256: sha256(readFileSync(hf)), sets: n, off });
      }
      // Two weekends' pages may each declare their own offset (an editor set
      // Central time for Electric Forest 2017's second weekend): each set is
      // then read at its own page's offset, and the ledger names each page's.
      if (offsets.size > 1 && offsets.has(null)) throw new Error(`${id}: some pages declare a tzOffset and some do not`);
      pageOffset = [...offsets][0];
      const perPage = ({ off, ...f }) => offsets.size > 1 ? { ...f, pageOffset: off } : f;
      clock = { ...perPage(files[0]), ...(offsets.size === 1 && (pageOffset !== null ? { pageOffset } : { timezone: ed.timezone })), ...(files.length > 1 && { parts: files.slice(1).map(perPage) }) };
    }
    const hm = t => { const [h, m] = t.split(":").map(Number); return `${h % 12}:${m}`; };
    // A set belongs to a day's night when it starts that day, or the next
    // morning before the edition's rollover hour (the hour the build and the
    // validator use to place a set after midnight on the night before).
    const wall = (ms, off) => new Date(ms + off * 1000).toISOString();
    const dateIn = (ms, off) => off !== null ? wall(ms, off).slice(0, 10) : new Intl.DateTimeFormat("en-CA", { timeZone: ed.timezone }).format(new Date(ms));
    const clockAt = (ms, off) => off !== null ? wall(ms, off).slice(11, 16) : localHHMM(ms, ed.timezone);
    const nextDay = d => new Date(Date.parse(d + "T12:00:00Z") + 864e5).toISOString().slice(0, 10);
    const early = (ms, off) => +clockAt(ms, off).slice(0, 2) < (ed.rolloverHour ?? 6);
    const onNight = (ms, d, off) => dateIn(ms, off) === d || (dateIn(ms, off) === nextDay(d) && early(ms, off));
    // When that reads two sets onto one night (the same billing at the same
    // printed time on consecutive nights), a set before the rollover hour on
    // its own date is the night before's.
    const strictly = (ms, d, off) => (dateIn(ms, off) === d && !early(ms, off)) || (dateIn(ms, off) === nextDay(d) && early(ms, off));
    const printedAs = new Map();
    for (const d of page.days) for (const st of d.stages) for (const a of st.acts) { const k = `${a.start} - ${a.end}|${slug(a.act)}`; printedAs.set(k, (printedAs.get(k) || 0) + 1); }
    const toClock = (a, day) => {
      let hits = times.filter(t => !t.used && t.printed === `${a.start} - ${a.end}` && slug(t.act) === slug(a.act) && onNight(t.start, dates[day - 1], t.off));
      const agree = h => h.length && h.every(t => t.start === h[0].start && t.end === h[0].end);
      if (!agree(hits)) hits = hits.filter(t => strictly(t.start, dates[day - 1], t.off));
      // The same billing at the same printed time twice on a night (two
      // stages' "Surprise" sets) is one reading: any of its timestamps will do
      // when they all agree and the page prints no more such sets than that.
      if (!agree(hits) || hits.length > printedAs.get(`${a.start} - ${a.end}|${slug(a.act)}`)) throw new Error(`${id}: "${a.start} - ${a.end} ${a.act}" on ${dates[day - 1]} matches ${hits.length} timestamps in source.html`);
      const t = hits[0]; t.used = true;
      const start = clockAt(t.start, t.off), end = clockAt(t.end, t.off);
      if (hm(start) !== hm(a.start) || hm(end) !== hm(a.end)) throw new Error(`${id}: ${a.act}: the page's timestamp reads ${start}-${end}, not ${a.start}-${a.end} on a 12-hour clock`);
      return { start, end };
    };
    printed.clock = clock ? "12-hour, times read from the page's own timestamps" : "24-hour";
    if (clock) printed.timesFrom = clock;
    // A day printed outside the edition's dates (a warm-up night, a city
    // party before the site opens, a second weekend kept on its own page) is
    // left out only when the registry's exclude.days names its heading and
    // why; every set on it is listed in the ledger.
    const offDays = timed ? (ed.exclude?.days || []) : [];
    for (const o of offDays) {
      if (!o.heading || !o.why) throw new Error(`${id}: each exclude.days entry needs a heading and a why`);
      if (!page.days.some(d => d.heading === o.heading)) throw new Error(`${id}: excluded day "${o.heading}" is not printed in the timetable`);
      if (clashfinderDay(o.heading, dates)) throw new Error(`${id}: excluded day "${o.heading}" is one of the edition's dates`);
    }
    const dayHeading = new Map();
    for (const d of page.days) {
      const day = clashfinderDay(d.heading, dates);
      // Two headings for one date ("Friday 18th July" on one page, "18/7/2025"
      // on another) would read one day twice.
      if (day && dayHeading.has(day)) throw new Error(`${id}: "${dayHeading.get(day)}" and "${d.heading}" are both ${dates[day - 1]}`);
      if (day) dayHeading.set(day, d.heading);
      const off = offDays.find(o => o.heading === d.heading);
      if (off) { for (const s of d.stages) for (const a of s.acts) outside.push({ day: d.heading, stage: s.name, start: a.start, end: a.end, billing: a.act, why: off.why }); continue; }
      if (!day) { if (d.stages.some(s => s.acts.length)) throw new Error(`${id}: day "${d.heading}" is not one of the edition's dates (${dates.join(", ")})`); continue; }
      for (const s of d.stages) {
        if (s.acts.length && !stageOrder.includes(s.name)) stageOrder.push(s.name);
        for (const a of s.acts) rows.push({ artist: a.act, day, stage: s.name, ...(timed && (times ? toClock(a, day) : { start: a.start, end: a.end })) });
      }
    }
    everyDay(id, rows, dates, cancelled, kept);
  } else if (meta.format === "rows") {
    const file = join(dir, "rows.tsv");
    if (!existsSync(file)) throw new Error(`${id}: format rows needs ${file}`);
    rows = readSheet(file).map(r => ({ artist: (r.artist || "").trim(), day: r.day ? +r.day : "", stage: (r.stage || "").trim(),
      ...(timed && { start: (r.start || "").trim(), end: (r.end || "").trim() }) }));
    for (const r of rows) {
      if (!r.artist) throw new Error(`${id}: a row has no artist`);
      if (timed) {
        if (r.day === "" || !r.stage) throw new Error(`${id}: ${r.artist}: a set needs its day and stage`);
        if (!HHMM.test(r.start)) throw new Error(`${id}: ${r.artist}: start "${r.start}" is not a 24-hour HH:MM`);
        if (r.end && !HHMM.test(r.end)) throw new Error(`${id}: ${r.artist}: end "${r.end}" is not a 24-hour HH:MM`);
      }
      if (r.day !== "" && !(Number.isInteger(r.day) && r.day >= 1 && r.day <= dates.length)) throw new Error(`${id}: ${r.artist} is on day ${r.day}, the edition has ${dates.length}`);
      if (r.day !== "" && !billedIn(readable, meta.days?.[r.day] || "\u0000")) throw new Error(`${id}: day ${r.day} has no printed name in the source (source.json days)`);
      if (r.stage && !inText(r.stage)) throw new Error(`${id}: stage "${r.stage}" is not in the source text`);
      if (r.stage && !stageOrder.includes(r.stage)) stageOrder.push(r.stage);
    }
    printed = { days: meta.days || null };
    if (!ed.undated) everyDay(id, rows, dates, cancelled, kept);
    if (ed.undated && rows.some(r => r.day !== "")) throw new Error(`${id}: undated, but a row carries a day`);
  } else throw new Error(`${id}: unknown source format "${meta.format}"`);
  if (timed && ed.undated) throw new Error(`${id}: a schedule cannot be undated`);
  // A fan timetable lists more than the music: classes, games, a silent
  // disco's channels, a stage of activities. The registry's `exclude` names
  // each such stage and billing, with why; each must be printed in the
  // source, and every row it removes is listed in the ledger. A row whose
  // billing has no letter or digit ("." on an empty slot) is no billing, and
  // "[TBA]" names no performer.
  // A source that misspells a stage on a few rows ("Aurora Pavillion" beside
  // "Aurora Pavilion") is mapped to the spelling it prints elsewhere: the
  // registry's stageSpellings names each, both must be printed, and the
  // ledger lists them. It runs before the exclusions, which name the
  // spelling kept.
  // A Clashfinder heading may print a host with the stage it takes over
  // ("Afterlife @ Freedom by Bud", "Mainstage hosted by MC Stretch"). The
  // registry's stageHosts maps each such heading to the stage it names, which
  // must be printed inside the heading; the ledger lists them. It runs before
  // stageSpellings.
  const stageHosts = ed.stageHosts || {};
  for (const [from, to] of Object.entries(stageHosts)) {
    if (!rows.some(r => r.stage === from)) throw new Error(`${id}: stage host heading "${from}" is not in the source rows`);
    if (!to || from === to || !from.includes(to)) throw new Error(`${id}: stage host heading "${from}" does not print the stage "${to}"`);
  }
  for (const r of rows) if (stageHosts[r.stage]) r.stage = stageHosts[r.stage];
  stageOrder = [...new Set(stageOrder.map(s => stageHosts[s] || s))];
  const stageSpellings = ed.stageSpellings || {};
  for (const [from, to] of Object.entries(stageSpellings)) {
    if (!rows.some(r => r.stage === from)) throw new Error(`${id}: stage spelling "${from}" is not in the source rows`);
    if (!rows.some(r => r.stage === to)) throw new Error(`${id}: stage spelling "${from}" maps to "${to}", which no row prints`);
    if (to in stageSpellings) throw new Error(`${id}: stage spelling "${from}" maps to "${to}", which is itself mapped`);
  }
  for (const r of rows) if (stageSpellings[r.stage]) r.stage = stageSpellings[r.stage];
  stageOrder = stageOrder.filter(s => !stageSpellings[s]);
  const excluded = [...outside];
  if (timed) {
    const ex = ed.exclude || {};
    if ((ex.stages?.length || ex.billings?.length) && !ex.why) throw new Error(`${id}: exclude needs a why`);
    for (const st of ex.stages || []) if (!rows.some(r => r.stage === st)) throw new Error(`${id}: excluded stage "${st}" is not in the source`);
    for (const b of ex.billings || []) if (!rows.some(r => r.artist === b)) throw new Error(`${id}: excluded billing "${b}" is not in the source`);
    // A single printed set (day, stage, start and billing), each with its own
    // why: a billing that also plays other sets the edition keeps.
    const isSet = (r, x) => r.day === x.day && r.stage === x.stage && r.start === x.start && r.artist === x.billing;
    for (const x of ex.sets || []) {
      if (!Number.isInteger(x.day) || !x.stage || !x.start || !x.billing || !x.why) throw new Error(`${id}: each exclude.sets entry needs a day number, stage, start, billing and why`);
      if (rows.filter(r => isSet(r, x)).length !== 1) throw new Error(`${id}: excluded set "${x.start} ${x.billing}" on ${x.stage}, day ${x.day}, is not exactly one printed row`);
    }
    const setWhy = r => (ex.sets || []).find(x => isSet(r, x))?.why;
    rows = rows.filter(r => {
      const why = !/[\p{L}\p{N}]/u.test(r.artist) ? "no billing printed" : /^\W*(tba|tbc|tbd)\W*$/i.test(r.artist) ? "no performer was billed" : (ex.stages || []).includes(r.stage) || (ex.billings || []).includes(r.artist) ? ex.why : setWhy(r) || null;
      if (why) excluded.push({ day: r.day, stage: r.stage, start: r.start, end: r.end || null, billing: r.artist, why });
      return !why;
    });
  }

  if (timed) everyDay(id, rows, dates, cancelled, kept);
  const missing = rows.filter(r => !inText(r.artist));
  if (missing.length) throw new Error(`${id}: not in the source text: ${[...new Set(missing.map(r => r.artist))].join("; ")}`);
  if (!rows.length) throw new Error(`${id}: no rows`);
  // A fan timetable that misspells an act the edition's own lineup prints
  // ("Nicole Moubader" for Nicole Moudaber) is read under the lineup's
  // spelling: the registry's billingSpellings names each, with why. The
  // misspelling must be printed in the timetable, the spelling must be a
  // billing in the edition's lineup sheet (sheets/<id>.lineup.tsv), and the
  // two must differ by at most two letters, so it corrects a typo and never
  // swaps one act for another. A timetable that prints an act by its
  // initials ("SCI" for String Cheese Incident) may also be read under the
  // lineup's name, when the printing is exactly the first letter of each of
  // that name's words. A timetable sorted by name may print a "The" band
  // library-style ("Funk Hunters, The"); that printing is read under the
  // lineup's "The Funk Hunters" too. The ledger lists them.
  const billingSpellings = ed.billingSpellings || {};
  if (Object.keys(billingSpellings).length) {
    const lf = join(ROOT, "data", "historical", "sheets", `${id}.lineup.tsv`);
    if (!existsSync(lf)) throw new Error(`${id}: billingSpellings need the edition's lineup sheet ${lf}`);
    const lineup = new Set(readSheet(lf).map(r => r.artist));
    if (!ed.billingSpellingsWhy) throw new Error(`${id}: billingSpellings need a billingSpellingsWhy`);
    for (const [from, to] of Object.entries(billingSpellings)) {
      if (!rows.some(r => r.artist === from)) throw new Error(`${id}: billing spelling "${from}" is not in the source rows`);
      if (!lineup.has(to)) throw new Error(`${id}: billing spelling "${from}" maps to "${to}", which the lineup sheet does not bill`);
      if (lineup.has(from) || slug(from) === slug(to)) throw new Error(`${id}: billing spelling "${from}" is not a misspelling of "${to}"`);
      const initials = to.split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(w => w[0]).join("").toLowerCase();
      const inverted = /^The \S/.test(to) && from === `${to.slice(4)}, The`;
      if (editDistance(slug(from), slug(to)) > 2 && !inverted && !(/^[\p{Lu}\p{N}]{2,}$/u.test(from) && from.toLowerCase() === initials)) throw new Error(`${id}: billing spelling "${from}" is more than two letters from "${to}", and not its initials`);
    }
    for (const r of rows) if (billingSpellings[r.artist]) r.artist = billingSpellings[r.artist];
  }
  // One spelling per name: the first the source prints.
  const first = new Map(), spellings = {};
  for (const r of rows) {
    const k = slug(r.artist);
    if (!first.has(k)) first.set(k, r.artist);
    else if (first.get(k) !== r.artist) { spellings[r.artist] = first.get(k); r.artist = first.get(k); }
  }
  // Billings on a cancelled day are dropped; the rest renumbered over the
  // days that ran.
  for (const c of cancelled) {
    const i = run.indexOf(c.date) + 1;
    c.dropped = rows.filter(r => r.day === i).length;
  }
  rows = rows.filter(r => r.day === "" || !cancelled.some(c => c.date === run[r.day - 1]))
    .map(r => r.day === "" ? r : { ...r, day: kept.indexOf(run[r.day - 1]) + 1 });
  const emptyDays = ed.undated ? [] : run.filter(d => !kept.includes(d) && !cancelled.some(c => c.date === d));
  // One row per billing, day and stage, in source order.
  const seen = new Set();
  rows = rows.filter(r => { const k = `${r.day}|${r.stage}|${timed ? r.start + "|" : ""}${r.artist}`; return !seen.has(k) && seen.add(k); });
  // A stage that played only on a cancelled day is not part of the edition.
  stageOrder = stageOrder.filter(s => rows.some(r => r.stage === s));

  const ledger = { id, method: ed.method, format: meta.format, source, printed,
    datesFrom: { census: CENSUS, family: cen.family, year: ed.year, lifecycle: cen.lifecycle, dates: cen.dates, evidence: cen.evidence_url, published: cen.published },
    ...(meta.note && { note: meta.note }),
    ...(cancelled.length && { cancelledDays: cancelled }),
    ...(emptyDays.length && { emptyDays }),
    ...(Object.keys(spellings).length && { spellings }),
    ...(Object.keys(billingSpellings).length && { billingSpellings, billingSpellingsWhy: ed.billingSpellingsWhy }),
    ...(Object.keys(stageHosts).length && { stageHosts }),
    ...(Object.keys(stageSpellings).length && { stageSpellings }),
    ...(excluded.length && { excluded }),
    verified: { billings: new Set(rows.map(r => r.artist)).size, inSourceText: true, ...(timed && { sets: rows.length }) },
    stageOrder };
  return { ledger, rows };
}

// The expected-counts line of a schedule: stages kept, sets kept and printed
// rows dropped per day (editions.mjs drop rules), as build-editions keeps them.
export function scheduleCounts(rows, days) {
  const kept = rows.filter(r => !dropReason(r.artist, r.stage));
  return { stages: new Set(kept.map(r => r.stage)).size,
    setsPerDay: Array.from({ length: days }, (_, i) => kept.filter(r => r.day === i + 1).length),
    droppedPerDay: Array.from({ length: days }, (_, i) => rows.filter(r => r.day === i + 1 && dropReason(r.artist, r.stage)).length) };
}

function lockCounts(file, id, c, relock) {
  const line = ` ${JSON.stringify(id)}: { "stages": ${c.stages}, "setsPerDay": [${c.setsPerDay.join(", ")}], "droppedPerDay": [${c.droppedPerDay.join(", ")}] }`;
  const lines = readFileSync(file, "utf8").replace(/\n$/, "").split("\n");
  const at = lines.findIndex(l => l.startsWith(` ${JSON.stringify(id)}:`));
  // A locked line changes only on --relock, after the source was re-reviewed:
  // a re-fetched timetable that lost sets must fail here, not relock quietly.
  // A lineup's line ({artists, stages, appearancesPerDay, dropped}) is
  // replaced when the edition becomes a schedule; any other line is locked.
  let prior = null;
  try { prior = at >= 0 ? JSON.parse(`{${lines[at].trim().replace(/,$/, "")}}`)[id] : null; } catch {}
  const lineup = prior && JSON.stringify(Object.keys(prior).sort()) === JSON.stringify(["appearancesPerDay", "artists", "dropped", "stages"]);
  if (lineup) console.log(`${id}: lineup counts replaced by the schedule's`);
  if (at >= 0 && !lineup && lines[at].trim().replace(/,$/, "") !== line.trim() && !relock) throw new Error(`${id}: the counts differ from expected-counts.json (${lines[at].trim()} → ${line.trim()}); re-review the source, then rerun with --relock`);
  if (at >= 0) lines[at] = line + (lines[at].trimEnd().endsWith(",") ? "," : "");
  else {
    const close = lines.length - 1;
    if (lines[close] !== "}") throw new Error("expected-counts.json does not end with a closing brace");
    lines[close - 1] = lines[close - 1].replace(/,?$/, ",");
    lines.splice(close, 0, line);
  }
  const out = lines.join("\n") + "\n";
  JSON.parse(out);
  writeFileSync(file, out);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const id = process.argv[2];
  if (!id || id.startsWith("-")) { console.error("usage: extract-unofficial-lineup.mjs <edition-id> [--relock]"); process.exit(2); }
  const { ledger, rows } = extract(id);
  const H = p => join(ROOT, "data/historical", p);
  mkdirSync(H("sheets"), { recursive: true }); mkdirSync(H("ledger"), { recursive: true });
  if (EDITIONS[id].method === SCHEDULE_METHOD) {
    writeFileSync(H(`sheets/${id}.tsv`), ["day\tstage\tstart\tend\tartist\topenEnd", ...rows.map(r => `${r.day}\t${r.stage}\t${r.start}\t${r.end}\t${r.artist}\t${r.end ? "" : "1"}`)].join("\n") + "\n");
    const c = scheduleCounts(rows, EDITIONS[id].dates.length);
    lockCounts(H("expected-counts.json"), id, c, process.argv.includes("--relock"));
    writeFileSync(H(`ledger/${id}.json`), JSON.stringify(ledger, null, 2) + "\n");
    console.log(`${id}: ${ledger.verified.billings} acts, ${rows.length} sets, ${ledger.stageOrder.length} stages, from ${ledger.source.site} · sets/day ${c.setsPerDay.join(",")} · dropped/day ${c.droppedPerDay.join(",")}`);
  } else {
    writeFileSync(H(`sheets/${id}.lineup.tsv`), ["artist\tday\tstage", ...rows.map(r => `${r.artist}\t${r.day}\t${r.stage}`)].join("\n") + "\n");
    writeFileSync(H(`ledger/${id}.json`), JSON.stringify(ledger, null, 2) + "\n");
    console.log(`${id}: ${ledger.verified.billings} acts, ${rows.length} billings, ${ledger.stageOrder.length} stages, from ${ledger.source.site}`);
  }
}
