function spotifyTokenValid() {
  var token = localStorage.getItem("spotify_token");
  var expires = localStorage.getItem("spotify_expires");
  if (token && expires && Date.now() < parseInt(expires)) return true;
  return !!localStorage.getItem("spotify_refresh_token");
}
var ONBOARD_VERSION = "v1";
function VfxParticleField({
  count = 14,
  scale = 1
}) {
  var colors = (typeof STAGES !== "undefined" ? STAGES : []).slice(0, 5).map(s => s.color);
  if (!colors.length) return null;
  return React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      overflow: "hidden",
      pointerEvents: "none"
    }
  }, Array.from({
    length: count
  }, (_, i) => {
    var c = colors[i % colors.length];
    var size = (i % 3 === 2 ? 10 + i % 3 * 6 : 3 + i % 3 * 2) * scale;
    return React.createElement("div", {
      key: i,
      style: {
        position: "absolute",
        left: `${(i * 37 + 13) % 100}%`,
        bottom: i % 3 === 0 ? 0 : undefined,
        top: i % 3 !== 0 ? `${(i * 53 + 7) % 100}%` : undefined,
        width: size,
        height: size,
        borderRadius: "50%",
        background: c,
        filter: i % 3 === 2 ? "blur(6px)" : "none",
        opacity: 0,
        animation: `${i % 3 === 0 ? "vfx-rise" : i % 3 === 2 ? "vfx-drift" : "vfx-fall"} ${3 + i % 4}s ease-in-out ${i * 0.4 % 4}s infinite`
      }
    });
  }));
}
function _onbHeadliners(n, keep = () => true) {
  var lineup = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
  var face = a => typeof getPermanentArtistImage === "function" && getPermanentArtistImage(a.name) ? 1 : 0;
  var seen = new Set();
  return lineup.filter(keep).sort((a, b) => (a.day == null) - (b.day == null) || face(b) - face(a) || (b.tier || 0) - (a.tier || 0) || a.day - b.day || toNightMin(a.start) - toNightMin(b.start)).filter(a => {
    var k = String(a.name || "").toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).slice(0, n);
}
function OnbSchedulePreview() {
  var rows = _onbHeadliners(4, a => a.day != null).sort((a, b) => a.day - b.day || toNightMin(a.start) - toNightMin(b.start)).slice(0, 3);
  return React.createElement("div", {
    className: "duo-card",
    style: {
      padding: "6px 12px"
    }
  }, rows.map((a, i) => {
    var st = STAGES.find(s => s.id === a.stage);
    var on = i === 0;
    return React.createElement("div", {
      key: a.id,
      className: `duo-lrow${on ? " plan" : ""}`,
      style: {
        margin: "2px -4px",
        paddingLeft: 8
      }
    }, React.createElement("div", {
      className: `duo-data${on ? "" : " duo-ink2"}`,
      style: {
        width: 72,
        flexShrink: 0,
        whiteSpace: "nowrap",
        fontSize: 13
      }
    }, fmt12(a.start)), React.createElement(DuoAvatar, {
      name: a.name,
      size: 42,
      ring: on ? "on" : ""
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
    }, a.name), React.createElement("div", {
      style: {
        font: "400 13px/1.385 var(--f-ui)",
        color: "var(--ink-2)"
      }
    }, FESTIVAL_CONFIG.dayDates?.[a.day]?.name || "", st ? ` · ${st.name}` : "")), React.createElement("span", {
      className: "duo-add",
      "aria-hidden": "true",
      ...(on ? {
        "aria-pressed": "true"
      } : {}),
      style: {
        color: on ? "var(--on-acc)" : "var(--ink-2)"
      }
    }, React.createElement("span", {
      style: on ? {
        background: "var(--acc)",
        boxShadow: "0 6px 16px -8px var(--acc-55)"
      } : undefined
    }, React.createElement("svg", {
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.4",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, on ? React.createElement("path", {
      d: "M5 12.5 L10 17.5 L19 7"
    }) : React.createElement("path", {
      d: "M12 5 V19 M5 12 H19"
    })))));
  }), React.createElement(PhotoCreditLink, {
    style: {
      padding: 0
    }
  }));
}
function OnbCardPreview({
  artists,
  count = 1
}) {
  var [cards, setCards] = React.useState({});
  React.useEffect(() => {
    var live = true;
    var made = [];
    (async () => {
      var _loop = async function (i) {
          var c = null;
          try {
            c = typeof _renderHeroPreview === "function" ? await _renderHeroPreview(a) : typeof _renderHeroCard === "function" ? await _renderHeroCard(a) : null;
          } catch {}
          if (!live || !c) return 0;
          var blob = await new Promise(r => c.toBlob(r, "image/png"));
          if (!live || !blob) return 0;
          var u = URL.createObjectURL(blob);
          made.push(u);
          setCards(prev => ({
            ...prev,
            [i]: {
              url: u
            }
          }));
        },
        _ret;
      for (var [i, a] of artists.slice(0, count).entries()) {
        _ret = await _loop(i);
        if (_ret === 0) continue;
      }
    })();
    return () => {
      live = false;
      made.forEach(u => {
        try {
          URL.revokeObjectURL(u);
        } catch {}
      });
    };
  }, []);
  return React.createElement("div", null, React.createElement("div", {
    className: count === 1 ? "onb-card" : "onb-fan"
  }, artists.slice(0, count).map((a, i) => React.createElement("div", {
    key: a.id
  }, React.createElement("div", {
    style: {
      aspectRatio: "4 / 5",
      borderRadius: 14,
      overflow: "hidden",
      background: "var(--paper-2)"
    }
  }, cards[i] && React.createElement("img", {
    src: cards[i].url,
    alt: `${a.name} set card`,
    style: {
      width: "100%",
      height: "100%",
      display: "block"
    }
  }))))), React.createElement(PhotoCreditLink, null));
}
function OnbEditorialPlan({
  heads
}) {
  var lineup = (typeof activeLineup === "function" ? activeLineup() : ARTISTS) || [];
  var isCrssd = FESTIVAL_CONFIG.id === "crssd-fall-2026";
  var featured = isCrssd && lineup.find(a => a.id === "crssd-chris-lake-b2b-disclosure" && a.day === 2 && a.start === "20:30");
  var other = heads.find(a => a.day != null && a.start);
  var act = featured || other;
  var st = act && STAGES.find(s => s.id === act.stage);
  var day = act && FESTIVAL_CONFIG.dayDates?.[act.day]?.name;
  return React.createElement("div", {
    className: "onb-editorial"
  }, React.createElement("div", {
    className: "onb-editorial-content"
  }, React.createElement("div", {
    className: "onb-editorial-kicker"
  }, "01 / THE PLAN"), React.createElement("h1", null, "Your night.", React.createElement("br", null), "Already", React.createElement("br", null), "taking shape."), React.createElement("p", {
    className: "onb-editorial-sub"
  }, "Find the set. Save it. Know exactly where to be."), act && React.createElement("div", {
    className: "onb-editorial-hero"
  }, React.createElement("div", {
    className: "onb-editorial-art",
    "aria-hidden": "true"
  }, React.createElement("span", null, "LIVE", React.createElement("br", null), "SETS")), React.createElement("div", {
    className: "onb-editorial-detail"
  }, React.createElement("span", {
    className: "onb-editorial-label"
  }, day?.toUpperCase(), st ? ` · ${st.name.toUpperCase()}` : ""), React.createElement("strong", null, act.name), React.createElement("span", {
    className: "onb-editorial-time"
  }, fmt12(act.start), act.end ? `–${fmt12(act.end)}` : "", React.createElement("br", null), FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name), React.createElement("span", {
    className: "onb-editorial-save"
  }, "+ SAVE SET"))), React.createElement(OnbSchedulePreview, null)));
}
var PLURSKY_APP_STORE_URL = "https://apps.apple.com/us/app/plursky-live/id6768888507";
function onbScanAvailable() {
  return !!(window.Capacitor?.isNativePlatform?.() && window.Capacitor?.Plugins?.PhotoScan?.scan);
}
function _onbCount(n, one, many) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}
function _onbFoundLine(sum) {
  return [sum.photos ? _onbCount(sum.photos, "photo", "photos") : null, sum.videos ? _onbCount(sum.videos, "video", "videos") : null].filter(Boolean).join(" and ");
}
function OnbScanArt() {
  return React.createElement("div", {
    "aria-hidden": "true",
    className: "onb-sun"
  }, React.createElement("img", {
    src: "./first-visit-sun.webp",
    alt: "",
    width: "638",
    height: "768",
    decoding: "async",
    fetchpriority: "high"
  }));
}
function OnbScanStep({
  native,
  onFound,
  onNext
}) {
  var [st, setSt] = React.useState(null);
  var stopped = React.useRef(false);
  React.useEffect(() => () => {
    stopped.current = true;
  }, []);
  var run = async () => {
    var PS = window.Capacitor?.Plugins?.PhotoScan;
    if (!PS?.scan || st) return;
    setSt({
      phase: "scanning"
    });
    try {
      var access = await PS.requestAccess();
      if (stopped.current) return;
      var limited = access?.status === "limited";
      if (access?.status !== "authorized" && !limited) {
        window.plurskyToast?.("Photo access is off. You can scan any time from Memories.");
        onNext();
        return;
      }
      var res = await _pastScanFind(PS, (checked, years) => {
        if (stopped.current) throw new Error("skipped");
        setSt({
          phase: "scanning",
          checked,
          years
        });
      });
      if (stopped.current) return;
      var sum = _pastScanSummary(res.found);
      if (!sum.total) {
        onNext();
        return;
      }
      setSt({
        phase: "found",
        result: {
          ...res,
          limited
        },
        sum
      });
    } catch (err) {
      if (stopped.current) return;
      console.warn("[onboarding] past scan failed", err);
      onNext();
    }
  };
  var skip = () => {
    stopped.current = true;
    onNext();
  };
  var found = st?.phase === "found" ? st : null;
  var scanning = st?.phase === "scanning";
  var shown = found ? found.sum.years.slice(0, 5) : [];
  var more = found ? found.sum.years.length - shown.length : 0;
  return React.createElement("div", {
    "data-onb-scan": found ? "found" : scanning ? "scanning" : "ask",
    style: {
      flex: 1,
      minHeight: 0,
      display: "flex",
      flexDirection: "column"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minHeight: 0,
      overflowY: found ? "auto" : "hidden",
      padding: found ? "8px 20px 0" : 0,
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      animation: "fadeIn .2s"
    }
  }, found ? React.createElement("div", {
    className: "duo-card",
    style: {
      padding: "6px 16px"
    }
  }, shown.map((y, i) => React.createElement("div", {
    key: y.id,
    "data-onb-scan-year": y.id,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      minHeight: 52,
      borderTop: i ? "1px solid var(--line)" : "none"
    }
  }, React.createElement("span", {
    className: "duo-headline",
    style: {
      flex: 1,
      minWidth: 0
    }
  }, y.name), React.createElement("span", {
    className: "duo-data-s duo-ink2"
  }, y.count.toLocaleString()))), more > 0 && React.createElement("div", {
    style: {
      minHeight: 44,
      display: "flex",
      alignItems: "center",
      borderTop: "1px solid var(--line)",
      font: "400 15px/1.33 var(--f-ui)",
      color: "var(--ink-2)"
    }
  }, `and ${_onbCount(more, "more festival", "more festivals")}`)) : React.createElement(OnbScanArt, null)), React.createElement("div", {
    style: {
      padding: "24px 20px 16px"
    }
  }, found ? React.createElement(React.Fragment, null, React.createElement("h1", {
    style: {
      margin: 0,
      font: "800 34px/1.15 var(--f-display)",
      letterSpacing: "-0.02em"
    }
  }, found.sum.years.length > 1 ? `You were there ${found.sum.years.length} times.` : "You were there."), React.createElement("p", {
    className: "duo-body duo-ink2",
    style: {
      margin: "10px 0 24px"
    }
  }, `Found ${_onbFoundLine(found.sum)}. Plursky files each one under its festival and set.`), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, React.createElement(FieldButton, {
    "data-onb-scan-add": true,
    onClick: () => onFound(found.result)
  }, "Add them to Memories"), React.createElement(FieldButton, {
    "data-onb-scan-skip": true,
    kind: "secondary",
    onClick: skip
  }, "Not now"))) : React.createElement(React.Fragment, null, React.createElement("h1", {
    style: {
      margin: 0,
      font: "800 34px/1.15 var(--f-display)",
      letterSpacing: "-0.02em"
    }
  }, "Find your festival memories."), React.createElement("p", {
    className: "duo-body duo-ink2",
    style: {
      margin: "10px 0 12px"
    }
  }, native ? "Plursky looks through your photos and videos for every festival you’ve been to since 2010, and sorts them by set." : "The Plursky iPhone app looks through your photos and videos for every festival you’ve been to since 2010, and sorts them by set."), React.createElement("p", {
    role: scanning ? "status" : undefined,
    style: {
      margin: "0 0 24px",
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, scanning ? st.years ? `Checked ${st.checked} of ${st.years} festival years…` : "Looking through your library…" : native ? "Your iPhone will ask once for photo access. Only shots taken at a festival while it was on are added." : "Scanning needs the app. The web keeps your plan and lineup."), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10
    }
  }, native ? React.createElement(FieldButton, {
    "data-onb-scan-start": true,
    onClick: run,
    disabled: scanning
  }, scanning ? "Scanning…" : "Scan my photos and videos") : React.createElement("a", {
    "data-onb-scan-app": true,
    href: PLURSKY_APP_STORE_URL,
    target: "_blank",
    rel: "noopener",
    style: {
      width: "100%",
      minHeight: 52,
      padding: "0 20px",
      boxSizing: "border-box",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "var(--acc)",
      color: "var(--on-acc)",
      borderRadius: "var(--rad-sm)",
      textDecoration: "none",
      boxShadow: "0 10px 28px -12px var(--acc-55)",
      font: "650 17px/1.3 var(--f-ui)",
      letterSpacing: "-0.01em"
    }
  }, "Get the iPhone app"), React.createElement(FieldButton, {
    "data-onb-scan-skip": true,
    kind: "secondary",
    onClick: skip
  }, native ? "Skip for now" : "Continue on the web")))));
}
function OnboardingModal({
  onDone,
  setState,
  state
}) {
  var native = React.useMemo(() => onbScanAvailable(), []);
  var [page, setPage] = React.useState("scan");
  var [q, setQ] = React.useState("");
  var heads = React.useMemo(() => _onbHeadliners(3), []);
  var arrivedAt = React.useRef(state && !["home", "landing"].includes(state.tab) ? state.tab : null);
  var arrivedEdition = React.useRef(state && state.tab === "past" ? state.pastEdition || null : null);
  var arrivedArtist = React.useRef(state ? state.artist || null : null);
  var finish = (festId, tab = arrivedAt.current || "home") => {
    try {
      localStorage.setItem("onboarded", ONBOARD_VERSION);
    } catch {}
    var asArrived = tab === (arrivedAt.current || "home");
    if (festId && festId !== FESTIVAL_CONFIG.id) {
      try {
        sessionStorage.setItem("plursky_landing_entered", festId);
      } catch {}
      setActiveFestivalAndReload(festId, {
        tab,
        edition: asArrived ? arrivedEdition.current : null
      });
      return;
    }
    setState(s => ({
      ...s,
      tab,
      artist: asArrived ? arrivedArtist.current : null
    }));
    onDone();
  };
  var addFound = result => {
    _pastScanHandoffSet(result);
    finish(null, "memories");
  };
  var PAGES = [{
    title: "Plan the night.",
    body: "Save the sets you want and see what’s on now, next and at every stage.",
    preview: React.createElement(OnbSchedulePreview, null)
  }, {
    title: "Know what you caught.",
    body: "Your photos and clips land on the artist, stage and time they happened.",
    preview: React.createElement(OnbCardPreview, {
      artists: heads,
      count: 1
    })
  }, {
    title: "Keep the weekend.",
    body: "Every set you catch becomes a card for your recap.",
    preview: React.createElement(OnbCardPreview, {
      artists: heads,
      count: 3
    }),
    plus: "keeps the full weekend in 1080p — no watermark, cloud backup, offline maps."
  }];
  var scanFirst = page === "scan";
  var story = typeof page === "number" && page < 3;
  var cur = PAGES[story ? page : 2];
  var term = q.trim();
  var now = Date.now();
  var upcoming = FESTIVALS_REGISTRY.filter(f => (f.config.endMs || 0) >= now).sort((a, b) => (a.config.startMs || 0) - (b.config.startMs || 0));
  var list = upcoming.filter(f => !term || billedNameMatches(`${f.config.name} ${f.config.location}`, term));
  var openNow = !FESTIVAL_CONFIG.endMs || FESTIVAL_CONFIG.endMs >= now;
  var fallback = openNow ? null : upcoming.find(f => typeof landingCanEnter === "function" ? landingCanEnter(f, now, !!window._isPlusSub?.()) : f.available) || null;
  return React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Welcome to Plursky",
    style: {
      position: "absolute",
      inset: 0,
      zIndex: 100,
      background: "var(--paper)",
      color: "var(--ink)",
      display: "flex",
      flexDirection: "column",
      paddingTop: "var(--top-pad, 0px)",
      paddingBottom: "env(safe-area-inset-bottom, 0px)",
      animation: "fadeIn .25s"
    },
    className: page === 0 ? "onb-editorial-modal media-scope" : story ? `onb-story onb-story-${page} media-scope` : ""
  }, React.createElement("div", {
    className: page === 0 ? "onb-editorial-top" : "",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 52,
      padding: "0 8px 0 20px"
    }
  }, React.createElement("span", {
    className: story ? "duo-data-s duo-ink2" : "duo-label duo-ink3"
  }, scanFirst ? "Welcome" : story ? page === 0 ? "PLURSKY / FIELD MODE" : `${page + 1} / 3` : "Almost there"), story && React.createElement("button", {
    onClick: () => setPage(3),
    style: {
      ...fieldIconBtn,
      width: "auto",
      padding: "0 12px",
      color: "var(--text-2)",
      fontSize: 15,
      fontWeight: 500
    }
  }, "Skip")), scanFirst ? React.createElement(OnbScanStep, {
    native: native,
    onFound: addFound,
    onNext: () => setPage(native ? 3 : 0)
  }) : story ? page === 0 ? React.createElement("div", {
    className: "onb-editorial-page"
  }, React.createElement(OnbEditorialPlan, {
    heads: heads
  }), React.createElement("div", {
    className: "onb-editorial-bottom"
  }, React.createElement("div", {
    className: "onb-editorial-rule"
  }), React.createElement("p", null, "Build your own route through the weekend."), React.createElement("button", {
    onClick: () => setPage(1),
    className: "onb-editorial-continue"
  }, "Continue ", React.createElement("span", {
    "aria-hidden": "true"
  }, "→")), React.createElement("div", {
    className: "onb-editorial-dots",
    "aria-label": "Page 1 of 3"
  }, React.createElement("i", null), React.createElement("i", null), React.createElement("i", null)))) : React.createElement(React.Fragment, null, React.createElement("div", {
    key: page,
    style: {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      padding: "8px 20px 0",
      display: "flex",
      flexDirection: "column",
      justifyContent: "center",
      animation: "fadeIn .2s"
    }
  }, cur.preview), React.createElement("div", {
    style: {
      padding: "24px 20px 16px"
    }
  }, React.createElement("h1", {
    style: {
      margin: 0,
      font: "800 34px/1.15 var(--f-display)",
      letterSpacing: "-0.02em"
    }
  }, cur.title), React.createElement("p", {
    className: "duo-body duo-ink2",
    style: {
      margin: cur.plus ? "10px 0 12px" : "10px 0 24px"
    }
  }, cur.body), cur.plus && React.createElement("p", {
    style: {
      margin: "0 0 24px",
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, React.createElement("span", {
    style: {
      color: "var(--acc-ink)",
      fontWeight: 650
    }
  }, "Plursky+"), " ", cur.plus), React.createElement(FieldButton, {
    onClick: () => setPage(p => Math.min(p + 1, 3))
  }, page < 2 ? "Continue" : "Choose your festival"))) : React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      padding: "0 20px 8px"
    }
  }, React.createElement("h1", {
    className: "duo-title",
    style: {
      margin: "0 0 12px"
    }
  }, "Where are you raving next?"), React.createElement("input", {
    value: q,
    onChange: e => setQ(e.target.value),
    placeholder: "Search festivals",
    "aria-label": "Search festivals",
    className: "duo-input",
    style: {
      padding: "0 16px"
    }
  })), React.createElement("div", {
    style: {
      flex: 1,
      minHeight: 0,
      overflowY: "auto",
      padding: "0 20px"
    }
  }, list.map(f => {
    var isActive = f.config.id === FESTIVAL_CONFIG.id;
    var locked = typeof landingCanEnter === "function" ? !landingCanEnter(f, Date.now(), !!window._isPlusSub?.()) : !f.available;
    return React.createElement("button", {
      key: f.config.id,
      disabled: locked,
      onClick: () => finish(f.config.id),
      style: {
        width: "100%",
        display: "flex",
        alignItems: "center",
        gap: 12,
        minHeight: 72,
        padding: "8px 0",
        background: "transparent",
        border: "none",
        borderBottom: "1px solid var(--line)",
        color: "var(--ink)",
        textAlign: "left",
        fontFamily: "inherit",
        cursor: locked ? "default" : "pointer",
        opacity: locked ? 0.55 : 1
      }
    }, React.createElement(FestivalThumb, {
      entry: f
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "duo-headline"
    }, f.config.name), React.createElement("div", {
      style: {
        font: "400 13px/1.385 var(--f-ui)",
        color: "var(--ink-2)"
      }
    }, f.config.location, " · ", f.config.dates), (isActive || locked) && React.createElement("div", {
      style: {
        marginTop: 2,
        font: "650 13px/1.385 var(--f-ui)",
        color: isActive ? "var(--acc-ink)" : "var(--ink-2)"
      }
    }, isActive ? "Selected" : f.previewOnly ? locked ? "Early access · Plursky+" : "Early access" : "Soon")));
  }), !list.length && React.createElement("p", {
    style: {
      padding: "24px 0",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "No festival by that name yet.")), React.createElement("div", {
    style: {
      padding: "12px 20px 16px"
    }
  }, React.createElement(FieldButton, {
    onClick: () => finish(fallback ? fallback.config.id : null)
  }, "Continue with ", fallback ? fallback.config.shortName || fallback.config.name : FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name))));
}
function QuickNameSheet({
  onDone,
  edit = false
}) {
  var [name, setName] = React.useState(() => edit && plurskyLocalName() || "");
  var ok = !!name.trim();
  var save = () => {
    if (!ok) return;
    onDone(plurskySetLocalName(name.trim().slice(0, 20)));
  };
  var skip = () => {
    if (!edit) plurskySkipQuickName();
    onDone(null);
  };
  return React.createElement(FieldSheet, {
    title: "What should Plursky call you?",
    onClose: skip
  }, React.createElement("div", {
    "data-quick-name": true
  }, React.createElement("p", {
    style: {
      margin: "2px 0 14px",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "Your crew sees this name next to your picks. No account needed."), React.createElement("input", {
    "data-quick-name-input": true,
    value: name,
    onChange: e => setName(e.target.value),
    onKeyDown: e => {
      if (e.key === "Enter") save();
    },
    "aria-label": "Your name",
    placeholder: "First name",
    autoComplete: "given-name",
    autoFocus: true,
    maxLength: 20,
    style: {
      width: "100%",
      height: 48,
      borderRadius: 14,
      border: "none",
      background: "var(--paper-2)",
      color: "var(--ink)",
      padding: "0 16px",
      fontSize: 17,
      outline: "none",
      fontFamily: "inherit"
    }
  }), React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 10,
      marginTop: 16
    }
  }, React.createElement(FieldButton, {
    "data-quick-name-save": true,
    onClick: save,
    disabled: !ok
  }, "Save"), React.createElement(FieldButton, {
    "data-quick-name-skip": true,
    kind: "secondary",
    onClick: skip
  }, "Not now"))));
}
function PersonalizeSheet({
  state,
  onClose
}) {
  var [name, setName] = React.useState(plurskyLocalName);
  var {
    supported: notifSupported,
    perm: notifPerm,
    enable: enableNotifs
  } = useNotifications();
  var save = () => {
    try {
      if (name.trim()) {
        localStorage.setItem("user_name", name.trim());
        localStorage.setItem("plursky_display_name", name.trim());
      }
    } catch {}
    if (name.trim()) window.dispatchEvent(new CustomEvent("plursky:display-name", {
      detail: name.trim()
    }));
    onClose();
  };
  var title = {
    fontSize: 17,
    lineHeight: "22px",
    fontWeight: 600
  };
  var why = {
    margin: "2px 0 12px",
    fontSize: 15,
    lineHeight: "21px",
    color: "var(--text-2)"
  };
  var rule = React.createElement("div", {
    style: {
      height: 1,
      background: "var(--line)",
      margin: "20px 0"
    }
  });
  var done = text => React.createElement("div", {
    style: {
      fontSize: 15,
      lineHeight: "20px",
      fontWeight: 600,
      color: "var(--signal-ink)"
    }
  }, "✓ ", text);
  return React.createElement(FieldSheet, {
    title: "Personalize Plursky",
    onClose: save
  }, React.createElement("label", {
    htmlFor: "plursky-name",
    style: {
      display: "block",
      ...title
    }
  }, "Your name"), React.createElement("p", {
    style: why
  }, "Shown on your Me tab."), React.createElement("input", {
    id: "plursky-name",
    value: name,
    onChange: e => setName(e.target.value),
    placeholder: "What should we call you?",
    autoComplete: "nickname",
    style: {
      width: "100%",
      height: 44,
      borderRadius: 14,
      border: "none",
      background: "var(--paper-2)",
      color: "var(--ink)",
      padding: "0 16px",
      fontSize: 16,
      outline: "none",
      fontFamily: "inherit"
    }
  }), rule, React.createElement("div", {
    style: title
  }, "Set reminders"), React.createElement("p", {
    style: why
  }, notifSupported ? "A heads-up 15 minutes before each saved set starts." : "This browser can’t send notifications. You can still set alarms from the Lineup."), notifSupported && (notifPerm === "granted" ? done("On") : React.createElement(FieldButton, {
    kind: "secondary",
    onClick: () => enableNotifs()
  }, "Turn on reminders")), React.createElement(FieldButton, {
    onClick: save,
    style: {
      marginTop: 24
    }
  }, "Done"));
}
var _FID = FESTIVAL_CONFIG.id;
var _SAVED_KEY = `${_FID}_saved_v1`;
function SearchModal({
  onClose,
  onSelectArtist,
  saved = []
}) {
  var [q, setQ] = React.useState("");
  var inputRef = React.useRef(null);
  React.useEffect(() => {
    setTimeout(() => inputRef.current?.focus(), 60);
  }, []);
  useEscapeToClose(onClose);
  var query = q.trim().toLowerCase();
  var dayName = n => String(FESTIVAL_CONFIG.dayDates?.[n]?.name || "").split(/[ ,]/)[0];
  var weekdays = DAYS.map(d => ({
    n: d.n,
    name: dayName(d.n)
  })).filter(d => /day$/i.test(d.name));
  var dayHits = weekdays.filter(d => [d.name.toLowerCase(), d.name.slice(0, 3).toLowerCase(), `day ${d.n}`].includes(query)).map(d => d.n);
  var results = query.length === 0 ? [] : activeLineup().filter(a => {
    if (dayHits.length) return dayHits.includes(a.day);
    var stage = STAGES.find(s => s.id === a.stage);
    return billedNameMatches(a.name, query) || billedNameMatches(a.genre, query) || billedNameMatches(stage?.name, query) || (stage?.short || "").toLowerCase().includes(query) || (stage?.code || "").toLowerCase().includes(query) || (stage?.vibe || "").toLowerCase().includes(query) || ["legend", "legendary", "sunrise", "b2b"].includes(query) && isLegendary(a);
  }).sort((a, b) => {
    var aStart = billedNameRank(a.name, query) >= 80;
    var bStart = billedNameRank(b.name, query) >= 80;
    if (aStart !== bStart) return aStart ? -1 : 1;
    if (a.day !== b.day) return a.day - b.day;
    return toNightMin(a.start) - toNightMin(b.start);
  });
  var QUICK = [{
    label: "★ Legendary / B2B",
    q: "legendary"
  }, {
    label: "Sunrise sets",
    q: "sunrise"
  }, ...STAGES.filter(s => s.id === FESTIVAL_CONFIG.mainStageId).map(s => ({
    label: s.name,
    q: s.name.toLowerCase()
  })), {
    label: "Tech House",
    q: "tech house"
  }, {
    label: "Techno",
    q: "techno"
  }, {
    label: "Trance",
    q: "trance"
  }, ...[...new Set(weekdays.map(d => d.name))].map(name => ({
    label: name,
    q: name.toLowerCase()
  }))];
  var faces = useBigNames(6) || [];
  return React.createElement("div", {
    "data-search": true,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 80,
      background: "var(--paper)",
      display: "flex",
      flexDirection: "column",
      animation: "slideUp 0.2s ease-out"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 10,
      padding: "14px 16px 12px",
      borderBottom: "1px solid var(--line)",
      paddingTop: "calc(14px + env(safe-area-inset-top, 0px))"
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--muted)",
    strokeWidth: "2.2",
    strokeLinecap: "round"
  }, React.createElement("circle", {
    cx: "11",
    cy: "11",
    r: "7"
  }), React.createElement("path", {
    d: "M21 21 L16.65 16.65"
  })), React.createElement("input", {
    ref: inputRef,
    value: q,
    onChange: e => setQ(e.target.value),
    placeholder: "Artist, stage, genre, day…",
    style: {
      flex: 1,
      background: "transparent",
      border: "none",
      outline: "none",
      fontFamily: "Geist, sans-serif",
      fontSize: 18,
      color: "var(--ink)"
    },
    onKeyDown: e => {
      if (e.key === "Escape") onClose();
      if (e.key === "Enter" && results[0]) {
        onSelectArtist(results[0].id);
        onClose();
      }
    }
  }), q && React.createElement("button", {
    onClick: () => setQ(""),
    className: "hit",
    style: {
      background: "var(--paper-2)",
      border: "none",
      borderRadius: 99,
      width: 20,
      height: 20,
      color: "var(--muted)",
      fontSize: 13,
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "center"
    },
    "aria-label": "Clear"
  }, "×"), React.createElement("button", {
    onClick: onClose,
    className: "hit",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ember-ink)",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.1,
      fontWeight: 700,
      cursor: "pointer",
      whiteSpace: "nowrap"
    }
  }, "CLOSE")), React.createElement("div", {
    style: {
      flex: 1,
      overflowY: "auto",
      WebkitOverflowScrolling: "touch"
    }
  }, query.length === 0 ? React.createElement("div", {
    style: {
      padding: "14px 16px"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.5,
      color: "var(--muted)",
      marginBottom: 10
    }
  }, "QUICK SEARCH"), React.createElement("div", {
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 6,
      marginBottom: 18
    }
  }, QUICK.map((t, qi) => React.createElement("button", {
    key: t.label,
    onClick: () => setQ(t.q),
    style: {
      background: "var(--paper-2)",
      border: "1px solid var(--line-2)",
      borderRadius: 999,
      minHeight: 36,
      padding: "6px 14px",
      cursor: "pointer",
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1,
      color: "var(--ink)",
      fontWeight: 600,
      transition: "background 0.12s, border-color 0.12s",
      animation: `springIn 0.3s ease-out ${qi * 25}ms both`
    }
  }, t.label))), saved.length > 0 && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.5,
      color: "var(--muted)",
      marginBottom: 8
    }
  }, "YOUR LINEUP · ", saved.length, " SETS"), saved.slice(0, 6).map(id => {
    var a = ARTISTS.find(x => x.id === id);
    if (!a) return null;
    var st = STAGES.find(s => s.id === a.stage);
    return React.createElement("button", {
      key: a.id,
      onClick: () => {
        onSelectArtist(a.id);
        onClose();
      },
      style: {
        display: "flex",
        gap: 12,
        padding: "9px 0",
        width: "100%",
        minHeight: 60,
        border: "none",
        borderBottom: "1px solid var(--line)",
        background: "transparent",
        cursor: "pointer",
        textAlign: "left",
        alignItems: "center"
      }
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 42
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 16,
        lineHeight: 1.1,
        color: "var(--ink)"
      }
    }, a.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 0.8,
        color: "var(--muted)",
        marginTop: 2
      }
    }, st?.short, " · DAY ", a.day, " · ", setTimeLabel(a))), React.createElement("span", {
      style: {
        fontSize: 10,
        color: "var(--ember-ink)"
      }
    }, "★"));
  }), saved.length > 6 && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--muted)",
      padding: "8px 0",
      textAlign: "center"
    }
  }, "+", saved.length - 6, " MORE")), faces.length >= 3 && React.createElement("section", {
    "data-search-faces": true,
    "aria-labelledby": "search-faces-h",
    style: {
      marginTop: saved.length ? 22 : 0
    }
  }, React.createElement("h2", {
    id: "search-faces-h",
    className: "duo-title",
    style: {
      margin: "0 0 10px",
      fontSize: 20
    }
  }, "Big names here"), React.createElement("div", {
    className: "vx-grid3"
  }, faces.slice(0, faces.length - faces.length % 3).map(a => React.createElement(VxFaceTile, {
    key: a.id,
    name: a.name,
    sub: bigNameGenre(a),
    onClick: () => {
      onSelectArtist(a.id);
      onClose();
    }
  }))))) : results.length === 0 ? React.createElement("div", {
    style: {
      padding: 48,
      textAlign: "center"
    }
  }, React.createElement("div", {
    style: {
      fontSize: 32,
      opacity: 0.3,
      marginBottom: 8
    }
  }, "🔍"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      color: "var(--muted)",
      fontStyle: "italic"
    }
  }, "No results"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.2,
      color: "var(--muted)",
      marginTop: 6
    }
  }, "TRY A STAGE NAME, GENRE, OR DAY")) : React.createElement(React.Fragment, null, React.createElement("div", {
    className: "mono",
    style: {
      padding: "10px 16px 4px",
      fontSize: 9,
      letterSpacing: 1.5,
      color: "var(--muted)"
    }
  }, results.length, " RESULT", results.length !== 1 ? "S" : ""), results.map((a, ri) => {
    var stage = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
    var leg = isLegendary(a);
    return React.createElement("button", {
      key: a.id,
      onClick: () => {
        onSelectArtist(a.id);
        onClose();
      },
      style: {
        display: "flex",
        gap: 12,
        padding: "10px 16px",
        width: "100%",
        background: "transparent",
        cursor: "pointer",
        textAlign: "left",
        alignItems: "center",
        border: "none",
        borderBottom: "1px solid var(--line)",
        animation: ri < 12 ? `springIn 0.3s ease-out ${ri * 30}ms both` : undefined
      }
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 44
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "baseline",
        gap: 6,
        flexWrap: "wrap"
      }
    }, React.createElement("span", {
      className: "serif",
      style: {
        fontSize: 20,
        lineHeight: 1.05,
        letterSpacing: -0.2
      }
    }, a.name), leg && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--signal-ink)",
        fontWeight: 800
      }
    }, "★ DON'T MISS")), React.createElement("div", {
      style: {
        display: "flex",
        gap: 5,
        marginTop: 2,
        alignItems: "center"
      }
    }, React.createElement("span", {
      style: {
        width: 6,
        height: 6,
        borderRadius: 6,
        background: "var(--text-3)",
        flexShrink: 0
      }
    }), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--text-2)",
        fontWeight: 600,
        textTransform: "uppercase"
      }
    }, stage.short), React.createElement("span", {
      style: {
        color: "var(--muted)"
      }
    }, "·"), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)"
      }
    }, dayName(a.day).slice(0, 3).toUpperCase(), " ", setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : React.createElement(React.Fragment, null, fmt12(a.start), "–", fmt12(a.end))), React.createElement("span", {
      style: {
        color: "var(--muted)"
      }
    }, "·"), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        textTransform: "uppercase"
      }
    }, a.genre))), React.createElement("svg", {
      width: "13",
      height: "13",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "var(--muted)",
      strokeWidth: "1.8",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, React.createElement("path", {
      d: "M9 18 L15 12 L9 6"
    })));
  })), React.createElement(PhotoCreditLink, null)));
}
var TOAST_LAYER_Z = 10100;
var TOAST_ERROR_MS = 6000;
function ToastHost() {
  var [msg, setMsg] = React.useState(null);
  var queue = React.useRef([]),
    showing = React.useRef(false);
  React.useEffect(() => {
    window.plurskyToast = (text, opts = {}) => {
      if (opts.defer && showing.current) {
        queue.current.push({
          text,
          ...opts
        });
        return;
      }
      showing.current = true;
      setMsg({
        text,
        id: Date.now() + Math.random(),
        ...opts
      });
      try {
        navigator.vibrate?.(15);
      } catch {}
    };
    return () => {
      delete window.plurskyToast;
    };
  }, []);
  React.useEffect(() => {
    if (!msg) {
      var next = queue.current.shift();
      if (next) {
        showing.current = true;
        setMsg({
          ...next,
          id: Date.now() + Math.random()
        });
      } else showing.current = false;
      return;
    }
    var t = setTimeout(() => setMsg(null), msg.duration || (msg.error ? TOAST_ERROR_MS : 1600));
    return () => clearTimeout(t);
  }, [msg?.id]);
  if (!msg) return null;
  var hasAction = msg.actionLabel && typeof msg.onAction === "function";
  return React.createElement("div", {
    style: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: "calc(70px + max(10px, env(safe-area-inset-bottom, 0px)))",
      zIndex: TOAST_LAYER_Z,
      display: "flex",
      justifyContent: "center",
      pointerEvents: "none",
      padding: "0 16px"
    }
  }, React.createElement("div", {
    key: msg.id,
    role: "status",
    "aria-live": "polite",
    style: {
      background: "var(--s1)",
      color: "var(--ink)",
      padding: hasAction ? "6px 6px 6px 16px" : "11px 16px",
      borderRadius: "var(--rad-md)",
      font: "500 14px/1.36 var(--f-ui)",
      boxShadow: "var(--e2)",
      animation: "fadeIn .15s",
      display: "flex",
      alignItems: "center",
      gap: 12,
      maxWidth: 440,
      pointerEvents: hasAction ? "auto" : "none"
    }
  }, React.createElement("span", {
    style: {
      minWidth: 0,
      overflowWrap: "anywhere"
    }
  }, msg.text), hasAction && React.createElement("button", {
    onClick: () => {
      try {
        msg.onAction();
      } catch {}
      setMsg(null);
    },
    className: "duo-link",
    style: {
      flexShrink: 0,
      padding: "0 10px"
    }
  }, msg.actionLabel)));
}
var SET_SOON_MIN = 5;
var _setSoonSaid = new Set();
function savedSetsStartingSoon(savedIds, now = Date.now()) {
  var pushed = [];
  try {
    pushed = JSON.parse(localStorage.getItem(_REMINDERS_KEY) || "[]").filter(p => p?.leadMin === SET_SOON_MIN).map(p => p.id);
  } catch {}
  return activeLineup(savedIds).filter(a => savedIds.includes(a.id) && !_setSoonSaid.has(a.id) && !pushed.includes(a.id)).map(a => {
    if (setTimeStatus(a) !== "confirmed") return null;
    var w = attendWindow(a, undefined, savedIds),
      late = !!w?.partial;
    var at = _artistStartMs(late ? {
        ...a,
        start: w.start
      } : a),
      min = at ? Math.ceil((at - now) / 60000) : 0;
    return min > 0 && min <= SET_SOON_MIN ? {
      a,
      min,
      late
    } : null;
  }).filter(Boolean);
}
function useSetSoonNotice(state, setState) {
  var saved = state.saved.join(",");
  React.useEffect(() => {
    if ((state.tab === "home" || state.tab === "landing") && !state.artist) return;
    var tick = () => {
      if (document.visibilityState === "hidden" || typeof window.plurskyToast !== "function") return;
      var soon = savedSetsStartingSoon(saved ? saved.split(",") : []);
      if (!soon.length) return;
      soon.forEach(x => _setSoonSaid.add(x.a.id));
      var {
          a,
          min,
          late
        } = soon[0],
        stage = STAGES.find(s => s.id === a.stage)?.name;
      window.plurskyToast(soon.length > 1 ? `${soon.map(x => x.a.name).join(" and ")} start within ${Math.max(...soon.map(x => x.min))} min` : `${a.name} ${late ? "is your next stop" : "starts"} in ${min} min${stage ? ` · ${stage}` : ""}`, {
        duration: 12000,
        defer: true,
        actionLabel: soon.length > 1 ? "My plan" : "View",
        onAction: () => soon.length > 1 ? setState(s => ({
          ...s,
          tab: "home",
          artist: null
        })) : setState(s => ({
          ...s,
          artist: a.id
        }))
      });
    };
    tick();
    var t = setInterval(tick, 20000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [saved, state.tab, state.artist, setState]);
}
var _PLK_NAV_KEY = "plursky_nav_v1";
var _PLK_ROUTE_PARAMS = ["f", "festival", "tab", "artist", "edition", "stage", "day", "lineup", "from", "crew"];
var _PLK_LINK_TABS = ["home", "map", "lineup", "spotify", "me", "memories", "past", "artists", "recap"];
function _plkNavRead() {
  try {
    var a = JSON.parse(sessionStorage.getItem(_PLK_NAV_KEY) || "[]");
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function _plkNavWrite(a) {
  try {
    sessionStorage.setItem(_PLK_NAV_KEY, JSON.stringify(a.slice(-60)));
  } catch {}
}
function _plkNavIdx() {
  var n = window.history.state && window.history.state.plk;
  return Number.isInteger(n) && n >= 0 ? n : null;
}
function _plkHere() {
  return window.location.pathname + window.location.search;
}
function plurskyScreenUrl(s, keep) {
  var q = new URLSearchParams(keep != null ? keep : window.location.search);
  for (var k of _PLK_ROUTE_PARAMS) q.delete(k);
  if (s && s.tab && s.tab !== "landing") {
    var fid = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && FESTIVAL_CONFIG.id || "";
    if (fid) q.set("f", fid);
    var tab = _PLK_LINK_TABS.includes(s.tab) ? s.tab : "home";
    if (tab !== "home") q.set("tab", tab);
    if (tab === "past" && s.pastEdition) q.set("edition", s.pastEdition);
    if (s.artist) q.set("artist", s.artist);
  }
  var qs = q.toString();
  return window.location.pathname + (qs ? "?" + qs : "");
}
function _plkNavReplace(url) {
  if (window.__plkReloading) return;
  var idx = _plkNavIdx();
  var a = _plkNavRead();
  if (idx == null) {
    a = [];
    idx = 0;
  }
  a.length = Math.min(a.length, idx + 1);
  a[idx] = url;
  _plkNavWrite(a);
  try {
    window.history.replaceState({
      ...(window.history.state || {}),
      plk: idx
    }, "", url);
  } catch {}
}
function _plkNavPush(url) {
  if (window.__plkReloading) return;
  var idx = _plkNavIdx();
  var a = _plkNavRead();
  if (idx == null) {
    a = [_plkHere()];
    idx = 0;
    try {
      window.history.replaceState({
        ...(window.history.state || {}),
        plk: 0
      }, "", _plkHere());
    } catch {}
  }
  var next = idx + 1;
  a.length = next;
  a[next] = url;
  _plkNavWrite(a);
  try {
    window.history.pushState({
      plk: next
    }, "", url);
  } catch {}
}
window.plurskyNavPush = _plkNavPush;
window.plurskyScreenUrl = plurskyScreenUrl;
function plurskyNavTo(url, replace) {
  if (window.__plkReloading || url === _plkHere()) return;
  var idx = _plkNavIdx();
  var a = _plkNavRead();
  if (idx != null && idx > 0 && a[idx - 1] === url && a[idx] === _plkHere()) {
    try {
      window.history.back();
      return;
    } catch {}
  }
  if (replace) _plkNavReplace(url);else _plkNavPush(url);
}
function _navStackAfter(stack, tab, artist) {
  var last = stack[stack.length - 1];
  return last && last.tab === tab && (last.artist || null) === artist ? stack.slice(0, -1) : [];
}
function App() {
  var [showOnboarding, setShowOnboarding] = React.useState(() => {
    try {
      return localStorage.getItem("onboarded") !== ONBOARD_VERSION;
    } catch {
      return false;
    }
  });
  var [searchOpen, setSearchOpen] = React.useState(false);
  var [personalizeOpen, setPersonalizeOpen] = React.useState(false);
  var [quickNameOpen, setQuickNameOpen] = React.useState(false);
  var [quickNameEdit, setQuickNameEdit] = React.useState(false);
  var quickNameWaiters = React.useRef([]);
  React.useLayoutEffect(() => {
    window.plurskyAskQuickName = () => {
      if (!plurskyQuickNameDue()) return Promise.resolve(plurskyLocalName() || null);
      return new Promise(resolve => {
        quickNameWaiters.current.push(resolve);
        setQuickNameEdit(false);
        setQuickNameOpen(true);
      });
    };
    window.plurskyEditName = () => new Promise(resolve => {
      quickNameWaiters.current.push(resolve);
      setQuickNameEdit(true);
      setQuickNameOpen(true);
    });
    return () => {
      delete window.plurskyAskQuickName;
      delete window.plurskyEditName;
    };
  }, []);
  var quickNameDone = name => {
    setQuickNameOpen(false);
    quickNameWaiters.current.splice(0).forEach(resolve => resolve(name));
  };
  var modalOpen = useModalOpen();
  React.useEffect(() => {
    window.plurskyOpenOnboarding = () => setShowOnboarding(true);
    window.plurskyOpenPersonalize = () => setPersonalizeOpen(true);
    window.plurskyOpenSearch = () => setSearchOpen(true);
    return () => {
      delete window.plurskyOpenOnboarding;
      delete window.plurskyOpenPersonalize;
      delete window.plurskyOpenSearch;
    };
  }, []);
  React.useEffect(() => {
    try {
      sbOutboxInit?.();
    } catch {}
  }, []);
  React.useEffect(() => {
    var onConnect = e => {
      if (e?.detail?.ok) {
        setState(s => ({
          ...s,
          spotifyConnected: true,
          spotifyProfile: typeof getSpotifyProfileSync === "function" ? getSpotifyProfileSync() : null
        }));
      }
    };
    window.addEventListener("plursky-spotify-connect", onConnect);
    return () => window.removeEventListener("plursky-spotify-connect", onConnect);
  }, []);
  var {
    perm: notifPerm,
    showLocal
  } = useNotifications();
  var [state, setStateRaw] = React.useState(() => {
    var saved;
    try {
      var raw = localStorage.getItem(_SAVED_KEY);
      saved = raw ? JSON.parse(raw) : null;
    } catch {}
    var rawSearch = window.location.search || (window.location.hash?.startsWith("#?") ? window.location.hash.slice(1) : "");
    var params = new URLSearchParams(rawSearch);
    var dlFest = params.get("f") || params.get("festival");
    var switchingFestival = false;
    var dlFestOk = false;
    if (dlFest && typeof FESTIVALS_REGISTRY !== "undefined") {
      var fEntry = FESTIVALS_REGISTRY.find(f => f.config.id === dlFest);
      var canSwitch = !!fEntry && festivalCanBeActive(fEntry);
      dlFestOk = canSwitch;
      if (canSwitch && dlFest !== FESTIVAL_CONFIG.id) {
        try {
          var u = new URL(window.location.href);
          u.searchParams.delete("f");
          u.searchParams.delete("festival");
          if (u.hash.startsWith("#?")) {
            var h = new URLSearchParams(u.hash.slice(2));
            h.delete("f");
            h.delete("festival");
            u.hash = h.toString() ? "#?" + h.toString() : "";
          }
          window.history.replaceState(window.history.state, "", u.toString());
        } catch {}
        try {
          sessionStorage.setItem("plursky_landing_entered", dlFest);
        } catch {}
        switchingFestival = true;
        setActiveFestivalAndReload(dlFest, {
          push: false
        });
      }
    }
    var dlArtist = params.get("artist");
    var dlTab = params.get("tab");
    var dlStage = params.get("stage");
    var dlDay = params.get("day");
    var dlLineup = params.get("lineup");
    var dlFrom = params.get("from");
    var dlCrew = params.get("crew");
    var validArtist = dlArtist && ARTISTS.find(a => a.id === dlArtist) ? dlArtist : null;
    var validTab = _PLK_LINK_TABS.includes(dlTab) ? dlTab : null;
    var dlEdition = params.get("edition");
    var validEdition = validTab === "past" && /^[a-z0-9-]+-\d{4}$/.test(dlEdition || "") ? dlEdition : null;
    var validStage = dlStage && STAGES.find(s => s.id === dlStage || (s.code || s.short || "").toLowerCase() === dlStage.toLowerCase()) ? dlStage : null;
    var validDay = dlDay && festivalDayNums().includes(+dlDay) ? +dlDay : null;
    var validFriendIds = dlLineup ? dlLineup.split(",").map(s => s.trim()).filter(id => ARTISTS.find(a => a.id === id)) : [];
    var validFrom = (dlFrom || "").slice(0, 24).replace(/[^a-zA-Z0-9 _.-]/g, "") || null;
    var validCrew = (dlCrew || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12) || null;
    if (validCrew) try {
      localStorage.setItem("plursky_crew_invite_v1", validCrew);
    } catch {}
    if (dlArtist || dlTab || dlStage || dlDay || dlLineup || dlFrom || dlCrew) {
      try {
        history.replaceState(history.state, "", window.location.pathname);
      } catch {}
    }
    try {
      if (typeof runLandingMigration === "function") runLandingMigration();
    } catch {}
    var enteredFromLanding = null;
    try {
      enteredFromLanding = sessionStorage.getItem("plursky_landing_entered");
      if (enteredFromLanding && !switchingFestival) sessionStorage.removeItem("plursky_landing_entered");
    } catch {}
    var validParams = new URLSearchParams();
    if (dlFestOk) validParams.set("f", dlFest);
    if (validArtist) validParams.set("artist", validArtist);
    if (validTab) validParams.set("tab", validTab);
    if (validStage) validParams.set("stage", validStage);
    if (validDay) validParams.set("day", String(validDay));
    if (validFriendIds.length) validParams.set("lineup", validFriendIds.join(","));
    if (validCrew) validParams.set("crew", validCrew);
    var deepLinked = typeof landingShouldOpenGeneral === "function" ? !landingShouldOpenGeneral(validParams) : true;
    var bootTab = (validStage ? "lineup" : validTab) || (validCrew ? "me" : null);
    return {
      tab: bootTab || (deepLinked || enteredFromLanding ? "home" : "landing"),
      saved: saved ?? [],
      spotifyConnected: spotifyTokenValid(),
      artist: validArtist,
      focusStage: validStage || null,
      lineupDay: validDay || NOW.day,
      friendLineup: validFriendIds.length ? validFriendIds : null,
      friendName: validFriendIds.length ? validFrom : null,
      pastEdition: validEdition,
      _navStack: []
    };
  });
  var pastSaved = React.useRef(new WeakSet()).current;
  var setState = React.useCallback(next => setStateRaw(cur => {
    var out = typeof next === "function" ? next(cur) : next;
    pastSaved.add(cur.saved);
    return out.saved !== cur.saved && pastSaved.has(out.saved) ? {
      ...out,
      saved: cur.saved
    } : out;
  }), []);
  var savedBefore = React.useRef(state.saved);
  React.useEffect(() => {
    try {
      window.sbNoteSavedChange?.(savedBefore.current, state.saved);
    } catch {}
    savedBefore.current = state.saved;
    try {
      localStorage.setItem(_SAVED_KEY, JSON.stringify(state.saved));
    } catch {}
  }, [state.saved]);
  useCrewMembership(state.saved);
  React.useEffect(() => {
    var applyUrlParams = rawUrl => {
      try {
        var u = new URL(rawUrl || "", "capacitor://localhost");
        var raw = u.search || (u.hash?.startsWith("#?") ? u.hash.slice(1) : "");
        var params = new URLSearchParams(raw);
        var tab = params.get("tab");
        if (_PLK_LINK_TABS.includes(tab)) {
          var edition = params.get("edition");
          var pastEdition = tab === "past" && /^[a-z0-9-]+-\d{4}$/.test(edition || "") ? edition : null;
          setState(prev => ({
            ...prev,
            tab,
            ...(tab === "past" ? {
              pastEdition
            } : {})
          }));
          setShowOnboarding(false);
        }
        var artist = params.get("artist");
        if (artist && ARTISTS.find(a => a.id === artist)) {
          setState(prev => ({
            ...prev,
            artist
          }));
          setShowOnboarding(false);
        }
      } catch {}
    };
    window.plurskyApplyUrlParams = applyUrlParams;
    var sub = null;
    try {
      var capApp = window.Capacitor?.Plugins?.App;
      if (capApp?.addListener) {
        Promise.resolve(capApp.addListener("appUrlOpen", ({
          url
        }) => applyUrlParams(url))).then(s => {
          sub = s;
        }).catch(() => {});
      }
    } catch {}
    return () => {
      try {
        sub?.remove?.();
      } catch {}
      ;
      delete window.plurskyApplyUrlParams;
    };
  }, []);
  var _pushNav = React.useCallback(next => {
    setState(prev => ({
      ...prev,
      ...next,
      _navStack: [...(prev._navStack || []).slice(-4), {
        tab: prev.tab,
        artist: prev.artist,
        focusStage: prev.focusStage
      }]
    }));
  }, []);
  var _popNav = React.useCallback(() => {
    setState(prev => {
      var stack = [...(prev._navStack || [])];
      var entry = stack.pop();
      if (!entry) return prev.artist ? {
        ...prev,
        artist: null
      } : {
        ...prev,
        tab: ["home", "lineup", "map", "me"].includes(prev.tab) ? "home" : "me",
        pastEdition: null
      };
      return {
        ...prev,
        ...entry,
        _navStack: stack
      };
    });
  }, []);
  React.useEffect(() => {
    window._pushNav = _pushNav;
    window._popNav = _popNav;
    window._navReplaceNext = () => {
      _navFollowRef.current = true;
    };
  }, [_pushNav, _popNav]);
  var _navStateRef = React.useRef(state);
  _navStateRef.current = state;
  var _navPrevRef = React.useRef(null);
  var _navFollowRef = React.useRef(false);
  React.useEffect(() => {
    var url = plurskyScreenUrl(state);
    var prev = _navPrevRef.current;
    _navPrevRef.current = {
      tab: state.tab,
      artist: state.artist,
      pastEdition: state.pastEdition
    };
    if (!prev || _navFollowRef.current) {
      _navFollowRef.current = false;
      _plkNavReplace(url);
      return;
    }
    var closingSheet = !!prev.artist && !state.artist && prev.tab === state.tab && prev.pastEdition === state.pastEdition;
    plurskyNavTo(url, closingSheet);
  }, [state.tab, state.artist, state.pastEdition]);
  React.useEffect(() => {
    var onPop = () => {
      var q = new URLSearchParams(window.location.search);
      var f = q.get("f") || q.get("festival");
      if (f && typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && f !== FESTIVAL_CONFIG.id) {
        window.__plkReloading = true;
        window.location.reload();
        return;
      }
      var tab = q.get("tab");
      var artist = q.get("artist");
      var inFestival = !!(f || tab || artist);
      var nextTab = !inFestival ? "landing" : _PLK_LINK_TABS.includes(tab) ? tab : "home";
      var nextArtist = artist && ARTISTS.find(a => a.id === artist) ? artist : null;
      var edition = q.get("edition");
      var nextEdition = nextTab === "past" && /^[a-z0-9-]+-\d{4}$/.test(edition || "") ? edition : null;
      var cur = _navStateRef.current;
      var same = cur.tab === nextTab && (cur.artist || null) === nextArtist && (nextTab !== "past" || (cur.pastEdition || null) === nextEdition);
      if (same) return;
      _navFollowRef.current = true;
      setState(p => ({
        ...p,
        tab: nextTab,
        artist: nextArtist,
        _navStack: _navStackAfter(p._navStack || [], nextTab, nextArtist),
        ...(nextTab === "past" ? {
          pastEdition: nextEdition,
          pastBefore: nextEdition && p.pastEdition && nextEdition.replace(/-\d{4}$/, "") === p.pastEdition.replace(/-\d{4}$/, "") ? p.pastBefore : null
        } : {})
      }));
    };
    var onShow = e => {
      if (!e.persisted) return;
      var stored = null;
      try {
        stored = localStorage.getItem("active_festival_id");
      } catch {}
      if (stored && typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && stored !== FESTIVAL_CONFIG.id) {
        window.location.reload();
        return;
      }
      window.__plkReloading = false;
    };
    window.addEventListener("popstate", onPop);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("popstate", onPop);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);
  var _baseTitleRef = React.useRef(null);
  React.useEffect(() => {
    if (_baseTitleRef.current == null) _baseTitleRef.current = document.title || "Plursky";
    if (state.tab === "landing") {
      document.title = _baseTitleRef.current;
      return;
    }
    var fest = typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG && (FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name) || "";
    var labels = {
      home: "Today",
      lineup: "Lineup",
      map: "Map",
      spotify: "Music",
      me: "Me",
      memories: "Memories",
      past: "Past festivals",
      artists: "Artists",
      recap: "Recap"
    };
    var a = state.artist ? ARTISTS.find(x => x.id === state.artist) : null;
    var lead = a ? a.name : labels[state.tab] || "";
    document.title = [lead, fest, "Plursky"].filter(Boolean).join(" · ");
  }, [state.tab, state.artist]);
  var attendV = useAttendVersion();
  React.useEffect(() => {
    pruneAlertsKept(state.saved);
    if (notifPerm === "granted") scheduleReminders(state, showLocal);
  }, [state.saved.join(","), notifPerm, attendV]);
  useSetSoonNotice(state, setState);
  React.useEffect(() => {
    if (!window.sbUseCloudState) return;
    window.sbUseCloudState(setState);
    var merge = () => window.sbGetUser().then(u => u && window.sbMergeCloud(u)).catch(() => {});
    merge();
    var send = () => window.sbPushMoments?.()?.catch?.(() => {});
    window.addEventListener("online", send);
    return () => window.removeEventListener("online", send);
  }, []);
  React.useEffect(() => {
    var cancelled = false;
    var t = setTimeout(async () => {
      if (cancelled) return;
      try {
        var user = window.sbGetUser ? await window.sbGetUser() : null;
        if (cancelled) return;
        if (user && window.sbPush) {
          await window.sbPush(state.saved);
        } else if (state.saved.length) {
          var seen = (() => {
            try {
              return localStorage.getItem("cloud_nudge_seen") === "1";
            } catch {
              return false;
            }
          })();
          if (!seen && typeof window.plurskyToast === "function") {
            try {
              localStorage.setItem("cloud_nudge_seen", "1");
            } catch {}
            window.plurskyToast("Saved. Sign in on Me tab to back up.", {
              defer: true
            });
          }
        }
      } catch {}
    }, 1000);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [state.saved.join(",")]);
  React.useEffect(() => {
    if (state.tab === "landing") return;
    var id = window.FESTIVAL_CONFIG?.id || null;
    if (!id || window.__plkFestivalOpenedSent) return;
    window.__plkFestivalOpenedSent = true;
    var source = "app_open";
    try {
      if (sessionStorage.getItem("plk_festival_switch") === id) source = "switch";else if (new URLSearchParams(window.location.search).has("f")) source = "link";
      sessionStorage.removeItem("plk_festival_switch");
    } catch {}
    window.plurskyTrack?.("festival_opened", {
      festival_id: id,
      source
    });
  }, [state.tab]);
  React.useEffect(() => {
    if (state.tab !== "lineup" || state.artist) return;
    window.plurskyTrack?.("lineup_viewed", {
      festival_id: window.FESTIVAL_CONFIG?.id || null
    });
  }, [state.tab, state.artist]);
  var body;
  if (state.tab === "landing") body = React.createElement(GeneralLandingScreen, {
    state: state,
    setState: setState
  });else if (state.artist) body = React.createElement(ArtistScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "home") body = React.createElement(HomeScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "map") body = React.createElement(MapScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "lineup") body = React.createElement(LineupScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "spotify") body = React.createElement(SpotifyScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "memories") body = React.createElement(MemoriesScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "recap") body = React.createElement(RecapScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "me") body = React.createElement(MeScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "past") body = React.createElement(PastFestivalsScreen, {
    state: state,
    setState: setState
  });else if (state.tab === "artists") body = React.createElement(ArtistsDirectoryScreen, {
    state: state,
    setState: setState
  });
  var statusBarStyle = state.tab === "map" && !state.artist ? "light" : "dark";
  var skyTop = !state.artist && state.tab !== "home" && state.tab !== "landing";
  var skyNow = useSky(FESTIVAL_CONFIG);
  var sky = !skyTop ? null : state.tab === "past" ? "night" : skyNow;
  useNativeClockColor(sky, `${state.tab}|${state.artist || ""}`);
  return React.createElement(IOSDevice, {
    dark: statusBarStyle === "light"
  }, React.createElement("div", {
    className: [state.tab === "home" && !state.artist || state.tab === "landing" ? "np" : "", "ps-frame", state.tab !== "landing" ? "ps-has-rail" : "", skyTop ? "pk-frame" : ""].filter(Boolean).join(" "),
    "data-sky": sky || undefined,
    "data-top": state.tab === "map" ? "wide" : undefined,
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column",
      paddingTop: state.tab === "home" && !state.artist || state.tab === "landing" ? 0 : "var(--top-pad, 54px)"
    }
  }, !(state.tab === "home" && !state.artist) && state.tab !== "landing" && React.createElement(StatusStrip, null), React.createElement("div", {
    style: {
      flex: 1,
      position: "relative"
    }
  }, React.createElement("div", {
    key: state.artist ? "artist" : state.tab,
    className: state.artist ? "ps-view ps-view-push" : "ps-view",
    "data-wide": state.tab === "map" && !state.artist ? "full" : undefined,
    style: {
      position: "absolute",
      inset: 0,
      display: "flex",
      flexDirection: "column"
    }
  }, body), React.createElement(ToastHost, null)), state.tab !== "landing" && (() => {
    var postFest = (() => {
      try {
        return Date.now() > (FESTIVAL_CONFIG?.endMs || Infinity);
      } catch {
        return false;
      }
    })();
    var meFold = postFest ? ["spotify", "recap", "past", "artists"] : ["spotify", "memories", "recap", "past", "artists"];
    return React.createElement(TabBar, {
      active: meFold.includes(state.tab) ? "me" : state.tab,
      current: state.artist ? null : state.tab,
      railOnly: !!state.artist,
      onChange: t => setState({
        ...state,
        tab: t,
        artist: null,
        _navStack: []
      })
    });
  })()), typeof ScheduleWatch === "function" && React.createElement(ScheduleWatch, {
    saved: state.saved
  }), searchOpen && React.createElement(SearchModal, {
    onClose: () => setSearchOpen(false),
    onSelectArtist: id => setState({
      ...state,
      artist: id
    }),
    saved: savedInLineup(state.saved)
  }), showOnboarding && React.createElement(OnboardingModal, {
    state: state,
    setState: setState,
    onDone: () => setShowOnboarding(false)
  }), personalizeOpen && React.createElement(PersonalizeSheet, {
    state: state,
    onClose: () => setPersonalizeOpen(false)
  }), quickNameOpen && !showOnboarding && React.createElement(QuickNameSheet, {
    edit: quickNameEdit,
    onDone: quickNameDone
  }), state.tab !== "landing" && window.NowPlayingBar && React.createElement(window.NowPlayingBar), React.createElement(BatterySaverToast, null), React.createElement(SetTrackingMount, {
    landing: state.tab === "landing"
  }));
}
var styleTag = document.createElement("style");
styleTag.textContent = `
  @keyframes pulse  { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.6; transform: scale(1.1); } }
  @keyframes spin   { to { transform: rotate(360deg); } }
  @keyframes tdot   { 0%,60%,100% { transform: translateY(0); opacity: 0.4 } 30% { transform: translateY(-5px); opacity: 1 } }
  @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
  /* Lineup highlight-on-arrival — flashes the card/grid block the user
     just navigated to from the ArtistScreen "SCHEDULE" handoff. */
  @keyframes lineupFlash {
    0%   { box-shadow: 0 0 0 0   rgba(232,93,46,0.55), inset 0 0 0 2px var(--ember); background-color: rgba(232,93,46,0.16); }
    60%  { box-shadow: 0 0 0 10px rgba(232,93,46,0),    inset 0 0 0 2px var(--ember); background-color: rgba(232,93,46,0.10); }
    100% { box-shadow: 0 0 0 0   rgba(232,93,46,0),    inset 0 0 0 0 rgba(232,93,46,0); background-color: transparent; }
  }
  /* Iso-mode sprite bob — bounces along the post-rotation Y axis so the
     character feels alive when standing on the tilted ground plane. */
  @keyframes isoBob { 0%,100% { translate: 0 0; } 50% { translate: 0 -6px; } }
  @keyframes isoShadowPulse { 0%,100% { transform: translate(-50%, -50%) scale(1); opacity: 0.55; } 50% { transform: translate(-50%, -50%) scale(0.82); opacity: 0.35; } }
  @keyframes slideUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes sheetUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
  button:active { opacity: 0.75; }
  /* A small button with a full 44px finger target: looks the same, taps easier. */
  /* The map's credits button sits above the search sheet, not under it. */
  [data-wide="full"] .maplibregl-ctrl-bottom-right { bottom: 128px; }
  .hit { position: relative; }
  .hit::after { content: ""; position: absolute; top: 50%; left: 50%; width: max(100%, 44px); height: max(100%, 44px); transform: translate(-50%, -50%); }
  @keyframes confetti-fall { 0% { transform: translateY(-10px) rotate(0deg); opacity: 1; } 100% { transform: translateY(100vh) rotate(720deg); opacity: 0; } }
`;
document.head.appendChild(styleTag);
function CelebrationOverlay() {
  var [particles, setParticles] = React.useState([]);
  React.useEffect(() => {
    window._plurskyCelebrate = () => {
      var colors = ["#e85d2e", "#f59a36", "#fbbf24", "#7b3d9a", "#38bdf8", "#22c55e", "#ec4899", "#fff"];
      var p = Array.from({
        length: 36
      }, (_, i) => ({
        id: Date.now() + i,
        x: 10 + Math.random() * 80,
        size: 4 + Math.random() * 6,
        color: colors[i % colors.length],
        dur: 1.2 + Math.random() * 1.5,
        delay: Math.random() * 0.4,
        shape: i % 3
      }));
      setParticles(p);
      navigator.vibrate?.([15, 50, 15, 50, 30]);
      setTimeout(() => setParticles([]), 3000);
    };
    return () => {
      delete window._plurskyCelebrate;
    };
  }, []);
  if (!particles.length) return null;
  return React.createElement("div", {
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 9999,
      pointerEvents: "none",
      overflow: "hidden"
    }
  }, particles.map(p => React.createElement("div", {
    key: p.id,
    style: {
      position: "absolute",
      left: `${p.x}%`,
      top: -10,
      width: p.size,
      height: p.shape === 2 ? p.size * 1.6 : p.size,
      borderRadius: p.shape === 0 ? "50%" : p.shape === 1 ? "2px" : 0,
      background: p.color,
      transform: p.shape === 2 ? "rotate(45deg)" : undefined,
      animation: `confetti-fall ${p.dur}s ease-in ${p.delay}s forwards`
    }
  })));
}
class RootErrorBoundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = {
      err: null
    };
  }
  static getDerivedStateFromError(err) {
    return {
      err
    };
  }
  componentDidCatch(err, info) {
    try {
      localStorage.setItem("plursky_last_crash", JSON.stringify({
        message: err?.message || String(err),
        stack: err?.stack?.slice(0, 4000) || null,
        compStack: info?.componentStack?.slice(0, 2000) || null,
        ts: new Date().toISOString(),
        version: "v0000000000"
      }));
    } catch {}
  }
  reload = () => {
    var go = () => {
      try {
        window.location.reload();
      } catch {}
    };
    if ("caches" in window) {
      caches.keys().then(ks => Promise.all(ks.map(k => caches.delete(k)))).then(go, go);
    } else go();
  };
  render() {
    if (!this.state.err) return this.props.children;
    return (React.createElement("div", {
        style: {
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "40px 24px",
          background: "var(--bg)",
          color: "var(--ink)",
          fontFamily: "var(--f-ui)",
          textAlign: "center"
        }
      }, React.createElement("div", {
        className: "duo-title",
        style: {
          marginBottom: 8
        }
      }, "Something glitched."), React.createElement("div", {
        className: "duo-body",
        style: {
          color: "var(--ink-2)",
          marginBottom: 22,
          maxWidth: 340
        }
      }, "Plursky hit an unexpected error. Your saved lineup is safe — reloading should fix it."), React.createElement("button", {
        onClick: this.reload,
        className: "duo-btn pri",
        style: {
          minWidth: 160
        }
      }, "Reload"), React.createElement("div", {
        className: "duo-label duo-ink3",
        style: {
          marginTop: 22
        }
      }, "Plursky · v0000000000"))
    );
  }
}
function SetStartingCinematic() {
  var [show, setShow] = React.useState(null);
  var shownRef = React.useRef(new Set());
  React.useEffect(() => {
    var check = () => {
      try {
        var saved = JSON.parse(localStorage.getItem(`${FESTIVAL_CONFIG.id}_saved_v1`) || "[]");
        if (!saved.length || !NOW.time || NOW.night == null) return;
        var nowMin = toNightMin(NOW.time);
        var _loop2 = function (_id) {
            var a = activeLineup().find(x => x.id === _id);
            if (!a || a.day !== NOW.night) return 0;
            var startMin = toNightMin(a.start);
            var diff = startMin - nowMin;
            if (diff > 0 && diff <= 3 && !shownRef.current.has(a.id)) {
              shownRef.current.add(a.id);
              var _stage = STAGES.find(s => s.id === a.stage);
              setShow({
                artist: a,
                stage: _stage,
                minsLeft: diff
              });
              navigator.vibrate?.([30, 50, 30, 50, 60]);
              setTimeout(() => setShow(null), 6000);
              return {
                v: void 0
              };
            }
          },
          _ret2;
        for (var _id of saved) {
          _ret2 = _loop2(_id);
          if (_ret2 === 0) continue;
          if (_ret2) return _ret2.v;
        }
      } catch {}
    };
    var id = setInterval(check, 30000);
    check();
    return () => clearInterval(id);
  }, []);
  if (!show) return null;
  var {
    artist: a,
    stage,
    minsLeft
  } = show;
  var vfx = _genreToVfx(a.genre);
  return React.createElement("div", {
    className: "media-scope",
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 9998,
      background: "rgba(var(--shade-rgb),0.92)",
      color: "var(--media-ink)",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      animation: "fadeIn 0.5s ease-out",
      backdropFilter: "blur(12px)"
    },
    onClick: () => setShow(null)
  }, React.createElement("div", {
    style: {
      position: "absolute",
      inset: 0,
      opacity: 0.15,
      background: `radial-gradient(ellipse at 50% 40%, var(--signal), transparent 70%)`,
      animation: "vfx-pulse 2s ease-in-out infinite"
    }
  }), React.createElement("div", {
    style: {
      position: "relative",
      textAlign: "center",
      padding: "0 32px"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 3,
      color: "var(--media-ink)",
      fontWeight: 800,
      marginBottom: 12,
      animation: "vfx-pulse 1.5s ease-in-out infinite"
    }
  }, "SET STARTING"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 42,
      lineHeight: 0.95,
      letterSpacing: -1,
      marginBottom: 8,
      textShadow: "0 0 40px rgba(var(--signal-rgb),0.33)"
    }
  }, a.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.4,
      color: "var(--text-2)",
      marginBottom: 24
    }
  }, stage?.name?.toUpperCase() || "", " · ", fmt12(a.start)), React.createElement("div", {
    style: {
      fontFamily: "Geist Mono, monospace",
      fontSize: 52,
      fontWeight: 200,
      letterSpacing: 2,
      fontVariantNumeric: "tabular-nums",
      color: "var(--ink)",
      textShadow: "0 0 30px rgba(var(--signal-rgb),0.8)"
    }
  }, minsLeft, " MIN"), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.6,
      color: "var(--text-3)",
      marginTop: 20
    }
  }, "TAP TO DISMISS")));
}
document.documentElement.classList.add("app-live");
document.addEventListener("focusout", () => {
  setTimeout(() => {
    if (window.scrollY || document.documentElement.scrollTop) window.scrollTo(0, 0);
  }, 60);
});
ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(RootErrorBoundary, null, React.createElement(App, null), React.createElement(CelebrationOverlay, null), React.createElement(SetStartingCinematic, null)));