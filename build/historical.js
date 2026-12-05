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
function _histUnofficialTag(u) {
  return u.kind === "festival_site" ? `from ${u.name}` : `unofficial, from ${u.name}`;
}
function pastEditionLine(e) {
  var what = e.completeness === "lineup_only" ? `${e.counts.artists} artists · ${e.unofficialSource ? _histUnofficialTag(e.unofficialSource) : "set times not verified"}` : `${e.counts.sets} sets · ${e.counts.stages} stages${e.completeness === "selected_stages" ? " · selected stages" : ""}${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}`;
  return `${_histDateRange(e.days)} · ${what}`;
}
function PastEditionsSection({
  festivalId
}) {
  var {
    editions
  } = usePastEditions(festivalId);
  var before = +(/-(\d{4})$/.exec(festivalId || "") || [])[1] || null;
  if (!editions.length) return null;
  return React.createElement("section", {
    "aria-labelledby": "past-editions-h",
    style: {
      padding: "0 20px"
    }
  }, React.createElement("h2", {
    id: "past-editions-h",
    className: "duo-sect",
    style: {
      marginBottom: 4
    }
  }, "Past editions"), editions.map(e => React.createElement("button", {
    key: e.id,
    onClick: () => openPastEdition(e.id, before),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 12,
      minHeight: 64,
      padding: "10px 0",
      background: "transparent",
      border: "none",
      borderBottom: "1px solid var(--line)",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      cursor: "pointer"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    style: {
      fontSize: 17,
      lineHeight: "22px",
      fontWeight: 600
    }
  }, "Look back: ", e.year), React.createElement("div", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)",
      fontVariantNumeric: "tabular-nums"
    }
  }, pastEditionLine(e))), React.createElement("svg", {
    "aria-hidden": "true",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--text-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M9 6 L15 12 L9 18"
  })))));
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
function _HistLibrary({
  state,
  setState
}) {
  var [res, retry] = useHistorical("index.json");
  var editions = res.status === "ready" ? _histListedEditions(res.data) : [];
  var years = [...new Set(editions.map(e => e.year))].sort((a, b) => b - a);
  var photoYears = React.useMemo(() => [..._histMomentEditionIds()], []);
  var listed = new Set(editions.map(e => e.id));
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
  var photoOnly = (cal && cal.editions || []).filter(e => photoYears.includes(e.id) && !listed.has(e.id)).sort((a, b) => b.year - a.year || a.festivalName.localeCompare(b.festivalName));
  return React.createElement(Screen, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    sub: "Past schedules · every source named",
    onBack: () => _histBack(state, setState)
  }), React.createElement(ScrollBody, {
    style: {
      padding: "8px 20px 94px"
    }
  }, React.createElement("p", {
    style: {
      margin: "0 0 8px",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)",
      maxWidth: "60ch"
    }
  }, "Every lineup and set time as each festival printed it. Where we have no official lineup, a year may come from a fan-made timetable or an article, and says so. Read-only; nothing here changes your plan."), res.status !== "ready" && React.createElement(_HistStatus, {
    res: res,
    retry: retry,
    what: "past festivals"
  }), photoOnly.length > 0 && React.createElement("section", {
    "data-photo-only-years": true,
    style: {
      marginTop: 16
    }
  }, React.createElement("h2", {
    className: "duo-sect",
    style: {
      margin: "0 0 4px"
    }
  }, "Your photos from other years"), photoOnly.map(e => React.createElement("button", {
    key: e.id,
    onClick: () => setState(s => ({
      ...s,
      pastEdition: e.id
    })),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 12,
      minHeight: 64,
      padding: "10px 0",
      background: "transparent",
      border: "none",
      borderBottom: "1px solid var(--line)",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      cursor: "pointer"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, e.name), React.createElement("div", {
    style: {
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, _histDateRange(e.days), " · lineup not added yet")), React.createElement("svg", {
    "aria-hidden": "true",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--text-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M9 6 L15 12 L9 18"
  }))))), years.map(y => React.createElement("section", {
    key: y,
    style: {
      marginTop: 16
    }
  }, React.createElement("h2", {
    className: "duo-sect",
    style: {
      margin: "0 0 4px"
    }
  }, y), editions.filter(e => e.year === y).map(e => React.createElement("button", {
    key: e.id,
    onClick: () => setState(s => ({
      ...s,
      pastEdition: e.id
    })),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      gap: 12,
      minHeight: 72,
      padding: "10px 0",
      background: "transparent",
      border: "none",
      borderBottom: "1px solid var(--line)",
      color: "var(--ink)",
      textAlign: "left",
      fontFamily: "inherit",
      cursor: "pointer"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, e.festivalName), React.createElement("div", {
    style: {
      font: "400 13px/1.385 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, _histDateRange(e.days)), React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginTop: 3
    }
  }, e.completeness === "lineup_only" ? `${e.counts.artists} artists · lineup only${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}` : `${e.days.length} days · ${e.counts.stages} stages · ${e.counts.sets} sets${e.completeness === "selected_stages" ? " · selected stages" : ""}${e.unofficialSource ? ` · ${_histUnofficialTag(e.unofficialSource)}` : ""}`)), React.createElement("svg", {
    "aria-hidden": "true",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--text-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M9 6 L15 12 L9 18"
  }))))))));
}
var _HIST_METHOD = {
  structured_html: "Read from the festival's official set-times pages",
  official_lineup_html: "Read from the festival's official lineup page (its set times were never archived)",
  official_image_transcription: "Transcribed from the festival's official schedule graphics, checked block by block",
  official_sources: "From the festival's official set-times pages and schedule graphics, checked row by row"
};
var _HIST_UNOFFICIAL = {
  fan_timetable: n => `a fan-made timetable on ${n}`,
  press: n => `an article on ${n}`,
  wikipedia: () => "Wikipedia",
  social: n => `a post on ${n}`,
  poster: n => `a lineup poster found on ${n}`,
  festival_site: n => `the festival's own timetable on ${n}`
};
function _histLiveRead(p) {
  var at = p?.extractionMethod === "live_dataset" ? p.sources?.scheduleSource?.observedAt || "" : "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(at)) return _histDate(at, {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  if (/^\d{4}-\d{2}$/.test(at)) return _histDate(`${at}-15`, {
    month: "short",
    year: "numeric"
  });
  return "";
}
function _HistProvenance({
  edition,
  onClose
}) {
  var p = edition.provenance || {};
  var stamp = ts => ts && /^\d{8}/.test(ts) ? _histDate(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }) : "";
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
    var read = _histLiveRead(p);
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
    }, "This is the ", edition.year, " schedule Plursky showed while the festival was on, kept here now that it's over. ", s.official ? "It was read from the festival's own schedule." : `It was read from ${site || "another site"}, not the festival's own pages.`, " Artist and stage names appear as that schedule printed them. Non-music activities are left out.", n ? ` ${n} ${n === 1 ? "set" : "sets"} with no confirmed time ${n === 1 ? "is" : "are"} left out.` : ""), React.createElement("div", null, React.createElement("div", {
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
    }, site) : React.createElement("div", null, site), read && React.createElement("div", {
      style: {
        fontSize: 13,
        color: "var(--text-2)"
      }
    }, "read ", read))));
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
    }, _s.kind === "festival_site" ? `From ${from}, read in ${(_s.fetchedAt || "").slice(0, 4) || "a later year"} rather than archived at the time.` : `Unofficial: set times from ${from}, not the festival's own pages. Plursky has no official ${edition.year} schedule, so this one is used instead.`, " Artist names, stages and times appear as the source printed them, and non-music activities are left out.") : React.createElement("p", {
      "data-unofficial-source": true,
      style: {
        margin: 0,
        color: "var(--text-2)"
      }
    }, "Unofficial: from ", from, ", not the festival's own pages. Plursky has no official ", edition.year, " lineup, so this one is used instead.", _s.scope === "partial" ? " It names only part of the lineup." : "", edition.undated ? " It prints no days, so acts are not split by day." : "", " Artist names appear as the source printed them. Set times are not shown, and non-music activities are left out."), (p.cancelledDays || []).map(c => React.createElement("p", {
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
    }, [_site, _s.published && `published ${day(_s.published)}`, _s.fetchedAt && `read ${day(_s.fetchedAt)}`].filter(Boolean).join(" · ")))));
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
    }, c.page === "lineup" ? "Lineup page" : "Set-times page", " · ", stamp(c.captureTimestamp)), c.imageArchivedUrl && React.createElement("div", null, React.createElement("a", {
      href: c.imageArchivedUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Schedule graphic · ", stamp(c.imageCapture))), c.pageArchivedUrl && React.createElement("div", null, React.createElement("a", {
      href: c.pageArchivedUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Schedule page · ", stamp(c.pageCapture))), c.kind === "graphic" && React.createElement("div", null, React.createElement("a", {
      href: c.foundAt,
      target: "_blank",
      rel: "noopener noreferrer",
      style: link
    }, "Official graphic", nth, " · ", c.rehostedBy, " · ", c.published ? stamp(c.published.replace(/-/g, "")) : "no printed date")), c.stagesAs && React.createElement("div", {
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
  if (idx.status !== "ready") return React.createElement(Screen, null, React.createElement(_HistHeader, {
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
  if (cal.status !== "ready") return React.createElement(Screen, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    onBack: back
  }), React.createElement(_HistStatus, {
    res: cal,
    retry: retry,
    what: "past festivals"
  }));
  if (!entry) return React.createElement(Screen, null, React.createElement(_HistHeader, {
    title: "Past festivals",
    onBack: back
  }), React.createElement("p", {
    style: {
      margin: "24px 20px",
      color: "var(--text-2)"
    }
  }, "That edition isn't in the library."));
  var hasPhotos = _histMomentEditionIds().has(entry.id);
  return React.createElement(Screen, null, React.createElement(_HistHeader, {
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
  return {
    n,
    years
  };
}
function _histAlsoLine(years, year) {
  var other = (years || []).filter(y => y !== year);
  if (!other.length) return null;
  if (other.length <= 4) return `Also here ${[...other].sort((a, b) => a - b).join(" · ")}`;
  return `Also here ${other.length} other years · ${Math.min(...other)}–${Math.max(...other)}`;
}
function _histBill(edition, hist) {
  if (!edition || !hist) return null;
  var ranked = edition.artists.filter(a => _histKeys(a).length === 1).map(a => {
    var r = _histReach(hist, a);
    return {
      a,
      n: r.n,
      here: (r.years || []).length
    };
  }).filter(x => x.n > 0).sort((x, y) => y.n - x.n || y.here - x.here || x.a.name.localeCompare(y.a.name));
  if (!ranked.length) return null;
  var top = ranked.slice(0, 21);
  var most = ranked.reduce((m, x) => x.here > (m ? m.here : 0) ? x : m, null);
  return {
    xl: top.slice(0, 3),
    l: top.slice(3, 9),
    m: top.slice(9, 21),
    more: edition.artists.length - top.length,
    most
  };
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
  var bill = _histBill(edition, hist);
  var name = a => a.name;
  var barcode = typeof npBarcode === "function" ? npBarcode(meta.id) : undefined;
  return React.createElement("div", {
    className: "np-poster hist-cover",
    "data-edition-cover": meta.id
  }, React.createElement("div", {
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
  }, range)), React.createElement("dl", {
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
  }, "Sized by how many of the ", archiveSize.toLocaleString("en-US"), " festival years in Plursky list each act."), bill.most && bill.most.here >= 3 && years.length >= 3 && React.createElement("p", {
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
  var lineupOnly = meta.completeness === "lineup_only";
  var lineupDays = lineupOnly && !!e && e.artists.some(a => (a.appearances || []).some(x => x.day));
  var checked = React.useMemo(() => {
    var ts = (e?.provenance?.captures || []).map(c => c.captureTimestamp || c.pageCapture || c.imageCapture || (c.published || c.fetchedAt)?.replace(/-/g, "")).filter(t => /^\d{8}/.test(t || "")).sort().pop();
    if (ts) return _histDate(`${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`, {
      month: "short",
      day: "numeric",
      year: "numeric"
    });
    return _histLiveRead(e?.provenance);
  }, [e]);
  var frozen = meta.unofficialSource ? `${meta.year} ${lineupOnly ? "lineup" : "schedule"} · ${_histUnofficialTag(meta.unofficialSource)}` : meta.liveSource ? `${meta.year} schedule · ${meta.liveSource.official ? "from the festival's own schedule" : `from ${meta.liveSource.site}, not the festival's own`}` : `Official ${meta.year} ${lineupOnly ? "lineup" : "schedule"}${meta.completeness === "selected_stages" ? ", selected stages" : ""} · archived`;
  var view = React.useMemo(() => {
    if (!e) return null;
    var artist = Object.fromEntries(e.artists.map(a => [a.id, a]));
    var stage = Object.fromEntries(e.stages.map(s => [s.id, s]));
    var byTime = (a, b) => a.start == null || b.start == null ? 0 : _histMinutes(a.start, e.rolloverHour) - _histMinutes(b.start, e.rolloverHour);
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
  var query = _histFold(q.trim());
  var time = s => s.start == null ? "Time not confirmed" : s.end ? `${fmt12(s.start)} – ${fmt12(s.end)}` : fmt12(s.start);
  var notes = (e?.notes || []).filter(n => !n.days || query || n.days.includes(day));
  var missing = e?.coverage?.missing || [];
  if (missing.length) notes.unshift({
    asOf: e.coverage.asOf,
    text: `Not every stage is here yet. The official schedule also listed ${_histMissingList(missing)}, whose set times are not in this edition.`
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
  }, n.text, " ", React.createElement("span", {
    style: {
      color: "var(--text-3)"
    }
  }, "(noted ", _histDate(n.asOf, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }), ")"))));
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
  }, sub), also(view.artist[s.artistId])));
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
    var note = e.provenance?.unofficial ? `Unofficial lineup, from ${meta.unofficialSource?.name || "a source that is not the festival"}: Plursky has no official ${meta.year} lineup.${e.provenance.source?.scope === "partial" ? " It names only part of the lineup." : ""} Set times are not shown.` : `Set times not verified for this edition: no official set times survive${printedDays ? `. Days${e.stages.length ? " and stages" : ""} are as the official lineup printed them.` : ", so only the lineup is shown."}`;
    var list;
    if (query || day === "all" || !printedDays) {
      var hits = e.artists.filter(a => !query || _histFold(a.name).includes(query)).sort(byName);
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
    var _hits = e.sets.filter(s => _histFold(s.billing || view.artist[s.artistId]?.name).includes(query));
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
  return React.createElement(Screen, null, React.createElement("div", {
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
  }, "Past edition"), " · ", _histDateRange(meta.days), checked && React.createElement(React.Fragment, null, " · ", e?.provenance?.unofficial || e?.provenance?.extractionMethod === "live_dataset" ? "source read" : e?.provenance?.extractionMethod === "official_sources" ? "latest source" : "source archived", " ", checked)), React.createElement(_HistYourPhotos, {
    editionId: meta.id,
    artistName: id => view?.artist[id]?.name || null
  })), React.createElement("div", {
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
  }) : React.createElement(React.Fragment, null, noteBlock, body)))), about && e && React.createElement(_HistProvenance, {
    edition: e,
    onClose: () => setAbout(false)
  })));
}