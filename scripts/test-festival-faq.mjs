#!/usr/bin/env node
// Gate: a festival page's FAQPage structured data may never outrun what the
// page visibly says.
//
// THE DEFECT CLASS THIS EXISTS FOR:
//   Google treats FAQPage markup describing content that is not in the rendered
//   page as a structured-data violation — the penalty lands on the whole site's
//   rich-result eligibility, not just the offending page. The generator builds
//   the visible <dl> and the JSON-LD from ONE array, so today they cannot
//   disagree. This gate is what keeps that true after someone edits one of the
//   two render paths without the other, which is the cheap and likely mistake.
//
// It also enforces the honesty rules that array encodes, because "answer every
// question" and "answer it TRUTHFULLY" are different properties:
//   - a stage-count question requires a rendered stage list
//   - "Yes, times are published" requires a rendered schedule grid
//   - "Not yet" requires that there is genuinely NO schedule grid
//   - a stated artist count must equal the count the lineup section prints
//
// Reads the COMMITTED pages, not a fresh in-memory render: what ships to
// plursky.com is what a crawler reads, and gen --check already proves the
// committed files match the generator.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const F_DIR = join(ROOT, 'f');

let checks = 0, failed = 0;
const fail = (msg) => { checks++; failed++; console.log(`  ✗  ${msg}`); };
const ok = () => { checks++; };

// Phrases that report the PUBLISHER's state. We can only source our own
// ingestion state, so these may not appear in a generated answer unless
// explicit per-festival source state backs them.
const BANNED_PUBLISHER_CLAIMS = [
  'has not published', 'have not published', 'has yet to publish',
  'the festival has not', 'not been announced by', 'not yet announced',
  // Community-sourced pages said these. Both describe the PUBLISHER's grid as
  // absent, which we cannot source — we only know what Plursky ingested.
  'until the official grid is published', 'the moment it drops',
];
const NO_TIMES_HEAD = 'Plursky does not have set times for ';
const NO_TIMES_TAIL = ' The announced lineup is listed on this page; the schedule will appear here when it is available.';
// A page whose schedule note names community provenance must keep its set-times
// answer bounded to that provenance.
const COMMUNITY_NOTE = 'Set times gathered from community sources.';
const COMMUNITY_TAIL = ', gathered from community sources.';
let neutralSeen = 0, communitySeen = 0, countSeen = 0;

const decode = (s) => String(s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');

// Visible text = the page with every <script> (and its JSON-LD) removed, tags
// stripped, entities decoded. Comparing against the raw HTML instead would let
// a question "match" its own JSON-LD copy and prove nothing.
const visibleText = (html) => decode(
  html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')
).replace(/\s+/g, ' ').trim();

const ldBlocks = (html) => [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)]
  .map(m => { try { return JSON.parse(m[1]); } catch { return null; } })
  .filter(Boolean);

if (!existsSync(F_DIR)) {
  console.log('  ✗  HARNESS DEAD: f/ does not exist — run node scripts/gen-festival-pages.mjs');
  process.exit(1);
}

const pages = readdirSync(F_DIR, { withFileTypes: true })
  .filter(d => d.isDirectory() && existsSync(join(F_DIR, d.name, 'index.html')))
  .map(d => d.name).sort();

// ── Harness positive control ──────────────────────────────────────────────
// Without this, a glob that matched nothing — or a JSON-LD shape change that
// made every FAQPage unparseable — would sail through as "0 violations", which
// reads exactly like a clean pass. An empty sweep is not evidence.
let withFaq = 0;
for (const id of pages) if (ldBlocks(readFileSync(join(F_DIR, id, 'index.html'), 'utf8')).some(d => d['@type'] === 'FAQPage')) withFaq++;
if (pages.length < 5 || withFaq === 0) {
  console.log(`  ✗  HARNESS DEAD: pages=${pages.length} carrying a parseable FAQPage=${withFaq}`);
  process.exit(1);
}

for (const id of pages) {
  const html = readFileSync(join(F_DIR, id, 'index.html'), 'utf8');
  const text = visibleText(html);
  const faq = ldBlocks(html).find(d => d['@type'] === 'FAQPage');
  if (!faq) { fail(`${id}: no FAQPage JSON-LD — every festival page should answer its basic questions`); continue; }

  const hasSchedule = /id="schedule-h"/.test(html);
  const hasStages = /id="stages-h"/.test(html);
  const isCommunity = text.includes(COMMUNITY_NOTE);

  // The rule is about the PAGE, not only its structured data. Sweeping the
  // rendered text as well means a publisher-state claim in ordinary prose — a
  // schedule note, a caption — cannot pass by living outside an answer. That is
  // exactly where the two community-source claims hid.
  const pageClaim = BANNED_PUBLISHER_CLAIMS.find(b => text.toLowerCase().includes(b));
  if (pageClaim) fail(`${id}: page text infers publisher state — "${pageClaim}"`);
  else ok();

  for (const q of faq.mainEntity || []) {
    const question = q.name;
    const answer = q.acceptedAnswer?.text || '';

    if (!text.includes(question)) fail(`${id}: question is in JSON-LD but NOT visible on the page — "${question}"`);
    else ok();

    if (!text.includes(answer)) fail(`${id}: answer is in JSON-LD but NOT visible on the page — "${answer.slice(0, 70)}…"`);
    else ok();

    if (/stage/i.test(question)) {
      if (!hasStages) fail(`${id}: answers a stage question with no rendered stage list`);
      else ok();
    }
    // Our own data absence is not evidence about the PUBLISHER. An answer may
    // report what Plursky has; it may never report what the festival has or has
    // not done, unless explicit source state backs the stronger words.
    const inferred = BANNED_PUBLISHER_CLAIMS.find(b => answer.toLowerCase().includes(b));
    if (inferred) fail(`${id}: answer infers publisher state from our own data absence — "${inferred}"`);
    else ok();

    // Likewise a rendered list proves a list, not an app capability.
    if (/stage/i.test(question) && /plursky app/i.test(answer)) {
      fail(`${id}: stage answer claims an app capability this page does not show`);
    } else ok();

    if (/set times/i.test(question)) {
      if (/^Yes\./.test(answer)) {
        if (!hasSchedule) fail(`${id}: claims set times are published with no rendered schedule grid`);
        else ok();
        // A community-sourced answer may say where OUR times came from. It may
        // not go on to characterise the publisher's own grid.
        if (isCommunity) {
          if (!answer.endsWith(COMMUNITY_TAIL)) {
            fail(`${id}: the community-sourced answer must stop at its own provenance — got "…${answer.slice(-80)}"`);
          } else { ok(); communitySeen++; }
        } else if (/community sources/i.test(answer)) {
          // The reverse drift: the schedule note went official and an answer
          // kept the old provenance (III Points, 2026-10-07).
          fail(`${id}: the schedule is not community-sourced, but the set-times answer says "community sources"`);
        } else ok();
      } else {
        if (hasSchedule) fail(`${id}: gives the no-ingested-times answer while rendering a schedule grid`);
        else ok();
        if (!answer.startsWith(NO_TIMES_HEAD) || !answer.endsWith(NO_TIMES_TAIL)) {
          fail(`${id}: the no-ingested-times answer must stay neutral — got "${answer.slice(0, 90)}…"`);
        } else { ok(); neutralSeen++; }
      }
    }

    // A stated act count must equal the one the lineup section prints.
    // f56: the count is of billing lines, so it reads "acts", never "artists".
    if (/^\d+ artists (?:are|is) announced/.test(answer)) fail(`${id}: answer counts billing lines as artists`);
    const stated = /^(\d+) (?:acts?|billed sets?) (?:are|is) (?:announced|in the published)/.exec(answer);
    const printed = /(\d+) (?:acts?|billed sets?) announced\./.exec(text);
    if (stated) {
      countSeen++;
      if (!printed || printed[1] !== stated[1]) {
        fail(`${id}: answer says ${stated[1]} acts, page prints ${printed ? printed[1] : 'no count'}`);
      } else ok();
    }
  }
}

// Positive control for the neutrality rule. If NO page exercises the
// no-ingested-times branch, the banned-phrase sweep above passed only because
// that branch never ran — and an unexercised rule reads exactly like a
// satisfied one. This is the dead-control failure mode, so it gets an
// assertion rather than trust.
if (!countSeen) fail("no FAQ answer stated an act count: the count check never ran (wording drift?)"); else ok();
if (!neutralSeen) {
  fail('no page exercised the neutral no-ingested-times branch — the neutrality rule is UNPROVEN, not satisfied');
} else ok();

// Same control for the community-sourced branch: if no page reaches it, the
// source-bound above passed only because it never ran.
if (!communitySeen) {
  fail('no page exercised the community-sourced branch — its source-bound is UNPROVEN, not satisfied');
} else ok();

// The by-day answer and the search description name acts. Each must sit in the
// page's own lineup list, under the day the answer files it on.
const lineupRows = (html) => {
  const at = html.indexOf('id="lineup-h"'), end = html.indexOf('</section>', at), rows = new Map();
  for (const m of html.slice(at, end).matchAll(/<li>([\s\S]*?)<\/li>/g)) {
    // A b2b row prints its billing, then its performers, then its slots: the
    // billing is the name and the last span is the slots.
    const parts = m[1].split('<span class="slots">');
    rows.set(visibleText(parts[0]), parts.length > 1 ? visibleText(parts[parts.length - 1]) : '');
  }
  return rows;
};
// "Nikita, The Wicked" is one act: a comma splits two names only when the
// joined text is not itself a row.
const splitActs = (text, rows) => text.split(', ').reduce((out, n) => {
  const joined = out.length ? `${out[out.length - 1]}, ${n}` : '';
  if (joined && rows.has(joined)) out[out.length - 1] = joined; else out.push(n);
  return out;
}, []);
const dayFaults = (html) => {
  const out = [], rows = lineupRows(html);
  const slotsOf = (name) => rows.get(name);
  const day = (ldBlocks(html).find(d => d['@type'] === 'FAQPage')?.mainEntity || []).find(q => / lineup by day\?$/.test(q.name));
  const total = rows.size;
  for (const m of (day?.acceptedAnswer.text || '').matchAll(/([A-Z][a-z]+day), ([A-Z][a-z]{2})[a-z]* (\d+)(?: \(early entry\))?: ([\s\S]*?)\.(?= [A-Z][a-z]+day, [A-Z][a-z]+ \d+|$)/g)) {
    const label = `${m[1].slice(0, 3)}, ${m[2]} ${m[3]}`, more = / and (\d+) more$/.exec(m[4]);
    const on = [...rows].filter(([, s]) => s.includes(label) && !/\d/.test(s[s.indexOf(label) + label.length] || '')).length;
    const names = splitActs(more ? m[4].slice(0, more.index) : m[4].replace(/ and ([^,]*)$/, ', $1'), rows);
    if (more && names.length + +more[1] !== on) out.push(`${label}: answer counts ${names.length + +more[1]} acts, the list has ${on}`);
    if (more) for (const n of names) if (!(slotsOf(n) || '').includes(label)) out.push(`${label}: ${n} is not on that day in the lineup list`);
  }
  const desc = decode((/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '');
  const d = / lineup(?: by day(?: and stage)?)?: ([\s\S]*?) and (\d+) more at /.exec(desc);
  if (d) {
    const names = splitActs(d[1], rows);
    for (const n of names) if (slotsOf(n) === undefined) out.push(`description names ${n}, who is not in the lineup list`);
    if (names.length + +d[2] !== total) out.push(`description counts ${names.length + +d[2]} acts, the list has ${total}`);
  }
  if (d && desc.length > 160) out.push(`description is ${desc.length} characters`);
  return { out, day: !!day, desc: !!d };
};
// "First and last sets at <edition>": an answer about an earlier year names that
// year, links its page, and gives the first start its own timetable has.
let ownSpans = 0;
const spanFaults = (id, html) => {
  const q = (ldBlocks(html).find(d => d['@type'] === 'FAQPage')?.mainEntity || []).find(x => /first and last sets at /.test(x.name));
  if (!q) return null;
  const out = [], was = /<a href="\/past\/([^/"]+)\/">See the [^<]* set times<\/a>/.exec(html), about = was ? was[1] : id;
  const file = join(ROOT, 'data/historical/editions', `${about}.json`);
  if (was) {
    if (!existsSync(join(ROOT, 'past', about, 'index.html'))) out.push(`links /past/${about}/, which does not exist`);
    if (/id="schedule-h"/.test(html)) out.push('answers with an earlier year while showing its own set times');
    if (!/may run different hours\.$/.test(q.acceptedAnswer.text)) out.push('gives an earlier year\'s hours without saying this year may differ');
  }
  // This year's hours must be the ones in the timetable printed on the page.
  if (!was) {
    const say = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
    const days = html.split(/(?=<details class="fold day"|<section )/).filter(d => /data-ymd="/.test(d.slice(0, 80)) || /^<section [^>]*data-ymd/.test(d));
    const want = days.map(d => {
      const sets = [...d.matchAll(/<time datetime="([^"]+)">(\d\d:\d\d) – (\d\d:\d\d)<\/time>/g)].map(m => ({ at: m[1], from: m[2], to: m[3] }));
      const first = sets.reduce((a, b) => (b.at < a.at ? b : a), sets[0]);
      // Minutes past the first start puts ends after midnight last.
      const mins = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; }, past = t => (mins(t) - mins(first.from) + 1440) % 1440;
      const last = sets.reduce((a, b) => (past(b.to) > past(a.to) ? b : a), sets[0]);
      return `${say(first.from)} to ${say(last.to)}`;
    });
    const got = q.acceptedAnswer.text.replace(/\.$/, '').split('; ').map(x => x.replace(/^.*\d, /, ''));
    if (want.length) { ownSpans++; if (want.join('; ') !== got.join('; ')) out.push(`hours say ${got.join('; ')}, the page's timetable says ${want.join('; ')}`); }
  }
  if (was && existsSync(file)) {
    const ed = JSON.parse(readFileSync(file, 'utf8')), roll = ed.rolloverHour ?? 6, mins = t => { const [h, m] = t.split(':').map(Number); return (h < roll ? h + 24 : h) * 60 + m; };
    if (!q.name.includes(ed.name)) out.push(`question does not name ${ed.name}`);
    const first = ed.sets.filter(x => x.day === ed.days[0].day && x.start).map(x => x.start).sort((a, b) => mins(a) - mins(b))[0];
    const [h, m] = first.split(':').map(Number), said = `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'} to `;
    if (!q.acceptedAnswer.text.split(';')[0].includes(`, ${said}`)) out.push(`first day should start ${said.slice(0, -4)}`);
  }
  return out;
};
let spans = 0;
for (const id of pages) {
  const html = readFileSync(join(F_DIR, id, 'index.html'), 'utf8'), out = spanFaults(id, html);
  if (!out) continue;
  if (!out.length) ok();
  for (const f of out) fail(`${id}: ${f}`);
  if (!spans++ && !spanFaults(id, html.replace(/(First set to last, local time: [A-Z][a-z]+ \d+, )\d+:\d\d/g, '$111:11')).length) fail('MUTATION SURVIVED: a wrong first set time');
}
if (ownSpans < 3) fail(`only ${ownSpans} pages had their own timetable to check the hours against`);
if (!spans) fail('no page answers when its first and last sets are: that check never ran');
let dayPages = 0, descPages = 0, sample = null;
for (const id of pages) {
  const html = readFileSync(join(F_DIR, id, 'index.html'), 'utf8'), { out, day, desc } = dayFaults(html);
  dayPages += day; descPages += desc;
  if (day && desc && !sample) sample = html;
  for (const f of out) fail(`${id}: ${f}`);
  if (!out.length) ok();
}
if (!sample) fail('no page carries both a by-day answer and a description that names acts: that check never ran');
else {
  const swap = sample.replace(/(lineup by day\?",\s*"acceptedAnswer":\s*\{\s*"@type":\s*"Answer",\s*"text":\s*"[^:]*: )[^,]*/, '$1Nobody Real');
  const wrong = sample.replace(/(name="description" content="[^"]*?: )[^,]*/, '$1Nobody Real');
  for (const [what, m] of [['an act filed on the wrong day', swap], ['a description naming an absent act', wrong]]) {
    if (m === sample || !dayFaults(m).out.length) fail(`MUTATION SURVIVED: ${what}`); else ok();
  }
}

if (failed) {
  console.log(`\n  ${failed}/${checks} checks FAILED — structured data claims something the page does not show.`);
  process.exit(1);
}
console.log(`  ✓ festival FAQ: ${checks} checks across ${pages.length} pages — every question and answer is visible, and every claim is backed by rendered content`);
