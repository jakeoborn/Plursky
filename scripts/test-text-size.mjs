#!/usr/bin/env node
// Text size: the app's text follows the iPhone's setting (PlurskyTextSize in
// index.html), and nothing breaks at the top of the standard slider.
//   Rules:
//     · off an iPhone nothing changes: scale 1, no attribute, no style
//     · 17px (the default step) is 1; 23px (the top step) is 1.35; the larger
//       accessibility steps hold at 1.35; the smaller steps never shrink text
//     · back at the default step the page is exactly as it was
//   Every main screen at 393 and 320px, at 1 and 1.35:
//     · reading text grows, the tab bar does not
//     · no sideways pan, nothing cut off that was not cut off at 1
//     · no word broken inside itself by the fitted-text code
//     · the lineup's time column still holds its time
//   Names fitted to a line work from the size they were given, not the scaled
//   one WebKit reports (a stand-in getComputedStyle reports it the WebKit way).
// Chromium applies -webkit-text-size-adjust percentages under mobile
// emulation, which is what makes this a real render and not a proxy. It has no
// -apple-system-body, so the gate drives apply() with the size iOS would report.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const PORT = await new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(e => e ? rej(e) : res(p)); }); });
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
const BASE = `http://127.0.0.1:${PORT}/index.html`;
const EXEC = ['/opt/pw-browsers/chromium', '/opt/google/chrome/chrome'].find(existsSync);
const NIGHT = Date.parse('2026-05-17T06:30:00Z');   // EDC Las Vegas, night 2, live

const SCREENS = [
  { name: 'today', q: '?tab=home', grows: '.np-mono, .np-mono-m, .np-body' },
  { name: 'lineup', q: '?tab=lineup', grows: '[data-set-name]' },
  { name: 'map', q: '?tab=map', grows: '.duo-title, h1' },
  { name: 'memories', q: '?tab=memories', grows: 'h1' },
  { name: 'me', q: '?tab=me', grows: '.duo-body-s, h1' },
  { name: 'artist', q: '?artist=k1', grows: '.cr-row, .duo-headline, .duo-body-s' },
  { name: 'past', q: '?tab=past', grows: '.np-body, .np-mono' },
  { name: 'landing', q: '?landing=1', grows: '.hh-tiles b', landing: true },
  { name: 'find', q: '?tab=find', grows: '.hh-tile b', landing: true },
  { name: 'today, tickets on sale', q: '?tab=home&f=edc-lv-2027', grows: '.np-mono, .np-mono-m, .np-body', fest: 'edc-lv-2027', now: '2026-12-27T18:00:00Z' },
];

async function open(browser, s, width) {
  const ctx = await browser.newContext({ viewport: { width, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce' });
  await wireVendor(ctx);
  await ctx.addInitScript(({ landing, fest }) => {
    const set = (k, v) => localStorage.setItem(k, v);
    set('onboarded', 'v1'); set('user_name', 'Jake');
    for (const k of ['cloud_nudge_seen', 'ft_guide_seen', 'notif_nudge_dismissed', 'plursky_recap_seen_v1', 'plursky_landing_migrated_v1']) set(k, '1');
    if (landing) return;
    set('active_festival_id', fest); set('active_festival_explicit', '1'); set('plursky_last_festival_id', fest);
    set('edc-lv-2026_saved_v1', JSON.stringify(['n4', 'k1', 'k6'])); set('plursky_attended_v1', JSON.stringify({ 1: ['n4', 'k1', 'k6'] }));
  }, { landing: !!s.landing, fest: s.fest || 'edc-lv-2026' });
  const page = await ctx.newPage();
  await page.clock.setFixedTime(s.now ? Date.parse(s.now) : NIGHT);
  await page.goto(BASE + s.q, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.getElementById('root')?.childElementCount > 0 && window.ARTISTS?.length > 0, null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1300);
  return { ctx, page };
}

const measure = (page, grows) => page.evaluate((sel) => {
  const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
  // Text height as painted: a Range's first line box.
  const line = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) if (n.data.trim()) { const r = document.createRange(); r.selectNodeContents(n); return r.getClientRects()[0]?.height || 0; } return 0; };
  const all = [...document.querySelectorAll('#root *')].filter(e => vis(e) && (e.innerText || '').trim());
  const first = [...document.querySelectorAll(sel)].find(e => vis(e) && line(e) > 0);
  const tab = [...document.querySelectorAll('.ps-tab [data-fit-words]')].find(vis);
  return {
    read: first ? line(first) : 0, tab: tab ? line(tab) : 0,
    pan: document.documentElement.scrollWidth - innerWidth,
    clipped: all.filter(e => { const s = getComputedStyle(e); return s.overflowY === 'hidden' && s.webkitLineClamp === 'none' && e.scrollHeight > e.clientHeight + 2; }).map(e => e.innerText.trim().slice(0, 40).replace(/\n/g, '|')),
    broken: [...document.querySelectorAll('[data-fit-words], .duo-name')].filter(e => vis(e) && e.style.overflowWrap === 'anywhere').map(e => e.innerText.trim().slice(0, 40)),
    times: [...document.querySelectorAll('[data-set-time]')].filter(e => vis(e) && e.scrollWidth > e.clientWidth + 1).length,
    attr: document.documentElement.getAttribute('data-text-size'), adjust: document.documentElement.style.webkitTextSizeAdjust, scale: window.PlurskyTextSize.scale(),
  };
}, grows);
const size = async (page, px) => { await page.evaluate(v => window.PlurskyTextSize.apply(v), px); await page.waitForTimeout(600); };

const browser = await chromium.launch(EXEC ? { executablePath: EXEC } : {});
try {
  await serverReady(BASE);
  // The rules.
  {
    const { ctx, page } = await open(browser, SCREENS[1], 393);
    const off = await measure(page, 'h1');
    check(off.scale === 1 && off.attr === null && !off.adjust, `off an iPhone the page is untouched (${JSON.stringify([off.scale, off.attr, off.adjust])})`);
    for (const [px, want] of [[14, 1], [17, 1], [19, 1.12], [21, 1.24], [23, 1.35], [28, 1.35], [53, 1.35], [NaN, 1], [0, 1]]) {
      const got = await page.evaluate(v => { window.PlurskyTextSize.apply(v); return window.PlurskyTextSize.scale(); }, px);
      check(got === want, `body size ${px} gives ${got}, want ${want}`);
    }
    await size(page, 17);
    const back = await measure(page, 'h1');
    check(back.attr === null && !back.adjust && back.read === off.read, 'the default step puts the page back');
    // WebKit's reading: the computed size includes the scale.
    const given = await page.evaluate(() => {
      const real = window.getComputedStyle;
      window.getComputedStyle = (el, p) => {
        const cs = real(el, p);
        return new Proxy(cs, { get: (t, k) => {
          if (k === 'fontSize') return parseFloat(t.fontSize) * (parseFloat(t.webkitTextSizeAdjust) || 100) / 100 + 'px';
          const v = t[k]; return typeof v === 'function' ? v.bind(t) : v;
        } });
      };
      const name = document.querySelector('[data-set-name]'), base = parseFloat(name.dataset.fitBase);
      window.PlurskyTextSize.apply(23);
      delete name.dataset.fitBase; name.style.fontSize = ''; const want = parseFloat(real(name).fontSize);
      window.fitNames(document.body, true);
      const words = [...document.querySelectorAll('[data-fit-words]')].map(e => { window.fitWords(e); return parseFloat(e.dataset.fitBase) - parseFloat(real(e).fontSize); });
      window.getComputedStyle = real;
      return { base, want, got: parseFloat(name.dataset.fitBase), inline: parseFloat(name.style.fontSize), words: Math.min(0, ...words), grew: Math.max(...words) };
    });
    check(given.got === given.want && given.inline <= given.want, `a fitted name is not scaled twice under WebKit (${JSON.stringify(given)})`);
    await ctx.close();
  }
  // The screens, four pages at a time.
  const jobs = SCREENS.flatMap(s => [393, 320].map(w => [s, w]));
  await Promise.all([0, 1, 2, 3].map(async () => {
    for (let j; (j = jobs.shift());) {
      const [s, w] = j, at = `${s.name} ${w}px`;
      const { ctx, page } = await open(browser, s, w);
      const a = await measure(page, s.grows);
      await size(page, 23);
      const b = await measure(page, s.grows);
      check(a.read > 0 && b.read > a.read * 1.15, `${at}: reading text grows (${a.read} to ${b.read}px)`);
      if (a.tab) check(Math.abs(b.tab - a.tab) < 0.6, `${at}: the tab bar keeps its size (${a.tab} to ${b.tab}px)`);
      check(b.pan <= 0, `${at}: no sideways pan (${b.pan}px)`);
      const cut = b.clipped.filter(t => !a.clipped.includes(t));
      check(cut.length === 0, `${at}: text cut off at the large size: ${cut.slice(0, 4).join(' / ')}`);
      const broke = b.broken.filter(t => !a.broken.includes(t));
      check(broke.length === 0, `${at}: words broken inside themselves: ${broke.slice(0, 4).join(' / ')}`);
      check(b.times === 0, `${at}: ${b.times} set times wider than their column`);
      // Today's links: every arrow ends at its row's edge, level with the words,
      // and a second line of words starts under the first.
      const off = await page.$$eval('.np-link', els => els.filter(e => { const r = e.getBoundingClientRect(), a = e.lastElementChild.getBoundingClientRect(), t = document.createRange(); t.selectNodeContents(e.lastElementChild);
        return Math.abs(r.right - a.right) > 1 || Math.abs(a.top + a.bottom - r.top - r.bottom) > 4 || t.getBoundingClientRect().width > a.width + 1
          || [...e.querySelectorAll('b')].some(b => { const q = b.getBoundingClientRect(); return q.top > r.top + r.height / 2 - 4 && q.left > r.left + 1; }); }).map(e => e.textContent));
      if (s.fest) check(await page.$('[data-np-link=tickets]'), `${at}: the Tickets link is there to check`);
      check(off.length === 0, `${at}: links out of line: ${off.join(' / ')}`);
      await ctx.close();
    }
  }));
} finally { await browser.close(); server.kill(); }
console.log(`text size: ${checks - failed}/${checks} checks passed`);
process.exit(failed ? 1 : 0);
