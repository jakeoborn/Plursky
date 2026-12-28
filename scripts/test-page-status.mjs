#!/usr/bin/env node
// The /f/ page status chip, on real registry festivals at pinned dates.
//
// Two shapes have to come out right and they pull in opposite directions:
//   - a festival whose day split is unpublished (one dayDates bucket under a
//     two-day printed range) is "Happening now" on EVERY printed day. On main
//     at 7bbd76a III Points read "This weekend" on Oct 17, its second day;
//   - a festival that runs in blocks is NOT "Happening now" in the gap (ACL,
//     Oct 5-8; Summerfest between its three runs).
// The event days are computed here, independently of the generator, from
// dayDates and the weekend shifts.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { pageStatus, festivalToday } from './lib/festival-page-data.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { REG, eventDates, weekendShifts } = loadRegistry(ROOT);
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

const liveCfg = id => (REG.find(e => e.config.id === id) || {}).config;
// Fixtures, not live data: Countdown NYE 2026 and Dreamstate SoCal 2026 as
// they shipped before their official day splits (one TBA bucket under a
// two-day printed range). Both are now two-day festivals, so the single-bucket
// shape is kept here.
const FIXTURES = {
  'fixture:dreamstate-single-bucket': (() => {
    const c = liveCfg('dreamstate-socal-2026');
    return c && { ...c, id: 'fixture:dreamstate-single-bucket',
      dayDates: { 1: { ...c.dayDates[1], name: 'Nov 20–21', short: 'TBA' } } };
  })(),
  'fixture:countdown-single-bucket': (() => {
    const c = liveCfg('countdown-nye-2026');
    return c && { ...c, id: 'fixture:countdown-single-bucket',
      dayDates: { 1: { ...c.dayDates[1], name: 'Dec 31–Jan 1', short: 'TBA' } } };
  })(),
};
const cfgOf = id => FIXTURES[id] || liveCfg(id);
const daysOf = cfg => {
  const out = new Set();
  for (const e of Object.values(cfg.dayDates || {}))
    for (const { shift } of weekendShifts(cfg)) out.add(new Date(Date.UTC(e.y, e.m, e.d) + shift).toISOString().slice(0, 10));
  return [...out];
};
const statusAt = (status, cfg, today) => status(eventDates(cfg), daysOf(cfg), today, Object.keys(cfg.dayDates || {}).length);

// id → { date: expected }. Dates are the festival's own, read off the registry.
const CASES = {
  // Regression for #726: on Sat Dec 12 the 6-day rule read "This weekend" for
  // a Dec 18 start - that is next weekend. The rule keeps Sat/Sun 'upcoming'
  // and turns 'soon' on the Monday of festival week (a Thu-Sun start inside
  // the current week); the Wednesday-view cases below pin the same window.
  'edc-thailand-2026':     { '2026-12-12': 'upcoming', '2026-12-13': 'upcoming', '2026-12-14': 'soon', '2026-12-17': 'soon',
                             '2026-12-18': 'live', '2026-12-20': 'live', '2026-12-21': 'past' },
  'iii-points-2026':       { '2026-10-09': 'upcoming', '2026-10-15': 'soon', '2026-10-16': 'live', '2026-10-17': 'live', '2026-10-18': 'past' },
  'dreamstate-socal-2026': { '2026-11-19': 'soon', '2026-11-20': 'live', '2026-11-21': 'live', '2026-11-22': 'past' },
  'countdown-nye-2026':    { '2026-12-30': 'soon', '2026-12-31': 'live', '2027-01-01': 'live', '2027-01-02': 'past' },
  'fixture:dreamstate-single-bucket': { '2026-11-19': 'soon', '2026-11-20': 'live', '2026-11-21': 'live', '2026-11-22': 'past' },
  'fixture:countdown-single-bucket': { '2026-12-30': 'soon', '2026-12-31': 'live', '2027-01-01': 'live', '2027-01-02': 'past' },
  'acl-2026':              { '2026-10-01': 'soon', '2026-10-02': 'live', '2026-10-04': 'live', '2026-10-05': 'soon', '2026-10-07': 'soon',
                             '2026-10-08': 'soon', '2026-10-09': 'live', '2026-10-11': 'live', '2026-10-12': 'past' },
};
const run = (status) => {
  const wrong = [];
  for (const [id, byDate] of Object.entries(CASES)) {
    const cfg = cfgOf(id);
    if (!cfg) { wrong.push(`${id}: not in the registry`); continue; }
    for (const [today, want] of Object.entries(byDate)) {
      const got = statusAt(status, cfg, today);
      if (got !== want) wrong.push(`${id} on ${today}: ${got}, want ${want}`);
    }
  }
  return wrong;
};

// The fixtures are the shapes they are named for. At least two must still be
// single-bucket: III Points gets its official day split in its own PR, after
// which it is a two-day control here (its pinned dates read the same).
const dates = id => eventDates(cfgOf(id));
const single = ['iii-points-2026', 'dreamstate-socal-2026', 'countdown-nye-2026', 'fixture:dreamstate-single-bucket', 'fixture:countdown-single-bucket'].filter(id => {
  const cfg = cfgOf(id), d = cfg && dates(id);
  return cfg && Object.keys(cfg.dayDates || {}).length === 1 && d && d.end > d.start;
});
check(single.length >= 2, `at least two single-bucket festivals with a multi-day printed range (${single.join(', ') || 'none'})`);
check(daysOf(cfgOf('acl-2026')).length === 6 && dates('acl-2026').start === '2026-10-02' && dates('acl-2026').end === '2026-10-11',
  `acl-2026 runs six days inside Oct 2-11 (${daysOf(cfgOf('acl-2026')).sort().join(', ')})`);
const total = Object.values(CASES).reduce((n, c) => n + Object.keys(c).length, 0);

for (const w of run(pageStatus)) check(false, w);
checks += total - run(pageStatus).length;

// Scope: the rule changes nothing for a festival with more than one day
// bucket. Every such festival in the registry, every day from two weeks
// before its printed start to two weeks after its end, reads exactly what the
// old rule read (the old rule is this function with the single-bucket case
// off, which is main's statusOf line for line).
{
  const DAY = 86400000, iso = t => new Date(t).toISOString().slice(0, 10);
  let compared = 0, fests = 0; const diff = [];
  for (const e of REG) {
    const cfg = e.config, d = eventDates(cfg);
    if (!d || Object.keys(cfg.dayDates || {}).length === 1) continue;
    fests++;
    for (let t = Date.parse(d.start) - 14 * DAY; t <= Date.parse(d.end) + 14 * DAY; t += DAY) {
      compared++;
      const a = pageStatus(d, daysOf(cfg), iso(t), Object.keys(cfg.dayDates || {}).length);
      const b = pageStatus(d, daysOf(cfg), iso(t), 99);
      if (a !== b) diff.push(`${cfg.id} ${iso(t)}: ${b} → ${a}`);
    }
  }
  check(fests >= 10 && diff.length === 0, `multi-bucket festivals read as before on every day compared (${fests} festivals, ${compared} days, ${diff.length} differ${diff.length ? `: ${diff.slice(0, 3).join('; ')}` : ''})`);
}

// Mutations: each must get at least one pinned date wrong.
const literal = (d, days, today) => pageStatus(d, days, today, 99);              // single-bucket rule off: main's behaviour
const spanOnly = (d, days, today) => (today > d.end ? 'past' : today >= d.start ? 'live' : pageStatus(d, days, today, 1)); // live across the whole printed range
const mLiteral = run(literal), mSpan = run(spanOnly);
check(mLiteral.length > 0 && mLiteral.every(w => /iii-points|dreamstate|countdown/.test(w)), `mutation: without the single-bucket rule, second days read wrong (${mLiteral.length}: ${mLiteral[0] || 'none'})`);
check(mSpan.some(w => /acl-2026 on 2026-10-0[5-8]/.test(w)), `mutation: live across the printed range puts ACL's gap week live (${mSpan.length}: ${mSpan.find(w => /acl/.test(w)) || 'none'})`);

// The date is the venue's, and a night lasts until 6 AM there. Jackpot (Las
// Vegas) runs Dec 26-27; its last sets end at 1 AM on Dec 28.
{
  const cfg = liveCfg('jackpot-2026'), at = (iso, day = festivalToday) => statusAt(pageStatus, cfg, day(cfg, Date.parse(iso)));
  const NIGHT = [['2026-12-26T20:00:00Z', 'live'], ['2026-12-28T02:40:00Z', 'live'], ['2026-12-28T08:59:00Z', 'live'], ['2026-12-28T13:59:00Z', 'live'], ['2026-12-28T14:01:00Z', 'past']];
  for (const [iso, want] of NIGHT) check(at(iso) === want, `jackpot-2026 at ${iso}: ${at(iso)}, want ${want}`);
  const utc = (_, ms) => new Date(ms).toISOString().slice(0, 10);
  check(at('2026-12-28T02:40:00Z', utc) === 'past', 'mutation: the UTC date ends the last night early');
  check(festivalToday({ tz: 'Asia/Bangkok' }, Date.parse('2026-12-17T23:30:00Z')) === '2026-12-18', 'an Asian festival day starts on its own morning');
  check(festivalToday({}, Date.parse('2026-12-28T09:00:00Z')) === '2026-12-27', 'no time zone yet: the night still counts');
}
// The generator must ask for that date, never its own UTC one.
{
  const gen = readFileSync(join(ROOT, 'scripts/gen-festival-pages.mjs'), 'utf8');
  check(!/statusOf\([^)]*TODAY/.test(gen) && /today = festivalToday\(cfg, NOW_MS\)/.test(gen), 'gen-festival-pages reads the status on the festival\'s own date');
}

console.log(`  ${failed ? '✗' : '✓'}  page status: ${checks - failed}/${checks} checks (${total} pinned dates, ${single.length} single-bucket, 2 mutations)`);
process.exit(failed ? 1 : 0);
