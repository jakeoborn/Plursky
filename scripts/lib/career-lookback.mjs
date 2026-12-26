// The career look-back on /artists/<key>/: when and where an act played each
// year, and how that moved. Pure functions over careers.json rows, shared by
// gen-artist-pages.mjs (which renders it) and test-career-lookback.mjs (which
// holds every claim to the rows it names).
//
// careers billing row: [id, festIdx, date, stage, start, end, setTag, role,
//   closing, mainStage, partners, published, openEnd, liveId, date2?,
//   bill?] (bill: when the act's shared bill started, 0 where published times differ)
//
// Rules:
//   - Only timed rows feed a time, a shift or the chart. An untimed billing
//     is listed with what is known (its bill's start, that published times
//     differ, or "time TBA") and never compared.
//   - A start before 08:00 belongs to the night before (the festival day it
//     is billed on), so 1:00 AM reads as later than 11:00 PM.
//   - "Main stage" only where the row carries a sourced ruling (r[9] true).
//     "Closed the stage" is the registry's closing flag (the last start on
//     that stage that night), never inferred here.
//   - Nothing says headliner, biggest, debut or first ever: every first or
//     latest is "in Plursky's records".

export const ROLLOVER_HOUR = 8;

// Minutes on the festival night: 13:00 is 780, 01:30 is 1530.
export function nightMinutes(t) {
  if (!t || !/^\d{1,2}:\d{2}$/.test(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return (h < ROLLOVER_HOUR ? h + 24 : h) * 60 + m;
}

export const clock = t => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};
// A night-minute value back to a clock label ("1:30 AM").
export const clockOfNight = n => {
  const h = Math.floor(n / 60) % 24, m = Math.round(n % 60);
  return clock(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
};

// "2h 30m", "45m", "3h".
export function span(mins) {
  const a = Math.abs(Math.round(mins)), h = Math.floor(a / 60), m = a % 60;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}

// Stage names fold case, spacing and punctuation ("kineticFIELD" is "Kinetic
// Field"), so a restyled name is not read as a move.
export const stageFold = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(.)stage$/, '$1');

const median = xs => {
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null;
};

// rows: careers rows of one artist. festivals: careers.festivals.
// asOf: YYYY-MM-DD; rows on or after it are upcoming and never compared.
export function lookback(rows, festivals, asOf) {
  const R = rows.map(r => {
    const f = festivals[r[1]] || {};
    return { id: r[0], fest: f, brand: f.brand, year: f.year || Number(String(r[2] || '').slice(0, 4)) || null, date: r[2], stage: r[3],
      start: r[4], end: r[5], openEnd: !!r[12], closing: r[8] === true, main: r[9] === true, bill: r[15], n: nightMinutes(r[4]) };
  });
  const played = R.filter(x => x.date ? x.date < asOf : x.year && String(x.year) < asOf.slice(0, 4));
  const timed = played.filter(x => x.n != null);

  // Per year: the timed starts and their median.
  const yearsTimed = [...new Set(timed.map(x => x.year))].sort((a, b) => a - b);
  const byYear = yearsTimed.map(y => {
    const xs = timed.filter(x => x.year === y);
    return { year: y, sets: xs, median: median(xs.map(x => x.n)) };
  });

  // Per festival (brand) with two or more years played: year steps, each the
  // year's sets in date and start order, and the move from the year before
  // (last set of that year against the first of this one, timed only).
  const brands = [];
  for (const x of played) if (x.brand && !brands.includes(x.brand)) brands.push(x.brand);
  const festivalsOut = [];
  for (const br of brands) {
    const mine = played.filter(x => x.brand === br);
    const years = [...new Set(mine.map(x => x.year))].sort((a, b) => a - b);
    if (years.length < 2) continue;
    const steps = years.map(y => ({ year: y, sets: mine.filter(x => x.year === y).sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.n ?? 9e9) - (b.n ?? 9e9)) }));
    // Each year's latest timed set against the year before's: how late the
    // act played there is the slot that moved. A new stage only when the two
    // years share no stage at all.
    const latest = st => st.sets.filter(x => x.n != null).reduce((m, x) => (!m || x.n > m.n ? x : m), null);
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1], b = steps[i], from = latest(a), to = latest(b);
      const move = {};
      if (from && to) {
        const d = to.n - from.n;
        Object.assign(move, { from: from.id, to: to.id, shift: d }); // minutes, later is positive
        move.text = Math.abs(d) < 15 ? 'about the same time' : `${span(d)} ${d > 0 ? 'later' : 'earlier'}`;
      }
      const sa = new Set(a.sets.map(x => stageFold(x.stage)).filter(Boolean)), sb = b.sets.map(x => stageFold(x.stage)).filter(Boolean);
      if (sa.size && sb.length && !sb.some(x => sa.has(x))) move.stageChange = true;
      // "To the main stage" only when the year before played none of this
      // year's main-flagged stages: the flag is sparse, so an unflagged
      // printing of the same stage (ULTRA MAIN STAGE, then ULTRA Main Stage) is
      // not a step up.
      const mainB = new Set(b.sets.filter(x => x.main).map(x => stageFold(x.stage)));
      if (!a.sets.some(x => x.main) && mainB.size && !a.sets.some(x => mainB.has(stageFold(x.stage)))) move.toMain = true;
      if (Object.keys(move).length) b.move = move;
    }
    festivalsOut.push({ brand: br, name: String(mine[mine.length - 1].fest.name || br).replace(/\s+\d{4}$/, ''), years, steps });
  }
  festivalsOut.sort((a, b) => b.years.length - a.years.length || a.name.localeCompare(b.name));

  // Facts, each with the row ids it reads.
  const facts = [];
  if (played.length) {
    const first = [...played].sort((a, b) => String(a.date || a.year).localeCompare(String(b.date || b.year)))[0];
    facts.push({ k: 'first', ids: [first.id], label: 'First on a lineup', value: `${first.fest.name}`, sub: "in Plursky's records" });
  }
  if (byYear.length >= 2) {
    const a = byYear[0], z = byYear[byYear.length - 1], d = z.median - a.median;
    if (Math.abs(d) >= 30) {
      facts.push({ k: 'shift', ids: [...a.sets, ...z.sets].map(x => x.id), label: 'Typical start',
        value: `${clockOfNight(a.median)} → ${clockOfNight(z.median)}`, sub: `median start, ${a.year} to ${z.year}: ${span(d)} ${d > 0 ? 'later' : 'earlier'}` });
    } else {
      facts.push({ k: 'shift', ids: [...a.sets, ...z.sets].map(x => x.id), label: 'Typical start',
        value: `${clockOfNight(z.median)}`, sub: `median start in ${z.year}, about where it was in ${a.year}` });
    }
  }
  if (timed.length) {
    const late = timed.reduce((m, x) => (x.n > m.n ? x : m));
    facts.push({ k: 'latest', ids: [late.id], label: 'Latest start', value: clock(late.start), sub: `${late.stage ? `${late.stage}, ` : ''}${late.fest.name}` });
  }
  const top = festivalsOut[0];
  if (top) facts.push({ k: 'regular', ids: top.steps.flatMap(s => s.sets.map(x => x.id)), label: 'Most years at one festival', value: `${top.name}`, sub: `${top.years.length} years: ${yearRange(top.years)}` });
  const closes = played.filter(x => x.closing);
  if (closes.length) {
    const mains = closes.filter(x => x.main).length;
    facts.push({ k: 'closing', ids: closes.map(x => x.id), label: 'Closed the stage', value: `${closes.length} time${closes.length === 1 ? '' : 's'}`,
      sub: mains ? `last set on its stage that night; ${mains === closes.length ? (mains === 1 ? 'on the main stage' : 'all on the main stage') : `${mains} on the main stage`}` : 'last set on its stage that night' });
  }

  return { played, timed, byYear, festivals: festivalsOut, facts };
}

// "2019, 2022–2025".
export function yearRange(ys) {
  const s = [...new Set(ys)].sort((a, b) => a - b), out = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j] + 1) j++;
    out.push(j > i + 1 ? `${s[i]}–${s[j]}` : j === i + 1 ? `${s[i]}, ${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.join(', ');
}

// The chart's frame: whole hours around the data, at least six hours tall.
export function chartFrame(timed) {
  if (!timed.length) return null;
  let lo = Math.floor(Math.min(...timed.map(x => x.n)) / 60) * 60, hi = Math.ceil(Math.max(...timed.map(x => x.n)) / 60) * 60;
  while (hi - lo < 360) { if (lo > 12 * 60) lo -= 60; if (hi - lo < 360) hi += 60; }
  return { lo, hi };
}

// The career map: one row per festival (brand) played in two or more years,
// then one row for the festivals played once, one column per year from the
// first played year to the last; each cell the strongest thing the rows say
// about that year. Tiers, strongest first:
//   close   closed its stage (the registry's closing flag)
//   timed   a timed set
//   billed  billed, no published time
// "Main stage" stays off the map: the flag is set only where a source rules
// it, so most main-stage sets carry none and a mark would mislead. A year the
// act was not on that festival's records is empty: it says nothing about
// whether they played.
export const MAP_TIERS = ['close', 'timed', 'billed'];
export const ONCE = '\u0000once';
export function tierOf(x) {
  return x.closing ? 'close' : x.n != null ? 'timed' : 'billed';
}
export function careerMap(L) {
  const ys = L.played.map(x => x.year).filter(Boolean);
  if (!ys.length) return null;
  const y0 = Math.min(...ys), y1 = Math.max(...ys);
  const brands = [];
  for (const x of L.played) if (x.brand && x.year && !brands.includes(x.brand)) brands.push(x.brand);
  const yearsOf = br => new Set(L.played.filter(x => x.brand === br && x.year).map(x => x.year)).size;
  const multi = brands.filter(br => yearsOf(br) >= 2), once = brands.filter(br => yearsOf(br) === 1);
  const build = (key, name, mine, extra = {}) => {
    const cells = new Map();
    for (const x of mine) {
      const c = cells.get(x.year) || { year: x.year, sets: [] };
      c.sets.push(x);
      cells.set(x.year, c);
    }
    for (const c of cells.values()) {
      c.tier = MAP_TIERS[Math.min(...c.sets.map(x => MAP_TIERS.indexOf(tierOf(x))))];
      c.sets.sort((a, b) => String(a.date).localeCompare(String(b.date)) || (a.n ?? 9e9) - (b.n ?? 9e9));
    }
    const years = [...cells.keys()].sort((a, b) => a - b);
    return { brand: key, name, first: years[0], years, cells, ...extra };
  };
  const rows = multi.map(br => {
    const mine = L.played.filter(x => x.brand === br && x.year);
    return build(br, String(mine[mine.length - 1].fest.name || br).replace(/\s+\d{4}$/, ''), mine);
  });
  // First festival first; the same first year, more years first.
  rows.sort((a, b) => a.first - b.first || b.years.length - a.years.length || a.name.localeCompare(b.name));
  if (once.length) rows.push(build(ONCE, `${once.length} more, once each`, L.played.filter(x => once.includes(x.brand) && x.year), { once: once.length }));
  return { y0, y1, rows };
}
