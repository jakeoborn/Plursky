#!/usr/bin/env node
// The landing's opening scene: one field, from dusk to sunrise, pinned behind
// text that scrolls over it. Text on a picture has no CSS background to check,
// so this reads the pixels: at stops down the scene, the words turn
// clear (their soft shadow stays) and the picture behind each line is captured, and the line must still read on it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { wireVendor } from './lib/vendor-cdn.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/index.html`;
let bad = 0, lines = 0;
const check = (c, m) => { if (!c) { bad++; console.log(`  ✗ ${m}`); } };
const STOPS = [0, 0.08, 0.16, 0.24, 0.32, 0.42, 0.52, 0.62, 0.72, 0.8, 0.86, 0.92, 1];
// CI has no Playwright browser download; use the runner's Chrome, as the other gates do.
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

async function open(width, height, scheme, { reduced = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: scheme, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await wireVendor(ctx);
  await ctx.clock.setFixedTime(new Date('2026-12-24T18:00:00Z')); // a festival two days out leads the scene
  await ctx.addInitScript(() => { localStorage.setItem('onboarded', 'v1'); localStorage.setItem('battery_saver_mode', 'off'); localStorage.setItem('plursky_landing_migrated_v1', '1'); });
  const page = await ctx.newPage();
  page.on('pageerror', e => check(false, `page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[data-landing-night]', { timeout: 60000 });
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.lp-sky img')].map(i => { i.loading = 'eager'; return i.decode(); })));
  await page.waitForTimeout(500);
  return { ctx, page };
}
const scrollTo = (page, f) => page.evaluate(f => {
  const n = document.querySelector('[data-landing-night]'); let sc = n.parentElement;
  while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
  // The page repaints a frame after its scroll event, and on a busy machine that
  // event can come more than two frames after the move, so wait for it first.
  const from = sc.scrollTop, moved = new Promise(ok => sc.addEventListener('scroll', ok, { once: true }));
  sc.scrollTop = (n.offsetHeight - sc.clientHeight) * f;
  return (sc.scrollTop === from ? Promise.resolve() : moved)
    .then(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok))));
}, f);

async function contrast(width, height, scheme) {
  const { ctx, page } = await open(width, height, scheme);
  await page.addStyleTag({ content: 'html.measure .lp-over *{color:transparent!important;transition:none!important}' });
  const pix = await ctx.newPage();
  const worst = new Map();
  for (const f of STOPS) {
    await scrollTo(page, f);
    const texts = await page.evaluate(() => {
      const out = [], w = document.createTreeWalker(document.querySelector('.lp-over'), NodeFilter.SHOW_TEXT);
      while (w.nextNode()) {
        const t = w.currentNode, e = t.parentElement; if (!t.data.trim()) continue;
        const cs = getComputedStyle(e); if (cs.visibility === 'hidden') continue;
        const r = document.createRange(); r.selectNodeContents(t);
        for (const b of r.getClientRects()) if (b.width > 2 && b.top >= 0 && b.bottom <= innerHeight && b.right <= innerWidth + 1)
          out.push({ t: t.data.trim().slice(0, 34), x: b.x, y: b.y, w: b.width, h: b.height, c: cs.color, s: parseFloat(cs.fontSize), b: +cs.fontWeight });
      }
      return out;
    });
    await page.evaluate(() => { document.documentElement.classList.add('measure'); });
    const shot = (await page.screenshot()).toString('base64');
    await page.evaluate(() => { document.documentElement.classList.remove('measure'); });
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
    texts.forEach((t, i) => { lines++; const need = t.s >= 24 || (t.s >= 18.66 && t.b >= 700) ? 3 : 4.5; const m = got[i] / need; if (!worst.has(t.t) || worst.get(t.t).m > m) worst.set(t.t, { m, got: got[i], need, f }); });
  }
  for (const [t, w] of worst) check(w.m >= 1, `${width} ${scheme}: "${t}" is ${w.got.toFixed(2)}:1 at ${w.f}, needs ${w.need}`);
  await ctx.close();
}

async function behaviour() {
  const { ctx, page } = await open(393, 852, 'dark', { reduced: false });
  check(await page.$('.lp-sky video') !== null, 'the ribbons move for people who allow motion');
  const mix = async f => { await scrollTo(page, f); return page.evaluate(() => { const s = document.querySelector('[data-landing-night]').style; return [+s.getPropertyValue('--peak'), +s.getPropertyValue('--dawn')]; }); };
  check(String(await mix(0)) === '0,0', 'it opens at dusk');
  check(String(await mix(0.55)) === '1,0', 'it is midnight half way down');
  check(await page.evaluate(() => document.querySelector('.lp-sky video').paused), 'the film rests while it is covered');
  check(String(await mix(1)) === '1,1', 'it ends at sunrise');
  check(await page.evaluate(() => [...document.querySelectorAll('.lp-sky img')].every(i => i.naturalWidth > 0)), 'all three hours load');
  check(await page.evaluate(() => { const b = document.querySelector('[data-np-step="gallery"]').getBoundingClientRect(); return document.elementFromPoint(b.x + 40, b.bottom - 80)?.closest('[data-np-step]')?.dataset.npStep; }) === 'gallery', 'a step on the scene can be tapped');
  // The film has no pause button, so it plays once (WCAG 2.2.2: under five
  // seconds), rests on its last frame, and scrolling never starts it again.
  await mix(0);
  const film = () => page.evaluate(() => { const v = document.querySelector('.lp-sky video'); return { loop: v.loop, ended: v.ended, paused: v.paused, len: v.duration, src: v.currentSrc }; });
  await page.waitForFunction(() => { const v = document.querySelector('.lp-sky video'); return v.ended; }, null, { timeout: 12000 }).catch(() => {});
  let f = await film();
  check(!f.loop && f.ended, `the film plays once and stops (${JSON.stringify(f)})`);
  check(f.len > 0 && f.len <= 5, `the film lasts ${f.len}s, needs 5s or less`);
  await mix(0.55); await mix(0.02); await mix(0); await page.waitForTimeout(400);
  f = await film();
  check(f.ended && f.paused, 'scrolling away and back does not start the film again');
  // Battery saver stops the film while the page is open, and gives it back.
  await page.evaluate(() => setBatterySaverMode('on')); await page.waitForTimeout(150);
  check(await page.$('.lp-sky video') === null, 'battery saver leaves the still picture');
  await page.evaluate(() => setBatterySaverMode('off')); await page.waitForTimeout(150);
  check(await page.$('.lp-sky video') !== null, 'the film returns when battery saver goes off');
  // Under a notch: the picture starts at the very top, stays there, and ends with the scene.
  await page.evaluate(() => document.documentElement.style.setProperty('--top-pad', '59px'));
  const box = async px => page.evaluate(px => {
    const n = document.querySelector('[data-landing-night]'); let sc = n.parentElement;
    while (sc && !/(auto|scroll)/.test(getComputedStyle(sc).overflowY)) sc = sc.parentElement;
    sc.scrollTop = px < 0 ? n.offsetHeight - sc.clientHeight - px : px;
    const s = document.querySelector('.lp-sky').getBoundingClientRect(), b = n.getBoundingClientRect();
    return { top: Math.round(s.top - sc.getBoundingClientRect().top), over: Math.round(s.bottom - b.bottom), end: Math.round(b.bottom) };
  }, px);
  for (const px of [0, 700]) { const b = await box(px); check(b.top === 0, `with a notch, scrolled ${px}: the picture starts ${b.top}px from the top`); }
  const past = await box(-500);
  check(past.end < 500 && past.over <= 0, `past the scene the picture runs ${past.over}px over what follows (scene ends at ${past.end})`);
  await ctx.close();
  const still = await open(393, 852, 'dark');
  check(await still.page.$('.lp-sky video') === null, 'no film under Reduce Motion');
  await still.ctx.close();
  // The first screen on an iPhone: its button is whole and clear of the home indicator.
  for (const [w, h] of [[393, 852], [430, 932]]) {
    const { ctx, page } = await open(w, h, 'light');
    await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
    await page.waitForTimeout(300);
    const end = await page.evaluate(() => { const b = [...document.querySelectorAll('.lp-top button, .lp-top a')].pop(); return b ? Math.round(b.getBoundingClientRect().bottom) : null; });
    check(end !== null && end <= h - 34, `${w}x${h} iPhone: the first screen's button ends at ${end}px of ${h}, under the home indicator or past the edge`);
    await ctx.close();
  }
  for (const w of [320, 375, 430]) {
    const x = await open(w, 640, 'light');
    const over = await x.page.evaluate(() => { const n = document.querySelector('.lp-over'); return [...n.querySelectorAll('h2,h3,p,b,dd,dt,div,span')].filter(e => e.textContent.trim() && !e.closest('[aria-hidden=true]') && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent.trim().slice(0, 30)); });
    check(!over.length, `${w}px: past the edge: ${over.slice(0, 4).join(' | ')}`);
    await x.ctx.close();
  }
}

try {
  await Promise.all([contrast(393, 852, 'dark'), contrast(320, 640, 'light'), contrast(1280, 800, 'dark'), behaviour()]);
} finally { await browser.close(); server.close(); }
check(lines > 60, `only ${lines} lines of text were measured`);
if (bad) { console.error(`✗ landing night: ${bad} problem(s), ${lines} lines measured`); process.exit(1); }
console.log(`✓ landing night: ${lines} lines read on the picture; dusk, midnight and sunrise; motion and small screens`);
