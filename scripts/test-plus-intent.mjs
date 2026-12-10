#!/usr/bin/env node
// Gate: Plursky+ point-of-intent and truthful copy (#115 audit, 2026-12-09).
//
// What it proves, on the shipped sources:
//   1. Every locked Plus surface the audit found is a <button> that opens the
//      paywall sheet, never a static note: the custom soundtrack row, the
//      "remove the watermark" line under the extra share cards, the free
//      Schedule Update sheet's Schedule Watch line, and the crew-chat card.
//   2. The paywall's benefit rows name the two planning features that ship
//      behind Plus (Offline map packs, Schedule Watch), and name early
//      festival access only while some festival is actually previewOnly.
//   3. Copy that is not true stays out: the extra share cards export free with
//      a watermark, so nothing calls them "exclusive"; the crew-chat card
//      quotes no hard-coded price (the sheet shows the store's own).
// Then it mutates the sources back to each old state and expects a failure.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadRegistry } from "./lib/load-registry.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(ROOT, f), "utf8");
const SRC = { spotify: read("spotify.jsx"), lineup: read("lineup.jsx"), supabase: read("supabase.jsx") };
const anyPreviewOnly = loadRegistry(ROOT).REG.some(e => e && e.previewOnly);

// The JSX element that carries a data attribute: from its opening "<tag" to
// the end of the opening tag's attribute list (good enough for these sites).
function elementWith(src, attr) {
  const i = src.indexOf(attr);
  if (i < 0) return null;
  const open = src.lastIndexOf("<", i);
  return { tag: (/^<([A-Za-z]+)/.exec(src.slice(open)) || [])[1], head: src.slice(open, i + 400) };
}

function check(S) {
  const errs = [];
  const need = (ok, msg) => { if (!ok) errs.push(msg); };

  // 1. Locked surfaces are buttons that open the sheet.
  const sites = [
    ["spotify", "data-plus-soundtrack", /setVidPlusOpen\(/],
    ["spotify", "data-plus-extras", /setExtrasPlusOpen\(true\)/],
    ["spotify", "data-plus-accent", /setAccentPlusOpen\(true\)/],
    ["spotify", "data-plus-archive", /setArchivePlusOpen\(true\)/],
    ["lineup", "data-sched-watch-upsell", /setPlusOpen\(true\)/],
    ["supabase", "data-crew-plus-promo", /setPlusOpen\(true\)/],
  ];
  for (const [file, attr, opener] of sites) {
    const el = elementWith(S[file], attr);
    need(el, `${file}.jsx: ${attr} is gone`);
    if (!el) continue;
    need(el.tag === "button", `${file}.jsx: ${attr} is a <${el.tag}>, not a <button>`);
    need(opener.test(el.head), `${file}.jsx: ${attr} does not open the paywall`);
  }
  need(/extrasPlusOpen && <PlusSheet/.test(S.spotify), "spotify.jsx: the extras line's PlusSheet is not rendered");
  need(/accentPlusOpen && <PlusSheet/.test(S.spotify), "spotify.jsx: the accent card's PlusSheet is not rendered");
  need(/archivePlusOpen && <PlusSheet/.test(S.spotify), "spotify.jsx: the archive card's PlusSheet is not rendered");
  // The archive is written for everyone, so a free user is told it is kept.
  need(!/\{_isPlusSub\(\) && \(\(\) => \{\s*const archive = _getRecapArchive\(\)/.test(S.spotify), "spotify.jsx: the festival archive is hidden from free users again");
  // The accent card shows to everyone; only its controls differ.
  need(!/\{_isPlusSub\(\) && \((\(\) => \{\s*const SWATCHES|\s*<RecapCard kicker="YOUR STYLE")/.test(S.spotify), "spotify.jsx: the accent card is hidden from free users again");
  // The accent reaches collage + GIF shares only (recap-engine _shareCollage).
  need(!/video exports/i.test(S.spotify.slice(S.spotify.indexOf('kicker="YOUR STYLE"'), S.spotify.indexOf('kicker="YOUR STYLE"') + 900)), "spotify.jsx: the accent card claims video exports");
  need(/plusOpen && <PlusSheet feature="schedule alerts"/.test(S.lineup), "lineup.jsx: the Schedule Update sheet renders no PlusSheet");
  need(/plusOpen && <PlusSheet/.test(S.supabase), "supabase.jsx: CrewChat renders no PlusSheet");
  need(!/Upgrade to Plursky\+ to pick your own soundtrack\s*<\/div>/.test(S.spotify), "spotify.jsx: the soundtrack lock is a static note again");
  need(!/UPGRADE TO REMOVE\s*<\/div>/.test(S.spotify), "spotify.jsx: the watermark line is a static note again");
  // Schedule Watch is the Plus feature, so the line shows to free users only.
  need(/!plus && typeof PlusSheet === "function" && \(st\.phase === "ready"/.test(S.lineup), "lineup.jsx: the Schedule Watch line is not limited to free users");

  // 2. Benefit rows.
  const m = /const _PLUS_BENEFITS = \[([\s\S]*?)\];/.exec(S.spotify);
  need(m, "spotify.jsx: _PLUS_BENEFITS not found");
  if (m) {
    const rows = [...m[1].matchAll(/\["([^"]+)",\s*"([^"]+)"\]/g)].map(r => `${r[1]} ${r[2]}`);
    need(rows.length >= 3 && rows.length <= 5, `paywall has ${rows.length} benefit rows (3 to 5 fit the sheet)`);
    need(rows.some(r => /offline/i.test(r)), "paywall does not name offline map packs");
    need(rows.some(r => /schedule|set you saved moves/i.test(r)), "paywall does not name Schedule Watch");
    if (!anyPreviewOnly) need(!rows.some(r => /early/i.test(r)), "paywall names early access, but no festival is previewOnly");
  }

  // 3. Untrue copy.
  need(!/PLURSKY\+ EXCLUSIVES/.test(S.spotify), "spotify.jsx: free watermarked cards are called Plursky+ exclusives");
  const promo = elementWith(S.supabase, "data-crew-plus-promo");
  if (promo) {
    const body = S.supabase.slice(S.supabase.indexOf("data-crew-plus-promo"), S.supabase.indexOf("</button>", S.supabase.indexOf("data-crew-plus-promo")));
    need(!/\$\d/.test(body), "supabase.jsx: the crew-chat card hard-codes a price");
    need(!/CREW SHOWDOWN|FESTIVAL DNA/.test(body), "supabase.jsx: the crew-chat card sells free-with-watermark cards as Plus");
  }
  return errs;
}

const base = check(SRC);
if (base.length) {
  for (const e of base) console.log(`  ✗ ${e}`);
  process.exit(1);
}

// Mutations: each puts one old state back and must be caught.
const swap = (key, from, to) => {
  if (!SRC[key].includes(from)) throw new Error(`mutation anchor missing in ${key}.jsx: ${from.slice(0, 60)}`);
  return { ...SRC, [key]: SRC[key].replace(from, to) };
};
const mutants = [
  ["soundtrack back to a div", swap("spotify", "<button data-plus-soundtrack", "<div data-plus-soundtrack")],
  ["extras line opens nothing", swap("spotify", "onClick={() => setExtrasPlusOpen(true)}", "onClick={() => {}}")],
  ["archive card hidden from free users", swap("spotify", "        {(() => {\n          const archive = _getRecapArchive();", "        {_isPlusSub() && (() => {\n          const archive = _getRecapArchive();")],
  ["accent card hidden from free users", swap("spotify", '        {(() => {\n          const SWATCHES', '        {_isPlusSub() && (() => {\n          const SWATCHES')],
  ["accent card opens nothing", swap("spotify", "onClick={() => setAccentPlusOpen(true)}", "onClick={() => {}}")],
  ["accent card claims video", swap("spotify", "Colors your collage and GIF shares.", "Applies to all collages, GIFs, and video exports.")],
  ["exclusives kicker", swap("spotify", 'kicker="MORE TO SHARE"', 'kicker="PLURSKY+ EXCLUSIVES"')],
  ["offline row dropped", swap("spotify", '["Offline maps + schedule alerts",', '["Planning extras",')],
  ["early access row while none is previewOnly", anyPreviewOnly ? null
    : swap("spotify", '["Cloud backup",', '["Early festival access", "Get festivals first"],\n    ["Cloud backup",')],
  ["schedule upsell shown to Plus", swap("lineup", '{!plus && typeof PlusSheet === "function" && (st.phase', '{typeof PlusSheet === "function" && (st.phase')],
  ["schedule sheet renders no paywall", swap("lineup", '{plusOpen && <PlusSheet feature="schedule alerts"', '{false && <PlusSheet feature="schedule alerts"')],
  ["crew card hard-codes a price", swap("supabase", ">SEE PLANS ›<", ">$14.99 · SEASON PASS<")],
  ["crew card sells Festival DNA", swap("supabase", "NO WATERMARKS · 1080P · CLOUD BACKUP", "CREW SHOWDOWN · FESTIVAL DNA · NO WATERMARKS")],
].filter(([, s]) => s);
let caught = 0;
for (const [name, S] of mutants) {
  if (check(S).length) caught++;
  else console.log(`  ✗ mutant survived: ${name}`);
}
if (caught !== mutants.length) process.exit(1);
console.log(`  ✓ plus intent: 6 locked surfaces open the paywall, benefit rows true to what ships${anyPreviewOnly ? "" : " (no early-access row: no festival is previewOnly)"} · ${caught}/${mutants.length} mutants caught`);
