// Lineup / schedule screen — day tabs, stage-striped timeline list

// "Legendary" moments — auto-detected from the data so vets can surface
// the rare stuff (sunrise sets, B2Bs) without manual curation. Sunrise =
// any Kinetic Field set ending between 05:00 and 05:30 PT. B2B = any
// artist name with a "b2b" segment.
function isLegendary(a) {
  const name = (a.name || "").toLowerCase();
  if (name.includes("b2b") || name.includes("vs.") || name.includes(" x ")) return true;
  if (a.stage === "kinetic") {
    const [h, m] = a.end.split(":").map(Number);
    if (h >= 5 && h < 6) return true; // sunrise window
  }
  return false;
}

// ── ICS calendar export ──────────────────────────────────────
function _msToIcsDate(ms) {
  const d = new Date(ms);
  const pad = n => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
}

function _artistMs(artist, hhmm) {
  // Feeds exportSavedSetsICS. Weekend-blind here meant a W2 attendee's entire
  // calendar export landed on Weekend 1. artistDayDate (data.jsx) stamps the
  // weekend THIS act plays, so a Build My Night selection that has not been
  // saved yet still exports on the right dates — the earlier fix filtered the
  // acts by the selection but still dated them from persisted storage.
  return _wallMs(artistDayDate(artist), hhmm, FESTIVAL_CONFIG && FESTIVAL_CONFIG.tz);
}

function _noteLeftOutOfCalendar(n) {
  try { window.plurskyToast?.(`${n} saved set${n === 1 ? "" : "s"} left out: set times unconfirmed`, { duration: 4000 }); } catch {}
}

async function exportSavedSetsICS(savedIds) {
  const artists = activeLineup(savedIds).filter(a => savedIds.includes(a.id))
    .sort((a, b) => (a.day - b.day) || compareSetsByTime(a, b, STAGES));
  if (!artists.length) return;
  // A set with no confirmed time is left out, never given a guessed slot, and
  // the person is told how many (setTimesUnconfirmed — the sources disagree).
  const leftUnconfirmed = artists.filter(setTimesUnconfirmed).length;
  if (leftUnconfirmed) _noteLeftOutOfCalendar(leftUnconfirmed);

  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0",
    `PRODID:-//Plursky//${FESTIVAL_CONFIG.name}//EN`,
    "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];

  artists.forEach(a => {
    const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
    const startMs = _artistMs(a, a.start);
    const endMs   = _artistMs(a, a.end);
    if (!startMs || !endMs) return;
    lines.push(
      "BEGIN:VEVENT",
      `DTSTART:${_msToIcsDate(startMs)}`,
      `DTEND:${_msToIcsDate(endMs)}`,
      `SUMMARY:${a.name}${stage ? " @ " + stage.name : ""}`,
      `DESCRIPTION:${FESTIVAL_CONFIG.name}`,
      `LOCATION:${FESTIVAL_CONFIG.location}`,
      `UID:plursky-${a.id}@plursky.app`,
      "END:VEVENT"
    );
  });
  lines.push("END:VCALENDAR");

  const icsContent = lines.join("\r\n");
  const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
  const fileName = `${FESTIVAL_CONFIG.id}-plursky.ics`;

  // Native iOS first — @capacitor/share with a data URL, same v163 house
  // pattern as every other share fn (navigator.share({files}) can fail
  // silently inside WKWebView).
  const capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = reject; r.readAsDataURL(blob);
      });
      await capShare.share({ title: `My ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name} schedule`, files: [dataUrl] });
      return;
    } catch (e) {
      if (/cancel|abort/i.test(e?.message || "")) return; // closed: no second sheet, no download
      console.warn("[plursky-ics]", e?.message);
    }
  }

  const shareFile = new File([blob], fileName, { type: "text/plain" });
  if (navigator.canShare?.({ files: [shareFile] }) && navigator.share) {
    try { await navigator.share({ files: [shareFile], title: `My ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name}` }); return; }
    catch (e) { if (e.name === "AbortError") return; }
  }
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    window.open(`data:text/calendar;charset=utf-8,${encodeURIComponent(icsContent)}`, "_blank");
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: fileName });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
}

// The Build My Night text share. Resolves the weekend from the ids it is
// sharing, the way exportSavedSetsICS does: the selection is not written to
// storage until Save, and the no-arg activeLineup() this used to call resolved
// from storage and dropped every other-weekend pick (round 5).
function _nightShareText(ids) {
  const lines = festivalDayNums().flatMap(day => {
    const d = FESTIVAL_CONFIG.dayDates[day];
    const dayArtists = activeLineup(ids).filter(a => a.day === day && ids.includes(a.id))
      .sort((a, b) => compareSetsByTime(a, b, STAGES));
    if (!dayArtists.length) return [];
    return [`${d.short} · ${d.name.toUpperCase()}`,
      ...dayArtists.map(a => setTimesUnconfirmed(a) ? `  ${a.name} (${SET_TIMES_UNCONFIRMED.toLowerCase()})` : `  ${fmt12(a.start)}  ${a.name}`), ""];
  });
  return [`My ${FESTIVAL_CONFIG.name} lineup (${ids.length} sets):`, "", ...lines].join("\n").trim();
}

// ── Build My Night wizard ─────────────────────────────────────
function NightWizard({ state, setState, onClose }) {
  const [activeDay, setActiveDay] = React.useState(() => {
    const best = DAYS.map(d => ({
      n: d.n,
      count: activeLineup().filter(a => a.day === d.n && state.saved.includes(a.id)).length,
    })).reduce((b, d) => d.count > b.count ? d : b, { n: 1, count: 0 });
    return best.n;
  });

  const [local, setLocal] = React.useState(() => new Set(state.saved));
  const opened = React.useRef(state.saved).current;
  // Every read below acts on `local`, the in-progress selection, so the
  // weekend is resolved from `local` too, and so are clashes: a split whose
  // partner is deselected here previews as the whole set Save will leave. The ICS export already did; the
  // counts, the list, the gap fits and Auto-fill resolved from storage and
  // hid other-weekend picks until Save (round 5, same defect as the share).
  const localIds = Array.from(local);
  // Writes keep the raw selection (an orphan stays stored); what the wizard
  // counts, exports and shares is the lineup's view of it.
  const liveLocalIds = savedInLineup(localIds);

  const dayStats = DAYS.map(d => {
    const sets = activeLineup(localIds).filter(a => a.day === d.n && local.has(a.id));
    let clashes = 0;
    for (let i = 0; i < sets.length; i++)
      for (let j = i + 1; j < sets.length; j++)
        if (setsClash(sets[i], sets[j], undefined, localIds)) clashes++;
    return { ...d, count: sets.length, clashes };
  });

  const sorted = activeLineup(localIds)
    .filter(a => a.day === activeDay && local.has(a.id))
    .sort((a, b) => compareSetsByTime(a, b, STAGES));

  const conflictIds = new Set();
  for (let i = 0; i < sorted.length; i++)
    for (let j = i + 1; j < sorted.length; j++)
      if (setsClash(sorted[i], sorted[j], undefined, localIds)) { conflictIds.add(sorted[i].id); conflictIds.add(sorted[j].id); }

  // Build interleaved timeline: sets + gap items
  const items = [];
  for (let i = 0; i < sorted.length; i++) {
    items.push({ type: "set", artist: sorted[i] });
    // A gap needs two real times around it: an untimed set sorts last and
    // has none, so no free-time claim is made next to it.
    const t0 = setTimingMin(sorted[i]), t1 = i < sorted.length - 1 ? setTimingMin(sorted[i + 1]) : null;
    if (t0 && t1 && t0.end != null) {
      const gS = t0.end, gE = t1.start;
      if (gE > gS + 5) {
        const gapMin = gE - gS;
        const fits = activeLineup(localIds).filter(a =>
          a.day === activeDay && !local.has(a.id) &&
          toNightMin(a.start) >= gS && toNightMin(a.start) < gE - 14
        ).sort((a, b) => b.tier - a.tier).slice(0, 3);
        items.push({ type: "gap", gapMin, endOf: sorted[i].end, startOf: sorted[i + 1].start, fits });
      }
    }
  }

  const drop = id => setLocal(p => { const n = new Set(p); n.delete(id); return n; });
  const add  = id => setLocal(p => new Set([...p, id]));

  const handleSave = () => {
    // Only what was picked or dropped in here: the list may have grown since.
    setState(st => ({ ...st, saved: [...new Set([...st.saved.filter(id => local.has(id) || !opened.includes(id)), ...[...local].filter(id => !opened.includes(id))])] }));
    onClose();
  };

  const autoFill = () => {
    // Auto-fill plans around real times only; a set whose times are
    // unconfirmed can still be added by hand, it is just never planned for you.
    const candidates = activeLineup(localIds).filter(a => a.day === activeDay && !setTimesUnconfirmed(a))
      .sort((a, b) => (b.tier - a.tier) || (toNightMin(a.start) - toNightMin(b.start)));
    const picked = [];
    for (const a of candidates) {
      if (picked.length >= 8) break;
      if (!picked.some(p => overlaps(p, a))) picked.push(a);
    }
    setLocal(prev => {
      const merged = new Set(prev);
      // Remove existing day sets then add optimal picks
      activeLineup(localIds).filter(a => a.day === activeDay).forEach(a => merged.delete(a.id));
      picked.forEach(a => merged.add(a.id));
      return merged;
    });
  };

  const sunrise = FESTIVAL_CONFIG.sunTimes?.[activeDay]?.rise;
  const fmtGap = m => m >= 60 ? `${Math.floor(m / 60)}H ${m % 60}M` : `${m}M`;

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 90, background: "var(--paper)", display: "flex", flexDirection: "column" }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap",
        columnGap: 10, rowGap: 8,
        padding: "16px 18px 12px",
        paddingTop: "calc(16px + env(safe-area-inset-top, 0px))",
        borderBottom: "1px solid var(--line)",
      }}>
        <button onClick={onClose} aria-label="Close Build My Night" style={{
          width: 44, height: 44, borderRadius: 44, background: "var(--s2)", boxShadow: "var(--e1)",
          border: "none", color: "var(--ink)", cursor: "pointer",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg></button>
        <div style={{ flex: "1 1 auto", minWidth: 0 }}>
          <div className="duo-label" style={{ whiteSpace: "nowrap" }}>My night</div>
          <div className="duo-data-s duo-ink3" style={{ marginTop: 4, whiteSpace: "nowrap" }}>
            {liveLocalIds.length} SETS SAVED
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          {liveLocalIds.length > 0 && (<>
            <button
              onClick={() => exportSavedSetsICS(liveLocalIds)}
              aria-label="Export to calendar"
              title="Export to calendar"
              style={{
                width: 44, height: 44, borderRadius: 44,
                background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>
                <path d="M8 14h2v2H8z" fill="var(--ink)" stroke="none"/>
              </svg>
            </button>
            <button
              onClick={() => {
                const text = _nightShareText(liveLocalIds);
                if (navigator.share) { navigator.share({ title: `My ${FESTIVAL_CONFIG.shortName || "festival"} lineup`, text }).catch(() => {}); }
                else { try { navigator.clipboard.writeText(text); } catch {} }
              }}
              aria-label="Share lineup"
              title="Share lineup"
              style={{
                width: 44, height: 44, borderRadius: 44,
                background: "var(--s2)", boxShadow: "var(--e1)", border: "none",
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/>
                <path d="M8.59 13.51l6.83 3.98M15.41 6.51L8.59 10.49"/>
              </svg>
            </button>
          </>)}
          <button onClick={autoFill} title="Auto-fill best non-clashing sets for this day" className="duo-chip"><span>Auto</span></button>
          <button onClick={handleSave} className="duo-btn pri" style={{ minHeight: 44, padding: "0 16px", fontSize: 15 }}>Save</button>
        </div>
      </div>

      {/* Day tabs */}
      <div style={{ display: "flex", gap: 6, padding: "10px 16px 10px", borderBottom: "1px solid var(--line)" }}>
        {dayStats.map(d => {
          const on = d.n === activeDay;
          return (
            <button key={d.n} onClick={() => setActiveDay(d.n)} aria-pressed={on} style={{
              flex: 1, padding: "10px 6px", borderRadius: "var(--rad-sm)", cursor: "pointer", textAlign: "center",
              background: "var(--s2)", border: "none", color: "var(--ink)",
              boxShadow: on ? "inset 0 0 0 1.5px var(--acc)" : "var(--e1)",
            }}>
              {/* DAYS rows carry `label` (FRI); `short` never existed, so these
                  tiles printed no day at all. */}
              <div className="duo-label" style={{ color: on ? "var(--ink)" : "var(--ink-3)" }}>{d.label}</div>
              <div className="duo-clock" style={{ fontSize: 24, marginTop: 6 }}>{d.count}</div>
              {d.clashes > 0
                ? <div className="duo-data-s" style={{ color: "var(--clash)", marginTop: 4 }}>{d.clashes} CLASH</div>
                : d.count > 0
                  ? <div className="duo-data-s duo-ink3" style={{ marginTop: 4 }}>CLEAN</div>
                  : <div style={{ height: 15, marginTop: 4 }} />
              }
            </button>
          );
        })}
      </div>

      {/* Timeline */}
      <div style={{ flex: 1, overflowY: "auto", WebkitOverflowScrolling: "touch", padding: "14px 16px 40px" }}>
        {sorted.length === 0 ? (
          <div style={{ textAlign: "center", paddingTop: 60 }}>
            <div className="duo-headline">Nothing saved for this day</div>
            <div className="duo-body duo-ink2" style={{ marginTop: 6 }}>Save sets in the lineup first.</div>
          </div>
        ) : (
          <>
            {items.map((item, idx) => {
              if (item.type === "set") {
                const a = item.artist;
                const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
                const clash = conflictIds.has(a.id);
                return (
                  <div key={a.id} style={{ display: "flex", gap: 10, marginBottom: 8, alignItems: "flex-start" }}>
                    {/* Time */}
                    <div className="duo-data-s duo-ink3" style={{ width: 52, flexShrink: 0, textAlign: "right", paddingTop: 14 }}>
                      {setTimesUnconfirmed(a) ? null : fmt12(a.start)}
                    </div>
                    {/* Block: on your plan = the accent wash; a clash takes the
                        clash edge. The name is whole: it wraps, never "…". */}
                    <div style={{
                      flex: 1, minWidth: 0,
                      background: "var(--acc-wash)", "--ring-bg": "var(--acc-wash)",
                      boxShadow: `inset 0 0 0 1.5px ${clash ? "var(--clash)" : "var(--acc)"}`,
                      borderRadius: "var(--rad-sm)", padding: "8px 6px 8px 10px",
                      display: "flex", alignItems: "center", gap: 10,
                    }}>
                      <DuoAvatar name={a.name} size={34} ring={clash ? "cl" : "on"} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="duo-headline duo-name" style={{ fontSize: 15 }}>{actDisplayName(a.name)}</div>
                        <div style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)", marginTop: 2 }}>
                          {clash && <span style={{ color: "var(--clash)", fontWeight: 650 }}>Clash · </span>}
                          {stage.name} · <span style={{ whiteSpace: "nowrap" }}>{setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : <>{fmt12(a.start)}–{fmt12(a.end)}</>}</span>
                        </div>
                      </div>
                      <button onClick={() => drop(a.id)} className="duo-chip" aria-label={`Drop ${a.name}`}><span>Drop</span></button>
                    </div>
                  </div>
                );
              }

              if (item.type === "gap") {
                return (
                  <div key={`gap-${idx}`} style={{ display: "flex", gap: 10, marginBottom: 7, alignItems: "flex-start" }}>
                    <div style={{ width: 36, flexShrink: 0, paddingTop: 7 }}>
                      <div className="mono" style={{ fontSize: 8, color: "var(--muted)", textAlign: "right", letterSpacing: 0.5 }}>{item.endOf}</div>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0" }}>
                        <div style={{ flex: 1, height: 1, background: "var(--line)" }} />
                        <span className="duo-data-s duo-ink3" style={{ whiteSpace: "nowrap" }}>
                          FREE · {fmtGap(item.gapMin)}
                        </span>
                        <div style={{ flex: 1, height: 1, background: "var(--line)" }} />
                      </div>
                      {item.fits.length > 0 && (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", paddingBottom: 4 }}>
                          {item.fits.map(f => {
                            const fs = (STAGES.find(s => s.id === f.stage) || UNPLACED_STAGE);
                            return (
                              <button key={f.id} onClick={() => add(f.id)} className="duo-chip" aria-label={`Add ${f.name}, ${fmt12(f.start)}, ${fs.name}`}>
                                <span style={{ borderStyle: "dashed" }}>+ {actDisplayName(f.name)} <b>{fmt12(f.start)}</b> {fs.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              }
              return null;
            })}

            {/* Sunrise */}
            {sunrise && (
              <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
                <div className="duo-data-s duo-sun" style={{ width: 52, flexShrink: 0, textAlign: "right" }}>{sunrise}</div>
                <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8 }}>
                  <div style={{ flex: 1, height: 1, background: "var(--sun)", opacity: 0.6 }} />
                  <span className="duo-label duo-sun">Sunrise</span>
                </div>
              </div>
            )}
            <PhotoCreditLink />
          </>
        )}
      </div>
    </div>
  );
}

// Bottom-sheet filter modal — replaces the in-page expanding filter
// drawer + active-filter chip strip with a single sectioned sheet.
// Stages its own copy of the filter state so users can experiment;
// commits via onApply or wipes via onReset. Live count on the
// primary CTA so users see how many sets they'll land on before
// they tap Apply.
// The board's stage overview: every stage that plays this day, by its full
// name, on one shared time axis, so the whole night reads at a glance on a
// phone without panning (ruling 2026-09-15: all stages visible, full names,
// never a horizontally panning view). The grid keeps its 96px columns for
// reading sets; this strip is the overview the grid cannot be at that width.
// Your plan is the accent bar, a set playing now is ink, the rest is a quiet
// line. A stage name is a button: in LIST it narrows to that stage (tap again
// for all), in GRID it brings that stage's column into view.
// Each stage keeps a stable hue (Item 3a, Jake's pick A, Oct 18): a chip by
// its name and its sets drawn in that hue; plan and live keep their own fill.
// Six mode tokens (--lane-1..6, each >= 3:1 on --paper and --s3), assigned in
// map order so a stage keeps its hue across days. null for a stage not on the
// map. The one door for every surface that colours by stage.
function stageLaneHue(stageId) {
  const i = (typeof STAGES !== "undefined" ? STAGES : []).findIndex(s => s.id === stageId);
  if (i < 0) return null;
  return { stroke: `var(--lane-${(i % 6) + 1})` };
}

function LineupOverview({ sets, savedSet, liveNight, stageFilter, onStage }) {
  const lanes = React.useMemo(() => {
    const by = new Map();
    for (const a of sets) {
      const s = toNightMin(a.start), e = toNightMin(a.end);
      if (!Number.isFinite(s)) continue;
      if (!by.has(a.stage)) by.set(a.stage, []);
      by.get(a.stage).push({ a, s, e: Number.isFinite(e) && e > s ? e : s + 60 });
    }
    // Map order, as the grid and the Filters sheet list stages.
    return STAGES.filter(st => by.has(st.id)).map(st => ({ stage: st, sets: by.get(st.id) }));
  }, [sets]);
  if (lanes.length < 2) return null;
  const all = lanes.flatMap(l => l.sets);
  const t0 = Math.floor(Math.min(...all.map(x => x.s)) / 60) * 60;
  const t1 = Math.ceil(Math.max(...all.map(x => x.e)) / 60) * 60;
  const span = Math.max(60, t1 - t0);
  const pct = m => `${((m - t0) / span) * 100}%`;
  const nowMin = liveNight && NOW.time ? toNightMin(NOW.time) : null;
  const showNow = nowMin != null && nowMin >= t0 && nowMin <= t1;
  // Every two hours past six: hourly labels ran together ("12A1A") on a phone.
  const step = span > 6 * 60 ? 120 : 60;
  const ticks = []; for (let m = Math.ceil(t0 / step) * step; m <= t1; m += step) ticks.push(m);
  const tick = m => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}${h >= 12 ? "P" : "A"}`; };
  return (
    <div data-lineup-overview role="group" aria-label="Every stage tonight" style={{ padding: "4px 20px 8px" }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, max-content) minmax(96px, 1fr)", columnGap: 12, alignItems: "center" }}>
        {lanes.map(({ stage, sets }) => {
          const on = stageFilter === stage.id;
          const mine = sets.filter(x => savedSet.has(x.a.id)).length;
          const hue = stageLaneHue(stage.id);
          return (
            <React.Fragment key={stage.id}>
              <button type="button" data-overview-stage={stage.id} aria-pressed={on}
                aria-label={`${stage.name}, ${sets.length} set${sets.length === 1 ? "" : "s"}${mine ? `, ${mine} on your plan` : ""}`}
                onClick={() => onStage(stage.id)}
                style={{ border: 0, background: "none", padding: "1px 0", minHeight: 16, cursor: "pointer", textAlign: "left",
                  font: `${on ? 650 : 500} 11px/14px var(--f-ui)`, color: on ? "var(--acc-ink)" : "var(--ink-2)", overflowWrap: "anywhere",
                  ...(hue ? { display: "flex", alignItems: "baseline", gap: 6 } : {}) }}>
                {hue && <span data-lane-chip aria-hidden="true" style={{ flex: "none", width: 8, height: 8, borderRadius: 2, background: hue.stroke, alignSelf: "center" }} />}
                <span>{stage.name}</span>
              </button>
              <div aria-hidden="true" data-overview-lane={stage.id} style={{ position: "relative", height: 16 }}>
                {sets.map(({ a, s, e }) => {
                  const mineSet = savedSet.has(a.id), live = isSetLive(a);
                  const left = pct(s), width = `calc(${((e - s) / span) * 100}% - 2px)`;
                  return <span key={a.id} style={{ position: "absolute", left, width,
                    top: mineSet ? 5.5 : hue ? 6.5 : 7, height: mineSet ? 5 : hue ? 3 : 2, borderRadius: 3, minWidth: 2,
                    background: mineSet ? "var(--acc)" : live ? "var(--ink)" : hue ? hue.stroke : "var(--line-2)" }} />;
                })}
                {showNow && <span aria-hidden="true" style={{ position: "absolute", left: pct(nowMin), top: 0, bottom: 0, width: 1, background: "var(--ink)" }} />}
              </div>
            </React.Fragment>
          );
        })}
        <span />
        <div aria-hidden="true" style={{ position: "relative", height: 16 }}>
          {ticks.map(m => <span key={m} data-fixed-type className="duo-data-s duo-ink3" style={{ position: "absolute", left: pct(m), top: 4, transform: m === t0 ? "none" : m === t1 ? "translateX(-100%)" : "translateX(-50%)", fontSize: 11, lineHeight: "12px", whiteSpace: "nowrap" }}>{tick(m)}</span>)}
        </div>
      </div>
    </div>
  );
}

// The folded header's mini strip (L1): the mode chips, then one pill per
// stage in map order — its hue, its name and a 40px sliver of the night with
// your plan in the accent. One row that scrolls sideways inside itself; the
// page never pans. A pill does what the full strip's stage name does.
function LineupMiniStrip({ sets, savedSet, stageFilter, onStage, children }) {
  const lanes = React.useMemo(() => {
    const by = new Map();
    for (const a of sets) {
      const s = toNightMin(a.start), e = toNightMin(a.end);
      if (!Number.isFinite(s)) continue;
      if (!by.has(a.stage)) by.set(a.stage, []);
      by.get(a.stage).push({ a, s, e: Number.isFinite(e) && e > s ? e : s + 60 });
    }
    return STAGES.filter(st => by.has(st.id)).map(st => ({ stage: st, sets: by.get(st.id) }));
  }, [sets]);
  const all = lanes.flatMap(l => l.sets);
  const t0 = all.length ? Math.min(...all.map(x => x.s)) : 0;
  const span = all.length ? Math.max(60, Math.max(...all.map(x => x.e)) - t0) : 60;
  return (
    <div data-lineup-mini role="group" aria-label="View, plan and stages"
      style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 20px 8px", overflowX: "auto", overscrollBehaviorX: "contain", scrollbarWidth: "none" }}>
      {children}
      {lanes.length > 1 && <span aria-hidden="true" style={{ flex: "none", width: 1, height: 20, background: "var(--line)" }} />}
      {lanes.length > 1 && lanes.map(({ stage, sets }) => {
        const on = stageFilter === stage.id, hue = stageLaneHue(stage.id);
        const mine = sets.filter(x => savedSet.has(x.a.id)).length;
        return (
          <button key={stage.id} type="button" className="duo-chip" data-mini-stage={stage.id} aria-pressed={on}
            aria-label={`${stage.name}, ${sets.length} set${sets.length === 1 ? "" : "s"}${mine ? `, ${mine} on your plan` : ""}`}
            onClick={() => onStage(stage.id)} style={{ flex: "none" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap" }}>
              {hue && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 2, background: hue.stroke }} />}
              {stage.name}
              <span aria-hidden="true" style={{ position: "relative", width: 40, height: 6, flex: "none" }}>
                {sets.map(({ a, s, e }) => (
                  <span key={a.id} style={{ position: "absolute", left: `${((s - t0) / span) * 100}%`, width: `${((e - s) / span) * 100}%`,
                    minWidth: 1, top: savedSet.has(a.id) ? 0 : 2, height: savedSet.has(a.id) ? 6 : 2, borderRadius: 2,
                    background: savedSet.has(a.id) ? "var(--acc)" : hue ? hue.stroke : "var(--line-2)" }} />
                ))}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function LineupFilterSheet({
  onClose, day, dayGenres, savedIds = [], weekendFilter = "all",
  initial,           // { filter, tierFilter, stageFilter, genreFilter, sortBy }
  onApply, onReset,
}) {
  const [f, setF] = React.useState(initial);
  const set = (k, v) => setF(prev => ({ ...prev, [k]: v }));
  const savedCount = savedIds.length;
  const savedSet = React.useMemo(() => new Set(savedIds), [savedIds]);

  // Live preview count — apply the staged filters against ARTISTS for the
  // current day. Mirrors LineupScreen's dayArtists filter chain.
  const matchCount = React.useMemo(() => {
    return lineupFor(weekendFilter)
      .filter(a => a.day === day)
      .filter(a => f.filter === "all" || (f.filter === "saved" ? savedSet.has(a.id) : isSetLive(a)))
      .filter(a => f.stageFilter === "all" || a.stage === f.stageFilter)
      .filter(a => f.genreFilter === "all" || a.genre === f.genreFilter)
      .filter(a => {
        if (f.tierFilter === "all") return true;
        if (f.tierFilter === "head") return a.tier === 3;
        if (f.tierFilter === "prime") return a.tier === 2;
        if (f.tierFilter === "open") return a.tier === 1;
        if (f.tierFilter === "legend") return isLegendary(a);
        return true;
      }).length;
  }, [f, day, savedSet, weekendFilter]);

  // The board's chips: a 34pt pill in a 44pt target, selected = ink fill.
  const sectionLabel = { margin: "20px 0 4px" };
  const row = { display: "flex", columnGap: 8, flexWrap: "wrap" };
  const opt = (key, id, label, extra) => (
    <button key={id} aria-pressed={f[key] === id} onClick={() => set(key, id)} className="duo-chip"><span>{extra}{label}</span></button>
  );
  return (
    <FieldSheet title="Filters" onClose={onClose}>
      <div className="duo-sect" style={{ ...sectionLabel, marginTop: 4 }}>Show</div>
      <div style={row}>
        {opt("filter", "all", "All")}
        {opt("filter", "saved", `Saved${savedCount ? ` · ${savedCount}` : ""}`)}
        {opt("filter", "now", "Now")}
      </div>
      <div className="duo-sect" style={sectionLabel}>Tier</div>
      <div style={row}>
        {opt("tierFilter", "all", "All tiers")}
        {opt("tierFilter", "legend", "Legendary")}
        {opt("tierFilter", "head", topTierLabel(true))}
        {opt("tierFilter", "prime", "Prime time")}
        {opt("tierFilter", "open", "Openers")}
      </div>
      <div className="duo-sect" style={sectionLabel}>Stage</div>
      <div style={row}>
        {opt("stageFilter", "all", "All stages")}
        {STAGES.map(s => opt("stageFilter", s.id, s.short || s.name))}
      </div>
      {dayGenres.length > 0 && (
        <>
          <div className="duo-sect" style={sectionLabel}>Genre</div>
          <div style={row}>
            {opt("genreFilter", "all", "All genres")}
            {dayGenres.map(g => opt("genreFilter", g, g))}
          </div>
        </>
      )}
      <div className="duo-sect" style={sectionLabel}>Sort by</div>
      <div style={row}>
        {opt("sortBy", "time", "Time")}
        {opt("sortBy", "tier", "Tier")}
        {opt("sortBy", "stage", "Stage")}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 24 }}>
        <FieldButton kind="secondary" onClick={() => onReset()} style={{ width: "auto", flex: "0 0 auto" }}>Reset</FieldButton>
        <FieldButton onClick={() => onApply(f)} style={{ flex: 1 }}>Show {matchCount} {matchCount === 1 ? "set" : "sets"}</FieldButton>
      </div>
    </FieldSheet>
  );
}


// A value the data uses to mean "unknown" is not content. Several festival
// modules fill genre/country with "—", so ACL rows read "BMI Stage · —".
// Drop it rather than print a separator that leads nowhere.
function _lineupMetaValue(v) {
  const s = String(v == null ? "" : v).trim();
  if (!s || /^[-–—?·.\s]+$/.test(s) || /^(tba|tbd|n\/?a|unknown)$/i.test(s)) return null;
  return s;
}
// "FRI" → "Fri", for the compact bar's one-line summary.
const _lineupDayWord = (w) => { const s = String(w || ""); return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase(); };
// A lineup published without a day split arrives as ONE bucket labelled
// "TBA" (Dreamstate, Decadence…). As a day tab it read "TBA 20" and the
// folded bar "Tba 20", which looks like a broken date. Name it for what it
// is: the whole lineup, over the festival's real date range.
const _lineupUnsplit = (stats) => Array.isArray(stats) && stats.length === 1 && /^tba$/i.test(String(stats[0]?.label || "").trim());
const _lineupUnsplitRange = (n) => {
  try { return FESTIVAL_CONFIG.dayDates?.[n]?.name || FESTIVAL_CONFIG.dates || ""; } catch { return ""; }
};

// The day's headliners as a billboard at the top of the list: the festival's
// own licensed photo behind the biggest names on the bill, closer first
// (Jake, Nov 18: "make everything top tier with a wow factor"). No artist
// photo here: a Spotify image may only be shown uncropped with nothing over it.
// Shown on a day that is not running; on the running night Now leads instead.
function _lineupHeadliners(dayArtists) {
  const timed = a => !!a.start && !setTimesUnconfirmed(a);
  const late = (x, y) => (timed(y) ? toNightMin(y.start) : -1) - (timed(x) ? toNightMin(x.start) : -1);
  // The poster's own top line, when the festival published one.
  const billed = dayArtists.filter(isTopBilled);
  if (billed.length) return { acts: billed.slice().sort(late).slice(0, 3), billed: true };
  // Otherwise the closer of each of the first three stages, main stage first:
  // the hour-derived tier misses a night that ends before 11 PM.
  const acts = [];
  for (const st of STAGES) {
    const sets = dayArtists.filter(a => a.stage === st.id && timed(a));
    if (!sets.length) continue;
    acts.push(sets.slice().sort(late)[0]);
    if (acts.length === 3) break;
  }
  return { acts, billed: false };
}
// A day that has already happened is no place for "who to catch".
function _lineupDayOver(day) {
  const m = FESTIVAL_CONFIG.dayDates?.[day];
  if (!m?.y) return false;
  const left = _calendarDaysUntil(`${m.y}-${String(m.m + 1).padStart(2, "0")}-${String(m.d).padStart(2, "0")}`, Date.now());
  return left != null && left < 0;
}
function LineupHeadliners({ acts, billed, dayLabel, onOpen }) {
  const rec = typeof festivalArtFor === "function" ? festivalArtFor(FESTIVAL_CONFIG.id) : null;
  const [failed, setFailed] = React.useState(false);
  const photo = rec && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card || "") && !failed ? rec.card : null;
  // Top of the poster when it bills one; else these are just the last sets
  // on each stage, so the card says so rather than calling them headliners.
  const word = billed ? topTierLabel(acts.length > 1) : "Closing the night";
  return (
    <section data-lineup-headliners aria-label={`${dayLabel} ${word.toLowerCase()}`} style={{ margin: "8px 0 12px" }}>
      <div className={`lh-card${photo ? "" : " plain"}`}>
        {photo && (
          <span className="lh-media" aria-hidden="true">
            <img src={`./${photo}`} alt="" decoding="async" onError={() => setFailed(true)} />
            <span className="lh-scrim" />
          </span>
        )}
        <span className="lh-eyebrow">{dayLabel} · {word}</span>
        <ol className="lh-list">
          {acts.map((a, i) => {
            const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE).name;
            const when = a.start && !setTimesUnconfirmed(a) ? fmt12(a.start) : null;
            return (
              <li key={a.id}>
                <button data-lineup-headliner={a.id} className="lh-act" onClick={() => onOpen(a.id)}
                  aria-label={`${a.name}${when ? ", " + when : ""}${stage ? ", " + stage : ""}`}>
                  <span className={`lh-name${i === 0 ? " top" : ""}`}>{actDisplayName(a.name)}</span>
                  <span className="lh-meta">{[when, stage].filter(Boolean).join(" · ")}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

// The one element that scrolls: the grid's own box in GRID, else the list.
function _lineupScroller() {
  return document.querySelector("[data-grid-scroll]") || document.querySelector("[data-lineup-scroll]");
}

function LineupScreen({ state, setState }) {
  // Names are never truncated: fit each list name to its row after every
  // render and on resize.
  useFitNames(() => document.querySelector("[data-lineup-scroll]"));
  // Highlight-on-arrival: ArtistScreen "SCHEDULE" hands off `lineupHighlight`.
  // Force the day to that artist's day so the flash actually has a target,
  // even if state.lineupDay was set to something else by an earlier route.
  const highlightId = state.lineupHighlight || null;
  const [day, setDay] = React.useState(() => {
    if (highlightId) {
      const a = ARTISTS.find(x => x.id === highlightId);
      if (a) return a.day;
    }
    // Before a festival says who plays which day, some or all of its days hold
    // nobody: open on the first that does, or on Day TBA.
    const want = state.lineupDay || NOW.day, has = n => activeLineup().some(x => x.day == n);
    if (has(want)) return want;
    const first = DAYS.find(d => has(d.n));
    return first ? first.n : has(null) ? null : want;
  });
  // This festival is open with its lineup published and its schedule still to
  // come (founder call 2026-09-15: show the lineup, don't hold the festival
  // back). The screen has to SAY that — a list of acts whose every time reads
  // "—" otherwise looks like the app failed to load them.
  const _schedTBA = (typeof isScheduleTBA === "function" && isScheduleTBA()) || shortlistMode();
  // Wholly untimed (no act has a set time): what the user saves is a
  // SHORTLIST, and search and the shortlist span every day.
  const _untimed = shortlistMode();
  const crew = useCrewMembers();
  const [filter, setFilter] = React.useState("all"); // all | saved
  const [stageFilter, setStageFilter] = React.useState("all"); // all | stage id
  const [tierFilter, setTierFilter] = React.useState("all"); // all | head | prime | open | legend
  const [wizardOpen, setWizardOpen] = React.useState(false);
  const [genreFilter, setGenreFilter] = React.useState("all");
  // Sort: time (chronological), tier (headliners first), stage (grouped by stage order)
  const [sortBy, setSortBy] = React.useState("time");
  // A choice festival (every act plays both weekends, Coachella 2027) has
  // weekends too, but nothing in the lineup tags them: the user picks one.
  const _wkChoice = weekendIsUsersChoice();
  const hasWeekends = _wkChoice || ARTISTS.some(a => a.weekend && a.weekend !== "both");
  // Two-weekend festivals: pick a weekend (no "Both" — it stacked W1/W2 acts in
  // the same slot and read as clutter). Single-weekend festivals stay "all" so
  // their (untagged) sets aren't filtered out, and the selector below is hidden
  // anyway via hasWeekends.
  //
  // The DEFAULT comes from the same resolver the clock and now-playing use
  // (dayDateFor / _weekendShiftMs in data.jsx), not a hardcoded "W1". Once the
  // rest of the app learned which weekend the user is actually on, leaving this
  // pinned to W1 would have opened a fresh seam in place of the old one: on
  // Saturday of Weekend 2, "now playing" would name a W2 act while this list
  // still opened on Weekend 1. The user can still switch freely — this only
  // decides which one is showing when the screen opens.
  // A choice festival opens on the weekend the user picked, or on "all" (no
  // weekend implied) until they pick one; the toggle then asks.
  const [weekendFilter, _setWeekendFilter] = React.useState(
    () => _wkChoice ? (chosenWeekend() || "all")
      : hasWeekends ? (_weekendShiftMs(FESTIVAL_CONFIG) ? "W2" : "W1") : "all"); // W1 | W2 (| "all" only when no weekends, or none chosen yet)
  const setWeekendFilter = (w) => { if (_wkChoice) chooseWeekend(FESTIVAL_CONFIG, w); _setWeekendFilter(w); };
  const [q, setQ] = React.useState(""); // artist/stage/genre search
  // Search is one icon in the header (the board's), not a standing field: the
  // field opens on a tap and stays while it holds a term.
  const [searchOpen, setSearchOpen] = React.useState(false);

  // After the screen renders, scroll the highlighted card/block into view and
  // let the CSS flash play. Then clear the highlight so re-mounts don't fire
  // the animation again. Querying the DOM (vs. holding a ref through both
  // list + grid views) keeps this independent of which view is active.
  React.useEffect(() => {
    if (!highlightId) return;
    const scroller = setTimeout(() => {
      const el = document.querySelector('[data-lineup-highlight="true"]');
      if (el) try { el.scrollIntoView({ behavior: "smooth", block: "center" }); } catch {}
    }, 100);
    const clearer = setTimeout(() => {
      setState(s => ({ ...s, lineupHighlight: null }));
    }, 2400);
    return () => { clearTimeout(scroller); clearTimeout(clearer); };
  }, [highlightId]);
  // Filter panel collapses by default — three chip rows (tier/stage/genre)
  // were dominating the top of the screen even when the user wasn't using
  // them. Active filters surface as dismissable chips so a user can clear
  // them without re-opening the panel.
  const [filterSheetOpen, setFilterSheetOpen] = React.useState(false);
  const [viewModePref, setViewMode] = React.useState(() => {
    try { return localStorage.getItem('plursky_lineup_view') || 'list'; } catch { return 'list'; }
  });
  React.useEffect(() => { try { localStorage.setItem('plursky_lineup_view', viewModePref); } catch {} }, [viewModePref]);
  // With no set times there is no timetable to draw, so the grid is not merely
  // un-offered (the toggle is hidden) — it must not be the ACTIVE mode either.
  // `plursky_lineup_view` persists across a festival switch, and viewMode
  // drives the scroll container and both row blocks further down: a stale
  // "grid" carried in from EDC would have rendered an unscrollable, EMPTY
  // screen here — no grid, because gridLead is false, and no list, because
  // `viewMode === "list"` was false too. Resolve it once, here.
  const viewMode = _schedTBA ? "list" : viewModePref;

  // ── Collapsing header ────────────────────────────────────────────────────
  // The header lies OVER the list, never beside it. The list's own box starts
  // under the compact bar and never changes size; a spacer at the top of its
  // content (--lh-over: how much taller the full header is than the bar) holds
  // the room the open header covers. So the list moves exactly as far as the
  // finger, whatever the header does. (It used to share the column: folding
  // mid-drag slid the whole list up by the header's height on top of the
  // swipe, 340px of travel for a 216px drag. Jacob, 2026-12-27: "it scrolls
  // down way too fast".)
  //   flow       near the top the header scrolls away with the list, 1:1
  //   collapsed  past it, the compact bar
  //   pinned     brought back over the list by an upward scroll or a tap
  const [collapsed, setCollapsed] = React.useState(false);
  const collapsedRef = React.useRef(false);
  const pinnedRef = React.useRef(false);
  const overRef = React.useRef(0);
  const frameRef = React.useRef(null);
  const compactRef = React.useRef(null);
  const filtersRef = React.useRef(null);
  const reduceMotion = typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  // Draws the header where its state says. Written straight to the DOM, so it
  // keeps up with the scroll without a render.
  const placeHeader = React.useCallback((animate) => {
    const el = filtersRef.current, frame = frameRef.current;
    if (!el || !frame) return;
    const sc = _lineupScroller(), over = overRef.current;
    const y = collapsedRef.current ? over : pinnedRef.current ? 0 : Math.max(0, Math.min(over, sc ? sc.scrollTop : 0));
    el.style.transition = animate && !reduceMotion ? "transform 240ms ease" : "none";
    el.style.transform = y ? `translateY(${-y}px)` : "none";
    // GRID's stage names stick below a header that is pinned over the grid.
    frame.style.setProperty("--lh-pin", (pinnedRef.current && !collapsedRef.current ? over : 0) + "px");
  }, [reduceMotion]);
  const setHeader = React.useCallback((fold, pin, animate = true) => {
    collapsedRef.current = fold; pinnedRef.current = !fold && pin;
    setCollapsed(fold); placeHeader(animate);
  }, [placeHeader]);
  // Opening at the current hour HOLDS the hour while the page settles: until
  // the user's first input (touch, wheel, pointer, key) or 1.5 s, whichever
  // comes first. Until then nothing the page does moves the list off it, and
  // no scroll event folds or unfolds the header, because none is the user.
  const openHoldRef = React.useRef(false);
  // Puts the hour back at the top while the list has not been touched; says
  // whether it did. Set by the hold effect below.
  const reanchorRef = React.useRef(/** @type {null | (() => boolean)} */ (null));
  // A tap that unfolds may be followed by a small scroll the page makes; for
  // a moment that is not a drag.
  const tapLockRef = React.useRef(0);
  const unfoldByTap = () => { tapLockRef.current = performance.now() + 400; setHeader(false, true); };
  // Everything above the first row (the header's room, then the plan's cards)
  // is one block, and its height is remembered: a card that arrives late, or a
  // header that grows, must not push the rows the reader is on. The scroll
  // that makes up for it is the app's own, never a swipe that folds the header.
  const topHRef = React.useRef(0);
  const ownScrollRef = React.useRef(0);
  const topEl = () => _lineupScroller()?.querySelector("[data-lineup-top], [data-grid-lead]") || null;
  // Both heights are measured, not guessed (text size, weekend row, search).
  React.useLayoutEffect(() => {
    const el = filtersRef.current, bar = compactRef.current, frame = frameRef.current;
    if (!el || !bar || !frame) return undefined;
    let top = null;
    const measure = () => {
      const h = el.offsetHeight, c = bar.offsetHeight, over = Math.max(0, h - c), was = overRef.current;
      frame.style.setProperty("--lh-full", h + "px");
      frame.style.setProperty("--lh-bar", c + "px");
      frame.style.setProperty("--lh-over", over + "px");
      overRef.current = over;
      const sc = _lineupScroller(), t = topEl(), topWas = topHRef.current, topH = t ? t.offsetHeight : 0;
      topHRef.current = topH;
      const first = t !== top;
      if (first) { if (ro && top) ro.unobserve(top); top = t; if (ro && t) ro.observe(t); }
      if (sc && sc.scrollTop > 0 && !reanchorRef.current?.()) {
        // GRID scrolls to the hour before this first runs, while the header's
        // room is still 0: the room it did not know about is added here.
        const at = sc.scrollTop, shift = first ? over - was : at >= topWas ? topH - topWas : at >= was ? over - was : 0;
        if (shift) { sc.scrollTop = at + shift; ownScrollRef.current += sc.scrollTop - at; }
      }
      placeHeader(false);
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    measure();
    if (ro) { ro.observe(el); ro.observe(bar); }
    return () => { if (ro) ro.disconnect(); };
  }, [viewMode, placeHeader]);
  React.useEffect(() => {
    // The scrolling element differs by mode: LIST scrolls the page body,
    // GRID scrolls the grid itself (it owns the only scroll region there).
    let el = null, lastY = 0, lastInput = -1e9, up = 0, down = 0;
    const onInput = () => { lastInput = performance.now(); };
    const onKey = (e) => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End| )$/.test(e.key)) onInput(); };
    const attach = () => {
      const next = _lineupScroller();
      if (next === el) return;
      if (el) { el.removeEventListener("scroll", onScroll); el.removeEventListener("wheel", onInput); el.removeEventListener("touchmove", onInput); }
      el = next;
      lastY = el ? el.scrollTop : 0;
      if (el) {
        el.addEventListener("scroll", onScroll, { passive: true });
        el.addEventListener("wheel", onInput, { passive: true });
        el.addEventListener("touchmove", onInput, { passive: true });
      }
    };
    // Read straight through — no rAF: coalescing it behind a frame made the
    // collapse silently never fire under a throttled rAF.
    function onScroll() {
      if (!el) return;
      const y = el.scrollTop, over = overRef.current, d = y - lastY - ownScrollRef.current, t = performance.now();
      lastY = y; ownScrollRef.current = 0;
      if (d > 0) { down += d; up = 0; } else if (d < 0) { up -= d; down = 0; } else { up = 0; down = 0; }
      if (openHoldRef.current) return;
      if (collapsedRef.current) {
        // Back inside the header's own room: it scrolls in with the list.
        if (y < over) { setHeader(false, false, false); return; }
        // Only an upward scroll the user makes brings it back over the list.
        if (up > 24 && t - lastInput < 1500 && t > tapLockRef.current) setHeader(false, true);
        return;
      }
      if (pinnedRef.current) {
        if (y <= 0) pinnedRef.current = false;
        else if (down > 8 && t - lastInput < 1500 && t > tapLockRef.current) setHeader(y >= over, false);
        return;
      }
      if (over > 0 && y >= over) setHeader(true, false, false);
      else placeHeader(false);
    }
    attach();
    window.addEventListener("keydown", onKey, true);
    // The grid mounts a beat after a mode switch, so retry once.
    const t = setTimeout(attach, 120);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey, true);
      if (el) { el.removeEventListener("scroll", onScroll); el.removeEventListener("wheel", onInput); el.removeEventListener("touchmove", onInput); }
    };
  }, [viewMode, day, placeHeader, setHeader]);
  // GRID opens collapsed: the grid IS the content there, and an expanded
  // header left it ~390px of an 812px screen. LIST opens expanded, the title
  // first, EXCEPT on the night that is running: there it opens at the current
  // hour (Jake, 2026-10-06), scrolled to the first set of this hour or the
  // earliest one still playing ([data-open-anchor]), with the header folded
  // as GRID's is. Scrolling up, or a tap on the bar, restores the header.
  // Late on the running night the sets after the hour are shorter than the
  // screen, so scrollTop maxes out with the hour still far down the list
  // (ACL Fri 20:30: 407px). The tail after the last set takes up exactly the
  // difference, never more; it exists only on the running night.
  const fitOpenTail = (sc) => {
    const a = sc.querySelector("[data-open-anchor]"), tail = sc.querySelector("[data-open-tail]");
    if (!a || !tail) return;
    const top = a.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
    const base = sc.scrollHeight - tail.offsetHeight;
    const need = Math.max(0, Math.ceil(top + sc.clientHeight - base));
    if (Math.abs(need - tail.offsetHeight) > 1) tail.style.height = need + "px";
  };
  // A new list is placed from its top by the effects below, so the height
  // above its rows starts again from here, with nothing to make up for.
  React.useLayoutEffect(() => { topHRef.current = topEl()?.offsetHeight || 0; },
    [day, viewMode, weekendFilter, filter, stageFilter, genreFilter, tierFilter, sortBy, q]);
  // The tail is the open's alone: a filter, search or sort on the running
  // night is a new list that does not scroll to the hour, so the tail goes
  // back to 0 rather than end it in blank space. Declared before the open
  // effect, so a change that also reopens (day, weekend) is sized after it.
  React.useLayoutEffect(() => {
    const tail = document.querySelector("[data-lineup-scroll] [data-open-tail]");
    if (tail) tail.style.height = "0px";
    // That new list clamps the scroller back to the top, and no scroll the
    // user drove reaches onScroll, so a header the open folded stayed folded:
    // My plan on a live night hid Share and Calendar under the list. Inside
    // the header's own room it is open, the same rule onScroll applies.
    const sc = viewMode === "list" && document.querySelector("[data-lineup-scroll]");
    // A narrower list is read from its first row, not from wherever the last
    // one was: the clash card at its top opened half scrolled away.
    if (sc && !pinnedRef.current && sc.scrollTop > overRef.current) sc.scrollTop = overRef.current;
    else if (sc && pinnedRef.current) sc.scrollTop = 0;
    if (sc && sc.scrollTop < overRef.current && collapsedRef.current) setHeader(false, false, false);
  }, [filter, stageFilter, genreFilter, tierFilter, sortBy, q, setHeader]);
  React.useLayoutEffect(() => {
    if (viewMode === "list") {
      const sc = document.querySelector("[data-lineup-scroll]");
      const anchor = sc && sc.querySelector("[data-open-anchor]");
      if (anchor) {
        fitOpenTail(sc);
        const top = anchor.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop;
        // Near the top already (the night's first hour): open as any other day.
        if (top > overRef.current + 56) {
          openHoldRef.current = true;
          sc.scrollTop = top;
          setHeader(true, false, false);
          return;
        }
      }
    }
    openHoldRef.current = false;
    // Another day in LIST is another list: it starts at its top, header open.
    const l = viewMode === "list" ? document.querySelector("[data-lineup-scroll]") : null;
    if (l) l.scrollTop = 0;
    // GRID opens scrolled past the header's room, so it opens on the bar.
    const g = viewMode === "grid" ? document.querySelector("[data-grid-scroll]") : null;
    if (g && g.scrollTop < overRef.current) g.scrollTop = overRef.current;
    setHeader(!!g && overRef.current > 0 && g.scrollTop >= overRef.current - 1, false, false);
  }, [day, viewMode, weekendFilter, setHeader]);
  // The hold: re-anchor whenever the list box or anything above the hour
  // resizes (the fold shrinks the plan actions; Chrome's scroll anchoring
  // compensates, WebKit's does not), and let go on the first input.
  React.useEffect(() => {
    if (!openHoldRef.current) return undefined;
    const sc = document.querySelector("[data-lineup-scroll]");
    if (!sc) return undefined;
    let held = sc.scrollTop;
    const reanchor = () => {
      const a = sc.querySelector("[data-open-anchor]");
      if (!a) return false;
      // Past the hold it goes on only while the list is where it was left: a
      // scroll with no input event (a screen reader's) ends it too.
      if (!openHoldRef.current && Math.abs(sc.scrollTop - held) > 1) { stop(); return false; }
      fitOpenTail(sc);
      const at = sc.scrollTop, top = a.getBoundingClientRect().top - sc.getBoundingClientRect().top + at;
      if (Math.abs(at - top) > 1) { sc.scrollTop = top; ownScrollRef.current += sc.scrollTop - at; }
      held = sc.scrollTop;
      return true;
    };
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { reanchor(); }) : null;
    if (ro) {
      ro.observe(sc);
      for (const c of sc.children) { if (c.hasAttribute("data-open-anchor")) break; ro.observe(c, { box: "border-box" }); }
    }
    const INPUT = ["wheel", "touchstart", "pointerdown", "keydown"];
    // After 1.5 s scrolls count as the user's again, but late fonts and names
    // that refit above the hour still must not move it off the top.
    const settle = setTimeout(() => { reanchor(); openHoldRef.current = false; }, 1500);
    function stop() {
      clearTimeout(settle); if (ro) ro.disconnect(); reanchorRef.current = null;
      INPUT.forEach(e => window.removeEventListener(e, release, true));
    }
    // The fold may still be settling when the hold lets go: size the tail to
    // the final box once more, so it never adds more room than the hour needs.
    function release() { openHoldRef.current = false; stop(); fitOpenTail(sc); }
    INPUT.forEach(e => window.addEventListener(e, release, { capture: true, passive: true }));
    reanchorRef.current = reanchor;
    reanchor();
    return stop;
  }, [day, viewMode, weekendFilter]);
  // v138: per-day section refs (kept for potential future use).
  const gridSectionRefs = React.useRef({});

  // v140: force a re-render every 30 s so the NOW indicator line on the
  // grid, the "● LIVE" pills, and the time-cursor on the saved-sets
  // sidebar all advance without needing the user to close-and-reopen
  // the app. NOW is a Proxy that recomputes on each access — the only
  // thing missing was a trigger to recommit React's rendered output.
  const [, _tickT] = React.useReducer(x => x + 1, 0);
  React.useEffect(() => {
    const id = setInterval(_tickT, 30000);
    return () => clearInterval(id);
  }, []);

  // (v165: grid now shows one day at a time like list, so the scroll-to-
  // section listener and sessionStorage position restore are no longer needed.)
  // Active-filter count powers the badge on the FILTERS trigger button — replaces
  // the old in-page dismissable-chip strip. "filter !== all" (Mine vs All) and
  // sortBy counted because they're meaningful state diverging from defaults.
  const activeFilterCount = (tierFilter !== "all" ? 1 : 0)
                          + (stageFilter !== "all" ? 1 : 0)
                          + (genreFilter !== "all" ? 1 : 0)
                          + (filter !== "all" ? 1 : 0)
                          + (sortBy !== "time" ? 1 : 0);
  React.useEffect(() => setGenreFilter("all"), [day]);
  // Which of the three content chips are narrowing the list right now, and
  // — when exactly one is — what to call it in an empty state. `filter`
  // (ALL/MINE) is deliberately NOT in here: "you have not saved anything" is
  // a different sentence and the branch below already says it.
  const _chipFilterActive = tierFilter !== "all" || stageFilter !== "all" || genreFilter !== "all";
  const _emptyChipLabel = (() => {
    const named = [
      stageFilter !== "all" ? (STAGES.find(s => s.id === stageFilter) || {}).name : null,
      genreFilter !== "all" ? genreFilter : null,
    ].filter(Boolean);
    return (named.length === 1 && tierFilter === "all") ? named[0] : null;
  })();


  const matchesActive = (a) => {
    if (weekendFilter !== "all" && !actPlaysWeekend(a, weekendFilter)) return false;
    if (filter === "saved" && !state.saved.includes(a.id)) return false;
    if (filter === "now" && !isSetLive(a)) return false;
    if (stageFilter !== "all" && a.stage !== stageFilter) return false;
    if (genreFilter !== "all" && a.genre !== genreFilter) return false;
    if (tierFilter === "head"   && a.tier !== 3) return false;
    if (tierFilter === "prime"  && a.tier !== 2) return false;
    if (tierFilter === "open"   && a.tier !== 1) return false;
    if (tierFilter === "legend" && !isLegendary(a)) return false;
    return true;
  };

  const spotifyMatchedIds = React.useMemo(() => {
    try { return new Set(JSON.parse(localStorage.getItem('spotify_matched_ids_v1') || '[]')); }
    catch { return new Set(); }
  }, []);

  const dayGenres = React.useMemo(() => {
    const freq = {};
    lineupFor(weekendFilter).filter(a => a.day === day).forEach(a => {
      if (a.genre) freq[a.genre] = (freq[a.genre] || 0) + 1;
    });
    return Object.entries(freq)
      .filter(([, n]) => n >= 2)
      .sort((a, b) => b[1] - a[1])
      .map(([g]) => g);
  }, [day, weekendFilter]);

  // Memoized so the 6-filter chain + sort only recomputes when an input
  // actually changes — was rebuilding over all 400+ artists on every render
  // (perf jank on older phones, report-card #8). Search (#3) folds in here.
  // "Now" rows change with the clock, so that filter re-derives on each 30 s tick.
  const _nowBucket = filter === "now" ? Math.floor(Date.now() / 30000) : 0;
  const savedSetIds = React.useMemo(() => new Set(state.saved), [state.saved]);
  // Untimed: a search term or the shortlist reads every day at once, so an
  // act is found wherever it plays (Day TBA included) without tapping days.
  const _acrossDays = _untimed && (!!q.trim() || filter === "saved");
  const dayArtists = React.useMemo(() => {
    const term = q.trim();
    return lineupFor(weekendFilter)
      .filter(a => _acrossDays || a.day === day)
      .filter(a => weekendFilter === "all" || actPlaysWeekend(a, weekendFilter))
      .filter(a => filter === "all" || (filter === "saved" ? savedSetIds.has(a.id) : isSetLive(a)))
      .filter(a => stageFilter === "all" || a.stage === stageFilter)
      .filter(a => genreFilter === "all" || a.genre === genreFilter)
      .filter(a => {
        if (tierFilter === "all") return true;
        if (tierFilter === "head") return a.tier === 3;
        if (tierFilter === "prime") return a.tier === 2;
        if (tierFilter === "open") return a.tier === 1;
        if (tierFilter === "legend") return isLegendary(a);
        return true;
      })
      .filter(a => {
        if (!term) return true;
        const st = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
        return billedNameMatches(a.name, term)
          || billedNameMatches(a.genre, term)
          || billedNameMatches(st?.name, term);
      })
      .sort((a, b) => {
        // Across days (untimed search or shortlist): in day order, pending last.
        if (_acrossDays && a.day !== b.day) return (a.day ?? 99) - (b.day ?? 99);
        // Ties broken by toNightMin, NOT by an hour-only slot. This used to
        // be a local `toSlot` that returned just the HOUR, so every set
        // starting in the same hour compared equal and the "time" sort fell
        // back to array order — which is stage-grouped. On EDC, where the
        // module was written and sets start on the hour or half hour, that
        // was invisible. On any festival with off-the-hour starts it is not:
        // Portola's 2:40 / 2:45 / 2:50 block listed as 2:40, 2:45, 2:50,
        // 2:45, and Lollapalooza, Summerfest and Outside Lands are all
        // shipping the same misorder today. toNightMin is right there in
        // this file, keeps the same early-AM rollover, and counts minutes.
        // Found 2026-09-06 rendering the Portola lineup.
        if (sortBy === "tier") {
          if (a.tier !== b.tier) return b.tier - a.tier;
        } else if (sortBy === "stage") {
          const ai = STAGES.findIndex(s => s.id === a.stage);
          const bi = STAGES.findIndex(s => s.id === b.stage);
          if (ai !== bi) return ai - bi;
        }
        return compareSetsByTime(a, b, STAGES);
      });
  }, [day, weekendFilter, filter, stageFilter, genreFilter, tierFilter, sortBy, q, savedSetIds, _nowBucket, _acrossDays]);

  // When a search empties the current day, the overwhelmingly common reason is
  // that the artist plays a DIFFERENT day — so say so rather than leaving the
  // user to tap all three chips to find out. Same name/genre/stage test as the
  // filter above, day deliberately ignored.
  const _otherDayHits = React.useMemo(() => {
    const term = q.trim();
    if (!term) return 0;
    return lineupFor(weekendFilter).filter(a => {
      if (a.day === day) return false;
      const st = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
      return billedNameMatches(a.name, term)
        || billedNameMatches(a.genre, term)
        || billedNameMatches(st?.name, term);
    }).length;
  }, [q, day, weekendFilter]);

  // Per-day saved counts + conflict counts — memoized on saved and on the
  // weekend being shown (was an O(n²)-per-day overlap loop on every render,
  // report-card #8; without weekendFilter the chips kept the first weekend's
  // counts after the toggle flipped, round 5).
  // L3: windows and kept-both pairs change clash counts on any screen.
  const attendV = useAttendVersion();
  const _hasPendingDay = React.useMemo(() => _untimed && lineupFor(weekendFilter).some(a => a.day == null), [_untimed, weekendFilter]);
  const dayStats = React.useMemo(() => [...DAYS, ...(_hasPendingDay ? [{ n: null, label: "DAY", date: "Day TBA" }] : [])].map(d => {
    const savedThisDay = lineupFor(weekendFilter).filter(x => x.day === d.n && savedSetIds.has(x.id));
    let clashes = 0;
    for (let i = 0; i < savedThisDay.length; i++)
      for (let j = i + 1; j < savedThisDay.length; j++)
        if (setsClash(savedThisDay[i], savedThisDay[j], undefined, state.saved)) clashes++;
    return { ...d, count: savedThisDay.length, clashes };
  }), [savedSetIds, weekendFilter, attendV, _hasPendingDay]);
  const totalSaved = React.useMemo(() => dayStats.reduce((s, d) => s + d.count, 0), [dayStats]);

  // conflicts: 2+ saved sets overlap in time
  const savedToday = React.useMemo(
    () => lineupFor(weekendFilter).filter(a => a.day === day && savedSetIds.has(a.id)),
    [day, savedSetIds, weekendFilter]
  );
  // v141: pairs the user has explicitly "kept both" on — we still show them
  // as conflicts in the per-card ⚠ chip (information stays available) but
  // skip them in the top-level ConflictResolver card so it stops nagging.
  const [syncOpen, setSyncOpen] = React.useState(false);
  const hasFeed = FESTIVALS_REGISTRY.some(e => e.available && e.config.id === FESTIVAL_CONFIG.id);
  // Kept-both pairs and attend windows live in data.jsx (L3): one store, one
  // predicate (setsClash) for every screen. attendV re-runs the counts.
  const [splitPair, setSplitPair] = React.useState(null);
  const ackPair = (idA, idB) => {
    const a = ARTISTS.find(x => x.id === idA), b = ARTISTS.find(x => x.id === idB);
    if (a && b) acceptClash(a, b);
  };
  // conflictById: artist.id → the saved SETS (whole acts) this artist clashes
  // with, so a row can name the other side: who, when and where.
  // Powers the per-card ⚠ chip so users can spot WHICH saved sets clash, not
  // just the day-tab total. Memoized — was an O(n²) overlap loop on every
  // render (report-card #8); now only recomputes when saved/day/acks change.
  // L3: a clash is setsClash (attend windows overlap, not kept both). A kept-
  // both pair is not an alarm any more: its rows get a quiet "Overlap
  // accepted" (acceptedById) instead of the clash red.
  const { conflicts, conflictById, acceptedById } = React.useMemo(() => {
    const _conflicts = [];
    const _byId = {}, _acc = {};
    for (let i = 0; i < savedToday.length; i++) {
      for (let j = i + 1; j < savedToday.length; j++) {
        const a = savedToday[i], b = savedToday[j];
        if (setsClash(a, b, undefined, state.saved)) {
          _conflicts.push([a, b]);
          (_byId[a.id] = _byId[a.id] || []).push(b);
          (_byId[b.id] = _byId[b.id] || []).push(a);
        } else if (setsOverlapAccepted(a, b, undefined, state.saved)) {
          (_acc[a.id] = _acc[a.id] || []).push(b);
          (_acc[b.id] = _acc[b.id] || []).push(a);
        }
      }
    }
    return { conflicts: _conflicts, conflictById: _byId, acceptedById: _acc };
  }, [savedToday, attendV]);

  // ── The utility stack (#116) ─────────────────────────────────────────────
  // Search, actions, conflict and stage-vibe cards, and Save-the-Day. LIST
  // renders them above the list as before. GRID hands them to TimelineGrid as
  // its `lead`, inside the grid's ONE scroller, so they scroll away with the
  // timetable and come back at the top — no separate show/hide state that
  // can disagree with the scroll position, and no second vertical scroller.
  // Same condition the grid itself renders under.
  const liveSavedCount = savedInLineup(state.saved).length;
  const gridLead = viewMode === "grid" && !(filter === "saved" && liveSavedCount === 0);
  // The floating global Search pill hides in GRID (app.jsx): the grid's own
  // search is one short upward scroll away, and the pill sat on set cards.
  React.useEffect(() => {
    const g = viewMode === "grid";
    setState(s => (!!s.lineupGrid === g ? s : { ...s, lineupGrid: g }));
  }, [viewMode]);

  const online = useOnlineStatus();
  // Tier, stage, genre and sort live in the Filters sheet; its button counts them.
  const otherFilterCount = (tierFilter !== "all" ? 1 : 0) + (stageFilter !== "all" ? 1 : 0)
                         + (genreFilter !== "all" ? 1 : 0) + (sortBy !== "time" ? 1 : 0);
  const textBtn = { ...fieldIconBtn, width: "auto", padding: "0 8px", color: "var(--text-2)", fontSize: 15, fontWeight: 500 };
  // LIST shows "Jump to now" only while the NOW rule is scrolled out of view.
  const [nowOff, setNowOff] = React.useState(false);
  React.useEffect(() => {
    if (viewMode !== "list") return undefined;
    const root = document.querySelector("[data-lineup-scroll]");
    const rule = document.querySelector("[data-now-rule]");
    if (!root || !rule || typeof IntersectionObserver !== "function") { setNowOff(false); return undefined; }
    const io = new IntersectionObserver(([e]) => setNowOff(!e.isIntersecting), { root });
    io.observe(rule);
    return () => io.disconnect();
  }, [viewMode, day, dayArtists, filter, sortBy]);

  // Jump to now: only on the running night. LIST offers it while the NOW rule
  // is out of view, GRID always. It rides in the header (beside the title, and
  // in the compact bar), never over the sets: floating at the bottom it sat
  // on an artist's name.
  const jumpToNow = () => {
    // A header pinned open over the sets would cover the hour it jumps to.
    if (pinnedRef.current) setHeader((_lineupScroller()?.scrollTop || 0) >= overRef.current, false);
    if (viewMode === "grid") {
      const el = document.querySelector("[data-grid-scroll]");
      const nowMin = toNightMin(NOW.time);
      if (el && nowMin >= GRID_START_MIN && nowMin <= GRID_END_MIN) {
        // The utility stack rides above the timetable in the same scroller.
        const lead = el.querySelector("[data-grid-lead]");
        const top = (lead ? lead.offsetHeight : 0) + (nowMin - GRID_START_MIN) * GRID_PX_PER_MIN - 120;
        el.scrollTo({ top: Math.max(overRef.current, top), behavior: reduceMotion ? "auto" : "smooth" });
      }
    } else {
      const r = document.querySelector("[data-now-rule]");
      if (r) try { r.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "center" }); } catch {}
    }
  };
  const nowButton = NOW.night === day && NOW.time && (viewMode === "grid" || (nowOff && filter !== "now" && sortBy === "time")) ? (
    <button data-lineup-now onClick={jumpToNow} aria-label="Jump to now" className="duo-chip" style={{ flex: "none" }}>
      <span><span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: "var(--acc)" }} />Now</span>
    </button>
  ) : null;

  const searchInputRef = React.useRef(null);
  // The compact bar's search button: unfold, then focus the one search input
  // (in GRID it rides the grid's own scroller, so bring that to the top).
  const openSearch = () => {
    setSearchOpen(true);
    unfoldByTap();
    if (viewMode === "grid") {
      const g = document.querySelector("[data-grid-scroll]");
      if (g) try { g.scrollTo({ top: 0 }); } catch {}
    }
    setTimeout(() => { try { searchInputRef.current?.focus({ preventScroll: true }); } catch {} }, reduceMotion ? 0 : 260);
  };
  // The night's sets for the stage strip, and what a stage tap does: LIST
  // narrows to that stage (tap again for all), GRID brings its column into
  // view. The full strip and the folded bar's mini strip share both.
  const overviewSets = lineupFor(weekendFilter).filter(a => a.day === day && (weekendFilter === "all" || actPlaysWeekend(a, weekendFilter)));
  const onOverviewStage = id => {
    if (viewMode === "grid") { window.dispatchEvent(new CustomEvent("plursky:grid-stage", { detail: id })); return; }
    setStageFilter(stageFilter === id ? "all" : id);
  };
  // The mode row's chips, in the header and again in the folded bar (L1): the
  // way between the plan and the grid never scrolls away. `mini` marks the
  // folded copy so a query for the header's chip finds the header's.
  const modeChips = (mini) => (
    <>
      {!_schedTBA && (
        <div role="radiogroup" aria-label="View" style={{ display: "flex", gap: 8, flex: "none" }}>
          {[{ id: "list", label: "List" }, { id: "grid", label: "Grid" }].map(o => (
            <button key={o.id} role="radio" aria-checked={viewMode === o.id} aria-label={o.label} className="duo-chip duo-viewchip"
              data-mini-view={mini ? o.id : undefined}
              onClick={() => setViewMode(o.id)}>
              <span>
                <span className="lbl">{o.label}</span>
                {/* Under 360pt the pair is two icons, so the row fits on one line. */}
                <svg className="ic" aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  {o.id === "list" ? <path d="M8 6 H20 M8 12 H20 M8 18 H20 M4 6 H4.5 M4 12 H4.5 M4 18 H4.5"/> : <path d="M4 4 H10 V10 H4 Z M14 4 H20 V10 H14 Z M4 14 H10 V20 H4 Z M14 14 H20 V20 H14 Z"/>}
                </svg>
              </span>
            </button>
          ))}
        </div>
      )}
      {[{ id: "saved", label: _untimed ? "Shortlist" : "My plan", n: _untimed ? totalSaved : dayStats.find(x => x.n === day)?.count }, { id: "now", label: "Live", n: NOW.night === day ? (NOW.liveIds || []).length : 0 }]
        // No set times yet means nothing can be live: a "Live" chip there is a
        // dead filter (walkthrough W13, DWP before its times were published).
        // The same once the festival has ended.
        .filter(o => !(o.id === "now" && (_untimed || Date.now() > (FESTIVAL_CONFIG.endMs || Infinity)))).map(o => {
        const on = filter === o.id;
        return (
          <button key={o.id} aria-pressed={on} className="duo-chip" style={{ flex: "none" }}
            data-lineup-show={mini ? undefined : o.id} data-mini-show={mini ? o.id : undefined}
            onClick={() => setFilter(on ? "all" : o.id)}>
            <span>
              {o.id === "now" && <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: NOW.night === day ? "var(--live)" : "var(--ink-3)" }} />}
              {o.label}
              {o.n > 0 && <b>{o.n}</b>}
            </span>
          </button>
        );
      })}
    </>
  );
  // What the folded bar says: "Fri 2 · Weekend 1 · All stages", plus a stage
  // or Saved/Now, extra filters and a search term when they narrow the list.
  // L1: folded, the bar keeps the mode chips and a mini stage strip. Not
  // while the schedule is pending (no strip, no grid to jump in).
  const showMini = !_schedTBA;
  const compactSummary = (() => {
    const d = dayStats.find(x => x.n === day);
    const dayText = !d ? "" : _lineupUnsplit(dayStats) ? "All days"
      : `${_lineupDayWord(d.label)} ${String(d.date).split(" ")[1] || ""}`.trim();
    const stageName = stageFilter !== "all" ? (STAGES.find(x => x.id === stageFilter) || {}).name : null;
    const show = [stageName, filter === "saved" ? "My plan" : filter === "now" ? "Live" : null].filter(Boolean).join(" · ") || "All stages";
    const extra = otherFilterCount - (stageFilter !== "all" ? 1 : 0);
    return [
      dayText,
      hasWeekends ? (weekendFilter === "W2" ? "Weekend 2" : weekendFilter === "W1" ? "Weekend 1" : "Pick a weekend") : null,
      show,
      extra > 0 ? `+${extra} filter${extra === 1 ? "" : "s"}` : null,
      q.trim() ? `“${q.trim()}”` : null,
    ].filter(Boolean).join(" · ");
  })();
  const surpriseMe = () => {
    const savedArtists = ARTISTS.filter(a => state.saved.includes(a.id));
    const savedGenres = new Set(savedArtists.map(a => a.genre));
    const unsaved = ARTISTS.filter(a => !state.saved.includes(a.id));
    const pool = savedGenres.size
      ? unsaved.filter(a => savedGenres.has(a.genre))
      : unsaved;
    if (!(pool.length ? pool : unsaved).length) return;
    const pick = (pool.length ? pool : unsaved)[Math.floor(Math.random() * (pool.length || unsaved.length))];
    setState({ ...state, artist: pick.id });
  };
  const searchRow = !(searchOpen || q) ? null : (
    <div data-lineup-search style={{ padding: gridLead ? "8px 12px 0" : "4px 20px 4px" }}>
      <div style={{ position: "relative", display: "flex", alignItems: "center" }}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="2" strokeLinecap="round"
          style={{ position: "absolute", left: 14, pointerEvents: "none", zIndex: 1 }}><circle cx="11" cy="11" r="7"/><path d="M21 21 L16.65 16.65"/></svg>
        <input
          ref={searchInputRef}
          value={q}
          onChange={e => setQ(e.target.value)}
          placeholder="Search artists, stages, genres…"
          aria-label="Search the lineup"
          className="duo-input"
          style={{ padding: "0 44px 0 40px" }}
        />
        {q && (
          <button onClick={() => setQ("")} aria-label="Clear search" style={{ ...fieldIconBtn, position: "absolute", right: 0, color: "var(--text-2)" }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6 L18 18 M18 6 L6 18"/></svg>
          </button>
        )}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "0 -8px" }}>
        <button onClick={surpriseMe} title="Discover a random artist that matches your taste" style={textBtn}>Surprise me</button>
        <button onClick={() => { setQ(""); setSearchOpen(false); }} style={textBtn}>Done</button>
      </div>
    </div>
  );

  // "Save the Day": nothing saved for this day yet → one tap saves its
  // headliners. A quiet row in both modes, gone once the day has a save.
  const saveDayCard = savedToday.length === 0 ? (() => {
    const dayTopPicks = lineupFor(weekendFilter).filter(a => a.day === day && a.tier === 3);
    if (dayTopPicks.length === 0) return null;
    const dayLabel = FESTIVAL_CONFIG.dayDates?.[day]?.name || DAYS.find(d => d.n === day)?.label || `Day ${day}`;
    const topPickIds = dayTopPicks.map(a => a.id);
    const save = () => setState(s => ({ ...s, saved: [...new Set([...s.saved, ...topPickIds])] }));
    return (
      <button data-save-day onClick={save} title={`Save the ${dayTopPicks.length} ${posterBilled() ? "top-billed acts" : "headliners"} for ${dayLabel}`}
        style={{ ...textBtn, color: "var(--ink)", fontWeight: 600 }}>Save top picks · {dayTopPicks.length}</button>
    );
  })() : null;

  // Plan actions belong to the plan: Share, Calendar and schedule Updates
  // show under My plan. With nothing saved for this day the one
  // header action is "Save top picks". Everything else is search (Surprise
  // me) or Filters, one tap away, so scanning sets is what the screen is for.
  // My night stays in the header in every view: it is the plan's entry
  // point and carries the plan-wide clash signal.
  const myNight = totalSaved >= 2 && !_untimed ? (() => {
    const clash = dayStats.some(d => d.clashes > 0);
    return <button onClick={() => setWizardOpen(true)} style={{ ...textBtn, color: clash ? "var(--clash)" : "var(--acc-ink)", fontWeight: 650 }}>{clash && <span aria-hidden="true" style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4, background: "var(--clash)", marginRight: 6, verticalAlign: "1px" }} />}My night</button>;
  })() : null;
  const planActions = filter === "saved" ? (
    <>
      {liveSavedCount > 0 && <ShareLineupButton state={state} weekend={weekendFilter} />}
      {liveSavedCount > 0 && !_untimed && (
        <button onClick={() => { window.plurskyHaptic?.("LIGHT"); exportSavedSetsICS(savedInLineup(state.saved)); }} style={textBtn}>Calendar</button>
      )}
      {liveSavedCount > 0 && _untimed && (
        <span data-untimed-note className="duo-body-s duo-ink2" style={{ fontWeight: 400, padding: "0 4px" }}>Calendar and My night open when set times are announced.</span>
      )}
      {hasFeed && (
        <button data-sched-check onClick={() => setSyncOpen(true)} aria-label="Check for schedule changes" style={textBtn}>Updates</button>
      )}
    </>
  ) : null;
  const actionsRow = (saveDayCard || myNight || planActions) ? (
    <div data-lineup-actions style={{
      display: "flex", alignItems: "center", flexWrap: "wrap",
      padding: gridLead ? "4px 4px 8px 4px" : "0 12px 4px 12px", gap: 4,
    }}>
      {saveDayCard}
      {myNight}
      {planActions}
    </div>
  ) : null;

  const conflictCard = splitPair ? (
    <SplitNightSheet pair={splitPair} onDone={() => setSplitPair(null)} onCancel={() => setSplitPair(null)} />
  ) : conflicts.length > 0 && filter === "saved" ? (
    <ConflictResolver
      conflicts={conflicts}
      onKeep={(keepId, dropId) => {
        noteClashLoser(dropId);
        setState(s => ({ ...s, saved: s.saved.filter(id => id !== dropId) }));
      }}
      onKeepBoth={(pair) => ackPair(pair[0].id, pair[1].id)}
      onSplit={(pair) => setSplitPair(pair)}
    />
  ) : null;

  // L5: the night's clash losers and alerts-only sets, under the resolver.
  const keepAlertsCard = filter === "saved"
    ? <KeepAlertsRows acts={lineupFor(weekendFilter).filter(a => a.day === day)} saved={state.saved} />
    : null;

  const vibeCard = stageFilter !== "all" ? (() => {
    const stage = STAGES.find(s => s.id === stageFilter);
    if (!stage?.vibe) return null;
    return (
      <div style={{ margin: gridLead ? "0 12px 12px" : "4px 20px 12px", padding: "12px 14px", borderRadius: 14, background: "var(--paper-2)" }}>
        <div style={{ ..._fieldEyebrow, color: "var(--text-2)" }}>
          <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 4, background: "var(--text-3)" }} />
          {stage.name} · {stage.vibe}{stage.peak ? ` · peaks ${stage.peak}` : ""}
        </div>
        {stage.desc && <div style={{ marginTop: 4, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>{stage.desc}</div>}
        {stage.vibeNote && <div style={{ marginTop: 4, fontSize: 15, lineHeight: "21px" }}>{stage.vibeNote}</div>}
        <button onClick={() => setState({ ...state, tab: "map", focusStage: stage.id })} style={{ ...textBtn, margin: "4px 0 -8px -8px", color: "var(--acc-ink)" }}>Show on map</button>
      </div>
    );
  })() : null;

  return (
    <ScreenFrame bg="var(--paper)">
      {!online && (
        <div role="status" className="duo-card duo-body-s" style={{ flexShrink: 0, margin: "8px 16px 0", padding: "10px 14px", display: "flex", alignItems: "center", gap: 10, color: "var(--ink-2)", fontWeight: 400 }}>
          <i aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--ink-3)", flexShrink: 0 }} />
          Offline · showing the schedule saved on this phone
        </div>
      )}
      <div ref={frameRef} data-lineup-frame style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", position: "relative", overflow: "hidden" }}>
      {/* The room the compact bar takes. The list starts right under it. */}
      <div aria-hidden="true" style={{ flexShrink: 0, height: "var(--lh-bar, 101px)" }} />
      {/* The whole filter header (title, days, weekend, show row, search)
          scrolls away with the list into one compact bar, and returns on an
          upward scroll or a tap on that bar. Inert while folded so focus
          cannot land on a control nobody can see. The box itself takes no
          touches: only the header inside it does. */}
      <div data-lineup-filters data-collapsed={collapsed ? "1" : "0"}
        inert={collapsed ? "" : undefined} aria-hidden={collapsed || undefined}
        style={{
          position: "absolute", top: 0, left: 0, right: 0, zIndex: 9, overflow: "hidden", pointerEvents: "none",
          maxHeight: collapsed ? 0 : "var(--lh-full, none)",
          opacity: collapsed ? 0 : 1,
          transition: reduceMotion ? "none" : collapsed ? "opacity 160ms ease, max-height 0s linear 160ms" : "opacity 160ms ease",
        }}>
      <div ref={filtersRef} style={{ background: "var(--paper)", pointerEvents: "auto" }}>
      <div data-lineup-header style={{
        padding: "8px 8px 4px 20px",
        display: "flex", alignItems: "center", gap: 4,
      }}>
        {state._navStack?.length > 0 && (
          <button onClick={() => window._popNav?.()} aria-label="Go back" style={{ ...fieldIconBtn, marginLeft: -12 }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6 L9 12 L15 18"/></svg>
          </button>
        )}
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="duo-title" style={{ margin: 0 }}>Lineup</h1>
        </div>
        {nowButton}
        {/* The board's two header actions: search and Filters. */}
        <button data-lineup-search-toggle onClick={() => (searchOpen || q) ? (setQ(""), setSearchOpen(false)) : openSearch()}
          aria-label="Search" aria-expanded={!!(searchOpen || q)} style={{ ...fieldIconBtn, color: "var(--ink-2)" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21 L16.65 16.65"/></svg>
        </button>
        <button data-lineup-filters-open onClick={() => setFilterSheetOpen(true)} aria-label={`Filters${otherFilterCount ? `, ${otherFilterCount} on` : ""}`}
          style={{ ...fieldIconBtn, position: "relative", color: otherFilterCount ? "var(--acc-ink)" : "var(--ink-2)" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 7 H13 M17 7 H20 M4 17 H7 M11 17 H20"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>
          {otherFilterCount > 0 && <b aria-hidden="true" className="duo-data-s" style={{ position: "absolute", top: 6, right: 4, minWidth: 16, height: 16, borderRadius: 8, background: "var(--acc)", color: "var(--on-acc)", fontSize: 11, lineHeight: "16px", textAlign: "center" }}>{otherFilterCount}</b>}
        </button>
      </div>

      {/* Day selector: stays on screen while the list scrolls. Per-day saved
          and clash counts ride on each day, in words for assistive tech. */}
      <div role="tablist" aria-label="Festival day" style={{
        display: "flex", gap: _hasPendingDay ? 16 : 22, flexShrink: 0, flexWrap: "wrap",
        padding: "6px 20px 8px",
      }}>
        {dayStats.map(d => {
          const on = d.n === day;
          const unsplit = _lineupUnsplit(dayStats);
          const label = d.n == null ? "TBA" : unsplit ? "All days" : d.label;
          const dateText = unsplit ? _lineupUnsplitRange(d.n) : String(d.date || "").split(" ")[1];
          return (
            <button key={d.n ?? "tba"} role="tab" aria-selected={on} className="duo-tab"
              aria-label={`${label} ${d.n == null ? "" : unsplit ? dateText : d.date}${d.count ? `, ${d.count} saved` : ""}${d.clashes ? `, ${d.clashes} clash${d.clashes === 1 ? "" : "es"}` : ""}`}
              onClick={() => { setDay(d.n); setState(s => ({ ...s, lineupDay: d.n })); }}>
              <span className="duo-label" style={{ fontSize: 12 }}>{label}</span>
              {d.n != null && <span className="duo-data-s" style={{ color: on ? "var(--ink-2)" : "var(--ink-3)" }}>{dateText}</span>}
              {d.count > 0 && (
                <span aria-hidden="true" className={`day-n${d.clashes ? " clash" : ""}`}>
                  {d.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Weekend toggle, only for multi-weekend festivals like ACL. On a
          choice festival (every act plays both weekends) it carries each
          weekend's dates and, until one is picked, asks. */}
      {hasWeekends && _wkChoice && weekendFilter === "all" && (
        <div data-weekend-ask className="duo-body-s duo-ink2" style={{ margin: "0 20px 6px", fontWeight: 500 }}>Which weekend are you going?</div>
      )}
      {hasWeekends && (
        <div role="tablist" aria-label="Weekend" className="duo-seg" style={{ margin: "0 20px 8px" }}>
          {[{ value: "W1", label: "Weekend 1" }, { value: "W2", label: "Weekend 2" }].map(w => {
            const on = weekendFilter === w.value;
            const dates = _wkChoice ? weekendDatesText(FESTIVAL_CONFIG, w.value).replace(/, \d{4}$/, "") : "";
            return (
              <button key={w.value} role="tab" aria-selected={on} aria-pressed={on} data-weekend={w.value}
                aria-label={dates ? `${w.label}, ${dates}` : undefined}
                onClick={() => setWeekendFilter(w.value)}
                style={dates ? { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, lineHeight: "18px", paddingTop: 6, paddingBottom: 6 } : undefined}>
                <span>{w.label}</span>
                {dates && <span className="duo-body-s" style={{ fontWeight: 400, opacity: 0.8, whiteSpace: "nowrap" }}>{dates}</span>}
              </button>
            );
          })}
        </div>
      )}

      {!_schedTBA && (
        <LineupOverview
          sets={overviewSets}
          savedSet={savedSetIds}
          liveNight={NOW.night === day}
          stageFilter={viewMode === "list" ? stageFilter : "all"}
          onStage={onOverviewStage} />
      )}

      {/* The board's mode row: List or Grid, then My plan and Live as
          toggles (both off = every set). Tier, stage, genre and sort live in
          the Filters sheet behind the header's Filters button. */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "0 20px 6px", borderBottom: "1px solid var(--line)", flexWrap: "wrap", rowGap: 0 }}>
        {modeChips(false)}
      </div>
      {/* LIST: the utility stack folds with the header. GRID: the same
          elements ride INSIDE the grid's one scroller (TimelineGrid lead),
          so they scroll away and leave the timetable (#116). */}
      {!gridLead && searchRow}
      {!gridLead && actionsRow}
      </div>
      </div>

      {/* Folded: one line says what is selected; a tap on it (or any upward
          scroll) brings the full header back, and search is one tap too. */}
      <div data-lineup-compact data-collapsed={collapsed ? "1" : "0"}
        inert={collapsed ? undefined : ""} aria-hidden={collapsed ? undefined : true}
        style={{
          position: "absolute", top: 0, left: 0, right: 0, zIndex: 8, overflow: "hidden",
          maxHeight: collapsed ? "var(--lh-bar, none)" : 0, opacity: collapsed ? 1 : 0,
          transition: reduceMotion ? "none" : collapsed ? "opacity 120ms ease" : "opacity 160ms ease, max-height 0s linear 240ms",
        }}>
        <div ref={compactRef} style={{ background: "var(--paper)", boxShadow: "inset 0 -1px 0 var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "2px 8px 2px 20px", minHeight: 48 }}>
          <button data-lineup-expand onClick={unfoldByTap}
            aria-label={`Show days and filters. Showing ${compactSummary}`}
            style={{
              flex: 1, minWidth: 0, minHeight: 44, padding: 0, border: "none", background: "transparent",
              color: "var(--ink)", cursor: "pointer", textAlign: "left", fontFamily: "inherit",
              display: "flex", alignItems: "center", gap: 6,
              fontSize: 15, lineHeight: "20px", fontWeight: 600,
            }}>
            <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{compactSummary}</span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--text-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M6 9 L12 15 L18 9"/></svg>
          </button>
          {nowButton}
          <button data-lineup-search-open aria-label="Search" onClick={openSearch} style={{ ...fieldIconBtn, color: "var(--ink)" }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21 L16.65 16.65"/></svg>
          </button>
        </div>
        {showMini && (
          <LineupMiniStrip sets={overviewSets} savedSet={savedSetIds}
            stageFilter={viewMode === "list" ? stageFilter : "all"} onStage={onOverviewStage}>
            {modeChips(true)}
          </LineupMiniStrip>
        )}
        </div>
      </div>

      {wizardOpen && (
        <NightWizard state={state} setState={setState} onClose={() => setWizardOpen(false)} />
      )}

      {/* In GRID mode this stops being a scroll container: the grid owns the
          only scrolling element on the screen. Two nested scroll regions was
          the whole "tough to navigate" complaint — a drag on iOS would pick
          whichever one it liked. LIST mode is unchanged. */}
      <ScrollBody data-lineup-scroll ref={useStaggerFade(`${day}-${viewMode}-${filter}-${stageFilter}-${tierFilter}-${genreFilter}-${sortBy}-${weekendFilter}`, viewMode === "list" && NOW.night === day && !!NOW.time && sortBy === "time")} style={
        viewMode === "grid"
          ? { overflowY: "hidden", display: "flex", flexDirection: "column", padding: 0 }
          : { padding: "0 20px 96px", overflowAnchor: "none" }
      }>
        {/* The room the open header covers, then the plan's own cards: they
            scroll with the list instead of holding the top of the screen. */}
        {!gridLead && <div data-lineup-top>
          <div data-lineup-room aria-hidden="true" style={{ height: "var(--lh-over, 0px)" }} />
          {(conflictCard || keepAlertsCard || vibeCard) && <div style={{ margin: "0 -20px" }}>{conflictCard}{keepAlertsCard}{vibeCard}</div>}
        </div>}
        {/* Open, lineup in, schedule still to come. Without this the screen is a
            list of acts with no times, which looks like the app failed to load
            them rather than like the festival hasn't said yet. It rides INSIDE
            the scroller, as the list's first item: pinned above it, it held a
            quarter of a phone screen still while the rows slid under it, and
            jumped with the header each time the header folded (Jake, Nov 10:
            "When I scroll down it's weird"). LIST only: TBA forces list mode. */}
        {_schedTBA && viewMode === "list" && (
          <div role="status" data-sched-tba className="duo-card" style={{ margin: "8px 0 4px", padding: "12px 16px" }}>
            <div className="duo-headline" style={{ fontSize: 15 }}>{Date.now() > (FESTIVAL_CONFIG.endMs || Infinity) ? "No set times for this one" : "Set times pending from the festival"}</div>
            <div className="duo-body-s duo-ink2" style={{ marginTop: 2, fontWeight: 400 }}>
              {Date.now() > (FESTIVAL_CONFIG.endMs || Infinity)
                ? `${FESTIVAL_CONFIG.shortName || "The festival"} is over. This is who was on the bill.`
                : `Browse the lineup announced so far. Save the acts you want now. We add set times here after ${FESTIVAL_CONFIG.shortName || "the festival"} publishes them.`}
            </div>
          </div>
        )}
        {viewMode === "list" && filter === "all" && !q.trim() && !_chipFilterActive && NOW.night !== day && (() => {
          const { acts, billed } = _lineupHeadliners(dayArtists);
          const over = _lineupDayOver(day);
          if (!acts.length && over) return null;
          const dayLabel = FESTIVAL_CONFIG.dayDates?.[day]?.name || DAYS.find(d => d.n === day)?.label || `Day ${day}`;
          const onOpen = id => setState({ ...state, artist: id });
          return <>
            {acts.length > 0 && <LineupHeadliners acts={acts} billed={billed} dayLabel={dayLabel} onOpen={onOpen} />}
            {!over && <LineupClimbing dayActs={dayArtists} onOpen={onOpen} />}
          </>;
        })()}
        {gridLead && (() => {
          // v165: grid now shows only the selected day (like list mode) so
          // navigation is clean — no more scrolling through all 3 days.
          const dayMeta = DAYS.find(x => x.n === day);
          // Grid respects the weekend toggle by HIDING the other weekend's
          // sets (not dimming) — otherwise W1/W2 acts sharing a stage+slot
          // (e.g. Skrillex W1 vs Kings of Leon W2 on amex) would stack and
          // collide. "Both" sets always show.
          const dayArt  = lineupFor(weekendFilter)
            .filter(a => a.day === day)
            .filter(a => weekendFilter === "all" || a.weekend === weekendFilter || a.weekend === "both");
          return (
            <div
              ref={el => { gridSectionRefs.current[day] = el; }}
              style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
            >
              {/* MY SETS rail removed — it ate ~100px (a third of the width)
                  and duplicated info already shown in-grid (saved sets are
                  highlighted), the day chips, and LIST view. The grid now gets
                  the full width so more stages are visible at once. */}
              <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
                <TimelineGrid
                  lead={<>{searchRow}{actionsRow}{conflictCard}{keepAlertsCard}{vibeCard}</>}
                  day={day}
                  allDayArtists={dayArt}
                  state={state}
                  setState={setState}
                  matchesActive={matchesActive}
                  conflictById={conflictById}
                  spotifyMatchedIds={spotifyMatchedIds}
                  highlightId={highlightId}
                />
              </div>
            </div>
          );
        })()}
        {/* Zero rows has different causes; each gets its own sentence and one
            action: search, then the Filters chips, then Now, then saved. */}
        {viewMode === "list" && dayArtists.length === 0 && (() => {
          const term = q.trim();
          const empty = term
            ? { title: `No matches for “${term}”`,
                sub: _otherDayHits > 0 ? `${_otherDayHits} match${_otherDayHits === 1 ? "" : "es"} on another day.` : "No artist, stage or genre by that name.",
                action: "Clear search", onAction: () => setQ("") }
            : _chipFilterActive
            ? { title: _emptyChipLabel ? `Nothing on ${_emptyChipLabel} yet` : "Nothing matches those filters",
                sub: _emptyChipLabel ? "Nothing there on this day." : "Try clearing one of them.",
                action: "Clear filters", onAction: () => { setTierFilter("all"); setStageFilter("all"); setGenreFilter("all"); } }
            : filter === "now"
            ? { title: "Nothing is on right now",
                sub: NOW.night === day ? "Between sets on this day." : "This day isn't live right now.",
                action: "Show all sets", onAction: () => setFilter("all") }
            : _untimed
            ? { title: "Your shortlist is empty",
                sub: "Pick a few artists now. Set times come later.",
                action: "Browse the lineup", onAction: () => setFilter("all") }
            : { title: liveSavedCount === 0 ? "No sets saved yet" : "Nothing saved for this day",
                sub: liveSavedCount === 0 ? "Tap the save button on any set to add it." : "Switch to All stages to browse.",
                action: filter !== "all" ? "Show all sets" : null, onAction: () => setFilter("all") };
          return (
            <div style={{ padding: "40px 0" }}>
              <div className="duo-headline">{empty.title}</div>
              <div className="duo-body duo-ink2" style={{ marginTop: 4, fontSize: 15 }}>{empty.sub}</div>
              {empty.action && <FieldButton kind="secondary" onClick={empty.onAction} style={{ marginTop: 16 }}>{empty.action}</FieldButton>}
            </div>
          );
        })()}
        {viewMode === "grid" && filter === "saved" && liveSavedCount === 0 && (
          <div style={{ padding: "40px 20px" }}>
            <div className="duo-headline">No sets saved yet</div>
            <div className="duo-body duo-ink2" style={{ marginTop: 4, fontSize: 15 }}>Switch to All stages and tap any set to save it.</div>
            <FieldButton kind="secondary" onClick={() => setFilter("all")} style={{ marginTop: 16 }}>Show all sets</FieldButton>
          </div>
        )}
        {viewMode === "list" && (() => {
          // One NOW rule, before the first set that hasn't started: only on the
          // night that is actually running, and only in time order.
          const nowMin = NOW.night === day && NOW.time && sortBy === "time" ? toNightMin(NOW.time) : null;
          // A day with no published time at all has no time column: 72px of
          // lone dashes down the left edge read as broken data, and pushed every
          // face and name a third of the way across a phone. The column comes
          // back with the first real time on the day.
          const timeCol = dayArtists.some(a => a.start && !setTimesUnconfirmed(a));
          const renderRow = (a, pinned) => {
            const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
            const saved = state.saved.includes(a.id);
            const clashWith = conflictById[a.id];
            const acceptedWith = !clashWith && acceptedById[a.id];
            const win = saved ? attendWindow(a, undefined, state.saved) : null;
            const isHighlighted = highlightId === a.id;
            const isLive = isSetLive(a);
            const ring = saved || isLive ? (clashWith ? "cl" : "on") : "";
            // Dot: the stage's hue, the one the timeline above draws it in
            // (stageLaneHue). One dot, never coloured text. An act with no
            // photo carries the same hue in its initials.
            const hue = stageLaneHue(a.stage)?.stroke || null;
            const dotColor = hue || "var(--ink-3)";
            // Already played tonight: it steps back, so what is left stands out.
            const over = nowMin != null && !isLive && toNightMin(a.end) <= nowMin;
            const partners = a.start && !setTimesUnconfirmed(a) ? dayArtists.filter(b => sameSet(a, b)) : [];
            // The board's list row: time, face, name over stage, circled add.
            // On your plan = a faint accent wash; playing now = the lifted card.
            return (
              <div key={pinned ? `pin-${a.id}` : a.id}
                data-animate
                data-now-on-plan={pinned ? a.id : undefined}
                data-lineup-highlight={isHighlighted && !pinned ? "true" : undefined}
                data-set-over={over ? "" : undefined}
                className={`duo-lrow${isLive ? " live" : saved ? " plan" : ""}`}
                style={{ animation: isHighlighted ? "lineupFlash 1.8s ease-out" : undefined }}>
                {timeCol && (
                  <div data-set-time className={`duo-data${saved || isLive ? "" : " duo-ink2"}`}
                    style={{ width: 61, flexShrink: 0, whiteSpace: "nowrap", fontSize: 13 }}>
                    {setTimesUnconfirmed(a) ? null : fmt12(a.start)}
                  </div>
                )}
                <DuoAvatar name={a.name} size={42} ring={ring} tone={hue} />
                <button onClick={() => setState({ ...state, artist: a.id })} style={{
                  flex: 1, minWidth: 0, minHeight: 44, padding: 0, background: "transparent", border: "none",
                  color: "var(--ink)", textAlign: "left", cursor: "pointer",
                  display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "stretch",
                }}>
                  <span data-set-name data-fit-name data-fit-min="14" className="duo-headline"
                    style={{ fontWeight: 700, color: over ? "var(--ink-2)" : "var(--ink)", whiteSpace: "nowrap", overflowWrap: "break-word" }}>{actDisplayName(a.name)}</span>
                  <span data-set-meta style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)",
                    overflowWrap: "break-word" }}>
                    <span aria-hidden="true" style={{ display: "inline-block", width: 7, height: 7, borderRadius: 4,
                      background: dotColor, marginRight: 6, verticalAlign: "1px" }} />
                    {isLive && filter !== "now" && <span style={{ color: "var(--live)", fontWeight: 600 }}>Live · </span>}
                    {clashWith && <span style={{ color: "var(--clash)", fontWeight: 600 }}>Clash · </span>}
                    {isTopBilled(a) && <span data-top-billed style={{ color: "var(--ink)", fontWeight: 600 }}>{TOP_BILLED} · </span>}
                    {acceptedWith && <span data-overlap-accepted style={{ color: "var(--ink-2)", fontWeight: 600 }}>Overlap accepted · </span>}
                    {_lineupMetaValue(stage.name)}
                    {partners.length > 0 && <span data-set-b2b> · B2B with {partners.map(b => actDisplayName(b.name)).join(" + ")}</span>}
                  </span>
                  {/* The time column is 61px (a full "12:32 AM" is 60) and cannot hold the words, so the
                      status is its own line under the name: text, not a dash. */}
                  {setTimesUnconfirmed(a) && (
                    <span data-set-time-status style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{SET_TIMES_UNCONFIRMED}</span>
                  )}
                  {win && win.partial && <span data-attend-window={a.id} style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)" }}>{attendWindowLabel(a, win)}</span>}
                  {crewSavedLine(crew, a.id) && <span data-crew-saved={a.id} style={{ font: "600 13px/1.385 var(--f-ui)", color: "var(--acc-ink)", overflowWrap: "anywhere" }}>{crewSavedLine(crew, a.id)}</span>}
                  {/* A clash names the other side (lane ruling 2026-09-26), so
                      choosing between them means something. It wraps: a name
                      is never truncated. */}
                  {clashWith && !pinned && clashWith.map(o => (
                    <span key={o.id} data-clash-with={o.id} style={{ font: "600 13px/1.385 var(--f-ui)", color: "var(--clash)" }}>
                      vs {actDisplayName(o.name)} · {fmt12(o.start)} · {(STAGES.find(s => s.id === o.stage) || UNPLACED_STAGE).name}
                    </span>
                  ))}
                </button>
                <button onClick={() => toggleSave(state, setState, a.id)} className="duo-add"
                  aria-label={saved ? `Unsave ${a.name}` : `Save ${a.name}`} aria-pressed={saved}>
                  <span aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      {saved ? <path d="M5 12.5 L10 17.5 L19 7"/> : <path d="M12 5 V19 M5 12 H19"/>}
                    </svg>
                  </span>
                </button>
              </div>
            );
          };
          const rows = dayArtists.map(a => renderRow(a));
          if (nowMin != null && dayArtists.length) {
            const i = dayArtists.findIndex(a => toNightMin(a.start) > nowMin);
            rows.splice(i === -1 ? rows.length : i, 0, (
              <div key="__now" data-now-rule style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 0 8px" }}>
                <span className="duo-sect" style={{ color: "var(--acc-ink)" }}>Now</span>
                <span className="duo-data-s duo-acc">{fmt12(NOW.time)}</span>
                <span aria-hidden="true" style={{ flex: 1, height: 1.5, background: "var(--acc)", boxShadow: "0 0 10px var(--acc-55)" }} />
              </div>
            ));
          }
          // Where the list opens on the running night: the first set of this
          // hour, or the earliest one still playing if it started before.
          // Now on your plan, the one lifted card (only while a set you saved
          // is actually playing; empty means absent, never a placeholder),
          // sits right there, so it is the first thing in view.
          rows.push(<SpotifyPhotoCredit key="__spcredit" names={dayArtists.map(a => a.name)} />);
          if (nowMin != null) {
            const hour = Math.floor(nowMin / 60) * 60;
            const at = dayArtists.findIndex(a => isSetLive(a) || toNightMin(a.start) >= hour);
            const nowMine = filter === "all" ? dayArtists.filter(a => savedSetIds.has(a.id) && isSetLive(a)) : [];
            if (at !== -1) rows.splice(at, 0,
              <div key="__open" data-open-anchor aria-hidden="true" style={{ height: 0 }} />,
              ...(nowMine.length ? [
                <div key="__nowmine" data-now-on-plan-card style={{ padding: "8px 0 12px" }}>
                  <div className="duo-sect" style={{ padding: "4px 0 8px" }}>Now on your plan</div>
                  {nowMine.map(a => renderRow(a, true))}
                </div>
              ] : []));
            // Late in the night too few sets follow the hour to scroll it to
            // the top; this tail (sized by fitOpenTail, 0 when not needed)
            // gives the list the room. Running night only.
            if (at !== -1) rows.push(<div key="__tail" data-open-tail aria-hidden="true" />);
          }
          return rows;
        })()}
        {viewMode === "list" && <PhotoCreditLink />}
      </ScrollBody>
      </div>

      {filterSheetOpen && (
        <LineupFilterSheet
          day={day}
          dayGenres={dayGenres}
          savedIds={savedInLineup(state.saved)}
          weekendFilter={weekendFilter}
          initial={{ filter, tierFilter, stageFilter, genreFilter, sortBy }}
          onClose={() => setFilterSheetOpen(false)}
          onApply={(f) => {
            setFilter(f.filter);
            setTierFilter(f.tierFilter);
            setStageFilter(f.stageFilter);
            setGenreFilter(f.genreFilter);
            setSortBy(f.sortBy);
            setFilterSheetOpen(false);
          }}
          onReset={() => {
            setFilter("all");
            setTierFilter("all");
            setStageFilter("all");
            setGenreFilter("all");
            setSortBy("time");
            setFilterSheetOpen(false);
          }}
        />
      )}
      {syncOpen && <ScheduleReviewSheet saved={state.saved || []} onClose={() => setSyncOpen(false)} />}
    </ScreenFrame>
  );
}

// ── Schedule Watch runner (Plursky+, #115) ─────────────────────────────────
// Mounted once by App. Free users get nothing here: the manual "Updates"
// check in the lineup is unchanged. For Plus, it checks on launch, on return
// to the app, every few minutes while open (scheduleWatchDue throttles to 30
// min) and when the connection comes back. An alert is a banner that opens the
// same review sheet; if the app is in the background when a check lands, a
// local notification says the same thing.
function ScheduleWatch({ saved }) {
  const cfg = FESTIVAL_CONFIG, fid = cfg.id;
  const { perm, showLocal } = useNotifications();
  const [plus, setPlus] = React.useState(() => typeof _isPlusSub === "function" && _isPlusSub());
  const [alert, setAlert] = React.useState(null);
  const [open, setOpen] = React.useState(false);
  const savedRef = React.useRef(saved);
  savedRef.current = saved;
  const busy = React.useRef(false);
  React.useEffect(() => {
    const on = () => setPlus(typeof _isPlusSub === "function" && _isPlusSub());
    window.addEventListener("plursky-plus-change", on);
    return () => window.removeEventListener("plursky-plus-change", on);
  }, []);
  const run = React.useCallback(force => {
    if (!plus || busy.current) return;
    if (!scheduleWatchDue(cfg, scheduleWatchState()[fid], Date.now(), force)) return;
    busy.current = true;
    const done = review => {
      const d = scheduleWatchDecide(review, scheduleWatchState()[fid], Date.now());
      scheduleWatchWrite(fid, d.rec);
      busy.current = false;
      if (!d.alert) return;
      setAlert(d.alert);
      if (perm === "granted" && typeof document !== "undefined" && document.visibilityState === "hidden") {
        const t = scheduleWatchText(d.alert, cfg);
        showLocal(t.title, { body: t.body, tag: "schedule-review-" + fid, data: { url: scheduleWatchTapUrl(fid), scheduleReview: fid } });
      }
    };
    fetchScheduleFeed(fid).then(
      feed => done(scheduleReview(fid, feed, { saved: savedRef.current || [], remindersOn: perm === "granted", leadMin: getReminderLeadMin() })),
      () => done(null));
  }, [plus, fid, perm]);
  React.useEffect(() => {
    run(false);
    const vis = () => { if (document.visibilityState === "visible") run(false); };
    const online = () => run(true);
    const iv = setInterval(() => run(false), 5 * 60000);
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("online", online);
    return () => { clearInterval(iv); document.removeEventListener("visibilitychange", vis); window.removeEventListener("online", online); };
  }, [run]);
  // A tapped alert lands here: a web tap reloads on /?schedule-review=<fid>,
  // a native tap fires localNotificationActionPerformed (queued on cold start).
  const tapTo = React.useCallback(target => {
    const route = scheduleWatchTapRoute(target, fid);
    if (route === "open") { setAlert(null); setOpen(true); }
    else if (route === "switch") {
      try { localStorage.setItem(_SCHED_WATCH_PENDING_KEY, target); } catch {}
      setActiveFestivalAndReload(target);
    }
  }, [fid]);
  React.useEffect(() => {
    const fromUrl = scheduleWatchTapTarget(location.href);
    if (fromUrl) {
      try {
        const u = new URL(location.href);
        u.searchParams.delete(SCHED_WATCH_TAP_PARAM);
        history.replaceState(history.state, "", u.pathname + u.search + u.hash);
      } catch {}
    }
    let pending = null;
    try { pending = localStorage.getItem(_SCHED_WATCH_PENDING_KEY); localStorage.removeItem(_SCHED_WATCH_PENDING_KEY); } catch {}
    const first = fromUrl || (pending === fid ? pending : null);
    if (first) tapTo(first);
    const ln = typeof _capLocalNotifications === "function" ? _capLocalNotifications() : null;
    let sub = null, gone = false;
    if (ln && ln.addListener) {
      Promise.resolve(ln.addListener("localNotificationActionPerformed", ev => {
        const target = scheduleWatchTapTarget(ev);
        if (target) tapTo(target);
      })).then(s => { if (gone) { try { s && s.remove && s.remove(); } catch {} } else sub = s; }).catch(() => {});
    }
    return () => { gone = true; try { sub && sub.remove && sub.remove(); } catch {} };
  }, [tapTo]);

  if (open) return <ScheduleReviewSheet saved={saved || []} onClose={() => { setOpen(false); setAlert(null); }} />;
  if (!alert) return null;
  const t = scheduleWatchText(alert, cfg);
  return ReactDOM.createPortal(
    <div role="status" data-sched-watch={alert.key} style={{
      position: "fixed", left: 12, right: 12, top: "calc(env(safe-area-inset-top, 0px) + 10px)", zIndex: 8900,
      maxWidth: 456, margin: "0 auto", boxSizing: "border-box", padding: "10px 10px 10px 14px", borderRadius: 14,
      background: "var(--paper)", border: "1px solid var(--line-2)", boxShadow: "0 8px 24px rgba(var(--shade-rgb),0.25)",
      display: "flex", alignItems: "center", gap: 10,
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{t.title}</div>
        <div style={{ fontSize: 12, color: "var(--ink)", opacity: 0.7, marginTop: 1 }}>{t.body}</div>
      </div>
      <button data-sched-watch-review onClick={() => setOpen(true)} style={{
        fontFamily: "'Geist Mono', monospace", letterSpacing: 1.2, fontWeight: 700, fontSize: 10, minHeight: 40, padding: "0 14px",
        borderRadius: 999, border: "none", background: "var(--ink)", color: "var(--paper)", cursor: "pointer", flexShrink: 0,
      }}>REVIEW</button>
      <button aria-label="Dismiss" data-sched-watch-dismiss onClick={() => setAlert(null)} style={{
        width: 40, height: 40, borderRadius: 20, border: "none", background: "transparent", color: "var(--ink)", fontSize: 18, cursor: "pointer", flexShrink: 0,
      }}>×</button>
    </div>,
    sheetHost()
  );
}

// ── Schedule Sync: check the published schedule, review, confirm ──────────
// Nothing about the lineup, the plan or reminders changes before APPLY
// UPDATE. Rows read against the lineup as it stands now; applying stores the
// overlay (data.jsx applyScheduleReview) and reloads, which is how reminders
// and every other read pick the new schedule up.
function _schedSlotText(slot, cfg) {
  if (!slot) return "";
  const d = cfg.dayDates && cfg.dayDates[slot.day];
  const st = slot.stage && STAGES.find(s => s.id === slot.stage);
  const wk = slot.weekend && slot.weekend !== "both" ? `${slot.weekend} · ` : "";
  return `${wk}${d ? d.short : `DAY ${slot.day}`} · ${slot.start ? fmt12(slot.start) : "time TBA"} · ${st ? st.name : "stage TBA"}`;
}
function ScheduleReviewSheet({ saved, onClose }) {
  useEscapeToClose(onClose);
  const cfg = FESTIVAL_CONFIG, fid = cfg.id;
  const { perm } = useNotifications();
  const [st, setSt] = React.useState({ phase: "checking" });
  const [showAll, setShowAll] = React.useState(false);
  // Free users check by hand here; Plus has ScheduleWatch do it for them. Say
  // so where the need is felt, or nobody free ever learns it exists (#115).
  const [plusOpen, setPlusOpen] = React.useState(false);
  const plus = typeof _isPlusSub === "function" && _isPlusSub();
  const check = React.useCallback(() => {
    setSt({ phase: "checking" });
    fetchScheduleFeed(fid).then(feed => {
      const r = scheduleReview(fid, feed, { saved, remindersOn: perm === "granted", leadMin: getReminderLeadMin() });
      setSt(r.error ? { phase: "error" } : { phase: r.upToDate ? "current" : "ready", r });
    }, () => setSt({ phase: "error" }));
  }, [fid, perm]);
  React.useEffect(() => { check(); }, [check]);
  const apply = () => {
    const next = applyScheduleReview(st.r, saved);
    try { window.sbNoteSavedChange?.(saved, next); } catch {} // the page reloads before App can note it
    try { localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(next)); } catch {}
    window.location.reload();
  };

  const r = st.r;
  const mono = { fontFamily: "'Geist Mono', monospace", letterSpacing: 1.2, fontWeight: 700 };
  const btn = (label, onClick, primary) => (
    <button key={label} onClick={onClick} style={{
      ...mono, fontSize: 10, minHeight: 40, padding: "0 16px", borderRadius: 999, flexShrink: 0, cursor: "pointer",
      border: primary ? "none" : "1px solid var(--line-2)",
      background: primary ? "var(--ink)" : "transparent", color: primary ? "var(--paper)" : "var(--ink)",
    }}>{label}</button>
  );
  const tz = cfg.tz;
  const clock = ms => new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", ...(tz ? { timeZone: tz } : {}) });
  const KIND = { day: "DAY", stage: "STAGE", start: "TIME", end: "END", weekend: "WEEKEND", cancelled: "CANCELLED", added: "NEW" };
  const row = (c, notes = []) => (
    <div key={c.id} data-sched-change={c.id} data-sched-kinds={c.kinds.join(",")} style={{ padding: "10px 0", borderTop: "1px solid var(--line)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)", overflowWrap: "anywhere" }}>{c.name}</div>
        <div style={{ ...mono, fontSize: 8, flexShrink: 0, color: c.after ? "var(--muted)" : "var(--ember-ink)" }}>{c.kinds.map(k => KIND[k]).join(" · ")}</div>
      </div>
      {c.before && <div style={{ fontSize: 12, color: "var(--ink)", opacity: 0.5, marginTop: 2, textDecoration: c.after ? "line-through" : "none" }}>{_schedSlotText(c.before, cfg)}</div>}
      {c.after && <div style={{ fontSize: 12, color: "var(--ink)", marginTop: 2 }}>{c.before ? "→ " : ""}{_schedSlotText(c.after, cfg)}</div>}
      {notes.map((n, i) => <div key={i} data-sched-note style={{ fontSize: 11, color: "var(--ember-ink)", marginTop: 3, lineHeight: 1.35 }}>{n}</div>)}
    </div>
  );
  const head = (label, n) => (
    <div style={{ ...mono, fontSize: 9, color: "var(--muted)", marginTop: 16, marginBottom: 2 }}>{label}{n != null ? ` · ${n}` : ""}</div>
  );
  const notesFor = c => {
    const out = [];
    if (!c.after) out.push("Cancelled, so it comes out of your plan.");
    for (const [a, b] of r.clashes) if (a.id === c.id || b.id === c.id) out.push(`Now clashes with ${(a.id === c.id ? b : a).name}.`);
    const rem = r.reminders.find(x => x.id === c.id);
    if (rem) out.push(rem.to == null ? "Its reminder is cancelled." : rem.from == null ? `New reminder at ${clock(rem.to)}.` : `Reminder moves to ${clock(rem.to)}.`);
    return out;
  };
  const src = r && r.source;
  let host = "";
  try { host = src && src.url ? new URL(src.url).hostname.replace(/^www\./, "") : ""; } catch {}
  const basis = src ? [src.official ? "Official schedule" : `Source: ${host || "community"}`][0] : "";
  const others = r && !r.upToDate ? r.shown.changes.filter(c => !saved.includes(c.id)) : [];
  const counts = r && r.shown.counts;
  const moved = r ? r.shown.changes.filter(c => c.before && c.after).length : 0;

  let title, body, actions;
  if (st.phase === "checking") {
    title = "Checking the published schedule…";
    actions = [btn("CLOSE", onClose)];
  } else if (st.phase === "error") {
    title = "Couldn't reach the schedule";
    body = <div style={{ fontSize: 13, color: "var(--ink)", opacity: 0.7, marginTop: 6, lineHeight: 1.45 }}>Check your connection and try again. Your lineup hasn't changed.</div>;
    actions = [btn("CLOSE", onClose), btn("RETRY", check, true)];
  } else if (st.phase === "current") {
    title = "You have the latest schedule";
    actions = [btn("DONE", onClose, true)];
  } else {
    const n = r.shown.changes.length;
    title = `${n} change${n === 1 ? "" : "s"} to the ${cfg.shortName || cfg.brand} schedule`;
    body = (
      <>
        <div data-sched-counts style={{ fontSize: 12, color: "var(--ink)", opacity: 0.7, marginTop: 4 }}>
          {[moved && `${moved} moved`, counts.cancelled && `${counts.cancelled} cancelled`, counts.added && `${counts.added} added`].filter(Boolean).join(" · ")}
        </div>
        <div data-sched-section="plan">
          {head("YOUR PLAN", r.savedChanges.length)}
          {r.savedChanges.length ? r.savedChanges.map(c => row(c, notesFor(c)))
            : <div style={{ fontSize: 12, color: "var(--ink)", opacity: 0.6, padding: "8px 0", borderTop: "1px solid var(--line)" }}>None of your saved sets change.</div>}
        </div>
        {r.clashes.length > 0 && (
          <div data-sched-section="clashes">
            {head("NEW CLASHES", r.clashes.length)}
            {r.clashes.map(([a, b]) => (
              <div key={a.id + b.id} data-sched-clash={`${a.id}|${b.id}`} style={{ padding: "9px 0", borderTop: "1px solid var(--line)", fontSize: 13, color: "var(--ink)", lineHeight: 1.4 }}>
                <b>{a.name}</b> and <b>{b.name}</b> overlap
                <div style={{ fontSize: 11, opacity: 0.55 }}>
                  {(cfg.dayDates && cfg.dayDates[a.day] ? cfg.dayDates[a.day].short : `DAY ${a.day}`)} · {fmt12(a.start)}–{fmt12(a.end)} and {fmt12(b.start)}–{fmt12(b.end)}
                </div>
              </div>
            ))}
          </div>
        )}
        {others.length > 0 && (
          <div data-sched-section="other">
            {head("OTHER CHANGES", others.length)}
            {(showAll ? others : others.slice(0, 6)).map(c => row(c))}
            {!showAll && others.length > 6 && (
              <button onClick={() => setShowAll(true)} style={{ ...mono, fontSize: 9, background: "none", border: "none", color: "var(--ember-ink)", padding: "8px 0", cursor: "pointer" }}>SHOW ALL {others.length}</button>
            )}
          </div>
        )}
      </>
    );
    actions = [btn("NOT NOW", onClose), btn("APPLY UPDATE", apply, true)];
  }

  return ReactDOM.createPortal(
    <div onClick={onClose} style={{
      position: "fixed", inset: 0, zIndex: 9000, background: "rgba(var(--shade-rgb),0.45)",
      display: "flex", alignItems: "flex-end", justifyContent: "center",
    }}>
      <div role="dialog" aria-modal="true" aria-label="Schedule update" data-sched-phase={st.phase} onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 480, maxHeight: "86vh", boxSizing: "border-box", display: "flex", flexDirection: "column",
        background: "var(--paper)", borderRadius: "18px 18px 0 0",
      }}>
        <div style={{ overflowY: "auto", padding: "16px 18px 8px" }}>
          <div style={{ ...mono, fontSize: 9, color: "var(--ember-ink)" }}>SCHEDULE UPDATE</div>
          <div style={{ fontFamily: "'Instrument Serif', serif", fontSize: 22, color: "var(--ink)", marginTop: 3, lineHeight: 1.15 }}>{title}</div>
          {basis && <div data-sched-basis style={{ fontSize: 11, color: "var(--ink)", opacity: 0.5, marginTop: 4 }}>{basis}</div>}
          {body}
        </div>
        <div style={{ padding: "10px 18px calc(14px + env(safe-area-inset-bottom))", borderTop: "1px solid var(--line)" }}>
          {st.phase === "ready" && (
            <div style={{ fontSize: 11, color: "var(--ink)", opacity: 0.55, marginBottom: 8, lineHeight: 1.4 }}>
              Nothing changes until you apply. Your saved sets and reminders then follow the new times.
            </div>
          )}
          {!plus && typeof PlusSheet === "function" && (st.phase === "ready" || st.phase === "current") && (
            <button data-sched-watch-upsell onClick={() => setPlusOpen(true)} style={{
              display: "block", width: "100%", minHeight: 44, marginBottom: 8, padding: "0", background: "none", border: "none",
              textAlign: "left", fontSize: 12, lineHeight: 1.4, color: "var(--ember-ink)", cursor: "pointer", fontFamily: "inherit",
            }}>Plursky+ checks for you and alerts you when a set you saved moves ›</button>
          )}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>{actions}</div>
        </div>
        {plusOpen && <PlusSheet feature="schedule alerts" onClose={() => setPlusOpen(false)} />}
      </div>
    </div>,
    sheetHost()
  );
}

// Treat times before 08:00 as "next day" so 23:00 < 01:30 etc. compares correctly.
// An act with a day but no published set time has start null: NaN, never a
// throw, so it compares false everywhere (never live, never next). Home's
// stage board threw here on a live night and took the whole screen down.
function toNightMin(hhmm) {
  if (typeof hhmm !== "string") return NaN;
  const [h, m] = hhmm.split(":").map(Number);
  return (h < 8 ? h + 24 : h) * 60 + m;
}
function overlaps(a, b) {
  const aS = toNightMin(a.start), aE = toNightMin(a.end);
  const bS = toNightMin(b.start), bE = toNightMin(b.end);
  return aS < bE && bS < aE;
}

// Calendar-style lane assignment for a single stage column: sets that overlap
// in time get placed in side-by-side sub-lanes instead of stacking on top of
// each other. Returns a map of set id -> { lane, lanes } where `lanes` is the
// width-divisor for that set's overlap cluster. Used to keep "Both Weekends"
// view legible — W1/W2 acts sharing a slot sit next to each other.
function layoutLanes(sets) {
  const items = sets
    .map(a => ({ a, s: toNightMin(a.start), e: toNightMin(a.end) }))
    .sort((x, y) => x.s - y.s || x.e - y.e);
  const result = {};
  let cluster = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    if (!cluster.length) return;
    const colEnds = []; // running end time of the last set placed in each lane
    cluster.forEach(it => {
      let placed = false;
      for (let c = 0; c < colEnds.length; c++) {
        if (colEnds[c] <= it.s) { colEnds[c] = it.e; it.lane = c; placed = true; break; }
      }
      if (!placed) { it.lane = colEnds.length; colEnds.push(it.e); }
    });
    const lanes = colEnds.length;
    cluster.forEach(it => { result[it.a.id] = { lane: it.lane, lanes }; });
    cluster = [];
    clusterEnd = -Infinity;
  };
  items.forEach(it => {
    if (cluster.length && it.s >= clusterEnd) flush();
    cluster.push(it);
    if (it.e > clusterEnd) clusterEnd = it.e;
  });
  flush();
  return result;
}

// Grid time bounds derived from actual artist data so daytime festivals
// (ACL 11:00–22:00) and nighttime (EDC 19:00–05:30) both work correctly.
const _gridBounds = (() => {
  // weekend-exempt: earliest/latest set times, which both weekends share. It
  // also runs at module scope, before the active lineup exists.
  const all = typeof ARTISTS !== "undefined" ? ARTISTS : [];
  // A festival can ship its LINEUP before its SET TIMES. Every act then
  // carries start "" / end "", so toNightMin returns NaN and every comparison
  // below is false: lo stayed Infinity and hi -Infinity, GRID_TOTAL_H came out
  // NaN, and the timetable rendered with broken geometry. The `!all.length`
  // guard never fired, because the acts are all there — only their times are
  // missing. Bound the grid on acts that actually carry a time.
  const timed = all.filter(a => a && a.start && a.end
    && !isNaN(toNightMin(a.start)) && !isNaN(toNightMin(a.end)));
  if (!timed.length) return { start: 19 * 60, end: (24 + 5) * 60 + 30 };
  let lo = Infinity, hi = -Infinity;
  timed.forEach(a => {
    const s = toNightMin(a.start), e = toNightMin(a.end);
    if (s < lo) lo = s;
    if (e > hi) hi = e;
  });
  return {
    start: Math.floor(lo / 60) * 60,
    end: Math.ceil(hi / 60) * 60,
  };
})();
const GRID_START_MIN = _gridBounds.start;
const GRID_END_MIN   = _gridBounds.end;
const GRID_PX_PER_MIN = 1.8;
const GRID_TOTAL_H = (GRID_END_MIN - GRID_START_MIN) * GRID_PX_PER_MIN;
const GRID_HEADER_H = 30;
function _minToTop(m) {
  return (Math.max(GRID_START_MIN, Math.min(GRID_END_MIN, m)) - GRID_START_MIN) * GRID_PX_PER_MIN;
}

// v139: time-aligned saved-sets sidebar. Each entry positions absolutely
// at the corresponding time row so the column reads like a personal vertical
// schedule next to the full grid. Tap an entry to open the artist page; tap
// the small × to un-save the set right there.
function SavedSidebar({ day, state, setState }) {
  const saved = state.saved
    .map(id => ARTISTS.find(a => a.id === id))
    .filter(a => a && a.day === day && setTimingMin(a))
    .sort((a, b) => compareSetsByTime(a, b, STAGES));

  const unsave = (id, e) => {
    e.stopPropagation();
    setState(s => ({ ...s, saved: s.saved.filter(x => x !== id) }));
  };

  return (
    <div style={{
      flex: "0 0 100px", boxSizing: "border-box",
      borderRight: "1px solid var(--line)",
      background: "var(--paper)",
      position: "relative",
    }}>
      {/* Header matches the grid's sticky stage-header height so the rows
          below align with the time gutter pixel-for-pixel. */}
      <div style={{
        position: "sticky", top: 0, zIndex: 5,
        height: GRID_HEADER_H,
        display: "flex", alignItems: "center",
        padding: "0 8px",
        background: "var(--paper)",
        borderBottom: "1px solid var(--line-2)",
      }}>
        <div className="mono" style={{
          fontSize: 9, letterSpacing: 1.2, color: "var(--muted)",
          fontWeight: 700,
        }}>MY SETS · {saved.length}</div>
      </div>
      <div style={{ position: "relative", height: GRID_TOTAL_H }}>
        {saved.length === 0 ? (
          <div style={{
            position: "absolute", top: 14, left: 6, right: 6,
            padding: "10px 6px", textAlign: "center",
            fontSize: 9, lineHeight: 1.3, color: "var(--muted)",
            border: "1px dashed var(--line-2)", borderRadius: 8,
          }}>
            Tap any set in the grid to add
          </div>
        ) : saved.map(a => {
          const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
          const startMin = toNightMin(a.start);
          const endMin   = toNightMin(a.end);
          const top      = _minToTop(startMin);
          const blockH   = Math.max(34, _minToTop(endMin) - top);
          const isLive = isSetLive(a);
          return (
            <button
              key={a.id}
              onClick={() => setState(s => ({ ...s, artist: a.id }))}
              style={{
                position: "absolute",
                top, left: 4, right: 4, height: blockH,
                display: "flex", alignItems: "stretch", gap: 5,
                padding: "4px 4px 4px 5px",
                background: "var(--paper-2)",
                border: isLive ? "1px solid var(--success)" : "1px solid var(--line)",
                borderLeft: `3px solid ${isLive ? "var(--signal)" : "var(--line-2)"}`,
                borderRadius: 6,
                cursor: "pointer", textAlign: "left",
                overflow: "hidden",
              }}>
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
                <div style={{
                  fontSize: 10, fontWeight: 600, color: "var(--ink)",
                  whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                  lineHeight: 1.1,
                }}>{a.name}</div>
                <div className="mono" style={{
                  fontSize: 8, letterSpacing: 0.5, fontWeight: 600,
                  color: isLive ? "var(--success)" : "var(--muted)",
                }}>
                  {isLive ? "● LIVE" : `${a.start}–${a.end}`}
                </div>
              </div>
              <span
                role="button"
                aria-label={`Remove ${a.name}`}
                onClick={(e) => unsave(a.id, e)}
                style={{
                  flexShrink: 0, width: 18, height: 18, borderRadius: 999,
                  background: "rgba(var(--shade-rgb),0.06)", color: "var(--muted)",
                  border: "none", cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 10, fontWeight: 700, lineHeight: 1,
                  alignSelf: "flex-start",
                }}>×</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// A block is as tall as its set, so a 15-minute slot is ~27px and a two-line
// name does not fit it. Never clip the name (a name is never truncated): first
// drop the time label (the hour gutter carries it), then shrink the name to a
// floor, and only then let the block grow past its slot. A grown block nudges
// the next block in its column down rather than covering its name, so a run of
// back-to-back short sets drifts a few minutes off the ruler instead.
function fitGridBlocks(root) {
  if (!root) return;
  const cols = new Map();
  for (const b of root.querySelectorAll("[data-grid-block]")) {
    const name = b.querySelector("[data-grid-name]"), time = b.querySelector("[data-grid-time]");
    if (!name) continue;
    b.style.top = b.dataset.top + "px"; b.style.height = b.dataset.h + "px"; b.style.zIndex = b.dataset.z; delete b.dataset.gridGrown;
    // A column is a parent plus a lane offset (`left` is relative to the stage).
    let byLeft = cols.get(b.parentElement); if (!byLeft) cols.set(b.parentElement, byLeft = new Map());
    if (!byLeft.has(b.dataset.left)) byLeft.set(b.dataset.left, []); byLeft.get(b.dataset.left).push(b);
    if (time) time.style.display = "";
    if (!name.dataset.base) name.dataset.base = String(_givenPx(name));
    const base = parseFloat(name.dataset.base);
    name.style.fontSize = base + "px";
    const over = () => b.scrollHeight > b.clientHeight + 1;
    if (!over()) continue;
    if (time) time.style.display = "none";
    for (let s = base; over() && s > 9; ) { s = Math.max(9, s - 0.5); name.style.fontSize = s + "px"; }
    if (over()) { b.style.height = b.scrollHeight + "px"; b.dataset.gridGrown = "1"; }
  }
  for (const col of [...cols.values()].flatMap(m => [...m.values()])) {
    col.sort((a, b) => a.dataset.top - b.dataset.top);
    for (let i = 1; i < col.length; i++) {
      const prev = col[i - 1], floor = parseFloat(prev.style.top) + parseFloat(prev.style.height) + 2;
      const moved = prev.dataset.gridGrown || parseFloat(prev.style.top) !== parseFloat(prev.dataset.top);
      if (moved && parseFloat(col[i].style.top) < floor) col[i].style.top = floor + "px";
    }
  }
}

// One set block. Extracted from TimelineGrid's inline map so FOCUS and ALL
// modes render identical blocks — including the long-press-to-save gesture,
// which is easy to lose in a rewrite and impossible to notice missing.
function GridSetBlock({
  a, stage, state, setState, top, height, left, width,
  active, saved, clash, matched, isHighlighted, refStore,
  showEndTime, dueMins, narrow = false, over = false, join = /** @type {string|null} */ (null),
}) {
  const isHeadliner = a.tier === 3;
  // The block wears its stage's hue as a quiet wash and a lit left edge, the
  // same hue as the timeline above. Your plan keeps the accent for itself.
  const hue = stageLaneHue(a.stage)?.stroke || null;
  const wash = (pct) => hue ? `color-mix(in oklab, ${hue} ${pct}%, var(--s2))` : "var(--s2)";
  // Two or three stages leave wide blocks: a bigger face and name, and the
  // whole time, instead of a corner of small type in an empty box.
  const roomy = width >= 140 && height >= 84;
  const _saved = (state.saved || []).includes(a.id);
  const _live = typeof isSetLive === "function" && isSetLive(a);
  const _store = refStore;
  const _resetHold = (e) => {
    const el = e.currentTarget, fill = el.querySelector("[data-lpfill]");
    el.style.transform = "";
    if (fill) { fill.style.transition = "width .12s"; fill.style.width = "0%"; }
    if (_store.lp) { clearTimeout(_store.lp); _store.lp = null; }
  };
  return (
    <div
      data-grid-block data-top={top} data-left={left} data-h={height} data-z={isHighlighted ? 6 : dueMins != null ? 5 : ""}
      data-lineup-highlight={isHighlighted ? "true" : undefined}
      onClick={() => { if (_store.fired) { _store.fired = false; return; } setState({ ...state, artist: a.id }); }}
      onPointerDown={(e) => {
        const el = e.currentTarget, fill = el.querySelector("[data-lpfill]");
        el.style.transform = "scale(0.97)";
        if (fill) { fill.style.transition = "none"; fill.style.width = "0%"; void fill.offsetWidth; fill.style.transition = "width 0.5s linear"; fill.style.width = "100%"; }
        try { window.plurskyHaptic?.("LIGHT"); navigator.vibrate?.(8); } catch {}
        _store.lp = setTimeout(() => {
          _store.lp = null; _store.fired = true;
          el.style.transform = "";
          if (fill) { fill.style.transition = "none"; fill.style.width = "0%"; }
          toggleSave(state, setState, a.id);
        }, 500);
      }}
      onPointerUp={_resetHold}
      onPointerLeave={_resetHold}
      onPointerCancel={_resetHold}
      style={{
        position: "absolute", top, left, width, height,
        // Your plan is an accent wash with an accent edge (the clash colour
        // when it clashes).
        // An act you did not save wears its stage's hue.
        background: _saved ? "var(--acc-wash)" : wash(_live ? 24 : over ? 0 : 9), // played: the wash goes, the words stay readable
        borderRadius: join === "first" ? "10px 0 0 10px" : join === "last" ? "0 10px 10px 0" : join === "mid" ? 0 : narrow ? 8 : 10,
        padding: roomy ? "10px 10px 8px 13px" : narrow ? "3px 4px 3px 6px" : "5px 6px 5px 9px",
        cursor: "pointer", overflow: "hidden",
        opacity: active || isHighlighted ? 1 : 0.32,
        transition: "opacity 0.2s ease, background 0.2s ease, box-shadow 0.2s ease, transform 0.12s ease",
        boxShadow: dueMins != null
          ? "var(--glow)"
          : _saved
            ? `inset 0 0 0 1.5px ${clash && active ? "var(--clash)" : "var(--acc)"}`
            : `inset ${join === "mid" || join === "last" ? 0 : 3}px 0 0 ${!hue ? "transparent" : over ? `color-mix(in srgb, ${hue} 45%, transparent)` : hue}, inset 0 0 0 1px ${hue ? `color-mix(in srgb, ${hue} ${_live ? 60 : over ? 10 : 26}%, transparent)` : "var(--line)"}`,
        "--ring-bg": _saved ? "var(--acc-wash)" : wash(9),
        zIndex: isHighlighted ? 6 : dueMins != null ? 5 : undefined,
        animation: isHighlighted ? "lineupFlash 1.8s ease-out" : undefined,
        display: "flex", flexDirection: "column",
      }}>
      {/* Face + status, the first thing to go when a short block overflows
          (fitGridBlocks hides [data-grid-time]). Below `narrow` there is no
          room for either and the hour gutter carries the time. */}
      {!narrow && (
        <div data-grid-time className="duo-gb-head">
          {height > 40 && <DuoAvatar name={a.name} size={roomy ? 40 : 22} ring={_saved ? (clash && active ? "cl" : "on") : ""} tone={hue} />}
          <span className="duo-data-s" style={{ fontSize: roomy ? 12 : 11, whiteSpace: "nowrap", marginLeft: "auto", alignSelf: roomy ? "flex-start" : undefined, fontWeight: _live ? 700 : undefined,
            color: clash && active ? "var(--clash)" : _live ? "var(--live)" : "var(--ink-2)" }}>
            {clash && active ? "CLASH" : _live ? "LIVE" : roomy && showEndTime ? `${fmt12(a.start).replace(/ [AP]M$/, "")} – ${fmt12(a.end)}` : fmt12(a.start)}
          </span>
        </div>
      )}
      <div data-grid-name style={{
        fontSize: roomy ? 16 : narrow ? 9.5 : isHeadliner ? 12.5 : 11.5,
        // Geologica runs wider than the old face: 500/600 at -0.02em keeps
        // "Baugruppe90" whole in a 100px column.
        fontWeight: _saved || roomy ? 700 : isHeadliner ? 600 : 500, letterSpacing: "-0.02em",
        marginTop: roomy ? 4 : 0,
        lineHeight: narrow ? 1.05 : 1.15, color: over && !_saved ? "var(--ink-2)" : "var(--ink)",
        // The whole name, always: no clamp, no ellipsis (a name is never
        // truncated). Hyphenation splits a long word at a syllable instead of
        // "Interplanetar / y".
        hyphens: "auto", WebkitHyphens: "auto",
        // overflowWrap, NOT wordBreak. `wordBreak: break-word` breaks at any
        // character even when a space break was available, which turned
        // "Paris Paloma" into "Paris / Palom / a". overflowWrap breaks long
        // tokens only when they would otherwise overflow, so short names wrap
        // at their spaces and only genuinely-too-long words get split.
        overflowWrap: "break-word",
        fontFamily: "var(--f-ui)",
      }}>{actDisplayName(a.name)}</div>
      {dueMins != null && height > 46 && (
        <div className="duo-data-s" style={{ marginTop: "auto", fontSize: 11, color: "var(--acc-ink)" }}>DUE · {dueMins} MIN</div>
      )}
      {/* Narrow blocks have no status row, so a clash keeps a mark of its own. */}
      {clash && narrow && (
        <span title="Overlaps another saved set" aria-label="clash" style={{
          position: "absolute", top: 3, right: 3, width: 6, height: 6, borderRadius: 3, background: "var(--clash)",
        }} />
      )}
      {!saved && matched && height > 30 && (
        <span aria-hidden="true" style={{
          position: "absolute", bottom: 4, right: 5,
          fontSize: 9, color: "var(--spotify)", fontWeight: 800, lineHeight: 1,
        }}>♫</span>
      )}
      <div data-lpfill aria-hidden="true" style={{
        position: "absolute", left: 0, bottom: 0, height: 3, width: "0%",
        background: "var(--signal)", borderRadius: "0 0 6px 6px",
        pointerEvents: "none", zIndex: 3,
      }}/>
    </div>
  );
}

// Hour rules + the NOW line, shared by both layouts.
function GridHourLines({ hours, minToTop }) {
  return hours.map(h => (
    <div key={h.label} style={{
      position: "absolute", left: 0, right: 0,
      top: minToTop(h.mins), height: 1, background: "var(--line)",
    }} />
  ));
}

// The multi-stage timetable. Every stage that has sets today is a column on
// one shared vertical timeline — the shape of the official festival grid, and
// the whole point of the view: you cannot see a conflict you cannot see two
// stages at once for.
//
// v271 replaced the one-stage-at-a-time pager (FOCUS) and the squeeze-it-all-
// in overview (FIT) with this single mode. FOCUS meant memorising seven swiped
// panels; FIT at 375px with 7 stages gave each column ~47px, which rendered
// artist names as three characters and an ellipsis. Neither was a timetable.
// There is deliberately ONE grid mode now — a third way to look at the same
// sets was the problem, not the solution.
function TimelineGrid({ lead, day, allDayArtists, state, setState, matchesActive, conflictById, spotifyMatchedIds, highlightId }) {
  const GUTTER_W = 44;
  // The stage header row lives INSIDE the scroll box so it can pin vertically
  // and pan horizontally at the same time. That means it occupies real scroll
  // height, and every scrollTop below has to add it back.
  const HEAD_H = 34;
  const TOTAL_H = GRID_TOTAL_H;
  const minToTop = _minToTop;

  const scrollRef = React.useRef(null);
  const leadRef = React.useRef(null);
  const _blockRefs = React.useRef({});
  // Refit after every render and on resize (a rotation keeps the grid mounted).
  React.useLayoutEffect(() => { fitGridBlocks(scrollRef.current); });
  React.useEffect(() => {
    const onR = () => fitGridBlocks(scrollRef.current);
    window.addEventListener("resize", onR);
    return () => window.removeEventListener("resize", onR);
  }, []);

  const HOURS = [];
  for (let h = Math.floor(GRID_START_MIN / 60); h <= Math.floor(GRID_END_MIN / 60); h++) {
    const h24 = h % 24;
    const suffix = h24 < 12 ? "AM" : "PM";
    const h12 = h24 === 0 ? 12 : h24 > 12 ? h24 - 12 : h24;
    HOURS.push({ label: `${h12} ${suffix}`, mins: h * 60 });
  }

  let nowTop = null, nowMin = null;
  if (NOW.night === day && NOW.time) {
    nowMin = toNightMin(NOW.time);
    if (nowMin >= GRID_START_MIN && nowMin <= GRID_END_MIN) nowTop = minToTop(nowMin);
  }

  // A stage with no sets today gets no column — an empty lane is dead width on
  // a screen that has none to spare.
  // Only a set with a real start AND end gets a block on the time scale. One
  // without (unconfirmed, or TBA) used to land at top: NaN; it is listed in a
  // group under the grid instead — browseable and saveable, never drawn at a
  // length nobody published.
  const placed = allDayArtists.filter(a => { const t = setTimingMin(a); return t && t.end != null; });
  const unplaced = allDayArtists.filter(a => !placed.includes(a)).sort((a, b) => compareSetsByTime(a, b, STAGES));
  const cols = STAGES
    .map(s => ({ stage: s, artists: placed.filter(a => a.stage === s.id) }))
    .filter(c => c.artists.length > 0);

  // The user's next saved set today — the one piece of guidance no generic
  // grid can give, because it needs the lineup AND this person's saves.
  const due = React.useMemo(() => {
    if (nowMin == null) return null;
    const mine = allDayArtists
      .filter(a => state.saved.includes(a.id))
      .map(a => ({ a, start: toNightMin(a.start) }))
      .filter(x => x.start >= nowMin)
      .sort((x, y) => x.start - y.start);
    if (!mine.length) return null;
    return { id: mine[0].a.id, mins: Math.round(mine[0].start - nowMin), stageId: mine[0].a.stage };
  }, [allDayArtists, state.saved, nowMin]);

  // Column width needs the real box width, not an assumption — the pan target
  // for a header tap is computed from it.
  const [boxW, setBoxW] = React.useState(375);
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const read = () => setBoxW(Math.max(240, Math.round(el.clientWidth || 375)));
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // A timetable is only a timetable if a column is readable, so the band is a
  // FLOOR and never a squeeze: ~97px at 375px, which puts the gutter plus
  // three full stages on screen with the fourth peeking. That peek is the
  // affordance — a half-column is the one universally understood "there is
  // more this way". When a festival has few enough stages to fit, they spread
  // to fill the width instead of leaving a gap on the right.
  const BAND = Math.round(Math.min(118, Math.max(92, boxW * 0.26)));
  const COL_W = Math.max(BAND, Math.floor((boxW - GUTTER_W) / Math.max(1, cols.length)));
  // Only a wide column has room for a full "7:15 PM – 8:00 PM".
  const showEndTime = COL_W >= 120;
  // A column is never below this now, but a block SPLIT into overlap lanes
  // still can be, and a lane that narrow drops the time label rather than
  // clipping it mid-glyph (the hour gutter already carries the time — that is
  // the whole point of a timetable).
  const narrow = COL_W < 72;

  const scrollToStage = (id) => {
    const i = cols.findIndex(c => c.stage.id === id);
    const el = scrollRef.current;
    if (i < 0 || !el) return;
    // The gutter is sticky-left, so a column's resting place is exactly
    // i * COL_W — that lands it flush against the gutter, not under it.
    el.scrollTo({ left: i * COL_W, behavior: "smooth" });
  };
  // The header's stage overview names a stage; bring its column into view.
  const _toStage = React.useRef(scrollToStage); _toStage.current = scrollToStage;
  React.useEffect(() => {
    const on = (e) => _toStage.current(e.detail);
    window.addEventListener("plursky:grid-stage", on);
    return () => window.removeEventListener("plursky:grid-stage", on);
  }, []);

  // Open on the current hour (or the next saved set) instead of at the top of
  // a 12-hour day.
  const didInit = React.useRef(false);
  React.useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el || didInit.current || !cols.length) return;
    didInit.current = true;
    const target = due ? toNightMin(ARTISTS.find(a => a.id === due.id)?.start || 0) : nowMin;
    if (target != null && target >= GRID_START_MIN && target <= GRID_END_MIN) {
      el.scrollTop = Math.max(0, (leadRef.current ? leadRef.current.offsetHeight : 0) + HEAD_H + minToTop(target) - 100);
    }
    // Horizontally we only pan away from the left edge when there is a reason
    // to: a saved set coming up on a stage that is off screen. Opening
    // mid-pan for no stated reason is more disorienting than opening at the
    // first stage.
    if (due) {
      const i = cols.findIndex(c => c.stage.id === due.stageId);
      if (i > 0) el.scrollLeft = i * COL_W;
    }
  }, [cols.length, COL_W, due, nowMin, minToTop]);

  const savedByStage = React.useMemo(() => {
    const m = {};
    for (const a of allDayArtists) if (state.saved.includes(a.id)) m[a.stage] = (m[a.stage] || 0) + 1;
    return m;
  }, [allDayArtists, state.saved]);

  // With a lead (the utility stack) the scroller still renders on a day with
  // no columns, so the search field can never unmount under the user's thumb.
  if (!cols.length && !lead) return null;

  return (
    // Fills the space the header leaves. There is exactly ONE scrolling
    // element here — the old build nested this grid's own scroll box inside
    // the page's ScrollBody, so on iOS a drag would hijack whichever region
    // it felt like. The height used to be calc(100dvh - 208px), a constant
    // that silently encoded the header's height; the header is collapsible
    // now, so the number is gone and flex does the work.
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
      <div
        ref={scrollRef}
        data-grid-scroll
        style={{
          flex: 1, minHeight: 0, overflow: "auto", overflowAnchor: "none",
          WebkitOverflowScrolling: "touch",
          overscrollBehavior: "contain",
        }}>
        <div style={{ minWidth: GUTTER_W + cols.length * COL_W, position: "relative" }}>
          {/* The utility stack (#116). In normal flow above the stage headers,
              so a vertical scroll carries it away and the headers then pin;
              sticky-LEFT at the box's width so a horizontal pan leaves it in
              place. It lives inside this full-width div on purpose: a sticky
              element cannot leave its parent, and only this parent spans
              every column. */}
          {lead && (
            <div ref={leadRef} data-grid-lead style={{ position: "sticky", left: 0, width: boxW, background: "var(--paper)" }}>
              {/* The room the open header covers (LineupScreen's --lh-over). */}
              <div aria-hidden="true" style={{ height: "var(--lh-over, 0px)" }} />
              {lead}
            </div>
          )}
          {cols.length > 0 ? (<>
          {/* Stage headers. Sticky to the TOP of the scroll box (they hold
              while you read down the night) but NOT to the left (they pan
              with their own columns). This IS the wayfinding that the old
              "SNAPCHAT STAGE · 2/7 · SWIPE FOR STAGES" bar was standing in
              for: you never have to be told which stage you are looking at,
              because the label is attached to the column. */}
          <div style={{ display: "flex", position: "sticky", top: "var(--lh-pin, 0px)", zIndex: 7, height: HEAD_H }}>
            {/* Corner. Opaque, and pinned in both axes, so the hour labels
                cannot slide out from under the headers. */}
            <div style={{
              width: GUTTER_W, flexShrink: 0, position: "sticky", left: 0, zIndex: 2,
              background: "var(--bg)",
              borderRight: "1px solid var(--line)",
              borderBottom: "1px solid var(--line-2)",
            }}/>
            {cols.map(({ stage: s }) => {
              const n = savedByStage[s.id] || 0;
              return (
                <button
                  key={s.id}
                  data-stage-head={s.id}
                  onClick={() => { try { window.plurskyHaptic?.("LIGHT"); } catch {} scrollToStage(s.id); }}
                  title={s.name}
                  style={{
                    width: COL_W, flexShrink: 0, height: HEAD_H,
                    border: "none", borderLeft: "1px solid var(--line)",
                    borderBottom: "1px solid var(--line-2)",
                    background: "var(--bg)", color: n > 0 ? "var(--ink)" : "var(--ink-2)",
                    padding: "3px 5px 0", cursor: "pointer", position: "relative",
                    display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                    font: "600 12px/1.15 var(--f-ui)",
                  }}>
                  {stageLaneHue(s.id) && <span aria-hidden="true" style={{ flex: "none", width: 8, height: 8, borderRadius: 2, background: stageLaneHue(s.id)?.stroke }} />}
                  <span style={{ textAlign: "center" }}>{s.short}</span>
                  {n > 0 && (
                    <span aria-label={`${n} on your plan`} className="duo-data-s" style={{ flexShrink: 0, fontSize: 11, color: "var(--acc-ink)" }}>{n}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", position: "relative" }}>
            {/* Time gutter — pinned left. */}
            <div style={{
              width: GUTTER_W, flexShrink: 0, position: "sticky", left: 0,
              height: TOTAL_H, zIndex: 4, background: "var(--paper)",
              borderRight: "1px solid var(--line)",
            }}>
              {HOURS.map(h => (
                // Centred on its hour line, but never above the gutter's top:
                // at -7 the first hour's label slid under the pinned stage
                // headers and read as a clipped "1 PM" (#116).
                <div key={h.label} data-grid-hour className="duo-data-s duo-ink3" style={{
                  position: "absolute", top: Math.max(0, minToTop(h.mins) - 7), right: 6, fontSize: 11, whiteSpace: "nowrap",
                }}>{h.label}</div>
              ))}
              {/* NOW docks to the gutter and stays there. It used to be
                  positioned in content space, so scrolling sideways slid it
                  over the set blocks. */}
              {nowTop != null && (
                <span className="duo-data-s" style={{
                  position: "absolute", left: 2, top: nowTop - 9, zIndex: 6, fontSize: 11,
                  color: "var(--on-acc)", background: "var(--acc)", padding: "2px 5px", borderRadius: 5,
                }}>NOW</span>
              )}
            </div>

            {/* The now line sits UNDER the blocks (earlier in the DOM, no
                z-index): it shows in the gaps and never strikes a name. */}
            {nowTop != null && (
              <div style={{
                position: "absolute", left: GUTTER_W, right: 0, top: nowTop, height: 0,
                borderTop: "1.5px solid var(--acc)",
                boxShadow: "0 0 10px var(--acc-55)",
                pointerEvents: "none",
              }}/>
            )}
            {cols.map(({ stage, artists: stageArtists }, si) => {
              const lanes = layoutLanes(stageArtists);
              // One shared set billed as separate acts (sameSet): its halves sit
              // side by side as one joined block with a B2B mark on the seam.
              // Each half still opens and saves its own act.
              const joinOf = (a) => {
                const set = [a, ...stageArtists.filter(b => sameSet(a, b))];
                if (set.length < 2 || !set.every(x => lanes[x.id]?.lanes === set.length)) return null;
                const l = lanes[a.id].lane;
                return l === 0 ? "first" : l === set.length - 1 ? "last" : "mid";
              };
              return (
                <div key={stage.id} style={{
                  width: COL_W, flexShrink: 0,
                  position: "relative", height: TOTAL_H,
                  borderLeft: "1px solid var(--line)",
                  background: si % 2 === 0 ? "transparent" : "rgba(var(--shade-rgb),0.018)",
                }}>
                  <GridHourLines hours={HOURS} minToTop={minToTop} />
                  {stageArtists.map(a => {
                    const start = toNightMin(a.start);
                    const end = toNightMin(a.end);
                    const top = minToTop(start);
                    const height = Math.max(24, minToTop(end) - top);
                    const lay = lanes[a.id] || { lane: 0, lanes: 1 };
                    const join = lay.lanes > 1 ? joinOf(a) : null;
                    const laneGap = lay.lanes > 1 && !join ? 1.5 : 0;
                    const laneW = (COL_W - 4 - laneGap * (lay.lanes - 1)) / lay.lanes;
                    const laneLeft = 2 + lay.lane * (laneW + laneGap);
                    return (
                      <React.Fragment key={a.id}>
                      <GridSetBlock
                        a={a} stage={stage} state={state} setState={setState}
                        top={top} height={height} left={laneLeft} width={laneW}
                        active={matchesActive(a)}
                        saved={state.saved.includes(a.id)}
                        clash={!!conflictById[a.id]}
                        matched={spotifyMatchedIds && spotifyMatchedIds.has && spotifyMatchedIds.has(a.id)}
                        isHighlighted={highlightId === a.id}
                        refStore={_blockRefs.current[a.id] || (_blockRefs.current[a.id] = { lp: null, fired: false })}
                        showEndTime={showEndTime && lay.lanes === 1}
                        narrow={narrow || laneW < 72}
                        dueMins={due && due.id === a.id ? due.mins : null}
                        over={nowMin != null && end <= nowMin}
                        join={join}
                      />
                      {join && join !== "first" && height >= 48 && (
                        <span data-grid-b2b aria-hidden="true" className="duo-data-s" style={{
                          position: "absolute", left: laneLeft, top: top + height - 15, transform: "translate(-50%, -50%)", zIndex: 5, pointerEvents: "none",
                          padding: "2px 6px", borderRadius: 999, background: "var(--paper)", color: "var(--ink)", fontSize: 11, fontWeight: 700,
                          boxShadow: `inset 0 0 0 1px ${stageLaneHue(stage.id)?.stroke || "var(--line-2)"}`,
                        }}>B2B</span>
                      )}
                      </React.Fragment>
                    );
                  })}
                </div>
              );
            })}

          </div>
          </>) : !unplaced.length && (
            <div className="mono" style={{ position: "sticky", left: 0, width: boxW, padding: "28px 16px", textAlign: "center", fontSize: 10, letterSpacing: 1.2, color: "var(--muted)" }}>
              NO SETS ON THIS DAY
            </div>
          )}
          {unplaced.length > 0 && (
            <GridUnplacedGroup width={boxW} sets={unplaced} state={state} setState={setState} />
          )}
          <PhotoCreditLink style={{ position: "sticky", left: 0, width: boxW, paddingBottom: 24 }} />
        </div>
      </div>
    </div>
  );
}

// The day's sets that have no place on the time scale, in the stage order the
// grid uses. Unconfirmed ones and plain TBA ones are separate groups: "the
// sources disagree" and "not announced yet" are different statements.
function GridUnplacedGroup({ width, sets, state, setState }) {
  const groups = [
    { key: "unconfirmed", title: "Times unconfirmed", sets: sets.filter(setTimesUnconfirmed) },
    { key: "tba", title: "Times TBA", sets: sets.filter(a => !setTimesUnconfirmed(a)) },
  ].filter(g => g.sets.length);
  return (
    <div data-grid-unplaced style={{ position: "sticky", left: 0, width, padding: "12px 16px 20px", boxSizing: "border-box" }}>
      {groups.map(g => (
        <section key={g.key} data-grid-unplaced-group={g.key} aria-label={g.title} style={{ marginTop: 8 }}>
          <h3 style={{ margin: "0 0 4px", font: "650 15px/20px var(--f-ui)", color: "var(--ink)" }}>{g.title}</h3>
          {g.sets.map(a => {
            const st = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
            const saved = state.saved.includes(a.id);
            return (
              <div key={a.id} data-grid-unplaced-set={a.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, borderTop: "1px solid var(--line)" }}>
                <button onClick={() => setState({ ...state, artist: a.id })} style={{
                  flex: 1, minWidth: 0, minHeight: 44, padding: 0, background: "transparent", border: "none",
                  color: "var(--ink)", textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column", justifyContent: "center",
                }}>
                  <span className="duo-headline" style={{ fontSize: 15, overflowWrap: "anywhere" }}>{actDisplayName(a.name)}</span>
                  <span style={{ font: "400 13px/1.385 var(--f-ui)", color: "var(--ink-2)", overflowWrap: "anywhere" }}>
                    {st.name}{setTimesUnconfirmed(a) ? ` · ${SET_TIMES_UNCONFIRMED}` : ""}
                  </span>
                </button>
                <button onClick={() => toggleSave(state, setState, a.id)} className="duo-chip" aria-pressed={saved}
                  aria-label={saved ? `Unsave ${a.name}` : `Save ${a.name}`}><span>{saved ? "Saved" : "Save"}</span></button>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}

function ConflictResolver({ conflicts, onKeep, onKeepBoth, onSplit }) {
  const [idx, setIdx] = React.useState(0);
  React.useEffect(() => {
    if (conflicts.length > 0) {
      try { navigator.vibrate([50, 30, 50]); } catch {}
      try { window.plurskyHaptic?.("HEAVY"); } catch {}
    }
  }, [conflicts.length]);
  // If the current index falls out of range because a conflict was just
  // resolved (state mutation upstream re-renders us with a shorter list),
  // clamp back into bounds.
  const safeIdx = Math.min(idx, Math.max(0, conflicts.length - 1));
  if (!conflicts.length) return null;
  const pair = conflicts[safeIdx];
  const [a, b] = pair;
  const sA = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
  const sB = (STAGES.find(s => s.id === b.stage) || UNPLACED_STAGE);
  const overlapStart = a.start > b.start ? a.start : b.start;
  const overlapEnd = a.end < b.end ? a.end : b.end;

  const next = () => {
    setIdx(i => (i + 1 < conflicts.length ? i + 1 : i));
  };
  // The solver's pick for this pair, with its reason; null shows nothing.
  const sug = clashSuggestion(a, b);
  const useSug = () => {
    window.plurskyHaptic?.("LIGHT");
    if (sug.kind === "keep") onKeep(sug.keepId, sug.dropId);
    else splitNight(a, b, sug.switchMin);
  };

  const crBtn = { ...fieldIconBtn, width: "auto", padding: "0 10px", color: "var(--text-2)", fontSize: 15, fontWeight: 500 };
  return (
    <div role="group" aria-label="Schedule clash" style={{ margin: "4px 20px 12px", padding: "12px 14px 4px", borderRadius: 14, background: "var(--paper-2)" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ ..._fieldEyebrow, color: "var(--warn)" }}>⚠ Clash {safeIdx + 1} of {conflicts.length}</span>
        <span style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>Overlap {fmt12(overlapStart)}–{fmt12(overlapEnd)}</span>
      </div>
      {sug && (
        <div data-clash-suggestion={sug.rule} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, borderBottom: "1px solid var(--line)" }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>Suggested</div>
            <div style={{ fontSize: 15, lineHeight: "20px", fontWeight: 500, overflowWrap: "anywhere" }}>{sug.reason}</div>
          </div>
          <button type="button" data-clash-suggestion-use aria-label={`Apply suggestion: ${sug.reason}`} onClick={useSug} style={{ ...crBtn, color: "var(--ink)", fontWeight: 600 }}>
            Apply
          </button>
        </div>
      )}
      {[a, b].map((art, i) => {
        const stg = i === 0 ? sA : sB;
        return (
          <div key={art.id} style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 56, borderBottom: "1px solid var(--line)" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 17, lineHeight: "22px", fontWeight: 600, overflowWrap: "anywhere" }}>{actDisplayName(art.name)}</div>
              <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>{stg.name} · {fmt12(art.start)}–{fmt12(art.end)}</div>
            </div>
            <button onClick={() => onKeep(art.id, i === 0 ? b.id : a.id)} style={{ ...crBtn, color: "var(--ink)", fontWeight: 600 }}>Keep this</button>
          </div>
        );
      })}
      <div style={{ display: "flex", flexWrap: "wrap" }}>
        <button onClick={() => onKeepBoth?.(pair)} style={crBtn}>Keep both</button>
        {splitRange(a, b).ok && <button onClick={() => onSplit(pair)} style={crBtn}>Split the night</button>}
        {conflicts.length > 1 && <button onClick={next} style={crBtn}>Next clash</button>}
      </div>
    </div>
  );
}

// Keep alerts (L5): sets that lost a clash this session, and sets the user
// kept alerts for, on the night being shown and not saved. A loser offers a
// quiet "Keep alerts"; a kept set shows only the bell, and one tap on it
// cancels. No saved styling: these are not in the plan and never count in it.
function _BellIcon({ on }) {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" fill="none" />
    </svg>
  );
}
function KeepAlertsRows({ acts, saved, style }) {
  useAttendVersion();
  const savedSet = new Set(saved || []);
  const kept = new Set(alertsKeptIds());
  const want = new Set([...clashLoserIds(), ...kept]);
  const rows = (acts || []).filter(a => want.has(a.id) && !savedSet.has(a.id))
    .sort((x, y) => toNightMin(x.start) - toNightMin(y.start));
  if (!rows.length) return null;
  return (
    <div data-keep-alerts-list role="group" aria-label="Not in your plan" style={{ margin: "4px 20px 12px", padding: "10px 14px 2px", borderRadius: 14, background: "var(--paper-2)", ...style }}>
      <div style={{ ..._fieldEyebrow, color: "var(--text-2)" }}>Not in your plan</div>
      {rows.map((a, i) => {
        const on = kept.has(a.id);
        const stg = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE).name;
        const name = actDisplayName(a.name);
        return (
          <div key={a.id} data-keep-alerts-row={a.id} style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 52, borderTop: i ? "1px solid var(--line)" : "none" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, lineHeight: "20px", fontWeight: 500, color: "var(--text-2)", overflowWrap: "anywhere" }}>{name}</div>
              <div style={{ fontSize: 13, lineHeight: "18px", color: "var(--text-2)", fontVariantNumeric: "tabular-nums" }}>{stg} · {fmt12(a.start)}–{fmt12(a.end)}{on ? " · reminder only" : ""}</div>
            </div>
            {on ? (
              <button type="button" data-alerts-kept={a.id} aria-pressed="true" aria-label={`Reminder on for ${name}. Tap to cancel`}
                onClick={() => { window.plurskyHaptic?.("LIGHT"); setAlertsKept(a.id, false); }}
                style={{ ...fieldIconBtn, color: "var(--ink)" }}>
                <_BellIcon on />
              </button>
            ) : (
              <button type="button" data-keep-alerts={a.id} aria-label={`Keep alerts for ${name}`}
                onClick={() => { window.plurskyHaptic?.("LIGHT"); setAlertsKept(a.id, true); }}
                style={{ ...fieldIconBtn, width: "auto", padding: "0 10px", gap: 6, color: "var(--text-2)", fontSize: 15, fontWeight: 500 }}>
                <_BellIcon />
                <span>Keep alerts</span>
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

// "Split the night" (L3): one switch time over the overlap, 5-minute steps,
// range [later start, earlier end]; the set that starts first keeps everything
// before the switch, the other everything after. Live preview, then Confirm.
// Default: the later set's start (you leave the first one as the second begins);
// the steps count from there (snapSplitSwitch), so preview and save agree.
function SplitNightSheet({ pair, onDone, onCancel }) {
  // A pair from persisted state can hold a missing set; splitRange answers ok:
  // false for it and the sheet renders nothing rather than throw.
  const { first, second, lo, hi, def, ok } = splitRange(pair && pair[0], pair && pair[1]);
  // Reopened from a row: start from the switch the user already chose.
  const cur = ok ? attendWindow(first) : null;
  const startAt = cur && cur.partial && cur.with === second.id ? toNightMin(cur.end) : def;
  const [sw, setSw] = React.useState(snapSplitSwitch(startAt, lo, hi));
  if (!ok) return null; // no non-empty split exists; the clash card hides the button too
  const t = nightMinToHHMM(sw);
  const fS = (STAGES.find(s => s.id === first.stage) || UNPLACED_STAGE).name;
  const sS = (STAGES.find(s => s.id === second.stage) || UNPLACED_STAGE).name;
  const crBtn = { ...fieldIconBtn, width: "auto", padding: "0 12px", color: "var(--text-2)", fontSize: 15, fontWeight: 500 };
  // One split per act: name the split already holding it and the way out.
  const blocked = splitBlocker(first, second);
  if (blocked) return (
    <div role="group" aria-label="Split the night" data-split-sheet data-split-refused style={{ margin: "4px 20px 12px", padding: "12px 14px 6px", borderRadius: 14, background: "var(--paper-2)" }}>
      <div style={{ ..._fieldEyebrow, color: "var(--ink-2)" }}>Split the night</div>
      <p style={{ margin: "8px 0", fontSize: 15, lineHeight: "20px", overflowWrap: "anywhere" }}>
        <b>{actDisplayName(blocked.act.name)}</b> is already split with <b>{actDisplayName(blocked.partner.name)}</b>. An act can be in one split at a time. To split it with another set, tap Reset on its row in your night first.
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", borderTop: "1px solid var(--line)" }}>
        <button onClick={onCancel} style={{ ...crBtn, color: "var(--ink)", fontWeight: 600 }}>OK</button>
      </div>
    </div>
  );
  return (
    <div role="group" aria-label="Split the night" data-split-sheet style={{ margin: "4px 20px 12px", padding: "12px 14px 6px", borderRadius: 14, background: "var(--paper-2)" }}>
      <div style={{ ..._fieldEyebrow, color: "var(--ink-2)" }}>Split the night</div>
      <label htmlFor="split-switch" style={{ display: "block", marginTop: 8, fontSize: 15, lineHeight: "20px" }}>
        Switch at <b data-split-time style={{ fontVariantNumeric: "tabular-nums" }}>{fmt12(t)}</b>
      </label>
      <input id="split-switch" type="range" min={lo} max={hi} step={SPLIT_STEP_MIN} value={sw}
        onChange={e => setSw(snapSplitSwitch(e.target.value, lo, hi))}
        aria-valuetext={`Switch at ${fmt12(t)}`}
        style={{ width: "100%", minHeight: 44, accentColor: "var(--acc)" }} />
      <div data-split-preview style={{ display: "grid", gap: 6, padding: "4px 0 8px" }}>
        {[[first, first.start, t, fS], [second, t, second.end, sS]].map(([art, s, e, stg]) => (
          <div key={art.id} style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 15, lineHeight: "20px" }}>
            <span style={{ fontWeight: 600, overflowWrap: "anywhere", minWidth: 0 }}>{actDisplayName(art.name)}<span style={{ fontWeight: 400, color: "var(--text-2)" }}> · {stg}</span></span>
            <span style={{ flexShrink: 0, fontVariantNumeric: "tabular-nums", color: "var(--text-2)" }}>{fmt12(s)}–{fmt12(e)}</span>
          </div>
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", flexWrap: "wrap", borderTop: "1px solid var(--line)" }}>
        <button onClick={onCancel} style={crBtn}>Cancel</button>
        <button data-split-confirm onClick={() => { if (splitNight(first, second, sw)) onDone?.(); }} style={{ ...crBtn, color: "var(--ink)", fontWeight: 600 }}>Split here</button>
      </div>
    </div>
  );
}

function TierStars({ tier }) {
  // Tokens, not literal ink: literal dark fills vanish on the black shell.
  const colors = { 3: "#f59a36", 2: "var(--muted)", 1: "var(--text-3)" };
  return (
    <span style={{ display: "inline-flex", gap: 1.5, alignItems: "center" }}>
      {/* not-days: three tier stars */}
      {[1, 2, 3].map(i => (
        <svg key={i} width="9" height="9" viewBox="0 0 24 24"
          fill={i <= tier ? colors[tier] : "var(--line-2)"}>
          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/>
        </svg>
      ))}
    </span>
  );
}

// ── .ics calendar export ──
// Every time is written as the exact instant (…Z), worked out on the festival's
// own clock, so any calendar shows it right wherever the phone is. Naming a time
// zone instead means shipping its daylight-saving rules, and a zone without a
// rule here (Bangkok, Jakarta) was exported with Los Angeles's.
function _icsUtc(ms) {
  return new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
}
function _icsEscape(s) {
  return String(s || "").replace(/[\\,;]/g, m => "\\" + m).replace(/\n/g, "\\n");
}

async function exportLineupICS(state) {
  const saved = state.saved
    .map(id => ARTISTS.find(a => a.id === id))
    .filter(Boolean)
    .sort((a, b) => a.day - b.day || compareSetsByTime(a, b, STAGES));
  if (saved.length === 0) return { ok: false, reason: "empty" };
  // Only sets with a real start and end become events; an unconfirmed one is
  // counted and named in the toast, never written with a guessed time.
  const leftUnconfirmed = saved.filter(setTimesUnconfirmed).length;
  const timed = saved.filter(a => { const t = setTimingMin(a); return t && t.end != null; });
  if (leftUnconfirmed) _noteLeftOutOfCalendar(leftUnconfirmed);
  if (!timed.length) return { ok: false, reason: "no_times", leftUnconfirmed };

  const tz = FESTIVAL_CONFIG.tz;
  const fid = FESTIVAL_CONFIG.id;
  const fname = FESTIVAL_CONFIG.shortName;
  const venue = FESTIVAL_CONFIG.locationShort;
  const dtstamp = _icsUtc(Date.now());
  const events = timed.map(a => {
    const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
    // The act's own weekend: a second-weekend set used to export a week early.
    const night = _cfgActDayDate(FESTIVAL_CONFIG, a);
    const start = _icsUtc(_wallMs(night, a.start, tz)), end = _icsUtc(_wallMs(night, a.end, tz));
    const summary = _icsEscape(`${a.name} · ${stage.short}`);
    const desc = _icsEscape(`${a.genre} · ${stage.name}\\nbuilt with Plursky · plursky.com`);
    const loc = _icsEscape(`${stage.name} · ${venue}`);
    return [
      "BEGIN:VEVENT",
      `UID:plursky-${a.id}-${fid}@plursky.com`,
      `DTSTAMP:${dtstamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${summary}`,
      `LOCATION:${loc}`,
      `DESCRIPTION:${desc}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "TRIGGER:-PT15M",
      `DESCRIPTION:${summary} starts in 15 min`,
      "END:VALARM",
      "END:VEVENT",
    ].join("\r\n");
  }).join("\r\n");

  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//Plursky//${fname}//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:My ${fname}`,
    `X-WR-TIMEZONE:${tz}`,
    events,
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
  const fileName = `my-${fid}.ics`;
  // Use text/plain for the share file — text/calendar is NOT in the Web Share API
  // allowlist on iOS, causing canShare() to return false silently.
  // iOS Calendar and most apps still recognise .ics by filename extension.
  const shareFile = new File([blob], fileName, { type: "text/plain" });
  if (navigator.canShare?.({ files: [shareFile] }) && navigator.share) {
    try { await navigator.share({ files: [shareFile], title: `My ${fname}` }); return { ok: true, mode: "share", count: timed.length, leftUnconfirmed }; }
    catch (e) { if (e.name === "AbortError") return { ok: true, mode: "abort" }; }
  }
  // iOS PWA: link.download is blocked; open a data: URL instead which Safari
  // recognises as a calendar file and offers the "Add to Calendar" prompt.
  if (/iphone|ipad|ipod/i.test(navigator.userAgent)) {
    const dataUrl = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
    window.open(dataUrl, "_blank");
    return { ok: true, mode: "download", count: timed.length, leftUnconfirmed };
  }
  // Desktop / Android: anchor download
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = fileName;
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return { ok: true, mode: "download", count: timed.length, leftUnconfirmed };
}

// ── Printable lineup PDF (browser native) ──
// Opens a print-friendly HTML view in a new window and triggers Print.
// User saves as PDF from the OS print dialog — no PDF library required.
function printLineupPDF(state) {
  const saved = state.saved
    .map(id => ARTISTS.find(a => a.id === id))
    .filter(Boolean)
    .sort((a, b) => a.day - b.day || compareSetsByTime(a, b, STAGES));
  if (saved.length === 0) return { ok: false, reason: "empty" };

  const dayLabel = Object.fromEntries(DAYS.map(d => [d.n, `${d.label} · ${d.date.toUpperCase()}`]));
  const stages = [...new Set(saved.map(a => a.stage))].length;
  // Any number of days (Summerfest runs nine): a fixed 1-3 table threw on day 4.
  const grouped = {};
  saved.forEach(a => (grouped[a.day] = grouped[a.day] || []).push(a));

  const dayBlock = (day, list) => list.length === 0 ? "" : `
    <section class="day">
      <h2>${dayLabel[day]}<span class="cnt">${list.length} sets</span></h2>
      <table>
        <colgroup><col class="ctime"><col><col class="cstage"></colgroup>
        ${list.map(a => {
          const st = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
          return `<tr>
            <td class="time">${setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : `${fmt12(a.start)}<span class="end">${fmt12(a.end)}</span>`}</td>
            <td>
              <div class="name">${a.name.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>
              <div class="genre">${a.genre}</div>
            </td>
            <td class="stage" style="border-left-color:${st.color}">${st.name}</td>
          </tr>`;
        }).join("")}
      </table>
    </section>`;

  const html = `<!DOCTYPE html>
<html><head>
<meta charset="UTF-8">
<title>My Plan — Plursky</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
  *{margin:0;padding:0;box-sizing:border-box}
  body{font-family:'Geist',system-ui,sans-serif;color:#1a120d;background:#f7ede0;padding:48px 56px;font-size:13px;line-height:1.5}
  .head{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #1a120d;padding-bottom:14px;margin-bottom:30px}
  .brand{font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:3px;font-weight:600;opacity:0.65}
  h1{font-family:'Instrument Serif',serif;font-size:48px;line-height:0.95;letter-spacing:-1px;margin-top:6px}
  h1 em{color:#e85d2e;font-style:italic}
  .meta{font-family:'Geist Mono',monospace;font-size:10px;letter-spacing:1.6px;text-align:right;color:rgba(26,18,13,0.55)}
  .meta b{color:#1a120d;font-weight:600;font-size:14px}
  .day{margin-bottom:34px;page-break-inside:avoid}
  .day h2{font-family:'Geist Mono',monospace;font-size:13px;letter-spacing:2.5px;font-weight:700;color:#e85d2e;margin-bottom:10px;display:flex;justify-content:space-between;align-items:baseline}
  .cnt{font-family:'Geist Mono',monospace;font-size:10px;letter-spacing:1.4px;color:rgba(26,18,13,0.5);font-weight:500}
  table{width:100%;border-collapse:collapse}
  col.ctime{width:90px}
  col.cstage{width:180px}
  tr{border-bottom:1px solid rgba(26,18,13,0.12)}
  td{padding:10px 6px;vertical-align:middle}
  td.time{font-family:'Geist Mono',monospace;font-size:14px;font-weight:600}
  td.time .end{display:block;font-weight:400;font-size:9.5px;letter-spacing:1px;color:rgba(26,18,13,0.5);margin-top:1px}
  .name{font-family:'Instrument Serif',serif;font-size:24px;line-height:1.1;letter-spacing:-0.3px}
  .genre{font-family:'Geist Mono',monospace;font-size:9.5px;letter-spacing:1.3px;color:rgba(26,18,13,0.5);margin-top:3px;text-transform:uppercase}
  td.stage{font-family:'Geist Mono',monospace;font-size:10px;letter-spacing:1.6px;font-weight:700;text-align:right;border-left:3px solid;padding-left:14px;text-transform:uppercase}
  footer{margin-top:36px;padding-top:14px;border-top:1px solid rgba(26,18,13,0.18);display:flex;justify-content:space-between;font-family:'Geist Mono',monospace;font-size:10px;letter-spacing:1.4px;color:rgba(26,18,13,0.55)}
  footer em{font-family:'Instrument Serif',serif;font-size:14px;color:#1a120d;font-style:italic;letter-spacing:0}
  @media print{
    body{padding:24px 32px;background:#fff}
    .head{margin-bottom:22px}
    .day{margin-bottom:26px}
  }
</style></head>
<body>
  <div class="head">
    <div>
      <div class="brand">PLURSKY</div>
      <h1>My <em>plan</em></h1>
    </div>
    <div class="meta">
      <b>${saved.length}</b> SETS · <b>${stages}</b> STAGES<br>
      ${FESTIVAL_CONFIG.locationShort.toUpperCase()}<br>
      ${FESTIVAL_CONFIG.dates.toUpperCase()} · ${FESTIVAL_CONFIG.year}
    </div>
  </div>
  ${Object.keys(grouped).map(Number).sort((x, y) => x - y).map(d => dayBlock(d, grouped[d])).join("")}
  <footer>
    <span>plursky.com</span>
    <em>Three nights under the electric sky</em>
  </footer>
</body></html>`;

  const w = window.open("", "plursky-print", "width=900,height=1100");
  if (!w) return { ok: false, reason: "popup_blocked" };
  w.document.write(html);
  w.document.close();
  w.focus();
  // Give fonts a moment to load before triggering Print
  setTimeout(() => { try { w.print(); } catch {} }, 500);
  return { ok: true };
}

// ── Shortlist text (an untimed lineup) ──
// What exists, not what is promised: the festival, the weekend and its dates
// (or "Weekend not chosen"), the saved billings by day as the festival names
// them, Day TBA last, and "Set times not announced". No clock time, stage or
// clash. Ids the lineup no longer carries stay saved but are not printed.
function shortlistText(savedIds, weekend, cfg = FESTIVAL_CONFIG) {
  const ids = new Set(savedInLineup(savedIds));
  if (!ids.size) return "";
  const wk = weekend === "W1" || weekend === "W2" ? weekend : null;
  const acts = lineupFor(wk || "all").filter(a => ids.has(a.id));
  if (!acts.length) return "";
  const multi = !!(cfg.weekendStartMs && cfg.weekendStartMs.W2);
  const when = multi
    ? (wk ? `Weekend ${wk === "W2" ? 2 : 1} · ${weekendDatesText(cfg, wk)}` : `Weekend not chosen · ${cfg.dates}`)
    : `${cfg.dates}${cfg.year && !String(cfg.dates).includes(String(cfg.year)) ? `, ${cfg.year}` : ""}`;
  const sh = wk ? (festivalWeekendShifts(cfg).find(s => s.weekend === wk) || { shift: 0 }).shift : 0;
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const dayHead = n => {
    const d = cfg.dayDates && cfg.dayDates[n];
    if (!d) return `DAY ${n}`;
    if (multi && !wk) return d.name.toUpperCase();
    const at = new Date((typeof d.midnightUtc === "number" ? d.midnightUtc : Date.UTC(d.y, d.m, d.d)) + sh);
    return `${d.short} · ${M[at.getUTCMonth()]} ${at.getUTCDate()}`;
  };
  const byName = (a, b) => a.name.localeCompare(b.name);
  const days = [...new Set(acts.map(a => a.day).filter(d => d != null))].sort((a, b) => a - b);
  const blocks = days.map(n => [dayHead(n), ...acts.filter(a => a.day === n).sort(byName).map(a => `  ${a.name}`)].join("\n"));
  const tba = acts.filter(a => a.day == null).sort(byName);
  if (tba.length) blocks.push(["DAY TBA", ...tba.map(a => `  ${a.name}`)].join("\n"));
  return [`My ${cfg.name} shortlist (${acts.length} artist${acts.length === 1 ? "" : "s"})`, when,
    "Set times not announced", "", blocks.join("\n\n"), "", "plursky.com"].join("\n");
}
// Native share first; a cancel is NOT a success. With no share sheet, copy.
async function shareShortlistText(state, weekend) {
  const text = shortlistText(state.saved, weekend);
  if (!text) return { ok: false, reason: "empty" };
  if (navigator.share) {
    try { await navigator.share({ title: `My ${FESTIVAL_CONFIG.name} shortlist`, text }); return { ok: true, mode: "share" }; }
    catch (e) { if (e && e.name === "AbortError") return { ok: false, reason: "cancelled" }; }
  }
  try { await navigator.clipboard.writeText(text); return { ok: true, mode: "copy" }; }
  catch { return { ok: false, reason: "copy_failed" }; }
}

async function copyScheduleText(state) {
  const ids = savedInLineup(state.saved);
  if (!ids.length) return { ok: false, reason: "empty" };
  const lines = festivalDayNums().flatMap(day => {
    const d = FESTIVAL_CONFIG.dayDates[day];
    const artists = activeLineup().filter(a => a.day === day && ids.includes(a.id))
      .sort((a, b) => compareSetsByTime(a, b, STAGES));
    if (!artists.length) return [];
    return [
      `${d.short} · ${d.name.toUpperCase()}`,
      ...artists.map(a => {
        const stage = (STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE);
        if (setTimesUnconfirmed(a)) return `  ${a.name}  @  ${stage ? stage.name : a.stage}  (${SET_TIMES_UNCONFIRMED.toLowerCase()})`;
        return `  ${fmt12(a.start)}  ${a.name}  @  ${stage ? stage.name : a.stage}`;
      }),
      "",
    ];
  });
  const text = [`My ${FESTIVAL_CONFIG.name} lineup (${ids.length} sets):`, "", ...lines].join("\n").trim();
  try {
    if (navigator.share) {
      await navigator.share({ title: `My ${FESTIVAL_CONFIG.name} lineup`, text });
      return { ok: true };
    }
    await navigator.clipboard.writeText(text);
    return { ok: true };
  } catch { return { ok: false }; }
}

// ── Public plan-share link (#74) ──────────────────────────────────────
// The sheet previews exactly what a link shows, built through the shared
// contract (data/plan-share-contract.js). CREATE LINK stores that payload,
// and only that payload, as one public_shares row (supabase.jsx); the public
// page is plan.html?t=<token>. The owner can turn a link off at any time and
// it ends by itself a week after the festival. Stage 1 shipped this flag off;
// Jake cleared stage 2 ("go 74", 2026-11-25) after creating the table.
const PLAN_SHARE_LINK_ON = true;

// The saved plan → the public payload, through the one allowlist. Only sets
// with confirmed start AND end times go on; the rest are counted, never guessed.
function planShareDraft(savedIds, displayName, cfg = FESTIVAL_CONFIG, now = Date.now()) {
  const contract = typeof window !== "undefined" ? window.PlurskyPlanShare : null;
  if (!contract) return { error: "unavailable", rows: [], left: 0 };
  const list = Array.from(savedIds || []);
  const ids = new Set(list);
  // The weekend comes from THIS selection, and each act's dates from the app's
  // one per-act resolver (artistDayDate): a W2-only set is on Weekend 2's dates
  // whatever the session says. A hardcoded shift put ACL W2 a week early.
  const acts = activeLineup(list).filter(a => ids.has(a.id))
    .sort((a, b) => a.day - b.day || compareSetsByTime(a, b, STAGES));
  const rows = []; let left = 0;
  for (const a of acts) {
    const t = setTimingMin(a);
    const dd = artistDayDate(a, now, list), base = cfg.dayDates && cfg.dayDates[a.day];
    const shift = dd && base ? dd.midnightUtc - base.midnightUtc : null;
    const s = t && t.end != null && shift != null ? _scanActUtc(cfg, a.day, shift, a.start) : null;
    const e = s != null ? _scanActUtc(cfg, a.day, shift, a.end) : null;
    if (s == null || e == null || !(e > s)) { left++; continue; }
    const stage = STAGES.find(x => x.id === a.stage) || UNPLACED_STAGE;
    rows.push({ act: a, night: dd, stageName: stage.name, set: {
      id: String(a.id), artist: a.name, stage: stage.name,
      startsAt: new Date(s).toISOString(), endsAt: new Date(e).toISOString(),
    } });
  }
  // Group order follows the resolved night, so a W1 and a W2 set on the same
  // day number land under their own dates (stable sort keeps time order).
  rows.sort((x, y) => x.night.midnightUtc - y.night.midnightUtc);
  if (typeof cfg.endMs !== "number") return { error: "no_edition_end", rows, left };
  try {
    const payload = contract.makePublicPlan({
      kind: "schedule", festivalId: cfg.id, editionEnd: new Date(cfg.endMs).toISOString(),
      festivalName: cfg.shortName || cfg.name, tz: cfg.tz || undefined,
      sets: rows.map(r => r.set), displayName: displayName || undefined,
    }, now);
    return { payload, rows, left };
  } catch (err) {
    const msg = String(err && err.message || "");
    return { error: /window has ended/.test(msg) ? "ended" : /display name/.test(msg) ? "name" : "invalid", rows, left };
  }
}

// The link's side effects live here, outside the sheet, so the sheet itself
// never reaches the network or storage directly (test-plan-share-stage1.mjs).
const PLAN_SHARE_ORIGIN = "https://plursky.com";
const _PLAN_LINKS_KEY = "plursky_plan_links_v1";
// Each festival has its own copy of plan.html, so the chat preview names the
// festival and shows its picture (scripts/gen-share-cards.mjs).
function planShareLinkUrl(token, fid) { return `${PLAN_SHARE_ORIGIN}/plan/${encodeURIComponent(fid)}/?t=${encodeURIComponent(token)}`; }
function _planShareLinks() { try { return JSON.parse(localStorage.getItem(_PLAN_LINKS_KEY) || "{}") || {}; } catch { return {}; } }
function planShareLinkRecord(fid, now = Date.now()) {
  const r = _planShareLinks()[fid];
  return r && typeof r.token === "string" && Date.parse(r.expiresAt) > now ? r : null;
}
function _planShareLinkWrite(fid, rec) {
  const all = _planShareLinks();
  if (rec) all[fid] = rec; else delete all[fid];
  try { localStorage.setItem(_PLAN_LINKS_KEY, JSON.stringify(all)); } catch {}
}
async function planShareLinkCreate(payload) {
  const r = typeof sbPlanShareCreate === "function" ? await sbPlanShareCreate(payload).catch(() => ({ error: "failed" })) : { error: "offline" };
  if (!r || r.error) return { error: (r && r.error) || "failed" };
  const rec = { token: r.token, expiresAt: r.expiresAt, sets: (payload.sets || []).length, createdAt: Date.now() };
  _planShareLinkWrite(payload.festivalId, rec);
  return { rec };
}
async function planShareLinkRevoke(fid, token) {
  const r = typeof sbPlanShareRevoke === "function" ? await sbPlanShareRevoke(token).catch(() => ({ error: "failed" })) : { error: "offline" };
  if (!r || r.error) return { error: (r && r.error) || "failed" };
  _planShareLinkWrite(fid, null);
  return { ok: true };
}
// Share sheet first (a cancel is not a success); copyOnly skips it.
async function planShareLinkSend(url, title, copyOnly) {
  if (!copyOnly && navigator.share) {
    try { await navigator.share({ title, url }); return { ok: true, mode: "share" }; }
    catch (e) { if (e && e.name === "AbortError") return { ok: false, reason: "cancelled" }; }
  }
  try { await navigator.clipboard.writeText(url); return { ok: true, mode: "copy" }; }
  catch { return { ok: false, reason: "copy_failed" }; }
}

function PlanShareLinkSheet({ saved, onClose }) {
  const cfg = FESTIVAL_CONFIG, tz = cfg.tz;
  const [nameOn, setNameOn] = React.useState(false); // opt-in, never from the profile
  const [name, setName] = React.useState("");
  const d = planShareDraft(saved, nameOn ? name.trim() : "", cfg);
  const [rec, setRec] = React.useState(() => planShareLinkRecord(cfg.id));
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState("");
  const url = rec ? planShareLinkUrl(rec.token, cfg.id) : "";
  const title = `${nameOn && name.trim() ? name.trim() + "'s " : "My "}${cfg.shortName || cfg.name} plan`;
  const LINK_ERR = {
    signin: "Sign in with Apple on the Me tab first, so only you can turn this link off.",
    offline: "Links need a connection. Try again when you're back online.",
    failed: "The link wasn't created. Check your connection and try again.",
  };
  const create = async () => {
    if (busy || d.error || !d.rows.length) return;
    setBusy(true); setMsg("");
    const r = await planShareLinkCreate(d.payload);
    setBusy(false);
    if (r.error) setMsg(LINK_ERR[r.error] || LINK_ERR.failed); else setRec(r.rec);
  };
  const turnOff = async () => {
    if (busy || !rec) return;
    setBusy(true); setMsg("");
    const r = await planShareLinkRevoke(cfg.id, rec.token);
    setBusy(false);
    if (r.error) setMsg("The link is still on. Check your connection and try again."); else { setRec(null); setMsg("Link turned off. Anyone who opens it now sees that it ended."); }
  };
  const send = async (copyOnly) => {
    const r = await planShareLinkSend(url, title, copyOnly);
    if (r.ok) setMsg(r.mode === "copy" ? "Link copied." : "");
    else if (r.reason !== "cancelled") setMsg("Couldn't copy. Press and hold the link to copy it.");
  };
  const pill = (primary) => ({
    flex: 1, minHeight: 48, borderRadius: 999, cursor: busy ? "default" : "pointer",
    border: primary ? "none" : "1px solid var(--line-2)",
    background: primary ? "var(--ink)" : "transparent", color: primary ? "var(--paper)" : "var(--ink)",
    font: "600 15px/20px var(--f-ui)",
  });
  const fmtDay = ms => new Date(ms).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", ...(tz ? { timeZone: tz } : {}) });
  const byDay = [];
  for (const r of d.rows) {
    const g = byDay[byDay.length - 1];
    if (g && g.night.midnightUtc === r.night.midnightUtc) g.rows.push(r); else byDay.push({ day: r.act.day, night: r.night, rows: [r] });
  }
  // The header reads the SAME resolved night as the payload's instants
  // (artistDayDate via planShareDraft), never the base W1 dayDates.
  const dayLabel = (n, m) => {
    if (!m) return `Day ${n}`;
    const date = Number.isFinite(m.y) ? new Date(Date.UTC(m.y, m.m, m.d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "";
    return date ? `${m.name} · ${date}` : m.name;
  };
  const label = { fontSize: 13, color: "var(--text-2)", lineHeight: "18px" };
  const ERR = {
    ended: `Sharing for ${cfg.shortName || cfg.name} has closed. Links last until a week after the festival.`,
    name: "That name can't go on a link. Use letters and numbers, up to 60 characters.",
    no_edition_end: "This festival has no confirmed end date yet, so a link can't set when it ends.",
    unavailable: "The link preview didn't load. Close and try again.",
    invalid: "Something in this plan can't go on a link yet.",
  };
  const canCreate = !d.error && d.rows.length > 0;
  const footer = (
    <div>
      {rec ? (
        <div data-plan-share-live>
          <div style={{ ...label, color: "var(--ink)" }}>Your link is on · {rec.sets} {rec.sets === 1 ? "set" : "sets"}</div>
          <div data-plan-share-url className="duo-data-s" style={{ ...label, margin: "4px 0 10px", overflowWrap: "anywhere", userSelect: "all", WebkitUserSelect: "all" }}>{url}</div>
          <div style={{ display: "flex", gap: 8 }}>
            <button data-plan-share-send onClick={() => send(false)} disabled={busy} style={pill(true)}>Share link</button>
            <button data-plan-share-copy onClick={() => send(true)} disabled={busy} style={pill(false)}>Copy</button>
          </div>
          <button data-plan-share-off onClick={turnOff} disabled={busy} style={{ ...pill(false), width: "100%", marginTop: 8, border: "none", color: "var(--text-2)" }}>
            {busy ? "Turning off…" : "Turn off link"}
          </button>
        </div>
      ) : (
        <button data-plan-share-create onClick={create} disabled={busy || !canCreate} aria-disabled={busy || !canCreate} style={{
          ...pill(canCreate), width: "100%", ...(canCreate ? {} : { color: "var(--text-2)", cursor: "not-allowed" }),
        }}>{busy ? "Creating link…" : "Create link"}</button>
      )}
      {msg && <div role="status" data-plan-share-msg style={{ ...label, textAlign: "center", marginTop: 8, color: "var(--ink)" }}>{msg}</div>}
    </div>
  );
  return (
    <FieldSheet title="Share your plan as a link" eyebrow={rec ? "Link on" : "Preview"} footer={footer} onClose={onClose}>
      <div data-plan-share-sheet style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <p style={{ ...label, margin: 0, color: "var(--ink)", fontSize: 15, lineHeight: "21px" }}>
          Anyone with the link will see exactly this. Nothing else leaves your phone.
        </p>
        {d.error ? (
          <div role="alert" data-plan-share-error={d.error} style={{ ...label, color: "var(--ink)" }}>{ERR[d.error] || ERR.invalid}</div>
        ) : (
          <>
            <div style={{ border: "1px solid var(--line)", borderRadius: 14, padding: "12px 14px" }}>
              <div style={{ font: "700 17px/22px var(--f-ui)", color: "var(--ink)", overflowWrap: "anywhere" }}>
                {nameOn && name.trim() ? `${name.trim()}'s ` : ""}{cfg.shortName || cfg.name} plan
              </div>
              <div style={{ ...label, marginTop: 2 }}>{d.rows.length} {d.rows.length === 1 ? "set" : "sets"}</div>
              {byDay.map(g => (
                <div key={g.night.midnightUtc} style={{ marginTop: 12 }}>
                  <div data-plan-share-day className="duo-label duo-ink3" style={{ marginBottom: 4 }}>{dayLabel(g.day, g.night)}</div>
                  {g.rows.map(r => (
                    <div key={r.set.id} data-plan-share-set={r.set.id} style={{ display: "flex", gap: 10, padding: "6px 0", borderTop: "1px solid var(--line)" }}>
                      <div className="duo-data-s" aria-label={`${fmt12(r.act.start)} to ${fmt12(r.act.end)}`} style={{ width: 96, flexShrink: 0, fontSize: 13, lineHeight: "18px", color: "var(--text-2)" }}>
                        <div data-plan-share-start>{fmt12(r.act.start)}</div>
                        <div data-plan-share-end>– {fmt12(r.act.end)}</div>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", overflowWrap: "anywhere" }}>{r.set.artist}</div>
                        <div style={{ ...label, overflowWrap: "anywhere" }}>{r.stageName}</div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
              {!d.rows.length && <div style={{ ...label, marginTop: 10 }}>No sets with confirmed times yet.</div>}
            </div>
            {d.left > 0 && (
              <div data-plan-share-left={d.left} style={label}>
                {d.left} {d.left === 1 ? "set doesn't" : "sets don't"} have confirmed times yet, so {d.left === 1 ? "it stays" : "they stay"} off the link.
              </div>
            )}
            <div style={label} data-plan-share-ends>The link stops working {fmtDay(Date.parse(d.payload.expiresAt))}, a week after the festival. You can turn it off sooner.</div>
          </>
        )}
        {rec && (
          <div style={label} data-plan-share-snapshot>The link shows your plan as it was when you made it. To update it, turn it off and make a new one.</div>
        )}
        <label style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, cursor: "pointer" }}>
          <input type="checkbox" checked={nameOn} onChange={e => setNameOn(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }}/>
          <span style={{ fontSize: 15, color: "var(--ink)" }}>Show a name on the link</span>
        </label>
        {nameOn && (
          <input type="text" value={name} maxLength={60} onChange={e => setName(e.target.value)}
            placeholder="Name to show" aria-label="Name to show on the link" autoComplete="off" style={{
              minHeight: 44, padding: "0 12px", borderRadius: 10, border: "1px solid var(--line-2)",
              background: "var(--s1)", color: "var(--ink)", font: "400 16px/20px var(--f-ui)",
            }}/>
        )}
        <div style={label}>Never on the link: where you are, your notes, photos, account or crew.</div>
      </div>
    </FieldSheet>
  );
}

function ShareLineupButton({ state, weekend }) {
  const untimed = shortlistMode();
  const [open, _setOpen] = React.useState(false);
  // Shortlist mode anchors its portaled menu to the button's rect (below).
  const btnRef = React.useRef(null);
  const [anchor, setAnchor] = React.useState(null);
  const setOpen = (v) => _setOpen(o => {
    const next = typeof v === "function" ? v(o) : v;
    if (next && btnRef.current) { const r = btnRef.current.getBoundingClientRect(); setAnchor({ top: r.bottom + 6, left: r.left, right: window.innerWidth - r.right }); }
    return next;
  });
  useEscapeToClose(() => _setOpen(false), open);
  const [linkOpen, setLinkOpen] = React.useState(false);
  const [cardOpen, setCardOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [done, setDone] = React.useState(null); // 'image' | 'cal' | 'pdf' | 'txt' | null

  const wrap = (key, fn) => async () => {
    if (busy) return;
    setOpen(false); setBusy(true);
    const r = await fn({ ...state, saved: savedInLineup(state.saved) });
    setBusy(false);
    if (r?.ok) { setDone(r.mode === "copy" ? "txt" : key); setTimeout(() => setDone(null), 1800); }
    else if (r?.reason === "popup_blocked") {
      alert("Popup blocked — allow popups for plursky.com and try again.");
    }
  };

  return (
    <div style={{ position: "relative" }}>
      {/* Field Mode: a quiet 44pt text action; the result reads in words. */}
      <button ref={btnRef} data-share-lineup onClick={() => setOpen(o => !o)} disabled={busy} aria-haspopup="menu" aria-expanded={open} style={{
        display: "flex", alignItems: "center", gap: 6,
        minHeight: 44, padding: "0 4px", borderRadius: 14,
        background: "transparent", border: "none",
        color: done ? "var(--signal-ink)" : "var(--text-2)",
        fontSize: 15, lineHeight: "20px", fontWeight: 500,
        cursor: busy ? "wait" : "pointer",
        opacity: busy ? 0.65 : 1,
      }}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 4 V14"/><path d="M7 9 L12 4 L17 9"/><path d="M5 14 V20 H19 V14"/>
        </svg>
        {done === "image" ? "Saved"
          : done === "cal" ? "Added"
          : done === "pdf" ? "Printed"
          : done === "txt" ? "Copied"
          : done === "shared" ? "Shared"
          : busy ? "…" : "Share"}
      </button>

      {open && (() => {
        const menu = (
          <>
            <div onClick={() => setOpen(false)} style={{
              position: "fixed", inset: 0, zIndex: 60, background: "transparent",
            }}/>
            <div style={untimed ? {
              // Shortlist: portaled to <body> and FIXED to the button's rect.
              // Inside the folding lineup header (overflow hidden, its own
              // stacking context) an absolute menu was clipped and the list
              // rows painted over it. Share is the row's first action here,
              // so the menu opens rightward from its left edge.
              position: "fixed", top: anchor ? anchor.top : 0, left: Math.max(8, anchor ? anchor.left : 8), zIndex: 61,
              background: "var(--paper-2)", border: "1px solid var(--line-2)",
              borderRadius: 14, padding: 5, minWidth: 200,
              boxShadow: "var(--shadow-pop)",
            } : {
              position: "absolute", right: 0, top: "calc(100% + 6px)", zIndex: 61,
              background: "var(--paper-2)", border: "1px solid var(--line-2)",
              borderRadius: 14, padding: 5, minWidth: 200,
              boxShadow: "var(--shadow-pop)",
            }}>
              {untimed ? (
                <>
                  <ShareMenuItem icon="txt" label="Share shortlist" sub="Text · set times not announced" onClick={wrap("shared", (s) => shareShortlistText(s, weekend))} />
                  <ShareMenuItem icon="cal" label="Add to calendar" sub="Opens when set times are announced" disabled />
                  <ShareMenuItem icon="prn" label="Print schedule"  sub="Opens when set times are announced" disabled />
                </>
              ) : (
                <>
                  <ShareMenuItem icon="img"  label="Image for stories" sub="1080×1920 PNG" onClick={typeof SetTimesCardSheet === "function" ? () => { setOpen(false); setCardOpen(true); } : wrap("image", shareLineupImage)} />
                  <ShareMenuItem icon="cal"  label="Add to calendar"   sub=".ics with 15-min reminders" onClick={wrap("cal", exportLineupICS)} />
                  <ShareMenuItem icon="prn"  label="Print schedule"    sub="Save as PDF from print dialog" onClick={wrap("pdf", async (s) => printLineupPDF(s))} />
                  <ShareMenuItem icon="txt"  label="Copy as text"      sub="Paste anywhere" onClick={wrap("txt", copyScheduleText)} />
                </>
              )}
              {PLAN_SHARE_LINK_ON && (
                <ShareMenuItem icon="lnk" label="Share as a link" sub="A page anyone with the link can open" onClick={() => { setOpen(false); setLinkOpen(true); }} />
              )}
            </div>
          </>
        );
        return untimed ? ReactDOM.createPortal(menu, document.body /* portal: viewport-anchored */) : menu;
      })()}
      {/* Portaled like the menu above: inside this screen the sheet's footer
          (CREATE LINK) sat under the tab bar. */}
      {cardOpen && typeof SetTimesCardSheet === "function" && ReactDOM.createPortal(
        <SetTimesCardSheet saved={state.saved} onClose={() => setCardOpen(false)}
          onDone={(k) => { setCardOpen(false); setDone(k); setTimeout(() => setDone(null), 1800); }} />,
        sheetHost())}
      {PLAN_SHARE_LINK_ON && linkOpen && ReactDOM.createPortal(
        <PlanShareLinkSheet saved={savedInLineup(state.saved)} onClose={() => setLinkOpen(false)} />,
        sheetHost())}
    </div>
  );
}

function ShareMenuItem({ icon, label, sub, onClick, disabled }) {
  const ico =
    icon === "img" ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3 17 L9 12 L14 16 L17 13 L21 17"/></svg> :
    icon === "cal" ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 9 H21"/><path d="M8 3 V7"/><path d="M16 3 V7"/></svg> :
    icon === "lnk" ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 14 a4 4 0 0 0 5.66 0 l3-3 a4 4 0 0 0 -5.66 -5.66 l-1 1"/><path d="M14 10 a4 4 0 0 0 -5.66 0 l-3 3 a4 4 0 0 0 5.66 5.66 l1 -1"/></svg> :
    icon === "txt" ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8 H16"/><path d="M8 12 H16"/><path d="M8 16 H12"/></svg> :
                     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9 V3 H18 V9"/><rect x="3" y="9" width="18" height="9" rx="1"/><rect x="6" y="14" width="12" height="6"/></svg>;
  return (
    <button onClick={disabled ? undefined : onClick} disabled={!!disabled} aria-disabled={disabled || undefined} style={{
      display: "flex", alignItems: "center", gap: 10, width: "100%",
      padding: "9px 10px", borderRadius: 8, opacity: disabled ? 0.55 : 1,
      background: "transparent", border: "none", cursor: disabled ? "default" : "pointer",
      textAlign: "left", color: "var(--ink)",
      fontFamily: "inherit", transition: "background .15s",
    }}
    onMouseEnter={(e) => e.currentTarget.style.background = "var(--paper-2)"}
    onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}>
      <span style={{ color: "var(--ember-ink)", display: "flex" }}>{ico}</span>
      <span style={{ flex: 1 }}>
        <span style={{ display: "block", fontSize: 13, fontWeight: 500 }}>{label}</span>
        <span className="mono" style={{ display: "block", fontSize: 9, letterSpacing: 1.1, color: "var(--muted)", marginTop: 1, textTransform: "uppercase" }}>{sub}</span>
      </span>
    </button>
  );
}

function toggleSave(state, setState, id) {
  const has = state.saved.includes(id);
  const next = has ? state.saved.filter(x => x !== id) : [...state.saved, id];
  const a = ARTISTS.find(x => x.id === id);
  const hasConflict = !has && a && next.some(sid => {
    if (sid === id) return false;
    const b = ARTISTS.find(x => x.id === sid);
    return b && b.day === a.day && setsClash(a, b, undefined, next);
  });
  if (hasConflict) {
    try { navigator.vibrate([50, 30, 50]); } catch {}
    try { window.plurskyHaptic?.("HEAVY"); } catch {}
  } else {
    try { navigator.vibrate([has ? 15 : 30]); } catch {}
    try { window.plurskyHaptic?.(has ? "LIGHT" : "MEDIUM"); } catch {}
  }
  setState(s => ({ ...s, saved: has ? s.saved.filter(x => x !== id) : [...new Set([...s.saved, id])] }));
  try {
    const label = a?.name ? a.name.toUpperCase() : "SET";
    const liveNext = savedInLineup(next).length;
    const isFirstSave = !has && savedInLineup(state.saved).length === 0;
    const isMilestone = !has && [5, 10, 15, 20].includes(liveNext);
    // Before set times exist a save is an ARTIST on a shortlist, not a set.
    const unit = shortlistMode() ? "ARTIST" : "SET";
    const msg = has ? `REMOVED · ${label}`
      : isFirstSave ? `✦ FIRST ${unit} SAVED · ${label} · LET'S GO`
      : isMilestone ? `✦ ${liveNext} ${unit}S · ${label} · LINEUP GROWING`
      : hasConflict ? `SAVED · ${label} · ⚠ CLASH`
      : `SAVED · ${liveNext} ${unit}S`;
    // 3s UNDO toast: takes back this one change, and leaves anything that
    // arrived meanwhile (a merge from another device) in place.
    const undo = () => {
      setState(s => ({ ...s, saved: has ? [...new Set([...s.saved, id])] : s.saved.filter(x => x !== id) }));
      try { window.plurskyHaptic?.("LIGHT"); } catch {}
      window.plurskyToast?.(has ? `RE-SAVED · ${label}` : `REMOVED · ${label}`);
    };
    window.plurskyToast?.(msg, { actionLabel: "UNDO", onAction: undo, duration: 3000 });
    if ((isFirstSave || isMilestone) && !has) {
      window._plurskyCelebrate?.();
    }
    // The 10th saved set is real engagement: ask for a rating after the toast
    // has had its moment. _maybeAskForRating (spotify.jsx) owns the throttle.
    if (!has && !hasConflict && liveNext === 10 && typeof _maybeAskForRating === "function") {
      _maybeAskForRating("tenth-save", 3500);
    }
  } catch {}
}

// ── Share lineup image ──
// The story image of every saved day, as the set-times card (poster.jsx)
// draws it. The menu opens the card's preview sheet; this is the direct path.
async function shareLineupImage(state) {
  return shareSetTimesCard(state.saved, null, "share");
}

Object.assign(window, { LineupScreen, NightWizard, toggleSave, toNightMin, overlaps, shareLineupImage, ShareLineupButton });
