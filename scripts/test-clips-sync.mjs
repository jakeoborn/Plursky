#!/usr/bin/env node
// clips/sync.js on made-up sound with known answers: a guard against breaking
// it, not a score. (The score comes from real recordings of the same songs by
// different people; see the numbers in the commit that added it.)
import { createRequire } from "node:module";
const P = createRequire(import.meta.url)("../clips/sync.js"), R = 8000;
let s = 1; const r = () => { s = s * 16807 % 2147483647; return s / 2147483647; };
let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c) { bad++; console.log("  ✗", w); } };
function song(sec, loop) {
  const x = new Float32Array(sec * R), ph = [0, 0, 0]; let f = [220, 440, 660];
  for (let i = 0; i < x.length; i++) {
    if (i % 2000 === 0 && r() < 0.8) f = f.map(() => 110 * 2 ** (Math.floor(r() * 36) / 12));
    let v = 0; for (let k = 0; k < 3; k++) { ph[k] += 2 * Math.PI * f[k] / R; v += Math.sin(ph[k]) * 0.2; }
    x[i] = v + (r() - 0.5) * Math.exp(-(i % 4000) / 400);
  }
  if (loop) for (let i = loop * R; i < x.length; i++) x[i] = x[i - loop * R];
  return x;
}
const cut = (x, a, l) => { const y = x.slice(Math.round(a * R), Math.round((a + l) * R)); for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i] * (2 + r())) + (r() - 0.5) * 0.2; return y; };
const x = song(60), at = [3, 11.5, 22.25, 30.125, 39], clips = at.map((a, i) => ({ id: i, x: cut(x, a, 14) })), noise = new Float32Array(R * 14).map(() => (r() - 0.5) * 0.5);
const got = P.line([...clips, { id: "noise", x: noise }, { id: "other", x: cut(song(40), 5, 14) }]);
at.forEach((a, i) => ok(got[i].at !== null && Math.abs(got[i].at - (a - at[0])) < 0.002, `clip ${i} lands within 2 ms: ${got[i].at}`));
ok(got[5].at === null, "noise is left out"); ok(got[6].at === null, "another song is left out");
// A pure loop fits at every repeat: saying nothing is the only right answer.
const l = song(40, 4), g = P.line([{ id: 0, x: cut(l, 5, 12) }, { id: 1, x: cut(l, 11, 12) }]); ok(g.every((c) => c.at === null), "an exact loop is not guessed at: " + JSON.stringify(g));
ok(P.line([{ id: 0, x: clips[0].x }])[0].at === null, "one clip alone has nothing to line up with");
console.log(`${bad ? "✗" : "✓"} clip sync: ${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
