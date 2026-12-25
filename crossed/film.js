// The ten-second film and the still for /crossed/. Drawn from nothing but the
// result: no photos, no logos, no licensed music. Every frame is a function of
// time, so the preview, the saved film and the still are the same picture.
(function (root) {
  "use strict";
  var W = 1080, H = 1920, DUR = 10, BPM = 122, BP = 60 / BPM;
  var INK = "#F2F3EB", DIM = "#B9C4BE", TEAL = "#88D7C8", FLARE = "#FFC545", CORAL = "#FF6B4A", PAPER = "#151C1D", CREAM = "#F1E8D6", CINK = "#1A1814";
  var rnd = function (s) { var x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  var cl = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; }, io = function (x) { x = cl(x); return x * x * (3 - 2 * x); }, out = function (x) { return 1 - Math.pow(1 - cl(x), 3); };
  var font = function (c, w, s) { c.font = w + " " + s + "px Sora, system-ui, sans-serif"; c.letterSpacing = (-s * 0.02).toFixed(1) + "px"; };
  function wrap(c, s, w) {
    var lines = [], cur = "";
    String(s).split(/\s+/).forEach(function (x) { var t = cur ? cur + " " + x : x; if (cur && c.measureText(t).width > w) { lines.push(cur); cur = x; } else cur = t; });
    if (cur) lines.push(cur); return lines;
  }
  // Largest size at which the words fit the box, never a word cut in half.
  function fit(c, s, w, h, max, min, weight, lh) {
    for (var z = max; z > min; z -= 4) { font(c, weight, z); var L = wrap(c, s, w); if (L.length * z * lh <= h && L.every(function (l) { return c.measureText(l).width <= w; })) return { size: z, lines: L }; }
    font(c, weight, min); return { size: min, lines: wrap(c, s, w) };
  }
  function block(c, s, x, y, w, h, o) {
    var f = fit(c, s, w, h, o.max, o.min || 28, o.weight || 600, o.lh || 1.06); font(c, o.weight || 600, f.size); c.fillStyle = o.color || INK; c.textAlign = o.align || "left"; c.textBaseline = "alphabetic";
    f.lines.forEach(function (l, i) { c.fillText(l, x, y + f.size * 0.82 + i * f.size * (o.lh || 1.06)); });
    return f.lines.length * f.size * (o.lh || 1.06);
  }
  // Two people walking a festival: each path is a slow drift through the crowd
  // that ends at the same spot (together) or a gap apart (everything else).
  function path(k, side, yes) {
    var end = yes ? [540, 900] : [540 + side * 150, 900 + side * -40], x = 540 + side * 620 * (1 - io(k)) + Math.sin(k * 7 + side) * 120 * (1 - k), y = 1640 - 740 * io(k) + Math.cos(k * 9 + side * 2) * 90 * (1 - k);
    return [x + (end[0] - 540) * io(k), y + (end[1] - 900) * io(k)];
  }
  function sky(c, t, glow) {
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    var p = Math.exp(-4 * ((t / BP) % 1));
    var g = c.createRadialGradient(540, 860, 40, 540, 860, 1100); g.addColorStop(0, "rgba(255,107,74," + (0.10 + glow * (0.32 + 0.12 * p)) + ")"); g.addColorStop(0.5, "rgba(136,215,200," + (0.05 + glow * 0.12) + ")"); g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  }
  function crowd(c, t, a, lit) {   // everyone else: a field of small lights
    var p = Math.exp(-4 * ((t / BP) % 1));
    for (var i = 0; i < 620; i++) {
      var r = Math.pow(rnd(i), 0.6) * 900, th = rnd(i + 900) * 6.283, x = 540 + Math.cos(th) * r * 0.75 + Math.sin(t * 0.5 + i) * 6, y = 960 + Math.sin(th) * r * 0.95 + Math.cos(t * 0.7 + i * 2) * 6;
      var d = Math.hypot(x - 540, y - 900), ring = lit ? Math.exp(-Math.pow((d - ((t * 420) % 1200)) / 90, 2)) : 0;
      c.globalAlpha = a * (0.16 + 0.22 * rnd(i + 50) + ring * 0.7 + 0.08 * p); c.fillStyle = ring > 0.3 ? FLARE : i % 9 === 0 ? TEAL : INK; c.beginPath(); c.arc(x, y, 3 + 4 * rnd(i + 7) + ring * 4, 0, 7); c.fill();
    }
    c.globalAlpha = 1;
  }
  function trail(c, k, side, yes, col, name) {
    c.lineCap = "round"; c.lineJoin = "round";
    var n = 90, m = Math.floor(n * cl(k)); if (m < 1) return;
    for (var i = 1; i <= m; i++) { var a = path((i - 1) / n, side, yes), b = path(i / n, side, yes); c.globalAlpha = 0.12 + 0.88 * Math.pow(i / m, 2); c.strokeStyle = col; c.lineWidth = 10; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
    c.globalAlpha = 1; var e = path(m / n, side, yes); c.fillStyle = col; c.beginPath(); c.arc(e[0], e[1], 26, 0, 7); c.fill(); c.lineWidth = 8; c.strokeStyle = PAPER; c.stroke();
    if (name) { font(c, 600, 40); c.textAlign = side < 0 ? "right" : "left"; c.fillStyle = INK; var x = e[0] + side * 48, w = c.measureText(name).width; if (side < 0 && x - w < 40) { c.textAlign = "left"; x = 40; } if (side > 0 && x + w > W - 40) { c.textAlign = "right"; x = W - 40; } c.globalAlpha = 1 - io((k - 0.8) / 0.2); c.fillText(name, x, e[1] - 34); c.globalAlpha = 1; }
  }
  // The poster the film lands on, and the still people save. k: 0..1 entrance.
  function poster(c, d, k, t) {
    var x = 70, y = 250, w = W - 140, h = 1290, u = out(k); c.save(); c.translate(0, (1 - u) * 140); c.globalAlpha = u;
    c.fillStyle = CORAL; c.fillRect(x + 16, y + 16, w, h); c.fillStyle = CREAM; c.fillRect(x, y, w, h);
    c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.strokeStyle = "rgba(26,24,20,.07)"; c.lineWidth = 2;
    for (var i = 0; i < w; i += 48) { c.beginPath(); c.moveTo(x + i, y); c.lineTo(x + i, y + h); c.stroke(); } for (i = 0; i < h; i += 48) { c.beginPath(); c.moveTo(x, y + i); c.lineTo(x + w, y + i); c.stroke(); }
    // two suns: one when you met, two when you did not
    var beat = 1 + 0.03 * Math.exp(-4 * ((t / BP) % 1)), sun = function (cx, cy, r, a, b) { c.save(); var g = c.createLinearGradient(0, cy - r, 0, cy + r); g.addColorStop(0, a); g.addColorStop(1, b); c.fillStyle = g; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip(); c.fillRect(cx - r, cy - r, 2 * r, 2 * r); c.fillStyle = CREAM; for (var q = 0; q < 5; q++) c.fillRect(cx - r, cy + r * (0.08 + q * 0.19), 2 * r, r * (0.045 + q * 0.018)); c.restore(); };
    if (d.yes) { sun(x + w / 2, y + 330, 235 * beat, CORAL, FLARE); }
    else { sun(x + w / 2 - 190, y + 330, 190 * beat, CORAL, FLARE); c.globalCompositeOperation = "multiply"; sun(x + w / 2 + 190, y + 330, 190 * beat, "#2F6F86", TEAL); c.globalCompositeOperation = "source-over"; }
    [CORAL, FLARE, "#2F6F86", TEAL].forEach(function (col, q) { c.fillStyle = col; c.fillRect(x, y + 610 + q * 16, w, 10); });
    c.restore();
    var ty = y + 712; ty += block(c, d.head, x + 56, ty, w - 112, 170, { max: 62, color: CINK, lh: 1.12 }) + 22;
    ty += block(c, d.big, x + 56, ty, w - 112, 230, { max: 150, min: 48, color: "#C93F1F", lh: 1.0 }) + 26;
    if (d.line) ty += block(c, d.line, x + 56, ty, w - 112, 130, { max: 42, min: 28, weight: 500, color: CINK, lh: 1.25 }) + 12;
    if (d.when) block(c, d.when, x + 56, ty, w - 112, Math.max(40, y + h - 40 - ty), { max: 36, min: 26, weight: 500, color: "#4A453B", lh: 1.25 });
    c.restore();
    c.globalAlpha = u; block(c, d.names, 70, 150, w, 70, { max: 48, min: 28, color: INK }); c.globalAlpha = 1;
  }
  function sign(c, k) { c.globalAlpha = cl(k); block(c, "Did you two cross paths?", W / 2, 1640, W - 140, 80, { max: 58, color: INK, align: "center" }); block(c, "plursky.com/crossed", W / 2, 1722, W - 140, 60, { max: 44, weight: 500, color: TEAL, align: "center" }); c.globalAlpha = 1; }
  function draw(c, t, d) {
    c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    var meet = 5.0, k = io((t - 1.2) / (meet - 1.2));
    sky(c, t, cl((t - meet) * 2)); crowd(c, t, 1 - 0.75 * cl((t - 5.6) * 2), d.yes && t > meet);
    if (t < 6) {
      c.globalAlpha = 1 - cl((t - 5.5) * 3);
      trail(c, k, -1, d.yes, CORAL, d.me); trail(c, k, 1, d.yes, TEAL, d.them); c.globalAlpha = 1 - cl((t - 5.5) * 3);
      var a = 1 - io((t - 4.1) / 0.6); c.globalAlpha = Math.min(c.globalAlpha, 1) * a;
      if (t < 4.8) { block(c, d.opener, 70, 220, W - 140, 330, { max: 104, lh: 1.04 }); c.globalAlpha *= io((t - 0.7) / 0.5); block(c, d.where, 70, 1660, W - 140, 120, { max: 46, weight: 500, color: DIM, lh: 1.25 }); }
      c.globalAlpha = 1;
      if (t > meet) { var q = t - meet; c.strokeStyle = d.yes ? FLARE : INK; c.lineWidth = 12 * (1 - q); c.globalAlpha = cl(1 - q); c.beginPath(); c.arc(540, 900, 60 + q * 900, 0, 7); c.stroke(); c.globalAlpha = 1; }
    }
    if (t > 5.6) { poster(c, d, (t - 5.6) / 0.7, t); sign(c, (t - 6.6) * 2); }
  }
  function still(c, d) { c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0); sky(c, 8, 1); crowd(c, 8, 0.25, false); poster(c, d, 1, 8 + BP * 0.9); sign(c, 1); }

  // An original loop, made on the phone: kick, hat, a rising chord, a hit where
  // the paths meet. No recording is used.
  function sound(ax, dest, at) {
    var out = ax.createGain(); out.gain.value = 0.8; out.connect(dest);
    var kick = function (t, g) { var o = ax.createOscillator(), a = ax.createGain(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(a); a.connect(out); o.start(t); o.stop(t + 0.3); };
    var nb = ax.createBuffer(1, ax.sampleRate * 0.4, ax.sampleRate), nd = nb.getChannelData(0); for (var i = 0; i < nd.length; i++) nd[i] = rnd(i) * 2 - 1;
    var hiss = function (t, len, g, f) { var s = ax.createBufferSource(), a = ax.createGain(), hp = ax.createBiquadFilter(); s.buffer = nb; hp.type = "highpass"; hp.frequency.value = f; a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + len); s.connect(hp); hp.connect(a); a.connect(out); s.start(t); s.stop(t + len); };
    var chord = function (t, len, fs, g) { fs.forEach(function (f, q) { [-5, 5].forEach(function (det) { var o = ax.createOscillator(), a = ax.createGain(), lp = ax.createBiquadFilter(); o.type = "sawtooth"; o.frequency.value = f; o.detune.value = det; lp.type = "lowpass"; lp.frequency.setValueAtTime(500, t); lp.frequency.linearRampToValueAtTime(2600, t + len); a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g / fs.length, t + 0.08); a.gain.setValueAtTime(g / fs.length, t + len - 0.1); a.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(lp); lp.connect(a); a.connect(out); o.start(t); o.stop(t + len); }); }); };
    var beats = Math.floor(DUR / BP), drop = Math.round(5 / BP);
    for (var b = 0; b < beats; b++) { var t = at + b * BP; if (b < drop - 2 || b >= drop) kick(t, b >= drop ? 0.9 : 0.5); if (b >= drop || b % 2) hiss(t + BP / 2, 0.06, b >= drop ? 0.22 : 0.1, 7000); }
    chord(at, 5 - BP, [220, 261.6, 329.6], 0.16); chord(at + drop * BP, 2.4, [174.6, 220, 261.6, 349.2], 0.24); chord(at + drop * BP + 2.4, DUR - drop * BP - 2.4, [196, 246.9, 293.7, 392], 0.22); hiss(at + drop * BP, 0.39, 0.4, 1500);
  }
  function mime() { var T = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"]; return typeof MediaRecorder === "undefined" ? null : T.find(function (m) { return MediaRecorder.isTypeSupported(m); }) || null; }
  // Records the film in real time (ten seconds). → { blob, type } or null when
  // this browser cannot record, in which case the still is offered instead.
  async function record(d, onTime) {
    var type = mime(); if (!type) return null;
    var cv = document.createElement("canvas"); cv.width = 720; cv.height = 1280; if (!cv.captureStream) return null;
    var c = cv.getContext("2d"); draw(c, 0, d);
    var AX = root.AudioContext || root.webkitAudioContext, ax = null, stream = cv.captureStream(30);
    try { ax = new AX(); await ax.resume(); var dest = ax.createMediaStreamDestination(); dest.stream.getAudioTracks().forEach(function (tr) { stream.addTrack(tr); }); sound(ax, dest, ax.currentTime + 0.05); } catch (e) { ax = null; }
    var chunks = [], rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6000000 });
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var done = new Promise(function (r) { rec.onstop = r; });
    rec.start(500); var t0 = performance.now();
    await new Promise(function (r) { var tick = function () { var t = (performance.now() - t0) / 1000; draw(c, Math.min(t, DUR), d); if (onTime) onTime(Math.min(1, t / DUR)); if (t < DUR + 0.1) requestAnimationFrame(tick); else r(); }; tick(); });
    rec.stop(); await done; try { if (ax) ax.close(); } catch (e) {}
    var blob = new Blob(chunks, { type: type.split(";")[0] }); return blob.size > 20000 ? { blob: blob, type: type.split(";")[0] } : null;
  }
  root.PlurskyCrossedFilm = { W: W, H: H, DUR: DUR, draw: draw, still: still, record: record };
})(window);
