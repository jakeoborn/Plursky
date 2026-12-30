// ── Home: your festivals, one screen (2026-12-29) ──────────────────────────
//
// The app's front page. A row of the festivals you marked, one of them open
// below it, the four things you do there, and what is coming up. Everything
// longer has its own screen: Find (every festival) and the festival's own page
// ("home", home.jsx), which takes over while that festival is on.
//
// TWO MARKS, both only ever made by the person:
//   GOING  plursky_saved_festivals_v1 (landing.jsx), a festival id with a year.
//   BEEN   plursky_been_festivals_v1, { v, years: { "ultra-miami": [2026] } }.
// A festival you were going to counts as been once it has ended.
//
// The festival Home shows is a PICK (state.homePick), not the active festival.
// Looking at another festival here costs nothing; it becomes active when you
// open one of its screens (homeOpen), since that is a reload.
//
// Loaded after landing.jsx and before spotify.jsx. Like landing.jsx it makes no
// top-level Object.assign(window, …) call (CLAUDE.md §5).

const _BEEN_FESTIVALS_KEY = "plursky_been_festivals_v1";
const _homeSeries = id => String(id || "").replace(/-\d{4}$/, "");
const _homeYear = id => +((/-(\d{4})$/.exec(String(id || "")) || [])[1]) || null;
const _homeName = n => String(n || "").replace(/\s+(19|20)\d{2}$/, "");

function _homeRegistry() {
  return (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).filter(f => f && f.config && f.config.id);
}
function _homePhase(entry, now) {
  return typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
}

function readBeenFestivals() {
  try {
    const raw = JSON.parse(localStorage.getItem(_BEEN_FESTIVALS_KEY) || "null");
    const out = {};
    for (const [series, years] of Object.entries((raw && raw.years) || {})) {
      if (!/^[a-z0-9-]+$/.test(series) || !Array.isArray(years)) continue;
      const ys = [...new Set(years.filter(y => Number.isInteger(y) && y > 1980 && y < 2100))].sort((a, b) => b - a);
      if (ys.length) out[series] = ys;
    }
    return out;
  } catch { return {}; }
}
function setBeenYears(series, years) {
  const all = readBeenFestivals();
  if (years && years.length) all[series] = years; else delete all[series];
  try { localStorage.setItem(_BEEN_FESTIVALS_KEY, JSON.stringify({ v: 1, years: all })); } catch {}
  try { window.dispatchEvent(new CustomEvent("plursky-saved-festivals-change")); } catch {}
  return readBeenFestivals();
}
function addBeenEditions(ids) {
  const all = readBeenFestivals();
  for (const id of ids || []) {
    const y = _homeYear(id), s = _homeSeries(id);
    if (y) all[s] = [...new Set([...(all[s] || []), y])];
  }
  for (const s of Object.keys(all)) setBeenYears(s, all[s]);
}
// Once per phone: the festival years your own photos or seen sets already
// prove start out marked. After that the marks are yours to change.
function seedBeenFestivals() {
  try {
    if (localStorage.getItem(_BEEN_FESTIVALS_KEY) != null) return;
    const src = typeof _histCareerSource === "function" ? _histCareerSource() : null;
    const now = Date.now(), reg = _homeRegistry();
    const ids = [...new Set([...((src && src.moments) || []).map(m => m.festivalId), ...Object.keys((src && src.attended) || {})])];
    localStorage.setItem(_BEEN_FESTIVALS_KEY, JSON.stringify({ v: 1, years: {} }));
    addBeenEditions(ids.filter(id => {
      const e = reg.find(f => f.config.id === id);
      return !e || _homePhase(e, now) === "ended";
    }));
  } catch {}
}

// ── What the row holds ─────────────────────────────────────────────────────
// { key, kind: "going" | "been" | "peek", id, entry, series, year, years, name }
// key is what state.homePick stores: "id:<festival id>" or "been:<series>".
function _homeItem(entry, kind) {
  const c = entry.config;
  return { key: `id:${c.id}`, kind, id: c.id, entry, series: _homeSeries(c.id), year: _homeYear(c.id), years: [], name: _homeName(c.name) };
}
function _homeBeenName(series, index) {
  const e = index && index.editions && index.editions.find(x => x.festivalId === series);
  if (e) return e.festivalName;
  const r = _homeRegistry().find(f => _homeSeries(f.config.id) === series);
  return r ? _homeName(r.config.name) : series.split("-").map(w => w[0].toUpperCase() + w.slice(1)).join(" ");
}
function homeItems({ savedIds, been, index, now }) {
  const reg = _homeRegistry();
  const ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  const going = [], years = {};
  for (const [s, ys] of Object.entries(been || {})) years[s] = [...ys];
  for (const f of ordered) {
    if (!savedIds.includes(f.config.id)) continue;
    if (_homePhase(f, now) !== "ended") { going.push(_homeItem(f, "going")); continue; }
    const s = _homeSeries(f.config.id), y = _homeYear(f.config.id);
    if (y && !(years[s] || []).includes(y)) years[s] = [...(years[s] || []), y].sort((a, b) => b - a);
  }
  const past = Object.entries(years).map(([series, ys]) => {
    const id = `${series}-${ys[0]}`;
    return { key: `been:${series}`, kind: "been", id, entry: reg.find(f => f.config.id === id) || null, series, year: ys[0], years: ys, name: _homeBeenName(series, index) };
  }).sort((a, b) => b.year - a.year || a.name.localeCompare(b.name));
  return [...going, ...past];
}

// The festival Home opens on when nothing was tapped: one you are going to that
// is on now, else the one already open if it is yours, else your next one. With
// nothing marked going: the festival you last had open, else one you saved sets
// for, else one you have been to, else the next festival anyone can open,
// offered as a suggestion ("peek").
function homeDefaultPick({ items, activeId, lastOpen = /** @type {any} */ (null), now, plus }) {
  const going = items.filter(i => i.kind === "going");
  const live = going.find(i => _homePhase(i.entry, now) === "live");
  if (live) return live;
  const mine = going.find(i => i.id === activeId);
  if (mine) return mine;
  if (going.length) return going[0];
  const reg = _homeRegistry();
  const ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  const last = lastOpen && (items.find(i => i.id === lastOpen) || ordered.find(f => f.config.id === lastOpen && ["live", "upcoming"].includes(_homePhase(f, now)) && landingCanEnter(f, now, plus)));
  if (last) return last.kind ? last : _homeItem(last, "peek");
  const planned = ordered.find(f => ["live", "upcoming"].includes(_homePhase(f, now)) && landingCanEnter(f, now, plus)
    && typeof _festivalPlanStatus === "function" && _festivalPlanStatus(f.config.id).saved > 0);
  if (planned) return _homeItem(planned, "peek");
  if (items.length) return items[0];
  const next = _landingCountdownTarget(ordered, [], now, plus);
  return next ? _homeItem(next.entry, "peek") : (ordered[0] ? _homeItem(ordered[0], "peek") : null);
}
function homePickItem(key, ctx) {
  const items = ctx.items;
  if (key) {
    const hit = items.find(i => i.key === key);
    if (hit) return hit;
    const id = key.startsWith("id:") ? key.slice(3) : null;
    const been = id && items.find(i => i.kind === "been" && i.id === id);
    if (been) return been;
    const entry = id && _homeRegistry().find(f => f.config.id === id);
    if (entry) return _homeItem(entry, "peek");
  }
  return homeDefaultPick(ctx);
}
function _homeContext(index) {
  const now = Date.now();
  const cfg = typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG : null;
  // Opened by the person, not the festival the app starts a new phone on.
  let lastOpen = null;
  try { if (localStorage.getItem("active_festival_explicit") !== "0") lastOpen = localStorage.getItem("active_festival_id"); } catch {}
  return { now, plus: !!window._isPlusSub?.(), activeId: cfg ? cfg.id : null, lastOpen,
    items: homeItems({ savedIds: readSavedFestivals(), been: readBeenFestivals(), index: index || null, now }) };
}
// The screen a plain launch opens: Home, or the festival's own live page when
// the festival you are going to is on right now and already open.
function homeBootTab() {
  try {
    const ctx = _homeContext(), it = homeDefaultPick(ctx);
    if (it && it.kind === "going" && it.id === ctx.activeId && _homePhase(it.entry, ctx.now) === "live") return "home";
  } catch {}
  return "landing";
}
// Where the Home tab leads from inside a festival.
function homeTabTarget() {
  const cfg = typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG : null;
  const entry = cfg && _homeRegistry().find(f => f.config.id === cfg.id);
  if (entry && _homePhase(entry, Date.now()) === "live") return { tab: "home" };
  return { tab: "landing", homePick: cfg ? `id:${cfg.id}` : null };
}

// Opens one of a festival's screens. The one place Home turns a pick into the
// active festival, and the one lock: a festival that is not open yet goes to
// its last edition or its web page, and early access goes to the offer.
function homeOpen(item, tab, setState) {
  if (!item) return;
  const entry = item.entry, id = item.id;
  const activeId = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG ? FESTIVAL_CONFIG.id : null;
  if (entry && landingCanEnter(entry, Date.now(), !!window._isPlusSub?.()) && (id === activeId || festivalCanBeActive(entry))) {
    if (id === activeId) { setState(s => ({ ...s, tab, artist: null, _navStack: [] })); return; }
    // The boot after the reload lands inside this festival.
    try { sessionStorage.setItem("plursky_landing_entered", id); } catch {}
    setActiveFestivalAndReload(id, tab !== "home" ? { tab } : undefined);
    return;
  }
  if (entry && entry.previewOnly && !entry.available) { setState(s => ({ ...s, plusOffer: true })); return; }
  if (item.kind === "been") { openPastEdition(id); return; }
  _histFetch("index.json").then(ix => {
    const last = pastEditionsOf(ix, id)[0];
    if (last) openPastEdition(last.id); else landingOpenFestivalPage(id);
  }).catch(() => landingOpenFestivalPage(id));
}

// Me follows the festival Home shows when it is one of yours and can be opened.
// Me also holds the account and settings, so it must open whatever Home shows:
// a suggestion, or a festival with no lineup yet, leaves the open one in place.
function homeOwnsMe(item) {
  return !!item && item.kind !== "peek" && !!item.entry && landingCanEnter(item.entry, Date.now(), !!window._isPlusSub?.()) && festivalCanBeActive(item.entry);
}

// ── Pictures ───────────────────────────────────────────────────────────────
// A real photo of the festival first: its own card, then its open gallery. The
// app's night scene stands in when there is none, never another festival.
function _homePhotos(series, id, year) {
  const pic = typeof festivalPhotoFor === "function" ? festivalPhotoFor(series, year) : null, art = festivalArtFor(id);
  return [...festivalPhotos(id), pic && pic.src, art && art.card ? `./${art.card}` : null, "./night-fog.webp"].filter(Boolean);
}
function HomePhoto({ item, eager }) {
  const list = _homePhotos(item.series, item.id, item.year);
  const [n, setN] = React.useState(0);
  React.useEffect(() => { setN(0); }, [item.series, item.id]);
  return <img src={list[Math.min(n, list.length - 1)]} alt="" loading={eager ? "eager" : "lazy"} decoding="async"
    onError={() => setN(x => Math.min(x + 1, list.length - 1))} />;
}
const _hhIcon = d => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>;
const _HH_ICONS = {
  plus: "M12 5v14 M5 12h14", check: "M5 12.5 10 17.5 19 7", search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.5 15.5 20.5 20.5",
  back: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7",
  plan: "M12 3 L14.6 8.6 L20.5 9.3 L16.1 13.4 L17.3 19.3 L12 16.3 L6.7 19.3 L7.9 13.4 L3.5 9.3 L9.4 8.6 Z",
  crew: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20c1-3.3 3.6-5 6.5-5s5.5 1.7 6.5 5 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 15.2c1.7.7 2.9 2.3 3.5 4.8",
  music: "M7 19.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M17 17.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M9.5 17V5l10-2v12",
  map: "M9 4 3 6.2v13.8l6-2.2 6 2.2 6-2.2V4l-6 2.2L9 4z M9 4v13.8 M15 6.2V20",
  photo: "M4 5.5h16v13H4z M4 15.5l4.5-4 3.5 3 2.5-2 5.5 4.5",
  sets: "M4 6h16 M4 12h11 M4 18h14", again: "M12 21a9 9 0 1 0-8.5-6 M3.5 15l-.6 3.6 M3.5 15l3.5.9 M12 7v5l3.5 2",
};

// One festival as a photo tile: the photo opens it, the corner marks it.
// onOpen left out (first visit) makes the whole tile the mark.
function HomeTile({ item, sub, mark, on, onMark, onOpen = /** @type {any} */ (null), eager = false, row = undefined }) {
  const word = mark === "been" ? "I’ve been" : "I’m going";
  const text = (
    <>
      <span className="vx-media" aria-hidden="true"><HomePhoto item={item} eager={eager} /></span>
      <span className="vx-text"><b>{item.name}</b>{sub && <span>{sub}</span>}</span>
    </>
  );
  const badge = (on || onOpen) && <span className="hh-badge" aria-hidden="true">{_hhIcon(on ? _HH_ICONS.check : _HH_ICONS.plus)}</span>;
  if (!onOpen) {
    return (
      <button type="button" className={`vx-tile hh-tile hh-${mark}${on ? " on" : ""}`} data-home-mark={item.key} aria-pressed={on}
        aria-label={`${item.name}${sub ? `, ${sub}` : ""}`} onClick={onMark}>{text}{badge}</button>
    );
  }
  return (
    <div className={`hh-cell hh-${mark}`} data-landing-row={row}>
      <button type="button" className={`vx-tile hh-tile${on ? " on" : ""}`} data-home-open={item.key} aria-label={`${item.name}${sub ? `, ${sub}` : ""}`} onClick={onOpen}>{text}</button>
      <button type="button" className={`hh-mark${on ? " on" : ""}`} data-home-mark={item.key} aria-pressed={on} aria-label={`${word}: ${item.name}`} onClick={onMark}>{badge}</button>
    </div>
  );
}

function _homeShortDates(entry) {
  const c = entry.config;
  return String(c.dates || "Dates soon").replace(/,?\s*20\d\d\b/g, "");
}
function _homePlace(entry) {
  const parts = (String(entry.config.location || "").split("·").pop() || "").split(",").map(s => s.trim()).filter(Boolean);
  return parts[0] || "";
}

// Re-reads the marks whenever they change, here or in another tab.
function useHomeMarks() {
  const read = () => ({ saved: readSavedFestivals(), been: readBeenFestivals() });
  const [marks, setMarks] = React.useState(read);
  React.useEffect(() => {
    const refresh = () => setMarks(read());
    const names = ["plursky-saved-festivals-change", "plursky-plus-change", "storage"];
    names.forEach(n => window.addEventListener(n, refresh));
    return () => names.forEach(n => window.removeEventListener(n, refresh));
  }, []);
  return marks;
}

// The row of your festivals. `pick` is the open one's key.
function HomeRail({ items, pick, onPick, onAdd }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const on = ref.current && ref.current.querySelector("[aria-current]");
    if (on) ref.current.scrollLeft = Math.max(0, on.offsetLeft - ref.current.clientWidth / 2 + on.offsetWidth / 2);
  }, [pick, items.length]);
  return (
    <nav className="hh-rail" ref={ref} aria-label="Your festivals" data-home-rail={items.length}>
      <button type="button" className="hh-add" data-home-add onClick={onAdd}><span className="hh-dot">{_hhIcon(_HH_ICONS.plus)}</span><b>{items.length ? "Add" : "Add yours"}</b></button>
      {items.map(i => (
        <button type="button" key={i.key} className={`hh-${i.kind}`} data-home-item={i.key} aria-current={i.key === pick ? "true" : undefined}
          aria-label={`${i.name}, ${i.kind === "been" ? `been ${i.years.join(", ")}` : `going, ${_homeShortDates(i.entry)}`}`} onClick={() => onPick(i.key)}>
          <span className="hh-dot"><HomePhoto item={i} eager /></span>
          <b>{i.entry && i.entry.config.shortName && i.name.length > 18 ? _homeName(i.entry.config.shortName) : i.name}</b>
          <span>{i.kind === "been" ? `Been ${i.year}` : _homeShortDates(i.entry).split(/[&,]/)[0].trim()}</span>
        </button>
      ))}
    </nav>
  );
}
// The same row on the festival's own page while it is on.
function HomeRailLive({ setState }) {
  useHomeMarks();
  const [index] = useHistorical("index.json");
  const ctx = _homeContext(index.data);
  if (!ctx.items.length) return null;
  return <HomeRail items={ctx.items} pick={`id:${ctx.activeId}`} onAdd={() => setState(s => ({ ...s, tab: "find", artist: null }))}
    onPick={key => { if (key !== `id:${ctx.activeId}`) setState(s => ({ ...s, tab: "landing", artist: null, homePick: key })); }} />;
}

function HomeHub({ state, setState }) {
  React.useState(seedBeenFestivals);
  const marks = useHomeMarks();
  const [index] = useHistorical("index.json");
  const [, tick] = React.useState(0);
  React.useEffect(() => { const t = setInterval(() => tick(n => n + 1), 60000); return () => clearInterval(t); }, []);
  const ctx = _homeContext(index.data);
  const { now, plus, items } = ctx;
  const item = homePickItem(state.homePick, ctx);
  const bodyRef = React.useRef(null);
  const pick = key => { setState(s => ({ ...s, homePick: key })); try { bodyRef.current.scrollTo({ top: 0 }); } catch {} };
  const find = mode => setState(s => ({ ...s, tab: "find", artist: null, findMode: mode }));
  // Counted again when the moment store changes: a backup can restore
  // memories while Home is open.
  const [orphans, setOrphans] = React.useState(_homeUnsettled);
  React.useEffect(() => { const on = () => setOrphans(_homeUnsettled()); window.addEventListener("plursky-moments-change", on); return () => window.removeEventListener("plursky-moments-change", on); }, []);
  if (state.plusOffer && typeof PlusSheet === "function") {
    return <PlusSheet feature="early festival access" onClose={() => setState(s => ({ ...s, plusOffer: false }))} />;
  }
  const reg = _homeRegistry();
  const ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  const ahead = ordered.filter(f => ["live", "upcoming"].includes(_homePhase(f, now)));
  const soon = ahead.filter(f => !marks.saved.includes(f.config.id) && (!item || f.config.id !== item.id)).slice(0, 4);
  return (
    <ScreenFrame bg="var(--paper)">
      <ScrollBody ref={bodyRef} className="hh" data-home-hub style={{ padding: "calc(var(--top-pad, 0px) + 4px) 0 28px" }}>
        <div className="np-clock" aria-hidden="true" />
        <div className="hh-sheet">
          <header className="hh-head">
            <h1><PlurskyLogo height={26} /></h1>
            <button type="button" className="hh-ib" aria-label="Find a festival" data-home-search onClick={() => find("going")}>{_hhIcon(_HH_ICONS.search)}</button>
          </header>
          <HomeRail items={items} pick={item && item.key} onPick={pick} onAdd={() => find("going")} />
          <div className="hh-main">
            {item && <HomeHero item={item} now={now} plus={plus} setState={setState} find={find} />}
            {soon.length > 0 && (
              <section className="hh-soon" aria-labelledby="hh-soon-h">
                <div className="hh-sect"><h2 id="hh-soon-h">Coming up</h2>
                  <button type="button" className="hh-link" data-home-all onClick={() => find("going")}>See all {ahead.length}</button></div>
                <div className="hh-grid">
                  {soon.map(f => { const it = _homeItem(f, "peek"); return (
                    <HomeTile key={it.key} item={it} sub={_homeShortDates(f)} mark="going" on={false} onMark={() => { saveFestival(it.id); pick(it.key); }} onOpen={() => pick(it.key)} />
                  ); })}
                </div>
              </section>
            )}
          </div>
          {orphans > 0 && (
            <button type="button" className="lp-review hh-review" onClick={() => _homeOpenUnsettled(setState)}>
              ⚑ {orphans} {orphans === 1 ? "memory is" : "memories are"} not confirmed to a festival · Review
            </button>
          )}
          <GetTheAppCard />
          <nav className="hh-foot" aria-label="About Plursky">
            <a href="https://plursky.com/privacy" target="_blank" rel="noopener noreferrer">Privacy</a>
            <a href="https://plursky.com/terms" target="_blank" rel="noopener noreferrer">Terms</a>
            <a href="https://plursky.com/photo-credits.html" target="_blank" rel="noopener noreferrer" data-photo-credits-link>Photo credits</a>
            <a href="mailto:hello@plursky.com">Contact</a>
          </nav>
        </div>
      </ScrollBody>
    </ScreenFrame>
  );
}

// How many of your photos are not settled on a festival yet, each counted once.
function _homeUnsettled() {
  try { const u = unattributedMoments(_readMoments()); return (typeof _dedupeByMedia === "function" ? _dedupeByMedia(u) : u).length; } catch { return 0; }
}
// "Review" opens where the counted records ARE: Memories is scoped to one
// festival, so go to the one holding the most of them.
function _homeOpenUnsettled(setState) {
  const activeId = FESTIVAL_CONFIG.id, tally = new Map();
  for (const m of unattributedMoments(_readMoments())) { const id = m.festivalId || activeId; tally.set(id, (tally.get(id) || 0) + 1); }
  const target = [...tally].sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || activeId;
  const entry = _homeRegistry().find(f => f.config.id === target);
  if (target !== activeId && entry && festivalCanBeActive(entry)) { setActiveFestivalAndReload(target, { tab: "memories" }); return; }
  setState(s => ({ ...s, tab: "memories", artist: null }));
}

function HomeHero({ item, now, plus, setState, find }) {
  const { entry, kind } = item;
  const c = entry && entry.config;
  const been = kind === "been";
  const phase = entry ? _homePhase(entry, now) : "ended";
  const over = been || phase === "ended";
  const st = entry ? _landingFestivalState(entry, now, plus) : null;
  const canOpen = !!entry && landingCanEnter(entry, now, plus) && festivalCanBeActive(entry);
  const open = tab => () => homeOpen(item, tab, setState);
  const sets = canOpen && typeof _festivalPlanStatus === "function" ? _festivalPlanStatus(item.id).saved : 0;
  const going = kind === "going";
  const next = over && _homeRegistry().find(f => _homeSeries(f.config.id) === item.series && _homePhase(f, now) !== "ended" && f.config.id !== item.id);
  const goAgain = () => { if (next) { saveFestival(next.config.id); setState(s => ({ ...s, homePick: `id:${next.config.id}` })); } else find("going"); };
  const mark = () => { toggleSavedFestival(item.id); setState(s => ({ ...s, homePick: `id:${item.id}` })); };

  // One filled button. A festival you have not marked asks that first, unless
  // it is on right now or you already saved sets for it.
  const main = over ? (canOpen ? { t: "Open your memories", go: open("memories") } : { t: `Look back at ${item.year}`, go: () => openPastEdition(item.id) })
    : phase === "live" && canOpen ? { t: "Open tonight", go: open("home") }
    : !going && !sets ? { t: "I’m going", go: mark }
    : st && st.upsell ? { t: "Open early with Plursky+", go: open("lineup") }
    : !canOpen ? { t: "See who played last time", go: open("lineup") }
    : { t: sets ? "See your sets" : "Pick your sets", go: open(sets ? "home" : "lineup") };
  const tiles = over ? [
    { id: "memories", t: "Memories", s: "Your photos", i: "photo", go: canOpen ? open("memories") : () => openPastEdition(item.id) },
    { id: "seen", t: "Who played", s: canOpen ? "Mark your sets" : `The ${item.year} lineup`, i: "sets", go: canOpen ? open("lineup") : () => openPastEdition(item.id) },
    canOpen ? { id: "recap", t: "Recap", s: "Your weekend", i: "plan", go: open("recap") }
      : { id: "years", t: "Past festivals", s: "Every year", i: "again", go: () => window._pushNav({ tab: "past", pastEdition: null, artist: null }) },
    { id: "again", t: "Going again?", s: next ? _homeShortDates(next) : "Find your next one", i: "plus", go: goAgain },
  ] : [
    { id: "plan", t: "Your plan", s: sets ? `${sets} ${sets === 1 ? "set" : "sets"} saved` : "No sets yet", i: "plan", go: open(sets ? "home" : "lineup") },
    { id: "crew", t: "Your crew", s: "Go with friends", i: "crew", go: open("me") },
    { id: "music", t: "Playlist", s: "Hear the lineup", i: "music", go: open("spotify") },
    { id: "map", t: "Find your way", s: "Festival map", i: "map", go: open("map") },
  ];
  const chip = been ? `You were there · ${item.years.slice(0, 3).join(", ")}${item.years.length > 3 ? ` +${item.years.length - 3}` : ""}`
    : phase === "ended" ? "Ended" : phase === "tba" ? "Dates soon" : _spotlightWhen(entry, now).label;
  const line = c ? [been ? null : npNoBreak(_homeShortDates(entry)), c.location].filter(Boolean).join(" · ") : "";
  return (
    <div className="hh-lead" data-home-pick={item.key} data-home-kind={kind}>
      <section className={`hh-hero hh-${been ? "been" : "going"}`} aria-label={item.name}>
        <span className="vx-media" aria-hidden="true"><HomePhoto item={item} eager /></span>
        <div className="hh-top">
          <span className="hh-chip" data-landing-chip={phase === "live" ? "fill" : undefined}>{chip}</span>
          {!over && (going || main.go !== mark) && (
            <button type="button" className="hh-toggle" data-home-going={going ? "on" : "off"} aria-pressed={going} onClick={mark}>
              {_hhIcon(going ? _HH_ICONS.check : _HH_ICONS.plus)} {going ? "Going" : "I’m going"}</button>
          )}
        </div>
        <h2 data-fit-words data-fit-min="26">{item.name}</h2>
        {line && <p>{line}</p>}
        <button type="button" className="hh-cta" data-home-cta onClick={main.go}>{main.t}</button>
      </section>
      <div className="hh-tiles">
        {tiles.map(t => (
          <button type="button" key={t.id} data-home-act={t.id} onClick={t.go}>
            <i aria-hidden="true">{_hhIcon(_HH_ICONS[t.i])}</i><span><b>{t.t}</b><span>{t.s}</span></span>
          </button>
        ))}
      </div>
      {canOpen && !been && (
        <button type="button" className="hh-more" data-home-more onClick={open("home")}>
          <span><b>All about {item.name}</b><span>Tickets, weather, photos, past years</span></span>{_hhIcon(_HH_ICONS.right)}
        </button>
      )}
    </div>
  );
}

// ── The festival a screen belongs to, and the way to another one ───────────
// Lineup and Map each show one festival. Its name stands over the title and
// opens your own festivals: a tap keeps you on the same screen, in that one.
function FestivalTitle({ tab, setState }) {
  const [open, setOpen] = React.useState(false);
  const c = FESTIVAL_CONFIG, entry = _homeRegistry().find(f => f.config.id === c.id);
  const item = entry ? _homeItem(entry, "peek") : null;
  const full = _homeName(c.name), name = full.length > 22 && c.shortName ? _homeName(c.shortName) : full;
  return (
    <>
      <button type="button" className="hh-title" data-festival-title={c.id} aria-haspopup="dialog" aria-expanded={open}
        aria-label={`${full}, switch festival`} onClick={() => setOpen(true)}>
        {item && <span className="hh-dot" aria-hidden="true"><HomePhoto item={item} eager /></span>}
        <b>{name}</b>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {/* Out of the header, which folds away and paints its own colors. */}
      {open && ReactDOM.createPortal(<YourFestivalsSheet tab={tab} setState={setState} onClose={() => setOpen(false)} />, sheetHost())}
    </>
  );
}
function YourFestivalsSheet({ tab, setState, onClose }) {
  useHomeMarks();
  const [index] = useHistorical("index.json");
  const { items, activeId } = _homeContext(index.data);
  const here = items.find(i => i.id === activeId);
  const entry = !here && _homeRegistry().find(f => f.config.id === activeId);
  const rows = entry ? [_homeItem(entry, "peek"), ...items] : items;
  const pick = i => { onClose(); if (i.id !== activeId) homeOpen(i, tab, setState); };
  return (
    <FieldSheet title="Your festivals" onClose={onClose}>
      <div className="hh-pick" data-your-festivals={rows.length}>
        {rows.map(i => {
          const on = i.id === activeId;
          return (
            <button type="button" key={i.key} data-switch-to={i.key} aria-current={on ? "true" : undefined} className={`hh-${i.kind}`} onClick={() => pick(i)}>
              <span className="hh-dot" aria-hidden="true"><HomePhoto item={i} eager /></span>
              <span><b>{i.name}</b><span>{i.kind === "been" ? `Been ${i.years.join(", ")}` : [i.kind === "going" && "Going", _homeShortDates(i.entry), !i.entry.available && (i.entry.previewOnly ? "Early access" : "No lineup yet")].filter(Boolean).join(" · ")}</span></span>
              {on && <i role="img" aria-label="Open now">{_hhIcon(_HH_ICONS.check)}</i>}
            </button>
          );
        })}
      </div>
      <button type="button" className="hh-second" data-switch-find onClick={() => { onClose(); setState(s => ({ ...s, tab: "find", artist: null, findMode: "going" })); }}>Find a festival</button>
    </FieldSheet>
  );
}

// ── Passport ───────────────────────────────────────────────────────────────
// On Me: one stamp for every festival you marked, been first, each its own
// drawn place under its own sky (a festival with no print uses its photo).
// A stamp opens that festival on Home, where everything else about it is.
function MePassport({ setState }) {
  const [all, setAll] = React.useState(false), first = usePlurskyWide() ? 6 : 4;
  React.useState(seedBeenFestivals);
  useHomeMarks();
  const [index] = useHistorical("index.json");
  const { items } = _homeContext(index.data);
  const been = items.filter(i => i.kind === "been"), list = [...been, ...items.filter(i => i.kind === "going")];
  const add = () => setState(s => ({ ...s, tab: "find", artist: null, findMode: "been" }));
  return (
    <section className="hh-pass" data-me-passport={list.length} aria-labelledby="me-passport-h">
      <div className="hh-sect"><h2 id="me-passport-h">Your passport</h2>
        {list.length > 0 && <button type="button" className="hh-link" data-passport-add onClick={add}>Add one</button>}</div>
      {!list.length && (
        <div className="hh-nopass">
          <p>Every festival you’ve been to gets a stamp here.</p>
          <button type="button" className="hh-second" data-passport-add onClick={add}>Add your first</button>
        </div>
      )}
      <div className="hh-stamps">
        {(all ? list : list.slice(0, first)).map(i => (
          <button type="button" key={i.key} className={`pk hh-stamp hh-${i.kind}`} data-sky={festivalPrint(i.id).sky} data-stamp={i.key}
            aria-label={`${i.name}, ${i.kind === "been" ? `been ${i.years.join(", ")}` : `going, ${_homeShortDates(i.entry)}`}`}
            onClick={() => setState(s => ({ ...s, tab: "landing", artist: null, homePick: i.key }))}>
            <b>{i.name}</b>
            <span>{i.kind === "been" ? i.years.join(", ") : `Going · ${npNoBreak(_homeShortDates(i.entry))}`}</span>
            <PrintScene id={i.id} />
          </button>
        ))}
      </div>
      {!all && list.length > first && <button type="button" className="hh-second" data-passport-all onClick={() => setAll(true)}>Show all {list.length}</button>}
    </section>
  );
}
// "3 festivals been to · 2 coming up", under your name on Me.
function MePassportCount() {
  useHomeMarks();
  const { items } = _homeContext(null);
  const been = items.filter(i => i.kind === "been").length, going = items.length - been;
  const words = [been && `${been} festival${been === 1 ? "" : "s"} been to`, going && `${going} coming up`].filter(Boolean).join(" · ");
  return words ? <span className="me-pass-code" data-me-count>{words}</span> : null;
}

// ── Picking ────────────────────────────────────────────────────────────────
// The past festivals people are most likely to have been to come first; the
// rest follow by how many years Plursky holds.
const _HOME_BEEN_FIRST = ["edc-lv", "ultra-miami", "coachella", "lollapalooza", "electric-forest", "lost-lands", "edc-orlando", "hard-summer", "acl", "escape-halloween", "lights-all-night", "tomorrowland"];
function homeBeenList(index, now) {
  const by = new Map(), today = new Date(now).toISOString().slice(0, 10);
  const add = (series, name, year) => { const x = by.get(series) || { series, name, years: [] }; if (!x.years.includes(year)) x.years.push(year); by.set(series, x); };
  for (const e of index ? _histListedEditions(index) : []) {
    const last = (e.days || []).map(d => d.date).filter(Boolean).sort().pop();
    if (last ? last < today : e.year < +today.slice(0, 4)) add(e.festivalId, e.festivalName, e.year);
  }
  for (const f of _homeRegistry()) {
    const y = _homeYear(f.config.id);
    if (y && _homePhase(f, now) === "ended") add(_homeSeries(f.config.id), _homeName(f.config.name), y);
  }
  const rank = s => { const i = _HOME_BEEN_FIRST.indexOf(s); return i < 0 ? 99 : i; };
  return [...by.values()].map(x => ({ ...x, years: x.years.sort((a, b) => b - a) }))
    .sort((a, b) => rank(a.series) - rank(b.series) || b.years.length - a.years.length || a.name.localeCompare(b.name))
    .map(x => ({ ...x, key: `been:${x.series}`, kind: "been", id: `${x.series}-${x.years[0]}`, year: x.years[0], entry: null }));
}
// Years marked for a series, a festival you were going to and that has ended included.
function _homeBeenYears(series, marks, now) {
  const it = homeItems({ savedIds: marks.saved, been: marks.been, index: null, now }).find(i => i.kind === "been" && i.series === series);
  return it ? it.years : [];
}
function _homeSetBeen(series, years, now) {
  // Taking a year off also takes off the old "going" that put it there.
  for (const id of readSavedFestivals()) {
    const f = _homeSeries(id) === series && _homeRegistry().find(x => x.config.id === id);
    if (f && _homePhase(f, now) === "ended" && !years.includes(_homeYear(id))) unsaveFestival(id);
  }
  setBeenYears(series, years);
}
function HomeYears({ item, on, now }) {
  const [all, setAll] = React.useState(false);
  React.useEffect(() => { setAll(false); }, [item.series]);
  const shown = all ? item.years : [...new Set([...item.years.slice(0, 3), ...on])].sort((a, b) => b - a);
  const flip = y => _homeSetBeen(item.series, on.includes(y) ? on.filter(x => x !== y) : [...on, y], now);
  return (
    <div className="hh-years" data-home-years={item.series} role="group" aria-label={`Which years of ${item.name}?`}>
      <b>Which years of {item.name}?</b>
      <div>
        {shown.map(y => <button type="button" key={y} aria-pressed={on.includes(y)} onClick={() => flip(y)}>{y}</button>)}
        {shown.length < item.years.length && <button type="button" aria-expanded="false" onClick={() => setAll(true)}>Earlier</button>}
      </div>
    </div>
  );
}
function HomeSearch({ q, setQ }) {
  const [placeholder, ref] = useFittedPlaceholder("Search festivals", "Search");
  return (
    <label className="hh-search">{_hhIcon(_HH_ICONS.search)}
      <input ref={ref} data-landing-search type="search" value={q} onChange={e => setQ(e.target.value)} aria-label="Search festivals" placeholder={placeholder} /></label>
  );
}

// Find: every festival, by month and place, with both marks.
function FindFestivalScreen({ state, setState }) {
  const marks = useHomeMarks();
  const [res] = useHistorical("index.json");
  const [mode, setMode] = React.useState(state.findMode || "going");
  const [q, setQ] = React.useState("");
  const [region, setRegion] = React.useState("all");
  const [month, setMonth] = React.useState("any");
  const [ask, setAsk] = React.useState(null);
  const now = Date.now(), plus = !!window._isPlusSub?.(), term = q.trim();
  const reg = _homeRegistry();
  const ordered = typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg;
  const phase = f => _homePhase(f, now);
  const ahead = ordered.filter(f => phase(f) !== "ended");
  const dated = ahead.filter(f => phase(f) !== "tba");
  const inRegion = f => region === "all" || _festivalRegion(f) === region;
  const regions = _LANDING_REGIONS.map(r => ({ ...r, n: dated.filter(f => _festivalRegion(f) === r.id).length })).filter(r => r.n);
  const months = [...new Set(dated.map(_festivalMonthKey).filter(Boolean))].sort()
    .map(k => ({ k, n: dated.filter(f => _festivalMonthKey(f) === k && inRegion(f)).length })).filter(m => m.n);
  const list = ahead.filter(f => (!term || billedNameMatches(`${f.config.name} ${f.config.location || ""}`, term))
    && inRegion(f) && (month === "any" || _festivalMonthKey(f) === month));
  const been = homeBeenList(res.data, now).filter(x => !term || billedNameMatches(x.name, term));
  const go = key => setState(s => ({ ...s, tab: "landing", homePick: key, artist: null }));
  const tapBeen = x => {
    const years = _homeBeenYears(x.series, marks, now);
    _homeSetBeen(x.series, years.length ? [] : [x.years[0]], now);
    setAsk(years.length ? null : x.series);
  };
  const asked = mode === "been" && been.find(x => x.series === ask);
  const sub = f => {
    const st = _landingFestivalState(f, now, plus);
    return [_homeShortDates(f), st.upsell ? "Early access · Plursky+" : phase(f) === "live" ? "On now" : _homePlace(f)].filter(Boolean).join(" · ");
  };
  return (
    <ScreenFrame bg="var(--paper)">
      <div className="hh hh-find" data-home-find={mode}>
        <div className="hh-sheet hh-findtop">
          <header className="hh-head"><button type="button" className="hh-ib" aria-label="Back to Home" onClick={() => setState(s => ({ ...s, tab: "landing", artist: null }))}>{_hhIcon(_HH_ICONS.back)}</button><h1>Find a festival</h1></header>
          <HomeSearch q={q} setQ={setQ} />
          <div className="hh-seg" role="group" aria-label="Which festivals">
            <button type="button" data-home-mode="going" aria-pressed={mode === "going"} onClick={() => setMode("going")}>I’m going</button>
            <button type="button" data-home-mode="been" aria-pressed={mode === "been"} onClick={() => setMode("been")}>I’ve been</button>
          </div>
          {mode === "going" && !term && (
            <div data-landing-finder>
              <div className="hh-chips" role="group" aria-label="Month">
                <button type="button" aria-pressed={month === "any"} onClick={() => setMonth("any")}>All</button>
                {months.map(m => <button type="button" key={m.k} data-landing-month={m.k} data-n={m.n} aria-pressed={month === m.k} onClick={() => setMonth(month === m.k ? "any" : m.k)}>{_MONTH_SHORT[+m.k.slice(5) - 1]}{+m.k.slice(0, 4) > new Date(now).getFullYear() + 1 ? ` ’${m.k.slice(2, 4)}` : ""}</button>)}
              </div>
              <div className="hh-chips" role="group" aria-label="Region">
                <button type="button" data-n={dated.length} aria-pressed={region === "all"} onClick={() => { setRegion("all"); setMonth("any"); }}>Everywhere</button>
                {regions.map(r => <button type="button" key={r.id} data-landing-region={r.id} data-n={r.n} aria-pressed={region === r.id} onClick={() => { setRegion(region === r.id ? "all" : r.id); setMonth("any"); }}>{r.label}</button>)}
              </div>
            </div>
          )}
        </div>
        <ScrollBody style={{ padding: "4px 0 28px" }}>
          <div className="hh-sheet hh-list">
            {mode === "going" ? list.map((f, i) => { const it = _homeItem(f, "peek"); return (
              <HomeTile key={it.key} row={it.id} item={it} sub={sub(f)} mark="going" eager={i < 6} on={marks.saved.includes(it.id)} onMark={() => toggleSavedFestival(it.id)} onOpen={() => go(it.key)} />
            ); }) : been.map((x, i) => { const ys = _homeBeenYears(x.series, marks, now); return (
              <HomeTile key={x.key} item={x} sub={ys.length ? ys.join(", ") : `${x.years.length} ${x.years.length === 1 ? "year" : "years"}`} mark="been" eager={i < 6} on={ys.length > 0} onMark={() => tapBeen(x)}
                onOpen={() => { if (ys.length) go(x.key); else tapBeen(x); }} />
            ); })}
          </div>
          {(mode === "going" ? list : been).length === 0 && <p className="hh-none">{mode === "been" && res.status === "loading" ? "Loading past festivals…" : term ? `No festival matches “${term}”.` : "No festival listed there yet."}</p>}
        </ScrollBody>
        {asked && <div className="hh-foot2"><HomeYears item={asked} on={_homeBeenYears(asked.series, marks, now)} now={now} /></div>}
      </div>
    </ScreenFrame>
  );
}

// ── First visit ────────────────────────────────────────────────────────────
// Welcome, where you have been, where you are going, Home. On the iPhone "Find
// them in my photos" runs the library scan (OnbScanStep, app.jsx) right there.
// A visitor who arrived on a link goes on to the screen it named.
function OnboardingModal({ onDone, setState, state }) {
  const native = React.useMemo(() => onbScanAvailable(), []);
  const wide = usePlurskyWide();
  const [page, setPage] = React.useState("welcome");
  const [q, setQ] = React.useState("");
  const [all, setAll] = React.useState(false);
  const [ask, setAsk] = React.useState(null);
  const marks = useHomeMarks();
  const [res, retry] = useHistorical("index.json");
  const found = React.useRef(null);
  const arrivedAt = React.useRef(state && !["home", "landing"].includes(state.tab) ? state.tab : null);
  const now = Date.now();
  const to = p => { setPage(p); setQ(""); setAll(false); setAsk(null); };
  const finish = () => {
    try { localStorage.setItem("onboarded", ONBOARD_VERSION); } catch {}
    if (found.current) { _pastScanHandoffSet(found.current); setState(s => ({ ...s, tab: "memories", artist: null })); }
    else if (!arrivedAt.current && !(state && state.artist)) setState(s => ({ ...s, tab: state && state.tab === "home" ? "home" : homeBootTab(), homePick: null }));
    onDone();
  };
  const term = q.trim();
  const reg = _homeRegistry();
  const ahead = (typeof _sortFestivalsForSwitcher === "function" ? _sortFestivalsForSwitcher(reg, now) : reg).filter(f => ["live", "upcoming"].includes(_homePhase(f, now)));
  const been = homeBeenList(res.data, now).filter(x => !term || billedNameMatches(x.name, term));
  const going = ahead.filter(f => !term || billedNameMatches(`${f.config.name} ${f.config.location || ""}`, term));
  const isBeen = page === "been";
  const list = isBeen ? been : going;
  const shown = all || term ? list : list.slice(0, wide ? 24 : 12);
  const nBeen = homeItems({ savedIds: marks.saved, been: marks.been, index: null, now }).filter(i => i.kind === "been").length;
  const nGoing = ahead.filter(f => marks.saved.includes(f.config.id)).length;
  const asked = isBeen && been.find(x => x.series === ask);
  const wrap = (cls, kids) => (
    <div role="dialog" aria-modal="true" aria-label="Welcome to Plursky" data-onb={page} className={`hh hh-onb ${cls}`}>{kids}</div>
  );
  if (page === "welcome") return wrap("hh-welcome media-scope", (
    <>
      <img className="hh-sun" src="./first-visit-sun.webp" alt="" width="638" height="768" decoding="async" fetchpriority="high" />
      <div className="hh-words">
        <PlurskyLogo height={26} />
        <h1 data-fit-words data-fit-min="28">All your festivals, in one place.</h1>
        <p>Tap the ones you’ve been to and the ones you’re going to. Plursky sets up the rest.</p>
        <button type="button" className="hh-cta" data-onb-start onClick={() => to("been")}>Pick my festivals</button>
        <button type="button" className="hh-second" data-onb-skip onClick={finish}>Just look around</button>
      </div>
    </>
  ));
  if (page === "scan") return wrap("", <OnbScanStep native={native} auto
    onFound={(result, years) => { found.current = result; addBeenEditions(years.map(y => y.id)); to("been"); }}
    onNext={() => to("been")} />);
  return wrap("", (
    <>
      <div className="hh-sheet hh-steps">
        <button type="button" className="hh-ib" aria-label="Back" onClick={() => to(isBeen ? "welcome" : "been")}>{_hhIcon(_HH_ICONS.back)}</button>
        <span className="hh-bar" role="img" aria-label={`Step ${isBeen ? 1 : 2} of 2`}><i className="on" /><i className={isBeen ? "" : "on"} /></span>
        <button type="button" className="hh-link" data-onb-skip onClick={() => (isBeen ? to("going") : finish())}>Skip</button>
      </div>
      <div className="hh-scroll" key={page}>
        <div className="hh-sheet hh-pickbody">
          <h1>{isBeen ? "Where have you been?" : "Where are you going next?"}</h1>
          <p>{isBeen ? "Tap every one you remember." : "Tap any that are on your list. You can change this any time."}</p>
          {isBeen && !found.current && (native
            ? <button type="button" className="hh-scan" data-onb-scan-start onClick={() => to("scan")}>{_hhIcon(_HH_ICONS.photo)}<span><b>Find them in my photos</b><span>Checks back to 2010. Your iPhone asks first.</span></span>{_hhIcon(_HH_ICONS.right)}</button>
            : <a className="hh-scan" data-onb-scan-app href={PLURSKY_APP_STORE_URL} target="_blank" rel="noopener">{_hhIcon(_HH_ICONS.photo)}<span><b>Find them in your photos</b><span>The iPhone app checks back to 2010.</span></span>{_hhIcon(_HH_ICONS.right)}</a>)}
          {isBeen && found.current && <p className="hh-foundline" role="status">Found in your photos and marked below. They go into Memories when you finish.</p>}
          {(all || !isBeen) && <HomeSearch q={q} setQ={setQ} />}
          <div className="hh-grid">
            {shown.map((x, i) => {
              if (!isBeen) { const it = _homeItem(x, "peek"); return <HomeTile key={it.key} item={it} sub={_homeShortDates(x)} mark="going" eager={i < 9} on={marks.saved.includes(it.id)} onMark={() => toggleSavedFestival(it.id)} />; }
              const ys = _homeBeenYears(x.series, marks, now);
              return <HomeTile key={x.key} item={x} sub={ys.length ? ys.join(", ") : null} mark="been" eager={i < 9} on={ys.length > 0}
                onMark={() => { _homeSetBeen(x.series, ys.length ? [] : [x.years[0]], now); setAsk(ys.length ? null : x.series); }} />;
            })}
          </div>
          {!list.length && (isBeen && res.status === "error"
            ? <button type="button" className="hh-second" onClick={retry}>Past festivals didn’t load. Try again</button>
            : <p className="hh-none">{isBeen && res.status === "loading" ? "Loading past festivals…" : `No festival matches “${term}”.`}</p>)}
          {shown.length < list.length && <button type="button" className="hh-second" data-onb-all onClick={() => setAll(true)}>Show more festivals</button>}
        </div>
      </div>
      <div className="hh-foot2">
        {asked && <HomeYears item={asked} on={_homeBeenYears(asked.series, marks, now)} now={now} />}
        {isBeen ? <button type="button" className="hh-cta" data-onb-next onClick={() => to("going")}>{nBeen ? `Next (${nBeen} picked)` : "None yet, next"}</button>
          : <button type="button" className="hh-cta" data-onb-done onClick={finish}>{nGoing ? `Done (${nGoing} picked)` : "Nothing yet, finish"}</button>}
      </div>
    </>
  ));
}
