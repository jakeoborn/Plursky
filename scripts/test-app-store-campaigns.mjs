#!/usr/bin/env node
// Gate: every App Store link a visitor can click on the public website carries
// Plursky's App Store Connect campaign (scripts/lib/app-store-link.mjs), so
// Analytics → Acquisition → Campaigns shows which pages send installs.
//   · pt is the provider token, ct names the page: web-fest-<festival id> on a
//     festival page, web-artist, web-genre, web-welcome, web-404, and
//     plan-share on plan.html (a friend's shared plan, #74). mt=8.
//   · & is written &amp; in the HTML, and ct fits Apple's 40 characters.
//   · A link with no campaign, or another page's campaign, fails.
//   · Safari's Smart App Banner carries the same pt and ct (affiliate-data),
//     so iPhone installs from the banner land in the page's campaign too.
// JSON-LD identity (installUrl, sameAs) keeps the canonical URL: it is not a
// click. Mutants (no pt, another festival's ct, raw &, an untagged link, a
// 41-character ct, an untagged banner, another page's banner) must each be caught.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { APP_STORE_URL, APP_STORE_PT, appStoreHref, appBannerMeta, festivalCt, CT_RE } from './lib/app-store-link.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const LINK = new RegExp(`href="(${esc(APP_STORE_URL)}[^"]*)"`, 'g');

// Problems with one page's App Store hrefs, given the ct it should carry.
function problems(html, ct, min = 1) {
  const out = [];
  const hrefs = [...html.matchAll(LINK)].map(m => m[1]);
  if (hrefs.length < min) out.push(`${hrefs.length} App Store links, want at least ${min}`);
  const want = `${APP_STORE_URL}?pt=${APP_STORE_PT}&amp;ct=${ct}&amp;mt=8`;
  for (const h of hrefs) if (h !== want) out.push(`link "${h}" is not "${want}"`);
  // Safari's Smart App Banner carries the same campaign as the page's links.
  const banners = html.match(/<meta name="apple-itunes-app"[^>]*>/g) || [];
  if (banners.length !== 1 || banners[0] !== appBannerMeta(ct)) out.push(`banner ${banners.join(' + ') || '(none)'} is not ${appBannerMeta(ct)}`);
  return out;
}

// The helper itself.
check(appBannerMeta('web-404') === '<meta name="apple-itunes-app" content="app-id=6768888507, affiliate-data=pt=128699342&amp;ct=web-404">', 'appBannerMeta writes app-id plus affiliate-data pt and ct');
check(appStoreHref('web-welcome') === `${APP_STORE_URL}?pt=${APP_STORE_PT}&amp;ct=web-welcome&amp;mt=8`, 'appStoreHref builds pt, ct and mt with &amp;');
let threw = 0;
for (const bad of ['x'.repeat(41), 'Web Welcome', '', 'web_fest']) { try { appStoreHref(bad); } catch { threw++; } }
check(threw === 4, `appStoreHref refuses a ct over 40 characters or outside a-z 0-9 - (${threw}/4 refused)`);

// Every public page that offers the app.
const pages = [];
const fDir = join(ROOT, 'f');
const fests = readdirSync(fDir, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(fDir, d.name, 'index.html'))).map(d => d.name);
check(fests.length >= 50, `found ${fests.length} festival pages (the scan broke?)`);
for (const id of fests) {
  check(CT_RE.test(festivalCt(id)), `f/${id}: campaign "${festivalCt(id)}" is over 40 characters or not a-z 0-9 -`);
  pages.push([`f/${id}/index.html`, festivalCt(id), 2], [`plan/${id}/index.html`, 'plan-share', 1]);
}
for (const [dir, ct] of [['artists', 'web-artist'], ['genres', 'web-genre']]) {
  const d = join(ROOT, dir);
  const subs = readdirSync(d, { withFileTypes: true }).filter(e => e.isDirectory() && existsSync(join(d, e.name, 'index.html'))).map(e => e.name);
  check(subs.length >= (dir === 'artists' ? 1000 : 10), `found ${subs.length} ${dir} pages (the scan broke?)`);
  for (const s of subs) pages.push([`${dir}/${s}/index.html`, ct, 1]);
}
pages.push(['f/index.html', 'web-festivals', 2], ['welcome/index.html', 'web-welcome', 3], ['404.html', 'web-404', 2], ['plan.html', 'plan-share', 1]);

let clean = 0;
const bad = [];
for (const [rel, ct, min] of pages) {
  const ps = problems(readFileSync(join(ROOT, rel), 'utf8'), ct, min);
  if (ps.length) bad.push(`${rel}: ${ps[0]}${ps.length > 1 ? ` (+${ps.length - 1} more)` : ''}`); else clean++;
}
for (const b of bad.slice(0, 20)) check(false, b);
if (bad.length > 20) check(false, `…and ${bad.length - 20} more pages`);
check(clean === pages.length, `${clean}/${pages.length} pages carry their campaign on every App Store link`);

// JSON-LD identity is not a click: it keeps the canonical URL.
const welcome = readFileSync(join(ROOT, 'welcome/index.html'), 'utf8');
check(welcome.includes(`"installUrl": "${APP_STORE_URL}"`), 'welcome JSON-LD installUrl keeps the canonical URL');

// Mutants on real pages: each must be caught.
const acl = fests.includes('acl-2026') ? 'acl-2026' : fests[0];
const other = fests.find(f => f !== acl);
const fest = readFileSync(join(ROOT, 'f', acl, 'index.html'), 'utf8');
const MUTANTS = [
  ['no provider token', () => problems(fest.replace(`pt=${APP_STORE_PT}&amp;`, ''), festivalCt(acl), 2)],
  ["another festival's campaign", () => problems(fest.replace(`ct=${festivalCt(acl)}&amp;`, `ct=${festivalCt(other)}&amp;`), festivalCt(acl), 2)],
  ['raw & in the HTML', () => problems(fest.replace(`&amp;ct=`, `&ct=`), festivalCt(acl), 2)],
  ['an untagged link', () => problems(welcome.replace(/href="https:\/\/apps\.apple\.com[^"]*"/, `href="${APP_STORE_URL}"`), 'web-welcome', 3)],
  ['an untagged banner', () => problems(fest.replace(appBannerMeta(festivalCt(acl)), '<meta name="apple-itunes-app" content="app-id=6768888507">'), festivalCt(acl), 2)],
  ["another page's banner", () => problems(fest.replace(appBannerMeta(festivalCt(acl)), appBannerMeta('web-welcome')), festivalCt(acl), 2)],
  ['a link removed', () => problems(welcome.replace(/<a [^>]*href="https:\/\/apps\.apple\.com[^"]*"[^>]*>[^<]*<\/a>/, ''), 'web-welcome', 3)],
];
let caught = 0;
for (const [name, run] of MUTANTS) { const killed = run().length > 0; check(killed, `mutant "${name}" must be caught`); if (killed) caught++; }
let longCaught = false; try { appStoreHref(`web-fest-${'x'.repeat(32)}`); } catch { longCaught = true; }
check(longCaught, 'mutant "41-character campaign" must be caught'); if (longCaught) caught++;

if (failed) { console.log(`✗ App Store campaigns: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ App Store campaigns: ${checks} checks (${pages.length} pages: ${fests.length} festivals by id, the /f/ hub, artists, genres, welcome, 404, plan; pt ${APP_STORE_PT}; ${caught}/${MUTANTS.length + 1} mutants caught)`);
