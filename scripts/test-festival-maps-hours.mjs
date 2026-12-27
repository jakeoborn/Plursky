#!/usr/bin/env node
// Official festival maps and hours, exactly as ruled (DATA ruling, observed
// 2026-09-24). Offline: reads the registry and the committed /f/ pages.
//   · every mapSource and every hours value carries its source URL (https,
//     first-party) and the date it was read
//   · the SET of festivals with a map link / with hours is exactly the ruled
//     set: a festival with no published value has no field, and a held one
//     (Portola: conflicting doors; EDC Orlando: gated; Decadence: 2025 page;
//     Beyond SoCal: TBA) can only gain one through a new ruling here
//   · each page prints its hours line and Sources row, and no other page does
//   · the edition gate (lane ruling 2026-09-24): every hours value quotes the
//     official page's dated block verbatim (hours.dated), and that block's
//     year and start day are the edition's. Countdown's page printed a 2025
//     block for the 2026 edition; Outside Lands' page prints no hours at all
//     now. Both are held, and editionHours() refuses a mismatched block even
//     if one is added back.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { hoursLine, hoursMatchEdition, editionHours, editionStart } from './lib/festival-page-data.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0; const problems = [];
const check = (ok, msg) => { checks++; if (!ok) problems.push(msg); };

const MAPS = {
  'edc-lv-2026': ['https://lasvegas.edc.com/festival-map/', 2026],
  'acl-2026': ['https://support.aclfestival.com/hc/en-us/articles/4405399774484-Festival-Map', 2026],
  'crssd-fall-2026': ['https://www.crssdfest.com/maps/', 2026],
  'escape-halloween-2026': ['https://escapehalloween.com/festival-map/', 2025],
  'hard-summer-2026': ['https://www.hardsummer.com/festival-map/', 2026],
  'electric-forest-2027': ['https://www.electricforestfestival.com/maps', 2026],
  'governors-ball-2026': ['https://support.govball.com/hc/en-us/articles/11579732251284-Is-there-a-current-festival-map', 2026],
  'coachella-2027': ['https://www.coachella.com/maps', 2026],
  'summerfest-2026': ['https://www.summerfest.com/about/', 2026],
  'decadence-colorado-2026': ['https://decadencenye.com/location/map/', 2026],
  'iii-points-2026': ['https://www.iiipoints.com/assets/campaign/festival-map-2026-1080.webp', 2026],
};
const HOURS = {
  'nocturnal-wonderland-2026': ['https://www.nocturnalwonderland.com/guide/hours-and-info/', 'Festival hours: 3:00 PM – 12:00 AM each day.'],
  'dreamstate-socal-2026': ['https://socal.dreamstateusa.com/guide/hours-and-info/', 'Event hours: 4:00 PM – 1:00 AM.'],
  'jackpot-2026': ['https://jackpotfestlv.com/frequently-asked-questions/', 'Festival hours: 5:00 PM – 1:00 AM each day.', '2026-12-23'],
  'countdown-nye-2026': ['https://countdownnye.com/guide/hours-and-info/', 'Festival hours: 4:00 PM – 2:00 AM each day.', '2026-12-26'],
  'lights-all-night-2026': ['https://lightsallnight.com/guide', 'Event hours: 6:00 PM – 2:00 AM each day.', '2026-12-26'],
  'decadence-colorado-2026': ['https://decadencenye.com/about/', 'Event hours: 6:00 PM – 2:00 AM each day.', '2026-12-27'],
};
// The dated block each official hours page prints, verbatim (read 2026-09-24,
// or on the read date HOURS gives as its third value).
const DATED = {
  'nocturnal-wonderland-2026': 'September 19 + 20, 2026',
  'dreamstate-socal-2026': 'Friday, November 20 + Saturday, November 21, 2026',
  'jackpot-2026': 'two nights, December 26 + 27, 2026',
  'countdown-nye-2026': 'Thursday, December 31, 2026 + Friday, January 1, 2027',
  'lights-all-night-2026': 'Lights All Night 2026 is underway! Meet us under the lights and join us December 30th & 31st',
  'decadence-colorado-2026': 'Wednesday, December 30th & Thursday, December 31st 2026',
};
// No map link: Outside Lands' /info returned 404 on 2026-09-24 and no other
// first-party page carries a map (lane ruling: remove it until one resolves).
const NO_MAP = ['outside-lands-2026'];
const HELD = ['portola-2026', 'edc-orlando-2026', 'beyond-wonderland-socal-2027', 'outside-lands-2026'];
const DATE = /^\d{4}-\d{2}-\d{2}$/, HM = /^([01]\d|2[0-3]):[0-5]\d$/;

const { REG } = loadRegistry(ROOT);
const byId = Object.fromEntries(REG.map(e => [e.config.id, e]));
check(Object.keys(MAPS).concat(Object.keys(HOURS), HELD).every(id => byId[id]), `control: a ruled festival id is missing from the registry: ${Object.keys(MAPS).concat(Object.keys(HOURS), HELD).filter(id => !byId[id]).join(', ')}`);

for (const e of REG) {
  const { id, mapSource: m, hours: h } = e.config;
  // Maps
  check(!!m === !!MAPS[id], `${id}: ${m ? 'has a map link the ruling does not give it' : 'is missing its ruled map link'}`);
  if (NO_MAP.includes(id)) check(!m, `${id}: carries a map link, but its map page 404s (held until a first-party map resolves)`);
  if (m) {
    check(/^https:\/\//.test(m.url) && DATE.test(m.observedAt || ''), `${id}: mapSource without an https URL and observedAt date: ${JSON.stringify(m)}`);
    if (MAPS[id]) check(m.url === MAPS[id][0] && (m.mapYear ?? null) === MAPS[id][1], `${id}: mapSource ${m.url} (${m.mapYear}) is not the ruled ${MAPS[id][0]} (${MAPS[id][1]})`);
  }
  // Hours
  check(!!h === !!HOURS[id], `${id}: ${h ? 'has hours the ruling does not give it' : 'is missing its ruled hours'}`);
  if (h) {
    check(/^https:\/\//.test(h.url) && DATE.test(h.observedAt || ''), `${id}: hours without an https URL and observedAt date: ${JSON.stringify(h)}`);
    check(HM.test(h.open) && (h.close == null || HM.test(h.close)) && (h.musicStart == null || HM.test(h.musicStart)), `${id}: hours not in 24h HH:MM: ${JSON.stringify(h)}`);
    check(['Gates', 'Festival', 'Event'].includes(h.label), `${id}: hours label "${h.label}" is not one the official pages use`);
    if (HOURS[id]) {
      check(h.url === HOURS[id][0], `${id}: hours cite ${h.url}, not the ruled ${HOURS[id][0]}`);
      check(hoursLine(h) === HOURS[id][1], `${id}: hours read "${hoursLine(h)}", want "${HOURS[id][1]}"`);
      check(h.dated === DATED[id], `${id}: hours quote the dated block "${h.dated}", want the page's "${DATED[id]}"`);
    }
    check(!!editionStart(e.config.dates), `${id}: control: cannot read the edition's start from dates "${e.config.dates}"`);
    check(hoursMatchEdition(h, e.config.dates), `${id}: hours dated "${h.dated}" are not for this edition (${e.config.dates})`);
  }
  if (HELD.includes(id)) check(!h, `${id}: held by the ruling, but carries hours`);

  // The page
  const html = readFileSync(path.join(ROOT, 'f', id, 'index.html'), 'utf8');
  const line = (html.match(/<p class="hours">([\s\S]*?)<\/p>/) || [])[1];
  const row = html.includes('<li>Hours: <a ');
  if (HOURS[id]) {
    check(!!line && line.startsWith(HOURS[id][1].replace(/&/g, '&amp;')), `${id}: the page does not print its hours line (${line})`);
    check(!!line && line.includes(`href="${HOURS[id][0]}"`), `${id}: the hours line does not cite its source`);
    check(!!line && !/checked|20\d\d-\d\d-\d\d/i.test(line), `${id}: the hours line shows the day it was checked`);
    check(row && html.includes(`<li>Hours: <a href="${HOURS[id][0]}"`), `${id}: Sources has no Hours row`);
  } else {
    check(!line && !row, `${id}: a page with no ruled hours prints an hours line or row`);
  }
  if (MAPS[id]) check(html.includes(`<li>Map: <a href="${MAPS[id][0].replace(/&/g, '&amp;')}"`), `${id}: Sources has no Map row for ${MAPS[id][0]}`);
}

// Address and age beside the hours, and the street in the event markup.
{
  const html = readFileSync(path.join(ROOT, 'f', 'jackpot-2026', 'index.html'), 'utf8');
  check(html.includes('each day. The Llama Lot, 900 E Fremont St, Las Vegas, NV 89101. Ages 18+.'), 'jackpot-2026: the hours line lacks the address or the age limit');
  check(/"streetAddress": "900 E Fremont St"/.test(html) && /"postalCode": "89101"/.test(html), 'jackpot-2026: the event markup lacks the street address');
}

// The edition gate itself, on the real blocks.
const CD = 'Dec 31, 2026 – Jan 1, 2027', DS = 'Nov 20–21, 2026';
const cdHours = { label: 'Festival', open: '16:00', close: '02:00', url: 'https://countdownnye.com/guide/hours-and-info/', observedAt: '2026-09-24' };
check(!hoursMatchEdition({ ...cdHours, dated: 'Thursday, December 31, 2025 + Friday, January 1' }, CD), 'edition gate: Countdown\'s 2025 block passes for the 2026 edition');
check(hoursMatchEdition({ ...cdHours, dated: 'Thursday, December 31, 2026 + Friday, January 1, 2027' }, CD), 'edition gate: a 2026 Countdown block is refused (control)');
check(!hoursMatchEdition(cdHours, CD), 'edition gate: hours with no dated block pass');
check(!hoursMatchEdition({ ...cdHours, dated: 'Saturday, November 21, 2026' }, DS), 'edition gate: a block without the start day passes');
check(!hoursMatchEdition({ ...cdHours, dated: 'Friday, November 20 + Saturday, November 21, 2025' }, DS), 'edition gate: last year\'s block passes');
check(editionHours({ hours: { ...cdHours, dated: 'Thursday, December 31, 2025 + Friday, January 1' }, dates: CD }) === null, 'edition gate: editionHours() hands the page a stale block');

// The clock: midnight and noon are the two a formatter gets wrong.
check(hoursLine({ label: 'Festival', open: '12:00', close: '00:00', url: 'https://x' }) === 'Festival hours: 12:00 PM – 12:00 AM.', 'clock: noon/midnight mislabelled');
check(hoursLine({ label: 'Festival', open: '12:00', close: '00:00' }) === '', 'an hours value with no source URL still prints');

if (problems.length) {
  console.log(`  ✗ festival maps & hours: ${problems.length} of ${checks} checks failed`);
  for (const p of problems) console.log('    ✗ ' + p);
  process.exit(1);
}
console.log(`  ✓ festival maps & hours: ${checks} checks (${Object.keys(MAPS).length} map links, ${Object.keys(HOURS).length} festivals with hours, ${HELD.length} held)`);
