// Artist detail — shown as a modal-style pane when state.artist is set

// ── Setlist.fm ─────────────────────────────────────────────────
// setlist.fm doesn't send Access-Control-Allow-Origin, so calling it
// directly from the browser triggers a CORS block — that's why the
// SETLISTS section was permanently empty before v142. We now go through
// the `proxy-setlist` Supabase Edge Function which forwards the request
// server-side (key stored as SETLISTFM_KEY secret) and returns the JSON
// with proper CORS headers.
const SETLISTS_PROXY_URL = "https://pzoijbqsbbwyuyjinjtj.functions.supabase.co/proxy-setlist";

// An act name as printed can carry a set note — "Excision (Detox)", "Wooli
// (Sunset Set)". Every outbound lookup wants the ARTIST, so each fetch helper
// normalises its own input here and no caller can forget to (a second caller
// once sent "Excision (Detox)" to setlist.fm after the first was fixed).
//
// Only a SET NOTE is stripped, never a parenthetical as such: many are part of
// who the act is — "Sunday (1994)", "KAUFMANN (DE)", "Small (danny g luvs u B2B
// Bori)", "DOG BLOOD (SKRILLEX + BOYS NOIZE)". A note says so: it contains the
// word "set" ("Sunset Set", "DJ set", "2 Hour Set"), or is one of the few the
// lineups print without it (Live, Detox, In The Round, "… Classics"), or an
// unbracketed "… performing <album>" billing. Built
// from all 26 parentheticals across the registry, 2026-09-10; the regression
// table lives in scripts/verify.mjs. spotify-api.jsx's searches use this too.
const _LOOKUP_SET_NOTE = /^(?:.*\bsets?\b.*|live|detox|in the round|.*\bclassics\b.*)$/i;
function _lookupName(s) {
  const raw = String(s || "");
  const t = raw.replace(/\s*\(([^)]*)\)\s*/g, (m, inner) => (_LOOKUP_SET_NOTE.test(inner.trim()) ? " " : m))
    .replace(/\s+performing\s.*$/i, "")  // "GZA performing Liquid Swords" (III Points 2026) is GZA
    .replace(/\s+/g, " ").trim();
  return t || raw;
}

// "A b2b B" → one tab per artist — but never split INSIDE a parenthetical:
// "Small (danny g luvs u B2B Bori)" is one act, and the naive split made a
// "Small (danny g luvs u" tab that was then looked up verbatim (#123 review).
function _b2bParts(name) {
  return String(name || "").split(/\s+b2b\s+(?![^()]*\))/i).map(s => s.trim()).filter(Boolean);
}
const _SL_TTL = 24 * 3600000; // cache 24 h
// setlist.fm's own "no setlists" answer, as the proxy passes it through:
// {"code":404,"status":"Not Found","message":"not found",…} with a NUMERIC
// code. A Supabase missing-function 404 is {"code":"NOT_FOUND",…} (a string)
// and must not match. Read live from both routes 2026-12-18.
function _slUpstreamNoResult(body) {
  return !!body && typeof body === "object" && body.code === 404 && body.status === "Not Found";
}
// setlist.fm's own result body, as the proxy passes it through (read live
// 2026-12-19): {"type":"setlists","itemsPerPage":20,"page":1,"total":…,
// "setlist":[…]}. An artist with none is the 404 above, never a 200, so a 200
// without this shape (a captive-portal page, a proxy error object, {}) is not
// a result: it must not cache as "no setlists" for 24 h.
function _slUpstreamSetlists(body) {
  return !!body && typeof body === "object" && body.type === "setlists" && Array.isArray(body.setlist);
}
// v2 cache key — invalidates the empty `[]` arrays stale clients wrote
// while the direct fetch was CORS-failing.
async function fetchSetlists(artistName) {
  artistName = _lookupName(artistName);
  // v3: setlist.fm only has documented song lists for a small minority of
  // DJ/EDM gigs (it's a fan-submitted database — rock acts get transcribed,
  // dance acts mostly don't). Previously we filtered to "must have songs"
  // and returned an empty array for almost every Plursky artist. Now we
  // keep the most-recent setlists regardless of whether anyone wrote down
  // the tracklist; the card renders venue + date + a SETLIST.FM ↗ link as
  // the minimum useful payload, and shows the song list when present.
  // v4 (2026-12-18): v3 cached EVERY 404 as a confirmed empty for 24 h,
  // including a missing or unavailable proxy route. Bumping the key expires
  // those false empties on deploy; a v3 entry is never read again.
  const cacheKey = `setlist_${artistName.toLowerCase().replace(/\W+/g, "_")}_v4`;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _SL_TTL) return c.data;
  } catch {}
  try {
    const res = await fetch(
      `${SETLISTS_PROXY_URL}?artistName=${encodeURIComponent(artistName)}&p=1`,
      // redirect: "error" — the proxy never redirects; a redirected answer
      // (a moved route, a captive portal, a login page) must not reach the
      // 404 branch and be cached as a genuine empty. It rejects as a
      // TypeError, which the catch below rethrows as retryable.
      { headers: { "Accept": "application/json" }, redirect: "error" }
    );
    if (res.redirected || res.type === "opaqueredirect") { const e = new Error("redirect"); e._retry = true; throw e; }
    // setlist.fm answers 404 for an artist it has no setlists for, and the
    // proxy passes that through. That is "none documented", not a failure:
    // every newer act on a lineup showed COULDN'T LOAD with a retry button.
    // But a missing or unavailable proxy route is ALSO a 404 (Supabase sends
    // {"code":"NOT_FOUND",…}), so only setlist.fm's own no-result body counts
    // as a confirmed empty; any other 404 stays a retryable error, uncached.
    if (res.status === 404) {
      let body = null;
      try { body = await res.json(); } catch {}
      if (_slUpstreamNoResult(body)) {
        try { localStorage.setItem(cacheKey, JSON.stringify({ data: [], fetchedAt: Date.now() })); } catch {}
        return [];
      }
    }
    if (!res.ok) { const e = new Error("api"); e._retry = true; throw e; }
    // A 200 counts only with setlist.fm's shape; a non-JSON or foreign body is
    // a retryable error with no cache write.
    let json = null;
    try { json = await res.json(); } catch {}
    if (!_slUpstreamSetlists(json)) throw Object.assign(new Error("shape"), { _retry: true });
    // Prefer setlists with songs (they're more useful), but accept gig-only
    // entries too. Sort with-songs first so the section leads with the
    // richest data, then top up with venue-only entries to fill the slot.
    const all = json.setlist;
    const withSongs = all.filter(s => (s.sets?.set || []).some(set => (set.song || []).length > 0));
    const venueOnly = all.filter(s => !(s.sets?.set || []).some(set => (set.song || []).length > 0));
    const lists = [...withSongs.slice(0, 3), ...venueOnly.slice(0, Math.max(0, 5 - withSongs.length))].slice(0, 5);
    try { localStorage.setItem(cacheKey, JSON.stringify({ data: lists, fetchedAt: Date.now() })); } catch {}
    return lists;
  } catch (e) { if (e?._retry || e instanceof TypeError) throw e; return []; }
}

// setlist.fm dates are "dd-MM-yyyy"; sort newest first without parsing
// through Date (no timezone shift). Undated entries go last.
function _slNewestFirst(list) {
  const key = (sl) => { const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(sl?.eventDate || ""); return m ? `${m[3]}${m[2]}${m[1]}` : ""; };
  return list.slice().sort((a, b) => key(b).localeCompare(key(a)));
}
// The place after the city. setlist.fm's stateCode is a postal code only in
// the US and Canada ("NV", "BC"); elsewhere it is an internal number or code
// ("11" for Pärnu, "DIF" for Mexico City), so show the country's name there.
function _slRegion(city) {
  if (!city) return "";
  const cc = city.country?.code || "";
  const sc = city.stateCode || "";
  if ((cc === "US" || cc === "CA") && /^[A-Z]{2}$/.test(sc)) return sc;
  return city.country?.name || cc || "";
}
function _slDate(d) {
  // "17-05-2024" → "May 17, 2024"
  const [day, m, y] = d.split("-");
  return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m-1]} ${+day}, ${y}`;
}
function _slIsThisFestival(sl) {
  const v = (sl.venue?.name || "").toLowerCase();
  const c = (sl.venue?.city?.name || "").toLowerCase();
  const brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
  const loc = (FESTIVAL_CONFIG.locationShort || FESTIVAL_CONFIG.location || "").toLowerCase();
  if (brand && v.includes(brand)) return true;
  if (brand === "edc") {
    return v.includes("las vegas motor") || v.includes("kinetic") ||
      v.includes("cosmic") || v.includes("circuit") ||
      (v.includes("las vegas") && c.includes("las vegas"));
  }
  if (brand === "acl") {
    return v.includes("zilker") || v.includes("austin city limits") ||
      (c.includes("austin") && v.includes("park"));
  }
  return loc && (v.includes(loc) || c.includes(loc));
}

// ── YouTube ────────────────────────────────────────────────────
// Free API key (quota: 10 000 units/day) at https://console.cloud.google.com
// Enable "YouTube Data API v3", create an API key, paste below.
//
// SECURITY: this key ships in the bundle and is therefore public. To stop
// strangers from burning your daily quota, restrict it in Google Cloud
// Console → APIs & Services → Credentials → (this key) → Application
// restrictions → HTTP referrers → allow:
//     https://plursky.com/*
//     capacitor://localhost/*
// and under API restrictions, limit it to "YouTube Data API v3" only.
const YOUTUBE_KEY = "AIzaSyDl2DjwIVG-cTN-KBaJkMNmtFRKVLvPLOo";
const _YT_TTL = 24 * 3600000;

function _parseDuration(iso) {
  const m = (iso || "").match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (parseInt(m[1] || 0) * 60 + parseInt(m[2] || 0)) + (parseInt(m[3] || 0) / 60);
}

async function fetchYouTubeSet(artistName) {
  artistName = _lookupName(artistName);
  if (!YOUTUBE_KEY) return null;
  const cacheKey = `yt_${artistName.toLowerCase().replace(/\W+/g, "_")}_v2`;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _YT_TTL) return c.data;
  } catch {}
  try {
    const q = encodeURIComponent(`${artistName} live set full`);
    const res = await fetch(
      `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${q}&key=${YOUTUBE_KEY}`
    );
    if (!res.ok) { const e = new Error("api"); e._retry = true; throw e; }
    const json = await res.json();
    const items = (json.items || []).filter(i => i.id?.videoId);
    if (!items.length) return null;

    const ids = items.map(i => i.id.videoId).join(",");
    const statsRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${ids}&key=${YOUTUBE_KEY}`
    );
    const statsMap = {};
    if (statsRes.ok) {
      const sj = await statsRes.json();
      (sj.items || []).forEach(v => {
        statsMap[v.id] = {
          views: parseInt(v.statistics?.viewCount || "0"),
          durationMin: _parseDuration(v.contentDetails?.duration),
        };
      });
    }

    const brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
    const scored = items.map(i => {
      const t = (i.snippet?.title || "").toLowerCase();
      const relevance = (brand && t.includes(brand) ? 4 : 0)
        + (t.includes("festival") ? 2 : 0)
        + (t.includes("live") ? 1 : 0);
      const st = statsMap[i.id.videoId] || { views: 0, durationMin: 0 };
      const durBonus = st.durationMin > 50 ? 6 : st.durationMin > 20 ? 4 : st.durationMin > 10 ? 1 : 0;
      const viewBonus = st.views > 0 ? Math.log10(st.views) : 0;
      return { i, score: relevance * 3 + durBonus + viewBonus, stats: st };
    });
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0];
    const data = {
      videoId: best.i.id.videoId,
      title: best.i.snippet?.title || "",
      thumbnail: best.i.snippet?.thumbnails?.high?.url || best.i.snippet?.thumbnails?.default?.url || "",
      views: best.stats.views,
      durationMin: Math.round(best.stats.durationMin),
    };
    try { localStorage.setItem(cacheKey, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
    return data;
  } catch (e) { if (e?._retry || e instanceof TypeError) throw e; return null; }
}

// ── Mixcloud ───────────────────────────────────────────────────
// Free public API — no key required.
const _MC_TTL = 24 * 3600000;

const _mixWords = t => ` ${String(t || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ø/g, "o").replace(/\$/g, "s").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
function _mixNames(item, artistName) {
  const n = _mixWords(artistName), user = (item && item.user) || {};
  if (!n.trim()) return false;
  // An uploader may close the name up ("ChrisLake"); only the whole of it counts.
  const joined = t => _mixWords(t).replace(/ /g, "");
  return _mixWords(item && item.name).includes(n) || _mixWords(user.name).includes(n)
    || joined(user.name) === joined(artistName) || joined(user.username) === joined(artistName);
}
async function fetchMixcloud(artistName) {
  artistName = _lookupName(artistName);
  const cacheKey = `mc_${artistName.toLowerCase().replace(/\W+/g, "_")}_v3`;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _MC_TTL) return c.data;
  } catch {}
  try {
    const fetchItems = async (query) => {
      const res = await fetch(`https://api.mixcloud.com/search/?q=${encodeURIComponent(query)}&type=cloudcast&limit=15`);
      if (!res.ok) return [];
      const json = await res.json();
      return json.data || [];
    };
    const _brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
    const _loc = (FESTIVAL_CONFIG.locationShort || "").toLowerCase();
    let items = await fetchItems(`${artistName} ${FESTIVAL_CONFIG.brand || "festival"}`);
    // Mixcloud's search is loose: "Kofla" also returns "Dj Kofland". Keep only
    // mixes whose title or uploader has the artist's whole name.
    items = items.filter(it => _mixNames(it, artistName));
    if (!items.length) items = (await fetchItems(artistName)).filter(it => _mixNames(it, artistName));
    if (!items.length) return [];
    const an = artistName.toLowerCase();
    const now = Date.now();
    const scored = items.map(item => {
      const t = (item.name || "").toLowerCase();
      const u = (item.user?.name || "").toLowerCase();
      const plays = item.play_count || 0;
      const ageYears = (now - new Date(item.created_time || 0).getTime()) / (365.25 * 24 * 3600000);
      return {
        item,
        score: (_brand && t.includes(_brand) ? 4 : 0) +
               (_loc && t.includes(_loc)     ? 3 : 0) +
               (t.includes("live")       ? 2 : 0) +
               (t.includes("set")        ? 1 : 0) +
               (u.includes(an) || t.includes(an) ? 2 : 0) +
               Math.min(Math.log10(plays + 1), 5) +
               (ageYears < 1 ? 3 : ageYears < 2 ? 2 : ageYears < 3 ? 1 : 0),
      };
    });
    scored.sort((a, b) => b.score - a.score);
    const data = scored.slice(0, 4).map(s => ({
      key:       s.item.key,
      name:      s.item.name || "",
      url:       s.item.url  || "",
      thumbnail: s.item.pictures?.large || s.item.pictures?.medium || null,
      user:      s.item.user?.name || "",
      duration:  s.item.audio_length || s.item.cloudcast_length || 0,
      plays:     s.item.play_count   || 0,
    }));
    try { localStorage.setItem(cacheKey, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
    return data;
  } catch { return []; }
}

function _mcDur(s) {
  if (!s) return "";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function _mcFmt(n) {
  if (n >= 1_000_000) return `${(n/1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${Math.round(n/1_000)}K`;
  return n ? String(n) : "";
}

// ── Genre validation ───────────────────────────────────────────
// Catches API name collisions (e.g. "Westend" the house DJ vs "Westend"
// the rock band). When the lineup genre is electronic, the external
// metadata MUST also look electronic — otherwise reject the result.
const _ELECTRONIC_KEYWORDS = [
  "electronic", "dance", "edm", "house", "techno", "trance", "dubstep",
  "drum and bass", "dnb", "drum & bass", "bass", "garage", "hardstyle",
  "breakbeat", "acid", "trap", "electro", "club", "rave", "psytrance",
  "tech", "ambient", "downtempo", "progressive", "synthwave", "jungle",
  "future bass", "moombahton", "nu-disco", "disco", "phonk", "riddim",
  "hardcore", "happy hardcore", "uk garage", "dance-pop", "synth",
];

function _isElectronic(text) {
  if (!text) return false;
  const lower = String(text).toLowerCase();
  return _ELECTRONIC_KEYWORDS.some(k => lower.includes(k));
}

function _validateGenreMatch(lineupGenre, ...externalFields) {
  if (!_isElectronic(lineupGenre)) return true; // non-electronic lineup, skip
  return externalFields.some(_isElectronic);
}

// TheAudioDB is not a source (its free-API terms; lane ruling 2026-09-24), and
// neither is the iTunes Search API, whose artwork is only "to promote store
// content", beside a store badge. Artist photos come from the cache, then
// Spotify under its 24 h rule, then the gradient.

// ── Last.fm ────────────────────────────────────────────────────
// Free API key at https://www.last.fm/api/account/create
const LASTFM_KEY = "aae1625166e1c4fa3197ef44774c4ead";
const _LFM_TTL = 24 * 3600000;

async function fetchLastfm(artistName, lineupGenre) {
  artistName = _lookupName(artistName);
  if (!LASTFM_KEY) return null;
  const cacheKey = `lfm_${artistName.toLowerCase().replace(/\W+/g, "_")}_v2`;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _LFM_TTL) return c.data;
  } catch {}
  try {
    const base = `https://ws.audioscrobbler.com/2.0/?format=json&api_key=${LASTFM_KEY}`;
    const enc  = encodeURIComponent(artistName);
    const [infoRes, simRes, topRes] = await Promise.all([
      fetch(`${base}&method=artist.getinfo&artist=${enc}`),
      fetch(`${base}&method=artist.getsimilar&artist=${enc}&limit=5`),
      fetch(`${base}&method=artist.gettoptracks&artist=${enc}&limit=20`),
    ]);
    const infoJson = infoRes.ok ? await infoRes.json() : null;
    const simJson  = simRes.ok  ? await simRes.json()  : null;
    const topJson  = topRes.ok  ? await topRes.json()  : null;

    const info    = infoJson?.artist;
    const similar = (simJson?.similarartists?.artist || []).slice(0, 5);

    // Reject name collisions: if lineup is electronic, Last.fm tags/bio must look electronic too
    const lfmTagText = (info?.tags?.tag || []).map(t => t.name).join(" ");
    if (info && !_validateGenreMatch(lineupGenre, lfmTagText, info?.bio?.summary)) {
      try { localStorage.setItem(cacheKey, JSON.stringify({ data: null, fetchedAt: Date.now() })); } catch {}
      return null;
    }

    // Listeners / play count
    const listeners  = parseInt(info?.stats?.listeners  || "0", 10);
    const playcount  = parseInt(info?.stats?.playcount  || "0", 10);

    // Top tags (skip generic ones)
    const SKIP = new Set(["seen live","male vocalists","all","pop"]);
    const tags = (info?.tags?.tag || [])
      .map(t => t.name)
      .filter(t => !SKIP.has(t.toLowerCase()))
      .slice(0, 5);

    // Bio summary — strip Last.fm attribution footer
    const rawBio = info?.bio?.summary || "";
    const bio = rawBio.replace(/<a[^>]*>.*?<\/a>/gi, "").replace(/<[^>]+>/g, "").trim().split("\n")[0].slice(0, 280);

    // Top track names for setlist highlighting (works without Spotify)
    const topTrackNames = (topJson?.toptracks?.track || [])
      .map(t => (t.name || "").toLowerCase())
      .filter(Boolean);

    const data = { listeners, playcount, tags, bio, similar, topTrackNames, url: info?.url || null };
    try { localStorage.setItem(cacheKey, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
    return data;
  } catch { return null; }
}

// L4 artist-page pops. Genre chips speak the landing state chip's language
// (Item 6 .landing-chip-accent): no fill, accent text, accent outline. A stat
// card keeps its own elevation and gains a thin accent rule along the bottom.
const _ACCENT_CHIP = {
  fontSize: 9, padding: "4px 10px", borderRadius: 999, fontWeight: 600,
  background: "transparent", border: "1.5px solid var(--acc)", color: "var(--acc-ink)",
};
const _STAT_CARD_SHADOW = "var(--e1), inset 0 -2px 0 var(--acc-55)";

function _fmtCount(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `${Math.round(n / 1_000)}K`;
  return String(n);
}

// ── Ticketmaster ───────────────────────────────────────────────
// Free key (5 000 calls/day) at https://developer.ticketmaster.com
const TICKETMASTER_KEY = "GKAPS1SP4GIKOCNfR5iTDyzqR0G2yuxE";
const _TM_TTL = 6 * 3600000; // cache 6 h (events change more often)

async function fetchTicketmaster(artistName) {
  artistName = _lookupName(artistName);
  if (!TICKETMASTER_KEY) return null;
  const cacheKey = `tm_${artistName.toLowerCase().replace(/\W+/g, "_")}_v1`;
  try {
    const c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _TM_TTL) return c.data;
  } catch {}
  try {
    const res = await fetch(
      `https://app.ticketmaster.com/discovery/v2/events.json` +
      `?keyword=${encodeURIComponent(artistName)}&classificationName=music` +
      `&sort=date,asc&size=6&apikey=${TICKETMASTER_KEY}`
    );
    if (!res.ok) { const e = new Error("api"); e._retry = true; throw e; }
    const json = await res.json();
    const events = (json._embedded?.events || []).map(ev => {
      const venue = ev._embedded?.venues?.[0] || {};
      const city  = venue.city?.name || "";
      const state = venue.state?.stateCode || venue.country?.countryCode || "";
      return {
        name:     ev.name,
        date:     ev.dates?.start?.localDate || "",
        time:     ev.dates?.start?.localTime || "",
        venueName: venue.name || "",
        location: [city, state].filter(Boolean).join(", "),
        url:      ev.url || null,
      };
    }).filter(ev => ev.date); // drop events with no date
    const data = events.slice(0, 5);
    try { localStorage.setItem(cacheKey, JSON.stringify({ data, fetchedAt: Date.now() })); } catch {}
    return data;
  } catch (e) { if (e?._retry || e instanceof TypeError) throw e; return []; }
}

// ── Ticketmaster affiliate (Impact) ───────────────────────────
// OFF until Jake pastes the tracking-link base from his Impact account
// (Ticketmaster Global Affiliate Program, joined through app.impact.com):
// the deep-link prefix ending in /c/<partner>/<ad>/<program>. Empty = every
// TICKETS link stays the plain ticketmaster URL, exactly as before.
const TM_AFFILIATE_BASE = "";
const _TM_AFF_BASE_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/c\/\d+\/\d+\/\d+$/i;
const _TM_HOST_RE = /(^|\.)ticketmaster\.(com|ca|co\.uk|ie|com\.au|com\.mx|de|nl|be|es|fr|it|at|ch|dk|no|se|fi|pl|co\.nz|ae)$/i;

// Wraps a ticketmaster.* event URL in the Impact deep link, tagged with
// where in the app the tap came from (subId1). Anything else - no base, a
// malformed base, a non-https URL, a non-Ticketmaster host - comes back
// unchanged, so a bad paste can never break a ticket link.
function tmAffiliateUrl(url, subId, base = TM_AFFILIATE_BASE) {
  if (!url || !base || !_TM_AFF_BASE_RE.test(base)) return url;
  let u;
  try { u = new URL(url); } catch { return url; }
  if (u.protocol !== "https:" || !_TM_HOST_RE.test(u.hostname)) return url;
  const sub = String(subId || "plursky").replace(/[^a-z0-9_-]/gi, "_").slice(0, 64);
  return `${base}?u=${encodeURIComponent(u.href)}&subId1=${encodeURIComponent(sub)}`;
}

function _tmDate(d) {
  // "2026-08-14" → "Aug 14, 2026"
  const [y, m, day] = d.split("-");
  return `${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][+m-1]} ${+day}, ${y}`;
}

const ARTIST_NOTES_KEY = "artist_notes_v1";
let _noteSyncTimer = null;
function _getArtistNotes() {
  try { return JSON.parse(localStorage.getItem(ARTIST_NOTES_KEY) || "{}"); }
  catch { return {}; }
}

// ── Spider web — radial similar-artist visualization ──────────
// Pure SVG geometry (no D3, no physics). Dark card so stage colors
// pop. EDC-matched nodes are tappable and open that artist's card.
function SpiderWeb({ currentArtist, currentStage, similar, onSelectArtist }) {
  const W = 300, H = 272;
  const cx = W / 2, cy = 122;
  const R = 98;

  const nodes = similar.slice(0, 6).map((s, i, arr) => {
    const angle = (i / arr.length) * Math.PI * 2 - Math.PI / 2;
    const sn = s.name.toLowerCase().trim();
    const edcArtist = ARTISTS.find(ar => {
      const an = ar.name.toLowerCase().trim();
      if (nameLookupHeld(ar.name)) return false;   // a shared name is not this act
      return an === sn || an.includes(sn) || sn.includes(an);
    });
    const edcStage = edcArtist ? STAGES.find(st => st.id === edcArtist.stage) : null;
    return {
      name: s.name,
      x: cx + Math.cos(angle) * R,
      y: cy + Math.sin(angle) * R,
      edcArtist, edcStage,
    };
  });

  const edcCount = nodes.filter(n => n.edcArtist).length;
  // Names are never cut (lane ruling 2026-09-26): a long one breaks over two
  // lines at the space nearest its middle instead of losing its end.
  const twoLines = (str, max) => {
    const n = actDisplayName(str);
    if (n.length <= max || !n.includes(" ")) return [n];
    const mid = n.length / 2; let best = -1;
    for (let i = 0; i < n.length; i++) if (n[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    return [n.slice(0, best), n.slice(best + 1)];
  };

  return (
    <div className="duo-card" style={{ padding: "14px 12px 8px", marginBottom: 18 }}>
      <div style={{ marginBottom: 6, padding: "0 4px" }}>
        <span className="duo-label duo-ink3" style={{ display: "block" }}>
          Similar artists
        </span>
        {edcCount > 0 && (
          <span className="duo-body-s duo-acc" style={{ display: "block", marginTop: 4, fontWeight: 650 }}>
            {edcCount} also at {FESTIVAL_CONFIG.brand || FESTIVAL_CONFIG.shortName || "this festival"} — tap to explore
          </span>
        )}
      </div>

      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", overflow: "visible" }}>
        <defs>
          {nodes.filter(n => n.edcStage).map((n, i) => (
            <radialGradient key={`rg${i}`} id={`spkGrad${i}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--text-3)" stopOpacity="0.28"/>
              <stop offset="100%" stopColor="var(--text-3)" stopOpacity="0"/>
            </radialGradient>
          ))}
        </defs>

        {/* Connection lines */}
        {nodes.map((n, i) => (
          <line key={`l${i}`} x1={cx} y1={cy} x2={n.x} y2={n.y}
            stroke={n.edcStage ? "var(--line-2)" : "rgba(var(--ink-rgb),0.07)"}
            strokeWidth={n.edcStage ? 1.4 : 0.8}
            opacity={n.edcStage ? 0.5 : 1}
            strokeDasharray={n.edcStage ? undefined : "2.5 4"}
          />
        ))}

        {/* Soft glow halos on EDC nodes */}
        {nodes.map((n, i) => n.edcStage && (
          <circle key={`h${i}`} cx={n.x} cy={n.y} r={34}
            fill={`url(#spkGrad${nodes.filter(x => x.edcStage).indexOf(n)})`}
          />
        ))}

        {/* Center node */}
        <circle cx={cx} cy={cy} r={32} fill={"var(--signal)"}/>
        <circle cx={cx} cy={cy} r={37} fill="none" stroke={"var(--signal)"} strokeWidth={1} opacity={0.3}/>
        {(() => { const ln = twoLines(currentArtist.name, 10); return (
          <text x={cx} y={cy - (ln.length - 1) * 5} textAnchor="middle" dominantBaseline="middle"
            fill="var(--on-signal)" fontSize={ln.length > 1 || currentArtist.name.length > 10 ? 8 : 9}
            fontFamily="Geist Mono, monospace" fontWeight="700">
            {ln.map((t, i) => <tspan key={i} x={cx} dy={i ? 10 : 0}>{t}</tspan>)}
          </text>); })()}

        {/* Peripheral nodes */}
        {nodes.map((n, i) => {
          const r = n.edcArtist ? 21 : 14;
          const labelY = n.y + r + 13;
          const dayLabel = n.edcArtist ? DAYS.find(d => d.n === n.edcArtist.day)?.label : null;
          return (
            <g key={`n${i}`}
              onClick={() => n.edcArtist && onSelectArtist(n.edcArtist.id)}
              style={{ cursor: n.edcArtist ? "pointer" : "default" }}
            >
              {/* Invisible tap target */}
              {n.edcArtist && <circle cx={n.x} cy={n.y} r={38} fill="transparent"/>}

              {/* Node */}
              <circle cx={n.x} cy={n.y} r={r}
                fill={n.edcStage ? "var(--paper-3)" : "rgba(var(--ink-rgb),0.07)"}
                stroke={n.edcStage ? "none" : "rgba(var(--ink-rgb),0.22)"}
                strokeWidth={1}
              />
              {/* Outer ring on EDC nodes */}
              {n.edcStage && (
                <circle cx={n.x} cy={n.y} r={r + 6}
                  fill="none" stroke="var(--line-2)" strokeWidth={0.9} opacity={0.35}
                />
              )}

              {/* Artist name */}
              <text x={n.x} y={labelY} textAnchor="middle"
                fill={n.edcStage ? "var(--ink)" : "var(--text-2)"}
                fontSize={7.5} fontFamily="Geist Mono, monospace"
                fontWeight={n.edcStage ? "600" : "400"}
              >
                {twoLines(n.name, 13).map((t, i) => <tspan key={i} x={n.x} dy={i ? 9 : 0}>{t}</tspan>)}
              </text>

              {/* Stage · Day under EDC matches */}
              {n.edcStage && dayLabel && (
                <text x={n.x} y={labelY + 11 + (twoLines(n.name, 13).length - 1) * 9} textAnchor="middle"
                  fill="var(--text-2)" fontSize={7}
                  fontFamily="Geist Mono, monospace" fontWeight="700"
                >
                  {n.edcStage.short} · {dayLabel}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function ShareArtistButton({ artist, backed }) {
  const [copied, setCopied] = React.useState(false);
  const handleShare = () => {
    // ?f= too: without it the link opens in whichever festival the friend
    // last had active, where this artist id may not exist.
    const fid = (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG.id) || "";
    const url = `${window.location.origin}${window.location.pathname}?${fid ? `f=${encodeURIComponent(fid)}&` : ""}artist=${encodeURIComponent(artist.id)}`;
    if (navigator.share) {
      navigator.share({ title: artist.name + " @ " + (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name), url }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }).catch(() => {});
    }
  };
  return (
    <button onClick={handleShare} aria-label={copied ? "Link copied" : "Share artist"} className="hit" style={{
      width: 32, height: 32, borderRadius: 32,
      background: copied ? "rgba(var(--signal-rgb),0.85)" : backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.15)",
      backdropFilter: "blur(8px)",
      border: "1px solid rgba(var(--ink-rgb),0.3)",
      color: "var(--ink)", cursor: "pointer", fontSize: 14,
      display: "flex", alignItems: "center", justifyContent: "center",
      transition: "background 0.2s",
    }}>
      {copied ? "✓" : (
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
          <path d="M8.59 13.51 L15.42 17.49"/><path d="M15.41 6.51 L8.59 10.49"/>
        </svg>
      )}
    </button>
  );
}

// Per-artist photo/video strip — the start of the per-artist memories
// rewatch loop. Pulls every moment whose artistId matches and shows up to
// 6 thumbnails in a horizontal scroll. Tap a thumbnail → Memories tab,
// scrolled to the right night. Tap VIEW ALL → same. Hidden entirely when
// the user has no moments tagged to this artist, so it's zero visual
// noise for the long tail.
//
// Relies on three globals from spotify.jsx (loaded after artist.jsx but
// resolved at render-time, not parse-time): _readMoments, useMomentPhoto,
// and the existing { tab: "memories", memoriesNight: n } setState pattern.
function _YourMomentThumb({ moment, accent, onClick, style: overrideStyle }) {
  // Videos resolve to their poster frame (never a live <video>); photos as before.
  const thumb = useMomentThumb(moment), { url } = thumb;
  return (
    <button onClick={onClick} aria-label="Open moment" style={{
      width: 76, height: 76, flexShrink: 0,
      borderRadius: "var(--rad-sm)", overflow: "hidden",
      background: "var(--paper-2)",
      border: `1px solid rgba(var(--signal-rgb),0.13)`,
      padding: 0, cursor: "pointer", position: "relative",
      ...overrideStyle,
    }}>
      {(url || thumb.noPoster) ? (
        moment.kind === "video" ? (
          <>
            <_ThumbMedia moment={moment} thumb={thumb}/>
            <span aria-hidden="true" style={{
              position: "absolute", inset: 0, display: "flex",
              alignItems: "center", justifyContent: "center",
              color: "var(--ink)", fontSize: 18,
              textShadow: "0 1px 4px rgba(var(--shade-rgb),0.7)",
              pointerEvents: "none",
            }}>▶</span>
          </>
        ) : (
          <img src={url} alt="" style={{
            width: "100%", height: "100%", objectFit: "cover", display: "block",
          }}/>
        )
      ) : (
        <span className="mono" style={{
          position: "absolute", inset: 0, display: "flex",
          alignItems: "center", justifyContent: "center",
          fontSize: 8, letterSpacing: 1.2, color: "var(--ink-2)", fontWeight: 700,
        }}>···</span>
      )}
    </button>
  );
}

function YourPhotosStrip({ artistId, night, accent, onOpen, artistObj, onOpenMap }) {
  // Re-read when the Memories tab updates moments. Cheap (~hundreds of
  // bytes from localStorage) and avoids prop-drilling through the artist
  // screen. The "plursky-moments-change" event is dispatched by
  // handleUpdate / handleAdd / handleDelete in MemoriesScreen — see those
  // for the matching dispatcher (added in v153).
  const [moments, setMoments] = React.useState(() => {
    try { return _readMoments(); } catch { return {}; }
  });
  React.useEffect(() => {
    const refresh = () => { try { setMoments(_readMoments()); } catch {} };
    window.addEventListener("plursky-moments-change", refresh);
    // Also refresh when this screen re-mounts, in case moments changed
    // in another tab/window.
    refresh();
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  const mine = React.useMemo(() => {
    // Scope to the ACTIVE festival before matching. Artist ids are
    // festival-local (`k24` exists in more than one lineup), so an unscoped
    // match would pull another festival's moments onto this hero.
    const scoped = (typeof _activeMoments === "function") ? _activeMoments(moments) : moments;
    const out = [];
    for (const n of Object.keys(scoped)) {
      for (const m of (scoped[n] || [])) {
        if (m.artistId === artistId) out.push(m);
      }
    }
    // Newest first so the most recent capture is leftmost.
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [moments, artistId]);

  // Tapping your own photo used to bounce to the Memories tab at that night —
  // you lost the artist you were looking at and had to find the shot again.
  // Open it here instead, on the moment you actually tapped.
  const [lightbox, setLightbox] = React.useState(null);
  const openAt = (i) => setLightbox({ moments: mine, index: i });
  const updateMoment = (mom, patch) => {
    try {
      const all = _readMoments();
      for (const n of Object.keys(all)) {
        all[n] = (all[n] || []).map(m => m.id === mom.id ? { ...m, ...patch } : m);
      }
      _writeMoments(all);            // fires plursky-moments-change + cloud push
      setLightbox(lb => lb ? { ...lb, moments: lb.moments.map(m => m.id === mom.id ? { ...m, ...patch } : m) } : lb);
    } catch {}
  };

  // EMPTY STATE. This returned null, so an artist you filmed nothing at
  // rendered NOTHING — no prompt, no hint that the feature exists at all. The
  // set time and stage are the useful thing to show instead: the answer to
  // "why don't I have anything here" is usually "you haven't gone yet".
  if (mine.length === 0) {
    // The set card at the top of the page carries the stage and time, so
    // the empty state is one quiet line that says the feature exists.
    return (
      // L4: an invitation, never fake content. A dashed accent outline and
      // the accent camera say "this fills up"; no placeholder thumbnails.
      <div data-artist-moments-empty style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18, padding: "10px 14px", border: "1.5px dashed var(--acc-55)", borderRadius: "var(--rad-md)" }}>
        <svg data-artist-moments-glyph aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, color: "var(--acc-ink)" }}>
          <path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>
        </svg>
        <div style={{ minWidth: 0 }}>
          <div className="duo-sect">Your moments</div>
          <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)", marginTop: 2 }}>Photos and clips from this set will show here.</div>
        </div>
      </div>
    );
  }
  const preview = mine.slice(0, 8);
  const more = mine.length - preview.length;
  const vids = mine.filter(m => m.kind === "video").length;
  return (
    <div style={{
      marginBottom: 18, borderRadius: 16, overflow: "hidden",
      background: "var(--night)", color: "var(--ink)",
      boxShadow: `0 0 24px rgba(var(--signal-rgb),0.13), inset 0 1px 0 rgba(var(--ink-rgb),0.06)`,
    }}>
      <div style={{ padding: "14px 16px 10px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 2 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{
              width: 6, height: 6, borderRadius: "50%", background: accent,
              boxShadow: `0 0 8px ${accent}`,
            }} />
            <span className="mono" style={{ fontSize: 9, letterSpacing: 1.6, fontWeight: 700, color: "var(--signal-ink)" }}>
              YOUR MOMENTS
            </span>
          </div>
          <button onClick={() => onOpen(night)} className="mono" style={{
            background: "rgba(var(--ink-rgb),0.08)", border: "1px solid rgba(var(--ink-rgb),0.1)",
            borderRadius: 999, padding: "4px 10px", cursor: "pointer",
            color: "var(--text-3)", fontSize: 8, letterSpacing: 1.2, fontWeight: 700,
          }}>VIEW ALL →</button>
        </div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 8, marginTop: 4 }}>
          <span className="serif" style={{ fontSize: 20, color: "var(--ink)" }}>{mine.length}</span>
          <span style={{ fontSize: 10, color: "var(--text-3)" }}>
            {mine.length === 1 ? "memory" : "memories"}{vids > 0 ? ` · ${vids} video${vids > 1 ? "s" : ""}` : ""}
          </span>
        </div>
      </div>

      <div className="no-scrollbar" style={{
        display: "flex", gap: 6, overflowX: "auto", padding: "0 16px 12px",
        scrollbarWidth: "none", WebkitOverflowScrolling: "touch",
      }}>
        {preview.map((m, i) => (
          <_YourMomentThumb key={m.id} moment={m} accent={accent} onClick={() => openAt(i)}
            style={{
              width: 82, height: 110, borderRadius: 8,
              border: `1px solid rgba(var(--ink-rgb),0.08)`,
              boxShadow: i === 0 ? `0 0 12px rgba(var(--signal-rgb),0.2)` : undefined,
            }} />
        ))}
        {more > 0 && (
          <button onClick={() => onOpen(night)} className="mono" aria-label={`View all ${mine.length} moments`} style={{
            width: 82, height: 110, flexShrink: 0, borderRadius: 8,
            background: "rgba(var(--ink-rgb),0.04)",
            border: "1px solid rgba(var(--ink-rgb),0.08)", color: "var(--signal-ink)",
            cursor: "pointer", fontSize: 13, fontWeight: 700,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>+{more}</button>
        )}
      </div>

      {artistObj && mine.length > 0 && (
        <div style={{
          display: "flex", gap: 8, padding: "0 16px 14px",
        }}>
          <button
            onClick={() => window._shareArtistCollage?.(artistObj, mine)}
            className="mono"
            style={{
              flex: 1, padding: "8px 0", borderRadius: 8,
              background: `rgba(var(--signal-rgb),0.09)`, border: `1px solid rgba(var(--signal-rgb),0.25)`,
              color: "var(--signal-ink)", cursor: "pointer",
              fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            }}>SHARE COLLAGE</button>
          <button
            onClick={() => window._shareArtistCollage?.(artistObj, mine, "gif")}
            className="mono"
            style={{
              flex: 1, padding: "8px 0", borderRadius: 8,
              background: "rgba(var(--signal-rgb),0.15)", border: "1px solid rgba(var(--signal-rgb),0.35)",
              color: "var(--signal-ink)", cursor: "pointer",
              fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            }}>CREATE GIF</button>
        </div>
      )}
      {artistObj && mine.length > 0 && (
        <div style={{ padding: "0 16px 14px" }}>
          {/* "My {artist} set" — every clip tagged to this act, one tap. */}
          <button
            onClick={() => window._shareScopedRecap?.({ scope: "artist", artist: artistObj, moments: mine })}
            style={{
              width: "100%", minHeight: 44, padding: "0 16px", borderRadius: "var(--rad-md)",
              background: "var(--signal)", border: "none", color: "var(--on-signal)", cursor: "pointer",
              fontSize: 15, lineHeight: "20px", fontWeight: 600, fontFamily: "inherit",
            }}>My {artistObj.name} set</button>
        </div>
      )}
      {lightbox && typeof MomentLightbox === "function" && (
        <MomentLightbox
          moments={lightbox.moments}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onIndexChange={(i) => setLightbox(lb => lb ? { ...lb, index: i } : lb)}
          onArtistClick={() => setLightbox(null)}
          onUpdate={updateMoment}
        />
      )}
    </div>
  );
}

function _genreToVfx(genre) {
  const g = (genre || "").toLowerCase();
  if (/trance|psy|progressive/.test(g))           return "laser";
  if (/dubstep|bass|dnb|drum/.test(g))             return "strobe";
  if (/house|disco|afro|garage/.test(g))            return "haze";
  if (/techno|industrial|electro/.test(g))          return "grid";
  if (/hardstyle|hardcore|hard dance/.test(g))      return "pyro";
  if (/rock|indie|alternative|punk/.test(g))        return "spotlight";
  if (/hip.?hop|r&b|rap|trap/.test(g))              return "neon";
  if (/country|folk|americana/.test(g))             return "amber";
  return "glow";
}

function ArtistAtmosphere({ genre, stageColor, tier }) {
  const { active: bsActive } = useBatterySaver();
  const prefersReduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (bsActive || prefersReduced) return null;

  const intense = tier === 3;

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 1 }}>

      {/* Breathing color wash — two overlapping gradients that pulse
          at different rates, creating a slow-moving ambient light effect
          like stage wash lights cycling. This is the signature motion. */}
      <div style={{
        position: "absolute", inset: "-30%",
        background: `radial-gradient(ellipse at 30% 80%, rgba(var(--signal-rgb),0.21), transparent 60%)`,
        animation: `vfx-wash ${intense ? 3 : 5}s ease-in-out infinite`,
      }}/>
      <div style={{
        position: "absolute", inset: "-30%",
        background: `radial-gradient(ellipse at 70% 20%, rgba(var(--signal-rgb),0.15), transparent 55%)`,
        animation: `vfx-wash ${intense ? 4 : 6}s ease-in-out 2s infinite`,
      }}/>

      {/* Edge glow — warm light pooling at the bottom like stage floor wash */}
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0, height: "45%",
        background: `linear-gradient(0deg, rgba(var(--signal-rgb),0.16), transparent)`,
      }}/>

      {/* Headliner extra: slow sweeping highlight like a follow-spot */}
      {intense && (
        <div style={{
          position: "absolute", top: 0,
          width: "50%", height: "100%",
          background: `radial-gradient(ellipse at 50% 30%, rgba(var(--ink-rgb),0.06), transparent 70%)`,
          animation: "vfx-scan 10s ease-in-out infinite",
          filter: "blur(30px)",
        }}/>
      )}
    </div>
  );
}

function PyroStarburst({ color }) {
  const { active: bsActive } = useBatterySaver();
  const prefersReduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const [fired, setFired] = React.useState(false);
  const [visible, setVisible] = React.useState(!bsActive && !prefersReduced);
  React.useEffect(() => {
    const t1 = setTimeout(() => setFired(true), 80);
    const t2 = setTimeout(() => setVisible(false), 1800);
    return () => { clearTimeout(t1); clearTimeout(t2); };
  }, []);

  const sparks = React.useMemo(() =>
    Array.from({ length: 28 }, (_, i) => {
      const angle = (i / 28) * Math.PI * 2 + (i % 3) * 0.15;
      const dist = 50 + (i % 5) * 20;
      return {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 25,
        size: 2 + (i % 4) * 1.2,
        color: i % 4 === 0 ? "var(--signal-ink)" : i % 4 === 1 ? color : i % 4 === 2 ? "var(--ink)" : "var(--signal-ink)",
        delay: (i % 7) * 25,
      };
    }), [color]);

  if (!visible) return null;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 2 }}>
      {sparks.map((s, i) => (
        <div key={i} style={{
          position: "absolute", left: "50%", top: "38%",
          width: s.size, height: s.size, borderRadius: "50%",
          background: s.color,
          boxShadow: `0 0 ${s.size * 3}px ${s.color}`,
          transform: fired ? `translate(${s.x}px, ${s.y}px) scale(0.2)` : "translate(0, 0) scale(1.8)",
          opacity: fired ? 0 : 1,
          transition: `all ${0.7 + (i % 4) * 0.15}s ease-out ${s.delay}ms`,
        }}/>
      ))}
      {!fired && (
        <div style={{
          position: "absolute", left: "50%", top: "38%",
          width: 6, height: 6, borderRadius: "50%",
          background: "var(--ink)", marginLeft: -3, marginTop: -3,
          boxShadow: `0 0 30px 10px rgba(var(--ink-rgb),0.6), 0 0 60px 20px rgba(var(--signal-rgb),0.33)`,
        }}/>
      )}
    </div>
  );
}


// ── Listen on Spotify ────────────────────────────────────────────────────────
// Spotify's own embed player for the act: its top songs, playable by anyone,
// with no Spotify sign-in and none of Development Mode's five-user cap (the
// embed is not the Web API). Tap-to-load, so a sheet that is only glanced at
// sends nothing to Spotify. The artist id comes from the photo record or the
// stats cache; without one, the tap asks Plursky's photo function, which
// matches the exact name only, and an act Spotify does not have gets a
// search link instead of somebody else's songs.
function _spotifyEmbedId(id) {
  return /^[A-Za-z0-9]{22}$/.test(String(id || "")) ? id : null;
}
function SpotifyArtistPlayer({ name, spotifyId, searchUrl }) {
  const known = _spotifyEmbedId(spotifyId);
  // idle | finding | playing | missing
  const [phase, setPhase] = React.useState("idle");
  const [foundId, setFoundId] = React.useState(null);
  React.useEffect(() => { setPhase("idle"); setFoundId(null); }, [name, known]);
  const id = known || foundId;
  const open = () => {
    if (id) { setPhase("playing"); return; }
    if (typeof SPOTIFY_PHOTO_PROXY_URL !== "string") { setPhase("missing"); return; }
    setPhase("finding");
    fetch(SPOTIFY_PHOTO_PROXY_URL + "?name=" + encodeURIComponent(name))
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const got = _spotifyEmbedId(d && d.spotifyId);
        if (got) { setFoundId(got); setPhase("playing"); } else setPhase("missing");
      })
      .catch(() => setPhase("missing"));
  };
  // Never looked up, so never "couldn't find": say why and offer the search.
  const held = !known && nameLookupHeld(name);
  return (
    <div data-spotify-player={held ? "unlinked" : phase} style={{ marginBottom: 18 }}>
      <div className="duo-sect" style={{ marginBottom: 10 }}>Listen</div>
      {phase === "playing" && id ? (
        <iframe
          title={"Spotify player: " + name}
          src={"https://open.spotify.com/embed/artist/" + id + "?utm_source=plursky"}
          width="100%" height="152" loading="lazy"
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          style={{ display: "block", border: "none", borderRadius: 12 }}
        />
      ) : held || phase === "missing" ? (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
          padding: "12px 14px", borderRadius: 12, background: "var(--paper-2)", border: "1px solid var(--line-2)" }}>
          <span style={{ fontSize: 13, color: "var(--ink-2)" }}>{held ? "We haven't confirmed which Spotify profile is " + name + "'s." : "Couldn't find " + name + " on Spotify."}</span>
          <a href={searchUrl} target="_blank" rel="noopener noreferrer" style={{
            fontSize: 13, fontWeight: 600, color: "var(--ink)", textDecoration: "none", whiteSpace: "nowrap" }}>Search ↗</a>
        </div>
      ) : (
        <button type="button" onClick={open} disabled={phase === "finding"} aria-label={"Play " + name + " on Spotify"} style={{
          width: "100%", minHeight: 52, display: "flex", alignItems: "center", gap: 12,
          padding: "0 14px", borderRadius: 12, cursor: phase === "finding" ? "progress" : "pointer",
          background: "var(--paper-2)", border: "1px solid var(--line-2)", color: "var(--ink)",
          font: "inherit", textAlign: "left",
        }}>
          <span aria-hidden="true" style={{ width: 30, height: 30, borderRadius: "50%", flexShrink: 0,
            background: "var(--spotify)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="#000"><path d="M8 5 L19 12 L8 19 Z"/></svg>
          </span>
          <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>
            {phase === "finding" ? "Finding " + name + " on Spotify…" : "Play " + name + "'s top songs"}
          </span>
          <span className="mono" style={{ fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)" }}>SPOTIFY</span>
        </button>
      )}
    </div>
  );
}

// The day the festival announced for an act, as its DAYS entry, or null. A
// lineup published without a day split sits in one bucket labelled "TBA", and
// an act nobody has placed has no day; neither is an announced day. The
// `provisional` flag is not the test: it also marks lineups whose days are
// official and whose stages and times are still to come.
function announcedDay(a, days = DAYS) {
  if (a?.day == null) return null;
  const d = days.find(x => x.n === a.day) || { n: a.day, label: `DAY ${a.day}` };
  return /^tba$/i.test(String(d.label).trim()) ? null : d;
}

function _ArtistSectionChips({ sections, artistId }) {
  const [activeChip, setActiveChip] = React.useState(sections[0].id);
  React.useEffect(() => {
    if (!window.IntersectionObserver) return;
    const obs = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) { setActiveChip(e.target.id); break; }
      }
    }, { rootMargin: "-40% 0px -50% 0px", threshold: 0 });
    sections.forEach(s => { const el = document.getElementById(s.id); if (el) obs.observe(el); });
    return () => obs.disconnect();
  }, [artistId]);
  return (
    <div style={{
      display: "flex", gap: 8, overflowX: "auto", overflowY: "hidden",
      marginBottom: 8, marginLeft: -20, marginRight: -20,
      paddingLeft: 20, paddingRight: 20,
      scrollbarWidth: "none",
    }}>
      {sections.map(c => {
        const on = activeChip === c.id;
        return (
          <button
            key={c.id}
            className="duo-chip" aria-pressed={on}
            onClick={() => {
              document.getElementById(c.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          ><span>{c.label}</span></button>
        );
      })}
    </div>
  );
}

// The lookup sits in its own component: the screen's hooks may not come after
// an early return, or an artist dropping out of the lineup while the page is
// open changes the hook count and React crashes.
function ArtistScreen({ state, setState }) {
  const a = ARTISTS.find(ar => ar.id === state.artist);
  return a ? <_ArtistScreenBody a={a} state={state} setState={setState} /> : null;
}
function _ArtistScreenBody({ a, state, setState }) {
  // stage is null when a lineup is published before stage assignments
  // (Escape Halloween 2026, III Points 2026). See UNPLACED_STAGE in data.jsx.
  const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);

  // B2B detection — "A b2b B" → split, show per-artist info tabs
  const b2bParts  = _b2bParts(a.name);
  const isB2B     = b2bParts.length > 1;
  const [activeB2B, setActiveB2B] = React.useState(0);
  React.useEffect(() => { setActiveB2B(0); }, [a.id]);
  const activeName = isB2B ? b2bParts[activeB2B] : a.name;
  // What the page LOOKS UP: the act name minus a printed set note, so
  // "Excision (Detox)" and "Wooli (Sunset Set)" query setlist.fm, Spotify,
  // YouTube and the rest as the artist — the same strip spotify-api.jsx applies
  // before its own search. Display and the shared name-keyed caches keep
  // activeName, so the note still shows and other screens still hit the cache.
  const lookupName = _lookupName(activeName);

  // The hero photo, through the artist photo machine (chrome.jsx): the cached
  // entry for the tab on screen (heroPhoto.rec, null when it is missing,
  // expired or of unknown source — see getArtistImage), else this screen's own
  // Spotify search, reported below. The machine re-reads on a write for this
  // artist (f24: the strip's photo queue can cache it first) and lets an
  // expired Spotify URL go (24 h); the hero does not search again on expiry.
  // Keyed on the act and the B2B tab, as the search effect is.
  const heroPhotoMachine = useArtistPhotoMachine(activeName, {
    key: a.id + "|" + activeName,
    canFetch: reason => reason === "mount"
      && (!!(localStorage.getItem("spotify_token") || localStorage.getItem("spotify_refresh_token"))
        || (typeof _photoProxyUsable === "function" && _photoProxyUsable())),
  });
  const heroCacheRec = heroPhotoMachine.rec;
  // heroPhoto is computed further down, with the rest of the hero's state.
  const saved = state.saved.includes(a.id);
  const [saveFlash, setSaveFlash] = React.useState(false);
  const handleSave = () => {
    toggleSave(state, setState, a.id);
    setSaveFlash(true);
    navigator.vibrate?.([saved ? 15 : 35]);
    setTimeout(() => setSaveFlash(false), 400);
  };
  const [note, setNote] = React.useState(() => _getArtistNotes()[a.id] || "");
  const handleNote = (text) => {
    setNote(text);
    const notes = _getArtistNotes();
    if (text.trim()) { notes[a.id] = text; window.sbMarkSaved?.("note:" + a.id); }
    else { delete notes[a.id]; window.sbMarkRemoved?.("note:" + a.id); }
    try { localStorage.setItem(ARTIST_NOTES_KEY, JSON.stringify(notes)); } catch {}
    // Notes are the other hand-written store, and they had no sync trigger of
    // their own: app.jsx's auto-push only re-runs when the SAVED LIST changes,
    // so typing a note and never touching the lineup again never reached the
    // cloud. Same trailing debounce as _writeMoments — one push per burst of
    // keystrokes, silent, no-ops when signed out.
    try {
      clearTimeout(_noteSyncTimer);
      _noteSyncTimer = setTimeout(() => {
        try { window.sbPushMoments?.()?.catch?.(() => {}); } catch {}
      }, 2500);
    } catch {}
  };

  // ── Last.fm + Setlist.fm + YouTube state ────────────────
  const [lfm,      setLfm]      = React.useState(undefined); // undefined=loading, null=no key/err
  const [setlists, setSetlists] = React.useState(undefined);
  const [slExpanded, setSlExpanded] = React.useState({});
  const [ytVideo,   setYtVideo]   = React.useState(undefined);
  const [ytPlaying, setYtPlaying] = React.useState(false);
  const [tmEvents,  setTmEvents]  = React.useState(undefined);
  const [tmError,   setTmError]   = React.useState(false);
  const [mcTracks,  setMcTracks]  = React.useState(undefined);
  const [mcPlaying, setMcPlaying] = React.useState(null); // key of playing track

  // ── Hero photo ───────────────────────────────────────────────────────────
  // The chain: the cached entry (getArtistImage records its source, so the
  // hero knows when it owes Spotify's attribution), then this screen's own
  // Spotify fetch, then no photo (the gradient). A user with no Spotify
  // connection sees the gradient: TheAudioDB and the iTunes Search API are not
  // sources (lane ruling 2026-09-24, on their terms), and api.deezer.com sends
  // no access-control-allow-origin (measured 2026-09-05; removed in v254).
  const heroPhoto = heroPhotoMachine.url;
  // The header's own shape, so the photo can be aimed at the face in it.
  const heroBgRef = React.useRef(null);
  const [heroAspect, setHeroAspect] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = heroBgRef.current;
    if (!el || !heroCacheRec?.face) return;
    const read = () => { if (el.offsetHeight) setHeroAspect(Math.round(el.offsetWidth / el.offsetHeight * 100) / 100); };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [heroCacheRec, heroPhoto]);
  const heroSource = heroPhoto ? heroPhotoMachine.source : null;
  const [slError,   setSlError]   = React.useState(false);
  const [ytError,   setYtError]   = React.useState(false);
  const [edcTracklist, setEdcTracklist] = React.useState(undefined);
  const [tlExpanded, setTlExpanded] = React.useState(false);
  React.useEffect(() => {
    setYtPlaying(false); setMcPlaying(null); setTlExpanded(false);
    setLfm(undefined); setSetlists(undefined); setYtVideo(undefined); setTmEvents(undefined);
    setMcTracks(undefined); setEdcTracklist(undefined);
    setSlError(false); setYtError(false); setTmError(false);
    // An act no source ties to a profile: nothing is looked up by its name
    // (nameLookupHeld, chrome.jsx), so no namesake's gigs or videos show.
    if (nameLookupHeld(lookupName)) {
      // null setlists hides that section; [] would claim we looked and found none.
      setLfm(null); setSetlists(null); setYtVideo(null); setTmEvents([]); setMcTracks([]); setEdcTracklist(null);
      return;
    }
    // The sheet stays mounted between artists: a late answer for the last one
    // must not land on this one.
    let live = true;
    const on = fn => v => { if (live) fn(v); };
    fetchLastfm(lookupName, a.genre).then(on(setLfm));
    fetchSetlists(lookupName).then(on(setSetlists)).catch(on(() => { setSetlists([]); setSlError(true); }));
    fetchYouTubeSet(lookupName).then(on(setYtVideo)).catch(on(() => { setYtVideo(null); setYtError(true); }));
    fetchTicketmaster(lookupName).then(on(setTmEvents)).catch(on(() => { setTmEvents([]); setTmError(true); }));
    fetchMixcloud(lookupName).then(on(setMcTracks));
    if (window._getTracklistForArtist) window._getTracklistForArtist(a.name).then(on(setEdcTracklist));
    return () => { live = false; };
  }, [a.id, activeB2B]);

  // Spotify stats: popularity, followers, genres — loaded from cache or fetched alongside photo
  const [spotifyStats, setSpotifyStats] = React.useState(null);

  // Social proof: how many Plursky users saved this set
  const [saveCount, setSaveCount] = React.useState(null);
  React.useEffect(() => {
    setSaveCount(null);
    if (typeof sbGetArtistSaveCounts === "function") {
      sbGetArtistSaveCounts([a.id]).then(counts => setSaveCount(counts[a.id] ?? null));
    }
  }, [a.id]);

  React.useEffect(() => {
    if (nameLookupHeld(lookupName)) { setSpotifyStats(null); heroPhotoMachine.report(null); return; }
    // Load stats from cache immediately (no network needed)
    let hasCachedStats = false;
    try {
      const cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
      const cached = cache[activeName.toLowerCase()];
      if (cached) { setSpotifyStats(cached); hasCachedStats = true; }
      else setSpotifyStats(null);
    } catch { setSpotifyStats(null); }
    const ln = activeName.toLowerCase();
    // Skip Spotify network call if we already have both photo and stats cached
    if (heroCacheRec && hasCachedStats) return;
    // A disconnected listener gets the photo from Plursky's photo function
    // (Spotify, exact name, 24 h); stats need their own token, so none.
    if (!localStorage.getItem("spotify_token") && !localStorage.getItem("spotify_refresh_token")) {
      if (heroCacheRec) return;
      let live = true;
      const viaProxy = typeof _fetchProxyPhoto === "function" ? _fetchProxyPhoto(lookupName) : Promise.resolve(null);
      viaProxy.then(hit => {
        if (!live) return;
        if (hit && lookupName !== activeName) putArtistImage(activeName, hit.url, "spotify", { spotifyId: hit.spotifyId });
        heroPhotoMachine.report(hit ? hit.url : null);
      });
      return () => { live = false; };
    }
    const ctrl = new AbortController();
    getValidToken().then(token => {
    // The hero machine must not wait in loading: no token means no lookup
    // could be made (none); a failed request below is offline.
    if (!token) { if (!heroCacheRec) heroPhotoMachine.noLookup(); return; }
    fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(photoLookupName(lookupName))}&type=artist&limit=10`, {
      headers: { Authorization: "Bearer " + token }, signal: ctrl.signal,
    }).then(r => r.ok ? r.json() : null).then(async d => {
      const items = d?.artists?.items || [];
      // Exact name only (chrome.jsx): a near name is another act's face.
      const match = (typeof _spotifyExactArtist === "function"
        ? _spotifyExactArtist(items, lookupName) || _spotifyExactArtist(items, photoLookupName(lookupName))
        : items.find(x => x.name.toLowerCase() === activeName.toLowerCase())) || null;
      if (!match) { if (!heroCacheRec) heroPhotoMachine.report(null); return; }
      // Photo
      if (!heroCacheRec) {
        const img = match?.images?.[0]?.url || null;
        heroPhotoMachine.report(img);
        if (img) putArtistImage(activeName, img, "spotify", { spotifyId: match.id });
      }
      // Stats + top track names (for setlist highlighting)
      let topTrackNames = [];
      try {
        const tr = await fetch(
          `https://api.spotify.com/v1/artists/${match.id}/top-tracks?market=US`,
          { headers: { Authorization: "Bearer " + token }, signal: ctrl.signal }
        );
        if (tr.ok) {
          const tj = await tr.json();
          topTrackNames = (tj.tracks || []).map(t => t.name.toLowerCase());
        }
      } catch {}
      const stats = {
        popularity:    match.popularity || 0,
        followers:     match.followers?.total || 0,
        genres:        match.genres || [],
        topTrackNames,
        // v141: cache the Spotify artist ID so the SPOTIFY social link
        // can open the artist page directly instead of dumping the user
        // into search results.
        spotifyId:     match.id || null,
      };
      setSpotifyStats(stats);
      try {
        const cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
        cache[ln] = stats;
        localStorage.setItem("spotify_artist_data_v1", JSON.stringify(cache));
      } catch {}
    }).catch(e => { if (e?.name !== "AbortError") heroPhotoMachine.fail(); });
    }); // getValidToken
    return () => ctrl.abort();
  }, [a.id, activeB2B]);

  // ── Preview player state ──────────────────────────────────
  const audioRef = React.useRef(null);
  const [preview,     setPreview]     = React.useState(null); // null | "loading" | "none" | {url,name}
  const [playing,     setPlaying]     = React.useState(false);
  const [waveHeights, setWaveHeights] = React.useState([5,9,14,10,18,13,8,15,18,11,6]);

  const isSpotifyConnected = () => {
    const token   = localStorage.getItem("spotify_token");
    const expires = localStorage.getItem("spotify_expires");
    return !!(token && expires && Date.now() < parseInt(expires));
  };

  // Stop audio and reset when navigating away, or to another artist: the sheet
  // stays mounted between them.
  const previewVisit = React.useRef(null);   // a new object per visit: the same name can come back
  React.useEffect(() => {
    previewVisit.current = {};
    setPreview(null); setPlaying(false);
    return () => {
      previewVisit.current = null;
      const audio = audioRef.current;
      if (audio) {
        let vol = audio.volume;
        const fade = setInterval(() => {
          vol -= 0.15;
          if (vol <= 0) { clearInterval(fade); audio.pause(); audio.volume = 1; }
          else audio.volume = vol;
        }, 30);
        audioRef.current = null;
      }
    };
  }, [a.id, activeB2B]);

  // Animate waveform while playing
  React.useEffect(() => {
    if (!playing) { setWaveHeights([5,9,14,10,18,13,8,15,18,11,6]); return; }
    const id = setInterval(() => {
      setWaveHeights(prev => prev.map(h => Math.max(3, Math.min(20, h + (Math.random() - 0.5) * 7))));
    }, 120);
    return () => clearInterval(id);
  }, [playing]);

  const handlePreview = async () => {
    if (!isSpotifyConnected()) return;
    if (preview === "loading" || preview === "none") return;

    if (nameLookupHeld(lookupName)) { setPreview("none"); return; }
    // First tap — fetch the preview URL
    if (!preview) {
      setPreview("loading");
      const visit = previewVisit.current;
      const result = await fetchPreviewUrl(lookupName);
      if (!visit || previewVisit.current !== visit) return;   // moved on while it loaded
      if (!result) { setPreview("none"); return; }
      setPreview(result);
      audioRef.current = new Audio(result.url);
      audioRef.current.onended = () => setPlaying(false);
      audioRef.current.play();
      setPlaying(true);
      return;
    }

    // Already loaded — toggle play/pause
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  };

  const connected = isSpotifyConnected();
  const [heroParallax, setHeroParallax] = React.useState(0);
  const scrollBodyRef = React.useRef(null);
  const spotifyHero = !!heroPhoto && heroSource === "spotify";
  const spotifyArtistId = heroCacheRec?.spotifyId || spotifyStats?.spotifyId || null;
  const spotifyArtistUrl = spotifyArtistId
    ? "https://open.spotify.com/artist/" + spotifyArtistId
    : "https://open.spotify.com/search/" + encodeURIComponent(lookupName) + "/artists";
  // `backed`: the controls sit on art (the full-bleed hero), so each carries its
  // own shade backing. Over a bright photo the old ink-tinted glass read 2.4 to
  // 4.1:1 (Instinct's round-8 sample on the ledger portraits); a shade at 0.85
  // holds white ink above 4.5:1 over any pixels, in both modes (.media-scope
  // keeps the ink white; --shade is black in Dark, a deep violet in Light). On
  // the Spotify hero the controls sit on paper and keep the light glass.
  const heroControls = (backed) => (
    <>
      <button onClick={() => window._popNav ? window._popNav() : setState({ ...state, artist: null })} aria-label="Back" data-artist-hero-label="back" style={{
        position: "absolute", top: 14, left: 14, zIndex: 10,
        width: 38, height: 38, borderRadius: 38,
        background: backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.18)", backdropFilter: "blur(8px)",
        border: "1px solid rgba(var(--ink-rgb),0.3)",
        color: "var(--ink)", cursor: "pointer", fontSize: 18,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>←</button>

      {/* left: 60 keeps the group clear of the back button; a long pill
          ("DAY 4 · SET TIMES UNCONFIRMED") wraps instead of sliding under it. */}
      <div style={{ position: "absolute", top: 14, right: 14, left: 60, zIndex: 10, display: "flex", gap: 6, alignItems: "center", justifyContent: "flex-end" }}>
        {connected && preview !== "none" && (
          <button onClick={handlePreview} style={{
            display: "inline-flex", alignItems: "center", gap: 5,
            background: playing ? "var(--ember)" : backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.18)",
            backdropFilter: "blur(8px)",
            border: "1px solid rgba(var(--ink-rgb),0.3)",
            color: "var(--ink)", cursor: "pointer",
            borderRadius: 999, padding: "5px 10px",
            fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
            whiteSpace: "nowrap",
          }}>
            {preview === "loading" ? (
              <span style={{ width: 8, height: 8, borderRadius: "50%", border: "1.5px solid rgba(var(--ink-rgb),0.4)", borderTopColor: "var(--ink)", animation: "spin 0.75s linear infinite", display: "inline-block" }} />
            ) : playing ? (
              <svg width="9" height="9" viewBox="0 0 24 24" fill="var(--ink)"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>
            ) : (
              <svg width="9" height="9" viewBox="0 0 24 24" fill="var(--ink)"><path d="M8 5 L19 12 L8 19 Z"/></svg>
            )}
            PREVIEW
          </button>
        )}
        <Pill tone="outline" style={{ background: backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.15)", color: "var(--ink)", backdropFilter: "blur(8px)", borderColor: "rgba(var(--ink-rgb),0.3)", whiteSpace: "normal", minWidth: 0, textAlign: "right" }}>
          {/* The time joins only when there is one: fmt12("") is an em dash, and
              "DAY TBA · —" reads as a time that exists. One text node, so the
              gate can assert the exact string. */}
          {/* The day the festival announced, or DAY TBA (announcedDay). */}
          <span data-artist-day-pill data-artist-hero-label="day">
            {[announcedDay(a) ? `DAY ${a.day}` : "DAY TBA", setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start ? fmt12(a.start) : null].filter(Boolean).join(" · ")}
          </span>
        </Pill>
        <ShareArtistButton artist={a} backed={backed} />
      </div>
    </>
  );
  const heroGenre = /[A-Za-z0-9]/.test(a.genre || "") ? a.genre : "";
  // `backed`: the eyebrow sits on art (the full-bleed hero), so it carries
  // its own backing. The Chainsmokers' sunset sky left the violet stage label
  // unreadable at 320; the backing sits behind the label, not in the scrim,
  // so it holds over any photo without darkening the photo itself. On the
  // Spotify hero the eyebrow is on paper and needs none.
  const heroNameInner = (backed) => (
    <>
      {(heroGenre || (stage && stage.id)) && <>
      {/* 12px clears the name's cap height: at lineHeight 0.88 a two-line
          name (Amyl And The Sniffers at 320) put its first line into the
          eyebrow at 8px. A placeholder genre ("—") prints nothing. */}
      <div data-artist-hero-eyebrow style={{
        display: backed ? "inline-flex" : "flex", alignItems: "center", gap: 8, marginBottom: 12,
        ...(backed ? {
          background: "rgba(var(--shade-rgb),0.85)", backdropFilter: "blur(8px)",
          borderRadius: 999, padding: "4px 9px",
        } : null),
      }}>
        {heroGenre && <div className="mono" data-artist-hero-label="genre" style={{ fontSize: 10, letterSpacing: 1.6, opacity: 0.85, fontWeight: 600 }}>
          {heroGenre.toUpperCase()}
        </div>}
        {heroGenre && stage && stage.id && (
          <div style={{
            width: 4, height: 4, borderRadius: 4, background: "var(--signal)",
            boxShadow: `0 0 6px var(--signal)`,
          }}/>
        )}
        {/* No "STAGE TBA" badge: the set card below says once what is not published (W11). */}
        {stage && stage.id && (
          <div className="mono" data-artist-hero-label="stage" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--signal-ink)", fontWeight: 700 }}>
            {stage.name.toUpperCase()}
          </div>
        )}
      </div>
      </>}
      {/* data-fit-words: a single word too wide for the box steps the size
          down (fitWords, chrome.jsx) instead of clipping; "UNDERWORLD" at 40px
          ran past the 320 hero. */}
      <div className="serif" data-fit-words data-fit-min="28" data-artist-hero-name data-artist-hero-label="name" style={{
        fontSize: a.name.length > 40 ? 30 : isB2B ? 34 : a.name.length > 24 ? 40 : 52, fontWeight: 600, lineHeight: 1, letterSpacing: "-0.05em",
      }}>{a.name}</div>
    </>
  );

  return (
    <ScreenFrame bg="var(--paper)" scope="artist">
      <ScrollBody ref={scrollBodyRef} onScroll={(e) => {
        const y = e.currentTarget.scrollTop;
        setHeroParallax(Math.min(60, y * 0.3));
      }}>
      {/* Hero */}
      {spotifyHero ? (
        // Spotify's Design Guidelines for Spotify artwork: "Don't crop the
        // artwork in any way", "Don't overlay images or text on top of the
        // artwork", "Don't animate or distort it", corners rounded 4px on
        // small devices, and the full Spotify logo (icon + wordmark) linking
        // back to Spotify. So this hero shows the image whole at its own
        // aspect, with no scrim, parallax, atmosphere or text on it, and the
        // logo under it links to the artist on Spotify. Every other source
        // keeps the full-bleed hero below.
        <div data-hero="spotify" style={{
          position: "relative", color: "var(--ink)", background: "var(--paper)",
          padding: "64px 18px 16px",
        }}>
          {heroControls(false)}
          <figure style={{ margin: 0, display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            {/* L2: edge to edge at the image's own aspect (it was
                min(60vw, 236px), leaving the right half of the hero dead).
                Still whole: no crop, no overlay, 4px corners, logo below. */}
            <img src={heroPhoto} alt={activeName + " (photo from Spotify)"} data-spotify-image="1" style={{
              display: "block", width: "calc(100% + 36px)", maxWidth: "none", margin: "0 -18px", height: "auto", borderRadius: 4,
            }}/>
            <a href={spotifyArtistUrl} target="_blank" rel="noopener noreferrer" data-spotify-attribution="1"
              aria-label={"Photo from Spotify. Open " + activeName + " on Spotify"} style={{
                display: "inline-flex", color: "var(--ink)", padding: "11px 11px 11px 0",
              }}>
              <SpotifyFullLogo height={21} />
            </a>
          </figure>
          <div style={{ marginTop: 6 }}>
            {heroNameInner(false)}
          </div>
        </div>
      ) : (
      <div className="media-scope" data-artist-hero={heroPhoto ? "photo" : "gradient"} data-photo-status={heroPhotoMachine.status} style={{
        // The name is in flow, below the 76px the controls take: a very long
        // billing makes the hero taller instead of running under them.
        minHeight: heroPhoto ? "clamp(300px, 54vh, 470px)" : 300, position: "relative",
        boxSizing: "border-box", paddingTop: 84,
        display: "flex", flexDirection: "column", justifyContent: "flex-end",
        overflow: "hidden",
        color: "var(--ink)",
      }}>
        <div ref={heroBgRef} style={{
          position: "absolute", inset: 0, top: -30,
          // Longhands only: a `background` shorthand holding var() is wiped
          // when React then sets backgroundSize/Position, so the no-photo
          // hero used to paint NOTHING (invisible in Dark, a pale ground
          // under white controls in Light).
          backgroundColor: "var(--media-ground)",
          backgroundImage: heroPhoto
            ? `url(${heroPhoto})`
            : `url(/night-booth.webp), linear-gradient(160deg, var(--media-ground) 0%, rgba(var(--signal-rgb),0.27) 40%, var(--media-ground) 100%)`,
          backgroundSize: "cover",
          backgroundPosition: heroPhoto ? (artistHeroPosition(heroCacheRec, heroAspect) || "center 20%") : "82% 60%",
          transform: `translateY(${heroParallax}px)`,
          willChange: "transform",
        }}/>
        {heroPhoto && <ArtistAtmosphere genre={a.genre} stageColor={"var(--signal)"} tier={a.tier} />}
        {a.tier === 3 && heroPhoto && <PyroStarburst color={"var(--signal)"} />}
        <div style={{
          position: "absolute", inset: 0, zIndex: 2,
          // The scrim has to guarantee legibility over ANY photo, not just a
          // dark one. The old ramp was still near-transparent where the name
          // sits and a pale press shot (Charli XCX is a light pink frame)
          // washed the name out completely. Now it darkens hard through the
          // bottom third and puts a light veil up top so the back button and
          // date pill survive a bright sky too.
          background: heroPhoto
            ? `linear-gradient(180deg, rgba(var(--shade-rgb),0.38) 0%, rgba(var(--shade-rgb),0.06) 26%, rgba(var(--signal-rgb),0.13) 52%, rgba(var(--shade-rgb),0.72) 76%, rgba(var(--shade-rgb),0.96) 100%)`
            : `linear-gradient(180deg, transparent 0%, rgba(var(--signal-rgb),0.08) 50%, rgba(var(--shade-rgb),0.95) 100%)`,
        }} />
        {heroControls(true)}

        {/* zIndex 3 puts the name/genre ABOVE the scrim. Without it the text
            sat UNDER the gradient (scrim is zIndex 2) and every attempt to
            improve legibility by darkening the scrim dimmed the text by the
            same amount — proven by painting the scrim solid green and
            watching the name go green with it. */}
        <div style={{ position: "relative", padding: "0 18px 16px", minWidth: 0, zIndex: 3 }}>
          {heroNameInner(true)}
        </div>
      </div>
      )}

      {/* B2B artist tabs — one per individual artist */}
      {isB2B && (
        <div style={{ display: "flex", background: "var(--paper-2)", borderBottom: "1px solid var(--line)" }}>
          {b2bParts.map((part, i) => (
            <button key={i} onClick={() => setActiveB2B(i)} style={{
              flex: 1, padding: "11px 8px",
              background: "transparent", border: "none",
              borderBottom: `2px solid ${activeB2B === i ? ("var(--signal)") : "transparent"}`,
              cursor: "pointer",
              font: "500 11px/1.273 var(--f-ui)", letterSpacing: ".12em", minHeight: 44,
              color: activeB2B === i ? ("var(--signal-ink)") : "var(--ink-3)",
              fontWeight: activeB2B === i ? 700 : 400,
              transition: "color 0.15s, border-color 0.15s",
            }}>{part.toUpperCase()}</button>
          ))}
        </div>
      )}

      <div style={{ padding: "18px 20px 24px" }}>
        {/* Stage & time: the board's set card. Lifted while the set is on,
            with minutes left and progress (Today's math); otherwise the day
            and the clock. A billed act no official schedule has placed
            (Escape's lineup-card acts, CRSSD's late adds) has no day: say so,
            rather than look up a day that does not exist and crash. */}
        {(() => {
          const live = typeof isSetLive === "function" && isSetLive(a);
          const day = announcedDay(a);
          const dayLabel = day && day.label;
          // With no stage to name, the day is the card's headline ("Sunday").
          const dayName = day && (FESTIVAL_CONFIG.dayDates?.[a.day]?.name || day.label);
          let minsLeft = null, pct = 0;
          if (live && a.start && a.end && typeof festivalNightDate === "function") {
            try {
              const startMs = festivalNightDate(a.day, a.start).getTime();
              const endMs = startMs + Math.max(1, toNightMin(a.end) - toNightMin(a.start)) * 60000;
              const now = Date.now();
              minsLeft = Math.max(0, Math.round((endMs - now) / 60000));
              pct = Math.min(100, Math.max(0, Math.round((now - startMs) / (endMs - startMs) * 100)));
            } catch {}
          }
          const go = (n) => (window._pushNav || ((x) => setState({ ...state, ...x })))(n);
          // Say what is missing once (W11, 12-10): an act with no stage, day or
          // time read "Day TBA", "Stage TBA" and "DAY + SET TIME NOT PUBLISHED"
          // on one card, and offered "On map" with no stage to show.
          const placed = !!stage.id;
          const noDay = !day;
          const missing = noDay || !a.start
            ? (noDay ? (placed ? "DAY + SET TIME NOT PUBLISHED" : "DAY, STAGE + SET TIME NOT PUBLISHED")
              : setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : (placed ? "SET TIME NOT PUBLISHED" : "STAGE + SET TIME NOT PUBLISHED"))
            : (placed ? null : "STAGE NOT PUBLISHED");
          return (
            <div data-artist-set-card className={`duo-card${live ? " duo-lift" : ""}`} style={{ padding: "14px 16px", marginBottom: 16 }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", columnGap: 12, rowGap: 4, flexWrap: "wrap" }}>
                {live ? <span style={{ whiteSpace: "nowrap" }}><DuoLive>{`Live now${dayLabel ? ` · ${dayLabel}` : ""}`}</DuoLive></span>
                  : dayLabel && placed ? <span className="duo-label duo-ink3">{dayLabel}</span> : null}
                {minsLeft != null && <span className="duo-data-s duo-ink3" style={{ whiteSpace: "nowrap" }}>{minsLeft} MIN LEFT</span>}
              </div>
              {placed
                ? <div className="duo-headline" style={{ marginTop: live || dayLabel ? 8 : 0 }}>{stage.name}</div>
                : !live && <div className="duo-headline">{dayName || "Not on the schedule yet"}</div>}
              {a.day != null && a.start && <div className="duo-clock" style={{ fontSize: "clamp(22px, calc(22px + (100vw - 320px) * 0.0857), 28px)", marginTop: 6 }}>{fmt12(a.start)}<span className="duo-ink3" style={{ fontSize: "0.65em" }}> → </span>{fmt12(a.end)}</div>}
              {missing && <div data-artist-set-missing className="duo-data-s duo-ink2" style={{ marginTop: 6 }}>{missing}</div>}
              {live && <div className="duo-track" style={{ marginTop: 12 }}><b style={{ width: `${pct}%` }} /></div>}
              {saveCount != null && saveCount >= 2 && (
                <div className="duo-data-s duo-acc" style={{ marginTop: 10 }}>{saveCount} FANS GOING</div>
              )}
              <div style={{ display: "flex", columnGap: 8, flexWrap: "wrap", marginTop: 6 }}>
                {placed && <button className="duo-chip" onClick={() => go({ tab: "map", focusStage: a.stage, artist: null })}><span>On map</span></button>}
                {a.day != null && <button className="duo-chip" onClick={() => go({ tab: "lineup", lineupDay: a.day, lineupHighlight: a.id, artist: null })}><span>Schedule</span></button>}
              </div>
              {typeof SetAttendanceRow === "function" && <SetAttendanceRow a={a} />}
            </div>
          );
        })()}

        {/* On <stage> that night: who plays before and after this set, from
            the published schedule only (same stage, same night, same weekend).
            Absent when the set has no day, time or neighbours. */}
        {(() => {
          if (a.day == null || !a.start || !a.stage) return null;
          const sameWk = (x) => !a.weekend || a.weekend === "both" || !x.weekend || x.weekend === "both" || x.weekend === a.weekend;
          // This act's own weekend when it has one, else the weekend the user is on.
          const pool = a.weekend === "W1" || a.weekend === "W2" ? lineupFor(a.weekend) : activeLineup(state.saved);
          const night = pool.filter(x => x.stage === a.stage && x.day === a.day && x.start && sameWk(x))
            .sort((x, y) => toNightMin(x.start) - toNightMin(y.start));
          const i = night.findIndex(x => x.id === a.id);
          if (i < 0 || night.length < 2) return null;
          // A shared slot has a row per act: its partners are this set, and a
          // neighbouring slot names everyone in it.
          const slot = (x) => x ? night.filter(y => y.id === x.id || sameSet(y, x)) : [];
          const mine = slot(a);
          const rows = [
            ...slot(night.slice(0, i).reverse().find(x => !mine.includes(x))).map(x => [x, "Before"]),
            [a, "This set"], ...mine.filter(x => x.id !== a.id).map(x => [x, "Same set"]),
            ...slot(night.slice(i + 1).find(x => !mine.includes(x))).map(x => [x, "After"]),
          ];
          const open = (id) => (window._pushNav || ((x) => setState({ ...state, ...x })))({ artist: id });
          return (
            <section data-artist-stage-night style={{ marginBottom: 20 }}>
              <h2 className="duo-sect" style={{ padding: "4px 0 6px" }}>On {stage.name} that night</h2>
              {rows.map(([x, label]) => {
                const me = x.id === a.id;
                return (
                  <button key={x.id} onClick={me ? undefined : () => open(x.id)} disabled={me}
                    aria-label={`${label}: ${x.name}, ${fmt12(x.start)}`}
                    style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 56, padding: "6px 0", border: "none", borderTop: "1px solid var(--line)", background: "none", color: "var(--ink)", textAlign: "left", cursor: me ? "default" : "pointer", fontFamily: "inherit" }}>
                    <DuoAvatar name={x.name} size={36} ring={me ? "on" : ""} />
                    <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
                      <span className="duo-name" style={{ font: "600 15px/1.33 var(--f-ui)", color: me ? "var(--acc-ink)" : "var(--ink)" }}>{actDisplayName(x.name)}</span>
                      <span className="duo-label duo-ink3" style={{ marginTop: 2 }}>{label}</span>
                    </span>
                    <span className="duo-data" style={{ fontSize: 13, color: me ? "var(--ink)" : "var(--ink-2)", whiteSpace: "nowrap" }}>{fmt12(x.start)}</span>
                  </button>
                );
              })}
            </section>
          );
        })()}

        {/* The career follows the set itself (when and where they play is what a
            fan opens this page for): this act's history on festival lineups, from the career slice (artists.jsx). */}
        {typeof ArtistCareer === "function" && <ArtistCareer part="arc" festivalId={FESTIVAL_CONFIG.id} artistId={a.id} name={activeName} setState={setState} />}
        {/* The rest of the career: coming up, year by year, partners, shared lineups. */}
        {typeof ArtistCareer === "function" && <ArtistCareer part="detail" festivalId={FESTIVAL_CONFIG.id} artistId={a.id} name={activeName} setState={setState} />}

        {/* Glance stats — only render cells with values; hide row entirely if none */}
        {(() => {
          const cells = [];
          if (saveCount != null && saveCount > 0) cells.push({ label: "GOING", value: _fmtCount(saveCount) });
          if (spotifyStats?.followers > 0)        cells.push({ label: "FOLLOWERS", value: _fmtCount(spotifyStats.followers) });
          if (spotifyStats?.popularity > 0)       cells.push({ label: "POPULARITY", value: spotifyStats.popularity });
          if (cells.length === 0) return null;
          return (
            <div className="duo-card" style={{
              display: "grid", gridTemplateColumns: `repeat(${cells.length}, 1fr)`,
              padding: "12px 4px", marginBottom: 12,
            }}>
              {cells.map((c, i) => (
                <div key={c.label} style={{
                  display: "flex", flexDirection: "column", alignItems: "center",
                  borderLeft: i === 0 ? "none" : "1px solid var(--line)",
                  padding: "2px 6px",
                }}>
                  <div className="duo-data" style={{ fontSize: 20, lineHeight: 1, marginBottom: 6, color: "var(--ink)" }}>
                    {c.value}
                  </div>
                  <div className="duo-label duo-ink3">
                    {c.label}
                  </div>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Section-jump chips — scroll-spy highlights the active section */}
        {(() => {
          const sections = [
            { id: "artist-section-bio",        label: "Bio" },
            { id: "artist-section-tracklist",  label: "Tracklist" },
            { id: "artist-section-livestream", label: "Live set" },
            { id: "artist-section-setlists",   label: "Setlists" },
            { id: "artist-section-similar",    label: "Similar" },
            { id: "artist-section-upcoming",   label: "Upcoming" },
          ].filter(s => s.id !== "artist-section-setlists" || !nameLookupHeld(lookupName))
           .filter(s => s.id !== "artist-section-upcoming" || (TICKETMASTER_KEY && !(Array.isArray(tmEvents) && tmEvents.length === 0)));
          return <_ArtistSectionChips sections={sections} artistId={a.id} />;
        })()}

        {/* Bio — moved above the stage card so it sits in the initial
            viewport (was getting pushed below the fold by the new stat
            row + chip nav). */}
        <div id="artist-section-bio" className="serif" style={{ fontSize: 20, lineHeight: 1.35, marginBottom: 16, textWrap: "pretty" }}>
          {a.bio}
        </div>

        {/* Per-artist memories strip — the first surface in the rewatch
            loop. Hidden when the user has no moments tagged to this
            artist, so it adds zero noise for sets they didn't catch. */}
        <YourPhotosStrip
          artistId={a.id}
          night={a.day}
          accent={"var(--signal)"}
          artistObj={a}
          onOpen={(n) => (window._pushNav || ((x) => setState({ ...state, ...x })))({ tab: "memories", memoriesNight: n, artist: null })}
          onOpenMap={(art) => (window._pushNav || ((x) => setState({ ...state, ...x })))({ tab: "map", focusStage: art?.stage || a.stage, artist: null })}
        />

        {/* Social search links — SPOTIFY goes to the artist's PAGE directly
            when we've cached the Spotify artist ID (set during the stats
            fetch); falls back to the search-by-artist URL otherwise. */}
        <div style={{ display: "flex", gap: 6, marginBottom: 18, flexWrap: "wrap" }}>
          {[
            { label: "Spotify", dot: "var(--spotify)", url: spotifyStats?.spotifyId
                ? `https://open.spotify.com/artist/${spotifyStats.spotifyId}`
                : `https://open.spotify.com/search/${encodeURIComponent(lookupName)}/artists` },
            { label: "SoundCloud", dot: "var(--brand-soundcloud)", url: `https://soundcloud.com/search?q=${encodeURIComponent(lookupName)}` },
            { label: "RA", dot: "var(--brand-ra)", url: `https://ra.co/search?query=${encodeURIComponent(lookupName)}` },
            { label: "Instagram", dot: "var(--brand-instagram)", url: `https://www.instagram.com/explore/tags/${encodeURIComponent(lookupName.replace(/\s+/g,"").toLowerCase())}` },
            { label: "𝕏", dot: "var(--ink)", url: `https://x.com/search?q=${encodeURIComponent(lookupName)}` },
          ].map(({ label, dot, url }) => (
            <a key={label} data-artist-link={label} href={url} target="_blank" rel="noopener noreferrer" style={{
              display: "inline-flex", alignItems: "center", gap: 7, minHeight: 36,
              fontSize: 13, lineHeight: "18px", fontWeight: 600,
              padding: "0 12px", borderRadius: 999,
              background: "var(--paper-2)", border: "1px solid var(--line-2)",
              color: "var(--ink)", textDecoration: "none",
              transition: "background 0.15s",
            }}>
              {/* L4: a brand-colour dot names the service at a glance;
                  identification only, the pill itself is unchanged. */}
              <span data-brand-dot aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: dot, flexShrink: 0 }} />
              {label} ↗
            </a>
          ))}
        </div>

        <SpotifyArtistPlayer
          name={lookupName}
          spotifyId={spotifyArtistId}
          searchUrl={"https://open.spotify.com/search/" + encodeURIComponent(lookupName) + "/artists"}
        />

        {/* ── EDC tracklist (1001tracklists) ─────────────── */}
        <div id="artist-section-tracklist" />
        {edcTracklist && edcTracklist.source === "1001tracklists" && edcTracklist.tracks?.length > 0 && (() => {
          const tracks = edcTracklist.tracks;
          const shown = tlExpanded ? tracks : tracks.slice(0, 8);
          const fmtTime = (t) => {
            if (!t) return "";
            const parts = t.replace(/^0:/, "").split(":");
            if (parts.length === 3) return `${parts[0]}:${parts[1].padStart(2,"0")}:${parts[2].padStart(2,"0")}`;
            if (parts.length === 2) return `${parts[0]}:${parts[1].padStart(2,"0")}`;
            return t;
          };
          return (
            <div style={{
              marginBottom: 18, borderRadius: 16, overflow: "hidden",
              background: "var(--paper-2)", color: "var(--ink)",
              boxShadow: `0 0 24px rgba(var(--signal-rgb),0.13)`,
            }}>
              <div style={{ padding: "14px 16px 8px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: 14 }}>♫</span>
                    <span className="mono" style={{ fontSize: 9, letterSpacing: 1.6, fontWeight: 700, color: "var(--signal-ink)" }}>
                      WHAT THEY PLAYED AT {(FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name).toUpperCase()}
                    </span>
                  </div>
                  <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--text-3)" }}>
                    {tracks.length} TRACKS
                  </span>
                </div>
              </div>
              <div style={{ padding: "0 16px 12px" }}>
                {shown.map((t, i) => (
                  <div key={i} style={{
                    display: "flex", alignItems: "baseline", gap: 10, padding: "5px 0",
                    borderTop: i === 0 ? `1px solid rgba(var(--ink-rgb),0.06)` : "none",
                  }}>
                    <span className="mono" style={{ fontSize: 8, color: "var(--text-3)", width: 38, textAlign: "right", flexShrink: 0 }}>
                      {fmtTime(t.time)}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {t.title}
                      </div>
                      {t.artist && t.artist !== a.name && (
                        <div className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--text-3)", marginTop: 1 }}>
                          {t.artist}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {tracks.length > 8 && (
                  <button onClick={() => setTlExpanded(e => !e)} style={{
                    background: "transparent", border: "none", cursor: "pointer",
                    fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
                    color: "var(--signal-ink)", padding: "8px 0 2px", display: "block",
                  }}>
                    {tlExpanded ? "SHOW LESS ↑" : `+${tracks.length - 8} MORE TRACKS ↓`}
                  </button>
                )}
              </div>
              {edcTracklist.url && (
                <a href={edcTracklist.url} target="_blank" rel="noopener noreferrer" style={{
                  display: "block", padding: "10px 16px",
                  borderTop: "1px solid rgba(var(--ink-rgb),0.06)",
                  fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.2,
                  color: "var(--text-3)", textDecoration: "none", textAlign: "center",
                }}>SOURCE: 1001TRACKLISTS ↗</a>
              )}
            </div>
          );
        })()}

        {/* ── Spotify stats ─────────────────────────────────── */}
        {connected && spotifyStats && (spotifyStats.popularity > 0 || spotifyStats.followers > 0) && (
          <div style={{ marginBottom: 18 }}>
            <div style={{
              background: "var(--paper-2)", border: "1px solid var(--line)",
              borderRadius: 14, padding: "14px 16px", marginBottom: 8,
            }}>
              {spotifyStats.popularity > 0 && (
                <div style={{ marginBottom: spotifyStats.followers > 0 ? 12 : 0 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5 }}>
                    <span className="mono" style={{ fontSize: 8, letterSpacing: 1.4, color: "var(--muted)" }}>POPULARITY</span>
                    <span className="mono" style={{ fontSize: 9, fontWeight: 700 }}>{spotifyStats.popularity} / 100</span>
                  </div>
                  <div style={{ height: 5, background: "var(--line-2)", borderRadius: 5, overflow: "hidden" }}>
                    <div style={{
                      height: "100%", width: `${spotifyStats.popularity}%`,
                      background: `linear-gradient(90deg, rgba(var(--signal-rgb),0.53), var(--signal))`,
                      borderRadius: 5, transition: "width 0.8s ease",
                    }} />
                  </div>
                </div>
              )}
              {spotifyStats.followers > 0 && (
                <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                  <span data-artist-stat className="duo-headline" style={{ letterSpacing: -0.5, color: "var(--acc-ink)" }}>
                    {_fmtCount(spotifyStats.followers)}
                  </span>
                  <span className="mono" style={{ fontSize: 8, letterSpacing: 1.3, color: "var(--ink-2)" }}>SPOTIFY FOLLOWERS</span>
                </div>
              )}
            </div>
            {spotifyStats.genres?.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {spotifyStats.genres.slice(0, 5).map(g => (
                  <span key={g} data-artist-chip className="mono" style={{ ..._ACCENT_CHIP, letterSpacing: 1 }}>{g.toUpperCase()}</span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Last.fm stats ─────────────────────────────────── */}
        {LASTFM_KEY && lfm === undefined && (
          <div style={{ marginBottom: 18 }}>
            <div style={{ display: "flex", gap: 10, marginBottom: 12 }}>
              {[0, 1].map(i => (
                <div key={i} style={{ flex: 1, background: "var(--s2)", boxShadow: "var(--e1)", border: "none", borderRadius: "var(--rad-md)", padding: "10px 14px" }}>
                  <div className="skel" style={{ width: "50%", height: 22, marginBottom: 8 }}/>
                  <div className="skel" style={{ width: "70%", height: 9 }}/>
                </div>
              ))}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              {[0, 1, 2].map(i => <div key={i} className="skel" style={{ width: 64, height: 24, borderRadius: 999 }}/>)}
            </div>
            <div style={{ marginTop: 12 }}>
              <div className="skel" style={{ width: "100%", height: 13, marginBottom: 6 }}/>
              <div className="skel" style={{ width: "85%", height: 13, marginBottom: 6 }}/>
              <div className="skel" style={{ width: "60%", height: 13 }}/>
            </div>
          </div>
        )}
        {LASTFM_KEY && lfm && (
          <div style={{ marginBottom: 18 }}>
            {/* Listener + play count row */}
            {(lfm.listeners > 0 || lfm.playcount > 0) && (
              <div style={{
                display: "flex", gap: 10, marginBottom: 12,
              }}>
                {lfm.listeners > 0 && (
                  <div data-artist-stat-card style={{
                    flex: 1, background: "var(--s2)", boxShadow: _STAT_CARD_SHADOW, border: "none",
                    borderRadius: "var(--rad-md)", padding: "10px 14px",
                  }}>
                    <div data-artist-stat className="duo-clock" style={{ fontSize: 26, color: "var(--acc-ink)" }}>
                      {_fmtCount(lfm.listeners)}
                    </div>
                    <div className="duo-label duo-ink3" style={{ marginTop: 6 }}>
                      LISTENERS
                    </div>
                  </div>
                )}
                {lfm.playcount > 0 && (
                  <div data-artist-stat-card style={{
                    flex: 1, background: "var(--s2)", boxShadow: _STAT_CARD_SHADOW, border: "none",
                    borderRadius: "var(--rad-md)", padding: "10px 14px",
                  }}>
                    <div data-artist-stat className="duo-clock" style={{ fontSize: 26, color: "var(--acc-ink)" }}>
                      {_fmtCount(lfm.playcount)}
                    </div>
                    <div className="duo-label duo-ink3" style={{ marginTop: 6 }}>
                      TOTAL SCROBBLES
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Genre tags */}
            {lfm.tags.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                {lfm.tags.map(tag => (
                  <span key={tag} data-artist-chip className="mono" style={{ ..._ACCENT_CHIP, letterSpacing: 1.1 }}>{tag.toUpperCase()}</span>
                ))}
              </div>
            )}

            {/* Bio supplement — only show if not a stub */}
            {lfm.bio && lfm.bio.length > 40 && (
              <div style={{
                fontSize: 13, lineHeight: 1.55, color: "var(--ink-2)",
                marginBottom: 12,
              }}>
                {lfm.bio}
                {lfm.url && (
                  <a href={lfm.url} target="_blank" rel="noopener noreferrer" style={{
                    fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1,
                    color: "var(--ember-ink)", textDecoration: "none", marginLeft: 8,
                  }}>LAST.FM ↗</a>
                )}
              </div>
            )}

            {/* Fans also like — spider web */}
            <div id="artist-section-similar" />
            {lfm.similar.length > 0 && (
              <SpiderWeb
                currentArtist={a}
                currentStage={stage}
                similar={lfm.similar}
                onSelectArtist={(id) => window._pushNav ? window._pushNav({ artist: id }) : setState(st => ({ ...st, artist: id }))}
              />
            )}
          </div>
        )}

        {/* ── YouTube live set ─────────────────────────────── */}
        <div id="artist-section-livestream" />
        {(() => {
          const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(lookupName + " live set " + (FESTIVAL_CONFIG.brand || FESTIVAL_CONFIG.shortName))}`;
          return (
            <div style={{ marginBottom: 18 }}>
              <div className="duo-sect" style={{ marginBottom: 10,
                display: "flex", alignItems: "center", justifyContent: "space-between",
              }}>
                Live set
                {YOUTUBE_KEY && ytVideo ? (
                  <a href={ytSearchUrl} target="_blank" rel="noopener noreferrer" style={{
                    fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1,
                    color: "var(--ink-2)", textDecoration: "none",
                  }}>SEARCH YOUTUBE ↗</a>
                ) : null}
              </div>

              {/* Loading */}
              {YOUTUBE_KEY && ytVideo === undefined && (
                <div style={{
                  borderRadius: 16, overflow: "hidden", aspectRatio: "16/9",
                  background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                  display: "flex", alignItems: "center", justifyContent: "center",
                }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: "50%",
                    border: "2px solid var(--line)", borderTopColor: "var(--ink-2)",
                    animation: "spin 0.8s linear infinite",
                  }}/>
                </div>
              )}

              {/* Thumbnail → tap to embed */}
              {YOUTUBE_KEY && ytVideo && !ytPlaying && (
                <div onClick={() => setYtPlaying(true)} style={{
                  position: "relative", borderRadius: 16, overflow: "hidden",
                  aspectRatio: "16/9", cursor: "pointer",
                  background: "var(--paper-2)",
                  boxShadow: "0 8px 32px rgba(var(--shade-rgb),0.25)",
                }}>
                  {ytVideo.thumbnail && (
                    <img src={ytVideo.thumbnail} alt={ytVideo.title} style={{
                      width: "100%", height: "100%", objectFit: "cover", display: "block",
                    }} />
                  )}
                  <div style={{
                    position: "absolute", inset: 0,
                    background: "linear-gradient(180deg, rgba(var(--shade-rgb),0.05) 0%, rgba(var(--shade-rgb),0.15) 50%, rgba(var(--shade-rgb),0.75) 100%)",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    <div style={{
                      width: 62, height: 62, borderRadius: 62,
                      background: "rgba(var(--alert-rgb),0.92)",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      boxShadow: "0 6px 28px rgba(var(--alert-rgb),0.4), 0 2px 8px rgba(var(--shade-rgb),0.3)",
                      transition: "transform 0.15s",
                    }}>
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="var(--ink)">
                        <path d="M8 5 L19 12 L8 19 Z"/>
                      </svg>
                    </div>
                  </div>
                  <div style={{
                    position: "absolute", bottom: 0, left: 0, right: 0,
                    padding: "32px 14px 12px",
                  }}>
                    <div style={{ fontSize: 13, color: "var(--ink)", lineHeight: 1.3, fontWeight: 500 }}>{ytVideo.title}</div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 5 }}>
                      <span className="mono" style={{ fontSize: 8, letterSpacing: 1.1, color: "var(--text-3)" }}>
                        TAP TO PLAY
                      </span>
                      {ytVideo.durationMin > 0 && (
                        <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--text-3)" }}>
                          {ytVideo.durationMin >= 60
                            ? `${Math.floor(ytVideo.durationMin / 60)}H ${ytVideo.durationMin % 60}M`
                            : `${ytVideo.durationMin} MIN`}
                        </span>
                      )}
                      {ytVideo.views > 0 && (
                        <span className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--text-3)", marginLeft: "auto" }}>
                          {ytVideo.views >= 1e6
                            ? `${(ytVideo.views / 1e6).toFixed(1)}M`
                            : ytVideo.views >= 1e3
                            ? `${(ytVideo.views / 1e3).toFixed(0)}K`
                            : ytVideo.views} VIEWS
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Inline iframe after tap */}
              {YOUTUBE_KEY && ytVideo && ytPlaying && (
                <div style={{ borderRadius: "var(--rad-md)", overflow: "hidden", aspectRatio: "16/9", background: "var(--paper)" }}>
                  <iframe
                    src={`https://www.youtube.com/embed/${ytVideo.videoId}?autoplay=1`}
                    style={{ width: "100%", height: "100%", border: "none", display: "block" }}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}

              {/* No video found, or no key: one link row in the same shape as
                  Listen's play row. It was a boxed "▶ FIND A LIVE SET" card
                  holding the same search link the header already had. */}
              {(!YOUTUBE_KEY || ytVideo === null) && (
                <a href={ytSearchUrl} target="_blank" rel="noopener noreferrer" data-liveset-search style={{
                  display: "flex", alignItems: "center", gap: 12, minHeight: 52,
                  background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                  borderRadius: "var(--rad-md)", padding: "10px 14px", textDecoration: "none", color: "var(--ink)",
                }}>
                  <span aria-hidden="true" style={{
                    width: 32, height: 32, borderRadius: 32, background: "var(--alert)",
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff"><path d="M8 5 L19 12 L8 19 Z"/></svg>
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>Find {activeName}'s live sets</span>
                  <span className="mono" style={{ flexShrink: 0, fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)" }}>YOUTUBE ↗</span>
                </a>
              )}
            </div>
          );
        })()}

        {/* ── Mixcloud sets ────────────────────────────────── */}
        {(() => {
          const mcSearchUrl = `https://www.mixcloud.com/search/?q=${encodeURIComponent(lookupName + " " + (FESTIVAL_CONFIG.brand || "festival"))}`;
          return (
            <div style={{ marginBottom: 18 }}>
              <div className="duo-sect" style={{ marginBottom: 10,
                display: "flex", alignItems: "center", justifyContent: "space-between",
              }}>
                <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  Mixcloud sets
                </span>
                {/* The header link only when there are sets above it; an empty
                    section's one row is already the search. */}
                {Array.isArray(mcTracks) && mcTracks.length > 0 && <a href={mcSearchUrl} target="_blank" rel="noopener noreferrer" style={{
                  fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1,
                  color: "var(--ink-2)", textDecoration: "none",
                }}>SEARCH ↗</a>}
              </div>

              {/* Skeleton */}
              {mcTracks === undefined && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[0, 1].map(i => (
                    <div key={i} style={{ display: "flex", gap: 12, alignItems: "center", background: "var(--paper-2)", borderRadius: "var(--rad-md)", overflow: "hidden" }}>
                      <div className="skel-dark" style={{ width: 72, height: 72, flexShrink: 0, borderRadius: 0 }}/>
                      <div style={{ flex: 1, padding: "10px 14px 10px 0" }}>
                        <div className="skel-dark" style={{ width: "80%", height: 12, marginBottom: 8 }}/>
                        <div className="skel-dark" style={{ width: "50%", height: 8 }}/>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Results */}
              {Array.isArray(mcTracks) && mcTracks.length > 0 && mcTracks.map((track, idx) => (
                <div key={track.key} style={{ marginBottom: 10 }}>
                  {/* Collapsed row — tap to embed */}
                  {mcPlaying !== track.key && (
                    <div onClick={() => setMcPlaying(track.key)} style={{
                      display: "flex", gap: 12, alignItems: "center",
                      background: "var(--paper-2)", borderRadius: "var(--rad-md)", overflow: "hidden",
                      cursor: "pointer",
                    }}>
                      {/* Thumbnail */}
                      <div style={{
                        width: 72, height: 72, flexShrink: 0, position: "relative",
                        background: "rgba(var(--ink-rgb),0.06)",
                      }}>
                        {track.thumbnail && (
                          <img src={track.thumbnail} alt="" style={{
                            width: "100%", height: "100%", objectFit: "cover", display: "block",
                          }} />
                        )}
                        {/* Play button */}
                        <div style={{
                          position: "absolute", inset: 0,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          background: "rgba(var(--shade-rgb),0.35)",
                        }}>
                          <div style={{
                            width: 28, height: 28, borderRadius: 28,
                            background: "var(--signal)",
                            display: "flex", alignItems: "center", justifyContent: "center",
                          }}>
                            <svg width="10" height="10" viewBox="0 0 24 24" fill="var(--ink)">
                              <path d="M8 5 L19 12 L8 19 Z"/>
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Info */}
                      <div style={{ flex: 1, minWidth: 0, padding: "10px 14px 10px 0" }}>
                        <div style={{
                          fontSize: 12, color: "var(--ink)", lineHeight: 1.3, fontWeight: 500,
                          overflow: "hidden", textOverflow: "ellipsis",
                          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
                        }}>{track.name}</div>
                        <div style={{ display: "flex", gap: 8, marginTop: 5, alignItems: "center" }}>
                          <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--signal-ink)", fontWeight: 700 }}>
                            {track.user.toUpperCase()}
                          </span>
                          {track.duration > 0 && (
                            <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--text-3)" }}>
                              {_mcDur(track.duration)}
                            </span>
                          )}
                          {track.plays > 0 && (
                            <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--text-3)" }}>
                              {_mcFmt(track.plays)} PLAYS
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Embedded player */}
                  {mcPlaying === track.key && (
                    <div style={{ borderRadius: "var(--rad-md)", overflow: "hidden", background: "var(--paper-2)" }}>
                      <iframe
                        src={`https://www.mixcloud.com/widget/iframe/?feed=${encodeURIComponent(track.key)}&mini=0&hide_cover=0&light=0&autoplay=1`}
                        style={{ width: "100%", height: 120, border: "none", display: "block" }}
                        allow="autoplay"
                      />
                      <button onClick={() => setMcPlaying(null)} style={{
                        width: "100%", background: "transparent", border: "none",
                        padding: "8px 0 10px",
                        fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
                        color: "var(--text-3)", cursor: "pointer",
                      }}>▲ CLOSE</button>
                    </div>
                  )}
                </div>
              ))}

              {/* No results: the same one-line row as Live set's search. */}
              {Array.isArray(mcTracks) && mcTracks.length === 0 && (
                <a href={mcSearchUrl} target="_blank" rel="noopener noreferrer" data-mixcloud-search style={{
                  display: "flex", alignItems: "center", gap: 12, minHeight: 52,
                  background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                  borderRadius: "var(--rad-md)", padding: "10px 14px", textDecoration: "none", color: "var(--ink)",
                }}>
                  <span aria-hidden="true" style={{
                    width: 32, height: 32, borderRadius: 32, background: "#5000FF",
                    display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                  }}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="#fff"><path d="M8 5 L19 12 L8 19 Z"/></svg>
                  </span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, lineHeight: 1.3 }}>Find {activeName}'s mixes</span>
                  <span className="mono" style={{ flexShrink: 0, fontSize: 9, letterSpacing: 1.1, color: "var(--ink-2)" }}>MIXCLOUD ↗</span>
                </a>
              )}
            </div>
          );
        })()}

        {/* ── Upcoming shows (Ticketmaster) ────────────────── */}
        <div id="artist-section-upcoming" />
        {/* An empty or failed lookup hides the section: the career block's
            Coming up list already carries this act's festival dates, and an
            empty card under it read as a contradiction. */}
        {TICKETMASTER_KEY && !(Array.isArray(tmEvents) && tmEvents.length === 0) && (
          <div style={{ marginBottom: 18 }}>
            <div className="duo-sect" style={{ marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
              UPCOMING SHOWS
            </div>

            {tmEvents === undefined && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {[0, 1].map(i => (
                  <div key={i} style={{ background: "var(--s2)", boxShadow: "var(--e1)", border: "none", borderRadius: "var(--rad-md)", padding: "12px 16px", display: "flex", alignItems: "center", gap: 12 }}>
                    <div className="skel" style={{ width: 42, height: 56, borderRadius: 8 }}/>
                    <div style={{ flex: 1 }}>
                      <div className="skel" style={{ width: "75%", height: 13, marginBottom: 6 }}/>
                      <div className="skel" style={{ width: "50%", height: 9 }}/>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {tmEvents !== undefined && tmEvents !== null && tmEvents.length === 0 && (
              <div style={{
                padding: "16px 14px", borderRadius: "var(--rad-md)",
                background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                textAlign: "center",
              }}>
                <div aria-hidden="true" style={{ fontSize: 20, opacity: 0.3, marginBottom: 4 }}>🎤</div>
                <div className="mono" style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--ink-2)" }}>
                  {tmError ? "COULDN'T LOAD SHOWS" : "NO UPCOMING SHOWS FOUND"}
                </div>
                {tmError && (
                  <button onClick={() => { setTmError(false); setTmEvents(undefined); fetchTicketmaster(lookupName).then(setTmEvents).catch(() => { setTmEvents([]); setTmError(true); }); }} className="mono" style={{
                    marginTop: 8, padding: "6px 14px", borderRadius: 999,
                    background: "var(--s3)", border: "none",
                    color: "var(--ink)", fontSize: 9, letterSpacing: 1.2, fontWeight: 700,
                    cursor: "pointer",
                  }}>↻ RETRY</button>
                )}
              </div>
            )}

            {Array.isArray(tmEvents) && tmEvents.map((ev, idx) => (
              <div key={idx} style={{
                background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                borderRadius: "var(--rad-md)", padding: "12px 16px", marginBottom: 8,
                display: "flex", alignItems: "center", gap: 12,
              }}>
                {/* Date block */}
                <div style={{
                  flexShrink: 0, textAlign: "center",
                  background: "var(--ember)", borderRadius: 8,
                  padding: "6px 10px", minWidth: 42,
                }}>
                  <div className="mono" style={{ fontSize: 8, letterSpacing: 1.1, color: "var(--on-ember)" }}>
                    {ev.date ? _tmDate(ev.date).split(" ")[0].toUpperCase() : ""}
                  </div>
                  <div className="duo-headline" style={{ color: "var(--on-ember)", letterSpacing: -0.5 }}>
                    {ev.date ? _tmDate(ev.date).split(" ")[1].replace(",","") : "—"}
                  </div>
                  <div className="mono" style={{ fontSize: 8, letterSpacing: 0.8, color: "var(--on-ember)" }}>
                    {ev.date ? ev.date.split("-")[0] : ""}
                  </div>
                </div>

                {/* Venue info */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 500, color: "var(--ink)", lineHeight: 1.2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {ev.venueName}
                  </div>
                  <div className="mono" style={{ fontSize: 9, letterSpacing: 0.8, color: "var(--ink-2)", marginTop: 3 }}>
                    {ev.location}{ev.time ? ` · ${typeof fmt12 === "function" ? fmt12(ev.time.slice(0, 5)) : ev.time.slice(0, 5)}` : ""}
                  </div>
                </div>

                {/* Ticket link (affiliate-wrapped only when TM_AFFILIATE_BASE is set) */}
                {ev.url && (
                  <a href={tmAffiliateUrl(ev.url, "artist_shows")} target="_blank" data-plk-ticket="ticketmaster"
                    rel={tmAffiliateUrl(ev.url, "artist_shows") !== ev.url ? "sponsored noopener noreferrer" : "noopener noreferrer"} style={{
                    flexShrink: 0,
                    fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1,
                    color: "var(--ember-ink)", textDecoration: "none",
                    border: "1px solid var(--ember)", borderRadius: 999,
                    padding: "5px 9px", whiteSpace: "nowrap",
                  }}>TICKETS ↗</a>
                )}
              </div>
            ))}

            {Array.isArray(tmEvents) && tmEvents.some(ev => ev.url && tmAffiliateUrl(ev.url, "artist_shows") !== ev.url) && (
              <div data-tm-affiliate-note className="mono" style={{
                fontSize: 8, letterSpacing: 0.8, color: "var(--ink-2)", marginTop: 2,
              }}>
                Plursky may earn a commission on tickets, at no extra cost to you.
              </div>
            )}
          </div>
        )}

        {/* ── Setlist history ───────────────────────────────── */}
        <div id="artist-section-setlists" />
        {SETLISTS_PROXY_URL && !nameLookupHeld(lookupName) && (
          <div style={{ marginBottom: 18 }}>
            <div className="duo-sect" style={{ marginBottom: 10, display: "flex", alignItems: "center", gap: 8 }}>
              Setlist history
            </div>

            {setlists === undefined && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {[0, 1].map(i => (
                  <div key={i} style={{ background: "var(--paper-2)", borderRadius: "var(--rad-md)", padding: "12px 14px", border: "1px solid var(--line)" }}>
                    <div className="skel" style={{ width: "40%", height: 10, marginBottom: 8 }}/>
                    <div className="skel" style={{ width: "70%", height: 12, marginBottom: 10 }}/>
                    <div style={{ borderTop: "1px solid var(--line)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
                      {[0, 1, 2].map(j => (
                        <div key={j} style={{ display: "flex", gap: 10, alignItems: "center" }}>
                          <div className="skel" style={{ width: 18, height: 9 }}/>
                          <div className="skel" style={{ flex: 1, height: 13 }}/>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Empty is a line, not a card: most dance acts have no
                fan-transcribed setlists, and a boxed "♫ NO DOCUMENTED
                SETLISTS" read as a broken widget on nearly every artist. */}
            {setlists !== undefined && setlists !== null && setlists.length === 0 && (
              <div data-setlists-empty={slError ? "error" : "none"} className="duo-body-s duo-ink2" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "6px 12px", lineHeight: 1.45 }}>
                <span>{slError ? "Setlists didn't load." : "No setlists documented yet."}</span>
                {slError && (
                  <button onClick={() => { setSlError(false); setSetlists(undefined); fetchSetlists(lookupName).then(setSetlists).catch(() => { setSetlists([]); setSlError(true); }); }} className="hit" style={{
                    minHeight: 32, padding: "0 12px", borderRadius: 999,
                    background: "var(--s3)", border: "none",
                    color: "var(--ink)", fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                    cursor: "pointer",
                  }}>Try again</button>
                )}
              </div>
            )}

            {/* Newest first. setlist.fm returns its own order, which mixed
                Aug, Jul, then Nov on Afrojack's sheet (walkthrough W08). */}
            {Array.isArray(setlists) && _slNewestFirst(setlists).map((sl, idx) => {
              const songs = (sl.sets?.set || []).flatMap(s => s.song || []);
              const isOpen = !!slExpanded[idx];
              const displaySongs = isOpen ? songs : songs.slice(0, 5);
              const isFest = _slIsThisFestival(sl);
              const venue = sl.venue?.name || "";
              const city  = sl.venue?.city?.name || "";
              const state = _slRegion(sl.venue?.city);
              return (
                <div key={idx} style={{
                  background: "var(--paper-2)", borderRadius: "var(--rad-md)",
                  padding: "12px 14px", marginBottom: 10,
                  border: `1px solid ${isFest ? "rgba(var(--signal-rgb),0.4)" : "var(--line)"}`,
                }}>
                  <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 8 }}>
                    <div>
                      {isFest && (
                        <div className="mono" style={{ fontSize: 8, letterSpacing: 1.4, color: "var(--ember-ink)", fontWeight: 700, marginBottom: 3 }}>
                          ★ {(FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.brand || "").toUpperCase()}
                        </div>
                      )}
                      <div className="mono" style={{ fontSize: 10, letterSpacing: 0.8, color: "var(--ink)", fontWeight: 600 }}>
                        {_slDate(sl.eventDate)}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--ink-2)", marginTop: 2 }}>
                        {venue}{city ? ` · ${city}${state ? `, ${state}` : ""}` : ""}
                      </div>
                    </div>
                    {sl.url && (
                      <a href={sl.url} target="_blank" rel="noopener noreferrer" style={{
                        fontFamily: "Geist Mono, monospace", fontSize: 8, letterSpacing: 1.1,
                        color: "var(--ink-2)", textDecoration: "none", flexShrink: 0, marginLeft: 8, marginTop: 2,
                      }}>SETLIST.FM ↗</a>
                    )}
                  </div>

                  {songs.length === 0 ? (
                    <div className="mono" style={{
                      borderTop: "1px solid var(--line)", paddingTop: 8,
                      fontSize: 10, letterSpacing: 1, color: "var(--ink-2)",
                      fontStyle: "italic",
                    }}>
                      SONGS NOT DOCUMENTED · TAP SETLIST.FM ↗ FOR DETAILS
                    </div>
                  ) : (
                    <div style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}>
                      {displaySongs.map((song, si) => {
                        const sn = song.name?.toLowerCase();
                        const isBanger = spotifyStats?.topTrackNames?.includes(sn)
                                      || lfm?.topTrackNames?.includes(sn);
                        return (
                          <div key={si} style={{ display: "flex", alignItems: "center", gap: 10, padding: "3px 0" }}>
                            <span className="mono" style={{ fontSize: 9, color: "var(--ink-2)", width: 18, textAlign: "right", flexShrink: 0 }}>{si + 1}</span>
                            <span style={{ fontSize: 13, color: isBanger ? "var(--signal-ink)" : "var(--ink)", fontWeight: isBanger ? 600 : 400, flex: 1 }}>{song.name}</span>
                            {isBanger && <span className="mono" style={{ fontSize: 8, letterSpacing: 1, color: "var(--signal-ink)", fontWeight: 700 }}>BANGER</span>}
                            {song.tape && <span className="mono" style={{ fontSize: 8, color: "var(--ink-2)", letterSpacing: 1 }}>TAPE</span>}
                          </div>
                        );
                      })}
                      {songs.length > 5 && (
                        <button onClick={() => setSlExpanded(e => ({ ...e, [idx]: !e[idx] }))} style={{
                          background: "transparent", border: "none", cursor: "pointer",
                          fontFamily: "Geist Mono, monospace", fontSize: 9, letterSpacing: 1.2,
                          color: "var(--ember-ink)", padding: "6px 0 2px", display: "block",
                        }}>
                          {isOpen ? "SHOW LESS ↑" : `+${songs.length - 5} MORE SONGS ↓`}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Personal note */}
        <div style={{ marginBottom: 16 }}>
          <div className="mono" style={{ fontSize: 9, letterSpacing: 1.4, color: "var(--ink-2)", marginBottom: 6, display: "flex", alignItems: "center", gap: 6 }}>
            MY NOTE
            {note.trim() && <span style={{ width: 5, height: 5, borderRadius: 5, background: "var(--ember)" }} />}
          </div>
          <textarea
            value={note}
            onChange={e => handleNote(e.target.value)}
            placeholder="heard at Ultra 2024 · Alex recommended · must see"
            rows={2}
            maxLength={500}
            style={{
              width: "100%", padding: "10px 12px", boxSizing: "border-box",
              background: "var(--s3)", border: "none",
              borderRadius: "var(--rad-md)", resize: "none",
              fontFamily: "Geist, sans-serif", fontSize: 14, lineHeight: 1.4,
              color: "var(--ink)", outline: "none",
            }}
          />
        </div>

        {/* ── Preview player ────────────────────────────────── */}
        {/* Previews come from Spotify only (iTunes previews may only sit
            next to a store badge), and Spotify is no longer offered as a
            connection, so the row shows only for a listener who linked it
            before. Nobody else is asked to connect. */}
        {connected && <div style={{
          background: "var(--ink)", color: "var(--paper)",
          borderRadius: 16, padding: 14, marginBottom: 16,
          display: "flex", alignItems: "center", gap: 12,
        }}>
          {/* Play/Pause button */}
          <button onClick={handlePreview} aria-label={playing ? "Pause preview" : "Play preview"} aria-pressed={playing} style={{
            width: 44, height: 44, borderRadius: 44, border: "none",
            background: !connected ? "rgba(var(--ink-rgb),0.1)"
              : playing ? "var(--ember)"
              : "#1DB954",
            cursor: connected && preview !== "none" ? "pointer" : "default",
            display: "flex", alignItems: "center", justifyContent: "center",
            flexShrink: 0, transition: "background 0.2s",
          }}>
            {preview === "loading" ? (
              <div style={{
                width: 16, height: 16, borderRadius: "50%",
                border: "2px solid rgba(var(--ink-rgb),0.35)",
                borderTopColor: "var(--ink)",
                animation: "spin 0.75s linear infinite",
              }} />
            ) : playing ? (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="var(--ink)">
                <rect x="5" y="4" width="4" height="16" rx="1"/>
                <rect x="15" y="4" width="4" height="16" rx="1"/>
              </svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="var(--ink)">
                <path d="M8 5 L19 12 L8 19 Z"/>
              </svg>
            )}
          </button>

          {/* Track info */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="serif" style={{ fontSize: 16, lineHeight: 1.1 }}>
              {preview && typeof preview === "object" ? preview.name : "30-sec Preview"}
            </div>
            {/* The card is inverted (ink ground), so the status line takes the
                card's own text colour; --ink here drew it invisible. */}
            <div className="mono" data-preview-status style={{ fontSize: 9, letterSpacing: 1.2, color: "var(--paper)", opacity: 0.72, marginTop: 3 }}>
              {preview === "none"    ? "NO PREVIEW AVAILABLE"
               : preview === "loading" ? "LOADING…"
               : playing               ? "PLAYING · VIA SPOTIFY"
               :                         "TAP TO PLAY · 30 SEC"}
            </div>
          </div>

          {/* Animated waveform */}
          <div style={{ display: "flex", alignItems: "center", gap: 2, height: 22, flexShrink: 0 }}>
            {waveHeights.map((h, i) => (
              <div key={i} style={{
                width: 2.5, height: h,
                background: playing
                  ? (i % 2 === 0 ? "var(--ember)" : "#f59a36")
                  : connected ? "#1DB954" : "rgba(var(--ink-rgb),0.2)",
                borderRadius: 2,
                transition: "height 0.12s ease, background 0.3s",
              }} />
            ))}
          </div>
        </div>}

        <PhotoCreditLink artist={activeName} />
      </div>
      </ScrollBody>

      {/* Sticky save bar — primary CTA always reachable. Sibling of ScrollBody
          so flex naturally pins it to the bottom of the Screen flex column. */}
      <div style={{
        flexShrink: 0,
        padding: "12px 20px calc(10px + env(safe-area-inset-bottom)) 20px",
        background: saveFlash && saved ? "var(--acc-wash)" : "var(--bg)",
        borderTop: "1px solid var(--line)",
        display: "flex", gap: 8,
        transition: "background 0.3s ease",
      }}>
        <button onClick={handleSave} style={{
          flex: 1, padding: "14px", borderRadius: "var(--rad-sm)",
          minHeight: 52,
          background: saved ? "transparent" : "var(--acc)",
          color: saved ? "var(--ink)" : "var(--on-acc)",
          border: saved ? "1px solid var(--line-2)" : "none", cursor: "pointer",
          boxShadow: saved ? "none" : "0 10px 28px -12px var(--acc-55)",
          font: "650 17px/1.3 var(--f-ui)", letterSpacing: "-0.01em",
          transition: "background 0.2s ease, transform 0.35s var(--ease-spring)",
          transform: saveFlash ? "scale(1.03)" : "scale(1)",
        }}>
          {saveFlash && saved && <span style={{ animation: "checkIn 0.35s ease", display: "inline-block", marginRight: 4 }}>✓</span>}
          {saved ? (saveFlash ? "Saved" : "✓ Saved to lineup") : "Add to lineup"}
        </button>
        <button onClick={() => (window._pushNav || ((n) => setState({ ...state, ...n })))({ tab: "memories", memoriesNight: a.day, artist: null })} aria-label="Open memories" style={{
          width: 54, borderRadius: "var(--rad-sm)",
          background: "transparent", border: "1px solid var(--line-2)",
          cursor: "pointer", color: "var(--ink)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>
          </svg>
        </button>
      </div>
    </ScreenFrame>
  );
}

Object.assign(window, { ArtistScreen });
