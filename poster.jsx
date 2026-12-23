// ── Poster: the home countdown and the set-times story card ─────────────────
// Jake, Dec 3: a bold countdown on the home screen and a shareable image of
// your set times, in an ORIGINAL poster language drawn from late-80s print:
// a deep cobalt-to-black field, a fan of spectral light, chrome arcs round a
// glowing orb, dense small type in a tight ruled grid, and very big numerals
// for the dates. Nothing here copies a particular poster or artist.
//
// Every word on both is real data: the festival's own name, place, dates and
// edition, the user's own saved sets. No filler copy dressed as a poster.
//
// Two surfaces, one look:
//   PosterCountdown       DOM, on General Home (landing.jsx). Ticks once a
//                         minute (no seconds: a ticking second is battery for
//                         nothing). Motion is transform/opacity only, runs only
//                         on screen, and is off under prefers-reduced-motion.
//   _renderSetTimesCard   canvas, 1080×1920 (the story size), drawn on the
//                         device. SetTimesCardSheet previews it and shares or
//                         saves it through the app's one PNG share tail.

const POSTER_FIELD = ["#0B1E9C", "#06114F", "#020311"];
const POSTER_SPECTRUM = ["#FF2D55", "#FF8A00", "#FFD400", "#3DDC84", "#00C8FF", "#5B6CFF", "#C64BFF"];
const POSTER_MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

// ── Dates ───────────────────────────────────────────────────────────────────
// A festival day's calendar date from its local-midnight instant. midnightUtc
// is local midnight written in UTC (08:00Z for Pacific, 23:00Z the day before
// for Central Europe); +12h lands mid-day local for any offset within ±12, so
// the UTC date read there is the local date, with no time-zone table.
function _posterDayDate(ms) {
  const d = new Date(ms + 12 * 3600000);
  return { d: d.getUTCDate(), m: d.getUTCMonth(), y: d.getUTCFullYear() };
}
// The run of festival days the countdown is about: the first run of
// consecutive days that has not finished yet (a two-weekend festival counts
// down to the weekend still ahead, not a span across both). null without days.
function _posterRun(cfg, now) {
  const days = typeof _festivalEventDays === "function" ? _festivalEventDays(cfg) : [];
  if (!days.length) return null;
  const runs = [];
  for (const ms of days) {
    const last = runs[runs.length - 1];
    if (last && ms - last[last.length - 1] <= 86400000 + 3600000) last.push(ms);
    else runs.push([ms]);
  }
  return runs.find(r => r[r.length - 1] + 86400000 > now) || runs[runs.length - 1];
}
function _pad2(n) { return String(n).padStart(2, "0"); }

// What the countdown shows for one festival at `now`. Pure: the tests and the
// paint read the same answer.
//   big / unit   the hero numeral and its word ("127" "DAYS", "6" "HOURS",
//                "2" "DAY" + live)
//   cells        the small grid: label/value pairs, all real
//   dates        { from, to } calendar dates of the run, or null
function posterCountdownModel(entry, now) {
  const c = entry && entry.config;
  if (!c) return null;
  const phase = typeof _festivalPhase === "function" ? _festivalPhase(entry, now) : "upcoming";
  const run = _posterRun(c, now);
  let dates = run ? { from: _posterDayDate(run[0]), to: _posterDayDate(run[run.length - 1]) } : null;
  // Some festivals list one placeholder day while the lineup is pending (DWP
  // carries "Dec 11–13" on day 1 alone). Their printed dates finish the span.
  const ev = (!run || run.length === 1) && typeof _festivalEventDates === "function" ? _festivalEventDates(c) : null;
  if (ev) {
    const p = (s) => ({ y: +s.slice(0, 4), m: +s.slice(5, 7) - 1, d: +s.slice(8, 10) });
    const from = p(ev.start), to = p(ev.end);
    if (!dates) dates = { from, to };
    else if (from.y === dates.from.y && from.m === dates.from.m && from.d === dates.from.d) dates.to = to;
  }
  const startMs = run ? Math.max(run[0], c.startMs || 0) : c.startMs;
  const out = { phase, dates, name: c.name, place: c.locationShort || c.location || "", year: c.year || (dates && dates.from.y) || null };
  if (phase === "live") {
    const all = run || [];
    const today = all.filter(ms => ms <= now).length || 1;
    out.big = String(today);
    out.unit = "DAY";
    out.caption = all.length > 1 ? `Day ${today} of ${all.length}, happening now` : "Happening now";
    out.cells = [["NOW", "LIVE"], ["DAY", `${_pad2(today)}/${_pad2(Math.max(all.length, today))}`]];
    return out;
  }
  const ms = Math.max(0, (startMs || 0) - now);
  // A day or more out, the numeral is CALENDAR days to the first printed day
  // (data.jsx _festivalDaysToGo), the rule the Coming up cards and the /f/
  // pages use, and there is no hours grid: startMs is gates for some
  // festivals and local midnight for others (DWP), so a clock to it showed
  // "1 DAY TO GO" over a card reading "In 3 days" (board W02). Inside the
  // last 24 hours the clock to startMs is the useful thing and it stays.
  const cal = typeof _festivalDaysToGo === "function" ? _festivalDaysToGo(c, now) : null;
  if (cal != null && cal >= 1 && ms >= 86400000) {
    out.big = String(cal); out.unit = cal === 1 ? "DAY TO GO" : "DAYS TO GO";
    out.cells = [];
    out.caption = `${c.name} starts ${cal === 1 ? "tomorrow" : `in ${cal} days`}`;
    return out;
  }
  const days = Math.floor(ms / 86400000);
  const hrs = Math.floor(ms / 3600000) % 24;
  const mins = Math.floor(ms / 60000) % 60;
  if (days >= 1) {
    out.big = String(days); out.unit = days === 1 ? "DAY TO GO" : "DAYS TO GO";
  } else if (hrs >= 1) {
    out.big = String(hrs); out.unit = hrs === 1 ? "HOUR TO GO" : "HOURS TO GO";
  } else {
    out.big = String(Math.max(1, mins)); out.unit = "MIN TO GO";
  }
  out.cells = [["DAYS", _pad2(days)], ["HRS", _pad2(hrs)], ["MIN", _pad2(mins)]];
  out.caption = `${c.name} starts in ${days ? `${days} day${days === 1 ? "" : "s"}, ` : ""}${hrs} hour${hrs === 1 ? "" : "s"} and ${mins} minute${mins === 1 ? "" : "s"}`;
  return out;
}

// ── The countdown (DOM) ─────────────────────────────────────────────────────
// Field, beams, arcs and orb are decoration (aria-hidden). The section reads
// as one sentence to a screen reader; the numerals are hidden from it so a
// digit-by-digit "1 2 7" never plays.
const POSTER_CSS = `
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

function PosterCountdown({ target, onEnter }) {
  const entry = target && target.entry;
  const c = entry && entry.config;
  const [now, setNow] = React.useState(() => Date.now());
  const ref = React.useRef(null);
  const arcId = React.useId ? React.useId().replace(/:/g, "") : "pc";

  // One tick a minute, aligned to the minute so MIN changes when the clock does.
  React.useEffect(() => {
    let iv = null;
    const t = setTimeout(() => { setNow(Date.now()); iv = setInterval(() => setNow(Date.now()), 60000); }, 60000 - (Date.now() % 60000) + 50);
    const vis = () => { if (!document.hidden) setNow(Date.now()); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearTimeout(t); clearInterval(iv); document.removeEventListener("visibilitychange", vis); };
  }, []);
  // Motion only while the card is on screen and the page is visible.
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let seen = false;
    const set = () => { el.dataset.run = seen && !document.hidden ? "1" : "0"; };
    let io = null;
    if (typeof IntersectionObserver === "function") {
      io = new IntersectionObserver(es => { seen = es.some(e => e.isIntersecting); set(); });
      io.observe(el);
    } else { seen = true; set(); }
    document.addEventListener("visibilitychange", set);
    return () => { io && io.disconnect(); document.removeEventListener("visibilitychange", set); };
  }, []);

  if (!c) return null;
  const m = posterCountdownModel(entry, now);
  if (!m) return null;
  const acc = /^#[0-9a-f]{6}$/i.test((c.print && c.print.accent) || "") ? c.print.accent
    : /^#[0-9a-f]{6}$/i.test(entry.accent || "") ? entry.accent : "#FF4FD8";
  const eyebrow = m.phase === "live" ? "On now" : target.kind === "saved" ? "Your next festival" : "Next up";
  const label = m.phase === "live" ? `Open ${c.name}` : `Plan ${c.name}`;
  const sameMonth = m.dates && m.dates.from.m === m.dates.to.m;
  const oneDay = m.dates && m.dates.from.d === m.dates.to.d && sameMonth;

  return (
    <section ref={ref} className="pc" data-run="0" data-landing-countdown={c.id} aria-label={`Countdown to ${c.name}`}
      style={{ "--pc-acc": acc, "--pc-glow": `${acc}66` }}>
      <style>{POSTER_CSS}</style>
      <div className="pc-fx" aria-hidden="true">
      <div className="pc-beams pc-anim" />
      <svg className="pc-arcs" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={`${arcId}c`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#FFFFFF" /><stop offset=".35" stopColor="#8E97AE" />
            <stop offset=".6" stopColor="#1C2233" /><stop offset="1" stopColor="#E8EEFF" />
          </linearGradient>
        </defs>
        <circle cx="100" cy="100" r="62" fill="none" stroke={`url(#${arcId}c)`} strokeWidth="2.2" strokeDasharray="250 140" strokeLinecap="round" transform="rotate(118 100 100)" />
        <circle cx="100" cy="100" r="78" fill="none" stroke={`url(#${arcId}c)`} strokeWidth="1.2" strokeDasharray="150 340" strokeLinecap="round" transform="rotate(150 100 100)" opacity=".8" />
      </svg>
      <div className="pc-orb pc-anim" />
      </div>

      <div className="pc-in">
        <div className="pc-grid" aria-hidden="true">
          <span><span className="pc-k">Plursky · Countdown</span>{eyebrow}</span>
          <span><span className="pc-k">Edition</span>{m.year || "—"}</span>
        </div>

        <div className="pc-l" role="img" aria-label={`${m.caption}${m.dates ? `. ${c.dates || ""}` : ""}${m.place ? `, ${m.place}` : ""}.`}>
          <div className="pc-hero">
            <span className="pc-big">{m.big}</span>
            <span className="pc-unit">{m.unit}</span>
          </div>
        </div>

        <div className="pc-r">
          <h2 className="pc-name">{c.name}</h2>
          {m.dates && (
            <div className="pc-dates" aria-hidden="true">
              <span><span className="pc-dn">{_pad2(m.dates.from.d)}</span><span className="pc-dm">{POSTER_MONTHS[m.dates.from.m]}</span></span>
              {!oneDay && <span className="pc-dash" />}
              {!oneDay && <span><span className="pc-dn">{_pad2(m.dates.to.d)}</span><span className="pc-dm">{POSTER_MONTHS[m.dates.to.m]}</span></span>}
              {m.place && <span className="pc-dm" style={{ marginLeft: "auto", paddingBottom: 2, textAlign: "right", flex: "0 1 auto", maxWidth: "100%" }}>{m.place}</span>}
            </div>
          )}
          {m.cells.length > 0 && <div className="pc-cells" aria-hidden="true" style={{ "--pc-n": m.cells.length }}>
            {m.cells.map(([k, v]) => <span key={k}><span className="pc-k">{k}</span><b>{v}</b></span>)}
          </div>}
          <button type="button" className="pc-go" onClick={() => onEnter && onEnter(c.id)}>
            <span>{label}</span>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12 H19" /><path d="M13 6 L19 12 L13 18" /></svg>
          </button>
        </div>
      </div>
    </section>
  );
}

// ── The set-times card (canvas) ─────────────────────────────────────────────
// The sets for a card: the user's saved sets the active lineup carries, in
// time order, for one festival day (or every day when dayN is null).
function setTimesCardSets(savedIds, dayN) {
  const ids = typeof savedInLineup === "function" ? savedInLineup(savedIds || []) : (savedIds || []);
  const byId = new Map(activeLineup(ids).map(a => [a.id, a]));
  return ids.map(id => byId.get(id)).filter(a => a && (dayN == null || a.day === dayN))
    .sort((a, b) => a.day - b.day || compareSetsByTime(a, b, STAGES));
}
// The days a card can show: festival days with at least one saved set.
function setTimesCardDays(savedIds) {
  const sets = setTimesCardSets(savedIds, null);
  return DAYS.filter(d => sets.some(a => a.day === d.n));
}
// The day to open on: tonight if it has saved sets, else the only day with
// any, else every day.
function setTimesCardDefaultDay(savedIds) {
  const days = setTimesCardDays(savedIds);
  const tonight = typeof NOW !== "undefined" ? NOW.night : null;
  if (tonight != null && days.some(d => d.n === tonight)) return tonight;
  return days.length === 1 ? days[0].n : null;
}

function _posterFit(ctx, text, maxW) {
  let s = String(text || "");
  if (ctx.measureText(s).width <= maxW) return s;
  while (s.length > 1 && ctx.measureText(s + "…").width > maxW) s = s.slice(0, -1);
  return s.trimEnd() + "…";
}
// "Dec 12" (a DAYS date) → { d: "12", m: "DEC" }.
function _posterSplitDate(str) {
  const m = /^([A-Za-z]{3})\w*\s+(\d{1,2})/.exec(str || "");
  return m ? { d: _pad2(+m[2]), m: m[1].toUpperCase() } : null;
}
async function _posterFonts() {
  if (!document.fonts || !document.fonts.load) return;
  const load = Promise.all([
    document.fonts.load('400 120px "Anton"'),
    document.fonts.load('700 72px "Space Grotesk"'),
    document.fonts.load('500 24px "Martian Mono"'),
  ]).catch(() => {});
  // A font that never answers must not hold the share up: draw with the
  // fallbacks after 1.5 s.
  await Promise.race([load, new Promise(r => setTimeout(r, 1500))]);
}

// Draws the card. opts: { sets, dayN, cfg, days, stages }. Returns the canvas.
// Pure over its inputs, so the preview, the share and the tests draw the same.
function _renderSetTimesCard({ sets, dayN, cfg, days, stages }) {
  const W = 1080, H = 1920, X = 72;
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  const MONO = '"Martian Mono", ui-monospace, monospace';
  const SANS = '"Space Grotesk", system-ui, sans-serif';
  const DISP = 'Anton, "Arial Narrow", sans-serif';
  const RULE = "rgba(255,255,255,0.34)";
  const acc = /^#[0-9a-f]{6}$/i.test((cfg.print && cfg.print.accent) || "") ? cfg.print.accent : "#FF4FD8";

  // Field
  const bg = ctx.createLinearGradient(0, 0, W * 0.4, H);
  bg.addColorStop(0, POSTER_FIELD[0]); bg.addColorStop(0.46, POSTER_FIELD[1]); bg.addColorStop(1, POSTER_FIELD[2]);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  // Spectral beams fanning down-left from the orb.
  const ox = W * 0.8, oy = 300;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  POSTER_SPECTRUM.forEach((col, i) => {
    const a = (118 + i * 6.4) * Math.PI / 180, w = 0.022, L = 2300;
    const g = ctx.createRadialGradient(ox, oy, 0, ox, oy, L);
    g.addColorStop(0, col + "8C"); g.addColorStop(0.45, col + "33"); g.addColorStop(1, col + "00");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + Math.cos(a - w) * L, oy + Math.sin(a - w) * L);
    ctx.lineTo(ox + Math.cos(a + w) * L, oy + Math.sin(a + w) * L);
    ctx.closePath(); ctx.fill();
  });
  // Glow, then the orb and its halos.
  const glow = ctx.createRadialGradient(ox, oy, 0, ox, oy, 520);
  glow.addColorStop(0, acc + "73"); glow.addColorStop(1, acc + "00");
  ctx.fillStyle = glow; ctx.fillRect(ox - 520, oy - 520, 1040, 1040);
  ctx.restore();
  const orb = ctx.createRadialGradient(ox - 22, oy - 26, 4, ox, oy, 120);
  orb.addColorStop(0, "#FFFFFF"); orb.addColorStop(0.3, "#FFFFFF"); orb.addColorStop(0.62, acc); orb.addColorStop(1, acc + "00");
  ctx.fillStyle = orb; ctx.beginPath(); ctx.arc(ox, oy, 120, 0, Math.PI * 2); ctx.fill();
  [[170, 0.16], [215, 0.1], [272, 0.06]].forEach(([r, al]) => {
    ctx.strokeStyle = `rgba(255,255,255,${al})`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(ox, oy, r, 0, Math.PI * 2); ctx.stroke();
  });
  // Chrome arcs.
  const chrome = ctx.createLinearGradient(ox - 420, oy - 420, ox + 420, oy + 420);
  chrome.addColorStop(0, "#FFFFFF"); chrome.addColorStop(0.35, "#8E97AE"); chrome.addColorStop(0.6, "#1C2233"); chrome.addColorStop(1, "#E8EEFF");
  ctx.strokeStyle = chrome; ctx.lineCap = "round";
  // Both sweep below and right of the orb, clear of the top grid, the name and the month.
  ctx.lineWidth = 7; ctx.beginPath(); ctx.arc(ox, oy, 260, Math.PI * 0.08, Math.PI * 0.62); ctx.stroke();
  ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(ox, oy, 330, Math.PI * 0.12, Math.PI * 0.5); ctx.stroke();

  // Top grid: four ruled cells of real data.
  const dayMeta = dayN != null ? (days || []).find(d => d.n === dayN) : null;
  ctx.textBaseline = "alphabetic";
  const cells = [
    ["PLURSKY", "SET TIMES"],
    ["EDITION", String(cfg.year || "")],
    ["DAY", dayMeta ? `${_pad2(dayMeta.n)} · ${(dayMeta.label || "").toUpperCase()}` : `ALL ${_pad2((days || []).length)}`],
    ["PLACE", (cfg.locationShort || cfg.location || "").toUpperCase()],
  ];
  const gy = 72, gh = 92, cw = (W - X * 2) / cells.length;
  ctx.strokeStyle = RULE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X, gy); ctx.lineTo(W - X, gy); ctx.moveTo(X, gy + gh); ctx.lineTo(W - X, gy + gh); ctx.stroke();
  cells.forEach(([k, v], i) => {
    const cx = X + i * cw + (i ? 16 : 0);
    if (i) { ctx.beginPath(); ctx.moveTo(X + i * cw, gy); ctx.lineTo(X + i * cw, gy + gh); ctx.stroke(); }
    ctx.fillStyle = "rgba(255,255,255,0.72)"; ctx.font = `500 18px ${MONO}`;
    ctx.fillText(k, cx, gy + 34);
    ctx.fillStyle = "#FFFFFF"; ctx.font = `500 21px ${MONO}`;
    ctx.fillText(_posterFit(ctx, v, cw - 24), cx, gy + 70);
  });

  // Festival name, up to two lines.
  ctx.fillStyle = "#FFFFFF"; ctx.font = `700 76px ${SANS}`;
  const words = String(cfg.name || "").split(/\s+/);
  const lines = [""];
  for (const w of words) {
    const t = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${w}` : w;
    if (ctx.measureText(t).width > 640 && lines[lines.length - 1]) lines.push(w); else lines[lines.length - 1] = t;
  }
  const nameLines = lines.length > 2 ? [lines[0], _posterFit(ctx, lines.slice(1).join(" "), 640)] : lines;
  nameLines.forEach((l, i) => ctx.fillText(l, X, 262 + i * 82));

  // Big date numerals.
  const pick = dayMeta ? [dayMeta] : (days || []);
  const first = _posterSplitDate(pick[0] && pick[0].date), last = _posterSplitDate(pick[pick.length - 1] && pick[pick.length - 1].date);
  const numTop = 262 + nameLines.length * 82 + 20;
  let numBase = numTop + 330;
  if (first) {
    const one = !last || (first.d === last.d && first.m === last.m);
    const big = one ? first.d : `${first.d}–${last.d}`;
    let size = 400;
    ctx.font = `400 ${size}px ${DISP}`;
    const maxW = one || first.m === last.m ? 700 : 540;
    while (ctx.measureText(big).width > maxW && size > 200) { size -= 10; ctx.font = `400 ${size}px ${DISP}`; }
    numBase = numTop + size * 0.84;
    ctx.save();
    ctx.shadowColor = "rgba(140,160,255,0.55)"; ctx.shadowBlur = 40;
    ctx.fillStyle = "#FFFFFF"; ctx.fillText(big, X - 6, numBase);
    ctx.restore();
    const nw = ctx.measureText(big).width;
    const mx = X + nw + 30;
    ctx.fillStyle = "#FFFFFF"; ctx.font = `400 104px ${DISP}`;
    ctx.fillText(one || first.m === last.m ? first.m : `${first.m}/${last.m}`, mx, numBase - 110);
    ctx.fillStyle = "rgba(255,255,255,0.86)"; ctx.font = `500 24px ${MONO}`;
    if (dayMeta) ctx.fillText((dayMeta.label || "").toUpperCase(), mx, numBase - 54);
    ctx.fillText(String(cfg.year || ""), mx, numBase - 14);
  }

  // Count strip.
  const stageIds = new Set(sets.map(a => a.stage));
  ctx.fillStyle = "rgba(255,255,255,0.86)"; ctx.font = `500 24px ${MONO}`;
  ctx.fillText(`MY SETS · ${sets.length}   STAGES · ${stageIds.size}`, X, numBase + 66);

  // The rows, on a ruled dark panel so the beams never sit under small type.
  const top = numBase + 100, bottom = H - 170;
  const ROW = 112, HEAD = 70;
  const items = [];
  let lastDay = null;
  for (const a of sets) {
    if (dayN == null && a.day !== lastDay) { items.push({ head: a.day }); lastDay = a.day; }
    items.push({ a });
  }
  const room = bottom - top - 24;
  const hOf = (x) => (x.head != null ? HEAD : ROW);
  let cut = items.length;
  if (items.reduce((t, x) => t + hOf(x), 0) > room) {
    // Not everything fits: keep one row for "+N more", and never end on a
    // day header with no set under it.
    let used = 0;
    for (let i = 0; i < items.length; i++) {
      if (used + hOf(items[i]) > room - ROW) { cut = i; break; }
      used += hOf(items[i]);
    }
    while (cut > 0 && items[cut - 1].head != null) cut--;
  }
  // The panel hugs the rows, so a short plan leaves the light on show below it.
  const shown = items.slice(0, cut).reduce((t, x) => t + hOf(x), 0) + (cut < items.length ? ROW : 0);
  const pBottom = Math.min(bottom, top + 24 + shown + 12);
  ctx.fillStyle = "rgba(2,3,17,0.74)"; ctx.fillRect(X - 24, top, W - (X - 24) * 2, pBottom - top);
  ctx.strokeStyle = RULE; ctx.lineWidth = 2; ctx.strokeRect(X - 24, top, W - (X - 24) * 2, pBottom - top);
  let y = top + 24;
  for (const it of items.slice(0, cut)) {
    if (it.head != null) {
      const d = (days || []).find(x => x.n === it.head);
      ctx.fillStyle = "#FFFFFF"; ctx.font = `500 24px ${MONO}`;
      ctx.fillText(d ? `${(d.label || "").toUpperCase()} · ${(d.date || "").toUpperCase()}` : `DAY ${it.head}`, X, y + 40);
      ctx.strokeStyle = RULE; ctx.beginPath(); ctx.moveTo(X, y + HEAD - 8); ctx.lineTo(W - X, y + HEAD - 8); ctx.stroke();
      y += HEAD; continue;
    }
    const a = it.a;
    const stage = (stages || []).find(s => s.id === a.stage) || UNPLACED_STAGE;
    const status = typeof setTimeStatus === "function" ? setTimeStatus(a) : "confirmed";
    if (status === "confirmed") {
      ctx.fillStyle = "#FFFFFF"; ctx.font = `500 32px ${MONO}`;
      ctx.fillText(fmt12(a.start), X, y + 44);
      if (a.end) {
        ctx.fillStyle = "rgba(255,255,255,0.72)"; ctx.font = `500 21px ${MONO}`;
        ctx.fillText(`TO ${fmt12(a.end)}`, X, y + 78);
      }
    }
    const nx = X + 262;
    ctx.fillStyle = "#FFFFFF"; ctx.font = `600 46px ${SANS}`;
    ctx.fillText(_posterFit(ctx, a.name, W - X - nx), nx, y + 46);
    ctx.fillStyle = /^#[0-9a-f]{6}$/i.test(stage.color || "") ? stage.color : "#8A8580";
    ctx.fillRect(nx, y + 64, 16, 16);
    ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = 1.5; ctx.strokeRect(nx, y + 64, 16, 16); ctx.lineWidth = 2;
    const tail = status === "unconfirmed" ? SET_TIMES_UNCONFIRMED : status === "tba" ? "Time TBA" : "";
    ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.font = `500 20px ${MONO}`;
    ctx.fillText(_posterFit(ctx, `${tail ? `${tail} · ` : ""}${stage.name}`.toUpperCase(), W - X - nx - 30), nx + 30, y + 80);
    ctx.strokeStyle = "rgba(255,255,255,0.14)"; ctx.beginPath(); ctx.moveTo(X, y + ROW - 6); ctx.lineTo(W - X, y + ROW - 6); ctx.stroke();
    y += ROW;
  }
  const hidden = items.slice(cut).filter(x => x.a).length;
  if (hidden > 0) {
    ctx.fillStyle = "#FFFFFF"; ctx.font = `500 24px ${MONO}`;
    ctx.fillText(`+${hidden} MORE SET${hidden === 1 ? "" : "S"} IN MY PLAN`, X, y + 46);
  }

  // Footer.
  ctx.strokeStyle = RULE; ctx.beginPath(); ctx.moveTo(X, H - 120); ctx.lineTo(W - X, H - 120); ctx.stroke();
  ctx.fillStyle = "#FFFFFF"; ctx.font = `500 26px ${MONO}`;
  ctx.textAlign = "left"; ctx.fillText("PLURSKY.COM", X, H - 70);
  ctx.textAlign = "right"; ctx.fillStyle = "rgba(255,255,255,0.72)"; ctx.font = `500 20px ${MONO}`;
  ctx.fillText("MADE ON MY PHONE WITH PLURSKY", W - X, H - 72);
  ctx.textAlign = "left";
  return cv;
}

function _setTimesCardName(dayN) {
  const id = (FESTIVAL_CONFIG.id || FESTIVAL_CONFIG.shortName || "festival").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `${id}-set-times${dayN != null ? `-day-${dayN}` : ""}.png`;
}
async function _setTimesCardBlob(savedIds, dayN) {
  const sets = setTimesCardSets(savedIds, dayN);
  if (!sets.length) return null;
  await _posterFonts();
  const cv = _renderSetTimesCard({ sets, dayN, cfg: FESTIVAL_CONFIG, days: DAYS, stages: STAGES });
  return new Promise(r => cv.toBlob(r, "image/png"));
}
// Share or save one card through the app's one PNG share tail.
async function shareSetTimesCard(savedIds, dayN, how = "share") {
  const blob = await _setTimesCardBlob(savedIds, dayN);
  if (!blob) return { ok: false, reason: "empty" };
  const opts = { filename: _setTimesCardName(dayN), title: `My ${FESTIVAL_CONFIG.shortName || FESTIVAL_CONFIG.name || "festival"} set times` };
  let r;
  if (how === "save" && !window.Capacitor?.isNativePlatform?.()) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = opts.filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    r = { ok: true, mode: "download" };
  } else {
    r = await _shareBlobAsImage(blob, opts);
  }
  return r;
}

// The preview sheet: the card itself, a day picker, Share and Save.
function SetTimesCardSheet({ saved, onClose, onDone }) {
  const days = React.useMemo(() => setTimesCardDays(saved), [saved]);
  const [dayN, setDayN] = React.useState(() => setTimesCardDefaultDay(saved));
  const [url, setUrl] = React.useState(null);
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    let dead = false, made = null;
    setUrl(null);
    _setTimesCardBlob(saved, dayN).then(b => {
      if (dead || !b) return;
      made = URL.createObjectURL(b); setUrl(made);
    });
    return () => { dead = true; if (made) URL.revokeObjectURL(made); };
  }, [saved, dayN]);
  React.useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const go = (how) => async () => {
    if (busy) return;
    setBusy(true);
    const r = await shareSetTimesCard(saved, dayN, how);
    setBusy(false);
    if (r && r.ok && r.mode !== "abort") onDone && onDone(how === "save" ? "image" : "shared");
  };
  const chip = (n, label) => {
    const on = dayN === n;
    return (
      <button key={String(n)} type="button" onClick={() => setDayN(n)} aria-pressed={on} style={{
        minHeight: 36, padding: "0 12px", borderRadius: 18, cursor: "pointer", fontFamily: "inherit", fontSize: 14, fontWeight: 600,
        border: on ? "1px solid var(--ink)" : "1px solid var(--line-2)",
        background: on ? "var(--ink)" : "transparent", color: on ? "var(--paper)" : "var(--ink)",
      }}>{label}</button>
    );
  };
  return (
    <div role="dialog" aria-modal="true" aria-label="Set times image" data-set-times-sheet style={{
      position: "fixed", inset: 0, zIndex: 80, display: "flex", alignItems: "flex-end", justifyContent: "center",
      background: "rgba(0,0,0,0.55)",
    }} onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        width: "100%", maxWidth: 520, maxHeight: "100%", overflowY: "auto",
        background: "var(--paper)", color: "var(--ink)", borderRadius: "20px 20px 0 0",
        padding: "14px 16px calc(16px + env(safe-area-inset-bottom, 0px))",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <h2 style={{ margin: 0, flex: 1, fontSize: 17, fontWeight: 600 }}>Your set times</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ minWidth: 44, minHeight: 44, border: "none", background: "transparent", color: "var(--ink)", fontSize: 22, cursor: "pointer" }}>×</button>
        </div>
        {days.length > 1 && (
          <div role="group" aria-label="Day" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "4px 0 12px" }}>
            {chip(null, "All days")}
            {days.map(d => chip(d.n, d.label))}
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "center" }}>
          <div style={{ width: "min(100%, 300px, calc((100vh - 260px) * 0.5625))", aspectRatio: "9 / 16", borderRadius: 12, overflow: "hidden", background: POSTER_FIELD[1] }}>
            {url ? <img src={url} alt={`Set times image for ${dayN != null ? (days.find(d => d.n === dayN) || {}).label || "this day" : "every day"}`} style={{ width: "100%", height: "100%", display: "block" }} />
              : <div role="status" style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 14 }}>Drawing…</div>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
          <button type="button" onClick={go("save")} disabled={busy || !url} style={{
            flex: 1, minHeight: 48, borderRadius: 12, border: "1px solid var(--line-2)", background: "transparent",
            color: "var(--ink)", fontFamily: "inherit", fontSize: 16, fontWeight: 600, cursor: "pointer", opacity: busy || !url ? 0.6 : 1,
          }}>Save image</button>
          <button type="button" onClick={go("share")} disabled={busy || !url} style={{
            flex: 1, minHeight: 48, borderRadius: 12, border: "none", background: "var(--signal)",
            color: "var(--on-signal)", fontFamily: "inherit", fontSize: 16, fontWeight: 600, cursor: "pointer", opacity: busy || !url ? 0.6 : 1,
          }}>{busy ? "…" : "Share"}</button>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { PosterCountdown, posterCountdownModel, SetTimesCardSheet, shareSetTimesCard, setTimesCardSets, setTimesCardDays, _renderSetTimesCard });
