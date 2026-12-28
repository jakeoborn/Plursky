// ─────────────────────────────────────────────────────────────────
// spotify-api.jsx — Spotify + Apple Music integration (monolith split 2/N)
// Extracted verbatim from spotify.jsx.
//
// Pure logic, no React components: Apple Music (MusicKit) connect/fetch,
// Spotify PKCE auth + token refresh + profile, Spotify data fetching
// (top artists / followed / Liked Songs), and lineup matching.
//
// Cross-file contract (unchanged): top-level decls are global across these
// babel scripts, so bare call sites in app/artist/supabase
// (startSpotifyAuth, getValidToken, getSpotifyProfileSync,
// ensureSpotifyProfile) resolve at runtime regardless of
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
      if (!json.next || items.length < 100) { if (!_amStale(epoch)) _amLibrarySeen = { epoch, names: new Set(artists.map(a => _amNorm(a.name))) }; break; }
      offset += 100;
    }
    return artists;
  } catch { return []; }
}

// What the listener plays: up to 50 songs played lately and the first songs of
// the playlists they made. Apple's catalog says who each song is by, so an act
// comes with its Apple Music id and no name is guessed. Songs in a playlist we
// built say nothing about taste: `ours` names the acts only those brought in.
// { artists: [{ name, id }], known: [name], ours: [name] }, or null when Apple
// won't say; a mix then goes by everything else.
let _amPlaysAsked = null;
// Acts a playlist of ours brought to a library that did not hold them. Only
// these may be taken out of it again: sitting in our playlist does not prove
// the listener didn't have them before.
let _amLibrarySeen = null; // { epoch, names }: the whole library, when it was read
const AM_INTRODUCED_KEY = "plursky_am_introduced_v1";
function _amIntroduced() {
  try { const l = JSON.parse(localStorage.getItem(AM_INTRODUCED_KEY) || "[]"); return new Set(Array.isArray(l) ? l : []); } catch { return new Set(); }
}
function _amRememberIntroduced(names) {
  if (_amLibrarySeen?.epoch !== _amEpoch) return;
  const all = _amIntroduced();
  for (const n of names.map(_amNorm)) if (n && !_amLibrarySeen.names.has(n)) all.add(n);
  try { localStorage.setItem(AM_INTRODUCED_KEY, JSON.stringify([...all].slice(-400))); } catch {}
}
function fetchAppleMusicPlays() {
  const ut = localStorage.getItem("am_user_token");
  if (!ut) return Promise.resolve(null);
  if (_amPlaysAsked?.epoch !== _amEpoch || _amPlaysAsked.ut !== ut) {
    const asked = { epoch: _amEpoch, ut, got: _amReadPlays().catch(() => null) };
    _amPlaysAsked = asked;
    asked.got.then(got => { if (!got && _amPlaysAsked === asked) _amPlaysAsked = null; });
  }
  return _amPlaysAsked.got;
}
async function _amReadPlays() {
  const epoch = _amEpoch;
  if (_amNative()) { try { await _amNativeTokens(false); } catch {} }
  const ut = localStorage.getItem("am_user_token");
  if (!ut || !APPLE_DEV_TOKEN || _amStale(epoch)) return null;
  const get = async path => {
    // After a disconnect the sign-in we hold is not ours to use: ask nothing more.
    if (_amStale(epoch)) return null;
    const r = await fetch(`https://api.music.apple.com/v1/${path}`, { headers: { Authorization: `Bearer ${_amDevToken()}`, "Music-User-Token": ut } });
    return r.ok && !_amStale(epoch) ? (await r.json()).data || [] : null;
  };
  const songId = s => s?.type === "songs" ? s.id : s?.attributes?.playParams?.catalogId;
  const [lately, before, lists] = await Promise.all([get("me/recent/played/tracks?types=songs&limit=30"), get("me/recent/played/tracks?types=songs&limit=20&offset=30"), get("me/library/playlists?limit=100")]);
  if (!lately && !lists) return null;
  const text = p => `${p.attributes?.description?.standard || ""} ${p.attributes?.description?.short || ""}`;
  const isOurs = p => /built with plursky/i.test(text(p));
  const newest = (lists || []).filter(p => p.attributes?.canEdit).sort((a, b) => String(b.attributes.dateAdded || "").localeCompare(String(a.attributes.dateAdded || "")));
  const read = [...newest.filter(p => !isOurs(p)).slice(0, 5), ...newest.filter(isOurs).slice(0, 3)];
  const played = new Set([...(lately || []), ...(before || [])].map(songId).filter(Boolean)), kept = new Set(), built = new Set();
  for (const p of read) for (const s of (await get(`me/library/playlists/${encodeURIComponent(p.id)}/tracks?limit=100`)) || []) { const id = songId(s); if (id) (isOurs(p) ? built : kept).add(id); }
  const ids = [...new Set([...played, ...[...kept].slice(0, 200), ...[...built].slice(0, 200)])];
  const by = new Map(), known = new Set(), ours = new Set();
  for (let i = 0; i < ids.length; i += 100) {
    for (const song of (await get(`catalog/us/songs?ids=${ids.slice(i, i + 100).join(",")}&include=artists&fields[songs]=name,artists`)) || []) {
      for (const a of song.relationships?.artists?.data || []) {
        const name = a.attributes?.name;
        if (!name) continue;
        if (!played.has(song.id) && !kept.has(song.id)) { ours.add(name); continue; }
        known.add(name);
        if (built.has(song.id) && !kept.has(song.id)) continue;
        const e = by.get(a.id) || { name, id: a.id, n: 0 };
        e.n += (played.has(song.id) ? 2 : 0) + (kept.has(song.id) ? 1 : 0);
        by.set(a.id, e);
      }
    }
  }
  if (_amStale(epoch)) return null;
  return { artists: [...by.values()].sort((a, b) => b.n - a.n).map(({ name, id }) => ({ name, id })), known: [...known], ours: [...ours].filter(n => !known.has(n)) };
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
    case "no_taste": return "Tap a few acts you love first.";
    case "no_close": return "Nobody on this lineup sounds close to those acts. Add a few more favorites.";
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

// The order a playlist follows, for either service: day, then hour. An untimed
// set goes after the timed ones via the shared rule.
function _playlistSetOrder(sets) {
  const timeKey = hhmm => { const h = parseInt(hhmm); return h < 6 ? h + 24 : h; };
  return [...sets].sort((a, b) =>
    a.day !== b.day ? a.day - b.day
      : window.setTimingMin?.(a) && window.setTimingMin?.(b) ? timeKey(a.start) - timeKey(b.start)
      : window.compareSetsByTime(a, b, STAGES)
  );
}
const _playlistTracksFor = tier => tier === 3 ? 5 : tier === 2 ? 4 : 3;

// Build an Apple Music playlist from saved/attended sets. The big win over
// Spotify: the Apple Music API has NO Development-Mode 5-user cap and NO
// playlist-creation block — any Apple Music subscriber can authorize and we
// POST /me/library/playlists directly. Inert until APPLE_DEV_TOKEN is set
// (see top of file). In set order, more tracks for higher-tier
// acts. Spotify's builder is createSpotifyPlaylist, below. Every outcome is
// logged with the [plursky:applemusic] tag (Xcode console on device, devtools
// on web).
// The Music app on iPhone and iPad takes every music.apple.com link but cannot
// open one library playlist: it reads the id as a catalog one and answers "Item
// Not Available". Its Library is as deep as a link goes
// (developer.apple.com/forums/thread/692903), so open that and name the playlist.
// An iPad's browser calls itself a Mac; the touch screen gives it away.
function _amOpensLibraryOnly() {
  return _amNative() || /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
}

const _amOpenTarget = url => _amOpensLibraryOnly() ? "music://music.apple.com/library" : url;

function openAppleMusicPlaylist(url) {
  const target = _amOpenTarget(url);
  // The app opens over this page; a new tab would stay behind, blank.
  if (target !== url) window.location.href = target;
  else window.open(url, "_blank", "noopener");
}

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

  // "lineup": Plursky's own pick of the bill (opts.ids, best known first), for
  // a listener with no saved sets and an empty Apple Music library.
  // "taste": acts on the bill that sound like the listener's favorites (taste-mix.jsx).
  const source = ["attended", "lineup", "taste"].includes(opts.source) ? opts.source : "saved";
  const sourceIds = source === "attended"
    ? Object.values(window.getAllAttended?.() || {}).flat()
    : source === "lineup" ? (opts.ids || [])
    : (state.saved || []);
  const saved = sourceIds.map(id => ARTISTS.find(a => a.id === id)).filter(Boolean);
  // Songs found in moments make a soundtrack by themselves, with no set saved.
  const momentSongs = opts.soundtrack ? _collectMomentSongs() : [];
  if (source !== "taste" && !saved.length && !momentSongs.length) return { ok: false, reason: "empty", source };

  const sorted = source === "lineup" ? saved : _playlistSetOrder(saved);
  const trackLimit = tier => source === "lineup" ? 3 : _playlistTracksFor(tier);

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

  let mix = null;
  if (source === "taste") {
    try { mix = await tasteMixFor(state, { ...opts, catalog, onStep: prog }); }
    catch (e) {
      if (e.status === "stale" || _amStale(epoch)) return disconnected;
      return { ok: false, reason: "no_tracks", searchFailed: true, message: String(e?.message || e) };
    }
    if (!mix.order.length) return { ok: false, reason: mix.seeds.length ? "no_close" : "no_taste" };
  }

  const tracks = (mix?.order || []).map(x => ({ id: x.song.id, type: "songs" }));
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
  for (const a of mix ? [] : sorted) {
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
  const setCount = mix ? tasteMixNote(mix) : source === "lineup" ? `Songs from ${sorted.length} acts on the lineup` : `${saved.length} set${saved.length === 1 ? "" : "s"}`;
  const dateStr = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
  // The track searches above await; a DISCONNECT during them stops the write.
  if (_amStale(epoch)) return disconnected;
  const name = `${CFG.shortName || "Festival"} — ${opts.soundtrack ? "Your Weekend" : mix ? "Your Taste" : source === "lineup" ? "Lineup" : "Plursky"}`;
  let res;
  try {
    res = await fetch("https://api.music.apple.com/v1/me/library/playlists", {
      method: "POST",
      headers: { ...userHeaders, "Content-Type": "application/json" },
      body: JSON.stringify({
        attributes: {
          name,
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
  // The web player opens this; iPhone and iPad cannot (openAppleMusicPlaylist).
  const url = id ? `https://music.apple.com/library/playlist/${id}` : null;
  _amPlaysAsked = null; // the new playlist is one of ours: read again next time
  if (mix) rememberTasteMix(mix);
  _amRememberIntroduced(mix ? mix.acts.filter(a => a.isNew).map(a => a.name) : source === "lineup" ? sorted.flatMap(a => _amActs(a.name)) : []);
  return { ok: true, service: "apple", mix, added: tracks.length, missed, unchecked, skipped, songsMatched, id, url, name };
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
// Only what matching needs (Spotify Developer Terms V.3: "only request the data
// you need"), plus the one private playlist the listener asks for. No email,
// country, plan, recent plays, or reading of anyone's playlists.
// scripts/test-spotify-policy.mjs holds this list.
const SPOTIFY_SCOPES = "user-top-read user-follow-read user-library-read playlist-modify-private";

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
          image: p.images?.[0]?.url || null,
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

// Everything Plursky keeps that came from Spotify. Disconnecting removes all of
// it (Developer Terms V.8: delete the person's Spotify data once they
// disconnect), not only the tokens.
const _SPOTIFY_DATA_KEYS = ["spotify_token", "spotify_refresh_token", "spotify_expires", "spotify_profile",
  "spotify_auth_scopes", "spotify_matched_ids_v1", "spotify_matched_v1", "spotify_top_artists_v1",
  "spotify_artist_data_v1", "preview_urls_v1"];
// Goes up at each disconnect. A request that was already out checks it before it
// saves, so a late answer can't put deleted data back.
let _spotifyEpoch = 0;
function disconnectSpotify(setState) {
  _spotifyEpoch++;
  // Keep spotify_pkce_verifier — startSpotifyAuth() may be called immediately
  // after disconnect (reconnect flow) and still needs the pre-warmed verifier.
  // callback.html removes it after a successful token exchange.
  for (const k of _SPOTIFY_DATA_KEYS) { try { localStorage.removeItem(k); } catch {} }
  setState(s => ({ ...s, spotifyConnected: false, spotifyProfile: null }));
}
// Left by older versions: numbers and song previews kept without an end date,
// and profile fields Plursky no longer reads. Cleared once at load.
function _dropOldSpotifyData() {
  try {
    for (const k of ["spotify_matched_v1", "spotify_top_artists_v1", "spotify_artist_data_v1", "preview_urls_v1"]) localStorage.removeItem(k);
    const p = JSON.parse(localStorage.getItem("spotify_profile") || "null");
    if (p && ("email" in p || "country" in p || "product" in p)) {
      localStorage.setItem("spotify_profile", JSON.stringify({ id: p.id, name: p.name || null, image: p.image || null }));
    }
  } catch {}
}
if (typeof window !== "undefined") _dropOldSpotifyData();

// Returns a valid access token, silently refreshing via the refresh token if expired.
// Returns null if no token and no refresh token (user must reconnect).
async function getValidToken() {
  const token = localStorage.getItem("spotify_token");
  const expires = localStorage.getItem("spotify_expires");
  if (token && expires && Date.now() < parseInt(expires) - 60000) return token;
  const refreshToken = localStorage.getItem("spotify_refresh_token");
  if (!refreshToken) return null;
  const epoch = _spotifyEpoch;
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
    if (!data.access_token || epoch !== _spotifyEpoch) return null;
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
  const epoch = _spotifyEpoch;
  const token = await getValidToken();
  if (!token) return null;
  try {
    const res = await fetch("https://api.spotify.com/v1/me", {
      headers: { Authorization: "Bearer " + token },
    });
    if (!res.ok) return null;
    const p = await res.json();
    if (epoch !== _spotifyEpoch) return null;
    const prof = {
      id: p.id,
      name: p.display_name || null,
      image: p.images?.[0]?.url || null,
    };
    localStorage.setItem("spotify_profile", JSON.stringify(prof));
    return prof;
  } catch { return null; }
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
  const followed = new Set();
  let after = null;
  for (let page = 0; page < 4; page++) {
    try {
      const url = `https://api.spotify.com/v1/me/following?type=artist&limit=50${after ? "&after=" + after : ""}`;
      const res = await fetch(url, { headers: { Authorization: "Bearer " + token } });
      if (!res.ok) break;
      const json = await res.json();
      const items = json.artists?.items || [];
      items.forEach(a => followed.add(_sameActKey(a.name)));
      after = json.artists?.cursors?.after;
      if (!after || items.length < 50) break;
    } catch { break; }
  }
  if (!followed.size) return [];
  const result = [];
  const seen = new Set();
  ARTISTS.forEach(a => {
    // A name in the listener's library says nothing about an unlinked act.
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    const follows = _actIsAmong(a.name, followed);
    if (follows && !savedIds.includes(a.id)) { seen.add(a.id); result.push(a); }
  });
  return result;
}

async function fetchSpotifyTopArtists(onProgress) {
  const _progress = (msg) => { try { onProgress?.(msg); } catch {} };
  const epoch = _spotifyEpoch;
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

    if (epoch !== _spotifyEpoch) return [];

    // Persist artist images keyed by lowercase name for ArtistScreen hero
    putArtistImages(top.map(a => ({ name: a.name, url: a.images?.[0]?.url, source: "spotify", spotifyId: a.id })));

    // Liked Songs and followed artists too, so an act outside your top 50 is
    // still matched against the lineup.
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

    const result = [...top, ...extras];
    return result;
  } catch {
    return [];
  }
}

// The same act under two spellings: accents, case, punctuation and a set note
// ("Goldie live") aside. Never part of a name: "Ye" is not Yellow Claw. A name
// with no Latin letters is compared as written.
function _sameActKey(name) {
  const n = photoLookupName(String(name || ""));
  return _spotifyNameKey(n) || n.trim().toLowerCase();
}
// The billed name itself, or either side of a B2B.
const _actIsAmong = (billed, keys) => [billed, ..._b2bParts(billed)].some(n => keys.has(_sameActKey(n)));

// Match Spotify artist names against the EDC lineup.
// B2B entries ("A b2b B") are kept as a single entry — the full compound
// set shows in the matched list. Matching fires if ANY individual part of
// the B2B name is found in the user's Spotify library, so "Peggy Gou b2b
// Ki/Ki" surfaces if you follow Peggy Gou.
function matchLineupArtists(spotifyArtists) {
  if (!spotifyArtists?.length) return [];
  const names = new Set(spotifyArtists.map(a => _sameActKey(a.name)));
  const result = [];
  const seen   = new Set();

  ARTISTS.forEach(a => {
    // A name in the listener's library says nothing about an unlinked act.
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    if (!_actIsAmong(a.name, names)) return;
    seen.add(a.id);
    result.push(a);
  });
  return result;
}

// ── Spotify, while Spotify reviews the app ────────────────────────────────────
// Until Spotify approves the Business application, only the owner and five
// named people can connect, so the Connect button is not shown to everyone.
// plursky.com/?spotify=preview turns it on in that browser, which is how
// Spotify's reviewer reaches it. Set SPOTIFY_OPEN_TO_ALL once approved.
const SPOTIFY_OPEN_TO_ALL = false;
function _readSpotifyPreview() {
  try {
    const v = new URLSearchParams(window.location.search).get("spotify");
    if (v === "preview") localStorage.setItem("plursky_spotify_preview", "1");
    if (v === "off") localStorage.removeItem("plursky_spotify_preview");
  } catch {}
}
if (typeof window !== "undefined") _readSpotifyPreview();
function spotifyConnectOffered() {
  if (SPOTIFY_OPEN_TO_ALL) return true;
  try { return localStorage.getItem("plursky_spotify_preview") === "1"; } catch { return false; }
}

// ── Spotify playlist ──────────────────────────────────────────────────────────
// One private playlist in the listener's own account, from the sets they saved,
// only when they tap the button. These two POSTs are the only things Plursky
// ever writes to Spotify (scripts/test-no-spotify-playlist-write.mjs).
function spotifyPlaylistFailureMessage(r) {
  if (!r || r.ok) return "";
  switch (r.reason) {
    case "empty":     return "Save sets first.";
    case "unlinked":  return "We haven't confirmed which artist profiles belong to the acts you saved.";
    case "no_tracks": return r.searchFailed ? "Couldn't reach Spotify. Check your connection and try again."
      : "Spotify has no songs for the acts you saved.";
    case "reconnect": return "Spotify needs your permission to add a playlist. Tap to connect again.";
    case "disconnected": return "Spotify is disconnected.";
    case "items_fail": return "Spotify made the playlist but didn't take the songs. Try again.";
    default:          return `Spotify refused the playlist (${r.status || "network"}). Try again.`;
  }
}
async function createSpotifyPlaylist(state, opts = {}) {
  /** @type {any} */
  let r;
  try { r = await _createSpotifyPlaylist(state, opts); }
  catch (e) { r = { ok: false, reason: e?.reason || "create_fail", status: e?.status }; }
  if (!r.ok) r.userMessage = spotifyPlaylistFailureMessage(r);
  return r;
}
async function _createSpotifyPlaylist(state, opts) {
  const epoch = _spotifyEpoch;
  const stop = (reason, status) => { throw Object.assign(new Error(reason), { reason, status }); };
  const live = () => { if (epoch !== _spotifyEpoch) stop("disconnected"); };
  const sets = _playlistSetOrder((state.saved || []).map(id => ARTISTS.find(a => a.id === id)).filter(Boolean));
  if (!sets.length) return { ok: false, reason: "empty" };
  // Connected before playlists existed: that permission was never asked for.
  const granted = (localStorage.getItem("spotify_auth_scopes") || "").split(/\s+/);
  if (!granted.includes("playlist-modify-private")) return { ok: false, reason: "reconnect" };
  const headers = async () => {
    const token = await getValidToken();
    live();
    if (!token) stop("reconnect");
    return { Authorization: "Bearer " + token, "Content-Type": "application/json" };
  };
  // Spotify answers 429 with the seconds to wait. A long wait is an answer, not
  // something to sit through.
  const settle = async (ask) => {
    for (let attempt = 0; ; attempt++) {
      const res = await ask(await headers());
      live();
      const wait = parseInt(res.headers.get("Retry-After")) || 1;
      if (res.status !== 429 || attempt >= 3 || wait > 10) return res;
      await new Promise(done => setTimeout(done, wait * 1000));
      live();
    }
  };

  const uris = [], skipped = [];
  let searches = 0, searchErrors = 0;
  // The artist with exactly this name, then only songs credited to that artist:
  // a near name or a cover never gets in.
  const actSongs = async (act) => {
    const q = encodeURIComponent(`artist:"${act.replace(/"/g, "")}"`);
    const res = await settle(h => fetch(`https://api.spotify.com/v1/search?type=artist,track&limit=10&q=${q}`, { headers: h }));
    if (res.status === 401) stop("reconnect", 401);
    if (!res.ok) throw Object.assign(new Error("search"), { search: true });
    const d = await res.json();
    live();
    const artist = _spotifyExactArtist(d.artists?.items, act);
    return artist ? (d.tracks?.items || []).filter(t => t?.uri && (t.artists || []).some(a => a.id === artist.id)).map(t => t.uri) : [];
  };
  for (const set of sets) {
    if (nameLookupHeld(set.name)) { skipped.push({ name: set.name, reason: "unlinked" }); continue; }
    opts.onProgress?.(`Finding ${actDisplayName(set.name)}…`);
    searches++;
    try {
      const pools = [];
      for (const act of _amActs(set.name)) {
        const own = await actSongs(act);
        if (own.length) pools.push(own);
        else for (const part of _amJointActs(act)) pools.push(await actSongs(part));
      }
      // The acts of a B2B take turns.
      const pool = [];
      for (let i = 0; i < 10; i++) for (const p of pools) if (p[i] && !uris.includes(p[i]) && !pool.includes(p[i])) pool.push(p[i]);
      if (pool.length) uris.push(...pool.slice(0, _playlistTracksFor(set.tier)));
      else skipped.push({ name: set.name, reason: pools.some(p => p.length) ? "duplicates_only" : "no_match" });
    } catch (e) {
      if (e.reason) throw e;
      searchErrors++;
      skipped.push({ name: set.name, reason: "search_fail" });
    }
  }
  if (!uris.length && !searches) return { ok: false, reason: "unlinked", skipped };
  if (!uris.length) return { ok: false, reason: "no_tracks", skipped, searchFailed: searchErrors === searches };

  opts.onProgress?.("Creating playlist…");
  const n = sets.length;
  const made = await settle(h => fetch("https://api.spotify.com/v1/me/playlists", {
    method: "POST", headers: h,
    body: JSON.stringify({
      name: `${window.FESTIVAL_CONFIG?.shortName || "Festival"} — Plursky`,
      description: `From ${n} set${n === 1 ? "" : "s"} you saved in Plursky`,
      public: false,
    }),
  }));
  if (made.status === 401 || made.status === 403) return { ok: false, reason: "reconnect", status: made.status, skipped };
  if (!made.ok) return { ok: false, reason: "create_fail", status: made.status, skipped };
  const list = await made.json();
  live();
  const url = list.external_urls?.spotify || `https://open.spotify.com/playlist/${list.id}`;
  for (let i = 0; i < uris.length; i += 100) {
    const put = await settle(h => fetch(`https://api.spotify.com/v1/playlists/${list.id}/items`, {
      method: "POST", headers: h, body: JSON.stringify({ uris: uris.slice(i, i + 100) }),
    }));
    if (!put.ok) return { ok: false, reason: "items_fail", status: put.status, skipped, url };
  }
  return {
    ok: true, added: uris.length, skipped, url,
    missed: skipped.filter(x => x.reason === "no_match").length,
    unchecked: skipped.filter(x => x.reason === "search_fail").length,
  };
}

// Window exports — same set spotify.jsx exported for this cluster before
// the split, so existing call sites are unaffected.
Object.assign(window, {
  startSpotifyAuth, ensureSpotifyProfile, getSpotifyProfileSync, createSpotifyPlaylist, spotifyConnectOffered,
  connectAppleMusic, disconnectAppleMusic, createAppleMusicPlaylist, openAppleMusicPlaylist, appleMusicFailureMessage, _amPickArtistSongs, _amPickArtist, _amActs, _amJointActs, _amPickMomentSong, _appleMusicConfigured, _ensureMusicKitConfigured, _amNative,
  _collectMomentSongs,
});
