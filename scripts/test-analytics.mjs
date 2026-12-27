// Web analytics gate: analytics.js must stay as narrow as privacy.html says.
//
// Runs analytics.js in a small fake window (no browser, no network) with a
// stand-in for the PostHog SDK, and checks what would be sent:
//  - nothing at all in the iOS app, on localhost, or with GPC / DNT / opt-out
//  - the init config keeps cookies, recordings, autocapture, flags, surveys
//    and extra script loads off, with sessionStorage and no person profiles
//  - URLs lose every query parameter but the screen ones (a ?lineup= crew
//    link or a Spotify ?code= never leaves the page)
//  - only the named events, and only allowlisted primitive properties
//  - every page template loads it, and the SDK is pinned with SRI
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = readFileSync(path.join(ROOT, 'analytics.js'), 'utf8');
const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };

function run(url, { native = false, gpc = false, dnt = null, pref = null } = {}) {
  const u = new URL(url);
  const captured = [];
  let initCfg = null, scriptTag = null;
  const store = new Map(pref ? [['plursky_analytics', pref]] : []);
  const listeners = {};
  const win = {
    location: { hostname: u.hostname, pathname: u.pathname, search: u.search, href: url },
    navigator: { globalPrivacyControl: gpc, doNotTrack: dnt },
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null) },
    Capacitor: native ? { isNativePlatform: () => true } : undefined,
    addEventListener: (t, fn) => { (listeners[t] ||= []).push(fn); },
    dispatch: (t, detail) => (listeners[t] || []).forEach(fn => fn({ detail })),
    document: {
      addEventListener: (t, fn) => { (listeners['doc:' + t] ||= []).push(fn); },
      readyState: 'complete',
      createElement: () => ({}),
      head: { appendChild: (el) => { scriptTag = el; } },
    },
    URL, URLSearchParams,
    setTimeout: (fn) => fn(),
  };
  win.window = win;
  vm.runInNewContext(SRC, win);
  const load = () => {
    if (!scriptTag) return;
    const inst = {
      register: (p) => { inst.supers = p; },
      capture: (name, props) => {
        const ev = { event: name, properties: { ...inst.supers, ...props, $current_url: url, $referrer: 'https://www.google.com/search?q=plursky',
          // The real SDK copies the entry page into session-entry and previous-page properties too.
          $session_entry_url: url, $session_entry_referrer: 'https://www.google.com/search?q=plursky', $session_entry_pathname: '/?lineup=abc',
          $prev_pageview_url: url, $prev_pageview_pathname: '/f/edc-lv-2026/?code=xyz' },
          $set_once: { $initial_person_info: { u: url, r: 'https://www.google.com/search?q=plursky' } } };
        const out = initCfg.before_send(ev);
        if (out) captured.push(out);
      },
    };
    win.posthog = { init: (token, cfg) => { initCfg = cfg; initCfg.token = token; cfg.loaded(inst); } };
    scriptTag.onload();
  };
  // A tap on something inside a link, the way the browser reports it.
  const tap = (href, attrs = {}, ev = {}) => {
    const l = href && new URL(href, url);
    const a = l && { hostname: l.hostname, pathname: l.pathname, getAttribute: k => attrs[k] ?? null };
    (listeners['doc:' + (ev.type || 'click')] || []).forEach(fn => fn({ type: 'click', button: 0, ...ev, target: { closest: () => a } }));
  };
  return { win, captured, load, tap, taps: () => (listeners['doc:click'] || []).length, get cfg() { return initCfg; }, get tag() { return scriptTag; } };
}

// Off where it must be off.
for (const [label, url, opts] of [
  ['iOS app', 'https://plursky.com/', { native: true }],
  ['localhost', 'http://localhost:8080/', {}],
  ['Global Privacy Control', 'https://plursky.com/', { gpc: true }],
  ['Do Not Track', 'https://plursky.com/', { dnt: '1' }],
  ['device opt-out', 'https://plursky.com/', { pref: 'off' }],
  ['address opt-out', 'https://plursky.com/?plursky_analytics=off', {}],
]) {
  const r = run(url, opts);
  r.win.plurskyTrack('festival_opened', { festival_id: 'x' });
  ok(!r.tag, `${label}: the SDK script must not load`);
  ok(r.taps() === 0, `${label}: link taps must not be listened for`);
  ok(typeof r.win.plurskyTrack === 'function', `${label}: plurskyTrack must still exist as a no-op`);
}

// On at plursky.com.
const r = run('https://plursky.com/?f=edc-lv-2026&tab=lineup&lineup=friend1,friend2&code=SPOTIFYCODE&utm_source=ig');
ok(r.tag && /^https:\/\/cdn\.jsdelivr\.net\/npm\/posthog-js@\d+\.\d+\.\d+\/dist\/array\.no-external\.js$/.test(r.tag.src), 'SDK must be a pinned no-external posthog-js build');
ok(r.tag && /^sha384-[A-Za-z0-9+/=]{64}$/.test(r.tag.integrity) && r.tag.crossOrigin === 'anonymous', 'SDK must carry an SRI hash');
r.win.plurskyTrack('festival_opened', { festival_id: 'edc-lv-2026', source: 'link', email: 'a@b.c', obj: { a: 1 } });
r.win.plurskyTrack('made_up_event', { festival_id: 'x' });
r.load();
const c = r.cfg;
ok(c && c.persistence === 'sessionStorage', 'persistence must be sessionStorage (no cookies, no localStorage)');
ok(c && c.person_profiles === 'never', 'person_profiles must be never');
ok(c && c.autocapture === false && c.disable_session_recording === true && c.capture_heatmaps === false, 'autocapture, recording and heatmaps must be off');
ok(c && c.advanced_disable_flags === true && c.disable_surveys === true && c.disable_external_dependency_loading === true, 'flags, surveys and extra script loads must be off');
ok(c && c.api_host === 'https://us.i.posthog.com', 'api_host must be PostHog US');
r.win.plurskyTrack('lineup_viewed', { festival_id: 'edc-lv-2026' });
r.win.plurskyTrack('photo_scan_started', { festival_id: 'edc-lv-2026', files: 4, mode: 'pick', name: 'IMG_0001.HEIC' });
r.win.dispatch('plursky:plus-event', { name: 'plus_paywall_view', entry_feature: 'backup' });
r.win.dispatch('plursky:plus-event', { name: 'plus_purchase_start', product_id: 'season', displayed_price: '$9.99' });
r.win.dispatch('plursky:plus-event', { name: 'plus_purchase_result', result: 'success' });
const names = r.captured.map(e => e.event);
ok(JSON.stringify(names) === JSON.stringify(['festival_opened', 'lineup_viewed', 'photo_scan_started', 'plus_paywall_viewed', 'plus_checkout_started']),
  `events sent must be exactly the five named ones in order, got ${JSON.stringify(names)}`);
for (const e of r.captured) {
  const p = e.properties;
  ok(p.app === 'plursky' && p.debug === false, `${e.event}: must carry app: plursky, debug: false`);
  ok(p.$current_url === 'https://plursky.com/?f=edc-lv-2026&tab=lineup&utm_source=ig', `${e.event}: URL must keep only screen params, got ${p.$current_url}`);
  ok(p.$referrer === 'https://www.google.com/search', `${e.event}: referrer must lose its query, got ${p.$referrer}`);
  for (const k of ['$session_entry_url', '$prev_pageview_url']) ok(p[k] === 'https://plursky.com/?f=edc-lv-2026&tab=lineup&utm_source=ig', `${e.event}: ${k} must keep only screen params, got ${p[k]}`);
  ok(p.$session_entry_referrer === 'https://www.google.com/search', `${e.event}: session entry referrer must lose its query, got ${p.$session_entry_referrer}`);
  ok(p.$session_entry_pathname === '/' && p.$prev_pageview_pathname === '/f/edc-lv-2026/', `${e.event}: pathnames must lose any query`);
  const ipi = e.$set_once && e.$set_once.$initial_person_info;
  ok(ipi && ipi.u === 'https://plursky.com/?f=edc-lv-2026&tab=lineup&utm_source=ig' && ipi.r === 'https://www.google.com/search', `${e.event}: $initial_person_info must be cleaned too`);
  ok(!JSON.stringify(e).includes('lineup=abc') && !JSON.stringify(e).includes('code=') && !JSON.stringify(e).includes('q=plursky'), `${e.event}: no share code or search query may survive anywhere in the event`);
  for (const k of ['email', 'obj', 'name', 'displayed_price', 'result']) ok(!(k in p), `${e.event}: property ${k} must be dropped`);
}

// Link taps: ticket links and the App Store page of this app, nothing else.
const APP = 'https://apps.apple.com/us/app/plursky-live/id6768888507?pt=128699342&ct=web-fest-x&mt=8';
const t = run('https://plursky.com/f/edc-lv-2027/');
t.load();
t.tap('https://tickets.example/buy?ref=abc', { 'data-plk-ticket': 'official' });
t.tap(APP);
t.tap(APP, {}, { type: 'auxclick', button: 1 });
t.tap(APP, {}, { type: 'auxclick', button: 2 });
t.tap('https://apps.apple.com/account/subscriptions');
t.tap('https://apps.apple.com/us/app/other/id1');
t.tap('https://example.com/tickets');
t.tap(null);
ok(JSON.stringify(t.captured.map(e => e.event)) === JSON.stringify(['ticket_link_tapped', 'app_store_link_tapped', 'app_store_link_tapped']),
  `only ticket and App Store links may be counted, got ${JSON.stringify(t.captured.map(e => e.event))}`);
const [tk, as] = t.captured.map(e => e.properties);
ok(tk.source === 'official' && tk.page_type === 'festival' && tk.festival_id === 'edc-lv-2027', 'a ticket tap must carry its kind, page type and festival');
ok(as.page_type === 'festival' && !('source' in as), 'an App Store tap must carry its page type');
ok(!/tickets\.example|apps\.apple/.test(JSON.stringify(t.captured)), 'a tap must never carry the address it went to');
const art = run('https://plursky.com/artists/tiesto/');
art.load();
art.tap(APP);
ok(art.captured[0]?.properties.page_type === 'artist' && art.captured[0].properties.festival_id === null, 'an artist page tap must say so, with no festival');

// Every ticket link carries the mark the counter looks for.
const gen = readFileSync(path.join(ROOT, 'scripts/gen-festival-pages.mjs'), 'utf8');
const bare = [...gen.matchAll(/<a [^>]*href="\$\{esc\((?:ticketsUrl|o\.url)\)\}"[^>]*>/g)].filter(m => !m[0].includes('data-plk-ticket'));
ok(bare.length === 0, `festival pages: ${bare.length} ticket link(s) without data-plk-ticket`);
ok(/href=\{tmAffiliateUrl\([^>]*data-plk-ticket="ticketmaster"/.test(readFileSync(path.join(ROOT, 'artist.jsx'), 'utf8')), 'artist.jsx: the TICKETS link must carry data-plk-ticket');
ok(/data-plk-ticket=\{l\.id === "tickets"/.test(readFileSync(path.join(ROOT, 'home.jsx'), 'utf8')), 'home.jsx: the Tickets link must carry data-plk-ticket');

// A preview host opts in for one load and is marked debug.
const pv = run('https://preview.example/?plursky_analytics=on');
pv.load();
pv.win.plurskyTrack('lineup_viewed', { festival_id: 'x' });
ok(pv.captured.length === 1 && pv.captured[0].properties.debug === true, 'a preview opt-in must send, marked debug: true');

// The festival switcher's pre-reload page view is dropped.
const sw = run('https://plursky.com/');
sw.load();
sw.win.__plkSwitching = true;
ok(sw.cfg.before_send({ event: '$pageview', properties: {} }) === null, 'a page view during a festival switch must be dropped');

// Every page that should count loads it.
const pages = {
  // The cache-bust placeholder is spelled out by test-app-version alone.
  'index.html': new RegExp('<script src="analytics\\.js\\?v=v' + '0'.repeat(10) + '"></script>'),
  'scripts/gen-festival-pages.mjs': /<script src="\/analytics\.js" defer><\/script>/,
  'scripts/gen-artist-pages.mjs': /<script src="\/analytics\.js" defer><\/script>/,
  'scripts/gen-genre-pages.mjs': /<script src="\/analytics\.js" defer><\/script>/,
  'scripts/templates/welcome.html': /<script src="\/analytics\.js" defer><\/script>/,
};
for (const [f, re] of Object.entries(pages)) ok(re.test(readFileSync(path.join(ROOT, f), 'utf8')), `${f} must load analytics.js`);
for (const f of ['callback.html', 'share.html']) ok(!/analytics\.js/.test(readFileSync(path.join(ROOT, f), 'utf8')), `${f} must not load analytics.js (it carries codes and share ids in its address)`);
ok(/`\.\/analytics\.js\?v=\$\{APP_VER\}`/.test(readFileSync(path.join(ROOT, 'sw.js'), 'utf8')), 'sw.js must precache analytics.js');
ok(/'analytics\.js'/.test(readFileSync(path.join(ROOT, 'scripts/build.mjs'), 'utf8')), 'build.mjs must copy analytics.js into the iOS bundle');
ok(/id="posthog"/.test(readFileSync(path.join(ROOT, 'privacy.html'), 'utf8')), 'privacy.html must describe PostHog');
ok(/taps on ticket links and on links to Plursky in the App Store/.test(readFileSync(path.join(ROOT, 'privacy.html'), 'utf8')), 'privacy.html must say which link taps are counted');

if (fails.length) {
  console.error(`✗ analytics: ${fails.length} of ${checks} checks failed`);
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log(`✓ analytics: ${checks} checks (web only, no cookies, URL and property allowlists, seven events, every page loads it)`);
