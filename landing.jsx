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
  { id: "na",     label: "North America" },
  { id: "latam",  label: "Latin America" },
  { id: "europe", label: "Europe",        x: 192, y: 28 },
  { id: "africa", label: "Africa",        x: 200, y: 88 },
  { id: "apac",   label: "Asia & Pacific" },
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


// ONE eligibility policy, used by the row, the primary button and the enter
// handler. It used to live only in the row: `primary` fell back to saved[0]
// with no check at all, so a festival you saved while it was open (or while
// you had Plus) stayed the screen's most prominent action after it was gated,
// and tapping it walked straight in past the lock its own browse row showed.
function landingCanEnter(entry, now, plus) {
  if (!entry || !entry.config) return false;
  return !_landingFestivalState(entry, now, plus).locked;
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

// How soon a festival starts, in a few words.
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
