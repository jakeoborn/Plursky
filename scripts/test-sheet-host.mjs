#!/usr/bin/env node
// Gate: portalled sheets mount inside the app column (2026-12-09).
//
// On a window 880px and wider .ps-shell is one centred column, and its
// transform makes it the containing block for position:fixed. A sheet
// portalled to document.body escapes it and spans the monitor: the Plursky+
// paywall did (open since #694). Every ReactDOM.createPortal in a shipped .jsx
// must target sheetHost() (ios-frame.jsx), except a menu pinned to viewport
// coordinates, which carries `portal: viewport-anchored` on its line.
// The paywall sheet also keeps a 560px cap, so a wide column shows a sheet,
// not a 1300px banner.
// Then it mutates the sources back to the old state and expects a failure.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = readdirSync(ROOT).filter(f => f.endsWith(".jsx"));
const SRC = Object.fromEntries(FILES.map(f => [f, readFileSync(join(ROOT, f), "utf8")]));

// Each portal's target: the first sheetHost() or document.body after the
// call and before the next createPortal. A comment line is not a call.
function portals(file, src) {
  const out = [];
  const re = /ReactDOM\.createPortal\(/g;
  let m;
  while ((m = re.exec(src))) {
    const lineStart = src.lastIndexOf("\n", m.index) + 1;
    if (/^\s*(\/\/|\*)/.test(src.slice(lineStart, m.index))) continue;
    const next = src.indexOf("ReactDOM.createPortal(", m.index + 1);
    const span = src.slice(m.index, next < 0 ? undefined : next);
    const t = /sheetHost\(\)|document\.body/.exec(span);
    const line = src.slice(0, m.index).split("\n").length;
    if (!t) { out.push({ file, line, target: null }); continue; }
    const at = m.index + t.index;
    const tLine = src.slice(src.lastIndexOf("\n", at) + 1, src.indexOf("\n", at));
    out.push({ file, line, target: t[0], exempt: /portal: viewport-anchored/.test(tLine) });
  }
  return out;
}

function check(src) {
  const errs = [];
  if (!/function sheetHost\(\)\s*\{\s*return document\.querySelector\("\.ps-shell"\) \|\| document\.body;/.test(src["ios-frame.jsx"] || ""))
    errs.push("ios-frame.jsx: sheetHost() is gone or no longer prefers .ps-shell");
  // The paywall is capped on a wide window, like the other bottom sheets.
  const pay = (src["spotify.jsx"] || "").match(/aria-label="Plursky\+" onClick=\{stop\} style=\{\{[\s\S]*?\}\}>/);
  if (!pay || !/maxWidth: 560, alignSelf: "center"/.test(pay[0])) errs.push("spotify.jsx: the paywall sheet lost its 560px cap (it spans the column on desktop)");
  const all = Object.entries(src).flatMap(([f, s]) => portals(f, s));
  for (const p of all) {
    if (!p.target) errs.push(`${p.file}:${p.line}: portal target not found`);
    else if (p.target === "document.body" && !p.exempt)
      errs.push(`${p.file}:${p.line}: portals to document.body; use sheetHost() so it opens in the app column`);
  }
  return { errs, all };
}

const { errs, all } = check(SRC);
const hosted = all.filter(p => p.target === "sheetHost()").length;
const exempt = all.filter(p => p.exempt).length;
// Floor: the sweep found 7 sheets and 1 anchored menu. Fewer means the scan broke.
if (hosted < 7) errs.push(`only ${hosted} portals use sheetHost(); expected at least 7 (did the scan break?)`);
if (errs.length) { for (const e of errs) console.log(`  ✗  ${e}`); process.exit(1); }
console.log(`  ✓  ${all.length} portals: ${hosted} mount in the app column, ${exempt} viewport-anchored menu`);

// Mutations: each must fail.
const muts = [
  ["paywall back on document.body", { "spotify.jsx": s => s.replace(/(aria-label="Plursky\+"[\s\S]*?)sheetHost\(\)/, "$1document.body") }],
  ["schedule update back on document.body", { "lineup.jsx": s => s.replace(/(aria-label="Schedule update"[\s\S]*?)sheetHost\(\)/, "$1document.body") }],
  ["offline packs back on document.body", { "map.jsx": s => s.replace(/(function OfflinePacksSheet[\s\S]*?)sheetHost\(\)/, "$1document.body") }],
  ["anchored menu loses its exemption", { "lineup.jsx": s => s.replace(" /* portal: viewport-anchored */", "") }],
  ["paywall loses its width cap", { "spotify.jsx": s => s.replace('maxWidth: 560, alignSelf: "center", ', "") }],
  ["sheetHost stops preferring the shell", { "ios-frame.jsx": s => s.replace('document.querySelector(".ps-shell") || ', "") }],
];
let caught = 0;
for (const [name, edits] of muts) {
  const m = { ...SRC };
  let changed = false;
  for (const [f, fn] of Object.entries(edits)) { const n = fn(m[f]); changed ||= n !== m[f]; m[f] = n; }
  const r = check(m);
  if (!changed) console.log(`  ✗  mutation did not apply: ${name}`);
  else if (r.errs.length) { caught++; console.log(`  ✓  caught: ${name}`); }
  else console.log(`  ✗  missed: ${name}`);
}
if (caught !== muts.length) { console.log(`  ✗  ${caught}/${muts.length} mutations caught`); process.exit(1); }
console.log(`  ✓  ${caught}/${muts.length} mutations caught`);
