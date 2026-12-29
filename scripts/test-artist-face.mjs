#!/usr/bin/env node
// Spotify photos on the public artist pages (artist-face.js), and the name a
// billing's photo is looked up by (photoLookupName, chrome.jsx).
//   1. The page shows Spotify's photo only when Spotify's answer is the artist
//      Wikidata names, or the only artist by that name. Any other answer, an
//      error, or an address off Spotify's image server keeps the letter tile.
//   2. The photo is whole (never cropped), nothing covers it, and Spotify's
//      logo under it links to that artist. Nothing is saved in the browser.
//   3. A page with our own licensed photo never asks Spotify.
//   4. A set note never hides a photo; a note that tells namesakes apart stays.
//   5. The artist an act is tied to comes from Wikidata or a MusicBrainz match,
//      never from a name, and one Spotify artist never stands for two acts.
//   6. Those pages offer the artist a way to send a photo (add-photo.html), and
//      the email it opens holds the permission the page shows, word for word.
// --shots <dir> saves the page with a photo, phone and desktop.
import { chromium } from 'playwright';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import { serverReady } from './lib/server-ready.mjs';
import { merge, stillHeld, spotifyLinks } from './build-spotify-ids.mjs';
import '../data/artist-key.js';

let checks = 0; const bad = [];
const check = (ok, msg) => { checks++; if (!ok) bad.push(msg); };

// ── 4. The lookup name ─────────────────────────────────────────────────────
{
  const src = /function photoLookupName\(name\) \{[\s\S]*?\n\}/.exec(readFileSync('chrome.jsx', 'utf8'))[0];
  const ctx = { window: { PlurskyArtistKey: globalThis.PlurskyArtistKey } };
  const look = vm.runInNewContext(`${src}; photoLookupName`, ctx);
  for (const [billed, want] of [
    ['Wooli (Sunset Set)', 'Wooli'], ['VTSS (In The Round)', 'VTSS'], ['Excision (Detox)', 'Excision'],
    ['Above & Beyond (Anjunabeats Classics)', 'Above & Beyond'], ['Fcukers (DJs)', 'Fcukers'],
    ['Boys Noize Live', 'Boys Noize'], ['Goldie live', 'Goldie'], ['Tycho DJ Set', 'Tycho'],
    ['Paul van Dyk pres Essence Of Acid', 'Paul van Dyk'], ['Ghostface Killah presents Supreme Clientele', 'Ghostface Killah'],
    ['Live', 'Live'], ['Marian (BR)', 'Marian (BR)'], ['Port Zero presents: INFEKT', 'Port Zero presents: INFEKT'],
    ['MARLO [TECH ENERGY]', 'MARLO [TECH ENERGY]'], ['Hades x Persephone', 'Hades x Persephone'], ['Fisher', 'Fisher'], ['', ''],
  ]) check(look(billed) === want, `"${billed}" is looked up as "${look(billed)}", not "${want}"`);
}

// ── 5. Whose Spotify artist it is ──────────────────────────────────────────
{
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(x => x.repeat(22)), url = (resource, ended) => ({ 'target-type': 'url', ended, url: { resource } });
  check(spotifyLinks({ relations: [url(`https://open.spotify.com/artist/${a}`), url(`https://open.spotify.com/artist/${b}`, true), url(`https://open.spotify.com/album/${c}`), { 'target-type': 'artist' }] }).join() === a, 'a closed profile or an album was read as the artist');
  const m = merge({ known: { id: a, wikidata: 'Q1' }, stale: { id: d, mb: 'gone' } },
    { known: 'm1', fresh: 'm2', twinA: 'm3', twinB: 'm4', taken: 'm5', held: 'm2b', bare: 'm6' },
    new Map([['m1', [b]], ['m2', [b, c]], ['m3', [d]], ['m4', [d]], ['m5', [a]], ['m2b', ['e'.repeat(22)]]]), new Set(['held']), { held: { spotify: d, source: 'https://x' }, twinC: { spotify: b, source: 'https://x' } });
  check(JSON.stringify(m.ids) === JSON.stringify({ fresh: { id: b, also: [c], mb: 'm2' }, known: { id: a, wikidata: 'Q1' }, twinC: { id: b, source: 'https://x' } }), `the wrong acts got a Spotify artist: ${JSON.stringify(m.ids)}`);
  check(m.shared.sort().join() === 'taken,twinA,twinB', 'one Spotify artist stands for two acts');
  check([...stillHeld(['a', 'b'], { b: 'm1' })].join() === 'a', 'a matched act is still held for its shared name');
  const ids = JSON.parse(readFileSync('data/artist-photos/spotify-ids.json', 'utf8')), held = stillHeld(JSON.parse(readFileSync('data/artist-photos/hold.json', 'utf8')).keys, JSON.parse(readFileSync('data/artist-photos/spotify-confirm.json', 'utf8')).confirm), seen = new Map();
  check(Object.keys(ids).length > 7000, 'most Spotify links are gone');
  const slices = spawnSync(process.execPath, ['scripts/gen-spotify-id-slices.mjs', '--check'], { encoding: 'utf8' });
  check(slices.status === 0, `the app's copy of the Spotify artists: ${slices.stderr.trim()}`);
  for (const [k, v] of Object.entries(ids)) {
    const all = [v.id, ...(v.also || [])];
    if (!all.every(s => /^[A-Za-z0-9]{22}$/.test(s)) || !(v.wikidata || v.mb || /^https:\/\//.test(v.source))) check(false, `${k}: a bad id, or no source for it`);
    if (!v.wikidata && held.has(k)) check(false, `${k} is held for a shared name and still has a Spotify artist`);
    if (v.mb) for (const s of all) { if (seen.has(s)) check(false, `${k} and ${seen.get(s)} have the same Spotify artist`); seen.set(s, k); }
  }
}

const port = await new Promise((res, rej) => { const s = createServer(); s.once('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
const server = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1'], { stdio: 'ignore' });
let browser;
try {
  const page0 = k => readFileSync(`artists/${k}/index.html`, 'utf8');
  const dirs = readdirSync('artists', { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name);
  const faceK = dirs.find(k => /class="tile" data-face=/.test(page0(k)));
  const ownK = dirs.find(k => /<figure class="pic">/.test(page0(k)));
  check(faceK && page0(faceK).includes('<script src="/artist-face.js" defer>'), 'no page asks for a Spotify photo');
  check(ownK && !/data-face|artist-face\.js/.test(page0(ownK)), `/artists/${ownK}/ has its own photo and still asks Spotify`);
  await serverReady(`http://127.0.0.1:${port}/artists/${faceK}/`);
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  const A = 'A'.repeat(22), B = 'B'.repeat(22), IMG = 'https://i.scdn.co/image/abc123';
  // A 300 x 200 picture: a crop to a square would show in its shape.
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#c84"/></svg>';
  const open = async (known, answer, { width = 390, tests = true, pages = {} } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: 'block' });
    if (tests) await ctx.addInitScript(() => { window.__plurskyFaceInTests = true; });
    let asked = 0, read = 0;
    await ctx.route(u => u.hostname !== '127.0.0.1', r => {
      const u = r.request().url();
      if (u.startsWith('https://open.spotify.com/oembed')) {
        read++;
        const id = new URL(u).searchParams.get('url').split('/').pop();
        return r.fulfill({ status: id in pages ? 200 : 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(pages[id] || {}) });
      }
      if (/spotify-artist-image/.test(u)) { asked++; return r.fulfill({ ...(answer.status ? answer : { status: 200, body: JSON.stringify(answer) }), contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' } }); }
      if (/^https:\/\/(i\.scdn\.co|image-cdn-fa\.spotifycdn\.com)\//.test(u)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg });
      return r.abort();
    });
    await ctx.route(`**/artists/${faceK}/`, r => r.fulfill({ contentType: 'text/html',
      body: page0(faceK).replace(/(<div class="tile" data-face="[^"]*")(?: data-spotify="[^"]*")?/, known ? `$1 data-spotify="${known}"` : '$1') }));
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${port}/artists/${faceK}/`, { waitUntil: 'load' });
    await page.waitForTimeout(250);
    const got = await page.evaluate(() => {
      const f = document.querySelector('figure.sp'), i = f?.querySelector('img'), l = f?.querySelector('a');
      const r = i?.getBoundingClientRect(), s = l?.querySelector('svg').getBoundingClientRect();
      return { tile: !!document.querySelector('.tile'), photo: !!f, src: i?.src, ratio: r ? r.width / r.height : 0,
        top: r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === i : false,
        href: l?.href, logo: s?.width || 0, below: s && r ? s.top >= r.bottom : false,
        saved: localStorage.length + sessionStorage.length, pan: document.documentElement.scrollWidth - innerWidth };
    });
    return { ...got, asked, read, page, ctx };
  };
  const hit = { url: IMG, spotifyId: A };
  for (const [what, known, answer, photo] of [
    ['the artist Wikidata names', A, hit, true],
    ['one of the act\'s two profiles', `${B} ${A}`, hit, true],
    ['the only artist by that name', null, { ...hit, only: true }, true],
    ['another artist by that name', B, hit, false],
    ['another artist, though Spotify lists only one', B, { ...hit, only: true }, false],
    ['a first match that nobody confirms', null, hit, false],
    ['one of several by that name', null, { ...hit, only: false }, false],
    ['no photo', A, { url: null }, false],
    ['a picture from another server', A, { ...hit, url: 'https://example.com/image/abc123' }, false],
    ['an error', A, { status: 503, body: '{}' }, false],
  ]) {
    const r = await open(known, answer);
    check(r.asked === 1, `[${what}] asked the photo function ${r.asked} times`);
    check(r.photo === photo && r.tile === !photo, `[${what}] should ${photo ? 'show the photo' : 'keep the letter'}`);
    check(r.saved === 0, `[${what}] saved something in the browser`);
    if (photo) {
      check(Math.abs(r.ratio - 1.5) < 0.03, `[${what}] the photo is cropped or stretched (shape ${r.ratio.toFixed(2)}, not 1.50)`);
      check(r.top && r.below, `[${what}] something covers the photo, or the logo is not under it`);
      check(r.href === `https://open.spotify.com/artist/${A}` && r.logo >= 70, `[${what}] the Spotify logo is missing, small or links elsewhere (${r.href}, ${r.logo}px)`);
      check(r.pan <= 0, `[${what}] the page scrolls sideways`);
    }
    await r.ctx.close();
  }
  // An act whose Spotify page is known is read from that page, not searched by name.
  const CDN = 'https://image-cdn-fa.spotifycdn.com/image/abc123', namesake = { url: IMG, spotifyId: 'C'.repeat(22), only: true };
  for (const [what, known, pages, photo, asked, read] of [
    ['its page has a photo, a namesake ranks first', A, { [A]: { thumbnail_url: CDN } }, A, 0, 1],
    ['only its second profile has a photo', `${B} ${A}`, { [B]: { thumbnail_url: null }, [A]: { thumbnail_url: CDN } }, A, 0, 2],
    ['its page points at another server', A, { [A]: { thumbnail_url: 'https://example.com/image/abc123' } }, null, 1, 1],
    ['no known page', null, {}, namesake.spotifyId, 1, 0],
  ]) {
    const r = await open(known, namesake, { pages });
    check(r.asked === asked && r.read === read, `[${what}] ${r.asked} name lookups and ${r.read} page reads, not ${asked} and ${read}`);
    check(photo ? r.photo && r.href === `https://open.spotify.com/artist/${photo}` : !r.photo, `[${what}] showed ${r.href || 'no photo'}`);
    await r.ctx.close();
  }
  // A long one-word name stays on one line beside the photo's place, tablet up.
  const longK = dirs.filter(k => /class="tile" data-face=/.test(page0(k))).map(k => [k, +(/--w:(\d+)/.exec(page0(k))?.[1] || 0)]).filter(([, w]) => w >= 12 && w <= 16).sort((a, b) => b[1] - a[1])[0]?.[0];
  check(longK, 'no long one-word name to test');
  for (const width of [768, 900, 1040]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    await page.goto(`http://127.0.0.1:${port}/artists/${longK}/`); await page.evaluate(() => document.fonts.ready);
    const cut = await page.evaluate(() => { const t = document.querySelector('h1').firstChild; return [...t.data.matchAll(/\S+/g)].some(m => { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); return new Set([...r.getClientRects()].map(b => Math.round(b.top))).size > 1; }); });
    check(!cut, `[${longK} at ${width}] the name breaks inside a word`);
    await page.close();
  }
  // ── 6. "Add your photo" ──────────────────────────────────────────────────
  {
    const r = await open(null, { url: null });
    const face = await r.page.locator('.tile').getAttribute('data-face'), link = r.page.locator('a[data-add-photo]');
    check(await link.count() === 1 && await link.isVisible(), 'the page does not offer "Add your photo"');
    check(await link.getAttribute('href') === `/add-photo.html#${encodeURIComponent(face)}`, 'the offer does not carry the artist');
    await link.click(); await r.page.waitForURL('**/add-photo.html*');
    const mail = p => p.evaluate(() => { const u = new URL(document.getElementById('mail').href); return { to: u.pathname, subject: u.searchParams.get('subject'), body: u.searchParams.get('body'), grant: document.getElementById('grant').textContent, act: document.querySelector('.act')?.textContent, html: document.querySelectorAll('.act *').length, pan: document.documentElement.scrollWidth - innerWidth }; });
    const m = await mail(r.page);
    check(m.to === 'hello@plursky.com' && m.act === face && m.subject.includes(face) && m.body.includes(`Artist: ${face}`), 'the email does not name the artist');
    check(m.grant.length > 100 && m.body.includes(m.grant), 'the email leaves out the permission the page shows');
    if (process.argv.includes('--shots')) await r.page.screenshot({ path: `${process.argv.at(-1)}/add-photo.png`, fullPage: true });
    const odd = '<img src=x onerror=1> Beyoncé & Söhne ' + 'W'.repeat(90);
    await r.page.goto('about:blank'); await r.page.goto(`http://127.0.0.1:${port}/add-photo.html#${encodeURIComponent(odd)}`);
    const o = await mail(r.page);
    check(o.act === odd.slice(0, 80) && o.html === 0 && o.pan <= 0, 'an odd name is not shown as plain text, or widens the page');
    await r.page.goto('about:blank'); await r.page.goto(`http://127.0.0.1:${port}/add-photo.html#%E0%A4%A`);
    check((await mail(r.page)).subject === 'Photo for my artist page on Plursky', 'a broken name stops the email');
    await r.ctx.close();
  }
  const quiet = await open(A, hit, { tests: false });
  check(quiet.asked === 0 && quiet.tile, 'an automated browser asked for a photo');
  await quiet.ctx.close();
  const at = process.argv.indexOf('--shots');
  if (at > 0) for (const width of [390, 1280]) { const r = await open(A, hit, { width }); await r.page.screenshot({ path: `${process.argv[at + 1]}/face-${width}.png` }); await r.ctx.close(); }
} finally { await browser?.close(); server.kill(); }

if (bad.length) { for (const b of bad) console.log(`  ✗  ${b}`); console.log(`artist face: ${bad.length} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ artist face: ${checks} checks`);
