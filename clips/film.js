// Placed clips (clips/sync.js) → one film: cuts on the beat, picks the best
// view at each moment, evens the colour, and rebuilds one soundtrack from every
// phone. Runs on the phone or laptop that holds the clips.
(function (root) {
  "use strict";
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), med = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

  // How good each clip's sound is: clipping and thin sound cost it.
  function soundScore(x, rate) {
    let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i])); if (peak < 1e-4) return 0;
    let hot = 0, e = 0, lo = 0, hi = 0, l = 0, h = 0; const al = 1 - Math.exp(-2 * Math.PI * 180 / rate), ah = 1 - Math.exp(-2 * Math.PI * 3000 / rate);
    for (let i = 0; i < x.length; i++) { const v = x[i] / peak; if (Math.abs(v) > 0.97) hot++; e += v * v; l += al * (v - l); h += ah * (v - h); lo += l * l; hi += (v - h) * (v - h); }
    const clip = clamp(hot / x.length * 60, 0, 1), bass = clamp(lo / e * 5, 0, 1), air = clamp(hi / e * 12, 0, 1);
    return clamp((1 - 0.75 * clip) * (0.35 + 0.4 * bass + 0.25 * air), 0.05, 1);
  }

  // One track from all of them. clips: [{ at, ch: [Float32Array…] }] at one rate.
  // Each short slice of sound is split by pitch. How loud a pitch is comes from
  // what the phones agree on, so a shout beside one of them drops out; its shape
  // in time comes from the best phone there. Tone is evened out between phones.
  const OPT = { low: 0.5, tone: 0.75, gate: 1 };
  function mix(clips, rate, from, to, opt) {
    const o = { ...OPT, ...opt }, F = (root.PlurskySync || (typeof require !== "undefined" && require("./sync.js"))), W = F.pow2(rate * 0.045), H = W >> 2, K = W / 2 + 1, n = Math.round((to - from) * rate), B = 30, bandOf = new Uint8Array(K), win = new Float64Array(W);
    for (let i = 0; i < W; i++) win[i] = Math.sqrt(0.5 - 0.5 * Math.cos(2 * Math.PI * i / W)); for (let k = 0; k < K; k++) bandOf[k] = clamp(Math.floor(B * Math.log2(1 + k * rate / W / 60) / Math.log2(1 + rate / 2 / 60)), 0, B - 1);
    const C = clips.map((c) => ({ s: Math.round((c.at - from) * rate), m: c.ch[0], q: soundScore(c.ch[0], rate), tone: new Float64Array(B) }));
    const slice = (c, t, re, im) => { const a = t * H - c.s; if (a < 0 || a + W > c.m.length) return false; for (let i = 0; i < W; i++) { re[i] = c.m[a + i] * win[i]; im[i] = 0; } F.fft(re, im); return true; };
    // Each phone's own tone, from a slice every tenth of a second or so.
    const T = Math.max(1, Math.floor((n - W) / H) + 1), re0 = new Float64Array(W), im0 = new Float64Array(W);
    for (const c of C) { const e = new Float64Array(B), z = new Float64Array(B); let any = 0; for (let t = 0; t < T; t += 8) if (slice(c, t, re0, im0)) { any++; for (let k = 1; k < K; k++) { e[bandOf[k]] += re0[k] * re0[k] + im0[k] * im0[k]; z[bandOf[k]]++; } } c.any = any; for (let b = 0; b < B; b++) c.tone[b] = z[b] ? 0.5 * Math.log(e[b] / z[b] + 1e-12) : NaN; const v = [...c.tone].filter(Number.isFinite), m = v.reduce((x, y) => x + y, 0) / (v.length || 1); c.level = m; for (let b = 0; b < B; b++) c.tone[b] -= m; }
    const live = C.filter((c) => c.any), goal = new Float64Array(B), near = med(live.map((c) => c.level)); for (let b = 0; b < B; b++) { const v = live.map((c) => c.tone[b]).filter(Number.isFinite).sort((x, y) => x - y); goal[b] = v.length ? v[Math.min(v.length - 1, Math.round((v.length - 1) * o.tone))] : 0; }
    for (const c of live) c.eq = Float64Array.from(c.tone, (v, b) => Number.isFinite(v) ? clamp(goal[b] - v, -2.5, 2.5) - c.level + near : 0);
    const out = new Float32Array(n), sum = new Float32Array(n), R = live.map(() => [new Float64Array(W), new Float64Array(W)]), yr = new Float64Array(W), yi = new Float64Array(W); let lead = -1;
    for (let t = 0; t < T; t++) {
      const on = []; live.forEach((c, i) => { if (slice(c, t, R[i][0], R[i][1])) { const a = t * H - c.s, edge = Math.min(1, Math.min(a + W / 2, c.m.length - a - W / 2) / (rate * 0.5)); on.push([i, c.q * edge]); } }); if (!on.length) { lead = -1; continue; }
      // Stay with one leading phone; change only for a clearly better one.
      let top = on[0]; for (const x of on) if (x[1] > top[1]) top = x; const held = on.find((x) => x[0] === lead); lead = held && held[1] > top[1] * 0.75 ? lead : top[0]; const [lr, li] = R[lead];
      for (let k = 0; k < K; k++) {
        const b = bandOf[k], v = []; for (const [i, q] of on) v.push([0.5 * Math.log(R[i][0][k] ** 2 + R[i][1][k] ** 2 + 1e-14) + live[i].eq[b], q * q]);
        let m; if (v.length === 1) m = v[0][0]; else { v.sort((x, y) => x[0] - y[0]); const all = v.reduce((x, y) => x + y[1], 0); let c = 0; m = 0; let wt = 0; for (const [x, w] of v) { const p = (c + w / 2) / all; c += w; const g = w * Math.exp(-(((p - o.low) / 0.28) ** 2)); m += g * x; wt += g; } m /= wt || 1; }
        const h = Math.hypot(lr[k], li[k]) || 1e-9, g = Math.exp(m) / h; yr[k] = lr[k] * g; yi[k] = li[k] * g; if (k && k < K - 1) { yr[W - k] = yr[k]; yi[W - k] = -yi[k]; }
      }
      F.fft(yr, yi, true); for (let i = 0; i < W; i++) { out[t * H + i] += yr[i] * win[i]; sum[t * H + i] += win[i] * win[i]; }
    }
    let e = 0, c = 0; for (let i = 0; i < n; i++) { if (sum[i] > 0.05) out[i] /= sum[i]; e += out[i] * out[i]; c++; } const g = 0.16 / Math.sqrt(e / c + 1e-12); for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g) * 0.95;
    return [out, out];
  }

  // The beat: how often loudness jumps repeat, then where they fall.
  function beats(x, rate) {
    const hop = Math.round(rate / 100), T = Math.floor(x.length / hop), e = new Float32Array(T); for (let t = 0; t < T; t++) { let s = 1e-7; for (let i = 0; i < hop; i++) s += x[t * hop + i] ** 2; e[t] = Math.log(s); }
    const d = new Float32Array(T); for (let t = 2; t < T; t++) d[t] = Math.max(0, e[t] - e[t - 2]);
    let best = 0, lag = 50; for (let g = 32; g <= 80; g++) { let s = 0; for (let t = g * 2; t < T; t++) s += d[t] * (d[t - g] + 0.5 * d[t - 2 * g]); s *= Math.exp(-0.5 * (Math.log2(g / 48) / 0.6) ** 2); if (s > best) { best = s; lag = g; } }
    let ph = 0, top = -1; for (let p = 0; p < lag; p++) { let s = 0; for (let t = p; t < T; t += lag) s += d[t]; if (s > top) { top = s; ph = p; } }
    const out = []; let t = ph; while (t < T) { let b = t, v = -1; for (let k = -4; k <= 4; k++) if (t + k >= 0 && t + k < T && d[t + k] - Math.abs(k) * 0.02 > v) { v = d[t + k] - Math.abs(k) * 0.02; b = t + k; } out.push(b / 100); t = b + lag; }
    return { bpm: 6000 / lag, at: out };
  }

  // Which clip is on screen when. looks[i](t) → 0..1 for clip i at its own time t.
  function edit(clips, beat, from, to) {
    const cuts = [from], per = Math.max(2, Math.round(2.6 / (60 / beat.bpm)));
    for (let k = 0; k < beat.at.length; k += per) { const t = beat.at[k] + from; if (t - cuts[cuts.length - 1] > 1.4 && to - t > 1.4) cuts.push(t); } cuts.push(to);
    const shots = [], used = clips.map(() => 0); let last = -1;
    for (let k = 0; k + 1 < cuts.length; k++) {
      const a = cuts[k], b = cuts[k + 1]; let best = -1, top = -Infinity;
      clips.forEach((c, i) => { if (a < c.at - 0.02 || b > c.at + c.dur + 0.02) return; const v = c.look(a - c.at, b - c.at) - 0.22 * used[i] / (k + 1) * clips.length - (i === last ? 0.5 : 0); if (v > top) { top = v; best = i; } });
      if (best < 0) clips.forEach((c, i) => { const o = Math.min(b, c.at + c.dur) - Math.max(a, c.at); if (o > 0.1 && o > top) { top = o; best = i; } });
      if (best < 0) continue; used[best]++;
      const s = shots[shots.length - 1]; if (s && s.clip === best && Math.abs(s.to - a) < 0.01) s.to = b; else shots.push({ clip: best, from: a, to: b }); last = best;
    }
    return shots;
  }

  // The longest stretch with no gap in it.
  function stretch(clips) {
    const s = clips.map((c) => [c.at, c.at + c.dur]).sort((a, b) => a[0] - b[0]); let best = [0, 0], cur = null;
    for (const [a, b] of s) { if (cur && a <= cur[1]) cur[1] = Math.max(cur[1], b); else cur = [a, b]; if (cur[1] - cur[0] > best[1] - best[0]) best = [...cur]; } return best;
  }

  const api = { soundScore, mix, beats, edit, stretch, med };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PlurskyFilm = api;
})(typeof self !== "undefined" ? self : this);
