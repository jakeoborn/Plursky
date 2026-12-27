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
// Comments go in the same pass, whichever opens first: a script may hold "<!--"
// and a comment may mention "<script>".
const markupOnly = html => String(html)
  .replace(/<!--[\s\S]*?-->|<(script|style|noscript|template|svg)\b[\s\S]*?<\/\1>/gi, " ");
export const visibleText = html => decode(markupOnly(html)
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

// Labels a page prints that are also acts (HEALTH, Wednesday, April): counted only
// where the page bills them, among other acts or linked to an artist page.
const CALENDAR = /^(?:(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|may|june|july|august|september|october|november|december)$/;
// The first word of a day's or a month's header, short or in full: "Thu", "Tuesday Pre-Party", "May 2027".
const DAYISH = /^(?:mon|tues?|wed|thu(?:rs?)?|fri|sat|sun|jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec|(?:mon|tues|wednes|thurs|fri|satur|sun)day|january|february|march|april|june|july|august|september|october|november|december)$/;
const BUTTONS = new Set(["share", "application", "cancel", "copyright"]);
const LABEL_ACTS = new Set("tuesday wednesday january february march april june july august september october november december share health copyright merchandise application cancel".split(" "));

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
  index.labels = new Set([...index.keys()].filter(n => LABEL_ACTS.has(n)));
  return index;
}

// ---------- names ----------
// A full name ("Chris Lake") is an act wherever the page prints it, whatever
// separates it from the next. Two exceptions: a biography or a news item names
// acts that are not on the bill, so prose names nobody; and one word can also be
// an ordinary word ("Yoga, Movement"), so a one-word name counts only as an entry
// of its own, in a block that is mostly names.
const INLINE = /^(?:span|a|b|strong|em|i|small|sup|sub|time|mark|u|s|br|wbr|font|label|abbr|cite|data|img)$/i;
// "\n" where a new block starts, "\v" at any other tag or a line break in the source.
// Each block keeps the tag it follows, and the list whose item it is in, however deep.
const taggedBlocks = html => {
  const at = [{ tag: "", list: 0 }], open = []; let lists = 0;
  const text = decode(markupOnly(html).replace(/\s*\n\s*/g, "\v")
    .replace(/<(\/?)([a-z][a-z0-9-]*)\b[^>]*>/gi, (_, end, tag) => {
      if (INLINE.test(tag)) return /^br$/i.test(tag) ? "\f" : "\v";
      const name = end + tag.toLowerCase();
      if (/^[uo]l$/.test(name)) open.push({ id: ++lists, item: false });
      else if (/^\/[uo]l$/.test(name)) open.pop();
      else if (/^\/?li$/.test(name)) { if (!open.length) open.push({ id: ++lists }); open.at(-1).item = !end; }
      at.push({ tag: name, list: open.at(-1)?.item ? open.at(-1).id : 0 });
      return "\n";
    }).replace(/<[^>]+>/g, " ").replace(/\n/g, "\u0001"))
    .replace(/[\r\n]+/g, "\v")               // a line break written as an entity
    .replace(/&[a-z]+\d*;/gi, " · ")        // an entity decode does not know is a mark
    .replace(/\{[^{}\u0001]*\}/g, " ");    // {title} is an unfilled template slot
  return text.split("\u0001").map((text, i) => ({ text, ...at[i] }));
};
export const blocksOf = html => taggedBlocks(html).map(b => b.text);
// What stands between two entries of a block: a tag, a mark, or a word a bill uses there.
const EDGE = /[\v\f,;:|/()[\]]|(?<=[\s\v]|^)[^\p{L}\p{N}\s$]+|[^\p{L}\p{N}\s$.!?'’"”]+(?=\s|$)|(?<=\s|^)(?:b2b|b3b|b4b|f2f|w|vs|feat|ft|with|presents?|pres|aka|x|and)(?=[\s.:/]|$)/iu;
const BILLED = /(?<=[\s\v]|^)(?:b2b|b3b|b4b|f2f|w\/|feat|ft|presents)(?=[\s.:]|$)/i; // only a bill prints these
// Beside a name, never an entry itself: a day, stage word, set label, hour, number or country.
const LABEL = /^(?:\d+(?:am|pm|st|nd|rd|th|h\d*)?|am|pm|us|usa|uk|nl|be|de|fr|it|es|ca|au|br|mx|(?:mon|tues|wednes|thurs|fri|satur|sun)day|stages?|main|live|official)$/;
const SET = /(?:^| )(?:(?:dj|live|hybrid|sunrise|sunset|extended|closing|opening) )?set$/;
// Words a sentence is built from and a bill is not.
const SENTENCE = new Set(("is are was were be been has have had his her their its our your you we they to of by for from that which who this these as at on in into it he she not will can " +
  "para los las que del con por una como und der die das mit pour les des dans avec").split(" "));

// "Overmono (Live)" is one word and a set label.
const severalWords = n => n.replace(/ (?:live|set|(?:dj|live|hybrid) set)$/, "").includes(" ");
const NO_PAGE = { linked: new Set(), unclear: new Set(), full: new Set() };

// From the phrase to the end of its sentence, or to a colon that comes later.
const TASTE = new RegExp("((?:\\b(?:he|she|they|who|has|have|had|also|recently|previously)\\s+){0,4}\\b(?:(?:for\\s+)?(?:fans|lovers)\\s+of|if\\s+you\\s+(?:like|love)|sounds\\s+like|similar\\s+to|" +
  "(?:influenced|inspired)\\s+by|influences(?:\\s+(?:are|include|from))?|(?:played|toured|worked|collaborated|performed)\\s+(?:with|alongside)|collaborat(?:ions?|ing|es)\\s+with|" +
  "shared\\s+(?:the\\s+)?(?:stages?|decks|bills?)\\s+with|(?:has|have|he|she|they)\\s+remixed|remix(?:es|ed)?\\s+(?:for|of|by))\\b[\\s:]*" +
  // "...artists like:", "...house acts such as", "...the likes of"; not "...techno will love acts like"
  "(?:(?:(?!(?:will|can|should|love|with)\\b)[\\p{L}\\p{N}&'’-]+\\s+){0,4}(?:likes\\s+of|like|such\\s+as|including)\\b[\\s:]*)?)((?:[^:.!?]|[:.!?](?=\\S))*)", "giu");
const THEME = /\bwith\b|^\s*(?:techno|house|trance|bass|dubstep|disco|drum|edm|electronic|dance|hip|music|raving)\b/i;
// "Join us February 20-21 for a waterfront experience featuring Alesso, Disco Lines, ACRAZE" bills them; news of an album or a series does not.
const BILLS = /\b(?:featuring|joined\s+by|with)\s+/gi;
const INVITE = /\bjoin\s+us\b|\bline-?up\b|\b(?:jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?\s+\d/i;
const RECORD = /\b(?:albums?|compilations?|eps?|singles?|tracks?|songs?|remix\w*|releases?d?|records?|out now|episodes?|series|films?|documentary|interviews?|podcasts?|mix(?:es|tape)?|collaborat\w+|toured|played|worked|studio|nominees?|tagged)\b/i;
// Many short entries set apart by one mark are a bill, whatever its acts are called ("Hijos de la Luna, Banda del Sol"),
// unless they are tracks: "1. Chris Lake – Turn Off the Lights", "The new album, Chris Lake". An act may be named Lemurian Folk Songs.
const isList = block => [/\f/, /,/, /[•·|]/, /\s\/\s/].some(mark => {
  const entries = block.split(mark).filter(e => normWords(e)), sizes = entries.map(e => normWords(e).split(" ").length);
  return entries.length >= 8 && !RECORD.test(entries[0]) && Math.max(...sizes) <= 8 && sizes.filter(n => n <= 5).length >= sizes.length * 0.9 &&
    entries.filter(e => /^\s*\d+[.)]\s|\s[–—-]\s+["“]?\p{L}/u.test(e)).length <= entries.length / 2;
});
// `page.linked`: the names the page links to their own pages. `page.full` collects the names
// printed in more than one word, whatever the registry calls them ("BJARKI" is "Bjarki - Live"). `page.unclear` collects
// the one-word names this block prints without clearly billing them.
function blockHits(block, index, page = NO_PAGE) {
  // Acts named for an act's taste or past are not billed: "For fans of: Kaskade", "He has remixed Cassius".
  // Only names straight after the phrase: "Fans of techno can look forward to Chris Lake" bills him.
  const starts = item => { const w = normWords(item).split(" "); return [1, 2, 3, 4, 5].some(n => n <= w.length && index.has(w.slice(0, n).join(" ")) && !index.labels?.has(w.slice(0, n).join(" "))); };
  // The first name may be one the registry lacks; a theme is none: "inspired by nature with Chris Lake", "fans of techno, Chris Lake".
  const tastes = ([first, second = ""]) => starts(first) || (/^\s*[\p{Lu}\d]/u.test(first) && !THEME.test(first) && starts(second));
  block = block.replace(TASTE, (whole, phrase, named) => {
    // Past work never bills, whoever is named first: "Collaborations with Rihanna, Drake and Chris Lake".
    if (!/play|tour|work|collaborated|collaborations|perform|shared|remix|influences/i.test(phrase) && !tastes(named.split(","))) return whole;
    const bill = named.search(/\b(?:(?:will|you'?ll|you’ll|are\s+going\s+to)\s+love|(?:can|should)\s+look|look\s+out|(?:don'?t|don’t)\s+miss|check\s+out|catch|featuring|joined\s+by|(?:we|proudly)\s+(?:present|bring|welcome)|presents|brings|welcomes)\b/i);
    return " \v " + (bill < 0 ? "" : named.slice(bill));
  });
  // "The first DJs to join us are: Kaskade, Subtronics": the list is judged apart from its introduction,
  // which is one short sentence; a biography with a colon in it is longer.
  const intro = /^([^:•|]+)(?::\s+|[•|]\s*)(?=\S)/.exec(block);
  if (intro && !/[.!?]\s/.test(intro[1]) && normWords(intro[1]).split(" ").length <= 15 && normWords(intro[1]).split(" ").some(w => SENTENCE.has(w)))
    return new Set([...blockHits(intro[1], index, page), ...blockHits(block.slice(intro[0].length), index, page)]);
  const words = [];
  // What a bill prints beside a name is not an entry: "(K-Pop Set)", "(IE)", "21:00 - 22:00".
  block = block.replace(/\(\s*(?:[^()]*\bset|[A-Z]{2,3}|(?:very )?special guests?|day \d+)\s*\)/gi, (label, at, text) => {
      // ...unless the registry has the act with it: "HOAX (BE)", "BONES (UK)".
      const before = normWords(text.slice(0, at)).split(" "), tag = normWords(label);
      return !SET.test(tag) && [1, 2, 3, 4].some(n => n <= before.length && index.has(before.slice(-n).join(" ") + " " + tag)) ? label : "\v";
    })
    .replace(/(?:^|(?<=[^\d:.]))(?:[01]?\d|2[0-3])[:h][0-5]\d(?:\s?[ap]\.?m\b\.?)?(?:\s*[-–—]\s*(?=\d))?/gi, "\v");
  // Odd parts are the edges: a word that sets names apart can be part of one ("Clips x Ahoy").
  const full = []; // kept only if the block turns out to be no sentence
  const parts = block.split(new RegExp(`(${EDGE.source})`, "iu"));
  parts.forEach((part, entry) => { for (const w of normWords(part).split(" ")) if (w) words.push({ w, entry }); });
  const all = words.map(x => x.w), hits = new Set(), covered = new Array(all.length).fill(false), loose = [...covered], joined = new Set(); // entries that are only part of a name: BONES in "BONES (UK)"
  // Full names first, over the whole block: a name may hold an edge itself
  // ("Tyler, The Creator", "Clips x Ahoy") or run over two tags.
  // A name of several acts: "Ben Nicky Presents Xtreme", "RPR SOUNDSYSTEM (RARESH, RHADOO)", not "BONES (UK)" or "Catalyst (Warface)".
  // A comma makes one only where each side is an act (or too short a word for the index), or where the page sets the sides in tags of their own.
  const joint = (hit, from, to) => {
    const h = hit.replace(/\(([^()]*)\)/g, (all, inner) => /[,&+/]|\b(?:x|b2b|vs|and|w|with|feat|ft)\b/i.test(inner) ? all : "");
    return EDGE.test(h.replace(/,/g, " ")) || (h.includes(",") && (h.split(",").every(p => index.has(normWords(p)) || /^\S{1,4}$/.test(normWords(p))) || parts.slice(words[from].entry, words[to].entry).some(d => d === "\v" || d === "\f")));
  };
  // Nothing but labels between word i and the edge of its entry, going back or forward.
  const beside = w => LABEL.test(w) || /^(?:dj|set|hybrid|sunrise|sunset|extended|closing|opening)$/.test(w);
  const edgeAt = (i, step) => { const e = words[i].entry; for (i += step; words[i]?.entry === e; i += step) if (!beside(words[i].w)) return false; return true; };
  for (let i = 0; i < all.length; i++) for (let n = Math.min(index.longest || 6, 9, all.length - i); n > 1; n--) {
    const hit = index.get(all.slice(i, i + n).join(" "));
    // Over an edge, a name fills the entries it touches: 'the "change sector" button' is not The Change.
    if (!hit) continue;
    // One side is enough for a name printed with its own "&" or "present": "Above & Beyond Acoustic", "Fri The Wedding Present".
    if (words[i].entry !== words[i + n - 1].entry) {
      const sides = +edgeAt(i, -1) + +edgeAt(i + n - 1, 1), own = /[&+]/.test(hit) && /[&+]/.test(parts.slice(words[i].entry, words[i + n - 1].entry).join("")) || / present$/i.test(hit);
      if (sides < (own ? 1 : 2)) continue;
      if (sides < 2) loose.fill(true, i, i + n);
    }
    hits.add(hit); if (severalWords(all.slice(i, i + n).join(" "))) full.push(hit); covered.fill(true, i, i + n);
    // One act, so its first word is not another: "future.666", "BONES (UK)", "Nikita, the Wicked".
    const several = joint(hit, i, i + n - 1);
    // "Myd (live band)" is also Myd; "BONES (UK)" is not Bones.
    const plain = !several && !/\([A-Z]{2,3}\)/.test(hit) && hit.includes("(") && index.get(normWords(hit.replace(/\([^()]*\)/g, "")));
    if (plain) { hits.add(plain); if (severalWords(normWords(plain))) full.push(plain); }
    if (!several && !SET.test(normWords(hit))) for (let k = i; k < i + n; k++) joined.add(words[k].entry);
    // "Bad Boy Bill" is not also Bad Boy; "Ben Nicky Presents Xtreme" is also Ben Nicky.
    if (!several) { i += n - 1; break; }
  }
  // A one-word act on a line or in a tag of its own is no part of a sentence; one between commas may be.
  const alone = i => [parts[words[i].entry - 1], parts[words[i].entry + 1]].every(d => d === undefined || /^[\v\f•·|/]$/.test(d)) && words[i - 1]?.entry !== words[i].entry && words[i + 1]?.entry !== words[i].entry && index.has(all[i]) && !index.labels?.has(all[i]);
  // A name found on one side only is no evidence that the text is a bill.
  const rest = all.filter((_, i) => (!covered[i] || loose[i]) && !alone(i));
  if (!isList(block) && rest.length > all.length * 2 / 3 && rest.filter(w => SENTENCE.has(w)).length > 1) {
    // Prose names nobody, except in the bill an announcement ends with.
    for (const m of INVITE.test(block) && !RECORD.test(block) ? block.matchAll(BILLS) : []) {
      const from = m.index + m[0].length, named = block.slice(from);
      if (block.slice(from, from + 300).split(/,|&/).slice(0, 3).filter(x => index.has(normWords(x))).length === 3) return blockHits(named, index, page);
    }
    return [];
  }
  for (const h of full) page.full.add(h);
  const inName = new Set(all.filter((_, i) => covered[i]));
  const entries = new Map();
  for (const { w, entry } of words) if (entry % 2 === 0) { if (entries.has(entry)) entries.get(entry).push(w); else entries.set(entry, [w]); }
  const ones = [], labels = [], order = new Map(), days = new Set(); let known = 0, total = 0;
  for (const [entry, ws] of entries) {
    if (DAYISH.test(ws[0]) && !joined.has(entry)) days.add(entry);
    const own = ws.join(" ").replace(SET, "").split(" ").filter(w => w && !LABEL.test(w));
    const core = ws.filter(w => !/^\d+(?:am|pm|h)$/.test(w)); // "Wednesday 9PM"
    const word = own.length === 1 ? own[0] : core.length === 1 ? core[0] : ""; // LABEL takes a day out of `own`
    if (index.labels?.has(word) && !joined.has(entry)) {
      if (!(CALENDAR.test(word) && ws.some(w => /^\d+(?:st|nd|rd|th)?$/.test(w)))) { labels.push({ entry, w: word }); order.set(entry, "label"); } // "April 25" is a date
      continue;
    }
    if (!own.length) continue;
    total++;
    // "future.666" is not Future with a number beside it.
    const glued = own.length === 1 && ws.length > 1 && parts[entry].split(/\s+/).some(t => { const n = normWords(t).split(" "); return n.length > 1 && n.includes(own[0]); });
    const one = own.length === 1 && !glued && index.get(own[0]);
    if (one && !joined.has(entry)) { ones.push(one); if (page.linked.has(own[0])) hits.add(one); }
    const isKnown = one || own.every(w => inName.has(w));
    if (isKnown) known++;
    order.set(entry, isKnown ? "act" : "other");
  }
  const marked = /[^\v\f]/.test((block.match(new RegExp(EDGE.source, "giu")) || []).join("")); // set apart by more than tags
  const listed = known === total || BILLED.test(block) || (known * 2 >= total && (known > 1 || !marked)) || (known > 2 && known * 3 >= total);
  for (const h of ones) (listed ? hits : page.unclear).add(h);
  // One-word names with only spaces between them, or beside words the index lacks ("Diplo Kaskade
  // Subtronics", "Joining us are Diplo"): no telling where one ends, so they are listed to check.
  const caps = new Set((block.match(/(?<![\p{L}\p{N}])[\p{Lu}\d][\p{L}\p{N}'’]*/gu) || []).map(normWords));
  const name = ({ w, entry }, i) => entry % 2 === 0 && !covered[i] && index.has(w) && !index.labels?.has(w) && !DAYISH.test(w) && !LABEL.test(w);
  // Some bills print in lowercase ("diplo kaskade subtronics"), so there are no capitals to go by.
  // Names there count when two or more stand together and are at least half of the words: in one
  // entry, or in the whole block if it has no capitals at all ("joining us are diplo, kaskade").
  const plain = !/\p{Lu}/u.test(block), runs = new Map();
  const run = entry => plain ? 0 : entry;
  words.forEach((x, i) => {
    if (x.entry % 2 || covered[i] || LABEL.test(x.w) || DAYISH.test(x.w)) return;
    const r = runs.get(run(x.entry)) || { names: new Set(), size: 0 };
    r.size++; if (name(x, i)) r.names.add(x.w);
    runs.set(run(x.entry), r);
  });
  const lowerRun = entry => { const r = runs.get(run(entry)); return !!r && r.names.size > 1 && r.names.size * 2 >= r.size; };
  const stray = new Set(words.filter((x, i) => name(x, i) && (caps.has(x.w) || lowerRun(x.entry))).map(x => index.get(x.w)));
  if (new Set([...stray, ...hits]).size > 1) for (const h of stray) page.unclear.add(h);
  // A label ("HEALTH") counts only as one more name of a line of acts, set apart by the same
  // mark on both sides, or in a B2B. "Merchandise: Kaskade" and "Wednesday feat. Kaskade" do not.
  const seq = [...entries.keys()].filter(e => order.has(e)).sort((a, b) => a - b);
  const mark = (a, b) => parts.slice(a + 1, b).join("").trim().toLowerCase().replace(/^(?:,\s*)?(?:and|&|\+)$/, ",");
  for (const { entry, w } of labels) {
    const at = seq.indexOf(entry), prev = seq[at - 1], next = seq[at + 1];
    const act = e => e !== undefined && order.get(e) === "act";
    const left = prev === undefined ? null : mark(prev, entry), right = next === undefined ? null : mark(entry, next);
    const b2b = (act(prev) && /^(?:b[234]b|f2f)$/.test(left)) || (act(next) && /^(?:b[234]b|f2f)$/.test(right));
    const inside = act(prev) && act(next) && left === right;
    const end = left === null ? act(next) && right === mark(next, seq[2] ?? next) : right === null && act(prev) && left === mark(seq[at - 2] ?? prev, prev);
    const inLine = known > 1 && known * 2 >= total && labels.filter(l => l.w === w).length === 1 && (left ?? right)
      && (CALENDAR.test(w) ? inside && days.size === 1 : inside || end || (left === right && (act(prev) || act(next))));
    (page.linked.has(w) || b2b || inLine ? hits : page.unclear).add(index.get(w));
  }
  return hits;
}

// One-word acts the page links to their own page: <a href="/artists/health/">HEALTH</a>.
// /lineup/nebula/ can be a stage and /lineup/wednesday/ a day, so those addresses count
// only where the page links three or more acts by their full names that way and little
// else: "Nebula", "Oasis" and "Austin" are all acts too, and cannot vouch for each other.
const hrefOf = attrs => (/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(attrs) || []).slice(1).find(Boolean)?.trim();
const LINK = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
function slugOf(href, index) {
  const m = /\/(artists?|acts?|djs?|line-?up|performers?)\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(href || "");
  if (!m) return null;
  let slug = m[2];
  try { slug = decodeURIComponent(slug); } catch { /* not encoded */ }
  slug = slug.replace(/\.(?:html?|php)$/i, "");
  const name = normWords(slug).replace(/ /g, "");
  return { name: index.has(name) ? name : normWords(slug.replace(/-\d$/, "")).replace(/ /g, ""), lineup: /^line/i.test(m[1]), full: / /.test(normWords(slug)) && index.has(normWords(slug)) };
}
export function linkedActs(html, index) {
  const slugs = [...markupOnly(html).matchAll(LINK)].map(l => slugOf(hrefOf(l[1]), index)).filter(Boolean);
  const under = new Set(slugs.filter(s => s.lineup).map(s => s.name));
  const full = new Set(slugs.filter(s => s.lineup && s.full).map(s => s.name));
  const acts = [...under].filter(n => full.has(n) || (index.has(n) && !index.labels?.has(n))).length;
  const bill = full.size >= 3 && acts * 2 >= under.size;
  const days = new Set(slugs.map(s => s.name).filter(n => CALENDAR.test(n)));
  const own = slugs.filter(s => index.has(s.name) && !s.lineup && !BUTTONS.has(s.name) && !(CALENDAR.test(s.name) && days.size > 1));
  const linked = new Set([...own, ...slugs.filter(s => s.lineup && bill && index.has(s.name) && !index.labels?.has(s.name))].map(s => s.name));
  linked.own = new Set(own.map(s => index.get(s.name))); // registry names, under /artists/ and the like, where no stage is
  return linked;
}

// A form's country or phone-code picker prints every country, and "Afghanistan", "Jordan" and
// "Indian Ocean" are all acts. No bill holds forty countries, so the run that does is the picker:
// everything from its first country to its last goes, with the spellings the list below lacks.
const COUNTRIES = (() => {
  const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }), out = new Set(), AZ = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  for (const a of AZ) for (const b of AZ) { const n = names.of(a + b); if (n) out.add(normWords(n)); }
  return out;
})();
export function withoutCountries(tagged) {
  const land = i => normWords(tagged[i].text.replace(/\([^()]*\)|\+?\d[\d\s-]*/g, " ")).replace(/^saint /, "st ");
  const at = tagged.flatMap((_, i) => COUNTRIES.has(land(i)) ? [i] : []);
  const gone = new Set();
  for (let from = 0, to = 0; from < at.length; from = to) {
    for (to = from + 1; to < at.length && at[to] - at[to - 1] <= 6;) to++;
    if (new Set(at.slice(from, to).map(land)).size < 40) continue;
    // Pickers run A to Z: "Jordan" right before "Afghanistan" is the end of the bill above it.
    let first = from, last = to - 1;
    while (land(at[first]) > land(at[first + 1])) first++;
    while (land(at[last]) < land(at[last - 1])) last--;
    for (let i = at[first]; i <= at[last]; i++) gone.add(i);
  }
  return gone.size ? tagged.filter((_, i) => !gone.has(i)) : tagged;
}

// Every known name the page bills, by registry name, sorted; and `unclear`, the
// one-word names it prints where they may be an act or only a word.
export const knownHits = (html, index) => readNames(html, index).hits;
export function readNames(html, index, linked = linkedActs(html, index)) {
  const out = new Set(), page = { linked, unclear: new Set(), full: new Set() };
  const tagged = withoutCountries(taggedBlocks(html).filter(b => normWords(b.text))), blocks = tagged.map(b => b.text);
  const label = w => !!index.labels?.has(w);
  const untimed = b => normWords(b.replace(CLOCK, " "));
  // A block that is one word and nothing else is judged by the blocks around it.
  // "HEALTH (LIVE)" and "21:00 HEALTH" are such words, "April 25" is not.
  const lone = blocks.map(b => {
    const w = normWords(b), t = untimed(b), bare = /\d/.test(t) ? t : t.replace(SET, "").split(" ").filter(x => !LABEL.test(x)).join(" ");
    return label(bare) ? bare : label(t) ? t : index.has(w) && !w.includes(" ") ? w : null;
  });
  const hits = blocks.map((b, i) => lone[i] ? new Set() : blockHits(b, index, page));
  // Settled before any lone word is judged, so the order they are judged in does not matter.
  const sure = blocks.map((_, i) => hits[i].size > 0 || !!(lone[i] && !label(lone[i]))), isAct = i => !!sure[i];
  const groups = new Map(), tags = new Map();
  const put = (map, key, i) => { if (!map.has(key)) map.set(key, []); map.get(key).push(i); };
  tagged.forEach((b, i) => {
    put(tags, b.tag, i);
    if (untimed(b.text).split(" ").some(w => w && (!LABEL.test(w) || label(w)))) put(groups, b.list, i); // not a time or a stage alone
  });
  const acts = new Map([...tags].map(([tag, at]) => [tag, new Set(at.filter(isAct).map(i => lone[i] || i))]));
  // How many acts stand under a heading, up to the next one of its level.
  const under = i => {
    const seen = new Set();
    for (let k = i + 1; k < Math.min(blocks.length, i + 13) && !(/^h\d$/.test(tagged[k].tag) && tagged[k].tag <= tagged[i].tag); k++) if (isAct(k)) for (const n of lone[k] ? [lone[k]] : hits[k]) seen.add(n);
    return seen.size;
  };
  // On cards, each act's heading stands over a genre or a city, and "House Music" and
  // "Paris" are acts' names too. Headings that mostly have so little under them are cards.
  const rooms = new Map(), room = tag => {
    if (!rooms.has(tag)) {
      const n = tags.get(tag).map(under).sort((a, b) => a - b), most = n.length < 3 ? 0 : n.length < 5 ? 1 : 2;
      rooms.set(tag, n[n.length >> 1] <= most ? most : 0);
    }
    return rooms.get(tag);
  };
  const billed = i => {
    const w = lone[i], { tag, list } = tagged[i];
    if (page.linked.has(w)) return true;
    // A label counts only in a list that is a bill: a full name in it, and mostly acts.
    // Footers and menus list one-word names ("Shipping", "Austin") but never "Chris Lake".
    if (label(w)) {
      if (!list) return false;
      const at = groups.get(list), k = at.indexOf(i), known = at.filter(isAct);
      if (at.filter(j => lone[j] === w).length > 1 || known.length < 2 || known.length * 2 < at.length - 1) return false;
      if (!known.some(j => [...hits[j]].some(h => normWords(h).includes(" ")))) return false;
      return CALENDAR.test(w) ? isAct(at[k - 1]) && (k === at.length - 1 || isAct(at[k + 1])) && !tagged.some((b, j) => b.list === list && j !== i && DAYISH.test(normWords(b.text).split(" ")[0])) : true;
    }
    // Any other word: another act under the same tag, or no other text under it. A
    // heading over several acts may be a stage ("Nebula"), and one over a text a topic.
    const others = acts.get(tag).size > (acts.get(tag).has(w) ? 1 : 0);
    if (/^h\d$/.test(tag)) return others && under(i) <= room(tag);
    return others || tags.get(tag).length === 1;
  };
  blocks.forEach((_, i) => { if (lone[i]) (billed(i) ? hits[i] : page.unclear).add(index.get(lone[i])); });
  blocks.forEach((block, i) => {
    for (const h of hits[i]) out.add(h);
    // A name printed over two elements: "Charlotte" above "de Witte".
    const act = b => index.has(normWords(b));
    const over = i && !(act(blocks[i - 1]) && act(block)) && index.get(normWords(blocks[i - 1] + " " + block));
    if (over) { out.add(over); if (severalWords(normWords(blocks[i - 1] + " " + block))) page.full.add(over); }
  });
  // "The Martinez Brothers" is also the act some bills print without the "The".
  for (const h of [...out]) { const n = normWords(h); if (/^the \S+ \S/.test(n) && index.has(n.slice(4))) { out.add(index.get(n.slice(4))); page.full.add(index.get(n.slice(4))); } }
  const sorted = set => [...set].sort((a, b) => a.localeCompare(b));
  return { hits: sorted(out), unclear: sorted(page.unclear).filter(n => !out.has(n)), single: sorted(out).filter(n => !page.full.has(n)) };
}

// The page without the links of its own menus: the links inside <nav>, WordPress
// menu items, and any copy of one elsewhere (same words, same address), which is
// how a footer repeats the menu. Day Zero's menu links its Brazil edition,
// "Milagres", and an act has that name. Only the link goes, never the name: a
// Milagres on the bill of the same page is still read. A link to an artist's own
// page (/artists/kaskade) stays, in the menu too: it says who it is. A full name is
// never dropped, nor is a <nav> that is itself the bill: five or more links, at
// least half of them acts.
const ACT_PAGE = /\/(?:artists?|acts?|djs?|line-?up|performers?)\/[^/]+$/i;
// The one-word names that go with a link are added to `gone`, so none is lost unseen.
export function withoutMenuLinks(html, index, linked = linkedActs(html, index), gone = new Set()) {
  const key = (attrs, inner) => {
    const to = hrefOf(attrs)?.replace(/[?#].*$/, "").replace(/\/$/, "");
    return to && !ACT_PAGE.test(to) ? to + " " + normWords(visibleText(inner)) : null;
  };
  const menu = new Set();
  const act = inner => index.get(normWords(visibleText(inner)));
  const drop = part => {
    const links = [...part.matchAll(LINK)], acts = links.filter(l => act(l[2]) && (!index.labels?.has(normWords(visibleText(l[2]))) || linked.has(normWords(visibleText(l[2]))))).length;
    if (acts >= 5 && acts * 2 >= links.length) return part;
    return part.replace(LINK, (whole, attrs, inner) => {
      if (/ /.test(normWords(act(inner) || ""))) return whole;
      const n = normWords(visibleText(inner));
      if (linked.has(n) && slugOf(hrefOf(attrs), index)?.name === n) return whole; // names its own artist page
      if (act(inner)) gone.add(act(inner));
      menu.add(key(attrs, inner)); return "<br>";
    });
  };
  const kept = []; // a <nav> that is the bill is set aside while the other menus go
  const rest = markupOnly(html)
    .replace(/<nav\b[\s\S]*?<\/nav>/gi, nav => { const left = drop(nav); return left === nav ? `<x-kept-${kept.push(nav) - 1}>` : left; })
    .replace(/<li\b[^>]*\bmenu-item\b[^>]*>\s*<a\b[^>]*>[\s\S]*?<\/a>/gi, drop);
  menu.delete(null);
  return rest.replace(LINK, (whole, attrs, inner) => menu.has(key(attrs, inner)) ? "<br>" : whole)
    .replace(/<x-kept-(\d+)>/g, (_, i) => kept[i]);
}

// The page without its music player. Insomniac's sites list a playlist's tracks
// and their artists on the lineup page, and most of them are not on the bill
// (Nocturnal Wonderland and Forbidden Kingdom, 2026-12-23).
export function withoutPlayers(html) {
  // A class with "song" or "playlist" in it; "has-song" on an act's card is not a player.
  const OPEN = /<(?!(?:html|body|main|section|article)\b)([a-z][a-z0-9-]*)\b[^>]*\bclass\s*=\s*["'](?:[^"']*\s)?(?![^\s"']*(?:has|with|no)-(?:songs?|playlist))(?:[^\s"']*[_-])?(?:songs?|playlist)(?:[_-][^\s"']*)?(?:\s[^"']*)?["'][^>]*>/i;
  let out = "", rest = markupOnly(html);
  for (let m; (m = OPEN.exec(rest));) {
    out += rest.slice(0, m.index) + "<p>";
    rest = rest.slice(m.index + m[0].length);
    // To the closing tag of that same element.
    const tag = new RegExp(`<(/?)${m[1]}\\b[^>]*>`, "gi");
    let depth = 1, end = rest.length;
    for (let t; depth && (t = tag.exec(rest));) { depth += t[1] ? -1 : 1; end = tag.lastIndex; }
    if (depth) end = 0; // never closed: drop the tag, not the rest of the page
    rest = rest.slice(end);
  }
  return out + rest;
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

// Lights All Night, VELD, Ubbi Dubbi and several Lollapaloozas print the whole bill as a picture,
// so their pages hold no names to read. The picture's file name says what it is, and a new file is
// news. `every` takes all pictures, for a site that names them nothing ("FEED.avif").
const POSTER = /line[-_ ]?up|poster|cartaz|cartel|set[-_ ]?times?|schedule|timetable|horarios?/i;
export function posterImages(html, every = false) {
  const files = String(html).replace(/\\\//g, "/").match(/(?:https?:)?\/[^\s"'()<>\\,&?]+\.(?:png|jpe?g|webp|avif)/gi) || [];
  const out = new Set();
  for (const f of files) {
    let name = f.split("/").pop();
    try { name = decodeURIComponent(name).split("/").pop(); } catch { /* not encoded */ }
    // One picture in several sizes: WordPress "-768x1024", "-scaled"; Webflow "-p-1080".
    name = name.replace(/(?:-\d{2,4}x\d{2,4}|-scaled|-p-\d{3,4})(?=\.\w+$)/i, "");
    if (every || POSTER.test(name)) out.add(name);
  }
  return [...out].sort().slice(0, 60);
}

// What one read of one page says.
export function pageSignal(html, index, years, everyImage = false) {
  const text = visibleText(html);
  const body = withoutPlayers(html), linked = linkedActs(body, index);
  const gone = new Set(), { hits, single, unclear: unsure } = readNames(withoutMenuLinks(body, index, linked, gone), index, linked);
  const unclear = [...new Set([...unsure, ...gone])].filter(n => !hits.includes(n)).sort((a, b) => a.localeCompare(b));
  const times = clockTimes(text);
  const words = normWords(text).split(" ").filter(Boolean).length;
  // Insomniac pages print the wall clock as a UTC epoch: its UTC date is the show date.
  const epochDays = [...new Set([...String(html).matchAll(/data-timestamp-start="(\d+)"/g)]
    .map(m => new Date(+m[1] * 1000).toISOString().slice(0, 10)))].sort().slice(0, 12);
  return {
    reader: READER, hits, unclear, single, own: hits.filter(h => linked.own.has(h)), times: times.length,
    timesHash: times.length ? createHash("sha1").update(times.join(",")).digest("hex").slice(0, 12) : null,
    years: yearCounts(text, years),
    title: normWords(visibleText((/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1] || "")) || null,
    heads: pageHeads(html), soon: SOON.test(normWords(text)), epochDays,
    activeDay: (decode((/button-blocks--active"[^>]*>([^<]+)</.exec(html) || /href="[^"]*set-times\/day-1\/?"[^>]*>([^<]+)</.exec(html) || [])[1] || "").trim()) || null,
    posters: posterImages(html, everyImage),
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
// Acts named after what any festival page prints: every such name in the registry, 2026-12-24.
const PHRASES = new Set(("new york|the garden|the loft|the pier|level one|level up|bass temple|house music|afro house|deep house|drum n bass|dj set|dj session|trance set|sunset set|" +
  "doors open|morning yoga|opening party|closing party|closing show|special party|black party|beach day|after midnight|vip happy hour|welcome ceremony|" +
  "secret guests|secret special guest|special guest star|surprise guests|surprise set|surprise sunset|surprise tba").split("|"));
export function compareSignals(ed, url, prev, cur) {
  const ev = [];
  if (!cur) return ev;
  // The rules that read names change now and then; the printed times are read as
  // they always were. A name the older rules did not find is still new, so what
  // an organizer adds between the two reads is reported. A name the new rules no
  // longer read may never have been an act, so it is not reported as dropped.
  const sameRules = prev && prev.reader === cur.reader;
  // Under other rules a page that already printed a bill is a first sight.
  const firstSight = !prev || (!sameRules && prev.hits.length >= T.announceMin && editionVerdict(ed, prev) !== "other");
  const names = firstSight && !ed.acts.length ? null : prev;
  const prevHits = new Set(names?.hits || []);
  const fresh = cur.hits.filter(h => !prevHits.has(h));
  // Stages, cities and menu words are acts' names too, so news about a lineup needs one name
  // that is no ordinary word: one of several words, or one linked to its own artist page.
  const single = new Set(cur.single || []);
  const sure = (list, sig) => list.some(n => (sig.own || []).includes(n) || (!(sig.single || []).includes(n) && !PHRASES.has(normWords(n))));

  // 1. A lineup for an edition Plursky has none for.
  const verdict = editionVerdict(ed, cur);
  if (!ed.acts.length) {
    // A page that turned from last year's to this year's counts in full, even
    // where the two bills share names.
    const turned = names && verdict === "this" && editionVerdict(ed, names) === "other";
    // So does one that had no sure name until now, and could not be announced.
    const held = prev && !firstSight && prev.single && prev.hits.length >= T.announceMin && !sure(prev.hits, prev);
    const candidates = firstSight || turned || held ? cur.hits : fresh;
    if (candidates.length >= T.announceMin && sure(candidates, cur)) {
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
  } else if (names) {
    // 2. Names added to / dropped from a lineup Plursky already has.
    const added = hitsNotInActs(fresh, ed.acts);
    if (added.length >= T.addedMin && sure(added, cur)) ev.push({ type: "lineup-added", url, names: added });
    // An act still printed where it is no longer clear that it is billed was not dropped.
    const onBefore = actsOnPage(ed.acts, prev.hits), onNow = new Set(actsOnPage(ed.acts, [...cur.hits, ...(cur.unclear || [])]));
    // Nor is one that only a one-word name stood for: that may never have been the act, so it is listed to check.
    const was = new Set(prev.hits.filter(h => sure([h], prev)).map(normWords));
    const dropped = onBefore.filter(a => !onNow.has(a) && [a, ...performers(a), ...members(a)].some(n => was.has(normWords(n))));
    // A page that lost most of its names broke or moved; that is not a lineup change.
    if (sameRules && dropped.length && cur.hits.length >= prev.hits.length * 0.6) ev.push({ type: "lineup-dropped", url, names: dropped });
  }

  // Whatever else changed about a one-word name is listed for a person to look at, never
  // an alert: a new one, one that counts now, and one of Plursky's acts that no longer
  // clearly does. After a change of rules only the names that count can be compared.
  if (prev) {
    const told = new Set(ev.flatMap(e => e.names || (e.count ? cur.hits : [])).map(normWords));
    const word = new Set([...(prev.single || []), ...single, ...(prev.unclear || []), ...(cur.unclear || []), ...[...prev.hits, ...cur.hits].filter(n => PHRASES.has(normWords(n)))].filter(n => !told.has(normWords(n))));
    const seen = new Set(prev.hits);
    const ours = n => !hitsNotInActs([n], ed.acts).length;
    const billed = new Set(cur.hits), unsure = new Set(cur.unclear || []), before = new Set(prev.unclear || []);
    const broken = cur.hits.length < prev.hits.length * 0.6; // as above
    const moved = [...word].filter(n => ours(n)
      ? sameRules && !broken && (seen.has(n) || before.has(n)) && !billed.has(n) && !(before.has(n) && unsure.has(n))
      : (billed.has(n) && !seen.has(n)) || (sameRules && unsure.has(n) && !seen.has(n) && !before.has(n)));
    if (moved.length) ev.push({ type: "names-to-check", url, names: moved.sort((a, b) => a.localeCompare(b)) });
  }

  // 3. Set times: a timetable appearing, or one already imported changing.
  const timetable = cur.times >= T.timesOn && cur.hits.length >= 10;
  // Insomniac sites replace last edition's timetable in place, so a changed
  // timetable that was not already this edition's counts as newly published.
  const replaced = prev && prev.times >= T.timesOn && prev.timesHash !== cur.timesHash && editionVerdict(ed, prev) !== "this";
  if (!ed.timed && timetable && (!prev || (prev.times || 0) < T.timesOff || replaced) && verdict !== "other")
    ev.push({ type: "set-times-published", url, firstSight: !prev, edition: verdict, times: cur.times, hits: cur.hits.length });
  if (ed.timed && prev && timetable && prev.times >= T.timesOn && prev.timesHash !== cur.timesHash)
    ev.push({ type: "set-times-changed", url, times: cur.times, before: prev.times });
  // 4. A new lineup or set-times picture. A read saved before pictures were kept has nothing to compare.
  // Nor has the first read in a browser, which shows pictures the plain page lacks.
  if (prev?.posters && (prev.pictured || !cur.pictured)) {
    const seen = new Set(prev.posters), added = (cur.posters || []).filter(f => !seen.has(f));
    if (added.length) ev.push({ type: "poster-new", url, names: added });
  }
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
