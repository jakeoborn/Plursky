#!/usr/bin/env node
// Opens every link in Safety & care (data/festival-safety.js, plus the two that
// hold for more than one festival) in a real browser and reads the page: it must
// answer 200, stay on the page we link, and still carry its proof words.
// Network, so not part of verify.mjs. Usage:
//   node scripts/check-safety-links.mjs [series ...]
// A page behind a bot check (403, 429) prints "by hand": open it yourself.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { loadRegistry } from './lib/load-registry.mjs';
import { loadSafety } from './lib/festival-safety.mjs';
import { seriesOf } from './lib/festival-gallery.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const only = process.argv.slice(2);
const safety = loadSafety(ROOT);
const jobs = Object.entries(safety).filter(([, e]) => e.url).map(([k, e]) => [k, e.url, e.proof, !!e.ground, e.lands]);
for (const { config: c } of loadRegistry(ROOT).REG) {
  const k = seriesOf(c.id);
  if ((safety[k] || {}).kind === 'none' && !jobs.some(j => j[0] === k)) jobs.push([k, c.officialEvent.website, '', false]);
}
jobs.push(['(Ground Control)', 'https://www.insomniac.com/ground-control-and-hx/', 'purple shirts', false]);
jobs.push(['(DanceSafe)', 'https://dancesafe.org/', 'Drug Information', false]);
const queue = jobs.filter(j => !only.length || only.includes(j[0]));
const total = queue.length;

const box = '/opt/pw-browsers/chromium';
const browser = await chromium.launch(existsSync(box) ? { executablePath: box } : {});
const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' });
await ctx.route('**/*', r => (/image|media|font/.test(r.request().resourceType()) ? r.abort() : r.continue()));
const norm = s => s.replace(/\s+/g, ' ').toLowerCase();
const trim = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/$/, '');
let bad = 0, hand = 0;

async function readPage(url, words) {
  const page = await ctx.newPage();
  try {
    const res = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    const status = res ? res.status() : 0;
    let missing = words;
    // Some of these sites draw their text in JavaScript; give it ten seconds.
    for (let i = 0; i < 20 && missing.length; i++) {
      const text = norm(await page.evaluate(() => (document.body ? document.body.textContent : '')).catch(() => ''));
      missing = words.filter(w => !text.includes(norm(w)));
      if (missing.length) await page.waitForTimeout(500);
    }
    return { status, final: page.url(), missing };
  } finally { await page.close(); }
}
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const [k, url, proof, ground, lands] = queue.shift();
    const words = [proof, ground && 'Ground Control'].filter(Boolean);
    let r, why = '';
    for (let tries = 0; tries < 2; tries++) {
      try { r = await readPage(url, words); why = ''; break; } catch (e) { why = e.message.split('\n')[0]; }
    }
    if (!why && [401, 403, 429].includes(r.status)) { hand++; console.log(`  ? ${k}: ${r.status}, check by hand: ${url}`); continue; }
    if (!why && r.status !== 200) why = `answered ${r.status}`;
    if (!why && proof && ![url, lands].filter(Boolean).some(u => trim(u) === trim(r.final))) why = `moved to ${r.final}`;
    if (!why && r.missing.length) why = `no longer says "${r.missing.join('", "')}"`;
    if (why) { bad++; console.log(`  ✗ ${k}: ${why} (${url})`); }
  }
}));
await browser.close();
console.log(`${bad ? '✗' : '✓'} safety links: ${total - bad - hand} of ${total} good, ${bad} bad, ${hand} to check by hand`);
process.exit(bad ? 1 : 0);
