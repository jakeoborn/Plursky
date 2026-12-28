var _HIST_BASE = "data/historical/";
var _histCache = {};
function _histFetch(path) {
  if (!_histCache[path]) {
    _histCache[path] = fetch(_HIST_BASE + path).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }).catch(e => {
      delete _histCache[path];
      throw e;
    });
  }
  return _histCache[path];
}
function useHistorical(path) {
  var [res, setRes] = React.useState({
    status: "loading"
  });
  var [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    var live = true;
    if (!path) {
      setRes({
        status: "error"
      });
      return () => {
        live = false;
      };
    }
    setRes({
      status: "loading"
    });
    _histFetch(path).then(data => {
      if (live) setRes({
        status: "ready",
        data
      });
    }).catch(() => {
      if (live) setRes({
        status: "error"
      });
    });
    return () => {
      live = false;
    };
  }, [path, attempt]);
  return [res, () => setAttempt(a => a + 1)];
}
function _histDayParts(d) {
  var i = (d.label || "").lastIndexOf(" · ");
  return i < 0 ? {
    group: "",
    name: d.label || `Day ${d.day}`
  } : {
    group: d.label.slice(0, i),
    name: d.label.slice(i + 3)
  };
}
function _histDate(ymd, opts) {
  try {
    return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", {
      timeZone: "UTC",
      ...opts
    });
  } catch {
    return ymd;
  }
}
function _histDateRange(days) {
  if (!days?.length) return "";
  var a = days[0].date,
    b = days[days.length - 1].date;
  var md = {
    month: "short",
    day: "numeric"
  };
  if (a === b) return `${_histDate(a, md)}, ${a.slice(0, 4)}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${_histDate(a, md)}–${+b.slice(8)}, ${a.slice(0, 4)}`;
  return `${_histDate(a, md)} – ${_histDate(b, md)}, ${a.slice(0, 4)}`;
}
function _histMinutes(t, rollover) {
  var [h, m] = (t || "").split(":").map(Number);
  if (isNaN(h)) return Infinity;
  return (h < (rollover ?? 6) ? h + 24 : h) * 60 + (m || 0);
}
var _histFold = s => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function _histBack(state, setState) {
  if (state.pastEdition && state.pastDirect && window._popNav) {
    setState(s => ({
      ...s,
      pastEdition: null,
      pastDirect: false,
      pastBefore: null
    }));
    window._popNav();
  } else if (state.pastEdition) setState(s => ({
    ...s,
    pastEdition: null,
    pastBefore: null
  }));else if (window._popNav) window._popNav();else setState(s => ({
    ...s,
    tab: "home"
  }));
}
function _HistHeader({
  title,
  sub,
  onBack,
  right
}) {
  return React.createElement("div", {
    style: {
      padding: "8px 8px 0 8px",
      display: "flex",
      alignItems: "flex-start",
      gap: 4
    }
  }, React.createElement("button", {
    onClick: onBack,
    "aria-label": "Back",
    style: fieldIconBtn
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
  }))), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0,
      paddingTop: 2
    }
  }, sub && React.createElement("div", {
    className: "duo-label duo-ink3",
    style: {
      marginBottom: 6
    }
  }, sub), React.createElement("h1", {
    className: "duo-title",
    style: {
      margin: 0,
      overflowWrap: "anywhere"
    }
  }, title)), right);
}
function _HistStatus({
  res,
  retry,
  what
}) {
  if (res.status === "loading") return React.createElement("p", {
    role: "status",
    className: "duo-body-s duo-ink2",
    style: {
      margin: "24px 20px",
      fontWeight: 400
    }
  }, "Loading ", what, "…");
  return React.createElement("div", {
    role: "status",
    className: "duo-card",
    style: {
      margin: "24px 16px",
      padding: 16,
      display: "grid",
      gap: 12
    }
  }, React.createElement("p", {
    className: "duo-body",
    style: {
      margin: 0,
      color: "var(--ink-2)"
    }
  }, "Couldn't load ", what, ". Past festivals need a connection the first time you open them."), React.createElement(FieldButton, {
    kind: "secondary",
    onClick: retry
  }, "Try again"));
}
function _histListedEditions(index) {
  return (index && index.editions || []).filter(e => e.status !== "canceled");
}
function pastEditionsOf(index, configId) {
  var m = /^(.*)-(\d{4})$/.exec(configId || "");
  if (!m || !index) return [];
  var [, base, year] = m;
  return _histListedEditions(index).filter(e => e.festivalId === base && e.year < +year).sort((a, b) => b.year - a.year);
}
function usePastEditions(configId) {
  var [res, retry] = useHistorical("index.json");
  return {
    status: res.status,
    editions: res.status === "ready" ? pastEditionsOf(res.data, configId) : [],
    retry
  };
}
function usePastEditionIndex() {
  var [res] = useHistorical("index.json");
  return res.status === "ready" ? res.data : null;
}
var bigNameGenre = a => /[a-z]/i.test(a.genre || "") ? a.genre : "";
function useBigNames(n, withoutPhotos) {
  var [res] = useHistorical("index.json");
  var lineup = activeLineup();
  return React.useMemo(() => {
    if (res.status === "loading") return null;
    var led = new Map();
    for (var e of _histListedEditions(res.data)) for (var t of e.top || []) {
      var k = t.toLowerCase();
      led.set(k, (led.get(k) || 0) + 1);
    }
    var seen = new Set(),
      score = a => led.get(a.name.toLowerCase()) || 0;
    return lineup.filter(a => {
      var k = String(a.name || "").toLowerCase();
      if (!k || seen.has(k) || !withoutPhotos && !getPermanentArtistImage(a.name)) return false;
      seen.add(k);
      return true;
    }).sort((a, b) => (b.tier || 0) - (a.tier || 0) || score(b) - score(a)).slice(0, n);
  }, [res, lineup, n, withoutPhotos]);
}
function openPastEdition(id, before) {
  (window._pushNav || (() => {}))({
    tab: "past",
    pastEdition: id,
    pastDirect: true,
    pastBefore: before || null,
    artist: null
  });
}
function _histMissingList(missing) {
  var parts = missing.map(m => `${m.stage} (${m.when})`);
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}
function pastEditionLine(e) {
  var n = (v, one) => `${v} ${one}${v === 1 ? "" : "s"}`;
  return e.completeness === "lineup_only" ? `${n(e.counts.artists, "act")} · lineup only` : `${n(e.counts.sets, "set")} · ${n(e.counts.stages, "stage")}${e.completeness === "selected_stages" ? " · some stages" : ""}`;
}
function pastEditionCards(editions) {
  var shown = new Map();
  var named = (a, rec) => rec && rec.artist && rec.artist.toLowerCase() === a.toLowerCase() ? rec.artist : a;
  return editions.map((e, i) => {
    var acts = (e.top || []).map(a => {
      var rec = getPermanentArtistImage(a);
      return {
        name: named(a, rec),
        rec
      };
    });
    var own = typeof festivalPhotoFor === "function" ? festivalPhotoFor(e.festivalId, e.year) : null;
    if (own && own.year === e.year) return {
      e,
      src: own.src,
      style: null,
      names: acts.map(a => a.name)
    };
    var last = a => shown.has(a.rec.url) ? shown.get(a.rec.url) : -1;
    var face = acts.filter(a => a.rec).sort((a, b) => last(a) - last(b))[0];
    if (!face) return {
      e,
      src: "./night-fog.webp",
      style: null,
      names: acts.map(a => a.name)
    };
    shown.set(face.rec.url, i);
    return {
      e,
      src: face.rec.url,
      style: artistFaceStyle(face.rec),
      face: face.name,
      names: [face, ...acts.filter(a => a !== face)].map(a => a.name)
    };
  });
}
function _PastEditionCard({
  card,
  lead = false,
  before
}) {
  var {
    e,
    src,
    style,
    face,
    names
  } = card;
  var [failed, setFailed] = React.useState(false);
  return React.createElement("button", {
    type: "button",
    className: `vx-tile pe-card${lead ? " pe-lead" : ""}`,
    "data-past-year": e.year,
    "data-card-face": face || undefined,
    "aria-label": `Look back: ${e.year}, ${_histDateRange(e.days)}, ${pastEditionLine(e)}${names.length ? `, with ${names.join(", ")}` : ""}`,
    onClick: () => openPastEdition(e.id, before)
  }, !failed && React.createElement("span", {
    className: "vx-media",
    "aria-hidden": "true"
  }, React.createElement("img", {
    src: src,
    alt: "",
    loading: "lazy",
    decoding: "async",
    style: style || undefined,
    onError: () => setFailed(true)
  })), React.createElement("span", {
    className: "vx-text"
  }, React.createElement("span", {
    className: "pe-y"
  }, e.year), names.length > 0 && React.createElement("b", null, lead ? names.join(" · ") : names[0]), React.createElement("span", null, lead ? `${_histShortRange(e.days)} · ${pastEditionLine(e)}` : e.completeness === "lineup_only" ? "Lineup only" : pastEditionLine(e).split(" · ")[0])));
}
var PAST_EDITIONS_GRID = 6;
function PastEditionsSection({
  festivalId
}) {
  var {
    editions
  } = usePastEditions(festivalId);
  var [all, setAll] = React.useState(false);
  React.useEffect(() => {
    setAll(false);
  }, [festivalId]);
  var before = +(/-(\d{4})$/.exec(festivalId || "") || [])[1] || null;
  var cards = pastEditionCards(editions);
  if (!cards.length) return null;
  var [first, ...rest] = cards;
  var folded = !all && rest.length > PAST_EDITIONS_GRID;
  var shown = folded ? rest.slice(0, PAST_EDITIONS_GRID - 1) : rest;
  return React.createElement("section", {
    className: "pe",
    "aria-labelledby": "past-editions-h"
  }, React.createElement("div", {
    className: "pe-h"
  }, React.createElement("h2", {
    id: "past-editions-h",
    className: "duo-sect"
  }, "Past editions"), rest.length > 0 && React.createElement("span", null, cards.length, " years, back to ", rest[rest.length - 1].e.year)), React.createElement(_PastEditionCard, {
    key: first.e.id,
    card: first,
    lead: true,
    before: before
  }), rest.length > 0 && React.createElement("div", {
    className: "vx-grid3 pe-grid",
    role: "group",
    "aria-label": "Earlier years"
  }, shown.map(c => React.createElement(_PastEditionCard, {
    key: c.e.id,
    card: c,
    before: before
  })), folded && React.createElement("button", {
    type: "button",
    className: "pe-more",
    "data-past-more": true,
    "aria-expanded": "false",
    "aria-label": `Show all ${cards.length} years`,
    onClick: () => setAll(true)
  }, React.createElement("b", null, "+", rest.length - shown.length), React.createElement("span", null, rest[rest.length - 1].e.year, "–", rest[shown.length].e.year))));
}
function PastFestivalsScreen({
  state,
  setState
}) {
  if (state.pastEdition) return React.createElement(HistoricalEditionView, {
    key: state.pastEdition,
    state: state,
    setState: setState
  });
  return React.createElement(_HistLibrary, {
    state: state,
    setState: setState
  });
}
var _histNameKey = n => _histFold(n).replace(/[^a-z0-9]+/g, "") || _histFold(n).replace(/[\s\p{P}]+/gu, "");
function _histLiveSets() {
  try {
    if (typeof _DATA_SETS !== "undefined" && _DATA_SETS) return _DATA_SETS;
  } catch {}
  return window._DATA_SETS || {};
}
function _fanCareer(src, {
  editions = [],
  calendar = null,
  dataSets = {},
  names = {},
  today = new Date()
} = {}) {
  var todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  var lib = new Map(editions.map(e => [e.id, e]));
  var cal = new Map((calendar && calendar.editions || []).map(e => [e.id, e]));
  var byFestYear = new Map(editions.map(e => [`${e.festivalId}|${e.year}`, e]));
  var liveNames = {};
  var liveName = (fid, id) => {
    if (!liveNames[fid]) liveNames[fid] = new Map((dataSets[fid] && dataSets[fid].artists || []).map(a => [a.id, a.name]));
    return liveNames[fid].get(id) || null;
  };
  var resolved = {};
  var resolve = fid => {
    if (fid in resolved) return resolved[fid];
    var out = null;
    var e = lib.get(fid) || cal.get(fid);
    var m = /^(.*)-(\d{4})$/.exec(fid);
    if (e) out = {
      festivalId: e.festivalId,
      festivalName: e.festivalName,
      year: e.year,
      editionId: e.id,
      days: e.days || [],
      liveId: null
    };else if (m) {
      var base = m[1],
        year = +m[2],
        ds = dataSets[fid],
        ed = byFestYear.get(`${base}|${year}`);
      if (ed) out = {
        festivalId: ed.festivalId,
        festivalName: ed.festivalName,
        year,
        editionId: ed.id,
        days: ed.days || [],
        liveId: fid
      };else if (ds) {
        var c = ds.config || {};
        var nm = String(c.name || c.brand || "").replace(/\s+\d{4}$/, "").trim();
        var starts = Object.values(c.dayDates || {}).filter(d => d && d.y).map(d => `${d.y}-${String(d.m + 1).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`).sort();
        out = {
          festivalId: base,
          festivalName: nm || base,
          year,
          editionId: null,
          days: [],
          liveId: fid,
          start: starts[0] || `${year}-01-01`
        };
      }
    }
    var start = out && (out.start || out.days[0] && out.days[0].date || `${out.year}-01-01`);
    if (out && start > todayYmd) out = null;
    if (out) out.start = start;
    return resolved[fid] = out;
  };
  var years = new Map();
  var yearOf = fid => {
    var r = resolve(fid);
    if (!r) return null;
    var key = `${r.festivalId}-${r.year}`;
    if (!years.has(key)) years.set(key, {
      key,
      ...r,
      photos: 0,
      seen: 0,
      acts: new Map()
    });
    var y = years.get(key);
    if (!y.liveId && r.liveId) y.liveId = r.liveId;
    return y;
  };
  var act = (y, name, how) => {
    if (!name) return;
    var k = _histNameKey(name);
    if (!k) return;
    var a = y.acts.get(k) || {
      name,
      photos: 0,
      seen: false
    };
    if (how === "photo") a.photos++;else a.seen = true;
    y.acts.set(k, a);
  };
  for (var m of src && src.moments || []) {
    var y = yearOf(m.festivalId);
    if (!y) continue;
    y.photos++;
    if (!m.artistId || m.guess) continue;
    act(y, names[m.festivalId] && names[m.festivalId].get(m.artistId) || liveName(m.festivalId, m.artistId), "photo");
  }
  for (var [fid, ids] of Object.entries(src && src.attended || {})) {
    var _y = yearOf(fid);
    if (!_y) continue;
    for (var id of ids) {
      _y.seen++;
      act(_y, liveName(fid, id) || names[fid] && names[fid].get(id), "seen");
    }
  }
  var list = [...years.values()].sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  var acts = new Map();
  for (var _y2 of list) for (var [k, a] of _y2.acts) {
    var t = acts.get(k) || {
      name: a.name,
      years: [],
      photos: 0
    };
    if (!t.years.includes(_y2.year)) t.years.push(_y2.year);
    t.photos += a.photos;
    acts.set(k, t);
  }
  var top = [...acts.values()].sort((a, b) => b.years.length - a.years.length || b.photos - a.photos || a.name.localeCompare(b.name));
  var perFest = {};
  for (var _y3 of list) (perFest[_y3.festivalId] = perFest[_y3.festivalId] || {
    name: _y3.festivalName,
    years: []
  }).years.push(_y3.year);
  var home = Object.values(perFest).sort((a, b) => b.years.length - a.years.length || a.name.localeCompare(b.name))[0] || null;
  return {
    years: list,
    festivals: Object.keys(perFest).length,
    photos: list.reduce((n, y) => n + y.photos, 0),
    acts: acts.size,
    top: top.slice(0, 6),
    repeat: top.length > 0 && top[0].years.length > 1,
    first: list.reduce((f, y) => !f || y.start < f.start ? y : f, null),
    home: home && home.years.length > 1 ? home : null
  };
}
function _useFanCareer(editions, calendar, ready) {
  var src = React.useMemo(() => {
    try {
      return typeof _histCareerSource === "function" ? _histCareerSource() : null;
    } catch {
      return null;
    }
  }, []);
  var need = React.useMemo(() => {
    if (!ready || !src) return [];
    var yearOf = new Map(editions.map(e => [e.id, e.year]));
    return [...new Set(src.moments.filter(m => m.past && m.artistId && !m.guess && yearOf.has(m.festivalId)).map(m => m.festivalId))].sort((a, b) => yearOf.get(b) - yearOf.get(a) || a.localeCompare(b)).slice(0, 24);
  }, [ready, src, editions]);
  var [names, setNames] = React.useState({});
  var needKey = need.join("|");
  React.useEffect(() => {
    if (!need.length) return;
    var live = true;
    Promise.all(need.map(id => _histFetch(`editions/${id}.json`).then(d => [id, new Map((d.artists || []).map(a => [a.id, a.name]))]).catch(() => null))).then(rows => {
      if (live) setNames(Object.fromEntries(rows.filter(Boolean)));
    });
    return () => {
      live = false;
    };
  }, [needKey]);
  var career = React.useMemo(() => src && ready ? _fanCareer(src, {
    editions,
    calendar,
    dataSets: _histLiveSets(),
    names
  }) : null, [src, ready, editions, calendar, names]);
  return {
    src,
    career
  };
}
function _histThisWeek(editions, today = new Date()) {
  var doy = (mo, d) => Math.round((Date.UTC(2001, mo, d) - Date.UTC(2001, 0, 1)) / 864e5);
  var t = doy(today.getMonth(), today.getDate());
  var near = ymd => {
    var n = doy(+ymd.slice(5, 7) - 1, +ymd.slice(8, 10));
    var d = Math.abs(n - t);
    return Math.min(d, 365 - d) <= 3;
  };
  var hits = editions.filter(e => e.year < today.getFullYear() && (e.days || []).some(d => d.date && near(d.date))).sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  var seen = new Set(),
    first = [],
    rest = [];
  for (var e of hits) {
    var f = e.festivalId || e.festivalName;
    (seen.has(f) ? rest : (seen.add(f), first)).push(e);
  }
  return [...first, ...rest].slice(0, 12);
}
function _histShortRange(days) {
  return _histDateRange(days).replace(/,\s*\d{4}$/, "").replace(/,\s*\d{4}\s*–/, " –");
}
var _histTileLine = e => e.completeness === "lineup_only" ? `${e.counts.artists} acts · lineup only` : `${e.days.length} ${e.days.length === 1 ? "day" : "days"} · ${e.counts.sets} sets${e.completeness === "selected_stages" ? " · some stages" : ""}`;
function _histTilt(id) {
  var h = 0;
  for (var ch of String(id)) h = h * 31 + ch.charCodeAt(0) | 0;
  return (Math.abs(h) % 13 - 6) * 0.9;
}
function _HistCareer({
  career,
  scanNative,
  open
}) {
  var n = v => v.toLocaleString("en-US");
  if (!career || !career.years.length) {
    return React.createElement("section", {
      className: "hist-career",
      "data-career": "empty",
      "aria-labelledby": "hist-career-h"
    }, React.createElement("div", {
      className: "np-cut"
    }, React.createElement("b", {
      id: "hist-career-h"
    }, "Your festival career"), React.createElement("span", null, "Passport · sample")), React.createElement("div", {
      className: "hist-pass-empty"
    }, React.createElement("div", {
      className: "hist-pass-sample",
      "aria-hidden": "true"
    }, React.createElement("div", {
      className: "hist-pass-head"
    }, React.createElement("div", {
      className: "hist-pass-n"
    }, "06"), React.createElement("p", {
      className: "hist-pass-claim"
    }, "festival years, 2016 to 2025")), React.createElement("div", {
      className: "hist-stamps"
    }, [["EDC Mexico", 2019, "212 photos · 9 acts"], ["Ultra Miami", 2016, "48 photos"], ["Coachella", 2025, "130 photos · 6 acts"]].map(([f, y, c]) => React.createElement("div", {
      key: y,
      className: "hist-stamp-cell"
    }, React.createElement("span", {
      className: "hist-stamp",
      style: {
        "--tilt": `${_histTilt(f + y)}deg`
      }
    }, React.createElement("span", {
      className: "hist-stamp-f"
    }, f), React.createElement("span", {
      className: "hist-stamp-y"
    }, y), React.createElement("span", {
      className: "hist-stamp-c np-mono"
    }, c))))), React.createElement("span", {
      className: "hist-pass-specimen np-mono"
    }, "Sample")), React.createElement("p", {
      className: "np-mono hist-pass-samplecap"
    }, "A sample. Yours fills in from your own photos."), React.createElement("p", {
      className: "np-body"
    }, "Every festival you've been to, stamped here with the acts you caught. Plursky finds them in your camera roll by date and place, back to 2010, and adds the sets you mark seen."), scanNative ? React.createElement("button", {
      type: "button",
      className: "np-act",
      "data-career-scan": true,
      onClick: () => (window._pushNav || (() => {}))({
        tab: "memories",
        artist: null
      })
    }, React.createElement("span", null, "Scan your camera roll"), React.createElement("span", {
      "aria-hidden": "true"
    }, "→")) : React.createElement("a", {
      className: "np-act",
      "data-career-app": true,
      href: typeof PLURSKY_APP_STORE_URL === "string" ? PLURSKY_APP_STORE_URL : "https://apps.apple.com/us/app/plursky-live/id6768888507",
      target: "_blank",
      rel: "noopener"
    }, React.createElement("span", null, "Scan your photos in the iPhone app"), React.createElement("span", {
      "aria-hidden": "true"
    }, "→"))));
  }
  var c = career;
  var since = c.first ? c.first.year : null;
  return React.createElement("section", {
    className: "hist-career",
    "data-career": c.years.length,
    "aria-labelledby": "hist-career-h"
  }, React.createElement("div", {
    className: "np-cut"
  }, React.createElement("b", {
    id: "hist-career-h"
  }, "Your festival career"), React.createElement("span", null, since ? `Since ${since}` : "Passport")), React.createElement("div", {
    className: "hist-pass-head"
  }, React.createElement("div", {
    className: "hist-pass-n",
    "aria-hidden": "true"
  }, String(c.years.length).padStart(2, "0")), React.createElement("p", {
    className: "hist-pass-claim"
  }, React.createElement("span", {
    className: "hist-sr"
  }, c.years.length, " "), c.years.length === 1 ? "festival year" : "festival years", since && since !== c.years[0].year ? `, ${since} to ${c.years[0].year}` : "")), React.createElement("dl", {
    className: "hist-stats hist-pass-stats",
    "data-career-stats": true
  }, React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, c.festivals === 1 ? "Festival" : "Festivals"), React.createElement("dd", null, n(c.festivals))), React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, "Photos"), React.createElement("dd", null, n(c.photos))), React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, "Acts caught"), React.createElement("dd", null, n(c.acts)))), React.createElement("div", {
    className: "hist-stamps",
    role: "list",
    "aria-label": "Your festival years"
  }, c.years.map(y => {
    var body = React.createElement(React.Fragment, null, React.createElement("span", {
      className: "hist-stamp-f"
    }, y.festivalName), React.createElement("span", {
      className: "hist-stamp-y"
    }, y.year), React.createElement("span", {
      className: "hist-stamp-c np-mono"
    }, [y.photos ? `${n(y.photos)} ${y.photos === 1 ? "photo" : "photos"}` : null, y.acts.size ? `${n(y.acts.size)} ${y.acts.size === 1 ? "act" : "acts"}` : null].filter(Boolean).join(" · ") || "Marked seen"));
    var label = `You were at ${y.festivalName} ${y.year}`;
    return React.createElement("div", {
      key: y.key,
      role: "listitem",
      className: "hist-stamp-cell"
    }, y.editionId ? React.createElement("button", {
      type: "button",
      className: "hist-stamp",
      "data-career-year": y.key,
      "aria-label": label,
      style: {
        "--tilt": `${_histTilt(y.key)}deg`
      },
      onClick: () => open(y.editionId)
    }, body) : React.createElement("span", {
      className: "hist-stamp",
      "data-career-year": y.key,
      style: {
        "--tilt": `${_histTilt(y.key)}deg`
      }
    }, body));
  })), (c.top.length > 0 || c.first || c.home) && React.createElement("div", {
    className: "hist-pass-facts"
  }, c.top.length > 0 && React.createElement("div", {
    className: "hist-pass-acts",
    "data-career-acts": true
  }, React.createElement("div", {
    className: "np-mono"
  }, c.repeat ? "Caught across the most years" : "Caught most"), React.createElement("ol", null, c.top.map((a, i) => React.createElement("li", {
    key: a.name
  }, React.createElement("span", {
    className: "np-idx"
  }, String(i + 1).padStart(2, "0")), React.createElement("b", null, a.name), React.createElement("span", {
    className: "np-mono"
  }, a.years.length > 1 ? [...new Set(a.years)].sort().join(" · ") : `${a.years[0]}${a.photos ? ` · ${a.photos} ${a.photos === 1 ? "photo" : "photos"}` : ""}`))))), c.home && React.createElement("p", {
    className: "hist-pass-fact"
  }, React.createElement("span", {
    className: "np-mono"
  }, "Your home festival"), React.createElement("b", null, c.home.name), " ", c.home.years.length, " years"), c.first && React.createElement("p", {
    className: "hist-pass-fact"
  }, React.createElement("span", {
    className: "np-mono"
  }, "First in Plursky"), React.createElement("b", null, c.first.festivalName, " ", c.first.year))));
}
function _HistSawFirst({
  editions,
  mine
}) {
  var ids = editions.filter(e => mine.has(e.id) && e.completeness !== "lineup_only").map(e => e.id);
  var native = !!window.Capacitor?.isNativePlatform?.();
  var href = `${native ? "https://plursky.com" : ""}/first/${ids.length ? `#add=${ids.join(",")}` : ""}`;
  return React.createElement("section", {
    className: "hist-photoonly"
  }, React.createElement("a", {
    "data-saw-first": true,
    className: "hist-orow",
    href: href,
    ...(native ? {
      target: "_blank",
      rel: "noopener"
    } : {}),
    style: {
      textDecoration: "none"
    }
  }, React.createElement("span", null, React.createElement("b", null, "Who did you see first?"), React.createElement("span", {
    className: "np-mono"
  }, ids.length ? `Artists you caught early · ${ids.length === 1 ? "your year is" : `your ${ids.length} years are`} picked` : "Pick your festivals, see who you caught early")), React.createElement("span", {
    "aria-hidden": "true"
  }, "→")), React.createElement("a", {
    "data-birthday": true,
    className: "hist-orow",
    href: `${native ? "https://plursky.com" : ""}/birthday/`,
    ...(native ? {
      target: "_blank",
      rel: "noopener"
    } : {}),
    style: {
      textDecoration: "none"
    }
  }, React.createElement("span", null, React.createElement("b", null, "Who played on your birthday?"), React.createElement("span", {
    className: "np-mono"
  }, "Pick a date, see who closed the stages")), React.createElement("span", {
    "aria-hidden": "true"
  }, "→")));
}
var _histYearsFlipped = new Set();
function _HistLibrary({
  state,
  setState
}) {
  var [res, retry] = useHistorical("index.json");
  var editions = React.useMemo(() => res.status === "ready" ? _histListedEditions(res.data) : [], [res]);
  var listed = React.useMemo(() => new Set(editions.map(e => e.id)), [editions]);
  var photoYears = React.useMemo(() => [..._histMomentEditionIds()], []);
  var needCal = res.status === "ready" && photoYears.some(id => !listed.has(id));
  var [cal, setCal] = React.useState(null);
  React.useEffect(() => {
    if (!needCal) return;
    var live = true;
    _histFetch("scan-calendar.json").then(d => {
      if (live) setCal(d);
    }).catch(() => {});
    return () => {
      live = false;
    };
  }, [needCal]);
  var {
    career
  } = _useFanCareer(editions, cal, res.status === "ready");
  var photoOnly = (cal && cal.editions || []).filter(e => photoYears.includes(e.id) && !listed.has(e.id)).sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  var mine = React.useMemo(() => new Set((career && career.years || []).map(y => y.editionId).filter(Boolean)), [career]);
  var [q, setQ] = React.useState("");
  var [kind, setKind] = React.useState("all");
  var query = q.trim();
  var shown = editions.filter(e => (kind === "all" || kind === "times" === (e.completeness !== "lineup_only")) && (!query || billedNameMatches(`${e.festivalName} ${e.name} ${e.year}`, query)));
  var years = [...new Set(shown.map(e => e.year))].sort((a, b) => b - a);
  var allYears = [...new Set(editions.map(e => e.year))].sort((a, b) => b - a);
  var festivals = new Set(editions.map(e => e.festivalId)).size;
  var timed = editions.filter(e => e.completeness !== "lineup_only").length;
  var first = allYears.length ? allYears[allYears.length - 1] : null;
  var week = React.useMemo(() => _histThisWeek(editions), [editions]);
  var scanNative = typeof onbScanAvailable === "function" && onbScanAvailable();
  var open = id => setState(s => ({
    ...s,
    pastEdition: id
  }));
  var [flipped, setFlipped] = React.useState(() => _histYearsFlipped);
  React.useEffect(() => {
    _histYearsFlipped = flipped;
  }, [flipped]);
  var isOpen = y => !!query || y === allYears[0] !== flipped.has(y);
  var toggle = y => setFlipped(s => {
    var n = new Set(s);
    if (n.has(y)) n.delete(y);else n.add(y);
    return n;
  });
  var jump = y => {
    if (!isOpen(y)) toggle(y);
    var el = document.getElementById(`hist-y-${y}`);
    if (!el) return;
    var bar = document.querySelector(".hist-libtools");
    if (bar) el.style.scrollMarginTop = `${bar.offsetHeight + 4}px`;
    el.scrollIntoView({
      block: "start"
    });
  };
  var barcode = typeof npBarcode === "function" ? npBarcode("plursky-archive") : undefined;
  var n = v => v.toLocaleString("en-US");
  return React.createElement(ScreenFrame, null, React.createElement("div", {
    className: "np hist-page",
    "data-past-library": true
  }, React.createElement("div", {
    className: "hist-bar"
  }, React.createElement("button", {
    onClick: () => _histBack(state, setState),
    "aria-label": "Back",
    style: fieldIconBtn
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
  }))), React.createElement("div", {
    className: "np-mono hist-bar-sub"
  }, "Past schedules")), React.createElement(ScrollBody, {
    style: {
      position: "relative",
      padding: "0 0 94px"
    }
  }, React.createElement("div", {
    className: "hist-sheet"
  }, React.createElement("div", {
    className: "np-poster hist-cover hist-libcover",
    "data-library-cover": true
  }, React.createElement("div", {
    className: "np-meta"
  }, React.createElement("div", null, React.createElement("div", {
    className: "np-mono"
  }, "Plursky archive"), first && React.createElement("div", {
    className: "np-mono",
    style: {
      marginTop: 2
    }
  }, first, "–", allYears[0])), first && React.createElement("div", {
    className: "np-stamp",
    "aria-hidden": "true"
  }, "Since", React.createElement("br", null), first)), React.createElement("div", {
    className: "hist-titlebox"
  }, React.createElement("h1", {
    className: "hist-fname hist-libname"
  }, "Past festivals"), React.createElement("p", {
    className: "hist-libintro"
  }, "Every lineup and set time we could find.")), res.status === "ready" && React.createElement("dl", {
    className: "hist-stats",
    "data-library-stats": true
  }, React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, "Festival years"), React.createElement("dd", null, n(editions.length))), React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, "Festivals"), React.createElement("dd", null, n(festivals))), React.createElement("div", null, React.createElement("dt", {
    className: "np-mono"
  }, "With set times"), React.createElement("dd", null, n(timed)))), React.createElement("div", {
    className: "np-foot hist-foot"
  }, React.createElement("div", {
    className: "np-barcode",
    "aria-hidden": "true",
    style: barcode ? {
      background: barcode
    } : undefined
  }), React.createElement("div", {
    className: "np-mono"
  }, "■ set times · □ lineup"))), res.status !== "ready" && React.createElement("div", {
    style: {
      padding: "0 20px"
    }
  }, React.createElement(_HistStatus, {
    res: res,
    retry: retry,
    what: "past festivals"
  })), res.status === "ready" && React.createElement(_HistCareer, {
    career: career,
    scanNative: scanNative,
    open: open
  }), res.status === "ready" && React.createElement(_HistSawFirst, {
    editions: editions,
    mine: mine
  }), photoOnly.length > 0 && React.createElement("section", {
    "data-photo-only-years": true,
    className: "hist-photoonly",
    "aria-labelledby": "hist-photoonly-h"
  }, React.createElement("h2", {
    id: "hist-photoonly-h",
    className: "np-mono"
  }, "Your photos from other years · lineup not added yet"), photoOnly.map(e => React.createElement("button", {
    key: e.id,
    type: "button",
    className: "hist-orow",
    onClick: () => open(e.id)
  }, React.createElement("span", null, React.createElement("b", null, e.name), React.createElement("span", {
    className: "np-mono"
  }, _histDateRange(e.days))), React.createElement("span", {
    "aria-hidden": "true"
  }, "→")))), week.length > 0 && React.createElement("section", {
    className: "hist-week",
    "data-this-week": true,
    "aria-labelledby": "hist-week-h"
  }, React.createElement("div", {
    className: "hist-week-h"
  }, React.createElement("h2", {
    id: "hist-week-h"
  }, "This week in festival history"), React.createElement("span", {
    className: "np-mono"
  }, new Date().toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  }), " · ±3 days")), React.createElement("div", {
    className: "hist-week-row"
  }, week.map(e => React.createElement("button", {
    key: e.id,
    type: "button",
    className: "hist-ticket",
    "data-week-edition": e.id,
    "aria-label": `This week in ${e.year}: ${e.festivalName}`,
    onClick: () => open(e.id)
  }, React.createElement(_HistPhoto, {
    series: e.festivalId,
    year: e.year
  }), React.createElement("span", {
    className: "hist-ticket-y"
  }, e.year), React.createElement("span", {
    className: "hist-ticket-n"
  }, e.festivalName), React.createElement("span", {
    className: "np-mono"
  }, _histShortRange(e.days)))))), res.status === "ready" && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "hist-tools hist-libtools"
  }, React.createElement("input", {
    type: "search",
    value: q,
    onChange: ev => setQ(ev.target.value),
    placeholder: "Search festivals or years",
    "aria-label": "Search past festivals",
    className: "hist-search"
  }), React.createElement("div", {
    className: "hist-libfilter",
    role: "group",
    "aria-label": "Show"
  }, React.createElement(_HistChip, {
    on: kind === "all",
    onClick: () => setKind("all")
  }, "All ", n(editions.length)), React.createElement(_HistChip, {
    on: kind === "times",
    onClick: () => setKind("times")
  }, "■ Set times"), React.createElement(_HistChip, {
    on: kind === "lineup",
    onClick: () => setKind("lineup")
  }, "□ Lineup only")), years.length > 1 && React.createElement("div", {
    className: "hist-jump",
    role: "group",
    "aria-label": "Jump to a year"
  }, years.map(y => React.createElement("button", {
    key: y,
    type: "button",
    onClick: () => jump(y)
  }, y)))), React.createElement("div", {
    className: "hist-browse"
  }, shown.length > 0 && React.createElement("p", {
    className: "np-mono hist-browse-note"
  }, "Big names: each night's main-stage closers, or for a lineup, acts headlining festivals around then, then the most-booked acts"), !shown.length && React.createElement("p", {
    className: "np-body",
    style: {
      padding: "24px 0",
      color: "var(--np-ink-2)"
    }
  }, q.trim() ? React.createElement(React.Fragment, null, "No festival years match “", q.trim(), "”.") : "No festival years in this filter."), years.map(y => {
    var row = shown.filter(e => e.year === y).sort((a, b) => a.festivalName.localeCompare(b.festivalName));
    return React.createElement("section", {
      key: y,
      id: `hist-y-${y}`,
      className: "hist-ysec",
      "aria-labelledby": `hist-yh-${y}`
    }, React.createElement("div", {
      className: "hist-yh"
    }, React.createElement("h2", {
      id: `hist-yh-${y}`
    }, React.createElement("button", {
      type: "button",
      "data-year-toggle": y,
      "aria-expanded": isOpen(y),
      "aria-controls": `hist-g-${y}`,
      onClick: () => toggle(y)
    }, y)), React.createElement("span", {
      className: "np-mono"
    }, row.length, " ", row.length === 1 ? "festival" : "festivals", y === 2020 ? " · the year most were canceled" : ""), React.createElement("i", {
      "aria-hidden": "true"
    }, isOpen(y) ? "−" : "+")), React.createElement("div", {
      className: "hist-grid",
      id: `hist-g-${y}`,
      hidden: !isOpen(y)
    }, row.map(e => {
      var lineupOnly = e.completeness === "lineup_only";
      return React.createElement("button", {
        key: e.id,
        type: "button",
        className: `hist-tile${mine.has(e.id) ? " is-mine" : ""}`,
        "data-library-edition": e.id,
        "aria-label": `${e.festivalName} ${e.year}, ${lineupOnly ? "lineup only" : "set times"}${e.top && e.top.length ? `, with ${e.top.join(", ")}` : ""}${mine.has(e.id) ? ", you were here" : ""}`,
        onClick: () => open(e.id)
      }, React.createElement(_HistPhoto, {
        series: e.festivalId,
        year: e.year
      }), React.createElement("span", {
        className: "hist-tile-top np-mono"
      }, React.createElement("span", null, _histShortRange(e.days)), React.createElement("i", {
        "aria-hidden": "true"
      }, lineupOnly ? "□" : "■")), React.createElement("span", {
        className: "hist-tile-name"
      }, e.festivalName), e.top && e.top.length > 0 && React.createElement("span", {
        className: "hist-tile-bill",
        "data-tile-bill": true
      }, React.createElement("b", null, e.top[0]), e.top.length > 1 && React.createElement("span", null, e.top.slice(1).join(" / "))), React.createElement("span", {
        className: "hist-tile-line"
      }, _histTileLine(e)), mine.has(e.id) && React.createElement("span", {
        className: "hist-tile-mine np-mono",
        "aria-hidden": "true"
      }, "You were here"));
    })));
  }))), React.createElement(PhotoCreditLink, {
    style: {
      paddingTop: 20
    }
  })))));
}
var _HIST_METHOD = {
  structured_html: "Read from the festival's official set-times pages",
  official_lineup_html: "Read from the festival's official lineup page (its set times were never archived)",
  official_image_transcription: "Transcribed from the festival's official schedule graphics, checked block by block",
  official_sources: "From the festival's official set-times pages and schedule graphics, checked row by row"
};
var _HIST_UNOFFICIAL = {
  fan_timetable: n => n,
  press: n => `an article on ${n}`,
  wikipedia: () => "Wikipedia",
  social: n => `a post on ${n}`,
  poster: n => `a lineup poster found on ${n}`,
  festival_site: n => `the festival's own timetable on ${n}`,
  schedule_graphic: n => `the festival's printed set times, as posted on ${n}`
};
function _HistProvenance({
  edition,
  onClose
}) {
  var p = edition.provenance || {};
  var dayLabel = n => edition.days.find(d => d.day === n)?.label || `Day ${n}`;
  var link = {
    color: "var(--signal-ink)",
    overflowWrap: "anywhere"
  };
  if (p.extractionMethod === "live_dataset") {
    var s = p.sources?.scheduleSource || {};
    var site = "";
    try {
      site = new URL(s.url).hostname.replace(/^www\./, "");
    } catch {}
    var n = (p.unconfirmed || []).length;
    return React.createElement(FieldSheet, {
      title: "About this schedule",
      onClose: onClose
    }, React.createElement("div", {
      style: {
        display: "grid",
        gap: 14,
        fontSize: 15,
        lineHeight: "21px"
      }
    }, React.createElement("p", {
      "data-live-dataset-source": true,
      style: {
        margin: 0,
        color: "var(--text-2)"
      }
    }, "This is the ", edition.year, " schedule Plursky showed while the festival was on, kept here now that it's over. ", s.official ? "It was read from the festival's own schedule." : `It was read from ${site || "another site"}.`, " Artist and stage names appear as that schedule printed them. Non-music activities are left out.", n ? ` ${n} ${n === 1 ? "set" : "sets"} with no confirmed time ${n === 1 ? "is" : "are"} left out.` : ""), React.createElement("div", null, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--text-2)",
        marginBottom: 4
      }
    }, "Source"), s.official && s.url ? React.createElement("a", {
      href: s.url,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, site) : React.createElement("div", null, site))));
  }
  if (p.unofficial) {
    var _s = p.source || {},
      _site = (_s.publisher || _s.site || "").replace(/^www\./, "");
    var from = (_HIST_UNOFFICIAL[_s.kind] || (n => n))(_s.kind === "fan_timetable" && _s.site === "clashfinder.com" ? "Clashfinder" : _site);
    var day = d => d ? _histDate(d, {
      month: "short",
      day: "numeric",
      year: "numeric"
    }) : "";
    var timed = edition.sets?.length > 0;
    return React.createElement(FieldSheet, {
      title: timed ? "About this schedule" : "About this lineup",
      onClose: onClose
    }, React.createElement("div", {
      style: {
        display: "grid",
        gap: 14,
        fontSize: 15,
        lineHeight: "21px"
      }
    }, timed ? React.createElement("p", {
      "data-unofficial-source": true,
      style: {
        margin: 0,
        color: "var(--text-2)"
      }
    }, _s.kind === "festival_site" ? `From ${from}, read after the festival rather than archived at the time.` : _s.kind === "schedule_graphic" ? `Set times from ${from}, read twice and checked against each other.${_s.heldOut ? ` ${_s.heldOut}` : ""}` : `Set times from ${from}.`, " Artist names, stages and times appear as the source printed them, and non-music activities are left out.") : React.createElement("p", {
      "data-unofficial-source": true,
      style: {
        margin: 0,
        color: "var(--text-2)"
      }
    }, "Lineup from ", from, ".", _s.scope === "partial" ? " It names only part of the lineup." : "", edition.undated ? " It prints no days, so acts are not split by day." : "", " Artist names appear as the source printed them. Set times are not shown, and non-music activities are left out."), timed && p.billedWithoutTime && (() => {
      var b = p.billedWithoutTime,
        ls = b.lineupSource || {},
        lsite = (ls.publisher || ls.site || "").replace(/^www\./, "");
      var on = b.onStage || 0,
        one = b.acts === 1;
      return React.createElement("p", {
        "data-billed-without-time": true,
        style: {
          margin: 0,
          color: "var(--text-2)"
        }
      }, one ? "One act" : `${b.acts} acts`, " on the lineup from ", lsite || "another source", " ", on && on === b.acts ? `${one ? "has" : "have"} no time on that timetable, so ${one ? "it is listed on its stage" : "they are listed on their stages"} with no time.` : `${one ? "is" : "are"} not on that timetable, so ${on ? `${on} ${on === 1 ? "is" : "are"} listed on ${on === 1 ? "its stage" : "their stages"} with no time and the rest are` : one ? "it is" : "they are"} listed under “No set time found”.`);
    })(), (p.cancelledDays || []).map(c => React.createElement("p", {
      key: c.date,
      "data-cancelled-day": c.date,
      style: {
        margin: 0,
        color: "var(--text-2)"
      }
    }, c.weekday, ", ", day(c.date), " was cancelled (", c.reason, "), so the acts billed for it are left out. ", React.createElement("a", {
      href: c.source?.url,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, c.source?.publisher || c.source?.site), c.source?.published ? `, ${day(c.source.published)}` : "")), React.createElement("div", null, React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--text-2)",
        marginBottom: 4
      }
    }, "Source"), React.createElement("a", {
      href: _s.url,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, _s.title || _site), React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--text-2)"
      }
    }, [_site, _s.published && `published ${day(_s.published)}`].filter(Boolean).join(" · "))), timed && p.billedWithoutTime?.lineupSource?.url && (() => {
      var ls = p.billedWithoutTime.lineupSource,
        lsite = (ls.publisher || ls.site || "").replace(/^www\./, "");
      return React.createElement("div", {
        "data-lineup-source": true
      }, React.createElement("div", {
        style: {
          fontSize: 13,
          color: "var(--text-2)",
          marginBottom: 4
        }
      }, "Lineup source"), React.createElement("a", {
        href: ls.url,
        target: "_blank",
        rel: "noopener noreferrer",
        style: link
      }, ls.title || lsite), React.createElement("div", {
        style: {
          fontSize: 13,
          color: "var(--text-2)"
        }
      }, [lsite, ls.published && `published ${day(ls.published)}`].filter(Boolean).join(" · ")));
    })()));
  }
  return React.createElement(FieldSheet, {
    title: "About this schedule",
    onClose: onClose
  }, React.createElement("div", {
    style: {
      display: "grid",
      gap: 14,
      fontSize: 15,
      lineHeight: "21px"
    }
  }, React.createElement("p", {
    style: {
      margin: 0,
      color: "var(--text-2)"
    }
  }, _HIST_METHOD[p.extractionMethod] || "From the festival's official schedule", p.extractionMethod === "official_sources" ? ". Pages are as archived by the Wayback Machine. Where the festival's own copy was not archived, its official graphic is a re-hosted copy, named below. " : ", as archived by the Wayback Machine. ", "Artist and stage names appear exactly as printed", (p.captures || []).some(c => c.stagesAs) ? ", except where a source notes otherwise" : "", ". Non-music activities are left out."), p.official && React.createElement("div", null, React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-2)"
    }
  }, "Official source"), React.createElement("div", {
    style: {
      overflowWrap: "anywhere"
    }
  }, p.official.replace(/^https?:\/\//, ""))), (p.captures || []).length > 0 && React.createElement("div", null, React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-2)",
      marginBottom: 4
    }
  }, p.extractionMethod === "official_sources" ? "Sources" : "Archived captures"), (p.captures || []).map((c, i, all) => {
    var same = all.filter(x => x.kind === "graphic" && x.day === c.day);
    var nth = same.length > 1 ? ` ${same.indexOf(c) + 1} of ${same.length}` : "";
    return React.createElement("div", {
      key: i,
      style: {
        padding: "8px 0",
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement("div", {
      style: {
        fontWeight: 600
      }
    }, c.day ? dayLabel(c.day) : "All days"), c.archivedUrl && React.createElement("a", {
      href: c.archivedUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, c.page === "lineup" ? "Lineup page" : "Set-times page"), c.imageArchivedUrl && React.createElement("div", null, React.createElement("a", {
      href: c.imageArchivedUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Schedule graphic")), c.pageArchivedUrl && React.createElement("div", null, React.createElement("a", {
      href: c.pageArchivedUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Schedule page")), c.kind === "graphic" && React.createElement("div", null, React.createElement("a", {
      href: c.foundAt,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Official graphic", nth, " · ", c.rehostedBy)), c.stagesAs && React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--text-2)",
        marginTop: 2
      }
    }, "This graphic styles its stage names ", Object.keys(c.stagesAs).join(", "), "; they are shown as the festival's other days print them."));
  }))));
}
function _HistChip({
  on,
  onClick,
  children,
  label
}) {
  return React.createElement("button", {
    onClick: onClick,
    "aria-pressed": on,
    "aria-label": label,
    className: "duo-chip"
  }, React.createElement("span", null, children));
}
function _HistPhotoTile({
  moment,
  actName,
  guess
}) {
  var thumb = useMomentThumb(moment);
  return React.createElement("li", {
    "data-edition-photo": true,
    style: {
      flex: "0 0 auto",
      width: 112
    }
  }, React.createElement("div", {
    style: {
      width: 112,
      height: 112,
      borderRadius: 12,
      overflow: "hidden",
      background: "var(--paper-2)"
    }
  }, React.createElement(_ThumbMedia, {
    moment: moment,
    thumb: thumb
  })), React.createElement("div", {
    "data-edition-photo-act": actName ? guess ? "guess" : "sure" : "none",
    style: {
      marginTop: 4,
      fontSize: 12,
      lineHeight: "16px",
      color: actName && !guess ? "var(--ink)" : "var(--text-2)",
      fontWeight: actName && !guess ? 600 : 400,
      overflowWrap: "anywhere"
    }
  }, actName ? guess ? `Maybe ${actName}` : actName : "No act matched"));
}
function _HistYourPhotos({
  editionId,
  artistName
}) {
  var moments = React.useMemo(() => _histEditionMoments(editionId), [editionId]);
  if (!moments.length) return null;
  return React.createElement("section", {
    "data-edition-your-photos": true,
    "aria-label": "Your photos",
    style: {
      display: "grid",
      gap: 6
    }
  }, React.createElement("h2", {
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: "18px",
      fontWeight: 600,
      color: "var(--ink)"
    }
  }, "Your photos · ", moments.length), React.createElement("ul", {
    style: {
      listStyle: "none",
      margin: 0,
      padding: "0 0 4px",
      display: "flex",
      gap: 8,
      overflowX: "auto"
    }
  }, moments.map(m => {
    var name = m.artistId ? artistName(m.artistId) : null;
    var guess = !!name && (m.tagAmbiguous || m.tagSuggested);
    return React.createElement(_HistPhotoTile, {
      key: m.id,
      moment: m,
      actName: name,
      guess: guess
    });
  })));
}
function HistoricalEditionView({
  state,
  setState
}) {
  var [idx, retryIdx] = useHistorical("index.json");
  var meta = idx.status === "ready" ? _histListedEditions(idx.data).find(e => e.id === state.pastEdition) : null;
  var back = () => _histBack(state, setState);
  if (idx.status !== "ready") return React.createElement(ScreenFrame, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    onBack: back
  }), React.createElement(_HistStatus, {
    res: idx,
    retry: retryIdx,
    what: "past festivals"
  }));
  if (!meta) return React.createElement(_HistCalendarYear, {
    id: state.pastEdition,
    back: back
  });
  var listed = _histListedEditions(idx.data);
  var cap = state.pastBefore;
  var years = listed.filter(e => e.festivalId === meta.festivalId && (e.id === meta.id || !cap || e.year < cap)).sort((a, b) => b.year - a.year);
  var go = id => {
    if (window._navReplaceNext) window._navReplaceNext();
    setState(s => ({
      ...s,
      pastEdition: id
    }));
  };
  return React.createElement(_HistEdition, {
    key: meta.id,
    meta: meta,
    back: back,
    years: years,
    go: go,
    archiveSize: listed.length,
    cap: cap
  });
}
function _HistCalendarYear({
  id,
  back
}) {
  var [cal, retry] = useHistorical("scan-calendar.json");
  var entry = cal.status === "ready" ? (cal.data && cal.data.editions || []).find(e => e.id === id) : null;
  if (cal.status !== "ready") return React.createElement(ScreenFrame, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    onBack: back
  }), React.createElement(_HistStatus, {
    res: cal,
    retry: retry,
    what: "past festivals"
  }));
  if (!entry) return React.createElement(ScreenFrame, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    onBack: back
  }), React.createElement("p", {
    style: {
      margin: "24px 20px",
      color: "var(--text-2)"
    }
  }, "That edition isn't in the library."));
  var hasPhotos = _histMomentEditionIds().has(entry.id);
  return React.createElement(ScreenFrame, null, React.createElement(_HistHeader, {
    title: entry.festivalName,
    sub: String(entry.year),
    onBack: back
  }), React.createElement(ScrollBody, {
    style: {
      padding: "8px 20px 94px"
    }
  }, React.createElement("div", {
    "data-calendar-year": entry.id,
    style: {
      display: "grid",
      gap: 8
    }
  }, React.createElement("p", {
    "data-edition-status": true,
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, React.createElement("span", {
    style: {
      fontWeight: 600,
      color: "var(--ink)"
    }
  }, "Past edition"), " · ", _histDateRange(entry.days), entry.venue ? ` · ${entry.venue}` : ""), React.createElement(_HistYourPhotos, {
    editionId: entry.id,
    artistName: () => null
  }), !hasPhotos && React.createElement("p", {
    style: {
      margin: 0,
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "No photos from this year yet. Scan past festivals in Memories to look for them."), React.createElement("p", {
    "data-calendar-year-note": true,
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      maxWidth: "60ch"
    }
  }, "This year's lineup isn't in Plursky yet. Your photos stay filed under ", entry.name, " and will sit beside its lineup once it's added."))));
}
var _histKeys = a => a && a.performers && a.performers.length ? a.performers : a && a.key ? [a.key] : [];
function _histReach(hist, a) {
  if (!hist || !a) return {
    n: 0,
    years: null
  };
  var keys = _histKeys(a);
  var n = Math.max(0, ...keys.map(k => hist.artists[k] && hist.artists[k].n || 0));
  var years = keys.length === 1 && hist.artists[keys[0]] ? hist.artists[keys[0]].y : null;
  var heads = keys.length === 1 && hist.artists[keys[0]] ? hist.artists[keys[0]].hy || [] : [];
  return {
    n,
    years,
    heads
  };
}
function _histAlsoLine(years, year) {
  var other = (years || []).filter(y => y !== year);
  if (!other.length) return null;
  if (other.length <= 4) return `Also here ${[...other].sort((a, b) => a - b).join(" · ")}`;
  return `Also here ${other.length} other years · ${Math.min(...other)}–${Math.max(...other)}`;
}
function _histClosers(edition) {
  var out = new Map();
  if (!edition || !edition.sets) return out;
  var at = t => /^\d{1,2}:\d{2}/.test(t || "") ? _histMinutes(t, edition.rolloverHour) : null;
  var rows = [];
  for (var s of edition.sets) {
    var st = at(s.start);
    if (st == null) continue;
    var en = s.end ? at(s.end) : null;
    if (en != null && en <= st) en += 1440;
    rows.push({
      s,
      st,
      en
    });
  }
  var lastOn = new Map(),
    lastDay = new Map(),
    lens = new Map();
  for (var {
    s: _s2,
    st: _st,
    en: _en
  } of rows) {
    var k = `${_s2.day}|${_s2.stageId}`;
    lastOn.set(k, Math.max(lastOn.has(k) ? lastOn.get(k) : -Infinity, _st));
    lastDay.set(_s2.day, Math.max(lastDay.has(_s2.day) ? lastDay.get(_s2.day) : -Infinity, _st));
    if (_en != null) {
      if (!lens.has(_s2.stageId)) lens.set(_s2.stageId, []);
      lens.get(_s2.stageId).push(_en - _st);
    }
  }
  var median = xs => {
    var v = [...xs].sort((a, b) => a - b),
      i = v.length >> 1;
    return v.length % 2 ? v[i] : (v[i - 1] + v[i]) / 2;
  };
  var byStageDay = new Map(),
    gaps = new Map();
  for (var r of rows) {
    var _k = `${r.s.day}|${r.s.stageId}`;
    if (!byStageDay.has(_k)) byStageDay.set(_k, []);
    byStageDay.get(_k).push(r);
  }
  for (var list of byStageDay.values()) {
    list.sort((a, b) => a.st - b.st);
    for (var i = 1; i < list.length; i++) {
      if (list[i - 1].en == null) continue;
      var id = list[i].s.stageId;
      if (!gaps.has(id)) gaps.set(id, []);
      gaps.get(id).push(list[i].st - list[i - 1].en);
    }
  }
  var slots = [],
    headLens = new Map();
  for (var {
    s: _s3,
    st: _st2,
    en: _en2
  } of rows) {
    if (_st2 !== lastOn.get(`${_s3.day}|${_s3.stageId}`) || _st2 < lastDay.get(_s3.day) - 120) continue;
    var usual = lens.has(_s3.stageId) ? median(lens.get(_s3.stageId)) : 0;
    var changeover = gaps.has(_s3.stageId) ? median(gaps.get(_s3.stageId)) : 0;
    var len = _en2 != null ? _en2 - _st2 : 90;
    var head = _st2 < 1440 && usual > 0 && changeover >= 10 && len / usual >= 1.35;
    if (head) {
      if (!headLens.has(_s3.stageId)) headLens.set(_s3.stageId, []);
      headLens.get(_s3.stageId).push(len);
    }
    slots.push({
      s: _s3,
      head,
      changeover
    });
  }
  var nights = lastDay.size;
  var size = (id, changeover) => {
    var ls = headLens.get(id) || [];
    if (ls.length * 2 < nights) return 0;
    return Math.min(9999, Math.round(ls.reduce((x, y) => x + y, 0) / ls.length)) * 100 + Math.min(99, Math.round(changeover));
  };
  for (var {
    s: _s4,
    head: slot,
    changeover: _changeover
  } of slots) {
    var stage = slot ? size(_s4.stageId, _changeover) : 0,
      _head = stage > 0;
    var was = out.get(_s4.artistId) || {
      head: false,
      stage: 0
    };
    out.set(_s4.artistId, {
      head: _head || was.head,
      stage: Math.max(was.stage, stage)
    });
  }
  return out;
}
var _HIST_NOT_ACTS = /^(?:(?:special |surprise )?guests?|surprise(?: set| guest| takeovers?)?|tba|tbd|opening|closing|surprise (?:tba|sunset|b2b2b)|surprise(?: guest)? \(.*\)|silent disco|special guest b2b special guest|donavan'?s yard|psychedelic friendship bingo|summerfest opening ceremonies|mke live groove(?::.*)?|the closing ritual|school of rock(?: .*)?|(?:the performer )?plug in (?:performer )?showcase)$/i;
var _histNotAct = name => _HIST_NOT_ACTS.test(String(name || "").trim());
var _HIST_NEAR = 2;
var _histHeadsNear = (years, year) => (years || []).filter(y => Math.abs(y - year) <= _HIST_NEAR).length;
function _histBill(edition, hist, lineupOnly, year) {
  if (!edition || !hist) return null;
  var closers = _histClosers(edition);
  var ranked = edition.artists.filter(a => _histKeys(a).length === 1 && !_histNotAct(a.name)).map(a => {
    var r = _histReach(hist, a),
      c = closers.get(a.id);
    return {
      a,
      head: c && c.head ? 1 : 0,
      stage: c ? c.stage : 0,
      h: lineupOnly ? _histHeadsNear(r.heads, year) : 0,
      n: r.n,
      here: (r.years || []).length
    };
  }).filter(x => x.n > 0).sort((x, y) => y.head - x.head || y.stage - x.stage || y.h - x.h || y.n - x.n || y.here - x.here || x.a.name.localeCompare(y.a.name));
  if (!ranked.length) return null;
  var top = ranked.slice(0, 21);
  var most = ranked.reduce((m, x) => x.here > (m ? m.here : 0) ? x : m, null);
  return {
    xl: top.slice(0, 3),
    l: top.slice(3, 9),
    m: top.slice(9, 21),
    more: edition.artists.length - top.length,
    most,
    byNight: ranked.some(x => x.head),
    byHeads: ranked.some(x => x.h > 0)
  };
}
function _HistPhoto({
  series,
  year
}) {
  var pic = React.useMemo(() => typeof festivalPhotoFor === "function" ? festivalPhotoFor(series, year) : null, [series, year]);
  var [failed, setFailed] = React.useState(false);
  if (!pic || failed) return null;
  return React.createElement("span", {
    className: "hist-pic",
    "aria-hidden": "true"
  }, React.createElement("img", {
    src: pic.src,
    alt: "",
    loading: "lazy",
    decoding: "async",
    onError: () => setFailed(true)
  }));
}
function _HistCover({
  meta,
  edition,
  hist,
  years,
  go,
  archiveSize
}) {
  var lineupOnly = meta.completeness === "lineup_only";
  var order = [...years].sort((a, b) => a.year - b.year);
  var no = order.findIndex(e => e.id === meta.id) + 1;
  var range = _histDateRange(meta.days);
  var stats = [meta.days.length > 1 && [meta.days.length, "Days"], meta.counts.stages > 0 && [meta.counts.stages, meta.counts.stages === 1 ? "Stage" : "Stages"], lineupOnly || !meta.counts.sets ? [meta.counts.artists, "Acts"] : [meta.counts.sets, "Sets"]].filter(Boolean);
  var bill = _histBill(edition, hist, lineupOnly, meta.year);
  var name = a => a.name;
  var barcode = typeof npBarcode === "function" ? npBarcode(meta.id) : undefined;
  var pic = festivalPhotoFor(meta.festivalId, meta.year);
  var [picFailed, setPicFailed] = React.useState(false);
  var shown = pic && !picFailed ? pic : null;
  return React.createElement("div", {
    className: "np-poster hist-cover",
    "data-edition-cover": meta.id
  }, React.createElement("div", {
    className: shown ? "hist-hero media-scope" : undefined
  }, shown && React.createElement("img", {
    className: "hist-hero-img",
    src: shown.src,
    alt: "",
    decoding: "async",
    onError: () => setPicFailed(true)
  }), React.createElement("div", {
    className: "np-meta"
  }, React.createElement("div", null, React.createElement("div", {
    className: "np-mono"
  }, "Plursky archive"), no > 0 && React.createElement("div", {
    className: "np-mono",
    style: {
      marginTop: 2
    }
  }, "No. ", String(no).padStart(2, "0"), " of ", String(order.length).padStart(2, "0"))), React.createElement("div", {
    className: "np-stamp",
    "data-edition-stamp": true,
    "aria-label": lineupOnly ? "Lineup" : "Set times"
  }, lineupOnly ? "Lineup" : React.createElement(React.Fragment, null, "Set", React.createElement("br", null), "times"))), React.createElement("div", {
    className: "hist-titlebox"
  }, React.createElement("div", {
    className: "hist-year",
    "aria-hidden": "true"
  }, meta.year), React.createElement("h1", {
    className: "hist-fname"
  }, meta.festivalName, React.createElement("span", {
    className: "hist-sr"
  }, " ", meta.year)), range && React.createElement("div", {
    className: "np-mono-m hist-dates"
  }, range), shown && React.createElement("div", {
    className: "hist-hero-note",
    "data-cover-photo-year": shown.year || ""
  }, shown.year === meta.year ? `Photo from ${meta.year}` : shown.year ? `Photo from ${shown.year}` : "Festival photo, year not given"))), React.createElement("dl", {
    className: "hist-stats",
    "data-edition-stats": true
  }, stats.map(([v, l]) => React.createElement("div", {
    key: l
  }, React.createElement("dt", {
    className: "np-mono"
  }, l), React.createElement("dd", null, v.toLocaleString("en-US"))))), bill && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "np-cut"
  }, React.createElement("b", null, "The bill"), React.createElement("span", null, meta.counts.artists.toLocaleString("en-US"), " acts")), React.createElement("div", {
    className: "hist-bill",
    "data-edition-bill": true
  }, bill.xl.length > 0 && React.createElement("p", {
    className: "hist-bill-xl"
  }, bill.xl.map(x => React.createElement("span", {
    key: x.a.id
  }, name(x.a)))), bill.l.length > 0 && React.createElement("p", {
    className: "hist-bill-l"
  }, bill.l.map((x, i) => React.createElement(React.Fragment, {
    key: x.a.id
  }, i > 0 && React.createElement("i", {
    "aria-hidden": "true"
  }, " / "), React.createElement("span", null, name(x.a))))), bill.m.length > 0 && React.createElement("p", {
    className: "hist-bill-m"
  }, bill.m.map((x, i) => React.createElement(React.Fragment, {
    key: x.a.id
  }, i > 0 && React.createElement("i", {
    "aria-hidden": "true"
  }, " · "), React.createElement("span", null, name(x.a))))), bill.more > 0 && React.createElement("p", {
    className: "np-mono hist-bill-more"
  }, "+ ", bill.more.toLocaleString("en-US"), " more below"), React.createElement("p", {
    className: "hist-bill-note"
  }, bill.byNight ? "The acts that closed each night on the biggest stages lead. The rest are sized" : bill.byHeads ? "Acts that headlined festivals in Plursky within two years of this one lead. The rest are sized" : "Sized", " by how many of the ", archiveSize.toLocaleString("en-US"), " festival years in Plursky list each act."), bill.most && bill.most.here >= 3 && years.length >= 3 && React.createElement("p", {
    className: "hist-bill-most",
    "data-edition-most": true
  }, React.createElement("span", {
    className: "np-mono"
  }, "Most years here"), React.createElement("b", null, bill.most.a.name), " ", React.createElement("span", null, bill.most.here, " of the ", years.length, " years in Plursky")))), years.length > 1 && React.createElement("div", {
    className: "hist-years",
    "data-edition-years": true
  }, React.createElement("div", {
    className: "np-mono"
  }, React.createElement("span", {
    id: `hist-years-${meta.id}`
  }, meta.festivalName, " in Plursky"), React.createElement("span", {
    "aria-hidden": "true"
  }, " · ■ set times")), React.createElement("div", {
    className: "hist-yrow",
    role: "group",
    "aria-labelledby": `hist-years-${meta.id}`
  }, years.map(e => {
    var label = `${e.year}, ${e.completeness === "lineup_only" ? "lineup" : "set times"}`;
    return e.id === meta.id ? React.createElement("span", {
      key: e.id,
      className: "hist-y",
      "aria-current": "page",
      "aria-label": label
    }, e.completeness !== "lineup_only" && React.createElement("i", {
      "aria-hidden": "true"
    }, "■"), e.year) : React.createElement("button", {
      key: e.id,
      type: "button",
      className: "hist-y",
      "aria-label": label,
      onClick: () => go(e.id)
    }, e.completeness !== "lineup_only" && React.createElement("i", {
      "aria-hidden": "true"
    }, "■"), e.year);
  }))), React.createElement("div", {
    className: "np-foot hist-foot"
  }, React.createElement("div", {
    className: "np-barcode",
    "aria-hidden": "true",
    style: barcode ? {
      background: barcode
    } : undefined
  }), React.createElement("div", {
    className: "np-mono"
  }, meta.id.toUpperCase())));
}
var _HIST_UPS = 3;
function _histUps(edition, rows) {
  if (!edition || !rows) return [];
  return rows.map(([key, stage, start, pos, of, fest2, stage2, start2]) => ({
    key,
    stage,
    start,
    pos,
    of,
    fest2,
    stage2,
    start2,
    act: edition.artists.find(a => {
      var k = _histKeys(a);
      return k.length === 1 && k[0] === key;
    })
  })).filter(u => u.act);
}
function _HistUps({
  ups
}) {
  var [all, setAll] = React.useState(false);
  var nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  if (!ups.length) return null;
  var shown = all || ups.length <= _HIST_UPS + 1 ? ups : ups.slice(0, _HIST_UPS);
  return React.createElement("section", {
    className: "hist-ups",
    "data-blew-up": true,
    "aria-labelledby": "hist-ups-h"
  }, React.createElement("h2", {
    id: "hist-ups-h"
  }, "Before they blew up"), React.createElement("p", null, "Small slots this year, then the last set on a big stage."), React.createElement("ul", null, shown.map(u => React.createElement("li", {
    key: u.key
  }, React.createElement("b", null, u.act.name), React.createElement("span", null, React.createElement("i", null, fmt12(u.start)), u.pos === 1 ? "First set" : `${nth(u.pos)} of ${u.of} sets`, " on ", u.stage), React.createElement("span", {
    className: "is-later"
  }, React.createElement("i", null, fmt12(u.start2)), "Last set on ", u.stage2, ", ", u.fest2)))), shown.length < ups.length && React.createElement("button", {
    type: "button",
    onClick: () => setAll(true)
  }, "Show all ", ups.length));
}
function _HistEdition({
  meta,
  back,
  years = [],
  go = () => {},
  archiveSize = 0,
  cap = null
}) {
  var [res, retry] = useHistorical(`editions/${meta.id}.json`);
  var [histRes] = useHistorical(/^[a-z0-9-]+$/.test(meta.festivalId || "") ? `history/${meta.festivalId}.json` : null);
  var rawHist = histRes.status === "ready" && histRes.data && histRes.data.artists ? histRes.data : null;
  var hist = React.useMemo(() => {
    if (!rawHist || !cap) return rawHist;
    var artists = {};
    for (var [k, v] of Object.entries(rawHist.artists)) artists[k] = {
      ...v,
      y: v.y.filter(y => y < cap || y === meta.year)
    };
    return {
      ...rawHist,
      artists
    };
  }, [rawHist, cap, meta.year]);
  var [day, setDay] = React.useState(meta.days[0]?.day);
  var toolbar = React.useRef(null),
    pin = React.useRef(null);
  var [q, setQ] = React.useState("");
  var [about, setAbout] = React.useState(false);
  var scroller = React.useRef(null);
  var e = res.status === "ready" ? res.data : null;
  var [climbRes] = useHistorical(cap ? null : "climbs.json");
  var ups = React.useMemo(() => _histUps(e, climbRes.status === "ready" && climbRes.data ? climbRes.data[meta.id] : null), [e, climbRes, meta.id]);
  var lineupOnly = meta.completeness === "lineup_only";
  var lineupDays = lineupOnly && !!e && e.artists.some(a => (a.appearances || []).some(x => x.day));
  var frozen = `${meta.unofficialSource || meta.liveSource ? "" : "Official "}${meta.year} ${lineupOnly ? "lineup" : "schedule"}${meta.completeness === "selected_stages" ? " · some stages" : ""}`;
  var view = React.useMemo(() => {
    if (!e) return null;
    var artist = Object.fromEntries(e.artists.map(a => [a.id, a]));
    var stage = Object.fromEntries(e.stages.map(s => [s.id, s]));
    var at = s => s.start ?? s.billStart ?? null;
    var byTime = (a, b) => at(a) == null || at(b) == null ? (at(a) == null) - (at(b) == null) : _histMinutes(at(a), e.rolloverHour) - _histMinutes(at(b), e.rolloverHour);
    return {
      artist,
      stage,
      byTime
    };
  }, [e]);
  var infoBtn = React.createElement("button", {
    onClick: () => setAbout(true),
    "aria-label": "About this schedule",
    style: fieldIconBtn
  }, React.createElement("svg", {
    width: "20",
    height: "20",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, React.createElement("circle", {
    cx: "12",
    cy: "12",
    r: "9"
  }), React.createElement("path", {
    d: "M12 11 V16.5 M12 7.6 V7.5"
  })));
  var query = q.trim();
  var time = s => s.billStart ? `Bill from ${fmt12(s.billStart)}` : s.start == null ? "Time not confirmed" : s.end ? `${fmt12(s.start)} – ${fmt12(s.end)}` : fmt12(s.start);
  var notes = (e?.notes || []).filter(n => !n.days || query || n.days.includes(day));
  var missing = e?.coverage?.missing || [];
  if (missing.length) notes.unshift({
    text: `Not every stage is here yet. The official schedule also listed ${_histMissingList(missing)}, whose set times are not in this edition.`
  });
  if (e?.partial) notes.unshift(e.partial);
  if (e?.sets?.some(s => s.billStart && (query || s.day === day))) notes.push({
    text: "\u201CBill from\u201D is the start of a bill several acts shared. The source gives no time for each act."
  });
  var noteBlock = notes.length > 0 && React.createElement("div", {
    "data-edition-notes": true,
    style: {
      margin: "8px 0 4px",
      display: "grid",
      gap: 6
    }
  }, notes.map((n, i) => React.createElement("p", {
    key: i,
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, n.text, n.report && React.createElement(React.Fragment, null, " ", React.createElement("a", {
    href: n.report,
    target: "_blank",
    rel: "noopener noreferrer",
    style: {
      color: "var(--ink)"
    }
  }, n.report.split("/")[2].replace(/^www\./, ""))))));
  var also = a => {
    var line = hist && _histAlsoLine(_histReach(hist, a).years, meta.year);
    return line ? React.createElement("div", {
      "data-also-here": true,
      className: "np-mono hist-also"
    }, line) : null;
  };
  var setRow = (s, sub) => React.createElement("li", {
    key: s.id,
    style: {
      display: "flex",
      gap: 12,
      padding: "10px 0",
      borderBottom: "1px solid var(--line)",
      alignItems: "baseline"
    }
  }, React.createElement("div", {
    style: {
      width: 140,
      flexShrink: 0,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap"
    }
  }, time(s), s.openEnd && React.createElement("div", {
    style: {
      fontSize: 11,
      color: "var(--text-3)"
    }
  }, "no end time printed")), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 16,
      lineHeight: "21px",
      fontWeight: 600,
      overflowWrap: "anywhere"
    }
  }, s.billing || view.artist[s.artistId]?.name), sub && React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, sub), ups.some(u => u.act.id === s.artistId && u.start === s.start && u.stage === view?.stage[s.stageId]?.name) && React.createElement("div", {
    "data-blew-tag": true,
    className: "hist-up"
  }, "Before they blew up"), also(view.artist[s.artistId])));
  var body = null;
  var place = a => (a.appearances || []).map(x => [x.day && _histDayParts(meta.days.find(d => d.day === x.day) || {}).name, view.stage[x.stageId]?.name].filter(Boolean).join(" · ")).filter(Boolean).join("; ");
  var nameRow = (a, sub) => React.createElement("li", {
    key: a.id,
    style: {
      padding: "10px 0",
      borderBottom: "1px solid var(--line)"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 16,
      lineHeight: "21px",
      fontWeight: 600,
      overflowWrap: "anywhere"
    }
  }, a.name), sub && React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, sub), also(a));
  var byName = (a, b) => a.name.localeCompare(b.name);
  if (e && lineupOnly) {
    var printedDays = e.artists.some(a => (a.appearances || []).some(x => x.day));
    var note = e.provenance?.unofficial ? `${e.provenance.source?.scope === "partial" ? "This is only part of the lineup." : "This year has a lineup only."} Set times are not shown.` : `Set times not verified for this edition: no official set times survive${printedDays ? `. Days${e.stages.length ? " and stages" : ""} are as the official lineup printed them.` : ", so only the lineup is shown."}`;
    var list;
    if (query || day === "all" || !printedDays) {
      var hits = e.artists.filter(a => !query || billedNameMatches(a.name, query)).sort(byName);
      list = React.createElement(React.Fragment, null, React.createElement("ul", {
        "aria-label": "Lineup",
        style: {
          listStyle: "none",
          margin: 0,
          padding: 0
        }
      }, hits.map(a => nameRow(a, place(a)))), !hits.length && React.createElement("p", {
        style: {
          color: "var(--text-2)"
        }
      }, "No artist matches “", q.trim(), "”."));
    } else {
      var onDay = e.artists.filter(a => (a.appearances || []).some(x => x.day === day));
      var _groups = e.stages.length ? [...e.stages.map(st => ({
        id: st.id,
        name: st.name,
        acts: onDay.filter(a => a.appearances.some(x => x.day === day && x.stageId === st.id))
      })), {
        id: "none",
        name: "Stage not printed",
        acts: onDay.filter(a => a.appearances.some(x => x.day === day && !x.stageId))
      }] : [{
        id: "all",
        name: null,
        acts: onDay
      }];
      list = _groups.filter(g => g.acts.length).map(g => React.createElement("section", {
        key: g.id,
        "data-stage": g.id,
        style: {
          marginTop: g.name ? 20 : 0
        }
      }, g.name && React.createElement("h2", {
        style: {
          margin: "0 0 2px",
          fontSize: 20,
          lineHeight: "25px",
          fontWeight: 700,
          overflowWrap: "anywhere"
        }
      }, g.name), React.createElement("ul", {
        "aria-label": g.name || "Lineup",
        style: {
          listStyle: "none",
          margin: 0,
          padding: 0
        }
      }, g.acts.sort(byName).map(a => nameRow(a)))));
    }
    body = React.createElement(React.Fragment, null, React.createElement("p", {
      style: {
        margin: "4px 0 12px",
        fontSize: 14,
        color: "var(--text-2)"
      }
    }, note), list);
  } else if (e && query) {
    var _hits = e.sets.filter(s => billedNameMatches(s.billing || view.artist[s.artistId]?.name, query));
    body = React.createElement(React.Fragment, null, meta.days.map(d => {
      var rows = _hits.filter(s => s.day === d.day).sort(view.byTime);
      if (!rows.length) return null;
      return React.createElement("section", {
        key: d.day,
        style: {
          marginTop: 12
        }
      }, React.createElement("h2", {
        style: {
          margin: 0,
          fontSize: 13,
          fontWeight: 600,
          color: "var(--text-2)"
        }
      }, d.label, " · ", _histDate(d.date, {
        month: "short",
        day: "numeric"
      })), React.createElement("ul", {
        style: {
          listStyle: "none",
          margin: 0,
          padding: 0
        }
      }, rows.map(s => setRow(s, view.stage[s.stageId]?.name))));
    }), !_hits.length && React.createElement("p", {
      style: {
        color: "var(--text-2)"
      }
    }, "No set matches “", q.trim(), "”."));
  } else if (e) {
    var daySets = e.sets.filter(s => s.day === day);
    var stages = e.stages.filter(st => daySets.some(s => s.stageId === st.id));
    var jump = id => {
      var el = scroller.current?.querySelector(`[data-stage="${CSS.escape(id)}"]`);
      if (el && scroller.current) scroller.current.scrollTo({
        top: el.offsetTop - (toolbar.current?.offsetHeight || 0) - 8,
        behavior: "smooth"
      });
    };
    body = React.createElement(React.Fragment, null, React.createElement("nav", {
      "aria-label": "Stages",
      style: {
        display: "flex",
        flexWrap: "wrap",
        gap: 8,
        margin: "4px 0 8px"
      }
    }, stages.map(st => React.createElement("button", {
      key: st.id,
      onClick: () => jump(st.id),
      style: {
        minHeight: 32,
        padding: "0 10px",
        borderRadius: 8,
        border: "1px solid var(--line)",
        background: "var(--paper-2)",
        color: "var(--text-2)",
        fontFamily: "inherit",
        fontSize: 12,
        fontWeight: 600,
        cursor: "pointer"
      }
    }, st.name))), stages.map(st => React.createElement("section", {
      key: st.id,
      "data-stage": st.id,
      style: {
        marginTop: 20
      }
    }, React.createElement("h2", {
      style: {
        margin: "0 0 2px",
        fontSize: 20,
        lineHeight: "25px",
        fontWeight: 700,
        overflowWrap: "anywhere"
      }
    }, st.name), React.createElement("ul", {
      style: {
        listStyle: "none",
        margin: 0,
        padding: 0
      }
    }, daySets.filter(s => s.stageId === st.id).sort(view.byTime).map(s => setRow(s))))));
  }
  var groups = [];
  meta.days.forEach(d => {
    var p = _histDayParts(d);
    var g = groups.find(x => x.name === p.group);
    if (!g) {
      g = {
        name: p.group,
        days: []
      };
      groups.push(g);
    }
    g.days.push({
      ...d,
      short: p.name
    });
  });
  var toTools = () => {
    var sc = scroller.current,
      at = pin.current;
    if (sc && at && sc.scrollTop > at.offsetTop) sc.scrollTo({
      top: at.offsetTop
    });
  };
  return React.createElement(ScreenFrame, null, React.createElement("div", {
    className: "np hist-page",
    "data-past-edition": meta.id
  }, React.createElement("div", {
    className: "hist-bar"
  }, React.createElement("button", {
    onClick: back,
    "aria-label": "Back",
    style: fieldIconBtn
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
  }))), React.createElement("div", {
    className: "np-mono hist-bar-sub"
  }, frozen), infoBtn), React.createElement(ScrollBody, {
    ref: scroller,
    style: {
      position: "relative",
      padding: "0 0 94px"
    }
  }, React.createElement("div", {
    className: "hist-sheet"
  }, React.createElement(_HistCover, {
    meta: meta,
    edition: e,
    hist: hist,
    years: years,
    go: go,
    archiveSize: archiveSize
  }), React.createElement("div", {
    style: {
      padding: "14px 20px 0",
      display: "grid",
      gap: 8
    }
  }, React.createElement("p", {
    "data-edition-status": true,
    style: {
      margin: 0,
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, React.createElement("span", {
    style: {
      fontWeight: 600,
      color: "var(--ink)"
    }
  }, "Past edition"), " · ", _histDateRange(meta.days)), React.createElement(_HistYourPhotos, {
    editionId: meta.id,
    artistName: id => view?.artist[id]?.name || null
  })), React.createElement(_HistUps, {
    key: meta.id,
    ups: ups
  }), React.createElement("div", {
    ref: pin,
    "aria-hidden": "true"
  }), React.createElement("div", {
    ref: toolbar,
    className: "hist-tools"
  }, (!lineupOnly || lineupDays) && !query && groups.map(g => React.createElement("div", {
    key: g.name || "days",
    role: "group",
    "aria-label": g.name || "Days",
    style: {
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 6
    }
  }, g.name && React.createElement("span", {
    style: {
      width: 84,
      font: "600 13px/1.3 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, g.name), g.days.map(d => React.createElement(_HistChip, {
    key: d.day,
    on: d.day === day,
    label: `${d.label}, ${_histDate(d.date, {
      month: "long",
      day: "numeric"
    })}`,
    onClick: () => {
      setDay(d.day);
      toTools();
    }
  }, d.short.slice(0, 3), " ", +d.date.slice(8))), lineupOnly && React.createElement(_HistChip, {
    on: day === "all",
    label: "The whole lineup",
    onClick: () => {
      setDay("all");
      toTools();
    }
  }, "All"))), React.createElement("input", {
    type: "search",
    value: q,
    onChange: ev => setQ(ev.target.value),
    placeholder: lineupOnly ? "Search the lineup" : "Search every day",
    "aria-label": "Search artists",
    style: {
      width: "100%",
      boxSizing: "border-box",
      minHeight: 40,
      padding: "0 12px",
      borderRadius: 4,
      border: "1px solid var(--line-2)",
      background: "var(--paper-2)",
      color: "var(--ink)",
      fontFamily: "inherit",
      fontSize: 16
    }
  })), React.createElement("div", {
    style: {
      padding: "8px 20px 0"
    }
  }, res.status !== "ready" ? React.createElement(_HistStatus, {
    res: res,
    retry: retry,
    what: meta.name
  }) : React.createElement(React.Fragment, null, noteBlock, body)), React.createElement(PhotoCreditLink, {
    style: {
      paddingTop: 20
    }
  }))), about && e && React.createElement(_HistProvenance, {
    edition: e,
    onClose: () => setAbout(false)
  })));
}