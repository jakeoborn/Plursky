// ── General Landing + Saved Festivals (v341) ───────────────────────────────
//
// WHAT THIS REPLACES: the app opened straight into whichever festival
// getActiveFestivalId() resolved, so a returning user landed on the EDC Las
// Vegas wrap page whether or not that is the festival they are thinking about.
// Root now answers "what can I do now?" first, and the user chooses.
//
// THE THREE STATES THIS FILE KEEPS APART, because collapsing any pair of them
// is how a festival's memories leak into another festival's screen:
//
//   SAVED   — `plursky_saved_festivals_v1`. An explicit, versioned list. It is
//             never inferred from saved artists, imported media, archive rows
//             or last-opened, and entering a festival never writes it.
//   ACTIVE  — `active_festival_id`, owned by data.jsx. Which festival the
//             scoped screens are showing. Set by ENTERING, not by saving.
//   LANDED  — a per-session fact: whether this load should show General Home
//             or go straight into a festival. A deep link decides it; a stored
//             active id does NOT.
//
// Loaded BEFORE spotify.jsx (CLAUDE.md §4/§5), so everything it borrows from
// there — _readMoments, _dedupeByMedia, _mediaIdentity — is called at RUNTIME
// by bare name and never referenced at eval time. This file deliberately makes
// no top-level `Object.assign(window, …)` call: data.jsx's festival switch
// owns those names and a later assign here would overwrite them.

const _SAVED_FESTIVALS_KEY   = "plursky_saved_festivals_v1";
const _LANDING_MIGRATED_KEY  = "plursky_landing_migrated_v1";

// ── Saved-festival collection ──────────────────────────────────────────────
// Stored as { v, ids } rather than a bare array so a later shape change can be
// told apart from a corrupt value instead of guessed at.
function readSavedFestivals() {
  try {
    const raw = JSON.parse(localStorage.getItem(_SAVED_FESTIVALS_KEY) || "null");
    if (!raw) return [];
    const ids = Array.isArray(raw) ? raw : (Array.isArray(raw.ids) ? raw.ids : []);
    // De-duped and filtered to strings; a malformed entry is dropped rather
    // than rendered as an empty row.
    return [...new Set(ids.filter(id => typeof id === "string" && id))];
  } catch { return []; }
}
function writeSavedFestivals(ids) {
  try {
    localStorage.setItem(_SAVED_FESTIVALS_KEY, JSON.stringify({ v: 1, ids: [...new Set(ids || [])] }));
  } catch {}
  try { window.dispatchEvent(new CustomEvent("plursky-saved-festivals-change")); } catch {}
  return readSavedFestivals();
}
function isFestivalSaved(id) { return !!id && readSavedFestivals().includes(id); }
function saveFestival(id) {
  if (!id) return readSavedFestivals();
  const cur = readSavedFestivals();
  return cur.includes(id) ? cur : writeSavedFestivals([...cur, id]);
}
function unsaveFestival(id) {
  return writeSavedFestivals(readSavedFestivals().filter(x => x !== id));
}
function toggleSavedFestival(id) {
  return isFestivalSaved(id) ? unsaveFestival(id) : saveFestival(id);
}

// ── The one migration ──────────────────────────────────────────────────────
// An existing user's `active_festival_id` is INPUT, not a grant. It does not
// become a saved festival and it does not select the landing state, because
// either would re-create the exact behaviour this wave removes: the app
// deciding for you which festival you care about. It is left in place so
// deep links and continuity inside a festival keep working.
//
// Runs once and records that it ran, so a user who later unsaves everything
// is not "migrated" again into a saved row they deliberately removed.
function runLandingMigration() {
  try {
    if (localStorage.getItem(_LANDING_MIGRATED_KEY) === "1") return { ran: false, autoSaved: [] };
    localStorage.setItem(_LANDING_MIGRATED_KEY, "1");
  } catch { return { ran: false, autoSaved: [] }; }
  // Deliberately empty. Named and returned so the gate can assert that the
  // migration auto-saves NOTHING, rather than asserting on absence.
  return { ran: true, autoSaved: [] };
}

// Should this load show General Home?
//
// Yes, unless the URL names a destination. A stored active festival is not a
// destination — that is the whole point. `params` is a URLSearchParams (or
// anything with .get), so this is pure and testable.
function landingShouldOpenGeneral(params) {
  const get = (k) => { try { return params && params.get ? params.get(k) : null; } catch { return null; } };
  // Any deep link that names a festival, an artist, a stage or a tab is an
  // explicit destination and wins over the general landing.
  const named = get("f") || get("festival") || get("artist") || get("stage")
             || get("tab") || get("lineup") || get("crew") || get("day");
  return !named;
}

// ── Exact-festival memory counts ───────────────────────────────────────────
// A festival card may show a count ONLY for that exact festival.
//
// The active-festival reader (_activeMoments) treats an UNSTAMPED legacy
// moment as belonging to the current festival when the last-festival pointer
// agrees. That inference is right for "what am I looking at now" and wrong for
// a landing card, which is a claim about one named festival next to twelve
// others. So this matches `festivalId` EXACTLY and counts nothing else.
// Unattributed records are returned separately and are never added to a card.
// A festivalId stamped `festivalAttribution: "unresolved"` is a DECLARED
// GUESS — #213/#215 keep such a record parked in whichever bucket it was
// already visible in, precisely so it is not lost, and mark it so no surface
// mistakes it for evidence. Matching on festivalId alone undid that: the
// guesses padded a named festival's count (a claim) and, because they do
// carry an id, they also fell out of the unattributed list (the one place
// that offers to fix them). So they were both over-claimed and unreachable.
//
// A retained stamp that _reconcileFestivalStamps flagged `festivalReview`
// (capture time contradicts the stamp, and the stamp could not safely be
// rewritten) is the same kind of open question: Memories files it under Needs
// Review, so the landing must not count it as proof on the named card.
function _festivalAttributionUnsettled(m) {
  return !!m && (m.festivalAttribution === "unresolved" || !!m.festivalReview);
}
function _isProvenFestivalMoment(m, festivalId) {
  return !!m && m.festivalId === festivalId && !_festivalAttributionUnsettled(m);
}
function momentsForFestival(all, festivalId, opts) {
  const out = [];
  if (!festivalId) return out;
  const loose = !!(opts && opts.includeUnresolved);
  for (const night of Object.keys(all || {})) {
    const arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m) continue;
      if (loose ? m.festivalId === festivalId : _isProvenFestivalMoment(m, festivalId)) out.push(m);
    }
  }
  return out;
}
// "Not settled to a festival": never attributed at all, OR attributed by a
// guess the app itself declared unproven. Both need the same human answer.
//
// ...unless another record for the SAME MEDIA already carries the answer. The
// review row asks about a piece of media, not about a row in storage, so a
// guess that a proven duplicate supersedes is not an open question — leaving
// it in would make the landing offer to settle media the header has already
// counted as confirmed, which is the same one-photo-counted-twice split this
// screen exists to close. The record itself is not evicted: it is still
// reachable as a duplicate of the winner (see _dedupeLibrary).
function _provenMediaIdentities(all) {
  const proven = new Set();
  const id = (m) => (typeof _mediaIdentity === "function"
    ? _mediaIdentity(m)
    : (m._fingerprint || m.photoId || m.id || null));
  for (const night of Object.keys(all || {})) {
    const arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || !m.festivalId || _festivalAttributionUnsettled(m)) continue;
      const key = id(m);
      if (key) proven.add(key);
    }
  }
  return proven;
}
function unattributedMoments(all) {
  const out = [];
  const proven = _provenMediaIdentities(all);
  const id = (m) => (typeof _mediaIdentity === "function"
    ? _mediaIdentity(m)
    : (m._fingerprint || m.photoId || m.id || null));
  for (const night of Object.keys(all || {})) {
    const arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || (m.festivalId && !_festivalAttributionUnsettled(m))) continue;
      const key = id(m);
      if (key && proven.has(key)) continue;
      out.push(m);
    }
  }
  return out;
}
// Unique REACHABLE records for one festival — the same media-identity dedupe
// the library counts with, so a card and the library it opens agree.
// Dedupe FIRST, then drop the guesses — the same order the Memories header
// uses, so the card and the screen it opens cannot land on different numbers
// when one piece of media is held by both a proven and an unresolved record.
// That order is only safe because the dedupe itself now prefers the proven
// record (_mediaAttributionRank): deduping first with an order-dependent
// winner would hand the filter the guess and throw the proof away with it,
// reporting ZERO memories for media this festival can actually prove.
function festivalMemoryCount(festivalId, all) {
  const src = all || (typeof _readMoments === "function" ? _readMoments() : {});
  const mine = momentsForFestival(src, festivalId, { includeUnresolved: true });
  const unique = (typeof _dedupeByMedia === "function" ? _dedupeByMedia(mine) : mine);
  return unique.filter(m => !_festivalAttributionUnsettled(m)).length;
}

// ── Per-festival view state ────────────────────────────────────────────────
// Returning from a festival to General Home preserves that festival's Wall /
// Memories position — search text, filter, which days were collapsed, scroll —
// WITHOUT saving the festival. Keyed by festival id so two festivals never
// share a scroll offset or a filter.
const _FEST_VIEW_KEY = "plursky_festival_view_v1";
function readFestivalView(festivalId) {
  if (!festivalId) return {};
  try {
    const all = JSON.parse(localStorage.getItem(_FEST_VIEW_KEY) || "{}");
    return (all && all[festivalId]) || {};
  } catch { return {}; }
}
function writeFestivalView(festivalId, patch) {
  if (!festivalId) return {};
  try {
    const all = JSON.parse(localStorage.getItem(_FEST_VIEW_KEY) || "{}");
    const next = { ...(all[festivalId] || {}), ...(patch || {}) };
    all[festivalId] = next;
    localStorage.setItem(_FEST_VIEW_KEY, JSON.stringify(all));
    return next;
  } catch { return {}; }
}

// ── UI ─────────────────────────────────────────────────────────────────────

// An honest one-line state for a festival row. Never a distance, an ETA, a set
// time or an availability claim — those are only source-safe inside a festival
// that has the data, and a landing card has no way to know.
// The switcher (chrome.jsx) has always had THREE answers for an early-access
// festival: a Plus subscriber walks in, everyone else gets the offer, and only
// a genuinely unopened festival is dead. The landing shipped with one answer —
// locked — so the app's new front door both shut out the subscribers who had
// paid for exactly this and dropped the one upgrade route on the screen.
// `plus` is passed in rather than read here so the pure gate can drive it.
function _landingFestivalState(entry, now, plus) {
  const phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  // chip: how the row's state chip draws (Item 6). "fill" = open to walk
  // into, "accent" = in, with something still to come, "neutral" = closed
  // or over.
  // Not enterable yet, but never a dead row: every listed festival has its
  // own page (/f/<id>/: dates, who played last year, photos, every past
  // year), so the row opens that (preview) instead of greying out. Two in
  // three upcoming rows were disabled before this.
  if (!entry.available && !entry.previewOnly) return { label: "Lineup soon", tone: "muted", locked: true, preview: true, chip: "neutral" };
  if (!entry.available && entry.previewOnly) {
    return plus
      ? { label: "Early access", tone: "signal", chip: "fill" }
      : { label: "Early access · Plursky+", tone: "muted", locked: true, upsell: true, chip: "neutral" };
  }
  if (phase === "live")  return { label: "Happening now", tone: "signal", chip: "fill" };
  if (phase === "ended") return { label: "Ended", tone: "muted", chip: "neutral" };
  if (phase === "tba")   return { label: "Dates TBA", tone: "muted", chip: "accent" };
  // Short words, one line (Jake 2026-12-08: the long "Lineup in · set times
  // TBA" pill wrapped to two lines on almost every row and said nothing).
  if (entry.scheduleTBA) return { label: "Lineup out", tone: "muted", chip: "accent" };
  return { label: "Set times out", tone: "muted", chip: "fill" };
}

// ── Where in the world (General Home's finder) ─────────────────────────────
// A festival's region is the registry's own `region` field (data.jsx and each
// festival module set it). Only an entry without one falls back to the place it
// names (the last part of its location: a country, a US state or a Canadian
// province); never map art, never a guessed coordinate. Anything still unread
// lands in "Elsewhere", so no festival can fall off the screen.
const _LANDING_REGIONS = [
  // x/y: the region's pin on the dotted world (data/world-dots.js box, 360 x 150).
  { id: "na",     label: "North America", x: 78,  y: 40 },
  { id: "latam",  label: "Latin America", x: 118, y: 95 },
  { id: "europe", label: "Europe",        x: 192, y: 28 },
  { id: "africa", label: "Africa",        x: 200, y: 88 },
  { id: "apac",   label: "Asia & Pacific", x: 290, y: 66 },
  { id: "other",  label: "Elsewhere",     x: null, y: null },
];
const _NA_CODES = new Set(("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC "
  + "AB BC MB NB NL NS ON PE QC SK").split(" "));
const _REGION_OF_PLACE = {
  "united states": "na", usa: "na", us: "na", canada: "na", nevada: "na", orlando: "na", california: "na", florida: "na",
  mexico: "latam", argentina: "latam", brazil: "latam", chile: "latam", colombia: "latam", peru: "latam", "costa rica": "latam", "puerto rico": "latam", "dominican republic": "latam",
  uk: "europe", "united kingdom": "europe", england: "europe", scotland: "europe", ireland: "europe", france: "europe", germany: "europe", spain: "europe", portugal: "europe",
  italy: "europe", netherlands: "europe", belgium: "europe", austria: "europe", switzerland: "europe", croatia: "europe", hungary: "europe", romania: "europe", poland: "europe",
  "czech republic": "europe", czechia: "europe", serbia: "europe", greece: "europe", sweden: "europe", norway: "europe", denmark: "europe", finland: "europe", malta: "europe",
  "south africa": "africa", morocco: "africa", egypt: "africa", kenya: "africa", nigeria: "africa",
  india: "apac", indonesia: "apac", thailand: "apac", japan: "apac", "south korea": "apac", korea: "apac", china: "apac", philippines: "apac", singapore: "apac",
  malaysia: "apac", vietnam: "apac", australia: "apac", "new zealand": "apac", taiwan: "apac", "hong kong": "apac", uae: "apac", "united arab emirates": "apac",
};
const _REGION_OF_FIELD = { "north america": "na", "latin america": "latam", "south america": "latam",
  europe: "europe", africa: "africa", asia: "apac", "asia & pacific": "apac", oceania: "apac", australia: "apac" };
function _festivalRegion(entry) {
  const field = String(entry?.region || entry?.config?.region || "").toLowerCase();
  if (_REGION_OF_FIELD[field]) return _REGION_OF_FIELD[field];
  const loc = String(entry?.config?.location || "");
  const tail = loc.split("·").pop().split(",").pop().trim();
  if (_NA_CODES.has(tail)) return "na";
  return _REGION_OF_PLACE[tail.toLowerCase()] || "other";
}
// The calendar month a festival starts in, as "2027-01". The start comes from
// _festivalWindow, the same window the phase rules read, so a dates-only stub
// ("Aug 10–14, 2027", no startMs) gets its month too. The month the festival
// itself prints wins over UTC: a New Year's show that opens on the evening of
// Dec 31 in California is already Jan 1 in UTC, and filed under January.
function _festivalMonthKey(entry) {
  const w = typeof _festivalWindow === "function" ? _festivalWindow(entry?.config) : null;
  const s = (w && w.startMs) || entry?.config?.startMs;
  if (!s) return null;
  const d = new Date(s);
  let y = d.getUTCFullYear(), m = d.getUTCMonth();
  const printed = _MONTH_SHORT.indexOf((String(entry?.config?.dates || "").match(/^([A-Z][a-z]{2})\b/) || [])[1]);
  // Only a neighbouring month counts, so a stray word never moves a festival far.
  if (printed >= 0 && printed !== m) {
    if (printed === 11 && m === 0) { y -= 1; m = 11; }
    else if (printed === 0 && m === 11) { y += 1; m = 0; }
    else if (Math.abs(printed - m) === 1) m = printed;
  }
  return `${y}-${String(m + 1).padStart(2, "0")}`;
}
const _MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// The finder: a dotted world with one pin per region (its count of festivals
// still to come), a region row and a month row. It filters Browse below; it
// never hides a festival you have not filtered away, so "All" is the full list.
function LandingFinder({ upcoming, region, setRegion, month, setMonth, now }) {
  const dots = typeof PLURSKY_WORLD_DOTS !== "undefined" ? PLURSKY_WORLD_DOTS : null;
  const byRegion = {};
  for (const f of upcoming) { const r = _festivalRegion(f); byRegion[r] = (byRegion[r] || 0) + 1; }
  const regions = _LANDING_REGIONS.filter(r => byRegion[r.id]);
  const months = [];
  const start = new Date(now);
  // Two years ahead: a next edition can be dated more than twelve months out,
  // and a festival with no month chip could not be found by month at all.
  for (let i = 0; i < 24; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    const n = upcoming.filter(f => _festivalMonthKey(f) === key && (region === "all" || _festivalRegion(f) === region)).length;
    if (n) months.push({ key, label: _MONTH_SHORT[d.getUTCMonth()] + (d.getUTCFullYear() !== start.getUTCFullYear() ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ""), n });
  }
  const chip = (on) => ({
    // 44 px: the app-wide touch-target floor (memories a11y gate).
    flex: "0 0 auto", minHeight: 44, padding: "0 14px", borderRadius: 2, cursor: "pointer",
    fontFamily: "inherit", fontSize: 14, fontWeight: 600, whiteSpace: "nowrap",
    border: on ? "1px solid var(--signal)" : "1px solid var(--line)",
    background: on ? "var(--signal)" : "transparent", color: on ? "var(--on-signal)" : "var(--ink)",
  });
  const max = Math.max(1, ...Object.values(byRegion));
  return (
    <section data-landing-finder aria-label="Find a festival by place and month" style={{ marginTop: 10 }}>
      {dots && (
        <div className="lp-world" style={{ position: "relative", overflow: "hidden", padding: "10px 6px 4px" }}>
          <svg data-landing-world viewBox={`0 0 ${dots.w} ${dots.h}`} role="img"
            aria-label={`Festivals coming up: ${regions.map(r => `${r.label} ${byRegion[r.id]}`).join(", ")}`}
            style={{ display: "block", width: "100%", height: "auto" }}>
            <path d={dots.d} stroke="var(--text-3)" strokeWidth="1.5" strokeLinecap="round" opacity="0.55" />
            {regions.filter(r => r.x != null).map(r => {
              const on = region === r.id, n = byRegion[r.id], rad = 7 + 7 * Math.sqrt(n / max);
              return (
                // A pointer shortcut only: a pin is smaller than the 44 px
                // touch floor, so the region chips below are the accessible
                // control for the same filter and the pins stay out of the
                // accessibility tree and the tab order.
                <g key={r.id} data-landing-pin={r.id} aria-hidden="true"
                  onClick={() => { setRegion(on ? "all" : r.id); setMonth("any"); }}
                  style={{ cursor: "pointer" }}>
                  <circle cx={r.x} cy={r.y} r={rad + 6} fill="var(--signal)" opacity={on ? 0.28 : 0.12} />
                  <circle cx={r.x} cy={r.y} r={rad} fill={on ? "var(--signal)" : "var(--paper)"} stroke="var(--signal)" strokeWidth="1.5" />
                  <text x={r.x} y={r.y} textAnchor="middle" dominantBaseline="central"
                    style={{ font: `700 ${rad > 11 ? 11 : 9}px var(--f-ui, system-ui)`, fill: on ? "var(--on-signal)" : "var(--ink)" }}>{n}</text>
                </g>
              );
            })}
          </svg>
        </div>
      )}
      <div role="group" aria-label="Region" style={{ display: "flex", gap: 8, overflowX: "auto", padding: "10px 0 2px", scrollbarWidth: "none" }}>
        <button style={chip(region === "all")} aria-pressed={region === "all"} onClick={() => { setRegion("all"); setMonth("any"); }}>Everywhere · {upcoming.length}</button>
        {regions.map(r => (
          <button key={r.id} data-landing-region={r.id} style={chip(region === r.id)} aria-pressed={region === r.id}
            onClick={() => { setRegion(region === r.id ? "all" : r.id); setMonth("any"); }}>{r.label} · {byRegion[r.id]}</button>
        ))}
      </div>
      <div role="group" aria-label="Month" style={{ display: "flex", gap: 8, overflowX: "auto", padding: "8px 0 2px", scrollbarWidth: "none" }}>
        <button style={chip(month === "any")} aria-pressed={month === "any"} onClick={() => setMonth("any")}>Any month</button>
        {months.map(m => (
          <button key={m.key} data-landing-month={m.key} style={chip(month === m.key)} aria-pressed={month === m.key}
            onClick={() => setMonth(month === m.key ? "any" : m.key)}>{m.label} · {m.n}</button>
        ))}
      </div>
    </section>
  );
}

// ONE eligibility policy, used by the row, the primary button and the enter
// handler. It used to live only in the row: `primary` fell back to saved[0]
// with no check at all, so a festival you saved while it was open (or while
// you had Plus) stayed the screen's most prominent action after it was gated,
// and tapping it walked straight in past the lock its own browse row showed.
function landingCanEnter(entry, now, plus) {
  if (!entry || !entry.config) return false;
  return !_landingFestivalState(entry, now, plus).locked;
}
// The one primary action. Only an ENTERABLE festival earns it: offering a
// button that cannot be honoured is worse than offering none.
function _landingPrimary(ordered, savedIds, now, plus) {
  const ids = savedIds || [];
  const ok = (f) => landingCanEnter(f, now, plus);
  const saved = (ordered || []).filter(f => ids.includes(f.config.id) && ok(f));
  const phase = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  return saved.find(f => phase(f) === "live")
      || saved.find(f => phase(f) === "upcoming")
      || (ordered || []).find(f => phase(f) === "live" && ok(f))
      || saved[0]
      || null;
}

// The countdown's festival (Jake, Dec 3: "counts down to the user's next saved
// festival, or the next big one if none is saved"). Only an ENTERABLE festival
// with real dates, because the poster's button walks into it. The registry is
// already only the top festivals, so "the next big one" is the soonest of it.
// kind: "saved" (one of yours) or "next" (the soonest anyone can open).
function _landingCountdownTarget(ordered, savedIds, now, plus) {
  const ids = savedIds || [];
  const phase = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  const list = (ordered || []).filter(f => f && f.config && typeof f.config.startMs === "number"
    && typeof f.config.endMs === "number" && landingCanEnter(f, now, plus));
  const soonest = (arr) => arr.filter(f => phase(f) === "upcoming").sort((a, b) => a.config.startMs - b.config.startMs)[0];
  const mine = list.filter(f => ids.includes(f.config.id));
  const pick = mine.find(f => phase(f) === "live") || soonest(mine);
  if (pick) return { entry: pick, kind: "saved" };
  const any = list.find(f => phase(f) === "live") || soonest(list);
  return any ? { entry: any, kind: "next" } : null;
}

// A festival that is listed but not open in the app yet opens its own page.
// The pages are not in the iOS bundle, so the app opens the site's copy.
function landingOpenFestivalPage(id) {
  if (!/^[a-z0-9-]+$/.test(String(id || ""))) return;
  const native = !!window.Capacitor?.isNativePlatform?.();
  if (native) window.open(`https://plursky.com/f/${id}/`, "_blank", "noopener");
  else window.location.assign(`/f/${id}/`);
}

// One date range never splits across lines ("Dec 18–" / "20, 2026" read as
// broken); a row can still break between ranges, at ", " or " & ", so
// Summerfest's three blocks still fit a 320px phone. The row's name already
// ends in its year ("BottleRock Napa Valley 2027"), so a date line inside
// one year drops it: shorter, and no "2027" left alone on a line.
function landingKeepDates(dates, name) {
  let s = String(dates);
  const years = s.match(/\b20\d\d\b/g) || [];
  const tail = s.match(/,\s*(20\d\d)\s*$/);
  if (years.length === 1 && tail && new RegExp(`\\b${tail[1]}\\s*$`).test(String(name || ""))) s = s.slice(0, tail.index);
  // A range across months ("Apr 30 – May 1") may break after its dash,
  // never before it.
  return s
    .replace(/([A-Z][a-z]{2}) (\d)/g, "$1\u00a0$2")
    .replace(/ – /g, "\u00a0\u2013 ")
    .replace(/–/g, "\u2060\u2013\u2060");
}

function _LandingFestivalCard({ entry, saved, memoryCount, onEnter, onUpsell, plus }) {
  const now = Date.now();
  const st = _landingFestivalState(entry, now, plus);
  const c = entry.config;
  // An upsell row is locked as a DESTINATION and live as an OFFER: disabling
  // it is what made the row a dead end with nothing to tap.
  const dead = st.locked && !st.upsell && !st.preview;
  return (
    <button
      onClick={() => { if (st.upsell) onUpsell?.(c.id, entry); else if (st.preview) landingOpenFestivalPage(c.id); else if (!st.locked) onEnter(c.id); }}
      disabled={dead}
      data-landing-row={c.id}
      className="lp-row"
      aria-label={`${c.name}. ${st.label}.${st.upsell ? " Opens the Plursky+ offer." : ""}${st.preview ? " Opens its festival page." : ""}${saved ? " Saved." : ""}${memoryCount ? ` ${memoryCount} memories.` : ""}`}
      style={{
        width: "100%", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 12px",
        minHeight: 72, padding: "10px 0",
        background: "transparent", border: "none",
        borderBottom: "1px solid var(--line)",
        color: "var(--ink)", textAlign: "left", fontFamily: "inherit",
        cursor: dead ? "default" : "pointer",
      }}>
      {/* A row that is not open yet reads quieter by COLOUR: dimming the row
          with opacity took its text below AA in both modes (2.49:1 in Light),
          which nobody saw while the gate's "landing" screen was really Today.
          Only the picture keeps the dim. */}
      {typeof FestivalThumb === "function" ? <span style={{ flexShrink: 0, display: "flex", opacity: dead ? 0.55 : st.upsell ? 0.8 : 1 }}><FestivalThumb entry={entry} /></span> : null}
      <div style={{ flex: "1 1 200px", minWidth: 0 }}>
        {/* Everything on this row WRAPS. At 320px "Henry Maier Festival Park ·
            Milwaukee, WI" pushed the row 42px wide and the card panned
            sideways; a clipped festival name or venue is also an ambiguous
            row, and the full value is nowhere else on this screen.

            The date does NOT get nowrap: Summerfest prints three blocks, and
            one unbreakable 234px date string in a 192px column was the entire
            42px overflow. A date range that wraps beats a card that pans. */}
        <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
          <span data-fit-words data-fit-min="13" style={{ fontSize: 17, lineHeight: 1.29, fontWeight: 600, minWidth: 0, color: dead || st.upsell ? "var(--ink-2)" : undefined }}>{c.name}</span>
          {saved && (
            <span aria-hidden="true" title="Saved" style={{ flexShrink: 0, fontSize: 12, color: "var(--signal-ink)" }}>★</span>
          )}
        </div>
        <div data-fit-words data-fit-min="11" style={{ fontSize: 13, lineHeight: 1.38, color: "var(--text-2)", minWidth: 0 }}>
          {c.location}{c.dates ? " · " : ""}{c.dates ? landingKeepDates(c.dates, c.name) : null}
        </div>
        {/* EXACT-festival count only. Absent means "none for this festival",
            never "none anywhere" and never another festival's total. */}
        {memoryCount > 0 && (
          <div style={{ marginTop: 2, fontSize: 13, lineHeight: 1.38, color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>
            {memoryCount} {memoryCount === 1 ? "memory" : "memories"}
          </div>
        )}
      </div>
      {/* The state, right-aligned (Item 6): filled = open, accent outline =
          lineup in with times to come, neutral outline = closed or over. The
          name column keeps a 200px basis: when the chip would squeeze it below
          that (phones, or large text), the chip drops to its own line, still
          at the right edge, so a name takes at most two lines. 150px held on
          this Mac but not on CI, where a classic scrollbar and the runner's
          glyphs left "Beyond Wonderland at The Gorge 2027" three lines at 390.
          The chip wraps between words inside its 118px cap, but never narrower
          than its longest word (min-content beats max-width): at 200% text
          "Happening" alone is ~135px, so the capped chip panned +19 the day
          EDC Orlando went live. Normal text never reaches the cap's limit. */}
      <span data-landing-chip={st.chip} className={`landing-chip landing-chip-${st.chip}`} style={{ marginLeft: "auto", minWidth: "min-content" }}>{st.label}</span>
    </button>
  );
}

// The search placeholder, whole or shortened. At 320 with large text the
// full string runs past the field's padding and the iPhone cuts it; measure
// it in the field's own font and fall back to "Search" only when it does not
// fit, so every width that fits today reads exactly as before.
// Returns [placeholder, ref]; a callback ref, so the measuring starts
// whenever the field mounts.
function useFittedPlaceholder(full, short) {
  const [text, setText] = React.useState(full);
  const [el, ref] = React.useState(null);
  React.useEffect(() => {
    if (!el) return;
    const ctx = document.createElement("canvas").getContext("2d");
    const fit = () => {
      const cs = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      setText(room > 0 && ctx.measureText(full).width > room ? short : full);
    };
    fit();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    // A font-size change on the field itself does not resize it (min-height
    // holds), so watch its style too. Under Reduce Motion every element has a
    // 0.01ms `transition: all`, so the size the observer reads is still the
    // old one; measure again when the transition ends.
    const mo = new MutationObserver(fit);
    mo.observe(el, { attributes: true, attributeFilter: ["style", "class"] });
    el.addEventListener("transitionend", fit);
    window.addEventListener("resize", fit);
    document.fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      ro?.disconnect(); mo.disconnect();
      el.removeEventListener("transitionend", fit);
      window.removeEventListener("resize", fit);
      document.fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [el, full, short]);
  return [text, ref];
}

// ── Poster wall: the festivals after the spotlight, as print posters ──
// Nano Banana concept chooser-B (Jacob, 2026-12-09: full autonomy, "All looks
// great"). The spotlight shows the next festivals as photos; the ones after
// it (and any without a photo) follow as a wall of 1980s print posters, each
// in its own registry accent, with a striped sun and a days-to-go sticker.
// Drawn in CSS: no festival's marks, no artwork. Only enterable festivals, so
// every poster opens; Browse below still lists every festival exactly once.
// The poster's paper and ink: ink or cream on the festival's own accent,
// whichever contrasts more, with a 4.8:1 floor (AA plus room for the grid
// lines). A mid-tone accent that neither reaches (a bright purple gives
// 4.41:1 either way) is darkened toward the print ink until cream does.
function _posterColors(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  const base = m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4), 16)] : [136, 215, 200];
  const lum = (c) => { const v = c.map(x => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const INK = [26, 24, 20], CREAM = [243, 234, 214], hexOf = (c) => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  if (ratio(base, INK) >= 4.8) return { bg: hexOf(base), ink: "#1A1814" };
  if (ratio(base, CREAM) >= 4.8) return { bg: hexOf(base), ink: "#F3EAD6" };
  for (let t = 0.05; t <= 1; t += 0.05) {
    const c = base.map((v, i) => v + (INK[i] - v) * t);
    if (ratio(c, CREAM) >= 4.8) return { bg: hexOf(c), ink: "#F3EAD6" };
  }
  return { bg: "#1A1814", ink: "#F3EAD6" };
}
function _posterWallPicks(ordered, now, plus, skip, max = 6) {
  const phase = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  return (ordered || []).filter(f => {
    const ph = phase(f);
    return (ph === "live" || ph === "upcoming") && landingCanEnter(f, now, plus) && !skip.has(f.config.id);
  }).slice(0, max);
}
function LandingPosterWall({ ordered, now, plus, onEnter }) {
  const skip = new Set(_spotlightPicks(ordered, now, plus).map(f => f.config.id));
  const picks = _posterWallPicks(ordered, now, plus, skip);
  if (picks.length < 2) return null;
  return (
    <section data-landing-posters aria-label="Later on the calendar" style={{ marginTop: 22 }}>
      <h2 className="duo-sect" style={{ margin: "0 0 10px" }}>Later on the calendar</h2>
      <div className="pw-grid">
        {picks.map(f => {
          const c = f.config;
          const { bg: accent, ink } = _posterColors(f.accent);
          const when = _spotlightWhen(f, now);
          const days = c.startMs ? Math.floor((c.startMs - now) / 86400000) : null;
          const title = String(c.name || c.shortName || "").replace(/\s+(19|20)\d{2}$/, "");
          const year = (/(19|20)\d{2}$/.exec(c.name || "") || [""])[0];
          return (
            <button key={c.id} data-landing-poster={c.id} className="pw-card" onClick={() => onEnter(c.id)}
              aria-label={`${c.name}. ${when.label}. ${c.location || ""}`}
              style={{ "--pw": accent, "--pw-ink": ink }}>
              <span className="pw-art" aria-hidden="true"><span className="pw-sun" /></span>
              {/* Sized to the card (container units) and its longest word (--pw-fit), so a name never breaks mid-word or pans, at any text size. */}
              <span className="pw-name" style={{ "--pw-fit": `${(120 / Math.max(6, ...title.split(/\s+/).map(w => w.length))).toFixed(1)}cqi` }}>{title}</span>
              {year && <span className="pw-year" aria-hidden="true">{year}</span>}
              <span className="pw-meta">{c.dates || ""}</span>
              <span className="pw-sticker" aria-hidden="true">
                {days != null && days >= 1 && !when.live ? <><b>{days}</b>{days === 1 ? "DAY TO GO" : "DAYS TO GO"}</> : <b className="pw-now">{when.label}</b>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// ── Spotlight: the next festivals, as photographs ──
// Jake, Nov 17: "make everything top tier with a wow factor". The front door
// was a text list; the first thing on it is now the next few festivals you
// can actually walk into, each as its ledger photo (data/festival-art.js
// `card`), swipeable, with how soon it starts. Only enterable festivals with a
// card are shown: a locked or art-less festival stays in Browse below, which
// still lists every festival exactly once. A licensed photo carries the shared
// PhotoCredit under its card (a link cannot live inside the card's button).
function _spotlightWhen(entry, now) {
  const phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  if (phase === "live") return { live: true, label: "Happening now" };
  const start = entry?.config?.startMs;
  if (!start) return { live: false, label: entry?.config?.dates || "Upcoming" };
  // Calendar days to the first printed day (_festivalDaysToGo, data.jsx), not
  // whole 24-hour periods to startMs: startMs is gates for some festivals and
  // local midnight for others, which put DWP and Tomorrowland Thailand (both
  // Dec 11-13) a day apart side by side (board W02). Hours only on the day.
  const ms = start - now;
  const cal = typeof _festivalDaysToGo === "function" ? _festivalDaysToGo(entry.config, now) : null;
  const days = cal == null || cal < 0 ? Math.floor(ms / 86400000) : cal;
  if (days <= 0) {
    const hrs = Math.floor(ms / 3600000);
    return { live: false, label: hrs > 0 ? `In ${hrs} hr` : "Starting soon" };
  }
  if (days === 1) return { live: false, label: "Tomorrow" };
  if (days < 14) return { live: false, label: `In ${days} days` };
  if (days < 63) return { live: false, label: `In ${Math.round(days / 7)} weeks` };
  return { live: false, label: `In ${Math.round(days / 30.4)} months` };
}
function _spotlightPicks(ordered, now, plus, max = 8) {
  const phase = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  return (ordered || []).filter(f => {
    const ph = phase(f);
    if (ph !== "live" && ph !== "upcoming") return false;
    if (!landingCanEnter(f, now, plus)) return false;
    const rec = typeof festivalArtFor === "function" ? festivalArtFor(f.config.id) : null;
    return !!(rec && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card || ""));
  }).slice(0, max);
}
function LandingSpotlight({ ordered, now, plus, onEnter }) {
  const picks = _spotlightPicks(ordered, now, plus);
  if (picks.length === 0) return null;
  return (
    <section data-landing-spotlight aria-label="Coming up" className="lp-spot">
      <div className="lp-sect">
        <h2 data-fit-words data-fit-min="14">Coming up</h2>
        {picks.length > 1 && <span aria-hidden="true" className="np-mono">Swipe →</span>}
      </div>
      <div className="spot-rail">
        {picks.map((f, i) => {
          const c = f.config;
          const rec = festivalArtFor(c.id);
          const when = _spotlightWhen(f, now);
          // Full name without the trailing year: "DWP" or "LAN" means nothing
          // to someone who has not been yet. Long names step down a size.
          const spotTitle = String(c.name || c.shortName || "").replace(/\s+(19|20)\d{2}$/, "");
          const credit = rec.author && rec.licenseId && rec.licenseUrl
            ? { author: rec.author, sourceUrl: rec.sourcePage, license: rec.licenseId, licenseUrl: rec.licenseUrl, changes: rec.changes }
            : null;
          return (
            <div key={c.id} className="spot-item" style={{ animationDelay: `${Math.min(i, 5) * 70}ms` }}>
              <button
                data-landing-spot={c.id}
                className="spot-card"
                onClick={() => onEnter(c.id)}
                aria-label={`${c.name}. ${when.label}. ${c.location || ""}`}>
                {/* The photo and its scrim are clipped in their own box, so the card itself never hides text and grows with it at large type. */}
                <span className="spot-media" aria-hidden="true">
                  <img src={`./${rec.card}`} alt="" decoding="async" loading={i < 2 ? "eager" : "lazy"} />
                  <span className="spot-scrim" />
                </span>
                <span className={`spot-when${when.live ? " live" : ""}`}>{when.live && <i aria-hidden="true" />}<span>{when.label}</span></span>
                <span className="spot-text">
                  <span className={`spot-name${spotTitle.length > 16 ? " long" : ""}`}>{spotTitle}</span>
                  <span className="spot-meta">{c.location}{c.dates ? " · " + c.dates : ""}</span>
                </span>
              </button>
              {credit && typeof PhotoCredit === "function" && (
                <PhotoCredit className="spot-credit" credit={credit} style={{ padding: "0 2px", lineHeight: 1.35, overflowWrap: "anywhere" }} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ── Get the app (web only) ───────────────────────────────────────────
// Plursky's best parts (the camera-roll scan, Shazam, set alerts with the
// screen locked) live in the iPhone app, and the web never said so outside
// the paywall. This quiet card under the landing's title points web visitors
// at the App Store. It stays away where it would be noise:
//   - inside the iPhone app itself,
//   - on Android (the app is iPhone only),
//   - in iPhone Safari, where index.html's Smart App Banner
//     (apple-itunes-app) already offers the app; in-app browsers such as
//     Instagram's or TikTok's show no Smart App Banner, so they get this card,
//   - for GET_APP_HIDE_DAYS after someone closes it.
// scripts/test-get-app-banner.mjs pins each case.
const GET_APP_DISMISS_KEY = "plursky_get_app_dismissed_at";
const GET_APP_HIDE_DAYS = 30;
function _getAppBannerVisible(ua, isNative, dismissedAt, now) {
  if (isNative) return false;
  ua = String(ua || "");
  if (/Android/i.test(ua)) return false;
  const ios = /iPhone|iPad|iPod/.test(ua);
  // Safari on iOS: "Safari" in the agent and none of the other browsers'
  // or apps' markers (they all also say Safari).
  const iosSafari = ios && /Safari\//.test(ua)
    && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Line\//.test(ua);
  if (iosSafari) return false;
  const t = Number(dismissedAt);
  if (Number.isFinite(t) && t > 0 && now - t < GET_APP_HIDE_DAYS * 86400000) return false;
  return true;
}
function GetTheAppCard() {
  const [show, setShow] = React.useState(() => {
    let dismissedAt = null;
    try { dismissedAt = localStorage.getItem(GET_APP_DISMISS_KEY); } catch {}
    return _getAppBannerVisible(navigator.userAgent, !!window.Capacitor?.isNativePlatform?.(), dismissedAt, Date.now());
  });
  if (!show) return null;
  const href = typeof _appStoreUrl === "function" ? _appStoreUrl() : "https://apps.apple.com/app/plursky-live/id6768888507";
  const close = () => {
    try { localStorage.setItem(GET_APP_DISMISS_KEY, String(Date.now())); } catch {}
    setShow(false);
  };
  return (
    <aside data-get-app="" aria-label="Plursky for iPhone" className="lp-app">
      {/* Text takes the row until it would fall under ~11em, then the button
          wraps below it, so at 200% text on a narrow phone nothing pans. */}
      <div style={{ flex: "1 1 11em", minWidth: 0 }}>
        <p className="lp-app-t">Plursky is better on iPhone</p>
        <p className="lp-app-s">
          Find your photos from every festival since 2010, Shazam a set, and get set alerts.
        </p>
      </div>
      <a href={href} target="_blank" rel="noopener" data-get-app-link="" className="lp-app-go">Get the app <span aria-hidden="true">↗</span></a>
      <button onClick={close} aria-label="Hide for now" data-get-app-close="" className="lp-app-x">×</button>
    </aside>
  );
}

function GeneralLandingScreen({ state, setState }) {
  const [savedIds, setSavedIds] = React.useState(readSavedFestivals);
  const [q, setQ] = React.useState("");
  // The finder's two filters. "all"/"any" show every festival, as before.
  const [region, setRegion] = React.useState("all");
  const [month, setMonth] = React.useState("any");
  const [searchPlaceholder, searchRef] = useFittedPlaceholder("Search festivals", "Search");
  // Same offer sheet and the same feature string the FestivalSwitcher uses,
  // so early access is sold in one voice from both doors.
  const [plusOpen, setPlusOpen] = React.useState(false);
  // Held in state and refreshed on "plursky-plus-change" (see _setPlusSub):
  // a render-time snapshot kept a restored subscriber locked out until the
  // next launch, and kept a lapsed one walking in.
  const [plus, setPlus] = React.useState(() => !!window._isPlusSub?.());
  React.useEffect(() => {
    const refresh = () => setPlus(!!window._isPlusSub?.());
    window.addEventListener("plursky-plus-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("plursky-plus-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  const [moments, setMoments] = React.useState(() => {
    try { return typeof _readMoments === "function" ? _readMoments() : {}; } catch { return {}; }
  });

  // Saved state can change from the festival page (the Save control lives
  // there), so mirror it rather than reading once.
  React.useEffect(() => {
    const refresh = () => setSavedIds(readSavedFestivals());
    window.addEventListener("plursky-saved-festivals-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("plursky-saved-festivals-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  React.useEffect(() => {
    const refresh = () => { try { setMoments(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);

  const now = Date.now();
  const registry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).filter(f => f && f.config && f.config.id);
  // REUSE the registry's own ordering. A second sort here would be a second
  // festival truth, and the two would drift.
  const ordered = typeof _sortFestivalsForSwitcher === "function"
    ? _sortFestivalsForSwitcher(registry, now)
    : registry;
  const activeId = (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG) ? FESTIVAL_CONFIG.id : null;

  const counts = React.useMemo(() => {
    const m = {};
    for (const f of registry) m[f.config.id] = festivalMemoryCount(f.config.id, moments);
    return m;
  }, [moments, registry.length]);
  const orphanCount = React.useMemo(() => {
    const u = unattributedMoments(moments);
    return (typeof _dedupeByMedia === "function" ? _dedupeByMedia(u) : u).length;
  }, [moments]);

  // ENTERING is not SAVING. This only changes which festival the scoped
  // screens show, and lands on that festival's Today screen — and it refuses
  // a festival the screen would not let you into, because a handler that
  // trusts its callers is a lock every future caller can forget to check.
  const enterFestival = React.useCallback((id, tab = undefined) => {
    const entry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : [])
      .find(f => f && f.config && f.config.id === id);
    // Entitlement is re-read at ACTION time, not taken from the paint.
    if (entry && !landingCanEnter(entry, Date.now(), !!window._isPlusSub?.())) {
      if (entry.previewOnly) setPlusOpen(true);
      return;
    }
    if (id && activeId && id !== activeId && typeof setActiveFestivalAndReload === "function") {
      // The reload re-resolves the active festival; record the destination so
      // the boot after it does not bounce back to General Home.
      try { sessionStorage.setItem("plursky_landing_entered", id); } catch {}
      setActiveFestivalAndReload(id, tab && tab !== "home" ? { tab } : undefined);
      return;
    }
    setState(s => ({ ...s, tab: tab || "home", artist: null }));
  }, [activeId, setState]);

  // "Review" must open where the counted records ARE. Memories is scoped to
  // the active festival, so opening the active one hid every unsettled record
  // parked under another festival. Go to the festival holding the most of
  // them (never-stamped records are only visible from the active festival,
  // so they vote for it), on its Memories tab.
  const openUnsettled = React.useCallback(() => {
    const tally = new Map();
    for (const m of unattributedMoments(moments)) {
      const id = m.festivalId || activeId;
      if (id) tally.set(id, (tally.get(id) || 0) + 1);
    }
    let target = activeId, best = -1;
    for (const [id, n] of tally) if (n > best) { best = n; target = id; }
    const entry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : [])
      .find(f => f && f.config && f.config.id === target);
    const canGo = entry && typeof festivalCanBeActive === "function" && festivalCanBeActive(entry);
    if (target && target !== activeId && canGo && typeof setActiveFestivalAndReload === "function") {
      // ?tab=memories is a validated deep link, so the boot after the reload
      // lands on Memories inside that festival instead of General Home.
      setActiveFestivalAndReload(target, { tab: "memories" });
      return;
    }
    setState(s => ({ ...s, tab: "memories", artist: null }));
  }, [moments, activeId, setState]);

  const saved = ordered.filter(f => savedIds.includes(f.config.id));
  const term = q.trim().toLowerCase();
  const matches = (f) => (!term
    || `${f.config.name} ${f.config.location || ""}`.toLowerCase().includes(term))
    && (region === "all" || _festivalRegion(f) === region)
    && (month === "any" || _festivalMonthKey(f) === month);
  // Every registry entry appears EXACTLY ONCE in Browse, using the existing
  // phase rules. Saved rows are a shortcut above, not a removal from Browse —
  // hiding them there would make the search claim the festival does not exist.
  const browse = ordered.filter(matches);
  const phaseOf = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  // What the finder counts: festivals still to come (live or upcoming).
  const comingUp = ordered.filter(f => { const ph = phaseOf(f); return ph === "live" || ph === "upcoming"; });
  const filtered = region !== "all" || month !== "any";
  const regionLabel = (_LANDING_REGIONS.find(r => r.id === region) || {}).label;
  const monthLabel = month === "any" ? "" : `${_MONTH_SHORT[+month.slice(5) - 1]} ${month.slice(0, 4)}`;
  const groups = [
    { label: "Happening now", fests: browse.filter(f => phaseOf(f) === "live") },
    { label: "Upcoming",      fests: browse.filter(f => phaseOf(f) === "upcoming") },
    { label: "Dates TBA",     fests: browse.filter(f => phaseOf(f) === "tba") },
    { label: "Past",          fests: browse.filter(f => phaseOf(f) === "ended") },
  ].filter(g => g.fests.length > 0);

  const card = (f) => (
    <_LandingFestivalCard
      key={f.config.id}
      entry={f}
      plus={plus}
      saved={savedIds.includes(f.config.id)}
      memoryCount={counts[f.config.id] || 0}
      onEnter={enterFestival}
      onUpsell={() => setPlusOpen(true)}
    />
  );

  const primary = _landingPrimary(ordered, savedIds, now, plus);
  const countdown = _landingCountdownTarget(ordered, savedIds, now, plus);
  // The ticket carries its own button; the plain one stays only when it goes
  // somewhere else (a saved festival that has ended, say).
  const showPrimary = primary && !(countdown && countdown.entry === primary);
  // The four things every festival does, opened in the festival the screen
  // leads with: the ticket's, else the primary, else the browse list.
  const lead = (countdown && countdown.entry) || primary || null;
  const browseRef = React.useRef(null);
  const toBrowse = () => { try { browseRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch {} };
  const go = (tab) => () => (lead ? enterFestival(lead.config.id, tab) : toBrowse());
  const steps = [
    { id: "people", title: ["Pick your", "people."], aria: "Pick your people: open the lineup", sub: "Find the artists you came for.", onClick: go("lineup") },
    { id: "night", title: ["Follow", "your night."], aria: "Follow your night: open the festival", sub: "Your saved sets, in order, hour by hour.", onClick: go("home") },
    { id: "playlist", title: ["Build your", "playlist."], aria: "Build your playlist: open Music", sub: "Take the lineup's music with you.", onClick: go("spotify") },
    { id: "gallery", title: ["Create your", "gallery."], aria: "Create your gallery: open Memories", sub: "Keep every festival's photos together.", onClick: go("memories") },
  ];
  const leadName = lead ? (typeof duoFestivalName === "function" ? duoFestivalName(lead.config.name) : lead.config.name) : null;
  const upcomingCount = comingUp.length;

  if (plusOpen && typeof PlusSheet === "function") {
    return <PlusSheet feature="early festival access" onClose={() => setPlusOpen(false)} />;
  }

  // Upcoming reads as a calendar: a month line over each month's rows, while
  // no month is picked (a picked month is already one month).
  const rowsFor = (g) => {
    if (g.label !== "Upcoming" || month !== "any") return g.fests.map(card);
    const out = []; let last = null;
    for (const f of g.fests) {
      const k = _festivalMonthKey(f);
      if (k && k !== last) {
        last = k;
        const n = g.fests.filter(x => _festivalMonthKey(x) === k).length;
        out.push(
          <div key={"m-" + k} className="lp-month np-mono" data-landing-month-line={k}>
            <span>{_MONTH_SHORT[+k.slice(5) - 1]} {k.slice(0, 4)}</span><span>{n}</span>
          </div>
        );
      }
      out.push(card(f));
    }
    return out;
  };

  return (
    <ScreenFrame bg="var(--paper)">
      <ScrollBody className="np lp" data-landing-print style={{ padding: "calc(var(--top-pad, 0px) + 4px) 0 calc(96px + env(safe-area-inset-bottom, 0px))", ...(typeof npSchemeVars === "function" ? npSchemeVars() : {}) }}>
        <div className="lp-sheet">
        <LandingNight>
        <header className="np-head lp-head">
          <h1 className="np-mono-m lp-mark">Plursky</h1>
          <span className="lp-count">{upcomingCount ? `${upcomingCount} festivals coming up` : `${registry.length} festivals`}</span>
        </header>

        <div className="lp-top">
          <section className="lp-hero" aria-label="Plursky">
            <h2 className="lp-word" data-fit-words data-fit-min="40">Pick a<br />festival.</h2>
            <p className="np-body lp-lede">Plan the night, live it, and keep it.</p>
            {showPrimary && (
              <button type="button" className="np-act" onClick={() => enterFestival(primary.config.id)}>
                <span>{phaseOf(primary) === "live" ? `Open ${primary.config.name}` : `Plan ${primary.config.name}`}</span>
                <span aria-hidden="true">↗</span>
              </button>
            )}
          </section>

          {countdown && <LandingNextUp target={countdown} onEnter={enterFestival} />}
        </div>

        <section className="lp-four" aria-label="Every festival, four steps">
          <div className="lp-sect">
            <h2 data-fit-words data-fit-min="14">Every festival, four steps</h2>
            {leadName && <span className="np-mono">Starts with {leadName}</span>}
          </div>
          {typeof NpJourney === "function" && <NpJourney steps={steps} />}
        </section>
        </LandingNight>

        <GetTheAppCard />

        {!term && <LandingSpotlight ordered={ordered} now={now} plus={plus} onEnter={enterFestival} />}

        {/* ── Saved festivals ──────────────────────────────────────────── */}
        <div className="lp-sect"><h2 data-fit-words data-fit-min="14">Saved festivals</h2>{saved.length > 0 && <span className="np-mono">{saved.length}</span>}</div>
        <div className="lp-pad">
          {saved.length > 0 ? <div className="lp-rows">{saved.map(card)}</div> : (
            <p className="np-body lp-empty">Open a festival and tap the ☆ at the top to keep it here.</p>
          )}

          {/* Media with no settled festival is surfaced, never silently filed
              under one. It is the landing's face of Needs Review, and it counts
              a declared guess as unsettled — an "unresolved" attribution is the
              app admitting it does not know. */}
          {orphanCount > 0 && (
            <button onClick={openUnsettled} className="lp-review">
              ⚑ {orphanCount} {orphanCount === 1 ? "memory is" : "memories are"} not confirmed to a festival · Review
            </button>
          )}
        </div>

        {/* ── Browse ───────────────────────────────────────────────────── */}
        <div className="lp-sect" ref={browseRef}><h2 data-fit-words data-fit-min="14">Browse festivals</h2><span className="np-mono">{registry.length}</span></div>
        <div className="lp-pad">
          {!term && (
            <LandingFinder upcoming={comingUp} region={region} setRegion={setRegion}
              month={month} setMonth={setMonth} now={now} />
          )}
          {filtered && (
            <div data-landing-filter-summary style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 10 }}>
              <span style={{ flex: 1, fontSize: 15, lineHeight: 1.33, color: "var(--text-2)" }}>
                {browse.length} {browse.length === 1 ? "festival" : "festivals"}
                {region !== "all" ? ` in ${regionLabel}` : ""}{monthLabel ? ` · ${monthLabel}` : ""}
              </span>
              <button onClick={() => { setRegion("all"); setMonth("any"); }} className="lp-chip">
                Show all
              </button>
            </div>
          )}
          <input
            ref={searchRef}
            data-landing-search
            className="lp-search"
            value={q}
            onChange={e => setQ(e.target.value)}
            type="search"
            aria-label="Search festivals"
            placeholder={searchPlaceholder}
          />
          {groups.length === 0 ? (
            <p className="np-body lp-empty">
              {term ? <>No festival matches “{q.trim()}”.</> : "No festival listed there yet."}
            </p>
          ) : groups.map(g => (
            <section key={g.label} className="lp-group">
              <h3 className="lp-gh"><span>{g.label}</span><span className="np-mono">{g.fests.length}</span></h3>
              <div className="lp-rows">{rowsFor(g)}</div>
            </section>
          ))}
        </div>
        <footer className="np-foot lp-foot">
          {/* The front door ends like a real product's: where to read the
              rules, how to reach a person, and the app. */}
          <nav className="lp-links" aria-label="About Plursky">
            <a href="https://plursky.com/welcome/" target="_blank" rel="noopener">Festival guides</a>
            {!window.Capacitor?.isNativePlatform?.() && (
              <a href={typeof PLURSKY_APP_STORE_URL === "string" ? PLURSKY_APP_STORE_URL : "https://apps.apple.com/us/app/plursky-live/id6768888507"} target="_blank" rel="noopener">iPhone app</a>
            )}
            <a href="https://plursky.com/privacy" target="_blank" rel="noopener noreferrer">Privacy</a>
            <a href="https://plursky.com/terms" target="_blank" rel="noopener noreferrer">Terms</a>
            <a href="mailto:hello@plursky.com">Contact</a>
          </nav>
          <span className="np-mono">Plursky · every festival, one look</span>
          <span className="np-barcode" aria-hidden="true" style={typeof npBarcode === "function" ? { background: npBarcode("plursky-landing") } : undefined} />
        </footer>
        </div>
      </ScrollBody>
    </ScreenFrame>
  );
}

// The landing's lead: the next festival as a print ticket, in the same
// language as every festival's Today poster (the accent is a thin rule, the
// countdown sits in the archive's stat cells, the fold is the button). It
// ticks once a minute, on the minute, like the poster it replaces.
// One field over one night. The same view is shot at dusk, midnight and
// sunrise; it stays put behind the landing's first screens while they scroll,
// and the hour moves on with the page. The pictures are Plursky's own artwork
// and show no real place or event.
const LANDING_NIGHT = ["night-dusk.webp", "night-peak.webp", "night-dawn.webp"];
function _landingNightMix(t) {
  const x = Math.max(0, Math.min(1, t));
  const ease = (a, b) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  return { peak: ease(0.06, 0.32), dawn: ease(0.8, 0.98) };
}
function LandingNight({ children }) {
  const ref = React.useRef(null);
  const film = React.useRef(null);
  // The ribbons move only for people who have not asked for less motion or data,
  // and never while the battery saver is on. The four-second film plays once
  // and rests on its last frame: it has no pause button, so it may not loop.
  const { active: saving } = useBatterySaver();
  const [allowed] = React.useState(() => {
    try { return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !(navigator.connection && navigator.connection.saveData); } catch { return false; }
  });
  const moving = allowed && !saving;
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let sc = el.parentElement;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    const target = sc || window;
    let raf = 0;
    const paint = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const top = sc ? sc.getBoundingClientRect().top : 0;
      const h = sc ? sc.clientHeight : window.innerHeight;
      const m = _landingNightMix((top - r.top) / Math.max(1, r.height - h));
      el.style.setProperty("--peak", m.peak.toFixed(3));
      el.style.setProperty("--dawn", m.dawn.toFixed(3));
      const v = film.current;
      if (v) { if (m.peak >= 1) v.pause(); else if (v.paused && !v.ended) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } }
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(paint); };
    paint();
    target.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { cancelAnimationFrame(raf); target.removeEventListener("scroll", on); window.removeEventListener("resize", on); };
  }, []);
  return (
    <div className="lp-night" ref={ref} data-landing-night>
      <div className="lp-frame" aria-hidden="true"><div className="lp-sky">
        {moving && <video ref={film} src="./night-dusk.mp4" muted playsInline autoPlay preload="auto" disablePictureInPicture onPlaying={(e) => { e.currentTarget.style.opacity = 1; }} />}
        {LANDING_NIGHT.map((f, i) => <img key={f} src={`./${f}`} alt="" decoding="async" loading={i ? "lazy" : "eager"} fetchpriority={i ? "low" : "high"} />)}
      </div></div>
      <div className="lp-over">{children}</div>
    </div>
  );
}

function LandingNextUp({ target, onEnter }) {
  const entry = target && target.entry;
  const c = entry && entry.config;
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    let iv = null;
    const t = setTimeout(() => { setNow(Date.now()); iv = setInterval(() => setNow(Date.now()), 60000); }, 60000 - (Date.now() % 60000) + 50);
    const vis = () => { if (!document.hidden) setNow(Date.now()); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearTimeout(t); clearInterval(iv); document.removeEventListener("visibilitychange", vis); };
  }, []);
  const [photoFailed, setPhotoFailed] = React.useState(false);
  if (!c || typeof posterCountdownModel !== "function") return null;
  const m = posterCountdownModel(entry, now);
  if (!m) return null;
  const sk = typeof npAccent === "function" ? npAccent(c) : null;
  const rec = typeof festivalArtFor === "function" ? festivalArtFor(c.id) : null;
  const photo = !photoFailed && rec && rec.card && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card) ? rec.card : null;
  const live = m.phase === "live";
  const eyebrow = live ? "On now" : target.kind === "saved" ? "Your next festival" : "Next up";
  const words = typeof npWords === "function" ? npWords(c.name) : [{ w: c.name }];
  const shortName = typeof duoFestivalName === "function" ? duoFestivalName(c.name) : c.name;
  const nb = typeof npNoBreak === "function" ? npNoBreak : (x) => x;
  // A day or more out the model has no clock, only the calendar count: show that.
  const cells = m.cells && m.cells.length ? m.cells : [[m.unit, m.big]];
  return (
    <section className="np-poster lp-ticket" data-landing-countdown={c.id} data-np-accent={sk ? sk.acc : "none"}
      style={sk ? { "--np-rule": sk.acc } : undefined} aria-label={`${eyebrow}: ${c.name}`}>
      <div className="np-meta">
        <span className="np-mono">{eyebrow}</span>
        <span className="np-mono">Edition {m.year || ""}</span>
      </div>
      <h2 className="lp-tname" data-fit-words data-fit-min="24">
        {words.map((x, i) => <React.Fragment key={i}>{i ? " " : ""}{x.roman ? <span className="np-roman">{x.w}</span> : x.w}</React.Fragment>)}
      </h2>
      <div className="np-mono-m lp-tmeta">{nb(c.dates || "")}{m.place ? <><br />{m.place}</> : null}</div>
      <dl className="hist-stats lp-cells" aria-label={m.caption} style={{ gridTemplateColumns: `repeat(${Math.max(1, cells.length)},minmax(0,1fr))` }}>
        {cells.map(([k, v]) => <div key={k}><dt className="np-mono">{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {photo && (
        <figure className="np-photo lp-tphoto">
          <img src={`./${photo}`} alt="" decoding="async" onError={() => setPhotoFailed(true)} />
        </figure>
      )}
      <button type="button" className="np-cut lp-go" onClick={() => onEnter(c.id)}>
        <b>{live ? "Open" : "Plan"} {shortName}</b><span aria-hidden="true">↗</span>
      </button>
    </section>
  );
}

// Save/Unsave, for the FESTIVAL page. Saving never navigates; entering never
// saves. Both halves of that rule are asserted by the landing gate.
function FestivalSaveRow({ festivalId, name }) {
  const [saved, setSaved] = React.useState(() => isFestivalSaved(festivalId));
  React.useEffect(() => { setSaved(isFestivalSaved(festivalId)); }, [festivalId]);
  const label = saved ? `Saved: ${name || "this festival"} is in your saved festivals` : `Save ${name || "this festival"} to your saved festivals`;
  return (
    <MeRow
      onClick={() => { toggleSavedFestival(festivalId); setSaved(isFestivalSaved(festivalId)); }}
      aria-pressed={saved}
      aria-label={label}
      icon={saved ? "starFill" : "star"} accent={saved} chevron={false}
      title={saved ? "Saved" : "Save this festival"}
      sub={saved ? "Tap to remove" : "Keep it on your home screen"} />
  );
}
