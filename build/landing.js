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
  label: "North America",
  x: 78,
  y: 40
}, {
  id: "latam",
  label: "Latin America",
  x: 118,
  y: 95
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
  label: "Asia & Pacific",
  x: 290,
  y: 66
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
function LandingFinder({
  upcoming,
  region,
  setRegion,
  month,
  setMonth,
  now
}) {
  var dots = typeof PLURSKY_WORLD_DOTS !== "undefined" ? PLURSKY_WORLD_DOTS : null;
  var byRegion = {};
  for (var f of upcoming) {
    var r = _festivalRegion(f);
    byRegion[r] = (byRegion[r] || 0) + 1;
  }
  var regions = _LANDING_REGIONS.filter(r => byRegion[r.id]);
  var months = [];
  var start = new Date(now);
  var _loop = function () {
    var d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    var key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
    var n = upcoming.filter(f => _festivalMonthKey(f) === key && (region === "all" || _festivalRegion(f) === region)).length;
    if (n) months.push({
      key,
      label: _MONTH_SHORT[d.getUTCMonth()] + (d.getUTCFullYear() !== start.getUTCFullYear() ? ` ’${String(d.getUTCFullYear()).slice(2)}` : ""),
      n
    });
  };
  for (var i = 0; i < 24; i++) {
    _loop();
  }
  var chip = on => ({
    flex: "0 0 auto",
    minHeight: 44,
    padding: "0 14px",
    borderRadius: 2,
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: 14,
    fontWeight: 600,
    whiteSpace: "nowrap",
    border: on ? "1px solid var(--signal)" : "1px solid var(--line)",
    background: on ? "var(--signal)" : "transparent",
    color: on ? "var(--on-signal)" : "var(--ink)"
  });
  var max = Math.max(1, ...Object.values(byRegion));
  return React.createElement("section", {
    "data-landing-finder": true,
    "aria-label": "Find a festival by place and month",
    style: {
      marginTop: 10
    }
  }, dots && React.createElement("div", {
    className: "lp-world",
    style: {
      position: "relative",
      overflow: "hidden",
      padding: "10px 6px 4px"
    }
  }, React.createElement("svg", {
    "data-landing-world": true,
    viewBox: `0 0 ${dots.w} ${dots.h}`,
    role: "img",
    "aria-label": `Festivals coming up: ${regions.map(r => `${r.label} ${byRegion[r.id]}`).join(", ")}`,
    style: {
      display: "block",
      width: "100%",
      height: "auto"
    }
  }, React.createElement("path", {
    d: dots.d,
    stroke: "var(--text-3)",
    strokeWidth: "1.5",
    strokeLinecap: "round",
    opacity: "0.55"
  }), regions.filter(r => r.x != null).map(r => {
    var on = region === r.id,
      n = byRegion[r.id],
      rad = 7 + 7 * Math.sqrt(n / max);
    return (React.createElement("g", {
        key: r.id,
        "data-landing-pin": r.id,
        "aria-hidden": "true",
        onClick: () => {
          setRegion(on ? "all" : r.id);
          setMonth("any");
        },
        style: {
          cursor: "pointer"
        }
      }, React.createElement("circle", {
        cx: r.x,
        cy: r.y,
        r: rad + 6,
        fill: "var(--signal)",
        opacity: on ? 0.28 : 0.12
      }), React.createElement("circle", {
        cx: r.x,
        cy: r.y,
        r: rad,
        fill: on ? "var(--signal)" : "var(--paper)",
        stroke: "var(--signal)",
        strokeWidth: "1.5"
      }), React.createElement("text", {
        x: r.x,
        y: r.y,
        textAnchor: "middle",
        dominantBaseline: "central",
        style: {
          font: `700 ${rad > 11 ? 11 : 9}px var(--f-ui, system-ui)`,
          fill: on ? "var(--on-signal)" : "var(--ink)"
        }
      }, n))
    );
  }))), React.createElement("div", {
    role: "group",
    "aria-label": "Region",
    style: {
      display: "flex",
      gap: 8,
      overflowX: "auto",
      padding: "10px 0 2px",
      scrollbarWidth: "none"
    }
  }, React.createElement("button", {
    style: chip(region === "all"),
    "aria-pressed": region === "all",
    onClick: () => {
      setRegion("all");
      setMonth("any");
    }
  }, "Everywhere · ", upcoming.length), regions.map(r => React.createElement("button", {
    key: r.id,
    "data-landing-region": r.id,
    style: chip(region === r.id),
    "aria-pressed": region === r.id,
    onClick: () => {
      setRegion(region === r.id ? "all" : r.id);
      setMonth("any");
    }
  }, r.label, " · ", byRegion[r.id]))), React.createElement("div", {
    role: "group",
    "aria-label": "Month",
    style: {
      display: "flex",
      gap: 8,
      overflowX: "auto",
      padding: "8px 0 2px",
      scrollbarWidth: "none"
    }
  }, React.createElement("button", {
    style: chip(month === "any"),
    "aria-pressed": month === "any",
    onClick: () => setMonth("any")
  }, "Any month"), months.map(m => React.createElement("button", {
    key: m.key,
    "data-landing-month": m.key,
    style: chip(month === m.key),
    "aria-pressed": month === m.key,
    onClick: () => setMonth(month === m.key ? "any" : m.key)
  }, m.label, " · ", m.n))));
}
function landingCanEnter(entry, now, plus) {
  if (!entry || !entry.config) return false;
  return !_landingFestivalState(entry, now, plus).locked;
}
function _landingPrimary(ordered, savedIds, now, plus) {
  var ids = savedIds || [];
  var ok = f => landingCanEnter(f, now, plus);
  var saved = (ordered || []).filter(f => ids.includes(f.config.id) && ok(f));
  var phase = f => typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming";
  return saved.find(f => phase(f) === "live") || saved.find(f => phase(f) === "upcoming") || (ordered || []).find(f => phase(f) === "live" && ok(f)) || saved[0] || null;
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
function landingKeepDates(dates, name) {
  var s = String(dates);
  var years = s.match(/\b20\d\d\b/g) || [];
  var tail = s.match(/,\s*(20\d\d)\s*$/);
  if (years.length === 1 && tail && new RegExp(`\\b${tail[1]}\\s*$`).test(String(name || ""))) s = s.slice(0, tail.index);
  return s.replace(/([A-Z][a-z]{2}) (\d)/g, "$1\u00a0$2").replace(/ – /g, "\u00a0\u2013 ").replace(/–/g, "\u2060\u2013\u2060");
}
function _LandingFestivalCard({
  entry,
  saved,
  memoryCount,
  onEnter,
  onUpsell,
  plus
}) {
  var now = Date.now();
  var st = _landingFestivalState(entry, now, plus);
  var c = entry.config;
  var dead = st.locked && !st.upsell && !st.preview;
  return React.createElement("button", {
    onClick: () => {
      if (st.upsell) onUpsell?.(c.id, entry);else if (st.preview) landingOpenFestivalPage(c.id);else if (!st.locked) onEnter(c.id);
    },
    disabled: dead,
    "data-landing-row": c.id,
    className: "lp-row",
    "aria-label": `${c.name}. ${st.label}.${st.upsell ? " Opens the Plursky+ offer." : ""}${st.preview ? " Opens its festival page." : ""}${saved ? " Saved." : ""}${memoryCount ? ` ${memoryCount} memories.` : ""}`,
    style: {
      width: "100%",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      gap: "8px 12px",
      minHeight: 72,
      padding: "10px 0",
      background: "transparent",
      border: "none",
      borderBottom: "1px solid var(--line)",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      cursor: dead ? "default" : "pointer"
    }
  }, typeof FestivalThumb === "function" ? React.createElement("span", {
    style: {
      flexShrink: 0,
      display: "flex",
      opacity: dead ? 0.55 : st.upsell ? 0.8 : 1
    }
  }, React.createElement(FestivalThumb, {
    entry: entry
  })) : null, React.createElement("div", {
    style: {
      flex: "1 1 200px",
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 6,
      flexWrap: "wrap",
      minWidth: 0
    }
  }, React.createElement("span", {
    "data-fit-words": true,
    "data-fit-min": "13",
    style: {
      fontSize: 17,
      lineHeight: 1.29,
      fontWeight: 600,
      minWidth: 0,
      color: dead || st.upsell ? "var(--ink-2)" : undefined
    }
  }, c.name), saved && React.createElement("span", {
    "aria-hidden": "true",
    title: "Saved",
    style: {
      flexShrink: 0,
      fontSize: 12,
      color: "var(--signal-ink)"
    }
  }, "★")), React.createElement("div", {
    "data-fit-words": true,
    "data-fit-min": "11",
    style: {
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)",
      minWidth: 0
    }
  }, c.location, c.dates ? " · " : "", c.dates ? landingKeepDates(c.dates, c.name) : null), memoryCount > 0 && React.createElement("div", {
    style: {
      marginTop: 2,
      fontSize: 13,
      lineHeight: 1.38,
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, memoryCount, " ", memoryCount === 1 ? "memory" : "memories")), React.createElement("span", {
    "data-landing-chip": st.chip,
    className: `landing-chip landing-chip-${st.chip}`,
    style: {
      marginLeft: "auto",
      minWidth: "min-content"
    }
  }, st.label));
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
function _posterColors(hex) {
  var m = /^#([0-9a-f]{6})$/i.exec(hex || "");
  var base = m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4), 16)] : [136, 215, 200];
  var lum = c => {
    var v = c.map(x => {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  var ratio = (a, b) => {
    var [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  var INK = [26, 24, 20],
    CREAM = [243, 234, 214],
    hexOf = c => "#" + c.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
  if (ratio(base, INK) >= 4.8) return {
    bg: hexOf(base),
    ink: "#1A1814"
  };
  if (ratio(base, CREAM) >= 4.8) return {
    bg: hexOf(base),
    ink: "#F3EAD6"
  };
  var _loop2 = function (t) {
      var c = base.map((v, i) => v + (INK[i] - v) * t);
      if (ratio(c, CREAM) >= 4.8) return {
        v: {
          bg: hexOf(c),
          ink: "#F3EAD6"
        }
      };
    },
    _ret;
  for (var t = 0.05; t <= 1; t += 0.05) {
    _ret = _loop2(t);
    if (_ret) return _ret.v;
  }
  return {
    bg: "#1A1814",
    ink: "#F3EAD6"
  };
}
function _posterWallPicks(ordered, now, plus, skip, max = 6) {
  var phase = f => typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming";
  return (ordered || []).filter(f => {
    var ph = phase(f);
    return (ph === "live" || ph === "upcoming") && landingCanEnter(f, now, plus) && !skip.has(f.config.id);
  }).slice(0, max);
}
function LandingPosterWall({
  ordered,
  now,
  plus,
  onEnter
}) {
  var skip = new Set(_spotlightPicks(ordered, now, plus).map(f => f.config.id));
  var picks = _posterWallPicks(ordered, now, plus, skip);
  if (picks.length < 2) return null;
  return React.createElement("section", {
    "data-landing-posters": true,
    "aria-label": "Later on the calendar",
    style: {
      marginTop: 22
    }
  }, React.createElement("h2", {
    className: "duo-sect",
    style: {
      margin: "0 0 10px"
    }
  }, "Later on the calendar"), React.createElement("div", {
    className: "pw-grid"
  }, picks.map(f => {
    var c = f.config;
    var {
      bg: accent,
      ink
    } = _posterColors(f.accent);
    var when = _spotlightWhen(f, now);
    var days = c.startMs ? Math.floor((c.startMs - now) / 86400000) : null;
    var title = String(c.name || c.shortName || "").replace(/\s+(19|20)\d{2}$/, "");
    var year = (/(19|20)\d{2}$/.exec(c.name || "") || [""])[0];
    return React.createElement("button", {
      key: c.id,
      "data-landing-poster": c.id,
      className: "pw-card",
      onClick: () => onEnter(c.id),
      "aria-label": `${c.name}. ${when.label}. ${c.location || ""}`,
      style: {
        "--pw": accent,
        "--pw-ink": ink
      }
    }, React.createElement("span", {
      className: "pw-art",
      "aria-hidden": "true"
    }, React.createElement("span", {
      className: "pw-sun"
    })), React.createElement("span", {
      className: "pw-name",
      style: {
        "--pw-fit": `${(120 / Math.max(6, ...title.split(/\s+/).map(w => w.length))).toFixed(1)}cqi`
      }
    }, title), year && React.createElement("span", {
      className: "pw-year",
      "aria-hidden": "true"
    }, year), React.createElement("span", {
      className: "pw-meta"
    }, c.dates || ""), React.createElement("span", {
      className: "pw-sticker",
      "aria-hidden": "true"
    }, days != null && days >= 1 && !when.live ? React.createElement(React.Fragment, null, React.createElement("b", null, days), days === 1 ? "DAY TO GO" : "DAYS TO GO") : React.createElement("b", {
      className: "pw-now"
    }, when.label)));
  })));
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
function _spotlightPicks(ordered, now, plus, max = 8) {
  var phase = f => typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming";
  return (ordered || []).filter(f => {
    var ph = phase(f);
    if (ph !== "live" && ph !== "upcoming") return false;
    if (!landingCanEnter(f, now, plus)) return false;
    var rec = typeof festivalArtFor === "function" ? festivalArtFor(f.config.id) : null;
    return !!(rec && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card || ""));
  }).slice(0, max);
}
function LandingSpotlight({
  ordered,
  now,
  plus,
  onEnter
}) {
  var picks = _spotlightPicks(ordered, now, plus);
  if (picks.length === 0) return null;
  return React.createElement("section", {
    "data-landing-spotlight": true,
    "aria-label": "Coming up",
    className: "lp-spot"
  }, React.createElement("div", {
    className: "lp-sect"
  }, React.createElement("h2", {
    "data-fit-words": true,
    "data-fit-min": "14"
  }, "Coming up"), picks.length > 1 && React.createElement("span", {
    "aria-hidden": "true",
    className: "np-mono"
  }, "Swipe →")), React.createElement("div", {
    className: "spot-rail"
  }, picks.map((f, i) => {
    var c = f.config;
    var rec = festivalArtFor(c.id);
    var when = _spotlightWhen(f, now);
    var spotTitle = String(c.name || c.shortName || "").replace(/\s+(19|20)\d{2}$/, "");
    var credit = rec.author && rec.licenseId && rec.licenseUrl ? {
      author: rec.author,
      sourceUrl: rec.sourcePage,
      license: rec.licenseId,
      licenseUrl: rec.licenseUrl,
      changes: rec.changes
    } : null;
    return React.createElement("div", {
      key: c.id,
      className: "spot-item",
      style: {
        animationDelay: `${Math.min(i, 5) * 70}ms`
      }
    }, React.createElement("button", {
      "data-landing-spot": c.id,
      className: "spot-card",
      onClick: () => onEnter(c.id),
      "aria-label": `${c.name}. ${when.label}. ${c.location || ""}`
    }, React.createElement("span", {
      className: "spot-media",
      "aria-hidden": "true"
    }, React.createElement("img", {
      src: `./${rec.card}`,
      alt: "",
      decoding: "async",
      loading: i < 2 ? "eager" : "lazy"
    }), React.createElement("span", {
      className: "spot-scrim"
    })), React.createElement("span", {
      className: `spot-when${when.live ? " live" : ""}`
    }, when.live && React.createElement("i", {
      "aria-hidden": "true"
    }), React.createElement("span", null, when.label)), React.createElement("span", {
      className: "spot-text"
    }, React.createElement("span", {
      className: `spot-name${spotTitle.length > 16 ? " long" : ""}`
    }, spotTitle), React.createElement("span", {
      className: "spot-meta"
    }, c.location, c.dates ? " · " + c.dates : ""))), credit && typeof PhotoCredit === "function" && React.createElement(PhotoCredit, {
      className: "spot-credit",
      credit: credit,
      style: {
        padding: "0 2px",
        lineHeight: 1.35,
        overflowWrap: "anywhere"
      }
    }));
  })));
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
function GeneralLandingScreen({
  state,
  setState
}) {
  var [savedIds, setSavedIds] = React.useState(readSavedFestivals);
  var [q, setQ] = React.useState("");
  var [region, setRegion] = React.useState("all");
  var [month, setMonth] = React.useState("any");
  var [searchPlaceholder, searchRef] = useFittedPlaceholder("Search festivals", "Search");
  var [plusOpen, setPlusOpen] = React.useState(false);
  var [plus, setPlus] = React.useState(() => !!window._isPlusSub?.());
  React.useEffect(() => {
    var refresh = () => setPlus(!!window._isPlusSub?.());
    window.addEventListener("plursky-plus-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("plursky-plus-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  var [moments, setMoments] = React.useState(() => {
    try {
      return typeof _readMoments === "function" ? _readMoments() : {};
    } catch {
      return {};
    }
  });
  React.useEffect(() => {
    var refresh = () => setSavedIds(readSavedFestivals());
    window.addEventListener("plursky-saved-festivals-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("plursky-saved-festivals-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  React.useEffect(() => {
    var refresh = () => {
      try {
        setMoments(_readMoments());
      } catch {}
    };
    window.addEventListener("plursky-moments-change", refresh);
    return () => window.removeEventListener("plursky-moments-change", refresh);
  }, []);
  var now = Date.now();
  var registry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).filter(f => f && f.config && f.config.id);
  var ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(registry, now) : registry;
  var activeId = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG ? FESTIVAL_CONFIG.id : null;
  var counts = React.useMemo(() => {
    var m = {};
    for (var f of registry) m[f.config.id] = festivalMemoryCount(f.config.id, moments);
    return m;
  }, [moments, registry.length]);
  var orphanCount = React.useMemo(() => {
    var u = unattributedMoments(moments);
    return (typeof _dedupeByMedia === "function" ? _dedupeByMedia(u) : u).length;
  }, [moments]);
  var enterFestival = React.useCallback((id, tab = undefined) => {
    var entry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).find(f => f && f.config && f.config.id === id);
    if (entry && !landingCanEnter(entry, Date.now(), !!window._isPlusSub?.())) {
      if (entry.previewOnly) setPlusOpen(true);
      return;
    }
    if (id && activeId && id !== activeId && typeof setActiveFestivalAndReload === "function") {
      try {
        sessionStorage.setItem("plursky_landing_entered", id);
      } catch {}
      setActiveFestivalAndReload(id, tab && tab !== "home" ? {
        tab
      } : undefined);
      return;
    }
    setState(s => ({
      ...s,
      tab: tab || "home",
      artist: null
    }));
  }, [activeId, setState]);
  var openUnsettled = React.useCallback(() => {
    var tally = new Map();
    for (var m of unattributedMoments(moments)) {
      var id = m.festivalId || activeId;
      if (id) tally.set(id, (tally.get(id) || 0) + 1);
    }
    var target = activeId,
      best = -1;
    for (var [_id, n] of tally) if (n > best) {
      best = n;
      target = _id;
    }
    var entry = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).find(f => f && f.config && f.config.id === target);
    var canGo = entry && typeof festivalCanBeActive === "function" && festivalCanBeActive(entry);
    if (target && target !== activeId && canGo && typeof setActiveFestivalAndReload === "function") {
      setActiveFestivalAndReload(target, {
        tab: "memories"
      });
      return;
    }
    setState(s => ({
      ...s,
      tab: "memories",
      artist: null
    }));
  }, [moments, activeId, setState]);
  var saved = ordered.filter(f => savedIds.includes(f.config.id));
  var term = q.trim().toLowerCase();
  var matches = f => (!term || `${f.config.name} ${f.config.location || ""}`.toLowerCase().includes(term)) && (region === "all" || _festivalRegion(f) === region) && (month === "any" || _festivalMonthKey(f) === month);
  var browse = ordered.filter(matches);
  var phaseOf = f => typeof _festivalPhase === "function" ? _festivalPhase(f, now) : "upcoming";
  var comingUp = ordered.filter(f => {
    var ph = phaseOf(f);
    return ph === "live" || ph === "upcoming";
  });
  var filtered = region !== "all" || month !== "any";
  var regionLabel = (_LANDING_REGIONS.find(r => r.id === region) || {}).label;
  var monthLabel = month === "any" ? "" : `${_MONTH_SHORT[+month.slice(5) - 1]} ${month.slice(0, 4)}`;
  var groups = [{
    label: "Happening now",
    fests: browse.filter(f => phaseOf(f) === "live")
  }, {
    label: "Upcoming",
    fests: browse.filter(f => phaseOf(f) === "upcoming")
  }, {
    label: "Dates TBA",
    fests: browse.filter(f => phaseOf(f) === "tba")
  }, {
    label: "Past",
    fests: browse.filter(f => phaseOf(f) === "ended")
  }].filter(g => g.fests.length > 0);
  var card = f => React.createElement(_LandingFestivalCard, {
    key: f.config.id,
    entry: f,
    plus: plus,
    saved: savedIds.includes(f.config.id),
    memoryCount: counts[f.config.id] || 0,
    onEnter: enterFestival,
    onUpsell: () => setPlusOpen(true)
  });
  var primary = _landingPrimary(ordered, savedIds, now, plus);
  var countdown = _landingCountdownTarget(ordered, savedIds, now, plus);
  var showPrimary = primary && !(countdown && countdown.entry === primary);
  var lead = countdown && countdown.entry || primary || null;
  var browseRef = React.useRef(null);
  var toBrowse = () => {
    try {
      browseRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    } catch {}
  };
  var go = tab => () => lead ? enterFestival(lead.config.id, tab) : toBrowse();
  var steps = [{
    id: "people",
    title: ["Pick your", "people."],
    aria: "Pick your people: open the lineup",
    sub: "Find the artists you came for.",
    onClick: go("lineup")
  }, {
    id: "night",
    title: ["Follow", "your night."],
    aria: "Follow your night: open the festival",
    sub: "Your saved sets, in order, hour by hour.",
    onClick: go("home")
  }, {
    id: "playlist",
    title: ["Build your", "playlist."],
    aria: "Build your playlist: open Music",
    sub: "Take the lineup's music with you.",
    onClick: go("spotify")
  }, {
    id: "gallery",
    title: ["Create your", "gallery."],
    aria: "Create your gallery: open Memories",
    sub: "Keep every festival's photos together.",
    onClick: go("memories")
  }];
  var leadName = lead ? typeof duoFestivalName === "function" ? duoFestivalName(lead.config.name) : lead.config.name : null;
  var upcomingCount = comingUp.length;
  if (plusOpen && typeof PlusSheet === "function") {
    return React.createElement(PlusSheet, {
      feature: "early festival access",
      onClose: () => setPlusOpen(false)
    });
  }
  var rowsFor = g => {
    if (g.label !== "Upcoming" || month !== "any") return g.fests.map(card);
    var out = [];
    var last = null;
    var _loop3 = function () {
      var k = _festivalMonthKey(f);
      if (k && k !== last) {
        last = k;
        var n = g.fests.filter(x => _festivalMonthKey(x) === k).length;
        out.push(React.createElement("div", {
          key: "m-" + k,
          className: "lp-month np-mono",
          "data-landing-month-line": k
        }, React.createElement("span", null, _MONTH_SHORT[+k.slice(5) - 1], " ", k.slice(0, 4)), React.createElement("span", null, n)));
      }
      out.push(card(f));
    };
    for (var f of g.fests) {
      _loop3();
    }
    return out;
  };
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement(ScrollBody, {
    className: "np lp",
    "data-landing-print": true,
    style: {
      padding: "calc(var(--top-pad, 0px) + 4px) 0 calc(96px + env(safe-area-inset-bottom, 0px))",
      ...(typeof npSchemeVars === "function" ? npSchemeVars() : {})
    }
  }, React.createElement("div", {
    className: "lp-sheet"
  }, React.createElement(LandingNight, null, React.createElement("header", {
    className: "np-head lp-head"
  }, React.createElement("h1", {
    className: "np-mono-m lp-mark"
  }, "Plursky"), React.createElement("span", {
    className: "lp-count"
  }, upcomingCount ? `${upcomingCount} festivals coming up` : `${registry.length} festivals`)), React.createElement("div", {
    className: "lp-top"
  }, React.createElement("section", {
    className: "lp-hero",
    "aria-label": "Plursky"
  }, React.createElement("h2", {
    className: "lp-word",
    "data-fit-words": true,
    "data-fit-min": "40"
  }, "Pick a", React.createElement("br", null), "festival."), React.createElement("p", {
    className: "np-body lp-lede"
  }, "Plan the night, live it, and keep it."), showPrimary && React.createElement("button", {
    type: "button",
    className: "np-act",
    onClick: () => enterFestival(primary.config.id)
  }, React.createElement("span", null, phaseOf(primary) === "live" ? `Open ${primary.config.name}` : `Plan ${primary.config.name}`), React.createElement("span", {
    "aria-hidden": "true"
  }, "↗"))), countdown && React.createElement(LandingNextUp, {
    target: countdown,
    onEnter: enterFestival
  })), React.createElement("section", {
    className: "lp-four",
    "aria-label": "Every festival, four steps"
  }, React.createElement("div", {
    className: "lp-sect"
  }, React.createElement("h2", {
    "data-fit-words": true,
    "data-fit-min": "14"
  }, "Every festival, four steps"), leadName && React.createElement("span", {
    className: "np-mono"
  }, "Starts with ", leadName)), typeof NpJourney === "function" && React.createElement(NpJourney, {
    steps: steps
  }))), React.createElement(GetTheAppCard, null), !term && React.createElement(LandingSpotlight, {
    ordered: ordered,
    now: now,
    plus: plus,
    onEnter: enterFestival
  }), React.createElement("div", {
    className: "lp-sect"
  }, React.createElement("h2", {
    "data-fit-words": true,
    "data-fit-min": "14"
  }, "Saved festivals"), saved.length > 0 && React.createElement("span", {
    className: "np-mono"
  }, saved.length)), React.createElement("div", {
    className: "lp-pad"
  }, saved.length > 0 ? React.createElement("div", {
    className: "lp-rows"
  }, saved.map(card)) : React.createElement("p", {
    className: "np-body lp-empty"
  }, "Open a festival and tap the ☆ at the top to keep it here."), orphanCount > 0 && React.createElement("button", {
    onClick: openUnsettled,
    className: "lp-review"
  }, "⚑ ", orphanCount, " ", orphanCount === 1 ? "memory is" : "memories are", " not confirmed to a festival · Review")), React.createElement("div", {
    className: "lp-sect",
    ref: browseRef
  }, React.createElement("h2", {
    "data-fit-words": true,
    "data-fit-min": "14"
  }, "Browse festivals"), React.createElement("span", {
    className: "np-mono"
  }, registry.length)), React.createElement("div", {
    className: "lp-pad"
  }, !term && React.createElement(LandingFinder, {
    upcoming: comingUp,
    region: region,
    setRegion: setRegion,
    month: month,
    setMonth: setMonth,
    now: now
  }), filtered && React.createElement("div", {
    "data-landing-filter-summary": true,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      marginTop: 10
    }
  }, React.createElement("span", {
    style: {
      flex: 1,
      fontSize: 15,
      lineHeight: 1.33,
      color: "var(--text-2)"
    }
  }, browse.length, " ", browse.length === 1 ? "festival" : "festivals", region !== "all" ? ` in ${regionLabel}` : "", monthLabel ? ` · ${monthLabel}` : ""), React.createElement("button", {
    onClick: () => {
      setRegion("all");
      setMonth("any");
    },
    className: "lp-chip"
  }, "Show all")), React.createElement("input", {
    ref: searchRef,
    "data-landing-search": true,
    className: "lp-search",
    value: q,
    onChange: e => setQ(e.target.value),
    type: "search",
    "aria-label": "Search festivals",
    placeholder: searchPlaceholder
  }), groups.length === 0 ? React.createElement("p", {
    className: "np-body lp-empty"
  }, term ? React.createElement(React.Fragment, null, "No festival matches “", q.trim(), "”.") : "No festival listed there yet.") : groups.map(g => React.createElement("section", {
    key: g.label,
    className: "lp-group"
  }, React.createElement("h3", {
    className: "lp-gh"
  }, React.createElement("span", null, g.label), React.createElement("span", {
    className: "np-mono"
  }, g.fests.length)), React.createElement("div", {
    className: "lp-rows"
  }, rowsFor(g))))), React.createElement("footer", {
    className: "np-foot lp-foot"
  }, React.createElement("nav", {
    className: "lp-links",
    "aria-label": "About Plursky"
  }, React.createElement("a", {
    href: "https://plursky.com/welcome/",
    target: "_blank",
    rel: "noopener"
  }, "Festival guides"), !window.Capacitor?.isNativePlatform?.() && React.createElement("a", {
    href: typeof PLURSKY_APP_STORE_URL === "string" ? PLURSKY_APP_STORE_URL : "https://apps.apple.com/us/app/plursky-live/id6768888507",
    target: "_blank",
    rel: "noopener"
  }, "iPhone app"), React.createElement("a", {
    href: "https://plursky.com/privacy",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Privacy"), React.createElement("a", {
    href: "https://plursky.com/terms",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Terms"), React.createElement("a", {
    href: "mailto:hello@plursky.com"
  }, "Contact")), React.createElement("span", {
    className: "np-mono"
  }, "Plursky · every festival, one look"), React.createElement("span", {
    className: "np-barcode",
    "aria-hidden": "true",
    style: typeof npBarcode === "function" ? {
      background: npBarcode("plursky-landing")
    } : undefined
  })))));
}
var LANDING_NIGHT = ["night-dusk.webp", "night-peak.webp", "night-dawn.webp"];
function _landingNightMix(t) {
  var x = Math.max(0, Math.min(1, t));
  var ease = (a, b) => {
    var k = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  return {
    peak: ease(0.06, 0.32),
    dawn: ease(0.8, 0.98)
  };
}
function LandingNight({
  children
}) {
  var ref = React.useRef(null);
  var film = React.useRef(null);
  var {
    active: saving
  } = useBatterySaver();
  var [allowed] = React.useState(() => {
    try {
      return !window.matchMedia("(prefers-reduced-motion: reduce)").matches && !(navigator.connection && navigator.connection.saveData);
    } catch {
      return false;
    }
  });
  var moving = allowed && !saving;
  React.useEffect(() => {
    var el = ref.current;
    if (!el) return;
    var sc = el.parentElement;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    var target = sc || window;
    var raf = 0;
    var paint = () => {
      raf = 0;
      var r = el.getBoundingClientRect();
      var top = sc ? sc.getBoundingClientRect().top : 0;
      var h = sc ? sc.clientHeight : window.innerHeight;
      var m = _landingNightMix((top - r.top) / Math.max(1, r.height - h));
      el.style.setProperty("--peak", m.peak.toFixed(3));
      el.style.setProperty("--dawn", m.dawn.toFixed(3));
      var v = film.current;
      if (v) {
        if (m.peak >= 1) v.pause();else if (v.paused && !v.ended) {
          var p = v.play();
          if (p && p.catch) p.catch(() => {});
        }
      }
    };
    var on = () => {
      if (!raf) raf = requestAnimationFrame(paint);
    };
    paint();
    target.addEventListener("scroll", on, {
      passive: true
    });
    window.addEventListener("resize", on);
    return () => {
      cancelAnimationFrame(raf);
      target.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);
  return React.createElement("div", {
    className: "lp-night",
    ref: ref,
    "data-landing-night": true
  }, React.createElement("div", {
    className: "lp-frame",
    "aria-hidden": "true"
  }, React.createElement("div", {
    className: "lp-sky"
  }, moving && React.createElement("video", {
    ref: film,
    src: "./night-dusk.mp4",
    muted: true,
    playsInline: true,
    autoPlay: true,
    preload: "auto",
    disablePictureInPicture: true,
    onPlaying: e => {
      e.currentTarget.style.opacity = 1;
    }
  }), LANDING_NIGHT.map((f, i) => React.createElement("img", {
    key: f,
    src: `./${f}`,
    alt: "",
    decoding: "async",
    loading: i ? "lazy" : "eager",
    fetchpriority: i ? "low" : "high"
  })))), React.createElement("div", {
    className: "lp-over"
  }, children));
}
function LandingNextUp({
  target,
  onEnter
}) {
  var entry = target && target.entry;
  var c = entry && entry.config;
  var [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    var iv = null;
    var t = setTimeout(() => {
      setNow(Date.now());
      iv = setInterval(() => setNow(Date.now()), 60000);
    }, 60000 - Date.now() % 60000 + 50);
    var vis = () => {
      if (!document.hidden) setNow(Date.now());
    };
    document.addEventListener("visibilitychange", vis);
    return () => {
      clearTimeout(t);
      clearInterval(iv);
      document.removeEventListener("visibilitychange", vis);
    };
  }, []);
  var [photoFailed, setPhotoFailed] = React.useState(false);
  if (!c || typeof posterCountdownModel !== "function") return null;
  var m = posterCountdownModel(entry, now);
  if (!m) return null;
  var sk = typeof npAccent === "function" ? npAccent(c) : null;
  var rec = typeof festivalArtFor === "function" ? festivalArtFor(c.id) : null;
  var photo = !photoFailed && rec && rec.card && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card) ? rec.card : null;
  var live = m.phase === "live";
  var eyebrow = live ? "On now" : target.kind === "saved" ? "Your next festival" : "Next up";
  var words = typeof npWords === "function" ? npWords(c.name) : [{
    w: c.name
  }];
  var shortName = typeof duoFestivalName === "function" ? duoFestivalName(c.name) : c.name;
  var nb = typeof npNoBreak === "function" ? npNoBreak : x => x;
  var cells = m.cells && m.cells.length ? m.cells : [[m.unit, m.big]];
  return React.createElement("section", {
    className: "np-poster lp-ticket",
    "data-landing-countdown": c.id,
    "data-np-accent": sk ? sk.acc : "none",
    style: sk ? {
      "--np-rule": sk.acc
    } : undefined,
    "aria-label": `${eyebrow}: ${c.name}`
  }, React.createElement("div", {
    className: "np-meta"
  }, React.createElement("span", {
    className: "np-mono"
  }, eyebrow), React.createElement("span", {
    className: "np-mono"
  }, "Edition ", m.year || "")), React.createElement("h2", {
    className: "lp-tname",
    "data-fit-words": true,
    "data-fit-min": "24"
  }, words.map((x, i) => React.createElement(React.Fragment, {
    key: i
  }, i ? " " : "", x.roman ? React.createElement("span", {
    className: "np-roman"
  }, x.w) : x.w))), React.createElement("div", {
    className: "np-mono-m lp-tmeta"
  }, nb(c.dates || ""), m.place ? React.createElement(React.Fragment, null, React.createElement("br", null), m.place) : null), React.createElement("dl", {
    className: "hist-stats lp-cells",
    "aria-label": m.caption,
    style: {
      gridTemplateColumns: `repeat(${Math.max(1, cells.length)},minmax(0,1fr))`
    }
  }, cells.map(([k, v]) => React.createElement("div", {
    key: k
  }, React.createElement("dt", {
    className: "np-mono"
  }, k), React.createElement("dd", null, v)))), photo && React.createElement("figure", {
    className: "np-photo lp-tphoto"
  }, React.createElement("img", {
    src: `./${photo}`,
    alt: "",
    decoding: "async",
    onError: () => setPhotoFailed(true)
  })), React.createElement("button", {
    type: "button",
    className: "np-cut lp-go",
    onClick: () => onEnter(c.id)
  }, React.createElement("b", null, live ? "Open" : "Plan", " ", shortName), React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")));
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