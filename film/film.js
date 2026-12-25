// A twenty-second career film for any artist in the archive. The sky is the
// data: each stop is one real set, lit at the hour it started, so an act that
// went from afternoons to closing drives the film from daylight into the night.
// Pure function of time over plain facts, so the phone, the still and the
// batch renderer (scripts/render-career-films.mjs) draw the same film.
(function (root) {
  "use strict";
  var W = 1080, H = 1920, DUR = 20, INK = "#F7F6EE", FLARE = "#FFC545", CORAL = "#FF6B4A", TEAL = "#88D7C8";
  var cl = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; }, io = function (x) { x = cl(x); return x * x * (3 - 2 * x); }, out = function (x) { return 1 - Math.pow(1 - cl(x), 3); }, mix = function (a, b, k) { return a + (b - a) * k; };
  var rnd = function (s) { var x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  var hash = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var fam = "Sora, system-ui, sans-serif", font = function (c, w, s) { c.font = w + " " + s + "px " + fam; };
  var night = function (t) { if (!t) return null; var p = t.split(":"), h = +p[0]; return (h < 8 ? h + 24 : h) * 60 + +p[1]; };
  var clock = function (t) { var p = t.split(":"), h = +p[0]; return ((h + 11) % 12 + 1) + (p[1] === "00" ? "" : ":" + p[1]) + (h < 12 ? " AM" : " PM"); };
  var plural = function (n, s) { return n + " " + s + (n === 1 ? "" : "s"); };

  // careers.json row → facts. Only sets already played, only what is on record.
  // Row: [id, festIdx, date, stage, start, end, tag, role, closing, main, ...]
  function facts(key, name, rows, festivals, asOf) {
    var p = rows.map(function (r) { var f = festivals[r[1]] || {}; return { id: r[0], fest: String(f.name || "").replace(/\s+\d{4}$/, ""), ed: r[1], brand: f.brand, year: f.year || +String(r[2] || "").slice(0, 4), date: r[2] || "", stage: r[3] || "", start: r[4] || null, n: night(r[4]), closing: r[8] === true }; })
      .filter(function (x) { return x.fest && x.year && (x.date ? x.date < asOf : String(x.year) < asOf.slice(0, 4)); })
      .sort(function (a, b) { return a.year - b.year || a.date.localeCompare(b.date) || (a.n || 0) - (b.n || 0); });
    if (!p.length) return null;
    var uniq = function (a) { return a.filter(function (x, i) { return a.indexOf(x) === i; }); };
    var years = uniq(p.map(function (x) { return x.year; })), per = years.map(function (y) { var m = p.filter(function (x) { return x.year === y; }); return { year: y, sets: m.length, fests: uniq(m.map(function (x) { return x.ed; })).length }; });
    var big = per.reduce(function (a, b) { return b.fests > a.fests || (b.fests === a.fests && b.sets >= a.sets) ? b : a; }), closes = p.filter(function (x) { return x.closing; });
    // Stops: the first set, the first closing set, the latest, and an even
    // spread between, at most nine. Timed sets are preferred: they light the sky.
    var want = Math.min(9, p.length), keep = [p[0], p[p.length - 1]]; if (closes.length && keep.indexOf(closes[0]) < 0 && want > 2) keep.push(closes[0]);
    years.forEach(function (y) { if (keep.length < want && !keep.some(function (x) { return x.year === y; })) { var m = p.filter(function (x) { return x.year === y; }), t = m.filter(function (x) { return x.n != null; }); keep.push((t.length ? t : m).reduce(function (a, b) { return (b.closing && !a.closing) || (b.closing === a.closing && (b.n || 0) > (a.n || 0)) ? b : a; })); } });
    for (var i = 1; keep.length < want && i < 200; i++) { var x = p[Math.floor((i * 0.618034 % 1) * p.length)]; if (keep.indexOf(x) < 0) keep.push(x); }
    keep = uniq(keep).sort(function (a, b) { return p.indexOf(a) - p.indexOf(b); });
    return { key: key, name: name, asOf: asOf, sets: p.length, fests: uniq(p.map(function (x) { return x.brand || x.fest; })).length, editions: uniq(p.map(function (x) { return x.ed; })).length, years: years.length, from: years[0], to: years[years.length - 1], per: per, big: per.length > 1 && big.fests > 1 ? big : null, closes: closes.length, firstClose: closes[0] || null, stops: keep, ids: p.map(function (x) { return x.id; }), late: p.filter(function (x) { return x.n != null; }).reduce(function (a, b) { return !a || b.n > a.n ? b : a; }, null) };
  }

  // ── Sky by the clock ──────────────────────────────────────────────────
  var SKY = [[600, "#4E9CC9", "#A9D5DE", "#F3E9CF"], [960, "#3F87BD", "#9CCBD6", "#F6DFB0"], [1110, "#3E6FA5", "#EFA66C", "#FFD27A"], [1200, "#3A3A78", "#D8587A", "#FF9A56"], [1275, "#1E2250", "#6A3578", "#E0605C"], [1350, "#0E1536", "#2A2358", "#7A3565"], [1470, "#090E26", "#161B45", "#3B2759"], [1620, "#070C20", "#101A3C", "#24305C"], [1740, "#16244C", "#5B4A7E", "#F0906C"], [1860, "#3F7FB0", "#E9B48E", "#FFE0A0"]];
  var hex = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }, rgb = function (a, b, k) { var x = hex(a), y = hex(b); return "rgb(" + x.map(function (v, i) { return Math.round(mix(v, y[i], k)); }).join(",") + ")"; };
  function skyAt(n) { var i = 0; while (i < SKY.length - 2 && n > SKY[i + 1][0]) i++; var a = SKY[i], b = SKY[i + 1], k = cl((n - a[0]) / (b[0] - a[0])); return [1, 2, 3].map(function (j) { return rgb(a[j], b[j], k); }); }
  var dark = function (n) { return n < 1110 ? 0 : n < 1320 ? (n - 1110) / 210 : n < 1680 ? 1 : cl((1800 - n) / 120); };

  function timeline(d) { var n = d.stops.length, a = 2.6, b = 14.2, L = (b - a) / n; return { a: a, b: b, L: L, n: n }; }
  function minuteAt(d, t) {   // the clock glides from one stop's real start to the next
    var T = timeline(d), S = d.stops, def = 1260, at = function (i) { i = Math.max(0, Math.min(S.length - 1, i)); if (S[i].n != null) return S[i].n; for (var q = 1; q < S.length; q++) { if (S[i - q] && S[i - q].n != null) return S[i - q].n; if (S[i + q] && S[i + q].n != null) return S[i + q].n; } return def; };
    if (t <= T.a) return at(0); if (t >= T.b) return at(S.length - 1); var x = (t - T.a) / T.L, i = Math.floor(x); return mix(at(i - 1), at(i), i === 0 ? 1 : io((x - i) / 0.42));
  }

  function world(c, t, d, seed, beatK, zoom) {
    var n = minuteAt(d, t), s = skyAt(n), D = dark(n), hor = 1350, g = c.createLinearGradient(0, 0, 0, hor + 90); g.addColorStop(0, s[0]); g.addColorStop(0.62, s[1]); g.addColorStop(1, s[2]); c.fillStyle = g; c.fillRect(0, 0, W, H);
    var i, x, y;
    if (D > 0.2) for (i = 0; i < 130; i++) { c.globalAlpha = (D - 0.2) * (0.25 + 0.75 * rnd(i + seed % 97)) * (0.7 + 0.3 * Math.sin(t * 2 + i)); c.fillStyle = INK; x = rnd(i * 3.1) * W; y = rnd(i * 7.7) * hor * 0.8; c.fillRect(x, y, 3, 3); }
    c.globalAlpha = 1;
    // The sun crosses while there is one: noon high, 8 PM on the horizon, back at dawn.
    var sy = n < 1300 ? mix(430, hor + 60, cl((n - 720) / 500)) : n > 1700 ? mix(hor + 80, 620, cl((n - 1700) / 200)) : null;
    if (sy != null) { var sx = 760, r = 118, hg = c.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 4.4); hg.addColorStop(0, "rgba(255,226,160,.65)"); hg.addColorStop(1, "rgba(255,180,110,0)"); c.fillStyle = hg; c.fillRect(0, 0, W, hor + 90); c.fillStyle = "#FFE7B0"; c.beginPath(); c.arc(sx, sy, r, 0, 7); c.fill(); }
    // The stage, drawn, belonging to no festival. It comes closer all film long.
    var z = zoom, cx = 540, bw = 300 * z, top = hor - 250 * z, base = hor + 34 * z;
    c.fillStyle = "rgba(10,14,30," + mix(0.55, 0.96, D) + ")"; for (i = 0; i < 26; i++) { var hh = 20 + 46 * rnd(i + seed % 31); c.beginPath(); c.arc(i * 45, hor + 34, hh, Math.PI, 0); c.fill(); }
    if (D > 0.05) { c.globalCompositeOperation = "lighter"; for (i = 0; i < 9; i++) { var an = -Math.PI / 2 + (i - 4) * 0.24 + Math.sin(t * 1.3 + i * 0.9 + seed % 7) * 0.22, ox = cx + (i - 4) * bw * 0.2, oy = top + 20 * z, L = 1500, wd = 0.035 + 0.02 * beatK, bg = c.createLinearGradient(ox, oy, ox + Math.cos(an) * L, oy + Math.sin(an) * L), col = [[255, 107, 74], [255, 197, 69], [136, 215, 200]][(i + seed) % 3]; bg.addColorStop(0, "rgba(" + col + "," + D * (0.26 + 0.34 * beatK) + ")"); bg.addColorStop(1, "rgba(" + col + ",0)"); c.fillStyle = bg; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + Math.cos(an - wd) * L, oy + Math.sin(an - wd) * L); c.lineTo(ox + Math.cos(an + wd) * L, oy + Math.sin(an + wd) * L); c.fill(); } c.globalCompositeOperation = "source-over"; }
    c.fillStyle = "#0C1022"; c.fillRect(cx - bw, base - 26 * z, bw * 2, 60 * z); [-1, 1].forEach(function (q) { c.fillRect(cx + q * bw * 0.93 - 14 * z, top, 28 * z, base - top); c.fillRect(cx + q * bw * 0.52 - 6 * z, top, 12 * z, 60 * z); });
    c.beginPath(); c.moveTo(cx - bw * 1.06, top + 26 * z); c.quadraticCurveTo(cx, top - 74 * z, cx + bw * 1.06, top + 26 * z); c.lineTo(cx + bw * 1.06, top + 48 * z); c.quadraticCurveTo(cx, top - 40 * z, cx - bw * 1.06, top + 48 * z); c.fill();
    var cols = 15, rows = 7, cw = bw * 1.62 / cols, ch = 132 * z / rows; for (var a = 0; a < cols; a++) for (var b = 0; b < rows; b++) { var v = 0.5 + 0.5 * Math.sin(Math.hypot(a - 7, (b - 3) * 1.6) * 0.9 - t * 5.2 + (seed % 5)); c.globalAlpha = 0.25 + v * 0.75 * (0.55 + 0.45 * beatK); c.fillStyle = v > 0.66 ? FLARE : v > 0.33 ? CORAL : "#5A4AA8"; c.fillRect(cx - bw * 0.81 + a * cw + 1, top + 62 * z + b * ch + 1, cw - 2, ch - 2); } c.globalAlpha = 1;
    c.fillStyle = "#07090F"; c.beginPath(); c.arc(cx, base - 48 * z, 9 * z, 0, 7); c.fill(); c.fillRect(cx - 13 * z, base - 40 * z, 26 * z, 26 * z); c.fillRect(cx - 44 * z, base - 24 * z, 88 * z, 20 * z);
    // Crowd: five rows, bouncing on the beat; phones light up after dark.
    for (var rw = 0; rw < 6; rw++) { var k = rw / 5, yy = mix(hor + 58, 1960, k * k * 0.9 + k * 0.1), sz = mix(9, 62, k), n2 = Math.ceil(W / (sz * 1.75)) + 2, sh = Math.round(mix(34, 5, k)); c.fillStyle = "rgb(" + sh + "," + Math.round(sh * 1.05) + "," + Math.round(sh * 1.5) + ")"; c.fillRect(0, yy + sz * 0.5, W, H); for (i = 0; i < n2; i++) { var q2 = i + rw * 100, bx = (i - 0.5) * sz * 1.75 + rnd(q2) * sz * 0.7, by = yy - beatK * sz * 0.34 * (0.5 + rnd(q2 + 9)) + rnd(q2 + 3) * sz * 0.4; c.beginPath(); c.arc(bx, by, sz * 0.5, 0, 7); c.fill(); c.fillRect(bx - sz * 0.75, by + sz * 0.4, sz * 1.5, sz * 3); if (rnd(q2 + 17) > 0.52) { c.lineWidth = sz * 0.3; c.lineCap = "round"; c.strokeStyle = c.fillStyle; var sd = rnd(q2 + 5) > 0.5 ? 1 : -1, up = by - sz * (1.5 + 0.35 * beatK); c.beginPath(); c.moveTo(bx + sd * sz * 0.6, by + sz * 0.7); c.lineTo(bx + sd * sz * (0.8 + 0.2 * Math.sin(t * 3 + q2)), up); c.stroke(); if (D > 0.4 && rnd(q2 + 23) > 0.72) { c.globalAlpha = D; c.fillStyle = "#EAF4FF"; c.fillRect(bx + sd * sz * 0.8 - sz * 0.2, up - sz * 0.45, sz * 0.4, sz * 0.62); c.globalAlpha = 1; c.fillStyle = c.strokeStyle; } } } }
    return { n: n, D: D };
  }
  function wrap(c, s, w) { var L = [], cur = ""; s.split(/\s+/).forEach(function (x) { var t = cur ? cur + " " + x : x; if (cur && c.measureText(t).width > w) { L.push(cur); cur = x; } else cur = t; }); if (cur) L.push(cur); return L; }
  function text(c, s, x, y, w, h, max, o) {
    o = o || {}; var z = max, L; for (; z > 26; z -= 4) { font(c, o.w || 600, z); L = wrap(c, String(s), w); if (L.length * z * 1.02 <= h && L.every(function (l) { return c.measureText(l).width <= w; })) break; } font(c, o.w || 600, z); L = wrap(c, String(s), w);
    c.textAlign = "left"; c.textBaseline = "alphabetic"; c.shadowColor = "rgba(6,10,26,.55)"; c.shadowBlur = o.sh == null ? 26 : o.sh; c.fillStyle = o.c || INK; var top = o.up ? y - L.length * z * 1.02 : y; L.forEach(function (l, i) { c.fillText(l, x, top + z * 0.8 + i * z * 1.02); }); c.shadowBlur = 0; return L.length * z * 1.02;
  }
  var when = function (s) { return s.date ? MON[+s.date.slice(5, 7) - 1] + " " + +s.date.slice(8, 10) + ", " + s.date.slice(0, 4) : String(s.year); };
  function draw(c, t, d) {
    var seed = hash(d.key), bp = 60 / bpm(seed), beatK = Math.exp(-5 * ((t / bp) % 1)), T = timeline(d);
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0); c.globalAlpha = 1; c.shadowBlur = 0;
    var zoom = mix(0.74, 1.74, Math.pow(cl(t / 17), 1.35)), i, k;
    world(c, t, d, seed, t < T.a - 0.4 ? beatK * 0.4 : beatK, zoom);
    var g = c.createLinearGradient(0, 0, 0, 940); g.addColorStop(0, "rgba(8,12,30,.62)"); g.addColorStop(1, "rgba(8,12,30,0)"); c.fillStyle = g; c.fillRect(0, 0, W, 940);
    if (t < T.a) { k = out(t / 0.7) * (1 - io((t - T.a + 0.35) / 0.35)); c.globalAlpha = k; c.save(); c.translate((1 - out(t / 0.7)) * -80, 0); text(c, d.name, 70, 190, 940, 520, 190); c.restore(); c.globalAlpha = k * io((t - 0.6) / 0.5); text(c, d.from === d.to ? String(d.from) : d.from + " to " + d.to, 74, 740, 900, 90, 64, { c: FLARE }); c.globalAlpha = 1; }
    if (t >= T.a && t < T.b) {
      i = Math.min(T.n - 1, Math.floor((t - T.a) / T.L)); var s = d.stops[i], u = (t - T.a) - i * T.L, e = out(u / 0.28), x = 1 - io((u - T.L + 0.16) / 0.16); c.globalAlpha = Math.min(e, x);
      c.save(); c.translate(0, (1 - e) * 60); text(c, String(s.year), 62, 150, 980, 330, 330, { sh: 40 }); var y = 500; y += text(c, s.fest, 70, y, 940, 210, 98, { c: FLARE }) + 16; if (s.stage) y += text(c, s.stage, 72, y, 940, 120, 54) + 8; text(c, (s.start ? clock(s.start) + ", " : "") + when(s).replace(/, \d{4}$/, ""), 72, y, 940, 64, 50, { w: 500 });
      var tag = s === d.firstClose ? "Closed the stage" : i === 0 && T.n > 1 ? "First set on record" : ""; if (tag) { font(c, 600, 40); var tw = c.measureText(tag).width; c.fillStyle = CORAL; c.fillRect(70, 104, tw + 44, 64); c.fillStyle = "#1A0E0A"; c.textAlign = "left"; c.fillText(tag, 92, 150); }
      c.restore(); c.globalAlpha = 1;
      for (var q = 0; q < T.n; q++) { c.fillStyle = q <= i ? INK : "rgba(247,246,238,.35)"; c.fillRect(70 + q * (940 / T.n), 64, 940 / T.n - 10, 8); }
    }
    if (t >= T.b && t < 16.9) { k = out((t - T.b) / 0.35) * (1 - io((t - 16.6) / 0.3)); c.globalAlpha = k; var B = d.big; if (B) { text(c, String(B.year), 62, 200, 980, 330, 330, { sh: 40 }); text(c, plural(B.fests, "festival") + " in one year", 70, 560, 940, 260, 116, { c: FLARE }); } else { text(c, String(d.sets), 62, 200, 980, 330, 330, { sh: 40 }); text(c, (d.sets === 1 ? "festival set" : "festival sets") + " on record", 70, 560, 940, 260, 116, { c: FLARE }); } c.globalAlpha = 1; }
    if (t >= 16.9) end(c, d, out((t - 16.9) / 0.5));
  }
  function end(c, d, k) {
    c.globalAlpha = k * 0.42; c.fillStyle = "#080C1E"; c.fillRect(0, 0, W, H); c.globalAlpha = k; var y = 150; y += text(c, d.name, 70, y, 940, 400, 168) + 34;
    var L = [[d.sets, d.sets === 1 ? "festival set" : "festival sets"], [d.fests, d.fests === 1 ? "festival" : "festivals"]]; if (d.closes) L.push([d.closes, d.closes === 1 ? "closing set" : "closing sets"]); else if (d.years > 1) L.push([d.years, "years on stage"]);
    L.forEach(function (l, i) { c.globalAlpha = k; font(c, 600, 150); var w = c.measureText(String(l[0])).width; text(c, String(l[0]), 66, y, 600, 160, 150, { c: [FLARE, TEAL, CORAL][i] }); text(c, l[1], 66 + w + 28, y + 62, 960 - w, 70, 58); y += 168; });
    c.globalAlpha = k; text(c, "From Plursky's festival archive, " + (d.from === d.to ? d.from : d.from + " to " + d.to), 70, 1700, 940, 50, 34, { w: 500 }); text(c, "plursky.com", 70, 1752, 940, 60, 50); c.globalAlpha = 1;
  }
  function still(c, d) { var seed = hash(d.key); c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0); c.globalAlpha = 1; world(c, 17.5, d, seed, 0.8, 1.74); end(c, d, 1); }

  // ── Sound: computed samples, no recordings. Key, tempo and tune differ by act.
  var bpm = function (seed) { return [120, 122, 124, 126, 128][seed % 5]; };
  function sound(d, sr) {
    var N = Math.floor(sr * DUR), o = new Float32Array(N), seed = hash(d.key), bp = 60 / bpm(seed), rootHz = [196, 207.65, 220, 233.08, 246.94, 174.61, 185][seed % 7] / 2, P = [[0, -4, -9, -2], [0, 3, -4, -2], [0, -2, -4, -5], [0, -5, -4, 3]][(seed >>> 3) % 4], T = timeline(d), hz = function (n) { return rootHz * Math.pow(2, n / 12); }, i, b;
    var arp = [0, 7, 12, 15, 12, 7, 3, 7], bars = Math.ceil(DUR / (bp * 4)), nz = 1;
    for (i = 0; i < N; i++) {
      var t = i / sr, bar = Math.floor(t / (bp * 4)), ch = P[bar % 4], bt = t / bp, f = bt % 1, on = t >= T.a, duck = on ? 1 - 0.65 * Math.exp(-7 * f * bp) : 1, build = cl(t / T.b), v = 0;
      nz = (nz * 16807) % 2147483647; var w = nz / 1073741823.5 - 1;
      if (on && t < 19.2) { var kt = f * bp; v += Math.sin(6.2832 * (48 * kt + 2.6 * (1 - Math.exp(-28 * kt)))) * Math.exp(-9 * kt) * 0.62; var hh = ((bt + 0.5) % 1) * bp; v += w * Math.exp(-70 * hh) * 0.13; if (Math.floor(bt) % 2) v += w * Math.exp(-24 * kt) * 0.17; }
      var pad = 0; [0, 7, 12, 15].forEach(function (n, q) { pad += Math.sin(6.2832 * hz(ch + n + (q === 3 ? 0 : 0)) * 2 * t + q) + 0.4 * Math.sin(6.2832 * hz(ch + n) * 4.01 * t); }); v += pad * 0.036 * duck * (0.6 + 0.4 * build);
      if (on) { var bs = hz(ch) * 0.5; v += (Math.sin(6.2832 * bs * t) + 0.35 * Math.sin(12.566 * bs * t)) * 0.24 * duck * Math.min(1, Math.max(0, (bt % 0.5) * 8)); }
      var st = Math.floor(bt * 4), ft = (bt * 4 % 1) * bp / 4, nt = hz(ch + arp[(st + (seed >>> 6)) % 8]) * 4; v += (Math.sin(6.2832 * nt * t) + 0.3 * Math.sin(12.566 * nt * t)) * Math.exp(-16 * ft) * (0.05 + 0.08 * build);
      var rise = t > T.b - 1.6 && t < T.b ? (t - T.b + 1.6) / 1.6 : 0; v += w * rise * rise * 0.12; if (t >= 16.9) v += w * Math.exp(-3.2 * (t - 16.9)) * 0.2;
      o[i] = Math.tanh(v * 1.15) * 0.86 * Math.min(1, t * 8) * cl((DUR - t) / 0.9);
    }
    return o;
  }
  var mime = function () { var T = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]; return typeof MediaRecorder === "undefined" ? null : T.find(function (m) { return MediaRecorder.isTypeSupported(m); }) || null; };
  async function record(d, onTime) {
    var type = mime(), cv = document.createElement("canvas"); if (!type || !cv.captureStream) return null; cv.width = 720; cv.height = 1280; var c = cv.getContext("2d"); draw(c, 0, d);
    var stream = cv.captureStream(30), ax = new (root.AudioContext || root.webkitAudioContext)(); await ax.resume(); var pcm = sound(d, ax.sampleRate), bf = ax.createBuffer(1, pcm.length, ax.sampleRate); bf.copyToChannel(pcm, 0); var src = ax.createBufferSource(), ds = ax.createMediaStreamDestination(); src.buffer = bf; src.connect(ds); ds.stream.getAudioTracks().forEach(function (x) { stream.addTrack(x); });
    var chunks = [], rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7000000 }); rec.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); }; var done = new Promise(function (r) { rec.onstop = r; }); rec.start(500); src.start(); var t0 = performance.now();
    await new Promise(function (r) { (function tick() { var t = (performance.now() - t0) / 1000; draw(c, Math.min(t, DUR - 0.01), d); if (onTime) onTime(Math.min(1, t / DUR)); t < DUR ? requestAnimationFrame(tick) : r(); })(); }); rec.stop(); await done; ax.close(); var b = new Blob(chunks, { type: type.split(";")[0] }); return b.size > 50000 ? b : null;
  }
  root.PlurskyFilm = { W: W, H: H, DUR: DUR, facts: facts, draw: draw, still: still, sound: sound, record: record, timeline: timeline };
})(typeof window !== "undefined" ? window : globalThis);
