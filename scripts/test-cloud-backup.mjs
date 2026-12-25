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
const FNS = ["async function sbPush(", "async function _readCloudRow(", "function _openFestivalId(", "function _savedByFestival(",
  "function _readLocalSaved(", "async function sbMergeCloud(", "function _mergeCloudRow(", "function _localMarks(", "function _mark(",
  "function sbNoteSavedChange(", "function _savedMarks(", "function _fromOlderApp(", "function mergeCloudSaved(", "function _mergeFestival(", "function _mergeNotes(",
  "function _applyCloudRow(", "async function sbPushMoments(", "function _mergeCloudMoments(", "function _mergeMomentTombstones("];

function device(src, table, { fid = "fest-a", user = "u1", ls = {}, net = {}, lineup = null } = {}) {
  const store = new Map(Object.entries(ls));
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  const q = { select() { return q; }, eq(_, id) { q.id = id; return q; },
    async maybeSingle() { return net.read === false ? { data: null, error: { message: "timeout" } } : { data: structuredClone(table[q.id] || null), error: null }; },
    async upsert(row) { await net.race?.(); if (net.write === false) return { error: { message: "offline" } }; table[row.user_id] = structuredClone(row); return { error: null }; } };
  const c = { console, structuredClone, localStorage, FESTIVAL_CONFIG: { id: fid }, setTimeout: (f) => setTimeout(f, 0), Event: class {},
    _sb: { from: () => q }, sbGetUser: async () => (user ? { id: user } : null), _MOMENTS_SYNC_BUDGET: 2000000, MOMENT_REMOVED_KEY: "plursky_moment_removed_v1",
    _slimMomentsForSync: (m) => m, _readMomentTombstones: () => ({}), _dropRemovedMoments: (m) => ({ moments: m, dropped: 0 }) };
  if (lineup) c.savedInLineup = (ids) => ids.filter(id => lineup.includes(id));
  c.window = { FESTIVAL_CONFIG: c.FESTIVAL_CONFIG, dispatchEvent() {} };
  vm.createContext(c);
  const vars = src.match(/^(let _cloud\w+ = null;.*|const _notTheirChange = .*|const _MOMENT_TOMBSTONE_CAP = .*|const _unstored = .*|function (_rowTime|_freshList|_readMarks|sbQuietSaved|sbUseCloudState|sbMarkSaved|sbMarkRemoved)\(.*)$/gm);
  assert.ok(vars && vars.length === 13, "cloud state variables");
  vm.runInContext(vars.join("\n"), c);
  for (const f of FNS) vm.runInContext(part(src, f), c);
  const get = (k) => JSON.parse(localStorage.getItem(k) || "null"), set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const app = { state: { saved: get(`${fid}_saved_v1`) || [] } };
  // app.jsx's effect: note the change, then store the list.
  const setSaved = (saved) => { c.sbNoteSavedChange(app.state.saved, saved); app.state = { ...app.state, saved }; if (!net.full) set(`${fid}_saved_v1`, saved); };
  c.sbUseCloudState((f) => Promise.resolve().then(() => setSaved(f(app.state).saved))); // React applies it after the caller is done
  return { c, app, get,
    save: (id) => setSaved([...app.state.saved, id]),
    unsave: (id) => setSaved(app.state.saved.filter(x => x !== id)),
    note: (id, text) => { const { [id]: _, ...rest } = get("artist_notes_v1") || {}; set("artist_notes_v1", text ? { ...rest, [id]: text } : rest); c[text ? "sbMarkSaved" : "sbMarkRemoved"]("note:" + id); },
    set,
    reopen: (o = {}) => device(src, table, { fid, user, net, lineup, ls: Object.fromEntries(store), ...o }),
    push: async () => { await wait(); const r = await c.sbPush(app.state.saved); await wait(); return r; } };
}
const wait = () => new Promise(f => setTimeout(f, 5));
// The app before this: writes its own copy whole, no stamps.
const oldApp = (t, saved, notes = {}, removed = {}) => { const m = plain(t.u1.meta); t.u1 = { ...plain(t.u1), artist_ids: saved, notes, meta: { ...m, removed_at: removed }, updated_at: new Date().toISOString() }; };
const plain = (x) => JSON.parse(JSON.stringify(x));
const ROW = () => ({ user_id: "u1", artist_ids: ["k1", "k2"], notes: { k1: "front left" }, meta: { moments: { 1: [{ id: "m1" }] } }, updated_at: "2026-12-01T00:00:00Z" });
const cloud = (t) => plain(t.u1.artist_ids).sort();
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
  assert.ok((await d.push()).error, "a failed read is reported");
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
  await d.reopen({ user: "u1" }).push();
  assert.ok(cloud(t).includes("k1"), "one account's un-save does not reach another's");
  assert.equal(t.u1.notes.k1, "front left", "nor its note");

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
    "failed write hidden": ['  if (error) return { error: "failed" };\n', ""],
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
    "another account's marks used": ["other && other !== userId ? { removed: {}, saved: {} } : _localMarks()", "_localMarks()"],
    "old removal mark trusted": ["if (removed[id]) saved[id] = removed[id];", ""],
    "old list claimed by any festival": ['typeof savedInLineup === "function" ? savedInLineup(ids) : ids', "ids"],
    "note read before the wait": ["async function sbPush(artistIds) {\n", 'async function sbPush(artistIds) {\n  const early = _readMarks("artist_notes_v1");\n', '_mergeNotes(_readMarks("artist_notes_v1"), server', "_mergeNotes(early, server"],
    "old list dropped": ["  if (unsorted.length) row.meta.unsorted_saved = unsorted;\n", ""],
    "old app's list trusted": ["return !(at && Date.parse(at) === Date.parse(cloud.updated_at));", "return !at;"],
  };
  for (const [name, pairs] of Object.entries(mutants)) {
    let m = SRC;
    for (let i = 0; i < pairs.length; i += 2) { assert.equal(m.split(pairs[i]).length, 2, "mutant does not apply once: " + name); m = m.replace(pairs[i], () => pairs[i + 1]); }
    let failed = false; try { await run(m); } catch { failed = true; }
    assert.ok(failed, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
  }
}
process.exit(0); // the caught "for ever" mutant is still going round
