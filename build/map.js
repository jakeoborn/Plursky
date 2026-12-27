var _mapDebug = (() => {
  try {
    return localStorage.getItem("plursky-debug") === "1";
  } catch {
    return false;
  }
})();
var _mapLog = (...a) => {
  if (_mapDebug) console.log(...a);
};
var QUICK_REPLIES = [{
  tag: "OMW",
  text: "🚀 omw"
}, {
  tag: "AT STAGE",
  text: "📍 at the stage now"
}, {
  tag: "MEET TOTEM",
  text: "🪧 meet at the totem?"
}, {
  tag: "WATER",
  text: "💧 water break — back in 10"
}, {
  tag: "FOUND U",
  text: "👀 i see you"
}, {
  tag: "NEED YOU",
  text: "🆘 come find me"
}];
function _mapErrWords(err) {
  var m = String(err || "");
  if (m === "No network connection") return "Offline — no cached map for this festival yet";
  if (/webgl/i.test(m)) return "This browser can't draw the live map right now. Low Power Mode or an older browser can cause this.";
  if (/library|script/i.test(m)) return "The map didn't load. Check your connection and retry.";
  return "The map didn't load. Retry in a moment.";
}
function _inkOnHex(hex) {
  var m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(hex || "").trim());
  if (!m) return "var(--ink)";
  var h6 = m[1].length === 3 ? m[1].split("").map(c => c + c).join("") : m[1];
  var n = parseInt(h6, 16),
    ch = [n >> 16, n >> 8 & 255, n & 255].map(v => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
  var L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  return (L + 0.05) / 0.05 >= 1.05 / (L + 0.05) ? "#14121C" : "#FFFFFF";
}
function buildSmartReplies({
  myStage,
  friendStage,
  nextSavedSet
}) {
  var out = [];
  if (myStage) {
    out.push({
      tag: `AT ${myStage.short}`,
      text: `📍 at ${myStage.name} now — come find me`,
      smart: true
    });
  }
  if (friendStage) {
    out.push({
      tag: `OMW TO ${friendStage.short}`,
      text: `🚀 omw to ${friendStage.name}`,
      smart: true
    });
  }
  if (nextSavedSet) {
    var a = nextSavedSet.artist;
    var stage = STAGES.find(s => s.id === a.stage);
    var stageName = stage ? stage.name : "the stage";
    if (nextSavedSet.isLive) {
      out.push({
        tag: `${a.name.toUpperCase()} LIVE`,
        text: `🎧 ${a.name} is LIVE at ${stageName} — get over here`,
        smart: true
      });
    } else if (nextSavedSet.minsUntil > 0 && nextSavedSet.minsUntil <= 90) {
      out.push({
        tag: `${a.name.toUpperCase()} ${nextSavedSet.minsUntil}M`,
        text: `${a.name} in ${nextSavedSet.minsUntil}m at ${stageName} — meet there?`,
        smart: true
      });
    }
  }
  return out;
}
var _SEED_MSGS = {
  f1: [{
    from: "them",
    text: "yooo where you at??",
    ts: Date.now() - 1000 * 60 * 22
  }, {
    from: "me",
    text: "kineticFIELD, by the totems",
    ts: Date.now() - 1000 * 60 * 19
  }, {
    from: "them",
    text: "🚀 omw",
    ts: Date.now() - 1000 * 60 * 4
  }],
  f2: [{
    from: "them",
    text: "trance hit different tonight 😭",
    ts: Date.now() - 1000 * 60 * 38
  }],
  f3: [],
  f4: [{
    from: "them",
    text: "circuitGROUNDS in 5",
    ts: Date.now() - 1000 * 60 * 8
  }]
};
function loadThread(friendId) {
  try {
    var raw = localStorage.getItem(`msg_${friendId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return _SEED_MSGS[friendId] || [];
}
function saveThread(friendId, msgs) {
  try {
    localStorage.setItem(`msg_${friendId}`, JSON.stringify(msgs.slice(-300)));
    return true;
  } catch {
    return false;
  }
}
var _notSent = (thread, sid) => thread.map(m => m.sid === sid && m.id == null ? {
  ...m,
  status: "failed"
} : m);
function plurskyNotSent(friendId, sid) {
  saveThread(friendId, _notSent(loadThread(friendId), sid));
  window.dispatchEvent(new CustomEvent("plursky-not-sent", {
    detail: {
      friendId,
      sid
    }
  }));
}
window.plurskyNotSent = plurskyNotSent;
var _msgNo = id => {
  var p = /^(d?)(\d+)$/.exec(id);
  return p && [p[1], +p[2]];
};
function _threadAfter(thread, heard) {
  var out = {
    ...heard
  };
  for (var m of thread) {
    var n = _msgNo(m.id);
    if (n && (!heard || n[0] in out)) out[n[0]] = Math.max(out[n[0]] || 0, n[1]);
  }
  return out;
}
function _isLater(r, m) {
  var n = _msgNo(r.id),
    after = n && m.after?.[n[0]],
    seen = n && m.seen?.[n[0]];
  if (after != null) return n[1] > after;
  return r.ts > m.ts - 600000 || seen != null && n[1] > seen && m.status === "queued";
}
function _joinThread(thread, rows, live) {
  var fresh = new Map(rows.map(r => [r.id, r])),
    out = thread.map(m => {
      var same = m.id != null && fresh.get(m.id);
      if (same) fresh.delete(m.id);
      return same || m;
    });
  var _loop = function (r) {
    var i = r.from === "me" ? out.findIndex(m => m.id == null && m.from === "me" && m.status !== "failed" && _wholeText(m.text) === r.text && (live || _isLater(r, m))) : -1;
    if (i >= 0) out[i] = r;else out.push(r);
  };
  for (var r of fresh.values()) {
    _loop(r);
  }
  return out.sort((a, b) => a.ts - b.ts);
}
function clearAllThreads() {
  Object.keys(localStorage).filter(k => k.startsWith("msg_")).forEach(k => localStorage.removeItem(k));
}
function unreadCount(friendId) {
  var t = loadThread(friendId);
  var lastRead = parseInt(localStorage.getItem(`msg_read_${friendId}`) || "0", 10);
  return t.filter(m => m.from === "them" && m.ts > lastRead).length;
}
function markRead(friendId) {
  try {
    localStorage.setItem(`msg_read_${friendId}`, String(Date.now()));
  } catch {}
}
function _fakeReply(userText) {
  var t = userText.toLowerCase();
  if (/omw|on my way/.test(t)) return ["see you in a sec 🌟", 5000];
  if (/water|hydrat/.test(t)) return ["💧 same. by the cosmic water tent", 6500];
  if (/totem|meet/.test(t)) return ["📍 already there", 4500];
  if (/kinetic|field/.test(t)) return ["pulling up to kineticFIELD now", 7000];
  if (/circuit|techno/.test(t)) return ["circuit's going off rn 🔥", 5500];
  if (/where|location/.test(t)) return ["bionic — pin coming", 6000];
  if (/help|need|sos|🆘/.test(t)) return ["coming. stay where u are 🚨", 3500];
  if (/love|👀|❤️/.test(t)) return ["🥺 ur the best", 5000];
  return ["🫶", 4500 + Math.random() * 2500];
}
var _SEED_STATUSES = {
  f1: {
    stage: "bionic",
    ts: Date.now() - 1000 * 60 * 8
  },
  f2: {
    stage: "quantum",
    ts: Date.now() - 1000 * 60 * 22
  },
  f3: {
    stage: "stereo",
    ts: Date.now() - 1000 * 60 * 4
  },
  f4: {
    stage: "circuit",
    ts: Date.now() - 1000 * 60 * 15
  }
};
function friendStatus(friendId) {
  try {
    var raw = localStorage.getItem(`status_${friendId}`);
    if (raw) return JSON.parse(raw);
  } catch {}
  return _SEED_STATUSES[friendId] || null;
}
function getMyStatus() {
  try {
    return JSON.parse(localStorage.getItem("status_me") || "null");
  } catch {
    return null;
  }
}
function persistMyStatus(stageId) {
  try {
    localStorage.setItem("status_me", JSON.stringify({
      stage: stageId,
      ts: Date.now()
    }));
  } catch {}
}
var HYD_DRIFT_PER_MIN = 60 / 90;
var HYD_DRIFT_CAP_MIN = 6 * 60;
function venueDirectionsUrl(cfg) {
  var v = cfg && cfg.venue || {};
  var q = [v.name, v.address].filter(Boolean).join(", ");
  return q ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null;
}
var _wellnessStart = 0;
function readWellness() {
  try {
    var raw = localStorage.getItem("wellness");
    if (raw) return JSON.parse(raw);
  } catch {}
  if (!_wellnessStart) _wellnessStart = Date.now();
  return {
    lastDrink: _wellnessStart,
    lastRest: _wellnessStart
  };
}
function writeWellness(w) {
  try {
    localStorage.setItem("wellness", JSON.stringify(w));
  } catch {}
}
function computeHydration(lastDrink) {
  var minsSince = Math.min(HYD_DRIFT_CAP_MIN, (Date.now() - lastDrink) / 60000);
  return Math.max(0, Math.round(100 - minsSince * HYD_DRIFT_PER_MIN));
}
function WellnessPill({
  host = null
}) {
  var [w, setW] = React.useState(readWellness);
  var [open, setOpen] = React.useState(false);
  var [tick, setTick] = React.useState(0);
  var {
    active: bsActive
  } = useBatterySaver();
  React.useEffect(() => {
    var id = setInterval(() => setTick(t => t + 1), bsActive ? 120000 : 30000);
    return () => clearInterval(id);
  }, [bsActive]);
  var hyd = computeHydration(w.lastDrink);
  var restMin = Math.floor((Date.now() - w.lastRest) / 60000);
  var hydColor = hyd > 70 ? "var(--success)" : hyd > 40 ? "var(--warn)" : "var(--alert)";
  var restColor = restMin < 75 ? "var(--ink)" : restMin < 120 ? "var(--warn)" : "var(--alert)";
  var drank = () => {
    var nw = {
      ...w,
      lastDrink: Date.now()
    };
    setW(nw);
    writeWellness(nw);
    setTick(t => t + 1);
  };
  var rested = () => {
    var nw = {
      ...w,
      lastRest: Date.now()
    };
    setW(nw);
    writeWellness(nw);
    setTick(t => t + 1);
  };
  var restLabel = restMin < 60 ? `${restMin}m` : `${Math.floor(restMin / 60)}h${(restMin % 60).toString().padStart(2, "0")}`;
  return React.createElement(React.Fragment, null, React.createElement("button", {
    "data-map-wellness": true,
    onClick: () => setOpen(o => !o),
    "aria-expanded": open,
    "aria-label": `Water ${hyd}%, on your feet ${restLabel}`,
    className: "duo-chip",
    style: {
      flex: "none"
    }
  }, React.createElement("span", {
    style: {
      gap: 6,
      ...(hyd < 40 || restMin > 120 ? {
        boxShadow: "inset 0 0 0 1.5px var(--alert)"
      } : {})
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 3 C12 3 5 11 5 15.5 a7 7 0 0 0 14 0 C19 11 12 3 12 3 Z"
  })), React.createElement("span", {
    style: {
      color: hyd > 70 ? undefined : hyd > 40 ? "var(--warn)" : "var(--alert)"
    }
  }, hyd, "%"))), open && ReactDOM.createPortal(React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 6
    }
  }, React.createElement("div", {
    onClick: () => setOpen(false),
    style: {
      position: "absolute",
      inset: 0,
      background: "rgba(var(--shade-rgb),0.4)"
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: 14,
      right: 14,
      top: 100,
      background: "var(--paper)",
      color: "var(--ink)",
      borderRadius: 16,
      padding: 16,
      boxShadow: "0 14px 40px rgba(var(--shade-rgb),0.4)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.6,
      color: "var(--muted)",
      marginBottom: 6
    }
  }, "WELLNESS · FROM WHAT YOU LOG"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.05,
      marginBottom: 12
    }
  }, "Take care of you."), React.createElement("div", {
    style: {
      marginBottom: 14
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      marginBottom: 6
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.4,
      color: hydColor,
      fontWeight: 700
    }
  }, "HYDRATION"), React.createElement("span", {
    className: "serif",
    style: {
      fontSize: 24,
      color: hydColor
    }
  }, hyd, "%")), React.createElement("div", {
    style: {
      height: 6,
      background: "var(--line)",
      borderRadius: 6,
      overflow: "hidden"
    }
  }, React.createElement("div", {
    style: {
      width: `${hyd}%`,
      height: "100%",
      background: hydColor,
      borderRadius: 6,
      transition: "width .35s"
    }
  })), React.createElement("div", {
    style: {
      fontSize: 10,
      color: "var(--muted)",
      marginTop: 5,
      lineHeight: 1.4
    }
  }, hyd > 70 ? "Cruising — top up next set." : hyd > 40 ? "Hit a water station soon." : "Drink water now. It drops ~1% every 90 sec after your last logged drink."), React.createElement("button", {
    onClick: drank,
    style: {
      marginTop: 8,
      width: "100%",
      background: "var(--signal)",
      color: "var(--on-signal)",
      border: "none",
      borderRadius: 10,
      padding: "10px 12px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "💧 LOGGED · DRANK WATER")), React.createElement("div", null, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "baseline",
      marginBottom: 6
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.4,
      color: restColor,
      fontWeight: 700
    }
  }, "ON FEET"), React.createElement("span", {
    className: "serif",
    style: {
      fontSize: 24,
      color: restColor
    }
  }, restLabel)), React.createElement("div", {
    style: {
      fontSize: 10,
      color: "var(--muted)",
      marginTop: 0,
      lineHeight: 1.4
    }
  }, restMin < 75 ? "Pace is good." : restMin < 120 ? "Sit down at the next break." : "Take 10 min off your feet — you'll dance harder later."), React.createElement("button", {
    onClick: rested,
    style: {
      marginTop: 8,
      width: "100%",
      background: "var(--paper-2)",
      color: "var(--ink)",
      border: "1px solid var(--line-2)",
      borderRadius: 10,
      padding: "10px 12px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "🦵 LOGGED · TOOK A BREAK")), React.createElement("button", {
    onClick: () => setOpen(false),
    style: {
      marginTop: 12,
      width: "100%",
      background: "transparent",
      border: "none",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.4,
      color: "var(--muted)",
      cursor: "pointer",
      textTransform: "uppercase"
    }
  }, "Close"))), host || sheetHost()));
}
var FESTIVAL_LAT = FESTIVAL_CONFIG.gps.lat;
var FESTIVAL_LNG = FESTIVAL_CONFIG.gps.lng;
var ON_SITE_RADIUS_MI = FESTIVAL_CONFIG.gps.onSiteRadiusMi;
function _solveMapAffine(cfg, stages) {
  cfg = cfg || FESTIVAL_CONFIG;
  stages = stages || STAGES;
  if (!cfg.gpsAnchors || cfg.gpsAnchors.length < 3) return null;
  var find = id => stages.find(s => s.id === id);
  var [a0, a1, a2] = cfg.gpsAnchors;
  if (!find(a0.stageId) || !find(a1.stageId) || !find(a2.stageId)) return null;
  var A = {
    lat: a0.lat,
    lng: a0.lng,
    mx: find(a0.stageId).x,
    my: find(a0.stageId).y
  };
  var B = {
    lat: a1.lat,
    lng: a1.lng,
    mx: find(a1.stageId).x,
    my: find(a1.stageId).y
  };
  var C = {
    lat: a2.lat,
    lng: a2.lng,
    mx: find(a2.stageId).x,
    my: find(a2.stageId).y
  };
  var det = A.lat * (B.lng - C.lng) - A.lng * (B.lat - C.lat) + (B.lat * C.lng - C.lat * B.lng);
  if (Math.abs(det) < 1e-12) return null;
  var solve = (v1, v2, v3) => {
    var a = (v1 * (B.lng - C.lng) - A.lng * (v2 - v3) + (C.lng * v2 - B.lng * v3)) / det;
    var b = (A.lat * (v2 - v3) - v1 * (B.lat - C.lat) + (B.lat * v3 - C.lat * v2)) / det;
    var c = (A.lat * (B.lng * v3 - C.lng * v2) - A.lng * (B.lat * v3 - C.lat * v2) + v1 * (B.lat * C.lng - C.lat * B.lng)) / det;
    return [a, b, c];
  };
  return {
    x: solve(A.mx, B.mx, C.mx),
    y: solve(A.my, B.my, C.my)
  };
}
var MAP_AFFINE = _solveMapAffine();
var MAP_REGISTRATION_TOL_M = 25;
function _mapArtIsOtherEdition(cfg) {
  return !!(cfg && cfg.mapImage && cfg.mapArtYear != null && cfg.year != null && cfg.mapArtYear !== cfg.year);
}
var PLACED_STAGES = (typeof STAGES !== "undefined" ? STAGES : []).filter(s => typeof s.x === "number" && typeof s.y === "number");
function _gpsFromAffine(affine, cfg, x, y) {
  if (!affine) return null;
  var A = affine.x,
    B = affine.y;
  var det = A[0] * B[1] - A[1] * B[0];
  if (!det) return null;
  return {
    lat: (B[1] * (x - A[2]) - A[1] * (y - B[2])) / det,
    lng: (-B[0] * (x - A[2]) + A[0] * (y - B[2])) / det
  };
}
var _geomVerifiedMemo = {};
function geometryVerifiedFor(festivalId, cfgIn, stagesIn) {
  var key = festivalId || cfgIn && cfgIn.id || "";
  if (!cfgIn && key in _geomVerifiedMemo) return _geomVerifiedMemo[key];
  var cfg = cfgIn,
    stages = stagesIn;
  if (!cfg) {
    var ds = typeof _DATA_SETS !== "undefined" && _DATA_SETS ? _DATA_SETS[key] : null;
    if (ds) {
      cfg = ds.config;
      stages = ds.stages;
    } else if (typeof FESTIVAL_CONFIG !== "undefined" && key === FESTIVAL_CONFIG.id) {
      cfg = FESTIVAL_CONFIG;
      stages = STAGES;
    }
  }
  if (!cfg || !stages) {
    if (!cfgIn) _geomVerifiedMemo[key] = false;
    return false;
  }
  var anchors = cfg.gpsAnchors || [];
  var basis = anchors.slice(0, 3);
  var isEvidence = a => a.src === "osm" || a.src === "crowd";
  var out = false;
  var affine = _solveMapAffine(cfg, stages);
  if (basis.length === 3 && basis.some(isEvidence) && affine) {
    out = anchors.slice(3).some(a => {
      if (!isEvidence(a)) return false;
      var s = stages.find(x => x.id === a.stageId);
      if (!s) return false;
      var g = _gpsFromAffine(affine, cfg, s.x, s.y);
      if (!g) return false;
      return distMiles(a.lat, a.lng, g.lat, g.lng) * 1609.34 <= MAP_REGISTRATION_TOL_M;
    });
  }
  if (!cfgIn) _geomVerifiedMemo[key] = out;
  return out;
}
var MAP_REGISTRATION_SOURCED = geometryVerifiedFor(FESTIVAL_CONFIG.id, FESTIVAL_CONFIG, STAGES);
function readoutHonest(avatar) {
  return geometryVerifiedFor(typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG.id : "");
}
var ARTFIT_MAX_RMS_M = 15;
var ARTFIT_APPROX_MAX_RMS_M = 60;
function artGeorefFor(cfg) {
  var g = cfg && cfg.mapGeoref;
  if (!g || typeof g.image !== "string" || !Array.isArray(g.bounds) || g.bounds.length !== 4) return null;
  var [w, s, e, n] = g.bounds;
  if (![w, s, e, n].every(Number.isFinite) || !(e > w && n > s)) return null;
  var maxRms = g.approximate === true ? ARTFIT_APPROX_MAX_RMS_M : ARTFIT_MAX_RMS_M;
  if (!(Number.isFinite(g.rmsM) && g.rmsM <= maxRms)) return null;
  return g;
}
function posterTierFor(cfg, affine, verified) {
  if (!cfg) return "none";
  if (cfg.mapMode === "real") return artGeorefFor(cfg) ? "fitted" : "none";
  if (cfg.mapStyle !== "image-overlay" || !cfg.mapImage) return "none";
  if (affine && verified) return "checked";
  if (artGeorefFor(cfg)) return "fitted";
  return affine ? "unchecked" : "none";
}
var POSTER_TIER = posterTierFor(FESTIVAL_CONFIG, MAP_AFFINE, MAP_REGISTRATION_SOURCED);
var ART_GEOREF = POSTER_TIER === "none" ? null : artGeorefFor(FESTIVAL_CONFIG);
var OFFICIAL_MAP_SRC = ART_GEOREF ? ART_GEOREF.image : FESTIVAL_CONFIG.mapImage;
var POSTER_OPACITY_UNCHECKED = 0.35;
var POSTER_OPACITY_FITTED = 0.82;
var REAL_MAP_PLACES_CHECKED = !!MAP_AFFINE && !!MAP_REGISTRATION_SOURCED;
var REAL_MAP_STAGES = REAL_MAP_PLACES_CHECKED ? PLACED_STAGES : [];
var REAL_MAP_AMENITIES = REAL_MAP_PLACES_CHECKED && typeof AMENITIES !== "undefined" ? AMENITIES : [];
function _realMapTarget(p) {
  if (!p) return null;
  if (_validGps(p.gps)) return {
    lat: p.gps.lat,
    lng: p.gps.lng
  };
  if (!REAL_MAP_PLACES_CHECKED || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
  var ll = mapToGps(p.x, p.y);
  return _validGps(ll) ? ll : null;
}
function _showYou(el, avatar) {
  if (!el) return;
  var shown = !!_realMapTarget(avatar);
  el.style.display = shown ? "" : "none";
  el.setAttribute("data-realmap-you", shown ? "shown" : "hidden");
}
function _meetTargetFor(t, onRealMap) {
  if (!t || t.textOnly || !onRealMap || _realMapTarget(t)) return t;
  return {
    label: t.label,
    stageId: t.stageId || null,
    isRally: !!t.isRally,
    isAmenity: !!t.isAmenity,
    textOnly: true
  };
}
function _groundsLngLats(cfg) {
  var ok = (la, lo) => _validGps({
    lat: la,
    lng: lo
  });
  var fp = cfg && cfg.venue && cfg.venue.footprint || cfg && cfg.footprint;
  if (Array.isArray(fp) && fp.length >= 3) return fp.filter(([la, lo]) => ok(la, lo)).map(([la, lo]) => [lo, la]);
  var fb = cfg && cfg.venue && cfg.venue.festivalBounds;
  if (fb && ok(fb.north, fb.east) && ok(fb.south, fb.west)) return [[fb.west, fb.south], [fb.east, fb.north]];
  var an = (cfg && cfg.gpsAnchors || []).filter(a => a && ok(a.lat, a.lng));
  return an.length >= 2 ? an.map(a => [a.lng, a.lat]) : [];
}
function _realMapPanLimit(cfg, lib) {
  var v = cfg && cfg.venue;
  if (!v) return null;
  var fb = v.festivalBounds;
  if (!fb && Array.isArray(v.footprint) && v.footprint.length >= 3) {
    var la = v.footprint.map(p => p[0]),
      lo = v.footprint.map(p => p[1]);
    if ([...la, ...lo].every(Number.isFinite)) fb = {
      south: Math.min(...la),
      north: Math.max(...la),
      west: Math.min(...lo),
      east: Math.max(...lo)
    };
  }
  if (!fb) return null;
  return new lib.LngLatBounds([fb.west - 0.004, fb.south - 0.004], [fb.east + 0.004, fb.north + 0.004]);
}
function _liveFixUnplaced(liveOnSite, hasAffine, onRealMap) {
  return !!liveOnSite && !hasAffine && !onRealMap;
}
function gpsToMap(lat, lng) {
  if (!MAP_AFFINE) return {
    x: 50,
    y: 50
  };
  return {
    x: MAP_AFFINE.x[0] * lat + MAP_AFFINE.x[1] * lng + MAP_AFFINE.x[2],
    y: MAP_AFFINE.y[0] * lat + MAP_AFFINE.y[1] * lng + MAP_AFFINE.y[2]
  };
}
function distMiles(lat1, lng1, lat2, lng2) {
  var R = 3959;
  var dLat = (lat2 - lat1) * Math.PI / 180;
  var dLng = (lng2 - lng1) * Math.PI / 180;
  var a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
var MEETUPS_KEY = "plursky_meetups_v1";
function readMeetups() {
  try {
    return JSON.parse(localStorage.getItem(MEETUPS_KEY) || "[]");
  } catch {
    return [];
  }
}
function writeMeetups(arr) {
  try {
    localStorage.setItem(MEETUPS_KEY, JSON.stringify(arr));
  } catch {}
}
function addMeetup({
  festivalId,
  name,
  stageId,
  atTs,
  notes
}) {
  var list = readMeetups();
  list.push({
    id: Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    festivalId: festivalId || FESTIVAL_CONFIG.id,
    name: (name || "").slice(0, 60),
    stageId: stageId || null,
    atTs: Number(atTs) || Date.now(),
    notes: (notes || "").slice(0, 200),
    createdAt: Date.now()
  });
  list.sort((a, b) => a.atTs - b.atTs);
  writeMeetups(list);
  return list;
}
function removeMeetup(id) {
  var list = readMeetups().filter(m => m.id !== id);
  writeMeetups(list);
  return list;
}
function upcomingMeetups() {
  var cutoff = Date.now() - 30 * 60 * 1000;
  var all = readMeetups();
  var live = all.filter(m => m.atTs > cutoff);
  if (live.length !== all.length) writeMeetups(live);
  return live.filter(m => m.festivalId === FESTIVAL_CONFIG.id);
}
function formatLastSeen(ts) {
  if (!ts) return {
    label: "",
    freshness: "cold",
    color: "var(--text-3)"
  };
  var mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return {
    label: "NOW",
    freshness: "fresh",
    color: "var(--signal-ink)"
  };
  if (mins < 5) return {
    label: `${mins}m`,
    freshness: "fresh",
    color: "var(--signal-ink)"
  };
  if (mins < 15) return {
    label: `${mins}m`,
    freshness: "stale",
    color: "var(--signal-ink)"
  };
  if (mins < 60) return {
    label: `${mins}m`,
    freshness: "cold",
    color: "var(--text-3)"
  };
  var hrs = Math.floor(mins / 60);
  return {
    label: `${hrs}h+`,
    freshness: "cold",
    color: "var(--text-3)"
  };
}
var GPS_STALE_MS = 60000,
  GPS_STALE_MS_SAVER = 120000;
function useGeolocation(enabled) {
  var [pos, setPos] = React.useState(null);
  var [status, setStatus] = React.useState("idle");
  var {
    active: bsActive
  } = useBatterySaver();
  var staleMs = bsActive ? GPS_STALE_MS_SAVER : GPS_STALE_MS;
  React.useEffect(() => {
    if (!enabled) {
      setPos(null);
      setStatus("idle");
      return;
    }
    if (!navigator.geolocation) {
      setPos(null);
      setStatus("unavailable");
      return;
    }
    setStatus("locating");
    var alive = true,
      lastTs = 0;
    var opts = bsActive ? {
      enableHighAccuracy: false,
      maximumAge: 30000,
      timeout: 30000
    } : {
      enableHighAccuracy: true,
      maximumAge: 4000,
      timeout: 15000
    };
    var id = navigator.geolocation.watchPosition(p => {
      if (!alive) return;
      var lat = p.coords.latitude,
        lng = p.coords.longitude;
      lastTs = Date.now();
      setPos({
        lat,
        lng,
        accuracy: p.coords.accuracy,
        ts: lastTs
      });
      setStatus("live");
      try {
        var hit = window.recordAttendanceFromGps?.(lat, lng, {
          accuracy: p.coords.accuracy,
          timestamp: p.timestamp,
          atMs: lastTs,
          saver: bsActive
        });
        if (hit && typeof window.plurskyToast === "function") {
          var a = (window.ARTISTS || []).find(x => x.id === hit.artistId);
          if (a) window.plurskyToast(`✓ Caught ${a.name}`);
        }
      } catch {}
    }, e => {
      if (!alive) return;
      setPos(null);
      setStatus(e.code === 1 ? "denied" : "unavailable");
    }, opts);
    var tick = setInterval(() => {
      if (alive && lastTs && Date.now() - lastTs > staleMs) setStatus(s => s === "live" ? "stale" : s);
    }, 5000);
    return () => {
      alive = false;
      clearInterval(tick);
      navigator.geolocation.clearWatch(id);
    };
  }, [enabled, bsActive, staleMs]);
  var live = !!enabled && status === "live" && _validGps(pos) && Date.now() - (pos.ts || 0) <= staleMs;
  return {
    pos,
    status,
    live
  };
}
var WALK_PAIRS = {
  "basspod,bionic": [10, 16],
  "basspod,circuit": [6, 10],
  "basspod,cosmic": [9, 13],
  "basspod,kinetic": [6, 10],
  "basspod,neon": [10, 14],
  "basspod,quantum": [10, 14],
  "basspod,stereo": [8, 12],
  "basspod,waste": [6, 10],
  "bionic,circuit": [14, 22],
  "bionic,cosmic": [6, 10],
  "bionic,kinetic": [7, 11],
  "bionic,neon": [12, 17],
  "bionic,quantum": [10, 14],
  "bionic,stereo": [4, 7],
  "bionic,waste": [7, 11],
  "circuit,cosmic": [12, 18],
  "circuit,kinetic": [15, 25],
  "circuit,neon": [5, 9],
  "circuit,quantum": [9, 13],
  "circuit,stereo": [11, 16],
  "circuit,waste": [10, 14],
  "cosmic,kinetic": [10, 15],
  "cosmic,neon": [13, 18],
  "cosmic,quantum": [13, 18],
  "cosmic,stereo": [6, 10],
  "cosmic,waste": [7, 11],
  "kinetic,neon": [10, 14],
  "kinetic,quantum": [5, 9],
  "kinetic,stereo": [8, 12],
  "kinetic,waste": [6, 10],
  "neon,quantum": [7, 11],
  "neon,stereo": [10, 14],
  "neon,waste": [12, 17],
  "quantum,stereo": [7, 11],
  "quantum,waste": [13, 18],
  "stereo,waste": [7, 11]
};
function _pairKey(a, b) {
  return a < b ? `${a},${b}` : `${b},${a}`;
}
function _nearestStageId(x, y, radius = 9) {
  var best = null,
    bestD = radius;
  for (var s of PLACED_STAGES) {
    var d = Math.hypot(s.x - x, s.y - y);
    if (d < bestD) {
      bestD = d;
      best = s.id;
    }
  }
  return best;
}
function _distToBand(d) {
  if (d < 12) return [2, 4];
  if (d < 22) return [4, 7];
  if (d < 35) return [6, 10];
  if (d < 50) return [10, 14];
  if (d < 65) return [13, 20];
  return [18, 28];
}
function computeWalkRange(avatar, targetStage, dist, nowTime) {
  var avatarX = avatar.x,
    avatarY = avatar.y;
  var lo, hi;
  var fromStage = _nearestStageId(avatarX, avatarY);
  if (fromStage && targetStage && fromStage !== targetStage.id) {
    var k = _pairKey(fromStage, targetStage.id);
    if (FESTIVAL_CONFIG.id === WALK_TABLE_FESTIVAL_ID && WALK_PAIRS[k]) [lo, hi] = WALK_PAIRS[k];
  }
  if (lo == null) [lo, hi] = _distToBand(dist);
  var hour = nowTime ? parseInt(String(nowTime).split(":")[0], 10) : -1;
  var isPeak = hour >= 1 && hour < 3;
  if (isPeak) {
    lo = Math.round(lo * 1.5);
    hi = Math.round(hi * 1.6);
  }
  return {
    lo,
    hi,
    peak: isPeak,
    plan: isPeak && hi >= 15,
    known: readoutHonest(avatar)
  };
}
function walkMinsLabel(walk) {
  if (!walk || walk.known === false) return null;
  return walk.lo === walk.hi ? `${walk.lo}` : `${walk.lo}\u2013${walk.hi}`;
}
function distToMins(d, avatar) {
  if (!readoutHonest(avatar)) return null;
  var [lo, hi] = _distToBand(d);
  return Math.max(1, Math.round((lo + hi) / 2));
}
function minsAwaySuffix(d, avatar) {
  var m = distToMins(d, avatar);
  return m == null ? "" : ` \u00b7 ${m} min away`;
}
function gridDistMeters(ax, ay, bx, by, avatar) {
  if (!MAP_AFFINE || !readoutHonest(avatar)) return null;
  var a = mapToGps(ax, ay),
    b = mapToGps(bx, by);
  var m = distMiles(a.lat, a.lng, b.lat, b.lng) * 1609.34;
  return isFinite(m) ? Math.round(m) : null;
}
function savedStarsByStage(savedIds) {
  var night = NOW.night;
  if (night == null || !savedIds || !savedIds.length) return {};
  var nowMin = toNightMin(NOW.time);
  var lineup = activeLineup(savedIds);
  var out = {};
  savedIds.forEach(id => {
    var a = lineup.find(x => x.id === id);
    if (!a || a.day !== night) return;
    var t = setTimingMin(a);
    if (!t) return;
    var startMin = t.start,
      endMin = t.end;
    if (endMin != null && endMin <= nowMin) return;
    var minsUntil = startMin - nowMin;
    var cur = out[a.stage];
    if (!cur || minsUntil < cur.minsUntil) out[a.stage] = {
      artist: a,
      minsUntil,
      isLive: isSetLive(a)
    };
  });
  return out;
}
function findNextSavedSet(savedIds) {
  var night = NOW.night;
  if (night == null) return null;
  var nowMin = toNightMin(NOW.time);
  var lineup = activeLineup(savedIds);
  var todays = savedIds.map(id => lineup.find(a => a.id === id)).filter(a => a && a.day === night).map(a => ({
    a,
    sM: toNightMin(a.start),
    eM: toNightMin(a.end)
  })).filter(x => x.eM > nowMin).sort((x, y) => x.sM - y.sM);
  if (!todays.length) return null;
  var live = todays.find(x => x.sM <= nowMin && x.eM > nowMin);
  var pick = live || todays[0];
  return {
    artist: pick.a,
    isLive: !!live,
    minsUntil: Math.max(0, pick.sM - nowMin),
    minsLeft: Math.max(0, pick.eM - nowMin)
  };
}
function IAmAtSheet({
  onClose,
  initialStage,
  onStatusSet
}) {
  var [selected, setSelected] = React.useState(initialStage || null);
  var [sent, setSent] = React.useState(null);
  var crewCode = sbCrewSendCode();
  var stage = STAGES.find(s => s.id === selected);
  var shareLink = async () => {
    if (!stage) return;
    persistMyStatus(selected);
    onStatusSet(selected);
    var text = `I'm at ${stage.name} at ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} 🎧 come find me — plursky.com`;
    if (navigator.share) {
      try {
        await navigator.share({
          text,
          title: "Where I'm at"
        });
      } catch {}
    } else {
      try {
        await navigator.clipboard.writeText(text);
      } catch {}
    }
    onClose();
  };
  var tellCrew = async () => {
    if (!stage || !crewCode || sent === "sending" || sent === "sent") return;
    var body = _formatBeaconBody(selected, FESTIVAL_CONFIG.id, Date.now());
    if (!body) return;
    persistMyStatus(selected);
    onStatusSet(selected);
    setSent("sending");
    sbBeaconNote(crewCode, body);
    var {
      error,
      queued
    } = await sbCrewSendMessage(crewCode, sbGetMyPresId(), plurskyLocalName() || "Me", body);
    var r = queued ? "queued" : error ? "failed" : "sent";
    if (r === "failed") sbBeaconNote(crewCode, body, false);
    setSent(r);
    if (r !== "failed") setTimeout(onClose, 900);
  };
  var canTell = !!stage && !!crewCode;
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60,
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 460,
      background: "var(--paper)",
      color: "var(--ink)",
      borderRadius: "16px 16px 0 0",
      padding: "16px 18px 28px",
      boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.5,
      fontWeight: 800
    }
  }, "WHERE ARE YOU?"), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--muted)",
      fontSize: 18,
      cursor: "pointer",
      lineHeight: 1
    }
  }, "×")), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "1fr 1fr 1fr",
      gap: 6,
      marginBottom: 14
    }
  }, STAGES.map(s => {
    var on = selected === s.id;
    return React.createElement("button", {
      key: s.id,
      onClick: () => setSelected(s.id),
      style: {
        padding: "8px 6px",
        borderRadius: 10,
        background: on ? s.color : "var(--paper-2)",
        color: on ? _inkOnHex(s.color) : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        cursor: "pointer",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4
      }
    }, React.createElement("span", {
      style: {
        width: 8,
        height: 8,
        borderRadius: 8,
        background: on ? "rgba(var(--ink-rgb),0.7)" : s.color
      }
    }), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 0.8,
        fontWeight: on ? 700 : 500,
        textAlign: "center",
        lineHeight: 1.2
      }
    }, s.short));
  })), stage && React.createElement("div", {
    style: {
      marginBottom: 12,
      padding: "8px 12px",
      borderRadius: 10,
      background: `${stage.color}18`,
      borderLeft: `3px solid ${stage.color}`
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: stage.color,
      fontWeight: 700
    }
  }, stage.vibe?.toUpperCase()), React.createElement("span", {
    className: "serif",
    style: {
      fontSize: 14,
      marginLeft: 8
    }
  }, stage.name)), React.createElement("div", {
    className: "mono",
    "data-find-me-note": true,
    style: {
      fontSize: 9,
      letterSpacing: 0.8,
      color: "var(--muted)",
      marginBottom: 10,
      lineHeight: 1.4
    }
  }, crewCode ? "YOUR CREW SEES THE STAGE FOR 15 MIN · NO GPS" : "START OR JOIN A CREW ON THE MAP TO SEND A FIND-ME"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    "data-find-me-send": sent || "idle",
    onClick: tellCrew,
    disabled: !canTell || sent === "sending" || sent === "sent",
    style: {
      flex: 1,
      padding: "10px 12px",
      borderRadius: 999,
      background: sent === "sent" || sent === "queued" ? "var(--success)" : canTell ? "var(--ink)" : "var(--paper-2)",
      color: canTell ? "var(--paper)" : "var(--muted)",
      border: "none",
      cursor: canTell ? "pointer" : "default",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700,
      transition: "background .2s"
    }
  }, sent === "sending" ? "SENDING…" : sent === "sent" ? "✓ CREW CAN FIND YOU" : sent === "queued" ? "✓ QUEUED · SENDS ONLINE" : sent === "failed" ? "DIDN'T SEND · RETRY" : crewCode ? "FIND ME · TELL CREW" : "JOIN A CREW FIRST"), React.createElement("button", {
    onClick: shareLink,
    disabled: !stage,
    style: {
      flex: 1,
      padding: "10px 12px",
      borderRadius: 999,
      background: stage ? "var(--ember)" : "var(--paper-2)",
      color: stage ? "var(--ink)" : "var(--muted)",
      border: "none",
      cursor: stage ? "pointer" : "default",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.1,
      fontWeight: 700
    }
  }, "SHARE LINK ↗"))));
}
function _nextSunriseEpochMs() {
  var now = Date.now();
  var dayKeys = Object.keys(FESTIVAL_CONFIG.dayDates || {}).sort();
  for (var k of dayKeys) {
    var d = FESTIVAL_CONFIG.dayDates[k];
    var rise = FESTIVAL_CONFIG.sunTimes?.[k]?.rise || "05:30";
    var [h, m] = rise.split(":").map(Number);
    var epoch = (d.midnightUtc || 0) + h * 3600000 + m * 60000;
    if (epoch > now + 60000) return epoch;
  }
  return FESTIVAL_CONFIG.endMs || now + 4 * 3600000;
}
var _SHARE_EXPIRY_OPTIONS = [{
  key: "1h",
  label: "1H",
  compute: () => Date.now() + 60 * 60 * 1000
}, {
  key: "4h",
  label: "4H",
  compute: () => Date.now() + 4 * 60 * 60 * 1000
}, {
  key: "sunrise",
  label: "SUNRISE",
  compute: _nextSunriseEpochMs
}, {
  key: "festival",
  label: "FESTIVAL",
  compute: () => FESTIVAL_CONFIG.endMs || Date.now() + 24 * 3600000
}];
function _expiryKeyFromState(shareState) {
  if (!shareState?.expiresAt) return "4h";
  var remain = shareState.expiresAt - Date.now();
  if (remain < 90 * 60 * 1000) return "1h";
  if (remain < 5 * 60 * 60 * 1000) return "4h";
  if (shareState.expiresAt < (FESTIVAL_CONFIG.endMs || Infinity) - 60000) return "sunrise";
  return "festival";
}
function ShareLocationSheet({
  onClose,
  shareState,
  crewCount,
  crewCode,
  myStatusStage,
  onSave,
  onStop,
  onPickStage
}) {
  var [expiryKey, setExpiryKey] = React.useState(() => _expiryKeyFromState(shareState));
  var active = !!shareState?.active && (!shareState?.expiresAt || shareState.expiresAt > Date.now());
  var stage = myStatusStage ? STAGES.find(s => s.id === myStatusStage) : null;
  var handleStart = () => {
    if (!stage || !crewCode) return;
    var opt = _SHARE_EXPIRY_OPTIONS.find(o => o.key === expiryKey) || _SHARE_EXPIRY_OPTIONS[1];
    onSave({
      active: true,
      includeGps: false,
      includeStage: true,
      stageOnly: 2,
      expiresAt: opt.compute()
    });
    onClose();
  };
  var handleStop = () => {
    onStop();
    onClose();
  };
  var _fmtRemaining = () => {
    if (!shareState?.expiresAt) return "";
    var mins = Math.max(0, Math.round((shareState.expiresAt - Date.now()) / 60000));
    if (mins < 60) return `${mins}m left`;
    return `${Math.round(mins / 60)}h left`;
  };
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60,
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 460,
      background: "var(--paper)",
      color: "var(--ink)",
      borderRadius: "16px 16px 0 0",
      padding: "16px 18px 28px",
      boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)",
      maxHeight: "90vh",
      overflowY: "auto"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 12
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.5,
      fontWeight: 800
    }
  }, "SHARE WITH CREW"), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--muted)",
      fontSize: 18,
      cursor: "pointer",
      lineHeight: 1
    }
  }, "×")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 12
    }
  }, crewCode ? React.createElement(React.Fragment, null, "● ", crewCount || 0, " IN CREW · ", crewCode) : React.createElement(React.Fragment, null, "NO CREW YET — JOIN ONE FIRST")), React.createElement("div", {
    style: {
      background: active ? "var(--ember)" : "var(--paper-2)",
      color: active ? "var(--ink)" : "var(--ink)",
      border: active ? "none" : "1px solid var(--line-2)",
      borderRadius: 14,
      padding: "14px 16px",
      display: "flex",
      alignItems: "center",
      gap: 10,
      marginBottom: 14
    }
  }, React.createElement("span", {
    style: {
      width: 12,
      height: 12,
      borderRadius: 12,
      background: active ? "rgba(var(--ink-rgb),0.92)" : "var(--line-2)",
      animation: active ? "pulse 1.6s infinite" : "none"
    }
  }), React.createElement("span", {
    className: "serif",
    style: {
      fontSize: 18,
      flex: 1
    }
  }, active ? "Sharing now" : "Not sharing"), active && React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      opacity: 0.85
    }
  }, _fmtRemaining())), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 8
    }
  }, "WHAT'S SHARED"), React.createElement("div", {
    "data-share-stage-row": true,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "10px 12px",
      borderRadius: 10,
      background: "var(--paper-2)",
      marginBottom: 6
    }
  }, React.createElement("span", {
    style: {
      fontSize: 18
    }
  }, "🎪"), React.createElement("div", {
    style: {
      flex: 1
    }
  }, React.createElement("div", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500
    }
  }, "My stage"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--muted)",
      marginTop: 2
    }
  }, stage ? stage.name.toUpperCase() : "NOT SET")), onPickStage && React.createElement("button", {
    type: "button",
    "data-share-pick-stage": true,
    onClick: onPickStage,
    className: "mono",
    style: {
      background: "var(--ink)",
      color: "var(--paper)",
      border: "none",
      borderRadius: 999,
      padding: "7px 12px",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, stage ? "CHANGE" : "PICK STAGE")), React.createElement("div", {
    "data-share-no-gps": true,
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--muted)",
      marginBottom: 14,
      lineHeight: 1.4
    }
  }, "STAGE ONLY · YOUR CREW NEVER SEES YOUR GPS"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 8
    }
  }, "AUTO-EXPIRE AFTER"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      marginBottom: 12
    }
  }, _SHARE_EXPIRY_OPTIONS.map(opt => {
    var on = expiryKey === opt.key;
    return React.createElement("button", {
      key: opt.key,
      onClick: () => setExpiryKey(opt.key),
      style: {
        flex: 1,
        padding: "8px 4px",
        borderRadius: 999,
        background: on ? "var(--ink)" : "var(--paper-2)",
        color: on ? "var(--paper)" : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontFamily: "Geist Mono, monospace",
        fontSize: 9,
        letterSpacing: 1.1,
        fontWeight: 700,
        cursor: "pointer"
      }
    }, opt.label);
  })), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.1,
      color: "var(--muted)",
      marginBottom: 14,
      textAlign: "center"
    }
  }, "⚡ USES ~1% MORE BATTERY PER HOUR"), active ? React.createElement("button", {
    onClick: handleStop,
    style: {
      width: "100%",
      padding: "12px 16px",
      borderRadius: 999,
      background: "var(--paper-2)",
      color: "var(--ink)",
      border: "1px solid var(--line-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, "STOP SHARING") : React.createElement("button", {
    onClick: handleStart,
    "data-share-start": true,
    disabled: !stage || !crewCode,
    style: {
      width: "100%",
      padding: "12px 16px",
      borderRadius: 999,
      background: !stage || !crewCode ? "var(--paper-2)" : "var(--ember)",
      color: !stage || !crewCode ? "var(--muted)" : "#fff",
      border: "none",
      cursor: !stage || !crewCode ? "default" : "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, !crewCode ? "JOIN A CREW FIRST" : stage ? "START SHARING MY STAGE" : "PICK YOUR STAGE FIRST")));
}
function _migrateShareState(s) {
  if (!s || s.stageOnly === 2) return s;
  return {
    ...s,
    active: false,
    includeGps: false,
    includeStage: true,
    token: undefined
  };
}
function crewRadarRows(crewFriends, now = Date.now()) {
  var by = {};
  var _loop2 = function (f) {
      if (!f || !f.stageId) return 0;
      var st = STAGES.find(s => s.id === f.stageId);
      if (!st) return 0;
      (by[st.id] = by[st.id] || {
        stage: st,
        members: []
      }).members.push(f);
    },
    _ret;
  for (var f of crewFriends || []) {
    _ret = _loop2(f);
    if (_ret === 0) continue;
  }
  return Object.values(by).map(r => {
    var newest = Math.max(...r.members.map(m => m.ts || 0));
    var members = r.members.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    return {
      stage: r.stage,
      members,
      minsAgo: newest ? Math.max(0, Math.floor((now - newest) / 60000)) : null
    };
  }).sort((a, b) => b.members.length - a.members.length || a.stage.name.localeCompare(b.stage.name));
}
function CrewRadar({
  crewFriends
}) {
  var rows = crewRadarRows(crewFriends);
  if (!rows.length) return null;
  return React.createElement("div", {
    "data-crew-radar": true,
    style: {
      flexBasis: "100%",
      display: "flex",
      flexDirection: "column",
      gap: 6
    }
  }, React.createElement("div", {
    className: "duo-label",
    style: {
      color: "var(--ink-3)"
    }
  }, "CREW RADAR · BY STAGE"), rows.map(r => React.createElement("div", {
    key: r.stage.id,
    "data-crew-radar-row": r.stage.id,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "8px 12px",
      borderRadius: 10,
      background: "var(--s2)",
      borderLeft: `3px solid ${r.stage.color}`,
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontWeight: 600
    }
  }, r.stage.name), React.createElement("div", {
    style: {
      color: "var(--ink-2)",
      overflowWrap: "anywhere"
    }
  }, r.members.map(m => m.name).join(", "))), React.createElement("span", {
    style: {
      color: "var(--ink-2)",
      whiteSpace: "nowrap",
      fontVariantNumeric: "tabular-nums"
    }
  }, r.members.length, r.minsAgo == null ? "" : r.minsAgo < 1 ? " · now" : ` · ${r.minsAgo}m`))));
}
function MeetupsSheet({
  onClose
}) {
  var [list, setList] = React.useState(() => upcomingMeetups());
  var [creating, setCreating] = React.useState(false);
  var [name, setName] = React.useState("");
  var [stageId, setStageId] = React.useState(STAGES[0]?.id || "");
  var [whenLocal, setWhenLocal] = React.useState(() => {
    var d = new Date(Date.now() + 60 * 60 * 1000);
    var pad = n => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });
  var [notes, setNotes] = React.useState("");
  var reset = () => {
    setCreating(false);
    setName("");
    setStageId(STAGES[0]?.id || "");
    setNotes("");
  };
  var handleSave = () => {
    var atTs = new Date(whenLocal).getTime();
    if (!atTs || Number.isNaN(atTs)) return;
    var finalName = name.trim() || STAGES.find(s => s.id === stageId)?.name || "Meetup";
    addMeetup({
      festivalId: FESTIVAL_CONFIG.id,
      name: finalName,
      stageId,
      atTs,
      notes: notes.trim()
    });
    setList(upcomingMeetups());
    reset();
  };
  var handleRemove = id => {
    removeMeetup(id);
    setList(upcomingMeetups());
  };
  var crewCode = sbCrewSendCode();
  var [sent, setSent] = React.useState({});
  var sendToCrew = async m => {
    var body = _formatMeetupBody(m, FESTIVAL_CONFIG.id);
    if (!crewCode || !body) return;
    setSent(x => ({
      ...x,
      [m.id]: "sending"
    }));
    var {
      error,
      queued
    } = await sbCrewSendMessage(crewCode, sbGetMyPresId(), plurskyLocalName() || "Me", body);
    setSent(x => ({
      ...x,
      [m.id]: queued ? "queued" : error ? "failed" : "sent"
    }));
  };
  var fmtWhen = ts => {
    try {
      var d = new Date(ts);
      var today = new Date();
      var sameDay = d.toDateString() === today.toDateString();
      var time = d.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit"
      });
      var mins = Math.round((ts - Date.now()) / 60000);
      var rel = mins < 60 ? `IN ${Math.max(1, mins)}M` : mins < 24 * 60 ? `IN ${Math.round(mins / 60)}H` : `${d.toLocaleDateString([], {
        weekday: "short"
      }).toUpperCase()}`;
      return {
        primary: time,
        rel: sameDay ? rel : `${rel} · ${d.toLocaleDateString([], {
          weekday: "short"
        })}`
      };
    } catch {
      return {
        primary: "—",
        rel: ""
      };
    }
  };
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      background: "rgba(var(--shade-rgb),0.55)",
      zIndex: 60,
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 460,
      background: "var(--paper)",
      color: "var(--ink)",
      borderRadius: "16px 16px 0 0",
      padding: "16px 18px 28px",
      boxShadow: "0 -8px 32px rgba(var(--shade-rgb),0.35)",
      maxHeight: "90vh",
      overflowY: "auto"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.5,
      fontWeight: 800
    }
  }, "MEETUPS"), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--muted)",
      fontSize: 18,
      cursor: "pointer",
      lineHeight: 1
    }
  }, "×")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      fontWeight: 700,
      marginBottom: 12
    }
  }, "AGREE ON A PLACE + TIME BEFORE SERVICE DIES"), list.length === 0 && !creating && React.createElement("div", {
    style: {
      padding: "20px 12px",
      borderRadius: 12,
      background: "var(--paper-2)",
      textAlign: "center",
      marginBottom: 12
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 18,
      marginBottom: 4
    }
  }, "No meetups yet"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.1,
      color: "var(--muted)"
    }
  }, "CREATE ONE BELOW")), list.length > 0 && React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 8,
      marginBottom: 12
    }
  }, list.map(m => {
    var stage = m.stageId ? STAGES.find(s => s.id === m.stageId) : null;
    var tFmt = fmtWhen(m.atTs);
    return React.createElement("div", {
      key: m.id,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "10px 12px",
        borderRadius: 12,
        background: "var(--paper-2)",
        borderLeft: stage ? `3px solid ${stage.color}` : "3px solid var(--line-2)"
      }
    }, React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 16,
        lineHeight: 1.2
      }
    }, m.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--muted)",
        marginTop: 3,
        display: "flex",
        gap: 6,
        flexWrap: "wrap"
      }
    }, stage && React.createElement("span", {
      style: {
        color: stage.color,
        fontWeight: 700
      }
    }, stage.name.toUpperCase()), React.createElement("span", null, tFmt.primary), React.createElement("span", {
      style: {
        opacity: 0.6
      }
    }, "· ", tFmt.rel))), crewCode && React.createElement("button", {
      type: "button",
      "data-meetup-send": m.id,
      disabled: sent[m.id] === "sending" || sent[m.id] === "sent" || sent[m.id] === "queued",
      onClick: () => sendToCrew(m),
      className: "mono",
      style: {
        minHeight: 44,
        padding: "0 10px",
        borderRadius: 10,
        background: "transparent",
        border: "1px solid var(--line-2)",
        color: "var(--ink)",
        fontSize: 10,
        letterSpacing: 1.1,
        fontWeight: 700,
        cursor: "pointer"
      }
    }, {
      sending: "SENDING",
      sent: "SENT",
      queued: "QUEUED",
      failed: "RETRY"
    }[sent[m.id]] || "SEND TO CREW"), React.createElement("button", {
      onClick: () => handleRemove(m.id),
      "aria-label": "Remove",
      style: {
        background: "transparent",
        border: "none",
        color: "var(--muted)",
        fontSize: 16,
        cursor: "pointer",
        lineHeight: 1,
        padding: 4
      }
    }, "×"));
  })), !creating ? React.createElement("button", {
    onClick: () => setCreating(true),
    style: {
      width: "100%",
      padding: "12px 16px",
      borderRadius: 999,
      background: "var(--ember)",
      color: "var(--on-ember)",
      border: "none",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, "+ NEW MEETUP") : React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, React.createElement("input", {
    value: name,
    onChange: e => setName(e.target.value),
    placeholder: `Find a stage or friend`,
    maxLength: 60,
    style: {
      padding: "10px 12px",
      borderRadius: 10,
      border: "1px solid var(--line-2)",
      background: "var(--paper)",
      fontFamily: "Geist",
      fontSize: 14,
      color: "var(--ink)"
    }
  }), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(3, 1fr)",
      gap: 6
    }
  }, STAGES.map(s => {
    var on = stageId === s.id;
    return React.createElement("button", {
      key: s.id,
      onClick: () => setStageId(s.id),
      style: {
        padding: "6px 4px",
        borderRadius: 8,
        background: on ? s.color : "var(--paper-2)",
        color: on ? _inkOnHex(s.color) : "var(--ink)",
        border: on ? "none" : "1px solid var(--line-2)",
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 0.8,
        fontWeight: on ? 700 : 500,
        cursor: "pointer"
      }
    }, s.short);
  })), React.createElement("input", {
    type: "datetime-local",
    value: whenLocal,
    onChange: e => setWhenLocal(e.target.value),
    style: {
      padding: "10px 12px",
      borderRadius: 10,
      border: "1px solid var(--line-2)",
      background: "var(--paper)",
      fontFamily: "Geist",
      fontSize: 14,
      color: "var(--ink)"
    }
  }), React.createElement("textarea", {
    value: notes,
    onChange: e => setNotes(e.target.value),
    placeholder: "Notes (optional)",
    maxLength: 200,
    rows: 2,
    style: {
      padding: "10px 12px",
      borderRadius: 10,
      border: "1px solid var(--line-2)",
      background: "var(--paper)",
      fontFamily: "Geist",
      fontSize: 13,
      color: "var(--ink)",
      resize: "none"
    }
  }), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: reset,
    style: {
      flex: 1,
      padding: "10px 12px",
      borderRadius: 999,
      background: "var(--paper-2)",
      color: "var(--ink)",
      border: "1px solid var(--line-2)",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, "CANCEL"), React.createElement("button", {
    onClick: handleSave,
    style: {
      flex: 1,
      padding: "10px 12px",
      borderRadius: 999,
      background: "var(--ember)",
      color: "var(--on-ember)",
      border: "none",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700
    }
  }, "SAVE")))));
}
function readNotifyEnabled() {
  try {
    return localStorage.getItem("notify_enabled") === "1";
  } catch {
    return false;
  }
}
function writeNotifyEnabled(v) {
  try {
    localStorage.setItem("notify_enabled", v ? "1" : "0");
  } catch {}
}
function _setStartRealMs(artist) {
  var meta = _cfgActDayDate(FESTIVAL_CONFIG, artist);
  if (!meta) return null;
  if (setTimeStatus(artist) !== "confirmed") return null;
  return _wallMs(meta, artist.start, FESTIVAL_CONFIG.tz);
}
function useSavedSetReminders(savedIds, enabled) {
  var firedRef = React.useRef(new Set());
  React.useEffect(() => {
    if (!enabled) return;
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    var readLead = () => {
      try {
        var raw = parseInt(localStorage.getItem("plursky_reminder_lead_min") || "", 10);
        if ([5, 15, 30, 60].includes(raw)) return raw;
      } catch {}
      return 15;
    };
    var tick = () => {
      var now = Date.now();
      var leadMin = readLead();
      savedIds.forEach(id => {
        if (firedRef.current.has(id)) return;
        var a = ARTISTS.find(x => x.id === id);
        if (!a) return;
        var startMs = _setStartRealMs(a);
        if (!startMs) return;
        var minsUntil = (startMs - now) / 60000;
        if (minsUntil > 0 && minsUntil <= leadMin) {
          firedRef.current.add(id);
          try {
            var stage = STAGES.find(s => s.id === a.stage);
            new Notification(`${a.name} in ${Math.round(minsUntil)} min`, {
              body: `${stage?.name || a.stage} · ${fmt12(a.start)}`,
              tag: `set-${id}`,
              icon: "/og.svg"
            });
          } catch {}
        }
      });
    };
    tick();
    var id = setInterval(tick, 60000);
    return () => clearInterval(id);
  }, [savedIds, enabled]);
}
function NotifyPill({
  enabled,
  onChange
}) {
  var supported = typeof Notification !== "undefined";
  var denied = supported && Notification.permission === "denied";
  var onClick = async () => {
    if (!supported) return;
    if (enabled) {
      writeNotifyEnabled(false);
      onChange(false);
      return;
    }
    var perm = Notification.permission;
    if (perm === "default") {
      try {
        perm = await Notification.requestPermission();
      } catch {
        perm = "denied";
      }
    }
    if (perm !== "granted") {
      onChange(false);
      return;
    }
    writeNotifyEnabled(true);
    onChange(true);
    try {
      new Notification("Plursky notifications on", {
        body: "You'll get a heads-up 15 min before saved sets.",
        tag: "notify-on",
        icon: "/og.svg"
      });
    } catch {}
  };
  var label = !supported ? "N/A" : denied ? "BLOCKED" : enabled ? "🔔 ON" : "🔔 OFF";
  return React.createElement("button", {
    onClick: onClick,
    disabled: !supported || denied,
    title: "Set reminders 15 min before saved sets",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 4,
      background: enabled ? "var(--ember)" : "var(--paper)",
      color: enabled ? "var(--ink)" : "var(--muted)",
      border: enabled ? "none" : "1px solid var(--line-2)",
      borderRadius: 999,
      padding: "3px 8px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      cursor: supported && !denied ? "pointer" : "not-allowed",
      opacity: !supported || denied ? 0.55 : 1
    }
  }, label);
}
var WMO_LABELS = {
  0: "Clear",
  1: "Mostly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Icy fog",
  51: "Drizzle",
  53: "Drizzle",
  55: "Drizzle",
  61: "Rain",
  63: "Rain",
  65: "Heavy rain",
  71: "Snow",
  73: "Snow",
  75: "Snow",
  80: "Showers",
  81: "Showers",
  82: "Heavy showers",
  95: "Thunder",
  96: "Thunder",
  99: "Severe thunder"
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
function _weatherVibe({
  tempF,
  windMph,
  code
}) {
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
    var raw = localStorage.getItem("weather_cache");
    if (!raw) return null;
    var obj = JSON.parse(raw);
    if (!obj || !obj.ts || Date.now() - obj.ts > 60 * 60 * 1000) return null;
    return obj.data;
  } catch {
    return null;
  }
}
function writeCachedWeather(data) {
  try {
    localStorage.setItem("weather_cache", JSON.stringify({
      ts: Date.now(),
      data
    }));
  } catch {}
}
function useWeather() {
  var [w, setW] = React.useState(readCachedWeather);
  React.useEffect(() => {
    if (w) return;
    var lat = FESTIVAL_LAT,
      lng = FESTIVAL_LNG;
    var url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,wind_speed_10m,weather_code,is_day&temperature_unit=fahrenheit&wind_speed_unit=mph`;
    var cancelled = false;
    fetch(url).then(r => r.ok ? r.json() : null).then(j => {
      if (cancelled || !j?.current) return;
      var data = {
        tempF: Math.round(j.current.temperature_2m),
        windMph: Math.round(j.current.wind_speed_10m),
        code: j.current.weather_code,
        isDay: !!j.current.is_day
      };
      writeCachedWeather(data);
      setW(data);
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [w]);
  return w;
}
function WeatherStrip() {
  var w = useWeather();
  if (!w) return null;
  var label = WMO_LABELS[w.code] || "Conditions";
  var emoji = _weatherEmoji(w.code, !w.isDay);
  var isAlert = w.code >= 95 || w.windMph >= 25 || w.code >= 61 && w.code <= 82;
  return React.createElement("div", {
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "5px 11px",
      marginTop: 6,
      borderRadius: 999,
      background: isAlert ? "rgba(var(--signal-rgb),0.10)" : "var(--paper-2)",
      border: `1px solid ${isAlert ? "rgba(var(--signal-rgb),0.45)" : "var(--line)"}`
    }
  }, React.createElement("span", {
    style: {
      fontSize: 14,
      lineHeight: 1,
      flexShrink: 0
    }
  }, emoji), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      flexShrink: 0,
      color: isAlert ? "var(--ember-ink)" : "var(--muted)"
    }
  }, (FESTIVAL_CONFIG.locationShort || FESTIVAL_CONFIG.brand || "").toUpperCase()), React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      fontSize: 13,
      fontWeight: 500,
      color: "var(--ink)",
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, w.tempF, "°F · ", label), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 0.8,
      fontWeight: 600,
      color: "var(--muted)",
      flexShrink: 0
    }
  }, w.windMph, " MPH"));
}
function SunriseStrip({
  avatar,
  onSelect
}) {
  var sun = NOW.night != null ? FESTIVAL_CONFIG.sunTimes?.[NOW.night] : null;
  if (!sun) return null;
  var nowMin = toNightMin(NOW.time);
  var riseMin = toNightMin(sun.rise);
  var minsUntil = riseMin - nowMin;
  if (minsUntil > 90 || minsUntil < -30) return null;
  var kin = STAGES.find(s => s.id === "kinetic");
  if (!kin) return null;
  var dist = Math.hypot(kin.x - avatar.x, kin.y - avatar.y);
  var walk = computeWalkRange(avatar, kin, dist, NOW.time);
  var walkLabel = walkMinsLabel(walk);
  var isUp = minsUntil <= 0;
  return React.createElement("button", {
    onClick: () => onSelect(kin.id),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "5px 11px",
      marginTop: 6,
      background: "linear-gradient(90deg, var(--signal) 0%, var(--signal) 60%, var(--signal) 100%)",
      color: "var(--on-signal)",
      border: "none",
      borderRadius: 999,
      cursor: "pointer",
      textAlign: "left",
      boxShadow: "0 3px 10px rgba(var(--signal-rgb),0.30)"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 14,
      lineHeight: 1,
      flexShrink: 0
    }
  }, "🌅"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 800,
      opacity: 0.92,
      flexShrink: 0
    }
  }, "SUNRISE"), React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0,
      fontSize: 13,
      fontWeight: 500,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, isUp ? "Sun's up — head to the lotus" : "Hold the line"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1,
      fontWeight: 800,
      flexShrink: 0
    }
  }, isUp ? "NOW" : `${minsUntil}M`, walkLabel ? ` \u00b7 ${walkLabel}M` : ""));
}
function NextSetStrip({
  savedIds,
  avatar,
  onSelect
}) {
  var next = findNextSavedSet(savedIds);
  if (!next) return null;
  var stage = STAGES.find(s => s.id === next.artist.stage);
  if (!stage) return null;
  var dist = Math.hypot(stage.x - avatar.x, stage.y - avatar.y);
  var walk = computeWalkRange(avatar, stage, dist, NOW.time);
  var walkLabel = walkMinsLabel(walk);
  var headline = next.isLive ? `LIVE · ${next.minsLeft}M` : next.minsUntil < 60 ? `IN ${next.minsUntil}M` : `IN ${Math.floor(next.minsUntil / 60)}H ${next.minsUntil % 60}M`;
  var willBeLate = walkLabel != null && !next.isLive && walk.hi >= next.minsUntil && next.minsUntil > 0;
  return React.createElement("button", {
    onClick: () => onSelect(stage.id),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 9,
      padding: "6px 10px",
      marginTop: 6,
      background: next.isLive ? "var(--ember)" : "var(--ink)",
      color: next.isLive ? "var(--ink)" : "var(--paper)",
      border: "none",
      borderRadius: 12,
      cursor: "pointer",
      textAlign: "left",
      boxShadow: next.isLive ? "0 3px 10px rgba(var(--signal-rgb),0.30)" : "0 2px 6px rgba(var(--shade-rgb),0.15)"
    }
  }, React.createElement("div", {
    style: {
      width: 5,
      alignSelf: "stretch",
      borderRadius: 3,
      background: stage.color
    }
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 8,
      letterSpacing: 1.3,
      fontWeight: 700,
      opacity: 0.7,
      lineHeight: 1.1
    }
  }, next.isLive ? "★ NEXT — LIVE" : "★ NEXT"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 14,
      lineHeight: 1.15,
      letterSpacing: -0.2,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, next.artist.name, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 0.8,
      opacity: 0.6,
      marginLeft: 6
    }
  }, stage.short, " · ", fmt12(next.artist.start)))), React.createElement("div", {
    style: {
      textAlign: "right",
      flexShrink: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.1,
      fontWeight: 800,
      lineHeight: 1.1
    }
  }, headline), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 0.9,
      fontWeight: 600,
      opacity: willBeLate ? 1 : 0.7,
      color: willBeLate ? "var(--signal-ink)" : "inherit",
      marginTop: 1
    }
  }, walkLabel ? `${walkLabel}M` : "\u2014", willBeLate ? " \u26a0" : "")));
}
function MapScreen({
  state,
  setState
}) {
  var [selectedStage, setSelectedStage] = React.useState(state.focusStage || null);
  var [gpsLive, setGpsLive] = React.useState(true);
  var [demoAvatar, setDemoAvatar] = React.useState(AVATAR_START);
  var [friends, setFriends] = React.useState(FRIENDS);
  var [peek, setPeek] = React.useState(false);
  var [meetMode, setMeetMode] = React.useState(false);
  var [meetTarget, setMeetTarget] = React.useState(null);
  var [meetGroup, setMeetGroup] = React.useState([]);
  var [rallySent, setRallySent] = React.useState(false);
  var [incomingRally, setIncomingRally] = React.useState(null);
  var rallyStage = incomingRally ? (STAGES || []).find(s => s.id === incomingRally.stageId) || null : null;
  var dismissedRallyRef = React.useRef(new Set());
  var [clusterDismissed, setClusterDismissed] = React.useState(null);
  var clearMeet = () => {
    setMeetMode(false);
    setMeetTarget(null);
    setMeetGroup([]);
    setRallySent(false);
    sbClearRally();
  };
  var [savedStages, setSavedStages] = React.useState(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("plursky_saved_stages_v1") || "[]"));
    } catch {
      return new Set();
    }
  });
  var toggleSavedStage = React.useCallback(id => {
    setSavedStages(prev => {
      var next = new Set(prev);
      if (next.has(id)) next.delete(id);else next.add(id);
      try {
        localStorage.setItem("plursky_saved_stages_v1", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  }, []);
  var [navigating, setNavigating] = React.useState(false);
  React.useEffect(() => {
    setNavigating(false);
  }, [selectedStage]);
  var goToStage = React.useCallback(st => {
    if (!st) return;
    setNavigating(true);
  }, []);
  var [search, setSearch] = React.useState("");
  var [searchSheetExpanded, setSearchSheetExpanded] = React.useState(false);
  var [heading, setHeading] = React.useState(0);
  var [chatFriend, setChatFriend] = React.useState(null);
  var [rideshareOpen, setRideshareOpen] = React.useState(false);
  var [showLabels, setShowLabels] = React.useState(false);
  var [showHeat, setShowHeat] = React.useState(false);
  var [amenityKey, setAmenityKey] = React.useState(false);
  var [amenityFilter, setAmenityFilter] = React.useState(null);
  var [mapCat, setMapCat] = React.useState("stages");
  var REAL_MAP_ONLY = FESTIVAL_CONFIG.mapMode === "real";
  var [useRealMap, setUseRealMap] = React.useState(() => {
    if (REAL_MAP_ONLY) return true;
    try {
      if (sessionStorage.getItem("plursky_realmap_failed") === "1") return false;
      return localStorage.getItem("plursky_use_realmap") !== "0";
    } catch {
      return true;
    }
  });
  var [showMyPins, setShowMyPins] = React.useState(() => {
    try {
      return localStorage.getItem("plursky_map_mypins") !== "0";
    } catch {
      return true;
    }
  });
  var [myMoments, setMyMoments] = React.useState(_mapMyMoments);
  React.useEffect(() => {
    var on = () => setMyMoments(_mapMyMoments());
    window.addEventListener("plursky-moments-change", on);
    return () => window.removeEventListener("plursky-moments-change", on);
  }, []);
  var photoPins = React.useMemo(() => useRealMap && showMyPins ? _momentPinsFor(myMoments, FESTIVAL_CONFIG.id) : _NO_PINS, [useRealMap, showMyPins, myMoments]);
  var [pinView, setPinView] = React.useState(null);
  var openPinned = React.useCallback(ids => {
    var want = new Set(ids || []);
    var items = myMoments.filter(m => want.has(m.id)).sort((a, b) => String(a.takenAt || "").localeCompare(String(b.takenAt || "")) || (a.createdAt || 0) - (b.createdAt || 0));
    if (items.length) setPinView({
      moments: items,
      index: 0
    });
  }, [myMoments]);
  var setMeet = t => setMeetTarget(_meetTargetFor(t, useRealMap));
  React.useEffect(() => {
    setMeetTarget(t => _meetTargetFor(t, useRealMap));
  }, [useRealMap]);
  var meetPin = meetTarget && !meetTarget.textOnly ? meetTarget : null;
  var canRouteToStage = !useRealMap || REAL_MAP_PLACES_CHECKED;
  var artOnScreen = useRealMap ? POSTER_TIER !== "none" : !!FESTIVAL_CONFIG.mapImage;
  var artYear = artOnScreen && _mapArtIsOtherEdition(FESTIVAL_CONFIG) ? `${FESTIVAL_CONFIG.mapArtYear} MAP · ` : "";
  var mapPostureLabel = artYear + (REAL_MAP_ONLY || useRealMap && !REAL_MAP_PLACES_CHECKED ? useRealMap && POSTER_TIER === "fitted" ? ART_GEOREF && ART_GEOREF.approximate ? "APPROX MAP · NO STAGE PINS" : "OFFICIAL MAP · NO STAGE PINS" : useRealMap && POSTER_TIER === "unchecked" ? "NOT TO SCALE · NO STAGE PINS" : "VENUE MAP · NO STAGE PINS" : FESTIVAL_CONFIG.mapImage && (FESTIVAL_CONFIG.gpsAnchors || []).length >= 3 ? "OFFICIAL MAP" : "LAYOUT ONLY");
  var mapAmenities = useRealMap ? REAL_MAP_AMENITIES : typeof AMENITIES !== "undefined" ? AMENITIES : [];
  var [realMapNote, setRealMapNote] = React.useState(null);
  var _disableRealMap = why => {
    if (REAL_MAP_ONLY) return;
    try {
      sessionStorage.setItem("plursky_realmap_failed", "1");
    } catch {}
    setUseRealMap(false);
    var offline = typeof navigator !== "undefined" && navigator.onLine === false || why === "No network connection";
    setRealMapNote((offline ? "Offline" : why || "Real map unavailable") + " — festival map shown");
    setTimeout(() => setRealMapNote(null), 7000);
  };
  var [mapZoom, setMapZoom] = React.useState(1);
  var [mapPan, setMapPan] = React.useState({
    x: 0,
    y: 0
  });
  var MAP_ZOOM_MIN = 0.7,
    MAP_ZOOM_MAX = 3.5;
  var realMapCtl = React.useRef(null);
  var [realView, setRealView] = React.useState({
    atMin: false,
    atMax: false,
    atHome: true
  });
  var zoomIn = () => useRealMap ? realMapCtl.current?.zoomIn() : setMapZoom(z => Math.min(MAP_ZOOM_MAX, +(z * 1.4).toFixed(3)));
  var zoomOut = () => useRealMap ? realMapCtl.current?.zoomOut() : setMapZoom(z => Math.max(MAP_ZOOM_MIN, +(z / 1.4).toFixed(3)));
  var zoomReset = () => {
    if (useRealMap) {
      realMapCtl.current?.reset();
      return;
    }
    setMapZoom(1);
    setMapPan({
      x: 0,
      y: 0
    });
  };
  var zoomInOff = useRealMap ? realView.atMax : mapZoom >= MAP_ZOOM_MAX;
  var zoomOutOff = useRealMap ? realView.atMin : mapZoom <= MAP_ZOOM_MIN;
  var zoomMoved = useRealMap ? !realView.atHome : mapZoom !== 1 || mapPan.x !== 0 || mapPan.y !== 0;
  var [mapBox, setMapBox] = React.useState(null);
  var [iAmAtOpen, setIAmAtOpen] = React.useState(false);
  var [shareOpen, setShareOpen] = React.useState(false);
  var [meetupsOpen, setMeetupsOpen] = React.useState(false);
  var [meetups, setMeetups] = React.useState(() => upcomingMeetups());
  React.useEffect(() => {
    var id = setInterval(() => setMeetups(upcomingMeetups()), 30000);
    return () => clearInterval(id);
  }, []);
  React.useEffect(() => {
    if (!meetupsOpen) setMeetups(upcomingMeetups());
  }, [meetupsOpen]);
  var [menuOpen, setMenuOpen] = React.useState(false);
  var [packsOpen, setPacksOpen] = React.useState(false);
  React.useEffect(() => {
    _refreshPacksInBackground().catch(() => {});
  }, []);
  var [moreOpen, setMoreOpen] = React.useState(false);
  var [surveyOpen, setSurveyOpen] = React.useState(false);
  var surveyOn = React.useMemo(() => typeof surveyEnabled === "function" && surveyEnabled(), []);
  var [myStatusStage, setMyStatusStage] = React.useState(() => getMyStatus()?.stage || null);
  var [shareState, setShareState] = React.useState(() => {
    try {
      var s = JSON.parse(localStorage.getItem("plursky_share_state") || "null");
      if (s && s.expiresAt && s.expiresAt <= Date.now()) return null;
      return _migrateShareState(s);
    } catch {
      return null;
    }
  });
  var isSharing = !!shareState?.active && (!shareState?.expiresAt || shareState.expiresAt > Date.now());
  var [crewSnap, setCrewSnap] = React.useState(() => sbGetPresSnap());
  var crewName = React.useMemo(() => {
    return plurskyLocalName();
  }, []);
  var [notifyEnabled, setNotifyEnabled] = React.useState(readNotifyEnabled);
  useSavedSetReminders(state.saved, notifyEnabled);
  var [compass, setCompass] = React.useState(false);
  var [compassHeading, setCompassHeading] = React.useState(0);
  var [compassStatus, setCompassStatus] = React.useState("off");
  React.useEffect(() => {
    if (compassStatus === "denied") window.plurskyToast?.("Compass access is off. Allow motion access to turn the map with you.", {
      error: true
    });
    if (compassStatus === "unavailable") window.plurskyToast?.("This device has no compass.");
    if (compassStatus !== "locating") return;
    var t = setTimeout(() => {
      setCompass(false);
      setCompassStatus("unavailable");
    }, 4000);
    return () => clearTimeout(t);
  }, [compassStatus]);
  useEscapeToClose(() => {
    if (moreOpen) setMoreOpen(false);else if (menuOpen) setMenuOpen(false);else if (meetMode) clearMeet();
  }, !!(moreOpen || menuOpen || meetMode));
  var enableCompass = React.useCallback(async () => {
    if (typeof DeviceOrientationEvent === "undefined") {
      setCompassStatus("unavailable");
      return;
    }
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      try {
        var result = await DeviceOrientationEvent.requestPermission();
        if (result !== "granted") {
          setCompassStatus("denied");
          return;
        }
      } catch {
        setCompassStatus("denied");
        return;
      }
    }
    setCompassStatus("locating");
    setCompass(true);
  }, []);
  var _compassRef = React.useRef({
    smoothed: 0,
    absEverSeen: false
  });
  React.useEffect(() => {
    if (!compass) return;
    var ref = _compassRef.current;
    ref.absEverSeen = false;
    var handler = e => {
      var h = null;
      if (e.webkitCompassHeading != null) {
        h = e.webkitCompassHeading;
      } else if (e.absolute && e.alpha != null) {
        h = (360 - e.alpha) % 360;
        ref.absEverSeen = true;
      } else if (e.alpha != null && !ref.absEverSeen) {
        h = (360 - e.alpha) % 360;
      }
      if (h != null) {
        var delta = h - ref.smoothed;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        ref.smoothed = (ref.smoothed + delta * 0.18 + 360) % 360;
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
  var {
    pos: _gpsRaw,
    status: _gpsStatus,
    live: _gpsFresh
  } = useGeolocation(gpsLive);
  var gpsPos = _gpsFresh ? _gpsRaw : null;
  var gpsStatus = _gpsStatus === "live" && !_gpsFresh ? "stale" : _gpsStatus;
  var liveAvatar = React.useMemo(() => {
    if (!gpsPos) return null;
    var mi = distMiles(gpsPos.lat, gpsPos.lng, FESTIVAL_LAT, FESTIVAL_LNG);
    if (mi > ON_SITE_RADIUS_MI) return {
      offSite: true,
      mi
    };
    var {
      x,
      y
    } = gpsToMap(gpsPos.lat, gpsPos.lng);
    return {
      onSite: true,
      x: Math.max(2, Math.min(98, x)),
      y: Math.max(2, Math.min(98, y)),
      accuracy: gpsPos.accuracy,
      gps: {
        lat: gpsPos.lat,
        lng: gpsPos.lng,
        accuracy: gpsPos.accuracy ?? null,
        ts: gpsPos.ts ?? Date.now()
      }
    };
  }, [gpsPos]);
  var isLiveOnSite = !!liveAvatar?.onSite;
  var useDemo = !isLiveOnSite;
  var avatar = isLiveOnSite ? {
    x: liveAvatar.x,
    y: liveAvatar.y,
    live: true,
    gps: liveAvatar.gps
  } : demoAvatar;
  var fixUnplaced = _liveFixUnplaced(isLiveOnSite, !!MAP_AFFINE, useRealMap);
  var {
    active: bsActive
  } = useBatterySaver();
  var reduceMotion = React.useMemo(() => {
    try {
      return !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  }, []);
  React.useEffect(() => {
    if (!useDemo) return;
    var id = setInterval(() => {
      var goal = meetMode && meetPin ? meetPin : selectedStage ? STAGES.find(s => s.id === selectedStage) : null;
      setDemoAvatar(a => {
        if (goal) {
          var _dx = goal.x - a.x,
            _dy = goal.y - a.y;
          var d = Math.hypot(_dx, _dy);
          setHeading(Math.atan2(_dy, _dx));
          if (d < 1.2) return a;
          return {
            x: a.x + _dx / d * 0.35,
            y: a.y + _dy / d * 0.35
          };
        }
        if (reduceMotion) return a;
        return {
          x: Math.max(12, Math.min(88, a.x + (Math.random() - 0.5) * 0.2)),
          y: Math.max(12, Math.min(88, a.y + (Math.random() - 0.5) * 0.2))
        };
      });
      setFriends(prev => prev.map(f => {
        if (meetMode && meetPin && meetGroup.includes(f.id)) {
          var _dx2 = meetPin.x - f.x,
            _dy2 = meetPin.y - f.y;
          var d = Math.hypot(_dx2, _dy2);
          if (d < 1.2) return f;
          return {
            ...f,
            x: f.x + _dx2 / d * 0.32,
            y: f.y + _dy2 / d * 0.32
          };
        }
        if (reduceMotion) return f;
        return {
          ...f,
          x: Math.max(12, Math.min(88, f.x + (Math.random() - 0.5) * 0.25)),
          y: Math.max(12, Math.min(88, f.y + (Math.random() - 0.5) * 0.25))
        };
      }));
    }, bsActive ? 2400 : 600);
    return () => clearInterval(id);
  }, [useDemo, selectedStage, meetMode, meetPin, meetGroup, bsActive, reduceMotion]);
  React.useEffect(() => {
    if (!isLiveOnSite) return;
    var goal = meetMode && meetPin ? meetPin : selectedStage ? STAGES.find(s => s.id === selectedStage) : null;
    if (!goal) return;
    setHeading(Math.atan2(goal.y - avatar.y, goal.x - avatar.x));
  }, [isLiveOnSite, avatar.x, avatar.y, selectedStage, meetMode, meetPin]);
  React.useEffect(() => sbOnPresenceChange(s => setCrewSnap({
    ...s
  })), []);
  React.useEffect(() => sbOnRally(r => {
    if (r && dismissedRallyRef.current.has(r.rallyId)) return;
    setIncomingRally(r || null);
  }), []);
  var myPresId = sbGetMyPresId();
  var crewFriends = React.useMemo(() => {
    return Object.entries(crewSnap).filter(([id]) => id !== myPresId).map(([id, e]) => {
      var st = e.stageId ? STAGES.find(s => s.id === e.stageId) : null;
      if (!st) return null;
      return {
        id,
        dm: e.dm,
        name: e.name || "?",
        color: e.color || "var(--text-2)",
        x: st.x,
        y: st.y,
        gps: null,
        stageId: e.stageId,
        ts: e.ts
      };
    }).filter(Boolean);
  }, [crewSnap, myPresId]);
  var openCrewChat = f => setChatFriend({
    id: f.id,
    presId: f.id,
    dm: f.dm,
    name: f.name,
    avatarTone: f.color,
    x: f.x,
    y: f.y,
    stageId: f.stageId,
    ts: f.ts
  });
  var crewCluster = React.useMemo(() => {
    if (!crewFriends.length) return null;
    var byStage = {};
    for (var f of crewFriends) {
      var sid = f.stageId;
      if (!sid) continue;
      (byStage[sid] = byStage[sid] || []).push(f);
    }
    var best = null;
    var _loop3 = function (_sid) {
      if (arr.length >= 2 && (!best || arr.length > best.members.length)) {
        var st = STAGES.find(s => s.id === _sid);
        if (st) best = {
          stage: st,
          members: arr
        };
      }
    };
    for (var [_sid, arr] of Object.entries(byStage)) {
      _loop3(_sid);
    }
    return best;
  }, [crewFriends]);
  var clusterSig = crewCluster ? `${crewCluster.stage.id}:${crewCluster.members.length}` : null;
  var crewBanner = !!(rallyStage || meetMode || crewCluster && clusterSig !== clusterDismissed);
  React.useEffect(() => {
    try {
      if (shareState) localStorage.setItem("plursky_share_state", JSON.stringify(shareState));else localStorage.removeItem("plursky_share_state");
    } catch {}
  }, [shareState]);
  React.useEffect(() => {
    if (!isSharing) {
      sbPresenceLeave();
      return;
    }
    sbPresenceJoin({
      name: crewName || "Anon",
      stageId: myStatusStage || null
    });
    return () => {};
  }, [isSharing]);
  React.useEffect(() => {
    if (!isSharing) return;
    sbPresenceUpdate({
      stageId: myStatusStage || null
    });
  }, [isSharing, myStatusStage]);
  React.useEffect(() => {
    if (!shareState?.active || !shareState.expiresAt) return;
    var remaining = shareState.expiresAt - Date.now();
    if (remaining <= 0) {
      setShareState(null);
      return;
    }
    var id = setTimeout(() => setShareState(null), Math.min(remaining, 2147483000));
    return () => clearTimeout(id);
  }, [shareState?.active, shareState?.expiresAt]);
  var stage = selectedStage ? STAGES.find(s => s.id === selectedStage) : null;
  var nowAtStage = React.useMemo(() => {
    if (!stage) return null;
    return activeLineup().find(a => a.stage === stage.id && isSetLive(a)) || null;
  }, [stage && stage.id, NOW.night, NOW.time]);
  var dx = stage ? stage.x - avatar.x : 0;
  var dy = stage ? stage.y - avatar.y : 0;
  var dist = Math.sqrt(dx * dx + dy * dy);
  var walk = computeWalkRange(avatar, stage, dist, NOW.time);
  var searchQuery = search.trim().toLowerCase();
  var stageMatches = React.useMemo(() => {
    if (!searchQuery) return [];
    return STAGES.map(s => ({
      s,
      score: billedNameRank(s.name, searchQuery)
    })).filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => x.s);
  }, [searchQuery]);
  var artistMatches = React.useMemo(() => {
    if (!searchQuery) return [];
    return ARTISTS.map(a => ({
      a,
      score: billedNameRank(a.name, searchQuery)
    })).filter(x => x.score > 0).sort((x, y) => y.score - x.score || (y.a.tier || 0) - (x.a.tier || 0)).slice(0, 16).map(x => x.a);
  }, [searchQuery]);
  var handleMapClick = e => {
    if (!meetMode) return;
    var svg = e.currentTarget;
    var rect = svg.getBoundingClientRect();
    var x = (e.clientX - rect.left) / rect.width * 100;
    var y = (e.clientY - rect.top) / rect.height * 100;
    var names = meetGroup.map(id => friends.find(f => f.id === id)?.name).filter(Boolean);
    setMeetTarget({
      x,
      y,
      label: names.length ? `Meet ${names.join(" + ")}` : "Meet here"
    });
  };
  var toggleGroupMember = friendId => {
    var newGroup = meetGroup.includes(friendId) ? meetGroup.filter(id => id !== friendId) : [...meetGroup, friendId];
    setMeetGroup(newGroup);
    if (newGroup.length === 0) {
      setMeetTarget(null);
      return;
    }
    var selected = newGroup.map(id => friends.find(f => f.id === id)).filter(Boolean);
    var allX = [avatar.x, ...selected.map(f => f.x)];
    var allY = [avatar.y, ...selected.map(f => f.y)];
    var cx = allX.reduce((s, v) => s + v, 0) / allX.length;
    var cy = allY.reduce((s, v) => s + v, 0) / allY.length;
    setMeet({
      x: cx,
      y: cy,
      label: `Meet ${selected.map(f => f.name).join(" + ")}`
    });
  };
  var gpsLabel = !gpsLive ? "OFF" : gpsStatus === "live" ? fixUnplaced ? "ON SITE" : isLiveOnSite ? "LIVE" : "OFF-SITE" : gpsStatus === "locating" ? "FINDING…" : gpsStatus === "stale" ? "NO FIX" : gpsStatus === "denied" ? "OFF" : gpsStatus === "unavailable" ? "N/A" : "DEMO";
  var gpsActive = gpsLive && (gpsStatus === "live" || gpsStatus === "locating");
  var awayLabel = gpsLive && gpsStatus === "live" && liveAvatar?.offSite ? liveAvatar.mi >= 1 ? `${Math.round(liveAvatar.mi).toLocaleString("en-US")} mi away` : "Outside the venue" : null;
  var demoDotShown = !!awayLabel && (!useRealMap || !!_realMapTarget(avatar));
  var gpsLit = gpsActive && !awayLabel;
  var mapCachedOffline = useMapCachedOffline(FESTIVAL_CONFIG);
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)",
    ink: "var(--ink)"
  }, React.createElement("div", {
    "data-map-header": true,
    style: {
      flexShrink: 0,
      padding: "8px 16px 10px 20px",
      display: "flex",
      alignItems: "center",
      flexWrap: "wrap",
      columnGap: 10,
      rowGap: 2,
      background: "var(--paper)"
    }
  }, state._navStack?.length > 0 && React.createElement("button", {
    onClick: () => window._popNav?.(),
    "aria-label": "Back",
    style: {
      ...fieldIconBtn,
      marginLeft: -12
    }
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M15 6 L9 12 L15 18"
  }))), React.createElement("h1", {
    className: "duo-title",
    style: {
      margin: 0,
      flex: "1 0 auto"
    }
  }, "Map"), React.createElement("span", {
    "data-map-posture": true,
    className: "duo-code",
    style: {
      whiteSpace: "normal",
      maxWidth: "100%",
      boxSizing: "border-box"
    }
  }, mapPostureLabel), (() => {
    var has = t => mapAmenities.some(a => a.type === t);
    var cats = [["stages", "Stages"], ...(has("water") ? [["water", "Water"]] : []), ...(has("med") ? [["med", "Medical"]] : []), ["crew", "Crew"]];
    var cat = cats.some(([id]) => id === mapCat) ? mapCat : "stages";
    return React.createElement("div", {
      "data-map-chips": true,
      role: "radiogroup",
      "aria-label": "Show on the map",
      style: {
        flexBasis: "100%",
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        paddingTop: 8
      }
    }, cats.map(([id, label]) => React.createElement("button", {
      key: id,
      role: "radio",
      "aria-checked": cat === id,
      "data-map-cat": id,
      className: "duo-chip",
      onClick: () => {
        try {
          window.plurskyHaptic?.("LIGHT");
        } catch {}
        setMapCat(id);
      }
    }, React.createElement("span", null, label))), cat === "crew" && React.createElement("div", {
      "data-map-crew-line": true,
      style: {
        flexBasis: "100%",
        display: "flex",
        alignItems: "center",
        gap: 10,
        font: "400 13px/1.385 var(--f-ui)",
        color: "var(--ink-2)"
      }
    }, React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, crewFriends.length ? `${crewFriends.length} in your crew on the map` : "No one in your crew is sharing a stage"), React.createElement("button", {
      className: "duo-chip",
      onClick: () => setShareOpen(true)
    }, React.createElement("span", null, "Share with crew"))), cat === "crew" && crewFriends.length > 0 && React.createElement(CrewRadar, {
      crewFriends: crewFriends
    }));
  })(), realMapNote && React.createElement("div", {
    "data-map-fallback-note": true,
    role: "status",
    style: {
      flexBasis: "100%",
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, realMapNote), gpsLive && gpsStatus === "denied" && React.createElement("div", {
    "data-map-gps-denied": true,
    style: {
      flexBasis: "100%",
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, "Location off · allow it to see yourself on the map")), React.createElement("div", {
    ref: setMapBox,
    style: {
      flex: 1,
      position: "relative",
      overflow: "hidden",
      background: "var(--paper-2)"
    }
  }, React.createElement("div", {
    style: {
      position: "absolute",
      top: crewBanner ? "calc(64px + env(safe-area-inset-top, 0px))" : 12,
      right: 10,
      zIndex: 4,
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-end",
      gap: 6
    }
  }, React.createElement("button", {
    "data-map-locate": gpsLive ? "on" : "off",
    onClick: () => setGpsLive(g => !g),
    "aria-label": "Show me on the map",
    "aria-pressed": gpsActive,
    style: {
      alignSelf: "flex-end",
      minWidth: 46,
      minHeight: 44,
      padding: gpsLive ? "6px 8px" : "7px 12px 7px 10px",
      borderRadius: "var(--rad-sm)",
      background: gpsLit ? "var(--acc)" : "rgba(var(--glass),0.92)",
      color: gpsLit ? "var(--on-acc)" : "var(--ink)",
      border: gpsLit ? "none" : "1px solid var(--line-2)",
      backdropFilter: "blur(10px)",
      WebkitBackdropFilter: "blur(10px)",
      cursor: "pointer",
      display: "flex",
      flexDirection: gpsLive && !awayLabel ? "column" : "row",
      alignItems: "center",
      gap: gpsLive && !awayLabel ? 2 : 8,
      textAlign: "left",
      boxShadow: "0 4px 12px rgba(var(--shade-rgb),0.10)"
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    style: {
      flexShrink: 0
    }
  }, React.createElement("path", {
    d: "M12 2 L12 5 M12 19 L12 22 M2 12 L5 12 M19 12 L22 12"
  }), React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "6"
  }), gpsLit && React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "2.5",
    fill: "currentColor",
    stroke: "none"
  })), awayLabel ? React.createElement("span", {
    "data-map-away": true,
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 2
    }
  }, React.createElement("span", {
    style: {
      font: "600 13px/1.2 var(--f-ui)",
      whiteSpace: "nowrap"
    }
  }, awayLabel), demoDotShown && React.createElement("span", {
    style: {
      font: "400 11px/1.2 var(--f-ui)",
      color: "var(--ink-2)",
      whiteSpace: "nowrap"
    }
  }, "Sample dot shown")) : gpsLive ? React.createElement("span", {
    style: {
      font: "500 11px/1 var(--f-data)",
      letterSpacing: "-0.01em"
    }
  }, gpsLabel) : React.createElement("span", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 2
    }
  }, React.createElement("span", {
    style: {
      font: "500 13px/1.2 var(--f-ui)",
      whiteSpace: "nowrap"
    }
  }, "Show me on the map"), mapCachedOffline && React.createElement("span", {
    "data-map-no-signal": true,
    style: {
      font: "400 11px/1.2 var(--f-ui)",
      color: "var(--ink-2)",
      whiteSpace: "nowrap"
    }
  }, "Works with no signal"))), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      background: "rgba(var(--glass),0.92)",
      border: "1px solid var(--line-2)",
      borderRadius: "var(--rad-sm)",
      overflow: "hidden",
      backdropFilter: "blur(10px)",
      WebkitBackdropFilter: "blur(10px)",
      boxShadow: "0 4px 12px rgba(var(--shade-rgb),0.10)"
    }
  }, React.createElement("button", {
    onClick: () => setMenuOpen(o => !o),
    "aria-label": "Map layers",
    "aria-pressed": menuOpen,
    style: {
      width: 46,
      height: 44,
      padding: 0,
      background: menuOpen ? "var(--acc)" : "transparent",
      color: menuOpen ? "var(--on-acc)" : "var(--ink)",
      border: "none",
      borderBottom: "1px solid var(--line)",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 3 L21 8 L12 13 L3 8 Z"
  }), React.createElement("path", {
    d: "M3 12 L12 17 L21 12"
  }), React.createElement("path", {
    d: "M3 16 L12 21 L21 16"
  }))), React.createElement("button", {
    onClick: zoomIn,
    disabled: zoomInOff,
    "aria-label": "Zoom in",
    style: {
      width: 46,
      height: 44,
      padding: 0,
      background: "transparent",
      border: "none",
      borderBottom: "1px solid var(--line)",
      cursor: zoomInOff ? "default" : "pointer",
      opacity: zoomInOff ? 0.35 : 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontFamily: "var(--f-ui)",
      fontSize: 20,
      fontWeight: 500,
      lineHeight: 1
    }
  }, "+"), React.createElement("button", {
    onClick: zoomOut,
    disabled: zoomOutOff,
    "aria-label": "Zoom out",
    style: {
      width: 46,
      height: 44,
      padding: 0,
      background: "transparent",
      border: "none",
      cursor: zoomOutOff ? "default" : "pointer",
      opacity: zoomOutOff ? 0.35 : 1,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink)",
      fontFamily: "var(--f-ui)",
      fontSize: 22,
      fontWeight: 500,
      lineHeight: 1
    }
  }, "−"), zoomMoved && React.createElement("button", {
    onClick: zoomReset,
    "aria-label": "Reset zoom",
    style: {
      width: 46,
      minHeight: 32,
      padding: 0,
      background: "var(--s3)",
      color: "var(--acc-ink)",
      border: "none",
      borderTop: "1px solid var(--line)",
      cursor: "pointer",
      font: "650 12px/1 var(--f-ui)"
    }
  }, "Reset"))), menuOpen && React.createElement(React.Fragment, null, React.createElement("div", {
    onClick: () => setMenuOpen(false),
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 5
    }
  }), React.createElement("div", {
    role: "group",
    "aria-label": "Map layers",
    style: {
      position: "absolute",
      top: 62,
      right: 64,
      zIndex: 6,
      background: "var(--s1)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: 6,
      minWidth: 232,
      boxShadow: "var(--e2)"
    }
  }, [{
    id: "notify",
    label: "Reminders",
    active: notifyEnabled,
    onToggle: async () => {
      if (typeof Notification === "undefined" || Notification.permission === "denied") {
        window.plurskyToast?.(typeof Notification === "undefined" ? "Set reminders are in Me, under Settings." : "Notifications are blocked. Allow them in your browser’s settings for this site.", {
          duration: 6000,
          actionLabel: "Open Me",
          onAction: () => setState(s => ({
            ...s,
            tab: "me",
            artist: null
          }))
        });
        return;
      }
      if (notifyEnabled) {
        writeNotifyEnabled(false);
        setNotifyEnabled(false);
        return;
      }
      var perm = Notification.permission;
      if (perm === "default") {
        try {
          perm = await Notification.requestPermission();
        } catch {
          perm = "denied";
        }
      }
      if (perm !== "granted") {
        setNotifyEnabled(false);
        return;
      }
      writeNotifyEnabled(true);
      setNotifyEnabled(true);
    }
  }, {
    id: "compass",
    label: "Compass mode",
    active: compass && compassStatus === "live",
    onToggle: () => {
      if (compass) {
        setCompass(false);
        setCompassStatus("off");
      } else enableCompass();
    }
  }, {
    id: "crowd",
    label: "Crowd heatmap",
    active: showHeat,
    onToggle: () => setShowHeat(s => !s)
  }, {
    id: "amenity",
    label: "Amenity key",
    active: amenityKey,
    onToggle: () => {
      setAmenityKey(v => !v);
      setAmenityFilter(null);
    }
  }, {
    id: "labels",
    label: "Landmark labels",
    active: showLabels,
    onToggle: () => setShowLabels(s => !s)
  }, ...(useRealMap ? [{
    id: "mypins",
    label: "My photos & videos",
    active: showMyPins,
    onToggle: () => setShowMyPins(v => {
      try {
        localStorage.setItem("plursky_map_mypins", v ? "0" : "1");
      } catch {}
      return !v;
    })
  }] : []), ...(REAL_MAP_ONLY ? [] : [{
    id: "realmap",
    label: "Real map",
    active: useRealMap,
    onToggle: () => {
      var v = !useRealMap;
      try {
        localStorage.setItem("plursky_use_realmap", v ? "1" : "0");
        if (v) sessionStorage.removeItem("plursky_realmap_failed");
      } catch {}
      setRealMapNote(null);
      setUseRealMap(v);
    }
  }])].map(item => React.createElement("div", {
    key: item.id,
    role: "button",
    "aria-pressed": !!item.active,
    tabIndex: 0,
    onClick: item.onToggle,
    onKeyDown: e => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        item.onToggle();
      }
    },
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      minHeight: 44,
      padding: "0 10px",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer"
    }
  }, React.createElement("span", {
    className: "duo-body-s",
    style: {
      fontSize: 15,
      color: "var(--ink)",
      fontWeight: 500
    }
  }, item.label), React.createElement("span", {
    "aria-hidden": "true",
    style: {
      width: 40,
      height: 24,
      borderRadius: 24,
      background: item.active ? "var(--acc)" : "var(--s3)",
      boxShadow: item.active ? "none" : "inset 0 0 0 1.5px var(--line-2)",
      position: "relative",
      flexShrink: 0,
      transition: "background 0.15s"
    }
  }, React.createElement("span", {
    style: {
      position: "absolute",
      top: 3,
      left: item.active ? 19 : 3,
      width: 18,
      height: 18,
      borderRadius: 18,
      background: item.active ? "var(--on-acc)" : "var(--ink-2)",
      transition: "left 0.18s"
    }
  })))), React.createElement("button", {
    onClick: () => {
      setMenuOpen(false);
      setPacksOpen(true);
    },
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      minHeight: 44,
      padding: "0 10px",
      borderRadius: "var(--rad-sm)",
      cursor: "pointer",
      background: "transparent",
      border: "none",
      borderTop: "1px solid var(--line)",
      marginTop: 4,
      textAlign: "left"
    }
  }, React.createElement("span", {
    className: "duo-body-s",
    style: {
      fontSize: 15,
      color: "var(--ink)",
      fontWeight: 500
    }
  }, "Offline map"), React.createElement("span", {
    className: "duo-body-s",
    style: {
      fontWeight: 650,
      color: "var(--acc-ink)"
    }
  }, _packMirror()[FESTIVAL_CONFIG.id] ? "Saved" : "›")))), packsOpen && React.createElement(OfflinePacksSheet, {
    onClose: () => setPacksOpen(false)
  }), amenityKey && !meetMode && React.createElement("div", {
    role: "group",
    "aria-label": "Amenity key",
    style: {
      position: "absolute",
      left: 10,
      top: isSharing ? 130 : 90,
      zIndex: 6,
      background: "rgba(var(--glass),0.94)",
      border: "none",
      borderRadius: "var(--rad-md)",
      padding: 4,
      minWidth: 140,
      backdropFilter: "blur(10px)",
      WebkitBackdropFilter: "blur(10px)",
      boxShadow: "var(--e2)"
    }
  }, AMENITY_KEY.map(a => {
    var on = amenityFilter === a.type;
    var present = mapAmenities.some(x => x.type === a.type);
    if (!present) return null;
    return React.createElement("div", {
      key: a.type,
      role: "button",
      tabIndex: 0,
      "aria-label": `Show only ${a.label} on the map`,
      "aria-pressed": on,
      onClick: () => setAmenityFilter(f => f === a.type ? null : a.type),
      onKeyDown: e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setAmenityFilter(f => f === a.type ? null : a.type);
        }
      },
      style: {
        display: "flex",
        alignItems: "center",
        gap: 9,
        minHeight: 44,
        padding: "0 10px",
        borderRadius: "var(--rad-sm)",
        cursor: "pointer",
        background: on ? "var(--ink)" : "transparent",
        transition: "background 0.12s"
      }
    }, React.createElement("span", {
      style: {
        width: 13,
        height: 13,
        borderRadius: 13,
        flexShrink: 0,
        background: a.color,
        border: "1.5px solid var(--ink)",
        boxShadow: "0 1px 3px rgba(var(--shade-rgb),0.3)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--f-ui)",
        fontSize: 8,
        fontWeight: 800,
        color: a.ink,
        lineHeight: 1
      }
    }, a.letter), React.createElement("span", {
      className: "duo-body-s",
      style: {
        fontSize: 14,
        flex: 1,
        color: on ? "var(--bg)" : amenityFilter ? "var(--ink-2)" : "var(--ink)"
      }
    }, a.label));
  })), isSharing && React.createElement("button", {
    "data-sharing-pill": true,
    onClick: () => setShareState(null),
    "aria-label": "Stop sharing your stage with your crew",
    style: {
      position: "absolute",
      top: 66,
      left: 10,
      whiteSpace: "nowrap",
      zIndex: 6,
      display: "flex",
      alignItems: "center",
      gap: 7,
      padding: "5px 12px",
      borderRadius: 999,
      cursor: "pointer",
      border: "none",
      background: "rgba(var(--signal-rgb),0.96)",
      color: "var(--ink)",
      boxShadow: "0 2px 10px rgba(var(--shade-rgb),0.35)",
      backdropFilter: "blur(8px)"
    }
  }, React.createElement("span", {
    style: {
      width: 7,
      height: 7,
      borderRadius: 7,
      background: "var(--ink)",
      animation: "pulse 1.6s infinite"
    }
  }), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 800
    }
  }, "SHARING STAGE · TAP TO STOP")), (() => {
    var hasPlaceCard = !!(stage || meetMode && meetTarget);
    var sheetMode = hasPlaceCard ? "place-card" : search.trim().length > 0 ? "full" : searchSheetExpanded ? "half" : "collapsed";
    var isShort = typeof window !== "undefined" && window.innerHeight < 700;
    var sheetMaxH = sheetMode === "full" ? isShort ? "44vh" : "48vh" : sheetMode === "half" ? isShort ? 260 : 320 : 116;
    if (sheetMode === "place-card") return null;
    return React.createElement("div", {
      style: {
        position: "absolute",
        left: 8,
        right: 8,
        bottom: 10,
        zIndex: 5,
        background: "rgba(var(--glass),0.94)",
        backdropFilter: "blur(20px)",
        WebkitBackdropFilter: "blur(20px)",
        border: "1px solid var(--line)",
        borderRadius: "var(--rad-md)",
        boxShadow: "var(--e2)",
        maxHeight: sheetMaxH,
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        transition: "max-height 0.3s var(--ease-smooth)",
        willChange: "max-height"
      }
    }, React.createElement("div", {
      onClick: () => setSearchSheetExpanded(e => !e),
      style: {
        display: "flex",
        justifyContent: "center",
        cursor: "pointer",
        padding: "6px 0 4px",
        flexShrink: 0
      }
    }, React.createElement("div", {
      style: {
        width: 36,
        height: 4,
        borderRadius: 4,
        background: "var(--line-2)"
      }
    })), React.createElement("div", {
      style: {
        padding: "0 8px 6px",
        flexShrink: 0
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 7,
        background: "var(--s2)",
        boxShadow: "var(--e1)",
        borderRadius: "var(--rad-sm)",
        padding: "0 12px",
        minHeight: 44
      }
    }, React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "var(--ink-3)",
      strokeWidth: "2",
      style: {
        flexShrink: 0
      }
    }, React.createElement("circle", {
      cx: "11",
      cy: "11",
      r: "7"
    }), React.createElement("path", {
      d: "M20 20 L16 16"
    })), React.createElement("input", {
      type: "text",
      placeholder: "Search stages or artists…",
      value: search,
      onFocus: () => setSearchSheetExpanded(true),
      onChange: e => setSearch(e.target.value),
      style: {
        flex: 1,
        minWidth: 0,
        background: "transparent",
        border: "none",
        outline: "none",
        color: "var(--ink)",
        font: "400 16px/1.2 var(--f-ui)"
      }
    }), search && React.createElement("button", {
      onClick: () => {
        setSearch("");
      },
      "aria-label": "Clear search",
      style: {
        background: "transparent",
        border: "none",
        color: "var(--muted)",
        cursor: "pointer",
        padding: 0,
        width: 18,
        height: 18,
        borderRadius: 999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 14,
        fontWeight: 700,
        lineHeight: 1,
        flexShrink: 0
      }
    }, "×"))), sheetMode === "collapsed" && React.createElement("div", {
      style: {
        padding: "0 10px 4px",
        display: "flex",
        alignItems: "center",
        gap: 5,
        flexShrink: 0
      }
    }, React.createElement("button", {
      onClick: () => {
        if (meetMode) {
          clearMeet();
        } else {
          setMeetMode(true);
        }
      },
      className: "duo-chip",
      "aria-pressed": meetMode
    }, React.createElement("span", null, React.createElement("svg", {
      "aria-hidden": "true",
      width: "15",
      height: "15",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, meetMode ? React.createElement("path", {
      d: "M6 6 L18 18 M18 6 L6 18"
    }) : React.createElement(React.Fragment, null, React.createElement("circle", {
      cx: "9",
      cy: "8",
      r: "3.2"
    }), React.createElement("circle", {
      cx: "16.5",
      cy: "9.5",
      r: "2.5"
    }), React.createElement("path", {
      d: "M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c2.6-.4 4.9 1.2 5.6 4.2"
    }))), meetMode ? "Cancel" : "Meet up")), useRealMap && !REAL_MAP_STAGES.length && venueDirectionsUrl(FESTIVAL_CONFIG) && React.createElement("a", {
      "data-map-directions": true,
      "aria-label": "Directions to the venue",
      className: "duo-chip",
      href: venueDirectionsUrl(FESTIVAL_CONFIG),
      target: "_blank",
      rel: "noopener noreferrer",
      style: {
        flex: "none",
        textDecoration: "none"
      }
    }, React.createElement("span", null, React.createElement("svg", {
      "aria-hidden": "true",
      width: "14",
      height: "14",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinejoin: "round"
    }, React.createElement("path", {
      d: "M21 3 L3 10.5 L10.5 13.5 L13.5 21 Z"
    })), React.createElement("b", {
      "data-map-directions-word": true,
      style: {
        font: "inherit"
      }
    }, "Directions"))), NOW.night != null && React.createElement(WellnessPill, {
      host: mapBox
    }), React.createElement("div", {
      className: "no-scrollbar",
      style: {
        display: "flex",
        gap: 3,
        flex: 1,
        minWidth: 0,
        overflowX: "auto",
        scrollbarWidth: "none"
      }
    }, friends.map(f => {
      var unread = unreadCount(f.id);
      return React.createElement("button", {
        key: f.id,
        onClick: () => setChatFriend(f),
        "aria-label": `Chat with ${f.name}`,
        style: {
          position: "relative",
          flexShrink: 0,
          width: 36,
          height: 36,
          borderRadius: 36,
          background: f.avatarTone,
          border: "1.5px solid var(--ink)",
          padding: 0,
          cursor: "pointer",
          color: "rgb(var(--shade-rgb))",
          font: "650 14px/1 var(--f-ui)"
        }
      }, (f.name || "?")[0].toUpperCase(), unread > 0 && React.createElement("span", {
        style: {
          position: "absolute",
          top: -3,
          right: -3,
          width: 8,
          height: 8,
          borderRadius: 8,
          background: "var(--ember)",
          border: "1px solid var(--paper)"
        }
      }));
    }), crewFriends.map(f => React.createElement("button", {
      key: f.id,
      onClick: () => openCrewChat(f),
      "aria-label": `Chat with ${f.name}`,
      style: {
        flexShrink: 0,
        width: 36,
        height: 36,
        borderRadius: 36,
        background: `${f.color}44`,
        border: `1.5px solid ${f.color}`,
        padding: 0,
        cursor: "pointer",
        color: "var(--ink)",
        font: "650 14px/1 var(--f-ui)"
      }
    }, (f.name || "?")[0].toUpperCase()))), React.createElement("button", {
      onClick: () => setMoreOpen(o => !o),
      "aria-label": "More options",
      "aria-pressed": moreOpen,
      className: "hit",
      style: {
        background: "var(--paper-2)",
        border: "1px solid var(--line-2)",
        borderRadius: 999,
        width: 40,
        height: 34,
        padding: 0,
        cursor: "pointer",
        flexShrink: 0,
        fontSize: 16,
        fontWeight: 700,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "var(--ink)"
      }
    }, "⋯")), search && React.createElement("div", {
      style: {
        overflowY: "auto",
        padding: "0 8px 10px",
        flex: 1
      }
    }, React.createElement("div", {
      style: {
        background: "var(--paper-2)",
        borderRadius: 10
      }
    }, stageMatches.length > 0 && React.createElement("h3", {
      className: "duo-sect",
      style: {
        padding: "10px 12px 4px"
      }
    }, "Stages"), stageMatches.map(s => React.createElement("button", {
      key: `stage-${s.id}`,
      onClick: () => {
        setSelectedStage(s.id);
        setSearch("");
        setSearchSheetExpanded(false);
      },
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 10,
        padding: "0 12px",
        minHeight: 48,
        background: "transparent",
        border: "none",
        color: "var(--ink)",
        textAlign: "left",
        cursor: "pointer",
        borderRadius: "var(--rad-sm)"
      }
    }, React.createElement("span", {
      style: {
        width: 10,
        height: 10,
        borderRadius: 10,
        background: s.color,
        flexShrink: 0
      }
    }), React.createElement("span", {
      className: "duo-headline",
      style: {
        fontSize: 15,
        flex: 1
      }
    }, s.name), savedStages.has(s.id) && React.createElement("span", {
      "aria-label": "Saved",
      style: {
        color: "var(--acc-ink)",
        fontSize: 13
      }
    }, "♥"))), artistMatches.length > 0 && React.createElement("h3", {
      className: "duo-sect",
      style: {
        padding: "10px 12px 4px"
      }
    }, "Artists"), artistMatches.map(a => {
      var st = STAGES.find(s => s.id === a.stage);
      var isSaved = state.saved.includes(a.id);
      return React.createElement("button", {
        key: `artist-${a.id}`,
        onClick: () => {
          setSelectedStage(a.stage);
          setSearch("");
          setSearchSheetExpanded(false);
        },
        style: {
          width: "100%",
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "6px 12px",
          minHeight: 56,
          background: isSaved ? "var(--acc-08)" : "transparent",
          border: "none",
          color: "var(--ink)",
          textAlign: "left",
          cursor: "pointer",
          borderRadius: "var(--rad-sm)"
        }
      }, React.createElement(DuoAvatar, {
        name: a.name,
        size: 38,
        ring: isSaved ? "on" : ""
      }), React.createElement("span", {
        style: {
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minWidth: 0,
          gap: 1
        }
      }, React.createElement("span", {
        className: "duo-headline duo-name",
        style: {
          fontSize: 15,
          fontWeight: 700
        }
      }, actDisplayName(a.name)), React.createElement("span", {
        className: "duo-body-s duo-ink2",
        style: {
          fontWeight: 400
        }
      }, [st?.name, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start ? fmt12(a.start) : null, FESTIVAL_CONFIG.dayDates?.[a.day]?.name].filter(Boolean).join(" · "))));
    }), stageMatches.length === 0 && artistMatches.length === 0 && React.createElement("div", {
      style: {
        padding: "18px 14px",
        textAlign: "center"
      }
    }, React.createElement("div", {
      className: "duo-headline",
      style: {
        fontSize: 15,
        marginBottom: 4
      }
    }, "No matches for “", search, "”"), React.createElement("div", {
      className: "duo-body-s duo-ink2",
      style: {
        fontWeight: 400
      }
    }, "Try an artist name, a stage, or a genre.")), artistMatches.length > 0 && React.createElement(PhotoCreditLink, null))), !search && sheetMode === "half" && React.createElement(React.Fragment, null, React.createElement("div", {
      style: {
        padding: "0 10px 8px",
        display: "flex",
        flexDirection: "column",
        gap: 8,
        flexShrink: 0
      }
    }, React.createElement(NextSetStrip, {
      savedIds: state.saved,
      avatar: avatar,
      onSelect: id => {
        setSelectedStage(id);
        setPeek(false);
        setSearchSheetExpanded(false);
      }
    }), React.createElement(SunriseStrip, {
      avatar: avatar,
      onSelect: id => {
        setSelectedStage(id);
        setPeek(false);
        setSearchSheetExpanded(false);
      }
    }), React.createElement(WeatherStrip, null)), React.createElement("div", {
      style: {
        padding: "0 10px 6px"
      }
    }, React.createElement("div", {
      className: "no-scrollbar",
      style: {
        display: "flex",
        gap: 6,
        overflowX: "auto",
        scrollbarWidth: "none",
        paddingBottom: 2
      }
    }, [{
      type: "water",
      label: "Water",
      emoji: "💧",
      color: "var(--signal-ink)"
    }, {
      type: "med",
      label: "Medic",
      emoji: "✚",
      color: "var(--alert)"
    }, {
      type: "toilet",
      label: "Toilet",
      emoji: "🚻",
      color: "var(--signal-ink)"
    }, {
      type: "charge",
      label: "Charge",
      emoji: "⚡",
      color: "var(--signal-ink)"
    }, {
      type: "locker",
      label: "Locker",
      emoji: "🔒",
      color: "var(--signal-ink)"
    }].filter(c => mapAmenities.some(a => a.type === c.type)).map(c => React.createElement("button", {
      key: c.type,
      onClick: () => {
        var matches = mapAmenities.filter(a => a.type === c.type);
        if (!matches.length) return;
        var nearest = matches.map(a => ({
          ...a,
          _d: Math.hypot(a.x - avatar.x, a.y - avatar.y)
        })).sort((a, b) => a._d - b._d)[0];
        setMeet({
          x: nearest.x,
          y: nearest.y,
          label: nearest.label,
          isAmenity: true
        });
        setMeetMode(true);
        setSearchSheetExpanded(false);
      },
      className: "mono",
      style: {
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "7px 12px",
        borderRadius: 999,
        background: "var(--paper-2)",
        border: `1px solid ${c.color}55`,
        color: "var(--ink)",
        cursor: "pointer",
        fontSize: 10,
        letterSpacing: 1.1,
        fontWeight: 700,
        whiteSpace: "nowrap"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 13,
        lineHeight: 1
      }
    }, c.emoji), React.createElement("span", null, c.label.toUpperCase()))))), savedStages.size > 0 && React.createElement("div", {
      style: {
        padding: "0 10px 6px"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.4,
        color: "var(--muted)",
        fontWeight: 700,
        padding: "0 2px 5px"
      }
    }, "SAVED SPOTS"), React.createElement("div", {
      className: "no-scrollbar",
      style: {
        display: "flex",
        gap: 6,
        overflowX: "auto",
        scrollbarWidth: "none",
        paddingBottom: 2
      }
    }, STAGES.filter(s => savedStages.has(s.id)).map(s => React.createElement("button", {
      key: `saved-${s.id}`,
      onClick: () => {
        setSelectedStage(s.id);
        setPeek(false);
        setSearchSheetExpanded(false);
      },
      "aria-label": `Open ${s.name}`,
      className: "mono",
      style: {
        flexShrink: 0,
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "7px 12px",
        borderRadius: 999,
        background: "var(--paper-2)",
        border: `1px solid ${s.color}66`,
        color: "var(--ink)",
        cursor: "pointer",
        fontSize: 10,
        letterSpacing: 1.1,
        fontWeight: 700,
        whiteSpace: "nowrap"
      }
    }, React.createElement("span", {
      style: {
        color: "var(--ember-ink)",
        fontSize: 11,
        lineHeight: 1
      }
    }, "♥"), React.createElement("span", null, s.name.toUpperCase()))))), React.createElement("div", {
      style: {
        padding: "4px 8px 8px",
        display: "flex",
        alignItems: "center",
        gap: 6,
        borderTop: "1px solid var(--line)",
        flexShrink: 0
      }
    }, React.createElement("button", {
      onClick: () => {
        if (meetMode) {
          clearMeet();
        } else {
          setMeetMode(true);
        }
      },
      className: "duo-chip",
      "aria-pressed": meetMode
    }, React.createElement("span", null, React.createElement("svg", {
      "aria-hidden": "true",
      width: "15",
      height: "15",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, meetMode ? React.createElement("path", {
      d: "M6 6 L18 18 M18 6 L6 18"
    }) : React.createElement(React.Fragment, null, React.createElement("circle", {
      cx: "9",
      cy: "8",
      r: "3.2"
    }), React.createElement("circle", {
      cx: "16.5",
      cy: "9.5",
      r: "2.5"
    }), React.createElement("path", {
      d: "M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5M14.5 14.3c2.6-.4 4.9 1.2 5.6 4.2"
    }))), meetMode ? "Cancel" : "Meet up")), React.createElement("button", {
      onClick: () => setMoreOpen(o => !o),
      "aria-label": "More options",
      "aria-pressed": moreOpen,
      className: "hit",
      style: {
        background: moreOpen ? "var(--ink)" : "var(--paper-2)",
        color: moreOpen ? "var(--paper)" : "var(--ink)",
        border: moreOpen ? "none" : "1px solid var(--line-2)",
        borderRadius: 999,
        width: 32,
        height: 26,
        padding: 0,
        cursor: "pointer",
        flexShrink: 0,
        fontSize: 16,
        fontWeight: 700,
        display: "flex",
        alignItems: "center",
        justifyContent: "center"
      }
    }, "⋯"), React.createElement("div", {
      className: "no-scrollbar",
      style: {
        display: "flex",
        gap: 5,
        overflowX: "auto",
        flex: 1,
        scrollbarWidth: "none"
      }
    }, friends.map(f => {
      var d = Math.round(Math.sqrt((f.x - avatar.x) ** 2 + (f.y - avatar.y) ** 2) * 1.8);
      var active = meetGroup.includes(f.id);
      return React.createElement("button", {
        key: f.id,
        onClick: () => {
          if (meetMode) {
            toggleGroupMember(f.id);
            return;
          }
          setChatFriend(f);
        },
        style: {
          position: "relative",
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 5,
          padding: "3px 8px 3px 3px",
          borderRadius: 999,
          background: active ? f.color : "var(--paper-2)",
          border: `1px solid ${active ? f.color : "var(--line-2)"}`,
          color: active ? "var(--ink)" : "var(--ink)",
          cursor: "pointer",
          fontFamily: "Geist Mono, monospace",
          fontSize: 9,
          letterSpacing: 0.4,
          fontWeight: 600
        }
      }, React.createElement("span", {
        style: {
          width: 14,
          height: 14,
          borderRadius: 14,
          background: f.avatarTone,
          border: "1.2px solid var(--ink)",
          flexShrink: 0
        }
      }), f.name.toUpperCase(), "·", d, "M", unreadCount(f.id) > 0 && !meetMode && React.createElement("span", {
        style: {
          position: "absolute",
          top: -3,
          right: -3,
          minWidth: 14,
          height: 14,
          padding: "0 4px",
          background: "var(--ember)",
          color: "var(--on-ember)",
          borderRadius: 14,
          fontSize: 8,
          fontWeight: 700,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          border: "1.5px solid var(--paper)"
        }
      }, unreadCount(f.id)));
    }), crewFriends.map(f => {
      var st = STAGES.find(s => s.id === f.stageId);
      var minsAgo = f.ts ? Math.floor((Date.now() - f.ts) / 60000) : null;
      var age = minsAgo == null ? "" : minsAgo < 1 ? " · now" : ` · ${minsAgo}m`;
      return React.createElement("button", {
        key: f.id,
        onClick: () => openCrewChat(f),
        style: {
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          gap: 5,
          minHeight: 36,
          padding: "3px 10px 3px 8px",
          borderRadius: 999,
          background: `${f.color}22`,
          border: `1px solid ${f.color}`,
          fontFamily: "Geist Mono, monospace",
          fontSize: 9,
          letterSpacing: 0.4,
          fontWeight: 600,
          color: "var(--ink)",
          cursor: "pointer"
        }
      }, React.createElement("span", {
        style: {
          width: 7,
          height: 7,
          borderRadius: 7,
          background: f.color,
          animation: "pulse 1.6s infinite",
          flexShrink: 0
        }
      }), f.name.toUpperCase(), React.createElement("span", {
        style: {
          fontSize: 8,
          opacity: 0.7,
          letterSpacing: 0.8,
          color: st?.color
        }
      }, st?.short || "", age));
    })))));
  })(), useRealMap ? React.createElement(RealMap, {
    avatar: avatar,
    stages: REAL_MAP_STAGES,
    officialMap: POSTER_TIER !== "none",
    amenities: REAL_MAP_AMENITIES,
    showAmenities: searchSheetExpanded || amenityKey || mapCat === "water" || mapCat === "med",
    amenityFilter: mapCat === "water" || mapCat === "med" ? mapCat : amenityKey ? amenityFilter : null,
    controlRef: realMapCtl,
    onViewChange: setRealView,
    photoPins: photoPins,
    onPhotoPin: openPinned,
    crewFriends: crewFriends,
    saved: state.saved,
    showHeat: showHeat,
    showLabels: showLabels,
    compass: compass && compassStatus === "live",
    compassHeading: compassHeading,
    selected: selectedStage,
    meetMode: meetMode,
    meetTarget: meetPin,
    onPickStage: id => {
      setSelectedStage(id);
      setPeek(false);
    },
    onMapClick: xy => {
      if (!meetMode) return;
      var names = meetGroup.map(id => friends.find(f => f.id === id)?.name).filter(Boolean);
      setMeet({
        x: xy.x,
        y: xy.y,
        ...(xy.gps ? {
          gps: xy.gps
        } : {}),
        label: names.length ? `Meet ${names.join(" + ")}` : "Meet here"
      });
    },
    onFatal: _disableRealMap
  }) : React.createElement(TopDownMap, {
    avatar: fixUnplaced ? {
      ...avatar,
      unplaced: true
    } : avatar,
    heading: heading,
    friends: friends,
    stages: PLACED_STAGES,
    saved: state.saved,
    showLabels: showLabels,
    showHeat: showHeat,
    showAmenities: searchSheetExpanded || amenityKey || mapCat === "water" || mapCat === "med",
    amenityFilter: mapCat === "water" || mapCat === "med" ? mapCat : amenityKey ? amenityFilter : null,
    compass: compass && compassStatus === "live",
    compassHeading: compassHeading,
    selected: selectedStage,
    meetMode: meetMode,
    meetTarget: meetPin,
    meetGroup: meetGroup,
    crewFriends: crewFriends,
    zoom: mapZoom,
    pan: mapPan,
    zoomMin: MAP_ZOOM_MIN,
    zoomMax: MAP_ZOOM_MAX,
    onZoomChange: setMapZoom,
    onPanChange: setMapPan,
    onPickStage: id => {
      setSelectedStage(id);
      setPeek(false);
    },
    onClick: handleMapClick
  }), stage && peek && React.createElement(GroundPeek, {
    stage: stage,
    onClose: () => setPeek(false)
  }), meetMode && React.createElement("div", {
    style: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      background: meetTarget ? "var(--ember)" : "rgba(var(--shade-rgb),0.92)",
      color: "var(--ink)",
      padding: "10px 14px",
      paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      fontWeight: 700,
      boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.35)",
      zIndex: 8,
      display: "flex",
      alignItems: "center",
      gap: 10,
      animation: "springIn 0.3s ease-out"
    }
  }, React.createElement("span", {
    style: {
      flex: 1,
      display: "flex",
      alignItems: "center",
      gap: 7
    }
  }, meetTarget ? React.createElement(React.Fragment, null, React.createElement("span", {
    style: {
      width: 7,
      height: 7,
      borderRadius: 7,
      background: "var(--ink)",
      animation: "pulse 1.4s infinite"
    }
  }), meetTarget.isAmenity ? `→ ${meetTarget.label.toUpperCase()}` : `${meetTarget.label.toUpperCase()}${meetGroup.length ? ` · YOU + ${meetGroup.length}` : ""}`) : meetGroup.length ? "TAP THE MAP TO DROP A PIN" : "MEET MODE — TAP MAP TO DROP A PIN"), meetPin && isSharing && React.createElement("button", {
    onClick: () => {
      var ok = sbBroadcastRally({
        label: meetTarget.label,
        stageId: meetTarget.stageId || _nearestStageId(meetTarget.x, meetTarget.y)
      });
      if (ok) setRallySent(true);
    },
    disabled: rallySent,
    className: "hit",
    style: {
      background: rallySent ? "rgba(var(--ink-rgb),0.25)" : "var(--ink)",
      color: rallySent ? "var(--ink)" : "var(--ember-ink)",
      border: "none",
      borderRadius: 999,
      padding: "5px 12px",
      cursor: rallySent ? "default" : "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 800
    }
  }, rallySent ? "✓ CREW PINGED" : "📣 RALLY CREW"), React.createElement("button", {
    onClick: clearMeet,
    className: "hit",
    style: {
      background: "transparent",
      border: "1px solid currentColor",
      borderRadius: 999,
      padding: "5px 12px",
      color: "inherit",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "× CANCEL")), incomingRally && rallyStage && React.createElement("div", {
    style: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      zIndex: 9,
      background: "linear-gradient(135deg, var(--signal), var(--ember))",
      color: "var(--on-signal)",
      padding: "10px 14px",
      paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
      boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.4)",
      display: "flex",
      alignItems: "center",
      gap: 10,
      animation: "springIn 0.3s ease-out"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 18
    }
  }, "📣"), React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      display: "block",
      fontSize: 8.5,
      letterSpacing: 1.3,
      fontWeight: 800,
      opacity: 0.85
    }
  }, (incomingRally.fromName || "CREW").toUpperCase(), " WANTS TO MEET"), React.createElement("span", {
    style: {
      display: "block",
      fontSize: 13,
      fontWeight: 700,
      marginTop: 1,
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    }
  }, incomingRally.label, minsAwaySuffix(Math.hypot(rallyStage.x - avatar.x, rallyStage.y - avatar.y), avatar))), React.createElement("button", {
    onClick: () => {
      dismissedRallyRef.current.add(incomingRally.rallyId);
      setMeetMode(true);
      setMeet({
        x: rallyStage.x,
        y: rallyStage.y,
        label: incomingRally.label,
        stageId: rallyStage.id,
        isRally: true
      });
      setIncomingRally(null);
    },
    className: "mono hit",
    style: {
      background: "var(--ink)",
      color: "var(--on-ink-accent)",
      border: "none",
      borderRadius: 999,
      padding: "6px 13px",
      cursor: "pointer",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 800,
      flexShrink: 0
    }
  }, "HEAD OVER"), React.createElement("button", {
    onClick: () => {
      dismissedRallyRef.current.add(incomingRally.rallyId);
      setIncomingRally(null);
    },
    "aria-label": "Dismiss",
    className: "hit",
    style: {
      background: "rgba(var(--shade-rgb),0.2)",
      color: "var(--on-signal)",
      border: "none",
      borderRadius: 999,
      width: 26,
      height: 26,
      cursor: "pointer",
      fontSize: 12,
      flexShrink: 0
    }
  }, "✕")), (() => {
    if (!crewCluster || meetMode || rallyStage) return null;
    var sig = clusterSig;
    if (sig === clusterDismissed) return null;
    var headOver = () => {
      setMeetMode(true);
      setMeet({
        x: crewCluster.stage.x,
        y: crewCluster.stage.y,
        label: crewCluster.stage.name,
        stageId: crewCluster.stage.id
      });
      setClusterDismissed(sig);
    };
    return React.createElement("div", {
      style: {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 8,
        background: "var(--signal)",
        color: "var(--on-signal)",
        padding: "10px 14px",
        paddingTop: "calc(10px + env(safe-area-inset-top, 0px))",
        boxShadow: "0 4px 16px rgba(var(--shade-rgb),0.35)",
        display: "flex",
        alignItems: "center",
        gap: 10,
        animation: "springIn 0.3s ease-out"
      }
    }, React.createElement("span", {
      style: {
        display: "flex",
        flexShrink: 0
      }
    }, crewCluster.members.slice(0, 3).map((m, i) => React.createElement("span", {
      key: m.id,
      style: {
        width: 22,
        height: 22,
        borderRadius: 22,
        background: m.color || "var(--paper-3)",
        border: "2px solid var(--paper)",
        marginLeft: i ? -7 : 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 9,
        fontWeight: 800,
        color: "var(--ink)",
        fontFamily: "Geist Mono, monospace"
      }
    }, (m.name || "?")[0].toUpperCase()))), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("span", {
      className: "mono",
      style: {
        display: "block",
        fontSize: 8.5,
        letterSpacing: 1.3,
        fontWeight: 800,
        opacity: 0.8
      }
    }, "CREW GATHERED"), React.createElement("span", {
      style: {
        display: "block",
        fontSize: 13,
        fontWeight: 700,
        marginTop: 1,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, crewCluster.members.length, " of your crew at ", crewCluster.stage.name)), React.createElement("button", {
      onClick: headOver,
      className: "mono hit",
      style: {
        background: "var(--ink)",
        color: "var(--on-ink-accent)",
        border: "none",
        borderRadius: 999,
        padding: "6px 13px",
        cursor: "pointer",
        fontSize: 9,
        letterSpacing: 1.2,
        fontWeight: 800,
        flexShrink: 0
      }
    }, "HEAD OVER"), React.createElement("button", {
      onClick: () => setClusterDismissed(sig),
      "aria-label": "Dismiss",
      className: "hit",
      style: {
        background: "rgba(var(--shade-rgb),0.2)",
        color: "var(--on-signal)",
        border: "none",
        borderRadius: 999,
        width: 26,
        height: 26,
        cursor: "pointer",
        fontSize: 12,
        flexShrink: 0
      }
    }, "✕"));
  })(), (stage || meetMode && meetTarget) && React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 6
    }
  }, stage && navigating && canRouteToStage ? React.createElement(StageNavBar, {
    stage: stage,
    walk: walk,
    onDetails: () => setNavigating(false),
    onStop: () => {
      setNavigating(false);
      setSelectedStage(null);
    }
  }) : React.createElement(BottomSheet, {
    stage: stage,
    nowAtStage: nowAtStage,
    dist: dist,
    walk: walk,
    peek: peek,
    setPeek: setPeek,
    meetMode: meetMode,
    meetTarget: meetTarget,
    friends: friends,
    meetGroup: meetGroup,
    avatar: avatar,
    onClose: () => setSelectedStage(null),
    onCancelMeet: clearMeet,
    onOpenArtist: id => setState({
      ...state,
      artist: id
    }),
    onGoHere: canRouteToStage ? goToStage : null,
    stageSaved: stage ? savedStages.has(stage.id) : false,
    onToggleSave: toggleSavedStage,
    state: state,
    setState: setState
  })), moreOpen && React.createElement(React.Fragment, null, React.createElement("div", {
    onClick: () => setMoreOpen(false),
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 6
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: 10,
      right: 10,
      bottom: stage || meetMode ? 184 : 96,
      zIndex: 7,
      background: "var(--paper)",
      border: "1px solid var(--line-2)",
      borderRadius: 14,
      padding: 5,
      boxShadow: "0 10px 28px rgba(var(--shade-rgb),0.20)"
    }
  }, React.createElement("button", {
    "data-map-invite": true,
    onClick: () => {
      setMoreOpen(false);
      openCrewCard(setState);
    },
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 10,
      minHeight: 44,
      padding: "9px 11px",
      background: "transparent",
      border: "none",
      borderRadius: 8,
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("span", {
    "aria-hidden": "true",
    style: {
      fontSize: 14,
      width: 18
    }
  }, "◉"), React.createElement("span", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500,
      flex: 1
    }
  }, "Invite friends to your crew")), React.createElement("button", {
    onClick: () => {
      setShareOpen(true);
      setMoreOpen(false);
    },
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 10,
      minHeight: 44,
      padding: "9px 11px",
      background: isSharing ? "rgba(var(--signal-rgb),0.10)" : "transparent",
      border: "none",
      borderRadius: 8,
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      width: 14,
      height: 14,
      margin: "0 2px",
      borderRadius: 14,
      background: isSharing ? "var(--success)" : "var(--line-2)",
      animation: isSharing ? "pulse 1.6s infinite" : "none"
    }
  }), React.createElement("span", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500,
      flex: 1
    }
  }, "Share with crew", crewFriends.length > 0 ? ` · ${crewFriends.length}` : ""), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: isSharing ? "var(--success)" : "var(--muted)",
      fontWeight: 700
    }
  }, isSharing ? "ON" : "OFF")), (() => {
    var ms = myStatusStage ? STAGES.find(s => s.id === myStatusStage) : null;
    return React.createElement("button", {
      onClick: () => {
        setIAmAtOpen(true);
        setMoreOpen(false);
      },
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 10,
        minHeight: 44,
        padding: "9px 11px",
        background: "transparent",
        border: "none",
        borderRadius: 8,
        cursor: "pointer",
        color: "var(--ink)",
        textAlign: "left"
      }
    }, React.createElement("span", {
      style: {
        fontSize: 14,
        width: 18
      }
    }, "📍"), React.createElement("span", {
      style: {
        fontFamily: "Geist",
        fontSize: 13,
        fontWeight: 500,
        flex: 1
      }
    }, "I'm at…"), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        fontWeight: 700,
        color: ms ? ms.color : "var(--muted)"
      }
    }, ms ? ms.short : "PICK STAGE"));
  })(), React.createElement("button", {
    onClick: () => {
      setMeetupsOpen(true);
      setMoreOpen(false);
    },
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 10,
      minHeight: 44,
      padding: "9px 11px",
      background: "transparent",
      border: "none",
      borderRadius: 8,
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 14,
      width: 18
    }
  }, "🗓"), React.createElement("span", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500,
      flex: 1
    }
  }, "Meetups"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: meetups.length ? "var(--ember-ink)" : "var(--muted)",
      fontWeight: 700
    }
  }, meetups.length ? `${meetups.length} UPCOMING` : "NONE")), React.createElement("button", {
    onClick: () => {
      setRideshareOpen(true);
      setMoreOpen(false);
    },
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 10,
      minHeight: 44,
      padding: "9px 11px",
      background: "transparent",
      border: "none",
      borderRadius: 8,
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 14,
      width: 18
    }
  }, "🚗"), React.createElement("span", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500,
      flex: 1
    }
  }, "Rideshare"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--muted)",
      fontWeight: 700
    }
  }, FESTIVAL_CONFIG.rideshareGps ? "UBER / LYFT" : "SOON")), surveyOn && React.createElement("button", {
    onClick: () => {
      setSurveyOpen(true);
      setMoreOpen(false);
    },
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 10,
      minHeight: 44,
      padding: "9px 11px",
      background: "transparent",
      border: "none",
      borderTop: "1px solid var(--line)",
      borderRadius: 8,
      cursor: "pointer",
      color: "var(--ink)",
      textAlign: "left"
    }
  }, React.createElement("span", {
    style: {
      fontSize: 14,
      width: 18
    }
  }, "📐"), React.createElement("span", {
    style: {
      fontFamily: "Geist",
      fontSize: 13,
      fontWeight: 500,
      flex: 1
    }
  }, "Crowd survey"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1,
      color: "var(--ember-ink)",
      fontWeight: 700
    }
  }, "SURVEY MODE"))))), chatFriend && React.createElement(MessageDrawer, {
    friend: chatFriend,
    myPresId: myPresId,
    avatarStage: selectedStage,
    saved: state.saved,
    onClose: () => setChatFriend(null),
    onSwitchToMeet: () => {
      setMeetMode(true);
      setMeetGroup([chatFriend.id]);
      var f = friends.find(fr => fr.id === chatFriend.id);
      var at = !f && chatFriend.stageId ? STAGES.find(st => st.id === chatFriend.stageId) : null;
      if (at) setMeet({
        x: at.x,
        y: at.y,
        label: at.name,
        stageId: at.id
      });
      if (f) setMeet({
        x: (avatar.x + f.x) / 2,
        y: (avatar.y + f.y) / 2,
        label: `Meet ${f.name}`
      });
      setChatFriend(null);
    }
  }), rideshareOpen && React.createElement(RideshareSheet, {
    onClose: () => setRideshareOpen(false)
  }), surveyOpen && React.createElement(SurveyPanel, {
    onClose: () => setSurveyOpen(false),
    nearestStageId: selectedStage
  }), iAmAtOpen && React.createElement(IAmAtSheet, {
    initialStage: myStatusStage,
    onClose: () => setIAmAtOpen(false),
    onStatusSet: stageId => {
      setMyStatusStage(stageId);
    }
  }), shareOpen && React.createElement(ShareLocationSheet, {
    shareState: shareState,
    crewCount: crewFriends.length,
    crewCode: (sbGetOrCreateGroupCode(), sbCrewSendCode()),
    myStatusStage: myStatusStage,
    onPickStage: () => {
      setShareOpen(false);
      setIAmAtOpen(true);
    },
    onClose: () => setShareOpen(false),
    onSave: s => setShareState(s),
    onStop: () => setShareState(null)
  }), meetupsOpen && React.createElement(MeetupsSheet, {
    onClose: () => setMeetupsOpen(false)
  }), pinView && typeof MomentLightbox === "function" && React.createElement(MomentLightbox, {
    moments: pinView.moments,
    index: pinView.index,
    showNight: true,
    onClose: () => setPinView(null),
    onIndexChange: i => setPinView(v => v ? {
      ...v,
      index: i
    } : v),
    onArtistClick: id => {
      setPinView(null);
      setState({
        ...state,
        artist: id
      });
    },
    onUpdate: (mom, patch) => {
      try {
        var all = _readMoments();
        for (var n of Object.keys(all)) all[n] = (all[n] || []).map(m => m.id === mom.id ? {
          ...m,
          ...patch
        } : m);
        _writeMoments(all);
        setPinView(v => v ? {
          ...v,
          moments: v.moments.map(m => m.id === mom.id ? {
            ...m,
            ...patch
          } : m)
        } : v);
      } catch {}
    }
  }));
}
function StageIcon({
  id,
  cx,
  cy,
  r,
  on,
  color
}) {
  var op = on ? 1 : 0.92;
  var W = "rgba(255,255,255,0.94)";
  if (id === "kinetic") {
    var pts = [0, 1, 2, 3].map(i => {
      var a = i * Math.PI / 2 - Math.PI / 2;
      var tx = cx + r * 1.2 * Math.cos(a),
        ty = cy + r * 1.2 * Math.sin(a);
      return React.createElement("ellipse", {
        key: i,
        cx: tx,
        cy: ty,
        rx: r * 0.55,
        ry: r * 0.32,
        fill: color,
        opacity: op,
        transform: `rotate(${i * 90 + 90} ${tx} ${ty})`
      });
    });
    return React.createElement("g", null, pts, React.createElement("path", {
      d: `M ${cx},${cy - r * 0.7} L ${cx + r * 0.7},${cy} L ${cx},${cy + r * 0.7} L ${cx - r * 0.7},${cy} Z`,
      fill: W
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.3,
      fill: color
    }));
  }
  if (id === "circuit") {
    return React.createElement("g", null, React.createElement("rect", {
      x: cx - r * 1.05,
      y: cy - r * 0.7,
      width: r * 2.1,
      height: r * 1.4,
      rx: r * 0.3,
      fill: color,
      opacity: op
    }), React.createElement("rect", {
      x: cx - r * 0.75,
      y: cy - r * 0.18,
      width: r * 1.5,
      height: r * 0.36,
      fill: W
    }));
  }
  if (id === "basspod") {
    return React.createElement("g", null, React.createElement("path", {
      d: `M ${cx},${cy - r * 1.05} L ${cx + r},${cy + r * 0.7} L ${cx - r},${cy + r * 0.7} Z`,
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx,
      cy: cy + r * 0.1,
      r: r * 0.32,
      fill: W
    }), React.createElement("line", {
      x1: cx - r * 0.55,
      y1: cy + r * 0.55,
      x2: cx + r * 0.55,
      y2: cy + r * 0.55,
      stroke: W,
      strokeWidth: r * 0.15,
      strokeLinecap: "round"
    }));
  }
  if (id === "neon") {
    var _pts = [0, 1, 2, 3, 4, 5].map(i => {
      var a = i * Math.PI / 3 - Math.PI / 2;
      return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`;
    }).join(" ");
    return React.createElement("g", null, React.createElement("polygon", {
      points: _pts,
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.32,
      fill: W
    }));
  }
  if (id === "cosmic") {
    return React.createElement("g", null, [0, 60, 120, 180, 240, 300].map(deg => {
      var a = deg * Math.PI / 180;
      return React.createElement("line", {
        key: deg,
        x1: cx + r * 0.9 * Math.cos(a),
        y1: cy + r * 0.9 * Math.sin(a),
        x2: cx + r * 1.4 * Math.cos(a),
        y2: cy + r * 1.4 * Math.sin(a),
        stroke: color,
        strokeWidth: r * 0.22,
        strokeLinecap: "round",
        opacity: op
      });
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.85,
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.35,
      fill: W
    }));
  }
  if (id === "stereo") {
    return React.createElement("g", null, [0, 60, 120, 180, 240, 300].map(deg => {
      var a = deg * Math.PI / 180;
      var px = cx + r * 0.6 * Math.cos(a),
        py = cy + r * 0.6 * Math.sin(a);
      return React.createElement("ellipse", {
        key: deg,
        cx: px,
        cy: py,
        rx: r * 0.55,
        ry: r * 0.32,
        fill: color,
        opacity: on ? 0.95 : 0.85,
        transform: `rotate(${deg} ${px} ${py})`
      });
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.32,
      fill: W
    }));
  }
  if (id === "bionic") {
    return React.createElement("g", null, React.createElement("rect", {
      x: cx - r * 0.18,
      y: cy + r * 0.05,
      width: r * 0.36,
      height: r * 0.85,
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx,
      cy: cy - r * 0.18,
      r: r * 0.95,
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx - r * 0.3,
      cy: cy - r * 0.35,
      r: r * 0.32,
      fill: W,
      opacity: "0.6"
    }), React.createElement("circle", {
      cx: cx,
      cy: cy - r * 0.18,
      r: r * 0.32,
      fill: W
    }));
  }
  if (id === "quantum") {
    return React.createElement("g", null, React.createElement("path", {
      d: `M ${cx},${cy - r * 1.05} L ${cx + r},${cy + r * 0.65} L ${cx - r},${cy + r * 0.65} Z`,
      fill: color,
      opacity: op
    }), React.createElement("path", {
      d: `M ${cx - r * 0.55},${cy - r * 0.1} L ${cx + r * 0.55},${cy - r * 0.1} L ${cx},${cy + r * 0.5} Z`,
      fill: W,
      opacity: "0.92"
    }));
  }
  if (id === "waste") {
    var _pts2 = [];
    for (var i = 0; i < 16; i++) {
      var a = i * Math.PI / 8 - Math.PI / 2;
      var rad = i % 2 === 0 ? r : r * 0.62;
      _pts2.push(`${cx + rad * Math.cos(a)},${cy + rad * Math.sin(a)}`);
    }
    return React.createElement("g", null, React.createElement("polygon", {
      points: _pts2.join(" "),
      fill: color,
      opacity: op
    }), React.createElement("circle", {
      cx: cx,
      cy: cy,
      r: r * 0.32,
      fill: W
    }));
  }
  return React.createElement("g", null, React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: r,
    fill: color,
    opacity: op
  }), React.createElement("circle", {
    cx: cx,
    cy: cy,
    r: r * 0.38,
    fill: W
  }));
}
var OPENING_PITCH_PINNED = 40;
var VENUE_GLOW = "#8FD9CB";
var REAL_MAP_STYLES = {
  stylized: {
    label: "Map",
    url: "https://tiles.openfreemap.org/styles/liberty"
  },
  satellite: {
    label: "Satellite",
    style: {
      version: 8,
      sources: {
        sat: {
          type: "raster",
          tiles: ["https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
          tileSize: 256,
          maxzoom: 19,
          attribution: "Imagery © Esri, Maxar"
        }
      },
      layers: [{
        id: "sat",
        type: "raster",
        source: "sat"
      }]
    }
  }
};
function _groundStyle() {
  var pts = _groundsLngLats(FESTIVAL_CONFIG);
  var ring = pts.length < 2 ? null : pts.length === 2 ? [pts[0], [pts[1][0], pts[0][1]], pts[1], [pts[0][0], pts[1][1]], pts[0]] : [...pts, pts[0]];
  if (!ART_GEOREF && !ring) return null;
  var css = (name, or) => {
    try {
      return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || or;
    } catch {
      return or;
    }
  };
  return {
    version: 8,
    sources: ring ? {
      ground: {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: {
            type: "Polygon",
            coordinates: [ring]
          }
        }
      }
    } : {},
    layers: [{
      id: "ground-bg",
      type: "background",
      paint: {
        "background-color": css("--s2", "#17161c")
      }
    }, ...(ring ? [{
      id: "ground-fill",
      type: "fill",
      source: "ground",
      paint: {
        "fill-color": css("--s3", "#24222b")
      }
    }, {
      id: "ground-edge",
      type: "line",
      source: "ground",
      paint: {
        "line-color": css("--ink-3", "#8a8693"),
        "line-width": 2
      }
    }] : [])]
  };
}
function _ensureRealMapStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById("plursky-realmap-styles")) return;
  var el = document.createElement("style");
  el.id = "plursky-realmap-styles";
  el.textContent = ["@keyframes plursky-stage-pulse {", "  0%,100% { transform: scale(1); }", "  50%     { transform: scale(1.35); }", "}", "@keyframes plursky-halo-pulse {", "  0%   { transform: scale(0.7); opacity: 0.55; }", "  100% { transform: scale(2.2); opacity: 0; }", "}", ".plursky-stage-selected { animation: plursky-stage-pulse 1.6s ease-in-out infinite; }", ".plursky-avatar-halo {", "  position: absolute; top: 50%; left: 50%;", "  width: 40px; height: 40px; margin: -20px 0 0 -20px;", "  border-radius: 999px; background: rgba(245,154,54,0.55);", "  animation: plursky-halo-pulse 2.2s ease-out infinite;", "  pointer-events: none;", "}"].join("\n");
  document.head.appendChild(el);
}
var _mapLibrePromise = null;
function _injectMapLibre(jsSrc, cssHref) {
  return new Promise((resolve, reject) => {
    var css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = cssHref;
    document.head.appendChild(css);
    var s = document.createElement("script");
    s.src = jsSrc;
    s.onload = () => window.maplibregl ? resolve(window.maplibregl) : reject(new Error("maplibregl missing"));
    s.onerror = () => {
      s.remove();
      css.remove();
      reject(new Error("script load failed"));
    };
    document.head.appendChild(s);
  });
}
function _loadMapLibre() {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (_mapLibrePromise) return _mapLibrePromise;
  _mapLibrePromise = _injectMapLibre(PACK_LIB.js, PACK_LIB.css).catch(e => _packLibUrls().then(u => {
    if (!u) throw e;
    return _injectMapLibre(u.js, u.css);
  })).catch(e => {
    _mapLibrePromise = null;
    throw e;
  });
  return _mapLibrePromise;
}
var PACK_DB = "plursky_packs";
var PACK_MIRROR_KEY = "plursky_packs_v1";
var PACK_REFRESH_KEY = "plursky_packs_checked_at";
var PACK_Z_MIN = 10,
  PACK_Z_MAX = 14;
var PACK_GLYPH_RANGES = ["0-255", "256-511", "8192-8447"];
var PACK_STALE_MS = 30 * 86400000;
var PACK_LIB = {
  js: "./vendor/maplibre-gl-4.7.1.js",
  css: "./vendor/maplibre-gl-4.7.1.css"
};
function _packMirror() {
  try {
    return JSON.parse(localStorage.getItem(PACK_MIRROR_KEY) || "{}") || {};
  } catch {
    return {};
  }
}
function _packMirrorWrite(all) {
  try {
    localStorage.setItem(PACK_MIRROR_KEY, JSON.stringify(all));
  } catch {}
}
function _mapPlateFor(cfg) {
  if (cfg && cfg.mapMode === "real") return (artGeorefFor(cfg) || {}).image || null;
  return cfg && typeof cfg.mapImage === "string" && cfg.mapImage ? cfg.mapImage : null;
}
async function _mapCachedOffline(cfg) {
  if (!cfg || !cfg.id) return false;
  if (_packMirror()[cfg.id]) return true;
  var plate = _mapPlateFor(cfg);
  if (!plate) return false;
  try {
    if (window.Capacitor?.isNativePlatform?.()) return true;
  } catch {}
  if (typeof caches === "undefined") return false;
  try {
    return !!(await caches.match(new URL(plate, location.href).href));
  } catch {
    return false;
  }
}
function useMapCachedOffline(cfg) {
  var fid = cfg && cfg.id;
  var [cached, setCached] = React.useState(false);
  React.useEffect(() => {
    var alive = true;
    var check = () => _mapCachedOffline(cfg).then(v => {
      if (alive) setCached(!!v);
    }, () => {});
    check();
    try {
      navigator.serviceWorker?.ready?.then(check, () => {});
    } catch {}
    return () => {
      alive = false;
    };
  }, [fid]);
  return cached;
}
function _packEntry(fid) {
  var reg = typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : [];
  return reg.find(e => e && e.config && e.config.id === fid) || null;
}
function _packWindow(cfg) {
  var mids = Object.values(cfg && cfg.dayDates || {}).map(d => d.midnightUtc).filter(Number.isFinite);
  var start = Number.isFinite(cfg && cfg.startMs) ? cfg.startMs : mids.length ? Math.min(...mids) : Infinity;
  var end = Number.isFinite(cfg && cfg.endMs) ? cfg.endMs : mids.length ? Math.max(...mids) + 32 * 3600000 : Infinity;
  return {
    start,
    end
  };
}
function _packBBox(cfg) {
  var g = cfg && cfg.gps;
  if (!g || !Number.isFinite(g.lat) || !Number.isFinite(g.lng)) return null;
  var PAD = 0.004;
  var mi = Math.max(g.onSiteRadiusMi || 0, 0.25);
  var dLat = mi * 1.609 / 111.32 + PAD,
    dLng = dLat / Math.cos(g.lat * Math.PI / 180);
  var b = {
    s: g.lat - dLat,
    n: g.lat + dLat,
    w: g.lng - dLng,
    e: g.lng + dLng
  };
  var fp = cfg.venue && cfg.venue.footprint || cfg.footprint;
  if (Array.isArray(fp)) for (var [la, lo] of fp) {
    b.s = Math.min(b.s, la - PAD);
    b.n = Math.max(b.n, la + PAD);
    b.w = Math.min(b.w, lo - PAD);
    b.e = Math.max(b.e, lo + PAD);
  }
  var fb = cfg.venue && cfg.venue.festivalBounds;
  if (fb) {
    b.s = Math.min(b.s, fb.south - PAD);
    b.n = Math.max(b.n, fb.north + PAD);
    b.w = Math.min(b.w, fb.west - PAD);
    b.e = Math.max(b.e, fb.east + PAD);
  }
  return b;
}
function _packTileXY(lat, lng, z) {
  var n = 2 ** z,
    r = lat * Math.PI / 180;
  return [Math.floor((lng + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)];
}
function _packTiles(b, z0, z1) {
  var out = [];
  for (var z = z0; z <= z1; z++) {
    var [x0, y0] = _packTileXY(b.n, b.w, z),
      [x1, y1] = _packTileXY(b.s, b.e, z);
    for (var x = x0; x <= x1; x++) for (var y = y0; y <= y1; y++) out.push([z, x, y]);
  }
  return out;
}
function _packStyle(style, packId, vec) {
  var s = JSON.parse(JSON.stringify(style));
  var P = `pack://${packId}/`;
  for (var [name, src] of Object.entries(s.sources || {})) {
    if (src.type === "vector") {
      s.sources[name] = {
        type: "vector",
        tiles: [P + "t/{z}/{x}/{y}"],
        minzoom: 0,
        maxzoom: vec.maxzoom,
        attribution: vec.attribution || ""
      };
    } else if (src.type === "raster" && Array.isArray(src.tiles)) {
      s.sources[name] = {
        ...src,
        tiles: [P + `r/${name}/{z}/{x}/{y}`]
      };
    }
  }
  if (s.glyphs) s.glyphs = P + "g/{fontstack}/{range}";
  if (typeof s.sprite === "string") s.sprite = P + "s/sprite";
  return s;
}
function _packKey(url) {
  var m = /^pack:\/\/([^/]+)\/(.+)$/.exec(url || "");
  if (!m) return null;
  var path = m[2];
  try {
    path = decodeURIComponent(path);
  } catch {}
  return m[1] + "|" + path;
}
function _packStatus(m, {
  now = Date.now(),
  liveHash = null
} = {}) {
  if (!m) return "none";
  if (Number.isFinite(m.endMs) && now > m.endMs) return "over";
  if (liveHash && m.scheduleHash && liveHash !== m.scheduleHash) return "stale";
  return "ready";
}
function _packFeedUrl(fid) {
  return _scheduleFeedUrl(fid);
}
var _packDbP = null;
function _packDb() {
  if (_packDbP) return _packDbP;
  _packDbP = new Promise((resolve, reject) => {
    var req = indexedDB.open(PACK_DB, 1);
    req.onupgradeneeded = e => {
      var db = e.target.result;
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files");
      if (!db.objectStoreNames.contains("packs")) db.createObjectStore("packs", {
        keyPath: "fid"
      });
    };
    req.onsuccess = e => resolve(e.target.result);
    req.onerror = e => {
      _packDbP = null;
      reject(e.target.error);
    };
  });
  return _packDbP;
}
function _packTx(store, mode, fn) {
  return _packDb().then(db => new Promise((resolve, reject) => {
    var tx = db.transaction(store, mode);
    var out;
    var r = fn(tx.objectStore(store));
    if (r && "onsuccess" in r) r.onsuccess = () => {
      out = r.result;
    };
    tx.oncomplete = () => resolve(out);
    tx.onerror = tx.onabort = () => reject(tx.error || new Error("pack storage failed"));
  }));
}
function _packGet(key) {
  return _packTx("files", "readonly", s => s.get(key)).catch(() => null);
}
function _packDropPrefix(prefix) {
  return _packTx("files", "readwrite", s => {
    s.delete(IDBKeyRange.bound(prefix, prefix + "\uffff"));
  });
}
function _packManifests() {
  return _packTx("packs", "readonly", s => s.getAll()).then(a => a || []);
}
var _packJobs = {};
var _packSubs = new Set();
function _packEmit() {
  _packSubs.forEach(f => {
    try {
      f();
    } catch {}
  });
}
async function _packsReconcile() {
  var ms = await _packManifests();
  var all = {};
  ms.forEach(m => {
    all[m.fid] = m;
  });
  _packMirrorWrite(all);
  var keep = new Set(ms.map(m => m.packId));
  Object.values(_packJobs).forEach(j => {
    if (j.running) keep.add(j.packId);
  });
  var keys = await _packTx("files", "readonly", s => s.getAllKeys());
  var dead = new Set((keys || []).map(k => String(k).split("|")[0]).filter(p => p !== "lib" && !keep.has(p)));
  for (var p of dead) await _packDropPrefix(p + "|");
  if (!ms.length && !Object.values(_packJobs).some(j => j.running)) await _packDropPrefix("lib|");
  return all;
}
var _packLibP = null;
function _packLibUrls() {
  if (_packLibP) return _packLibP;
  _packLibP = Promise.all([_packGet("lib|js"), _packGet("lib|css")]).then(([js, css]) => {
    if (!js || !css) {
      _packLibP = null;
      return null;
    }
    return {
      js: URL.createObjectURL(new Blob([js], {
        type: "text/javascript"
      })),
      css: URL.createObjectURL(new Blob([css], {
        type: "text/css"
      }))
    };
  }).catch(() => {
    _packLibP = null;
    return null;
  });
  return _packLibP;
}
var _packBlank = null;
function _packBlankPng() {
  if (!_packBlank) _packBlank = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="), c => c.charCodeAt(0));
  return _packBlank.slice().buffer;
}
var _packHits = 0;
async function _packProtocol(params) {
  var key = _packKey(params.url);
  var buf = key ? await _packGet(key) : null;
  if (!buf) {
    if (/\|r\//.test(key || "")) return {
      data: _packBlankPng()
    };
    if (/\|[tg]\//.test(key || "")) return {
      data: new ArrayBuffer(0)
    };
    throw new Error("not in the offline pack: " + params.url);
  }
  _packHits++;
  if (typeof window !== "undefined") window.__plurskyPackHits = _packHits;
  if (params.type === "json") return {
    data: JSON.parse(new TextDecoder().decode(buf))
  };
  if (params.type === "string") return {
    data: new TextDecoder().decode(buf)
  };
  return {
    data: buf
  };
}
var _packProtocolOn = false;
function _ensurePackProtocol(maplibregl) {
  if (_packProtocolOn || !maplibregl || typeof maplibregl.addProtocol !== "function") return;
  maplibregl.addProtocol("pack", _packProtocol);
  _packProtocolOn = true;
}
async function _packStyleFor(fid) {
  var m = _packMirror()[fid];
  if (!m) return null;
  var buf = await _packGet(m.packId + "|style");
  return buf ? JSON.parse(new TextDecoder().decode(buf)) : null;
}
async function _packFetch(url, as) {
  var marked = url + (url.includes("?") ? "&" : "?") + "plursky-pack=1";
  var r = await fetch(marked, {
    cache: "no-store",
    credentials: "omit"
  });
  if (!r.ok) {
    console.warn("[plursky-pack]", r.status, url);
    var host = "the map server";
    try {
      host = new URL(url, typeof location !== "undefined" ? location.href : undefined).host || host;
    } catch {}
    throw new Error(`${r.status} from ${host}`);
  }
  return as === "json" ? r.json() : r.arrayBuffer();
}
async function downloadFestivalPack(fid) {
  if (_packJobs[fid] && _packJobs[fid].running) throw new Error("already saving");
  var entry = _packEntry(fid);
  var cfg = entry && entry.config;
  var bbox = cfg && _packBBox(cfg);
  var packId = `${fid}.${Date.now().toString(36)}`;
  var job = _packJobs[fid] = {
    running: true,
    packId,
    done: 0,
    total: 0,
    bytes: 0,
    error: null
  };
  _packEmit();
  try {
    if (!bbox) throw new Error("this festival has no venue location yet");
    try {
      navigator.storage && navigator.storage.persist && navigator.storage.persist();
    } catch {}
    var style = await _packFetch(REAL_MAP_STYLES.stylized.url, "json");
    var vecNames = Object.keys(style.sources || {}).filter(k => style.sources[k].type === "vector");
    if (vecNames.length !== 1) throw new Error(`map style has ${vecNames.length} vector sources`);
    var tj = await _packFetch(style.sources[vecNames[0]].url, "json");
    var tpl = tj.tiles && tj.tiles[0];
    if (!tpl) throw new Error("map tile index has no tiles");
    var vmax = Math.min(PACK_Z_MAX, Number.isFinite(tj.maxzoom) ? tj.maxzoom : PACK_Z_MAX);
    var sub = (t, z, x, y) => t.replace("{z}", z).replace("{x}", x).replace("{y}", y);
    var files = [];
    for (var [z, x, y] of _packTiles(bbox, PACK_Z_MIN, vmax)) files.push([`t/${z}/${x}/${y}`, sub(tpl, z, x, y)]);
    for (var [name, src] of Object.entries(style.sources)) {
      if (src.type !== "raster" || !Array.isArray(src.tiles)) continue;
      var _z = Math.min(Number.isFinite(src.maxzoom) ? src.maxzoom : PACK_Z_MIN, PACK_Z_MIN);
      for (var [, _x, _y] of _packTiles(bbox, _z, _z)) files.push([`r/${name}/${_z}/${_x}/${_y}`, sub(src.tiles[0], _z, _x, _y)]);
    }
    var stacks = new Set();
    for (var l of style.layers || []) {
      var f = l.layout && l.layout["text-font"];
      if (Array.isArray(f) && f.every(x => typeof x === "string")) stacks.add(f.join(","));
    }
    if (style.glyphs) for (var st of stacks) for (var range of PACK_GLYPH_RANGES) {
      files.push([`g/${st}/${range}`, style.glyphs.replace("{fontstack}", encodeURIComponent(st)).replace("{range}", range)]);
    }
    if (typeof style.sprite === "string") for (var v of ["", "@2x"]) for (var ext of [".json", ".png"]) {
      files.push([`s/sprite${v}${ext}`, style.sprite + v + ext]);
    }
    if (entry.available) files.push(["feed", _packFeedUrl(fid)]);
    var needLib = !(await _packGet("lib|js")) || !(await _packGet("lib|css"));
    var shared = needLib ? [["lib|js", PACK_LIB.js], ["lib|css", PACK_LIB.css]] : [];
    job.total = files.length + shared.length;
    _packEmit();
    var failed = null,
      i = 0,
      feedBuf = null;
    var all = files.map(([p, u]) => [packId + "|" + p, u]).concat(shared);
    var worker = async () => {
      var _loop4 = async function () {
        var [key, url] = all[i++];
        try {
          var buf = await _packFetch(url);
          await _packTx("files", "readwrite", s => {
            s.put(buf, key);
          });
          if (key === packId + "|feed") feedBuf = buf;
          job.done++;
          job.bytes += buf.byteLength;
          _packEmit();
        } catch (e) {
          failed = failed || e;
        }
      };
      while (!failed && i < all.length) {
        await _loop4();
      }
    };
    await Promise.all(Array.from({
      length: Math.min(6, all.length)
    }, worker));
    if (failed) throw failed;
    var saved = _packStyle(style, packId, {
      maxzoom: vmax,
      attribution: tj.attribution
    });
    await _packTx("files", "readwrite", s => {
      s.put(new TextEncoder().encode(JSON.stringify(saved)).buffer, packId + "|style");
    });
    var feed = null;
    try {
      feed = feedBuf ? JSON.parse(new TextDecoder().decode(feedBuf)) : null;
    } catch {}
    var prev = (await _packManifests()).find(m => m.fid === fid);
    var manifest = {
      fid,
      packId,
      name: cfg.name || fid,
      savedAt: Date.now(),
      bytes: job.bytes,
      files: files.length,
      tileVersion: (/\/([^/]+)\/\{z\}/.exec(tpl) || [])[1] || null,
      zoom: [PACK_Z_MIN, vmax],
      scheduleHash: feed && feed.scheduleHash || null,
      scheduleSource: feed && feed.source || null,
      appVersion: typeof APP_VERSION !== "undefined" ? APP_VERSION : null,
      endMs: _packWindow(cfg).end
    };
    await _packTx("packs", "readwrite", s => {
      s.put(manifest);
    });
    if (prev && prev.packId !== packId) await _packDropPrefix(prev.packId + "|");
    job.running = false;
    await _packsReconcile();
    _packEmit();
    return manifest;
  } catch (e) {
    job.running = false;
    job.error = e && e.message || "download failed";
    try {
      await _packDropPrefix(packId + "|");
    } catch {}
    _packEmit();
    throw e;
  }
}
async function deleteFestivalPack(fid) {
  var m = (await _packManifests()).find(x => x.fid === fid);
  await _packTx("packs", "readwrite", s => {
    s.delete(fid);
  });
  if (m) await _packDropPrefix(m.packId + "|");
  if (_packJobs[fid]) delete _packJobs[fid];
  await _packsReconcile();
  _packEmit();
}
async function _packLiveHash(fid) {
  try {
    var r = await fetch(_packFeedUrl(fid), {
      cache: "no-store"
    });
    if (!r.ok) return null;
    return (await r.json()).scheduleHash || null;
  } catch {
    return null;
  }
}
async function _refreshPacksInBackground() {
  if (typeof _isPlusSub !== "function" || !_isPlusSub()) return;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return;
  try {
    if (Date.now() - (+localStorage.getItem(PACK_REFRESH_KEY) || 0) < 12 * 3600000) return;
    localStorage.setItem(PACK_REFRESH_KEY, String(Date.now()));
  } catch {
    return;
  }
  for (var m of Object.values(_packMirror())) {
    if (_packStatus(m) === "over") continue;
    var live = await _packLiveHash(m.fid);
    if (live && live !== m.scheduleHash || Date.now() - m.savedAt > PACK_STALE_MS) {
      try {
        await downloadFestivalPack(m.fid);
      } catch {}
    }
  }
}
function _packFmtBytes(b) {
  return b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round((b || 0) / 1024))} KB`;
}
function _packFmtWhen(ms) {
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  } catch {
    return "";
  }
}
function OfflinePacksSheet({
  onClose
}) {
  useEscapeToClose(onClose);
  var [packs, setPacks] = React.useState(_packMirror);
  var [, tick] = React.useReducer(x => x + 1, 0);
  var [live, setLive] = React.useState({});
  var [plusOpen, setPlusOpen] = React.useState(false);
  var online = typeof navigator === "undefined" || navigator.onLine !== false;
  React.useEffect(() => {
    var alive = true;
    var f = () => {
      if (alive) {
        setPacks(_packMirror());
        tick();
      }
    };
    _packSubs.add(f);
    _packsReconcile().then(f, () => {});
    return () => {
      alive = false;
      _packSubs.delete(f);
    };
  }, []);
  var savedIds = Object.keys(packs).sort().join(",");
  React.useEffect(() => {
    if (!online || !savedIds) return;
    var alive = true;
    savedIds.split(",").forEach(fid => _packLiveHash(fid).then(h => {
      if (alive && h) setLive(l => ({
        ...l,
        [fid]: h
      }));
    }));
    return () => {
      alive = false;
    };
  }, [savedIds, online]);
  var plus = typeof _isPlusSub === "function" && _isPlusSub();
  var now = Date.now();
  var activeId = FESTIVAL_CONFIG.id;
  var order = (a, b) => {
    if (a.config.id === activeId !== (b.config.id === activeId)) return a.config.id === activeId ? -1 : 1;
    var sa = _packWindow(a.config).start,
      sb = _packWindow(b.config).start;
    return sa === sb ? 0 : sa < sb ? -1 : 1;
  };
  var rows = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).filter(e => e && e.config && _packBBox(e.config) && (packs[e.config.id] || _packWindow(e.config).end > now)).sort(order);
  var used = Object.values(packs).reduce((n, m) => n + (m.bytes || 0), 0);
  var save = fid => {
    if (!plus) {
      setPlusOpen(true);
      return;
    }
    downloadFestivalPack(fid).catch(() => {});
  };
  var del = fid => {
    deleteFestivalPack(fid).catch(() => {});
  };
  var mono = {
    fontFamily: "'Geist Mono', monospace",
    letterSpacing: 1.2,
    fontWeight: 700
  };
  var btn = (label, onClick, primary, disabled) => React.createElement("button", {
    key: label,
    onClick: onClick,
    disabled: disabled,
    style: {
      ...mono,
      fontSize: 10,
      minHeight: 36,
      padding: "0 13px",
      borderRadius: 999,
      flexShrink: 0,
      border: primary ? "none" : "1px solid var(--line-2)",
      background: primary ? "var(--ink)" : "transparent",
      color: primary ? "var(--paper)" : "var(--ink)",
      opacity: disabled ? 0.4 : 1,
      cursor: disabled ? "default" : "pointer"
    }
  }, label);
  return ReactDOM.createPortal(React.createElement("div", {
    onClick: onClose,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 9000,
      background: "rgba(var(--shade-rgb),0.45)",
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Offline map",
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 480,
      maxHeight: "82vh",
      overflowY: "auto",
      boxSizing: "border-box",
      background: "var(--paper)",
      borderRadius: "18px 18px 0 0",
      padding: "16px 18px calc(18px + env(safe-area-inset-bottom))"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "flex-start",
      gap: 12
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      ...mono,
      fontSize: 9,
      color: "var(--ember-ink)"
    }
  }, "OFFLINE MAP"), React.createElement("div", {
    style: {
      fontFamily: "'Instrument Serif', serif",
      fontSize: 22,
      color: "var(--ink)",
      marginTop: 3
    }
  }, "Save a festival's street map"), React.createElement("div", {
    style: {
      fontSize: 12,
      color: "var(--ink)",
      opacity: 0.62,
      marginTop: 4,
      lineHeight: 1.4
    }
  }, "The street map, its labels and the published schedule, kept on this phone for when there is no signal. Satellite still needs a connection.")), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      width: 36,
      height: 36,
      borderRadius: 36,
      flexShrink: 0,
      cursor: "pointer",
      border: "1px solid var(--line-2)",
      background: "transparent",
      color: "var(--ink)",
      fontSize: 18
    }
  }, "×")), React.createElement("div", {
    style: {
      marginTop: 10
    }
  }, rows.map(e => {
    var c = e.config,
      m = packs[c.id],
      job = _packJobs[c.id];
    var status = _packStatus(m, {
      now,
      liveHash: live[c.id]
    });
    var what = e.available ? "Street map + schedule" : "Street map";
    var line, actions;
    if (job && job.running) {
      line = `Saving… ${job.total ? Math.round(job.done / job.total * 100) : 0}%`;
      actions = null;
    } else if (job && job.error) {
      line = m ? `Couldn't update (${job.error}). Your copy from ${_packFmtWhen(m.savedAt)} is unchanged.` : `Couldn't save (${job.error}).`;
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
    var shown = job && job.running ? "saving" : job && job.error ? "error" : status;
    var pct = job && job.running && job.total ? job.done / job.total : null;
    return React.createElement("div", {
      key: c.id,
      "data-pack-row": c.id,
      style: {
        padding: "12px 0",
        borderTop: "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10
      }
    }, React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 14,
        fontWeight: 600,
        color: "var(--ink)"
      }
    }, c.shortName || c.name, c.id === activeId && React.createElement("span", {
      style: {
        ...mono,
        fontSize: 8,
        color: "var(--ember-ink)",
        marginLeft: 6
      }
    }, "ACTIVE")), React.createElement("div", {
      "data-pack-status": shown,
      style: {
        fontSize: 12,
        color: "var(--ink)",
        opacity: 0.62,
        marginTop: 2,
        lineHeight: 1.35,
        overflowWrap: "anywhere"
      }
    }, line)), React.createElement("div", {
      style: {
        display: "flex",
        gap: 6
      }
    }, actions)), pct !== null && React.createElement("div", {
      role: "progressbar",
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Math.round(pct * 100),
      style: {
        height: 3,
        borderRadius: 3,
        background: "var(--line)",
        marginTop: 8,
        overflow: "hidden"
      }
    }, React.createElement("div", {
      style: {
        width: `${pct * 100}%`,
        height: "100%",
        background: "var(--ember)"
      }
    })));
  })), React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--ink)",
      opacity: 0.55,
      marginTop: 8,
      borderTop: "1px solid var(--line)",
      paddingTop: 10
    }
  }, Object.keys(packs).length ? `${Object.keys(packs).length} saved · ${_packFmtBytes(used)} on this phone` : "Nothing saved yet.", !online && " You're offline, so saving waits for a connection.")), plusOpen && React.createElement(PlusSheet, {
    feature: "offline festival maps",
    onClose: () => setPlusOpen(false)
  })), sheetHost());
}
function _validGps(g) {
  return !!g && Number.isFinite(g.lat) && Number.isFinite(g.lng) && Math.abs(g.lat) <= 90 && Math.abs(g.lng) <= 180;
}
function _momentPinsFor(moments, festivalId) {
  var out = [];
  for (var m of moments || []) {
    if (!m || !m.id || !m.artistId) continue;
    if (festivalId && m.festivalId && m.festivalId !== festivalId) continue;
    var g = m.parsedGps;
    if (!_validGps(g) || g.lat === 0 && g.lng === 0) continue;
    var accM = photoFixAccM(m);
    out.push({
      id: m.id,
      lat: g.lat,
      lng: g.lng,
      accM,
      acc: photoFixAccClass(accM),
      kind: m.kind === "video" ? "video" : "photo"
    });
  }
  return out;
}
function _momentPinsGeoJson(pins) {
  return {
    type: "FeatureCollection",
    features: (pins || []).map(p => ({
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [p.lng, p.lat]
      },
      properties: {
        id: p.id,
        kind: p.kind,
        acc: p.acc || "unknown"
      }
    }))
  };
}
var _ACC_RING_STEPS = 48;
function _momentAccRingsGeoJson(pins) {
  var R = 6371008.8,
    k = Math.PI / 180,
    features = [];
  for (var p of pins || []) {
    if (!(p && p.accM > 0) || p.acc === "unknown") continue;
    var dLat = p.accM / R / k,
      dLng = p.accM / (R * Math.cos(p.lat * k)) / k,
      ring = [];
    for (var i = 0; i <= _ACC_RING_STEPS; i++) {
      var a = 2 * Math.PI * (i % _ACC_RING_STEPS) / _ACC_RING_STEPS;
      ring.push([p.lng + dLng * Math.cos(a), p.lat + dLat * Math.sin(a)]);
    }
    features.push({
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [ring]
      },
      properties: {
        id: p.id,
        acc: p.acc,
        accM: p.accM
      }
    });
  }
  return {
    type: "FeatureCollection",
    features
  };
}
var _NO_PINS = Object.freeze([]);
function _mapMyMoments() {
  try {
    if (typeof _readMoments !== "function" || typeof _activeMoments !== "function") return [];
    var all = _activeMoments(_readMoments());
    var out = [];
    for (var n of Object.keys(all)) for (var m of all[n] || []) if (m) out.push(m);
    return out;
  } catch {
    return [];
  }
}
var MOMENT_PIN_SOURCE = "my-moments";
var MOMENT_PIN_CLUSTER = "my-moments-cluster";
var MOMENT_PIN_POINT = "my-moments-point";
var MOMENT_PIN_COUNT = "my-moments-count";
var MOMENT_ACC_SOURCE = "my-moments-acc";
var MOMENT_ACC_FILL = "my-moments-acc-fill";
var MOMENT_ACC_LINE = "my-moments-acc-line";
var MOMENT_ACC_LINE_COARSE = "my-moments-acc-line-coarse";
function _momentPinCountImage(label) {
  try {
    var text = String(label).slice(0, 5);
    var c = document.createElement("canvas");
    var w = 28 * 2 + text.length * 8 * 2,
      h = 28 * 2;
    c.width = w;
    c.height = h;
    var g = c.getContext("2d");
    g.fillStyle = "#ffffff";
    g.font = "700 26px -apple-system, system-ui, 'Helvetica Neue', Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, h / 2 + 1);
    return g.getImageData(0, 0, w, h);
  } catch {
    return null;
  }
}
function _addMomentPinLayers(map, pins, onTap) {
  if (!map.getSource(MOMENT_ACC_SOURCE)) {
    map.addSource(MOMENT_ACC_SOURCE, {
      type: "geojson",
      data: _momentAccRingsGeoJson(pins),
      maxzoom: 22
    });
  }
  if (!map.getLayer(MOMENT_ACC_FILL)) {
    map.addLayer({
      id: MOMENT_ACC_FILL,
      type: "fill",
      source: MOMENT_ACC_SOURCE,
      paint: {
        "fill-color": "#e85d2e",
        "fill-opacity": ["match", ["get", "acc"], "precise", 0.16, 0.07]
      }
    });
  }
  if (!map.getLayer(MOMENT_ACC_LINE)) {
    map.addLayer({
      id: MOMENT_ACC_LINE,
      type: "line",
      source: MOMENT_ACC_SOURCE,
      filter: ["==", ["get", "acc"], "precise"],
      paint: {
        "line-color": "#e85d2e",
        "line-width": 1.5,
        "line-opacity": 0.85
      }
    });
  }
  if (!map.getLayer(MOMENT_ACC_LINE_COARSE)) {
    map.addLayer({
      id: MOMENT_ACC_LINE_COARSE,
      type: "line",
      source: MOMENT_ACC_SOURCE,
      filter: ["==", ["get", "acc"], "coarse"],
      paint: {
        "line-color": "#e85d2e",
        "line-width": 1.5,
        "line-opacity": 0.7,
        "line-dasharray": [2, 2]
      }
    });
  }
  if (!map.getSource(MOMENT_PIN_SOURCE)) {
    map.addSource(MOMENT_PIN_SOURCE, {
      type: "geojson",
      data: _momentPinsGeoJson(pins),
      maxzoom: 22,
      cluster: true,
      clusterRadius: 36,
      clusterMaxZoom: 21
    });
  }
  if (!map.getLayer(MOMENT_PIN_CLUSTER)) {
    map.addLayer({
      id: MOMENT_PIN_CLUSTER,
      type: "circle",
      source: MOMENT_PIN_SOURCE,
      filter: ["has", "point_count"],
      paint: {
        "circle-color": "#e85d2e",
        "circle-radius": ["step", ["get", "point_count"], 16, 10, 19, 50, 23],
        "circle-stroke-width": 2,
        "circle-stroke-color": "#ffffff"
      }
    });
  }
  if (!map.getLayer(MOMENT_PIN_POINT)) {
    map.addLayer({
      id: MOMENT_PIN_POINT,
      type: "circle",
      source: MOMENT_PIN_SOURCE,
      filter: ["!", ["has", "point_count"]],
      paint: {
        "circle-color": ["match", ["get", "kind"], "video", "#7c3aed", "#e85d2e"],
        "circle-radius": 9,
        "circle-opacity": ["match", ["get", "acc"], "unknown", 0.55, 1],
        "circle-stroke-width": 2,
        "circle-stroke-color": ["match", ["get", "acc"], "unknown", "#1f2937", "#ffffff"]
      }
    });
  }
  if (!map.getLayer(MOMENT_PIN_COUNT)) {
    map.addLayer({
      id: MOMENT_PIN_COUNT,
      type: "symbol",
      source: MOMENT_PIN_SOURCE,
      filter: ["has", "point_count"],
      layout: {
        "icon-image": ["concat", "plur-pin-n-", ["get", "point_count_abbreviated"]],
        "icon-allow-overlap": true,
        "icon-ignore-placement": true
      }
    });
  }
  if (!map.__plurPinImages) {
    map.__plurPinImages = true;
    map.on("styleimagemissing", e => {
      var id = e && e.id;
      if (typeof id !== "string" || id.indexOf("plur-pin-n-") !== 0 || map.hasImage(id)) return;
      var img = _momentPinCountImage(id.slice("plur-pin-n-".length));
      if (img) {
        try {
          map.addImage(id, img, {
            pixelRatio: 2
          });
        } catch {}
      }
    });
  }
  if (map.__plurMomentTaps || typeof onTap !== "function") return;
  map.__plurMomentTaps = true;
  map.on("click", MOMENT_PIN_POINT, e => {
    var f = e.features && e.features[0];
    if (f && f.properties && f.properties.id) onTap([f.properties.id]);
  });
  map.on("click", MOMENT_PIN_CLUSTER, e => {
    var f = e.features && e.features[0];
    var src = map.getSource(MOMENT_PIN_SOURCE);
    if (!f || !src) return;
    Promise.resolve(src.getClusterLeaves(f.properties.cluster_id, 200, 0)).then(leaves => {
      var ids = (leaves || []).map(l => l.properties && l.properties.id).filter(Boolean);
      if (ids.length) onTap(ids);
    }).catch(() => {});
  });
  for (var id of [MOMENT_PIN_POINT, MOMENT_PIN_CLUSTER]) {
    map.on("mouseenter", id, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", id, () => {
      map.getCanvas().style.cursor = "";
    });
  }
}
function _lngLatOf(p) {
  var g = p && p.gps;
  if (_validGps(g)) return {
    lat: g.lat,
    lng: g.lng
  };
  var ll = mapToGps(p.x, p.y);
  return _validGps(ll) ? ll : {
    lat: FESTIVAL_CONFIG.gps.lat,
    lng: FESTIVAL_CONFIG.gps.lng
  };
}
function mapToGps(x, y) {
  if (!MAP_AFFINE) return {
    lat: FESTIVAL_CONFIG.gps.lat,
    lng: FESTIVAL_CONFIG.gps.lng
  };
  var A = MAP_AFFINE.x;
  var B = MAP_AFFINE.y;
  var det = A[0] * B[1] - A[1] * B[0];
  var lat = (B[1] * (x - A[2]) - A[1] * (y - B[2])) / det;
  var lng = (-B[0] * (x - A[2]) + A[0] * (y - B[2])) / det;
  return {
    lat,
    lng
  };
}
function _officialMapExtent(natW, natH) {
  if (!natW || !natH) return {
    x0: 0,
    y0: 0,
    x1: 100,
    y1: 100
  };
  var scale = Math.max(100 / natW, 100 / natH);
  var w = natW * scale,
    h = natH * scale;
  var x0 = (100 - w) / 2,
    y0 = (100 - h) / 2;
  return {
    x0,
    y0,
    x1: x0 + w,
    y1: y0 + h
  };
}
var _OFFICIAL_MAP_RASTER_PX = 2048;
var _imgDimsCache = {};
function _officialMapDims(src) {
  if (_imgDimsCache[src]) return _imgDimsCache[src];
  _imgDimsCache[src] = new Promise(resolve => {
    var im = new Image();
    im.onload = () => {
      var w = im.naturalWidth,
        h = im.naturalHeight;
      if (!w || !h) {
        resolve(null);
        return;
      }
      if (!/\.svg(\?|#|$)/i.test(src)) {
        resolve({
          w,
          h,
          url: src
        });
        return;
      }
      try {
        var k = _OFFICIAL_MAP_RASTER_PX / Math.max(w, h);
        var c = document.createElement("canvas");
        c.width = Math.round(w * k);
        c.height = Math.round(h * k);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        resolve({
          w,
          h,
          url: c.toDataURL("image/png")
        });
      } catch {
        resolve(null);
      }
    };
    im.onerror = () => resolve(null);
    im.src = src;
  });
  return _imgDimsCache[src];
}
function _geoPlateCorners(g) {
  var [w, s, e, n] = g.bounds;
  return [[w, n], [e, n], [e, s], [w, s]];
}
function _officialMapCorners(natW, natH) {
  var e = _officialMapExtent(natW, natH);
  var pt = (x, y) => {
    var {
      lat,
      lng
    } = mapToGps(x, y);
    return [lng, lat];
  };
  return [pt(e.x0, e.y0), pt(e.x1, e.y0), pt(e.x1, e.y1), pt(e.x0, e.y1)];
}
function RealMap({
  avatar,
  stages,
  crewFriends = [],
  saved = [],
  showHeat = false,
  showLabels = false,
  officialMap = true,
  compass = false,
  compassHeading = 0,
  selected,
  meetMode = false,
  meetTarget,
  onPickStage,
  onMapClick,
  onFatal,
  amenities = [],
  showAmenities = false,
  amenityFilter = null,
  controlRef,
  onViewChange,
  photoPins = _NO_PINS,
  onPhotoPin
}) {
  var containerRef = React.useRef(null);
  var mapRef = React.useRef(null);
  var stageMarkersRef = React.useRef({});
  var avatarMarkerRef = React.useRef(null);
  var avatarRef = React.useRef(avatar);
  avatarRef.current = avatar;
  var meetMarkerRef = React.useRef(null);
  var savedStarMarkersRef = React.useRef({});
  var friendMarkersRef = React.useRef({});
  var landmarkElsRef = React.useRef([]);
  var officialMapDimsRef = React.useRef(null);
  var officialMapFailedRef = React.useRef(false);
  var amenityElsRef = React.useRef([]);
  var amenityViewRef = React.useRef({
    show: showAmenities,
    filter: amenityFilter
  });
  var onViewChangeRef = React.useRef(onViewChange);
  onViewChangeRef.current = onViewChange;
  var selectedRef = React.useRef(selected);
  selectedRef.current = selected;
  var homeRef = React.useRef(null);
  var declutterRef = React.useRef(null);
  var styleSwitchRef = React.useRef(null);
  var officialMapRef = React.useRef(officialMap);
  var showLabelsRef = React.useRef(showLabels);
  var onPickStageRef = React.useRef(onPickStage);
  var onMapClickRef = React.useRef(onMapClick);
  var photoPinsRef = React.useRef(photoPins);
  var onPhotoPinRef = React.useRef(onPhotoPin);
  var meetModeRef = React.useRef(meetMode);
  var [loaded, setLoaded] = React.useState(false);
  var [err, setErr] = React.useState(null);
  var [attempt, setAttempt] = React.useState(0);
  var fatalRef = React.useRef(false);
  var loadedRef = React.useRef(false);
  var tileErrRef = React.useRef(0);
  var _fatalNow = React.useCallback(why => {
    if (fatalRef.current) return;
    fatalRef.current = true;
    console.warn("[plursky-map] fatal — falling back to SVG map:", why);
    if (FESTIVAL_CONFIG.mapMode === "real") setErr(prev => prev || (typeof why === "string" ? why : "Map unavailable"));
    try {
      onFatal?.(typeof why === "string" ? why : null);
    } catch {}
  }, [onFatal]);
  var [packMode, setPackMode] = React.useState(false);
  var packModeRef = React.useRef(false);
  var _fatal = React.useCallback(why => {
    if (fatalRef.current) return;
    if (mapRef.current && !packModeRef.current && _packMirror()[FESTIVAL_CONFIG.id]) {
      packModeRef.current = true;
      setPackMode(true);
      tileErrRef.current = 0;
      setErr(null);
      _packStyleFor(FESTIVAL_CONFIG.id).then(st => {
        if (!st || !mapRef.current) {
          _fatalNow(why);
          return;
        }
        mapRef.current.setStyle(st);
        setTimeout(() => {
          if (!loadedRef.current) _fatalNow(why);
        }, 8000);
      }, () => _fatalNow(why));
      return;
    }
    var ground = mapRef.current && !packModeRef.current && FESTIVAL_CONFIG.mapMode === "real" ? _groundStyle() : null;
    if (ground) {
      packModeRef.current = "ground";
      setPackMode("ground");
      tileErrRef.current = 0;
      setErr(null);
      mapRef.current.setStyle(ground);
      setTimeout(() => {
        if (!loadedRef.current) _fatalNow(why);
      }, 8000);
      return;
    }
    _fatalNow(why);
  }, [_fatalNow]);
  React.useEffect(() => {
    if (packMode !== "ground") return;
    var back = () => {
      packModeRef.current = false;
      setPackMode(false);
      setErr(null);
      fatalRef.current = false;
      loadedRef.current = false;
      tileErrRef.current = 0;
      setAttempt(a => a + 1);
    };
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [packMode]);
  var [styleKey, setStyleKey] = React.useState(() => {
    try {
      return localStorage.getItem("plursky_real_map_style") || "satellite";
    } catch {
      return "satellite";
    }
  });
  var styleKeyRef = React.useRef(styleKey),
    shownStyleRef = React.useRef(null);
  styleKeyRef.current = styleKey;
  var _applyLandmarkVisibility = React.useCallback(() => {
    var vis = showLabelsRef.current ? "" : "none";
    landmarkElsRef.current.forEach(el => {
      el.style.display = vis;
    });
  }, []);
  React.useEffect(() => {
    showLabelsRef.current = showLabels;
    _applyLandmarkVisibility();
  }, [showLabels, _applyLandmarkVisibility]);
  React.useEffect(() => {
    officialMapRef.current = officialMap;
    var map = mapRef.current;
    if (!map || !map.getLayer?.("official-map")) return;
    try {
      map.setLayoutProperty("official-map", "visibility", officialMap ? "visible" : "none");
    } catch {}
  }, [officialMap]);
  var _applyAmenityVisibility = React.useCallback(() => {
    var {
      show,
      filter,
      meet
    } = amenityViewRef.current;
    amenityElsRef.current.forEach(({
      el,
      type
    }) => {
      el.style.display = show && !meet && (!filter || type === filter) ? "" : "none";
    });
  }, []);
  React.useEffect(() => {
    amenityViewRef.current = {
      show: showAmenities,
      filter: amenityFilter,
      meet: meetMode
    };
    _applyAmenityVisibility();
    declutterRef.current?.();
  }, [showAmenities, amenityFilter, meetMode, _applyAmenityVisibility]);
  React.useEffect(() => {
    onPickStageRef.current = onPickStage;
  }, [onPickStage]);
  React.useEffect(() => {
    onPhotoPinRef.current = onPhotoPin;
  }, [onPhotoPin]);
  React.useEffect(() => {
    photoPinsRef.current = photoPins;
    var src = mapRef.current && mapRef.current.getSource(MOMENT_PIN_SOURCE);
    if (src) {
      try {
        src.setData(_momentPinsGeoJson(photoPins));
      } catch {}
    }
    var acc = mapRef.current && mapRef.current.getSource(MOMENT_ACC_SOURCE);
    if (acc) {
      try {
        acc.setData(_momentAccRingsGeoJson(photoPins));
      } catch {}
    }
  }, [photoPins]);
  React.useEffect(() => {
    onMapClickRef.current = onMapClick;
  }, [onMapClick]);
  React.useEffect(() => {
    meetModeRef.current = meetMode;
  }, [meetMode]);
  React.useEffect(() => {
    _ensureRealMapStyles();
    var cancelled = false;
    var offline = typeof navigator !== "undefined" && navigator.onLine === false;
    var saved = !!_packMirror()[FESTIVAL_CONFIG.id];
    var ground = offline && !saved && FESTIVAL_CONFIG.mapMode === "real" ? _groundStyle() : null;
    if (offline && !saved && !ground) {
      console.warn("[plursky-map] offline at mount — skipping RealMap");
      _fatal("No network connection");
      return () => {};
    }
    if (offline) {
      packModeRef.current = ground ? "ground" : true;
      setPackMode(packModeRef.current);
    }
    var bootTimer = setTimeout(() => {
      if (!loadedRef.current && !fatalRef.current) _fatal("Real map timed out");
    }, 12000);
    var markMapUsable = () => {
      if (cancelled || loadedRef.current) return;
      loadedRef.current = true;
      clearTimeout(bootTimer);
      setLoaded(true);
      try {
        window.__plurskyRealMap = mapRef.current;
      } catch {}
    };
    _mapLog("[plursky-map] RealMap useEffect — calling _loadMapLibre()");
    _loadMapLibre().then(async maplibregl => {
      _mapLog("[plursky-map] _loadMapLibre resolved — MapLibre loaded");
      _ensurePackProtocol(maplibregl);
      var packStyle = packModeRef.current === "ground" ? _groundStyle() : packModeRef.current ? await _packStyleFor(FESTIVAL_CONFIG.id).catch(() => null) : null;
      if (cancelled || !containerRef.current) {
        console.warn("[plursky-map] aborted post-load: cancelled=" + cancelled + " hasContainer=" + !!containerRef.current);
        return;
      }
      if (packModeRef.current && !packStyle) {
        _fatalNow("No network connection");
        return;
      }
      var center = FESTIVAL_CONFIG.gps;
      var initialStyle = REAL_MAP_STYLES[styleKeyRef.current] || REAL_MAP_STYLES.stylized;
      shownStyleRef.current = styleKeyRef.current;
      var map = new maplibregl.Map({
        container: containerRef.current,
        style: packStyle || initialStyle.style || initialStyle.url,
        center: [center.lng, center.lat],
        zoom: 16.2,
        pitch: 55,
        bearing: 0,
        attributionControl: false
      });
      map.addControl(new maplibregl.AttributionControl({
        compact: true
      }), "bottom-right");
      mapRef.current = map;
      map.on("sourcedata", e => {
        if (e?.dataType === "source" && e?.tile) markMapUsable();
      });
      map.once("idle", markMapUsable);
      var _shapePolygon = (lat, lng, opts) => {
        var EARTH = 6378137;
        var out = [];
        var lngScale = 1 / Math.cos(lat * Math.PI / 180);
        var rot = (opts.rot || 0) * Math.PI / 180;
        var ax = opts.aspect && opts.aspect[0] || 1;
        var ay = opts.aspect && opts.aspect[1] || 1;
        var innerMult = opts.altInner;
        for (var i = 0; i <= opts.sides; i++) {
          var a = i / opts.sides * 2 * Math.PI + rot;
          var r = innerMult != null && i % 2 === 1 ? opts.radius * innerMult : opts.radius;
          var dx = r * Math.cos(a) * ax;
          var dy = r * Math.sin(a) * ay;
          var dLat = dy / EARTH * (180 / Math.PI);
          var dLng = dx / EARTH * (180 / Math.PI) * lngScale;
          out.push([lng + dLng, lat + dLat]);
        }
        return [out];
      };
      var SUB_LANDMARKS = REAL_MAP_PLACES_CHECKED ? FESTIVAL_CONFIG.landmarks || [] : [];
      var STAGE_3D_DESIGN = {
        kinetic: {
          sides: 16,
          radius: 40,
          height: 32,
          rot: 0,
          altInner: 0.42
        },
        quantum: {
          sides: 3,
          radius: 30,
          height: 22,
          rot: 30
        },
        bionic: {
          sides: 24,
          radius: 24,
          height: 16,
          rot: 0
        },
        stereo: {
          sides: 12,
          radius: 22,
          height: 14,
          rot: 15,
          altInner: 0.55
        },
        cosmic: {
          sides: 12,
          radius: 28,
          height: 18,
          rot: 0,
          altInner: 0.62
        },
        neon: {
          sides: 6,
          radius: 26,
          height: 16,
          rot: 0
        },
        waste: {
          sides: 16,
          radius: 24,
          height: 18,
          rot: 0,
          altInner: 0.62
        },
        basspod: {
          sides: 4,
          radius: 22,
          height: 16,
          rot: 45
        },
        circuit: {
          sides: 4,
          radius: 30,
          height: 22,
          rot: 0,
          aspect: [1.4, 0.9]
        }
      };
      var _designFor = id => STAGE_3D_DESIGN[id] || {
        sides: 24,
        radius: 22,
        height: 16,
        rot: 0
      };
      var stagesExtrusionData = selectedId => {
        var feats = [];
        stages.forEach(s => {
          var {
            lat,
            lng
          } = mapToGps(s.x, s.y);
          var d = _designFor(s.id);
          var sel = s.id === selectedId;
          var r = d.radius * (sel ? 1.2 : 1.0);
          var h = d.height * (sel ? 1.6 : 1.0);
          var baseH = Math.max(8, h * 0.18);
          feats.push({
            type: "Feature",
            properties: {
              id: s.id,
              tier: "base",
              color: s.color,
              height: baseH,
              base: 0,
              opacity: sel ? 0.5 : 0.42
            },
            geometry: {
              type: "Polygon",
              coordinates: _shapePolygon(lat, lng, {
                sides: 8,
                radius: r * 1.45,
                rot: 22.5
              })
            }
          });
          feats.push({
            type: "Feature",
            properties: {
              id: s.id,
              tier: "main",
              color: s.color,
              height: h,
              base: baseH,
              opacity: sel ? 0.95 : 0.85
            },
            geometry: {
              type: "Polygon",
              coordinates: _shapePolygon(lat, lng, {
                sides: d.sides,
                radius: r,
                rot: d.rot,
                altInner: d.altInner,
                aspect: d.aspect
              })
            }
          });
        });
        return {
          type: "FeatureCollection",
          features: feats
        };
      };
      var grandstandFeature = () => {
        if (!FESTIVAL_CONFIG.venue?.ovalBounds) return null;
        var b = FESTIVAL_CONFIG.venue.ovalBounds;
        var inset = 0.0008;
        return {
          type: "Feature",
          properties: {
            color: "var(--signal-ink)",
            height: 22
          },
          geometry: {
            type: "Polygon",
            coordinates: [[[b.west - inset, b.north + inset], [b.east + inset, b.north + inset], [b.east + inset, b.south - inset], [b.west - inset, b.south - inset], [b.west - inset, b.north + inset]], [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south], [b.west, b.north]]]
          }
        };
      };
      var applyPlurskyPalette = () => {
        try {
          var layers = map.getStyle().layers || [];
          var NIGHT = {
            ground: "#121A1B",
            water: "#16303A",
            park: "#16231F",
            building: "#26393A",
            major: "#50696B",
            mid: "#3B4F51",
            minor: "#2A3A3C",
            text: "#A9BBBA"
          };
          var set = (id, k, v) => {
            try {
              map.setPaintProperty(id, k, v);
            } catch {}
          };
          layers.forEach(lyr => {
            var id = lyr.id || "";
            if (lyr.type === "background") set(id, "background-color", NIGHT.ground);
            if (/water|river|ocean|lake/i.test(id) && lyr.type === "fill") set(id, "fill-color", NIGHT.water);
            if (/(park|landuse|landcover|natural|grass|wood|forest)/i.test(id) && lyr.type === "fill") {
              set(id, "fill-color", NIGHT.park);
              set(id, "fill-opacity", 0.6);
            }
            if (lyr.type === "fill-extrusion" && /building/i.test(id)) {
              try {
                map.setLayoutProperty(id, "visibility", "visible");
              } catch {}
              set(id, "fill-extrusion-color", NIGHT.building);
              set(id, "fill-extrusion-opacity", 0.8);
            } else if (/(building|parking|housenum)/i.test(id) && lyr.type === "fill") {
              try {
                map.setLayoutProperty(id, "visibility", "none");
              } catch {}
            }
            if (lyr.type === "line" && /road|highway|street|motorway|primary|secondary|tertiary|service|bridge|tunnel|path/i.test(id)) {
              if (/rail|path|pedestrian/i.test(id)) {
                try {
                  map.setLayoutProperty(id, "visibility", "none");
                } catch {}
                return;
              }
              var c = /casing/i.test(id) ? NIGHT.ground : /motorway|primary|trunk/.test(id) ? NIGHT.major : /secondary|tertiary/.test(id) ? NIGHT.mid : NIGHT.minor;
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
      var edcClipFeature = () => {
        if (!FESTIVAL_CONFIG.venue?.festivalBounds) return null;
        var b = FESTIVAL_CONFIG.venue.festivalBounds;
        return {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [[[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]], [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south], [b.west, b.north]]]
          }
        };
      };
      var _footprintRing = () => {
        var fp = FESTIVAL_CONFIG.venue?.footprint;
        if (!fp?.length || fp.length < 3) return null;
        var ring = fp.map(([lat, lng]) => [lng, lat]);
        var [f0, fN] = [ring[0], ring[ring.length - 1]];
        if (f0[0] !== fN[0] || f0[1] !== fN[1]) ring.push([f0[0], f0[1]]);
        return ring;
      };
      var _boundsRing = () => {
        var b = FESTIVAL_CONFIG.venue?.festivalBounds;
        if (!b) return null;
        return [[b.west, b.north], [b.east, b.north], [b.east, b.south], [b.west, b.south], [b.west, b.north]];
      };
      var festivalFootprint = () => {
        var ring = _footprintRing() || _boundsRing();
        if (!ring) return null;
        return {
          type: "Feature",
          geometry: {
            type: "Polygon",
            coordinates: [ring]
          }
        };
      };
      var _safeLayer = (id, fn) => {
        try {
          fn();
        } catch (e) {
          console.error(`[plursky-map] layer "${id}" failed:`, e);
        }
      };
      var setupOverlayLayers = () => {
        _mapLog("[plursky-map] setupOverlayLayers START — stages count:", stages?.length || 0);
        if (stages && stages.length) {
          var s0 = stages[0];
          var ll = mapToGps(s0.x, s0.y);
          _mapLog(`[plursky-map] stage[0] = id:${s0.id} svg(${s0.x},${s0.y}) → lat:${ll?.lat?.toFixed(5)} lng:${ll?.lng?.toFixed(5)}`);
        }
        applyPlurskyPalette();
        _safeLayer("outside-mask", () => {
          if (FESTIVAL_CONFIG.mapMode === "real" && !(_footprintRing() && FESTIVAL_CONFIG.venue?.footprintIsGrounds === true)) return;
          var _hole = _footprintRing() || _boundsRing();
          if (!_hole) return;
          var _maskFeature = () => {
            var xs = _hole.map(p => p[0]),
              ys = _hole.map(p => p[1]);
            var cx = (Math.min(...xs) + Math.max(...xs)) / 2;
            var cy = (Math.min(...ys) + Math.max(...ys)) / 2;
            var big = 0.02;
            return {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [[[cx - big, cy - big], [cx + big, cy - big], [cx + big, cy + big], [cx - big, cy + big], [cx - big, cy - big]], _hole]
              }
            };
          };
          if (!map.getSource("outside-mask")) {
            map.addSource("outside-mask", {
              type: "geojson",
              data: _maskFeature()
            });
          }
          if (!map.getLayer("outside-mask")) {
            map.addLayer({
              id: "outside-mask",
              type: "fill",
              source: "outside-mask",
              paint: {
                "fill-color": "#121A1B",
                "fill-opacity": 0.97,
                "fill-antialias": true
              }
            });
          }
        });
        _safeLayer("festival-floor", () => {
          var fp = festivalFootprint();
          if (!fp) return;
          if (!map.getSource("festival-floor")) {
            map.addSource("festival-floor", {
              type: "geojson",
              data: fp
            });
          }
          if (!map.getLayer("festival-floor")) {
            map.addLayer({
              id: "festival-floor",
              type: "fill",
              source: "festival-floor",
              paint: {
                "fill-color": "#1a1030",
                "fill-opacity": 0.30,
                "fill-antialias": true
              }
            });
          }
        });
        _safeLayer("venue-line", () => {
          var ring = !stages.length && _footprintRing();
          if (!ring) return;
          if (!map.getSource("venue-line")) map.addSource("venue-line", {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: {
                type: "Polygon",
                coordinates: [ring]
              }
            }
          });
          if (!map.getLayer("venue-fill")) map.addLayer({
            id: "venue-fill",
            type: "fill",
            source: "venue-line",
            paint: {
              "fill-color": VENUE_GLOW,
              "fill-opacity": 0.14
            }
          });
          if (!map.getLayer("venue-glow")) map.addLayer({
            id: "venue-glow",
            type: "line",
            source: "venue-line",
            layout: {
              "line-join": "round"
            },
            paint: {
              "line-color": VENUE_GLOW,
              "line-width": 14,
              "line-blur": 12,
              "line-opacity": 0.55
            }
          });
          if (!map.getLayer("venue-line")) map.addLayer({
            id: "venue-line",
            type: "line",
            source: "venue-line",
            layout: {
              "line-join": "round"
            },
            paint: {
              "line-color": VENUE_GLOW,
              "line-width": 2.5
            }
          });
        });
        var stageZonesData = () => ({
          type: "FeatureCollection",
          features: stages.map(s => {
            var {
              lat,
              lng
            } = mapToGps(s.x, s.y);
            return {
              type: "Feature",
              properties: {
                id: s.id,
                color: s.color
              },
              geometry: {
                type: "Polygon",
                coordinates: _shapePolygon(lat, lng, {
                  sides: 36,
                  radius: 70
                })
              }
            };
          })
        });
        var _addOfficialMap = () => {
          if (!ART_GEOREF && (FESTIVAL_CONFIG.mapStyle !== "image-overlay" || !FESTIVAL_CONFIG.mapImage)) return;
          if (!MAP_AFFINE && !ART_GEOREF) return;
          if (officialMapFailedRef.current) return;
          var dims = officialMapDimsRef.current;
          if (!dims) return;
          var src = dims.url || OFFICIAL_MAP_SRC;
          var coordinates = ART_GEOREF ? _geoPlateCorners(ART_GEOREF) : _officialMapCorners(dims.w, dims.h);
          if (!map.getSource("official-map")) {
            map.addSource("official-map", {
              type: "image",
              url: src,
              coordinates
            });
          } else {
            try {
              map.getSource("official-map").setCoordinates(coordinates);
            } catch {}
          }
          if (!map.getLayer("official-map")) {
            var below = ["stage-zones", "plaza", "route-line", "stages-3d"].find(id => map.getLayer(id));
            map.addLayer({
              id: "official-map",
              type: "raster",
              source: "official-map",
              layout: {
                visibility: officialMapRef.current ? "visible" : "none"
              },
              paint: {
                "raster-opacity": POSTER_TIER === "checked" ? FESTIVAL_CONFIG.mapTheme === "park" ? 0.92 : 0.78 : POSTER_TIER === "fitted" ? POSTER_OPACITY_FITTED : POSTER_OPACITY_UNCHECKED,
                "raster-fade-duration": 0,
                "raster-resampling": "linear"
              }
            }, below);
            _mapLog("[plursky-map] official-map added", src, dims.w + "x" + dims.h, below ? "below " + below : "(top — no overlay layers yet)");
          }
        };
        _safeLayer("official-map", _addOfficialMap);
        if (!officialMapDimsRef.current && (FESTIVAL_CONFIG.mapImage || ART_GEOREF)) {
          _officialMapDims(OFFICIAL_MAP_SRC).then(d => {
            if (cancelled || !d || !mapRef.current) return;
            officialMapDimsRef.current = d;
            _safeLayer("official-map", _addOfficialMap);
          });
        }
        _safeLayer("stage-zones", () => {
          var _zd = stageZonesData();
          _mapLog("[plursky-map] stage-zones features:", _zd.features.length, "first poly verts:", _zd.features[0]?.geometry?.coordinates?.[0]?.length || 0);
          if (!map.getSource("stage-zones")) {
            map.addSource("stage-zones", {
              type: "geojson",
              data: _zd
            });
          }
          if (!map.getLayer("stage-zones")) {
            map.addLayer({
              id: "stage-zones",
              source: "stage-zones",
              type: "fill",
              paint: {
                "fill-color": ["get", "color"],
                "fill-opacity": 0.20,
                "fill-antialias": true
              }
            });
          }
        });
        var _centroidLatLng = (() => {
          var pts = stages.map(s => mapToGps(s.x, s.y));
          var lat = pts.reduce((sum, p) => sum + p.lat, 0) / pts.length;
          var lng = pts.reduce((sum, p) => sum + p.lng, 0) / pts.length;
          return {
            lat,
            lng
          };
        })();
        var plazaData = () => ({
          type: "Feature",
          properties: {
            name: "Daisy Lane"
          },
          geometry: {
            type: "Polygon",
            coordinates: _shapePolygon(_centroidLatLng.lat, _centroidLatLng.lng, {
              sides: 8,
              radius: 22
            })
          }
        });
        _safeLayer("plaza", () => {
          if (!stages.length) return;
          if (!map.getSource("plaza")) {
            map.addSource("plaza", {
              type: "geojson",
              data: plazaData()
            });
          }
          if (!map.getLayer("plaza")) {
            map.addLayer({
              id: "plaza",
              source: "plaza",
              type: "fill",
              paint: {
                "fill-color": "#e85d2e",
                "fill-opacity": 0.18,
                "fill-antialias": true
              }
            });
          }
          if (!map.getLayer("plaza-stroke")) {
            map.addLayer({
              id: "plaza-stroke",
              source: "plaza",
              type: "line",
              paint: {
                "line-color": "#e85d2e",
                "line-width": 1.5,
                "line-opacity": 0.55
              }
            });
          }
        });
        if (!map.getSource("crowd-heat")) {
          map.addSource("crowd-heat", {
            type: "geojson",
            data: {
              type: "FeatureCollection",
              features: []
            }
          });
        }
        if (!map.getLayer("crowd-heat")) {
          map.addLayer({
            id: "crowd-heat",
            source: "crowd-heat",
            type: "heatmap",
            layout: {
              visibility: "none"
            },
            paint: {
              "heatmap-weight": ["interpolate", ["linear"], ["get", "density"], 0, 0, 1, 1],
              "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 14, 1.0, 17, 2.8],
              "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(0,0,0,0)", 0.2, "rgba(251,191,36,0.35)", 0.5, "rgba(249,115,22,0.65)", 0.8, "rgba(239,68,68,0.85)", 1.0, "rgba(239,68,68,0.95)"],
              "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 14, 26, 17, 78],
              "heatmap-opacity": 0.72
            }
          });
        }
        _safeLayer("stages-3d", () => {
          var _sd = stagesExtrusionData(null);
          _mapLog("[plursky-map] stages-3d features:", _sd.features.length);
          if (!map.getSource("stages-3d")) {
            map.addSource("stages-3d", {
              type: "geojson",
              data: _sd
            });
          }
          if (!map.getLayer("stages-3d-base")) {
            map.addLayer({
              id: "stages-3d-base",
              source: "stages-3d",
              type: "fill-extrusion",
              filter: ["==", ["get", "tier"], "base"],
              paint: {
                "fill-extrusion-color": ["get", "color"],
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-base": ["get", "base"],
                "fill-extrusion-opacity": 0.45
              }
            });
          }
          if (!map.getLayer("stages-3d")) {
            map.addLayer({
              id: "stages-3d",
              source: "stages-3d",
              type: "fill-extrusion",
              filter: ["==", ["get", "tier"], "main"],
              paint: {
                "fill-extrusion-color": ["get", "color"],
                "fill-extrusion-height": ["get", "height"],
                "fill-extrusion-base": ["get", "base"],
                "fill-extrusion-opacity": 0.88
              }
            });
            map.on("click", "stages-3d", e => {
              var f = e.features && e.features[0];
              if (f && onPickStageRef.current) onPickStageRef.current(f.properties.id);
            });
            map.on("mouseenter", "stages-3d", () => {
              map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "stages-3d", () => {
              map.getCanvas().style.cursor = "";
            });
          }
        });
        var _top = ["outside-mask", "festival-floor", "venue-fill", "venue-glow", "venue-line", "stage-zones", "plaza", "plaza-stroke", "stages-3d-base", "stages-3d", "route", MOMENT_ACC_FILL, MOMENT_ACC_LINE, MOMENT_ACC_LINE_COARSE, MOMENT_PIN_CLUSTER, MOMENT_PIN_POINT, MOMENT_PIN_COUNT].filter(id => map.getLayer(id));
        var _order = (() => {
          try {
            return (map.getStyle().layers || []).map(l => l.id);
          } catch {
            return [];
          }
        })();
        var _tail = _order.slice(_order.length - _top.length);
        if (_top.some((id, i) => _tail[i] !== id)) _top.forEach(id => {
          try {
            map.moveLayer(id);
          } catch (e) {
            console.error(`[plursky-map] moveLayer "${id}" failed:`, e);
          }
        });
        try {
          var existing = (map.getStyle().layers || []).filter(l => /festival|stage|plaza|route/.test(l.id)).map(l => `${l.id}(${l.type})`);
          _mapLog("[plursky-map] my layers after setup:", existing.join(", ") || "(none)");
        } catch (e) {
          console.error("[plursky-map] getStyle failed:", e);
        }
        _mapLog("[plursky-map] setupOverlayLayers END");
        if (!map.getSource("route")) {
          map.addSource("route", {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: []
              }
            }
          });
        }
        if (!map.getLayer("route")) {
          map.addLayer({
            id: "route",
            type: "line",
            source: "route",
            layout: {
              "line-cap": "round",
              "line-join": "round"
            },
            paint: {
              "line-color": "#e85d2e",
              "line-width": 4,
              "line-opacity": 0.9,
              "line-dasharray": [2, 1.5]
            }
          });
        }
        _safeLayer(MOMENT_PIN_SOURCE, () => _addMomentPinLayers(map, photoPinsRef.current, ids => {
          if (onPhotoPinRef.current) onPhotoPinRef.current(ids);
        }));
        try {
          (map.getStyle().layers || []).forEach(lyr => {
            if (lyr.type !== "symbol" || lyr.id === MOMENT_PIN_COUNT) return;
            var street = /^highway-name-(major|minor)/.test(lyr.id) && !map.getLayer("outside-mask") && POSTER_TIER === "none";
            map.setLayoutProperty(lyr.id, "visibility", street ? "visible" : "none");
          });
        } catch {}
      };
      map.on("load", () => {
        _mapLog("[plursky-map] map.on('load') fired");
        if (cancelled) return;
        SUB_LANDMARKS.forEach(lm => {
          var {
            lat,
            lng
          } = mapToGps(lm.x, lm.y);
          var el = document.createElement("div");
          el.style.cssText = "font-family:'Geist Mono',monospace;font-weight:700;" + "font-size:9px;letter-spacing:1.4px;white-space:nowrap;" + `color:${lm.color};` + "text-shadow:0 1px 6px rgba(0,0,0,0.85);" + "pointer-events:none;" + `transform:rotate(${lm.rot}deg);`;
          el.textContent = lm.label;
          landmarkElsRef.current.push(el);
          new maplibregl.Marker({
            element: el,
            anchor: "center"
          }).setLngLat([lng, lat]).addTo(map);
        });
        _applyLandmarkVisibility();
        amenities.forEach(a => {
          var {
            lat,
            lng
          } = mapToGps(a.x, a.y);
          var cfg = AMENITY_STYLE[a.type] || {
            color: "var(--paper)",
            ink: "var(--ink)",
            letter: ""
          };
          var el = document.createElement("div");
          el.setAttribute("data-realmap-amenity", a.type);
          el.style.cssText = "width:22px;height:22px;border-radius:999px;box-sizing:border-box;" + "display:flex;align-items:center;justify-content:center;" + `background:${cfg.color};color:${cfg.ink || "var(--paper)"};` + "border:2.5px solid #fff;font:900 12px/1 'Geist Mono',monospace;" + "box-shadow:0 0 0 1px rgba(0,0,0,0.55),0 2px 6px rgba(0,0,0,0.5);pointer-events:none;";
          el.textContent = cfg.letter || "";
          amenityElsRef.current.push({
            el,
            type: a.type
          });
          new maplibregl.Marker({
            element: el,
            anchor: "center"
          }).setLngLat([lng, lat]).addTo(map);
        });
        _applyAmenityVisibility();
        stages.forEach(s => {
          var {
            lat,
            lng
          } = mapToGps(s.x, s.y);
          var pill = document.createElement("div");
          pill.style.cssText = "background:rgba(247,237,224,0.96);color:#1a120d;" + `border:2px solid ${s.color};` + "padding:4px 11px;border-radius:999px;" + "font-family:'Geist Mono',monospace;font-size:10.5px;" + "letter-spacing:1.1px;font-weight:800;white-space:nowrap;" + "box-shadow:0 4px 12px rgba(0,0,0,0.45);" + "pointer-events:auto;cursor:pointer;" + "transform:translate(0,-44px);";
          pill.textContent = s.name.toUpperCase();
          pill.setAttribute("data-realmap-stage", s.id);
          pill.onclick = () => onPickStageRef.current && onPickStageRef.current(s.id);
          stageMarkersRef.current[s.id] = new maplibregl.Marker({
            element: pill,
            anchor: "center"
          }).setLngLat([lng, lat]).addTo(map);
        });
        _mapLog("[plursky-map] stage name pills added:", stages.length);
        var _venueName = FESTIVAL_CONFIG.venue?.name;
        var _venueRing = _footprintRing();
        if (!stages.length && _venueName && POSTER_TIER === "none") {
          var xs = _venueRing ? _venueRing.map(p => p[0]) : [FESTIVAL_CONFIG.gps?.lng ?? 0],
            ys = _venueRing ? _venueRing.map(p => p[1]) : [FESTIVAL_CONFIG.gps?.lat ?? 0];
          var el = document.createElement("div");
          el.setAttribute("data-realmap-venue", "");
          el.style.cssText = "max-width:200px;padding:7px 13px;border-radius:999px;background:rgba(18,26,27,0.94);color:#F2F2EA;text-align:center;" + `box-shadow:inset 0 0 0 1.5px ${VENUE_GLOW},0 6px 18px rgba(0,0,0,0.45);font:700 14px/1.2 var(--f-ui);pointer-events:none;`;
          el.textContent = _venueName;
          new maplibregl.Marker({
            element: el,
            anchor: "center"
          }).setLngLat([(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]).addTo(map);
        }
        var home = {
          center: map.getCenter(),
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: 0
        };
        var grounds = stages.length >= 2 ? [] : _groundsLngLats(FESTIVAL_CONFIG);
        if (stages.length >= 2 || grounds.length >= 2) {
          var b = new maplibregl.LngLatBounds();
          if (stages.length >= 2) stages.forEach(s => {
            var {
              lat,
              lng
            } = mapToGps(s.x, s.y);
            b.extend([lng, lat]);
          });else grounds.forEach(ll => b.extend(ll));
          var box = containerRef.current?.getBoundingClientRect();
          var pad = stages.length >= 2 || photoPinsRef.current.length ? {
            top: 150,
            bottom: 150,
            left: 95,
            right: 105
          } : {
            top: 120,
            bottom: 140,
            left: 60,
            right: 56
          };
          var cam = box && box.width > pad.left + pad.right + 40 && box.height > pad.top + pad.bottom + 40 ? map.cameraForBounds(b, {
            padding: pad,
            bearing: 0
          }) : null;
          if (cam) {
            home.center = cam.center;
            home.zoom = Math.min(cam.zoom, 17.5);
            home.pitch = OPENING_PITCH_PINNED;
          }
          map.jumpTo(home);
        }
        var lim = _realMapPanLimit(FESTIVAL_CONFIG, maplibregl);
        if (lim) {
          lim.extend(map.getBounds());
          map.setMaxBounds(lim);
        }
        homeRef.current = {
          center: map.getCenter(),
          zoom: map.getZoom(),
          pitch: map.getPitch(),
          bearing: 0
        };
        var _declutter = () => {
          var av = amenityViewRef.current;
          if (av.show && av.filter && !av.meet && amenities.some(a => a.type === av.filter)) {
            Object.values(stageMarkersRef.current).forEach(m => {
              m.getElement().style.visibility = "hidden";
            });
            return;
          }
          var taken = [];
          var sw = styleSwitchRef.current?.getBoundingClientRect();
          if (sw && sw.width) taken.push(sw);
          var sel = selectedRef.current;
          var order = stages.filter(s => s.id === sel).concat(stages.filter(s => s.id !== sel));
          var GAP = 4;
          order.forEach(s => {
            var el = stageMarkersRef.current[s.id]?.getElement();
            if (!el) return;
            var r = el.getBoundingClientRect();
            var hit = taken.some(t => r.left < t.right + GAP && r.right > t.left - GAP && r.top < t.bottom + GAP && r.bottom > t.top - GAP);
            el.style.visibility = hit ? "hidden" : "";
            if (!hit) taken.push(r);
          });
        };
        var _declutterQueued = false;
        declutterRef.current = () => {
          if (_declutterQueued) return;
          _declutterQueued = true;
          requestAnimationFrame(() => {
            _declutterQueued = false;
            if (!cancelled) _declutter();
          });
        };
        map.on("move", declutterRef.current);
        declutterRef.current();
        var _reportView = () => {
          var h = homeRef.current,
            z = map.getZoom(),
            c = map.getCenter();
          var atHome = !!h && Math.abs(z - h.zoom) < 0.05 && Math.abs(map.getPitch() - h.pitch) < 1 && Math.abs(map.getBearing()) < 1 && distMiles(c.lat, c.lng, h.center.lat, h.center.lng) * 1609.34 < 5;
          try {
            onViewChangeRef.current?.({
              atMin: z <= map.getMinZoom() + 0.01,
              atMax: z >= map.getMaxZoom() - 0.01,
              atHome
            });
          } catch {}
        };
        map.on("moveend", _reportView);
        _reportView();
        if (controlRef) controlRef.current = {
          zoomIn: () => map.zoomIn(),
          zoomOut: () => map.zoomOut(),
          reset: () => {
            if (homeRef.current) map.flyTo({
              ...homeRef.current,
              duration: 600,
              essential: true
            });
          }
        };
        var avWrap = document.createElement("div");
        avWrap.style.cssText = "position:relative;width:18px;height:18px;pointer-events:none;";
        var halo = document.createElement("div");
        halo.className = "plursky-avatar-halo";
        var avDot = document.createElement("div");
        avDot.style.cssText = "position:absolute;inset:0;border-radius:999px;" + "background:#f59a36;border:2px solid rgba(255,255,255,0.95);" + "box-shadow:0 0 16px rgba(245,154,54,0.9),0 2px 6px rgba(0,0,0,0.5);";
        avWrap.appendChild(halo);
        avWrap.appendChild(avDot);
        var avLatLng = _lngLatOf(avatarRef.current);
        _showYou(avWrap, avatarRef.current);
        avatarMarkerRef.current = new maplibregl.Marker({
          element: avWrap
        }).setLngLat([avLatLng.lng, avLatLng.lat]).addTo(map);
        setupOverlayLayers();
        markMapUsable();
      });
      map.on("styledata", () => {
        if (cancelled || !mapRef.current) return;
        setupOverlayLayers();
      });
      map.on("click", e => {
        if (!meetModeRef.current || !onMapClickRef.current) return;
        var hits = map.queryRenderedFeatures(e.point, {
          layers: ["stages-3d", MOMENT_PIN_POINT, MOMENT_PIN_CLUSTER].filter(id => map.getLayer(id))
        });
        if (hits && hits.length) return;
        var ll = e.lngLat;
        var xy = mapToGps && typeof gpsToMap === "function" ? gpsToMap(ll.lat, ll.lng) : null;
        if (!xy) return;
        onMapClickRef.current({
          x: Math.max(2, Math.min(98, xy.x)),
          y: Math.max(2, Math.min(98, xy.y)),
          gps: {
            lat: ll.lat,
            lng: ll.lng
          }
        });
      });
      map.on("error", e => {
        if (cancelled) return;
        var msg = e && e.error && e.error.message || "tile load failed";
        console.error("[plursky-map] MapLibre error:", msg, e?.error || e);
        if (e && e.sourceId === "official-map") {
          officialMapFailedRef.current = true;
          try {
            if (map.getLayer("official-map")) map.removeLayer("official-map");
          } catch {}
          try {
            if (map.getSource("official-map")) map.removeSource("official-map");
          } catch {}
          return;
        }
        setErr(prev => prev || msg);
        tileErrRef.current += 1;
        if (tileErrRef.current >= 6 && !loadedRef.current) _fatal("Real map tiles are failing");
      });
    }).catch(e => {
      console.error("[plursky-map] _loadMapLibre rejected:", e?.message || e, e);
      if (!cancelled) {
        setErr(e.message || "library failed to load");
        _fatal("Map library failed to load");
      }
    });
    return () => {
      clearTimeout(bootTimer);
      cancelled = true;
      if (controlRef) controlRef.current = null;
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch {}
        mapRef.current = null;
      }
      stageMarkersRef.current = {};
      amenityElsRef.current = [];
      declutterRef.current = null;
      avatarMarkerRef.current = null;
      friendMarkersRef.current = {};
      savedStarMarkersRef.current = {};
      meetMarkerRef.current = null;
      landmarkElsRef.current = [];
      loadedRef.current = false;
      setLoaded(false);
    };
  }, [attempt]);
  React.useEffect(() => {
    if (!loaded || !avatarMarkerRef.current) return;
    var {
      lat,
      lng
    } = _lngLatOf(avatar);
    avatarMarkerRef.current.setLngLat([lng, lat]);
    _showYou(avatarMarkerRef.current.getElement(), avatar);
  }, [loaded, avatar.x, avatar.y, avatar.gps?.lat, avatar.gps?.lng]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    var map = mapRef.current;
    var live = friendMarkersRef.current;
    var seenIds = new Set();
    crewFriends.forEach(f => {
      var ll = _realMapTarget(f);
      if (!ll) return;
      seenIds.add(f.id);
      var {
        lat,
        lng
      } = ll;
      var seen = formatLastSeen(f.ts);
      var text = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
      var color = /^#[0-9a-f]{3,8}$/i.test(f.color) ? f.color : _presColor(f.id);
      var initial = text((f.name?.[0] || "?").toUpperCase());
      var sig = `${initial}|${color}|${seen.color}|${seen.freshness}|${seen.label}|${f.name}`;
      var entry = live[f.id];
      if (!entry) {
        var wrap = document.createElement("div");
        wrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;";
        entry = {
          marker: new window.maplibregl.Marker({
            element: wrap,
            anchor: "bottom"
          }).setLngLat([lng, lat]).addTo(map),
          wrap,
          sig: ""
        };
        live[f.id] = entry;
      }
      if (entry.sig !== sig) {
        entry.wrap.innerHTML = `<div style="width:30px;height:30px;border-radius:999px;background:${color};` + `border:2px solid rgba(255,255,255,0.95);box-shadow:0 3px 12px ${color}aa,0 0 0 1px rgba(0,0,0,0.4);` + `display:flex;align-items:center;justify-content:center;color:#fff;` + `font-family:'Instrument Serif',serif;font-size:17px;line-height:1;` + `opacity:${seen.freshness === "cold" ? 0.78 : 1};">${initial}</div>` + `<div style="display:flex;align-items:center;gap:4px;` + `background:rgba(6,4,18,0.86);color:#fff;` + `border:1px solid rgba(255,255,255,0.18);` + `padding:2px 7px;border-radius:999px;` + `font-family:'Geist Mono',monospace;font-size:8px;letter-spacing:1.1px;` + `font-weight:700;white-space:nowrap;">` + `<span style="width:5px;height:5px;border-radius:5px;background:${seen.color};` + `${seen.freshness === "fresh" ? "animation:pulse 1.6s infinite;" : ""}"></span>` + `${text(String(f.name || "Friend").toUpperCase())}${seen.label && seen.freshness !== "fresh" ? ` · ${seen.label}` : ""}` + `</div>`;
        entry.sig = sig;
      }
      entry.marker.setLngLat([lng, lat]);
    });
    Object.keys(live).forEach(id => {
      if (!seenIds.has(id)) {
        try {
          live[id].marker.remove();
        } catch {}
        delete live[id];
      }
    });
  }, [loaded, crewFriends]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    var src = mapRef.current.getSource("stages-3d");
    if (src && mapRef.current._plurskyExtrusionData) {
      src.setData(mapRef.current._plurskyExtrusionData(selected));
    }
    declutterRef.current?.();
    if (!selected) return;
    var s = stages.find(st => st.id === selected);
    if (!s) return;
    var {
      lat,
      lng
    } = mapToGps(s.x, s.y);
    mapRef.current.flyTo({
      center: [lng, lat],
      zoom: 16.6,
      pitch: 58,
      duration: 1400,
      essential: true
    });
  }, [loaded, selected, stages]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    try {
      mapRef.current.easeTo({
        bearing: compass ? -compassHeading : 0,
        duration: 220
      });
    } catch {}
  }, [loaded, compass, compassHeading]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    if (!meetTarget) {
      if (meetMarkerRef.current) {
        try {
          meetMarkerRef.current.remove();
        } catch {}
        meetMarkerRef.current = null;
      }
      return;
    }
    var ll = _realMapTarget(meetTarget);
    if (!ll) {
      if (meetMarkerRef.current) {
        try {
          meetMarkerRef.current.remove();
        } catch {}
        meetMarkerRef.current = null;
      }
      return;
    }
    var {
      lat,
      lng
    } = ll;
    if (!meetMarkerRef.current) {
      var wrap = document.createElement("div");
      wrap.style.cssText = "position:relative;width:22px;height:22px;pointer-events:none;";
      var halo = document.createElement("div");
      halo.className = "plursky-avatar-halo";
      halo.style.background = "rgba(232,93,46,0.55)";
      var dot = document.createElement("div");
      dot.style.cssText = "position:absolute;inset:0;border-radius:999px;" + "background:var(--ember,#e85d2e);border:2px solid rgba(255,255,255,0.95);" + "box-shadow:0 0 18px rgba(232,93,46,0.85),0 2px 6px rgba(0,0,0,0.55);";
      wrap.appendChild(halo);
      wrap.appendChild(dot);
      meetMarkerRef.current = new window.maplibregl.Marker({
        element: wrap
      }).setLngLat([lng, lat]).addTo(mapRef.current);
    } else {
      meetMarkerRef.current.setLngLat([lng, lat]);
    }
  }, [loaded, meetTarget?.x, meetTarget?.y, meetTarget?.gps?.lat, meetTarget?.gps?.lng]);
  var starTick = useTick(60000);
  React.useEffect(() => {
    if (!loaded || !mapRef.current || !window.maplibregl) return;
    var live = savedStarMarkersRef.current;
    var seen = new Set();
    var byStage = savedStarsByStage(saved);
    Object.keys(byStage).forEach(stageId => {
      var s = stages.find(st => st.id === stageId);
      if (!s) return;
      seen.add(stageId);
      var {
        lat,
        lng
      } = mapToGps(s.x, s.y);
      if (!live[stageId]) {
        var el = document.createElement("div");
        el.style.cssText = "width:20px;height:20px;border-radius:999px;background:rgba(13,8,4,0.92);" + "border:1.5px solid #fbbf24;display:flex;align-items:center;justify-content:center;" + "color:#fbbf24;font-family:'Geist Mono',monospace;font-size:13px;font-weight:900;" + "box-shadow:0 0 12px rgba(251,191,36,0.5),0 2px 6px rgba(0,0,0,0.5);" + "transform:translate(14px,-14px);pointer-events:none;";
        el.textContent = "★";
        live[stageId] = new window.maplibregl.Marker({
          element: el,
          anchor: "center"
        }).setLngLat([lng, lat]).addTo(mapRef.current);
      } else {
        live[stageId].setLngLat([lng, lat]);
      }
    });
    Object.keys(live).forEach(stageId => {
      if (!seen.has(stageId)) {
        try {
          live[stageId].remove();
        } catch {}
        delete live[stageId];
      }
    });
  }, [loaded, saved, stages, starTick]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    var map = mapRef.current;
    if (map.getLayer("crowd-heat")) {
      try {
        map.setLayoutProperty("crowd-heat", "visibility", showHeat ? "visible" : "none");
      } catch {}
    }
    if (!showHeat) return;
    var rebuild = () => {
      var nowMin = typeof toNightMin === "function" && window.NOW?.time ? toNightMin(window.NOW.time) : 0;
      var features = stages.map(s => {
        var {
          lat,
          lng
        } = mapToGps(s.x, s.y);
        var density = typeof _crowdDensity === "function" ? _crowdDensity(s.id, nowMin) : 0.04;
        return {
          type: "Feature",
          properties: {
            id: s.id,
            density
          },
          geometry: {
            type: "Point",
            coordinates: [lng, lat]
          }
        };
      });
      var src = map.getSource("crowd-heat");
      if (src) src.setData({
        type: "FeatureCollection",
        features
      });
    };
    rebuild();
    var id = setInterval(rebuild, 60000);
    return () => clearInterval(id);
  }, [loaded, showHeat, stages]);
  React.useEffect(() => {
    if (!mapRef.current) return;
    if (shownStyleRef.current === styleKey) return;
    if (packModeRef.current) return;
    var cfg = REAL_MAP_STYLES[styleKey];
    if (!cfg) return;
    try {
      _mapLog("[plursky-map] setStyle →", styleKey);
      mapRef.current.setStyle(cfg.style || cfg.url);
      shownStyleRef.current = styleKey;
    } catch (e) {
      console.error("[plursky-map] setStyle failed:", e);
    }
  }, [styleKey]);
  React.useEffect(() => {
    if (!loaded || !mapRef.current) return;
    var target = meetTarget || (selected ? stages.find(s => s.id === selected) : null);
    var src = mapRef.current.getSource("route");
    if (!src) return;
    if (!target) {
      src.setData({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: []
        }
      });
      return;
    }
    var a = _realMapTarget(avatar);
    var t = _realMapTarget(target);
    if (!a || !t) {
      src.setData({
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: []
        }
      });
      return;
    }
    src.setData({
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: [[a.lng, a.lat], [t.lng, t.lat]]
      }
    });
  }, [loaded, avatar.x, avatar.y, avatar.gps?.lat, avatar.gps?.lng, selected, meetTarget, stages]);
  var pickStyle = k => {
    setStyleKey(k);
    try {
      localStorage.setItem("plursky_real_map_style", k);
    } catch {}
  };
  return React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      background: "var(--paper)"
    }
  }, React.createElement("div", {
    ref: containerRef,
    style: {
      position: "absolute",
      inset: 0
    }
  }), packMode ? React.createElement("div", {
    role: "status",
    className: "duo-code",
    style: {
      position: "absolute",
      top: 12,
      left: 10,
      zIndex: 4,
      background: "var(--offline-badge-bg, var(--paper))",
      color: "var(--ink)",
      borderColor: "rgba(var(--ink-rgb),0.18)",
      padding: "8px 10px 7px",
      backdropFilter: "blur(8px)",
      WebkitBackdropFilter: "blur(8px)"
    }
  }, packMode === "ground" ? ART_GEOREF ? "OFFLINE — FESTIVAL MAP" : "OFFLINE — VENUE OUTLINE" : "OFFLINE — SHOWING CACHED MAP") : React.createElement("div", {
    ref: styleSwitchRef,
    "data-realmap-style-switch": true,
    style: {
      position: "absolute",
      top: 12,
      left: 10,
      zIndex: 4,
      display: "flex",
      background: "var(--paper)",
      border: "1px solid rgba(var(--ink-rgb),0.18)",
      borderRadius: 999,
      padding: 3,
      gap: 2,
      backdropFilter: "blur(8px)",
      WebkitBackdropFilter: "blur(8px)"
    }
  }, Object.entries(REAL_MAP_STYLES).map(([k, cfg]) => {
    var on = styleKey === k;
    return React.createElement("button", {
      key: k,
      "aria-pressed": on,
      onClick: () => pickStyle(k),
      style: {
        background: on ? "var(--acc)" : "transparent",
        color: on ? "var(--on-acc)" : "var(--ink)",
        border: "none",
        padding: "0 14px",
        minHeight: 36,
        borderRadius: 999,
        fontFamily: "var(--f-ui)",
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        transition: "background 0.15s"
      }
    }, cfg.label);
  })), err && React.createElement("div", {
    style: {
      position: "absolute",
      top: "44%",
      left: "50%",
      transform: "translate(-50%, -50%)",
      zIndex: 3,
      width: "min(300px, calc(100% - 40px))",
      boxSizing: "border-box",
      background: "var(--s1)",
      borderRadius: "var(--rad-md)",
      boxShadow: "var(--e2)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      color: "var(--ink-2)",
      fontFamily: "'Geist Mono',monospace",
      fontSize: 10,
      letterSpacing: 1.3,
      gap: 6,
      padding: 20,
      textAlign: "center"
    }
  }, React.createElement("div", {
    "data-realmap-err-head": true
  }, "MAP UNAVAILABLE"), React.createElement("div", {
    "data-realmap-err": true,
    "data-realmap-err-raw": String(err).slice(0, 200),
    style: {
      color: "var(--text-3)",
      fontSize: 9,
      maxWidth: 240
    }
  }, _mapErrWords(err)), FESTIVAL_CONFIG.mapMode === "real" ? React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      color: "var(--text-2)",
      fontSize: 10,
      marginTop: 10,
      letterSpacing: 1.1
    }
  }, FESTIVAL_CONFIG.venue?.name || FESTIVAL_CONFIG.locationShort), React.createElement("div", {
    style: {
      color: "var(--text-3)",
      fontSize: 9,
      maxWidth: 240
    }
  }, FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location), React.createElement("div", {
    style: {
      color: "var(--text-3)",
      fontSize: 8,
      marginTop: 6,
      maxWidth: 250
    }
  }, "The official festival map publishes before doors. Until then this screen needs a connection."), (FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location) && React.createElement("a", {
    "data-realmap-err-directions": true,
    target: "_blank",
    rel: "noopener noreferrer",
    href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([FESTIVAL_CONFIG.venue?.name, FESTIVAL_CONFIG.venue?.address || FESTIVAL_CONFIG.location].filter(Boolean).join(", "))}`,
    style: {
      marginTop: 10,
      color: "var(--ink)",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      textDecoration: "underline",
      textUnderlineOffset: 3
    }
  }, "OPEN IN MAPS ↗"), React.createElement("button", {
    onClick: () => {
      setErr(null);
      fatalRef.current = false;
      tileErrRef.current = 0;
      setAttempt(a => a + 1);
    },
    style: {
      marginTop: 10,
      padding: "7px 16px",
      borderRadius: 999,
      border: "none",
      background: "var(--ember)",
      color: "var(--on-ember)",
      cursor: "pointer",
      fontFamily: "'Geist Mono',monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "RETRY")) : React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      color: "var(--text-3)",
      fontSize: 8,
      marginTop: 4
    }
  }, "Tip: the festival map below works offline — one tap switches and remembers."), React.createElement("button", {
    onClick: () => _fatal("Switched to festival map"),
    style: {
      marginTop: 8,
      padding: "7px 16px",
      borderRadius: 999,
      border: "none",
      background: "var(--ember)",
      color: "var(--on-ember)",
      cursor: "pointer",
      fontFamily: "'Geist Mono',monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "USE FESTIVAL MAP"))));
}
function _crowdDensity(stageId, nowMin) {
  var night = NOW.night;
  var playing = activeLineup().find(a => a.stage === stageId && a.day === night && toNightMin(a.start) <= nowMin && toNightMin(a.end) > nowMin);
  if (playing) return 0.25 + playing.tier / 3 * 0.75;
  var recent = null;
  activeLineup().forEach(a => {
    if (a.stage !== stageId || a.day !== night) return;
    var endMin = toNightMin(a.end);
    if (endMin > nowMin || endMin < nowMin - 20) return;
    if (!recent || endMin > toNightMin(recent.end)) recent = a;
  });
  if (recent) {
    var fade = 1 - (nowMin - toNightMin(recent.end)) / 20;
    return (0.25 + recent.tier / 3 * 0.75) * fade * 0.55;
  }
  return 0.04;
}
var AMENITY_KEY = [{
  type: "med",
  color: "var(--alert)",
  ink: "var(--on-alert)",
  letter: "+",
  label: "First aid"
}, {
  type: "water",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "",
  label: "Water"
}, {
  type: "toilet",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "",
  label: "Restrooms"
}, {
  type: "food",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "",
  label: "Food"
}, {
  type: "charge",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "⚡",
  label: "Charging"
}, {
  type: "locker",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "L",
  label: "Lockers"
}, {
  type: "info",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "i",
  label: "Info / lost"
}, {
  type: "art",
  color: "var(--signal-ink)",
  ink: "var(--paper)",
  letter: "",
  label: "Art"
}];
var AMENITY_STYLE = Object.fromEntries(AMENITY_KEY.map(a => [a.type, a]));
function _chipShift(left, right, lo, hi) {
  if (!(hi > lo)) return 0;
  if (right - left >= hi - lo) return lo - left;
  if (left < lo) return lo - left;
  if (right > hi) return hi - right;
  return 0;
}
function TopDownMap({
  avatar,
  heading,
  friends,
  stages,
  saved = [],
  showLabels = false,
  showHeat = false,
  showAmenities = false,
  amenityFilter = null,
  compass = false,
  compassHeading = 0,
  selected,
  meetMode,
  meetTarget,
  meetGroup = [],
  crewFriends = [],
  zoom = 1,
  pan = {
    x: 0,
    y: 0
  },
  zoomMin = 0.7,
  zoomMax = 3.5,
  onZoomChange,
  onPanChange,
  onPickStage,
  onClick
}) {
  var mapRotate = compass ? -compassHeading : 0;
  var counterRot = compass ? ` rotate(${compassHeading}deg)` : "";
  var sel = stages.find(s => s.id === selected);
  var artPrintsStageNames = FESTIVAL_CONFIG.mapPrintsStageNames ?? FESTIVAL_CONFIG.mapTheme === "park";
  var starTick = useTick(60000);
  var savedByStage = React.useMemo(() => savedStarsByStage(saved), [saved, starTick]);
  var stars = React.useMemo(() => {
    var s = 0xdeadbeef;
    var rng = () => {
      s = Math.imul(s ^ s >>> 17, 0x45d9f3b) ^ s * 0x119de1f3 >>> 16;
      return (s >>> 0) / 0x100000000;
    };
    var out = [];
    for (var i = 0; i < 55; i++) {
      var angle = rng() * Math.PI * 2;
      var dist = 36 + rng() * 28;
      var x = +(50 + Math.cos(angle) * dist).toFixed(1);
      var y = +(50 + Math.sin(angle) * dist).toFixed(1);
      if (x < 0.5 || x > 99.5 || y < 0.5 || y > 99.5) continue;
      out.push({
        x,
        y,
        r: +(0.18 + rng() * 0.32).toFixed(2),
        op: +(0.25 + rng() * 0.55).toFixed(2)
      });
    }
    return out;
  }, []);
  var _pillName = n => actDisplayName(n).toUpperCase();
  var anchorFor = s => {
    var cx = 50,
      cy = 50;
    var dx = s.x - cx,
      dy = s.y - cy;
    if (Math.abs(dy) > Math.abs(dx) * 1.2) return dy < 0 ? "N" : "S";
    return dx < 0 ? "W" : "E";
  };
  var gestureRef = React.useRef({
    mode: null,
    startDist: 0,
    startZoom: 1,
    startPanX: 0,
    startPanY: 0,
    startTouchX: 0,
    startTouchY: 0,
    moved: false
  });
  var _pinchDist = touches => {
    var dx = touches[0].clientX - touches[1].clientX;
    var dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };
  var onTouchStart = e => {
    var g = gestureRef.current;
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
  var onTouchMove = e => {
    var g = gestureRef.current;
    if (g.mode === "pinch" && e.touches.length >= 2) {
      e.preventDefault?.();
      var d = _pinchDist(e.touches);
      if (g.startDist <= 0) return;
      var next = Math.max(zoomMin, Math.min(zoomMax, g.startZoom * (d / g.startDist)));
      g.moved = true;
      onZoomChange?.(+next.toFixed(3));
    } else if (g.mode === "pan" && e.touches.length === 1) {
      var dx = e.touches[0].clientX - g.startTouchX;
      var dy = e.touches[0].clientY - g.startTouchY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) g.moved = true;
      onPanChange?.({
        x: g.startPanX + dx,
        y: g.startPanY + dy
      });
    }
  };
  var onTouchEnd = () => {
    gestureRef.current.mode = null;
  };
  var guardedClick = e => {
    if (gestureRef.current.moved) return;
    onClick?.(e);
  };
  var boxRef = React.useRef(null);
  var [box, setBox] = React.useState({
    w: 0,
    h: 0
  });
  var clampAvatarChip = React.useCallback(() => {
    var boxEl = boxRef.current;
    var chip = boxEl && boxEl.querySelector("[data-avatar-label]");
    if (!chip) return;
    chip.style.translate = "";
    var r = chip.getBoundingClientRect(),
      b = boxEl.getBoundingClientRect();
    var vw = window.innerWidth || document.documentElement.clientWidth || b.right;
    var dx = _chipShift(r.left, r.right, Math.max(b.left, 0) + 4, Math.min(b.right, vw) - 4);
    if (!dx) return;
    var t = -mapRotate * Math.PI / 180,
      z = zoom || 1;
    chip.style.translate = `${dx * Math.cos(t) / z}px ${dx * Math.sin(t) / z}px`;
  }, [mapRotate, zoom]);
  React.useLayoutEffect(() => {
    clampAvatarChip();
  });
  React.useEffect(() => {
    var el = boxRef.current;
    if (!el) return;
    var read = () => {
      var r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        setBox(p => Math.abs(p.w - r.width) < 0.5 && Math.abs(p.h - r.height) < 0.5 ? p : {
          w: r.width,
          h: r.height
        });
      }
    };
    read();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", read);
      return () => window.removeEventListener("resize", read);
    }
    var ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  var VB_H = box.w > 0 && box.h > 0 ? Math.max(100, 100 * box.h / box.w) : 100;
  var yOff = (VB_H - 100) / 2;
  var mapY = y => (Number(y) + yOff) / VB_H * 100;
  React.useLayoutEffect(() => {
    var box = boxRef.current;
    if (!box) return;
    var br = box.getBoundingClientRect(),
      pad = 6;
    for (var p of box.querySelectorAll("[data-stage-pill]")) {
      var t = p.style.transition;
      p.style.transition = "none";
      p.style.setProperty("--pill-nudge", "0px");
      var r = p.getBoundingClientRect(),
        k = p.offsetWidth && r.width / p.offsetWidth || 1;
      var dx = r.left < br.left + pad ? br.left + pad - r.left : r.right > br.right - pad ? br.right - pad - r.right : 0;
      if (dx) p.style.setProperty("--pill-nudge", `${dx / k}px`);
      void p.offsetWidth;
      p.style.transition = t;
    }
  });
  return React.createElement("div", {
    ref: boxRef,
    style: {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      background: "var(--paper)",
      touchAction: "none"
    },
    onTouchStart: onTouchStart,
    onTouchMove: onTouchMove,
    onTouchEnd: onTouchEnd
  }, React.createElement("div", {
    onTransitionEnd: clampAvatarChip,
    style: {
      position: "absolute",
      inset: 0,
      transform: `${compass ? `rotate(${mapRotate}deg) ` : ""}translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
      transformOrigin: "50% 50%",
      transition: gestureRef.current.mode ? "none" : "transform 0.18s linear",
      willChange: "transform"
    }
  }, React.createElement("svg", {
    viewBox: `0 0 100 ${VB_H}`,
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid meet",
    onClick: guardedClick,
    style: {
      position: "absolute",
      inset: 0,
      cursor: meetMode ? "crosshair" : "default",
      display: "block"
    }
  }, React.createElement("defs", null, React.createElement("radialGradient", {
    id: "mapGround",
    cx: "50%",
    cy: "48%",
    r: "72%"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#130b28"
  }), React.createElement("stop", {
    offset: "55%",
    stopColor: "#0c0820"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "#060412"
  })), React.createElement("radialGradient", {
    id: "infieldGlow",
    cx: "50%",
    cy: "50%",
    r: "55%"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "rgba(120,60,210,0.22)"
  }), React.createElement("stop", {
    offset: "60%",
    stopColor: "rgba(60,30,120,0.08)"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "rgba(0,0,0,0)"
  })), React.createElement("radialGradient", {
    id: "daisyGlow",
    cx: "50%",
    cy: "50%",
    r: "60%"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "rgba(240,160,40,0.18)"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "rgba(240,160,40,0)"
  })), React.createElement("linearGradient", {
    id: "ledring",
    x1: "0%",
    y1: "0%",
    x2: "100%",
    y2: "100%"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#e85d2e"
  }), React.createElement("stop", {
    offset: "20%",
    stopColor: "#f59a36"
  }), React.createElement("stop", {
    offset: "40%",
    stopColor: "#22c55e"
  }), React.createElement("stop", {
    offset: "60%",
    stopColor: "#38bdf8"
  }), React.createElement("stop", {
    offset: "80%",
    stopColor: "#a78bfa"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "#ec4899"
  })), React.createElement("filter", {
    id: "stageglow",
    x: "-100%",
    y: "-100%",
    width: "300%",
    height: "300%"
  }, React.createElement("feGaussianBlur", {
    in: "SourceGraphic",
    stdDeviation: "2.2",
    result: "blur"
  }), React.createElement("feMerge", null, React.createElement("feMergeNode", {
    in: "blur"
  }), React.createElement("feMergeNode", {
    in: "SourceGraphic"
  }))), React.createElement("filter", {
    id: "starbloom",
    x: "-200%",
    y: "-200%",
    width: "500%",
    height: "500%"
  }, React.createElement("feGaussianBlur", {
    in: "SourceGraphic",
    stdDeviation: "0.5",
    result: "blur"
  }), React.createElement("feMerge", null, React.createElement("feMergeNode", {
    in: "blur"
  }), React.createElement("feMergeNode", {
    in: "SourceGraphic"
  })))), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: VB_H,
    fill: "url(#mapGround)"
  }), React.createElement("g", {
    transform: `translate(0 ${yOff})`
  }, FESTIVAL_CONFIG.mapStyle === "image-overlay" && FESTIVAL_CONFIG.mapImage ? React.createElement(React.Fragment, null, React.createElement("defs", null, React.createElement("filter", {
    id: "mapClean",
    colorInterpolationFilters: "sRGB"
  }, React.createElement("feColorMatrix", {
    type: "saturate",
    values: "0.55"
  }), React.createElement("feColorMatrix", {
    type: "matrix",
    values: "1.02 0.04 0 0 0.03  0 1.0 0.02 0 0.02  0 0 0.96 0 0.01  0 0 0 1 0"
  })), React.createElement("linearGradient", {
    id: "mapFadeL",
    x1: "0",
    y1: "0",
    x2: "1",
    y2: "0"
  }, React.createElement("stop", {
    offset: "0",
    stopColor: "#e8dfcf",
    stopOpacity: "0.96"
  }), React.createElement("stop", {
    offset: "0.35",
    stopColor: "#e8dfcf",
    stopOpacity: "0.7"
  }), React.createElement("stop", {
    offset: "0.65",
    stopColor: "#e8dfcf",
    stopOpacity: "0.15"
  }), React.createElement("stop", {
    offset: "1",
    stopColor: "#e8dfcf",
    stopOpacity: "0"
  })), React.createElement("linearGradient", {
    id: "mapFadeB",
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0",
    stopColor: "#e8dfcf",
    stopOpacity: "0"
  }), React.createElement("stop", {
    offset: "0.7",
    stopColor: "#e8dfcf",
    stopOpacity: "0"
  }), React.createElement("stop", {
    offset: "0.88",
    stopColor: "#e8dfcf",
    stopOpacity: "0.5"
  }), React.createElement("stop", {
    offset: "1",
    stopColor: "#e8dfcf",
    stopOpacity: "0.92"
  })), React.createElement("linearGradient", {
    id: "mapFadeT",
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0",
    stopColor: "#e8dfcf",
    stopOpacity: "0.8"
  }), React.createElement("stop", {
    offset: "0.12",
    stopColor: "#e8dfcf",
    stopOpacity: "0.3"
  }), React.createElement("stop", {
    offset: "0.25",
    stopColor: "#e8dfcf",
    stopOpacity: "0"
  })), React.createElement("radialGradient", {
    id: "mapVignette",
    cx: "50%",
    cy: "45%",
    r: "52%"
  }, React.createElement("stop", {
    offset: "0",
    stopColor: "#000",
    stopOpacity: "0"
  }), React.createElement("stop", {
    offset: "0.7",
    stopColor: "#000",
    stopOpacity: "0"
  }), React.createElement("stop", {
    offset: "1",
    stopColor: "#1a120d",
    stopOpacity: "0.28"
  })), React.createElement("linearGradient", {
    id: "parkScrim",
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0.74",
    stopColor: "#0a0f0b",
    stopOpacity: "0"
  }), React.createElement("stop", {
    offset: "1",
    stopColor: "#0a0f0b",
    stopOpacity: "0.8"
  }))), FESTIVAL_CONFIG.mapTheme === "park" ? React.createElement(React.Fragment, null, React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "var(--paper)"
  }), React.createElement("image", {
    href: FESTIVAL_CONFIG.mapImage,
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    preserveAspectRatio: "xMidYMid slice"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "url(#mapVignette)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "url(#parkScrim)"
  })) : React.createElement(React.Fragment, null, React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "var(--paper-2)"
  }), React.createElement("image", {
    href: FESTIVAL_CONFIG.mapImage,
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    preserveAspectRatio: "xMidYMid slice",
    opacity: "0.82",
    filter: "url(#mapClean)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "22",
    height: "100",
    fill: "url(#mapFadeL)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "url(#mapFadeB)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "url(#mapFadeT)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "url(#mapVignette)"
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "100",
    height: "100",
    fill: "rgba(247,237,224,0.06)"
  }))) : React.createElement(React.Fragment, null, React.createElement("g", {
    filter: "url(#starbloom)"
  }, stars.map((st, i) => React.createElement("circle", {
    key: i,
    cx: st.x,
    cy: st.y,
    r: st.r,
    fill: "var(--ink)",
    opacity: st.op
  }))), React.createElement("path", {
    d: "M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z",
    fill: "rgba(20,12,40,0.6)",
    stroke: "rgba(180,140,255,0.12)",
    strokeWidth: "3.2"
  }), React.createElement("path", {
    d: "M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z",
    fill: "none",
    stroke: "url(#ledring)",
    strokeWidth: "1.2",
    opacity: "0.95"
  }), React.createElement("path", {
    d: "M 42 14 L 58 14 A 36 36 0 0 1 58 86 Q 54 88 50 90 Q 46 88 42 86 A 36 36 0 0 1 42 14 Z",
    fill: "none",
    stroke: "rgba(255,255,255,0.18)",
    strokeWidth: "0.3"
  }), React.createElement("path", {
    d: "M 47 19 L 53 19 A 31 31 0 0 1 53 81 Q 51.5 82.5 50 84 Q 48.5 82.5 47 81 A 31 31 0 0 1 47 19 Z",
    fill: "none",
    stroke: "rgba(255,255,255,0.07)",
    strokeWidth: "0.22",
    strokeDasharray: "1 1.5"
  }), React.createElement("line", {
    x1: "50",
    y1: "89.4",
    x2: "50",
    y2: "91.6",
    stroke: "rgba(255,255,255,0.6)",
    strokeWidth: "0.55",
    strokeLinecap: "round"
  }), React.createElement("line", {
    x1: "49",
    y1: "90.5",
    x2: "51",
    y2: "90.5",
    stroke: "rgba(0,0,0,0.9)",
    strokeWidth: "0.45",
    strokeLinecap: "round"
  }), React.createElement("ellipse", {
    cx: "50",
    cy: "50",
    rx: "38",
    ry: "30",
    fill: "url(#infieldGlow)"
  }), React.createElement("rect", {
    x: "37",
    y: "43",
    width: "26",
    height: "16",
    rx: "4",
    fill: "url(#daisyGlow)",
    opacity: "0.85"
  }), showHeat && (() => {
    var nowMin = toNightMin(NOW.time);
    return React.createElement("g", null, React.createElement("defs", null, React.createElement("filter", {
      id: "crowdBlur",
      x: "-80%",
      y: "-80%",
      width: "260%",
      height: "260%"
    }, React.createElement("feGaussianBlur", {
      in: "SourceGraphic",
      stdDeviation: "4.5"
    }))), React.createElement("g", {
      filter: "url(#crowdBlur)"
    }, stages.map(s => {
      var d = _crowdDensity(s.id, nowMin);
      if (d < 0.06) return null;
      var r = 5 + d * 11;
      var col = d > 0.72 ? "#ef4444" : d > 0.44 ? "#f97316" : "#fbbf24";
      return React.createElement("circle", {
        key: s.id,
        cx: s.x,
        cy: s.y,
        r: r,
        fill: col,
        opacity: 0.28 + d * 0.38
      });
    })));
  })(), React.createElement("path", {
    d: "M50,16 Q50,50 50,84",
    stroke: "rgba(255,255,255,0.06)",
    strokeWidth: "3.4",
    fill: "none",
    strokeLinecap: "round"
  }), React.createElement("path", {
    d: "M50,16 Q50,50 50,84",
    stroke: "rgba(255,255,255,0.18)",
    strokeWidth: "0.55",
    fill: "none",
    strokeLinecap: "round",
    strokeDasharray: "1.2 1.6"
  }), React.createElement("path", {
    d: "M16,50 Q50,52 84,50",
    stroke: "rgba(255,255,255,0.05)",
    strokeWidth: "2.4",
    fill: "none",
    strokeLinecap: "round"
  }), React.createElement("path", {
    d: "M16,50 Q50,52 84,50",
    stroke: "rgba(255,255,255,0.14)",
    strokeWidth: "0.45",
    fill: "none",
    strokeLinecap: "round",
    strokeDasharray: "1.2 1.6"
  }), React.createElement("path", {
    d: "M28,28 Q38,38 50,51",
    stroke: "rgba(255,255,255,0.08)",
    strokeWidth: "0.4",
    fill: "none",
    strokeLinecap: "round",
    strokeDasharray: "0.8 1.2"
  }), React.createElement("path", {
    d: "M72,28 Q62,38 50,51",
    stroke: "rgba(255,255,255,0.08)",
    strokeWidth: "0.4",
    fill: "none",
    strokeLinecap: "round",
    strokeDasharray: "0.8 1.2"
  }), React.createElement("rect", {
    x: "37",
    y: "43",
    width: "26",
    height: "16",
    fill: "rgba(232,93,46,0.10)",
    stroke: "rgba(232,93,46,0.55)",
    strokeWidth: "0.35",
    rx: "2.5"
  }), React.createElement("circle", {
    cx: "50",
    cy: "51",
    r: "3.5",
    fill: "none",
    stroke: "rgba(232,93,46,0.4)",
    strokeWidth: "0.35"
  }), React.createElement("circle", {
    cx: "50",
    cy: "51",
    r: "1.4",
    fill: "rgba(240,160,60,1)"
  }, React.createElement("animate", {
    attributeName: "r",
    values: "1.0;1.6;1.0",
    dur: "3s",
    repeatCount: "indefinite"
  }), React.createElement("animate", {
    attributeName: "opacity",
    values: "0.9;1;0.9",
    dur: "3s",
    repeatCount: "indefinite"
  })), [{
    id: "S",
    x: 76,
    y: 16
  }, {
    id: "CD",
    x: 8,
    y: 50
  }, {
    id: "P",
    x: 18,
    y: 84
  }].map(g => React.createElement("g", {
    key: g.id
  }, React.createElement("circle", {
    cx: g.x,
    cy: g.y,
    r: "2.8",
    fill: "rgba(34,197,94,0.22)"
  }), React.createElement("circle", {
    cx: g.x,
    cy: g.y,
    r: "1.5",
    fill: "var(--signal-ink)",
    stroke: "rgba(255,255,255,0.95)",
    strokeWidth: "0.35"
  }), React.createElement("circle", {
    cx: g.x,
    cy: g.y,
    r: "0.5",
    fill: "var(--ink)"
  })))), !meetMode && showAmenities && (typeof AMENITIES !== "undefined" ? AMENITIES : []).filter(a => !amenityFilter || a.type === amenityFilter).map(a => {
    var cfg = AMENITY_STYLE[a.type] || {
      color: "var(--paper)",
      letter: ""
    };
    return React.createElement("g", {
      key: a.id,
      "data-amenity": a.type
    }, React.createElement("circle", {
      cx: a.x,
      cy: a.y,
      r: "1.4",
      fill: cfg.color,
      opacity: "0.92",
      stroke: "var(--ink)",
      strokeWidth: "0.22"
    }), cfg.letter && React.createElement("text", {
      x: a.x,
      y: a.y + 0.65,
      textAnchor: "middle",
      fontSize: "1.8",
      fill: cfg.ink,
      fontFamily: "Geist Mono, monospace",
      fontWeight: "900"
    }, cfg.letter));
  }), !avatar.unplaced && (sel || meetTarget) && (() => {
    var target = meetTarget || sel;
    var c = meetTarget ? "#e85d2e" : "#e85d2e";
    return React.createElement("g", null, React.createElement("path", {
      d: `M ${avatar.x},${avatar.y} L ${target.x},${target.y}`,
      stroke: c,
      strokeWidth: "2.6",
      fill: "none",
      strokeLinecap: "round",
      opacity: "0.18"
    }), React.createElement("path", {
      d: `M ${avatar.x},${avatar.y} L ${target.x},${target.y}`,
      stroke: c,
      strokeWidth: "0.85",
      fill: "none",
      strokeLinecap: "round",
      strokeDasharray: "2.2 1.6"
    }));
  })(), stages.map(s => {
    var on = s.id === selected;
    var r = 2.8 + (s.size - 1) * 1.1;
    var isPark = FESTIVAL_CONFIG.mapTheme === "park";
    var pinR = 2.1 + (s.size - 1) * 0.5;
    var savedHere = savedByStage[s.id];
    var liveArtist = typeof ARTISTS !== "undefined" ? activeLineup().find(a => a.stage === s.id && isSetLive(a)) : null;
    var energyR = liveArtist ? liveArtist.tier === 3 ? 12 : liveArtist.tier === 2 ? 9 : 6 : 0;
    return React.createElement("g", {
      key: s.id,
      role: "button",
      tabIndex: 0,
      "aria-label": `${s.name} stage`,
      style: {
        cursor: "pointer"
      },
      onClick: e => {
        e.stopPropagation();
        onPickStage(s.id);
      },
      onKeyDown: e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPickStage(s.id);
        }
      }
    }, liveArtist && !on && React.createElement(React.Fragment, null, React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r + 2,
      fill: "none",
      stroke: s.color,
      strokeWidth: "0.4",
      opacity: "0.7"
    }, React.createElement("animate", {
      attributeName: "r",
      values: `${r + 2};${r + energyR};${r + 2}`,
      dur: liveArtist.tier === 3 ? "1.8s" : "2.4s",
      repeatCount: "indefinite"
    }), React.createElement("animate", {
      attributeName: "opacity",
      values: "0.6;0;0.6",
      dur: liveArtist.tier === 3 ? "1.8s" : "2.4s",
      repeatCount: "indefinite"
    })), React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r + 1,
      fill: "none",
      stroke: s.color,
      strokeWidth: "0.25",
      opacity: "0.4"
    }, React.createElement("animate", {
      attributeName: "r",
      values: `${r + 1};${r + energyR * 0.6};${r + 1}`,
      dur: "3s",
      repeatCount: "indefinite"
    }), React.createElement("animate", {
      attributeName: "opacity",
      values: "0.4;0;0.4",
      dur: "3s",
      repeatCount: "indefinite"
    }))), on && React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r + 1,
      fill: "none",
      stroke: s.color,
      strokeWidth: "0.5",
      opacity: "0.9"
    }, React.createElement("animate", {
      attributeName: "r",
      values: `${r};${r + 6};${r}`,
      dur: "2s",
      repeatCount: "indefinite"
    }), React.createElement("animate", {
      attributeName: "opacity",
      values: "0.8;0;0.8",
      dur: "2s",
      repeatCount: "indefinite"
    })), !isPark && React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: r + 2.4,
      fill: s.color,
      opacity: on ? 0.32 : liveArtist ? 0.22 : 0.14,
      filter: "url(#stageglow)"
    }), isPark ? React.createElement("g", null, React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: pinR + 0.5,
      fill: "rgba(10,15,11,0.5)"
    }), React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: pinR,
      fill: s.color,
      stroke: "var(--ink)",
      strokeWidth: on ? 0.7 : 0.5
    }), React.createElement("circle", {
      cx: s.x,
      cy: s.y,
      r: pinR * 0.34,
      fill: "var(--ink)"
    })) : React.createElement(StageIcon, {
      id: s.id,
      cx: s.x,
      cy: s.y,
      r: r,
      on: on,
      color: s.color
    }), savedHere && React.createElement("g", {
      transform: `translate(${s.x + r * 0.85}, ${s.y - r * 0.85})`
    }, React.createElement("circle", {
      r: "1.9",
      fill: "rgba(13,8,4,0.85)",
      stroke: "var(--signal-ink)",
      strokeWidth: "0.25"
    }), React.createElement("text", {
      y: "0.85",
      textAnchor: "middle",
      fontSize: "2.4",
      fontWeight: "900",
      fill: "var(--signal-ink)",
      fontFamily: "Geist Mono, monospace"
    }, "★")));
  }), !avatar.unplaced && friends.map(f => {
    var dist = Math.hypot(f.x - avatar.x, f.y - avatar.y);
    if (dist > 8) return null;
    var mx = (f.x + avatar.x) / 2,
      my = (f.y + avatar.y) / 2;
    return React.createElement("circle", {
      key: `prox-${f.id}`,
      cx: mx,
      cy: my,
      r: "5",
      fill: "none",
      stroke: f.color,
      strokeWidth: "0.4",
      opacity: "0.5"
    }, React.createElement("animate", {
      attributeName: "r",
      values: "3;7;3",
      dur: "2.5s",
      repeatCount: "indefinite"
    }), React.createElement("animate", {
      attributeName: "opacity",
      values: "0.5;0.1;0.5",
      dur: "2.5s",
      repeatCount: "indefinite"
    }));
  }), friends.map(f => {
    var focused = meetGroup.includes(f.id);
    var nearby = !avatar.unplaced && Math.hypot(f.x - avatar.x, f.y - avatar.y) <= 8;
    return React.createElement("g", {
      key: f.id
    }, React.createElement("circle", {
      cx: f.x,
      cy: f.y,
      r: "2.5",
      fill: f.color,
      opacity: nearby ? 0.35 : 0.22
    }, React.createElement("animate", {
      attributeName: "r",
      values: nearby ? "2.5;4;2.5" : "2;3.5;2",
      dur: nearby ? "1.8s" : "2.8s",
      repeatCount: "indefinite"
    })), React.createElement("circle", {
      cx: f.x,
      cy: f.y,
      r: focused ? 1.8 : 1.5,
      fill: f.avatarTone,
      stroke: nearby ? "#fff" : "rgba(255,255,255,0.9)",
      strokeWidth: nearby ? 0.7 : 0.5
    }));
  }), meetMode && meetTarget && React.createElement("g", null, React.createElement("circle", {
    cx: meetTarget.x,
    cy: meetTarget.y,
    r: "3",
    fill: "none",
    stroke: "var(--signal-ink)",
    strokeWidth: "0.6",
    opacity: "0.8"
  }, React.createElement("animate", {
    attributeName: "r",
    values: "1.5;5.5;1.5",
    dur: "1.4s",
    repeatCount: "indefinite"
  }), React.createElement("animate", {
    attributeName: "opacity",
    values: "0.9;0;0.9",
    dur: "1.4s",
    repeatCount: "indefinite"
  })), React.createElement("circle", {
    cx: meetTarget.x,
    cy: meetTarget.y,
    r: "1.6",
    fill: "var(--signal-ink)",
    stroke: "var(--ink)",
    strokeWidth: "0.5"
  })), !avatar.unplaced && selected && !meetMode && (() => {
    var target = stages.find(s => s.id === selected);
    if (!target) return null;
    var dist = Math.hypot(target.x - avatar.x, target.y - avatar.y);
    if (dist < 4) return null;
    var mid1x = avatar.x + (target.x - avatar.x) * 0.33 + (Math.random() > 0.5 ? 3 : -3);
    var mid1y = avatar.y + (target.y - avatar.y) * 0.33;
    var mid2x = avatar.x + (target.x - avatar.x) * 0.66;
    var mid2y = avatar.y + (target.y - avatar.y) * 0.66 + (Math.random() > 0.5 ? 2 : -2);
    var etaLabel = walkMinsLabel(computeWalkRange(avatar, target, dist, NOW.time));
    return React.createElement("g", null, React.createElement("path", {
      d: `M${avatar.x},${avatar.y} C${mid1x},${mid1y} ${mid2x},${mid2y} ${target.x},${target.y}`,
      fill: "none",
      stroke: target.color,
      strokeWidth: "0.6",
      strokeDasharray: "2 2",
      opacity: "0.6"
    }, React.createElement("animate", {
      attributeName: "stroke-dashoffset",
      values: "0;-8",
      dur: "1.5s",
      repeatCount: "indefinite"
    })), etaLabel && React.createElement("text", {
      x: (avatar.x + target.x) / 2,
      y: (avatar.y + target.y) / 2 - 2,
      textAnchor: "middle",
      fontSize: "3",
      fontFamily: "Geist Mono, monospace",
      fontWeight: "700",
      fill: target.color,
      opacity: "0.85"
    }, etaLabel, " MIN"));
  })(), !avatar.unplaced && React.createElement("g", null, React.createElement("path", {
    d: `M${avatar.x},${avatar.y}
                    L${avatar.x + Math.cos(heading - 0.38) * 6.5},${avatar.y + Math.sin(heading - 0.38) * 6.5}
                    L${avatar.x + Math.cos(heading + 0.38) * 6.5},${avatar.y + Math.sin(heading + 0.38) * 6.5} Z`,
    fill: "var(--signal-ink)",
    opacity: "0.3"
  }), React.createElement("circle", {
    cx: avatar.x,
    cy: avatar.y,
    r: "3.2",
    fill: "var(--signal-ink)",
    opacity: "0.22"
  }, React.createElement("animate", {
    attributeName: "r",
    values: "2.5;4.5;2.5",
    dur: "2.2s",
    repeatCount: "indefinite"
  })), React.createElement("circle", {
    "data-avatar-dot": true,
    cx: avatar.x,
    cy: avatar.y,
    r: "1.8",
    fill: "var(--signal-ink)",
    stroke: "rgba(255,255,255,0.95)",
    strokeWidth: "0.6"
  }), React.createElement("circle", {
    cx: avatar.x,
    cy: avatar.y,
    r: "0.7",
    fill: "var(--ink)"
  })))), React.createElement("div", {
    "data-map-html-overlay": true,
    style: {
      position: "absolute",
      left: 0,
      width: "100%",
      pointerEvents: "none",
      ...(VB_H > 100 ? {
        top: 0,
        height: "100%"
      } : {
        top: "50%",
        aspectRatio: "1 / 1",
        transform: "translateY(-50%)"
      })
    }
  }, (FESTIVAL_CONFIG.placeLabel || (FESTIVAL_CONFIG.gates || []).length > 0) && React.createElement(React.Fragment, null, FESTIVAL_CONFIG.placeLabel && React.createElement("div", {
    style: {
      position: "absolute",
      left: "50%",
      top: `${mapY(43)}%`,
      transform: "translate(-50%, -130%)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      letterSpacing: 2.2,
      fontWeight: 700,
      color: "rgba(var(--signal-rgb),0.85)"
    }
  }, FESTIVAL_CONFIG.placeLabel), (FESTIVAL_CONFIG.gates || []).map((g, i) => React.createElement("div", {
    key: i,
    style: {
      position: "absolute",
      left: `${g.x}%`,
      top: `${mapY(g.y)}%`,
      transform: `translate(-50%, -50%)${counterRot}`,
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      letterSpacing: 1.4,
      fontWeight: 700,
      color: "rgba(var(--signal-rgb),0.92)",
      textShadow: "0 0 8px rgba(var(--signal-rgb),0.5)",
      whiteSpace: "nowrap",
      pointerEvents: "none"
    }
  }, g.label)), showLabels && (FESTIVAL_CONFIG.landmarks || []).map((lm, i) => React.createElement("div", {
    key: i,
    style: {
      position: "absolute",
      left: `${lm.x}%`,
      top: `${mapY(lm.y)}%`,
      transform: `translate(-50%, -50%) rotate(${lm.rot}deg)`,
      fontFamily: "Geist Mono, monospace",
      fontSize: lm.size,
      letterSpacing: lm.ls,
      fontWeight: 700,
      color: lm.color,
      textShadow: "0 1px 6px rgba(var(--shade-rgb),0.8)",
      whiteSpace: "nowrap",
      pointerEvents: "none"
    }
  }, lm.label))), stages.map(s => {
    var on = s.id === selected;
    var savedHere = savedByStage[s.id];
    var label = on ? s.name.toUpperCase() : !artPrintsStageNames ? s.name.toUpperCase() : savedHere ? `★ ${_pillName(savedHere.artist.name)}${savedHere.isLive ? " · NOW" : savedHere.minsUntil <= 90 ? ` · ${savedHere.minsUntil}M` : ""}` : null;
    if (label === null) return null;
    var liveArtist = savedHere?.isLive ? savedHere.artist : null;
    var anchor = (() => {
      if (/^[NSEW]$/.test(s.labelAnchor || "")) return s.labelAnchor;
      var edgeX = s.x < 22 || s.x > 78;
      if (edgeX) {
        if (s.y >= 40 && s.y <= 60) return "N";
        if (s.y > 60) return "S";
        return "N";
      }
      if (s.y < 22) return "S";
      if (s.y > 78) return "N";
      var a = anchorFor(s);
      if (a === "E" && s.x > 62) return "W";
      if (a === "W" && s.x < 38) return "E";
      return a;
    })();
    var pos = {
      left: `${s.x}%`,
      top: `${mapY(s.y)}%`
    };
    var off = 18;
    var hx = Math.max(0, Math.min(1, (s.x - 8) / 84));
    var shiftX = `${(-hx * 100).toFixed(1)}%`;
    var tx = {
      N: {
        transform: `translate(${shiftX}, calc(-100% - ${off}px))${counterRot} translateX(var(--pill-nudge, 0px))`
      },
      S: {
        transform: `translate(${shiftX}, ${off}px)${counterRot} translateX(var(--pill-nudge, 0px))`
      },
      E: {
        transform: `translate(${off}px, -50%)${counterRot} translateX(var(--pill-nudge, 0px))`
      },
      W: {
        transform: `translate(calc(-100% - ${off}px), -50%)${counterRot} translateX(var(--pill-nudge, 0px))`
      }
    }[anchor];
    return React.createElement("div", {
      key: s.id,
      "data-stage-pill": true,
      role: "button",
      tabIndex: 0,
      "aria-label": `${s.name} stage`,
      onClick: e => {
        e.stopPropagation();
        onPickStage(s.id);
      },
      onKeyDown: e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onPickStage(s.id);
        }
      },
      style: {
        position: "absolute",
        ...pos,
        ...tx,
        pointerEvents: "auto",
        cursor: "pointer",
        background: on ? s.color : "rgba(var(--glass),0.92)",
        color: on ? _inkOnHex(s.color) : "var(--ink)",
        border: `1px solid ${on ? s.color : "var(--line-2)"}`,
        padding: on ? "4px 10px" : "3px 9px",
        borderRadius: 999,
        fontFamily: "Geist Mono, monospace",
        fontSize: on ? 9.5 : 8.5,
        letterSpacing: 1.2,
        fontWeight: 700,
        width: "max-content",
        maxWidth: "min(46vw, 170px)",
        whiteSpace: "normal",
        overflowWrap: "anywhere",
        lineHeight: 1.35,
        boxShadow: on ? `0 4px 18px ${s.color}66, 0 0 8px ${s.color}33` : "0 1px 0 rgba(0,0,0,0.4), 0 2px 12px rgba(0,0,0,0.5)",
        transition: "all 0.15s"
      }
    }, React.createElement("span", {
      style: {
        display: "inline-block",
        width: 6,
        height: 6,
        borderRadius: 6,
        background: on ? "var(--ink)" : s.color,
        marginRight: 6,
        verticalAlign: "1px",
        animation: liveArtist && !on ? "pulse 1.6s infinite" : "none"
      }
    }), label);
  }), friends.map(f => meetGroup.includes(f.id) && React.createElement("div", {
    key: f.id,
    style: {
      position: "absolute",
      left: `${f.x}%`,
      top: `${mapY(f.y)}%`,
      transform: `translate(-50%, 14px)${counterRot}`,
      background: f.color,
      color: _inkOnHex(f.color),
      padding: "2px 7px",
      borderRadius: 999,
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700,
      boxShadow: `0 3px 10px ${f.color}66`,
      pointerEvents: "none"
    }
  }, f.name.toUpperCase())), crewFriends.map(f => {
    var seen = formatLastSeen(f.ts);
    var initial = (f.name?.[0] || "?").toUpperCase();
    var atStage = f.stageId ? stages.find(s => s.id === f.stageId) : null;
    return React.createElement("div", {
      key: `crew-${f.id}`,
      style: {
        position: "absolute",
        left: `${f.x}%`,
        top: `${mapY(f.y)}%`,
        transform: `translate(-50%, calc(-100% - 4px))${counterRot}`,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        pointerEvents: "none",
        opacity: seen.freshness === "cold" ? 0.78 : 1
      }
    }, React.createElement("div", {
      style: {
        width: 32,
        height: 32,
        borderRadius: 999,
        background: f.color,
        border: "2px solid rgba(var(--ink-rgb),0.95)",
        boxShadow: `0 4px 14px ${f.color}aa, 0 0 0 1px rgba(var(--shade-rgb),0.45)`,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: _inkOnHex(f.color),
        fontFamily: "Instrument Serif, serif",
        fontSize: 18,
        fontWeight: 400,
        lineHeight: 1
      }
    }, initial), React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 4,
        background: "rgba(var(--shade-rgb),0.85)",
        color: "var(--media-ink)",
        border: "1px solid rgba(var(--ink-rgb),0.18)",
        padding: "2px 7px",
        borderRadius: 999,
        fontFamily: "Geist Mono, monospace",
        fontSize: 8,
        letterSpacing: 1.1,
        fontWeight: 700,
        whiteSpace: "nowrap"
      }
    }, React.createElement("span", {
      style: {
        width: 5,
        height: 5,
        borderRadius: 5,
        background: seen.color,
        animation: seen.freshness === "fresh" ? "pulse 1.6s infinite" : "none"
      }
    }), f.name.toUpperCase(), atStage && React.createElement("span", {
      style: {
        color: atStage.color,
        fontWeight: 700
      }
    }, "· ", (atStage.short || atStage.name).toUpperCase()), seen.label && seen.freshness !== "fresh" && React.createElement("span", {
      style: {
        color: "var(--text-2)",
        fontWeight: 500
      }
    }, "· ", seen.label)));
  }), !avatar.unplaced && React.createElement("div", {
    "data-avatar-label": true,
    style: {
      position: "absolute",
      left: `${avatar.x}%`,
      top: `${mapY(avatar.y)}%`,
      transform: `translate(-50%, -22px)${counterRot}`,
      background: "rgba(var(--signal-rgb),0.95)",
      color: "var(--on-signal)",
      padding: "2px 8px",
      borderRadius: 999,
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.3,
      fontWeight: 700,
      pointerEvents: "none",
      boxShadow: "0 3px 10px rgba(var(--signal-rgb),0.45)"
    }
  }, avatar.live ? "YOU" : "DEMO"))), compass && React.createElement("div", {
    style: {
      position: "absolute",
      top: 12,
      right: 12,
      width: 44,
      height: 44,
      borderRadius: 44,
      background: "rgba(var(--glass),0.92)",
      border: "1px solid var(--line-2)",
      boxShadow: "0 3px 10px rgba(var(--shade-rgb),0.18)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      zIndex: 5,
      pointerEvents: "none"
    }
  }, React.createElement("div", {
    style: {
      width: 32,
      height: 32,
      position: "relative",
      transform: `rotate(${mapRotate}deg)`,
      transition: "transform 0.18s linear"
    }
  }, React.createElement("div", {
    style: {
      position: "absolute",
      top: 0,
      left: "50%",
      transform: "translateX(-50%)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      fontWeight: 800,
      color: "var(--alert)",
      letterSpacing: 0.5
    }
  }, "N"), React.createElement("svg", {
    width: "32",
    height: "32",
    viewBox: "-16 -16 32 32",
    style: {
      position: "absolute",
      inset: 0
    }
  }, React.createElement("path", {
    d: "M0,-9 L2.5,2 L0,0 L-2.5,2 Z",
    fill: "var(--alert)"
  }), React.createElement("path", {
    d: "M0,9 L2.5,-2 L0,0 L-2.5,-2 Z",
    fill: "rgba(26,18,13,0.45)"
  }), React.createElement("circle", {
    cx: "0",
    cy: "0",
    r: "1.2",
    fill: "var(--ink)"
  })))));
}
function RideshareSheet({
  onClose
}) {
  if (!FESTIVAL_CONFIG.rideshareGps) {
    return React.createElement("div", {
      onClick: onClose,
      style: {
        position: "absolute",
        inset: 0,
        zIndex: 12,
        background: "rgba(var(--shade-rgb),0.45)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "flex-end",
        animation: "fadeIn .2s"
      }
    }, React.createElement("div", {
      onClick: e => e.stopPropagation(),
      style: {
        background: "var(--paper)",
        color: "var(--ink)",
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        width: "100%",
        padding: "28px 24px 36px",
        textAlign: "center"
      }
    }, React.createElement("div", {
      style: {
        width: 48,
        height: 48,
        borderRadius: "50%",
        margin: "0 auto 14px",
        background: "var(--paper-2)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 22
      }
    }, "🚗"), React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 20,
        fontWeight: 400,
        marginBottom: 6
      }
    }, "Rideshare coming soon"), React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--muted)",
        lineHeight: 1.5,
        maxWidth: 260,
        margin: "0 auto"
      }
    }, "We're mapping pickup zones for ", FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name, ". Check back closer to the festival."), React.createElement("button", {
      onClick: onClose,
      className: "mono",
      style: {
        marginTop: 18,
        padding: "10px 32px",
        borderRadius: 10,
        border: "none",
        background: "var(--ink)",
        color: "var(--paper)",
        fontSize: 10,
        letterSpacing: 1.2,
        fontWeight: 700,
        cursor: "pointer"
      }
    }, "GOT IT")));
  }
  var {
    lat,
    lng,
    label,
    note
  } = FESTIVAL_CONFIG.rideshareGps;
  var open = url => {
    window.open(url, "_blank", "noopener");
    onClose();
  };
  var nickname = encodeURIComponent(`${FESTIVAL_CONFIG.brand} Rideshare Pickup`);
  var uberUrl = `https://m.uber.com/ul/?action=setPickup&pickup[latitude]=${lat}&pickup[longitude]=${lng}&pickup[nickname]=${nickname}`;
  var lyftUrl = `https://lyft.com/ride?id=lyft&partner=&pickup[latitude]=${lat}&pickup[longitude]=${lng}`;
  return React.createElement("div", {
    onClick: onClose,
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 12,
      background: "rgba(var(--shade-rgb),0.45)",
      display: "flex",
      alignItems: "flex-end",
      animation: "fadeIn .2s"
    }
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      background: "var(--paper)",
      color: "var(--ink)",
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      width: "100%",
      padding: "14px 20px 24px",
      boxShadow: "0 -10px 40px rgba(var(--shade-rgb),0.4)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      marginBottom: 12
    }
  }, React.createElement("div", {
    style: {
      width: 36,
      height: 4,
      borderRadius: 4,
      background: "var(--line-2)"
    }
  })), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.6,
      color: "var(--muted)",
      marginBottom: 4
    }
  }, "RIDESHARE · ", label.toUpperCase()), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 24,
      lineHeight: 1.05,
      marginBottom: 10
    }
  }, "Get a ride from ", FESTIVAL_CONFIG.locationShort), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--muted)",
      lineHeight: 1.5,
      marginBottom: 16
    }
  }, note, " Pin pre-set so your driver finds you."), React.createElement("div", {
    style: {
      display: "grid",
      gap: 10
    }
  }, React.createElement("button", {
    onClick: () => open(uberUrl),
    style: {
      background: "var(--paper)",
      color: "var(--ink)",
      border: "none",
      borderRadius: 12,
      padding: "14px 16px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 12,
      letterSpacing: 1.4,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "OPEN UBER"), React.createElement("button", {
    onClick: () => open(lyftUrl),
    style: {
      background: "var(--signal)",
      color: "var(--on-signal)",
      border: "none",
      borderRadius: 12,
      padding: "14px 16px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 12,
      letterSpacing: 1.4,
      fontWeight: 700,
      cursor: "pointer"
    }
  }, "OPEN LYFT"), React.createElement("button", {
    onClick: onClose,
    style: {
      background: "transparent",
      color: "var(--muted)",
      border: "1px solid var(--line-2)",
      borderRadius: 12,
      padding: "12px 16px",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 600,
      cursor: "pointer"
    }
  }, "CANCEL")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      marginTop: 14,
      textAlign: "center"
    }
  }, "Universal links — opens app if installed, web otherwise.")));
}
function GroundPeek({
  stage,
  onClose
}) {
  return React.createElement("div", {
    style: {
      position: "absolute",
      top: 12,
      right: 12,
      width: 160,
      height: 120,
      borderRadius: 12,
      overflow: "hidden",
      background: "var(--paper)",
      border: "1px solid rgba(var(--ink-rgb),0.2)",
      boxShadow: "0 8px 24px rgba(var(--shade-rgb),0.5)",
      zIndex: 4
    }
  }, React.createElement("svg", {
    viewBox: "0 0 200 140",
    width: "100%",
    height: "100%",
    preserveAspectRatio: "xMidYMid slice"
  }, React.createElement("defs", null, React.createElement("linearGradient", {
    id: `peekSky-${stage.id}`,
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#1a0a3d"
  }), React.createElement("stop", {
    offset: "60%",
    stopColor: "#3d1a5a"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "#e85d2e"
  })), React.createElement("linearGradient", {
    id: `peekGnd-${stage.id}`,
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#2a1530"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "#0a0414"
  }))), React.createElement("rect", {
    x: "0",
    y: "0",
    width: "200",
    height: "60",
    fill: `url(#peekSky-${stage.id})`
  }), React.createElement("rect", {
    x: "0",
    y: "60",
    width: "200",
    height: "80",
    fill: `url(#peekGnd-${stage.id})`
  }), React.createElement("rect", {
    x: "60",
    y: "30",
    width: "80",
    height: "40",
    fill: "var(--paper)",
    stroke: stage.color,
    strokeWidth: "1.5"
  }), React.createElement("rect", {
    x: "72",
    y: "38",
    width: "56",
    height: "22",
    fill: stage.color,
    opacity: "0.9"
  }), React.createElement("rect", {
    x: "56",
    y: "24",
    width: "88",
    height: "4",
    fill: "var(--paper)",
    stroke: stage.color,
    strokeWidth: "0.8"
  }), [-2, -1, 0, 1, 2].map(i => React.createElement("g", {
    key: i
  }, React.createElement("circle", {
    cx: 100 + i * 16,
    cy: 26,
    r: "1.3",
    fill: stage.color
  }), React.createElement("line", {
    x1: 100 + i * 16,
    y1: 26,
    x2: 100 + i * 16 + i * 6,
    y2: 10,
    stroke: stage.color,
    strokeWidth: "1",
    opacity: "0.4",
    strokeLinecap: "round"
  }))), React.createElement("path", {
    d: "M20,80 Q100,65 180,80 L180,95 L20,95 Z",
    fill: "var(--paper)",
    opacity: "0.8"
  }), React.createElement("rect", {
    x: "65",
    y: "108",
    width: "70",
    height: "14",
    rx: "7",
    fill: "rgba(10,4,20,0.9)",
    stroke: stage.color,
    strokeWidth: "0.8"
  }), React.createElement("text", {
    x: "100",
    y: "117",
    textAnchor: "middle",
    fill: stage.color,
    fontFamily: "Geist Mono, monospace",
    fontSize: "7",
    fontWeight: "700",
    letterSpacing: "1"
  }, stage.name.toUpperCase())), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      position: "absolute",
      top: 4,
      right: 4,
      width: 20,
      height: 20,
      borderRadius: 20,
      background: "rgba(var(--shade-rgb),0.85)",
      border: "1px solid rgba(var(--ink-rgb),0.3)",
      color: "var(--media-ink)",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontSize: 10,
      padding: 0
    }
  }, "×"), React.createElement("div", {
    style: {
      position: "absolute",
      bottom: 4,
      left: 4,
      fontFamily: "Geist Mono, monospace",
      fontSize: 8,
      letterSpacing: 1.2,
      color: "var(--text-2)",
      background: "rgba(var(--shade-rgb),0.6)",
      padding: "2px 5px",
      borderRadius: 4
    }
  }, "GROUND VIEW"));
}
function _inkOn(hex) {
  return _inkOnHex(hex);
}
function StageNavBar({
  stage,
  walk,
  onDetails,
  onStop
}) {
  var eta = walkMinsLabel(walk);
  useEscapeToClose(onStop);
  return React.createElement("div", {
    style: {
      background: "var(--s1)",
      color: "var(--ink)",
      padding: "12px 12px calc(12px + env(safe-area-inset-bottom, 0px)) 16px",
      borderTopLeftRadius: "var(--rad-lg)",
      borderTopRightRadius: "var(--rad-lg)",
      boxShadow: "var(--e2)",
      display: "flex",
      alignItems: "center",
      gap: 10,
      flexWrap: "wrap",
      animation: "sheetUp 0.25s var(--ease-smooth)"
    }
  }, React.createElement("div", {
    className: "duo-well",
    style: {
      width: 40,
      height: 40,
      borderRadius: "50%",
      flexShrink: 0,
      color: "var(--acc-ink)",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.4",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M3 11l19-9-9 19-2-8-8-2z"
  }))), React.createElement("div", {
    style: {
      flex: "1 1 120px",
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink3"
  }, "Routing to"), React.createElement("div", {
    className: "duo-headline duo-name",
    style: {
      marginTop: 2
    }
  }, stage.name), React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 1
    }
  }, eta ? `~${eta} min \u00b7 ` : "", "follow the route")), React.createElement("button", {
    onClick: onDetails,
    "aria-label": "Show stage details",
    className: "duo-chip"
  }, React.createElement("span", null, "Details")), React.createElement("button", {
    onClick: onStop,
    "aria-label": "Stop routing",
    className: "duo-btn",
    style: {
      flexShrink: 0,
      background: "var(--s3)",
      color: "var(--ink)",
      minHeight: 44,
      padding: "0 14px",
      fontSize: 14
    }
  }, "Stop"));
}
function BottomSheet({
  stage,
  nowAtStage,
  dist,
  walk,
  peek,
  setPeek,
  meetMode,
  meetTarget,
  friends,
  meetGroup = [],
  avatar,
  onClose,
  onCancelMeet,
  onOpenArtist,
  onGoHere,
  stageSaved,
  onToggleSave,
  state,
  setState
}) {
  if (meetMode && meetTarget && meetTarget.textOnly) {
    var who = meetGroup.map(id => friends.find(fr => fr.id === id)?.name).filter(Boolean);
    return React.createElement("div", {
      "data-meet-text-only": "",
      style: {
        background: "var(--s1)",
        color: "var(--ink)",
        padding: "14px 16px 12px",
        borderTopLeftRadius: "var(--rad-lg)",
        borderTopRightRadius: "var(--rad-lg)",
        boxShadow: "var(--e2)"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10
      }
    }, React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "duo-label duo-acc"
    }, "Meeting"), React.createElement("div", {
      className: "duo-headline duo-name",
      style: {
        marginTop: 2
      }
    }, meetTarget.label), React.createElement("div", {
      className: "duo-body-s duo-ink2",
      style: {
        marginTop: 4
      }
    }, who.length ? `You + ${who.join(" + ")} · ` : "", "Stage positions are pending on this map, so there is no pin or route. Meet by name.")), React.createElement("button", {
      onClick: onCancelMeet,
      className: "duo-chip"
    }, React.createElement("span", null, "End"))));
  }
  if (meetMode && meetTarget) {
    var groupFriends = meetGroup.map(id => friends.find(fr => fr.id === id)).filter(Boolean);
    var youDist = Math.sqrt((meetTarget.x - avatar.x) ** 2 + (meetTarget.y - avatar.y) ** 2);
    var youMins = distToMins(youDist, avatar);
    var fEtas = groupFriends.map(f => ({
      f,
      mins: distToMins(Math.sqrt((meetTarget.x - f.x) ** 2 + (meetTarget.y - f.y) ** 2))
    }));
    var knownEtas = [youMins, ...fEtas.map(e => e.mins)].filter(m => m != null);
    var eta = knownEtas.length ? Math.max(...knownEtas) : null;
    var title = groupFriends.length === 0 ? meetTarget.stageId || meetTarget.isAmenity ? meetTarget.label : "Pinned spot" : groupFriends.length === 1 ? `You + ${groupFriends[0].name}` : `Group · ${groupFriends.length + 1} people`;
    var routingLabel = !avatar?.live ? "ROUTE PREVIEW" : "YOUR LOCATION LIVE";
    return React.createElement("div", {
      style: {
        background: "var(--s1)",
        color: "var(--ink)",
        padding: "14px 16px 12px",
        borderTopLeftRadius: "var(--rad-lg)",
        borderTopRightRadius: "var(--rad-lg)",
        boxShadow: "var(--e2)"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        marginBottom: 10
      }
    }, React.createElement("div", {
      style: {
        width: 40,
        height: 40,
        borderRadius: 40,
        background: "var(--acc)",
        color: "var(--on-acc)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0
      }
    }, React.createElement("svg", {
      width: "18",
      height: "18",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2"
    }, React.createElement("path", {
      d: "M12 2 C8 2 5 5 5 9 c0 5 7 13 7 13 s7-8 7-13 c0-4-3-7-7-7z"
    }), React.createElement("circle", {
      cx: "12",
      cy: "9",
      r: "2.5",
      fill: "currentColor"
    }))), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "duo-label duo-acc"
    }, "Meeting"), React.createElement("div", {
      className: "duo-headline",
      style: {
        marginTop: 2
      }
    }, title), React.createElement("div", {
      className: "duo-data-s duo-ink2",
      style: {
        marginTop: 2
      }
    }, eta == null ? "" : `ETA ~${eta} MIN \u00b7 `, routingLabel)), React.createElement("button", {
      onClick: onCancelMeet,
      className: "duo-chip"
    }, React.createElement("span", null, "End"))), React.createElement("div", {
      style: {
        display: "flex",
        flexWrap: "wrap",
        gap: 8
      }
    }, React.createElement("div", {
      className: "duo-card",
      style: {
        flex: "1 0 calc(50% - 4px)",
        padding: "10px 12px"
      }
    }, React.createElement("div", {
      className: "duo-label duo-ink3"
    }, "Your ETA"), React.createElement("div", {
      className: "duo-clock",
      style: {
        fontSize: 22,
        marginTop: 4
      }
    }, youMins == null ? React.createElement("span", {
      className: "duo-data-s duo-ink2"
    }, "No estimate here") : React.createElement(React.Fragment, null, youMins, " ", React.createElement("span", {
      style: {
        fontSize: 11
      }
    }, "min")))), fEtas.map(({
      f,
      mins
    }) => React.createElement("div", {
      key: f.id,
      className: "duo-card",
      style: {
        flex: "1 0 calc(50% - 4px)",
        padding: "10px 12px"
      }
    }, React.createElement("div", {
      className: "duo-label duo-ink3"
    }, f.name, " ETA"), React.createElement("div", {
      className: "duo-clock",
      style: {
        fontSize: 22,
        marginTop: 4
      }
    }, mins == null ? React.createElement("span", {
      className: "duo-data-s duo-ink2"
    }, "No estimate here") : React.createElement(React.Fragment, null, mins, " ", React.createElement("span", {
      style: {
        fontSize: 11
      }
    }, "min")))))));
  }
  if (!stage) return null;
  return React.createElement(StageLineupSheet, {
    stage: stage,
    walk: walk,
    dist: dist,
    distM: gridDistMeters(avatar.x, avatar.y, stage.x, stage.y, avatar),
    peek: peek,
    setPeek: setPeek,
    onClose: onClose,
    onOpenArtist: onOpenArtist,
    onGoHere: onGoHere,
    stageSaved: stageSaved,
    onToggleSave: onToggleSave,
    nowAtStage: nowAtStage,
    state: state,
    setState: setState
  });
}
function YourStagePhotosStrip({
  stageId,
  accent,
  onOpen,
  stageObj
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
    var out = [];
    for (var n of Object.keys(moments)) {
      var _loop5 = function (m) {
        if (!m.artistId) return 1;
        var a = ARTISTS.find(x => x.id === m.artistId);
        if (a?.stage === stageId) out.push(m);
      };
      for (var m of moments[n] || []) {
        if (_loop5(m)) continue;
      }
    }
    return out.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [moments, stageId]);
  if (mine.length === 0) return null;
  var preview = mine.slice(0, 6);
  var more = mine.length - preview.length;
  return React.createElement("div", {
    className: "duo-card",
    style: {
      marginBottom: 10,
      padding: "12px 12px 10px 14px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap",
      marginBottom: 6
    }
  }, React.createElement("div", null, React.createElement("div", {
    className: "duo-label duo-ink3"
  }, "Your nights at this stage"), React.createElement("div", {
    className: "duo-body-s",
    style: {
      color: "var(--ink)",
      marginTop: 3
    }
  }, mine.length, " ", mine.length === 1 ? "memory" : "memories", " saved")), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      alignItems: "center"
    }
  }, stageObj && mine.length > 0 && React.createElement(React.Fragment, null, React.createElement("button", {
    onClick: () => window._shareStageCollage?.(stageObj, mine),
    className: "duo-chip",
    title: "Share a photo collage of your nights at this stage"
  }, React.createElement("span", null, "Share")), React.createElement("button", {
    onClick: () => window._shareStageCollage?.(stageObj, mine, "gif"),
    className: "duo-chip",
    title: "Share an animated GIF of your nights at this stage"
  }, React.createElement("span", null, "GIF"))), React.createElement("button", {
    onClick: onOpen,
    className: "duo-link"
  }, "View all →"))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 6,
      overflowX: "auto",
      margin: "0 -2px",
      padding: "0 2px 2px",
      scrollbarWidth: "none",
      WebkitOverflowScrolling: "touch"
    }
  }, preview.map(m => React.createElement(_YourMomentThumb, {
    key: m.id,
    moment: m,
    accent: accent,
    onClick: () => onOpen(m.night)
  })), more > 0 && React.createElement("button", {
    onClick: onOpen,
    className: "duo-data",
    "aria-label": `View all ${mine.length} memories`,
    style: {
      width: 76,
      height: 76,
      flexShrink: 0,
      borderRadius: "var(--rad-sm)",
      background: "var(--s3)",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer"
    }
  }, "+", more)));
}
function StageLineupSheet({
  stage,
  walk,
  dist,
  distM,
  peek,
  setPeek,
  onClose,
  onOpenArtist,
  onGoHere,
  stageSaved,
  onToggleSave,
  nowAtStage,
  state,
  setState
}) {
  var [day, setDay] = React.useState(NOW.day);
  var [expanded, setExpanded] = React.useState(false);
  var toSlot = t => {
    var h = parseInt(t.split(":")[0]);
    return h < 8 ? h + 24 : h;
  };
  var sets = activeLineup().filter(a => a.stage === stage.id && a.day === day).sort((a, b) => setTimingMin(a) && setTimingMin(b) ? toSlot(a.start) - toSlot(b.start) : compareSetsByTime(a, b, STAGES));
  var totalAcrossDays = activeLineup().filter(a => a.stage === stage.id).length;
  var heroInk = _inkOn(stage.color);
  var closer = sets.filter(a => a.start && !(typeof setTimesUnconfirmed === "function" && setTimesUnconfirmed(a))).sort((a, b) => toSlot(b.start) * 60 + parseInt(b.start.split(":")[1] || 0) - (toSlot(a.start) * 60 + parseInt(a.start.split(":")[1] || 0)))[0] || null;
  useEscapeToClose(onClose);
  var cellNote = t => t == null ? null : String(t).charAt(0) + String(t).slice(1).toLowerCase();
  return React.createElement("div", {
    style: {
      background: "var(--s1)",
      color: "var(--ink)",
      padding: "0 0 10px",
      borderTopLeftRadius: "var(--rad-lg)",
      borderTopRightRadius: "var(--rad-lg)",
      boxShadow: "var(--e2)",
      maxHeight: expanded ? "72vh" : "auto",
      display: "flex",
      flexDirection: "column",
      overflow: "hidden",
      animation: "sheetUp 0.3s var(--ease-smooth)"
    }
  }, React.createElement("div", {
    style: {
      padding: "6px 16px 4px",
      position: "relative"
    }
  }, React.createElement("div", {
    onClick: () => setExpanded(e => !e),
    style: {
      display: "flex",
      justifyContent: "center",
      cursor: "pointer",
      padding: "2px 0 8px"
    }
  }, React.createElement("div", {
    style: {
      width: 36,
      height: 4,
      borderRadius: 4,
      background: "var(--line-2)"
    }
  })), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "flex-start",
      gap: 10
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      marginBottom: 4
    }
  }, React.createElement("i", {
    "aria-hidden": "true",
    style: {
      width: 10,
      height: 10,
      borderRadius: "50%",
      background: stage.color,
      flexShrink: 0
    }
  }), stage.short, " · Stage"), React.createElement("div", {
    className: "duo-title duo-name"
  }, stage.name)), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    style: {
      background: "var(--s3)",
      border: "none",
      color: "var(--ink)",
      borderRadius: "50%",
      width: 44,
      height: 44,
      padding: 0,
      cursor: "pointer",
      fontSize: 20,
      flexShrink: 0,
      marginRight: -6,
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    }
  }, "×"))), React.createElement("div", {
    style: {
      display: "grid",
      gridTemplateColumns: "repeat(auto-fit, minmax(104px, 1fr))",
      gap: 8,
      padding: "8px 16px 0"
    }
  }, (walk.known === false && distM == null && closer ? [{
    label: "Sets",
    value: `${sets.length}`,
    unit: day === NOW.night ? "today" : "set day",
    note: `${totalAcrossDays} · ${DAYS.length} NIGHTS`
  }, {
    label: "Closes",
    value: fmt12(closer.start).replace(/\s*[AP]M$/i, ""),
    unit: (fmt12(closer.start).match(/[AP]M$/i) || [""])[0],
    name: closer,
    wide: true
  }] : [walk.known === false ? {
    label: "Walk",
    value: "—",
    unit: "",
    note: "UNSURVEYED"
  } : {
    label: "Walk",
    value: walkMinsLabel(walk),
    unit: "min",
    note: walk.peak ? "PEAK" : walk.plan ? "PLAN 20+" : null
  }, distM == null ? {
    label: "Distance",
    value: "—",
    unit: "",
    note: "UNSURVEYED"
  } : {
    label: "Distance",
    value: `${distM}`,
    unit: "m",
    note: null
  }, {
    label: "Sets",
    value: `${sets.length}`,
    unit: day === NOW.night ? "today" : "set day",
    note: `${totalAcrossDays} · ${DAYS.length} NIGHTS`
  }]).map(c => c.name ? React.createElement("button", {
    key: c.label,
    "data-stage-closer": c.name.id,
    onClick: () => onOpenArtist(c.name.id),
    className: "duo-card duo-lift",
    "aria-label": `Closes: ${c.name.name}, ${c.value} ${c.unit}`.trim(),
    style: {
      gridColumn: "span 2",
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "10px 12px",
      minWidth: 0,
      minHeight: 44,
      border: "none",
      textAlign: "left",
      font: "inherit",
      color: "var(--ink)",
      cursor: "pointer"
    }
  }, React.createElement(DuoAvatar, {
    name: c.name.name,
    size: 44,
    ring: "on"
  }), React.createElement("span", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("span", {
    className: "duo-label duo-ink3",
    style: {
      display: "block"
    }
  }, c.label, " · ", c.value, " ", c.unit), React.createElement("span", {
    className: "duo-headline duo-name",
    style: {
      display: "block",
      fontWeight: 700,
      marginTop: 4,
      overflowWrap: "anywhere"
    }
  }, actDisplayName(c.name.name)))) : React.createElement("div", {
    key: c.label,
    className: "duo-card",
    style: {
      padding: "10px 12px",
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-label duo-ink3"
  }, c.label), React.createElement("div", {
    className: "duo-clock",
    style: {
      fontSize: 24,
      marginTop: 6,
      color: "var(--ink)"
    }
  }, c.value, c.unit ? React.createElement("span", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400,
      letterSpacing: 0
    }
  }, " ", c.unit) : null), c.note && React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 4
    }
  }, cellNote(c.note))))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      padding: "10px 16px 0"
    }
  }, onGoHere ? React.createElement("button", {
    onClick: () => onGoHere(stage),
    className: "duo-btn pri",
    style: {
      flex: 2,
      minHeight: 48,
      fontSize: 15,
      padding: "0 10px"
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.4",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M3 11l19-9-9 19-2-8-8-2z"
  })), "Go here") : React.createElement("div", {
    "data-stage-no-route": "",
    className: "duo-data-s duo-ink2",
    style: {
      flex: 2,
      minHeight: 48,
      display: "flex",
      alignItems: "center"
    }
  }, "Position pending · no route"), React.createElement("button", {
    onClick: () => setPeek(p => !p),
    "aria-pressed": peek,
    className: "duo-btn",
    style: {
      flex: 1,
      minHeight: 48,
      fontSize: 15,
      padding: "0 8px",
      background: peek ? "var(--acc-14)" : "var(--s3)",
      color: peek ? "var(--acc-ink)" : "var(--ink)"
    }
  }, "Peek"), React.createElement("button", {
    onClick: () => onToggleSave?.(stage.id),
    "aria-pressed": !!stageSaved,
    "aria-label": stageSaved ? "Saved — remove this stage" : "Save this stage",
    className: "duo-btn",
    style: {
      flex: 1,
      minHeight: 48,
      fontSize: 15,
      padding: "0 8px",
      background: stageSaved ? "var(--acc-14)" : "var(--s3)",
      color: stageSaved ? "var(--acc-ink)" : "var(--ink)"
    }
  }, stageSaved ? "♥ Saved" : "♡ Save")), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      padding: "6px 16px 2px",
      alignItems: "center",
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "lineup",
      lineupDay: day,
      stageFilter: stage.id
    }),
    className: "duo-chip"
  }, React.createElement("span", null, "Full lineup")), walk.known !== false && walk.lo > 25 && React.createElement("span", {
    className: "duo-data-s",
    style: {
      color: "var(--clash)"
    }
  }, "↗ Far · ", walk.lo, " min")), React.createElement("div", {
    style: {
      padding: "6px 16px 0"
    }
  }, stage.vibe && React.createElement("div", {
    className: "duo-well",
    style: {
      marginBottom: 10,
      padding: "10px 12px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      gap: 8,
      flexWrap: "wrap"
    }
  }, React.createElement("div", {
    className: "duo-label",
    style: {
      color: "var(--ink)"
    }
  }, stage.vibe), stage.peak && React.createElement("div", {
    className: "duo-data-s duo-ink2"
  }, "Peaks ", stage.peak)), stage.vibeNote && React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 4,
      fontWeight: 400
    }
  }, stage.vibeNote)), React.createElement(YourStagePhotosStrip, {
    stageId: stage.id,
    accent: stage.color,
    stageObj: stage,
    onOpen: n => setState({
      ...state,
      tab: "memories",
      memoriesNight: n || NOW.day,
      focusStage: null
    })
  }), React.createElement("div", {
    className: "duo-seg",
    role: "radiogroup",
    "aria-label": "Day",
    style: {
      marginBottom: 10
    }
  }, DAYS.map(d => {
    var on = d.n === day;
    var count = activeLineup().filter(a => a.stage === stage.id && a.day === d.n).length;
    return React.createElement("button", {
      key: d.n,
      role: "radio",
      "aria-checked": on,
      onClick: () => {
        setDay(d.n);
        setExpanded(true);
      },
      style: {
        minHeight: 44,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2
      }
    }, React.createElement("span", null, d.label), React.createElement("span", {
      className: "duo-data-s",
      style: {
        color: on ? "var(--ink-2)" : "var(--ink-3)"
      }
    }, count, " sets"));
  })), day === NOW.night && nowAtStage && React.createElement("div", {
    onClick: () => onOpenArtist(setActs(nowAtStage, state?.saved)[0].id),
    "data-on-stage-now": true,
    className: "duo-card duo-lift",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      padding: "10px 12px",
      marginBottom: 8,
      cursor: "pointer"
    }
  }, React.createElement(DuoAvatar, {
    name: setActs(nowAtStage, state?.saved).map(a => a.name).join(" + "),
    size: 42,
    ring: "on"
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement(DuoLive, null, "On stage now"), React.createElement("div", {
    className: "duo-headline duo-name",
    style: {
      fontWeight: 700,
      marginTop: 2
    }
  }, setActsLine(setActs(nowAtStage, state?.saved))), React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 2
    }
  }, fmt12(nowAtStage.start), "–", fmt12(nowAtStage.end)))), React.createElement("div", {
    style: {
      overflowY: "auto",
      flex: 1,
      maxHeight: expanded ? "50vh" : 180,
      paddingBottom: 6,
      margin: "0 -4px",
      padding: "0 4px"
    }
  }, sets.length === 0 && React.createElement("div", {
    style: {
      padding: "20px 0",
      textAlign: "center"
    }
  }, React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400,
      fontSize: 15
    }
  }, "No sets scheduled — stage dark tonight")), sets.map(s => {
    var live = isSetLive(s);
    var isSaved = state?.saved?.includes(s.id);
    var toggleSaveSet = e => {
      e.stopPropagation();
      if (!state || !setState) return;
      setState(st => ({
        ...st,
        saved: isSaved ? st.saved.filter(id => id !== s.id) : [...new Set([...st.saved, s.id])]
      }));
    };
    return React.createElement("div", {
      key: s.id,
      onClick: () => onOpenArtist(s.id),
      className: "duo-lrow" + (live ? " live" : isSaved ? " plan" : ""),
      style: {
        cursor: "pointer",
        margin: 0,
        paddingLeft: 8
      }
    }, React.createElement("div", {
      style: {
        width: 72,
        flexShrink: 0
      }
    }, !setTimesUnconfirmed(s) && React.createElement(React.Fragment, null, React.createElement("div", {
      className: "duo-data",
      style: {
        fontSize: 13,
        color: "var(--ink)"
      }
    }, fmt12(s.start)), React.createElement("div", {
      className: "duo-data-s duo-ink2"
    }, fmt12(s.end)))), React.createElement(DuoAvatar, {
      name: s.name,
      size: 42,
      ring: live || isSaved ? "on" : ""
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "duo-headline duo-name",
      style: {
        fontWeight: 700
      }
    }, actDisplayName(s.name)), React.createElement("div", {
      className: "duo-body-s duo-ink2",
      style: {
        fontWeight: 400
      }
    }, live ? React.createElement("span", {
      style: {
        color: "var(--live)"
      }
    }, "Live · ") : null, s.genre), setTimesUnconfirmed(s) && React.createElement("div", {
      "data-set-time-status": true,
      className: "duo-body-s duo-ink2",
      style: {
        fontWeight: 400
      }
    }, SET_TIMES_UNCONFIRMED)), React.createElement("button", {
      onClick: toggleSaveSet,
      "aria-pressed": !!isSaved,
      "aria-label": isSaved ? `Remove ${s.name} from saved sets` : `Save ${s.name}`,
      className: "duo-add"
    }, React.createElement("span", null, isSaved ? React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.4",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, React.createElement("path", {
      d: "M5 12.5l4.5 4.5L19 7"
    })) : React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.2",
      strokeLinecap: "round"
    }, React.createElement("path", {
      d: "M12 5v14M5 12h14"
    })))));
  })), !expanded && sets.length > 3 && React.createElement("button", {
    onClick: () => setExpanded(true),
    className: "duo-link",
    style: {
      marginTop: 2,
      padding: "0 4px"
    }
  }, "See all ", sets.length, " sets ↓"), React.createElement(PhotoCreditLink, null)));
}
function _crewRowToThreadItem(row, myPid) {
  return {
    id: row.id,
    from: row.sender_pid === myPid ? "me" : "them",
    text: row.body,
    ts: new Date(row.created_at).getTime(),
    status: "sent"
  };
}
function MessageDrawer({
  friend,
  myPresId,
  avatarStage,
  saved = [],
  onClose,
  onSwitchToMeet
}) {
  var isRealDM = !!(myPresId && friend.presId && typeof sbDMSend === "function");
  var myName = plurskyLocalName() || "Me";
  var [thread, setThread] = React.useState(() => loadThread(friend.id));
  var [draft, setDraft] = React.useState("");
  var [typing, setTyping] = React.useState(false);
  var scrollerRef = React.useRef(null);
  var replyTimer = React.useRef(null);
  var threadRef = React.useRef(thread);
  var openRef = React.useRef(true),
    heardRef = React.useRef({});
  var sendingRef = React.useRef(new Set());
  var put = change => {
    threadRef.current = change(openRef.current ? threadRef.current : loadThread(friend.id));
    setThread(threadRef.current);
    return saveThread(friend.id, threadRef.current);
  };
  React.useEffect(() => {
    markRead(friend.id);
    openRef.current = true;
    return () => {
      openRef.current = false;
      if (replyTimer.current) clearTimeout(replyTimer.current);
    };
  }, [friend.id]);
  React.useEffect(() => {
    var on = e => {
      if (e.detail.friendId === friend.id) put(t => _notSent(t, e.detail.sid));
    };
    window.addEventListener("plursky-not-sent", on);
    return () => window.removeEventListener("plursky-not-sent", on);
  }, [friend.id]);
  React.useEffect(() => {
    if (!isRealDM) return;
    var cancelled = false;
    heardRef.current = {};
    var add = (rows, live) => {
      if (cancelled) return false;
      if (typeof live === "string") heardRef.current[live] = 0;
      return put(t => _joinThread(t, rows.map(r => _crewRowToThreadItem(r, myPresId)), live === true));
    };
    var unsub = sbDMThread(myPresId, friend, add, row => {
      add([row], true);
      if (row.sender_pid !== myPresId) setTyping(false);
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [isRealDM, myPresId, friend.presId]);
  React.useEffect(() => {
    if (scrollerRef.current) scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
  }, [thread, typing]);
  var status = friend.stageId ? {
    stage: friend.stageId,
    ts: friend.ts
  } : friendStatus(friend.id);
  var friendStage = STAGES.find(s => s.id === status?.stage);
  var statusAge = status?.ts ? Math.round((Date.now() - status.ts) / 60000) : 0;
  var send = async text => {
    var trimmed = text.trim();
    if (!trimmed) return;
    var stamped = _msgText(trimmed + (avatarStage && /(my (loc|spot)|where|here)/i.test(trimmed) && !/[a-z]field|stage/i.test(trimmed) ? ` (${STAGES.find(s => s.id === avatarStage)?.short || ""})` : ""));
    var optimisticTs = Math.max(Date.now(), ...threadRef.current.map(m => m.ts + 1));
    var sid = isRealDM ? _outId() : undefined;
    var optimistic = {
      from: "me",
      text: stamped,
      ts: optimisticTs,
      sid,
      status: isRealDM || !navigator.onLine ? "queued" : "sent",
      after: _threadAfter(threadRef.current, heardRef.current),
      seen: _threadAfter(threadRef.current)
    };
    if (isRealDM) sendingRef.current.add(optimisticTs);
    put(t => [...t, optimistic]);
    setDraft("");
    if (isRealDM) {
      var {
        error,
        queued,
        id
      } = await sbDMSend(myPresId, friend, myName, stamped, sid);
      sendingRef.current.delete(optimisticTs);
      var sent = m => m.ts === optimisticTs && m.from === "me" && m.id == null;
      if (id) put(t => t.some(m => m.id === id) ? t.filter(m => !sent(m)) : t.map(m => sent(m) ? {
        ...m,
        id,
        status: "sent"
      } : m));else if (!error) put(t => t.map(m => sent(m) ? {
        ...m,
        status: queued ? "queued" : "sent"
      } : m));
      if (error && error !== "queued") {
        put(t => t.map(m => sent(m) ? {
          ...m,
          status: "failed"
        } : m));
      }
    } else {
      var [reply, delay] = _fakeReply(stamped);
      setTyping(true);
      replyTimer.current = setTimeout(() => {
        setTyping(false);
        put(t => [...t, {
          from: "them",
          text: reply,
          ts: Date.now()
        }]);
      }, delay);
    }
  };
  var sendNativeSMS = async () => {
    var text = `(via Plursky) at ${avatarStage ? STAGES.find(s => s.id === avatarStage)?.name : FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} — meet up?`;
    if (navigator.share) {
      try {
        await navigator.share({
          text,
          title: `to ${friend.name}`
        });
        return;
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      window.plurskyToast?.("Message copied. Paste it into a text.");
    } catch {
      window.plurskyToast?.("Couldn't copy the message.", {
        error: true
      });
    }
  };
  var fmtTime = ts => {
    var d = new Date(ts);
    return d.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit"
    });
  };
  return React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 50
    }
  }, React.createElement("div", {
    onClick: onClose,
    style: {
      position: "absolute",
      inset: 0,
      background: "rgba(var(--shade-rgb),0.45)",
      animation: "fadeIn .2s"
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      background: "var(--paper)",
      color: "var(--ink)",
      borderTopLeftRadius: 22,
      borderTopRightRadius: 22,
      height: "82%",
      display: "flex",
      flexDirection: "column",
      boxShadow: "0 -14px 36px rgba(var(--shade-rgb),0.45)"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 11,
      padding: "14px 16px 12px",
      borderBottom: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      width: 42,
      height: 42,
      borderRadius: 42,
      background: friend.avatarTone,
      color: "rgb(var(--shade-rgb))",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      fontFamily: "Instrument Serif, serif",
      fontSize: 20,
      position: "relative",
      flexShrink: 0
    }
  }, friend.name[0], !navigator.onLine ? null : React.createElement("div", {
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
      fontSize: 22,
      lineHeight: 1
    }
  }, friend.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      marginTop: 3,
      textTransform: "uppercase",
      display: "flex",
      alignItems: "center",
      gap: 6
    }
  }, friendStage ? `${friendStage.name} · ${statusAge < 1 ? "just now" : `${statusAge}m ago`}` : "Stage not shared")), React.createElement("button", {
    onClick: onSwitchToMeet,
    title: "Meet here",
    className: "hit",
    style: {
      background: "transparent",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      borderRadius: 999,
      padding: "7px 10px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "📍 MEET"), React.createElement("button", {
    onClick: sendNativeSMS,
    title: "Share where you are",
    className: "hit",
    style: {
      background: "transparent",
      border: "1px solid var(--line-2)",
      color: "var(--ink)",
      borderRadius: 999,
      padding: "7px 10px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 9,
      letterSpacing: 1.2,
      fontWeight: 700
    }
  }, "SMS"), React.createElement("button", {
    onClick: onClose,
    "aria-label": "Close",
    className: "hit",
    style: {
      background: "transparent",
      border: "none",
      cursor: "pointer",
      color: "var(--muted)",
      padding: 4,
      fontSize: 22,
      lineHeight: 1
    }
  }, "×")), !navigator.onLine && React.createElement("div", {
    style: {
      padding: "5px 16px",
      background: "rgba(var(--signal-rgb),0.08)",
      borderBottom: "1px solid rgba(var(--signal-rgb),0.18)"
    }
  }, React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--ember-ink)",
      fontWeight: 700
    }
  }, "⚠ OFFLINE · MESSAGES QUEUE & SEND WHEN YOU'RE BACK ONLINE")), React.createElement("div", {
    ref: scrollerRef,
    style: {
      flex: 1,
      overflowY: "auto",
      padding: "14px 16px"
    }
  }, thread.length === 0 && React.createElement("div", {
    style: {
      textAlign: "center",
      padding: 32
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 18,
      color: "var(--muted)",
      fontStyle: "italic"
    }
  }, "No messages yet"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--muted)",
      marginTop: 6
    }
  }, "TAP A QUICK REPLY ↓")), thread.map((m, i) => {
    var mine = m.from === "me";
    var showTime = i === 0 || m.ts - thread[i - 1].ts > 1000 * 60 * 5;
    return React.createElement(React.Fragment, {
      key: i
    }, showTime && React.createElement("div", {
      className: "mono",
      style: {
        textAlign: "center",
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        margin: "8px 0 6px",
        textTransform: "uppercase"
      }
    }, fmtTime(m.ts)), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: mine ? "flex-end" : "flex-start",
        marginBottom: 4
      }
    }, React.createElement("div", {
      style: {
        maxWidth: "76%",
        padding: "8px 12px",
        borderRadius: 18,
        background: mine ? "var(--ember)" : "var(--paper-2)",
        color: mine ? "var(--ink)" : "var(--ink)",
        fontSize: 14,
        lineHeight: 1.35,
        borderBottomRightRadius: mine ? 6 : 18,
        borderBottomLeftRadius: mine ? 18 : 6
      }
    }, m.text)), mine && m.status === "failed" && React.createElement("div", {
      "data-dm-failed": true,
      style: {
        textAlign: "right",
        fontSize: 12,
        color: "var(--alert)",
        marginRight: 4,
        marginBottom: 4
      }
    }, "Not sent"), mine && m.status === "queued" && thread[i + 1]?.status !== "queued" && React.createElement("div", {
      className: "mono",
      style: {
        textAlign: "right",
        fontSize: 8,
        letterSpacing: 1.2,
        color: "var(--ember-ink)",
        marginRight: 4,
        marginBottom: 4
      }
    }, sendingRef.current.has(m.ts) ? "SENDING" : "QUEUED"));
  }), typing && React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "flex-start",
      marginBottom: 4
    }
  }, React.createElement("div", {
    style: {
      padding: "10px 14px",
      borderRadius: 18,
      background: "var(--paper-2)",
      display: "flex",
      gap: 4,
      borderBottomLeftRadius: 6
    }
  }, [0, 1, 2].map(i => React.createElement("span", {
    key: i,
    style: {
      width: 6,
      height: 6,
      borderRadius: 6,
      background: "var(--muted)",
      animation: `tdot 1.2s ${i * 0.15}s infinite`
    }
  }))))), React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 6,
      overflowX: "auto",
      scrollbarWidth: "none",
      padding: "8px 14px 6px",
      borderTop: "1px solid var(--line)"
    }
  }, (() => {
    var myStage = avatarStage ? STAGES.find(s => s.id === avatarStage) : null;
    var at = friend?.stage || friend?.stageId;
    var friendStage = at ? STAGES.find(s => s.id === at) : null;
    var nextSavedSet = saved && saved.length ? findNextSavedSet(saved) : null;
    var smart = buildSmartReplies({
      myStage,
      friendStage,
      nextSavedSet
    });
    var all = [...smart, ...QUICK_REPLIES];
    return all.map((qr, i) => React.createElement("button", {
      key: `${qr.tag}-${i}`,
      onClick: () => send(qr.text),
      className: "mono",
      "data-quick-reply": qr.smart ? "smart" : "stock",
      style: {
        flexShrink: 0,
        maxWidth: "100%",
        padding: "6px 11px",
        borderRadius: qr.smart ? 14 : 999,
        textAlign: "left",
        overflowWrap: "anywhere",
        background: qr.smart ? "var(--ember)" : "var(--paper-2)",
        color: qr.smart ? "var(--ink)" : "var(--ink)",
        border: qr.smart ? "none" : "1px solid var(--line-2)",
        fontSize: 10,
        letterSpacing: 1.1,
        fontWeight: 600,
        cursor: "pointer",
        textTransform: "uppercase",
        display: "inline-flex",
        alignItems: "center",
        gap: 4
      }
    }, qr.smart && React.createElement("span", {
      style: {
        fontSize: 9
      }
    }, "✨"), qr.tag));
  })()), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "8px 14px 14px"
    }
  }, React.createElement("input", {
    type: "text",
    placeholder: "Message…",
    value: draft,
    onChange: e => setDraft(e.target.value),
    onKeyDown: e => {
      if (e.key === "Enter") send(draft);
    },
    style: {
      flex: 1,
      padding: "10px 14px",
      borderRadius: 999,
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      fontFamily: "Geist, sans-serif",
      fontSize: 16,
      minWidth: 0,
      color: "var(--ink)",
      outline: "none"
    }
  }), React.createElement("button", {
    onClick: () => send(draft),
    disabled: !draft.trim(),
    "aria-label": "Send message",
    style: {
      width: 44,
      height: 44,
      borderRadius: 44,
      flexShrink: 0,
      background: draft.trim() ? "var(--ember)" : "var(--line-2)",
      color: "var(--ink)",
      border: "none",
      cursor: draft.trim() ? "pointer" : "default",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      transition: "background .2s"
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.4",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 19 V5"
  }), React.createElement("path", {
    d: "M5 12 L12 5 L19 12"
  }))))));
}
Object.assign(window, {
  MapScreen,
  WALK_PAIRS,
  _pairKey,
  geometryVerifiedFor,
  _geomVerifiedMemo,
  MAP_REGISTRATION_SOURCED,
  readoutHonest,
  posterTierFor,
  POSTER_TIER,
  POSTER_OPACITY_UNCHECKED,
  POSTER_OPACITY_FITTED,
  artGeorefFor,
  ART_GEOREF,
  OFFICIAL_MAP_SRC,
  _geoPlateCorners,
  REAL_MAP_PLACES_CHECKED,
  REAL_MAP_AMENITIES,
  _realMapTarget,
  _meetTargetFor,
  _groundsLngLats
});