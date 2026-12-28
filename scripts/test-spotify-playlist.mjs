#!/usr/bin/env node
// Connect Spotify and "Save my sets as a playlist", in the running app with
// api.spotify.com stubbed at the network layer. Proves
//   1. The Connect button is hidden from everyone until Spotify approves the
//      app, and the preview link turns it on (and off again).
//   2. The playlist is private, in set order, and holds only songs credited to
//      the artist whose name is exactly the billed one.
//   3. An act with no exact match is counted, never guessed; an unlinked act is
//      never searched.
//   4. A sign-in without the playlist permission writes nothing and asks to
//      connect again. Disconnect during the search writes nothing.
//   5. Spotify's "slow down" is waited out.
//   6. Matching compares whole names: "Ye" is not Yellow Claw.
// No network, no Spotify account.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { existsSync, mkdirSync } from 'node:fs';
import { serverReady } from './lib/server-ready.mjs';
import { wireVendor } from './lib/vendor-cdn.mjs';

const freePort = () => new Promise((ok, no) => { const s = createServer(); s.once('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(e => e ? no(e) : ok(port)); }); });
const PORT = await freePort(), BASE = `http://127.0.0.1:${PORT}/index.html`;
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { cwd: process.cwd(), stdio: 'ignore' });
const bad = []; let checks = 0;
const check = (ok, msg) => { checks++; if (!ok) bad.push(msg); };
const SHOTS = process.env.SPOTIFY_SHOTS_DIR;
try {
  await serverReady(BASE);
  const executablePath = ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await wireVendor(ctx);
  await ctx.addInitScript(() => {
    localStorage.setItem('onboarded', 'v1');
    localStorage.setItem('active_festival_id', 'edc-lv-2026');
    localStorage.setItem('active_festival_explicit', '1');
  });

  // artist name asked for → what Spotify answers.
  const track = (id, ...by) => ({ uri: `spotify:track:${id}`, name: id, artists: by.map(id => ({ id })) });
  const CATALOG = {
    'ALPHA': { artists: [{ id: 'near', name: 'Alpha Wave' }, { id: 'A', name: 'Alpha' }], tracks: [track('cover', 'near'), ...[1, 2, 3, 4, 5, 6].map(i => track('a' + i, 'A'))] },
    'BRAVO': { artists: [{ id: 'B', name: 'Bravo' }], tracks: [track('b1', 'B'), track('a2', 'A', 'B'), track('b2', 'guest', 'B'), track('b3', 'B')] },
    'NOMATCH': { artists: [{ id: 'z', name: 'Nomatch Tribute' }], tracks: [track('z1', 'z')] },
  };
  let calls = [], slow = 0, hold = null;
  await ctx.route(/(api|accounts)\.spotify\.com/, async r => {
    const q = r.request(), u = new URL(q.url()), json = (status, body, headers = {}) => r.fulfill({ status, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Retry-After', ...headers }, body: JSON.stringify(body) }).catch(() => {});
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' } });
    const act = /artist:"(.*)"/.exec(u.searchParams.get('q') || '')?.[1];
    calls.push({ method: q.method(), path: u.pathname, body: q.postDataJSON?.() ?? null, act });
    if (u.pathname === '/v1/search') {
      if (slow-- > 0) return json(429, {}, { 'Retry-After': '1' });
      if (hold) await hold;
      const c = CATALOG[act] || { artists: [], tracks: [] };
      return json(200, { artists: { items: c.artists }, tracks: { items: c.tracks } });
    }
    if (q.method() === 'POST' && u.pathname === '/v1/me/playlists') return json(201, { id: 'PL1', external_urls: { spotify: 'https://open.spotify.com/playlist/PL1' } });
    if (q.method() === 'POST' && u.pathname === '/v1/playlists/PL1/items') return json(201, { snapshot_id: 's' });
    return json(200, u.pathname === '/v1/me/following' ? { artists: { items: [] } } : { items: [] });
  });

  const page = await ctx.newPage();
  const open = async (search = '') => {
    await page.goto(BASE + search, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof createSpotifyPlaylist === 'function' && typeof window._pushNav === 'function' && window.ARTISTS?.length > 5, null, { timeout: 60000 });
    await page.evaluate(() => window._pushNav({ artist: null, tab: 'spotify' }));
    await page.locator('[data-duo-music]').waitFor({ timeout: 15000 });
  };
  const connect = page.getByRole('button', { name: 'Connect Spotify', exact: true });

  // 1. Who sees Connect.
  await open();
  check(await connect.count() === 0, 'Connect Spotify shows to everyone before Spotify approved the app');
  await open('?spotify=preview');
  check(await connect.count() === 1, 'the preview link does not show Connect Spotify');
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await page.locator('[data-spotify-card]').screenshot({ path: `${SHOTS}/connect.png` }); }
  const asked = page.waitForRequest(/accounts\.spotify\.com\/authorize/, { timeout: 10000 }).catch(() => null);
  await connect.click({ noWaitAfter: true });
  const auth = await asked, scope = auth && new URL(auth.url()).searchParams.get('scope');
  check(scope?.split(' ').sort().join() === 'playlist-modify-private,user-follow-read,user-library-read,user-top-read', `Connect asks for "${scope}"`);
  await open('?spotify=off');
  check(await connect.count() === 0, '?spotify=off leaves Connect Spotify on');
  await open('?spotify=preview');

  // Three acts under test names, saved, and a sign-in with every permission.
  const ids = await page.evaluate(() => {
    const [a, b, c, d] = window.ARTISTS.filter(x => x.start && !x.unlinked).sort((x, y) => x.day - y.day).slice(0, 4);
    Object.assign(a, { name: 'ALPHA B2B BRAVO', tier: 3, day: 1, start: '20:00', end: '21:00' });
    Object.assign(b, { name: 'BRAVO', tier: 1, day: 1, start: '23:00', end: '23:59' });
    Object.assign(c, { name: 'NOMATCH', tier: 1, day: 2, start: '20:00', end: '21:00' });
    Object.assign(d, { name: 'STRANGER', tier: 1, day: 2, start: '22:00', end: '23:00', unlinked: true });
    window._DATA_SETS = { ...window._DATA_SETS };   // nameLookupHeld keeps its list per data set; the page may have asked before the renames
    localStorage.setItem('spotify_token', 't');
    localStorage.setItem('spotify_expires', String(Date.now() + 3600000));
    localStorage.setItem('spotify_auth_scopes', 'user-top-read playlist-modify-private');
    return [c.id, b.id, a.id, d.id];
  });
  const build = (saved = ids) => page.evaluate(saved => createSpotifyPlaylist({ saved }), saved);
  const writes = () => calls.filter(c => c.method !== 'GET' && !/token/.test(c.path));

  // 2, 3, 5. The playlist itself.
  calls = []; slow = 1;
  const r = await build();
  const [made, items] = writes();
  check(r.ok && r.added === 6 && r.missed === 1 && r.url === 'https://open.spotify.com/playlist/PL1', `the playlist result is wrong: ${JSON.stringify(r)}`);
  check(writes().length === 2 && made?.path === '/v1/me/playlists' && made.body.public === false, `not one private playlist: ${JSON.stringify(writes())}`);
  check(items?.body.uris.join() === ['a1', 'b1', 'a2', 'a3', 'b2', 'b3'].map(x => 'spotify:track:' + x).join(), `the songs are not the B2B taking turns, then the later set: ${items?.body.uris}`);
  check(!items?.body.uris.some(u => /cover|z1/.test(u)), `a song by another artist got in: ${items?.body.uris}`);
  check(new Set(items?.body.uris).size === items?.body.uris.length, 'a song is in the playlist twice');
  check(!calls.some(c => c.act === 'STRANGER'), 'an unlinked act was searched by name');
  check(calls.filter(c => c.act === 'ALPHA').length >= 2, 'control: the "slow down" answer was not met');

  // A set whose songs are all in already is not "not found".
  const twice = await page.evaluate(() => { const b = window.ARTISTS.find(a => a.name === 'BRAVO'); return createSpotifyPlaylist({ saved: [b.id, window.ARTISTS.filter(a => !a.unlinked).slice(-3).map(a => (a.name = 'BRAVO', a.id))[0]] }); });
  check(twice.ok && twice.missed === 0, `an act whose songs were all in already counts as not found: ${JSON.stringify(twice)}`);

  // 4. No permission, and a Disconnect halfway.
  calls = [];
  await page.evaluate(() => localStorage.setItem('spotify_auth_scopes', 'user-top-read'));
  const denied = await build();
  check(denied.reason === 'reconnect' && !!denied.userMessage && calls.length === 0, `without the permission: ${JSON.stringify(denied)}, ${calls.length} calls`);
  await page.evaluate(() => localStorage.setItem('spotify_auth_scopes', 'user-top-read playlist-modify-private'));
  let release; hold = new Promise(z => { release = z; }); calls = [];
  const cut = build();
  while (!calls.length) await new Promise(z => setTimeout(z, 30));
  await page.evaluate(() => disconnectSpotify(() => {}));
  release(); hold = null;
  const stopped = await cut;
  check(stopped.reason === 'disconnected' && writes().length === 0, `Disconnect did not stop the playlist: ${JSON.stringify(stopped)}, ${writes().length} writes`);

  // 6. Whole names only.
  const hits = await page.evaluate(() => {
    const [x, y] = window.ARTISTS.filter(a => !a.unlinked).slice(-2);
    x.name = 'YELLOWPLURTEST'; y.name = 'Zoë Plurtest (Live) b2b Other Plurtest';
    return matchLineupArtists([{ name: 'yellow' }, { name: 'plurtest' }, { name: 'ZOE PLURTEST' }]).map(a => a.name);
  });
  check(hits.join() === 'Zoë Plurtest (Live) b2b Other Plurtest', `matched by part of a name, or missed a whole one: ${hits}`);

  // The button, start to finish.
  await page.evaluate(({ ids }) => {
    localStorage.setItem('spotify_token', 't'); localStorage.setItem('spotify_expires', String(Date.now() + 3600000));
    localStorage.setItem('spotify_auth_scopes', 'playlist-modify-private');
    window._pushNav({ tab: 'spotify', artist: null, spotifyConnected: true, saved: ids });
  }, { ids });
  const button = page.locator('[data-spotify-playlist]');
  await button.waitFor({ timeout: 10000 });
  check(await button.innerText() === 'Save my sets as a playlist', `the button says "${await button.innerText()}"`);
  await button.click();
  await page.locator('[data-spotify-playlist="done"]').waitFor({ timeout: 15000 }).catch(() => {});
  check(/^✓ 6 songs in a private playlist · 1 act not found on Spotify/.test(await button.innerText()), `after the tap the button says "${await button.innerText()}"`);
  if (SHOTS) await page.locator('[data-spotify-card]').screenshot({ path: `${SHOTS}/playlist.png` });
  // Sets saved while it builds: the finished playlist lacks them.
  const save = saved => page.evaluate(saved => window._pushNav({ saved }), saved);
  await save(ids.slice(0, 2));
  check(await button.getAttribute('data-spotify-playlist') === 'idle', 'other saved sets leave the old playlist on the button');
  hold = new Promise(z => { release = z; }); calls = [];
  await button.click();
  while (!calls.some(c => c.act)) await new Promise(z => setTimeout(z, 30));
  await save(ids);
  check(await button.getAttribute('data-spotify-playlist') === 'working', 'control: the sets were not saved during the build');
  release(); hold = null;
  await page.locator('[data-spotify-playlist]:not([data-spotify-playlist="working"])').waitFor({ timeout: 15000 }).catch(() => {});
  check(await button.getAttribute('data-spotify-playlist') === 'idle' && writes().length === 2, 'sets saved during the build: the button opens a playlist without them');
  await browser.close();
} finally { server.kill(); }
if (bad.length) { console.log(`✗ spotify playlist: ${bad.length} of ${checks} checks failed`); for (const b of bad) console.log(`  ✗ ${b}`); process.exit(1); }
console.log(`✓ spotify playlist: ${checks} checks (preview link, one private playlist, exact artists only, permission, disconnect, retry, whole-name matching)`);
