#!/usr/bin/env node
// Gate for the desktop App Store QR on festival pages.
//   1. app-qr.svg is the exact file that was decoded (jsQR, at full size and
//      at the 112 px it renders) to https://apps.apple.com/us/app/plursky-live/id6768888507.
//      A QR that does not scan is worse than none, so the bytes are pinned in
//      scripts/lib/app-qr.mjs: regenerate it, decode it again, then update it.
//   2. Every generated festival page carries exactly one figure.appqr inside
//      its "Get the app" section, and /welcome/ one inside its closing
//      section, pointing at /app-qr.svg with alt text.
//   3. The figure is hidden by default and shown only to a fine pointer that
//      can hover on a screen at least 720px wide: a phone already has the
//      App Store link.
// Mutants (no figure, figure shown by default, phone-visible query, no or
// low width floor, wrong image) must each fail.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_QR_SHA256 } from './lib/app-qr.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

const FIG = '<figure class="appqr"><img src="/app-qr.svg"';
const FEST_SECTION = '<section aria-labelledby="app-h">';
const WELCOME_SECTION = '<section class="final">';
function problems(html, sectionOpen = FEST_SECTION) {
  const out = [];
  const figs = html.split('<figure class="appqr">').length - 1;
  if (figs !== 1) out.push(`${figs} appqr figures, want 1`);
  const app = html.indexOf(sectionOpen);
  const at = html.indexOf(FIG);
  const end = app < 0 ? -1 : html.indexOf('</section>', app);
  if (at < 0) out.push('no appqr figure pointing at /app-qr.svg');
  else if (!(app >= 0 && at > app && at < end)) out.push(`appqr figure is outside ${sectionOpen}`);
  if (at >= 0 && !/<figure class="appqr"><img [^>]*alt="[^"]{8,}"/.test(html)) out.push('appqr image has no alt text');
  if (!/figure\.appqr \{ display:none;/.test(html)) out.push('appqr is not hidden by default');
  const shows = [...html.matchAll(/@media ([^{]*)\{ figure\.appqr \{ display:flex; \} \}/g)].map(m => m[1]);
  if (shows.length !== 1) out.push(`${shows.length} rules show appqr, want 1`);
  else if (!(/\(hover:hover\)/.test(shows[0]) && /\(pointer:fine\)/.test(shows[0]) && /\(min-width:(\d+)px\)/.test(shows[0]) && +/\(min-width:(\d+)px\)/.exec(shows[0])[1] >= 720)) out.push(`appqr shows under "${shows[0].trim()}", not only for a hovering fine pointer on a screen at least 720px wide`);
  return out;
}

const svgPath = join(ROOT, 'app-qr.svg');
check(existsSync(svgPath), 'app-qr.svg exists');
if (existsSync(svgPath)) {
  const svg = readFileSync(svgPath);
  check(createHash('sha256').update(svg).digest('hex') === APP_QR_SHA256, 'app-qr.svg is the decoded file (sha256 pinned; re-decode before changing it)');
}

const dir = join(ROOT, 'f');
const pages = readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(dir, d.name, 'index.html'))).map(d => d.name);
check(pages.length >= 50, `found ${pages.length} festival pages (the scan broke?)`);
let clean = 0;
for (const id of pages) {
  const ps = problems(readFileSync(join(dir, id, 'index.html'), 'utf8'));
  for (const p of ps) check(false, `f/${id}: ${p}`);
  if (!ps.length) clean++;
}
check(clean === pages.length, `${clean}/${pages.length} festival pages carry the desktop QR correctly`);

// /welcome/: one QR in the closing "See you at the gates" section, whose
// buttons (Pick your festival, Open the web app) can't install the app on a computer.
const welcome = readFileSync(join(ROOT, 'welcome', 'index.html'), 'utf8');
const wps = problems(welcome, WELCOME_SECTION);
for (const p of wps) check(false, `welcome: ${p}`);
check(!wps.length, 'welcome page carries the desktop QR correctly');

// Mutants on one real page: each must be caught.
const sample = readFileSync(join(dir, pages[0], 'index.html'), 'utf8');
const MUTANTS = [
  ['no figure', s => s.replace(/<figure class="appqr">.*?<\/figure>\n?/, '')],
  ['shown by default', s => s.replace('figure.appqr { display:none;', 'figure.appqr { display:flex;')],
  ['shown on phones', s => s.replace('@media (hover:hover) and (pointer:fine) and (min-width:720px) { figure.appqr', '@media (min-width:320px) { figure.appqr')],
  ['no width floor', s => s.replace('(pointer:fine) and (min-width:720px) { figure.appqr', '(pointer:fine) { figure.appqr')],
  ['width floor too low', s => s.replace('(pointer:fine) and (min-width:720px) { figure.appqr', '(pointer:fine) and (min-width:400px) { figure.appqr')],
  ['wrong image', s => s.replace('<img src="/app-qr.svg"', '<img src="/og-card.png"')],
];
const WELCOME_MUTANTS = [
  ['welcome: no figure', s => s.replace(/<figure class="appqr">.*?<\/figure>\n?/, '')],
  ['welcome: figure outside the closing section', s => s.replace(/\s*<figure class="appqr">.*?<\/figure>/, '').replace('<section class="final">', '<figure class="appqr"><img src="/app-qr.svg" alt="QR code that opens Plursky on the App Store"></figure><section class="final">')],
  ['welcome: shown on phones', s => s.replace('@media (hover:hover) and (pointer:fine) and (min-width:720px) { figure.appqr', '@media (min-width:320px) { figure.appqr')],
];
let caught = 0;
for (const [name, mutate] of MUTANTS) {
  const m = mutate(sample);
  if (m === sample) { check(false, `mutant "${name}" no longer applies: update the test`); continue; }
  const killed = problems(m).length > 0;
  check(killed, `mutant "${name}" must be caught`);
  if (killed) caught++;
}

for (const [name, mutate] of WELCOME_MUTANTS) {
  const m = mutate(welcome);
  if (m === welcome) { check(false, `mutant "${name}" no longer applies: update the test`); continue; }
  const killed = problems(m, WELCOME_SECTION).length > 0;
  check(killed, `mutant "${name}" must be caught`);
  if (killed) caught++;
}

if (failed) { console.log(`✗ app QR: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ app QR: ${checks} checks (decoded file pinned, ${pages.length} festival pages + welcome, desktop only; ${caught}/${MUTANTS.length + WELCOME_MUTANTS.length} mutants caught)`);
