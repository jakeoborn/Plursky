#!/usr/bin/env node
// "Climbing now" in the app: the row on Artists, the list under the lineup's
// headliners, and the note on an artist's page. Each act shown must be the
// data file's, on the day being looked at, and the words must stay a pattern.
//
//   node scripts/test-climbing-app.mjs [--shots <dir>]
import http from 'node:http';
import path from 'node:path';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { wireVendor } from './lib/vendor-cdn.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
let checks = 0; const problems = [];
const ok = (c, m) => { checks++; if (!c) problems.push(m); };
const data = JSON.parse(readFileSync(path.join(root, 'data/artists/climbing.json'), 'utf8'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (f.endsWith('/')) f += 'index.html';
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;
const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

const NOW = '2026-12-27T20:00:00Z';
async function open(tab, { fid, width = 393, look = 'dark', at = NOW, fail = false }) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, serviceWorkers: 'block', reducedMotion: 'reduce', timezoneId: 'America/Chicago' });
  await ctx.route(u => !u.href.startsWith(base) && !/unpkg|jsdelivr|cdnjs/.test(u.href), r => r.abort());
  await wireVendor(ctx);
  if (fail) await ctx.route('**/data/artists/climbing.json', r => r.abort());
  await ctx.clock.install({ time: new Date(at) });
  await ctx.addInitScript(({ fid, look }) => {
    const kv = { onboarded: 'v1', 'plursky.appearance': look, cloud_nudge_seen: '1', ft_guide_seen: '1', notif_nudge_dismissed: '1', active_festival_id: fid, active_festival_explicit: '1', plursky_use_realmap: '0' };
    for (const k in kv) localStorage.setItem(k, kv[k]);
  }, { fid, look });
  const page = await ctx.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(`${base}index.html?f=${fid}&tab=${tab}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('#root button').length > 3, null, { timeout: 60000 });
  const settle = async (n = 3) => { for (let i = 0; i < n; i++) { await page.clock.runFor(1000); await page.waitForTimeout(200); } };
  await settle();
  return { page, settle, done: async tag => { ok(!errors.length, `${tag}: page error ${errors[0]}`); if (shots) await page.screenshot({ path: path.join(shots, `${tag.replace(/\W+/g, '-')}.png`) }); await ctx.close(); } };
}
const read = (page, sel) => page.evaluate(sel => {
  const el = document.querySelector(sel); if (!el) return null;
  return { text: el.innerText, names: [...el.querySelectorAll('.climb-row .duo-body')].map(n => n.textContent), low: Math.min(99, ...[...el.querySelectorAll('.climb-row')].map(b => b.getBoundingClientRect().height)),
    wide: [...el.querySelectorAll('*')].some(n => n.getBoundingClientRect().right > innerWidth + 1) };
}, sel);
const honest = (r, tag) => ok(/A pattern, not a prediction\./.test(r.text) && !/next big|will be|blow up|headliner/i.test(r.text), `${tag}: wording ${r.text.slice(0, 160)}`);

const EDCMX = 'edc-mexico-2027', names = Object.values(data.acts).map(a => a.n);
const jobs = {
  async lineup(width, look) {
    const tag = `lineup ${width} ${look}`, { page, settle, done } = await open('lineup', { fid: EDCMX, width, look });
    const seen = new Set(), tabs = page.locator('[role=tab].duo-tab:not([data-weekend])'), days = await tabs.count();
    let shown = 0;
    for (let i = 0; i < days; i++) {
      await tabs.nth(i).click(); await settle(1);
      const r = await read(page, '[data-lineup-climbing]');
      if (!r) continue;
      shown = i;
      honest(r, tag); ok(!r.wide && r.low >= 44, `${tag}: fits, rows can be tapped (${r.low})`);
      for (const n of r.names) { ok(!seen.has(n), `${tag}: ${n} on one day only`); seen.add(n); }
    }
    const want = new Set(Object.values(data.at[EDCMX]).flat().map(k => data.acts[k].n));
    ok(seen.size === want.size && [...seen].every(n => want.has(n)), `${tag}: ${[...seen]} across the days, wanted ${[...want]}`);
    await tabs.nth(shown).click(); await settle(1);
    await page.locator('[data-lineup-climbing]').scrollIntoViewIfNeeded();
    if (shots) await page.screenshot({ path: path.join(shots, `${tag.replace(/\W+/g, '-')}-list.png`) });
    const row = page.locator('[data-lineup-climbing] .climb-row').first(), name = await row.locator('.duo-body').textContent();
    await row.click(); await settle(3);
    const card = await read(page, '[data-artist-climbing]');
    ok(card && /Climbing now/.test(card.text), `${tag}: ${name}'s page has the note`);
    if (card) { honest(card, `${tag} artist`); ok(!card.wide, `${tag}: note fits`); await page.locator('[data-artist-climbing]').scrollIntoViewIfNeeded(); }
    await done(tag);
  },
  async directory(width, look) {
    const tag = `artists ${width} ${look}`, { page, settle, done } = await open('artists', { fid: EDCMX, width, look });
    await page.evaluate(() => { const s = document.querySelector('[data-artists-scroll]'), c = document.querySelector('[data-artists-climbing]'); if (s && c) s.scrollTop = c.offsetTop - 40; }); await settle(1);
    let r = await read(page, '[data-artists-climbing]');
    ok(r && r.names.length === 3 && r.names.every(n => names.includes(n)), `${tag}: three acts first: ${JSON.stringify(r?.names)}`);
    if (r) { honest(r, tag); ok(!r.wide && r.low >= 44, `${tag}: fits`); }
    if (shots) await page.screenshot({ path: path.join(shots, `${tag.replace(/\W+/g, '-')}-list.png`) });
    await page.locator('[data-climbing-more]').click(); await settle(1);
    r = await read(page, '[data-artists-climbing]');
    ok(r?.names.length === names.length, `${tag}: all ${names.length} after Show all, got ${r?.names.length}`);
    // The windowed list below makes room for the opened section.
    const clear = await page.evaluate(() => { const c = document.querySelector('[data-artists-climbing]').getBoundingClientRect(), h = document.querySelector('[data-dir-letter]')?.getBoundingClientRect(); return !h || h.top >= c.bottom - 1; });
    ok(clear, `${tag}: the A to Z list starts below the open section`);
    await page.locator('[data-artists-climbing] .climb-row').first().click(); await settle(1);
    ok(await page.locator('[role=dialog]').count() > 0, `${tag}: a row opens the act`);
    await done(tag);
  },
  // A day that is over, a festival with none, and a failed load show nothing.
  async nothing() {
    const over = await open('lineup', { fid: EDCMX, at: '2027-03-20T20:00:00Z' });
    ok(!await read(over.page, '[data-lineup-climbing]'), 'over: no climbing list after the festival'); await over.done('over');
    const none = await open('lineup', { fid: 'edc-lv-2026' });
    ok(!await read(none.page, '[data-lineup-climbing]'), 'none: no list where no act qualifies'); await none.done('none');
    const off = await open('artists', { fid: EDCMX, fail: true });
    ok(!await read(off.page, '[data-artists-climbing]') && await off.page.locator('[data-artist-row], [data-artists-lead]').count() > 0, 'offline: the directory opens without the list'); await off.done('offline');
  },
};
for (const [id, at] of Object.entries(data.at)) for (const k of Object.values(at).flat()) ok(data.acts[k], `${id}: ${k} has its sets`);
await Promise.all([jobs.lineup(393, 'dark').then(() => jobs.directory(320, 'light')), jobs.directory(393, 'dark').then(() => jobs.lineup(320, 'light')), jobs.nothing()]);
await browser.close(); server.close();
if (problems.length) { console.error(`✗ climbing in the app: ${problems.length} of ${checks} failed\n  ${problems.join('\n  ')}`); process.exit(1); }
console.log(`✓ climbing in the app: ${checks} checks`);
