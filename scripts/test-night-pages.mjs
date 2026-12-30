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
  ['/welcome/', 'night-dusk'], ['/artists/', 'night-booth'], ['/artists/lyny/', 'night-booth'], ['/artists/martin-garrix/', 'night-booth'], ['/artists/sara-landry/', 'night-booth'], ['/artists/above-and-beyond/', 'night-booth'], ['/genres/', 'night-speakers'], ['/genres/house/', 'night-speakers'],
  ['/past/', 'night-morning'], ['/past/acl-2015/', 'night-morning'], ['/past/tomorrowland-2015/', 'night-morning'], ['/no-such-page/', 'night-fog'], ['/plan.html', 'night-peak'], ['/share.html', 'night-fog'],
  ['/first/', 'night-dusk'], ['/first/#p=edc-las-vegas-2011', 'night-dusk'], ['/birthday/#0805', 'night-peak'],
  ['/privacy.html', null], ['/about.html', null], ['/terms.html', null], ['/f/edc-orlando-2026/', null], ['/f/tomorrowland-2027/', null],
  ['/plan.html#long', 'night-peak'], ['/index.html?tab=memories', 'festival-art/'],
];
let bad = 0, lines = 0;
const check = (c, m) => { if (!c) { bad++; console.log(`  ✗ ${m}`); } };
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

for (const [width, height] of [[320, 568], [375, 667], [393, 852], [1280, 800]]) {
  const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', colorScheme: 'dark', reducedMotion: 'reduce' });
  await wireVendor(ctx);
  await ctx.addInitScript(() => { if (location.protocol === 'http:') for (const [k, v] of Object.entries({ onboarded: 'v1', active_festival_id: 'edc-lv-2026', active_festival_explicit: '1', plursky_landing_migrated_v1: '1', battery_saver_mode: 'off', cloud_nudge_seen: '1', ft_guide_seen: '1', notif_nudge_dismissed: '1', plursky_recap_seen_v1: '1' })) localStorage.setItem(k, v); });
  const page = await ctx.newPage(), pix = await ctx.newPage();
  let loaded = new Set();
  page.on('response', r => { if (r.ok()) loaded.add(r.url()); });
  page.on('pageerror', e => check(false, `page error: ${e.message}`));
  for (const [url, scene] of PAGES) {
    loaded = new Set();
    const app = url.startsWith('/index.html');
    if (app && width > 700) continue; // the app is a phone screen
    await page.goto('about:blank');
    await page.goto(BASE + url, { waitUntil: app ? 'domcontentloaded' : 'load' });
    if (app) { await page.waitForSelector('.mem-first h2', { timeout: 60000 }); await page.evaluate(() => document.querySelector('.mem-first').scrollIntoView({ block: 'end' })); }
    // A plan with forty sets: its lower rows stand on plain paper, not on the picture again.
    if (url.endsWith('#long')) await page.evaluate(() => { document.getElementById('main').innerHTML = '<h1>My plan</h1>' + '<div class="set"><div class="t">11:30 PM</div><div><div class="a">An act</div><div class="s">A stage</div></div></div>'.repeat(40); scrollTo(0, 700); });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    const at = `${width} ${url}`;
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at} fits its width`);
    check(await page.evaluate(() => [...document.querySelectorAll('h1,.mem-first h2')].filter(h => h.checkVisibility()).every(h => { const r = document.createRange(); r.selectNodeContents(h); return [...r.getClientRects()].every(b => b.left >= 0 && b.right <= innerWidth + 1); })), `${at} shows its whole title`);
    // A long word stays in one piece: "Tomorrowlan / d" fits its width and still reads as broken.
    check(await page.evaluate(() => [...document.querySelectorAll('h1,.mem-first h2')].filter(h => h.checkVisibility()).every(h => { const w = document.createTreeWalker(h, NodeFilter.SHOW_TEXT); while (w.nextNode()) for (const m of w.currentNode.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); if (new Set([...r.getClientRects()].map(b => Math.round(b.top))).size > 1) return false; } return true; })), `${at} breaks no word of its title`);
    check(await page.evaluate(() => [...document.querySelectorAll('.poster')].every(p => p.scrollWidth <= p.clientWidth + 1)), `${at} shows its whole poster`);
    if (url.endsWith('#long')) check(await page.evaluate(() => getComputedStyle(document.body).backgroundImage === 'none' && getComputedStyle(document.body, '::before').height === '440px'), `${at} keeps the picture in one band`);
    if (!app) check(await page.evaluate(() => /Chivo/.test(getComputedStyle(document.querySelector('h1')).fontFamily) && /Geologica/.test(getComputedStyle(document.body).fontFamily)), `${at} uses Chivo for its title and Geologica for the rest`);
    if (scene) check([...loaded].some(u => u.includes(scene)), `${at} loads its scene (${scene})`);
    // Words turn clear and keep their soft shadow; boxes and buttons stay.
    await page.addStyleTag({ content: 'html.measure body *{color:transparent!important;-webkit-text-fill-color:transparent!important;text-decoration-color:transparent!important;transition:none!important}' });
    const read = async () => {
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
    await page.evaluate(() => document.documentElement.classList.remove('measure'));
    return texts.map((t, i) => ({ ...t, got: got[i], need: t.s >= 24 || (t.s >= 18.66 && t.b >= 700) ? 3 : 4.5 }));
    };
    // The words are read first and the picture taken after, so a screen still
    // drawing can fail a good line. A line that is hard to read stays that way:
    // it is looked at again, and fails if it does.
    let texts = await read();
    for (let i = 0; i < 2 && texts.some(t => t.got < t.need); i++) {
      const was = texts.filter(t => t.got < t.need); await page.waitForTimeout(1000); texts = await read();
      for (const t of was) console.log(`  · ${at}: "${t.t}" read ${t.got.toFixed(2)}:1 at y ${Math.round(t.y)}, now ${texts.filter(n => n.t === t.t).map(n => `${n.got.toFixed(2)}:1 at y ${Math.round(n.y)}`).join(', ') || 'gone'}`);
    }
    check(texts.length > 3, `${at} has words to measure (${texts.length})`);
    for (const t of texts) { lines++; check(t.got >= t.need, `${at}: "${t.t}" is ${t.got.toFixed(2)}:1, needs ${t.need}`); }
  }
  await ctx.close();
}
// The welcome film has no pause button: it plays once, and coming back to it
// never starts it again.
{
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  await page.goto(BASE + '/welcome/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.getElementById('heroSky').ended, null, { timeout: 12000 }).catch(() => {});
  await page.evaluate(() => scrollTo(0, 4000)); await page.waitForTimeout(300);
  await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
  const v = await page.evaluate(() => { const v = document.getElementById('heroSky'); return { loop: v.loop, ended: v.ended, paused: v.paused, len: v.duration }; });
  check(!v.loop && v.ended && v.paused && v.len <= 5, `the welcome film plays once and stays still (${JSON.stringify(v)})`);
  await ctx.close();
}
// Long pages stay scannable on a phone: the welcome page was 28,500 px and an
// artist with a long career 20,500 px before their lists folded. Everything
// folded still opens, and the festival search reaches both lists.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  for (const [url, max] of [['/welcome/', 7000], ['/artists/tiesto/', 9000], ['/artists/fisher/', 8000],
    ['/first/', 2800], ['/birthday/#0805', 4200], ['/f/', 7500], ['/f/edc-lv-2026/', 11000], ['/f/summerfest-2026/', 11500], ['/past/', 6500], ['/past/tomorrowland-2024/', 6000], ['/past/edc-las-vegas-2018/', 5500]]) {
    await page.goto(BASE + url, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    check(tall <= max, `${url} is ${tall} px tall on a phone, at most ${max}`);
  }
  // A folded set time is still reachable: by its link, and by name.
  for (const url of ['/f/edc-lv-2026/', '/past/edc-las-vegas-2018/']) {
    await page.goto(BASE + url, { waitUntil: 'load' });
    const act = 'Tiësto', seen = () => page.evaluate(() => [...document.querySelectorAll('ul.sets li')].filter(li => li.checkVisibility()).map(li => li.lastElementChild.textContent));
    check((await seen()).length === 0, `${url} opens with its stages folded`);
    await page.fill('.find input', 'tiesto');
    const hits = await seen();
    check(hits.length > 0 && hits.every(t => t.includes(act)), `${url} finds ${act} by name (${hits.length})`);
    await page.fill('.find input', '');
    check((await seen()).length === 0, `${url} folds again when the search is cleared`);
  }
  await page.goto(BASE + '/f/edc-lv-2026/', { waitUntil: 'load' });
  const link = page.locator('#lineup-h ~ ul.lineup a[href^="#set-"]').first(), target = await link.getAttribute('href');
  for (const again of [false, true]) {
    if (again) await page.evaluate(() => document.querySelectorAll('details').forEach(d => { d.open = false; }));
    await link.click();
    await page.waitForTimeout(200);
    check(await page.evaluate(h => { const e = document.querySelector(h), r = e.getBoundingClientRect(); return e.checkVisibility() && r.top >= 0 && r.bottom <= innerHeight; }, target), `a lineup time opens its set${again ? ' a second time' : ''}`);
  }
  await page.goto(BASE + '/past/#edc-lv', { waitUntil: 'load' });
  check(await page.locator('#edc-lv .yrs').isVisible(), '/past/#edc-lv opens that festival’s years');
  await page.goto(BASE + '/welcome/', { waitUntil: 'load' });
  const rows = () => page.locator('#festList .fest-row').count();
  const total = await page.evaluate(() => +document.getElementById('segUpN').textContent), first = await rows();
  if (total > 10) {
    check(first === 8, `the festival list opens with 8 rows (${first})`);
    await page.click('#festMore');
    check(await rows() === total && await page.locator('#festMore').isHidden(), `"Show all" lists all ${total}`);
  }
  const past = await page.evaluate(() => { const d = new Date().toISOString().slice(0, 10); return window.WELCOME_DATA.festivals.find(f => f.end && f.end < d && f.end.slice(0, 4) === d.slice(0, 4))?.name || null; });
  if (past) { await page.fill('#festFind', past); check((await page.locator('#festList h3').allTextContents()).includes(past), `searching "${past}" finds an ended festival from the Coming up list`); }
  await ctx.close();
}
// On a phone, words never run under a button: the waiting posts on a festival
// page, and the longest billings under the artist screen's top controls.
for (const width of [320, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await wireVendor(ctx);
  await ctx.addInitScript(() => { if (location.protocol === 'http:') for (const [k, v] of Object.entries({ onboarded: 'v1', active_festival_id: 'summerfest-2026', active_festival_explicit: '1', plursky_landing_migrated_v1: '1', battery_saver_mode: 'off', cloud_nudge_seen: '1', ft_guide_seen: '1', notif_nudge_dismissed: '1', plursky_recap_seen_v1: '1', plursky_display_name: 'Sam' })) localStorage.setItem(k, v); });
  const page = await ctx.newPage();
  let posts = 0;
  for (const id of fs.readdirSync(path.join(ROOT, 'f'))) {
    const f = path.join(ROOT, 'f', id, 'index.html');
    if (!fs.existsSync(f) || !fs.readFileSync(f, 'utf8').includes('class="embed-tap')) continue;
    await page.goto(`${BASE}/f/${id}/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => document.fonts.ready);
    const r = await page.evaluate(() => {
      let n = 0, hit = 0;
      for (const x of document.querySelectorAll('.embed-tap')) {
        const b = x.querySelector('button')?.getBoundingClientRect(); if (!b || !b.height) continue;
        n++; const w = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); let over = false;
        while (w.nextNode()) { const t = w.currentNode; if (!t.data.trim() || t.parentElement.closest('button')) continue; const g = document.createRange(); g.selectNodeContents(t); for (const q of g.getClientRects()) if (Math.min(q.right, b.right) - Math.max(q.left, b.left) > 1 && Math.min(q.bottom, b.bottom) - Math.max(q.top, b.top) > 1) over = true; }
        if (over) hit++;
      }
      return { n, hit };
    });
    posts += r.n; check(r.hit === 0, `${width} /f/${id}/ keeps its post text clear of the button (${r.hit} of ${r.n} run under it)`);
  }
  check(posts >= 10, `${width} finds waiting posts to check (${posts})`);
  await page.goto(`${BASE}/index.html?tab=lineup`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ARTISTS && ARTISTS.length > 50, null, { timeout: 60000 });
  const ids = await page.evaluate(() => [...ARTISTS].sort((a, b) => b.name.length - a.name.length).slice(0, 4).map(a => a.id));
  for (const id of ids) {
    await page.goto(`${BASE}/index.html?tab=lineup&artist=${encodeURIComponent(id)}`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-artist-hero-name]', { timeout: 60000 }); await page.waitForTimeout(500);
    const h = await page.evaluate(() => { const n = document.querySelector('[data-artist-hero-name]'), e = document.querySelector('[data-artist-hero-eyebrow]'), k = document.querySelector('[data-artist-hero-label="back"]'); return { name: n.textContent, top: Math.min(n.getBoundingClientRect().top, e ? e.getBoundingClientRect().top : 1e9), back: k.getBoundingClientRect().bottom }; });
    check(h.top >= h.back, `${width} "${h.name}" stays below the Back button (${Math.round(h.top)} vs ${Math.round(h.back)})`);
  }
  await ctx.close();
}

await browser.close(); server.close();
if (bad) { console.log(`✗ night pages: ${bad} problem(s)`); process.exit(1); }
console.log(`  ✓ night pages: ${lines} lines of text read clearly on ${PAGES.length} pages at 4 sizes`);
