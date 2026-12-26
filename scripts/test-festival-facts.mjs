#!/usr/bin/env node
// Ages, camping and tickets on the 2027 festival pages come from each
// festival's official site (Jake, 2026-12-05: "Yes, gather them"), and each
// fact links the page that says so. This checks data/festival-facts.json and
// the committed /f/ pages that show it:
//   - every entry names a festival page on disk, and every link is https with
//     no query string or fragment (no tracking or session bits);
//   - every edition is a year or "undated", and a page shows which;
//   - each page with facts shows an Ages and/or Camping cell linking the same
//     source, and the note saying where the facts came from;
//   - pages without facts (past years included) show neither cell.
// Reads the committed pages; no browser.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const data = JSON.parse(readFileSync(join(ROOT, 'data/festival-facts.json'), 'utf8'));
const facts = data.festivals || {};
const pages = readdirSync(join(ROOT, 'f')).filter(d => /-\d{4}$/.test(d) && existsSync(join(ROOT, 'f', d, 'index.html')));

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const cleanUrl = u => typeof u === 'string' && /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s?#"<>]*)?$/i.test(u);
// The one allowed query: Eventim's white-label pages do not open without the
// organizer's afflky key (test-app-festival-tickets requires it on them).
const EVENTIM_WL = /^https:\/\/wl\.eventim\.us\/event\/[A-Za-z0-9-]+\/\d+\?afflky=[A-Za-z0-9]+$/;
for (const u of ['https://wl.eventim.us/event/X/1?utm_source=a', 'https://wl.eventim.us/event/X/1?afflky=A&b=c', 'https://example.com/event/X/1?afflky=A'])
  if (EVENTIM_WL.test(u)) { console.error(`✗ festival facts: ${u} must not pass as an Eventim link`); process.exit(1); }
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

check(/^\d{4}-\d{2}-\d{2}$/.test(data.checked || ''), 'checked is not a YYYY-MM-DD date');
check(Object.keys(facts).length > 0, 'no festival facts');

for (const [id, f] of Object.entries(facts)) {
  check(pages.includes(id), `${id}: has facts but no /f/ page`);
  check(f.age || f.camping || f.tickets || f.offer, `${id}: empty entry`);
  for (const [k, v] of [['age', f.age], ['camping', f.camping]]) {
    if (!v) continue;
    check(cleanUrl(v.url), `${id}: ${k} source ${v.url} is not a clean https link`);
    check(/^(\d{4}|undated)$/.test(v.edition || ''), `${id}: ${k} edition "${v.edition}" is not a year or "undated"`);
  }
  if (f.age) check(typeof f.age.min === 'string' && f.age.min.length > 0 && f.age.min.length <= 12, `${id}: age "${f.age.min}" is missing or too long for the cell`);
  if (f.camping) check(typeof f.camping.onsite === 'boolean', `${id}: camping onsite is not true or false`);
  if (f.tickets) check(cleanUrl(f.tickets) || EVENTIM_WL.test(f.tickets), `${id}: tickets ${f.tickets} is not a clean https link`);
  // A ticket reading: what the festival's own ticket page showed on one day.
  if (f.offer) {
    const o = f.offer;
    check(f.tickets, `${id}: a ticket reading with no tickets link`);
    check(cleanUrl(o.url), `${id}: ticket reading source ${o.url} is not a clean https link`);
    check(/^\d{4}-\d{2}-\d{2}$/.test(o.checked || ''), `${id}: ticket reading has no YYYY-MM-DD day`);
    check(['InStock', 'SoldOut'].includes(o.availability), `${id}: ticket reading availability "${o.availability}" is not InStock or SoldOut`);
    if (o.availability === 'SoldOut') check(!('price' in o) && !('currency' in o), `${id}: a sold-out reading carries a price`);
    else {
      check(typeof o.pass === 'string' && o.pass.length > 0 && o.pass.length <= 40, `${id}: ticket reading names no pass, or one too long for the cell`);
      check(/^\d+(\.\d{2})?$/.test(o.price || ''), `${id}: ticket price "${o.price}" is not a plain amount`);
      check(/^[A-Z]{3}$/.test(o.currency || ''), `${id}: ticket currency "${o.currency}" is not a three-letter code`);
      check(['included', 'extra', 'unstated'].includes(o.fees), `${id}: ticket fees "${o.fees}" is not included, extra or unstated`);
    }
    for (const k of Object.keys(o)) check(['pass', 'price', 'currency', 'fees', 'availability', 'url', 'checked'].includes(k), `${id}: ticket reading has an unknown field "${k}"`);
  }
}

for (const id of pages) {
  const html = readFileSync(join(ROOT, 'f', id, 'index.html'), 'utf8');
  const f = facts[id];
  const ages = /<div><dt>Ages<\/dt><dd>(.*?)<\/dd><\/div>/.exec(html);
  const camp = /<div><dt>Camping<\/dt><dd>(.*?)<\/dd><\/div>/.exec(html);
  const year = id.slice(-4);
  if (!f) {
    check(!ages && !camp, `${id}: shows ages or camping with no sourced facts`);
    continue;
  }
  if (f.age) {
    check(ages && ages[1].startsWith(`<a href="${esc(f.age.url)}" rel="noopener">${esc(f.age.min)}</a>`), `${id}: Ages cell does not link its source with "${f.age.min}"`);
    if (ages && f.age.edition !== year) check(ages[1].includes(f.age.edition === 'undated' ? 'Page has no year' : `${f.age.edition} rules`), `${id}: Ages cell does not say its source is from ${f.age.edition}`);
  } else check(!ages, `${id}: shows ages with none on file`);
  if (f.camping) {
    check(camp && camp[1].startsWith(`<a href="${esc(f.camping.url)}" rel="noopener">${f.camping.onsite ? 'On site' : 'No camping on site'}</a>`), `${id}: Camping cell does not match its source`);
    if (camp && f.camping.edition !== year) check(camp[1].includes(f.camping.edition === 'undated' ? 'Page has no year' : `${f.camping.edition} rules`), `${id}: Camping cell does not say its source is from ${f.camping.edition}`);
  } else check(!camp, `${id}: shows camping with none on file`);
  if (f.age || f.camping) check(/Ages and camping are from [^<]*'s official site\. Each links/.test(html) && !/official site, checked/.test(html), `${id}: no note saying where ages and camping came from, or it shows a date`);
  if (f.tickets) check(/<div><dt>Tickets<\/dt><dd><a href="https:\/\//.test(html), `${id}: has a tickets link on file but no Tickets cell`);
}

if (failed) { console.log(`✗ festival facts: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ festival facts: ${checks} checks (${Object.keys(facts).length} festivals' ages, camping and tickets link their official source, and no other page shows them)`);
