var _SAVED_FESTIVALS_KEY = "plursky_saved_festivals_v1";
var _LANDING_MIGRATED_KEY = "plursky_landing_migrated_v1";
function readSavedFestivals() {
  try {
    var raw = JSON.parse(localStorage.getItem(_SAVED_FESTIVALS_KEY) || "null");
    if (!raw) return [];
    var ids = Array.isArray(raw) ? raw : Array.isArray(raw.ids) ? raw.ids : [];
    return [...new Set(ids.filter(id => typeof id === "string" && id))];
  } catch {
    return [];
  }
}
function writeSavedFestivals(ids) {
  try {
    localStorage.setItem(_SAVED_FESTIVALS_KEY, JSON.stringify({
      v: 1,
      ids: [...new Set(ids || [])]
    }));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky-saved-festivals-change"));
  } catch {}
  return readSavedFestivals();
}
function isFestivalSaved(id) {
  return !!id && readSavedFestivals().includes(id);
}
function saveFestival(id) {
  if (!id) return readSavedFestivals();
  var cur = readSavedFestivals();
  return cur.includes(id) ? cur : writeSavedFestivals([...cur, id]);
}
function unsaveFestival(id) {
  return writeSavedFestivals(readSavedFestivals().filter(x => x !== id));
}
function toggleSavedFestival(id) {
  return isFestivalSaved(id) ? unsaveFestival(id) : saveFestival(id);
}
function runLandingMigration() {
  try {
    if (localStorage.getItem(_LANDING_MIGRATED_KEY) === "1") return {
      ran: false,
      autoSaved: []
    };
    localStorage.setItem(_LANDING_MIGRATED_KEY, "1");
  } catch {
    return {
      ran: false,
      autoSaved: []
    };
  }
  return {
    ran: true,
    autoSaved: []
  };
}
function landingShouldOpenGeneral(params) {
  var get = k => {
    try {
      return params && params.get ? params.get(k) : null;
    } catch {
      return null;
    }
  };
  var named = get("f") || get("festival") || get("artist") || get("stage") || get("tab") || get("lineup") || get("crew") || get("day");
  return !named;
}
function _festivalAttributionUnsettled(m) {
  return !!m && (m.festivalAttribution === "unresolved" || !!m.festivalReview);
}
function _isProvenFestivalMoment(m, festivalId) {
  return !!m && m.festivalId === festivalId && !_festivalAttributionUnsettled(m);
}
function momentsForFestival(all, festivalId, opts) {
  var out = [];
  if (!festivalId) return out;
  var loose = !!(opts && opts.includeUnresolved);
  for (var night of Object.keys(all || {})) {
    var arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (var m of arr) {
      if (!m) continue;
      if (loose ? m.festivalId === festivalId : _isProvenFestivalMoment(m, festivalId)) out.push(m);
    }
  }
  return out;
}
function _provenMediaIdentities(all) {
  var proven = new Set();
  var id = m => typeof _mediaIdentity === "function" ? _mediaIdentity(m) : m._fingerprint || m.photoId || m.id || null;
  for (var night of Object.keys(all || {})) {
    var arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (var m of arr) {
      if (!m || !m.festivalId || _festivalAttributionUnsettled(m)) continue;
      var key = id(m);
      if (key) proven.add(key);
    }
  }
  return proven;
}
function unattributedMoments(all) {
  var out = [];
  var proven = _provenMediaIdentities(all);
  var id = m => typeof _mediaIdentity === "function" ? _mediaIdentity(m) : m._fingerprint || m.photoId || m.id || null;
  for (var night of Object.keys(all || {})) {
    var arr = all[night];
    if (!Array.isArray(arr)) continue;
    for (var m of arr) {
      if (!m || m.festivalId && !_festivalAttributionUnsettled(m)) continue;
      var key = id(m);
      if (key && proven.has(key)) continue;
      out.push(m);
    }
  }
  return out;
}
function festivalMemoryCount(festivalId, all) {
  var src = all || (typeof _readMoments === "function" ? _readMoments() : {});
  var mine = momentsForFestival(src, festivalId, {
    includeUnresolved: true
  });
  var unique = typeof _dedupeByMedia === "function" ? _dedupeByMedia(mine) : mine;
  return unique.filter(m => !_festivalAttributionUnsettled(m)).length;
}
var _FEST_VIEW_KEY = "plursky_festival_view_v1";
function readFestivalView(festivalId) {
  if (!festivalId) return {};
  try {
    var all = JSON.parse(localStorage.getItem(_FEST_VIEW_KEY) || "{}");
    return all && all[festivalId] || {};
  } catch {
    return {};
  }
}
function writeFestivalView(festivalId, patch) {
  if (!festivalId) return {};
  try {
    var all = JSON.parse(localStorage.getItem(_FEST_VIEW_KEY) || "{}");
    var next = {
      ...(all[festivalId] || {}),
      ...(patch || {})
    };
    all[festivalId] = next;
    localStorage.setItem(_FEST_VIEW_KEY, JSON.stringify(all));
    return next;
  } catch {
    return {};
  }
}
function _landingFestivalState(entry, now, plus) {
  var phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  if (!entry.available && !entry.previewOnly) return {
    label: "Lineup soon",
    tone: "muted",
    locked: true,
    preview: true,
    chip: "neutral"
  };
  if (!entry.available && entry.previewOnly) {
    return plus ? {
      label: "Early access",
      tone: "signal",
      chip: "fill"
    } : {
      label: "Early access · Plursky+",
      tone: "muted",
      locked: true,
      upsell: true,
      chip: "neutral"
    };
  }
  if (phase === "live") return {
    label: "Happening now",
    tone: "signal",
    chip: "fill"
  };
  if (phase === "ended") return {
    label: "Ended",
    tone: "muted",
    chip: "neutral"
  };
  if (phase === "tba") return {
    label: "Dates TBA",
    tone: "muted",
    chip: "accent"
  };
  if (entry.scheduleTBA) return {
    label: "Lineup out",
    tone: "muted",
    chip: "accent"
  };
  return {
    label: "Set times out",
    tone: "muted",
    chip: "fill"
  };
}
var _LANDING_REGIONS = [{
  id: "na",
  label: "North America"
}, {
  id: "latam",
  label: "Latin America"
}, {
  id: "europe",
  label: "Europe",
  x: 192,
  y: 28
}, {
  id: "africa",
  label: "Africa",
  x: 200,
  y: 88
}, {
  id: "apac",
  label: "Asia & Pacific"
}, {
  id: "other",
  label: "Elsewhere",
  x: null,
  y: null
}];
var _NA_CODES = new Set(("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC " + "AB BC MB NB NL NS ON PE QC SK").split(" "));
var _REGION_OF_PLACE = {
  "united states": "na",
  usa: "na",
  us: "na",
  canada: "na",
  nevada: "na",
  orlando: "na",
  california: "na",
  florida: "na",
  mexico: "latam",
  argentina: "latam",
  brazil: "latam",
  chile: "latam",
  colombia: "latam",
  peru: "latam",
  "costa rica": "latam",
  "puerto rico": "latam",
  "dominican republic": "latam",
  uk: "europe",
  "united kingdom": "europe",
  england: "europe",
  scotland: "europe",
  ireland: "europe",
  france: "europe",
  germany: "europe",
  spain: "europe",
  portugal: "europe",
  italy: "europe",
  netherlands: "europe",
  belgium: "europe",
  austria: "europe",
  switzerland: "europe",
  croatia: "europe",
  hungary: "europe",
  romania: "europe",
  poland: "europe",
  "czech republic": "europe",
  czechia: "europe",
  serbia: "europe",
  greece: "europe",
  sweden: "europe",
  norway: "europe",
  denmark: "europe",
  finland: "europe",
  malta: "europe",
  "south africa": "africa",
  morocco: "africa",
  egypt: "africa",
  kenya: "africa",
  nigeria: "africa",
  india: "apac",
  indonesia: "apac",
  thailand: "apac",
  japan: "apac",
  "south korea": "apac",
  korea: "apac",
  china: "apac",
  philippines: "apac",
  singapore: "apac",
  malaysia: "apac",
  vietnam: "apac",
  australia: "apac",
  "new zealand": "apac",
  taiwan: "apac",
  "hong kong": "apac",
  uae: "apac",
  "united arab emirates": "apac"
};
var _REGION_OF_FIELD = {
  "north america": "na",
  "latin america": "latam",
  "south america": "latam",
  europe: "europe",
  africa: "africa",
  asia: "apac",
  "asia & pacific": "apac",
  oceania: "apac",
  australia: "apac"
};
function _festivalRegion(entry) {
  var field = String(entry?.region || entry?.config?.region || "").toLowerCase();
  if (_REGION_OF_FIELD[field]) return _REGION_OF_FIELD[field];
  var loc = String(entry?.config?.location || "");
  var tail = loc.split("·").pop().split(",").pop().trim();
  if (_NA_CODES.has(tail)) return "na";
  return _REGION_OF_PLACE[tail.toLowerCase()] || "other";
}
function _festivalMonthKey(entry) {
  var w = typeof _festivalWindow === "function" ? _festivalWindow(entry?.config) : null;
  var s = w && w.startMs || entry?.config?.startMs;
  if (!s) return null;
  var d = new Date(s);
  var y = d.getUTCFullYear(),
    m = d.getUTCMonth();
  var printed = _MONTH_SHORT.indexOf((String(entry?.config?.dates || "").match(/^([A-Z][a-z]{2})\b/) || [])[1]);
  if (printed >= 0 && printed !== m) {
    if (printed === 11 && m === 0) {
      y -= 1;
      m = 11;
    } else if (printed === 0 && m === 11) {
      y += 1;
      m = 0;
    } else if (Math.abs(printed - m) === 1) m = printed;
  }
  return `${y}-${String(m + 1).padStart(2, "0")}`;
}
var _MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function landingCanEnter(entry, now, plus) {
  if (!entry || !entry.config) return false;
  return !_landingFestivalState(entry, now, plus).locked;
}
function _landingCountdownTarget(ordered, savedIds, now, plus) {
  var ids = savedIds || [];
  var phase = f => typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming";
  var list = (ordered || []).filter(f => f && f.config && typeof f.config.startMs === "number" && typeof f.config.endMs === "number" && landingCanEnter(f, now, plus));
  var soonest = arr => arr.filter(f => phase(f) === "upcoming").sort((a, b) => a.config.startMs - b.config.startMs)[0];
  var mine = list.filter(f => ids.includes(f.config.id));
  var pick = mine.find(f => phase(f) === "live") || soonest(mine);
  if (pick) return {
    entry: pick,
    kind: "saved"
  };
  var any = list.find(f => phase(f) === "live") || soonest(list);
  return any ? {
    entry: any,
    kind: "next"
  } : null;
}
function landingOpenFestivalPage(id) {
  if (!/^[a-z0-9-]+$/.test(String(id || ""))) return;
  var native = !!window.Capacitor?.isNativePlatform?.();
  if (native) window.open(`https://plursky.com/f/${id}/`, "_blank", "noopener");else window.location.assign(`/f/${id}/`);
}
function useFittedPlaceholder(full, short) {
  var [text, setText] = React.useState(full);
  var [el, ref] = React.useState(null);
  React.useEffect(() => {
    if (!el) return;
    var ctx = document.createElement("canvas").getContext("2d");
    var fit = () => {
      var cs = getComputedStyle(el);
      var room = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      setText(room > 0 && ctx.measureText(full).width > room ? short : full);
    };
    fit();
    var ro = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    ro?.observe(el);
    var mo = new MutationObserver(fit);
    mo.observe(el, {
      attributes: true,
      attributeFilter: ["style", "class"]
    });
    el.addEventListener("transitionend", fit);
    window.addEventListener("resize", fit);
    document.fonts?.addEventListener?.("loadingdone", fit);
    return () => {
      ro?.disconnect();
      mo.disconnect();
      el.removeEventListener("transitionend", fit);
      window.removeEventListener("resize", fit);
      document.fonts?.removeEventListener?.("loadingdone", fit);
    };
  }, [el, full, short]);
  return [text, ref];
}
function _spotlightWhen(entry, now) {
  var phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  if (phase === "live") return {
    live: true,
    label: "Happening now"
  };
  var start = entry?.config?.startMs;
  if (!start) return {
    live: false,
    label: entry?.config?.dates || "Upcoming"
  };
  var ms = start - now;
  var cal = typeof _festivalDaysToGo === "function" ? _festivalDaysToGo(entry.config, now) : null;
  var days = cal == null || cal < 0 ? Math.floor(ms / 86400000) : cal;
  if (days <= 0) {
    var hrs = Math.floor(ms / 3600000);
    return {
      live: false,
      label: hrs > 0 ? `In ${hrs} hr` : "Starting soon"
    };
  }
  if (days === 1) return {
    live: false,
    label: "Tomorrow"
  };
  if (days < 14) return {
    live: false,
    label: `In ${days} days`
  };
  if (days < 63) return {
    live: false,
    label: `In ${Math.round(days / 7)} weeks`
  };
  return {
    live: false,
    label: `In ${Math.round(days / 30.4)} months`
  };
}
var GET_APP_DISMISS_KEY = "plursky_get_app_dismissed_at";
var GET_APP_HIDE_DAYS = 30;
function _getAppBannerVisible(ua, isNative, dismissedAt, now) {
  if (isNative) return false;
  ua = String(ua || "");
  if (/Android/i.test(ua)) return false;
  var ios = /iPhone|iPad|iPod/.test(ua);
  var iosSafari = ios && /Safari\//.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|DuckDuckGo|Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Snapchat|Twitter|LinkedInApp|Line\//.test(ua);
  if (iosSafari) return false;
  var t = Number(dismissedAt);
  if (Number.isFinite(t) && t > 0 && now - t < GET_APP_HIDE_DAYS * 86400000) return false;
  return true;
}
function GetTheAppCard() {
  var [show, setShow] = React.useState(() => {
    var dismissedAt = null;
    try {
      dismissedAt = localStorage.getItem(GET_APP_DISMISS_KEY);
    } catch {}
    return _getAppBannerVisible(navigator.userAgent, !!window.Capacitor?.isNativePlatform?.(), dismissedAt, Date.now());
  });
  if (!show) return null;
  var href = typeof _appStoreUrl === "function" ? _appStoreUrl() : "https://apps.apple.com/app/plursky-live/id6768888507";
  var close = () => {
    try {
      localStorage.setItem(GET_APP_DISMISS_KEY, String(Date.now()));
    } catch {}
    setShow(false);
  };
  return React.createElement("aside", {
    "data-get-app": "",
    "aria-label": "Plursky for iPhone",
    className: "lp-app"
  }, React.createElement("div", {
    style: {
      flex: "1 1 11em",
      minWidth: 0
    }
  }, React.createElement("p", {
    className: "lp-app-t"
  }, "Plursky is better on iPhone"), React.createElement("p", {
    className: "lp-app-s"
  }, "Find your photos from every festival since 2010, Shazam a set, and get set alerts.")), React.createElement("a", {
    href: href,
    target: "_blank",
    rel: "noopener",
    "data-get-app-link": "",
    className: "lp-app-go"
  }, "Get the app ", React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")), React.createElement("button", {
    onClick: close,
    "aria-label": "Hide for now",
    "data-get-app-close": "",
    className: "lp-app-x"
  }, "×"));
}
function FestivalSaveRow({
  festivalId,
  name
}) {
  var [saved, setSaved] = React.useState(() => isFestivalSaved(festivalId));
  React.useEffect(() => {
    setSaved(isFestivalSaved(festivalId));
  }, [festivalId]);
  var label = saved ? `Saved: ${name || "this festival"} is in your saved festivals` : `Save ${name || "this festival"} to your saved festivals`;
  return React.createElement(MeRow, {
    onClick: () => {
      toggleSavedFestival(festivalId);
      setSaved(isFestivalSaved(festivalId));
    },
    "aria-pressed": saved,
    "aria-label": label,
    icon: saved ? "starFill" : "star",
    accent: saved,
    chevron: false,
    title: saved ? "Saved" : "Save this festival",
    sub: saved ? "Tap to remove" : "Keep it on your home screen"
  });
}