// ─────────────────────────────────────────────────────────────────
// spotify-api.jsx — Spotify + Apple Music integration (monolith split 2/N)
// Extracted verbatim from spotify.jsx.
//
// Pure logic, no React components: Apple Music (MusicKit) connect/fetch,
// Spotify PKCE auth + token refresh + profile, Spotify data fetching
// (top artists / followed / preview URLs), and lineup matching + genre
// analysis + discovery scoring.
//
// Cross-file contract (unchanged): top-level decls are global across these
// babel scripts, so bare call sites in app/artist/supabase
// (startSpotifyAuth, getValidToken, getSpotifyProfileSync,
// ensureSpotifyProfile, fetchPreviewUrl) resolve at runtime regardless of
// load order. window-exported names below match what spotify.jsx exported
// for this cluster before the split. Loaded before spotify.jsx.
// ─────────────────────────────────────────────────────────────────

// ── Apple Music ───────────────────────────────────────────────
// Requires an Apple Developer account + MusicKit identifier.
// 1. enroll.developer.apple.com → create a MusicKit key
// 2. Sign a developer JWT (6-month expiry) — paste below.
// Guide: https://developer.apple.com/documentation/musickit
const APPLE_DEV_TOKEN = "eyJhbGciOiJFUzI1NiIsImtpZCI6Ik5CS0M4MjVOOVcifQ.eyJpc3MiOiJYNTRROVA3NDNTIiwiaWF0IjoxNzk1MDQ4MjM5LCJleHAiOjE4MTA4MjUyMzl9.QjTmKYpBrjJiO4J1RCDy172W2_5kLtrGvu3xa0XNiIMmPU3DKxozfSLthM9XWxORPlz8wehgrXtvSICmtEXZGw";

let _mkReady = false;
let _mkLoadP  = null;
function _loadMusicKit() {
  if (_mkReady) return Promise.resolve();
  if (_mkLoadP)  return _mkLoadP;
  _mkLoadP = new Promise((res, rej) => {
    const s   = document.createElement("script");
    s.src     = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    s.onload  = () => { _mkReady = true; res(); };
    s.onerror = rej;
    document.head.appendChild(s);
  });
  return _mkLoadP;
}

// v226 fix: pre-warm — load musickit.js + configure WITHOUT prompting.
// Idempotent; call it on screen mount. Keeping this OUT of the click
// handler matters: Safari only allows the authorize() popup inside a
// fresh user gesture, and awaiting a CDN script load + configure()
// inside the click spends the gesture → popup silently blocked →
// "Authorization failed". (This was why connecting Apple Music broke.)
let _mkConfigured = false;
async function _ensureMusicKitConfigured() {
  if (!APPLE_DEV_TOKEN) throw new Error("not_configured");
  await _loadMusicKit();
  if (!_mkConfigured) {
    await MusicKit.configure({
      developerToken: APPLE_DEV_TOKEN,
      app: { name: "Plursky", build: "1.0.0" },
    });
    _mkConfigured = true;
  }
  return MusicKit.getInstance();
}

// Apple's MusicKit web-authorize sheet can only hand the user token back to
// an origin registered on the MusicKit identifier (Media ID). `localhost`
// (dev server, iOS Simulator, Capacitor WKWebView) is NOT registrable, so the
// consent sheet loads but Allow dead-ends — it never posts back. Short-circuit
// with a clear message BEFORE opening the sheet instead of stranding the user.
const AM_AUTHORIZED_HOSTS = ["plursky.com", "www.plursky.com"];
function _appleMusicOriginOk() {
  try { return AM_AUTHORIZED_HOSTS.includes(location.hostname); }
  catch { return false; }
}

// ── iPhone app: native MusicKit sign-in ──────────────────────────────────
// Inside the app the page runs at capacitor://localhost, which the MusicKit
// web sign-in can never post back to, so connecting dead-ended there. The
// AppleMusicNative plugin (ios/App/App/AppleMusicPlugin.swift) asks with the
// system prompt and returns a developer token MusicKit generated for this app
// plus the Music User Token. Every API call below still runs here; only where
// the two tokens come from changes. On the web nothing changes.
function _amNative() {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.AppleMusicNative || null;
}
// The native developer token, once the plugin has handed one over. Held in
// memory only: MusicKit caches it on the device and the plugin re-reads it.
let _amNativeDevToken = null;
function _amDevToken() { return _amNativeDevToken || APPLE_DEV_TOKEN; }
// The user's own choice, kept on the device: "1" only after a CONNECT tap
// that authorized, removed by disconnect. MusicKit keeps authorizing Plursky
// at the system level after a disconnect, so without this the next silent
// read below would hand the token straight back and a playlist could still
// be written to the account. Survives a restart, so disconnected stays
// disconnected until the user taps CONNECT again.
const _AM_NATIVE_CONNECTED = "am_native_connected_v1";
// "0" = the user tapped DISCONNECT. Distinct from never connected: the
// playlist builder still offers a first-time connect, but never re-links
// someone who chose to disconnect (MusicKit would say yes without a sheet).
function _amNativeConnected() {
  try { return localStorage.getItem(_AM_NATIVE_CONNECTED) === "1"; } catch { return false; }
}
function _amNativeDisconnected() {
  try { return localStorage.getItem(_AM_NATIVE_CONNECTED) === "0"; } catch { return false; }
}
// Bumped by every DISCONNECT. A token read, an authorize or an API call that
// started before the tap is stale once it resolves: it stores nothing and
// sends nothing. Without it a silent read already in flight when the user
// tapped DISCONNECT wrote the token straight back and the call went out.
let _amEpoch = 0;
function _amStale(epoch) { return epoch !== _amEpoch; }
// prompt=true may show the system sheet; prompt=false never does, and runs
// only for a user who connected and has not disconnected since.
async function _amNativeTokens(prompt) {
  const p = _amNative();
  if (!p) return null;
  if (!prompt && !_amNativeConnected()) return null;
  const args = { fallbackDeveloperToken: APPLE_DEV_TOKEN };
  const epoch = _amEpoch;
  const r = prompt ? await p.authorize(args) : await p.tokens(args);
  if (_amStale(epoch)) return { status: "stale" };   // DISCONNECT landed while this was in flight
  if (r?.status === "authorized" && r.userToken && r.developerToken) {
    _amNativeDevToken = r.developerToken;
    _amSyncLibraryOff = typeof r.hasCloudLibraryEnabled === "boolean" ? !r.hasCloudLibraryEnabled : null;
    try {
      localStorage.setItem("am_user_token", r.userToken);
      if (prompt) localStorage.setItem(_AM_NATIVE_CONNECTED, "1");
    } catch {}
  }
  return r;
}
// What to tell the user when the native sign-in fails. The plugin rejects
// with MusicKit's own error name as the message.
function _amNativeErrorMessage(e) {
  const msg = String(e?.message || e?.errorMessage || "");
  if (/userNotSignedIn/i.test(msg)) return "Sign in to Apple Music in the Music app first, then tap CONNECT again.";
  if (/privacyAcknowledgementRequired/i.test(msg)) return "Open the Music app once and accept Apple's terms, then tap CONNECT again.";
  if (/permissionDenied/i.test(msg)) return "Apple Music access is off for Plursky. Turn it on in Settings → Plursky, then tap CONNECT again.";
  if (e?.code === "developer_token_failed") return "Apple Music isn't set up for this build yet. Try again after the next update.";
  return "Apple Music didn't connect. Check you're signed in to the Music app, then tap CONNECT again.";
}

// Screens that show the connection listen for this, so a playlist button that
// connects (or finds the sign-in expired) updates the Apple Music card too.
function _amChanged(problem) {
  try { window.dispatchEvent(new CustomEvent("plursky:applemusic", { detail: { problem: problem || "" } })); } catch {}
}
// Apple refused the stored sign-in. MusicKit JS keeps its own copy of the
// token and authorize() hands that copy straight back, so forgetting only
// ours made every "Tap to reconnect" fail again with the same dead token.
// Loading MusicKit here also has it ready before the reconnect tap: Safari
// blocks the sign-in window when the tap is spent loading a script.
function _amForgetToken(status) {
  try { localStorage.removeItem("am_user_token"); } catch {}
  if (!_amNative()) _amWebSignOut();
  _amChanged(appleMusicFailureMessage({ ok: false, reason: "reconnect", status }));
}
function _amWebSignOut() {
  if (!_appleMusicOriginOk()) return;
  const epoch = _amEpoch;
  _ensureMusicKitConfigured().then(m => {
    // A sign-in that finished meanwhile is a new one: leave it alone.
    let fresh = null;
    try { fresh = localStorage.getItem("am_user_token"); } catch {}
    if (_amStale(epoch) || fresh) return;
    return m.unauthorize();
  }).catch(() => {});
}
// Last thing MusicKit said about the account in the iPhone app: null until it
// answers. A playlist can only be written with Sync Library on.
let _amSyncLibraryOff = null;
const AM_SYNC_LIBRARY = "Turn on Sync Library in Settings → Music so Plursky can add playlists to your library.";

async function connectAppleMusic() {
  const r = await _connectAppleMusic();
  if (r.ok) _amChanged();
  return r;
}
async function _connectAppleMusic() {
  if (!APPLE_DEV_TOKEN) return { error: "not_configured" };
  if (_amNative()) {
    try {
      const r = await _amNativeTokens(true);
      if (r?.status === "authorized" && r.userToken) {
        // Signed in, but a library playlist also needs Sync Library on.
        if (r.hasCloudLibraryEnabled === false) {
          return { ok: true, warning: AM_SYNC_LIBRARY };
        }
        return { ok: true };
      }
      if (r?.status === "denied" || r?.status === "restricted") {
        return { error: "Apple Music access is off for Plursky. Turn it on in Settings → Plursky, then tap CONNECT again." };
      }
      return { error: "Apple Music didn't connect. Tap CONNECT to try again." };
    } catch (e) {
      console.warn("[plursky:applemusic] native connect failed", e?.code, e?.message);
      return { error: _amNativeErrorMessage(e) };
    }
  }
  if (!_appleMusicOriginOk()) {
    // The iPhone app runs at capacitor://localhost too, so it gets its own
    // sentence instead of a developer's.
    return { error: window.Capacitor?.isNativePlatform?.()
      ? "Apple Music sign-in isn't available in the iPhone app yet. Build this playlist at plursky.com."
      : "Apple Music connect only works on plursky.com. Open the live site (not localhost) and tap CONNECT there." };
  }
  try {
    const music = await _ensureMusicKitConfigured();
    await music.authorize();
    const ut = music.musicUserToken;
    if (!ut) return { error: "No user token — authorization may have been denied." };
    localStorage.setItem("am_user_token", ut);
    return { ok: true };
  } catch (e) {
    const msg = e?.message || "";
    // What MusicKit reports when the sign-in window is closed or refused.
    if (/^unauthorized$/i.test(msg)) return { error: "Apple Music sign-in wasn't finished. Tap to try again." };
    // A blocked/closed popup surfaces as a bare AUTHORIZATION_ERROR (or no
    // message at all) — name the real likely cause instead of a shrug.
    if (!msg || /popup|window|blocked|AUTHORIZATION_ERROR/i.test(msg)) {
      return { error: "Apple's sign-in window couldn't open. Allow pop-ups for plursky.com, then tap CONNECT again." };
    }
    return { error: msg };
  }
}

function disconnectAppleMusic() {
  _amEpoch++;
  localStorage.removeItem("am_user_token");
  if (_amNative()) { try { localStorage.setItem(_AM_NATIVE_CONNECTED, "0"); } catch {} }
  _amNativeDevToken = null;
  // Loaded or not: a connected listener never needed the script on this visit,
  // and MusicKit's own copy of the sign-in outlived the disconnect.
  if (!_amNative()) _amWebSignOut();
  _amChanged();
}

// Paginate through the user's entire Apple Music library and return
// a flat array of {name} objects (one per unique artist).
async function fetchAppleMusicArtists() {
  const epoch = _amEpoch;
  if (_amNative()) { try { await _amNativeTokens(false); } catch {} }
  if (_amStale(epoch)) return null;
  const ut  = localStorage.getItem("am_user_token");
  if (!ut || !APPLE_DEV_TOKEN) return null;
  const headers = {
    Authorization:    `Bearer ${_amDevToken()}`,
    "Music-User-Token": ut,
  };
  const seen    = new Set();
  const artists = [];
  let offset = 0;
  try {
    while (true) {
      if (_amStale(epoch)) return null;
      const res = await fetch(
        `https://api.music.apple.com/v1/me/library/artists?limit=100&offset=${offset}`,
        { headers }
      );
      if (!res.ok) {
        // An expired sign-in answers 401 or 403. It used to show as
        // "connected, 0 matches" with no way to tell why.
        // With Sync Library off there is no library to read, but the sign-in is
        // good: keep it, and the card keeps its Sync Library note.
        if (_amNative() && _amSyncLibraryOff) break;
        if (res.status === 401 || res.status === 403) { _amForgetToken(res.status); return null; }
        break;
      }
      const json  = await res.json();
      const items = json.data || [];
      items.forEach(a => {
        const name = a.attributes?.name;
        if (name && !seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase());
          artists.push({ name });
        }
      });
      if (!json.next || items.length < 100) break;
      offset += 100;
    }
    return artists;
  } catch { return []; }
}

function _appleMusicConfigured() { return !!APPLE_DEV_TOKEN; }

// "Your Weekend Soundtrack" source — the exact songs Shazam confirmed in the
// user's captured moments. Returns unique [{ title, artist }]. Uses the raw
// confirmedTitle/confirmedArtist when present; falls back to parsing the
// "Artist — Title" display string or the moment's tagged lineup artist. This
// is the magic: the real tracks they were physically there for, not a guess.
function _collectMomentSongs() {
  let all = {};
  try { all = (typeof _readMoments === "function" ? _readMoments() : (window._readMoments?.() || {})); } catch {}
  const out = [], seen = new Set();
  for (const arr of Object.values(all || {})) {
    if (!Array.isArray(arr)) continue;
    for (const m of arr) {
      if (!m || (!m.confirmedTitle && !m.confirmedSong)) continue;
      let title = m.confirmedTitle, artist = m.confirmedArtist;
      if (!title && m.confirmedSong) {
        const parts = String(m.confirmedSong).split(" — ");
        if (parts.length >= 2) { artist = artist || parts[0]; title = parts.slice(1).join(" — "); }
        else title = m.confirmedSong;
      }
      if (!artist && m.artistId) {
        const a = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []).find(x => x.id === m.artistId);
        artist = a?.name || "";
      }
      if (!title) continue;
      const key = (title + "|" + (artist || "")).toLowerCase().trim();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ title, artist: artist || "" });
    }
  }
  return out;
}

// ── Apple Music catalog matching ─────────────────────────────
// A catalog search is ranked by relevance, not by who made the song, so the
// first result for "Lorde" can be another artist's track and the first result
// for "Ribs Lorde" can be a cover. Both used to be taken as a fallback, which
// seeded a stranger's song into the playlist with no sign anything was off.
// Now a song is used only when the catalog CREDITS the artist (one of the
// credited names equals the billed name, or one side of a B2B billing), and a
// moment's song only when its title also matches. No match → skipped, named,
// and reported; never a guess.
function _amNorm(s) {
  return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function _amCredits(artistName) {
  return String(artistName || "")
    .split(/\s*(?:,|&|\bx\b|\band\b|\bfeat\.?|\bft\.?|\bwith\b|\bvs\.?)\s*/i)
    .map(_amNorm).filter(Boolean)
    .concat(_amNorm(artistName));
}
// The billed name, its set-note-free form ("GZA performing Liquid Swords" is
// GZA) and each side of a B2B (split by the shared _b2bParts, which never
// cuts inside a parenthetical).
// Lineup print that names the act and then the show: "Paul van Dyk presents The
// Essence of Acid", 'Secret Echoes "Live"'. Plus one misprint a festival keeps
// on its own poster (EDC Mexico 2027), ruled in data/artists/overrides.json.
const _AM_MISPRINTS = { "lost frequencie": "Lost Frequencies" };
function _amActName(name) {
  const look = typeof _lookupName === "function" ? _lookupName : (x => x);
  const t = look(name).replace(/\s+(?:presents|pres\.)\s.*$/i, "").replace(/\s+["“]live["”]$/i, "").trim();
  return _AM_MISPRINTS[_amNorm(t)] || t || name;
}
// The acts to ask the catalog for. One search for "A B2B B" finds nothing, so
// each side of a B2B is asked for by itself.
function _amActs(billed) {
  const parts = typeof _b2bParts === "function" ? _b2bParts(billed) : [billed];
  return [...new Set((parts.length ? parts : [billed]).map(_amActName))];
}
// "A x B" and "A + B" may be one act's name, so they are split only after the
// whole name found nothing. Never inside a parenthetical, like _b2bParts.
function _amJointActs(name) {
  const parts = String(name || "").split(/\s+(?:x|\+)\s+(?![^()]*\))/i).map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.map(_amActName) : [];
}
// The catalog artist a billed name means, when a song search does not surface
// them ("Underworld" and "NCT" return other people's songs). Names repeat, so
// this answers only when it is clear: an exact name that is either the one
// match and Apple's first result, or the one dance act of that name and also
// the first result or the only match. Anything else is left out, not guessed.
const _amDances = a => (a?.attributes?.genreNames || []).some(g => _AM_DANCE.test(g));
const _AM_DANCE = /dance|electronic|house|techno|trance|dubstep|drum|bass|hardcore|garage|jungle/i;
function _amPickArtist(artists, name) {
  const want = _amNorm(name);
  if (!want) return null;
  const all = artists || [];
  const exact = all.filter(a => _amNorm(a?.attributes?.name) === want);
  const dance = exact.filter(_amDances);
  const first = all[0];
  if (exact.length === 1 && (exact[0] === first || dance.length === 1)) return exact[0];
  if (dance.length === 1 && dance[0] === first) return first;
  return null;
}
function _amTargets(billed) {
  const look = typeof _lookupName === "function" ? _lookupName : (x => x);
  const parts = [...(typeof _b2bParts === "function" ? _b2bParts(billed) : [billed]), ..._amActs(billed)];
  return [...new Set([billed, look(billed), ...parts, ...parts.map(look)].map(_amNorm).filter(Boolean))];
}
function _amCredited(song, billed) {
  // Spacing is not identity: the lineup's "Miss Lupe" is Apple's "MissLupe".
  const tight = x => x.replace(/ /g, "");
  const targets = _amTargets(billed).map(tight);
  if (!targets.length) return false;
  const credits = _amCredits(song?.attributes?.artistName).map(tight);
  return credits.some(c => targets.includes(c));
}
function _amBaseTitle(t) {
  return _amNorm(String(t || "").replace(/\s*[\(\[][^\)\]]*[\)\]]/g, "").replace(/\s+-\s+.*$/, ""));
}
// Songs credited to the billed act, in catalog order, capped. [] = no match.
function _amPickArtistSongs(songs, billed, limit) {
  return (songs || []).filter(s => s?.id && _amCredited(s, billed)).slice(0, limit);
}
// The one catalog song for a moment's confirmed song, or null. Exact title
// beats a base-title match ("Song (Remix)" ≠ "Song" unless nothing exact).
// An unknown artist cannot be confirmed, so it never matches.
function _amPickMomentSong(songs, title, artist) {
  if (!artist || !title) return null;
  const credited = (songs || []).filter(s => s?.id && _amCredited(s, artist));
  const t = _amNorm(title), bt = _amBaseTitle(title);
  return credited.find(s => _amNorm(s.attributes?.name) === t)
    || credited.find(s => _amBaseTitle(s.attributes?.name) === bt)
    || null;
}
function _amLog(event, detail) {
  try { console.warn(`[plursky:applemusic] ${event}`, detail === undefined ? "" : JSON.stringify(detail)); } catch {}
}
// User-facing sentence for every failure reason. Kept beside the reasons so a
// new reason cannot ship without words.
function appleMusicFailureMessage(r) {
  if (!r || r.ok) return "";
  switch (r.reason) {
    case "not_configured": return "Apple Music isn't set up in this build.";
    case "not_connected":  return r.message || "Apple Music isn't connected. Tap to connect.";
    case "empty":          return r.source === "attended" ? "No sets marked as caught at this festival yet." : "Save sets first.";
    case "no_tracks":      return r.searchFailed
      ? "Couldn't reach Apple Music's catalog. Check your connection and try again."
      : (looked => `Apple Music has no songs credited to ${looked.length === 1 ? looked[0].name : `your ${looked.length} acts`}.`)((r.skipped || []).filter(x => x.reason !== "unlinked"));
    case "unlinked":       return "We haven't confirmed which artist profiles belong to the acts you saved.";
    case "reconnect":      return r.status === 403
      ? "Apple Music refused the sign-in. Playlists need an Apple Music subscription with Sync Library on. Tap to reconnect."
      : "Apple Music sign-in expired. Tap to reconnect.";
    case "sync_off":       return AM_SYNC_LIBRARY;
    case "create_fail":    return `Apple Music refused the playlist (${r.status || "network"})${r.message ? `: ${r.message}` : ""}.`;
    default:               return `Apple Music playlist failed (${r.reason || "unknown"}).`;
  }
}

// Build an Apple Music playlist from saved/attended sets. The big win over
// Spotify: the Apple Music API has NO Development-Mode 5-user cap and NO
// playlist-creation block — any Apple Music subscriber can authorize and we
// POST /me/library/playlists directly. Inert until APPLE_DEV_TOKEN is set
// (see top of file). In set order, more tracks for higher-tier
// acts. Apple Music is the only service Plursky writes a playlist to: Spotify
// is read-only here (listening import and artist photos). Every outcome is
// logged with the [plursky:applemusic] tag (Xcode console on device, devtools
// on web).
async function createAppleMusicPlaylist(state, opts = {}) {
  const r = await _createAppleMusicPlaylist(state, opts);
  if (!r.ok) r.userMessage = appleMusicFailureMessage(r);
  _amLog(r.ok ? "created" : "failed", { reason: r.reason, status: r.status, message: r.message, added: r.added, skipped: r.skipped, url: r.url });
  return r;
}
async function _createAppleMusicPlaylist(state, opts = {}) {
  const prog = (m) => { if (opts.onProgress) opts.onProgress(m); };
  if (!APPLE_DEV_TOKEN) return { ok: false, reason: "not_configured" };
  // iPhone app: pick the native tokens back up after a restart, silently.
  const epoch = _amEpoch;
  const disconnected = { ok: false, reason: "not_connected", message: "Apple Music is disconnected. Tap CONNECT to link it again." };
  if (_amNative()) { try { await _amNativeTokens(false); } catch {} }
  if (_amStale(epoch)) return disconnected;

  let ut = null;
  try { ut = localStorage.getItem("am_user_token"); } catch {}
  if (!ut && _amNative() && _amNativeDisconnected()) {
    // Disconnected on purpose: only a CONNECT tap links Apple Music again.
    return { ok: false, reason: "not_connected", message: "Apple Music is disconnected. Tap CONNECT to link it again." };
  }
  if (!ut) {
    const c = await connectAppleMusic();           // prompts MusicKit authorize
    if (_amStale(epoch)) return disconnected;
    if (!c.ok) return { ok: false, reason: "not_connected", message: c.error };
    try { ut = localStorage.getItem("am_user_token"); } catch {}
  }
  if (!ut) return { ok: false, reason: "not_connected" };

  const devHeaders  = { Authorization: `Bearer ${_amDevToken()}` };
  const userHeaders = { ...devHeaders, "Music-User-Token": ut };

  const source = opts.source === "attended" ? "attended" : "saved";
  const sourceIds = source === "attended"
    ? Object.values(window.getAllAttended?.() || {}).flat()
    : (state.saved || []);
  const saved = sourceIds.map(id => ARTISTS.find(a => a.id === id)).filter(Boolean);
  // Songs found in moments make a soundtrack by themselves, with no set saved.
  const momentSongs = opts.soundtrack ? _collectMomentSongs() : [];
  if (!saved.length && !momentSongs.length) return { ok: false, reason: "empty", source };

  const timeKey = hhmm => { const h = parseInt(hhmm); return h < 6 ? h + 24 : h; };
  // Timed sets keep their hour order; an untimed one (NaN here before, an
  // inconsistent comparator) goes after them via the shared rule.
  const sorted = [...saved].sort((a, b) =>
    a.day !== b.day ? a.day - b.day
      : window.setTimingMin?.(a) && window.setTimingMin?.(b) ? timeKey(a.start) - timeKey(b.start)
      : window.compareSetsByTime(a, b, STAGES)
  );
  const trackLimit = tier => tier === 3 ? 5 : tier === 2 ? 4 : 3;

  // Storefront drives which catalog we search; default to US if lookup fails.
  let storefront = "us";
  try {
    const sr = await fetch("https://api.music.apple.com/v1/me/storefront", { headers: userHeaders });
    if (sr.ok) { const sj = await sr.json(); storefront = sj.data?.[0]?.id || "us"; }
    else _amLog("storefront_fallback_us", { status: sr.status });
  } catch (e) { _amLog("storefront_fallback_us", { error: String(e?.message || e) }); }

  // Apple limits how fast one app may ask, all listeners together, and answers
  // 429. Wait and ask again: an act skipped for that is not a missing act.
  // Once waiting has not helped, the rest are asked once each, so an outage
  // ends in seconds rather than minutes.
  let waitForApple = true;
  const catalog = async (path) => {
    for (let attempt = 0; ; attempt++) {
      if (_amStale(epoch)) throw Object.assign(new Error("disconnected"), { status: "stale" });
      const r = await fetch(`https://api.music.apple.com/v1/catalog/${storefront}/${path}`, { headers: devHeaders });
      if (r.ok) return r.json();
      const busy = r.status === 429 || r.status >= 500;
      if (busy && attempt >= 3) waitForApple = false;
      if (!busy || !waitForApple) throw Object.assign(new Error(`catalog ${r.status}`), { status: r.status });
      await new Promise(done => setTimeout(done, 1000 * 2 ** attempt));
    }
  };
  const search = async (term, limit) =>
    (await catalog(`search?types=songs&limit=${limit}&term=${encodeURIComponent(term)}`)).results?.songs?.data || [];
  // One act's songs: credited songs from the search, else the top songs of the
  // catalog artist this name clearly means.
  const actSongs = async (name) => {
    const found = _amPickArtistSongs(await search(name, 25), name, 25);
    return found.length ? found : (await artistSongs(name));
  };
  const artistSongs = async (name, danceOnly) => {
    const list = (await catalog(`search?types=artists&limit=25&term=${encodeURIComponent(name)}`)).results?.artists?.data;
    const artist = _amPickArtist(list, name);
    if (!artist || (danceOnly && !_amDances(artist))) return [];
    try { return _amPickArtistSongs((await catalog(`artists/${artist.id}/view/top-songs?limit=25`)).data, name, 25); }
    catch (e) { if (e.status === 404) return []; throw e; }
  };
  // Every act in a billing, taking turns, so a B2B is not all one side.
  const billedSongs = async (billed) => {
    const acts = _amActs(billed);
    const pools = [];
    for (const act of acts) {
      const own = await actSongs(act);
      if (own.length) { pools.push(own); continue; }
      // Splitting "A x B" is our reading, so each half has to be a clear dance
      // act: "Maho + Alzada" is not the rapper Alzada.
      for (const part of _amJointActs(act)) pools.push(await artistSongs(part, true));
    }
    const out = [];
    for (let i = 0; i < 25; i++) for (const p of pools) if (p[i]) out.push(p[i]);
    return out;
  };

  const tracks = [];
  const seen = new Set();
  const skipped = [];          // [{ name, kind: "act"|"song", reason }]
  let searchErrors = 0, searches = 0;

  // Soundtrack mode: lead with the exact songs Shazam confirmed in your
  // moments — the real tracks you were there for — then fill with saved sets.
  let songsMatched = 0;
  if (opts.soundtrack) {
    for (const ms of momentSongs) {
      prog(`Finding ${ms.title}…`);
      const label = ms.artist ? `${ms.artist} — ${ms.title}` : ms.title;
      if (!ms.artist) { skipped.push({ name: label, kind: "song", reason: "no_artist" }); continue; }
      searches++;
      try {
        const s = _amPickMomentSong(await search(`${ms.title} ${ms.artist}`, 10), ms.title, ms.artist);
        if (!s) { skipped.push({ name: label, kind: "song", reason: "no_match" }); continue; }
        if (!seen.has(s.id)) { seen.add(s.id); tracks.push({ id: s.id, type: "songs" }); songsMatched++; }
      } catch (e) { searchErrors++; skipped.push({ name: label, kind: "song", reason: `search_fail:${e.status || "network"}` }); }
    }
  }

  // Resolve each saved artist to catalog song IDs, kept in set order.
  for (const a of sorted) {
    if (nameLookupHeld(a.name)) { skipped.push({ name: a.name, kind: "act", reason: "unlinked" }); continue; }
    prog(`Finding ${a.name}…`);
    searches++;
    try {
      const pool = await billedSongs(a.name);
      let added = 0;
      for (const s of pool) {
        if (added >= trackLimit(a.tier)) break;
        if (!seen.has(s.id)) { seen.add(s.id); tracks.push({ id: s.id, type: "songs" }); added++; }
      }
      if (!added) skipped.push({ name: a.name, kind: "act", reason: pool.length ? "duplicates_only" : "no_match" });
    } catch (e) { searchErrors++; skipped.push({ name: a.name, kind: "act", reason: `search_fail:${e.status || "network"}` }); }
  }
  // Missing means Apple answered and had nothing. An unlinked act was never
  // searched, and one whose search failed is counted by itself.
  const missed = skipped.filter(x => x.kind === "act" && x.reason === "no_match").length;
  const unchecked = skipped.filter(x => x.kind === "act" && /^search_fail/.test(x.reason)).length;
  if (!tracks.length && !searches && skipped.length) return { ok: false, reason: "unlinked", skipped };
  if (!tracks.length) return { ok: false, reason: "no_tracks", skipped, searchFailed: searches > 0 && searchErrors === searches };

  prog("Creating playlist…");
  const CFG = window.FESTIVAL_CONFIG || {};
  const setCount = `${saved.length} set${saved.length === 1 ? "" : "s"}`;
  const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // The track searches above await; a DISCONNECT during them stops the write.
  if (_amStale(epoch)) return disconnected;
  let res;
  try {
    res = await fetch("https://api.music.apple.com/v1/me/library/playlists", {
      method: "POST",
      headers: { ...userHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        attributes: {
          name: opts.soundtrack ? `${CFG.shortName || "Festival"} — Your Weekend` : `${CFG.shortName || "Festival"} — Plursky`,
          description: opts.soundtrack
            ? `${songsMatched} song${songsMatched === 1 ? "" : "s"} you were there for${saved.length ? ` + ${setCount}` : ""} · built with Plursky · ${dateStr}`
            : `${setCount} · built with Plursky · ${dateStr}`,
        },
        relationships: { tracks: { data: tracks } },
      }),
    });
  } catch (e) {
    return { ok: false, reason: "create_fail", message: String(e?.message || e), skipped };
  }
  if (!res.ok) {
    let detail = "";
    try { const j = await res.json(); detail = j.errors?.[0]?.detail || j.errors?.[0]?.title || ""; } catch {}
    // The sign-in is fine when the app says Sync Library is off: signing in
    // again would only fail the same way.
    if (_amNative() && _amSyncLibraryOff) return { ok: false, reason: "sync_off", status: res.status, message: detail, skipped };
    if (res.status === 401 || res.status === 403) {
      _amForgetToken(res.status);
      return { ok: false, reason: "reconnect", status: res.status, message: detail, skipped };
    }
    return { ok: false, reason: "create_fail", status: res.status, message: detail, skipped };
  }
  let id = null;
  try { const j = await res.json(); id = j.data?.[0]?.id || null; } catch {}
  // Library-playlist deep link — opens the Music app on iOS, web player otherwise.
  const url = id ? `https://music.apple.com/library/playlist/${id}` : null;
  return { ok: true, service: "apple", added: tracks.length, missed, unchecked, skipped, songsMatched, id, url };
}

// ShazamKit bridge — iOS only, auto-detects via Capacitor
if (window.Capacitor?.isNativePlatform()) {
  try {
    window.ShazamPlugin = window.Capacitor.Plugins.ShazamPlugin || null;
  } catch { window.ShazamPlugin = null; }
} else {
  window.ShazamPlugin = null;
}


const SPOTIFY_CLIENT_ID     = "2219c68606c54629a8799f467a996a81";
const SPOTIFY_REDIRECT_WEB  = "https://plursky.com/callback";
// v132: native iOS uses a custom URL scheme so Spotify's redirect comes back
// INTO the app via Capacitor's appUrlOpen listener (vs. dumping the user
// into a web tab at the wrong origin). Requires:
//   • Info.plist registers the `plursky` URL scheme (see CFBundleURLTypes)
//   • Spotify dashboard adds `plursky://callback` to Redirect URIs
function _isNativeApp() {
  return !!window.Capacitor?.isNativePlatform?.();
}
const SPOTIFY_REDIRECT_NATIVE = "plursky://callback";
function _spotifyRedirectUri() {
  return _isNativeApp() ? SPOTIFY_REDIRECT_NATIVE : SPOTIFY_REDIRECT_WEB;
}
// Back-compat alias — pre-v132 code referenced SPOTIFY_REDIRECT directly.
const SPOTIFY_REDIRECT = SPOTIFY_REDIRECT_WEB;
const SPOTIFY_SCOPES    = "user-top-read user-read-recently-played user-library-read user-read-private user-read-email user-follow-read playlist-read-private";

// Genre keywords → EDC stage affinity
const STAGE_GENRES = {
  kinetic:  ["big room", "progressive house", "electro house", "edm", "dutch", "future house", "pop dance"],
  cosmic:   ["melodic bass", "future bass", "breakbeat", "big beat", "melodic", "indie electronic"],
  circuit:  ["techno", "melodic techno", "minimal techno", "industrial techno", "dark techno", "detroit techno"],
  neon:     ["house", "deep house", "afro house", "acid house", "organic house", "microhouse"],
  quantum:  ["trance", "psytrance", "uplifting trance", "vocal trance", "progressive trance", "goa"],
  stereo:   ["tech house", "bass house", "slap house", "uk house", "underground"],
  bionic:   ["indie dance", "nu disco", "french house", "electro", "uk garage", "disco"],
  basspod:  ["dubstep", "riddim", "uk bass", "brostep", "drum and bass", "dnb", "liquid dnb", "bass music"],
  waste:    ["hardstyle", "hardcore", "uptempo", "hard dance", "gabber", "rawstyle"],
};

// ── PKCE helpers ─────────────────────────────────────────────
// crypto.getRandomValues is available everywhere we care about; if not we
// fall back to Math.random (only called for the verifier, which is opaque).
function _randString(n) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let out = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    for (let i = 0; i < n; i++) out += chars[buf[i] % chars.length];
  } else {
    for (let i = 0; i < n; i++) out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// Pure-JS SHA-256 — drop-in fallback for environments where
// crypto.subtle.digest is missing (Safari over HTTP, some installed-PWA
// webviews, etc.). Returns an ArrayBuffer of 32 bytes.
const _SHA256_K = new Uint32Array([
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
]);
function _sha256js(str) {
  const utf8 = new TextEncoder().encode(str);
  const len = utf8.length;
  const paddedLen = ((len + 9 + 63) >> 6) << 6;
  const buf = new Uint8Array(paddedLen);
  buf.set(utf8);
  buf[len] = 0x80;
  const bitLen = len * 8;
  buf[paddedLen - 4] = (bitLen >>> 24) & 0xff;
  buf[paddedLen - 3] = (bitLen >>> 16) & 0xff;
  buf[paddedLen - 2] = (bitLen >>> 8) & 0xff;
  buf[paddedLen - 1] = bitLen & 0xff;
  const H = new Uint32Array([
    0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19,
  ]);
  const W = new Uint32Array(64);
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) {
      W[t] = (buf[i+t*4]<<24) | (buf[i+t*4+1]<<16) | (buf[i+t*4+2]<<8) | buf[i+t*4+3];
    }
    for (let t = 16; t < 64; t++) {
      const x = W[t-15], y = W[t-2];
      const s0 = ((x>>>7)|(x<<25)) ^ ((x>>>18)|(x<<14)) ^ (x>>>3);
      const s1 = ((y>>>17)|(y<<15)) ^ ((y>>>19)|(y<<13)) ^ (y>>>10);
      W[t] = (W[t-16] + s0 + W[t-7] + s1) >>> 0;
    }
    let a=H[0],b=H[1],c=H[2],d=H[3],e=H[4],f=H[5],g=H[6],h=H[7];
    for (let t = 0; t < 64; t++) {
      const S1 = ((e>>>6)|(e<<26)) ^ ((e>>>11)|(e<<21)) ^ ((e>>>25)|(e<<7));
      const ch = (e & f) ^ ((~e) & g);
      const T1 = (h + S1 + ch + _SHA256_K[t] + W[t]) >>> 0;
      const S0 = ((a>>>2)|(a<<30)) ^ ((a>>>13)|(a<<19)) ^ ((a>>>22)|(a<<10));
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const T2 = (S0 + mj) >>> 0;
      h = g; g = f; f = e; e = (d + T1) >>> 0;
      d = c; c = b; b = a; a = (T1 + T2) >>> 0;
    }
    H[0]=(H[0]+a)>>>0; H[1]=(H[1]+b)>>>0; H[2]=(H[2]+c)>>>0; H[3]=(H[3]+d)>>>0;
    H[4]=(H[4]+e)>>>0; H[5]=(H[5]+f)>>>0; H[6]=(H[6]+g)>>>0; H[7]=(H[7]+h)>>>0;
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    out[i*4]   = (H[i] >>> 24) & 0xff;
    out[i*4+1] = (H[i] >>> 16) & 0xff;
    out[i*4+2] = (H[i] >>> 8)  & 0xff;
    out[i*4+3] =  H[i]         & 0xff;
  }
  return out.buffer;
}

async function _sha256(plain) {
  // Prefer WebCrypto when available; fall back to pure JS otherwise.
  // Some Safari/PWA contexts expose `crypto` but `crypto.subtle` is undefined.
  if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
    try {
      return await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain));
    } catch {
      // fall through to JS fallback
    }
  }
  return _sha256js(plain);
}
function _b64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// iOS PWA + Android TWA in "standalone" mode have their own localStorage
// silo. OAuth redirects break out to the system browser, which can't see
// the PKCE verifier we just saved → connect fails. Detect that case and
// warn the user before redirecting.
function isStandalonePWA() {
  return (typeof window !== "undefined") &&
    (window.matchMedia?.("(display-mode: standalone)").matches ||
     window.navigator.standalone === true);
}
function isMobile() {
  return /iphone|ipad|ipod|android/i.test(navigator.userAgent);
}

// Build the Spotify authorize URL + persist the PKCE verifier. We pre-warm
// this on module load so the eventual click handler can navigate
// synchronously — iOS Safari silently blocks redirects that happen *after*
// `await` chains in click handlers (the user-gesture token expires).
async function _buildSpotifyAuthUrl() {
  const verifier  = _randString(128);
  const challenge = _b64url(await _sha256(verifier));
  // Persist in BOTH stores. iOS Safari occasionally drops one across the
  // auth-domain redirect; the other usually survives.
  try { localStorage.setItem("spotify_pkce_verifier", verifier); } catch {}
  try { sessionStorage.setItem("spotify_pkce_verifier", verifier); } catch {}
  try { sessionStorage.setItem("spotify_pkce_owner", localStorage.getItem("plursky_cloud_user_v1") || ""); } catch {} // callback.html checks it
  // Note: `spotify_auth_scopes` is the GRANTED-scope record, not the requested
  // one — only callback.html writes it (after the token exchange returns the
  // actual `scope` field). Writing here would falsely promise scopes that
  // Spotify might silently downgrade if the user denied any.
  const params = new URLSearchParams({
    client_id:             SPOTIFY_CLIENT_ID,
    response_type:         "code",
    redirect_uri:          _spotifyRedirectUri(),
    code_challenge_method: "S256",
    code_challenge:        challenge,
    scope:                 SPOTIFY_SCOPES,
    // Force the consent screen even for previously-authorized users so newly
    // added scopes (playlist-read-private etc.) actually get granted instead
    // of Spotify silently re-issuing a token with the old scope set.
    show_dialog:           "true",
  });
  return "https://accounts.spotify.com/authorize?" + params;
}

// v132 native OAuth: exchange the auth code for a token in-process. On the
// web this is done by callback.html; on native we never hit a web page so
// we replicate the logic here. Records the granted scope + caches profile.
async function _spotifyExchangeCode(code, redirectUri) {
  const verifier =
    localStorage.getItem("spotify_pkce_verifier") ||
    sessionStorage.getItem("spotify_pkce_verifier");
  if (!verifier) return { error: "session_lost" };
  try {
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id:     SPOTIFY_CLIENT_ID,
        grant_type:    "authorization_code",
        code,
        redirect_uri:  redirectUri,
        code_verifier: verifier,
      }),
    });
    const data = await res.json();
    if (!data.access_token) return { error: data.error_description || data.error || "no_token" };
    try {
      localStorage.setItem("spotify_token",         data.access_token);
      localStorage.setItem("spotify_refresh_token", data.refresh_token || "");
      localStorage.setItem("spotify_expires",       Date.now() + data.expires_in * 1000);
      if (data.scope) localStorage.setItem("spotify_auth_scopes", data.scope);
      localStorage.removeItem("spotify_pkce_verifier");
      sessionStorage.removeItem("spotify_pkce_verifier");
    } catch {}
    // Pre-fetch profile so home/me screens render personalised on first paint.
    try {
      const profRes = await fetch("https://api.spotify.com/v1/me", {
        headers: { Authorization: "Bearer " + data.access_token },
      });
      if (profRes.ok) {
        const p = await profRes.json();
        localStorage.setItem("spotify_profile", JSON.stringify({
          id: p.id,
          name: p.display_name || null,
          email: p.email || null,
          image: p.images?.[0]?.url || null,
          country: p.country || null,
          product: p.product || null,
        }));
      }
    } catch {}
    return { ok: true };
  } catch (e) {
    return { error: e?.message || "network" };
  }
}

// Capacitor's appUrlOpen fires when iOS hands a `plursky://...` URL to the
// app. We listen for `plursky://callback?code=...` here, run the token
// exchange, close the in-app browser, and notify React via a custom event
// the SpotifyScreen (and Me-tab account card) listen for.
let _spotifyNativeHandlerRegistered = false;
function _registerNativeSpotifyHandler() {
  if (_spotifyNativeHandlerRegistered) return;
  const App = window.Capacitor?.Plugins?.App;
  const Browser = window.Capacitor?.Plugins?.Browser;
  if (!App?.addListener) return;
  _spotifyNativeHandlerRegistered = true;
  App.addListener("appUrlOpen", async (event) => {
    const url = event?.url || "";
    if (!/^plursky:\/\/callback/i.test(url)) return;
    let parsed;
    try { parsed = new URL(url); } catch { return; }
    const code  = parsed.searchParams.get("code");
    const error = parsed.searchParams.get("error");
    // Close the in-app SafariViewController; user lands back in Plursky.
    try { await Browser?.close?.(); } catch {}
    if (error || !code) {
      _spotifyDebugToast("Spotify connect cancelled.", "#9b1c1c");
      try { window.dispatchEvent(new CustomEvent("plursky-spotify-connect", { detail: { error: error || "no_code" } })); } catch {}
      return;
    }
    const { error: exErr } = await _spotifyExchangeCode(code, SPOTIFY_REDIRECT_NATIVE);
    if (exErr) {
      _spotifyDebugToast("Spotify connect failed: " + exErr, "#9b1c1c");
      try { window.dispatchEvent(new CustomEvent("plursky-spotify-connect", { detail: { error: exErr } })); } catch {}
      return;
    }
    // Success — React state lives one layer up; broadcast and let listeners
    // setState({ spotifyConnected: true, spotifyProfile: ... }).
    try { window.dispatchEvent(new CustomEvent("plursky-spotify-connect", { detail: { ok: true } })); } catch {}
  });
}
if (typeof window !== "undefined") _registerNativeSpotifyHandler();

// Cached URL ready by the time the user actually taps CONNECT.
let _SPOTIFY_AUTH_URL = null;
let _SPOTIFY_AUTH_ERR = null;
function _prewarmSpotifyAuth() {
  _SPOTIFY_AUTH_URL = null;
  _SPOTIFY_AUTH_ERR = null;
  return _buildSpotifyAuthUrl()
    .then(u => { _SPOTIFY_AUTH_URL = u; })
    .catch(e => { _SPOTIFY_AUTH_ERR = e; });
}
// Kick off immediately at module load.
if (typeof window !== "undefined") _prewarmSpotifyAuth();

// One-shot v80 migration: pre-v80 versions wrote the REQUESTED scope string
// (not the granted one) to spotify_auth_scopes on every page load, falsely
// promising scopes the running token may not have. Wipe it for any user who
// hasn't migrated yet, so the read-scope checks fail closed.
if (typeof window !== "undefined") {
  try {
    if (!localStorage.getItem("plursky_scope_migration_v80")) {
      localStorage.removeItem("spotify_auth_scopes");
      localStorage.setItem("plursky_scope_migration_v80", "1");
    }
  } catch {}
}

// Tiny visible toast — used when something silently goes wrong on iOS.
// We DOM-inject so it works even if React state is in a bad place.
function _spotifyDebugToast(text, color) {
  try {
    const el = document.createElement("div");
    el.textContent = text;
    el.style.cssText = `
      position:fixed;left:50%;bottom:80px;transform:translateX(-50%);
      background:${color || "#1a120d"};color:#f7ede0;
      padding:10px 14px;border-radius:10px;
      font:12px/1.4 'Geist Mono',monospace;letter-spacing:.4px;
      z-index:99999;max-width:88%;text-align:center;
      box-shadow:0 8px 24px rgba(0,0,0,0.4);
    `;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  } catch {}
}

function startSpotifyAuth() {
  // Native iOS (Capacitor): open the auth URL in an in-app SafariViewController
  // via @capacitor/browser. Spotify redirects back to `plursky://callback?code=…`,
  // which iOS hands to the app via App.appUrlOpen — handled by the listener
  // registered at module load. The in-browser SafariViewController also keeps
  // the user's existing Spotify session cookie from Safari, so most users get
  // a one-tap "Allow" sheet instead of a full email/password form.
  if (_isNativeApp()) {
    const Browser = window.Capacitor?.Plugins?.Browser;
    if (!Browser?.open) {
      _spotifyDebugToast("Spotify connect needs an app update.", "#9b1c1c");
      return;
    }
    const go = (url) => {
      Browser.open({ url, presentationStyle: "popover" }).catch(err => {
        _spotifyDebugToast("Spotify connect failed: " + (err?.message || err), "#9b1c1c");
      });
    };
    if (_SPOTIFY_AUTH_URL) { go(_SPOTIFY_AUTH_URL); return; }
    _spotifyDebugToast("Preparing Spotify…", "#1a120d");
    _buildSpotifyAuthUrl().then(go).catch(err => {
      _spotifyDebugToast("Spotify connect failed: " + (err?.message || err), "#9b1c1c");
    });
    return;
  }

  // Web (plursky.com): Mobile-PWA OAuth gotcha — installed-PWA standalone mode
  // has its own localStorage silo that the system browser can't see, so the
  // PKCE verifier we just wrote is unreachable after redirect. Warn and let
  // the user opt out.
  if (isStandalonePWA() && isMobile()) {
    const ack = confirm(
      "Heads up: Spotify login is more reliable in your phone's browser " +
      "than in this installed app.\n\n" +
      "Tap OK to continue here (may fail), or Cancel and open plursky.com " +
      "in Safari/Chrome to connect there first."
    );
    if (!ack) return;
  }

  // Fast path: URL is already pre-computed → navigate synchronously inside
  // the user-gesture handler. This is what iOS Safari needs.
  if (_SPOTIFY_AUTH_URL) {
    window.location.assign(_SPOTIFY_AUTH_URL);
    return;
  }

  // The pre-warm failed earlier — surface it so we don't fail silently.
  if (_SPOTIFY_AUTH_ERR) {
    _spotifyDebugToast(
      "Spotify init failed: " + (_SPOTIFY_AUTH_ERR.message || _SPOTIFY_AUTH_ERR),
      "#9b1c1c"
    );
    _prewarmSpotifyAuth(); // try again in the background
    return;
  }

  // Pre-warm hasn't resolved yet (unusual — sha256 is sub-millisecond).
  // Compute now and navigate when ready; if it never finishes we toast.
  _spotifyDebugToast("Preparing Spotify…", "#1a120d");
  _buildSpotifyAuthUrl()
    .then(url => { window.location.assign(url); })
    .catch(err => {
      _spotifyDebugToast(
        "Spotify connect failed: " + (err && err.message ? err.message : "unknown"),
        "#9b1c1c"
      );
    });
}

function disconnectSpotify(setState, state) {
  // Keep spotify_pkce_verifier — startSpotifyAuth() may be called immediately
  // after disconnect (reconnect flow) and still needs the pre-warmed verifier.
  // callback.html removes it after a successful token exchange.
  ["spotify_token","spotify_refresh_token","spotify_expires","spotify_profile",
   "spotify_auth_scopes"]
    .forEach(k => localStorage.removeItem(k));
  // Drop cached scan results — stale data with old (limited) scopes would
  // otherwise persist and the user wouldn't see the playlist-matched artists
  // appear after reconnecting with the broader scope set.
  setState({ ...state, spotifyConnected: false, spotifyProfile: null });
}

// Returns a valid access token, silently refreshing via the refresh token if expired.
// Returns null if no token and no refresh token (user must reconnect).
async function getValidToken() {
  const token = localStorage.getItem("spotify_token");
  const expires = localStorage.getItem("spotify_expires");
  if (token && expires && Date.now() < parseInt(expires) - 60000) return token;
  const refreshToken = localStorage.getItem("spotify_refresh_token");
  if (!refreshToken) return null;
  try {
    const res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type:    "refresh_token",
        refresh_token: refreshToken,
        client_id:     SPOTIFY_CLIENT_ID,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data.access_token) return null;
    localStorage.setItem("spotify_token",   data.access_token);
    localStorage.setItem("spotify_expires", Date.now() + data.expires_in * 1000);
    if (data.refresh_token) localStorage.setItem("spotify_refresh_token", data.refresh_token);
    return data.access_token;
  } catch { return null; }
}

// Read the cached Spotify profile (set by callback.html on first connect).
// Falls back to fetching /me if missing — runs lazily on demand.
function getSpotifyProfileSync() {
  try {
    const raw = localStorage.getItem("spotify_profile");
    const prof = raw ? JSON.parse(raw) : null;
    // Profiles cached before the fix stored the raw Spotify id as the name
    // when the account had no display name. An id is not a name.
    if (prof && prof.name && prof.name === prof.id) prof.name = null;
    return prof;
  } catch { return null; }
}
async function ensureSpotifyProfile() {
  const cached = getSpotifyProfileSync();
  if (cached) return cached;
  const token = await getValidToken();
  if (!token) return null;
  try {
    const res = await fetch("https://api.spotify.com/v1/me", {
      headers: { Authorization: "Bearer " + token },
    });
    if (!res.ok) return null;
    const p = await res.json();
    const prof = {
      id: p.id,
      name: p.display_name || null,
      email: p.email || null,
      image: p.images?.[0]?.url || null,
      country: p.country || null,
      product: p.product || null,
    };
    localStorage.setItem("spotify_profile", JSON.stringify(prof));
    return prof;
  } catch { return null; }
}

// Pick the right artist when Spotify returns multiple name collisions.
// E.g. "Westend" (EDC tech-house DJ) vs "Westend" (rock band). Strategy:
// exact-name matches first; among those, prefer electronic genres; tie-break
// by Spotify popularity. Falls back to substring matches if no exact hit.
const _ELECTRONIC_HINTS = ["electronic","dance","edm","house","techno","trance","dubstep","bass","garage","hardstyle","breakbeat","trap","electro","club","rave","tech","ambient","downtempo","progressive","jungle","phonk","riddim","dnb","drum and bass","drum & bass","psytrance","synthwave","moombahton","nu-disco","disco","hardcore","dance-pop"];
function _isElectronicArtist(a) {
  const gs = a?.genres || [];
  if (gs.length === 0) return false;
  return gs.some(g => {
    const lower = String(g).toLowerCase();
    return _ELECTRONIC_HINTS.some(k => lower.includes(k));
  });
}
function _pickArtistMatch(items, ln) {
  if (!items || items.length === 0) return null;
  const byPop = arr => [...arr].sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  const exact = items.filter(a => a.name.toLowerCase() === ln);
  if (exact.length) {
    const elec = exact.filter(_isElectronicArtist);
    return (elec.length ? byPop(elec) : byPop(exact))[0];
  }
  const partial = items.filter(a =>
    a.name.toLowerCase().includes(ln) || ln.includes(a.name.toLowerCase())
  );
  if (partial.length) {
    const elec = partial.filter(_isElectronicArtist);
    return (elec.length ? byPop(elec) : byPop(partial))[0];
  }
  return null;
}

// Returns full artist objects (with .genres array, deduped across all 3 time ranges,
// each tagged with a `_score` weighting recent listens 3×, 6mo 2×, all-time 1×).
// Returns null on token expiry, [] on error.
// Returns EDC artists the user follows on Spotify but hasn't saved to their lineup.
// Paginates up to 200 followed artists (4 pages × 50).
async function fetchFollowedEdcArtists(savedIds) {
  const token = await getValidToken();
  if (!token) return [];
  const savedNames = new Set(
    savedIds
      .map(id => ARTISTS.find(a => a.id === id))
      .filter(Boolean)
      .flatMap(a => _b2bParts(a.name).map(s => s.trim().toLowerCase()))
  );
  const followedLower = [];
  let after = null;
  for (let page = 0; page < 4; page++) {
    try {
      const url = `https://api.spotify.com/v1/me/following?type=artist&limit=50${after ? "&after=" + after : ""}`;
      const res = await fetch(url, { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) break;
      const json = await res.json();
      const items = json.artists?.items || [];
      items.forEach(a => followedLower.push(a.name.toLowerCase()));
      after = json.artists?.cursors?.after;
      if (!after || items.length < 50) break;
    } catch { break; }
  }
  if (!followedLower.length) return [];
  const result = [];
  const seen = new Set();
  ARTISTS.forEach(a => {
    // A name in the listener's library says nothing about an unlinked act.
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    const parts = _b2bParts(a.name).map(s => s.trim().toLowerCase());
    const follows = parts.some(p => followedLower.some(f => f === p || f.includes(p) || p.includes(f)));
    if (follows && !savedIds.includes(a.id)) { seen.add(a.id); result.push(a); }
  });
  return result;
}

async function fetchSpotifyTopArtists(onProgress) {
  const _progress = (msg) => { try { onProgress?.(msg); } catch {} };
  const token = await getValidToken();
  if (!token) return [];
  const ranges = [
    { range: "short_term",  weight: 3 },  // last 4 weeks
    { range: "medium_term", weight: 2 },  // last 6 months
    { range: "long_term",   weight: 1 },  // all-time
  ];
  try {
    const responses = await Promise.all(ranges.map(({ range }) =>
      fetch(`https://api.spotify.com/v1/me/top/artists?limit=50&time_range=${range}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
    ));
    if (responses.some(r => r.status === 401)) {
      ["spotify_token","spotify_expires"].forEach(k => localStorage.removeItem(k));
      return null;
    }
    _progress("TOP ARTISTS");
    const datas = await Promise.all(responses.map(r => r.ok ? r.json() : { items: [] }));
    // Dedupe by artist id; score = Σ weight × (51 − rank) across the ranges they appear in.
    const byId = new Map();
    ranges.forEach(({ weight }, i) => {
      (datas[i]?.items || []).forEach((artist, idx) => {
        const score = (51 - (idx + 1)) * weight;
        const cur = byId.get(artist.id);
        if (cur) cur._score += score;
        else byId.set(artist.id, { ...artist, _score: score });
      });
    });
    const top = Array.from(byId.values()).sort((a, b) => b._score - a._score);

    // Persist artist images keyed by lowercase name for ArtistScreen hero
    putArtistImages(top.map(a => ({ name: a.name, url: a.images?.[0]?.url, source: "spotify", spotifyId: a.id })));

    // Also pull recently-played + Liked Songs so artists you've played even
    // once (but aren't in your top 50) get matched against the lineup.
    // Charlotte de Witte / one-off plays were invisible before this.
    const seen = new Set(top.map(a => a.id));
    const extras = [];
    const pull = async (url, sourceTag, baseScore) => {
      try {
        const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
        if (!r.ok) return;  // silently degrade if scope missing on legacy tokens
        const d = await r.json();
        (d.items || []).forEach(item => {
          (item.track?.artists || []).forEach(a => {
            if (!a?.id || seen.has(a.id)) return;
            seen.add(a.id);
            extras.push({ id: a.id, name: a.name, genres: [], _score: baseScore, _source: sourceTag });
          });
        });
      } catch {}
    };
    _progress("LIKED SONGS + FOLLOWING");
    // Pull recently-played (max 50) + first 6 pages of liked songs (300 tracks).
    // More pages → more EDM artists who appear only a few times in the library.
    // Followed artists — cursor-paginated, different shape from track-based pulls.
    // An artist you follow but never play (e.g. you like an EDM act's posts but
    // listen to other genres at home) was invisible to the matcher before this.
    const pullFollowing = async () => {
      let after = null;
      for (let page = 0; page < 4; page++) {
        try {
          const url = `https://api.spotify.com/v1/me/following?type=artist&limit=50${after ? "&after=" + after : ""}`;
          const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
          if (!r.ok) return;
          const d = await r.json();
          const items = d.artists?.items || [];
          items.forEach(a => {
            if (!a?.id || seen.has(a.id)) return;
            seen.add(a.id);
            extras.push({ id: a.id, name: a.name, genres: a.genres || [], _score: 50, _source: "following" });
          });
          after = d.artists?.cursors?.after;
          if (!after || items.length < 50) break;
        } catch { return; }
      }
    };
    await Promise.all([
      pull("https://api.spotify.com/v1/me/player/recently-played?limit=50", "recent", 60),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=0",   "saved", 40),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=50",  "saved", 35),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=100", "saved", 30),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=150", "saved", 25),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=200", "saved", 20),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=250", "saved", 15),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=300", "saved", 12),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=350", "saved", 10),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=400", "saved", 8),
      pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=450", "saved", 6),
      pullFollowing(),
    ]);

    _progress("SCANNING PLAYLISTS");
    // Walk ALL playlists (owned + followed) — paginate both the playlist list
    // and each playlist's tracks so a 1000-song playlist is fully scanned.
    // _playlistCount stays 0 if the scope or token blocks the list endpoint.
    // _playlistScanOk is true only if the endpoint responded with HTTP 2xx at
    // least once — distinguishes "0 playlists" from "API call failed".
    // Scope pre-check: if the stored auth scopes (written by _buildSpotifyAuthUrl
    // since v54) don't include playlist-read-private, surface the banner now
    // rather than letting the scan silently return an empty playlist list.
    const _storedScopes = (() => { try { return localStorage.getItem("spotify_auth_scopes") || ""; } catch { return ""; } })();
    const _missingScopeRecord = _storedScopes !== "" && !_storedScopes.includes("playlist-read-private");
    let _playlistCount = 0;
    let _playlistScanOk = _missingScopeRecord ? false : false; // stays false until first HTTP 2xx
    // Retry helper — Spotify throttles bursty token traffic with 429.
    // Treating 429 as "scan failed" surfaces a misleading reconnect banner,
    // so retry up to 3 times honoring Retry-After before giving up.
    const fetchPlaylistsWithRetry = async (url) => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const r = await fetch(url, { headers: { Authorization: "Bearer " + token } });
        if (r.status !== 429) return r;
        const retryAfter = parseInt(r.headers.get("Retry-After") || "2");
        const wait = Math.min(retryAfter * 1000, 4000) + attempt * 500;
        if (attempt < 2) await new Promise(res => setTimeout(res, wait));
      }
      return null;
    };
    try {
      // Fetch every playlist the user has (paginate the list — max 50 per page)
      const allPlaylists = [];
      let plOffset = 0;
      while (true) {
        const plRes = await fetchPlaylistsWithRetry(
          `https://api.spotify.com/v1/me/playlists?limit=50&offset=${plOffset}`
        );
        if (!plRes || !plRes.ok) break;
        _playlistScanOk = true;
        const plData = await plRes.json();
        const items = (plData.items || []).filter(p => p?.id);
        allPlaylists.push(...items);
        if (items.length < 50 || !plData.next) break;
        plOffset += 50;
      }
      _playlistCount = allPlaylists.length;

      // Per-playlist: paginate every track page (100 tracks at a time)
      // No `fields=` param — avoids comma encoding bugs that break `next`
      const fetchPl = async (pl) => {
        try {
          let offset = 0;
          while (true) {
            const tr = await fetchPlaylistsWithRetry(
              `https://api.spotify.com/v1/playlists/${pl.id}/tracks?limit=100&offset=${offset}`
            );
            if (!tr || !tr.ok) break;
            const td = await tr.json();
            const items = td.items || [];
            items.forEach(item => {
              // Primary track artists
              (item.track?.artists || []).forEach(a => {
                if (!a?.id || seen.has(a.id)) return;
                seen.add(a.id);
                extras.push({ id: a.id, name: a.name, genres: [], _score: 25, _source: "playlist" });
              });
              // Remix / edit credits buried in the track title:
              // "Song (Layton Giordani Remix)" → extract "Layton Giordani".
              // EDM labels often credit remixers only in the title, not as a
              // track artist — this catches them.
              const title = item.track?.name || "";
              // Spotify formats remix credits three ways: "(Name Remix)",
              // "[Name Remix]", or " - Name Remix" (dash with no parens, e.g.
              // "Drinkee - Sofi Tukker Remix"). All three covered below.
              const rxMatch = title.match(/\(\s*([^)]+?)\s+(?:Remix|Edit|Mix|Rework|Bootleg|Flip|VIP)\s*\)/i)
                           || title.match(/\[\s*([^\]]+?)\s+(?:Remix|Edit|Mix|Rework|Bootleg|Flip|VIP)\s*\]/i)
                           || title.match(/\s[-–—]\s+([^-–—]+?)\s+(?:Remix|Edit|Mix|Rework|Bootleg|Flip|VIP)\s*$/i);
              if (rxMatch) {
                const remixerRaw = rxMatch[1].trim();
                // A track can have a compound remixer credit like "A & B" — split on & / x / vs
                remixerRaw.split(/\s*[&,]\s*|\s+(?:x|vs\.?)\s+/i).forEach(rName => {
                  const n = rName.trim();
                  if (!n || seen.has("remix_" + n.toLowerCase())) return;
                  seen.add("remix_" + n.toLowerCase());
                  extras.push({ id: "remix_" + n.toLowerCase(), name: n, genres: [], _score: 20, _source: "playlist" });
                });
              }
            });
            // Stop when we received fewer than a full page, or Spotify says no more
            if (items.length < 100 || !td.next) break;
            offset += 100;
          }
        } catch {}
      };

      // 6-wide concurrency keeps us under Spotify's rate limit
      for (let i = 0; i < allPlaylists.length; i += 6) {
        _progress(`PLAYLIST ${Math.min(i + 6, allPlaylists.length)}/${allPlaylists.length}`);
        await Promise.all(allPlaylists.slice(i, i + 6).map(fetchPl));
      }
    } catch {}

    const result = [...top, ...extras];
    result._playlistCount = _playlistCount;
    result._playlistScanOk = _playlistScanOk;

    // S1: Cache artist scores for video overlay + artist card stats
    const cache = {};
    result.forEach(a => {
      if (a.name) cache[a.name.toLowerCase()] = { score: a._score || 0, playCount: Math.round((a._score || 0) / 3), source: a._source || "top" };
    });
    window._spotifyArtistCache = cache;

    return result;
  } catch {
    return [];
  }
}

// Search Spotify for a 30-sec preview URL for a given artist name.
// Spotify deprecated `preview_url` for new apps in late 2024, so many tracks
// return null; then there is no preview (the artist screen says NO PREVIEW
// AVAILABLE). There is deliberately no iTunes fallback: its previews may only
// promote store content next to a store badge. See _previewPlayable (chrome.jsx).
async function fetchPreviewUrl(artistName) {
  if (nameLookupHeld(artistName)) return null;
  artistName = typeof _lookupName === "function" ? _lookupName(artistName) : artistName;  // artist.jsx
  const cacheKey = "preview_urls_v1";
  const cached = _prunePreviewCache()[artistName.toLowerCase()];  // Spotify entries only
  if (cached) return cached;

  const _cachePreview = (result) => {
    if (!_previewPlayable(result)) return null;
    try {
      const cached = _prunePreviewCache();
      cached[artistName.toLowerCase()] = result;
      localStorage.setItem(cacheKey, JSON.stringify(cached));
    } catch {}
    return result;
  };

  const token = localStorage.getItem("spotify_token");
  const firstWord = artistName.toLowerCase().split(" ")[0];

  if (token) {
    try {
      const q   = encodeURIComponent(artistName);
      const res = await fetch(
        `https://api.spotify.com/v1/search?q=${q}&type=track&limit=10`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data   = await res.json();
        const tracks = data.tracks?.items || [];
        const first  = tracks.find(t =>
          t.preview_url &&
          t.artists.some(a => a.name.toLowerCase().includes(firstWord))
        ) || tracks.find(t => t.preview_url);
        if (first) return _cachePreview({ url: first.preview_url, name: first.name, source: "spotify" });
      }
    } catch {}
  }

  return null;
}

// Match Spotify artist names against the EDC lineup.
// B2B entries ("A b2b B") are kept as a single entry — the full compound
// set shows in the matched list. Matching fires if ANY individual part of
// the B2B name is found in the user's Spotify library, so "Peggy Gou b2b
// Ki/Ki" surfaces if you follow Peggy Gou.
function matchLineupArtists(spotifyArtists) {
  if (!spotifyArtists?.length) return [];
  const names = spotifyArtists.map(a => a.name.toLowerCase());
  const result = [];
  const seen   = new Set();

  ARTISTS.forEach(a => {
    // A name in the listener's library says nothing about an unlinked act.
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    const parts = _b2bParts(a.name).map(s => s.trim().toLowerCase());
    const matches = parts.some(part => names.some(n => part.includes(n) || n.includes(part)));
    if (!matches) return;
    seen.add(a.id);
    result.push(a);
  });
  return result;
}

// Count genre frequencies and score each EDC stage
function analyzeGenres(spotifyArtists) {
  const counts = {};
  spotifyArtists.forEach(artist => {
    (artist.genres || []).forEach(g => { counts[g] = (counts[g] || 0) + 1; });
  });

  const stageScores = {};
  STAGES.forEach(s => { stageScores[s.id] = 0; });
  Object.entries(counts).forEach(([genre, count]) => {
    Object.entries(STAGE_GENRES).forEach(([sid, keywords]) => {
      if (keywords.some(k => genre.includes(k))) {
        stageScores[sid] = (stageScores[sid] || 0) + count;
      }
    });
  });

  const maxScore = Math.max(...Object.values(stageScores), 1);
  const topGenres = Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([genre, count]) => ({ genre, count }));
  const stageRecs = Object.entries(stageScores)
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([id, score]) => ({
      stage: STAGES.find(s => s.id === id),
      pct:   Math.round((score / maxScore) * 100),
    }));

  return { topGenres, stageRecs };
}

// EDC artists you'd probably love but aren't already in your Spotify top.
// Scored by stage affinity (your genre profile → stage weights) + tier bonus.
function getDiscoveries(spotifyArtists, matched, savedIds, max = 8) {
  if (!spotifyArtists?.length) return [];
  // Use real IDs (strip B2B virtual suffix) so matched B2B halves don't leak
  // into the discovery list under the original compound entry ID.
  const matchedIds = new Set((matched || []).map(a => a._realId || a.id));
  const savedSet   = new Set(savedIds || []);
  // Stage profile: count how many of your top artist genres map to each EDC stage.
  const stageProfile = {};
  STAGES.forEach(s => { stageProfile[s.id] = 0; });
  spotifyArtists.forEach(a => {
    (a.genres || []).forEach(g => {
      Object.entries(STAGE_GENRES).forEach(([sid, kws]) => {
        if (kws.some(k => g.includes(k))) stageProfile[sid] += 1;
      });
    });
  });
  const total = Math.max(1, Object.values(stageProfile).reduce((a, b) => a + b, 0));
  // Identify the user's strongest stage so we can call it out by name in the
  // recommendation reason ("matches your top stage").
  const ranked = Object.entries(stageProfile).sort((a, b) => b[1] - a[1]);
  const topStageId = ranked[0]?.[1] > 0 ? ranked[0][0] : null;
  const scored = ARTISTS
    .filter(a => !matchedIds.has(a.id) && !savedSet.has(a.id) && a.tier >= 2)
    .map(a => {
      const stageWeight = (stageProfile[a.stage] || 0) / total;
      const tierBonus   = a.tier * 0.5; // light nudge toward primetime/headliner picks
      const stage       = STAGES.find(s => s.id === a.stage);
      const stageShort  = stage?.short || stage?.name || a.stage;
      let reason;
      if (a.stage === topStageId && stageWeight > 0) reason = `Your top stage · ${stageShort}`;
      else if (stageWeight > 0)                     reason = `Matches your ${stageShort} taste`;
      else                                           reason = null;
      return { artist: { ...a, _reason: reason }, score: stageWeight * 100 + tierBonus };
    });
  // Only surface picks with a real genre-fit reason — random "headliner you
  // haven't heard" suggestions assumed unfamiliarity that wasn't there.
  const meaningful = scored.filter(s => s.artist._reason);
  return meaningful.sort((a, b) => b.score - a.score).slice(0, max).map(s => s.artist);
}

// Window exports — same set spotify.jsx exported for this cluster before
// the split, so existing call sites are unaffected.
Object.assign(window, {
  startSpotifyAuth, ensureSpotifyProfile, getSpotifyProfileSync,
  fetchPreviewUrl,
  connectAppleMusic, disconnectAppleMusic, createAppleMusicPlaylist, appleMusicFailureMessage, _amPickArtistSongs, _amPickArtist, _amActs, _amJointActs, _amPickMomentSong, _appleMusicConfigured, _ensureMusicKitConfigured, _amNative,
  _collectMomentSongs,
});
