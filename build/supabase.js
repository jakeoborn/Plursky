var SUPABASE_URL = "https://pzoijbqsbbwyuyjinjtj.supabase.co";
var SUPABASE_ANON = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InB6b2lqYnFzYmJ3eXV5amluanRqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzczNTY4OTYsImV4cCI6MjA5MjkzMjg5Nn0.193dyHNHbc_zsm6l6UfQnpz4jXqRoPFBC4TWylyFPfA";
var _sb = SUPABASE_URL && SUPABASE_ANON ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON, {
  auth: {
    flowType: "pkce"
  }
}) : null;
var PAYWALL_EVENTS_ON = false;
var PAYWALL_EVENT_NAMES = ["offer_shown", "offer_accept", "offer_decline", "cancel_save"];
function _paywallSlug(s) {
  return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
}
function _paywallEventRow(event, {
  surface,
  productId,
  offerId
} = {}) {
  if (!PAYWALL_EVENT_NAMES.includes(event)) return null;
  var s = _paywallSlug(surface);
  if (!s) return null;
  var id = v => typeof v === "string" && /^[a-z0-9_.]{1,80}$/.test(v) ? v : null;
  var ver = typeof APP_VERSION === "string" && /^v(?:\d{1,5}|[0-9a-f]{10})$/.test(APP_VERSION) ? APP_VERSION : null;
  var offer = id(offerId);
  return {
    event,
    surface: s,
    product_id: id(productId),
    offer_id: offer && offer.length <= 40 ? offer : null,
    platform: window.Capacitor?.isNativePlatform?.() ? window.Capacitor?.getPlatform?.() === "android" ? "android" : "ios" : "web",
    app_version: ver
  };
}
async function logPaywallEvent(event, fields, waitMs = 0) {
  if (!PAYWALL_EVENTS_ON || !_sb) return false;
  var row = _paywallEventRow(event, fields);
  if (!row) return false;
  var send = Promise.resolve().then(() => _sb.from("paywall_events").insert(row)).then(r => !r?.error, () => false);
  if (!waitMs) {
    send.catch(() => {});
    return true;
  }
  return Promise.race([send, new Promise(res => setTimeout(() => res(false), waitMs))]);
}
async function sbSignInWithSpotify() {
  if (!_sb) return {
    error: "Supabase not configured"
  };
  var {
    error
  } = await _sb.auth.signInWithOAuth({
    provider: "spotify",
    options: {
      scopes: "user-top-read user-read-recently-played user-library-read user-read-private user-read-email user-follow-read playlist-read-private",
      redirectTo: window.location.origin
    }
  });
  return {
    error: error?.message || null
  };
}
async function _sha256Hex(s) {
  var enc = new TextEncoder().encode(s);
  var buf = await (window.crypto.subtle || window.crypto.webkitSubtle).digest("SHA-256", enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
async function sbSignInWithApple() {
  if (!_sb) return {
    error: "Supabase not configured"
  };
  var cap = window.Capacitor;
  var isNative = !!cap?.isNativePlatform?.();
  var native = cap?.Plugins?.SignInWithApple;
  if (window.Capacitor?.isNativePlatform?.() && window.Capacitor?.getPlatform?.() === "android") return _sbAndroidAppleSignIn();
  if (isNative) {
    if (!native) {
      return {
        error: "Sign in with Apple is unavailable on this build."
      };
    }
    try {
      var rawNonce = _randNonce();
      var hashedNonce;
      try {
        hashedNonce = await _sha256Hex(rawNonce);
      } catch {
        hashedNonce = rawNonce;
      }
      var res = await native.authorize({
        clientId: "com.plursky.app",
        redirectURI: "https://plursky.com/",
        scopes: "email name",
        state: "",
        nonce: hashedNonce
      });
      var identityToken = res?.response?.identityToken;
      if (!identityToken) return {
        error: "Apple did not return an identity token."
      };
      var who = res.response;
      if (who.user && (who.givenName || who.familyName)) {
        _appleWho = {
          user: who.user,
          given: who.givenName,
          family: who.familyName,
          email: who.email
        };
        _withRoom(() => localStorage.setItem(_APPLE_KEY, JSON.stringify(_appleWho)));
      }
      var out = await _sb.auth.signInWithIdToken({
        provider: "apple",
        token: identityToken,
        nonce: rawNonce
      });
      if (out?.error && /nonce|jwt/i.test(out.error.message || "")) {
        out = await _sb.auth.signInWithIdToken({
          provider: "apple",
          token: identityToken
        });
      }
      if (out?.error) {
        try {
          console.warn("[plursky:apple-signin] supabase rejected token:", out.error);
        } catch {}
        return {
          error: out.error.message
        };
      }
      return {
        error: null
      };
    } catch (e) {
      var msg = e?.message || String(e);
      if (/cancel|1001/i.test(msg) && !/1000/.test(msg)) return {
        error: null,
        cancelled: true
      };
      try {
        console.warn("[plursky:apple-signin] plugin error:", e);
      } catch {}
      return {
        error: msg,
        code: e?.code,
        type: e?.errorMessage || e?.name
      };
    }
  }
  var {
    error
  } = await _sb.auth.signInWithOAuth({
    provider: "apple",
    options: {
      redirectTo: window.location.origin
    }
  });
  return {
    error: error?.message || null
  };
}
async function _sbAndroidAppleSignIn() {
  var P = window.Capacitor?.Plugins || {};
  if (!P.App?.addListener || !P.Browser?.open) return {
    error: "Sign in with Apple is unavailable on this build."
  };
  var {
    data,
    error
  } = await _sb.auth.signInWithOAuth({
    provider: "apple",
    options: {
      redirectTo: "plursky://auth",
      skipBrowserRedirect: true
    }
  });
  if (error || !data?.url) return {
    error: error?.message || "Sign in failed"
  };
  var subs = [];
  var answer;
  var answered = new Promise(resolve => {
    answer = resolve;
  });
  var end = r => answer(r);
  try {
    subs.push(await P.App.addListener("appUrlOpen", async ({
      url
    }) => {
      if (!/^plursky:\/\/auth/i.test(url || "")) return;
      try {
        P.Browser.close?.()?.catch?.(() => {});
      } catch {}
      var q = new URLSearchParams(String(url).replace(/^[^#?]*[#?]/, ""));
      if (q.get("error")) return end({
        error: q.get("error_description") || q.get("error")
      });
      var r = q.get("code") ? await _sb.auth.exchangeCodeForSession(q.get("code")) : await _sb.auth.setSession({
        access_token: q.get("access_token") || "",
        refresh_token: q.get("refresh_token") || ""
      });
      end({
        error: r?.error?.message || null
      });
    }));
    subs.push(await P.Browser.addListener?.("browserFinished", () => setTimeout(() => end({
      error: null,
      cancelled: true
    }), 1500)));
    await P.Browser.open({
      url: data.url
    });
  } catch (e) {
    end({
      error: e?.message || "Sign in failed"
    });
  }
  var result = await answered;
  subs.forEach(s => {
    try {
      s?.remove?.();
    } catch {}
  });
  return result;
}
function _randNonce() {
  var a = new Uint8Array(16);
  var c = window.crypto || window.msCrypto;
  if (c?.getRandomValues) c.getRandomValues(a);
  return Array.from(a, b => b.toString(16).padStart(2, "0")).join("");
}
async function sbDeleteAccount() {
  if (!_sb) return {
    error: "Supabase not configured"
  };
  var {
    data: {
      session
    }
  } = await _sb.auth.getSession();
  var accessToken = session?.access_token;
  if (!accessToken) return {
    error: "Not signed in."
  };
  try {
    var res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: SUPABASE_ANON,
        "content-type": "application/json"
      }
    });
    var body = await res.json().catch(() => ({}));
    if (!res.ok && !(res.status === 401 && (await _sb.auth.getUser(accessToken)).error?.code === "user_not_found")) return {
      error: body?.error || `delete failed (${res.status})`
    };
    _dropSession();
    var owner = _readMarks(_OWNER_KEY),
      photo = _totemId();
    if (!owner || owner === session.user?.id) {
      _stopTracking();
      _cancelAlerts(_alertIds());
      _moveThings(() => {
        for (var k of _storedKeys()) if (k === _OWNER_KEY || k === _APPLE_KEY || _isPersonal(k) && !["plursky_moments_v1", "plursky_moment_removed_v1", "plursky_moments_unlinked_v1", "plursky_scan_seen_v1"].includes(k)) localStorage.removeItem(k);
        var ids = Object.values(_readMarks("plursky_moments_v1") || {}).flat().map(m => m && m.id).filter(Boolean);
        if (ids.length) try {
          localStorage.setItem("plursky_moments_unlinked_v1", JSON.stringify([...new Set([...(_readMarks("plursky_moments_unlinked_v1") || []), ...ids])]));
        } catch {}
      });
      _leaving = true;
      if (typeof indexedDB !== "undefined") await Promise.race([_totem(s => s.delete(photo)), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
    }
    _cloudSeen = null;
    _restart();
    return {
      error: null
    };
  } catch (e) {
    return {
      error: e?.message || "network error"
    };
  }
}
async function sbSignOut() {
  if (!_sb) return {
    error: null
  };
  var {
    data
  } = await _sb.auth.getSession();
  var user = data?.session?.user;
  await _keepTracking();
  var {
    error
  } = await _sb.auth.signOut();
  if (error) return {
    error: "failed"
  };
  var owner = _readMarks(_OWNER_KEY) || user?.id;
  if (!owner || user && user.id !== owner) return {
    error: null
  };
  if (!_moveThings(() => _setAside(owner))) return {
    error: "full"
  };
  _stopTracking();
  localStorage.removeItem(_OWNER_KEY);
  _restart();
  return {
    error: null
  };
}
function _dropSession() {
  for (var k of _storedKeys()) if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k);
}
async function _keepTracking() {
  if (typeof setTrackDrainNative === "function") await Promise.race([setTrackDrainNative(), new Promise(r => setTimeout(r, 2000))]).catch(() => {});
}
function _stopTracking() {
  try {
    if (typeof _setTrackNative === "function") _setTrackNative()?.disarm()?.catch?.(() => {});
  } catch {}
}
async function sbGetUser() {
  if (!_sb) return null;
  var {
    data
  } = await _sb.auth.getUser();
  return data?.user || null;
}
function _planShareToken() {
  var b = new Uint8Array(32);
  crypto.getRandomValues(b);
  var s = "";
  for (var x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sbPlanShareCreate(payload) {
  if (!_sb) return {
    error: "offline"
  };
  var user = await sbGetUser().catch(() => null);
  if (!user) return {
    error: "signin"
  };
  var token = _planShareToken();
  var {
    error
  } = await _sb.from("public_shares").insert({
    token,
    kind: payload.kind,
    festival_id: payload.festivalId,
    payload,
    display_name: payload.displayName || null,
    expires_at: payload.expiresAt
  });
  return error ? {
    error: "failed"
  } : {
    token,
    expiresAt: payload.expiresAt
  };
}
async function sbPlanShareRevoke(token) {
  if (!_sb) return {
    error: "offline"
  };
  var {
    data,
    error
  } = await _sb.from("public_shares").update({
    revoked_at: new Date().toISOString()
  }).eq("token", token).select("token");
  return error || !data || !data.length ? {
    error: "failed"
  } : {
    ok: true
  };
}
function sbOnAuthChange(cb) {
  if (!_sb) return () => {};
  var {
    data
  } = _sb.auth.onAuthStateChange((event, session) => {
    var user = session?.user,
      theirs = !user || _claimDevice(user.id) || _stillTheirs(user.id);
    if (!theirs && (_leaving || _readMarks(_OWNER_KEY))) return;
    cb(event, user || null, session);
    if (!theirs) return;
    if (user) _finishAppleName(user);
    if (event === "SIGNED_IN" && session?.provider_token) {
      try {
        localStorage.setItem("spotify_token", session.provider_token);
        localStorage.setItem("spotify_expires", String(Date.now() + 3600000));
        if (session.provider_refresh_token) localStorage.setItem("spotify_refresh_token", session.provider_refresh_token);
        fetch("https://api.spotify.com/v1/me", {
          headers: {
            Authorization: "Bearer " + session.provider_token
          }
        }).then(r => r.ok ? r.json() : null).then(p => {
          if (!p) return;
          localStorage.setItem("spotify_profile", JSON.stringify({
            id: p.id,
            name: p.display_name || null,
            email: p.email || null,
            image: p.images?.[0]?.url || null,
            country: p.country || null,
            product: p.product || null
          }));
        }).catch(() => {});
      } catch {}
    }
    if (event === "SIGNED_IN") {
      try {
        var meta = session?.user?.user_metadata;
        var name = meta?.full_name || meta?.name;
        if (name) localStorage.setItem("plursky_apple_name", name);
        if (name && session?.user?.app_metadata?.provider === "apple") plurskyClaimProviderName(name);
      } catch {}
    }
  });
  return () => data.subscription.unsubscribe();
}
var _MOMENT_LOCAL_FIELDS = ["nativePath", "_fingerprint", "_contentSha256", "parsedGps", "gpsAccM", "heading", "headingRef"];
function _slimMomentsForSync(all) {
  var out = {};
  for (var night of Object.keys(all || {})) {
    var arr = all[night];
    if (!Array.isArray(arr)) continue;
    out[night] = arr.map(m => {
      if (!m || typeof m !== "object") return m;
      var copy = {
        ...m
      };
      for (var f of _MOMENT_LOCAL_FIELDS) delete copy[f];
      return copy;
    });
  }
  return out;
}
var _MOMENTS_SYNC_BUDGET = 2000000;
async function sbPush(artistIds, tries = 0) {
  if (!_sb) return {
    error: "offline"
  };
  if (!_cloudSetState) return {
    error: "unread"
  };
  var user = await sbGetUser();
  if (!user) return {
    error: "signin"
  };
  if (!_claimDevice(user.id)) return {
    error: _leaving ? "switched" : "full"
  };
  _finishAppleName(user);
  var row = {
    user_id: user.id
  };
  var read = await _readCloudRow(user.id);
  if (read.error) return {
    error: "unread"
  };
  if (!_stillTheirs(user.id)) return {
    error: "switched"
  };
  var server = read.row || {};
  row.updated_at = new Date(Math.max(Date.now(), (Date.parse(server.updated_at) || 0) + 1)).toISOString();
  if (_mergeCloudRow(user, read.row)) return _cloudPush;
  var serverMeta = server.meta && typeof server.meta === "object" ? server.meta : {};
  row.meta = {
    ...serverMeta
  };
  delete row.meta.momentsSyncWarning;
  var marks = _savedMarks(server);
  row.notes = _mergeNotes(_readMarks("artist_notes_v1"), server, marks);
  var lists = _readLocalSaved(),
    open = _openFestivalId();
  if (open && Array.isArray(artistIds)) lists[open] = artistIds;
  row.meta.saved_by_festival = {};
  for (var fid of new Set([...Object.keys(_savedByFestival(serverMeta)), ...Object.keys(lists)])) {
    row.meta.saved_by_festival[fid] = _mergeFestival(lists[fid], server, fid, marks);
  }
  row.artist_ids = row.meta.saved_by_festival[open] || (Array.isArray(server.artist_ids) ? server.artist_ids : []);
  row.meta.dm_secret = _isDmSecret(serverMeta.dm_secret) && serverMeta.dm_secret !== _dmDead() ? serverMeta.dm_secret : _dmSecret();
  _dmAdopt(row.meta.dm_secret);
  row.meta.removed_at = marks.removed;
  row.meta.saved_at = marks.saved;
  var unsorted = [...new Set([...(serverMeta.unsorted_saved || []), ..._freshList(server)])];
  if (unsorted.length) row.meta.unsorted_saved = unsorted;
  row.meta.sorted_at = row.updated_at;
  try {
    var raw = localStorage.getItem("spotify_profile");
    if (raw) row.meta.spotify = JSON.parse(raw);
  } catch {}
  var momentRemoved = {};
  try {
    momentRemoved = _mergeMomentTombstones(serverMeta.moment_removed, _readMomentTombstones());
    if (Object.keys(momentRemoved).length) row.meta.moment_removed = momentRemoved;
  } catch {}
  try {
    var momentsRaw = localStorage.getItem("plursky_moments_v1");
    if (momentsRaw) {
      var here = _accountMoments(_dropRemovedMoments(JSON.parse(momentsRaw), momentRemoved).moments);
      var slim = _slimMomentsForSync(_mergeCloudMoments(here, serverMeta.moments, momentRemoved).local);
      var size = JSON.stringify(slim).length;
      if (size <= _MOMENTS_SYNC_BUDGET) {
        row.meta.moments = slim;
      } else {
        row.meta.momentsSyncWarning = {
          size,
          budget: _MOMENTS_SYNC_BUDGET,
          at: new Date().toISOString()
        };
      }
    }
  } catch {}
  var wrote = await _writeCloudRow(row, read.row);
  if (wrote === "raced") return tries < 4 ? sbPush(artistIds, tries + 1) : {
    error: "failed"
  };
  if (wrote !== "ok") return {
    error: "failed"
  };
  _cloudSeen = {
    user: user.id,
    at: Date.parse(row.updated_at)
  };
  return {
    error: null
  };
}
var _OWNER_KEY = "plursky_cloud_user_v1";
function _asideKey(userId, key) {
  return `plursky_aside_v1~${userId}~${key}~`;
}
var _pageUser = (() => {
  try {
    return JSON.parse(localStorage.getItem(_OWNER_KEY)) || null;
  } catch {
    return null;
  }
})();
function _isPersonal(key) {
  if (key.startsWith("plursky_plus_")) return false;
  return ["mine", "secret", "others", "device"].includes(_storageKeyClass(key)) || ["plursky_outbox_v1", "spotify_artist_data_v1", "spotify_matched_v1", "spotify_matched_ids_v1", "plursky_moments_unlinked_v1", "plursky_set_tracking_v1", "plursky_set_tracking_v2", "plursky_set_tracking_locked_v1", "plursky_scan_seen_v1", "am_native_connected_v1"].includes(key);
}
function _storedKeys() {
  var out = [];
  for (var i = 0; i < localStorage.length; i++) out.push(localStorage.key(i));
  return out;
}
function _claimDevice(userId) {
  return !_leaving && _moveThings(() => _claim(userId));
}
function _claim(userId) {
  var owner = _readMarks(_OWNER_KEY) || null;
  if (owner !== _pageUser) {
    _restart();
    return false;
  }
  if (owner && owner !== userId) {
    if (!_setAside(owner)) {
      _noRoom();
      return false;
    }
    _stopTracking();
  }
  if (owner !== userId && !_withRoom(() => _putKey(_OWNER_KEY, JSON.stringify(userId)))) {
    window.plurskyToast?.("Not backed up: this device's storage is full");
    if (owner) {
      localStorage.removeItem(_OWNER_KEY);
      _restart();
    }
    return false;
  }
  if (_bringBack(userId) || owner && owner !== userId) {
    _restart(_dropTwicePhotos());
    return false;
  }
  if (_pageUser !== userId) {
    _pageUser = userId;
    _claimTotem();
  }
  return true;
}
function _stillTheirs(userId) {
  return _readMarks(_OWNER_KEY) === userId;
}
try {
  var check = () => {
    if ((_readMarks(_OWNER_KEY) || null) !== _pageUser) _restart();
  };
  window.addEventListener("storage", e => {
    if (e.key === _OWNER_KEY) check();
  });
  window.addEventListener("pageshow", e => {
    if (e.persisted) check();
  });
} catch {}
var _leaving = false,
  _moving = false;
function _restart(first) {
  _leaving = true;
  var go = () => window.location.reload();
  if (first) Promise.race([first, new Promise(r => setTimeout(r, 2000))]).then(go, go);else go();
}
function _staleWrite(key) {
  if (_moving || !_isPersonal(key)) return false;
  if (_leaving) return true;
  if ((_readMarks(_OWNER_KEY) || null) === _pageUser) return false;
  _restart();
  return true;
}
function _guardStorage(proto) {
  var _loop = function () {
    var real = proto[name];
    proto[name] = function (key, value) {
      var stale = false;
      try {
        stale = this === localStorage && _staleWrite(String(key));
      } catch {}
      if (!stale) return real.call(this, key, value);
    };
  };
  for (var name of ["setItem", "removeItem"]) {
    _loop();
  }
}
function _moveThings(fn) {
  _moving = true;
  try {
    return fn();
  } finally {
    _moving = false;
  }
}
var _APPLE_KEY = "plursky_apple_pending_v1";
var _namingApple = false,
  _appleWho = null;
function _finishAppleName(user) {
  var who = _appleWho || _readMarks(_APPLE_KEY);
  if (!who?.user || _namingApple || !_stillTheirs(user?.id)) return;
  if (![...(user.identities || []).map(i => i?.identity_data?.sub || i?.id), user.user_metadata?.sub].includes(who.user)) return;
  var full = [who.given, who.family].filter(Boolean).join(" ");
  if (full) try {
    localStorage.setItem("plursky_apple_name", full);
  } catch {}
  plurskyClaimProviderName(who.given);
  _namingApple = true;
  setTimeout(() => {
    _sb.auth.updateUser({
      data: {
        full_name: full || undefined,
        email: who.email || undefined
      }
    }).then(r => {
      if (!r?.error) {
        _appleWho = null;
        localStorage.removeItem(_APPLE_KEY);
      }
    }).catch(() => {}).then(() => {
      _namingApple = false;
    });
  }, 0);
}
var _noRoomSaid = false;
function _noRoom() {
  if (_noRoomSaid) return;
  _noRoomSaid = true;
  setTimeout(() => {
    _sb.auth.signOut({
      scope: "local"
    }).catch(() => ({
      error: true
    })).then(r => {
      if (r?.error) _dropSession();
      _noRoomSaid = false;
      window.plurskyToast?.("Not signed in: this device's storage is full, and it still holds another account's data");
    });
  }, 0);
}
function _setAside(owner) {
  var alerts = _alertIds(),
    done = [];
  for (var k of _storedKeys()) {
    if (k.startsWith("plursky_aside_v1~") || !_isPersonal(k)) continue;
    var to = _asideKey(owner, k),
      had = _readKey(_asideKey(owner, k));
    if (_moveKey(to, k, had === null ? null : _mergeStored(k, had, _readKey(k), false))) done.push([k, to, had]);else {
      for (var [from, was, old] of done.reverse()) {
        _moveKey(from, was, null);
        if (old !== null) try {
          _putKey(was, old);
        } catch {}
      }
      return false;
    }
  }
  _cancelAlerts(alerts);
  return true;
}
function _bringBack(userId) {
  var prefix = _asideKey(userId, "").slice(0, -1);
  var any = false;
  for (var k of _storedKeys().filter(k => k.startsWith(prefix))) {
    var own = k.slice(prefix.length, -1),
      here = _readKey(own);
    if (_moveKey(own, k, here === null ? null : _mergeStored(own, _readKey(k), here, true))) any = true;else _twicePhotos.length = 0;
  }
  return any;
}
var _twicePhotos = [];
function _dropTwicePhotos() {
  var ids = _twicePhotos.splice(0);
  return ids.length ? _totem(s => {
    for (var id of ids) {
      s.delete(id);
    }
  }).catch(() => {}) : null;
}
function _mergeStored(key, old, now, keepOld) {
  if (key.startsWith("spotify_")) return keepOld ? old : now;
  var a, b;
  try {
    a = JSON.parse(old);
    b = JSON.parse(now);
  } catch {
    return keepOld ? old : now;
  }
  var rec = v => v && typeof v === "object" && !Array.isArray(v);
  var list = (x, y) => {
    var seen = new Set();
    return [...x, ...y].filter(v => {
      var s = JSON.stringify(v);
      return !seen.has(s) && seen.add(s);
    });
  };
  if (Array.isArray(a) && Array.isArray(b)) return JSON.stringify(list(a, b));
  if (!rec(a) || !rec(b)) return keepOld ? old : now;
  if (key === "plursky_moments_v1") {
    var print = m => m?._contentSha256 || m?._fingerprint,
      had = new Map(Object.values(a).flat().filter(print).map(m => [print(m), m]));
    for (var n of Object.keys(b)) if (Array.isArray(b[n])) b[n] = b[n].filter(m => {
      var kept = had.get(print(m));
      if (!kept) return true;
      var byHand = m.tagSource && m.autoTagged === false,
        own = ["id", "photoId", "posterId", "createdAt", "backedUp", "backedUpBytes"];
      for (var [k, v] of Object.entries(m)) if (!own.includes(k) && (byHand && /^(artistId|stageId|night|festivalId|autoTagged|needsRetag|tag[A-Z].*)$/.test(k) || v && !kept[k])) kept[k] = v;
      if (keepOld && m.photoId && m.photoId !== kept.photoId) _twicePhotos.push(m.photoId);
      return false;
    });
    return JSON.stringify(_mergeCloudMoments(b, a).local);
  }
  if (key === "plursky_dm_pins_v1") return JSON.stringify(keepOld ? {
    ...b,
    ...a
  } : {
    ...a,
    ...b
  });
  if (["plursky_removed_at_v1", "plursky_saved_at_v1", "plursky_moment_removed_v1"].includes(key)) return JSON.stringify(_mergeMomentTombstones(a, b));
  var join = (x, y) => {
    if (Array.isArray(x) && Array.isArray(y)) return list(x, y);
    if (!rec(x) || !rec(y)) return y === undefined ? x : y;
    var out = {
      ...x,
      ...y
    };
    for (var k of Object.keys(x)) out[k] = join(x[k], y[k]);
    return out;
  };
  return JSON.stringify(join(a, b));
}
function _alertIds() {
  try {
    return (_readMarks("reminders_v1") || []).map(p => p && p.notifId).filter(n => typeof n === "number");
  } catch {
    return [];
  }
}
function _cancelAlerts(ids) {
  try {
    if (ids.length) _capLocalNotifications()?.cancel({
      notifications: ids.map(id => ({
        id
      }))
    })?.catch?.(() => {});
  } catch {}
}
function _moveKey(to, from, value) {
  var v = _takeKey(from);
  if (_withRoom(() => localStorage.setItem(to, value === null ? v : value))) return true;
  try {
    _putKey(from, v);
  } catch {}
  return false;
}
function _takeKey(key) {
  var v = localStorage.getItem(key);
  localStorage.removeItem(key);
  return v;
}
function _readKey(key) {
  return localStorage.getItem(key);
}
function _putKey(key, v) {
  localStorage.setItem(key, v);
}
function _withRoom(write) {
  try {
    write();
    return true;
  } catch {}
  for (var k of _storedKeys()) if (_storageKeyClass(k) === "cache" && !/^(plursky_packs|spotify_)/.test(k)) localStorage.removeItem(k);
  try {
    write();
    return true;
  } catch {
    return false;
  }
}
function _accountMoments(all) {
  var skip = new Set(_readMarks("plursky_moments_unlinked_v1") || []);
  if (!skip.size || !all || typeof all !== "object") return all;
  return Object.fromEntries(Object.entries(all).map(([n, arr]) => [n, Array.isArray(arr) ? arr.filter(m => !skip.has(m?.id)) : arr]));
}
async function _readCloudRow(userId) {
  try {
    var {
      data,
      error
    } = await _sb.from("user_data").select("user_id, artist_ids, notes, meta, updated_at").eq("user_id", userId).maybeSingle();
    return error ? {
      error: "failed"
    } : {
      row: data || null
    };
  } catch {
    return {
      error: "failed"
    };
  }
}
function _totemId() {
  return _pageUser ? "crew_totem~" + _pageUser : "crew_totem";
}
function _totem(run) {
  return new Promise((done, fail) => {
    var open = indexedDB.open("plursky_memories", 1);
    open.onupgradeneeded = () => {
      if (!open.result.objectStoreNames.contains("photos")) open.result.createObjectStore("photos", {
        keyPath: "id"
      });
    };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => {
      var tx = open.result.transaction("photos", "readwrite"),
        out = run(tx.objectStore("photos"));
      tx.oncomplete = () => {
        open.result.close();
        done(out?.result);
      };
      tx.onerror = tx.onabort = () => {
        open.result.close();
        fail(tx.error);
      };
    };
  });
}
function _claimTotem() {
  var id = _totemId();
  if (typeof indexedDB === "undefined" || id === "crew_totem") return Promise.resolve();
  return _totem(s => {
    var r = s.get("crew_totem"),
      mine = s.get(id);
    mine.onsuccess = () => {
      if (r.result) {
        if (!mine.result) s.put({
          ...r.result,
          id
        });
        s.delete("crew_totem");
      }
    };
  }).catch(() => {});
}
function _unlinkedCount() {
  var ids = new Set(_readMarks("plursky_moments_unlinked_v1") || []);
  return ids.size ? Object.values(_readMarks("plursky_moments_v1") || {}).flat().filter(m => ids.has(m?.id)).length : 0;
}
function sbKeepUnlinked() {
  var ids = new Set(_readMarks("plursky_moments_unlinked_v1") || []),
    all = _readMarks("plursky_moments_v1") || {};
  for (var n of Object.keys(all)) if (Array.isArray(all[n])) all[n] = all[n].map(m => {
    if (!ids.has(m?.id)) return m;
    var {
      backedUp,
      backedUpBytes,
      ...rest
    } = m;
    return rest;
  });
  try {
    localStorage.setItem("plursky_moments_v1", JSON.stringify(all));
    localStorage.removeItem("plursky_moments_unlinked_v1");
  } catch {
    return;
  }
  window.dispatchEvent(new Event("plursky-moments-change"));
}
async function _writeCloudRow(row, was) {
  var t = _sb.from("user_data");
  try {
    if (!was) {
      var {
        error: _error
      } = await t.insert(row);
      return !_error ? "ok" : _error.code === "23505" ? "raced" : "failed";
    }
    var same = t.update(row).eq("user_id", row.user_id);
    var {
      data,
      error
    } = await (was.updated_at ? same.eq("updated_at", was.updated_at) : same.is("updated_at", null)).select("user_id");
    return error ? "failed" : data?.length ? "ok" : "raced";
  } catch {
    return "failed";
  }
}
function _openFestivalId() {
  return typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id || null;
}
function _savedByFestival(meta) {
  var m = meta && meta.saved_by_festival;
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}
function _readLocalSaved() {
  var out = {};
  for (var i = 0; i < localStorage.length; i++) {
    var m = /^(.+)_saved_v1$/.exec(localStorage.key(i) || "");
    if (!m) continue;
    try {
      var v = JSON.parse(localStorage.getItem(`${m[1]}_saved_v1`));
      if (Array.isArray(v)) out[m[1]] = v;
    } catch {}
  }
  return out;
}
var _cloudSeen = null;
var _cloudSetState = null;
var _cloudPush = null;
function sbUseCloudState(setState) {
  _cloudSetState = setState;
}
async function sbMergeCloud(user) {
  if (!_sb || !user || !_claimDevice(user.id)) return;
  var {
    row,
    error
  } = await _readCloudRow(user.id);
  if (!error && _stillTheirs(user.id)) _mergeCloudRow(user, row);
}
function _mergeCloudRow(user, row) {
  var at = row && Date.parse(row.updated_at) || 0;
  if (!_cloudSetState || _cloudSeen?.user === user.id && _cloudSeen.at === at) return false;
  _cloudSeen = {
    user: user.id,
    at
  };
  if (row) _applyCloudRow(row, _cloudSetState);
  _cloudPush = new Promise(r => setTimeout(r, 1500)).then(sbPushMoments).catch(() => ({
    error: "failed"
  }));
  return true;
}
function _readMarks(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
function _localMarks() {
  var removed = _mergeMomentTombstones(_readMarks("plursky_removed_at_v1"));
  var saved = _readMarks("plursky_saved_at_v1");
  if (!saved) {
    saved = {};
    var now = new Date().toISOString();
    for (var id of Object.values(_readLocalSaved()).flat()) saved[id] = removed[id] > now ? removed[id] : now;
    try {
      localStorage.setItem("plursky_saved_at_v1", JSON.stringify(saved));
    } catch {}
  }
  return {
    removed: _mergeMomentTombstones(removed, _unstored.removed),
    saved: _mergeMomentTombstones(saved, _unstored.saved)
  };
}
var _unstored = {
  removed: {},
  saved: {}
};
function _mark(kind, id) {
  var marks = _localMarks();
  var last = Math.max(Date.parse(marks.saved[id]) || 0, Date.parse(marks.removed[id]) || 0);
  marks[kind][id] = _unstored[kind][id] = new Date(Math.max(Date.now(), last + 1)).toISOString();
  try {
    if (kind === "saved") localStorage.setItem("plursky_saved_at_v1", JSON.stringify(marks.saved));else localStorage.setItem("plursky_removed_at_v1", JSON.stringify(marks.removed));
    _unstored[kind] = {};
  } catch {}
}
function sbMarkSaved(id) {
  _mark("saved", id);
}
function sbMarkRemoved(id) {
  _mark("removed", id);
}
var _notTheirChange = new WeakSet();
function sbNoteSavedChange(before, after) {
  if (before === after || _notTheirChange.has(after)) return;
  for (var id of after) if (!before.includes(id)) sbMarkSaved(id);
  for (var _id of before) if (!after.includes(_id)) sbMarkRemoved(_id);
}
function sbQuietSaved(list) {
  _notTheirChange.add(list);
  return list;
}
function _savedMarks(cloud) {
  var meta = cloud.meta || {};
  var local = _localMarks();
  var removed = _mergeMomentTombstones(meta.removed_at, local.removed),
    saved = _mergeMomentTombstones(meta.saved_at, local.saved);
  for (var id of _freshList(cloud)) if (removed[id] && removed[id] <= _rowTime(cloud) && !(saved[id] >= removed[id])) saved[id] = _rowTime(cloud);
  return {
    removed,
    saved,
    localSaved: local.saved,
    cloudSaved: meta.saved_at || {}
  };
}
function _rowTime(cloud) {
  return cloud?.updated_at ? new Date(cloud.updated_at).toISOString() : "";
}
function _fromOlderApp(cloud) {
  var at = cloud.meta?.sorted_at;
  return !(at && Date.parse(at) === Date.parse(cloud.updated_at));
}
function _freshList(cloud) {
  return _fromOlderApp(cloud) ? cloud.artist_ids || [] : [];
}
function mergeCloudSaved(localSaved, cloud, removedAt, savedAt = {}, sorted = []) {
  var fresh = new Set(cloud?.artist_ids || []);
  return [...new Set([...(localSaved || []), ...sorted, ...fresh])].filter(id => {
    var gone = removedAt?.[id];
    return !gone || savedAt[id] >= gone || fresh.has(id) && gone <= _rowTime(cloud);
  });
}
function _mergeFestival(here, cloud, fid, marks) {
  var own = _savedByFestival(cloud.meta)[fid];
  var ours = ids => fid !== _openFestivalId() ? [] : typeof savedInLineup === "function" ? savedInLineup(ids) : ids;
  return mergeCloudSaved(here, {
    updated_at: cloud.updated_at,
    artist_ids: ours(_freshList(cloud))
  }, marks.removed, marks.saved, [...(Array.isArray(own) ? own : []), ...ours(cloud.meta?.unsorted_saved || [])]);
}
function _mergeNotes(local, cloud, marks) {
  var here = local || {},
    there = cloud.notes || {},
    out = {};
  for (var id of new Set([...Object.keys(there), ...Object.keys(here)])) {
    var k = "note:" + id,
      mine = marks.localSaved[k] || "",
      theirs = marks.cloudSaved[k] || "";
    if (marks.removed[k] && !(marks.saved[k] >= marks.removed[k])) continue;
    var a = here[id],
      b = there[id];
    if (a === undefined || b === undefined) out[id] = a ?? b;else if (mine && _fromOlderApp(cloud)) out[id] = a.includes(b) ? a : b.includes(a) ? b : `${a}\n${b}`;else out[id] = mine > theirs || mine && mine === theirs && a > b ? a : b;
  }
  return out;
}
function _applyCloudRow(cloud, setState) {
  var read = key => {
    try {
      return JSON.parse(localStorage.getItem(key) || "{}") || {};
    } catch {
      return {};
    }
  };
  _dmAdopt(cloud.meta?.dm_secret);
  var marks = _savedMarks(cloud);
  var notes = _mergeNotes(read("artist_notes_v1"), cloud, marks);
  var open = _openFestivalId();
  setState(st => ({
    ...st,
    saved: sbQuietSaved(_mergeFestival(st.saved, cloud, open, marks))
  }));
  var lists = _readLocalSaved();
  for (var fid of Object.keys(_savedByFestival(cloud.meta))) {
    if (fid !== open) try {
      localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(_mergeFestival(lists[fid], cloud, fid, marks)));
    } catch {}
  }
  try {
    localStorage.setItem("plursky_removed_at_v1", JSON.stringify(marks.removed));
    localStorage.setItem("plursky_saved_at_v1", JSON.stringify(marks.saved));
    localStorage.setItem("artist_notes_v1", JSON.stringify(notes));
  } catch {}
  try {
    var removed = _mergeMomentTombstones(cloud.meta?.moment_removed, _readMomentTombstones());
    if (Object.keys(removed).length) {
      try {
        localStorage.setItem(MOMENT_REMOVED_KEY, JSON.stringify(removed));
      } catch {}
    }
    var pruned = _dropRemovedMoments(JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}"), removed);
    var cloudMoments = cloud.meta?.moments;
    var {
      local,
      added
    } = cloudMoments && typeof cloudMoments === "object" ? _mergeCloudMoments(pruned.moments, cloudMoments, removed) : {
      local: pruned.moments,
      added: 0
    };
    if (added || pruned.dropped) {
      localStorage.setItem("plursky_moments_v1", JSON.stringify(local));
      try {
        if (typeof _scanDiagLog === "function") _scanDiagLog("cloud-restore", local);
      } catch {}
      try {
        window.dispatchEvent(new Event("plursky-moments-change"));
      } catch {}
    }
  } catch {}
}
async function sbPushMoments() {
  if (!_sb) return {
    error: "offline"
  };
  var saved = null;
  try {
    var fid = window.FESTIVAL_CONFIG && window.FESTIVAL_CONFIG.id;
    var raw = fid ? localStorage.getItem(`${fid}_saved_v1`) : null;
    if (raw) {
      var p = JSON.parse(raw);
      if (Array.isArray(p)) saved = p;
    }
  } catch {}
  return sbPush(saved);
}
var MOMENT_REMOVED_KEY = "plursky_moment_removed_v1";
var _MOMENT_TOMBSTONE_CAP = 5000;
function _readMomentTombstones() {
  try {
    var m = JSON.parse(localStorage.getItem(MOMENT_REMOVED_KEY) || "{}");
    return m && typeof m === "object" && !Array.isArray(m) ? m : {};
  } catch {
    return {};
  }
}
function _mergeMomentTombstones(...maps) {
  var out = {};
  for (var m of maps) {
    if (!m || typeof m !== "object" || Array.isArray(m)) continue;
    for (var [id, ts] of Object.entries(m)) {
      if (typeof ts !== "string") continue;
      if (!out[id] || ts > out[id]) out[id] = ts;
    }
  }
  var ids = Object.keys(out);
  if (ids.length <= _MOMENT_TOMBSTONE_CAP) return out;
  ids.sort((a, b) => out[b] > out[a] ? 1 : out[b] < out[a] ? -1 : 0);
  var kept = {};
  for (var _id2 of ids.slice(0, _MOMENT_TOMBSTONE_CAP)) kept[_id2] = out[_id2];
  return kept;
}
function sbMarkMomentsRemoved(ids) {
  var list = (Array.isArray(ids) ? ids : [...(ids || [])]).filter(id => typeof id === "string" && id);
  if (!list.length) return;
  try {
    var now = new Date().toISOString();
    var add = {};
    for (var id of list) add[id] = now;
    localStorage.setItem(MOMENT_REMOVED_KEY, JSON.stringify(_mergeMomentTombstones(_readMomentTombstones(), add)));
  } catch {}
}
function _dropRemovedMoments(all, removed) {
  if (!all || typeof all !== "object" || !removed || !Object.keys(removed).length) return {
    moments: all,
    dropped: 0
  };
  var dropped = 0;
  var out = {};
  for (var night of Object.keys(all)) {
    var arr = all[night];
    if (!Array.isArray(arr)) {
      out[night] = arr;
      continue;
    }
    out[night] = arr.filter(m => {
      var gone = !!(m && m.id && removed[m.id]);
      if (gone) dropped++;
      return !gone;
    });
  }
  return {
    moments: dropped ? out : all,
    dropped
  };
}
async function sbPull() {
  if (!_sb) return null;
  var user = await sbGetUser();
  if (!user) return null;
  return (await _readCloudRow(user.id)).row || null;
}
async function sbGetArtistSaveCounts(artistIds) {
  if (!_sb || !artistIds?.length) return {};
  var CACHE_TTL = 3600000;
  var now = Date.now();
  var result = {};
  var toFetch = [];
  for (var id of artistIds) {
    try {
      var c = JSON.parse(localStorage.getItem(`sb_sc_${id}`) || "null");
      if (c && now - c.ts < CACHE_TTL) {
        result[id] = c.count;
        continue;
      }
    } catch {}
    toFetch.push(id);
  }
  if (!toFetch.length) return result;
  try {
    var {
      data,
      error
    } = await _sb.rpc("get_artist_save_counts", {
      ids: toFetch
    });
    if (!error && data) {
      for (var row of data) {
        var count = Number(row.save_count);
        result[row.artist_id] = count;
        try {
          localStorage.setItem(`sb_sc_${row.artist_id}`, JSON.stringify({
            count,
            ts: now
          }));
        } catch {}
      }
    }
  } catch {}
  return result;
}
var _STORAGE_KEY_CLASSES = {
  mine: ["*_saved_v1", "edc_saved", "*_attend_v1", "*_alerts_kept_v1", "*_weekend_v1", "*_pack_v1", "pack_custom_v1", "plursky_attended_v1", "plursky_attended_v2", "plursky_attended_source_v1", "plursky_removed_at_v1", "plursky_saved_at_v1", "plursky_moment_removed_v1", "plursky_conflicts_kept_both_v1", "artist_notes_v1", "plursky_moments_v1", "plursky_import_log_v1", "plursky_festival_archive_v1", "plursky_recap_archive", "plursky_saved_festivals_v1", "plursky_saved_stages_v1", "plursky_map_mypins", "plursky_meetups_v1", "plursky_plan_links_v1", "reminders_v1", "plursky_schedule_watch_v1", "plursky_survey_v1", "wellness", "status_me", "plursky_pid", "plursky_display_name", "plursky_apple_name", "user_name", "spotify_profile", "spotify_top_artists_v1", "plursky_plus_active", "plursky_plus_events", "plursky_plus_renewal_v1", "plursky_share_count", "plursky_recap_visits_v1"],
  setting: ["battery_saver_mode", "notify_enabled", "plursky_reminder_lead_min", "plursky_custom_accent", "plursky_lineup_view", "plursky_maplens_mode", "plursky_real_map_style", "plursky_use_realmap", "plursky_memories_view_v1", "plursky_switcher_view_v1", "plursky_festival_view_v1", "plursky_schedule_overlay_v1", "plursky_set_tracking_v1", "plursky_set_tracking_v2", "plursky_set_tracking_locked_v1", "plursky_autobackup", "plursky_lb_muted_v1", "active_festival_id", "active_festival_explicit", "plursky_last_festival_id", "plursky_flag_your_weekend", "plursky_survey_enabled"],
  secret: ["spotify_token", "spotify_refresh_token", "spotify_expires", "spotify_pkce_verifier", "spotify_auth_scopes", "am_user_token", "plursky_group_code", "plursky_crew_joined_v1", "plursky_crew_left_v1", "plursky_find_me_v1", "plursky_crew_invite_v1", "plursky_scan_diag_salt_v1", "plursky_share_state", "plursky_dm_secret_v1", "plursky_dm_old_v1", "plursky_dm_dead_v1"],
  others: ["msg_*", "msg_read_*", "status_*", "plursky_blocked_pids_v1", "plursky_dm_pins_v1"],
  device: ["plursky_set_intervals_*", "plursky_set_taps_*", "plursky_set_manual_*", "plursky_set_summary_*", "plursky_stage_calib_*"],
  cache: ["artist_images_v*", "preview_urls_v1", "spotify_artist_data_v1", "spotify_matched_v1", "spotify_matched_ids_v1", "setlist_*_v*", "yt_*_v2", "mc_*_v*", "lfm_*_v2", "tm_*_v1", "forecast_*", "forecast_hourly_*", "weather_cache", "sb_sc_*", "plursky_packs_v1", "plursky_packs_checked_at"],
  internal: ["onboarded", "cloud_nudge_seen", "ft_guide_seen", "install_dismissed", "notif_nudge_dismissed", "setup_banner_dismissed", "plursky-debug", "plursky-debug-live", "plursky-device-id", "plursky_last_crash", "plursky_get_app_dismissed_at", "plursky_landing_migrated_v1", "plursky_live_checkin_seen_v1", "plursky_live_checkin_trial_v1", "plursky_rating_prompted_at", "plursky_rating_prompted_reason", "plursky_recap_seen_v1", "plursky_scan_diag_v1", "plursky_scan_seen_v1", "plursky_scope_migration_v80", "plursky_schedule_review_pending", "plursky_rescue_sandbox_v1", "am_native_connected_v1", "plursky_rescue_v1", "plursky_outbox_v1", "plursky_cloud_user_v1", "plursky_aside_v1*", "plursky_moments_unlinked_v1", "plursky_apple_pending_v1"]
};
var _EXPORTED_CLASSES = ["mine", "setting"];
var _storageKeyRules = Object.entries(_STORAGE_KEY_CLASSES).flatMap(([cls, globs]) => globs.map(g => ({
  cls,
  glob: g,
  exact: !g.includes("*"),
  re: new RegExp("^" + g.split("*").map(p => p.replace(/[.+?^${}()|[\]\\-]/g, "\\$&")).join(".+") + "$")
})));
function _storageKeyClass(k) {
  var exact = _storageKeyRules.find(r => r.exact && r.glob === k);
  if (exact) return exact.cls;
  var hits = _storageKeyRules.filter(r => !r.exact && r.re.test(k));
  return (hits.find(r => !_EXPORTED_CLASSES.includes(r.cls)) || hits[0])?.cls || null;
}
try {
  _guardStorage(Storage.prototype);
} catch {}
var _EXPORT_DROP_FIELD = /token|secret|verifier|salt|password|api[_-]?key|session|authorization|cookie|(^|_)code$/i;
function _exportScrub(v) {
  if (typeof v === "string") return /^(data|blob):/i.test(v) ? "[stays on this device]" : v;
  if (Array.isArray(v)) return v.map(_exportScrub);
  if (v && typeof v === "object") {
    var o = {};
    for (var [k, x] of Object.entries(v)) if (!_EXPORT_DROP_FIELD.test(k)) o[k] = _exportScrub(x);
    return o;
  }
  return v;
}
function _accountExportPayload(cloudUser) {
  var data = {},
    settings = {};
  var keys = [];
  try {
    for (var i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i));
  } catch {}
  for (var k of keys.filter(Boolean).sort()) {
    var cls = _storageKeyClass(k);
    if (!_EXPORTED_CLASSES.includes(cls)) continue;
    var raw = null;
    try {
      raw = localStorage.getItem(k);
    } catch {}
    if (raw == null) continue;
    var v = raw;
    try {
      v = JSON.parse(raw);
    } catch {}
    if (k === "plursky_moments_v1" && v && typeof v === "object" && !Array.isArray(v)) v = {
      ...v,
      ..._slimMomentsForSync(v)
    };
    (cls === "setting" ? settings : data)[k] = _exportScrub(v);
  }
  return {
    format: "plursky-export",
    formatVersion: 2,
    exportedAt: new Date().toISOString(),
    appVersion: typeof APP_VERSION === "string" ? APP_VERSION : null,
    account: cloudUser ? {
      id: cloudUser.id || null,
      email: cloudUser.email || null
    } : null,
    data,
    settings,
    notIncluded: "Photo and video files, and where and in which direction each was taken, stay on this phone (moments keep their photo ids). Sign-in tokens, crew codes, other people's messages and ids, and downloaded data the app can fetch again are never exported."
  };
}
async function sbExportUserData() {
  var cloudUser = null;
  try {
    if (window.sbGetUser) cloudUser = await window.sbGetUser();
  } catch {}
  var payload = _accountExportPayload(cloudUser);
  var json = JSON.stringify(payload, null, 2);
  var blob = new Blob([json], {
    type: "application/json"
  });
  var filename = `plursky-export-${payload.exportedAt.slice(0, 10)}.json`;
  var title = "Plursky data export";
  var capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    try {
      var dataUrl = await new Promise((resolve, reject) => {
        var r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      await capShare.share({
        title,
        files: [dataUrl]
      });
      return;
    } catch (e) {
      if (/cancel|abort/i.test(e?.message || "")) return;
      console.warn("[plursky-share]", e?.message);
    }
  }
  if (navigator.share && typeof navigator.canShare === "function") {
    var file = new File([blob], filename, {
      type: "application/json"
    });
    if (navigator.canShare({
      files: [file]
    })) {
      try {
        await navigator.share({
          files: [file],
          title
        });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function AccountCard({
  state,
  setState
}) {
  var configured = !!(SUPABASE_URL && SUPABASE_ANON);
  var [sbUser, setSbUser] = React.useState(null);
  var [appleBusy, setAppleBusy] = React.useState(false);
  var [appleErr, setAppleErr] = React.useState("");
  var [syncing, setSyncing] = React.useState(false);
  var [syncMsg, setSyncMsg] = React.useState("");
  var [deletePhase, setDeletePhase] = React.useState("idle");
  var [exporting, setExporting] = React.useState(false);
  var [deleteErr, setDeleteErr] = React.useState("");
  var [expanded, setExpanded] = React.useState(false);
  React.useEffect(() => {
    if (!configured) return;
    sbGetUser().then(setSbUser);
    return sbOnAuthChange((event, user, session) => {
      setSbUser(user);
      if (event === "SIGNED_IN" && session?.provider_token) {
        setState(st => ({
          ...st,
          spotifyConnected: true
        }));
      }
      if (event === "SIGNED_IN" && user) setTimeout(() => sbMergeCloud(user).catch(() => {}), 0);
    });
  }, [configured]);
  var handleApple = async () => {
    if (appleBusy) return;
    setAppleBusy(true);
    setAppleErr("");
    try {
      var r = await sbSignInWithApple();
      if (r?.cancelled) return;
      if (r?.error) {
        var detail = r?.code || r?.type ? ` [${r.code || r.type}]` : "";
        var msg = `${r.error}${detail}`;
        try {
          console.error("[plursky:apple-signin]", r);
        } catch {}
        setAppleErr(msg);
      }
    } catch (e) {
      try {
        console.error("[plursky:apple-signin]", e);
      } catch {}
      setAppleErr(e?.message || "Sign in failed");
    } finally {
      setAppleBusy(false);
    }
  };
  var handleSignOut = async () => {
    var {
      error
    } = await sbSignOut();
    if (error === "full") window.plurskyToast?.("Signed out. This device's storage is full, so your saves and Memories are still on it");else if (error) {
      window.plurskyToast?.("Not signed out. Check your connection and try again.");
      return;
    }
    setSbUser(null);
  };
  var handleDelete = async () => {
    setDeletePhase("working");
    setDeleteErr("");
    var {
      error
    } = await sbDeleteAccount();
    if (error) {
      setDeletePhase("confirming");
      setDeleteErr(error);
      return;
    }
    setSbUser(null);
    setDeletePhase("idle");
    setState(st => ({
      ...st,
      saved: sbQuietSaved([])
    }));
  };
  var handleSync = async () => {
    setSyncing(true);
    setSyncMsg("");
    var {
      error
    } = await sbPush(state.saved);
    setSyncing(false);
    setSyncMsg(error === "full" ? "Not saved. This device's storage is full." : error ? "Not saved. Check your connection and try again." : "Saved to cloud ✓");
    setTimeout(() => setSyncMsg(""), error ? 6000 : 2500);
  };
  var summary = !configured ? "NOT CONFIGURED" : sbUser ? React.createElement("span", {
    style: {
      color: "var(--acc-ink)"
    }
  }, "● SYNCED · ", (sbUser.email || sbUser.user_metadata?.full_name || "signed in").toString().slice(0, 22)) : "TAP TO SIGN IN";
  return React.createElement("div", {
    style: {
      marginTop: 20,
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: 16,
      padding: 16
    }
  }, React.createElement("button", {
    onClick: () => setExpanded(e => !e),
    "aria-expanded": expanded,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      width: "100%",
      minHeight: 44,
      marginBottom: expanded ? 14 : 0,
      background: "transparent",
      border: "none",
      padding: 0,
      cursor: "pointer",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      width: 34,
      height: 34,
      borderRadius: "var(--rad-sm)",
      background: "var(--ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--paper)",
    strokeWidth: "1.8",
    strokeLinecap: "round"
  }, React.createElement("circle", {
    cx: "12",
    cy: "8",
    r: "4"
  }), React.createElement("path", {
    d: "M4 20 c0-4 3.6-7 8-7 s8 3 8 7"
  }))), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Cloud account"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      marginTop: 2,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, expanded ? "SYNC LINEUP + NOTES ACROSS DEVICES" : summary)), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transform: expanded ? "rotate(90deg)" : "none",
      transition: "transform .15s"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  }))), !expanded ? null : React.createElement(React.Fragment, null, !configured && React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--ink-2)",
      lineHeight: 1.5
    }
  }, "Add your Supabase URL and anon key to ", React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 11
    }
  }, "supabase.jsx"), " to enable cloud sync."), configured && sbUser && (() => {
    var sp = typeof getSpotifyProfileSync === "function" ? getSpotifyProfileSync() : null;
    var appleName = (() => {
      try {
        return localStorage.getItem("plursky_apple_name");
      } catch {
        return null;
      }
    })();
    var isApple = sbUser.app_metadata?.provider === "apple";
    var avatar = sp?.image || null;
    var displayName = sp?.name || appleName || sbUser.user_metadata?.full_name || sbUser.email || "?";
    var initial = displayName[0].toUpperCase();
    return React.createElement(React.Fragment, null, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 12px",
        background: "var(--paper-2)",
        borderRadius: "var(--rad-sm)",
        marginBottom: 12
      }
    }, React.createElement("div", {
      style: {
        width: 32,
        height: 32,
        borderRadius: 32,
        flexShrink: 0,
        overflow: "hidden",
        background: "linear-gradient(135deg, var(--ember), var(--horizon))",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--on-signal)",
        fontFamily: "Instrument Serif, serif",
        fontSize: 15
      }
    }, avatar ? React.createElement("img", {
      src: avatar,
      alt: displayName,
      style: {
        width: "100%",
        height: "100%",
        objectFit: "cover"
      }
    }) : initial), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--ink)",
        fontWeight: 500,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, displayName), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1.1,
        color: "var(--acc-ink)",
        marginTop: 2
      }
    }, "● SIGNED IN", sp ? " · SPOTIFY LINKED" : isApple ? " · APPLE" : ""), plurskyNameStaysYours(displayName) && React.createElement("div", {
      "data-name-stays": true,
      style: {
        fontSize: 12,
        color: "var(--ink-2)",
        marginTop: 4
      }
    }, "Signed in — name stays yours: ", plurskyLocalName()))), React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        flexWrap: "wrap"
      }
    }, React.createElement("button", {
      onClick: handleSync,
      disabled: syncing,
      style: {
        flex: 1,
        background: syncMsg.startsWith("Not") ? "var(--s3)" : syncMsg ? "var(--acc)" : "var(--ink)",
        color: syncMsg.startsWith("Not") ? "var(--ink)" : syncMsg ? "var(--on-acc)" : "var(--paper)",
        border: "none",
        minHeight: 44,
        borderRadius: "var(--rad-sm)",
        padding: "10px 14px",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.2,
        fontWeight: 600,
        transition: "background 0.3s"
      }
    }, syncing ? "SYNCING…" : syncMsg || `↑ PUSH ${savedInLineup(state.saved).length} SETS TO CLOUD`), React.createElement("button", {
      onClick: handleSignOut,
      style: {
        background: "transparent",
        border: "1px solid var(--line-2)",
        borderRadius: "var(--rad-sm)",
        minHeight: 44,
        padding: "10px 14px",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.2,
        color: "var(--ink-2)"
      }
    }, "SIGN OUT")), React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--ink-2)",
        lineHeight: 1.45,
        marginTop: 8
      }
    }, "Signing out puts your saves and Memories on this device away until you sign in again."), _unlinkedCount() > 0 && React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--ink)",
        lineHeight: 1.45,
        marginTop: 10
      }
    }, _unlinkedCount() === 1 ? "1 Memory" : `${_unlinkedCount()} Memories`, " on this device came from a deleted account, so this account does not back ", _unlinkedCount() === 1 ? "it" : "them", " up.", React.createElement("button", {
      onClick: async () => {
        sbKeepUnlinked();
        setSyncMsg("");
        await sbPushMoments();
        setSyncMsg("Added ✓");
        setTimeout(() => setSyncMsg(""), 2500);
      },
      style: {
        display: "block",
        marginTop: 6,
        minHeight: 44,
        padding: "0 14px",
        borderRadius: "var(--rad-sm)",
        cursor: "pointer",
        background: "transparent",
        border: "1px solid var(--line-2)",
        color: "var(--ink)",
        fontSize: 12
      }
    }, "Add to this account")), React.createElement("div", {
      style: {
        marginTop: 10,
        paddingTop: 12,
        borderTop: "1px solid var(--line)"
      }
    }, deletePhase === "idle" && React.createElement("button", {
      onClick: () => {
        setDeletePhase("confirming");
        setDeleteErr("");
      },
      className: "hit",
      style: {
        background: "transparent",
        border: "none",
        padding: "4px 0",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.2,
        color: "var(--ink-2)",
        textDecoration: "underline"
      }
    }, "DELETE ACCOUNT"), deletePhase !== "idle" && React.createElement("div", {
      style: {
        padding: "10px 12px",
        background: "rgba(var(--signal-rgb),0.08)",
        border: "1px solid rgba(var(--signal-rgb),0.35)",
        borderRadius: "var(--rad-sm)"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--ember-ink)",
        marginBottom: 4
      }
    }, "DELETE ACCOUNT?"), React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--ink)",
        lineHeight: 1.45,
        marginBottom: 10
      }
    }, "Permanently removes your saved sets, sets you watched, notes, pins, past festivals and sign-in. Photos and videos in Memories stay on this device only. This can't be undone."), React.createElement("div", {
      style: {
        display: "flex",
        gap: 8
      }
    }, React.createElement("button", {
      onClick: handleDelete,
      disabled: deletePhase === "working",
      style: {
        flex: 1,
        background: "var(--ember)",
        color: "var(--on-ember)",
        border: "none",
        borderRadius: "var(--rad-sm)",
        minHeight: 44,
        padding: "9px 12px",
        cursor: deletePhase === "working" ? "default" : "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.2,
        fontWeight: 700
      }
    }, deletePhase === "working" ? "DELETING…" : "YES, DELETE EVERYTHING"), React.createElement("button", {
      onClick: () => {
        setDeletePhase("idle");
        setDeleteErr("");
      },
      disabled: deletePhase === "working",
      style: {
        background: "transparent",
        border: "1px solid var(--line-2)",
        borderRadius: "var(--rad-sm)",
        minHeight: 44,
        padding: "9px 14px",
        cursor: deletePhase === "working" ? "default" : "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.2,
        color: "var(--ink-2)"
      }
    }, "CANCEL")), deleteErr && React.createElement("div", {
      style: {
        fontSize: 11,
        color: "var(--alert)",
        marginTop: 6
      }
    }, deleteErr))));
  })(), configured && !sbUser && React.createElement(React.Fragment, null, React.createElement("button", {
    onClick: handleApple,
    disabled: appleBusy,
    style: {
      width: "100%",
      marginBottom: appleErr ? 6 : 0,
      background: appleBusy ? "var(--paper-3)" : "var(--paper)",
      color: "var(--ink)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      minHeight: 44,
      padding: "11px 14px",
      cursor: appleBusy ? "default" : "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      fontFamily: "Geist, sans-serif",
      fontSize: 14,
      fontWeight: 500
    }
  }, appleBusy ? React.createElement("span", {
    style: {
      width: 14,
      height: 14,
      borderRadius: "var(--rad-md)",
      border: "2px solid rgba(var(--ink-rgb),0.35)",
      borderTopColor: "var(--ink)",
      animation: "spin 0.8s linear infinite",
      display: "inline-block"
    }
  }) : React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 814 1000",
    fill: "var(--ink)"
  }, React.createElement("path", {
    d: "M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-57.8-155.5-127.4C46 790.7 0 663.1 0 541.8c0-207.5 133.4-317.1 264.5-317.1 70.4 0 128.9 45.5 173 45.5 42.9 0 109.9-48.1 190.5-48.1C500.1 222.2 620.9 240.3 788.1 340.9zM530.4 220.5c-20.1-29.7-47.1-66.8-97.3-66.8-12.1 0-24.2 2.3-35.7 5.1-7.1 1.8-14.1 3.9-21.3 3.9-1.9 0-3.8-.1-5.7-.3 11.4-57.7 56.4-143.4 122.3-180.5 27.9-15.7 59-26.2 91.9-26.2 2.9 0 5.8.1 8.7.3-1 56.1-23.8 117.3-63 164.5z"
  })), appleBusy ? "Signing in…" : "Sign in with Apple"), appleErr && React.createElement("div", {
    style: {
      background: "rgba(var(--alert-rgb),0.10)",
      border: "1px solid rgba(var(--alert-rgb),0.45)",
      borderRadius: "var(--rad-sm)",
      padding: "10px 12px",
      marginTop: 10,
      fontSize: 12,
      color: "var(--alert)",
      lineHeight: 1.45
    }
  }, React.createElement("div", {
    style: {
      marginBottom: 6,
      fontWeight: 600
    }
  }, "Couldn't sign in with Apple"), React.createElement("div", {
    style: {
      marginBottom: 8,
      opacity: 0.85,
      fontSize: 11,
      wordBreak: "break-word"
    }
  }, appleErr), React.createElement("button", {
    onClick: handleApple,
    className: "mono hit",
    style: {
      background: "var(--ink)",
      color: "var(--paper)",
      border: "none",
      borderRadius: 999,
      padding: "5px 11px",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "TRY AGAIN"))), React.createElement("div", {
    style: {
      marginTop: 14,
      paddingTop: 12,
      borderTop: "1px solid var(--line)"
    }
  }, React.createElement("button", {
    "data-account-export": "1",
    className: "hit",
    disabled: exporting,
    onClick: async () => {
      setExporting(true);
      try {
        await sbExportUserData();
      } catch {} finally {
        setExporting(false);
      }
    },
    style: {
      background: "transparent",
      border: "none",
      padding: "4px 0",
      cursor: exporting ? "default" : "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      textDecoration: "underline"
    }
  }, exporting ? "PREPARING…" : "↓ EXPORT MY DATA"), React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--ink-3)",
      lineHeight: 1.45,
      marginTop: 2
    }
  }, "A file with your saved and attended sets, moments, notes and settings. Photos stay on this phone."))));
}
var PRESENCE_COLORS = ["#FFD60A", "#30D158", "#64D2FF", "#B79CFF", "#FF6FB5", "#FF9F0A"];
function _crewFid() {
  return typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id || null;
}
function _presChannelName() {
  var code = sbCrewSendCode(),
    fid = _crewFid();
  return code && fid ? `crew-${code}:${fid}` : null;
}
function _presColor(id) {
  if (!id) return PRESENCE_COLORS[0];
  var h = 0;
  for (var i = 0; i < id.length; i++) h = h * 31 + id.charCodeAt(i) >>> 0;
  return PRESENCE_COLORS[h % PRESENCE_COLORS.length];
}
function _myPresId() {
  var id;
  try {
    id = localStorage.getItem("plursky_pid");
  } catch {}
  if (!id) {
    id = "p_" + Math.random().toString(36).slice(2, 10);
    try {
      localStorage.setItem("plursky_pid", id);
    } catch {}
  }
  return id;
}
var _presCh = null;
var _presChName = null;
var _presCbs = new Set();
var _presSnap = {};
var _presMyId = null;
var _myLoc = null;
var _myRally = null;
var _activeRally = null;
var _rallyCbs = new Set();
var _PRES_STALE_MS = 90000;
function _presPrune() {
  var now = Date.now();
  var changed = false;
  for (var [id, e] of Object.entries(_presSnap)) {
    if (id !== _presMyId && now - (e.ts || 0) > _PRES_STALE_MS) {
      delete _presSnap[id];
      changed = true;
    }
  }
  return changed;
}
function _presNotify() {
  _presPrune();
  var s = {
    ..._presSnap
  };
  _presCbs.forEach(fn => {
    try {
      fn(s);
    } catch {}
  });
}
function _crewLocPayload(l) {
  return {
    pid: l.pid,
    name: l.name,
    fid: l.fid || null,
    stageId: l.stageId || null,
    color: l.color,
    dm: /^d_[0-9a-f]{32}$/.test(l.dm || "") ? l.dm : undefined,
    ts: l.ts || Date.now()
  };
}
function _broadcastMyLoc() {
  if (!_presCh || !_myLoc || !_presenceGuard()) return;
  try {
    _presCh.send({
      type: "broadcast",
      event: "loc",
      payload: _crewLocPayload({
        ..._myLoc,
        ts: Date.now()
      })
    });
  } catch {}
}
function sbPresenceJoin({
  name,
  stageId
}) {
  var chName = _presChannelName();
  if (!_sb || !chName) return;
  _presMyId = _myPresId();
  var color = _presColor(_presMyId);
  if (_presCh) {
    if (_presChName !== chName) {
      try {
        _presCh.send({
          type: "broadcast",
          event: "loc-bye",
          payload: {
            pid: _presMyId
          }
        });
      } catch {}
    }
    _sb.removeChannel(_presCh);
    _presCh = null;
  }
  _presChName = chName;
  _myLoc = {
    pid: _presMyId,
    name,
    fid: _crewFid(),
    stageId,
    color,
    dm: _dmShown,
    ts: Date.now()
  };
  sbDMReady();
  _syncStageHeadcount();
  _armShareExpiry();
  _presCh = _sb.channel(chName, {
    config: {
      broadcast: {
        self: false
      }
    }
  });
  _presCh.on("broadcast", {
    event: "loc"
  }, ({
    payload
  }) => {
    if (!payload?.pid || payload.pid === _presMyId || payload.fid !== _crewFid()) return;
    _dmSeen(payload.pid, payload.dm);
    _presSnap[payload.pid] = _crewLocPayload(payload);
    _presNotify();
  }).on("broadcast", {
    event: "loc-req"
  }, () => {
    _broadcastMyLoc();
    _broadcastMyRally();
  }).on("broadcast", {
    event: "loc-bye"
  }, ({
    payload
  }) => {
    if (payload?.pid && _presSnap[payload.pid]) {
      delete _presSnap[payload.pid];
      _presNotify();
    }
  }).on("broadcast", {
    event: "rally"
  }, ({
    payload
  }) => {
    if (!payload?.rallyId || payload.fromPid === _presMyId) return;
    var r = _rallyPayload(payload);
    if (!r || r.fid !== _crewFid()) return;
    _activeRally = r;
    _rallyNotify();
  }).on("broadcast", {
    event: "rally-clear"
  }, ({
    payload
  }) => {
    if (_activeRally && _activeRally.fromPid === payload?.fromPid) {
      _activeRally = null;
      _rallyNotify();
    }
  }).subscribe(async status => {
    if (status === "SUBSCRIBED") {
      _presSnap[_presMyId] = {
        ..._myLoc,
        ts: Date.now()
      };
      _broadcastMyLoc();
      try {
        _presCh.send({
          type: "broadcast",
          event: "loc-req",
          payload: {
            pid: _presMyId
          }
        });
      } catch {}
      _presNotify();
      _startPresenceHeartbeat();
    }
  });
}
async function sbPresenceUpdate(arg) {
  if (!_presCh || !_myLoc) return;
  var patch = typeof arg === "string" ? {
    stageId: arg
  } : arg && Object.prototype.hasOwnProperty.call(arg, "stageId") ? {
    stageId: arg.stageId || null
  } : {
    stageId: _myLoc.stageId
  };
  _myLoc = {
    ..._myLoc,
    ...patch,
    ts: Date.now()
  };
  _syncStageHeadcount();
  _presSnap[_presMyId] = {
    ..._myLoc
  };
  _broadcastMyLoc();
  _presNotify();
}
var _heartbeatId = null,
  _heartbeatGen = 0;
var PRES_HEARTBEAT_MS = 20000,
  PRES_HEARTBEAT_SAVER_MS = 60000;
function _presHeartbeatMs() {
  return typeof plurskyNetSaver === "function" && plurskyNetSaver() ? PRES_HEARTBEAT_SAVER_MS : PRES_HEARTBEAT_MS;
}
function _startPresenceHeartbeat() {
  _stopPresenceHeartbeat();
  var gen = _heartbeatGen;
  var beat = () => {
    _heartbeatId = null;
    _broadcastMyLoc();
    _broadcastMyRally();
    _presNotify();
    if (gen === _heartbeatGen) _heartbeatId = setTimeout(beat, _presHeartbeatMs());
  };
  _heartbeatId = setTimeout(beat, _presHeartbeatMs());
}
function _stopPresenceHeartbeat() {
  _heartbeatGen++;
  if (_heartbeatId) {
    clearTimeout(_heartbeatId);
    _heartbeatId = null;
  }
}
function sbPresenceRefresh() {
  if (!_myLoc) return false;
  sbPresenceJoin({
    name: _myLoc.name,
    stageId: _myLoc.stageId
  });
  return true;
}
var _shareExpiryId = null;
function _shareEnd() {
  try {
    var s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
    if (s && s.active) localStorage.setItem("plursky_share_state", JSON.stringify({
      ...s,
      active: false
    }));
  } catch {}
  sbPresenceLeave();
}
function _presenceGuard() {
  if (_crewShareActive()) return true;
  _shareEnd();
  return false;
}
function _armShareExpiry() {
  if (_shareExpiryId) {
    clearTimeout(_shareExpiryId);
    _shareExpiryId = null;
  }
  var exp = null;
  try {
    exp = (JSON.parse(localStorage.getItem("plursky_share_state") || "null") || {}).expiresAt || null;
  } catch {}
  if (!exp) return;
  _shareExpiryId = setTimeout(() => {
    _shareExpiryId = null;
    _presenceGuard();
  }, Math.min(Math.max(0, exp - Date.now()) + 50, 2147483000));
}
function sbPresenceLeave() {
  _stopPresenceHeartbeat();
  if (_shareExpiryId) {
    clearTimeout(_shareExpiryId);
    _shareExpiryId = null;
  }
  if (_presCh && _sb) {
    sbClearRally();
    try {
      _presCh.send({
        type: "broadcast",
        event: "loc-bye",
        payload: {
          pid: _presMyId
        }
      });
    } catch {}
    _sb.removeChannel(_presCh);
    _presCh = null;
  }
  _presSnap = {};
  _myLoc = null;
  leaveStagePresence();
  _myRally = null;
  _activeRally = null;
  _presMyId = null;
  _presNotify();
}
function sbOnPresenceChange(cb) {
  _presCbs.add(cb);
  return () => _presCbs.delete(cb);
}
function _broadcastMyRally() {
  if (!_presCh || !_myRally || !_presenceGuard()) return;
  var p = _rallyPayload({
    ..._myRally,
    ts: Date.now()
  });
  if (!p) return;
  try {
    _presCh.send({
      type: "broadcast",
      event: "rally",
      payload: p
    });
  } catch {}
}
function _rallyPayload(r) {
  if (!r || !r.rallyId || !r.stageId) return null;
  return {
    rallyId: String(r.rallyId),
    fid: r.fid || null,
    label: String(r.label || "").slice(0, 60),
    stageId: String(r.stageId),
    fromPid: r.fromPid || null,
    fromName: r.fromName || "Someone",
    ts: r.ts || Date.now()
  };
}
function _rallyNotify() {
  var r = _activeRally;
  _rallyCbs.forEach(fn => {
    try {
      fn(r);
    } catch {}
  });
}
function sbBroadcastRally({
  label,
  stageId
}) {
  if (!_presCh || !stageId) return false;
  _myRally = {
    rallyId: (_presMyId || "me") + "_" + Date.now(),
    fid: _crewFid(),
    label,
    stageId,
    fromPid: _presMyId,
    fromName: _myLoc && _myLoc.name || "Someone"
  };
  _broadcastMyRally();
  return true;
}
function sbClearRally() {
  if (!_myRally) return;
  _myRally = null;
  if (_presCh) {
    try {
      _presCh.send({
        type: "broadcast",
        event: "rally-clear",
        payload: {
          fromPid: _presMyId
        }
      });
    } catch {}
  }
}
function sbOnRally(cb) {
  _rallyCbs.add(cb);
  return () => _rallyCbs.delete(cb);
}
function sbGetMyPresId() {
  return _presMyId || _myPresId();
}
function sbGetPresSnap() {
  return {
    ..._presSnap
  };
}
function plurskyLocalName() {
  try {
    return localStorage.getItem("plursky_display_name") || localStorage.getItem("user_name") || "";
  } catch {
    return "";
  }
}
function plurskySetLocalName(value) {
  var name = String(value || "").trim();
  if (!name) return "";
  try {
    localStorage.setItem("plursky_display_name", name);
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky:display-name", {
      detail: name
    }));
  } catch {}
  return name;
}
function plurskyQuickNameDue() {
  try {
    return !plurskyLocalName() && localStorage.getItem("plursky_display_name") === null;
  } catch {
    return false;
  }
}
function plurskySkipQuickName() {
  try {
    if (localStorage.getItem("plursky_display_name") === null) localStorage.setItem("plursky_display_name", "");
  } catch {}
}
function plurskyClaimProviderName(fullName) {
  var current = plurskyLocalName();
  if (current) return current;
  var first = String(fullName || "").trim().split(/\s+/)[0] || "";
  return first ? plurskySetLocalName(first) : "";
}
function plurskyNameStaysYours(accountName) {
  var local = plurskyLocalName();
  var acct = String(accountName || "").trim();
  if (!local || !acct) return false;
  var first = acct.split(/\s+/)[0].toLowerCase();
  return local.trim().toLowerCase() !== first && local.trim().toLowerCase() !== acct.toLowerCase();
}
function FriendsCard({
  state,
  setState
}) {
  var configured = !!(SUPABASE_URL && SUPABASE_ANON);
  var [sharing, setSharing] = React.useState(false);
  var [myName, setMyName] = React.useState(plurskyLocalName);
  var [stageId, setStageId] = React.useState(() => STAGES?.[0]?.id || "");
  var [editName, setEditName] = React.useState(false);
  var [nameInput, setNameInput] = React.useState("");
  var [snap, setSnap] = React.useState(() => sbGetPresSnap());
  React.useEffect(() => sbOnPresenceChange(setSnap), []);
  React.useEffect(() => {
    var onName = e => {
      if (e.detail) setMyName(e.detail);
    };
    window.addEventListener("plursky:display-name", onName);
    return () => window.removeEventListener("plursky:display-name", onName);
  }, []);
  React.useEffect(() => {
    if (!myName && state.spotifyConnected) {
      ensureSpotifyProfile().then(p => {
        var first = p?.name?.split(/\s+/)[0] || "";
        if (first && !localStorage.getItem("plursky_display_name")) setMyName(first);
      });
    }
  }, [state.spotifyConnected]);
  var myId = sbGetMyPresId();
  var friends = Object.entries(snap).filter(([id]) => id !== myId).map(([id, e]) => ({
    id,
    ...e
  }));
  var saveName = val => {
    var v = val.trim().slice(0, 20);
    if (!v) return;
    setMyName(v);
    plurskySetLocalName(v);
    setEditName(false);
    setNameInput("");
  };
  var handleToggle = () => {
    if (!sharing) {
      if (!myName) {
        setEditName(true);
        return;
      }
      sbPresenceJoin({
        name: myName,
        stageId
      });
      setSharing(true);
    } else {
      sbPresenceLeave();
      setSharing(false);
    }
  };
  var handleStage = id => {
    setStageId(id);
    if (sharing) sbPresenceUpdate(id);
  };
  if (!configured) {
    var demo = [{
      id: "r",
      name: "Remi",
      color: "#e85d2e",
      stageId: "bionic",
      ts: Date.now() - 60000
    }, {
      id: "j",
      name: "Juno",
      color: "#7b3d9a",
      stageId: "quantum",
      ts: Date.now() - 120000
    }, {
      id: "k",
      name: "Kai",
      color: "#f59a36",
      stageId: "stereo",
      ts: Date.now() - 240000
    }, {
      id: "s",
      name: "Sage",
      color: "#6f8fb8",
      stageId: "circuit",
      ts: Date.now() - 30000
    }];
    return React.createElement(React.Fragment, null, React.createElement(_FriendsHeader, {
      count: 4,
      live: false
    }), React.createElement(_FriendRows, {
      friends: demo,
      state: state,
      setState: setState
    }));
  }
  return React.createElement(React.Fragment, null, React.createElement(_FriendsHeader, {
    count: friends.length,
    live: sharing
  }), React.createElement("div", {
    style: {
      padding: "14px 16px",
      borderRadius: "var(--rad-md)",
      marginBottom: 8,
      background: sharing ? "var(--ink)" : "var(--paper)",
      border: `1px solid ${sharing ? "transparent" : "var(--line)"}`,
      color: sharing ? "var(--paper)" : "var(--ink)",
      transition: "background .2s"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("div", {
    style: {
      width: 38,
      height: 38,
      borderRadius: 38,
      flexShrink: 0,
      background: sharing ? _presColor(_presMyId || "x") : "var(--paper-2)",
      border: sharing ? "none" : "1px solid var(--line-2)",
      color: sharing ? "rgb(var(--shade-rgb))" : "var(--ink-2)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 16,
      fontWeight: 650,
      position: "relative"
    }
  }, myName ? myName[0].toUpperCase() : "?", sharing && React.createElement("div", {
    style: {
      position: "absolute",
      bottom: -1,
      right: -1,
      width: 11,
      height: 11,
      borderRadius: 11,
      background: "var(--live)",
      border: "2px solid var(--ink)"
    }
  })), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, myName || "You"), React.createElement("div", {
    className: sharing ? "duo-body-s" : "duo-body-s duo-ink2",
    style: {
      marginTop: 2,
      fontWeight: 400
    }
  }, sharing ? (STAGES?.find(s => s.id === stageId)?.name || stageId) + " · live" : myName ? "You · tap Go live to share" : "Add a name, then go live to share")), React.createElement("button", {
    onClick: handleToggle,
    className: "duo-btn",
    style: {
      background: sharing ? "var(--s3)" : "var(--acc)",
      color: sharing ? "var(--ink)" : "var(--on-acc)",
      minHeight: 40,
      padding: "0 14px",
      fontSize: 14,
      flexShrink: 0
    }
  }, sharing ? "Stop" : myName ? "Go live" : "Set name")), !sharing && editName && React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      marginTop: 10
    }
  }, React.createElement("input", {
    type: "text",
    value: nameInput,
    onChange: e => setNameInput(e.target.value),
    onKeyDown: e => e.key === "Enter" && saveName(nameInput),
    placeholder: "First name…",
    autoFocus: true,
    maxLength: 20,
    style: {
      flex: 1,
      background: "var(--s3)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      padding: "0 12px",
      minHeight: 44,
      fontFamily: "var(--f-ui)",
      fontSize: 16,
      color: "var(--ink)",
      outline: "none"
    }
  }), React.createElement("button", {
    onClick: () => saveName(nameInput),
    className: "duo-btn",
    style: {
      background: nameInput.trim() ? "var(--acc)" : "var(--s3)",
      color: nameInput.trim() ? "var(--on-acc)" : "var(--ink-2)",
      minHeight: 44,
      padding: "0 16px",
      cursor: nameInput.trim() ? "pointer" : "default"
    }
  }, "OK")), sharing && React.createElement("div", {
    style: {
      marginTop: 10
    }
  }, React.createElement("div", {
    className: "duo-label",
    style: {
      marginBottom: 6
    }
  }, "Current stage"), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 5
    }
  }, STAGES?.map(s => React.createElement("button", {
    key: s.id,
    onClick: () => handleStage(s.id),
    "aria-pressed": stageId === s.id,
    style: {
      background: stageId === s.id ? "var(--acc)" : "var(--s3)",
      color: stageId === s.id ? "var(--on-acc)" : "var(--ink-2)",
      border: "none",
      borderRadius: 999,
      padding: "0 12px",
      minHeight: 36,
      cursor: "pointer",
      fontFamily: "var(--f-ui)",
      fontSize: 13,
      fontWeight: 600,
      transition: "all .12s"
    }
  }, s.name))))), friends.length > 0 ? React.createElement(_FriendRows, {
    friends: friends,
    state: state,
    setState: setState
  }) : React.createElement("div", {
    style: {
      padding: "13px 14px",
      borderRadius: "var(--rad-md)",
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none"
    }
  }, React.createElement("div", {
    className: "duo-headline",
    style: {
      fontSize: 15
    }
  }, "No friends online yet"), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 2,
      fontWeight: 400
    }
  }, "Share Plursky with your crew — anyone who taps Go live shows up here instantly.")));
}
function _FriendsHeader({
  count,
  live
}) {
  return React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 10
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Friends at ", window.FESTIVAL_CONFIG?.brand || "the festival"), live && count > 0 && React.createElement(DuoLive, null, count, " live"));
}
function _FriendRows({
  friends,
  state,
  setState
}) {
  return React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, friends.map(f => {
    var stage = STAGES?.find(s => s.id === f.stageId);
    var minsAgo = f.ts ? Math.floor((Date.now() - f.ts) / 60000) : null;
    var age = minsAgo == null ? "Live" : minsAgo < 1 ? "Just now" : `${minsAgo}m ago`;
    return React.createElement("div", {
      key: f.id,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "12px 14px",
        background: "var(--paper)",
        border: "1px solid var(--line)",
        borderRadius: 12
      }
    }, React.createElement("div", {
      style: {
        width: 38,
        height: 38,
        borderRadius: 38,
        background: f.color || "var(--paper-3)",
        color: "var(--ink)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Instrument Serif, serif",
        fontSize: 18,
        position: "relative",
        flexShrink: 0
      }
    }, (f.name || "?")[0].toUpperCase(), React.createElement("div", {
      style: {
        position: "absolute",
        bottom: -1,
        right: -1,
        width: 11,
        height: 11,
        borderRadius: 11,
        background: "var(--success)",
        border: "2px solid var(--paper)"
      }
    })), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 17,
        lineHeight: 1
      }
    }, f.name || "Friend"), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--muted)",
        marginTop: 3,
        textTransform: "uppercase"
      }
    }, stage?.name || f.stageId || "Unknown", " · ", age)), React.createElement("button", {
      onClick: () => setState({
        ...state,
        tab: "map"
      }),
      className: "hit",
      style: {
        background: "transparent",
        border: "1px solid var(--line-2)",
        borderRadius: 999,
        padding: "6px 10px",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--ink)"
      }
    }, "LOCATE"));
  }));
}
var _groupChannels = new Map();
function sbGetOrCreateGroupCode() {
  try {
    var code = localStorage.getItem("plursky_group_code");
    if (!code) {
      code = Math.random().toString(36).slice(2, 8).toUpperCase();
      localStorage.setItem("plursky_group_code", code);
    }
    return code;
  } catch {
    return "PLURSK";
  }
}
function sbGroupJoin(code, {
  pid,
  name,
  artistIds
}, onChange) {
  if (!_sb) return () => {};
  sbGroupLeave(code);
  var members = new Map();
  var entry = {
    ch: null,
    members,
    myState: {
      pid,
      name,
      artistIds
    },
    hb: null
  };
  var ch = _sb.channel(`group-${code}`);
  entry.ch = ch;
  var sendState = () => {
    if (_groupChannels.get(code) !== entry) return;
    try {
      ch.send({
        type: "broadcast",
        event: "lineup",
        payload: entry.myState
      });
    } catch {}
  };
  ch.on("broadcast", {
    event: "lineup"
  }, ({
    payload
  }) => {
    if (!payload || !payload.pid || payload.pid === entry.myState.pid) return;
    var isNew = !members.has(payload.pid);
    members.set(payload.pid, {
      name: payload.name,
      artistIds: payload.artistIds || [],
      ts: Date.now()
    });
    onChange?.(new Map(members));
    if (isNew) {
      sendState();
      setTimeout(sendState, 1500);
    }
  }).on("broadcast", {
    event: "left"
  }, ({
    payload
  }) => {
    if (payload?.pid && members.delete(payload.pid)) onChange?.(new Map(members));
  }).subscribe(status => {
    if (status !== "SUBSCRIBED" || _groupChannels.get(code) !== entry) return;
    sendState();
    setTimeout(sendState, 800);
    setTimeout(sendState, 2500);
    if (entry.hb) clearInterval(entry.hb);
    entry.hb = setInterval(sendState, 25000);
  });
  _groupChannels.set(code, entry);
  return () => sbGroupLeave(code);
}
function sbGroupLeave(code) {
  var entry = _groupChannels.get(code);
  if (!entry) return;
  if (entry.hb) clearInterval(entry.hb);
  _groupChannels.delete(code);
  try {
    entry.ch.send({
      type: "broadcast",
      event: "left",
      payload: {
        pid: entry.myState.pid
      }
    });
  } catch {}
  try {
    _sb.removeChannel(entry.ch);
  } catch {}
}
var _CREW_JOINED_KEY = "plursky_crew_joined_v1";
var _CREW_LEFT_KEY = "plursky_crew_left_v1";
function sbCrewSendCode() {
  try {
    var code = localStorage.getItem("plursky_group_code") || "";
    return code && code !== localStorage.getItem(_CREW_LEFT_KEY) ? code : "";
  } catch {
    return "";
  }
}
var _crewSubs = new Set();
var _crewMembers = new Map();
function sbCrewJoined() {
  try {
    return _sb && localStorage.getItem(_CREW_JOINED_KEY) || null;
  } catch {
    return null;
  }
}
function sbCrewMembers() {
  return _crewMembers;
}
function sbOnCrewChange(cb) {
  _crewSubs.add(cb);
  return () => {
    _crewSubs.delete(cb);
  };
}
function _setCrewMembers(m) {
  _crewMembers = m;
  for (var cb of _crewSubs) {
    try {
      cb(m);
    } catch {}
  }
}
function sbCrewJoin(code, me) {
  var was = sbCrewJoined();
  if (was && was !== code) {
    _withdrawBeacons(was);
    sbGroupLeave(was);
  }
  try {
    localStorage.setItem(_CREW_JOINED_KEY, code);
    localStorage.removeItem(_CREW_LEFT_KEY);
  } catch {}
  _setCrewMembers(new Map());
  sbGroupJoin(code, me, _setCrewMembers);
}
function sbCrewLeave() {
  var code = sbCrewJoined();
  try {
    localStorage.removeItem(_CREW_JOINED_KEY);
  } catch {}
  if (code) {
    _withdrawBeacons(code);
    sbGroupLeave(code);
    try {
      localStorage.setItem(_CREW_LEFT_KEY, code);
    } catch {}
  }
  _shareEnd();
  _setCrewMembers(new Map());
}
function useCrewMembership(saved) {
  var picks = savedInLineup(saved),
    key = picks.join(",");
  React.useEffect(() => {
    var code = sbCrewJoined();
    if (!code) return;
    var me = {
      pid: sbGetMyPresId(),
      name: plurskyLocalName() || "Me",
      artistIds: picks
    };
    if (_groupChannels.has(code)) sbGroupUpdate(code, me);else sbGroupJoin(code, me, _setCrewMembers);
  }, [key]);
}
function sbGroupUpdate(code, payload) {
  var entry = _groupChannels.get(code);
  if (!entry) return;
  entry.myState = payload;
  try {
    entry.ch.send({
      type: "broadcast",
      event: "lineup",
      payload
    });
  } catch {}
}
function useCrewMembers() {
  var [members, setMembers] = React.useState(sbCrewMembers);
  React.useEffect(() => {
    setMembers(sbCrewMembers());
    return sbOnCrewChange(setMembers);
  }, []);
  return members;
}
function crewSavedLine(members, artistId) {
  var mine = sbGetMyPresId(),
    who = [];
  for (var [pid, m] of members || []) if (pid !== mine && Array.isArray(m.artistIds) && m.artistIds.includes(artistId)) who.push(String(m.name || "Friend").trim().slice(0, 20) || "Friend");
  if (!who.length) return "";
  var names = who.length > 2 ? `${who[0]}, ${who[1]} and ${who.length - 2} more` : who.join(" and ");
  return `${names} saved this`;
}
async function sbCrewFetchMessages(code, limit = 50, orNull) {
  if (!_sb || !code) return orNull ? null : [];
  var {
    data,
    error
  } = await _sb.rpc("crew_thread", {
    p_code: code,
    p_limit: limit
  });
  if (error) return orNull ? null : [];
  return (data || []).slice().reverse();
}
var OUTBOX_KEY = "plursky_outbox_v1";
function sbOutboxList() {
  try {
    return JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]");
  } catch {
    return [];
  }
}
function sbOutboxAdd(entry) {
  var e = {
    id: _outId(),
    ts: Date.now(),
    attempts: 0,
    ...entry
  };
  _outKept.push(e);
  if (_outStore()) return true;
  _outKept = _outKept.filter(x => x !== e);
  return false;
}
var _outKept = [];
function _outStore() {
  var list = [...sbOutboxList(), ..._outKept.map(e => e.key ? {
    ...e,
    key: _dmKeyOf(e.key)
  } : e)];
  if (!_withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))) || sbOutboxList().length < list.length) return false;
  _outKept = [];
  return true;
}
var _outId = () => Date.now() + "_" + Math.random().toString(36).slice(2, 8);
function sbOutboxRemove(id) {
  _outKept = _outKept.filter(e => e.id !== id);
  var list = sbOutboxList().filter(e => e.id !== id);
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
  } catch {}
}
function sbOutboxBumpAttempts(id) {
  var list = sbOutboxList();
  var e = list.find(x => x.id === id);
  if (e) {
    e.attempts = (e.attempts || 0) + 1;
  }
  try {
    localStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
  } catch {}
}
function _wholeText(t) {
  return (t || "").replace(/[\ud800-\udbff]$/, "").trim();
}
function _msgText(t) {
  return _wholeText((t || "").trim().slice(0, 500));
}
async function _sbCrewInsertRaw(code, pid, name, body) {
  if (!_sb) return {
    error: "no_supabase"
  };
  try {
    var {
      error
    } = await _sb.from("crew_messages").insert({
      crew_code: code,
      sender_pid: pid,
      sender_name: _wholeText(name) || "Friend",
      body: _wholeText(body)
    });
    return {
      error: error?.message || null,
      refused: /^(22|23|42|PGRST102)/.test(error?.code || "")
    };
  } catch (e) {
    return {
      error: e?.message || "network"
    };
  }
}
var _outboxDraining = false;
async function sbOutboxDrain() {
  if (_outboxDraining) return;
  if (_dmOld().length) sbDMReady();
  _outboxDraining = true;
  try {
    for (var talk of new Set(_outAll().map(_outTalk))) await Promise.race([_outLine(talk), new Promise(r => setTimeout(r, _OUT_PATIENCE_MS))]);
  } finally {
    _outboxDraining = false;
  }
}
var _OUT_PATIENCE_MS = 8000;
var _outLines = new Map();
var _outAsked = new Map();
var _outTalk = e => e.type === "dm" ? sbDMRoomCode(e.pid, e.presId) : e.code;
var _outAll = () => [...sbOutboxList(), ..._outKept].filter(e => e.type === "crew_msg" || e.type === "dm");
function _outLine(talk) {
  if (!_outLines.has(talk)) _outLines.set(talk, _outRun(talk));
  return _outLines.get(talk);
}
async function _outRun(talk) {
  await null;
  try {
    var tried = new Set();
    for (var e; !_leaving && (e = _outAll().find(x => _outTalk(x) === talk && !tried.has(x.id)));) {
      tried.add(e.id);
      if (!(await _outSend(e))) return;
    }
  } finally {
    _outLines.delete(talk);
  }
}
async function _outSend(e) {
  var dm = e.type === "dm" ? e : _dmWaiting(e),
    key = dm && (dm.key || _dmSecret());
  var sent = dm ? await _dmSendAs(key, {
    p_other: dm.to,
    p_name: _wholeText(e.name),
    p_body: _wholeText(e.body),
    p_send_id: e.id
  }) : await _sbCrewInsertRaw(e.code, e.pid, e.name, e.body);
  if (sent.missing) {
    if (_dmPinOf(dm.presId)?.used) {
      sbOutboxBumpAttempts(e.id);
      return false;
    }
    sent = await _sbCrewInsertRaw(sbDMRoomCode(e.pid, dm.presId), e.pid, e.name, e.body);
  }
  var {
      error,
      refused,
      dead,
      data
    } = sent,
    asked = _outAsked.has(e.id);
  if (dead && !asked && _dmKeyOf(key) === _dmSecret()) {
    _dmRefused(_dmSecret());
    return false;
  }
  if (error && !refused) {
    sbOutboxBumpAttempts(e.id);
    return false;
  }
  sbOutboxRemove(e.id);
  if (!error) window.plurskyNoteNetQueued?.(false);
  if (asked) _outAsked.set(e.id, {
    error: error || null,
    queued: false,
    ...(data != null && {
      id: "d" + data
    })
  });else if (error) {
    window.plurskyToast?.(`Not sent: "${e.body.slice(0, 40)}"`);
    if (e.chat) window.plurskyNotSent?.(e.chat, e.id);
  }
  return !dead;
}
var _outboxInitialized = false;
function sbOutboxInit() {
  if (typeof window === "undefined" || _outboxInitialized) return;
  _outboxInitialized = true;
  setTimeout(() => {
    if (navigator.onLine) sbOutboxDrain();
  }, 800);
  window.addEventListener("online", () => sbOutboxDrain());
  setInterval(() => {
    if (navigator.onLine) sbOutboxDrain();
  }, 30000);
}
async function sbCrewSendMessage(code, pid, name, body) {
  if (!code) return {
    error: "no_code",
    queued: false
  };
  var trimmed = _msgText(body);
  if (!trimmed) return {
    error: "empty",
    queued: false
  };
  var behind = () => sbOutboxList().some(e => _outTalk(e) === code);
  if (_sb && behind()) await Promise.race([_outLine(code), new Promise(r => setTimeout(r, _OUT_PATIENCE_MS))]);
  if (!_sb || behind()) {
    if (_sb) window.plurskyNoteNetQueued?.(true);
    if (!sbOutboxAdd({
      type: "crew_msg",
      code,
      pid,
      name,
      body: trimmed
    })) return {
      error: "no_room",
      queued: false
    };
    return {
      error: null,
      queued: true
    };
  }
  var {
    error,
    refused
  } = await _sbCrewInsertRaw(code, pid, name, trimmed);
  if (refused) return {
    error,
    queued: false
  };
  if (error) {
    window.plurskyNoteNetQueued?.(true);
    if (!sbOutboxAdd({
      type: "crew_msg",
      code,
      pid,
      name,
      body: trimmed
    })) return {
      error: "no_room",
      queued: false
    };
    return {
      error: null,
      queued: true
    };
  }
  window.plurskyNoteNetQueued?.(false);
  return {
    error: null,
    queued: false
  };
}
function sbCrewSubscribeMessages(code, onMessage) {
  if (!_sb || !code) return () => {};
  var ch = _sb.channel(`crew-msgs-${code}`).on("broadcast", {
    event: "msg"
  }, ({
    payload
  }) => {
    if (!payload || payload.id == null) return;
    try {
      onMessage?.(payload);
    } catch {}
  }).subscribe();
  return () => {
    try {
      _sb.removeChannel(ch);
    } catch {}
  };
}
var _DM_KEY = "plursky_dm_secret_v1";
var _DM_OLD_KEY = "plursky_dm_old_v1";
var _DM_PINS_KEY = "plursky_dm_pins_v1";
var _DM_DEAD_KEY = "plursky_dm_dead_v1";
var _isDmSecret = v => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);
var _isDmId = v => typeof v === "string" && /^d_[0-9a-f]{32}$/.test(v);
var _dmMine = {
  secret: null,
  id: null
};
var _dmShown = null;
var _dmFull = null;
function _dmKeep(secret) {
  _dmFull = _withRoom(() => localStorage.setItem(_DM_KEY, secret)) ? null : secret;
}
function _dmSecret() {
  var s = _dmFull;
  if (s) {
    _dmKeep(s);
    if (!_dmFull) setTimeout(() => {
      sbDMReady();
      for (var t of _dmThreads) t.again();
    }, 0);
    return s;
  }
  try {
    s = localStorage.getItem(_DM_KEY);
  } catch {}
  if (_isDmSecret(s)) return s;
  s = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
  _dmKeep(s);
  return s;
}
function _dmAdopt(secret) {
  if (!_isDmSecret(secret) || secret === _dmDead() || secret === _dmSecret()) return;
  var shared = _storedKeys().some(k => k.startsWith("plursky_aside_v1")),
    was = _dmSecret();
  if (!shared && !(_dmRekey(was, secret) && _dmReplaced(was))) return;
  if (!_withRoom(() => localStorage.setItem(_DM_KEY, secret))) return;
  _dmFull = null;
  if (shared) {
    try {
      localStorage.removeItem("plursky_pid");
    } catch {}
    return _restart();
  }
  _dmMine = {
    secret: null,
    id: null
  };
  sbDMReady();
}
var _dmNext = new Map();
function _dmRekey(from, to) {
  var list = sbOutboxList();
  if (list.some(e => e.key === from) && !_withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list.map(e => e.key === from ? {
    ...e,
    key: to
  } : e))))) return false;
  _dmNext.set(from, to);
  _dmNext.delete(to);
  return true;
}
function _dmKeyOf(key) {
  while (key !== _dmSecret() && _dmNext.has(key)) key = _dmNext.get(key);
  return key;
}
async function _dmSendAs(key, args) {
  for (;;) {
    var k = _dmKeyOf(key),
      r = await _dmCall("dm_send", args, k);
    if (!r.dead || _dmKeyOf(key) === k) return r;
  }
}
function _dmWaiting(e) {
  var pid = null;
  try {
    pid = localStorage.getItem("plursky_pid");
  } catch {}
  if (!/^dm-/.test(e.code) || e.pid !== pid || _dmFull) return null;
  var all = {
      ..._dmPins(),
      ..._dmPinsNow
    },
    presId = Object.keys(all).find(k => sbDMRoomCode(e.pid, k) === e.code);
  return presId ? {
    to: all[presId].id,
    presId
  } : null;
}
function _dmDead() {
  try {
    return localStorage.getItem(_DM_DEAD_KEY);
  } catch {
    return null;
  }
}
function _dmRefused(secret) {
  if (secret !== _dmSecret() || !_withRoom(() => localStorage.setItem(_DM_DEAD_KEY, secret))) return false;
  try {
    localStorage.removeItem(_DM_KEY);
    localStorage.removeItem("plursky_pid");
  } catch {}
  _restart();
  return true;
}
function _dmOld() {
  try {
    return (JSON.parse(localStorage.getItem(_DM_OLD_KEY)) || []).filter(_isDmSecret);
  } catch {
    return [];
  }
}
function _dmReplaced(secret) {
  return _withRoom(() => localStorage.setItem(_DM_OLD_KEY, JSON.stringify([...new Set([..._dmOld(), secret])])));
}
var _dmMoving = null;
function _dmMoveOld() {
  return _dmMoving || (_dmMoving = (async () => {
    var moved = 0;
    var _loop2 = async function (old) {
        if (old !== _dmSecret()) {
          var r = await _dmCall("dm_move", {
            p_old: old
          });
          if (r.error) return {
            v: null
          };
          moved++;
        }
        var left = _dmOld().filter(s => s !== old);
        try {
          left.length ? localStorage.setItem(_DM_OLD_KEY, JSON.stringify(left)) : localStorage.removeItem(_DM_OLD_KEY);
        } catch {}
        if (_dmOld()[0] === old) return {
          v: null
        };
      },
      _ret;
    for (var old; old = _dmOld()[0];) {
      _ret = await _loop2(old);
      if (_ret) return _ret.v;
    }
    return moved;
  })().finally(() => {
    _dmMoving = null;
  }));
}
async function sbDMId() {
  var secret = _dmSecret();
  if (_dmMine.secret !== secret) {
    var h = await _sha256Hex(secret);
    _dmMine = {
      secret,
      id: "d_" + h.slice(0, 32)
    };
  }
  return _dmMine.id;
}
async function sbDMReady() {
  try {
    var moved = await _dmMoveOld(),
      id = await sbDMId();
    if (moved === null || _dmFull) return;
    _dmShown = id;
    if (_myLoc && _myLoc.dm !== id) {
      _myLoc = {
        ..._myLoc,
        dm: id
      };
      _broadcastMyLoc();
    }
    if (moved) for (var t of _dmThreads) t.again();
  } catch {}
}
function _dmPins() {
  try {
    return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(_DM_PINS_KEY)) || {}).filter(([, p]) => _isDmId(p?.id)));
  } catch {
    return {};
  }
}
var _dmPinsNow = {};
var _dmAsked = new Map();
var _dmThreads = new Set();
function _dmPinOf(presId) {
  return _dmPinsNow[presId] || _dmPins()[presId] || null;
}
function _dmPin(presId, id, {
  used,
  back
} = {}) {
  var pin = {
      id,
      ...(used ? {
        used: 1
      } : {}),
      ...(back ? {
        back: 1
      } : {})
    },
    all = _dmPins();
  _dmPinsNow[presId] = pin;
  delete all[presId];
  all[presId] = pin;
  var spare = Object.keys(all).filter(k => !all[k].used);
  for (var k of spare.slice(0, Math.max(0, spare.length - 200))) delete all[k];
  _withRoom(() => localStorage.setItem(_DM_PINS_KEY, JSON.stringify(all)));
}
function _dmReopen(presId) {
  for (var t of _dmThreads) if (t.presId === presId) t.again();
}
function _dmSeen(presId, id) {
  var pin = _dmPinOf(presId);
  if (!_isDmId(id) || id === pin?.id) return;
  if (!pin) {
    _dmPin(presId, id);
    return _dmReopen(presId);
  }
  if (Date.now() - (_dmAsked.get(presId) || 0) < 60000) return;
  _dmAsked.set(presId, Date.now());
  _dmCall("dm_open", {
    p_other: pin.id,
    p_limit: 1
  }).then(r => {
    var now = r.data?.other;
    if (_isDmId(now) && now !== pin.id) {
      _dmPin(presId, now, pin);
      _dmReopen(presId);
    }
  }).catch(() => {});
}
function _dmTo(friend) {
  if (_dmFull) return null;
  var pin = _dmPinOf(friend.presId);
  return pin ? pin.id : _isDmId(friend.dm) ? friend.dm : null;
}
async function _dmCall(fn, args, secret = _dmSecret()) {
  if (!_sb) return {
    error: "offline"
  };
  try {
    var {
      data,
      error
    } = await _sb.rpc(fn, {
      p_secret: secret,
      ...args
    });
    var dead = error?.code === "28000";
    if (dead) setTimeout(() => _dmRefused(secret), 0);
    var missing = /^(PGRST202|42883)$/.test(error?.code || "");
    return {
      data,
      error: error?.message || null,
      missing,
      dead,
      refused: !missing && /^(22|23|28|42|PGRST102)/.test(error?.code || "")
    };
  } catch (e) {
    return {
      error: e?.message || "network"
    };
  }
}
function sbDMRoomCode(idA, idB) {
  return `dm-${[idA, idB].sort().join("-")}`;
}
function sbDMThread(myPid, friend, onRows, onMessage) {
  var turn = 0,
    stop = null,
    stopOlder = null,
    timer = null,
    timerOlder = null;
  var quiet = () => {
    clearTimeout(timer);
    clearTimeout(timerOlder);
    stop?.();
    stopOlder?.();
    stop = stopOlder = null;
  };
  var begin = () => {
    quiet();
    var mine = ++turn,
      on = () => mine === turn;
    var code = sbDMRoomCode(myPid, friend.presId),
      to = _dmTo(friend);
    var later = f => {
      clearTimeout(timer);
      timer = setTimeout(f, _DM_RETRY_MS);
    };
    var done = () => !!to && !!_dmPinOf(friend.presId)?.back;
    var wrote = false,
      reading = false,
      again = false;
    var heard = new Set();
    var older = async id => {
      if (id != null) heard.add(id);
      if (reading) {
        again = true;
        return;
      }
      clearTimeout(timerOlder);
      if (!on() || done()) return;
      reading = true;
      for (;;) {
        again = false;
        var last = wrote,
          rows = await sbCrewFetchMessages(code, 100, true).catch(() => null);
        if (!on()) return;
        if (!rows) {
          timerOlder = setTimeout(older, _DM_RETRY_MS);
          break;
        }
        for (var m of rows) if (heard.delete(m.id)) onMessage(m);
        var stored = onRows(rows, "") !== false;
        if (again) continue;
        if (stored && last) {
          _dmPin(friend.presId, to, {
            used: 1,
            back: 1
          });
          stopOlder?.();
          stopOlder = null;
        }
        break;
      }
      reading = false;
    };
    if (!done()) stopOlder = sbCrewSubscribeMessages(code, m => older(m.id));
    if (!to) return older();
    var load = async id => {
      var r = await _dmCall("dm_open", {
        p_other: to,
        p_limit: 100
      });
      if (!on() || r.error) return r;
      var me = r.data.me,
        rows = (r.data.messages || []).map(m => ({
          ...m,
          id: "d" + m.id,
          sender_pid: m.sender_pid === me ? myPid : friend.presId
        }));
      var row = id && rows.find(m => m.id === id);
      if (row) onMessage(row);
      onRows(rows, "d");
      wrote = rows.some(m => m.sender_pid !== myPid);
      older();
      return r;
    };
    var reload = async id => {
      var r = await load(id);
      if (on() && r.error && !r.refused) later(reload);
    };
    var open = async () => {
      var r = await load();
      if (!on()) return;
      var pin = _dmPinOf(friend.presId);
      if (r.missing && !pin?.used) return older();
      if (r.error) {
        if (!r.refused) later(open);
        return;
      }
      if (!pin?.used) _dmPin(friend.presId, to, {
        ...pin,
        used: 1
      });
      var ch = _sb.channel(r.data.channel).on("broadcast", {
        event: "msg"
      }, ({
        payload
      }) => {
        if (on()) reload("d" + payload?.id);
      }).on("broadcast", {
        event: "moved"
      }, () => {
        if (on()) begin();
      }).subscribe(status => {
        if (status === "SUBSCRIBED" && on()) reload();
      });
      stop = () => {
        try {
          _sb.removeChannel(ch);
        } catch {}
      };
    };
    open();
  };
  var t = {
    presId: friend.presId,
    again: begin
  };
  _dmThreads.add(t);
  begin();
  return () => {
    _dmThreads.delete(t);
    turn++;
    quiet();
  };
}
var _DM_RETRY_MS = 5000;
async function sbDMSend(myPid, friend, myName, body, id = _outId()) {
  var text = _msgText(body),
    talk = sbDMRoomCode(myPid, friend.presId),
    to = _dmTo(friend);
  if (!text) return {
    error: "empty",
    queued: false
  };
  var e = {
    id,
    ts: Date.now(),
    attempts: 0,
    pid: myPid,
    name: myName,
    body: text,
    chat: friend.id,
    ...(to ? {
      type: "dm",
      key: _dmSecret(),
      to,
      presId: friend.presId
    } : {
      type: "crew_msg",
      code: talk
    })
  };
  _outAsked.set(e.id, null);
  if (!sbOutboxAdd(e)) _outKept.push(e);
  await _outLine(talk);
  var answer = _outAsked.get(e.id);
  _outAsked.delete(e.id);
  if (answer) return answer;
  window.plurskyNoteNetQueued?.(true);
  if (!_outKept.includes(e) || _outStore()) return {
    error: null,
    queued: true
  };
  sbOutboxRemove(e.id);
  return {
    error: "no_room",
    queued: false
  };
}
function sbGenerateShareToken() {
  try {
    return crypto.randomUUID().replace(/-/g, "").slice(0, 16);
  } catch {
    return Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 8);
  }
}
async function sbLiveShareStart({
  token,
  pid,
  name,
  color,
  expiresAt,
  gps,
  stageId
}) {
  if (!_sb || !token) return {
    error: "no_supabase_or_token"
  };
  var row = {
    token,
    pid,
    name: (name || "Friend").slice(0, 40),
    color: color || null,
    lat: gps?.lat ?? null,
    lng: gps?.lng ?? null,
    accuracy: gps?.accuracy ?? null,
    stage_id: stageId || null,
    expires_at: new Date(expiresAt).toISOString(),
    updated_at: new Date().toISOString()
  };
  var {
    error
  } = await _sb.from("live_shares").upsert(row, {
    onConflict: "token"
  });
  return {
    error: error?.message || null
  };
}
async function sbLiveShareUpdate(token, partial) {
  if (!_sb || !token) return {
    error: "no_supabase_or_token"
  };
  var update = {
    updated_at: new Date().toISOString()
  };
  if (partial?.gps) {
    update.lat = partial.gps.lat;
    update.lng = partial.gps.lng;
    update.accuracy = partial.gps.accuracy;
  } else if (partial && "gps" in partial) {
    update.lat = null;
    update.lng = null;
    update.accuracy = null;
  }
  if (partial && "stageId" in partial) update.stage_id = partial.stageId || null;
  if (Object.keys(update).length === 1) return {
    error: null
  };
  var {
    error
  } = await _sb.from("live_shares").update(update).eq("token", token);
  return {
    error: error?.message || null
  };
}
async function sbLiveShareStop(token) {
  if (!_sb || !token) return;
  try {
    await _sb.from("live_shares").delete().eq("token", token);
  } catch {}
}
async function sbLiveShareFetch(token) {
  if (!_sb || !token) return null;
  var {
    data,
    error
  } = await _sb.from("live_shares").select("*").eq("token", token).maybeSingle();
  if (error) return null;
  return data;
}
var BLOCKED_PIDS_KEY = "plursky_blocked_pids_v1";
function sbGetBlockedPids() {
  try {
    var arr = JSON.parse(localStorage.getItem(BLOCKED_PIDS_KEY) || "[]");
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}
function sbIsBlocked(pid) {
  return !!pid && sbGetBlockedPids().includes(pid);
}
function sbBlockPid(pid) {
  if (!pid) return;
  var cur = sbGetBlockedPids();
  if (cur.includes(pid)) return;
  cur.push(pid);
  try {
    localStorage.setItem(BLOCKED_PIDS_KEY, JSON.stringify(cur));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky-blocklist-change"));
  } catch {}
}
function sbUnblockPid(pid) {
  var next = sbGetBlockedPids().filter(p => p !== pid);
  try {
    localStorage.setItem(BLOCKED_PIDS_KEY, JSON.stringify(next));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky-blocklist-change"));
  } catch {}
}
async function sbCrewReportMessage({
  message,
  code,
  reporterPid,
  reporterName,
  reason,
  note
}) {
  if (!_sb) return {
    error: "no_supabase"
  };
  if (!message || !message.id) return {
    error: "no_message"
  };
  if (!reporterPid || reporterPid === message.sender_pid) return {
    error: "self_report"
  };
  var allowedReasons = new Set(["spam", "harassment", "sexual", "violence", "other"]);
  var safeReason = allowedReasons.has(reason) ? reason : "other";
  var body = (message.body || "").slice(0, 600);
  try {
    var {
      error
    } = await _sb.from("crew_message_reports").insert({
      message_id: message.id,
      crew_code: code,
      sender_pid: message.sender_pid,
      sender_name: message.sender_name || "Friend",
      body_snapshot: body,
      reporter_pid: reporterPid,
      reporter_name: (reporterName || "").slice(0, 80) || null,
      reason: safeReason,
      reporter_note: (note || "").trim().slice(0, 500) || null
    });
    return {
      error: error?.message || null
    };
  } catch (e) {
    return {
      error: e?.message || "network"
    };
  }
}
var POLL_RE = /^\[POLL ([a-z0-9]{6,12})\]\s+(.+?)\s+\|\|\s+(.+)$/;
var VOTE_RE = /^\[VOTE ([a-z0-9]{6,12})\]\s+(.+)$/;
function _parsePoll(body) {
  var m = POLL_RE.exec(body || "");
  if (!m) return null;
  var opts = m[3].split("||").map(s => s.trim()).filter(Boolean);
  if (opts.length < 2) return null;
  return {
    id: m[1],
    question: m[2].trim(),
    options: opts
  };
}
function _parseVote(body) {
  var m = VOTE_RE.exec(body || "");
  if (!m) return null;
  return {
    pollId: m[1],
    option: m[2].trim()
  };
}
function _newPollId() {
  return Math.random().toString(36).slice(2, 10);
}
function _formatPollBody(id, question, options) {
  return `[POLL ${id}] ${question} || ${options.join(" || ")}`;
}
function _formatVoteBody(pollId, option) {
  return `[VOTE ${pollId}] ${option}`;
}
var MEETUP_RE = /^\[MEETUP ([a-z0-9][a-z0-9-]{1,63}) ([A-Za-z0-9_-]{1,40}) (\d{12,14})\] (.+?)(?: \|\| (.+))?$/;
function _meetupText(s, max) {
  return String(s || "").replace(/\|\|/g, "|").replace(/\s+/g, " ").trim().slice(0, max);
}
function _meetupStageKnown(festivalId, stageId) {
  if (!stageId) return true;
  var ds = typeof window !== "undefined" && window._DATA_SETS ? window._DATA_SETS[festivalId] : null;
  if (!ds) return null;
  return (ds.stages || []).some(s => s.id === stageId);
}
function _formatMeetupBody(m, festivalId) {
  var name = _meetupText(m && m.name, 60),
    notes = _meetupText(m && m.notes, 200);
  var at = Math.round(Number(m && m.atTs));
  if (!festivalId || !name || !Number.isFinite(at)) return null;
  if (m.festivalId !== festivalId || _meetupStageKnown(festivalId, m.stageId) !== true) return null;
  var body = `[MEETUP ${festivalId} ${m && m.stageId || "-"} ${at}] ${name}${notes ? ` || ${notes}` : ""}`;
  return _parseMeetup(body) ? body : null;
}
function _parseMeetup(body) {
  var m = MEETUP_RE.exec(body || "");
  if (!m) return null;
  if (m[2] !== "-" && _meetupStageKnown(m[1], m[2]) === false) return null;
  return {
    festivalId: m[1],
    stageId: m[2] === "-" ? null : m[2],
    atTs: +m[3],
    name: m[4].trim(),
    notes: (m[5] || "").trim()
  };
}
function meetupKey(m) {
  return `${m && m.festivalId || "-"}|${m && m.stageId || "-"}|${Math.round(Number(m && m.atTs))}|${_meetupText(m && m.name, 60).toLowerCase()}`;
}
var BEACON_TTL_MS = 15 * 60 * 1000;
var BEACON_RE = /^\[BEACON ([a-z0-9][a-z0-9-]{1,63}) ([A-Za-z0-9_-]{1,40}) (\d{12,14})\]$/;
function _formatBeaconBody(stageId, festivalId, ts) {
  var at = Math.round(Number(ts));
  if (!festivalId || !stageId || !Number.isFinite(at)) return null;
  var body = `[BEACON ${festivalId} ${stageId} ${at}]`;
  return _parseBeacon(body) ? body : null;
}
function _parseBeacon(body) {
  var m = BEACON_RE.exec(body || "");
  if (!m || _meetupStageKnown(m[1], m[2]) === false) return null;
  return {
    festivalId: m[1],
    stageId: m[2],
    ts: +m[3]
  };
}
var _BEACONS_KEY = "plursky_find_me_v1";
function _myBeacons() {
  try {
    return JSON.parse(localStorage.getItem(_BEACONS_KEY) || "[]").filter(b => {
      var p = b && _parseBeacon(b.body);
      return p && Date.now() < p.ts + BEACON_TTL_MS;
    });
  } catch {
    return [];
  }
}
function sbBeaconNote(code, body, sent = true) {
  var rest = _myBeacons().filter(b => b.code !== code || b.body !== body);
  try {
    localStorage.setItem(_BEACONS_KEY, JSON.stringify(sent ? [...rest, {
      code,
      body
    }] : rest));
  } catch {}
}
function _beaconEndBody(b) {
  return _formatBeaconBody(b.stageId, b.festivalId, b.ts - BEACON_TTL_MS);
}
function _withdrawBeacons(code) {
  var mine = _myBeacons().filter(b => b.code === code);
  var waiting = _outAll().filter(e => {
    var p = e.type === "crew_msg" && e.code === code && _parseBeacon(e.body);
    return p && Date.now() < p.ts + BEACON_TTL_MS;
  });
  var going = _outLines.has(code);
  for (var e of waiting) sbOutboxRemove(e.id);
  var _loop3 = function (b) {
    sbBeaconNote(code, b.body, false);
    if (waiting.some(e => e.body === b.body) && !going) return 1;
    var end = _beaconEndBody(_parseBeacon(b.body));
    if (end) sbCrewSendMessage(code, sbGetMyPresId(), plurskyLocalName() || "Me", end);
  };
  for (var b of mine) {
    if (_loop3(b)) continue;
  }
}
function beaconsEnded(msgs) {
  var key = (m, b) => `${m.sender_pid}|${b.festivalId}|${b.stageId}|${b.ts}`;
  var all = msgs.map(m => ({
      m,
      b: _parseBeacon(m.body)
    })).filter(x => x.b),
    live = new Map(all.map(x => [key(x.m, x.b), x.m]));
  var at = new Map(),
    rows = new Set();
  for (var {
    m,
    b
  } of all) {
    var was = live.get(key(m, {
      ...b,
      ts: b.ts + BEACON_TTL_MS
    }));
    if (was) {
      at.set(was.id, Date.parse(m.created_at) || Date.now());
      rows.add(m.id);
    }
  }
  return {
    at,
    rows
  };
}
var _beaconSeen = new Map();
function _beaconFirstSeen(key, now) {
  if (!_beaconSeen.has(key)) _beaconSeen.set(key, now);
  return _beaconSeen.get(key);
}
function beaconLiveUntil(b, now, seenAt = now, receivedAt) {
  return Math.min(b.ts, seenAt, Number.isFinite(receivedAt) ? receivedAt : Infinity) + BEACON_TTL_MS;
}
function BeaconCard({
  beacon,
  msgId,
  receivedAt,
  endedAt,
  from,
  sentAt,
  onReply
}) {
  var [now, setNow] = React.useState(() => Date.now());
  var [seenAt] = React.useState(() => _beaconFirstSeen(`${msgId}|${beacon.festivalId}|${beacon.stageId}|${beacon.ts}`, Date.now()));
  var until = Math.min(beaconLiveUntil(beacon, now, seenAt, receivedAt), endedAt ?? Infinity);
  var live = endedAt == null && now < until;
  React.useEffect(() => {
    if (!live) return;
    var t = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(t);
  }, [live]);
  var [reply, setReply] = React.useState(null);
  var here = beacon.festivalId === FESTIVAL_CONFIG.id;
  var stage = here ? STAGES.find(s => s.id === beacon.stageId) : null;
  var other = here ? null : (FESTIVALS_REGISTRY.find(f => f.config.id === beacon.festivalId) || {}).config || null;
  var where = stage ? stage.name : here ? null : other && (other.shortName || other.name) || beacon.festivalId;
  var ended = "";
  try {
    ended = new Date(until).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  } catch {}
  var mins = Math.max(1, Math.ceil((until - now) / 60000));
  var send = async () => {
    setReply("sending");
    var r = await onReply(`On my way to ${stage.name}`);
    setReply(r && r.queued ? "queued" : r && r.error ? "failed" : "sent");
  };
  return React.createElement("div", {
    "data-crew-beacon": live ? "live" : "ended",
    style: {
      background: "var(--paper-2)",
      borderRadius: 14,
      padding: "12px 14px",
      margin: "4px 0",
      border: "1px solid var(--line)",
      borderLeft: stage && live ? `3px solid ${stage.color}` : "1px solid var(--line)",
      opacity: live ? 1 : 0.7
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1.2,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 6
    }
  }, "FIND ME · ", String(from).toUpperCase(), " · ", sentAt), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 16,
      lineHeight: 1.25,
      overflowWrap: "anywhere"
    }
  }, where ? `${from} ${from === "You" ? "are" : "is"} at ${where}` : `${from} sent a find-me`), React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      marginTop: 2
    }
  }, live ? `Live for ${mins} more min` : `Ended ${ended}`), onReply && live && stage && React.createElement("button", {
    type: "button",
    "data-crew-beacon-reply": true,
    disabled: !!reply && reply !== "failed",
    onClick: send,
    style: {
      marginTop: 10,
      minHeight: 44,
      padding: "0 14px",
      borderRadius: 10,
      background: reply && reply !== "failed" ? "transparent" : "var(--ink)",
      color: reply && reply !== "failed" ? "var(--text-2)" : "var(--paper)",
      border: reply && reply !== "failed" ? "1px solid var(--line-2)" : "none",
      fontSize: 15,
      fontWeight: 600,
      cursor: reply && reply !== "failed" ? "default" : "pointer"
    }
  }, reply === "sending" ? "Sending…" : reply === "sent" ? "Sent: on my way" : reply === "queued" ? "Queued: sends when online" : reply === "failed" ? "Didn't send. Retry" : "On my way"));
}
function MeetupCard({
  meet,
  from,
  sentAt
}) {
  var [mine, setMine] = React.useState(() => readMeetups().some(x => meetupKey(x) === meetupKey(meet)));
  var here = meet.festivalId === FESTIVAL_CONFIG.id;
  var stage = here && meet.stageId ? STAGES.find(s => s.id === meet.stageId) : null;
  var other = here ? null : (FESTIVALS_REGISTRY.find(f => f.config.id === meet.festivalId) || {}).config || null;
  var forName = here ? null : other && (other.shortName || other.name) || meet.festivalId;
  var past = meet.atTs < Date.now() - 30 * 60 * 1000;
  var when = "";
  try {
    when = new Date(meet.atTs).toLocaleString([], {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit"
    });
  } catch {}
  var add = () => {
    if (!readMeetups().some(x => meetupKey(x) === meetupKey(meet))) addMeetup({
      festivalId: meet.festivalId,
      name: meet.name,
      stageId: meet.stageId,
      atTs: meet.atTs,
      notes: meet.notes
    });
    window.plurskyHaptic?.("LIGHT");
    setMine(true);
  };
  return React.createElement("div", {
    "data-crew-meetup": true,
    style: {
      background: "var(--paper-2)",
      borderRadius: 14,
      padding: "12px 14px",
      margin: "4px 0",
      border: "1px solid var(--line)",
      borderLeft: stage ? `3px solid ${stage.color}` : "1px solid var(--line)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1.2,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 6
    }
  }, "MEETUP · ", String(from).toUpperCase(), " · ", sentAt), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 16,
      lineHeight: 1.25,
      overflowWrap: "anywhere"
    }
  }, meet.name), React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      marginTop: 2
    }
  }, [stage && stage.name, when, forName && `for ${forName}`].filter(Boolean).join(" · ")), meet.notes && React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      marginTop: 4,
      overflowWrap: "anywhere"
    }
  }, meet.notes), here && !past && React.createElement("button", {
    type: "button",
    "data-crew-meetup-add": true,
    "aria-pressed": mine,
    disabled: mine,
    onClick: add,
    style: {
      marginTop: 10,
      minHeight: 44,
      padding: "0 14px",
      borderRadius: 10,
      background: mine ? "transparent" : "var(--ink)",
      color: mine ? "var(--text-2)" : "var(--paper)",
      border: mine ? "1px solid var(--line-2)" : "none",
      fontSize: 15,
      fontWeight: 600,
      cursor: mine ? "default" : "pointer"
    }
  }, mine ? "In your meetups" : "Add to my meetups"));
}
function ReportSheet({
  message,
  code,
  reporterPid,
  reporterName,
  onClose,
  onSubmitted
}) {
  var [reason, setReason] = React.useState("harassment");
  var [note, setNote] = React.useState("");
  var [busy, setBusy] = React.useState(false);
  var [err, setErr] = React.useState(null);
  var REASONS = [{
    id: "spam",
    label: "Spam"
  }, {
    id: "harassment",
    label: "Harassment"
  }, {
    id: "sexual",
    label: "Sexual content"
  }, {
    id: "violence",
    label: "Violence or threats"
  }, {
    id: "other",
    label: "Something else"
  }];
  var submit = async () => {
    if (busy) return;
    setBusy(true);
    setErr(null);
    var {
      error
    } = await sbCrewReportMessage({
      message,
      code,
      reporterPid,
      reporterName,
      reason,
      note
    });
    setBusy(false);
    if (error) {
      setErr("Not sent. Check your connection and try again.");
      return;
    }
    onSubmitted?.();
  };
  return React.createElement("div", {
    style: {
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      borderRadius: 12,
      padding: "12px 14px",
      marginBottom: 8,
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, "REPORT MESSAGE"), React.createElement("div", {
    style: {
      padding: "8px 10px",
      borderRadius: 8,
      background: "var(--paper)",
      border: "1px solid var(--line)",
      fontSize: 12,
      color: "var(--ink)",
      lineHeight: 1.4,
      maxHeight: 80,
      overflowY: "auto"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1,
      color: "var(--muted)",
      marginBottom: 4
    }
  }, "FROM ", (message.sender_name || "Friend").toUpperCase()), React.createElement("div", {
    style: {
      wordBreak: "break-word"
    }
  }, message.body)), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1.1,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, "WHY ARE YOU REPORTING?"), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 5
    }
  }, REASONS.map(r => {
    var on = reason === r.id;
    return React.createElement("button", {
      key: r.id,
      onClick: () => setReason(r.id),
      style: {
        minHeight: 40,
        padding: "7px 12px",
        borderRadius: 999,
        background: on ? "var(--ink)" : "var(--paper)",
        color: on ? "var(--paper)" : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9.5,
        letterSpacing: 1,
        fontWeight: 700
      }
    }, r.label);
  })), React.createElement("textarea", {
    value: note,
    onChange: e => setNote(e.target.value.slice(0, 500)),
    placeholder: "Add context (optional)",
    rows: 2,
    style: {
      padding: "8px 10px",
      borderRadius: 8,
      background: "var(--paper)",
      border: "1px solid var(--line-2)",
      fontFamily: "Geist",
      fontSize: 16,
      color: "var(--ink)",
      outline: "none",
      resize: "vertical",
      minHeight: 44
    }
  }), err && React.createElement("div", {
    role: "alert",
    style: {
      fontSize: 13,
      color: "var(--ember-ink)",
      padding: "4px 8px",
      textAlign: "center"
    }
  }, err), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6
    }
  }, React.createElement("button", {
    onClick: onClose,
    disabled: busy,
    style: {
      flex: 1,
      minHeight: 44,
      padding: "9px 10px",
      borderRadius: 999,
      background: "var(--paper)",
      color: "var(--ink)",
      border: "1px solid var(--line-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "CANCEL"), React.createElement("button", {
    onClick: submit,
    disabled: busy,
    style: {
      flex: 1,
      minHeight: 44,
      padding: "9px 10px",
      borderRadius: 999,
      background: busy ? "var(--paper)" : "var(--ember)",
      color: busy ? "var(--muted)" : "var(--ink)",
      border: "none",
      cursor: busy ? "default" : "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, busy ? "SENDING…" : "SUBMIT REPORT")));
}
function BlockedManager({
  blockedPids,
  recentMsgs,
  onUnblock
}) {
  var [open, setOpen] = React.useState(false);
  var nameForPid = React.useMemo(() => {
    var map = {};
    (recentMsgs || []).forEach(m => {
      if (m.sender_pid && m.sender_name) map[m.sender_pid] = m.sender_name;
    });
    return map;
  }, [recentMsgs]);
  return React.createElement("div", {
    style: {
      marginBottom: 8
    }
  }, React.createElement("button", {
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    style: {
      width: "100%",
      minHeight: 44,
      padding: "7px 11px",
      borderRadius: 8,
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      color: "var(--muted)",
      cursor: "pointer",
      textAlign: "left",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center"
    }
  }, React.createElement("span", null, "🚫 ", blockedPids.length, " BLOCKED"), React.createElement("span", {
    style: {
      transform: open ? "rotate(180deg)" : "none",
      transition: "transform .15s"
    }
  }, "▾")), open && React.createElement("div", {
    style: {
      marginTop: 4,
      padding: 4,
      borderRadius: 8,
      background: "var(--paper)",
      border: "1px solid var(--line)",
      display: "flex",
      flexDirection: "column",
      gap: 2
    }
  }, blockedPids.map(pid => {
    var label = nameForPid[pid] || `${pid.slice(0, 8)}…`;
    return React.createElement("div", {
      key: pid,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "5px 8px"
      }
    }, React.createElement("span", {
      style: {
        flex: 1,
        fontSize: 12,
        color: "var(--ink)"
      }
    }, label), React.createElement("button", {
      onClick: () => onUnblock(pid),
      style: {
        minHeight: 44,
        padding: "4px 14px",
        borderRadius: 999,
        background: "transparent",
        color: "var(--ink)",
        border: "1px solid var(--line-2)",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 8.5,
        letterSpacing: 1,
        fontWeight: 700
      }
    }, "UNBLOCK"));
  })));
}
function CrewChat({
  code,
  myPid,
  myName
}) {
  var [msgs, setMsgs] = React.useState([]);
  var [input, setInput] = React.useState("");
  var [busy, setBusy] = React.useState(false);
  var [loaded, setLoaded] = React.useState(false);
  var [menuMsgId, setMenuMsgId] = React.useState(null);
  var [reportMsg, setReportMsg] = React.useState(null);
  var [reportSent, setReportSent] = React.useState(false);
  var [blockedPids, setBlockedPids] = React.useState(() => sbGetBlockedPids());
  var [plusOpen, setPlusOpen] = React.useState(false);
  var [online, setOnline] = React.useState(() => typeof navigator !== "undefined" ? navigator.onLine : true);
  var [queueSize, setQueueSize] = React.useState(() => sbOutboxList().filter(e => e.type === "crew_msg" && e.code === code).length);
  var threadRef = React.useRef(null);
  var inputRef = React.useRef(null);
  React.useEffect(() => {
    var onOnline = () => setOnline(true);
    var onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    var tick = setInterval(() => {
      try {
        var n = sbOutboxList().filter(e => e.type === "crew_msg" && e.code === code).length;
        setQueueSize(prev => prev !== n ? n : prev);
      } catch {}
    }, 1000);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      clearInterval(tick);
    };
  }, [code]);
  React.useEffect(() => {
    var refresh = () => setBlockedPids(sbGetBlockedPids());
    window.addEventListener("plursky-blocklist-change", refresh);
    return () => window.removeEventListener("plursky-blocklist-change", refresh);
  }, []);
  var blockedSet = React.useMemo(() => new Set(blockedPids), [blockedPids]);
  React.useEffect(() => {
    setMsgs([]);
    setLoaded(false);
    var cancelled = false;
    sbCrewFetchMessages(code).then(rows => {
      if (cancelled) return;
      setMsgs(prev => {
        var realKeys = new Set(rows.map(r => `${r.sender_pid}::${r.body}`));
        var aliveStubs = prev.filter(m => m.id < 0 && !realKeys.has(`${m.sender_pid}::${m.body}`));
        return [...rows, ...aliveStubs];
      });
      setLoaded(true);
    });
    var unsub = sbCrewSubscribeMessages(code, row => {
      setMsgs(prev => {
        if (prev.some(m => m.id === row.id)) return prev;
        if (row.sender_pid === myPid) {
          var idx = prev.findIndex(m => m.id < 0 && m.sender_pid === myPid && m.body === row.body);
          if (idx >= 0) {
            var next = prev.slice();
            next.splice(idx, 1, row);
            return next;
          }
        }
        return [...prev, row];
      });
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [code, myPid]);
  React.useEffect(() => {
    var el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [msgs.length]);
  var visibleMsgs = React.useMemo(() => msgs.filter(m => !blockedSet.has(m.sender_pid)), [msgs, blockedSet]);
  var endedBeacons = React.useMemo(() => beaconsEnded(visibleMsgs), [visibleMsgs]);
  var pollState = React.useMemo(() => {
    var polls = {};
    visibleMsgs.forEach(m => {
      var p = _parsePoll(m.body);
      if (p) polls[p.id] = {
        ...p,
        author_pid: m.sender_pid,
        author_name: m.sender_name,
        ts: m.created_at,
        votes: polls[p.id]?.votes || {}
      };
    });
    visibleMsgs.forEach(m => {
      var v = _parseVote(m.body);
      if (!v) return;
      if (!polls[v.pollId]) return;
      polls[v.pollId].votes[m.sender_pid] = {
        option: v.option,
        ts: m.created_at,
        name: m.sender_name
      };
    });
    return polls;
  }, [visibleMsgs]);
  var [pollOpen, setPollOpen] = React.useState(false);
  var [pollQ, setPollQ] = React.useState("Which stage next?");
  var [pollStageIds, setPollStageIds] = React.useState([]);
  var stagesById = React.useMemo(() => {
    var map = {};
    (window.STAGES || []).forEach(s => {
      map[s.id] = s;
    });
    return map;
  }, []);
  var togglePollStage = id => {
    setPollStageIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  var sendPoll = async () => {
    var q = pollQ.trim().slice(0, 120);
    var opts = pollStageIds.map(id => stagesById[id]?.name).filter(Boolean);
    if (!q || opts.length < 2) return;
    var id = _newPollId();
    var body = _formatPollBody(id, q, opts);
    setPollOpen(false);
    setPollStageIds([]);
    await sendBody(body, null);
  };
  var castVote = async (pollId, option) => {
    if (busy) return;
    await sendBody(_formatVoteBody(pollId, option), null);
  };
  var sendBody = async (body, replaceStubId) => {
    setBusy(true);
    try {
      window.plurskyHaptic?.("LIGHT");
    } catch {}
    var optimistic = {
      id: -Date.now() - Math.floor(Math.random() * 1000),
      sender_pid: myPid,
      sender_name: myName,
      body,
      created_at: new Date().toISOString(),
      _pending: true
    };
    if (replaceStubId != null) {
      setMsgs(prev => prev.map(m => m.id === replaceStubId ? optimistic : m));
    } else {
      setMsgs(prev => [...prev, optimistic]);
    }
    var {
      error,
      queued
    } = await sbCrewSendMessage(code, myPid, myName, body);
    if (queued) {
      setMsgs(prev => prev.map(m => m.id === optimistic.id ? {
        ...m,
        _queued: true,
        _pending: false
      } : m));
    } else if (error) {
      setMsgs(prev => prev.map(m => m.id === optimistic.id ? {
        ...m,
        _failed: true,
        _pending: false
      } : m));
    } else {
      setTimeout(() => {
        setMsgs(prev => prev.map(m => m.id === optimistic.id ? {
          ...m,
          _pending: false
        } : m));
      }, 4000);
    }
    setBusy(false);
  };
  var send = async () => {
    var body = input.trim();
    if (!body || busy) return;
    setInput("");
    await sendBody(body, null);
    setTimeout(() => inputRef.current?.focus(), 0);
  };
  var retry = stub => {
    if (busy) return;
    sendBody(stub.body, stub.id);
  };
  var fmtTime = iso => {
    try {
      var d = new Date(iso);
      return d.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
    } catch {
      return "";
    }
  };
  var msgMenuButton = (m, menuOpen) => React.createElement("button", {
    onClick: () => setMenuMsgId(menuOpen ? null : m.id),
    "aria-label": "Message options",
    title: "Report or block",
    className: "hit",
    style: {
      background: "transparent",
      border: "none",
      padding: "2px 6px",
      borderRadius: 8,
      color: "var(--muted)",
      cursor: "pointer",
      fontFamily: "inherit",
      fontSize: 16,
      letterSpacing: 1,
      minWidth: 28,
      minHeight: 24,
      lineHeight: 1
    }
  }, "⋯");
  var msgMenu = m => React.createElement("div", {
    style: {
      marginTop: 6,
      padding: 6,
      borderRadius: 12,
      background: "var(--paper)",
      border: "1px solid var(--line)",
      boxShadow: "0 4px 14px rgba(var(--shade-rgb),0.05)",
      display: "flex",
      flexDirection: "column",
      gap: 2,
      minWidth: 200,
      maxWidth: "85%"
    }
  }, React.createElement("button", {
    onClick: () => {
      setReportMsg(m);
      setMenuMsgId(null);
    },
    style: {
      minHeight: 44,
      padding: "9px 12px",
      borderRadius: 8,
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      fontSize: 13,
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, React.createElement("span", {
    "aria-hidden": true,
    style: {
      fontSize: 13
    }
  }, "🚩"), React.createElement("span", null, "Report message")), React.createElement("button", {
    onClick: () => {
      sbBlockPid(m.sender_pid);
      setMenuMsgId(null);
      window.plurskyToast?.(`${m.sender_name || "Friend"} is blocked. You can undo it under Blocked.`);
    },
    style: {
      minHeight: 44,
      padding: "9px 12px",
      borderRadius: 8,
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--ember-ink)",
      textAlign: "left",
      fontFamily: "inherit",
      fontSize: 13,
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, React.createElement("span", {
    "aria-hidden": true,
    style: {
      fontSize: 13
    }
  }, "🚫"), React.createElement("span", null, "Block ", m.sender_name || "Friend")), React.createElement("button", {
    onClick: () => setMenuMsgId(null),
    style: {
      minHeight: 44,
      padding: "9px 12px",
      borderRadius: 8,
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--muted)",
      textAlign: "left",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "CANCEL"));
  return React.createElement("div", {
    style: {
      marginTop: 10
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 6,
      padding: "0 2px"
    }
  }, "CREW CHAT"), (!online || queueSize > 0) && React.createElement("div", {
    className: "mono",
    style: {
      marginBottom: 6,
      padding: "7px 10px",
      borderRadius: 10,
      background: !online ? "rgba(var(--signal-rgb),0.10)" : "var(--paper-2)",
      border: !online ? "1px solid rgba(var(--signal-rgb),0.35)" : "1px solid var(--line)",
      color: !online ? "var(--ember-ink)" : "var(--muted)",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700,
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, React.createElement("span", null, !online ? "⏱ OFFLINE" : "↑ SENDING"), React.createElement("span", {
    style: {
      color: "var(--muted)",
      fontWeight: 600
    }
  }, "·"), React.createElement("span", null, queueSize, " ", queueSize === 1 ? "MESSAGE" : "MESSAGES", " ", !online ? "QUEUED" : "DRAINING")), React.createElement("div", {
    ref: threadRef,
    style: {
      maxHeight: 280,
      overflowY: "auto",
      background: "var(--paper)",
      border: "1px solid var(--line)",
      borderRadius: 12,
      padding: "10px 12px",
      marginBottom: 8,
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, !loaded ? React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      textAlign: "center",
      padding: "16px 0"
    }
  }, "LOADING…") : visibleMsgs.length === 0 ? React.createElement("div", {
    style: {
      textAlign: "center",
      padding: "18px 0"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      marginBottom: 4
    }
  }, "QUIET"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--muted)",
      lineHeight: 1.4
    }
  }, msgs.length === 0 ? "Be the first to drop a message." : "All messages are from blocked users.")) : visibleMsgs.map((m, _msgIdx) => {
    var _promoCard = !window._isPlusSub?.() && typeof PlusSheet === "function" && _msgIdx > 0 && _msgIdx % 15 === 0 ? React.createElement("button", {
      key: `promo-${_msgIdx}`,
      "data-crew-plus-promo": true,
      onClick: () => setPlusOpen(true),
      style: {
        display: "block",
        width: "100%",
        minHeight: 44,
        padding: "10px 14px",
        borderRadius: 12,
        marginBottom: 6,
        textAlign: "center",
        cursor: "pointer",
        fontFamily: "inherit",
        background: "rgba(var(--signal-rgb),0.08)",
        border: "1px solid rgba(var(--signal-rgb),0.12)"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--signal-ink)",
        fontWeight: 700
      }
    }, "✨ PLURSKY+ · NO WATERMARKS · 1080P · CLOUD BACKUP"), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        color: "var(--muted)",
        marginTop: 3
      }
    }, "SEE PLANS ›")) : null;
    if (_parseVote(m.body)) return null;
    var parsedPoll = _parsePoll(m.body);
    var mine = m.sender_pid === myPid;
    var menuOpen = menuMsgId === m.id;
    var beacon = _parseBeacon(m.body);
    if (beacon) {
      if (endedBeacons.rows.has(m.id)) return null;
      return React.createElement(React.Fragment, {
        key: m.id
      }, _promoCard, React.createElement(BeaconCard, {
        beacon: beacon,
        msgId: m.id,
        receivedAt: Date.parse(m.created_at),
        endedAt: endedBeacons.at.get(m.id),
        from: mine ? "You" : m.sender_name || "Friend",
        sentAt: fmtTime(m.created_at),
        onReply: mine ? null : body => sbCrewSendMessage(code, myPid, myName, body)
      }), !mine && React.createElement("div", {
        "data-crew-card-moderation": "beacon",
        style: {
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          marginTop: -2
        }
      }, msgMenuButton(m, menuOpen), menuOpen && msgMenu(m)));
    }
    var meet = _parseMeetup(m.body);
    if (meet) {
      return React.createElement(React.Fragment, {
        key: m.id
      }, _promoCard, React.createElement(MeetupCard, {
        meet: meet,
        from: mine ? "You" : m.sender_name || "Friend",
        sentAt: fmtTime(m.created_at)
      }), !mine && React.createElement("div", {
        "data-crew-card-moderation": "meetup",
        style: {
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          marginTop: -2
        }
      }, msgMenuButton(m, menuOpen), menuOpen && msgMenu(m)));
    }
    if (parsedPoll) {
      var live = pollState[parsedPoll.id];
      var tally = {};
      var totalVotes = 0;
      parsedPoll.options.forEach(opt => {
        tally[opt] = 0;
      });
      var myVote = live?.votes?.[myPid]?.option;
      if (live) {
        Object.values(live.votes).forEach(v => {
          if (tally[v.option] != null) {
            tally[v.option] += 1;
            totalVotes += 1;
          }
        });
      }
      return React.createElement(React.Fragment, {
        key: m.id
      }, _promoCard, React.createElement("div", {
        style: {
          background: "var(--paper-2)",
          borderRadius: 14,
          padding: "12px 14px",
          margin: "4px 0",
          border: "1px solid var(--line)"
        }
      }, React.createElement("div", {
        className: "mono",
        style: {
          fontSize: 8.5,
          letterSpacing: 1.2,
          color: "var(--muted)",
          fontWeight: 700,
          marginBottom: 6
        }
      }, "POLL · ", (m.sender_name || "Friend").toUpperCase()), React.createElement("div", {
        className: "serif",
        style: {
          fontSize: 16,
          marginBottom: 10
        }
      }, parsedPoll.question), React.createElement("div", {
        style: {
          display: "flex",
          flexDirection: "column",
          gap: 6
        }
      }, parsedPoll.options.map(opt => {
        var count = tally[opt] || 0;
        var pct = totalVotes > 0 ? Math.round(count / totalVotes * 100) : 0;
        var onMine = myVote === opt;
        return React.createElement("button", {
          key: opt,
          "aria-pressed": onMine,
          onClick: () => castVote(parsedPoll.id, opt),
          style: {
            position: "relative",
            overflow: "hidden",
            minHeight: 44,
            padding: "8px 12px",
            borderRadius: 10,
            background: "var(--paper)",
            border: onMine ? "1px solid var(--ember)" : "1px solid var(--line-2)",
            cursor: "pointer",
            textAlign: "left",
            display: "flex",
            alignItems: "center",
            gap: 8,
            color: "var(--ink)"
          }
        }, React.createElement("div", {
          style: {
            position: "absolute",
            left: 0,
            top: 0,
            bottom: 0,
            width: `${pct}%`,
            background: onMine ? "rgba(var(--signal-rgb),0.16)" : "rgba(var(--signal-rgb),0.12)",
            transition: "width 0.3s"
          }
        }), React.createElement("span", {
          style: {
            position: "relative",
            width: 14,
            height: 14,
            borderRadius: 14,
            border: onMine ? "4px solid var(--ember)" : "1.5px solid var(--line-2)",
            background: onMine ? "var(--paper)" : "transparent",
            flexShrink: 0
          }
        }), React.createElement("span", {
          style: {
            position: "relative",
            flex: 1,
            fontFamily: "Geist",
            fontSize: 13,
            fontWeight: 500
          }
        }, opt), React.createElement("span", {
          className: "mono",
          style: {
            position: "relative",
            fontSize: 9,
            letterSpacing: 1.1,
            fontWeight: 700,
            color: count > 0 ? "var(--ink)" : "var(--muted)"
          }
        }, count > 0 ? `${count} · ${pct}%` : "—"));
      })), React.createElement("div", {
        className: "mono",
        style: {
          fontSize: 8,
          letterSpacing: 0.8,
          color: "var(--muted)",
          marginTop: 8,
          textAlign: "right"
        }
      }, totalVotes, " ", totalVotes === 1 ? "VOTE" : "VOTES", " · ", fmtTime(m.created_at))), !mine && React.createElement("div", {
        "data-crew-card-moderation": "poll",
        style: {
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          marginTop: -2
        }
      }, msgMenuButton(m, menuOpen), menuOpen && msgMenu(m)));
    }
    return React.createElement(React.Fragment, {
      key: m.id
    }, _promoCard, React.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        alignItems: mine ? "flex-end" : "flex-start"
      }
    }, !mine && React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8.5,
        letterSpacing: 1,
        color: "var(--muted)",
        marginBottom: 2,
        padding: "0 4px"
      }
    }, (m.sender_name || "Friend").toUpperCase()), React.createElement("div", {
      onClick: m._failed ? () => retry(m) : undefined,
      style: {
        maxWidth: "80%",
        padding: "7px 11px",
        borderRadius: 12,
        background: mine ? "var(--ink)" : "var(--paper-2)",
        color: mine ? "var(--paper)" : "var(--ink)",
        fontSize: 13,
        lineHeight: 1.4,
        opacity: m._pending ? 0.55 : m._queued ? 0.75 : 1,
        border: m._failed ? "1px solid var(--ember)" : m._queued ? "1px dashed var(--line-2)" : "none",
        cursor: m._failed ? "pointer" : "default",
        wordBreak: "break-word"
      }
    }, m.body), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: m._failed ? "var(--ember-ink)" : "var(--muted)",
        marginTop: 2,
        padding: "0 4px",
        display: "flex",
        alignItems: "center",
        gap: 6
      }
    }, React.createElement("span", null, m._failed ? "FAILED · TAP TO RETRY" : m._queued ? "⏱ QUEUED · WILL SEND WHEN ONLINE" : fmtTime(m.created_at)), !mine && !m._pending && !m._failed && !m._queued && msgMenuButton(m, menuOpen)), menuOpen && !mine && msgMenu(m)));
  })), reportMsg && React.createElement(ReportSheet, {
    message: reportMsg,
    code: code,
    reporterPid: myPid,
    reporterName: myName,
    onClose: () => setReportMsg(null),
    onSubmitted: () => {
      setReportMsg(null);
      setReportSent(true);
      setTimeout(() => setReportSent(false), 2400);
    }
  }), reportSent && React.createElement("div", {
    style: {
      padding: "8px 12px",
      marginBottom: 8,
      borderRadius: 10,
      background: "rgba(var(--signal-rgb),0.12)",
      color: "var(--success)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      textAlign: "center",
      fontWeight: 700
    }
  }, "✓ REPORTED · WE REVIEW WITHIN 24H"), blockedPids.length > 0 && React.createElement(BlockedManager, {
    blockedPids: blockedPids,
    recentMsgs: msgs,
    onUnblock: pid => sbUnblockPid(pid)
  }), pollOpen && React.createElement("div", {
    style: {
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      borderRadius: 12,
      padding: "10px 12px",
      marginBottom: 8,
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, "NEW POLL"), React.createElement("input", {
    value: pollQ,
    onChange: e => setPollQ(e.target.value),
    maxLength: 120,
    style: {
      padding: "8px 10px",
      borderRadius: 8,
      background: "var(--paper)",
      border: "1px solid var(--line-2)",
      fontFamily: "Geist",
      fontSize: 16,
      color: "var(--ink)",
      outline: "none"
    }
  }), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8.5,
      letterSpacing: 1.1,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, "PICK 2–6 STAGES"), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: 4
    }
  }, (window.STAGES || []).map(s => {
    var on = pollStageIds.includes(s.id);
    return React.createElement("button", {
      key: s.id,
      "aria-pressed": on,
      "aria-label": s.name,
      onClick: () => togglePollStage(s.id),
      style: {
        minHeight: 44,
        padding: "6px 4px",
        borderRadius: 8,
        background: on ? s.color : "var(--paper)",
        color: on ? _inkOnHex(s.color) : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 0.8,
        fontWeight: on ? 700 : 500,
        cursor: "pointer"
      }
    }, s.short);
  })), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6
    }
  }, React.createElement("button", {
    onClick: () => {
      setPollOpen(false);
      setPollStageIds([]);
    },
    style: {
      flex: 1,
      minHeight: 44,
      padding: "8px 10px",
      borderRadius: 999,
      background: "var(--paper)",
      color: "var(--ink)",
      border: "1px solid var(--line-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "CANCEL"), React.createElement("button", {
    disabled: !pollQ.trim() || pollStageIds.length < 2 || pollStageIds.length > 6 || busy,
    onClick: sendPoll,
    style: {
      flex: 1,
      minHeight: 44,
      padding: "8px 10px",
      borderRadius: 999,
      background: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "var(--ember)" : "var(--paper)",
      color: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "var(--ink)" : "var(--muted)",
      border: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "none" : "1px solid var(--line-2)",
      cursor: pollQ.trim() && pollStageIds.length >= 2 && pollStageIds.length <= 6 ? "pointer" : "default",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "SEND POLL"))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6
    }
  }, React.createElement("button", {
    onClick: () => setPollOpen(o => !o),
    title: "Create a poll",
    "aria-label": "Create a poll",
    "aria-expanded": pollOpen,
    style: {
      minWidth: 44,
      minHeight: 44,
      padding: "9px 11px",
      borderRadius: 10,
      background: pollOpen ? "var(--ink)" : "var(--paper-2)",
      color: pollOpen ? "var(--paper)" : "var(--ink)",
      border: pollOpen ? "none" : "1px solid var(--line-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.1,
      fontWeight: 700
    }
  }, "📊"), React.createElement("input", {
    ref: inputRef,
    type: "text",
    value: input,
    maxLength: 500,
    onChange: e => setInput(e.target.value),
    onKeyDown: e => {
      if (e.key === "Enter") send();
    },
    placeholder: "Message your crew…",
    style: {
      flex: 1,
      padding: "9px 12px",
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      borderRadius: 10,
      fontFamily: "inherit",
      fontSize: 16,
      minWidth: 0,
      color: "var(--ink)",
      outline: "none"
    }
  }), React.createElement("button", {
    onClick: send,
    disabled: !input.trim() || busy,
    style: {
      minHeight: 44,
      padding: "9px 14px",
      background: input.trim() && !busy ? "var(--ember)" : "var(--paper-2)",
      color: input.trim() && !busy ? "var(--ink)" : "var(--muted)",
      border: "none",
      borderRadius: 10,
      cursor: input.trim() && !busy ? "pointer" : "default",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.1,
      fontWeight: 700
    }
  }, "SEND")), plusOpen && React.createElement(PlusSheet, {
    feature: "everything in Plursky+",
    onClose: () => setPlusOpen(false)
  }));
}
var _crewCardAsked = false;
function openCrewCard(setState) {
  _crewCardAsked = true;
  setState(s => ({
    ...s,
    tab: "me",
    artist: null
  }));
}
function CrewCard({
  state
}) {
  var configured = !!(SUPABASE_URL && SUPABASE_ANON);
  var [code, setCode] = React.useState(() => sbGetOrCreateGroupCode());
  var [joined, setJoined] = React.useState(() => !!sbCrewJoined());
  var members = useCrewMembers();
  var [codeInput, setCodeInput] = React.useState("");
  var [joining, setJoining] = React.useState(false);
  var [copied, setCopied] = React.useState(false);
  var [making, setMaking] = React.useState(null);
  var [expanded, setExpanded] = React.useState(() => !!sbCrewJoined() || _crewCardAsked);
  var [expandedPid, setExpandedPid] = React.useState(null);
  var [totemUrl, setTotemUrl] = React.useState(null);
  var totemInputRef = React.useRef(null);
  var myPid = sbGetMyPresId();
  var myName = plurskyLocalName() || "Me";
  var joinCrew = async c => {
    var newCode = (c || code).toUpperCase().trim().slice(0, 6);
    if (newCode.length < 4) return;
    if (plurskyQuickNameDue() && window.plurskyAskQuickName) await window.plurskyAskQuickName();
    var joinName = plurskyLocalName() || "Me";
    setCode(newCode);
    try {
      localStorage.setItem("plursky_group_code", newCode);
    } catch {}
    sbCrewJoin(newCode, {
      pid: myPid,
      name: joinName,
      artistIds: savedInLineup(state.saved)
    });
    setJoined(true);
    setJoining(false);
    setCodeInput("");
    setExpanded(true);
    sbPresenceRefresh();
  };
  var cardRef = React.useRef(null);
  React.useEffect(() => {
    if (!_crewCardAsked) return;
    _crewCardAsked = false;
    cardRef.current?.scrollIntoView?.({
      block: "center"
    });
  }, []);
  var [invite, setInvite] = React.useState(() => {
    try {
      return configured && localStorage.getItem("plursky_crew_invite_v1") || null;
    } catch {
      return null;
    }
  });
  var inviteRef = React.useRef(null);
  React.useEffect(() => {
    if (invite) inviteRef.current?.scrollIntoView?.({
      block: "center"
    });
  }, []);
  var answerInvite = yes => {
    try {
      localStorage.removeItem("plursky_crew_invite_v1");
    } catch {}
    setInvite(null);
    if (yes) joinCrew(invite);
  };
  React.useEffect(() => {
    (async () => {
      try {
        await _claimTotem();
        var kept = await _totem(s => s.get(_totemId()));
        if (kept?.blob) setTotemUrl(URL.createObjectURL(kept.blob));
      } catch {}
    })();
  }, []);
  var pickTotem = async file => {
    if (!file) return;
    var canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    var ctx = canvas.getContext("2d");
    var img = await new Promise(r => {
      var i = new Image();
      i.onload = () => r(i);
      i.onerror = () => r(null);
      i.src = URL.createObjectURL(file);
    });
    if (!img) return;
    var scale = Math.max(256 / img.width, 256 / img.height);
    var dw = img.width * scale,
      dh = img.height * scale;
    ctx.drawImage(img, (256 - dw) / 2, (256 - dh) / 2, dw, dh);
    var blob = await new Promise(r => canvas.toBlob(r, "image/jpeg", 0.85));
    try {
      await _totem(s => s.put({
        id: _totemId(),
        blob,
        createdAt: Date.now()
      }));
    } catch {}
    setTotemUrl(URL.createObjectURL(blob));
  };
  var others = [...members.entries()].filter(([pid]) => pid !== myPid);
  if (!configured) return null;
  return React.createElement("div", {
    ref: cardRef,
    style: {
      marginTop: 17
    }
  }, React.createElement("button", {
    onClick: () => setExpanded(e => !e),
    "aria-expanded": expanded,
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      minHeight: 44,
      marginBottom: expanded ? 4 : 0,
      background: "transparent",
      border: "none",
      padding: 0,
      cursor: "pointer",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 8
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, "Crew Mode"), !expanded && !joined && React.createElement("span", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400
    }
  }, "Tap to start or join")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 8
    }
  }, joined && React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--acc-ink)"
    }
  }, "● ", others.length + 1, " IN CREW"), React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      flexShrink: 0,
      transform: expanded ? "rotate(90deg)" : "none",
      transition: "transform .15s"
    }
  }, React.createElement("path", {
    d: "M9 18 L15 12 L9 6"
  })))), invite && React.createElement("div", {
    ref: inviteRef,
    role: "group",
    "aria-label": "Crew invitation",
    style: {
      marginTop: 10,
      marginBottom: 10,
      padding: "15px 14px",
      borderRadius: "var(--rad-md)",
      background: "var(--paper)",
      border: "1px solid var(--line-2)"
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 18,
      color: "var(--ink)"
    }
  }, "Join crew ", invite.slice(0, 6), "?"), React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--ink-2)",
      lineHeight: 1.43,
      margin: "4px 0 12px"
    }
  }, "Everyone in it will see your name and saved sets, and your spot on the map when you share it. Join only if you know who sent the link."), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: () => answerInvite(true),
    style: {
      flex: 1,
      minHeight: 44,
      background: "var(--ink)",
      color: "var(--paper)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 11,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "JOIN CREW"), React.createElement("button", {
    onClick: () => answerInvite(false),
    style: {
      flex: 1,
      minHeight: 44,
      background: "transparent",
      color: "var(--ink-2)",
      border: "1px solid var(--line-2)",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 11,
      letterSpacing: 1.2
    }
  }, "NOT NOW"))), !expanded ? null : !joined ? React.createElement("div", {
    style: {
      padding: "15px 14px",
      borderRadius: "var(--rad-md)",
      background: "var(--paper)",
      border: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 14,
      color: "var(--ink-2)",
      lineHeight: 1.43,
      marginBottom: 14
    }
  }, "Share a crew code with friends. When they join, you'll see which sets overlap, and the lineup shows who saved each one."), React.createElement("button", {
    onClick: () => joinCrew(code),
    style: {
      width: "100%",
      minHeight: 44,
      padding: "11px",
      background: "var(--ink)",
      color: "var(--paper)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.4,
      fontWeight: 700,
      marginBottom: 8
    }
  }, "START CREW · ", React.createElement("span", {
    style: {
      letterSpacing: 4
    }
  }, code)), joining ? React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("input", {
    type: "text",
    value: codeInput,
    onChange: e => setCodeInput(e.target.value.toUpperCase().slice(0, 6)),
    onKeyDown: e => e.key === "Enter" && joinCrew(codeInput),
    placeholder: "Enter crew code…",
    autoFocus: true,
    maxLength: 6,
    style: {
      flex: 1,
      padding: "9px 12px",
      background: "var(--s3)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 16,
      minWidth: 0,
      color: "var(--ink)",
      outline: "none",
      letterSpacing: 3
    }
  }), React.createElement("button", {
    onClick: () => joinCrew(codeInput),
    disabled: codeInput.trim().length < 4,
    style: {
      minHeight: 44,
      padding: "9px 14px",
      background: codeInput.length >= 4 ? "var(--ember)" : "var(--paper-2)",
      color: codeInput.length >= 4 ? "var(--ink)" : "var(--ink-2)",
      border: "none",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.1,
      fontWeight: 700
    }
  }, "JOIN")) : React.createElement("button", {
    onClick: () => setJoining(true),
    style: {
      width: "100%",
      minHeight: 44,
      padding: "9px",
      background: "transparent",
      border: "1px solid var(--line-2)",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      color: "var(--ink-2)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9.5,
      letterSpacing: 1.2
    }
  }, "JOIN A FRIEND'S CREW")) : React.createElement("div", null, React.createElement("div", {
    style: {
      padding: "14px 16px",
      borderRadius: "var(--rad-md)",
      marginBottom: 8,
      background: "var(--ink)",
      color: "var(--paper)",
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "8px 12px"
    }
  }, React.createElement("button", {
    onClick: () => totemInputRef.current?.click(),
    "aria-label": totemUrl ? "Change crew totem photo" : "Set crew totem photo",
    className: totemUrl ? "totem-alive" : "",
    style: {
      width: 44,
      height: 44,
      borderRadius: 44,
      flexShrink: 0,
      border: totemUrl ? "2px solid var(--paper)" : "2px dashed var(--paper)",
      background: totemUrl ? `url(${totemUrl}) center/cover` : "rgba(var(--ink-rgb),0.08)",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--paper)",
      fontSize: 16,
      padding: 0,
      animation: totemUrl ? "totem-pulse 3s ease-in-out infinite" : "none"
    }
  }, totemUrl ? "" : "📷"), React.createElement("input", {
    ref: totemInputRef,
    type: "file",
    accept: "image/*",
    style: {
      display: "none"
    },
    onChange: e => {
      pickTotem(e.target.files?.[0]);
      e.target.value = "";
    }
  }), React.createElement("div", {
    style: {
      flex: "1 1 8em",
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 11,
      letterSpacing: 1.2,
      marginBottom: 3
    }
  }, "CREW CODE"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 24,
      letterSpacing: 4,
      fontWeight: 700,
      lineHeight: 1
    }
  }, code)), React.createElement("button", {
    onClick: async () => {
      var url = `${window.location.origin}${window.location.pathname}?crew=${code}`;
      var text = `Join my Plursky crew · code ${code}`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: "Plursky crew",
            text,
            url
          });
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
          return;
        } catch (e) {
          if (e?.name === "AbortError") return;
        }
      }
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        window.plurskyToast?.(`Couldn't copy the link. Your crew code is ${code}.`, {
          error: true
        });
        return;
      }
      window.plurskyToast?.("Crew link copied");
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    },
    style: {
      background: "var(--paper)",
      minHeight: 44,
      minWidth: 64,
      whiteSpace: "nowrap",
      flexShrink: 0,
      border: "none",
      borderRadius: 10,
      padding: "7px 12px",
      cursor: "pointer",
      color: "var(--ink)",
      fontWeight: 700,
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      transition: "all .15s"
    }
  }, copied ? "✓" : "SHARE"), React.createElement("button", {
    onClick: () => {
      sbCrewLeave();
      setJoined(false);
    },
    style: {
      background: "transparent",
      border: "none",
      minHeight: 44,
      flexShrink: 0,
      padding: "7px 4px",
      cursor: "pointer",
      color: "var(--paper)",
      textDecoration: "underline",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2
    }
  }, "LEAVE")), others.length === 0 ? React.createElement("div", {
    style: {
      padding: "13px 14px",
      borderRadius: "var(--rad-md)",
      background: "var(--paper)",
      border: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--ink-2)"
    }
  }, "WAITING FOR CREW"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--ink-2)",
      marginTop: 3,
      lineHeight: 1.45
    }
  }, "Share code ", React.createElement("strong", null, code), " — friends' saved sets appear when they join.")) : React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 7
    }
  }, others.map(([pid, m]) => {
    var ids = savedInLineup(m.artistIds);
    var inCommon = ids.filter(id => state.saved.includes(id)).length;
    var isOpen = expandedPid === pid;
    var ARTISTS = window.ARTISTS || [];
    var STAGES = window.STAGES || [];
    var picks = ids.map(id => ARTISTS.find(a => a.id === id)).filter(Boolean).sort((a, b) => (a.day || 0) - (b.day || 0) || (window.setTimingMin?.(a) && window.setTimingMin?.(b) ? (a.start || "").localeCompare(b.start || "") : window.compareSetsByTime(a, b, STAGES)));
    return React.createElement("div", {
      key: pid,
      style: {
        background: "var(--s2)",
        boxShadow: "var(--e1)",
        border: "none",
        borderRadius: "var(--rad-md)",
        overflow: "hidden"
      }
    }, React.createElement("button", {
      onClick: () => setExpandedPid(isOpen ? null : pid),
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "11px 14px",
        background: "transparent",
        border: "none",
        cursor: "pointer",
        textAlign: "left"
      }
    }, React.createElement("div", {
      style: {
        width: 36,
        height: 36,
        borderRadius: 36,
        background: _presColor(pid),
        color: "var(--ink)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "Instrument Serif, serif",
        fontSize: 17,
        flexShrink: 0
      }
    }, (m.name || "?")[0].toUpperCase()), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 16,
        color: "var(--ink)"
      }
    }, m.name || "Friend"), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--ink-2)",
        marginTop: 2
      }
    }, ids.length, " SETS", inCommon > 0 ? ` · ${inCommon} IN COMMON` : "")), React.createElement("svg", {
      width: "13",
      height: "13",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "var(--ink-2)",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style: {
        flexShrink: 0,
        transition: "transform 0.25s var(--ease-spring)",
        transform: isOpen ? "rotate(90deg)" : "rotate(0deg)"
      }
    }, React.createElement("path", {
      d: "M9 18 L15 12 L9 6"
    }))), isOpen && React.createElement("div", {
      style: {
        padding: "0 14px 12px",
        borderTop: "1px solid var(--line)"
      }
    }, picks.length === 0 ? React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--ink-2)",
        padding: "12px 0"
      }
    }, "NO SETS SAVED YET") : picks.map(a => {
      var st = STAGES.find(s => s.id === a.stage);
      var shared = state.saved.includes(a.id);
      return React.createElement("div", {
        key: a.id,
        style: {
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "7px 0",
          borderBottom: "1px solid var(--line)"
        }
      }, React.createElement("span", {
        style: {
          width: 6,
          height: 6,
          borderRadius: 6,
          background: st?.color || "var(--ink-2)",
          flexShrink: 0
        }
      }), React.createElement("span", {
        style: {
          flex: 1,
          minWidth: 0,
          fontSize: 13,
          color: "var(--ink)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }
      }, a.name), shared && React.createElement("span", {
        className: "mono",
        style: {
          fontSize: 7.5,
          letterSpacing: 1,
          fontWeight: 800,
          color: "var(--horizon)",
          background: "rgba(var(--signal-rgb),0.12)",
          padding: "1px 5px",
          borderRadius: 999
        }
      }, "BOTH"), React.createElement("span", {
        className: "mono",
        style: {
          fontSize: 8,
          letterSpacing: 0.8,
          color: "var(--ink-2)",
          flexShrink: 0
        }
      }, (st?.short || "").toUpperCase(), " · ", window.setTimeLabel ? window.setTimeLabel(a) : window.fmt12 ? window.fmt12(a.start) : a.start));
    })));
  })), others.length > 0 && (() => {
    var _crewShare = async fmt => {
      var crewNames = [myName || "Me"];
      var avs = [{
        initial: (myName || "M")[0].toUpperCase(),
        color: _presColor(myPid)
      }];
      var crewArtistIds = new Set(savedInLineup(state.saved));
      var overlapIds = new Set();
      for (var [pid, m] of others) {
        crewNames.push(m.name || "Friend");
        avs.push({
          initial: (m.name || "F")[0].toUpperCase(),
          color: _presColor(pid)
        });
        for (var id of savedInLineup(m.artistIds)) {
          crewArtistIds.add(id);
          if ((state.saved || []).includes(id)) overlapIds.add(id);
        }
      }
      setMaking(fmt || "png");
      try {
        await window._shareCrewCollage?.({
          crewNames,
          avatars: avs,
          crewArtistIds: [...crewArtistIds],
          overlapIds: [...overlapIds],
          format: fmt,
          totemUrl
        });
      } catch {
        window.plurskyToast?.("Couldn't make it. Try again.", {
          error: true
        });
      } finally {
        setMaking(null);
      }
    };
    return React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        marginTop: 10
      }
    }, React.createElement("button", {
      onClick: () => _crewShare(),
      disabled: !!making,
      style: {
        flex: 1,
        minHeight: 44,
        padding: "11px",
        opacity: making ? 0.6 : 1,
        background: "var(--signal)",
        color: "var(--on-signal)",
        border: "none",
        borderRadius: "var(--rad-sm)",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.4,
        fontWeight: 700
      }
    }, making === "png" ? "MAKING IT…" : "📸 SHARE OUR WEEKEND"), React.createElement("button", {
      onClick: () => _crewShare("gif"),
      disabled: !!making,
      style: {
        minHeight: 44,
        padding: "11px 14px",
        opacity: making ? 0.6 : 1,
        background: "var(--signal)",
        color: "var(--on-signal)",
        border: "none",
        borderRadius: "var(--rad-sm)",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.4,
        fontWeight: 700
      }
    }, making === "gif" ? "MAKING IT…" : "🎬 GIF"));
  })(), others.length > 0 && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 6,
      marginTop: 6
    }
  }, others.map(([pid, m]) => React.createElement("button", {
    key: pid,
    onClick: () => window._shareCrewComparison?.(myName, state, m.name || "Friend", m.artistIds || []),
    className: "mono",
    style: {
      minHeight: 44,
      padding: "8px 11px",
      background: "rgba(var(--signal-rgb),0.08)",
      color: "var(--ink)",
      border: "1px solid rgba(var(--signal-rgb),0.15)",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      textAlign: "left"
    }
  }, "⚔️ SHOWDOWN VS ", (m.name || "FRIEND").toUpperCase()))), React.createElement(CrewChat, {
    code: code,
    myPid: myPid,
    myName: myName
  })));
}
var _stagePresChannel = null;
var _currentPresenceStage = null;
function _crewShareActive() {
  try {
    var s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
    return !!(s && s.active && (!s.expiresAt || s.expiresAt > Date.now()));
  } catch {
    return false;
  }
}
function _syncStageHeadcount() {
  var sid = _myLoc && _myLoc.stageId;
  if (sid) joinStagePresence(sid);else leaveStagePresence();
}
function _stagePresChannelName(stageId) {
  var crew = _presChannelName();
  return crew ? `stage:${crew}:${stageId}` : null;
}
function joinStagePresence(stageId) {
  if (!_sb || !stageId || !_crewShareActive()) {
    leaveStagePresence();
    return;
  }
  var chName = _stagePresChannelName(stageId);
  if (!chName) {
    leaveStagePresence();
    return;
  }
  if (_currentPresenceStage === chName) return;
  if (_stagePresChannel) {
    _stagePresChannel.unsubscribe();
    _stagePresChannel = null;
  }
  _currentPresenceStage = chName;
  var deviceId = localStorage.getItem("plursky-device-id") || (() => {
    var id = `anon_${Math.random().toString(36).slice(2, 8)}`;
    try {
      localStorage.setItem("plursky-device-id", id);
    } catch {}
    return id;
  })();
  _stagePresChannel = _sb.channel(chName, {
    config: {
      presence: {
        key: deviceId
      }
    }
  });
  _stagePresChannel.on("presence", {
    event: "sync"
  }, () => {
    var state = _stagePresChannel.presenceState();
    var count = Object.keys(state).length;
    window.dispatchEvent(new CustomEvent("plursky-presence", {
      detail: {
        stageId,
        count
      }
    }));
  });
  _stagePresChannel.subscribe(async status => {
    if (status === "SUBSCRIBED") {
      await _stagePresChannel.track({
        stage: stageId,
        joined: Date.now()
      });
    }
  });
}
function leaveStagePresence() {
  if (_stagePresChannel) {
    _stagePresChannel.unsubscribe();
    _stagePresChannel = null;
  }
  _currentPresenceStage = null;
}
var _MEDIA_BUCKET = "moment-media";
var _cloudMissing = new Set();
async function sbUploadMomentMedia(photoId, blob) {
  if (!_sb || !photoId || !blob) return false;
  try {
    var user = await sbGetUser();
    if (!user) return false;
    var {
      error
    } = await _sb.storage.from(_MEDIA_BUCKET).upload(`${user.id}/${photoId}`, blob, {
      upsert: true,
      contentType: blob.type || "application/octet-stream"
    });
    if (error) {
      console.warn("[backup] upload failed:", photoId, error.message);
      return false;
    }
    _cloudMissing.delete(photoId);
    return true;
  } catch (e) {
    console.warn("[backup] upload error:", e?.message);
    return false;
  }
}
function _cloudSaysAbsent(error) {
  if (!error) return false;
  var code = error.status ?? error.statusCode ?? error.originalError?.status;
  if (code != null && String(code) === "404") return true;
  return /not[_\s-]?found|no such (?:file|object|key)/i.test(`${error.message || ""} ${error.error || ""}`);
}
async function sbDownloadMomentMedia(photoId) {
  if (!_sb || !photoId || _cloudMissing.has(photoId)) return null;
  var user = await sbGetUser();
  if (!user) return null;
  var {
    data,
    error
  } = await _sb.storage.from(_MEDIA_BUCKET).download(`${user.id}/${photoId}`);
  if (error) {
    if (!_cloudSaysAbsent(error)) throw error;
    _cloudMissing.add(photoId);
    return null;
  }
  if (!data) {
    _cloudMissing.add(photoId);
    return null;
  }
  return data;
}
Object.assign(window, {
  sbUploadMomentMedia,
  sbDownloadMomentMedia,
  AccountCard,
  sbSignInWithSpotify,
  sbSignInWithApple,
  sbDeleteAccount,
  sbSignOut,
  sbGetUser,
  sbPush,
  sbPull,
  sbUseCloudState,
  sbMergeCloud,
  sbOnAuthChange,
  sbNoteSavedChange,
  sbMarkSaved,
  sbMarkRemoved,
  sbPushMoments,
  sbMarkMomentsRemoved,
  _accountMoments,
  _stillTheirs,
  sbPageLeaving: () => _leaving,
  sbGetArtistSaveCounts,
  sbPresenceJoin,
  sbPresenceUpdate,
  sbPresenceLeave,
  sbPresenceRefresh,
  sbOnPresenceChange,
  sbGetMyPresId,
  sbGetPresSnap,
  sbBroadcastRally,
  sbClearRally,
  sbOnRally,
  FriendsCard,
  CrewCard,
  sbGetOrCreateGroupCode,
  sbGroupJoin,
  sbGroupLeave,
  sbGroupUpdate,
  crewSavedLine,
  useCrewMembers,
  sbCrewJoined,
  sbCrewJoin,
  sbCrewLeave,
  sbCrewSendCode,
  sbBeaconNote,
  useCrewMembership,
  sbCrewFetchMessages,
  sbCrewSendMessage,
  sbCrewSubscribeMessages,
  sbCrewReportMessage,
  sbGetBlockedPids,
  sbIsBlocked,
  sbBlockPid,
  sbUnblockPid,
  sbDMRoomCode,
  sbDMThread,
  sbDMSend,
  sbDMId,
  sbDMReady,
  sbOutboxList,
  sbOutboxDrain,
  sbOutboxInit,
  sbGenerateShareToken,
  sbLiveShareStart,
  sbLiveShareUpdate,
  sbLiveShareStop,
  sbLiveShareFetch,
  joinStagePresence,
  leaveStagePresence
});
function _mergeCloudMoments(localIn, cloudMoments, removed) {
  var gone = removed && typeof removed === "object" ? removed : {};
  var local = {
    ...(localIn && typeof localIn === "object" ? localIn : {})
  };
  var added = 0;
  var haveIds = new Set();
  for (var arr of Object.values(local)) if (Array.isArray(arr)) for (var m of arr) if (m && m.id) haveIds.add(m.id);
  for (var night of Object.keys(cloudMoments || {})) {
    var localArr = Array.isArray(local[night]) ? local[night] : [];
    var restored = (Array.isArray(cloudMoments[night]) ? cloudMoments[night] : []).filter(m => m && m.id && !haveIds.has(m.id) && !gone[m.id]);
    for (var _m of restored) haveIds.add(_m.id);
    if (restored.length) {
      local[night] = [...localArr, ...restored];
      added += restored.length;
    }
  }
  return {
    local,
    added
  };
}