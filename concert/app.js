// /concert/: clips in, one film out, all on this device.
(function () {
  "use strict";
  const $ = (i) => document.getElementById(i), S = window.PlurskySync, F = window.PlurskyFilm, clips = [], RATE = 48000, MOST = 40, BIG = 700e6;
  const COL = ["#2F6F86", "#7A4B8C", "#B2573F", "#3F7D55", "#8A6B2D", "#4C5FA8", "#A34468", "#2C8580"]; let film = null, busy = false, plan = null;
  const say = (t) => { $("say").textContent = t; }, nap = (ms) => new Promise((r) => setTimeout(r, ms)), once = (el, ev, ms = 8000) => new Promise((r, j) => { const t = setTimeout(() => j(new Error(ev)), ms); el.addEventListener(ev, () => { clearTimeout(t); r(); }, { once: true }); });

  // Sound: whole clip at 48 kHz for the film, 8 kHz mono for lining up.
  async function hear(file) {
    const ax = new OfflineAudioContext(2, 1, RATE), buf = await ax.decodeAudioData(await file.arrayBuffer()), ch = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
    if (ch[1]) for (let i = 0; i < ch[0].length; i++) ch[0][i] = (ch[0][i] + ch[1][i]) / 2;
    const n = Math.floor(ch[0].length / 6), x = new Float32Array(n); let a = 0, b = 0; const k = 1 - Math.exp(-2 * Math.PI * 3400 / RATE);
    for (let i = 0; i < n * 6; i++) { a += k * (ch[0][i] - a); b += k * (a - b); if (i % 6 === 5) x[(i - 5) / 6] = b; }
    return { ch: [ch[0]], x, dur: buf.duration };
  }

  // When it was filmed, from inside the video (a file's own date changes with
  // every copy). iPhones write the start of the clip, Android phones the end.
  async function shot(file) {
    for (let at = 0, k = 0; at + 16 <= file.size && k < 64; k++) {
      const h = new DataView(await file.slice(at, at + 16).arrayBuffer()), name = h.getUint32(4); let size = h.getUint32(0); if (size === 1) size = Number(h.getBigUint64(8)); if (size < 8) return null;
      if (name === 0x6d6f6f76) {   // moov
        const b = new Uint8Array(await file.slice(at, at + Math.min(size, 4e6)).arrayBuffer()), d = new DataView(b.buffer); let i = 8; while (i + 32 < b.length && d.getUint32(i + 4) !== 0x6d766864) i += Math.max(8, d.getUint32(i)); if (i + 32 >= b.length) return null;
        const v = b[i + 8], s = v === 1 ? Number(d.getBigUint64(i + 12)) : d.getUint32(i + 12), t = s - 2082844800, apple = new TextDecoder("latin1").decode(b).includes("com.apple.quicktime"); return t > 1.2e9 && t < Date.now() / 1000 + 86400 ? { t, end: !apple } : null;
      }
      at += size;
    }
    return null;
  }

  // Pictures: about one small frame a second, for light, sharpness and shake.
  async function see(c) {
    const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(c.file); c.v = v;
    try { await once(v, "loadeddata"); } catch { c.v = null; return; }
    if (!v.videoWidth) { c.v = null; return; } c.w = v.videoWidth; c.h = v.videoHeight; c.vdur = v.duration;
    const cv = document.createElement("canvas"); cv.width = 48; cv.height = 48; const g = cv.getContext("2d", { willReadFrequently: true }), at = Math.min(24, Math.max(3, Math.round(v.duration)));
    c.f = []; let was = null;
    for (let i = 0; i < at; i++) {
      v.currentTime = (i + 0.5) / at * v.duration; try { await once(v, "seeked", 3000); } catch { break; }
      g.drawImage(v, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, y = new Float32Array(2304); let l = 0, s = 0, r = 0, bl = 0; for (let p = 0; p < 2304; p++) { y[p] = 0.3 * d[p * 4] + 0.6 * d[p * 4 + 1] + 0.1 * d[p * 4 + 2]; l += y[p]; r += d[p * 4]; bl += d[p * 4 + 2]; }
      for (let p = 48; p < 2256; p++) s += Math.abs(4 * y[p] - y[p - 1] - y[p + 1] - y[p - 48] - y[p + 48]);
      let m = 0; if (was) for (let p = 0; p < 2304; p++) m += Math.abs(y[p] - was[p]); was = y; c.f.push({ l: l / 2304, s: s / 2208, m: m / 2304, r: r / 2304, b: bl / 2304 });
    }
    c.light = F.med(c.f.map((x) => x.l)); c.look = (a, b) => { const i = Math.floor(a / c.dur * c.f.length), j = Math.ceil(b / c.dur * c.f.length), w = c.f.slice(Math.max(0, i), Math.max(i + 1, j)); if (!w.length) return 0; const A = (k) => w.reduce((s, x) => s + x[k], 0) / w.length; return Math.min(1, A("s") / 40) + Math.min(1, A("l") / 60) * 0.6 - Math.min(1, A("m") / 70) * 0.4; };
  }

  function draw() {
    const on = clips.filter((c) => c.at !== null), end = Math.max(1, ...on.map((c) => c.at + c.dur)); $("lanes").textContent = "";
    clips.forEach((c, i) => { const d = document.createElement("div"), s = document.createElement("span"), b = document.createElement("b"), e = document.createElement("em"); d.className = "lane" + (c.at === null ? " no" : ""); if (c.at !== null) { const x = document.createElement("i"); x.style.left = c.at / end * 100 + "%"; x.style.width = c.dur / end * 100 + "%"; x.style.background = COL[i % COL.length]; d.append(x); } b.textContent = c.name; e.style.fontStyle = "normal"; e.textContent = c.at === null ? c.why || "No match" : ""; s.append(b, e); d.append(s); $("lanes").append(d); });
    $("cuts").hidden = !plan; if (plan) { $("cuts").textContent = ""; plan.shots.forEach((x) => { const i = document.createElement("i"); i.style.left = x.from / end * 100 + "%"; i.style.width = (x.to - x.from) / end * 100 + "%"; i.style.background = COL[clips.indexOf(plan.use[x.clip]) % COL.length]; $("cuts").append(i); }); }
  }

  async function add(files) {
    if (busy) return; busy = true; $("files").disabled = true; $("make").hidden = $("save").hidden = $("out").hidden = true; film = plan = null;
    for (const file of files) {
      if (clips.length >= MOST) { say(`That is the most one film can hold: ${MOST} clips.`); await nap(1200); break; } if (clips.some((c) => c.name === file.name && c.file.size === file.size)) continue;
      const c = { file, name: file.name, at: null, dur: 0, }; clips.push(c); say(`Listening to clip ${clips.length}…`); draw();
      if (file.size > BIG) { c.why = "Too large"; continue; }
      c.stamp = await shot(file).catch(() => null);
      try { Object.assign(c, await hear(file)); } catch { c.why = "No sound"; continue; }
      await see(c);
    }
    const ok = clips.filter((c) => c.x && c.dur >= 4); clips.forEach((c) => { if (c.x && c.dur < 4) c.why = "Under 4 seconds"; c.at = null; });
    if (ok.length > 1) {
      say("Lining them up…"); await nap(30);
      const t = ok.map((c) => c.stamp ? c.stamp.t - (c.stamp.end ? c.dur : 0) : NaN), timed = t.every(Number.isFinite) && Math.max(...t) - Math.min(...t) < 2 * 3600;
      let r = S.line(ok.map((c, i) => ({ id: i, x: c.x, when: timed ? t[i] : undefined }))); const put = (q) => q.filter((x) => x.at !== null).length;
      if (timed && put(r) < ok.length) { const q = S.line(ok.map((c, i) => ({ id: i, x: c.x }))); if (put(q) > put(r)) r = q; }
      r.forEach((x) => { ok[x.id].at = x.at; });
    }
    const on = clips.filter((c) => c.at !== null), seen = on.filter((c) => c.v); draw(); busy = false; $("files").disabled = false; $("pt").textContent = "Add more clips"; $("pick").classList.toggle("primary", !(on.length > 1 && seen.length)); $("make").hidden = !(on.length > 1 && seen.length);
    say(on.length > 1 ? `${on.length} of ${clips.length} clips are from the same moment.` + (seen.length ? "" : " None of them has a picture.") : clips.length > 1 ? "These clips don't share any sound. Clips need to overlap by about 4 seconds." : "Add at least one more clip of the same set.");
    window.__concert = { clips: clips.map((c) => ({ name: c.name, at: c.at, dur: c.dur })) };
  }

  function mime() { return ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)); }

  // The time of the frame really on screen; a player's own clock runs ahead of it.
  const seen = new WeakMap(), watch = (v) => { if (!v.requestVideoFrameCallback || seen.has(v)) return; seen.set(v, null); const f = (now, m) => { seen.set(v, { t: m.mediaTime, at: m.expectedDisplayTime || now }); v.requestVideoFrameCallback(f); }; v.requestVideoFrameCallback(f); };
  const shown = (v) => { const f = seen.get(v), n = performance.now(); return f && !v.paused && n - f.at < 200 ? f.t + Math.max(0, n - f.at) / 1000 * v.playbackRate - 0.008 : v.currentTime - 0.03; }, LEAD = 0.09;   // from this canvas into the file, about three frames

  async function make() {
    const type = mime(), cv = $("cv"); if (!type || !cv.captureStream) return say("This browser can't save video. Try Chrome or Safari.");
    if (busy) return; busy = true; $("make").disabled = $("files").disabled = true; const ax = new AudioContext({ sampleRate: RATE }); ax.resume();
    try {
      const on = clips.filter((c) => c.at !== null), use = on.filter((c) => c.v), [from, to0] = F.stretch(use), to = Math.min(to0, from + 180), len = to - from; say("Building the sound…"); await nap(30);
      const pcm = F.mix(on, RATE, from, to), beat = F.beats(pcm[0], RATE), shots = F.edit(use, beat, from, to); plan = { use, shots }; draw();
      const wide = use.filter((c) => c.w > c.h).length > use.length / 2, light = F.med(use.map((c) => c.light)); cv.width = wide ? 1280 : 720; cv.height = wide ? 720 : 1280; cv.hidden = false; const g = cv.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, cv.width, cv.height);
      const buf = ax.createBuffer(2, pcm[0].length, RATE); buf.copyToChannel(pcm[0], 0); buf.copyToChannel(pcm[1], 1); const src = ax.createBufferSource(), ds = ax.createMediaStreamDestination(); src.buffer = buf; src.connect(ds);
      // Every view is got ready before its cut: found, then set running a moment early.
      use.forEach((c) => watch(c.v)); const cue = (s, t) => { const v = use[s.clip].v; v.currentTime = Math.max(0, t - use[s.clip].at); return v; }; cue(shots[0], shots[0].from); await once(use[shots[0].clip].v, "seeked", 4000).catch(() => {}); await use[shots[0].clip].v.play().catch(() => {});
      const st = cv.captureStream(30); ds.stream.getAudioTracks().forEach((x) => st.addTrack(x)); const parts = [], rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 8e6 }); rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); }; const done = new Promise((r) => { rec.onstop = r; });
      rec.start(500); const t0 = ax.currentTime + 0.08; src.start(t0); let n = 0, ready = -1, rolling = 0;
      await new Promise((r) => { const tick = () => {
        const t = from + Math.max(0, ax.currentTime - t0); if (t >= to) return r();
        while (n < shots.length - 1 && t >= shots[n].to) { const old = use[shots[n].clip].v; n++; if (use[shots[n].clip].v !== old) old.pause(); }
        const s = shots[n], next = shots[n + 1], v = use[s.clip].v;
        if (next && next.clip !== s.clip) { if (ready < n + 1 && next.from - t < 1.6) { cue(next, next.from - 0.5); ready = n + 1; } if (rolling < n + 1 && next.from - t < 0.5) { use[next.clip].v.play().catch(() => {}); rolling = n + 1; } }
        for (const q of [s, next]) { if (!q || (q === next && rolling < n + 1)) continue; const w = use[q.clip].v, want = t - use[q.clip].at + LEAD; if (w.paused && want < w.duration - 0.05) w.play().catch(() => {}); const e = shown(w) - want; if (Math.abs(e) > 0.3 && !w.seeking) { w.currentTime = want + 0.06; w.playbackRate = 1; } else w.playbackRate = Math.max(0.8, Math.min(1.25, 1 - e * 2.5)); }
        const c = use[s.clip], k = Math.max(cv.width / c.w, cv.height / c.h), lift = Math.max(0.8, Math.min(1.5, (light + 12) / (c.light + 12))); g.filter = Math.abs(lift - 1) > 0.05 ? `brightness(${lift.toFixed(2)})` : "none";
        if (v.readyState >= 2) g.drawImage(v, (cv.width - c.w * k) / 2, (cv.height - c.h * k) / 2, c.w * k, c.h * k); g.filter = "none";
        const end = Math.min(1, (t - from) / 0.4, (to - t) / 0.8); if (end < 1) { g.fillStyle = `rgba(0,0,0,${1 - end})`; g.fillRect(0, 0, cv.width, cv.height); }
        say(`Filming, ${Math.max(1, Math.round(to - t))} seconds left. Keep this page open.`); requestAnimationFrame(tick);
      }; tick(); });
      rec.stop(); await done; use.forEach((c) => c.v.pause()); film = new Blob(parts, { type: type.split(";")[0] }); if (film.size < 30000) throw new Error("empty");
      cv.hidden = true; $("out").src = URL.createObjectURL(film); $("out").onloadeddata = () => { $("out").currentTime = Math.min(2, len / 2); }; $("out").hidden = false; $("save").hidden = false; $("make").hidden = true; say(`${Math.round(len)} seconds, ${new Set(shots.map((s) => s.clip)).size} views, ${shots.length} shots.`);
      window.__concert.film = { from, to, bpm: beat.bpm, shots: shots.map((s) => ({ clip: use[s.clip].name, from: s.from, to: s.to })) };
    } catch (e) { cv.hidden = true; say("The film didn't finish. Try again, or with fewer clips."); console.error(e); }
    finally { busy = false; $("make").disabled = $("files").disabled = false; ax.close(); }
  }

  $("files").onchange = (e) => { const f = [...e.target.files]; e.target.value = ""; if (f.length) add(f); }; $("make").onclick = make;
  $("save").onclick = async () => { const f = new File([film], "concert." + (/mp4/.test(film.type) ? "mp4" : "webm"), { type: film.type }); if (navigator.canShare?.({ files: [f] })) { try { return await navigator.share({ files: [f] }); } catch (e) { if (e.name === "AbortError") return; } } const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); };
})();
