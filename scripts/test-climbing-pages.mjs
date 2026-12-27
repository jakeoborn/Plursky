#!/usr/bin/env node
// "Climbing now" on /f/ pages: every act in first/data.json shows on each
// upcoming festival it is billed at, an act off the lineup or a festival that
// is over shows nothing, and it fits a phone.
import http from 'node:http';
import path from 'node:path';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { climbersFor, withClimbing } from './lib/climbing-section.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { failed++; console.log(`  ✗ ${m}`); } };
const next = JSON.parse(readFileSync(path.join(root, 'first/data.json'), 'utf8')).next;

const row = ['a', 'A & B', 1, 0, 4, ['Fest 2025', 'Tent', '12:00', 1, 8], ['Fest 2026', 'Main', '21:00', 7, 8], [['x', 'X 2027', '2027-01-01', 1]]];
ok(climbersFor([row], 'x', new Set(['a']), 'upcoming').length === 1, 'an act on the lineup is shown');
ok(!climbersFor([row], 'x', new Set(['b']), 'upcoming').length, 'an act off the lineup is not');
ok(!climbersFor([row], 'x', new Set(['a']), 'past').length, 'nothing once the festival is over');
let threw = false; try { withClimbing('<p>no place</p>', 'x', climbersFor([row], 'x', new Set(['a']), 'soon')); } catch { threw = true; }
ok(threw, 'a page with nowhere to put it stops the build');

const pages = new Map();
for (const p of next) for (const f of p[7]) pages.set(f[0], [...(pages.get(f[0]) || []), p]);
const shown = [];
for (const [id, acts] of pages) {
  const file = path.join(root, 'f', id, 'index.html'); if (!existsSync(file)) continue;
  const html = readFileSync(file, 'utf8'), section = html.split('<section class="climbing"')[1]?.split('</section>')[0];
  if (!section) { ok(/<span class="stamp[^>]*>\s*(?:Past|Ended)/i.test(html) || acts.every(p => p[7].find(f => f[0] === id)[2] < new Date().toISOString().slice(0, 10) && p[7].find(f => f[0] === id)[2]), `${id} is ahead and shows no climbing acts`); continue; }
  shown.push(id);
  for (const p of acts) ok(section.includes(p[2] ? `/artists/${p[0]}/` : p[1]) && section.includes(`<b>${p[5][2]}</b>`) && section.includes(`<b>${p[6][2]}</b>`), `${id} does not show ${p[1]} with both its sets`);
  ok(section.includes('not a prediction') && (section.match(/<li>/g) || []).length === acts.length, `${id} lists someone else, or lost its wording`);
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { let f = path.join(root, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; const y = f.startsWith(root) && existsSync(f); r.writeHead(y ? 200 : 404, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(y ? readFileSync(f) : ''); });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const executablePath = [process.env.CHROME_PATH, '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => p && existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
try {
  // The longest list is the one most likely to break the layout.
  const id = shown.sort((a, b) => pages.get(b).length - pages.get(a).length)[0];
  if (id) for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    await page.route(u => !u.href.startsWith(base), r => r.abort());
    await page.goto(`${base}/f/${id}/`, { waitUntil: 'load' });
    ok(await page.locator('section.climbing li').first().isVisible(), `${id} @${width}: the list shows`);
    ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.climb span')].every(e => e.scrollWidth <= e.clientWidth + 1)), `${id} @${width}: nothing runs off the side`);
    if (process.env.SHOT) { await page.locator('section.climbing').scrollIntoViewIfNeeded(); await page.locator('section.climbing').screenshot({ path: `${process.env.SHOT}-${width}.png` }); }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
if (failed) { console.log(`✗ climbing now: ${failed} of ${n} checks failed`); process.exit(1); }
console.log(`✓ climbing now: ${n} checks, ${shown.length} festival pages`);
