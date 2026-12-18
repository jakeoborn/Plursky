#!/usr/bin/env node
// Design review shots: the landing (phone Dark and Light, computer), an ended
// festival's Today, the festival picker and an artist's career card, printed
// into the job log as small JPEGs (DESIGN_SHOTS_LOG) so a reviewer who can
// read logs but not download artifacts can look at them. Not a gate: it
// fails only when a screen does not mount.
//
//   DESIGN_SHOTS=<dir> node scripts/design-shots.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const reservePort = () => new Promise((resolve, reject) => {
  const s = createServer(); s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const a = s.address(); const p = typeof a === 'object' && a ? a.port : 0; s.close(e => e ? reject(e) : resolve(p)); });
});
const PORT = await reservePort();
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
const BASE = `http://127.0.0.1:${PORT}/`;
const OUT = process.env.DESIGN_SHOTS || '/tmp/design-shots';
mkdirSync(OUT, { recursive: true });
const AT = process.env.DESIGN_AT || '2026-12-16T18:00:00Z';
let bad = 0;

async function open(browser, url, { width, height, scheme, init = {} }) {
  const ctx = await browser.newContext({ timezoneId: 'America/Chicago', viewport: { width, height }, deviceScaleFactor: 2, colorScheme: scheme, serviceWorkers: 'block', reducedMotion: 'reduce' });
  await wireVendor(ctx);
  await ctx.clock.install({ time: new Date(AT) });
  await ctx.addInitScript(({ kv, scheme }) => {
    if (sessionStorage.getItem('__seeded') === '1') return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.clear();
    localStorage.setItem('onboarded', 'v1');
    localStorage.setItem('user_name', 'Test');
    localStorage.setItem('cloud_nudge_seen', '1');
    localStorage.setItem('plursky.appearance', scheme);
    for (const [k, v] of Object.entries(kv)) localStorage.setItem(k, v);
  }, { kv: init, scheme });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log(`  pageerror ${e.message}`));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    const ok = await page.evaluate(() => (document.getElementById('root') || { children: [] }).children.length > 0).catch(() => false);
    if (ok) break;
    await sleep(200);
  }
  await page.clock.runFor(1500); await sleep(1200);
  return { ctx, page };
}
const shot = async (target, name) => {
  const path = join(OUT, `${name}.jpg`);
  try { await target.screenshot({ path, type: 'jpeg', quality: 62 }); }
  catch (e) { bad++; console.log(`  ✗ ${name}: ${e.message.split('\n')[0]}`); return; }
  console.log(`DESIGNSHOT ${name}.jpg`);
  const b = readFileSync(path).toString('base64');
  for (let i = 0; i < b.length; i += 8000) console.log(`DS> ${b.slice(i, i + 8000)}`);
  console.log('DESIGNSHOT-END');
};
const scrollTo = (page, sel, y) => page.evaluate(([sel, y]) => { const el = document.querySelector(sel); if (el) el.scrollTop = y; }, [sel, y]).then(() => sleep(500));

try {
  await serverReady(`${BASE}index.html`);
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const LAND = { plursky_landing_migrated_v1: '1' };

  // ── The landing ─────────────────────────────────────────────────────────
  for (const [scheme, stops] of [['dark', [0, 1, 2, 3, 4]], ['light', [0, 1, 2, 3, 4, 5, 6, 7]]]) {
    const { ctx, page } = await open(browser, BASE, { width: 393, height: 852, scheme, init: LAND });
    if (!(await page.$('[data-landing-print]'))) { bad++; console.log(`  ✗ landing ${scheme}: did not mount`); }
    for (const i of stops) { await scrollTo(page, '[data-landing-print]', i * 760); await shot(page, `landing-393-${scheme}-${i}`); }
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, BASE, { width: 1440, height: 900, scheme: 'dark', init: LAND });
    for (const i of [0, 1, 2]) { await scrollTo(page, '[data-landing-print]', i * 820); await shot(page, `landing-1440-dark-${i}`); }
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, BASE, { width: 320, height: 640, scheme: 'light', init: LAND });
    await shot(page, 'landing-320-light-0');
    await ctx.close();
  }

  // ── An ended festival's Today, and the picker ───────────────────────────
  for (const scheme of ['dark', 'light']) {
    const { ctx, page } = await open(browser, `${BASE}?f=edc-lv-2026`, { width: 393, height: 852, scheme,
      init: { active_festival_id: 'edc-lv-2026', active_festival_explicit: '1', plursky_landing_migrated_v1: '1' } });
    await shot(page, `today-ended-393-${scheme}`);
    if (scheme === 'dark') {
      const t = await page.$('.np-title[data-switch]');
      if (t) { await t.click(); await sleep(700); await shot(page, 'picker-393-dark'); }
      else { bad++; console.log('  ✗ picker: no switch title'); }
    }
    await ctx.close();
  }

  // ── Me, and a whole artist page (a newer act: no photo, no setlists) ────
  for (const scheme of ['dark', 'light']) {
    const init = { active_festival_id: 'edc-thailand-2026', active_festival_explicit: '1', plursky_landing_migrated_v1: '1' };
    {
      const { ctx, page } = await open(browser, `${BASE}?f=edc-thailand-2026&tab=me`, { width: 393, height: 852, scheme, init });
      await shot(page, `me-393-${scheme}-0`);
      await page.evaluate(() => { const els = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); const el = els.sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (el) el.scrollTop = 640; });
      await sleep(500); await shot(page, `me-393-${scheme}-1`);
      await ctx.close();
    }
    {
      const { ctx, page } = await open(browser, `${BASE}index.html?f=edc-thailand-2026&artist=edcth-ana-rova`, { width: 393, height: 852, scheme, init });
      await page.route('**/proxy-setlist**', r => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":404,"status":"Not Found","message":"not found"}' }));
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.waitForSelector('#root > *', { timeout: 45000 }).catch(() => {});
      await page.clock.runFor(1500); await sleep(1200);
      for (const i of [0, 1, 2, 3]) {
        await page.evaluate((y) => { const els = [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)); const el = els.sort((a, b) => b.scrollHeight - a.scrollHeight)[0]; if (el) el.scrollTop = y; }, i * 760);
        await sleep(500); await shot(page, `artist-393-${scheme}-${i}`);
      }
      await ctx.close();
    }
  }

  // ── Artist career ───────────────────────────────────────────────────────
  for (const [fest, id, name] of [['edc-lv-2026', 's13', 'noizu'], ['iii-points-2026', 'iiip-cloonee', 'cloonee']]) {
    for (const scheme of ['dark', 'light']) {
      const { ctx, page } = await open(browser, `${BASE}index.html?f=${fest}&artist=${id}`, { width: 393, height: 852, scheme,
        init: { active_festival_id: fest, active_festival_explicit: '1', plursky_landing_migrated_v1: '1' } });
      try {
        await page.waitForSelector('[data-artist-career]', { timeout: 30000 });
        await page.clock.runFor(400); await sleep(400);
        await shot(page.locator('[data-artist-career]'), `career-${name}-${scheme}`);
      } catch (e) { bad++; console.log(`  ✗ career ${name}: ${e.message.split('\n')[0]}`); }
      await ctx.close();
    }
  }
  await browser.close();
} finally {
  server.kill();
}
console.log(bad ? `✗ design shots: ${bad} problem(s)` : '✓ design shots taken');
process.exit(bad ? 1 : 0);
