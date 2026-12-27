#!/usr/bin/env node
// Insider guides on /f/ pages: the button plays and pauses the recording, the
// words are on the page, and a guide leaves the page when the festival is over
// or an act it recommends is off the lineup. Served over a range-capable
// server, as GitHub Pages does.
import http from 'node:http';
import path from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { loadGuides, guideFor, withGuide, guideFile } from './lib/insider-guide.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let failed = 0;
const ok = (c, m) => { console.log(`${c ? '  ✓' : '  ✗'} ${m}`); if (!c) failed++; };

const guides = loadGuides(root);
const g = { seconds: 60, acts: ['A', 'B b2b C'], transcript: ['Hi <there>'], sources: [['S', 'https://example.com/']] };
ok(guideFor({ x: g }, 'x', ['A', 'B b2b C', 'D'], 'upcoming') === g, 'shown when every act is on the lineup');
ok(guideFor({ x: g }, 'x', ['A'], 'upcoming') === null, 'hidden when an act it names is gone');
ok(guideFor({ x: g }, 'x', ['A', 'B b2b C'], 'past') === null, 'hidden once the festival is over');
ok(guideFor({ x: g }, 'toString', [], 'upcoming') === null, 'no guide for a festival without one');
let threw = false; try { withGuide('<p>no main</p>', 'x', 'X', g); } catch { threw = true; }
ok(threw, 'a page with nowhere to put the guide stops the build');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  const b = readFileSync(f), h = { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'accept-ranges': 'bytes' };
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range || '');
  if (!m) { r.writeHead(200, { ...h, 'content-length': b.length }); return r.end(b); }
  const s = +m[1], e = m[2] ? +m[2] : b.length - 1;
  r.writeHead(206, { ...h, 'content-range': `bytes ${s}-${e}/${b.length}`, 'content-length': e - s + 1 }); r.end(b.subarray(s, e + 1));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
// CI has no Playwright browser download; use the runner's Chrome, as every
// other browser gate does.
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const shown = Object.keys(guides).filter(id => existsSync(path.join(root, 'f', id, 'index.html'))
  && readFileSync(path.join(root, 'f', id, 'index.html'), 'utf8').includes('id="guide-h"'));
try {
  for (const id of shown) {
    const secs = guides[id].seconds;
    for (const width of [320, 393, 1280]) {
      const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      const loads = []; page.on('request', q => { if (/\.mp3/.test(q.url())) loads.push(q.url()); });
      await page.route(u => !u.href.startsWith(base), r => r.abort());
      await page.goto(`${base}/f/${id}/`, { waitUntil: 'load' });
      ok(loads.length === 0, `${id} @${width}: no audio is downloaded before Listen is pressed`);
      const btn = page.locator('section.guide .play');
      ok(await btn.isVisible() && await page.locator('section.guide audio').isHidden(), `${id} @${width}: the Listen button replaces the plain player`);
      ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${id} @${width}: nothing runs off the side`);
      if (width === 393) {
        ok(await page.locator('nav.jumps a').first().textContent() === 'Listen', `${id}: Listen is in the jump bar`);
        await page.locator('section.guide summary').click();
        ok(await page.locator('section.guide .words p').first().isVisible(), `${id}: the words open`);
        const asked = page.waitForRequest(q => q.url().endsWith(guideFile(id)), { timeout: 15000 }).then(() => true, () => false);
        await btn.click();
        ok(await asked, `${id}: Listen asks for its own recording`);
        if (await page.evaluate(() => document.createElement('audio').canPlayType('audio/mpeg'))) {
          await page.waitForFunction(() => document.querySelector('section.guide audio').currentTime > 0.3, null, { timeout: 15000 });
          ok((await btn.textContent()).trim() === 'Pause', `${id}: it plays and offers Pause`);
          const d = await page.evaluate(() => document.querySelector('section.guide audio').duration);
          ok(Math.abs(d - secs) < 1.5, `${id}: the length shown (${secs}s) is the recording's (${d.toFixed(1)}s)`);
          await page.locator('section.guide .seek').fill('40');
          await page.waitForFunction(() => document.querySelector('section.guide audio').currentTime >= 40, null, { timeout: 15000 });
          ok(true, `${id}: the slider moves the recording`);
          await btn.click();
          await page.waitForFunction(() => document.querySelector('section.guide audio').paused);
          await page.waitForTimeout(100);
          ok((await btn.textContent()).trim() === 'Resume', `${id}: pressing again pauses`);
        } else console.log('  – this browser has no MP3 support, playback not tested');
      }
      await ctx.close();
    }
    const ctx = await browser.newContext({ javaScriptEnabled: false }), page = await ctx.newPage();
    await page.goto(`${base}/f/${id}/`, { waitUntil: 'domcontentloaded' });
    ok(await page.locator('section.guide audio').isVisible() && await page.locator('section.guide .player').isHidden(), `${id}: without JavaScript the plain player shows`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
if (failed) { console.error(`✗ insider guides: ${failed} failed`); process.exit(1); }
console.log(`✓ insider guides: ${shown.length} on their pages`);
