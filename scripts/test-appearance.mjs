#!/usr/bin/env node
// Appearance: one system, two modes, in the running app.
//   Rules (window.PlurskyAppearance in index.html):
//     · no pick + no iPhone signal → Dark (the default)
//     · no pick → follows the iPhone, live
//     · a pick in Me (Dark / Light) wins, survives a reload and ignores the iPhone
//     · System hands control back to the iPhone
//   Every screen, in BOTH modes:
//     · contrast: every visible text node meets WCAG AA against what is really
//       behind it (4.5:1, or 3:1 at ≥24px or ≥18.66px bold). Behind text on a
//       photo, artwork or gradient the background is measured in PIXELS (the
//       mean colour under the text box, text hidden).
//     · names in full: no truncated artist name, a 3+ chain as "First +N",
//       and every stage by its full name, never its code
//     · text on a photo or artwork keeps one colour in both modes (--media-ink)
//     · no mode leak: a screen toggled into a mode is pixel-identical (within
//       antialiasing) to the same screen loaded fresh in that mode, so nothing
//       stays behind in the other mode's colours.
// The clock is pinned to EDC Las Vegas night 2 (a live night) with a saved
// plan that includes a clash. No network.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';
import { tokenPairFailures, stageFillFailures } from './lib/token-pairs.mjs';

const reservePort = () => new Promise((resolve, reject) => { const s = createServer(); s.once('error', reject); s.listen(0, '127.0.0.1', () => { const a = s.address(); s.close(e => e ? reject(e) : resolve(a.port)); }); });
const problems = []; let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) problems.push(msg); };
const ONLY = process.argv.slice(2);   // optional: screen keys to run

const FID = 'edc-lv-2026', AT = '2026-05-17T07:50:00Z';
// key, url query, extra localStorage, a selector that proves the screen mounted,
// a font, what the mounted screen must show (its h1 / selected tab / artist),
// and an in-app navigation to make after boot.
// A screen is labelled by what it SHOWS: tab=recap and tab=landing are not
// deep-link tabs, so both silently rendered Today and every check ran on Today
// under those names (#275's QA). Recap is reached through the app's own
// navigation; General Home is a bare URL (no f=, no tab), as a visitor gets it.
// A weekend with sets caught and one photo, for the POPULATED recap: the empty
// one shows no hero totals, so a hero card whose labels were written in theme
// ink (dark on its always-dark ground in Light) passed here and reached QA.
// The photo is drawn in the page (a night shot: dark sky, bright lights), so
// nothing private is committed.
const RECAP_DATA = {
  plursky_attended_v1: JSON.stringify({ 1: ['n4', 'k1', 'k6'] }),
  plursky_moments_v1: JSON.stringify({ 1: [{ kind: 'photo', festivalId: FID, createdAt: 1, id: 'appearance-m1', night: 1, photoId: 'appearance-hero', _fingerprint: 'appearance-m1', artistId: 'n4', takenAt: '2026-05-16T05:30:00.000Z' }] }),
};
const RECAP_PLAIN = { plursky_attended_v1: RECAP_DATA.plursky_attended_v1 };
const ARTIST_LFM = { lfm_charlotte_de_witte_v2: JSON.stringify({ fetchedAt: Date.parse(AT), data: {
  listeners: 412345, playcount: 9876543, tags: ['techno', 'belgian', 'electronic'], bio: '', similar: [], topTrackNames: [], url: null } }) };
const SCREENS = [
  ['home',     'tab=home',            {},                                   '#root > *', null, { h1: 'EDC Las Vegas', tab: 'Home' }],
  ['lineup',   'tab=lineup',          { plursky_lineup_view: 'list' },      '[data-lineup-scroll]', null, { h1: 'Lineup', tab: 'Lineup' }],
  // The list again in a wider face than this Mac's, as CI's runner has: it
  // puts names on the fit borderline, where a re-measure during the mode
  // switch's re-render landed a pixel the other way and shifted every row.
  // Today in the wide face too: CI's runner fitted a clash card's name at
  // 11px on a Dark load and 14px on a Light one (an inline `font:` shorthand
  // with a var() could not be resized, and the fit's attempts stuck), and a
  // mode switch kept whichever it had.
  ['home-wide', 'tab=home',           {},                                   '#root > *', 'Verdana', { h1: 'EDC Las Vegas', tab: 'Home' }],
  ['lineup-wide', 'tab=lineup',       { plursky_lineup_view: 'list' },      '[data-lineup-scroll]', 'Verdana', { h1: 'Lineup', tab: 'Lineup' }],
  ['grid',     'tab=lineup',          { plursky_lineup_view: 'grid' },      '[data-grid-scroll]', null, { h1: 'Lineup', tab: 'Lineup' }],
  ['map',      'tab=map',             {},                                   '#root > *', null, { tab: 'Map' }],
  // Last.fm from the app's own cache (fixture values), so the accent stat
  // numbers and accent-outline genre chips (L4) are on screen in every run,
  // not only when the live API answers.
  ['artist',   'tab=lineup&artist=k9', ARTIST_LFM,                          '#root > *', null, { artist: 'k9' }],
  ['me',       'tab=me',              {},                                   '[data-appearance-row]', null, { h1: 'Me', tab: 'Me' }],
  ['memories', 'tab=memories',        {},                                   '#root > *', null, { h1: 'Memories' }],
  ['recap',    'tab=home',            {},                                   '#root > *', null, { h1: 'Recap' }, { tab: 'recap' }],
  ['recap-photo', 'tab=home',         RECAP_DATA,                           '#root > *', null, { h1: 'Recap', text: 'SETS CAUGHT', photo: true }, { tab: 'recap' }, 'appearance-hero'],
  ['recap-plain', 'tab=home',         RECAP_PLAIN,                          '#root > *', null, { h1: 'Recap', text: 'SETS CAUGHT' }, { tab: 'recap' }],
  ['past',     'tab=past',            {},                                   '#root > *', null, { h1: 'Past festivals' }],
  ['spotify',  'tab=spotify',         {},                                   '#root > *', null, { h1: 'Music' }],
  ['landing',  null,                  {},                                   '#root > *', null, { h1: 'Plursky', tab: 'Home' }],
  ['find',     'tab=find',            {},                                   '#root > *', null, { h1: 'Find a festival', tab: 'Home' }],
].filter(([k]) => !ONLY.length || ONLY.includes(k));

const PORT = await reservePort();
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
let browser;
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  // THE NETWORK, for the leak check. A screen's content can come from outside
  // (the artist screen asks Last.fm, YouTube, Ticketmaster, Mixcloud and
  // Supabase). Two live loads can get different answers, or the same answer
  // at different times, and then the fresh and toggled screens hold different
  // elements: CI and this Mac saw the artist screen at 335 elements in one
  // load and 381 in the other, three branches in one day, which is not a
  // colour leak. So the fresh load RECORDS every outside response (after the
  // real network answers or fails) and the toggled load REPLAYS exactly that
  // tape; anything not on the tape is refused in both. Local files are never
  // touched. The check itself is unchanged: same elements, same colours.
  const isLocal = (u) => new URL(u).hostname === '127.0.0.1';
  const wireNet = async (ctx, tape, how) => {
    tape.inFlight = 0;
    await ctx.route((u) => !isLocal(u.toString()), async (route) => {
      const req = route.request(), k = `${req.method()} ${req.url()} ${req.postData() || ''}`;
      if (how === 'replay') { const t = tape.get(k); return t ? route.fulfill(t) : route.abort(); }
      tape.inFlight++;
      try {
        const res = await route.fetch({ timeout: 15000 });
        const t = { status: res.status(), headers: res.headers(), body: await res.body() };
        tape.set(k, t); await route.fulfill(t);
      } catch { tape.set(k, null); await route.abort().catch(() => {}); }
      finally { tape.inFlight--; }
    });
  };
  const open = async ({ scheme = 'dark', pick = null, query = 'tab=home', extra = {}, ready = '#root > *', noSignal = false, width = 393, fid = FID, font = null, go = null, photo = null, tape = null, net = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 852 }, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: scheme });
    if (tape) await wireNet(ctx, tape, net);
    await wireVendor(ctx);   // React, ReactDOM, supabase-js from scripts/vendor/, never the live CDN
    await ctx.clock.install({ time: new Date(AT) });
    await ctx.addInitScript(({ FID, pick, extra }) => {
      if (sessionStorage.getItem('__seeded')) return;   // seed once: a reload must see what the app stored
      sessionStorage.setItem('__seeded', '1');
      localStorage.setItem('onboarded', 'v1'); localStorage.setItem('active_festival_id', FID); localStorage.setItem('active_festival_explicit', '1'); localStorage.setItem('plursky_use_realmap', '0');
      localStorage.setItem('cloud_nudge_seen', '1');
      localStorage.setItem('plursky_display_name', '');   // quick-name ask already skipped: Me opens unobstructed
      // A real plan: John Summit live, Subtronics and Mathame clashing next, a b2b.
      localStorage.setItem(`${FID}_saved_v1`, JSON.stringify(['k15', 'k16', 'q17', 'bp8']));
      localStorage.setItem('plursky_pid', 'appearance-test');   // per-install randoms, pinned
      if (pick) localStorage.setItem('plursky.appearance', pick);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, v);
    }, { FID: fid, pick, extra });
    // No signal at all: a browser without prefers-color-scheme. Every real
    // engine reports light or dark, so the only faithful stand-in is none.
    // The Mac's own battery reaches the page through getBattery(): below 20%
    // the app dims and shows an amber pill, so a laptop running low failed
    // the leak check on whichever load happened to cross the line. Pinned
    // full, as CI's runner (no battery) renders it.
    await ctx.addInitScript(() => { if (navigator.getBattery) navigator.getBattery = () => Promise.resolve({ level: 1, charging: true, chargingTime: 0, dischargingTime: Infinity, addEventListener() {}, removeEventListener() {} }); });
    if (noSignal) await ctx.addInitScript(() => { window.matchMedia = undefined; });
    // A wider face than this Mac's, as CI's runner has: it puts list names on
    // the fit borderline, where a re-measure can land a pixel either way.
    if (font) await ctx.addInitScript((f) => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = `*{font-family:${f} !important}`; document.head.appendChild(st); }); }, font);
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${PORT}/index.html${query === null ? '' : `?f=${fid}&${query}`}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(([fid, sel]) => window.FESTIVAL_CONFIG?.id === fid && document.querySelector(sel), [fid, ready], { timeout: 60000 });
    await page.clock.runFor(2500);
    await page.waitForTimeout(300);
    if (photo) await page.evaluate(async (id) => {
      const k = document.createElement('canvas'); k.width = 600; k.height = 800; const g = k.getContext('2d');
      const sky = g.createLinearGradient(0, 0, 0, 800); sky.addColorStop(0, '#1a1040'); sky.addColorStop(0.6, '#3b1f6e'); sky.addColorStop(1, '#0c0a14'); g.fillStyle = sky; g.fillRect(0, 0, 600, 800);
      for (let i = 0; i < 9; i++) { const x = 40 + i * 64, r = g.createRadialGradient(x, 420, 0, x, 420, 70); r.addColorStop(0, i % 2 ? '#ffe9a8' : '#9fe8ff'); r.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = r; g.fillRect(x - 70, 350, 140, 140); }
      const blob = await new Promise(r => k.toBlob(r, 'image/jpeg', 0.9)); await window._putPhoto(id, blob);
    }, photo);
    if (go) { await page.evaluate((g) => window._pushNav(g), go); await page.clock.runFor(800); await page.waitForTimeout(200); }
    // Settle: offline fetches (tracklists, bios, counts) fail on their own
    // clocks, so a page can still be growing. Wait until the tallest scroller
    // stops changing height three times running (≤ 12 tries).
    let last = -1, same = 0;
    for (let i = 0; i < 12 && same < 3; i++) {
      const h = await page.evaluate(() => Math.max(...[...document.querySelectorAll('*')].map(e => e.scrollHeight)));
      same = h === last ? same + 1 : 0; last = h;
      await page.clock.runFor(500); await page.waitForTimeout(150);
    }
    // Recording: let every outside request answer or fail before anything is
    // read, so the tape holds what this load renders (≤ 20 s of real time).
    if (tape && net === 'record') {
      for (let i = 0; i < 80 && tape.inFlight > 0; i++) await page.waitForTimeout(250);
      await page.clock.runFor(1500); await page.waitForTimeout(300);
    }
    return { ctx, page, errors };
  };
  const modeOf = (page) => page.evaluate(() => document.documentElement.getAttribute('data-mode'));
  // What the mounted screen actually shows, checked against what it claims.
  const isScreen = (page, is) => page.evaluate((is) => {
    // A heading set as stacked poster words (Today's print) reads back with
    // line breaks and in caps; it is still the festival's name.
    const norm = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
    const h1 = [...document.querySelectorAll('h1')].filter(h => h.getClientRects().length)
      .map(h => norm(h.innerText || h.querySelector('[aria-label]')?.getAttribute('aria-label') || '')); // the landing heading is the logo
    const tab = (document.querySelector('[aria-current=page]')?.innerText || '').trim();
    const artist = is.artist ? (window.ARTISTS || []).find(a => a.id === is.artist)?.name : null;
    const photo = [...document.querySelectorAll('body *')].some(e => /url\("?blob:/.test(getComputedStyle(e).backgroundImage));
    const ok = (!is.h1 || h1.includes(norm(is.h1))) && (!is.tab || tab === is.tab) && (!is.artist || (!!artist && document.body.innerText.includes(artist)))
      && (!is.text || document.body.innerText.includes(is.text)) && (!is.photo || photo);
    return { ok, saw: `h1 ${JSON.stringify(h1)}, tab "${tab}"${is.text ? `, ${is.text} ${document.body.innerText.includes(is.text) ? 'shown' : 'missing'}` : ''}${is.photo ? `, photo ${photo ? 'painted' : 'missing'}` : ''}` };
  }, is);

  // Contrast audit of what is on screen right now.
  const audit = (page) => page.evaluate(() => {
    const parse = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
    const over = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
    const lum = (c) => [c.r, c.g, c.b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const W = innerWidth, H = innerHeight, out = [];
    let media = 0, measured = 0; const mediaInk = [], mediaBoxes = [];
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('svg,script,style,noscript,[aria-hidden="true"]')) continue;
      const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!own.length) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const rg = document.createRange(); rg.selectNodeContents(el);
      const r = [...rg.getClientRects()].find(q => q.width > 1 && q.height > 1 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W);
      if (!r) continue;
      // The middle of the part that is on screen: the middle of the whole box can
      // lie past the edge, and the point then lands beside the text.
      const x = (Math.max(0, r.left) + Math.min(W - 1, r.right)) / 2, y = (Math.max(0, r.top) + Math.min(H - 1, r.bottom)) / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;   // covered
      // Walk up collecting backgrounds and opacity. A background image
      // (photo or gradient) anywhere below the first opaque fill = on media.
      let op = 1, layers = [], onMedia = false;
      for (let a = el; a; a = a.parentElement) {
        const s = getComputedStyle(a);
        op *= parseFloat(s.opacity);
        if (s.backgroundImage && s.backgroundImage !== 'none') { onMedia = true; break; }
        if (a.tagName === 'IMG' || a.tagName === 'VIDEO' || a.tagName === 'CANVAS') { onMedia = true; break; }
        const bg = parse(s.backgroundColor);
        if (bg && bg.a > 0) { layers.push(bg); if (bg.a >= 0.999) break; }
      }
      // Something painted UNDER the text box that is not its ancestor (an
      // absolutely positioned photo behind a caption) also means media.
      // Look BELOW the text in the paint stack, stopping at the first opaque
      // fill: a photo or gradient there (not an ancestor) means media.
      if (!onMedia) {
        const stack = document.elementsFromPoint(x, y), i0 = stack.findIndex(u => u === el || el.contains(u));
        for (const u of stack.slice(Math.max(0, i0) + 1)) {
          if (el.contains(u)) continue;
          const us = getComputedStyle(u);
          // Ancestors were walked above, but an opaque one (a sticky bar) still
          // hides whatever scrolls under it.
          if (u.contains(el)) { const ab = parse(us.backgroundColor); if (ab && ab.a >= 0.999) break; continue; }
          if (['IMG', 'VIDEO', 'CANVAS'].includes(u.tagName) || us.backgroundImage !== 'none') { onMedia = true; break; }
          const ub = parse(us.backgroundColor); if (ub && ub.a >= 0.999) break;
        }
      }
      if (onMedia) {
        media++;
        const t = own.map(n => n.textContent).join(' ').trim().slice(0, 40);
        mediaInk.push([t, cs.color]);
        const px = parseFloat(cs.fontSize), wt = parseInt(cs.fontWeight) || 400;
        el.setAttribute('data-appearance-media', String(mediaBoxes.length));
        // Part of the label can sit under the tab bar on this screenful, and the
        // pixels read there are the bar's. `clear` = nothing covers its corners.
        const L = Math.max(0, r.left) + 1, R = Math.min(W, r.right) - 1, T = Math.max(0, r.top) + 1, B = Math.min(H, r.bottom) - 1;
        const clear = [[L, T], [R, T], [L, B], [R, B]].every(([cx, cy]) => { const u = document.elementFromPoint(cx, cy); return !!u && (u === el || el.contains(u) || u.contains(el)); });
        const id = el.__appearanceId ||= (window.__appearanceIds = (window.__appearanceIds || 0) + 1);
        mediaBoxes.push({ id, clear, t, color: cs.color, op, large: px >= 24 || (px >= 18.66 && wt >= 700), x: Math.max(0, r.left), y: Math.max(0, r.top), w: Math.min(W, r.right) - Math.max(0, r.left), h: Math.min(H, r.bottom) - Math.max(0, r.top) });
        continue;
      }
      // What is painted under the text, in real paint order (elementsFromPoint):
      // its ancestors AND anything else beneath it, from the first opaque fill
      // up. Today's Step 3 ticket paints its tilted plate as a sibling under
      // the row (the hit area stays unrotated), and the ancestor walk alone read
      // ink on ink there. The ancestor walk above still owns opacity and media.
      const under = [];
      { const own = parse(cs.backgroundColor); if (own && own.a > 0) under.push(own); }
      { const stack = document.elementsFromPoint(x, y), i0 = stack.findIndex(u => u === el || el.contains(u));
        for (const u of stack.slice(Math.max(0, i0) + 1)) { if (el.contains(u)) continue; const ub = parse(getComputedStyle(u).backgroundColor); if (ub && ub.a > 0) { under.push(ub); if (ub.a >= 0.999) break; } } }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      const root = parse(getComputedStyle(document.documentElement).backgroundColor); if (root && root.a > 0) bg = over(root, bg);
      const fills = under.length ? under : layers;
      for (let i = fills.length - 1; i >= 0; i--) bg = over(fills[i], bg);
      let fg = parse(cs.color); if (!fg) continue;
      fg = { ...fg, a: fg.a * op };
      if (fg.a < 0.02) continue;
      const fgc = over(fg, bg), cr = ratio(fgc, bg);
      const px = parseFloat(cs.fontSize), wt = parseInt(cs.fontWeight) || 400, large = px >= 24 || (px >= 18.66 && wt >= 700);
      measured++;
      if (cr < (large ? 3 : 4.5)) out.push({ t: own.map(n => n.textContent).join(' ').trim().replace(/\s+/g, ' ').slice(0, 40), cr: +cr.toFixed(2), fg: cs.color, bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`, px, sel: el.tagName.toLowerCase() + (el.getAttribute('data-testid') ? `[${el.getAttribute('data-testid')}]` : '') });
    }
    return { fails: out, media, measured, mediaInk, mediaBoxes };
  });

  // Names in full (lane ruling 2026-09-26), mode-independent, so run once:
  //   · an artist name is never truncated: no ellipsis, no line clamp that
  //     hides text, no "…" cut after the start of a real name
  //   · a chain of 3+ artists shows as "First +N", never in full
  //   · a stage is never shown by its code (KIN, QNT…)
  const names = (page) => page.evaluate(() => {
    const out = [], W = innerWidth, H = innerHeight;
    const artists = (window.ARTISTS || []).map(a => a.name).filter(Boolean);
    const lower = artists.map(n => n.toLowerCase());
    // A code that is also an ordinary UI word is not a stage reference:
    // BIO is Bionic Jungle's code AND the artist page's Bio tab.
    const WORDS = new Set(['BIO']);
    const fullNames = (window.STAGES || []).map(s => s.name).filter(Boolean).sort((a, b) => b.length - a.length);
    const codes = new Set((window.STAGES || []).map(s => s.code).filter(c => c && !WORDS.has(c) && !(window.STAGES || []).some(s => s.name === c)));
    const isName = (t) => { const l = t.toLowerCase(); return lower.some(n => l.includes(n)); };
    for (const el of document.querySelectorAll('body *')) {
      if (el.closest('script,style,noscript')) continue;
      const own = [...el.childNodes].filter(n => n.nodeType === 3 && n.textContent.trim());
      if (!own.length) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
      const t = el.textContent.trim().replace(/\s+/g, ' ');
      // A clip is the name against its container, wherever it sits: a grid
      // column scrolled off to the right clips its short blocks all the same.
      if (isName(t)) {
        const rg = document.createRange(); rg.selectNodeContents(el); const tb = rg.getBoundingClientRect();
        // Per axis, and only up to the nearest scroller on that axis: a name
        // scrolled out of a list is reachable, a name past a hidden edge is not.
        let x = true, y = true;
        for (let a = el.parentElement; a && a !== document.body && (x || y); a = a.parentElement) {
          const ac = getComputedStyle(a), ar = a.getBoundingClientRect();
          const cx = x && /hidden|clip/.test(ac.overflowX), cy = y && /hidden|clip/.test(ac.overflowY);
          const over = Math.max(cy ? Math.max(tb.bottom - ar.bottom, ar.top - tb.top) : 0, cx ? Math.max(tb.right - ar.right, ar.left - tb.left) : 0);
          if (/auto|scroll/.test(ac.overflowX)) x = false;
          if (/auto|scroll/.test(ac.overflowY)) y = false;
          if (over > 1.5) { out.push(`artist name clipped by its container (${Math.round(over)}px hidden): "${t.slice(0, 40)}"`); break; }
        }
      }
      if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
      const clamp = cs.webkitLineClamp && cs.webkitLineClamp !== 'none';
      if (isName(t) && ((cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) || (clamp && el.scrollHeight > el.clientHeight + 1)))
        out.push(`artist name truncated by ${clamp ? 'a line clamp' : 'an ellipsis'}: "${t.slice(0, 40)}"`);
      const cut = t.match(/([^·•|]{3,}?)…/);
      if (cut) { const pre = cut[1].trim().replace(/^[★•·\s]+/, '').toLowerCase(); if (pre.length >= 3 && lower.some(n => n.startsWith(pre) && n !== pre)) out.push(`artist name cut with "…": "${t.slice(0, 40)}"`); }
      if ((t.match(/\bb\d+b\b/gi) || []).length >= 2) out.push(`3+ artist chain shown in full (use the first artist + N): "${t.slice(0, 40)}"`);
      // A full stage name can contain its own code ("BMI Stage"): strip full
      // names first, so only a code standing in for a name is flagged.
      for (const n of own) for (const w of fullNames.reduce((x, f) => x.split(f).join(' '), n.textContent).split(/[^A-Za-z0-9]+/)) if (w && codes.has(w)) out.push(`stage shown as its code "${w}": "${t.slice(0, 40)}"`);
    }
    return out;
  });

  // A settled screenshot: async content (a fetched photo, a late count) can
  // land between two captures, which reads as a leak when it is only timing.
  // Retake until two consecutive captures agree (≤ 6 tries).
  // `animations: 'disabled'` stops CSS animations only; SVG <animate>
  // (the map's stage pulses) keeps running, so park every SVG at t=0 too.
  const still = (page) => page.evaluate(() => document.querySelectorAll('svg').forEach(s => { try { s.pauseAnimations(); s.setCurrentTime(0); } catch {} })).then(() => page.screenshot({ animations: 'disabled' }));
  const shot = async (page) => {
    let prev = await still(page);
    for (let i = 0; i < 6; i++) {
      await page.clock.runFor(400); await page.waitForTimeout(250);
      const cur = await still(page);
      if (cur.equals(prev)) return cur;
      prev = cur;
    }
    return prev;
  };
  // The main scroller: the largest vertically scrolling box. Marked so the
  // audit, the fresh shots and the toggled shots all step the SAME element.
  const markScroller = (page) => page.evaluate(() => {
    const sc = [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 40 && e.clientHeight > 200; }).sort((x, y) => y.clientWidth * y.clientHeight - x.clientWidth * x.clientHeight)[0];
    if (!sc) return 1; sc.setAttribute('data-appearance-scroller', ''); return Math.min(12, Math.ceil(sc.scrollHeight / (sc.clientHeight * 0.8)));
  });
  // One programmatic jump is one scroll event, and a header that folds on
  // scroll (Lineup's filters) ignores an event that lands while the list is
  // resizing. Whether the jump counted then depended on layout timing, and on
  // CI the toggled load folded where the fresh one had not: the whole list sat
  // ~300 px apart and read as a colour leak (#224, a7c1745, lineup-wide). So
  // after the jump, wait out the fold's 280 ms lock and nudge 6 px down: a
  // real downward move both loads see the same way.
  const scrollTo = async (page, i) => {
    await page.evaluate(i => { const sc = document.querySelector('[data-appearance-scroller]'); if (sc) sc.scrollTop = i * sc.clientHeight * 0.8; }, i);
    await page.clock.runFor(300); await page.waitForTimeout(80);
    if (i) { await page.evaluate(() => { const sc = document.querySelector('[data-appearance-scroller]'); if (sc) sc.scrollTop += 6; }); await page.clock.runFor(300); await page.waitForTimeout(80); }
  };
  // Header fold state, where a screen has one: compared between the loads so a
  // fold race fails by name instead of as a pixel diff.
  const foldOf = (page) => page.evaluate(() => document.querySelector('[data-lineup-filters]')?.dataset.collapsed ?? '-');
  // Text ON a photo, artwork or gradient: its background is pixels, not a
  // colour, so measure the pixels. Hide the text, screenshot, and take the
  // mean colour under each text box; the text must meet AA against it.
  const mediaContrast = async (page, boxes) => {
    if (!boxes.length) return [];
    await page.evaluate(() => { for (const e of document.querySelectorAll('[data-appearance-media]')) { e.dataset.appearanceColor = e.style.color; e.dataset.appearanceShadow = e.style.textShadow; e.style.setProperty('color', 'transparent', 'important'); e.style.setProperty('text-shadow', 'none', 'important'); } });
    const png = await page.screenshot({ animations: 'disabled' });
    await page.evaluate(() => { for (const e of document.querySelectorAll('[data-appearance-media]')) { e.style.removeProperty('color'); e.style.removeProperty('text-shadow'); if (e.dataset.appearanceColor) e.style.color = e.dataset.appearanceColor; if (e.dataset.appearanceShadow) e.style.textShadow = e.dataset.appearanceShadow; e.removeAttribute('data-appearance-media'); delete e.dataset.appearanceColor; delete e.dataset.appearanceShadow; } });
    return cmp.evaluate(async ([b64, boxes]) => {
      const i = await new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = 'data:image/png;base64,' + b64; });
      const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0);
      const sx = i.width / innerWidth;   // the page's viewport width is what the boxes are in
      const lum = (c) => c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce((s, v, j) => s + v * [0.2126, 0.7152, 0.0722][j], 0);
      const out = [];
      for (const b of boxes) {
        if (b.w < 2 || b.h < 2) continue;
        const d = g.getImageData(Math.round(b.x * sx), Math.round(b.y * sx), Math.max(1, Math.round(b.w * sx)), Math.max(1, Math.round(b.h * sx))).data;
        let R = 0, G = 0, B = 0, n = 0; for (let q = 0; q < d.length; q += 4) { R += d[q]; G += d[q + 1]; B += d[q + 2]; n++; }
        const bg = [R / n, G / n, B / n];
        const m = b.color.match(/rgba?\(([^)]+)\)/); if (!m) continue;
        const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number), a = (p.length > 3 ? p[3] : 1) * b.op;
        const fg = [0, 1, 2].map(j => p[j] * a + bg[j] * (1 - a));
        const [x, y] = [lum(fg), lum(bg)].sort((u, v) => v - u), cr = (x + 0.05) / (y + 0.05);
        if (cr < (b.large ? 3 : 4.5)) out.push({ id: b.id, clear: b.clear, t: b.t, cr: +cr.toFixed(2), fg: b.color, bg: `pixels rgb(${bg.map(Math.round).join(',')})`, px: b.large ? 'large' : 'small' });
      }
      return out;
    }, [png.toString('base64'), boxes]);
  };
  const cmp = await browser.newPage();
  await cmp.setViewportSize({ width: 393, height: 852 });
  const diffPx = (a, b) => cmp.evaluate(async ([a, b]) => {
    const im = (s) => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
    const px = (i) => { const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
    const [i1, i2] = [await im(a), await im(b)]; if (i1.width !== i2.width || i1.height !== i2.height) return { n: 1e9, nt: 1e9, box: 'size' };
    // Two counts. `n` is the scoped gate: every pixel that differs. `nt` is
    // the companion: a pixel counts only when NO pixel within 1 px in the
    // other image is close to it, both ways round (the CI runner once drew the
    // same "+" glyph a pixel apart in two loads with identical layout).
    const [d1, d2] = [px(i1), px(i2)], W = i1.width, H = i1.height;
    let n = 0, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, nt = 0;
    const near = (a, b, x, y) => { const p = (y * W + x) * 4; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const q = (Y * W + X) * 4; if (Math.max(Math.abs(a[p] - b[q]), Math.abs(a[p + 1] - b[q + 1]), Math.abs(a[p + 2] - b[q + 2])) <= 96) return true; } return false; };
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      if (Math.max(Math.abs(d1[p] - d2[p]), Math.abs(d1[p + 1] - d2[p + 1]), Math.abs(d1[p + 2] - d2[p + 2])) <= 96) continue;
      n++; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
      if (!(near(d1, d2, x, y) && near(d2, d1, x, y))) nt++;
    }
    return { n, nt, box: n ? `${x0},${y0}–${x1},${y1}` : '' };
  }, [a.toString('base64'), b.toString('base64')]);

  // Layout boxes of every element, for leak evidence: a failure can then say
  // WHICH element moved or changed under the differing box.
  const rects = (page) => page.evaluate(() => [...document.querySelectorAll('body *')].map(e => { const r = e.getBoundingClientRect(), c = getComputedStyle(e); return { e: e.tagName.toLowerCase() + (e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''), x: r.x, y: r.y, w: r.width, h: r.height, font: `${c.fontFamily} ${c.fontSize} ${c.letterSpacing}`, t: (e.childElementCount ? '' : e.textContent || '').slice(0, 24) }; }).filter(r => r.w && r.h));
  // Every element's computed colours, in document order: a toggled load must
  // match a fresh load exactly (a colour frozen at mount shows up here even
  // where it is a few pixels of text).
  const colours = (page) => page.evaluate(() => [...document.querySelectorAll('body *')].map(e => { const c = getComputedStyle(e); return `${e.tagName.toLowerCase()}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''} "${(e.childElementCount ? '' : e.textContent || '').trim().slice(0, 24)}" color:${c.color} bg:${c.backgroundColor} ${c.backgroundImage === 'none' ? '' : 'img:' + c.backgroundImage.slice(0, 120)} border:${c.borderTopColor} fill:${c.fill} stroke:${c.stroke}`; }));
  const totals = {};
  // Fitted names (useFitNames) are pinned from the fresh load onto the toggled
  // one before each capture. The fit compares glyph width to box width, and
  // those differ by a fraction of a pixel between two loads of the same page:
  // CI's evidence for the recurring lineup-wide failure was one borderline
  // name ("Above & Beyond (Sunrise Set)", 209px box) at 16px fresh and 17px
  // toggled, and a forced refit on both loads still split. Any fit threshold
  // has some name sitting on it, so the leak check takes the fresh fit as
  // given and compares colour. The fresh load keeps the app's own fit, and
  // names() still checks every name renders in full there.
  const readFits = (page, into) => page.evaluate(() => [...document.querySelectorAll('[data-fit-name]')].map(el => [el.textContent + '|' + el.clientWidth, el.style.fontSize, el.style.whiteSpace])).then(rows => { for (const [k, f, w] of rows) into.set(k, [f, w]); });
  const pinFits = (page, fits) => page.evaluate(fits => {
    const m = new Map(fits); let pinned = 0, moved = 0;
    for (const el of document.querySelectorAll('[data-fit-name]')) {
      const f = m.get(el.textContent + '|' + el.clientWidth); if (!f) continue;
      pinned++; if (el.style.fontSize !== f[0] || el.style.whiteSpace !== f[1]) moved++;
      el.style.fontSize = f[0]; el.style.whiteSpace = f[1];
    }
    return { pinned, moved };
  }, [...fits]);
  const fitStats = { recorded: 0, pinned: 0, moved: 0 };
  const nameFails = new Set();
  const onMediaInk = {};   // `${screen}/${mode}` → text → colour, for text on a photo
  for (const [key, query, extra, ready, font, is, go, photo] of SCREENS) {
    for (const mode of ['dark', 'light']) {
      const other = mode === 'dark' ? 'light' : 'dark';
      // fresh in this mode
      const tape = new Map();
      const A = await open({ scheme: 'dark', pick: mode, query, extra, ready, font, go, photo, tape, net: 'record' });
      check((await modeOf(A.page)) === mode, `[${key}] picked ${mode} but the page is ${await modeOf(A.page)}`);
      { const sc = await isScreen(A.page, is); check(sc.ok, `[${key}] ${mode}: the screen that mounted is not ${key} (${sc.saw})`); }
      // Audit the whole screen, not the first viewport: step the main
      // scroller, and keep a settled screenshot of every screenful for the
      // leak check below (a leak below the fold is still a leak).
      const a = { fails: [], media: 0, measured: 0 }, seen = new Set(), clearIds = new Set(), covered = [], fresh = [], freshRects = [], freshFold = [];
      const fits = new Map();
      onMediaInk[`${key}/${mode}`] = new Map();
      await shot(A.page);   // settle first: a skeleton still loading is not a leak
      const freshColours = await colours(A.page);
      const steps = await markScroller(A.page);
      for (let i = 0; i < steps; i++) {
        if (i) await scrollTo(A.page, i);
        fresh.push(await shot(A.page));
        freshFold[i] = await foldOf(A.page);
        await readFits(A.page, fits); fitStats.recorded = Math.max(fitStats.recorded, fits.size);
        if (process.env.APPEARANCE_EVIDENCE) freshRects[i] = await rects(A.page);
        const r = await audit(A.page);
        a.media += r.media; a.measured += r.measured;
        for (const [t, c] of r.mediaInk) onMediaInk[`${key}/${mode}`].set(t, c);
        for (const b of r.mediaBoxes) if (b.clear) clearIds.add(b.id);
        for (const f of await mediaContrast(A.page, r.mediaBoxes)) { if (!f.clear) { covered.push(f); continue; } const k = f.t + f.fg; if (!seen.has(k)) { seen.add(k); a.fails.push(f); } }
        if (mode === 'dark') for (const x of await names(A.page)) nameFails.add(`[${key}] ${x}`);
        for (const f of r.fails) { const k = f.t + f.fg; if (!seen.has(k)) { seen.add(k); a.fails.push(f); } }
      }
      // A label that failed while partly covered is let off only if the same
      // element was measured in the clear on another screenful.
      for (const f of covered) { const k = f.t + f.fg; if (!clearIds.has(f.id) && !seen.has(k)) { seen.add(k); a.fails.push(f); } }
      await A.page.evaluate(() => { const sc = document.querySelector('[data-appearance-scroller]'); if (sc) { sc.scrollTop = 0; sc.removeAttribute('data-appearance-scroller'); } });
      await A.page.clock.runFor(300); await A.page.waitForTimeout(80);
      totals[`${key}/${mode}`] = { measured: a.measured, media: a.media, fails: a.fails.length, steps };
      check(a.measured > 0, `[${key}/${mode}] measured no text at all (the screen did not render?)`);
      for (const f of a.fails) check(false, `[${key}/${mode}] contrast ${f.cr}:1 "${f.t}" (${f.fg} on ${f.bg}, ${f.px}px)`);
      check(!A.errors.length, `[${key}/${mode}] page errors: ${A.errors.join(' | ')}`);
      await A.ctx.close();
      // loaded in the other mode, then toggled into this one
      const B = await open({ scheme: 'dark', pick: other, query, extra, ready, font, go, photo, tape, net: 'replay' });
      await B.page.evaluate(m => window.PlurskyAppearance.set(m), mode);
      await B.page.clock.runFor(500); await B.page.waitForTimeout(250);
      await shot(B.page);
      const togColours = await colours(B.page);
      const off = togColours.map((t, j) => t === freshColours[j] ? null : `  fresh:   ${freshColours[j]}\n  toggled: ${t}`).filter(Boolean);
      check(togColours.length === freshColours.length && !off.length, `[${key}] toggled ${other}→${mode}: ${off.length} element(s) keep a colour a fresh ${mode} load does not have (${togColours.length} vs ${freshColours.length} elements)\n${off.slice(0, 3).join('\n')}`);
      const bSteps = await markScroller(B.page);
      check(bSteps === steps, `[${key}] toggled ${other}→${mode} has ${bSteps} screenfuls, fresh has ${steps}`);
      for (let i = 0; i < Math.min(steps, bSteps); i++) {
        if (i) await scrollTo(B.page, i);
        const fp = await pinFits(B.page, fits); fitStats.pinned += fp.pinned; fitStats.moved += fp.moved;
        const toggled = await shot(B.page);
        { const tf = await foldOf(B.page); check(tf === freshFold[i], `[${key}] toggled ${other}→${mode}: the header is ${tf === '1' ? 'folded' : 'open'} on screenful ${i + 1} where the fresh load has it ${freshFold[i] === '1' ? 'folded' : 'open'} (a scroll race, not a colour)`); }
        const { n, nt, box } = await diffPx(toggled, fresh[i]);
        if ((n >= 150 || nt >= 20) && process.env.APPEARANCE_EVIDENCE) {
          const dir = process.env.APPEARANCE_EVIDENCE, tag = `${key}-${other}-to-${mode}-${i + 1}`;
          mkdirSync(dir, { recursive: true });
          writeFileSync(`${dir}/${tag}-fresh.png`, fresh[i]); writeFileSync(`${dir}/${tag}-toggled.png`, toggled);
          const [bx0, by0, bx1, by1] = box.split(/[,–]/).map(Number), hit = r => r.x <= bx1 && r.x + r.w >= bx0 && r.y <= by1 && r.y + r.h >= by0;
          writeFileSync(`${dir}/${tag}-rects.json`, JSON.stringify({ box, fresh: (freshRects[i] || []).filter(hit), toggled: (await rects(B.page)).filter(hit) }, null, 1));
        }
        // The scoped gate: noise ceiling 150 px. Measured noise is 0 px on this
        // Mac once the map's SVG pulses are parked and its idle wander honours
        // Reduce Motion, and 22 px on the CI runner (glyph rasterisation); the
        // smallest planted real leak measured 674 px.
        check(n < 150, `[${key}] toggled ${other}→${mode} differs from a fresh ${mode} load at ${n} px in ${box} on screenful ${i + 1} (a colour did not follow the mode)`);
        // Companion: the same diff with 1 px of placement tolerance, held tight.
        check(nt < 20, `[${key}] toggled ${other}→${mode} differs from a fresh ${mode} load at ${nt} px beyond 1 px placement in ${box} on screenful ${i + 1} (a colour did not follow the mode)`);
      }
      await B.ctx.close();
    }
  }

  for (const x of nameFails) check(false, x);
  // Static: every fill/text token pair written in the JSX, in both modes,
  // including sheets and banners no screen above opens.
  {
    const jsx = readdirSync('.').filter(f => f.endsWith('.jsx'));
    const { pairs, fails } = tokenPairFailures(jsx);
    check(pairs > 300, `token pairs: only ${pairs} fill/text pairs found in ${jsx.length} .jsx files (the scan broke?)`);
    for (const f of fails) check(false, `token pair ${f}`);
    const st = stageFillFailures(jsx);
    // Scanner health is proven on a fixture, not inferred from how many stage
    // fills the app happens to have: the board keeps stage colours on the map,
    // so the live count fell (9 → 3) by design and a count floor would only
    // measure content. The fixture holds one AA-correct fill and one wrong one.
    const ctl = stageFillFailures(['scripts/fixtures/stage-fill-control.jsx']);
    check(ctl.fills === 2 && ctl.fails.length === 1 && /:5: /.test(ctl.fails[0] || ''),
      `stage fills: the scanner must find both fixture fills and flag only the wrong one (found ${ctl.fills}, flagged ${JSON.stringify(ctl.fails)})`);
    for (const f of st.fails) check(false, `stage fill ${f}`);
  }
  // Text on a photo or artwork sits on the picture, not on the mode's ground,
  // so its colour must not change with the mode (use --media-ink).
  for (const [key] of SCREENS) {
    const d = onMediaInk[`${key}/dark`], l = onMediaInk[`${key}/light`];
    if (!d || !l) continue;
    for (const [t, c] of d) if (l.has(t) && l.get(t) !== c) check(false, `[${key}] "${t}" sits on a photo but changes colour with the mode (${c} → ${l.get(t)}); use --media-ink`);
  }
  check(true, 'names audit ran');

  // The live bar only shows beside a stage (here through the app's own debug flag), so no screen above
  // has it. It is dark in both modes: in Light its act name was dark on dark.
  for (const pick of ['dark', 'light']) {
    const { ctx, page } = await open({ pick, extra: { 'plursky-debug-live': 'true' } });
    const bar = await page.waitForSelector('[data-live-bar]', { timeout: 15000 }).catch(() => null);
    check(!!bar, `live bar (${pick}): not shown beside a live stage`);
    if (bar) {
      const text = await bar.innerText();
      check(/LIVE ·/.test(text) && /CAPTURE/.test(text) && text.trim().split('\n').length >= 3, `live bar (${pick}): expected a stage, an act and CAPTURE, got ${JSON.stringify(text)}`);
      await page.clock.runFor(1000); await page.waitForTimeout(500);
      const a = await audit(page), inBar = (t) => t && text.replace(/\s+/g, ' ').includes(t.replace(/\s+/g, ' '));
      const low = [...a.fails, ...(await mediaContrast(page, a.mediaBoxes))].filter(f => inBar(f.t));
      check(!low.length, `live bar (${pick}): ${low.map(f => `"${f.t}" ${f.cr}:1`).join(', ')}`);
    }
    // On an iPhone the tab bar is taller by the home indicator's space.
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34 } });
    await page.waitForTimeout(200);
    const over = await page.evaluate(() => { const b = document.querySelector('[data-live-bar]')?.getBoundingClientRect(), t = document.querySelector('.ps-tabbar')?.getBoundingClientRect(); return b && t ? { by: Math.round(b.bottom - t.top), tab: Math.round(t.height) } : null; });
    check(over && over.tab >= 80 && over.by <= 0, `live bar (${pick}): with a home indicator it covers the tab bar (${JSON.stringify(over)})`);
    await ctx.close();
  }

  // ── Rules ─────────────────────────────────────────────────────────────────
  {
    const scen = async (scheme, pick, expect, why, noSignal = false) => { const o = await open({ scheme, pick, query: 'tab=me', ready: '[data-appearance-row]', noSignal }); check((await modeOf(o.page)) === expect, `rule: ${why}: expected ${expect}, got ${await modeOf(o.page)}`); return o; };
    (await scen('light', null, 'dark', 'no pick, no iPhone signal → Dark', true)).ctx.close();
    (await scen('dark', null, 'dark', 'no pick, iPhone Dark')).ctx.close();
    (await scen('light', null, 'light', 'no pick, iPhone Light')).ctx.close();
    (await scen('light', 'dark', 'dark', 'picked Dark on a light iPhone')).ctx.close();
    (await scen('dark', 'light', 'light', 'picked Light on a dark iPhone')).ctx.close();
    const { ctx, page } = await scen('dark', null, 'dark', 'fresh install on a dark iPhone');
    await page.click('[data-appearance-row] [data-appearance="light"]');
    check((await modeOf(page)) === 'light', 'rule: tapping Light in Me did not switch');
    check((await page.getAttribute('[data-appearance-row] [data-appearance="light"]', 'aria-checked')) === 'true', 'rule: the Me row does not show Light as picked');
    // The app consumes ?tab= from the URL, so a relaunch is a fresh open of the same address.
    await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}&tab=me`, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[data-appearance-row]', { timeout: 60000 });
    check((await modeOf(page)) === 'light', 'rule: the Light pick did not survive a reload');
    await page.emulateMedia({ colorScheme: 'light' }); await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(150);
    check((await modeOf(page)) === 'light', 'rule: an iPhone change overrode the pick');
    await page.click('[data-appearance-row] [data-appearance="system"]');
    check((await modeOf(page)) === 'dark', 'rule: System did not hand back to the iPhone (dark)');
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(150);
    check((await modeOf(page)) === 'light', 'rule: on System, the iPhone flipping to Light was not followed live');
    check(!(await page.evaluate(() => localStorage.getItem('theme_pref'))), 'rule: the retired theme_pref key was written');
    await ctx.close();
  }
  // Native sync: the iOS plugin gets the PICK, and "system" on System. Sending
  // the resolved mode on System pins the window, and with it the WebView's
  // prefers-color-scheme, so a live iPhone switch never reaches the page
  // (seen on the #275 Simulator: iOS Light, System picked, app stayed Dark).
  {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: 'dark' });
    await wireVendor(ctx);
    await ctx.clock.install({ time: new Date(AT) });
    await ctx.addInitScript(({ FID }) => {
      localStorage.setItem('onboarded', 'v1'); localStorage.setItem('active_festival_id', FID); localStorage.setItem('active_festival_explicit', '1'); localStorage.setItem('plursky_use_realmap', '0'); localStorage.setItem('cloud_nudge_seen', '1');
      localStorage.setItem('plursky_display_name', '');   // quick-name ask already skipped: Me opens unobstructed
      window.__nativeStyles = [];
      window.Capacitor = { isNativePlatform: () => false, Plugins: { Appearance: { setStyle: (o) => { window.__nativeStyles.push(o && o.style); return Promise.resolve(); } } } };
    }, { FID });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}&tab=me`, { waitUntil: 'domcontentloaded' }); await page.waitForSelector('[data-appearance-row]', { timeout: 60000 });
    const last = async () => page.evaluate(() => window.__nativeStyles[window.__nativeStyles.length - 1]);
    check((await last()) === 'system', `native sync: launch on System sent ${await last()}, not "system"`);
    await page.click('[data-appearance-row] [data-appearance="dark"]');
    check((await last()) === 'dark', `native sync: a Dark pick sent ${await last()}`);
    await page.click('[data-appearance-row] [data-appearance="light"]');
    check((await last()) === 'light', `native sync: a Light pick sent ${await last()}`);
    await page.click('[data-appearance-row] [data-appearance="system"]');
    check((await last()) === 'system', `native sync: back to System sent ${await last()}, not "system"`);
    await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(150);
    check((await last()) === 'system' && (await modeOf(page)) === 'light', `native sync: on System an iPhone flip to Light sent ${await last()} (page ${await modeOf(page)})`);
    check(!errs.length, `native sync: page errors ${errs.join(' | ')}`);
    await ctx.close();
  }
  // The smallest supported phone: every option of the Me selector is whole on screen.
  {
    const { ctx, page } = await open({ query: 'tab=me', ready: '[data-appearance-row]', width: 320 });
    const r = await page.evaluate(() => {
      const row = document.querySelector('[data-appearance-row]');
      return { over: row.scrollWidth - row.clientWidth, opts: [...row.querySelectorAll('[data-appearance]')].map(b => { const q = b.getBoundingClientRect(); return { v: b.dataset.appearance, l: q.left, r: q.right, w: b.scrollWidth - b.clientWidth }; }) };
    });
    check(r.over <= 0, `320px: the Appearance row overflows by ${r.over}px`);
    for (const o of r.opts) check(o.l >= 0 && o.r <= 320 && o.w <= 0, `320px: the ${o.v} option is not whole on screen (${Math.round(o.l)}–${Math.round(o.r)}px, text over by ${o.w}px)`);
    await ctx.close();
  }
  // The recap kicker prints the festival's year once ("YOUR EDC LV 2026 ·
  // 2026" was the bug: the short name already carries it) and clears the
  // Share button, with and without a hero photo, in both modes, at the
  // smallest phone and a common one.
  for (const [fx, extra, photo] of [['photo', RECAP_DATA, 'appearance-hero'], ['plain', RECAP_PLAIN, null]]) {
    for (const pick of ['dark', 'light']) for (const width of [320, 393]) {
      const { ctx, page } = await open({ pick, extra, photo, width, go: { tab: 'recap' } });
      const k = await page.evaluate(() => {
        const el = document.querySelector('[data-recap-kicker]'); if (!el) return null;
        const share = document.querySelector('[aria-label="Share recap"]');
        const rg = document.createRange(); rg.selectNodeContents(el); const t = rg.getBoundingClientRect();
        return { text: el.textContent.trim(), year: String(window.FESTIVAL_CONFIG?.year || ''), right: t.right, shareLeft: share ? share.getBoundingClientRect().left : null };
      });
      const tag = `recap kicker (${fx}, ${pick}, ${width}px)`;
      check(!!k, `${tag}: no [data-recap-kicker] rendered`);
      if (!k) { await ctx.close(); continue; }
      check(k.year && k.text.split(k.year).length - 1 === 1, `${tag}: the year ${k.year} shows ${k.text.split(k.year).length - 1} times in "${k.text}", not once`);
      check(k.shareLeft !== null && k.right <= k.shareLeft, `${tag}: "${k.text}" runs under the Share button (text ends ${Math.round(k.right)}px, Share starts ${Math.round(k.shareLeft)}px)`);
      await ctx.close();
    }
  }
  // The artist hero name fits its box at the smallest phone: every word on
  // one line and inside the hero, at 320 and at 280 (margin for the runner's
  // wider fonts), in a wide face too. "The Chainsmokers" (EDC k6) was clipped
  // to "Chainsmoker" at 320 with a fixed 52px. The name must be the fixture's,
  // or the check proves nothing.
  // Light runs once: its shade is a violet, not black, so the eyebrow
  // backing's contrast differs by mode.
  for (const [width, font, scheme] of [[320, null, 'dark'], [280, null, 'dark'], [320, 'Verdana', 'dark'], [320, null, 'light']]) {
    const { ctx, page } = await open({ query: 'tab=lineup&artist=k6', width, font, scheme, ready: '[data-artist-hero-name]' });
    await page.waitForTimeout(400);   // the settled fit pass runs 200ms after mount
    const h = await page.evaluate(() => {
      const el = document.querySelector('[data-artist-hero-name]'); if (!el) return null;
      const box = el.getBoundingClientRect(), bad = [];
      const n = el.firstChild, re = /\S+/g; let m;
      while (n && (m = re.exec(n.data))) {
        const rg = document.createRange(); rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
        const rs = rg.getClientRects(), r = rg.getBoundingClientRect();
        if ((rs.length > 1 && rs[rs.length - 1].top > rs[0].top + 1) || r.right > box.right + 0.5 || r.left < box.left - 0.5) bad.push(m[0]);
      }
      return { text: el.textContent, size: parseFloat(getComputedStyle(el).fontSize), bad };
    });
    const tag = `artist hero name (${width}px${font ? ', ' + font : ''}${scheme === 'light' ? ', Light' : ''})`;
    check(h && h.text === 'The Chainsmokers', `${tag}: expected "The Chainsmokers", got ${h ? `"${h.text}"` : 'no [data-artist-hero-name]'}`);
    if (h) check(!h.bad.length, `${tag}: ${h.bad.map(w => `"${w}"`).join(', ')} broken or outside the box at ${h.size}px`);
    const nf = await names(page);
    check(!nf.length, `[artist @${width}${font ? ' ' + font : ''}${scheme === 'light' ? ' light' : ''}] ${nf.join(' · ')}`);
    // The eyebrow on the full-bleed hero carries its own backing (Jake's
    // ruling on #285: behind the label, not in the gradient). Composite the
    // backing over a white sky, the worst photo, and every eyebrow label must
    // still clear 4.5:1 against it.
    const eb = await page.evaluate(() => {
      const el = document.querySelector('.media-scope [data-artist-hero-eyebrow]'); if (!el) return null;
      const rgb = c => (c.match(/[\d.]+/g) || []).map(Number);
      const lum = ([r, g, b]) => [r, g, b].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; })
        .reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      const [r, g, b, a = 1] = rgb(getComputedStyle(el).backgroundColor);
      const ground = [r, g, b].map(v => v * a + 255 * (1 - a));
      const row = el.parentElement.getBoundingClientRect(), box = el.getBoundingClientRect();
      const labels = [...el.children].filter(c => c.textContent.trim()).map(c => {
        const cs = getComputedStyle(c), [cr, cg, cb] = rgb(cs.color), o = +cs.opacity;
        const fg = [cr, cg, cb].map((v, i) => v * o + ground[i] * (1 - o));
        const L = [lum(fg), lum(ground)].sort((x, y) => y - x);
        return { text: c.textContent.trim(), ratio: (L[0] + 0.05) / (L[1] + 0.05) };
      });
      return { alpha: a, hugs: box.width < row.width - 1, labels };
    });
    check(!!eb, `${tag}: no [data-artist-hero-eyebrow] on the full-bleed hero`);
    if (eb) {
      check(eb.labels.length >= 1, `${tag}: the eyebrow printed no label, so its contrast check proves nothing`);
      check(eb.hugs, `${tag}: the eyebrow backing spans the whole row instead of sitting behind the label`);
      for (const l of eb.labels) check(l.ratio >= 4.5, `${tag}: eyebrow "${l.text}" is ${l.ratio.toFixed(2)}:1 over a white sky (backing alpha ${eb.alpha}), under 4.5`);
    }
    await ctx.close();
  }
  // Find a festival's search placeholder at 200% text: whole inside the field at
  // the smallest phone (and at 280, margin for the runner's wider fonts, in a
  // wide face too), and unchanged at 393, where it always fit. 200% = every
  // resolved font size doubled, as test-memories-a11y does it.
  for (const font of [null, 'Verdana']) for (const [width, big] of [[320, true], [280, true], [393, true], [393, false], [320, false]]) {
    const { ctx, page } = await open({ query: 'tab=find', width, font });
    if (big) {
      await page.evaluate(() => {
        const els = [...document.body.querySelectorAll('*')]; const sz = els.map(e => parseFloat(getComputedStyle(e).fontSize));
        els.forEach((e, i) => { if (sz[i]) e.style.setProperty('font-size', (sz[i] * 2) + 'px', 'important'); });
      });
      await page.clock.runFor(500); await page.waitForTimeout(300);   // the clock is pinned: let the re-render run
    }
    const r = await page.evaluate(() => {
      const i = document.querySelector('[data-landing-search]'); if (!i) return null;
      const cs = getComputedStyle(i); const c = document.createElement('canvas').getContext('2d');
      c.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const q = i.getBoundingClientRect();
      return { ph: i.placeholder, text: c.measureText(i.placeholder).width, room: i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), fs: cs.fontSize, l: q.left, r: q.right };
    });
    const tag = `landing search${font ? ' (wide face)' : ''} @${width}${big ? ' 200% text' : ''}`;
    check(!!r, `${tag}: no [data-landing-search] field`);
    if (!r) { await ctx.close(); continue; }
    check(!big || r.fs === '32px', `${tag}: the field's font is ${r.fs}, not doubled (the 200% pass did not land)`);
    check(r.text <= r.room && r.l >= 0 && r.r <= width, `${tag}: placeholder "${r.ph}" is ${Math.ceil(r.text)}px in ${Math.floor(r.room)}px of room`);
    if (width === 393) check(r.ph === 'Search festivals', `${tag}: placeholder changed to "${r.ph}" at a width where it always fit`);
    await ctx.close();
  }
  // The list at the smallest phone: the clash lines ("vs Mathame · 1:30 AM ·
  // Quantum Valley") wrap, and no name runs past a hidden edge.
  {
    const { ctx, page } = await open({ query: 'tab=lineup', extra: { plursky_lineup_view: 'list' }, ready: '[data-lineup-scroll]', width: 320 });
    const clashes = await page.evaluate(() => document.querySelectorAll('[data-clash-with]').length);
    check(clashes > 0, '320px list: no clash line rendered (the saved plan no longer clashes?)');
    const nf = await names(page);
    check(!nf.length, `[lineup @320] ${nf.join(' · ')}`);
    await ctx.close();
  }
  // Map pills at the smallest phone: with every set saved, each stage's pill
  // carries its next set's full name, and each pill sits whole on screen.
  {
    const first = await open({ query: 'tab=map' });
    const ids = await first.page.evaluate(() => (window.ARTISTS || []).map(a => a.id));
    await first.ctx.close();
    const { ctx, page } = await open({ query: 'tab=map', width: 320, extra: { [`${FID}_saved_v1`]: JSON.stringify(ids) }, ready: '[role=button][aria-label$=" stage"]' });
    // Measured on load and after two minute ticks: a re-render must not undo
    // the edge nudge (it once flipped off on every other render).
    for (const when of ['on load', 'after 1 tick', 'after 2 ticks']) {
      if (when !== 'on load') { await page.clock.runFor(61000); await page.waitForTimeout(300); }
      const pills = await page.evaluate(() => [...document.querySelectorAll('[role=button][aria-label$=" stage"]')].map(p => {
        const q = p.getBoundingClientRect(); return { t: p.textContent.trim(), l: q.left, r: q.right, w: p.scrollWidth - p.clientWidth };
      }));
      const named = pills.filter(p => p.t.startsWith('★'));
      check(named.length >= 3, `320px map ${when}: only ${named.length} saved-set pills rendered (the fixture no longer reaches the case?)`);
      const off = named.filter(p => !(p.l >= 0 && p.r <= 320 && p.w <= 0));
      check(!off.length, `320px map ${when}: pills not whole on screen: ${off.map(p => `"${p.t.slice(0, 30)}" ${Math.round(p.l)}–${Math.round(p.r)}px`).join(' · ')}`);
    }
    let nf = await names(page);
    check(!nf.length, `[map @320] ${nf.join(' · ')}`);
    // No EDC name is wider than the screen, so lengthen them all in place
    // (Codex's case: "Interplanetary Criminal B2B Main Phase · 30M") and let
    // the minute tick redraw the pills.
    await page.evaluate(() => { for (const a of window.ARTISTS || []) a.name += ' b2b Interplanetary Criminal (Sunrise Set)'; });
    await page.clock.runFor(61000); await page.waitForTimeout(300);
    const long = await page.evaluate(() => [...document.querySelectorAll('[data-stage-pill]')].map(p => { const q = p.getBoundingClientRect(); return { t: p.textContent.trim(), l: q.left, r: q.right }; }).filter(p => p.t.includes('INTERPLANETARY')));
    check(long.length >= 3, `320px map: only ${long.length} pills took the long names (the redraw did not happen?)`);
    for (const p of long) check(p.l >= 0 && p.r <= 320, `320px map: long pill "${p.t.slice(0, 40)}…" is not whole on screen (${Math.round(p.l)}–${Math.round(p.r)}px)`);
    nf = await names(page);
    check(!nf.length, `[map @320, long names] ${nf.join(' · ')}`);
    await ctx.close();
  }
  // Short grid slots: EDC has none, Lollapalooza has 15-minute talks with
  // two-line names in ~27px blocks. The whole name shows at the smallest
  // phone; the grown count proves the fixture reached the case.
  for (const day of [2, 4]) {
    const { ctx, page } = await open({ fid: 'lollapalooza-2026', query: `tab=lineup&day=${day}`, extra: { plursky_lineup_view: 'grid' }, ready: '[data-grid-block]', width: 320 });
    const grown = await page.evaluate(() => document.querySelectorAll('[data-grid-grown]').length);
    check(grown > 0, `short grid slots: Lollapalooza day ${day} grew no block (the fixture no longer reaches a short slot?)`);
    const nf = await names(page);
    check(!nf.length, `[grid lollapalooza day ${day} @320] ${nf.join(' · ')}`);
    const covered = await page.evaluate(() => {
      const out = [];
      for (const b of document.querySelectorAll('[data-grid-block]')) {
        const br = b.getBoundingClientRect();
        for (const o of b.parentElement.querySelectorAll(':scope > [data-grid-block]')) {
          const q = o.getBoundingClientRect();
          if (o !== b && Math.abs(q.left - br.left) < 2 && q.top > br.top && q.top < br.bottom - 1) out.push(`${o.querySelector('[data-grid-name]').textContent} is under ${b.querySelector('[data-grid-name]').textContent}`);
        }
      }
      return out;
    });
    check(!covered.length, `[grid lollapalooza day ${day} @320] a grown block covers the next set: ${covered.join(' · ')}`);
    await ctx.close();
  }

  // Fitted names settle to ONE size, whatever came before. settle() puts every
  // name back to its real size and fits it again; a read through Reduce
  // Motion's transition once took the previous fitted size as the real one,
  // so "Interplanetary Criminal" on Home's stage board went 13 → 12 → 13 on
  // successive settles and a mode switch kept whichever it was on (the
  // home-wide leak check failed 3 runs in 4). Re-settle twice: every fitted
  // name keeps its size and its real size, and the board's name is fitted at
  // all, or the fixture stopped reaching the case.
  // The case is MADE, not found: whether the name overflows at 14px depends on
  // the face (Verdana here; CI's runner has none and its fallback fitted the
  // name at 14px, so a Verdana-only fixture reached nothing there). The board's
  // name gets the letter-spacing that puts its longest word at 112% of its box
  // at the real size, in whatever face loaded, so it fits at 12px everywhere.
  for (const pick of ['dark', 'light']) {
    const { ctx, page } = await open({ pick, query: 'tab=home', ready: '[data-duo-stages]' });
    // The board opens folded to the stages that matter; this reads a name on any stage.
    if (await page.$('[data-duo-stages-toggle][aria-expanded="false"]')) { await page.click('[data-duo-stages-toggle]'); await page.waitForTimeout(300); }
    const made = await page.evaluate(() => {
      const el = [...document.querySelectorAll('[data-duo-stages] [data-fit-words], [data-duo-stages] .duo-name')].find(n => n.textContent.trim() === 'Interplanetary Criminal');
      if (!el) return null;
      const cs = getComputedStyle(el), real = parseFloat(el.dataset.fitBase || cs.fontSize);
      const g = document.createElement('canvas').getContext('2d');
      g.font = `${cs.fontStyle} ${cs.fontWeight} ${real}px ${cs.fontFamily}`;
      const word = 'Interplanetary', w = g.measureText(word).width;
      const em = Math.max(0, (1.12 * el.clientWidth - w) / (word.length * real));
      el.style.setProperty('letter-spacing', `${em}em`, 'important');
      return { real, w: Math.round(w), room: el.clientWidth, em: +em.toFixed(3) };
    });
    check(!!made, `fit settle (${pick}): "Interplanetary Criminal" is not on Home's stage board, so the fixture cannot be made`);
    await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
    await page.clock.runFor(300); await page.waitForTimeout(100);
    const read = () => page.evaluate(() => [...document.querySelectorAll('[data-fit-set]')].map(n => `${n.textContent.trim().slice(0, 40)}: ${getComputedStyle(n).fontSize} of ${n.dataset.fitBase}px`));
    const before = await read(), moved = [];
    for (let i = 0; i < 2; i++) {
      await page.evaluate(() => document.fonts.dispatchEvent(new Event('loadingdone')));
      await page.clock.runFor(300); await page.waitForTimeout(100);
      const after = await read();
      moved.push(...after.map((x, j) => x === before[j] ? null : `${before[j]} → ${x}`).filter(Boolean));
      check(after.length === before.length, `fit settle (${pick}): ${before.length} fitted names became ${after.length} on re-settle ${i + 1}`);
    }
    const card = before.find(x => x.startsWith('Interplanetary Criminal'));
    check(!!card && !card.includes(': 14px'), `fit settle (${pick}): "Interplanetary Criminal" on the stage board is not fitted below its real size (${card || 'absent'}, made ${JSON.stringify(made)}): the fixture no longer reaches the case`);
    check(!card || card.endsWith(' of 14px'), `fit settle (${pick}): the stage board name's real size is read as ${card}, not 14px`);
    check(!moved.length, `fit settle (${pick}): ${moved.length} fitted name(s) changed size on a re-settle: ${moved.slice(0, 3).join(' · ')}`);
    await ctx.close();
  }

  // The pin must reach names, or it stopped doing anything: a renamed
  // attribute (the list screens always carry fitted names) or a key that no
  // longer matches between loads. A focused run on other screens has none.
  const ranList = SCREENS.some(([k]) => k === 'lineup' || k === 'lineup-wide');
  check(!(ranList || fitStats.recorded) || fitStats.pinned > 0, `fitted names: the toggled loads pinned none of the fresh fits (${fitStats.recorded} recorded)`);
  console.log(`  fitted names pinned from the fresh load: ${fitStats.pinned}, of which ${fitStats.moved} had fitted differently on the toggled load`);
  console.log(Object.entries(totals).map(([k, v]) => `  ${k}: ${v.measured} text nodes measured over ${v.steps} screenful(s), ${v.media} on media, ${v.fails} below AA`).join('\n'));
} catch (e) {
  problems.push(`harness: ${e.message}`);
} finally {
  await browser?.close();
  server.kill();
}
if (problems.length) { console.log(`✗ appearance: ${problems.length} of ${checks} checks failed`); problems.forEach(p => console.log('   ' + p)); process.exit(1); }
console.log(`✓ appearance: ${checks} checks`);
