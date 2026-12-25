// Reads a festival timetable off any web page, with no rules for any one site.
// The function runs inside the page (Playwright page.evaluate, scripts off or
// on). It looks for the shape every timetable has: many small blocks that each
// hold a clock time and a name, sitting under labels that name a stage or a
// day. It returns what it read and its doubts; it never fills a gap.
//
//   readTimetable({ year }) → { sets: [{ name, stage, day, start, end }], doubts: [], ok }
export function readTimetable(opt = {}) {
  const T1 = String.raw`(?:[01]?\d|2[0-4])(?:\s?[:.h]\s?[0-5]\d)?\s?(?:[ap]\.?\s?m\.?)|(?:[01]?\d|2[0-4])\s?[:.h]\s?[0-5]\d(?:\s?h(?:rs)?\b)?|noon|midnight`;
  const TIME = new RegExp(`(?:^|[^\\d.:])(${T1})(?![\\d:])`, "gi"), DASH = /^\s*(?:-|–|—|to|until|till|>|→|\/)\s*$/i;
  const DAY = /\b(mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b|\bday\s*(?:\d|one|two|three|four)\b|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+\d{1,2}\b|\b\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i;
  const JUNK = /^(?:tickets?|buy|more|info|read more|details|share|add|remove|save|favou?rite|like|menu|home|lineup|line-up|schedule|set times?|times?|stage|stages|filter|search|all|live|dj set|close|open|new|subject to change|tba|tbd|start|end|artist|name|vs\.?|b2b|presents|map|print|download|\W*|\d{1,4})$/i;
  const clean = (s) => String(s || "").replace(/[\s\u00a0\u200b]+/g, " ").trim();
  function mins(s) {
    const t = s.toLowerCase().replace(/\s|\./g, (c) => c === "." ? ":" : ""); if (t === "noon") return 720; if (t === "midnight") return 1440;
    const m = t.match(/^(\d{1,2})(?:[:h](\d\d))?:?([ap])?/); if (!m) return null; let h = +m[1]; const n = +(m[2] || 0); if (h > 24 || n > 59) return null; if (m[3]) { if (h > 12) return null; h = h % 12 + (m[3] === "p" ? 12 : 0); } return h % 24 * 60 + n;
  }
  const times = (s) => { const o = []; let m; TIME.lastIndex = 0; while ((m = TIME.exec(s))) { const v = mins(m[1]); if (v !== null) { const i = m.index + m[0].length - m[1].length; o.push({ v, i, j: i + m[1].length, mer: /[ap]\.?\s?m|noon|midnight/i.test(m[1]) }); } } return o; };
  const strip = (s) => clean(clean(s.replace(new RegExp(T1, "gi"), " ")).replace(/[\s\-–—|•·:,\/(\[]+$/g, "").replace(/^[\s\-–—|•·:,)\]\/]+/g, "").replace(/^([^(]*)\)$/, "$1").replace(/\(\s*\)$/, ""));

  // Every piece of text, in page order.
  const L = [], skip = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|OPTION|BUTTON|IFRAME|HEAD|NAV|FOOTER)$/;
  (function walk(e) { for (const c of e.childNodes) { if (c.nodeType === 3) { const s = clean(c.nodeValue); if (s) L.push({ s, e: c.parentElement, i: L.length, t: times(s) }); } else if (c.nodeType === 1 && !skip.test(c.tagName.toUpperCase())) { if (c.tagName === "TIME" && !clean(c.textContent) && c.getAttribute("datetime")) { const s = (c.getAttribute("datetime").match(/T(\d\d:\d\d)/) || [])[1]; if (s) L.push({ s, e: c, i: L.length, t: times(s) }); } walk(c); } } })(document.body || document.documentElement);
  const doubts = [], none = (d) => ({ sets: [], doubts: [d], ok: false }); const timed = L.filter((l) => l.t.length); if (timed.length < 5) return none("no timetable on this page");
  const first = new Map(), last = new Map(); for (const l of L) for (let e = l.e; e; e = e.parentElement) { if (!first.has(e)) first.set(e, l.i); last.set(e, l.i); }
  const inside = (e) => L.slice(first.get(e), last.get(e) + 1), sig = (e) => e.tagName + "." + [...e.classList].filter((c) => !/\d{2,}|active|first|last|odd|even|current|selected/i.test(c)).sort().join(".");
  const isName = (s) => { const n = strip(s); return n.length > 0 && n.length < 90 && !JUNK.test(n) && !/^https?:/.test(n) && /[\p{L}\p{N}]/u.test(n); };

  // The smallest block around each time that also holds a name.
  const blocks = new Map(); for (const l of timed) { let e = l.e; for (let k = 0; e && k < 7; k++, e = e.parentElement) if (inside(e).some((x) => isName(x.s))) break; if (e && e !== document.body) { if (!blocks.has(e)) blocks.set(e, []); blocks.get(e).push(l); } }
  const kinds = new Map(); for (const [e, ls] of blocks) { const n = ls.reduce((a, l) => a + l.t.length, 0); if (n > 2 || last.get(e) - first.get(e) > 14) continue; const k = sig(e); if (!kinds.has(k)) kinds.set(k, []); kinds.get(k).push(e); }
  const best = [...kinds.entries()].sort((a, b) => b[1].length - a[1].length)[0]; if (!best || best[1].length < 5) return none("no repeating block with a time and a name");
  let units = best[1]; for (const [k, es] of kinds) if (k !== best[0] && k.split(".")[0] === best[0].split(".")[0] && es.length >= 3 && es[0].parentElement && units.some((u) => sig(u.parentElement) === sig(es[0].parentElement))) units = units.concat(es);
  const U = new Set(units); units = units.filter((u) => { for (let e = u.parentElement; e; e = e.parentElement) if (U.has(e)) return false; return true; }).sort((a, b) => first.get(a) - first.get(b));

  // Inside a block: which text is the name. Judged by place, the same for all.
  const rows = units.map((u) => { const ls = inside(u), nm = ls.filter((l) => isName(l.s)), ts = ls.flatMap((l) => l.t.map((t) => ({ ...t, l }))); return { u, ls, nm, ts }; }).filter((r) => r.nm.length && r.ts.length);
  const where = (l, u) => { const p = []; for (let e = l.e; e && e !== u; e = e.parentElement) p.push(sig(e)); return p.join("<") || "self"; };
  const tally = new Map(); for (const r of rows) { const seen = new Set(); for (const l of r.nm) { const k = where(l, r.u); if (seen.has(k)) continue; seen.add(k); const v = tally.get(k) || { n: 0, set: new Set(), head: 0 }; v.n++; v.set.add(strip(l.s).toLowerCase()); if (/(^|<)(H[1-6]|A|STRONG|B)\b/.test(k) || /name|artist|title|act/i.test(k)) v.head++; tally.set(k, v); } }
  const nameAt = [...tally.entries()].sort((a, b) => (b[1].n / rows.length + b[1].set.size / rows.length * 1.5 + (b[1].head ? 0.4 : 0)) - (a[1].n / rows.length + a[1].set.size / rows.length * 1.5 + (a[1].head ? 0.4 : 0)))[0][0];
  // Other text in the block that takes few values across the page is its stage or day.
  const extra = [...tally.entries()].filter(([k, v]) => k !== nameAt && v.n > rows.length * 0.8 && v.set.size > 1 && v.set.size <= Math.max(3, Math.min(25, rows.length / 3)));
  const read = rows.map((r) => {
    const n = r.nm.filter((l) => where(l, r.u) === nameAt), name = clean((n.length ? n : r.nm.slice(0, 1)).map((l) => strip(l.s)).join(" ")); let stage = null, day = null;
    for (const [k] of extra) { const x = r.nm.find((l) => where(l, r.u) === k); if (!x) continue; if (DAY.test(x.s)) day = day || x.s; else stage = stage || strip(x.s); }
    const a = r.ts[0], b = r.ts[1]; return { u: r.u, name, stage, day, a: a.v, b: b ? b.v : null, mer: r.ts.some((t) => t.mer) };
  });

  // Labels above the blocks: climb until a block's box splits the page into a
  // few groups, and read the text in the group that is in no block.
  const own = new Map(); for (const r of read) for (let e = r.u.parentElement; e; e = e.parentElement) own.set(e, (own.get(e) || 0) + 1);
  const all = read.length, inUnit = new Uint8Array(L.length); for (const u of units) inUnit.fill(1, first.get(u), last.get(u) + 1);
  for (const r of read) {
    const labels = []; let from = first.get(r.u);
    for (let e = r.u.parentElement, k = 0; e && k < 12; k++, e = e.parentElement) {
      const lo = first.get(e); let got = null; for (let i = from - 1; i >= lo; i--) { if (inUnit[i]) continue; const s = strip(L[i].s); if (L[i].t.length && !DAY.test(L[i].s)) continue; if (!isName(L[i].s) || s.length > 60) continue; const h = /^H[1-6]$/.test(L[i].e.tagName) || !!L[i].e.closest("h1,h2,h3,h4,h5,h6,th,caption"); if (!got || (h && !got.h)) got = { s: L[i].s, h, n: own.get(e), e }; if (h) break; }
      const id = [e.id, e.getAttribute("data-stage"), e.getAttribute("data-day"), e.getAttribute("aria-label"), e.getAttribute("data-name"), e.getAttribute("title")].filter(Boolean); if (got) labels.push(got); for (const s of id) labels.push({ s, attr: true, n: own.get(e), e }); from = lo; if (own.get(e) === all && labels.some((l) => !l.attr)) break;
    }
    r.labels = labels;
  }
  // A stage label covers part of the page and has few blocks per value.
  for (const r of read) { for (const l of r.labels) { const d = DAY.test(l.s) && l.s.length < 60; if (d && !r.day) r.day = l.s; else if (!d && !l.attr && !r.stage && l.n >= 1 && (l.n < all || all < 14)) { r.stage = strip(l.s); } } }
  if (read.filter((r) => r.stage).length < read.length * 0.5) for (const r of read) { const l = r.labels.find((x) => x.attr && !DAY.test(x.s) && x.n < all && /[a-z]{3}/i.test(x.s)); if (!r.stage && l) r.stage = clean(l.s.replace(/[-_]+/g, " ")); }
  // A table: the column's head is the stage.
  for (const r of read) { const td = r.u.closest("td"); if (!td) continue; const tb = td.closest("table"), h = tb && tb.rows[0] && tb.rows[0].cells[td.cellIndex]; if (h && !tb.querySelector("[colspan]:not([colspan='1'])") && isName(h.textContent) && !times(h.textContent).length && tb.rows[0].cells.length > 2) r.stage = strip(clean(h.textContent)); }

  // Clock times into a festival night: 1 AM belongs to the evening before.
  const night = (m) => (m < (opt.rollover ?? 8) * 60 ? m + 1440 : m), fmt = (m) => m === null ? null : `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const mer = read.filter((r) => r.mer).length > read.length * 0.3; if (!mer && !read.some((r) => r.a >= 780)) { if (read.every((r) => r.a >= 60 && r.a < 780)) { for (const r of read) { r.a = r.a < 660 ? r.a + 720 : r.a; if (r.b !== null) r.b = (r.b < 660 ? r.b + 720 : r.b); } doubts.push("times have no AM or PM; read as afternoon and evening"); } }
  const seen = new Set(), sets = []; for (const r of read) { const k = [r.name.toLowerCase(), r.stage, r.day, r.a].join("|"); if (seen.has(k)) continue; seen.add(k); sets.push({ name: r.name, stage: r.stage, day: r.day ? clean(r.day) : null, start: fmt(r.a), end: fmt(r.b), n: night(r.a), m: r.b === null ? null : night(r.b) }); }
  // Many pages print the timetable twice, by stage and again by time. The second
  // view piles every stage under one label. A pile is where sets overlap; what it
  // repeats from a clean group is dropped, and nothing else.
  const groups = () => { const g = new Map(); for (const s of sets) { const k = s.stage + "|" + s.day; if (!g.has(k)) g.set(k, []); g.get(k).push(s); } return g; };
  const over = (v) => { const o = [...v].sort((a, b) => a.n - b.n); let c = 0; for (let i = 1; i < o.length; i++) if (o[i].n === o[i - 1].n || (o[i - 1].m !== null && o[i - 1].m > o[i].n + 10)) c++; return c; };
  { const g = groups(), id = (s) => s.name.toLowerCase() + "|" + s.start, held = new Map(); for (const [k, v] of g) if (!over(v)) for (const s of v) held.set(id(s), k);
    for (let round = 0; round < 3; round++) for (const [k, v] of g) if (over(v)) { const keep = v.filter((s) => !held.has(id(s))); if (keep.length < v.length) { for (const s of v) if (!keep.includes(s)) sets.splice(sets.indexOf(s), 1); g.set(k, keep); if (!over(keep)) for (const s of keep) held.set(id(s), k); } } }
  // Doubts: anything a careful person would stop at.
  const noStage = sets.filter((s) => !s.stage).length; if (noStage) doubts.push(`${noStage} sets have no stage`);
  const by = new Map(); for (const s of sets) { const k = s.stage + "|" + s.day; if (!by.has(k)) by.set(k, []); by.get(k).push(s); } let clash = 0, back = 0; for (const v of by.values()) { const o = [...v].sort((a, b) => a.n - b.n); for (let i = 1; i < o.length; i++) { if (o[i].n === o[i - 1].n || (o[i - 1].m !== null && o[i - 1].m > o[i].n + 10)) clash++; } for (const s of v) if (s.m !== null && s.m <= s.n) back++; }
  if (clash) doubts.push(`${clash} sets overlap on one stage`); if (back) doubts.push(`${back} sets end before they start`); if (by.size === sets.length && sets.length > 6) doubts.push("every set has its own stage: labels were misread");
  if (new Set(sets.map((s) => s.name.toLowerCase())).size < sets.length * 0.5) doubts.push("most names repeat"); const years = [...new Set((document.title + " " + (document.body?.textContent || "").slice(0, 200000)).match(/\b20[012]\d\b/g) || [])]; if (opt.year && years.length && !years.includes(String(opt.year))) doubts.push(`the page never says ${opt.year}`);
  return { sets: sets.map(({ n, m, ...s }) => s), doubts, ok: !doubts.length && sets.length >= 5, blocks: best[0], nameAt };
}
