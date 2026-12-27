// "Saw them first" (/first/): the acts each past festival had early, before
// they moved up the bill. Pure functions over careers.json, shared by
// gen-saw-first.mjs (which writes first/data.json) and test-saw-first.mjs
// (which holds every line to the billings it was read from).
//
// An act counts as early at an edition only when all of these hold:
//   - at most EARLY_BEFORE festivals on Plursky's records before it
//   - its set was in the first EARLY_SLOT of the stage's sets that night
//   - its first release, where known, is at most VETERAN_YEARS older. The
//     records start in 2010, so without this a DJ of 1999 looks new in 2010.
//   - it has played SINCE_MIN or more festivals since, and at least LATER_DAYS
//     later it had the last or next to last set on one of a festival's bigger
//     stages (the later set the page names)
// Set order and counts are read from timetables. Nothing here says famous,
// debut or headliner; the page says "on Plursky's records" where it counts.
import { nightMinutes, stageFold } from './career-lookback.mjs';
import { pageEligible } from './artist-pages.mjs';
import { SHORT_NAMES } from './past-pages.mjs';

export const EARLY_BEFORE = 3, EARLY_SLOT = 0.6, EARLY_STAGE_SETS = 4;
export const LATE_STAGE_SETS = 5, SINCE_MIN = 8, LATER_DAYS = 300, VETERAN_YEARS = 6;
// The later set the page names: a last set beats a next to last one on a
// somewhat better travelled stage.
const CLOSED_WEIGHT = 1.8;
const DAY = 864e5, days = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;

// Every act's festivals, and a reader for its solo sets with their place on
// the stage that night. Shared by the early finds and the climbing acts.
function stageSets(careers, asOf) {
  const F = careers.festivals, acts = Object.entries(careers.artists);
  // Every act's festivals, each at the first day it played there.
  const eds = new Map();
  for (const [k, a] of acts) {
    const m = new Map();
    for (const r of a.b) if (r[2] && r[2] < asOf) { const f = F[r[1]].id; if (!m.has(f) || m.get(f) > r[2]) m.set(f, r[2]); }
    eds.set(k, m);
  }
  // Every stage night: its start times in order, and how well travelled its
  // acts are, which ranks the stages of one festival day against each other.
  const nights = new Map(), byDay = new Map();
  for (const [k, a] of acts) for (const r of a.b) {
    const n = nightMinutes(r[4]);
    if (!r[2] || n == null || !r[3] || r[2] >= asOf) continue;
    const day = `${F[r[1]].id}|${r[2]}`, id = `${day}|${stageFold(r[3])}`;
    if (!nights.has(id)) { nights.set(id, { starts: new Set(), keys: new Set() }); byDay.set(day, [...(byDay.get(day) || []), id]); }
    const s = nights.get(id); s.starts.add(n); s.keys.add(k);
  }
  for (const s of nights.values()) {
    s.order = [...s.starts].sort((x, y) => x - y);
    s.weight = [...s.keys].reduce((t, k) => t + eds.get(k).size, 0) / s.keys.size;
  }
  for (const ids of byDay.values()) ids.sort((a, b) => nights.get(b).weight - nights.get(a).weight || a.localeCompare(b)).forEach((id, i) => { nights.get(id).big = i < Math.max(1, Math.ceil(ids.length / 2)); });
  const setsOf = a => a.b.filter(r => r[2] && r[2] < asOf && r[3] && nightMinutes(r[4]) != null && r[7] === 'performer' && !r[6]).map(r => {
    const s = nights.get(`${F[r[1]].id}|${r[2]}|${stageFold(r[3])}`);
    return { row: r, fest: F[r[1]], date: r[2], pos: s.order.indexOf(nightMinutes(r[4])) + 1, of: s.order.length, big: s.big, weight: s.weight };
  });
  return { eds, setsOf };
}

export function sawFirst(careers, facts, asOf) {
  const { eds, setsOf } = stageSets(careers, asOf);
  const finds = new Map(); // edition id -> finds
  for (const [k, a] of Object.entries(careers.artists)) {
    if (a.pending) continue;
    const mine = eds.get(k), first = facts?.artists?.[k]?.first?.[2];
    if (mine.size <= SINCE_MIN) continue;
    const sets = setsOf(a);
    for (const x of sets) {
      if (x.of < EARLY_STAGE_SETS || x.pos / x.of > EARLY_SLOT) continue;
      if (first && x.fest.year - first > VETERAN_YEARS) continue;
      const before = [...mine].filter(([id, d]) => id !== x.fest.id && d < x.date).length;
      const since = [...mine].filter(([id, d]) => id !== x.fest.id && d > x.date).length;
      if (before > EARLY_BEFORE || since < SINCE_MIN) continue;
      const score = y => y.weight * (y.pos === y.of ? CLOSED_WEIGHT : 1) * (y.fest.brand === x.fest.brand ? 1.25 : 1);
      const late = sets.filter(y => y.big && y.of >= LATE_STAGE_SETS && y.pos >= y.of - 1 && days(x.date, y.date) >= LATER_DAYS)
        .sort((p, q) => score(q) - score(p) || p.row[0].localeCompare(q.row[0]));
      if (!late.length) continue;
      const list = finds.get(x.fest.id) || [];
      const was = list.findIndex(f => f.key === k), find = { key: k, before, since, then: x, late: late[0], closed: late.find(y => y.pos === y.of) };
      if (was < 0) list.push(find); else if (x.date < list[was].then.date || (x.date === list[was].then.date && x.pos < list[was].then.pos)) list[was] = find;
      finds.set(x.fest.id, list);
    }
  }
  return finds;
}

// "Before they blew up": the finds whose early set was in the first SMALL_SLOT
// of the stage's night, no more than NEW_YEARS after a first release where one
// is known, and that later closed a bigger stage at least LATER_START minutes
// further into the night.
//   byEdition  edition id -> its finds, longest climb first
//   top        TOP_MAX acts, once each, at most TOP_PER_FESTIVAL from one festival
export const SMALL_SLOT = 1 / 3, NEW_YEARS = 4, LATER_START = 180, TOP_MAX = 24, TOP_PER_FESTIVAL = 3;
export function climbs(finds, facts) {
  const byEdition = new Map(), best = new Map();
  for (const [id, list] of finds) {
    const out = [];
    for (const f of list) {
      const { then, closed: late } = f, first = facts?.artists?.[f.key]?.first?.[2];
      if (!late) continue;
      const gap = nightMinutes(late.row[4]) - nightMinutes(then.row[4]);
      if (then.pos / then.of > SMALL_SLOT + 1e-9 || gap < LATER_START || (first && then.fest.year - first > NEW_YEARS)) continue;
      // More festivals since, an earlier slot, a later start and
      // coming back to the same festival all make a longer climb.
      const score = Math.sqrt(f.since) * (1.4 - then.pos / then.of) * (f.before === 0 ? 1.2 : 1) * (.5 + Math.min(480, gap) / 240)
        * (late.fest.brand === then.fest.brand ? 1.4 : 1);
      out.push({ ...f, late, score });
    }
    if (!out.length) continue;
    out.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
    byEdition.set(id, out);
    for (const f of out) if (!best.has(f.key) || best.get(f.key).score < f.score) best.set(f.key, f);
  }
  const per = {}, top = [...best.values()].sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1))
    .filter(f => (per[f.then.fest.brand] = (per[f.then.fest.brand] || 0) + 1) <= TOP_PER_FESTIVAL).slice(0, TOP_MAX);
  return { byEdition, top };
}

// "Catch them next": acts whose slots are getting later now. As of a day, all of:
//   - on the records for at most UP_YEARS, and no last set yet on a bigger stage
//   - UP_FESTS or more timed festivals in the last year, more than the year before
//   - on average at least UP_SLOT further down the stage's night than in the
//     two years before that
// It is a pattern, not a forecast: `odds` counts how earlier years' picks went.
export const UP_YEARS = 5, UP_FESTS = 4, UP_SLOT = 0.05, ODDS_WITHIN = 3;
// Years with a full three years after them that festivals were not shut.
export const ODDS_YEARS = [2014, 2015, 2016, 2017, 2018, 2022, 2023];
const yearsOn = (d, n) => `${+d.slice(0, 4) + n}${d.slice(4)}`;
const mean = list => list.reduce((t, s) => t + s.pos / s.of, 0) / list.length;
const festCount = list => new Set(list.map(s => s.fest.id)).size;
const closedBig = s => s.big && s.of >= LATE_STAGE_SETS && s.pos === s.of;
function climbingAt(day, acts) {
  const out = [];
  for (const { key, first, sets } of acts) {
    const past = sets.filter(s => s.date < day);
    if (!first || first < yearsOn(day, -UP_YEARS) || past.some(closedBig)) continue;
    const timed = past.filter(s => s.of >= EARLY_STAGE_SETS), y1 = yearsOn(day, -1), y2 = yearsOn(day, -2), y3 = yearsOn(day, -3);
    const now = timed.filter(s => s.date >= y1), was = timed.filter(s => s.date < y1 && s.date >= y3);
    const n = festCount(now), before = festCount(was.filter(s => s.date >= y2));
    if (!was.length || n < UP_FESTS || n <= before || mean(now) - mean(was) < UP_SLOT) continue;
    out.push({ key, now, was, n, before, score: Math.sqrt(n * (n - before)) * (mean(now) - mean(was) + .3) });
  }
  return out.sort((a, b) => b.score - a.score || (a.key < b.key ? -1 : 1));
}
// Stages are ranked by what was known on that day, so an earlier year's picks
// never lean on how its acts did later.
function actsAt(careers, day) {
  const { setsOf } = stageSets(careers, day);
  return Object.entries(careers.artists).filter(([, a]) => !a.pending).map(([key, a]) => ({ key, sets: setsOf(a), first: a.b.map(r => r[2]).filter(Boolean).sort()[0] }));
}
export const picksOn = (careers, day) => climbingAt(day, actsAt(careers, day));
export function climbing(careers, asOf) {
  const F = careers.festivals;
  const acts = actsAt(careers, asOf), by = new Map(acts.map(a => [a.key, a])), odds = [0, 0];
  for (const y of ODDS_YEARS) for (const p of picksOn(careers, `${y}-01-01`)) {
    odds[1]++;
    if (by.get(p.key).sets.some(s => s.date >= `${y}-01-01` && s.date < `${y + ODDS_WITHIN}-01-01` && closedBig(s))) odds[0]++;
  }
  const list = [];
  for (const p of climbingAt(asOf, acts)) {
    // The two sets shown: the widest step from an earlier slot to a later one.
    let pair = null;
    for (const a of p.was) for (const b of p.now) if (nightMinutes(b.row[4]) > nightMinutes(a.row[4]) && (!pair || b.pos / b.of - a.pos / a.of > pair.step + 1e-9)) pair = { a, b, step: b.pos / b.of - a.pos / a.of };
    // Where to see them: every festival still ahead, soonest first.
    const next = new Map();
    for (const r of careers.artists[p.key].b) if (r[2] ? r[2] >= asOf : F[r[1]].year > +asOf.slice(0, 4)) { const f = F[r[1]], d = r[2] || ''; if (!next.has(f.id) || d < next.get(f.id)[2]) next.set(f.id, [f.id, f.name, d]); }
    if (pair && next.size) list.push({ ...p, then: pair.a, latest: pair.b, next: [...next.values()].sort((x, y) => (x[2] || '9').localeCompare(y[2] || '9') || x[0].localeCompare(y[0])) });
  }
  return { list, odds };
}

// data/historical/climbs.json, read by the past pages and the app's Past
// Festivals: edition id -> [key, stage, start, place, sets, then the later
// festival, stage, start, place, sets].
export function climbData(careers, facts, index, asOf) {
  const { byEdition } = climbs(sawFirst(careers, facts, asOf), facts), out = {};
  for (const e of [...index.editions].sort((a, b) => a.id < b.id ? -1 : 1)) {
    const list = e.completeness !== 'lineup_only' && byEdition.get(e.id);
    if (list) out[e.id] = list.map(({ key, then: t, late: l }) => [key, t.row[3], t.row[4], t.pos, t.of, l.fest.name, l.row[3], l.row[4], l.pos, l.of]);
  }
  return out;
}

// first/data.json (first.js puts the finds in order). Editions with set times only; an edition with no finds is
// listed too, so the page can say so. Later sets are shared through `late`.
export function pageData(careers, facts, index, asOf) {
  const F = careers.festivals, finds = sawFirst(careers, facts, asOf), acts = {}, series = new Map();
  const set = s => [s.fest.name, s.row[3], s.row[4], s.pos, s.of];
  for (const e of index.editions) {
    const last = e.days?.[e.days.length - 1]?.date;
    if (e.completeness === 'lineup_only' || !last || last >= asOf) continue;
    const list = (finds.get(e.id) || []).sort((a, b) => a.key < b.key ? -1 : 1);
    if (!series.has(e.festivalId)) series.set(e.festivalId, { id: e.festivalId, name: e.festivalName, ...(SHORT_NAMES[e.festivalId] && { s: SHORT_NAMES[e.festivalId] }), eds: [] });
    series.get(e.festivalId).eds.push([e.id, e.year, list.map(f => {
      const a = acts[f.key] ||= { n: careers.artists[f.key].n, ...(pageEligible(careers.artists[f.key], careers.festivals) && { p: 1 }), late: [] };
      const l = JSON.stringify(set(f.late));
      let i = a.late.findIndex(x => JSON.stringify(x) === l);
      if (i < 0) i = a.late.push(set(f.late)) - 1;
      return [f.key, f.then.date, f.then.row[3], f.then.row[4], f.then.pos, f.then.of, f.before, f.since, i];
    })]);
  }
  const out = [...series.values()];
  for (const s of out) s.eds.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  out.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  // The page's opening list: [edition, act, later set], the first two already
  // in the data above.
  const listed = new Set(out.flatMap(s => s.eds.map(e => e[0])));
  const top = climbs(finds, facts).top.filter(f => listed.has(f.then.fest.id)).map(f => {
    const { late } = acts[f.key], l = JSON.stringify(set(f.late)), i = late.findIndex(x => JSON.stringify(x) === l);
    return [f.then.fest.id, f.key, i < 0 ? late.push(set(f.late)) - 1 : i];
  });
  const up = climbing(careers, asOf);
  const next = up.list.map(p => [p.key, careers.artists[p.key].n, pageEligible(careers.artists[p.key], F) ? 1 : 0, p.before, p.n, set(p.then), set(p.latest), p.next]);
  return { asOf, odds: up.odds, next, top, series: out, acts: Object.fromEntries(Object.entries(acts).sort(([a], [b]) => a < b ? -1 : 1)) };
}
