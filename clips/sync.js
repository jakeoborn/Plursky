// Lines up clips of the same concert by their sound. Nothing here touches the
// network: the page (or the test) hands in mono samples at 8 kHz.
//
//   PlurskySync.line(clips)  clips: [{ id, x: Float32Array @8000, when? }]
//     when = seconds, the time the phone stamped on the clip's start, if any
//     → [{ id, at, sure }]   at = seconds on one shared clock, null = left out
//
// Two passes. First, where do the beats and changes in 20 pitch bands agree
// (10 ms steps, any distance apart). Then the wave itself, for the last few
// milliseconds. A dance loop repeats, so a pair counts only when the wave
// agrees too, and a clip is placed only by links that
// agree with each other. A repeat played from the same file is the same wave,
// which sound alone cannot tell apart: the clips' own times (phone clocks are
// seconds apart, loops are often longer) settle those.
(function (root) {
  "use strict";
  const RATE = 8000, HOP = 80, WIN = 512, BANDS = 20;

  const WAVES = new Map(), wave = (h) => { let w = WAVES.get(h); if (!w) { w = [new Float64Array(h), new Float64Array(h)]; for (let k = 0; k < h; k++) { w[0][k] = Math.cos(Math.PI * k / h); w[1][k] = Math.sin(Math.PI * k / h); } WAVES.set(h, w); } return w; };
  function fft(re, im, inv) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const h = len >> 1, [c, s] = wave(h), g = inv ? 1 : -1;
      for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) {
        const p = i + k, q = p + h, sn = g * s[k], xr = re[q] * c[k] - im[q] * sn, xi = re[q] * sn + im[q] * c[k];
        re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi;
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const pow2 = (n) => { let p = 1; while (p < n) p <<= 1; return p; };

  // What changes, band by band: louder than a moment ago, evened out so a
  // phone by the speaker and one at the back look alike.
  function changes(x) {
    const T = Math.max(1, Math.floor((x.length - WIN) / HOP) + 1), F = Array.from({ length: BANDS }, () => new Float32Array(T));
    const win = new Float64Array(WIN), edge = []; for (let i = 0; i < WIN; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN);
    for (let b = 0; b <= BANDS; b++) edge.push(Math.round(120 * Math.pow(3600 / 120, b / BANDS) / RATE * WIN));
    for (let b = 1; b <= BANDS; b++) if (edge[b] <= edge[b - 1]) edge[b] = edge[b - 1] + 1;
    const re = new Float64Array(WIN), im = new Float64Array(WIN), E = Array.from({ length: BANDS }, () => new Float32Array(T));
    for (let t = 0; t < T; t++) {
      for (let i = 0; i < WIN; i++) { re[i] = (x[t * HOP + i] || 0) * win[i]; im[i] = 0; }
      fft(re, im);
      for (let b = 0; b < BANDS; b++) { let e = 1e-9; for (let k = edge[b]; k < edge[b + 1]; k++) e += re[k] * re[k] + im[k] * im[k]; E[b][t] = Math.log(e); }
    }
    const R = 60;
    for (let b = 0; b < BANDS; b++) {
      const d = F[b]; for (let t = 3; t < T; t++) d[t] = E[b][t] - E[b][t - 3];
      let s = 0, q = 0, n = 0; const out = new Float32Array(T);
      for (let t = -R; t < T; t++) {
        if (t + R < T) { s += d[t + R]; q += d[t + R] * d[t + R]; n++; }
        if (t - R - 1 >= 0) { s -= d[t - R - 1]; q -= d[t - R - 1] * d[t - R - 1]; n--; }
        if (t >= 0) { const m = s / n, v = Math.sqrt(Math.max(1e-6, q / n - m * m)); out[t] = Math.max(-3, Math.min(3, (d[t] - m) / v)); }
      }
      F[b] = out;
    }
    return { F, T };
  }

  function spectra(c, N) { return c.F.map((f) => { const re = new Float64Array(N), im = new Float64Array(N); re.set(f); fft(re, im); return [re, im]; }); }

  // Score every way of laying b over a. shift (steps) = where b starts in a.
  function pair(a, b, N, least, near) {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let k = 0; k < BANDS; k++) { const [ar, ai] = a.S[k], [br, bi] = b.S[k]; for (let i = 0; i < N; i++) { re[i] += ar[i] * br[i] + ai[i] * bi[i]; im[i] += ai[i] * br[i] - ar[i] * bi[i]; } }
    fft(re, im, true);
    const score = (s) => { const over = Math.min(a.T, s + b.T) - Math.max(0, s); return over < least ? -1 : re[(s + N) % N] / Math.sqrt(over * BANDS); };
    let best = -1, at = 0; const lo = Math.max(-b.T + least, near ? near[0] : -Infinity), hi = Math.min(a.T - least, near ? near[1] : Infinity);
    if (lo > hi) return null;
    for (let s = lo; s <= hi; s++) { const v = score(s); if (v > best) { best = v; at = s; } }
    // The other likely places: a loop puts one at every repeat.
    const tops = [{ at, z: best }]; let next = 0;
    for (let n = 0; n < 5; n++) { let v0 = -1, a0 = 0; for (let s = lo; s <= hi; s++) { if (tops.some((t) => Math.abs(s - t.at) <= 12)) continue; const v = score(s); if (v > v0) { v0 = v; a0 = s; } } if (v0 <= 0) break; if (!n) next = v0; tops.push({ at: a0, z: v0 }); }
    return { at, best, next, tops, over: Math.min(a.T, at + b.T) - Math.max(0, at) };
  }

  // The wave itself, phase only, within 60 ms of the first answer.
  function fine(x, y, shift) {
    const s0 = shift * HOP, from = Math.max(0, s0), to = Math.min(x.length, s0 + y.length), len = Math.min(to - from, RATE * 8); if (len < RATE) return null;
    const mid = Math.floor((from + to - len) / 2), N = pow2(len * 2), ar = new Float64Array(N), ai = new Float64Array(N), br = new Float64Array(N), bi = new Float64Array(N);
    for (let i = 0; i < len; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / len); ar[i] = x[mid + i] * w; br[i] = y[mid - s0 + i] * w; }
    fft(ar, ai); fft(br, bi);
    const lo = 150 / RATE * N, hi = 3200 / RATE * N, re = new Float64Array(N), im = new Float64Array(N);
    for (let i = 0; i < N; i++) { const f = Math.min(i, N - i); if (f < lo || f > hi) continue; const r = ar[i] * br[i] + ai[i] * bi[i], m = ai[i] * br[i] - ar[i] * bi[i], g = Math.hypot(r, m) || 1; re[i] = r / g; im[i] = m / g; }
    fft(re, im, true);
    // A room smears the peak, so weigh 2 ms of it at a time.
    const M = Math.round(RATE * 0.06); let best = -1, at = 0, sum = 0; const e = (d) => { const i = (d + N) % N; return re[i] * re[i]; };
    for (let d = -M; d <= M; d++) { let v = 0; for (let k = -8; k <= 8; k++) v += e(d + k); sum += v; if (v > best) { best = v; at = d; } }
    let c = 0, w = 0; for (let k = -8; k <= 8; k++) { const v = e(at + k); c += v * (at + k); w += v; }
    return { off: (s0 + c / w) / RATE, clear: best / (sum / (2 * M + 1)) };
  }

  const RULE = { least: 300, z: 6.5, clear: 5.5, ratio: 1.7, loud: 40, rival: 0.6, agree: 0.045, clock: 5 };   // set on the practice concerts only

  function links(clips, rule) {
    const r = { ...RULE, ...rule }, C = clips.map((c) => changes(c.x)), N = pow2(2 * Math.max(...C.map((c) => c.T)));
    C.forEach((c) => { c.S = spectra(c, N); });
    const L = [];
    for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const t = clips[j].when - clips[i].when, near = Number.isFinite(t) ? [Math.round((t - r.clock) * RATE / HOP), Math.round((t + r.clock) * RATE / HOP)] : null;
      const p = pair(C[i], C[j], N, r.least, near); if (!p) continue; let off = p.at * HOP / RATE, clear = 0, rival = 0, at = p.at;
      // Try the wave at each likely place, not only the first: in a loop the
      // beats fit everywhere and the wave fits best where it really belongs.
      if (p.best >= r.z) for (const t of p.tops) { if (t.z < r.z || t.z < p.best * 0.4) continue; const f = fine(clips[i].x, clips[j].x, t.at); if (!f) continue; if (f.clear > clear) { rival = clear; clear = f.clear; at = t.at; if (f.clear > 5) off = f.off; } else rival = Math.max(rival, f.clear); }
      // Two places that fit nearly as well as each other prove nothing.
      const ok = p.best >= r.z && (clear >= r.clear ? rival < clear * r.rival : clear < 5 && p.best >= r.loud && p.best >= p.next * r.ratio);
      L.push({ i, j, off, ok, clear, rival, z: p.best, ratio: p.best / Math.max(p.next, 1e-6), over: p.over * HOP / RATE });
    }
    return L;
  }

  function line(clips, rule) {
    const r = { ...RULE, ...rule }, L = links(clips, rule), n = clips.length, none = clips.map((c) => ({ id: c.id, at: null, sure: 0 }));
    let use = L.filter((l) => l.ok).sort((a, b) => b.clear * b.ratio - a.clear * a.ratio);
    // Grow groups from the surest link down; a link that argues with what is
    // already placed is dropped.
    const g = clips.map((_, i) => i), at = new Float64Array(n), kept = [];
    for (const l of use) {
      if (g[l.i] === g[l.j]) { if (Math.abs(at[l.j] - at[l.i] - l.off) < r.agree) kept.push(l); continue; }
      const from = g[l.j], to = g[l.i], move = at[l.i] + l.off - at[l.j]; for (let k = 0; k < n; k++) if (g[k] === from) { g[k] = to; at[k] += move; } kept.push(l);
    }
    const size = {}; g.forEach((x) => { size[x] = (size[x] || 0) + 1; }); const top = Object.keys(size).sort((a, b) => size[b] - size[a])[0]; if (!(size[top] > 1)) return none;
    const inn = kept.filter((l) => String(g[l.i]) === top);
    // Every link gets a say in the final place, sharper ones a louder one.
    for (let pass = 0; pass < 60; pass++) for (let k = 0; k < n; k++) {
      let s = 0, w = 0; for (const l of inn) { if (l.i !== k && l.j !== k) continue; const e = l.i === k ? at[l.j] - l.off - at[k] : at[l.i] + l.off - at[k], q = (l.clear > 5 ? 4 : 1) / (1 + (e / 0.01) ** 2); s += q * e; w += q; } if (w) at[k] += s / w;
    }
    let min = Infinity; for (let k = 0; k < n; k++) if (String(g[k]) === top) min = Math.min(min, at[k]);
    return clips.map((c, k) => { const m = inn.filter((l) => l.i === k || l.j === k); return String(g[k]) === top ? { id: c.id, at: at[k] - min, sure: m.length } : { id: c.id, at: null, sure: 0 }; });
  }

  const api = { RATE, line, links, fft, pow2 };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlurskySync = api;
})(typeof self !== "undefined" ? self : this);
