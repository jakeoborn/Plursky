// Reads when (and, if the phone left it in, where) a photo was taken. On this
// device only: the file is never sent anywhere. Returns { t: "YYYY-MM-DDTHH:MM",
// gps: [lat, lng] | null } on the camera's own clock, or null when the photo
// does not say. A file's save date is not a photo date, so it is never used.
(function (root) {
  "use strict";
  function parseTiff(v, o) {
    var le = v.getUint16(o) === 0x4949; if (!le && v.getUint16(o) !== 0x4d4d) return null;
    var u16 = function (p) { return v.getUint16(p, le); }, u32 = function (p) { return v.getUint32(p, le); };
    if (u16(o + 2) !== 42) return null;
    var dir = function (off) {
      var m = {}, p = o + off, n = u16(p);
      for (var i = 0; i < n && p + 14 + i * 12 <= v.byteLength; i++) { var q = p + 2 + i * 12; m[u16(q)] = { type: u16(q + 2), n: u32(q + 4), at: q + 8 }; }
      return m;
    };
    var str = function (e) { if (!e) return ""; var p = e.n > 4 ? o + u32(e.at) : e.at, s = ""; for (var i = 0; i < e.n && p + i < v.byteLength; i++) { var c = v.getUint8(p + i); if (!c) break; s += String.fromCharCode(c); } return s; };
    var deg = function (e) { if (!e || e.n !== 3) return null; var p = o + u32(e.at), r = function (k) { var d = u32(p + k * 8 + 4); return d ? u32(p + k * 8) / d : 0; }; return r(0) + r(1) / 60 + r(2) / 3600; };
    var ifd0 = dir(u32(o + 4)), ex = ifd0[0x8769] ? dir(u32(ifd0[0x8769].at)) : {}, gp = ifd0[0x8825] ? dir(u32(ifd0[0x8825].at)) : null;
    var m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(str(ex[0x9003]) || str(ex[0x9004]));
    if (!m || +m[1] < 1995) return null;
    var gps = null;
    if (gp && gp[2] && gp[4]) { var la = deg(gp[2]), lo = deg(gp[4]); if (la != null && lo != null && (la || lo)) gps = [/S/i.test(str(gp[1])) ? -la : la, /W/i.test(str(gp[3])) ? -lo : lo]; }
    return { t: m[1] + "-" + m[2] + "-" + m[3] + "T" + m[4] + ":" + m[5], gps: gps };
  }
  function parse(buf) {
    var b = new Uint8Array(buf), v = new DataView(buf);
    for (var i = 0; i < b.length - 14; i++) {      // "Exif\0\0" in a JPEG's APP1 or a HEIC's Exif item
      if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && b[i + 4] === 0 && b[i + 5] === 0) {
        try { var r = parseTiff(v, i + 6); if (r) return r; } catch (e) {}
      }
    }
    return null;
  }
  async function read(file) {
    var head = await file.slice(0, 262144).arrayBuffer(), r = parse(head);
    // A HEIC can keep its Exif further in; a JPEG never does.
    if (!r && file.size > 262144 && !/jpe?g$/i.test(file.type || file.name)) r = parse(await file.slice(0, 3e6).arrayBuffer());
    return r;
  }
  var R = 6371, rad = Math.PI / 180;
  function km(a, b) { var x = Math.sin((b[0] - a[0]) * rad / 2), y = Math.sin((b[1] - a[1]) * rad / 2); return 2 * R * Math.asin(Math.sqrt(x * x + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * y * y)); }
  // Which festival days a photo could be from. rows: [{ id, days: [{ d, date }], gps, km, roll }].
  // With a location: only festivals within reach of it. Without: every festival
  // that ran that day, marked unsure, for the person to confirm.
  function place(p, rows) {
    var t = Date.parse(p.t + ":00Z") / 60000, out = [];
    rows.forEach(function (e) {
      e.days.forEach(function (x) {
        var base = Date.parse(x.date + "T00:00:00Z") / 60000, from = base + 8 * 60, to = base + 1440 + (e.roll == null ? 6 : e.roll) * 60;
        if (t < from || t >= to) return;
        // The small hours belong to the night before, not to the day that starts.
        if (p.gps && e.gps) { if (km(p.gps, e.gps) <= Math.max(3, (e.km || 1) * 2)) out.push({ id: e.id, d: x.d, at: t, sure: true }); }
        else if (!p.gps) out.push({ id: e.id, d: x.d, at: t, sure: false });
      });
    });
    return out;
  }
  root.PlurskyPhotos = { parse: parse, read: read, place: place, km: km };
})(typeof window !== "undefined" ? window : globalThis);
