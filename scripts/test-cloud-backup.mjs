#!/usr/bin/env node
// Cloud backup: a device never overwrites a row it has not merged, a failed
// read or write is never called saved, every festival's saves are kept, and an
// un-save made on one device is not undone by another. Runs the real functions
// sliced from supabase.jsx against an in-memory user_data table.
//   node scripts/test-cloud-backup.mjs
//   node scripts/test-cloud-backup.mjs --self-test   each mutant must fail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../supabase.jsx", import.meta.url), "utf8");
const part = (src, sig) => { const i = src.indexOf(sig); assert.ok(i >= 0, `missing: ${sig}`); return src.slice(i, src.indexOf("\n}\n", i) + 3); };
const FNS = ["async function sbPush(", "async function _readCloudRow(", "async function _writeCloudRow(", "function _claimDevice(", "function _setAside(", "function _bringBack(", "function _claim(", "function _staleWrite(", "function _guardStorage(", "function _moveThings(", "function _claimTotem(", "function _dropTwicePhotos(", "function _mergeStored(", "function _restart(", "function _noRoom(", "function _cancelAlerts(", "function _alertIds(", "function _finishAppleName(", "function _dropSession(", "async function _keepTracking(", "function _stopTracking(", "function _withRoom(", "async function sbSignOut(", "async function sbDeleteAccount(", "function _unlinkedCount(", "function sbKeepUnlinked(", "function _moveKey(", "function _takeKey(", "function _readKey(", "function _putKey(", "function _isPersonal(", "function _accountMoments(", "function _openFestivalId(", "function _savedByFestival(",
  "function _readLocalSaved(", "async function sbMergeCloud(", "function _mergeCloudRow(", "function _localMarks(", "function _mark(",
  "function sbNoteSavedChange(", "function _savedMarks(", "function _fromOlderApp(", "function mergeCloudSaved(", "function _mergeFestival(", "function _mergeNotes(",
  "function _applyCloudRow(", "async function sbPushMoments(", "function _mergeCloudMoments(", "function _mergeMomentTombstones("];

function device(src, table, { fid = "fest-a", user = "u1", ls = {}, net = {}, lineup = null, sub = null, shared = null, photos = new Set() } = {}) {
  const store = shared || new Map(Object.entries(ls));
  class Storage { getItem(k) { return store.has(k) ? store.get(k) : null; } setItem(k, v) { store.set(k, String(v)); } removeItem(k) { store.delete(k); }
    key(i) { return [...store.keys()][i] ?? null; } get length() { return store.size; } }
  const localStorage = new Storage();
  const q = { select() { return q; }, eq(_, id) { q.id = id; return q; },
    async maybeSingle() { return net.read === false ? { data: null, error: { message: "timeout" } } : { data: structuredClone(table[q.id] || null), error: null }; },
    async insert(row) { await net.race?.(); if (net.write === false) return { error: { message: "offline" } }; if (table[row.user_id]) return { error: { code: "23505" } }; table[row.user_id] = structuredClone(row); return { error: null }; },
    // Like Postgres: only a row that still matches every condition is changed, and the changed rows come back.
    update(row) { const want = {}, u = { eq(k, v) { want[k] = v; return u; }, is(k, v) { want[k] = v; return u; }, async select() { await net.race?.();
      if (net.write === false) return { data: null, error: { message: "offline" } };
      const was = table[want.user_id]; if (!was || Object.entries(want).some(([k, v]) => was[k] !== v)) return { data: [], error: null };
      table[want.user_id] = { ...was, ...structuredClone(row) }; return { data: [{ user_id: want.user_id }], error: null }; } }; return u; } };
  const c = { console, structuredClone, localStorage, Storage, FESTIVAL_CONFIG: { id: fid }, setTimeout: (f) => setTimeout(f, 0), Event: class {},
    _sb: { from: () => q }, sbGetUser: async () => (user ? { id: user, identities: sub ? [{ identity_data: { sub } }] : [] } : null), _MOMENTS_SYNC_BUDGET: 2000000, MOMENT_REMOVED_KEY: "plursky_moment_removed_v1",
    _slimMomentsForSync: (m) => m, _readMomentTombstones: () => ({}), _dropRemovedMoments: (m) => ({ moments: m, dropped: 0 }) };
  if (lineup) c.savedInLineup = (ids) => ids.filter(id => lineup.includes(id));
  const page = { reloads: 0, cancelled: [], out: 0, said: [], named: [], tracking: null, disarmed: 0 };
  c.window = { FESTIVAL_CONFIG: c.FESTIVAL_CONFIG, dispatchEvent() {}, plurskyToast: (t) => page.said.push(t), location: { reload() { page.reloads++; } } };
  c.indexedDB = {}; c._totem = async (run) => { const o = (k) => ({ get result() { return photos.has(k) ? { id: k } : undefined; }, set onsuccess(f) { f(); } }); run({ get: o, put: (x) => photos.add(x.id), delete: (k) => photos.delete(k) }); };
  c._capLocalNotifications = () => ({ cancel: async ({ notifications }) => { page.cancelled.push(...notifications.map(n => n.id)); } });
  Object.assign(c._sb, { auth: { getUser: async () => ({ error: net.gone ? { code: net.gone } : null }), getSession: async () => ({ data: { session: user ? { user: { id: user }, access_token: "t" } : null } }),
    signOut: async () => { if (net.out === false) return { error: { message: "offline" } }; page.out++; return { error: null }; },
    updateUser: async ({ data }) => { if (net.out === false) return { error: {} }; page.named.push(data.full_name); return { error: null }; } } });
  Object.assign(c, { _dmDead: () => null, _dmAdopt: (s) => { if (s && s !== store.get("plursky_dm_secret_v1")) store.set("plursky_dm_secret_v1", s); }, _isDmSecret: (v) => /^[0-9a-f]{64}$/.test(v || ""),
    _dmSecret: () => { if (!store.get("plursky_dm_secret_v1")) store.set("plursky_dm_secret_v1", String(++secrets).padStart(64, "0")); return store.get("plursky_dm_secret_v1"); }, plurskyClaimProviderName: (n) => page.named.push("first:" + n),
    setTrackDrainNative: async () => { if (page.tracking) store.set("plursky_set_intervals_v1", page.tracking); page.tracking = null; },
    _setTrackNative: () => ({ disarm: async () => { page.disarmed++; page.tracking = null; } }) });
  Object.assign(c, { SUPABASE_URL: "https://x.test", SUPABASE_ANON: "k", fetch: async () => { const was = user in table || !net.gone; delete table[user]; return was && !net.gone ? { ok: true, json: async () => ({}) } : { ok: false, status: 401, json: async () => ({ error: "invalid_token" }) }; } });
  vm.createContext(c);
  vm.runInContext(src.slice(src.indexOf("const _STORAGE_KEY_CLASSES = {"), src.indexOf("// A data: or blob: URL is a picture's bytes")), c);
  const vars = src.match(/^(let _cloud\w+ = null;.*|const _notTheirChange = .*|const _MOMENT_TOMBSTONE_CAP = .*|const _unstored = .*|const _OWNER_KEY = .*|let _pageUser = .*|let _leaving = .*|let _namingApple = .*|let _twicePhotos = .*|const _APPLE_KEY = .*|let _noRoomSaid = .*|function (_storedKeys|_stillTheirs|_totemId|_asideKey|_rowTime|_freshList|_readMarks|sbQuietSaved|sbUseCloudState|sbMarkSaved|sbMarkRemoved)\(.*)$/gm);
  assert.ok(vars && vars.length === 24, "cloud state variables");
  vm.runInContext(vars.join("\n"), c);
  for (const f of FNS) vm.runInContext(part(src, f), c);
  assert.match(src, /\ntry \{ _guardStorage\(Storage\.prototype\); \} catch \{\}\n/); vm.runInContext("_guardStorage(Storage.prototype)", c);
  const get = (k) => JSON.parse(localStorage.getItem(k) || "null"), set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const app = { state: { saved: get(`${fid}_saved_v1`) || [] } };
  // app.jsx's effect: note the change, then store the list.
  const setSaved = (saved) => { c.sbNoteSavedChange(app.state.saved, saved); app.state = { ...app.state, saved }; if (!net.full) set(`${fid}_saved_v1`, saved); };
  c.sbUseCloudState((f) => Promise.resolve().then(() => setSaved(f(app.state).saved))); // React applies it after the caller is done
  return { c, app, get, page, store, photos,
    save: (id) => setSaved([...app.state.saved, id]),
    unsave: (id) => setSaved(app.state.saved.filter(x => x !== id)),
    note: (id, text) => { const { [id]: _, ...rest } = get("artist_notes_v1") || {}; set("artist_notes_v1", text ? { ...rest, [id]: text } : rest); c[text ? "sbMarkSaved" : "sbMarkRemoved"]("note:" + id); },
    set,
    reopen: (o = {}) => device(src, table, { fid, user, net, lineup, photos, ls: Object.fromEntries(store), ...o }),
    push: async () => { await wait(); const r = await c.sbPush(app.state.saved); await wait(); return r; } };
}
let secrets = 0;
const wait = () => new Promise(f => setTimeout(f, 5));
// The app before this: writes its own copy whole, no stamps.
const oldApp = (t, saved, notes = {}, removed = {}) => { const m = plain(t.u1.meta); t.u1 = { ...plain(t.u1), artist_ids: saved, notes, meta: { ...m, removed_at: removed }, updated_at: new Date().toISOString() }; };
const plain = (x) => JSON.parse(JSON.stringify(x));
const ROW = () => ({ user_id: "u1", artist_ids: ["k1", "k2"], notes: { k1: "front left" }, meta: { moments: { 1: [{ id: "m1" }] } }, updated_at: "2026-12-01T00:00:00Z" });
const cloud = (t) => plain(t.u1.artist_ids).sort();
const cloudOf = (t, u) => plain(t[u].artist_ids).sort();
const shown = (d) => plain(d.app.state.saved).sort();

async function run(src) {
  let t = { u1: ROW() };                                   // new browser, empty, signs in
  let d = device(src, t);
  assert.deepEqual(plain(await d.push()), { error: null });
  assert.deepEqual(cloud(t), ["k1", "k2"], "cloud saves survive a new browser");
  assert.deepEqual(plain(t.u1.notes), { k1: "front left" }, "and the notes");
  assert.equal(t.u1.meta.moments[1][0].id, "m1", "and the moments");
  assert.deepEqual(shown(d), ["k1", "k2"], "and reach the new browser");
  d.unsave("k2"); await d.push();                          // un-saving still propagates
  assert.deepEqual(cloud(t), ["k1"]);

  t = { u1: { ...ROW(), updated_at: null } };              // a row with no date: merged once, then written
  d = device(src, t);
  assert.deepEqual(plain(await Promise.race([d.push(), new Promise(f => setTimeout(f, 400, "never finished"))])), { error: null }, "an undated row does not hold the push up");
  assert.deepEqual(cloud(t), ["k1", "k2"]);

  t = { u1: ROW() }; const net = { read: false };          // one failed read
  d = device(src, t, { ls: { "fest-a_saved_v1": '["n1"]' }, net });
  assert.equal((await d.push()).error, "unread", "a failed read is reported");
  assert.deepEqual(plain(t.u1), ROW(), "and changes nothing in the cloud");
  net.read = true; await d.push();
  assert.deepEqual(cloud(t), ["k1", "k2", "n1"], "the next push merges");
  net.read = false; assert.ok((await d.push()).error); assert.equal(t.u1.meta.moments[1].length, 1, "a later failed read is safe too");
  net.read = true; net.write = false; assert.ok((await d.push()).error, "a failed write is reported");

  t = {};                                                  // two festivals, then a new phone
  d = device(src, t, { ls: { "fest-a_saved_v1": '["a1","a2"]' } }); await d.push();
  d = d.reopen({ fid: "fest-b" }); d.save("b9"); await d.push();
  assert.deepEqual(cloud(t), ["b9"], "one festival's list does not leak into another's");
  assert.deepEqual(plain(t.u1.meta.saved_by_festival), { "fest-a": ["a1", "a2"], "fest-b": ["b9"] });
  const other = device(src, t, { fid: "fest-c" }); await other.push();
  assert.deepEqual(other.get("fest-a_saved_v1"), ["a1", "a2"], "both come back on a new phone");
  assert.deepEqual(other.get("fest-b_saved_v1"), ["b9"]);
  assert.deepEqual(shown(other), [], "and the open festival stays its own");
  d = d.reopen({ fid: "fest-a" }); await d.push(); d.unsave("a2"); await d.push(); await other.push();
  assert.deepEqual(other.get("fest-a_saved_v1"), ["a1"], "an un-save reaches a festival that is not open");
  assert.deepEqual(plain(t.u1.meta.saved_by_festival["fest-a"]), ["a1"], "and is not undone from there");
  d = device(src, t, { user: null }); assert.equal((await d.push()).error, "signin");

  t = {};                                                  // two devices open at once
  const phone = device(src, t), web = device(src, t);
  phone.save("x"); phone.note("x", "old"); await phone.push(); await web.push();
  phone.save("y"); phone.note("x", "new"); await phone.push();
  web.save("z"); await web.push();
  assert.deepEqual(cloud(t), ["x", "y", "z"], "a device open since before does not overwrite newer saves");
  assert.equal(t.u1.notes.x, "new", "nor a newer note");
  assert.deepEqual(shown(web), ["x", "y", "z"], "and shows them");
  await phone.push(); phone.unsave("x"); await wait(); web.save("w"); await web.push();
  await phone.push(); await web.push();
  assert.deepEqual(cloud(t), ["w", "y", "z"], "an un-save survives a newer row from elsewhere");
  assert.deepEqual(shown(web), ["w", "y", "z"], "and reaches the other device");

  phone.unsave("w"); await phone.push(); await web.push(); web.save("w"); await web.push(); await phone.push();
  assert.deepEqual(shown(phone), ["w", "y", "z"], "saving it again wins over the older un-save");
  phone.note("x", ""); await phone.push(); await web.push();
  assert.equal(web.get("artist_notes_v1").x, undefined, "a cleared note is cleared elsewhere");

  phone.unsave("z"); await wait(); const late = device(src, t); await late.push(); // un-saved before a new device copied the row
  await phone.push(); await late.push();
  assert.ok(!cloud(t).includes("z"), "copying a save from the cloud is not saving it again"); phone.save("z"); await phone.push();

  web.note("y", "from the web"); await web.push();         // an older app opens and writes its own copy
  oldApp(t, ["z"]); await web.push();
  assert.equal(t.u1.notes.y, "from the web", "an older app's copy does not delete a note");
  assert.deepEqual(cloud(t), ["w", "y", "z"], "nor a save");

  web.note("y", "stage left"); await web.push();           // an older app edits a note it got from here
  oldApp(t, ["z"], { y: "stage left, by the tree" }); await web.push();
  assert.equal(t.u1.notes.y, "stage left, by the tree", "an older app's edit is kept");
  oldApp(t, ["z"], { y: "row 3" }); await web.push();
  assert.equal(t.u1.notes.y, "stage left, by the tree\nrow 3", "and when it is unclear which is newer, both are");

  t = {}; const one = device(src, t); one.save("a"); await one.push(); // two tabs share one storage
  const two = one.reopen(); await two.push(); one.save("x"); await one.push();
  two.set("plursky_saved_at_v1", one.get("plursky_saved_at_v1")); await two.c.sbMergeCloud({ id: "u1" }); await two.push();
  assert.deepEqual(cloud(t), ["a", "x"], "an idle tab does not remove another tab's save");
  await two.c.sbPush(["a"]);
  assert.deepEqual(cloud(t), ["a", "x"], "nor does a stale list");

  t = {}; const fast = device(src, t); fast.save("n"); await fast.push(); fast.note("n", "me"); // a note typed while a push is on its way
  const ask = fast.c.sbGetUser; let go; fast.c.sbGetUser = () => new Promise(f => { go = () => f({ id: "u1" }); });
  const sent = fast.c.sbPush(["n"]); await wait(); fast.c.sbGetUser = ask;
  fast.note("n", "meet at the rail"); go(); await sent; await wait();
  assert.equal(t.u1.notes.n, "meet at the rail", "text and stamp are read together");

  t = {}; d = device(src, t); d.save("f"); await d.push(); // no room to store the un-save, and a clock that was ahead
  const put = d.c.localStorage.setItem; d.c.localStorage.setItem = (k, v) => { if (/_at_v1$/.test(k)) throw new Error("quota"); put(k, v); };
  d.unsave("f"); await d.push(); assert.deepEqual(cloud(t), [], "an un-save sticks on a full phone");
  d = device(src, t, { ls: { "fest-a_saved_v1": '["c"]', plursky_saved_at_v1: '{"c":"2099-01-01T00:00:00.000Z"}' } });
  await d.push(); d.unsave("c"); await d.push(); assert.deepEqual(cloud(t), [], "and after a clock that was ahead");

  t = {}; const p = device(src, t); await p.push();        // two devices write at once
  const raceNet = {}, w = device(src, t, { net: raceNet }); await w.push();
  p.save("p1"); p.note("p1", "phone"); w.save("w1");
  raceNet.race = async () => { raceNet.race = null; await p.push(); };
  await w.push(); await p.reopen().push();
  assert.deepEqual(cloud(t), ["p1", "w1"], "the one that lost the race puts its saves back");
  assert.equal(t.u1.notes.p1, "phone");

  t = { u1: { ...ROW(), meta: { moments: { 1: [{ id: "m1" }, { id: "m2" }] } } } }; // storage full: the merge cannot be stored
  d = device(src, t, { ls: { plursky_moments_v1: '{"1":[{"id":"mine"}]}' } });
  const setItem = d.c.localStorage.setItem; d.c.localStorage.setItem = (k, v) => { if (k === "plursky_moments_v1") throw new Error("quota"); setItem(k, v); };
  await d.push(); assert.deepEqual(plain(t.u1.meta.moments[1]).map(m => m.id).sort(), ["m1", "m2", "mine"], "moments that did not fit here stay in the cloud");

  t = { u1: { ...ROW(), meta: { saved_at: { k1: "2026-11-01T00:00:00.000Z" } } }, u2: { ...ROW(), user_id: "u2", artist_ids: ["q"], notes: {} } }; // another account on this device
  d = device(src, t, { user: "u2" }); await d.push(); d.unsave("k1"); d.save("k1"); await wait(); d.unsave("k1"); d.note("k1", "theirs"); await d.push();
  d = d.reopen({ user: "u1" }); assert.equal((await d.push()).error, "switched"); assert.equal(d.page.reloads, 1, "a new account starts the page again");
  d = d.reopen(); await d.push();
  assert.ok(cloud(t).includes("k1"), "one account's un-save does not reach another's");
  assert.equal(t.u1.notes.k1, "front left", "nor its note");

  assert.deepEqual(shown(d), ["k1", "k2"], "the second account sees its own saves only");
  assert.deepEqual(plain(t.u1.meta.saved_by_festival), { "fest-a": ["k1", "k2"] }, "and backs up its own only");

  t = {}; d = device(src, t, { ls: { plursky_moments_v1: '{"1":[{"id":"hers"}]}', "fest-b_saved_v1": '["b1"]', plursky_pid: "p_1", plursky_plus_active: "1", onboarded: "v1" } });
  d.save("a1"); d.note("a1", "private"); await d.push(); const hers = plain(t.u1); // shared browser: u1 signs out with something unsent, u2 signs in
  d.save("a2"); d = d.reopen({ user: "u2" }); await d.push();
  assert.equal(t.u2, undefined, "nothing goes up while the page still holds the last account's data");
  d = d.reopen(); d.save("z1"); await d.push();
  assert.deepEqual(plain(t.u2.meta.saved_by_festival), { "fest-a": ["z1"] }, "the next account gets none of the last one's saves");
  assert.deepEqual([plain(t.u2.notes), t.u2.meta.moments, d.get("artist_notes_v1"), d.c.localStorage.getItem("plursky_pid")], [{}, undefined, null, null], "nor notes, Memories or name");
  assert.equal(d.c.localStorage.getItem("plursky_plus_active"), "1", "the phone's own purchase stays"); assert.equal(d.c.localStorage.getItem("onboarded"), "v1");
  assert.deepEqual(plain(t.u1), hers, "and the first account's backup is untouched");
  d = d.reopen({ user: "u1" }); await d.push(); d = d.reopen(); await d.push();
  assert.deepEqual(plain(t.u1.meta.saved_by_festival), { "fest-a": ["a1", "a2"], "fest-b": ["b1"] }, "the first account comes back to everything, unsent saves too");
  assert.equal(t.u1.meta.moments[1][0].id, "hers"); assert.equal(d.c.localStorage.getItem("plursky_pid"), "p_1");
  assert.ok([...d.store.keys()].some(k => k.startsWith("plursky_aside_v1~u2~")) && ![...d.store.keys()].some(k => k.startsWith("plursky_aside_v1~u1~")));

  d = d.reopen({ user: "u2" }); const before = JSON.stringify([...d.store].sort()), roomy = d.c.localStorage.setItem; let left = 3; // the phone fills up half way through
  d.c.localStorage.setItem = (k, v) => { if (k.startsWith("plursky_aside_v1~") && left-- <= 0) throw new Error("quota"); roomy(k, v); };
  assert.equal((await d.push()).error, "full"); assert.equal(JSON.stringify([...d.store].sort()), before, "no room to set things aside: nothing moves, nothing syncs");
  await wait(); assert.equal(d.page.out, 1, "and the new account is signed out again"); assert.match(d.page.said.join(), /storage is full/);
  const tab = d.reopen({ user: "u1" }); tab.c.sbGetUser = async () => ({ id: "u2" }); tab.set("plursky_cloud_user_v1", "u2"); // changed in another tab
  assert.equal((await tab.push()).error, "switched", "a page still showing the last account sends nothing"); assert.equal(tab.page.reloads, 1);

  t = {}; d = device(src, t, { ls: { "fest-b_saved_v1": '["b1"]', plursky_pid: "p_1", plursky_moments_v1: '{"1":[{"id":"m1"}]}', reminders_v1: '[{"id":"a1","notifId":7}]', plursky_set_tracking_v2: '{"fest-a":"on"}' } });
  d.save("a1"); await d.push(); d.save("late"); await d.c.sbSignOut(); // signs out with one save unsent
  assert.deepEqual([d.page.reloads, d.page.cancelled], [1, [7]], "signing out starts the page again and stops the person's alerts");
  assert.ok(![...d.store.keys()].some(k => /_saved_v1$|^plursky_(moments|pid|set_tracking|cloud_user)/.test(k)), "and leaves nothing of theirs in view");
  d = d.reopen({ user: null }); d.save("free"); d.set("plursky_moments_v1", { 1: [{ id: "m2" }] }); d.set("plursky_pid", "p_2"); // used signed out
  const left2 = Object.fromEntries(d.store); // from here, two endings
  d = d.reopen({ user: "u2" }); await d.push();
  assert.deepEqual([cloudOf(t, "u2"), d.page.reloads], [["free"], 0], "what was saved signed out goes to whoever signs in next");
  await d.c.sbDeleteAccount(); assert.equal(d.get("plursky_moments_v1")[1][0].id, "m2", "deleting an account leaves its Memories on the phone");
  assert.equal(d.c.localStorage.getItem("plursky_pid"), null, "but not who they were");
  d = d.reopen({ user: "u1" }); await d.push(); d = d.reopen(); await d.push(); // the first account, after another was deleted here
  assert.deepEqual(cloud(t), ["a1", "late"], "the first account's saves come back even so"); assert.deepEqual(plain(t.u1.meta.moments[1]).map(m => m.id), ["m1"]);
  assert.equal(d.c._unlinkedCount(), 1); d.c.sbKeepUnlinked(); await d.push(); assert.deepEqual(plain(t.u1.meta.moments[1]).map(m => m.id).sort(), ["m1", "m2"], "leftover Memories join when the person says so");
  d = device(src, t, { ls: left2, user: "u1" }); await d.push(); d = d.reopen(); await d.push(); // the other ending: the same person comes back
  assert.deepEqual(cloud(t), ["a1", "free", "late"], "signing in again joins both"); assert.equal(d.c.localStorage.getItem("plursky_pid"), "p_1", "under their own id");
  assert.deepEqual(d.get("fest-b_saved_v1"), ["b1"]); assert.deepEqual(d.get("plursky_set_tracking_v2"), { "fest-a": "on" });
  net.read = net.write = true; const dead = { out: false }; d = device(src, t, { net: dead, ls: { "fest-a_saved_v1": '["k"]', plursky_cloud_user_v1: '"u1"' } }); // no connection
  assert.ok((await d.c.sbSignOut()).error); assert.deepEqual(d.get("fest-a_saved_v1"), ["k"], "a sign-out that failed moves nothing");
  t = {}; d = device(src, t, { ls: { "fest-a_saved_v1": '["k"]', weather_cache: "x" } }); const fits = d.c.localStorage.setItem; // full before the first sign-in
  d.c.localStorage.setItem = (k, v) => { if (k === "plursky_cloud_user_v1") throw new Error("quota"); fits(k, v); };
  assert.equal((await d.push()).error, "full"); assert.match(d.page.said.join(), /storage is full/); assert.deepEqual(t, {}, "no backup when the phone cannot record whose it is");
  d.c.localStorage.setItem = (k, v) => { if (d.store.has("weather_cache")) throw new Error("quota"); fits(k, v); };
  assert.deepEqual(plain(await d.push()), { error: null }, "what can be fetched again makes room");

  t = {}; const p1 = device(src, t), p2 = device(src, t); await p1.push(); await p2.push(); // one account, two phones
  const mine = t.u1.meta.dm_secret; assert.match(mine, /^[0-9]{64}$/); assert.deepEqual([p1, p2].map(x => x.store.get("plursky_dm_secret_v1")), [mine, mine], "both phones end up with the account's message secret");
  await p1.c.sbSignOut(); assert.equal(p1.store.get("plursky_dm_secret_v1"), undefined, "and it goes away with the account");

  // Two people, one phone, second review.
  const A = { "fest-a_saved_v1": '["a1"]', plursky_attended_v2: '{"edc":{"1":["x","y"],"2":["z"]}}', plursky_scan_seen_v1: '["ph1"]', plursky_cloud_user_v1: '"u1"' };
  t = {}; d = device(src, t, { ls: A }); d.page.tracking = '{"edc":{"runs":[1]}}'; await d.c.sbSignOut();
  assert.deepEqual([d.get("plursky_scan_seen_v1"), d.get("plursky_set_intervals_v1"), d.page.tracking], [null, null, null], "photos already scanned and places not yet read go away with their owner");
  d = d.reopen({ user: null }); d.set("plursky_attended_v2", { edc: { 1: ["n"] } }); d = d.reopen({ user: "u1" }); await d.push();
  assert.deepEqual(d.get("plursky_attended_v2"), { edc: { 1: ["x", "y", "n"], 2: ["z"] } }, "attendance joins, night by night"); assert.deepEqual(d.get("plursky_set_intervals_v1"), { edc: { runs: [1] } });
  d = device(src, t, { ls: A, user: "u2" }); d.page.tracking = "{}"; assert.equal((await d.push()).error, "switched"); assert.equal(d.page.disarmed, 1, "someone else signing in never gets the places");
  d.save("late tap"); assert.equal(d.get("fest-a_saved_v1"), null, "a tap before the page restarts is not the new account's");
  d = device(src, t, { ls: A, user: null }); await d.c.sbSignOut(); assert.equal(d.get("fest-a_saved_v1"), null, "signing out works when the session had already run out");
  d = device(src, t, { ls: A }); const store1 = d.c.localStorage.setItem; d.c.localStorage.setItem = (k, v) => { if (k.startsWith("plursky_aside")) throw new Error("quota"); store1(k, v); };
  assert.equal((await d.c.sbSignOut()).error, "full", "and says so when things could not be put away"); assert.deepEqual(d.get("fest-a_saved_v1"), ["a1"]);
  t = {}; const tabs = new Map([["fest-a_saved_v1", '["a1"]']]), tabA = device(src, t, { shared: tabs }), tabB = device(src, t, { shared: tabs, user: "u2" }), tabE = device(src, t, { shared: tabs, user: "u2" }); // two tabs, opened signed out
  await tabA.push(); await tabA.c.sbSignOut(); const tabC = device(src, t, { shared: tabs, user: "u2" }); await tabC.push();
  assert.equal((await tabE.push()).error, "switched"); assert.deepEqual(cloudOf(t, "u2"), [], "an old tab backs up nothing, even with no tap");
  tabB.save("b1"); assert.equal((await tabB.push()).error, "switched", "a tab opened before anyone signed in does not send what it still shows"); assert.deepEqual(cloudOf(t, "u2"), []);
  assert.equal(tabs.get("fest-a_saved_v1") ?? "[]", "[]", "nor leave it where the next page reads"); const tabD = device(src, t, { shared: tabs, user: "u2" }); await tabD.push(); assert.deepEqual(cloudOf(t, "u2"), []);

  // Third review.
  const shot = (id, h) => ({ id, _contentSha256: h });
  d = device(src, t = {}, { ls: { plursky_moments_v1: JSON.stringify({ 1: [{ ...shot("m1", "h1"), photoId: "p_m1", artistId: "hand" }, { ...shot("m2", "h7"), photoId: "p_m2", artistId: "old", needsRetag: true }] }), spotify_profile: '{"id":"S1","name":"One"}', spotify_token: "T1" }, photos: new Set(["crew_totem", "p_m1", "p_m2", "p_m7", "p_m9"]) });
  await d.push(); assert.ok(d.photos.has("crew_totem~u1") && !d.photos.has("crew_totem"), "a crew photo picked signed out becomes theirs"); d.save("s1");
  await d.c.sbSignOut(); assert.equal(d.page.disarmed, 1, "signing out stops the tracking session");
  for (const [k, v] of [["plursky_moments_v1", { 1: [shot("m1", "h1")] }], ["plursky_attended_v2", { x: {} }], ["artist_notes_v1", { a: "n" }], ["plursky_set_intervals_v1", {}]]) { d.set(k, v); assert.equal(d.get(k), null, "a running import or a late read writes nothing: " + k); }
  d.set("plursky_lineup_view", "grid"); assert.equal(d.get("plursky_lineup_view"), "grid", "other settings still save");
  d = d.reopen({ user: null }); d.set("plursky_moments_v1", { 1: [{ ...shot("m9", "h1"), photoId: "p_m9", artistId: "guess", autoTagged: true, tagSource: "exif", note: "wow" }, { ...shot("m7", "h7"), photoId: "p_m7", artistId: "mine", autoTagged: false, tagSource: "manual" }, shot("m10", "h2")] }); d.set("spotify_profile", { id: "S2", email: "two" }); d.store.set("spotify_token", "T2");
  d.photos.add("crew_totem");
  d = d.reopen({ user: "u1" }); await d.push(); const joined = Object.fromEntries(d.get("plursky_moments_v1")[1].map(m => [m.id, m])); assert.deepEqual(Object.keys(joined).sort(), ["m1", "m10", "m2"], "a photo scanned twice is there once");
  assert.deepEqual([joined.m1.artistId, joined.m1.note, joined.m1.photoId], ["hand", "wow", "p_m1"], "with what was added since, and no guess over an earlier tag"); assert.deepEqual([joined.m2.artistId, joined.m2.tagSource], ["mine", "manual"], "a tag made by hand is kept");
  assert.deepEqual([...d.photos].filter(k => k.startsWith("p_")).sort(), ["p_m1", "p_m2"], "the spare files go");
  const puts = []; d = d.reopen({ user: "u1" }); d.photos.add("crew_totem"); const add = d.photos.add.bind(d.photos); d.photos.add = (k) => { puts.push(k); return add(k); }; vm.runInContext("_pageUser", d.c); await d.c._claimTotem(); assert.deepEqual([puts, d.photos.has("crew_totem")], [[], false], "their own crew photo is not replaced");
  assert.deepEqual([d.get("spotify_profile"), d.store.get("spotify_token")], [{ id: "S1", name: "One" }, "T1"], "one Spotify account, not half of each");
  d = device(src, {}, { ls: { "fest-a_saved_v1": '["a1"]', plursky_cloud_user_v1: '"u1"', "plursky_aside_v1~u1~fest-a_saved_v1~": '["old"]' } }); await d.push(); d.save("tap"); // left over from a move cut short
  assert.deepEqual(d.get("fest-a_saved_v1").sort(), ["a1", "old"], "what just came back is not written over before the restart");
  const noOwner = (o) => { const x = device(src, {}, o), real = x.c.localStorage.setItem.bind(x.c.localStorage); x.c.localStorage.setItem = (k, v) => { if (k === "plursky_cloud_user_v1") throw new Error("quota"); real(k, v); }; return x; };
  d = noOwner({ ls: { "fest-a_saved_v1": '["a1"]' } }); await d.push(); await d.c.sbSignOut(); assert.equal(d.get("fest-a_saved_v1"), null, "signing out still puts things away when the phone was too full to say whose they are");
  d = noOwner({ ls: { "fest-a_saved_v1": '["a1"]' } }); await d.push(); await d.c.sbDeleteAccount(); assert.equal(d.store.size, 0, "and deleting still clears them");
  d = device(src, {}, { ls: A, net: { gone: "user_not_found" } }); assert.equal((await d.c.sbDeleteAccount()).error, null, "a delete whose answer was lost finishes on the next try"); assert.equal(d.get("fest-a_saved_v1"), null);
  d = device(src, {}, { ls: A, net: { gone: "bad_jwt" } }); assert.ok((await d.c.sbDeleteAccount()).error); assert.deepEqual(d.get("fest-a_saved_v1"), ["a1"], "any other refusal deletes nothing");
  d = device(src, {}, { sub: "apple1" }); vm.runInContext('_appleWho = { user: "apple1", given: "Ann" }', d.c); await d.push(); assert.deepEqual(d.page.named, ["first:Ann", "Ann"], "Apple's name is used even when it could not be stored");

  d = device(src, t, { ls: { ...A, "sb-x-auth-token": "s", plursky_moments_v1: '{"1":[{"id":"m1"}]}' }, net: { out: false } }); await d.c.sbDeleteAccount(); // the connection drops as the account goes
  assert.deepEqual([...d.store.keys()].sort(), ["plursky_moments_unlinked_v1", "plursky_moments_v1", "plursky_scan_seen_v1"], "a deleted account leaves Memories and nothing else, sign-in included");
  const named = { plursky_apple_pending_v1: '{"user":"apple1","given":"Ann","family":"Lee"}' };
  d = device(src, {}, { ls: named, sub: "apple2" }); await d.push(); assert.deepEqual(d.page.named, [], "a name waits for its own Apple account");
  d = d.reopen({ user: "u5", sub: "apple1" }); await d.push(); assert.equal(d.page.reloads, 1); assert.deepEqual(d.page.named, []);
  d = d.reopen({ user: "u5", sub: "apple1" }); await d.push(); assert.deepEqual([d.page.named, d.get("plursky_apple_pending_v1")], [["first:Ann", "Ann Lee"], null], "and is used once, after the page restarts");

  t = {}; d = device(src, t, { ls: { plursky_moments_v1: '{"1":[{"id":"left"},{"id":"new"}]}', plursky_moments_unlinked_v1: '["left"]' } }); await d.push();
  assert.deepEqual(plain(t.u1.meta.moments[1]).map(m => m.id), ["new"], "a deleted account's Memories are not backed up to the next one");

  for (const gone of ["2026-11-20T00:00:00.000Z", "2026-12-01T00:00:00.000Z", "2026-12-10T00:00:00.000Z"]) { // before, at and after the row's own time
  t = { u1: { ...ROW(), artist_ids: [], meta: { removed_at: { k1: gone }, saved_by_festival: { "fest-a": [] }, sorted_at: "2026-12-01T00:00:00Z" } } };
  d = device(src, t, { ls: { "fest-a_saved_v1": '["k1"]' } }); await d.push(); await d.push(); // saved before saves had times; removed elsewhere, once
  assert.deepEqual([cloud(t), shown(d)], [["k1"], ["k1"]], "a save with no time beats a removal in the cloud"); }

  t = {}; const q1 = device(src, t); await q1.push(); const slow = {}, q2 = device(src, t, { net: slow }); await q2.push(); // both have read the same row
  q1.save("one"); q2.save("two"); slow.race = async () => { slow.race = null; await q1.push(); };
  assert.deepEqual(plain(await q2.push()), { error: null }); assert.deepEqual(cloud(t), ["one", "two"], "the later writer keeps the earlier one's save, with no help from that device");
  t = {}; const f2 = {}, n1 = device(src, t), n2 = device(src, t, { net: f2 }); n1.save("one"); n2.save("two"); // the same, on an account's first two writes
  f2.race = async () => { f2.race = null; await n1.push(); };
  assert.deepEqual(plain(await n2.push()), { error: null }); assert.deepEqual(cloud(t), ["one", "two"]);

  t = { u1: { ...ROW(), artist_ids: ["o1"] } }; d = device(src, t, { ls: { "fest-b_saved_v1": '["s1"]', plursky_removed_at_v1: '{"s1":"2026-10-01T00:00:00.000Z"}' } });
  await d.push(); assert.deepEqual(plain(t.u1.meta.saved_by_festival["fest-b"]), ["s1"], "a save an old removal mark was left on stays");

  t = { u1: { ...ROW(), artist_ids: ["a1", "b1"] } };      // a list from before the festival was recorded
  d = device(src, t, { fid: "fest-a", lineup: ["a1", "a2"] }); await d.push();
  assert.deepEqual(shown(d), ["a1"], "the open festival takes only its own artists");
  d = d.reopen({ fid: "fest-b", lineup: ["b1"] }); await d.push();
  assert.deepEqual(shown(d), ["b1"], "and the rest is kept for theirs");
  t.u1 = { ...plain(t.u1), artist_ids: ["a1", "a2"], updated_at: new Date().toISOString() }; // an older app writes next
  await d.push();
  assert.deepEqual(shown(d), ["b1"], "an older app's list is not taken for this festival's");
  d = d.reopen({ fid: "fest-a", lineup: ["a1", "a2"] }); await d.push();
  assert.deepEqual(shown(d), ["a1", "a2"], "and is still there for its own");
}
await run(SRC); console.log("ok: cloud backup keeps what it holds");
if (process.argv.includes("--self-test")) {
  const mutants = {
    "undated row merged for ever": ["(row && Date.parse(row.updated_at)) || 0;", "row ? Date.parse(row.updated_at) : 0;"],
    "push before merging": ["  if (_mergeCloudRow(user, read.row)) return _cloudPush;\n", ""],
    "failed read ignored in push": ['  if (read.error) return { error: "unread" };\n', ""],
    "failed write hidden": ['  if (wrote !== "ok") return { error: "failed" };\n', ""],
    "newer row not noticed": [" && _cloudSeen.at === at)", ")"],
    "other festivals not restored": ["if (fid !== open) try", "if (false) try"],
    "write drops what the cloud adds": ["_mergeFestival(lists[fid], server, fid, marks);", "lists[fid] || _mergeFestival([], server, fid, marks);"],
    "un-save marks ignored": ["return !gone || savedAt[id] >= gone", "return true || savedAt[id] >= gone"],
    "saving again ignored": ["return !gone || savedAt[id] >= gone", "return !gone"],
    "merged lists marked as their own": ["_notTheirChange.has(after)", "false"],
    "older note wins": ["mine > theirs || (mine && mine === theirs && a > b)", "true"],
    "older app's note edit lost": ["mine && _fromOlderApp(cloud)", "false"],
    "mark lost on a full phone": ["_unstored[kind][id] = new Date", "new Date"],
    "clock not caught up": ["Math.max(Date.now(), last + 1)", "Date.now()"],
    "cleared note returns": ["    if (marks.removed[k] && !(marks.saved[k] >= marks.removed[k])) continue;\n", ""],
    "missing note read as cleared": ["new Set([...Object.keys(there), ...Object.keys(here)])", "Object.keys(there)"],
    "moments replaced": ["_mergeCloudMoments(here, serverMeta.moments, momentRemoved).local", "here"],
    "another account's data kept": ["    if (!_setAside(owner)) { _noRoom(); return false; }\n", ""],
    "set aside, never given back": ["_storedKeys().filter(k => k.startsWith(prefix))", "[]"],
    "come back only on a switch": ["if (_bringBack(userId) || ", "if ((owner && owner !== userId && _bringBack(userId)) || "],
    "each phone keeps its own message secret": ["_isDmSecret(serverMeta.dm_secret) && serverMeta.dm_secret !== _dmDead() ? serverMeta.dm_secret : _dmSecret()", "_dmSecret()", "  _dmAdopt(cloud.meta?.dm_secret);\n", ""],
    "attendance joined one level deep": ["out[k] = join(x[k], y[k]);", "if (Array.isArray(x[k])) out[k] = join(x[k], y[k]);"],
    "old screens still write": ["  if (_leaving) return true;\n", ""],
    "a stale tab writes": ["  if ((_readMarks(_OWNER_KEY) || null) === _pageUser) return false;\n  _restart();\n  return true;", "  return false;"],
    "scanned photos doubled": ["      if (!kept) return true;\n", "      return true;\n"],
    "guess over a tag": ["(v && !kept[k])", "v"],
    "crew photo replaced": ["if (!mine.result) s.put", "s.put"],
    "hand tag lost": ["const byHand = m.tagSource && m.autoTagged === false", "const byHand = false"],
    "spare files kept": ["_restart(_dropTwicePhotos())", "_restart()"],
    "Spotify accounts mixed": ["if (key.startsWith(\"spotify_\")) return", "if (false) return"],
    "no owner, nothing put away": ["_readMarks(_OWNER_KEY) || user?.id;", "_readMarks(_OWNER_KEY);"],
    "no owner, nothing deleted": ["if (!owner || owner === session.user?.id) {", "if (owner === session.user?.id) {"],
    "lost answer never finishes": ['.error?.code === "user_not_found"', ".error?.code === 1"],
    "any refusal counts as deleted": ['.error?.code === "user_not_found"', ".error"],
    "tracking goes on after sign-out": ["return { error: \"full\" };\n  _stopTracking();\n", "return { error: \"full\" };\n"],
    "unstored Apple name lost": ["_appleWho || _readMarks(_APPLE_KEY)", "_readMarks(_APPLE_KEY)"],
    "crew photo left for the next person": ["_pageUser = userId; _claimTotem();", "_pageUser = userId;"],
    "tab from before anyone signed in": ["  if (owner !== _pageUser) { _restart(); return false; }\n", ""],
    "session kept when offline": ["    _dropSession();\n    const owner", "    const owner"],
    "places left for the next person": ["    _stopTracking();\n  }", "  }"],
    "places lost at sign-out": ["  await _keepTracking();\n", ""],
    "scanned photos stay scanned": [', "plursky_scan_seen_v1", "am_native', ', "am_native'],
    "expired session signs out nothing": ["if (!owner || (user && user.id !== owner))", "if (!owner || !user || user.id !== owner)"],
    "full sign-out not said": ['if (!_moveThings(() => _setAside(owner))) return { error: "full" };', "if (!_moveThings(() => _setAside(owner))) return { error: null };"],
    "attendance outlives the account": ["|| (_isPersonal(k) && ![", "|| (_isPersonal(k) && k !== \"plursky_attended_v2\" && !["],
    "anyone gets the Apple name": [".includes(who.user)) return;", ".includes(who.user)) {}"],
    "signed-out saves lost on return": ["here === null ? null : _mergeStored(own, _readKey(k), here, true)", "null"],
    "signed-out work kept under the old account": ["  localStorage.removeItem(_OWNER_KEY);\n  _restart();", "  _restart();"],
    "owner not recorded": ["!_withRoom(() => _putKey(_OWNER_KEY, JSON.stringify(userId)))) {", "!_withRoom(() => _putKey(_OWNER_KEY, JSON.stringify(userId))) && false) {", "return _readMarks(_OWNER_KEY) === userId;", "return (_readMarks(_OWNER_KEY) || userId) === userId;"],
    "alerts keep going": ["  _cancelAlerts(alerts);\n", ""],
    "new account stays on a full phone": ["{ _noRoom(); return false; }", "return false;"],
    "full phone loses half": ["for (const [from, was, old] of done.reverse())", "for (const [from, was, old] of [])"],
    "page keeps the last account": [" || (owner && owner !== userId)) {", ") {"],
    "deleted account's Memories go up": ["arr.filter(m => !skip.has(m?.id))", "arr"],
    "save with no time loses": ["saved[id] = removed[id] > now ? removed[id] : now;", "if (removed[id]) saved[id] = removed[id];"],
    "row overwritten whatever it holds": ['same.eq("updated_at", was.updated_at)', "same"],
    "first write not retried": ['error.code === "23505" ? "raced" : "failed"', '"failed"'],
    "lost race not retried": ["return tries < 4 ? sbPush(artistIds, tries + 1) : { error: \"failed\" };", "return { error: null };"],
    "old list claimed by any festival": ['typeof savedInLineup === "function" ? savedInLineup(ids) : ids', "ids"],
    "note read before the wait": ["async function sbPush(artistIds, tries = 0) {\n", 'async function sbPush(artistIds, tries = 0) {\n  const early = _readMarks("artist_notes_v1");\n', '_mergeNotes(_readMarks("artist_notes_v1"), server', "_mergeNotes(early, server"],
    "old list dropped": ["  if (unsorted.length) row.meta.unsorted_saved = unsorted;\n", ""],
    "old app's list trusted": ["return !(at && Date.parse(at) === Date.parse(cloud.updated_at));", "return !at;"],
  };
  // Each run is on its own and mostly waits, so they go eight at a time. The code
  // as it is runs among them, and must still pass, or a break could look caught
  // only because the others got in its way.
  const jobs = Object.entries(mutants).map(([name, pairs]) => {
    let m = SRC;
    for (let i = 0; i < pairs.length; i += 2) { assert.equal(m.split(pairs[i]).length, 2, "mutant does not apply once: " + name); m = m.replace(pairs[i], () => pairs[i + 1]); }
    return async () => {
      let failed = false; try { await run(m); } catch { failed = true; }
      assert.ok(failed, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
    };
  });
  for (let i = 0; i <= jobs.length; i += 13) jobs.splice(i, 0, () => run(SRC));
  await Promise.all(Array.from({ length: 8 }, async () => { for (let job; (job = jobs.shift());) await job(); }));
}
process.exit(0); // the caught "for ever" mutant is still going round
