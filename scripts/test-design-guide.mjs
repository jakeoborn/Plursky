#!/usr/bin/env node
// Keeps DESIGN.md true, and stops the old styles it retires from spreading.
// Part of `npm run check`; no browser.
//
//   1. Every color, type size and corner in DESIGN.md is what index.html ships.
//   2. Every text color reads at 4.5:1 or better on every ground, in both modes.
//   3. Text under 11px, retired fonts and typed-in colors only go down.
//   4. Every copy of the logo has the same letters.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(ROOT, f), "utf8");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.error(`  ✗  ${msg}`); } };

const css = read("index.html").replace(/\/\*[\s\S]*?\*\//g, ""), guide = read("DESIGN.md");
const tokens = {};
for (const mode of ["dark", "light"]) {
  tokens[mode] = {};
  for (const [, body] of css.matchAll(new RegExp(`:root\\[data-mode="${mode}"\\]\\{([^}]*)\\}`, "g")))
    for (const [, k, v] of body.matchAll(/(--[\w-]+):([^;]+)/g)) tokens[mode][k] = v.trim();
}

// ── 1. The guide says what ships ────────────────────────────────────────────
const colors = [...guide.matchAll(/^\| `(--[\w-]+)`[^|]*\| `(#\w{6})` \| `(#\w{6})` \|/gm)];
check(colors.length === 11, `DESIGN.md's color table has ${colors.length} rows this check can read, not 11`);
for (const [, name, dark, light] of colors) for (const [mode, said] of [["dark", dark], ["light", light]])
  check(tokens[mode][name] === said, `DESIGN.md says ${name} is ${said} in ${mode}; index.html ships ${tokens[mode][name]}. Change one of them.`);

const type = [...guide.matchAll(/^\| `(duo-[\w-]+)` \| (\d+)px \|/gm)];
check(type.length === 8, `DESIGN.md's type table has ${type.length} rows this check can read, not 8`);
for (const [, cls, px] of type) {
  const ships = new RegExp(`^  \\.${cls}\\{font:\\d+ (\\d+)px`, "m").exec(css)?.[1];
  check(ships === px, `DESIGN.md says .${cls} is ${px}px; index.html ships ${ships}px. Change one of them.`);
}
const corners = [...guide.matchAll(/`(--rad-\w+)` (\d+px)/g)];
check(corners.length === 4, `DESIGN.md names ${corners.length} corner sizes this check can read, not 4`);
for (const [, name, px] of corners) check(css.includes(`${name}:${px};`), `DESIGN.md says ${name} is ${px}; index.html does not ship that.`);

// ── 2. Contrast ─────────────────────────────────────────────────────────────
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
for (const mode of ["dark", "light"]) {
  const t = tokens[mode], pairs = [["--on-signal", "--signal"]];
  for (const fg of ["--ink", "--text-2", "--text-3", "--signal", "--success", "--alert", "--warn"]) for (const bg of ["--paper", "--paper-2", "--paper-3"]) pairs.push([fg, bg]);
  for (const [fg, bg] of pairs) { const r = ratio(t[fg], t[bg]); check(r >= 4.5, `${mode}: ${fg} on ${bg} is ${r.toFixed(2)}:1; text needs 4.5:1.`); }
}

// ── 3. Old styles only go down ──────────────────────────────────────────────
// The most each may appear in the app's source. When you remove some, lower the
// number; never raise it. The shared poster and the recap pictures are drawings.
const MOST = {
  "text under 11px (use 11 or more, or a duo- class)": [/fontSize: ?(?:[5-9]|10)(?:\.\d+)?\s*[,}]/g, 440],
  "Geist, a font the app does not have (use var(--f-ui))": [/Geist/g, 158],
  "Instrument Serif outside .roman (use var(--f-display))": [/Instrument Serif/g, 13],
  "a typed-in color (use a token from DESIGN.md)": [/(?:color|background|borderColor): ?"#[0-9a-fA-F]{3,8}"/g, 35],
};
const src = readdirSync(ROOT).filter(f => f.endsWith(".jsx") && !["poster.jsx", "recap-engine.jsx"].includes(f)).map(read).join("\n");
for (const [what, [re, most]] of Object.entries(MOST)) {
  const n = (src.match(re) || []).length;
  check(n <= most, `${n - most} new use(s) of ${what}. See DESIGN.md.`);
  if (n < most) console.log(`  · ${what}: down to ${n}; lower the limit of ${most} in scripts/test-design-guide.mjs`);
}

// ── 4. One logo ─────────────────────────────────────────────────────────────
// The letters are written out wherever a mask can't reach. They must not drift.
const letters = (read("chrome.jsx").match(/PLURSKY_LOGO_PATH = "([^"]+)"/) || [])[1];
check(!!letters, "chrome.jsx has no PLURSKY_LOGO_PATH");
for (const f of ["logo-word.svg", "callback.html", ...["og-card", "og-first", "og-birthday", "share-card"].map(n => `scripts/templates/${n}.html`)])
  check(read(f).includes(`d="${letters}"`), `${f} does not draw the logo in chrome.jsx (PLURSKY_LOGO_PATH).`);

if (failed) { console.error(`✗ design guide: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ design guide: ${checks} checks`);
