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
// Each block keeps the tag it follows, that tag's class, and which list it is in.
const taggedBlocks = html => {
  const at = [{ tag: "", kind: "" }]; let list = 0;
  const text = decode(markupOnly(html).replace(/\s*\n\s*/g, "\v")
    .replace(/<(\/?)([a-z][a-z0-9-]*)\b([^>]*)>/gi, (_, end, tag, attrs) => {
      if (INLINE.test(tag)) return "\v";
      if (/^[uo]l$/i.test(tag)) list++;
      const cls = (/\bclass\s*=\s*["']([^"']*)/i.exec(attrs) || [])[1] || "";
      const name = end + tag.toLowerCase();
      at.push({ tag: name, kind: `${name}.${cls.replace(/\d+/g, "").trim()}${name === "li" ? "#" + list : ""}` });
      return "\n";
    }).replace(/<[^>]+>/g, " ").replace(/\n/g, "\u0001"))
    .replace(/&[a-z]+\d*;/gi, " · ")        // an entity decode does not know is a mark
    .replace(/\{[^{}\u0001]*\}/g, " ");    // {title} is an unfilled template slot
  return text.split("\u0001").map((text, i) => ({ text, ...at[i] }));
};
export const blocksOf = html => taggedBlocks(html).map(b => b.text);
// What stands between two entries of a block: a tag, a mark, or a word a bill uses there.
const EDGE = /[\v,;:|/()[\]]|(?<=[\s\v]|^)[^\p{L}\p{N}\s$]+|[^\p{L}\p{N}\s$.!?'’"”]+(?=\s|$)|(?<=\s|^)(?:b2b|b3b|b4b|f2f|w|vs|feat|ft|with|presents|pres|aka|x|and)(?=[\s.:/]|$)/iu;
const BILLED = /(?<=[\s\v]|^)(?:b2b|b3b|b4b|f2f|w\/|feat|ft|presents)(?=[\s.:]|$)/i; // only a bill prints these
// Beside a name, never an entry itself: a day, stage word, set label, hour, number or country.
const LABEL = /^(?:\d+(?:am|pm|st|nd|rd|th|h\d*)?|am|pm|us|usa|uk|nl|be|de|fr|it|es|ca|au|br|mx|(?:mon|tues|wednes|thurs|fri|satur|sun)day|stages?|main|live|official)$/;
const SET = /(?:^| )(?:(?:dj|live|hybrid|sunrise|sunset|extended|closing|opening) )?set$/;
// Words a sentence is built from and a bill is not.
const SENTENCE = new Set(("is are was were be been has have had his her their its our your you we they to of by for from that which who this these as at on in into it he she not will can " +
  "para los las que del con por una como und der die das mit pour les des dans avec").split(" "));

const NO_PAGE = { linked: new Set(), calendar: new Set() };

// From the phrase to the end of its sentence, or to a colon that comes later.
const TASTE = new RegExp("((?:\\b(?:he|she|they|who|has|have|had|also|recently|previously)\\s+){0,4}\\b(?:(?:for\\s+)?(?:fans|lovers)\\s+of|if\\s+you\\s+(?:like|love)|sounds\\s+like|similar\\s+to|" +
  "(?:influenced|inspired)\\s+by|influences(?:\\s+(?:are|include|from))?|(?:played|toured|worked|collaborated|performed)\\s+(?:with|alongside)|collaborat(?:ions?|ing|es)\\s+with|" +
  "shared\\s+(?:the\\s+)?(?:stages?|decks|bills?)\\s+with|(?:has|have|he|she|they)\\s+remixed|remix(?:es|ed)?\\s+(?:for|of|by))\\b[\\s:]*" +
  // "...artists like:", "...house acts such as", "...the likes of"; not "...techno will love acts like"
  "(?:(?:(?!(?:will|can|should|love|with)\\b)[\\p{L}\\p{N}&'’-]+\\s+){0,4}(?:likes\\s+of|like|such\\s+as|including)\\b[\\s:]*)?)((?:[^:.!?]|[:.!?](?=\\S))*)", "giu");
// `page` says what the rest of the page knows: `linked`, the names it links to their
// own pages, and `calendar`, the days and months it prints as entries of their own.
function blockHits(block, index, page = NO_PAGE) {
  // Acts named for an act's taste or past are not billed: "For fans of: Kaskade", "He has remixed Cassius".
  // Only names straight after the phrase: "Fans of techno can look forward to Chris Lake" bills him.
  const starts = item => { const w = normWords(item).split(" "); return [1, 2, 3, 4, 5].some(n => n <= w.length && index.has(w.slice(0, n).join(" "))); };
  block = block.replace(TASTE, (whole, phrase, named) => {
    // Past work never bills, whoever is named first: "Collaborations with Rihanna, Drake and Chris Lake".
    if (!/play|tour|work|collaborated|collaborations|perform|shared|remix|influences/i.test(phrase) && !named.split(",").slice(0, 2).some(starts)) return whole;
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
  const parts = block.split(new RegExp(`(${EDGE.source})`, "iu"));
  parts.forEach((part, entry) => { for (const w of normWords(part).split(" ")) if (w) words.push({ w, entry }); });
  const all = words.map(x => x.w), hits = new Set(), covered = new Array(all.length).fill(false), joined = new Set(); // entries that are only part of a name: BONES in "BONES (UK)"
  // Full names first, over the whole block: a name may hold an edge itself
  // ("Tyler, The Creator", "Clips x Ahoy") or run over two tags.
  // A name of several acts: "Ben Nicky Presents Xtreme", "RPR SOUNDSYSTEM (RARESH, RHADOO)", not "BONES (UK)" or "Catalyst (Warface)".
  // A comma makes one only where each side is an act (or too short a word for the index), or where the page sets the sides in tags of their own.
  const joint = (hit, from, to) => {
    const h = hit.replace(/\(([^()]*)\)/g, (all, inner) => /[,&+/]|\b(?:x|b2b|vs|and|w|with|feat|ft)\b/i.test(inner) ? all : "");
    return EDGE.test(h.replace(/,/g, " ")) || (h.includes(",") && (h.split(",").every(p => index.has(normWords(p)) || /^\S{1,4}$/.test(normWords(p))) || parts.slice(words[from].entry, words[to].entry).includes("\v")));
  };
  // Nothing but labels between word i and the edge of its entry, going back or forward.
  const beside = w => LABEL.test(w) || /^(?:dj|set|hybrid|sunrise|sunset|extended|closing|opening)$/.test(w);
  const edgeAt = (i, step) => { const e = words[i].entry; for (i += step; words[i]?.entry === e; i += step) if (!beside(words[i].w)) return false; return true; };
  for (let i = 0; i < all.length; i++) for (let n = Math.min(index.longest || 6, 9, all.length - i); n > 1; n--) {
    const hit = index.get(all.slice(i, i + n).join(" "));
    // Over an edge, a name fills the entries it touches: 'the "change sector" button' is not The Change.
    if (!hit || (words[i].entry !== words[i + n - 1].entry && !(edgeAt(i, -1) && edgeAt(i + n - 1, 1)))) continue;
    hits.add(hit); covered.fill(true, i, i + n);
    // One act, so its first word is not another: "future.666", "BONES (UK)", "Nikita, the Wicked".
    const several = joint(hit, i, i + n - 1);
    // "Myd (live band)" is also Myd; "BONES (UK)" is not Bones.
    const plain = !several && !/\([A-Z]{2,3}\)/.test(hit) && hit.includes("(") && index.get(normWords(hit.replace(/\([^()]*\)/g, "")));
    if (plain) hits.add(plain);
    if (!several && !SET.test(normWords(hit))) for (let k = i; k < i + n; k++) joined.add(words[k].entry);
    // "Bad Boy Bill" is not also Bad Boy; "Ben Nicky Presents Xtreme" is also Ben Nicky.
    if (!several) { i += n - 1; break; }
  }
  // A one-word act on a line or in a tag of its own is no part of a sentence; one between commas may be.
  const alone = i => [parts[words[i].entry - 1], parts[words[i].entry + 1]].every(d => d === undefined || /^[\v•·|/]$/.test(d)) && words[i - 1]?.entry !== words[i].entry && words[i + 1]?.entry !== words[i].entry && index.has(all[i]) && !index.labels?.has(all[i]);
  const rest = all.filter((_, i) => !covered[i] && !alone(i));
  if (rest.length > all.length * 2 / 3 && rest.filter(w => SENTENCE.has(w)).length > 1) return [];
  const inName = new Set(all.filter((_, i) => covered[i]));
  const entries = new Map();
  for (const { w, entry } of words) if (entry % 2 === 0) { if (entries.has(entry)) entries.get(entry).push(w); else entries.set(entry, [w]); }
  const ones = [], labels = []; let known = 0, total = 0;
  for (const [entry, ws] of entries) {
    const own = ws.join(" ").replace(SET, "").split(" ").filter(w => w && !LABEL.test(w));
    const word = own.length === 1 ? own[0] : ws.length === 1 ? ws[0] : ""; // LABEL takes a day out of `own`
    if (index.labels?.has(word) && !joined.has(entry)) {
      if (!(CALENDAR.test(word) && ws.some(w => /\d/.test(w)))) labels.push({ entry, w: word }); // "April 25" is a date
      continue;
    }
    if (!own.length) continue;
    total++;
    // "future.666" is not Future with a number beside it.
    const glued = own.length === 1 && ws.length > 1 && parts[entry].split(/\s+/).some(t => { const n = normWords(t).split(" "); return n.length > 1 && n.includes(own[0]); });
    const one = own.length === 1 && !glued && index.get(own[0]);
    if (one && !joined.has(entry)) ones.push(one);
    if (one || own.every(w => inName.has(w))) known++;
  }
  const marked = /[^\v]/.test((block.match(new RegExp(EDGE.source, "giu")) || []).join("")); // set apart by more than tags
  if (known === total || BILLED.test(block) || (known * 2 >= total && (known > 1 || !marked)) || (known > 2 && known * 3 >= total)) for (const h of ones) hits.add(h);
  // A label counts beside two or more acts that fill most of the block. "Wednesday:
  // Kaskade, Alesso" is a day over its acts: the mark after it is not the one between them.
  const mark = entry => (parts[entry + 1] || "").replace(/ /g, "");
  for (const { entry, w } of labels) {
    const after = [...entries.keys()].filter(e => e > entry);
    const heads = entry === Math.min(...entries.keys()) && (mark(entry) === "\v" || (after.length > 1 && mark(entry) !== mark(after[0])));
    const day = CALENDAR.test(w) && (heads || [...page.calendar].some(c => c !== w));
    if (page.linked.has(w) || (known > 1 && known * 3 >= total * 2 && !day && labels.filter(l => l.w === w).length === 1)) hits.add(index.get(w));
  }
  return hits;
}

// One-word acts the page links to their own page: <a href="/artists/health/">HEALTH</a>,
// or a whole card linked to /lineup/bbno$. A label needs an artist address:
// /lineup/wednesday/ is a day.
const slugOf = href => {
  const m = /\/(artists?|acts?|djs?|line-?up|performers?)\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(href || "");
  const name = m && normWords(m[2]).replace(/ /g, "");
  return m && !(LABEL_ACTS.has(name) && /^line/i.test(m[1])) ? name : null;
};
const slugIs = (href, name) => slugOf(href) === name.replace(/ /g, "");
const hrefOf = attrs => (/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs) || []).slice(1).find(Boolean)?.trim();
const LINK = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
function linkedActs(html, index) {
  const out = new Set();
  for (const [, attrs] of markupOnly(html).matchAll(LINK)) {
    const n = slugOf(hrefOf(attrs));
    if (n && index.has(n)) out.add(n);
  }
  return out;
}

// Every known name the page prints, by registry name, sorted.
export function knownHits(html, index) {
  const out = new Set();
  const tagged = taggedBlocks(html).filter(b => normWords(b.text)), blocks = tagged.map(b => b.text);
  const page = { linked: linkedActs(html, index), calendar: new Set(blocks.flatMap(b => b.split(EDGE)).map(normWords).filter(w => CALENDAR.test(w))) };
  // A block that is one word and nothing else is judged by the blocks around it.
  // "HEALTH (LIVE)" is one such word, "April 25" is not.
  const lone = blocks.map(b => {
    const w = normWords(b), bare = /\d/.test(w) ? w : w.replace(SET, "").split(" ").filter(x => !LABEL.test(x)).join(" ");
    return index.labels?.has(bare) ? bare : index.has(w) && !w.includes(" ") ? w : null;
  });
  const hits = blocks.map((b, i) => lone[i] ? new Set() : blockHits(b, index, page));
  const isAct = i => hits[i].size > 0 || (lone[i] && !index.labels?.has(lone[i]));
  const byTag = new Map(), byKind = new Map();
  const place = (map, key, i) => { if (!map.has(key)) map.set(key, []); return map.get(key).push(i) - 1; };
  tagged.forEach((b, i) => { b.t = place(byTag, b.tag, i); b.k = place(byKind, b.kind, i); });
  const billed = i => {
    const w = lone[i], b = tagged[i];
    if (page.linked.has(w)) return true;
    if (index.labels?.has(w)) { // a label: between acts in the same markup, once on the page
      const peers = byKind.get(b.kind), near = [peers[b.k - 1], peers[b.k + 1]].filter(j => j !== undefined);
      return near.length > 0 && near.every(isAct) && peers.filter(isAct).length > 1 && lone.filter(x => x === w).length === 1
        && !(CALENDAR.test(w) && [...page.calendar].some(c => c !== w));
    }
    const peers = byTag.get(b.tag); // any other word: another act near it under the same tag
    if (peers.length === 1) return !/^h\d$/.test(b.tag);
    return peers.slice(Math.max(0, b.t - 8), b.t + 9).some(j => lone[j] !== w && isAct(j));
  };
  blocks.forEach((block, i) => {
    if (lone[i] && billed(i)) hits[i].add(index.get(lone[i]));
  });
  blocks.forEach((block, i) => {
    for (const h of hits[i]) out.add(h);
    // A name printed over two elements: "Charlotte" above "de Witte".
    const act = b => index.has(normWords(b));
    const over = i && !(act(blocks[i - 1]) && act(block)) && index.get(normWords(blocks[i - 1] + " " + block));
    if (over) out.add(over);
  });
  // "The Martinez Brothers" is also the act some bills print without the "The".
  for (const h of [...out]) { const n = normWords(h); if (/^the \S+ \S/.test(n) && index.has(n.slice(4))) out.add(index.get(n.slice(4))); }
  return [...out].sort((a, b) => a.localeCompare(b));
}

// The page without the links of its own menus: the links inside <nav>, WordPress
// menu items, and any copy of one elsewhere (same words, same address), which is
// how a footer repeats the menu. Day Zero's menu links its Brazil edition,
// "Milagres", and an act has that name. Only the link goes, never the name: a
// Milagres on the bill of the same page is still read. A link to an artist's own
// page (/artists/kaskade) stays, in the menu too: it says who it is. A full name is never dropped, nor is a
// <nav> that is itself the bill: five or more links, at least half of them acts.
const ACT_PAGE = /\/(?:artists?|acts?|djs?|line-?up|performers?)\/[^/]+$/i;
export function withoutMenuLinks(html, index) {
  const key = (attrs, inner) => {
    const to = hrefOf(attrs)?.replace(/[?#].*$/, "").replace(/\/$/, "");
    return to && !ACT_PAGE.test(to) ? to + " " + normWords(visibleText(inner)) : null;
  };
  const menu = new Set();
  const act = inner => index.get(normWords(visibleText(inner)));
  const drop = part => {
    const links = [...part.matchAll(LINK)], acts = links.filter(l => act(l[2])).length;
    if (acts >= 5 && acts * 2 >= links.length) return part;
    return part.replace(LINK, (whole, attrs, inner) => {
      if (/ /.test(normWords(act(inner) || ""))) return whole;
      if (act(inner) && slugIs(hrefOf(attrs), normWords(visibleText(inner)))) return whole; // names its own artist page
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

// What one read of one page says.
export function pageSignal(html, index, years) {
  const text = visibleText(html);
  const hits = knownHits(withoutMenuLinks(withoutPlayers(html), index), index);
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

  // 1. A lineup for an edition Plursky has none for.
  const verdict = editionVerdict(ed, cur);
  if (!ed.acts.length) {
    // A page that turned from last year's to this year's counts in full, even
    // where the two bills share names.
    const turned = names && verdict === "this" && editionVerdict(ed, names) === "other";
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
  } else if (names) {
    // 2. Names added to / dropped from a lineup Plursky already has.
    const added = hitsNotInActs(fresh, ed.acts);
    if (added.length >= T.addedMin) ev.push({ type: "lineup-added", url, names: added });
    const onBefore = actsOnPage(ed.acts, prev.hits), onNow = new Set(actsOnPage(ed.acts, cur.hits));
    const dropped = onBefore.filter(a => !onNow.has(a));
    // A page that lost most of its names broke or moved; that is not a lineup change.
    if (sameRules && dropped.length && cur.hits.length >= prev.hits.length * 0.6) ev.push({ type: "lineup-dropped", url, names: dropped });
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
