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
import { decode, performers, members } from "../audit-lineup-drift.mjs";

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

// How a bill separates acts on one line, and what it prints beside a name.
const BETWEEN = /\s*[,;·•|/()[\]:]\s*|\s+[–—-]\s+|\s+(?:b2b|b3b|b4b|f2f|vs\.?|feat\.?|ft\.?|with|presents?:?|pres\.?|x|\+)\s+|&(?=\S)(?<=\S&)/i;
const BESIDE = /^(?:live|dj set|live set|dj|hybrid set|sunrise set|sunset set|official|[a-z]{2,3}|\d.*)$/i;

// The entries a line lists: "RPR SOUNDSYSTEM (RARESH, RHADOO)" is three,
// "SATORI (LIVE)" is one, a sentence is itself.
export function lineEntries(line) {
  const parts = String(line).split(BETWEEN).map(p => p.trim())
    .filter(p => normWords(p) && !BESIDE.test(p));
  return parts.map(p => normWords(p).replace(/ (?:live|dj set|live set)$/, ""));
}

// The page without the links of its own menus: the links inside <nav>, WordPress
// menu items, and any copy of one elsewhere (same words, same address), which is
// how a footer repeats the menu. Day Zero's menu links its Brazil edition,
// "Milagres", and an act has that name. Only the link goes, never the name: a
// Milagres on the bill of the same page is still read.
export function withoutMenuLinks(html) {
  const LINK = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  const key = (attrs, inner) => {
    const href = (/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs) || []).slice(1).find(Boolean);
    return href ? href.trim().replace(/\/$/, "") + " " + normWords(visibleText(inner)) : null;
  };
  const menu = new Set();
  const drop = part => part.replace(LINK, (_, attrs, inner) => { menu.add(key(attrs, inner)); return "\n"; });
  const rest = String(html).replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, drop)
    .replace(/<li\b[^>]*\bmenu-item\b[^>]*>\s*<a\b[^>]*>[\s\S]*?<\/a>/gi, drop);
  menu.delete(null);
  return rest.replace(LINK, (whole, attrs, inner) => menu.has(key(attrs, inner)) ? "\n" : whole);
}

// Every known name the text prints as an entry of its own, by registry name,
// sorted. A bill sets each act apart (its own element, or commas, slashes, B2B);
// a sentence that happens to contain a word some act is named after ("we are
// thrilled to share with you", "firelight, music, movement and connection")
// does not name that act, and "CHLOÉ CAILLET" is not Chlöe.
export function knownHits(text, index) {
  const out = new Set();
  // `{title}` is an unfilled template slot, not text.
  for (const line of String(text).replace(/\{[^{}\n]*\}/g, " ").split(/\n/)) {
    const whole = index.get(normWords(line).replace(/ (?:live|dj set|live set)$/, "")) || index.get(normWords(line));
    if (whole) { out.add(whole); continue; }
    const entries = lineEntries(line), hits = entries.map(e => index.get(e)).filter(Boolean);
    // In a list most entries are acts; in a sentence with commas one word is.
    if (hits.length && hits.length * 2 >= entries.length) for (const h of hits) out.add(h);
  }
  return [...out].sort((a, b) => a.localeCompare(b));
}

// Printed clock times: "9:30 PM", "9:30pm", "21:30", "21h30". Years, scores and
// prices are not clock times (the minutes must be :00-:59 and the hour 0-23).
const CLOCK = /(?<![\d:.])(?:[01]?\d|2[0-3])(?::|h)[0-5]\d(?:\s?[ap]\.?m\.?)?(?![\d:])/gi;
export const clockTimes = text => (String(text).match(CLOCK) || []).map(t => t.toLowerCase().replace(/\s|\./g, ""));

export const yearCounts = (text, years) =>
  Object.fromEntries(years.map(y => [y, (String(text).match(new RegExp(`(?<!\\d)${y}(?!\\d)`, "g")) || []).length]));

// Which edition a page is about, from its own words. Found on the real sites
// (2026-12-22): lasvegas.edc.com/lineup/ is titled "2026 Lineup – EDC Las
// Vegas 2027" over "2027 LINEUP COMING SOON!" and last year's bill; Sueños says
// "Stay tuned for the Year 6 lineup" over past lineups; Ultra's says "Ultra
// Miami 2027 Lineup". Footers ("© 2026") and ticket blurbs make a bare year
// count useless, so only the title, headings and set-time epochs are read.
const HEADS = /<(title|h1|h2|h3)\b[^>]*>([\s\S]*?)<\/\1>/gi;
const SOON = /(lineup|line up|artists|set times|timetable)\W{0,3}(coming soon|to be announced|announced soon|tba)|(coming soon|stay tuned)\W(for\W)?(the\W)?(\w+\W){0,3}(lineup|line up|artists|set times|timetable)/i;
export function pageHeads(html) {
  return [...String(html).matchAll(HEADS)].map(m => normWords(visibleText(m[2]))).filter(Boolean).slice(0, 40);
}
export function editionVerdict(ed, sig) {
  if (sig.soon) return "other";
  // Insomniac set-times pages without epochs print the active day instead
  // ("Friday, May 15"); a template title still says "Set Times – EDC Las Vegas
  // 2027" over last May's times (found 2026-12-22, Wasteland and Lost In Dreams too).
  if (sig.activeDay && ed.dayUtcMs?.length) {
    const norm = x => normWords(x).replace(/\b0(\d)\b/, "$1");
    const want = ed.dayUtcMs.map(t => norm(new Date(t).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" })));
    const got = norm(sig.activeDay);
    if (want.some(w => got.includes(w))) return "this";
    if (/(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/.test(got)) return "other";
  }
  if (sig.epochDays?.length && ed.dayUtcMs?.length) {
    const lo = Math.min(...ed.dayUtcMs) - 864e5, hi = Math.max(...ed.dayUtcMs) + 2 * 864e5;
    const inside = sig.epochDays.filter(d => { const t = Date.parse(d + "T12:00:00Z"); return t >= lo && t < hi; }).length;
    if (inside === sig.epochDays.length) return "this";
    if (!inside) return "other";
  }
  const PAIR = /(?:(\d{4}) (?:lineup|line up|set times|timetable|artists))|(?:(?:lineup|line up|set times|timetable) (\d{4}))/g;
  const paired = (sig.heads || []).flatMap(h => [...h.matchAll(PAIR)].map(m => +(m[1] || m[2])));
  if (paired.some(y => y !== ed.year)) return "other";
  if (paired.includes(ed.year)) return "this";
  // A bare year in the <title> is often the site's template ("Set Times – EDC
  // Las Vegas 2027" over last May's times), so bare years count from h1-h3 only.
  const headYears = (sig.heads || []).filter(h => h !== sig.title).flatMap(h => (h.match(/\b(19|20)\d{2}\b/g) || []).map(Number));
  if (headYears.includes(ed.year) && !headYears.some(y => y !== ed.year && y > ed.year - 3)) return "this";
  if (headYears.length && !headYears.includes(ed.year)) return "other";
  // ...but a title that names only another year still says which edition it is.
  const titleYears = (String(sig.title || "").match(/\b(19|20)\d{2}\b/g) || []).map(Number);
  if (titleYears.length && !titleYears.includes(ed.year)) return "other";
  return "unknown";
}

// Goes up when the reading rules change: a saved read made by other rules is not
// a "before" to compare with (names would look added or dropped that never moved).
export const READER = 2;

// What one read of one page says.
export function pageSignal(html, index, years) {
  const text = visibleText(html);
  const hits = knownHits(visibleText(withoutMenuLinks(html)), index);
  const times = clockTimes(text);
  const words = normWords(text).split(" ").filter(Boolean).length;
  // Insomniac pages print the wall clock as a UTC epoch: its UTC date is the show date.
  const epochDays = [...new Set([...String(html).matchAll(/data-timestamp-start="(\d+)"/g)]
    .map(m => new Date(+m[1] * 1000).toISOString().slice(0, 10)))].sort().slice(0, 12);
  return {
    reader: READER, hits, times: times.length,
    timesHash: times.length ? createHash("sha1").update(times.join(",")).digest("hex").slice(0, 12) : null,
    years: yearCounts(text, years),
    title: normWords(visibleText((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "")) || null,
    heads: pageHeads(html), soon: SOON.test(normWords(text)), epochDays,
    activeDay: (decode((/button-blocks--active"[^>]*>([^<]+)</.exec(html) || /href="[^"]*set-times\/day-1\/?"[^>]*>([^<]+)</.exec(html) || [])[1] || "").trim()) || null,
    words,
    textHash: createHash("sha1").update(normWords(text)).digest("hex").slice(0, 12),
  };
}

// ---------- matching Plursky's own acts ----------
// An act counts as "on the page" if its billed name, or every performer in it
// ("A B2B B", "A + B"), is among the page's known hits.
export function actsOnPage(acts, hits) {
  const have = new Set(hits.map(normWords));
  const all = names => names.every(p => have.has(normWords(p)));
  return acts.filter(a => have.has(normWords(a)) || all(performers(a)) || (members(a).length > 1 && all(members(a))));
}
export function hitsNotInActs(hits, acts) {
  const mine = new Set();
  for (const a of acts) for (const p of [a, ...performers(a), ...members(a)]) mine.add(normWords(p));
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

  // 1. A lineup for an edition Plursky has none for.
  const verdict = editionVerdict(ed, cur);
  if (!ed.acts.length) {
    // A page that turned from last year's to this year's counts in full, even
    // where the two bills share names.
    const turned = prev && verdict === "this" && editionVerdict(ed, prev) === "other";
    const candidates = firstSight || turned ? cur.hits : fresh;
    if (candidates.length >= T.announceMin) {
      const prevSet = new Set((ed.prevLineup || []).map(normWords));
      const overlap = prevSet.size ? cur.hits.filter(h => prevSet.has(normWords(h))).length / cur.hits.length : 0;
      // The page's own title and headings decide when they name an edition.
      // Otherwise a page that changed since the last read is news, unless it
      // is nearly last edition's bill again; on first sight there is no
      // "before", so it must also not mostly be last year's.
      const lastYears = verdict === "other" || (verdict === "unknown" && overlap > (firstSight ? T.prevOverlapMax : 0.8));
      ev.push({ type: lastYears ? "old-lineup-on-page" : "lineup-announced", url, firstSight, edition: verdict,
        count: cur.hits.length, newNames: candidates.length, overlapWithLastEdition: +overlap.toFixed(2),
        heading: (cur.heads || [])[0] || null, sample: strongestFirst(candidates).slice(0, 25) });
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
  // Insomniac sites replace last edition's timetable in place, so a changed
  // timetable that was not already this edition's counts as newly published.
  const replaced = prev && prev.times >= T.timesOn && prev.timesHash !== cur.timesHash && editionVerdict(ed, prev) !== "this";
  if (!ed.timed && timetable && (firstSight || (prev.times || 0) < T.timesOff || replaced) && verdict !== "other")
    ev.push({ type: "set-times-published", url, firstSight, edition: verdict, times: cur.times, hits: cur.hits.length });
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
