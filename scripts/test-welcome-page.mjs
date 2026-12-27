#!/usr/bin/env node
// Gate for /welcome/ (scripts/gen-welcome-page.mjs).
//
// 1. The committed page matches what the template and the registry generate.
// 2. The onboarding hand-off writes the exact keys the app reads, so a pick
//    made on /welcome/ is there when /?f=<id> opens. If either side renames a
//    key, this fails instead of the picks silently vanishing.
// 3. Every festival the page can open has a lineup to load.

import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = (m) => { console.error(`✗ ${m}`); process.exit(1); };
const read = (f) => readFileSync(path.join(root, f), 'utf8');

console.log('▸ Welcome page gate');
execFileSync(process.execPath, ['scripts/gen-welcome-page.mjs', '--check'], { cwd: root, stdio: 'inherit' });

const page = read('welcome/index.html');
const landing = read('landing.jsx');
const app = read('app.jsx');

if (!landing.includes('"plursky_saved_festivals_v1"')) fail('landing.jsx no longer uses plursky_saved_festivals_v1; update the welcome hand-off');
if (!/readSavedFestivals[\s\S]*raw\.ids/.test(landing)) fail('landing.jsx saved-festival shape changed from { v, ids }; update the welcome hand-off');
if (!app.includes('const _SAVED_KEY = `${_FID}_saved_v1`')) fail('app.jsx saved-artist key changed from <festivalId>_saved_v1; update the welcome hand-off');
if (!page.includes('"plursky_saved_festivals_v1"')) fail('welcome page does not write plursky_saved_festivals_v1');
if (!page.includes('id + "_saved_v1"')) fail('welcome page does not write <festivalId>_saved_v1');
if (!page.includes('"/?f=" + encodeURIComponent(id)')) fail('welcome page no longer hands off with ?f=<id>');
// An ended festival hands off to its Memories, and earlier years open in
// Past Festivals; both are deep links the app has to keep accepting.
const tabs = app.match(/const _PLK_LINK_TABS\s*=\s*\[([^\]]*)\]/);
if (!tabs || !/const validTab\s*=\s*_PLK_LINK_TABS\.includes\(dlTab\)/.test(app) || !/"memories"/.test(tabs[1]) || !/"past"/.test(tabs[1])) fail('app.jsx no longer accepts ?tab=memories and ?tab=past; update the welcome links');
if (!page.includes('"&tab=memories"')) fail('welcome page no longer opens an ended festival on Memories');
if (!page.includes('"/?tab=past&edition=" + encodeURIComponent(id)')) fail('welcome page no longer links earlier years with ?tab=past&edition=<id>');
console.log('  ✓ hand-off keys match landing.jsx and app.jsx');

const m = page.match(/window\.WELCOME_DATA = (\{[\s\S]*?\});\n/);
if (!m) fail('welcome page has no WELCOME_DATA');
const { festivals } = JSON.parse(m[1]);
const open = festivals.filter((f) => f.available && f.hasSchedule);
for (const f of open) {
  if (!existsSync(path.join(root, 'f', f.id, 'schedule.json'))) fail(`${f.id} is offered but f/${f.id}/schedule.json is missing`);
}
if (/<\/script/i.test(m[1])) fail('WELCOME_DATA contains a closing script tag');
console.log(`  ✓ ${open.length} open festivals each have a lineup to load`);

// 4. The app's structured data: one MobileApplication whose App Store id is the
//    Smart App Banner's, free, and with no rating it cannot cite.
const ldBlocks = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((x) => JSON.parse(x[1]));
const appLd = ldBlocks.filter((x) => x['@type'] === 'MobileApplication');
const bannerId = (page.match(/<meta name="apple-itunes-app" content="app-id=(\d+)[,"]/) || [])[1];
if (appLd.length !== 1) fail(`welcome page has ${appLd.length} MobileApplication JSON-LD blocks (want 1)`);
const a = appLd[0];
if (!bannerId || !String(a.installUrl).endsWith(`/id${bannerId}`)) fail(`MobileApplication installUrl ${a.installUrl} does not match the banner app-id ${bannerId}`);
if (a.operatingSystem !== 'iOS' || !a.offers || a.offers.price !== '0' || a.offers.priceCurrency !== 'USD') fail('MobileApplication must say iOS and a free USD offer');
if ('aggregateRating' in a || 'review' in a) fail('MobileApplication carries a rating or review; only add one sourced from the App Store');
console.log(`  ✓ MobileApplication JSON-LD matches the banner (id${bannerId}), free, no uncited rating`);
