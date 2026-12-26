#!/usr/bin/env node
// Schema and sanity checks over every festival in data.jsx and data/festivals/.
//
//   node scripts/check-festival-data.mjs
//
// These are facts that hold for any festival, so a new one is covered the day it
// is added and nobody writes a test for it. Each rule comes from data that
// shipped wrong: sets that ended before they started, two acts sharing an id,
// acts on a stage that did not exist, two stages on one spot, a day labelled
// "Dec, Dec 18", dates the app could not read (ops/regressions.json).
//
// checkFestival() is exported so scripts/test-guardrails.mjs can prove each rule
// still fires on the original mistake.
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadRegistry } from "./lib/load-registry.mjs";

const HHMM = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// Every screen that opens a festival reads these without a fallback; map.jsx
// reads gps while the script loads, so one missing gps is a blank app.
const NEEDED_WHEN_OPEN = ["dayDates", "startMs", "endMs", "tz", "utcOffsetHours", "gps", "locationShort"];
const NEEDED = ["id", "name", "shortName", "brand", "location", "dates", "year"];
// Festival nights run past midnight: 08:00 is where one night ends (toNightMin).
const nightMin = hm => { const [h, m] = hm.split(":").map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };

// dayDates months count from 0, like Date; the months here count from 1.
function midnightIn(tz, y, m, d) {
  // The UTC instant that reads y-m-d 00:00 on a clock in tz.
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" });
  let t = Date.UTC(y, m - 1, d);
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(fmt.formatToParts(t).map(x => [x.type, Number(x.value)]));
    t -= Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Date.UTC(y, m - 1, d);
  }
  return t;
}
const dup = list => [...new Set(list.filter((x, i) => list.indexOf(x) !== i))];

/** @returns {string[]} what is wrong, empty when nothing is */
export function checkFestival({ entry, data, eventDates }) {
  const c = entry.config, bad = [];
  const acts = data?.artists || [], stages = data?.stages || [];

  for (const k of NEEDED) if (c[k] == null || c[k] === "") bad.push(`config.${k} is missing`);
  if (entry.available) for (const k of NEEDED_WHEN_OPEN) if (c[k] == null) bad.push(`config.${k} is missing, and an open festival needs it`);
  if (entry.available && !data) bad.push("is open in the app with no data set");

  if (c.startMs != null && !(c.startMs < c.endMs)) bad.push("endMs is not after startMs");
  if (c.dates && !/tba|tbd|announced/i.test(c.dates) && eventDates && !eventDates(c)) bad.push(`the app cannot read the dates "${c.dates}", so it shows as TBA`);

  const days = Object.entries(c.dayDates || {});
  for (const [n, d] of days) {
    if (!d) { bad.push(`dayDates[${n}] is empty`); continue; }
    const weekday = WEEKDAY[new Date(Date.UTC(d.y, d.m, d.d)).getUTCDay()];
    // Before a festival gives a day split, one entry stands for all of it and is
    // named by its dates ("Dec 11–13", "Jul 30 – Aug 1"). A real day always has a weekday.
    const whole = days.length === 1 && /^[A-Z][a-z]{2} \d+ ?–/.test(d.name || "");
    if (!whole && !String(d.name).startsWith(weekday)) bad.push(`dayDates[${n}].name is "${d.name}", but ${d.y}-${d.m + 1}-${d.d} is a ${weekday}`);
    if (c.tz && d.midnightUtc !== midnightIn(c.tz, d.y, d.m + 1, d.d)) bad.push(`dayDates[${n}].midnightUtc is not midnight on ${d.y}-${d.m + 1}-${d.d} in ${c.tz}`);
    if (c.startMs != null && (d.midnightUtc + 32 * 3600e3 < c.startMs || d.midnightUtc > c.endMs)) bad.push(`dayDates[${n}] is outside startMs–endMs`);
  }
  if (c.tz && c.utcOffsetHours != null && days[0]?.[1]) {
    const d = days[0][1], off = (Date.UTC(d.y, d.m, d.d) - midnightIn(c.tz, d.y, d.m + 1, d.d)) / 3600e3;
    if (off !== c.utcOffsetHours) bad.push(`utcOffsetHours is ${c.utcOffsetHours}, but ${c.tz} is ${off} that day`);
  }

  for (const id of dup(acts.map(a => a.id))) bad.push(`two acts share the id "${id}" (${acts.filter(a => a.id === id).map(a => a.name).join(", ")})`);
  for (const id of dup(stages.map(s => s.id))) bad.push(`two stages share the id "${id}"`);
  for (const at of dup(stages.filter(s => s.x != null).map(s => `${s.x},${s.y}`))) bad.push(`two stages sit on the same spot (${at}): ${stages.filter(s => `${s.x},${s.y}` === at).map(s => s.id).join(", ")}`);
  for (const s of stages) if (s.x != null && !(s.x >= 0 && s.x <= 100 && s.y >= 0 && s.y <= 100)) bad.push(`stage "${s.id}" is off the map (${s.x}, ${s.y})`);

  const stageIds = new Set(stages.map(s => s.id)), dayIds = new Set(days.map(([n]) => Number(n)));
  if (c.mainStageId && stages.length && !stageIds.has(c.mainStageId)) bad.push(`mainStageId "${c.mainStageId}" is not one of its stages`);
  for (const g of c.gpsAnchors || []) if (!stageIds.has(g.stageId)) bad.push(`gpsAnchors names a stage that does not exist: "${g.stageId}"`);
  for (const at of dup((c.gpsAnchors || []).map(g => `${g.lat},${g.lng}`))) bad.push(`two gpsAnchors share one position (${at})`);

  for (const a of acts) {
    const who = `${a.name} (${a.id})`;
    if (a.stage != null && a.stage !== "tba" && !stageIds.has(a.stage)) bad.push(`${who} plays on "${a.stage}", which is not one of its stages`);
    if (a.day != null && !dayIds.has(a.day)) bad.push(`${who} plays on day ${a.day}, which is not in dayDates`);
    for (const k of ["start", "end"]) if (a[k] && !HHMM.test(a[k])) bad.push(`${who} ${k} "${a[k]}" is not HH:MM`);
    if (HHMM.test(a.start) && HHMM.test(a.end)) {
      const len = nightMin(a.end) - nightMin(a.start);
      if (len <= 0) bad.push(`${who} ends at ${a.end}, before it starts at ${a.start}`);
    }
  }
  const slot = a => [a.name, a.day, a.stage, a.start, a.weekend || ""].join("|");
  for (const s of dup(acts.filter(a => a.start).map(slot))) bad.push(`the same set is listed twice: ${s}`);
  return bad;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), ".."));
  const { REG, DS, eventDates } = loadRegistry(root);
  let n = 0;
  const ids = REG.map(e => e.config.id);
  for (const id of dup(ids)) { n++; console.log(`✗ ${id}: registered twice`); }
  for (const entry of REG) for (const why of checkFestival({ entry, data: DS[entry.config.id], eventDates })) { n++; console.log(`✗ ${entry.config.id}: ${why}`); }
  if (REG.length < 40) { n++; console.log(`✗ only ${REG.length} festivals were read, so the check is broken`); }
  if (n) { console.error(`\n✗ festival data: ${n} problem(s)`); process.exit(1); }
  console.log(`✓ festival data: ${REG.length} festivals, ${Object.values(DS).reduce((t, d) => t + (d.artists || []).length, 0)} acts`);
}
