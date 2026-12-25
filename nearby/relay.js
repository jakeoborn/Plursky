// Friends with no signal: the rules every phone follows. Phones pass small
// sealed notes to whoever is close, and only a crew can open its own.
// The Android plugin (CrewNote.java, RelayStore.java) and the crowd simulator
// (scripts/sim-nearby.mjs) follow this file; scripts/test-nearby.mjs holds
// all three to the same bytes.
//
// A note, 41 bytes:  hops 1 | version 1 | tag 4 | time 4 | salt 3 | sealed 28
//   tag    one per person, changes every 15 minutes; only the crew can tell whose
//   time   seconds since 2026-01-01 UTC, so anyone can drop an old note
//   sealed AES-256-GCM of member 1, lat 4, lng 4, accuracy 1, stage 2 + check 16
// A relay sees no name, no crew, no place. Only hops may change on the way.
(function (root) {
  "use strict";
  var EPOCH = 1767225600, SIZE = 41, SLOT = 900;
  var LIMITS = { maxAge: 900, future: 120, maxHops: 24, hold: 6000, perMeet: 1000, crew: 32, every: 30, peerGap: 45, links: 6 };
  var te = new TextEncoder();
  function cat() { var n = 0, i; for (i = 0; i < arguments.length; i++) n += arguments[i].length; var o = new Uint8Array(n), p = 0; for (i = 0; i < arguments.length; i++) { o.set(arguments[i], p); p += arguments[i].length; } return o; }
  function u32(x) { return new Uint8Array([x >>> 24, x >>> 16 & 255, x >>> 8 & 255, x & 255]); }
  function r32(b, p) { return ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0; }
  async function keys(secret) {   // 32 random bytes shared by the crew's invite
    var S = root.crypto.subtle, k = await S.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
    var d = async function (info) { return new Uint8Array(await S.deriveBits({ name: "HKDF", hash: "SHA-256", salt: te.encode("plursky-nearby-1"), info: te.encode(info) }, k, 256)); };
    return { seal: await S.importKey("raw", await d("seal"), "AES-GCM", false, ["encrypt", "decrypt"]), tag: await S.importKey("raw", await d("tag"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]) };
  }
  async function tagAt(k, t, member) { return new Uint8Array(await root.crypto.subtle.sign("HMAC", k.tag, cat(u32(Math.floor(t / SLOT)), new Uint8Array([member])))).slice(0, 4); }
  async function seal(k, m, salt) {   // m: { member, lat, lng, acc, stage, ms }
    var t = Math.floor(m.ms / 1000) - EPOCH, head = cat(new Uint8Array([1]), await tagAt(k, t, m.member), u32(t), salt || root.crypto.getRandomValues(new Uint8Array(3)));
    var body = cat(new Uint8Array([m.member]), u32(Math.round(m.lat * 1e6)), u32(Math.round(m.lng * 1e6)), new Uint8Array([Math.min(255, Math.ceil((m.acc || 0) / 2)), (m.stage || 0) >> 8 & 255, (m.stage || 0) & 255]));
    var iv = cat(head.slice(1), new Uint8Array(1));   // tag, time and salt: 11 bytes, never reused by one phone in one second
    return cat(new Uint8Array([0]), head, new Uint8Array(await root.crypto.subtle.encrypt({ name: "AES-GCM", iv: iv, additionalData: head, tagLength: 128 }, k.seal, body)));
  }
  async function open(k, b, nowMs) {   // → the friend's place, or null for everyone else's note
    if (b.length !== SIZE || b[1] !== 1) return null; var t = r32(b, 6), mine = false; for (var q = 0; q < LIMITS.crew && !mine; q++) { var g = await tagAt(k, t, q); mine = b[2] === g[0] && b[3] === g[1] && b[4] === g[2] && b[5] === g[3]; } if (!mine) return null;
    try { var head = b.slice(1, 13), p = new Uint8Array(await root.crypto.subtle.decrypt({ name: "AES-GCM", iv: cat(head.slice(1), new Uint8Array(1)), additionalData: head, tagLength: 128 }, k.seal, b.slice(13))); } catch (e) { return null; }
    return { member: p[0], lat: (r32(p, 1) | 0) / 1e6, lng: (r32(p, 5) | 0) / 1e6, acc: p[9] * 2, stage: p[10] << 8 | p[11], ms: (t + EPOCH) * 1000, hops: b[0], ageS: nowMs == null ? null : Math.max(0, Math.round(nowMs / 1000 - t - EPOCH)) };
  }
  // The box every phone carries: the newest note per tag, so one person never
  // takes more than one place. Old, far-travelled and future notes are dropped.
  function Box(L) { this.L = L || LIMITS; this.notes = new Map(); }
  Box.prototype.add = function (b, now, own) {   // now: seconds since 2026
    if (b.length !== SIZE || b[1] !== 1) return false; var t = r32(b, 6), h = own ? 0 : b[0] + 1; if (t > now + this.L.future || now - t > this.L.maxAge || h > this.L.maxHops) return false;
    var tag = r32(b, 2), was = this.notes.get(tag); if (was && was.t >= t) { if (was.t === t && h < was.b[0]) was.b[0] = h; return false; }
    if (!was && this.notes.size >= this.L.hold) { var old = null, k = 0; this.notes.forEach(function (n, x) { if (!old || n.t < old.t) { old = n; k = x; } }); if (t <= old.t) return false; this.notes.delete(k); }
    var c = b.slice(); c[0] = h; this.notes.set(tag, { b: c, t: t }); return true;
  };
  Box.prototype.prune = function (now) { var L = this.L; this.notes.forEach(function (n, k, m) { if (now - n.t > L.maxAge) m.delete(k); }); };
  Box.prototype.have = function () { var o = new Map(); this.notes.forEach(function (n, k) { o.set(k, n.t); }); return o; };
  // What to hand over: newest first, only what is news to the other phone.
  Box.prototype.offer = function (have, max) { var a = []; this.notes.forEach(function (n, k) { var t = have && have.get(k); if (t == null || t < n.t) a.push(n); }); a.sort(function (x, y) { return y.t - x.t; }); return a.slice(0, max || this.L.perMeet).map(function (n) { return n.b; }); };
  // Words for a friend's place: how far, and how fresh.
  function words(f, me, nowMs) {
    var R = 6371000, r = Math.PI / 180, x = (f.lng - me.lng) * r * Math.cos((f.lat + me.lat) / 2 * r), y = (f.lat - me.lat) * r, m = Math.round(Math.hypot(x, y) * R), s = Math.max(0, Math.round((nowMs - f.ms) / 1000)), deg = (Math.atan2(x, y) / r + 360) % 360, fuzz = (f.acc || 0) + (me.acc || 0);
    return { metres: m, bearing: deg, text: m <= Math.max(15, fuzz) ? "Right by you" : "About " + (m < 100 ? Math.round(m / 10) * 10 : m < 1000 ? Math.round(m / 50) * 50 : (m / 1000).toFixed(1).replace(".0", "")) + (m < 1000 ? " m" : " km"), fresh: s < 45 ? "just now" : s < 3600 ? Math.max(1, Math.round(s / 60)) + " min ago" : "over an hour ago", stale: s > 300 };
  }
  root.PlurskyNearby = { EPOCH: EPOCH, SIZE: SIZE, LIMITS: LIMITS, keys: keys, seal: seal, open: open, Box: Box, words: words, tagAt: tagAt };
})(typeof window !== "undefined" ? window : globalThis);
