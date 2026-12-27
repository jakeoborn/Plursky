var SETLISTS_PROXY_URL = "https://pzoijbqsbbwyuyjinjtj.functions.supabase.co/proxy-setlist";
var _LOOKUP_SET_NOTE = /^(?:.*\bsets?\b.*|live|detox|in the round|.*\bclassics\b.*)$/i;
function _lookupName(s) {
  var raw = String(s || "");
  var t = raw.replace(/\s*\(([^)]*)\)\s*/g, (m, inner) => _LOOKUP_SET_NOTE.test(inner.trim()) ? " " : m).replace(/\s+performing\s.*$/i, "").replace(/\s+/g, " ").trim();
  return t || raw;
}
function _b2bParts(name) {
  return String(name || "").split(/\s+b2b\s+(?![^()]*\))/i).map(s => s.trim()).filter(Boolean);
}
var _SL_TTL = 24 * 3600000;
function _slUpstreamNoResult(body) {
  return !!body && typeof body === "object" && body.code === 404 && body.status === "Not Found";
}
function _slUpstreamSetlists(body) {
  return !!body && typeof body === "object" && body.type === "setlists" && Array.isArray(body.setlist);
}
async function fetchSetlists(artistName) {
  artistName = _lookupName(artistName);
  var cacheKey = `setlist_${artistName.toLowerCase().replace(/\W+/g, "_")}_v4`;
  try {
    var c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _SL_TTL) return c.data;
  } catch {}
  try {
    var res = await fetch(`${SETLISTS_PROXY_URL}?artistName=${encodeURIComponent(artistName)}&p=1`, {
      headers: {
        "Accept": "application/json"
      },
      redirect: "error"
    });
    if (res.redirected || res.type === "opaqueredirect") {
      var e = new Error("redirect");
      e._retry = true;
      throw e;
    }
    if (res.status === 404) {
      var body = null;
      try {
        body = await res.json();
      } catch {}
      if (_slUpstreamNoResult(body)) {
        try {
          localStorage.setItem(cacheKey, JSON.stringify({
            data: [],
            fetchedAt: Date.now()
          }));
        } catch {}
        return [];
      }
    }
    if (!res.ok) {
      var _e = new Error("api");
      _e._retry = true;
      throw _e;
    }
    var json = null;
    try {
      json = await res.json();
    } catch {}
    if (!_slUpstreamSetlists(json)) throw Object.assign(new Error("shape"), {
      _retry: true
    });
    var all = json.setlist;
    var withSongs = all.filter(s => (s.sets?.set || []).some(set => (set.song || []).length > 0));
    var venueOnly = all.filter(s => !(s.sets?.set || []).some(set => (set.song || []).length > 0));
    var lists = [...withSongs.slice(0, 3), ...venueOnly.slice(0, Math.max(0, 5 - withSongs.length))].slice(0, 5);
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        data: lists,
        fetchedAt: Date.now()
      }));
    } catch {}
    return lists;
  } catch (e) {
    if (e?._retry || e instanceof TypeError) throw e;
    return [];
  }
}
function _slNewestFirst(list) {
  var key = sl => {
    var m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(sl?.eventDate || "");
    return m ? `${m[3]}${m[2]}${m[1]}` : "";
  };
  return list.slice().sort((a, b) => key(b).localeCompare(key(a)));
}
function _slRegion(city) {
  if (!city) return "";
  var cc = city.country?.code || "";
  var sc = city.stateCode || "";
  if ((cc === "US" || cc === "CA") && /^[A-Z]{2}$/.test(sc)) return sc;
  return city.country?.name || cc || "";
}
function _slDate(d) {
  var [day, m, y] = d.split("-");
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1]} ${+day}, ${y}`;
}
function _slIsThisFestival(sl) {
  var v = (sl.venue?.name || "").toLowerCase();
  var c = (sl.venue?.city?.name || "").toLowerCase();
  var brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
  var loc = (FESTIVAL_CONFIG.locationShort || FESTIVAL_CONFIG.location || "").toLowerCase();
  if (brand && v.includes(brand)) return true;
  if (brand === "edc") {
    return v.includes("las vegas motor") || v.includes("kinetic") || v.includes("cosmic") || v.includes("circuit") || v.includes("las vegas") && c.includes("las vegas");
  }
  if (brand === "acl") {
    return v.includes("zilker") || v.includes("austin city limits") || c.includes("austin") && v.includes("park");
  }
  return loc && (v.includes(loc) || c.includes(loc));
}
var YOUTUBE_KEY = "AIzaSyDl2DjwIVG-cTN-KBaJkMNmtFRKVLvPLOo";
var _YT_TTL = 24 * 3600000;
function _parseDuration(iso) {
  var m = (iso || "").match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return parseInt(m[1] || 0) * 60 + parseInt(m[2] || 0) + parseInt(m[3] || 0) / 60;
}
async function fetchYouTubeSet(artistName) {
  artistName = _lookupName(artistName);
  if (!YOUTUBE_KEY) return null;
  var cacheKey = `yt_${artistName.toLowerCase().replace(/\W+/g, "_")}_v2`;
  try {
    var c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _YT_TTL) return c.data;
  } catch {}
  try {
    var q = encodeURIComponent(`${artistName} live set full`);
    var res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=8&q=${q}&key=${YOUTUBE_KEY}`);
    if (!res.ok) {
      var e = new Error("api");
      e._retry = true;
      throw e;
    }
    var json = await res.json();
    var items = (json.items || []).filter(i => i.id?.videoId);
    if (!items.length) return null;
    var ids = items.map(i => i.id.videoId).join(",");
    var statsRes = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=contentDetails,statistics&id=${ids}&key=${YOUTUBE_KEY}`);
    var statsMap = {};
    if (statsRes.ok) {
      var sj = await statsRes.json();
      (sj.items || []).forEach(v => {
        statsMap[v.id] = {
          views: parseInt(v.statistics?.viewCount || "0"),
          durationMin: _parseDuration(v.contentDetails?.duration)
        };
      });
    }
    var brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
    var scored = items.map(i => {
      var t = (i.snippet?.title || "").toLowerCase();
      var relevance = (brand && t.includes(brand) ? 4 : 0) + (t.includes("festival") ? 2 : 0) + (t.includes("live") ? 1 : 0);
      var st = statsMap[i.id.videoId] || {
        views: 0,
        durationMin: 0
      };
      var durBonus = st.durationMin > 50 ? 6 : st.durationMin > 20 ? 4 : st.durationMin > 10 ? 1 : 0;
      var viewBonus = st.views > 0 ? Math.log10(st.views) : 0;
      return {
        i,
        score: relevance * 3 + durBonus + viewBonus,
        stats: st
      };
    });
    scored.sort((a, b) => b.score - a.score);
    var best = scored[0];
    var data = {
      videoId: best.i.id.videoId,
      title: best.i.snippet?.title || "",
      thumbnail: best.i.snippet?.thumbnails?.high?.url || best.i.snippet?.thumbnails?.default?.url || "",
      views: best.stats.views,
      durationMin: Math.round(best.stats.durationMin)
    };
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        data,
        fetchedAt: Date.now()
      }));
    } catch {}
    return data;
  } catch (e) {
    if (e?._retry || e instanceof TypeError) throw e;
    return null;
  }
}
var _MC_TTL = 24 * 3600000;
var _mixWords = t => ` ${String(t || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ø/g, "o").replace(/\$/g, "s").replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
function _mixNames(item, artistName) {
  var n = _mixWords(artistName),
    user = item && item.user || {};
  if (!n.trim()) return false;
  var joined = t => _mixWords(t).replace(/ /g, "");
  return _mixWords(item && item.name).includes(n) || _mixWords(user.name).includes(n) || joined(user.name) === joined(artistName) || joined(user.username) === joined(artistName);
}
async function fetchMixcloud(artistName) {
  artistName = _lookupName(artistName);
  var cacheKey = `mc_${artistName.toLowerCase().replace(/\W+/g, "_")}_v3`;
  try {
    var c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _MC_TTL) return c.data;
  } catch {}
  try {
    var fetchItems = async query => {
      var res = await fetch(`https://api.mixcloud.com/search/?q=${encodeURIComponent(query)}&type=cloudcast&limit=15`);
      if (!res.ok) return [];
      var json = await res.json();
      return json.data || [];
    };
    var _brand = (FESTIVAL_CONFIG.brand || "").toLowerCase();
    var _loc = (FESTIVAL_CONFIG.locationShort || "").toLowerCase();
    var items = await fetchItems(`${artistName} ${FESTIVAL_CONFIG.brand || "festival"}`);
    items = items.filter(it => _mixNames(it, artistName));
    if (!items.length) items = (await fetchItems(artistName)).filter(it => _mixNames(it, artistName));
    if (!items.length) return [];
    var an = artistName.toLowerCase();
    var now = Date.now();
    var scored = items.map(item => {
      var t = (item.name || "").toLowerCase();
      var u = (item.user?.name || "").toLowerCase();
      var plays = item.play_count || 0;
      var ageYears = (now - new Date(item.created_time || 0).getTime()) / (365.25 * 24 * 3600000);
      return {
        item,
        score: (_brand && t.includes(_brand) ? 4 : 0) + (_loc && t.includes(_loc) ? 3 : 0) + (t.includes("live") ? 2 : 0) + (t.includes("set") ? 1 : 0) + (u.includes(an) || t.includes(an) ? 2 : 0) + Math.min(Math.log10(plays + 1), 5) + (ageYears < 1 ? 3 : ageYears < 2 ? 2 : ageYears < 3 ? 1 : 0)
      };
    });
    scored.sort((a, b) => b.score - a.score);
    var data = scored.slice(0, 4).map(s => ({
      key: s.item.key,
      name: s.item.name || "",
      url: s.item.url || "",
      thumbnail: s.item.pictures?.large || s.item.pictures?.medium || null,
      user: s.item.user?.name || "",
      duration: s.item.audio_length || s.item.cloudcast_length || 0,
      plays: s.item.play_count || 0
    }));
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        data,
        fetchedAt: Date.now()
      }));
    } catch {}
    return data;
  } catch {
    return [];
  }
}
function _mcDur(s) {
  if (!s) return "";
  var h = Math.floor(s / 3600),
    m = Math.floor(s % 3600 / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function _mcFmt(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return n ? String(n) : "";
}
var _ELECTRONIC_KEYWORDS = ["electronic", "dance", "edm", "house", "techno", "trance", "dubstep", "drum and bass", "dnb", "drum & bass", "bass", "garage", "hardstyle", "breakbeat", "acid", "trap", "electro", "club", "rave", "psytrance", "tech", "ambient", "downtempo", "progressive", "synthwave", "jungle", "future bass", "moombahton", "nu-disco", "disco", "phonk", "riddim", "hardcore", "happy hardcore", "uk garage", "dance-pop", "synth"];
function _isElectronic(text) {
  if (!text) return false;
  var lower = String(text).toLowerCase();
  return _ELECTRONIC_KEYWORDS.some(k => lower.includes(k));
}
function _validateGenreMatch(lineupGenre, ...externalFields) {
  if (!_isElectronic(lineupGenre)) return true;
  return externalFields.some(_isElectronic);
}
var LASTFM_KEY = "aae1625166e1c4fa3197ef44774c4ead";
var _LFM_TTL = 24 * 3600000;
async function fetchLastfm(artistName, lineupGenre) {
  artistName = _lookupName(artistName);
  if (!LASTFM_KEY) return null;
  var cacheKey = `lfm_${artistName.toLowerCase().replace(/\W+/g, "_")}_v2`;
  try {
    var c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _LFM_TTL) return c.data;
  } catch {}
  try {
    var base = `https://ws.audioscrobbler.com/2.0/?format=json&api_key=${LASTFM_KEY}`;
    var enc = encodeURIComponent(artistName);
    var [infoRes, simRes, topRes] = await Promise.all([fetch(`${base}&method=artist.getinfo&artist=${enc}`), fetch(`${base}&method=artist.getsimilar&artist=${enc}&limit=5`), fetch(`${base}&method=artist.gettoptracks&artist=${enc}&limit=20`)]);
    var infoJson = infoRes.ok ? await infoRes.json() : null;
    var simJson = simRes.ok ? await simRes.json() : null;
    var topJson = topRes.ok ? await topRes.json() : null;
    var info = infoJson?.artist;
    var similar = (simJson?.similarartists?.artist || []).slice(0, 5);
    var lfmTagText = (info?.tags?.tag || []).map(t => t.name).join(" ");
    if (info && !_validateGenreMatch(lineupGenre, lfmTagText, info?.bio?.summary)) {
      try {
        localStorage.setItem(cacheKey, JSON.stringify({
          data: null,
          fetchedAt: Date.now()
        }));
      } catch {}
      return null;
    }
    var listeners = parseInt(info?.stats?.listeners || "0", 10);
    var playcount = parseInt(info?.stats?.playcount || "0", 10);
    var SKIP = new Set(["seen live", "male vocalists", "all", "pop"]);
    var tags = (info?.tags?.tag || []).map(t => t.name).filter(t => !SKIP.has(t.toLowerCase())).slice(0, 5);
    var rawBio = info?.bio?.summary || "";
    var bio = rawBio.replace(/<a[^>]*>.*?<\/a>/gi, "").replace(/<[^>]+>/g, "").trim().split("\n")[0].slice(0, 280);
    var topTrackNames = (topJson?.toptracks?.track || []).map(t => (t.name || "").toLowerCase()).filter(Boolean);
    var data = {
      listeners,
      playcount,
      tags,
      bio,
      similar,
      topTrackNames,
      url: info?.url || null
    };
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        data,
        fetchedAt: Date.now()
      }));
    } catch {}
    return data;
  } catch {
    return null;
  }
}
var _ACCENT_CHIP = {
  fontSize: 9,
  padding: "4px 10px",
  borderRadius: 999,
  fontWeight: 600,
  background: "transparent",
  border: "1.5px solid var(--acc)",
  color: "var(--acc-ink)"
};
var _STAT_CARD_SHADOW = "var(--e1), inset 0 -2px 0 var(--acc-55)";
function _fmtCount(n) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K`;
  return String(n);
}
var TICKETMASTER_KEY = "GKAPS1SP4GIKOCNfR5iTDyzqR0G2yuxE";
var _TM_TTL = 6 * 3600000;
async function fetchTicketmaster(artistName) {
  artistName = _lookupName(artistName);
  if (!TICKETMASTER_KEY) return null;
  var cacheKey = `tm_${artistName.toLowerCase().replace(/\W+/g, "_")}_v1`;
  try {
    var c = JSON.parse(localStorage.getItem(cacheKey) || "null");
    if (c && Date.now() - c.fetchedAt < _TM_TTL) return c.data;
  } catch {}
  try {
    var res = await fetch(`https://app.ticketmaster.com/discovery/v2/events.json` + `?keyword=${encodeURIComponent(artistName)}&classificationName=music` + `&sort=date,asc&size=6&apikey=${TICKETMASTER_KEY}`);
    if (!res.ok) {
      var e = new Error("api");
      e._retry = true;
      throw e;
    }
    var json = await res.json();
    var events = (json._embedded?.events || []).map(ev => {
      var venue = ev._embedded?.venues?.[0] || {};
      var city = venue.city?.name || "";
      var state = venue.state?.stateCode || venue.country?.countryCode || "";
      return {
        name: ev.name,
        date: ev.dates?.start?.localDate || "",
        time: ev.dates?.start?.localTime || "",
        venueName: venue.name || "",
        location: [city, state].filter(Boolean).join(", "),
        url: ev.url || null
      };
    }).filter(ev => ev.date);
    var data = events.slice(0, 5);
    try {
      localStorage.setItem(cacheKey, JSON.stringify({
        data,
        fetchedAt: Date.now()
      }));
    } catch {}
    return data;
  } catch (e) {
    if (e?._retry || e instanceof TypeError) throw e;
    return [];
  }
}
var TM_AFFILIATE_BASE = "";
var _TM_AFF_BASE_RE = /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+\/c\/\d+\/\d+\/\d+$/i;
var _TM_HOST_RE = /(^|\.)ticketmaster\.(com|ca|co\.uk|ie|com\.au|com\.mx|de|nl|be|es|fr|it|at|ch|dk|no|se|fi|pl|co\.nz|ae)$/i;
function tmAffiliateUrl(url, subId, base = TM_AFFILIATE_BASE) {
  if (!url || !base || !_TM_AFF_BASE_RE.test(base)) return url;
  var u;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  if (u.protocol !== "https:" || !_TM_HOST_RE.test(u.hostname)) return url;
  var sub = String(subId || "plursky").replace(/[^a-z0-9_-]/gi, "_").slice(0, 64);
  return `${base}?u=${encodeURIComponent(u.href)}&subId1=${encodeURIComponent(sub)}`;
}
function _tmDate(d) {
  var [y, m, day] = d.split("-");
  return `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][+m - 1]} ${+day}, ${y}`;
}
var ARTIST_NOTES_KEY = "artist_notes_v1";
var _noteSyncTimer = null;
function _getArtistNotes() {
  try {
    return JSON.parse(localStorage.getItem(ARTIST_NOTES_KEY) || "{}");
  } catch {
    return {};
  }
}
function SpiderWeb({
  currentArtist,
  currentStage,
  similar,
  onSelectArtist
}) {
  var W = 300,
    H = 272;
  var cx = W / 2,
    cy = 122;
  var R = 98;
  var nodes = similar.slice(0, 6).map((s, i, arr) => {
    var angle = i / arr.length * Math.PI * 2 - Math.PI / 2;
    var sn = s.name.toLowerCase().trim();
    var edcArtist = ARTISTS.find(ar => {
      var an = ar.name.toLowerCase().trim();
      if (nameLookupHeld(ar.name)) return false;
      return an === sn || an.includes(sn) || sn.includes(an);
    });
    var edcStage = edcArtist ? STAGES.find(st => st.id === edcArtist.stage) : null;
    return {
      name: s.name,
      x: cx + Math.cos(angle) * R,
      y: cy + Math.sin(angle) * R,
      edcArtist,
      edcStage
    };
  });
  var edcCount = nodes.filter(n => n.edcArtist).length;
  var twoLines = (str, max) => {
    var n = actDisplayName(str);
    if (n.length <= max || !n.includes(" ")) return [n];
    var mid = n.length / 2;
    var best = -1;
    for (var i = 0; i < n.length; i++) if (n[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
    return [n.slice(0, best), n.slice(best + 1)];
  };
  return React.createElement("div", {
    className: "duo-card",
    style: {
      padding: "14px 12px 8px",
      marginBottom: 18
    }
  }, React.createElement("div", {
    style: {
      marginBottom: 6,
      padding: "0 4px"
    }
  }, React.createElement("span", {
    className: "duo-label duo-ink3",
    style: {
      display: "block"
    }
  }, "Similar artists"), edcCount > 0 && React.createElement("span", {
    className: "duo-body-s duo-acc",
    style: {
      display: "block",
      marginTop: 4,
      fontWeight: 650
    }
  }, edcCount, " also at ", FESTIVAL_CONFIG.brand || FESTIVAL_CONFIG.shortName || "this festival", " — tap to explore")), React.createElement("svg", {
    viewBox: `0 0 ${W} ${H}`,
    width: "100%",
    style: {
      display: "block",
      overflow: "visible"
    }
  }, React.createElement("defs", null, nodes.filter(n => n.edcStage).map((n, i) => React.createElement("radialGradient", {
    key: `rg${i}`,
    id: `spkGrad${i}`,
    cx: "50%",
    cy: "50%",
    r: "50%"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "var(--text-3)",
    stopOpacity: "0.28"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "var(--text-3)",
    stopOpacity: "0"
  })))), nodes.map((n, i) => React.createElement("line", {
    key: `l${i}`,
    x1: cx,
    y1: cy,
    x2: n.x,
    y2: n.y,
    stroke: n.edcStage ? "var(--line-2)" : "rgba(var(--ink-rgb),0.07)",
    strokeWidth: n.edcStage ? 1.4 : 0.8,
    opacity: n.edcStage ? 0.5 : 1,
    strokeDasharray: n.edcStage ? undefined : "2.5 4"
  })), nodes.map((n, i) => n.edcStage && React.createElement("circle", {
    key: `h${i}`,
    cx: n.x,
    cy: n.y,
    r: 34,
    fill: `url(#spkGrad${nodes.filter(x => x.edcStage).indexOf(n)})`
  })), React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: 32,
    fill: "var(--signal)"
  }), React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: 37,
    fill: "none",
    stroke: "var(--signal)",
    strokeWidth: 1,
    opacity: 0.3
  }), (() => {
    var ln = twoLines(currentArtist.name, 10);
    return React.createElement("text", {
      x: cx,
      y: cy - (ln.length - 1) * 5,
      textAnchor: "middle",
      dominantBaseline: "middle",
      fill: "var(--on-signal)",
      fontSize: ln.length > 1 || currentArtist.name.length > 10 ? 8 : 9,
      fontFamily: "Geist Mono, monospace",
      fontWeight: "700"
    }, ln.map((t, i) => React.createElement("tspan", {
      key: i,
      x: cx,
      dy: i ? 10 : 0
    }, t)));
  })(), nodes.map((n, i) => {
    var r = n.edcArtist ? 21 : 14;
    var labelY = n.y + r + 13;
    var dayLabel = n.edcArtist ? DAYS.find(d => d.n === n.edcArtist.day)?.label : null;
    return React.createElement("g", {
      key: `n${i}`,
      onClick: () => n.edcArtist && onSelectArtist(n.edcArtist.id),
      style: {
        cursor: n.edcArtist ? "pointer" : "default"
      }
    }, n.edcArtist && React.createElement("circle", {
      cx: n.x,
      cy: n.y,
      r: 38,
      fill: "transparent"
    }), React.createElement("circle", {
      cx: n.x,
      cy: n.y,
      r: r,
      fill: n.edcStage ? "var(--paper-3)" : "rgba(var(--ink-rgb),0.07)",
      stroke: n.edcStage ? "none" : "rgba(var(--ink-rgb),0.22)",
      strokeWidth: 1
    }), n.edcStage && React.createElement("circle", {
      cx: n.x,
      cy: n.y,
      r: r + 6,
      fill: "none",
      stroke: "var(--line-2)",
      strokeWidth: 0.9,
      opacity: 0.35
    }), React.createElement("text", {
      x: n.x,
      y: labelY,
      textAnchor: "middle",
      fill: n.edcStage ? "var(--ink)" : "var(--text-2)",
      fontSize: 7.5,
      fontFamily: "Geist Mono, monospace",
      fontWeight: n.edcStage ? "600" : "400"
    }, twoLines(n.name, 13).map((t, i) => React.createElement("tspan", {
      key: i,
      x: n.x,
      dy: i ? 9 : 0
    }, t))), n.edcStage && dayLabel && React.createElement("text", {
      x: n.x,
      y: labelY + 11 + (twoLines(n.name, 13).length - 1) * 9,
      textAnchor: "middle",
      fill: "var(--text-2)",
      fontSize: 7,
      fontFamily: "Geist Mono, monospace",
      fontWeight: "700"
    }, n.edcStage.short, " · ", dayLabel));
  })));
}
function ShareArtistButton({
  artist,
  backed
}) {
  var [copied, setCopied] = React.useState(false);
  var handleShare = () => {
    var fid = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG.id || "";
    var url = `${window.location.origin}${window.location.pathname}?${fid ? `f=${encodeURIComponent(fid)}&` : ""}artist=${encodeURIComponent(artist.id)}`;
    if (navigator.share) {
      navigator.share({
        title: artist.name + " @ " + (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name),
        url
      }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(url).then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }).catch(() => {});
    }
  };
  return React.createElement("button", {
    onClick: handleShare,
    "aria-label": copied ? "Link copied" : "Share artist",
    className: "hit",
    style: {
      width: 32,
      height: 32,
      borderRadius: 32,
      background: copied ? "rgba(var(--signal-rgb),0.85)" : backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.15)",
      backdropFilter: "blur(8px)",
      border: "1px solid rgba(var(--ink-rgb),0.3)",
      color: "var(--ink)",
      cursor: "pointer",
      fontSize: 14,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "background 0.2s"
    }
  }, copied ? "✓" : React.createElement("svg", {
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("circle", {
    cx: "18",
    cy: "5",
    r: "3"
  }), React.createElement("circle", {
    cx: "6",
    cy: "12",
    r: "3"
  }), React.createElement("circle", {
    cx: "18",
    cy: "19",
    r: "3"
  }), React.createElement("path", {
    d: "M8.59 13.51 L15.42 17.49"
  }), React.createElement("path", {
    d: "M15.41 6.51 L8.59 10.49"
  })));
}
function _YourMomentThumb({
  moment,
  accent,
  onClick,
  style: overrideStyle
}) {
  var thumb = useMomentThumb(moment),
    {
      url
    } = thumb;
  return React.createElement("button", {
    onClick: onClick,
    "aria-label": "Open moment",
    style: {
      width: 76,
      height: 76,
      flexShrink: 0,
      borderRadius: "var(--rad-sm)",
      overflow: "hidden",
      background: "var(--paper-2)",
      border: `1px solid rgba(var(--signal-rgb),0.13)`,
      padding: 0,
      cursor: "pointer",
      position: "relative",
      ...overrideStyle
    }
  }, url || thumb.noPoster ? moment.kind === "video" ? React.createElement(React.Fragment, null, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb
  }), React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontSize: 18,
      textShadow: "0 1px 4px rgba(var(--shade-rgb),0.7)",
      pointerEvents: "none"
    }
  }, "▶")) : React.createElement("img", {
    src: url,
    alt: "",
    style: {
      width: "100%",
      height: "100%",
      objectFit: "cover",
      display: "block"
    }
  }) : React.createElement("span", {
    className: "mono",
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 8,
      letterSpacing: 1.2,
      color: "var(--ink-2)",
      fontWeight: 700
    }
  }, "···"));
}
function YourPhotosStrip({
  artistId,
  night,
  accent,
  onOpen,
  artistObj,
  onOpenMap
}) {
  var [moments, setMoments] = React.useState(() => {
    try {
      return _readMoments();
    } catch {
      return {};
    }
  });
  React.useEffect(() => {
    var refresh = () => {
      try {
        setMoments(_readMoments());
      } catch {}
    };
    window.addEventListener("plursky-moments-change", refresh);
    refresh();
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  var mine = React.useMemo(() => {
    var scoped = typeof _activeMoments === "function" ? _activeMoments(moments) : moments;
    var out = [];
    for (var n of Object.keys(scoped)) {
      for (var m of scoped[n] || []) {
        if (m.artistId === artistId) out.push(m);
      }
    }
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [moments, artistId]);
  var [lightbox, setLightbox] = React.useState(null);
  var openAt = i => setLightbox({
    moments: mine,
    index: i
  });
  var updateMoment = (mom, patch) => {
    try {
      var all = _readMoments();
      for (var n of Object.keys(all)) {
        all[n] = (all[n] || []).map(m => m.id === mom.id ? {
          ...m,
          ...patch
        } : m);
      }
      _writeMoments(all);
      setLightbox(lb => lb ? {
        ...lb,
        moments: lb.moments.map(m => m.id === mom.id ? {
          ...m,
          ...patch
        } : m)
      } : lb);
    } catch {}
  };
  if (mine.length === 0) {
    return (React.createElement("div", {
        "data-artist-moments-empty": true,
        style: {
          display: "flex",
          alignItems: "center",
          gap: 12,
          marginBottom: 18,
          padding: "10px 14px",
          border: "1.5px dashed var(--acc-55)",
          borderRadius: "var(--rad-md)"
        }
      }, React.createElement("svg", {
        "data-artist-moments-glyph": true,
        "aria-hidden": "true",
        width: "22",
        height: "22",
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.8",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        style: {
          flexShrink: 0,
          color: "var(--acc-ink)"
        }
      }, React.createElement("path", {
        d: "M4 8h3l2-3h6l2 3h3v11H4z"
      }), React.createElement("circle", {
        cx: "12",
        cy: "13",
        r: "3.5"
      })), React.createElement("div", {
        style: {
          minWidth: 0
        }
      }, React.createElement("div", {
        className: "duo-sect"
      }, "Your moments"), React.createElement("div", {
        style: {
          font: "400 13px/1.385 var(--f-ui)",
          color: "var(--ink-2)",
          marginTop: 2
        }
      }, "Photos and clips from this set will show here.")))
    );
  }
  var preview = mine.slice(0, 8);
  var more = mine.length - preview.length;
  var vids = mine.filter(m => m.kind === "video").length;
  return React.createElement("div", {
    style: {
      marginBottom: 18,
      borderRadius: 16,
      overflow: "hidden",
      background: "var(--night)",
      color: "var(--ink)",
      boxShadow: `0 0 24px rgba(var(--signal-rgb),0.13), inset 0 1px 0 rgba(var(--ink-rgb),0.06)`
    }
  }, React.createElement("div", {
    style: {
      padding: "14px 16px 10px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 2
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, React.createElement("div", {
    style: {
      width: 6,
      height: 6,
      borderRadius: "50%",
      background: accent,
      boxShadow: `0 0 8px ${accent}`
    }
  }), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.6,
      fontWeight: 700,
      color: "var(--signal-ink)"
    }
  }, "YOUR MOMENTS")), React.createElement("button", {
    onClick: () => onOpen(night),
    className: "mono",
    style: {
      background: "rgba(var(--ink-rgb),0.08)",
      border: "1px solid rgba(var(--ink-rgb),0.1)",
      borderRadius: 999,
      padding: "4px 10px",
      cursor: "pointer",
      color: "var(--text-3)",
      fontSize: 8,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "VIEW ALL →")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 8,
      marginTop: 4
    }
  }, React.createElement("span", {
    className: "serif",
    style: {
      fontSize: 20,
      color: "var(--ink)"
    }
  }, mine.length), React.createElement("span", {
    style: {
      fontSize: 10,
      color: "var(--text-3)"
    }
  }, mine.length === 1 ? "memory" : "memories", vids > 0 ? ` · ${vids} video${vids > 1 ? "s" : ""}` : ""))), React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 6,
      overflowX: "auto",
      padding: "0 16px 12px",
      scrollbarWidth: "none",
      WebkitOverflowScrolling: "touch"
    }
  }, preview.map((m, i) => React.createElement(_YourMomentThumb, {
    key: m.id,
    moment: m,
    accent: accent,
    onClick: () => openAt(i),
    style: {
      width: 82,
      height: 110,
      borderRadius: 8,
      border: `1px solid rgba(var(--ink-rgb),0.08)`,
      boxShadow: i === 0 ? `0 0 12px rgba(var(--signal-rgb),0.2)` : undefined
    }
  })), more > 0 && React.createElement("button", {
    onClick: () => onOpen(night),
    className: "mono",
    "aria-label": `View all ${mine.length} moments`,
    style: {
      width: 82,
      height: 110,
      flexShrink: 0,
      borderRadius: 8,
      background: "rgba(var(--ink-rgb),0.04)",
      border: "1px solid rgba(var(--ink-rgb),0.08)",
      color: "var(--signal-ink)",
      cursor: "pointer",
      fontSize: 13,
      fontWeight: 700,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "+", more)), artistObj && mine.length > 0 && React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      padding: "0 16px 14px"
    }
  }, React.createElement("button", {
    onClick: () => window._shareArtistCollage?.(artistObj, mine),
    className: "mono",
    style: {
      flex: 1,
      padding: "8px 0",
      borderRadius: 8,
      background: `rgba(var(--signal-rgb),0.09)`,
      border: `1px solid rgba(var(--signal-rgb),0.25)`,
      color: "var(--signal-ink)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "SHARE COLLAGE"), React.createElement("button", {
    onClick: () => window._shareArtistCollage?.(artistObj, mine, "gif"),
    className: "mono",
    style: {
      flex: 1,
      padding: "8px 0",
      borderRadius: 8,
      background: "rgba(var(--signal-rgb),0.15)",
      border: "1px solid rgba(var(--signal-rgb),0.35)",
      color: "var(--signal-ink)",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "CREATE GIF")), artistObj && mine.length > 0 && React.createElement("div", {
    style: {
      padding: "0 16px 14px"
    }
  }, React.createElement("button", {
    onClick: () => window._shareScopedRecap?.({
      scope: "artist",
      artist: artistObj,
      moments: mine
    }),
    style: {
      width: "100%",
      minHeight: 44,
      padding: "0 16px",
      borderRadius: "var(--rad-md)",
      background: "var(--signal)",
      border: "none",
      color: "var(--on-signal)",
      cursor: "pointer",
      fontSize: 15,
      lineHeight: "20px",
      fontWeight: 600,
      fontFamily: "inherit"
    }
  }, "My ", artistObj.name, " set")), lightbox && typeof MomentLightbox === "function" && React.createElement(MomentLightbox, {
    moments: lightbox.moments,
    index: lightbox.index,
    onClose: () => setLightbox(null),
    onIndexChange: i => setLightbox(lb => lb ? {
      ...lb,
      index: i
    } : lb),
    onArtistClick: () => setLightbox(null),
    onUpdate: updateMoment
  }));
}
function _genreToVfx(genre) {
  var g = (genre || "").toLowerCase();
  if (/trance|psy|progressive/.test(g)) return "laser";
  if (/dubstep|bass|dnb|drum/.test(g)) return "strobe";
  if (/house|disco|afro|garage/.test(g)) return "haze";
  if (/techno|industrial|electro/.test(g)) return "grid";
  if (/hardstyle|hardcore|hard dance/.test(g)) return "pyro";
  if (/rock|indie|alternative|punk/.test(g)) return "spotlight";
  if (/hip.?hop|r&b|rap|trap/.test(g)) return "neon";
  if (/country|folk|americana/.test(g)) return "amber";
  return "glow";
}
function ArtistAtmosphere({
  genre,
  stageColor,
  tier
}) {
  var {
    active: bsActive
  } = useBatterySaver();
  var prefersReduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  if (bsActive || prefersReduced) return null;
  var intense = tier === 3;
  return React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      pointerEvents: "none",
      zIndex: 1
    }
  }, React.createElement("div", {
    style: {
      position: "absolute",
      inset: "-30%",
      background: `radial-gradient(ellipse at 30% 80%, rgba(var(--signal-rgb),0.21), transparent 60%)`,
      animation: `vfx-wash ${intense ? 3 : 5}s ease-in-out infinite`
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      inset: "-30%",
      background: `radial-gradient(ellipse at 70% 20%, rgba(var(--signal-rgb),0.15), transparent 55%)`,
      animation: `vfx-wash ${intense ? 4 : 6}s ease-in-out 2s infinite`
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      bottom: 0,
      left: 0,
      right: 0,
      height: "45%",
      background: `linear-gradient(0deg, rgba(var(--signal-rgb),0.16), transparent)`
    }
  }), intense && React.createElement("div", {
    style: {
      position: "absolute",
      top: 0,
      width: "50%",
      height: "100%",
      background: `radial-gradient(ellipse at 50% 30%, rgba(var(--ink-rgb),0.06), transparent 70%)`,
      animation: "vfx-scan 10s ease-in-out infinite",
      filter: "blur(30px)"
    }
  }));
}
function PyroStarburst({
  color
}) {
  var {
    active: bsActive
  } = useBatterySaver();
  var prefersReduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  var [fired, setFired] = React.useState(false);
  var [visible, setVisible] = React.useState(!bsActive && !prefersReduced);
  React.useEffect(() => {
    var t1 = setTimeout(() => setFired(true), 80);
    var t2 = setTimeout(() => setVisible(false), 1800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);
  var sparks = React.useMemo(() => Array.from({
    length: 28
  }, (_, i) => {
    var angle = i / 28 * Math.PI * 2 + i % 3 * 0.15;
    var dist = 50 + i % 5 * 20;
    return {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist - 25,
      size: 2 + i % 4 * 1.2,
      color: i % 4 === 0 ? "var(--signal-ink)" : i % 4 === 1 ? color : i % 4 === 2 ? "var(--ink)" : "var(--signal-ink)",
      delay: i % 7 * 25
    };
  }), [color]);
  if (!visible) return null;
  return React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      pointerEvents: "none",
      zIndex: 2
    }
  }, sparks.map((s, i) => React.createElement("div", {
    key: i,
    style: {
      position: "absolute",
      left: "50%",
      top: "38%",
      width: s.size,
      height: s.size,
      borderRadius: "50%",
      background: s.color,
      boxShadow: `0 0 ${s.size * 3}px ${s.color}`,
      transform: fired ? `translate(${s.x}px, ${s.y}px) scale(0.2)` : "translate(0, 0) scale(1.8)",
      opacity: fired ? 0 : 1,
      transition: `all ${0.7 + i % 4 * 0.15}s ease-out ${s.delay}ms`
    }
  })), !fired && React.createElement("div", {
    style: {
      position: "absolute",
      left: "50%",
      top: "38%",
      width: 6,
      height: 6,
      borderRadius: "50%",
      background: "var(--ink)",
      marginLeft: -3,
      marginTop: -3,
      boxShadow: `0 0 30px 10px rgba(var(--ink-rgb),0.6), 0 0 60px 20px rgba(var(--signal-rgb),0.33)`
    }
  }));
}
function _spotifyEmbedId(id) {
  return /^[A-Za-z0-9]{22}$/.test(String(id || "")) ? id : null;
}
function SpotifyArtistPlayer({
  name,
  spotifyId,
  searchUrl
}) {
  var known = _spotifyEmbedId(spotifyId);
  var [phase, setPhase] = React.useState("idle");
  var [foundId, setFoundId] = React.useState(null);
  React.useEffect(() => {
    setPhase("idle");
    setFoundId(null);
  }, [name, known]);
  var id = known || foundId;
  var open = () => {
    if (id) {
      setPhase("playing");
      return;
    }
    if (typeof SPOTIFY_PHOTO_PROXY_URL !== "string") {
      setPhase("missing");
      return;
    }
    setPhase("finding");
    fetch(SPOTIFY_PHOTO_PROXY_URL + "?name=" + encodeURIComponent(name)).then(r => r.ok ? r.json() : null).then(d => {
      var got = _spotifyEmbedId(d && d.spotifyId);
      if (got) {
        setFoundId(got);
        setPhase("playing");
      } else setPhase("missing");
    }).catch(() => setPhase("missing"));
  };
  var held = !known && nameLookupHeld(name);
  return React.createElement("div", {
    "data-spotify-player": held ? "unlinked" : phase,
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    className: "duo-sect",
    style: {
      marginBottom: 10
    }
  }, "Listen"), phase === "playing" && id ? React.createElement("iframe", {
    title: "Spotify player: " + name,
    src: "https://open.spotify.com/embed/artist/" + id + "?utm_source=plursky",
    width: "100%",
    height: "152",
    loading: "lazy",
    allow: "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture",
    style: {
      display: "block",
      border: "none",
      borderRadius: 12
    }
  }) : held || phase === "missing" ? React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      padding: "12px 14px",
      borderRadius: 12,
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      color: "var(--ink-2)"
    }
  }, held ? "We haven't confirmed which Spotify profile is " + name + "'s." : "Couldn't find " + name + " on Spotify."), React.createElement("a", {
    href: searchUrl,
    target: "_blank",
    rel: "noopener noreferrer",
    style: {
      fontSize: 13,
      fontWeight: 600,
      color: "var(--ink)",
      textDecoration: "none",
      whiteSpace: "nowrap"
    }
  }, "Search ↗")) : React.createElement("button", {
    type: "button",
    onClick: open,
    disabled: phase === "finding",
    "aria-label": "Play " + name + " on Spotify",
    style: {
      width: "100%",
      minHeight: 52,
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "0 14px",
      borderRadius: 12,
      cursor: phase === "finding" ? "progress" : "pointer",
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      font: "inherit",
      textAlign: "left"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 30,
      height: 30,
      borderRadius: "50%",
      flexShrink: 0,
      background: "var(--spotify)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    width: "12",
    height: "12",
    viewBox: "0 0 24 24",
    fill: "#000"
  }, React.createElement("path", {
    d: "M8 5 L19 12 L8 19 Z"
  }))), React.createElement("span", {
    style: {
      fontSize: 14,
      fontWeight: 600,
      flex: 1
    }
  }, phase === "finding" ? "Finding " + name + " on Spotify…" : "Play " + name + "'s top songs"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.1,
      color: "var(--ink-2)"
    }
  }, "SPOTIFY")));
}
function announcedDay(a, days = DAYS) {
  if (a?.day == null) return null;
  var d = days.find(x => x.n === a.day) || {
    n: a.day,
    label: `DAY ${a.day}`
  };
  return /^tba$/i.test(String(d.label).trim()) ? null : d;
}
function _ArtistSectionChips({
  sections,
  artistId
}) {
  var [activeChip, setActiveChip] = React.useState(sections[0].id);
  React.useEffect(() => {
    if (!window.IntersectionObserver) return;
    var obs = new IntersectionObserver(entries => {
      for (var e of entries) {
        if (e.isIntersecting) {
          setActiveChip(e.target.id);
          break;
        }
      }
    }, {
      rootMargin: "-40% 0px -50% 0px",
      threshold: 0
    });
    sections.forEach(s => {
      var el = document.getElementById(s.id);
      if (el) obs.observe(el);
    });
    return () => obs.disconnect();
  }, [artistId]);
  return React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      overflowX: "auto",
      overflowY: "hidden",
      marginBottom: 8,
      marginLeft: -20,
      marginRight: -20,
      paddingLeft: 20,
      paddingRight: 20,
      scrollbarWidth: "none"
    }
  }, sections.map(c => {
    var on = activeChip === c.id;
    return React.createElement("button", {
      key: c.id,
      className: "duo-chip",
      "aria-pressed": on,
      onClick: () => {
        document.getElementById(c.id)?.scrollIntoView({
          behavior: "smooth",
          block: "start"
        });
      }
    }, React.createElement("span", null, c.label));
  }));
}
function ArtistScreen({
  state,
  setState
}) {
  var a = ARTISTS.find(ar => ar.id === state.artist);
  return a ? React.createElement(_ArtistScreenBody, {
    a: a,
    state: state,
    setState: setState
  }) : null;
}
function _ArtistScreenBody({
  a,
  state,
  setState
}) {
  var stage = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
  var b2bParts = _b2bParts(a.name);
  var isB2B = b2bParts.length > 1;
  var [activeB2B, setActiveB2B] = React.useState(0);
  React.useEffect(() => {
    setActiveB2B(0);
  }, [a.id]);
  var activeName = isB2B ? b2bParts[activeB2B] : a.name;
  var lookupName = _lookupName(activeName);
  var heroPhotoMachine = useArtistPhotoMachine(activeName, {
    key: a.id + "|" + activeName,
    canFetch: reason => reason === "mount" && (!!(localStorage.getItem("spotify_token") || localStorage.getItem("spotify_refresh_token")) || typeof _photoProxyUsable === "function" && _photoProxyUsable())
  });
  var heroCacheRec = heroPhotoMachine.rec;
  var saved = state.saved.includes(a.id);
  var [saveFlash, setSaveFlash] = React.useState(false);
  var handleSave = () => {
    toggleSave(state, setState, a.id);
    setSaveFlash(true);
    navigator.vibrate?.([saved ? 15 : 35]);
    setTimeout(() => setSaveFlash(false), 400);
  };
  var [note, setNote] = React.useState(() => _getArtistNotes()[a.id] || "");
  var handleNote = text => {
    setNote(text);
    var notes = _getArtistNotes();
    if (text.trim()) {
      notes[a.id] = text;
      window.sbMarkSaved?.("note:" + a.id);
    } else {
      delete notes[a.id];
      window.sbMarkRemoved?.("note:" + a.id);
    }
    try {
      localStorage.setItem(ARTIST_NOTES_KEY, JSON.stringify(notes));
    } catch {}
    try {
      clearTimeout(_noteSyncTimer);
      _noteSyncTimer = setTimeout(() => {
        try {
          window.sbPushMoments?.()?.catch?.(() => {});
        } catch {}
      }, 2500);
    } catch {}
  };
  var [lfm, setLfm] = React.useState(undefined);
  var [setlists, setSetlists] = React.useState(undefined);
  var [slExpanded, setSlExpanded] = React.useState({});
  var [ytVideo, setYtVideo] = React.useState(undefined);
  var [ytPlaying, setYtPlaying] = React.useState(false);
  var [tmEvents, setTmEvents] = React.useState(undefined);
  var [tmError, setTmError] = React.useState(false);
  var [mcTracks, setMcTracks] = React.useState(undefined);
  var [mcPlaying, setMcPlaying] = React.useState(null);
  var heroPhoto = heroPhotoMachine.url;
  var heroBgRef = React.useRef(null);
  var [heroAspect, setHeroAspect] = React.useState(0);
  React.useLayoutEffect(() => {
    var el = heroBgRef.current;
    if (!el || !heroCacheRec?.face) return;
    var read = () => {
      if (el.offsetHeight) setHeroAspect(Math.round(el.offsetWidth / el.offsetHeight * 100) / 100);
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    var ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [heroCacheRec, heroPhoto]);
  var heroSource = heroPhoto ? heroPhotoMachine.source : null;
  var [slError, setSlError] = React.useState(false);
  var [ytError, setYtError] = React.useState(false);
  var [edcTracklist, setEdcTracklist] = React.useState(undefined);
  var [tlExpanded, setTlExpanded] = React.useState(false);
  React.useEffect(() => {
    setYtPlaying(false);
    setMcPlaying(null);
    setTlExpanded(false);
    setLfm(undefined);
    setSetlists(undefined);
    setYtVideo(undefined);
    setTmEvents(undefined);
    setMcTracks(undefined);
    setEdcTracklist(undefined);
    setSlError(false);
    setYtError(false);
    setTmError(false);
    if (nameLookupHeld(lookupName)) {
      setLfm(null);
      setSetlists(null);
      setYtVideo(null);
      setTmEvents([]);
      setMcTracks([]);
      setEdcTracklist(null);
      return;
    }
    var live = true;
    var on = fn => v => {
      if (live) fn(v);
    };
    fetchLastfm(lookupName, a.genre).then(on(setLfm));
    fetchSetlists(lookupName).then(on(setSetlists)).catch(on(() => {
      setSetlists([]);
      setSlError(true);
    }));
    fetchYouTubeSet(lookupName).then(on(setYtVideo)).catch(on(() => {
      setYtVideo(null);
      setYtError(true);
    }));
    fetchTicketmaster(lookupName).then(on(setTmEvents)).catch(on(() => {
      setTmEvents([]);
      setTmError(true);
    }));
    fetchMixcloud(lookupName).then(on(setMcTracks));
    if (window._getTracklistForArtist) window._getTracklistForArtist(a.name).then(on(setEdcTracklist));
    return () => {
      live = false;
    };
  }, [a.id, activeB2B]);
  var [spotifyStats, setSpotifyStats] = React.useState(null);
  var [saveCount, setSaveCount] = React.useState(null);
  React.useEffect(() => {
    setSaveCount(null);
    if (typeof sbGetArtistSaveCounts === "function") {
      sbGetArtistSaveCounts([a.id]).then(counts => setSaveCount(counts[a.id] ?? null));
    }
  }, [a.id]);
  React.useEffect(() => {
    if (nameLookupHeld(lookupName)) {
      setSpotifyStats(null);
      heroPhotoMachine.report(null);
      return;
    }
    var hasCachedStats = false;
    try {
      var cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
      var cached = cache[activeName.toLowerCase()];
      if (cached) {
        setSpotifyStats(cached);
        hasCachedStats = true;
      } else setSpotifyStats(null);
    } catch {
      setSpotifyStats(null);
    }
    var ln = activeName.toLowerCase();
    if (heroCacheRec && hasCachedStats) return;
    if (!localStorage.getItem("spotify_token") && !localStorage.getItem("spotify_refresh_token")) {
      if (heroCacheRec) return;
      var live = true;
      var viaProxy = typeof _fetchProxyPhoto === "function" ? _fetchProxyPhoto(lookupName) : Promise.resolve(null);
      viaProxy.then(hit => {
        if (!live) return;
        if (hit && lookupName !== activeName) putArtistImage(activeName, hit.url, "spotify", {
          spotifyId: hit.spotifyId
        });
        heroPhotoMachine.report(hit ? hit.url : null);
      });
      return () => {
        live = false;
      };
    }
    var ctrl = new AbortController();
    getValidToken().then(token => {
      if (!token) {
        if (!heroCacheRec) heroPhotoMachine.noLookup();
        return;
      }
      fetch(`https://api.spotify.com/v1/search?q=${encodeURIComponent(photoLookupName(lookupName))}&type=artist&limit=10`, {
        headers: {
          Authorization: "Bearer " + token
        },
        signal: ctrl.signal
      }).then(r => r.ok ? r.json() : null).then(async d => {
        var items = d?.artists?.items || [];
        var match = (typeof _spotifyExactArtist === "function" ? _spotifyExactArtist(items, lookupName) || _spotifyExactArtist(items, photoLookupName(lookupName)) : items.find(x => x.name.toLowerCase() === activeName.toLowerCase())) || null;
        if (!match) {
          if (!heroCacheRec) heroPhotoMachine.report(null);
          return;
        }
        if (!heroCacheRec) {
          var img = match?.images?.[0]?.url || null;
          heroPhotoMachine.report(img);
          if (img) putArtistImage(activeName, img, "spotify", {
            spotifyId: match.id
          });
        }
        var topTrackNames = [];
        try {
          var tr = await fetch(`https://api.spotify.com/v1/artists/${match.id}/top-tracks?market=US`, {
            headers: {
              Authorization: "Bearer " + token
            },
            signal: ctrl.signal
          });
          if (tr.ok) {
            var tj = await tr.json();
            topTrackNames = (tj.tracks || []).map(t => t.name.toLowerCase());
          }
        } catch {}
        var stats = {
          popularity: match.popularity || 0,
          followers: match.followers?.total || 0,
          genres: match.genres || [],
          topTrackNames,
          spotifyId: match.id || null
        };
        setSpotifyStats(stats);
        try {
          var _cache = JSON.parse(localStorage.getItem("spotify_artist_data_v1") || "{}");
          _cache[ln] = stats;
          localStorage.setItem("spotify_artist_data_v1", JSON.stringify(_cache));
        } catch {}
      }).catch(e => {
        if (e?.name !== "AbortError") heroPhotoMachine.fail();
      });
    });
    return () => ctrl.abort();
  }, [a.id, activeB2B]);
  var audioRef = React.useRef(null);
  var [preview, setPreview] = React.useState(null);
  var [playing, setPlaying] = React.useState(false);
  var [waveHeights, setWaveHeights] = React.useState([5, 9, 14, 10, 18, 13, 8, 15, 18, 11, 6]);
  var isSpotifyConnected = () => {
    var token = localStorage.getItem("spotify_token");
    var expires = localStorage.getItem("spotify_expires");
    return !!(token && expires && Date.now() < parseInt(expires));
  };
  var previewVisit = React.useRef(null);
  React.useEffect(() => {
    previewVisit.current = {};
    setPreview(null);
    setPlaying(false);
    return () => {
      previewVisit.current = null;
      var audio = audioRef.current;
      if (audio) {
        var vol = audio.volume;
        var fade = setInterval(() => {
          vol -= 0.15;
          if (vol <= 0) {
            clearInterval(fade);
            audio.pause();
            audio.volume = 1;
          } else audio.volume = vol;
        }, 30);
        audioRef.current = null;
      }
    };
  }, [a.id, activeB2B]);
  React.useEffect(() => {
    if (!playing) {
      setWaveHeights([5, 9, 14, 10, 18, 13, 8, 15, 18, 11, 6]);
      return;
    }
    var id = setInterval(() => {
      setWaveHeights(prev => prev.map(h => Math.max(3, Math.min(20, h + (Math.random() - 0.5) * 7))));
    }, 120);
    return () => clearInterval(id);
  }, [playing]);
  var handlePreview = async () => {
    if (!isSpotifyConnected()) return;
    if (preview === "loading" || preview === "none") return;
    if (nameLookupHeld(lookupName)) {
      setPreview("none");
      return;
    }
    if (!preview) {
      setPreview("loading");
      var visit = previewVisit.current;
      var result = await fetchPreviewUrl(lookupName);
      if (!visit || previewVisit.current !== visit) return;
      if (!result) {
        setPreview("none");
        return;
      }
      setPreview(result);
      audioRef.current = new Audio(result.url);
      audioRef.current.onended = () => setPlaying(false);
      audioRef.current.play();
      setPlaying(true);
      return;
    }
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play();
      setPlaying(true);
    }
  };
  var connected = isSpotifyConnected();
  var [heroParallax, setHeroParallax] = React.useState(0);
  var scrollBodyRef = React.useRef(null);
  var spotifyHero = !!heroPhoto && heroSource === "spotify";
  var spotifyArtistId = heroCacheRec?.spotifyId || spotifyStats?.spotifyId || null;
  var spotifyArtistUrl = spotifyArtistId ? "https://open.spotify.com/artist/" + spotifyArtistId : "https://open.spotify.com/search/" + encodeURIComponent(lookupName) + "/artists";
  var heroControls = backed => React.createElement(React.Fragment, null, React.createElement("button", {
    onClick: () => window._popNav ? window._popNav() : setState({
      ...state,
      artist: null
    }),
    "aria-label": "Back",
    "data-artist-hero-label": "back",
    style: {
      position: "absolute",
      top: 14,
      left: 14,
      zIndex: 10,
      width: 38,
      height: 38,
      borderRadius: 38,
      background: backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.18)",
      backdropFilter: "blur(8px)",
      border: "1px solid rgba(var(--ink-rgb),0.3)",
      color: "var(--ink)",
      cursor: "pointer",
      fontSize: 18,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "←"), React.createElement("div", {
    style: {
      position: "absolute",
      top: 14,
      right: 14,
      left: 60,
      zIndex: 10,
      display: "flex",
      gap: 6,
      alignItems: "center",
      justifyContent: "flex-end"
    }
  }, connected && preview !== "none" && React.createElement("button", {
    onClick: handlePreview,
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 5,
      background: playing ? "var(--ember)" : backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.18)",
      backdropFilter: "blur(8px)",
      border: "1px solid rgba(var(--ink-rgb),0.3)",
      color: "var(--ink)",
      cursor: "pointer",
      borderRadius: 999,
      padding: "5px 10px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      whiteSpace: "nowrap"
    }
  }, preview === "loading" ? React.createElement("span", {
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      border: "1.5px solid rgba(var(--ink-rgb),0.4)",
      borderTopColor: "var(--ink)",
      animation: "spin 0.75s linear infinite",
      display: "inline-block"
    }
  }) : playing ? React.createElement("svg", {
    width: "9",
    height: "9",
    viewBox: "0 0 24 24",
    fill: "var(--ink)"
  }, React.createElement("rect", {
    x: "6",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  }), React.createElement("rect", {
    x: "14",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  })) : React.createElement("svg", {
    width: "9",
    height: "9",
    viewBox: "0 0 24 24",
    fill: "var(--ink)"
  }, React.createElement("path", {
    d: "M8 5 L19 12 L8 19 Z"
  })), "PREVIEW"), React.createElement(Pill, {
    tone: "outline",
    style: {
      background: backed ? "rgba(var(--shade-rgb),0.85)" : "rgba(var(--ink-rgb),0.15)",
      color: "var(--ink)",
      backdropFilter: "blur(8px)",
      borderColor: "rgba(var(--ink-rgb),0.3)",
      whiteSpace: "normal",
      minWidth: 0,
      textAlign: "right"
    }
  }, React.createElement("span", {
    "data-artist-day-pill": true,
    "data-artist-hero-label": "day"
  }, [announcedDay(a) ? `DAY ${a.day}` : "DAY TBA", setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start ? fmt12(a.start) : null].filter(Boolean).join(" · "))), React.createElement(ShareArtistButton, {
    artist: a,
    backed: backed
  })));
  var heroGenre = /[A-Za-z0-9]/.test(a.genre || "") ? a.genre : "";
  var heroNameInner = backed => React.createElement(React.Fragment, null, (heroGenre || stage && stage.id) && React.createElement(React.Fragment, null, React.createElement("div", {
    "data-artist-hero-eyebrow": true,
    style: {
      display: backed ? "inline-flex" : "flex",
      alignItems: "center",
      gap: 8,
      marginBottom: 12,
      ...(backed ? {
        background: "rgba(var(--shade-rgb),0.85)",
        backdropFilter: "blur(8px)",
        borderRadius: 999,
        padding: "4px 9px"
      } : null)
    }
  }, heroGenre && React.createElement("div", {
    className: "mono",
    "data-artist-hero-label": "genre",
    style: {
      fontSize: 10,
      letterSpacing: 1.6,
      opacity: 0.85,
      fontWeight: 600
    }
  }, heroGenre.toUpperCase()), heroGenre && stage && stage.id && React.createElement("div", {
    style: {
      width: 4,
      height: 4,
      borderRadius: 4,
      background: "var(--signal)",
      boxShadow: `0 0 6px var(--signal)`
    }
  }), stage && stage.id && React.createElement("div", {
    className: "mono",
    "data-artist-hero-label": "stage",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--signal-ink)",
      fontWeight: 700
    }
  }, stage.name.toUpperCase()))), React.createElement("div", {
    className: "serif",
    "data-fit-words": true,
    "data-fit-min": "28",
    "data-artist-hero-name": true,
    "data-artist-hero-label": "name",
    style: {
      fontSize: a.name.length > 40 ? 30 : isB2B ? 34 : a.name.length > 24 ? 40 : 52,
      fontWeight: 600,
      lineHeight: 1,
      letterSpacing: "-0.05em"
    }
  }, a.name));
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)",
    scope: "artist"
  }, React.createElement(ScrollBody, {
    ref: scrollBodyRef,
    onScroll: e => {
      var y = e.currentTarget.scrollTop;
      setHeroParallax(Math.min(60, y * 0.3));
    }
  }, spotifyHero ? React.createElement("div", {
    "data-hero": "spotify",
    style: {
      position: "relative",
      color: "var(--ink)",
      background: "var(--paper)",
      padding: "64px 18px 16px"
    }
  }, heroControls(false), React.createElement("figure", {
    style: {
      margin: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start"
    }
  }, React.createElement("img", {
    src: heroPhoto,
    alt: activeName + " (photo from Spotify)",
    "data-spotify-image": "1",
    style: {
      display: "block",
      width: "calc(100% + 36px)",
      maxWidth: "none",
      margin: "0 -18px",
      height: "auto",
      borderRadius: 4
    }
  }), React.createElement("a", {
    href: spotifyArtistUrl,
    target: "_blank",
    rel: "noopener noreferrer",
    "data-spotify-attribution": "1",
    "aria-label": "Photo from Spotify. Open " + activeName + " on Spotify",
    style: {
      display: "inline-flex",
      color: "var(--ink)",
      padding: "11px 11px 11px 0"
    }
  }, React.createElement(SpotifyFullLogo, {
    height: 21
  }))), React.createElement("div", {
    style: {
      marginTop: 6
    }
  }, heroNameInner(false))) : React.createElement("div", {
    className: "media-scope",
    "data-artist-hero": heroPhoto ? "photo" : "gradient",
    "data-photo-status": heroPhotoMachine.status,
    style: {
      minHeight: heroPhoto ? "clamp(300px, 54vh, 470px)" : 300,
      position: "relative",
      boxSizing: "border-box",
      paddingTop: 84,
      display: "flex",
      flexDirection: "column",
      justifyContent: "flex-end",
      overflow: "hidden",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    ref: heroBgRef,
    style: {
      position: "absolute",
      inset: 0,
      top: -30,
      backgroundColor: "var(--media-ground)",
      backgroundImage: heroPhoto ? `url(${heroPhoto})` : `url(/night-booth.webp), linear-gradient(160deg, var(--media-ground) 0%, rgba(var(--signal-rgb),0.27) 40%, var(--media-ground) 100%)`,
      backgroundSize: "cover",
      backgroundPosition: heroPhoto ? artistHeroPosition(heroCacheRec, heroAspect) || "center 20%" : "82% 60%",
      transform: `translateY(${heroParallax}px)`,
      willChange: "transform"
    }
  }), heroPhoto && React.createElement(ArtistAtmosphere, {
    genre: a.genre,
    stageColor: "var(--signal)",
    tier: a.tier
  }), a.tier === 3 && heroPhoto && React.createElement(PyroStarburst, {
    color: "var(--signal)"
  }), React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 2,
      background: heroPhoto ? `linear-gradient(180deg, rgba(var(--shade-rgb),0.38) 0%, rgba(var(--shade-rgb),0.06) 26%, rgba(var(--signal-rgb),0.13) 52%, rgba(var(--shade-rgb),0.72) 76%, rgba(var(--shade-rgb),0.96) 100%)` : `linear-gradient(180deg, transparent 0%, rgba(var(--signal-rgb),0.08) 50%, rgba(var(--shade-rgb),0.95) 100%)`
    }
  }), heroControls(true), React.createElement("div", {
    style: {
      position: "relative",
      padding: "0 18px 16px",
      minWidth: 0,
      zIndex: 3
    }
  }, heroNameInner(true))), isB2B && React.createElement("div", {
    style: {
      display: "flex",
      background: "var(--paper-2)",
      borderBottom: "1px solid var(--line)"
    }
  }, b2bParts.map((part, i) => React.createElement("button", {
    key: i,
    onClick: () => setActiveB2B(i),
    style: {
      flex: 1,
      padding: "11px 8px",
      background: "transparent",
      border: "none",
      borderBottom: `2px solid ${activeB2B === i ? "var(--signal)" : "transparent"}`,
      cursor: "pointer",
      font: "500 11px/1.273 var(--f-ui)",
      letterSpacing: ".12em",
      minHeight: 44,
      color: activeB2B === i ? "var(--signal-ink)" : "var(--ink-3)",
      fontWeight: activeB2B === i ? 700 : 400,
      transition: "color 0.15s, border-color 0.15s"
    }
  }, part.toUpperCase()))), React.createElement("div", {
    style: {
      padding: "18px 20px 24px"
    }
  }, (() => {
    var live = typeof isSetLive === "function" && isSetLive(a);
    var day = announcedDay(a);
    var dayLabel = day && day.label;
    var dayName = day && (FESTIVAL_CONFIG.dayDates?.[a.day]?.name || day.label);
    var minsLeft = null,
      pct = 0;
    if (live && a.start && a.end && typeof festivalNightDate === "function") {
      try {
        var startMs = festivalNightDate(a.day, a.start).getTime();
        var endMs = startMs + Math.max(1, toNightMin(a.end) - toNightMin(a.start)) * 60000;
        var now = Date.now();
        minsLeft = Math.max(0, Math.round((endMs - now) / 60000));
        pct = Math.min(100, Math.max(0, Math.round((now - startMs) / (endMs - startMs) * 100)));
      } catch {}
    }
    var go = n => (window._pushNav || (x => setState({
      ...state,
      ...x
    })))(n);
    var placed = !!stage.id;
    var noDay = !day;
    var missing = noDay || !a.start ? noDay ? placed ? "DAY + SET TIME NOT PUBLISHED" : "DAY, STAGE + SET TIME NOT PUBLISHED" : setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : placed ? "SET TIME NOT PUBLISHED" : "STAGE + SET TIME NOT PUBLISHED" : placed ? null : "STAGE NOT PUBLISHED";
    return React.createElement("div", {
      "data-artist-set-card": true,
      className: `duo-card${live ? " duo-lift" : ""}`,
      style: {
        padding: "14px 16px",
        marginBottom: 16
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        columnGap: 12,
        rowGap: 4,
        flexWrap: "wrap"
      }
    }, live ? React.createElement("span", {
      style: {
        whiteSpace: "nowrap"
      }
    }, React.createElement(DuoLive, null, `Live now${dayLabel ? ` · ${dayLabel}` : ""}`)) : dayLabel && placed ? React.createElement("span", {
      className: "duo-label duo-ink3"
    }, dayLabel) : null, minsLeft != null && React.createElement("span", {
      className: "duo-data-s duo-ink3",
      style: {
        whiteSpace: "nowrap"
      }
    }, minsLeft, " MIN LEFT")), placed ? React.createElement("div", {
      className: "duo-headline",
      style: {
        marginTop: live || dayLabel ? 8 : 0
      }
    }, stage.name) : !live && React.createElement("div", {
      className: "duo-headline"
    }, dayName || "Not on the schedule yet"), a.day != null && a.start && React.createElement("div", {
      className: "duo-clock",
      style: {
        fontSize: "clamp(22px, calc(22px + (100vw - 320px) * 0.0857), 28px)",
        marginTop: 6
      }
    }, fmt12(a.start), React.createElement("span", {
      className: "duo-ink3",
      style: {
        fontSize: "0.65em"
      }
    }, " → "), fmt12(a.end)), missing && React.createElement("div", {
      "data-artist-set-missing": true,
      className: "duo-data-s duo-ink2",
      style: {
        marginTop: 6
      }
    }, missing), live && React.createElement("div", {
      className: "duo-track",
      style: {
        marginTop: 12
      }
    }, React.createElement("b", {
      style: {
        width: `${pct}%`
      }
    })), saveCount != null && saveCount >= 2 && React.createElement("div", {
      className: "duo-data-s duo-acc",
      style: {
        marginTop: 10
      }
    }, saveCount, " FANS GOING"), React.createElement("div", {
      style: {
        display: "flex",
        columnGap: 8,
        flexWrap: "wrap",
        marginTop: 6
      }
    }, placed && React.createElement("button", {
      className: "duo-chip",
      onClick: () => go({
        tab: "map",
        focusStage: a.stage,
        artist: null
      })
    }, React.createElement("span", null, "On map")), a.day != null && React.createElement("button", {
      className: "duo-chip",
      onClick: () => go({
        tab: "lineup",
        lineupDay: a.day,
        lineupHighlight: a.id,
        artist: null
      })
    }, React.createElement("span", null, "Schedule"))), typeof SetAttendanceRow === "function" && React.createElement(SetAttendanceRow, {
      a: a
    }));
  })(), (() => {
    if (a.day == null || !a.start || !a.stage) return null;
    var sameWk = x => !a.weekend || a.weekend === "both" || !x.weekend || x.weekend === "both" || x.weekend === a.weekend;
    var pool = a.weekend === "W1" || a.weekend === "W2" ? lineupFor(a.weekend) : activeLineup(state.saved);
    var night = pool.filter(x => x.stage === a.stage && x.day === a.day && x.start && sameWk(x)).sort((x, y) => toNightMin(x.start) - toNightMin(y.start));
    var i = night.findIndex(x => x.id === a.id);
    if (i < 0 || night.length < 2) return null;
    var slot = x => x ? night.filter(y => y.id === x.id || sameSet(y, x)) : [];
    var mine = slot(a);
    var rows = [...slot(night.slice(0, i).reverse().find(x => !mine.includes(x))).map(x => [x, "Before"]), [a, "This set"], ...mine.filter(x => x.id !== a.id).map(x => [x, "Same set"]), ...slot(night.slice(i + 1).find(x => !mine.includes(x))).map(x => [x, "After"])];
    var open = id => (window._pushNav || (x => setState({
      ...state,
      ...x
    })))({
      artist: id
    });
    return React.createElement("section", {
      "data-artist-stage-night": true,
      style: {
        marginBottom: 20
      }
    }, React.createElement("h2", {
      className: "duo-sect",
      style: {
        padding: "4px 0 6px"
      }
    }, "On ", stage.name, " that night"), rows.map(([x, label]) => {
      var me = x.id === a.id;
      return React.createElement("button", {
        key: x.id,
        onClick: me ? undefined : () => open(x.id),
        disabled: me,
        "aria-label": `${label}: ${x.name}, ${fmt12(x.start)}`,
        style: {
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          minHeight: 56,
          padding: "6px 0",
          border: "none",
          borderTop: "1px solid var(--line)",
          background: "none",
          color: "var(--ink)",
          textAlign: "left",
          cursor: me ? "default" : "pointer",
          fontFamily: "inherit"
        }
      }, React.createElement(DuoAvatar, {
        name: x.name,
        size: 36,
        ring: me ? "on" : ""
      }), React.createElement("span", {
        style: {
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column"
        }
      }, React.createElement("span", {
        className: "duo-name",
        style: {
          font: "600 15px/1.33 var(--f-ui)",
          color: me ? "var(--acc-ink)" : "var(--ink)"
        }
      }, actDisplayName(x.name)), React.createElement("span", {
        className: "duo-label duo-ink3",
        style: {
          marginTop: 2
        }
      }, label)), React.createElement("span", {
        className: "duo-data",
        style: {
          fontSize: 13,
          color: me ? "var(--ink)" : "var(--ink-2)",
          whiteSpace: "nowrap"
        }
      }, fmt12(x.start)));
    }));
  })(), typeof ArtistCareer === "function" && React.createElement(ArtistCareer, {
    part: "arc",
    festivalId: FESTIVAL_CONFIG.id,
    artistId: a.id,
    name: activeName,
    setState: setState
  }), typeof ArtistCareer === "function" && React.createElement(ArtistCareer, {
    part: "detail",
    festivalId: FESTIVAL_CONFIG.id,
    artistId: a.id,
    name: activeName,
    setState: setState
  }), (() => {
    var cells = [];
    if (saveCount != null && saveCount > 0) cells.push({
      label: "GOING",
      value: _fmtCount(saveCount)
    });
    if (spotifyStats?.followers > 0) cells.push({
      label: "FOLLOWERS",
      value: _fmtCount(spotifyStats.followers)
    });
    if (spotifyStats?.popularity > 0) cells.push({
      label: "POPULARITY",
      value: spotifyStats.popularity
    });
    if (cells.length === 0) return null;
    return React.createElement("div", {
      className: "duo-card",
      style: {
        display: "grid",
        gridTemplateColumns: `repeat(${cells.length}, 1fr)`,
        padding: "12px 4px",
        marginBottom: 12
      }
    }, cells.map((c, i) => React.createElement("div", {
      key: c.label,
      style: {
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        borderLeft: i === 0 ? "none" : "1px solid var(--line)",
        padding: "2px 6px"
      }
    }, React.createElement("div", {
      className: "duo-data",
      style: {
        fontSize: 20,
        lineHeight: 1,
        marginBottom: 6,
        color: "var(--ink)"
      }
    }, c.value), React.createElement("div", {
      className: "duo-label duo-ink3"
    }, c.label))));
  })(), (() => {
    var sections = [{
      id: "artist-section-bio",
      label: "Bio"
    }, {
      id: "artist-section-tracklist",
      label: "Tracklist"
    }, {
      id: "artist-section-livestream",
      label: "Live set"
    }, {
      id: "artist-section-setlists",
      label: "Setlists"
    }, {
      id: "artist-section-similar",
      label: "Similar"
    }, {
      id: "artist-section-upcoming",
      label: "Upcoming"
    }].filter(s => s.id !== "artist-section-setlists" || !nameLookupHeld(lookupName)).filter(s => s.id !== "artist-section-upcoming" || TICKETMASTER_KEY && !(Array.isArray(tmEvents) && tmEvents.length === 0));
    return React.createElement(_ArtistSectionChips, {
      sections: sections,
      artistId: a.id
    });
  })(), React.createElement("div", {
    id: "artist-section-bio",
    className: "serif",
    style: {
      fontSize: 20,
      lineHeight: 1.35,
      marginBottom: 16,
      textWrap: "pretty"
    }
  }, a.bio), React.createElement(YourPhotosStrip, {
    artistId: a.id,
    night: a.day,
    accent: "var(--signal)",
    artistObj: a,
    onOpen: n => (window._pushNav || (x => setState({
      ...state,
      ...x
    })))({
      tab: "memories",
      memoriesNight: n,
      artist: null
    }),
    onOpenMap: art => (window._pushNav || (x => setState({
      ...state,
      ...x
    })))({
      tab: "map",
      focusStage: art?.stage || a.stage,
      artist: null
    })
  }), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginBottom: 18,
      flexWrap: "wrap"
    }
  }, [{
    label: "Spotify",
    dot: "var(--spotify)",
    url: spotifyStats?.spotifyId ? `https://open.spotify.com/artist/${spotifyStats.spotifyId}` : `https://open.spotify.com/search/${encodeURIComponent(lookupName)}/artists`
  }, {
    label: "SoundCloud",
    dot: "var(--brand-soundcloud)",
    url: `https://soundcloud.com/search?q=${encodeURIComponent(lookupName)}`
  }, {
    label: "RA",
    dot: "var(--brand-ra)",
    url: `https://ra.co/search?query=${encodeURIComponent(lookupName)}`
  }, {
    label: "Instagram",
    dot: "var(--brand-instagram)",
    url: `https://www.instagram.com/explore/tags/${encodeURIComponent(lookupName.replace(/\s+/g, "").toLowerCase())}`
  }, {
    label: "𝕏",
    dot: "var(--ink)",
    url: `https://x.com/search?q=${encodeURIComponent(lookupName)}`
  }].map(({
    label,
    dot,
    url
  }) => React.createElement("a", {
    key: label,
    "data-artist-link": label,
    href: url,
    target: "_blank",
    rel: "noopener noreferrer",
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 7,
      minHeight: 36,
      fontSize: 13,
      lineHeight: "18px",
      fontWeight: 600,
      padding: "0 12px",
      borderRadius: 999,
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      textDecoration: "none",
      transition: "background 0.15s"
    }
  }, React.createElement("span", {
    "data-brand-dot": true,
    "aria-hidden": "true",
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      background: dot,
      flexShrink: 0
    }
  }), label, " ↗"))), React.createElement(SpotifyArtistPlayer, {
    name: lookupName,
    spotifyId: spotifyArtistId,
    searchUrl: "https://open.spotify.com/search/" + encodeURIComponent(lookupName) + "/artists"
  }), React.createElement("div", {
    id: "artist-section-tracklist"
  }), edcTracklist && edcTracklist.source === "1001tracklists" && edcTracklist.tracks?.length > 0 && (() => {
    var tracks = edcTracklist.tracks;
    var shown = tlExpanded ? tracks : tracks.slice(0, 8);
    var fmtTime = t => {
      if (!t) return "";
      var parts = t.replace(/^0:/, "").split(":");
      if (parts.length === 3) return `${parts[0]}:${parts[1].padStart(2, "0")}:${parts[2].padStart(2, "0")}`;
      if (parts.length === 2) return `${parts[0]}:${parts[1].padStart(2, "0")}`;
      return t;
    };
    return React.createElement("div", {
      style: {
        marginBottom: 18,
        borderRadius: 16,
        overflow: "hidden",
        background: "var(--paper-2)",
        color: "var(--ink)",
        boxShadow: `0 0 24px rgba(var(--signal-rgb),0.13)`
      }
    }, React.createElement("div", {
      style: {
        padding: "14px 16px 8px"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14
      }
    }, "♫"), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.6,
        fontWeight: 700,
        color: "var(--signal-ink)"
      }
    }, "WHAT THEY PLAYED AT ", (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name).toUpperCase())), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--text-3)"
      }
    }, tracks.length, " TRACKS"))), React.createElement("div", {
      style: {
        padding: "0 16px 12px"
      }
    }, shown.map((t, i) => React.createElement("div", {
      key: i,
      style: {
        display: "flex",
        alignItems: "baseline",
        gap: 10,
        padding: "5px 0",
        borderTop: i === 0 ? `1px solid rgba(var(--ink-rgb),0.06)` : "none"
      }
    }, React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        color: "var(--text-3)",
        width: 38,
        textAlign: "right",
        flexShrink: 0
      }
    }, fmtTime(t.time)), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--ink)",
        lineHeight: 1.3,
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap"
      }
    }, t.title), t.artist && t.artist !== a.name && React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: "var(--text-3)",
        marginTop: 1
      }
    }, t.artist)))), tracks.length > 8 && React.createElement("button", {
      onClick: () => setTlExpanded(e => !e),
      style: {
        background: "transparent",
        border: "none",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--signal-ink)",
        padding: "8px 0 2px",
        display: "block"
      }
    }, tlExpanded ? "SHOW LESS ↑" : `+${tracks.length - 8} MORE TRACKS ↓`)), edcTracklist.url && React.createElement("a", {
      href: edcTracklist.url,
      target: "_blank",
      rel: "noopener noreferrer",
      style: {
        display: "block",
        padding: "10px 16px",
        borderTop: "1px solid rgba(var(--ink-rgb),0.06)",
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 1.2,
        color: "var(--text-3)",
        textDecoration: "none",
        textAlign: "center"
      }
    }, "SOURCE: 1001TRACKLISTS ↗"));
  })(), connected && spotifyStats && (spotifyStats.popularity > 0 || spotifyStats.followers > 0) && React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    style: {
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      borderRadius: 14,
      padding: "14px 16px",
      marginBottom: 8
    }
  }, spotifyStats.popularity > 0 && React.createElement("div", {
    style: {
      marginBottom: spotifyStats.followers > 0 ? 12 : 0
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      marginBottom: 5
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.4,
      color: "var(--muted)"
    }
  }, "POPULARITY"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      fontWeight: 700
    }
  }, spotifyStats.popularity, " / 100")), React.createElement("div", {
    style: {
      height: 5,
      background: "var(--line-2)",
      borderRadius: 5,
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      height: "100%",
      width: `${spotifyStats.popularity}%`,
      background: `linear-gradient(90deg, rgba(var(--signal-rgb),0.53), var(--signal))`,
      borderRadius: 5,
      transition: "width 0.8s ease"
    }
  }))), spotifyStats.followers > 0 && React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 6
    }
  }, React.createElement("span", {
    "data-artist-stat": true,
    className: "duo-headline",
    style: {
      letterSpacing: -0.5,
      color: "var(--acc-ink)"
    }
  }, _fmtCount(spotifyStats.followers)), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.3,
      color: "var(--ink-2)"
    }
  }, "SPOTIFY FOLLOWERS"))), spotifyStats.genres?.length > 0 && React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6
    }
  }, spotifyStats.genres.slice(0, 5).map(g => React.createElement("span", {
    key: g,
    "data-artist-chip": true,
    className: "mono",
    style: {
      ..._ACCENT_CHIP,
      letterSpacing: 1
    }
  }, g.toUpperCase())))), LASTFM_KEY && lfm === undefined && React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      marginBottom: 12
    }
  }, [0, 1].map(i => React.createElement("div", {
    key: i,
    style: {
      flex: 1,
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: "10px 14px"
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: "50%",
      height: 22,
      marginBottom: 8
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "70%",
      height: 9
    }
  })))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      flexWrap: "wrap"
    }
  }, [0, 1, 2].map(i => React.createElement("div", {
    key: i,
    className: "skel",
    style: {
      width: 64,
      height: 24,
      borderRadius: 999
    }
  }))), React.createElement("div", {
    style: {
      marginTop: 12
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: "100%",
      height: 13,
      marginBottom: 6
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "85%",
      height: 13,
      marginBottom: 6
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "60%",
      height: 13
    }
  }))), LASTFM_KEY && lfm && React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, (lfm.listeners > 0 || lfm.playcount > 0) && React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      marginBottom: 12
    }
  }, lfm.listeners > 0 && React.createElement("div", {
    "data-artist-stat-card": true,
    style: {
      flex: 1,
      background: "var(--s2)",
      boxShadow: _STAT_CARD_SHADOW,
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: "10px 14px"
    }
  }, React.createElement("div", {
    "data-artist-stat": true,
    className: "duo-clock",
    style: {
      fontSize: 26,
      color: "var(--acc-ink)"
    }
  }, _fmtCount(lfm.listeners)), React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      marginTop: 6
    }
  }, "LISTENERS")), lfm.playcount > 0 && React.createElement("div", {
    "data-artist-stat-card": true,
    style: {
      flex: 1,
      background: "var(--s2)",
      boxShadow: _STAT_CARD_SHADOW,
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: "10px 14px"
    }
  }, React.createElement("div", {
    "data-artist-stat": true,
    className: "duo-clock",
    style: {
      fontSize: 26,
      color: "var(--acc-ink)"
    }
  }, _fmtCount(lfm.playcount)), React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      marginTop: 6
    }
  }, "TOTAL SCROBBLES"))), lfm.tags.length > 0 && React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginBottom: 12
    }
  }, lfm.tags.map(tag => React.createElement("span", {
    key: tag,
    "data-artist-chip": true,
    className: "mono",
    style: {
      ..._ACCENT_CHIP,
      letterSpacing: 1.1
    }
  }, tag.toUpperCase()))), lfm.bio && lfm.bio.length > 40 && React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: 1.55,
      color: "var(--ink-2)",
      marginBottom: 12
    }
  }, lfm.bio, lfm.url && React.createElement("a", {
    href: lfm.url,
    target: "_blank",
    rel: "noopener noreferrer",
    style: {
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      letterSpacing: 1.1,
      color: "var(--ember-ink)",
      textDecoration: "none",
      marginLeft: 8
    }
  }, "LAST.FM ↗")), React.createElement("div", {
    id: "artist-section-similar"
  }), lfm.similar.length > 0 && React.createElement(SpiderWeb, {
    currentArtist: a,
    currentStage: stage,
    similar: lfm.similar,
    onSelectArtist: id => window._pushNav ? window._pushNav({
      artist: id
    }) : setState(st => ({
      ...st,
      artist: id
    }))
  })), React.createElement("div", {
    id: "artist-section-livestream"
  }), (() => {
    var ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(lookupName + " live set " + (FESTIVAL_CONFIG.brand || FESTIVAL_CONFIG.shortName))}`;
    return React.createElement("div", {
      style: {
        marginBottom: 18
      }
    }, React.createElement("div", {
      className: "duo-sect",
      style: {
        marginBottom: 10,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between"
      }
    }, "Live set", YOUTUBE_KEY && ytVideo ? React.createElement("a", {
      href: ytSearchUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: {
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 1.1,
        color: "var(--ink-2)",
        textDecoration: "none"
      }
    }, "SEARCH YOUTUBE ↗") : null), YOUTUBE_KEY && ytVideo === undefined && React.createElement("div", {
      style: {
        borderRadius: 16,
        overflow: "hidden",
        aspectRatio: "16/9",
        background: "var(--s2)",
        boxShadow: "var(--e1)",
        border: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, React.createElement("div", {
      style: {
        width: 20,
        height: 20,
        borderRadius: "50%",
        border: "2px solid var(--line)",
        borderTopColor: "var(--ink-2)",
        animation: "spin 0.8s linear infinite"
      }
    })), YOUTUBE_KEY && ytVideo && !ytPlaying && React.createElement("div", {
      onClick: () => setYtPlaying(true),
      style: {
        position: "relative",
        borderRadius: 16,
        overflow: "hidden",
        aspectRatio: "16/9",
        cursor: "pointer",
        background: "var(--paper-2)",
        boxShadow: "0 8px 32px rgba(var(--shade-rgb),0.25)"
      }
    }, ytVideo.thumbnail && React.createElement("img", {
      src: ytVideo.thumbnail,
      alt: ytVideo.title,
      style: {
        width: "100%",
        height: "100%",
        objectFit: "cover",
        display: "block"
      }
    }), React.createElement("div", {
      style: {
        position: "absolute",
        inset: 0,
        background: "linear-gradient(180deg, rgba(var(--shade-rgb),0.05) 0%, rgba(var(--shade-rgb),0.15) 50%, rgba(var(--shade-rgb),0.75) 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, React.createElement("div", {
      style: {
        width: 62,
        height: 62,
        borderRadius: 62,
        background: "rgba(var(--alert-rgb),0.92)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        boxShadow: "0 6px 28px rgba(var(--alert-rgb),0.4), 0 2px 8px rgba(var(--shade-rgb),0.3)",
        transition: "transform 0.15s"
      }
    }, React.createElement("svg", {
      width: "22",
      height: "22",
      viewBox: "0 0 24 24",
      fill: "var(--ink)"
    }, React.createElement("path", {
      d: "M8 5 L19 12 L8 19 Z"
    })))), React.createElement("div", {
      style: {
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        padding: "32px 14px 12px"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--ink)",
        lineHeight: 1.3,
        fontWeight: 500
      }
    }, ytVideo.title), React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 8,
        marginTop: 5
      }
    }, React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1.1,
        color: "var(--text-3)"
      }
    }, "TAP TO PLAY"), ytVideo.durationMin > 0 && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: "var(--text-3)"
      }
    }, ytVideo.durationMin >= 60 ? `${Math.floor(ytVideo.durationMin / 60)}H ${ytVideo.durationMin % 60}M` : `${ytVideo.durationMin} MIN`), ytVideo.views > 0 && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        color: "var(--text-3)",
        marginLeft: "auto"
      }
    }, ytVideo.views >= 1e6 ? `${(ytVideo.views / 1e6).toFixed(1)}M` : ytVideo.views >= 1e3 ? `${(ytVideo.views / 1e3).toFixed(0)}K` : ytVideo.views, " VIEWS")))), YOUTUBE_KEY && ytVideo && ytPlaying && React.createElement("div", {
      style: {
        borderRadius: "var(--rad-md)",
        overflow: "hidden",
        aspectRatio: "16/9",
        background: "var(--paper)"
      }
    }, React.createElement("iframe", {
      src: `https://www.youtube.com/embed/${ytVideo.videoId}?autoplay=1`,
      style: {
        width: "100%",
        height: "100%",
        border: "none",
        display: "block"
      },
      allow: "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture",
      allowFullScreen: true
    })), (!YOUTUBE_KEY || ytVideo === null) && React.createElement("a", {
      href: ytSearchUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      "data-liveset-search": true,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        background: "var(--s2)",
        boxShadow: "var(--e1)",
        border: "none",
        borderRadius: "var(--rad-md)",
        padding: "10px 14px",
        textDecoration: "none",
        color: "var(--ink)"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 32,
        height: 32,
        borderRadius: 32,
        background: "var(--alert)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }
    }, React.createElement("svg", {
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "#fff"
    }, React.createElement("path", {
      d: "M8 5 L19 12 L8 19 Z"
    }))), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        fontSize: 15,
        fontWeight: 600,
        lineHeight: 1.3
      }
    }, "Find ", activeName, "'s live sets"), React.createElement("span", {
      className: "mono",
      style: {
        flexShrink: 0,
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--ink-2)"
      }
    }, "YOUTUBE ↗")));
  })(), (() => {
    var mcSearchUrl = `https://www.mixcloud.com/search/?q=${encodeURIComponent(lookupName + " " + (FESTIVAL_CONFIG.brand || "festival"))}`;
    return React.createElement("div", {
      style: {
        marginBottom: 18
      }
    }, React.createElement("div", {
      className: "duo-sect",
      style: {
        marginBottom: 10,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between"
      }
    }, React.createElement("span", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 6
      }
    }, "Mixcloud sets"), Array.isArray(mcTracks) && mcTracks.length > 0 && React.createElement("a", {
      href: mcSearchUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: {
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 1.1,
        color: "var(--ink-2)",
        textDecoration: "none"
      }
    }, "SEARCH ↗")), mcTracks === undefined && React.createElement("div", {
      style: {
        display: "flex",
        flexDirection: "column",
        gap: 10
      }
    }, [0, 1].map(i => React.createElement("div", {
      key: i,
      style: {
        display: "flex",
        gap: 12,
        alignItems: "center",
        background: "var(--paper-2)",
        borderRadius: "var(--rad-md)",
        overflow: "hidden"
      }
    }, React.createElement("div", {
      className: "skel-dark",
      style: {
        width: 72,
        height: 72,
        flexShrink: 0,
        borderRadius: 0
      }
    }), React.createElement("div", {
      style: {
        flex: 1,
        padding: "10px 14px 10px 0"
      }
    }, React.createElement("div", {
      className: "skel-dark",
      style: {
        width: "80%",
        height: 12,
        marginBottom: 8
      }
    }), React.createElement("div", {
      className: "skel-dark",
      style: {
        width: "50%",
        height: 8
      }
    }))))), Array.isArray(mcTracks) && mcTracks.length > 0 && mcTracks.map((track, idx) => React.createElement("div", {
      key: track.key,
      style: {
        marginBottom: 10
      }
    }, mcPlaying !== track.key && React.createElement("div", {
      onClick: () => setMcPlaying(track.key),
      style: {
        display: "flex",
        gap: 12,
        alignItems: "center",
        background: "var(--paper-2)",
        borderRadius: "var(--rad-md)",
        overflow: "hidden",
        cursor: "pointer"
      }
    }, React.createElement("div", {
      style: {
        width: 72,
        height: 72,
        flexShrink: 0,
        position: "relative",
        background: "rgba(var(--ink-rgb),0.06)"
      }
    }, track.thumbnail && React.createElement("img", {
      src: track.thumbnail,
      alt: "",
      style: {
        width: "100%",
        height: "100%",
        objectFit: "cover",
        display: "block"
      }
    }), React.createElement("div", {
      style: {
        position: "absolute",
        inset: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(var(--shade-rgb),0.35)"
      }
    }, React.createElement("div", {
      style: {
        width: 28,
        height: 28,
        borderRadius: 28,
        background: "var(--signal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, React.createElement("svg", {
      width: "10",
      height: "10",
      viewBox: "0 0 24 24",
      fill: "var(--ink)"
    }, React.createElement("path", {
      d: "M8 5 L19 12 L8 19 Z"
    }))))), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0,
        padding: "10px 14px 10px 0"
      }
    }, React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--ink)",
        lineHeight: 1.3,
        fontWeight: 500,
        overflow: "hidden",
        textOverflow: "ellipsis",
        display: "-webkit-box",
        WebkitLineClamp: 2,
        WebkitBoxOrient: "vertical"
      }
    }, track.name), React.createElement("div", {
      style: {
        display: "flex",
        gap: 8,
        marginTop: 5,
        alignItems: "center"
      }
    }, React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--signal-ink)",
        fontWeight: 700
      }
    }, track.user.toUpperCase()), track.duration > 0 && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--text-3)"
      }
    }, _mcDur(track.duration)), track.plays > 0 && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--text-3)"
      }
    }, _mcFmt(track.plays), " PLAYS")))), mcPlaying === track.key && React.createElement("div", {
      style: {
        borderRadius: "var(--rad-md)",
        overflow: "hidden",
        background: "var(--paper-2)"
      }
    }, React.createElement("iframe", {
      src: `https://www.mixcloud.com/widget/iframe/?feed=${encodeURIComponent(track.key)}&mini=0&hide_cover=0&light=0&autoplay=1`,
      style: {
        width: "100%",
        height: 120,
        border: "none",
        display: "block"
      },
      allow: "autoplay"
    }), React.createElement("button", {
      onClick: () => setMcPlaying(null),
      style: {
        width: "100%",
        background: "transparent",
        border: "none",
        padding: "8px 0 10px",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--text-3)",
        cursor: "pointer"
      }
    }, "▲ CLOSE")))), Array.isArray(mcTracks) && mcTracks.length === 0 && React.createElement("a", {
      href: mcSearchUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      "data-mixcloud-search": true,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 52,
        background: "var(--s2)",
        boxShadow: "var(--e1)",
        border: "none",
        borderRadius: "var(--rad-md)",
        padding: "10px 14px",
        textDecoration: "none",
        color: "var(--ink)"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        width: 32,
        height: 32,
        borderRadius: 32,
        background: "#5000FF",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }
    }, React.createElement("svg", {
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "#fff"
    }, React.createElement("path", {
      d: "M8 5 L19 12 L8 19 Z"
    }))), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0,
        fontSize: 15,
        fontWeight: 600,
        lineHeight: 1.3
      }
    }, "Find ", activeName, "'s mixes"), React.createElement("span", {
      className: "mono",
      style: {
        flexShrink: 0,
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--ink-2)"
      }
    }, "MIXCLOUD ↗")));
  })(), React.createElement("div", {
    id: "artist-section-upcoming"
  }), TICKETMASTER_KEY && !(Array.isArray(tmEvents) && tmEvents.length === 0) && React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    className: "duo-sect",
    style: {
      marginBottom: 10,
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, "UPCOMING SHOWS"), tmEvents === undefined && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8
    }
  }, [0, 1].map(i => React.createElement("div", {
    key: i,
    style: {
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: "12px 16px",
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: 42,
      height: 56,
      borderRadius: 8
    }
  }), React.createElement("div", {
    style: {
      flex: 1
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: "75%",
      height: 13,
      marginBottom: 6
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "50%",
      height: 9
    }
  }))))), tmEvents !== undefined && tmEvents !== null && tmEvents.length === 0 && React.createElement("div", {
    style: {
      padding: "16px 14px",
      borderRadius: "var(--rad-md)",
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      textAlign: "center"
    }
  }, React.createElement("div", {
    "aria-hidden": "true",
    style: {
      fontSize: 20,
      opacity: 0.3,
      marginBottom: 4
    }
  }, "🎤"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ink-2)"
    }
  }, tmError ? "COULDN'T LOAD SHOWS" : "NO UPCOMING SHOWS FOUND"), tmError && React.createElement("button", {
    onClick: () => {
      setTmError(false);
      setTmEvents(undefined);
      fetchTicketmaster(lookupName).then(setTmEvents).catch(() => {
        setTmEvents([]);
        setTmError(true);
      });
    },
    className: "mono",
    style: {
      marginTop: 8,
      padding: "6px 14px",
      borderRadius: 999,
      background: "var(--s3)",
      border: "none",
      color: "var(--ink)",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "↻ RETRY")), Array.isArray(tmEvents) && tmEvents.map((ev, idx) => React.createElement("div", {
    key: idx,
    style: {
      background: "var(--s2)",
      boxShadow: "var(--e1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: "12px 16px",
      marginBottom: 8,
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("div", {
    style: {
      flexShrink: 0,
      textAlign: "center",
      background: "var(--ember)",
      borderRadius: 8,
      padding: "6px 10px",
      minWidth: 42
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.1,
      color: "var(--on-ember)"
    }
  }, ev.date ? _tmDate(ev.date).split(" ")[0].toUpperCase() : ""), React.createElement("div", {
    className: "duo-headline",
    style: {
      color: "var(--on-ember)",
      letterSpacing: -0.5
    }
  }, ev.date ? _tmDate(ev.date).split(" ")[1].replace(",", "") : "—"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      color: "var(--on-ember)"
    }
  }, ev.date ? ev.date.split("-")[0] : "")), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 13,
      fontWeight: 500,
      color: "var(--ink)",
      lineHeight: 1.2,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, ev.venueName), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 0.8,
      color: "var(--ink-2)",
      marginTop: 3
    }
  }, ev.location, ev.time ? ` · ${typeof fmt12 === "function" ? fmt12(ev.time.slice(0, 5)) : ev.time.slice(0, 5)}` : "")), ev.url && React.createElement("a", {
    href: tmAffiliateUrl(ev.url, "artist_shows"),
    target: "_blank",
    "data-plk-ticket": "ticketmaster",
    rel: tmAffiliateUrl(ev.url, "artist_shows") !== ev.url ? "sponsored noopener noreferrer" : "noopener noreferrer",
    style: {
      flexShrink: 0,
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      letterSpacing: 1.1,
      color: "var(--ember-ink)",
      textDecoration: "none",
      border: "1px solid var(--ember)",
      borderRadius: 999,
      padding: "5px 9px",
      whiteSpace: "nowrap"
    }
  }, "TICKETS ↗"))), Array.isArray(tmEvents) && tmEvents.some(ev => ev.url && tmAffiliateUrl(ev.url, "artist_shows") !== ev.url) && React.createElement("div", {
    "data-tm-affiliate-note": true,
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 0.8,
      color: "var(--ink-2)",
      marginTop: 2
    }
  }, "Plursky may earn a commission on tickets, at no extra cost to you.")), React.createElement("div", {
    id: "artist-section-setlists"
  }), SETLISTS_PROXY_URL && !nameLookupHeld(lookupName) && React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    className: "duo-sect",
    style: {
      marginBottom: 10,
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, "Setlist history"), setlists === undefined && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, [0, 1].map(i => React.createElement("div", {
    key: i,
    style: {
      background: "var(--paper-2)",
      borderRadius: "var(--rad-md)",
      padding: "12px 14px",
      border: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: "40%",
      height: 10,
      marginBottom: 8
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      width: "70%",
      height: 12,
      marginBottom: 10
    }
  }), React.createElement("div", {
    style: {
      borderTop: "1px solid var(--line)",
      paddingTop: 8,
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, [0, 1, 2].map(j => React.createElement("div", {
    key: j,
    style: {
      display: "flex",
      gap: 10,
      alignItems: "center"
    }
  }, React.createElement("div", {
    className: "skel",
    style: {
      width: 18,
      height: 9
    }
  }), React.createElement("div", {
    className: "skel",
    style: {
      flex: 1,
      height: 13
    }
  }))))))), setlists !== undefined && setlists !== null && setlists.length === 0 && React.createElement("div", {
    "data-setlists-empty": slError ? "error" : "none",
    className: "duo-body-s duo-ink2",
    style: {
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      gap: "6px 12px",
      lineHeight: 1.45
    }
  }, React.createElement("span", null, slError ? "Setlists didn't load." : "No setlists documented yet."), slError && React.createElement("button", {
    onClick: () => {
      setSlError(false);
      setSetlists(undefined);
      fetchSetlists(lookupName).then(setSetlists).catch(() => {
        setSetlists([]);
        setSlError(true);
      });
    },
    className: "hit",
    style: {
      minHeight: 32,
      padding: "0 12px",
      borderRadius: 999,
      background: "var(--s3)",
      border: "none",
      color: "var(--ink)",
      fontSize: 13,
      fontWeight: 600,
      fontFamily: "inherit",
      cursor: "pointer"
    }
  }, "Try again")), Array.isArray(setlists) && _slNewestFirst(setlists).map((sl, idx) => {
    var songs = (sl.sets?.set || []).flatMap(s => s.song || []);
    var isOpen = !!slExpanded[idx];
    var displaySongs = isOpen ? songs : songs.slice(0, 5);
    var isFest = _slIsThisFestival(sl);
    var venue = sl.venue?.name || "";
    var city = sl.venue?.city?.name || "";
    var state = _slRegion(sl.venue?.city);
    return React.createElement("div", {
      key: idx,
      style: {
        background: "var(--paper-2)",
        borderRadius: "var(--rad-md)",
        padding: "12px 14px",
        marginBottom: 10,
        border: `1px solid ${isFest ? "rgba(var(--signal-rgb),0.4)" : "var(--line)"}`
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        marginBottom: 8
      }
    }, React.createElement("div", null, isFest && React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1.4,
        color: "var(--ember-ink)",
        fontWeight: 700,
        marginBottom: 3
      }
    }, "★ ", (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.brand || "").toUpperCase()), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 10,
        letterSpacing: 0.8,
        color: "var(--ink)",
        fontWeight: 600
      }
    }, _slDate(sl.eventDate)), React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--ink-2)",
        marginTop: 2
      }
    }, venue, city ? ` · ${city}${state ? `, ${state}` : ""}` : "")), sl.url && React.createElement("a", {
      href: sl.url,
      target: "_blank",
      rel: "noopener noreferrer",
      style: {
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 1.1,
        color: "var(--ink-2)",
        textDecoration: "none",
        flexShrink: 0,
        marginLeft: 8,
        marginTop: 2
      }
    }, "SETLIST.FM ↗")), songs.length === 0 ? React.createElement("div", {
      className: "mono",
      style: {
        borderTop: "1px solid var(--line)",
        paddingTop: 8,
        fontSize: 10,
        letterSpacing: 1,
        color: "var(--ink-2)",
        fontStyle: "italic"
      }
    }, "SONGS NOT DOCUMENTED · TAP SETLIST.FM ↗ FOR DETAILS") : React.createElement("div", {
      style: {
        borderTop: "1px solid var(--line)",
        paddingTop: 6
      }
    }, displaySongs.map((song, si) => {
      var sn = song.name?.toLowerCase();
      var isBanger = spotifyStats?.topTrackNames?.includes(sn) || lfm?.topTrackNames?.includes(sn);
      return React.createElement("div", {
        key: si,
        style: {
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "3px 0"
        }
      }, React.createElement("span", {
        className: "mono",
        style: {
          fontSize: 9,
          color: "var(--ink-2)",
          width: 18,
          textAlign: "right",
          flexShrink: 0
        }
      }, si + 1), React.createElement("span", {
        style: {
          fontSize: 13,
          color: isBanger ? "var(--signal-ink)" : "var(--ink)",
          fontWeight: isBanger ? 600 : 400,
          flex: 1
        }
      }, song.name), isBanger && React.createElement("span", {
        className: "mono",
        style: {
          fontSize: 8,
          letterSpacing: 1,
          color: "var(--signal-ink)",
          fontWeight: 700
        }
      }, "BANGER"), song.tape && React.createElement("span", {
        className: "mono",
        style: {
          fontSize: 8,
          color: "var(--ink-2)",
          letterSpacing: 1
        }
      }, "TAPE"));
    }), songs.length > 5 && React.createElement("button", {
      onClick: () => setSlExpanded(e => ({
        ...e,
        [idx]: !e[idx]
      })),
      style: {
        background: "transparent",
        border: "none",
        cursor: "pointer",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--ember-ink)",
        padding: "6px 0 2px",
        display: "block"
      }
    }, isOpen ? "SHOW LESS ↑" : `+${songs.length - 5} MORE SONGS ↓`)));
  })), React.createElement("div", {
    style: {
      marginBottom: 16
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: "var(--ink-2)",
      marginBottom: 6,
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, "MY NOTE", note.trim() && React.createElement("span", {
    style: {
      width: 5,
      height: 5,
      borderRadius: 5,
      background: "var(--ember)"
    }
  })), React.createElement("textarea", {
    value: note,
    onChange: e => handleNote(e.target.value),
    placeholder: "heard at Ultra 2024 · Alex recommended · must see",
    rows: 2,
    maxLength: 500,
    style: {
      width: "100%",
      padding: "10px 12px",
      boxSizing: "border-box",
      background: "var(--s3)",
      border: "none",
      borderRadius: "var(--rad-md)",
      resize: "none",
      fontFamily: "Geist, sans-serif",
      fontSize: 14,
      lineHeight: 1.4,
      color: "var(--ink)",
      outline: "none"
    }
  })), connected && React.createElement("div", {
    style: {
      background: "var(--ink)",
      color: "var(--paper)",
      borderRadius: 16,
      padding: 14,
      marginBottom: 16,
      display: "flex",
      alignItems: "center",
      gap: 12
    }
  }, React.createElement("button", {
    onClick: handlePreview,
    "aria-label": playing ? "Pause preview" : "Play preview",
    "aria-pressed": playing,
    style: {
      width: 44,
      height: 44,
      borderRadius: 44,
      border: "none",
      background: !connected ? "rgba(var(--ink-rgb),0.1)" : playing ? "var(--ember)" : "#1DB954",
      cursor: connected && preview !== "none" ? "pointer" : "default",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
      transition: "background 0.2s"
    }
  }, preview === "loading" ? React.createElement("div", {
    style: {
      width: 16,
      height: 16,
      borderRadius: "50%",
      border: "2px solid rgba(var(--ink-rgb),0.35)",
      borderTopColor: "var(--ink)",
      animation: "spin 0.75s linear infinite"
    }
  }) : playing ? React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "var(--ink)"
  }, React.createElement("rect", {
    x: "5",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  }), React.createElement("rect", {
    x: "15",
    y: "4",
    width: "4",
    height: "16",
    rx: "1"
  })) : React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "var(--ink)"
  }, React.createElement("path", {
    d: "M8 5 L19 12 L8 19 Z"
  }))), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 16,
      lineHeight: 1.1
    }
  }, preview && typeof preview === "object" ? preview.name : "30-sec Preview"), React.createElement("div", {
    className: "mono",
    "data-preview-status": true,
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--paper)",
      opacity: 0.72,
      marginTop: 3
    }
  }, preview === "none" ? "NO PREVIEW AVAILABLE" : preview === "loading" ? "LOADING…" : playing ? "PLAYING · VIA SPOTIFY" : "TAP TO PLAY · 30 SEC")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 2,
      height: 22,
      flexShrink: 0
    }
  }, waveHeights.map((h, i) => React.createElement("div", {
    key: i,
    style: {
      width: 2.5,
      height: h,
      background: playing ? i % 2 === 0 ? "var(--ember)" : "#f59a36" : connected ? "#1DB954" : "rgba(var(--ink-rgb),0.2)",
      borderRadius: 2,
      transition: "height 0.12s ease, background 0.3s"
    }
  })))), React.createElement(PhotoCreditLink, {
    artist: activeName
  }))), React.createElement("div", {
    style: {
      flexShrink: 0,
      padding: "12px 20px calc(10px + env(safe-area-inset-bottom)) 20px",
      background: saveFlash && saved ? "var(--acc-wash)" : "var(--bg)",
      borderTop: "1px solid var(--line)",
      display: "flex",
      gap: 8,
      transition: "background 0.3s ease"
    }
  }, React.createElement("button", {
    onClick: handleSave,
    style: {
      flex: 1,
      padding: "14px",
      borderRadius: "var(--rad-sm)",
      minHeight: 52,
      background: saved ? "transparent" : "var(--acc)",
      color: saved ? "var(--ink)" : "var(--on-acc)",
      border: saved ? "1px solid var(--line-2)" : "none",
      cursor: "pointer",
      boxShadow: saved ? "none" : "0 10px 28px -12px var(--acc-55)",
      font: "650 17px/1.3 var(--f-ui)",
      letterSpacing: "-0.01em",
      transition: "background 0.2s ease, transform 0.35s var(--ease-spring)",
      transform: saveFlash ? "scale(1.03)" : "scale(1)"
    }
  }, saveFlash && saved && React.createElement("span", {
    style: {
      animation: "checkIn 0.35s ease",
      display: "inline-block",
      marginRight: 4
    }
  }, "✓"), saved ? saveFlash ? "Saved" : "✓ Saved to lineup" : "Add to lineup"), React.createElement("button", {
    onClick: () => (window._pushNav || (n => setState({
      ...state,
      ...n
    })))({
      tab: "memories",
      memoriesNight: a.day,
      artist: null
    }),
    "aria-label": "Open memories",
    style: {
      width: 54,
      borderRadius: "var(--rad-sm)",
      background: "transparent",
      border: "1px solid var(--line-2)",
      cursor: "pointer",
      color: "var(--ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M4 8h3l2-3h6l2 3h3v11H4z"
  }), React.createElement("circle", {
    cx: "12",
    cy: "13",
    r: "3.5"
  })))));
}
Object.assign(window, {
  ArtistScreen
});