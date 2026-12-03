// live-dataset.mjs — a 2026 edition read from the app's own finished 2026
// dataset (data/festivals/<id>.js or data.jsx, through scripts/lib/load-
// registry.mjs), not from an archived page. Once a 2026 festival is over, its
// live lineup and set times are the library's best record of it: they were
// read off the festival's schedule while it was current, each dataset names
// its own sources in its SOURCE comments, and the app showed exactly these
// rows. This module turns one dataset into the rows of a library edition;
// extract-live-dataset.mjs writes them as a sheet and ledger, and the verify
// gate (scripts/test-historical-editions.mjs) re-derives every such edition
// from the live dataset and fails on any difference.
//
// Nothing here changes the live data: it is read, never written.
//
// The rules, each the app's own:
//   - days: the registry's dayDates, one edition day per dated day. A
//     festival held over two weekends (config.weekendStartMs) repeats its
//     days for each later weekend, shifted by festivalWeekendShifts(); an
//     act plays a weekend when actPlaysWeekend() says so. Day N of weekend W
//     is edition day (W-1)·days + N. When the days fall in more than one run
//     of consecutive dates, each is labelled "Weekend N · <weekday>", as the
//     census labels a multi-weekend year.
//   - stages: the stage's name as the app prints it (the dataset's stages[]).
//   - times: start and end exactly as the dataset holds them, festival-local
//     "HH:MM"; an hour before 08:00 belongs to the night before (the app's
//     _hhmmNightMin), so every edition's rolloverHour is 8.
//   - a set the app does not show a time for (setTimeStatus is not
//     "confirmed": no start, or a time the dataset marks unresolved) is not a
//     set here: the edition lists it under provenance.unconfirmed, with the
//     dataset's reason, instead of inventing a time.

import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "../lib/load-registry.mjs";

export const METHOD = "live_dataset";
export const ROLLOVER_HOUR = 8;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

let cached = null;
export const registry = () => cached || (cached = loadRegistry(ROOT));

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const addDays = (date, n) => new Date(Date.parse(date + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const weekday = date => WEEKDAYS[new Date(date + "T12:00:00Z").getUTCDay()];
// The app's night minutes (data.jsx _hhmmNightMin).
export const nightMin = t => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(typeof t === "string" ? t : "");
  return m ? ((+m[1] < ROLLOVER_HOUR ? +m[1] + 24 : +m[1]) * 60 + +m[2]) : null;
};
// The app's own test for a time it shows (data.jsx setTimeStatus).
const confirmed = a => !(a.timeEvidence && a.timeEvidence.status === "unresolved") && nightMin(a.start) != null;
export const sha256 = s => createHash("sha256").update(s).digest("hex");

// The file in this repository that holds a dataset: its own festival module,
// or data.jsx for the festivals still defined there.
export function datasetFile(registryId) {
  const own = `data/festivals/${registryId}.js`;
  return existsSync(join(ROOT, own)) ? own : "data.jsx";
}

// The dataset's own source notes, verbatim. A festival module's are its
// "// SOURCE …" comment blocks (each with the indented lines that continue
// it). A data.jsx dataset's are the comment block directly above its artists
// list and the "// source:" lines of its SCHEDULE block.
export function sourceComments(registryId, text = null) {
  const file = datasetFile(registryId);
  const lines = (text ?? readFileSync(join(ROOT, file), "utf8")).split("\n");
  const out = [];
  if (file !== "data.jsx") {
    let on = false;
    for (const l of lines) {
      if (/^\/\/\s*(──\s*)?SOURCES?\b/.test(l)) { on = true; out.push(l); }
      else if (on && /^\/\/( {2,}|\t)\S/.test(l)) out.push(l);
      else on = false;
    }
    return out;
  }
  const esc = registryId.replace(/[-]/g, "\\-");
  const ds = new RegExp(`^\\s*"${esc}":\\s*\\{[^\\n]*\\bartists:\\s*(\\w+)`, "m").exec(lines.join("\n"));
  if (ds) {
    const at = lines.findIndex(l => new RegExp(`^const ${ds[1]}\\s*=\\s*\\[`).test(l));
    const block = [];
    for (let i = at - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--) block.unshift(lines[i]);
    out.push(...block);
  }
  const begin = lines.findIndex(l => l.trim() === `// SCHEDULE:BEGIN ${registryId}`);
  if (begin >= 0) for (let i = begin + 1; i < lines.length && lines[i].trim() !== "// SCHEDULE:END"; i++)
    if (/^\s*\/\/\s*source:/.test(lines[i])) out.push(lines[i]);
  return out;
}

// One live dataset → everything an edition is built from. `R` (a loaded
// registry) and `text` (the dataset file's text) default to the repository's;
// the verify gate passes altered copies to prove a drift is caught.
export function derive(registryId, { R = registry(), text = null } = {}) {
  const reg = R.REG.find(f => f.config?.id === registryId), ds = R.DS[registryId];
  if (!reg || !ds) throw new Error(`${registryId}: not a live dataset in FESTIVALS_REGISTRY/_DATA_SETS`);
  const cfg = reg.config;
  if (reg.scheduleTBA || cfg.setTimesProvisional) throw new Error(`${registryId}: the live schedule is not final (scheduleTBA/setTimesProvisional)`);
  const base = Object.entries(cfg.dayDates || {}).map(([n, d]) => ({ n: +n, date: iso(d.y, d.m, d.d), name: d.name })).sort((a, b) => a.n - b.n);
  if (!base.length || base.some((d, i) => d.n !== i + 1)) throw new Error(`${registryId}: dayDates are not days 1..n`);
  for (const d of base) if (weekday(d.date) !== d.name) throw new Error(`${registryId}: day ${d.n} ${d.date} is not a ${d.name}`);
  const shifts = R.weekendShifts(cfg);
  const days = shifts.flatMap(({ shift }, wi) => base.map(d => {
    if (shift % 864e5) throw new Error(`${registryId}: weekend shift ${shift} is not whole days`);
    const date = addDays(d.date, shift / 864e5);
    return { day: wi * base.length + d.n, date, weekday: weekday(date) };
  }));
  for (let i = 1; i < days.length; i++) if (days[i].date <= days[i - 1].date) throw new Error(`${registryId}: days are not in date order`);
  // Runs of consecutive dates: more than one is a festival held over weekends.
  const run = days.map(() => 1);
  for (let i = 1; i < days.length; i++) run[i] = addDays(days[i - 1].date, 1) === days[i].date ? run[i - 1] : run[i - 1] + 1;
  const runs = run[run.length - 1];
  const dates = days.map(d => [d.date, d.weekday]);
  const dayLabels = runs > 1 ? days.map((d, i) => `Weekend ${run[i]} · ${d.weekday}`) : null;

  const stageName = new Map((ds.stages || []).map(s => [s.id, s.name]));
  const stageOrder = (ds.stages || []).map(s => s.id);
  const rows = [], unconfirmed = [];
  (ds.artists || []).forEach((a, order) => {
    if (!Number.isInteger(a.day) || a.day < 1 || a.day > base.length) throw new Error(`${registryId}: ${a.name} is on day ${a.day}, not a dated day`);
    if (!stageName.has(a.stage)) throw new Error(`${registryId}: ${a.name} is on stage ${a.stage}, which the dataset does not define`);
    shifts.forEach(({ weekend }, wi) => {
      if (!R.actPlaysWeekend(a, weekend)) return;
      const day = wi * base.length + a.day, stage = stageName.get(a.stage);
      if (!confirmed(a)) {
        unconfirmed.push({ day, stage, artist: a.name, liveId: a.id,
          why: a.timeEvidence?.status === "unresolved" ? "the dataset marks this set's time unresolved" : "the dataset carries no start time" });
        return;
      }
      if (a.end != null && a.end !== "" && nightMin(a.end) == null) throw new Error(`${registryId}: ${a.name} ends "${a.end}"`);
      rows.push({ day, stage, start: a.start, end: a.end || "", artist: a.name, liveId: a.id, _o: order, _s: stageOrder.indexOf(a.stage) });
    });
  });
  // Stage order is the dataset's; within a stage, day then start.
  rows.sort((x, y) => x._s - y._s || x.day - y.day || nightMin(x.start) - nightMin(y.start) || x._o - y._o);
  const clean = rows.map(({ _o, _s, ...r }) => r);
  // Where the dataset says its rows came from, as data: the registry's
  // scheduleSource/lineupSource, and each act's own scheduleSources.
  const sources = {};
  if (cfg.scheduleSource) sources.scheduleSource = cfg.scheduleSource;
  if (cfg.lineupSource) sources.lineupSource = cfg.lineupSource;
  const actSources = [...new Map((ds.artists || []).flatMap(a => a.scheduleSources || []).map(s => [JSON.stringify(s), s])).values()];
  if (actSources.length) sources.actSources = actSources;
  const file = datasetFile(registryId);
  const rowsSha256 = sha256(JSON.stringify({ dates, dayLabels, rows: clean, unconfirmed }));
  return { registryId, file, timezone: cfg.tz, name: cfg.name, dates, dayLabels, rows: clean, unconfirmed,
    stageOrder: stageOrder.map(id => stageName.get(id)), sources, sourceComments: sourceComments(registryId, text), rowsSha256 };
}

// The sheet and ledger an edition is built from (extract-live-dataset.mjs
// writes them; the verify gate compares them with what it re-derives).
export const SHEET_COLUMNS = ["day", "stage", "start", "end", "artist", "liveId"];
export const sheetText = d => [SHEET_COLUMNS.join("\t"), ...d.rows.map(r => SHEET_COLUMNS.map(c => String(r[c])).join("\t"))].join("\n") + "\n";
export const ledgerOf = d => ({
  method: METHOD, registryId: d.registryId, file: d.file, rowsSha256: d.rowsSha256,
  sources: d.sources, sourceComments: d.sourceComments, stageOrder: d.stageOrder,
  ...(d.unconfirmed.length && { unconfirmed: d.unconfirmed }),
});
