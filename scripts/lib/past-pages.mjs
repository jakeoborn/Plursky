// Which Past Festivals editions get their own crawlable /past/<id>/ page.
// One rule, read by gen-past-pages.mjs (writes the pages) and
// gen-festival-pages.mjs (links each year on a festival page to its page),
// so a link never points at a page that was not written.
//
//   - at least MIN_ACTS acts on record (a thinner year stays in the app), and
//   - not a festival registry id: a finished 2026 edition already has its
//     /f/<id>/ page, which stays that edition's one canonical page, and
//   - not kept from the app's live 2026 schedule (liveSource): that is the
//     same schedule the festival's /f/ page already prints, sometimes under
//     another id (edc-las-vegas-2026 is /f/edc-lv-2026/).
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { loadRegistry } from './load-registry.mjs';

export const MIN_ACTS = 10;
const _cache = new Map();
export function pastPageIds(root, regIds) {
  if (_cache.has(root)) return _cache.get(root);
  const idx = path.join(root, 'data', 'historical', 'index.json');
  const reg = regIds || new Set(loadRegistry(root).REG.map(e => e.config.id));
  const out = new Set(existsSync(idx) ? JSON.parse(readFileSync(idx, 'utf8')).editions
    .filter(e => (e.counts?.artists ?? 0) >= MIN_ACTS && !reg.has(e.id) && !e.liveSource).map(e => e.id) : []);
  _cache.set(root, out);
  return out;
}

// Which of those pages Google is asked to list. A year with no set times and a
// short bill says little beyond a list of names, so its page carries
// <meta name="robots" content="noindex, follow"> and stays out of
// sitemap-past.xml. The page and every link to it stay. A year is listed again on
// the next run once it has set times or INDEX_MIN_ACTS acts.
export const INDEX_MIN_ACTS = 20;
export function pastPageListed(e) {
  const timed = e.completeness !== 'lineup_only' && (e.counts?.sets ?? 0) > 0;
  return timed || (e.counts?.artists ?? 0) >= INDEX_MIN_ACTS;
}

// The short name people type for a festival, where the full name does not
// contain it ("dwp 2015 lineup" was the most common search that reached a /past/
// page, and none of them said DWP). Only names in wide use.
export const SHORT_NAMES = { dwp: 'DWP', acl: 'ACL', 'governors-ball': 'Gov Ball', lollapalooza: 'Lolla', 'lights-all-night': 'LAN', 'lightning-in-a-bottle': 'LIB' };
