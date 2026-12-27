// Apple Music on the iPhone app signs in natively (v512).
//
// Born from: inside the app the page runs at capacitor://localhost, and the
// MusicKit web sign-in can only post its token back to an origin registered
// on the MusicKit identifier. So connectAppleMusic refused up front with
// "only works on plursky.com", and no iPhone user could link Apple Music or
// build a playlist. The AppleMusicNative plugin now supplies both tokens.
//
// Runs the REAL compiled build/spotify-api.js in a vm, with the plugin and
// api.music.apple.com stubbed:
//   1. Native + authorized: connect succeeds without loading MusicKit JS, and
//      the user token lands where every caller reads it.
//   2. Every Apple Music API call carries the developer token the plugin
//      returned, not the bundled one (playlist search + POST, library read).
//   3. After a restart (fresh vm, user token still stored) the builder picks
//      the native developer token back up silently, with no prompt.
//   4. Denied, not signed in and terms-not-accepted each get their own
//      sentence; a connect never throws.
//   5. On the web nothing changes: no plugin, the bundled token, and the
//      plursky.com origin check still runs.
//   6. Disconnect sticks: after DISCONNECT, a library read, a playlist build
//      and a restart each make zero Apple Music calls and no silent token
//      read; CONNECT again works (control).
//   7. In-flight race: a silent read or authorize that is already running
//      when DISCONNECT lands stores nothing and sends nothing when it
//      resolves (library, playlist, CONNECT); re-CONNECT works (control).
// Mutation: making _amDevToken return APPLE_DEV_TOKEN fails section 2.
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = readFileSync(join(ROOT, "build", "spotify-api.js"), "utf8");
const NATIVE_DEV = "native.dev.token";
const NATIVE_USER = "native.user.token";
const noop = () => {};

function boot({ native, plugin, store = {}, hostname = "localhost" }) {
  const calls = { authorize: 0, tokens: 0, scripts: 0, fetches: [] };
  const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop });
  const ctx = {
    nameLookupHeld: () => false,   // chrome.jsx; every act here is a linked one
    console: { log: noop, warn: noop, error: noop, info: noop }, Intl, URL, URLSearchParams, TextEncoder,
    Uint32Array, Uint8Array, ArrayBuffer, DataView, Promise, Date, Math, JSON, Object, Array, String, Number, Set, Map,
    setTimeout: (f) => { f(); return 0; }, clearTimeout: noop,
    location: { hostname, search: "", hash: "", pathname: "/", href: `https://${hostname}/`, origin: `https://${hostname}` },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: "node" },
    document: { createElement: () => { calls.scripts++; return el(); }, head: { appendChild: noop }, addEventListener: noop },
    addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, CustomEvent: function () {},
    fetch: async (url, opts = {}) => {
      calls.fetches.push({ url: String(url), auth: opts.headers?.Authorization || null, method: opts.method || "GET" });
      const u = String(url);
      if (u.includes("/me/storefront")) return { ok: true, status: 200, json: async () => ({ data: [{ id: "us" }] }) };
      if (u.includes("/catalog/")) return { ok: true, status: 200, json: async () => ({ results: { songs: { data: [
        { id: "s1", attributes: { artistName: "Test Act", name: "Song One" } },
        { id: "s2", attributes: { artistName: "Test Act", name: "Song Two" } },
      ] } } }) };
      if (u.includes("/me/library/playlists")) return { ok: true, status: 201, json: async () => ({ data: [{ id: "p.1" }] }) };
      if (u.includes("/me/library/artists")) return { ok: true, status: 200, json: async () => ({ data: [{ attributes: { name: "Test Act" } }] }) };
      return { ok: false, status: 404, json: async () => ({}) };
    },
    ARTISTS: [{ id: "a1", name: "Test Act", day: 1, start: "20:00", end: "21:00", tier: 3, stage: "main" }],
    STAGES: [{ id: "main", name: "Main" }],
    FESTIVAL_CONFIG: { shortName: "Test Fest" },
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.setTimingMin = () => 1200; ctx.compareSetsByTime = () => 0; ctx.getAllAttended = () => ({});
  if (native) {
    const plugins = { App: { addListener: noop } };
    if (plugin) plugins.AppleMusicNative = {
      authorize: async (a) => { calls.authorize++; calls.lastFallback = a?.fallbackDeveloperToken; return plugin("authorize"); },
      tokens: async () => { calls.tokens++; return plugin("tokens"); },
    };
    ctx.Capacitor = { isNativePlatform: () => true, Plugins: plugins, convertFileSrc: x => x };
  }
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: "build/spotify-api.js" });
  return { ctx, calls, store };
}

let checks = 0, failed = 0;
function check(ok, msg) { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } }

const authorized = () => ({ status: "authorized", developerToken: NATIVE_DEV, userToken: NATIVE_USER, tokenSource: "musickit", hasCloudLibraryEnabled: true });
const bundled = (ctx) => vm.runInContext("APPLE_DEV_TOKEN", ctx);

// ── 1 + 2. Native connect, then every call carries the native token ─────────
{
  const { ctx, calls, store } = boot({ native: true, plugin: authorized });
  const r = await ctx.connectAppleMusic();
  check(r.ok === true, `native connect succeeds (got ${JSON.stringify(r)})`);
  check(store.am_user_token === NATIVE_USER, "native user token stored as am_user_token");
  check(calls.authorize === 1, "connect asks the plugin once, with the prompt");
  check(calls.lastFallback === bundled(ctx), "the bundled token is offered as the fallback");
  check(calls.scripts === 0, "MusicKit JS is never loaded in the app");
  const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
  check(p && p.ok !== false, `playlist builds (got ${JSON.stringify(p)})`);
  const apple = calls.fetches.filter(f => f.url.includes("api.music.apple.com"));
  check(apple.length >= 3, `playlist made Apple Music calls (${apple.length})`);
  check(apple.every(f => f.auth === `Bearer ${NATIVE_DEV}`), "every playlist call carries the native developer token");
  check(apple.some(f => f.method === "POST" && f.url.includes("/me/library/playlists")), "the playlist POST was sent");
  calls.fetches.length = 0;
  await ctx.fetchAppleMusicArtists();
  const lib = calls.fetches.filter(f => f.url.includes("/me/library/artists"));
  check(lib.length === 1 && lib[0].auth === `Bearer ${NATIVE_DEV}`, "library read carries the native developer token");
  ctx.disconnectAppleMusic();
  check(!("am_user_token" in store), "disconnect clears the stored user token");
  check(vm.runInContext("_amDevToken()", ctx) === bundled(ctx), "disconnect drops the native developer token");
  console.log("  ✓ native connect: tokens stored, MusicKit JS skipped, native token on every call");
}

// ── 2b. Sync Library off: a refusal says so and keeps the sign-in ──────────
{
  const { ctx, store } = boot({ native: true, plugin: () => ({ ...authorized(), hasCloudLibraryEnabled: false }) });
  const c = await ctx.connectAppleMusic();
  check(c.ok && /Sync Library/.test(c.warning || ""), "connect warns that Sync Library is off");
  const real = ctx.fetch;
  ctx.fetch = async (u, o) => (o?.method === "POST" ? { ok: false, status: 403, json: async () => ({}) } : real(u, o));
  const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
  check(p.reason === "sync_off" && /Sync Library/.test(p.userMessage), `a refused playlist names Sync Library (got ${p.reason})`);
  check(store.am_user_token === NATIVE_USER, "the working sign-in is kept");
  ctx.fetch = async (u, o) => (String(u).includes("/me/library/artists") ? { ok: false, status: 403, json: async () => ({}) } : real(u, o));
  const lib = await ctx.fetchAppleMusicArtists();
  check(Array.isArray(lib) && store.am_user_token === NATIVE_USER, "the library read after connecting keeps it too");
}

// ── 2c. Web: a refused sign-in is forgotten by MusicKit JS too ─────────────
// authorize() hands back MusicKit's own stored token, so clearing only ours
// left "Tap to reconnect" failing forever with the same dead one.
{
  const { ctx, store } = boot({ native: false, hostname: "plursky.com", store: { am_user_token: "dead" } });
  let cached = "dead";
  const mk = { get musicUserToken() { return cached; }, authorize: async () => { cached = cached || "fresh"; }, unauthorize: async () => { cached = null; } };
  ctx.MusicKit = { configure: async () => {}, getInstance: () => mk };
  vm.runInContext("_mkReady = true", ctx);
  const real = ctx.fetch;
  ctx.fetch = async (u, o) => (String(u).includes("/me/") && o?.headers?.["Music-User-Token"] === "dead" ? { ok: false, status: 403, json: async () => ({}) } : real(u, o));
  const first = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
  check(first.reason === "reconnect", `the dead sign-in is refused (got ${first.reason})`);
  await new Promise(r => setTimeout(r, 0));
  const again = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
  check(again.ok && store.am_user_token === "fresh", `tapping again signs in afresh and builds (got ${JSON.stringify(again)})`);
  store.am_user_token = "dead";
  check(await ctx.fetchAppleMusicArtists() === null && !("am_user_token" in store), "a library read refused with 403 ends the connection instead of showing 0 matches");
}

// ── 3. After a restart the builder recovers the native token silently ───────
{
  // The store a real CONNECT leaves behind, carried into a fresh vm.
  const first = boot({ native: true, plugin: authorized });
  await first.ctx.connectAppleMusic();
  const { ctx, calls } = boot({ native: true, plugin: authorized, store: { ...first.store } });
  await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
  check(calls.authorize === 0, "no prompt after a restart");
  check(calls.tokens >= 1, "the silent token read ran");
  const apple = calls.fetches.filter(f => f.url.includes("api.music.apple.com"));
  check(apple.length > 0 && apple.every(f => f.auth === `Bearer ${NATIVE_DEV}`), "after a restart every call carries the native token");
  console.log("  ✓ restart: native token recovered without a prompt");
}

// ── 4. Failures each say what to do ─────────────────────────────────────────
{
  const cases = [
    [() => ({ status: "denied" }), /Settings/, "denied"],
    [() => { const e = new Error("userNotSignedIn"); e.code = "user_token_failed"; throw e; }, /Music app/, "not signed in"],
    [() => { const e = new Error("privacyAcknowledgementRequired"); e.code = "user_token_failed"; throw e; }, /terms/, "terms not accepted"],
    [() => { const e = new Error("x"); e.code = "developer_token_failed"; throw e; }, /set up/, "no developer token"],
  ];
  for (const [plugin, re, why] of cases) {
    const { ctx } = boot({ native: true, plugin });
    let r; try { r = await ctx.connectAppleMusic(); } catch (e) { r = { threw: String(e) }; }
    check(!r.threw, `${why}: connect does not throw`);
    check(r.ok !== true && re.test(r.error || ""), `${why}: says so (got ${JSON.stringify(r)})`);
  }
  console.log(`  ✓ failures: ${cases.length} reasons, each with its own sentence`);
}

// ── 5. The web is unchanged ─────────────────────────────────────────────────
{
  const off = boot({ native: false, hostname: "localhost" });
  const r = await off.ctx.connectAppleMusic();
  check(/plursky\.com/.test(r.error || ""), "web off plursky.com still gets the origin message");
  check(vm.runInContext("_amNative()", off.ctx) === null, "no plugin on the web");
  const web = boot({ native: false, hostname: "plursky.com", store: { am_user_token: "web.user" } });
  await web.ctx.fetchAppleMusicArtists();
  const lib = web.calls.fetches.filter(f => f.url.includes("/me/library/artists"));
  check(lib.length === 1 && lib[0].auth === `Bearer ${bundled(web.ctx)}`, "web library read carries the bundled token");
  console.log("  ✓ web: unchanged");
}

// ── 6. Disconnect sticks: no silent token, no API call, across a restart ────
// MusicKit stays authorized at the system level after a disconnect, so the
// plugin's silent read keeps returning a token. Before the fix the next
// library or playlist call stored it back and the playlist POST went out.
{
  const apple = c => c.fetches.filter(f => f.url.includes("api.music.apple.com"));
  // disconnect → library read
  {
    const { ctx, calls, store } = boot({ native: true, plugin: authorized });
    await ctx.connectAppleMusic(); ctx.disconnectAppleMusic();
    calls.fetches.length = 0; const t0 = calls.tokens;
    const r = await ctx.fetchAppleMusicArtists();
    check(r == null, `disconnect → fetchArtists returns nothing (got ${JSON.stringify(r)})`);
    check(calls.tokens === t0, "disconnect → fetchArtists makes no silent token read");
    check(apple(calls).length === 0, `disconnect → fetchArtists makes zero Apple Music calls (${apple(calls).length})`);
    check(!("am_user_token" in store), "disconnect → fetchArtists does not store a token back");
  }
  // disconnect → playlist create
  {
    const { ctx, calls, store } = boot({ native: true, plugin: authorized });
    await ctx.connectAppleMusic(); ctx.disconnectAppleMusic();
    calls.fetches.length = 0; const t0 = calls.tokens;
    const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    check(p && p.ok === false && p.reason === "not_connected", `disconnect → playlist refuses as not connected (got ${JSON.stringify(p)})`);
    check(calls.tokens === t0, "disconnect → playlist makes no silent token read");
    check(apple(calls).length === 0, `disconnect → playlist makes zero Apple Music calls (${apple(calls).length})`);
    check(!("am_user_token" in store), "disconnect → playlist does not store a token back");
  }
  // disconnect → restart → library read + playlist
  {
    const first = boot({ native: true, plugin: authorized });
    await first.ctx.connectAppleMusic(); first.ctx.disconnectAppleMusic();
    const { ctx, calls, store } = boot({ native: true, plugin: authorized, store: { ...first.store } });
    await ctx.fetchAppleMusicArtists();
    const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    check(calls.tokens === 0 && calls.authorize === 0, `disconnect → restart: no token read of any kind (${calls.tokens} silent, ${calls.authorize} prompted)`);
    check(apple(calls).length === 0, `disconnect → restart: zero Apple Music calls (${apple(calls).length})`);
    check(p && p.reason === "not_connected" && !("am_user_token" in store), "disconnect → restart: still disconnected");
  }
  // positive control: CONNECT again after a disconnect works end to end
  {
    const { ctx, calls, store } = boot({ native: true, plugin: authorized });
    await ctx.connectAppleMusic(); ctx.disconnectAppleMusic();
    const r = await ctx.connectAppleMusic();
    calls.fetches.length = 0;
    const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    check(r.ok === true && store.am_user_token === NATIVE_USER, "control: CONNECT after a disconnect connects again");
    check(p && p.ok !== false && apple(calls).some(f => f.method === "POST" && f.url.includes("/me/library/playlists")), "control: the playlist POST goes out after re-CONNECT");
  }
  // control: a user who never connected still gets the first-time connect
  // from the playlist button (only an explicit DISCONNECT blocks it)
  {
    const { ctx, calls } = boot({ native: true, plugin: authorized });
    const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    check(calls.authorize === 1 && p && p.ok !== false, `control: never connected → the playlist button connects once (authorize ${calls.authorize}, got ${JSON.stringify(p)})`);
  }
  console.log("  ✓ disconnect sticks: library, playlist and restart make zero API calls; re-CONNECT works");
}

// ── 7. In-flight race: a token read already running when DISCONNECT lands ───
// Section 6 covers reads that START after the tap. Here the silent read (or
// the authorize) is in flight when the user taps DISCONNECT and resolves
// after it. Before the epoch the resolve wrote am_user_token back and the
// library GET / playlist POST went out on the disconnected account.
{
  const apple = c => c.fetches.filter(f => f.url.includes("api.music.apple.com"));
  // A plugin whose next call of `kind` waits until release() is called.
  function deferredPlugin(kind) {
    let release; const gate = new Promise(r => { release = r; });
    let armed = false;
    const plugin = (k) => (armed && k === kind ? gate.then(authorized) : authorized());
    return { plugin, arm: () => { armed = true; }, release: () => release() };
  }
  const tick = () => new Promise(r => setImmediate(r));
  // library: silent read in flight → DISCONNECT → resolve
  {
    const d = deferredPlugin("tokens");
    const { ctx, calls, store } = boot({ native: true, plugin: d.plugin });
    await ctx.connectAppleMusic();
    d.arm(); calls.fetches.length = 0;
    const pending = ctx.fetchAppleMusicArtists();
    await tick();
    check(calls.tokens === 1, `race library: the silent read is in flight (${calls.tokens})`);
    ctx.disconnectAppleMusic();
    d.release();
    const r = await pending;
    check(r == null, `race library: returns nothing (got ${JSON.stringify(r)})`);
    check(apple(calls).length === 0, `race library: zero Apple Music calls (${apple(calls).length})`);
    check(!("am_user_token" in store), "race library: am_user_token not restored");
    check(store.am_native_connected_v1 === "0", "race library: still disconnected");
  }
  // playlist: silent read in flight → DISCONNECT → resolve
  {
    const d = deferredPlugin("tokens");
    const { ctx, calls, store } = boot({ native: true, plugin: d.plugin });
    await ctx.connectAppleMusic();
    d.arm(); calls.fetches.length = 0;
    const pending = ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    await tick();
    check(calls.tokens === 1, `race playlist: the silent read is in flight (${calls.tokens})`);
    ctx.disconnectAppleMusic();
    d.release();
    const p = await pending;
    check(p && p.ok === false && p.reason === "not_connected", `race playlist: refuses as not connected (got ${JSON.stringify(p)})`);
    check(apple(calls).length === 0, `race playlist: zero Apple Music calls (${apple(calls).length})`);
    check(!apple(calls).some(f => f.method === "POST"), "race playlist: zero POSTs");
    check(!("am_user_token" in store), "race playlist: am_user_token not restored");
  }
  // CONNECT tap: authorize in flight → DISCONNECT → resolve
  {
    const d = deferredPlugin("authorize");
    const { ctx, calls, store } = boot({ native: true, plugin: d.plugin });
    d.arm();
    const pending = ctx.connectAppleMusic();
    await tick();
    check(calls.authorize === 1, `race authorize: the authorize is in flight (${calls.authorize})`);
    ctx.disconnectAppleMusic();
    d.release();
    const r = await pending;
    check(r.ok !== true, `race authorize: the stale authorize does not connect (got ${JSON.stringify(r)})`);
    check(!("am_user_token" in store) && store.am_native_connected_v1 === "0", "race authorize: no token stored, still disconnected");
    check(vm.runInContext("_amDevToken()", ctx) === bundled(ctx), "race authorize: native developer token not kept");
  }
  // control: re-CONNECT after the race works, and the playlist POST goes out
  {
    const d = deferredPlugin("tokens");
    const { ctx, calls, store } = boot({ native: true, plugin: d.plugin });
    await ctx.connectAppleMusic();
    d.arm();
    const pending = ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    await tick(); ctx.disconnectAppleMusic(); d.release(); await pending;
    const r = await ctx.connectAppleMusic();
    calls.fetches.length = 0;
    // the next silent read resolves immediately again
    const lib = ctx.fetchAppleMusicArtists();
    d.release(); await lib;
    const p = await ctx.createAppleMusicPlaylist({ saved: ["a1"] });
    check(r.ok === true && store.am_user_token === NATIVE_USER, "race control: re-CONNECT connects");
    check(apple(calls).some(f => f.url.includes("/me/library/artists")), "race control: the library read goes out after re-CONNECT");
    check(p && p.ok !== false && apple(calls).some(f => f.method === "POST" && f.url.includes("/me/library/playlists")), `race control: the playlist POST goes out after re-CONNECT (got ${JSON.stringify(p)})`);
  }
  console.log("  ✓ in-flight race: a read or authorize resolving after DISCONNECT stores nothing and sends nothing; re-CONNECT works");
}

if (failed) { console.log(`\n✗ ${failed} of ${checks} Apple Music native checks failed`); process.exit(1); }
console.log(`  ✓ ${checks} Apple Music native checks`);
