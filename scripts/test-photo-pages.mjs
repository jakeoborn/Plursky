#!/usr/bin/env node
// Photo-led pages (2026-12-27): search, the festival picker, Artists, Past
// festivals, Music, and the insider's guide on Today. Words over an artist's
// picture need a reviewed photo; pictures must fill their tile; the archive
// opens as a short page; the guide plays, and goes when it is out of date.
import http from 'node:http';
import path from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { wireVendor } from './lib/vendor-cdn.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let checks = 0; const problems = [];
const ok = (c, m) => { checks++; if (!c) problems.push(m); };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.mp3': 'audio/mpeg', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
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
const base = `http://127.0.0.1:${server.address().port}/`;
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

const EDC = 'edc-lv-2026', NOW = '2026-12-27T20:00:00Z';
async function open(query, { fid = EDC, width = 393, at = NOW, saved = [], guides = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles' });
  await ctx.route(u => !u.href.startsWith(base) && !/unpkg|jsdelivr|cdnjs/.test(u.href), r => r.abort());
  await wireVendor(ctx);
  if (guides) await ctx.route('**/data/insider-guides.json', r => r.fulfill({ json: guides }));
  await ctx.clock.install({ time: new Date(at) });
  await ctx.addInitScript(({ fid, saved }) => {
    const kv = { onboarded: 'v1', 'plursky.appearance': 'dark', cloud_nudge_seen: '1', ft_guide_seen: '1', notif_nudge_dismissed: '1', active_festival_id: fid, active_festival_explicit: '1', plursky_use_realmap: '0', plursky_switcher_view_v1: 'grid', [`${fid}_saved_v1`]: JSON.stringify(saved) };
    for (const k in kv) localStorage.setItem(k, kv[k]);
  }, { fid, saved });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}index.html${query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('#root button').length > 3, null, { timeout: 60000 });
  const settle = async (n = 3) => { for (let i = 0; i < n; i++) { await page.clock.runFor(1000); await page.waitForTimeout(250); } };
  await settle();
  return { page, settle, done: async tag => { ok(!errors.length, `${tag}: page error ${errors[0]}`); await ctx.close(); } };
}
// Every photo tile with a name on it uses a reviewed photo and fills its box.
const tiles = (page, sel) => page.evaluate(sel => [...document.querySelectorAll(sel)].map(t => {
  const img = t.querySelector('img'), b = t.getBoundingClientRect(), i = img?.getBoundingClientRect(), name = t.querySelector('.vx-text>b').textContent;
  return { name, reviewed: !!window.getPermanentArtistImage?.(name), src: img?.getAttribute('src') || '', fills: !!i && i.width >= b.width - 1 && i.height >= b.height - 1, inside: b.right <= innerWidth + 1 };
}), sel);
const checkTiles = (r, tag, min) => {
  ok(r.length >= min, `${tag}: ${r.length} photo tiles, wanted ${min}`);
  for (const t of r) ok(t.reviewed && !/scdn|spotify/.test(t.src) && t.fills && t.inside, `${tag}: ${t.name} ${JSON.stringify(t)}`);
};

const jobs = {
  async search(width) {
    const tag = `search @${width}`, { page, settle, done } = await open(`?f=${EDC}&tab=home`, { width, saved: ['k15', 'k16', 'k9'] });
    await page.locator('button[aria-label*="search" i]').first().click(); await settle(2);
    checkTiles(await tiles(page, '[data-search-faces] .vx-tile'), tag, 3);
    const rows = await page.evaluate(() => [...document.querySelectorAll('[data-search] button')].filter(b => b.querySelector('.duo-av')).map(b => { const c = getComputedStyle(b); return [c.borderTopWidth, c.borderLeftWidth, c.borderRightWidth].join(); }));
    ok(rows.length === 3 && rows.every(x => x === '0px,0px,0px'), `${tag}: saved rows have a face and no box: ${JSON.stringify(rows)}`);
    await done(tag);
  },
  async picker(width) {
    const tag = `picker @${width}`, { page, settle, done } = await open(`?f=${EDC}&tab=home`, { width });
    await page.locator('button[aria-label*="switch festival"]').first().click(); await settle(2);
    const r = await page.evaluate(() => [...document.querySelectorAll('.midnight-festival-grid>button')].map(c => { const b = c.getBoundingClientRect(), t = c.children[0].getBoundingClientRect(), x = c.children[1].getBoundingClientRect(); return { n: c.children[1].children[0].textContent, fills: Math.abs(t.width - b.width) < 2 && Math.abs(t.height - b.height) < 2, held: x.top >= b.top && x.bottom <= b.bottom && b.right <= innerWidth, bg: getComputedStyle(c).backgroundColor }; }));
    ok(r.length >= 6, `${tag}: ${r.length} cards`);
    for (const c of r) ok(c.fills && c.held && c.bg === 'rgb(28, 27, 25)', `${tag}: ${JSON.stringify(c)}`);
    await done(tag);
  },
  async artists(width) {
    const tag = `artists @${width}`, { page, settle, done } = await open('?tab=artists', { width });
    await page.waitForSelector('[data-artists-lead]', { timeout: 30000 });
    checkTiles(await tiles(page, '[data-artists-lead] .vx-tile'), tag, 6);
    const gap = await page.evaluate(() => { const a = document.querySelector('[data-artists-lead]').getBoundingClientRect(), n = document.querySelector('[data-dir-index="1"]').getBoundingClientRect(); return n.top - a.bottom; });
    ok(Math.abs(gap) < 2, `${tag}: the list starts ${gap}px from the photos`);
    await page.locator('input[aria-label*="artist" i],input[placeholder*="artist" i]').first().fill('tiesto'); await settle(2);
    ok(await page.locator('[data-artists-lead]').count() === 0, `${tag}: a search shows only its results`);
    // No picture claims a year its title does not give (a Flickr id ends in digits too).
    const wrong = await page.evaluate(() => Object.keys(window.PLURSKY_FESTIVAL_GALLERY).flatMap(k => [2012, 2016, 2019, 2023, 2025].map(y => ({ k, got: festivalPhotoFor(k, y) }))).filter(({ got }) => got && got.year && (got.year > new Date().getFullYear() || got.year < 1990)).map(x => `${x.k} ${x.got.year}`));
    ok(!wrong.length, `${tag}: impossible photo years ${wrong.join(', ')}`);
    await done(tag);
  },
  async past(width) {
    const tag = `past @${width}`, { page, settle, done } = await open('?tab=past', { width });
    await page.waitForSelector('[data-library-edition]', { state: 'attached', timeout: 30000 });
    const openYears = () => page.evaluate(() => [...document.querySelectorAll('[data-year-toggle][aria-expanded="true"]')].map(b => b.dataset.yearToggle));
    const years = await page.evaluate(() => [...document.querySelectorAll('[data-year-toggle]')].map(b => b.dataset.yearToggle));
    ok((await openYears()).join() === years[0], `${tag}: only the newest year starts open`);
    ok(await page.evaluate(() => Math.max(...[...document.querySelectorAll('#root *')].map(e => e.scrollHeight))) < 16000, `${tag}: the archive opens as a short page`);
    await page.locator(`[data-year-toggle="${years[1]}"]`).click(); await settle(1);
    ok((await openYears()).includes(years[1]), `${tag}: a year opens on a tap`);
    await page.locator('.hist-jump button', { hasText: years[3] }).first().click(); await settle(1);
    ok((await openYears()).includes(years[3]), `${tag}: the year jump opens its year`);
    await page.locator('.hist-search').fill('tomorrowland'); await settle(1);
    ok(await page.evaluate(() => [...document.querySelectorAll('[data-library-edition]')].every(t => t.offsetHeight > 0)), `${tag}: a search shows every edition it finds`);
    await done(tag);
  },
  async cover(width) {
    // An edition whose picture is not from that year says so on the picture.
    const tag = `cover @${width}`, { page, done } = await open('?tab=past&edition=edc-las-vegas-2018', { width });
    await page.waitForSelector('[data-edition-cover]', { timeout: 30000 });
    const r = await page.evaluate(() => { const n = document.querySelector('[data-cover-photo-year]'); return { year: n?.dataset.coverPhotoYear, text: n?.textContent }; });
    ok(r.text && (r.year ? r.text === `Photo from ${r.year}` : /year not given/.test(r.text)), `${tag}: ${JSON.stringify(r)}`);
    await done(tag);
  },
  async music(width) {
    const tag = `music @${width}`, { page, done } = await open(`?f=${EDC}&tab=spotify`, { width, at: '2026-05-10T18:00:00Z', saved: ['k15', 'k16', 'k9'] });
    const r = await page.evaluate(() => { const b = document.querySelector('[data-soundtrack-band]'); return b && { text: b.textContent, imgs: [...b.querySelectorAll('img')].map(i => i.getAttribute('src')), over: document.documentElement.scrollWidth - innerWidth }; });
    ok(r && r.imgs.length && !r.text && r.over <= 0 && r.imgs.every(s => !/scdn|spotify/.test(s)), `${tag}: ${JSON.stringify(r)}`);
    await done(tag);
  },
  async guide(width) {
    const id = 'ultra-miami-2027', tag = `guide @${width}`, all = JSON.parse(readFileSync(path.join(root, 'data/insider-guides.json'), 'utf8'));
    const { page, settle, done } = await open(`?f=${id}&tab=home`, { fid: id, width });
    const loads = []; page.on('request', q => { if (/\.mp3/.test(q.url())) loads.push(q.url()); });
    const play = page.locator('[data-np-guide-play]');
    await play.waitFor({ timeout: 20000 });
    ok(!loads.length && /AI voice/.test(await page.locator('.np-guide').textContent()), `${tag}: says it is an AI voice, loads no audio unasked`);
    await play.click();
    const playing = await page.waitForFunction(() => { const a = document.querySelector('.np-guide audio'); return !a.paused && a.currentTime > 0; }, null, { timeout: 15000, polling: 200 }).then(() => true, () => false);
    ok(playing, `${tag}: Listen plays the recording`);
    await settle(1); await play.click(); await settle(1);
    ok(await page.evaluate(() => document.querySelector('.np-guide audio').paused), `${tag}: Pause stops it`);
    await page.locator('.np-guide-words').click(); await settle(1);
    ok((await page.locator('.np-guide-text').textContent()).includes(all[id].transcript[0]), `${tag}: the words can be read`);
    await done(tag);
    const gone = await open(`?f=${id}&tab=home`, { fid: id, width, guides: { [id]: { ...all[id], acts: [...all[id].acts, 'An Act Not Booked'] } } });
    ok(await gone.page.locator('.np-guide').count() === 0, `${tag}: hidden when an act it names is off the lineup`);
    await gone.done(tag);
  },
};
try {
  const queue = Object.keys(jobs).flatMap(j => [393, 320].map(w => [j, w]));
  await Promise.all([0, 1, 2].map(async () => { for (let t; (t = queue.shift());) await jobs[t[0]](t[1]).catch(e => ok(false, `${t.join(' @')} threw: ${String(e.message).split('\n')[0]}`)); }));
} finally { await browser.close(); server.close(); }
if (problems.length) {
  console.log(`  ✗ photo pages: ${problems.length} of ${checks} checks failed`);
  for (const p of problems) console.log(`    ✗ ${p}`);
  process.exit(1);
}
console.log(`  ✓ photo pages: ${checks} checks: search, picker, artists, past festivals, edition covers, music, the insider's guide, at 393 and 320`);
