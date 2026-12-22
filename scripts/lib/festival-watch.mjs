// festival-watch.mjs — the pure half of scripts/festival-watch.mjs: read an
// official festival page into a small "signal", and compare two signals of the
// same page to say what the organizer just published.
//
// The signal is deliberately site-agnostic. Plursky's artist registry knows
// ~27,000 billed names, so a lineup page is "the known artists it prints": a
// festival's lineup page goes from a handful of known names (last year's
// leftovers, a headliner teaser) to dozens the hour the lineup drops, whatever
// the site's markup. Set times show up the same way, as a jump in printed
// clock times ("9:30 PM", "21:30") on a page that prints the lineup.
//
// Nothing here fetches or writes app data. The caller fetches (politely) and
// only reports; festival data still lands through import-set-times.mjs and a
// reviewed PR, so a bad read can never overwrite good data.

import { createHash } from "node:crypto";
import { decode, performers } from "../audit-lineup-drift.mjs";

// ---------- text ----------
// Visible text only: <script> payloads keep stale names, <style> holds noise.
export const visibleText = html => decode(String(html)
  .replace(/<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ")
  .replace(/<!--[\s\S]*?-->/g, " ")
  .replace(/<br\s*\/?>|<\/(p|div|li|h\d|span|a|td|tr|section|article)>/gi, "\n")
  .replace(/<[^>]+>/g, " "));

// "Chloé Caillet", "CHLOE CAILLET" and "chloe-caillet" all read "chloe caillet".
// A bare & or + joins words, so "Above & Beyond" reads "above beyond" on both
// sides; the comparison is word-for-word, never a substring.
export const normWords = s => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/[øØ]/g, "o").replace(/ß/g, "ss").replace(/\$/g, "s")
  .replace(/[^a-z0-9]+/g, " ").trim();

// Names that are also ordinary page words. A one-word name is only counted at
// 5+ letters and not in this list; the rest is handled by comparing a page
// with itself (a word that is always on the page is never news).
const PAGE_WORDS = new Set(("lineup line up tickets ticket camping faq info about news contact home menu " +
  "festival music friday saturday sunday thursday monday weekend weekends stage stages main sunset sunrise " +
  "after party afterparty official instagram youtube twitter tiktok facebook spotify apple shop store merch " +
  "travel hotel hotels package packages experience experiences vip general admission access privacy terms " +
  "policy cookies accept settings newsletter subscribe email partners sponsors careers press media volunteer " +
  "rules safety guide guides map maps location directions parking shuttle shuttles english espanol deutsch " +
  "francais nederlands portugues coming soon announced announcement tba more less show hide close open " +
  "watch listen live stream schedule timetable set times playlist app download store search back next " +
  "previous page legal imprint accessibility support help gallery photos videos video photo artists artist " +
  "lineups radio podcast tour world wide global united states america europe asia water food drink drinks " +
  "bar bars art arts love peace unity respect dance night day days dawn dusk heaven paradise wonderland " +
  "forest river beach desert city cities summer winter spring autumn fall").split(" "));

// The registry names, ready for word-for-word lookup.
export function buildNameIndex(registry) {
  const index = new Map();
  let longest = 1;
  for (const a of registry) {
    if (a.kind && !["performer", "project", "group"].includes(a.kind)) continue;
    for (const raw of [a.name, ...(a.aliases || [])]) {
      const n = normWords(raw);
      if (!n) continue;
      const words = n.split(" ");
      if (words.length === 1 && (n.length < 5 || PAGE_WORDS.has(n) || /^\d+$/.test(n))) continue;
      if (words.length > 1 && words.every(w => PAGE_WORDS.has(w) || w.length < 3)) continue;
      if (!index.has(n)) index.set(n, a.name);
      longest = Math.max(longest, words.length);
    }
  }
  index.longest = longest;
  return index;
}

// Every known name the text prints, by registry name, sorted.
export function knownHits(text, index) {
  const words = normWords(text).split(" ").filter(Boolean);
  const out = new Set(), max = Math.min(index.longest || 6, 6);
  for (let i = 0; i < words.length; i++) {
    let gram = "";
    for (let k = 0; k < max && i + k < words.length; k++) {
      gram = k ? gram + " " + words[i + k] : words[i];
      const hit = index.get(gram);
      if (hit) out.add(hit);
    }
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

// Printed clock times: "9:30 PM", "9:30pm", "21:30", "21h30". Years, scores and
// prices are not clock times (the minutes must be :00-:59 and the hour 0-23).
const CLOCK = /(?<![\d:.])(?:[01]?\d|2[0-3])(?::|h)[0-5]\d(?:\s?[ap]\.?m\.?)?(?![\d:])/gi;
export const clockTimes = text => (String(text).match(CLOCK) || []).map(t => t.toLowerCase().replace(/\s|\./g, ""));

export const yearCounts = (text, years) =>
  Object.fromEntries(years.map(y => [y, (String(text).match(new RegExp(`(?<!\\d)${y}(?!\\d)`, "g")) || []).length]));

// What one read of one page says. `unread` when the page printed nothing we can
// use: an error, or HTML whose lineup is drawn by JavaScript.
export function pageSignal(html, index, years) {
  const text = visibleText(html);
  const hits = knownHits(text, index);
  const times = clockTimes(text);
  const words = normWords(text).split(" ").filter(Boolean).length;
  return {
    hits, times: times.length,
    timesHash: times.length ? createHash("sha1").update(times.join(",")).digest("hex").slice(0, 12) : null,
    years: yearCounts(text, years),
    words,
    textHash: createHash("sha1").update(normWords(text)).digest("hex").slice(0, 12),
  };
}

// ---------- matching Plursky's own acts ----------
// An act counts as "on the page" if its billed name, or every performer in it
// ("A B2B B"), is among the page's known hits.
export function actsOnPage(acts, hits) {
  const have = new Set(hits.map(normWords));
  return acts.filter(a => have.has(normWords(a)) || performers(a).every(p => have.has(normWords(p))));
}
export function hitsNotInActs(hits, acts) {
  const mine = new Set();
  for (const a of acts) { mine.add(normWords(a)); for (const p of performers(a)) mine.add(normWords(p)); }
  return hits.filter(h => !mine.has(normWords(h)));
}

// A one-word registry name can also be an ordinary word on a page ("Ghost",
// "Future"), so a sample shown to a person leads with multi-word names.
const strongestFirst = names => [...names].sort((a, b) => (normWords(b).includes(" ") - normWords(a).includes(" ")) || a.localeCompare(b));

// ---------- what changed ----------
// Thresholds, named so the self-test and the docs quote the same numbers.
export const T = {
  announceMin: 12,   // known names a stub's page must newly print to count as a lineup
  addedMin: 3,       // new known names on a lineup Plursky already has
  timesOn: 20,       // printed clock times that mean a timetable is up
  timesOff: 10,      // ...when the previous read printed fewer than this
  prevOverlapMax: 0.5, // on first sight, share of hits that may match the previous edition's lineup
};

// The edition context the comparison needs:
//   { id, year, acts: [billings], timed, prevLineup: [names of the newest past edition] }
// prev/cur: pageSignal of the same URL (prev null on first sight).
// Returns events: { type, url, ...detail }. `firstSight` marks a state that was
// already on the page when the watch first looked (it is reported, not "new").
export function compareSignals(ed, url, prev, cur) {
  const ev = [];
  if (!cur) return ev;
  const firstSight = !prev;
  const prevHits = new Set(prev?.hits || []);
  const fresh = cur.hits.filter(h => !prevHits.has(h));
  const yearHere = (cur.years?.[ed.year] || 0) > 0;
  const otherYears = Object.entries(cur.years || {}).filter(([y, n]) => +y !== ed.year && n > (cur.years[ed.year] || 0)).map(([y]) => +y);

  // 1. A lineup for an edition Plursky has none for.
  if (!ed.acts.length) {
    const candidates = firstSight ? cur.hits : fresh;
    if (candidates.length >= T.announceMin) {
      const prevSet = new Set((ed.prevLineup || []).map(normWords));
      const overlap = prevSet.size ? cur.hits.filter(h => prevSet.has(normWords(h))).length / cur.hits.length : 0;
      // A page that changed since the last read is news unless it plainly
      // names another year or is nearly last edition's bill again; on first
      // sight there is no "before", so it must also not mostly be last year's.
      const lastYears = (!yearHere && otherYears.length > 0) || overlap > (firstSight ? T.prevOverlapMax : 0.8);
      ev.push({ type: lastYears ? "old-lineup-on-page" : "lineup-announced", url, firstSight,
        count: cur.hits.length, newNames: candidates.length, overlapWithLastEdition: +overlap.toFixed(2),
        yearMentions: cur.years?.[ed.year] || 0, otherYears, sample: strongestFirst(candidates).slice(0, 25) });
    }
  } else if (prev) {
    // 2. Names added to / dropped from a lineup Plursky already has.
    const added = hitsNotInActs(fresh, ed.acts);
    if (added.length >= T.addedMin) ev.push({ type: "lineup-added", url, names: added });
    const onBefore = actsOnPage(ed.acts, prev.hits), onNow = new Set(actsOnPage(ed.acts, cur.hits));
    const dropped = onBefore.filter(a => !onNow.has(a));
    // A page that lost most of its names broke or moved; that is not a lineup change.
    if (dropped.length && cur.hits.length >= prev.hits.length * 0.6) ev.push({ type: "lineup-dropped", url, names: dropped });
  }

  // 3. Set times: a timetable appearing, or one already imported changing.
  const timetable = cur.times >= T.timesOn && cur.hits.length >= 10;
  if (!ed.timed && timetable && (firstSight || (prev.times || 0) < T.timesOff) && (yearHere || !otherYears.length))
    ev.push({ type: "set-times-published", url, firstSight, times: cur.times, hits: cur.hits.length });
  if (ed.timed && prev && timetable && prev.times >= T.timesOn && prev.timesHash !== cur.timesHash)
    ev.push({ type: "set-times-changed", url, times: cur.times, before: prev.times });
  return ev;
}

// ---------- when to look ----------
// Hourly runs; each edition decides whether it is due, so the checks tighten
// around the windows organizers publish in and stay light otherwise.
//   no lineup yet, starts within 240 days   every 2 h   (announcement season)
//   lineup, no set times, starts within 30  every 1 h   (set times land 1-3 weeks out)
//   lineup, no set times, within 90          every 6 h
//   set times in, within 14 days or live     every 1 h   (late changes)
//   anything else                            every 12 h
export function cadenceHours(ed, nowMs) {
  const days = (ed.startMs - nowMs) / 864e5;
  if (!ed.acts.length) return days <= 240 ? 2 : 12;
  if (!ed.timed) return days <= 30 ? 1 : days <= 90 ? 6 : 12;
  return days <= 14 ? 1 : 12;
}
export const isDue = (ed, lastMs, nowMs) => !lastMs || nowMs - lastMs >= cadenceHours(ed, nowMs) * 36e5 - 5 * 6e4;
