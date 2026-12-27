// night-closers.mjs — which acts closed a night, read from a year's set times.
//
// Plursky holds no billing tiers, so a year's bill used to be sized only by how
// many festival years in the archive list each act. That favours DJs who play
// every dance festival, so a rock festival's poster led with them over its
// real headliners (ACL 2025 put Zeds Dead above Sabrina Carpenter). The set
// times say who closed each night, which is where a headliner plays, so the
// bill now leads with the headline slots, main stage first.
//
// A set closes a night when it is the last to start on its stage that day and
// starts within two hours of that day's last start (a stage that shuts at
// dinner is not a night's close). It is a headline slot when it also runs at
// least 1.35 times its stage's usual (median) set length, on a stage with
// changeovers (a median gap of 10 minutes or more between sets, as a band
// stage has); a set with no end time counts as 90 minutes. A DJ stage runs
// back to back, and its long sunrise set is not a headliner's, so a dance
// festival whose stages all close at sunrise keeps the archive count. A set
// that starts after midnight is an after-hours slot, not a headliner's, and a
// stage with a headline slot on fewer than half the nights (a one-off closing
// ceremony or opening party) lifts no one. Among headline slots the main
// stage's lead: the stage whose headline sets run
// longest, then the one with the longest changeover.
// A year without set times has no closers, and its bill keeps the archive
// count alone.
//
// historical.jsx _histClosers is the same rule for the app, so a tile and the
// poster it opens agree (scripts/test-fan-career.mjs checks every year).

export const CLOSE_WINDOW = 120, HEAD_RATIO = 1.35, OPEN_END = 90, CHANGEOVER = 10, MIDNIGHT = 24 * 60;

// Minutes into the festival day: before rolloverHour sorts past midnight.
export function minutesOf(t, rollover) {
  if (!/^\d{1,2}:\d{2}/.test(t || "")) return null;   // "" or a missing time is no time
  const [h, m] = t.split(":").map(Number);
  return (h < (rollover ?? 6) ? h + 24 : h) * 60 + (m || 0);
}

const median = xs => {
  const s = [...xs].sort((a, b) => a - b), i = s.length >> 1;
  return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2;
};

// artistId → { head, stage } for every act that closed a night. stage sizes a
// headline slot's stage (0 for no headline slot): the average length of that
// stage's headline slots in minutes ×100, plus its changeover (capped at 99).
// The main stage gives its headliners the longest sets, so they rank first.
// head is true only on a headline stage (see size below).
export function nightClosers(edition) {
  const out = new Map();
  const rows = [];
  for (const s of (edition && edition.sets) || []) {
    const st = minutesOf(s.start, edition.rolloverHour);
    if (st == null) continue;
    let en = s.end ? minutesOf(s.end, edition.rolloverHour) : null;
    if (en != null && en <= st) en += 1440;
    rows.push({ s, st, en });
  }
  const lastOn = new Map(), lastDay = new Map(), lens = new Map();
  for (const { s, st, en } of rows) {
    const k = `${s.day}|${s.stageId}`;
    lastOn.set(k, Math.max(lastOn.get(k) ?? -Infinity, st));
    lastDay.set(s.day, Math.max(lastDay.get(s.day) ?? -Infinity, st));
    if (en != null) {
      if (!lens.has(s.stageId)) lens.set(s.stageId, []);
      lens.get(s.stageId).push(en - st);
    }
  }
  // Gaps between one set's end and the next start on the same stage and day.
  const byStageDay = new Map(), gaps = new Map();
  for (const r of rows) {
    const k = `${r.s.day}|${r.s.stageId}`;
    if (!byStageDay.has(k)) byStageDay.set(k, []);
    byStageDay.get(k).push(r);
  }
  for (const list of byStageDay.values()) {
    list.sort((a, b) => a.st - b.st);
    for (let i = 1; i < list.length; i++) {
      if (list[i - 1].en == null) continue;
      const id = list[i].s.stageId;
      if (!gaps.has(id)) gaps.set(id, []);
      gaps.get(id).push(list[i].st - list[i - 1].en);
    }
  }
  const slots = [], headLens = new Map();
  for (const { s, st, en } of rows) {
    if (st !== lastOn.get(`${s.day}|${s.stageId}`) || st < lastDay.get(s.day) - CLOSE_WINDOW) continue;
    const usual = lens.has(s.stageId) ? median(lens.get(s.stageId)) : 0;
    const changeover = gaps.has(s.stageId) ? median(gaps.get(s.stageId)) : 0;
    const len = en != null ? en - st : OPEN_END;
    const head = st < MIDNIGHT && usual > 0 && changeover >= CHANGEOVER && len / usual >= HEAD_RATIO;
    if (head) { if (!headLens.has(s.stageId)) headLens.set(s.stageId, []); headLens.get(s.stageId).push(len); }
    slots.push({ s, head, changeover });
  }
  // A stage counts as a headline stage when it has a headline slot on at
  // least half the nights (a one-off closing ceremony or opening party in a
  // tent is not the bill's top). Then how big it is: its headline slots'
  // average length, then its changeover.
  const nights = lastDay.size;
  const size = (id, changeover) => {
    const ls = headLens.get(id) || [];
    if (ls.length * 2 < nights) return 0;
    return Math.min(9999, Math.round(ls.reduce((a, b) => a + b, 0) / ls.length)) * 100 + Math.min(99, Math.round(changeover));
  };
  for (const { s, head: slot, changeover } of slots) {
    const stage = slot ? size(s.stageId, changeover) : 0, head = stage > 0;
    const was = out.get(s.artistId) || { head: false, stage: 0 };
    out.set(s.artistId, { head: head || was.head, stage: Math.max(was.stage, stage) });
  }
  return out;
}

// Sort order shared by the tile and the poster: headline slots first, the
// biggest stage's first among them, then (a lineup-only year) headline
// slots in other years, then archive bookings, years here, name. A closer that is no headline slot (every stage of a dance
// festival shuts at sunrise) gets no lift: those years keep the archive count.
export function billOrder(x, y) {
  return (y.head - x.head) || (y.stage - x.stage) || ((y.h || 0) - (x.h || 0)) || (y.n - x.n) || (y.here - x.here) || x.name.localeCompare(y.name);
}

// A lineup-only year has no set times to read its headliners from, and sizing
// by archive bookings alone led ACL 2010 with deadmau5 over The Strokes. Its
// acts lead instead by how many years, within NEAR of its own, gave them a
// headline slot (the rule above) at any festival in Plursky, then archive
// bookings. Near years only, so a band that grew into a headliner later
// (Mumford & Sons, small at Lollapalooza 2010) doesn't lead its early bills;
// one per year, so three sister festivals in one year count once. ACL 2010
// opens deadmau5, The Strokes, The Black Keys; Lollapalooza 2010 The Strokes,
// Arcade Fire, The Black Keys; Sziget 2022 RÜFÜS DU SOL, Dua Lipa, Calvin Harris.
export const NEAR = 2;
// Every performer an edition credits for each of its acts: the act's own, plus
// any a set credits itself (build-editions.mjs settleCredits). Counting years
// and bookings reads this; the bill, its links and its order read the act.
export function creditKeys(edition) {
  const out = new Map((edition.artists || []).map(a => [a.id, [...(a.performers && a.performers.length ? a.performers : a.key ? [a.key] : [])]]));
  for (const s of edition.sets || []) for (const k of s.performers || []) if (out.has(s.artistId) && !out.get(s.artistId).includes(k)) out.get(s.artistId).push(k);
  return out;
}
const soloKey = a => (a.performers && a.performers.length ? (a.performers.length === 1 ? a.performers[0] : null) : a.key || null);
// performer key → the years it played a headline slot, newest first.
export function headYears(editions) {
  const out = new Map();
  for (const e of editions) {
    if (e.status === "canceled" || e.completeness === "lineup_only") continue;
    const closers = nightClosers(e);
    for (const a of e.artists || []) {
      const k = soloKey(a), c = closers.get(a.id);
      if (!k || !c || !c.head || notAct(a.name)) continue;
      if (!out.has(k)) out.set(k, new Set());
      out.get(k).add(e.year);
    }
  }
  return new Map([...out].map(([k, ys]) => [k, [...ys].sort((x, y) => y - x)]));
}
// How many of those years fall within NEAR of the year shown.
export const headsNear = (years, year) => (years || []).filter(y => Math.abs(y - year) <= NEAR).length;

// Programming that a schedule lists in a performer's slot but no one billed:
// a surprise slot, a ceremony, a game, a festival's own bar or area. Kept in
// the full schedule; never sized on a bill or a tile. Exact names only, so a
// real act (Bingo Players, Ceremony, Silent Servant) is never caught.
const NOT_ACTS = /^(?:(?:special |surprise )?guests?|surprise(?: set| guest| takeovers?)?|tba|tbd|opening|closing|surprise (?:tba|sunset|b2b2b)|surprise(?: guest)? \(.*\)|silent disco|special guest b2b special guest|donavan'?s yard|psychedelic friendship bingo|summerfest opening ceremonies|mke live groove(?::.*)?|the closing ritual|school of rock(?: .*)?|(?:the performer )?plug in (?:performer )?showcase)$/i;
export const notAct = name => NOT_ACTS.test(String(name || "").trim());
