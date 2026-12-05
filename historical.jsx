// historical.jsx — Past Festivals: the public library of past editions.
//
// A read-only archive of what each festival officially printed, built by
// scripts/historical/build-editions.mjs from archived official schedules. It
// is NOT the personal Festival Archive in spotify.jsx (what YOU caught); it
// never touches saved sets, notifications, the live clock or the active
// festival. Nothing here is precached: the index and each edition load on
// demand, and the service worker's network-first own-origin cache keeps the
// ones a user has opened.
//
// Billing and stage names render exactly as printed (founder ruling), and a
// closing set printed with only a start shows no invented end. A day the
// archive cannot time (ACL 2017's Weekend 2) shows its lineup with "Time not
// confirmed", never a guessed time, under the edition's dated note.

const _HIST_BASE = "data/historical/";
const _histCache = {};

function _histFetch(path) {
  if (!_histCache[path]) {
    _histCache[path] = fetch(_HIST_BASE + path).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    }).catch(e => { delete _histCache[path]; throw e; });
  }
  return _histCache[path];
}

function useHistorical(path) {
  const [res, setRes] = React.useState({ status: "loading" });
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    if (!path) { setRes({ status: "error" }); return () => { live = false; }; }
    setRes({ status: "loading" });
    _histFetch(path).then(data => { if (live) setRes({ status: "ready", data }); })
      .catch(() => { if (live) setRes({ status: "error" }); });
    return () => { live = false; };
  }, [path, attempt]);
  return [res, () => setAttempt(a => a + 1)];
}

// "Weekend 1 · Friday" → group "Weekend 1", day "Friday". A plain "Friday"
// has no group, so single-weekend festivals get one row of day tabs.
function _histDayParts(d) {
  const i = (d.label || "").lastIndexOf(" · ");
  return i < 0 ? { group: "", name: d.label || `Day ${d.day}` } : { group: d.label.slice(0, i), name: d.label.slice(i + 3) };
}

function _histDate(ymd, opts) {
  try { return new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", ...opts }); } catch { return ymd; }
}

function _histDateRange(days) {
  if (!days?.length) return "";
  const a = days[0].date, b = days[days.length - 1].date;
  const md = { month: "short", day: "numeric" };
  if (a === b) return `${_histDate(a, md)}, ${a.slice(0, 4)}`;
  if (a.slice(0, 7) === b.slice(0, 7)) return `${_histDate(a, md)}–${+b.slice(8)}, ${a.slice(0, 4)}`;
  return `${_histDate(a, md)} – ${_histDate(b, md)}, ${a.slice(0, 4)}`;
}

// Minutes into the festival day: a 01:30 set belongs after 23:00, not before
// noon, so anything before the edition's rolloverHour sorts past midnight.
function _histMinutes(t, rollover) {
  const [h, m] = (t || "").split(":").map(Number);
  if (isNaN(h)) return Infinity;
  return (h < (rollover ?? 6) ? h + 24 : h) * 60 + (m || 0);
}

const _histFold = s => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function _histBack(state, setState) {
  // Opened straight from a festival (its Home, or its switcher row): back
  // returns there, not to the library the user never saw.
  if (state.pastEdition && state.pastDirect && window._popNav) {
    setState(s => ({ ...s, pastEdition: null, pastDirect: false, pastBefore: null }));
    window._popNav();
  } else if (state.pastEdition) setState(s => ({ ...s, pastEdition: null, pastBefore: null }));
  else if (window._popNav) window._popNav();
  else setState(s => ({ ...s, tab: "home" }));
}

function _HistHeader({ title, sub, onBack, right }) {
  return (
    <div style={{ padding: "8px 8px 0 8px", display: "flex", alignItems: "flex-start", gap: 4 }}>
      <button onClick={onBack} aria-label="Back" style={fieldIconBtn}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
      </button>
      <div style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
        {sub && <div className="duo-label duo-ink3" style={{ marginBottom: 6 }}>{sub}</div>}
        <h1 className="duo-title" style={{ margin: 0, overflowWrap: "anywhere" }}>{title}</h1>
      </div>
      {right}
    </div>
  );
}

function _HistStatus({ res, retry, what }) {
  if (res.status === "loading") return <p role="status" className="duo-body-s duo-ink2" style={{ margin: "24px 20px", fontWeight: 400 }}>Loading {what}…</p>;
  return (
    <div role="status" className="duo-card" style={{ margin: "24px 16px", padding: 16, display: "grid", gap: 12 }}>
      <p className="duo-body" style={{ margin: 0, color: "var(--ink-2)" }}>Couldn't load {what}. Past festivals need a connection the first time you open them.</p>
      <FieldButton kind="secondary" onClick={retry}>Try again</FieldButton>
    </div>
  );
}

// ── Past editions of ONE festival ────────────────────────────────────
// A registry entry's id carries its own year ("coachella-2027"). Its past
// editions are the library editions of the same festival (the id without the
// year) from EARLIER years only, newest first: a 2026 look-back can never
// sit under, or be labelled as, the 2027 entry it hangs off.
// An edition that never ran (status "canceled", e.g. Nocturnal Wonderland 2024)
// is never offered: the build already leaves it out of index.json, and this
// guard keeps a stale or hand-served index from listing it either.
function _histListedEditions(index) {
  return ((index && index.editions) || []).filter(e => e.status !== "canceled");
}

function pastEditionsOf(index, configId) {
  const m = /^(.*)-(\d{4})$/.exec(configId || "");
  if (!m || !index) return [];
  const [, base, year] = m;
  return _histListedEditions(index).filter(e => e.festivalId === base && e.year < +year).sort((a, b) => b.year - a.year);
}

function usePastEditions(configId) {
  const [res, retry] = useHistorical("index.json");
  return { status: res.status, editions: res.status === "ready" ? pastEditionsOf(res.data, configId) : [], retry };
}

// The library index for callers outside this file (the festival switcher),
// or null until it loads or when it cannot: a caller then shows nothing.
function usePastEditionIndex() {
  const [res] = useHistorical("index.json");
  return res.status === "ready" ? res.data : null;
}

// before: the year of the festival it was opened from, when it was opened as
// that festival's look-back. The page then never offers that year or a later
// one in its year ribbon, just as the look-back itself never does.
function openPastEdition(id, before) {
  (window._pushNav || (() => {}))({ tab: "past", pastEdition: id, pastDirect: true, pastBefore: before || null, artist: null });
}

// The one-line summary a past edition row carries: dates, then what the
// official record holds. A lineup-only edition says its times are not
// verified instead of showing an empty schedule.
// "Heineken House (both weekends) and Do Lab (Weekend 1)".
function _histMissingList(missing) {
  const parts = missing.map(m => `${m.stage} (${m.when})`);
  return parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

// Where an edition not read from the festival's archived pages came from:
// "unofficial, from Clashfinder (fan-made)", or, for the festival's own
// timetable read after the fact, "from <site>, read in 2026".
function _histUnofficialTag(u) {
  return u.kind === "festival_site" ? `from ${u.name}` : `unofficial, from ${u.name}`;
}

function pastEditionLine(e) {
  const what = e.completeness === "lineup_only"
    ? `${e.counts.artists} artists · ${e.unofficialSource ? _histUnofficialTag(e.unofficialSource) : "set times not verified"}`
    : `${e.counts.sets} sets · ${e.counts.stages} stages${e.completeness === "selected_stages" ? " · selected stages" : ""}${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}`;
  return `${_histDateRange(e.days)} · ${what}`;
}

// Home's "Past editions" section for the active festival. Renders nothing
// until the library answers, and nothing when this festival has no edition:
// no empty year card pretends an edition exists.
function PastEditionsSection({ festivalId }) {
  const { editions } = usePastEditions(festivalId);
  const before = +((/-(\d{4})$/.exec(festivalId || "") || [])[1]) || null;
  if (!editions.length) return null;
  return (
    <section aria-labelledby="past-editions-h" style={{ padding: "0 20px" }}>
      <h2 id="past-editions-h" className="duo-sect" style={{ marginBottom: 4 }}>Past editions</h2>
      {editions.map(e => (
        <button key={e.id} onClick={() => openPastEdition(e.id, before)} style={{
          width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 64, padding: "10px 0",
          background: "transparent", border: "none", borderBottom: "1px solid var(--line)",
          color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: "pointer",
        }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, lineHeight: "22px", fontWeight: 600 }}>Look back: {e.year}</div>
            <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>{pastEditionLine(e)}</div>
          </div>
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 L15 12 L9 18"/></svg>
        </button>
      ))}
    </section>
  );
}

function PastFestivalsScreen({ state, setState }) {
  if (state.pastEdition) return <HistoricalEditionView key={state.pastEdition} state={state} setState={setState} />;
  return <_HistLibrary state={state} setState={setState} />;
}

function _HistLibrary({ state, setState }) {
  const [res, retry] = useHistorical("index.json");
  const editions = res.status === "ready" ? _histListedEditions(res.data) : [];
  const years = [...new Set(editions.map(e => e.year))].sort((a, b) => b - a);
  // Years the photo scan filed photos under whose lineup is not in the
  // library yet (EDC Las Vegas 2019, Das Energi): listed so those photos have
  // a home. The calendar is only fetched when there is such a year.
  const photoYears = React.useMemo(() => [..._histMomentEditionIds()], []);
  const listed = new Set(editions.map(e => e.id));
  const needCal = res.status === "ready" && photoYears.some(id => !listed.has(id));
  const [cal, setCal] = React.useState(null);
  React.useEffect(() => {
    if (!needCal) return;
    let live = true;
    _histFetch("scan-calendar.json").then(d => { if (live) setCal(d); }).catch(() => {});
    return () => { live = false; };
  }, [needCal]);
  const photoOnly = ((cal && cal.editions) || []).filter(e => photoYears.includes(e.id) && !listed.has(e.id))
    .sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  return (
    <Screen>
      <_HistHeader title="Past festivals" sub="Past schedules · every source named" onBack={() => _histBack(state, setState)} />
      <ScrollBody style={{ padding: "8px 20px 94px" }}>
        <p style={{ margin: "0 0 8px", fontSize: 15, lineHeight: "21px", color: "var(--text-2)", maxWidth: "60ch" }}>
          Every lineup and set time as each festival printed it. Where we have no official lineup, a year may come from a fan-made timetable or an article, and says so. Read-only; nothing here changes your plan.
        </p>
        {res.status !== "ready" && <_HistStatus res={res} retry={retry} what="past festivals" />}
        {photoOnly.length > 0 && (
          <section data-photo-only-years style={{ marginTop: 16 }}>
            <h2 className="duo-sect" style={{ margin: "0 0 4px" }}>Your photos from other years</h2>
            {photoOnly.map(e => (
              <button key={e.id} onClick={() => setState(s => ({ ...s, pastEdition: e.id }))} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 64, padding: "10px 0",
                background: "transparent", border: "none", borderBottom: "1px solid var(--line)",
                color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: "pointer",
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="duo-headline">{e.name}</div>
                  <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{_histDateRange(e.days)} · lineup not added yet</div>
                </div>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 L15 12 L9 18"/></svg>
              </button>
            ))}
          </section>
        )}
        {years.map(y => (
          <section key={y} style={{ marginTop: 16 }}>
            <h2 className="duo-sect" style={{ margin: "0 0 4px" }}>{y}</h2>
            {editions.filter(e => e.year === y).map(e => (
              <button key={e.id} onClick={() => setState(s => ({ ...s, pastEdition: e.id }))} style={{
                width: "100%", display: "flex", alignItems: "center", gap: 12, minHeight: 72, padding: "10px 0",
                background: "transparent", border: "none", borderBottom: "1px solid var(--line)",
                color: "var(--ink)", textAlign: "left", fontFamily: "inherit", cursor: "pointer",
              }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="duo-headline">{e.festivalName}</div>
                  <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{_histDateRange(e.days)}</div>
                  <div className="duo-data-s duo-ink2" style={{ marginTop: 3 }}>
                    {e.completeness === "lineup_only"
                      ? `${e.counts.artists} artists · lineup only${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}`
                      : `${e.days.length} days · ${e.counts.stages} stages · ${e.counts.sets} sets${e.completeness === "selected_stages" ? " · selected stages" : ""}${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}`}
                  </div>
                </div>
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-3)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6 L15 12 L9 18"/></svg>
              </button>
            ))}
          </section>
        ))}
      </ScrollBody>
    </Screen>
  );
}

const _HIST_METHOD = {
  structured_html: "Read from the festival's official set-times pages",
  official_lineup_html: "Read from the festival's official lineup page (its set times were never archived)",
  official_image_transcription: "Transcribed from the festival's official schedule graphics, checked block by block",
  official_sources: "From the festival's official set-times pages and schedule graphics, checked row by row",
};
// An unofficial source's kind, in the words the About sheet uses ("From …").
const _HIST_UNOFFICIAL = {
  fan_timetable: n => `a fan-made timetable on ${n}`, press: n => `an article on ${n}`, wikipedia: () => "Wikipedia",
  social: n => `a post on ${n}`, poster: n => `a lineup poster found on ${n}`,
  festival_site: n => `the festival's own timetable on ${n}`,
};

// When a live_dataset edition's schedule was read ("Aug 28, 2026", or
// "May 2026" where the app's data records only the month).
function _histLiveRead(p) {
  const at = p?.extractionMethod === "live_dataset" ? p.sources?.scheduleSource?.observedAt || "" : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(at)) return _histDate(at, { month: "short", day: "numeric", year: "numeric" });
  if (/^\d{4}-\d{2}$/.test(at)) return _histDate(`${at}-15`, { month: "short", year: "numeric" });
  return "";
}

function _HistProvenance({ edition, onClose }) {
  const p = edition.provenance || {};
  const stamp = ts => ts && /^\d{8}/.test(ts) ? _histDate(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`, { month: "short", day: "numeric", year: "numeric" }) : "";
  const dayLabel = n => edition.days.find(d => d.day === n)?.label || `Day ${n}`;
  const link = { color: "var(--signal-ink)", overflowWrap: "anywhere" };
  if (p.extractionMethod === "live_dataset") {
    // The schedule the app showed while the festival was on, kept after it.
    // Say where that schedule was read, and plainly when it wasn't the
    // festival's own pages.
    const s = p.sources?.scheduleSource || {};
    let site = "";
    try { site = new URL(s.url).hostname.replace(/^www\./, ""); } catch {}
    const read = _histLiveRead(p);
    const n = (p.unconfirmed || []).length;
    return (
      <FieldSheet title="About this schedule" onClose={onClose}>
        <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
          <p data-live-dataset-source style={{ margin: 0, color: "var(--text-2)" }}>
            This is the {edition.year} schedule Plursky showed while the festival was on, kept here now that it's over. {s.official ? "It was read from the festival's own schedule." : `It was read from ${site || "another site"}, not the festival's own pages.`} Artist and stage names appear as that schedule printed them. Non-music activities are left out.{n ? ` ${n} ${n === 1 ? "set" : "sets"} with no confirmed time ${n === 1 ? "is" : "are"} left out.` : ""}
          </p>
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>Source</div>
            {s.official && s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer" style={link}>{site}</a> : <div>{site}</div>}
            {read && <div style={{ fontSize: 13, color: "var(--text-2)" }}>read {read}</div>}
          </div>
        </div>
      </FieldSheet>
    );
  }
  if (p.unofficial) {
    // Not the festival's own: say where it came from, plainly, before anything else.
    const s = p.source || {}, site = (s.publisher || s.site || "").replace(/^www\./, "");
    const from = (_HIST_UNOFFICIAL[s.kind] || (n => n))(s.kind === "fan_timetable" && s.site === "clashfinder.com" ? "Clashfinder" : site);
    const day = d => d ? _histDate(d, { month: "short", day: "numeric", year: "numeric" }) : "";
    // An unofficial schedule keeps the times its source printed; a lineup has none.
    const timed = edition.sets?.length > 0;
    return (
      <FieldSheet title={timed ? "About this schedule" : "About this lineup"} onClose={onClose}>
        <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
          {timed ? (
            <p data-unofficial-source style={{ margin: 0, color: "var(--text-2)" }}>
              {s.kind === "festival_site"
                ? `From ${from}, read in ${(s.fetchedAt || "").slice(0, 4) || "a later year"} rather than archived at the time.`
                : `Unofficial: set times from ${from}, not the festival's own pages. Plursky has no official ${edition.year} schedule, so this one is used instead.`} Artist names, stages and times appear as the source printed them, and non-music activities are left out.
            </p>
          ) : (
            <p data-unofficial-source style={{ margin: 0, color: "var(--text-2)" }}>
              Unofficial: from {from}, not the festival's own pages. Plursky has no official {edition.year} lineup, so this one is used instead.{s.scope === "partial" ? " It names only part of the lineup." : ""}{edition.undated ? " It prints no days, so acts are not split by day." : ""} Artist names appear as the source printed them. Set times are not shown, and non-music activities are left out.
            </p>
          )}
          {(p.cancelledDays || []).map(c => (
            <p key={c.date} data-cancelled-day={c.date} style={{ margin: 0, color: "var(--text-2)" }}>
              {c.weekday}, {day(c.date)} was cancelled ({c.reason}), so the acts billed for it are left out. <a href={c.source?.url} target="_blank" rel="noopener noreferrer" style={link}>{c.source?.publisher || c.source?.site}</a>{c.source?.published ? `, ${day(c.source.published)}` : ""}
            </p>
          ))}
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>Source</div>
            <a href={s.url} target="_blank" rel="noopener noreferrer" style={link}>{s.title || site}</a>
            <div style={{ fontSize: 13, color: "var(--text-2)" }}>{[site, s.published && `published ${day(s.published)}`, s.fetchedAt && `read ${day(s.fetchedAt)}`].filter(Boolean).join(" · ")}</div>
          </div>
        </div>
      </FieldSheet>
    );
  }
  return (
    <FieldSheet title="About this schedule" onClose={onClose}>
      <div style={{ display: "grid", gap: 14, fontSize: 15, lineHeight: "21px" }}>
        <p style={{ margin: 0, color: "var(--text-2)" }}>
          {_HIST_METHOD[p.extractionMethod] || "From the festival's official schedule"}{p.extractionMethod === "official_sources"
            ? ". Pages are as archived by the Wayback Machine. Where the festival's own copy was not archived, its official graphic is a re-hosted copy, named below. "
            : ", as archived by the Wayback Machine. "}
          Artist and stage names appear exactly as printed{(p.captures || []).some(c => c.stagesAs) ? ", except where a source notes otherwise" : ""}. Non-music activities are left out.
        </p>
        {p.official && <div><div style={{ fontSize: 13, color: "var(--text-2)" }}>Official source</div><div style={{ overflowWrap: "anywhere" }}>{p.official.replace(/^https?:\/\//, "")}</div></div>}
        {(p.captures || []).length > 0 && (
          <div>
            <div style={{ fontSize: 13, color: "var(--text-2)", marginBottom: 4 }}>{p.extractionMethod === "official_sources" ? "Sources" : "Archived captures"}</div>
            {(p.captures || []).map((c, i, all) => {
              // A day with several graphics from one post numbers them, so
              // three "Official graphic" rows can be told apart.
              const same = all.filter(x => x.kind === "graphic" && x.day === c.day);
              const nth = same.length > 1 ? ` ${same.indexOf(c) + 1} of ${same.length}` : "";
              return (
              <div key={i} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div style={{ fontWeight: 600 }}>{c.day ? dayLabel(c.day) : "All days"}</div>
                {c.archivedUrl && <a href={c.archivedUrl} target="_blank" rel="noopener noreferrer" style={link}>{c.page === "lineup" ? "Lineup page" : "Set-times page"} · {stamp(c.captureTimestamp)}</a>}
                {c.imageArchivedUrl && <div><a href={c.imageArchivedUrl} target="_blank" rel="noopener noreferrer" style={link}>Schedule graphic · {stamp(c.imageCapture)}</a></div>}
                {c.pageArchivedUrl && <div><a href={c.pageArchivedUrl} target="_blank" rel="noopener noreferrer" style={link}>Schedule page · {stamp(c.pageCapture)}</a></div>}
                {c.kind === "graphic" && <div><a href={c.foundAt} target="_blank" rel="noopener noreferrer" style={link}>Official graphic{nth} · {c.rehostedBy} · {c.published ? stamp(c.published.replace(/-/g, "")) : "no printed date"}</a></div>}
                {c.stagesAs && <div style={{ fontSize: 13, color: "var(--text-2)", marginTop: 2 }}>This graphic styles its stage names {Object.keys(c.stagesAs).join(", ")}; they are shown as the festival's other days print them.</div>}
              </div>
              );
            })}
          </div>
        )}
      </div>
    </FieldSheet>
  );
}

function _HistChip({ on, onClick, children, label }) {
  return (
    <button onClick={onClick} aria-pressed={on} aria-label={label} className="duo-chip"><span>{children}</span></button>
  );
}

// ── Your photos from this edition (2026-11-07) ──────────────────────
// Moments the library scan ("Scan past festivals" in Memories) filed under
// this edition's id. Read from the same local store Memories uses; a moment
// stamped with an edition id is never on a live festival's screens, so this
// is where it shows. The act line comes from THIS edition's printed lineup,
// and a photo the matcher could not place says so instead of guessing.
// _histEditionMoments (photo-tag.jsx) reads the moment store; this archive
// module stays read-only and never touches storage itself.

function _HistPhotoTile({ moment, actName, guess }) {
  const thumb = useMomentThumb(moment);
  return (
    <li data-edition-photo style={{ flex: "0 0 auto", width: 112 }}>
      <div style={{ width: 112, height: 112, borderRadius: 12, overflow: "hidden", background: "var(--paper-2)" }}>
        <_ThumbMedia moment={moment} thumb={thumb} />
      </div>
      <div data-edition-photo-act={actName ? (guess ? "guess" : "sure") : "none"} style={{ marginTop: 4, fontSize: 12, lineHeight: "16px", color: actName && !guess ? "var(--ink)" : "var(--text-2)", fontWeight: actName && !guess ? 600 : 400, overflowWrap: "anywhere" }}>
        {actName ? (guess ? `Maybe ${actName}` : actName) : "No act matched"}
      </div>
    </li>
  );
}

function _HistYourPhotos({ editionId, artistName }) {
  const moments = React.useMemo(() => _histEditionMoments(editionId), [editionId]);
  if (!moments.length) return null;
  return (
    <section data-edition-your-photos aria-label="Your photos" style={{ display: "grid", gap: 6 }}>
      <h2 style={{ margin: 0, fontSize: 13, lineHeight: "18px", fontWeight: 600, color: "var(--ink)" }}>
        Your photos · {moments.length}
      </h2>
      <ul style={{ listStyle: "none", margin: 0, padding: "0 0 4px", display: "flex", gap: 8, overflowX: "auto" }}>
        {moments.map(m => {
          // A past edition has no stage positions and no saved acts, so when
          // sets overlap the matcher can only offer its nearest-start guess
          // (tagAmbiguous). That guess is labelled as one, never as fact.
          const name = m.artistId ? artistName(m.artistId) : null;
          const guess = !!name && (m.tagAmbiguous || m.tagSuggested);
          return <_HistPhotoTile key={m.id} moment={m} actName={name} guess={guess} />;
        })}
      </ul>
    </section>
  );
}

function HistoricalEditionView({ state, setState }) {
  // The id comes from app state, but only an id the index lists is fetched,
  // so a deep link can never ask for an arbitrary path.
  const [idx, retryIdx] = useHistorical("index.json");
  const meta = idx.status === "ready" ? _histListedEditions(idx.data).find(e => e.id === state.pastEdition) : null;
  const back = () => _histBack(state, setState);
  if (idx.status !== "ready") return <Screen><_HistHeader title="Past festivals" onBack={back} /><_HistStatus res={idx} retry={retryIdx} what="past festivals" /></Screen>;
  if (!meta) return <_HistCalendarYear id={state.pastEdition} back={back} />;
  const listed = _histListedEditions(idx.data);
  // The festival's other years in the library, newest first: the cover's
  // year ribbon switches between them in place (Back still leaves the page).
  // Opened as a festival's look-back, the ribbon stops short of that
  // festival's own year: a look-back never offers its year or a later one.
  const cap = state.pastBefore;
  const years = listed.filter(e => e.festivalId === meta.festivalId && (e.id === meta.id || !cap || e.year < cap)).sort((a, b) => b.year - a.year);
  // A ribbon switch replaces the address rather than adding an entry, so
  // Back still leaves the page in one step.
  const go = id => { if (window._navReplaceNext) window._navReplaceNext(); setState(s => ({ ...s, pastEdition: id })); };
  return <_HistEdition key={meta.id} meta={meta} back={back} years={years} go={go} archiveSize={listed.length} cap={cap} />;
}

// A festival year the photo scan knows (data/historical/scan-calendar.json:
// its dates and venue) but whose lineup is not in the library yet. It shows
// the photos filed under it; once the lineup is added under the same id
// ("das-energi-2019"), the full edition page replaces this one and the same
// photos show there.
function _HistCalendarYear({ id, back }) {
  const [cal, retry] = useHistorical("scan-calendar.json");
  const entry = cal.status === "ready" ? ((cal.data && cal.data.editions) || []).find(e => e.id === id) : null;
  if (cal.status !== "ready") return <Screen><_HistHeader title="Past festivals" onBack={back} /><_HistStatus res={cal} retry={retry} what="past festivals" /></Screen>;
  if (!entry) return <Screen><_HistHeader title="Past festivals" onBack={back} /><p style={{ margin: "24px 20px", color: "var(--text-2)" }}>That edition isn't in the library.</p></Screen>;
  const hasPhotos = _histMomentEditionIds().has(entry.id);
  return (
    <Screen>
      <_HistHeader title={entry.festivalName} sub={String(entry.year)} onBack={back} />
      <ScrollBody style={{ padding: "8px 20px 94px" }}>
        <div data-calendar-year={entry.id} style={{ display: "grid", gap: 8 }}>
          <p data-edition-status style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
            <span style={{ fontWeight: 600, color: "var(--ink)" }}>Past edition</span> · {_histDateRange(entry.days)}{entry.venue ? ` · ${entry.venue}` : ""}
          </p>
          <_HistYourPhotos editionId={entry.id} artistName={() => null} />
          {!hasPhotos && (
            <p style={{ margin: 0, fontSize: 15, lineHeight: "21px", color: "var(--text-2)" }}>
              No photos from this year yet. Scan past festivals in Memories to look for them.
            </p>
          )}
          <p data-calendar-year-note style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", maxWidth: "60ch" }}>
            This year's lineup isn't in Plursky yet. Your photos stay filed under {entry.name} and will sit beside its lineup once it's added.
          </p>
        </div>
      </ScrollBody>
    </Screen>
  );
}

// ── The year cover (2026-12-03) ──────────────────────────────────────
// Each past edition opens as a poster in the Home print's language (paper,
// ink rules, Sora display caps, the stamp and the fold), so a year reads as
// an event, not a spreadsheet. Everything on it is a count of what the
// library holds: the dates and totals from the edition, the bill sized by
// how many festival years in the whole archive list each act (history/
// <festivalId>.json, built by scripts/historical/build-artist-history.mjs),
// and the ribbon of this festival's years. Nothing claims a headline slot or
// a debut: many years are partial lineups, so the caption says what the
// sizing is. If the history file cannot load, the cover keeps everything
// but the bill and "Also here" lines.

// An act's performer keys: a B2B billing is one row with several performers.
const _histKeys = a => (a && a.performers && a.performers.length ? a.performers : a && a.key ? [a.key] : []);

// How often the archive lists the act (its best-booked performer), and the
// years at THIS festival, for a solo act only: a pairing's years would be
// one performer's, read as the pair's.
function _histReach(hist, a) {
  if (!hist || !a) return { n: 0, years: null };
  const keys = _histKeys(a);
  const n = Math.max(0, ...keys.map(k => (hist.artists[k] && hist.artists[k].n) || 0));
  const years = keys.length === 1 && hist.artists[keys[0]] ? hist.artists[keys[0]].y : null;
  return { n, years };
}

// "Also here 2013 · 2015 · 2019", or past four years "Also here 11 other
// years · 2011–2026". Only years the library holds; null when there are none.
function _histAlsoLine(years, year) {
  const other = (years || []).filter(y => y !== year);
  if (!other.length) return null;
  if (other.length <= 4) return `Also here ${[...other].sort((a, b) => a - b).join(" · ")}`;
  return `Also here ${other.length} other years · ${Math.min(...other)}–${Math.max(...other)}`;
}

// The bill: up to 21 solo acts in three sizes (3, 6, 12), most-booked first, ties
// by years at this festival, then name. A thin lineup keeps every act.
function _histBill(edition, hist) {
  if (!edition || !hist) return null;
  // Solo acts only: a pairing ("A B2B B") would be sized by its bigger name
  // and print that name twice. Pairings stay in the full list below.
  const ranked = edition.artists.filter(a => _histKeys(a).length === 1).map(a => {
    const r = _histReach(hist, a);
    return { a, n: r.n, here: (r.years || []).length };
  }).filter(x => x.n > 0)
    .sort((x, y) => y.n - x.n || y.here - x.here || x.a.name.localeCompare(y.a.name));
  if (!ranked.length) return null;
  const top = ranked.slice(0, 21);
  const most = ranked.reduce((m, x) => (x.here > (m ? m.here : 0) ? x : m), null);
  return { xl: top.slice(0, 3), l: top.slice(3, 9), m: top.slice(9, 21), more: edition.artists.length - top.length, most };
}

function _HistCover({ meta, edition, hist, years, go, archiveSize }) {
  const lineupOnly = meta.completeness === "lineup_only";
  const order = [...years].sort((a, b) => a.year - b.year);
  const no = order.findIndex(e => e.id === meta.id) + 1;
  const range = _histDateRange(meta.days);
  const stats = [
    meta.days.length > 1 && [meta.days.length, "Days"],
    meta.counts.stages > 0 && [meta.counts.stages, meta.counts.stages === 1 ? "Stage" : "Stages"],
    lineupOnly || !meta.counts.sets ? [meta.counts.artists, "Acts"] : [meta.counts.sets, "Sets"],
  ].filter(Boolean);
  const bill = _histBill(edition, hist);
  const name = a => a.name;
  const barcode = typeof npBarcode === "function" ? npBarcode(meta.id) : undefined;
  return (
    <div className="np-poster hist-cover" data-edition-cover={meta.id}>
      <div className="np-meta">
        <div>
          <div className="np-mono">Plursky archive</div>
          {no > 0 && <div className="np-mono" style={{ marginTop: 2 }}>No. {String(no).padStart(2, "0")} of {String(order.length).padStart(2, "0")}</div>}
        </div>
        <div className="np-stamp" data-edition-stamp aria-label={lineupOnly ? "Lineup" : "Set times"}>{lineupOnly ? "Lineup" : <>Set<br />times</>}</div>
      </div>
      <div className="hist-titlebox">
        <div className="hist-year" aria-hidden="true">{meta.year}</div>
        <h1 className="hist-fname">{meta.festivalName}<span className="hist-sr"> {meta.year}</span></h1>
        {range && <div className="np-mono-m hist-dates">{range}</div>}
      </div>
      <dl className="hist-stats" data-edition-stats>
        {stats.map(([v, l]) => (
          <div key={l}><dt className="np-mono">{l}</dt><dd>{v.toLocaleString("en-US")}</dd></div>
        ))}
      </dl>
      {bill && (
        <>
          <div className="np-cut"><b>The bill</b><span>{meta.counts.artists.toLocaleString("en-US")} acts</span></div>
          <div className="hist-bill" data-edition-bill>
            {bill.xl.length > 0 && <p className="hist-bill-xl">{bill.xl.map(x => <span key={x.a.id}>{name(x.a)}</span>)}</p>}
            {bill.l.length > 0 && <p className="hist-bill-l">{bill.l.map((x, i) => <React.Fragment key={x.a.id}>{i > 0 && <i aria-hidden="true"> / </i>}<span>{name(x.a)}</span></React.Fragment>)}</p>}
            {bill.m.length > 0 && <p className="hist-bill-m">{bill.m.map((x, i) => <React.Fragment key={x.a.id}>{i > 0 && <i aria-hidden="true"> · </i>}<span>{name(x.a)}</span></React.Fragment>)}</p>}
            {bill.more > 0 && <p className="np-mono hist-bill-more">+ {bill.more.toLocaleString("en-US")} more below</p>}
            <p className="hist-bill-note">Sized by how many of the {archiveSize.toLocaleString("en-US")} festival years in Plursky list each act.</p>
            {bill.most && bill.most.here >= 3 && years.length >= 3 && (
              <p className="hist-bill-most" data-edition-most>
                <span className="np-mono">Most years here</span>
                <b>{bill.most.a.name}</b> <span>{bill.most.here} of the {years.length} years in Plursky</span>
              </p>
            )}
          </div>
        </>
      )}
      {years.length > 1 && (
        <div className="hist-years" data-edition-years>
          <div className="np-mono"><span id={`hist-years-${meta.id}`}>{meta.festivalName} in Plursky</span><span aria-hidden="true"> · ■ set times</span></div>
          <div className="hist-yrow" role="group" aria-labelledby={`hist-years-${meta.id}`}>
            {years.map(e => {
              const label = `${e.year}, ${e.completeness === "lineup_only" ? "lineup" : "set times"}`;
              return e.id === meta.id
                ? <span key={e.id} className="hist-y" aria-current="page" aria-label={label}>{e.completeness !== "lineup_only" && <i aria-hidden="true">■</i>}{e.year}</span>
                : <button key={e.id} type="button" className="hist-y" aria-label={label} onClick={() => go(e.id)}>{e.completeness !== "lineup_only" && <i aria-hidden="true">■</i>}{e.year}</button>;
            })}
          </div>
        </div>
      )}
      <div className="np-foot hist-foot">
        <div className="np-barcode" aria-hidden="true" style={barcode ? { background: barcode } : undefined} />
        <div className="np-mono">{meta.id.toUpperCase()}</div>
      </div>
    </div>
  );
}

function _HistEdition({ meta, back, years = [], go = () => {}, archiveSize = 0, cap = null }) {
  const [res, retry] = useHistorical(`editions/${meta.id}.json`);
  // Only an id the index lists is fetched (meta came from it), so the path
  // can never be arbitrary; a failed history just leaves the extras off.
  const [histRes] = useHistorical(/^[a-z0-9-]+$/.test(meta.festivalId || "") ? `history/${meta.festivalId}.json` : null);
  const rawHist = histRes.status === "ready" && histRes.data && histRes.data.artists ? histRes.data : null;
  // As a look-back (cap), the "Also here" years stop short of the festival's
  // own year too, like the ribbon.
  const hist = React.useMemo(() => {
    if (!rawHist || !cap) return rawHist;
    const artists = {};
    for (const [k, v] of Object.entries(rawHist.artists)) artists[k] = { ...v, y: v.y.filter(y => y < cap || y === meta.year) };
    return { ...rawHist, artists };
  }, [rawHist, cap, meta.year]);
  const [day, setDay] = React.useState(meta.days[0]?.day);
  const toolbar = React.useRef(null), pin = React.useRef(null);
  const [q, setQ] = React.useState("");
  const [about, setAbout] = React.useState(false);
  const scroller = React.useRef(null);
  const e = res.status === "ready" ? res.data : null;
  const lineupOnly = meta.completeness === "lineup_only";
  const lineupDays = lineupOnly && !!e && e.artists.some(a => (a.appearances || []).some(x => x.day));
  const checked = React.useMemo(() => {
    const ts = (e?.provenance?.captures || []).map(c => c.captureTimestamp || c.pageCapture || c.imageCapture || (c.published || c.fetchedAt)?.replace(/-/g, "")).filter(t => /^\d{8}/.test(t || "")).sort().pop();
    if (ts) return _histDate(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`, { month: "short", day: "numeric", year: "numeric" });
    return _histLiveRead(e?.provenance);
  }, [e]);
  const frozen = meta.unofficialSource
    ? `${meta.year} ${lineupOnly ? "lineup" : "schedule"} · ${_histUnofficialTag(meta.unofficialSource)}`
    : meta.liveSource
    ? `${meta.year} schedule · ${meta.liveSource.official ? "from the festival's own schedule" : `from ${meta.liveSource.site}, not the festival's own`}`
    : `Official ${meta.year} ${lineupOnly ? "lineup" : "schedule"}${meta.completeness === "selected_stages" ? ", selected stages" : ""} · archived`;

  const view = React.useMemo(() => {
    if (!e) return null;
    const artist = Object.fromEntries(e.artists.map(a => [a.id, a]));
    const stage = Object.fromEntries(e.stages.map(s => [s.id, s]));
    // Untimed sets keep the order the page printed them in.
    const byTime = (a, b) => a.start == null || b.start == null ? 0 : _histMinutes(a.start, e.rolloverHour) - _histMinutes(b.start, e.rolloverHour);
    return { artist, stage, byTime };
  }, [e]);

  const infoBtn = (
    <button onClick={() => setAbout(true)} aria-label="About this schedule" style={fieldIconBtn}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11 V16.5 M12 7.6 V7.5"/></svg>
    </button>
  );

  const query = _histFold(q.trim());
  const time = s => s.start == null ? "Time not confirmed" : s.end ? `${fmt12(s.start)} – ${fmt12(s.end)}` : fmt12(s.start);
  // The edition's dated notes that bear on what is on screen: edition-wide
  // ones always, a day's own only on that day (all of them while searching).
  const notes = (e?.notes || []).filter(n => !n.days || query || n.days.includes(day));
  // selected_stages: name what the official schedule had that is not here,
  // on every day, so a missing stage never reads as "nothing played there".
  const missing = e?.coverage?.missing || [];
  if (missing.length) notes.unshift({ asOf: e.coverage.asOf, text: `Not every stage is here yet. The official schedule also listed ${_histMissingList(missing)}, whose set times are not in this edition.` });
  const noteBlock = notes.length > 0 && (
    <div data-edition-notes style={{ margin: "8px 0 4px", display: "grid", gap: 6 }}>
      {notes.map((n, i) => (
        <p key={i} style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
          {n.text} <span style={{ color: "var(--text-3)" }}>(noted {_histDate(n.asOf, { month: "short", day: "numeric", year: "numeric" })})</span>
        </p>
      ))}
    </div>
  );
  // The act's other years at this festival, from the library (solo acts).
  const also = a => {
    const line = hist && _histAlsoLine(_histReach(hist, a).years, meta.year);
    return line ? <div data-also-here className="np-mono hist-also">{line}</div> : null;
  };
  const setRow = (s, sub) => (
    <li key={s.id} style={{ display: "flex", gap: 12, padding: "10px 0", borderBottom: "1px solid var(--line)", alignItems: "baseline" }}>
      <div style={{ width: 140, flexShrink: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {time(s)}{s.openEnd && <div style={{ fontSize: 11, color: "var(--text-3)" }}>no end time printed</div>}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 16, lineHeight: "21px", fontWeight: 600, overflowWrap: "anywhere" }}>{s.billing || view.artist[s.artistId]?.name}</div>
        {sub && <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{sub}</div>}
        {also(view.artist[s.artistId])}
      </div>
    </li>
  );

  let body = null;
  // A lineup-only edition: the official lineup page, no times. Where the
  // page printed a day (and a stage), the artist sits under it; the "All"
  // tab is the whole lineup, including anything printed without a day.
  const place = a => (a.appearances || []).map(x => [x.day && _histDayParts(meta.days.find(d => d.day === x.day) || {}).name, view.stage[x.stageId]?.name].filter(Boolean).join(" · ")).filter(Boolean).join("; ");
  const nameRow = (a, sub) => (
    <li key={a.id} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
      <div style={{ fontSize: 16, lineHeight: "21px", fontWeight: 600, overflowWrap: "anywhere" }}>{a.name}</div>
      {sub && <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{sub}</div>}
      {also(a)}
    </li>
  );
  const byName = (a, b) => a.name.localeCompare(b.name);
  if (e && lineupOnly) {
    const printedDays = e.artists.some(a => (a.appearances || []).some(x => x.day));
    const note = e.provenance?.unofficial
      ? `Unofficial lineup, from ${meta.unofficialSource?.name || "a source that is not the festival"}: Plursky has no official ${meta.year} lineup.${e.provenance.source?.scope === "partial" ? " It names only part of the lineup." : ""} Set times are not shown.`
      : `Set times not verified for this edition: no official set times survive${printedDays ? `. Days${e.stages.length ? " and stages" : ""} are as the official lineup printed them.` : ", so only the lineup is shown."}`;
    let list;
    if (query || day === "all" || !printedDays) {
      const hits = e.artists.filter(a => !query || _histFold(a.name).includes(query)).sort(byName);
      list = (
        <>
          <ul aria-label="Lineup" style={{ listStyle: "none", margin: 0, padding: 0 }}>{hits.map(a => nameRow(a, place(a)))}</ul>
          {!hits.length && <p style={{ color: "var(--text-2)" }}>No artist matches “{q.trim()}”.</p>}
        </>
      );
    } else {
      const onDay = e.artists.filter(a => (a.appearances || []).some(x => x.day === day));
      const groups = e.stages.length
        ? [...e.stages.map(st => ({ id: st.id, name: st.name, acts: onDay.filter(a => a.appearances.some(x => x.day === day && x.stageId === st.id)) })),
           { id: "none", name: "Stage not printed", acts: onDay.filter(a => a.appearances.some(x => x.day === day && !x.stageId)) }]
        : [{ id: "all", name: null, acts: onDay }];
      list = groups.filter(g => g.acts.length).map(g => (
        <section key={g.id} data-stage={g.id} style={{ marginTop: g.name ? 20 : 0 }}>
          {g.name && <h2 style={{ margin: "0 0 2px", fontSize: 20, lineHeight: "25px", fontWeight: 700, overflowWrap: "anywhere" }}>{g.name}</h2>}
          <ul aria-label={g.name || "Lineup"} style={{ listStyle: "none", margin: 0, padding: 0 }}>{g.acts.sort(byName).map(a => nameRow(a))}</ul>
        </section>
      ));
    }
    body = (
      <>
        <p style={{ margin: "4px 0 12px", fontSize: 14, color: "var(--text-2)" }}>{note}</p>
        {list}
      </>
    );
  } else if (e && query) {
    const hits = e.sets.filter(s => _histFold(s.billing || view.artist[s.artistId]?.name).includes(query));
    body = (
      <>
        {meta.days.map(d => {
          const rows = hits.filter(s => s.day === d.day).sort(view.byTime);
          if (!rows.length) return null;
          return (
            <section key={d.day} style={{ marginTop: 12 }}>
              <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--text-2)" }}>{d.label} · {_histDate(d.date, { month: "short", day: "numeric" })}</h2>
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>{rows.map(s => setRow(s, view.stage[s.stageId]?.name))}</ul>
            </section>
          );
        })}
        {!hits.length && <p style={{ color: "var(--text-2)" }}>No set matches “{q.trim()}”.</p>}
      </>
    );
  } else if (e) {
    const daySets = e.sets.filter(s => s.day === day);
    const stages = e.stages.filter(st => daySets.some(s => s.stageId === st.id));
    const jump = id => {
      const el = scroller.current?.querySelector(`[data-stage="${CSS.escape(id)}"]`);
      if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - (toolbar.current?.offsetHeight || 0) - 8, behavior: "smooth" });
    };
    body = (
      <>
        <nav aria-label="Stages" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 8px" }}>
          {stages.map(st => (
            <button key={st.id} onClick={() => jump(st.id)} style={{
              minHeight: 32, padding: "0 10px", borderRadius: 8, border: "1px solid var(--line)", background: "var(--paper-2)",
              color: "var(--text-2)", fontFamily: "inherit", fontSize: 12, fontWeight: 600, cursor: "pointer",
            }}>{st.name}</button>
          ))}
        </nav>
        {stages.map(st => (
          <section key={st.id} data-stage={st.id} style={{ marginTop: 20 }}>
            <h2 style={{ margin: "0 0 2px", fontSize: 20, lineHeight: "25px", fontWeight: 700, overflowWrap: "anywhere" }}>{st.name}</h2>
            <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {daySets.filter(s => s.stageId === st.id).sort(view.byTime).map(s => setRow(s))}
            </ul>
          </section>
        ))}
      </>
    );
  }

  // Day tabs, grouped when the edition prints a group (ACL's two weekends).
  const groups = [];
  meta.days.forEach(d => {
    const p = _histDayParts(d);
    let g = groups.find(x => x.name === p.group);
    if (!g) { g = { name: p.group, days: [] }; groups.push(g); }
    g.days.push({ ...d, short: p.name });
  });

  // A new day or tab keeps the cover out of the way: if the list is already
  // scrolled past it, the list restarts just under the sticky toolbar.
  const toTools = () => {
    // Measured at a marker just above the toolbar: a stuck sticky element
    // reports where it is stuck, not where it sits in the page.
    const sc = scroller.current, at = pin.current;
    if (sc && at && sc.scrollTop > at.offsetTop) sc.scrollTo({ top: at.offsetTop });
  };
  // The page is the Home print (.np): paper, ink and Sora. The cover leads
  // and scrolls away; days and search stay pinned while the list scrolls.
  return (
    <Screen>
      <div className="np hist-page" data-past-edition={meta.id}>
        <div className="hist-bar">
          <button onClick={back} aria-label="Back" style={fieldIconBtn}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
          </button>
          <div className="np-mono hist-bar-sub">{frozen}</div>
          {infoBtn}
        </div>
        <ScrollBody ref={scroller} style={{ position: "relative", padding: "0 0 94px" }}>
          <div className="hist-sheet">
            <_HistCover meta={meta} edition={e} hist={hist} years={years} go={go} archiveSize={archiveSize} />
            <div style={{ padding: "14px 20px 0", display: "grid", gap: 8 }}>
              {/* What this is, and how old the record is: a past edition, its own
                  dates, and the date its official source was archived (or, for a
                  re-hosted graphic, published). */}
              <p data-edition-status style={{ margin: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
                <span style={{ fontWeight: 600, color: "var(--ink)" }}>Past edition</span> · {_histDateRange(meta.days)}
                {checked && <> · {e?.provenance?.unofficial || e?.provenance?.extractionMethod === "live_dataset" ? "source read" : e?.provenance?.extractionMethod === "official_sources" ? "latest source" : "source archived"} {checked}</>}
              </p>
              <_HistYourPhotos editionId={meta.id} artistName={id => view?.artist[id]?.name || null} />
            </div>
            <div ref={pin} aria-hidden="true" />
            <div ref={toolbar} className="hist-tools">
              {(!lineupOnly || lineupDays) && !query && groups.map(g => (
                <div key={g.name || "days"} role="group" aria-label={g.name || "Days"} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 6 }}>
                  {g.name && <span style={{ width: 84, font: "600 13px/1.3 var(--f-ui)", color: "var(--ink-2)" }}>{g.name}</span>}
                  {g.days.map(d => (
                    <_HistChip key={d.day} on={d.day === day} label={`${d.label}, ${_histDate(d.date, { month: "long", day: "numeric" })}`}
                      onClick={() => { setDay(d.day); toTools(); }}>
                      {d.short.slice(0, 3)} {+d.date.slice(8)}
                    </_HistChip>
                  ))}
                  {lineupOnly && <_HistChip on={day === "all"} label="The whole lineup" onClick={() => { setDay("all"); toTools(); }}>All</_HistChip>}
                </div>
              ))}
              <input type="search" value={q} onChange={ev => setQ(ev.target.value)} placeholder={lineupOnly ? "Search the lineup" : "Search every day"}
                aria-label="Search artists" style={{
                  width: "100%", boxSizing: "border-box", minHeight: 40, padding: "0 12px", borderRadius: 4,
                  border: "1px solid var(--line-2)", background: "var(--paper-2)", color: "var(--ink)", fontFamily: "inherit", fontSize: 16,
                }} />
            </div>
            <div style={{ padding: "8px 20px 0" }}>
              {res.status !== "ready" ? <_HistStatus res={res} retry={retry} what={meta.name} /> : <>{noteBlock}{body}</>}
            </div>
          </div>
        </ScrollBody>
        {about && e && <_HistProvenance edition={e} onClose={() => setAbout(false)} />}
      </div>
    </Screen>
  );
}
