#!/usr/bin/env node
// Festival page poster layout (Jake, 2026-12-04: set up each page with past
// years and the coming edition, "If people visit want them to explore",
// "And be wowed", in a 1980s Japanese graphic design look).
//
// On a phone (320, 390) and a computer (1280), for a page with no lineup and
// a long history, a page with a lineup, a finished edition and a festival
// with no history yet:
//   - nothing scrolls sideways, and the poster, its h1 and its buttons fit;
//   - the countdown reads the days to the first day in the reader's calendar
//     on an upcoming page, and stays hidden on a finished one;
//   - the year ribbon swipes on a phone (inside its own box) and wraps on a
//     computer; a canceled year is a stamped tile with its source;
//   - every link the poster sections add lands on something real: an
//     in-page section, a Past Festivals edition, an artist page on disk;
//   - the poster's words are readable (AA) on its cream stock.
//
// WIDE_SHOTS=<dir> saves a screenshot of each page checked, beside the
// wide-layout shots, so the look can be reviewed (sanity.yml uploads them and
// WIDE_SHOTS_LOG prints small JPEGs into the job log).
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serverReady } from './lib/server-ready.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const reservePort = () => new Promise((resolve, reject) => {
  const s = createServer(); s.once('error', reject);
  s.listen(0, '127.0.0.1', () => { const a = s.address(); const p = typeof a === 'object' && a ? a.port : 0; s.close(e => e ? reject(e) : resolve(p)); });
});
const PORT = await reservePort();
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.env.WIDE_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };

// 2026-12-04 noon in Las Vegas: EDC Las Vegas 2027 starts May 14, 161 days on.
const AT = '2026-12-04T20:00:00Z';
const PAGES = [
  { id: 'edc-lv-2027', days: 161, ribbon: true, gap: 2020, regulars: true, numbers: true },
  { id: 'edc-mexico-2027', days: null, ribbon: true, lineup: true, regulars: true, numbers: true },
  { id: 'edc-lv-2026', past: true, ribbon: true, regulars: true, numbers: true },
  { id: 'fvded-2027', ribbon: false, regulars: false, numbers: false },
];
const WIDTHS = [[320, 640], [390, 844], [1280, 900]];

// Relative luminance contrast, from computed rgb() strings.
const lum = (c) => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const rgb = (s) => (String(s).match(/[\d.]+/g) || []).slice(0, 3).map(Number);
const ratio = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

try {
  await serverReady(`${BASE}/f/edc-lv-2027/`);
  // The system Chrome, as the other browser gates use (CI installs no
  // Playwright browser of its own).
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  for (const pg of PAGES) {
    for (const [w, h] of WIDTHS) {
      const tag = `${pg.id} @${w}`;
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, timezoneId: 'America/Los_Angeles', reducedMotion: 'reduce', serviceWorkers: 'block' });
      await ctx.clock.install({ time: new Date(AT) });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
      const page = await ctx.newPage();
      await page.goto(`${BASE}/f/${pg.id}/`, { waitUntil: 'load' });
      await sleep(150);
      const r = await page.evaluate(() => {
        const box = el => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, w: b.width, h: b.height }; };
        const poster = document.querySelector('.poster');
        const cd = document.querySelector('.countdown');
        const rib = document.querySelector('ul.ribbon');
        const cs = el => el && getComputedStyle(el);
        const inPage = [...document.querySelectorAll('section.facts a[href^="#"], nav.jumps a, .hero .go a[href^="#"]')].map(a => a.getAttribute('href').slice(1)).filter(Boolean);
        return {
          docW: document.documentElement.scrollWidth, winW: innerWidth,
          poster: box(poster), h1In: !!poster?.querySelector('h1'), h1: box(document.querySelector('.poster h1')),
          btns: [...document.querySelectorAll('.poster .go .btn')].map(box),
          cdHidden: cd ? cd.hidden : null, cdText: cd ? cd.textContent.trim() : null,
          rib: rib ? { box: box(rib), sw: rib.scrollWidth, cw: rib.clientWidth, cols: cs(rib).gridAutoFlow } : null,
          gaps: [...document.querySelectorAll('ul.ribbon li.gap')].map(li => ({ text: li.textContent, src: li.querySelector('a.src')?.getAttribute('href') || '' })),
          regs: document.querySelectorAll('ol.regulars li').length,
          regLinks: [...document.querySelectorAll('ol.regulars .who a')].map(a => a.getAttribute('href')),
          bars: document.querySelectorAll('ol.bars li').length,
          barLinks: [...document.querySelectorAll('ol.bars a, ul.ribbon li a:not(.src)')].map(a => a.getAttribute('href')),
          missingTargets: inPage.filter(id => !document.getElementById(id)),
          facts: document.querySelectorAll('dl.facts > div').length,
          cards: document.querySelectorAll('nav.other ul.cards li').length,
          ink: poster ? [cs(poster.querySelector('h1')).color, cs(poster.querySelector('.meta')).color, cs(poster.querySelector('.tag')).color] : [],
          cream: poster ? cs(poster).backgroundColor : null,
        };
      });
      check(r.docW <= r.winW, `${tag}: page scrolls sideways (${r.docW} > ${r.winW})`);
      check(!!r.poster && r.poster.r <= r.winW + 0.5 && r.poster.l >= -0.5, `${tag}: the poster does not fit the screen`);
      check(r.h1In && r.h1 && r.h1.r <= r.winW + 0.5, `${tag}: the h1 is not on the poster`);
      check(r.btns.length >= 1 && r.btns.every(b => b.r <= r.winW + 0.5 && b.h >= 44), `${tag}: a poster button is off screen or under 44px tall`);
      for (const c of r.ink) check(ratio(c, r.cream) >= 4.5, `${tag}: poster text ${c} on ${r.cream} is ${ratio(c, r.cream).toFixed(2)}:1, under AA`);
      if (pg.past) check(r.cdHidden !== false, `${tag}: a finished edition shows a countdown`);
      else if (pg.days) check(r.cdHidden === false && r.cdText === `${pg.days} days to go`, `${tag}: countdown reads "${r.cdText}" (hidden=${r.cdHidden}), want "${pg.days} days to go"`);
      check(!!r.rib === pg.ribbon, `${tag}: year ribbon present=${!!r.rib}, want ${pg.ribbon}`);
      if (r.rib) {
        if (w < 720) check(r.rib.cols.includes('column') && r.rib.box.r <= r.winW + 0.5, `${tag}: the ribbon is not a swipe row inside the screen`);
        else check(r.rib.cols.includes('row') && r.rib.sw <= r.rib.cw + 1, `${tag}: the ribbon does not wrap on a computer`);
      }
      if (pg.gap) {
        const g = r.gaps.find(x => x.text.includes(String(pg.gap)));
        check(!!g && /Canceled/.test(g.text) && /^https:\/\//.test(g.src), `${tag}: ${pg.gap} is not a stamped Canceled tile with its source`);
      }
      check((r.regs > 0) === !!pg.regulars, `${tag}: ${r.regs} regulars, want ${pg.regulars ? 'some' : 'none'}`);
      check((r.bars > 0) === !!pg.numbers, `${tag}: ${r.bars} bars, want ${pg.numbers ? 'some' : 'none'}`);
      for (const href of r.regLinks) check(/^\/artists\/[^/]+\/$/.test(href) && existsSync(join(process.cwd(), decodeURIComponent(href), 'index.html')), `${tag}: regular links ${href}, which has no page`);
      // A year opens its own crawlable page (/past/<edition>/, #700) that is on
      // disk, an upcoming edition's /f/ page, or Past Festivals in the app.
      for (const href of r.barLinks) check(/^\/\?tab=past&edition=[\w-]+$|^\/f\/[\w-]+\/$/.test(href)
        || (/^\/past\/[\w-]+\/$/.test(href) && existsSync(join(process.cwd(), href, 'index.html'))), `${tag}: a year links ${href}`);
      check(r.missingTargets.length === 0, `${tag}: in-page links land nowhere: ${r.missingTargets.join(', ')}`);
      check(r.facts >= 3, `${tag}: only ${r.facts} facts`);
      check(r.cards >= 4, `${tag}: only ${r.cards} festivals to explore`);
      if (SHOTS) {
        const name = `festival-${pg.id}-${w}`;
        try { await page.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true }); } catch {}
        if (process.env.WIDE_SHOTS_LOG) {
          // The top of the page and the years, small enough for the job log.
          try { await page.screenshot({ path: join(SHOTS, `${name}-top.jpg`), type: 'jpeg', quality: 50 }); } catch {}
          try { await page.locator('section[aria-labelledby="past-h"]').screenshot({ path: join(SHOTS, `${name}-years.jpg`), type: 'jpeg', quality: 50 }); } catch {}
        }
      }
      await ctx.close();
    }
  }
  await browser.close();
} finally {
  server.kill();
}
if (failed) { console.log(`✗ festival poster: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`✓ festival poster: ${checks} checks (no sideways scroll, poster and buttons fit, AA on cream, countdown, year ribbon swipes on a phone and wraps on a computer, canceled years stamped with a source, regulars and years link to real pages; 320, 390, 1280)`);
