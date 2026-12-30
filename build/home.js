var FESTIVAL_START_MS = FESTIVAL_CONFIG.startMs;
var FESTIVAL_END_MS = FESTIVAL_CONFIG.endMs;
function festivalNightDate(day, hhmm) {
  if (!hhmm) return new Date(NaN);
  var [h, m] = hhmm.split(":").map(Number);
  var dayMeta = dayDateFor(day) || FESTIVAL_CONFIG.dayDates[day];
  if (!dayMeta) return new Date(NaN);
  var isOvernight = h < 12;
  var dayMs = dayMeta.midnightUtc + (isOvernight ? 86400000 : 0);
  return new Date(dayMs + h * 3600000 + m * 60000);
}
function fmtCountdown(ms) {
  if (ms <= 0) return null;
  var total = Math.floor(ms / 1000);
  var h = Math.floor(total / 3600);
  var m = Math.floor(total % 3600 / 60);
  if (h >= 24) return `${Math.floor(h / 24)}D ${h % 24}H`;
  if (h >= 1) return `${h}H ${m.toString().padStart(2, "0")}M`;
  return `${m} MIN`;
}
function _nwsEndpoint() {
  var u = FESTIVAL_CONFIG && FESTIVAL_CONFIG.weatherEndpoint;
  return typeof u === "string" && /^https:\/\/api\.weather\.gov\//.test(u) ? u : null;
}
async function fetchEdcForecast() {
  try {
    var endpoint = _nwsEndpoint();
    if (!endpoint) return null;
    var cacheKey = `forecast_${FESTIVAL_CONFIG.id}`;
    var cacheRaw = localStorage.getItem(cacheKey);
    if (cacheRaw) {
      var c = JSON.parse(cacheRaw);
      if (Date.now() - c.fetchedAt < 3600000) return c.data;
    }
    var points = await fetch(endpoint, {
      headers: {
        Accept: "application/geo+json"
      }
    }).then(r => r.ok ? r.json() : null);
    if (!points) return null;
    var forecast = await fetch(points.properties.forecast, {
      headers: {
        Accept: "application/geo+json"
      }
    }).then(r => r.ok ? r.json() : null);
    if (!forecast) return null;
    var data = forecast.properties.periods.slice(0, 6);
    localStorage.setItem(cacheKey, JSON.stringify({
      fetchedAt: Date.now(),
      data
    }));
    return data;
  } catch {
    return null;
  }
}
async function fetchHourlyForecast() {
  try {
    var endpoint = _nwsEndpoint();
    if (!endpoint) return null;
    var cacheKey = `forecast_hourly_${FESTIVAL_CONFIG.id}`;
    var cacheRaw = localStorage.getItem(cacheKey);
    if (cacheRaw) {
      var c = JSON.parse(cacheRaw);
      if (Date.now() - c.fetchedAt < 3600000) return c.data;
    }
    var points = await fetch(endpoint, {
      headers: {
        Accept: "application/geo+json"
      }
    }).then(r => r.ok ? r.json() : null);
    if (!points?.properties?.forecastHourly) return null;
    var forecast = await fetch(points.properties.forecastHourly, {
      headers: {
        Accept: "application/geo+json"
      }
    }).then(r => r.ok ? r.json() : null);
    if (!forecast) return null;
    var data = (forecast.properties.periods || []).slice(0, 48).map(p => ({
      startTime: p.startTime,
      temperature: p.temperature,
      temperatureUnit: p.temperatureUnit,
      shortForecast: p.shortForecast,
      windSpeed: p.windSpeed,
      probabilityOfPrecipitation: p.probabilityOfPrecipitation?.value || 0
    }));
    localStorage.setItem(cacheKey, JSON.stringify({
      fetchedAt: Date.now(),
      data
    }));
    return data;
  } catch {
    return null;
  }
}
function useHourlyForecast() {
  var [hours, setHours] = React.useState(null);
  React.useEffect(() => {
    var alive = true;
    fetchHourlyForecast().then(h => {
      if (alive) setHours(h);
    });
    return () => {
      alive = false;
    };
  }, []);
  return hours;
}
function useNwsForecast() {
  var [result, setResult] = React.useState({
    periods: null,
    fromCache: false,
    fetchedAt: null
  });
  React.useEffect(() => {
    var alive = true;
    var cacheKey = `forecast_${FESTIVAL_CONFIG.id}`;
    var fromCache = false,
      fetchedAt = null;
    try {
      var raw = localStorage.getItem(cacheKey);
      if (raw) {
        var c = JSON.parse(raw);
        if (Date.now() - c.fetchedAt < 3600000) {
          fromCache = true;
          fetchedAt = c.fetchedAt;
        }
      }
    } catch {}
    fetchEdcForecast().then(p => {
      if (!alive) return;
      if (!fromCache) {
        try {
          var _raw = localStorage.getItem(cacheKey);
          if (_raw) fetchedAt = JSON.parse(_raw).fetchedAt;
        } catch {}
      }
      setResult({
        periods: p,
        fromCache,
        fetchedAt
      });
    });
    return () => {
      alive = false;
    };
  }, []);
  return result;
}
var _WEATHER_ALERT_RE = /thunderstorm|tornado|lightning|wind advisory|excessive heat|dust storm|flash flood|\bhail\b|severe weather/i;
function useWeatherAlert() {
  var [alert, setAlert] = React.useState(null);
  React.useEffect(() => {
    fetchEdcForecast().then(periods => {
      if (!periods) return;
      for (var p of periods) {
        var text = (p.shortForecast || "") + " " + (p.detailedForecast || "");
        var m = text.match(_WEATHER_ALERT_RE);
        if (m) {
          setAlert({
            shortForecast: p.shortForecast,
            keyword: m[0]
          });
          return;
        }
      }
    });
  }, []);
  return alert;
}
function pickRelevantPeriod(periods) {
  if (!periods?.length) return null;
  var now = Date.now();
  var future = periods.filter(p => new Date(p.endTime).getTime() > now);
  if (future.length) return future[0];
  return periods[0];
}
function openingDateLabel() {
  var d = FESTIVAL_CONFIG.dayDates?.[1];
  if (!d) return null;
  try {
    return new Date(Date.UTC(d.y, d.m, d.d)).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "UTC"
    });
  } catch {
    return null;
  }
}
function tonightEyebrow() {
  if (Date.now() < FESTIVAL_START_MS) {
    var when = openingDateLabel();
    return `Opening night${when ? ` · ${when}` : ""}`;
  }
  return `Tonight · Day ${NOW.day}`;
}
function TonightCard({
  state,
  setState
}) {
  var {
    periods,
    fromCache,
    fetchedAt
  } = useNwsForecast();
  var hourly = useHourlyForecast();
  var cacheAgeLabel = (() => {
    if (!fromCache || !fetchedAt) return null;
    var mins = Math.round((Date.now() - fetchedAt) / 60000);
    if (mins < 2) return null;
    return mins < 60 ? `${mins}m ago` : `${Math.round(mins / 60)}h ago`;
  })();
  var day = NOW.day;
  var sunTimes = FESTIVAL_CONFIG.sunTimes || {};
  var sun = sunTimes[day] || sunTimes[1] || {
    rise: "07:00",
    set: "19:00"
  };
  var now = Date.now();
  var isPreEvent = now < FESTIVAL_START_MS;
  var openingMs = festivalNightDate(1, (sunTimes[1] || sun).set).getTime();
  var covers = p => p && new Date(p.startTime).getTime() <= openingMs && new Date(p.endTime).getTime() > openingMs;
  var period = isPreEvent ? (periods || []).find(covers) || null : pickRelevantPeriod(periods);
  var hourlyShown = isPreEvent ? (hourly || []).filter(x => {
    var t = new Date(x.startTime).getTime();
    return t >= openingMs - 3 * 3600000 && t < openingMs + 9 * 3600000;
  }) : hourly;
  var sunsetMs = festivalNightDate(day, sun.set).getTime();
  var sunriseMs = festivalNightDate(day, sun.rise).getTime();
  var nextSun = sunTimes[day + 1] || sun;
  var nextSunsetMs = sunsetMs > now ? sunsetMs : day < 3 ? festivalNightDate(day + 1, nextSun.set).getTime() : null;
  var nextSunriseMs = sunriseMs > now ? sunriseMs : day < 3 ? festivalNightDate(day + 1, nextSun.rise).getTime() : null;
  var lastShuttleMs = FESTIVAL_CONFIG.lastShuttleHHMM ? festivalNightDate(day, FESTIVAL_CONFIG.lastShuttleHHMM).getTime() : NaN;
  var inShuttleWindow = !isPreEvent && now < lastShuttleMs && lastShuttleMs - now < 4 * 3600000;
  var shuttleMins = Math.floor((lastShuttleMs - now) / 60000);
  var shuttleUrgent = inShuttleWindow && shuttleMins < 60;
  var sunriseSet = nextSunriseMs ? fmtCountdown(nextSunriseMs - now) : null;
  var sunsetSet = nextSunsetMs ? fmtCountdown(nextSunsetMs - now) : null;
  var sunriseArtistId = (() => {
    if (!nextSunriseMs) return null;
    var d = new Date(nextSunriseMs);
    var utcH = d.getUTCHours(),
      utcM = d.getUTCMinutes();
    var pdtH = (utcH + 24 - 7) % 24;
    var sunriseDay = (() => {
      var days = Object.keys(FESTIVAL_CONFIG.dayDates || {
        1: null
      }).map(Number).sort((a, b) => a - b).map(n => festivalNightDate(n, (sunTimes[n] || sun).rise));
      var idx = days.findIndex(x => Math.abs(x.getTime() - nextSunriseMs) < 60000);
      return idx + 1;
    })();
    var target = `${pdtH.toString().padStart(2, "0")}:${utcM.toString().padStart(2, "0")}`;
    return activeLineup().find(a => a.day === sunriseDay && a.stage === (FESTIVAL_CONFIG.mainStageId || "kinetic") && toNightMin(a.start) <= toNightMin(target) && toNightMin(a.end) > toNightMin(target));
  })();
  var card = (label, value, sub, accent) => React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "np-mono",
    style: {
      color: "var(--ink-3)"
    }
  }, label), React.createElement("div", {
    style: {
      font: "700 clamp(16px, 5.4vw, 22px)/1 var(--f-data)",
      letterSpacing: "-0.01em",
      color: accent || "var(--ink)",
      marginTop: 6,
      fontVariantNumeric: "tabular-nums",
      whiteSpace: "nowrap"
    }
  }, value), sub && React.createElement("div", {
    className: "np-mono",
    style: {
      color: "var(--ink-3)",
      marginTop: 6
    }
  }, sub));
  return React.createElement("div", {
    style: {
      marginTop: 2
    }
  }, React.createElement("div", null, React.createElement("div", {
    style: {
      display: "flex",
      gap: 16,
      alignItems: "flex-start",
      padding: "6px 0 16px",
      borderBottom: "1px solid var(--line)"
    }
  }, sunsetSet && card("Sunset", fmt12(sun.set), sunsetSet ? `in ${sunsetSet}` : null), sunriseSet && card("Sunrise", fmt12(sun.rise), sunriseArtistId ? `${sunriseArtistId.name} · ${(STAGES || []).find(s => s.id === (FESTIVAL_CONFIG.mainStageId || "kinetic"))?.name || "main stage"}` : `in ${sunriseSet}`), period ? card("Weather", `${period.temperature}°${period.temperatureUnit}`, `${period.windSpeed} ${period.windDirection}`) : periods == null ? React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 80
    }
  }, React.createElement("div", {
    className: "skel-dark",
    style: {
      width: "60%",
      height: 8,
      marginBottom: 6
    }
  }), React.createElement("div", {
    className: "skel-dark",
    style: {
      width: "80%",
      height: 14,
      marginBottom: 4
    }
  }), React.createElement("div", {
    className: "skel-dark",
    style: {
      width: "50%",
      height: 8
    }
  })) : null), period && React.createElement("div", {
    className: "np-mono",
    style: {
      color: "var(--ink-3)",
      padding: "12px 0 0"
    }
  }, "NWS · ", period.name, cacheAgeLabel ? ` · cached ${cacheAgeLabel}` : ""), isPreEvent && !period && React.createElement("div", {
    className: "np-mono",
    style: {
      color: "var(--ink-3)",
      padding: "12px 0 4px"
    }
  }, "NWS forecast for ", openingDateLabel() || "opening night", " lands a week out"), hourlyShown?.length > 0 && (() => {
    var next12 = hourlyShown.slice(0, 12);
    var temps = next12.map(h => h.temperature);
    var min = Math.min(...temps),
      max = Math.max(...temps);
    var range = max - min || 1;
    var W = 280,
      H = 40;
    var points = next12.map((h, i) => {
      var x = i / (next12.length - 1) * W;
      var y = H - (h.temperature - min) / range * (H - 8) - 4;
      return `${x},${y}`;
    }).join(" ");
    var firstHour = new Date(next12[0].startTime).getHours();
    var fmtH = h => h === 0 ? "12 AM" : h < 12 ? `${h} AM` : h === 12 ? "12 PM" : `${h - 12} PM`;
    var lastHour = new Date(next12[next12.length - 1].startTime).getHours();
    return React.createElement("div", {
      style: {
        padding: "14px 0 4px"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        gap: 10,
        marginBottom: 8
      }
    }, React.createElement("span", {
      className: "np-mono",
      style: {
        color: "var(--ink-3)"
      }
    }, isPreEvent ? "Opening night, by the hour" : "Next 12h"), React.createElement("span", {
      className: "np-mono",
      style: {
        color: "var(--ink-3)",
        whiteSpace: "nowrap"
      }
    }, min, "° → ", max, "°")), React.createElement("svg", {
      viewBox: `0 0 ${W} ${H}`,
      preserveAspectRatio: "none",
      style: {
        width: "100%",
        height: H,
        display: "block"
      }
    }, React.createElement("polyline", {
      points: points,
      fill: "none",
      stroke: "var(--signal-ink)",
      strokeWidth: "1.5",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }), next12.map((h, i) => i % 3 === 0 && React.createElement("circle", {
      key: i,
      cx: i / (next12.length - 1) * W,
      cy: H - (h.temperature - min) / range * (H - 8) - 4,
      r: "1.5",
      fill: "var(--signal-ink)"
    }))), React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        marginTop: 6
      }
    }, React.createElement("span", {
      className: "np-mono",
      style: {
        color: "var(--ink-3)"
      }
    }, fmtH(firstHour)), React.createElement("span", {
      className: "np-mono",
      style: {
        color: "var(--ink-3)"
      }
    }, fmtH(lastHour))));
  })(), inShuttleWindow && React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "map"
    }),
    style: {
      marginTop: 14,
      width: "100%",
      minHeight: 44,
      background: shuttleUrgent ? "var(--acc)" : "transparent",
      border: shuttleUrgent ? "none" : "1px solid var(--line-2)",
      color: shuttleUrgent ? "var(--on-acc)" : "var(--ink)",
      borderRadius: "var(--rad-sm)",
      padding: "10px 12px",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      font: "700 10px/1.2 var(--f-data)",
      letterSpacing: "0.13em",
      textTransform: "uppercase",
      textAlign: "left"
    }
  }, React.createElement("span", null, "Last shuttle to Strip"), React.createElement("span", {
    style: {
      color: shuttleUrgent ? "inherit" : "var(--sun)"
    }
  }, shuttleMins > 0 ? `${shuttleMins} MIN` : "DEPARTED")), !inShuttleWindow && sunriseArtistId && !isPreEvent && React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "home",
      artist: sunriseArtistId.id
    }),
    style: {
      marginTop: 14,
      width: "100%",
      background: "rgba(var(--ink-rgb),0.06)",
      border: "1px solid rgba(var(--ink-rgb),0.18)",
      color: "var(--ink)",
      borderRadius: 10,
      padding: "9px 12px",
      cursor: "pointer",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      fontFamily: "Geist Mono, monospace",
      fontSize: 10,
      letterSpacing: 1.2,
      fontWeight: 600,
      textAlign: "left"
    }
  }, React.createElement("span", null, "🌅  SUNRISE SET · ", sunriseArtistId.name.toUpperCase()), React.createElement("span", {
    style: {
      color: "var(--signal-ink)"
    }
  }, sunriseSet))));
}
function preEventCountdown(savedIds) {
  var now = Date.now();
  if (now >= FESTIVAL_START_MS) return null;
  var targetMs = FESTIVAL_START_MS;
  if (FESTIVAL_CONFIG.weekendStartMs) {
    var saved = (savedIds || []).map(id => ARTISTS.find(a => a.id === id)).filter(Boolean);
    var w2Count = saved.filter(a => a.weekend === "W2").length;
    var w1Count = saved.filter(a => a.weekend === "W1").length;
    if (w2Count > w1Count) targetMs = FESTIVAL_CONFIG.weekendStartMs.W2 || targetMs;else if (w1Count > 0) targetMs = FESTIVAL_CONFIG.weekendStartMs.W1 || targetMs;
  }
  var diff = targetMs - now;
  if (diff <= 0) return null;
  return {
    days: Math.floor(diff / 86400000),
    hours: Math.floor(diff / 3600000 % 24),
    mins: Math.floor(diff / 60000 % 60),
    secs: Math.floor(diff / 1000 % 60),
    weekend: FESTIVAL_CONFIG.weekendStartMs ? targetMs === FESTIVAL_CONFIG.weekendStartMs?.W2 ? "W2" : "W1" : null,
    calDays: (() => {
      if (typeof _calendarDaysUntil !== "function") return null;
      var ymd = null;
      try {
        if (FESTIVAL_CONFIG.tz) ymd = new Intl.DateTimeFormat("en-CA", {
          timeZone: FESTIVAL_CONFIG.tz,
          year: "numeric",
          month: "2-digit",
          day: "2-digit"
        }).format(targetMs);
      } catch (e) {
        ymd = null;
      }
      return ymd ? _calendarDaysUntil(ymd, now) : null;
    })(),
    targetMs
  };
}
var _SKY_FALLBACK_MS = 90 * 86400000;
function skyFillStartMs(targetMs) {
  var announced = FESTIVAL_CONFIG.lineupAnnouncedMs;
  if (typeof announced === "number" && announced < targetMs) return announced;
  return targetMs - _SKY_FALLBACK_MS;
}
function _hhmmMin(s) {
  var parts = String(s || "").split(":").map(Number);
  if (parts.length < 2 || parts.some(n => !isFinite(n))) return null;
  return parts[0] * 60 + parts[1];
}
function festivalSunGeometry() {
  var st = FESTIVAL_CONFIG.sunTimes && FESTIVAL_CONFIG.sunTimes[1];
  if (!st) return null;
  var riseMin = _hhmmMin(st.rise);
  var setMin = _hhmmMin(st.set);
  if (riseMin == null || setMin == null || setMin <= riseMin) return null;
  var daylightMin = setMin - riseMin;
  var local = new Date(FESTIVAL_START_MS + (FESTIVAL_CONFIG.utcOffsetHours || 0) * 3600000);
  var gatesMin = local.getUTCHours() * 60 + local.getUTCMinutes();
  var gatesFrac = Math.max(0.08, Math.min(0.92, (gatesMin - riseMin) / daylightMin));
  return {
    daylightMin,
    gatesFrac,
    riseMin
  };
}
function beforeFestivalSunrise(now) {
  var geo = festivalSunGeometry();
  if (!geo) return true;
  var local = new Date(now + (FESTIVAL_CONFIG.utcOffsetHours || 0) * 3600000);
  return local.getUTCHours() * 60 + local.getUTCMinutes() < geo.riseMin;
}
function festivalAccent() {
  var e = (typeof FESTIVALS_REGISTRY !== "undefined" ? FESTIVALS_REGISTRY : []).find(f => f && f.config && f.config.id === FESTIVAL_CONFIG.id);
  return e && e.accent || null;
}
var _SKY_STARS = [[0.073, 18], [0.193, 34], [0.320, 12], [0.437, 40], [0.560, 21], [0.680, 33], [0.793, 15], [0.893, 38], [0.147, 52], [0.497, 60], [0.943, 55]];
function FestivalSkyBand({
  accent,
  progress,
  preDawn
}) {
  var uid = React.useId().replace(/[^a-zA-Z0-9]/g, "");
  var idSky = `fcSky${uid}`,
    idGround = `fcGround${uid}`,
    idSun = `fcSun${uid}`;
  var hostRef = React.useRef(null);
  var [bandW, setBandW] = React.useState(375);
  React.useLayoutEffect(() => {
    var el = hostRef.current;
    if (!el) return;
    var read = () => setBandW(Math.max(240, Math.round(el.clientWidth || 375)));
    read();
    if (typeof ResizeObserver === "undefined") return;
    var ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  var geo = festivalSunGeometry();
  var mainStage = STAGES.find(s => s.id === FESTIVAL_CONFIG.mainStageId);
  var stageColor = mainStage && mainStage.color || accent;
  var sky = festivalAccent() || accent;
  var W = bandW,
    H = 120,
    HORIZON = 104;
  var lift = geo ? Math.max(0.55, Math.min(1.15, geo.daylightMin / 720)) : 0.9;
  var arcX = x => 22 + x * (W - 44);
  var arcY = x => HORIZON - Math.sin(Math.PI * x) * 66 * lift;
  var gates = geo ? geo.gatesFrac : null;
  var sunAt = gates == null ? null : preDawn ? 0 : gates * progress;
  var px = sunAt == null ? 0 : arcX(sunAt);
  var py = sunAt == null ? 0 : preDawn ? HORIZON + 12 : arcY(sunAt);
  var rigFrac = gates != null && gates >= 0.5 ? 0.22 : 0.78;
  var rig = arcX(rigFrac);
  var starOpacity = preDawn ? 0.1 : Math.max(0.12, 0.75 * (1 - progress));
  var glow = preDawn ? 0.34 : 0.28 + 0.5 * progress;
  var zenith = preDawn ? "#05040a" : "#130d14";
  var ease = "opacity 700ms ease, transform 700ms ease";
  var path = Array.from({
    length: 25
  }, (_, i) => {
    var x = i / 24;
    return `${i ? "L" : "M"}${arcX(x).toFixed(1)},${arcY(x).toFixed(1)}`;
  }).join(" ");
  return React.createElement("div", {
    ref: hostRef,
    style: {
      width: "100%",
      lineHeight: 0
    }
  }, React.createElement("svg", {
    viewBox: `0 0 ${W} ${H}`,
    width: "100%",
    height: H,
    preserveAspectRatio: "none",
    "aria-hidden": "true",
    style: {
      display: "block"
    }
  }, React.createElement("defs", null, React.createElement("linearGradient", {
    id: idSky,
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: zenith
  }), preDawn && React.createElement("stop", {
    offset: "72%",
    stopColor: zenith
  }), React.createElement("stop", {
    offset: preDawn ? "90%" : "62%",
    stopColor: sky,
    stopOpacity: glow * (preDawn ? 0.10 : 0.22)
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: sky,
    stopOpacity: glow * (preDawn ? 1.1 : 0.65)
  })), React.createElement("linearGradient", {
    id: idGround,
    x1: "0",
    y1: "0",
    x2: "0",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#0b0812"
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: "#1f1517"
  })), React.createElement("radialGradient", {
    id: idSun
  }, React.createElement("stop", {
    offset: "0%",
    stopColor: "#fff8e6"
  }), React.createElement("stop", {
    offset: "55%",
    stopColor: sky
  }), React.createElement("stop", {
    offset: "100%",
    stopColor: sky,
    stopOpacity: "0"
  }))), React.createElement("rect", {
    x: "0",
    y: "0",
    width: W,
    height: HORIZON,
    fill: zenith
  }), React.createElement("rect", {
    x: "0",
    y: "0",
    width: W,
    height: HORIZON,
    fill: `url(#${idSky})`
  }), React.createElement("rect", {
    x: "0",
    y: HORIZON,
    width: W,
    height: H - HORIZON,
    fill: `url(#${idGround})`
  }), _SKY_STARS.map(([sf, sy], i) => React.createElement("circle", {
    key: i,
    cx: (sf * W).toFixed(1),
    cy: sy,
    r: i % 3 === 0 ? 1.1 : 0.8,
    fill: "var(--ink)",
    opacity: starOpacity * (i % 2 ? 0.7 : 1),
    style: {
      transition: ease
    }
  })), gates != null && React.createElement(React.Fragment, null, React.createElement("path", {
    d: path,
    fill: "none",
    stroke: "var(--ink)",
    strokeOpacity: "0.13",
    strokeWidth: "1",
    strokeDasharray: "2 5"
  }), React.createElement("circle", {
    cx: arcX(gates),
    cy: arcY(gates),
    r: "9",
    fill: "none",
    stroke: sky,
    strokeOpacity: "0.5",
    strokeWidth: "1",
    strokeDasharray: "2 3"
  })), React.createElement("line", {
    x1: "0",
    y1: HORIZON,
    x2: W,
    y2: HORIZON,
    stroke: sky,
    strokeOpacity: "0.7",
    strokeWidth: "1"
  }), React.createElement("g", {
    stroke: stageColor,
    fill: "none",
    strokeLinecap: "round"
  }, React.createElement("g", {
    opacity: 0.35 + 0.35 * progress,
    style: {
      transition: ease
    }
  }, React.createElement("line", {
    x1: rig - 26,
    y1: HORIZON,
    x2: rig - 26,
    y2: HORIZON - 26,
    strokeWidth: "2"
  }), React.createElement("line", {
    x1: rig + 26,
    y1: HORIZON,
    x2: rig + 26,
    y2: HORIZON - 26,
    strokeWidth: "2"
  }), React.createElement("path", {
    d: `M${rig - 26},${HORIZON - 26} L${rig - 34},${HORIZON - 58}`,
    strokeWidth: "1",
    strokeOpacity: "0.35"
  }), React.createElement("path", {
    d: `M${rig + 26},${HORIZON - 26} L${rig + 34},${HORIZON - 58}`,
    strokeWidth: "1",
    strokeOpacity: "0.35"
  })), React.createElement("g", {
    opacity: progress >= 0.4 ? 0.75 : 0,
    style: {
      transition: ease
    }
  }, React.createElement("line", {
    x1: rig - 26,
    y1: HORIZON - 26,
    x2: rig + 26,
    y2: HORIZON - 26,
    strokeWidth: "2"
  }), React.createElement("line", {
    x1: rig - 12,
    y1: HORIZON,
    x2: rig - 12,
    y2: HORIZON - 26,
    strokeWidth: "1"
  }), React.createElement("line", {
    x1: rig + 12,
    y1: HORIZON,
    x2: rig + 12,
    y2: HORIZON - 26,
    strokeWidth: "1"
  })), React.createElement("g", {
    opacity: progress >= 0.8 ? 1 : 0,
    style: {
      transition: ease
    }
  }, React.createElement("path", {
    d: `M${rig - 30},${HORIZON - 26} Q${rig},${HORIZON - 46} ${rig + 30},${HORIZON - 26}`,
    strokeWidth: "2"
  }), React.createElement("circle", {
    cx: rig,
    cy: HORIZON - 30,
    r: "16",
    fill: stageColor,
    fillOpacity: "0.16",
    stroke: "none"
  }))), sunAt != null && React.createElement("g", {
    style: {
      transition: ease
    },
    transform: `translate(${px.toFixed(1)},${py.toFixed(1)})`
  }, React.createElement("circle", {
    r: preDawn ? 26 : 18,
    fill: `url(#${idSun})`,
    opacity: preDawn ? 0.7 : 0.25 + 0.55 * progress
  }), !preDawn && React.createElement("circle", {
    r: "6.5",
    fill: "var(--ink)",
    opacity: 0.55 + 0.45 * progress
  }))));
}
function useTick(intervalMs) {
  var [t, setT] = React.useState(0);
  React.useEffect(() => {
    var id = setInterval(() => setT(t => t + 1), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return t;
}
var _WALK_MIN = {
  "basspod,bionic": 13,
  "basspod,circuit": 8,
  "basspod,cosmic": 11,
  "basspod,kinetic": 8,
  "basspod,neon": 12,
  "basspod,quantum": 12,
  "basspod,stereo": 10,
  "basspod,waste": 8,
  "bionic,circuit": 18,
  "bionic,cosmic": 8,
  "bionic,kinetic": 9,
  "bionic,neon": 15,
  "bionic,quantum": 12,
  "bionic,stereo": 6,
  "bionic,waste": 9,
  "circuit,cosmic": 15,
  "circuit,kinetic": 20,
  "circuit,neon": 7,
  "circuit,quantum": 11,
  "circuit,stereo": 14,
  "circuit,waste": 12,
  "cosmic,kinetic": 13,
  "cosmic,neon": 16,
  "cosmic,quantum": 16,
  "cosmic,stereo": 8,
  "cosmic,waste": 9,
  "kinetic,neon": 12,
  "kinetic,quantum": 7,
  "kinetic,stereo": 10,
  "kinetic,waste": 8,
  "neon,quantum": 9,
  "neon,stereo": 12,
  "neon,waste": 15,
  "quantum,stereo": 9,
  "quantum,waste": 16,
  "stereo,waste": 9
};
function stageWalkMinutes(fromId, toId, festivalId) {
  if (fromId === toId) return 0;
  var fid = festivalId || (typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG ? FESTIVAL_CONFIG.id : null);
  if (fid !== WALK_TABLE_FESTIVAL_ID) return null;
  if (typeof geometryVerifiedFor !== "function" || !geometryVerifiedFor(fid)) return null;
  var key = fromId < toId ? `${fromId},${toId}` : `${toId},${fromId}`;
  return _WALK_MIN[key] != null ? _WALK_MIN[key] : null;
}
function liveAcrossStages() {
  var night = NOW.night;
  var now = toNightMin(NOW.time);
  return STAGES.map(s => {
    var live = activeLineup().find(a => a.stage === s.id && isSetLive(a));
    var upcoming = !live && night != null ? activeLineup().filter(a => a.stage === s.id && a.day === night && a.start && toNightMin(a.start) > now).sort((a, b) => toNightMin(a.start) - toNightMin(b.start))[0] || null : null;
    var minsUntil = upcoming ? toNightMin(upcoming.start) - now : null;
    return {
      stage: s,
      artist: live,
      upcoming,
      minsUntil
    };
  });
}
function savedUntimedTonight(savedIds) {
  return NOW.night == null ? [] : activeLineup(savedIds).filter(a => savedIds.includes(a.id) && !a.start && a.day === NOW.night);
}
function tonightStartsAt() {
  var n = NOW.night;
  if (n == null) return null;
  var first = activeLineup().filter(a => a.day === n && a.start).sort((a, b) => toNightMin(a.start) - toNightMin(b.start))[0];
  var gates = new Date((FESTIVAL_CONFIG.startMs || 0) + (FESTIVAL_CONFIG.utcOffsetHours || 0) * 3600000).toISOString().slice(11, 16);
  var t = first ? first.start : FESTIVAL_CONFIG.hours?.open || gates;
  return t && toNightMin(t) > toNightMin(NOW.time) ? fmt12(t) : null;
}
function buildTonightsPlan(state) {
  var night = NOW.night;
  if (night == null) return [];
  var nowMin = toNightMin(NOW.time);
  var saved = savedInLineup(state.saved);
  var lineup = activeLineup(saved);
  var sets = saved.map(id => lineup.find(a => a.id === id)).filter(a => a && a.day === night && a.start).sort((x, y) => toNightMin(attendWindow(x, undefined, state.saved).start) - toNightMin(attendWindow(y, undefined, state.saved).start) || toNightMin(x.start) - toNightMin(y.start));
  return sets.map((a, i) => {
    var prev = sets[i - 1];
    var walk = prev ? stageWalkMinutes(prev.stage, a.stage) : 0;
    var win = attendWindow(a, undefined, state.saved);
    var startMin = toNightMin(win.start);
    var endMin = toNightMin(win.end);
    var minsUntil = startMin - nowMin;
    var isLive = win.partial ? nowMin >= startMin && nowMin < endMin : isSetLive(a);
    var isPast = nowMin >= endMin;
    var known = walk != null && walk > 0;
    var leaveBy = known ? startMin - walk : null;
    var prevEnd = prev ? toNightMin(attendWindow(prev, undefined, state.saved).end) : null;
    var tight = !!prev && known && startMin - prevEnd < walk;
    var clashes = sets.slice(0, i).filter(b => setsClash(b, a, undefined, state.saved));
    var conflict = clashes.length > 0;
    var accepted = !conflict && sets.slice(0, i).some(b => setsOverlapAccepted(b, a, undefined, state.saved));
    return {
      artist: a,
      prev,
      walk,
      minsUntil,
      isLive,
      isPast,
      leaveBy,
      tight,
      conflict,
      clashes,
      accepted,
      win
    };
  });
}
function computeAlerts(savedIds, day, timeStr) {
  var remindIds = reminderSetIds(savedIds || []);
  if (!remindIds.length) return [];
  savedIds = savedIds || [];
  var nowMin = toNightMin(timeStr);
  var byTime = (a, b) => toNightMin(a.start) - toNightMin(b.start);
  var lineup = activeLineup(savedIds);
  var todaySaved = lineup.filter(a => a.day === day && savedIds.includes(a.id)).sort(byTime);
  var todayRemind = lineup.filter(a => a.day === day && remindIds.includes(a.id)).sort(byTime);
  var out = [];
  var _loop = function (a) {
    var win = savedIds.includes(a.id) ? attendWindow(a, undefined, savedIds) : {
      start: a.start,
      end: a.end,
      partial: false
    };
    var late = win.partial && win.start !== a.start;
    var minsAway = toNightMin(win.start) - nowMin;
    if (minsAway > 0 && minsAway <= 30) {
      var stage = STAGES.find(st => st.id === a.stage);
      out.push({
        id: `remind_${a.id}`,
        kind: "reminder",
        title: late ? `${a.name}: you arrive in ${minsAway} min` : `${a.name} in ${minsAway} min`,
        body: `${stage?.name || a.stage} · ${late ? `you arrive ${fmt12(win.start)}` : fmt12(a.start)}`,
        time: timeStr,
        unread: true
      });
    }
  };
  for (var a of todayRemind) {
    _loop(a);
  }
  for (var i = 0; i < todaySaved.length; i++) for (var j = i + 1; j < todaySaved.length; j++) {
    var _a = todaySaved[i],
      b = todaySaved[j];
    if (setsClash(_a, b, undefined, savedIds)) {
      var wa = attendWindow(_a, undefined, savedIds).start,
        wb = attendWindow(b, undefined, savedIds).start;
      out.push({
        id: `conflict_${_a.id}_${b.id}`,
        kind: "conflict",
        title: "Schedule conflict",
        body: `${_a.name} and ${b.name} overlap at ${toNightMin(wb) >= toNightMin(wa) ? wb : wa}.`,
        time: timeStr,
        unread: true
      });
    }
  }
  return out;
}
function PostFestivalRecap({
  state,
  setState
}) {
  var savedIds = savedInLineup(state.saved);
  var byDay = festivalDayNums().map(day => ({
    day,
    meta: FESTIVAL_CONFIG.dayDates[day],
    artists: ARTISTS.filter(a => a.day === day && savedIds.includes(a.id)).sort((a, b) => compareSetsByTime(a, b, STAGES))
  })).filter(d => d.artists.length);
  return React.createElement("div", {
    style: {
      display: "grid",
      gap: 16
    }
  }, window.HomeMemoriesStrip && React.createElement(window.HomeMemoriesStrip, {
    state,
    setState
  }), byDay.length > 0 && React.createElement("div", {
    className: "duo-card",
    "data-duo-recap": true,
    style: {
      padding: "16px 16px 6px"
    }
  }, React.createElement(DuoSect, {
    title: "Your saved sets",
    right: React.createElement("span", {
      className: "duo-data-s duo-ink3"
    }, savedIds.length, " SETS")
  }), byDay.map(({
    day,
    meta,
    artists
  }) => React.createElement("div", {
    key: day,
    style: {
      marginTop: 14
    }
  }, React.createElement("div", {
    className: "duo-label duo-acc",
    style: {
      marginBottom: 4
    }
  }, meta.name, " · ", _MON[meta.m], " ", meta.d), artists.map((a, i) => {
    var stage = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
    return React.createElement("button", {
      key: a.id,
      className: `duo-press${i ? " duo-hair" : ""}`,
      onClick: () => setState({
        ...state,
        tab: "home",
        artist: a.id
      }),
      "aria-label": setTimesUnconfirmed(a) ? `${a.name}, ${stage.name}, set times unconfirmed` : !a.start ? `${a.name}, set time not published` : `${a.name}, ${stage.name}, ${fmt12(a.start)} to ${fmt12(a.end)}`,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "10px 0",
        minHeight: 44
      }
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 40
    }), React.createElement("span", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("span", {
      className: "duo-headline duo-name",
      style: {
        display: "block"
      }
    }, actDisplayName(a.name)), React.createElement("span", {
      className: "duo-data-s duo-ink3",
      style: {
        display: "block",
        marginTop: 3
      }
    }, React.createElement("span", {
      className: "np-pair"
    }, (a.start || a.stage) && React.createElement("span", null, stage.name.toUpperCase()), React.createElement("span", null, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED.toUpperCase() : !a.start ? "SET TIME NOT PUBLISHED" : React.createElement(React.Fragment, null, fmt12(a.start), "–", fmt12(a.end)))))));
  })))), savedIds.length === 0 && React.createElement("div", {
    className: "duo-card",
    style: {
      padding: 16
    }
  }, React.createElement(DuoSect, {
    title: "Your saved sets"
  }), React.createElement("p", {
    className: "duo-body duo-ink2",
    style: {
      margin: "10px 0 0"
    }
  }, "No saved sets this time. Next year, start planning early.")));
}
function DayStrip({
  value,
  onChange,
  hasYesterday,
  hasUpcoming
}) {
  var tabs = [{
    id: "yesterday",
    label: "YESTERDAY",
    enabled: hasYesterday
  }, {
    id: "today",
    label: "TODAY",
    enabled: true
  }, {
    id: "upcoming",
    label: "UPCOMING",
    enabled: hasUpcoming
  }];
  return React.createElement("div", {
    style: {
      display: "flex",
      gap: 0,
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      borderRadius: 999,
      padding: 3
    }
  }, tabs.map(t => {
    var active = value === t.id;
    return React.createElement("button", {
      key: t.id,
      onClick: () => t.enabled && onChange(t.id),
      disabled: !t.enabled,
      className: "mono",
      style: {
        flex: 1,
        padding: "8px 6px",
        background: active ? "var(--ember)" : "transparent",
        color: active ? "var(--on-ember)" : t.enabled ? "var(--muted)" : "var(--text-3)",
        border: "none",
        borderRadius: 999,
        cursor: t.enabled ? "pointer" : "default",
        fontFamily: "Geist Mono, monospace",
        fontSize: 10,
        letterSpacing: 1.3,
        fontWeight: 700,
        transform: active ? "scale(1)" : "scale(0.95)",
        transition: "all 0.25s var(--ease-spring)"
      }
    }, t.label);
  }));
}
function F1TonightHero({
  state,
  setState,
  parallax = 0
}) {
  var now = Date.now();
  var isPreEvent = now < FESTIVAL_START_MS;
  var isPostEvent = now > FESTIVAL_END_MS;
  var day = NOW.day;
  var dayMeta = FESTIVAL_CONFIG.dayDates[day];
  var savedIds = savedInLineup(state.saved);
  var live = (() => {
    if (isPreEvent || isPostEvent) return null;
    var nowMin = toNightMin(NOW.time);
    var allLive = activeLineup().filter(a => isSetLive(a));
    return allLive.find(a => a.stage === FESTIVAL_CONFIG.mainStageId) || [...allLive].sort((a, b) => (b.tier || 0) - (a.tier || 0))[0] || null;
  })();
  var headliner = (() => {
    var savedTonight = activeLineup().filter(a => a.day === day && savedIds.includes(a.id)).sort((a, b) => (b.tier || 0) - (a.tier || 0) || toNightMin(b.end) - toNightMin(b.start) - (toNightMin(a.end) - toNightMin(a.start)));
    if (savedTonight.length) return savedTonight[0];
    return [...activeLineup()].filter(a => a.day === day).sort((a, b) => (b.tier || 0) - (a.tier || 0))[0] || null;
  })();
  var spotlight = (() => {
    if (!isPreEvent) return null;
    var headliners = ARTISTS.filter(a => a.tier === 3).sort((a, b) => a.id.localeCompare(b.id));
    if (!headliners.length) return null;
    var dayIndex = Math.floor(Date.now() / 86400000) % headliners.length;
    return headliners[dayIndex];
  })();
  var featured = live || headliner || spotlight;
  var stage = featured ? STAGES.find(s => s.id === featured.stage) : null;
  var stageAccent = stage?.color || "var(--ember)";
  var accent = now < FESTIVAL_START_MS && festivalAccent() || stageAccent;
  var photo = getPermanentArtistImage(featured?.name || "")?.url;
  var preCd = isPreEvent ? preEventCountdown(savedIds) : null;
  var preDawn = !!preCd && preCd.days === 0 && beforeFestivalSunrise(now);
  var skyProgress = (() => {
    if (!preCd) return 1;
    var from = skyFillStartMs(preCd.targetMs);
    var span = preCd.targetMs - from;
    if (!(span > 0)) return 1;
    return Math.max(0, Math.min(1, (now - from) / span));
  })();
  var firstSetMs = dayMeta && !isPreEvent && !isPostEvent ? (() => {
    var todays = activeLineup().filter(a => a.day === day && setTimingMin(a)).sort((x, y) => toNightMin(x.start) - toNightMin(y.start));
    var first = todays[0];
    if (!first) return null;
    return festivalNightDate(day, first.start).getTime();
  })() : null;
  var beforeFirstSet = !isPreEvent && !isPostEvent && firstSetMs && now < firstSetMs;
  var doorsLabel = beforeFirstSet ? fmtCountdown(firstSetMs - now) : null;
  var phase = isPreEvent ? "pre" : live ? "live" : beforeFirstSet ? "doors" : "between";
  return React.createElement("div", {
    style: {
      background: "linear-gradient(160deg, var(--paper) 0%, var(--paper) 60%, var(--paper) 100%)",
      borderRadius: 16,
      padding: 0,
      marginBottom: 18,
      color: "var(--ink)",
      position: "relative",
      overflow: "hidden",
      border: `1px solid ${accent}55`
    }
  }, React.createElement("div", {
    style: {
      height: 4,
      background: accent
    }
  }), photo && React.createElement("div", {
    style: {
      position: "absolute",
      top: 4,
      left: 0,
      right: 0,
      bottom: -20,
      backgroundImage: `url(${photo})`,
      backgroundSize: "cover",
      backgroundPosition: "center 18%",
      opacity: phase === "pre" ? 0.22 : 0.32,
      transform: `translateY(${-parallax * 0.3}px) scale(1.08)`,
      willChange: "transform"
    }
  }), React.createElement("div", {
    style: {
      position: "absolute",
      top: 4,
      left: 0,
      right: 0,
      bottom: 0,
      background: phase === "pre" ? `linear-gradient(180deg, rgba(26,18,13,0.6) 0%, rgba(26,18,13,0.85) 100%)` : `radial-gradient(120% 80% at 80% 0%, ${accent}30, transparent 55%), linear-gradient(180deg, transparent 30%, rgba(0,0,0,0.55) 100%)`,
      pointerEvents: "none"
    }
  }), React.createElement("div", {
    style: {
      position: "relative",
      padding: "16px 18px 18px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 14
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.8,
      color: accent,
      fontWeight: 800
    }
  }, phase === "pre" ? `${FESTIVAL_CONFIG.brand.toUpperCase()} ${FESTIVAL_CONFIG.year}` : phase === "live" ? `● LIVE · ${stage?.name?.toUpperCase() || ""}` : `TONIGHT · ${dayMeta?.name?.toUpperCase() || "DAY " + day}`), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: "var(--text-3)",
      fontWeight: 600
    }
  }, phase === "pre" ? FESTIVAL_CONFIG.dates.toUpperCase() : `NIGHT ${day} / ${DAYS.length}`)), phase === "pre" && React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      margin: "-2px -18px 16px"
    }
  }, React.createElement(FestivalSkyBand, {
    accent: accent,
    progress: skyProgress,
    preDawn: preDawn
  })), React.createElement("div", {
    style: {
      fontSize: 28,
      lineHeight: 0.96,
      letterSpacing: -0.5,
      marginBottom: 6,
      fontWeight: 600
    }
  }, FESTIVAL_CONFIG.dayDates[1]?.short, " · ", React.createElement("span", {
    className: "serif",
    style: {
      fontStyle: "italic",
      fontWeight: 400,
      color: accent
    }
  }, FESTIVAL_CONFIG.brand)), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-2)",
      lineHeight: 1.4,
      marginBottom: spotlight ? 16 : 0
    }
  }, preCd && preCd.days === 0 ? `gates in ${preCd.hours}h ${preCd.mins}m${preDawn ? " — sleep." : "."}` : `${FESTIVAL_CONFIG.locationShort} · gates open ${FESTIVAL_CONFIG.dayDates[1]?.name || "Friday"}.`), spotlight && (() => {
    var sStage = STAGES.find(s => s.id === spotlight.stage);
    return React.createElement("button", {
      onClick: () => setState({
        ...state,
        artist: spotlight.id
      }),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        width: "100%",
        padding: "10px 12px",
        borderRadius: 12,
        background: `rgba(var(--ink-rgb),0.06)`,
        border: `1px solid ${sStage?.color || accent}33`,
        cursor: "pointer",
        textAlign: "left",
        color: "var(--ink)"
      }
    }, React.createElement(ArtistSwatch, {
      artist: spotlight,
      size: 44
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1.6,
        color: sStage?.color || accent,
        fontWeight: 800,
        marginBottom: 3
      }
    }, "ARTIST OF THE DAY"), React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 20,
        lineHeight: 1,
        letterSpacing: -0.3,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, spotlight.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 0.8,
        color: "var(--text-3)",
        marginTop: 3
      }
    }, sStage?.name?.toUpperCase() || "", " · DAY ", spotlight.day, " · ", fmt12(spotlight.start))), React.createElement("div", {
      style: {
        color: "var(--text-3)",
        fontSize: 16,
        flexShrink: 0
      }
    }, "→"));
  })()), phase === "live" && featured && React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 7,
      marginBottom: 10
    }
  }, React.createElement("span", {
    style: {
      width: 7,
      height: 7,
      borderRadius: 7,
      background: accent,
      boxShadow: `0 0 0 4px ${accent}33`,
      animation: "pulse 1.6s ease-in-out infinite"
    }
  }), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.6,
      color: "var(--text-2)",
      fontWeight: 600
    }
  }, "NOW · ", featured.genre.toUpperCase())), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 34,
      lineHeight: 0.95,
      letterSpacing: -0.4,
      marginBottom: 6
    }
  }, featured.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.4,
      color: "var(--text-2)",
      marginBottom: 14
    }
  }, fmt12(featured.start), " – ", fmt12(featured.end)), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "map",
      focusStage: featured.stage
    }),
    style: homeBtn("solid")
  }, "Navigate"), React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "home",
      artist: featured.id
    }),
    style: homeBtn("ghost")
  }, "Details"))), phase === "doors" && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 0.96,
      letterSpacing: -0.4,
      marginBottom: 6
    }
  }, dayMeta?.name || "Day " + day, " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: accent
    }
  }, "Night")), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      gap: 10,
      marginBottom: 14,
      padding: "8px 12px",
      borderRadius: 10,
      background: "rgba(var(--ink-rgb),0.06)",
      border: "1px solid rgba(var(--ink-rgb),0.12)"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: accent,
      fontWeight: 800
    }
  }, "DOORS IN"), React.createElement("div", {
    style: {
      fontFamily: "Geist Mono, monospace",
      fontSize: 20,
      fontWeight: 600,
      color: "var(--ink)",
      letterSpacing: 0.5,
      fontVariantNumeric: "tabular-nums",
      marginLeft: "auto"
    }
  }, doorsLabel || "SOON")), featured && React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "home",
      artist: featured.id
    }),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      background: "rgba(var(--ink-rgb),0.06)",
      border: "1px solid rgba(var(--ink-rgb),0.14)",
      borderRadius: 12,
      padding: "10px 12px",
      cursor: "pointer",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      width: 3,
      alignSelf: "stretch",
      background: accent,
      borderRadius: 3,
      minHeight: 36
    }
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: accent,
      fontWeight: 700
    }
  }, savedIds.includes(featured.id) ? "YOUR HEADLINER" : "TONIGHT'S HEADLINER"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.05,
      marginTop: 2
    }
  }, featured.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--text-3)",
      marginTop: 2
    }
  }, stage?.short || "", " · ", fmt12(featured.start))))), phase === "between" && React.createElement(React.Fragment, null, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 28,
      lineHeight: 0.96,
      letterSpacing: -0.4,
      marginBottom: 6
    }
  }, "Stage ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: accent
    }
  }, "changeover")), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--text-2)",
      lineHeight: 1.4,
      marginBottom: 12
    }
  }, "Decks are quiet between sets — your next pick is queued below."), featured && React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "home",
      artist: featured.id
    }),
    style: {
      display: "flex",
      alignItems: "center",
      gap: 12,
      width: "100%",
      background: "rgba(var(--ink-rgb),0.06)",
      border: "1px solid rgba(var(--ink-rgb),0.14)",
      borderRadius: 12,
      padding: "10px 12px",
      cursor: "pointer",
      textAlign: "left",
      color: "var(--ink)"
    }
  }, React.createElement("div", {
    style: {
      width: 3,
      alignSelf: "stretch",
      background: accent,
      borderRadius: 3,
      minHeight: 36
    }
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: accent,
      fontWeight: 700
    }
  }, "UP NEXT TONIGHT"), React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22,
      lineHeight: 1.05,
      marginTop: 2
    }
  }, featured.name), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--text-3)",
      marginTop: 2
    }
  }, stage?.short || "", " · ", fmt12(featured.start)))))));
}
function LastNightRecap({
  state,
  setState
}) {
  var day = NOW.day;
  var prevDay = day - 1;
  if (prevDay < 1 || prevDay > 3) return null;
  var meta = FESTIVAL_CONFIG.dayDates[prevDay];
  var savedIds = savedInLineup(state.saved);
  var score = a => {
    var dur = Math.max(20, toNightMin(a.end) - toNightMin(a.start));
    return (a.tier || 1) * 100 + dur;
  };
  var yoursLastNight = activeLineup().filter(a => a.day === prevDay && savedIds.includes(a.id)).sort((a, b) => score(b) - score(a));
  var podiumSource = yoursLastNight.length ? yoursLastNight : activeLineup().filter(a => a.day === prevDay).sort((a, b) => score(b) - score(a));
  var top3 = podiumSource.slice(0, 3);
  if (!top3.length) return null;
  var setsCaught = yoursLastNight.length;
  var totalMin = yoursLastNight.reduce((sum, a) => sum + Math.max(0, toNightMin(a.end) - toNightMin(a.start)), 0);
  var stageCounts = yoursLastNight.reduce((acc, a) => {
    acc[a.stage] = (acc[a.stage] || 0) + 1;
    return acc;
  }, {});
  var topStageId = Object.entries(stageCounts).sort((x, y) => y[1] - x[1])[0]?.[0];
  var topStage = topStageId ? STAGES.find(s => s.id === topStageId) : null;
  var PodiumRow = ({
    artist,
    place
  }) => {
    var stage = STAGES.find(s => s.id === artist.stage);
    var heights = {
      1: 78,
      2: 60,
      3: 48
    };
    var colors = {
      1: "var(--ember)",
      2: "var(--flare)",
      3: "var(--horizon)"
    };
    return React.createElement("button", {
      onClick: () => setState({
        ...state,
        tab: "home",
        artist: artist.id
      }),
      style: {
        flex: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "stretch",
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        textAlign: "left"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.4,
        color: colors[place],
        fontWeight: 800,
        marginBottom: 4
      }
    }, place === 1 ? "1ST · HEADLINER" : place === 2 ? "2ND" : "3RD"), React.createElement("div", {
      style: {
        height: heights[place],
        background: place === 1 ? "var(--signal)" : "var(--paper-3)",
        borderRadius: 10,
        padding: "8px 10px",
        color: "var(--ink)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end"
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: place === 1 ? 17 : 13,
        lineHeight: 1.05,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, artist.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--text-2)",
        marginTop: 2
      }
    }, stage?.short || "", " · ", fmt12(artist.start))));
  };
  return React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 32,
      lineHeight: 0.95,
      letterSpacing: -0.4,
      marginBottom: 4
    }
  }, meta?.name || "Day " + prevDay, " ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--ember-ink)"
    }
  }, "Night")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.4,
      color: "var(--muted)",
      fontWeight: 600,
      marginBottom: 14
    }
  }, meta?.short, " · ", yoursLastNight.length ? "YOUR PODIUM" : "TOP BILLED"), React.createElement("div", {
    style: {
      display: "flex",
      gap: 0,
      marginBottom: 14,
      background: "var(--paper-2)",
      border: "1px solid var(--line)",
      borderRadius: 12,
      overflow: "hidden"
    }
  }, [{
    label: "SETS",
    value: setsCaught || "—"
  }, {
    label: "HOURS",
    value: totalMin ? (totalMin / 60).toFixed(1) : "—"
  }, {
    label: "TOP STAGE",
    value: topStage?.short || "—",
    color: topStage?.color
  }].map((s, i) => React.createElement("div", {
    key: s.label,
    style: {
      flex: 1,
      padding: "10px 12px",
      borderLeft: i > 0 ? "1px solid var(--line)" : "none"
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      fontWeight: 600
    }
  }, s.label), React.createElement("div", {
    style: {
      fontFamily: "Geist Mono, monospace",
      fontSize: 18,
      fontWeight: 600,
      color: s.color || "var(--ink)",
      marginTop: 3,
      lineHeight: 1
    }
  }, s.value)))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      alignItems: "flex-end"
    }
  }, top3[1] ? React.createElement(PodiumRow, {
    artist: top3[1],
    place: 2
  }) : React.createElement("div", {
    style: {
      flex: 1
    }
  }), top3[0] ? React.createElement(PodiumRow, {
    artist: top3[0],
    place: 1
  }) : React.createElement("div", {
    style: {
      flex: 1
    }
  }), top3[2] ? React.createElement(PodiumRow, {
    artist: top3[2],
    place: 3
  }) : React.createElement("div", {
    style: {
      flex: 1
    }
  })), !yoursLastNight.length && React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)",
      textAlign: "center",
      marginTop: 12
    }
  }, "NO SAVED SETS LAST NIGHT — SHOWING TOP-BILLED INSTEAD"));
}
function UpcomingTeaser({
  state,
  setState
}) {
  var now = Date.now();
  var isPreEvent = now < FESTIVAL_START_MS;
  var savedIds = savedInLineup(state.saved);
  var upcomingDays = (() => {
    var days = festivalDayNums();
    if (isPreEvent) return days;
    var next = NOW.day + 1;
    return days.includes(next) ? [next] : [];
  })();
  if (!upcomingDays.length) {
    return React.createElement("div", {
      style: {
        border: "1px dashed var(--line-2)",
        borderRadius: 14,
        padding: "24px 16px",
        textAlign: "center"
      }
    }, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 18,
        color: "var(--muted)",
        fontStyle: "italic"
      }
    }, "No more nights ahead"), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        marginTop: 6
      }
    }, "THIS IS THE LAST NIGHT — MAKE IT COUNT"));
  }
  return React.createElement("div", null, upcomingDays.map(day => {
    var meta = FESTIVAL_CONFIG.dayDates[day];
    var dayStartMs = festivalNightDate(day, "18:00").getTime();
    var countdownLabel = dayStartMs > now ? fmtCountdown(dayStartMs - now) : null;
    var todays = activeLineup().filter(a => a.day === day);
    var saved = todays.filter(a => savedIds.includes(a.id)).sort((a, b) => (b.tier || 0) - (a.tier || 0));
    var topPicks = todays.filter(a => !savedIds.includes(a.id)).sort((a, b) => (b.tier || 0) - (a.tier || 0));
    var highlights = [...saved, ...topPicks].slice(0, 4);
    return React.createElement("div", {
      key: day,
      style: {
        marginBottom: 14,
        background: "var(--paper-2)",
        border: "1px solid var(--line)",
        borderRadius: 14,
        padding: "14px 16px"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        marginBottom: 10
      }
    }, React.createElement("div", null, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.4,
        color: "var(--ember-ink)",
        fontWeight: 700
      }
    }, meta?.short, " · ", meta?.name?.toUpperCase()), React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 24,
        lineHeight: 1.05,
        marginTop: 2
      }
    }, meta?.name, " ", React.createElement("span", {
      style: {
        fontStyle: "italic",
        color: "var(--muted)"
      }
    }, "night"))), countdownLabel && React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        fontWeight: 600,
        textAlign: "right"
      }
    }, "IN ", countdownLabel)), highlights.length === 0 ? React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.3,
        color: "var(--muted)",
        padding: "10px 0",
        textAlign: "center"
      }
    }, "NO SETS SCHEDULED") : highlights.map(a => {
      var stage = STAGES.find(s => s.id === a.stage);
      var isSaved = savedIds.includes(a.id);
      return React.createElement("button", {
        key: a.id,
        onClick: () => setState({
          ...state,
          tab: "home",
          artist: a.id
        }),
        style: {
          display: "flex",
          alignItems: "center",
          gap: 10,
          width: "100%",
          background: "transparent",
          border: "none",
          borderBottom: "1px solid var(--line-2)",
          padding: "8px 0",
          cursor: "pointer",
          textAlign: "left"
        }
      }, React.createElement("div", {
        style: {
          width: 3,
          alignSelf: "stretch",
          background: "var(--line-2)",
          borderRadius: 3,
          minHeight: 30
        }
      }), React.createElement("div", {
        style: {
          flex: 1,
          minWidth: 0
        }
      }, React.createElement("div", {
        style: {
          display: "flex",
          alignItems: "center",
          gap: 6
        }
      }, React.createElement("div", {
        className: "serif",
        style: {
          fontSize: 16,
          lineHeight: 1.1,
          color: "var(--ink)"
        }
      }, a.name), isSaved && React.createElement("svg", {
        width: "10",
        height: "10",
        viewBox: "0 0 24 24",
        fill: "var(--signal-ink)",
        stroke: "none"
      }, React.createElement("path", {
        d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
      }))), React.createElement("div", {
        className: "mono",
        style: {
          fontSize: 9,
          letterSpacing: 1,
          color: "var(--muted)",
          marginTop: 1
        }
      }, stage?.short, " · ", setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED.toUpperCase() : React.createElement(React.Fragment, null, fmt12(a.start), "–", fmt12(a.end)))));
    }));
  }));
}
function HomeScreen({
  state,
  setState
}) {
  var [alertsOpen, setAlertsOpen] = React.useState(false);
  var [firstTimerOpen, setFirstTimerOpen] = React.useState(false);
  var [offline, setOffline] = React.useState(state.offline || false);
  var [weatherAlertDismissed, setWeatherAlertDismissed] = React.useState(false);
  var [homeSubTab, setHomeSubTab] = React.useState("today");
  var [notifNudgeDismissed, setNotifNudgeDismissed] = React.useState(() => {
    try {
      return localStorage.getItem("notif_nudge_dismissed") === "1";
    } catch {
      return false;
    }
  });
  var [setupBannerDismissed, setSetupBannerDismissed] = React.useState(() => {
    try {
      return localStorage.getItem("setup_banner_dismissed") === "1";
    } catch {
      return false;
    }
  });
  React.useEffect(() => {
    if (setupBannerDismissed) return;
    if (savedInLineup(state.saved).length === 0) return;
    try {
      localStorage.setItem("setup_banner_dismissed", "1");
    } catch {}
    setSetupBannerDismissed(true);
  }, [state.saved?.join(","), setupBannerDismissed]);
  var {
    perm: notifPerm,
    enable: enableNotifs
  } = useNotifications();
  var weatherAlert = useWeatherAlert();
  var ftSeen = (() => {
    try {
      return localStorage.getItem("ft_guide_seen") === "1";
    } catch {
      return false;
    }
  })();
  var [ftDismissed, setFtDismissed] = React.useState(ftSeen);
  useTick(60000);
  var liveSaved = savedInLineup(state.saved);
  var countdown = preEventCountdown(liveSaved);
  var isPostFestival = Date.now() > FESTIVAL_END_MS;
  var current = ARTISTS.find(a => a.id === NOW.currentArtistId) || null;
  var next = ARTISTS.find(a => a.id === NOW.nextArtistId) || null;
  var stageOf = id => STAGES.find(s => s.id === id);
  useAttendVersion();
  var totalMin = current ? Math.max(1, toNightMin(current.end) - toNightMin(current.start)) : 90;
  var progress = current ? Math.min(1, NOW.elapsedMin / totalMin) : 0;
  var minsLeft = current ? Math.max(0, totalMin - NOW.elapsedMin) : 0;
  var upNextMin = next ? Math.max(0, toNightMin(next.start) - toNightMin(NOW.time)) : 0;
  var tonight = buildTonightsPlan(state);
  var liveStrip = liveAcrossStages();
  var _dynAlerts = !countdown && reminderSetIds(liveSaved).length ? computeAlerts(liveSaved, NOW.night, NOW.time) : [];
  var alerts = _dynAlerts.length ? _dynAlerts : state.alerts || ALERTS;
  var unread = alerts.filter(a => a.unread).length;
  var [heroParallax, setHeroParallax] = React.useState(0);
  var scrollRef = React.useRef(null);
  var handleHomeScroll = React.useCallback(() => {
    var el = scrollRef.current;
    if (el) setHeroParallax(Math.min(el.scrollTop * 0.35, 80));
  }, []);
  var [pullRefresh, setPullRefresh] = React.useState(false);
  var _prRef = React.useRef({
    startY: 0,
    pulling: false
  });
  var handlePullStart = e => {
    _prRef.current = {
      startY: e.touches[0].clientY,
      pulling: false
    };
  };
  var handlePullMove = e => {
    var el = e.currentTarget;
    if (el.scrollTop > 0) return;
    var dy = e.touches[0].clientY - _prRef.current.startY;
    if (dy > 60 && !_prRef.current.pulling) {
      _prRef.current.pulling = true;
      setPullRefresh(true);
      navigator.vibrate?.([15]);
      setTimeout(() => {
        setPullRefresh(false);
        window.location.reload();
      }, 600);
    }
  };
  var [sheet, setSheet] = React.useState(null);
  var savedIds = savedInLineup(state.saved);
  var online = useOnlineStatus();
  var isLive = !countdown && !isPostFestival;
  var ip = useInstallPrompt();
  var userName = plurskyLocalName();
  var showSetup = !setupBannerDismissed && !userName && !state.spotifyConnected;
  var showInstall = !showSetup && ip.canInstall;
  var showNotif = !showSetup && !showInstall && !isPostFestival && savedIds.length > 0 && notifPerm === "default" && !notifNudgeDismissed;
  var showWeather = !showSetup && !showInstall && !showNotif && !isPostFestival && weatherAlert && !weatherAlertDismissed;
  var dismissNotif = () => {
    setNotifNudgeDismissed(true);
    try {
      localStorage.setItem("notif_nudge_dismissed", "1");
    } catch {}
  };
  var notice = offline ? React.createElement(FieldNotice, {
    eyebrow: "Offline mode",
    text: "Lineup and map stay available on this phone."
  }) : showSetup ? React.createElement(FieldNotice, {
    text: "Personalize Plursky — name and reminders.",
    action: "Set up",
    onAction: () => window.plurskyOpenPersonalize?.(),
    onDismiss: () => {
      try {
        localStorage.setItem("setup_banner_dismissed", "1");
      } catch {}
      setSetupBannerDismissed(true);
    }
  }) : showInstall ? React.createElement("div", {
    style: {
      padding: "0 20px"
    }
  }, React.createElement(InstallBanner, null)) : showNotif ? React.createElement(FieldNotice, {
    text: "Get notified 15 min before each saved set.",
    action: "Enable",
    onAction: async () => {
      await enableNotifs();
      dismissNotif();
    },
    onDismiss: dismissNotif
  }) : showWeather ? React.createElement(FieldNotice, {
    eyebrow: "NWS weather alert",
    warn: true,
    text: weatherAlert.shortForecast,
    action: "Details",
    onAction: () => setSheet("tonight"),
    onDismiss: () => setWeatherAlertDismissed(true)
  }) : null;
  var icon = d => React.createElement("svg", {
    width: "24",
    height: "24",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: d
  }));
  var essentials = [{
    id: "map",
    label: "Map",
    icon: icon("M9 4 L3 6 V20 L9 18 L15 20 L21 18 V4 L15 6 Z M9 4 V18 M15 6 V20"),
    onClick: () => setState({
      ...state,
      tab: "map"
    })
  }, !isPostFestival && _officialTicketsUrl() && {
    id: "tickets",
    label: "Tickets",
    sub: "Official",
    href: _officialTicketsUrl()
  }, !isPostFestival && {
    id: "tonight",
    label: "Sun & weather",
    icon: icon("M12 3 V5 M12 19 V21 M3 12 H5 M19 12 H21 M5.6 5.6 L7 7 M17 17 L18.4 18.4 M5.6 18.4 L7 17 M17 7 L18.4 5.6 M12 8 A4 4 0 1 0 12 16 A4 4 0 1 0 12 8"),
    onClick: () => setSheet("tonight")
  }, !isPostFestival && {
    id: "dontmiss",
    label: "Don't miss",
    icon: icon("M12 3 L14.6 8.6 L20.5 9.3 L16.1 13.4 L17.3 19.3 L12 16.3 L6.7 19.3 L7.9 13.4 L3.5 9.3 L9.4 8.6 Z"),
    onClick: () => setSheet("dontmiss")
  }, countdown && {
    id: "headliners",
    label: topTierLabel(true),
    icon: icon("M4 18 H20 M6 18 L7 8 L10.5 11 L12 5 L13.5 11 L17 8 L18 18"),
    onClick: () => setSheet("headliners")
  }, isLive && NOW.day > 1 && {
    id: "lastnight",
    label: "Last night",
    icon: icon("M3 12 A9 9 0 1 0 6 5.3 M3 4 V9 H8 M12 7 V12 L15 14"),
    onClick: () => setSheet("lastnight")
  }, isLive && festivalDayNums().includes(NOW.day + 1) && {
    id: "upcoming",
    label: "Coming up",
    icon: icon("M4 6 H20 V20 H4 Z M4 10 H20 M8 3 V7 M16 3 V7"),
    onClick: () => setSheet("upcoming")
  }, {
    id: "basics",
    label: "Basics",
    icon: icon("M12 3 A9 9 0 1 0 12 21 A9 9 0 1 0 12 3 M12 11 V16 M12 8 V8.5"),
    onClick: () => setFirstTimerOpen(true)
  }, {
    id: "alerts",
    label: "Alerts",
    sub: unread ? `${unread} new` : null,
    icon: icon("M6 9 C6 5.5 8.5 3 12 3 C15.5 3 18 5.5 18 9 L18 13 L20 16 L4 16 L6 13 Z M10 19 Q12 21 14 19"),
    onClick: () => setAlertsOpen(true)
  }].filter(Boolean);
  var sheetView = (() => {
    switch (sheet) {
      case "night":
        return isLive ? {
          title: "My night",
          body: React.createElement(React.Fragment, null, React.createElement(LiveAcrossStrip, {
            strip: liveStrip,
            setState: setState,
            state: state
          }), React.createElement(TonightsPlan, {
            plan: tonight,
            setState: setState,
            state: state
          }))
        } : {
          title: "My saved sets",
          body: React.createElement(SavedByDay, {
            state: state,
            setState: setState
          })
        };
      case "tonight":
        return {
          title: "Sun & weather",
          eyebrow: tonightEyebrow(),
          body: React.createElement(TonightCard, {
            state: state,
            setState: setState
          })
        };
      case "dontmiss":
        return {
          title: "Don't miss",
          body: React.createElement(DontMissStrip, {
            day: countdown ? 1 : NOW.day,
            state: state,
            setState: setState
          })
        };
      case "headliners":
        return {
          title: topTierLabel(true),
          body: React.createElement(HeadlinerHighlights, {
            state: state,
            setState: setState
          })
        };
      case "lastnight":
        return {
          title: "Last night",
          body: React.createElement(LastNightRecap, {
            state: state,
            setState: setState
          })
        };
      case "upcoming":
        return {
          title: "Coming up",
          body: React.createElement(UpcomingTeaser, {
            state: state,
            setState: setState
          })
        };
      default:
        return null;
    }
  })();
  var bill = activeLineup().length;
  var tba = typeof isScheduleTBA === "function" && isScheduleTBA(FESTIVAL_CONFIG.id);
  var savedRows = activeLineup(savedIds).filter(a => savedIds.includes(a.id)).sort((a, b) => (a.day ?? 99) - (b.day ?? 99) || (a.start ? toNightMin(a.start) : 9999) - (b.start ? toNightMin(b.start) : 9999));
  var liveCount = liveStrip.filter(s => s.artist).length;
  var steps = [{
    id: "people",
    title: ["Pick your", "people."],
    aria: "Pick your people: open the lineup",
    sub: isPostFestival ? savedIds.length ? `${savedIds.length} picked. See who you caught.` : "The artists you came for." : savedIds.length ? `${savedIds.length} picked. Find more.` : "Find the artists you came for.",
    onClick: () => setState({
      ...state,
      tab: "lineup"
    })
  }, {
    id: "night",
    title: ["Follow", "your night."],
    aria: isPostFestival ? "Follow your night: open your recap" : "Follow your night: open my night",
    sub: isPostFestival ? "How your weekend went." : isLive && !tba ? "Now, next, and every stage." : isLive && savedIds.length ? "Who you saved for tonight." : savedIds.length ? "Your saved sets, in order." : "Save a set and it lands here.",
    onClick: () => isPostFestival ? setState({
      ...state,
      tab: "recap"
    }) : setSheet("night")
  }, {
    id: "playlist",
    title: ["Build your", "playlist."],
    aria: "Build your playlist: open Music",
    sub: "Take the music with you.",
    onClick: () => setState({
      ...state,
      tab: "spotify"
    })
  }, {
    id: "gallery",
    title: ["Create your", "gallery."],
    aria: "Create your gallery: open Memories",
    sub: "Keep your festival photos together.",
    onClick: () => setState({
      ...state,
      tab: "memories"
    })
  }];
  var utilityLinks = essentials.map(({
    id,
    label,
    sub,
    onClick,
    href
  }) => ({
    id,
    label: label.toUpperCase(),
    sub: sub ? sub.toUpperCase() : null,
    onClick,
    href
  }));
  var startsAt = isLive ? tonightStartsAt() : null;
  var claim = isLive ? React.createElement(NpClaim, {
    eyebrow: tba ? "SET TIMES NOT OUT YET / NO SETS SAVED" : startsAt ? `FIRST SET ${startsAt} / NO SETS SAVED` : `${liveCount} LIVE NOW / NO SETS SAVED`,
    title: "ONE SET. YOUR WHOLE NIGHT.",
    body: tba ? "Nothing saved yet. Start with who's playing tonight. Set times land here if the festival publishes them." : startsAt ? "Nothing saved yet. Pick who you want to see tonight." : "Nothing saved yet. Pick an act that's on now, or the next one up.",
    action: tba || startsAt ? "SEE TONIGHT'S LINEUP" : "FIND A SET NOW",
    onAction: () => setState({
      ...state,
      tab: "lineup"
    })
  }) : React.createElement(NpClaim, {
    eyebrow: `NO SETS SAVED / ${bill} ON THE BILL`,
    title: "ONE SET. YOUR WHOLE NIGHT.",
    body: tba ? "No sets saved yet. Start with one artist. Set times land here when they're published." : "No sets saved yet. Start with one artist. Then make the festival yours.",
    action: "FIND YOUR FIRST SET",
    onAction: () => setState({
      ...state,
      tab: "lineup"
    })
  });
  var boardGap = {
    display: "flex",
    flexDirection: "column",
    gap: 24,
    padding: "24px 0"
  };
  return React.createElement(ScreenFrame, {
    bg: "var(--paper)"
  }, React.createElement(ScrollBody, {
    ref: scrollRef,
    className: "np",
    "data-night-print": true,
    style: {
      padding: "calc(var(--top-pad, 0px) + 4px) 0 0",
      ...npSchemeVars()
    },
    onTouchStart: handlePullStart,
    onTouchMove: handlePullMove
  }, React.createElement("div", {
    className: "np-clock",
    "aria-hidden": "true"
  }), pullRefresh && React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center",
      padding: "12px 0"
    }
  }, React.createElement("div", {
    style: {
      width: 20,
      height: 20,
      borderRadius: "50%",
      border: "2px solid var(--line)",
      borderTopColor: "var(--np-ink)",
      animation: "spin 0.8s linear infinite"
    }
  })), React.createElement("div", {
    style: {
      maxWidth: 720,
      margin: "0 auto"
    }
  }, React.createElement("div", {
    className: "pk",
    "data-sky": isLive && NOW.night != null && printHour(FESTIVAL_CONFIG) || festivalPrint(FESTIVAL_CONFIG.id).sky
  }, React.createElement(NpHead, {
    online: online,
    offline: offline,
    onToggleOffline: () => setOffline(o => !o),
    unread: unread,
    onAlerts: () => setAlertsOpen(true),
    onSearch: () => window.plurskyOpenSearch?.()
  }), isPostFestival ? React.createElement(NpPoster, {
    ended: true
  }) : isLive ? React.createElement(NpStrip, {
    status: duoNightLabel(),
    startsAt: startsAt,
    tba: tba,
    sunrise: duoSunrise(),
    live: liveCount
  }) : React.createElement(NpPoster, null)), isLive && React.createElement(HomeRailLive, {
    setState: setState
  }), isPostFestival && React.createElement("div", {
    style: boardGap
  }, React.createElement("div", {
    style: {
      padding: "0 18px"
    }
  }, React.createElement(PostFestivalRecap, {
    state: state,
    setState: setState
  })), notice, state.friendLineup?.length > 0 && React.createElement("div", {
    style: {
      padding: "0 18px"
    }
  }, React.createElement(FriendLineupBanner, {
    state: state,
    setState: setState
  }))), isLive && React.createElement("div", {
    style: boardGap
  }, savedIds.length > 0 ? React.createElement(DuoPlanCard, {
    state: state,
    setState: setState,
    plan: tonight,
    onOpenNight: () => setSheet("night")
  }) : React.createElement("div", {
    style: {
      margin: "-24px 0 0"
    }
  }, claim), NOW.night != null && React.createElement(DuoStageBoard, {
    state: state,
    setState: setState
  }), notice, state.friendLineup?.length > 0 && React.createElement("div", {
    style: {
      padding: "0 18px"
    }
  }, React.createElement(FriendLineupBanner, {
    state: state,
    setState: setState
  }))), !isPostFestival && !isLive && React.createElement(React.Fragment, null, (notice || state.friendLineup?.length > 0) && React.createElement("div", {
    style: boardGap
  }, notice, state.friendLineup?.length > 0 && React.createElement("div", {
    style: {
      padding: "0 18px"
    }
  }, React.createElement(FriendLineupBanner, {
    state: state,
    setState: setState
  }))), savedRows.length ? React.createElement(NpSaved, {
    rows: savedRows,
    state: state,
    setState: setState,
    onAll: () => setSheet("night")
  }) : claim), !isPostFestival && React.createElement(NpGuide, null), React.createElement(NpJourney, {
    steps: steps
  }), !isPostFestival && window.HomeMemoriesStrip && React.createElement("div", {
    style: {
      padding: "8px 18px 24px"
    }
  }, React.createElement(window.HomeMemoriesStrip, {
    state,
    setState
  })), React.createElement(NpUtility, {
    eyebrow: isPostFestival ? "AFTER THE NIGHT" : isLive ? "TONIGHT" : "BEFORE YOU GO",
    links: utilityLinks
  }), React.createElement(NpGallery, null), typeof PastEditionsSection === "function" && React.createElement("div", {
    style: {
      padding: "8px 0 32px"
    },
    "data-np-after": true
  }, React.createElement(PastEditionsSection, {
    festivalId: FESTIVAL_CONFIG.id
  })), React.createElement(PhotoCreditLink, {
    style: {
      paddingBottom: 24
    }
  }))), React.createElement("div", {
    className: "np",
    style: {
      display: "contents"
    }
  }, alertsOpen && React.createElement(AlertsDrawer, {
    alerts: alerts,
    onClose: () => {
      setAlertsOpen(false);
      setState({
        ...state,
        alerts: alerts.map(a => ({
          ...a,
          unread: false
        }))
      });
    },
    onOpenMap: () => {
      setAlertsOpen(false);
      setState({
        ...state,
        tab: "map"
      });
    },
    onOpenLineup: () => {
      setAlertsOpen(false);
      setState({
        ...state,
        tab: "lineup"
      });
    }
  }), firstTimerOpen && React.createElement(FirstTimerGuide, {
    onClose: () => {
      setFirstTimerOpen(false);
      setFtDismissed(true);
      try {
        localStorage.setItem("ft_guide_seen", "1");
      } catch {}
    },
    onOpenMap: () => {
      setFirstTimerOpen(false);
      setState({
        ...state,
        tab: "map"
      });
    },
    onOpenLineup: () => {
      setFirstTimerOpen(false);
      setState({
        ...state,
        tab: "lineup"
      });
    }
  }), sheetView && React.createElement(FieldSheet, {
    title: sheetView.title,
    eyebrow: sheetView.eyebrow,
    onClose: () => setSheet(null)
  }, sheetView.body)));
}
function HeadlinerHighlights({
  state,
  setState
}) {
  var top = ARTISTS.filter(a => a.tier >= 2).sort((a, b) => b.tier - a.tier || toNightMin(a.start) - toNightMin(b.start));
  var dayGroups = festivalDayNums().map(d => ({
    day: d,
    meta: FESTIVAL_CONFIG.dayDates[d],
    artists: top.filter(a => a.day === d).slice(0, 3)
  })).filter(g => g.artists.length);
  if (!dayGroups.length) return null;
  return React.createElement("div", {
    style: {
      marginTop: 18
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.6,
      color: "var(--muted)",
      fontWeight: 600,
      marginBottom: 10
    }
  }, "LINEUP HIGHLIGHTS"), React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 10,
      overflowX: "auto",
      scrollbarWidth: "none",
      marginRight: -16,
      paddingRight: 16
    }
  }, dayGroups.map(g => {
    var ymd = g.meta && g.meta.y ? `${g.meta.y}-${String(g.meta.m + 1).padStart(2, "0")}-${String(g.meta.d).padStart(2, "0")}` : null;
    var daysUntil = Math.max(0, _calendarDaysUntil(ymd, Date.now()) || 0);
    return React.createElement("div", {
      key: g.day,
      style: {
        flexShrink: 0,
        width: 200,
        background: "var(--paper-2)",
        border: "1px solid var(--line)",
        borderRadius: 14,
        padding: "12px 14px",
        overflow: "hidden"
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "baseline",
        justifyContent: "space-between",
        marginBottom: 8
      }
    }, React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.6,
        color: "var(--ember-ink)",
        fontWeight: 700
      }
    }, g.meta?.name?.toUpperCase() || `DAY ${g.day}`), daysUntil > 0 && React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--muted)"
      }
    }, daysUntil, "D")), g.artists.map(a => {
      var st = STAGES.find(s => s.id === a.stage);
      return React.createElement("button", {
        key: a.id,
        onClick: () => setState({
          ...state,
          artist: a.id
        }),
        style: {
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "100%",
          background: "transparent",
          border: "none",
          padding: "4px 0",
          cursor: "pointer",
          textAlign: "left"
        }
      }, React.createElement("div", {
        style: {
          width: 3,
          height: 28,
          borderRadius: 3,
          background: st?.color || "var(--line-2)",
          flexShrink: 0
        }
      }), React.createElement("div", {
        style: {
          flex: 1,
          minWidth: 0
        }
      }, React.createElement("div", {
        className: "serif",
        style: {
          fontSize: 14,
          lineHeight: 1.1,
          color: "var(--ink)",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis"
        }
      }, a.name), React.createElement("div", {
        className: "mono",
        style: {
          fontSize: 8,
          letterSpacing: 0.8,
          color: "var(--muted)",
          marginTop: 1
        }
      }, st?.short || "", " · ", fmt12(a.start))));
    }));
  })));
}
function SavedByDay({
  state,
  setState
}) {
  var savedIds = savedInLineup(state.saved);
  var byDay = festivalDayNums().map(day => ({
    day,
    meta: FESTIVAL_CONFIG.dayDates[day],
    artists: activeLineup(savedIds).filter(a => a.day === day && savedIds.includes(a.id)).sort((a, b) => toNightMin(attendWindow(a, undefined, state.saved).start) - toNightMin(attendWindow(b, undefined, state.saved).start) || compareSetsByTime(a, b, STAGES))
  })).filter(d => d.artists.length);
  if (!byDay.length) return React.createElement("div", null, React.createElement("p", {
    style: {
      margin: "0 0 16px",
      fontSize: 15,
      lineHeight: "21px",
      color: "var(--text-2)"
    }
  }, "No saved sets yet."), React.createElement(FieldButton, {
    onClick: () => setState({
      ...state,
      tab: "lineup"
    })
  }, "Browse lineup"));
  return React.createElement("div", null, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 44
    }
  }, React.createElement("span", {
    style: {
      fontSize: 13,
      lineHeight: "18px",
      color: "var(--text-2)"
    }
  }, savedIds.length, " saved ", savedIds.length === 1 ? "set" : "sets"), React.createElement(ShareLineupButton, {
    state: state
  })), byDay.map(({
    day,
    meta,
    artists
  }) => React.createElement("section", {
    key: day,
    style: {
      marginTop: 24
    }
  }, React.createElement("h3", {
    style: {
      ..._fieldEyebrow,
      margin: "0 0 4px",
      color: "var(--text-2)"
    }
  }, meta?.name || `Day ${day}`), artists.map((a, i) => {
    var prev = artists[i - 1];
    var walk = prev ? stageWalkMinutes(prev.stage, a.stage) : 0;
    var win = attendWindow(a, undefined, state.saved);
    var tight = !!prev && walk != null && walk > 0 && toNightMin(win.start) - toNightMin(attendWindow(prev, undefined, state.saved).end) < walk;
    var conflict = artists.slice(0, i).reverse().find(b => setsClash(b, a, undefined, state.saved));
    var stage = STAGES.find(s => s.id === a.stage);
    var prevStage = prev ? STAGES.find(s => s.id === prev.stage) : null;
    return React.createElement("div", {
      key: a.id
    }, prev && walk !== 0 && React.createElement("div", {
      "data-saved-transition": a.id,
      style: {
        padding: "4px 0 4px 88px",
        fontSize: 13,
        lineHeight: "18px",
        color: tight ? "var(--warn)" : "var(--text-3)"
      }
    }, tight ? "Tight · " : "", walk != null ? `${walk} min walk · ` : "", prev.stage === a.stage ? "same stage" : `${prevStage?.short || ""} → ${stage?.short || ""}`), React.createElement("button", {
      "data-saved-row": a.id,
      onClick: () => setState({
        ...state,
        artist: a.id
      }),
      style: {
        width: "100%",
        minHeight: 64,
        padding: "12px 0",
        display: "flex",
        alignItems: "flex-start",
        gap: 12,
        background: "transparent",
        border: "none",
        borderBottom: "1px solid var(--line)",
        color: "var(--ink)",
        textAlign: "left",
        cursor: "pointer"
      }
    }, React.createElement("div", {
      style: {
        width: 76,
        flexShrink: 0,
        fontVariantNumeric: "tabular-nums",
        whiteSpace: "nowrap"
      }
    }, !setTimesUnconfirmed(a) && React.createElement(React.Fragment, null, React.createElement("div", {
      style: {
        fontSize: 15,
        lineHeight: "21px",
        fontWeight: 600
      }
    }, fmt12(win.partial ? win.start : a.start)), React.createElement("div", {
      style: {
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)"
      }
    }, fmt12(a.end)))), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        fontSize: 17,
        lineHeight: "22px",
        fontWeight: 600,
        overflowWrap: "anywhere"
      }
    }, actDisplayName(a.name)), stage && React.createElement("div", {
      style: {
        marginTop: 2,
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)"
      }
    }, stage.name), win.partial && React.createElement("div", {
      "data-attend-window": a.id,
      style: {
        marginTop: 2,
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)"
      }
    }, attendWindowLabel(a, win)), setTimesUnconfirmed(a) && React.createElement("div", {
      "data-set-time-status": true,
      style: {
        marginTop: 2,
        fontSize: 13,
        lineHeight: "18px",
        color: "var(--text-2)"
      }
    }, SET_TIMES_UNCONFIRMED), conflict && React.createElement("div", {
      style: {
        marginTop: 2,
        fontSize: 13,
        lineHeight: "18px",
        fontWeight: 600,
        color: "var(--warn)"
      }
    }, "⚠ Clashes with ", actDisplayName(conflict.name), " · ", fmt12(conflict.start), " · ", (STAGES.find(s => s.id === conflict.stage) || {}).name || "stage TBA"))));
  }))));
}
var _fieldEyebrow = {
  fontSize: 11,
  lineHeight: "14px",
  fontWeight: 600,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  display: "flex",
  alignItems: "center",
  gap: 6
};
var _MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function duoNightLabel() {
  var n = NOW.night ?? NOW.day;
  var dd = n == null ? null : dayDateFor(n);
  var idx = festivalDayNums().indexOf(n);
  var night = idx >= 0 ? `Night ${idx + 1}` : dd?.name || `Day ${n}`;
  return dd ? `${night} · ${dd.short} ${_MON[dd.m]} ${dd.d}` : night;
}
function duoSunrise() {
  var n = NOW.night;
  var st = FESTIVAL_CONFIG.sunTimes;
  if (n == null || !st) return null;
  var rise = (st[n + 1] || st[n] || {}).rise;
  return rise ? fmt12(rise).replace(/\s?AM$/, "") : null;
}
function duoClock(t) {
  return fmt12(t).replace(/\s?(AM|PM)$/, "");
}
function duoFestivalName(name) {
  var y = FESTIVAL_CONFIG.year;
  return y ? String(name).replace(new RegExp(`\\s+${y}$`), "") : String(name);
}
function duoFestivalTitle(name) {
  var base = duoFestivalName(name);
  var parts = base.split(/(\b(?:VIII|VII|III|IX|IV|VI|II)\b)/g);
  if (parts.length === 1) return base;
  return parts.map((p, i) => /^(VIII|VII|III|IX|IV|VI|II)$/.test(p) ? React.createElement("span", {
    key: i,
    className: "roman"
  }, p) : p);
}
function DuoTodayHeader({
  status,
  live,
  deviceOffline,
  title,
  sub,
  offline,
  onToggleOffline,
  unread,
  onAlerts,
  onSearch
}) {
  var rise = live ? duoSunrise() : null;
  var tool = {
    ...fieldIconBtn,
    color: "var(--ink-2)",
    position: "relative"
  };
  return React.createElement("header", {
    style: {
      paddingTop: "calc(var(--top-pad, 0px) + 14px)"
    }
  }, React.createElement("div", {
    style: {
      padding: "0 20px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      flexWrap: "wrap",
      minHeight: 20
    }
  }, React.createElement("span", {
    className: "duo-label duo-ink3"
  }, status, deviceOffline ? " · No signal" : ""), rise && React.createElement("span", {
    className: "duo-sun",
    style: {
      display: "inline-flex",
      alignItems: "center",
      gap: 6
    }
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4"
  })), React.createElement("span", {
    className: "duo-data-s"
  }, "SUNRISE ", rise))), React.createElement("div", {
    style: {
      marginTop: 8
    }
  }, React.createElement(FestivalChip, {
    title: React.createElement("h1", {
      className: "duo-hero duo-name",
      style: {
        margin: 0,
        fontSize: "clamp(34px, 11.2vw, 44px)"
      }
    }, duoFestivalTitle(title))
  }))), React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      padding: "2px 8px 0 20px"
    }
  }, React.createElement("span", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400,
      minWidth: 0
    }
  }, sub), React.createElement("span", {
    style: {
      display: "flex",
      alignItems: "center",
      flex: "none"
    }
  }, onSearch && React.createElement("button", {
    onClick: onSearch,
    "aria-label": "Search artists, stages, genres",
    style: tool
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.6",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.3 15.3 20 20"
  }))), React.createElement("button", {
    onClick: onToggleOffline,
    "aria-label": "Offline mode",
    "aria-pressed": offline,
    style: {
      ...tool,
      color: offline ? "var(--acc-ink)" : "var(--ink-2)"
    }
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.6",
    strokeLinecap: "round"
  }, offline ? React.createElement(React.Fragment, null, React.createElement("path", {
    d: "M4 4 L20 20"
  }), React.createElement("path", {
    d: "M8.5 16 Q12 13 15.5 16"
  }), React.createElement("circle", {
    cx: "12",
    cy: "19.5",
    r: "0.8",
    fill: "currentColor"
  })) : React.createElement(React.Fragment, null, React.createElement("path", {
    d: "M2 8.5 Q12 -1 22 8.5"
  }), React.createElement("path", {
    d: "M5 12 Q12 5.5 19 12"
  }), React.createElement("path", {
    d: "M8.5 15.5 Q12 12.5 15.5 15.5"
  }), React.createElement("circle", {
    cx: "12",
    cy: "19.5",
    r: "0.8",
    fill: "currentColor"
  })))), React.createElement("button", {
    onClick: onAlerts,
    "aria-label": unread ? `Alerts, ${unread} new` : "Alerts",
    style: tool
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.6",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M6 9 C6 5.5 8.5 3 12 3 C15.5 3 18 5.5 18 9 L18 13 L20 16 L4 16 L6 13 Z"
  }), React.createElement("path", {
    d: "M10 19 Q12 21 14 19"
  })), unread > 0 && React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      top: 10,
      right: 10,
      width: 8,
      height: 8,
      borderRadius: 4,
      background: "var(--acc)",
      boxShadow: "0 0 0 1.5px var(--bg)"
    }
  })))));
}
function DuoPlanCard({
  state,
  setState,
  plan,
  onOpenNight
}) {
  var savedIds = savedInLineup(state.saved);
  var saved = activeLineup(savedIds).filter(a => savedIds.includes(a.id));
  var now = Date.now();
  var winMs = a => {
    var w = attendWindow(a, undefined, state.saved),
      s = festivalNightDate(a.day, w.start).getTime();
    return {
      w,
      s,
      e: s + Math.max(1, toNightMin(w.end) - toNightMin(w.start)) * 60000
    };
  };
  var live = saved.find(a => {
    var {
      w,
      s,
      e
    } = winMs(a);
    return w.partial ? now >= s && now < e : isSetLive(a);
  }) || null;
  var next = live ? null : (saved.map(a => ({
    a,
    t: winMs(a).s
  })).filter(x => x.t > now).sort((x, y) => x.t - y.t)[0] || {}).a || null;
  var set = live || next;
  var open = id => setState({
    ...state,
    artist: id
  });
  var untimed = live ? [] : savedUntimedTonight(savedIds);
  if (untimed.length && (!set || set.day !== NOW.night)) {
    return React.createElement("section", {
      style: {
        padding: "0 20px"
      }
    }, React.createElement("div", {
      className: "duo-card",
      "data-duo-plan-untimed": true,
      style: {
        padding: 16
      }
    }, React.createElement(DuoSect, {
      title: "Your plan",
      right: React.createElement("span", {
        className: "duo-label duo-ink3"
      }, "Tonight")
    }), React.createElement("p", {
      className: "duo-body duo-ink2",
      style: {
        margin: "10px 0 6px"
      }
    }, "The festival hasn't published set times yet. You saved:"), untimed.slice(0, 4).map((a, i) => React.createElement("button", {
      key: a.id,
      className: `duo-press${i ? " duo-hair" : ""}`,
      onClick: () => open(a.id),
      style: {
        display: "flex",
        alignItems: "center",
        gap: 12,
        padding: "8px 0",
        minHeight: 44
      }
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 36
    }), React.createElement("span", {
      className: "duo-headline duo-name",
      style: {
        flex: 1,
        minWidth: 0
      }
    }, actDisplayName(a.name)))), React.createElement("button", {
      className: "duo-btn pri",
      style: {
        width: "100%",
        marginTop: 10
      },
      onClick: () => setState(s => ({
        ...s,
        tab: "lineup"
      }))
    }, untimed.length > 4 ? `See all ${untimed.length} in the lineup` : "Browse lineup")));
  }
  if (!set) {
    return React.createElement("section", {
      style: {
        padding: "0 20px"
      }
    }, React.createElement("div", {
      className: "duo-card",
      style: {
        padding: 16
      }
    }, React.createElement(DuoSect, {
      title: "Your plan"
    }), React.createElement("p", {
      className: "duo-body duo-ink2",
      style: {
        margin: "10px 0 14px"
      }
    }, saved.length ? "Your saved sets are all done." : "Save a few sets and your night shows up here."), React.createElement("button", {
      className: "duo-btn pri",
      style: {
        width: "100%"
      },
      onClick: () => setState({
        ...state,
        tab: "lineup"
      })
    }, "Browse lineup")));
  }
  var acts = setActs(set, savedIds),
    names = setActsLine(acts),
    full = acts.map(a => a.name).join(" + ");
  var stage = STAGES.find(s => s.id === set.stage) || UNPLACED_STAGE;
  var {
    w: win,
    s: startMs,
    e: endMs
  } = winMs(set);
  var minsLeft = Math.max(0, Math.round((endMs - now) / 60000));
  var pct = live ? Math.min(100, Math.max(0, Math.round((now - startMs) / (endMs - startMs) * 100))) : 0;
  var minsUntil = Math.round((startMs - now) / 60000);
  var until = minsUntil < 60 ? `In ${Math.max(1, minsUntil)} min` : minsUntil < 12 * 60 ? `In ${Math.floor(minsUntil / 60)} hr ${minsUntil % 60} min` : FESTIVAL_CONFIG.dayDates?.[set.day]?.name || `Day ${set.day}`;
  var clash = (plan || []).find(p => p.conflict && !p.isPast) || null;
  var side = a => {
    var st = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
    return React.createElement("button", {
      key: a.id,
      className: "duo-press",
      onClick: () => open(a.id),
      "aria-label": `${a.name}, ${fmt12(a.start)}, ${st.name}`,
      style: {
        display: "flex",
        alignItems: "center",
        gap: 10,
        minHeight: 44
      }
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 30,
      ring: "cl"
    }), React.createElement("span", {
      style: {
        minWidth: 0
      }
    }, React.createElement("span", {
      className: "duo-name",
      style: {
        display: "block",
        fontWeight: 600,
        fontSize: 14,
        lineHeight: 1.29,
        fontFamily: "var(--f-ui)"
      }
    }, actDisplayName(a.name)), React.createElement("span", {
      className: "duo-data-s duo-ink2",
      style: {
        display: "block",
        marginTop: 2
      }
    }, duoClock(a.start), " · ", st.name.toUpperCase())));
  };
  return React.createElement("section", {
    style: {
      padding: "0 20px"
    }
  }, React.createElement("div", {
    className: "duo-card duo-lift",
    "data-duo-plan": true,
    style: {
      padding: "14px 16px"
    }
  }, React.createElement(DuoSect, {
    title: React.createElement("button", {
      className: "duo-press",
      onClick: onOpenNight,
      "aria-label": "Your plan, open my night",
      style: {
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        width: "auto",
        minHeight: 32,
        color: "inherit",
        font: "inherit",
        letterSpacing: "inherit",
        textTransform: "inherit"
      }
    }, "Your plan", React.createElement("svg", {
      "aria-hidden": "true",
      width: "12",
      height: "12",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2.2",
      strokeLinecap: "round",
      strokeLinejoin: "round"
    }, React.createElement("path", {
      d: "M9 5l7 7-7 7"
    }))),
    right: live ? React.createElement(DuoLive, null) : React.createElement("span", {
      className: "duo-label duo-ink3"
    }, "Next · ", until)
  }), React.createElement("button", {
    className: "duo-press",
    onClick: () => open(set.id),
    "aria-label": `${full}, ${stage.name}, ${live ? `live until ${fmt12(win.end)}` : `${until}, ${fmt12(win.start)}`}`,
    style: {
      display: "flex",
      alignItems: "flex-start",
      justifyContent: "space-between",
      gap: 14,
      marginTop: 12
    }
  }, React.createElement("span", {
    style: {
      display: "flex",
      alignItems: "flex-start",
      gap: 12,
      minWidth: 0
    }
  }, React.createElement(DuoAvatar, {
    name: full,
    size: 52,
    ring: "on"
  }), React.createElement("span", {
    style: {
      minWidth: 0,
      paddingTop: 3
    }
  }, React.createElement("span", {
    className: "duo-name",
    style: {
      display: "block",
      fontWeight: 700,
      fontSize: 18,
      lineHeight: 1.222,
      fontFamily: "var(--f-ui)"
    }
  }, names), React.createElement("span", {
    className: "duo-data-s duo-ink3",
    style: {
      display: "block",
      marginTop: 4
    }
  }, React.createElement("span", {
    className: "np-pair"
  }, React.createElement("span", null, stage.name.toUpperCase()), React.createElement("span", null, live ? `TO ${duoClock(win.end)}` : duoClock(win.start)))))), live && React.createElement("span", {
    className: "duo-wide",
    style: {
      textAlign: "right",
      flex: "none"
    }
  }, React.createElement("span", {
    className: "duo-clock",
    style: {
      display: "block"
    }
  }, minsLeft), React.createElement("span", {
    className: "duo-data-s duo-ink3",
    style: {
      display: "block",
      marginTop: 3
    }
  }, "MIN LEFT"))), live && React.createElement("div", {
    className: "duo-narrow duo-data-s duo-ink3",
    style: {
      marginTop: 10,
      textAlign: "right"
    }
  }, minsLeft, " MIN LEFT"), live && React.createElement("div", {
    className: "duo-track",
    style: {
      marginTop: 12
    },
    role: "progressbar",
    "aria-label": "Set progress",
    "aria-valuenow": pct,
    "aria-valuemin": 0,
    "aria-valuemax": 100
  }, React.createElement("b", {
    style: {
      width: `${pct}%`
    }
  })), clash && React.createElement("div", {
    className: "duo-well",
    style: {
      marginTop: 14,
      padding: 12
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8
    }
  }, React.createElement("span", {
    className: "duo-label duo-clash"
  }, "Clash", React.createElement("span", {
    className: "duo-wide",
    style: {
      display: "inline"
    }
  }, " · pick one")), React.createElement("button", {
    className: "duo-link",
    onClick: onOpenNight
  }, "Choose")), React.createElement("div", {
    style: {
      display: "grid",
      gap: 4,
      marginTop: 4
    }
  }, side(clash.clashes[0]), side(clash.artist)))));
}
function duoStageNowNext() {
  var night = NOW.night;
  var nowMin = toNightMin(NOW.time);
  var lineup = activeLineup();
  return STAGES.map(stage => {
    var on = lineup.find(a => a.stage === stage.id && isSetLive(a)) || null;
    var next = night == null ? null : lineup.filter(a => a.stage === stage.id && a.day === night && a.start && toNightMin(a.start) > nowMin && a !== on).sort((a, b) => toNightMin(a.start) - toNightMin(b.start))[0] || null;
    var all = x => x ? [x, ...lineup.filter(a => sameSet(a, x))] : [];
    return {
      stage,
      on,
      next,
      onAll: all(on),
      nextAll: all(next)
    };
  }).filter(r => r.on || r.next);
}
function DuoStageBoard({
  state,
  setState
}) {
  var rows = duoStageNowNext();
  var savedSet = new Set(state.saved || []);
  var [allStages, setAllStages] = React.useState(false);
  var lead = new Set(rows.filter(r => [...r.onAll, ...r.nextAll].some(a => savedSet.has(a.id))).map(r => r.stage.id));
  for (var r of rows) {
    if (lead.size >= 3) break;
    if (r.on) lead.add(r.stage.id);
  }
  for (var _r of rows) {
    if (lead.size >= 3) break;
    lead.add(_r.stage.id);
  }
  if (!rows.length) return null;
  var folded = rows.length > 4 && !allStages;
  var shown = folded ? rows.filter(r => lead.has(r.stage.id)) : rows;
  var liveCount = rows.filter(r => r.on).length;
  var cell = (a, detail, spoken, tag) => a ? React.createElement("button", {
    key: a.id,
    className: "duo-press",
    onClick: () => setState({
      ...state,
      artist: a.id
    }),
    "aria-label": `${a.name}, ${spoken}`,
    style: {
      display: "flex",
      alignItems: "flex-start",
      gap: 10,
      minWidth: 0,
      minHeight: 44
    }
  }, React.createElement(DuoAvatar, {
    name: a.name,
    size: 36,
    ring: savedSet.has(a.id) ? "on" : ""
  }), React.createElement("span", {
    style: {
      minWidth: 0,
      paddingTop: 1
    }
  }, React.createElement("span", {
    className: "duo-name",
    style: {
      display: "block",
      fontWeight: 600,
      fontSize: 14,
      lineHeight: 1.29,
      fontFamily: "var(--f-ui)"
    }
  }, actDisplayName(a.name)), React.createElement("span", {
    className: "duo-data-s duo-ink3",
    style: {
      display: "block",
      marginTop: 3
    }
  }, React.createElement("span", {
    className: "duo-sb-tag"
  }, tag.toUpperCase(), " · "), detail))) : React.createElement("span", {
    className: "duo-body-s duo-ink3",
    style: {
      fontWeight: 400,
      paddingTop: 8
    }
  }, React.createElement("span", {
    className: "duo-sb-tag"
  }, tag, " · "), "Stage closed");
  var cells = (acts, detail, spoken, tag) => acts.length > 1 ? React.createElement("div", {
    style: {
      display: "grid",
      gap: 8,
      minWidth: 0,
      alignContent: "start"
    }
  }, acts.map(a => cell(a, detail, spoken, tag))) : cell(acts[0], detail, spoken, tag);
  return React.createElement("section", {
    style: {
      padding: "0 20px"
    },
    "data-duo-stages": true
  }, React.createElement(DuoSect, {
    title: folded ? `${shown.length} of ${rows.length} stages` : "Every stage",
    right: React.createElement("span", {
      className: "duo-data-s duo-ink3"
    }, liveCount, " LIVE")
  }), React.createElement("div", {
    className: "duo-card",
    style: {
      marginTop: 10,
      overflow: "hidden"
    }
  }, React.createElement("div", {
    className: "duo-sb-grid duo-sb-head",
    style: {
      padding: "10px 16px 8px"
    }
  }, React.createElement(DuoLive, null, "Now"), React.createElement("span", {
    className: "duo-label duo-ink3"
  }, "Next")), shown.map(({
    stage,
    on,
    next,
    onAll,
    nextAll
  }) => React.createElement("div", {
    key: stage.id,
    className: "duo-hair",
    style: {
      padding: "12px 16px 14px"
    }
  }, React.createElement("div", {
    className: "duo-ink2",
    style: {
      font: "600 13px/1.23 var(--f-ui)"
    }
  }, stage.name), React.createElement("div", {
    className: "duo-sb-grid",
    style: {
      marginTop: 10
    }
  }, cells(onAll, on ? `TO ${duoClock(on.end)}` : "", on ? `until ${fmt12(on.end)}` : "", "Now"), cells(nextAll, next ? duoClock(next.start) : "", next ? `next at ${fmt12(next.start)}` : "", "Next")))), rows.length > 4 && React.createElement("button", {
    className: "duo-link duo-hair",
    "data-duo-stages-toggle": true,
    "aria-expanded": !folded,
    onClick: () => setAllStages(v => !v),
    style: {
      width: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      padding: "0 16px",
      minHeight: 48,
      textAlign: "left"
    }
  }, React.createElement("span", null, folded ? `All ${rows.length} stages` : "Fewer stages"), React.createElement("svg", {
    "aria-hidden": "true",
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    style: {
      transform: folded ? "none" : "rotate(180deg)",
      transition: "transform .2s"
    }
  }, React.createElement("path", {
    d: "M6 9l6 6 6-6"
  })))));
}
function FieldNotice({
  eyebrow,
  text,
  action,
  onAction,
  onDismiss,
  warn
}) {
  return React.createElement("div", {
    role: "status",
    className: "duo-card",
    style: {
      margin: "0 20px",
      display: "flex",
      alignItems: "center",
      gap: 4,
      padding: "10px 4px 10px 16px"
    }
  }, React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, eyebrow && React.createElement("div", {
    className: `duo-label ${warn ? "duo-sun" : "duo-ink3"}`,
    style: {
      display: "flex",
      alignItems: "center",
      gap: 6,
      marginBottom: 4
    }
  }, warn && React.createElement("svg", {
    "aria-hidden": "true",
    width: "13",
    height: "13",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.2",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 3.5 L21.5 20 H2.5 Z"
  }), React.createElement("path", {
    d: "M12 10 V14"
  }), React.createElement("path", {
    d: "M12 17 V17.2"
  })), eyebrow), React.createElement("div", {
    className: "duo-body",
    style: {
      fontSize: 15
    }
  }, text)), action && React.createElement("button", {
    className: "duo-link",
    onClick: onAction,
    style: {
      padding: "0 12px",
      fontSize: 15
    }
  }, action), onDismiss && React.createElement("button", {
    onClick: onDismiss,
    "aria-label": "Dismiss",
    style: {
      ...fieldIconBtn,
      color: "var(--ink-3)"
    }
  }, React.createElement("svg", {
    width: "16",
    height: "16",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M6 6 L18 18 M18 6 L6 18"
  }))));
}
function LiveAcrossStrip({
  strip,
  state,
  setState
}) {
  var savedSet = new Set(state.saved || []);
  var liveCount = strip.filter(s => s.artist).length;
  return React.createElement("div", {
    style: {
      marginBottom: 18
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 8
    }
  }, React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 10,
      letterSpacing: 1.6,
      color: "var(--muted)",
      fontWeight: 600
    }
  }, "LIVE ACROSS STAGES"), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.2,
      color: "var(--ember-ink)"
    }
  }, liveCount, "/", strip.length, " ON")), React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 7,
      overflowX: "auto",
      scrollbarWidth: "none",
      marginRight: -16,
      paddingRight: 16
    }
  }, strip.map(({
    stage,
    artist,
    upcoming,
    minsUntil
  }) => {
    var acts = setActs(artist || upcoming, state.saved),
      lead = acts[0],
      names = acts.map(a => a.name).join(" + ");
    var isSaved = !!artist && savedSet.has(lead.id);
    var nextSaved = !!upcoming && savedSet.has(lead.id);
    var nameWrap = acts.length > 1 ? {
      overflowWrap: "anywhere"
    } : {
      whiteSpace: "nowrap",
      overflow: "hidden",
      textOverflow: "ellipsis"
    };
    return React.createElement("button", {
      key: stage.id,
      onClick: () => {
        if (lead) return setState({
          ...state,
          tab: "home",
          artist: lead.id
        });
        setState({
          ...state,
          tab: "map",
          focusStage: stage.id
        });
      },
      style: {
        flexShrink: 0,
        width: 136,
        textAlign: "left",
        padding: "9px 11px",
        borderRadius: 13,
        background: isSaved ? "rgba(var(--signal-rgb),0.12)" : artist ? "var(--paper-2)" : "transparent",
        border: `1px solid ${isSaved ? "rgba(var(--signal-rgb),0.4)" : artist ? "var(--line)" : "var(--line-2)"}`,
        borderLeft: `3px solid ${isSaved ? "var(--signal)" : "var(--line-2)"}`,
        cursor: "pointer",
        opacity: artist || upcoming ? 1 : 0.45
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 4
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        alignItems: "center",
        gap: 5
      }
    }, artist && React.createElement("span", {
      style: {
        width: 6,
        height: 6,
        borderRadius: 6,
        background: "var(--signal)",
        boxShadow: "0 0 0 3px rgba(var(--signal-rgb),0.2)",
        animation: "pulse 1.6s ease-in-out infinite",
        flexShrink: 0
      }
    }), React.createElement("span", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.2,
        color: "var(--text-2)",
        fontWeight: 700
      }
    }, stage.short)), isSaved && React.createElement("svg", {
      width: "9",
      height: "9",
      viewBox: "0 0 24 24",
      fill: "var(--signal-ink)",
      stroke: "none"
    }, React.createElement("path", {
      d: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"
    }))), artist ? React.createElement(React.Fragment, null, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 14,
        lineHeight: 1.1,
        marginTop: 4,
        color: "var(--ink)",
        ...nameWrap
      }
    }, names), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        marginTop: 2
      }
    }, fmt12(artist.start), "–", fmt12(artist.end))) : upcoming ? React.createElement(React.Fragment, null, React.createElement("div", {
      style: {
        fontSize: 10,
        lineHeight: 1.15,
        marginTop: 4,
        color: nextSaved ? "var(--signal-ink)" : "var(--muted)",
        fontStyle: "italic",
        ...nameWrap
      }
    }, names), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1,
        color: "var(--muted)",
        marginTop: 2
      }
    }, "IN ", minsUntil, "m · ", fmt12(upcoming.start))) : React.createElement(React.Fragment, null, React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 13,
        lineHeight: 1.1,
        marginTop: 4,
        color: "var(--muted)"
      }
    }, "Stage dark"), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1,
        color: "var(--muted)",
        marginTop: 2
      }
    }, stage.name.toUpperCase())));
  })));
}
function TonightsPlan({
  plan,
  state,
  setState
}) {
  var conflicts = plan.flatMap(p => p.clashes.map(b => [b, p.artist]));
  var clashN = conflicts.length;
  var tightN = plan.filter(p => p.tight && !p.conflict).length;
  var bannerText = clashN && tightN ? `${clashN} clash${clashN > 1 ? "es" : ""} · ${tightN} tight transition${tightN > 1 ? "s" : ""}` : clashN ? `${clashN} clash${clashN > 1 ? "es" : ""}` : `${tightN} tight transition${tightN > 1 ? "s" : ""} · check leave-by times`;
  var [resolverOpen, setResolverOpen] = React.useState(false);
  var [splitPair, setSplitPair] = React.useState(null);
  var untimed = savedUntimedTonight(savedInLineup(state.saved));
  return React.createElement(React.Fragment, null, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 10
    }
  }, React.createElement("h3", {
    className: "duo-sect"
  }, "Tonight's plan"), React.createElement("button", {
    onClick: () => setState({
      ...state,
      tab: "lineup"
    }),
    className: "duo-link"
  }, "All →")), plan.length === 0 ? React.createElement("div", {
    className: "duo-well",
    style: {
      padding: "20px 16px",
      textAlign: "center"
    }
  }, React.createElement("div", {
    className: "duo-headline"
  }, untimed.length ? "Set times aren't out yet" : "No sets saved for tonight"), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      marginTop: 4,
      fontWeight: 400
    }
  }, untimed.length ? `Saved for tonight: ${untimed.map(a => actDisplayName(a.name)).join(", ")}.` : "Tap + on any set in the Lineup to add it.")) : React.createElement(React.Fragment, null, (clashN > 0 || tightN > 0) && React.createElement("div", {
    className: "duo-card",
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 10,
      padding: "6px 6px 6px 14px",
      marginBottom: 10,
      minHeight: 52
    }
  }, React.createElement("span", {
    className: "duo-body-s",
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      minWidth: 0,
      fontWeight: 400
    }
  }, React.createElement("i", {
    "aria-hidden": "true",
    style: {
      width: 8,
      height: 8,
      borderRadius: "50%",
      background: clashN ? "var(--clash)" : "var(--sun)",
      flexShrink: 0
    }
  }), React.createElement("span", {
    "data-plan-banner": true
  }, bannerText)), conflicts.length > 0 && React.createElement("button", {
    onClick: () => setResolverOpen(r => !r),
    "aria-expanded": resolverOpen,
    className: "duo-chip"
  }, React.createElement("span", null, resolverOpen ? "Close" : "Resolve"))), splitPair && React.createElement("div", {
    style: {
      margin: "0 -4px 10px"
    }
  }, React.createElement(SplitNightSheet, {
    pair: splitPair,
    onDone: () => {
      setSplitPair(null);
      setResolverOpen(false);
    },
    onCancel: () => setSplitPair(null)
  })), !splitPair && resolverOpen && conflicts.length > 0 && React.createElement("div", {
    style: {
      margin: "0 -4px 10px"
    }
  }, React.createElement(ConflictResolver, {
    conflicts: conflicts,
    onKeep: (keepId, dropId) => {
      noteClashLoser(dropId);
      setState(s => ({
        ...s,
        saved: s.saved.filter(id => id !== dropId)
      }));
      setResolverOpen(false);
    },
    onKeepBoth: pair => acceptClash(pair[0], pair[1]),
    onSplit: pair => setSplitPair(pair)
  })), plan.map(p => React.createElement(PlanRow, {
    key: p.artist.id,
    entry: p,
    state: state,
    setState: setState,
    onEditSplit: setSplitPair
  }))), NOW.night != null && React.createElement(KeepAlertsRows, {
    acts: activeLineup(state.saved).filter(a => a.day === NOW.night),
    saved: state.saved,
    style: {
      margin: "10px 0 0"
    }
  }), plan.length > 0 && React.createElement(PhotoCreditLink, null));
}
function PlanRow({
  entry,
  state,
  setState,
  onEditSplit
}) {
  var {
    artist: a,
    prev,
    walk,
    minsUntil,
    isLive,
    isPast,
    leaveBy,
    tight,
    conflict,
    accepted,
    win
  } = entry;
  var stage = STAGES.find(s => s.id === a.stage) || UNPLACED_STAGE;
  var leaveByLabel = leaveBy != null ? (() => {
    var m = (leaveBy % (24 * 60) + 24 * 60) % (24 * 60);
    var h = Math.floor(m / 60) % 24;
    var mm = m % 60;
    return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  })() : null;
  return React.createElement("div", null, prev && walk !== 0 && React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "4px 0 4px 56px",
      marginBottom: 2
    }
  }, React.createElement("div", {
    style: {
      width: 1.5,
      height: 18,
      background: tight ? "var(--clash)" : "var(--line-2)"
    }
  }), React.createElement("span", {
    className: "duo-data-s",
    style: {
      color: tight ? "var(--clash)" : "var(--ink-2)"
    }
  }, walk != null ? `${walk} min walk · ` : "", prev.stage === a.stage ? "Same stage" : `${STAGES.find(s => s.id === prev.stage)?.short || "TBA"} → ${stage?.short || "TBA"}`, leaveByLabel && ` · leave by ${leaveByLabel}`)), React.createElement("div", {
    "data-plan-row": a.id,
    onClick: () => setState({
      ...state,
      tab: "home",
      artist: a.id
    }),
    className: "duo-lrow" + (isLive ? " live" : ""),
    style: {
      cursor: "pointer",
      margin: 0,
      paddingLeft: 4
    }
  }, React.createElement("div", {
    style: {
      width: 72,
      flexShrink: 0
    }
  }, React.createElement("div", {
    className: "duo-data",
    style: {
      fontSize: 13,
      color: isPast ? "var(--ink-3)" : "var(--ink)"
    }
  }, fmt12(win && win.partial ? win.start : a.start)), React.createElement("div", {
    className: "duo-data-s",
    style: {
      color: isLive ? "var(--live)" : "var(--ink-2)",
      marginTop: 1
    }
  }, isLive ? "Live" : isPast ? "Done" : minsUntil < 60 ? `${minsUntil}m` : `${Math.floor(minsUntil / 60)}h${(minsUntil % 60).toString().padStart(2, "0")}`)), React.createElement(DuoAvatar, {
    name: a.name,
    size: 42,
    ring: conflict ? "cl" : isLive ? "on" : ""
  }), React.createElement("div", {
    style: {
      flex: 1,
      minWidth: 0
    }
  }, React.createElement("div", {
    className: "duo-headline duo-name",
    style: {
      fontWeight: 700,
      color: isPast ? "var(--ink-2)" : "var(--ink)"
    }
  }, actDisplayName(a.name)), React.createElement("div", {
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400
    }
  }, stage.name, conflict ? React.createElement("span", {
    style: {
      color: "var(--clash)"
    }
  }, " · clash") : accepted ? React.createElement("span", {
    "data-overlap-accepted": true
  }, " · overlap accepted") : ""), win && win.partial && React.createElement("div", {
    "data-attend-window": a.id,
    className: "duo-body-s duo-ink2",
    style: {
      fontWeight: 400,
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      columnGap: 10
    }
  }, React.createElement("span", null, attendWindowLabel(a, win)), win.with && ARTISTS.find(x => x.id === win.with) && React.createElement("button", {
    type: "button",
    className: "duo-link",
    "data-attend-edit": true,
    onClick: e => {
      e.stopPropagation();
      onEditSplit?.([a, ARTISTS.find(x => x.id === win.with)]);
    }
  }, "Edit"), React.createElement("button", {
    type: "button",
    className: "duo-link",
    "data-attend-reset": true,
    onClick: e => {
      e.stopPropagation();
      resetAttendWindow(a.id);
      if (win.with) resetAttendWindow(win.with);
    }
  }, "Reset"))), React.createElement("svg", {
    "aria-hidden": "true",
    width: "14",
    height: "14",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "var(--ink-3)",
    strokeWidth: "2",
    strokeLinecap: "round",
    style: {
      flexShrink: 0
    }
  }, React.createElement("path", {
    d: "M9 6 L15 12 L9 18"
  }))));
}
function CountdownPart({
  n,
  label
}) {
  return React.createElement("div", {
    style: {
      display: "flex",
      flexDirection: "column",
      alignItems: "flex-start"
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 52,
      lineHeight: 0.92,
      letterSpacing: -1.5,
      color: "var(--ink)",
      fontVariantNumeric: "tabular-nums"
    }
  }, String(n).padStart(2, "0")), React.createElement("div", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.5,
      color: "var(--muted)",
      marginTop: 2,
      fontWeight: 600
    }
  }, label));
}
function homeBtn(kind) {
  var base = {
    border: "none",
    cursor: "pointer",
    borderRadius: 999,
    padding: "11px 16px",
    fontFamily: "Geist Mono, monospace",
    fontSize: 10,
    letterSpacing: 1.2,
    fontWeight: 500,
    textTransform: "uppercase"
  };
  if (kind === "solid") return {
    ...base,
    background: "var(--ink)",
    color: "var(--paper)"
  };
  if (kind === "ghost") return {
    ...base,
    background: "rgba(var(--ink-rgb),0.15)",
    color: "var(--ink)",
    backdropFilter: "blur(6px)"
  };
  return base;
}
function AlertsDrawer({
  alerts,
  onClose,
  onOpenMap,
  onOpenLineup
}) {
  var inkFor = k => ({
    reminder: "var(--sun)",
    friend: "var(--acc)",
    safety: "var(--alert)",
    conflict: "var(--clash)",
    drop: "var(--live)"
  })[k] || "var(--ink)";
  return React.createElement(FieldSheet, {
    title: "Alerts",
    eyebrow: "Live feed",
    onClose: onClose
  }, !alerts.length && React.createElement("div", {
    style: {
      padding: "14px 0 10px"
    }
  }, React.createElement("div", {
    style: {
      font: "700 20px/1.1 var(--f-ui)",
      letterSpacing: "-0.02em"
    }
  }, "Nothing yet."), React.createElement("div", {
    style: {
      fontSize: 13,
      color: "var(--muted)",
      marginTop: 6,
      lineHeight: 1.4
    }
  }, "Clashes in your plan, friend pings and weather warnings land here.")), alerts.map(a => {
    var onClick = a.kind === "conflict" ? onOpenLineup : a.kind === "friend" ? onOpenMap : null;
    var Row = onClick ? "button" : "div";
    return React.createElement(Row, {
      key: a.id,
      onClick: onClick || undefined,
      style: {
        display: "flex",
        gap: 12,
        width: "100%",
        minHeight: 44,
        padding: "12px 0",
        borderBottom: "1px solid var(--line)",
        background: "none",
        border: 0,
        borderBottomWidth: 1,
        color: "inherit",
        font: "inherit",
        textAlign: "left",
        cursor: onClick ? "pointer" : "default",
        opacity: a.unread ? 1 : 0.7
      }
    }, React.createElement("div", {
      style: {
        width: 4,
        background: inkFor(a.kind),
        flexShrink: 0,
        alignSelf: "stretch",
        opacity: a.unread ? 1 : 0.4
      }
    }), React.createElement("div", {
      style: {
        flex: 1,
        minWidth: 0
      }
    }, React.createElement("div", {
      style: {
        display: "flex",
        justifyContent: "space-between",
        gap: 8
      }
    }, React.createElement("div", {
      style: {
        font: "700 16px/1.15 var(--f-ui)",
        letterSpacing: "-0.01em"
      }
    }, a.title), React.createElement("div", {
      className: "np-mono",
      style: {
        color: "var(--muted)",
        whiteSpace: "nowrap"
      }
    }, a.time)), React.createElement("div", {
      style: {
        fontSize: 12,
        color: "var(--muted)",
        marginTop: 3,
        lineHeight: 1.35
      }
    }, a.body)));
  }));
}
function DontMissStrip({
  day,
  state,
  setState
}) {
  var moments = React.useMemo(() => {
    return activeLineup().filter(a => a.day === day && (typeof isLegendary === "function" ? isLegendary(a) : false)).sort((a, b) => toNightMin(a.start) - toNightMin(b.start)).slice(0, 6);
  }, [day]);
  if (!moments.length) return null;
  var dayMeta = FESTIVAL_CONFIG.dayDates[day];
  return React.createElement("div", {
    style: {
      marginTop: 22
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "baseline",
      justifyContent: "space-between",
      marginBottom: 10
    }
  }, React.createElement("div", {
    className: "serif",
    style: {
      fontSize: 22
    }
  }, "Don't ", React.createElement("span", {
    style: {
      fontStyle: "italic",
      color: "var(--signal-ink)"
    }
  }, "miss")), React.createElement("span", {
    className: "mono",
    style: {
      fontSize: 9,
      letterSpacing: 1.3,
      color: "var(--muted)"
    }
  }, dayMeta?.name?.toUpperCase() || `DAY ${day}`, " · LEGENDARY")), React.createElement("div", {
    className: "no-scrollbar",
    style: {
      display: "flex",
      gap: 8,
      overflowX: "auto",
      scrollbarWidth: "none",
      marginRight: -16,
      paddingRight: 16
    }
  }, moments.map(a => {
    var stage = STAGES.find(s => s.id === a.stage);
    var isSunrise = stage?.id === FESTIVAL_CONFIG.mainStageId && parseInt(a.end) >= 5 && parseInt(a.end) < 6;
    return React.createElement("button", {
      key: a.id,
      onClick: () => setState({
        ...state,
        tab: "home",
        artist: a.id
      }),
      style: {
        flexShrink: 0,
        width: 168,
        padding: "10px 11px",
        textAlign: "left",
        borderRadius: 14,
        border: "1px solid rgba(var(--signal-rgb),0.45)",
        background: "linear-gradient(135deg, rgba(var(--signal-rgb),0.10) 0%, rgba(var(--signal-rgb),0.06) 100%)",
        cursor: "pointer"
      }
    }, React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 8,
        letterSpacing: 1.4,
        color: "var(--signal-ink)",
        fontWeight: 800
      }
    }, isSunrise ? "🌅 SUNRISE SET" : "★ B2B COLLAB"), React.createElement("div", {
      className: "serif",
      style: {
        fontSize: 16,
        lineHeight: 1.1,
        marginTop: 5,
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis"
      }
    }, a.name), React.createElement("div", {
      className: "mono",
      style: {
        fontSize: 9,
        letterSpacing: 1.1,
        color: "var(--muted)",
        marginTop: 4,
        textTransform: "uppercase"
      }
    }, stage?.short || "", " · ", fmt12(a.start)));
  })));
}
function ftSections() {
  var c = FESTIVAL_CONFIG;
  if (Array.isArray(c.guide) && c.guide.length) return c.guide;
  var hrs = c.hours;
  var doors = hrs && hrs.open && hrs.close ? `${hrs.label || "Doors"} ${fmt12(hrs.open)} – ${fmt12(hrs.close)}${hrs.daily ? " daily" : ""}.` : null;
  var where = [c.location || c.locationShort, c.dates].filter(Boolean).join(" · ");
  return [{
    id: "gates",
    icon: "🚪",
    title: "Before you go",
    items: [where ? where + "." : null, doors, "Gates, bag policy and re-entry are on the official site. Check them the day before; they change.", "Bring a photo ID and a charged phone, and screenshot your ticket."].filter(Boolean)
  }, {
    id: "lingo",
    icon: "🗣️",
    title: "Words you'll hear",
    items: ["Set times — when each act plays. The Lineup has every day.", "Headliner — the top-billed act, usually closing the main stage.", "Clash — two sets you want at the same time. Save both and Today shows which is on.", "Totem — a tall sign so your group can find you in the crowd."]
  }, {
    id: "survive",
    icon: "💧",
    title: "Look after yourself",
    items: ["Drink water before you're thirsty.", "Earplugs. Your future self will thank you.", "Eat real food before the headliners.", "If you or a friend feels off, go to the nearest medical or info tent."]
  }, {
    id: "travel",
    icon: "🚌",
    title: "Getting there & back",
    items: ["Phone signal drops in a crowd. Set a meeting point with your group BEFORE entering.", "Plan the way home before the last set; everyone leaves at once."]
  }, {
    id: "day1",
    icon: "🌅",
    title: "Recommended Day 1",
    items: ["Arrive early and walk the grounds once to find your bearings.", "Anchor for one full set, then wander. Don't try to chase everything.", "Save sets in the Lineup and Today prints your night in order."]
  }];
}
function FirstTimerGuide({
  onClose,
  onOpenMap,
  onOpenLineup
}) {
  var [openIdx, setOpenIdx] = React.useState(0);
  var jump = primary => ({
    flex: 1,
    minHeight: 44,
    padding: "0 12px",
    cursor: "pointer",
    background: primary ? "var(--ink)" : "var(--paper)",
    color: primary ? "var(--paper)" : "var(--ink)",
    border: primary ? "none" : "1px solid var(--line-2)",
    borderRadius: "var(--rad-sm)",
    font: "700 10px/1.2 var(--f-data)",
    letterSpacing: "0.13em",
    textTransform: "uppercase"
  });
  var footer = React.createElement("div", {
    style: {
      display: "flex",
      gap: 8
    }
  }, React.createElement("button", {
    onClick: onOpenMap,
    style: jump(true)
  }, "Explore map"), React.createElement("button", {
    onClick: onOpenLineup,
    style: jump(false)
  }, "Browse lineup"));
  return React.createElement(FieldSheet, {
    title: "The basics",
    eyebrow: `First time at ${FESTIVAL_CONFIG.brand}`,
    footer: footer,
    onClose: onClose
  }, ftSections().map((s, i) => {
    var isOpen = openIdx === i;
    return React.createElement("div", {
      key: s.id,
      style: {
        borderBottom: "1px solid var(--line)"
      }
    }, React.createElement("button", {
      onClick: () => setOpenIdx(isOpen ? -1 : i),
      "aria-expanded": isOpen,
      style: {
        width: "100%",
        minHeight: 56,
        padding: "12px 0",
        display: "flex",
        alignItems: "center",
        gap: 14,
        background: "none",
        border: 0,
        color: "inherit",
        textAlign: "left",
        cursor: "pointer",
        font: "inherit"
      }
    }, React.createElement("span", {
      className: "np-idx",
      style: {
        color: "var(--ink-3)"
      }
    }, String(i + 1).padStart(2, "0")), React.createElement("span", {
      style: {
        flex: 1,
        font: "700 18px/1.15 var(--f-ui)",
        letterSpacing: "-0.02em"
      }
    }, s.title), React.createElement("svg", {
      "aria-hidden": "true",
      width: "16",
      height: "16",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      strokeWidth: "2",
      strokeLinecap: "round",
      strokeLinejoin: "round",
      style: {
        flexShrink: 0,
        transform: isOpen ? "rotate(180deg)" : "none",
        transition: "transform .2s"
      }
    }, React.createElement("path", {
      d: "M6 9l6 6 6-6"
    }))), isOpen && React.createElement("ul", {
      style: {
        listStyle: "none",
        margin: 0,
        padding: "0 0 16px 38px"
      }
    }, s.items.map((it, k) => React.createElement("li", {
      key: k,
      style: {
        position: "relative",
        marginTop: 8,
        fontSize: 13,
        lineHeight: 1.4,
        color: "var(--ink)"
      }
    }, React.createElement("span", {
      "aria-hidden": "true",
      style: {
        position: "absolute",
        left: -14,
        top: 7,
        width: 5,
        height: 5,
        borderRadius: 5,
        background: "var(--acc)"
      }
    }), it.replace(/(\d)\s(AM|PM)\b/g, "$1\u00a0$2")))));
  }));
}
function _buildShareUrl(savedIds) {
  var base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?lineup=${savedIds.join(",")}`;
}
function FriendLineupBanner({
  state,
  setState
}) {
  var friendIds = savedInLineup(state.friendLineup);
  var savedSet = new Set(state.saved || []);
  var overlap = friendIds.filter(id => savedSet.has(id));
  var fresh = friendIds.filter(id => !savedSet.has(id));
  var [expanded, setExpanded] = React.useState(false);
  var dismiss = () => setState({
    ...state,
    friendLineup: null,
    friendName: null
  });
  var addAll = () => {
    setState(s => ({
      ...s,
      saved: [...new Set([...s.saved, ...friendIds])]
    }));
  };
  var addOverlap = () => {
    if (!fresh.length) return;
    setState(s => ({
      ...s,
      saved: [...new Set([...s.saved, ...fresh])]
    }));
  };
  return React.createElement("div", {
    className: "duo-card",
    style: {
      marginTop: 18,
      padding: "14px 16px"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8
    }
  }, React.createElement("span", {
    className: "duo-label duo-acc",
    style: {
      minWidth: 0,
      overflowWrap: "anywhere"
    }
  }, "Shared with you", state.friendName ? ` · ${state.friendName}` : ""), React.createElement("button", {
    onClick: dismiss,
    "aria-label": "Dismiss",
    style: {
      background: "transparent",
      border: "none",
      color: "var(--ink-2)",
      cursor: "pointer",
      fontSize: 20,
      minWidth: 44,
      minHeight: 44,
      marginRight: -12,
      lineHeight: 1,
      flexShrink: 0
    }
  }, "×")), React.createElement("div", {
    className: "duo-headline",
    style: {
      fontSize: 20,
      marginBottom: 2
    }
  }, state.friendName ? state.friendName : "Your friend", "’s lineup"), React.createElement("div", {
    className: "duo-data-s duo-ink2",
    style: {
      marginBottom: 6
    }
  }, friendIds.length, " sets saved · ", overlap.length, " match yours", fresh.length > 0 && ` · ${fresh.length} new to you`), React.createElement("div", {
    style: {
      display: "flex",
      gap: 8,
      flexWrap: "wrap"
    }
  }, React.createElement("button", {
    onClick: () => setExpanded(e => !e),
    "aria-expanded": expanded,
    className: "duo-chip"
  }, React.createElement("span", null, expanded ? "Hide sets" : "View sets")), fresh.length > 0 && React.createElement("button", {
    onClick: addOverlap,
    className: "duo-btn pri",
    style: {
      minHeight: 44,
      padding: "0 16px",
      fontSize: 14
    }
  }, "+ Add ", fresh.length, " new"), React.createElement("button", {
    onClick: addAll,
    className: "duo-chip"
  }, React.createElement("span", null, "+ Add all"))), expanded && React.createElement("div", {
    style: {
      marginTop: 10
    }
  }, festivalDayNums().map(day => {
    var dayArtists = friendIds.map(id => ARTISTS.find(a => a.id === id)).filter(a => a && a.day === day).sort((a, b) => toNightMin(a.start) - toNightMin(b.start));
    if (!dayArtists.length) return null;
    var meta = FESTIVAL_CONFIG.dayDates[day];
    return React.createElement("div", {
      key: day,
      style: {
        marginBottom: 8
      }
    }, React.createElement("h3", {
      className: "duo-sect",
      style: {
        margin: "10px 0 2px"
      }
    }, meta.name), dayArtists.map(a => {
      var stage = STAGES.find(s => s.id === a.stage);
      var isOverlap = savedSet.has(a.id);
      return React.createElement("button", {
        key: a.id,
        onClick: () => setState({
          ...state,
          artist: a.id
        }),
        className: "duo-lrow duo-press" + (isOverlap ? " plan" : ""),
        style: {
          display: "flex",
          width: "auto",
          color: "var(--ink)",
          textAlign: "left"
        }
      }, React.createElement("span", {
        className: "duo-data duo-ink2",
        style: {
          width: 72,
          flexShrink: 0,
          fontSize: 13
        }
      }, fmt12(a.start)), React.createElement(DuoAvatar, {
        name: a.name,
        size: 42,
        ring: isOverlap ? "on" : ""
      }), React.createElement("span", {
        style: {
          flex: 1,
          minWidth: 0
        }
      }, React.createElement("span", {
        className: "duo-headline duo-name",
        style: {
          display: "block",
          fontWeight: 700
        }
      }, actDisplayName(a.name)), React.createElement("span", {
        className: "duo-body-s duo-ink2",
        style: {
          display: "block",
          fontWeight: 400
        }
      }, stage?.name, isOverlap ? " · on your plan too" : "")));
    }));
  })));
}
Object.assign(window, {
  HomeScreen,
  FriendLineupBanner
});
var NP_CREAM = "#EEE9D9",
  NP_BLACK = "#1A171A";
function _npLum(hex) {
  var h = hex.replace("#", "");
  var n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  var c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function _npContrast(a, b) {
  var x = _npLum(a),
    y = _npLum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function npAccent(cfg) {
  var p = (cfg || FESTIVAL_CONFIG).print;
  if (!p || !/^#[0-9a-f]{6}$/i.test(p.accent || "")) return null;
  var onBlack = _npContrast(p.accent, NP_BLACK),
    onCream = _npContrast(p.accent, NP_CREAM);
  var ratio = Math.max(onBlack, onCream);
  if (ratio < 3) return null;
  var fg = onBlack >= onCream ? NP_BLACK : NP_CREAM;
  var acc2 = /^#[0-9a-f]{6}$/i.test(p.accent2 || "") ? p.accent2 : null;
  return {
    acc: p.accent,
    fg,
    other: fg === NP_BLACK ? NP_CREAM : NP_BLACK,
    ratio,
    small: ratio >= 4.5,
    acc2
  };
}
function npSchemeVars(cfg) {
  var sk = npAccent(cfg);
  var a2 = sk && sk.acc2;
  return {
    "--np-acc2-on-black": a2 && _npContrast(a2, NP_BLACK) >= 4.5 ? a2 : NP_CREAM,
    "--np-acc2-on-cream": a2 && _npContrast(a2, NP_CREAM) >= 4.5 ? a2 : NP_BLACK
  };
}
function festivalPops(cfg) {
  var c = cfg || FESTIVAL_CONFIG;
  if (!c || !c.print || c.print.pops !== true) return null;
  var sk = npAccent(c);
  if (!sk || !sk.small) return null;
  var acc2 = sk.acc2 && _npContrast(sk.acc2, sk.fg) >= 4.5 ? sk.acc2 : null;
  return {
    acc: sk.acc,
    acc2,
    on: sk.fg
  };
}
(function applyFestivalPops() {
  try {
    var root = document.documentElement,
      fp = festivalPops();
    if (!fp) {
      root.removeAttribute("data-fest-pop");
      return;
    }
    root.setAttribute("data-fest-pop", "on");
    root.style.setProperty("--fp-acc", fp.acc);
    root.style.setProperty("--fp-on", fp.on);
    if (fp.acc2) root.style.setProperty("--fp-acc2", fp.acc2);
  } catch (e) {}
})();
function NpTool({
  label,
  pressed,
  on,
  onClick,
  children
}) {
  return React.createElement("button", {
    type: "button",
    className: "np-tool",
    onClick: onClick,
    "aria-label": label,
    "aria-pressed": pressed,
    style: on ? {
      textDecoration: "underline",
      textUnderlineOffset: 6
    } : undefined
  }, children);
}
function NpSaveTool() {
  var id = FESTIVAL_CONFIG?.id;
  var can = !!id && typeof isFestivalSaved === "function" && typeof toggleSavedFestival === "function";
  var [saved, setSaved] = React.useState(() => can && isFestivalSaved(id));
  React.useEffect(() => {
    if (!can) return undefined;
    var refresh = () => setSaved(isFestivalSaved(id));
    refresh();
    window.addEventListener("plursky-saved-festivals-change", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("plursky-saved-festivals-change", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [id, can]);
  if (!can) return null;
  var name = FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name || "this festival";
  return React.createElement(NpTool, {
    label: saved ? `Saved: ${name} is in your saved festivals. Tap to remove` : `Save ${name} to your saved festivals`,
    pressed: saved,
    onClick: () => {
      toggleSavedFestival(id);
      setSaved(isFestivalSaved(id));
    }
  }, React.createElement("svg", {
    "data-np-save": saved ? "on" : "off",
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: saved ? "currentColor" : "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M12 3 L14.6 8.6 L20.5 9.3 L16.1 13.4 L17.3 19.3 L12 16.3 L6.7 19.3 L7.9 13.4 L3.5 9.3 L9.4 8.6 Z"
  })));
}
function NpHead({
  online,
  offline,
  onToggleOffline,
  unread,
  onAlerts,
  onSearch
}) {
  return React.createElement("div", {
    className: "np-head",
    "data-np-head": true
  }, React.createElement("span", {
    className: "np-mono-m",
    style: {
      display: "flex",
      flexDirection: "column",
      gap: 3
    }
  }, React.createElement(PlurskyLogo, {
    height: online ? 24 : 21
  }), !online ? React.createElement("b", {
    style: {
      fontWeight: 500,
      whiteSpace: "nowrap",
      lineHeight: 1.2
    }
  }, "NO SIGNAL") : null), React.createElement("span", {
    className: "np-tools"
  }, React.createElement(NpSaveTool, null), onSearch && React.createElement(NpTool, {
    label: "Search artists, stages, genres",
    onClick: onSearch
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round"
  }, React.createElement("path", {
    d: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z M15.3 15.3 20 20"
  }))), React.createElement(NpTool, {
    label: "Offline mode",
    pressed: offline,
    on: offline,
    onClick: onToggleOffline
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round"
  }, offline ? React.createElement(React.Fragment, null, React.createElement("path", {
    d: "M4 4 L20 20"
  }), React.createElement("path", {
    d: "M8.5 16 Q12 13 15.5 16"
  }), React.createElement("circle", {
    cx: "12",
    cy: "19.5",
    r: "0.8",
    fill: "currentColor"
  })) : React.createElement(React.Fragment, null, React.createElement("path", {
    d: "M2 8.5 Q12 -1 22 8.5"
  }), React.createElement("path", {
    d: "M5 12 Q12 5.5 19 12"
  }), React.createElement("path", {
    d: "M8.5 15.5 Q12 12.5 15.5 15.5"
  }), React.createElement("circle", {
    cx: "12",
    cy: "19.5",
    r: "0.8",
    fill: "currentColor"
  })))), React.createElement(NpTool, {
    label: unread ? `Alerts, ${unread} new` : "Alerts",
    onClick: onAlerts
  }, React.createElement("svg", {
    width: "22",
    height: "22",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.8",
    strokeLinecap: "round",
    strokeLinejoin: "round"
  }, React.createElement("path", {
    d: "M6 9 C6 5.5 8.5 3 12 3 C15.5 3 18 5.5 18 9 L18 13 L20 16 L4 16 L6 13 Z"
  }), React.createElement("path", {
    d: "M10 19 Q12 21 14 19"
  })), unread > 0 && React.createElement("span", {
    "aria-hidden": "true",
    style: {
      position: "absolute",
      top: 9,
      right: 9,
      width: 8,
      height: 8,
      borderRadius: 4,
      background: "currentColor"
    }
  }))));
}
function NpTitle({
  word,
  className,
  children
}) {
  var [open, setOpen] = React.useState(false);
  var canSwitch = FESTIVALS_REGISTRY.filter(f => f.available).length > 1;
  return React.createElement(React.Fragment, null, React.createElement("button", {
    type: "button",
    className: className,
    "data-switch": canSwitch ? "on" : undefined,
    onClick: canSwitch ? () => setOpen(true) : undefined,
    disabled: !canSwitch,
    "aria-label": canSwitch ? `${duoFestivalName(FESTIVAL_CONFIG.name)}, switch festival` : undefined
  }, children), open && React.createElement(FestivalSwitcher, {
    onClose: () => setOpen(false)
  }));
}
function npNoBreak(s) {
  return String(s || "").replace(/(\d)\s*([\u2013\u2014-])\s*(\d)/g, (m, a, d, b) => a + "\u2060" + d + "\u2060" + b).replace(/([A-Za-z]{3,})\s(\d)/g, "$1\u00a0$2");
}
function npBarcode(id) {
  var x = 0,
    hsh = 2166136261;
  for (var ch of String(id || "plursky")) {
    hsh ^= ch.charCodeAt(0);
    hsh = Math.imul(hsh, 16777619) >>> 0;
  }
  var stops = [];
  while (x < 88) {
    hsh = Math.imul(hsh ^ hsh >>> 15, 2246822507) >>> 0;
    var w = 1 + (hsh & 3),
      g = 1 + (hsh >>> 2 & 3);
    stops.push(`currentColor ${x}px ${x + w}px, transparent ${x + w}px ${x + w + g}px`);
    x += w + g;
  }
  return `linear-gradient(90deg, ${stops.join(", ")})`;
}
function NpName({
  name
}) {
  return duoFestivalName(name).split(/\s+/).filter(Boolean).map((w, i) => {
    var lead = i ? " " : "";
    return /^[IVX]{2,}$/.test(w) ? React.createElement(React.Fragment, {
      key: i
    }, lead, React.createElement("span", {
      className: "np-roman"
    }, w)) : lead + w;
  });
}
function npPlace(short, city) {
  var has = short && city && city.toLowerCase().split(",").some(p => p.trim() === short.trim().toLowerCase());
  return [has ? null : short, city].filter((x, i, a) => x && a.indexOf(x) === i).join(", ");
}
function NpPoster({
  ended = false
}) {
  var cfg = FESTIVAL_CONFIG;
  var city = (String(cfg.location || "").split(" · ").pop() || "").trim() || null;
  var place = npPlace(cfg.locationShort, city);
  var m = !ended && typeof posterCountdownModel === "function" ? posterCountdownModel({
    config: cfg
  }, Date.now()) : null;
  return React.createElement("section", {
    className: "np-poster pk-poster",
    "data-np-poster": true
  }, React.createElement(NpTitle, {
    className: "np-title"
  }, React.createElement("h1", {
    className: "np-word",
    "data-fit-words": true,
    "data-fit-min": "32"
  }, React.createElement(NpName, {
    name: cfg.name
  }))), React.createElement("p", {
    className: "pk-when"
  }, npNoBreak(cfg.dates), place ? React.createElement(React.Fragment, null, " · ", React.createElement("span", null, place)) : null), React.createElement(PrintScene, {
    id: cfg.id,
    eager: true,
    photo: true
  }), React.createElement("div", {
    className: `np-cut pk-band pk-place${festivalPrint(cfg.id).src ? "" : " pk-bare"}`,
    "data-np-cut": true
  }, ended ? React.createElement("b", {
    className: "pk-wrap"
  }, "That's a wrap.") : m ? React.createElement(PrintCount, {
    m: m
  }) : null, React.createElement(PrintScene, {
    id: cfg.id,
    art: true
  })));
}
function PrintCount({
  m
}) {
  var cells = m.phase === "live" ? [[m.cells && m.cells.length ? "happening now" : "live", `Day ${m.big}`]] : m.cells && m.cells.length ? m.cells : [[m.unit, m.big]];
  return React.createElement("dl", {
    className: "pk-count",
    "data-np-stamp": true,
    "aria-label": m.caption
  }, cells.map(([k, v]) => React.createElement("div", {
    key: k
  }, React.createElement("dt", null, String(k).toLowerCase()), React.createElement("dd", null, v))));
}
function npHourWords(t) {
  var [h0, m] = String(t || "").split(":").map(Number);
  if (!isFinite(h0) || !isFinite(m)) return "Tonight.";
  var almost = m >= 45,
    h = (h0 + (almost ? 1 : 0)) % 24,
    n = h % 12 || 12;
  var pre = almost ? "Almost " : "";
  if (h === 0) return almost ? "Almost midnight." : m < 15 ? "Midnight." : "Past midnight.";
  if (h === 12) return almost ? "Almost noon." : m < 15 ? "Noon." : "Past noon.";
  return `${pre}${n} ${h < 12 ? "in the morning" : h < 18 ? "in the afternoon" : h < 21 ? "in the evening" : "at night"}.`;
}
function NpStrip({
  status,
  startsAt,
  tba,
  sunrise,
  live
}) {
  var hour = printHour(FESTIVAL_CONFIG);
  var next = !live && !startsAt && !tba && liveAcrossStages().map(s => s.upcoming).filter(Boolean).sort((a, b) => toNightMin(a.start) - toNightMin(b.start))[0];
  var line = startsAt ? `Starts ${startsAt}` : tba ? "Set times aren't out yet" : live ? `${live} set${live === 1 ? "" : "s"} playing right now` : next ? `Next set at ${fmt12(next.start)}` : "The music is over for tonight";
  return React.createElement("section", {
    className: "np-poster pk-poster pk-live",
    "data-np-strip": true
  }, React.createElement(NpTitle, {
    className: "np-title"
  }, React.createElement("h1", {
    className: "np-strip-word",
    "data-fit-words": true,
    "data-fit-min": "18"
  }, React.createElement(NpName, {
    name: FESTIVAL_CONFIG.name
  }))), React.createElement("p", {
    className: "pk-now",
    "data-fit-words": true,
    "data-fit-min": "32"
  }, hour === "sunrise" && live ? "Sunrise set." : npHourWords(NOW.time)), React.createElement("p", {
    className: "pk-when"
  }, line), React.createElement(PrintScene, {
    id: FESTIVAL_CONFIG.id,
    eager: true,
    photo: true
  }), festivalPrint(FESTIVAL_CONFIG.id).src && React.createElement("div", {
    className: "pk-place"
  }, React.createElement(PrintScene, {
    id: FESTIVAL_CONFIG.id,
    art: true
  })), React.createElement("div", {
    className: "np-cut pk-band",
    "data-np-cut": true
  }, React.createElement("div", {
    className: "pk-row"
  }, React.createElement("b", null, status.replace(/\b([A-Z])([A-Z]{2})\b/g, (m, a, b) => a + b.toLowerCase())), sunrise && React.createElement("span", {
    className: "duo-sun"
  }, "Sunrise ", sunrise, " AM")), React.createElement(NpNightBars, null)));
}
function NpNightBars() {
  var night = NOW.night;
  if (night == null) return null;
  var sets = activeLineup().filter(a => a.day === night && a.start && a.end).map(a => [toNightMin(a.start), toNightMin(a.end)]).filter(([s, e]) => e > s);
  if (sets.length < 4) return null;
  var from = Math.min(...sets.map(s => s[0])),
    to = Math.max(...sets.map(s => s[1])),
    N = 40,
    step = (to - from) / N;
  if (to - from < 120) return null;
  var st = FESTIVAL_CONFIG.sunTimes || {};
  var at = (t, d) => {
    var m = _hhmmMin(t);
    return m == null ? d : m;
  };
  var down = at((st[night] || st[1] || {}).set, 1170),
    up = 1440 + at((st[night + 1] || st[night] || st[1] || {}).rise, 390);
  var count = Array.from({
    length: N
  }, (_, i) => {
    var t = from + (i + .5) * step;
    return sets.filter(([s, e]) => s <= t && t < e).length;
  });
  var top = Math.max(...count, 1),
    now = toNightMin(NOW.time),
    here = Math.floor((now - from) / step);
  var label = t => fmt12(`${String(Math.floor(t / 60) % 24).padStart(2, "0")}:00`).replace(":00", "");
  var first = Math.ceil(from / 60),
    last = Math.floor(to / 60),
    every = Math.max(1, Math.ceil((last - first) / 3));
  var hours = [];
  for (var h = first; h <= last; h += every) hours.push(h * 60);
  return React.createElement("div", {
    className: "pk-night",
    "data-np-night-bars": true,
    role: "img",
    "aria-label": `Tonight's sets run from ${label(from)} to ${label(to)}`
  }, React.createElement("div", {
    className: "pk-bars"
  }, count.map((c, i) => {
    var t = from + (i + .5) * step;
    return React.createElement("i", {
      key: i,
      className: i === here ? "now" : t < down ? "day" : t > up - 50 ? "dawn" : undefined,
      style: {
        height: `${i === here ? 100 : 12 + 70 * c / top}%`
      }
    });
  })), React.createElement("div", {
    className: "pk-hours"
  }, hours.map(t => React.createElement("span", {
    key: t,
    style: {
      left: `${(t - from) / (to - from) * 100}%`
    }
  }, label(t)))));
}
function NpClaim({
  eyebrow,
  title,
  body,
  action,
  onAction
}) {
  return React.createElement("section", {
    className: "np-block",
    "data-np-claim": true
  }, React.createElement("div", {
    className: "np-mono",
    style: {
      marginBottom: 17
    }
  }, eyebrow), React.createElement("h2", {
    className: "np-claim",
    "data-fit-words": true,
    "data-fit-min": "34"
  }, title), React.createElement("p", {
    className: "np-body"
  }, body), React.createElement("button", {
    type: "button",
    className: "np-act",
    onClick: onAction
  }, action, React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")));
}
function NpSaved({
  rows,
  state,
  setState,
  onAll
}) {
  var days = new Set(rows.map(a => a.day).filter(d => d != null));
  var n = rows.length;
  var SHOW = n <= 6 ? n : 4;
  return React.createElement("section", {
    className: "np-block",
    "data-np-saved": true,
    "data-today-saved": true
  }, React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: 12,
      minHeight: 44,
      marginBottom: 6
    }
  }, React.createElement("span", {
    className: "np-mono"
  }, "YOUR NIGHT SO FAR"), React.createElement(ShareLineupButton, {
    state: state
  })), React.createElement("h2", {
    className: "np-claim",
    "data-fit-words": true,
    "data-fit-min": "34"
  }, React.createElement("span", {
    style: {
      display: "block"
    }
  }, n, " SET", n === 1 ? "" : "S", "."), days.size > 0 && React.createElement("span", {
    style: {
      display: "block"
    }
  }, days.size, " NIGHT", days.size === 1 ? "" : "S", ".")), React.createElement("div", {
    style: {
      marginTop: 20
    }
  }, rows.slice(0, SHOW).map(a => {
    var dd = FESTIVAL_CONFIG.dayDates?.[a.day];
    var day = dd?.name || (a.day != null ? `Day ${a.day}` : "Day TBA");
    var stage = (STAGES.find(s => s.id === a.stage) || {}).name;
    return React.createElement("button", {
      type: "button",
      key: a.id,
      className: "np-srow",
      onClick: () => setState({
        ...state,
        artist: a.id
      }),
      "aria-label": `${a.name}, ${day}, ${setTimesUnconfirmed(a) ? "set times unconfirmed" : a.start ? fmt12(a.start) : "time to be announced"}${stage ? `, ${stage}` : ""}`
    }, React.createElement("span", {
      className: "np-mono-m",
      style: {
        fontWeight: 500,
        whiteSpace: setTimesUnconfirmed(a) ? "normal" : "nowrap"
      }
    }, setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : a.start ? fmt12(a.start) : "TBA"), React.createElement("span", {
      className: "np-sface"
    }, React.createElement(DuoAvatar, {
      name: a.name,
      size: 40
    })), React.createElement("span", {
      style: {
        minWidth: 0
      }
    }, React.createElement("span", {
      className: "np-sname duo-name"
    }, actDisplayName(a.name)), React.createElement("span", {
      className: "np-ssub np-mono"
    }, [day, stage].filter(Boolean).join(" · "))));
  })), React.createElement("button", {
    type: "button",
    className: "np-act",
    onClick: onAll
  }, n > SHOW ? `ALL ${n} SAVED SETS` : "YOUR SAVED SETS", React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")));
}
function NpJourney({
  steps
}) {
  var row = (s, i) => React.createElement(React.Fragment, null, React.createElement("span", {
    className: "np-idx",
    "aria-hidden": "true"
  }, "0", i + 1), React.createElement("span", {
    style: {
      minWidth: 0
    }
  }, React.createElement("h3", {
    className: "np-jt"
  }, s.title.map((t, k) => React.createElement("span", {
    key: k,
    className: "np-jt-l",
    "data-fit-words": true,
    "data-fit-min": "16",
    "data-fit-group": "npjt"
  }, t))), React.createElement("p", null, s.sub)), React.createElement("span", {
    className: "np-arrow",
    "aria-hidden": "true"
  }, "↗"));
  return React.createElement("section", {
    className: "np-journey",
    "data-np-journey": true,
    "aria-label": "Your night, in four steps"
  }, steps.map((s, i) => i === 2 ? React.createElement("button", {
    type: "button",
    key: s.id,
    className: "np-j3",
    "data-np-step": s.id,
    onClick: s.onClick,
    "aria-label": s.aria
  }, React.createElement("span", {
    className: "np-j3-plate",
    "aria-hidden": "true"
  }), React.createElement("span", {
    className: "np-j",
    style: {
      padding: "22px 8px"
    }
  }, row(s, i))) : React.createElement("button", {
    type: "button",
    key: s.id,
    className: "np-j",
    "data-np-step": s.id,
    onClick: s.onClick,
    "aria-label": s.aria
  }, row(s, i))));
}
function festivalGalleryFor(id) {
  var g = window.PLURSKY_FESTIVAL_GALLERY || {};
  var pics = g[String(id || "").replace(/-\d{4}$/, "")] || [];
  return pics.filter(p => /^festival-gallery\/[a-z0-9-]+\/\d+\.webp$/.test(p.file || "") && p.author && p.license && p.licenseUrl && p.sourcePage);
}
function festivalPhotoFor(series, year) {
  var yearOf = p => {
    var m = `${p.alt || ""} ${p.sourcePage}`.replace(/(?:DSC[FN]?|IMG|MG)[_ -]?\d+/gi, " ").match(/(?:^|\D)((?:19|20)\d\d)(?!\d)/);
    var y = m ? +m[1] : 0;
    return y >= 1990 && y <= new Date().getFullYear() ? y : null;
  };
  if (series === "edc-las-vegas") series = "edc-lv";
  var pics = festivalGalleryFor(series);
  var pick = pics.find(p => year && yearOf(p) === +year) || pics[0];
  if (pick) return {
    src: festivalGallerySrc(pick.file),
    year: yearOf(pick)
  };
  var art = window.PLURSKY_FESTIVAL_ART || {};
  var id = Object.keys(art).filter(k => k.replace(/-\d{4}$/, "") === series && art[k].kind === "photo").sort().pop();
  var rec = id && festivalArtFor(id);
  return rec && /^festival-art\/[a-z0-9-]+\.webp$/.test(rec.card || "") ? {
    src: `./${rec.card}`,
    year: null
  } : null;
}
function festivalGallerySrc(file) {
  var own = typeof location !== "undefined" && /^https?:$/.test(location.protocol);
  return (own ? "./" : "https://plursky.com/") + file;
}
function NpGallery() {
  var pics = festivalGalleryFor(FESTIVAL_CONFIG.id);
  var [failed, setFailed] = React.useState(() => new Set());
  var shown = pics.map((p, i) => ({
    p,
    i
  })).filter(x => !failed.has(x.i));
  if (!shown.length) return null;
  var name = String(FESTIVAL_CONFIG.name || "").replace(/\s+\d{4}$/, "");
  return React.createElement("section", {
    className: "np-gallery",
    "data-np-gallery": true,
    "aria-labelledby": "np-gallery-h"
  }, React.createElement("h2", {
    id: "np-gallery-h",
    className: "np-mono"
  }, "PHOTOS FROM ", name.toUpperCase()), React.createElement("ul", {
    className: "np-gallery-grid"
  }, shown.map(({
    p,
    i
  }) => React.createElement("li", {
    key: p.file,
    "data-np-gallery-photo": i + 1
  }, React.createElement("figure", null, React.createElement("img", {
    src: festivalGallerySrc(p.file),
    width: p.width,
    height: p.height,
    loading: "lazy",
    decoding: "async",
    alt: p.alt || `${name} photo ${i + 1} of ${pics.length}`,
    onError: () => setFailed(f => new Set(f).add(i))
  }))))));
}
function _officialTicketsUrl() {
  var u = FESTIVAL_CONFIG && FESTIVAL_CONFIG.officialEvent && FESTIVAL_CONFIG.officialEvent.tickets;
  return typeof u === "string" && /^https:\/\//.test(u) ? u : null;
}
var _npGuides = null;
function _npGuideBase() {
  return typeof location !== "undefined" && /^https?:$/.test(location.protocol) ? "./" : "https://plursky.com/";
}
function _npLoadGuides() {
  if (!_npGuides) _npGuides = fetch(_npGuideBase() + "data/insider-guides.json").then(r => {
    if (!r.ok) throw new Error(String(r.status));
    return r.json();
  }).catch(() => {
    _npGuides = null;
    return {};
  });
  return _npGuides;
}
var _npClock = s => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;
function NpGuide() {
  var id = FESTIVAL_CONFIG.id;
  var [guide, setGuide] = React.useState(null);
  var [on, setOn] = React.useState(false);
  var [at, setAt] = React.useState(0);
  var [failed, setFailed] = React.useState(false);
  var [words, setWords] = React.useState(false);
  var audio = React.useRef(null);
  React.useEffect(() => {
    var live = true;
    _npLoadGuides().then(all => {
      var g = Object.hasOwn(all, id) ? all[id] : null;
      if (!live || !g || !(g.seconds > 0) || !Array.isArray(g.acts) || !Array.isArray(g.transcript)) return;
      var names = new Set(activeLineup().map(a => a.name));
      if (g.acts.every(a => names.has(a))) setGuide(g);
    });
    return () => {
      live = false;
    };
  }, [id]);
  if (!guide) return null;
  var toggle = () => {
    var el = audio.current;
    if (!el) return;
    setFailed(false);
    if (el.paused) el.play().catch(err => {
      if (err?.name !== "AbortError") setFailed(true);
    });else el.pause();
  };
  var name = String(FESTIVAL_CONFIG.name || "").replace(/\s+\d{4}$/, "");
  return React.createElement("section", {
    className: "np-guide",
    "data-np-guide": id,
    "aria-labelledby": "np-guide-h"
  }, React.createElement("div", {
    className: "np-guide-card"
  }, React.createElement("h2", {
    id: "np-guide-h"
  }, "The insider's guide"), React.createElement("p", null, "Who to see at ", name, ", who to watch, and where to stand."), React.createElement("div", {
    className: "np-guide-row"
  }, React.createElement("button", {
    type: "button",
    className: "np-guide-play",
    "data-np-guide-play": true,
    onClick: toggle,
    "aria-label": on ? "Pause the insider's guide" : "Listen to the insider's guide"
  }, React.createElement("svg", {
    "aria-hidden": "true",
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "currentColor"
  }, on ? React.createElement("path", {
    d: "M5 3h5v18H5zM14 3h5v18h-5z"
  }) : React.createElement("path", {
    d: "M6 3l15 9-15 9z"
  })), React.createElement("span", null, on ? "Pause" : at > 0 && at < guide.seconds ? "Resume" : "Listen")), React.createElement("span", {
    className: "np-guide-time"
  }, at > 0 ? `${_npClock(at)} / ` : "", _npClock(guide.seconds)), React.createElement("button", {
    type: "button",
    className: "np-guide-words",
    "aria-expanded": words,
    onClick: () => setWords(v => !v)
  }, words ? "Hide the words" : "Read it")), React.createElement("div", {
    className: "np-guide-bar",
    "aria-hidden": "true"
  }, React.createElement("i", {
    style: {
      transform: `scaleX(${Math.min(1, at / guide.seconds)})`
    }
  })), failed && React.createElement("p", {
    role: "alert"
  }, "The guide could not play. Check your connection and try again."), words && React.createElement("div", {
    className: "np-guide-text"
  }, guide.transcript.map((p, i) => React.createElement("p", {
    key: i
  }, p))), React.createElement("p", {
    className: "np-guide-note"
  }, "Read by an AI voice."), React.createElement("audio", {
    ref: audio,
    preload: "none",
    src: `${_npGuideBase()}audio/guides/${id}.mp3`,
    onPlay: () => setOn(true),
    onPause: () => setOn(false),
    onEnded: () => {
      setOn(false);
      setAt(0);
    },
    onTimeUpdate: e => setAt(e.currentTarget.currentTime)
  })));
}
function NpUtility({
  eyebrow,
  links
}) {
  return React.createElement("section", {
    className: "np-util",
    "data-np-util": true,
    "aria-label": eyebrow
  }, React.createElement("span", {
    className: "np-mono"
  }, eyebrow), React.createElement("div", {
    className: "np-links",
    "data-today-essentials": true
  }, links.map(l => l.href ? React.createElement("a", {
    key: l.id,
    className: "np-link",
    "data-np-link": l.id,
    "data-plk-ticket": l.id === "tickets" ? "official" : undefined,
    href: l.href,
    target: "_blank",
    rel: "noopener noreferrer",
    "aria-label": `${l.sub ? `${l.label}, ${l.sub}` : l.label} (opens the festival's site)`
  }, React.createElement("span", null, l.label, l.sub && React.createElement("b", null, l.sub)), React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")) : React.createElement("button", {
    type: "button",
    key: l.id,
    className: "np-link",
    "data-np-link": l.id,
    onClick: l.onClick,
    "aria-label": l.sub ? `${l.label}, ${l.sub}` : l.label
  }, React.createElement("span", null, l.label, l.sub && React.createElement("b", null, l.sub)), React.createElement("span", {
    "aria-hidden": "true"
  }, "↗")))));
}