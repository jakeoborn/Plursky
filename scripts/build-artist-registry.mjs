#!/usr/bin/env node
// Artist registry and billing map (artist repository, M1).
//
// An INDEX over the billings we already have, never a rewrite of them: every
// live lineup row and every archived edition set maps to one or more artist
// keys with a role. Billing rows stay verbatim.
//
//   node scripts/build-artist-registry.mjs           write data/artists/{registry,billings,review,excluded}.json
//   node scripts/build-artist-registry.mjs --check   exit 1 when the files differ from a fresh build
//
// Rules, in order (each one is asserted by scripts/test-artist-registry.mjs):
//   1. excluded rows (unnamed slots, operational, activities) are ledgered with
//      their reason, never silently dropped (scripts/historical/editions.mjs);
//   2. a trailing set tag ("(Sunrise Set)", "(DJ set)", "(live)") comes off
//      identity into setTag; a parenthetical that names people, or one that is
//      not a known tag, goes to review;
//   3. b2b / b3b is one set, several performers; an unnamed partner ("????")
//      never becomes an artist;
//   4. "&" never splits (Walker & Royce is a name);
//   5. "<A> presents <B>" is project B with parent A;
//   6. "<A> x <B>" is a collab only when both sides are billed on their own
//      somewhere; otherwise review;
//   7. "+", "feat", "ft", "with", "w/" go to review;
//   8. case and accent variants are one key (the historical library's slug);
//   9. a key billed under conflicting genre families, or a very short name
//      billed across festivals of different families, goes to review: same
//      key is the default, review is a flag, never an automatic split.
// A review row still maps, to its printed act as one key ("leave separate":
// a wrong merge is worse than a split), with the reason attached.
//
// Rulings (M2) live in data/artists/overrides.json, the only hand-written file:
//   billing  a sourced reading of one printed billing: who is on it and in what
//            role (performer, b2b, cobilled, mc, guest, project with parents).
//            Its source is the page the billing was recorded from.
//   pending  a review row left as printed, with why. No claim; the billings
//            render separately until a source rules it.
//   hold     one billing row, by its id, kept out of every artist record while
//            its identity is unverified: the festival still lists the act as
//            printed, unlinked, and no artist page or career gains the set.
//            Ledgered in excluded.json as "identity-hold" with a fixed neutral
//            reason and the organizer source only; the ruling's why stays here.
//   display / notAnAct as in the spec. merge / split / project are not built:
//            an entry there throws instead of being silently ignored.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { loadRegistry } from './lib/load-registry.mjs';
import { dropReason } from './historical/editions.mjs';
import { listedEdition, filingSource, fanFilable } from './historical/build-editions.mjs';

const ROOT = process.cwd();

// Keys come from data/artist-key.js, the same function the app's photo lookup
// calls (the historical slug, after folding Ø / Æ / ¥ and the rest).
import '../data/artist-key.js';
const { foldKey, splitSetTag } = globalThis.PlurskyArtistKey;
export const keyOf = foldKey;
const OUT = `${ROOT}/data/artists`;

// ── Parsing one printed billing ───────────────────────────────────────────
// The public ledger line for a held row: neutral, no reviewer or channel.
const HOLD_REASON = 'identity unverified: listed as printed, not joined to an artist record';
const UNNAMED = /^\?+$|^(tba|special guest|surprise guest)$/i;

export function parseBilling(printed, known = null) {
  const split = splitSetTag(printed);
  const name = split.name, setTag = split.setTag;
  const review = split.paren === 'people' ? 'parenthetical names people' : split.paren ? 'parenthetical is not a known set tag' : null;
  const act = keyOf(name);
  if (review) return { act: keyOf(printed), setTag, kind: 'performer', performers: [{ key: keyOf(printed), role: 'act' }], review };
  // b2b / b3b first: one set, several performers.
  const parts = name.split(/\s+b[23]b\s+/i);
  if (parts.length > 1) {
    const named = parts.map(p => p.trim()).filter(p => p && !UNNAMED.test(p));
    return { act, setTag, kind: 'performer', performers: named.map(p => ({ key: keyOf(p), role: 'b2b' })), review: null };
  }
  if (/\s\+\s/.test(name)) return { act, setTag, kind: 'performer', performers: [{ key: act, role: 'act' }], review: '"+" billing' };
  if (/\b(feat\.?|ft\.?|with|w\/)\s/i.test(name)) return { act, setTag, kind: 'performer', performers: [{ key: act, role: 'act' }], review: 'feat / with billing' };
  const pres = name.match(/^(.*?)\s+(?:presents?|pres\.?)\s*:?\s+(.*)$/i);
  if (pres) {
    const parent = keyOf(pres[1]), project = keyOf(pres[2]);
    return { act, setTag, kind: 'project', performers: [{ key: project, role: 'project', parents: [parent], parentNames: [pres[1].trim()] }], review: null };
  }
  const x = name.match(/^(.*?)\s+[x×]\s+(.*)$/i);
  if (x) {
    const a = keyOf(splitSetTag(x[1]).name), b = keyOf(splitSetTag(x[2]).name);
    if (known && known.has(a) && known.has(b)) return { act, setTag, kind: 'collab', performers: [{ key: act, role: 'collab', parents: [a, b], parentNames: [x[1].trim(), x[2].trim()] }], review: null };
    return { act, setTag, kind: 'performer', performers: [{ key: act, role: 'act' }], review: '"x" billing whose sides are not both known acts' };
  }
  return { act, setTag, kind: 'performer', performers: [{ key: act, role: 'performer' }], review: null };
}

// ── Stage overlay (M4): data/artists/stages.json, hand-written ────────────
// Every printed stage name maps to exactly one lineage per festival brand.
// Names equal after case folding are one name ("THE GROVE" / "The Grove");
// any other pair shares a lineage only through a sourced join. mainStage is
// per edition, sourced and quoted, never inferred. --seed-stages adds each
// unmapped printed name as its own lineage (the default is separate).
const STAGES_FILE = 'data/artists/stages.json';
const foldName = n => String(n).trim().toLowerCase();
export function readStages(root = ROOT) {
  return indexStages(existsSync(`${root}/${STAGES_FILE}`) ? JSON.parse(readFileSync(`${root}/${STAGES_FILE}`, 'utf8')) : { version: 1, brands: {} });
}
export function indexStages(doc) {
  const errors = [], index = new Map(), mainByEdition = new Map();
  for (const [brand, b] of Object.entries(doc.brands || {})) for (const l of b.lineages || []) {
    if (!l.id || !l.id.startsWith(`${brand}:`)) errors.push(`lineage ${l.id} is not under ${brand}`);
    const folds = [...new Set((l.names || []).map(n => foldName(n.printed)))];
    for (const n of l.names || []) {
      const k = `${brand}|${foldName(n.printed)}`;
      if (index.has(k) && index.get(k) !== l.id) errors.push(`"${n.printed}" (${brand}) is in two lineages: ${index.get(k)}, ${l.id}`);
      index.set(k, l.id);
    }
    for (const j of l.joins || []) if (!j.why || !j.source || !j.observedAt || !j.from || !j.to) errors.push(`join in ${l.id} needs from, to, why, source and observedAt`);
    // Two distinct names in one lineage need a join that connects them.
    if (folds.length > 1) {
      const joined = new Set([folds[0]]); let grew = true;
      while (grew) { grew = false; for (const j of l.joins || []) { const a = foldName(j.from), c = foldName(j.to); if (joined.has(a) !== joined.has(c)) { joined.add(a); joined.add(c); grew = true; } } }
      const loose = folds.filter(f => !joined.has(f));
      if (loose.length) errors.push(`${l.id} merges ${loose.join(', ')} without a sourced join`);
    }
    if (l.mainStage) {
      const m = l.mainStage;
      if (!Array.isArray(m.editions) || !m.editions.length || !m.source || !m.quote || !m.observedAt) errors.push(`mainStage on ${l.id} needs editions, source, quote and observedAt`);
      for (const e of m.editions || []) { if (mainByEdition.has(e)) errors.push(`${e} has two main stages: ${mainByEdition.get(e)}, ${l.id}`); mainByEdition.set(e, l.id); }
    }
  }
  return { doc, errors, lineageOf: (brand, printed) => printed == null ? null : index.get(`${brand}|${foldName(printed)}`) || undefined, mainByEdition };
}

// ── Genre families: a review TRIGGER, never an identity rule ──────────────
function family(genre) {
  const g = String(genre || '').toLowerCase();
  if (!g || g === '—' || /^electronic$|^edm$|^dance$/.test(g)) return null;
  if (/drum|dnb|jungle/.test(g)) return 'dnb';
  if (/hardstyle|hard dance|hardcore|hard techno/.test(g)) return 'hard';
  if (/bass house/.test(g)) return 'basshouse';
  if (/dubstep|bass|riddim|trap|wave/.test(g)) return 'bass';
  if (/techno/.test(g)) return 'techno';
  if (/trance|progressive/.test(g)) return 'trance';
  if (/house|disco|garage|afro/.test(g)) return 'house';
  if (/hip.?hop|rap|r&b/.test(g)) return 'hiphop';
  if (/rock|indie|pop|folk|country|punk|soul|alt|singer|jazz|blues|latin|metal/.test(g)) return 'band';
  return null;
}

// Crossover pairs that the same act plays all the time are not a conflict:
// bass house next to bass and to house, house/techno, techno/hard, bass/hard, trance/hard, bass/dnb. A conflict is
// two families outside those pairs (klo: tech house at EDC, bass at Lost Lands).
const NEAR = new Set(['bass|basshouse', 'basshouse|house', 'house|techno', 'hard|techno', 'bass|hard', 'hard|trance', 'bass|dnb', 'techno|trance']);
export function conflicts(families) {
  const f = [...families].sort();
  for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (!NEAR.has(`${f[i]}|${f[j]}`)) return true;
  return false;
}

// "20250611072342" (UTC) → "2025-06-10" in the edition's own zone, never UTC.
export function publishedOn(ts, tz) {
  const m = /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)$/.exec(ts || '');
  if (!m || !tz) return null;
  const at = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

// The career slice (M6), loaded on demand by an artist page, never precached.
// A billing is [id, festival, date, stage, start, end, setTag, role, closing,
// mainStage, partners, publishedOn, openEnd, liveId|null, date2?].
// Every field is a billing's own (§4.4): an id per billing so every claim on
// screen traces to one, the stage, the printed start and end, closing and
// main stage exactly as the billings carry them (null = no claim), the other
// performers on that billing, and an archived set's "as published" date. The
// only derived field is shared lineups: the performers billed at the same
// festival-editions most often, two or more, ranked by count, then name.
// A pending collision (§3.4) carries its billings and nothing comparative.
export function buildCareers(registry, billings, rowById, festOf, festIx, pendingKeys) {
  const billingById = new Map(billings.map(b => [b.id, b]));
  const keysAt = new Map(), festsOf = new Map();
  for (const r of registry) for (const id of r.billings) {
    const f = billingById.get(id).festivalId;
    if (!keysAt.has(f)) keysAt.set(f, new Set()); keysAt.get(f).add(r.key);
    if (!festsOf.has(r.key)) festsOf.set(r.key, new Set()); festsOf.get(r.key).add(f);
  }
  const nameOf = new Map(registry.map(r => [r.key, r.name]));
  const fold = s => globalThis.PlurskyArtistKey.foldKey(s);
  const artists = {};
  for (const r of registry) {
    if (!r.billings.length) continue;
    const b = r.billings.map(id => {
      const x = billingById.get(id), row = rowById.get(id), bill = row.billStart || (row.timeUnconfirmed ? 0 : null);
      return [id, festOf(row), x.date, x.stage, x.start, x.end, x.setTag, x.performers.find(p => p.key === r.key)?.role || 'performer',
        x.closing, x.mainStage, x.performers.filter(p => p.key !== r.key).map(p => p.key), row.published || null, row.openEnd ? 1 : 0,
        row.source === 'live' ? id.slice(row.festivalId.length + 1) : null,
        // Then, only where there is one: a second date, and a shared bill's start (0: published schedules disagree on the time).
        ...(bill !== null ? [row.date2 || null, bill] : row.date2 ? [row.date2] : [])];
    }).sort((p, q) => String(p[2]).localeCompare(String(q[2])) || String(p[4]).localeCompare(String(q[4])) || p[0].localeCompare(q[0]));
    const out = { n: r.name, b };
    if (pendingKeys.has(r.key)) out.pending = 1;
    else {
      const same = new Set([r.key, ...r.parents, ...r.projects]), count = new Map();
      for (const f of festsOf.get(r.key) || []) for (const k of keysAt.get(f)) if (!same.has(k) && !pendingKeys.has(k)) count.set(k, (count.get(k) || 0) + 1);
      const s = [...count].filter(([, n]) => n >= 2).sort((p, q) => q[1] - p[1] || fold(nameOf.get(p[0])).localeCompare(fold(nameOf.get(q[0]))) || p[0].localeCompare(q[0])).slice(0, 5);
      if (s.length) out.s = s;
    }
    artists[r.key] = out;
  }
  // Partners and shared names resolve through artists[k].n; a partner with no
  // billing of its own (a project parent) still needs its name.
  const names = {};
  for (const a of Object.values(artists)) for (const x of a.b) for (const k of x[10]) if (!artists[k]) names[k] = nameOf.get(k) || k;
  return { version: 1, festivals: festIx, artists, names };
}

// The fan timetable a row was recorded from, or null. The same test as the
// edition filing (filingSource): a fan timetable only, never a press schedule,
// and a one-page one, since a multipart timetable (Tomorrowland 2025's two
// weekends) does not say which page each row came from. A billed-only act was
// added from a separate lineup sheet, so it was not recorded from the
// timetable either.
export function fanSourceOf(ed, s = {}) {
  return ed.provenance?.unofficial && !s.billedOnly ? filingSource(ed.provenance.source) : null;
}

// A ruling backed by an organizer page applies wherever its printing appears,
// as before. A ruling that cites only fan timetables applies only to rows
// recorded from one of those timetables: the same printing on another
// edition's page is not covered by it.
export function rulingApplies(o, r, organizerPages) {
  const cites = [].concat(o.source || []);
  if (cites.some(u => organizerPages.has(u))) return true;
  return !!r.fanSrc && cites.includes(r.fanSrc) && fanFilable(o);
}

// A hold names exactly one printed row: the id matches one row, the printed
// name is that row's, and the source is the organizer page that row was
// recorded from (a prefix check alone would accept any URL).
export function checkHolds(holds, rows) {
  for (const o of holds) {
    const hits = rows.filter(r => r.id === o.id);
    if (hits.length !== 1) throw new Error(`hold ${o.id} matches ${hits.length} billing rows, not exactly one`);
    if (o.printed !== hits[0].printed) throw new Error(`hold ${o.id}: printed ${JSON.stringify(o.printed)} is not the row's printing ${JSON.stringify(hits[0].printed)}`);
    if (!hits[0].src || o.source !== hits[0].src) throw new Error(`hold ${o.id}: source ${o.source} is not the organizer page this row was recorded from (${hits[0].src || 'none'})`);
  }
}

export function build(root = ROOT, overrides = null) {
  const { REG, DS } = loadRegistry(root);
  const ov = overrides || (existsSync(`${root}/data/artists/overrides.json`) ? JSON.parse(readFileSync(`${root}/data/artists/overrides.json`, 'utf8')) : {});
  for (const kind of ['merge', 'split', 'project']) if ((ov[kind] || []).length) throw new Error(`override kind "${kind}" is not built yet; its entries would be ignored`);
  for (const kind of ['display', 'notAnAct', 'billing', 'hold'])
    for (const o of ov[kind] || []) if (!o.why || !o.source) throw new Error(`override ${kind} ${JSON.stringify(o).slice(0, 80)} needs a why and a source`);
  for (const o of ov.pending || []) if (!o.why || !(o.key || o.printed)) throw new Error(`pending ${JSON.stringify(o).slice(0, 80)} needs a key or printed, and a why`);
  const ROLES = new Set(['performer', 'b2b', 'cobilled', 'mc', 'guest', 'project']);
  for (const o of ov.billing || []) for (const x of o.performers || []) if (!x.name || !ROLES.has(x.role)) throw new Error(`billing ${o.printed}: performer ${JSON.stringify(x)} needs a name and a role in ${[...ROLES]}`);
  const billingOv = new Map((ov.billing || []).map(o => [o.printed, o]));
  const pendingOv = new Map((ov.pending || []).map(o => [o.key ? `key:${o.key}` : o.printed, o]));
  const notAnAct = new Set((ov.notAnAct || []).map(o => keyOf(o.printed)));
  const displayOv = new Map((ov.display || []).map(o => [o.key, o.name]));
  for (const o of ov.hold || []) {
    if (!o.id) throw new Error(`hold ${JSON.stringify(o).slice(0, 80)} needs the billing row's id`);
    if (!/^https?:\/\//.test(o.source)) throw new Error(`hold ${o.id}: source must be the organizer page's URL`);
  }
  const holdIds = (ov.hold || []).map(o => o.id), dupHold = holdIds.find((id, i) => holdIds.indexOf(id) !== i);
  if (dupHold) throw new Error(`hold ${dupHold} is listed twice`);
  const holdOv = new Map((ov.hold || []).map(o => [o.id, o]));

  // Every printed row, live then archived.
  const rows = [];
  const brandOf = id => id.replace(/-20\d\d$/, '').replace(/^edc-las-vegas$/, 'edc-lv');
  for (const e of REG) {
    const cfg = e.config || {}; const fid = cfg.id || e.id; const ds = DS[fid];
    if (!ds?.artists?.length) continue;
    // "tba" is the app's placeholder bucket ("Schedule TBA"), not a stage.
    const stageName = new Map((ds.stages || []).filter(s => s.id !== 'tba').map(s => [s.id, s.name]));
    const src = (cfg.scheduleSource || cfg.lineupSource || {}).url || null;
    // A schedule published one page per day records each day's page, so a set cites the page that prints it.
    const dayUrls = cfg.scheduleSource?.dayUrls || {};
    for (const a of ds.artists) {
      const dd = cfg.dayDates?.[a.day];
      let date = dd ? new Date(Date.UTC(dd.y, dd.m, dd.d)) : null;
      if (date && a.weekend === 'W2') date = new Date(date.getTime() + 7 * 86400000);
      rows.push({ id: `${fid}:${a.id}`, source: 'live', festivalId: fid, festivalBrand: brandOf(fid), year: cfg.year || null,
        date: date ? date.toISOString().slice(0, 10) : null, day: a.day ?? null, stage: stageName.get(a.stage) || null,
        start: a.start || null, end: a.end || null, printed: a.name, genre: a.genre || null, src: dayUrls[a.day] || src, festivalName: cfg.name || fid,
        // ACL bills a "both" act once and plays it each weekend: the second
        // date, a week on, rides the directory slice (the billing stays one).
        ...(date && a.weekend === 'both' ? { date2: new Date(date.getTime() + 7 * 86400000).toISOString().slice(0, 10) } : {}),
        // Item 4: a tier read off the festival's own poster carries that poster.
        ...(a.tierSource === 'poster' && cfg.posterBilling ? { posterTier: a.tier, posterSource: cfg.posterBilling } : {}) });
    }
  }
  const H = `${root}/data/historical/editions`;
  for (const fn of readdirSync(H).filter(f => f.endsWith('.json')).sort()) {
    const ed = JSON.parse(readFileSync(`${H}/${fn}`, 'utf8'));
    // A canceled edition never ran: its printed sets are kept in the library
    // as evidence, but nobody is credited with playing it.
    if (!listedEdition(ed)) continue;
    // A live_dataset edition is a copy of a 2026 dataset the app still
    // carries: while that dataset is in the registry its rows are read above
    // as live rows, so reading the copy too would credit every set twice.
    if (ed.provenance?.extractionMethod === 'live_dataset' && DS[ed.provenance.dataset?.registryId]?.artists?.length) continue;
    const art = new Map(ed.artists.map(a => [a.id, a])), st = new Map(ed.stages.map(s => [s.id, s.name])), days = new Map((ed.days || []).map(d => [d.day, d.date]));
    // §4.5: an archived day is what the official page printed when it was
    // archived, so each set carries that capture's date, in the edition's zone.
    // An official_sources graphic carries its own publish date; a day printed
    // by several sources takes the latest.
    const published = new Map();
    for (const c of ed.provenance?.captures || []) {
      const on = c.kind === 'graphic' ? c.published : publishedOn(c.captureTimestamp || c.imageCapture, ed.timezone);
      if (on && !(published.get(c.day) > on)) published.set(c.day, on);
    }
    // An unofficial schedule is one page for every day: its date is the one
    // the source prints (an article's, a fan timetable's last edit), or the
    // day it was read when it prints none.
    if (ed.provenance?.unofficial && ed.sets.length) {
      const src = ed.provenance.source || {}, on = src.published || src.edited || ed.provenance.captures?.[0]?.fetchedAt || null;
      for (const d of ed.days || []) if (on) published.set(d.day, on);
    }
    for (const s of ed.sets) {
      const a = art.get(s.artistId);
      rows.push({ id: s.id, source: 'edition', festivalId: ed.id, festivalBrand: brandOf(ed.festivalId || ed.id), year: ed.year,
        date: days.get(s.day) || null, day: s.day ?? null, stage: st.get(s.stageId) || null,
        start: s.start || null, end: s.end || null, printed: s.billing || (a ? a.name : s.artistId), genre: null, src: ed.provenance?.official || null, fanSrc: fanSourceOf(ed, s), festivalName: ed.name || ed.id,
        published: published.get(s.day) || null, ...(s.openEnd ? { openEnd: true } : {}),
        // A shared bill's start, or a time published schedules disagree on: known, but not this act's own.
        ...(s.billStart ? { billStart: s.billStart } : {}), ...(s.timeUnconfirmed ? { timeUnconfirmed: true } : {}) });
    }
  }

  checkHolds(ov.hold || [], rows);
  // A held row counts toward nothing another act is judged by: stage labels,
  // who is billed on their own (collabs) and the closing slot.
  const counted = rows.filter(r => !holdOv.has(r.id));

  // A stage whose acts all carry one or two labels is labelled by STAGE, not by
  // artist (Ultra: Worldwide Stage 27 of 28 "Bass", UMF Radio 27 of 27 "Hard
  // Dance"), so its label says nothing about the act and never triggers review.
  const stageLabels = new Map();
  for (const r of counted) if (r.source === 'live') { const k = `${r.festivalId}|${r.stage}`; if (!stageLabels.has(k)) stageLabels.set(k, { n: 0, labels: new Set() }); const v = stageLabels.get(k); v.n++; v.labels.add(r.genre || '—'); }
  const stageLabelled = r => { const v = stageLabels.get(`${r.festivalId}|${r.stage}`); return !!v && v.n >= 10 && v.labels.size <= 2; };

  // Where each printed billing was recorded from (rulings must cite one of these).
  // A fan timetable counts: its rows were recorded from its own page. It is
  // kept apart from the organizer page (`src`), which alone can back a hold.
  const sources = new Map();
  for (const r of rows) { if (!sources.has(r.printed)) sources.set(r.printed, new Set()); for (const u of [r.src, r.fanSrc]) if (u) sources.get(r.printed).add(u); }
  const organizerPages = new Set(rows.map(r => r.src).filter(Boolean));

  // A sourced ruling replaces the parser's reading of that printing.
  const ruled = (o, printed) => {
    const split = o.setTag ? splitSetTag(printed) : null;
    const tagless = split && split.setTag === o.setTag ? split.name : o.setTag ? printed.replace(/\s*\([^()]*\)\s*$/, '') : printed;
    const project = o.performers.some(x => x.role === 'project');
    return { act: keyOf(tagless), setTag: o.setTag || null, kind: project ? 'project' : 'performer', ruled: true,
      performers: o.performers.map(x => ({ key: keyOf(x.name), role: x.role, name: x.name, ...(x.parents ? { parents: x.parents.map(keyOf), parentNames: x.parents } : {}) })), review: null };
  };

  // Keys billed on their own (for "x" collabs).
  const standalone = new Set();
  for (const r of counted) { const p = parseBilling(r.printed); if (!p.review && p.performers.length === 1 && p.performers[0].role === 'performer') standalone.add(p.performers[0].key); }

  // Closing slot: the last start on that stage-night, timed rows only. A shared
  // bill's start counts as a start (whoever opened before it did not close),
  // and a night with an unconfirmed time has no known closer.
  const nightMin = t => { const [h, m] = t.split(':').map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };
  const lastStart = new Map();
  for (const r of counted) if (r.stage && (r.start || r.billStart || r.timeUnconfirmed)) { const k = `${r.festivalId}|${r.date || r.day}|${r.stage}`; lastStart.set(k, Math.max(lastStart.get(k) ?? -1, r.timeUnconfirmed ? Infinity : nightMin(r.start || r.billStart))); }

  const stagesIx = readStages(root);
  const unmappedStages = new Set();
  const billings = [], review = [], excluded = [];
  let ruledApplied = 0; // rows a ruling actually covered, not every row sharing its printing
  const reg = new Map();
  const touch = (key, kind) => { if (!reg.has(key)) reg.set(key, { key, kind, parents: new Set(), projects: new Set(), printings: new Map(), billings: [], dates: [], families: new Set(), festivals: new Set() }); return reg.get(key); };
  for (const r of rows) {
    const held = holdOv.get(r.id);
    const drop = (held ? { category: 'identity-hold', reason: HOLD_REASON, source: held.source } : null)
      || dropReason(r.printed, r.stage || '') || (notAnAct.has(keyOf(r.printed)) ? { category: 'not-an-act', reason: 'override: not an act' } : null);
    if (drop) { excluded.push({ id: r.id, printed: r.printed, stage: r.stage, ...drop }); continue; }
    const ruling = billingOv.has(r.printed) && rulingApplies(billingOv.get(r.printed), r, organizerPages) ? billingOv.get(r.printed) : null;
    const p = ruling ? ruled(ruling, r.printed) : parseBilling(r.printed, standalone);
    // #308: a b2b whose every part is unnamed ("Special Guest b2b Special
    // Guest") names nobody. It is an unnamed slot, not a billing with no one in it.
    if (!ruling && p.performers.length === 0) { excluded.push({ id: r.id, printed: r.printed, stage: r.stage, category: 'unnamed-slot', reason: 'unnamed slot: no performer was billed' }); continue; }
    if (p.review) review.push({ id: r.id, printed: r.printed, reason: p.review });
    const k = `${r.festivalId}|${r.date || r.day}|${r.stage}`;
    if (ruling) ruledApplied++;
    billings.push({ id: r.id, source: r.source, festivalId: r.festivalId, festivalBrand: r.festivalBrand, year: r.year, date: r.date, day: r.day,
      stage: r.stage, start: r.start, end: r.end, printed: r.printed, setTag: p.setTag,
      performers: p.performers.map(({ key, role }) => ({ key, role })), act: p.act,
      closing: r.start && r.stage && lastStart.get(k) !== Infinity ? nightMin(r.start) === lastStart.get(k) : null,
      stageLineage: (() => { const l = stagesIx.lineageOf(r.festivalBrand, r.stage); if (l === undefined) unmappedStages.add(`${r.festivalBrand}|${r.stage}`); return l ?? null; })(),
      // true / false only for an edition with a sourced main-stage ruling; null means no claim.
      mainStage: r.stage == null || !stagesIx.mainByEdition.has(r.festivalId) ? null : stagesIx.mainByEdition.get(r.festivalId) === stagesIx.lineageOf(r.festivalBrand, r.stage),
      ...(p.review ? { review: p.review } : {}),
      ...(r.posterTier ? { posterTier: r.posterTier, posterSource: r.posterSource } : {}) });
    const bare = splitSetTag(r.printed), untagged = bare.setTag ? bare.name : r.printed.replace(/\s*\([^()]*\)\s*$/, '');
    for (const perf of p.performers) {
      const rec = touch(perf.key, perf.role === 'project' || (!p.ruled && p.kind === 'project') ? 'project' : p.kind === 'collab' ? 'collab' : 'performer');
      for (const par of perf.parents || []) rec.parents.add(par);
      // A parent named only inside a billing ("Bryan Kearney + John O'Callaghan
      // pres Key4050", "Brody Jenner presents Brosa") still gets a record, so it
      // can be found; the set counts on its arc as a project, never as the
      // parent billed alone.
      (perf.parentNames || []).forEach((n, i) => { const pr = touch(perf.parents[i], 'performer'); if (!pr.printings.size) pr.printings.set(n, 0); });
      // A review row is keyed by its whole printing, so it is named by it too.
      const shown = perf.name ? perf.name : p.review ? r.printed : p.performers.length > 1 ? null : untagged.replace(/^.*?\s+(?:presents?|pres\.?)\s*:?\s+/i, '');
      // b2b members are named by their own segment of the printing.
      const seg = shown ?? (untagged.split(/\s+b[23]b\s+/i).find(s => keyOf(s) === perf.key) || perf.key);
      rec.printings.set(seg, (rec.printings.get(seg) || 0) + 1);
      rec.billings.push(r.id); if (r.date) rec.dates.push(r.date);
      // A label on a b2b row is one label for several acts, so only solo rows count.
      const fam = stageLabelled(r) || p.performers.length > 1 ? null : family(r.genre); if (fam) rec.families.add(fam);
      rec.festivals.add(r.festivalBrand);
    }
  }
  // Collision triggers.
  for (const rec of reg.values()) {
    if (conflicts(rec.families)) review.push({ id: `key:${rec.key}`, printed: [...rec.printings.keys()][0], reason: `genre families conflict across festivals: ${[...rec.families].sort().join(', ')}` });
    else if (rec.key.replace(/-/g, '').length <= 3 && rec.festivals.size > 1) review.push({ id: `key:${rec.key}`, printed: [...rec.printings.keys()][0], reason: 'very short name billed at more than one festival brand' });
  }
  // Pending: left as printed, no claim, with why. Everything else in review is unruled.
  for (const row of review) { const o = pendingOv.get(row.id) || pendingOv.get(row.printed); if (o) { row.pending = true; row.why = o.why; } }
  for (const rec of reg.values()) for (const par of rec.parents) reg.get(par)?.projects.add(rec.key);
  const isMixed = s => /[a-z]/.test(s) && /[A-Z]/.test(s);
  const registry = [...reg.values()].sort((a, b) => a.key.localeCompare(b.key)).map(rec => {
    const printings = [...rec.printings.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const mixed = printings.find(([s]) => isMixed(s));
    const name = displayOv.get(rec.key) || (mixed ? mixed[0] : printings[0][0]);
    const dates = rec.dates.sort();
    // Renamed act: the record keeps the key of the old name (Chris Stussy, now
    // Chris Stassy), so pages and search can still say and find it.
    const asPrinted = globalThis.PlurskyArtistKey.printedKey;
    const was = displayOv.has(rec.key) && asPrinted(name) !== rec.key ? (printings.find(([s]) => isMixed(s) && asPrinted(s) === rec.key) || [])[0] : null;
    return { key: rec.key, name, ...(was ? { was } : {}), aliases: printings.map(([s]) => s).filter(s => s !== name), kind: rec.kind, parents: [...rec.parents].sort(), projects: [...rec.projects].sort(),
      billings: rec.billings, firstSeen: dates[0] || null, lastSeen: dates[dates.length - 1] || null, photo: null, links: [] };
  });
  // The in-app Artists directory slice (M5), loaded on demand, never
  // precached: one row per artist with a billing or a project, display name,
  // the people behind a project or collab, and its billings compactly as
  // [festival, date, stage, start, setTag, role]. Pending collisions (§3.4)
  // are flagged so the app shows their billings separately, never as one arc.
  const festIx = [], festPos = new Map();
  const festOf = r => { if (!festPos.has(r.festivalId)) { festPos.set(r.festivalId, festIx.length); festIx.push({ id: r.festivalId, brand: r.festivalBrand, name: r.festivalName, year: r.year }); } return festPos.get(r.festivalId); };
  const rowById = new Map(rows.map(r => [r.id, r]));
  const billingById = new Map(billings.map(b => [b.id, b]));
  const pendingKeys = new Set(review.filter(r => r.pending && r.id.startsWith('key:')).map(r => r.id.slice(4)));
  const nameOf = new Map(registry.map(r => [r.key, r.name]));
  const directory = {
    version: 1,
    festivals: null,
    artists: registry.filter(r => r.billings.length || r.projects.length).map(r => {
      const bs = r.billings.map(id => { const b = billingById.get(id), row = rowById.get(id); const role = b.performers.find(x => x.key === r.key)?.role || 'performer';
        // Last: the festival's own artist id for a live row (opens its artist page), null for an archived set.
        // An optional ninth field is the same set's second date (ACL's "both" weekends).
        return [festOf(row), b.date, b.stage, b.start, b.setTag, role, b.printed, row.source === 'live' ? id.slice(row.festivalId.length + 1) : null, ...(row.date2 ? [row.date2] : [])]; })
        .sort((a, b) => String(a[1]).localeCompare(String(b[1])) || String(a[3]).localeCompare(String(b[3])));
      return { k: r.key, n: r.name, ...(r.was ? { w: r.was } : {}), ...(r.parents.length ? { m: r.parents.map(k => nameOf.get(k) || k) } : {}), ...(r.projects.length ? { p: r.projects.map(k => nameOf.get(k) || k) } : {}), ...(pendingKeys.has(r.key) ? { pending: 1 } : {}), b: bs };
    }),
  };
  directory.festivals = festIx;
  const careers = buildCareers(registry, billings, rowById, festOf, festIx, pendingKeys);
  const unruled = review.filter(r => !r.pending).length;
  const stageErrors = [...stagesIx.errors, ...[...unmappedStages].map(k => `printed stage not in ${STAGES_FILE}: ${k.replace('|', ' → ')} (run --seed-stages, then join with a source)`)];
  return { registry, billings, review, excluded, directory, careers, sources, overrides: ov, stageErrors, rows,
    counts: { rows: rows.length, billings: billings.length, excluded: excluded.length, review: review.length, pending: review.length - unruled, unruled, ruled: ruledApplied, artists: registry.length } };
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === '--seed-stages') {
  // Adds every unmapped printed stage name as its own lineage, ordered by the
  // edition that printed it first. Never joins and never sets a main stage.
  const { rows } = build();
  const { doc, lineageOf } = readStages(ROOT);
  const first = new Map();
  for (const r of [...rows].sort((a, b) => (a.year || 0) - (b.year || 0) || a.festivalId.localeCompare(b.festivalId))) {
    if (r.stage == null) continue;
    const k = `${r.festivalBrand}|${foldName(r.stage)}`;
    if (!first.has(k)) first.set(k, { brand: r.festivalBrand, printed: new Map() });
    const f = first.get(k).printed; if (!f.has(r.stage)) f.set(r.stage, new Set()); f.get(r.stage).add(r.festivalId);
  }
  let added = 0;
  for (const { brand, printed } of first.values()) {
    const names = [...printed].map(([p, eds]) => ({ printed: p, editions: [...eds].sort() }));
    if (lineageOf(brand, names[0].printed) !== undefined) continue;
    const b = (doc.brands[brand] ||= { lineages: [] });
    let id = `${brand}:${keyOf(names[0].printed)}`; for (let i = 2; b.lineages.some(l => l.id === id); i++) id = `${brand}:${keyOf(names[0].printed)}-${i}`;
    b.lineages.push({ id, names, joins: [], mainStage: null }); added++;
  }
  doc.brands = Object.fromEntries(Object.entries(doc.brands).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(`${ROOT}/${STAGES_FILE}`, JSON.stringify(doc, null, 1) + '\n');
  console.log(`[stages] ${added} lineages added`);
  process.exit(0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = build();
  if (out.stageErrors.length) { console.log(`✗ stage overlay: ${out.stageErrors.length} problems`); for (const e of out.stageErrors.slice(0, 10)) console.log(`  ✗ ${e}`); process.exit(1); }
  const files = { 'registry.json': out.registry, 'billings.json': out.billings, 'review.json': out.review, 'excluded.json': out.excluded };
  // The directory slice ships to the app, so it is written compact.
  const compact = { 'directory.json': JSON.stringify(out.directory) + '\n', 'careers.json': JSON.stringify(out.careers) + '\n' };
  const text = v => JSON.stringify(v, null, 1) + '\n';
  if (process.argv[2] === '--check') {
    const drift = [...Object.entries(files).map(([f, v]) => [f, text(v)]), ...Object.entries(compact)].filter(([f, t]) => !existsSync(`${OUT}/${f}`) || readFileSync(`${OUT}/${f}`, 'utf8') !== t).map(([f]) => f);
    if (drift.length) { console.log(`✗ artist registry is stale: ${drift.join(', ')} — run: node scripts/build-artist-registry.mjs`); process.exit(1); }
    console.log(`✓ artist registry current: ${out.counts.artists} artists, ${out.counts.billings} billings, ${out.counts.review} in review, ${out.counts.excluded} excluded`);
  } else {
    mkdirSync(OUT, { recursive: true });
    for (const [f, v] of Object.entries(files)) writeFileSync(`${OUT}/${f}`, text(v));
    for (const [f, t] of Object.entries(compact)) writeFileSync(`${OUT}/${f}`, t);
    console.log(`[artists] ${out.counts.rows} rows → ${out.counts.billings} billings (${out.counts.ruled} by ruling), ${out.counts.artists} artists, ${out.counts.review} in review (${out.counts.pending} pending, ${out.counts.unruled} unruled), ${out.counts.excluded} excluded`);
    // /first/ and /birthday/ read the same careers, so they are rebuilt with them.
    execFileSync(process.execPath, [`${ROOT}/scripts/gen-saw-first.mjs`], { stdio: 'inherit' });
    execFileSync(process.execPath, [`${ROOT}/scripts/gen-birthday.mjs`], { stdio: 'inherit' });
  }
}
