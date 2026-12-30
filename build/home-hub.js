var _BEEN_FESTIVALS_KEY = "plursky_been_festivals_v1";
var _homeSeries = id => String(id || "").replace(/-\d{4}$/, "");
var _homeYear = id => +(/-(\d{4})$/.exec(String(id || "")) || [])[1] || null;
var _homeName = n => String(n || "").replace(/\s+(19|20)\d{2}$/, "");
function _homeRegistry() {
  return (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).filter(f => f && f.config && f.config.id);
}
function _homePhase(entry, now) {
  return typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
}
function readBeenFestivals() {
  try {
    var raw = JSON.parse(localStorage.getItem(_BEEN_FESTIVALS_KEY) || "null");
    var out = {};
    for (var [series, years] of Object.entries(raw && raw.years || {})) {
      if (!/^[a-z0-9-]+$/.test(series) || !Array.isArray(years)) continue;
      var ys = [...new Set(years.filter(y => Number.isInteger(y) && y > 1980 && y < 2100))].sort((a, b) => b - a);
      if (ys.length) out[series] = ys;
    }
    return out;
  } catch {
    return {};
  }
}
function setBeenYears(series, years) {
  var all = readBeenFestivals();
  if (years && years.length) all[series] = years;else delete all[series];
  try {
    localStorage.setItem(_BEEN_FESTIVALS_KEY, JSON.stringify({
      v: 1,
      years: all
    }));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent("plursky-saved-festivals-change"));
  } catch {}
  return readBeenFestivals();
}
function addBeenEditions(ids) {
  var all = readBeenFestivals();
  for (var id of ids || []) {
    var y = _homeYear(id),
      s = _homeSeries(id);
    if (y) all[s] = [...new Set([...(all[s] || []), y])];
  }
  for (var _s of Object.keys(all)) setBeenYears(_s, all[_s]);
}
function seedBeenFestivals() {
  try {
    if (localStorage.getItem(_BEEN_FESTIVALS_KEY) != null) return;
    var src = typeof _histCareerSource === "function" ? _histCareerSource() : null;
    var now = Date.now(),
      reg = _homeRegistry();
    var ids = [...new Set([...(src && src.moments || []).map(m => m.festivalId), ...Object.keys(src && src.attended || {})])];
    localStorage.setItem(_BEEN_FESTIVALS_KEY, JSON.stringify({
      v: 1,
      years: {}
    }));
    addBeenEditions(ids.filter(id => {
      var e = reg.find(f => f.config.id === id);
      return !e || _homePhase(e, now) === "ended";
    }));
  } catch {}
}
function _homeItem(entry, kind) {
  var c = entry.config;
  return {
    key: `id:${c.id}`,
    kind,
    id: c.id,
    entry,
    series: _homeSeries(c.id),
    year: _homeYear(c.id),
    years: [],
    name: _homeName(c.name)
  };
}
function _homeBeenName(series, index) {
  var e = index && index.editions && index.editions.find(x => x.festivalId === series);
  if (e) return e.festivalName;
  var r = _homeRegistry().find(f => _homeSeries(f.config.id) === series);
  return r ? _homeName(r.config.name) : series.split("-").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
}
function homeItems({
  savedIds,
  been,
  index,
  now
}) {
  var reg = _homeRegistry();
  var ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  var going = [],
    years = {};
  for (var [s, ys] of Object.entries(been || {})) years[s] = [...ys];
  for (var f of ordered) {
    if (!savedIds.includes(f.config.id)) continue;
    if (_homePhase(f, now) !== "ended") {
      going.push(_homeItem(f, "going"));
      continue;
    }
    var _s2 = _homeSeries(f.config.id),
      y = _homeYear(f.config.id);
    if (y && !(years[_s2] || []).includes(y)) years[_s2] = [...(years[_s2] || []), y].sort((a, b) => b - a);
  }
  var past = Object.entries(years).map(([series, ys]) => {
    var id = `${series}-${ys[0]}`;
    return {
      key: `been:${series}`,
      kind: "been",
      id,
      entry: reg.find(f => f.config.id === id) || null,
      series,
      year: ys[0],
      years: ys,
      name: _homeBeenName(series, index)
    };
  }).sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
  return [...going, ...past];
}
function homeDefaultPick({
  items,
  activeId,
  lastOpen = (null),
  now,
  plus
}) {
  var going = items.filter(i => i.kind === "going");
  var live = going.find(i => _homePhase(i.entry, now) === "live");
  if (live) return live;
  var mine = going.find(i => i.id === activeId);
  if (mine) return mine;
  if (going.length) return going[0];
  var reg = _homeRegistry();
  var ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  var last = lastOpen && (items.find(i => i.id === lastOpen) || ordered.find(f => f.config.id === lastOpen && ["live", "upcoming"].includes(_homePhase(f, now)) && landingCanEnter(f, now, plus)));
  if (last) return last.kind ? last : _homeItem(last, "peek");
  var planned = ordered.find(f => ["live", "upcoming"].includes(_homePhase(f, now)) && landingCanEnter(f, now, plus) && typeof _festivalPlanStatus === "function" && _festivalPlanStatus(f.config.id).saved > 0);
  if (planned) return _homeItem(planned, "peek");
  if (items.length) return items[0];
  var next = _landingCountdownTarget(ordered, [], now, plus);
  return next ? _homeItem(next.entry, "peek") : ordered[0] ? _homeItem(ordered[0], "peek") : null;
}
function homePickItem(key, ctx) {
  var items = ctx.items;
  if (key) {
    var hit = items.find(i => i.key === key);
    if (hit) return hit;
    var id = key.startsWith("id:") ? key.slice(3) : null;
    var been = id && items.find(i => i.kind === "been" && i.id === id);
    if (been) return been;
    var entry = id && _homeRegistry().find(f => f.config.id === id);
    if (entry) return _homeItem(entry, "peek");
  }
  return homeDefaultPick(ctx);
}
function _homeContext(index) {
  var now = Date.now();
  var cfg = typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG : null;
  var lastOpen = null;
  try {
    if (localStorage.getItem("active_festival_explicit") !== "0") lastOpen = localStorage.getItem("active_festival_id");
  } catch {}
  return {
    now,
    plus: !!window._isPlusSub?.(),
    activeId: cfg ? cfg.id : null,
    lastOpen,
    items: homeItems({
      savedIds: readSavedFestivals(),
      been: readBeenFestivals(),
      index: index || null,
      now
    })
  };
}
function homeBootTab() {
  try {
    var ctx = _homeContext(),
      it = homeDefaultPick(ctx);
    if (it && it.kind === "going" && it.id === ctx.activeId && _homePhase(it.entry, ctx.now) === "live") return "home";
  } catch {}
  return "landing";
}
function homeTabTarget() {
  var cfg = typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG : null;
  var entry = cfg && _homeRegistry().find(f => f.config.id === cfg.id);
  if (entry && _homePhase(entry, Date.now()) === "live") return {
    tab: "home"
  };
  return {
    tab: "landing",
    homePick: cfg ? `id:${cfg.id}` : null
  };
}
function homeOpen(item, tab, setState) {
  if (!item) return;
  var entry = item.entry,
    id = item.id;
  var activeId = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG ? FESTIVAL_CONFIG.id : null;
  if (entry && landingCanEnter(entry, Date.now(), !!window._isPlusSub?.()) && (id === activeId || festivalCanBeActive(entry))) {
    if (id === activeId) {
      setState(s => ({
        ...s,
        tab,
        artist: null,
        _navStack: []
      }));
      return;
    }
    try {
      sessionStorage.setItem("plursky_landing_entered", id);
    } catch {}
    setActiveFestivalAndReload(id, tab !== "home" ? {
      tab
    } : undefined);
    return;
  }
  if (entry && entry.previewOnly && !entry.available) {
    setState(s => ({
      ...s,
      plusOffer: true
    }));
    return;
  }
  if (item.kind === "been") {
    openPastEdition(id);
    return;
  }
  _histFetch("index.json").then(ix => {
    var last = pastEditionsOf(ix, id)[0];
    if (last) openPastEdition(last.id);else landingOpenFestivalPage(id);
  }).catch(() => landingOpenFestivalPage(id));
}
function homeOwnsMe(item) {
  return !!item && item.kind !== "peek" && !!item.entry && landingCanEnter(item.entry, Date.now(), !!window._isPlusSub?.()) && festivalCanBeActive(item.entry);
}
function _homePhotos(series, id, year) {
  var pic = typeof festivalPhotoFor === "function" ? festivalPhotoFor(series, year) : null,
    art = festivalArtFor(id);
  return [...festivalPhotos(id), pic && pic.src, art && art.card ? `./${art.card}` : null, "./night-fog.webp"].filter(Boolean);
}
function HomePhoto({
  item,
  eager
}) {
  var list = _homePhotos(item.series, item.id, item.year);
  var [n, setN] = React.useState(0);
  React.useEffect(() => {
    setN(0);
  }, [item.series, item.id]);
  return React.createElement("img", {
    src: list[Math.min(n, list.length - 1)],
    alt: "",
    loading: eager ? "eager" : "lazy",
    decoding: "async",
    onError: () => setN(x => Math.min(x + 1, list.length - 1))
  });
}
var _hhIcon = d => React.createElement("svg", {
  width: "22",
  height: "22",
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: "1.8",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": "true"
}, React.createElement("path", {
  d: d
}));
var _HH_ICONS = {
  plus: "M12 5v14 M5 12h14",
  check: "M5 12.5 10 17.5 19 7",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5 20.5 20.5",
  back: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  plan: "M12 3 L14.6 8.6 L20.5 9.3 L16.1 13.4 L17.3 19.3 L12 16.3 L6.7 19.3 L7.9 13.4 L3.5 9.3 L9.4 8.6 Z",
  crew: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c1-3.3 3.6-5 6.5-5s5.5 1.7 6.5 5 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 15.2c1.7.7 2.9 2.3 3.5 4.8",
  music: "M7 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M17 17.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M9.5 17V5l10-2v12",
  map: "M9 4 3 6.2v13.8l6-2.2 6 2.2 6-2.2V4l-6 2.2L9 4z M9 4v13.8 M15 6.2V20",
  photo: "M4 5.5h16v13H4z M4 15.5l4.5-4 3.5 3 2.5-2 5.5 4.5",
  sets: "M4 6h16 M4 12h11 M4 18h14",
  again: "M12 21a9 9 0 1 0-8.5-6 M3.5 15l-.6 3.6 M3.5 15l3.5.9 M12 7v5l3.5 2"
};
function HomeTile({
  item,
  sub,
  mark,
  on,
  onMark,
  onOpen = (null),
  eager = false,
  row = undefined
}) {
  var word = mark === "been" ? "I’ve been" : "I’m going";
  var text = React.createElement(React.Fragment, null, React.createElement("span", {
    className: "vx-media",
    "aria-hidden": "true"
  }, React.createElement(HomePhoto, {
    item: item,
    eager: eager
  })), React.createElement("span", {
    className: "vx-text"
  }, React.createElement("b", null, item.name), sub && React.createElement("span", null, sub)));
  var badge = (on || onOpen) && React.createElement("span", {
    className: "hh-badge",
    "aria-hidden": "true"
  }, _hhIcon(on ? _HH_ICONS.check : _HH_ICONS.plus));
  if (!onOpen) {
    return React.createElement("button", {
      type: "button",
      className: `vx-tile hh-tile hh-${mark}${on ? " on" : ""}`,
      "data-home-mark": item.key,
      "aria-pressed": on,
      "aria-label": `${item.name}${sub ? `, ${sub}` : ""}`,
      onClick: onMark
    }, text, badge);
  }
  return React.createElement("div", {
    className: `hh-cell hh-${mark}`,
    "data-landing-row": row
  }, React.createElement("button", {
    type: "button",
    className: `vx-tile hh-tile${on ? " on" : ""}`,
    "data-home-open": item.key,
    "aria-label": `${item.name}${sub ? `, ${sub}` : ""}`,
    onClick: onOpen
  }, text), React.createElement("button", {
    type: "button",
    className: `hh-mark${on ? " on" : ""}`,
    "data-home-mark": item.key,
    "aria-pressed": on,
    "aria-label": `${word}: ${item.name}`,
    onClick: onMark
  }, badge));
}
function _homeShortDates(entry) {
  var c = entry.config;
  return String(c.dates || "Dates soon").replace(/,?\s*20\d\d\b/g, "");
}
function _homePlace(entry) {
  var parts = (String(entry.config.location || "").split("·").pop() || "").split(",").map(s => s.trim()).filter(Boolean);
  return parts[0] || "";
}
function useHomeMarks() {
  var read = () => ({
    saved: readSavedFestivals(),
    been: readBeenFestivals()
  });
  var [marks, setMarks] = React.useState(read);
  React.useEffect(() => {
    var refresh = () => setMarks(read());
    var names = ["plursky-saved-festivals-change", "plursky-plus-change", "storage"];
    names.forEach(n => window.addEventListener(n, refresh));
    return () => names.forEach(n => window.removeEventListener(n, refresh));
  }, []);
  return marks;
}
function HomeRail({
  items,
  pick,
  onPick,
  onAdd
}) {
  var ref = React.useRef(null);
  React.useEffect(() => {
    var on = ref.current && ref.current.querySelector("[aria-current]");
    if (on) ref.current.scrollLeft = Math.max(0, on.offsetLeft - ref.current.clientWidth / 2 + on.offsetWidth / 2);
  }, [pick, items.length]);
  return React.createElement("nav", {
    className: "hh-rail",
    ref: ref,
    "aria-label": "Your festivals",
    "data-home-rail": items.length
  }, React.createElement("button", {
    type: "button",
    className: "hh-add",
    "data-home-add": true,
    onClick: onAdd
  }, React.createElement("span", {
    className: "hh-dot"
  }, _hhIcon(_HH_ICONS.plus)), React.createElement("b", null, items.length ? "Add" : "Add yours")), items.map(i => React.createElement("button", {
    type: "button",
    key: i.key,
    className: `hh-${i.kind}`,
    "data-home-item": i.key,
    "aria-current": i.key === pick ? "true" : undefined,
    "aria-label": `${i.name}, ${i.kind === "been" ? `been ${i.years.join(", ")}` : `going, ${_homeShortDates(i.entry)}`}`,
    onClick: () => onPick(i.key)
  }, React.createElement("span", {
    className: "hh-dot"
  }, React.createElement(HomePhoto, {
    item: i,
    eager: true
  })), React.createElement("b", null, i.entry && i.entry.config.shortName && i.name.length > 18 ? _homeName(i.entry.config.shortName) : i.name), React.createElement("span", null, i.kind === "been" ? `Been ${i.year}` : _homeShortDates(i.entry).split(/[&,]/)[0].trim()))));
}
function HomeRailLive({
  setState
}) {
  useHomeMarks();
  var [index] = useHistorical("index.json");
  var ctx = _homeContext(index.data);
  if (!ctx.items.length) return null;
  return React.createElement(HomeRail, {
    items: ctx.items,
    pick: `id:${ctx.activeId}`,
    onAdd: () => setState(s => ({
      ...s,
      tab: "find",
      artist: null
    })),
    onPick: key => {
      if (key !== `id:${ctx.activeId}`) setState(s => ({
        ...s,
        tab: "landing",
        artist: null,
        homePick: key
      }));
    }
  });
}
function HomeHub({
  state,
  setState
}) {
  React.useState(seedBeenFestivals);
  var marks = useHomeMarks();
  var [index] = useHistorical("index.json");
  var [, tick] = React.useState(0);
  React.useEffect(() => {
    var t = setInterval(() => tick(n => n + 1), 60000);
    return () => clearInterval(t);
  }, []);
  var ctx = _homeContext(index.data);
  var {
    now,
    plus,
    items
  } = ctx;
  var item = homePickItem(state.homePick, ctx);
  var bodyRef = React.useRef(null);
  var pick = key => {
    setState(s => ({
      ...s,
      homePick: key
    }));
    try {
      bodyRef.current.scrollTo({
        top: 0
      });
    } catch {}
  };
  var find = mode => setState(s => ({
    ...s,
    tab: "find",
    artist: null,
    findMode: mode
  }));
  var [orphans, setOrphans] = React.useState(_homeUnsettled);
  React.useEffect(() => {
    var on = () => setOrphans(_homeUnsettled());
    window.addEventListener("plursky-moments-change", on);
    return () => window.removeEventListener("plursky-moments-change", on);
  }, []);
  if (state.plusOffer && typeof PlusSheet === "function") {
    return React.createElement(PlusSheet, {
      feature: "early festival access",
      onClose: () => setState(s => ({
        ...s,
        plusOffer: false
      }))
    });
  }
  var reg = _homeRegistry();
  var ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  var ahead = ordered.filter(f => ["live", "upcoming"].includes(_homePhase(f, now)));
  var soon = ahead.filter(f => !marks.saved.includes(f.config.id) && (!item || f.config.id !== item.id)).slice(0, 4);
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement(ScrollBody, {
    ref: bodyRef,
    className: "hh",
    "data-home-hub": true,
    style: {
      padding: "calc(var(--top-pad, 0px) + 4px) 0 28px"
    }
  }, React.createElement("div", {
    className: "np-clock",
    "aria-hidden": "true"
  }), React.createElement("div", {
    className: "hh-sheet"
  }, React.createElement("header", {
    className: "hh-head"
  }, React.createElement("h1", null, React.createElement(PlurskyLogo, {
    height: 26
  })), React.createElement("button", {
    type: "button",
    className: "hh-ib",
    "aria-label": "Find a festival",
    "data-home-search": true,
    onClick: () => find("going")
  }, _hhIcon(_HH_ICONS.search))), React.createElement(HomeRail, {
    items: items,
    pick: item && item.key,
    onPick: pick,
    onAdd: () => find("going")
  }), React.createElement("div", {
    className: "hh-main"
  }, item && React.createElement(HomeHero, {
    item: item,
    now: now,
    plus: plus,
    setState: setState,
    find: find
  }), soon.length > 0 && React.createElement("section", {
    className: "hh-soon",
    "aria-labelledby": "hh-soon-h"
  }, React.createElement("div", {
    className: "hh-sect"
  }, React.createElement("h2", {
    id: "hh-soon-h"
  }, "Coming up"), React.createElement("button", {
    type: "button",
    className: "hh-link",
    "data-home-all": true,
    onClick: () => find("going")
  }, "See all ", ahead.length)), React.createElement("div", {
    className: "hh-grid"
  }, soon.map(f => {
    var it = _homeItem(f, "peek");
    return React.createElement(HomeTile, {
      key: it.key,
      item: it,
      sub: _homeShortDates(f),
      mark: "going",
      on: false,
      onMark: () => {
        saveFestival(it.id);
        pick(it.key);
      },
      onOpen: () => pick(it.key)
    });
  })))), orphans > 0 && React.createElement("button", {
    type: "button",
    className: "lp-review hh-review",
    onClick: () => _homeOpenUnsettled(setState)
  }, "⚑ ", orphans, " ", orphans === 1 ? "memory is" : "memories are", " not confirmed to a festival · Review"), React.createElement(GetTheAppCard, null), React.createElement("nav", {
    className: "hh-foot",
    "aria-label": "About Plursky"
  }, React.createElement("a", {
    href: "https://plursky.com/privacy",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Privacy"), React.createElement("a", {
    href: "https://plursky.com/terms",
    target: "_blank",
    rel: "noopener noreferrer"
  }, "Terms"), React.createElement("a", {
    href: "https://plursky.com/photo-credits.html",
    target: "_blank",
    rel: "noopener noreferrer",
    "data-photo-credits-link": true
  }, "Photo credits"), React.createElement("a", {
    href: "mailto:hello@plursky.com"
  }, "Contact")))));
}
function _homeUnsettled() {
  try {
    var u = unattributedMoments(_readMoments());
    return (typeof _dedupeByMedia === "function" ? _dedupeByMedia(u) : u).length;
  } catch {
    return 0;
  }
}
function _homeOpenUnsettled(setState) {
  var activeId = FESTIVAL_CONFIG.id,
    tally = new Map();
  for (var m of unattributedMoments(_readMoments())) {
    var id = m.festivalId || activeId;
    tally.set(id, (tally.get(id) || 0) + 1);
  }
  var target = [...tally].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || activeId;
  var entry = _homeRegistry().find(f => f.config.id === target);
  if (target !== activeId && entry && festivalCanBeActive(entry)) {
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
}
function HomeHero({
  item,
  now,
  plus,
  setState,
  find
}) {
  var {
    entry,
    kind
  } = item;
  var c = entry && entry.config;
  var been = kind === "been";
  var phase = entry ? _homePhase(entry, now) : "ended";
  var over = been || phase === "ended";
  var st = entry ? _landingFestivalState(entry, now, plus) : null;
  var canOpen = !!entry && landingCanEnter(entry, now, plus) && festivalCanBeActive(entry);
  var open = tab => () => homeOpen(item, tab, setState);
  var sets = canOpen && typeof _festivalPlanStatus === "function" ? _festivalPlanStatus(item.id).saved : 0;
  var going = kind === "going";
  var next = over && _homeRegistry().find(f => _homeSeries(f.config.id) === item.series && _homePhase(f, now) !== "ended" && f.config.id !== item.id);
  var goAgain = () => {
    if (next) {
      saveFestival(next.config.id);
      setState(s => ({
        ...s,
        homePick: `id:${next.config.id}`
      }));
    } else find("going");
  };
  var mark = () => {
    toggleSavedFestival(item.id);
    setState(s => ({
      ...s,
      homePick: `id:${item.id}`
    }));
  };
  var main = over ? canOpen ? {
    t: "Open your memories",
    go: open("memories")
  } : {
    t: `Look back at ${item.year}`,
    go: () => openPastEdition(item.id)
  } : phase === "live" && canOpen ? {
    t: "Open tonight",
    go: open("home")
  } : !going && !sets ? {
    t: "I’m going",
    go: mark
  } : st && st.upsell ? {
    t: "Open early with Plursky+",
    go: open("lineup")
  } : !canOpen ? {
    t: "See who played last time",
    go: open("lineup")
  } : {
    t: sets ? "See your sets" : "Pick your sets",
    go: open(sets ? "home" : "lineup")
  };
  var tiles = over ? [{
    id: "memories",
    t: "Memories",
    s: "Your photos",
    i: "photo",
    go: canOpen ? open("memories") : () => openPastEdition(item.id)
  }, {
    id: "seen",
    t: "Who played",
    s: canOpen ? "Mark your sets" : `The ${item.year} lineup`,
    i: "sets",
    go: canOpen ? open("lineup") : () => openPastEdition(item.id)
  }, canOpen ? {
    id: "recap",
    t: "Recap",
    s: "Your weekend",
    i: "plan",
    go: open("recap")
  } : {
    id: "years",
    t: "Past festivals",
    s: "Every year",
    i: "again",
    go: () => window._pushNav({
      tab: "past",
      pastEdition: null,
      artist: null
    })
  }, {
    id: "again",
    t: "Going again?",
    s: next ? _homeShortDates(next) : "Find your next one",
    i: "plus",
    go: goAgain
  }] : [{
    id: "plan",
    t: "Your plan",
    s: sets ? `${sets} ${sets === 1 ? "set" : "sets"} saved` : "No sets yet",
    i: "plan",
    go: open(sets ? "home" : "lineup")
  }, {
    id: "crew",
    t: "Your crew",
    s: "Go with friends",
    i: "crew",
    go: open("me")
  }, {
    id: "music",
    t: "Playlist",
    s: "Hear the lineup",
    i: "music",
    go: open("spotify")
  }, {
    id: "map",
    t: "Find your way",
    s: "Festival map",
    i: "map",
    go: open("map")
  }];
  var chip = been ? `You were there · ${item.years.slice(0, 3).join(", ")}${item.years.length > 3 ? ` +${item.years.length - 3}` : ""}` : phase === "ended" ? "Ended" : phase === "tba" ? "Dates soon" : _spotlightWhen(entry, now).label;
  var line = c ? [been ? null : npNoBreak(_homeShortDates(entry)), c.location].filter(Boolean).join(" · ") : "";
  return React.createElement("div", {
    className: "hh-lead",
    "data-home-pick": item.key,
    "data-home-kind": kind
  }, React.createElement("section", {
    className: `hh-hero hh-${been ? "been" : "going"}`,
    "aria-label": item.name
  }, React.createElement("span", {
    className: "vx-media",
    "aria-hidden": "true"
  }, React.createElement(HomePhoto, {
    item: item,
    eager: true
  })), React.createElement("div", {
    className: "hh-top"
  }, React.createElement("span", {
    className: "hh-chip",
    "data-landing-chip": phase === "live" ? "fill" : undefined
  }, chip), !over && (going || main.go !== mark) && React.createElement("button", {
    type: "button",
    className: "hh-toggle",
    "data-home-going": going ? "on" : "off",
    "aria-pressed": going,
    onClick: mark
  }, _hhIcon(going ? _HH_ICONS.check : _HH_ICONS.plus), " ", going ? "Going" : "I’m going")), React.createElement("h2", {
    "data-fit-words": true,
    "data-fit-min": "26"
  }, item.name), line && React.createElement("p", null, line), React.createElement("button", {
    type: "button",
    className: "hh-cta",
    "data-home-cta": true,
    onClick: main.go
  }, main.t)), React.createElement("div", {
    className: "hh-tiles"
  }, tiles.map(t => React.createElement("button", {
    type: "button",
    key: t.id,
    "data-home-act": t.id,
    onClick: t.go
  }, React.createElement("i", {
    "aria-hidden": "true"
  }, _hhIcon(_HH_ICONS[t.i])), React.createElement("span", null, React.createElement("b", null, t.t), React.createElement("span", null, t.s))))), canOpen && !been && React.createElement("button", {
    type: "button",
    className: "hh-more",
    "data-home-more": true,
    onClick: open("home")
  }, React.createElement("span", null, React.createElement("b", null, "All about ", item.name), React.createElement("span", null, "Tickets, weather, photos, past years")), _hhIcon(_HH_ICONS.right)));
}
function FestivalTitle({
  tab,
  setState
}) {
  var [open, setOpen] = React.useState(false);
  var c = FESTIVAL_CONFIG,
    entry = _homeRegistry().find(f => f.config.id === c.id);
  var item = entry ? _homeItem(entry, "peek") : null;
  var full = _homeName(c.name),
    name = full.length > 22 && c.shortName ? _homeName(c.shortName) : full;
  return React.createElement(React.Fragment, null, React.createElement("button", {
    type: "button",
    className: "hh-title",
    "data-festival-title": c.id,
    "aria-haspopup": "dialog",
    "aria-expanded": open,
    "aria-label": `${full}, switch festival`,
    onClick: () => setOpen(true)
  }, item && React.createElement("span", {
    className: "hh-dot",
    "aria-hidden": "true"
  }, React.createElement(HomePhoto, {
    item: item,
    eager: true
  })), React.createElement("b", null, name), React.createElement("svg", {
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.4",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, React.createElement("path", {
    d: "M6 9l6 6 6-6"
  }))), open && ReactDOM.createPortal(React.createElement(YourFestivalsSheet, {
    tab: tab,
    setState: setState,
    onClose: () => setOpen(false)
  }), sheetHost()));
}
function YourFestivalsSheet({
  tab,
  setState,
  onClose
}) {
  useHomeMarks();
  var [index] = useHistorical("index.json");
  var {
    items,
    activeId
  } = _homeContext(index.data);
  var here = items.find(i => i.id === activeId);
  var entry = !here && _homeRegistry().find(f => f.config.id === activeId);
  var rows = entry ? [_homeItem(entry, "peek"), ...items] : items;
  var pick = i => {
    onClose();
    if (i.id !== activeId) homeOpen(i, tab, setState);
  };
  return React.createElement(FieldSheet, {
    title: "Your festivals",
    onClose: onClose
  }, React.createElement("div", {
    className: "hh-pick",
    "data-your-festivals": rows.length
  }, rows.map(i => {
    var on = i.id === activeId;
    return React.createElement("button", {
      type: "button",
      key: i.key,
      "data-switch-to": i.key,
      "aria-current": on ? "true" : undefined,
      className: `hh-${i.kind}`,
      onClick: () => pick(i)
    }, React.createElement("span", {
      className: "hh-dot",
      "aria-hidden": "true"
    }, React.createElement(HomePhoto, {
      item: i,
      eager: true
    })), React.createElement("span", null, React.createElement("b", null, i.name), React.createElement("span", null, i.kind === "been" ? `Been ${i.years.join(", ")}` : [i.kind === "going" && "Going", _homeShortDates(i.entry), !i.entry.available && (i.entry.previewOnly ? "Early access" : "No lineup yet")].filter(Boolean).join(" · "))), on && React.createElement("i", {
      role: "img",
      "aria-label": "Open now"
    }, _hhIcon(_HH_ICONS.check)));
  })), React.createElement("button", {
    type: "button",
    className: "hh-second",
    "data-switch-find": true,
    onClick: () => {
      onClose();
      setState(s => ({
        ...s,
        tab: "find",
        artist: null,
        findMode: "going"
      }));
    }
  }, "Find a festival"));
}
function MePassport({
  setState
}) {
  var [all, setAll] = React.useState(false),
    first = usePlurskyWide() ? 6 : 4;
  React.useState(seedBeenFestivals);
  useHomeMarks();
  var [index] = useHistorical("index.json");
  var {
    items
  } = _homeContext(index.data);
  var been = items.filter(i => i.kind === "been"),
    list = [...been, ...items.filter(i => i.kind === "going")];
  var add = () => setState(s => ({
    ...s,
    tab: "find",
    artist: null,
    findMode: "been"
  }));
  return React.createElement("section", {
    className: "hh-pass",
    "data-me-passport": list.length,
    "aria-labelledby": "me-passport-h"
  }, React.createElement("div", {
    className: "hh-sect"
  }, React.createElement("h2", {
    id: "me-passport-h"
  }, "Your passport"), list.length > 0 && React.createElement("button", {
    type: "button",
    className: "hh-link",
    "data-passport-add": true,
    onClick: add
  }, "Add one")), !list.length && React.createElement("div", {
    className: "hh-nopass"
  }, React.createElement("p", null, "Every festival you’ve been to gets a stamp here."), React.createElement("button", {
    type: "button",
    className: "hh-second",
    "data-passport-add": true,
    onClick: add
  }, "Add your first")), React.createElement("div", {
    className: "hh-stamps"
  }, (all ? list : list.slice(0, first)).map(i => React.createElement("button", {
    type: "button",
    key: i.key,
    className: `pk hh-stamp hh-${i.kind}`,
    "data-sky": festivalPrint(i.id).sky,
    "data-stamp": i.key,
    "aria-label": `${i.name}, ${i.kind === "been" ? `been ${i.years.join(", ")}` : `going, ${_homeShortDates(i.entry)}`}`,
    onClick: () => setState(s => ({
      ...s,
      tab: "landing",
      artist: null,
      homePick: i.key
    }))
  }, React.createElement("b", null, i.name), React.createElement("span", null, i.kind === "been" ? i.years.join(", ") : `Going · ${npNoBreak(_homeShortDates(i.entry))}`), React.createElement(PrintScene, {
    id: i.id
  })))), !all && list.length > first && React.createElement("button", {
    type: "button",
    className: "hh-second",
    "data-passport-all": true,
    onClick: () => setAll(true)
  }, "Show all ", list.length));
}
function MePassportCount() {
  useHomeMarks();
  var {
    items
  } = _homeContext(null);
  var been = items.filter(i => i.kind === "been").length,
    going = items.length - been;
  var words = [been && `${been} festival${been === 1 ? "" : "s"} been to`, going && `${going} coming up`].filter(Boolean).join(" · ");
  return words ? React.createElement("span", {
    className: "me-pass-code",
    "data-me-count": true
  }, words) : null;
}
var _HOME_BEEN_FIRST = ["edc-lv", "ultra-miami", "coachella", "lollapalooza", "electric-forest", "lost-lands", "edc-orlando", "hard-summer", "acl", "escape-halloween", "lights-all-night", "tomorrowland"];
function homeBeenList(index, now) {
  var by = new Map(),
    today = new Date(now).toISOString().slice(0, 10);
  var add = (series, name, year) => {
    var x = by.get(series) || {
      series,
      name,
      years: []
    };
    if (!x.years.includes(year)) x.years.push(year);
    by.set(series, x);
  };
  for (var e of index ? _histListedEditions(index) : []) {
    var last = (e.days || []).map(d => d.date).filter(Boolean).sort().pop();
    if (last ? last < today : e.year < +today.slice(0, 4)) add(e.festivalId, e.festivalName, e.year);
  }
  for (var f of _homeRegistry()) {
    var y = _homeYear(f.config.id);
    if (y && _homePhase(f, now) === "ended") add(_homeSeries(f.config.id), _homeName(f.config.name), y);
  }
  var rank = s => {
    var i = _HOME_BEEN_FIRST.indexOf(s);
    return i < 0 ? 99 : i;
  };
  return [...by.values()].map(x => ({
    ...x,
    years: x.years.sort((a, b) => b - a)
  })).sort((a, b) => rank(a.series) - rank(b.series) || b.years.length - a.years.length || a.name.localeCompare(b.name)).map(x => ({
    ...x,
    key: `been:${x.series}`,
    kind: "been",
    id: `${x.series}-${x.years[0]}`,
    year: x.years[0],
    entry: null
  }));
}
function _homeBeenYears(series, marks, now) {
  var it = homeItems({
    savedIds: marks.saved,
    been: marks.been,
    index: null,
    now
  }).find(i => i.kind === "been" && i.series === series);
  return it ? it.years : [];
}
function _homeSetBeen(series, years, now) {
  var _loop = function (id) {
    var f = _homeSeries(id) === series && _homeRegistry().find(x => x.config.id === id);
    if (f && _homePhase(f, now) === "ended" && !years.includes(_homeYear(id))) unsaveFestival(id);
  };
  for (var id of readSavedFestivals()) {
    _loop(id);
  }
  setBeenYears(series, years);
}
function HomeYears({
  item,
  on,
  now
}) {
  var [all, setAll] = React.useState(false);
  React.useEffect(() => {
    setAll(false);
  }, [item.series]);
  var shown = all ? item.years : [...new Set([...item.years.slice(0, 3), ...on])].sort((a, b) => b - a);
  var flip = y => _homeSetBeen(item.series, on.includes(y) ? on.filter(x => x !== y) : [...on, y], now);
  return React.createElement("div", {
    className: "hh-years",
    "data-home-years": item.series,
    role: "group",
    "aria-label": `Which years of ${item.name}?`
  }, React.createElement("b", null, "Which years of ", item.name, "?"), React.createElement("div", null, shown.map(y => React.createElement("button", {
    type: "button",
    key: y,
    "aria-pressed": on.includes(y),
    onClick: () => flip(y)
  }, y)), shown.length < item.years.length && React.createElement("button", {
    type: "button",
    "aria-expanded": "false",
    onClick: () => setAll(true)
  }, "Earlier")));
}
function HomeSearch({
  q,
  setQ
}) {
  var [placeholder, ref] = useFittedPlaceholder("Search festivals", "Search");
  return React.createElement("label", {
    className: "hh-search"
  }, _hhIcon(_HH_ICONS.search), React.createElement("input", {
    ref: ref,
    "data-landing-search": true,
    type: "search",
    value: q,
    onChange: e => setQ(e.target.value),
    "aria-label": "Search festivals",
    placeholder: placeholder
  }));
}
function FindFestivalScreen({
  state,
  setState
}) {
  var marks = useHomeMarks();
  var [res] = useHistorical("index.json");
  var [mode, setMode] = React.useState(state.findMode || "going");
  var [q, setQ] = React.useState("");
  var [region, setRegion] = React.useState("all");
  var [month, setMonth] = React.useState("any");
  var [ask, setAsk] = React.useState(null);
  var now = Date.now(),
    plus = !!window._isPlusSub?.(),
    term = q.trim();
  var reg = _homeRegistry();
  var ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  var phase = f => _homePhase(f, now);
  var ahead = ordered.filter(f => phase(f) !== "ended");
  var dated = ahead.filter(f => phase(f) !== "tba");
  var inRegion = f => region === "all" || _festivalRegion(f) === region;
  var regions = _LANDING_REGIONS.map(r => ({
    ...r,
    n: dated.filter(f => _festivalRegion(f) === r.id).length
  })).filter(r => r.n);
  var months = [...new Set(dated.map(_festivalMonthKey).filter(Boolean))].sort().map(k => ({
    k,
    n: dated.filter(f => _festivalMonthKey(f) === k && inRegion(f)).length
  })).filter(m => m.n);
  var list = ahead.filter(f => (!term || billedNameMatches(`${f.config.name} ${f.config.location || ""}`, term)) && inRegion(f) && (month === "any" || _festivalMonthKey(f) === month));
  var been = homeBeenList(res.data, now).filter(x => !term || billedNameMatches(x.name, term));
  var go = key => setState(s => ({
    ...s,
    tab: "landing",
    homePick: key,
    artist: null
  }));
  var tapBeen = x => {
    var years = _homeBeenYears(x.series, marks, now);
    _homeSetBeen(x.series, years.length ? [] : [x.years[0]], now);
    setAsk(years.length ? null : x.series);
  };
  var asked = mode === "been" && been.find(x => x.series === ask);
  var sub = f => {
    var st = _landingFestivalState(f, now, plus);
    return [_homeShortDates(f), st.upsell ? "Early access · Plursky+" : phase(f) === "live" ? "On now" : _homePlace(f)].filter(Boolean).join(" · ");
  };
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement("div", {
    className: "hh hh-find",
    "data-home-find": mode
  }, React.createElement("div", {
    className: "hh-sheet hh-findtop"
  }, React.createElement("header", {
    className: "hh-head"
  }, React.createElement("button", {
    type: "button",
    className: "hh-ib",
    "aria-label": "Back to Home",
    onClick: () => setState(s => ({
      ...s,
      tab: "landing",
      artist: null
    }))
  }, _hhIcon(_HH_ICONS.back)), React.createElement("h1", null, "Find a festival")), React.createElement(HomeSearch, {
    q: q,
    setQ: setQ
  }), React.createElement("div", {
    className: "hh-seg",
    role: "group",
    "aria-label": "Which festivals"
  }, React.createElement("button", {
    type: "button",
    "data-home-mode": "going",
    "aria-pressed": mode === "going",
    onClick: () => setMode("going")
  }, "I’m going"), React.createElement("button", {
    type: "button",
    "data-home-mode": "been",
    "aria-pressed": mode === "been",
    onClick: () => setMode("been")
  }, "I’ve been")), mode === "going" && !term && React.createElement("div", {
    "data-landing-finder": true
  }, React.createElement("div", {
    className: "hh-chips",
    role: "group",
    "aria-label": "Month"
  }, React.createElement("button", {
    type: "button",
    "aria-pressed": month === "any",
    onClick: () => setMonth("any")
  }, "All"), months.map(m => React.createElement("button", {
    type: "button",
    key: m.k,
    "data-landing-month": m.k,
    "data-n": m.n,
    "aria-pressed": month === m.k,
    onClick: () => setMonth(month === m.k ? "any" : m.k)
  }, _MONTH_SHORT[+m.k.slice(5) - 1], +m.k.slice(0, 4) > new Date(now).getFullYear() + 1 ? ` ’${m.k.slice(2, 4)}` : ""))), React.createElement("div", {
    className: "hh-chips",
    role: "group",
    "aria-label": "Region"
  }, React.createElement("button", {
    type: "button",
    "data-n": dated.length,
    "aria-pressed": region === "all",
    onClick: () => {
      setRegion("all");
      setMonth("any");
    }
  }, "Everywhere"), regions.map(r => React.createElement("button", {
    type: "button",
    key: r.id,
    "data-landing-region": r.id,
    "data-n": r.n,
    "aria-pressed": region === r.id,
    onClick: () => {
      setRegion(region === r.id ? "all" : r.id);
      setMonth("any");
    }
  }, r.label))))), React.createElement(ScrollBody, {
    style: {
      padding: "4px 0 28px"
    }
  }, React.createElement("div", {
    className: "hh-sheet hh-list"
  }, mode === "going" ? list.map((f, i) => {
    var it = _homeItem(f, "peek");
    return React.createElement(HomeTile, {
      key: it.key,
      row: it.id,
      item: it,
      sub: sub(f),
      mark: "going",
      eager: i < 6,
      on: marks.saved.includes(it.id),
      onMark: () => toggleSavedFestival(it.id),
      onOpen: () => go(it.key)
    });
  }) : been.map((x, i) => {
    var ys = _homeBeenYears(x.series, marks, now);
    return React.createElement(HomeTile, {
      key: x.key,
      item: x,
      sub: ys.length ? ys.join(", ") : `${x.years.length} ${x.years.length === 1 ? "year" : "years"}`,
      mark: "been",
      eager: i < 6,
      on: ys.length > 0,
      onMark: () => tapBeen(x),
      onOpen: () => {
        if (ys.length) go(x.key);else tapBeen(x);
      }
    });
  })), (mode === "going" ? list : been).length === 0 && React.createElement("p", {
    className: "hh-none"
  }, mode === "been" && res.status === "loading" ? "Loading past festivals…" : term ? `No festival matches “${term}”.` : "No festival listed there yet.")), asked && React.createElement("div", {
    className: "hh-foot2"
  }, React.createElement(HomeYears, {
    item: asked,
    on: _homeBeenYears(asked.series, marks, now),
    now: now
  }))));
}
function OnboardingModal({
  onDone,
  setState,
  state
}) {
  var native = React.useMemo(() => onbScanAvailable(), []);
  var wide = usePlurskyWide();
  var [page, setPage] = React.useState("welcome");
  var [q, setQ] = React.useState("");
  var [all, setAll] = React.useState(false);
  var [ask, setAsk] = React.useState(null);
  var marks = useHomeMarks();
  var [res, retry] = useHistorical("index.json");
  var found = React.useRef(null);
  var arrivedAt = React.useRef(state && !["home", "landing"].includes(state.tab) ? state.tab : null);
  var now = Date.now();
  var to = p => {
    setPage(p);
    setQ("");
    setAll(false);
    setAsk(null);
  };
  var finish = () => {
    try {
      localStorage.setItem("onboarded", ONBOARD_VERSION);
    } catch {}
    if (found.current) {
      _pastScanHandoffSet(found.current);
      setState(s => ({
        ...s,
        tab: "memories",
        artist: null
      }));
    } else if (!arrivedAt.current && !(state && state.artist)) setState(s => ({
      ...s,
      tab: state && state.tab === "home" ? "home" : homeBootTab(),
      homePick: null
    }));
    onDone();
  };
  var term = q.trim();
  var reg = _homeRegistry();
  var ahead = (typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg).filter(f => ["live", "upcoming"].includes(_homePhase(f, now)));
  var been = homeBeenList(res.data, now).filter(x => !term || billedNameMatches(x.name, term));
  var going = ahead.filter(f => !term || billedNameMatches(`${f.config.name} ${f.config.location || ""}`, term));
  var isBeen = page === "been";
  var list = isBeen ? been : going;
  var shown = all || term ? list : list.slice(0, wide ? 24 : 12);
  var nBeen = homeItems({
    savedIds: marks.saved,
    been: marks.been,
    index: null,
    now
  }).filter(i => i.kind === "been").length;
  var nGoing = ahead.filter(f => marks.saved.includes(f.config.id)).length;
  var asked = isBeen && been.find(x => x.series === ask);
  var wrap = (cls, kids) => React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Welcome to Plursky",
    "data-onb": page,
    className: `hh hh-onb ${cls}`
  }, kids);
  if (page === "welcome") return wrap("hh-welcome media-scope", React.createElement(React.Fragment, null, React.createElement("img", {
    className: "hh-sun",
    src: "./first-visit-sun.webp",
    alt: "",
    width: "638",
    height: "768",
    decoding: "async",
    fetchpriority: "high"
  }), React.createElement("div", {
    className: "hh-words"
  }, React.createElement(PlurskyLogo, {
    height: 26
  }), React.createElement("h1", {
    "data-fit-words": true,
    "data-fit-min": "28"
  }, "All your festivals, in one place."), React.createElement("p", null, "Tap the ones you’ve been to and the ones you’re going to. Plursky sets up the rest."), React.createElement("button", {
    type: "button",
    className: "hh-cta",
    "data-onb-start": true,
    onClick: () => to("been")
  }, "Pick my festivals"), React.createElement("button", {
    type: "button",
    className: "hh-second",
    "data-onb-skip": true,
    onClick: finish
  }, "Just look around"))));
  if (page === "scan") return wrap("", React.createElement(OnbScanStep, {
    native: native,
    auto: true,
    onFound: (result, years) => {
      found.current = result;
      addBeenEditions(years.map(y => y.id));
      to("been");
    },
    onNext: () => to("been")
  }));
  return wrap("", React.createElement(React.Fragment, null, React.createElement("div", {
    className: "hh-sheet hh-steps"
  }, React.createElement("button", {
    type: "button",
    className: "hh-ib",
    "aria-label": "Back",
    onClick: () => to(isBeen ? "welcome" : "been")
  }, _hhIcon(_HH_ICONS.back)), React.createElement("span", {
    className: "hh-bar",
    role: "img",
    "aria-label": `Step ${isBeen ? 1 : 2} of 2`
  }, React.createElement("i", {
    className: "on"
  }), React.createElement("i", {
    className: isBeen ? "" : "on"
  })), React.createElement("button", {
    type: "button",
    className: "hh-link",
    "data-onb-skip": true,
    onClick: () => isBeen ? to("going") : finish()
  }, "Skip")), React.createElement("div", {
    className: "hh-scroll",
    key: page
  }, React.createElement("div", {
    className: "hh-sheet hh-pickbody"
  }, React.createElement("h1", null, isBeen ? "Where have you been?" : "Where are you going next?"), React.createElement("p", null, isBeen ? "Tap every one you remember." : "Tap any that are on your list. You can change this any time."), isBeen && !found.current && (native ? React.createElement("button", {
    type: "button",
    className: "hh-scan",
    "data-onb-scan-start": true,
    onClick: () => to("scan")
  }, _hhIcon(_HH_ICONS.photo), React.createElement("span", null, React.createElement("b", null, "Find them in my photos"), React.createElement("span", null, "Checks back to 2010. Your iPhone asks first.")), _hhIcon(_HH_ICONS.right)) : React.createElement("a", {
    className: "hh-scan",
    "data-onb-scan-app": true,
    href: PLURSKY_APP_STORE_URL,
    target: "_blank",
    rel: "noopener"
  }, _hhIcon(_HH_ICONS.photo), React.createElement("span", null, React.createElement("b", null, "Find them in your photos"), React.createElement("span", null, "The iPhone app checks back to 2010.")), _hhIcon(_HH_ICONS.right))), isBeen && found.current && React.createElement("p", {
    className: "hh-foundline",
    role: "status"
  }, "Found in your photos and marked below. They go into Memories when you finish."), (all || !isBeen) && React.createElement(HomeSearch, {
    q: q,
    setQ: setQ
  }), React.createElement("div", {
    className: "hh-grid"
  }, shown.map((x, i) => {
    if (!isBeen) {
      var it = _homeItem(x, "peek");
      return React.createElement(HomeTile, {
        key: it.key,
        item: it,
        sub: _homeShortDates(x),
        mark: "going",
        eager: i < 9,
        on: marks.saved.includes(it.id),
        onMark: () => toggleSavedFestival(it.id)
      });
    }
    var ys = _homeBeenYears(x.series, marks, now);
    return React.createElement(HomeTile, {
      key: x.key,
      item: x,
      sub: ys.length ? ys.join(", ") : null,
      mark: "been",
      eager: i < 9,
      on: ys.length > 0,
      onMark: () => {
        _homeSetBeen(x.series, ys.length ? [] : [x.years[0]], now);
        setAsk(ys.length ? null : x.series);
      }
    });
  })), !list.length && (isBeen && res.status === "error" ? React.createElement("button", {
    type: "button",
    className: "hh-second",
    onClick: retry
  }, "Past festivals didn’t load. Try again") : React.createElement("p", {
    className: "hh-none"
  }, isBeen && res.status === "loading" ? "Loading past festivals…" : `No festival matches “${term}”.`)), shown.length < list.length && React.createElement("button", {
    type: "button",
    className: "hh-second",
    "data-onb-all": true,
    onClick: () => setAll(true)
  }, "Show more festivals"))), React.createElement("div", {
    className: "hh-foot2"
  }, asked && React.createElement(HomeYears, {
    item: asked,
    on: _homeBeenYears(asked.series, marks, now),
    now: now
  }), isBeen ? React.createElement("button", {
    type: "button",
    className: "hh-cta",
    "data-onb-next": true,
    onClick: () => to("going")
  }, nBeen ? `Next (${nBeen} picked)` : "None yet, next") : React.createElement("button", {
    type: "button",
    className: "hh-cta",
    "data-onb-done": true,
    onClick: finish
  }, nGoing ? `Done (${nGoing} picked)` : "Nothing yet, finish"))));
}