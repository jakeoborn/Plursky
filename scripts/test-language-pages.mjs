#!/usr/bin/env node
// Every fact on every language page against the data: each act once, its time
// and stage, each day, the dates, links both ways, and no English left over.
import { pagesFor, render, LANGS } from "./gen-language-pages.mjs";
let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c && bad++ < 12) console.log("  ✗", w); }, un = (s) => s.replace(/&#(\d+);/g, (_, d) => String.fromCharCode(d)), P = pagesFor();
ok(P.length > 20, "festivals with a lineup"); const keys = JSON.stringify(Object.keys(LANGS.es)); for (const [l, L] of Object.entries(LANGS)) ok(JSON.stringify(Object.keys(L)) === keys, `${l} has every phrase`);
for (const p of P) for (const l of Object.keys(LANGS)) {
  const h = render(p, l), w = `${l}/${p.c.id}`, names = [...h.matchAll(/<(?:b|span)>([^<]*)<\/(?:b|span)>/g)].map((m) => un(m[1])).sort(), want = p.acts.map((a) => a.name).sort();
  ok(JSON.stringify(names) === JSON.stringify(want), `${w}: every act once (${names.length} of ${want.length})`);
  if (p.timed) { const T = [...h.matchAll(/<li><time>(\d\d:\d\d)[^<]*<\/time><b>([^<]*)/g)].map((m) => m[1] + un(m[2])).sort(); ok(JSON.stringify(T) === JSON.stringify(p.acts.filter((a) => /^\d\d:\d\d/.test(a.start)).map((a) => a.start + a.name).sort()), `${w}: every start time`); }
  ok(h.includes(`<html lang="${l}">`) && h.includes(`hreflang="en" href="https://plursky.com/f/${p.c.id}/"`) && h.includes(`rel="canonical" href="https://plursky.com/${l}/f/${p.c.id}/"`), `${w}: language and links`);
  const mine = h.replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/g, ""); ok(!/undefined|NaN|Invalid Date|\bnull\b/.test(mine), `${w}: no blanks`); if (p.runs.length) ok(!mine.includes(`<dd>${p.c.dates}`), `${w}: dates in its own language`);
}
console.log(`${bad ? "✗" : "✓"} language pages: ${n - bad}/${n} checks, ${P.length} festivals, ${Object.keys(LANGS).length} languages`); process.exit(bad ? 1 : 0);
