// "Did we cross paths?": the matching, the link format and nothing else.
// Pure (no DOM, no network), so scripts/test-crossed.mjs runs this same file.
//
// A person is { name, sets: [{ e: editionId, s: setId }], days: [{ e, d }] }:
// the sets they say they saw and the festival days they say they were there.
// "You were both here" is only ever said about one set both people picked.
(function (root) {
  "use strict";
  var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  // 30-bit id for an edition or set id, as 5 characters. Ids, not positions:
  // an edition file that gains a set must not change what an old link means.
  function code(s) {
    var h = 2166136261, i;
    for (i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = h >>> 0;
    var out = "";
    for (i = 0; i < 5; i++) { out += B64[h & 63]; h = h >>> 6; }
    return out;
  }
  var DAY = "123456789abcdefghijklmnopqrstuvwxyz";
  var MAX_NAME = 24, MAX_ED = 60, MAX_SETS = 400;
  function cleanName(n) { return String(n || "").replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME); }

  // #1.<name>.<edition><set><set>…~<days>.<edition>…
  function encode(p) {
    var by = {}, order = [];
    var ed = function (e) { if (!by[e]) { by[e] = { s: [], d: [] }; order.push(e); } return by[e]; };
    p.sets.forEach(function (x) { ed(x.e).s.push(code(x.s)); });
    p.days.forEach(function (x) { ed(x.e).d.push(x.d); });
    return "1." + encodeURIComponent(cleanName(p.name)).replace(/\./g, "%2E") + order.map(function (e) {
      var d = by[e].d.filter(function (v, i, a) { return a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });
      return "." + code(e) + by[e].s.join("") + (d.length ? "~" + d.map(function (n) { return DAY[n - 1] || ""; }).join("") : "");
    }).join("");
  }
  // → { name, editions: [{ code, sets: [code], days: [n] }] } or null. A link is
  // text from someone else: anything that does not fit the shape is refused.
  function decode(str) {
    var parts = String(str || "").replace(/^#/, "").split(".");
    if (parts[0] !== "1" || parts.length < 3 || parts.length > MAX_ED + 2) return null;
    var name; try { name = cleanName(decodeURIComponent(parts[1])); } catch (e) { return null; }
    var out = [], n = 0;
    for (var i = 2; i < parts.length; i++) {
      var m = /^([A-Za-z0-9_-]{5})((?:[A-Za-z0-9_-]{5})*)(?:~([1-9a-z]+))?$/.exec(parts[i]);
      if (!m) return null;
      var sets = m[2] ? m[2].match(/.{5}/g) : [];
      n += sets.length; if (n > MAX_SETS) return null;
      out.push({ code: m[1], sets: sets, days: (m[3] || "").split("").filter(Boolean).map(function (c) { return DAY.indexOf(c) + 1; }) });
    }
    return { name: name, editions: out };
  }

  function minutes(t, roll) {
    var m = /^(\d{1,2}):(\d{2})/.exec(t || ""); if (!m) return null;
    var h = +m[1]; if (h < (roll == null ? 6 : roll)) h += 24;
    return h * 60 + +m[2];
  }
  // One edition file → { id, sets: Map(setId → set), byCode, days }. Times are
  // minutes on the festival's own clock, counted from 1970 so days compare.
  function index(ed) {
    var stages = {}, artists = {}, days = {}, out = { id: ed.id, festivalId: ed.festivalId, name: ed.name, year: ed.year, sets: {}, byCode: {}, list: [], days: ed.days || [] };
    (ed.stages || []).forEach(function (s) { stages[s.id] = s.name; });
    (ed.artists || []).forEach(function (a) { artists[a.id] = a; });
    out.days.forEach(function (d) { days[d.day] = d; });
    (ed.sets || []).forEach(function (s) {
      var d = days[s.day], a = artists[s.artistId]; if (!d || !a) return;
      var base = Date.parse(d.date + "T00:00:00Z") / 60000, st = minutes(s.start, ed.rolloverHour), en = minutes(s.end, ed.rolloverHour);
      if (st != null && en != null && en < st) en += 1440;
      var x = { id: s.id, e: ed.id, festivalId: ed.festivalId, edition: ed.name, year: ed.year, day: s.day, date: d.date, dayLabel: d.label || "", stageId: s.stageId || null, stage: stages[s.stageId] || "", artist: a.name, keys: a.performers && a.performers.length ? a.performers : [a.key].filter(Boolean), start: st == null ? null : base + st, end: st == null || en == null ? null : base + en, clock: s.start || null };
      out.sets[s.id] = x; out.byCode[code(s.id)] = x; out.list.push(x);
    });
    out.list.sort(function (a, b) { return a.day - b.day || (a.start == null) - (b.start == null) || a.start - b.start || (a.stage < b.stage ? -1 : 1); });
    return out;
  }
  // decoded link + { editionCode: index } → { name, sets: [set], days: [{ e, d }] }
  function resolve(link, byCode) {
    var sets = [], days = [], missing = 0;
    link.editions.forEach(function (b) {
      var ix = byCode[b.code]; if (!ix) { missing++; return; }
      b.sets.forEach(function (c) { if (ix.byCode[c]) sets.push(ix.byCode[c]); else missing++; });
      b.days.forEach(function (d) { var x = ix.days.find(function (y) { return y.day === d; }); if (x) days.push({ e: ix.id, festivalId: ix.festivalId, edition: ix.name, year: ix.year, d: d, date: x.date, dayLabel: x.label || "" }); });
    });
    return { name: link.name, sets: sets, days: days, missing: missing };
  }

  var gapOf = function (a, b) {   // minutes between two timed sets; 0 when they overlap
    if (a.start == null || b.start == null) return null;
    var ae = a.end == null ? a.start : a.end, be = b.end == null ? b.start : b.end;
    return Math.max(0, a.start - be, b.start - ae);
  };
  // The best true thing to say about two people, and how many times it is true.
  // kind: together | stage | sametime | sameday | sameedition | artist | festival | samedate | none
  function match(A, B) {
    var both = [], pairs = [], i, j, a, b;
    var seen = {};
    for (i = 0; i < A.sets.length; i++) for (j = 0; j < B.sets.length; j++) {
      a = A.sets[i]; b = B.sets[j];
      if (a.id === b.id) { if (!seen[a.id]) { seen[a.id] = 1; both.push(a); } } else pairs.push([a, b]);
    }
    var byDate = function (x, y) { return (x.date < y.date ? -1 : x.date > y.date ? 1 : 0) || (x.start || 0) - (y.start || 0); };
    if (both.length) { both.sort(byDate); return { kind: "together", a: both[0], b: both[0], count: both.length, all: both }; }
    var best = function (list, score) { return list.length ? list.slice().sort(function (p, q) { return score(p) - score(q); })[0] : null; };
    var sameDay = pairs.filter(function (p) { return p[0].e === p[1].e && p[0].day === p[1].day; });
    var stage = sameDay.filter(function (p) { return p[0].stageId && p[0].stageId === p[1].stageId && gapOf(p[0], p[1]) != null; });
    var g = function (p) { return gapOf(p[0], p[1]); };
    var s = best(stage, g);
    if (s && g(s) <= 180) return { kind: "stage", a: s[0], b: s[1], gap: Math.round(g(s)), count: stage.length };
    var over = sameDay.filter(function (p) { return p[0].stageId && p[1].stageId && p[0].stageId !== p[1].stageId && p[0].end != null && p[1].end != null && g(p) === 0 && Math.min(p[0].end, p[1].end) > Math.max(p[0].start, p[1].start); });
    if (over.length) { over.sort(function (p, q) { return byDate(p[0], q[0]); }); s = over[0]; return { kind: "sametime", a: s[0], b: s[1], at: Math.max(s[0].start, s[1].start), count: over.length }; }
    // Days: from the ticked days and from the sets themselves.
    var dayOf = function (P) {
      var m = {}; P.days.forEach(function (d) { m[d.e + "|" + d.d] = d; });
      P.sets.forEach(function (x) { var k = x.e + "|" + x.day; if (!m[k]) m[k] = { e: x.e, festivalId: x.festivalId, edition: x.edition, year: x.year, d: x.day, date: x.date, dayLabel: x.dayLabel }; });
      return Object.keys(m).map(function (k) { return m[k]; }).sort(byDate);
    };
    var da = dayOf(A), db = dayOf(B), dp = [];
    da.forEach(function (x) { db.forEach(function (y) { dp.push([x, y]); }); });
    var days = dp.filter(function (p) { return p[0].e === p[1].e && p[0].d === p[1].d; });
    if (days.length) return { kind: "sameday", a: days[0][0], b: days[0][1], count: days.length };
    var ap = Math.abs, gapDays = function (p) { return ap(Date.parse(p[0].date) - Date.parse(p[1].date)) / 864e5; };
    var eds = dp.filter(function (p) { return p[0].e === p[1].e; });
    if (eds.length) { s = best(eds, gapDays); return { kind: "sameedition", a: s[0], b: s[1], gapDays: Math.round(gapDays(s)), count: 1 }; }
    var dates = dp.filter(function (p) { return p[0].date === p[1].date; });
    var arts = pairs.filter(function (p) { return p[0].keys.some(function (k) { return p[1].keys.indexOf(k) >= 0; }); });
    if (arts.length) { s = best(arts, gapDays); return { kind: "artist", a: s[0], b: s[1], gapDays: Math.round(gapDays(s)), count: arts.length }; }
    var fest = dp.filter(function (p) { return p[0].festivalId === p[1].festivalId; });
    if (fest.length) { s = best(fest, gapDays); return { kind: "festival", a: s[0], b: s[1], gapYears: ap(s[0].year - s[1].year), count: fest.length }; }
    if (dates.length) return { kind: "samedate", a: dates[0][0], b: dates[0][1], count: dates.length };
    if (dp.length) { s = best(dp, gapDays); return { kind: "none", a: s[0], b: s[1], gapDays: Math.round(gapDays(s)), count: 0 }; }
    return { kind: "none", a: null, b: null, count: 0 };
  }

  // ── Words. One place, so the page, the film and the image agree. ──────────
  function clock(min) { var m = ((min % 1440) + 1440) % 1440, h = Math.floor(m / 60), n = m % 60; return (h % 12 || 12) + (n ? ":" + (n < 10 ? "0" : "") + n : "") + (h < 12 ? " AM" : " PM"); }
  function dateWords(ymd, short) { return new Date(ymd + "T12:00:00Z").toLocaleDateString("en-US", short ? { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" } : { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }); }
  function span(min) { if (min < 60) return min + (min === 1 ? " minute" : " minutes"); var h = Math.floor(min / 60), m = min % 60; return h + (h === 1 ? " hour" : " hours") + (m ? " " + m + " min" : ""); }
  function long(days) { if (days < 60) return days + (days === 1 ? " day" : " days"); if (days < 700) return Math.round(days / 30.44) + " months"; return Math.round(days / 365.25) + " years"; }
  function words(r, me, them) {
    var a = r.a, b = r.b; them = them || "They";
    switch (r.kind) {
      case "together": return { yes: true, head: "You were both here.", big: a.artist, line: [a.stage, a.edition].filter(Boolean).join(", "), when: dateWords(a.date) + (a.start != null ? ", " + clock(a.start) : ""), more: r.count > 1 ? "And at " + (r.count - 1) + " more " + (r.count === 2 ? "set" : "sets") + " together." : "" };
      case "stage": return { head: r.gap ? "Same stage. " + span(r.gap) + " apart." : "Same stage. One left as the other arrived.", big: a.stage, line: "You saw " + a.artist + ". " + them + " saw " + b.artist + ".", when: a.edition + ", " + dateWords(a.date), more: "" };
      case "sametime": return { head: "Same festival, same minute, two stages.", big: clock(r.at), line: "You were at " + a.stage + " for " + a.artist + ". " + them + (them === "They" ? " were" : " was") + " at " + b.stage + " for " + b.artist + ".", when: a.edition + ", " + dateWords(a.date), more: "" };
      case "sameday": return { head: "Same festival, same day.", big: a.edition, line: "You were both inside the same gates.", when: dateWords(a.date), more: r.count > 1 ? "On " + r.count + " days." : "" };
      case "sameedition": return { head: "Same festival. " + long(r.gapDays) + " apart.", big: a.edition, line: "You were there on " + dateWords(a.date, true) + ". " + them + (them === "They" ? " were" : " was") + " there on " + dateWords(b.date, true) + ".", when: "", more: "" };
      case "artist": return { head: "Same artist. " + (r.gapDays ? long(r.gapDays) + " apart." : "Same day, two festivals."), big: a.artist, line: "You at " + a.edition + ". " + them + " at " + b.edition + ".", when: "", more: "" };
      case "festival": return { head: "Same festival. " + (r.gapYears === 1 ? "One year" : r.gapYears + " years") + " apart.", big: String(a.edition).replace(/\s+\d{4}$/, ""), line: "You in " + a.year + ". " + them + " in " + b.year + ".", when: "", more: "" };
      case "samedate": return { head: "Same day, two festivals.", big: dateWords(a.date, true), line: "You at " + a.edition + ". " + them + " at " + b.edition + ".", when: "", more: "" };
      default: return a ? { head: "You never crossed paths.", big: "Yet.", line: "The closest you came was " + long(r.gapDays) + " apart: you at " + a.edition + ", " + (them === "They" ? "they" : them) + " at " + b.edition + ".", when: "", more: "" }
        : { head: "Not enough to go on yet.", big: "Add a set", line: "Pick a few sets you saw and try again.", when: "", more: "" };
    }
  }
  root.PlurskyCrossed = { code: code, encode: encode, decode: decode, index: index, resolve: resolve, match: match, words: words, clock: clock, dateWords: dateWords, span: span, cleanName: cleanName };
})(typeof window !== "undefined" ? window : globalThis);
