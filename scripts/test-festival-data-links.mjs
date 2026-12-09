#!/usr/bin/env node
// Every festival page links Plursky's data for that festival (Jake,
// 2026-12-05: "make sure our data is linked to each festival page"):
//   - each year the Past Festivals library holds for the festival, the page's
//     own finished year included, opens from the page (?tab=past&edition=<id>),
//     or through its own /past/<id>/ page, which must exist and open it;
//   - each dates-only year the scan calendar holds opens the same way;
//   - each artist link lands on an artist page on disk.
// Reads the committed pages; no browser.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const idx = JSON.parse(readFileSync(join(ROOT, 'data/historical/index.json'), 'utf8')).editions || [];
const cal = existsSync(join(ROOT, 'data/historical/scan-calendar.json'))
  ? JSON.parse(readFileSync(join(ROOT, 'data/historical/scan-calendar.json'), 'utf8')).editions || [] : [];
const pages = readdirSync(join(ROOT, 'f')).filter(d => /-\d{4}$/.test(d) && existsSync(join(ROOT, 'f', d, 'index.html')));

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const families = new Set([...idx, ...cal].map(e => e.festivalId));
const held = new Set(idx.map(e => `${e.festivalId}:${e.year}`));

check(pages.length > 0, 'no festival pages found');
for (const id of pages) {
  const [, base, y] = /^(.*)-(\d{4})$/.exec(id); const year = +y;
  const html = readFileSync(join(ROOT, 'f', id, 'index.html'), 'utf8');
  const links = new Set([...html.matchAll(/href="([^"]+)"/g)].map(m => m[1].replace(/&amp;/g, '&')));
  const want = [
    ...idx.filter(e => e.festivalId === base && e.year <= year),
    ...cal.filter(e => e.festivalId === base && e.year < year && !held.has(`${base}:${e.year}`) && e.days?.length),
  ];
  for (const e of want) {
    const viaPage = links.has(`/past/${e.id}/`) && existsSync(join(ROOT, 'past', e.id, 'index.html'))
      && readFileSync(join(ROOT, 'past', e.id, 'index.html'), 'utf8').includes(`href="/?tab=past&amp;edition=${e.id}"`);
    check(viaPage || links.has(`/?tab=past&edition=${e.id}`), `${id}: ${e.name || e.id} is in Plursky but the page does not link it`);
  }
  for (const h of links) if (h.startsWith('/artists/'))
    check(existsSync(join(ROOT, decodeURIComponent(h.split('#')[0]), 'index.html')), `${id}: links ${h}, which has no page`);
}
// Every festival in the library has a page to be linked from.
for (const f of families) check(pages.some(p => p.startsWith(f + '-') && /^\d{4}$/.test(p.slice(f.length + 1))), `${f} has years in Plursky but no festival page`);

if (failed) { console.log(`✗ festival data links: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ festival data links: ${checks} checks (${pages.length} pages link every library and calendar year, the page's own finished year included, and artist links land on real pages)`);
