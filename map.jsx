// Hybrid map — top-down navigation (default) + ground-level peek when a stage is selected.
// Designed to feel like a real wayfinding app: glanceable, easy to meet friends, easy to route.

const _mapDebug = (() => { try { return localStorage.getItem("plursky-debug") === "1"; } catch { return false; } })();
const _mapLog = (...a) => { if (_mapDebug) console.log(...a); };

// ── Messaging ─────────────────────────────────────────────────
// Per-friend chat threads persisted in localStorage. Demo seed so the
// drawer feels alive; real backend would replace _fakeReply with a fetch.
const QUICK_REPLIES = [
  { tag: "OMW",          text: "🚀 omw" },
  { tag: "AT STAGE",     text: "📍 at the stage now" },
  { tag: "MEET TOTEM",   text: "🪧 meet at the totem?" },
  { tag: "WATER",        text: "💧 water break — back in 10" },
  { tag: "FOUND U",      text: "👀 i see you" },
  { tag: "NEED YOU",     text: "🆘 come find me" },
];

// Beside-style context-aware reply templates. Drafted from what we know
// (my stage, friend's stage, the next saved set, the live artist) so the
// chip row offers a relevant suggestion instead of a generic OMW. v1 is
// rule-based; a future iteration can call the Anthropic API to draft a
// real personalized message when online.

// The map card's words for a failure. The raw message stays in the console
// and on data-realmap-err-raw; a person reads what happened in plain words.
function _mapErrWords(err) {
  const m = String(err || "");
  if (m === "No network connection") return "Offline — no cached map for this festival yet";
  if (/webgl/i.test(m)) return "This browser can't draw the live map right now. Low Power Mode or an older browser can cause this.";
  if (/library|script/i.test(m)) return "The map didn't load. Check your connection and retry.";
  return "The map didn't load. Retry in a moment.";
}

// Black or white ink for text on an arbitrary hex fill (a stage colour),
// whichever clears WCAG AA. Stage colours are map-only and not mode tokens.
function _inkOnHex(hex) {
  let m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(hex || "").trim());
  if (!m) return "var(--ink)";
  const h6 = m[1].length === 3 ? m[1].split("").map(c => c + c).join("") : m[1];
  const n = parseInt(h6, 16), ch = [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#14121C" : "#FFFFFF";
}

function buildSmartReplies({ myStage, friendStage, nextSavedSet }) {
  const out = [];
  if (myStage) {
    out.push({
      tag: `AT ${myStage.short}`,
      text: `📍 at ${myStage.name} now — come find me`,
      smart: true,
    });
  }
  if (friendStage) {
    out.push({
      tag: `OMW TO ${friendStage.short}`,
      text: `🚀 omw to ${friendStage.name}`,
      smart: true,
    });
  }
  if (nextSavedSet) {
    const a = nextSavedSet.artist;
    const stage = STAGES.find(s => s.id === a.stage);
    const stageName = stage ? stage.name : "the stage";
    if (nextSavedSet.isLive) {
      out.push({
        tag: `${a.name.toUpperCase()} LIVE`,
        text: `🎧 ${a.name} is LIVE at ${stageName} — get over here`,
        smart: true,
      });
    } else if (nextSavedSet.minsUntil > 0 && nextSavedSet.minsUntil <= 90) {
      out.push({
        tag: `${a.name.toUpperCase()} ${nextSavedSet.minsUntil}M`,
        text: `${a.name} in ${nextSavedSet.minsUntil}m at ${stageName} — meet there?`,
        smart: true,
      });
    }
  }
  return out;
}
const _SEED_MSGS = {
  f1: [
    { from: "them", text: "yooo where you at??", ts: Date.now() - 1000*60*22 },
    { from: "me",   text: "kineticFIELD, by the totems", ts: Date.now() - 1000*60*19 },
    { from: "them", text: "🚀 omw", ts: Date.now() - 1000*60*4 },
  ],
  f2: [
    { from: "them", text: "trance hit different tonight 😭", ts: Date.now() - 1000*60*38 },
  ],
  f3: [],
  f4: [
    { from: "them", text: "circuitGROUNDS in 5", ts: Date.now() - 1000*60*8 },
  ],
};
function loadThread(friendId) {
  try {
    const raw = localStorage.getItem(`msg_${friendId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return _SEED_MSGS[friendId] || [];
}
function saveThread(friendId, msgs) {
  try { localStorage.setItem(`msg_${friendId}`, JSON.stringify(msgs.slice(-300))); return true; } catch { return false; }
}
// A message that waited and was then turned down: its bubble says so, in the
// stored thread and in one that is open.
const _notSent = (thread, sid) => thread.map(m => m.sid === sid && m.id == null ? { ...m, status: "failed" } : m);
function plurskyNotSent(friendId, sid) {
  saveThread(friendId, _notSent(loadThread(friendId), sid));
  window.dispatchEvent(new CustomEvent("plursky-not-sent", { detail: { friendId, sid } }));
}
window.plurskyNotSent = plurskyNotSent;
// Server rows into the thread on screen. Nothing already there is dropped: a
// message with an id is there once, and one sent from here that has no id yet
// becomes its server copy, each copy used once. The same words from long before
// (a quick reply sent last week) are another message: the server's numbers tell,
// or with none known yet, the times. A live one is new whatever the clock says.
const _msgNo = (id) => { const p = /^(d?)(\d+)$/.exec(id); return p && [p[1], +p[2]]; };
// The newest number a thread holds, of each kind read since the chat was opened
// (a stored thread alone may be behind what another phone has sent), or with no
// `heard`, of each kind stored at all.
function _threadAfter(thread, heard) {
  const out = { ...heard };
  for (const m of thread) { const n = _msgNo(m.id); if (n && (!heard || n[0] in out)) out[n[0]] = Math.max(out[n[0]] || 0, n[1]); }
  return out;
}
function _isLater(r, m) {
  const n = _msgNo(r.id), after = n && m.after?.[n[0]], seen = n && m.seen?.[n[0]];
  if (after != null) return n[1] > after;
  // Written before the chat could be read. This phone's clock may be wrong, but
  // one that waited gets a number above everything stored here at the time.
  return r.ts > m.ts - 600000 || (seen != null && n[1] > seen && m.status === "queued");
}
function _joinThread(thread, rows, live) {
  const fresh = new Map(rows.map(r => [r.id, r])), out = thread.map(m => {
    const same = m.id != null && fresh.get(m.id);
    if (same) fresh.delete(m.id);
    return same || m;
  });
  for (const r of fresh.values()) {
    const i = r.from === "me" ? out.findIndex(m => m.id == null && m.from === "me" && m.status !== "failed" && _wholeText(m.text) === r.text && (live || _isLater(r, m))) : -1;
    if (i >= 0) out[i] = r; else out.push(r);
  }
  return out.sort((a, b) => a.ts - b.ts);
}
function clearAllThreads() {
  Object.keys(localStorage).filter(k => k.startsWith("msg_")).forEach(k => localStorage.removeItem(k));
}
function unreadCount(friendId) {
  const t = loadThread(friendId);
  const lastRead = parseInt(localStorage.getItem(`msg_read_${friendId}`) || "0", 10);
  return t.filter(m => m.from === "them" && m.ts > lastRead).length;
}
function markRead(friendId) {
  try { localStorage.setItem(`msg_read_${friendId}`, String(Date.now())); } catch {}
}
// Returns a contextual reply based on the user's last message
function _fakeReply(userText) {
  const t = userText.toLowerCase();
  if (/omw|on my way/.test(t))                return ["see you in a sec 🌟", 5000];
  if (/water|hydrat/.test(t))                  return ["💧 same. by the cosmic water tent", 6500];
  if (/totem|meet/.test(t))                    return ["📍 already there", 4500];
  if (/kinetic|field/.test(t))                 return ["pulling up to kineticFIELD now", 7000];
  if (/circuit|techno/.test(t))                return ["circuit's going off rn 🔥", 5500];
  if (/where|location/.test(t))                return ["bionic — pin coming", 6000];
  if (/help|need|sos|🆘/.test(t))              return ["coming. stay where u are 🚨", 3500];
  if (/love|👀|❤️/.test(t))                    return ["🥺 ur the best", 5000];
  return ["🫶", 4500 + Math.random()*2500];
}

// Friend status broadcasts — what stage they're at + freshness
const _SEED_STATUSES = {
  f1: { stage: "bionic",  ts: Date.now() - 1000*60*8  },
  f2: { stage: "quantum", ts: Date.now() - 1000*60*22 },
  f3: { stage: "stereo",  ts: Date.now() - 1000*60*4  },
  f4: { stage: "circuit", ts: Date.now() - 1000*60*15 },
};
function friendStatus(friendId) {
  try {
    const raw = localStorage.getItem(`status_${friendId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return _SEED_STATUSES[friendId] || null;
}
function getMyStatus() {
  try { return JSON.parse(localStorage.getItem("status_me") || "null"); } catch { return null; }
}
function persistMyStatus(stageId) {
  try { localStorage.setItem("status_me", JSON.stringify({ stage: stageId, ts: Date.now() })); } catch {}
}


// ── Wellness state ── persists across sessions in localStorage
//
// Hydration drifts down -1% every 90s while the page is open. We don't try
// to back-fill drift while the page is closed (that'd punish someone who
// closed the app at 100% and reopened next day at 0%); instead we cap
// computed drift at 6 hrs since last drink.
const HYD_DRIFT_PER_MIN = 60 / 90;       // ~0.67%/min
const HYD_DRIFT_CAP_MIN = 6 * 60;        // 6h max drift

// Directions to the festival's own venue, by its name and address.
function venueDirectionsUrl(cfg) {
  const v = (cfg && cfg.venue) || {};
  const q = [v.name, v.address].filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null;
}
// With nothing logged yet both clocks start when the chip is first seen, and
// keep that start: the chip leaves the screen whenever the sheet opens.
let _wellnessStart = 0;
function readWellness() {
  try {
    const raw = localStorage.getItem("wellness");
    if (raw) return JSON.parse(raw);
  } catch {}
  if (!_wellnessStart) _wellnessStart = Date.now();
  return { lastDrink: _wellnessStart, lastRest: _wellnessStart };
}
function writeWellness(w) {
  try { localStorage.setItem("wellness", JSON.stringify(w)); } catch {}
}
function computeHydration(lastDrink) {
  const minsSince = Math.min(HYD_DRIFT_CAP_MIN, (Date.now() - lastDrink) / 60000);
  return Math.max(0, Math.round(100 - minsSince * HYD_DRIFT_PER_MIN));
}

// The chip sits in the map's bottom sheet, beside Meet up; its panel opens over
// the map (`host`), because the sheet clips what is inside it.
function WellnessPill({ host = null }) {
  const [w, setW] = React.useState(readWellness);
  const [open, setOpen] = React.useState(false);
  const [tick, setTick] = React.useState(0);
  const { active: bsActive } = useBatterySaver();
  React.useEffect(() => {
    const id = setInterval(() => setTick(t => t + 1), bsActive ? 120000 : 30000);
    return () => clearInterval(id);
  }, [bsActive]);

  const hyd = computeHydration(w.lastDrink);
  const restMin = Math.floor((Date.now() - w.lastRest) / 60000);
  // The panel sits on var(--paper), so its colours come from the theme tokens:
  // fixed hexes tuned for a dark panel left "ON FEET" blank on light paper.
  const hydColor = hyd > 70 ? "var(--success)" : hyd > 40 ? "var(--warn)" : "var(--alert)";
  const restColor = restMin < 75 ? "var(--ink)" : restMin < 120 ? "var(--warn)" : "var(--alert)";

  const drank = () => {
    const nw = { ...w, lastDrink: Date.now() };
    setW(nw); writeWellness(nw); setTick(t => t + 1);
  };
  const rested = () => {
    const nw = { ...w, lastRest: Date.now() };
    setW(nw); writeWellness(nw); setTick(t => t + 1);
  };
  const restLabel = restMin < 60 ? `${restMin}m` : `${Math.floor(restMin / 60)}h${(restMin % 60).toString().padStart(2, "0")}`;

  return (
    <>
      <button data-map-wellness onClick={() => setOpen(o => !o)} aria-expanded={open} aria-label={`Water ${hyd}%, on your feet ${restLabel}`} className="duo-chip" style={{ flex: "none" }}>
        <span style={{ gap: 6, ...(hyd < 40 || restMin > 120 ? { boxShadow: "inset 0 0 0 1.5px var(--alert)" } : {}) }}>
          <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 3 C12 3 5 11 5 15.5 a7 7 0 0 0 14 0 C19 11 12 3 12 3 Z"/></svg>
          <span style={{ color: hyd > 70 ? undefined : hyd > 40 ? "var(--warn)" : "var(--alert)" }}>{hyd}%</span>
        </span>
      </button>

      {open && ReactDOM.createPortal(
        <div style={{ position: "absolute", inset: 0, zIndex: 6 }}>
          <div onClick={() => setOpen(false)} style={{ position: "absolute", inset: 0, background: "rgba(var(--shade-rgb),0.4)" }}/>
          <div style={{
            position: "absolute", left: 14, right: 14, top: 100,
            background: "var(--paper)", color: "var(--ink)",
            borderRadius: 16, padding: 16,
            boxShadow: "0 14px 40px rgba(var(--shade-rgb),0.4)",
          }}>
            <div className="mono" style={{ fontSize: 10, letterSpacing: 1.6, color: "var(--muted)", marginBottom: 6 }}>
              WELLNESS · FROM WHAT YOU LOG
            </div>
            <div className="serif" style={{ fontSize: 22, lineHeight: 1.05, marginBottom: 12 }}>
              Take care of you.
            </div>

            {/* Hydration */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span className="mono" style={{ fontSize: 10, letterSpacing: 1.4, color: hydColor, fontWeight: 700 }}>HYDRATION</span>
                <span className="serif" style={{ fontSize: 24, color: hydColor }}>{hyd}%</span>
              </div>
              <div style={{ height: 6, background: "var(--line)", borderRadius: 6, overflow: "hidden" }}>
                <div style={{ width: `${hyd}%`, height: "100%", background: hydColor, borderRadius: 6, transition: "width .35s" }}/>
              </div>
              <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 5, lineHeight: 1.4 }}>
                {hyd > 70 ? "Cruising — top up next set." : hyd > 40 ? "Hit a water station soon." : "Drink water now. It drops ~1% every 90 sec after your last logged drink."}
              </div>
              <button onClick={drank} style={{
                marginTop: 8, width: "100%",
                background: "var(--signal)", color: "var(--on-signal)", border: "none",
                borderRadius: 10, padding: "10px 12px",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                cursor: "pointer",
              }}>💧 LOGGED · DRANK WATER</button>
            </div>

            {/* Rest */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span className="mono" style={{ fontSize: 10, letterSpacing: 1.4, color: restColor, fontWeight: 700 }}>ON FEET</span>
                <span className="serif" style={{ fontSize: 24, color: restColor }}>{restLabel}</span>
              </div>
              <div style={{ fontSize: 10, color: "var(--muted)", marginTop: 0, lineHeight: 1.4 }}>
                {restMin < 75 ? "Pace is good." : restMin < 120 ? "Sit down at the next break." : "Take 10 min off your feet — you'll dance harder later."}
              </div>
              <button onClick={rested} style={{
                marginTop: 8, width: "100%",
                background: "var(--paper-2)", color: "var(--ink)", border: "1px solid var(--line-2)",
                borderRadius: 10, padding: "10px 12px",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 700,
                cursor: "pointer",
              }}>🦵 LOGGED · TOOK A BREAK</button>
            </div>

            <button onClick={() => setOpen(false)} style={{
              marginTop: 12, width: "100%",
              background: "transparent", border: "none",
              fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.4, color: "var(--muted)",
              cursor: "pointer", textTransform: "uppercase",
            }}>Close</button>
          </div>
        </div>,
        host || sheetHost()
      )}
    </>
  );
}

// ── Real GPS plumbing ─────────────────────────────────────────
// Three stage GPS anchors (from FESTIVAL_CONFIG.gpsAnchors) give us an
// affine transform from (lat, lng) → SVG (mapX, mapY) on the 0-100 grid.
// Swap the festival config and the transform automatically retunes for
// the new venue.
const FESTIVAL_LAT       = FESTIVAL_CONFIG.gps.lat;
const FESTIVAL_LNG       = FESTIVAL_CONFIG.gps.lng;
const ON_SITE_RADIUS_MI  = FESTIVAL_CONFIG.gps.onSiteRadiusMi;

// 3-point Cramer affine: [mapX, mapY] = M · [lat, lng, 1]
// Takes a config + stages so the SAME solver can answer for a festival that
// is not the active one. geometryVerifiedFor() needs that: a gated festival
// can never be made active, so a predicate that could only ever see the
// active festival would be structurally blind to exactly the cases we gate.
function _solveMapAffine(cfg, stages) {
  cfg = cfg || FESTIVAL_CONFIG;
  stages = stages || STAGES;
  if (!cfg.gpsAnchors || cfg.gpsAnchors.length < 3) return null;
  const find = (id) => stages.find(s => s.id === id);
  const [a0, a1, a2] = cfg.gpsAnchors;
  if (!find(a0.stageId) || !find(a1.stageId) || !find(a2.stageId)) return null;
  const A = { lat: a0.lat, lng: a0.lng, mx: find(a0.stageId).x, my: find(a0.stageId).y };
  const B = { lat: a1.lat, lng: a1.lng, mx: find(a1.stageId).x, my: find(a1.stageId).y };
  const C = { lat: a2.lat, lng: a2.lng, mx: find(a2.stageId).x, my: find(a2.stageId).y };
  const det = A.lat*(B.lng - C.lng) - A.lng*(B.lat - C.lat) + (B.lat*C.lng - C.lat*B.lng);
  if (Math.abs(det) < 1e-12) return null;
  const solve = (v1, v2, v3) => {
    // Cramer's rule for [v1; v2; v3] = M * [a; b; c] where M is the
    // 3-anchor [lat,lng,1] system. Last term of `a` had its sign
    // flipped — should be (C.lng*v2 - B.lng*v3), not (B.lng*v3 - C.lng*v2).
    // That bug made MAP_AFFINE.x[0] / .y[0] (the latitude coefficient)
    // wrong, which inverted to mapToGps(50,22) → lat~0 lng~-84 instead
    // of the actual Kinetic GPS at LVMS.
    const a = (v1*(B.lng - C.lng)        - A.lng*(v2 - v3)            + (C.lng*v2 - B.lng*v3)) / det;
    const b = (A.lat*(v2 - v3)           - v1*(B.lat - C.lat)         + (B.lat*v3 - C.lat*v2)) / det;
    const c = (A.lat*(B.lng*v3 - C.lng*v2) - A.lng*(B.lat*v3 - C.lat*v2) + v1*(B.lat*C.lng - C.lat*B.lng)) / det;
    return [a, b, c];
  };
  return { x: solve(A.mx, B.mx, C.mx), y: solve(A.my, B.my, C.my) };
}
const MAP_AFFINE = _solveMapAffine();

// ── Is this registration SOURCED, or is it a guess? ───────────
// MAP_AFFINE is solved from the first three gpsAnchors, and each of those
// declares where its lat/lng came from (`src`; see the GpsAnchor typedef in
// data.jsx). Only "osm" and "crowd" are EVIDENCE — a measurement taken from
// outside this app. "poster" and "prov" mean somebody read a stage position
// off festival artwork, which is an illustration, not a survey.
//
// The affine returns a number either way, and the number looks identical.
// That is the whole problem. On ACL, Ultra and Governor's Ball today the
// basis is poster/poster/poster or prov/prov/prov, so a standing user's real
// GPS lands somewhere on a grid nobody ever registered to the ground — and
// we then print "6-10 MIN WALK" off it to two significant figures. Founder
// call 2026-09-05: false precision is worse than no number.
//
// What this does NOT gate, deliberately:
//   · the blue dot itself — a dot reads as approximate, a duration does not
//   · the demo avatar — openly a simulation; suppressing it would just make
//     the pre-festival app look broken
//   · distMiles() to the venue centroid — real lat/lng on both ends, never
//     touches the affine
// Tolerance for "the art actually fits these anchors". Every festival whose
// x/y were derived FROM its anchors lands at 0-1 m, so 25 m is generous.
// scripts/verify.mjs reads this value out of the compiled bundle rather than
// keeping its own copy — one number, no drift.
const MAP_REGISTRATION_TOL_M = 25;

// Stages the map is able to PLACE. A festival can legitimately have a real
// stage with no known position: Nocturnal Wonderland 2026 bills Rave Cave with
// 15 acts, but the only site map that exists (2025) shows it as an art
// installation with no stage structure to read a position from, and guessing
// one is the poster-space-as-world-space defect in miniature.
//
// Such a stage still belongs everywhere a stage belongs — pills, filters,
// lineup cards, search. It just gets no pin. Passing it into the map layers
// instead would feed mapToGps(undefined, undefined) to every geo builder and
// draw a marker at NaN, which renders as an invisible-but-clickable ghost.
// Is this festival's map plate the art of a DIFFERENT edition? `mapArtYear` is
// the year the shipped art was drawn for; unset means the festival's own.
function _mapArtIsOtherEdition(cfg) {
  return !!(cfg && cfg.mapImage && cfg.mapArtYear != null && cfg.year != null && cfg.mapArtYear !== cfg.year);
}

const PLACED_STAGES = (typeof STAGES !== "undefined" ? STAGES : [])
  .filter(s => typeof s.x === "number" && typeof s.y === "number");

// mapToGps() reads the module-level MAP_AFFINE, i.e. the ACTIVE festival's.
// This twin takes the affine, so the predicate below can corroborate a
// festival that is not active.
function _gpsFromAffine(affine, cfg, x, y) {
  if (!affine) return null;
  const A = affine.x, B = affine.y;
  const det = A[0]*B[1] - A[1]*B[0];
  if (!det) return null;
  return {
    lat: ( B[1]*(x - A[2]) - A[1]*(y - B[2])) / det,
    lng: (-B[0]*(x - A[2]) + A[0]*(y - B[2])) / det,
  };
}

// ⛔ THE ONE PREDICATE. Every numeric distance claim in the app — map metres,
// walk minutes, leave-by times, tight-transition warnings, route ETAs, on the
// map screen AND on the home plan — asks this and nothing else.
//
// It is asked about a FESTIVAL, never about the avatar. The previous version
// was `!avatar || !avatar.live || SOURCED`, which handed full numbers to any
// non-live ("demo") position. That exemption was wrong, not merely lenient: a
// planning view has no GPS by definition, so the demo branch was the branch a
// real attendee actually reads when they build their night days before the
// gates open. The rule: readouts are OFF until that festival's geometry is
// verified against official patron-map or ground evidence, in EVERY state.
// No demo exception. This fleet-wide form is a trust policy, not a founder
// ruling — the founder ruling it implements is the ACL-specific constraint
// (no distance claims until ACL's geometry is verified); the widening to
// every festival and every avatar state is ours. Don't re-attribute it.
//
// _geomVerifiedMemo is also the seam the verify gate uses to prove the
// positive direction: a gate that can only ever assert SILENCE would pass just
// as happily if the whole feature had been deleted, so the gate flips one entry
// and proves the minutes COME BACK when geometry clears.
//
// ⚠ An earlier revision of this comment justified that flip with "no verified
// festival in the fleet today". Measured false on 2026-09-17:
// geometryVerifiedFor() is TRUE for summerfest-2026, lollapalooza-2026 and
// outside-lands-2026. The flip is still necessary, but for a narrower reason
// than the one written here — those three carry NO measured walk table (0 of
// 45, 36 and 21 pairs), and the single festival that HAS one (edc-lv-2026,
// 36/36) is blind. Verified geometry and a measured table are separate
// properties, and today no festival has both. The premise was corrected in
// place rather than deleted: an unmeasured claim sitting in a comment is
// exactly what stops the next reader measuring.
const _geomVerifiedMemo = {};
function geometryVerifiedFor(festivalId, cfgIn, stagesIn) {
  const key = festivalId || (cfgIn && cfgIn.id) || "";
  if (!cfgIn && key in _geomVerifiedMemo) return _geomVerifiedMemo[key];

  let cfg = cfgIn, stages = stagesIn;
  if (!cfg) {
    const ds = (typeof _DATA_SETS !== "undefined" && _DATA_SETS) ? _DATA_SETS[key] : null;
    if (ds) { cfg = ds.config; stages = ds.stages; }
    else if (typeof FESTIVAL_CONFIG !== "undefined" && key === FESTIVAL_CONFIG.id) {
      cfg = FESTIVAL_CONFIG; stages = STAGES;
    }
  }
  if (!cfg || !stages) { if (!cfgIn) _geomVerifiedMemo[key] = false; return false; }

  const anchors = cfg.gpsAnchors || [];
  const basis = anchors.slice(0, 3);
  const isEvidence = a => a.src === "osm" || a.src === "crowd";
  let out = false;

  // (1) PROVENANCE — the basis has to be built on a measurement.
  const affine = _solveMapAffine(cfg, stages);
  if (basis.length === 3 && basis.some(isEvidence) && affine) {
    // (2) CORROBORATION — provenance alone was never enough, and shipping it
    // alone was a real hole (see docs/reports/2026-09-06-anchor-resurvey-
    // reconciliation.md). It says the anchors are real; it says nothing about
    // whether the ART they register onto is an affine projection of the
    // ground. _solveMapAffine() fits the first three anchors EXACTLY, so the
    // basis can never disagree with itself — a poster whose local scale
    // wanders (ACL's runs 5.8-11.3 m/unit) yields a transform that looks
    // perfect at the three basis stages and puts the others in a lake.
    //
    // So: at least one SOURCED anchor outside the basis has to land near
    // where the affine actually draws its stage. That is the only part of
    // this that can fail, and it is the part that catches distorted art.
    out = anchors.slice(3).some(a => {
      if (!isEvidence(a)) return false;
      const s = stages.find(x => x.id === a.stageId);
      if (!s) return false;
      const g = _gpsFromAffine(affine, cfg, s.x, s.y);
      if (!g) return false;
      return distMiles(a.lat, a.lng, g.lat, g.lng) * 1609.34 <= MAP_REGISTRATION_TOL_M;
    });
  }
  if (!cfgIn) _geomVerifiedMemo[key] = out;
  return out;
}

const MAP_REGISTRATION_SOURCED = geometryVerifiedFor(
  FESTIVAL_CONFIG.id, FESTIVAL_CONFIG, STAGES);

// Kept as a function because every call site passes an avatar, but the avatar
// no longer decides anything — see the contract above.
function readoutHonest(avatar) {
  return geometryVerifiedFor(
    typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG.id : "");
}

// ── How the festival's map sits on the real map (Jake, 2026-10-13) ──
// The real map is the default map everywhere, with the festival's own map laid
// over it. How strongly that art shows is a claim about how well it matches the
// ground, so it follows the predicate above rather than a second rule:
//   "checked"   geometryVerifiedFor() passes (Summerfest, Lollapalooza, Outside
//               Lands today): full strength, posture "OFFICIAL MAP".
//   "unchecked" anchors place the art but nothing independent corroborates
//               them (ACL, Gov Ball): faded, posture "POSTER NOT TO SCALE".
//               A confident wrong poster is worse than no poster.
//   "none"      fewer than three anchors (Escape, Nocturnal, HARD) or no art at
//               all (mapMode "real"). Nothing places the art, so it is not
//               drawn, and neither are stage pins: mapToGps() with no affine
//               returns the venue centre, which would stack every stage on one
//               point. Stages read as pending until anchors are measured.
// Measuring anchors (first-party evidence per anchor) is what moves a festival
// up a tier; nothing here does.
//
// "fitted" (Jake, 2026-11-10: the festival's own map "overlaid on top of the
// geo coordinates" of the venue): the ART is placed by its own tie points,
// street corners, buildings and shorelines that both the art and the ground
// draw, fitted by scripts/build-geo-plate.py into a north-up plate
// (cfg.mapGeoref). That places the art, never a stage: stages keep following
// gpsAnchors and the gates above, so a fitted festival still pins nothing and
// reads NO STAGE PINS until its stages are checked. Only a fit whose ties
// agree within ARTFIT_MAX_RMS_M counts; a looser one is ignored, not faded.
// The one exception is a fit its ties file marks `approximate` (Jake,
// 2026-11-12: "I think we can make it work with event map over the location
// it's being held at"): art drawn too far out of proportion to agree within
// 15 m, pinned by a spline through every tie and labelled APPROX MAP, up to
// ARTFIT_APPROX_MAX_RMS_M leave-one-out.
const ARTFIT_MAX_RMS_M = 15;
const ARTFIT_APPROX_MAX_RMS_M = 60;
function artGeorefFor(cfg) {
  const g = cfg && cfg.mapGeoref;
  if (!g || typeof g.image !== "string" || !Array.isArray(g.bounds) || g.bounds.length !== 4) return null;
  const [w, s, e, n] = g.bounds;
  if (![w, s, e, n].every(Number.isFinite) || !(e > w && n > s)) return null;
  const maxRms = g.approximate === true ? ARTFIT_APPROX_MAX_RMS_M : ARTFIT_MAX_RMS_M;
  if (!(Number.isFinite(g.rmsM) && g.rmsM <= maxRms)) return null;
  return g;
}
function posterTierFor(cfg, affine, verified) {
  if (!cfg) return "none";
  // A real-basemap festival has no drawn art, but it can still lay its own
  // official map fitted to the ground (CRSSD, Jake 2026-11-12).
  if (cfg.mapMode === "real") return artGeorefFor(cfg) ? "fitted" : "none";
  if (cfg.mapStyle !== "image-overlay" || !cfg.mapImage) return "none";
  if (affine && verified) return "checked";
  if (artGeorefFor(cfg)) return "fitted";
  return affine ? "unchecked" : "none";
}
const POSTER_TIER = posterTierFor(FESTIVAL_CONFIG, MAP_AFFINE, MAP_REGISTRATION_SOURCED);
// A checked festival can carry a fit too (Summerfest, Lollapalooza, Outside
// Lands: their official maps, Jake 2026-11-11). Its own art then replaces the
// drawn overlay on the real map; its stages keep their checked pins.
const ART_GEOREF = POSTER_TIER === "none" ? null : artGeorefFor(FESTIVAL_CONFIG);
// The image the real map lays down: the fitted plate where there is one,
// otherwise the art itself, placed corner by corner through the affine.
const OFFICIAL_MAP_SRC = ART_GEOREF ? ART_GEOREF.image : FESTIVAL_CONFIG.mapImage;
const POSTER_OPACITY_UNCHECKED = 0.35;
// Fitted art matches the ground within metres, so it reads as the map; the
// basemap still shows through enough to read streets past the art's edge.
const POSTER_OPACITY_FITTED = 0.82;
// What the real map may PIN: only what checked geometry places on the ground
// (#313 review, Instinct's lane: "pins off, full stop"). On an unchecked
// festival the affine exists but is not corroborated, so a stage, landmark or
// water point projected through it is still a poster position wearing
// coordinates; Ultra's land up to 387 m off. Those festivals read STAGES
// PENDING exactly like III Points until anchors are measured. Same predicate
// as "checked" and as the distance readouts (geometryVerifiedFor), not a list.
const REAL_MAP_PLACES_CHECKED = !!MAP_AFFINE && !!MAP_REGISTRATION_SOURCED;
const REAL_MAP_STAGES = REAL_MAP_PLACES_CHECKED ? PLACED_STAGES : [];
const REAL_MAP_AMENITIES = REAL_MAP_PLACES_CHECKED && typeof AMENITIES !== "undefined" ? AMENITIES : [];
// Where the real map may put a TARGET: a meet pin, a crew marker, either end
// of a route (#313 item 7). Raw GPS always places (a pin dropped on the
// basemap, a live fix, a rally that carries its lat/lng); a grid x/y only
// through checked geometry, because on an unchecked festival x/y traces to
// poster art. null means nothing honest places it: no marker and no route,
// never a fallback point. (_lngLatOf, below, still draws YOUR dot.)
function _realMapTarget(p) {
  if (!p) return null;
  if (_validGps(p.gps)) return { lat: p.gps.lat, lng: p.gps.lng };
  if (!REAL_MAP_PLACES_CHECKED || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  const ll = mapToGps(p.x, p.y);
  return _validGps(ll) ? ll : null;
}
// YOUR dot follows the same rule (Instinct's ruling on f73, no exceptions):
// a live fix always shows; the demo position (GPS off, off-site, stale) shows
// only where checked geometry places it. On an unchecked festival it would sit
// at a poster x/y or the venue centre, a fake "you" the user learns to trust,
// so it is hidden. The marker stays mounted so a real fix can show it at once.
function _showYou(el, avatar) {
  if (!el) return;
  const shown = !!_realMapTarget(avatar);
  el.style.display = shown ? "" : "none";
  el.setAttribute("data-realmap-you", shown ? "shown" : "hidden");
}
// The same rule where a meet target is BUILT. On the real map a target the
// real map cannot place keeps its words and drops its position: meet at a
// stage, a midpoint, a rally or ping with no lat/lng become text only, so no
// pin, route, ETA or "Unsurveyed" cell is ever made from them. On the drawn
// map x/y is a point on the art itself, which that map can honestly show.
function _meetTargetFor(t, onRealMap) {
  if (!t || t.textOnly || !onRealMap || _realMapTarget(t)) return t;
  return { label: t.label, stageId: t.stageId || null, isRally: !!t.isRally, isAmenity: !!t.isAmenity, textOnly: true };
}
// The grounds, from real-world sources only, for the opening camera when no
// stage is pinned (#313 item 8: ACL opened on FESTIVAL_CONFIG.gps, ~600 m
// south-west of the stages, with all three surveyed anchors off screen).
// Surveyed footprint first, then the venue box, then the anchors' own lat/lng
// (measured points, never projected art). [lng, lat] pairs, or [] when the
// config has none of them.
function _groundsLngLats(cfg) {
  const ok = (la, lo) => _validGps({ lat: la, lng: lo });
  const fp = (cfg && cfg.venue && cfg.venue.footprint) || (cfg && cfg.footprint);
  if (Array.isArray(fp) && fp.length >= 3) return fp.filter(([la, lo]) => ok(la, lo)).map(([la, lo]) => [lo, la]);
  const fb = cfg && cfg.venue && cfg.venue.festivalBounds;
  if (fb && ok(fb.north, fb.east) && ok(fb.south, fb.west)) return [[fb.west, fb.south], [fb.east, fb.north]];
  const an = ((cfg && cfg.gpsAnchors) || []).filter(a => a && ok(a.lat, a.lng));
  return an.length >= 2 ? an.map(a => [a.lng, a.lat]) : [];
}
// RealMap's pan limit, before it is widened to contain the opening view: the
// venue box with its ±0.004° (~440 m) margin. null = no limit. A lock to the
// footprint waits on a SURVEYED perimeter; an estimated one never limits the
// map (Item 1, held 2026-10-18).
// With no venue box, a surveyed footprint (OSM ring) gives the same margin
// around its own extent, so a masked venue cannot be panned off screen.
function _realMapPanLimit(cfg, lib) {
  const v = cfg && cfg.venue;
  if (!v) return null;
  let fb = v.festivalBounds;
  if (!fb && Array.isArray(v.footprint) && v.footprint.length >= 3) {
    const la = v.footprint.map(p => p[0]), lo = v.footprint.map(p => p[1]);
    if ([...la, ...lo].every(Number.isFinite)) fb = { south: Math.min(...la), north: Math.max(...la), west: Math.min(...lo), east: Math.max(...lo) };
  }
  if (!fb) return null;
  return new lib.LngLatBounds([fb.west - 0.004, fb.south - 0.004], [fb.east + 0.004, fb.north + 0.004]);
}

// #311: true when a live on-site fix would be drawn on SVG art that no affine
// registers — gpsToMap() would put it at the grid centre wherever the user is.
function _liveFixUnplaced(liveOnSite, hasAffine, onRealMap) {
  return !!liveOnSite && !hasAffine && !onRealMap;
}

function gpsToMap(lat, lng) {
  if (!MAP_AFFINE) return { x: 50, y: 50 };
  return {
    x: MAP_AFFINE.x[0]*lat + MAP_AFFINE.x[1]*lng + MAP_AFFINE.x[2],
    y: MAP_AFFINE.y[0]*lat + MAP_AFFINE.y[1]*lng + MAP_AFFINE.y[2],
  };
}
// Haversine miles
function distMiles(lat1, lng1, lat2, lng2) {
  const R = 3959;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLng = (lng2 - lng1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2
          + Math.cos(lat1 * Math.PI/180) * Math.cos(lat2 * Math.PI/180) * Math.sin(dLng/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Meetups (offline-first) ─────────────────────────────────
// Crew-agreed meeting points that work without a live connection. List
// is localStorage-backed and survives reloads. Each entry pins to a
// stage (or just to a time) so the crew can show up at the same place
// at the same moment without ever messaging at the venue. Sync to
// Supabase is a future follow-up — this layer is purely local for now.
const MEETUPS_KEY = "plursky_meetups_v1";

function readMeetups() {
  try { return JSON.parse(localStorage.getItem(MEETUPS_KEY) || "[]"); }
  catch { return []; }
}
function writeMeetups(arr) {
  try { localStorage.setItem(MEETUPS_KEY, JSON.stringify(arr)); } catch {}
}
// Every row carries its festival: stage ids only mean something there.
function addMeetup({ festivalId, name, stageId, atTs, notes }) {
  const list = readMeetups();
  list.push({
    id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    festivalId: festivalId || FESTIVAL_CONFIG.id,
    name: (name || "").slice(0, 60),
    stageId: stageId || null,
    atTs: Number(atTs) || Date.now(),
    notes: (notes || "").slice(0, 200),
    createdAt: Date.now(),
  });
  // Keep sorted by atTs ascending
  list.sort((a, b) => a.atTs - b.atTs);
  writeMeetups(list);
  return list;
}
function removeMeetup(id) {
  const list = readMeetups().filter(m => m.id !== id);
  writeMeetups(list);
  return list;
}
// Surface only upcoming entries (not in the past) for the active festival.
// Anything older than 30 min is also stale-removed automatically, whatever
// its festival. A legacy row saved with no festival is hidden, never
// relabelled as this one (its stage id may belong elsewhere); it ages out.
function upcomingMeetups() {
  const cutoff = Date.now() - 30 * 60 * 1000;
  const all = readMeetups();
  const live = all.filter(m => m.atTs > cutoff);
  // Rewrite if we pruned anything stale
  if (live.length !== all.length) writeMeetups(live);
  return live.filter(m => m.festivalId === FESTIVAL_CONFIG.id);
}

// "Last seen" staleness for friend pins. Buckets that match festival reality:
// fresh = the data is trustworthy ("they ARE there"); stale = trust but verify;
// cold = treat as a hint, not a fact. Designed for 4AM-tired eyes.
function formatLastSeen(ts) {
  if (!ts) return { label: "", freshness: "cold", color: "var(--text-3)" };
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1)  return { label: "NOW",            freshness: "fresh", color: "var(--signal-ink)" };  // var(--success)
  if (mins < 5)  return { label: `${mins}m`,       freshness: "fresh", color: "var(--signal-ink)" };
  if (mins < 15) return { label: `${mins}m`,       freshness: "stale", color: "var(--signal-ink)" };  // var(--flare)
  if (mins < 60) return { label: `${mins}m`,       freshness: "cold",  color: "var(--text-3)" };
  const hrs = Math.floor(mins / 60);
  return     { label: `${hrs}h+`,                  freshness: "cold",  color: "var(--text-3)" };
}

// Watch the user's real position. Returns { pos, status, lastUpdate }.
// In battery-saver mode, drops high-accuracy GPS and lets the browser cache
// fixes for 30s — saves a meaningful chunk of battery on long late-night sessions.
// A fix older than this is not LIVE. watchPosition keeps firing while the
// phone holds a signal (maximumAge 4s; 30s in battery saver), so silence this
// long means the signal is gone, not that the user stood still.
const GPS_STALE_MS = 60000, GPS_STALE_MS_SAVER = 120000;
function useGeolocation(enabled) {
  const [pos, setPos] = React.useState(null);
  const [status, setStatus] = React.useState("idle"); // idle | locating | live | stale | denied | unavailable
  const { active: bsActive } = useBatterySaver();
  const staleMs = bsActive ? GPS_STALE_MS_SAVER : GPS_STALE_MS;
  React.useEffect(() => {
    // OFF, an error or a denial drops the fix. A retained position read as
    // "where you are" after the user turned GPS off (#310 review).
    if (!enabled) { setPos(null); setStatus("idle"); return; }
    if (!navigator.geolocation) { setPos(null); setStatus("unavailable"); return; }
    setStatus("locating");
    let alive = true, lastTs = 0;
    const opts = bsActive
      ? { enableHighAccuracy: false, maximumAge: 30000, timeout: 30000 }
      : { enableHighAccuracy: true,  maximumAge: 4000,  timeout: 15000 };
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!alive) return;
        const lat = p.coords.latitude, lng = p.coords.longitude;
        lastTs = Date.now();
        setPos({ lat, lng, accuracy: p.coords.accuracy, ts: lastTs });
        setStatus("live");
        // v137: live attendance auto-detect — silently marks the user as
        // "caught" the current set when GPS confirms they're inside a stage's
        // footprint AND the timing matches. Idempotent + cheap; no record
        // means we're between stages or it's not set time.
        try {
          const hit = window.recordAttendanceFromGps?.(lat, lng, { accuracy: p.coords.accuracy, timestamp: p.timestamp, atMs: lastTs, saver: bsActive });
          if (hit && typeof window.plurskyToast === "function") {
            const a = (window.ARTISTS || []).find(x => x.id === hit.artistId);
            if (a) window.plurskyToast(`✓ Caught ${a.name}`);
          }
        } catch {}
      },
      (e) => {
        if (!alive) return;
        setPos(null);
        setStatus(e.code === 1 ? "denied" : "unavailable");
      },
      opts
    );
    const tick = setInterval(() => {
      if (alive && lastTs && Date.now() - lastTs > staleMs) setStatus((s) => (s === "live" ? "stale" : s));
    }, 5000);
    return () => { alive = false; clearInterval(tick); navigator.geolocation.clearWatch(id); };
  }, [enabled, bsActive, staleMs]);
  // The one LIVE predicate: on, live, and a fresh in-range fix. Every caller
  // reads this; none re-derives it from pos alone.
  const live = !!enabled && status === "live" && _validGps(pos) && Date.now() - (pos.ts || 0) <= staleMs;
  return { pos, status, live };
}

// ── Walking time model ─────────────────────────────────────
// Reddit/raver-sourced estimates beat naïve dist*c. KIN→CIR is the longest
// walk on the map (15-25 min); adjacent stages are 5-15 min depending on
// pinch-points. The 1-3 AM crowd window adds ~50-60% as people leak between
// mainstage drops. Avatar→stage falls back to a piecewise distance curve
// when the avatar isn't anchored to a known stage.
// All 36 EDC LAS VEGAS stage pairs; keys alphabetically sorted so _pairKey
// hits. ⛔ Bare stage ids: EDC Orlando reuses kinetic/circuit/neon/stereo, so
// every read of this table must first check FESTIVAL_CONFIG.id against
// WALK_TABLE_FESTIVAL_ID. "_pairKey always hits" was never true off EDC LV.
const WALK_PAIRS = {
  "basspod,bionic":  [10, 16],
  "basspod,circuit": [ 6, 10],
  "basspod,cosmic":  [ 9, 13],
  "basspod,kinetic": [ 6, 10],
  "basspod,neon":    [10, 14],
  "basspod,quantum": [10, 14],
  "basspod,stereo":  [ 8, 12],
  "basspod,waste":   [ 6, 10],
  "bionic,circuit":  [14, 22],
  "bionic,cosmic":   [ 6, 10],
  "bionic,kinetic":  [ 7, 11],
  "bionic,neon":     [12, 17],
  "bionic,quantum":  [10, 14],
  "bionic,stereo":   [ 4,  7],
  "bionic,waste":    [ 7, 11],
  "circuit,cosmic":  [12, 18],
  "circuit,kinetic": [15, 25],
  "circuit,neon":    [ 5,  9],
  "circuit,quantum": [ 9, 13],
  "circuit,stereo":  [11, 16],
  "circuit,waste":   [10, 14],
  "cosmic,kinetic":  [10, 15],
  "cosmic,neon":     [13, 18],
  "cosmic,quantum":  [13, 18],
  "cosmic,stereo":   [ 6, 10],
  "cosmic,waste":    [ 7, 11],
  "kinetic,neon":    [10, 14],
  "kinetic,quantum": [ 5,  9],
  "kinetic,stereo":  [ 8, 12],
  "kinetic,waste":   [ 6, 10],
  "neon,quantum":    [ 7, 11],
  "neon,stereo":     [10, 14],
  "neon,waste":      [12, 17],
  "quantum,stereo":  [ 7, 11],
  "quantum,waste":   [13, 18],
  "stereo,waste":    [ 7, 11],
};

function _pairKey(a, b) { return a < b ? `${a},${b}` : `${b},${a}`; }

function _nearestStageId(x, y, radius = 9) {
  let best = null, bestD = radius;
  // PLACED_STAGES, not STAGES: an unplaced stage has no position, so it can
  // never be the nearest one. Iterating STAGES happened to work only because
  // Math.hypot(NaN, NaN) < bestD is false — correct by accident. Say it.
  for (const s of PLACED_STAGES) {
    const d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) { bestD = d; best = s.id; }
  }
  return best;
}

function _distToBand(d) {
  if (d < 12) return [ 2,  4];
  if (d < 22) return [ 4,  7];
  if (d < 35) return [ 6, 10];
  if (d < 50) return [10, 14];
  if (d < 65) return [13, 20];
  return        [18, 28];
}

// { lo, hi, peak, plan } — `plan` flips on for the "plan 20+ min" advisory
// during the 01:00-03:00 crowd peak when the upper bound is already > 15.
function computeWalkRange(avatar, targetStage, dist, nowTime) {
  const avatarX = avatar.x, avatarY = avatar.y;
  let lo, hi;
  const fromStage = _nearestStageId(avatarX, avatarY);
  if (fromStage && targetStage && fromStage !== targetStage.id) {
    const k = _pairKey(fromStage, targetStage.id);
    // EDC Las Vegas measurements, keyed by bare stage id — and four of those
    // ids are also EDC Orlando stages. readoutHonest() below would NOT catch
    // that on a festival whose registration is sourced, so the festival has
    // to match before the table may be read.
    if (FESTIVAL_CONFIG.id === WALK_TABLE_FESTIVAL_ID && WALK_PAIRS[k]) [lo, hi] = WALK_PAIRS[k];
  }
  if (lo == null) [lo, hi] = _distToBand(dist);

  const hour = nowTime ? parseInt(String(nowTime).split(":")[0], 10) : -1;
  const isPeak = hour >= 1 && hour < 3;
  if (isPeak) { lo = Math.round(lo * 1.5); hi = Math.round(hi * 1.6); }

  return { lo, hi, peak: isPeak, plan: isPeak && hi >= 15, known: readoutHonest(avatar) };
}

// "6-10" / "8", or null when the number would be a guess in a measurement's
// clothes. EVERY walk readout funnels through here, so a new call site cannot
// quietly reintroduce the lie by formatting lo/hi itself.
function walkMinsLabel(walk) {
  if (!walk || walk.known === false) return null;
  return walk.lo === walk.hi ? `${walk.lo}` : `${walk.lo}\u2013${walk.hi}`;
}

// Single-number flavour for meet-pin ETAs (avatar→pin / friend→pin).
function distToMins(d, avatar) {
  if (!readoutHonest(avatar)) return null;
  const [lo, hi] = _distToBand(d);
  return Math.max(1, Math.round((lo + hi) / 2));
}

// " · 7 min away", or "" when we cannot honestly say. Empty rather than a
// dash: this one is a fragment of a sentence, and "Ferris wheel · — min
// away" reads as a bug where "Ferris wheel" reads as a place.
function minsAwaySuffix(d, avatar) {
  const m = distToMins(d, avatar);
  return m == null ? "" : ` \u00b7 ${m} min away`;
}

// Grid distance → metres, THROUGH THE AFFINE.
//
// This used to be `Math.round(dist * 22)`: 22 metres per grid unit, measured
// once at LVMS and then applied to every venue in the app. It is wrong twice
// over. Wrong per-festival — the affines actually imply ~6 m/unit at Ultra
// and ~12 m/unit at Outside Lands, so Lollapalooza was quietly reporting
// EDC's distances. And wrong in principle: the grids are ANISOTROPIC (2.3:1
// at Summerfest, 1.9:1 at Lollapalooza, where a long lakefront site is drawn
// onto a squarish grid), so no single metres-per-unit scalar exists to pick.
// A distance that depends on direction cannot come from a constant.
//
// Projecting both endpoints through mapToGps() and haversining them needs no
// invented constant and is direction-correct by construction. Where the
// affine is unsourced this returns null and the caller shows nothing —
// exactly the festivals where the old constant was least defensible.
function gridDistMeters(ax, ay, bx, by, avatar) {
  if (!MAP_AFFINE || !readoutHonest(avatar)) return null;
  const a = mapToGps(ax, ay), b = mapToGps(bx, by);
  const m = distMiles(a.lat, a.lng, b.lat, b.lng) * 1609.34;
  return isFinite(m) ? Math.round(m) : null;
}

// The saved-set ★ per stage for both maps (RealMap markers, TopDownMap SVG):
// the nearest saved set on each stage that is live or still to come TONIGHT.
// Empty outside a real festival night (NOW.night), which is what stops stars
// appearing a week early or between two weekends; inside the night the
// clock-of-day comparison is exact. Reads the weekend-filtered lineup.
function savedStarsByStage(savedIds) {
  const night = NOW.night;
  if (night == null || !savedIds || !savedIds.length) return {};
  const nowMin = toNightMin(NOW.time);
  const lineup = activeLineup(savedIds);
  const out = {};
  savedIds.forEach(id => {
    const a = lineup.find(x => x.id === id);
    if (!a || a.day !== night) return;
    // Only a set with a real start competes for the star. An untimed one
    // (unconfirmed or TBA) has no "minutes until": as NaN it never lost a
    // comparison, so a saved untimed set reached first blocked every later
    // timed set on that stage, whichever order they were saved in.
    const t = setTimingMin(a);
    if (!t) return;
    const startMin = t.start, endMin = t.end;
    if (endMin != null && endMin <= nowMin) return; // already over
    const minsUntil = startMin - nowMin;
    const cur = out[a.stage];
    if (!cur || minsUntil < cur.minsUntil) out[a.stage] = { artist: a, minsUntil, isLive: isSetLive(a) };
  });
  return out;
}

// Find the user's next saved set today: live now, or starting soon. Returns
// null if nothing saved on the current festival day. Used by NextSetStrip
// to power the top-of-map heads-up banner.
function findNextSavedSet(savedIds) {
  const night = NOW.night;                 // real festival night, else null
  if (night == null) return null;
  const nowMin = toNightMin(NOW.time);
  const lineup = activeLineup(savedIds);
  const todays = savedIds
    .map(id => lineup.find(a => a.id === id))
    .filter(a => a && a.day === night)
    .map(a => ({ a, sM: toNightMin(a.start), eM: toNightMin(a.end) }))
    .filter(x => x.eM > nowMin)
    .sort((x, y) => x.sM - y.sM);
  if (!todays.length) return null;
  const live = todays.find(x => x.sM <= nowMin && x.eM > nowMin);
  const pick = live || todays[0];
  return {
    artist:    pick.a,
    isLive:    !!live,
    minsUntil: Math.max(0, pick.sM - nowMin),
    minsLeft:  Math.max(0, pick.eM - nowMin),
  };
}

function IAmAtSheet({ onClose, initialStage, onStatusSet }) {
  const [selected, setSelected] = React.useState(initialStage || null);
  // "sending" | "sent" | "queued" | "failed" for the find-me beacon.
  const [sent, setSent] = React.useState(null);
  const crewCode = sbCrewSendCode();

  const stage = STAGES.find(s => s.id === selected);

  const shareLink = async () => {
    if (!stage) return;
    persistMyStatus(selected);
    onStatusSet(selected);
    const text = `I'm at ${stage.name} at ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} 🎧 come find me — plursky.com`;
    if (navigator.share) {
      try { await navigator.share({ text, title: "Where I'm at" }); } catch {}
    } else {
      try { await navigator.clipboard.writeText(text); } catch {}
    }
    onClose();
  };

  // Find-me beacon: the stage I picked goes to the crew thread, nothing else.
  const tellCrew = async () => {
    if (!stage || !crewCode || sent === "sending" || sent === "sent") return;
    const body = _formatBeaconBody(selected, FESTIVAL_CONFIG.id, Date.now());
    if (!body) return;
    persistMyStatus(selected);
    onStatusSet(selected);
    setSent("sending");
    sbBeaconNote(crewCode, body);
    const { error, queued } = await sbCrewSendMessage(crewCode, sbGetMyPresId(), plurskyLocalName() || "Me", body);
    const r = queued ? "queued" : error ? "failed" : "sent";
    if (r === "failed") sbBeaconNote(crewCode, body, false);
    setSent(r);
    if (r !== "failed") setTimeout(onClose, 900);
  };
  const canTell = !!stage && !!crewCode;

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 460,
        background: "var(--paper)", color: "var(--ink)",
        borderRadius: "16px 16px 0 0",
        padding: "16px 18px 28px",
        boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <span className="mono" style={{ fontSize: 10, letterSpacing: 1.5, fontWeight: 800 }}>WHERE ARE YOU?</span>
          <button onClick={onClose} aria-label="Close" style={{
            background: "transparent", border: "none", color: "var(--muted)",
            fontSize: 18, cursor: "pointer", lineHeight: 1,
          }}>×</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginBottom: 14 }}>
          {STAGES.map(s => {
            const on = selected === s.id;
            return (
              <button key={s.id} onClick={() => setSelected(s.id)} style={{
                padding: "8px 6px", borderRadius: 10,
                background: on ? s.color : "var(--paper-2)",
                color: on ? _inkOnHex(s.color) : "var(--ink)",
                border: on ? "none" : "1px solid var(--line-2)",
                cursor: "pointer",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              }}>
                <span style={{ width: 8, height: 8, borderRadius: 8, background: on ? "rgba(var(--ink-rgb),0.7)" : s.color }} />
                <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, fontWeight: on ? 700 : 500, textAlign: "center", lineHeight: 1.2 }}>{s.short}</span>
              </button>
            );
          })}
        </div>

        {stage && (
          <div style={{ marginBottom: 12, padding: "8px 12px", borderRadius: 10, background: `${stage.color}18`, borderLeft: `3px solid ${stage.color}` }}>
            <span className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: stage.color, fontWeight: 700 }}>
              {stage.vibe?.toUpperCase()}
            </span>
            <span className="serif" style={{ fontSize: 14, marginLeft: 8 }}>{stage.name}</span>
          </div>
        )}

        <div className="mono" data-find-me-note style={{ fontSize: 9, letterSpacing: 0.8, color: "var(--muted)", marginBottom: 10, lineHeight: 1.4 }}>
          {crewCode ? "YOUR CREW SEES THE STAGE FOR 15 MIN · NO GPS" : "START OR JOIN A CREW ON THE MAP TO SEND A FIND-ME"}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button data-find-me-send={sent || "idle"} onClick={tellCrew} disabled={!canTell || sent === "sending" || sent === "sent"} style={{
            flex: 1, padding: "10px 12px", borderRadius: 999,
            background: sent === "sent" || sent === "queued" ? "var(--success)" : (canTell ? "var(--ink)" : "var(--paper-2)"),
            color: canTell ? "var(--paper)" : "var(--muted)",
            border: "none", cursor: canTell ? "pointer" : "default",
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
            transition: "background .2s",
          }}>{sent === "sending" ? "SENDING…" : sent === "sent" ? "✓ CREW CAN FIND YOU" : sent === "queued" ? "✓ QUEUED · SENDS ONLINE" : sent === "failed" ? "DIDN'T SEND · RETRY" : crewCode ? "FIND ME · TELL CREW" : "JOIN A CREW FIRST"}</button>
          <button onClick={shareLink} disabled={!stage} style={{
            flex: 1, padding: "10px 12px", borderRadius: 999,
            background: stage ? "var(--ember)" : "var(--paper-2)",
            color: stage ? "var(--ink)" : "var(--muted)",
            border: "none", cursor: stage ? "pointer" : "default",
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.1, fontWeight: 700,
          }}>SHARE LINK ↗</button>
        </div>
      </div>
    </div>
  );
}

// ── Share Location sheet ─────────────────────────────────────
// Front door for broadcasting *anything* about your location to crew —
// replaces the old one-tap "Crew live" toggle with a Fi-style consent
// moment. Bundles: big start/stop pill, what's-shared checklist (GPS
// + stage), battery cost callout, and an AllTrails-style auto-expire
// picker so sharing dies on its own.

// Next sunrise epoch (UTC ms) computed from FESTIVAL_CONFIG.sunTimes.
// Falls back to festival end if we're past the last sunrise of the run.
function _nextSunriseEpochMs() {
  const now = Date.now();
  const dayKeys = Object.keys(FESTIVAL_CONFIG.dayDates || {}).sort();
  for (const k of dayKeys) {
    const d = FESTIVAL_CONFIG.dayDates[k];
    const rise = (FESTIVAL_CONFIG.sunTimes?.[k]?.rise) || "05:30";
    const [h, m] = rise.split(":").map(Number);
    const epoch = (d.midnightUtc || 0) + h * 3600000 + m * 60000;
    if (epoch > now + 60000) return epoch;       // at least a minute out
  }
  return FESTIVAL_CONFIG.endMs || (now + 4 * 3600000);
}

const _SHARE_EXPIRY_OPTIONS = [
  { key: "1h",       label: "1H",       compute: () => Date.now() + 60 * 60 * 1000 },
  { key: "4h",       label: "4H",       compute: () => Date.now() + 4 * 60 * 60 * 1000 },
  { key: "sunrise",  label: "SUNRISE",  compute: _nextSunriseEpochMs },
  { key: "festival", label: "FESTIVAL", compute: () => FESTIVAL_CONFIG.endMs || (Date.now() + 24 * 3600000) },
];

function _expiryKeyFromState(shareState) {
  if (!shareState?.expiresAt) return "4h";
  const remain = shareState.expiresAt - Date.now();
  if (remain < 90 * 60 * 1000) return "1h";
  if (remain < 5 * 60 * 60 * 1000) return "4h";
  if (shareState.expiresAt < (FESTIVAL_CONFIG.endMs || Infinity) - 60000) return "sunrise";
  return "festival";
}


function ShareLocationSheet({
  onClose, shareState, crewCount, crewCode,
  myStatusStage,
  onSave, onStop, onPickStage,
}) {
  // Stage-level only (15-feature program #2): the crew sees the stage I
  // picked in "I'm at", never my GPS. There is no GPS option to turn on.
  const [expiryKey,    setExpiryKey]    = React.useState(() => _expiryKeyFromState(shareState));

  const active = !!shareState?.active &&
                 (!shareState?.expiresAt || shareState.expiresAt > Date.now());
  const stage         = myStatusStage ? STAGES.find(s => s.id === myStatusStage) : null;

  const handleStart = () => {
    if (!stage || !crewCode) return;
    const opt = _SHARE_EXPIRY_OPTIONS.find(o => o.key === expiryKey) || _SHARE_EXPIRY_OPTIONS[1];
    onSave({
      active: true,
      includeGps: false,
      includeStage: true,
      stageOnly: 2, // this build's format; _migrateShareState leaves it alone
      expiresAt: opt.compute(),
    });
    onClose();
  };

  const handleStop = () => {
    onStop();
    onClose();
  };

  const _fmtRemaining = () => {
    if (!shareState?.expiresAt) return "";
    const mins = Math.max(0, Math.round((shareState.expiresAt - Date.now()) / 60000));
    if (mins < 60) return `${mins}m left`;
    return `${Math.round(mins / 60)}h left`;
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 460,
        background: "var(--paper)", color: "var(--ink)",
        borderRadius: "16px 16px 0 0",
        padding: "16px 18px 28px",
        boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)",
        maxHeight: "90vh", overflowY: "auto",
      }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <span className="mono" style={{ fontSize: 10, letterSpacing: 1.5, fontWeight: 800 }}>SHARE WITH CREW</span>
          <button onClick={onClose} aria-label="Close" style={{
            background: "transparent", border: "none", color: "var(--muted)",
            fontSize: 18, cursor: "pointer", lineHeight: 1,
          }}>×</button>
        </div>

        {/* Crew context line */}
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", fontWeight: 700,
          marginBottom: 12,
        }}>
          {crewCode
            ? <>● {crewCount || 0} IN CREW · {crewCode}</>
            : <>NO CREW YET — JOIN ONE FIRST</>
          }
        </div>

        {/* Big status pill — visual anchor */}
        <div style={{
          background: active ? "var(--ember)" : "var(--paper-2)",
          color: active ? "var(--ink)" : "var(--ink)",
          border: active ? "none" : "1px solid var(--line-2)",
          borderRadius: 14, padding: "14px 16px",
          display: "flex", alignItems: "center", gap: 10,
          marginBottom: 14,
        }}>
          <span style={{
            width: 12, height: 12, borderRadius: 12,
            background: active ? "rgba(var(--ink-rgb),0.92)" : "var(--line-2)",
            animation: active ? "pulse 1.6s infinite" : "none",
          }}/>
          <span className="serif" style={{ fontSize: 18, flex: 1 }}>
            {active ? "Sharing now" : "Not sharing"}
          </span>
          {active && (
            <span className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 700, opacity: 0.85 }}>
              {_fmtRemaining()}
            </span>
          )}
        </div>

        {/* What's shared */}
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700,
          marginBottom: 8,
        }}>WHAT'S SHARED</div>
        <div data-share-stage-row style={{
          display: "flex", alignItems: "center", gap: 10,
          padding: "10px 12px", borderRadius: 10,
          background: "var(--paper-2)", marginBottom: 6,
        }}>
          <span style={{ fontSize: 18 }}>🎪</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500 }}>My stage</div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", marginTop: 2 }}>
              {stage ? stage.name.toUpperCase() : "NOT SET"}
            </div>
          </div>
          {onPickStage && (
            <button type="button" data-share-pick-stage onClick={onPickStage} className="mono" style={{
              background: "var(--ink)", color: "var(--paper)", border: "none", borderRadius: 999,
              padding: "7px 12px", cursor: "pointer", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            }}>{stage ? "CHANGE" : "PICK STAGE"}</button>
          )}
        </div>
        <div data-share-no-gps className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", marginBottom: 14, lineHeight: 1.4 }}>
          STAGE ONLY · YOUR CREW NEVER SEES YOUR GPS
        </div>

        {/* Auto-expire picker */}
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 1.3, color: "var(--muted)", fontWeight: 700,
          marginBottom: 8,
        }}>AUTO-EXPIRE AFTER</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 12 }}>
          {_SHARE_EXPIRY_OPTIONS.map(opt => {
            const on = expiryKey === opt.key;
            return (
              <button key={opt.key} onClick={() => setExpiryKey(opt.key)} style={{
                flex: 1, padding: "8px 4px", borderRadius: 999,
                background: on ? "var(--ink)" : "var(--paper-2)",
                color: on ? "var(--paper)" : "var(--ink)",
                border: on ? "none" : "1px solid var(--line-2)",
                fontFamily: "Geist Mono, monospace", fontSize: 9,
                letterSpacing: 1.1, fontWeight: 700, cursor: "pointer",
              }}>{opt.label}</button>
            );
          })}
        </div>

        {/* Battery callout */}
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 1.1, color: "var(--muted)",
          marginBottom: 14, textAlign: "center",
        }}>
          ⚡ USES ~1% MORE BATTERY PER HOUR
        </div>

        {/* Primary CTA */}
        {active ? (
          <button onClick={handleStop} style={{
            width: "100%", padding: "12px 16px", borderRadius: 999,
            background: "var(--paper-2)", color: "var(--ink)",
            border: "1px solid var(--line-2)", cursor: "pointer",
            fontFamily: "Geist Mono, monospace", fontSize: 10,
            letterSpacing: 1.3, fontWeight: 700,
          }}>STOP SHARING</button>
        ) : (
          <button onClick={handleStart}
            data-share-start
            disabled={!stage || !crewCode}
            style={{
              width: "100%", padding: "12px 16px", borderRadius: 999,
              background: !stage || !crewCode ? "var(--paper-2)" : "var(--ember)",
              color: !stage || !crewCode ? "var(--muted)" : "#fff",
              border: "none",
              cursor: !stage || !crewCode ? "default" : "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 10,
              letterSpacing: 1.3, fontWeight: 700,
            }}>{!crewCode ? "JOIN A CREW FIRST" : stage ? "START SHARING MY STAGE" : "PICK YOUR STAGE FIRST"}</button>
        )}
      </div>
    </div>
  );
}

// Crew radar (15-feature program #2): who in my crew is at which stage,
// from the stage each of them picked. Stage-level only, never a position.
// Biggest group first; ties by stage name so the order never flickers.
// A share saved before stage-only sharing (it may say includeGps: true, and
// carry a public-link token) stays off until a fresh tap: an old share never
// resumes broadcasting on its own. A share this build started is stamped
// stageOnly: 2 and is left alone, so leaving Map and coming back keeps it.
function _migrateShareState(s) {
  if (!s || s.stageOnly === 2) return s;
  return { ...s, active: false, includeGps: false, includeStage: true, token: undefined };
}
function crewRadarRows(crewFriends, now = Date.now()) {
  const by = {};
  for (const f of crewFriends || []) {
    if (!f || !f.stageId) continue;
    const st = STAGES.find(s => s.id === f.stageId);
    if (!st) continue;
    (by[st.id] = by[st.id] || { stage: st, members: [] }).members.push(f);
  }
  return Object.values(by).map(r => {
    const newest = Math.max(...r.members.map(m => m.ts || 0));
    const members = r.members.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return { stage: r.stage, members, minsAgo: newest ? Math.max(0, Math.floor((now - newest) / 60000)) : null };
  }).sort((a, b) => b.members.length - a.members.length || a.stage.name.localeCompare(b.stage.name));
}

function CrewRadar({ crewFriends }) {
  const rows = crewRadarRows(crewFriends);
  if (!rows.length) return null;
  return (
    <div data-crew-radar style={{ flexBasis: "100%", display: "flex", flexDirection: "column", gap: 6 }}>
      <div className="duo-label" style={{ color: "var(--ink-3)" }}>CREW RADAR · BY STAGE</div>
      {rows.map(r => (
        <div key={r.stage.id} data-crew-radar-row={r.stage.id} style={{
          display: "flex", alignItems: "center", gap: 10, padding: "8px 12px",
          borderRadius: 10, background: "var(--s2)", borderLeft: `3px solid ${r.stage.color}`,
          font: "400 13px/1.385 var(--f-ui)", color: "var(--ink)",
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600 }}>{r.stage.name}</div>
            <div style={{ color: "var(--ink-2)", overflowWrap: "anywhere" }}>{r.members.map(m => m.name).join(", ")}</div>
          </div>
          <span style={{ color: "var(--ink-2)", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
            {r.members.length}{r.minsAgo == null ? "" : r.minsAgo < 1 ? " · now" : ` · ${r.minsAgo}m`}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Meetups sheet ──────────────────────────────────────────────
// List + create form for offline-first crew meetup primitives. Same
// backdrop + paper pattern as ShareLocationSheet/IAmAtSheet.
function MeetupsSheet({ onClose }) {
  const [list, setList] = React.useState(() => upcomingMeetups());
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState("");
  const [stageId, setStageId] = React.useState(STAGES[0]?.id || "");
  const [whenLocal, setWhenLocal] = React.useState(() => {
    // Default to 1 hour from now, formatted for <input type="datetime-local">
    const d = new Date(Date.now() + 60 * 60 * 1000);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  const [notes, setNotes] = React.useState("");

  const reset = () => {
    setCreating(false);
    setName("");
    setStageId(STAGES[0]?.id || "");
    setNotes("");
  };

  const handleSave = () => {
    const atTs = new Date(whenLocal).getTime();
    if (!atTs || Number.isNaN(atTs)) return;
    const finalName = name.trim() || (STAGES.find(s => s.id === stageId)?.name || "Meetup");
    addMeetup({ festivalId: FESTIVAL_CONFIG.id, name: finalName, stageId, atTs, notes: notes.trim() });
    setList(upcomingMeetups());
    reset();
  };
  const handleRemove = (id) => {
    removeMeetup(id);
    setList(upcomingMeetups());
  };
  // Send to crew (15-feature program #3): the user's tap posts the meetup to
  // the crew thread, stage and time only. No crew code, no button.
  const crewCode = sbCrewSendCode();
  const [sent, setSent] = React.useState({});
  const sendToCrew = async (m) => {
    const body = _formatMeetupBody(m, FESTIVAL_CONFIG.id);
    if (!crewCode || !body) return;
    setSent(x => ({ ...x, [m.id]: "sending" }));
    const { error, queued } = await sbCrewSendMessage(crewCode, sbGetMyPresId(), plurskyLocalName() || "Me", body);
    setSent(x => ({ ...x, [m.id]: queued ? "queued" : error ? "failed" : "sent" }));
  };

  const fmtWhen = (ts) => {
    try {
      const d = new Date(ts);
      const today = new Date();
      const sameDay = d.toDateString() === today.toDateString();
      const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
      const mins = Math.round((ts - Date.now()) / 60000);
      const rel = mins < 60 ? `IN ${Math.max(1, mins)}M`
                : mins < 24 * 60 ? `IN ${Math.round(mins / 60)}H`
                : `${d.toLocaleDateString([], { weekday: "short" }).toUpperCase()}`;
      return { primary: time, rel: sameDay ? rel : `${rel} · ${d.toLocaleDateString([], { weekday: "short" })}` };
    } catch { return { primary: "—", rel: "" }; }
  };

  return (
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 460,
        background: "var(--paper)", color: "var(--ink)",
        borderRadius: "16px 16px 0 0",
        padding: "16px 18px 28px",
        boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)",
        maxHeight: "90vh", overflowY: "auto",
      }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <span className="mono" style={{ fontSize: 10, letterSpacing: 1.5, fontWeight: 800 }}>MEETUPS</span>
          <button onClick={onClose} aria-label="Close" style={{
            background: "transparent", border: "none", color: "var(--muted)",
            fontSize: 18, cursor: "pointer", lineHeight: 1,
          }}>×</button>
        </div>

        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", fontWeight: 700, marginBottom: 12 }}>
          AGREE ON A PLACE + TIME BEFORE SERVICE DIES
        </div>

        {/* List */}
        {list.length === 0 && !creating && (
          <div style={{
            padding: "20px 12px", borderRadius: 12,
            background: "var(--paper-2)", textAlign: "center", marginBottom: 12,
          }}>
            <div className="serif" style={{ fontSize: 18, marginBottom: 4 }}>No meetups yet</div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.1, color: "var(--muted)" }}>
              CREATE ONE BELOW
            </div>
          </div>
        )}

        {list.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
            {list.map(m => {
              const stage = m.stageId ? STAGES.find(s => s.id === m.stageId) : null;
              const tFmt = fmtWhen(m.atTs);
              return (
                <div key={m.id} style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 12px", borderRadius: 12,
                  background: "var(--paper-2)",
                  borderLeft: stage ? `3px solid ${stage.color}` : "3px solid var(--line-2)",
                }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="serif" style={{ fontSize: 16, lineHeight: 1.2 }}>{m.name}</div>
                    <div className="mono" style={{
                      fontSize: 9, letterSpacing: 1.1, color: "var(--muted)",
                      marginTop: 3, display: "flex", gap: 6, flexWrap: "wrap",
                    }}>
                      {stage && <span style={{ color: stage.color, fontWeight: 700 }}>{stage.name.toUpperCase()}</span>}
                      <span>{tFmt.primary}</span>
                      <span style={{ opacity: 0.6 }}>· {tFmt.rel}</span>
                    </div>
                  </div>
                  {crewCode && (
                    <button type="button" data-meetup-send={m.id} disabled={sent[m.id] === "sending" || sent[m.id] === "sent" || sent[m.id] === "queued"}
                      onClick={() => sendToCrew(m)} className="mono" style={{
                        minHeight: 44, padding: "0 10px", borderRadius: 10, background: "transparent",
                        border: "1px solid var(--line-2)", color: "var(--ink)", fontSize: 10, letterSpacing: 1.1, fontWeight: 700, cursor: "pointer",
                      }}>{({ sending: "SENDING", sent: "SENT", queued: "QUEUED", failed: "RETRY" })[sent[m.id]] || "SEND TO CREW"}</button>
                  )}
                  <button onClick={() => handleRemove(m.id)} aria-label="Remove" style={{
                    background: "transparent", border: "none", color: "var(--muted)",
                    fontSize: 16, cursor: "pointer", lineHeight: 1, padding: 4,
                  }}>×</button>
                </div>
              );
            })}
          </div>
        )}

        {/* Create form */}
        {!creating ? (
          <button onClick={() => setCreating(true)} style={{
            width: "100%", padding: "12px 16px", borderRadius: 999,
            background: "var(--ember)", color: "var(--on-ember)", border: "none",
            cursor: "pointer", fontFamily: "Geist Mono, monospace",
            fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
          }}>+ NEW MEETUP</button>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <input value={name} onChange={(e) => setName(e.target.value)}
              placeholder={`Find a stage or friend`} maxLength={60}
              style={{
                padding: "10px 12px", borderRadius: 10,
                border: "1px solid var(--line-2)", background: "var(--paper)",
                fontFamily: "Geist", fontSize: 14, color: "var(--ink)",
              }}/>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
              {STAGES.map(s => {
                const on = stageId === s.id;
                return (
                  <button key={s.id} onClick={() => setStageId(s.id)} style={{
                    padding: "6px 4px", borderRadius: 8,
                    background: on ? s.color : "var(--paper-2)",
                    color: on ? _inkOnHex(s.color) : "var(--ink)",
                    border: on ? "none" : "1px solid var(--line-2)",
                    fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 0.8,
                    fontWeight: on ? 700 : 500, cursor: "pointer",
                  }}>{s.short}</button>
                );
              })}
            </div>
            <input type="datetime-local"
              value={whenLocal} onChange={(e) => setWhenLocal(e.target.value)}
              style={{
                padding: "10px 12px", borderRadius: 10,
                border: "1px solid var(--line-2)", background: "var(--paper)",
                fontFamily: "Geist", fontSize: 14, color: "var(--ink)",
              }}/>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)" maxLength={200} rows={2}
              style={{
                padding: "10px 12px", borderRadius: 10,
                border: "1px solid var(--line-2)", background: "var(--paper)",
                fontFamily: "Geist", fontSize: 13, color: "var(--ink)", resize: "none",
              }}/>
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={reset} style={{
                flex: 1, padding: "10px 12px", borderRadius: 999,
                background: "var(--paper-2)", color: "var(--ink)",
                border: "1px solid var(--line-2)", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
              }}>CANCEL</button>
              <button onClick={handleSave} style={{
                flex: 1, padding: "10px 12px", borderRadius: 999,
                background: "var(--ember)", color: "var(--on-ember)", border: "none", cursor: "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
              }}>SAVE</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Saved-set reminders ──────────────────────────────────────
// 15-min-before reminder hook. Fires a Web Notification when a saved set
// is about to start. Two layers:
//   1) Permission + opt-in persisted in localStorage ("notify_enabled")
//   2) setInterval(60s) checks real wall-clock against each saved set's
//      absolute start time; fires once per set, deduped via fired Set.
// Limitation: only works while the app is open in a tab. Reliable
// background delivery requires a Web Push subscription + backend; the
// SW push handler in sw.js is already wired for that future swap.
function readNotifyEnabled() {
  try { return localStorage.getItem("notify_enabled") === "1"; } catch { return false; }
}
function writeNotifyEnabled(v) {
  try { localStorage.setItem("notify_enabled", v ? "1" : "0"); } catch {}
}
function _setStartRealMs(artist) {
  // (day, "HH:MM") → the instant the set starts.
  const meta = _cfgActDayDate(FESTIVAL_CONFIG, artist);
  if (!meta) return null;
  // No reminder without a confirmed time (it used to fall out as NaN by luck).
  if (setTimeStatus(artist) !== "confirmed") return null;
  // The festival's clock, not the phone's: a phone still on another time zone
  // would otherwise ring hours off.
  return _wallMs(meta, artist.start, FESTIVAL_CONFIG.tz);
}
function useSavedSetReminders(savedIds, enabled) {
  const firedRef = React.useRef(new Set());
  React.useEffect(() => {
    if (!enabled) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const readLead = () => {
      try {
        const raw = parseInt(localStorage.getItem("plursky_reminder_lead_min") || "", 10);
        if ([5, 15, 30, 60].includes(raw)) return raw;
      } catch {}
      return 15;
    };
    const tick = () => {
      const now = Date.now();
      const leadMin = readLead();
      savedIds.forEach(id => {
        if (firedRef.current.has(id)) return;
        const a = ARTISTS.find(x => x.id === id);
        if (!a) return;
        const startMs = _setStartRealMs(a);
        if (!startMs) return;
        const minsUntil = (startMs - now) / 60000;
        // Fire once when 0..leadMin minutes out
        if (minsUntil > 0 && minsUntil <= leadMin) {
          firedRef.current.add(id);
          try {
            const stage = STAGES.find(s => s.id === a.stage);
            new Notification(`${a.name} in ${Math.round(minsUntil)} min`, {
              body: `${stage?.name || a.stage} · ${fmt12(a.start)}`,
              tag: `set-${id}`,
              icon: "/og.svg",
            });
          } catch {}
        }
      });
    };
    tick();
    const id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [savedIds, enabled]);
}

function NotifyPill({ enabled, onChange }) {
  const supported = typeof Notification !== "undefined";
  const denied = supported && Notification.permission === "denied";
  const onClick = async () => {
    if (!supported) return;
    if (enabled) { writeNotifyEnabled(false); onChange(false); return; }
    let perm = Notification.permission;
    if (perm === "default") {
      try { perm = await Notification.requestPermission(); } catch { perm = "denied"; }
    }
    if (perm !== "granted") { onChange(false); return; }
    writeNotifyEnabled(true);
    onChange(true);
    try {
      new Notification("Plursky notifications on", {
        body: "You'll get a heads-up 15 min before saved sets.",
        tag: "notify-on",
        icon: "/og.svg",
      });
    } catch {}
  };
  const label = !supported ? "N/A" : denied ? "BLOCKED" : enabled ? "🔔 ON" : "🔔 OFF";
  return (
    <button onClick={onClick} disabled={!supported || denied} title="Set reminders 15 min before saved sets" style={{
      display: "flex", alignItems: "center", gap: 4,
      background: enabled ? "var(--ember)" : "var(--paper)",
      color: enabled ? "var(--ink)" : "var(--muted)",
      border: enabled ? "none" : "1px solid var(--line-2)",
      borderRadius: 999, padding: "3px 8px",
      fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
      cursor: supported && !denied ? "pointer" : "not-allowed",
      opacity: !supported || denied ? 0.55 : 1,
    }}>{label}</button>
  );
}

// ── Weather strip ────────────────────────────────────────────
// Live conditions at the festival lat/lng via Open-Meteo (free, no
// auth, CORS-friendly). Cached in localStorage for 1h so we don't
// hammer the API on every map mount. Vegas mid-May norms: 85°F days,
// 60°F nights, occasional 20+ mph wind gusts that knock totems over.
const WMO_LABELS = {
  0:"Clear", 1:"Mostly clear", 2:"Partly cloudy", 3:"Overcast",
  45:"Fog", 48:"Icy fog",
  51:"Drizzle", 53:"Drizzle", 55:"Drizzle",
  61:"Rain", 63:"Rain", 65:"Heavy rain",
  71:"Snow", 73:"Snow", 75:"Snow",
  80:"Showers", 81:"Showers", 82:"Heavy showers",
  95:"Thunder", 96:"Thunder", 99:"Severe thunder",
};
function _weatherEmoji(code, isNight) {
  if (code === 0 || code === 1) return isNight ? "🌙" : "☀️";
  if (code === 2 || code === 3) return "☁️";
  if (code === 45 || code === 48) return "🌫️";
  if (code >= 51 && code <= 65) return "🌧️";
  if (code >= 71 && code <= 75) return "🌨️";
  if (code >= 80 && code <= 82) return "🌧️";
  if (code >= 95) return "⛈️";
  return "🌡️";
}
function _weatherVibe({ tempF, windMph, code }) {
  if (code >= 95) return "Lightning — find shelter NOW.";
  if (code >= 61 && code <= 82) return "Rain — kandi runs first, dance second.";
  if (windMph >= 25) return "Heavy gusts — secure totems and headpieces.";
  if (windMph >= 15) return "Breezy — light layers stay zipped.";
  if (tempF <= 55) return "Cold for Vegas — long sleeves, hand warmers.";
  if (tempF <= 62) return "Cool night — bring a hoodie for sunrise.";
  if (tempF <= 72) return "Perfect dancing weather.";
  if (tempF <= 82) return "Warm — hydrate every set.";
  return "Hot — water station every set, no excuses.";
}
function readCachedWeather() {
  try {
    const raw = localStorage.getItem("weather_cache");
    if (!raw) return null;
    const obj = JSON.parse(raw);
    if (!obj || !obj.ts || Date.now() - obj.ts > 60 * 60 * 1000) return null;
    return obj.data;
  } catch { return null; }
}
function writeCachedWeather(data) {
  try { localStorage.setItem("weather_cache", JSON.stringify({ ts: Date.now(), data })); } catch {}
}
function useWeather() {
  const [w, setW] = React.useState(readCachedWeather);
  React.useEffect(() => {
    if (w) return;
    const lat = FESTIVAL_LAT, lng = FESTIVAL_LNG;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m,weather_code,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph`;
    let cancelled = false;
    fetch(url)
      .then(r => r.ok ? r.json() : null)
      .then(j => {
        if (cancelled || !j?.current) return;
        const data = {
          tempF:    Math.round(j.current.temperature_2m),
          windMph:  Math.round(j.current.wind_speed_10m),
          code:     j.current.weather_code,
          isDay:    !!j.current.is_day,
        };
        writeCachedWeather(data);
        setW(data);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [w]);
  return w;
}
function WeatherStrip() {
  const w = useWeather();
  if (!w) return null;
  const label = WMO_LABELS[w.code] || "Conditions";
  const emoji = _weatherEmoji(w.code, !w.isDay);
  const isAlert = w.code >= 95 || w.windMph >= 25 || (w.code >= 61 && w.code <= 82);
  return (
    <div style={{
      width: "100%", display: "flex", alignItems: "center", gap: 8,
      padding: "5px 11px", marginTop: 6, borderRadius: 999,
      background: isAlert ? "rgba(var(--signal-rgb),0.10)" : "var(--paper-2)",
      border: `1px solid ${isAlert ? "rgba(var(--signal-rgb),0.45)" : "var(--line)"}`,
    }}>
      <span style={{ fontSize: 14, lineHeight: 1, flexShrink: 0 }}>{emoji}</span>
      <span className="mono" style={{
        fontSize: 9, letterSpacing: 1.2, fontWeight: 700, flexShrink: 0,
        color: isAlert ? "var(--ember-ink)" : "var(--muted)",
      }}>{(FESTIVAL_CONFIG.locationShort || FESTIVAL_CONFIG.brand || "").toUpperCase()}</span>
      <span style={{
        flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: "var(--ink)",
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      }}>{w.tempF}°F · {label}</span>
      <span className="mono" style={{
        fontSize: 9, letterSpacing: 0.8, fontWeight: 600, color: "var(--muted)", flexShrink: 0,
      }}>{w.windMph} MPH</span>
    </div>
  );
}

// Sunrise countdown to Kinetic Field — only renders 90 min before
// sunrise to 30 min after. EDC's sunrise sets at KIN are the festival's
// signature moment; this strip flags it so a vet doesn't sleep through.
function SunriseStrip({ avatar, onSelect }) {
  const sun = NOW.night != null ? FESTIVAL_CONFIG.sunTimes?.[NOW.night] : null;
  if (!sun) return null;
  const nowMin = toNightMin(NOW.time);
  const riseMin = toNightMin(sun.rise);
  const minsUntil = riseMin - nowMin;
  // Render window: 90 min before → 30 min after sunrise
  if (minsUntil > 90 || minsUntil < -30) return null;
  const kin = STAGES.find(s => s.id === "kinetic");
  if (!kin) return null;
  const dist = Math.hypot(kin.x - avatar.x, kin.y - avatar.y);
  const walk = computeWalkRange(avatar, kin, dist, NOW.time);
  const walkLabel = walkMinsLabel(walk);
  const isUp = minsUntil <= 0;

  return (
    <button onClick={() => onSelect(kin.id)} style={{
      width: "100%", display: "flex", alignItems: "center", gap: 8,
      padding: "5px 11px", marginTop: 6,
      background: "linear-gradient(90deg, var(--signal) 0%, var(--signal) 60%, var(--signal) 100%)",
      color: "var(--on-signal)", border: "none", borderRadius: 999,
      cursor: "pointer", textAlign: "left",
      boxShadow: "0 3px 10px rgba(var(--signal-rgb),0.30)",
    }}>
      <span style={{ fontSize: 14, lineHeight: 1, flexShrink: 0 }}>🌅</span>
      <span className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 800, opacity: 0.92, flexShrink: 0 }}>SUNRISE</span>
      <span style={{
        flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500,
        whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
      }}>{isUp ? "Sun's up — head to the lotus" : "Hold the line"}</span>
      <span className="mono" style={{ fontSize: 10, letterSpacing: 1, fontWeight: 800, flexShrink: 0 }}>
        {isUp ? "NOW" : `${minsUntil}M`}{walkLabel ? ` \u00b7 ${walkLabel}M` : ""}
      </span>
    </button>
  );
}

function NextSetStrip({ savedIds, avatar, onSelect }) {
  const next = findNextSavedSet(savedIds);
  if (!next) return null;
  const stage = STAGES.find(s => s.id === next.artist.stage);
  if (!stage) return null;
  const dist = Math.hypot(stage.x - avatar.x, stage.y - avatar.y);
  const walk = computeWalkRange(avatar, stage, dist, NOW.time);
  const walkLabel = walkMinsLabel(walk);

  // "LIVE — 38m" vs "IN 0h 24m" framing
  const headline = next.isLive
    ? `LIVE · ${next.minsLeft}M`
    : next.minsUntil < 60
        ? `IN ${next.minsUntil}M`
        : `IN ${Math.floor(next.minsUntil/60)}H ${next.minsUntil%60}M`;
  // Walk vs start-time tension flag
  const willBeLate = walkLabel != null && !next.isLive && walk.hi >= next.minsUntil && next.minsUntil > 0;

  return (
    <button onClick={() => onSelect(stage.id)} style={{
      width: "100%", display: "flex", alignItems: "center", gap: 9,
      padding: "6px 10px", marginTop: 6,
      background: next.isLive ? "var(--ember)" : "var(--ink)",
      color: next.isLive ? "var(--ink)" : "var(--paper)",
      border: "none", borderRadius: 12,
      cursor: "pointer", textAlign: "left",
      boxShadow: next.isLive ? "0 3px 10px rgba(var(--signal-rgb),0.30)" : "0 2px 6px rgba(var(--shade-rgb),0.15)",
    }}>
      <div style={{ width: 5, alignSelf: "stretch", borderRadius: 3, background: stage.color }}/>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="mono" style={{
          fontSize: 8, letterSpacing: 1.3, fontWeight: 700, opacity: 0.7, lineHeight: 1.1,
        }}>{next.isLive ? "★ NEXT — LIVE" : "★ NEXT"}</div>
        <div className="serif" style={{
          fontSize: 14, lineHeight: 1.15, letterSpacing: -0.2,
          whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
        }}>
          {next.artist.name}
          <span className="mono" style={{ fontSize: 9, letterSpacing: 0.8, opacity: 0.6, marginLeft: 6 }}>
            {stage.short} · {fmt12(next.artist.start)}
          </span>
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div className="mono" style={{ fontSize: 10, letterSpacing: 1.1, fontWeight: 800, lineHeight: 1.1 }}>
          {headline}
        </div>
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 0.9, fontWeight: 600,
          opacity: willBeLate ? 1 : 0.7,
          color: willBeLate ? "var(--signal-ink)" : "inherit",
          marginTop: 1,
        }}>{walkLabel ? `${walkLabel}M` : "\u2014"}{willBeLate ? " \u26a0" : ""}</div>
      </div>
    </button>
  );
}

function MapScreen({ state, setState }) {
  const [selectedStage, setSelectedStage] = React.useState(state.focusStage || null);
  const [gpsLive, setGpsLive] = React.useState(true);
  const [demoAvatar, setDemoAvatar] = React.useState(AVATAR_START);
  const [friends, setFriends] = React.useState(FRIENDS);
  const [peek, setPeek] = React.useState(false);
  const [meetMode, setMeetMode] = React.useState(false);
  const [meetTarget, setMeetTarget] = React.useState(null);
  const [meetGroup, setMeetGroup] = React.useState([]);
  // Rally: a meet point I've broadcast to my crew (sender), and one a crew
  // member has broadcast to me (receiver). dismissed tracks rallies I've
  // declined so the 20s re-broadcast doesn't keep re-popping the banner.
  const [rallySent, setRallySent] = React.useState(false);
  const [incomingRally, setIncomingRally] = React.useState(null);
  // The rally's stage on this festival's map. A rally carries no position, so
  // one naming a stage this festival does not have shows nothing.
  const rallyStage = incomingRally ? (STAGES || []).find(s => s.id === incomingRally.stageId) || null : null;
  const dismissedRallyRef = React.useRef(new Set());
  // "Crew gathered here": dismissed cluster signature (stageId:count) so the
  // nudge only re-appears when the gathering grows.
  const [clusterDismissed, setClusterDismissed] = React.useState(null);
  const clearMeet = () => { setMeetMode(false); setMeetTarget(null); setMeetGroup([]); setRallySent(false); sbClearRally(); };

  // Saved stages — a lightweight bookmark set persisted to localStorage so
  // "♥ SAVE" on the place card sticks across sessions. Surfaced back on the
  // card (filled heart) and as a ♥ marker in the search list.
  const [savedStages, setSavedStages] = React.useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem("plursky_saved_stages_v1") || "[]")); }
    catch { return new Set(); }
  });
  const toggleSavedStage = React.useCallback((id) => {
    setSavedStages(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      try { localStorage.setItem("plursky_saved_stages_v1", JSON.stringify([...next])); } catch {}
      return next;
    });
  }, []);
  // "GO HERE" on a stage → enter a lightweight navigation mode. Selecting a
  // stage already draws the animated walking route + ETA on the map (see the
  // route-line block in the SVG); GO HERE just collapses the full place card
  // to a slim "ROUTING TO" bar so that route is visible and you can start
  // walking. No meet-card reuse — this is purpose-built wayfinding chrome.
  const [navigating, setNavigating] = React.useState(false);
  // Any change of selected stage (pick a different one, or close) exits nav
  // mode so the next stage opens to its full card. GO HERE keeps the SAME
  // selectedStage, so this effect doesn't fire and nav mode sticks.
  React.useEffect(() => { setNavigating(false); }, [selectedStage]);
  const goToStage = React.useCallback((st) => {
    if (!st) return;
    setNavigating(true);
  }, []);

  const [search, setSearch] = React.useState("");
  // Bottom search sheet (Apple Maps pattern). Tap to expand from a thin
  // pill to a full sheet showing Find Nearby + heads-up strips. Auto-expands
  // when the user starts typing.
  const [searchSheetExpanded, setSearchSheetExpanded] = React.useState(false);
  const [heading, setHeading] = React.useState(0);
  const [chatFriend, setChatFriend] = React.useState(null);
  const [rideshareOpen, setRideshareOpen] = React.useState(false);
  const [showLabels, setShowLabels] = React.useState(false);
  // Official patron map over the real basemap: always on, no toggle. A
  // More-menu control was proposed with this layer and VETOED — the poster
  // IS the festival map, so a switch to turn it off is a setting nobody
  // needs and one more row in an already-long menu. RealMap's `officialMap`
  // prop defaults to true and stays in its signature so the layer remains
  // addressable if that call is ever revisited.
  const [showHeat,   setShowHeat]   = React.useState(false);
  // Amenity key — the poster prints its own legend, but at phone width it
  // renders a few pixels tall and is unreadable. This draws Plursky's own
  // key over the map and doubles as a filter (tap a row → only that type),
  // which the baked-in raster legend can never do.
  const [amenityKey, setAmenityKey] = React.useState(false);
  const [amenityFilter, setAmenityFilter] = React.useState(null);
  // The board's category chips (Jake, 2026-10-06): Stages / Water / Medical /
  // Crew, one at a time. Water and Medical show only that amenity type and
  // exist only where the festival's map carries it, on the drawn map (the
  // real map draws no amenities). Crew shows real presence, never a sample.
  const [mapCat, setMapCat] = React.useState("stages");
  // Real map — the DEFAULT since 2026-10-13 (Jake: "real map + poster overlay
  // becomes the default everywhere"); it was an opt-in BETA from 2026-08-22.
  // Never again a broken festival-night map (EDC 2026-05-15 revert 139b50e):
  // auto-fallback to the offline-safe SVG TopDownMap on offline-at-mount,
  // 12s boot timeout, 6 tile errors pre-first-load, or lib-load failure, and a
  // fallback holds for the rest of the session (sessionStorage) so a bad
  // network is not retried on every visit to the tab. "plursky_use_realmap" =
  // "0" is the user's own choice of the festival art map, and sticks.
  // `mapMode: "real"` festivals have no map art and no stage grid to draw —
  // III Points 2026 is the first. For them the real basemap is not the BETA
  // alternative to a festival map, it IS the festival map, so it opens on and
  // the More-menu row that would toggle it away is not rendered. Drawing an
  // SVG ground plate for a venue whose layout nobody has published would be
  // the poster-space-as-world-space defect PR #36 removed from EDC LV.
  const REAL_MAP_ONLY = FESTIVAL_CONFIG.mapMode === "real";
  const [useRealMap, setUseRealMap] = React.useState(() => {
    if (REAL_MAP_ONLY) return true;
    try {
      if (sessionStorage.getItem("plursky_realmap_failed") === "1") return false;
      return localStorage.getItem("plursky_use_realmap") !== "0";
    } catch { return true; }
  });
  // Every meet target is built through _meetTargetFor (#313 item 7), and an
  // existing one is re-built when the map on screen changes.
  // SPEC-178: your tagged photos and videos as pins at their capture GPS, on
  // the real map only (the drawn map is poster art; a GPS fix placed on it is
  // an estimate, and the lock is "no estimate"). On by default, a Layers row
  // turns it off. Read from the on-device store; nothing here syncs or sends.
  const [showMyPins, setShowMyPins] = React.useState(() => {
    try { return localStorage.getItem("plursky_map_mypins") !== "0"; } catch { return true; }
  });
  const [myMoments, setMyMoments] = React.useState(_mapMyMoments);
  React.useEffect(() => {
    const on = () => setMyMoments(_mapMyMoments());
    window.addEventListener("plursky-moments-change", on);
    return () => window.removeEventListener("plursky-moments-change", on);
  }, []);
  const photoPins = React.useMemo(
    () => (useRealMap && showMyPins ? _momentPinsFor(myMoments, FESTIVAL_CONFIG.id) : _NO_PINS),
    [useRealMap, showMyPins, myMoments]);
  const [pinView, setPinView] = React.useState(null); // { moments, index }
  const openPinned = React.useCallback((ids) => {
    const want = new Set(ids || []);
    const items = myMoments.filter(m => want.has(m.id))
      .sort((a, b) => String(a.takenAt || "").localeCompare(String(b.takenAt || "")) || (a.createdAt || 0) - (b.createdAt || 0));
    if (items.length) setPinView({ moments: items, index: 0 });
  }, [myMoments]);
  const setMeet = (t) => setMeetTarget(_meetTargetFor(t, useRealMap));
  React.useEffect(() => { setMeetTarget(t => _meetTargetFor(t, useRealMap)); }, [useRealMap]);
  // What the maps may draw: a text-only target has no position.
  const meetPin = meetTarget && !meetTarget.textOnly ? meetTarget : null;
  // GO HERE routes to a stage only where the map on screen can place it.
  const canRouteToStage = !useRealMap || REAL_MAP_PLACES_CHECKED;
  // The posture label says what the map on screen can claim (POSTER_TIER).
  // Unchecked art is drawn faded AND its stages are pending, so it says both.
  // Wherever a plate drawn for another edition is on screen, the label names
  // that edition first: last year's layout is true of the art, not of this
  // festival. The real map draws no art at tier "none", so it stays unprefixed.
  const artOnScreen = useRealMap ? POSTER_TIER !== "none" : !!FESTIVAL_CONFIG.mapImage;
  const artYear = artOnScreen && _mapArtIsOtherEdition(FESTIVAL_CONFIG) ? `${FESTIVAL_CONFIG.mapArtYear} MAP · ` : "";
  const mapPostureLabel = artYear + (REAL_MAP_ONLY || (useRealMap && !REAL_MAP_PLACES_CHECKED)
    ? (useRealMap && POSTER_TIER === "fitted" ? (ART_GEOREF && ART_GEOREF.approximate ? "APPROX MAP · NO STAGE PINS" : "OFFICIAL MAP · NO STAGE PINS")
      : useRealMap && POSTER_TIER === "unchecked" ? "NOT TO SCALE · NO STAGE PINS" : "VENUE MAP · NO STAGE PINS")
    : FESTIVAL_CONFIG.mapImage && (FESTIVAL_CONFIG.gpsAnchors || []).length >= 3
        ? "OFFICIAL MAP"
        : "LAYOUT ONLY");
  // The amenities the map on screen can place: all of them on the drawn map,
  // only checked-geometry ones on the real map (the same rule as stage pins).
  const mapAmenities = useRealMap ? REAL_MAP_AMENITIES : (typeof AMENITIES !== "undefined" ? AMENITIES : []);
  const [realMapNote, setRealMapNote] = React.useState(null);
  const _disableRealMap = (why) => {
    // On a REAL_MAP_ONLY festival there is no festival map to fall back TO —
    // TopDownMap would render an empty plate with no stages and no art, which
    // reads as a broken app rather than as "not published yet". Keep the real
    // map mounted so its own error surface (and the venue card under it) is
    // what the user sees.
    // RealMap holds its own persistent error card + RETRY for this case (M1);
    // the 7-second note that used to show here vanished and left nothing.
    if (REAL_MAP_ONLY) return;
    try { sessionStorage.setItem("plursky_realmap_failed", "1"); } catch {}
    setUseRealMap(false);
    // Offline is said as offline (L7): the festival map below is the cached one.
    const offline = (typeof navigator !== "undefined" && navigator.onLine === false) || why === "No network connection";
    setRealMapNote((offline ? "Offline" : (why || "Real map unavailable")) + " — festival map shown");
    setTimeout(() => setRealMapNote(null), 7000);
  };
  // v133: pinch/button zoom + pan over the SVG TopDownMap. zoom=1 is fit-screen
  // (the v1.0 default view); >1 zooms in, <1 reveals more whitespace around
  // the festival footprint. Pan only takes effect when zoom > 1 — at zoom 1
  // a single tap still picks a stage (no gesture conflict).
  const [mapZoom, setMapZoom] = React.useState(1);
  const [mapPan,  setMapPan]  = React.useState({ x: 0, y: 0 });
  const MAP_ZOOM_MIN = 0.7, MAP_ZOOM_MAX = 3.5;
  // The +/− column drives whichever map is on screen. On the real map they
  // drove the SVG map's state only and did nothing (#313 review); RealMap now
  // hands back a small control (zoomIn/zoomOut/reset) and reports its view.
  const realMapCtl = React.useRef(null);
  const [realView, setRealView] = React.useState({ atMin: false, atMax: false, atHome: true });
  const zoomIn  = () => useRealMap ? realMapCtl.current?.zoomIn() : setMapZoom(z => Math.min(MAP_ZOOM_MAX, +(z * 1.4).toFixed(3)));
  const zoomOut = () => useRealMap ? realMapCtl.current?.zoomOut() : setMapZoom(z => Math.max(MAP_ZOOM_MIN, +(z / 1.4).toFixed(3)));
  const zoomReset = () => { if (useRealMap) { realMapCtl.current?.reset(); return; } setMapZoom(1); setMapPan({ x: 0, y: 0 }); };
  const zoomInOff  = useRealMap ? realView.atMax : mapZoom >= MAP_ZOOM_MAX;
  const zoomOutOff = useRealMap ? realView.atMin : mapZoom <= MAP_ZOOM_MIN;
  const zoomMoved  = useRealMap ? !realView.atHome : (mapZoom !== 1 || mapPan.x !== 0 || mapPan.y !== 0);
  const [mapBox, setMapBox] = React.useState(null);   // where the wellness panel opens
  const [iAmAtOpen, setIAmAtOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const [meetupsOpen, setMeetupsOpen] = React.useState(false);
  // Local meetup list, refreshed on a 30s tick so the "IN 5M" countdowns
  // stay sensible and stale entries (>30 min past) clear themselves.
  const [meetups, setMeetups] = React.useState(() => upcomingMeetups());
  React.useEffect(() => {
    const id = setInterval(() => setMeetups(upcomingMeetups()), 30000);
    return () => clearInterval(id);
  }, []);
  // Also refresh whenever the meetups sheet closes (likely added/removed one)
  React.useEffect(() => {
    if (!meetupsOpen) setMeetups(upcomingMeetups());
  }, [meetupsOpen]);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [packsOpen, setPacksOpen] = React.useState(false);
  React.useEffect(() => { _refreshPacksInBackground().catch(() => {}); }, []);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [surveyOpen, setSurveyOpen] = React.useState(false);
  // Founder tool (survey.jsx). Read once — the flag only changes via a
  // ?survey=1 visit, which reloads anyway.
  const surveyOn = React.useMemo(() => typeof surveyEnabled === "function" && surveyEnabled(), []);
  const [myStatusStage, setMyStatusStage] = React.useState(() => getMyStatus()?.stage || null);
  // shareState replaces the legacy `crewLive` boolean — single source of
  // truth for "what am I broadcasting and until when". Persisted so the
  // share survives app reloads but always respects the expiresAt watchdog.
  const [shareState, setShareState] = React.useState(() => {
    try {
      const s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
      if (s && s.expiresAt && s.expiresAt <= Date.now()) return null; // expired
      return _migrateShareState(s);
    } catch { return null; }
  });
  const isSharing = !!shareState?.active &&
                    (!shareState?.expiresAt || shareState.expiresAt > Date.now());
  const [crewSnap, setCrewSnap] = React.useState(() => sbGetPresSnap());
  const crewName = React.useMemo(() => {
    return plurskyLocalName();
  }, []);
  // Push-style reminders for saved sets — see useSavedSetReminders below.
  const [notifyEnabled, setNotifyEnabled] = React.useState(readNotifyEnabled);
  useSavedSetReminders(state.saved, notifyEnabled);
  // Compass mode — rotate the entire map so the user's facing direction is
  // always "up". Uses DeviceOrientationEvent (with iOS permission gate).
  const [compass, setCompass] = React.useState(false);
  const [compassHeading, setCompassHeading] = React.useState(0);
  const [compassStatus, setCompassStatus] = React.useState("off"); // off/locating/live/denied/unavailable

  // Allowed but silent (a computer, a phone with no compass): say so, and let
  // the switch go back to off.
  React.useEffect(() => {
    if (compassStatus === "denied") window.plurskyToast?.("Compass access is off. Allow motion access to turn the map with you.", { error: true });
    if (compassStatus === "unavailable") window.plurskyToast?.("This device has no compass.");
    if (compassStatus !== "locating") return;
    const t = setTimeout(() => { setCompass(false); setCompassStatus("unavailable"); }, 4000);
    return () => clearTimeout(t);
  }, [compassStatus]);
  // Escape closes the menu that is open, then leaves meet mode.
  useEscapeToClose(() => {
    if (moreOpen) setMoreOpen(false);
    else if (menuOpen) setMenuOpen(false);
    else if (meetMode) clearMeet();
  }, !!(moreOpen || menuOpen || meetMode));
  const enableCompass = React.useCallback(async () => {
    if (typeof DeviceOrientationEvent === "undefined") {
      setCompassStatus("unavailable"); return;
    }
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        const result = await DeviceOrientationEvent.requestPermission();
        if (result !== "granted") { setCompassStatus("denied"); return; }
      } catch { setCompassStatus("denied"); return; }
    }
    setCompassStatus("locating");
    setCompass(true);
  }, []);

  const _compassRef = React.useRef({ smoothed: 0, absEverSeen: false });
  React.useEffect(() => {
    if (!compass) return;
    const ref = _compassRef.current;
    ref.absEverSeen = false;
    const handler = (e) => {
      let h = null;
      // iOS: webkitCompassHeading is calibrated true-north (preferred)
      if (e.webkitCompassHeading != null) {
        h = e.webkitCompassHeading;
      // Android Chrome: deviceorientationabsolute always has absolute=true
      } else if (e.absolute && e.alpha != null) {
        h = (360 - e.alpha) % 360;
        ref.absEverSeen = true;
      // Relative alpha only if no absolute source has fired (last resort)
      } else if (e.alpha != null && !ref.absEverSeen) {
        h = (360 - e.alpha) % 360;
      }
      if (h != null) {
        // Circular exponential smoothing (handles 359→1 wraparound)
        let delta = h - ref.smoothed;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        ref.smoothed = ((ref.smoothed + delta * 0.18) + 360) % 360;
        // Only push to state when change is visible (> 0.5°) to cut re-renders
        if (Math.abs(delta) > 0.5) setCompassHeading(Math.round(ref.smoothed * 2) / 2);
        setCompassStatus("live");
      }
    };
    window.addEventListener("deviceorientationabsolute", handler);
    window.addEventListener("deviceorientation", handler);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handler);
      window.removeEventListener("deviceorientation", handler);
    };
  }, [compass]);

  // Real GPS → on-site map coords, off-site distance, or null
  // gpsPos is the fix only while it is LIVE (on, live, fresh). Off, an error
  // or a stale fix leaves null, so nothing downstream (avatar, crew share,
  // routing label) can keep presenting a last-known position as current.
  const { pos: _gpsRaw, status: _gpsStatus, live: _gpsFresh } = useGeolocation(gpsLive);
  const gpsPos = _gpsFresh ? _gpsRaw : null;
  // "live" with an aged fix reads as stale until the hook's tick catches up.
  const gpsStatus = _gpsStatus === "live" && !_gpsFresh ? "stale" : _gpsStatus;
  const liveAvatar = React.useMemo(() => {
    if (!gpsPos) return null;
    const mi = distMiles(gpsPos.lat, gpsPos.lng, FESTIVAL_LAT, FESTIVAL_LNG);
    if (mi > ON_SITE_RADIUS_MI) return { offSite: true, mi };
    const { x, y } = gpsToMap(gpsPos.lat, gpsPos.lng);
    return {
      onSite: true,
      x: Math.max(2, Math.min(98, x)),
      y: Math.max(2, Math.min(98, y)),
      accuracy: gpsPos.accuracy,
      // The raw fix rides along. On a festival with no gpsAnchors there is no
      // affine, gpsToMap() returns the grid centre and mapToGps() the venue
      // centroid, so x/y above say nothing about where the user is. The real
      // basemap places this directly (_lngLatOf); x/y stay for the SVG map.
      gps: { lat: gpsPos.lat, lng: gpsPos.lng, accuracy: gpsPos.accuracy ?? null, ts: gpsPos.ts ?? Date.now() },
    };
  }, [gpsPos]);

  const isLiveOnSite = !!liveAvatar?.onSite;
  // When we don't have real on-site GPS, use the demo avatar (auto-walks
  // toward selected stage / meet pin so the routing UI stays interactive).
  const useDemo = !isLiveOnSite;
  // `live` marks this position as REAL, which is what makes a grid-space
  // distance taken from it a claim rather than a simulation. It rides on the
  // avatar so every consumer inherits it — see readoutHonest().
  const avatar = isLiveOnSite ? { x: liveAvatar.x, y: liveAvatar.y, live: true, gps: liveAvatar.gps } : demoAvatar;
  // #311: with no affine (no gpsAnchors) gpsToMap() returns the grid centre
  // for EVERY fix, so a live fix has no place on the SVG art. The SVG map
  // draws no "you" for it and the pill says ON SITE, never LIVE. The real
  // basemap is unaffected: it places the raw fix itself (#310, _lngLatOf).
  const fixUnplaced = _liveFixUnplaced(isLiveOnSite, !!MAP_AFFINE, useRealMap);

  // Demo wander tick — only runs when not pinned to real on-site GPS.
  // Slows from 600ms → 2400ms in battery-saver mode (still feels alive,
  // 4× fewer renders).
  // Reduce Motion: random wander stops for everyone (you and every friend);
  // only walks the user asked for still move (you toward a picked stage or
  // meet point, meetup friends toward the meet point).
  const { active: bsActive } = useBatterySaver();
  const reduceMotion = React.useMemo(() => { try { return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches; } catch { return false; } }, []);
  React.useEffect(() => {
    if (!useDemo) return;
    const id = setInterval(() => {
      const goal = meetMode && meetPin ? meetPin
                 : selectedStage ? STAGES.find(s => s.id === selectedStage)
                 : null;
      setDemoAvatar(a => {
        if (goal) {
          const dx = goal.x - a.x, dy = goal.y - a.y;
          const d = Math.hypot(dx, dy);
          setHeading(Math.atan2(dy, dx));
          if (d < 1.2) return a;
          return { x: a.x + (dx/d) * 0.35, y: a.y + (dy/d) * 0.35 };
        }
        if (reduceMotion) return a;
        return {
          x: Math.max(12, Math.min(88, a.x + (Math.random() - 0.5) * 0.2)),
          y: Math.max(12, Math.min(88, a.y + (Math.random() - 0.5) * 0.2)),
        };
      });
      setFriends(prev => prev.map(f => {
        if (meetMode && meetPin && meetGroup.includes(f.id)) {
          const dx = meetPin.x - f.x, dy = meetPin.y - f.y;
          const d = Math.hypot(dx, dy);
          if (d < 1.2) return f;
          return { ...f, x: f.x + (dx/d) * 0.32, y: f.y + (dy/d) * 0.32 };
        }
        if (reduceMotion) return f;
        return {
          ...f,
          x: Math.max(12, Math.min(88, f.x + (Math.random() - 0.5) * 0.25)),
          y: Math.max(12, Math.min(88, f.y + (Math.random() - 0.5) * 0.25)),
        };
      }));
    }, bsActive ? 2400 : 600);
    return () => clearInterval(id);
  }, [useDemo, selectedStage, meetMode, meetPin, meetGroup, bsActive, reduceMotion]);

  // Heading derivation when real GPS is on-site and walking toward a goal
  React.useEffect(() => {
    if (!isLiveOnSite) return;
    const goal = meetMode && meetPin ? meetPin
               : selectedStage ? STAGES.find(s => s.id === selectedStage)
               : null;
    if (!goal) return;
    setHeading(Math.atan2(goal.y - avatar.y, goal.x - avatar.x));
  }, [isLiveOnSite, avatar.x, avatar.y, selectedStage, meetMode, meetPin]);

  // Subscribe to Supabase Realtime presence — crew members broadcasting their stage
  React.useEffect(() => sbOnPresenceChange(s => setCrewSnap({ ...s })), []);

  // Incoming rally points from crew. Ignore ones I've dismissed (the caller
  // re-broadcasts every 20s) and clear the banner when the caller cancels.
  React.useEffect(() => sbOnRally(r => {
    if (r && dismissedRallyRef.current.has(r.rallyId)) return;
    setIncomingRally(r || null);
  }), []);

  // Convert presence snap → map positions for rendering
  const myPresId = sbGetMyPresId();
  const crewFriends = React.useMemo(() => {
    return Object.entries(crewSnap)
      .filter(([id]) => id !== myPresId)
      .map(([id, e]) => {
        // Stage-level only: a crewmate sits at the stage they picked. GPS
        // an older app version still sends is ignored, never drawn.
        const st = e.stageId ? STAGES.find(s => s.id === e.stageId) : null;
        if (!st) return null;
        return {
          id, dm: e.dm, name: e.name || "?",
          color: e.color || "var(--text-2)",
          x: st.x, y: st.y, gps: null,
          stageId: e.stageId, ts: e.ts,
        };
      }).filter(Boolean);
  }, [crewSnap, myPresId]);
  const openCrewChat = (f) => setChatFriend({ id: f.id, presId: f.id, dm: f.dm, name: f.name, avatarTone: f.color, x: f.x, y: f.y, stageId: f.stageId, ts: f.ts });

  // Cluster crew by stage; surface the biggest gathering (>=2) as a nudge.
  // Serendipity layer that complements the active rally — "5 of your crew
  // are at Kinetic" → head over. Uses real crew presence (empty in demo).
  const crewCluster = React.useMemo(() => {
    if (!crewFriends.length) return null;
    const byStage = {};
    for (const f of crewFriends) {
      // Only a friend's declared stage counts (shares are stage-only).
      const sid = f.stageId;
      if (!sid) continue;
      (byStage[sid] = byStage[sid] || []).push(f);
    }
    let best = null;
    for (const [sid, arr] of Object.entries(byStage)) {
      if (arr.length >= 2 && (!best || arr.length > best.members.length)) {
        const st = STAGES.find(s => s.id === sid);
        if (st) best = { stage: st, members: arr };
      }
    }
    return best;
  }, [crewFriends]);
  const clusterSig = crewCluster ? `${crewCluster.stage.id}:${crewCluster.members.length}` : null;
  const crewBanner = !!(rallyStage || meetMode || (crewCluster && clusterSig !== clusterDismissed));

  // Persist shareState whenever it changes (or clear it when nulled).
  React.useEffect(() => {
    try {
      if (shareState) localStorage.setItem("plursky_share_state", JSON.stringify(shareState));
      else localStorage.removeItem("plursky_share_state");
    } catch {}
  }, [shareState]);

  // Drive Supabase presence from shareState. Joining is once-per-active-cycle
  // so we don't churn the channel on every GPS tick; pos/stage updates flow
  // through dedicated effects below.
  React.useEffect(() => {
    if (!isSharing) { sbPresenceLeave(); return; }
    // Only the stage I picked: no GPS, and no stand-in stage I never chose.
    sbPresenceJoin({ name: crewName || "Anon", stageId: myStatusStage || null });
    return () => { /* leave handled by the next effect run or unmount */ };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSharing]);

  // A new "I'm at" pick moves my crew dot. Stage id only.
  React.useEffect(() => {
    if (!isSharing) return;
    sbPresenceUpdate({ stageId: myStatusStage || null });
  }, [isSharing, myStatusStage]);

  // No public link: the live_shares writes are gone (that table was never
  // created in prod, so every write failed silently), and so is the link.

  // Auto-expiry watchdog. Schedules a one-shot timer for the remaining
  // window so we wake exactly when sharing should stop, without polling.
  React.useEffect(() => {
    if (!shareState?.active || !shareState.expiresAt) return;
    const remaining = shareState.expiresAt - Date.now();
    if (remaining <= 0) { setShareState(null); return; }
    const id = setTimeout(() => setShareState(null), Math.min(remaining, 2147483000));
    return () => clearTimeout(id);
  }, [shareState?.active, shareState?.expiresAt]);

  const stage = selectedStage ? STAGES.find(s => s.id === selectedStage) : null;
  // The FIRST set of the day on that stage is not "on stage now". This had no
  // time window and no festival-window check at all, so tapping a stage 26 days
  // before gates opened announced the day-1 opener as ON STAGE NOW — the app
  // confidently reporting a performance that will not happen for a month.
  // Mirrors liveAcrossStages(): inside the set's start..end, and only while the
  // festival is actually running.
  const nowAtStage = React.useMemo(() => {
    if (!stage) return null;
    return activeLineup().find(a => a.stage === stage.id && isSetLive(a)) || null;
  }, [stage && stage.id, NOW.night, NOW.time]);
  const dx = stage ? stage.x - avatar.x : 0;
  const dy = stage ? stage.y - avatar.y : 0;
  const dist = Math.sqrt(dx*dx + dy*dy);
  const walk = computeWalkRange(avatar, stage, dist, NOW.time);

  // Search matches stages AND artists. Artist rows surface as
  // "Artist → stage", and tapping focuses that performer's stage on the map.
  const searchQuery = search.trim().toLowerCase();
  // billedNameRank puts "Marshmello" above "Armin van…" for "mar", with a small
  // tier tiebreak so headliners win ties. (report-card #7)
  const stageMatches = React.useMemo(() => {
    if (!searchQuery) return [];
    return STAGES
      .map(s => ({ s, score: billedNameRank(s.name, searchQuery) }))
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map(x => x.s);
  }, [searchQuery]);
  const artistMatches = React.useMemo(() => {
    if (!searchQuery) return [];
    return ARTISTS
      .map(a => ({ a, score: billedNameRank(a.name, searchQuery) }))
      .filter(x => x.score > 0)
      .sort((x, y) => (y.score - x.score) || ((y.a.tier || 0) - (x.a.tier || 0)))
      .slice(0, 16)
      .map(x => x.a);
  }, [searchQuery]);

  // Click on map → drop meet pin
  const handleMapClick = (e) => {
    if (!meetMode) return;
    const svg = e.currentTarget;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    const names = meetGroup.map(id => friends.find(f => f.id === id)?.name).filter(Boolean);
    setMeetTarget({ x, y, label: names.length ? `Meet ${names.join(" + ")}` : "Meet here" });
  };

  const toggleGroupMember = (friendId) => {
    const newGroup = meetGroup.includes(friendId)
      ? meetGroup.filter(id => id !== friendId)
      : [...meetGroup, friendId];
    setMeetGroup(newGroup);
    if (newGroup.length === 0) { setMeetTarget(null); return; }
    const selected = newGroup.map(id => friends.find(f => f.id === id)).filter(Boolean);
    const allX = [avatar.x, ...selected.map(f => f.x)];
    const allY = [avatar.y, ...selected.map(f => f.y)];
    const cx = allX.reduce((s, v) => s + v, 0) / allX.length;
    const cy = allY.reduce((s, v) => s + v, 0) / allY.length;
    setMeet({ x: cx, y: cy, label: `Meet ${selected.map(f => f.name).join(" + ")}` });
  };

  // GPS pill label — reflects real status
  const gpsLabel = !gpsLive ? "OFF"
    : gpsStatus === "live"        ? (fixUnplaced ? "ON SITE" : isLiveOnSite ? "LIVE" : "OFF-SITE")
    : gpsStatus === "locating"    ? "FINDING…"
    : gpsStatus === "stale"       ? "NO FIX"
    : gpsStatus === "denied"      ? "OFF"
    : gpsStatus === "unavailable" ? "N/A"
    : "DEMO";
  const gpsActive = gpsLive && (gpsStatus === "live" || gpsStatus === "locating");
  // Far from the venue the locate button says how far, quietly: lit means "you
  // are on this map". It replaces a second pill that repeated the news.
  const awayLabel = gpsLive && gpsStatus === "live" && liveAvatar?.offSite
    ? (liveAvatar.mi >= 1 ? `${Math.round(liveAvatar.mi).toLocaleString("en-US")} mi away` : "Outside the venue") : null;
  // The stand-in dot is drawn only where checked geometry places it; say so there.
  const demoDotShown = !!awayLabel && (!useRealMap || !!_realMapTarget(avatar));
  const gpsLit = gpsActive && !awayLabel;
  // L7: the locate button says it works with no signal only where this
  // festival's map is on the device (one predicate, _mapCachedOffline).
  const mapCachedOffline = useMapCachedOffline(FESTIVAL_CONFIG);

  // Unified sheet handles visibility internally based on stage/meetMode/search state.

  return (
    <ScreenFrame bg="var(--paper)" ink="var(--ink)">
      {/* The board's header: the title, where this map comes from (the same
          posture label as before) and, when location is denied, one line
          that says so. On solid ground, never floating on the artwork. */}
      <div data-map-header style={{ flexShrink: 0, padding: "8px 16px 10px 20px", display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 10, rowGap: 2, background: "var(--paper)" }}>
        {state._navStack?.length > 0 && (
          <button onClick={() => window._popNav?.()} aria-label="Back" style={{ ...fieldIconBtn, marginLeft: -12 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
          </button>
        )}
        {/* The title never shrinks under the posture label: a long label
            ("NOT TO SCALE · NO STAGE PINS") wraps to its own line instead
            of printing over "Map" (#313 review, 320–393 pt), and a label
            longer than the header ("2025 MAP · NOT TO SCALE · STAGES
            PENDING" at 280) wraps inside it instead of running off screen. */}
        <h1 className="duo-title" style={{ margin: 0, flex: "1 0 auto" }}>Map</h1>
        <span data-map-posture className="duo-code" style={{ whiteSpace: "normal", maxWidth: "100%", boxSizing: "border-box" }}>{mapPostureLabel}</span>
        {(() => {
          const has = t => mapAmenities.some(a => a.type === t);
          const cats = [["stages", "Stages"], ...(has("water") ? [["water", "Water"]] : []), ...(has("med") ? [["med", "Medical"]] : []), ["crew", "Crew"]];
          const cat = cats.some(([id]) => id === mapCat) ? mapCat : "stages";
          return (
            <div data-map-chips role="radiogroup" aria-label="Show on the map" style={{ flexBasis: "100%", display: "flex", flexWrap: "wrap", gap: 8, paddingTop: 8 }}>
              {cats.map(([id, label]) => (
                <button key={id} role="radio" aria-checked={cat === id} data-map-cat={id} className="duo-chip"
                  onClick={() => { try { window.plurskyHaptic?.("LIGHT"); } catch {} setMapCat(id); }}>
                  <span>{label}</span>
                </button>
              ))}
              {cat === "crew" && (
                <div data-map-crew-line style={{ flexBasis: "100%", display: "flex", alignItems: "center", gap: 10, font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    {crewFriends.length ? `${crewFriends.length} in your crew on the map` : "No one in your crew is sharing a stage"}
                  </span>
                  <button className="duo-chip" onClick={() => setShareOpen(true)}><span>Share with crew</span></button>
                </div>
              )}
              {cat === "crew" && crewFriends.length > 0 && <CrewRadar crewFriends={crewFriends} />}
            </div>
          );
        })()}
        {/* Why the festival map is on screen instead of the real one. In the
            header, on solid ground (L7): floating at the top of the map it
            sat on the locate button and the battery pill at 320 wide. */}
        {realMapNote && (
          <div data-map-fallback-note role="status" style={{ flexBasis: "100%", font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>
            {realMapNote}
          </div>
        )}
        {gpsLive && gpsStatus === "denied" && (
          <div data-map-gps-denied style={{ flexBasis: "100%", font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>
            Location off · allow it to see yourself on the map
          </div>
        )}
      </div>
      {/* MAP + PEEK WINDOW — full bleed; chrome floats over the map
          (Apple Maps / Snap Map pattern). */}
      <div ref={setMapBox} style={{ flex: 1, position: "relative", overflow: "hidden", background: "var(--paper-2)" }}>
        {/* ── Top-right icon column — GPS toggle + Layers menu. Glass
            background so it reads over any map style. */}
        <div style={{
          // A crew banner lies over the top of the map: the buttons wait below it.
          position: "absolute", top: crewBanner ? "calc(64px + env(safe-area-inset-top, 0px))" : 12, right: 10, zIndex: 4,
          display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6,
        }}>
          {/* The locate button (L7). Off, it says what it does — "Show me on
              the map" — and, only where this festival's map is on the
              device, "Works with no signal". On, it is the status chip
              (LIVE / FINDING… / NO FIX), unchanged: LIVE stays the one
              fresh-fix predicate. Same GPS path, no new permission flow. */}
          <button data-map-locate={gpsLive ? "on" : "off"} onClick={() => setGpsLive(g => !g)} aria-label="Show me on the map" aria-pressed={gpsActive} style={{
            alignSelf: "flex-end",
            minWidth: 46, minHeight: 44, padding: gpsLive ? "6px 8px" : "7px 12px 7px 10px", borderRadius: "var(--rad-sm)",
            background: gpsLit ? "var(--acc)" : "rgba(var(--glass),0.92)",
            color: gpsLit ? "var(--on-acc)" : "var(--ink)", // denial is said by the banner; the chip stays quiet
            border: gpsLit ? "none" : "1px solid var(--line-2)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            cursor: "pointer",
            display: "flex", flexDirection: gpsLive && !awayLabel ? "column" : "row", alignItems: "center", gap: gpsLive && !awayLabel ? 2 : 8,
            textAlign: "left",
            boxShadow: "0 4px 12px rgba(var(--shade-rgb),0.10)",
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" style={{ flexShrink: 0 }}>
              <path d="M12 2 L12 5 M12 19 L12 22 M2 12 L5 12 M19 12 L22 12"/>
              <circle cx="12" cy="12" r="6"/>
              {gpsLit && <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none"/>}
            </svg>
            {awayLabel ? (
              <span data-map-away style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ font: "600 13px/1.2 var(--f-ui)", whiteSpace: "nowrap" }}>{awayLabel}</span>
                {demoDotShown && <span style={{ font: "400 11px/1.2 var(--f-ui)", color: "var(--ink-2)", whiteSpace: "nowrap" }}>Sample dot shown</span>}
              </span>
            ) : gpsLive ? (
              <span style={{ font: "500 11px/1 var(--f-data)", letterSpacing: "-0.01em" }}>{gpsLabel}</span>
            ) : (
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ font: "500 13px/1.2 var(--f-ui)", whiteSpace: "nowrap" }}>Show me on the map</span>
                {mapCachedOffline && (
                  <span data-map-no-signal style={{ font: "400 11px/1.2 var(--f-ui)", color: "var(--ink-2)", whiteSpace: "nowrap" }}>Works with no signal</span>
                )}
              </span>
            )}
          </button>
          {/* Unified control capsule — layers + zoom in one glass pill */}
          <div style={{
            display: "flex", flexDirection: "column",
            background: "rgba(var(--glass),0.92)",
            border: "1px solid var(--line-2)",
            borderRadius: "var(--rad-sm)", overflow: "hidden",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
            boxShadow: "0 4px 12px rgba(var(--shade-rgb),0.10)",
          }}>
            <button onClick={() => setMenuOpen(o => !o)} aria-label="Map layers" aria-pressed={menuOpen} style={{
              width: 46, height: 44, padding: 0,
              background: menuOpen ? "var(--acc)" : "transparent",
              color: menuOpen ? "var(--on-acc)" : "var(--ink)",
              border: "none",
              borderBottom: "1px solid var(--line)",
              cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3 L21 8 L12 13 L3 8 Z"/>
                <path d="M3 12 L12 17 L21 12"/>
                <path d="M3 16 L12 21 L21 16"/>
              </svg>
            </button>
            <button onClick={zoomIn} disabled={zoomInOff} aria-label="Zoom in" style={{
              width: 46, height: 44, padding: 0,
              background: "transparent", border: "none",
              borderBottom: "1px solid var(--line)",
              cursor: zoomInOff ? "default" : "pointer",
              opacity: zoomInOff ? 0.35 : 1,
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--ink)", fontFamily: "var(--f-ui)",
              fontSize: 20, fontWeight: 500, lineHeight: 1,
            }}>+</button>
            <button onClick={zoomOut} disabled={zoomOutOff} aria-label="Zoom out" style={{
              width: 46, height: 44, padding: 0,
              background: "transparent", border: "none",
              cursor: zoomOutOff ? "default" : "pointer",
              opacity: zoomOutOff ? 0.35 : 1,
              display: "flex", alignItems: "center", justifyContent: "center",
              color: "var(--ink)", fontFamily: "var(--f-ui)",
              fontSize: 22, fontWeight: 500, lineHeight: 1,
            }}>−</button>
            {zoomMoved && (
              <button onClick={zoomReset} aria-label="Reset zoom" style={{
                width: 46, minHeight: 32, padding: 0,
                background: "var(--s3)", color: "var(--acc-ink)",
                border: "none", borderTop: "1px solid var(--line)",
                cursor: "pointer",
                font: "650 12px/1 var(--f-ui)",
              }}>Reset</button>
            )}
          </div>
        </div>

        {/* Layers popover (anchored to the icon column above) */}
        {menuOpen && (
          <>
            <div onClick={() => setMenuOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 5 }}/>
            <div role="group" aria-label="Map layers" style={{
              position: "absolute", top: 62, right: 64, zIndex: 6,
              background: "var(--s1)", border: "none",
              borderRadius: "var(--rad-md)", padding: 6, minWidth: 232,
              boxShadow: "var(--e2)",
            }}>
              {[
                { id: "notify", label: "Reminders",
                  active: notifyEnabled,
                  onToggle: async () => {
                    // A switch that cannot turn on says why and where to go.
                    if (typeof Notification === "undefined" || Notification.permission === "denied") {
                      window.plurskyToast?.(typeof Notification === "undefined" ? "Set reminders are in Me, under Settings." : "Notifications are blocked. Allow them in your browser’s settings for this site.",
                        { duration: 6000, actionLabel: "Open Me", onAction: () => setState(s => ({ ...s, tab: "me", artist: null })) });
                      return;
                    }
                    if (notifyEnabled) { writeNotifyEnabled(false); setNotifyEnabled(false); return; }
                    let perm = Notification.permission;
                    if (perm === "default") {
                      try { perm = await Notification.requestPermission(); } catch { perm = "denied"; }
                    }
                    if (perm !== "granted") { setNotifyEnabled(false); return; }
                    writeNotifyEnabled(true); setNotifyEnabled(true);
                  },
                },
                { id: "compass", label: "Compass mode",
                  active: compass && compassStatus === "live",
                  onToggle: () => { if (compass) { setCompass(false); setCompassStatus("off"); } else enableCompass(); },
                },
                { id: "crowd",  label: "Crowd heatmap",   active: showHeat,   onToggle: () => setShowHeat(s => !s) },
                { id: "amenity", label: "Amenity key", active: amenityKey,
                  onToggle: () => { setAmenityKey(v => !v); setAmenityFilter(null); } },
                { id: "labels", label: "Landmark labels", active: showLabels, onToggle: () => setShowLabels(s => !s) },
                ...(useRealMap ? [{ id: "mypins", label: "My photos & videos", active: showMyPins,
                  onToggle: () => setShowMyPins(v => { try { localStorage.setItem("plursky_map_mypins", v ? "0" : "1"); } catch {} return !v; }) }] : []),
                ...(REAL_MAP_ONLY ? [] : [{ id: "realmap", label: "Real map",  active: useRealMap,
                  onToggle: () => {
                    const v = !useRealMap;
                    try {
                      localStorage.setItem("plursky_use_realmap", v ? "1" : "0");
                      if (v) sessionStorage.removeItem("plursky_realmap_failed");
                    } catch {}
                    setRealMapNote(null);
                    setUseRealMap(v);
                  },
                }]),
              ].map(item => (
                <div key={item.id} role="button" aria-pressed={!!item.active} tabIndex={0} onClick={item.onToggle}
                  onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); item.onToggle(); } }} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
                  minHeight: 44, padding: "0 10px", borderRadius: "var(--rad-sm)", cursor: "pointer",
                }}>
                  <span className="duo-body-s" style={{ fontSize: 15, color: "var(--ink)", fontWeight: 500 }}>{item.label}</span>
                  {/* The board switch: accent track when on, a light knob. */}
                  <span aria-hidden="true" style={{
                    width: 40, height: 24, borderRadius: 24,
                    background: item.active ? "var(--acc)" : "var(--s3)",
                    boxShadow: item.active ? "none" : "inset 0 0 0 1.5px var(--line-2)",
                    position: "relative", flexShrink: 0, transition: "background 0.15s",
                  }}>
                    <span style={{
                      position: "absolute", top: 3, left: item.active ? 19 : 3,
                      width: 18, height: 18, borderRadius: 18,
                      background: item.active ? "var(--on-acc)" : "var(--ink-2)", transition: "left 0.18s",
                    }}/>
                  </span>
                </div>
              ))}
              <button onClick={() => { setMenuOpen(false); setPacksOpen(true); }} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%",
                minHeight: 44, padding: "0 10px", borderRadius: "var(--rad-sm)", cursor: "pointer",
                background: "transparent", border: "none", borderTop: "1px solid var(--line)",
                marginTop: 4, textAlign: "left",
              }}>
                <span className="duo-body-s" style={{ fontSize: 15, color: "var(--ink)", fontWeight: 500 }}>Offline map</span>
                <span className="duo-body-s" style={{ fontWeight: 650, color: "var(--acc-ink)" }}>
                  {_packMirror()[FESTIVAL_CONFIG.id] ? "Saved" : "›"}
                </span>
              </button>
            </div>
          </>
        )}
        {packsOpen && <OfflinePacksSheet onClose={() => setPacksOpen(false)} />}

        {/* Amenity key — legible replacement for the poster's baked-in legend.
            Tap a row to isolate that type on the map; tap again to clear. */}
        {amenityKey && !meetMode && (
          <div role="group" aria-label="Amenity key" style={{
            position: "absolute", left: 10, top: isSharing ? 130 : 90, zIndex: 6,
            background: "rgba(var(--glass),0.94)",
            border: "none", borderRadius: "var(--rad-md)",
            padding: 4, minWidth: 140,
            backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)",
            boxShadow: "var(--e2)",
          }}>
            {AMENITY_KEY.map(a => {
              const on = amenityFilter === a.type;
              // Hide a row with nothing behind it, but never print the count:
              // AMENITIES is a sample of the poster's inventory (2 restrooms
              // to its ~15), so a number here would read as "EDC has two".
              const present = mapAmenities
                .some(x => x.type === a.type);
              if (!present) return null;
              return (
                <div key={a.type} role="button" tabIndex={0}
                  aria-label={`Show only ${a.label} on the map`} aria-pressed={on}
                  onClick={() => setAmenityFilter(f => f === a.type ? null : a.type)}
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAmenityFilter(f => f === a.type ? null : a.type); } }}
                  style={{
                    // 44pt rows (they were 24). A filtered-out row reads quieter
                    // by colour, not opacity, so its label stays above AA.
                    display: "flex", alignItems: "center", gap: 9,
                    minHeight: 44, padding: "0 10px", borderRadius: "var(--rad-sm)", cursor: "pointer",
                    background: on ? "var(--ink)" : "transparent",
                    transition: "background 0.12s",
                  }}>
                  <span style={{
                    width: 13, height: 13, borderRadius: 13, flexShrink: 0,
                    background: a.color, border: "1.5px solid var(--ink)",
                    boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.3)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontFamily: "var(--f-ui)", fontSize: 8,
                    fontWeight: 800, color: a.ink, lineHeight: 1,
                  }}>{a.letter}</span>
                  <span className="duo-body-s" style={{
                    fontSize: 14, flex: 1,
                    color: on ? "var(--bg)" : amenityFilter ? "var(--ink-2)" : "var(--ink)",
                  }}>{a.label}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* #6 Persistent live-sharing badge — sharing state is the trust
            backbone of the crew moat, so it's unmissable + one tap to stop
            (was buried in the overflow menu / a fumbleable GPS icon). */}
        {/* Left column, under the Map/Satellite toggle (top 12): centred
            at top 46 it covered that toggle at 390 and wrapped over it at 320.
            One line, and it names what is shared: the stage, never a position. */}
        {isSharing && (
          <button data-sharing-pill onClick={() => setShareState(null)} aria-label="Stop sharing your stage with your crew" style={{
            position: "absolute", top: 66, left: 10, whiteSpace: "nowrap",
            zIndex: 6, display: "flex", alignItems: "center", gap: 7,
            padding: "5px 12px", borderRadius: 999, cursor: "pointer", border: "none",
            background: "rgba(var(--signal-rgb),0.96)", color: "var(--ink)",
            boxShadow: "0 2px 10px rgba(var(--shade-rgb),0.35)", backdropFilter: "blur(8px)",
          }}>
            <span style={{ width: 7, height: 7, borderRadius: 7, background: "var(--ink)", animation: "pulse 1.6s infinite" }}/>
            <span className="mono" style={{ fontSize: 9, letterSpacing: 1.2, fontWeight: 800 }}>SHARING STAGE · TAP TO STOP</span>
          </button>
        )}

        {/* Rideshare FAB — hidden; accessible via ⋯ menu to reduce map clutter */}

        {/* Bottom search sheet — Apple Maps pattern. Collapsed = just the
            input pill above the Friends bar. Expanded = Find Nearby chips +
            NextSet / Sunrise / Weather heads-up strips. Auto-expands while
            typing to show stage + artist results. Hidden when a stage is
            selected or meet mode is active so the place card takes over. */}
        {/* ── UNIFIED BOTTOM SHEET ────────────────────────────────
            Single surface: collapsed → half → full → place-card.
            Friends live inside the sheet as avatar dots (collapsed) or
            a full row (half). Stage place card is the same surface. */}
        {(() => {
          const hasPlaceCard = !!(stage || (meetMode && meetTarget));
          const sheetMode = hasPlaceCard ? "place-card" : search.trim().length > 0 ? "full" : searchSheetExpanded ? "half" : "collapsed";
          const isShort = typeof window !== "undefined" && window.innerHeight < 700;
          const sheetMaxH = sheetMode === "full" ? (isShort ? "44vh" : "48vh") : sheetMode === "half" ? (isShort ? 260 : 320) : 116;

          if (sheetMode === "place-card") return null;

          return (
            <div style={{
              position: "absolute", left: 8, right: 8, bottom: 10,
              zIndex: 5,
              // The board's map sheet: the page ground, frosted, lifted.
              background: "rgba(var(--glass),0.94)",
              backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
              border: "1px solid var(--line)",
              borderRadius: "var(--rad-md)",
              boxShadow: "var(--e2)",
              maxHeight: sheetMaxH,
              overflow: "hidden",
              display: "flex", flexDirection: "column",
              transition: "max-height 0.3s var(--ease-smooth)",
              willChange: "max-height",
            }}>
              {/* Drag handle */}
              <div onClick={() => setSearchSheetExpanded(e => !e)} style={{
                display: "flex", justifyContent: "center", cursor: "pointer",
                padding: "6px 0 4px", flexShrink: 0,
              }}>
                <div style={{ width: 36, height: 4, borderRadius: 4, background: "var(--line-2)" }}/>
              </div>

              {/* Search input pill */}
              <div style={{ padding: "0 8px 6px", flexShrink: 0 }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 7,
                  background: "var(--s2)", boxShadow: "var(--e1)",
                  borderRadius: "var(--rad-sm)", padding: "0 12px", minHeight: 44,
                }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" style={{ flexShrink: 0 }}>
                    <circle cx="11" cy="11" r="7"/><path d="M20 20 L16 16"/>
                  </svg>
                  <input
                    type="text"
                    placeholder="Search stages or artists…"
                    value={search}
                    onFocus={() => setSearchSheetExpanded(true)}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{
                      flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none",
                      color: "var(--ink)", font: "400 16px/1.2 var(--f-ui)",
                    }}
                  />
                  {search && (
                    <button onClick={() => { setSearch(""); }} aria-label="Clear search" style={{
                      background: "transparent", border: "none",
                      color: "var(--muted)", cursor: "pointer", padding: 0,
                      width: 18, height: 18, borderRadius: 999,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 14, fontWeight: 700, lineHeight: 1, flexShrink: 0,
                    }}>×</button>
                  )}
                </div>
              </div>

              {/* Collapsed: friend avatar dots + MEET UP inline */}
              {sheetMode === "collapsed" && (
                <div style={{ padding: "0 10px 4px", display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
                  <button onClick={() => {
                    if (meetMode) { clearMeet(); }
                    else { setMeetMode(true); }
                  }} className="duo-chip" aria-pressed={meetMode}><span>
                    <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{meetMode ? <path d="M6 6 L18 18 M18 6 L6 18"/> : <><circle cx="9" cy="8" r="3.2"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c2.6-.4 4.9 1.2 5.6 4.2"/></>}</svg>
                    {meetMode ? "Cancel" : "Meet up"}</span></button>
                  {/* No stage pins to tap yet: the way to the gate is the most
                      useful thing this map has. */}
                  {useRealMap && !REAL_MAP_STAGES.length && venueDirectionsUrl(FESTIVAL_CONFIG) && (
                    <a data-map-directions aria-label="Directions to the venue" className="duo-chip" href={venueDirectionsUrl(FESTIVAL_CONFIG)} target="_blank" rel="noopener noreferrer" style={{ flex: "none", textDecoration: "none" }}><span>
                      <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"><path d="M21 3 L3 10.5 L10.5 13.5 L13.5 21 Z"/></svg>
                      <b data-map-directions-word style={{ font: "inherit" }}>Directions</b></span></a>
                  )}
                  {/* Water + feet timers only on a real festival night (W15):
                      before the gates they counted down with no explanation. */}
                  {NOW.night != null && <WellnessPill host={mapBox} />}
                  <div className="no-scrollbar" style={{ display: "flex", gap: 3, flex: 1, minWidth: 0, overflowX: "auto", scrollbarWidth: "none" }}>
                    {friends.map(f => {
                      const unread = unreadCount(f.id);
                      return (
                        <button key={f.id} onClick={() => setChatFriend(f)} aria-label={`Chat with ${f.name}`} style={{
                          position: "relative", flexShrink: 0, width: 36, height: 36,
                          borderRadius: 36, background: f.avatarTone, border: "1.5px solid var(--ink)",
                          padding: 0, cursor: "pointer", color: "rgb(var(--shade-rgb))", font: "650 14px/1 var(--f-ui)",
                        }}>
                          {(f.name || "?")[0].toUpperCase()}
                          {unread > 0 && <span style={{
                            position: "absolute", top: -3, right: -3,
                            width: 8, height: 8, borderRadius: 8,
                            background: "var(--ember)", border: "1px solid var(--paper)",
                          }}/>}
                        </button>
                      );
                    })}
                    {crewFriends.map(f => (
                      <button key={f.id} onClick={() => openCrewChat(f)} aria-label={`Chat with ${f.name}`} style={{
                        flexShrink: 0, width: 36, height: 36, borderRadius: 36,
                        background: `${f.color}44`, border: `1.5px solid ${f.color}`,
                        padding: 0, cursor: "pointer", color: "var(--ink)", font: "650 14px/1 var(--f-ui)",
                      }}>
                        {(f.name || "?")[0].toUpperCase()}
                      </button>
                    ))}
                  </div>
                  <button onClick={() => setMoreOpen(o => !o)} aria-label="More options" aria-pressed={moreOpen} className="hit" style={{
                    background: "var(--paper-2)", border: "1px solid var(--line-2)",
                    borderRadius: 999, width: 40, height: 34, padding: 0,
                    cursor: "pointer", flexShrink: 0, fontSize: 16, fontWeight: 700,
                    display: "flex", alignItems: "center", justifyContent: "center", color: "var(--ink)",
                  }}>⋯</button>
                </div>
              )}

              {/* Search results (full) */}
              {search && (
                <div style={{ overflowY: "auto", padding: "0 8px 10px", flex: 1 }}>
                  <div style={{ background: "var(--paper-2)", borderRadius: 10 }}>
                    {stageMatches.length > 0 && (
                      <h3 className="duo-sect" style={{ padding: "10px 12px 4px" }}>Stages</h3>
                    )}
                    {stageMatches.map((s) => (
                      <button key={`stage-${s.id}`} onClick={() => { setSelectedStage(s.id); setSearch(""); setSearchSheetExpanded(false); }} style={{
                        width: "100%", display: "flex", alignItems: "center", gap: 10, padding: "0 12px", minHeight: 48,
                        background: "transparent", border: "none", color: "var(--ink)", textAlign: "left", cursor: "pointer",
                        borderRadius: "var(--rad-sm)",
                      }}>
                        <span style={{ width: 10, height: 10, borderRadius: 10, background: s.color, flexShrink: 0 }}/>
                        <span className="duo-headline" style={{ fontSize: 15, flex: 1 }}>{s.name}</span>
                        {savedStages.has(s.id) && <span aria-label="Saved" style={{ color: "var(--acc-ink)", fontSize: 13 }}>♥</span>}
                      </button>
                    ))}
                    {artistMatches.length > 0 && (
                      <h3 className="duo-sect" style={{ padding: "10px 12px 4px" }}>Artists</h3>
                    )}
                    {artistMatches.map((a) => {
                      const st = STAGES.find(s => s.id === a.stage);
                      const isSaved = state.saved.includes(a.id);
                      return (
                        <button key={`artist-${a.id}`} onClick={() => { setSelectedStage(a.stage); setSearch(""); setSearchSheetExpanded(false); }} style={{
                          width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "6px 12px", minHeight: 56,
                          background: isSaved ? "var(--acc-08)" : "transparent", border: "none", color: "var(--ink)", textAlign: "left", cursor: "pointer",
                          borderRadius: "var(--rad-sm)",
                        }}>
                          <DuoAvatar name={a.name} size={38} ring={isSaved ? "on" : ""} />
                          {/* Names in full (they wrap), and a 12-hour time
                              with the day's name instead of "00:32 · D2". */}
                          <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0, gap: 1 }}>
                            <span className="duo-headline duo-name" style={{ fontSize: 15, fontWeight: 700 }}>{actDisplayName(a.name)}</span>
                            <span className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>
                              {[st?.name, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start ? fmt12(a.start) : null, FESTIVAL_CONFIG.dayDates?.[a.day]?.name].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                    {stageMatches.length === 0 && artistMatches.length === 0 && (
                      <div style={{ padding: "18px 14px", textAlign: "center" }}>
                        <div className="duo-headline" style={{ fontSize: 15, marginBottom: 4 }}>No matches for “{search}”</div>
                        <div className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>Try an artist name, a stage, or a genre.</div>
                      </div>
                    )}
                    {artistMatches.length > 0 && <PhotoCreditLink />}
                  </div>
                </div>
              )}

              {/* Half: heads-up strips + Find Nearby + friends row */}
              {!search && sheetMode === "half" && (
                <>
                  <div style={{
                    padding: "0 10px 8px",
                    display: "flex", flexDirection: "column", gap: 8,
                    flexShrink: 0,
                  }}>
                    <NextSetStrip
                      savedIds={state.saved}
                      avatar={avatar}
                      onSelect={(id) => { setSelectedStage(id); setPeek(false); setSearchSheetExpanded(false); }}
                    />
                    <SunriseStrip
                      avatar={avatar}
                      onSelect={(id) => { setSelectedStage(id); setPeek(false); setSearchSheetExpanded(false); }}
                    />
                    <WeatherStrip />
                  </div>
                  <div style={{ padding: "0 10px 6px" }}>
                    <div className="no-scrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", paddingBottom: 2 }}>
                      {[
                        { type: "water",  label: "Water",  emoji: "💧", color: "var(--signal-ink)" },
                        { type: "med",    label: "Medic",  emoji: "✚",  color: "var(--alert)" },
                        { type: "toilet", label: "Toilet", emoji: "🚻", color: "var(--signal-ink)" },
                        { type: "charge", label: "Charge", emoji: "⚡", color: "var(--signal-ink)" },
                        { type: "locker", label: "Locker", emoji: "🔒", color: "var(--signal-ink)" },
                      ].filter(c => mapAmenities.some(a => a.type === c.type)).map(c => (
                        <button key={c.type} onClick={() => {
                          // Only amenities the map on screen can place: on the
                          // real map an unchecked poster position is not a pin.
                          const matches = mapAmenities.filter(a => a.type === c.type);
                          if (!matches.length) return;
                          const nearest = matches
                            .map(a => ({ ...a, _d: Math.hypot(a.x - avatar.x, a.y - avatar.y) }))
                            .sort((a, b) => a._d - b._d)[0];
                          setMeet({ x: nearest.x, y: nearest.y, label: nearest.label, isAmenity: true });
                          setMeetMode(true);
                          setSearchSheetExpanded(false);
                        }} className="mono" style={{
                          flexShrink: 0,
                          display: "inline-flex", alignItems: "center", gap: 6,
                          padding: "7px 12px", borderRadius: 999,
                          background: "var(--paper-2)", border: `1px solid ${c.color}55`,
                          color: "var(--ink)", cursor: "pointer",
                          fontSize: 10, letterSpacing: 1.1, fontWeight: 700,
                          whiteSpace: "nowrap",
                        }}>
                          <span style={{ fontSize: 13, lineHeight: 1 }}>{c.emoji}</span>
                          <span>{c.label.toUpperCase()}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {/* Saved spots — quick-tap destinations for ♥-saved stages,
                      the reachable home for the place-card SAVE action. */}
                  {savedStages.size > 0 && (
                    <div style={{ padding: "0 10px 6px" }}>
                      <div className="mono" style={{ fontSize: 9, letterSpacing: 1.4, color: "var(--muted)", fontWeight: 700, padding: "0 2px 5px" }}>SAVED SPOTS</div>
                      <div className="no-scrollbar" style={{ display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none", paddingBottom: 2 }}>
                        {STAGES.filter(s => savedStages.has(s.id)).map(s => (
                          <button key={`saved-${s.id}`} onClick={() => { setSelectedStage(s.id); setPeek(false); setSearchSheetExpanded(false); }}
                            aria-label={`Open ${s.name}`} className="mono" style={{
                            flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6,
                            padding: "7px 12px", borderRadius: 999,
                            background: "var(--paper-2)", border: `1px solid ${s.color}66`,
                            color: "var(--ink)", cursor: "pointer",
                            fontSize: 10, letterSpacing: 1.1, fontWeight: 700, whiteSpace: "nowrap",
                          }}>
                            <span style={{ color: "var(--ember-ink)", fontSize: 11, lineHeight: 1 }}>♥</span>
                            <span>{s.name.toUpperCase()}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {/* Friends row inside the sheet */}
                  <div style={{
                    padding: "4px 8px 8px", display: "flex", alignItems: "center", gap: 6,
                    borderTop: "1px solid var(--line)", flexShrink: 0,
                  }}>
                    <button onClick={() => {
                      if (meetMode) { clearMeet(); }
                      else { setMeetMode(true); }
                    }} className="duo-chip" aria-pressed={meetMode}><span>
                      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{meetMode ? <path d="M6 6 L18 18 M18 6 L6 18"/> : <><circle cx="9" cy="8" r="3.2"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c2.6-.4 4.9 1.2 5.6 4.2"/></>}</svg>
                      {meetMode ? "Cancel" : "Meet up"}</span></button>
                    <button onClick={() => setMoreOpen(o => !o)} aria-label="More options" aria-pressed={moreOpen} className="hit" style={{
                      background: moreOpen ? "var(--ink)" : "var(--paper-2)",
                      color: moreOpen ? "var(--paper)" : "var(--ink)",
                      border: moreOpen ? "none" : "1px solid var(--line-2)",
                      borderRadius: 999, width: 32, height: 26, padding: 0,
                      cursor: "pointer", flexShrink: 0, fontSize: 16, fontWeight: 700,
                      display: "flex", alignItems: "center", justifyContent: "center",
                    }}>⋯</button>
                    <div className="no-scrollbar" style={{ display: "flex", gap: 5, overflowX: "auto", flex: 1, scrollbarWidth: "none" }}>
                      {friends.map(f => {
                        const d = Math.round(Math.sqrt((f.x-avatar.x)**2 + (f.y-avatar.y)**2) * 1.8);
                        const active = meetGroup.includes(f.id);
                        return (
                          <button key={f.id} onClick={() => { if (meetMode) { toggleGroupMember(f.id); return; } setChatFriend(f); }}
                            style={{
                              position: "relative", flexShrink: 0, display: "flex", alignItems: "center", gap: 5,
                              padding: "3px 8px 3px 3px", borderRadius: 999,
                              background: active ? f.color : "var(--paper-2)",
                              border: `1px solid ${active ? f.color : "var(--line-2)"}`,
                              color: active ? "var(--ink)" : "var(--ink)",
                              cursor: "pointer",
                              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 0.4, fontWeight: 600,
                            }}>
                            <span style={{ width: 14, height: 14, borderRadius: 14, background: f.avatarTone, border: "1.2px solid var(--ink)", flexShrink: 0 }}/>
                            {f.name.toUpperCase()}·{d}M
                            {unreadCount(f.id) > 0 && !meetMode && (
                              <span style={{
                                position: "absolute", top: -3, right: -3,
                                minWidth: 14, height: 14, padding: "0 4px",
                                background: "var(--ember)", color: "var(--on-ember)",
                                borderRadius: 14, fontSize: 8, fontWeight: 700,
                                display: "flex", alignItems: "center", justifyContent: "center",
                                border: "1.5px solid var(--paper)",
                              }}>{unreadCount(f.id)}</span>
                            )}
                          </button>
                        );
                      })}
                      {crewFriends.map(f => {
                        const st = STAGES.find(s => s.id === f.stageId);
                        const minsAgo = f.ts ? Math.floor((Date.now() - f.ts) / 60000) : null;
                        const age = minsAgo == null ? "" : minsAgo < 1 ? " · now" : ` · ${minsAgo}m`;
                        return (
                          <button key={f.id}
                            onClick={() => openCrewChat(f)}
                            style={{
                              flexShrink: 0, display: "flex", alignItems: "center", gap: 5,
                              minHeight: 36, padding: "3px 10px 3px 8px", borderRadius: 999,
                              background: `${f.color}22`, border: `1px solid ${f.color}`,
                              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 0.4, fontWeight: 600,
                              color: "var(--ink)", cursor: "pointer",
                            }}>
                            <span style={{ width: 7, height: 7, borderRadius: 7, background: f.color, animation: "pulse 1.6s infinite", flexShrink: 0 }}/>
                            {f.name.toUpperCase()}
                            <span style={{ fontSize: 8, opacity: 0.7, letterSpacing: 0.8, color: st?.color }}>
                              {st?.short || ""}{age}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {useRealMap ? (
          <RealMap
            avatar={avatar} stages={REAL_MAP_STAGES}
            officialMap={POSTER_TIER !== "none"}
            amenities={REAL_MAP_AMENITIES}
            showAmenities={searchSheetExpanded || amenityKey || mapCat === "water" || mapCat === "med"}
            amenityFilter={mapCat === "water" || mapCat === "med" ? mapCat : amenityKey ? amenityFilter : null}
            controlRef={realMapCtl} onViewChange={setRealView}
            photoPins={photoPins} onPhotoPin={openPinned}
            crewFriends={crewFriends}
            saved={state.saved}
            showHeat={showHeat}
            showLabels={showLabels}
            compass={compass && compassStatus === "live"}
            compassHeading={compassHeading}
            selected={selectedStage}
            meetMode={meetMode} meetTarget={meetPin}
            onPickStage={(id) => { setSelectedStage(id); setPeek(false); }}
            onMapClick={(xy) => {
              if (!meetMode) return;
              const names = meetGroup.map(id => friends.find(f => f.id === id)?.name).filter(Boolean);
              setMeet({ x: xy.x, y: xy.y, ...(xy.gps ? { gps: xy.gps } : {}), label: names.length ? `Meet ${names.join(" + ")}` : "Meet here" });
            }}
            onFatal={_disableRealMap}
          />
        ) : (
          <TopDownMap
            avatar={fixUnplaced ? { ...avatar, unplaced: true } : avatar} heading={heading} friends={friends} stages={PLACED_STAGES}
            saved={state.saved} showLabels={showLabels} showHeat={showHeat}
            showAmenities={searchSheetExpanded || amenityKey || mapCat === "water" || mapCat === "med"}
            amenityFilter={mapCat === "water" || mapCat === "med" ? mapCat : amenityKey ? amenityFilter : null}
            compass={compass && compassStatus === "live"}
            compassHeading={compassHeading}
            selected={selectedStage} meetMode={meetMode} meetTarget={meetPin} meetGroup={meetGroup}
            crewFriends={crewFriends}
            zoom={mapZoom} pan={mapPan} zoomMin={MAP_ZOOM_MIN} zoomMax={MAP_ZOOM_MAX}
            onZoomChange={setMapZoom} onPanChange={setMapPan}
            onPickStage={(id) => { setSelectedStage(id); setPeek(false); }}
            onClick={handleMapClick}
          />
        )}

        {/* Ground-level peek window (picture-in-picture) */}
        {stage && peek && (
          <GroundPeek stage={stage} onClose={() => setPeek(false)} />
        )}

        {/* Meet mode banner — full-width bar with clear affordance */}
        {meetMode && (
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0,
            background: meetTarget ? "var(--ember)" : "rgba(var(--shade-rgb),0.92)",
            color: "var(--ink)",
            padding: "10px 14px",
            paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
            fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.3, fontWeight: 700,
            boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.35)",
            zIndex: 8, display: "flex", alignItems: "center", gap: 10,
            animation: "springIn 0.3s ease-out",
          }}>
            <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 7 }}>
              {meetTarget ? (
                <>
                  <span style={{ width: 7, height: 7, borderRadius: 7, background: "var(--ink)", animation: "pulse 1.4s infinite" }}/>
                  {meetTarget.isAmenity
                    ? `→ ${meetTarget.label.toUpperCase()}`
                    // Who the meetup is for, never what they are doing:
                    // "WALKING" was shown with no friend selected, and no
                    // friend's fix is checked here (#310 review).
                    : `${meetTarget.label.toUpperCase()}${meetGroup.length ? ` · YOU + ${meetGroup.length}` : ""}`}
                </>
              ) : meetGroup.length ? "TAP THE MAP TO DROP A PIN" : "MEET MODE — TAP MAP TO DROP A PIN"}
            </span>
            {meetPin && isSharing && (
              <button onClick={() => {
                // A rally names a stage, never the pin's x/y or lat/lng.
                const ok = sbBroadcastRally({
                  label: meetTarget.label,
                  stageId: meetTarget.stageId || _nearestStageId(meetTarget.x, meetTarget.y),
                });
                if (ok) setRallySent(true);
              }} disabled={rallySent} className="hit" style={{
                background: rallySent ? "rgba(var(--ink-rgb),0.25)" : "var(--ink)",
                color: rallySent ? "var(--ink)" : "var(--ember-ink)",
                border: "none", borderRadius: 999, padding: "5px 12px",
                cursor: rallySent ? "default" : "pointer",
                fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 800,
              }}>{rallySent ? "✓ CREW PINGED" : "📣 RALLY CREW"}</button>
            )}
            <button onClick={clearMeet} className="hit" style={{
              background: "transparent", border: "1px solid currentColor", borderRadius: 999,
              padding: "5px 12px", color: "inherit", cursor: "pointer",
              fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            }}>× CANCEL</button>
          </div>
        )}

        {/* Incoming rally — a crew member dropped a meet point and pinged us */}
        {incomingRally && rallyStage && (
          <div style={{
            position: "absolute", top: 0, left: 0, right: 0, zIndex: 9,
            background: "linear-gradient(135deg, var(--signal), var(--ember))",
            color: "var(--on-signal)", padding: "10px 14px",
            paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
            boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.4)",
            display: "flex", alignItems: "center", gap: 10,
            animation: "springIn 0.3s ease-out",
          }}>
            <span style={{ fontSize: 18 }}>📣</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="mono" style={{ display: "block", fontSize: 8.5, letterSpacing: 1.3, fontWeight: 800, opacity: 0.85 }}>
                {(incomingRally.fromName || "CREW").toUpperCase()} WANTS TO MEET
              </span>
              <span style={{ display: "block", fontSize: 13, fontWeight: 700, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {incomingRally.label}{minsAwaySuffix(Math.hypot(rallyStage.x - avatar.x, rallyStage.y - avatar.y), avatar)}
              </span>
            </span>
            <button onClick={() => {
              dismissedRallyRef.current.add(incomingRally.rallyId);
              setMeetMode(true);
              setMeet({ x: rallyStage.x, y: rallyStage.y, label: incomingRally.label, stageId: rallyStage.id, isRally: true });
              setIncomingRally(null);
            }} className="mono hit" style={{
              background: "var(--ink)", color: "var(--on-ink-accent)", border: "none", borderRadius: 999,
              padding: "6px 13px", cursor: "pointer", fontSize: 9, letterSpacing: 1.2, fontWeight: 800, flexShrink: 0,
            }}>HEAD OVER</button>
            <button onClick={() => { dismissedRallyRef.current.add(incomingRally.rallyId); setIncomingRally(null); }} aria-label="Dismiss" className="hit" style={{
              background: "rgba(var(--shade-rgb),0.2)", color: "var(--on-signal)", border: "none", borderRadius: 999,
              width: 26, height: 26, cursor: "pointer", fontSize: 12, flexShrink: 0,
            }}>✕</button>
          </div>
        )}

        {/* "Crew gathered here" — serendipity nudge when >=2 crew share a stage */}
        {(() => {
          if (!crewCluster || meetMode || rallyStage) return null;
          const sig = clusterSig;
          if (sig === clusterDismissed) return null;
          const headOver = () => {
            setMeetMode(true);
            setMeet({ x: crewCluster.stage.x, y: crewCluster.stage.y, label: crewCluster.stage.name, stageId: crewCluster.stage.id });
            setClusterDismissed(sig);
          };
          return (
            <div style={{
              position: "absolute", top: 0, left: 0, right: 0, zIndex: 8,
              background: "var(--signal)", color: "var(--on-signal)",
              padding: "10px 14px", paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
              boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.35)",
              display: "flex", alignItems: "center", gap: 10, animation: "springIn 0.3s ease-out",
            }}>
              <span style={{ display: "flex", flexShrink: 0 }}>
                {crewCluster.members.slice(0, 3).map((m, i) => (
                  <span key={m.id} style={{
                    width: 22, height: 22, borderRadius: 22, background: m.color || "var(--paper-3)",
                    border: "2px solid var(--paper)", marginLeft: i ? -7 : 0,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 9, fontWeight: 800, color: "var(--ink)", fontFamily: "Geist Mono, monospace",
                  }}>{(m.name || "?")[0].toUpperCase()}</span>
                ))}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span className="mono" style={{ display: "block", fontSize: 8.5, letterSpacing: 1.3, fontWeight: 800, opacity: 0.8 }}>CREW GATHERED</span>
                <span style={{ display: "block", fontSize: 13, fontWeight: 700, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {crewCluster.members.length} of your crew at {crewCluster.stage.name}
                </span>
              </span>
              <button onClick={headOver} className="mono hit" style={{
                background: "var(--ink)", color: "var(--on-ink-accent)", border: "none", borderRadius: 999,
                padding: "6px 13px", cursor: "pointer", fontSize: 9, letterSpacing: 1.2, fontWeight: 800, flexShrink: 0,
              }}>HEAD OVER</button>
              <button onClick={() => setClusterDismissed(sig)} aria-label="Dismiss" className="hit" style={{
                background: "rgba(var(--shade-rgb),0.2)", color: "var(--on-signal)", border: "none", borderRadius: 999,
                width: 26, height: 26, cursor: "pointer", fontSize: 12, flexShrink: 0,
              }}>✕</button>
            </div>
          );
        })()}

        {/* PLACE CARD — same visual surface as unified sheet, positioned as absolute overlay */}
        {(stage || (meetMode && meetTarget)) && (
          <div style={{
            position: "absolute", left: 0, right: 0, bottom: 0, zIndex: 6,
          }}>
            {stage && navigating && canRouteToStage ? (
              <StageNavBar
                stage={stage} walk={walk}
                onDetails={() => setNavigating(false)}
                onStop={() => { setNavigating(false); setSelectedStage(null); }}
              />
            ) : (
              <BottomSheet
                stage={stage} nowAtStage={nowAtStage} dist={dist} walk={walk}
                peek={peek} setPeek={setPeek}
                meetMode={meetMode} meetTarget={meetTarget} friends={friends} meetGroup={meetGroup} avatar={avatar}
                onClose={() => setSelectedStage(null)}
                onCancelMeet={clearMeet}
                onOpenArtist={(id) => setState({ ...state, artist: id })}
                onGoHere={canRouteToStage ? goToStage : null}
                stageSaved={stage ? savedStages.has(stage.id) : false}
                onToggleSave={toggleSavedStage}
                state={state} setState={setState}
              />
            )}
          </div>
        )}

        {/* More-actions popover (INVITE / CREW / I'M AT) */}
        {moreOpen && (
          <>
            <div onClick={() => setMoreOpen(false)} style={{
              position: "absolute", inset: 0, zIndex: 6,
            }}/>
            <div style={{
              position: "absolute", left: 10, right: 10,
              bottom: stage || meetMode ? 184 : 96, zIndex: 7,
              background: "var(--paper)", border: "1px solid var(--line-2)",
              borderRadius: 14, padding: 5,
              boxShadow: "0 10px 28px rgba(var(--shade-rgb),0.20)",
            }}>
              <button data-map-invite onClick={() => { setMoreOpen(false); openCrewCard(setState); }} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                minHeight: 44, padding: "9px 11px", background: "transparent", border: "none",
                borderRadius: 8, cursor: "pointer", color: "var(--ink)", textAlign: "left",
              }}>
                <span aria-hidden="true" style={{ fontSize: 14, width: 18 }}>◉</span>
                <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>Invite friends to your crew</span>
              </button>
              <button onClick={() => { setShareOpen(true); setMoreOpen(false); }} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                minHeight: 44, padding: "9px 11px",
                background: isSharing ? "rgba(var(--signal-rgb),0.10)" : "transparent",
                border: "none", borderRadius: 8, cursor: "pointer",
                color: "var(--ink)", textAlign: "left",
              }}>
                <span style={{
                  width: 14, height: 14, margin: "0 2px", borderRadius: 14,
                  background: isSharing ? "var(--success)" : "var(--line-2)",
                  animation: isSharing ? "pulse 1.6s infinite" : "none",
                }}/>
                <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>
                  Share with crew{crewFriends.length > 0 ? ` · ${crewFriends.length}` : ""}
                </span>
                <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: isSharing ? "var(--success)" : "var(--muted)", fontWeight: 700 }}>
                  {isSharing ? "ON" : "OFF"}
                </span>
              </button>
              {(() => {
                const ms = myStatusStage ? STAGES.find(s => s.id === myStatusStage) : null;
                return (
                  <button onClick={() => { setIAmAtOpen(true); setMoreOpen(false); }} style={{
                    width: "100%", display: "flex", alignItems: "center", gap: 10,
                    minHeight: 44, padding: "9px 11px", background: "transparent", border: "none",
                    borderRadius: 8, cursor: "pointer", color: "var(--ink)", textAlign: "left",
                  }}>
                    <span style={{ fontSize: 14, width: 18 }}>📍</span>
                    <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>I'm at…</span>
                    <span className="mono" style={{
                      fontSize: 9, letterSpacing: 1, fontWeight: 700,
                      color: ms ? ms.color : "var(--muted)",
                    }}>{ms ? ms.short : "PICK STAGE"}</span>
                  </button>
                );
              })()}
              <button onClick={() => { setMeetupsOpen(true); setMoreOpen(false); }} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                minHeight: 44, padding: "9px 11px", background: "transparent", border: "none",
                borderRadius: 8, cursor: "pointer", color: "var(--ink)", textAlign: "left",
              }}>
                <span style={{ fontSize: 14, width: 18 }}>🗓</span>
                <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>Meetups</span>
                <span className="mono" style={{
                  fontSize: 9, letterSpacing: 1, color: meetups.length ? "var(--ember-ink)" : "var(--muted)", fontWeight: 700,
                }}>{meetups.length ? `${meetups.length} UPCOMING` : "NONE"}</span>
              </button>
              <button onClick={() => { setRideshareOpen(true); setMoreOpen(false); }} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                minHeight: 44, padding: "9px 11px", background: "transparent", border: "none",
                borderRadius: 8, cursor: "pointer", color: "var(--ink)", textAlign: "left",
              }}>
                <span style={{ fontSize: 14, width: 18 }}>🚗</span>
                <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>Rideshare</span>
                <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--muted)", fontWeight: 700 }}>{FESTIVAL_CONFIG.rideshareGps ? "UBER / LYFT" : "SOON"}</span>
              </button>
              {surveyOn && (
                <button onClick={() => { setSurveyOpen(true); setMoreOpen(false); }} style={{
                  width: "100%", display: "flex", alignItems: "center", gap: 10,
                  minHeight: 44, padding: "9px 11px", background: "transparent", border: "none",
                  borderTop: "1px solid var(--line)", borderRadius: 8,
                  cursor: "pointer", color: "var(--ink)", textAlign: "left",
                }}>
                  <span style={{ fontSize: 14, width: 18 }}>📐</span>
                  <span style={{ fontFamily: "Geist", fontSize: 13, fontWeight: 500, flex: 1 }}>Crowd survey</span>
                  <span className="mono" style={{ fontSize: 9, letterSpacing: 1, color: "var(--ember-ink)", fontWeight: 700 }}>SURVEY MODE</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Chat drawer — opens on friend tap (when not in meet mode) */}
      {chatFriend && (
        <MessageDrawer
          friend={chatFriend}
          myPresId={myPresId}
          avatarStage={selectedStage}
          saved={state.saved}
          onClose={() => setChatFriend(null)}
          onSwitchToMeet={() => {
            setMeetMode(true);
            setMeetGroup([chatFriend.id]);
            const f = friends.find(fr => fr.id === chatFriend.id);
            // A crewmate shares a stage, not a spot: meet them there.
            const at = !f && chatFriend.stageId ? STAGES.find(st => st.id === chatFriend.stageId) : null;
            if (at) setMeet({ x: at.x, y: at.y, label: at.name, stageId: at.id });
            if (f) setMeet({ x: (avatar.x + f.x) / 2, y: (avatar.y + f.y) / 2, label: `Meet ${f.name}` });
            setChatFriend(null);
          }}
        />
      )}

      {/* BottomSheet moved inside map container as absolute overlay */}

      {rideshareOpen && <RideshareSheet onClose={() => setRideshareOpen(false)} />}
      {/* Seeded from the SELECTED stage, never from the avatar: guessing the
          stage off a position we just declared unregistered would be the
          same circularity this whole change exists to stop. */}
      {surveyOpen && <SurveyPanel onClose={() => setSurveyOpen(false)} nearestStageId={selectedStage} />}

      {iAmAtOpen && (
        <IAmAtSheet
          initialStage={myStatusStage}
          onClose={() => setIAmAtOpen(false)}
          onStatusSet={(stageId) => {
            setMyStatusStage(stageId);
            // If already sharing, the dedicated stage-update effect will
            // re-broadcast on the next render. We no longer auto-start
            // broadcasting from "I'm at" — the user goes through the
            // Share With Crew sheet's consent moment for that.
          }}
        />
      )}

      {shareOpen && (
        <ShareLocationSheet
          shareState={shareState}
          crewCount={crewFriends.length}
          crewCode={(sbGetOrCreateGroupCode(), sbCrewSendCode())}
          myStatusStage={myStatusStage}
          onPickStage={() => { setShareOpen(false); setIAmAtOpen(true); }}
          onClose={() => setShareOpen(false)}
          onSave={(s) => setShareState(s)}
          onStop={() => setShareState(null)}
        />
      )}

      {meetupsOpen && (
        <MeetupsSheet onClose={() => setMeetupsOpen(false)} />
      )}

      {pinView && typeof MomentLightbox === "function" && (
        <MomentLightbox
          moments={pinView.moments}
          index={pinView.index}
          showNight
          onClose={() => setPinView(null)}
          onIndexChange={(i) => setPinView(v => v ? { ...v, index: i } : v)}
          onArtistClick={(id) => { setPinView(null); setState({ ...state, artist: id }); }}
          onUpdate={(mom, patch) => {
            try {
              const all = _readMoments();
              for (const n of Object.keys(all)) all[n] = (all[n] || []).map(m => m.id === mom.id ? { ...m, ...patch } : m);
              _writeMoments(all);
              setPinView(v => v ? { ...v, moments: v.moments.map(m => m.id === mom.id ? { ...m, ...patch } : m) } : v);
            } catch {}
          }}
        />
      )}
    </ScreenFrame>
  );
}

// ---- Stage silhouette icons ────────────────────────────────
// Per-stage SVG silhouette evoking each stage's real-world shape:
// Kinetic = lotus, Bass Pod = speaker stack, Circuit = hangar, etc.
// Drawn at (cx, cy) with base radius r in SVG units. Small enough to
// stay readable at full-map zoom but distinctive enough to skim.
function StageIcon({ id, cx, cy, r, on, color }) {
  const op = on ? 1 : 0.92;
  const W = "rgba(255,255,255,0.94)";

  if (id === "kinetic") {
    // Lotus: 4-petal flower with diamond core (matches Image #3 lotus arch)
    const pts = [0, 1, 2, 3].map(i => {
      const a = i * Math.PI/2 - Math.PI/2;
      const tx = cx + r*1.2*Math.cos(a), ty = cy + r*1.2*Math.sin(a);
      return <ellipse key={i} cx={tx} cy={ty} rx={r*0.55} ry={r*0.32}
        fill={color} opacity={op}
        transform={`rotate(${i*90 + 90} ${tx} ${ty})`}/>;
    });
    return (<g>
      {pts}
      <path d={`M ${cx},${cy-r*0.7} L ${cx+r*0.7},${cy} L ${cx},${cy+r*0.7} L ${cx-r*0.7},${cy} Z`} fill={W}/>
      <circle cx={cx} cy={cy} r={r*0.3} fill={color}/>
    </g>);
  }

  if (id === "circuit") {
    // Hangar: rounded rect with LED tunnel stripe
    return (<g>
      <rect x={cx-r*1.05} y={cy-r*0.7} width={r*2.1} height={r*1.4} rx={r*0.3} fill={color} opacity={op}/>
      <rect x={cx-r*0.75} y={cy-r*0.18} width={r*1.5} height={r*0.36} fill={W}/>
    </g>);
  }

  if (id === "basspod") {
    // Triangular speaker stack pointing up
    return (<g>
      <path d={`M ${cx},${cy-r*1.05} L ${cx+r},${cy+r*0.7} L ${cx-r},${cy+r*0.7} Z`} fill={color} opacity={op}/>
      <circle cx={cx} cy={cy+r*0.1} r={r*0.32} fill={W}/>
      <line x1={cx-r*0.55} y1={cy+r*0.55} x2={cx+r*0.55} y2={cy+r*0.55} stroke={W} strokeWidth={r*0.15} strokeLinecap="round"/>
    </g>);
  }

  if (id === "neon") {
    // Hexagon (greenhouse / honeycomb)
    const pts = [0, 1, 2, 3, 4, 5].map(i => {
      const a = i * Math.PI/3 - Math.PI/2;
      return `${cx + r*Math.cos(a)},${cy + r*Math.sin(a)}`;
    }).join(" ");
    return (<g>
      <polygon points={pts} fill={color} opacity={op}/>
      <circle cx={cx} cy={cy} r={r*0.32} fill={W}/>
    </g>);
  }

  if (id === "cosmic") {
    // Sun/dome with rays
    return (<g>
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const a = deg * Math.PI/180;
        return <line key={deg}
          x1={cx + r*0.9*Math.cos(a)} y1={cy + r*0.9*Math.sin(a)}
          x2={cx + r*1.4*Math.cos(a)} y2={cy + r*1.4*Math.sin(a)}
          stroke={color} strokeWidth={r*0.22} strokeLinecap="round" opacity={op}/>;
      })}
      <circle cx={cx} cy={cy} r={r*0.85} fill={color} opacity={op}/>
      <circle cx={cx} cy={cy} r={r*0.35} fill={W}/>
    </g>);
  }

  if (id === "stereo") {
    // 6-petal bloom
    return (<g>
      {[0, 60, 120, 180, 240, 300].map(deg => {
        const a = deg * Math.PI/180;
        const px = cx + r*0.6*Math.cos(a), py = cy + r*0.6*Math.sin(a);
        return <ellipse key={deg} cx={px} cy={py} rx={r*0.55} ry={r*0.32}
          fill={color} opacity={on ? 0.95 : 0.85}
          transform={`rotate(${deg} ${px} ${py})`}/>;
      })}
      <circle cx={cx} cy={cy} r={r*0.32} fill={W}/>
    </g>);
  }

  if (id === "bionic") {
    // Tree: trunk + canopy
    return (<g>
      <rect x={cx-r*0.18} y={cy+r*0.05} width={r*0.36} height={r*0.85} fill={color} opacity={op}/>
      <circle cx={cx} cy={cy-r*0.18} r={r*0.95} fill={color} opacity={op}/>
      <circle cx={cx-r*0.3} cy={cy-r*0.35} r={r*0.32} fill={W} opacity="0.6"/>
      <circle cx={cx} cy={cy-r*0.18} r={r*0.32} fill={W}/>
    </g>);
  }

  if (id === "quantum") {
    // Pyramid (trance peak) with prism inset
    return (<g>
      <path d={`M ${cx},${cy-r*1.05} L ${cx+r},${cy+r*0.65} L ${cx-r},${cy+r*0.65} Z`} fill={color} opacity={op}/>
      <path d={`M ${cx-r*0.55},${cy-r*0.1} L ${cx+r*0.55},${cy-r*0.1} L ${cx},${cy+r*0.5} Z`} fill={W} opacity="0.92"/>
    </g>);
  }

  if (id === "waste") {
    // Industrial 8-point gear/star
    const pts = [];
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI/8 - Math.PI/2;
      const rad = i % 2 === 0 ? r : r * 0.62;
      pts.push(`${cx + rad*Math.cos(a)},${cy + rad*Math.sin(a)}`);
    }
    return (<g>
      <polygon points={pts.join(" ")} fill={color} opacity={op}/>
      <circle cx={cx} cy={cy} r={r*0.32} fill={W}/>
    </g>);
  }

  // Fallback: original 2-circle dot
  return (<g>
    <circle cx={cx} cy={cy} r={r} fill={color} opacity={op}/>
    <circle cx={cx} cy={cy} r={r*0.38} fill={W}/>
  </g>);
}

// Opening pitch when the real map frames pinned stages. Lower than the 55° the
// venue-only view uses: at 55° the far stages crowd toward the horizon and
// their pills collide at the opening zoom (Summerfest, #313 review).
const OPENING_PITCH_PINNED = 40;
// The accent's dark-mode value: the real map is a night map in both modes.
const VENUE_GLOW = "#8FD9CB";

// ─── Map styles (kept simple, all free / no token required) ──────
const REAL_MAP_STYLES = {
  stylized: {
    label: "Map",
    url: "https://tiles.openfreemap.org/styles/liberty",
  },
  satellite: {
    label: "Satellite",
    // Inline raster style: Esri World Imagery tiles, free for non-commercial.
    // If commercial use becomes a concern, swap to Mapbox/MapTiler satellite.
    style: {
      version: 8,
      sources: {
        sat: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Imagery © Esri, Maxar",
        },
      },
      layers: [{ id: "sat", type: "raster", source: "sat" }],
    },
  },
};

// No signal and no saved street pack: the ground this festival can still draw
// from what ships with the app. The fitted festival art goes on top as it does
// on any basemap (ART_GEOREF), over the festival grounds' outline, and the
// user's own dot and crew work as normal. Null when there is neither, and the
// error card says so.
function _groundStyle() {
  const pts = _groundsLngLats(FESTIVAL_CONFIG);
  const ring = pts.length < 2 ? null : pts.length === 2   // a venue box: its two corners
    ? [pts[0], [pts[1][0], pts[0][1]], pts[1], [pts[0][0], pts[1][1]], pts[0]]
    : [...pts, pts[0]];
  if (!ART_GEOREF && !ring) return null;
  const css = (name, or) => { try { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or; } catch { return or; } };
  return {
    version: 8,
    sources: ring ? { ground: { type: "geojson", data: { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } } } } : {},
    layers: [
      { id: "ground-bg", type: "background", paint: { "background-color": css("--s2", "#17161c") } },
      ...(ring ? [
        { id: "ground-fill", type: "fill", source: "ground", paint: { "fill-color": css("--s3", "#24222b") } },
        { id: "ground-edge", type: "line", source: "ground", paint: { "line-color": css("--ink-3", "#8a8693"), "line-width": 2 } },
      ] : []),
    ],
  };
}

// Inject the keyframes/classes we use on map markers exactly once.
// Lives in the document head so swapping the map style doesn't drop it.
function _ensureRealMapStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById("plursky-realmap-styles")) return;
  const el = document.createElement("style");
  el.id = "plursky-realmap-styles";
  el.textContent = [
    "@keyframes plursky-stage-pulse {",
    "  0%,100% { transform: scale(1); }",
    "  50%     { transform: scale(1.35); }",
    "}",
    "@keyframes plursky-halo-pulse {",
    "  0%   { transform: scale(0.7); opacity: 0.55; }",
    "  100% { transform: scale(2.2); opacity: 0; }",
    "}",
    ".plursky-stage-selected { animation: plursky-stage-pulse 1.6s ease-in-out infinite; }",
    ".plursky-avatar-halo {",
    "  position: absolute; top: 50%; left: 50%;",
    "  width: 40px; height: 40px; margin: -20px 0 0 -20px;",
    "  border-radius: 999px; background: rgba(245,154,54,0.55);",
    "  animation: plursky-halo-pulse 2.2s ease-out infinite;",
    "  pointer-events: none;",
    "}",
  ].join("\n");
  document.head.appendChild(el);
}

// ─── MapLibre lazy loader ───────────────────────────────────────
// Loaded only when the real map mounts. Adds ~330KB of JS to the page, so we
// keep it off the initial bundle. It ships in vendor/, so the native app has it
// with no signal; if a web visitor's copy is unreachable it falls back to the
// one an offline pack saved. A failure is not memoised, so the
// next mount retries instead of inheriting a dead promise.
let _mapLibrePromise = null;
function _injectMapLibre(jsSrc, cssHref) {
  return new Promise((resolve, reject) => {
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = cssHref;
    document.head.appendChild(css);
    const s = document.createElement("script");
    s.src = jsSrc;
    s.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error("maplibregl missing"));
    s.onerror = () => { s.remove(); css.remove(); reject(new Error("script load failed")); };
    document.head.appendChild(s);
  });
}
function _loadMapLibre() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (_mapLibrePromise) return _mapLibrePromise;
  _mapLibrePromise = _injectMapLibre(PACK_LIB.js, PACK_LIB.css)
    .catch(e => _packLibUrls().then(u => { if (!u) throw e; return _injectMapLibre(u.js, u.css); }))
    .catch(e => { _mapLibrePromise = null; throw e; });
  return _mapLibrePromise;
}

// ─── Offline festival packs (street map) ────────────────────────
// A pack is one festival's street map saved on the device: OpenFreeMap vector
// tiles z10–14 over the venue, the style's fonts and icons, the style itself
// pinned to the tile release it was saved from, and the festival's published
// schedule feed (f/<id>/schedule.json). Street only — founder decision D1
// (2026-09-11): satellite imagery is not ours to redistribute, so it stays
// online-only. Plus feature (#115): Free keeps the offline shell it has.
//
// WHY IndexedDB, NOT THE CACHE API. index.html deletes every cache but the
// app's and plursky-tiles-* on each boot, sw.js activate deletes the rest of
// plursky-*, and the native app has no service worker at all. IndexedDB is
// where the photos already live, on web and iOS alike. MapLibre reads the pack
// through a "pack://" protocol, so neither fetch nor a service worker is in
// the path on a field with no signal.
//
// ATOMIC. Files are written under a NEW packId; the manifest — the only thing
// that makes a pack exist — is written last, and only then are the previous
// packId's files deleted. A download that dies part-way leaves the saved copy
// exactly as it was, and _packsReconcile sweeps the orphaned files.
const PACK_DB = "plursky_packs";
const PACK_MIRROR_KEY = "plursky_packs_v1";
const PACK_REFRESH_KEY = "plursky_packs_checked_at";
const PACK_Z_MIN = 10, PACK_Z_MAX = 14;
// Latin, Latin Extended, general punctuation (– ’ …): what US venue and street
// names are drawn from. A range not saved renders those glyphs blank.
const PACK_GLYPH_RANGES = ["0-255", "256-511", "8192-8447"];
const PACK_STALE_MS = 30 * 86400000;
const PACK_LIB = {
  js: "./vendor/maplibre-gl-4.7.1.js",
  css: "./vendor/maplibre-gl-4.7.1.css",
};

// Render-time copy of the manifests ("is there a pack?" without awaiting).
// IndexedDB is the truth; _packsReconcile rewrites this from it.
function _packMirror() {
  try { return JSON.parse(localStorage.getItem(PACK_MIRROR_KEY) || "{}") || {}; } catch { return {}; }
}
function _packMirrorWrite(all) { try { localStorage.setItem(PACK_MIRROR_KEY, JSON.stringify(all)); } catch {} }

// ── Is this festival's map on the device? (L7) ──────────────────────
// The ONE predicate behind the map tab's "Works with no signal" line. True
// only when a map for this festival will draw with no network:
//   • a saved offline street pack (the same mirror RealMap opens on when
//     offline at mount), or
//   • its ground plate (cfg.mapImage). sw.js LOCAL precaches every mapImage —
//     the "precache integrity" gate in verify.mjs holds that in both
//     directions — but on the web the plate is asked of Cache Storage itself,
//     because an install that failed (addAll is atomic) or has not finished
//     caches nothing. The native app has no service worker; build.mjs bundles
//     the plate into dist/, so there it is on the device.
// A mapMode:"real" festival counts only when its own map is fitted to the
// ground (mapGeoref): that art ships and is precached like a plate. Basemap
// tiles are cached only as they are viewed, which is no promise.
function _mapPlateFor(cfg) {
  if (cfg && cfg.mapMode === "real") return (artGeorefFor(cfg) || {}).image || null;
  return cfg && typeof cfg.mapImage === "string" && cfg.mapImage ? cfg.mapImage : null;
}
async function _mapCachedOffline(cfg) {
  if (!cfg || !cfg.id) return false;
  if (_packMirror()[cfg.id]) return true;
  const plate = _mapPlateFor(cfg);
  if (!plate) return false;
  try { if (window.Capacitor?.isNativePlatform?.()) return true; } catch {}
  if (typeof caches === "undefined") return false;
  try { return !!(await caches.match(new URL(plate, location.href).href)); } catch { return false; }
}
function useMapCachedOffline(cfg) {
  const fid = cfg && cfg.id;
  const [cached, setCached] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    const check = () => _mapCachedOffline(cfg).then(v => { if (alive) setCached(!!v); }, () => {});
    check();
    // A first visit installs the worker after the map has opened: ask again
    // once it is active (its install is what fills the cache).
    try { navigator.serviceWorker?.ready?.then(check, () => {}); } catch {}
    return () => { alive = false; };
  }, [fid]);
  return cached;
}

function _packEntry(fid) {
  const reg = typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : [];
  return reg.find(e => e && e.config && e.config.id === fid) || null;
}
// { start, end } in UTC ms; Infinity end when the festival has no dates yet.
function _packWindow(cfg) {
  const mids = Object.values((cfg && cfg.dayDates) || {}).map(d => d.midnightUtc).filter(Number.isFinite);
  const start = Number.isFinite(cfg && cfg.startMs) ? cfg.startMs : (mids.length ? Math.min(...mids) : Infinity);
  const end = Number.isFinite(cfg && cfg.endMs) ? cfg.endMs : (mids.length ? Math.max(...mids) + 32 * 3600000 : Infinity);
  return { start, end };
}

// The saved area: the venue footprint, unioned with the on-site radius around
// the gps point, padded ~400 m so the walk in and RealMap's ±400 m pan bounds
// are covered. Null when the festival has no location to save.
function _packBBox(cfg) {
  const g = cfg && cfg.gps;
  if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return null;
  const PAD = 0.004;
  const mi = Math.max(g.onSiteRadiusMi || 0, 0.25);
  const dLat = mi * 1.609 / 111.32 + PAD, dLng = dLat / Math.cos(g.lat * Math.PI / 180);
  const b = { s: g.lat - dLat, n: g.lat + dLat, w: g.lng - dLng, e: g.lng + dLng };
  const fp = (cfg.venue && cfg.venue.footprint) || cfg.footprint;
  if (Array.isArray(fp)) for (const [la, lo] of fp) {
    b.s = Math.min(b.s, la - PAD); b.n = Math.max(b.n, la + PAD);
    b.w = Math.min(b.w, lo - PAD); b.e = Math.max(b.e, lo + PAD);
  }
  const fb = cfg.venue && cfg.venue.festivalBounds;          // RealMap's setMaxBounds box
  if (fb) {
    b.s = Math.min(b.s, fb.south - PAD); b.n = Math.max(b.n, fb.north + PAD);
    b.w = Math.min(b.w, fb.west - PAD); b.e = Math.max(b.e, fb.east + PAD);
  }
  return b;
}
function _packTileXY(lat, lng, z) {
  const n = 2 ** z, r = lat * Math.PI / 180;
  return [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
}
function _packTiles(b, z0, z1) {
  const out = [];
  for (let z = z0; z <= z1; z++) {
    const [x0, y0] = _packTileXY(b.n, b.w, z), [x1, y1] = _packTileXY(b.s, b.e, z);
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) out.push([z, x, y]);
  }
  return out;
}

// The saved style: every remote URL rewritten to pack://<packId>/…, the vector
// source inlined (the TileJSON it pointed at is release-versioned, and offline
// there is nothing to resolve it against). Layers are untouched.
function _packStyle(style, packId, vec) {
  const s = JSON.parse(JSON.stringify(style));
  const P = `pack://${packId}/`;
  for (const [name, src] of Object.entries(s.sources || {})) {
    if (src.type === "vector") {
      s.sources[name] = { type: "vector", tiles: [P + "t/{z}/{x}/{y}"], minzoom: 0, maxzoom: vec.maxzoom, attribution: vec.attribution || "" };
    } else if (src.type === "raster" && Array.isArray(src.tiles)) {
      s.sources[name] = { ...src, tiles: [P + `r/${name}/{z}/{x}/{y}`] };
    }
  }
  if (s.glyphs) s.glyphs = P + "g/{fontstack}/{range}";
  if (typeof s.sprite === "string") s.sprite = P + "s/sprite";
  return s;
}
// "pack://<packId>/<path>" → the IndexedDB key "<packId>|<path>". Glyph
// fontstacks arrive URL-encoded.
function _packKey(url) {
  const m = /^pack:\/\/([^/]+)\/(.+)$/.exec(url || "");
  if (!m) return null;
  let path = m[2];
  try { path = decodeURIComponent(path); } catch {}
  return m[1] + "|" + path;
}
// none · ready · stale (the published schedule moved since it was saved) ·
// over (the festival has ended — nothing to refresh, only space to free).
function _packStatus(m, { now = Date.now(), liveHash = null } = {}) {
  if (!m) return "none";
  if (Number.isFinite(m.endMs) && now > m.endMs) return "over";
  if (liveHash && m.scheduleHash && liveHash !== m.scheduleHash) return "stale";
  return "ready";
}
function _packFeedUrl(fid) {
  return _scheduleFeedUrl(fid);                        // data.jsx — one feed URL
}

let _packDbP = null;
function _packDb() {
  if (_packDbP) return _packDbP;
  _packDbP = new Promise((resolve, reject) => {
    const req = indexedDB.open(PACK_DB, 1);
    req.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");       // "<packId>|<path>" → ArrayBuffer
      if (!db.objectStoreNames.contains("packs")) db.createObjectStore("packs", { keyPath: "fid" });
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = e => { _packDbP = null; reject(e.target.error); };
  });
  return _packDbP;
}
// One transaction; resolves with the result of the request fn returns (if any)
// once the transaction has COMMITTED, not when the request succeeded.
function _packTx(store, mode, fn) {
  return _packDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    let out;
    const r = fn(tx.objectStore(store));
    if (r && "onsuccess" in r) r.onsuccess = () => { out = r.result; };
    tx.oncomplete = () => resolve(out);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error("pack storage failed"));
  }));
}
function _packGet(key) { return _packTx("files", "readonly", s => s.get(key)).catch(() => null); }
function _packDropPrefix(prefix) {
  return _packTx("files", "readwrite", s => { s.delete(IDBKeyRange.bound(prefix, prefix + "\uffff")); });
}
function _packManifests() { return _packTx("packs", "readonly", s => s.getAll()).then(a => a || []); }

const _packJobs = {};            // fid → { running, packId, done, total, bytes, error }
const _packSubs = new Set();
function _packEmit() { _packSubs.forEach(f => { try { f(); } catch {} }); }

// Rebuild the mirror from IndexedDB and sweep files no manifest owns (a
// download killed by the app closing). The shared MapLibre copy goes with the
// last pack.
async function _packsReconcile() {
  const ms = await _packManifests();
  const all = {};
  ms.forEach(m => { all[m.fid] = m; });
  _packMirrorWrite(all);
  const keep = new Set(ms.map(m => m.packId));
  Object.values(_packJobs).forEach(j => { if (j.running) keep.add(j.packId); });
  const keys = await _packTx("files", "readonly", s => s.getAllKeys());
  const dead = new Set((keys || []).map(k => String(k).split("|")[0]).filter(p => p !== "lib" && !keep.has(p)));
  for (const p of dead) await _packDropPrefix(p + "|");
  if (!ms.length && !Object.values(_packJobs).some(j => j.running)) await _packDropPrefix("lib|");
  return all;
}

let _packLibP = null;
function _packLibUrls() {
  if (_packLibP) return _packLibP;
  _packLibP = Promise.all([_packGet("lib|js"), _packGet("lib|css")]).then(([js, css]) => {
    if (!js || !css) { _packLibP = null; return null; }
    return {
      js: URL.createObjectURL(new Blob([js], { type: "text/javascript" })),
      css: URL.createObjectURL(new Blob([css], { type: "text/css" })),
    };
  }).catch(() => { _packLibP = null; return null; });
  return _packLibP;
}

let _packBlank = null;
function _packBlankPng() {
  if (!_packBlank) _packBlank = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
  return _packBlank.slice().buffer;
}
let _packHits = 0;
async function _packProtocol(params) {
  const key = _packKey(params.url);
  const buf = key ? await _packGet(key) : null;
  if (!buf) {
    // Outside the saved area or zoom range. An empty vector tile or glyph
    // range draws nothing, which is the truth; a raster needs a real image.
    if (/\|r\//.test(key || "")) return { data: _packBlankPng() };
    if (/\|[tg]\//.test(key || "")) return { data: new ArrayBuffer(0) };
    throw new Error("not in the offline pack: " + params.url);
  }
  _packHits++;
  if (typeof window !== "undefined") window.__plurskyPackHits = _packHits;
  if (params.type === "json") return { data: JSON.parse(new TextDecoder().decode(buf)) };
  if (params.type === "string") return { data: new TextDecoder().decode(buf) };
  return { data: buf };
}
let _packProtocolOn = false;
function _ensurePackProtocol(maplibregl) {
  if (_packProtocolOn || !maplibregl || typeof maplibregl.addProtocol !== "function") return;
  maplibregl.addProtocol("pack", _packProtocol);
  _packProtocolOn = true;
}
async function _packStyleFor(fid) {
  const m = _packMirror()[fid];
  if (!m) return null;
  const buf = await _packGet(m.packId + "|style");
  return buf ? JSON.parse(new TextDecoder().decode(buf)) : null;
}

// The plursky-pack=1 marker makes sw.js pass the request straight through
// (every pack host serves identical bytes with it — checked 2026-09-11).
async function _packFetch(url, as) {
  const marked = url + (url.includes("?") ? "&" : "?") + "plursky-pack=1";
  const r = await fetch(marked, { cache: "no-store", credentials: "omit" });
  if (!r.ok) {
    // The sheet shows this message; a full tile URL is one unbreakable line
    // that ran under the row's buttons. The host says who failed; the URL
    // goes to the console.
    console.warn("[plursky-pack]", r.status, url);
    let host = "the map server";
    try { host = new URL(url, typeof location !== "undefined" ? location.href : undefined).host || host; } catch {}
    throw new Error(`${r.status} from ${host}`);
  }
  return as === "json" ? r.json() : r.arrayBuffer();
}

// Save (or re-save) one festival's pack. Resolves with the new manifest;
// rejects with the saved copy untouched.
async function downloadFestivalPack(fid) {
  if (_packJobs[fid] && _packJobs[fid].running) throw new Error("already saving");
  const entry = _packEntry(fid);
  const cfg = entry && entry.config;
  const bbox = cfg && _packBBox(cfg);
  const packId = `${fid}.${Date.now().toString(36)}`;
  const job = _packJobs[fid] = { running: true, packId, done: 0, total: 0, bytes: 0, error: null };
  _packEmit();
  try {
    if (!bbox) throw new Error("this festival has no venue location yet");
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
    const style = await _packFetch(REAL_MAP_STYLES.stylized.url, "json");
    const vecNames = Object.keys(style.sources || {}).filter(k => style.sources[k].type === "vector");
    if (vecNames.length !== 1) throw new Error(`map style has ${vecNames.length} vector sources`);
    const tj = await _packFetch(style.sources[vecNames[0]].url, "json");
    const tpl = tj.tiles && tj.tiles[0];
    if (!tpl) throw new Error("map tile index has no tiles");
    const vmax = Math.min(PACK_Z_MAX, Number.isFinite(tj.maxzoom) ? tj.maxzoom : PACK_Z_MAX);
    const sub = (t, z, x, y) => t.replace("{z}", z).replace("{x}", x).replace("{y}", y);

    const files = [];                                     // [key path, url]
    for (const [z, x, y] of _packTiles(bbox, PACK_Z_MIN, vmax)) files.push([`t/${z}/${x}/${y}`, sub(tpl, z, x, y)]);
    for (const [name, src] of Object.entries(style.sources)) {
      if (src.type !== "raster" || !Array.isArray(src.tiles)) continue;
      const z = Math.min(Number.isFinite(src.maxzoom) ? src.maxzoom : PACK_Z_MIN, PACK_Z_MIN);
      for (const [, x, y] of _packTiles(bbox, z, z)) files.push([`r/${name}/${z}/${x}/${y}`, sub(src.tiles[0], z, x, y)]);
    }
    const stacks = new Set();
    for (const l of style.layers || []) {
      const f = l.layout && l.layout["text-font"];
      if (Array.isArray(f) && f.every(x => typeof x === "string")) stacks.add(f.join(","));
    }
    if (style.glyphs) for (const st of stacks) for (const range of PACK_GLYPH_RANGES) {
      files.push([`g/${st}/${range}`, style.glyphs.replace("{fontstack}", encodeURIComponent(st)).replace("{range}", range)]);
    }
    if (typeof style.sprite === "string") for (const v of ["", "@2x"]) for (const ext of [".json", ".png"]) {
      files.push([`s/sprite${v}${ext}`, style.sprite + v + ext]);
    }
    if (entry.available) files.push(["feed", _packFeedUrl(fid)]);
    const needLib = !(await _packGet("lib|js")) || !(await _packGet("lib|css"));
    const shared = needLib ? [["lib|js", PACK_LIB.js], ["lib|css", PACK_LIB.css]] : [];

    job.total = files.length + shared.length;
    _packEmit();
    let failed = null, i = 0, feedBuf = null;
    const all = files.map(([p, u]) => [packId + "|" + p, u]).concat(shared);
    const worker = async () => {
      while (!failed && i < all.length) {
        const [key, url] = all[i++];
        try {
          const buf = await _packFetch(url);
          await _packTx("files", "readwrite", s => { s.put(buf, key); });
          if (key === packId + "|feed") feedBuf = buf;
          job.done++; job.bytes += buf.byteLength;
          _packEmit();
        } catch (e) { failed = failed || e; }
      }
    };
    await Promise.all(Array.from({ length: Math.min(6, all.length) }, worker));
    if (failed) throw failed;

    const saved = _packStyle(style, packId, { maxzoom: vmax, attribution: tj.attribution });
    await _packTx("files", "readwrite", s => { s.put(new TextEncoder().encode(JSON.stringify(saved)).buffer, packId + "|style"); });
    let feed = null;
    try { feed = feedBuf ? JSON.parse(new TextDecoder().decode(feedBuf)) : null; } catch {}
    const prev = (await _packManifests()).find(m => m.fid === fid);
    const manifest = {
      fid, packId, name: cfg.name || fid, savedAt: Date.now(),
      bytes: job.bytes, files: files.length, tileVersion: (/\/([^/]+)\/\{z\}/.exec(tpl) || [])[1] || null,
      zoom: [PACK_Z_MIN, vmax], scheduleHash: (feed && feed.scheduleHash) || null,
      scheduleSource: (feed && feed.source) || null,
      appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : null,
      endMs: _packWindow(cfg).end,
    };
    await _packTx("packs", "readwrite", s => { s.put(manifest); });   // ← the pack now exists
    if (prev && prev.packId !== packId) await _packDropPrefix(prev.packId + "|");
    job.running = false;
    await _packsReconcile();
    _packEmit();
    return manifest;
  } catch (e) {
    job.running = false;
    job.error = (e && e.message) || "download failed";
    try { await _packDropPrefix(packId + "|"); } catch {}
    _packEmit();
    throw e;
  }
}

async function deleteFestivalPack(fid) {
  const m = (await _packManifests()).find(x => x.fid === fid);
  await _packTx("packs", "readwrite", s => { s.delete(fid); });
  if (m) await _packDropPrefix(m.packId + "|");
  if (_packJobs[fid]) delete _packJobs[fid];
  await _packsReconcile();
  _packEmit();
}

async function _packLiveHash(fid) {
  try {
    const r = await fetch(_packFeedUrl(fid), { cache: "no-store" });
    if (!r.ok) return null;
    return (await r.json()).scheduleHash || null;
  } catch { return null; }
}
// Plus: re-save packs whose published schedule moved, or that are a month old,
// at most every 12 h and only online. Sequential so it never competes with
// the map for the connection. A failed re-save leaves the saved copy.
async function _refreshPacksInBackground() {
  if (typeof _isPlusSub !== "function" || !_isPlusSub()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  try {
    if (Date.now() - (+localStorage.getItem(PACK_REFRESH_KEY) || 0) < 12 * 3600000) return;
    localStorage.setItem(PACK_REFRESH_KEY, String(Date.now()));
  } catch { return; }
  for (const m of Object.values(_packMirror())) {
    if (_packStatus(m) === "over") continue;
    const live = await _packLiveHash(m.fid);
    if ((live && live !== m.scheduleHash) || Date.now() - m.savedAt > PACK_STALE_MS) {
      try { await downloadFestivalPack(m.fid); } catch {}
    }
  }
}

function _packFmtBytes(b) {
  return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`;
}
function _packFmtWhen(ms) {
  try { return new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch { return ""; }
}

// The Offline map sheet, opened from the map's layers menu. Modeled on the
// offline-areas list in Google Maps: one row per festival, what is saved and
// when, one action per row. The active festival first, then upcoming ones by
// start; an ended festival shows only while its pack still takes space.
function OfflinePacksSheet({ onClose }) {
  useEscapeToClose(onClose);
  const [packs, setPacks] = React.useState(_packMirror);
  const [, tick] = React.useReducer(x => x + 1, 0);
  const [live, setLive] = React.useState({});
  const [plusOpen, setPlusOpen] = React.useState(false);
  const online = typeof navigator === "undefined" || navigator.onLine !== false;
  React.useEffect(() => {
    let alive = true;
    const f = () => { if (alive) { setPacks(_packMirror()); tick(); } };
    _packSubs.add(f);
    _packsReconcile().then(f, () => {});
    return () => { alive = false; _packSubs.delete(f); };
  }, []);
  const savedIds = Object.keys(packs).sort().join(",");
  React.useEffect(() => {
    if (!online || !savedIds) return;
    let alive = true;
    savedIds.split(",").forEach(fid => _packLiveHash(fid).then(h => { if (alive && h) setLive(l => ({ ...l, [fid]: h })); }));
    return () => { alive = false; };
  }, [savedIds, online]);

  const plus = typeof _isPlusSub === "function" && _isPlusSub();
  const now = Date.now();
  const activeId = FESTIVAL_CONFIG.id;
  const order = (a, b) => {
    if ((a.config.id === activeId) !== (b.config.id === activeId)) return a.config.id === activeId ? -1 : 1;
    const sa = _packWindow(a.config).start, sb = _packWindow(b.config).start;
    return sa === sb ? 0 : sa < sb ? -1 : 1;
  };
  const rows = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : [])
    .filter(e => e && e.config && _packBBox(e.config) && (packs[e.config.id] || _packWindow(e.config).end > now))
    .sort(order);
  const used = Object.values(packs).reduce((n, m) => n + (m.bytes || 0), 0);
  const save = fid => {
    if (!plus) { setPlusOpen(true); return; }
    downloadFestivalPack(fid).catch(() => {});
  };
  const del = fid => { deleteFestivalPack(fid).catch(() => {}); };
  const mono = { fontFamily: "'Geist Mono', monospace", letterSpacing: 1.2, fontWeight: 700 };
  const btn = (label, onClick, primary, disabled) => (
    <button key={label} onClick={onClick} disabled={disabled} style={{
      ...mono, fontSize: 10, minHeight: 36, padding: "0 13px", borderRadius: 999, flexShrink: 0,
      border: primary ? "none" : "1px solid var(--line-2)",
      background: primary ? "var(--ink)" : "transparent",
      color: primary ? "var(--paper)" : "var(--ink)",
      opacity: disabled ? 0.4 : 1, cursor: disabled ? "default" : "pointer",
    }}>{label}</button>
  );

  return ReactDOM.createPortal(
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 9000, background: "rgba(var(--shade-rgb),0.45)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div role="dialog" aria-modal="true" aria-label="Offline map" onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 480, maxHeight: "82vh", overflowY: "auto", boxSizing: "border-box",
        background: "var(--paper)", borderRadius: "18px 18px 0 0",
        padding: "16px 18px calc(18px + env(safe-area-inset-bottom))",
      }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...mono, fontSize: 9, color: "var(--ember-ink)" }}>OFFLINE MAP</div>
            <div style={{ fontFamily: "'Instrument Serif', serif", fontSize: 22, color: "var(--ink)", marginTop: 3 }}>
              Save a festival's street map
            </div>
            <div style={{ fontSize: 12, color: "var(--ink)", opacity: 0.62, marginTop: 4, lineHeight: 1.4 }}>
              The street map, its labels and the published schedule, kept on this phone for when there is no signal. Satellite still needs a connection.
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{
            width: 36, height: 36, borderRadius: 36, flexShrink: 0, cursor: "pointer",
            border: "1px solid var(--line-2)", background: "transparent", color: "var(--ink)", fontSize: 18,
          }}>×</button>
        </div>

        <div style={{ marginTop: 10 }}>
          {rows.map(e => {
            const c = e.config, m = packs[c.id], job = _packJobs[c.id];
            const status = _packStatus(m, { now, liveHash: live[c.id] });
            const what = e.available ? "Street map + schedule" : "Street map";
            let line, actions;
            if (job && job.running) {
              line = `Saving… ${job.total ? Math.round(job.done / job.total * 100) : 0}%`;
              actions = null;
            } else if (job && job.error) {
              line = m ? `Couldn't update (${job.error}). Your copy from ${_packFmtWhen(m.savedAt)} is unchanged.`
                       : `Couldn't save (${job.error}).`;
              actions = [btn("RETRY", () => save(c.id), true, !online), m && btn("DELETE", () => del(c.id), false)];
            } else if (status === "over") {
              line = `Festival over · ${_packFmtBytes(m.bytes)}`;
              actions = btn("DELETE", () => del(c.id), false);
            } else if (status === "stale") {
              line = `Schedule changed since ${_packFmtWhen(m.savedAt)}`;
              actions = [btn("UPDATE", () => save(c.id), true, !online), btn("DELETE", () => del(c.id), false)];
            } else if (status === "ready") {
              line = `Saved ${_packFmtWhen(m.savedAt)} · ${_packFmtBytes(m.bytes)}`;
              actions = btn("DELETE", () => del(c.id), false);
            } else {
              line = plus ? what : `${what} · Plursky+`;
              actions = btn("SAVE", () => save(c.id), true, !online);
            }
            const shown = job && job.running ? "saving" : job && job.error ? "error" : status;
            const pct = job && job.running && job.total ? job.done / job.total : null;
            return (
              <div key={c.id} data-pack-row={c.id} style={{ padding: "12px 0", borderTop: "1px solid var(--line)" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>
                      {c.shortName || c.name}
                      {c.id === activeId && <span style={{ ...mono, fontSize: 8, color: "var(--ember-ink)", marginLeft: 6 }}>ACTIVE</span>}
                    </div>
                    <div data-pack-status={shown} style={{ fontSize: 12, color: "var(--ink)", opacity: 0.62, marginTop: 2, lineHeight: 1.35, overflowWrap: "anywhere" }}>{line}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>{actions}</div>
                </div>
                {pct !== null && (
                  <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct * 100)}
                    style={{ height: 3, borderRadius: 3, background: "var(--line)", marginTop: 8, overflow: "hidden" }}>
                    <div style={{ width: `${pct * 100}%`, height: "100%", background: "var(--ember)" }}/>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ fontSize: 11, color: "var(--ink)", opacity: 0.55, marginTop: 8, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
          {Object.keys(packs).length ? `${Object.keys(packs).length} saved · ${_packFmtBytes(used)} on this phone` : "Nothing saved yet."}
          {!online && " You're offline, so saving waits for a connection."}
        </div>
      </div>
      {plusOpen && <PlusSheet feature="offline festival maps" onClose={() => setPlusOpen(false)} />}
    </div>,
    sheetHost()
  );
}

// Where the real basemap draws a point: its own raw GPS when it carries one
// (the live avatar, a meet pin dropped on the basemap, a crew friend sharing
// GPS), else its grid x/y through the affine. Raw GPS never needs the affine,
// so a festival with no registered art (III Points: mapMode "real", no
// gpsAnchors) still shows the user where they are. The demo avatar has no
// gps, so it keeps the grid path and is never presented as a real fix.
//
// A gps can arrive from another phone (a crew location, a rally), so it is
// range-checked, not just finite: MapLibre throws on |lat| > 90 or |lng| > 180,
// and one bad payload would take the whole map down for that crew.
function _validGps(g) {
  return !!g && Number.isFinite(g.lat) && Number.isFinite(g.lng)
    && Math.abs(g.lat) <= 90 && Math.abs(g.lng) <= 180;
}
// SPEC-178: your own tagged photos and videos, pinned at their capture GPS.
// Locked: no GPS = no pin. Never a stage position, a poster x/y, a jitter or
// any other estimate; an item without a valid fix is simply absent. Pure and
// on-device: the coordinates only ever reach MapLibre's in-memory source.
function _momentPinsFor(moments, festivalId) {
  const out = [];
  for (const m of moments || []) {
    if (!m || !m.id || !m.artistId) continue;
    if (festivalId && m.festivalId && m.festivalId !== festivalId) continue;
    const g = m.parsedGps;
    if (!_validGps(g) || (g.lat === 0 && g.lng === 0)) continue;
    const accM = photoFixAccM(m);
    out.push({
      id: m.id, lat: g.lat, lng: g.lng,
      accM, acc: photoFixAccClass(accM),
      kind: m.kind === "video" ? "video" : "photo",
    });
  }
  return out;
}
// GeoJSON for the clustered pin source. Properties carry the moment id, kind
// and accuracy class only; the tag is looked up on tap from the on-device store.
function _momentPinsGeoJson(pins) {
  return {
    type: "FeatureCollection",
    features: (pins || []).map(p => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: { id: p.id, kind: p.kind, acc: p.acc || "unknown" },
    })),
  };
}
// SPEC-192 ws1: each pin's capture accuracy as a true-metre circle on the
// ground (a polygon, so it scales with zoom like the map does), centred on
// that pin's own fix with its own recorded radius. A pin with no recorded
// accuracy gets none: no default ring. Own source, never clustered, so a
// ring always sits on its shot even while the pins are grouped.
const _ACC_RING_STEPS = 48;
function _momentAccRingsGeoJson(pins) {
  const R = 6371008.8, k = Math.PI / 180, features = [];
  for (const p of pins || []) {
    if (!(p && p.accM > 0) || p.acc === "unknown") continue;
    const dLat = p.accM / R / k, dLng = p.accM / (R * Math.cos(p.lat * k)) / k, ring = [];
    for (let i = 0; i <= _ACC_RING_STEPS; i++) {
      const a = (2 * Math.PI * (i % _ACC_RING_STEPS)) / _ACC_RING_STEPS;
      ring.push([p.lng + dLng * Math.cos(a), p.lat + dLat * Math.sin(a)]);
    }
    features.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [ring] }, properties: { id: p.id, acc: p.acc, accM: p.accM } });
  }
  return { type: "FeatureCollection", features };
}
const _NO_PINS = Object.freeze([]);
// The active festival's moments, flattened, from the on-device store.
function _mapMyMoments() {
  try {
    if (typeof _readMoments !== "function" || typeof _activeMoments !== "function") return [];
    const all = _activeMoments(_readMoments());
    const out = [];
    for (const n of Object.keys(all)) for (const m of (all[n] || [])) if (m) out.push(m);
    return out;
  } catch { return []; }
}
const MOMENT_PIN_SOURCE = "my-moments";
const MOMENT_PIN_CLUSTER = "my-moments-cluster";
const MOMENT_PIN_POINT = "my-moments-point";
const MOMENT_PIN_COUNT = "my-moments-count";
const MOMENT_ACC_SOURCE = "my-moments-acc";
const MOMENT_ACC_FILL = "my-moments-acc-fill";
const MOMENT_ACC_LINE = "my-moments-acc-line";
const MOMENT_ACC_LINE_COARSE = "my-moments-acc-line-coarse";
// Adds the clustered pin source + layers once per style. A tap NEVER moves the
// camera: easing to a cluster would fetch basemap tiles around where the photo
// was taken, and a tile URL is a location. A single pin opens its item; a
// cluster opens its items (up to 200, newest order is the caller's job).
// A white count on a transparent ground, 2x for crisp edges. Returns the
// ImageData MapLibre's addImage takes, or null where no canvas exists.
function _momentPinCountImage(label) {
  try {
    const text = String(label).slice(0, 5);
    const c = document.createElement("canvas");
    const w = 28 * 2 + text.length * 8 * 2, h = 28 * 2;
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = "#ffffff";
    g.font = "700 26px -apple-system, system-ui, 'Helvetica Neue', Arial, sans-serif";
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 1);
    return g.getImageData(0, 0, w, h);
  } catch { return null; }
}
function _addMomentPinLayers(map, pins, onTap) {
  // Accuracy rings first, so every pin layer draws on top of them. Precise
  // (within the tagger's trust line): solid. Coarse: dashed, fainter.
  if (!map.getSource(MOMENT_ACC_SOURCE)) {
    map.addSource(MOMENT_ACC_SOURCE, { type: "geojson", data: _momentAccRingsGeoJson(pins), maxzoom: 22 });
  }
  if (!map.getLayer(MOMENT_ACC_FILL)) {
    map.addLayer({
      id: MOMENT_ACC_FILL, type: "fill", source: MOMENT_ACC_SOURCE,
      paint: { "fill-color": "#e85d2e", "fill-opacity": ["match", ["get", "acc"], "precise", 0.16, 0.07] },
    });
  }
  if (!map.getLayer(MOMENT_ACC_LINE)) {
    map.addLayer({
      id: MOMENT_ACC_LINE, type: "line", source: MOMENT_ACC_SOURCE,
      filter: ["==", ["get", "acc"], "precise"],
      paint: { "line-color": "#e85d2e", "line-width": 1.5, "line-opacity": 0.85 },
    });
  }
  if (!map.getLayer(MOMENT_ACC_LINE_COARSE)) {
    map.addLayer({
      id: MOMENT_ACC_LINE_COARSE, type: "line", source: MOMENT_ACC_SOURCE,
      filter: ["==", ["get", "acc"], "coarse"],
      paint: { "line-color": "#e85d2e", "line-width": 1.5, "line-opacity": 0.7, "line-dasharray": [2, 2] },
    });
  }
  if (!map.getSource(MOMENT_PIN_SOURCE)) {
    map.addSource(MOMENT_PIN_SOURCE, {
      type: "geojson", data: _momentPinsGeoJson(pins),
      // A GeoJSON source tiles to z18 by default, and clusters only break
      // below the source's maxzoom: two shots metres apart then never split,
      // at any zoom (measured: still one cluster at z22). 22 = the map's max.
      maxzoom: 22, cluster: true, clusterRadius: 36, clusterMaxZoom: 21,
    });
  }
  if (!map.getLayer(MOMENT_PIN_CLUSTER)) {
    map.addLayer({
      id: MOMENT_PIN_CLUSTER, type: "circle", source: MOMENT_PIN_SOURCE,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#e85d2e",
        "circle-radius": ["step", ["get", "point_count"], 16, 10, 19, 50, 23],
        "circle-stroke-width": 2, "circle-stroke-color": "#ffffff",
      },
    });
  }
  if (!map.getLayer(MOMENT_PIN_POINT)) {
    map.addLayer({
      id: MOMENT_PIN_POINT, type: "circle", source: MOMENT_PIN_SOURCE,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": ["match", ["get", "kind"], "video", "#7c3aed", "#e85d2e"],
        "circle-radius": 9,
        // No recorded accuracy: a hollow-looking pin (dark ring, lighter fill),
        // so it never reads as a fix as good as a ringed one.
        "circle-opacity": ["match", ["get", "acc"], "unknown", 0.55, 1],
        "circle-stroke-width": 2, "circle-stroke-color": ["match", ["get", "acc"], "unknown", "#1f2937", "#ffffff"],
      },
    });
  }
  // The cluster's count, drawn as an image: the satellite style has no glyphs,
  // so a text layer would need a font from the network or render nothing
  // (measured: the live style carries no text-font). Icons are painted on a
  // canvas on demand (styleimagemissing) in the app's own font; no request.
  if (!map.getLayer(MOMENT_PIN_COUNT)) {
    map.addLayer({
      id: MOMENT_PIN_COUNT, type: "symbol", source: MOMENT_PIN_SOURCE,
      filter: ["has", "point_count"],
      layout: { "icon-image": ["concat", "plur-pin-n-", ["get", "point_count_abbreviated"]], "icon-allow-overlap": true, "icon-ignore-placement": true },
    });
  }
  if (!map.__plurPinImages) {
    map.__plurPinImages = true;
    map.on("styleimagemissing", (e) => {
      const id = e && e.id;
      if (typeof id !== "string" || id.indexOf("plur-pin-n-") !== 0 || map.hasImage(id)) return;
      const img = _momentPinCountImage(id.slice("plur-pin-n-".length));
      if (img) { try { map.addImage(id, img, { pixelRatio: 2 }); } catch {} }
    });
  }
  // Listeners live on the map, not the style, so they survive setStyle():
  // bind them once per map or a style swap would double every tap.
  if (map.__plurMomentTaps || typeof onTap !== "function") return;
  map.__plurMomentTaps = true;
  map.on("click", MOMENT_PIN_POINT, (e) => {
    const f = e.features && e.features[0];
    if (f && f.properties && f.properties.id) onTap([f.properties.id]);
  });
  map.on("click", MOMENT_PIN_CLUSTER, (e) => {
    const f = e.features && e.features[0];
    const src = map.getSource(MOMENT_PIN_SOURCE);
    if (!f || !src) return;
    Promise.resolve(src.getClusterLeaves(f.properties.cluster_id, 200, 0))
      .then((leaves) => { const ids = (leaves || []).map(l => l.properties && l.properties.id).filter(Boolean); if (ids.length) onTap(ids); })
      .catch(() => {});
  });
  for (const id of [MOMENT_PIN_POINT, MOMENT_PIN_CLUSTER]) {
    map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
    map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
  }
}
function _lngLatOf(p) {
  const g = p && p.gps;
  if (_validGps(g)) return { lat: g.lat, lng: g.lng };
  // x/y can come from another phone too (a rally): an absurd grid point would
  // project out of range on an affine festival. Fall back to the venue.
  const ll = mapToGps(p.x, p.y);
  return _validGps(ll) ? ll : { lat: FESTIVAL_CONFIG.gps.lat, lng: FESTIVAL_CONFIG.gps.lng };
}

// Inverse of gpsToMap. Given a 100-space (x, y) inside the LVMS infield,
// return (lat, lng). Same 3-point affine, solved in the other direction.
function mapToGps(x, y) {
  if (!MAP_AFFINE) return { lat: FESTIVAL_CONFIG.gps.lat, lng: FESTIVAL_CONFIG.gps.lng };
  const A = MAP_AFFINE.x;  // [ax, ay, cx]
  const B = MAP_AFFINE.y;  // [bx, by, cy]
  const det = A[0]*B[1] - A[1]*B[0];
  const lat = ( B[1]*(x - A[2]) - A[1]*(y - B[2])) / det;
  const lng = (-B[0]*(x - A[2]) + A[0]*(y - B[2])) / det;
  return { lat, lng };
}

// ── Official-map (poster) geo-anchoring ───────────────────────
// The stage x/y ARE measured against this poster (as of 2026-08-28 they are
// read straight off it), so the 0-100 grid and the artwork agree by
// construction. What does NOT follow — and what the previous version of this
// comment asserted — is that mapToGps() therefore "knows how to place it in
// the world". IT DOES NOT, for EDC.
//
// MEASURED 2026-08-28 against OSM's LVMS geometry (the joined oval ring comes
// to 2,480 m = 1.541 mi against the nominal 1.5-mile superspeedway, so the
// ground truth is sound):
//   * The poster is an ILLUSTRATION, not a survey. Best-fit similarity of its
//     oval onto the real one still leaves a 7.5% mean / 27.2% worst radial
//     residual (~29 m / ~104 m at the 382 m mean radius).
//   * At that best fit the grandstand the poster draws at the BOTTOM of the
//     oval lands on world bearing 52 deg, while the real grandstand (OSM
//     "Section 1".."Section 4") centres on bearing 351 deg — 61 deg, or 388 m,
//     apart. Two independent cues (oval shape/axis vs. a named landmark)
//     disagree irreconcilably, so no rotation registers the poster.
// Consequence: poster space and world space are DIFFERENT SPACES for EDC.
// Keep them decoupled. x/y answers "where on the art"; gpsAnchors answers
// "where on the planet", and the tagger reads anchors DIRECTLY (not via this
// affine) precisely so a bad affine cannot mis-tag a photo.
// v241: there is now a THIRD space. crowdAnchors answers "where does a person
// STAND to watch this stage", and the tagger, detectCurrentArtist and stage
// presence all read `resolvedStageAnchors()` (crowd where measured, poster
// otherwise) rather than gpsAnchors. The affine below deliberately still reads
// gpsAnchors: it registers ART, and feeding it crowd centroids would slide the
// blue dot 13-46 units on a 100-unit grid.
// Full write-up: ~/Plursky-private/EDC-MAP-REGISTRATION-2026-08-28.md
//
// The remaining subtlety here is HOW MUCH of the image the 0-100 box covers.
//
// TopDownMap draws it as <image x=0 y=0 width=100 height=100
// preserveAspectRatio="xMidYMid slice"> — "slice" means COVER: scale until the
// short edge fills, centre, crop the overflow. Three of the five assets are
// deliberately square (acl-park 1708², ef-forest 1200², lostlands 1400²) so
// cover is exact and the extent is the plain 0-100 box. Some are NOT:
// edc-map-2026.jpg is 1080×1350, 0.80 aspect, so the SVG crops 12.5% off the
// top AND bottom. (edco-tinker-2026.jpg was 960×1200 too, until the official
// 2026 plate, a 960² square, replaced it.)
//
// MapLibre's `image` source does no cropping — it stretches the WHOLE image
// into the quad it is given. Feeding it the plain 0-100 corners would squash
// EDC's poster by 25% vertically and slide every printed feature off the stage
// dots. So we return the extent the FULL image occupies in 0-100 space, which
// for a 0.8-aspect asset runs y = -12.5 .. 112.5. The cropped strips then sit
// outside the SVG's box but in the geographically correct place, which is
// strictly more map, correctly anchored.
function _officialMapExtent(natW, natH) {
  if (!natW || !natH) return { x0: 0, y0: 0, x1: 100, y1: 100 };
  const scale = Math.max(100 / natW, 100 / natH);   // "slice" == CSS cover
  const w = natW * scale, h = natH * scale;
  const x0 = (100 - w) / 2, y0 = (100 - h) / 2;
  return { x0, y0, x1: x0 + w, y1: y0 + h };
}

// Natural dimensions of a map asset, memoised per src. Measured at runtime
// rather than hardcoded so replacing a provisional poster with the official
// one (the flip-session ritual) needs no code change — drop the file in and
// the anchoring retunes itself.
//
// It also hands back the URL MapLibre should load. MapLibre decodes an image
// source with createImageBitmap, which cannot decode SVG: every SVG map
// (Summerfest, Lollapalooza, Outside Lands, Ultra, Gov Ball, Nocturnal) raised
// "The source image could not be decoded" and the error card covered the map.
// An <img> CAN load SVG, so an SVG is drawn once to a canvas (longest side
// _OFFICIAL_MAP_RASTER_PX, aspect kept, so the extent math is unchanged) and
// passed on as a PNG data URL. Raster assets pass through untouched.
const _OFFICIAL_MAP_RASTER_PX = 2048;
const _imgDimsCache = {};
function _officialMapDims(src) {
  if (_imgDimsCache[src]) return _imgDimsCache[src];
  _imgDimsCache[src] = new Promise((resolve) => {
    const im = new Image();
    im.onload  = () => {
      const w = im.naturalWidth, h = im.naturalHeight;
      if (!w || !h) { resolve(null); return; }
      if (!/\.svg(\?|#|$)/i.test(src)) { resolve({ w, h, url: src }); return; }
      try {
        const k = _OFFICIAL_MAP_RASTER_PX / Math.max(w, h);
        const c = document.createElement("canvas");
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        resolve({ w, h, url: c.toDataURL("image/png") });
      } catch { resolve(null); }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
  return _imgDimsCache[src];
}

// A fitted plate is already north-up, so its corners are its bounds.
function _geoPlateCorners(g) {
  const [w, s, e, n] = g.bounds;
  return [[w, n], [e, n], [e, s], [w, s]];
}

// Corner quad for a MapLibre `image` source: [TL, TR, BR, BL] as [lng, lat].
function _officialMapCorners(natW, natH) {
  const e = _officialMapExtent(natW, natH);
  const pt = (x, y) => { const { lat, lng } = mapToGps(x, y); return [lng, lat]; };
  return [pt(e.x0, e.y0), pt(e.x1, e.y0), pt(e.x1, e.y1), pt(e.x0, e.y1)];
}

// ─── RealMap ────────────────────────────────────────────────────
// MapLibre-based festival map. Real LVMS geography, native pinch-zoom
// and pan, tilted pitch for a 3D feel. Stage markers + avatar + route
// line are overlay layers projected from the existing 100-space x/y
// via mapToGps(). The default map since 2026-10-13 ("Real map" in More);
// when off, MapScreen falls back to the SVG TopDownMap.
function RealMap({
  avatar, stages, crewFriends = [], saved = [],
  showHeat = false, showLabels = false, officialMap = true,
  compass = false, compassHeading = 0,
  selected, meetMode = false, meetTarget, onPickStage, onMapClick,
  onFatal, amenities = [], showAmenities = false, amenityFilter = null,
  controlRef, onViewChange, photoPins = _NO_PINS, onPhotoPin,
}) {
  const containerRef = React.useRef(null);
  const mapRef = React.useRef(null);
  const stageMarkersRef = React.useRef({});
  const avatarMarkerRef = React.useRef(null);
  // The latest avatar, for the one-shot "load" handler below: it closes over
  // the FIRST render's avatar (the demo position), so a fix that arrived
  // before the map loaded was drawn at the stale spot until the next fix.
  const avatarRef = React.useRef(avatar);
  avatarRef.current = avatar;
  const meetMarkerRef = React.useRef(null);
  const savedStarMarkersRef = React.useRef({});
  const friendMarkersRef = React.useRef({}); // id -> { marker, lastSig }
  const landmarkElsRef = React.useRef([]);  // landmark label elements, toggled by showLabels
  const officialMapDimsRef = React.useRef(null); // natural {w,h} of the poster asset
  // Latched when the overlay fails to load: every styledata re-runs the layer
  // setup, which re-added the failed image at once (#313 review), so a broken
  // overlay retried on every style event. Once failed, it stays off this mount.
  const officialMapFailedRef = React.useRef(false);
  const amenityElsRef = React.useRef([]);   // [{ el, type }] amenity dots
  const amenityViewRef = React.useRef({ show: showAmenities, filter: amenityFilter });
  const onViewChangeRef = React.useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  const selectedRef = React.useRef(selected);
  selectedRef.current = selected;
  const homeRef = React.useRef(null);        // the opening camera; Reset returns here
  const declutterRef = React.useRef(null);   // re-runs the stage-pill collision pass
  const styleSwitchRef = React.useRef(null);
  const officialMapRef = React.useRef(officialMap);
  const showLabelsRef = React.useRef(showLabels);
  const onPickStageRef = React.useRef(onPickStage);
  const onMapClickRef = React.useRef(onMapClick);
  const photoPinsRef = React.useRef(photoPins);
  const onPhotoPinRef = React.useRef(onPhotoPin);
  const meetModeRef = React.useRef(meetMode);
  const [loaded, setLoaded] = React.useState(false);
  const [err, setErr] = React.useState(null);
  // Bumped by RETRY: the init effect keys on it, so a retry really re-runs the
  // library load and map setup (it used to clear the card and leave a blank map).
  const [attempt, setAttempt] = React.useState(0);
  // Fatal-fallback wiring (2026-08-22): one-shot; MapScreen flips back to the
  // SVG TopDownMap and clears the BETA flag so a bad network/failing tiles
  // can never trap the map again at festival time.
  const fatalRef = React.useRef(false);
  const loadedRef = React.useRef(false);
  const tileErrRef = React.useRef(0);
  const _fatalNow = React.useCallback((why) => {
    if (fatalRef.current) return; fatalRef.current = true;
    console.warn("[plursky-map] fatal — falling back to SVG map:", why);
    // A mapMode:"real" festival has no SVG map to fall back to, so every fatal
    // path (offline at mount, boot timeout, library or tiles failing) keeps the
    // error card + RETRY on screen. Offline-at-mount and the timeout set no
    // card before, which left a page with no map surface at all (M1).
    if (FESTIVAL_CONFIG.mapMode === "real") setErr(prev => prev || (typeof why === "string" ? why : "Map unavailable"));
    try { onFatal?.(typeof why === "string" ? why : null); } catch {}
  }, [onFatal]);
  // Pack mode: the map draws from this festival's saved offline pack. Entered
  // at mount when offline, or when the network fails mid-boot (a festival's
  // one bar of LTE reports onLine=true and then times out) — once per mount.
  // If the pack cannot render either, the normal fallback runs.
  const [packMode, setPackMode] = React.useState(false);
  const packModeRef = React.useRef(false);
  const _fatal = React.useCallback((why) => {
    if (fatalRef.current) return;
    if (mapRef.current && !packModeRef.current && _packMirror()[FESTIVAL_CONFIG.id]) {
      packModeRef.current = true; setPackMode(true);
      tileErrRef.current = 0; setErr(null);
      _packStyleFor(FESTIVAL_CONFIG.id).then(st => {
        if (!st || !mapRef.current) { _fatalNow(why); return; }
        mapRef.current.setStyle(st);
        setTimeout(() => { if (!loadedRef.current) _fatalNow(why); }, 8000);
      }, () => _fatalNow(why));
      return;
    }
    // One bar of signal that never delivers a tile: draw the grounds instead.
    const ground = mapRef.current && !packModeRef.current && FESTIVAL_CONFIG.mapMode === "real" ? _groundStyle() : null;
    if (ground) {
      packModeRef.current = "ground"; setPackMode("ground");
      tileErrRef.current = 0; setErr(null);
      mapRef.current.setStyle(ground);
      setTimeout(() => { if (!loadedRef.current) _fatalNow(why); }, 8000);
      return;
    }
    _fatalNow(why);
  }, [_fatalNow]);
  // Signal is back: swap the bare grounds for the streets.
  React.useEffect(() => {
    if (packMode !== "ground") return;
    const back = () => {
      packModeRef.current = false; setPackMode(false);
      setErr(null); fatalRef.current = false; loadedRef.current = false; tileErrRef.current = 0;
      setAttempt(a => a + 1);
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [packMode]);
  const [styleKey, setStyleKey] = React.useState(() => {
    try { return localStorage.getItem("plursky_real_map_style") || "satellite"; } catch { return "satellite"; }
  });
  const styleKeyRef = React.useRef(styleKey), shownStyleRef = React.useRef(null);
  styleKeyRef.current = styleKey;

  // Read through a ref so the map-init effect (which runs once) always sees
  // the CURRENT toggle state without listing showLabels as a dependency and
  // tearing the whole map down on every toggle.
  const _applyLandmarkVisibility = React.useCallback(() => {
    const vis = showLabelsRef.current ? "" : "none";
    landmarkElsRef.current.forEach((el) => { el.style.display = vis; });
  }, []);
  React.useEffect(() => {
    showLabelsRef.current = showLabels;
    _applyLandmarkVisibility();
  }, [showLabels, _applyLandmarkVisibility]);

  // Official-map toggle. Visibility rather than add/remove: re-adding the
  // layer would re-download the asset and re-race the beforeId placement.
  React.useEffect(() => {
    officialMapRef.current = officialMap;
    const map = mapRef.current;
    if (!map || !map.getLayer?.("official-map")) return;
    try {
      map.setLayoutProperty("official-map", "visibility", officialMap ? "visible" : "none");
    } catch {}
  }, [officialMap]);

  // Water / Medical / amenity dots: shown the same way the drawn map shows
  // them (chip, key or search), never in meet mode. DOM markers, so they
  // survive setStyle and take the palette's CSS variables directly.
  const _applyAmenityVisibility = React.useCallback(() => {
    const { show, filter, meet } = amenityViewRef.current;
    amenityElsRef.current.forEach(({ el, type }) => {
      el.style.display = show && !meet && (!filter || type === filter) ? "" : "none";
    });
  }, []);
  React.useEffect(() => {
    amenityViewRef.current = { show: showAmenities, filter: amenityFilter, meet: meetMode };
    _applyAmenityVisibility();
    declutterRef.current?.();   // a Water/Medical chip clears the stage names
  }, [showAmenities, amenityFilter, meetMode, _applyAmenityVisibility]);

  React.useEffect(() => { onPickStageRef.current = onPickStage; }, [onPickStage]);
  React.useEffect(() => { onPhotoPinRef.current = onPhotoPin; }, [onPhotoPin]);
  // New pins → setData on the existing source. Never moves the camera.
  React.useEffect(() => {
    photoPinsRef.current = photoPins;
    const src = mapRef.current && mapRef.current.getSource(MOMENT_PIN_SOURCE);
    if (src) { try { src.setData(_momentPinsGeoJson(photoPins)); } catch {} }
    const acc = mapRef.current && mapRef.current.getSource(MOMENT_ACC_SOURCE);
    if (acc) { try { acc.setData(_momentAccRingsGeoJson(photoPins)); } catch {} }
  }, [photoPins]);
  React.useEffect(() => { onMapClickRef.current  = onMapClick;  }, [onMapClick]);
  React.useEffect(() => { meetModeRef.current    = meetMode;    }, [meetMode]);

  // Init MapLibre once on mount
  React.useEffect(() => {
    _ensureRealMapStyles();
    let cancelled = false;
    // Guards (2026-08-22): at a festival the network can be dead — don't strand
    // the user on a map that needs remote tiles. Bail to the SVG map fast.
    // A saved offline pack for this festival is the exception: open on it.
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    const saved = !!_packMirror()[FESTIVAL_CONFIG.id];
    // A mapMode:"real" festival has no drawn map to fall back to, so offline
    // it draws its grounds (and its own art, where that is fitted) instead.
    const ground = offline && !saved && FESTIVAL_CONFIG.mapMode === "real" ? _groundStyle() : null;
    if (offline && !saved && !ground) {
      console.warn("[plursky-map] offline at mount — skipping RealMap");
      _fatal("No network connection");
      return () => {};
    }
    if (offline) { packModeRef.current = ground ? "ground" : true; setPackMode(packModeRef.current); }
    const bootTimer = setTimeout(() => {
      if (!loadedRef.current && !fatalRef.current) _fatal("Real map timed out");
    }, 12000);
    // `load` waits for every source needed by the current viewport. A slow or
    // missing peripheral tile can hold it past 12s even after the basemap is
    // visibly useful. Treat the first rendered tile/source payload as ready,
    // and keep load/idle as the definitive fallbacks.
    const markMapUsable = () => {
      if (cancelled || loadedRef.current) return;
      loadedRef.current = true;
      clearTimeout(bootTimer);
      setLoaded(true);
      // Test hook (scripts/e2e-real-map-raw-gps.mjs reads marker positions
      // back through map.unproject); same pattern as __plurskyPackHits.
      try { window.__plurskyRealMap = mapRef.current; } catch {}
    };
    _mapLog("[plursky-map] RealMap useEffect — calling _loadMapLibre()");
    _loadMapLibre().then(async (maplibregl) => {
      _mapLog("[plursky-map] _loadMapLibre resolved — MapLibre loaded");
      _ensurePackProtocol(maplibregl);
      const packStyle = packModeRef.current === "ground" ? _groundStyle()
        : packModeRef.current ? await _packStyleFor(FESTIVAL_CONFIG.id).catch(() => null) : null;
      if (cancelled || !containerRef.current) {
        console.warn("[plursky-map] aborted post-load: cancelled=" + cancelled + " hasContainer=" + !!containerRef.current);
        return;
      }
      if (packModeRef.current && !packStyle) { _fatalNow("No network connection"); return; }
      const center = FESTIVAL_CONFIG.gps;
      // The style picked by now, which may not be the one it mounted with.
      const initialStyle = REAL_MAP_STYLES[styleKeyRef.current] || REAL_MAP_STYLES.stylized;
      shownStyleRef.current = styleKeyRef.current;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: packStyle || initialStyle.style || initialStyle.url,
        center: [center.lng, center.lat],
        // Tight default zoom — the festival fills the view by default
        // (Snapchat-style "this map is for the fairgrounds, not Vegas").
        // setMaxBounds below pins panning to ±400m of the festival.
        zoom: 16.2,
        // A real 3D view by default: at 55° the extruded buildings (Stylized
        // style) and each stage's iconic shape (lotus, pyramid, dome,
        // gear, etc.) read as solid structures, with the name pill floating
        // above. MapLibre's default maxPitch is 60; a selected stage flies
        // in at 58.
        pitch: 55,
        bearing: 0,
        attributionControl: false,
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");
      mapRef.current = map;
      map.on("sourcedata", (e) => {
        if (e?.dataType === "source" && e?.tile) markMapUsable();
      });
      map.once("idle", markMapUsable);

      // Flexible polygon generator around (lat,lng) with optional
      // alternating inner/outer radii (for star/flower/gear shapes) and
      // non-uniform XY scaling (for rectangles + ovals). Equirectangular
      // at local lat for longitude correction — accurate at festival scale.
      const _shapePolygon = (lat, lng, opts) => {
        const EARTH = 6378137;
        const out = [];
        const lngScale = 1 / Math.cos((lat * Math.PI) / 180);
        const rot = ((opts.rot || 0) * Math.PI) / 180;
        const ax = (opts.aspect && opts.aspect[0]) || 1;
        const ay = (opts.aspect && opts.aspect[1]) || 1;
        const innerMult = opts.altInner;     // alternate inner-radius for star/gear/petal shapes
        for (let i = 0; i <= opts.sides; i++) {
          const a = (i / opts.sides) * 2 * Math.PI + rot;
          const r = (innerMult != null && i % 2 === 1) ? opts.radius * innerMult : opts.radius;
          const dx = r * Math.cos(a) * ax;
          const dy = r * Math.sin(a) * ay;
          const dLat = (dy / EARTH) * (180 / Math.PI);
          const dLng = (dx / EARTH) * (180 / Math.PI) * lngScale;
          out.push([lng + dLng, lat + dLat]);
        }
        return [out];
      };

      // Per-stage silhouette tuned to match Plursky's StageIcon SVG art
      // (each stage's iconic shape on the SVG TopDownMap) — lotus for
      // Kinetic, pyramid for Quantum, dome for Bionic, 6-petal bloom for
      // Stereo, sunburst for Cosmic, hex grid for Neon, industrial gear
      // for Wasteland, diamond speaker for Bass Pod, hangar rectangle
      // for Circuit. Heights are exaggerated for visual impact at the
      // festival's zoom range; mainstage Kinetic dwarfs side stages.
      // Sub-landmark labels — named places printed on the official patron
      // map (walkways + districts + standalone art), projected into GPS and
      // rendered as DOM markers below.
      //
      // Was a hardcoded EDC list here AND a second copy in TopDownMap. Both
      // are now FESTIVAL_CONFIG.landmarks, so ACL no longer gets "KINETIC
      // TRAIL" drawn across Zilker Park. A festival with no landmarks key
      // renders none, which is the correct empty state rather than a bug.
      // Landmark x/y are poster positions too, so they need the same checked
      // placement stage pins do (REAL_MAP_PLACES_CHECKED).
      const SUB_LANDMARKS = REAL_MAP_PLACES_CHECKED ? (FESTIVAL_CONFIG.landmarks || []) : [];

      // Stage heights tuned for Snapchat-style isometric overlay — building
      // scale (12-32m), NOT the prior 80-220m skyscrapers. At the 55°
      // default pitch these read as distinctive stylized buildings beside
      // the real extruded ones, without blocking the stages behind them.
      const STAGE_3D_DESIGN = {
        kinetic: { sides: 16, radius: 40, height: 32, rot:  0, altInner: 0.42 }, // 8-petal lotus, mainstage
        quantum: { sides:  3, radius: 30, height: 22, rot: 30 },                  // trance pyramid
        bionic:  { sides: 24, radius: 24, height: 16, rot:  0 },                  // jungle dome
        stereo:  { sides: 12, radius: 22, height: 14, rot: 15, altInner: 0.55 }, // 6-petal bloom
        cosmic:  { sides: 12, radius: 28, height: 18, rot:  0, altInner: 0.62 }, // sun + rays
        neon:    { sides:  6, radius: 26, height: 16, rot:  0 },                  // hexagon
        waste:   { sides: 16, radius: 24, height: 18, rot:  0, altInner: 0.62 }, // 8-point gear
        basspod: { sides:  4, radius: 22, height: 16, rot: 45 },                  // diamond speaker
        circuit: { sides:  4, radius: 30, height: 22, rot:  0, aspect: [1.4, 0.9] }, // hangar
      };
      const _designFor = (id) => STAGE_3D_DESIGN[id] || { sides: 24, radius: 22, height: 16, rot: 0 };

      // Per-stage 3D pillar geometry. Selected stage gets +60% height,
      // +20% footprint, and higher opacity for the Pokémon-Go-gym "you
      // tapped this one" pop.
      // Multi-tier stage geometry — each stage stacks TWO extrusions:
      // a wider, shorter BASE (the platform) + the main shape on top
      // (the stage proper). Gives the pillars architectural depth
      // instead of looking like a single solid cylinder.
      //
      // tier="base" → 1.45× radius, 30% height, fill-extrusion-base 0
      // tier="main" → 1.0× radius, full height, fill-extrusion-base = base height
      const stagesExtrusionData = (selectedId) => {
        const feats = [];
        stages.forEach((s) => {
          const { lat, lng } = mapToGps(s.x, s.y);
          const d   = _designFor(s.id);
          const sel = s.id === selectedId;
          const r   = d.radius * (sel ? 1.2 : 1.0);
          const h   = d.height * (sel ? 1.6 : 1.0);
          const baseH = Math.max(8, h * 0.18);
          // BASE platform — wider, octagonal regardless of stage shape, dim
          feats.push({
            type: "Feature",
            properties: {
              id: s.id, tier: "base", color: s.color,
              height: baseH, base: 0,
              opacity: sel ? 0.5 : 0.42,
            },
            geometry: {
              type: "Polygon",
              coordinates: _shapePolygon(lat, lng, {
                sides: 8, radius: r * 1.45, rot: 22.5,
              }),
            },
          });
          // MAIN stage shape — sits on top of the base
          feats.push({
            type: "Feature",
            properties: {
              id: s.id, tier: "main", color: s.color,
              height: h, base: baseH,
              opacity: sel ? 0.95 : 0.85,
            },
            geometry: {
              type: "Polygon",
              coordinates: _shapePolygon(lat, lng, {
                sides: d.sides, radius: r, rot: d.rot,
                altInner: d.altInner, aspect: d.aspect,
              }),
            },
          });
        });
        return { type: "FeatureCollection", features: feats };
      };

      // LVMS grandstand — the actual oval structure around the speedway,
      // extruded as a faux 3D backdrop. Built once on map load, never
      // changes. Sits BELOW the festival clip mask hole (LVMS infield),
      // surrounded by horizon-purple, so when zoomed out users see a
      // recognizable racetrack silhouette around the festival footprint.
      const grandstandFeature = () => {
        if (!FESTIVAL_CONFIG.venue?.ovalBounds) return null;
        const b = FESTIVAL_CONFIG.venue.ovalBounds;
        // Outer ring (the grandstand outline) + inner ring (the infield)
        // = a "donut" extrusion that traces the speedway grandstand.
        // Slightly oversized vs the paved track for visual weight.
        const inset = 0.0008;
        return {
          type: "Feature",
          properties: { color: "var(--signal-ink)", height: 22 },
          geometry: {
            type: "Polygon",
            coordinates: [
              [[b.west - inset, b.north + inset], [b.east + inset, b.north + inset],
               [b.east + inset, b.south - inset], [b.west - inset, b.south - inset],
               [b.west - inset, b.north + inset]],
              [[b.west, b.north], [b.east, b.north],
               [b.east, b.south], [b.west, b.south],
               [b.west, b.north]],
            ],
          },
        };
      };

      // Repaint relevant basemap layers (water, roads, buildings, landuse,
      // labels) in Plursky's palette. Iterates once per styledata event so
      // it survives setStyle. Uses heuristics on layer IDs since
      // OpenFreeMap Liberty's exact IDs aren't documented. Skipped on
      // raster styles (no vector layers to repaint).
      const applyPlurskyPalette = () => {
        try {
          const layers = map.getStyle().layers || [];
          // One quiet night palette in the app's own greens: ground, water,
          // buildings and roads step up in lightness only, so the venue, the
          // stages and you are the one bright thing on the map. (Roads used to
          // be orange and red, and the streets outshone the festival.)
          const NIGHT = { ground: "#121A1B", water: "#16303A", park: "#16231F", building: "#26393A", major: "#50696B", mid: "#3B4F51", minor: "#2A3A3C", text: "#A9BBBA" };
          const set = (id, k, v) => { try { map.setPaintProperty(id, k, v); } catch {} };
          layers.forEach((lyr) => {
            const id = lyr.id || "";
            if (lyr.type === "background") set(id, "background-color", NIGHT.ground);
            if (/water|river|ocean|lake/i.test(id) && lyr.type === "fill") set(id, "fill-color", NIGHT.water);
            if (/(park|landuse|landcover|natural|grass|wood|forest)/i.test(id) && lyr.type === "fill") {
              set(id, "fill-color", NIGHT.park);
              set(id, "fill-opacity", 0.6);
            }
            // 3D buildings: SHOWN (Jake, 2026-09-11: "unhide the building-3d
            // layer"), so the venue has real massing.
            if (lyr.type === "fill-extrusion" && /building/i.test(id)) {
              try { map.setLayoutProperty(id, "visibility", "visible"); } catch {}
              set(id, "fill-extrusion-color", NIGHT.building);
              set(id, "fill-extrusion-opacity", 0.8);
            }
            // Flat building footprints and parking stay hidden: under the
            // extrusions they only double-draw.
            else if (/(building|parking|housenum)/i.test(id) && lyr.type === "fill") {
              try { map.setLayoutProperty(id, "visibility", "none"); } catch {}
            }
            if (lyr.type === "line" && /road|highway|street|motorway|primary|secondary|tertiary|service|bridge|tunnel|path/i.test(id)) {
              // Rail ties and footpaths draw as dashes that read as noise here.
              if (/rail|path|pedestrian/i.test(id)) { try { map.setLayoutProperty(id, "visibility", "none"); } catch {} return; }
              const c = /casing/i.test(id) ? NIGHT.ground : /motorway|primary|trunk/.test(id) ? NIGHT.major : /secondary|tertiary/.test(id) ? NIGHT.mid : NIGHT.minor;
              set(id, "line-color", c);
            }
            if (lyr.type === "symbol") {
              set(id, "text-color", NIGHT.text);
              set(id, "text-halo-color", NIGHT.ground);
              set(id, "text-halo-width", 1.4);
            }
          });
        } catch {}
      };

      // GeoJSON Polygon with a huge outer ring + a hole at the LVMS festival
      // footprint. Painted opaque on top of the basemap, this "removes
      // everything that isn't EDC" — Vegas Boulevard, surrounding parking
      // lots, casinos, the airport, etc. all get masked. The festival
      // footprint shows through the hole.
      const edcClipFeature = () => {
        if (!FESTIVAL_CONFIG.venue?.festivalBounds) return null;
        const b = FESTIVAL_CONFIG.venue.festivalBounds;
        return {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [
              // Outer ring (CCW per MapLibre convention for outer)
              [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]],
              // Inner ring (CW) — the LVMS festival footprint
              [
                [b.west, b.north], [b.east, b.north],
                [b.east, b.south], [b.west, b.south],
                [b.west, b.north],
              ],
            ],
          },
        };
      };
      // Polygon of *just* the festival footprint, used as a `within` filter
      // to constrain the 3D building extrusion layer.
      // `venue.footprint` is a SURVEYED ring ([lat,lng] pairs, OSM);
      // `venue.festivalBounds` is a hand-drawn N/S/E/W box. Prefer the survey
      // when a festival has one — it is the real outline rather than the box
      // that contains it, and for a venue like Mana Wynwood (a building on a
      // street grid) the difference is the whole point of drawing it at all.
      const _footprintRing = () => {
        const fp = FESTIVAL_CONFIG.venue?.footprint;
        if (!fp?.length || fp.length < 3) return null;
        const ring = fp.map(([lat, lng]) => [lng, lat]);   // GeoJSON is lng,lat
        const [f0, fN] = [ring[0], ring[ring.length - 1]];
        if (f0[0] !== fN[0] || f0[1] !== fN[1]) ring.push([f0[0], f0[1]]);
        return ring;
      };
      const _boundsRing = () => {
        const b = FESTIVAL_CONFIG.venue?.festivalBounds;
        if (!b) return null;
        return [
          [b.west, b.north], [b.east, b.north],
          [b.east, b.south], [b.west, b.south],
          [b.west, b.north],
        ];
      };
      const festivalFootprint = () => {
        const ring = _footprintRing() || _boundsRing();
        if (!ring) return null;
        return { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] } };
      };

      // Style-dependent layers (clip mask, EDC poster, 3D buildings, route)
      // get torn down on setStyle(), so we re-add them every time a new
      // style finishes loading. Clip first → poster on top → 3D buildings
      // extrude from poster → route line → DOM markers.
      // Helper — wrap layer setup so one broken layer doesn't abort the rest.
      // Errors get logged with the layer id so Jake can screenshot the console
      // and we can diagnose remotely without browser access.
      const _safeLayer = (id, fn) => {
        try { fn(); }
        catch (e) { console.error(`[plursky-map] layer "${id}" failed:`, e); }
      };

      const setupOverlayLayers = () => {
        _mapLog("[plursky-map] setupOverlayLayers START — stages count:", stages?.length || 0);
        if (stages && stages.length) {
          const s0 = stages[0];
          const ll = mapToGps(s0.x, s0.y);
          _mapLog(`[plursky-map] stage[0] = id:${s0.id} svg(${s0.x},${s0.y}) → lat:${ll?.lat?.toFixed(5)} lng:${ll?.lng?.toFixed(5)}`);
        }

        // Repaint basemap into Plursky palette + hide buildings/parking.
        applyPlurskyPalette();

        // Outside-festival clip mask — covers everything outside the
        // festival footprint with Plursky paper, so only the speedway
        // grounds show through. Restored after the Cramer fix; the polygon
        // hole now lines up with the actual festival GPS.
        _safeLayer("outside-mask", () => {
          // The mask dims everything outside the grounds so the festival is
          // the only thing you read. That is right at EDC, where outside the
          // speedway is empty desert and parking — nothing you need.
          //
          // A mapMode:"real" festival masks too, but only around a SURVEYED
          // footprint (venue.footprint, an OSM ring): Jake, 2026-11-10, "should
          // just have the venue on the map not anything else". An estimated
          // bounds box is not the venue's shape, so it never masks a real map.
          // Nor does a footprint that is only a building on the grounds (Portola's
          // cargo shed, with the pier apron outside it): a real map masks only
          // where the data says venue.footprintIsGrounds.
          if (FESTIVAL_CONFIG.mapMode === "real" && !(_footprintRing() && FESTIVAL_CONFIG.venue?.footprintIsGrounds === true)) return;
          const _hole = _footprintRing() || _boundsRing();
          if (!_hole) return;
          const _maskFeature = () => {
            // Centre the big outer square on the hole's own extent, so this
            // works for a surveyed ring exactly as it did for a bounds box.
            const xs = _hole.map(p => p[0]), ys = _hole.map(p => p[1]);
            const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            const big = 0.02; // ~2km half-edge — covers visible viewport at zoom 16
            return {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [
                  // Outer ring CCW
                  [
                    [cx - big, cy - big], [cx + big, cy - big],
                    [cx + big, cy + big], [cx - big, cy + big],
                    [cx - big, cy - big],
                  ],
                  // Inner ring CW — festival "window"
                  _hole,
                ],
              },
            };
          };
          if (!map.getSource("outside-mask")) {
            map.addSource("outside-mask", { type: "geojson", data: _maskFeature() });
          }
          if (!map.getLayer("outside-mask")) {
            map.addLayer({
              id: "outside-mask",
              type: "fill",
              source: "outside-mask",
              paint: {
                "fill-color":   "#121A1B",  // the night map's own ground
                "fill-opacity": 0.97,
                "fill-antialias": true,
              },
            });
          }
        });

        // Festival floor — warm Plursky tint over the festival rectangle.
        _safeLayer("festival-floor", () => {
          const fp = festivalFootprint();
          if (!fp) return;
          if (!map.getSource("festival-floor")) {
            map.addSource("festival-floor", {
              type: "geojson",
              data: fp,
            });
          }
          if (!map.getLayer("festival-floor")) {
            map.addLayer({
              id: "festival-floor",
              type: "fill",
              source: "festival-floor",
              paint: {
                "fill-color":   "#1a1030",
                "fill-opacity": 0.30,
                "fill-antialias": true,
              },
            });
          }
        });

        // With no stage to pin, the venue itself is what this map is for: its
        // surveyed outline (venue.footprint, never the estimated box) lit in
        // the accent, over streets or satellite.
        _safeLayer("venue-line", () => {
          const ring = !stages.length && _footprintRing();
          if (!ring) return;
          if (!map.getSource("venue-line")) map.addSource("venue-line", { type: "geojson", data: { type: "Feature", geometry: { type: "Polygon", coordinates: [ring] } } });
          if (!map.getLayer("venue-fill")) map.addLayer({ id: "venue-fill", type: "fill", source: "venue-line", paint: { "fill-color": VENUE_GLOW, "fill-opacity": 0.14 } });
          if (!map.getLayer("venue-glow")) map.addLayer({ id: "venue-glow", type: "line", source: "venue-line", layout: { "line-join": "round" }, paint: { "line-color": VENUE_GLOW, "line-width": 14, "line-blur": 12, "line-opacity": 0.55 } });
          if (!map.getLayer("venue-line")) map.addLayer({ id: "venue-line", type: "line", source: "venue-line", layout: { "line-join": "round" }, paint: { "line-color": VENUE_GLOW, "line-width": 2.5 } });
        });

        // Plursky-native stage zone glows — colored ground patches in each
        // stage's color. Painted-ground wayfinding (Snapchat Map's POI
        // zones). 70m radius keeps zones distinct on tight clusters; at
        // 90m adjacent stages' zones overlapped + color-mixed into muddy
        // intermediates.
        const stageZonesData = () => ({
          type: "FeatureCollection",
          features: stages.map((s) => {
            const { lat, lng } = mapToGps(s.x, s.y);
            return {
              type: "Feature",
              properties: { id: s.id, color: s.color },
              geometry: {
                type: "Polygon",
                coordinates: _shapePolygon(lat, lng, { sides: 36, radius: 70 }),
              },
            };
          }),
        });
        // Official patron map — the printed festival map, geo-anchored over the
        // real basemap. This is the layer the render-order comment above has
        // described since the RealMap landed ("clip first -> poster on top");
        // it was never actually built, so the real map showed satellite
        // imagery with dots on it and none of the festival's own cartography.
        //
        // Placed with an explicit beforeId rather than by call order: the
        // natural image dimensions arrive asynchronously, so this can be
        // re-invoked AFTER stage-zones/plaza/route already exist. Appending
        // would then draw the poster over the stage dots, routes and presence
        // dots — the exact inversion the work order rules out.
        const _addOfficialMap = () => {
          // NOTE: deliberately NOT gated on officialMapRef.current. Skipping
          // creation while the toggle is off would leave the visibility effect
          // below with no layer to turn back ON, making the toggle one-way.
          // Build it always; set initial visibility from the toggle.
          if (!ART_GEOREF && (FESTIVAL_CONFIG.mapStyle !== "image-overlay" || !FESTIVAL_CONFIG.mapImage)) return;
          // Fitted art places itself; otherwise no anchors -> no defensible placement.
          if (!MAP_AFFINE && !ART_GEOREF) return;
          if (officialMapFailedRef.current) return;   // failed once: stays off
          const dims = officialMapDimsRef.current;
          if (!dims) return;         // still loading; the .then() below re-runs us
          const src = dims.url || OFFICIAL_MAP_SRC;
          const coordinates = ART_GEOREF ? _geoPlateCorners(ART_GEOREF) : _officialMapCorners(dims.w, dims.h);
          if (!map.getSource("official-map")) {
            map.addSource("official-map", { type: "image", url: src, coordinates });
          } else {
            // Style swaps preserve nothing, but a re-run on an existing source
            // should still retune if the affine changed under us.
            try { map.getSource("official-map").setCoordinates(coordinates); } catch {}
          }
          if (!map.getLayer("official-map")) {
            const below = ["stage-zones", "plaza", "route-line", "stages-3d"]
              .find(id => map.getLayer(id));
            map.addLayer({
              id: "official-map",
              type: "raster",
              source: "official-map",
              layout: { visibility: officialMapRef.current ? "visible" : "none" },
              paint: {
                // Checked art: park maps are clean line art and read best
                // near-opaque; poster-style ones (EDC) are dense and busy, so
                // they sit back far enough for the basemap and the dots to stay
                // legible. Unchecked art is faded whatever its style — it is
                // not to scale, and the ground under it is the truth (POSTER_TIER).
                "raster-opacity": POSTER_TIER === "checked"
                  ? (FESTIVAL_CONFIG.mapTheme === "park" ? 0.92 : 0.78)
                  : POSTER_TIER === "fitted" ? POSTER_OPACITY_FITTED : POSTER_OPACITY_UNCHECKED,
                "raster-fade-duration": 0,
                "raster-resampling": "linear",
              },
            }, below);
            _mapLog("[plursky-map] official-map added", src, dims.w + "x" + dims.h,
                    below ? "below " + below : "(top — no overlay layers yet)");
          }
        };
        _safeLayer("official-map", _addOfficialMap);
        if (!officialMapDimsRef.current && (FESTIVAL_CONFIG.mapImage || ART_GEOREF)) {
          _officialMapDims(OFFICIAL_MAP_SRC).then((d) => {
            if (cancelled || !d || !mapRef.current) return;
            officialMapDimsRef.current = d;
            _safeLayer("official-map", _addOfficialMap);
          });
        }

        _safeLayer("stage-zones", () => {
          const _zd = stageZonesData();
          _mapLog("[plursky-map] stage-zones features:", _zd.features.length, "first poly verts:", _zd.features[0]?.geometry?.coordinates?.[0]?.length || 0);
          if (!map.getSource("stage-zones")) {
            map.addSource("stage-zones", { type: "geojson", data: _zd });
          }
          if (!map.getLayer("stage-zones")) {
            map.addLayer({
              id: "stage-zones",
              source: "stage-zones",
              type: "fill",
              paint: {
                "fill-color":   ["get", "color"],
                // Soft ground glow — visible enough to read as a stage zone,
                // not so loud it competes with the 3D iconic shape on top.
                "fill-opacity": 0.20,
                "fill-antialias": true,
              },
            });
          }
        });

        // Daisy Lane plaza — central plaza marker at the festival centroid.
        // (Walkway spokes were tried but read as a busy starburst from a
        // single point; the plaza alone gives the map its center of gravity.)
        const _centroidLatLng = (() => {
          const pts = stages.map(s => mapToGps(s.x, s.y));
          const lat = pts.reduce((sum, p) => sum + p.lat, 0) / pts.length;
          const lng = pts.reduce((sum, p) => sum + p.lng, 0) / pts.length;
          return { lat, lng };
        })();
        // Small filled circle in Plursky ember, anchors the radial walkway
        // pattern and gives the map a defined center of gravity.
        const plazaData = () => ({
          type: "Feature",
          properties: { name: "Daisy Lane" },
          geometry: {
            type: "Polygon",
            coordinates: _shapePolygon(_centroidLatLng.lat, _centroidLatLng.lng, {
              sides: 8, radius: 22,
            }),
          },
        });
        _safeLayer("plaza", () => {
          if (!stages.length) return;   // no stages, no centroid (it would be NaN)
          if (!map.getSource("plaza")) {
            map.addSource("plaza", { type: "geojson", data: plazaData() });
          }
          if (!map.getLayer("plaza")) {
            map.addLayer({
              id: "plaza",
              source: "plaza",
              type: "fill",
              paint: {
                "fill-color":   "#e85d2e",
                "fill-opacity": 0.18,
                "fill-antialias": true,
              },
            });
          }
          if (!map.getLayer("plaza-stroke")) {
            map.addLayer({
              id: "plaza-stroke",
              source: "plaza",
              type: "line",
              paint: {
                "line-color":   "#e85d2e",
                "line-width":   1.5,
                "line-opacity": 0.55,
              },
            });
          }
        });
        // Crowd heatmap — Mapbox native heatmap layer driven by
        // _crowdDensity. Lives BELOW stage pillars so stages still pop
        // when heat is on. Visibility toggles via setLayoutProperty in
        // the dedicated useEffect below.
        if (!map.getSource("crowd-heat")) {
          map.addSource("crowd-heat", {
            type: "geojson",
            data: { type: "FeatureCollection", features: [] },
          });
        }
        if (!map.getLayer("crowd-heat")) {
          map.addLayer({
            id: "crowd-heat",
            source: "crowd-heat",
            type: "heatmap",
            layout: { visibility: "none" },
            paint: {
              "heatmap-weight":   ["interpolate", ["linear"], ["get", "density"], 0, 0, 1, 1],
              "heatmap-intensity":["interpolate", ["linear"], ["zoom"], 14, 1.0, 17, 2.8],
              "heatmap-color": [
                "interpolate", ["linear"], ["heatmap-density"],
                0,    "rgba(0,0,0,0)",
                0.2,  "rgba(251,191,36,0.35)",
                0.5,  "rgba(249,115,22,0.65)",
                0.8,  "rgba(239,68,68,0.85)",
                1.0,  "rgba(239,68,68,0.95)",
              ],
              "heatmap-radius":  ["interpolate", ["linear"], ["zoom"], 14, 26, 17, 78],
              "heatmap-opacity": 0.72,
            },
          });
        }

        // 3D STAGE PILLARS — the headline visual. Each stage becomes a
        // colored cylinder rising out of the poster (Pokémon-Go gym vibe).
        // Tap = onPickStage. Selected stage updates via setData on the
        // GeoJSON source (no DOM marker class flipping needed).
        // 3D stage extrusions hidden — DOM markers (added in the load
        // handler) are now the primary visual for navigation. The
        // extrusion source/layers are kept in place so we can flip
        // them back on later via setLayoutProperty if we want the
        // Snapchat-3D atmosphere back.
        _safeLayer("stages-3d", () => {
        const _sd = stagesExtrusionData(null);
        _mapLog("[plursky-map] stages-3d features:", _sd.features.length);
        if (!map.getSource("stages-3d")) {
          map.addSource("stages-3d", { type: "geojson", data: _sd });
        }
        // Split into TWO layers (base + main) because
        // fill-extrusion-opacity is a uniform paint property in MapLibre
        // — it does NOT accept data expressions. Each layer has a
        // constant opacity matching its tier, with a filter selecting
        // the right features. Color/height/base remain data-driven from
        // the same single source.
        if (!map.getLayer("stages-3d-base")) {
          map.addLayer({
            id: "stages-3d-base",
            source: "stages-3d",
            type: "fill-extrusion",
            filter: ["==", ["get", "tier"], "base"],
            paint: {
              "fill-extrusion-color":   ["get", "color"],
              "fill-extrusion-height":  ["get", "height"],
              "fill-extrusion-base":    ["get", "base"],
              "fill-extrusion-opacity": 0.45,
            },
          });
        }
        if (!map.getLayer("stages-3d")) {
          map.addLayer({
            id: "stages-3d",
            source: "stages-3d",
            type: "fill-extrusion",
            filter: ["==", ["get", "tier"], "main"],
            paint: {
              "fill-extrusion-color":   ["get", "color"],
              "fill-extrusion-height":  ["get", "height"],
              "fill-extrusion-base":    ["get", "base"],
              "fill-extrusion-opacity": 0.88,
            },
          });
          // Tap target lives on the visible upper structure only.
          map.on("click", "stages-3d", (e) => {
            const f = e.features && e.features[0];
            if (f && onPickStageRef.current) onPickStageRef.current(f.properties.id);
          });
          map.on("mouseenter", "stages-3d", () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", "stages-3d", () => { map.getCanvas().style.cursor = ""; });
        }
        });

        // Force my overlay layers to the TOP of the render stack. styledata
        // events sometimes add basemap layers AFTER the first setupOverlayLayers
        // call, which can leave my layers buried below. moveLayer with no
        // second arg moves to top.
        // outside-mask FIRST so the festival-floor, zones, etc. render
        // INSIDE the festival hole on top of the satellite imagery,
        // while the mask covers everything else.
        //
        // Only when they are NOT already on top, in this order. moveLayer marks
        // the style changed even when the layer is already last, which fires
        // styledata, which runs this again: an endless loop (~60/s, measured
        // 125 styledata in 2 s on III Points and on ACL). The style never
        // settles, so map "load" never fires and the avatar, stage and
        // landmark markers it adds never appear, while the GPU churns.
        const _top = ["outside-mask", "festival-floor", "venue-fill", "venue-glow", "venue-line", "stage-zones", "plaza", "plaza-stroke", "stages-3d-base", "stages-3d", "route", MOMENT_ACC_FILL, MOMENT_ACC_LINE, MOMENT_ACC_LINE_COARSE, MOMENT_PIN_CLUSTER, MOMENT_PIN_POINT, MOMENT_PIN_COUNT].filter((id) => map.getLayer(id));
        const _order = (() => { try { return (map.getStyle().layers || []).map((l) => l.id); } catch { return []; } })();
        const _tail = _order.slice(_order.length - _top.length);
        if (_top.some((id, i) => _tail[i] !== id)) _top.forEach((id) => {
          try { map.moveLayer(id); } catch (e) {
            console.error(`[plursky-map] moveLayer "${id}" failed:`, e);
          }
        });

        try {
          const existing = (map.getStyle().layers || [])
            .filter((l) => /festival|stage|plaza|route/.test(l.id))
            .map((l) => `${l.id}(${l.type})`);
          _mapLog("[plursky-map] my layers after setup:", existing.join(", ") || "(none)");
        } catch (e) {
          console.error("[plursky-map] getStyle failed:", e);
        }

        _mapLog("[plursky-map] setupOverlayLayers END");

        if (!map.getSource("route")) {
          map.addSource("route", {
            type: "geojson",
            data: { type: "Feature", geometry: { type: "LineString", coordinates: [] } },
          });
        }
        if (!map.getLayer("route")) {
          map.addLayer({
            id: "route", type: "line", source: "route",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#e85d2e",
              "line-width": 4,
              "line-opacity": 0.9,
              "line-dasharray": [2, 1.5],
            },
          });
        }
        // SPEC-178: your tagged photos and videos at their capture GPS. A
        // clustered in-memory GeoJSON source: the coordinates go to MapLibre
        // and nowhere else (no request carries them; the camera never moves
        // to them, so no extra tile is fetched for where you stood).
        _safeLayer(MOMENT_PIN_SOURCE, () => _addMomentPinLayers(map, photoPinsRef.current, (ids) => { if (onPhotoPinRef.current) onPhotoPinRef.current(ids); }));
        // Hide basemap text labels (Speedway Boulevard, Las Vegas Motor
        // Speedway, etc.) so they don't render *through* our opaque clip
        // mask. MapLibre renders symbol/text layers in a separate pass
        // that ignores fill layers above them, so this is the only fix.
        // The moment-pin count is ours and sits above the mask, so it stays.
        try {
          (map.getStyle().layers || []).forEach((lyr) => {
            if (lyr.type !== "symbol" || lyr.id === MOMENT_PIN_COUNT) return;
            // On an open street map (no mask, no festival art over it) the
            // street names stay: they are how you find the gate.
            const street = /^highway-name-(major|minor)/.test(lyr.id) && !map.getLayer("outside-mask") && POSTER_TIER === "none";
            map.setLayoutProperty(lyr.id, "visibility", street ? "visible" : "none");
          });
        } catch {}

      };

      // One-shot setup that runs after the first style finishes loading.
      // Markers (DOM overlays) persist across setStyle(), so we add them once.
      map.on("load", () => {
        _mapLog("[plursky-map] map.on('load') fired");
        if (cancelled) return;

        // Lock panning to the festival footprint + tiny buffer. The map
        // is for the fairgrounds exclusively (Snapchat-style focus); users
        // shouldn't be able to pan out to the Strip or surrounding Vegas.
        // (Set below, after the opening view is framed: the limit must contain
        // that view, or MapLibre shifts it and clips the edge stages.)

        // Sub-landmark text labels — named places/walkways printed on the
        // official patron map, projected into GPS via mapToGps + rendered as
        // DOM markers.
        //
        // These used to be created unconditionally, so the More menu's
        // "Landmark labels" toggle moved the SVG map and did nothing at all on
        // the real map. The elements are kept in a ref and shown/hidden by the
        // showLabels effect below rather than rebuilt, because Marker churn on
        // every toggle also churns the GPS projection.
        SUB_LANDMARKS.forEach((lm) => {
          const { lat, lng } = mapToGps(lm.x, lm.y);
          const el = document.createElement("div");
          el.style.cssText =
            "font-family:'Geist Mono',monospace;font-weight:700;" +
            "font-size:9px;letter-spacing:1.4px;white-space:nowrap;" +
            `color:${lm.color};` +
            "text-shadow:0 1px 6px rgba(0,0,0,0.85);" +
            "pointer-events:none;" +
            `transform:rotate(${lm.rot}deg);`;
          el.textContent = lm.label;
          landmarkElsRef.current.push(el);
          new maplibregl.Marker({ element: el, anchor: "center" })
            .setLngLat([lng, lat])
            .addTo(map);
        });
        _applyLandmarkVisibility();

        // Amenity dots (Water, First aid, ...): only the checked-placement list
        // MapScreen hands in (REAL_MAP_AMENITIES), drawn from AMENITY_STYLE like
        // the drawn map's dots, under the stage pills.
        amenities.forEach((a) => {
          const { lat, lng } = mapToGps(a.x, a.y);
          const cfg = AMENITY_STYLE[a.type] || { color: "var(--paper)", ink: "var(--ink)", letter: "" };
          const el = document.createElement("div");
          el.setAttribute("data-realmap-amenity", a.type);
          el.style.cssText =
            "width:22px;height:22px;border-radius:999px;box-sizing:border-box;" +
            "display:flex;align-items:center;justify-content:center;" +
            `background:${cfg.color};color:${cfg.ink || "var(--paper)"};` +
            // A light ring: the checked posters are dark, and a dark dot on
            // them disappeared (Summerfest, 2026-10-14 render).
            "border:2.5px solid #fff;font:900 12px/1 'Geist Mono',monospace;" +
            "box-shadow:0 0 0 1px rgba(0,0,0,0.55),0 2px 6px rgba(0,0,0,0.5);pointer-events:none;";
          el.textContent = cfg.letter || "";
          amenityElsRef.current.push({ el, type: a.type });
          new maplibregl.Marker({ element: el, anchor: "center" })
            .setLngLat([lng, lat])
            .addTo(map);
        });
        _applyAmenityVisibility();

        // Stage name pills — float ABOVE each 3D iconic shape so users
        // can read the stage name at a glance. The 3D shape itself is
        // the visual icon (Kinetic lotus, Quantum pyramid, etc.) and
        // the pill is just the label. Tap either to open the place card.
        stages.forEach(s => {
          const { lat, lng } = mapToGps(s.x, s.y);
          const pill = document.createElement("div");
          pill.style.cssText =
            "background:rgba(247,237,224,0.96);color:#1a120d;" +
            `border:2px solid ${s.color};` +
            "padding:4px 11px;border-radius:999px;" +
            "font-family:'Geist Mono',monospace;font-size:10.5px;" +
            "letter-spacing:1.1px;font-weight:800;white-space:nowrap;" +
            "box-shadow:0 4px 12px rgba(0,0,0,0.45);" +
            "pointer-events:auto;cursor:pointer;" +
            "transform:translate(0,-44px);";  // float above the 3D shape
          pill.textContent = s.name.toUpperCase();
          pill.setAttribute("data-realmap-stage", s.id);
          pill.onclick = () => onPickStageRef.current && onPickStageRef.current(s.id);
          stageMarkersRef.current[s.id] = new maplibregl.Marker({ element: pill, anchor: "center" })
            .setLngLat([lng, lat])
            .addTo(map);
        });
        _mapLog("[plursky-map] stage name pills added:", stages.length);

        // No stages to name: name the venue, on its own ground.
        const _venueName = FESTIVAL_CONFIG.venue?.name;
        const _venueRing = _footprintRing();
        if (!stages.length && _venueName && POSTER_TIER === "none") {
          const xs = _venueRing ? _venueRing.map(p => p[0]) : [FESTIVAL_CONFIG.gps?.lng ?? 0], ys = _venueRing ? _venueRing.map(p => p[1]) : [FESTIVAL_CONFIG.gps?.lat ?? 0];
          const el = document.createElement("div");
          el.setAttribute("data-realmap-venue", "");
          el.style.cssText = "max-width:200px;padding:7px 13px;border-radius:999px;background:rgba(18,26,27,0.94);color:#F2F2EA;text-align:center;" +
            `box-shadow:inset 0 0 0 1.5px ${VENUE_GLOW},0 6px 18px rgba(0,0,0,0.45);font:700 14px/1.2 var(--f-ui);pointer-events:none;`;
          el.textContent = _venueName;
          new maplibregl.Marker({ element: el, anchor: "center" })
            .setLngLat([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2])
            .addTo(map);
        }

        // Opening view (#313 review: Summerfest's pills piled up under the
        // style switch). Frame the pinned stages inside the chrome — the
        // battery pill and style switch on top, the control column on the
        // right, the search sheet below — with room for a pill above each
        // point. With no pins it frames the grounds from real-world sources
        // (_groundsLngLats), never the configured centre alone (#313 item 8).
        const home = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: 0 };
        const grounds = stages.length >= 2 ? [] : _groundsLngLats(FESTIVAL_CONFIG);
        if (stages.length >= 2 || grounds.length >= 2) {
          const b = new maplibregl.LngLatBounds();
          if (stages.length >= 2) stages.forEach((s) => { const { lat, lng } = mapToGps(s.x, s.y); b.extend([lng, lat]); });
          else grounds.forEach((ll) => b.extend(ll));
          const box = containerRef.current?.getBoundingClientRect();
          // Sides leave half a pill's width (~90 px) so an edge stage's name fits.
          // With nothing pinned there are no names to fit: fill the width with the
          // grounds. Someone's own photo pins keep the wider view, or the closer
          // one opens with a pin past the edge.
          const pad = stages.length >= 2 || photoPinsRef.current.length ? { top: 150, bottom: 150, left: 95, right: 105 } : { top: 120, bottom: 140, left: 60, right: 56 };
          const cam = box && box.width > pad.left + pad.right + 40 && box.height > pad.top + pad.bottom + 40
            ? map.cameraForBounds(b, { padding: pad, bearing: 0 }) : null;
          if (cam) { home.center = cam.center; home.zoom = Math.min(cam.zoom, 17.5); home.pitch = OPENING_PITCH_PINNED; }
          map.jumpTo(home);
        }
        const lim = _realMapPanLimit(FESTIVAL_CONFIG, maplibregl);
        if (lim) {
          lim.extend(map.getBounds());
          map.setMaxBounds(lim);
        }
        // Home is the camera as placed, so Reset (and "at home") match it exactly.
        homeRef.current = { center: map.getCenter(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: 0 };

        // Pills never stack: a greedy pass in priority order (the selected
        // stage first, then festival order) hides any pill that would overlap
        // one already shown or the style switch. The stage's 3D shape stays and
        // is still tappable; zooming in brings its name back.
        const _declutter = () => {
          // A Water/Medical filter is a question about amenities: the stage
          // names step aside (their 3D shapes stay) so the dots are readable.
          const av = amenityViewRef.current;
          if (av.show && av.filter && !av.meet && amenities.some(a => a.type === av.filter)) {
            Object.values(stageMarkersRef.current).forEach(m => { m.getElement().style.visibility = "hidden"; });
            return;
          }
          const taken = [];
          const sw = styleSwitchRef.current?.getBoundingClientRect();
          if (sw && sw.width) taken.push(sw);
          const sel = selectedRef.current;
          const order = stages.filter(s => s.id === sel).concat(stages.filter(s => s.id !== sel));
          const GAP = 4;
          order.forEach((s) => {
            const el = stageMarkersRef.current[s.id]?.getElement();
            if (!el) return;
            const r = el.getBoundingClientRect();
            const hit = taken.some(t => r.left < t.right + GAP && r.right > t.left - GAP && r.top < t.bottom + GAP && r.bottom > t.top - GAP);
            el.style.visibility = hit ? "hidden" : "";
            if (!hit) taken.push(r);
          });
        };
        let _declutterQueued = false;
        declutterRef.current = () => {
          if (_declutterQueued) return;
          _declutterQueued = true;
          requestAnimationFrame(() => { _declutterQueued = false; if (!cancelled) _declutter(); });
        };
        map.on("move", declutterRef.current);
        declutterRef.current();

        // The +/− column and Reset in MapScreen drive this map through
        // controlRef, and its enabled states follow the camera.
        const _reportView = () => {
          const h = homeRef.current, z = map.getZoom(), c = map.getCenter();
          const atHome = !!h && Math.abs(z - h.zoom) < 0.05 && Math.abs(map.getPitch() - h.pitch) < 1
            && Math.abs(map.getBearing()) < 1 && distMiles(c.lat, c.lng, h.center.lat, h.center.lng) * 1609.34 < 5;
          try { onViewChangeRef.current?.({ atMin: z <= map.getMinZoom() + 0.01, atMax: z >= map.getMaxZoom() - 0.01, atHome }); } catch {}
        };
        map.on("moveend", _reportView);
        _reportView();
        if (controlRef) controlRef.current = {
          zoomIn: () => map.zoomIn(),
          zoomOut: () => map.zoomOut(),
          reset: () => { if (homeRef.current) map.flyTo({ ...homeRef.current, duration: 600, essential: true }); },
        };

        // Avatar — outer halo (pulse animation) + inner amber dot
        const avWrap = document.createElement("div");
        avWrap.style.cssText = "position:relative;width:18px;height:18px;pointer-events:none;";
        const halo = document.createElement("div");
        halo.className = "plursky-avatar-halo";
        const avDot = document.createElement("div");
        avDot.style.cssText =
          "position:absolute;inset:0;border-radius:999px;" +
          "background:#f59a36;border:2px solid rgba(255,255,255,0.95);" +
          "box-shadow:0 0 16px rgba(245,154,54,0.9),0 2px 6px rgba(0,0,0,0.5);";
        avWrap.appendChild(halo);
        avWrap.appendChild(avDot);
        const avLatLng = _lngLatOf(avatarRef.current);
        _showYou(avWrap, avatarRef.current);
        avatarMarkerRef.current = new maplibregl.Marker({ element: avWrap })
          .setLngLat([avLatLng.lng, avLatLng.lat])
          .addTo(map);

        setupOverlayLayers();
        markMapUsable();
      });

      // Every time a NEW style finishes loading (after setStyle), re-add the
      // route line + 3D buildings. Markers persist; layers don't.
      map.on("styledata", () => {
        if (cancelled || !mapRef.current) return;
        setupOverlayLayers();
      });

      // Map-canvas click → in meet mode, drop a pin at the clicked GPS,
      // converted back to 100-space x/y so the existing meet-target
      // state machine in MapScreen accepts it. Ignored when not in meet
      // mode (stage clicks have their own handler on the stages-3d layer).
      map.on("click", (e) => {
        if (!meetModeRef.current || !onMapClickRef.current) return;
        // Skip if a stage was clicked — the stages-3d layer handler covers it.
        const hits = map.queryRenderedFeatures(e.point, { layers: ["stages-3d", MOMENT_PIN_POINT, MOMENT_PIN_CLUSTER].filter((id) => map.getLayer(id)) });
        if (hits && hits.length) return;
        const ll = e.lngLat;
        const xy = mapToGps && (typeof gpsToMap === "function") ? gpsToMap(ll.lat, ll.lng) : null;
        if (!xy) return;
        // The clicked lat/lng rides along: without an affine, x/y collapse to
        // the grid centre and the pin would land on the venue centroid.
        onMapClickRef.current({ x: Math.max(2, Math.min(98, xy.x)), y: Math.max(2, Math.min(98, xy.y)), gps: { lat: ll.lat, lng: ll.lng } });
      });

      map.on("error", (e) => {
        if (cancelled) return;
        const msg = (e && e.error && e.error.message) || "tile load failed";
        console.error("[plursky-map] MapLibre error:", msg, e?.error || e);
        // The festival's map is an overlay on a working basemap. If it cannot
        // load, drop it and keep the map; it is not a map failure and must not
        // put an error card over the ground the user is standing on.
        if (e && e.sourceId === "official-map") {
          officialMapFailedRef.current = true;
          try { if (map.getLayer("official-map")) map.removeLayer("official-map"); } catch {}
          try { if (map.getSource("official-map")) map.removeSource("official-map"); } catch {}
          return;
        }
        // Tile fetch errors fire constantly while panning out-of-bounds;
        // only surface the first one.
        setErr(prev => prev || msg);
        tileErrRef.current += 1;
        if (tileErrRef.current >= 6 && !loadedRef.current) _fatal("Real map tiles are failing");
      });
    }).catch(e => {
      console.error("[plursky-map] _loadMapLibre rejected:", e?.message || e, e);
      if (!cancelled) { setErr(e.message || "library failed to load"); _fatal("Map library failed to load"); }
    });

    return () => {
      clearTimeout(bootTimer);
      cancelled = true;
      if (controlRef) controlRef.current = null;
      if (mapRef.current) {
        try { mapRef.current.remove(); } catch {}
        mapRef.current = null;
      }
      stageMarkersRef.current = {};
      amenityElsRef.current = [];
      declutterRef.current = null;
      avatarMarkerRef.current = null;
      friendMarkersRef.current = {};
      savedStarMarkersRef.current = {};
      meetMarkerRef.current = null;
      // A RETRY re-runs this effect on the same mount: start it clean.
      landmarkElsRef.current = [];
      loadedRef.current = false;
      // And the state: the new map's setLoaded(true) must be a change, or every
      // effect keyed on `loaded` (stars, crew, meet pin, route) never re-adds
      // its markers to the replacement map.
      setLoaded(false);
    };
  }, [attempt]);

  // Avatar follows GPS / demo position
  React.useEffect(() => {
    if (!loaded || !avatarMarkerRef.current) return;
    const { lat, lng } = _lngLatOf(avatar);
    avatarMarkerRef.current.setLngLat([lng, lat]);
    _showYou(avatarMarkerRef.current.getElement(), avatar);
  }, [loaded, avatar.x, avatar.y, avatar.gps?.lat, avatar.gps?.lng]);

  // Crew friend markers — Instagram-style avatar circles. Reconcile diffs on
  // every crewFriends change: add new, move existing, remove dropped. Stable
  // marker DOM nodes so positions animate smoothly.
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    const map = mapRef.current;
    const live = friendMarkersRef.current;
    const seenIds = new Set();

    crewFriends.forEach(f => {
      // A friend sharing only a stage is that stage's poster x/y on an
      // unchecked festival: no marker (#313 item 7). Not seen → removed below.
      const ll = _realMapTarget(f);
      if (!ll) return;
      seenIds.add(f.id);
      const { lat, lng } = ll;
      const seen = formatLastSeen(f.ts);
      // Name and colour arrive from the friend's own device, so neither may
      // reach the marker as markup.
      const text = (v) => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
      const color = /^#[0-9a-f]{3,8}$/i.test(f.color) ? f.color : _presColor(f.id);
      const initial = text((f.name?.[0] || "?").toUpperCase());
      // Signature changes when display-affecting fields change — avoid
      // re-rendering DOM when only position changes (positions update via
      // setLngLat on the same element).
      const sig = `${initial}|${color}|${seen.color}|${seen.freshness}|${seen.label}|${f.name}`;

      let entry = live[f.id];
      if (!entry) {
        const wrap = document.createElement("div");
        wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;";
        entry = { marker: new window.maplibregl.Marker({ element: wrap, anchor: "bottom" }).setLngLat([lng, lat]).addTo(map), wrap, sig: "" };
        live[f.id] = entry;
      }
      if (entry.sig !== sig) {
        entry.wrap.innerHTML =
          `<div style="width:30px;height:30px;border-radius:999px;background:${color};` +
          `border:2px solid rgba(255,255,255,0.95);box-shadow:0 3px 12px ${color}aa,0 0 0 1px rgba(0,0,0,0.4);` +
          `display:flex;align-items:center;justify-content:center;color:#fff;` +
          `font-family:'Instrument Serif',serif;font-size:17px;line-height:1;` +
          `opacity:${seen.freshness === "cold" ? 0.78 : 1};">${initial}</div>` +
          `<div style="display:flex;align-items:center;gap:4px;` +
          `background:rgba(6,4,18,0.86);color:#fff;` +
          `border:1px solid rgba(255,255,255,0.18);` +
          `padding:2px 7px;border-radius:999px;` +
          `font-family:'Geist Mono',monospace;font-size:8px;letter-spacing:1.1px;` +
          `font-weight:700;white-space:nowrap;">` +
          `<span style="width:5px;height:5px;border-radius:5px;background:${seen.color};` +
          `${seen.freshness === "fresh" ? "animation:pulse 1.6s infinite;" : ""}"></span>` +
          `${text(String(f.name || "Friend").toUpperCase())}${seen.label && seen.freshness !== "fresh" ? ` · ${seen.label}` : ""}` +
          `</div>`;
        entry.sig = sig;
      }
      entry.marker.setLngLat([lng, lat]);
    });

    // Remove markers for friends no longer in the snap
    Object.keys(live).forEach(id => {
      if (!seenIds.has(id)) {
        try { live[id].marker.remove(); } catch {}
        delete live[id];
      }
    });
  }, [loaded, crewFriends]);

  // Selected stage refreshes the 3D extrusion source so the chosen pillar
  // grows + brightens, and flyTo cinematically swings the camera in.
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    // Re-fire the geojson with the new selectedId so the per-stage height/
    // opacity/radius updates flow through. The source's setData replaces
    // the FeatureCollection in place — no marker re-creation needed.
    const src = mapRef.current.getSource("stages-3d");
    if (src && mapRef.current._plurskyExtrusionData) {
      src.setData(mapRef.current._plurskyExtrusionData(selected));
    }
    declutterRef.current?.();
    if (!selected) return;
    const s = stages.find(st => st.id === selected);
    if (!s) return;
    const { lat, lng } = mapToGps(s.x, s.y);
    mapRef.current.flyTo({
      center: [lng, lat],
      zoom: 16.6,
      pitch: 58,
      duration: 1400,
      essential: true,
    });
  }, [loaded, selected, stages]);

  // Compass bearing — rotate the map so the user's facing direction is "up"
  // when compass mode is active. Easing keeps it from feeling robotic.
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    try {
      mapRef.current.easeTo({
        bearing: compass ? -compassHeading : 0,
        duration: 220,
      });
    } catch {}
  }, [loaded, compass, compassHeading]);

  // Meet pin — ember pulse marker at meetTarget GPS. Reuses the existing
  // .plursky-avatar-halo CSS keyframe for the pulse animation.
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    if (!meetTarget) {
      if (meetMarkerRef.current) {
        try { meetMarkerRef.current.remove(); } catch {}
        meetMarkerRef.current = null;
      }
      return;
    }
    const ll = _realMapTarget(meetTarget);
    if (!ll) {
      if (meetMarkerRef.current) { try { meetMarkerRef.current.remove(); } catch {} meetMarkerRef.current = null; }
      return;
    }
    const { lat, lng } = ll;
    if (!meetMarkerRef.current) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:relative;width:22px;height:22px;pointer-events:none;";
      const halo = document.createElement("div");
      halo.className = "plursky-avatar-halo";
      halo.style.background = "rgba(232,93,46,0.55)";
      const dot = document.createElement("div");
      dot.style.cssText =
        "position:absolute;inset:0;border-radius:999px;" +
        "background:var(--ember,#e85d2e);border:2px solid rgba(255,255,255,0.95);" +
        "box-shadow:0 0 18px rgba(232,93,46,0.85),0 2px 6px rgba(0,0,0,0.55);";
      wrap.appendChild(halo);
      wrap.appendChild(dot);
      meetMarkerRef.current = new window.maplibregl.Marker({ element: wrap })
        .setLngLat([lng, lat])
        .addTo(mapRef.current);
    } else {
      meetMarkerRef.current.setLngLat([lng, lat]);
    }
  }, [loaded, meetTarget?.x, meetTarget?.y, meetTarget?.gps?.lat, meetTarget?.gps?.lng]);

  // Saved-set gold ★ markers — small star DOM pin floating above each
  // stage pillar whose lineup has an upcoming saved set tonight. Same
  // selection as the SVG TopDownMap (savedStarsByStage); the minute tick
  // re-runs it as sets end, since nothing else in the deps changes.
  const starTick = useTick(60000);
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    const live = savedStarMarkersRef.current;
    const seen = new Set();
    const byStage = savedStarsByStage(saved);
    Object.keys(byStage).forEach(stageId => {
      const s = stages.find(st => st.id === stageId);
      if (!s) return;
      seen.add(stageId);
      const { lat, lng } = mapToGps(s.x, s.y);
      if (!live[stageId]) {
        const el = document.createElement("div");
        el.style.cssText =
          "width:20px;height:20px;border-radius:999px;background:rgba(13,8,4,0.92);" +
          "border:1.5px solid #fbbf24;display:flex;align-items:center;justify-content:center;" +
          "color:#fbbf24;font-family:'Geist Mono',monospace;font-size:13px;font-weight:900;" +
          "box-shadow:0 0 12px rgba(251,191,36,0.5),0 2px 6px rgba(0,0,0,0.5);" +
          "transform:translate(14px,-14px);pointer-events:none;";
        el.textContent = "★";
        live[stageId] = new window.maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([lng, lat]).addTo(mapRef.current);
      } else {
        live[stageId].setLngLat([lng, lat]);
      }
    });
    Object.keys(live).forEach(stageId => {
      if (!seen.has(stageId)) {
        try { live[stageId].remove(); } catch {}
        delete live[stageId];
      }
    });
  }, [loaded, saved, stages, starTick]);

  // Crowd heatmap visibility + data refresh. Toggles the layer on/off based
  // on the showHeat prop; re-computes density on a 60s tick so the heat
  // shifts as sets cross set boundaries through the night.
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    const map = mapRef.current;
    if (map.getLayer("crowd-heat")) {
      try { map.setLayoutProperty("crowd-heat", "visibility", showHeat ? "visible" : "none"); } catch {}
    }
    if (!showHeat) return;
    const rebuild = () => {
      const nowMin = (typeof toNightMin === "function" && window.NOW?.time)
        ? toNightMin(window.NOW.time)
        : 0;
      const features = stages.map(s => {
        const { lat, lng } = mapToGps(s.x, s.y);
        const density = typeof _crowdDensity === "function" ? _crowdDensity(s.id, nowMin) : 0.04;
        return {
          type: "Feature",
          properties: { id: s.id, density },
          geometry: { type: "Point", coordinates: [lng, lat] },
        };
      });
      const src = map.getSource("crowd-heat");
      if (src) src.setData({ type: "FeatureCollection", features });
    };
    rebuild();
    const id = setInterval(rebuild, 60000);
    return () => clearInterval(id);
  }, [loaded, showHeat, stages]);

  // Swap the basemap style when the user toggles Stylized / Satellite.
  // styledata listener re-adds overlay layers; markers persist across swaps.
  // Only a style the map is not already showing is set. (Skipping "the first
  // one" instead also swallowed the first tap back to the opening style.)
  React.useEffect(() => {
    if (!mapRef.current) return;
    if (shownStyleRef.current === styleKey) return;
    if (packModeRef.current) return;          // the saved pack is street-only
    const cfg = REAL_MAP_STYLES[styleKey];
    if (!cfg) return;
    try {
      _mapLog("[plursky-map] setStyle →", styleKey);
      mapRef.current.setStyle(cfg.style || cfg.url);
      shownStyleRef.current = styleKey;
    } catch (e) { console.error("[plursky-map] setStyle failed:", e); }
  }, [styleKey]);

  // Route line: avatar → selected stage / meet target
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    const target = meetTarget || (selected ? stages.find(s => s.id === selected) : null);
    const src = mapRef.current.getSource("route");
    if (!src) return;
    if (!target) {
      src.setData({ type: "Feature", geometry: { type: "LineString", coordinates: [] } });
      return;
    }
    // Both ends must be placeable: a poster-derived target, or the demo dot
    // on an unchecked festival, draws no route (#313 item 7).
    const a = _realMapTarget(avatar);
    const t = _realMapTarget(target);
    if (!a || !t) {
      src.setData({ type: "Feature", geometry: { type: "LineString", coordinates: [] } });
      return;
    }
    src.setData({
      type: "Feature",
      geometry: { type: "LineString", coordinates: [[a.lng, a.lat], [t.lng, t.lat]] },
    });
  }, [loaded, avatar.x, avatar.y, avatar.gps?.lat, avatar.gps?.lng, selected, meetTarget, stages]);

  const pickStyle = (k) => {
    setStyleKey(k);
    try { localStorage.setItem("plursky_real_map_style", k); } catch {}
  };

  return (
    <div style={{
      position: "absolute", inset: 0, overflow: "hidden",
      background: "var(--paper)",
    }}>
      <div ref={containerRef} style={{ position: "absolute", inset: 0 }}/>

      {/* Style switcher — Stylized / Satellite. Top-left, under the
          battery pill: at top:108 on the right it sat on MapScreen's control
          column (GPS, layers, zoom), which since the 2026-10-06 board runs
          past it and covered the zoom-in button. */}
      {/* Style toggle — always visible (was gated on `loaded`, which never
          flipped true for some users → toggle was hidden). */}
      {packMode ? (
        <div role="status" className="duo-code" style={{
          position: "absolute", top: 12, left: 10, zIndex: 4,
          background: "var(--offline-badge-bg, var(--paper))", color: "var(--ink)",
          borderColor: "rgba(var(--ink-rgb),0.18)", padding: "8px 10px 7px",
          backdropFilter: "blur(8px)", WebkitBackdropFilter: "blur(8px)",
        }}>{packMode === "ground" ? (ART_GEOREF ? "OFFLINE — FESTIVAL MAP" : "OFFLINE — VENUE OUTLINE") : "OFFLINE — SHOWING CACHED MAP"}</div>
      ) : (
      <div ref={styleSwitchRef} data-realmap-style-switch style={{
        position: "absolute", top: 12, left: 10, zIndex: 4,
        display: "flex", background: "var(--paper)",
        border: "1px solid rgba(var(--ink-rgb),0.18)",
        borderRadius: 999, padding: 3, gap: 2,
        backdropFilter: "blur(8px)",
        WebkitBackdropFilter: "blur(8px)",
      }}>
        {Object.entries(REAL_MAP_STYLES).map(([k, cfg]) => {
          const on = styleKey === k;
          return (
            <button key={k} aria-pressed={on} onClick={() => pickStyle(k)} style={{
              background: on ? "var(--acc)" : "transparent",
              color: on ? "var(--on-acc)" : "var(--ink)", border: "none",
              padding: "0 14px", minHeight: 36, borderRadius: 999,
              fontFamily: "var(--f-ui)", fontSize: 13, fontWeight: 600,
              cursor: "pointer", transition: "background 0.15s",
            }}>{cfg.label}</button>
          );
        })}
      </div>
      )}

      {/* (Removed the LOADING MAP overlay — basemap tiles + stage layers
          render progressively as MapLibre fetches them; a full-screen
          "loading" curtain on top of an already-painting map was noise.
          Errors still show the {err} block below.) */}
      {err && (
        // A card of its own: the venue outline and its name are drawn even when
        // the tiles fail, and ran through bare text.
        <div style={{
          position: "absolute", top: "44%", left: "50%", transform: "translate(-50%, -50%)", zIndex: 3,
          width: "min(300px, calc(100% - 40px))", boxSizing: "border-box",
          background: "var(--s1)", borderRadius: "var(--rad-md)", boxShadow: "var(--e2)",
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          color: "var(--ink-2)",
          fontFamily: "'Geist Mono',monospace", fontSize: 10, letterSpacing: 1.3,
          gap: 6, padding: 20, textAlign: "center",
        }}>
          <div data-realmap-err-head>MAP UNAVAILABLE</div>
          {/* Offline is said as offline (L7). Here nothing is cached — a saved
              pack would have opened instead (pack mode) — so it says so. Any
              other cause is said in plain words: the raw message (a WebGL
              context dump, a tile URL) went to the console, never the card. */}
          <div data-realmap-err data-realmap-err-raw={String(err).slice(0, 200)} style={{ color: "var(--text-3)", fontSize: 9, maxWidth: 240 }}>
            {_mapErrWords(err)}
          </div>
          {/* "USE FESTIVAL MAP" is only an offer worth making when a festival
              map EXISTS. On a mapMode:"real" festival there is no art and no
              stage grid, so that button drops the user onto a blank plate —
              a worse screen than the error, and one that reads as a broken
              app rather than as "not published yet". Show the venue instead:
              the address is the thing you actually need if the map is down
              and you are trying to get there. */}
          {FESTIVAL_CONFIG.mapMode === "real" ? (
            <>
              <div style={{ color: "var(--text-2)", fontSize: 10, marginTop: 10, letterSpacing: 1.1 }}>
                {FESTIVAL_CONFIG.venue?.name || FESTIVAL_CONFIG.locationShort}
              </div>
              <div style={{ color: "var(--text-3)", fontSize: 9, maxWidth: 240 }}>
                {FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location}
              </div>
              <div style={{ color: "var(--text-3)", fontSize: 8, marginTop: 6, maxWidth: 250 }}>
                The official festival map publishes before doors. Until then this
                screen needs a connection.
              </div>
              {(FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location) && (
                <a data-realmap-err-directions target="_blank" rel="noopener noreferrer"
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([FESTIVAL_CONFIG.venue?.name, FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location].filter(Boolean).join(", "))}`}
                  style={{ marginTop: 10, color: "var(--ink)", fontSize: 9, letterSpacing: 1.2, fontWeight: 700, textDecoration: "underline", textUnderlineOffset: 3 }}>
                  OPEN IN MAPS ↗
                </a>
              )}
              <button onClick={() => { setErr(null); fatalRef.current = false; tileErrRef.current = 0; setAttempt(a => a + 1); }} style={{
                marginTop: 10, padding: "7px 16px", borderRadius: 999, border: "none",
                background: "var(--ember)", color: "var(--on-ember)", cursor: "pointer",
                fontFamily: "'Geist Mono',monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
              }}>RETRY</button>
            </>
          ) : (
            <>
              <div style={{ color: "var(--text-3)", fontSize: 8, marginTop: 4 }}>
                Tip: the festival map below works offline — one tap switches and remembers.
              </div>
              <button onClick={() => _fatal("Switched to festival map")} style={{
                marginTop: 8, padding: "7px 16px", borderRadius: 999, border: "none",
                background: "var(--ember)", color: "var(--on-ember)", cursor: "pointer",
                fontFamily: "'Geist Mono',monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
              }}>USE FESTIVAL MAP</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ---- CROWD HEATMAP ----
// Estimated crowd density 0–1 at a stage for a given nowMin.
// Tiers: headliner=3, prime=2, opener=1. Crowd fades out over 20 min after a set ends.
// Tonight's sets only (NOW.night): with no day check this blended every
// day's sets at the matching clock time, and ran before the festival too.
function _crowdDensity(stageId, nowMin) {
  const night = NOW.night;
  const playing = activeLineup().find(a =>
    a.stage === stageId && a.day === night &&
    toNightMin(a.start) <= nowMin &&
    toNightMin(a.end)   >  nowMin
  );
  if (playing) return 0.25 + (playing.tier / 3) * 0.75;

  // Find the most recently ended set at this stage (within 20 min)
  let recent = null;
  activeLineup().forEach(a => {
    if (a.stage !== stageId || a.day !== night) return;
    const endMin = toNightMin(a.end);
    if (endMin > nowMin || endMin < nowMin - 20) return;
    if (!recent || endMin > toNightMin(recent.end)) recent = a;
  });
  if (recent) {
    const fade = 1 - (nowMin - toNightMin(recent.end)) / 20;
    return (0.25 + (recent.tier / 3) * 0.75) * fade * 0.55;
  }
  return 0.04; // ambient
}

// ── Amenity key ─────────────────────────────────────────
// ONE source of truth for the amenity palette. The SVG dots and the on-map
// legend both read this, so a new type can never render as an unexplained
// coloured dot — which is what shipped before: the map drew eight colours and
// the only key was the one printed inside the poster raster, ~3px tall at
// phone size and effectively invisible. Ordered by what you need at 3am.
// `ink` is the letter's colour on that fill, AA in both modes.
const AMENITY_KEY = [
  { type: "med",    color: "var(--alert)", ink: "var(--on-alert)", letter: "+", label: "First aid" },
  { type: "water",  color: "var(--signal-ink)", ink: "var(--paper)", letter: "",  label: "Water" },
  { type: "toilet", color: "var(--signal-ink)", ink: "var(--paper)", letter: "",  label: "Restrooms" },
  { type: "food",   color: "var(--signal-ink)", ink: "var(--paper)", letter: "",  label: "Food" },
  { type: "charge", color: "var(--signal-ink)", ink: "var(--paper)", letter: "⚡", label: "Charging" },
  { type: "locker", color: "var(--signal-ink)", ink: "var(--paper)", letter: "L", label: "Lockers" },
  { type: "info",   color: "var(--signal-ink)", ink: "var(--paper)", letter: "i", label: "Info / lost" },
  { type: "art",    color: "var(--signal-ink)", ink: "var(--paper)", letter: "",  label: "Art" },
];
const AMENITY_STYLE = Object.fromEntries(AMENITY_KEY.map(a => [a.type, a]));

// #357: how far (screen px) a chip spanning [left, right] must move to sit
// inside [lo, hi]. 0 when it already fits; a chip wider than the room is
// pinned to its left edge.
function _chipShift(left, right, lo, hi) {
  if (!(hi > lo)) return 0;
  if (right - left >= hi - lo) return lo - left;
  if (left < lo) return lo - left;
  if (right > hi) return hi - right;
  return 0;
}

// ---- TOP-DOWN NAVIGATION MAP ----
function TopDownMap({ avatar, heading, friends, stages, saved = [], showLabels = false, showHeat = false, showAmenities = false, amenityFilter = null, compass = false, compassHeading = 0, selected, meetMode, meetTarget, meetGroup = [], crewFriends = [], zoom = 1, pan = { x: 0, y: 0 }, zoomMin = 0.7, zoomMax = 3.5, onZoomChange, onPanChange, onPickStage, onClick }) {
  // Compass mode: rotate the entire map by -heading so the user's facing
  // direction is always "up" on screen. Readable text labels counter-rotate
  // back to upright so they stay legible at any heading.
  const mapRotate = compass ? -compassHeading : 0;
  const counterRot = compass ? ` rotate(${compassHeading}deg)` : "";
  const sel = stages.find(s => s.id === selected);

  // Does this festival's map ARTWORK print its own stage names? Was inferred
  // from `mapTheme === "park"`, which conflated two unrelated things — a
  // theme is about palette, not typography. EDC's poster prints all nine
  // stage names in display type, so it wanted the rule and never got it.
  const artPrintsStageNames = FESTIVAL_CONFIG.mapPrintsStageNames
    ?? (FESTIVAL_CONFIG.mapTheme === "park");

  // Stages where the user has an upcoming saved set tonight — used to draw a
  // gold ★ overlay so users can spot at a glance "where am I going next?"
  // The minute tick re-selects as sets end; `saved` alone never changes then.
  const starTick = useTick(60000);
  const savedByStage = React.useMemo(() => savedStarsByStage(saved), [saved, starTick]);

  // Pre-computed starfield — deterministic LCG so it doesn't flicker on re-render
  const stars = React.useMemo(() => {
    let s = 0xdeadbeef;
    const rng = () => { s = Math.imul(s ^ (s >>> 17), 0x45d9f3b) ^ ((s * 0x119de1f3) >>> 16); return ((s >>> 0) / 0x100000000); };
    const out = [];
    for (let i = 0; i < 55; i++) {
      const angle = rng() * Math.PI * 2;
      const dist  = 36 + rng() * 28;
      const x     = +(50 + Math.cos(angle) * dist).toFixed(1);
      const y     = +(50 + Math.sin(angle) * dist).toFixed(1);
      if (x < 0.5 || x > 99.5 || y < 0.5 || y > 99.5) continue;
      out.push({ x, y, r: +(0.18 + rng() * 0.32).toFixed(2), op: +(0.25 + rng() * 0.55).toFixed(2) });
    }
    return out;
  }, []);

  // Push label OUT from stage in the direction farthest from the Daisy Lane
  // plaza centre (50,50), so labels never collide with the central rectangle.
  // Artist names are long enough to collide on a phone; stage names were not.
  const _pillName = (n) => actDisplayName(n).toUpperCase();   // never cut: see actDisplayName

  const anchorFor = (s) => {
    const cx = 50, cy = 50;
    const dx = s.x - cx, dy = s.y - cy;
    if (Math.abs(dy) > Math.abs(dx) * 1.2) return dy < 0 ? "N" : "S";
    return dx < 0 ? "W" : "E";
  };

  // v133 pinch + pan. Two-finger pinch updates zoom via onZoomChange; when
  // zoomed in (zoom > 1) a single-finger drag panes via onPanChange. We
  // track whether the gesture actually MOVED so a tap-and-release at the
  // same point still reaches the SVG's onClick (= stage-select / meet pin).
  const gestureRef = React.useRef({ mode: null, startDist: 0, startZoom: 1, startPanX: 0, startPanY: 0, startTouchX: 0, startTouchY: 0, moved: false });
  const _pinchDist = (touches) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };
  const onTouchStart = (e) => {
    const g = gestureRef.current;
    g.moved = false;
    if (e.touches.length >= 2) {
      g.mode = "pinch";
      g.startDist = _pinchDist(e.touches);
      g.startZoom = zoom;
    } else if (e.touches.length === 1 && zoom > 1) {
      g.mode = "pan";
      g.startTouchX = e.touches[0].clientX;
      g.startTouchY = e.touches[0].clientY;
      g.startPanX = pan.x;
      g.startPanY = pan.y;
    } else {
      g.mode = null;
    }
  };
  const onTouchMove = (e) => {
    const g = gestureRef.current;
    if (g.mode === "pinch" && e.touches.length >= 2) {
      e.preventDefault?.();
      const d = _pinchDist(e.touches);
      if (g.startDist <= 0) return;
      const next = Math.max(zoomMin, Math.min(zoomMax, g.startZoom * (d / g.startDist)));
      g.moved = true;
      onZoomChange?.(+next.toFixed(3));
    } else if (g.mode === "pan" && e.touches.length === 1) {
      const dx = e.touches[0].clientX - g.startTouchX;
      const dy = e.touches[0].clientY - g.startTouchY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) g.moved = true;
      onPanChange?.({ x: g.startPanX + dx, y: g.startPanY + dy });
    }
  };
  const onTouchEnd = () => { gestureRef.current.mode = null; };
  const guardedClick = (e) => {
    // If the user pinched or panned, swallow the synthetic click that fires
    // after touchend so we don't accidentally drop a meet pin or select a
    // stage at the gesture's release point.
    if (gestureRef.current.moved) return;
    onClick?.(e);
  };

  // ── Viewport-fill geometry (v237) ────────────────────────────────────────
  // The map is authored in a square 0–100 space, but the container is a tall
  // phone viewport. A square viewBox with `meet` therefore rendered the art at
  // 430×430 inside 430×932 and left 52% of the screen as flat #060412 — the
  // "too small" complaint from 2026-05-13, never actually fixed (the old
  // xMidYMin comment only MOVED the band to the bottom, and the claim that the
  // search sheet covers it is false: the band measured 480px, the sheet ~150px).
  //
  // Worse, the HTML overlays (stage pills, friends, avatar) position by `%` of
  // the CONTAINER while the SVG art only occupied the top 430px of it, so the
  // two coordinate systems diverged: 3 of EDC's 9 stage labels rendered BELOW
  // the art entirely, floating on black (WASTELAND 531px, BASSPOD 538px,
  // CIRCUIT GROUNDS 559px, against an art bottom of 452px).
  //
  // Fix: give the viewBox the CONTAINER's aspect ratio so the SVG content box
  // and the container are the same rectangle — then `%` overlays and SVG units
  // finally describe the same space. The 0–100 map is centred inside the taller
  // viewBox via `yOff`, and `mapY()` applies the identical offset to every HTML
  // overlay. One offset, both systems.
  const boxRef = React.useRef(null);
  const [box, setBox] = React.useState({ w: 0, h: 0 });

  // #357: the avatar chip is centred over its dot, so a dot near the map's
  // edge (a live fix at ACL's west side) pushed half the chip off screen
  // (x = -11.5 at 393 wide). After every render, and after the zoom/pan/
  // compass transition settles, measure the chip on screen and shift it back
  // inside the visible map with a 4 px margin. The shift is converted into
  // the map's rotated, zoomed frame (the chip's parent), so it moves straight
  // across the screen at any compass heading and zoom.
  const clampAvatarChip = React.useCallback(() => {
    const boxEl = boxRef.current;
    const chip = boxEl && boxEl.querySelector("[data-avatar-label]");
    if (!chip) return;
    chip.style.translate = "";
    const r = chip.getBoundingClientRect(), b = boxEl.getBoundingClientRect();
    const vw = window.innerWidth || document.documentElement.clientWidth || b.right;
    const dx = _chipShift(r.left, r.right, Math.max(b.left, 0) + 4, Math.min(b.right, vw) - 4);
    if (!dx) return;
    const t = (-mapRotate * Math.PI) / 180, z = zoom || 1;
    chip.style.translate = `${(dx * Math.cos(t)) / z}px ${(dx * Math.sin(t)) / z}px`;
  }, [mapRotate, zoom]);
  React.useLayoutEffect(() => { clampAvatarChip(); });
  React.useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setBox(p => (Math.abs(p.w - r.width) < 0.5 && Math.abs(p.h - r.height) < 0.5)
          ? p : { w: r.width, h: r.height });
      }
    };
    read();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", read);
      return () => window.removeEventListener("resize", read);
    }
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Never shorter than the authored square, so a wide/landscape container keeps
  // the old behaviour instead of cropping the festival.
  const VB_H = (box.w > 0 && box.h > 0) ? Math.max(100, (100 * box.h) / box.w) : 100;
  const yOff = (VB_H - 100) / 2;
  // Map-space y (0–100) → percentage of the container, matching the SVG exactly.
  const mapY = (y) => ((Number(y) + yOff) / VB_H) * 100;

  // The anchor rules above place a pill from its stage's map position, which
  // cannot know the pill's width, pan or zoom, so a side-anchored pill could
  // still run past the edge ("★ LUCIANO · NOW" at 203–346px on a 320px map).
  // Measure after layout and slide each pill back inside the map's box. The
  // nudge sits after the counter-rotation, so it is screen-horizontal; divide
  // by the zoom so it moves the rendered pill by exactly the overshoot.
  React.useLayoutEffect(() => {
    const box = boxRef.current; if (!box) return;
    const br = box.getBoundingClientRect(), pad = 6;
    for (const p of box.querySelectorAll("[data-stage-pill]")) {
      // The pill transitions `all`: measured mid-transition, a reset reads the
      // old nudged box and the nudge flips off on the next render. Suspend it.
      const t = p.style.transition; p.style.transition = "none";
      p.style.setProperty("--pill-nudge", "0px");
      const r = p.getBoundingClientRect(), k = (p.offsetWidth && r.width / p.offsetWidth) || 1;
      const dx = r.left < br.left + pad ? br.left + pad - r.left : r.right > br.right - pad ? br.right - pad - r.right : 0;
      if (dx) p.style.setProperty("--pill-nudge", `${dx / k}px`);
      void p.offsetWidth; p.style.transition = t;
    }
  });

  return (
    <div ref={boxRef} style={{
      position: "absolute", inset: 0, overflow: "hidden",
      background: "var(--paper)",
      touchAction: "none",
    }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
    <div onTransitionEnd={clampAvatarChip} style={{
      position: "absolute", inset: 0,
      transform: `${compass ? `rotate(${mapRotate}deg) ` : ""}translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
      transformOrigin: "50% 50%",
      // Linear (not ease) so heading changes feel responsive like a real
      // compass needle rather than spongy. The zoom/pan transform shares
      // the same wrapper so they compose cleanly with compass rotation.
      transition: gestureRef.current.mode ? "none" : "transform 0.18s linear",
      willChange: "transform",
    }}>
      {/* viewBox now carries the CONTAINER's aspect ratio (see the geometry note
          above), so the SVG content box === the container box. There is no
          letterbox left to anchor, which is why this is xMidYMid again: `meet`
          and `slice` are equivalent when the ratios match. The whole festival
          stays visible (no cropping) and the space that used to be flat #060412
          is now filled by the ground gradient below. */}
      <svg viewBox={`0 0 100 ${VB_H}`} width="100%" height="100%" preserveAspectRatio="xMidYMid meet"
        onClick={guardedClick}
        style={{ position: "absolute", inset: 0, cursor: meetMode ? "crosshair" : "default", display: "block" }}>
        <defs>
          {/* Night sky ground — deepest at edges, slightly less dark at center */}
          <radialGradient id="mapGround" cx="50%" cy="48%" r="72%">
            <stop offset="0%"   stopColor="#130b28"/>
            <stop offset="55%"  stopColor="#0c0820"/>
            <stop offset="100%" stopColor="#060412"/>
          </radialGradient>
          {/* Purple–teal nebula wash over the infield */}
          <radialGradient id="infieldGlow" cx="50%" cy="50%" r="55%">
            <stop offset="0%"   stopColor="rgba(120,60,210,0.22)"/>
            <stop offset="60%"  stopColor="rgba(60,30,120,0.08)"/>
            <stop offset="100%" stopColor="rgba(0,0,0,0)"/>
          </radialGradient>
          {/* Warm amber glow at exact infield center for Daisy Lane plaza */}
          <radialGradient id="daisyGlow" cx="50%" cy="50%" r="60%">
            <stop offset="0%"   stopColor="rgba(240,160,40,0.18)"/>
            <stop offset="100%" stopColor="rgba(240,160,40,0)"/>
          </radialGradient>
          {/* Rainbow LED ring — unchanged, looks great on dark bg */}
          <linearGradient id="ledring" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%"   stopColor="#e85d2e"/>
            <stop offset="20%"  stopColor="#f59a36"/>
            <stop offset="40%"  stopColor="#22c55e"/>
            <stop offset="60%"  stopColor="#38bdf8"/>
            <stop offset="80%"  stopColor="#a78bfa"/>
            <stop offset="100%" stopColor="#ec4899"/>
          </linearGradient>
          {/* Strong glow for stage markers on dark background */}
          <filter id="stageglow" x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="2.2" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          {/* Soft outer bloom for star twinkle */}
          <filter id="starbloom" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="0.5" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        {/* Ground fills the ENTIRE viewBox, not just the authored square, so the
            space above/below the festival is night sky rather than flat #060412. */}
        <rect x="0" y="0" width="100" height={VB_H} fill="url(#mapGround)"/>

        {/* Everything below is authored in 0–100 map space; this one translate
            centres it in the taller viewBox. `mapY()` applies the SAME offset to
            the HTML overlays, which is what keeps pills glued to their stages. */}
        <g transform={`translate(0 ${yOff})`}>

        {/* Festival-specific map background */}
        {FESTIVAL_CONFIG.mapStyle === "image-overlay" && FESTIVAL_CONFIG.mapImage ? (<>
          <defs>
            <filter id="mapClean" colorInterpolationFilters="sRGB">
              <feColorMatrix type="saturate" values="0.55"/>
              <feColorMatrix type="matrix" values="1.02 0.04 0 0 0.03  0 1.0 0.02 0 0.02  0 0 0.96 0 0.01  0 0 0 1 0"/>
            </filter>
            <linearGradient id="mapFadeL" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#e8dfcf" stopOpacity="0.96"/>
              <stop offset="0.35" stopColor="#e8dfcf" stopOpacity="0.7"/>
              <stop offset="0.65" stopColor="#e8dfcf" stopOpacity="0.15"/>
              <stop offset="1" stopColor="#e8dfcf" stopOpacity="0"/>
            </linearGradient>
            <linearGradient id="mapFadeB" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e8dfcf" stopOpacity="0"/>
              <stop offset="0.7" stopColor="#e8dfcf" stopOpacity="0"/>
              <stop offset="0.88" stopColor="#e8dfcf" stopOpacity="0.5"/>
              <stop offset="1" stopColor="#e8dfcf" stopOpacity="0.92"/>
            </linearGradient>
            <linearGradient id="mapFadeT" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#e8dfcf" stopOpacity="0.8"/>
              <stop offset="0.12" stopColor="#e8dfcf" stopOpacity="0.3"/>
              <stop offset="0.25" stopColor="#e8dfcf" stopOpacity="0"/>
            </linearGradient>
            <radialGradient id="mapVignette" cx="50%" cy="45%" r="52%">
              <stop offset="0" stopColor="#000" stopOpacity="0"/>
              <stop offset="0.7" stopColor="#000" stopOpacity="0"/>
              <stop offset="1" stopColor="#1a120d" stopOpacity="0.28"/>
            </radialGradient>
            <linearGradient id="parkScrim" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0.74" stopColor="#0a0f0b" stopOpacity="0"/>
              <stop offset="1" stopColor="#0a0f0b" stopOpacity="0.8"/>
            </linearGradient>
          </defs>
          {FESTIVAL_CONFIG.mapTheme === "park" ? (<>
            {/* Clean park map (ACL) — the official patron map, processed into a
                square asset (legend/title removed, dark letterbox baked in).
                Render crisp + full-bleed; just a soft vignette and a bottom
                scrim so the place card stays legible over it. */}
            <rect x="0" y="0" width="100" height="100" fill="var(--paper)"/>
            <image href={FESTIVAL_CONFIG.mapImage} x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice"/>
            <rect x="0" y="0" width="100" height="100" fill="url(#mapVignette)"/>
            <rect x="0" y="0" width="100" height="100" fill="url(#parkScrim)"/>
          </>) : (<>
            <rect x="0" y="0" width="100" height="100" fill="var(--paper-2)"/>
            <image href={FESTIVAL_CONFIG.mapImage} x="0" y="0" width="100" height="100" preserveAspectRatio="xMidYMid slice" opacity="0.82" filter="url(#mapClean)"/>
            <rect x="0" y="0" width="22" height="100" fill="url(#mapFadeL)"/>
            <rect x="0" y="0" width="100" height="100" fill="url(#mapFadeB)"/>
            <rect x="0" y="0" width="100" height="100" fill="url(#mapFadeT)"/>
            <rect x="0" y="0" width="100" height="100" fill="url(#mapVignette)"/>
            <rect x="0" y="0" width="100" height="100" fill="rgba(247,237,224,0.06)"/>
          </>)}
        </>) : (<>
        {/* Night sky base */}
        {/* (ground moved above the translate group so it fills the whole viewBox) */}

        {/* Starfield — pre-computed positions, no re-render flicker */}
        <g filter="url(#starbloom)">
          {stars.map((st, i) => (
            <circle key={i} cx={st.x} cy={st.y} r={st.r} fill="var(--ink)" opacity={st.op}/>
          ))}
        </g>

        {/* LVMS tri-oval track — LED ring blazes bright on dark sky */}
        <path d="M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z"
          fill="rgba(20,12,40,0.6)" stroke="rgba(180,140,255,0.12)" strokeWidth="3.2"/>
        <path d="M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z"
          fill="none" stroke="url(#ledring)" strokeWidth="1.2" opacity="0.95"/>
        <path d="M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z"
          fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="0.3"/>
        <path d="M 47 19 L 53 19 A 31 31 0 0 1 53 81 Q 51.5 82.5 50 84 Q 48.5 82.5 47 81 A 31 31 0 0 1 47 19 Z"
          fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="0.22" strokeDasharray="1 1.5"/>
        {/* Start/finish stripe */}
        <line x1="50" y1="89.4" x2="50" y2="91.6" stroke="rgba(255,255,255,0.6)" strokeWidth="0.55" strokeLinecap="round"/>
        <line x1="49" y1="90.5" x2="51" y2="90.5" stroke="rgba(0,0,0,0.9)" strokeWidth="0.45" strokeLinecap="round"/>

        {/* Infield nebula glow */}
        <ellipse cx="50" cy="50" rx="38" ry="30" fill="url(#infieldGlow)"/>
        {/* Daisy Lane plaza warm amber center glow */}
        <rect x="37" y="43" width="26" height="16" rx="4" fill="url(#daisyGlow)" opacity="0.85"/>

        {/* Crowd heatmap — estimated density per stage based on lineup tiers.
            Gaussian-blurred circles shift amber→orange→red with crowd level. */}
        {showHeat && (() => {
          const nowMin = toNightMin(NOW.time);
          return (
            <g>
              <defs>
                <filter id="crowdBlur" x="-80%" y="-80%" width="260%" height="260%">
                  <feGaussianBlur in="SourceGraphic" stdDeviation="4.5"/>
                </filter>
              </defs>
              <g filter="url(#crowdBlur)">
                {stages.map(s => {
                  const d = _crowdDensity(s.id, nowMin);
                  if (d < 0.06) return null;
                  const r   = 5 + d * 11;
                  const col = d > 0.72 ? "#ef4444"
                            : d > 0.44 ? "#f97316"
                            : "#fbbf24";
                  return (
                    <circle key={s.id} cx={s.x} cy={s.y} r={r}
                      fill={col} opacity={0.28 + d * 0.38}/>
                  );
                })}
              </g>
            </g>
          );
        })()}

        {/* Pedestrian arteries — glowing white paths on night sky */}
        <path d="M50,16 Q50,50 50,84" stroke="rgba(255,255,255,0.06)" strokeWidth="3.4" fill="none" strokeLinecap="round"/>
        <path d="M50,16 Q50,50 50,84" stroke="rgba(255,255,255,0.18)" strokeWidth="0.55" fill="none" strokeLinecap="round" strokeDasharray="1.2 1.6"/>
        <path d="M16,50 Q50,52 84,50" stroke="rgba(255,255,255,0.05)" strokeWidth="2.4" fill="none" strokeLinecap="round"/>
        <path d="M16,50 Q50,52 84,50" stroke="rgba(255,255,255,0.14)" strokeWidth="0.45" fill="none" strokeLinecap="round" strokeDasharray="1.2 1.6"/>
        <path d="M28,28 Q38,38 50,51" stroke="rgba(255,255,255,0.08)" strokeWidth="0.4" fill="none" strokeLinecap="round" strokeDasharray="0.8 1.2"/>
        <path d="M72,28 Q62,38 50,51" stroke="rgba(255,255,255,0.08)" strokeWidth="0.4" fill="none" strokeLinecap="round" strokeDasharray="0.8 1.2"/>

        {/* Daisy Lane central plaza — glowing ember on dark sky */}
        <rect x="37" y="43" width="26" height="16" fill="rgba(232,93,46,0.10)" stroke="rgba(232,93,46,0.55)" strokeWidth="0.35" rx="2.5"/>
        <circle cx="50" cy="51" r="3.5" fill="none" stroke="rgba(232,93,46,0.4)" strokeWidth="0.35"/>
        <circle cx="50" cy="51" r="1.4" fill="rgba(240,160,60,1)">
          <animate attributeName="r" values="1.0;1.6;1.0" dur="3s" repeatCount="indefinite"/>
          <animate attributeName="opacity" values="0.9;1;0.9" dur="3s" repeatCount="indefinite"/>
        </circle>

        {/* Entrance gates — bright green on dark, easy to spot */}
        {[
          { id: "S",  x: 76, y: 16 },
          { id: "CD", x:  8, y: 50 },
          { id: "P",  x: 18, y: 84 },
        ].map(g => (
          <g key={g.id}>
            <circle cx={g.x} cy={g.y} r="2.8" fill="rgba(34,197,94,0.22)"/>
            <circle cx={g.x} cy={g.y} r="1.5" fill="var(--signal-ink)" stroke="rgba(255,255,255,0.95)" strokeWidth="0.35"/>
            <circle cx={g.x} cy={g.y} r="0.5" fill="var(--ink)"/>
          </g>
        ))}
        </>)}

        {/* Amenity markers — only shown when search sheet is expanded (Find
            Nearby mode). Otherwise they add visual noise over the map. */}
        {!meetMode && showAmenities && (typeof AMENITIES !== "undefined" ? AMENITIES : [])
          .filter(a => !amenityFilter || a.type === amenityFilter)
          .map(a => {
          const cfg = AMENITY_STYLE[a.type] || { color: "var(--paper)", letter: "" };
          return (
            <g key={a.id} data-amenity={a.type}>
              <circle cx={a.x} cy={a.y} r="1.4" fill={cfg.color} opacity="0.92" stroke="var(--ink)" strokeWidth="0.22"/>
              {cfg.letter && (
                <text x={a.x} y={a.y + 0.65} textAnchor="middle" fontSize="1.8"
                  fill={cfg.ink} fontFamily="Geist Mono, monospace" fontWeight="900">
                  {cfg.letter}
                </text>
              )}
            </g>
          );
        })}

        {/* Route line to selected stage or meet point */}
        {!avatar.unplaced && (sel || meetTarget) && (() => {
          const target = meetTarget || sel;
          const c = meetTarget ? "#e85d2e" : "#e85d2e";
          return (
            <g>
              <path d={`M ${avatar.x},${avatar.y} L ${target.x},${target.y}`}
                stroke={c} strokeWidth="2.6" fill="none" strokeLinecap="round" opacity="0.18"/>
              <path d={`M ${avatar.x},${avatar.y} L ${target.x},${target.y}`}
                stroke={c} strokeWidth="0.85" fill="none" strokeLinecap="round" strokeDasharray="2.2 1.6"/>
            </g>
          );
        })()}

        {/* Stage markers */}
        {stages.map(s => {
          const on = s.id === selected;
          const r = 2.8 + (s.size - 1) * 1.1;
          // On the photographic park map, glow blobs look blown-out — use a
          // crisp Mobbin-style pin instead. EDC's dark aerial keeps the glow.
          const isPark = FESTIVAL_CONFIG.mapTheme === "park";
          const pinR = 2.1 + (s.size - 1) * 0.5;
          const savedHere = savedByStage[s.id];
          const liveArtist = typeof ARTISTS !== "undefined"
            ? activeLineup().find(a => a.stage === s.id && isSetLive(a)) : null;
          const energyR = liveArtist ? (liveArtist.tier === 3 ? 12 : liveArtist.tier === 2 ? 9 : 6) : 0;
          return (
            <g key={s.id} role="button" tabIndex={0} aria-label={`${s.name} stage`}
              style={{ cursor: "pointer" }}
              onClick={(e) => { e.stopPropagation(); onPickStage(s.id); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPickStage(s.id); } }}>
              {liveArtist && !on && (<>
                <circle cx={s.x} cy={s.y} r={r + 2} fill="none" stroke={s.color} strokeWidth="0.4" opacity="0.7">
                  <animate attributeName="r" values={`${r + 2};${r + energyR};${r + 2}`} dur={liveArtist.tier === 3 ? "1.8s" : "2.4s"} repeatCount="indefinite"/>
                  <animate attributeName="opacity" values="0.6;0;0.6" dur={liveArtist.tier === 3 ? "1.8s" : "2.4s"} repeatCount="indefinite"/>
                </circle>
                <circle cx={s.x} cy={s.y} r={r + 1} fill="none" stroke={s.color} strokeWidth="0.25" opacity="0.4">
                  <animate attributeName="r" values={`${r + 1};${r + energyR * 0.6};${r + 1}`} dur="3s" repeatCount="indefinite"/>
                  <animate attributeName="opacity" values="0.4;0;0.4" dur="3s" repeatCount="indefinite"/>
                </circle>
              </>)}
              {on && (
                <circle cx={s.x} cy={s.y} r={r + 1} fill="none" stroke={s.color} strokeWidth="0.5" opacity="0.9">
                  <animate attributeName="r" values={`${r};${r+6};${r}`} dur="2s" repeatCount="indefinite"/>
                  <animate attributeName="opacity" values="0.8;0;0.8" dur="2s" repeatCount="indefinite"/>
                </circle>
              )}
              {!isPark && (
                <circle cx={s.x} cy={s.y} r={r + 2.4} fill={s.color} opacity={on ? 0.32 : liveArtist ? 0.22 : 0.14} filter="url(#stageglow)"/>
              )}
              {isPark ? (
                <g>
                  <circle cx={s.x} cy={s.y} r={pinR + 0.5} fill="rgba(10,15,11,0.5)"/>
                  <circle cx={s.x} cy={s.y} r={pinR} fill={s.color} stroke="var(--ink)" strokeWidth={on ? 0.7 : 0.5}/>
                  <circle cx={s.x} cy={s.y} r={pinR * 0.34} fill="var(--ink)"/>
                </g>
              ) : (
                <StageIcon id={s.id} cx={s.x} cy={s.y} r={r} on={on} color={s.color}/>
              )}
              {/* Gold ★ pin if the user has an upcoming saved set on this stage */}
              {savedHere && (
                <g transform={`translate(${s.x + r * 0.85}, ${s.y - r * 0.85})`}>
                  <circle r="1.9" fill="rgba(13,8,4,0.85)" stroke="var(--signal-ink)" strokeWidth="0.25"/>
                  <text y="0.85" textAnchor="middle" fontSize="2.4" fontWeight="900" fill="var(--signal-ink)"
                    fontFamily="Geist Mono, monospace">★</text>
                </g>
              )}
            </g>
          );
        })}

        {/* Crew proximity glow — shared ring when you and a friend are near the same spot */}
        {!avatar.unplaced && friends.map(f => {
          const dist = Math.hypot(f.x - avatar.x, f.y - avatar.y);
          if (dist > 8) return null;
          const mx = (f.x + avatar.x) / 2, my = (f.y + avatar.y) / 2;
          return (
            <circle key={`prox-${f.id}`} cx={mx} cy={my} r="5" fill="none" stroke={f.color} strokeWidth="0.4" opacity="0.5">
              <animate attributeName="r" values="3;7;3" dur="2.5s" repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0.5;0.1;0.5" dur="2.5s" repeatCount="indefinite"/>
            </circle>
          );
        })}

        {/* Friends */}
        {friends.map(f => {
          const focused = meetGroup.includes(f.id);
          const nearby = !avatar.unplaced && Math.hypot(f.x - avatar.x, f.y - avatar.y) <= 8;
          return (
            <g key={f.id}>
              <circle cx={f.x} cy={f.y} r="2.5" fill={f.color} opacity={nearby ? 0.35 : 0.22}>
                <animate attributeName="r" values={nearby ? "2.5;4;2.5" : "2;3.5;2"} dur={nearby ? "1.8s" : "2.8s"} repeatCount="indefinite"/>
              </circle>
              <circle cx={f.x} cy={f.y} r={focused ? 1.8 : 1.5} fill={f.avatarTone} stroke={nearby ? "#fff" : "rgba(255,255,255,0.9)"} strokeWidth={nearby ? 0.7 : 0.5}/>
            </g>
          );
        })}

        {/* Meet pin */}
        {meetMode && meetTarget && (
          <g>
            <circle cx={meetTarget.x} cy={meetTarget.y} r="3" fill="none" stroke="var(--signal-ink)" strokeWidth="0.6" opacity="0.8">
              <animate attributeName="r" values="1.5;5.5;1.5" dur="1.4s" repeatCount="indefinite"/>
              <animate attributeName="opacity" values="0.9;0;0.9" dur="1.4s" repeatCount="indefinite"/>
            </circle>
            <circle cx={meetTarget.x} cy={meetTarget.y} r="1.6" fill="var(--signal-ink)" stroke="var(--ink)" strokeWidth="0.5"/>
          </g>
        )}

        {/* Walking route line — animated dashed path from avatar to selected stage */}
        {!avatar.unplaced && selected && !meetMode && (() => {
          const target = stages.find(s => s.id === selected);
          if (!target) return null;
          const dist = Math.hypot(target.x - avatar.x, target.y - avatar.y);
          if (dist < 4) return null;
          const mid1x = avatar.x + (target.x - avatar.x) * 0.33 + (Math.random() > 0.5 ? 3 : -3);
          const mid1y = avatar.y + (target.y - avatar.y) * 0.33;
          const mid2x = avatar.x + (target.x - avatar.x) * 0.66;
          const mid2y = avatar.y + (target.y - avatar.y) * 0.66 + (Math.random() > 0.5 ? 2 : -2);
          // ⛔ This line used to compute its OWN eta: read WALK_PAIRS directly,
          // fall through to `dist * 0.4`, and paint the result. That fallback
          // is art-coordinate arithmetic (#97) scaled by a constant measured at
          // EDC Las Vegas, and it never asked readoutHonest() — so every
          // festival whose pairs miss the table, which is all of them but EDC
          // LV, drew an invented number over the route line. walkMinsLabel's
          // "EVERY walk readout funnels through here" was simply false.
          // It funnels now: a label, or no label at all.
          const etaLabel = walkMinsLabel(computeWalkRange(avatar, target, dist, NOW.time));
          return (
            <g>
              <path d={`M${avatar.x},${avatar.y} C${mid1x},${mid1y} ${mid2x},${mid2y} ${target.x},${target.y}`}
                fill="none" stroke={target.color} strokeWidth="0.6" strokeDasharray="2 2" opacity="0.6">
                <animate attributeName="stroke-dashoffset" values="0;-8" dur="1.5s" repeatCount="indefinite"/>
              </path>
              {etaLabel && (
                <text x={(avatar.x + target.x) / 2} y={(avatar.y + target.y) / 2 - 2}
                  textAnchor="middle" fontSize="3" fontFamily="Geist Mono, monospace" fontWeight="700"
                  fill={target.color} opacity="0.85"
                >{etaLabel} MIN</text>
              )}
            </g>
          );
        })()}

        {/* Avatar — you. Not drawn for a live fix the art cannot place (#311). */}
        {!avatar.unplaced && <g>
          <path d={`M${avatar.x},${avatar.y}
                    L${avatar.x + Math.cos(heading - 0.38) * 6.5},${avatar.y + Math.sin(heading - 0.38) * 6.5}
                    L${avatar.x + Math.cos(heading + 0.38) * 6.5},${avatar.y + Math.sin(heading + 0.38) * 6.5} Z`}
            fill="var(--signal-ink)" opacity="0.3"/>
          <circle cx={avatar.x} cy={avatar.y} r="3.2" fill="var(--signal-ink)" opacity="0.22">
            <animate attributeName="r" values="2.5;4.5;2.5" dur="2.2s" repeatCount="indefinite"/>
          </circle>
          <circle data-avatar-dot cx={avatar.x} cy={avatar.y} r="1.8" fill="var(--signal-ink)" stroke="rgba(255,255,255,0.95)" strokeWidth="0.6"/>
          <circle cx={avatar.x} cy={avatar.y} r="0.7" fill="var(--ink)"/>
        </g>}
        </g>
      </svg>

      {/* HTML label overlay. Every child places itself with `mapY()`, which
          already carries the offset that centres the 0–100 map in a viewBox as
          tall as the CONTAINER. So in a portrait container this box has to be
          the container itself. It used to stay the centred square from before
          `mapY()` existed, which applied the centring twice: everything off the
          map's middle row was pulled toward it (the YOU label sat ~85 px above
          its dot in a bottom corner, and stage pills drifted off their pins).
          A container no taller than wide has no offset (VB_H is 100), and
          keeps the square. */}
      <div data-map-html-overlay style={{
        position: "absolute", left: 0, width: "100%", pointerEvents: "none",
        ...(VB_H > 100 ? { top: 0, height: "100%" }
                       : { top: "50%", aspectRatio: "1 / 1", transform: "translateY(-50%)" }),
      }}>
        {/* Place labels and entrance gates, PER FESTIVAL. This used to be a
            hardcoded Las Vegas block behind `mapTheme !== "park"`, so any
            festival that was not themed "park" drew EDC's Daisy Lane and
            EDC's gates over its own site. A festival now gets these only by
            declaring them. */}
        {(FESTIVAL_CONFIG.placeLabel || (FESTIVAL_CONFIG.gates || []).length > 0) && (<>
        {FESTIVAL_CONFIG.placeLabel && <div style={{
          position: "absolute", left: "50%", top: `${mapY(43)}%`,
          transform: "translate(-50%, -130%)",
          fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 2.2, fontWeight: 700,
          color: "rgba(var(--signal-rgb),0.85)",
        }}>{FESTIVAL_CONFIG.placeLabel}</div>}

        {/* Entrance gate labels */}
        {(FESTIVAL_CONFIG.gates || []).map((g, i) => (
          <div key={i} style={{
            position: "absolute", left: `${g.x}%`, top: `${mapY(g.y)}%`,
            transform: `translate(-50%, -50%)${counterRot}`,
            fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.4, fontWeight: 700,
            color: "rgba(var(--signal-rgb),0.92)",
            textShadow: "0 0 8px rgba(var(--signal-rgb),0.5)",
            whiteSpace: "nowrap", pointerEvents: "none",
          }}>{g.label}</div>
        ))}

        {/* Named landmarks + walkways from the official patron map.
            Hidden by default; toggle "Landmark labels" in the More menu.
            Per-festival via FESTIVAL_CONFIG.landmarks — this was an inline
            EDC-only array, duplicated in RealMap, drawn on every festival. */}
        {showLabels && (FESTIVAL_CONFIG.landmarks || []).map((lm, i) => (
          <div key={i} style={{
            position: "absolute", left: `${lm.x}%`, top: `${mapY(lm.y)}%`,
            transform: `translate(-50%, -50%) rotate(${lm.rot}deg)`,
            fontFamily: "Geist Mono, monospace",
            fontSize: lm.size, letterSpacing: lm.ls, fontWeight: 700,
            color: lm.color,
            textShadow: "0 1px 6px rgba(var(--shade-rgb),0.8)",
            whiteSpace: "nowrap", pointerEvents: "none",
          }}>{lm.label}</div>
        ))}
        </>)}

        {stages.map(s => {
          const on = s.id === selected;
          // Map artwork that PRINTS its own stage names doesn't need ours.
          // ACL's park map always did; edc-map-2026.jpg does too (it prints
          // all nine in display type), so the old "EDC's text-free aerial"
          // exemption is retired — the flag now names the actual property
          // instead of leaning on the theme.
          //
          // The pill that survives is the one the poster CANNOT print: YOUR
          // next set here, and how long you have. Everything else goes quiet
          // — the artwork is already the label layer.
          //
          // Labelling every live stage instead was tried and reverted: artist
          // names run to ~22 characters where stage names run to ~10, so nine
          // of them collided into an unreadable pile in the middle of the map.
          // That trades duplication for clutter, which is the same complaint.
          const savedHere = savedByStage[s.id];
          const label = on ? s.name.toUpperCase()
            : !artPrintsStageNames ? s.name.toUpperCase()
            : savedHere ? `★ ${_pillName(savedHere.artist.name)}${
                savedHere.isLive ? " · NOW"
                : savedHere.minsUntil <= 90 ? ` · ${savedHere.minsUntil}M` : ""}`
            : null;
          if (label === null) return null;
          const liveArtist = savedHere?.isLive ? savedHere.artist : null;
          // Edge-aware anchor: edge stages prefer vertical anchors (N/S) so
          // their labels don't collide with the central Rainbow Road / plaza
          // landmarks. Pure top/bottom edges fall back to inward push.
          const anchor = (() => {
            // A festival whose real layout puts two stages a few units apart
            // (Ultra's Live/Cove and UMF Radio/Oasis, 40-60 m on the ground)
            // names the side per stage; the geometric guess sends both one way.
            if (/^[NSEW]$/.test(s.labelAnchor || "")) return s.labelAnchor;
            const edgeX = s.x < 22 || s.x > 78;
            if (edgeX) {
              // Mid-height edge (cosmic / neon): push UP, away from the busy
              // y≈50 corridor and the central Daisy Lane plaza.
              if (s.y >= 40 && s.y <= 60) return "N";
              if (s.y > 60) return "S";
              return "N";
            }
            if (s.y < 22) return "S";   // far north → label south of dot
            if (s.y > 78) return "N";   // far south → label north of dot
            // Never point a side anchor AT the nearest edge — an "E" label on
            // a stage two-thirds across runs straight off the viewport, which
            // is what clipped "QUANTUM…" and "NEO…" mid-word. Flip it inward.
            const a = anchorFor(s);
            if (a === "E" && s.x > 62) return "W";
            if (a === "W" && s.x < 38) return "E";
            return a;
          })();
          const pos = { left: `${s.x}%`, top: `${mapY(s.y)}%` };
          const off = 18;
          // Edge-flip. A pill centred on a stage near either margin used to
          // run off-screen ("QUANTUM…", "NEO…" were clipped mid-word). Slide
          // the anchor point across the pill as the stage approaches an edge:
          // centred in the middle of the map, left-aligned at the left
          // margin, right-aligned at the right — no measuring required.
          const hx = Math.max(0, Math.min(1, (s.x - 8) / 84));
          const shiftX = `${(-hx * 100).toFixed(1)}%`;
          const tx = {
            N: { transform: `translate(${shiftX}, calc(-100% - ${off}px))${counterRot} translateX(var(--pill-nudge, 0px))` },
            S: { transform: `translate(${shiftX}, ${off}px)${counterRot} translateX(var(--pill-nudge, 0px))` },
            E: { transform: `translate(${off}px, -50%)${counterRot} translateX(var(--pill-nudge, 0px))` },
            W: { transform: `translate(calc(-100% - ${off}px), -50%)${counterRot} translateX(var(--pill-nudge, 0px))` },
          }[anchor];
          return (
            <div key={s.id} data-stage-pill role="button" tabIndex={0} aria-label={`${s.name} stage`}
              onClick={(e) => { e.stopPropagation(); onPickStage(s.id); }}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onPickStage(s.id); } }}
              style={{
                position: "absolute", ...pos, ...tx,
                pointerEvents: "auto", cursor: "pointer",
                // Off: the map's glass surface, so it follows the mode. On: the
                // stage's own colour, with whichever ink reads on it.
                background: on ? s.color : "rgba(var(--glass),0.92)",
                color: on ? _inkOnHex(s.color) : "var(--ink)",
                border: `1px solid ${on ? s.color : "var(--line-2)"}`,
                padding: on ? "4px 10px" : "3px 9px",
                borderRadius: 999,
                fontFamily: "Geist Mono, monospace",
                fontSize: on ? 9.5 : 8.5,
                letterSpacing: 1.2, fontWeight: 700,
                // A saved set's full name ("INTERPLANETARY CRIMINAL B2B MAIN
                // PHASE · 30M") wraps inside a bounded pill rather than running
                // off a 320px map; max-content keeps an edge stage's pill from
                // collapsing to the sliver of width left of its anchor.
                width: "max-content", maxWidth: "min(46vw, 170px)",
                whiteSpace: "normal", overflowWrap: "anywhere", lineHeight: 1.35,

                boxShadow: on
                  ? `0 4px 18px ${s.color}66, 0 0 8px ${s.color}33`
                  : "0 1px 0 rgba(0,0,0,0.4), 0 2px 12px rgba(0,0,0,0.5)",
                transition: "all 0.15s",
              }}>
              <span style={{
                display: "inline-block", width: 6, height: 6, borderRadius: 6,
                background: on ? "var(--ink)" : s.color, marginRight: 6,
                verticalAlign: "1px",
                animation: liveArtist && !on ? "pulse 1.6s infinite" : "none",
              }}/>
              {label}
            </div>
          );
        })}

        {friends.map(f => meetGroup.includes(f.id) && (
          <div key={f.id} style={{
            position: "absolute", left: `${f.x}%`, top: `${mapY(f.y)}%`,
            transform: `translate(-50%, 14px)${counterRot}`,
            background: f.color, color: _inkOnHex(f.color),
            padding: "2px 7px", borderRadius: 999,
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            boxShadow: `0 3px 10px ${f.color}66`, pointerEvents: "none",
          }}>
            {f.name.toUpperCase()}
          </div>
        ))}

        {crewFriends.map(f => {
          const seen    = formatLastSeen(f.ts);
          const initial = (f.name?.[0] || "?").toUpperCase();
          const atStage = f.stageId ? stages.find(s => s.id === f.stageId) : null;
          return (
            <div key={`crew-${f.id}`} style={{
              position: "absolute", left: `${f.x}%`, top: `${mapY(f.y)}%`,
              transform: `translate(-50%, calc(-100% - 4px))${counterRot}`,
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              pointerEvents: "none",
              opacity: seen.freshness === "cold" ? 0.78 : 1,
            }}>
              {/* Avatar circle — Instagram-style, color background, serif initial */}
              <div style={{
                width: 32, height: 32, borderRadius: 999,
                background: f.color,
                border: "2px solid rgba(var(--ink-rgb),0.95)",
                boxShadow: `0 4px 14px ${f.color}aa, 0 0 0 1px rgba(var(--shade-rgb),0.45)`,
                display: "flex", alignItems: "center", justifyContent: "center",
                color: _inkOnHex(f.color),
                fontFamily: "Instrument Serif, serif", fontSize: 18, fontWeight: 400,
                lineHeight: 1,
              }}>{initial}</div>
              {/* Name + last-seen pill */}
              <div style={{
                display: "flex", alignItems: "center", gap: 4,
                background: "rgba(var(--shade-rgb),0.85)", color: "var(--media-ink)",
                border: "1px solid rgba(var(--ink-rgb),0.18)",
                padding: "2px 7px", borderRadius: 999,
                fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1, fontWeight: 700,
                whiteSpace: "nowrap",
              }}>
                <span style={{
                  width: 5, height: 5, borderRadius: 5,
                  background: seen.color,
                  animation: seen.freshness === "fresh" ? "pulse 1.6s infinite" : "none",
                }}/>
                {f.name.toUpperCase()}
                {atStage && (
                  <span style={{ color: atStage.color, fontWeight: 700 }}>
                    · {(atStage.short || atStage.name).toUpperCase()}
                  </span>
                )}
                {seen.label && seen.freshness !== "fresh" && (
                  <span style={{ color: "var(--text-2)", fontWeight: 500 }}>
                    · {seen.label}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {!avatar.unplaced && <div data-avatar-label style={{
          position: "absolute", left: `${avatar.x}%`, top: `${mapY(avatar.y)}%`,
          transform: `translate(-50%, -22px)${counterRot}`,
          background: "rgba(var(--signal-rgb),0.95)", color: "var(--on-signal)",
          padding: "2px 8px", borderRadius: 999,
          fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.3, fontWeight: 700,
          pointerEvents: "none", boxShadow: "0 3px 10px rgba(var(--signal-rgb),0.45)",
        }}>{avatar.live ? "YOU" : "DEMO"}</div>}
      </div>
    </div>

      {/* Compass rose — fixed-position badge in the upper-right of the map.
          The needle inside rotates so the red tip always points to true north
          regardless of which way the user is facing. Tells you at a glance
          "which direction am I oriented?" without obscuring the map. */}
      {compass && (
        <div style={{
          position: "absolute", top: 12, right: 12,
          width: 44, height: 44, borderRadius: 44,
          background: "rgba(var(--glass),0.92)",
          border: "1px solid var(--line-2)",
          boxShadow: "0 3px 10px rgba(var(--shade-rgb),0.18)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 5, pointerEvents: "none",
        }}>
          <div style={{
            width: 32, height: 32, position: "relative",
            transform: `rotate(${mapRotate}deg)`,
            transition: "transform 0.18s linear",
          }}>
            <div style={{
              position: "absolute", top: 0, left: "50%",
              transform: "translateX(-50%)",
              fontFamily: "Geist Mono, monospace", fontSize: 8, fontWeight: 800,
              color: "var(--alert)", letterSpacing: 0.5,
            }}>N</div>
            <svg width="32" height="32" viewBox="-16 -16 32 32" style={{ position: "absolute", inset: 0 }}>
              <path d="M0,-9 L2.5,2 L0,0 L-2.5,2 Z" fill="var(--alert)"/>
              <path d="M0,9 L2.5,-2 L0,0 L-2.5,-2 Z" fill="rgba(26,18,13,0.45)"/>
              <circle cx="0" cy="0" r="1.2" fill="var(--ink)"/>
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- RIDESHARE SHEET ----
// Drivers can't enter the speedway grounds; the official pickup is the
// south parking rideshare lot (~36.255, -115.012). We open the universal
// Uber/Lyft web links — these auto-bridge to the native app if installed,
// else fall through to the in-browser request flow.
function RideshareSheet({ onClose }) {
  if (!FESTIVAL_CONFIG.rideshareGps) {
    return (
      <div onClick={onClose} style={{
        position: "absolute", inset: 0, zIndex: 12,
        background: "rgba(var(--shade-rgb),0.45)", backdropFilter: "blur(4px)",
        display: "flex", alignItems: "flex-end",
        animation: "fadeIn .2s",
      }}>
        <div onClick={e => e.stopPropagation()} style={{
          background: "var(--paper)", color: "var(--ink)",
          borderTopLeftRadius: 22, borderTopRightRadius: 22,
          width: "100%", padding: "28px 24px 36px", textAlign: "center",
        }}>
          <div style={{
            width: 48, height: 48, borderRadius: "50%", margin: "0 auto 14px",
            background: "var(--paper-2)", display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 22,
          }}>🚗</div>
          <div className="serif" style={{ fontSize: 20, fontWeight: 400, marginBottom: 6 }}>Rideshare coming soon</div>
          <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5, maxWidth: 260, margin: "0 auto" }}>
            We're mapping pickup zones for {FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name}. Check back closer to the festival.
          </div>
          <button onClick={onClose} className="mono" style={{
            marginTop: 18, padding: "10px 32px", borderRadius: 10, border: "none",
            background: "var(--ink)", color: "var(--paper)",
            fontSize: 10, letterSpacing: 1.2, fontWeight: 700, cursor: "pointer",
          }}>GOT IT</button>
        </div>
      </div>
    );
  }
  const { lat, lng, label, note } = FESTIVAL_CONFIG.rideshareGps;
  const open = (url) => { window.open(url, "_blank", "noopener"); onClose(); };
  const nickname = encodeURIComponent(`${FESTIVAL_CONFIG.brand} Rideshare Pickup`);
  const uberUrl = `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${lat}&pickup[longitude]=${lng}&pickup[nickname]=${nickname}`;
  const lyftUrl = `https://lyft.com/ride?id=lyft&partner=&pickup[latitude]=${lat}&pickup[longitude]=${lng}`;

  return (
    <div onClick={onClose} style={{
      position: "absolute", inset: 0, zIndex: 12,
      background: "rgba(var(--shade-rgb),0.45)",
      display: "flex", alignItems: "flex-end",
      animation: "fadeIn .2s",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: "var(--paper)", color: "var(--ink)",
        borderTopLeftRadius: 22, borderTopRightRadius: 22,
        width: "100%", padding: "14px 20px 24px",
        boxShadow: "0 -10px 40px rgba(var(--shade-rgb),0.4)",
      }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 12 }}>
          <div style={{ width: 36, height: 4, borderRadius: 4, background: "var(--line-2)" }}/>
        </div>
        <div className="mono" style={{ fontSize: 10, letterSpacing: 1.6, color: "var(--muted)", marginBottom: 4 }}>
          RIDESHARE · {label.toUpperCase()}
        </div>
        <div className="serif" style={{ fontSize: 24, lineHeight: 1.05, marginBottom: 10 }}>
          Get a ride from {FESTIVAL_CONFIG.locationShort}
        </div>
        <div style={{ fontSize: 13, color: "var(--muted)", lineHeight: 1.5, marginBottom: 16 }}>
          {note} Pin pre-set so your driver finds you.
        </div>

        <div style={{ display: "grid", gap: 10 }}>
          <button onClick={() => open(uberUrl)} style={{
            background: "var(--paper)", color: "var(--ink)", border: "none",
            borderRadius: 12, padding: "14px 16px",
            fontFamily: "Geist Mono, monospace", fontSize: 12, letterSpacing: 1.4, fontWeight: 700,
            cursor: "pointer",
          }}>OPEN UBER</button>
          <button onClick={() => open(lyftUrl)} style={{
            background: "var(--signal)", color: "var(--on-signal)", border: "none",
            borderRadius: 12, padding: "14px 16px",
            fontFamily: "Geist Mono, monospace", fontSize: 12, letterSpacing: 1.4, fontWeight: 700,
            cursor: "pointer",
          }}>OPEN LYFT</button>
          <button onClick={onClose} style={{
            background: "transparent", color: "var(--muted)",
            border: "1px solid var(--line-2)",
            borderRadius: 12, padding: "12px 16px",
            fontFamily: "Geist Mono, monospace", fontSize: 10, letterSpacing: 1.2, fontWeight: 600,
            cursor: "pointer",
          }}>CANCEL</button>
        </div>

        <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", marginTop: 14, textAlign: "center" }}>
          Universal links — opens app if installed, web otherwise.
        </div>
      </div>
    </div>
  );
}

// ---- GROUND-LEVEL PEEK (picture-in-picture window showing stage from avatar POV) ----
function GroundPeek({ stage, onClose }) {
  return (
    <div style={{
      position: "absolute", top: 12, right: 12,
      width: 160, height: 120,
      borderRadius: 12, overflow: "hidden",
      background: "var(--paper)",
      border: "1px solid rgba(var(--ink-rgb),0.2)",
      boxShadow: "0 8px 24px rgba(var(--shade-rgb),0.5)",
      zIndex: 4,
    }}>
      <svg viewBox="0 0 200 140" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id={`peekSky-${stage.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a0a3d"/>
            <stop offset="60%" stopColor="#3d1a5a"/>
            <stop offset="100%" stopColor="#e85d2e"/>
          </linearGradient>
          <linearGradient id={`peekGnd-${stage.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a1530"/>
            <stop offset="100%" stopColor="#0a0414"/>
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="200" height="60" fill={`url(#peekSky-${stage.id})`}/>
        <rect x="0" y="60" width="200" height="80" fill={`url(#peekGnd-${stage.id})`}/>
        {/* stage silhouette */}
        <rect x="60" y="30" width="80" height="40" fill="var(--paper)" stroke={stage.color} strokeWidth="1.5"/>
        <rect x="72" y="38" width="56" height="22" fill={stage.color} opacity="0.9"/>
        <rect x="56" y="24" width="88" height="4" fill="var(--paper)" stroke={stage.color} strokeWidth="0.8"/>
        {[-2,-1,0,1,2].map(i => (
          <g key={i}>
            <circle cx={100 + i*16} cy={26} r="1.3" fill={stage.color}/>
            <line x1={100+i*16} y1={26} x2={100+i*16+i*6} y2={10} stroke={stage.color} strokeWidth="1" opacity="0.4" strokeLinecap="round"/>
          </g>
        ))}
        {/* crowd */}
        <path d="M20,80 Q100,65 180,80 L180,95 L20,95 Z" fill="var(--paper)" opacity="0.8"/>
        {/* label */}
        <rect x="65" y="108" width="70" height="14" rx="7" fill="rgba(10,4,20,0.9)" stroke={stage.color} strokeWidth="0.8"/>
        <text x="100" y="117" textAnchor="middle" fill={stage.color} fontFamily="Geist Mono, monospace" fontSize="7" fontWeight="700" letterSpacing="1">{stage.name.toUpperCase()}</text>
      </svg>
      <button onClick={onClose} aria-label="Close" style={{
        position: "absolute", top: 4, right: 4,
        width: 20, height: 20, borderRadius: 20,
        background: "rgba(var(--shade-rgb),0.85)", border: "1px solid rgba(var(--ink-rgb),0.3)",
        color: "var(--media-ink)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 10, padding: 0,
      }}>×</button>
      <div style={{
        position: "absolute", bottom: 4, left: 4,
        fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.2,
        color: "var(--text-2)", background: "rgba(var(--shade-rgb),0.6)",
        padding: "2px 5px", borderRadius: 4,
      }}>GROUND VIEW</div>
    </div>
  );
}

// ---- BOTTOM SHEET ----
// WCAG contrast helper — picks dark vs white ink for text/icons sitting ON a
// stage color, so light stages (cyan/green/yellow) don't render unreadable
// white text on the hero / GO HERE button / nav icon. Relative-luminance gate.
// One policy for text on a stage colour: the AA-correct choice (this used a
// 0.45 luminance cut, which put white text on mid-tone fills at ~3:1).
function _inkOn(hex) { return _inkOnHex(hex); }

// Slim "navigating" chrome shown after GO HERE: collapses the full place card
// so the animated walking route + ETA already drawn on the map are visible.
// Purpose-built wayfinding (not the meet card) — DETAILS reopens the card,
// STOP deselects the stage.
function StageNavBar({ stage, walk, onDetails, onStop }) {
  const eta = walkMinsLabel(walk);
  useEscapeToClose(onStop);
  return (
    <div style={{
      background: "var(--s1)", color: "var(--ink)",
      padding: "12px 12px calc(12px + env(safe-area-inset-bottom, 0px)) 16px",
      borderTopLeftRadius: "var(--rad-lg)", borderTopRightRadius: "var(--rad-lg)",
      boxShadow: "var(--e2)",
      display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap",
      animation: "sheetUp 0.25s var(--ease-smooth)",
    }}>
      <div className="duo-well" style={{
        width: 40, height: 40, borderRadius: "50%", flexShrink: 0, color: "var(--acc-ink)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>
      </div>
      <div style={{ flex: "1 1 120px", minWidth: 0 }}>
        <div className="duo-label duo-ink3">Routing to</div>
        <div className="duo-headline duo-name" style={{ marginTop: 2 }}>{stage.name}</div>
        <div className="duo-data-s duo-ink2" style={{ marginTop: 1 }}>{eta ? `~${eta} min \u00b7 ` : ""}follow the route</div>
      </div>
      <button onClick={onDetails} aria-label="Show stage details" className="duo-chip"><span>Details</span></button>
      <button onClick={onStop} aria-label="Stop routing" className="duo-btn" style={{
        flexShrink: 0, background: "var(--s3)", color: "var(--ink)", minHeight: 44, padding: "0 14px", fontSize: 14,
      }}>Stop</button>
    </div>
  );
}

function BottomSheet({ stage, nowAtStage, dist, walk, peek, setPeek, meetMode, meetTarget, friends, meetGroup = [], avatar, onClose, onCancelMeet, onOpenArtist, onGoHere, stageSaved, onToggleSave, state, setState }) {
  // A target this map cannot place (#313 item 7): the words only. No ETA, no
  // routing label, no "Unsurveyed" cell, because there is no target to measure.
  if (meetMode && meetTarget && meetTarget.textOnly) {
    const who = meetGroup.map(id => friends.find(fr => fr.id === id)?.name).filter(Boolean);
    return (
      <div data-meet-text-only="" style={{ background: "var(--s1)", color: "var(--ink)", padding: "14px 16px 12px", borderTopLeftRadius: "var(--rad-lg)", borderTopRightRadius: "var(--rad-lg)", boxShadow: "var(--e2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="duo-label duo-acc">Meeting</div>
            <div className="duo-headline duo-name" style={{ marginTop: 2 }}>{meetTarget.label}</div>
            <div className="duo-body-s duo-ink2" style={{ marginTop: 4 }}>
              {who.length ? `You + ${who.join(" + ")} · ` : ""}Stage positions are pending on this map, so there is no pin or route. Meet by name.
            </div>
          </div>
          <button onClick={onCancelMeet} className="duo-chip"><span>End</span></button>
        </div>
      </div>
    );
  }
  if (meetMode && meetTarget) {
    const groupFriends = meetGroup.map(id => friends.find(fr => fr.id === id)).filter(Boolean);
    const youDist = Math.sqrt((meetTarget.x-avatar.x)**2 + (meetTarget.y-avatar.y)**2);
    const youMins = distToMins(youDist, avatar);
    const fEtas = groupFriends.map(f => ({ f, mins: distToMins(Math.sqrt((meetTarget.x-f.x)**2 + (meetTarget.y-f.y)**2)) }));
    // Math.max(null, 8) is 8 — a suppressed YOUR ETA would have silently
    // become "everyone's there already". Drop the unknowns, and if nothing
    // is left there is no group ETA to state.
    const knownEtas = [youMins, ...fEtas.map(e => e.mins)].filter(m => m != null);
    const eta = knownEtas.length ? Math.max(...knownEtas) : null;
    // A stage or a water point has a name; only a pin dropped by hand does not.
    const title = groupFriends.length === 0 ? (meetTarget.stageId || meetTarget.isAmenity ? meetTarget.label : "Pinned spot")
      : groupFriends.length === 1 ? `You + ${groupFriends[0].name}`
      : `Group · ${groupFriends.length + 1} people`;
    // LIVE only when YOUR dot is a real, fresh on-site fix. The demo avatar
    // (off-site, no permission, GPS off, stale) is never LIVE. It names YOUR
    // location only: a friend's dot carries no freshness this sheet checks,
    // so no "ALL/BOTH" crew claim (#310 review).
    const routingLabel = !avatar?.live ? "ROUTE PREVIEW" : "YOUR LOCATION LIVE";
    return (
      <div style={{ background: "var(--s1)", color: "var(--ink)", padding: "14px 16px 12px", borderTopLeftRadius: "var(--rad-lg)", borderTopRightRadius: "var(--rad-lg)", boxShadow: "var(--e2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div style={{ width: 40, height: 40, borderRadius: 40, background: "var(--acc)", color: "var(--on-acc)", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2 C8 2 5 5 5 9 c0 5 7 13 7 13 s7-8 7-13 c0-4-3-7-7-7z"/><circle cx="12" cy="9" r="2.5" fill="currentColor"/></svg>
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="duo-label duo-acc">Meeting</div>
            <div className="duo-headline" style={{ marginTop: 2 }}>{title}</div>
            <div className="duo-data-s duo-ink2" style={{ marginTop: 2 }}>{eta == null ? "" : `ETA ~${eta} MIN \u00b7 `}{routingLabel}</div>
          </div>
          <button onClick={onCancelMeet} className="duo-chip"><span>End</span></button>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <div className="duo-card" style={{ flex: "1 0 calc(50% - 4px)", padding: "10px 12px" }}>
            <div className="duo-label duo-ink3">Your ETA</div>
            <div className="duo-clock" style={{ fontSize: 22, marginTop: 4 }}>{youMins == null
              ? <span className="duo-data-s duo-ink2">No estimate here</span>
              : <>{youMins} <span style={{ fontSize: 11 }}>min</span></>}</div>
          </div>
          {fEtas.map(({ f, mins }) => (
            <div key={f.id} className="duo-card" style={{ flex: "1 0 calc(50% - 4px)", padding: "10px 12px" }}>
              <div className="duo-label duo-ink3">{f.name} ETA</div>
              <div className="duo-clock" style={{ fontSize: 22, marginTop: 4 }}>{mins == null
                ? <span className="duo-data-s duo-ink2">No estimate here</span>
                : <>{mins} <span style={{ fontSize: 11 }}>min</span></>}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  if (!stage) return null;
  return <StageLineupSheet stage={stage} walk={walk} dist={dist} distM={gridDistMeters(avatar.x, avatar.y, stage.x, stage.y, avatar)} peek={peek} setPeek={setPeek} onClose={onClose} onOpenArtist={onOpenArtist} onGoHere={onGoHere} stageSaved={stageSaved} onToggleSave={onToggleSave} nowAtStage={nowAtStage} state={state} setState={setState}/>;
}

// Per-stage memories strip — same rewatch loop as the per-artist strip on
// the Artist screen, filtered by every moment whose tagged artist plays
// THIS stage. Hidden when the user has nothing here. Reuses
// _YourMomentThumb from artist.jsx (top-level globals; resolved at render
// time even though map.jsx parses first in the load order).
function YourStagePhotosStrip({ stageId, accent, onOpen, stageObj }) {
  const [moments, setMoments] = React.useState(() => {
    try { return _readMoments(); } catch { return {}; }
  });
  React.useEffect(() => {
    const refresh = () => { try { setMoments(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    refresh();
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  const mine = React.useMemo(() => {
    const out = [];
    for (const n of Object.keys(moments)) {
      for (const m of (moments[n] || [])) {
        if (!m.artistId) continue;
        const a = ARTISTS.find(x => x.id === m.artistId);
        if (a?.stage === stageId) out.push(m);
      }
    }
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [moments, stageId]);
  if (mine.length === 0) return null;
  const preview = mine.slice(0, 6);
  const more = mine.length - preview.length;
  return (
    <div className="duo-card" style={{ marginBottom: 10, padding: "12px 12px 10px 14px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <div>
          <div className="duo-label duo-ink3">
            Your nights at this stage
          </div>
          <div className="duo-body-s" style={{ color: "var(--ink)", marginTop: 3 }}>
            {mine.length} {mine.length === 1 ? "memory" : "memories"} saved
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {stageObj && mine.length > 0 && (<>
            <button
              onClick={() => window._shareStageCollage?.(stageObj, mine)}
              className="duo-chip"
              title="Share a photo collage of your nights at this stage"><span>Share</span></button>
            <button
              onClick={() => window._shareStageCollage?.(stageObj, mine, "gif")}
              className="duo-chip"
              title="Share an animated GIF of your nights at this stage"><span>GIF</span></button>
          </>)}
          <button onClick={onOpen} className="duo-link">View all →</button>
        </div>
      </div>
      <div style={{
        display: "flex", gap: 6, overflowX: "auto",
        margin: "0 -2px", padding: "0 2px 2px",
        scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
      }}>
        {preview.map(m => (
          <_YourMomentThumb key={m.id} moment={m} accent={accent} onClick={() => onOpen(m.night)} />
        ))}
        {more > 0 && (
          <button onClick={onOpen} className="duo-data" aria-label={`View all ${mine.length} memories`} style={{
            width: 76, height: 76, flexShrink: 0,
            borderRadius: "var(--rad-sm)",
            background: "var(--s3)", border: "none", color: "var(--ink-2)",
            cursor: "pointer",
          }}>+{more}</button>
        )}
      </div>
    </div>
  );
}

function StageLineupSheet({ stage, walk, dist, distM, peek, setPeek, onClose, onOpenArtist, onGoHere, stageSaved, onToggleSave, nowAtStage, state, setState }) {
  const [day, setDay] = React.useState(NOW.day);
  const [expanded, setExpanded] = React.useState(false);
  const toSlot = t => { const h = parseInt(t.split(":")[0]); return h < 8 ? h + 24 : h; };
  const sets = activeLineup()
    .filter(a => a.stage === stage.id && a.day === day)
    // Timed sets keep their order; an untimed one (NaN here before) goes
    // after them, deterministically, via the shared rule.
    .sort((a, b) => setTimingMin(a) && setTimingMin(b) ? toSlot(a.start) - toSlot(b.start) : compareSetsByTime(a, b, STAGES));
  const totalAcrossDays = activeLineup().filter(a => a.stage === stage.id).length;
  const heroInk = _inkOn(stage.color);
  // Who closes this stage on the chosen day: its last set with a confirmed time.
  const closer = sets.filter(a => a.start && !(typeof setTimesUnconfirmed === "function" && setTimesUnconfirmed(a)))
    .sort((a, b) => toSlot(b.start) * 60 + parseInt(b.start.split(":")[1] || 0) - (toSlot(a.start) * 60 + parseInt(a.start.split(":")[1] || 0)))[0] || null;
  // Esc closes the place card (keyboard / a11y parity with the × button).
  useEscapeToClose(onClose);

  // The board's place card: an s1 sheet with the stage's colour as a dot
  // only (stage colours stay on the map), board stat cards, the accent
  // button, and the Lineup row for every set.
  const cellNote = (t) => t == null ? null : String(t).charAt(0) + String(t).slice(1).toLowerCase();
  return (
    <div style={{
      background: "var(--s1)", color: "var(--ink)",
      padding: "0 0 10px",
      borderTopLeftRadius: "var(--rad-lg)", borderTopRightRadius: "var(--rad-lg)",
      boxShadow: "var(--e2)",
      maxHeight: expanded ? "72vh" : "auto",
      display: "flex", flexDirection: "column",
      overflow: "hidden",
      animation: "sheetUp 0.3s var(--ease-smooth)",
    }}>
      <div style={{ padding: "6px 16px 4px", position: "relative" }}>
        <div onClick={() => setExpanded(e => !e)} style={{
          display: "flex", justifyContent: "center", cursor: "pointer",
          padding: "2px 0 8px",
        }}>
          <div style={{ width: 36, height: 4, borderRadius: 4, background: "var(--line-2)" }}/>
        </div>
        <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="duo-label duo-ink3" style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <i aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: stage.color, flexShrink: 0 }} />
              {stage.short} · Stage
            </div>
            <div className="duo-title duo-name">
              {stage.name}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{
            background: "var(--s3)", border: "none",
            color: "var(--ink)", borderRadius: "50%", width: 44, height: 44, padding: 0,
            cursor: "pointer", fontSize: 20, flexShrink: 0, marginRight: -6,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>×</button>
        </div>
      </div>

      {/* Stat cells. An unmeasured walk or distance is a dash with
          "Unsurveyed" under it, never a number; both cells keep their place
          so the card does not reflow. */}
      <div style={{
        // auto-fit, not a fixed 3: at 320 a third of the row is narrower than
        // "DISTANCE" in Michroma and "Unsurveyed" in Martian Mono.
        display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))", gap: 8,
        padding: "8px 16px 0",
      }}>
        {(walk.known === false && distM == null && closer ? [
          // A map with no survey has nothing to say about walking here, so
          // the two dash cells give their room to who closes the night.
          { label: "Sets", value: `${sets.length}`, unit: day === NOW.night ? "today" : "set day", note: `${totalAcrossDays} · ${DAYS.length} NIGHTS` },
          { label: "Closes", value: fmt12(closer.start).replace(/\s*[AP]M$/i, ""), unit: (fmt12(closer.start).match(/[AP]M$/i) || [""])[0], name: closer, wide: true },
        ] : [
          walk.known === false
            ? { label: "Walk", value: "—", unit: "", note: "UNSURVEYED" }
            : { label: "Walk", value: walkMinsLabel(walk), unit: "min", note: walk.peak ? "PEAK" : walk.plan ? "PLAN 20+" : null },
          distM == null
            ? { label: "Distance", value: "—", unit: "", note: "UNSURVEYED" }
            : { label: "Distance", value: `${distM}`, unit: "m", note: null },
          { label: "Sets", value: `${sets.length}`, unit: day === NOW.night ? "today" : "set day", note: `${totalAcrossDays} · ${DAYS.length} NIGHTS` },
        ]).map(c => c.name ? (
          <button key={c.label} data-stage-closer={c.name.id} onClick={() => onOpenArtist(c.name.id)} className="duo-card duo-lift"
            aria-label={`Closes: ${c.name.name}, ${c.value} ${c.unit}`.trim()}
            style={{ gridColumn: "span 2", display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", minWidth: 0, minHeight: 44, border: "none", textAlign: "left", font: "inherit", color: "var(--ink)", cursor: "pointer" }}>
            <DuoAvatar name={c.name.name} size={44} ring="on" />
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="duo-label duo-ink3" style={{ display: "block" }}>{c.label} · {c.value} {c.unit}</span>
              <span className="duo-headline duo-name" style={{ display: "block", fontWeight: 700, marginTop: 4, overflowWrap: "anywhere" }}>{actDisplayName(c.name.name)}</span>
            </span>
          </button>
        ) : (
          <div key={c.label} className="duo-card" style={{ padding: "10px 12px", minWidth: 0 }}>
            <div className="duo-label duo-ink3">{c.label}</div>
            <div className="duo-clock" style={{ fontSize: 24, marginTop: 6, color: "var(--ink)" }}>
              {c.value}{c.unit ? <span className="duo-body-s duo-ink2" style={{ fontWeight: 400, letterSpacing: 0 }}> {c.unit}</span> : null}
            </div>
            {c.note && <div className="duo-data-s duo-ink2" style={{ marginTop: 4 }}>{cellNote(c.note)}</div>}
          </div>
        ))}
      </div>

      {/* Go here (route + live ETA) · Peek · Save. */}
      <div style={{ display: "flex", gap: 8, padding: "10px 16px 0" }}>
        {onGoHere ? (
          <button onClick={() => onGoHere(stage)} className="duo-btn pri" style={{ flex: 2, minHeight: 48, fontSize: 15, padding: "0 10px" }}>
            <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11l19-9-9 19-2-8-8-2z"/></svg>
            Go here
          </button>
        ) : (
          // No route to a stage this map cannot place (#313 item 7).
          <div data-stage-no-route="" className="duo-data-s duo-ink2" style={{ flex: 2, minHeight: 48, display: "flex", alignItems: "center" }}>Position pending · no route</div>
        )}
        <button onClick={() => setPeek(p => !p)} aria-pressed={peek} className="duo-btn" style={{
          flex: 1, minHeight: 48, fontSize: 15, padding: "0 8px",
          background: peek ? "var(--acc-14)" : "var(--s3)", color: peek ? "var(--acc-ink)" : "var(--ink)",
        }}>Peek</button>
        <button onClick={() => onToggleSave?.(stage.id)} aria-pressed={!!stageSaved}
          aria-label={stageSaved ? "Saved — remove this stage" : "Save this stage"} className="duo-btn" style={{
          flex: 1, minHeight: 48, fontSize: 15, padding: "0 8px",
          background: stageSaved ? "var(--acc-14)" : "var(--s3)", color: stageSaved ? "var(--acc-ink)" : "var(--ink)",
        }}>{stageSaved ? "♥ Saved" : "♡ Save"}</button>
      </div>

      {/* Secondary — full lineup + far-stage hint. */}
      <div style={{ display: "flex", gap: 8, padding: "6px 16px 2px", alignItems: "center", flexWrap: "wrap" }}>
        <button onClick={() => setState({ ...state, tab: "lineup", lineupDay: day, stageFilter: stage.id })} className="duo-chip">
          <span>Full lineup</span>
        </button>
        {walk.known !== false && walk.lo > 25 && (
          <span className="duo-data-s" style={{ color: "var(--clash)" }}>↗ Far · {walk.lo} min</span>
        )}
      </div>

      <div style={{ padding: "6px 16px 0" }}>

      {/* Stage vibe: the room's identity and when it peaks. */}
      {stage.vibe && (
        <div className="duo-well" style={{ marginBottom: 10, padding: "10px 12px" }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
            <div className="duo-label" style={{ color: "var(--ink)" }}>{stage.vibe}</div>
            {stage.peak && (
              <div className="duo-data-s duo-ink2">Peaks {stage.peak}</div>
            )}
          </div>
          {stage.vibeNote && (
            <div className="duo-body-s duo-ink2" style={{ marginTop: 4, fontWeight: 400 }}>
              {stage.vibeNote}
            </div>
          )}
        </div>
      )}

      {/* Per-stage memories strip — second surface in the rewatch loop.
          Hidden when there's nothing here yet. */}
      <YourStagePhotosStrip
        stageId={stage.id}
        accent={stage.color}
        stageObj={stage}
        onOpen={(n) => setState({ ...state, tab: "memories", memoriesNight: n || NOW.day, focusStage: null })}
      />

      {/* Day tabs */}
      <div className="duo-seg" role="radiogroup" aria-label="Day" style={{ marginBottom: 10 }}>
        {DAYS.map(d => {
          const on = d.n === day;
          const count = activeLineup().filter(a => a.stage === stage.id && a.day === d.n).length;
          return (
            <button key={d.n} role="radio" aria-checked={on} onClick={() => { setDay(d.n); setExpanded(true); }} style={{
              minHeight: 44, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2,
            }}>
              <span>{d.label}</span>
              <span className="duo-data-s" style={{ color: on ? "var(--ink-2)" : "var(--ink-3)" }}>{count} sets</span>
            </button>
          );
        })}
      </div>

      {/* Now playing (only if today): the board's lifted card. */}
      {day === NOW.night && nowAtStage && (
        <div onClick={() => onOpenArtist(setActs(nowAtStage, state?.saved)[0].id)} data-on-stage-now className="duo-card duo-lift" style={{
          display: "flex", alignItems: "center", gap: 12,
          padding: "10px 12px", marginBottom: 8, cursor: "pointer",
        }}>
          <DuoAvatar name={setActs(nowAtStage, state?.saved).map(a => a.name).join(" + ")} size={42} ring="on" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <DuoLive>On stage now</DuoLive>
            <div className="duo-headline duo-name" style={{ fontWeight: 700, marginTop: 2 }}>{setActsLine(setActs(nowAtStage, state?.saved))}</div>
            <div className="duo-data-s duo-ink2" style={{ marginTop: 2 }}>
              {fmt12(nowAtStage.start)}–{fmt12(nowAtStage.end)}
            </div>
          </div>
        </div>
      )}

      {/* Full day lineup */}
      <div style={{ overflowY: "auto", flex: 1, maxHeight: expanded ? "50vh" : 180, paddingBottom: 6, margin: "0 -4px", padding: "0 4px" }}>
        {sets.length === 0 && (
          <div style={{ padding: "20px 0", textAlign: "center" }}>
            <div className="duo-body-s duo-ink2" style={{ fontWeight: 400, fontSize: 15 }}>
              No sets scheduled — stage dark tonight
            </div>
          </div>
        )}
        {sets.map(s => {
          const live = isSetLive(s);
          const isSaved = state?.saved?.includes(s.id);
          const toggleSaveSet = (e) => {
            e.stopPropagation();
            if (!state || !setState) return;
            setState(st => ({ ...st, saved: isSaved ? st.saved.filter(id => id !== s.id) : [...new Set([...st.saved, s.id])] }));
          };
          return (
            <div key={s.id} onClick={() => onOpenArtist(s.id)}
              className={"duo-lrow" + (live ? " live" : isSaved ? " plan" : "")}
              style={{ cursor: "pointer", margin: 0, paddingLeft: 8 }}>
              <div style={{ width: 72, flexShrink: 0 }}>
                {!setTimesUnconfirmed(s) && <>
                  <div className="duo-data" style={{ fontSize: 13, color: "var(--ink)" }}>{fmt12(s.start)}</div>
                  <div className="duo-data-s duo-ink2">{fmt12(s.end)}</div>
                </>}
              </div>
              <DuoAvatar name={s.name} size={42} ring={live || isSaved ? "on" : ""} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="duo-headline duo-name" style={{ fontWeight: 700 }}>{actDisplayName(s.name)}</div>
                <div className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>
                  {live ? <span style={{ color: "var(--live)" }}>Live · </span> : null}{s.genre}
                </div>
                {setTimesUnconfirmed(s) && <div data-set-time-status className="duo-body-s duo-ink2" style={{ fontWeight: 400 }}>{SET_TIMES_UNCONFIRMED}</div>}
              </div>
              <button onClick={toggleSaveSet} aria-pressed={!!isSaved} aria-label={isSaved ? `Remove ${s.name} from saved sets` : `Save ${s.name}`} className="duo-add">
                <span>{isSaved
                  ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>
                  : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>}</span>
              </button>
            </div>
          );
        })}
      </div>

      {!expanded && sets.length > 3 && (
        <button onClick={() => setExpanded(true)} className="duo-link" style={{ marginTop: 2, padding: "0 4px" }}>
          See all {sets.length} sets ↓
        </button>
      )}
      <PhotoCreditLink />
      </div>
    </div>
  );
}

// ── MESSAGE DRAWER ── per-friend chat with offline queue + canned replies
// Pass myPresId + friend.presId to enable real Supabase-persisted DMs.
// Persisted DMs (v132) piggyback on crew_messages with a sorted-pair
// `dm-${pidA}-${pidB}` room id — both sides resolve to the same room
// without coordinating, and threads survive reloads + offline gaps
// (vs the prior ephemeral broadcast channel).
// Falls back to the demo bot when either presId is absent or the
// persisted DM helpers aren't loaded.
function _crewRowToThreadItem(row, myPid) {
  return {
    id: row.id,
    from: row.sender_pid === myPid ? "me" : "them",
    text: row.body,
    ts:   new Date(row.created_at).getTime(),
    status: "sent",
  };
}
function MessageDrawer({ friend, myPresId, avatarStage, saved = [], onClose, onSwitchToMeet }) {
  const isRealDM = !!(myPresId && friend.presId && typeof sbDMSend === "function");
  const myName = plurskyLocalName() || "Me";

  const [thread, setThread] = React.useState(() => loadThread(friend.id));
  const [draft, setDraft] = React.useState("");
  const [typing, setTyping] = React.useState(false);
  const scrollerRef = React.useRef(null);
  const replyTimer = React.useRef(null);
  const threadRef = React.useRef(thread);
  // Every change goes through here, from the latest thread and not the last draw.
  // A send can finish after closing, when the stored copy may be ahead of this one.
  const openRef = React.useRef(true), heardRef = React.useRef({});
  const sendingRef = React.useRef(new Set()); // on their way now; every other queued one waits for signal
  const put = (change) => {
    threadRef.current = change(openRef.current ? threadRef.current : loadThread(friend.id));
    setThread(threadRef.current); return saveThread(friend.id, threadRef.current);
  };

  React.useEffect(() => {
    markRead(friend.id); openRef.current = true;
    return () => { openRef.current = false; if (replyTimer.current) clearTimeout(replyTimer.current); };
  }, [friend.id]);

  React.useEffect(() => {
    const on = (e) => { if (e.detail.friendId === friend.id) put(t => _notSent(t, e.detail.sid)); };
    window.addEventListener("plursky-not-sent", on);
    return () => window.removeEventListener("plursky-not-sent", on);
  }, [friend.id]);

  // Server messages are added to the copy on this phone, which stays on screen
  // with no signal.
  React.useEffect(() => {
    if (!isRealDM) return;
    let cancelled = false; heardRef.current = {};
    const add = (rows, live) => {
      if (cancelled) return false;
      if (typeof live === "string") heardRef.current[live] = 0; // this kind has been read
      return put(t => _joinThread(t, rows.map(r => _crewRowToThreadItem(r, myPresId)), live === true));
    };
    const unsub = sbDMThread(myPresId, friend, add, (row) => {
      add([row], true);
      if (row.sender_pid !== myPresId) setTyping(false);
    });
    return () => { cancelled = true; unsub?.(); };
  }, [isRealDM, myPresId, friend.presId]);

  React.useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
  }, [thread, typing]);

  // A crewmate's stage comes with their share, a demo friend's from their status.
  const status = friend.stageId ? { stage: friend.stageId, ts: friend.ts } : friendStatus(friend.id);
  const friendStage = STAGES.find(s => s.id === status?.stage);
  const statusAge = status?.ts ? Math.round((Date.now() - status.ts) / 60000) : 0;

  const send = async (text) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const stamped = _msgText(trimmed +
      (avatarStage && /(my (loc|spot)|where|here)/i.test(trimmed) && !/[a-z]field|stage/i.test(trimmed)
        ? ` (${STAGES.find(s => s.id === avatarStage)?.short || ""})` : ""));
    const optimisticTs = Math.max(Date.now(), ...threadRef.current.map(m => m.ts + 1)); // last, and its own
    const sid = isRealDM ? _outId() : undefined;
    const optimistic = { from: "me", text: stamped, ts: optimisticTs, sid, status: isRealDM || !navigator.onLine ? "queued" : "sent", after: _threadAfter(threadRef.current, heardRef.current), seen: _threadAfter(threadRef.current) };
    if (isRealDM) sendingRef.current.add(optimisticTs);
    put(t => [...t, optimistic]);
    setDraft("");

    if (isRealDM) {
      const { error, queued, id } = await sbDMSend(myPresId, friend, myName, stamped, sid);
      sendingRef.current.delete(optimisticTs);
      const sent = (m) => m.ts === optimisticTs && m.from === "me" && m.id == null;
      if (id) put(t => t.some(m => m.id === id) ? t.filter(m => !sent(m)) : t.map(m => sent(m) ? { ...m, id, status: "sent" } : m));
      else if (!error) put(t => t.map(m => sent(m) ? { ...m, status: queued ? "queued" : "sent" } : m));
      if (error && error !== "queued") {
        // Mark the optimistic stub as failed so the user can see it.
        put(t => t.map(m => sent(m) ? { ...m, status: "failed" } : m));
      }
    } else {
      // Demo bot (LIME/FROG/NEON/PLUM — no presId, no server room).
      const [reply, delay] = _fakeReply(stamped);
      setTyping(true);
      replyTimer.current = setTimeout(() => {
        setTyping(false);
        put(t => [...t, { from: "them", text: reply, ts: Date.now() }]);
      }, delay);
    }
  };

  const sendNativeSMS = async () => {
    const text = `(via Plursky) at ${avatarStage ? STAGES.find(s => s.id === avatarStage)?.name : FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} — meet up?`;
    if (navigator.share) {
      try { await navigator.share({ text, title: `to ${friend.name}` }); return; }
      catch (e) { if (e?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(text); window.plurskyToast?.("Message copied. Paste it into a text."); }
    catch { window.plurskyToast?.("Couldn't copy the message.", { error: true }); }
  };

  const fmtTime = (ts) => {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  };

  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 50 }}>
      <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(var(--shade-rgb),0.45)", animation: "fadeIn .2s" }}/>
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 0,
        background: "var(--paper)", color: "var(--ink)",
        borderTopLeftRadius: 22, borderTopRightRadius: 22,
        height: "82%", display: "flex", flexDirection: "column",
        boxShadow: "0 -14px 36px rgba(var(--shade-rgb),0.45)",
      }}>
        {/* Header */}
        <div style={{
          display: "flex", alignItems: "center", gap: 11,
          padding: "14px 16px 12px", borderBottom: "1px solid var(--line)",
        }}>
          <div style={{
            width: 42, height: 42, borderRadius: 42, background: friend.avatarTone,
            color: "rgb(var(--shade-rgb))", display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "Instrument Serif, serif", fontSize: 20, position: "relative", flexShrink: 0,
          }}>
            {friend.name[0]}
            {!navigator.onLine ? null : (
              <div style={{
                position: "absolute", bottom: -1, right: -1,
                width: 11, height: 11, borderRadius: 11,
                background: "var(--success)", border: "2px solid var(--paper)",
              }}/>
            )}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="serif" style={{ fontSize: 22, lineHeight: 1 }}>{friend.name}</div>
            <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--muted)", marginTop: 3, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 6 }}>
              {friendStage
                ? `${friendStage.name} · ${statusAge < 1 ? "just now" : `${statusAge}m ago`}`
                : "Stage not shared"}
            </div>
          </div>
          <button onClick={onSwitchToMeet} title="Meet here" className="hit" style={{
            background: "transparent", border: "1px solid var(--line-2)", color: "var(--ink)",
            borderRadius: 999, padding: "7px 10px", cursor: "pointer",
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
          }}>📍 MEET</button>
          <button onClick={sendNativeSMS} title="Share where you are" className="hit" style={{
            background: "transparent", border: "1px solid var(--line-2)", color: "var(--ink)",
            borderRadius: 999, padding: "7px 10px", cursor: "pointer",
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
          }}>SMS</button>
          <button onClick={onClose} aria-label="Close" className="hit" style={{
            background: "transparent", border: "none", cursor: "pointer",
            color: "var(--muted)", padding: 4, fontSize: 22, lineHeight: 1,
          }}>×</button>
        </div>

        {/* Offline banner */}
        {!navigator.onLine && (
          <div style={{
            padding: "5px 16px", background: "rgba(var(--signal-rgb),0.08)",
            borderBottom: "1px solid rgba(var(--signal-rgb),0.18)",
          }}>
            <span className="mono" style={{ fontSize: 9, letterSpacing: 1.3, color: "var(--ember-ink)", fontWeight: 700 }}>
              ⚠ OFFLINE · MESSAGES QUEUE & SEND WHEN YOU'RE BACK ONLINE
            </span>
          </div>
        )}

        {/* Thread */}
        <div ref={scrollerRef} style={{ flex: 1, overflowY: "auto", padding: "14px 16px" }}>
          {thread.length === 0 && (
            <div style={{ textAlign: "center", padding: 32 }}>
              <div className="serif" style={{ fontSize: 18, color: "var(--muted)", fontStyle: "italic" }}>
                No messages yet
              </div>
              <div className="mono" style={{ fontSize: 10, letterSpacing: 1.2, color: "var(--muted)", marginTop: 6 }}>
                TAP A QUICK REPLY ↓
              </div>
            </div>
          )}
          {thread.map((m, i) => {
            const mine = m.from === "me";
            const showTime = i === 0 || (m.ts - thread[i-1].ts) > 1000*60*5;
            return (
              <React.Fragment key={i}>
                {showTime && (
                  <div className="mono" style={{
                    textAlign: "center", fontSize: 9, letterSpacing: 1.3,
                    color: "var(--muted)", margin: "8px 0 6px", textTransform: "uppercase",
                  }}>{fmtTime(m.ts)}</div>
                )}
                <div style={{
                  display: "flex", justifyContent: mine ? "flex-end" : "flex-start",
                  marginBottom: 4,
                }}>
                  <div style={{
                    maxWidth: "76%",
                    padding: "8px 12px", borderRadius: 18,
                    background: mine ? "var(--ember)" : "var(--paper-2)",
                    color: mine ? "var(--ink)" : "var(--ink)",
                    fontSize: 14, lineHeight: 1.35,
                    borderBottomRightRadius: mine ? 6 : 18,
                    borderBottomLeftRadius: mine ? 18 : 6,
                  }}>
                    {m.text}
                  </div>
                </div>
                {mine && m.status === "failed" && (
                  <div data-dm-failed style={{ textAlign: "right", fontSize: 12, color: "var(--alert)", marginRight: 4, marginBottom: 4 }}>
                    Not sent
                  </div>
                )}
                {mine && m.status === "queued" && thread[i + 1]?.status !== "queued" && (
                  <div className="mono" style={{ textAlign: "right", fontSize: 8, letterSpacing: 1.2, color: "var(--ember-ink)", marginRight: 4, marginBottom: 4 }}>
                    {sendingRef.current.has(m.ts) ? "SENDING" : "QUEUED"}
                  </div>
                )}
              </React.Fragment>
            );
          })}
          {typing && (
            <div style={{ display: "flex", justifyContent: "flex-start", marginBottom: 4 }}>
              <div style={{
                padding: "10px 14px", borderRadius: 18,
                background: "var(--paper-2)", display: "flex", gap: 4,
                borderBottomLeftRadius: 6,
              }}>
                {[0,1,2].map(i => (
                  <span key={i} style={{
                    width: 6, height: 6, borderRadius: 6, background: "var(--muted)",
                    animation: `tdot 1.2s ${i * 0.15}s infinite`,
                  }}/>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quick replies */}
        <div className="no-scrollbar" style={{
          display: "flex", gap: 6, overflowX: "auto", scrollbarWidth: "none",
          padding: "8px 14px 6px", borderTop: "1px solid var(--line)",
        }}>
          {(() => {
            const myStage = avatarStage ? STAGES.find(s => s.id === avatarStage) : null;
            const at = friend?.stage || friend?.stageId;
            const friendStage = at ? STAGES.find(s => s.id === at) : null;
            const nextSavedSet = saved && saved.length ? findNextSavedSet(saved) : null;
            const smart = buildSmartReplies({ myStage, friendStage, nextSavedSet });
            const all = [...smart, ...QUICK_REPLIES];
            return all.map((qr, i) => (
              <button key={`${qr.tag}-${i}`} onClick={() => send(qr.text)} className="mono" data-quick-reply={qr.smart ? "smart" : "stock"} style={{
                flexShrink: 0, maxWidth: "100%", padding: "6px 11px", borderRadius: qr.smart ? 14 : 999,
                textAlign: "left", overflowWrap: "anywhere",
                background: qr.smart ? "var(--ember)" : "var(--paper-2)",
                color: qr.smart ? "var(--ink)" : "var(--ink)",
                border: qr.smart ? "none" : "1px solid var(--line-2)",
                fontSize: 10, letterSpacing: 1.1, fontWeight: 600,
                cursor: "pointer", textTransform: "uppercase",
                display: "inline-flex", alignItems: "center", gap: 4,
              }}>
                {qr.smart && <span style={{ fontSize: 9 }}>✨</span>}
                {qr.tag}
              </button>
            ));
          })()}
        </div>

        {/* Compose */}
        <div style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "8px 14px 14px",
        }}>
          <input
            type="text"
            placeholder="Message…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") send(draft); }}
            style={{
              flex: 1, padding: "10px 14px", borderRadius: 999,
              background: "var(--paper-2)", border: "1px solid var(--line)",
              fontFamily: "Geist, sans-serif", fontSize: 16, minWidth: 0,
              color: "var(--ink)", outline: "none",
            }}
          />
          <button onClick={() => send(draft)} disabled={!draft.trim()} aria-label="Send message" style={{
            width: 44, height: 44, borderRadius: 44, flexShrink: 0,
            background: draft.trim() ? "var(--ember)" : "var(--line-2)",
            color: "var(--ink)", border: "none",
            cursor: draft.trim() ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "background .2s",
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 19 V5"/><path d="M5 12 L12 5 L19 12"/>
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

// geometryVerifiedFor is THE predicate for every numeric distance claim, and
// home.jsx calls it by bare name — export it explicitly rather than relying on
// the const→var lowering to leave a window prop behind. _geomVerifiedMemo is
// exported because the verify control flips one entry to prove minutes return
// when geometry clears; nothing in the app may write to it.
Object.assign(window, {
  MapScreen, WALK_PAIRS, _pairKey,
  geometryVerifiedFor, _geomVerifiedMemo, MAP_REGISTRATION_SOURCED, readoutHonest,
  posterTierFor, POSTER_TIER, POSTER_OPACITY_UNCHECKED, POSTER_OPACITY_FITTED, artGeorefFor, ART_GEOREF, OFFICIAL_MAP_SRC, _geoPlateCorners, REAL_MAP_PLACES_CHECKED, REAL_MAP_AMENITIES, _realMapTarget, _meetTargetFor, _groundsLngLats,
});
