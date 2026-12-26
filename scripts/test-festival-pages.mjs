#!/usr/bin/env node
// Gate: the /f/<id>/ festival pages say what the data proves, and all of it.
//
//   - every registry festival has a page, and a page with no lineup is noindex
//     and out of the sitemap (an indexable one is in it);
//   - the map section exists iff there is a Plursky plate or a recorded
//     official map page, and the only image on a page is OUR plate — never
//     patron-map art and never festival card art;
//   - a plate numbers every stage that has a position, keys each one, and
//     names any stage it cannot show;
//   - no walk time, distance, leave-by or transition verdict appears on a page
//     whose geometry geometryVerifiedFor() does not verify;
//   - every lineup name in the data is on the page, every set row the data
//     implies is in the grid (per weekend), every lineup link lands on a row;
//   - JSON-LD parses, and its dates are the dates the page shows.
//
// The checks run per page through checkPage(). The same function then meets
// the three mutations the spec names plus the card-art ruling, in memory — an
// embedded official map, festival card art, a dropped act, a walk-time
// sentence — and each has to be caught, so the gate cannot pass by checking
// nothing.

import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';
import { loadBrowser } from './lib/load-browser.mjs';
import { APP_QR_SRC, appQrIsPinned } from './lib/app-qr.mjs';
import { loadGallery, galleryFor } from './lib/festival-gallery.mjs';
import { plateFor, isPlaceholderStage, MAX_PAGE_IMAGE_BYTES, editionHours, pageIndexable, festivalFacts, offerPriceText } from './lib/festival-page-data.mjs';
// Acts whose own name reads like a collaboration ("A vs B"). Each is billed as
// one act by its festival: "aLex vs aLex" on Primavera Sound's 2026 timetable
// and 2027 lineup page, one row each time.
const ONE_ACT = new Set(["aLex vs aLex"]);

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const F_DIR = join(ROOT, 'f');
const HIST = existsSync(join(ROOT, 'data/historical/index.json')) ? JSON.parse(readFileSync(join(ROOT, 'data/historical/index.json'), 'utf8')).editions : [];
const CAL = existsSync(join(ROOT, 'data/historical/scan-calendar.json')) ? JSON.parse(readFileSync(join(ROOT, 'data/historical/scan-calendar.json'), 'utf8')).editions : [];

let checks = 0, failed = 0;
const fail = (msg) => { checks++; failed++; console.log(`  ✗  ${msg}`); };
const ok = () => { checks++; };
const QR_OK = appQrIsPinned(ROOT);

// Where a page's "Festivals" breadcrumb leads: the /f/ hub, which must exist
// and list this festival, or the breadcrumb lands on a 404 or a page without it.
const FEST_LIST = '/f/';
const FEST_HUB = existsSync(join(ROOT, 'f/index.html')) ? readFileSync(join(ROOT, 'f/index.html'), 'utf8') : '';
if (!FEST_HUB.includes('<h1>Festival guides</h1>')) fail(`f/index.html is missing for ${FEST_LIST}`); else ok();

const decode = (s) => String(s)
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const visibleText = (html) => decode(
  html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ')
).replace(/\s+/g, ' ').trim();
const section = (html, hid) => {
  const i = html.indexOf(`id="${hid}"`);
  if (i === -1) return null;
  const j = html.indexOf('</section>', i);
  return html.slice(i, j === -1 ? undefined : j);
};

const { REG, DS, scheduleActs, eventDates, weekendShifts, actPlaysWeekend } = loadRegistry(ROOT);
const wc = loadBrowser(ROOT);
if (typeof wc.geometryVerifiedFor !== 'function') {
  console.log('  ✗  HARNESS DEAD: map.jsx must expose geometryVerifiedFor');
  process.exit(1);
}
if (!existsSync(F_DIR) || REG.length < 5) {
  console.log(`  ✗  HARNESS DEAD: f/ missing or registry has ${REG.length} festivals`);
  process.exit(1);
}
const sitemap = readFileSync(join(ROOT, 'sitemap.xml'), 'utf8');

// Positional claims a page may make only on verified geometry.
const POSITIONAL = [
  /\b\d+\s*(?:-\s*)?min(?:ute)?s?\s+walk/i, /\bwalk(?:ing)?\s+time/i, /\bwalk\b[^.]{0,30}\bmin/i,
  /\bleave[- ]by\b/i, /\btight\s+transition/i, /\btransition\s+is\s+(?:tight|easy|comfortable)/i,
  /\b\d+(?:\.\d+)?\s*(?:m|km|mi|miles?|meters?|metres?|feet|ft|yards?)\s+(?:away|from|to)\b/i,
  /\bdistance\s+(?:from|to|between)\b/i,
];

// Official patron-map art anywhere in the registry: never an <img> on a page.
const OFFICIAL_ART = new Set(REG.map(e => e.config.mapImage).filter(f => f && !/\.svg$/i.test(f)));

// Rows the set-times grid must hold: one per act per weekend it plays.
function expectedSetRows(cfg) {
  const timed = scheduleActs(DS[cfg.id]?.artists).filter(a => a.start);
  const shifts = weekendShifts(cfg);
  if (shifts.length > 1) return shifts.reduce((n, s) => n + timed.filter(a => actPlaysWeekend(a, s.weekend)).length, 0);
  return timed.length;
}

const GALLERY = loadGallery(ROOT);
function checkPage(entry, html, { verified }) {
  const out = [];
  const cfg = entry.config, id = cfg.id;
  const names = [...new Set((DS[id]?.artists || []).map(a => a.name).filter(Boolean))];
  const text = visibleText(html);

  // Each stage's sets run in the order of the night: a set before 08:00 comes
  // after the evening's, dated the next day.
  for (const [, list] of html.matchAll(/<ul class="sets">([\s\S]*?)<\/ul>/g)) {
    const at = [...list.matchAll(/<time datetime="([^"]+)">/g)].map(m => m[1]);
    const wrong = at.findIndex((t, i) => i && t < at[i - 1]);
    if (wrong > 0) { out.push(`a stage lists ${at[wrong]} after ${at[wrong - 1]}`); break; }
  }

  // "Checked on" (SPEC-206 C): derived here from the data, not from the
  // generator's helper. The stamp must be the newest recorded read of a source
  // the page links, so it can never be newer than a real check, and a page
  // with such a read must carry it.
  const reads = [cfg.officialEvent?.website && cfg.officialEvent, cfg.lineupSource, cfg.scheduleSource, cfg.mapSource, editionHours(cfg)]
    .filter(s => s && (s.url || s.website) && /^\d{4}-\d{2}-\d{2}$/.test(String(s.observedAt || ''))).map(s => s.observedAt).sort();
  const stamps = [...html.matchAll(/<p class="checked">Sources last checked on <time datetime="([^"]+)">([^<]+)<\/time>/g)];
  if (stamps.length > 1) out.push(`${stamps.length} "Checked on" stamps`);
  const stamp = stamps[0];
  if (!reads.length && stamp) out.push(`"Checked on ${stamp[1]}" but the data records no read of a listed source`);
  else if (reads.length && !stamp) out.push(`no "Checked on" stamp, but the data records a read on ${reads.at(-1)}`);
  else if (stamp && (stamp[1] !== reads.at(-1) || stamp[2] !== stamp[1])) out.push(`"Checked on ${stamp[2]}" but the newest recorded read is ${reads.at(-1)}`);
  // "last checked" is a claim a reader can check: the date must be printed on
  // a Sources row, and the stamp may not say every source was checked that day.
  if (stamp) {
    const srcList = (html.match(/<section class="sources"[\s\S]*?<\/section>/) || [''])[0];
    if (!new RegExp(`(read|checked) ${stamp[1]}\\b`).test(srcList)) out.push(`"Sources last checked on ${stamp[1]}" but no Sources row shows that read date`);
  }
  if (/against the sources listed below/.test(html)) out.push('stamp says every listed source was checked on its date');

  // f56: a billing line is an ACT (a B2B line holds 2 artists), so a count of
  // lines may not be printed as "artists", and its number is re-derived here.
  // "full" claims hold only when the data backs them on THIS page.
  if (/\b\d+ artists\b/.test(text)) out.push(`counts billing lines as "${text.match(/\b\d+ artists\b/)[0]}"`);
  const announced = text.match(/(\d+) (?:acts?|billed sets?) announced\./);
  if (names.length && (!announced || +announced[1] !== names.length)) out.push(`lineup count says ${announced ? announced[1] : 'nothing'}, the data has ${names.length} acts`);
  if (/full lineup is in/i.test(text)) out.push('says "the full lineup is in", which no data field records');
  const allTimed = names.length > 0 && names.every(n => scheduleActs(DS[id]?.artists).some(a => a.name === n && a.start));
  if (!allTimed && new RegExp(`full ${cfg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} schedule`).test(text)) out.push('says "the full schedule" but some acts have no time');

  // Index state.
  const noindex = /<meta name="robots" content="noindex">/.test(html);
  const shouldIndex = pageIndexable(entry, DS[id], ROOT);
  if (noindex === shouldIndex) out.push(`noindex=${noindex} but pageIndexable says ${shouldIndex} (lineup ${names.length} names)`);
  // A page with a lineup is always indexable; an indexable page without one
  // must carry its official dates (a MusicEvent startDate) and link the
  // festival's own site they came from.
  if (names.length && noindex) out.push('has a lineup but is noindex');
  if (!names.length && !noindex && !/"startDate": "\d{4}-\d{2}-\d{2}"/.test(html)) out.push('indexable without a lineup or official dates');

  // Map section iff a plate or an official map page.
  const plate = plateFor(cfg, ROOT);
  const wantMap = !!plate || !!(cfg.mapSource && cfg.mapSource.url);
  const hasMap = /id="map-h"/.test(html);
  if (hasMap !== wantMap) out.push(`map section present=${hasMap}, expected ${wantMap} (plate=${!!plate}, mapSource=${!!cfg.mapSource})`);
  const mapSec = section(html, 'map-h') || '';

  // Past editions, read from data/historical/index.json. A gated festival
  // shows its newest edition as the "Look back" section and the rest under
  // "Earlier editions"; an open one lists every edition under "Past editions".
  // Each edition reads its own artist and set counts, and a lineup_only
  // edition says "set times not verified", never "0 sets": none were archived.
  // Only EARLIER years: a finished festival's own year can be in the library
  // too (a 2026 edition kept from its live schedule), and is never its own
  // past edition.
  const past = HIST.filter(e => e.festivalId === id.replace(/-\d{4}$/, '') && e.year < +id.slice(-4));
  const lookText = visibleText(section(html, 'lookback-h') || '');
  const pastLines = (section(html, 'past-h') || '').split('</li>').map(visibleText);
  const pastText = [lookText, ...pastLines].join(' ');
  const shown = /id="(past|lookback)-h"/.test(html);
  // A year the scan calendar dates whose lineup is not in the library yet is
  // listed too, read from the calendar here: its dates, its venue and
  // "lineup coming", never a count, and never the look-back.
  const pageYear = +id.slice(-4);
  const calYears = CAL.filter(e => e.festivalId === id.replace(/-\d{4}$/, '') && e.year < pageYear && !HIST.some(h => h.festivalId === e.festivalId && h.year === e.year));
  // A first edition the library already holds (its own year, kept from its
  // live schedule) still shows the section, for its own tile.
  const ownYear = HIST.some(e => e.festivalId === id.replace(/-\d{4}$/, '') && e.year === pageYear);
  if (!!(past.length || calYears.length || ownYear) !== shown) out.push(`past-editions section present=${shown}, library has ${past.length}, calendar ${calYears.length} more, own year ${ownYear}`);
  for (const e of calYears) {
    const line = pastLines.find(l => l.includes(`${e.name} —`));
    if (!line) { out.push(`past editions do not list the dates-only year "${e.name}"`); continue; }
    if (!/, lineup coming$/.test(line.trim())) out.push(`dates-only year "${e.name}" does not end "lineup coming"`);
    if (/\bacts?\b|\bsets\b/.test(line)) out.push(`dates-only year "${e.name}" claims a count`);
    if (e.venue && !line.includes(e.venue)) out.push(`dates-only year "${e.name}" does not name its venue ${e.venue}`);
    if (lookText.includes(`${e.name} ·`)) out.push(`dates-only year "${e.name}" is the look-back`);
  }
  for (const e of past) {
    const look = lookText.includes(`${e.name} ·`);
    const line = look ? lookText : pastLines.find(l => l.includes(`${e.name} —`));
    if (!line) { out.push(`past editions do not list "${e.name}"`); continue; }
    if (!look && !line.includes(`, ${e.counts.artists} act${e.counts.artists === 1 ? '' : 's'}`)) out.push(`past editions do not read "${e.name}" with ${e.counts.artists} acts`);
    if (e.completeness === 'lineup_only' ? !/set times not verified/i.test(line) : !line.includes(`${e.counts.sets} sets`))
      out.push(`past editions do not read "${e.name}" as ${e.completeness === 'lineup_only' ? 'set times not verified' : `${e.counts.sets} sets`}`);
  }
  if (/\b0 sets\b/.test(pastText)) out.push('past editions claim "0 sets"');
  if (/\bmap of\b/i.test(visibleText(mapSec))) out.push('map section says "map of"');

  // Images: our own plate and nothing else. Official festival photos were
  // removed by lane ruling: PROVENANCE.md records where card art came from,
  // not a right to republish it, so festival-art/ never reaches a public page
  // (in-app card art is unaffected). One exception, by Jake's ruling
  // (2026-11-29, option (a)): our own App Store QR, only at its path and only
  // while its bytes match the decoded file's pinned sha256 (lib/app-qr.mjs).
  // And this festival's own openly licensed gallery (data/festival-gallery.js,
  // Wikimedia Commons), each shown with its credit (test-festival-gallery.mjs).
  const pics = galleryFor(GALLERY, cfg.id).map(p => `/${p.file}`);
  const allowed = new Set([plate && `/${plate.file}`, QR_OK && APP_QR_SRC, ...pics].filter(Boolean));
  for (const m of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = m[0];
    const src = (/\bsrc="([^"]*)"/.exec(tag) || [])[1] || '';
    const file = src.replace(/^\//, '');
    if (OFFICIAL_ART.has(file)) out.push(`embeds official map art ${src}`);
    if (/^festival-art\//.test(file)) out.push(`embeds festival card art ${src}`);
    if (!allowed.has(src)) out.push(`image ${src} is not this festival's own plate`);
    if (!/\bwidth="\d+"/.test(tag) || !/\bheight="\d+"/.test(tag)) out.push(`image ${src} has no width/height`);
    if (existsSync(join(ROOT, file)) && statSync(join(ROOT, file)).size > MAX_PAGE_IMAGE_BYTES) out.push(`image ${src} is over the page image budget`);
    if (plate && src === `/${plate.file}` && !/\bloading="lazy"/.test(tag)) out.push('plate image is not lazy');
  }

  // Plate: a numbered marker per positioned stage, a key, and the unplaced named.
  if (plate) {
    const stages = (DS[id]?.stages || []).filter(s => !isPlaceholderStage(s));
    const placed = stages.filter(s => s.x != null && s.y != null);
    const pins = (mapSec.match(/class="pin"/g) || []).length;
    if (pins !== placed.length) out.push(`plate has ${pins} markers for ${placed.length} positioned stages`);
    const key = /<ol class="platekey">([\s\S]*?)<\/ol>/.exec(mapSec);
    const keyed = key ? [...key[1].matchAll(/<li>(.*?)<\/li>/g)].map(x => decode(x[1])) : [];
    if (keyed.join('|') !== placed.map(s => s.name).join('|')) out.push('plate key does not list the positioned stages in marker order');
    const caption = visibleText((/<figcaption>([\s\S]*?)<\/figcaption>/.exec(mapSec) || [])[1] || '');
    if (!caption.startsWith(plate.desc)) out.push('plate caption is not the plate\'s own <desc>');
    for (const s of stages.filter(s => s.x == null || s.y == null)) {
      if (!caption.includes(s.name)) out.push(`stage ${s.name} has no position and the caption does not say so`);
    }
  }

  // Positional claims.
  if (!verified) {
    const hit = POSITIONAL.find(p => p.test(text));
    if (hit) out.push(`positional claim ${hit} on unverified geometry`);
  }

  // Lineup: every name, once, in its own row.
  const lineup = section(html, 'lineup-h') || '';
  // A name is a <span class="act"> or, when it is one performer with an
  // artist page, an <a class="act" href="/artists/…/">.
  const acts = [...lineup.matchAll(/<(span|a) class="act"(?: href="\/artists\/[^"]+\/")?>(.*?)<\/\1>/g)].map(x => decode(x[2]));
  const missing = names.filter(n => !acts.includes(n));
  if (missing.length) out.push(`lineup is missing ${missing.length} act(s), e.g. ${missing[0]}`);
  // A whole-name artist link is for ONE performer. A billed collaboration
  // ("A.M.C w/ Phantom") linking as one artist sends a reader to the wrong page.
  // A parenthetical is an alias's gloss, not a billing: "Leveltronics
  // (Subtronics B2B Level Up)" is one act.
  // ONE_ACT: names that read like a collaboration but are one act's own name.
  const collab = [...lineup.matchAll(/<a class="act"[^>]*>(.*?)<\/a>/g)].map(x => decode(x[1])).filter(n => !ONE_ACT.has(n) && /\s(b2b|b3b|w\/|with|vs\.?)\s/i.test(n.replace(/\([^)]*\)/g, '')));
  if (collab.length) out.push(`collaboration linked as one artist: ${collab[0]}`);
  if (acts.length !== new Set(acts).size) out.push('lineup repeats a name');
  if (/Schedule TBA/.test(visibleText(lineup))) out.push('lineup shows the placeholder stage');
  // A one-day (or absent) dayDates is a bucket, not a published day split.
  // Read off the slot text, where a day would print, for ANY date shape: a
  // one-day bucket's name is itself a range ("Oct 16–17").
  const slotText = [...lineup.matchAll(/<span class="slots">(.*?)<\/span>/g)].map(x => visibleText(x[1])).join(' ');
  if (Object.keys(cfg.dayDates || {}).length <= 1
      && /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}\b/.test(slotText)) {
    out.push('lineup shows a day for a festival with no day split');
  }

  // Set times: the right number of rows, unique anchors, every lineup link lands.
  const ids = [...html.matchAll(/<li id="(set-[^"]+)"/g)].map(x => x[1]);
  const want = expectedSetRows(cfg);
  if (ids.length !== want) out.push(`set-time grid has ${ids.length} rows, data implies ${want}`);
  if (ids.length !== new Set(ids).size) out.push('set-time anchors are not unique');
  const idSet = new Set(ids);
  const dangling = [...lineup.matchAll(/href="#(set-[^"]+)"/g)].map(x => x[1]).filter(x => !idSet.has(x));
  if (dangling.length) out.push(`${dangling.length} lineup link(s) land nowhere, e.g. #${dangling[0]}`);

  // JSON-LD parses; its dates are the visible dates.
  const lds = [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)].map(m => {
    try { return JSON.parse(m[1]); } catch { out.push('a JSON-LD block does not parse'); return null; }
  }).filter(Boolean);
  const ev = lds.find(d => d['@type'] === 'MusicEvent');
  const d = eventDates(cfg);
  if (!ev) out.push('no MusicEvent JSON-LD');
  else if (d && (ev.startDate !== d.start || ev.endDate !== d.end)) out.push(`JSON-LD dates ${ev.startDate}..${ev.endDate} are not the visible ${d.start}..${d.end}`);
  if (!text.includes(decode(cfg.dates))) out.push('the visible dates string is not on the page');
  const crumbs = lds.find(x => x['@type'] === 'BreadcrumbList');
  if (!crumbs) out.push('no BreadcrumbList JSON-LD');
  // "Festivals" leads to the festival hub a person can read (/f/), not the
  // app root, whose static list the SPA replaces on boot; the hub must list it.
  if (!FEST_HUB.includes(`<a href="/f/${cfg.id}/">`)) out.push(`f/index.html does not list /f/${cfg.id}/`);
  const festCrumb = crumbs?.itemListElement?.find(x => x.name === 'Festivals');
  if (crumbs && festCrumb?.item !== `https://plursky.com${FEST_LIST}`) out.push(`BreadcrumbList "Festivals" is ${festCrumb?.item}, not ${FEST_LIST}`);
  if (!html.includes(`<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Plursky</a> › <a href="${FEST_LIST}">Festivals</a>`)) out.push(`visible breadcrumb "Festivals" does not link ${FEST_LIST}`);
  // GSC Events fields (2026-11-11): image, organizer.url, offers. Each from
  // our own files or a real URL already in the data, never invented.
  if (ev) {
    const ORIGIN = 'https://plursky.com';
    // image: always present, and always ours (the plate, else the share card).
    const ours = plate ? `${ORIGIN}/${plate.file}` : `${ORIGIN}/og-card.png`;
    if (ev.image !== ours) out.push(`JSON-LD image ${ev.image} is not ours (want ${ours})`);
    else if (!existsSync(join(ROOT, ev.image.slice(ORIGIN.length + 1)))) out.push(`JSON-LD image ${ev.image} is not a file in the repo`);
    // organizer.url: the festival's own official site, or nothing. Never
    // plursky.com: the organizer is the festival brand, not us.
    const site = cfg.officialEvent && cfg.officialEvent.website;
    const org = ev.organizer;
    if (org && org.url && /(^|\.)plursky\.com/i.test(new URL(org.url).hostname)) out.push(`organizer.url ${org.url} names Plursky as the organizer's site`);
    if (org && site && /^https:/.test(site) && org.url !== site) out.push(`organizer.url ${org.url} is not the official site ${site}`);
    if (org && !site && org.url) out.push(`organizer.url ${org.url} has no official site in the data behind it`);
    // offers: only the festival's own ticket link, printed on the page, and
    // only before the edition ends. A price, currency or stock only as the
    // reading in festival-facts.json `offer` says, and only beside the same
    // words in the Tickets cell; never a sale date, range or other field. Days within one
    // of the end date are not judged here (time zones).
    // The festival's own ticket link, else the one read off its official
    // site into data/festival-facts.json.
    const tix = (cfg.officialEvent && cfg.officialEvent.tickets) || festivalFacts(cfg.id)?.tickets;
    const end = d && d.end ? Date.parse(d.end.slice(0, 10) + 'T00:00:00Z') : NaN;
    const daysLeft = (end - Date.now()) / 864e5;
    if (ev.offers) {
      if (!tix || ev.offers.url !== tix) out.push(`offers.url ${ev.offers.url} is not the ticket link in the data (${tix || 'none'})`);
      const rec = festivalFacts(cfg.id)?.offer;
      for (const k of ['lowPrice', 'highPrice', 'validFrom']) if (k in ev.offers) out.push(`offers claims ${k}, which no data records`);
      const claims = ['price', 'priceCurrency', 'availability'].some(k => k in ev.offers);
      if (claims && !rec) out.push('offers claims a price or stock, which no data records');
      if (claims && rec) {
        // Either the whole reading or none of it (it drops off once stale).
        const want = rec.availability === 'SoldOut' ? {} : { price: rec.price, priceCurrency: rec.currency };
        for (const k of ['price', 'priceCurrency']) if (ev.offers[k] !== want[k]) out.push(`offers ${k} ${ev.offers[k]} is not the recorded reading (${want[k] ?? 'none'})`);
        if (ev.offers.availability !== `https://schema.org/${rec.availability}`) out.push(`offers availability ${ev.offers.availability} is not the recorded ${rec.availability}`);
        const cell = (/<div><dt>Tickets<\/dt><dd>(.*?)<\/dd><\/div>/.exec(html) || [])[1] || '';
        const words = rec.availability === 'SoldOut' ? 'Sold out when ' : `${esc(rec.pass)}: ${esc(offerPriceText(rec))}, `;
        if (!cell.includes(words) || !cell.includes(`<a href="${esc(rec.url)}" rel="noopener">checked `)) out.push('offers claims a price or stock the Tickets cell does not show');
      } else if (/<div><dt>Tickets<\/dt><dd>[^\n]*(checked [A-Z][a-z]{2} \d)/.test(html)) out.push('Tickets cell shows a price or stock the offers markup does not carry');
      if (!html.includes(`<a href="${ev.offers.url}"`)) out.push('offers names a ticket link the page does not show');
      if (daysLeft < -1) out.push('offers on an edition that has ended');
    } else if (tix && /^https:/.test(tix) && daysLeft > 1) {
      out.push(`ticket link ${tix} is in the data but the upcoming edition has no offers`);
    }
  }

  // Sources: a page that lists acts names where they came from. Lineup-only
  // festivals had no Sources row at all (III Points listed 218 acts citing
  // nothing), so a lineup needs a Lineup row or a Set times row.
  const sources = section(html, 'sources-h') || '';
  const cites = (label) => new RegExp(`<li>${label}: <a href="https?://`).test(sources);
  if (names.length && !cites('Lineup') && !cites('Set times')) out.push('lists acts but Sources names no lineup or set-times source');
  // A preview with no lineup still points at the festival itself: its OWN
  // site, not merely some external link. Once Watch & listen carries
  // Instagram/X links, "any external link" stopped meaning "the festival".
  const site = cfg.officialEvent && cfg.officialEvent.website;
  if (!names.length && !(site && html.includes(`<a href="${site}"`))) out.push('an empty preview links no official site');

  return out;
}

// ── Every registry festival ──────────────────────────────────────────
const verifiedIds = new Set(REG.map(e => e.config.id).filter(id => wc.geometryVerifiedFor(id)));
let plates = 0, links = 0, noindexed = 0, multiWeekend = 0;
for (const entry of REG) {
  const id = entry.config.id;
  const file = join(F_DIR, id, 'index.html');
  if (!existsSync(file)) { fail(`${id}: no page at f/${id}/index.html`); continue; }
  const html = readFileSync(file, 'utf8');
  const problems = checkPage(entry, html, { verified: verifiedIds.has(id) });
  if (problems.length) for (const p of problems) fail(`${id}: ${p}`);
  else ok();
  const loc = `<loc>https://plursky.com/f/${id}/</loc>`;
  const indexable = !/content="noindex"/.test(html);
  if (sitemap.includes(loc) !== indexable) fail(`${id}: in sitemap=${sitemap.includes(loc)} but indexable=${indexable}`);
  else ok();
  if (/class="plate"/.test(html)) plates++;
  if (/id="map-h"/.test(html) && !/class="plate"/.test(html)) links++;
  if (!indexable) noindexed++;
  if (/id="weekend-2"/.test(html)) multiWeekend++;
}
// Every page a directory holds belongs to the registry.
for (const d of readdirSync(F_DIR, { withFileTypes: true })) {
  if (d.isDirectory() && !REG.some(e => e.config.id === d.name)) fail(`f/${d.name}/ has no registry festival`);
}

// Each branch has to be exercised, or its rule is unproven. Once every
// registry page is indexable, the noindex branch is proven on a synthetic
// undated preview instead (same rule, same function).
const undated = { available: false, config: { id: 'synthetic-undated-2099', dates: 'Dates TBA', officialEvent: { website: 'https://example.com/', observedAt: '2099-01-01' } } };
const dated = { available: false, config: { ...undated.config, dates: 'Jun 1–2, 2099' } };
const ruleNoindex = !pageIndexable(undated, {}, ROOT) && pageIndexable(dated, {}, ROOT) ? 1 : 0;
for (const [what, n] of [['plate', plates], ['official-map link only', links], ['noindex', noindexed || ruleNoindex], ['multi-weekend', multiWeekend]]) {
  if (!n) fail(`no page exercised the ${what} branch — its rule is UNPROVEN`); else ok();
}

// ── The mutations the spec names, and a control ──────────────────────
const byId = (id) => REG.find(e => e.config.id === id);
const pageOf = (id) => readFileSync(join(F_DIR, id, 'index.html'), 'utf8');
// A ribbon tile opens with its year, set big and hidden from screen readers.
const datesOnly = REG.find(e => /<li>(?:<span class="yr" aria-hidden="true">\d{4}<\/span>)?<a href="\/\?tab=past&amp;edition=[^"]+">[^\n]*?, lineup coming<\/li>/.test(pageOf(e.config.id)));

// Committed collaboration fixture (lane III, #619). "A.M.C w/ Phantom": A.M.C
// has no artist page, Phantom has one. The billed name stays text and only
// Phantom is linked after it; the first build linked the whole name to
// Phantom's page. EDC Las Vegas 2026 has ended, so this row is stable.
const AMC_ROW = '<span class="act">A.M.C w/ Phantom</span> <span class="slots"><a href="/artists/phantom/">Phantom</a></span>';
if (!existsSync(join(F_DIR, 'edc-lv-2026', 'index.html'))) fail('collaboration fixture: f/edc-lv-2026/ is missing');
else if (!pageOf('edc-lv-2026').includes(AMC_ROW)) fail('collaboration fixture: edc-lv-2026 no longer prints "A.M.C w/ Phantom" as text with only Phantom linked after it');
else ok();
const unverified = REG.find(e => !verifiedIds.has(e.config.id) && /class="plate"/.test(pageOf(e.config.id)));
const verified = REG.find(e => verifiedIds.has(e.config.id) && existsSync(join(F_DIR, e.config.id, 'index.html')));
const artFestival = REG.find(e => e.config.mapImage && !/\.svg$/i.test(e.config.mapImage));
const withLineup = REG.find(e => (DS[e.config.id]?.artists || []).length > 1);
const WALK = '<p>It is a 12 min walk from the main stage.</p>';
// Rewrites the page's MusicEvent JSON-LD through `fn`, leaving the rest as is.
const editEvent = (html, fn) => html.replace(/(<script type="application\/ld\+json">\s*)([\s\S]*?)(\s*<\/script>)/g, (all, a, body, b) => {
  let d; try { d = JSON.parse(body); } catch { return all; }
  if (d['@type'] !== 'MusicEvent') return all;
  fn(d); return a + JSON.stringify(d) + b;
});
const eventOf = (id) => { const m = pageOf(id).match(/<script type="application\/ld\+json">\s*(\{[\s\S]*?"MusicEvent"[\s\S]*?\})\s*<\/script>/); try { return m ? JSON.parse(m[1]) : null; } catch { return null; } };
const withOffers = REG.find(e => eventOf(e.config.id)?.offers);
const withOffersNoReading = REG.find(e => eventOf(e.config.id)?.offers && !festivalFacts(e.config.id)?.offer);
// The offer mutations need a page that shows a reading. Published readings
// expire after OFFER_DAYS, so when none is current the fixture is a page with
// a recorded reading put back in, in the generator's own wording.
const fixturePages = new Map();
const fixtureDay = d => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const OFFER_FEES = { included: 'incl. fees', extra: 'plus fees', unstated: 'fees not stated' };
function showReading(html, rec) {
  const fields = rec.availability === 'SoldOut' ? '' : `,\n$2"price": ${JSON.stringify(rec.price)},\n$2"priceCurrency": ${JSON.stringify(rec.currency)}`;
  const line = rec.availability === 'SoldOut'
    ? ` <span class="sub">Sold out when <a href="${esc(rec.url)}" rel="noopener">checked ${fixtureDay(rec.checked)}</a></span>`
    : ` <span class="sub">${esc(rec.pass)}: ${esc(offerPriceText(rec))}, ${OFFER_FEES[rec.fees]}, <a href="${esc(rec.url)}" rel="noopener">checked ${fixtureDay(rec.checked)}</a></span>`;
  return html
    .replace(/("@type": "Offer",\n(\s*)"url": "[^"]+")/, `$1${fields},\n$2"availability": "https://schema.org/${rec.availability}"`)
    .replace(/(<div><dt>Tickets<\/dt><dd><a [^>]*>Official tickets<\/a>)(<\/dd>)/, `$1${line}$2`);
}
function offerFixture(availability) {
  const shown = REG.find(e => { const o = eventOf(e.config.id)?.offers; return availability === 'SoldOut' ? o?.availability === 'https://schema.org/SoldOut' : !!o?.price; });
  if (shown) return shown;
  const entry = REG.find(e => { const o = eventOf(e.config.id)?.offers; const rec = festivalFacts(e.config.id)?.offer; return o && !('availability' in o) && rec?.availability === availability; });
  if (!entry) return null;
  const html = showReading(pageOf(entry.config.id), festivalFacts(entry.config.id).offer);
  const problems = checkPage(entry, html, { verified: verifiedIds.has(entry.config.id) });
  if (problems.length) { fail(`offer fixture ${entry.config.id}: the reading put back in is flagged: ${problems[0]}`); return null; }
  ok();
  fixturePages.set(entry.config.id, html);
  return entry;
}
const withReading = offerFixture('InStock');
const withSoldOut = offerFixture('SoldOut');
const withOrgUrl = REG.find(e => eventOf(e.config.id)?.organizer?.url);
const endedWithTickets = REG.find(e => {
  const t = e.config.officialEvent && e.config.officialEvent.tickets, d = eventDates(e.config);
  return t && d && Date.parse(d.end.slice(0, 10) + 'T00:00:00Z') < Date.now() - 2 * 864e5;
});
const mutants = [
  // The QR exception stays one path wide: a second, unpinned image is still flagged.
  ['an unpinned image beside the QR', byId('edc-lv-2026'), (h) => h.replace('</main>', `<img src="/app-qr-2.svg" width="10" height="10">\n</main>`), false],
  // The breadcrumb sending people back into the app root instead of the list.
  ['a breadcrumb into the app root', byId('edc-lv-2026'), (h) => h.replace(`<a href="${FEST_LIST}">Festivals</a>`, '<a href="/#festivals">Festivals</a>'), false],
  ['a JSON-LD breadcrumb into the app root', byId('edc-lv-2026'), (h) => h.replace(`"https://plursky.com${FEST_LIST}"`, '"https://plursky.com/#festivals"'), false],
  ['an embedded official map', artFestival, (h) => h.replace('</main>', `<img src="/${artFestival.config.mapImage}" width="10" height="10">\n</main>`), false],
  // The ruled-out photo coming back: festival card art on a public page.
  ['official festival card art', byId('acl-2026'), (h) => h.replace('</main>', `<img src="/festival-art/acl-2026.webp" width="10" height="10">\n</main>`), false],
  // The collaboration fixture above, linked whole to one performer's page.
  ['a collaboration linked whole to one artist', byId('edc-lv-2026'), (h) => h.replace(AMC_ROW, '<a class="act" href="/artists/phantom/">A.M.C w/ Phantom</a>'), false],
  ['a dropped act', withLineup, (h) => h.replace(/\n      <li><span class="act">[^\n]*<\/li>/, ''), false],
  ['a walk-time sentence on unverified geometry', unverified, (h) => h.replace('</main>', `${WALK}\n</main>`), false],
  // A lineup-only page losing its only source line, and a preview losing its
  // only official link.
  ['an acts page with both source rows dropped', byId('iii-points-2026'), (h) => h.replace(/\n\s*<li>(?:Lineup|Set times): [^\n]*<\/li>/g, ''), false],
  ['an empty preview with its official links dropped', byId('coachella-2027'), (h) => h.replace(/<a href="https:\/\/www\.coachella\.com\/[^"]*"[^>]*>[^<]*<\/a>/g, 'coachella'), false], // site AND maps page
  // A lineup-only past edition relabelled with the zero its sets list happens to hold.
  ['a lineup-only past edition shown as "0 sets"', byId('nocturnal-wonderland-2026'), (h) => h.replace(', set times not verified</li>', ', 0 sets</li>'), false],
  // A dates-only year dropped from the list, and one given a count it has no source for.
  // The fixture is the first page that still lists a dates-only year, so it
  // follows the data as past lineups are added.
  ['a dates-only past year dropped', byId('ultra-miami-2026'), (h) => h.replace(/\s*<li>(?:<span class="yr" aria-hidden="true">\d{4}<\/span>)?<a href="(?:\/\?tab=past&amp;edition=ultra-miami-2025|\/past\/ultra-miami-2025\/)">[\s\S]*?<\/li>/, ''), false],
  ['a dates-only past year given a count', datesOnly, (h) => h.replace(/(<li>(?:<span class="yr" aria-hidden="true">\d{4}<\/span>)?<a href="\/\?tab=past&amp;edition=[^"]+">[^\n]*?), lineup coming<\/li>/, '$1, 120 acts, lineup coming</li>'), false],
  // Control: the same sentence on VERIFIED geometry is not what the rule forbids.
  ['a walk-time sentence on verified geometry', verified, (h) => h.replace('</main>', `${WALK}\n</main>`), true],
  // GSC Events fields. Fixtures are chosen by what the data holds, so they
  // follow festivals as they open and end.
  ['MusicEvent image dropped', withLineup, (h) => editEvent(h, e => { delete e.image; }), false],
  ['MusicEvent image swapped to festival card art', byId('acl-2026'), (h) => editEvent(h, e => { e.image = 'https://plursky.com/festival-art/acl-2026.webp'; }), false],
  ['organizer.url set to plursky.com', withOrgUrl, (h) => editEvent(h, e => { e.organizer.url = 'https://plursky.com/'; }), false],
  ['offers with an invented price', withOffersNoReading, (h) => editEvent(h, e => { e.offers.price = '199'; e.offers.priceCurrency = 'USD'; }), false],
  ['offers price changed from the recorded reading', withReading, (h) => editEvent(h, e => { e.offers.price = '1.00'; }), false],
  ['offers sold out where the reading says on sale', withReading, (h) => editEvent(h, e => { e.offers.availability = 'https://schema.org/SoldOut'; }), false],
  ['offers on sale where the reading says sold out', withSoldOut, (h) => editEvent(h, e => { e.offers.availability = 'https://schema.org/InStock'; }), false],
  ['offers with a sale date no data records', withReading, (h) => editEvent(h, e => { e.offers.validFrom = '2026-01-01'; }), false],
  ['a price in the markup the Tickets cell does not show', withReading, (h) => h.replace(/ <span class="sub">[^<]*: [^<]*, <a [^>]*>checked [^<]*<\/a><\/span>/, ''), false],
  ['a price in the Tickets cell the markup does not carry', withReading, (h) => editEvent(h, e => { delete e.offers.price; delete e.offers.priceCurrency; delete e.offers.availability; }), false],
  // Control: a reading gone stale leaves the bare link in both places.
  ['a stale reading dropped from markup and cell', withReading, (h) => h.replace(/ <span class="sub">[^<]*: [^<]*, <a [^>]*>checked [^<]*<\/a><\/span>/, '').replace(/("url": "[^"]+"),\n\s*"price": [^\n]*\n\s*"priceCurrency": [^\n]*\n\s*"availability": "[^"]+"/, '$1'), true],
  ['offers dropped on an upcoming edition with a ticket link', withOffers, (h) => editEvent(h, e => { delete e.offers; }), false],
  ['offers on an edition that has ended', endedWithTickets, (h) => editEvent(h, e => { e.offers = { '@type': 'Offer', url: endedWithTickets.config.officialEvent.tickets }; }), false],
  // SPEC-206 C: a stamp newer than the last real check, and a dropped stamp.
  ['"Checked on" moved past the last recorded read', withLineup, (h) => h.replace(/(<p class="checked">Sources last checked on <time datetime=")([^"]+)(">)([^<]+)/, (a, p, d, q) => `${p}2099-01-01${q}2099-01-01`), false],
  ['"Checked on" stamp dropped', withLineup, (h) => h.replace(/  <p class="checked">[^\n]*\n/, ''), false],
  ['"Checked on" date missing from every Sources row', withLineup, (h) => h.replace(/<section class="sources"[\s\S]*?<\/section>/, (sec) => sec.replace(/(read|checked) \d{4}-\d{2}-\d{2}/g, '$1 earlier')), false],
  ['old "checked against the sources listed below" wording back', withLineup, (h) => h.replace(/(<\/time>)\.<\/p>/, '$1 against the sources listed below.</p>'), false],
  // f56: the act count and the "full" claims.
  ['the act count printed as "artists"', withLineup, (h) => h.replace(/(\d+) acts announced/, '$1 artists announced'), false],
  ['the act count off by one', withLineup, (h) => h.replace(/(\d+) acts announced/, (a, n) => `${+n + 1} acts announced`), false],
  ['"the full lineup is in" back', REG.find(e => e.available && e.scheduleTBA && /lineup announced so far/.test(pageOf(e.config.id))), (h) => h.replace(' with the lineup announced so far.', ' — the full lineup is in.'), false],
  ['"full schedule" on a page with untimed acts', REG.find(e => /set times Plursky has are/.test(pageOf(e.config.id))), (h) => h.replace(/The ([^<"]+?) set times Plursky has are/g, 'The full $1 schedule is'), false],
  // Both places the page prints the link: the Sources row and the facts cell.
  ['offers whose ticket link the page does not show', withOffers, (h) => h.replace(/\n\s*<li>Tickets: [^\n]*<\/li>/, '').replace(/\n\s*<div><dt>Tickets<\/dt>[^\n]*<\/div>/, ''), false],
];
for (const [label, entry, mutate, shouldPass] of mutants) {
  if (!entry) { fail(`mutation "${label}": no fixture festival — the mutation cannot run`); continue; }
  const id = entry.config.id;
  const base = fixturePages.get(id) ?? pageOf(id);
  const mutated = mutate(base);
  if (mutated === base) { fail(`mutation "${label}" did not land on ${id}`); continue; }
  const problems = checkPage(byId(id), mutated, { verified: verifiedIds.has(id) });
  if (shouldPass ? problems.length : !problems.length) {
    fail(`mutation "${label}" on ${id}: ${shouldPass ? 'flagged ' + problems[0] : 'NOT caught'}`);
  } else ok();
}

if (failed) {
  console.log(`\n  ${failed}/${checks} checks FAILED`);
  process.exit(1);
}
console.log(`  ✓ festival pages: ${checks} checks across ${REG.length} pages (plates ${plates}, official-map links ${links}, noindex ${noindexed}, multi-weekend ${multiWeekend}; ${mutants.filter(m => !m[3]).length} mutations caught, ${mutants.filter(m => m[3]).length} control passed)`);
