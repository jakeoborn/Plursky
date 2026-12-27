#!/usr/bin/env node
// Lineup list for humans, in the running app.
//   Header: a downward scroll past a small threshold folds the WHOLE filter
//   header (title, days, weekend, show row, search, count) into one compact
//   bar that names the selection; an upward scroll or a tap on the bar brings
//   it back; the list's scroll position never jumps; tiny scrolls do nothing;
//   folded controls are inert; reduced motion drops the animation; GRID
//   behaves the same on its own scroller.
//   Rows (the one-line row Jake approved from the #236 mock): start time only
//   (no end time), the artist name the loudest text and NEVER truncated (one
//   line where it fits, stepping down to fit, wrapping only as a last resort —
//   lane ruling 2026-09-26 supersedes #236's ellipsis), the stage
//   under it, nothing else (no genre, no "—", no weekend, no Don't miss / In
//   your music / crew); rows ≤ 60px; meta text meets WCAG AA; save buttons are
//   44px and vertically centred. Dots carry the stage's hue from the timeline
//   above, in every view; Clash and Live are a prefix word.
//   "Save top picks" lives in the header, never between rows. The folded bar
//   keeps Saved/Now when a stage is picked.
// The clock is pinned to a live ACL Weekend 1 evening. No network.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const reservePort = () => new Promise((resolve, reject) => { const s = createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const a = s.address(); s.close(e => e ? reject(e) : resolve(a.port)); }); });
const problems = []; let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) problems.push(msg); };

const PORT = await reservePort();
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const open = async ({ fid = 'acl-2026', at = '2026-10-03T01:30:00Z', view = 'list', width = 393, height = 844, reduced = false, saved = null, scheme = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block', reducedMotion: reduced ? 'reduce' : 'no-preference', ...(scheme ? { colorScheme: scheme } : {}) });
    await wireVendor(ctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
    await ctx.clock.install({ time: new Date(at) });
    await ctx.addInitScript(({ fid, view, saved, scheme }) => {
      localStorage.setItem('onboarded', 'v1'); localStorage.setItem('active_festival_id', fid); localStorage.setItem('active_festival_explicit', '1');
      localStorage.setItem('plursky_lineup_view', view); localStorage.setItem('cloud_nudge_seen', '1');
      if (saved) localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(saved));
      if (scheme) localStorage.setItem('plursky.appearance', scheme);
    }, { fid, view, saved, scheme });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${fid}&tab=lineup`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid && document.querySelector('[data-lineup-filters]') && document.querySelector('[data-lineup-scroll]'), fid, { timeout: 60000 });
    await page.clock.runFor(2500);
    return { ctx, page };
  };
  const state = (page) => page.evaluate(() => {
    const f = document.querySelector('[data-lineup-filters]'), c = document.querySelector('[data-lineup-compact]');
    const sc = document.querySelector('[data-grid-scroll]') && localStorage.getItem('plursky_lineup_view') === 'grid' ? document.querySelector('[data-grid-scroll]') : document.querySelector('[data-lineup-scroll]');
    return {
      collapsed: f?.dataset.collapsed === '1', filtersH: f ? f.getBoundingClientRect().height : -1, compactH: c ? c.getBoundingClientRect().height : -1,
      filtersInert: f?.hasAttribute('inert'), compactInert: c?.hasAttribute('inert'),
      summary: c?.querySelector('[data-lineup-expand]')?.textContent.trim(),
      summaryRowH: c?.querySelector('[data-lineup-expand]') ? c.querySelector('[data-lineup-expand]').parentElement.getBoundingClientRect().height : -1,
      miniH: c?.querySelector('[data-lineup-mini]') ? c.querySelector('[data-lineup-mini]').getBoundingClientRect().height : 0, scrollTop: sc ? sc.scrollTop : -1,
      transition: f ? getComputedStyle(f).transitionDuration : null,
    };
  });
  // On the running night the list opens folded at the current hour (Jake,
  // 2026-10-06); blocks that drive header controls unfold it first, as a tap
  // on the bar does.
  const unfold = async (page) => {
    if ((await state(page)).collapsed) { await page.click('[data-lineup-expand]'); await page.clock.runFor(500); await page.waitForTimeout(300); }
  };
  // A thumb: small wheel steps with the clock moving between them.
  const drag = async (page, dy, steps = 6, sel = '[data-lineup-scroll]') => {
    const box = await page.locator(sel).first().boundingBox();
    // On the list itself: the open header lies over the top of its box.
    const under = await page.evaluate(() => { const f = document.querySelector('[data-lineup-filters]'); return f && f.dataset.collapsed !== '1' ? f.getBoundingClientRect().bottom : 0; });
    await page.mouse.move(box.x + box.width / 2, Math.max(box.y + Math.min(box.height / 2, 300), under + 60));
    const tops = [];
    for (let i = 0; i < steps; i++) {
      await page.mouse.wheel(0, dy / steps);
      await page.clock.runFor(40);
      tops.push(await page.evaluate(s => document.querySelector(s).scrollTop, sel));
    }
    await page.clock.runFor(400); await page.waitForTimeout(350);
    tops.push(await page.evaluate(s => document.querySelector(s).scrollTop, sel));
    return tops;
  };

  // ── Header, LIST (a day that is not running: opens at the top) ───────────
  try {
    const { ctx, page } = await open({ at: '2026-09-30T18:00:00Z' });
    let s = await state(page);
    check(!s.collapsed && s.filtersH > 200, `list opens with the full header (collapsed=${s.collapsed}, ${s.filtersH}px)`);
    // The end-of-night tail is the running night's alone.
    check(await page.evaluate(() => !document.querySelector('[data-open-tail]')), 'a day that is not running carries the end-of-night tail');
    check(s.compactH < 1 && s.compactInert, `the compact bar is hidden and inert while the header is open (${s.compactH}px, inert=${s.compactInert})`);
    // The header lies over the list, so however the list got there (a jump, a
    // long fling) being past it means the bar, and the list is not moved.
    await page.evaluate(() => { document.querySelector('[data-lineup-scroll]').scrollTop = 900; });
    await page.clock.runFor(400); await page.waitForTimeout(300);
    s = await state(page);
    check(s.collapsed && Math.abs(s.scrollTop - 900) <= 1, `a jump down the list leaves the header half gone, or moves the list (collapsed=${s.collapsed}, scrollTop ${s.scrollTop})`);
    await page.evaluate(() => { document.querySelector('[data-lineup-scroll]').scrollTop = 0; });
    await page.clock.runFor(400); await page.waitForTimeout(300);
    // A tiny scroll must not fold it.
    await drag(page, 30, 3);
    s = await state(page);
    check(!s.collapsed && s.scrollTop > 0, 'a 30px scroll folds the header (no threshold)');
    // A real downward drag folds everything into one bar.
    const t0 = (await state(page)).scrollTop;
    // What the eye follows is a row on the screen, not scrollTop: it moves by
    // exactly the swipe. (Folding in the same column used to add the header's
    // height to it: 340px for a 216px drag, 2026-12-27.)
    const rowY = () => page.evaluate(() => document.querySelectorAll('[data-lineup-scroll] [data-set-name]')[12].getBoundingClientRect().top);
    const row0 = await rowY();
    const tops = await drag(page, 700, 8);
    const rowMoved = row0 - await rowY(), scrolled = tops[tops.length - 1] - t0;
    check(scrolled > 200 && Math.abs(rowMoved - scrolled) <= 2, `folding the header moved a row ${rowMoved}px for a ${scrolled}px scroll`);
    const maxTop = await page.evaluate(() => { const e = document.querySelector('[data-lineup-scroll]'); return e.scrollHeight - e.clientHeight; });
    s = await state(page);
    check(s.collapsed, 'a downward scroll past the threshold does not fold the header');
    check(s.filtersH < 1, `folded header still takes ${s.filtersH}px`);
    // The summary row is ~44–52px; L1 adds the mini strip (chips + stages)
    // under it, and the bar is exactly the two, never more.
    check(s.summaryRowH >= 44 && s.summaryRowH <= 56, `compact bar's summary row is ${s.summaryRowH}px, spec says ~44–52px`);
    check(s.miniH > 0 && s.miniH <= 52 && Math.abs(s.compactH - (s.summaryRowH + s.miniH)) <= 2, `compact bar is ${s.compactH}px for a ${s.summaryRowH}px summary row and a ${s.miniH}px mini strip`);
    check(s.filtersInert && !s.compactInert, `folded controls are not inert (filters inert=${s.filtersInert}, bar inert=${s.compactInert})`);
    check(s.summary === 'Fri 2 · Weekend 1 · All stages', `compact bar reads "${s.summary}", expected "Fri 2 · Weekend 1 · All stages"`);
    // No jump: the list's own scroll position only ever moved the way the thumb did.
    const back = tops.findIndex((t, i) => i > 0 && t < tops[i - 1] - 2);
    check(back === -1, `list scroll position jumped backwards while folding: ${tops.join(',')}`);
    // And it moved by exactly what the thumb scrolled: a fold that shifts the
    // list, even when later scrolling hides it, shows up as a shortfall.
    const moved = tops[tops.length - 1] - t0;
    check(Math.abs(moved - 700) <= 4 || tops[tops.length - 1] >= maxTop - 1, `list moved ${moved}px for a 700px scroll while folding (${t0} → ${tops.join(',')})`);
    const settled = s.scrollTop; await page.clock.runFor(600); await page.waitForTimeout(300);
    check(Math.abs((await state(page)).scrollTop - settled) <= 1, 'list scroll position drifted after the header folded');
    // Tap the bar: back, same list position.
    const before = (await state(page)).scrollTop;
    await page.click('[data-lineup-expand]'); await page.clock.runFor(500); await page.waitForTimeout(350);
    s = await state(page);
    check(!s.collapsed && s.filtersH > 200, 'a tap on the compact bar does not bring the header back');
    check(Math.abs(s.scrollTop - before) <= 1, `list scroll position jumped on expand: ${before} → ${s.scrollTop}`);
    // Fold again, then an upward scroll brings it back.
    await drag(page, 500, 6);
    check((await state(page)).collapsed, 'header did not fold again on a second downward scroll');
    await drag(page, -120, 4);
    check(!(await state(page)).collapsed, 'an upward scroll does not bring the header back');
    // Search from the bar focuses the search input.
    await drag(page, 500, 6);
    await page.click('[data-lineup-search-open]'); await page.clock.runFor(400); await page.waitForTimeout(350);
    const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label'));
    check(focused === 'Search the lineup', `the bar's search button does not focus search (focused: ${focused})`);
    await ctx.close();
    const slow = await open({ at: '2026-09-30T18:00:00Z' });
    await drag(slow.page, 700, 6);
    // Search makes the open header taller, and the app scrolls to keep the rows
    // still. On a slow phone that scroll lands late (here: the clock is 600 ms
    // on by then). It is not a swipe, so it must not fold the header.
    await slow.page.evaluate(() => { const now = performance.now.bind(performance); document.querySelector('[data-lineup-search-open]').click(); performance.now = () => now() + 600; });
    await slow.page.waitForTimeout(400);
    check(!(await state(slow.page)).collapsed, 'opening search folds the header again when its own scroll lands late');
    // A card that arrives above the rows after the page settled moves nothing.
    await slow.page.clock.runFor(500);
    const rowTop = () => slow.page.evaluate(() => { const r = document.querySelector('[data-lineup-scroll]').getBoundingClientRect(); return [...document.querySelectorAll('[data-set-name]')].map(e => e.getBoundingClientRect().top - r.top).find(y => y > 0 && y < r.height); });
    const rowWas = await rowTop();
    await slow.page.evaluate(() => { const d = document.createElement('div'); d.style.height = '180px'; document.querySelector('[data-lineup-top]').append(d); });
    await slow.page.waitForTimeout(400);
    const rowNow = await rowTop();
    check(Math.abs(rowNow - rowWas) <= 1, `a late card above the list moved the rows ${Math.round(rowNow - rowWas)}px`);
    await slow.ctx.close();
  } catch (err) { check(false, `Header, LIST block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }

  // ── Reduced motion ───────────────────────────────────────────────────────
  try {
    const { ctx, page } = await open({ reduced: true });
    const s = await state(page);
    // index.html's global reduced-motion rule forces 0.01ms on everything;
    // anything under a millisecond is "no animation".
    check(parseFloat(s.transition) < 0.001, `reduced motion still animates the header (${s.transition})`);
    // The running night opens folded at the hour with motion off too: the
    // instant fold shifts the list, and that shift must not read as the user
    // scrolling up and reopen the header.
    await page.clock.runFor(600); await page.waitForTimeout(300);
    const rs = await state(page);
    check(rs.collapsed && rs.scrollTop > 56, `reduced motion: the running night does not stay folded at the hour (collapsed=${rs.collapsed}, scrollTop ${rs.scrollTop})`);
    await ctx.close();
  } catch (err) { check(false, `Reduced motion block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }

  // ── GRID: same behaviour on its own scroller ─────────────────────────────
  try {
    const { ctx, page } = await open({ view: 'grid' });
    await page.waitForFunction(() => !!document.querySelector('[data-grid-scroll]'), null, { timeout: 20000 });
    await page.waitForTimeout(500); // CSS transitions run on real time, not the pinned clock
    let s = await state(page);
    check(s.collapsed && s.compactH >= 44, `grid does not open with the compact bar (collapsed=${s.collapsed}, bar ${s.compactH}px)`);
    await page.click('[data-lineup-expand]'); await page.clock.runFor(500); await page.waitForTimeout(350);
    check(!(await state(page)).collapsed, 'grid: a tap on the bar does not open the header');
    // The grid opens scrolled to NOW, near the end of its range; start at the
    // top so a downward drag has room, like a user reading from the first set.
    await page.evaluate(() => { document.querySelector('[data-grid-scroll]').scrollTop = 0; });
    await page.clock.runFor(300); await page.waitForTimeout(300);
    await drag(page, 700, 8, '[data-grid-scroll]');
    check((await state(page)).collapsed, 'grid: a downward scroll on the grid does not fold the header');
    await drag(page, -150, 4, '[data-grid-scroll]');
    check(!(await state(page)).collapsed, 'grid: an upward scroll does not bring the header back');
    await ctx.close();
  } catch (err) { check(false, `GRID block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }

  // Opened cold in GRID on a running night, the current hour is just under the
  // stage names, not a header's height further down.
  try {
    const { ctx, page } = await open({ fid: 'edc-lv-2026', at: '2026-05-17T07:50:00Z', view: 'grid' });
    await page.waitForFunction(() => !!document.querySelector('[data-grid-scroll]'), null, { timeout: 20000 });
    await page.waitForTimeout(500);
    const y = await page.evaluate(() => { const g = document.querySelector('[data-grid-scroll]'); return Math.round(g.querySelector('[data-grid-lead]').offsetHeight + (toNightMin(NOW.time) - GRID_START_MIN) * GRID_PX_PER_MIN - g.scrollTop); });
    check(y >= 30 && y <= 120, `grid opens with the current hour ${y}px down, expected just under the stage names`);
    // Open the header over the grid, wait, tap Now: the hour is not left under it.
    await page.click('[data-lineup-expand]'); await page.clock.runFor(2500); await page.waitForTimeout(350);
    await page.click('[data-lineup-filters] [data-lineup-now]'); await page.clock.runFor(1500); await page.waitForTimeout(900);
    const gap = await page.evaluate(() => { const g = document.querySelector('[data-grid-scroll]'), f = document.querySelector('[data-lineup-filters]'); const hour = g.getBoundingClientRect().top + g.querySelector('[data-grid-lead]').offsetHeight + (toNightMin(NOW.time) - GRID_START_MIN) * GRID_PX_PER_MIN - g.scrollTop; return Math.round(hour - (f.dataset.collapsed === '1' ? 0 : f.getBoundingClientRect().bottom)); });
    check(gap > 0 && (await state(page)).collapsed, `grid: Now leaves the hour under the open header (${gap}px below it)`);
    await ctx.close();
  } catch (err) { check(false, `GRID opening hour threw: ${err.message}`); }

  // ── L1: the folded bar keeps the way around ─────────────────────────────
  // Folded (GRID opens folded), the bar still carries List/Grid, My plan and
  // Live and a mini strip with one pill per stage; a pill brings that stage's
  // column into view in GRID and narrows the list in LIST; the strip scrolls
  // inside itself, never the page. 393 and 320.
  for (const width of [393, 320]) {
    try {
      const { ctx, page } = await open({ view: 'grid', width });
      await page.waitForFunction(() => !!document.querySelector('[data-grid-scroll]'), null, { timeout: 20000 });
      await page.waitForTimeout(500);
      const mini = () => page.evaluate(() => {
        const m = document.querySelector('[data-lineup-compact] [data-lineup-mini]');
        const r = m && m.getBoundingClientRect();
        return { shown: !!r && r.height > 0 && r.bottom <= (document.querySelector('[data-lineup-compact]').getBoundingClientRect().bottom + 0.5),
          views: m ? m.querySelectorAll('[data-mini-view]').length : 0, shows: m ? [...m.querySelectorAll('[data-mini-show]')].map(b => b.dataset.miniShow).join(',') : '',
          pills: m ? m.querySelectorAll('[data-mini-stage]').length : 0, sideways: document.documentElement.scrollWidth > innerWidth,
          pillH: m ? Math.min(...[...m.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)) : 0 };
      });
      const s0 = await state(page), m0 = await mini();
      check(s0.collapsed && m0.shown, `L1 ${width}: folded grid has no mini strip under the bar`);
      check(m0.views === 2 && m0.shows === 'saved,now', `L1 ${width}: folded bar chips are views=${m0.views} shows="${m0.shows}" (want List/Grid, My plan, Live)`);
      check(m0.pills >= 2, `L1 ${width}: folded bar has ${m0.pills} stage pill(s)`);
      check(!m0.sideways, `L1 ${width}: the page scrolls sideways with the mini strip`);
      check(m0.pillH >= 32, `L1 ${width}: a mini strip control is ${m0.pillH}px tall`);
      const left0 = await page.evaluate(() => document.querySelector('[data-grid-scroll]').scrollLeft);
      await page.locator('[data-lineup-mini] [data-mini-stage]').last().click();
      await page.clock.runFor(800); await page.waitForTimeout(500);
      const left1 = await page.evaluate(() => document.querySelector('[data-grid-scroll]').scrollLeft);
      check(left1 > left0 + 40, `L1 ${width}: the last stage pill did not bring its column into view (scrollLeft ${left0} → ${left1})`);
      check((await state(page)).collapsed, `L1 ${width}: a stage pill unfolded the header`);
      await page.locator('[data-lineup-mini] [data-mini-view="list"]').click();
      await page.clock.runFor(800); await page.waitForTimeout(500);
      check(await page.evaluate(() => localStorage.getItem('plursky_lineup_view')) === 'list', `L1 ${width}: the folded List chip did not switch the view`);
      if ((await state(page)).collapsed) {
        const id = await page.locator('[data-lineup-mini] [data-mini-stage]').first().getAttribute('data-mini-stage');
        await page.locator('[data-lineup-mini] [data-mini-stage]').first().click();
        await page.clock.runFor(600); await page.waitForTimeout(300);
        const pill = page.locator(`[data-lineup-mini] [data-mini-stage="${id}"]`);
        const name = (await pill.getAttribute('aria-label')).split(',')[0];
        check(await pill.getAttribute('aria-pressed') === 'true', `L1 ${width}: a folded stage pill does not narrow the list`);
        const sum = (await state(page)).summary || '';
        check(sum.includes(name), `L1 ${width}: after the ${name} pill the bar reads "${sum}" (want the stage named)`);
      }
      await ctx.close();
    } catch (err) { check(false, `L1 ${width} block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  }

  // ── Rows ─────────────────────────────────────────────────────────────────
  for (const width of [320, 393]) {
    const { ctx, page } = await open({ width });
    const r = await page.evaluate(() => {
      const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
      const lumRGB = ([r, g, b]) => { const [R, G, B] = [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * R + 0.7152 * G + 0.0722 * B; };
      const bgOf = (el) => { for (let e = el; e; e = e.parentElement) { const b = getComputedStyle(e).backgroundColor; if (b && !/rgba\(0, 0, 0, 0\)|transparent/.test(b)) return b; } return getComputedStyle(document.body).backgroundColor; };
      // A translucent text colour is what it composites to over its ground.
      const ratio = (fg, bg) => {
        const B = rgba(bg), F = rgba(fg);
        const mixed = [0, 1, 2].map(i => F[i] * F[3] + B[i] * (1 - F[3]));
        const [x, y] = [lumRGB(mixed), lumRGB(B)].sort((p, q) => q - p);
        return (x + 0.05) / (y + 0.05);
      };
      const rows = [...document.querySelectorAll('[data-lineup-scroll] [data-set-name]')].map(n => n.closest('[data-animate]'));
      const data = (window.ARTISTS || []).filter(a => a.day === 1);
      return {
        rows: rows.length,
        placeholderInData: data.filter(a => /^[-–—]$/.test(String(a.genre || '').trim())).length,
        weekendScopedInData: data.filter(a => a.weekend === 'W1' || a.weekend === 'W2').length,
        metas: rows.map(r => r.querySelector('[data-set-meta]').textContent),
        rowText: rows.map(r => r.innerText),
        contrast: rows.slice(0, 6).map(r => { const m = r.querySelector('[data-set-meta]'); return ratio(getComputedStyle(m).color, bgOf(m)); }),
        nameVsTime: rows.slice(0, 6).map(r => {
          const ne = r.querySelector('[data-set-name]'), n = getComputedStyle(ne), t = getComputedStyle(r.querySelector('[data-set-time]'));
          return { name: parseFloat(n.fontSize), nameW: +n.fontWeight, time: parseFloat(t.fontSize), nameH: ne.getBoundingClientRect().height, nameLH: parseFloat(n.lineHeight), nowrap: n.whiteSpace === 'nowrap', full: ne.scrollWidth <= ne.clientWidth + 1, ellipsis: n.textOverflow === 'ellipsis' };
        }),
        saves: rows.slice(0, 8).map(r => {
          const b = r.querySelector('button[aria-pressed]').getBoundingClientRect(), rb = r.getBoundingClientRect();
          return { w: b.width, h: b.height, off: Math.abs((b.top + b.height / 2) - (rb.top + rb.height / 2)), rowH: rb.height };
        }),
        dots: rows.filter(r => !/^Live/.test(r.querySelector('[data-set-meta]').textContent.trim())).slice(0, 12).map(r => getComputedStyle(r.querySelector('[data-set-meta] span')).backgroundColor),
        clocks: rows.map(r => (r.innerText.match(/\b\d{1,2}:\d{2}\b/g) || []).length),
        rowHs: rows.map(r => Math.round(r.getBoundingClientRect().height)),
        // rows whose name wrapped (the only rows allowed past the one-line cap)
        wrappedRowHs: rows.filter(r => { const ne = r.querySelector('[data-set-name]'); return ne.getBoundingClientRect().height > parseFloat(getComputedStyle(ne).lineHeight) + 1; }).map(r => Math.round(r.getBoundingClientRect().height)),
        oneLineRowHs: rows.filter(r => { const ne = r.querySelector('[data-set-name]'); return ne.getBoundingClientRect().height <= parseFloat(getComputedStyle(ne).lineHeight) + 1; }).map(r => Math.round(r.getBoundingClientRect().height)),
        saveDay: [...document.querySelectorAll('[data-save-day]')].map(b => ({ inHeader: !!b.closest('[data-lineup-filters]'), text: b.textContent.trim() })),
        savedToday: (() => { try { return JSON.parse(localStorage.getItem('acl-2026_saved_v1') || '[]').length; } catch { return -1; } })(),
      };
    });
    const at = `[${width}px ACL W1 Fri]`;
    check(r.rows > 10, `${at} only ${r.rows} rows rendered`);
    check(r.placeholderInData > 0, `${at} control: the data has no "—" genre placeholders, so the rule is untested`);
    check(r.weekendScopedInData > 0, `${at} control: no weekend-scoped sets in the data, so the label rule is untested`);
    for (const m of r.metas) check(!/(^|·)\s*[-–—]\s*(·|$)|·\s*·|^\s*·|·\s*$/.test(m.trim()) && !/—/.test(m), `${at} meta line carries a placeholder or dangling separator: "${m}"`);
    check(!r.rowText.some(t => /\bWeekend [12]\b/.test(t)), `${at} a row repeats "Weekend N" while one weekend is selected`);
    for (const c of r.contrast) check(c >= 4.5, `${at} meta text contrast ${c.toFixed(2)} is under WCAG AA 4.5`);
    for (const x of r.nameVsTime) check(x.name > x.time && x.nameW >= 700, `${at} artist name (${x.name}px/${x.nameW}) is not the loudest text (time ${x.time}px)`);
    // Lane ruling 2026-09-26 supersedes #236's "one ellipsised line": an
    // artist name is NEVER truncated. It stays one line wherever it fits,
    // steps down (never below the time's size) to fit, and only a name that
    // still cannot fit wraps to a second line.
    check(r.nameVsTime.every(x => !x.ellipsis && x.full), `${at} an artist name is truncated: ${JSON.stringify(r.nameVsTime)}`);
    check(r.nameVsTime.every(x => x.nameH <= x.nameLH + 1 || x.name <= x.time + 1), `${at} a name wrapped before stepping down to fit on one line: ${JSON.stringify(r.nameVsTime)}`);
    check(r.clocks.every(c => c === 1), `${at} a row prints more than its start time (clock counts ${[...new Set(r.clocks)].join(',')})`);
    check(!r.rowText.some(t => /Don't miss|In your music|\bcrew\b/i.test(t)), `${at} a row carries a flag line (Don't miss / In your music / crew)`);
    check(Math.max(...r.oneLineRowHs) <= 60, `${at} a one-line row is ${Math.max(...r.oneLineRowHs)}px tall; the one-line row is ≤ 60px`);
    check(!r.wrappedRowHs.length || Math.max(...r.wrappedRowHs) <= 84, `${at} a two-line row is ${Math.max(...r.wrappedRowHs)}px tall (≤ 84px)`);
    check(r.savedToday === 0 && r.saveDay.length === 1 && r.saveDay[0].inHeader && /^Save top picks · \d+$/.test(r.saveDay[0].text), `${at} "Save top picks" is not a single header action while nothing is saved: ${JSON.stringify(r.saveDay)}`);
    for (const s of r.saves) {
      check(Math.round(s.w) >= 44 && Math.round(s.h) >= 44, `${at} save button ${s.w}x${s.h} is under 44px`);
      check(s.off <= 2, `${at} save button is ${s.off.toFixed(1)}px off the row's vertical centre`);
      check(s.rowH >= 44, `${at} row height ${s.rowH} under the 44px tap floor`);
    }
    // The dot is the stage's hue, as the timeline above draws it (Jacob,
    // 2026-12-27, on the grey dots: "this looks bad").
    check(r.dots.length > 5 && new Set(r.dots).size >= 2, `${at} main-list dots do not carry the stage hues (${[...new Set(r.dots)].join(' ')})`);
    await ctx.close();
  }

  // ── Saved and Now: stage-colour dots, Clash prefix, P2 folded summary ────
  try {
    // Save four Friday W1 sets on different stages, two of them overlapping.
    const first = await open();
    const picked = await first.page.evaluate(() => {
      const fri = (window.ARTISTS || []).filter(a => a.day === 1 && a.weekend !== 'W2' && a.start != null);
      const toMin = t => { const [h, m] = String(t).split(':').map(Number); return (h < 6 ? h + 24 : h) * 60 + m; };
      const byStage = new Map(); for (const a of fri) if (!byStage.has(a.stage)) byStage.set(a.stage, a);
      let pair = null;
      for (const a of fri) { for (const b of fri) { if (a.stage !== b.stage && toMin(a.start) < toMin(b.end) && toMin(b.start) < toMin(a.end)) { pair = [a, b]; break; } } if (pair) break; }
      const ids = [...new Set([...(pair || []).map(a => a.id), ...[...byStage.values()].slice(0, 4).map(a => a.id)])];
      return { ids, pair: !!pair };
    });
    await first.ctx.close();
    const { ctx, page } = await open({ saved: picked.ids });
    await unfold(page);
    check(picked.pair && picked.ids.length >= 3, `control: could not pick overlapping sets on different stages (${JSON.stringify(picked)})`);
    const dotsFor = () => page.evaluate(() => {
      const norm = c => { const d = document.createElement('i'); d.style.background = c; document.body.appendChild(d); const v = getComputedStyle(d).backgroundColor; d.remove(); return v; };
      return [...document.querySelectorAll('[data-lineup-scroll] [data-set-name]')].map(n => {
        const row = n.closest('[data-animate]'), meta = row.querySelector('[data-set-meta]');
        const text = meta.textContent.trim(), stageName = text.replace(/^(Live · |Clash · )+/, '');
        const st = (window.STAGES || []).find(s => s.name === stageName);
        return { text, dot: getComputedStyle(meta.querySelector('span')).backgroundColor, want: st ? norm(window.stageLaneHue(st.id)?.stroke) : null };
      });
    });
    await page.locator('[data-lineup-show=saved]').click(); await page.clock.runFor(500); await page.waitForTimeout(300);
    const saved = await dotsFor();
    check(saved.length >= 3, `control: Saved shows ${saved.length} rows`);
    check(saved.every(d => d.want && d.dot === d.want), `Saved: a dot is not its stage's timeline hue: ${JSON.stringify(saved)}`);
    check(new Set(saved.map(d => d.dot)).size >= 2, 'Saved: dots do not vary by stage');
    check(saved.filter(d => /^Clash · /.test(d.text)).length >= 2, `Saved: overlapping sets carry no "Clash ·" prefix: ${JSON.stringify(saved.map(d => d.text))}`);
    await page.locator('[data-lineup-show=now]').click(); await page.clock.runFor(500); await page.waitForTimeout(300);
    const now = await dotsFor();
    check(now.length >= 2, `control: Now shows ${now.length} live rows at the pinned clock`);
    check(now.every(d => d.want && d.dot === d.want), `Now: a dot is not its stage's timeline hue: ${JSON.stringify(now)}`);
    // P2: pick a stage in the Filters sheet, keep Saved; the folded bar names both.
    await page.locator('[data-lineup-show=saved]').click(); await page.clock.runFor(300);
    await page.locator('button[aria-label^="Filters"]').click(); await page.clock.runFor(500); await page.waitForTimeout(300);
    const stage = await page.evaluate(() => (window.STAGES || [])[0]);
    await page.locator('[role=dialog] button[aria-pressed]', { hasText: stage.short || stage.name }).first().click();
    await page.getByRole('button', { name: /^Show \d+ sets?$/ }).click(); await page.clock.runFor(500); await page.waitForTimeout(300);
    const s = await state(page);
    check(s.summary === `Fri 2 · Weekend 1 · ${stage.name} · My plan`, `P2: folded bar reads "${s.summary}", expected "Fri 2 · Weekend 1 · ${stage.name} · My plan"`);
    await ctx.close();
  } catch (err) { check(false, `Saved/Now block threw: ${String(err.message || err).split("\n").slice(0, 6).join(' | ')}`); }

  // ── The board's Lineup (design fidelity, 2026-10-04) ──────────────────────
  // Header = title + search + Filters; the stage overview names every stage
  // that plays the day in full, on one axis, without panning (ruling
  // 2026-09-15); the mode row (List, Grid, My plan, Live) sits on one line
  // down to 320; no standing search field; plan actions only under My plan;
  // "Now on your plan" only while a saved set is actually live.
  for (const width of [393, 320]) {
    try {
      // EDC night 2 at 00:50 PDT: John Summit (k15) is live and saved.
      const { ctx, page } = await open({ fid: 'edc-lv-2026', at: '2026-05-17T07:50:00Z', width, saved: ['k15', 'k16', 'q17', 'bp8'] });
      // The running night opens at the current hour, folded, with the lifted
      // card first in view; the first set shown is still playing or starts
      // this hour, and nothing earlier in the night is above the fold.
      await page.clock.runFor(600); await page.waitForTimeout(300);
      const o = await page.evaluate(() => {
        const sc = document.querySelector('[data-lineup-scroll]'), r0 = sc.getBoundingClientRect();
        const card = document.querySelector('[data-now-on-plan-card]'), anchor = sc.querySelector('[data-open-anchor]');
        const toMin = t => { const [h, m] = String(t).split(':').map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };
        const hour = Math.floor(toMin(window.NOW.time) / 60) * 60;
        const rows = [...sc.querySelectorAll('[data-set-name]')].map(n => n.closest('[data-animate]')).filter(r => !r.closest('[data-now-on-plan-card]'));
        const visible = rows.filter(r => { const b = r.getBoundingClientRect(); return b.top >= r0.top - 1 && b.top < r0.bottom; });
        const byName = new Map(window.ARTISTS.filter(a => a.day === 2).map(a => [a.name, a]));
        const firstShown = visible.length ? byName.get(visible[0].querySelector('[data-set-name]').textContent) : null;
        return { scrollTop: sc.scrollTop, anchorDy: anchor ? Math.round(anchor.getBoundingClientRect().top - r0.top) : null,
          cardDy: card ? Math.round(card.getBoundingClientRect().top - r0.top) : null,
          first: firstShown ? { name: firstShown.name, start: firstShown.start, live: window.isSetLive(firstShown), atHour: toMin(firstShown.start) >= hour } : null };
      });
      const so = await state(page);
      check(so.collapsed && so.compactH >= 44, `${width}: the running night does not open folded (collapsed=${so.collapsed}, bar ${so.compactH}px)`);
      check(o.scrollTop > 56 && o.anchorDy !== null && Math.abs(o.anchorDy) <= 2, `${width}: the list does not open at the current hour (scrollTop ${o.scrollTop}, anchor at ${o.anchorDy}px)`);
      check(o.cardDy !== null && o.cardDy >= -2 && o.cardDy <= 16, `${width}: "Now on your plan" is not first in view on open (${o.cardDy}px)`);
      check(o.first && (o.first.live || o.first.atHour), `${width}: the first set in view is neither playing nor this hour: ${JSON.stringify(o.first)}`);
      await unfold(page);
      const r = await page.evaluate(() => {
        const ov = document.querySelector('[data-lineup-overview]');
        const day = window.ARTISTS.filter(a => a.day === 2);
        const want = window.STAGES.filter(s => day.some(a => a.stage === s.id)).map(s => s.name);
        const names = ov ? [...ov.querySelectorAll('[data-overview-stage]')].map(b => ({ t: b.textContent.trim(), clip: b.scrollWidth > b.clientWidth + 1 })) : [];
        const chips = [...document.querySelectorAll('[data-lineup-filters] .duo-chip:not([data-lineup-now])')].map(c => Math.round(c.getBoundingClientRect().top));
        const pinned = [...document.querySelectorAll('[data-now-on-plan]')].map(n => n.dataset.nowOnPlan);
        const actions = document.querySelector('[data-lineup-actions]')?.textContent || '';
        return {
          ov: !!ov, want, names, ovPans: ov ? ov.scrollWidth > ov.clientWidth + 1 : null,
          chipRows: new Set(chips).size, nChips: chips.length,
          searchField: !!document.querySelector('input[aria-label="Search the lineup"]'),
          pinned, liveSaved: window.NOW.liveIds.filter(id => ['k15', 'k16', 'q17', 'bp8'].includes(id)),
          actions,
        };
      });
      check(r.ov, `${width}: no stage overview on a timed festival`);
      check(JSON.stringify(r.names.map(n => n.t)) === JSON.stringify(r.want), `${width}: overview stages ${JSON.stringify(r.names.map(n => n.t))} ≠ every stage of the day ${JSON.stringify(r.want)}`);
      check(r.names.length >= 9 && r.names.every(n => !n.clip), `${width}: an overview stage name is cut: ${JSON.stringify(r.names.filter(n => n.clip))}`);
      check(r.ovPans === false, `${width}: the overview pans sideways`);
      check(r.nChips === 4 && r.chipRows === 1, `${width}: mode row is ${r.nChips} chips on ${r.chipRows} lines (want 4 on 1)`);
      check(!r.searchField, `${width}: a standing search field is back in the header`);
      check(r.liveSaved.length >= 1 && JSON.stringify(r.pinned) === JSON.stringify(r.liveSaved), `${width}: "Now on your plan" holds ${JSON.stringify(r.pinned)}, live saved sets are ${JSON.stringify(r.liveSaved)}`);
      check(/My night/.test(r.actions) && !/Calendar|Share|Surprise me|Updates/.test(r.actions), `${width}: the All header should carry My night and nothing else of the plan: "${r.actions}"`);
      // Search opens on its icon and carries Surprise me.
      await page.locator('[data-lineup-search-toggle]').click(); await page.clock.runFor(400); await page.waitForTimeout(200);
      const s2 = await page.evaluate(() => ({ field: !!document.querySelector('input[aria-label="Search the lineup"]'), surprise: [...document.querySelectorAll('[data-lineup-search] button')].some(b => b.textContent.trim() === 'Surprise me') }));
      check(s2.field && s2.surprise, `${width}: search icon did not open the field with Surprise me: ${JSON.stringify(s2)}`);
      // My plan carries the plan actions.
      await page.locator('[data-lineup-show=saved]').click(); await page.clock.runFor(400); await page.waitForTimeout(200);
      const a2 = await page.evaluate(() => document.querySelector('[data-lineup-actions]')?.textContent || '');
      check(/My night/.test(a2) && /Calendar/.test(a2) && /Updates/.test(a2), `${width}: My plan lacks its actions: "${a2}"`);
      await ctx.close();
    } catch (err) { check(false, `${width} board block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  }
  // Late in the running night (ACL Fri 2 at 20:30 CDT) the sets after the
  // hour are shorter than the screen; the list still opens with the hour at
  // the top (it opened 407px down when scrollTop maxed out), Dark and Light,
  // 393 and 320, and the tail that makes room is no taller than it needs.
  for (const scheme of ['dark', 'light']) for (const width of [393, 320]) {
    try {
      const { ctx, page } = await open({ at: '2026-10-03T01:30:00Z', width, height: 852, scheme });
      await page.clock.runFor(600); await page.waitForTimeout(300);
      const o = await page.evaluate(() => {
        const sc = document.querySelector('[data-lineup-scroll]'), r0 = sc.getBoundingClientRect(), a = sc.querySelector('[data-open-anchor]');
        const toMin = t => { const [h, m] = String(t).split(':').map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };
        const hour = Math.floor(toMin(window.NOW.time) / 60) * 60;
        const byName = new Map(window.ARTISTS.filter(x => x.day === window.NOW.night).map(x => [x.name, x]));
        const first = [...sc.querySelectorAll('[data-set-name]')].find(n => n.getBoundingClientRect().top >= r0.top - 1);
        const f = first ? byName.get(first.textContent) : null;
        return { night: window.NOW.night, time: window.NOW.time, theme: document.documentElement.dataset.mode || null, scrollTop: Math.round(sc.scrollTop),
          anchorDy: a ? Math.round(a.getBoundingClientRect().top - r0.top) : null,
          first: f ? { name: f.name, start: f.start, ok: window.isSetLive(f) || toMin(f.start) >= hour } : null };
      });
      const tag = `ACL late ${scheme} ${width}`;
      check(o.night === 1 && o.time === '20:30', `${tag} control: clock reads night ${o.night} at ${o.time}`);
      check(o.theme === scheme, `${tag} control: page theme is ${o.theme}`);
      check(o.scrollTop > 56 && o.anchorDy !== null && Math.abs(o.anchorDy) <= 2, `${tag}: the hour opens ${o.anchorDy}px below the top of the list (scrollTop ${o.scrollTop})`);
      check(o.first && o.first.ok, `${tag}: the first set in view is neither playing nor this hour: ${JSON.stringify(o.first)}`);
      check((await state(page)).collapsed, `${tag}: the running night does not open folded`);
      await ctx.close();
    } catch (err) { check(false, `ACL late ${scheme} ${width} block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  }
  try {
    // Motion off, so the fold has settled: the tail adds exactly the room the
    // hour needs, no blank screen past it.
    const { ctx, page } = await open({ at: '2026-10-03T01:30:00Z', height: 852, reduced: true });
    await page.clock.runFor(1500); await page.waitForTimeout(400);
    const t = await page.evaluate(() => { const sc = document.querySelector('[data-lineup-scroll]'), a = sc.querySelector('[data-open-anchor]'), tl = sc.querySelector('[data-open-tail]');
      return { tail: tl ? tl.offsetHeight : null, spare: Math.round(sc.scrollHeight - sc.clientHeight - (a.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop)) }; });
    check(t.tail > 0 && Math.abs(t.spare) <= 2, `ACL late: the end-of-night tail is ${t.tail}px and leaves ${t.spare}px of scroll past the hour (want 0)`);
    await ctx.close();
  } catch (err) { check(false, `ACL late tail block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  // The tail is for the open only. Switching to My plan or Live on the
  // running night gives a new, shorter list; the tail must not stay at its
  // open size there (it left ~221px of blank list after the last set). The
  // open itself is unchanged: back on All, leaving the night and returning
  // opens at the hour again.
  for (const show of ['saved', 'now']) {
    try {
      const pre = await open({ at: '2026-10-03T01:30:00Z' });
      const ids = await pre.page.evaluate(() => (window.ARTISTS || []).filter(a => a.day === 1 && a.weekend !== 'W2' && a.start != null).map(a => a.id));
      await pre.ctx.close();
      const { ctx, page } = await open({ at: '2026-10-03T01:30:00Z', height: 852, reduced: true, saved: ids.slice(0, 6).concat(ids.slice(-3)) });
      await page.clock.runFor(1500); await page.waitForTimeout(300);
      const end = () => page.evaluate(() => {
        const sc = document.querySelector('[data-lineup-scroll]'), r0 = sc.getBoundingClientRect(), tl = sc.querySelector('[data-open-tail]'), a = sc.querySelector('[data-open-anchor]');
        // Scroll room past the last row, beyond the list's bottom padding (a
        // list shorter than the screen has none to give).
        const names = [...sc.querySelectorAll('[data-set-name]')], kids = [...sc.children].filter(c => c !== tl && c.getBoundingClientRect().height > 0 && !c.hasAttribute('aria-hidden'));
        const lastBottom = kids.length ? Math.max(...kids.map(c => c.getBoundingClientRect().bottom - r0.top + sc.scrollTop)) : null;
        return { tail: tl ? tl.offsetHeight : 0, rows: names.length, blank: lastBottom === null ? null : Math.round(sc.scrollHeight - Math.max(sc.clientHeight, lastBottom + parseFloat(getComputedStyle(sc).paddingBottom))),
          anchorDy: a ? Math.round(a.getBoundingClientRect().top - r0.top) : null };
      });
      const before = await end();
      check(before.tail > 0, `control (${show}): the late open carries a tail (${before.tail}px)`);
      await page.click('[data-lineup-expand]'); await page.clock.runFor(400);
      await page.click(`[data-lineup-show=${show}]`); await page.clock.runFor(600); await page.waitForTimeout(200);
      const after = await end();
      check(after.rows > 0 && after.rows < before.rows, `control (${show}): the filter narrows the list (${before.rows} → ${after.rows} rows)`);
      check(after.tail <= 1 && after.blank !== null && after.blank <= 2, `${show}: the open tail stays ${after.tail}px after the filter change, ${after.blank}px of blank scroll past the last set`);
      // Back to All, then away from the night and back: it opens at the hour.
      await page.click(`[data-lineup-show=${show}]`); await page.clock.runFor(400);
      await page.locator('[data-lineup-filters] [role=tab]').nth(1).click(); await page.clock.runFor(600);
      await page.locator('[data-lineup-filters] [role=tab]').nth(0).click(); await page.clock.runFor(1500); await page.waitForTimeout(300);
      const back = await end();
      check(back.anchorDy !== null && Math.abs(back.anchorDy) <= 2 && back.tail > 0, `${show}: after the filter, reopening the night puts the hour ${back.anchorDy}px from the top (tail ${back.tail}px)`);
      await ctx.close();
    } catch (err) { check(false, `ACL late ${show} filter block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  }

  // Nothing saved is live (empty plan): no lifted card, never a placeholder.
  try {
    const { ctx, page } = await open({ fid: 'edc-lv-2026', at: '2026-05-17T07:50:00Z', reduced: true });
    const n = await page.evaluate(() => document.querySelectorAll('[data-now-on-plan-card]').length);
    check(n === 0, `empty plan shows ${n} "Now on your plan" cards`);
    // With nothing lifted, the hour itself is the top of the list, and it
    // stays there while the page settles (fold, fonts, rows), until input.
    await page.clock.runFor(1500); await page.waitForTimeout(600);
    const e = await page.evaluate(() => { const sc = document.querySelector('[data-lineup-scroll]'), a = sc.querySelector('[data-open-anchor]'); return a ? Math.round(a.getBoundingClientRect().top - sc.getBoundingClientRect().top) : null; });
    check(e !== null && Math.abs(e) <= 2, `empty plan: the hour is ${e}px from the top of the list after the page settles`);
    // A name above the hour that refits late (fonts on a slow phone) keeps it there.
    await page.evaluate(() => { const a = document.querySelector('[data-open-anchor]'); let r = a.previousElementSibling; while (r && r.offsetHeight < 20) r = r.previousElementSibling; r.style.paddingBottom = '36px'; });
    await page.waitForTimeout(400);
    const late = await page.evaluate(() => Math.round(document.querySelector('[data-open-anchor]').getBoundingClientRect().top - document.querySelector('[data-lineup-scroll]').getBoundingClientRect().top));
    check(Math.abs(late) <= 2, `empty plan: a row above the hour that grew late moved it ${late}px`);
    await ctx.close();
  } catch (err) { check(false, `empty-plan block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }

  // ── A single-weekend festival: summary has no weekend, rows unchanged ────
  try {
    const { ctx, page } = await open({ fid: 'edc-lv-2026', at: '2026-05-16T05:30:00Z' });
    await drag(page, 700, 8);
    const s = await state(page);
    check(s.collapsed && s.summary === 'Fri 15 · All stages', `EDC compact bar reads "${s.summary}", expected "Fri 15 · All stages"`);
    // EDC has acts isLegendary() flags (b2b names, kinetic sunrise); ACL has
    // none, so the "no flag line" rule is only non-vacuous here.
    const edc = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-lineup-scroll] [data-set-name]')].map(n => n.closest('[data-animate]'));
      const shown = new Set(rows.map(r => r.querySelector('[data-set-name]').textContent));
      return { legendaryShown: (window.ARTISTS || []).filter(a => a.day === 1 && shown.has(a.name) && typeof isLegendary === 'function' && isLegendary(a)).length,
        flagged: rows.filter(r => /Don't miss|In your music|\bcrew\b/i.test(r.innerText)).length };
    });
    check(edc.legendaryShown > 0, `EDC control: no legendary act on screen (${edc.legendaryShown}), so the flag rule is untested`);
    check(edc.flagged === 0, `EDC: ${edc.flagged} rows carry a flag line (Don't miss / In your music / crew)`);
    await ctx.close();
  } catch (err) { check(false, `A single-weekend festival block threw: ${String(err.stack || err).split("\n").filter((l,i)=>i<1||/readability|waiting|intercept/.test(l)).slice(0,5).join(" | ")}`); }
  await browser.close();
} finally { server.kill(); }

if (problems.length) {
  console.log(`  ✗ lineup readability: ${problems.length} of ${checks} checks failed`);
  for (const p of problems) console.log('    ✗ ' + p);
  process.exit(1);
}
console.log(`  ✓ lineup readability: ${checks} checks — header folds and returns without a jump, rows read`);
