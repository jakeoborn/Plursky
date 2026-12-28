var APPLE_DEV_TOKEN = "eyJhbGciOiJFUzI1NiIsImtpZCI6Ik5CS0M4MjVOOVcifQ.eyJpc3MiOiJYNTRROVA3NDNTIiwiaWF0IjoxNzk1MDQ4MjM5LCJleHAiOjE4MTA4MjUyMzl9.QjTmKYpBrjJiO4J1RCDy172W2_5kLtrGvu3xa0XNiIMmPU3DKxozfSLthM9XWxORPlz8wehgrXtvSICmtEXZGw";
var _mkReady = false;
var _mkLoadP = null;
function _loadMusicKit() {
  if (_mkReady) return Promise.resolve();
  if (_mkLoadP) return _mkLoadP;
  _mkLoadP = new Promise((res, rej) => {
    var s = document.createElement("script");
    s.src = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
    s.onload = () => {
      _mkReady = true;
      res();
    };
    s.onerror = rej;
    document.head.appendChild(s);
  });
  return _mkLoadP;
}
var _mkConfigured = false;
async function _ensureMusicKitConfigured() {
  if (!APPLE_DEV_TOKEN) throw new Error("not_configured");
  await _loadMusicKit();
  if (!_mkConfigured) {
    await MusicKit.configure({
      developerToken: APPLE_DEV_TOKEN,
      app: {
        name: "Plursky",
        build: "1.0.0"
      }
    });
    _mkConfigured = true;
  }
  return MusicKit.getInstance();
}
var AM_AUTHORIZED_HOSTS = ["plursky.com", "www.plursky.com"];
function _appleMusicOriginOk() {
  try {
    return AM_AUTHORIZED_HOSTS.includes(location.hostname);
  } catch {
    return false;
  }
}
function _amNative() {
  var cap = window.Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.AppleMusicNative || null;
}
var _amNativeDevToken = null;
function _amDevToken() {
  return _amNativeDevToken || APPLE_DEV_TOKEN;
}
var _AM_NATIVE_CONNECTED = "am_native_connected_v1";
function _amNativeConnected() {
  try {
    return localStorage.getItem(_AM_NATIVE_CONNECTED) === "1";
  } catch {
    return false;
  }
}
function _amNativeDisconnected() {
  try {
    return localStorage.getItem(_AM_NATIVE_CONNECTED) === "0";
  } catch {
    return false;
  }
}
var _amEpoch = 0;
function _amStale(epoch) {
  return epoch !== _amEpoch;
}
async function _amNativeTokens(prompt) {
  var p = _amNative();
  if (!p) return null;
  if (!prompt && !_amNativeConnected()) return null;
  var args = {
    fallbackDeveloperToken: APPLE_DEV_TOKEN
  };
  var epoch = _amEpoch;
  var r = prompt ? await p.authorize(args) : await p.tokens(args);
  if (_amStale(epoch)) return {
    status: "stale"
  };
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
function _amNativeErrorMessage(e) {
  var msg = String(e?.message || e?.errorMessage || "");
  if (/userNotSignedIn/i.test(msg)) return "Sign in to Apple Music in the Music app first, then tap CONNECT again.";
  if (/privacyAcknowledgementRequired/i.test(msg)) return "Open the Music app once and accept Apple's terms, then tap CONNECT again.";
  if (/permissionDenied/i.test(msg)) return "Apple Music access is off for Plursky. Turn it on in Settings → Plursky, then tap CONNECT again.";
  if (e?.code === "developer_token_failed") return "Apple Music isn't set up for this build yet. Try again after the next update.";
  return "Apple Music didn't connect. Check you're signed in to the Music app, then tap CONNECT again.";
}
function _amChanged(problem) {
  try {
    window.dispatchEvent(new CustomEvent("plursky:applemusic", {
      detail: {
        problem: problem || ""
      }
    }));
  } catch {}
}
function _amForgetToken(status) {
  try {
    localStorage.removeItem("am_user_token");
  } catch {}
  if (!_amNative()) _amWebSignOut();
  _amChanged(appleMusicFailureMessage({
    ok: false,
    reason: "reconnect",
    status
  }));
}
function _amWebSignOut() {
  if (!_appleMusicOriginOk()) return;
  var epoch = _amEpoch;
  _ensureMusicKitConfigured().then(m => {
    var fresh = null;
    try {
      fresh = localStorage.getItem("am_user_token");
    } catch {}
    if (_amStale(epoch) || fresh) return;
    return m.unauthorize();
  }).catch(() => {});
}
var _amSyncLibraryOff = null;
var AM_SYNC_LIBRARY = "Turn on Sync Library in Settings → Music so Plursky can add playlists to your library.";
async function connectAppleMusic() {
  var r = await _connectAppleMusic();
  if (r.ok) _amChanged();
  return r;
}
async function _connectAppleMusic() {
  if (!APPLE_DEV_TOKEN) return {
    error: "not_configured"
  };
  if (_amNative()) {
    try {
      var r = await _amNativeTokens(true);
      if (r?.status === "authorized" && r.userToken) {
        if (r.hasCloudLibraryEnabled === false) {
          return {
            ok: true,
            warning: AM_SYNC_LIBRARY
          };
        }
        return {
          ok: true
        };
      }
      if (r?.status === "denied" || r?.status === "restricted") {
        return {
          error: "Apple Music access is off for Plursky. Turn it on in Settings → Plursky, then tap CONNECT again."
        };
      }
      return {
        error: "Apple Music didn't connect. Tap CONNECT to try again."
      };
    } catch (e) {
      console.warn("[plursky:applemusic] native connect failed", e?.code, e?.message);
      return {
        error: _amNativeErrorMessage(e)
      };
    }
  }
  if (!_appleMusicOriginOk()) {
    return {
      error: window.Capacitor?.isNativePlatform?.() ? "Apple Music sign-in isn't available in the iPhone app yet. Build this playlist at plursky.com." : "Apple Music connect only works on plursky.com. Open the live site (not localhost) and tap CONNECT there."
    };
  }
  try {
    var music = await _ensureMusicKitConfigured();
    await music.authorize();
    var ut = music.musicUserToken;
    if (!ut) return {
      error: "No user token — authorization may have been denied."
    };
    localStorage.setItem("am_user_token", ut);
    return {
      ok: true
    };
  } catch (e) {
    var msg = e?.message || "";
    if (/^unauthorized$/i.test(msg)) return {
      error: "Apple Music sign-in wasn't finished. Tap to try again."
    };
    if (!msg || /popup|window|blocked|AUTHORIZATION_ERROR/i.test(msg)) {
      return {
        error: "Apple's sign-in window couldn't open. Allow pop-ups for plursky.com, then tap CONNECT again."
      };
    }
    return {
      error: msg
    };
  }
}
function disconnectAppleMusic() {
  _amEpoch++;
  localStorage.removeItem("am_user_token");
  if (_amNative()) {
    try {
      localStorage.setItem(_AM_NATIVE_CONNECTED, "0");
    } catch {}
  }
  _amNativeDevToken = null;
  if (!_amNative()) _amWebSignOut();
  _amChanged();
}
async function fetchAppleMusicArtists() {
  var epoch = _amEpoch;
  if (_amNative()) {
    try {
      await _amNativeTokens(false);
    } catch {}
  }
  if (_amStale(epoch)) return null;
  var ut = localStorage.getItem("am_user_token");
  if (!ut || !APPLE_DEV_TOKEN) return null;
  var headers = {
    Authorization: `Bearer ${_amDevToken()}`,
    "Music-User-Token": ut
  };
  var seen = new Set();
  var artists = [];
  var offset = 0;
  try {
    while (true) {
      if (_amStale(epoch)) return null;
      var res = await fetch(`https://api.music.apple.com/v1/me/library/artists?limit=100&offset=${offset}`, {
        headers
      });
      if (!res.ok) {
        if (_amNative() && _amSyncLibraryOff) break;
        if (res.status === 401 || res.status === 403) {
          _amForgetToken(res.status);
          return null;
        }
        break;
      }
      var json = await res.json();
      var items = json.data || [];
      items.forEach(a => {
        var name = a.attributes?.name;
        if (name && !seen.has(name.toLowerCase())) {
          seen.add(name.toLowerCase());
          artists.push({
            name
          });
        }
      });
      if (!json.next || items.length < 100) {
        if (!_amStale(epoch)) _amLibrarySeen = {
          epoch,
          names: new Set(artists.map(a => _amNorm(a.name)))
        };
        break;
      }
      offset += 100;
    }
    return artists;
  } catch {
    return [];
  }
}
var _amPlaysAsked = null;
var _amLibrarySeen = null;
var AM_INTRODUCED_KEY = "plursky_am_introduced_v1";
function _amIntroduced() {
  try {
    var l = JSON.parse(localStorage.getItem(AM_INTRODUCED_KEY) || "[]");
    return new Set(Array.isArray(l) ? l : []);
  } catch {
    return new Set();
  }
}
function _amRememberIntroduced(names) {
  if (_amLibrarySeen?.epoch !== _amEpoch) return;
  var all = _amIntroduced();
  for (var n of names.map(_amNorm)) if (n && !_amLibrarySeen.names.has(n)) all.add(n);
  try {
    localStorage.setItem(AM_INTRODUCED_KEY, JSON.stringify([...all].slice(-400)));
  } catch {}
}
function fetchAppleMusicPlays() {
  var ut = localStorage.getItem("am_user_token");
  if (!ut) return Promise.resolve(null);
  if (_amPlaysAsked?.epoch !== _amEpoch || _amPlaysAsked.ut !== ut) {
    var asked = {
      epoch: _amEpoch,
      ut,
      got: _amReadPlays().catch(() => null)
    };
    _amPlaysAsked = asked;
    asked.got.then(got => {
      if (!got && _amPlaysAsked === asked) _amPlaysAsked = null;
    });
  }
  return _amPlaysAsked.got;
}
async function _amReadPlays() {
  var epoch = _amEpoch;
  if (_amNative()) {
    try {
      await _amNativeTokens(false);
    } catch {}
  }
  var ut = localStorage.getItem("am_user_token");
  if (!ut || !APPLE_DEV_TOKEN || _amStale(epoch)) return null;
  var get = async path => {
    if (_amStale(epoch)) return null;
    var r = await fetch(`https://api.music.apple.com/v1/${path}`, {
      headers: {
        Authorization: `Bearer ${_amDevToken()}`,
        "Music-User-Token": ut
      }
    });
    return r.ok && !_amStale(epoch) ? (await r.json()).data || [] : null;
  };
  var songId = s => s?.type === "songs" ? s.id : s?.attributes?.playParams?.catalogId;
  var [lately, before, lists] = await Promise.all([get("me/recent/played/tracks?types=songs&limit=30"), get("me/recent/played/tracks?types=songs&limit=20&offset=30"), get("me/library/playlists?limit=100")]);
  if (!lately && !lists) return null;
  var text = p => `${p.attributes?.description?.standard || ""} ${p.attributes?.description?.short || ""}`;
  var isOurs = p => /built with plursky/i.test(text(p));
  var newest = (lists || []).filter(p => p.attributes?.canEdit).sort((a, b) => String(b.attributes.dateAdded || "").localeCompare(String(a.attributes.dateAdded || "")));
  var read = [...newest.filter(p => !isOurs(p)).slice(0, 5), ...newest.filter(isOurs).slice(0, 3)];
  var played = new Set([...(lately || []), ...(before || [])].map(songId).filter(Boolean)),
    kept = new Set(),
    built = new Set();
  for (var p of read) for (var s of (await get(`me/library/playlists/${encodeURIComponent(p.id)}/tracks?limit=100`)) || []) {
    var id = songId(s);
    if (id) (isOurs(p) ? built : kept).add(id);
  }
  var ids = [...new Set([...played, ...[...kept].slice(0, 200), ...[...built].slice(0, 200)])];
  var by = new Map(),
    known = new Set(),
    ours = new Set();
  for (var i = 0; i < ids.length; i += 100) {
    for (var song of (await get(`catalog/us/songs?ids=${ids.slice(i, i + 100).join(",")}&include=artists&fields[songs]=name,artists`)) || []) {
      for (var a of song.relationships?.artists?.data || []) {
        var name = a.attributes?.name;
        if (!name) continue;
        if (!played.has(song.id) && !kept.has(song.id)) {
          ours.add(name);
          continue;
        }
        known.add(name);
        if (built.has(song.id) && !kept.has(song.id)) continue;
        var e = by.get(a.id) || {
          name,
          id: a.id,
          n: 0
        };
        e.n += (played.has(song.id) ? 2 : 0) + (kept.has(song.id) ? 1 : 0);
        by.set(a.id, e);
      }
    }
  }
  if (_amStale(epoch)) return null;
  return {
    artists: [...by.values()].sort((a, b) => b.n - a.n).map(({
      name,
      id
    }) => ({
      name,
      id
    })),
    known: [...known],
    ours: [...ours].filter(n => !known.has(n))
  };
}
function _appleMusicConfigured() {
  return !!APPLE_DEV_TOKEN;
}
function _collectMomentSongs() {
  var all = {};
  try {
    all = typeof _readMoments === "function" ? _readMoments() : window._readMoments?.() || {};
  } catch {}
  var out = [],
    seen = new Set();
  for (var arr of Object.values(all || {})) {
    if (!Array.isArray(arr)) continue;
    var _loop = function (m) {
        if (!m || !m.confirmedTitle && !m.confirmedSong) return 0;
        var title = m.confirmedTitle,
          artist = m.confirmedArtist;
        if (!title && m.confirmedSong) {
          var parts = String(m.confirmedSong).split(" — ");
          if (parts.length >= 2) {
            artist = artist || parts[0];
            title = parts.slice(1).join(" — ");
          } else title = m.confirmedSong;
        }
        if (!artist && m.artistId) {
          var a = (typeof ARTISTS !== "undefined" ? ARTISTS : window.ARTISTS || []).find(x => x.id === m.artistId);
          artist = a?.name || "";
        }
        if (!title) return 0;
        var key = (title + "|" + (artist || "")).toLowerCase().trim();
        if (seen.has(key)) return 0;
        seen.add(key);
        out.push({
          title,
          artist: artist || ""
        });
      },
      _ret;
    for (var m of arr) {
      _ret = _loop(m);
      if (_ret === 0) continue;
    }
  }
  return out;
}
function _amNorm(s) {
  return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}
function _amCredits(artistName) {
  return String(artistName || "").split(/\s*(?:,|&|\bx\b|\band\b|\bfeat\.?|\bft\.?|\bwith\b|\bvs\.?)\s*/i).map(_amNorm).filter(Boolean).concat(_amNorm(artistName));
}
var _AM_MISPRINTS = {
  "lost frequencie": "Lost Frequencies"
};
function _amActName(name) {
  var look = typeof _lookupName === "function" ? _lookupName : x => x;
  var t = look(name).replace(/\s+(?:presents|pres\.)\s.*$/i, "").replace(/\s+["“]live["”]$/i, "").trim();
  return _AM_MISPRINTS[_amNorm(t)] || t || name;
}
function _amActs(billed) {
  var parts = typeof _b2bParts === "function" ? _b2bParts(billed) : [billed];
  return [...new Set((parts.length ? parts : [billed]).map(_amActName))];
}
function _amJointActs(name) {
  var parts = String(name || "").split(/\s+(?:x|\+)\s+(?![^()]*\))/i).map(x => x.trim()).filter(Boolean);
  return parts.length > 1 ? parts.map(_amActName) : [];
}
var _amDances = a => (a?.attributes?.genreNames || []).some(g => _AM_DANCE.test(g));
var _AM_DANCE = /dance|electronic|house|techno|trance|dubstep|drum|bass|hardcore|garage|jungle/i;
function _amPickArtist(artists, name) {
  var want = _amNorm(name);
  if (!want) return null;
  var all = artists || [];
  var exact = all.filter(a => _amNorm(a?.attributes?.name) === want);
  var dance = exact.filter(_amDances);
  var first = all[0];
  if (exact.length === 1 && (exact[0] === first || dance.length === 1)) return exact[0];
  if (dance.length === 1 && dance[0] === first) return first;
  return null;
}
function _amTargets(billed) {
  var look = typeof _lookupName === "function" ? _lookupName : x => x;
  var parts = [...(typeof _b2bParts === "function" ? _b2bParts(billed) : [billed]), ..._amActs(billed)];
  return [...new Set([billed, look(billed), ...parts, ...parts.map(look)].map(_amNorm).filter(Boolean))];
}
function _amCredited(song, billed) {
  var tight = x => x.replace(/ /g, "");
  var targets = _amTargets(billed).map(tight);
  if (!targets.length) return false;
  var credits = _amCredits(song?.attributes?.artistName).map(tight);
  return credits.some(c => targets.includes(c));
}
function _amBaseTitle(t) {
  return _amNorm(String(t || "").replace(/\s*[\(\[][^\)\]]*[\)\]]/g, "").replace(/\s+-\s+.*$/, ""));
}
function _amPickArtistSongs(songs, billed, limit) {
  return (songs || []).filter(s => s?.id && _amCredited(s, billed)).slice(0, limit);
}
function _amPickMomentSong(songs, title, artist) {
  if (!artist || !title) return null;
  var credited = (songs || []).filter(s => s?.id && _amCredited(s, artist));
  var t = _amNorm(title),
    bt = _amBaseTitle(title);
  return credited.find(s => _amNorm(s.attributes?.name) === t) || credited.find(s => _amBaseTitle(s.attributes?.name) === bt) || null;
}
function _amLog(event, detail) {
  try {
    console.warn(`[plursky:applemusic] ${event}`, detail === undefined ? "" : JSON.stringify(detail));
  } catch {}
}
function appleMusicFailureMessage(r) {
  if (!r || r.ok) return "";
  switch (r.reason) {
    case "no_taste":
      return "Tap a few acts you love first.";
    case "no_close":
      return "Nobody on this lineup sounds close to those acts. Add a few more favorites.";
    case "not_configured":
      return "Apple Music isn't set up in this build.";
    case "not_connected":
      return r.message || "Apple Music isn't connected. Tap to connect.";
    case "empty":
      return r.source === "attended" ? "No sets marked as caught at this festival yet." : "Save sets first.";
    case "no_tracks":
      return r.searchFailed ? "Couldn't reach Apple Music's catalog. Check your connection and try again." : (looked => `Apple Music has no songs credited to ${looked.length === 1 ? looked[0].name : `your ${looked.length} acts`}.`)((r.skipped || []).filter(x => x.reason !== "unlinked"));
    case "unlinked":
      return "We haven't confirmed which artist profiles belong to the acts you saved.";
    case "reconnect":
      return r.status === 403 ? "Apple Music refused the sign-in. Playlists need an Apple Music subscription with Sync Library on. Tap to reconnect." : "Apple Music sign-in expired. Tap to reconnect.";
    case "sync_off":
      return AM_SYNC_LIBRARY;
    case "create_fail":
      return `Apple Music refused the playlist (${r.status || "network"})${r.message ? `: ${r.message}` : ""}.`;
    default:
      return `Apple Music playlist failed (${r.reason || "unknown"}).`;
  }
}
function _playlistSetOrder(sets) {
  var timeKey = hhmm => {
    var h = parseInt(hhmm);
    return h < 6 ? h + 24 : h;
  };
  return [...sets].sort((a, b) => a.day !== b.day ? a.day - b.day : window.setTimingMin?.(a) && window.setTimingMin?.(b) ? timeKey(a.start) - timeKey(b.start) : window.compareSetsByTime(a, b, STAGES));
}
var _playlistTracksFor = tier => tier === 3 ? 5 : tier === 2 ? 4 : 3;
function _amOpensLibraryOnly() {
  return _amNative() || /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
}
var _amOpenTarget = url => _amOpensLibraryOnly() ? "music://music.apple.com/library" : url;
function openAppleMusicPlaylist(url) {
  var target = _amOpenTarget(url);
  if (target !== url) window.location.href = target;else window.open(url, "_blank", "noopener");
}
async function createAppleMusicPlaylist(state, opts = {}) {
  var r = await _createAppleMusicPlaylist(state, opts);
  if (!r.ok) r.userMessage = appleMusicFailureMessage(r);
  _amLog(r.ok ? "created" : "failed", {
    reason: r.reason,
    status: r.status,
    message: r.message,
    added: r.added,
    skipped: r.skipped,
    url: r.url
  });
  return r;
}
async function _createAppleMusicPlaylist(state, opts = {}) {
  var prog = m => {
    if (opts.onProgress) opts.onProgress(m);
  };
  if (!APPLE_DEV_TOKEN) return {
    ok: false,
    reason: "not_configured"
  };
  var epoch = _amEpoch;
  var disconnected = {
    ok: false,
    reason: "not_connected",
    message: "Apple Music is disconnected. Tap CONNECT to link it again."
  };
  if (_amNative()) {
    try {
      await _amNativeTokens(false);
    } catch {}
  }
  if (_amStale(epoch)) return disconnected;
  var ut = null;
  try {
    ut = localStorage.getItem("am_user_token");
  } catch {}
  if (!ut && _amNative() && _amNativeDisconnected()) {
    return {
      ok: false,
      reason: "not_connected",
      message: "Apple Music is disconnected. Tap CONNECT to link it again."
    };
  }
  if (!ut) {
    var c = await connectAppleMusic();
    if (_amStale(epoch)) return disconnected;
    if (!c.ok) return {
      ok: false,
      reason: "not_connected",
      message: c.error
    };
    try {
      ut = localStorage.getItem("am_user_token");
    } catch {}
  }
  if (!ut) return {
    ok: false,
    reason: "not_connected"
  };
  var devHeaders = {
    Authorization: `Bearer ${_amDevToken()}`
  };
  var userHeaders = {
    ...devHeaders,
    "Music-User-Token": ut
  };
  var source = ["attended", "lineup", "taste"].includes(opts.source) ? opts.source : "saved";
  var sourceIds = source === "attended" ? Object.values(window.getAllAttended?.() || {}).flat() : source === "lineup" ? opts.ids || [] : state.saved || [];
  var saved = sourceIds.map(id => ARTISTS.find(a => a.id === id)).filter(Boolean);
  var momentSongs = opts.soundtrack ? _collectMomentSongs() : [];
  if (source !== "taste" && !saved.length && !momentSongs.length) return {
    ok: false,
    reason: "empty",
    source
  };
  var sorted = source === "lineup" ? saved : _playlistSetOrder(saved);
  var trackLimit = tier => source === "lineup" ? 3 : _playlistTracksFor(tier);
  var storefront = "us";
  try {
    var sr = await fetch("https://api.music.apple.com/v1/me/storefront", {
      headers: userHeaders
    });
    if (sr.ok) {
      var sj = await sr.json();
      storefront = sj.data?.[0]?.id || "us";
    } else _amLog("storefront_fallback_us", {
      status: sr.status
    });
  } catch (e) {
    _amLog("storefront_fallback_us", {
      error: String(e?.message || e)
    });
  }
  var waitForApple = true;
  var catalog = async path => {
    var _loop2 = async function (attempt) {
        if (_amStale(epoch)) throw Object.assign(new Error("disconnected"), {
          status: "stale"
        });
        var r = await fetch(`https://api.music.apple.com/v1/catalog/${storefront}/${path}`, {
          headers: devHeaders
        });
        if (r.ok) return {
          v: r.json()
        };
        var busy = r.status === 429 || r.status >= 500;
        if (busy && attempt >= 3) waitForApple = false;
        if (!busy || !waitForApple) throw Object.assign(new Error(`catalog ${r.status}`), {
          status: r.status
        });
        await new Promise(done => setTimeout(done, 1000 * 2 ** attempt));
      },
      _ret2;
    for (var attempt = 0;; attempt++) {
      _ret2 = await _loop2(attempt);
      if (_ret2) return _ret2.v;
    }
  };
  var search = async (term, limit) => (await catalog(`search?types=songs&limit=${limit}&term=${encodeURIComponent(term)}`)).results?.songs?.data || [];
  var actSongs = async name => {
    var found = _amPickArtistSongs(await search(name, 25), name, 25);
    return found.length ? found : await artistSongs(name);
  };
  var artistSongs = async (name, danceOnly) => {
    var list = (await catalog(`search?types=artists&limit=25&term=${encodeURIComponent(name)}`)).results?.artists?.data;
    var artist = _amPickArtist(list, name);
    if (!artist || danceOnly && !_amDances(artist)) return [];
    try {
      return _amPickArtistSongs((await catalog(`artists/${artist.id}/view/top-songs?limit=25`)).data, name, 25);
    } catch (e) {
      if (e.status === 404) return [];
      throw e;
    }
  };
  var billedSongs = async billed => {
    var acts = _amActs(billed);
    var pools = [];
    for (var act of acts) {
      var own = await actSongs(act);
      if (own.length) {
        pools.push(own);
        continue;
      }
      for (var part of _amJointActs(act)) pools.push(await artistSongs(part, true));
    }
    var out = [];
    for (var i = 0; i < 25; i++) for (var p of pools) if (p[i]) out.push(p[i]);
    return out;
  };
  var mix = null;
  if (source === "taste") {
    try {
      mix = await tasteMixFor(state, {
        ...opts,
        catalog,
        onStep: prog
      });
    } catch (e) {
      if (e.status === "stale" || _amStale(epoch)) return disconnected;
      return {
        ok: false,
        reason: "no_tracks",
        searchFailed: true,
        message: String(e?.message || e)
      };
    }
    if (!mix.order.length) return {
      ok: false,
      reason: mix.seeds.length ? "no_close" : "no_taste"
    };
  }
  var tracks = (mix?.order || []).map(x => ({
    id: x.song.id,
    type: "songs"
  }));
  var seen = new Set();
  var skipped = [];
  var searchErrors = 0,
    searches = 0;
  var songsMatched = 0;
  if (opts.soundtrack) {
    for (var ms of momentSongs) {
      prog(`Finding ${ms.title}…`);
      var label = ms.artist ? `${ms.artist} — ${ms.title}` : ms.title;
      if (!ms.artist) {
        skipped.push({
          name: label,
          kind: "song",
          reason: "no_artist"
        });
        continue;
      }
      searches++;
      try {
        var s = _amPickMomentSong(await search(`${ms.title} ${ms.artist}`, 10), ms.title, ms.artist);
        if (!s) {
          skipped.push({
            name: label,
            kind: "song",
            reason: "no_match"
          });
          continue;
        }
        if (!seen.has(s.id)) {
          seen.add(s.id);
          tracks.push({
            id: s.id,
            type: "songs"
          });
          songsMatched++;
        }
      } catch (e) {
        searchErrors++;
        skipped.push({
          name: label,
          kind: "song",
          reason: `search_fail:${e.status || "network"}`
        });
      }
    }
  }
  for (var a of mix ? [] : sorted) {
    if (nameLookupHeld(a.name)) {
      skipped.push({
        name: a.name,
        kind: "act",
        reason: "unlinked"
      });
      continue;
    }
    prog(`Finding ${a.name}…`);
    searches++;
    try {
      var pool = await billedSongs(a.name);
      var added = 0;
      for (var _s of pool) {
        if (added >= trackLimit(a.tier)) break;
        if (!seen.has(_s.id)) {
          seen.add(_s.id);
          tracks.push({
            id: _s.id,
            type: "songs"
          });
          added++;
        }
      }
      if (!added) skipped.push({
        name: a.name,
        kind: "act",
        reason: pool.length ? "duplicates_only" : "no_match"
      });
    } catch (e) {
      searchErrors++;
      skipped.push({
        name: a.name,
        kind: "act",
        reason: `search_fail:${e.status || "network"}`
      });
    }
  }
  var missed = skipped.filter(x => x.kind === "act" && x.reason === "no_match").length;
  var unchecked = skipped.filter(x => x.kind === "act" && /^search_fail/.test(x.reason)).length;
  if (!tracks.length && !searches && skipped.length) return {
    ok: false,
    reason: "unlinked",
    skipped
  };
  if (!tracks.length) return {
    ok: false,
    reason: "no_tracks",
    skipped,
    searchFailed: searches > 0 && searchErrors === searches
  };
  prog("Creating playlist…");
  var CFG = window.FESTIVAL_CONFIG || {};
  var setCount = mix ? tasteMixNote(mix) : source === "lineup" ? `Songs from ${sorted.length} acts on the lineup` : `${saved.length} set${saved.length === 1 ? "" : "s"}`;
  var dateStr = new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  });
  if (_amStale(epoch)) return disconnected;
  var name = `${CFG.shortName || "Festival"} — ${opts.soundtrack ? "Your Weekend" : mix ? "Your Taste" : source === "lineup" ? "Lineup" : "Plursky"}`;
  var res;
  try {
    res = await fetch("https://api.music.apple.com/v1/me/library/playlists", {
      method: "POST",
      headers: {
        ...userHeaders,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        attributes: {
          name,
          description: opts.soundtrack ? `${songsMatched} song${songsMatched === 1 ? "" : "s"} you were there for${saved.length ? ` + ${setCount}` : ""} · built with Plursky · ${dateStr}` : `${setCount} · built with Plursky · ${dateStr}`
        },
        relationships: {
          tracks: {
            data: tracks
          }
        }
      })
    });
  } catch (e) {
    return {
      ok: false,
      reason: "create_fail",
      message: String(e?.message || e),
      skipped
    };
  }
  if (!res.ok) {
    var detail = "";
    try {
      var j = await res.json();
      detail = j.errors?.[0]?.detail || j.errors?.[0]?.title || "";
    } catch {}
    if (_amNative() && _amSyncLibraryOff) return {
      ok: false,
      reason: "sync_off",
      status: res.status,
      message: detail,
      skipped
    };
    if (res.status === 401 || res.status === 403) {
      _amForgetToken(res.status);
      return {
        ok: false,
        reason: "reconnect",
        status: res.status,
        message: detail,
        skipped
      };
    }
    return {
      ok: false,
      reason: "create_fail",
      status: res.status,
      message: detail,
      skipped
    };
  }
  var id = null;
  try {
    var _j = await res.json();
    id = _j.data?.[0]?.id || null;
  } catch {}
  var url = id ? `https://music.apple.com/library/playlist/${id}` : null;
  _amPlaysAsked = null;
  if (mix) rememberTasteMix(mix);
  _amRememberIntroduced(mix ? mix.acts.filter(a => a.isNew).map(a => a.name) : source === "lineup" ? sorted.flatMap(a => _amActs(a.name)) : []);
  return {
    ok: true,
    service: "apple",
    mix,
    added: tracks.length,
    missed,
    unchecked,
    skipped,
    songsMatched,
    id,
    url,
    name
  };
}
if (window.Capacitor?.isNativePlatform()) {
  try {
    window.ShazamPlugin = window.Capacitor.Plugins.ShazamPlugin || null;
  } catch {
    window.ShazamPlugin = null;
  }
} else {
  window.ShazamPlugin = null;
}
var SPOTIFY_CLIENT_ID = "2219c68606c54629a8799f467a996a81";
var SPOTIFY_REDIRECT_WEB = "https://plursky.com/callback";
function _isNativeApp() {
  return !!window.Capacitor?.isNativePlatform?.();
}
var SPOTIFY_REDIRECT_NATIVE = "plursky://callback";
function _spotifyRedirectUri() {
  return _isNativeApp() ? SPOTIFY_REDIRECT_NATIVE : SPOTIFY_REDIRECT_WEB;
}
var SPOTIFY_REDIRECT = SPOTIFY_REDIRECT_WEB;
var SPOTIFY_SCOPES = "user-top-read user-follow-read user-library-read playlist-modify-private";
function _randString(n) {
  var chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  var out = "";
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    var buf = new Uint8Array(n);
    crypto.getRandomValues(buf);
    for (var i = 0; i < n; i++) out += chars[buf[i] % chars.length];
  } else {
    for (var _i = 0; _i < n; _i++) out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
var _SHA256_K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
function _sha256js(str) {
  var utf8 = new TextEncoder().encode(str);
  var len = utf8.length;
  var paddedLen = len + 9 + 63 >> 6 << 6;
  var buf = new Uint8Array(paddedLen);
  buf.set(utf8);
  buf[len] = 0x80;
  var bitLen = len * 8;
  buf[paddedLen - 4] = bitLen >>> 24 & 0xff;
  buf[paddedLen - 3] = bitLen >>> 16 & 0xff;
  buf[paddedLen - 2] = bitLen >>> 8 & 0xff;
  buf[paddedLen - 1] = bitLen & 0xff;
  var H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  var W = new Uint32Array(64);
  for (var i = 0; i < paddedLen; i += 64) {
    for (var t = 0; t < 16; t++) {
      W[t] = buf[i + t * 4] << 24 | buf[i + t * 4 + 1] << 16 | buf[i + t * 4 + 2] << 8 | buf[i + t * 4 + 3];
    }
    for (var _t = 16; _t < 64; _t++) {
      var x = W[_t - 15],
        y = W[_t - 2];
      var s0 = (x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3;
      var s1 = (y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10;
      W[_t] = W[_t - 16] + s0 + W[_t - 7] + s1 >>> 0;
    }
    var a = H[0],
      b = H[1],
      c = H[2],
      d = H[3],
      e = H[4],
      f = H[5],
      g = H[6],
      h = H[7];
    for (var _t2 = 0; _t2 < 64; _t2++) {
      var S1 = (e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7);
      var ch = e & f ^ ~e & g;
      var T1 = h + S1 + ch + _SHA256_K[_t2] + W[_t2] >>> 0;
      var S0 = (a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10);
      var mj = a & b ^ a & c ^ b & c;
      var T2 = S0 + mj >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + T1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = T1 + T2 >>> 0;
    }
    H[0] = H[0] + a >>> 0;
    H[1] = H[1] + b >>> 0;
    H[2] = H[2] + c >>> 0;
    H[3] = H[3] + d >>> 0;
    H[4] = H[4] + e >>> 0;
    H[5] = H[5] + f >>> 0;
    H[6] = H[6] + g >>> 0;
    H[7] = H[7] + h >>> 0;
  }
  var out = new Uint8Array(32);
  for (var _i2 = 0; _i2 < 8; _i2++) {
    out[_i2 * 4] = H[_i2] >>> 24 & 0xff;
    out[_i2 * 4 + 1] = H[_i2] >>> 16 & 0xff;
    out[_i2 * 4 + 2] = H[_i2] >>> 8 & 0xff;
    out[_i2 * 4 + 3] = H[_i2] & 0xff;
  }
  return out.buffer;
}
async function _sha256(plain) {
  if (typeof crypto !== "undefined" && crypto.subtle && crypto.subtle.digest) {
    try {
      return await crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain));
    } catch {}
  }
  return _sha256js(plain);
}
function _b64url(buf) {
  return btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}
function isStandalonePWA() {
  return typeof window !== "undefined" && (window.matchMedia?.("(display-mode: standalone)").matches || window.navigator.standalone === true);
}
function isMobile() {
  return /iphone|ipad|ipod|android/i.test(navigator.userAgent);
}
async function _buildSpotifyAuthUrl() {
  var verifier = _randString(128);
  var challenge = _b64url(await _sha256(verifier));
  try {
    localStorage.setItem("spotify_pkce_verifier", verifier);
  } catch {}
  try {
    sessionStorage.setItem("spotify_pkce_verifier", verifier);
  } catch {}
  try {
    sessionStorage.setItem("spotify_pkce_owner", localStorage.getItem("plursky_cloud_user_v1") || "");
  } catch {}
  var params = new URLSearchParams({
    client_id: SPOTIFY_CLIENT_ID,
    response_type: "code",
    redirect_uri: _spotifyRedirectUri(),
    code_challenge_method: "S256",
    code_challenge: challenge,
    scope: SPOTIFY_SCOPES,
    show_dialog: "true"
  });
  return "https://accounts.spotify.com/authorize?" + params;
}
async function _spotifyExchangeCode(code, redirectUri) {
  var verifier = localStorage.getItem("spotify_pkce_verifier") || sessionStorage.getItem("spotify_pkce_verifier");
  if (!verifier) return {
    error: "session_lost"
  };
  try {
    var res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        client_id: SPOTIFY_CLIENT_ID,
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
        code_verifier: verifier
      })
    });
    var data = await res.json();
    if (!data.access_token) return {
      error: data.error_description || data.error || "no_token"
    };
    try {
      localStorage.setItem("spotify_token", data.access_token);
      localStorage.setItem("spotify_refresh_token", data.refresh_token || "");
      localStorage.setItem("spotify_expires", Date.now() + data.expires_in * 1000);
      if (data.scope) localStorage.setItem("spotify_auth_scopes", data.scope);
      localStorage.removeItem("spotify_pkce_verifier");
      sessionStorage.removeItem("spotify_pkce_verifier");
    } catch {}
    try {
      var profRes = await fetch("https://api.spotify.com/v1/me", {
        headers: {
          Authorization: "Bearer " + data.access_token
        }
      });
      if (profRes.ok) {
        var p = await profRes.json();
        localStorage.setItem("spotify_profile", JSON.stringify({
          id: p.id,
          name: p.display_name || null,
          image: p.images?.[0]?.url || null
        }));
      }
    } catch {}
    return {
      ok: true
    };
  } catch (e) {
    return {
      error: e?.message || "network"
    };
  }
}
var _spotifyNativeHandlerRegistered = false;
function _registerNativeSpotifyHandler() {
  if (_spotifyNativeHandlerRegistered) return;
  var App = window.Capacitor?.Plugins?.App;
  var Browser = window.Capacitor?.Plugins?.Browser;
  if (!App?.addListener) return;
  _spotifyNativeHandlerRegistered = true;
  App.addListener("appUrlOpen", async event => {
    var url = event?.url || "";
    if (!/^plursky:\/\/callback/i.test(url)) return;
    var parsed;
    try {
      parsed = new URL(url);
    } catch {
      return;
    }
    var code = parsed.searchParams.get("code");
    var error = parsed.searchParams.get("error");
    try {
      await Browser?.close?.();
    } catch {}
    if (error || !code) {
      _spotifyDebugToast("Spotify connect cancelled.", "#9b1c1c");
      try {
        window.dispatchEvent(new CustomEvent("plursky-spotify-connect", {
          detail: {
            error: error || "no_code"
          }
        }));
      } catch {}
      return;
    }
    var {
      error: exErr
    } = await _spotifyExchangeCode(code, SPOTIFY_REDIRECT_NATIVE);
    if (exErr) {
      _spotifyDebugToast("Spotify connect failed: " + exErr, "#9b1c1c");
      try {
        window.dispatchEvent(new CustomEvent("plursky-spotify-connect", {
          detail: {
            error: exErr
          }
        }));
      } catch {}
      return;
    }
    try {
      window.dispatchEvent(new CustomEvent("plursky-spotify-connect", {
        detail: {
          ok: true
        }
      }));
    } catch {}
  });
}
if (typeof window !== "undefined") _registerNativeSpotifyHandler();
var _SPOTIFY_AUTH_URL = null;
var _SPOTIFY_AUTH_ERR = null;
function _prewarmSpotifyAuth() {
  _SPOTIFY_AUTH_URL = null;
  _SPOTIFY_AUTH_ERR = null;
  return _buildSpotifyAuthUrl().then(u => {
    _SPOTIFY_AUTH_URL = u;
  }).catch(e => {
    _SPOTIFY_AUTH_ERR = e;
  });
}
if (typeof window !== "undefined") _prewarmSpotifyAuth();
if (typeof window !== "undefined") {
  try {
    if (!localStorage.getItem("plursky_scope_migration_v80")) {
      localStorage.removeItem("spotify_auth_scopes");
      localStorage.setItem("plursky_scope_migration_v80", "1");
    }
  } catch {}
}
function _spotifyDebugToast(text, color) {
  try {
    var el = document.createElement("div");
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
  if (_isNativeApp()) {
    var Browser = window.Capacitor?.Plugins?.Browser;
    if (!Browser?.open) {
      _spotifyDebugToast("Spotify connect needs an app update.", "#9b1c1c");
      return;
    }
    var go = url => {
      Browser.open({
        url,
        presentationStyle: "popover"
      }).catch(err => {
        _spotifyDebugToast("Spotify connect failed: " + (err?.message || err), "#9b1c1c");
      });
    };
    if (_SPOTIFY_AUTH_URL) {
      go(_SPOTIFY_AUTH_URL);
      return;
    }
    _spotifyDebugToast("Preparing Spotify…", "#1a120d");
    _buildSpotifyAuthUrl().then(go).catch(err => {
      _spotifyDebugToast("Spotify connect failed: " + (err?.message || err), "#9b1c1c");
    });
    return;
  }
  if (isStandalonePWA() && isMobile()) {
    var ack = confirm("Heads up: Spotify login is more reliable in your phone's browser " + "than in this installed app.\n\n" + "Tap OK to continue here (may fail), or Cancel and open plursky.com " + "in Safari/Chrome to connect there first.");
    if (!ack) return;
  }
  if (_SPOTIFY_AUTH_URL) {
    window.location.assign(_SPOTIFY_AUTH_URL);
    return;
  }
  if (_SPOTIFY_AUTH_ERR) {
    _spotifyDebugToast("Spotify init failed: " + (_SPOTIFY_AUTH_ERR.message || _SPOTIFY_AUTH_ERR), "#9b1c1c");
    _prewarmSpotifyAuth();
    return;
  }
  _spotifyDebugToast("Preparing Spotify…", "#1a120d");
  _buildSpotifyAuthUrl().then(url => {
    window.location.assign(url);
  }).catch(err => {
    _spotifyDebugToast("Spotify connect failed: " + (err && err.message ? err.message : "unknown"), "#9b1c1c");
  });
}
var _SPOTIFY_DATA_KEYS = ["spotify_token", "spotify_refresh_token", "spotify_expires", "spotify_profile", "spotify_auth_scopes", "spotify_matched_ids_v1", "spotify_matched_v1", "spotify_top_artists_v1", "spotify_artist_data_v1", "preview_urls_v1"];
var _spotifyEpoch = 0;
function disconnectSpotify(setState) {
  _spotifyEpoch++;
  for (var k of _SPOTIFY_DATA_KEYS) {
    try {
      localStorage.removeItem(k);
    } catch {}
  }
  setState(s => ({
    ...s,
    spotifyConnected: false,
    spotifyProfile: null
  }));
}
function _dropOldSpotifyData() {
  try {
    for (var k of ["spotify_matched_v1", "spotify_top_artists_v1", "spotify_artist_data_v1", "preview_urls_v1"]) localStorage.removeItem(k);
    var p = JSON.parse(localStorage.getItem("spotify_profile") || "null");
    if (p && ("email" in p || "country" in p || "product" in p)) {
      localStorage.setItem("spotify_profile", JSON.stringify({
        id: p.id,
        name: p.name || null,
        image: p.image || null
      }));
    }
  } catch {}
}
if (typeof window !== "undefined") _dropOldSpotifyData();
async function getValidToken() {
  var token = localStorage.getItem("spotify_token");
  var expires = localStorage.getItem("spotify_expires");
  if (token && expires && Date.now() < parseInt(expires) - 60000) return token;
  var refreshToken = localStorage.getItem("spotify_refresh_token");
  if (!refreshToken) return null;
  var epoch = _spotifyEpoch;
  try {
    var res = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: SPOTIFY_CLIENT_ID
      })
    });
    if (!res.ok) return null;
    var data = await res.json();
    if (!data.access_token || epoch !== _spotifyEpoch) return null;
    localStorage.setItem("spotify_token", data.access_token);
    localStorage.setItem("spotify_expires", Date.now() + data.expires_in * 1000);
    if (data.refresh_token) localStorage.setItem("spotify_refresh_token", data.refresh_token);
    return data.access_token;
  } catch {
    return null;
  }
}
function getSpotifyProfileSync() {
  try {
    var raw = localStorage.getItem("spotify_profile");
    var prof = raw ? JSON.parse(raw) : null;
    if (prof && prof.name && prof.name === prof.id) prof.name = null;
    return prof;
  } catch {
    return null;
  }
}
async function ensureSpotifyProfile() {
  var cached = getSpotifyProfileSync();
  if (cached) return cached;
  var epoch = _spotifyEpoch;
  var token = await getValidToken();
  if (!token) return null;
  try {
    var res = await fetch("https://api.spotify.com/v1/me", {
      headers: {
        Authorization: "Bearer " + token
      }
    });
    if (!res.ok) return null;
    var p = await res.json();
    if (epoch !== _spotifyEpoch) return null;
    var prof = {
      id: p.id,
      name: p.display_name || null,
      image: p.images?.[0]?.url || null
    };
    localStorage.setItem("spotify_profile", JSON.stringify(prof));
    return prof;
  } catch {
    return null;
  }
}
async function fetchFollowedEdcArtists(savedIds) {
  var token = await getValidToken();
  if (!token) return [];
  var savedNames = new Set(savedIds.map(id => ARTISTS.find(a => a.id === id)).filter(Boolean).flatMap(a => _b2bParts(a.name).map(s => s.trim().toLowerCase())));
  var followed = new Set();
  var after = null;
  for (var page = 0; page < 4; page++) {
    try {
      var url = `https://api.spotify.com/v1/me/following?type=artist&limit=50${after ? "&after=" + after : ""}`;
      var res = await fetch(url, {
        headers: {
          Authorization: "Bearer " + token
        }
      });
      if (!res.ok) break;
      var json = await res.json();
      var items = json.artists?.items || [];
      items.forEach(a => followed.add(_sameActKey(a.name)));
      after = json.artists?.cursors?.after;
      if (!after || items.length < 50) break;
    } catch {
      break;
    }
  }
  if (!followed.size) return [];
  var result = [];
  var seen = new Set();
  ARTISTS.forEach(a => {
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    var follows = _actIsAmong(a.name, followed);
    if (follows && !savedIds.includes(a.id)) {
      seen.add(a.id);
      result.push(a);
    }
  });
  return result;
}
async function fetchSpotifyTopArtists(onProgress) {
  var _progress = msg => {
    try {
      onProgress?.(msg);
    } catch {}
  };
  var epoch = _spotifyEpoch;
  var token = await getValidToken();
  if (!token) return [];
  var ranges = [{
    range: "short_term",
    weight: 3
  }, {
    range: "medium_term",
    weight: 2
  }, {
    range: "long_term",
    weight: 1
  }];
  try {
    var responses = await Promise.all(ranges.map(({
      range
    }) => fetch(`https://api.spotify.com/v1/me/top/artists?limit=50&time_range=${range}`, {
      headers: {
        Authorization: `Bearer ${token}`
      }
    })));
    if (responses.some(r => r.status === 401)) {
      ["spotify_token", "spotify_expires"].forEach(k => localStorage.removeItem(k));
      return null;
    }
    _progress("TOP ARTISTS");
    var datas = await Promise.all(responses.map(r => r.ok ? r.json() : {
      items: []
    }));
    var byId = new Map();
    ranges.forEach(({
      weight
    }, i) => {
      (datas[i]?.items || []).forEach((artist, idx) => {
        var score = (51 - (idx + 1)) * weight;
        var cur = byId.get(artist.id);
        if (cur) cur._score += score;else byId.set(artist.id, {
          ...artist,
          _score: score
        });
      });
    });
    var top = Array.from(byId.values()).sort((a, b) => b._score - a._score);
    if (epoch !== _spotifyEpoch) return [];
    putArtistImages(top.map(a => ({
      name: a.name,
      url: a.images?.[0]?.url,
      source: "spotify",
      spotifyId: a.id
    })));
    var seen = new Set(top.map(a => a.id));
    var extras = [];
    var pull = async (url, sourceTag, baseScore) => {
      try {
        var r = await fetch(url, {
          headers: {
            Authorization: "Bearer " + token
          }
        });
        if (!r.ok) return;
        var d = await r.json();
        (d.items || []).forEach(item => {
          (item.track?.artists || []).forEach(a => {
            if (!a?.id || seen.has(a.id)) return;
            seen.add(a.id);
            extras.push({
              id: a.id,
              name: a.name,
              genres: [],
              _score: baseScore,
              _source: sourceTag
            });
          });
        });
      } catch {}
    };
    _progress("LIKED SONGS + FOLLOWING");
    var pullFollowing = async () => {
      var after = null;
      for (var page = 0; page < 4; page++) {
        try {
          var url = `https://api.spotify.com/v1/me/following?type=artist&limit=50${after ? "&after=" + after : ""}`;
          var r = await fetch(url, {
            headers: {
              Authorization: "Bearer " + token
            }
          });
          if (!r.ok) return;
          var d = await r.json();
          var items = d.artists?.items || [];
          items.forEach(a => {
            if (!a?.id || seen.has(a.id)) return;
            seen.add(a.id);
            extras.push({
              id: a.id,
              name: a.name,
              genres: a.genres || [],
              _score: 50,
              _source: "following"
            });
          });
          after = d.artists?.cursors?.after;
          if (!after || items.length < 50) break;
        } catch {
          return;
        }
      }
    };
    await Promise.all([pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=0", "saved", 40), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=50", "saved", 35), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=100", "saved", 30), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=150", "saved", 25), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=200", "saved", 20), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=250", "saved", 15), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=300", "saved", 12), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=350", "saved", 10), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=400", "saved", 8), pull("https://api.spotify.com/v1/me/tracks?limit=50&offset=450", "saved", 6), pullFollowing()]);
    var result = [...top, ...extras];
    return result;
  } catch {
    return [];
  }
}
function _sameActKey(name) {
  var n = photoLookupName(String(name || ""));
  return _spotifyNameKey(n) || n.trim().toLowerCase();
}
var _actIsAmong = (billed, keys) => [billed, ..._b2bParts(billed)].some(n => keys.has(_sameActKey(n)));
function matchLineupArtists(spotifyArtists) {
  if (!spotifyArtists?.length) return [];
  var names = new Set(spotifyArtists.map(a => _sameActKey(a.name)));
  var result = [];
  var seen = new Set();
  ARTISTS.forEach(a => {
    if (seen.has(a.id) || nameLookupHeld(a.name)) return;
    if (!_actIsAmong(a.name, names)) return;
    seen.add(a.id);
    result.push(a);
  });
  return result;
}
var SPOTIFY_OPEN_TO_ALL = false;
function _readSpotifyPreview() {
  try {
    var v = new URLSearchParams(window.location.search).get("spotify");
    if (v === "preview") localStorage.setItem("plursky_spotify_preview", "1");
    if (v === "off") localStorage.removeItem("plursky_spotify_preview");
  } catch {}
}
if (typeof window !== "undefined") _readSpotifyPreview();
function spotifyConnectOffered() {
  if (SPOTIFY_OPEN_TO_ALL) return true;
  try {
    return localStorage.getItem("plursky_spotify_preview") === "1";
  } catch {
    return false;
  }
}
function spotifyPlaylistFailureMessage(r) {
  if (!r || r.ok) return "";
  switch (r.reason) {
    case "empty":
      return "Save sets first.";
    case "unlinked":
      return "We haven't confirmed which artist profiles belong to the acts you saved.";
    case "no_tracks":
      return r.searchFailed ? "Couldn't reach Spotify. Check your connection and try again." : "Spotify has no songs for the acts you saved.";
    case "reconnect":
      return "Spotify needs your permission to add a playlist. Tap to connect again.";
    case "disconnected":
      return "Spotify is disconnected.";
    case "items_fail":
      return "Spotify made the playlist but didn't take the songs. Try again.";
    default:
      return `Spotify refused the playlist (${r.status || "network"}). Try again.`;
  }
}
async function createSpotifyPlaylist(state, opts = {}) {
  var r;
  try {
    r = await _createSpotifyPlaylist(state, opts);
  } catch (e) {
    r = {
      ok: false,
      reason: e?.reason || "create_fail",
      status: e?.status
    };
  }
  if (!r.ok) r.userMessage = spotifyPlaylistFailureMessage(r);
  return r;
}
async function _createSpotifyPlaylist(state, opts) {
  var epoch = _spotifyEpoch;
  var stop = (reason, status) => {
    throw Object.assign(new Error(reason), {
      reason,
      status
    });
  };
  var live = () => {
    if (epoch !== _spotifyEpoch) stop("disconnected");
  };
  var sets = _playlistSetOrder((state.saved || []).map(id => ARTISTS.find(a => a.id === id)).filter(Boolean));
  if (!sets.length) return {
    ok: false,
    reason: "empty"
  };
  var granted = (localStorage.getItem("spotify_auth_scopes") || "").split(/\s+/);
  if (!granted.includes("playlist-modify-private")) return {
    ok: false,
    reason: "reconnect"
  };
  var headers = async () => {
    var token = await getValidToken();
    live();
    if (!token) stop("reconnect");
    return {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json"
    };
  };
  var settle = async ask => {
    var _loop3 = async function () {
        var res = await ask(await headers());
        live();
        var wait = parseInt(res.headers.get("Retry-After")) || 1;
        if (res.status !== 429 || attempt >= 3 || wait > 10) return {
          v: res
        };
        await new Promise(done => setTimeout(done, wait * 1000));
        live();
      },
      _ret3;
    for (var attempt = 0;; attempt++) {
      _ret3 = await _loop3();
      if (_ret3) return _ret3.v;
    }
  };
  var uris = [],
    skipped = [];
  var searches = 0,
    searchErrors = 0;
  var actSongs = async act => {
    var q = encodeURIComponent(`artist:"${act.replace(/"/g, "")}"`);
    var res = await settle(h => fetch(`https://api.spotify.com/v1/search?type=artist,track&limit=10&q=${q}`, {
      headers: h
    }));
    if (res.status === 401) stop("reconnect", 401);
    if (!res.ok) throw Object.assign(new Error("search"), {
      search: true
    });
    var d = await res.json();
    live();
    var artist = _spotifyExactArtist(d.artists?.items, act);
    return artist ? (d.tracks?.items || []).filter(t => t?.uri && (t.artists || []).some(a => a.id === artist.id)).map(t => t.uri) : [];
  };
  for (var set of sets) {
    if (nameLookupHeld(set.name)) {
      skipped.push({
        name: set.name,
        reason: "unlinked"
      });
      continue;
    }
    opts.onProgress?.(`Finding ${actDisplayName(set.name)}…`);
    searches++;
    try {
      var pools = [];
      for (var act of _amActs(set.name)) {
        var own = await actSongs(act);
        if (own.length) pools.push(own);else for (var part of _amJointActs(act)) pools.push(await actSongs(part));
      }
      var pool = [];
      for (var i = 0; i < 10; i++) for (var p of pools) if (p[i] && !uris.includes(p[i]) && !pool.includes(p[i])) pool.push(p[i]);
      if (pool.length) uris.push(...pool.slice(0, _playlistTracksFor(set.tier)));else skipped.push({
        name: set.name,
        reason: pools.some(p => p.length) ? "duplicates_only" : "no_match"
      });
    } catch (e) {
      if (e.reason) throw e;
      searchErrors++;
      skipped.push({
        name: set.name,
        reason: "search_fail"
      });
    }
  }
  if (!uris.length && !searches) return {
    ok: false,
    reason: "unlinked",
    skipped
  };
  if (!uris.length) return {
    ok: false,
    reason: "no_tracks",
    skipped,
    searchFailed: searchErrors === searches
  };
  opts.onProgress?.("Creating playlist…");
  var n = sets.length;
  var made = await settle(h => fetch("https://api.spotify.com/v1/me/playlists", {
    method: "POST",
    headers: h,
    body: JSON.stringify({
      name: `${window.FESTIVAL_CONFIG?.shortName || "Festival"} — Plursky`,
      description: `From ${n} set${n === 1 ? "" : "s"} you saved in Plursky`,
      public: false
    })
  }));
  if (made.status === 401 || made.status === 403) return {
    ok: false,
    reason: "reconnect",
    status: made.status,
    skipped
  };
  if (!made.ok) return {
    ok: false,
    reason: "create_fail",
    status: made.status,
    skipped
  };
  var list = await made.json();
  live();
  var url = list.external_urls?.spotify || `https://open.spotify.com/playlist/${list.id}`;
  var _loop4 = async function (_i3) {
      var put = await settle(h => fetch(`https://api.spotify.com/v1/playlists/${list.id}/items`, {
        method: "POST",
        headers: h,
        body: JSON.stringify({
          uris: uris.slice(_i3, _i3 + 100)
        })
      }));
      if (!put.ok) return {
        v: {
          ok: false,
          reason: "items_fail",
          status: put.status,
          skipped,
          url
        }
      };
    },
    _ret4;
  for (var _i3 = 0; _i3 < uris.length; _i3 += 100) {
    _ret4 = await _loop4(_i3);
    if (_ret4) return _ret4.v;
  }
  return {
    ok: true,
    added: uris.length,
    skipped,
    url,
    missed: skipped.filter(x => x.reason === "no_match").length,
    unchecked: skipped.filter(x => x.reason === "search_fail").length
  };
}
Object.assign(window, {
  startSpotifyAuth,
  ensureSpotifyProfile,
  getSpotifyProfileSync,
  createSpotifyPlaylist,
  spotifyConnectOffered,
  connectAppleMusic,
  disconnectAppleMusic,
  createAppleMusicPlaylist,
  openAppleMusicPlaylist,
  appleMusicFailureMessage,
  _amPickArtistSongs,
  _amPickArtist,
  _amActs,
  _amJointActs,
  _amPickMomentSong,
  _appleMusicConfigured,
  _ensureMusicKitConfigured,
  _amNative,
  _collectMomentSongs
});