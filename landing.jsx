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
  if (!entry.available && !entry.previewOnly) return { label: "Not open yet", tone: "muted", locked: true, chip: "neutral" };
  if (!entry.available && entry.previewOnly) {
    return plus
      ? { label: "Early access", tone: "signal", chip: "fill" }
      : { label: "Early access · Plursky+", tone: "muted", locked: true, upsell: true, chip: "neutral" };
  }
  if (phase === "live")  return { label: "Happening now", tone: "signal", chip: "fill" };
  if (phase === "ended") return { label: "Ended", tone: "muted", chip: "neutral" };
  if (phase === "tba")   return { label: "Dates TBA", tone: "muted", chip: "accent" };
  if (entry.scheduleTBA) return { label: "Lineup in · set times TBA", tone: "muted", chip: "accent" };
  return { label: "Open", tone: "muted", chip: "fill" };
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

function _LandingFestivalCard({ entry, saved, memoryCount, onEnter, onUpsell, plus }) {
  const now = Date.now();
  const st = _landingFestivalState(entry, now, plus);
  const c = entry.config;
  // An upsell row is locked as a DESTINATION and live as an OFFER: disabling
  // it is what made the row a dead end with nothing to tap.
  const dead = st.locked && !st.upsell;
  return (
    <button
      onClick={() => { if (st.upsell) onUpsell?.(c.id, entry); else if (!st.locked) onEnter(c.id, entry); }}
      disabled={dead}
      data-landing-row={c.id}
      aria-label={`${c.name}. ${st.label}.${st.upsell ? " Opens the Plursky+ offer." : ""}${saved ? " Saved." : ""}${memoryCount ? ` ${memoryCount} memories.` : ""}`}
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
          <span data-fit-words data-fit-min="13" style={{ fontSize: 17, lineHeight: 1.29, fontWeight: 600, minWidth: 0, color: st.locked ? "var(--ink-2)" : undefined }}>{c.name}</span>
          {saved && (
            <span aria-hidden="true" title="Saved" style={{ flexShrink: 0, fontSize: 12, color: "var(--signal-ink)" }}>★</span>
          )}
        </div>
        <div data-fit-words data-fit-min="11" style={{ fontSize: 13, lineHeight: 1.38, color: "var(--text-2)", minWidth: 0 }}>
          {c.location}{c.dates ? " · " : ""}{c.dates || null}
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
  // Counted the way the festival's own Today hero counts (whole days down),
  // so the card and the screen it opens never disagree by a day.
  const ms = start - now;
  const days = Math.floor(ms / 86400000);
  if (days <= 0) {
    const hrs = Math.floor(ms / 3600000);
    return { live: false, label: hrs > 0 ? `In ${hrs} hr` : "Starting soon" };
  }
  if (days === 1) return { live: false, label: "In 1 day" };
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
    <section data-landing-spotlight aria-label="Coming up" style={{ margin: "18px -16px 0" }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", padding: "0 16px" }}>
        <h2 className="duo-sect" style={{ margin: "0 0 10px" }}>Coming up</h2>
        {picks.length > 1 && <span aria-hidden="true" className="duo-sect" style={{ margin: "0 0 10px" }}>Swipe →</span>}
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
                onClick={() => onEnter(c.id, f)}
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
    <aside data-get-app="" aria-label="Plursky for iPhone" style={{
      position: "relative", marginTop: 14, padding: "12px 44px 12px 14px", borderRadius: 14,
      background: "var(--paper-2)", display: "flex", flexWrap: "wrap", alignItems: "center",
      gap: "10px 12px",
    }}>
      {/* Text takes the row until it would fall under ~11em, then the button
          wraps below it, so at 200% text on a narrow phone nothing pans. */}
      <div style={{ flex: "1 1 11em", minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 15, lineHeight: 1.33, fontWeight: 600, color: "var(--ink)" }}>
          Plursky is better on iPhone
        </p>
        <p style={{ margin: "2px 0 0", fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>
          Find your photos from every festival since 2010, Shazam a set, and get set alerts.
        </p>
      </div>
      <a href={href} target="_blank" rel="noopener" data-get-app-link="" style={{
        flex: "0 0 auto", display: "flex", alignItems: "center", minHeight: 44, padding: "0 14px",
        borderRadius: 12, background: "var(--signal)", color: "var(--on-signal)",
        fontSize: 15, fontWeight: 600, textDecoration: "none",
      }}>Get the app</a>
      <button onClick={close} aria-label="Hide for now" data-get-app-close="" style={{
        position: "absolute", top: 0, right: 0, width: 44, height: 44, padding: 0,
        background: "transparent", border: "none", color: "var(--text-2)",
        fontSize: 22, lineHeight: 1, cursor: "pointer", fontFamily: "inherit",
      }}>×</button>
    </aside>
  );
}

function GeneralLandingScreen({ state, setState }) {
  const [savedIds, setSavedIds] = React.useState(readSavedFestivals);
  const [q, setQ] = React.useState("");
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
  const enterFestival = React.useCallback((id) => {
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
      setActiveFestivalAndReload(id);
      return;
    }
    setState(s => ({ ...s, tab: "home", artist: null }));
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
  const matches = (f) => !term
    || `${f.config.name} ${f.config.location || ""}`.toLowerCase().includes(term);
  // Every registry entry appears EXACTLY ONCE in Browse, using the existing
  // phase rules. Saved rows are a shortcut above, not a removal from Browse —
  // hiding them there would make the search claim the festival does not exist.
  const browse = ordered.filter(matches);
  const phaseOf = (f) => (typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming");
  const groups = [
    { label: "Happening now", fests: browse.filter(f => phaseOf(f) === "live") },
    { label: "Upcoming",      fests: browse.filter(f => phaseOf(f) === "upcoming") },
    { label: "Dates TBA",     fests: browse.filter(f => phaseOf(f) === "tba") },
    { label: "Past",          fests: browse.filter(f => phaseOf(f) === "ended") },
  ].filter(g => g.fests.length > 0);

  // The board's section eyebrow (duo-sect): Space Grotesk caps.
  const eyebrow = { margin: "20px 0 6px" };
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
  const countdown = typeof PosterCountdown === "function" ? _landingCountdownTarget(ordered, savedIds, now, plus) : null;
  // The poster carries its own button; the plain one stays only when it goes
  // somewhere else (a saved festival that has ended, say).
  const showPrimary = primary && !(countdown && countdown.entry === primary);

  if (plusOpen && typeof PlusSheet === "function") {
    return <PlusSheet feature="early festival access" onClose={() => setPlusOpen(false)} />;
  }

  return (
    <Screen>
      <ScrollBody style={{ padding: "0 16px calc(96px + env(safe-area-inset-bottom, 0px))" }}>
        <header style={{ paddingTop: 10 }}>
          <h1 className="duo-title" style={{ margin: 0 }}>
            Plursky
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 15, lineHeight: 1.4, color: "var(--text-2)" }}>
            Pick a festival to plan it, live it, and keep it.
          </p>
        </header>

        <GetTheAppCard />

        {countdown && <PosterCountdown target={countdown} onEnter={enterFestival} />}

        {/* One clear primary action, answering "what can I do now?". */}
        {showPrimary && (
          <button
            onClick={() => enterFestival(primary.config.id)}
            style={{
              width: "100%", marginTop: 14, minHeight: 56, padding: "10px 16px",
              display: "flex", alignItems: "center", gap: 12,
              background: "var(--signal)", color: "var(--on-signal)",
              border: "none", borderRadius: 14, cursor: "pointer",
              textAlign: "left", fontFamily: "inherit",
            }}>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", fontSize: 17, lineHeight: 1.29, fontWeight: 600 }}>
                {phaseOf(primary) === "live" ? `Open ${primary.config.name}` : `Plan ${primary.config.name}`}
              </span>
              <span style={{ display: "block", fontSize: 13, lineHeight: 1.38, opacity: 0.85 }}>
                {phaseOf(primary) === "live" ? "Happening now" : primary.config.dates || "Upcoming"}
              </span>
            </span>
          </button>
        )}

        {!term && <LandingSpotlight ordered={ordered} now={now} plus={plus} onEnter={enterFestival} />}

        {/* ── Saved festivals ──────────────────────────────────────────── */}
        <h2 className="duo-sect" style={eyebrow}>Saved festivals</h2>
        {saved.length > 0 ? saved.map(card) : (
          <p style={{ margin: "6px 0 0", fontSize: 15, lineHeight: 1.4, color: "var(--text-2)" }}>
            Open a festival and tap Save to keep it here.
          </p>
        )}

        {/* Media with no settled festival is surfaced, never silently filed
            under one. It is the landing's face of Needs Review, and it counts
            a declared guess as unsettled — an "unresolved" attribution is the
            app admitting it does not know. */}
        {orphanCount > 0 && (
          <button
            onClick={openUnsettled}
            style={{
              width: "100%", marginTop: 12, minHeight: 44, padding: "10px 14px",
              display: "block", textAlign: "left", borderRadius: 14, cursor: "pointer",
              background: "var(--paper-2)", border: "none", color: "var(--warn)",
              fontSize: 15, lineHeight: 1.33, fontWeight: 600, fontFamily: "inherit",
            }}>
            ⚑ {orphanCount} {orphanCount === 1 ? "memory is" : "memories are"} not confirmed to a festival · Review
          </button>
        )}

        {/* ── Browse ───────────────────────────────────────────────────── */}
        <h2 className="duo-sect" style={eyebrow}>Browse festivals</h2>
        <input
          ref={searchRef}
          data-landing-search
          value={q}
          onChange={e => setQ(e.target.value)}
          type="search"
          aria-label="Search festivals"
          placeholder={searchPlaceholder}
          style={{
            width: "100%", boxSizing: "border-box", marginTop: 6, marginBottom: 2,
            minHeight: 44, padding: "0 14px", borderRadius: 14,
            background: "var(--paper-2)", border: "none", color: "var(--ink)",
            fontSize: 16, fontFamily: "inherit", outline: "none",
          }}
        />
        {groups.length === 0 ? (
          <p style={{ margin: "10px 0 0", fontSize: 15, lineHeight: 1.4, color: "var(--text-2)" }}>
            No festival matches “{q.trim()}”.
          </p>
        ) : groups.map(g => (
          <section key={g.label}>
            <h3 className="duo-sect" style={eyebrow}>{g.label}</h3>
            {g.fests.map(card)}
          </section>
        ))}
      </ScrollBody>
    </Screen>
  );
}

// Save/Unsave, for the FESTIVAL page. Saving never navigates; entering never
// saves. Both halves of that rule are asserted by the landing gate.
function FestivalSaveRow({ festivalId, name }) {
  const [saved, setSaved] = React.useState(() => isFestivalSaved(festivalId));
  React.useEffect(() => { setSaved(isFestivalSaved(festivalId)); }, [festivalId]);
  const label = saved ? `Saved — ${name || "this festival"} is on your home screen` : `Save ${name || "this festival"} to your home screen`;
  return (
    <button
      onClick={() => { toggleSavedFestival(festivalId); setSaved(isFestivalSaved(festivalId)); }}
      aria-pressed={saved}
      aria-label={label}
      className="duo-card"
      style={{
        width: "100%", minHeight: 52, marginBottom: 14, padding: "10px 16px",
        display: "flex", alignItems: "center", gap: 12, border: "none",
        color: "var(--ink)", cursor: "pointer", textAlign: "left", fontFamily: "inherit",
      }}>
      <span aria-hidden="true" style={{ fontSize: 16, color: saved ? "var(--signal-ink)" : "var(--text-2)" }}>
        {saved ? "★" : "☆"}
      </span>
      {/* Title over its line: side by side, a narrow phone squeezed the
          title to one word per line. */}
      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        <span style={{ fontSize: 15, lineHeight: 1.33, fontWeight: 600 }}>{saved ? "Saved" : "Save this festival"}</span>
        <span style={{ fontSize: 13, lineHeight: 1.38, color: "var(--text-2)" }}>{saved ? "Tap to remove" : "Keep it on your home screen"}</span>
      </span>
    </button>
  );
}
