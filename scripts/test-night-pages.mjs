#!/usr/bin/env node
// The web pages that open on a night scene. Words on a picture have no CSS
// background to check, so this reads the pixels behind each line at the top of
// every page type, on a small phone, a phone and a computer. It also checks the
// page fits its width, its scene really loads, and the shared fonts are in use.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { wireVendor } from './lib/vendor-cdn.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404, { 'content-type': 'text/html' }); return r.end(fs.readFileSync(path.join(ROOT, '404.html'))); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d);
  });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const PAGES = [
  ['/welcome/', 'night-dusk'], ['/artists/', 'night-booth'], ['/artists/070-shake/', 'night-booth'], ['/genres/', 'night-speakers'], ['/genres/house/', 'night-speakers'],
  ['/past/', 'night-morning'], ['/past/acl-2015/', 'night-morning'], ['/no-such-page/', 'night-fog'], ['/plan.html', 'night-peak'], ['/share.html', 'night-fog'],
  ['/privacy.html', null], ['/terms.html', null], ['/f/edc-orlando-2026/', null],
];
let bad = 0, lines = 0;
const check = (c, m) => { if (!c) { bad++; console.log(`  ✗ ${m}`); } };
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

for (const [width, height] of [[320, 700], [393, 852], [1280, 800]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: 'dark', reducedMotion: 'reduce' });
  await wireVendor(ctx);
  const page = await ctx.newPage(), pix = await ctx.newPage();
  let loaded = new Set();
  page.on('response', r => { if (r.ok()) loaded.add(r.url()); });
  page.on('pageerror', e => check(false, `page error: ${e.message}`));
  for (const [url, scene] of PAGES) {
    loaded = new Set();
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    const at = `${width} ${url}`;
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at} fits its width`);
    check(await page.evaluate(() => /Chivo/.test(getComputedStyle(document.querySelector('h1')).fontFamily) && /Geologica/.test(getComputedStyle(document.body).fontFamily)), `${at} uses Chivo for its title and Geologica for the rest`);
    if (scene) check([...loaded].some(u => u.includes(scene)), `${at} loads its scene (${scene})`);
    // Words turn clear and keep their soft shadow; boxes and buttons stay.
    await page.addStyleTag({ content: 'html.measure body *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;transition:none!important}' });
    const texts = await page.evaluate(() => {
      const out = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const t = w.currentNode, e = t.parentElement;
        if (!t.data.trim() || !e || e.closest('script,style,noscript,[aria-hidden="true"]')) continue;
        const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || !e.checkVisibility()) continue;
        const r = document.createRange(); r.selectNodeContents(t);
        for (const b of r.getClientRects()) if (b.width > 2 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth + 1) {
          const on = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          if (on && (e.contains(on) || on.contains(e))) out.push({ t: t.data.trim().slice(0, 34), x: b.x, y: b.y, w: b.width, h: b.height, c: cs.color, s: parseFloat(cs.fontSize), b: +cs.fontWeight });
        }
      }
      return out;
    });
    await page.evaluate(() => document.documentElement.classList.add('measure'));
    const shot = (await page.screenshot()).toString('base64');
    const got = await pix.evaluate(async ({ shot, texts }) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + shot; await i.decode();
      const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0);
      const lin = v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4, lum = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
      return texts.map(t => {
        const d = g.getImageData(Math.max(0, t.x), t.y, Math.max(1, t.w), Math.max(1, t.h)).data, k = t.c.match(/[\d.]+/g).map(Number), a = k[3] ?? 1, r = [];
        for (let p = 0; p < d.length; p += 4) { const T = lum(...[0, 1, 2].map(j => k[j] * a + d[p + j] * (1 - a))), B = lum(d[p], d[p + 1], d[p + 2]); r.push((Math.max(T, B) + 0.05) / (Math.min(T, B) + 0.05)); }
        r.sort((x, y) => x - y); return r[Math.floor(r.length * 0.05)]; // the hardest 5% of the line
      });
    }, { shot, texts });
    check(texts.length > 3, `${at} has words to measure (${texts.length})`);
    texts.forEach((t, i) => { lines++; const need = t.s >= 24 || (t.s >= 18.66 && t.b >= 700) ? 3 : 4.5; check(got[i] >= need, `${at}: "${t.t}" is ${got[i].toFixed(2)}:1, needs ${need}`); });
  }
  await ctx.close();
}
await browser.close(); server.close();
if (bad) { console.log(`✗ night pages: ${bad} problem(s)`); process.exit(1); }
console.log(`  ✓ night pages: ${lines} lines of text read clearly on ${PAGES.length} page types at 3 sizes`);
