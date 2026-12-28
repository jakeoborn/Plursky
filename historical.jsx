// historical.jsx — Past Festivals: the public library of past editions.
//
// A read-only archive of what each festival officially printed, built by
// scripts/historical/build-editions.mjs from archived official schedules. It
// is NOT the personal Festival Archive in spotify.jsx (what YOU caught); it
// never touches saved sets, notifications, the live clock or the active
// festival. Nothing here is precached: the index and each edition load on
// demand, and the service worker's network-first own-origin cache keeps the
// ones a user has opened.
//
// Billing and stage names render exactly as printed (founder ruling), and a
// closing set printed with only a start shows no invented end. A day the
// archive cannot time (ACL 2017's Weekend 2) shows its lineup with "Time not
// confirmed", never a guessed time, under the edition's dated note.

const _HIST_BASE = "data/historical/";
const _histCache = {};

function _histFetch(path) {
  if (!_histCache[path]) {
    _histCache[path] = fetch(_HIST_BASE + path).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }).catch(e => { delete _histCache[path]; throw e; });
  }
  return _histCache[path];
}

function useHistorical(path) {
  const [res, setRes] = React.useState({ status: "loading" });
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    if (!path) { setRes({ status: "error" }); return () => { live = false; }; }
    setRes({ status: "loading" });
    _histFetch(path).then(data => { if (live) setRes({ status: "ready", data }); })
      .catch(() => { if (live) setRes({ status: "error" }); });
    return () => { live = false; };
  }, [path, attempt]);
  return [res, () => setAttempt(a => a + 1)];
}

// "Weekend 1 · Friday" → group "Weekend 1", day "Friday". A plain "Friday"
// has no group, so single-weekend festivals get one row of day tabs.
function _histDayParts(d) {
  const i = (d.label || "").lastIndexOf(" · ");
  return i < 0 ? { group: "", name: d.label || `Day ${d.day}` } : { group: d.label.slice(0, i), name: d.label.slice(i + 3) };
}

function _histDate(ymd, opts) {
  try { return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts }); } catch { return ymd; }
}

function _histDateRange(days) {
  if (!days?.length) return "";
  const a = days[0].date, b = days[days.length - 1].date;
  const md = { month: "short", day: "numeric" };
  if (a === b) return `${_histDate(a, md)}, ${a.slice(0, 4)}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${_histDate(a, md)}–${+b.slice(8)}, ${a.slice(0, 4)}`;
  return `${_histDate(a, md)} – ${_histDate(b, md)}, ${a.slice(0, 4)}`;
}

// Minutes into the festival day: a 01:30 set belongs after 23:00, not before
// noon, so anything before the edition's rolloverHour sorts past midnight.
function _histMinutes(t, rollover) {
  const [h, m] = (t || "").split(":").map(Number);
  if (isNaN(h)) return Infinity;
  return (h < (rollover ?? 6) ? h + 24 : h) * 60 + (m || 0);
}

const _histFold = s => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function _histBack(state, setState) {
  // Opened straight from a festival (its Home, or its switcher row): back
  // returns there, not to the library the user never saw.
  if (state.pastEdition && state.pastDirect && window._popNav) {
    setState(s => ({ ...s, pastEdition: null, pastDirect: false, pastBefore: null }));
    window._popNav();
  } else if (state.pastEdition) setState(s => ({ ...s, pastEdition: null, pastBefore: null }));
  else if (window._popNav) window._popNav();
  else setState(s => ({ ...s, tab: "home" }));
}

function _HistHeader({ title, sub, onBack, right }) {
  return (
    <div style={{ padding: "8px 8px 0 8px", display: "flex", alignItems: "flex-start", gap: 4 }}>
      <button onClick={onBack} aria-label="Back" style={fieldIconBtn}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
      </button>
      <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
        {sub && <div className="duo-label duo-ink3" style={{ marginBottom: 6 }}>{sub}</div>}
        <h1 className="duo-title" style={{ margin: 0, overflowWrap: "anywhere" }}>{title}</h1>
      </div>
      {right}
    </div>
  );
}

function _HistStatus({ res, retry, what }) {
  if (res.status === "loading") return <p role="status" className="duo-body-s duo-ink2" style={{ margin: "24px 20px", fontWeight: 400 }}>Loading {what}…</p>;
  return (
    <div role="status" className="duo-card" style={{ margin: "24px 16px", padding: 16, display: "grid", gap: 12 }}>
      <p className="duo-body" style={{ margin: 0, color: "var(--ink-2)" }}>Couldn't load {what}. Past festivals need a connection the first time you open them.</p>
      <FieldButton kind="secondary" onClick={retry}>Try again</FieldButton>
    </div>
  );
}

// ── Past editions of ONE festival ────────────────────────────────────
// A registry entry's id carries its own year ("coachella-2027"). Its past
// editions are the library editions of the same festival (the id without the
// year) from EARLIER years only, newest first: a 2026 look-back can never
// sit under, or be labelled as, the 2027 entry it hangs off.
// An edition that never ran (status "canceled", e.g. Nocturnal Wonderland 2024)
// is never offered: the build already leaves it out of index.json, and this
// guard keeps a stale or hand-served index from listing it either.
function _histListedEditions(index) {
  return ((index && index.editions) || []).filter(e => e.status !== "canceled");
}

function pastEditionsOf(index, configId) {
  const m = /^(.*)-(\d{4})$/.exec(configId || "");
  if (!m || !index) return [];
  const [, base, year] = m;
  return _histListedEditions(index).filter(e => e.festivalId === base && e.year < +year).sort((a, b) => b.year - a.year);
}

function usePastEditions(configId) {
  const [res, retry] = useHistorical("index.json");
  return { status: res.status, editions: res.status === "ready" ? pastEditionsOf(res.data, configId) : [], retry };
}

// The library index for callers outside this file (the festival switcher),
// or null until it loads or when it cannot: a caller then shows nothing.
function usePastEditionIndex() {
  const [res] = useHistorical("index.json");
  return res.status === "ready" ? res.data : null;
}

// The active lineup's big names that have a reviewed photo, for photo tiles.
// The top tier first; then the acts that led the most past bills in the
// library, so a lineup with no tiers yet does not open on its first names in
// the alphabet. null until the library answers, so tiles never reshuffle.
const bigNameGenre = a => /[a-z]/i.test(a.genre || "") ? a.genre : "";
// withoutPhotos: also acts with no reviewed photo, for a list nobody sees as
// tiles (the lineup playlist).
function useBigNames(n, withoutPhotos) {
  const [res] = useHistorical("index.json");
  const lineup = activeLineup();
  return React.useMemo(() => {
    if (res.status === "loading") return null;
    const led = new Map();
    for (const e of _histListedEditions(res.data)) for (const t of e.top || []) { const k = t.toLowerCase(); led.set(k, (led.get(k) || 0) + 1); }
    const seen = new Set(), score = a => led.get(a.name.toLowerCase()) || 0;
    return lineup.filter(a => {
      const k = String(a.name || "").toLowerCase();
      if (!k || seen.has(k) || (!withoutPhotos && !getPermanentArtistImage(a.name))) return false;
      seen.add(k);
      return true;
    }).sort((a, b) => (b.tier || 0) - (a.tier || 0) || score(b) - score(a)).slice(0, n);
  }, [res, lineup, n, withoutPhotos]);
}

// before: the year of the festival it was opened from, when it was opened as
// that festival's look-back. The page then never offers that year or a later
// one in its year ribbon, just as the look-back itself never does.
function openPastEdition(id, before) {
  (window._pushNav || (() => {}))({ tab: "past", pastEdition: id, pastDirect: true, pastBefore: before || null, artist: null });
}

// The one-line summary a past edition row carries: dates, then what the
// official record holds. A lineup-only edition says its times are not
// verified instead of showing an empty schedule.
// "Heineken House (both weekends) and Do Lab (Weekend 1)".
function _histMissingList(missing) {
  const parts = missing.map(m => `${m.stage} (${m.when})`);
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// Where the record was read is never on a card or in a header (Jake,
// 2026-12-27): it is one tap away, behind the edition's (i) button.
function pastEditionLine(e) {
  const n = (v, one) => `${v} ${one}${v === 1 ? "" : "s"}`;
  return e.completeness === "lineup_only"
    ? `${n(e.counts.artists, "act")} · lineup only`
    : `${n(e.counts.sets, "set")} · ${n(e.counts.stages, "stage")}${e.completeness === "selected_stages" ? " · some stages" : ""}`;
}

// What each year's card shows. A photo taken at the festival that year comes
// first; then one of the year's big names, from the reviewed photo ledger, the
// one longest unseen. A year with neither gets the app's
// own night scene, never another year's photo passed off as this one.
function pastEditionCards(editions) {
  const shown = new Map();   // photo -> the last card it was on
  // A source may print a name in capitals; the photo ledger has its own spelling.
  const named = (a, rec) => rec && rec.artist && rec.artist.toLowerCase() === a.toLowerCase() ? rec.artist : a;
  return editions.map((e, i) => {
    const acts = (e.top || []).map(a => { const rec = getPermanentArtistImage(a); return { name: named(a, rec), rec }; });
    const own = typeof festivalPhotoFor === "function" ? festivalPhotoFor(e.festivalId, e.year) : null;
    if (own && own.year === e.year) return { e, src: own.src, style: null, names: acts.map(a => a.name) };
    const last = a => shown.has(a.rec.url) ? shown.get(a.rec.url) : -1;
    const face = acts.filter(a => a.rec).sort((a, b) => last(a) - last(b))[0];
    if (!face) return { e, src: "./night-fog.webp", style: null, names: acts.map(a => a.name) };
    shown.set(face.rec.url, i);
    return { e, src: face.rec.url, style: artistFaceStyle(face.rec), face: face.name, names: [face, ...acts.filter(a => a !== face)].map(a => a.name) };
  });
}

function _PastEditionCard({ card, lead = false, before }) {
  const { e, src, style, face, names } = card;
  const [failed, setFailed] = React.useState(false);
  return (
    <button type="button" className={`vx-tile pe-card${lead ? " pe-lead" : ""}`} data-past-year={e.year} data-card-face={face || undefined}
      aria-label={`Look back: ${e.year}, ${_histDateRange(e.days)}, ${pastEditionLine(e)}${names.length ? `, with ${names.join(", ")}` : ""}`}
      onClick={() => openPastEdition(e.id, before)}>
      {!failed && <span className="vx-media" aria-hidden="true"><img src={src} alt="" loading="lazy" decoding="async" style={style || undefined} onError={() => setFailed(true)} /></span>}
      <span className="vx-text">
        <span className="pe-y">{e.year}</span>
        {names.length > 0 && <b>{lead ? names.join(" · ") : names[0]}</b>}
        <span>{lead ? `${_histShortRange(e.days)} · ${pastEditionLine(e)}` : e.completeness === "lineup_only" ? "Lineup only" : pastEditionLine(e).split(" · ")[0]}</span>
      </span>
    </button>
  );
}

// Home's "Past editions" section for the active festival. Renders nothing
// until the library answers, and nothing when this festival has no edition:
// no empty year card pretends an edition exists.
// The newest year leads, then the others three across (nothing on Today scrolls
// sideways). A long archive folds after two rows, behind a "+7" tile (W17).
const PAST_EDITIONS_GRID = 6;
function PastEditionsSection({ festivalId }) {
  const { editions } = usePastEditions(festivalId);
  const [all, setAll] = React.useState(false);
  React.useEffect(() => { setAll(false); }, [festivalId]);
  const before = +((/-(\d{4})$/.exec(festivalId || "") || [])[1]) || null;
  const cards = pastEditionCards(editions);
  if (!cards.length) return null;
  const [first, ...rest] = cards;
  const folded = !all && rest.length > PAST_EDITIONS_GRID;
  const shown = folded ? rest.slice(0, PAST_EDITIONS_GRID - 1) : rest;
  return (
    <section className="pe" aria-labelledby="past-editions-h">
      <div className="pe-h">
        <h2 id="past-editions-h" className="duo-sect">Past editions</h2>
        {rest.length > 0 && <span>{cards.length} years, back to {rest[rest.length - 1].e.year}</span>}
      </div>
      <_PastEditionCard key={first.e.id} card={first} lead before={before} />
      {rest.length > 0 && (
        <div className="vx-grid3 pe-grid" role="group" aria-label="Earlier years">
          {shown.map(c => <_PastEditionCard key={c.e.id} card={c} before={before} />)}
          {folded && (
            <button type="button" className="pe-more" data-past-more aria-expanded="false" aria-label={`Show all ${cards.length} years`} onClick={() => setAll(true)}>
              <b>+{rest.length - shown.length}</b>
              <span>{rest[rest.length - 1].e.year}–{rest[shown.length].e.year}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function PastFestivalsScreen({ state, setState }) {
  if (state.pastEdition) return <HistoricalEditionView key={state.pastEdition} state={state} setState={setState} />;
  return <_HistLibrary state={state} setState={setState} />;
}

// ── The library: the archive's cover, your festival career, and every
// festival year Plursky holds (2026-12-05) ──────────────────────────
// The same print as an edition's page (.np): a cover with the archive's own
// counts, then the user's "festival passport" (the years they were there, from
// the photo scan and the sets they marked seen), the festivals that ran this
// week in earlier years, and the whole archive as a grid of year tiles with
// search, a set-times filter and a year jump. Nothing here writes anything.

// One act across years: "Rüfüs Du Sol" and "RUFUS DU SOL" are the same key.
// A name in another script (Japanese, Cyrillic) keeps its own letters.
const _histNameKey = n => _histFold(n).replace(/[^a-z0-9]+/g, "") || _histFold(n).replace(/[\s\p{P}]+/gu, "");

function _histLiveSets() {
  try { if (typeof _DATA_SETS !== "undefined" && _DATA_SETS) return _DATA_SETS; } catch {}
  return window._DATA_SETS || {};
}

// The user's festival career, from what _histCareerSource read: one entry per
// festival year they have a photo from or marked a set seen at, newest first,
// and the acts they caught across those years. A guess the matcher was unsure
// of names no act. names: edition id → Map(artist id → printed name), for the
// editions whose files are loaded; a live festival names its acts from its
// own data set. Pure, so the tests can feed it directly.
function _fanCareer(src, { editions = [], calendar = null, dataSets = {}, names = {}, today = new Date() } = {}) {
  // A year that has not started yet is never a year you were there, however
  // early a set was marked seen.
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const lib = new Map(editions.map(e => [e.id, e]));
  const cal = new Map(((calendar && calendar.editions) || []).map(e => [e.id, e]));
  const byFestYear = new Map(editions.map(e => [`${e.festivalId}|${e.year}`, e]));
  const liveNames = {};
  const liveName = (fid, id) => {
    if (!liveNames[fid]) liveNames[fid] = new Map(((dataSets[fid] && dataSets[fid].artists) || []).map(a => [a.id, a.name]));
    return liveNames[fid].get(id) || null;
  };
  const resolved = {};
  const resolve = fid => {
    if (fid in resolved) return resolved[fid];
    let out = null;
    const e = lib.get(fid) || cal.get(fid);
    const m = /^(.*)-(\d{4})$/.exec(fid);
    if (e) out = { festivalId: e.festivalId, festivalName: e.festivalName, year: e.year, editionId: e.id, days: e.days || [], liveId: null };
    else if (m) {
      const base = m[1], year = +m[2], ds = dataSets[fid], ed = byFestYear.get(`${base}|${year}`);
      if (ed) out = { festivalId: ed.festivalId, festivalName: ed.festivalName, year, editionId: ed.id, days: ed.days || [], liveId: fid };
      else if (ds) {
        const c = ds.config || {};
        const nm = String(c.name || c.brand || "").replace(/\s+\d{4}$/, "").trim();
        const starts = Object.values(c.dayDates || {}).filter(d => d && d.y).map(d => `${d.y}-${String(d.m + 1).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`).sort();
        out = { festivalId: base, festivalName: nm || base, year, editionId: null, days: [], liveId: fid, start: starts[0] || `${year}-01-01` };
      }
    }
    const start = out && (out.start || (out.days[0] && out.days[0].date) || `${out.year}-01-01`);
    if (out && start > todayYmd) out = null;
    if (out) out.start = start;
    return (resolved[fid] = out);
  };
  const years = new Map();
  const yearOf = fid => {
    const r = resolve(fid);
    if (!r) return null;
    const key = `${r.festivalId}-${r.year}`;
    if (!years.has(key)) years.set(key, { key, ...r, photos: 0, seen: 0, acts: new Map() });
    const y = years.get(key);
    if (!y.liveId && r.liveId) y.liveId = r.liveId;
    return y;
  };
  const act = (y, name, how) => {
    if (!name) return;
    const k = _histNameKey(name);
    if (!k) return;
    const a = y.acts.get(k) || { name, photos: 0, seen: false };
    if (how === "photo") a.photos++; else a.seen = true;
    y.acts.set(k, a);
  };
  for (const m of (src && src.moments) || []) {
    const y = yearOf(m.festivalId);
    if (!y) continue;
    y.photos++;
    if (!m.artistId || m.guess) continue;
    act(y, (names[m.festivalId] && names[m.festivalId].get(m.artistId)) || liveName(m.festivalId, m.artistId), "photo");
  }
  for (const [fid, ids] of Object.entries((src && src.attended) || {})) {
    const y = yearOf(fid);
    if (!y) continue;
    for (const id of ids) { y.seen++; act(y, liveName(fid, id) || (names[fid] && names[fid].get(id)), "seen"); }
  }
  const list = [...years.values()].sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  const acts = new Map();
  for (const y of list) for (const [k, a] of y.acts) {
    const t = acts.get(k) || { name: a.name, years: [], photos: 0 };
    // Two festivals in one summer are one year, not two.
    if (!t.years.includes(y.year)) t.years.push(y.year);
    t.photos += a.photos;
    acts.set(k, t);
  }
  const top = [...acts.values()].sort((a, b) => b.years.length - a.years.length || b.photos - a.photos || a.name.localeCompare(b.name));
  const perFest = {};
  for (const y of list) (perFest[y.festivalId] = perFest[y.festivalId] || { name: y.festivalName, years: [] }).years.push(y.year);
  const home = Object.values(perFest).sort((a, b) => b.years.length - a.years.length || a.name.localeCompare(b.name))[0] || null;
  return {
    years: list,
    festivals: Object.keys(perFest).length,
    photos: list.reduce((n, y) => n + y.photos, 0),
    acts: acts.size,
    top: top.slice(0, 6),
    repeat: top.length > 0 && top[0].years.length > 1,
    // The earliest by date, not by name, when one year holds several.
    first: list.reduce((f, y) => (!f || y.start < f.start ? y : f), null),
    home: home && home.years.length > 1 ? home : null,
  };
}

// Loads what the career needs and builds it. The source is read once per
// visit; edition files load only for years with a photo matched to an act.
function _useFanCareer(editions, calendar, ready) {
  const src = React.useMemo(() => {
    try { return typeof _histCareerSource === "function" ? _histCareerSource() : null; } catch { return null; }
  }, []);
  const need = React.useMemo(() => {
    if (!ready || !src) return [];
    const yearOf = new Map(editions.map(e => [e.id, e.year]));
    // The newest 24 years, so a long career names its recent acts first.
    return [...new Set(src.moments.filter(m => m.past && m.artistId && !m.guess && yearOf.has(m.festivalId)).map(m => m.festivalId))]
      .sort((a, b) => yearOf.get(b) - yearOf.get(a) || a.localeCompare(b)).slice(0, 24);
  }, [ready, src, editions]);
  const [names, setNames] = React.useState({});
  const needKey = need.join("|");
  React.useEffect(() => {
    if (!need.length) return;
    let live = true;
    Promise.all(need.map(id => _histFetch(`editions/${id}.json`)
      .then(d => [id, new Map((d.artists || []).map(a => [a.id, a.name]))]).catch(() => null)))
      .then(rows => { if (live) setNames(Object.fromEntries(rows.filter(Boolean))); });
    return () => { live = false; };
  }, [needKey]);
  const career = React.useMemo(() => (src && ready ? _fanCareer(src, { editions, calendar, dataSets: _histLiveSets(), names }) : null), [src, ready, editions, calendar, names]);
  return { src, career };
}

// Festivals whose dates fall in this week of the year, in earlier years:
// within three days either side of today, by month and day.
function _histThisWeek(editions, today = new Date()) {
  const doy = (mo, d) => Math.round((Date.UTC(2001, mo, d) - Date.UTC(2001, 0, 1)) / 864e5);
  const t = doy(today.getMonth(), today.getDate());
  const near = ymd => { const n = doy(+ymd.slice(5, 7) - 1, +ymd.slice(8, 10)); const d = Math.abs(n - t); return Math.min(d, 365 - d) <= 3; };
  const hits = editions.filter(e => e.year < today.getFullYear() && (e.days || []).some(d => d.date && near(d.date)))
    .sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  // One year per festival first (its latest), then the earlier years, so a
  // single festival with many archived Decembers doesn't fill the row.
  const seen = new Set(), first = [], rest = [];
  for (const e of hits) { const f = e.festivalId || e.festivalName; (seen.has(f) ? rest : (seen.add(f), first)).push(e); }
  return [...first, ...rest].slice(0, 12);
}

// A tile's date: "Oct 4–13" with the year left to its section.
function _histShortRange(days) {
  return _histDateRange(days).replace(/,\s*\d{4}$/, "").replace(/,\s*\d{4}\s*–/, " –");
}

// A tile's foot line, short so the act names carry the tile: "3 days · 240
// sets" or "120 acts · lineup only". No "unofficial" label (Jake, 2026-12-11:
// "Don't say unofficial"); the source is named inside the year.
const _histTileLine = e => e.completeness === "lineup_only"
  ? `${e.counts.artists} acts · lineup only`
  : `${e.days.length} ${e.days.length === 1 ? "day" : "days"} · ${e.counts.sets} sets${e.completeness === "selected_stages" ? " · some stages" : ""}`;

// A stamp's tilt, the same for the same year every time.
function _histTilt(id) {
  let h = 0;
  for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return ((Math.abs(h) % 13) - 6) * 0.9;
}

function _HistCareer({ career, scanNative, open }) {
  const n = v => v.toLocaleString("en-US");
  if (!career || !career.years.length) {
    return (
      <section className="hist-career" data-career="empty" aria-labelledby="hist-career-h">
        <div className="np-cut"><b id="hist-career-h">Your festival career</b><span>Passport · sample</span></div>
        <div className="hist-pass-empty">
          {/* A sample passport, so an empty one shows what it becomes. Marked
              as a sample on the cut, the overprint and the caption; nothing
              in it is read from the user's photos. */}
          <div className="hist-pass-sample" aria-hidden="true">
            <div className="hist-pass-head">
              <div className="hist-pass-n">06</div>
              <p className="hist-pass-claim">festival years, 2016 to 2025</p>
            </div>
            <div className="hist-stamps">
              {[["EDC Mexico", 2019, "212 photos · 9 acts"], ["Ultra Miami", 2016, "48 photos"], ["Coachella", 2025, "130 photos · 6 acts"]].map(([f, y, c]) => (
                <div key={y} className="hist-stamp-cell">
                  <span className="hist-stamp" style={{ "--tilt": `${_histTilt(f + y)}deg` }}>
                    <span className="hist-stamp-f">{f}</span>
                    <span className="hist-stamp-y">{y}</span>
                    <span className="hist-stamp-c np-mono">{c}</span>
                  </span>
                </div>
              ))}
            </div>
            <span className="hist-pass-specimen np-mono">Sample</span>
          </div>
          <p className="np-mono hist-pass-samplecap">A sample. Yours fills in from your own photos.</p>
          <p className="np-body">Every festival you've been to, stamped here with the acts you caught. Plursky finds them in your camera roll by date and place, back to 2010, and adds the sets you mark seen.</p>
          {scanNative
            ? <button type="button" className="np-act" data-career-scan onClick={() => (window._pushNav || (() => {}))({ tab: "memories", artist: null })}><span>Scan your camera roll</span><span aria-hidden="true">→</span></button>
            : <a className="np-act" data-career-app href={typeof PLURSKY_APP_STORE_URL === "string" ? PLURSKY_APP_STORE_URL : "https://apps.apple.com/us/app/plursky-live/id6768888507"} target="_blank" rel="noopener"><span>Scan your photos in the iPhone app</span><span aria-hidden="true">→</span></a>}
        </div>
      </section>
    );
  }
  const c = career;
  const since = c.first ? c.first.year : null;
  return (
    <section className="hist-career" data-career={c.years.length} aria-labelledby="hist-career-h">
      <div className="np-cut"><b id="hist-career-h">Your festival career</b><span>{since ? `Since ${since}` : "Passport"}</span></div>
      <div className="hist-pass-head">
        <div className="hist-pass-n" aria-hidden="true">{String(c.years.length).padStart(2, "0")}</div>
        <p className="hist-pass-claim"><span className="hist-sr">{c.years.length} </span>{c.years.length === 1 ? "festival year" : "festival years"}{since && since !== c.years[0].year ? `, ${since} to ${c.years[0].year}` : ""}</p>
      </div>
      <dl className="hist-stats hist-pass-stats" data-career-stats>
        <div><dt className="np-mono">{c.festivals === 1 ? "Festival" : "Festivals"}</dt><dd>{n(c.festivals)}</dd></div>
        <div><dt className="np-mono">Photos</dt><dd>{n(c.photos)}</dd></div>
        <div><dt className="np-mono">Acts caught</dt><dd>{n(c.acts)}</dd></div>
      </dl>
      <div className="hist-stamps" role="list" aria-label="Your festival years">
        {c.years.map(y => {
          const body = (
            <>
              <span className="hist-stamp-f">{y.festivalName}</span>
              <span className="hist-stamp-y">{y.year}</span>
              <span className="hist-stamp-c np-mono">{[y.photos ? `${n(y.photos)} ${y.photos === 1 ? "photo" : "photos"}` : null, y.acts.size ? `${n(y.acts.size)} ${y.acts.size === 1 ? "act" : "acts"}` : null].filter(Boolean).join(" · ") || "Marked seen"}</span>
            </>
          );
          const label = `You were at ${y.festivalName} ${y.year}`;
          return (
            <div key={y.key} role="listitem" className="hist-stamp-cell">
              {y.editionId
                ? <button type="button" className="hist-stamp" data-career-year={y.key} aria-label={label} style={{ "--tilt": `${_histTilt(y.key)}deg` }} onClick={() => open(y.editionId)}>{body}</button>
                : <span className="hist-stamp" data-career-year={y.key} style={{ "--tilt": `${_histTilt(y.key)}deg` }}>{body}</span>}
            </div>
          );
        })}
      </div>
      {(c.top.length > 0 || c.first || c.home) && (
        <div className="hist-pass-facts">
          {c.top.length > 0 && (
            <div className="hist-pass-acts" data-career-acts>
              <div className="np-mono">{c.repeat ? "Caught across the most years" : "Caught most"}</div>
              <ol>
                {c.top.map((a, i) => (
                  <li key={a.name}><span className="np-idx">{String(i + 1).padStart(2, "0")}</span><b>{a.name}</b>
                    <span className="np-mono">{a.years.length > 1 ? [...new Set(a.years)].sort().join(" · ") : `${a.years[0]}${a.photos ? ` · ${a.photos} ${a.photos === 1 ? "photo" : "photos"}` : ""}`}</span></li>
                ))}
              </ol>
            </div>
          )}
          {c.home && <p className="hist-pass-fact"><span className="np-mono">Your home festival</span><b>{c.home.name}</b> {c.home.years.length} years</p>}
          {c.first && <p className="hist-pass-fact"><span className="np-mono">First in Plursky</span><b>{c.first.festivalName} {c.first.year}</b></p>}
        </div>
      )}
    </section>
  );
}

// The ways into plursky.com/birthday/ and /first/ ("Who did you see first?"), the latter with the years in
// the career already picked. The years ride after the #, which a browser never
// sends to a server. In the app it opens in the browser, like a festival page.
function _HistSawFirst({ editions, mine }) {
  const ids = editions.filter(e => mine.has(e.id) && e.completeness !== "lineup_only").map(e => e.id);
  const native = !!window.Capacitor?.isNativePlatform?.();
  const href = `${native ? "https://plursky.com" : ""}/first/${ids.length ? `#add=${ids.join(",")}` : ""}`;
  return (
    <section className="hist-photoonly">
      <a data-saw-first className="hist-orow" href={href} {...(native ? { target: "_blank", rel: "noopener" } : {})} style={{ textDecoration: "none" }}>
        <span><b>Who did you see first?</b><span className="np-mono">{ids.length
          ? `Artists you caught early · ${ids.length === 1 ? "your year is" : `your ${ids.length} years are`} picked`
          : "Pick your festivals, see who you caught early"}</span></span>
        <span aria-hidden="true">→</span>
      </a>
      <a data-birthday className="hist-orow" href={`${native ? "https://plursky.com" : ""}/birthday/`} {...(native ? { target: "_blank", rel: "noopener" } : {})} style={{ textDecoration: "none" }}>
        <span><b>Who played on your birthday?</b><span className="np-mono">Pick a date, see who closed the stages</span></span>
        <span aria-hidden="true">→</span>
      </a>
    </section>
  );
}

// The years someone opened or closed, kept while the app runs: Back from an
// edition returns to the list as they left it.
let _histYearsFlipped = new Set();
function _HistLibrary({ state, setState }) {
  const [res, retry] = useHistorical("index.json");
  const editions = React.useMemo(() => (res.status === "ready" ? _histListedEditions(res.data) : []), [res]);
  const listed = React.useMemo(() => new Set(editions.map(e => e.id)), [editions]);
  // A year the photo scan filed photos under whose lineup is not in the
  // library yet (EDC Las Vegas 2019, Das Energi) is named by the scan
  // calendar, fetched only when there is such a year.
  const photoYears = React.useMemo(() => [..._histMomentEditionIds()], []);
  const needCal = res.status === "ready" && photoYears.some(id => !listed.has(id));
  const [cal, setCal] = React.useState(null);
  React.useEffect(() => {
    if (!needCal) return;
    let live = true;
    _histFetch("scan-calendar.json").then(d => { if (live) setCal(d); }).catch(() => {});
    return () => { live = false; };
  }, [needCal]);
  const { career } = _useFanCareer(editions, cal, res.status === "ready");
  const photoOnly = ((cal && cal.editions) || []).filter(e => photoYears.includes(e.id) && !listed.has(e.id))
    .sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  const mine = React.useMemo(() => new Set(((career && career.years) || []).map(y => y.editionId).filter(Boolean)), [career]);

  const [q, setQ] = React.useState("");
  const [kind, setKind] = React.useState("all");
  const query = q.trim();
  const shown = editions.filter(e => (kind === "all" || (kind === "times") === (e.completeness !== "lineup_only"))
    && (!query || billedNameMatches(`${e.festivalName} ${e.name} ${e.year}`, query)));
  const years = [...new Set(shown.map(e => e.year))].sort((a, b) => b - a);
  const allYears = [...new Set(editions.map(e => e.year))].sort((a, b) => b - a);
  const festivals = new Set(editions.map(e => e.festivalId)).size;
  const timed = editions.filter(e => e.completeness !== "lineup_only").length;
  const first = allYears.length ? allYears[allYears.length - 1] : null;
  const week = React.useMemo(() => _histThisWeek(editions), [editions]);
  const scanNative = typeof onbScanAvailable === "function" && onbScanAvailable();
  const open = id => setState(s => ({ ...s, pastEdition: id }));
  // One year open at a time to start (the newest), so the archive is a short
  // page. A search opens every year it finds; the year jump opens its year.
  const [flipped, setFlipped] = React.useState(() => _histYearsFlipped);
  React.useEffect(() => { _histYearsFlipped = flipped; }, [flipped]);
  const isOpen = y => !!query || (y === allYears[0]) !== flipped.has(y);
  const toggle = y => setFlipped(s => { const n = new Set(s); if (n.has(y)) n.delete(y); else n.add(y); return n; });
  const jump = y => {
    if (!isOpen(y)) toggle(y);
    const el = document.getElementById(`hist-y-${y}`);
    if (!el) return;
    // Clear the sticky search bar, however tall it wraps on a narrow screen.
    const bar = document.querySelector(".hist-libtools");
    if (bar) el.style.scrollMarginTop = `${bar.offsetHeight + 4}px`;
    el.scrollIntoView({ block: "start" });
  };
  const barcode = typeof npBarcode === "function" ? npBarcode("plursky-archive") : undefined;
  const n = v => v.toLocaleString("en-US");
  return (
    <ScreenFrame>
      <div className="np hist-page" data-past-library>
        <div className="hist-bar">
          <button onClick={() => _histBack(state, setState)} aria-label="Back" style={fieldIconBtn}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
          </button>
          <div className="np-mono hist-bar-sub">Past schedules</div>
        </div>
        <ScrollBody style={{ position: "relative", padding: "0 0 94px" }}>
          <div className="hist-sheet">
            <div className="np-poster hist-cover hist-libcover" data-library-cover>
              <div className="np-meta">
                <div>
                  <div className="np-mono">Plursky archive</div>
                  {first && <div className="np-mono" style={{ marginTop: 2 }}>{first}–{allYears[0]}</div>}
                </div>
                {first && <div className="np-stamp" aria-hidden="true">Since<br />{first}</div>}
              </div>
              <div className="hist-titlebox">
                <h1 className="hist-fname hist-libname">Past festivals</h1>
                <p className="hist-libintro">Every lineup and set time we could find.</p>
              </div>
              {res.status === "ready" && (
                <dl className="hist-stats" data-library-stats>
                  <div><dt className="np-mono">Festival years</dt><dd>{n(editions.length)}</dd></div>
                  <div><dt className="np-mono">Festivals</dt><dd>{n(festivals)}</dd></div>
                  <div><dt className="np-mono">With set times</dt><dd>{n(timed)}</dd></div>
                </dl>
              )}
              <div className="np-foot hist-foot">
                <div className="np-barcode" aria-hidden="true" style={barcode ? { background: barcode } : undefined} />
                <div className="np-mono">■ set times · □ lineup</div>
              </div>
            </div>

            {res.status !== "ready" && <div style={{ padding: "0 20px" }}><_HistStatus res={res} retry={retry} what="past festivals" /></div>}

            {res.status === "ready" && <_HistCareer career={career} scanNative={scanNative} open={open} />}
            {res.status === "ready" && <_HistSawFirst editions={editions} mine={mine} />}

            {photoOnly.length > 0 && (
              <section data-photo-only-years className="hist-photoonly" aria-labelledby="hist-photoonly-h">
                <h2 id="hist-photoonly-h" className="np-mono">Your photos from other years · lineup not added yet</h2>
                {photoOnly.map(e => (
                  <button key={e.id} type="button" className="hist-orow" onClick={() => open(e.id)}>
                    <span><b>{e.name}</b><span className="np-mono">{_histDateRange(e.days)}</span></span>
                    <span aria-hidden="true">→</span>
                  </button>
                ))}
              </section>
            )}

            {week.length > 0 && (
              <section className="hist-week" data-this-week aria-labelledby="hist-week-h">
                <div className="hist-week-h">
                  <h2 id="hist-week-h">This week in festival history</h2>
                  <span className="np-mono">{new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" })} · ±3 days</span>
                </div>
                <div className="hist-week-row">
                  {week.map(e => (
                    <button key={e.id} type="button" className="hist-ticket" data-week-edition={e.id}
                      aria-label={`This week in ${e.year}: ${e.festivalName}`} onClick={() => open(e.id)}>
                      <_HistPhoto series={e.festivalId} year={e.year} />
                      <span className="hist-ticket-y">{e.year}</span>
                      <span className="hist-ticket-n">{e.festivalName}</span>
                      <span className="np-mono">{_histShortRange(e.days)}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {res.status === "ready" && (
              <>
                <div className="hist-tools hist-libtools">
                  <input type="search" value={q} onChange={ev => setQ(ev.target.value)} placeholder="Search festivals or years"
                    aria-label="Search past festivals" className="hist-search" />
                  <div className="hist-libfilter" role="group" aria-label="Show">
                    <_HistChip on={kind === "all"} onClick={() => setKind("all")}>All {n(editions.length)}</_HistChip>
                    <_HistChip on={kind === "times"} onClick={() => setKind("times")}>■ Set times</_HistChip>
                    <_HistChip on={kind === "lineup"} onClick={() => setKind("lineup")}>□ Lineup only</_HistChip>
                  </div>
                  {years.length > 1 && (
                    <div className="hist-jump" role="group" aria-label="Jump to a year">
                      {years.map(y => <button key={y} type="button" onClick={() => jump(y)}>{y}</button>)}
                    </div>
                  )}
                </div>
                <div className="hist-browse">
                  {shown.length > 0 && <p className="np-mono hist-browse-note">Big names: each night's main-stage closers, or for a lineup, acts headlining festivals around then, then the most-booked acts</p>}
                  {!shown.length && <p className="np-body" style={{ padding: "24px 0", color: "var(--np-ink-2)" }}>{q.trim() ? <>No festival years match “{q.trim()}”.</> : "No festival years in this filter."}</p>}
                  {years.map(y => {
                    const row = shown.filter(e => e.year === y).sort((a, b) => a.festivalName.localeCompare(b.festivalName));
                    return (
                      <section key={y} id={`hist-y-${y}`} className="hist-ysec" aria-labelledby={`hist-yh-${y}`}>
                        <div className="hist-yh">
                          <h2 id={`hist-yh-${y}`}><button type="button" data-year-toggle={y} aria-expanded={isOpen(y)} aria-controls={`hist-g-${y}`} onClick={() => toggle(y)}>{y}</button></h2>
                          <span className="np-mono">{row.length} {row.length === 1 ? "festival" : "festivals"}{y === 2020 ? " · the year most were canceled" : ""}</span>
                          <i aria-hidden="true">{isOpen(y) ? "−" : "+"}</i>
                        </div>
                        <div className="hist-grid" id={`hist-g-${y}`} hidden={!isOpen(y)}>
                          {row.map(e => {
                            const lineupOnly = e.completeness === "lineup_only";
                            return (
                              <button key={e.id} type="button" className={`hist-tile${mine.has(e.id) ? " is-mine" : ""}`} data-library-edition={e.id}
                                aria-label={`${e.festivalName} ${e.year}, ${lineupOnly ? "lineup only" : "set times"}${e.top && e.top.length ? `, with ${e.top.join(", ")}` : ""}${mine.has(e.id) ? ", you were here" : ""}`}
                                onClick={() => open(e.id)}>
                                <_HistPhoto series={e.festivalId} year={e.year} />
                                <span className="hist-tile-top np-mono"><span>{_histShortRange(e.days)}</span><i aria-hidden="true">{lineupOnly ? "□" : "■"}</i></span>
                                <span className="hist-tile-name">{e.festivalName}</span>
                                {e.top && e.top.length > 0 && (
                                  <span className="hist-tile-bill" data-tile-bill>
                                    <b>{e.top[0]}</b>
                                    {e.top.length > 1 && <span>{e.top.slice(1).join(" / ")}</span>}
                                  </span>
                                )}
                                <span className="hist-tile-line">{_histTileLine(e)}</span>
                                {mine.has(e.id) && <span className="hist-tile-mine np-mono" aria-hidden="true">You were here</span>}
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    );
                  })}
                </div>
              </>
            )}
            <PhotoCreditLink style={{ paddingTop: 20 }} />
          </div>
        </ScrollBody>
      </div>
    </ScreenFrame>
  );
}

const _HIST_METHOD = {
  structured_html: "Read from the festival's official set-times pages",
  official_lineup_html: "Read from the festival's official lineup page (its set times were never archived)",
  official_image_transcription: "Transcribed from the festival's official schedule graphics, checked block by block",
  official_sources: "From the festival's official set-times pages and schedule graphics, checked row by row",
};
// An unofficial source's kind, in the words the About sheet uses ("From …").
const _HIST_UNOFFICIAL = {
  fan_timetable: n => n, press: n => `an article on ${n}`, wikipedia: () => "Wikipedia",
  social: n => `a post on ${n}`, poster: n => `a lineup poster found on ${n}`,
  festival_site: n => `the festival's own timetable on ${n}`,
  schedule_graphic: n => `the festival's printed set times, as posted on ${n}`,
};

function _HistProvenance({ edition, onClose }) {
  const p = edition.provenance || {};
  const dayLabel = n => edition.days.find(d => d.day === n)?.label || `Day ${n}`;
  const link = { color: "var(--signal-ink)", overflowWrap: "anywhere" };
  if (p.extractionMethod === "live_dataset") {
    // The schedule the app showed while the festival was on, kept after it.
    // Say where that schedule was read, and plainly when it wasn't the
    // festival's own pages.
    const s = p.sources?.scheduleSource || {};
    let site = "";
    try { site = new URL(s.url).hostname.replace(/^www\./, ""); } catch {}
    const n = (p.unconfirmed || []).length;
    return (
      <FieldSheet title="About this schedule" onClose={onClose}>
        <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
          <p data-live-dataset-source style={{ margin: 0, color: "var(--text-2)" }}>
            This is the {edition.year} schedule Plursky showed while the festival was on, kept here now that it's over. {s.official ? "It was read from the festival's own schedule." : `It was read from ${site || "another site"}.`} Artist and stage names appear as that schedule printed them. Non-music activities are left out.{n ? ` ${n} ${n === 1 ? "set" : "sets"} with no confirmed time ${n === 1 ? "is" : "are"} left out.` : ""}
          </p>
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>Source</div>
            {s.official && s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" style={link}>{site}</a> : <div>{site}</div>}
          </div>
        </div>
      </FieldSheet>
    );
  }
  if (p.unofficial) {
    // Say where it came from, plainly, before anything else.
    const s = p.source || {}, site = (s.publisher || s.site || "").replace(/^www\./, "");
    const from = (_HIST_UNOFFICIAL[s.kind] || (n => n))(s.kind === "fan_timetable" && s.site === "clashfinder.com" ? "Clashfinder" : site);
    const day = d => d ? _histDate(d, { month: "short", day: "numeric", year: "numeric" }) : "";
    // A timetable keeps the times its source printed; a lineup has none.
    const timed = edition.sets?.length > 0;
    return (
      <FieldSheet title={timed ? "About this schedule" : "About this lineup"} onClose={onClose}>
        <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
          {timed ? (
            <p data-unofficial-source style={{ margin: 0, color: "var(--text-2)" }}>
              {s.kind === "festival_site"
                ? `From ${from}, read after the festival rather than archived at the time.`
                : s.kind === "schedule_graphic"
                  ? `Set times from ${from}, read twice and checked against each other.${s.heldOut ? ` ${s.heldOut}` : ""}`
                  : `Set times from ${from}.`} Artist names, stages and times appear as the source printed them, and non-music activities are left out.
            </p>
          ) : (
            <p data-unofficial-source style={{ margin: 0, color: "var(--text-2)" }}>
              Lineup from {from}.{s.scope === "partial" ? " It names only part of the lineup." : ""}{edition.undated ? " It prints no days, so acts are not split by day." : ""} Artist names appear as the source printed them. Set times are not shown, and non-music activities are left out.
            </p>
          )}
          {timed && p.billedWithoutTime && (() => {
            const b = p.billedWithoutTime, ls = b.lineupSource || {}, lsite = (ls.publisher || ls.site || "").replace(/^www\./, "");
            // An act whose lineup names its stage stays on that stage with no
            // time (onStage); any other is under "No set time found".
            const on = b.onStage || 0, one = b.acts === 1;
            return (
              <p data-billed-without-time style={{ margin: 0, color: "var(--text-2)" }}>
                {one ? "One act" : `${b.acts} acts`} on the lineup from {lsite || "another source"} {on && on === b.acts
                  ? `${one ? "has" : "have"} no time on that timetable, so ${one ? "it is listed on its stage" : "they are listed on their stages"} with no time.`
                  : `${one ? "is" : "are"} not on that timetable, so ${on ? `${on} ${on === 1 ? "is" : "are"} listed on ${on === 1 ? "its stage" : "their stages"} with no time and the rest are` : one ? "it is" : "they are"} listed under “No set time found”.`}
              </p>
            );
          })()}
          {(p.cancelledDays || []).map(c => (
            <p key={c.date} data-cancelled-day={c.date} style={{ margin: 0, color: "var(--text-2)" }}>
              {c.weekday}, {day(c.date)} was cancelled ({c.reason}), so the acts billed for it are left out. <a href={c.source?.url} target="_blank" rel="noopener noreferrer" style={link}>{c.source?.publisher || c.source?.site}</a>{c.source?.published ? `, ${day(c.source.published)}` : ""}
            </p>
          ))}
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>Source</div>
            <a href={s.url} target="_blank" rel="noopener noreferrer" style={link}>{s.title || site}</a>
            <div style={{ fontSize: 13, color: "var(--text-2)" }}>{[site, s.published && `published ${day(s.published)}`].filter(Boolean).join(" · ")}</div>
          </div>
          {timed && p.billedWithoutTime?.lineupSource?.url && (() => {
            const ls = p.billedWithoutTime.lineupSource, lsite = (ls.publisher || ls.site || "").replace(/^www\./, "");
            return (
              <div data-lineup-source>
                <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>Lineup source</div>
                <a href={ls.url} target="_blank" rel="noopener noreferrer" style={link}>{ls.title || lsite}</a>
                <div style={{ fontSize: 13, color: "var(--text-2)" }}>{[lsite, ls.published && `published ${day(ls.published)}`].filter(Boolean).join(" · ")}</div>
              </div>
            );
          })()}
        </div>
      </FieldSheet>
    );
  }
  return (
    <FieldSheet title="About this schedule" onClose={onClose}>
      <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
        <p style={{ margin: 0, color: "var(--text-2)" }}>
          {_HIST_METHOD[p.extractionMethod] || "From the festival's official schedule"}{p.extractionMethod === "official_sources"
            ? ". Pages are as archived by the Wayback Machine. Where the festival's own copy was not archived, its official graphic is a re-hosted copy, named below. "
            : ", as archived by the Wayback Machine. "}
          Artist and stage names appear exactly as printed{(p.captures || []).some(c => c.stagesAs) ? ", except where a source notes otherwise" : ""}. Non-music activities are left out.
        </p>
        {p.official && <div><div style={{ fontSize: 13, color: "var(--text-2)" }}>Official source</div><div style={{ overflowWrap: "anywhere" }}>{p.official.replace(/^https?:\/\//, "")}</div></div>}
        {(p.captures || []).length > 0 && (
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>{p.extractionMethod === "official_sources" ? "Sources" : "Archived captures"}</div>
            {(p.captures || []).map((c, i, all) => {
              // A day with several graphics from one post numbers them, so
              // three "Official graphic" rows can be told apart.
              const same = all.filter(x => x.kind === "graphic" && x.day === c.day);
              const nth = same.length > 1 ? ` ${same.indexOf(c) + 1} of ${same.length}` : "";
              return (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div style={{ fontWeight: 600 }}>{c.day ? dayLabel(c.day) : "All days"}</div>
                {c.archivedUrl && <a href={c.archivedUrl} target="_blank" rel="noopener noreferrer" style={link}>{c.page === "lineup" ? "Lineup page" : "Set-times page"}</a>}
                {c.imageArchivedUrl && <div><a href={c.imageArchivedUrl} target="_blank" rel="noopener noreferrer" style={link}>Schedule graphic</a></div>}
                {c.pageArchivedUrl && <div><a href={c.pageArchivedUrl} target="_blank" rel="noopener noreferrer" style={link}>Schedule page</a></div>}
                {c.kind === "graphic" && <div><a href={c.foundAt} target="_blank" rel="noopener noreferrer" style={link}>Official graphic{nth} · {c.rehostedBy}</a></div>}
                {c.stagesAs && <div style={{ fontSize: 13, color: "var(--text-2)", marginTop: 2 }}>This graphic styles its stage names {Object.keys(c.stagesAs).join(", ")}; they are shown as the festival's other days print them.</div>}
              </div>
              );
            })}
          </div>
        )}
      </div>
    </FieldSheet>
  );
}

function _HistChip({ on, onClick, children, label }) {
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={label} className="duo-chip"><span>{children}</span></button>
  );
}

// ── Your photos from this edition (2026-11-07) ──────────────────────
// Moments the library scan ("Scan past festivals" in Memories) filed under
// this edition's id. Read from the same local store Memories uses; a moment
// stamped with an edition id is never on a live festival's screens, so this
// is where it shows. The act line comes from THIS edition's printed lineup,
// and a photo the matcher could not place says so instead of guessing.
// _histEditionMoments (photo-tag.jsx) reads the moment store; this archive
// module stays read-only and never touches storage itself.

function _HistPhotoTile({ moment, actName, guess }) {
  const thumb = useMomentThumb(moment);
  return (
    <li data-edition-photo style={{ flex: "0 0 auto", width: 112 }}>
      <div style={{ width: 112, height: 112, borderRadius: 12, overflow: "hidden", background: "var(--paper-2)" }}>
        <_ThumbMedia moment={moment} thumb={thumb} />
      </div>
      <div data-edition-photo-act={actName ? (guess ? "guess" : "sure") : "none"} style={{ marginTop: 4, fontSize: 12, lineHeight: "16px", color: actName && !guess ? "var(--ink)" : "var(--text-2)", fontWeight: actName && !guess ? 600 : 400, overflowWrap: "anywhere" }}>
        {actName ? (guess ? `Maybe ${actName}` : actName) : "No act matched"}
      </div>
    </li>
  );
}

function _HistYourPhotos({ editionId, artistName }) {
  const moments = React.useMemo(() => _histEditionMoments(editionId), [editionId]);
  if (!moments.length) return null;
  return (
    <section data-edition-your-photos aria-label="Your photos" style={{ display: "grid", gap: 6 }}>
      <h2 style={{ margin: 0, fontSize: 13, lineHeight: "18px", fontWeight: 600, color: "var(--ink)" }}>
        Your photos · {moments.length}
      </h2>
      <ul style={{ listStyle: "none", margin: 0, padding: "0 0 4px", display: "flex", gap: 8, overflowX: "auto" }}>
        {moments.map(m => {
          // A past edition has no stage positions and no saved acts, so when
          // sets overlap the matcher can only offer its nearest-start guess
          // (tagAmbiguous). That guess is labelled as one, never as fact.
          const name = m.artistId ? artistName(m.artistId) : null;
          const guess = !!name && (m.tagAmbiguous || m.tagSuggested);
          return <_HistPhotoTile key={m.id} moment={m} actName={name} guess={guess} />;
        })}
      </ul>
    </section>
  );
}

function HistoricalEditionView({ state, setState }) {
  // The id comes from app state, but only an id the index lists is fetched,
  // so a deep link can never ask for an arbitrary path.
  const [idx, retryIdx] = useHistorical("index.json");
  const meta = idx.status === "ready" ? _histListedEditions(idx.data).find(e => e.id === state.pastEdition) : null;
  const back = () => _histBack(state, setState);
  if (idx.status !== "ready") return <ScreenFrame><_HistHeader title="Past festivals" onBack={back} /><_HistStatus res={idx} retry={retryIdx} what="past festivals" /></ScreenFrame>;
  if (!meta) return <_HistCalendarYear id={state.pastEdition} back={back} />;
  const listed = _histListedEditions(idx.data);
  // The festival's other years in the library, newest first: the cover's
  // year ribbon switches between them in place (Back still leaves the page).
  // Opened as a festival's look-back, the ribbon stops short of that
  // festival's own year: a look-back never offers its year or a later one.
  const cap = state.pastBefore;
  const years = listed.filter(e => e.festivalId === meta.festivalId && (e.id === meta.id || !cap || e.year < cap)).sort((a, b) => b.year - a.year);
  // A ribbon switch replaces the address rather than adding an entry, so
  // Back still leaves the page in one step.
  const go = id => { if (window._navReplaceNext) window._navReplaceNext(); setState(s => ({ ...s, pastEdition: id })); };
  return <_HistEdition key={meta.id} meta={meta} back={back} years={years} go={go} archiveSize={listed.length} cap={cap} />;
}

// A festival year the photo scan knows (data/historical/scan-calendar.json:
// its dates and venue) but whose lineup is not in the library yet. It shows
// the photos filed under it; once the lineup is added under the same id
// ("das-energi-2019"), the full edition page replaces this one and the same
// photos show there.
function _HistCalendarYear({ id, back }) {
  const [cal, retry] = useHistorical("scan-calendar.json");
  const entry = cal.status === "ready" ? ((cal.data && cal.data.editions) || []).find(e => e.id === id) : null;
  if (cal.status !== "ready") return <ScreenFrame><_HistHeader title="Past festivals" onBack={back} /><_HistStatus res={cal} retry={retry} what="past festivals" /></ScreenFrame>;
  if (!entry) return <ScreenFrame><_HistHeader title="Past festivals" onBack={back} /><p style={{ margin: "24px 20px", color: "var(--text-2)" }}>That edition isn't in the library.</p></ScreenFrame>;
  const hasPhotos = _histMomentEditionIds().has(entry.id);
  return (
    <ScreenFrame>
      <_HistHeader title={entry.festivalName} sub={String(entry.year)} onBack={back} />
      <ScrollBody style={{ padding: "8px 20px 94px" }}>
        <div data-calendar-year={entry.id} style={{ display: "grid", gap: 8 }}>
          <p data-edition-status style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
            <span style={{ fontWeight: 600, color: "var(--ink)" }}>Past edition</span> · {_histDateRange(entry.days)}{entry.venue ? ` · ${entry.venue}` : ""}
          </p>
          <_HistYourPhotos editionId={entry.id} artistName={() => null} />
          {!hasPhotos && (
            <p style={{ margin: 0, fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>
              No photos from this year yet. Scan past festivals in Memories to look for them.
            </p>
          )}
          <p data-calendar-year-note style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", maxWidth: "60ch" }}>
            This year's lineup isn't in Plursky yet. Your photos stay filed under {entry.name} and will sit beside its lineup once it's added.
          </p>
        </div>
      </ScrollBody>
    </ScreenFrame>
  );
}

// ── The year cover (2026-12-03) ──────────────────────────────────────
// Each past edition opens as a poster in the Home print's language (paper,
// ink rules, Sora display caps, the stamp and the fold), so a year reads as
// an event, not a spreadsheet. Everything on it is a count of what the
// library holds: the dates and totals from the edition, the bill led by the
// acts that closed each night (_histClosers) and then sized by
// how many festival years in the whole archive list each act (history/
// <festivalId>.json, built by scripts/historical/build-artist-history.mjs),
// and the ribbon of this festival's years. Nothing claims a headline slot or
// a debut: many years are partial lineups, so the caption says what the
// sizing is. If the history file cannot load, the cover keeps everything
// but the bill and "Also here" lines.

// An act's performer keys: a B2B billing is one row with several performers.
const _histKeys = a => (a && a.performers && a.performers.length ? a.performers : a && a.key ? [a.key] : []);

// How often the archive lists the act (its best-booked performer), and the
// years at THIS festival, for a solo act only: a pairing's years would be
// one performer's, read as the pair's.
function _histReach(hist, a) {
  if (!hist || !a) return { n: 0, years: null };
  const keys = _histKeys(a);
  const n = Math.max(0, ...keys.map(k => (hist.artists[k] && hist.artists[k].n) || 0));
  const years = keys.length === 1 && hist.artists[keys[0]] ? hist.artists[keys[0]].y : null;
  const heads = keys.length === 1 && hist.artists[keys[0]] ? hist.artists[keys[0]].hy || [] : [];
  return { n, years, heads };
}

// "Also here 2013 · 2015 · 2019", or past four years "Also here 11 other
// years · 2011–2026". Only years the library holds; null when there are none.
function _histAlsoLine(years, year) {
  const other = (years || []).filter(y => y !== year);
  if (!other.length) return null;
  if (other.length <= 4) return `Also here ${[...other].sort((a, b) => a - b).join(" · ")}`;
  return `Also here ${other.length} other years · ${Math.min(...other)}–${Math.max(...other)}`;
}

// Which acts closed a night, from the set times (2026-12-16). Plursky holds no
// billing tiers, and sizing by archive bookings alone put DJs who play every
// dance festival above a rock festival's headliners. A set closes a night when
// it is the last to start on its stage that day and starts within two hours of
// that day's last start; it is a headline slot when it also runs 1.35 times its
// stage's median set length on a stage with changeovers (a median gap of 10
// minutes or more, as a band stage has; a back-to-back DJ stage's long sunrise
// set is not a headliner's), and a set starting after midnight is an
// after-hours slot. No end time counts as 90 minutes. A stage with headline
// slots on fewer than half the nights (a one-off closing party) lifts no one,
// and stage sizes the rest (headline sets' average length ×100, then the
// changeover), so the main stage's headliners lead. The same rule
// as scripts/historical/night-closers.mjs, which ranks the tiles.
function _histClosers(edition) {
  const out = new Map();
  if (!edition || !edition.sets) return out;
  // A blank time is no time ("" would read as midnight).
  const at = t => /^\d{1,2}:\d{2}/.test(t || "") ? _histMinutes(t, edition.rolloverHour) : null;
  const rows = [];
  for (const s of edition.sets) {
    const st = at(s.start);
    if (st == null) continue;
    let en = s.end ? at(s.end) : null;
    if (en != null && en <= st) en += 1440;
    rows.push({ s, st, en });
  }
  const lastOn = new Map(), lastDay = new Map(), lens = new Map();
  for (const { s, st, en } of rows) {
    const k = `${s.day}|${s.stageId}`;
    lastOn.set(k, Math.max(lastOn.has(k) ? lastOn.get(k) : -Infinity, st));
    lastDay.set(s.day, Math.max(lastDay.has(s.day) ? lastDay.get(s.day) : -Infinity, st));
    if (en != null) { if (!lens.has(s.stageId)) lens.set(s.stageId, []); lens.get(s.stageId).push(en - st); }
  }
  const median = xs => { const v = [...xs].sort((a, b) => a - b), i = v.length >> 1; return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2; };
  const byStageDay = new Map(), gaps = new Map();
  for (const r of rows) { const k = `${r.s.day}|${r.s.stageId}`; if (!byStageDay.has(k)) byStageDay.set(k, []); byStageDay.get(k).push(r); }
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
    if (st !== lastOn.get(`${s.day}|${s.stageId}`) || st < lastDay.get(s.day) - 120) continue;
    const usual = lens.has(s.stageId) ? median(lens.get(s.stageId)) : 0;
    const changeover = gaps.has(s.stageId) ? median(gaps.get(s.stageId)) : 0;
    const len = en != null ? en - st : 90;
    const head = st < 1440 && usual > 0 && changeover >= 10 && len / usual >= 1.35;
    if (head) { if (!headLens.has(s.stageId)) headLens.set(s.stageId, []); headLens.get(s.stageId).push(len); }
    slots.push({ s, head, changeover });
  }
  // A headline stage has a headline slot on at least half the nights; then
  // its headline slots' average length ×100, plus its changeover.
  const nights = lastDay.size;
  const size = (id, changeover) => {
    const ls = headLens.get(id) || [];
    if (ls.length * 2 < nights) return 0;
    return Math.min(9999, Math.round(ls.reduce((x, y) => x + y, 0) / ls.length)) * 100 + Math.min(99, Math.round(changeover));
  };
  for (const { s, head: slot, changeover } of slots) {
    const stage = slot ? size(s.stageId, changeover) : 0, head = stage > 0;
    const was = out.get(s.artistId) || { head: false, stage: 0 };
    out.set(s.artistId, { head: head || was.head, stage: Math.max(was.stage, stage) });
  }
  return out;
}

// Lineup rows that are not acts: placeholders and festival attractions
// ("Donavan's Yard", a bingo tent). Mirrors NOT_ACTS in
// scripts/historical/night-closers.mjs; keep the two in step.
const _HIST_NOT_ACTS = /^(?:(?:special |surprise )?guests?|surprise(?: set| guest| takeovers?)?|tba|tbd|opening|closing|surprise (?:tba|sunset|b2b2b)|surprise(?: guest)? \(.*\)|silent disco|special guest b2b special guest|donavan'?s yard|psychedelic friendship bingo|summerfest opening ceremonies|mke live groove(?::.*)?|the closing ritual|school of rock(?: .*)?|(?:the performer )?plug in (?:performer )?showcase)$/i;
const _histNotAct = name => _HIST_NOT_ACTS.test(String(name || "").trim());
// A lineup-only year has no set times to say who closed the night, so acts
// lead by how many years within two of it gave them a headline slot at any
// festival (hy in the history file; NEAR and headsNear in night-closers.mjs).
const _HIST_NEAR = 2;
const _histHeadsNear = (years, year) => (years || []).filter(y => Math.abs(y - year) <= _HIST_NEAR).length;

// The bill: up to 21 solo acts in three sizes (3, 6, 12). Headline slots lead
// (main stage first); in a lineup-only year, acts that headlined other years;
// then most-booked across the archive, ties by years at this festival, then
// name. A thin lineup keeps every act.
function _histBill(edition, hist, lineupOnly, year) {
  if (!edition || !hist) return null;
  const closers = _histClosers(edition);
  // Solo acts only: a pairing ("A B2B B") would be sized by its bigger name
  // and print that name twice. Pairings stay in the full list below.
  const ranked = edition.artists.filter(a => _histKeys(a).length === 1 && !_histNotAct(a.name)).map(a => {
    const r = _histReach(hist, a), c = closers.get(a.id);
    return { a, head: c && c.head ? 1 : 0, stage: c ? c.stage : 0, h: lineupOnly ? _histHeadsNear(r.heads, year) : 0, n: r.n, here: (r.years || []).length };
  }).filter(x => x.n > 0)
    .sort((x, y) => (y.head - x.head) || (y.stage - x.stage) || (y.h - x.h) || y.n - x.n || y.here - x.here || x.a.name.localeCompare(y.a.name));
  if (!ranked.length) return null;
  const top = ranked.slice(0, 21);
  const most = ranked.reduce((m, x) => (x.here > (m ? m.here : 0) ? x : m), null);
  return { xl: top.slice(0, 3), l: top.slice(3, 9), m: top.slice(9, 21), more: edition.artists.length - top.length, most, byNight: ranked.some(x => x.head), byHeads: ranked.some(x => x.h > 0) };
}

// A festival's picture behind or above its card. Decoration: the card's own
// words name the festival. A photo that cannot load leaves the card plain.
function _HistPhoto({ series, year }) {
  const pic = React.useMemo(() => (typeof festivalPhotoFor === "function" ? festivalPhotoFor(series, year) : null), [series, year]);
  const [failed, setFailed] = React.useState(false);
  if (!pic || failed) return null;
  return <span className="hist-pic" aria-hidden="true"><img src={pic.src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} /></span>;
}

function _HistCover({ meta, edition, hist, years, go, archiveSize }) {
  const lineupOnly = meta.completeness === "lineup_only";
  const order = [...years].sort((a, b) => a.year - b.year);
  const no = order.findIndex(e => e.id === meta.id) + 1;
  const range = _histDateRange(meta.days);
  const stats = [
    meta.days.length > 1 && [meta.days.length, "Days"],
    meta.counts.stages > 0 && [meta.counts.stages, meta.counts.stages === 1 ? "Stage" : "Stages"],
    lineupOnly || !meta.counts.sets ? [meta.counts.artists, "Acts"] : [meta.counts.sets, "Sets"],
  ].filter(Boolean);
  const bill = _histBill(edition, hist, lineupOnly, meta.year);
  const name = a => a.name;
  const barcode = typeof npBarcode === "function" ? npBarcode(meta.id) : undefined;
  const pic = festivalPhotoFor(meta.festivalId, meta.year);
  const [picFailed, setPicFailed] = React.useState(false);
  const shown = pic && !picFailed ? pic : null;
  return (
    <div className="np-poster hist-cover" data-edition-cover={meta.id}>
      <div className={shown ? "hist-hero media-scope" : undefined}>
      {shown && <img className="hist-hero-img" src={shown.src} alt="" decoding="async" onError={() => setPicFailed(true)} />}
      <div className="np-meta">
        <div>
          <div className="np-mono">Plursky archive</div>
          {no > 0 && <div className="np-mono" style={{ marginTop: 2 }}>No. {String(no).padStart(2, "0")} of {String(order.length).padStart(2, "0")}</div>}
        </div>
        <div className="np-stamp" data-edition-stamp aria-label={lineupOnly ? "Lineup" : "Set times"}>{lineupOnly ? "Lineup" : <>Set<br />times</>}</div>
      </div>
      <div className="hist-titlebox">
        <div className="hist-year" aria-hidden="true">{meta.year}</div>
        <h1 className="hist-fname">{meta.festivalName}<span className="hist-sr"> {meta.year}</span></h1>
        {range && <div className="np-mono-m hist-dates">{range}</div>}
        {/* The year is printed across the picture, so say when it is not that year's. */}
        {shown && <div className="hist-hero-note" data-cover-photo-year={shown.year || ""}>{shown.year === meta.year ? `Photo from ${meta.year}` : shown.year ? `Photo from ${shown.year}` : "Festival photo, year not given"}</div>}
      </div>
      </div>
      <dl className="hist-stats" data-edition-stats>
        {stats.map(([v, l]) => (
          <div key={l}><dt className="np-mono">{l}</dt><dd>{v.toLocaleString("en-US")}</dd></div>
        ))}
      </dl>
      {bill && (
        <>
          <div className="np-cut"><b>The bill</b><span>{meta.counts.artists.toLocaleString("en-US")} acts</span></div>
          <div className="hist-bill" data-edition-bill>
            {bill.xl.length > 0 && <p className="hist-bill-xl">{bill.xl.map(x => <span key={x.a.id}>{name(x.a)}</span>)}</p>}
            {bill.l.length > 0 && <p className="hist-bill-l">{bill.l.map((x, i) => <React.Fragment key={x.a.id}>{i > 0 && <i aria-hidden="true"> / </i>}<span>{name(x.a)}</span></React.Fragment>)}</p>}
            {bill.m.length > 0 && <p className="hist-bill-m">{bill.m.map((x, i) => <React.Fragment key={x.a.id}>{i > 0 && <i aria-hidden="true"> · </i>}<span>{name(x.a)}</span></React.Fragment>)}</p>}
            {bill.more > 0 && <p className="np-mono hist-bill-more">+ {bill.more.toLocaleString("en-US")} more below</p>}
            <p className="hist-bill-note">{bill.byNight ? "The acts that closed each night on the biggest stages lead. The rest are sized" : bill.byHeads ? "Acts that headlined festivals in Plursky within two years of this one lead. The rest are sized" : "Sized"} by how many of the {archiveSize.toLocaleString("en-US")} festival years in Plursky list each act.</p>
            {bill.most && bill.most.here >= 3 && years.length >= 3 && (
              <p className="hist-bill-most" data-edition-most>
                <span className="np-mono">Most years here</span>
                <b>{bill.most.a.name}</b> <span>{bill.most.here} of the {years.length} years in Plursky</span>
              </p>
            )}
          </div>
        </>
      )}
      {years.length > 1 && (
        <div className="hist-years" data-edition-years>
          <div className="np-mono"><span id={`hist-years-${meta.id}`}>{meta.festivalName} in Plursky</span><span aria-hidden="true"> · ■ set times</span></div>
          <div className="hist-yrow" role="group" aria-labelledby={`hist-years-${meta.id}`}>
            {years.map(e => {
              const label = `${e.year}, ${e.completeness === "lineup_only" ? "lineup" : "set times"}`;
              return e.id === meta.id
                ? <span key={e.id} className="hist-y" aria-current="page" aria-label={label}>{e.completeness !== "lineup_only" && <i aria-hidden="true">■</i>}{e.year}</span>
                : <button key={e.id} type="button" className="hist-y" aria-label={label} onClick={() => go(e.id)}>{e.completeness !== "lineup_only" && <i aria-hidden="true">■</i>}{e.year}</button>;
            })}
          </div>
        </div>
      )}
      <div className="np-foot hist-foot">
        <div className="np-barcode" aria-hidden="true" style={barcode ? { background: barcode } : undefined} />
        <div className="np-mono">{meta.id.toUpperCase()}</div>
      </div>
    </div>
  );
}

// "Before they blew up": acts with one of a stage's first sets here that later
// closed a bigger stage elsewhere (data/historical/climbs.json, written by
// scripts/gen-saw-first.mjs; the rules are printed on plursky.com/first/).
const _HIST_UPS = 3;
function _histUps(edition, rows) {
  if (!edition || !rows) return [];
  return rows.map(([key, stage, start, pos, of, fest2, stage2, start2]) => ({ key, stage, start, pos, of, fest2, stage2, start2, act: edition.artists.find(a => { const k = _histKeys(a); return k.length === 1 && k[0] === key; }) }))
    .filter(u => u.act);
}
function _HistUps({ ups }) {
  const [all, setAll] = React.useState(false);
  const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  if (!ups.length) return null;
  const shown = all || ups.length <= _HIST_UPS + 1 ? ups : ups.slice(0, _HIST_UPS);
  return (
    <section className="hist-ups" data-blew-up aria-labelledby="hist-ups-h">
      <h2 id="hist-ups-h">Before they blew up</h2>
      <p>Small slots this year, then the last set on a big stage.</p>
      <ul>
        {shown.map(u => (
          <li key={u.key}>
            <b>{u.act.name}</b>
            <span><i>{fmt12(u.start)}</i>{u.pos === 1 ? "First set" : `${nth(u.pos)} of ${u.of} sets`} on {u.stage}</span>
            <span className="is-later"><i>{fmt12(u.start2)}</i>Last set on {u.stage2}, {u.fest2}</span>
          </li>
        ))}
      </ul>
      {shown.length < ups.length && <button type="button" onClick={() => setAll(true)}>Show all {ups.length}</button>}
    </section>
  );
}

function _HistEdition({ meta, back, years = [], go = () => {}, archiveSize = 0, cap = null }) {
  const [res, retry] = useHistorical(`editions/${meta.id}.json`);
  // Only an id the index lists is fetched (meta came from it), so the path
  // can never be arbitrary; a failed history just leaves the extras off.
  const [histRes] = useHistorical(/^[a-z0-9-]+$/.test(meta.festivalId || "") ? `history/${meta.festivalId}.json` : null);
  const rawHist = histRes.status === "ready" && histRes.data && histRes.data.artists ? histRes.data : null;
  // As a look-back (cap), the "Also here" years stop short of the festival's
  // own year too, like the ribbon.
  const hist = React.useMemo(() => {
    if (!rawHist || !cap) return rawHist;
    const artists = {};
    for (const [k, v] of Object.entries(rawHist.artists)) artists[k] = { ...v, y: v.y.filter(y => y < cap || y === meta.year) };
    return { ...rawHist, artists };
  }, [rawHist, cap, meta.year]);
  const [day, setDay] = React.useState(meta.days[0]?.day);
  const toolbar = React.useRef(null), pin = React.useRef(null);
  const [q, setQ] = React.useState("");
  const [about, setAbout] = React.useState(false);
  const scroller = React.useRef(null);
  const e = res.status === "ready" ? res.data : null;
  // Left off a look-back (cap), which stops before the later sets. A failed
  // fetch just leaves the list off, like the history.
  const [climbRes] = useHistorical(cap ? null : "climbs.json");
  const ups = React.useMemo(() => _histUps(e, climbRes.status === "ready" && climbRes.data ? climbRes.data[meta.id] : null), [e, climbRes, meta.id]);
  const lineupOnly = meta.completeness === "lineup_only";
  const lineupDays = lineupOnly && !!e && e.artists.some(a => (a.appearances || []).some(x => x.day));
  // Only a schedule read from the festival itself says "Official"; where any
  // record was read is in the (i) sheet.
  const frozen = `${meta.unofficialSource || meta.liveSource ? "" : "Official "}${meta.year} ${lineupOnly ? "lineup" : "schedule"}${meta.completeness === "selected_stages" ? " · some stages" : ""}`;

  const view = React.useMemo(() => {
    if (!e) return null;
    const artist = Object.fromEntries(e.artists.map(a => [a.id, a]));
    const stage = Object.fromEntries(e.stages.map(s => [s.id, s]));
    // Untimed sets keep the order the page printed them in, after any timed ones.
    // An act on a shared bill sorts by when the bill starts.
    const at = s => s.start ?? s.billStart ?? null;
    const byTime = (a, b) => at(a) == null || at(b) == null ? (at(a) == null) - (at(b) == null) : _histMinutes(at(a), e.rolloverHour) - _histMinutes(at(b), e.rolloverHour);
    return { artist, stage, byTime };
  }, [e]);

  const infoBtn = (
    <button onClick={() => setAbout(true)} aria-label="About this schedule" style={fieldIconBtn}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11 V16.5 M12 7.6 V7.5"/></svg>
    </button>
  );

  const query = q.trim();
  const time = s => s.billStart ? `Bill from ${fmt12(s.billStart)}` : s.start == null ? "Time not confirmed" : s.end ? `${fmt12(s.start)} – ${fmt12(s.end)}` : fmt12(s.start);
  // The edition's dated notes that bear on what is on screen: edition-wide
  // ones always, a day's own only on that day (all of them while searching).
  const notes = (e?.notes || []).filter(n => !n.days || query || n.days.includes(day));
  // selected_stages: name what the official schedule had that is not here,
  // on every day, so a missing stage never reads as "nothing played there".
  const missing = e?.coverage?.missing || [];
  if (missing.length) notes.unshift({ text: `Not every stage is here yet. The official schedule also listed ${_histMissingList(missing)}, whose set times are not in this edition.` });
  if (e?.partial) notes.unshift(e.partial);
  if (e?.sets?.some(s => s.billStart && (query || s.day === day))) notes.push({ text: "\u201CBill from\u201D is the start of a bill several acts shared. The source gives no time for each act." });
  const noteBlock = notes.length > 0 && (
    <div data-edition-notes style={{ margin: "8px 0 4px", display: "grid", gap: 6 }}>
      {notes.map((n, i) => (
        <p key={i} style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
          {n.text}{n.report && <> <a href={n.report} target="_blank" rel="noopener noreferrer" style={{ color: "var(--ink)" }}>{n.report.split("/")[2].replace(/^www\./, "")}</a></>}
        </p>
      ))}
    </div>
  );
  // The act's other years at this festival, from the library (solo acts).
  const also = a => {
    const line = hist && _histAlsoLine(_histReach(hist, a).years, meta.year);
    return line ? <div data-also-here className="np-mono hist-also">{line}</div> : null;
  };
  const setRow = (s, sub) => (
    <li key={s.id} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--line)", alignItems: "baseline" }}>
      <div style={{ width: 140, flexShrink: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {time(s)}{s.openEnd && <div style={{ fontSize: 11, color: "var(--text-3)" }}>no end time printed</div>}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, lineHeight: "21px", fontWeight: 600, overflowWrap: "anywhere" }}>{s.billing || view.artist[s.artistId]?.name}</div>
        {sub && <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{sub}</div>}
        {ups.some(u => u.act.id === s.artistId && u.start === s.start && u.stage === view?.stage[s.stageId]?.name) && <div data-blew-tag className="hist-up">Before they blew up</div>}
        {also(view.artist[s.artistId])}
      </div>
    </li>
  );

  let body = null;
  // A lineup-only edition: the official lineup page, no times. Where the
  // page printed a day (and a stage), the artist sits under it; the "All"
  // tab is the whole lineup, including anything printed without a day.
  const place = a => (a.appearances || []).map(x => [x.day && _histDayParts(meta.days.find(d => d.day === x.day) || {}).name, view.stage[x.stageId]?.name].filter(Boolean).join(" · ")).filter(Boolean).join("; ");
  const nameRow = (a, sub) => (
    <li key={a.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
      <div style={{ fontSize: 16, lineHeight: "21px", fontWeight: 600, overflowWrap: "anywhere" }}>{a.name}</div>
      {sub && <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{sub}</div>}
      {also(a)}
    </li>
  );
  const byName = (a, b) => a.name.localeCompare(b.name);
  if (e && lineupOnly) {
    const printedDays = e.artists.some(a => (a.appearances || []).some(x => x.day));
    const note = e.provenance?.unofficial
      ? `${e.provenance.source?.scope === "partial" ? "This is only part of the lineup." : "This year has a lineup only."} Set times are not shown.`
      : `Set times not verified for this edition: no official set times survive${printedDays ? `. Days${e.stages.length ? " and stages" : ""} are as the official lineup printed them.` : ", so only the lineup is shown."}`;
    let list;
    if (query || day === "all" || !printedDays) {
      const hits = e.artists.filter(a => !query || billedNameMatches(a.name, query)).sort(byName);
      list = (
        <>
          <ul aria-label="Lineup" style={{ listStyle: "none", margin: 0, padding: 0 }}>{hits.map(a => nameRow(a, place(a)))}</ul>
          {!hits.length && <p style={{ color: "var(--text-2)" }}>No artist matches “{q.trim()}”.</p>}
        </>
      );
    } else {
      const onDay = e.artists.filter(a => (a.appearances || []).some(x => x.day === day));
      const groups = e.stages.length
        ? [...e.stages.map(st => ({ id: st.id, name: st.name, acts: onDay.filter(a => a.appearances.some(x => x.day === day && x.stageId === st.id)) })),
           { id: "none", name: "Stage not printed", acts: onDay.filter(a => a.appearances.some(x => x.day === day && !x.stageId)) }]
        : [{ id: "all", name: null, acts: onDay }];
      list = groups.filter(g => g.acts.length).map(g => (
        <section key={g.id} data-stage={g.id} style={{ marginTop: g.name ? 20 : 0 }}>
          {g.name && <h2 style={{ margin: "0 0 2px", fontSize: 20, lineHeight: "25px", fontWeight: 700, overflowWrap: "anywhere" }}>{g.name}</h2>}
          <ul aria-label={g.name || "Lineup"} style={{ listStyle: "none", margin: 0, padding: 0 }}>{g.acts.sort(byName).map(a => nameRow(a))}</ul>
        </section>
      ));
    }
    body = (
      <>
        <p style={{ margin: "4px 0 12px", fontSize: 14, color: "var(--text-2)" }}>{note}</p>
        {list}
      </>
    );
  } else if (e && query) {
    const hits = e.sets.filter(s => billedNameMatches(s.billing || view.artist[s.artistId]?.name, query));
    body = (
      <>
        {meta.days.map(d => {
          const rows = hits.filter(s => s.day === d.day).sort(view.byTime);
          if (!rows.length) return null;
          return (
            <section key={d.day} style={{ marginTop: 12 }}>
              <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--text-2)" }}>{d.label} · {_histDate(d.date, { month: "short", day: "numeric" })}</h2>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{rows.map(s => setRow(s, view.stage[s.stageId]?.name))}</ul>
            </section>
          );
        })}
        {!hits.length && <p style={{ color: "var(--text-2)" }}>No set matches “{q.trim()}”.</p>}
      </>
    );
  } else if (e) {
    const daySets = e.sets.filter(s => s.day === day);
    const stages = e.stages.filter(st => daySets.some(s => s.stageId === st.id));
    const jump = id => {
      const el = scroller.current?.querySelector(`[data-stage="${CSS.escape(id)}"]`);
      if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - (toolbar.current?.offsetHeight || 0) - 8, behavior: "smooth" });
    };
    body = (
      <>
        <nav aria-label="Stages" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 8px" }}>
          {stages.map(st => (
            <button key={st.id} onClick={() => jump(st.id)} style={{
              minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--paper-2)",
              color: "var(--text-2)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}>{st.name}</button>
          ))}
        </nav>
        {stages.map(st => (
          <section key={st.id} data-stage={st.id} style={{ marginTop: 20 }}>
            <h2 style={{ margin: "0 0 2px", fontSize: 20, lineHeight: "25px", fontWeight: 700, overflowWrap: "anywhere" }}>{st.name}</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {daySets.filter(s => s.stageId === st.id).sort(view.byTime).map(s => setRow(s))}
            </ul>
          </section>
        ))}
      </>
    );
  }

  // Day tabs, grouped when the edition prints a group (ACL's two weekends).
  const groups = [];
  meta.days.forEach(d => {
    const p = _histDayParts(d);
    let g = groups.find(x => x.name === p.group);
    if (!g) { g = { name: p.group, days: [] }; groups.push(g); }
    g.days.push({ ...d, short: p.name });
  });

  // A new day or tab keeps the cover out of the way: if the list is already
  // scrolled past it, the list restarts just under the sticky toolbar.
  const toTools = () => {
    // Measured at a marker just above the toolbar: a stuck sticky element
    // reports where it is stuck, not where it sits in the page.
    const sc = scroller.current, at = pin.current;
    if (sc && at && sc.scrollTop > at.offsetTop) sc.scrollTo({ top: at.offsetTop });
  };
  // The page is the Home print (.np): paper, ink and Sora. The cover leads
  // and scrolls away; days and search stay pinned while the list scrolls.
  return (
    <ScreenFrame>
      <div className="np hist-page" data-past-edition={meta.id}>
        <div className="hist-bar">
          <button onClick={back} aria-label="Back" style={fieldIconBtn}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
          </button>
          <div className="np-mono hist-bar-sub">{frozen}</div>
          {infoBtn}
        </div>
        <ScrollBody ref={scroller} style={{ position: "relative", padding: "0 0 94px" }}>
          <div className="hist-sheet">
            <_HistCover meta={meta} edition={e} hist={hist} years={years} go={go} archiveSize={archiveSize} />
            <div style={{ padding: "14px 20px 0", display: "grid", gap: 8 }}>
              {/* What this is, and how old the record is: a past edition, its own
                  dates, and the date its official source was archived (or, for a
                  re-hosted graphic, published). */}
              <p data-edition-status style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
                <span style={{ fontWeight: 600, color: "var(--ink)" }}>Past edition</span> · {_histDateRange(meta.days)}
              </p>
              <_HistYourPhotos editionId={meta.id} artistName={id => view?.artist[id]?.name || null} />
            </div>
            <_HistUps key={meta.id} ups={ups} />
            <div ref={pin} aria-hidden="true" />
            <div ref={toolbar} className="hist-tools">
              {(!lineupOnly || lineupDays) && !query && groups.map(g => (
                <div key={g.name || "days"} role="group" aria-label={g.name || "Days"} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
                  {g.name && <span style={{ width: 84, font: "600 13px/1.3 var(--f-ui)", color: "var(--ink-2)" }}>{g.name}</span>}
                  {g.days.map(d => (
                    <_HistChip key={d.day} on={d.day === day} label={`${d.label}, ${_histDate(d.date, { month: "long", day: "numeric" })}`}
                      onClick={() => { setDay(d.day); toTools(); }}>
                      {d.short.slice(0, 3)} {+d.date.slice(8)}
                    </_HistChip>
                  ))}
                  {lineupOnly && <_HistChip on={day === "all"} label="The whole lineup" onClick={() => { setDay("all"); toTools(); }}>All</_HistChip>}
                </div>
              ))}
              <input type="search" value={q} onChange={ev => setQ(ev.target.value)} placeholder={lineupOnly ? "Search the lineup" : "Search every day"}
                aria-label="Search artists" style={{
                  width: "100%", boxSizing: "border-box", minHeight: 40, padding: "0 12px", borderRadius: 4,
                  border: "1px solid var(--line-2)", background: "var(--paper-2)", color: "var(--ink)", fontFamily: "inherit", fontSize: 16,
                }} />
            </div>
            <div style={{ padding: "8px 20px 0" }}>
              {res.status !== "ready" ? <_HistStatus res={res} retry={retry} what={meta.name} /> : <>{noteBlock}{body}</>}
            </div>
            <PhotoCreditLink style={{ paddingTop: 20 }} />
          </div>
        </ScrollBody>
        {about && e && <_HistProvenance edition={e} onClose={() => setAbout(false)} />}
      </div>
    </ScreenFrame>
  );
}
