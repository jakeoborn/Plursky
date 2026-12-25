#!/usr/bin/env node
// The timetable reader on four page shapes with known answers, and on pages it
// must refuse. Made-up pages: a guard against breaking it, not its score.
import fs from "node:fs"; import { createRequire } from "node:module"; import { readTimetable } from "./lib/read-timetable.mjs";
const { chromium } = createRequire(import.meta.url)("playwright"), exe = "/opt/pw-browsers/chromium", b = await chromium.launch(fs.existsSync(exe) ? { executablePath: exe } : {}), p = await b.newPage(); let n = 0, bad = 0; const ok = (c, w) => { n++; if (!c) { bad++; console.log("  ✗", w); } };
const D = { "North Stage": [["Alma Reyes", "17:00", "18:00"], ["Low Tide (Live)", "18:00", "19:15"], ["Kite & Co", "19:15", "20:30"], ["999999999", "00:30", "02:00"]], "River Tent": [["DJ Oso", "17:30", "18:45"], ["Vela b2b Moss", "18:45", "20:00"], ["Ünder", "22:00", "23:30"], ["Pale Blue", "23:30", "00:45"]] };
const ap = (t) => { const [h, m] = t.split(":").map(Number); return `${(h + 11) % 12 + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; }, esc = (s) => s.replace(/&/g, "&amp;"), E = Object.entries(D), want = E.flatMap(([s, v]) => v.map((x) => [x[0], s, x[1], x[2]].join("|"))).sort();
const read = async (h) => { await p.setContent(`<title>Fair 2026</title><nav><a>Tickets</a></nav><h1>Set times 2026</h1>${h}<footer>Doors 4:00 PM</footer>`); return p.evaluate(`(${readTimetable})({ year: 2026 })`); }, flat = (r) => r.sets.map((s) => [s.name, s.stage, s.start, s.end].join("|")).sort();
const cards = E.map(([s, v]) => `<section><h2>${s}</h2>${v.map(([a, x, y]) => `<div class="set"><h4>${esc(a)}</h4><p>${ap(x)} - ${ap(y)}</p></div>`).join("")}</section>`).join(""), all = `<section><h2>By time</h2>${E.flatMap(([, v]) => v).map(([a, x, y]) => `<div class="set"><h4>${esc(a)}</h4><p>${ap(x)} - ${ap(y)}</p></div>`).join("")}</section>`;
const shapes = {
  "cards under a stage heading": cards,
  "the same timetable twice": cards + all,
  "24-hour list": E.map(([s, v]) => `<div class="stage"><h3>${s}</h3><ul>${v.map(([a, x, y]) => `<li><time>${x}</time><span>–</span><time>${y}</time> <strong>${esc(a)}</strong></li>`).join("")}</ul></div>`).join(""),
  "stage printed in each block": E.flatMap(([s, v]) => v.map(([a, x, y]) => `<article class="ev"><h3>${esc(a)}</h3><span class="when">${ap(x)} – ${ap(y)}</span><span class="where">${s}</span></article>`)).join(""),
};
for (const [k, h] of Object.entries(shapes)) { const r = await read(h), g = flat(r); ok(JSON.stringify(g) === JSON.stringify(want), `${k}: ${g.filter((x) => !want.includes(x)).slice(0, 2)} / missing ${want.filter((x) => !g.includes(x)).slice(0, 2)}`); ok(r.ok, `${k}: sure of it: ${r.doubts}`); }
ok(!(await read("<p>Lineup coming soon</p>")).ok, "no timetable: refuses"); ok(!(await read(all)).ok, "no stages: refuses"); ok(!(await read(cards.replace(/6:00 PM - 7:15 PM/, "5:15 PM - 7:15 PM"))).ok, "two acts at once on one stage: refuses");
await p.setContent(`<title>Fair 2025</title>${cards}`); ok(!(await p.evaluate(`(${readTimetable})({ year: 2026 })`)).ok, "last year's page: refuses");
await b.close(); console.log(`${bad ? "✗" : "✓"} timetable reader: ${n - bad}/${n} checks`); process.exit(bad ? 1 : 0);
