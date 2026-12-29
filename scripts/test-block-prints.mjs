#!/usr/bin/env node
// Every festival leads with a real photo of it, over its own block print: a flat sky in CSS, a picture with its
// sky cut out, an ink band. This checks that every print file ships and really
// is see-through, that words read on every sky, that the sky follows the
// festival's own clock, and that a missing picture falls back instead of leaving a hole.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { wireVendor } from './lib/vendor-cdn.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let bad = 0, n = 0;
const check = (c, m) => { n++; if (!c) { bad++; console.log(`  ✗ ${m}`); } };

// Files, precache and the native bundle.
const chrome = fs.readFileSync(path.join(ROOT, 'chrome.jsx'), 'utf8'), sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const bySky = /PRINTS_BY_SKY = \{([\s\S]*?)\n\};/.exec(chrome)?.[1] || '';
const listed = [...bySky.matchAll(/`([^`]+)`/g)].flatMap(m => m[1].trim().split(/\s+/)).map(n => n.split(':'));
const arts = listed.filter(n => n[1]).map(n => n[0]);
const files = fs.readdirSync(path.join(ROOT, 'festival-prints')).filter(f => f.endsWith('.webp')).map(f => f.slice(0, -5));
check(listed.length >= 77 && arts.length >= 40, `the print map was read (${listed.length} festivals, ${arts.length} prints)`);
check(new Set(listed.map(n => n[0])).size === listed.length, 'a festival is listed under two skies');
for (const a of arts) check(files.includes(a), `festival-prints/${a}.webp is missing`);
for (const m of sw.matchAll(/'\.\/festival-prints\/([\w-]+)\.webp'/g)) check(files.includes(m[1]), `sw.js keeps ${m[1]}.webp, which is gone`);
for (const m of fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/festival-prints\/([\w-]+)\.webp/g)) check(files.includes(m[1]) && sw.includes(`'./festival-prints/${m[1]}.webp'`), `index.html shows ${m[1]}.webp, which must exist and be kept for offline`);
for (const f of files) {
  check(arts.includes(f), `festival-prints/${f}.webp is not used`);
  check(fs.statSync(path.join(ROOT, 'festival-prints', `${f}.webp`)).size <= 200 * 1024, `${f}.webp is over 200 KB`);
}

// Every sky against its own words.
const css = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const lum = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const base = /\.pk\{--sky:(#\w{6});--on-sky:(#\w{6})/.exec(css);
const skies = [['red', base[1], base[2]], ...[...css.matchAll(/\.pk\[data-sky="(\w+)"\]\{--sky:(#\w{6})(?:;--on-sky:(#\w{6}))?/g)].map(m => [m[1], m[2], m[3] || base[2]])];
check(skies.length === 6, `expected 6 skies, read ${skies.length}`);
for (const [name, sky, ink] of skies) check(ratio(sky, ink) >= 4.5, `${name} sky: words are ${ratio(sky, ink).toFixed(2)}:1`);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(ROOT)) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}`;
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

async function open({ at, fid = null, width = 393, height = 852, scheme = 'light', block = null, top = 0 }) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: scheme, reducedMotion: 'reduce' });
  await ctx.route(u => !u.toString().startsWith(BASE), r => r.abort());
  await wireVendor(ctx);
  if (block) await ctx.route(block, r => r.fulfill({ status: 404, body: '' }));
  await ctx.clock.install({ time: new Date(at) });
  await ctx.addInitScript(({ fid, scheme }) => {
    for (const [k, v] of Object.entries({ onboarded: 'v1', battery_saver_mode: 'off', plursky_landing_migrated_v1: '1', cloud_nudge_seen: '1', setup_banner_dismissed: '1', notif_nudge_dismissed: '1', 'plursky.appearance': scheme })) localStorage.setItem(k, v);
    if (fid) { localStorage.setItem('active_festival_id', fid); localStorage.setItem('active_festival_explicit', '1'); }
  }, { fid, scheme });
  const page = await ctx.newPage();
  page.on('pageerror', e => check(false, `page error: ${e.message}`));
  await page.goto(`${BASE}/index.html${fid ? '?tab=home' : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector(fid ? '[data-night-print] .pk' : '[data-landing-hero]', { timeout: 60000 });
  if (top) await page.evaluate(t => document.documentElement.style.setProperty('--top-pad', `${t}px`), top);
  await page.clock.runFor(1200); await page.waitForTimeout(300);
  const s = await page.evaluate(() => {
    const pk = document.querySelector('.pk'), scene = pk.querySelector('.pk-scene'), img = scene && scene.querySelector('img');
    const sc = pk.closest('.np'), over = [...pk.querySelectorAll('h1,h2,p,b,dd,dt,span,button')].filter(e => e.textContent.trim() && e.getBoundingClientRect().right > innerWidth + 1).map(e => e.textContent.trim().slice(0, 30));
    const go = pk.querySelector('.lp-go');
    return { sky: pk.dataset.sky, scene: scene && scene.dataset.printScene, src: img && img.getAttribute('src'), loaded: [...pk.querySelectorAll('.pk-scene img')].every(i => i.naturalWidth), art: pk.querySelector('.pk-place [data-print-scene]')?.dataset.printScene, text: pk.innerText.replace(/\s+/g, ' '), over, pans: sc.scrollWidth > sc.clientWidth + 1,
      top: Math.round(pk.getBoundingClientRect().top - sc.getBoundingClientRect().top), go: go && go.getBoundingClientRect().height, bottom: go && Math.round(go.getBoundingClientRect().bottom) };
  });
  return { ctx, page, s };
}

const jobs = [
  // Home: the next festival leads, at each phone width and on a desktop.
  ...[320, 375, 430, 1280].map(width => async () => {
    const { ctx, s, page } = await open({ at: '2026-12-28T18:00:00Z', width, height: width > 900 ? 800 : 852, scheme: width === 375 ? 'dark' : 'light' });
    check(s.sky === 'red' && s.scene === 'photo' && /lights-all-night/.test(s.src) && s.loaded, `${width}px Home: the festival's photo under its red sky (${s.sky}, ${s.scene}, loaded ${s.loaded})`);
    check(/days to go 2/.test(s.text), `${width}px Home: the days to go read "${s.text.slice(0, 120)}"`);
    check(!s.over.length && !s.pans, `${width}px Home: past the edge: ${s.over.join(' | ')}`);
    check(s.go >= 44 && s.bottom <= 852, `${width}px Home: the Plan button is ${s.go}px tall, ending at ${s.bottom}`);
    if (width === 375) {
      check(await page.locator('[data-landing-spot]').count() >= 3, 'Coming up lists the festivals after it');
      check(await page.locator('[data-landing-spot="lights-all-night-2026"]').count() === 0, 'Coming up does not repeat the festival above it');
      await page.locator('[data-np-step="gallery"]').scrollIntoViewIfNeeded();
      check(await page.locator('[data-np-step="gallery"]').isVisible(), 'the four steps are there');
      await page.evaluate(() => document.fonts.ready);
    }
    await ctx.close();
  }),
  async () => { const { ctx, s } = await open({ at: '2026-12-24T18:00:00Z', top: 59 }); check(s.top === 0, `with a notch the sky starts ${s.top}px from the top`); await ctx.close(); },
  // Today: the sky and the words follow the festival's clock (EDC Las Vegas, UTC-7).
  ...[['2026-05-01T18:00:00Z', 'pink', /days to go/], ['2026-05-16T02:20:00Z', 'pink', /7 in the evening\./], ['2026-05-16T08:05:00Z', 'night', /1 in the morning\./], ['2026-05-16T12:05:00Z', 'sunrise', /Sunrise set\./], ['2026-06-20T18:00:00Z', 'pink', /That's a wrap/]].map(([at, sky, words], i) => async () => {
    const { ctx, s, page } = await open({ at, fid: 'edc-lv-2026', scheme: i % 2 ? 'dark' : 'light' });
    check(s.sky === sky && words.test(s.text) && s.scene === 'photo' && s.art === undefined && s.loaded, `Today at ${at}: sky ${s.sky} (want ${sky}), "${s.text.slice(0, 90)}"`);
    if (sky === 'night') {
      check(/\d sets playing right now/.test(s.text), 'the night says how many sets are on');
      check(await page.locator('[data-np-night-bars] .now').count() === 1, 'one bar marks this moment');
    }
    await ctx.close();
  }),
  // Home during a festival's night takes the night sky too.
  // The first screen on an iPhone: its button is whole and clear of the home indicator.
  ...[[375, 812], [393, 852], [430, 932]].map(([width, height]) => async () => {
    const { ctx, page } = await open({ at: '2026-12-24T18:00:00Z', width, height });
    await (await ctx.newCDPSession(page)).send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
    await page.waitForTimeout(300);
    const end = await page.evaluate(() => { const b = document.querySelector('.pk .lp-go'); return b ? Math.round(b.getBoundingClientRect().bottom) : null; });
    check(end !== null && end <= height - 34, `${width}x${height} iPhone: the first screen's button ends at ${end}px of ${height}, under the home indicator or past the edge`);
    await ctx.close();
  }),
  async () => { const { ctx, s } = await open({ at: '2026-12-31T05:00:00Z' }); check(s.sky === 'night' && /happening now/.test(s.text), `Home at 11 PM in Dallas: ${s.sky}, "${s.text.slice(0, 80)}"`); await ctx.close(); },
  // A lost photo or print falls to the next picture, and the print never repeats the photo.
  async () => { const { ctx, s } = await open({ at: '2026-12-24T18:00:00Z', fid: 'decadence-colorado-2026' }); check(s.scene === 'photo' && s.art === 'decadence-colorado' && s.sky === 'teal' && s.loaded, `Decadence Colorado shows ${s.scene} over ${s.art} under ${s.sky}`); await ctx.close(); },
  async () => { const { ctx, s } = await open({ at: '2026-12-24T18:00:00Z', fid: 'decadence-colorado-2026', block: '**/festival-art/decadence-colorado-2026.webp' }); check(s.scene === 'decadence-colorado' && s.loaded, `a lost photo falls back to ${s.scene}`); await ctx.close(); },
  async () => { const { ctx, s } = await open({ at: '2026-12-24T18:00:00Z', fid: 'decadence-colorado-2026', block: '**/festival-prints/decadence-colorado.webp' }); check(s.scene === 'photo' && s.art === undefined && s.loaded, `a lost print leaves ${s.art}`); await ctx.close(); },
  // Every listed festival has a real photo; one with no print of its own keeps the photo alone.
  async () => {
    const { ctx, page } = await open({ at: '2026-12-24T18:00:00Z', fid: 'edc-lv-2026' });
    const gaps = await page.evaluate(() => window.FESTIVALS_REGISTRY.map(e => e.config.id).filter(id => !festivalPhotos(id).length));
    check(gaps.length === 0, `no photo: ${gaps.join(', ')}`);
    await ctx.close();
  },
  async () => {
    const ctx = await browser.newContext(); const page = await ctx.newPage(); await page.goto(`${BASE}/festival-prints/acl.webp`);
    for (const f of files) {
      const [clear, ratio] = await page.evaluate(async src => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, i.width, 12).data; let k = 0; for (let p = 3; p < d.length; p += 4) if (d[p] < 20) k++; return [k / (d.length / 4), i.width / i.height]; }, `/festival-prints/${f}.webp`);
      check(clear > 0.5, `${f}.webp has no clear sky at the top (${Math.round(clear * 100)}%)`);
      const said = +(listed.find(n => n[0] === f) || [])[1];
      check(Math.abs(said - ratio) < 0.02 && ratio >= 2.1, `${f}.webp is ${ratio.toFixed(2)} wide, PRINTS_BY_SKY says ${said}`);
    }
    await ctx.close();
  },
  async () => {
    const { ctx, page } = await open({ at: '2026-12-24T18:00:00Z', fid: 'edc-lv-2026' });
    const got = await page.evaluate(() => ['00:05', '00:20', '00:50', '01:10', '05:50', '12:00', '16:30', '19:10', '21:30', '23:50'].map(t => npHourWords(t)));
    check(JSON.stringify(got) === JSON.stringify(['Midnight.', 'Past midnight.', 'Almost 1 in the morning.', '1 in the morning.', 'Almost 6 in the morning.', 'Noon.', '4 in the afternoon.', '7 in the evening.', '9 at night.', 'Almost midnight.']), `the hour in words: ${got.join(' ')}`);
    await ctx.close();
  },
  // Left open across sunrise, the sky and the iPhone's clock turn by themselves.
  async () => {
    const { ctx, page } = await open({ at: '2026-05-17T10:00:00Z', fid: 'edc-lv-2026' });
    await page.evaluate(() => { window.Capacitor = { ...window.Capacitor, Plugins: { ...window.Capacitor?.Plugins, Appearance: { setStyle: async () => {}, setClock: async a => { window.__clock = a.color; } } } }; });
    const read = () => page.evaluate(() => ({ sky: document.querySelector('.pk-frame, .np .pk[data-sky]')?.dataset.sky, clock: window.__clock }));
    for (const [tab, at] of [['lineup', '2026-05-17T10:00:00Z'], ['home', '2026-05-17T10:00:00Z']]) {
      await page.clock.setSystemTime(new Date(at));
      await page.evaluate(tab => window._pushNav({ tab, artist: null }), tab);
      await page.clock.runFor(61000); await page.waitForTimeout(400);
      const before = await read();
      await page.clock.setSystemTime(new Date(at.replace('T10:00', 'T12:40')));
      await page.clock.runFor(61000); await page.waitForTimeout(400);
      const after = await read();
      check(before.sky === 'night' && before.clock === 'light' && after.sky === 'sunrise' && after.clock === 'dark', `${tab} left open across sunrise: ${JSON.stringify(before)} then ${JSON.stringify(after)}`);
    }
    await ctx.close();
  },
  // Every other festival screen wears the same sky on its clock line and title,
  // and tells the iPhone's own clock which colour to be.
  ...[['2026-12-24T18:00:00Z', 'edc-lv-2026', 'pink', 'light'], ['2026-05-17T06:00:00Z', 'edc-lv-2026', 'night', 'light'], ['2026-05-17T12:40:00Z', 'edc-lv-2026', 'sunrise', 'dark']].map(([at, fid, sky, clock]) => async () => {
    const { ctx, page } = await open({ at, fid, scheme: clock === 'dark' ? 'dark' : 'light' });
    await page.evaluate(() => { window.__clock = []; window.Capacitor = { ...window.Capacitor, Plugins: { ...window.Capacitor?.Plugins, Appearance: { setStyle: async () => {}, setClock: async a => { window.__clock.push(a.color); } } } }; });
    for (const tab of ['lineup', 'map', 'me', 'artists', 'memories', 'recap', 'spotify', 'past']) {
      await page.evaluate(tab => window._pushNav({ tab, artist: null }), tab);
      await page.waitForFunction(() => document.querySelectorAll('.pk-frame .pk-top').length >= 2, null, { timeout: 20000 }).catch(() => {});
      await page.clock.runFor(800); await page.waitForTimeout(120);
      const r = await page.evaluate(() => { const f = document.querySelector('.pk-frame'), tops = [...document.querySelectorAll('.pk-top')], cs = f && getComputedStyle(f);
        const px = c => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; };
        const on = f && px(cs.getPropertyValue('--on-sky')), sky = f && px(cs.getPropertyValue('--sky'));
        return { sky: f && f.dataset.sky, tops: tops.length, flat: tops.every(t => getComputedStyle(t).backgroundColor === sky), words: tops.every(t => [...t.querySelectorAll('h1,.duo-label,[data-status-clock],.np-mono')].every(e => getComputedStyle(e).color === on)), clock: window.__clock.at(-1), pans: document.documentElement.scrollWidth > innerWidth }; });
      const want = tab === 'past' ? 'night' : sky;
      check(r.sky === want && r.tops >= 2 && r.flat && r.words && !r.pans, `${tab} at ${at}: ${JSON.stringify(r)}`);
      check(r.clock === (tab === 'past' ? 'light' : clock), `${tab} at ${at}: the iPhone clock is ${r.clock}`);
    }
    await ctx.close();
  }),
];
try {
  await Promise.all(Array.from({ length: 4 }, async () => { while (jobs.length) await jobs.shift()(); }));
} finally { await browser.close(); server.close(); }
if (bad) { console.error(`✗ block prints: ${bad} of ${n} checks failed`); process.exit(1); }
console.log(`✓ block prints: ${n} checks; the sky follows the night, words read on every sky, nothing leaves a hole`);
