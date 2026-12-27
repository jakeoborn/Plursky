var SHARE_MARK_PX_PER_1080 = 30;
function _shareMarkPx(W, px) {
  var floor = Math.ceil(SHARE_MARK_PX_PER_1080 * Math.min(W, 1080) / 1080);
  return Math.max(floor, px || 0);
}
function _drawShareMark(ctx, text, x, y, {
  W,
  px,
  align = "left",
  ink = "rgba(247,237,224,0.92)",
  shadow = false
} = {}) {
  ctx.save();
  ctx.font = `700 ${_shareMarkPx(W, px)}px 'Geist Mono', monospace`;
  ctx.fillStyle = ink;
  ctx.textAlign = align;
  if (shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.65)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}
async function _renderRecapShareCard(recap) {
  var W = 1080,
    H = 1920;
  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext("2d");
  var CFG = window.FESTIVAL_CONFIG || {};
  try {
    await document.fonts.load("700 italic 96px 'Instrument Serif'");
    await document.fonts.load("700 24px 'Geist Mono'");
    await document.fonts.load("500 64px Geist");
  } catch {}
  var grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#1a120d");
  grad.addColorStop(0.55, "#7b3d9a");
  grad.addColorStop(1, "#e85d2e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(247,237,224,0.4)";
  var s = 0xdeadbeef;
  for (var i = 0; i < 60; i++) {
    s = Math.imul(s ^ s >>> 17, 0x45d9f3b);
    var rng = () => ((s = Math.imul(s, 0x119de1f3)) >>> 0) / 0x100000000;
    var x = rng() * W,
      y = rng() * H * 0.5;
    var r = 1 + rng() * 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(247,237,224,0.65)";
  ctx.font = "700 26px 'Geist Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(`PLURSKY · ${(CFG.shortName || CFG.name || "").toUpperCase()} · ${CFG.year || ""}`, 72, 130);
  ctx.fillStyle = "#f7ede0";
  ctx.textAlign = "left";
  ctx.font = "400 130px 'Instrument Serif', serif";
  ctx.fillText("That was", 72, 290);
  ctx.font = "italic 400 130px 'Instrument Serif', serif";
  ctx.fillStyle = "#f59a36";
  ctx.fillText("your weekend.", 72, 440);
  var cells = [{
    big: String(recap.setsCount),
    small: "SETS CAUGHT"
  }, recap.totalMin > 0 ? {
    big: _fmtHrsMin(recap.totalMin),
    small: "ON DANCEFLOORS"
  } : {
    big: String(recap.nights),
    small: recap.nights === 1 ? "NIGHT" : "NIGHTS"
  }, recap.stagesVisitedCount ? {
    big: String(recap.stagesVisitedCount),
    small: `OF ${(window.STAGES || []).length} STAGES`
  } : {
    big: String(recap.momentsCount || 0),
    small: recap.momentsCount === 1 ? "MEMORY" : "MEMORIES"
  }, {
    big: String(recap.headlinersCaught),
    small: "HEADLINERS"
  }];
  var gridTop = 600,
    cellH = 240,
    cellW = W / 2;
  cells.forEach((c, i) => {
    var col = i % 2,
      row = Math.floor(i / 2);
    var x = col * cellW + 72;
    var y = gridTop + row * cellH;
    ctx.fillStyle = "#f7ede0";
    ctx.font = "400 130px 'Instrument Serif', serif";
    ctx.fillText(c.big, x, y + 130);
    ctx.fillStyle = "rgba(247,237,224,0.65)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText(c.small, x, y + 175);
  });
  if (recap.topStage) {
    var by = gridTop + cellH * 2 + 60;
    ctx.fillStyle = recap.topStage.color;
    ctx.fillRect(72, by, W - 144, 6);
    ctx.fillStyle = "rgba(247,237,224,0.7)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText("YOU LIVED AT", 72, by + 60);
    ctx.fillStyle = "#f7ede0";
    ctx.font = "italic 400 80px 'Instrument Serif', serif";
    ctx.fillText(recap.topStage.name, 72, by + 150);
  }
  if (recap.headlinerNames?.length) {
    var hy = H - 380;
    ctx.fillStyle = "rgba(247,237,224,0.7)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText(`HEADLINERS CAUGHT · ${recap.headlinersCaught}`, 72, hy);
    ctx.font = "700 28px 'Geist Mono', monospace";
    ctx.fillStyle = "#f7ede0";
    var lineY = hy + 60;
    var lineW = 0;
    recap.headlinerNames.slice(0, 8).forEach(name => {
      var text = "★ " + name.toUpperCase();
      var w = ctx.measureText(text).width + 40;
      if (lineW + w > W - 144) {
        lineY += 60;
        lineW = 0;
      }
      ctx.fillText(text, 72 + lineW, lineY);
      lineW += w + 24;
    });
  }
  _drawShareMark(ctx, "PLURSKY.COM", 72, H - 90, {
    W
  });
  ctx.fillStyle = "rgba(247,237,224,0.55)";
  ctx.font = "700 26px 'Geist Mono', monospace";
  ctx.textAlign = "right";
  ctx.fillText("UNDER THE ELECTRIC SKY", W - 72, H - 90);
  return canvas;
}
async function _shareRecapCard(recap) {
  var canvas;
  try {
    canvas = await _renderRecapShareCard(recap);
  } catch (e) {
    console.error("[plursky-recap] render failed:", e);
    return false;
  }
  return _shareCanvasAsImage(canvas, {
    filename: `plursky-recap-${window.FESTIVAL_CONFIG?.id || "festival"}.png`,
    title: `My ${window.FESTIVAL_CONFIG?.shortName || "festival"}`
  });
}
async function _shareCanvasAsImage(canvas, {
  filename,
  title
}) {
  var r = await _shareCanvasResult(canvas, {
    filename,
    title
  });
  return !!r.ok && r.mode !== "abort";
}
async function _shareCanvasResult(canvas, opts) {
  var blob = await new Promise(r => canvas.toBlob(r, "image/png"));
  if (!blob) return {
    ok: false,
    reason: "encode_fail"
  };
  return _shareBlobAsImage(blob, opts);
}
async function _shareBlobAsImage(blob, {
  filename,
  title,
  deadline = null
}) {
  window.plurskyHaptic?.("LIGHT");
  var file = new File([blob], filename, {
    type: "image/png"
  });
  var capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    var reader = null,
      timer = null;
    var read = new Promise((resolve, reject) => {
      reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error || new Error("read failed"));
      reader.onabort = () => reject(new Error("read aborted"));
      reader.readAsDataURL(blob);
    });
    var TIMED_OUT = {};
    var capped = deadline == null ? read : Promise.race([read, new Promise(res => {
      timer = setTimeout(() => res(TIMED_OUT), Math.max(0, deadline - Date.now()));
    })]);
    var dataUrl;
    try {
      dataUrl = await capped;
    } catch (e) {
      dataUrl = null;
      if (e?.message) console.warn("[plursky-share]", e.message);
    } finally {
      clearTimeout(timer);
    }
    if (dataUrl === TIMED_OUT) {
      read.catch(() => {});
      try {
        reader.abort();
      } catch {}
      return {
        ok: false,
        reason: "timeout"
      };
    }
    if (dataUrl) try {
      await capShare.share({
        title,
        files: [dataUrl]
      });
      return {
        ok: true,
        mode: "native"
      };
    } catch (e) {
      if (/cancel|abort/i.test(e?.message || "")) return {
        ok: true,
        mode: "abort"
      };
      if (e?.message) console.warn("[plursky-share]", e.message);
    }
  }
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title
      });
      return {
        ok: true,
        mode: "share"
      };
    } catch (e) {
      if (e?.name === "AbortError") return {
        ok: true,
        mode: "abort"
      };
    }
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return {
    ok: true,
    mode: "download"
  };
}
var HERO_CARD_W = 1080,
  HERO_CARD_H = 1350;
var _HERO_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", system-ui, sans-serif';
async function _heroCardSource(artist) {
  try {
    var all = _activeMoments(_readMoments());
    var ms = [];
    Object.values(all || {}).forEach(arr => {
      if (Array.isArray(arr)) ms.push(...arr);
    });
    var score = typeof _heroScore === "function" ? _heroScore : () => 0;
    var mine = ms.filter(m => m && m.artistId === artist.id && m.photoId).sort((a, b) => (a.kind === "video") - (b.kind === "video") || score(b) - score(a));
    for (var m of mine.slice(0, 3)) {
      var blob = await _getPhoto(m.photoId).catch(() => null);
      if (!blob) continue;
      if (m.kind === "video") {
        var r = await _shareMomentSource(m);
        if (r.source) return {
          src: r.source,
          revoke: r.revoke || null
        };
        continue;
      }
      try {
        var {
          img,
          revoke
        } = await _imgFromBlob(blob);
        return {
          src: img,
          revoke
        };
      } catch {}
    }
  } catch {}
  try {
    var url = getShareableArtistImage(artist.name || "")?.url;
    if (url) {
      var _img = await new Promise((res, rej) => {
        var im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = url;
      });
      return {
        src: _img,
        revoke: null
      };
    }
  } catch {}
  return null;
}
function _heroWrap(ctx, text, maxW) {
  var lines = [];
  var line = "";
  for (var w of String(text || "").split(/\s+/).filter(Boolean)) {
    var next = line ? line + " " + w : w;
    if (!line || ctx.measureText(next).width <= maxW) line = next;else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines.flatMap(l => {
    if (ctx.measureText(l).width <= maxW) return [l];
    var out = [];
    var cur = "";
    for (var ch of l) {
      if (cur && ctx.measureText(cur + ch).width > maxW) {
        out.push(cur);
        cur = ch;
      } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  });
}
function _drawHeroCard(artist, source, face = null) {
  var W = HERO_CARD_W,
    H = HERO_CARD_H,
    PAD = 72;
  var CFG = window.FESTIVAL_CONFIG || {};
  var stage = (window.STAGES || []).find(s => s.id === artist.stage);
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  ctx.fillStyle = "#141414";
  ctx.fillRect(0, 0, W, H);
  if (source) {
    _drawCover(ctx, source, 0, 0, W, H, face);
    var g = ctx.createLinearGradient(0, H * 0.4, 0, H);
    g.addColorStop(0, "rgba(8,8,8,0)");
    g.addColorStop(1, "rgba(8,8,8,0.88)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "right";
  ctx.font = `600 34px ${_HERO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillText("Plursky", W - PAD, PAD + 26);
  ctx.textAlign = "left";
  var maxW = W - PAD * 2;
  var meta = [CFG.dayDates?.[artist.day]?.name, stage?.name, typeof setTimeLabel === "function" ? setTimeLabel(artist) : typeof fmt12 === "function" ? fmt12(artist.start) : artist.start].filter(Boolean).join(" · ");
  ctx.font = `500 44px ${_HERO_FONT}`;
  var metaLines = _heroWrap(ctx, meta, maxW);
  ctx.font = `700 92px ${_HERO_FONT}`;
  var nameLines = _heroWrap(ctx, artist.name, maxW);
  var y = H - PAD;
  ctx.font = `500 44px ${_HERO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  for (var k = metaLines.length - 1; k >= 0; k--) {
    ctx.fillText(metaLines[k], PAD, y);
    y -= 56;
  }
  y -= 12;
  ctx.font = `700 92px ${_HERO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.96)";
  for (var _k = nameLines.length - 1; _k >= 0; _k--) {
    ctx.fillText(nameLines[_k], PAD, y);
    y -= 102;
  }
  y -= 4;
  ctx.font = `600 34px ${_HERO_FONT}`;
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillText(`${CFG.shortName || CFG.name || ""}${CFG.year ? " · " + CFG.year : ""}`.toUpperCase(), PAD, y);
  return c;
}
async function _renderHeroPreview(artist) {
  var own = await _heroCardSource(artist);
  if (own) {
    var c = _drawHeroCard(artist, own.src);
    try {
      own.revoke?.();
    } catch {}
    return c;
  }
  var rec = typeof getPermanentArtistImage === "function" ? getPermanentArtistImage(artist.name || "") : null;
  if (rec && rec.url) {
    try {
      var img = await new Promise((res, rej) => {
        var im = new Image();
        im.crossOrigin = "anonymous";
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = rec.url;
      });
      var _c = _drawHeroCard(artist, img, rec.face);
      _c.getContext("2d").getImageData(0, 0, 1, 1);
      return _c;
    } catch {}
  }
  return _drawHeroCard(artist, null);
}
async function _renderHeroCard(artist) {
  var source = await _heroCardSource(artist);
  var canvas = _drawHeroCard(artist, source && source.src);
  if (source) {
    try {
      canvas.getContext("2d").getImageData(0, 0, 1, 1);
    } catch {
      canvas = _drawHeroCard(artist, null);
    }
    try {
      source.revoke?.();
    } catch {}
  }
  return canvas;
}
async function _saveCanvasImage(canvas, {
  filename,
  title
}) {
  if (window.Capacitor?.isNativePlatform?.()) return _shareCanvasAsImage(canvas, {
    filename,
    title
  });
  var blob = await new Promise(r => canvas.toBlob(r, "image/png"));
  if (!blob) return false;
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function _renderFestivalYearCard(yd) {
  var W = 1080,
    H = 1920;
  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext("2d");
  try {
    await document.fonts.load("700 italic 96px 'Instrument Serif'");
    await document.fonts.load("700 24px 'Geist Mono'");
    await document.fonts.load("500 64px Geist");
  } catch {}
  var grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, "#0a0618");
  grad.addColorStop(0.55, "#6D28D9");
  grad.addColorStop(1, "#e85d2e");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(247,237,224,0.4)";
  var s = 0xdeadbeef;
  for (var i = 0; i < 60; i++) {
    s = Math.imul(s ^ s >>> 17, 0x45d9f3b);
    var rng = () => ((s = Math.imul(s, 0x119de1f3)) >>> 0) / 0x100000000;
    var x = rng() * W,
      y = rng() * H * 0.5;
    var r = 1 + rng() * 2.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(247,237,224,0.65)";
  ctx.font = "700 26px 'Geist Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(`PLURSKY · YOUR FESTIVAL YEAR`, 72, 130);
  ctx.fillStyle = "#f7ede0";
  ctx.font = "400 130px 'Instrument Serif', serif";
  ctx.fillText("That was", 72, 290);
  ctx.font = "italic 400 130px 'Instrument Serif', serif";
  ctx.fillStyle = "#f59a36";
  ctx.fillText(`your ${yd.year}.`, 72, 440);
  var fmtHrs = typeof _fmtHrsMin === "function" ? _fmtHrsMin : m => `${Math.round((m || 0) / 60)}h`;
  var cells = [{
    big: String(yd.totalFestivals),
    small: yd.totalFestivals === 1 ? "FESTIVAL" : "FESTIVALS"
  }, {
    big: String(yd.totalSets),
    small: "SETS CAUGHT"
  }, {
    big: String(yd.totalMoments),
    small: "MEMORIES"
  }, {
    big: fmtHrs(yd.totalMin),
    small: "ON DANCEFLOORS"
  }];
  var gridTop = 560,
    cellH = 230,
    cellW = W / 2;
  cells.forEach((c, i) => {
    var col = i % 2,
      row = Math.floor(i / 2);
    var x = col * cellW + 72;
    var y = gridTop + row * cellH;
    ctx.fillStyle = "#f7ede0";
    ctx.font = "400 130px 'Instrument Serif', serif";
    ctx.fillText(c.big, x, y + 130);
    ctx.fillStyle = "rgba(247,237,224,0.65)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText(c.small, x, y + 175);
  });
  var fy = gridTop + cellH * 2 + 70;
  ctx.fillStyle = "rgba(247,237,224,0.7)";
  ctx.font = "700 22px 'Geist Mono', monospace";
  ctx.fillText("WHERE THE YEAR TOOK YOU", 72, fy);
  fy += 28;
  var rows = (yd.festivals || []).slice(0, 4);
  rows.forEach(f => {
    ctx.fillStyle = "#f59a36";
    ctx.fillRect(72, fy + 14, 44, 5);
    ctx.fillStyle = "#f7ede0";
    ctx.font = "italic 400 62px 'Instrument Serif', serif";
    ctx.fillText(f.name || f.id, 140, fy + 62);
    ctx.fillStyle = "rgba(247,237,224,0.6)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText(`${f.sets} SETS · ${f.moments} MEMORIES`, 140, fy + 100);
    fy += 130;
  });
  if ((yd.festivals || []).length > 4) {
    ctx.fillStyle = "rgba(247,237,224,0.6)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText(`+ ${yd.festivals.length - 4} MORE`, 140, fy + 30);
    fy += 60;
  }
  if (yd.topArtists?.length) {
    var hy = Math.max(fy + 60, H - 420);
    ctx.fillStyle = "rgba(247,237,224,0.7)";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.fillText("YOUR ARTISTS OF THE YEAR", 72, hy);
    ctx.font = "700 28px 'Geist Mono', monospace";
    ctx.fillStyle = "#f7ede0";
    var lineY = hy + 60;
    var lineW = 0;
    yd.topArtists.slice(0, 6).forEach(a => {
      if (lineY > H - 150) return;
      var text = "★ " + a.name.toUpperCase() + (a.count > 1 ? ` ×${a.count}` : "");
      var w = ctx.measureText(text).width + 40;
      if (lineW + w > W - 144) {
        lineY += 60;
        lineW = 0;
        if (lineY > H - 150) return;
      }
      ctx.fillText(text, 72 + lineW, lineY);
      lineW += w + 24;
    });
  }
  _drawShareMark(ctx, "PLURSKY.COM", 72, H - 90, {
    W
  });
  ctx.fillStyle = "rgba(247,237,224,0.55)";
  ctx.font = "700 26px 'Geist Mono', monospace";
  ctx.textAlign = "right";
  ctx.fillText(`FESTIVAL YEAR · ${yd.year}`, W - 72, H - 90);
  return canvas;
}
async function _shareFestivalYearCard(yd) {
  var canvas;
  try {
    canvas = await _renderFestivalYearCard(yd);
  } catch (e) {
    console.error("[plursky-year] render failed:", e);
    return false;
  }
  return _shareCanvasAsImage(canvas, {
    filename: `plursky-festival-year-${yd?.year || "recap"}.png`,
    title: `My ${yd?.year || ""} festival year`.trim()
  });
}
async function _resolveMomentSong(m) {
  if (m?.confirmedSong && m?.confirmedTitle) return {
    title: m.confirmedTitle,
    confidence: "exact"
  };
  if (m?.songCapture?.song) return {
    title: m.songCapture.song,
    confidence: m.songCapture.source === "shazam" || m.songCapture.source === "live-shazam" ? "exact" : "estimated"
  };
  var fest = typeof _momentFestival === "function" ? _momentFestival(m) : {
    fid: null,
    artists: window.ARTISTS || []
  };
  var artist = m?.artistId ? fest.artists.find(a => a.id === m.artistId) : null;
  if (!artist || !m?.takenAt) return null;
  if (typeof _getTracklistForArtist !== "function" || typeof _matchSongAtTime !== "function") return null;
  try {
    var data = await _getTracklistForArtist(artist.name, fest.fid);
    if (!data) return null;
    var r = _matchSongAtTime(artist, data, m.takenAt, fest.fid);
    if (r?.song) return {
      title: r.song,
      confidence: r.confidence || "estimated"
    };
  } catch {}
  return null;
}
var _VIDEO_TEMPLATES = {
  highlight: {
    transition: "zoom",
    holdSec: 1.2,
    transitionSec: 0.3,
    fontStyle: "bold",
    order: "energy"
  },
  diary: {
    transition: "crossfade",
    holdSec: 3.0,
    transitionSec: 0.8,
    fontStyle: "serif",
    order: "chronological"
  },
  ditl: {
    transition: "slide",
    holdSec: 2.0,
    transitionSec: 0.5,
    fontStyle: "mono",
    order: "chronological"
  }
};
async function _detectBeats(audioUrl) {
  var actx;
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    var res = await fetch(audioUrl);
    var buf = await res.arrayBuffer();
    var audio = await actx.decodeAudioData(buf);
    var data = audio.getChannelData(0);
    var sr = audio.sampleRate;
    var windowSize = Math.floor(sr * 0.05);
    var energies = [];
    for (var i = 0; i < data.length - windowSize; i += windowSize) {
      var sum = 0;
      for (var j = 0; j < windowSize; j++) sum += data[i + j] * data[i + j];
      energies.push({
        time: i / sr,
        energy: sum / windowSize
      });
    }
    var avgEnergy = energies.reduce((s, e) => s + e.energy, 0) / energies.length;
    var threshold = avgEnergy * 1.8;
    var beats = [];
    var lastBeat = -0.3;
    for (var e of energies) {
      if (e.energy > threshold && e.time - lastBeat > 0.25) {
        beats.push(e.time);
        lastBeat = e.time;
      }
    }
    return beats;
  } catch {
    return [];
  } finally {
    try {
      actx?.close();
    } catch {}
  }
}
var _CLIP_MAX_SEC = 3;
var _activeClipVideo = null;
function _clipWindow(durationSec, beats, atSec) {
  var d = Number(durationSec) || 0;
  if (!d || d <= _CLIP_MAX_SEC) return {
    start: 0,
    len: d || _CLIP_MAX_SEC
  };
  if (beats && beats.length) {
    var mid = (d - _CLIP_MAX_SEC) / 2;
    var best = mid,
      bestGap = Infinity;
    for (var b of beats) {
      var cand = b % Math.max(1, d - _CLIP_MAX_SEC);
      var gap = Math.abs(cand - mid);
      if (gap < bestGap) {
        bestGap = gap;
        best = cand;
      }
    }
    return {
      start: Math.max(0, Math.min(best, d - _CLIP_MAX_SEC)),
      len: _CLIP_MAX_SEC
    };
  }
  return {
    start: (d - _CLIP_MAX_SEC) / 2,
    len: _CLIP_MAX_SEC
  };
}
async function _recapSources(moments, cap, opts = {}) {
  var playable = !!opts.playable;
  var beats = opts.beats || null;
  var picked = (moments || []).filter(m => m && m.photoId).slice(0, cap);
  var out = [];
  var _loop = async function () {
      try {
        var blob = await _getPhoto(m.photoId);
        if (!blob) return 0;
        var isVideo = m.kind === "video";
        var img = null,
          clip = null;
        if (isVideo && playable) {
          var v = await new Promise(r => {
            var el = document.createElement("video");
            el.muted = true;
            el.playsInline = true;
            el.preload = "auto";
            var late = setTimeout(() => r(null), _POSTER_TIMEOUT_MS);
            el.onloadeddata = () => {
              clearTimeout(late);
              r(el);
            };
            el.onerror = () => {
              clearTimeout(late);
              r(null);
            };
            el.src = URL.createObjectURL(blob);
          });
          if (!v || !v.videoWidth) {
            opts.onUnplayable?.(m);
            return 0;
          }
          v.width = v.videoWidth;
          v.height = v.videoHeight;
          clip = _clipWindow(v.duration || m.duration, beats);
          try {
            v.currentTime = clip.start;
          } catch {}
          img = v;
        } else if (isVideo) {
          var r = await _shareMomentSource(m);
          if (!r.source) return 0;
          img = r.source;
        } else {
          img = await new Promise(r => {
            var i = new Image();
            i.onload = () => r(i);
            i.onerror = () => r(null);
            i.src = URL.createObjectURL(blob);
          });
          if (!img) return 0;
        }
        var song = null;
        try {
          song = await _resolveMomentSong(m);
        } catch {}
        out.push({
          img,
          moment: m,
          song,
          isVideo,
          clip
        });
      } catch {}
    },
    _ret;
  for (var m of picked) {
    _ret = await _loop();
    if (_ret === 0) continue;
  }
  return out;
}
function _buildVideoTimeline(imgs, beats, duration, tmpl) {
  var timeline = [];
  var titleEnd = 2.5;
  var statsStart = duration - 5;
  var endCardStart = duration - 2;
  timeline.push({
    start: 0,
    end: titleEnd,
    type: "title"
  });
  var photoWindow = statsStart - titleEnd;
  if (imgs.length === 0) {
    timeline.push({
      start: titleEnd,
      end: statsStart,
      type: "empty"
    });
  } else if (beats && beats.length >= imgs.length) {
    var beatSlots = beats.filter(b => b >= titleEnd && b <= statsStart);
    var slotIdx = 0;
    for (var i = 0; i < imgs.length && slotIdx < beatSlots.length; i++) {
      var start = beatSlots[slotIdx];
      var end = slotIdx + 1 < beatSlots.length ? beatSlots[slotIdx + 1] : statsStart;
      timeline.push({
        start,
        end,
        photo: imgs[i],
        transition: tmpl.transition
      });
      slotIdx++;
    }
  } else {
    var perPhoto = photoWindow / imgs.length;
    for (var _i = 0; _i < imgs.length; _i++) {
      timeline.push({
        start: titleEnd + _i * perPhoto,
        end: titleEnd + (_i + 1) * perPhoto,
        photo: imgs[_i],
        transition: tmpl.transition
      });
    }
  }
  timeline.push({
    start: statsStart,
    end: endCardStart,
    type: "stats"
  });
  timeline.push({
    start: endCardStart,
    end: duration,
    type: "end"
  });
  return timeline;
}
function _renderVideoFrame(ctx, W, H, t, timeline, chrome, tmpl) {
  var CFG = window.FESTIVAL_CONFIG || {};
  var seg = timeline.find(s => t >= s.start && t < s.end) || timeline[timeline.length - 1];
  var segProgress = (t - seg.start) / (seg.end - seg.start);
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, 0, W, H);
  if (seg.type === "title") {
    var fade = Math.min(1, segProgress * 2);
    ctx.globalAlpha = fade;
    ctx.fillStyle = chrome.accent || "#6D28D9";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.font = "italic 400 72px 'Instrument Serif', serif";
    ctx.textAlign = "center";
    ctx.fillText(chrome.title || "My Weekend", W / 2, H / 2 - 40);
    ctx.font = "700 18px 'Geist Mono', monospace";
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    ctx.fillText(chrome.subtitle || (CFG.shortName || "FESTIVAL").toUpperCase(), W / 2, H / 2 + 20);
    ctx.font = "700 18px 'Geist Mono', monospace";
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    ctx.fillText("MADE WITH PLURSKY", W / 2, H - 60 - (chrome.story ? 270 : 0));
    ctx.globalAlpha = 1;
    return;
  }
  if (seg.type === "stats") {
    var recap = chrome.recap || {};
    var oy = chrome.story ? 200 : 0;
    ctx.fillStyle = "#f7ede0";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#1a120d";
    ctx.font = "italic 400 56px 'Instrument Serif', serif";
    ctx.textAlign = "center";
    ctx.fillText("The Numbers", W / 2, 200 + oy);
    ctx.font = "700 16px 'Geist Mono', monospace";
    ctx.fillStyle = "rgba(26,18,13,0.6)";
    var stats = [recap.setsCount ? `${recap.setsCount} SETS CAUGHT` : null, recap.stagesVisitedCount ? `${recap.stagesVisitedCount} STAGES VISITED` : null, recap.momentsCount ? `${recap.momentsCount} MEMORIES CAPTURED` : null, recap.topStage ? `TOP STAGE: ${recap.topStage.name?.toUpperCase()}` : null, recap.topGenre ? `TOP GENRE: ${recap.topGenre.toUpperCase()}` : null].filter(Boolean);
    stats.forEach((s, i) => {
      var staggerFade = Math.min(1, Math.max(0, (segProgress - i * 0.12) * 4));
      ctx.globalAlpha = staggerFade;
      ctx.fillText(s, W / 2, 300 + oy + i * 50);
    });
    ctx.globalAlpha = 1;
    return;
  }
  if (seg.type === "end") {
    ctx.fillStyle = chrome.accent || "#6D28D9";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#fff";
    ctx.font = "italic 400 48px 'Instrument Serif', serif";
    ctx.textAlign = "center";
    ctx.fillText("plursky.com", W / 2, H / 2 - 10);
    ctx.font = "700 14px 'Geist Mono', monospace";
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.fillText("YOUR FESTIVAL. YOUR STORY.", W / 2, H / 2 + 40);
    var _cfgEnd = window.FESTIVAL_CONFIG || {};
    var _fest = (_cfgEnd.shortName || _cfgEnd.name || "").toUpperCase();
    if (_fest) {
      ctx.font = "700 18px 'Geist Mono', monospace";
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      ctx.fillText(_fest, W / 2, H / 2 + 92);
      if (_cfgEnd.dates) {
        ctx.font = "700 12px 'Geist Mono', monospace";
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.fillText(String(_cfgEnd.dates).toUpperCase(), W / 2, H / 2 + 116);
      }
    }
    return;
  }
  if (seg.type === "empty" || !seg.photo) return;
  var {
    img,
    moment
  } = seg.photo;
  if (img && img.tagName === "VIDEO") {
    var clip = seg.photo.clip || {
      start: 0,
      len: _CLIP_MAX_SEC
    };
    if (_activeClipVideo && _activeClipVideo !== img) {
      try {
        _activeClipVideo.pause();
      } catch {}
    }
    _activeClipVideo = img;
    var lo = clip.start,
      hi = clip.start + clip.len;
    if (img.currentTime < lo - 0.05 || img.currentTime > hi) {
      try {
        img.currentTime = lo;
      } catch {}
    }
    if (img.paused) {
      try {
        var pr = img.play();
        if (pr && pr.catch) pr.catch(() => {});
      } catch {}
    }
  }
  var artist = moment?.artistId ? (window.ARTISTS || []).find(a => a.id === moment.artistId) : null;
  var stage = artist ? (window.STAGES || []).find(s => s.id === artist.stage) : null;
  var transitionDur = tmpl.transitionSec || 0.3;
  var fadeIn = Math.min(1, segProgress * (seg.end - seg.start) / transitionDur);
  var fadeOut = Math.min(1, (1 - segProgress) * (seg.end - seg.start) / transitionDur);
  var alpha = Math.min(fadeIn, fadeOut);
  var kenBurnsZoom = 1 + 0.08 * segProgress;
  var parallaxFg = (segProgress - 0.5) * 30;
  var parallaxBg = (segProgress - 0.5) * 12;
  var panY = (segProgress - 0.5) * 8;
  ctx.save();
  ctx.globalAlpha = Math.max(0.01, alpha);
  var sc = Math.max(W / img.width, H / img.height) * kenBurnsZoom;
  var dw = img.width * sc,
    dh = img.height * sc;
  ctx.drawImage(img, (W - dw) / 2 + parallaxBg, (H - dh) / 2 + panY, dw, dh);
  if (_isPlusSub()) {
    ctx.globalAlpha = Math.max(0.01, alpha) * 0.15;
    var fgZoom = kenBurnsZoom * 1.03;
    var fgSc = Math.max(W / img.width, H / img.height) * fgZoom;
    var fgDw = img.width * fgSc,
      fgDh = img.height * fgSc;
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(img, (W - fgDw) / 2 + parallaxFg, (H - fgDh) / 2 + panY * 1.5, fgDw, fgDh);
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  var safe = chrome.story ? 270 : 0;
  var song = seg.photo.song;
  var bandH = song ? 250 : 200;
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  ctx.fillRect(0, H - bandH - safe, W, bandH + safe);
  if (artist) {
    ctx.fillStyle = "#fff";
    ctx.font = `italic 400 ${chrome.story ? 52 : 42}px 'Instrument Serif', serif`;
    ctx.textAlign = "left";
    ctx.fillText(artist.name, 60, H - safe - (song ? 170 : 120));
    if (song) {
      ctx.font = "700 22px 'Geist Mono', monospace";
      var st = song.title;
      while (ctx.measureText(`♫ ${st}…`).width > W - 140 && st.length > 6) st = st.slice(0, -2);
      if (st !== song.title) st += "…";
      ctx.fillStyle = "#f59a36";
      ctx.fillText(`♫ ${st}`, 60, H - safe - 115);
      if (song.confidence !== "exact") {
        ctx.fillStyle = "rgba(255,255,255,0.45)";
        ctx.font = "700 12px 'Geist Mono', monospace";
        ctx.fillText(song.confidence === "synced" ? "SYNCED · SET CLOCK" : song.confidence === "likely" ? "LIKELY · TRACKLIST" : "SETLIST ESTIMATE", 60, H - safe - 88);
      }
    }
    if (stage) {
      ctx.fillStyle = stage.color || "rgba(255,255,255,0.7)";
      ctx.font = "700 14px 'Geist Mono', monospace";
      var when = window.setTimesUnconfirmed?.(artist) ? window.SET_TIMES_UNCONFIRMED.toUpperCase() : artist.start || "";
      ctx.fillText(`${stage.name?.toUpperCase()} · ${when}`, 60, H - safe - (song ? 50 : 80));
    }
  }
  if (chrome.story) {
    _drawShareMark(ctx, "MADE WITH PLURSKY · PLURSKY.COM", W - 50, H - safe - 50, {
      W,
      align: "right",
      ink: "rgba(255,255,255,0.95)",
      shadow: true
    });
    ctx.textAlign = "left";
  }
  if (_isPlusSub() && artist) {
    var cache = window._spotifyArtistCache || {};
    var entry = cache[artist.name?.toLowerCase()];
    var playCount = entry?.playCount || entry?.topTrackPop;
    if (playCount) {
      var fadeOverlay = Math.min(1, Math.max(0, (segProgress - 0.2) * 3));
      ctx.globalAlpha = fadeOverlay * 0.9;
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      var pillW = 320,
        pillH = 36,
        pillX = 60,
        pillY = 60;
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.fillStyle = "#1DB954";
      ctx.font = "700 11px 'Geist Mono', monospace";
      ctx.textAlign = "left";
      ctx.fillText(`♫ YOU'VE PLAYED THIS ARTIST ${playCount}× ON SPOTIFY`, pillX + 16, pillY + 23);
      ctx.globalAlpha = 1;
    }
  }
  if (!_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.font = "700 48px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  var progressY = chrome.story ? 140 : 30,
    progressR = 18;
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(W - 50, progressY + progressR, progressR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "#fff";
  ctx.beginPath();
  ctx.arc(W - 50, progressY + progressR, progressR, -Math.PI / 2, -Math.PI / 2 + t / (timeline[timeline.length - 1]?.end || 15) * Math.PI * 2);
  ctx.stroke();
}
async function _renderRecapVideo({
  moments,
  audioUrl,
  template,
  title,
  subtitle,
  kicker,
  accent,
  avatars,
  totemUrl,
  recap,
  onProgress,
  onUnplayable,
  onLoaded,
  format
}) {
  var story = format === "story";
  var W = 1080,
    H = story ? 1920 : 1350,
    FPS = 30;
  var CFG = window.FESTIVAL_CONFIG || {};
  try {
    await document.fonts.load("italic 400 72px 'Instrument Serif'");
    await document.fonts.load("700 18px 'Geist Mono'");
  } catch {}
  var beats = audioUrl ? await _detectBeats(audioUrl) : [];
  var imgs = await _recapSources(moments, 12, {
    playable: true,
    beats,
    onUnplayable
  });
  onLoaded?.(imgs.length);
  if (!imgs.length) return null;
  var DURATION = audioUrl ? 30 : 15;
  var tmpl = _VIDEO_TEMPLATES[template || "highlight"] || _VIDEO_TEMPLATES.highlight;
  var timeline = _buildVideoTimeline(imgs, beats, DURATION, tmpl);
  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext("2d");
  if (typeof canvas.captureStream !== "function") return null;
  var stream = canvas.captureStream(FPS);
  var audioEl = null;
  if (audioUrl) {
    try {
      audioEl = new Audio();
      audioEl.crossOrigin = "anonymous";
      audioEl.src = audioUrl;
      await new Promise((r, j) => {
        audioEl.oncanplaythrough = r;
        audioEl.onerror = () => {
          audioEl = null;
          r();
        };
        setTimeout(r, 8000);
      });
      if (audioEl) {
        var actx = new (window.AudioContext || window.webkitAudioContext)();
        var src = actx.createMediaElementSource(audioEl);
        var dest = actx.createMediaStreamDestination();
        src.connect(dest);
        src.connect(actx.destination);
        for (var t of dest.stream.getAudioTracks()) stream.addTrack(t);
      }
    } catch {
      audioEl = null;
    }
  }
  var chrome = {
    title: title || "My Weekend",
    subtitle: subtitle || `${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`,
    accent: accent || "#1a120d",
    recap: recap || {},
    story
  };
  var chunks = [];
  var cleanup = () => {
    try {
      if (_activeClipVideo) {
        _activeClipVideo.pause();
        _activeClipVideo = null;
      }
    } catch {}
    try {
      for (var s of imgs) if (s.img && s.img.tagName === "VIDEO") {
        s.img.pause();
        if (s.img.src) URL.revokeObjectURL(s.img.src);
      }
    } catch {}
    try {
      stream.getTracks().forEach(t => t.stop());
    } catch {}
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    canvas.width = 0;
    canvas.height = 0;
  };
  var mimeType = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(t => {
    try {
      return MediaRecorder.isTypeSupported?.(t);
    } catch {
      return false;
    }
  }) || "video/webm";
  var recorder;
  try {
    recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 4_000_000
    });
  } catch {
    try {
      recorder = new MediaRecorder(stream);
    } catch {
      cleanup();
      return null;
    }
  }
  recorder.ondataavailable = e => {
    if (e.data.size > 0) chunks.push(e.data);
  };
  return new Promise(resolve => {
    var TIMEOUT = (DURATION + 10) * 1000;
    var timer = setTimeout(() => {
      try {
        recorder.stop();
      } catch {}
      cleanup();
      resolve(null);
    }, TIMEOUT);
    recorder.onstop = () => {
      clearTimeout(timer);
      cleanup();
      resolve(chunks.length ? new Blob(chunks, {
        type: recorder.mimeType || mimeType
      }) : null);
    };
    recorder.onerror = () => {
      clearTimeout(timer);
      cleanup();
      resolve(null);
    };
    recorder.start(100);
    if (audioEl) audioEl.play().catch(() => {});
    var t0 = performance.now();
    var tick = () => {
      var elapsed = (performance.now() - t0) / 1000;
      if (elapsed >= DURATION) {
        try {
          recorder.stop();
        } catch {}
        return;
      }
      _renderVideoFrame(ctx, W, H, elapsed, timeline, chrome, tmpl);
      if (onProgress) onProgress(elapsed / DURATION);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}
function _videoProgress(show, pct) {
  var el = document.getElementById("plursky-video-progress");
  if (show && !el) {
    el = document.createElement("div");
    el.id = "plursky-video-progress";
    el.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(10,6,24,0.92);backdrop-filter:blur(8px);";
    el.innerHTML = `
      <svg width="120" height="120" viewBox="0 0 120 120" style="margin-bottom:20px">
        <circle cx="60" cy="60" r="52" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="6"/>
        <circle id="vp-ring" cx="60" cy="60" r="52" fill="none" stroke="url(#vp-grad)" stroke-width="6"
          stroke-linecap="round" stroke-dasharray="326.7" stroke-dashoffset="326.7"
          transform="rotate(-90 60 60)" style="transition:stroke-dashoffset .3s"/>
        <defs><linearGradient id="vp-grad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#6D28D9"/><stop offset="100%" stop-color="#e85d2e"/>
        </linearGradient></defs>
        <text id="vp-pct" x="60" y="66" text-anchor="middle" fill="#fff"
          font-family="'Geist Mono',monospace" font-size="24" font-weight="700">0%</text>
      </svg>
      <div style="font-family:'Geist Mono',monospace;font-size:12px;letter-spacing:1.6px;font-weight:700;color:#fff;margin-bottom:6px">
        RENDERING YOUR RECAP
      </div>
      <div style="font-family:'Geist',sans-serif;font-size:12px;color:rgba(255,255,255,0.4)">
        Keep Plursky open while we create your video
      </div>
    `;
    document.body.appendChild(el);
  }
  if (el) {
    if (!show) {
      el.remove();
      return;
    }
    var p = Math.round((pct || 0) * 100);
    var ring = el.querySelector("#vp-ring");
    var txt = el.querySelector("#vp-pct");
    if (ring) ring.setAttribute("stroke-dashoffset", String(326.7 * (1 - (pct || 0))));
    if (txt) txt.textContent = p + "%";
  }
}
async function _shareScopedRecap({
  scope,
  artist,
  night,
  moments,
  audioUrl,
  template,
  format,
  recap,
  accent
}) {
  var CFG = window.FESTIVAL_CONFIG || {};
  var all = moments || [];
  var picked = all,
    title = "My Weekend";
  if (scope === "artist" && artist) {
    picked = all.filter(m => m && m.artistId === artist.id);
    title = `My ${artist.name} set`;
  } else if (scope === "night" && night != null) {
    picked = all.filter(m => m && String(m.night) === String(night)).slice().sort((a, b) => String(a.takenAt || "").localeCompare(String(b.takenAt || "")));
    title = `Night ${night}`;
  }
  if (!picked.length) {
    try {
      window.plurskyToast?.("Nothing to make a video from yet");
    } catch {}
    return {
      ok: false,
      reason: "no_moments"
    };
  }
  return _shareRecapVideo({
    moments: picked,
    audioUrl,
    template,
    format,
    recap,
    title,
    subtitle: `${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`,
    accent: accent || "#6D28D9"
  });
}
async function _shareRecapVideo({
  moments,
  audioUrl,
  template,
  title,
  subtitle,
  accent,
  recap,
  format
}) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  _videoProgress(true, 0);
  var blob,
    unplayable = 0,
    loaded = null;
  try {
    blob = await _renderRecapVideo({
      moments,
      audioUrl,
      template,
      title,
      subtitle,
      accent,
      recap,
      format,
      onProgress: p => _videoProgress(true, p),
      onUnplayable: () => {
        unplayable++;
      },
      onLoaded: n => {
        loaded = n;
      }
    });
  } catch (e) {
    console.error("[plursky-video]", e);
  }
  _videoProgress(false);
  var clips = unplayable === 1 ? "1 clip" : `${unplayable} clips`;
  if (!blob) {
    var why = loaded === 0 && unplayable ? `Couldn't make the video: ${clips} can't be played here` : loaded === 0 && !moments?.length ? "Nothing to make a video from yet" : "Couldn't make the video. Try again";
    try {
      window.plurskyToast?.(why, {
        error: true
      });
    } catch {}
    return false;
  }
  var sent = await _deliverRecapVideo(blob, format);
  if (unplayable) {
    try {
      window.plurskyToast?.(`${clips} can't be played here, so the video leaves ${unplayable === 1 ? "it" : "them"} out`, {
        duration: 4000
      });
    } catch {}
  }
  return sent;
}
async function _deliverRecapVideo(blob, format) {
  try {
    window.plurskyHaptic?.("MEDIUM");
  } catch {}
  var ext = /mp4/.test(blob.type || "") ? "mp4" : "webm";
  var filename = `plursky-recap${format === "story" ? "-story" : ""}.${ext}`;
  var file = new File([blob], filename, {
    type: blob.type
  });
  var sheetTitle = `My ${window.FESTIVAL_CONFIG?.shortName || "festival"} recap`;
  var capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    try {
      var dataUrl = await new Promise((resolve, reject) => {
        var r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      await capShare.share({
        title: sheetTitle,
        files: [dataUrl]
      });
      return true;
    } catch (e) {
      if (e?.message && !/cancel|abort/i.test(e.message)) console.warn("[plursky-share]", e.message);
    }
  }
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: sheetTitle
      });
      return true;
    } catch (e) {
      if (e?.name === "AbortError") return false;
    }
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
var _gifWorkerBlobUrl = null;
async function _ensureGifJs() {
  if (window.GIF) return;
  await new Promise((resolve, reject) => {
    var s = document.createElement("script");
    s.src = "https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Failed to load gif.js"));
    document.head.appendChild(s);
  });
  if (!_gifWorkerBlobUrl) {
    var res = await fetch("https://cdn.jsdelivr.net/npm/gif.js@0.2.0/dist/gif.worker.js");
    var text = await res.text();
    _gifWorkerBlobUrl = URL.createObjectURL(new Blob([text], {
      type: "application/javascript"
    }));
  }
}
function _gifProgress(show) {
  var el = document.getElementById("plursky-gif-progress");
  if (show && !el) {
    el = document.createElement("div");
    el.id = "plursky-gif-progress";
    el.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:9999;padding:12px 20px;text-align:center;font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:1.4px;font-weight:700;color:#fff;background:linear-gradient(135deg,#6D28D9,#e85d2e);";
    el.textContent = "⏳ CREATING GIF…";
    document.body.appendChild(el);
  } else if (!show && el) {
    el.remove();
  }
}
async function _renderCollageGif({
  title,
  subtitle,
  kicker,
  accent,
  moments,
  avatars,
  totemUrl
}) {
  await _ensureGifJs();
  var W = 540,
    H = 675;
  var CFG = window.FESTIVAL_CONFIG || {};
  try {
    await document.fonts.load("italic 400 42px 'Instrument Serif'");
    await document.fonts.load("700 11px 'Geist Mono'");
  } catch {}
  var totemImg = null;
  if (totemUrl) {
    try {
      totemImg = await new Promise(r => {
        var i = new Image();
        i.onload = () => r(i);
        i.onerror = () => r(null);
        i.src = totemUrl;
      });
    } catch {}
  }
  var imgs = (await _recapSources(moments, 6)).map(s => s.img);
  if (!imgs.length) return null;
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  var hH = 115,
    fH = 55,
    mT = hH,
    mH = H - hH - fH;
  var drawChrome = () => {
    ctx.fillStyle = accent || "#1a120d";
    ctx.fillRect(0, 0, W, hH);
    var tL = totemImg ? 100 : 30;
    if (totemImg) {
      var tR = 30,
        tCx = 60,
        tCy = hH / 2;
      ctx.save();
      ctx.beginPath();
      ctx.arc(tCx, tCy, tR, 0, Math.PI * 2);
      ctx.clip();
      var ts = Math.max(tR * 2 / totemImg.width, tR * 2 / totemImg.height);
      ctx.drawImage(totemImg, tCx - totemImg.width * ts / 2, tCy - totemImg.height * ts / 2, totemImg.width * ts, totemImg.height * ts);
      ctx.restore();
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tCx, tCy, tR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(255,255,255,0.78)";
    ctx.font = "700 11px 'Geist Mono', monospace";
    ctx.textAlign = "left";
    ctx.fillText(kicker || `PLURSKY · ${(CFG.shortName || CFG.name || "FESTIVAL").toUpperCase()}`, tL, 40);
    ctx.fillStyle = "#fff";
    ctx.font = "italic 400 42px 'Instrument Serif', serif";
    var safe = title || "Memories";
    while (ctx.measureText(safe).width > W - tL - 30 && safe.length > 4) safe = safe.slice(0, -2);
    if (safe !== (title || "Memories")) safe = safe.slice(0, -1) + "…";
    ctx.fillText(safe, tL, 85);
    if (subtitle) {
      ctx.fillStyle = "rgba(255,255,255,0.88)";
      ctx.font = "700 9px 'Geist Mono', monospace";
      ctx.fillText(subtitle, tL, 105);
    }
    ctx.fillStyle = "#1a120d";
    ctx.fillRect(0, H - fH, W, fH);
    var ftx = 30;
    if (avatars && avatars.length > 0) {
      var avR = 8,
        avStep = 11,
        cy = H - fH / 2;
      var avN = Math.min(avatars.length, 8);
      for (var ai = avN - 1; ai >= 0; ai--) {
        var cx = 30 + avR + ai * avStep;
        ctx.fillStyle = "#1a120d";
        ctx.beginPath();
        ctx.arc(cx, cy, avR + 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = avatars[ai].color || "#7b3d9a";
        ctx.beginPath();
        ctx.arc(cx, cy, avR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "700 7px 'Geist Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText((avatars[ai].initial || "?")[0], cx, cy + 1);
      }
      ftx = 30 + avR * 2 + (avN - 1) * avStep + 8;
      ctx.textBaseline = "alphabetic";
    }
    ctx.fillStyle = "#f7ede0";
    ctx.textAlign = "left";
    ctx.font = "700 11px 'Geist Mono', monospace";
    ctx.fillText("MADE WITH PLURSKY", ftx, H - 27);
    _drawShareMark(ctx, "plursky.com", W - 30, H - 27, {
      W,
      align: "right"
    });
  };
  var drawPhoto = (img, zoom, panX, panY, alpha) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, mT, W, mH);
    ctx.clip();
    if (alpha < 1) ctx.globalAlpha = alpha;
    var sc = Math.max(W / img.width, mH / img.height) * zoom;
    var dw = img.width * sc,
      dh = img.height * sc;
    ctx.drawImage(img, (W - dw) / 2 + panX, mT + (mH - dh) / 2 + panY, dw, dh);
    ctx.globalAlpha = 1;
    ctx.restore();
  };
  var gif = new GIF({
    workers: 2,
    quality: 10,
    width: W,
    height: H,
    workerScript: _gifWorkerBlobUrl
  });
  for (var i = 0; i < imgs.length; i++) {
    var dir = i % 2 === 0 ? 1 : -1;
    for (var f = 0; f < 2; f++) {
      ctx.fillStyle = "#f7ede0";
      ctx.fillRect(0, 0, W, H);
      drawChrome();
      drawPhoto(imgs[i], 1 + 0.06 * f, dir * f * 8, -f * 4, 1);
      if (!_isPlusSub()) {
        ctx.save();
        ctx.translate(W / 2, mT + mH / 2);
        ctx.rotate(-Math.PI / 6);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.font = "700 32px 'Geist Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("PLURSKY+", 0, 0);
        ctx.restore();
      }
      gif.addFrame(ctx, {
        copy: true,
        delay: 500
      });
    }
    if (imgs.length > 1) {
      var next = imgs[(i + 1) % imgs.length];
      ctx.fillStyle = "#f7ede0";
      ctx.fillRect(0, 0, W, H);
      drawChrome();
      drawPhoto(imgs[i], 1.06, dir * 8, -4, 0.35);
      drawPhoto(next, 1, 0, 0, 0.65);
      if (!_isPlusSub()) {
        ctx.save();
        ctx.translate(W / 2, mT + mH / 2);
        ctx.rotate(-Math.PI / 6);
        ctx.fillStyle = "rgba(255,255,255,0.18)";
        ctx.font = "700 32px 'Geist Mono', monospace";
        ctx.textAlign = "center";
        ctx.fillText("PLURSKY+", 0, 0);
        ctx.restore();
      }
      gif.addFrame(ctx, {
        copy: true,
        delay: 250
      });
    }
  }
  return new Promise(resolve => {
    var timer = setTimeout(() => {
      try {
        gif.abort();
      } catch {}
      resolve(null);
    }, 30000);
    gif.on("finished", blob => {
      clearTimeout(timer);
      resolve(blob);
    });
    gif.on("error", () => {
      clearTimeout(timer);
      resolve(null);
    });
    try {
      gif.render();
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}
async function _renderCollage({
  title,
  subtitle,
  kicker,
  accent,
  moments,
  avatars,
  totemUrl
}) {
  var W = 1080,
    H = 1350;
  var canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  var ctx = canvas.getContext("2d");
  var CFG = window.FESTIVAL_CONFIG || {};
  try {
    await document.fonts.load("400 96px 'Instrument Serif'");
    await document.fonts.load("italic 400 80px 'Instrument Serif'");
    await document.fonts.load("700 20px 'Geist Mono'");
  } catch {}
  var totemImg = null;
  if (totemUrl) {
    try {
      totemImg = await new Promise(r => {
        var i = new Image();
        i.onload = () => r(i);
        i.onerror = () => r(null);
        i.src = totemUrl;
      });
    } catch {}
  }
  ctx.fillStyle = "#f7ede0";
  ctx.fillRect(0, 0, W, H);
  var headerH = 230;
  ctx.fillStyle = accent || "#1a120d";
  ctx.fillRect(0, 0, W, headerH);
  var textLeft = totemImg ? 200 : 60;
  if (totemImg) {
    var tR = 60,
      tCx = 120,
      tCy = headerH / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(tCx, tCy, tR, 0, Math.PI * 2);
    ctx.clip();
    var ts = Math.max(tR * 2 / totemImg.width, tR * 2 / totemImg.height);
    ctx.drawImage(totemImg, tCx - totemImg.width * ts / 2, tCy - totemImg.height * ts / 2, totemImg.width * ts, totemImg.height * ts);
    ctx.restore();
    ctx.strokeStyle = "rgba(255,255,255,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(tCx, tCy, tR, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,0.78)";
  ctx.font = "700 22px 'Geist Mono', monospace";
  ctx.textAlign = "left";
  ctx.fillText(kicker || `PLURSKY · ${(CFG.shortName || CFG.name || "FESTIVAL").toUpperCase()}`, textLeft, 80);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 400 84px 'Instrument Serif', serif";
  var safeTitle = title || "Memories";
  var maxTitleW = W - textLeft - 60;
  while (ctx.measureText(safeTitle).width > maxTitleW && safeTitle.length > 4) {
    safeTitle = safeTitle.slice(0, -2);
  }
  if (safeTitle !== (title || "Memories")) safeTitle = safeTitle.slice(0, -1) + "…";
  ctx.fillText(safeTitle, textLeft, 170);
  if (subtitle) {
    ctx.fillStyle = "rgba(255,255,255,0.88)";
    ctx.font = "700 18px 'Geist Mono', monospace";
    ctx.fillText(subtitle, textLeft, 210);
  }
  var footerH = 110;
  var mosaicTop = headerH;
  var mosaicH = H - headerH - footerH;
  var mosaicW = W;
  var gap = 8;
  var imgs = (await _recapSources(moments, 6)).map(s => s.img);
  var valid = imgs.filter(Boolean);
  var n = valid.length;
  var cells;
  if (n === 0) cells = [];else if (n === 1) cells = [[0, 0, mosaicW, mosaicH]];else if (n === 2) cells = [[0, 0, mosaicW / 2, mosaicH], [mosaicW / 2, 0, mosaicW / 2, mosaicH]];else if (n === 3) cells = [[0, 0, mosaicW * 0.6, mosaicH], [mosaicW * 0.6, 0, mosaicW * 0.4, mosaicH / 2], [mosaicW * 0.6, mosaicH / 2, mosaicW * 0.4, mosaicH / 2]];else if (n === 4) cells = [[0, 0, mosaicW / 2, mosaicH / 2], [mosaicW / 2, 0, mosaicW / 2, mosaicH / 2], [0, mosaicH / 2, mosaicW / 2, mosaicH / 2], [mosaicW / 2, mosaicH / 2, mosaicW / 2, mosaicH / 2]];else {
    var cw = mosaicW / 3,
      ch = mosaicH / 2;
    cells = [[0, 0, cw, ch], [cw, 0, cw, ch], [cw * 2, 0, cw, ch], [0, ch, cw, ch], [cw, ch, cw, ch], [cw * 2, ch, cw, ch]].slice(0, n);
  }
  valid.forEach((img, i) => {
    var [x, y, w, h] = cells[i];
    var ix = x + gap / 2,
      iy = mosaicTop + y + gap / 2;
    var iw = w - gap,
      ih = h - gap;
    var scale = Math.max(iw / img.width, ih / img.height);
    var dw = img.width * scale;
    var dh = img.height * scale;
    var dx = ix - (dw - iw) / 2;
    var dy = iy - (dh - ih) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(ix, iy, iw, ih);
    ctx.clip();
    ctx.drawImage(img, dx, dy, dw, dh);
    ctx.restore();
  });
  if (n === 0) {
    ctx.fillStyle = "rgba(26,18,13,0.45)";
    ctx.font = "italic 400 52px 'Instrument Serif', serif";
    ctx.textAlign = "center";
    ctx.fillText("No photos yet from this set", W / 2, mosaicTop + mosaicH / 2);
  }
  if (n > 0 && !_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, mosaicTop + mosaicH / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "rgba(255,255,255,0.18)";
    ctx.font = "700 64px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, H - footerH, W, footerH);
  var footerTextX = 60;
  if (avatars && avatars.length > 0) {
    var avR = 15,
      avStep = 22,
      centerY = H - footerH / 2;
    var avCount = Math.min(avatars.length, 8);
    for (var ai = avCount - 1; ai >= 0; ai--) {
      var cx = 60 + avR + ai * avStep;
      ctx.fillStyle = "#1a120d";
      ctx.beginPath();
      ctx.arc(cx, centerY, avR + 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = avatars[ai].color || "#7b3d9a";
      ctx.beginPath();
      ctx.arc(cx, centerY, avR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "700 13px 'Geist Mono', monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText((avatars[ai].initial || "?")[0], cx, centerY + 1);
    }
    footerTextX = 60 + avR * 2 + (avCount - 1) * avStep + 16;
    ctx.textBaseline = "alphabetic";
  }
  ctx.fillStyle = "#f7ede0";
  ctx.textAlign = "left";
  ctx.font = "700 22px 'Geist Mono', monospace";
  ctx.fillText(`MADE WITH PLURSKY · ${n} MOMENT${n === 1 ? "" : "S"}`, footerTextX, H - 55);
  _drawShareMark(ctx, "plursky.com", W - 60, H - 55, {
    W,
    align: "right"
  });
  return canvas;
}
async function _shareCollage({
  title,
  subtitle,
  kicker,
  accent,
  moments,
  avatars,
  totemUrl,
  filenameSlug,
  shareTitle,
  format
}) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  var customAccent = _getCustomAccent();
  if (customAccent) accent = customAccent;
  var blob;
  if (format === "gif") {
    _gifProgress(true);
    try {
      blob = await _renderCollageGif({
        title,
        subtitle,
        kicker,
        accent,
        moments,
        avatars,
        totemUrl
      });
    } catch (e) {
      console.error("[plursky-collage] gif render failed:", e);
    }
    _gifProgress(false);
    if (!blob) return false;
  } else {
    var canvas;
    try {
      canvas = await _renderCollage({
        title,
        subtitle,
        kicker,
        accent,
        moments,
        avatars,
        totemUrl
      });
    } catch (e) {
      console.error("[plursky-collage] render failed:", e);
      return false;
    }
    blob = await new Promise(r => canvas.toBlob(r, "image/png"));
    if (!blob) return false;
  }
  try {
    window.plurskyHaptic?.("LIGHT");
  } catch {}
  _incShareCount();
  var isGif = format === "gif";
  var slug = (filenameSlug || title || "set").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32);
  var filename = `plursky-${slug}.${isGif ? "gif" : "png"}`;
  var file = new File([blob], filename, {
    type: isGif ? "image/gif" : "image/png"
  });
  var sheetTitle = shareTitle || `${title} at ${window.FESTIVAL_CONFIG?.shortName || "the festival"}`;
  var capShare = window.Capacitor?.Plugins?.Share;
  if (capShare?.share && window.Capacitor?.isNativePlatform?.()) {
    try {
      var dataUrl = await new Promise((resolve, reject) => {
        var r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
      await capShare.share({
        title: sheetTitle,
        files: [dataUrl]
      });
      return true;
    } catch (e) {
      if (e?.message && !/cancel|abort/i.test(e.message)) console.warn("[plursky-share]", e.message);
    }
  }
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: sheetTitle
      });
      return true;
    } catch (e) {
      if (e?.name === "AbortError") return false;
    }
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function _shareArtistCollage(artist, moments, format) {
  var stage = (window.STAGES || []).find(s => s.id === artist.stage) || {};
  var CFG = window.FESTIVAL_CONFIG || {};
  var dayShort = CFG.dayDates?.[artist.day]?.short || `DAY ${artist.day}`;
  return _shareCollage({
    title: artist.name,
    subtitle: `${(stage.name || "").toUpperCase()} · ${dayShort.toUpperCase()} · ${window.setTimesUnconfirmed?.(artist) ? window.SET_TIMES_UNCONFIRMED.toUpperCase() : `${artist.start}–${artist.end}`}`,
    accent: stage.color || "#1a120d",
    moments,
    filenameSlug: artist.name,
    shareTitle: `${artist.name} at ${CFG.shortName || "the festival"}`,
    format
  });
}
async function _shareStageCollage(stage, momentsAcrossArtists, format) {
  var CFG = window.FESTIVAL_CONFIG || {};
  return _shareCollage({
    title: stage.name,
    subtitle: `MY NIGHTS AT ${stage.short || stage.name?.toUpperCase()}`,
    accent: stage.color || "#1a120d",
    moments: momentsAcrossArtists,
    filenameSlug: `stage-${stage.id}`,
    shareTitle: `My ${stage.name} at ${CFG.shortName || "the festival"}`,
    format
  });
}
async function _shareNightCollage(night, momentsForNight, format) {
  var CFG = window.FESTIVAL_CONFIG || {};
  var di = CFG.dayDates?.[night] || {};
  return _shareCollage({
    title: di.name || `Night ${night}`,
    subtitle: `${(CFG.shortName || CFG.name || "FESTIVAL").toUpperCase()} · ${(di.short || `DAY ${night}`).toUpperCase()}`,
    accent: "#e85d2e",
    moments: momentsForNight,
    filenameSlug: `night-${night}`,
    shareTitle: `My ${di.name || "festival night"} at ${CFG.shortName || "the festival"}`,
    format
  });
}
async function _shareWeekendCollage(allMoments, format) {
  var CFG = window.FESTIVAL_CONFIG || {};
  var tagged = allMoments.filter(m => m.artistId);
  var untagged = allMoments.filter(m => !m.artistId);
  var pool = tagged.length >= 6 ? tagged : [...tagged, ...untagged];
  var byNight = new Map();
  for (var m of pool) {
    if (!byNight.has(m.night)) byNight.set(m.night, []);
    byNight.get(m.night).push(m);
  }
  var picked = [];
  var nights = [...byNight.keys()].sort((a, b) => a - b);
  while (picked.length < 6 && nights.some(n => byNight.get(n).length > 0)) {
    for (var n of nights) {
      var arr = byNight.get(n);
      if (arr.length > 0) picked.push(arr.shift());
      if (picked.length >= 6) break;
    }
  }
  return _shareCollage({
    title: "My Weekend",
    subtitle: `${(CFG.shortName || CFG.name || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`,
    accent: "#1a120d",
    moments: picked,
    filenameSlug: `weekend-${CFG.id || "festival"}`,
    shareTitle: `My ${CFG.shortName || "festival weekend"}`,
    format
  });
}
async function _shareCrewCollage({
  crewNames,
  avatars,
  crewArtistIds,
  overlapIds,
  format,
  totemUrl
}) {
  var CFG = window.FESTIVAL_CONFIG || {};
  var all = [];
  try {
    var raw = JSON.parse(localStorage.getItem("plursky_moments_v1") || "{}");
    var scoped = typeof _activeMoments === "function" ? _activeMoments(raw) : raw;
    for (var k of Object.keys(scoped)) for (var m of scoped[k] || []) all.push(m);
  } catch {}
  var overlapSet = new Set(overlapIds || []);
  var crewSet = new Set(crewArtistIds || []);
  var overlapMoments = all.filter(m => m.artistId && overlapSet.has(m.artistId));
  var crewMoments = all.filter(m => m.artistId && crewSet.has(m.artistId));
  var pool = overlapMoments.length >= 6 ? overlapMoments : crewMoments.length > 0 ? crewMoments : all;
  var tagged = pool.filter(m => m.artistId);
  var untagged = pool.filter(m => !m.artistId);
  var source = tagged.length >= 6 ? tagged : [...tagged, ...untagged];
  var byNight = new Map();
  for (var _m of source) {
    if (!byNight.has(_m.night)) byNight.set(_m.night, []);
    byNight.get(_m.night).push(_m);
  }
  var picked = [];
  var nights = [...byNight.keys()].sort((a, b) => a - b);
  while (picked.length < 6 && nights.some(n => byNight.get(n).length > 0)) {
    for (var n of nights) {
      var arr = byNight.get(n);
      if (arr.length > 0) picked.push(arr.shift());
      if (picked.length >= 6) break;
    }
  }
  var subtitle = (crewNames || []).map(n => n.toUpperCase()).join(" · ");
  if (subtitle.length > 55) subtitle = `${crewNames.length} CREW · ${(overlapIds || []).length} SETS IN COMMON`;
  return _shareCollage({
    title: "Our Weekend",
    subtitle,
    kicker: `PLURSKY · ${(CFG.shortName || CFG.name || "FESTIVAL").toUpperCase()} · CREW`,
    accent: "#6D28D9",
    moments: picked,
    avatars,
    totemUrl,
    filenameSlug: `crew-${CFG.id || "festival"}`,
    shareTitle: `Our crew's weekend at ${CFG.shortName || "the festival"}`,
    format
  });
}
async function _renderFestivalDNA(moments) {
  var colors = [];
  for (var src of await _recapSources(moments, 20)) {
    try {
      var img = src.img;
      var tc = document.createElement("canvas");
      tc.width = 32;
      tc.height = 32;
      var tctx = tc.getContext("2d");
      tctx.drawImage(img, 0, 0, 32, 32);
      var d = tctx.getImageData(0, 0, 32, 32).data;
      var rSum = 0,
        gSum = 0,
        bSum = 0;
      for (var i = 0; i < d.length; i += 4) {
        rSum += d[i];
        gSum += d[i + 1];
        bSum += d[i + 2];
      }
      var px = d.length / 4;
      colors.push(`rgb(${Math.round(rSum / px)},${Math.round(gSum / px)},${Math.round(bSum / px)})`);
    } catch {}
  }
  if (!colors.length) return null;
  var W = 1080,
    H = 1350;
  var CFG = window.FESTIVAL_CONFIG || {};
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  try {
    await document.fonts.load("italic 400 72px 'Instrument Serif'");
    await document.fonts.load("700 16px 'Geist Mono'");
  } catch {}
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, 0, W, H);
  var stripY = 320,
    stripH = 600;
  var barW = W / colors.length;
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(i * barW, stripY, barW + 1, stripH);
  });
  ctx.fillStyle = "rgba(26,18,13,0.3)";
  ctx.fillRect(0, stripY, W, 2);
  ctx.fillRect(0, stripY + stripH - 2, W, 2);
  ctx.fillStyle = "#f7ede0";
  ctx.font = "italic 400 72px 'Instrument Serif', serif";
  ctx.textAlign = "center";
  ctx.fillText("Festival DNA", W / 2, 160);
  ctx.font = "700 16px 'Geist Mono', monospace";
  ctx.fillStyle = "rgba(247,237,224,0.5)";
  ctx.fillText(`${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${colors.length} MOMENTS · YOUR UNIQUE PALETTE`, W / 2, 210);
  if (!_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, stripY + stripH / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "rgba(247,237,224,0.2)";
    ctx.font = "700 64px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(247,237,224,0.5)";
  ctx.font = "700 14px 'Geist Mono', monospace";
  ctx.fillText("MADE WITH PLURSKY+", W / 2, H - 80);
  _drawShareMark(ctx, "plursky.com", W / 2, H - 44, {
    W,
    align: "center"
  });
  return c;
}
async function _shareFestivalDNA(moments) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  var c = await _renderFestivalDNA(moments);
  if (!c) return false;
  var blob = await new Promise(r => c.toBlob(r, "image/png"));
  if (!blob) return false;
  try {
    window.plurskyHaptic?.("MEDIUM");
  } catch {}
  _incShareCount();
  var file = new File([blob], "plursky-festival-dna.png", {
    type: "image/png"
  });
  var sheetTitle = `My Festival DNA — ${window.FESTIVAL_CONFIG?.shortName || "festival"}`;
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: sheetTitle
      });
      return true;
    } catch {}
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "plursky-festival-dna.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function _renderFestivalPassport(state) {
  var W = 1080,
    H = 1350;
  var CFG = window.FESTIVAL_CONFIG || {};
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  try {
    await document.fonts.load("italic 400 56px 'Instrument Serif'");
    await document.fonts.load("700 14px 'Geist Mono'");
  } catch {}
  ctx.fillStyle = "#f7ede0";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(26,18,13,0.15)";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.strokeRect(50, 50, W - 100, H - 100);
  ctx.fillStyle = "#1a120d";
  ctx.font = "italic 400 56px 'Instrument Serif', serif";
  ctx.textAlign = "center";
  ctx.fillText("Festival Passport", W / 2, 140);
  ctx.font = "700 14px 'Geist Mono', monospace";
  ctx.fillStyle = "rgba(26,18,13,0.4)";
  ctx.fillText(`${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || "2026"}`, W / 2, 180);
  var attended = [];
  try {
    for (var id of new Set(Object.values(getAllAttended()).flat())) attended.push(id);
  } catch {}
  var stages = window.STAGES || [];
  var artists = window.ARTISTS || [];
  var stageStats = new Map();
  var _loop2 = async function (aid) {
      var a = artists.find(x => x.id === aid);
      if (!a) return 0;
      var s = stages.find(x => x.id === a.stage);
      if (!s) return 0;
      if (!stageStats.has(s.id)) stageStats.set(s.id, {
        stage: s,
        count: 0
      });
      stageStats.get(s.id).count++;
    },
    _ret2;
  for (var aid of attended) {
    _ret2 = await _loop2(aid);
    if (_ret2 === 0) continue;
  }
  var sorted = [...stageStats.values()].sort((a, b) => b.count - a.count);
  var setsTotal = attended.length;
  var badge = setsTotal >= 20 ? "FESTIVAL VETERAN" : setsTotal >= 10 ? "WEEKEND WARRIOR" : setsTotal >= 5 ? "EXPLORER" : "FIRST TIMER";
  ctx.save();
  ctx.translate(W / 2, 260);
  ctx.strokeStyle = setsTotal >= 20 ? "#e85d2e" : setsTotal >= 10 ? "#6D28D9" : "#2d7a55";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = ctx.strokeStyle;
  ctx.font = "700 10px 'Geist Mono', monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(badge, 0, 0);
  ctx.restore();
  ctx.font = "700 11px 'Geist Mono', monospace";
  ctx.fillStyle = "rgba(26,18,13,0.35)";
  ctx.textAlign = "center";
  ctx.fillText(`${setsTotal} SETS CAUGHT · ${stageStats.size} STAGES VISITED`, W / 2, 330);
  var stampStartY = 380;
  var cols = 3,
    stampW = 280,
    stampH = 200,
    gapX = 40,
    gapY = 30;
  var startX = (W - cols * stampW - (cols - 1) * gapX) / 2;
  sorted.slice(0, 9).forEach((entry, i) => {
    var col = i % cols,
      row = Math.floor(i / cols);
    var x = startX + col * (stampW + gapX);
    var y = stampStartY + row * (stampH + gapY);
    var s = entry.stage;
    ctx.save();
    ctx.translate(x + stampW / 2, y + stampH / 2);
    ctx.rotate((Math.random() - 0.5) * 0.15);
    ctx.strokeStyle = s.color || "#e85d2e";
    ctx.lineWidth = 2.5;
    ctx.globalAlpha = 0.7;
    var r = 8;
    ctx.beginPath();
    ctx.moveTo(-stampW / 2 + r, -stampH / 2);
    ctx.lineTo(stampW / 2 - r, -stampH / 2);
    ctx.quadraticCurveTo(stampW / 2, -stampH / 2, stampW / 2, -stampH / 2 + r);
    ctx.lineTo(stampW / 2, stampH / 2 - r);
    ctx.quadraticCurveTo(stampW / 2, stampH / 2, stampW / 2 - r, stampH / 2);
    ctx.lineTo(-stampW / 2 + r, stampH / 2);
    ctx.quadraticCurveTo(-stampW / 2, stampH / 2, -stampW / 2, stampH / 2 - r);
    ctx.lineTo(-stampW / 2, -stampH / 2 + r);
    ctx.quadraticCurveTo(-stampW / 2, -stampH / 2, -stampW / 2 + r, -stampH / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = s.color || "#1a120d";
    ctx.font = "italic 400 28px 'Instrument Serif', serif";
    ctx.textAlign = "center";
    ctx.fillText(s.name || s.id, 0, -15);
    ctx.font = "700 32px 'Geist Mono', monospace";
    ctx.fillText(`${entry.count}`, 0, 30);
    ctx.font = "700 10px 'Geist Mono', monospace";
    ctx.fillStyle = "rgba(26,18,13,0.4)";
    ctx.fillText("SETS CAUGHT", 0, 55);
    ctx.font = "700 9px 'Geist Mono', monospace";
    ctx.fillStyle = s.color || "#e85d2e";
    ctx.fillText("✓ STAMPED", 0, 80);
    ctx.restore();
  });
  if (!_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "rgba(26,18,13,0.12)";
    ctx.font = "700 72px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(26,18,13,0.45)";
  ctx.font = "700 14px 'Geist Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText("MADE WITH PLURSKY+", W / 2, H - 80);
  _drawShareMark(ctx, "plursky.com", W / 2, H - 44, {
    W,
    align: "center",
    ink: "rgba(26,18,13,0.9)"
  });
  return c;
}
async function _shareFestivalPassport(state) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  var c = await _renderFestivalPassport(state);
  if (!c) return false;
  var blob = await new Promise(r => c.toBlob(r, "image/png"));
  if (!blob) return false;
  try {
    window.plurskyHaptic?.("MEDIUM");
  } catch {}
  _incShareCount();
  var file = new File([blob], "plursky-festival-passport.png", {
    type: "image/png"
  });
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: "My Festival Passport"
      });
      return true;
    } catch {}
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "plursky-festival-passport.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function _renderFilmStrip(moments) {
  var imgs = (await _recapSources(moments, 6)).map(s => ({
    img: s.img,
    moment: s.moment
  }));
  if (!imgs.length) return null;
  var CFG = window.FESTIVAL_CONFIG || {};
  var frameW = 300,
    frameH = 420,
    sprocketR = 10,
    sprocketGap = 40;
  var filmPad = 50,
    borderW = 35;
  var W = imgs.length * frameW + (imgs.length - 1) * 20 + filmPad * 2 + borderW * 2;
  var H = frameH + borderW * 2 + filmPad * 2 + 120;
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  try {
    await document.fonts.load("italic 400 36px 'Instrument Serif'");
    await document.fonts.load("700 11px 'Geist Mono'");
  } catch {}
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, 0, W, H);
  var stripY = 60;
  var stripH = frameH + borderW * 2;
  ctx.fillStyle = "#2a1f15";
  ctx.fillRect(0, stripY, W, stripH);
  for (var x = filmPad; x < W - filmPad; x += sprocketGap) {
    ctx.fillStyle = "#1a120d";
    ctx.beginPath();
    ctx.roundRect(x, stripY + 6, 18, 12, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(x, stripY + stripH - 18, 18, 12, 3);
    ctx.fill();
  }
  imgs.forEach(({
    img,
    moment
  }, i) => {
    var x = filmPad + borderW + i * (frameW + 20);
    var y = stripY + borderW;
    ctx.fillStyle = "#0a0806";
    ctx.fillRect(x - 4, y - 4, frameW + 8, frameH + 8);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, frameW, frameH);
    ctx.clip();
    var sc = Math.max(frameW / img.width, frameH / img.height);
    var dw = img.width * sc,
      dh = img.height * sc;
    ctx.drawImage(img, x + (frameW - dw) / 2, y + (frameH - dh) / 2, dw, dh);
    ctx.restore();
    ctx.fillStyle = "rgba(232,93,46,0.7)";
    ctx.font = "700 9px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`${i + 1}A`, x + frameW / 2, y + frameH + 22);
    var artist = moment?.artistId ? (window.ARTISTS || []).find(a => a.id === moment.artistId) : null;
    if (artist) {
      ctx.fillStyle = "rgba(247,237,224,0.6)";
      ctx.font = "700 8px 'Geist Mono', monospace";
      var lines = _heroWrap(ctx, artist.name.toUpperCase(), frameW);
      lines.forEach((line, li) => ctx.fillText(line, x + frameW / 2, y - 10 - (lines.length - 1 - li) * 10));
    }
  });
  ctx.fillStyle = "#f7ede0";
  ctx.font = "italic 400 36px 'Instrument Serif', serif";
  ctx.textAlign = "left";
  ctx.fillText(`${CFG.shortName || "Festival"} Memories`, filmPad, H - 30);
  _drawShareMark(ctx, "PLURSKY+ · plursky.com", W - filmPad, H - 30, {
    W,
    align: "right"
  });
  if (!_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, stripY + stripH / 2);
    ctx.rotate(-Math.PI / 12);
    ctx.fillStyle = "rgba(247,237,224,0.2)";
    ctx.font = "700 48px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  return c;
}
async function _shareFilmStrip(moments) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  var c = await _renderFilmStrip(moments);
  if (!c) return false;
  var blob = await new Promise(r => c.toBlob(r, "image/png"));
  if (!blob) return false;
  try {
    window.plurskyHaptic?.("MEDIUM");
  } catch {}
  _incShareCount();
  var file = new File([blob], "plursky-film-strip.png", {
    type: "image/png"
  });
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: "Festival Film Strip"
      });
      return true;
    } catch {}
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "plursky-film-strip.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
async function _renderCrewComparison(myName, myState, otherName, otherArtistIds) {
  var W = 1080,
    H = 1350;
  var CFG = window.FESTIVAL_CONFIG || {};
  var c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  var ctx = c.getContext("2d");
  try {
    await document.fonts.load("italic 400 56px 'Instrument Serif'");
    await document.fonts.load("700 14px 'Geist Mono'");
  } catch {}
  ctx.fillStyle = "#1a120d";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  ctx.font = "italic 400 56px 'Instrument Serif', serif";
  ctx.textAlign = "center";
  ctx.fillText("Crew Showdown", W / 2, 120);
  ctx.font = "700 14px 'Geist Mono', monospace";
  ctx.fillStyle = "rgba(255,255,255,0.4)";
  ctx.fillText(`${(CFG.shortName || "FESTIVAL").toUpperCase()} · ${CFG.dates || ""}`, W / 2, 160);
  var mySaved = savedInLineup(myState.saved);
  var theirSaved = savedInLineup(otherArtistIds);
  var overlap = mySaved.filter(id => theirSaved.includes(id));
  var myOnly = mySaved.filter(id => !theirSaved.includes(id));
  var theirOnly = theirSaved.filter(id => !mySaved.includes(id));
  var artists = window.ARTISTS || [];
  var stages = window.STAGES || [];
  var myTopStage = _topStageFor(mySaved, artists, stages);
  var theirTopStage = _topStageFor(theirSaved, artists, stages);
  var myGem = _hiddenGemFor(mySaved, artists);
  var theirGem = _hiddenGemFor(theirSaved, artists);
  var midX = W / 2;
  var colL = W * 0.25,
    colR = W * 0.75;
  ctx.fillStyle = "#6D28D9";
  ctx.beginPath();
  ctx.arc(colL, 260, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "700 22px 'Geist Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText((myName || "ME")[0].toUpperCase(), colL, 268);
  ctx.fillStyle = "#e85d2e";
  ctx.beginPath();
  ctx.arc(colR, 260, 40, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.fillText((otherName || "THEM")[0].toUpperCase(), colR, 268);
  ctx.font = "italic 400 24px 'Instrument Serif', serif";
  ctx.fillStyle = "#f7ede0";
  ctx.fillText(myName || "Me", colL, 330);
  ctx.fillText(otherName || "Friend", colR, 330);
  var rows = [{
    label: "SETS SAVED",
    left: `${mySaved.length}`,
    right: `${theirSaved.length}`
  }, {
    label: "IN COMMON",
    left: `${overlap.length}`,
    right: `${overlap.length}`,
    highlight: true
  }, {
    label: "UNIQUE PICKS",
    left: `${myOnly.length}`,
    right: `${theirOnly.length}`
  }, {
    label: "TOP STAGE",
    left: myTopStage?.name?.toUpperCase() || "—",
    right: theirTopStage?.name?.toUpperCase() || "—"
  }, {
    label: "HIDDEN GEM",
    left: myGem || "—",
    right: theirGem || "—"
  }];
  var rowY = 400;
  rows.forEach(row => {
    ctx.fillStyle = row.highlight ? "rgba(109,40,217,0.15)" : "rgba(247,237,224,0.04)";
    ctx.fillRect(80, rowY - 25, W - 160, 60);
    ctx.fillStyle = row.highlight ? "#a78bfa" : "rgba(247,237,224,0.35)";
    ctx.font = "700 10px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(row.label, midX, rowY - 5);
    ctx.fillStyle = "#f7ede0";
    ctx.font = "700 22px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(row.left, colL, rowY + 22);
    ctx.fillText(row.right, colR, rowY + 22);
    rowY += 80;
  });
  var vsY = 260;
  ctx.fillStyle = "#1a120d";
  ctx.beginPath();
  ctx.arc(midX, vsY, 25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(247,237,224,0.2)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(midX, vsY, 25, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f7ede0";
  ctx.font = "italic 400 20px 'Instrument Serif', serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("vs", midX, vsY + 1);
  ctx.textBaseline = "alphabetic";
  if (overlap.length > 0) {
    var overlapNames = overlap.slice(0, 4).map(id => {
      var a = artists.find(x => x.id === id);
      return a?.name || id;
    });
    ctx.fillStyle = "rgba(247,237,224,0.3)";
    ctx.font = "700 10px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText(`SHARED SETS: ${overlapNames.join(" · ").toUpperCase()}${overlap.length > 4 ? ` + ${overlap.length - 4} MORE` : ""}`, W / 2, rowY + 20);
  }
  if (!_isPlusSub()) {
    ctx.save();
    ctx.translate(W / 2, H / 2 + 40);
    ctx.rotate(-Math.PI / 6);
    ctx.fillStyle = "rgba(247,237,224,0.12)";
    ctx.font = "700 64px 'Geist Mono', monospace";
    ctx.textAlign = "center";
    ctx.fillText("PLURSKY+", 0, 0);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(247,237,224,0.5)";
  ctx.font = "700 14px 'Geist Mono', monospace";
  ctx.textAlign = "center";
  ctx.fillText("MADE WITH PLURSKY+", W / 2, H - 76);
  _drawShareMark(ctx, "plursky.com", W / 2, H - 36, {
    W,
    align: "center"
  });
  return c;
}
function _topStageFor(savedIds, artists, stages) {
  var counts = new Map();
  var _loop3 = function (id) {
    var a = artists.find(x => x.id === id);
    if (!a) return 1;
    counts.set(a.stage, (counts.get(a.stage) || 0) + 1);
  };
  for (var id of savedIds) {
    if (_loop3(id)) continue;
  }
  var topId = null,
    topN = 0;
  for (var [sid, n] of counts) {
    if (n > topN) {
      topId = sid;
      topN = n;
    }
  }
  return topId ? stages.find(s => s.id === topId) : null;
}
function _hiddenGemFor(savedIds, artists) {
  var gem = null,
    lowestPop = Infinity;
  var _loop4 = function (id) {
    var a = artists.find(x => x.id === id);
    if (!a) return 1;
    var pop = a.spotifyPop ?? a.popularity ?? 50;
    if (pop < lowestPop) {
      lowestPop = pop;
      gem = a.name;
    }
  };
  for (var id of savedIds) {
    if (_loop4(id)) continue;
  }
  return gem;
}
async function _shareCrewComparison(myName, myState, otherName, otherArtistIds) {
  var gate = _canShare();
  if (!gate.allowed) {
    _showShareLimitToast();
    return false;
  }
  var c = await _renderCrewComparison(myName, myState, otherName, otherArtistIds);
  if (!c) return false;
  var blob = await new Promise(r => c.toBlob(r, "image/png"));
  if (!blob) return false;
  try {
    window.plurskyHaptic?.("MEDIUM");
  } catch {}
  _incShareCount();
  var file = new File([blob], "plursky-crew-showdown.png", {
    type: "image/png"
  });
  if (navigator.share && typeof navigator.canShare === "function" && navigator.canShare({
    files: [file]
  })) {
    try {
      await navigator.share({
        files: [file],
        title: "Crew Showdown"
      });
      return true;
    } catch {}
  }
  var url = URL.createObjectURL(blob);
  var a = document.createElement("a");
  a.href = url;
  a.download = "plursky-crew-showdown.png";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
Object.assign(window, {
  _renderCollage,
  _renderCollageGif,
  _shareCollage,
  _shareArtistCollage,
  _shareStageCollage,
  _shareNightCollage,
  _shareWeekendCollage,
  _shareCrewCollage,
  _renderRecapVideo,
  _shareRecapVideo,
  _shareScopedRecap,
  _detectBeats,
  _VIDEO_TEMPLATES,
  _shareFestivalDNA,
  _shareFestivalPassport,
  _shareFilmStrip,
  _shareCrewComparison,
  _renderFestivalYearCard,
  _shareFestivalYearCard,
  _shareCanvasAsImage,
  _shareCanvasResult,
  _shareBlobAsImage
});