var POSTER_FIELD = ["#0B1E9C", "#06114F", "#020311"];
var POSTER_SPECTRUM = ["#FF2D55", "#FF8A00", "#FFD400", "#3DDC84", "#00C8FF", "#5B6CFF", "#C64BFF"];
var POSTER_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
function _posterDayDate(ms) {
  var d = new Date(ms + 12 * 3600000);
  return {
    d: d.getUTCDate(),
    m: d.getUTCMonth(),
    y: d.getUTCFullYear()
  };
}
function _posterRun(cfg, now) {
  var days = typeof _festivalEventDays === "function" ? _festivalEventDays(cfg) : [];
  if (!days.length) return null;
  var runs = [];
  for (var ms of days) {
    var last = runs[runs.length - 1];
    if (last && ms - last[last.length - 1] <= 86400000 + 3600000) last.push(ms);else runs.push([ms]);
  }
  return runs.find(r => r[r.length - 1] + 86400000 > now) || runs[runs.length - 1];
}
function _pad2(n) {
  return String(n).padStart(2, "0");
}
function posterCountdownModel(entry, now) {
  var c = entry && entry.config;
  if (!c) return null;
  var phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  var run = _posterRun(c, now);
  var dates = run ? {
    from: _posterDayDate(run[0]),
    to: _posterDayDate(run[run.length - 1])
  } : null;
  var ev = (!run || run.length === 1) && typeof _festivalEventDates === "function" ? _festivalEventDates(c) : null;
  if (ev) {
    var p = s => ({
      y: +s.slice(0, 4),
      m: +s.slice(5, 7) - 1,
      d: +s.slice(8, 10)
    });
    var from = p(ev.start),
      to = p(ev.end);
    if (!dates) dates = {
      from,
      to
    };else if (from.y === dates.from.y && from.m === dates.from.m && from.d === dates.from.d) dates.to = to;
  }
  var startMs = run ? Math.max(run[0], c.startMs || 0) : c.startMs;
  var out = {
    phase,
    dates,
    name: c.name,
    place: c.locationShort || c.location || "",
    year: c.year || dates && dates.from.y || null
  };
  if (phase === "live") {
    var all = run || [];
    var today = all.filter(ms => ms <= now).length || 1;
    out.big = String(today);
    out.unit = "DAY";
    out.caption = all.length > 1 ? `Day ${today} of ${all.length}, happening now` : "Happening now";
    out.cells = [["NOW", "LIVE"], ["DAY", `${_pad2(today)}/${_pad2(Math.max(all.length, today))}`]];
    return out;
  }
  var ms = Math.max(0, (startMs || 0) - now);
  var cal = typeof _festivalDaysToGo === "function" ? _festivalDaysToGo(c, now) : null;
  if (cal != null && cal >= 1 && ms >= 86400000) {
    out.big = String(cal);
    out.unit = cal === 1 ? "DAY TO GO" : "DAYS TO GO";
    out.cells = [];
    out.caption = `${c.name} starts ${cal === 1 ? "tomorrow" : `in ${cal} days`}`;
    return out;
  }
  var days = Math.floor(ms / 86400000);
  var hrs = Math.floor(ms / 3600000) % 24;
  var mins = Math.floor(ms / 60000) % 60;
  if (days >= 1) {
    out.big = String(days);
    out.unit = days === 1 ? "DAY TO GO" : "DAYS TO GO";
  } else if (hrs >= 1) {
    out.big = String(hrs);
    out.unit = hrs === 1 ? "HOUR TO GO" : "HOURS TO GO";
  } else {
    out.big = String(Math.max(1, mins));
    out.unit = "MIN TO GO";
  }
  out.cells = [["DAYS", _pad2(days)], ["HRS", _pad2(hrs)], ["MIN", _pad2(mins)]];
  out.caption = `${c.name} starts in ${days ? `${days} day${days === 1 ? "" : "s"}, ` : ""}${hrs} hour${hrs === 1 ? "" : "s"} and ${mins} minute${mins === 1 ? "" : "s"}`;
  return out;
}
var POSTER_CSS = `
.pc{--pc-bx:72%;--pc-by:36%;position:relative;isolation:isolate;container-type:inline-size;margin-top:14px;border-radius:18px;
  color:#fff;background:linear-gradient(162deg,${POSTER_FIELD[0]} 0%,${POSTER_FIELD[1]} 46%,${POSTER_FIELD[2]} 100%);
  box-shadow:0 0 0 1px rgba(160,176,255,.22) inset,0 14px 40px -18px rgba(6,17,79,.8)}
.pc-fx{position:absolute;inset:0;z-index:-1;overflow:hidden;border-radius:inherit;pointer-events:none}
.pc-beams{position:absolute;inset:-40%;z-index:-2;pointer-events:none;transform-origin:var(--pc-bx) var(--pc-by);
  background:conic-gradient(from 196deg at var(--pc-bx) var(--pc-by),transparent 0deg,
    rgba(255,45,85,.44) 4deg,transparent 7deg,rgba(255,138,0,.40) 11deg,transparent 14deg,
    rgba(255,212,0,.34) 18deg,transparent 21deg,rgba(61,220,132,.32) 25deg,transparent 28deg,
    rgba(0,200,255,.40) 32deg,transparent 35deg,rgba(91,108,255,.42) 39deg,transparent 42deg,
    rgba(198,75,255,.40) 46deg,transparent 50deg,transparent 360deg);
  -webkit-mask-image:radial-gradient(closest-side at var(--pc-bx) var(--pc-by),#000 10%,rgba(0,0,0,.55) 60%,transparent 100%);
          mask-image:radial-gradient(closest-side at var(--pc-bx) var(--pc-by),#000 10%,rgba(0,0,0,.55) 60%,transparent 100%)}
.pc-arcs{position:absolute;right:-30%;top:-18%;width:100%;max-width:420px;aspect-ratio:1;z-index:-1;pointer-events:none}
.pc-orb{position:absolute;right:10%;top:24%;width:64px;height:64px;margin:-32px -32px 0 0;border-radius:50%;z-index:-1;pointer-events:none;
  background:radial-gradient(circle at 42% 38%,#fff 0 18%,var(--pc-acc) 46%,rgba(255,255,255,0) 72%);
  box-shadow:0 0 0 10px rgba(255,255,255,.06),0 0 0 22px rgba(255,255,255,.035),0 0 60px 18px var(--pc-glow)}
.pc-in{position:relative;padding:14px 16px 16px}
.pc-grid{display:flex;flex-wrap:wrap;justify-content:space-between;column-gap:10px;border-top:1px solid rgba(255,255,255,.34);border-bottom:1px solid rgba(255,255,255,.34);
  font:500 10px/1.35 "Martian Mono",ui-monospace,monospace;letter-spacing:.08em;text-transform:uppercase}
.pc-grid>span{padding:6px 0}
.pc-grid>span+span{margin-left:auto;padding-left:10px;border-left:1px solid rgba(255,255,255,.34);text-align:right}
.pc-k{display:block;color:rgba(255,255,255,.72)}
.pc-hero{display:flex;flex-wrap:wrap;align-items:flex-end;column-gap:10px;margin-top:6px}
.pc-big{font:400 112px/1 Anton,"Arial Narrow",sans-serif;font-size:clamp(88px,38cqi,176px);line-height:1;margin-top:-.08em;letter-spacing:-.01em;
  text-shadow:0 2px 0 rgba(2,3,17,.35),0 0 28px rgba(140,160,255,.45)}
.pc-unit{padding-bottom:8px;font:500 11px/1.3 "Martian Mono",ui-monospace,monospace;letter-spacing:.1em;color:rgba(255,255,255,.86)}
.pc-name{margin:10px 0 0;font:700 24px/1.1 "Space Grotesk",system-ui,sans-serif;letter-spacing:-.01em;overflow-wrap:anywhere}
.pc-dates{display:flex;flex-wrap:wrap;align-items:flex-end;column-gap:10px;row-gap:6px;margin-top:8px}
.pc-dn{font:400 52px/1 Anton,"Arial Narrow",sans-serif}
.pc-dm{display:block;font:500 10px/1.3 "Martian Mono",ui-monospace,monospace;letter-spacing:.1em;color:rgba(255,255,255,.78)}
.pc-dash{width:22px;height:3px;margin-bottom:22px;background:linear-gradient(90deg,#fff,#8E97AE 60%,#E8EEFF)}
.pc-cells{display:flex;flex-wrap:wrap;margin-top:12px;border:1px solid rgba(255,255,255,.34);
  font:500 10px/1.3 "Martian Mono",ui-monospace,monospace;letter-spacing:.08em;background:rgba(2,3,17,.42)}
.pc-cells>span{flex:1 1 0;min-width:max-content;padding:6px 8px}
.pc-cells>span+span{border-left:1px solid rgba(255,255,255,.34)}
.pc-cells b{display:block;font:400 24px/1.05 Anton,"Arial Narrow",sans-serif;letter-spacing:.02em}
.pc-go{display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;min-height:52px;margin-top:14px;padding:10px 16px;
  border:none;border-radius:12px;background:#fff;color:#06114F;font:600 16px/1.25 "Space Grotesk",system-ui,sans-serif;text-align:left;cursor:pointer}
.pc-go:focus-visible{outline:3px solid #FFD400;outline-offset:2px}
.pc-anim{animation-play-state:paused}
.pc[data-run="1"] .pc-anim{animation-play-state:running}
.pc-beams.pc-anim{animation:pcSweep 14s ease-in-out infinite alternate paused}
.pc-orb.pc-anim{animation:pcPulse 4.8s ease-in-out infinite alternate paused}
.pc[data-run="1"] .pc-beams.pc-anim,.pc[data-run="1"] .pc-orb.pc-anim{animation-play-state:running}
@keyframes pcSweep{from{transform:rotate(-4deg)}to{transform:rotate(5deg)}}
@keyframes pcPulse{from{transform:scale(.92);opacity:.85}to{transform:scale(1.06);opacity:1}}
@media (prefers-reduced-motion:reduce){.pc-anim,.pc-beams.pc-anim,.pc-orb.pc-anim{animation:none!important}}
@container (min-width:560px){
  .pc-in{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);column-gap:22px;padding:18px 22px 20px}
  .pc-grid{grid-column:1/-1}
  .pc-l{grid-column:1}.pc-r{grid-column:2;align-self:end}
  .pc-name{font-size:30px}
  .pc-big{font-size:clamp(120px,26cqi,200px)}
  .pc-orb{right:55%;top:38%}
  .pc-arcs{right:24%;top:-30%}
  .pc-beams{--pc-bx:47%;--pc-by:43%}
}`;
function PosterCountdown({
  target,
  onEnter
}) {
  var entry = target && target.entry;
  var c = entry && entry.config;
  var [now, setNow] = React.useState(() => Date.now());
  var ref = React.useRef(null);
  var arcId = React.useId ? React.useId().replace(/:/g, "") : "pc";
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
  React.useEffect(() => {
    var el = ref.current;
    if (!el) return;
    var seen = false;
    var set = () => {
      el.dataset.run = seen && !document.hidden ? "1" : "0";
    };
    var io = null;
    if (typeof IntersectionObserver === "function") {
      io = new IntersectionObserver(es => {
        seen = es.some(e => e.isIntersecting);
        set();
      });
      io.observe(el);
    } else {
      seen = true;
      set();
    }
    document.addEventListener("visibilitychange", set);
    return () => {
      io && io.disconnect();
      document.removeEventListener("visibilitychange", set);
    };
  }, []);
  if (!c) return null;
  var m = posterCountdownModel(entry, now);
  if (!m) return null;
  var acc = /^#[0-9a-f]{6}$/i.test(c.print && c.print.accent || "") ? c.print.accent : /^#[0-9a-f]{6}$/i.test(entry.accent || "") ? entry.accent : "#FF4FD8";
  var eyebrow = m.phase === "live" ? "On now" : target.kind === "saved" ? "Your next festival" : "Next up";
  var label = m.phase === "live" ? `Open ${c.name}` : `Plan ${c.name}`;
  var sameMonth = m.dates && m.dates.from.m === m.dates.to.m;
  var oneDay = m.dates && m.dates.from.d === m.dates.to.d && sameMonth;
  return React.createElement("section", {
    ref: ref,
    className: "pc",
    "data-run": "0",
    "data-landing-countdown": c.id,
    "aria-label": `Countdown to ${c.name}`,
    style: {
      "--pc-acc": acc,
      "--pc-glow": `${acc}66`
    }
  }, React.createElement("style", null, POSTER_CSS), React.createElement("div", {
    className: "pc-fx",
    "aria-hidden": "true"
  }, React.createElement("div", {
    className: "pc-beams pc-anim"
  }), React.createElement("svg", {
    className: "pc-arcs",
    viewBox: "0 0 200 200",
    "aria-hidden": "true"
  }, React.createElement("defs", null, React.createElement("linearGradient", {
    id: `${arcId}c`,
    x1: "0",
    y1: "0",
    x2: "1",
    y2: "1"
  }, React.createElement("stop", {
    offset: "0",
    stopColor: "#FFFFFF"
  }), React.createElement("stop", {
    offset: ".35",
    stopColor: "#8E97AE"
  }), React.createElement("stop", {
    offset: ".6",
    stopColor: "#1C2233"
  }), React.createElement("stop", {
    offset: "1",
    stopColor: "#E8EEFF"
  }))), React.createElement("circle", {
    cx: "100",
    cy: "100",
    r: "62",
    fill: "none",
    stroke: `url(#${arcId}c)`,
    strokeWidth: "2.2",
    strokeDasharray: "250 140",
    strokeLinecap: "round",
    transform: "rotate(118 100 100)"
  }), React.createElement("circle", {
    cx: "100",
    cy: "100",
    r: "78",
    fill: "none",
    stroke: `url(#${arcId}c)`,
    strokeWidth: "1.2",
    strokeDasharray: "150 340",
    strokeLinecap: "round",
    transform: "rotate(150 100 100)",
    opacity: ".8"
  })), React.createElement("div", {
    className: "pc-orb pc-anim"
  })), React.createElement("div", {
    className: "pc-in"
  }, React.createElement("div", {
    className: "pc-grid",
    "aria-hidden": "true"
  }, React.createElement("span", null, React.createElement("span", {
    className: "pc-k"
  }, "Plursky · Countdown"), eyebrow), React.createElement("span", null, React.createElement("span", {
    className: "pc-k"
  }, "Edition"), m.year || "—")), React.createElement("div", {
    className: "pc-l",
    role: "img",
    "aria-label": `${m.caption}${m.dates ? `. ${c.dates || ""}` : ""}${m.place ? `, ${m.place}` : ""}.`
  }, React.createElement("div", {
    className: "pc-hero"
  }, React.createElement("span", {
    className: "pc-big"
  }, m.big), React.createElement("span", {
    className: "pc-unit"
  }, m.unit))), React.createElement("div", {
    className: "pc-r"
  }, React.createElement("h2", {
    className: "pc-name"
  }, c.name), m.dates && React.createElement("div", {
    className: "pc-dates",
    "aria-hidden": "true"
  }, React.createElement("span", null, React.createElement("span", {
    className: "pc-dn"
  }, _pad2(m.dates.from.d)), React.createElement("span", {
    className: "pc-dm"
  }, POSTER_MONTHS[m.dates.from.m])), !oneDay && React.createElement("span", {
    className: "pc-dash"
  }), !oneDay && React.createElement("span", null, React.createElement("span", {
    className: "pc-dn"
  }, _pad2(m.dates.to.d)), React.createElement("span", {
    className: "pc-dm"
  }, POSTER_MONTHS[m.dates.to.m])), m.place && React.createElement("span", {
    className: "pc-dm",
    style: {
      marginLeft: "auto",
      paddingBottom: 2,
      textAlign: "right",
      flex: "0 1 auto",
      maxWidth: "100%"
    }
  }, m.place)), m.cells.length > 0 && React.createElement("div", {
    className: "pc-cells",
    "aria-hidden": "true",
    style: {
      "--pc-n": m.cells.length
    }
  }, m.cells.map(([k, v]) => React.createElement("span", {
    key: k
  }, React.createElement("span", {
    className: "pc-k"
  }, k), React.createElement("b", null, v)))), React.createElement("button", {
    type: "button",
    className: "pc-go",
    onClick: () => onEnter && onEnter(c.id)
  }, React.createElement("span", null, label), React.createElement("svg", {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2.2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  }, React.createElement("path", {
    d: "M5 12 H19"
  }), React.createElement("path", {
    d: "M13 6 L19 12 L13 18"
  }))))));
}
function setTimesCardSets(savedIds, dayN) {
  var ids = typeof savedInLineup === "function" ? savedInLineup(savedIds || []) : savedIds || [];
  var byId = new Map(activeLineup(ids).map(a => [a.id, a]));
  return ids.map(id => byId.get(id)).filter(a => a && (dayN == null || a.day === dayN)).sort((a, b) => a.day - b.day || compareSetsByTime(a, b, STAGES));
}
function setTimesCardDays(savedIds) {
  var sets = setTimesCardSets(savedIds, null);
  return DAYS.filter(d => sets.some(a => a.day === d.n));
}
function setTimesCardDefaultDay(savedIds) {
  var days = setTimesCardDays(savedIds);
  var tonight = typeof NOW !== "undefined" ? NOW.night : null;
  if (tonight != null && days.some(d => d.n === tonight)) return tonight;
  return days.length === 1 ? days[0].n : null;
}
function _posterFit(ctx, text, maxW) {
  var s = String(text || "");
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
function _posterSplitDate(str) {
  var m = /^([A-Za-z]{3})\w*\s+(\d{1,2})/.exec(str || "");
  return m ? {
    d: _pad2(+m[2]),
    m: m[1].toUpperCase()
  } : null;
}
async function _posterFonts() {
  if (!document.fonts || !document.fonts.load) return;
  var load = Promise.all([document.fonts.load('400 120px "Anton"'), document.fonts.load('700 72px "Space Grotesk"'), document.fonts.load('500 24px "Martian Mono"')]).catch(() => {});
  await Promise.race([load, new Promise(r => setTimeout(r, 1500))]);
}
function _renderSetTimesCard({
  sets,
  dayN,
  cfg,
  days,
  stages
}) {
  var W = 1080,
    H = 1920,
    X = 72;
  var cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  var ctx = cv.getContext("2d");
  var MONO = '"Martian Mono", ui-monospace, monospace';
  var SANS = '"Space Grotesk", system-ui, sans-serif';
  var DISP = 'Anton, "Arial Narrow", sans-serif';
  var RULE = "rgba(255,255,255,0.34)";
  var acc = /^#[0-9a-f]{6}$/i.test(cfg.print && cfg.print.accent || "") ? cfg.print.accent : "#FF4FD8";
  var bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, POSTER_FIELD[0]);
  bg.addColorStop(0.46, POSTER_FIELD[1]);
  bg.addColorStop(1, POSTER_FIELD[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  var ox = W * 0.8,
    oy = 300;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  POSTER_SPECTRUM.forEach((col, i) => {
    var a = (118 + i * 6.4) * Math.PI / 180,
      w = 0.022,
      L = 2300;
    var g = ctx.createRadialGradient(ox, oy, 0, ox, oy, L);
    g.addColorStop(0, col + "8C");
    g.addColorStop(0.45, col + "33");
    g.addColorStop(1, col + "00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a - w) * L, oy + Math.sin(a - w) * L);
    ctx.lineTo(ox + Math.cos(a + w) * L, oy + Math.sin(a + w) * L);
    ctx.closePath();
    ctx.fill();
  });
  var glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, 520);
  glow.addColorStop(0, acc + "73");
  glow.addColorStop(1, acc + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(ox - 520, oy - 520, 1040, 1040);
  ctx.restore();
  var orb = ctx.createRadialGradient(ox - 22, oy - 26, 4, ox, oy, 120);
  orb.addColorStop(0, "#FFFFFF");
  orb.addColorStop(0.3, "#FFFFFF");
  orb.addColorStop(0.62, acc);
  orb.addColorStop(1, acc + "00");
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(ox, oy, 120, 0, Math.PI * 2);
  ctx.fill();
  [[170, 0.16], [215, 0.1], [272, 0.06]].forEach(([r, al]) => {
    ctx.strokeStyle = `rgba(255,255,255,${al})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.stroke();
  });
  var chrome = ctx.createLinearGradient(ox - 420, oy - 420, ox + 420, oy + 420);
  chrome.addColorStop(0, "#FFFFFF");
  chrome.addColorStop(0.35, "#8E97AE");
  chrome.addColorStop(0.6, "#1C2233");
  chrome.addColorStop(1, "#E8EEFF");
  ctx.strokeStyle = chrome;
  ctx.lineCap = "round";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(ox, oy, 260, Math.PI * 0.08, Math.PI * 0.62);
  ctx.stroke();
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(ox, oy, 330, Math.PI * 0.12, Math.PI * 0.5);
  ctx.stroke();
  var dayMeta = dayN != null ? (days || []).find(d => d.n === dayN) : null;
  ctx.textBaseline = "alphabetic";
  var cells = [["PLURSKY", "SET TIMES"], ["EDITION", String(cfg.year || "")], ["DAY", dayMeta ? `${_pad2(dayMeta.n)} · ${(dayMeta.label || "").toUpperCase()}` : `ALL ${_pad2((days || []).length)}`], ["PLACE", (cfg.locationShort || cfg.location || "").toUpperCase()]];
  var gy = 72,
    gh = 92,
    cw = (W - X * 2) / cells.length;
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X, gy);
  ctx.lineTo(W - X, gy);
  ctx.moveTo(X, gy + gh);
  ctx.lineTo(W - X, gy + gh);
  ctx.stroke();
  cells.forEach(([k, v], i) => {
    var cx = X + i * cw + (i ? 16 : 0);
    if (i) {
      ctx.beginPath();
      ctx.moveTo(X + i * cw, gy);
      ctx.lineTo(X + i * cw, gy + gh);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.font = `500 18px ${MONO}`;
    ctx.fillText(k, cx, gy + 34);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `500 21px ${MONO}`;
    ctx.fillText(_posterFit(ctx, v, cw - 24), cx, gy + 70);
  });
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `700 76px ${SANS}`;
  var words = String(cfg.name || "").split(/\s+/);
  var lines = [""];
  for (var w of words) {
    var t = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${w}` : w;
    if (ctx.measureText(t).width > 640 && lines[lines.length - 1]) lines.push(w);else lines[lines.length - 1] = t;
  }
  var nameLines = lines.length > 2 ? [lines[0], _posterFit(ctx, lines.slice(1).join(" "), 640)] : lines;
  nameLines.forEach((l, i) => ctx.fillText(l, X, 262 + i * 82));
  var pick = dayMeta ? [dayMeta] : days || [];
  var first = _posterSplitDate(pick[0] && pick[0].date),
    last = _posterSplitDate(pick[pick.length - 1] && pick[pick.length - 1].date);
  var numTop = 262 + nameLines.length * 82 + 20;
  var numBase = numTop + 330;
  if (first) {
    var one = !last || first.d === last.d && first.m === last.m;
    var big = one ? first.d : `${first.d}–${last.d}`;
    var size = 400;
    ctx.font = `400 ${size}px ${DISP}`;
    var maxW = one || first.m === last.m ? 700 : 540;
    while (ctx.measureText(big).width > maxW && size > 200) {
      size -= 10;
      ctx.font = `400 ${size}px ${DISP}`;
    }
    numBase = numTop + size * 0.84;
    ctx.save();
    ctx.shadowColor = "rgba(140,160,255,0.55)";
    ctx.shadowBlur = 40;
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(big, X - 6, numBase);
    ctx.restore();
    var nw = ctx.measureText(big).width;
    var mx = X + nw + 30;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `400 104px ${DISP}`;
    ctx.fillText(one || first.m === last.m ? first.m : `${first.m}/${last.m}`, mx, numBase - 110);
    ctx.fillStyle = "rgba(255,255,255,0.86)";
    ctx.font = `500 24px ${MONO}`;
    if (dayMeta) ctx.fillText((dayMeta.label || "").toUpperCase(), mx, numBase - 54);
    ctx.fillText(String(cfg.year || ""), mx, numBase - 14);
  }
  var stageIds = new Set(sets.map(a => a.stage));
  ctx.fillStyle = "rgba(255,255,255,0.86)";
  ctx.font = `500 24px ${MONO}`;
  ctx.fillText(`MY SETS · ${sets.length}   STAGES · ${stageIds.size}`, X, numBase + 66);
  var top = numBase + 100,
    bottom = H - 170;
  var ROW = 112,
    HEAD = 70;
  var items = [];
  var lastDay = null;
  for (var a of sets) {
    if (dayN == null && a.day !== lastDay) {
      items.push({
        head: a.day
      });
      lastDay = a.day;
    }
    items.push({
      a
    });
  }
  var room = bottom - top - 24;
  var hOf = x => x.head != null ? HEAD : ROW;
  var cut = items.length;
  if (items.reduce((t, x) => t + hOf(x), 0) > room) {
    var used = 0;
    for (var i = 0; i < items.length; i++) {
      if (used + hOf(items[i]) > room - ROW) {
        cut = i;
        break;
      }
      used += hOf(items[i]);
    }
    while (cut > 0 && items[cut - 1].head != null) cut--;
  }
  var shown = items.slice(0, cut).reduce((t, x) => t + hOf(x), 0) + (cut < items.length ? ROW : 0);
  var pBottom = Math.min(bottom, top + 24 + shown + 12);
  ctx.fillStyle = "rgba(2,3,17,0.74)";
  ctx.fillRect(X - 24, top, W - (X - 24) * 2, pBottom - top);
  ctx.strokeStyle = RULE;
  ctx.lineWidth = 2;
  ctx.strokeRect(X - 24, top, W - (X - 24) * 2, pBottom - top);
  var y = top + 24;
  var _loop = function (it) {
    if (it.head != null) {
      var d = (days || []).find(x => x.n === it.head);
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `500 24px ${MONO}`;
      ctx.fillText(d ? `${(d.label || "").toUpperCase()} · ${(d.date || "").toUpperCase()}` : `DAY ${it.head}`, X, y + 40);
      ctx.strokeStyle = RULE;
      ctx.beginPath();
      ctx.moveTo(X, y + HEAD - 8);
      ctx.lineTo(W - X, y + HEAD - 8);
      ctx.stroke();
      y += HEAD;
      return 1;
    }
    var a = it.a;
    var stage = (stages || []).find(s => s.id === a.stage) || UNPLACED_STAGE;
    var status = typeof setTimeStatus === "function" ? setTimeStatus(a) : "confirmed";
    if (status === "confirmed") {
      ctx.fillStyle = "#FFFFFF";
      ctx.font = `500 32px ${MONO}`;
      ctx.fillText(fmt12(a.start), X, y + 44);
      if (a.end) {
        ctx.fillStyle = "rgba(255,255,255,0.72)";
        ctx.font = `500 21px ${MONO}`;
        ctx.fillText(`TO ${fmt12(a.end)}`, X, y + 78);
      }
    }
    var nx = X + 262;
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `600 46px ${SANS}`;
    ctx.fillText(_posterFit(ctx, a.name, W - X - nx), nx, y + 46);
    ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(stage.color || "") ? stage.color : "#8A8580";
    ctx.fillRect(nx, y + 64, 16, 16);
    ctx.strokeStyle = "rgba(255,255,255,0.6)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(nx, y + 64, 16, 16);
    ctx.lineWidth = 2;
    var tail = status === "unconfirmed" ? SET_TIMES_UNCONFIRMED : status === "tba" ? "Time TBA" : "";
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = `500 20px ${MONO}`;
    ctx.fillText(_posterFit(ctx, `${tail ? `${tail} · ` : ""}${stage.name}`.toUpperCase(), W - X - nx - 30), nx + 30, y + 80);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.beginPath();
    ctx.moveTo(X, y + ROW - 6);
    ctx.lineTo(W - X, y + ROW - 6);
    ctx.stroke();
    y += ROW;
  };
  for (var it of items.slice(0, cut)) {
    if (_loop(it)) continue;
  }
  var hidden = items.slice(cut).filter(x => x.a).length;
  if (hidden > 0) {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `500 24px ${MONO}`;
    ctx.fillText(`+${hidden} MORE SET${hidden === 1 ? "" : "S"} IN MY PLAN`, X, y + 46);
  }
  ctx.strokeStyle = RULE;
  ctx.beginPath();
  ctx.moveTo(X, H - 120);
  ctx.lineTo(W - X, H - 120);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.font = `500 26px ${MONO}`;
  ctx.textAlign = "left";
  ctx.fillText("PLURSKY.COM", X, H - 70);
  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.font = `500 20px ${MONO}`;
  ctx.fillText("MADE ON MY PHONE WITH PLURSKY", W - X, H - 72);
  ctx.textAlign = "left";
  return cv;
}
function _setTimesCardName(dayN) {
  var id = (FESTIVAL_CONFIG.id || FESTIVAL_CONFIG.shortName || "festival").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `${id}-set-times${dayN != null ? `-day-${dayN}` : ""}.png`;
}
async function _setTimesCardBlob(savedIds, dayN) {
  var sets = setTimesCardSets(savedIds, dayN);
  if (!sets.length) return null;
  await _posterFonts();
  var cv = _renderSetTimesCard({
    sets,
    dayN,
    cfg: FESTIVAL_CONFIG,
    days: DAYS,
    stages: STAGES
  });
  return new Promise(r => cv.toBlob(r, "image/png"));
}
async function shareSetTimesCard(savedIds, dayN, how = "share") {
  var blob = await _setTimesCardBlob(savedIds, dayN);
  if (!blob) return {
    ok: false,
    reason: "empty"
  };
  var opts = {
    filename: _setTimesCardName(dayN),
    title: `My ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name || "festival"} set times`
  };
  var r;
  if (how === "save" && !window.Capacitor?.isNativePlatform?.()) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = opts.filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    r = {
      ok: true,
      mode: "download"
    };
  } else {
    r = await _shareBlobAsImage(blob, opts);
  }
  return r;
}
function SetTimesCardSheet({
  saved,
  onClose,
  onDone
}) {
  var days = React.useMemo(() => setTimesCardDays(saved), [saved]);
  var [dayN, setDayN] = React.useState(() => setTimesCardDefaultDay(saved));
  var [url, setUrl] = React.useState(null);
  var [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    var dead = false,
      made = null;
    setUrl(null);
    _setTimesCardBlob(saved, dayN).then(b => {
      if (dead || !b) return;
      made = URL.createObjectURL(b);
      setUrl(made);
    });
    return () => {
      dead = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [saved, dayN]);
  React.useEffect(() => {
    var k = e => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  var go = how => async () => {
    if (busy) return;
    setBusy(true);
    var r = await shareSetTimesCard(saved, dayN, how);
    setBusy(false);
    if (r && r.ok && r.mode !== "abort") onDone && onDone(how === "save" ? "image" : "shared");
  };
  var chip = (n, label) => {
    var on = dayN === n;
    return React.createElement("button", {
      key: String(n),
      type: "button",
      onClick: () => setDayN(n),
      "aria-pressed": on,
      style: {
        minHeight: 36,
        padding: "0 12px",
        borderRadius: 18,
        cursor: "pointer",
        fontFamily: "inherit",
        fontSize: 14,
        fontWeight: 600,
        border: on ? "1px solid var(--ink)" : "1px solid var(--line-2)",
        background: on ? "var(--ink)" : "transparent",
        color: on ? "var(--paper)" : "var(--ink)"
      }
    }, label);
  };
  return React.createElement("div", {
    role: "dialog",
    "aria-modal": "true",
    "aria-label": "Set times image",
    "data-set-times-sheet": true,
    style: {
      position: "fixed",
      inset: 0,
      zIndex: 80,
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center",
      background: "rgba(0,0,0,0.55)"
    },
    onClick: onClose
  }, React.createElement("div", {
    onClick: e => e.stopPropagation(),
    style: {
      width: "100%",
      maxWidth: 520,
      maxHeight: "100%",
      overflowY: "auto",
      background: "var(--paper)",
      color: "var(--ink)",
      borderRadius: "20px 20px 0 0",
      padding: "14px 16px calc(16px + env(safe-area-inset-bottom, 0px))"
    }
  }, React.createElement("div", {
    style: {
      display: "flex",
      alignItems: "center",
      gap: 8
    }
  }, React.createElement("h2", {
    style: {
      margin: 0,
      flex: 1,
      fontSize: 17,
      fontWeight: 600
    }
  }, "Your set times"), React.createElement("button", {
    type: "button",
    onClick: onClose,
    "aria-label": "Close",
    style: {
      minWidth: 44,
      minHeight: 44,
      border: "none",
      background: "transparent",
      color: "var(--ink)",
      fontSize: 22,
      cursor: "pointer"
    }
  }, "×")), days.length > 1 && React.createElement("div", {
    role: "group",
    "aria-label": "Day",
    style: {
      display: "flex",
      flexWrap: "wrap",
      gap: 8,
      margin: "4px 0 12px"
    }
  }, chip(null, "All days"), days.map(d => chip(d.n, d.label))), React.createElement("div", {
    style: {
      display: "flex",
      justifyContent: "center"
    }
  }, React.createElement("div", {
    style: {
      width: "min(100%, 300px, calc((100vh - 260px) * 0.5625))",
      aspectRatio: "9 / 16",
      borderRadius: 12,
      overflow: "hidden",
      background: POSTER_FIELD[1]
    }
  }, url ? React.createElement("img", {
    src: url,
    alt: `Set times image for ${dayN != null ? (days.find(d => d.n === dayN) || {}).label || "this day" : "every day"}`,
    style: {
      width: "100%",
      height: "100%",
      display: "block"
    }
  }) : React.createElement("div", {
    role: "status",
    style: {
      height: "100%",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      color: "#fff",
      fontSize: 14
    }
  }, "Drawing…"))), React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      marginTop: 14
    }
  }, React.createElement("button", {
    type: "button",
    onClick: go("save"),
    disabled: busy || !url,
    style: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      border: "1px solid var(--line-2)",
      background: "transparent",
      color: "var(--ink)",
      fontFamily: "inherit",
      fontSize: 16,
      fontWeight: 600,
      cursor: "pointer",
      opacity: busy || !url ? 0.6 : 1
    }
  }, "Save image"), React.createElement("button", {
    type: "button",
    onClick: go("share"),
    disabled: busy || !url,
    style: {
      flex: 1,
      minHeight: 48,
      borderRadius: 12,
      border: "none",
      background: "var(--signal)",
      color: "var(--on-signal)",
      fontFamily: "inherit",
      fontSize: 16,
      fontWeight: 600,
      cursor: "pointer",
      opacity: busy || !url ? 0.6 : 1
    }
  }, busy ? "…" : "Share"))));
}
Object.assign(window, {
  PosterCountdown,
  posterCountdownModel,
  SetTimesCardSheet,
  shareSetTimesCard,
  setTimesCardSets,
  setTimesCardDays,
  _renderSetTimesCard
});