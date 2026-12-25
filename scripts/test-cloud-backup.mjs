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
  "function _readLocalSaved(", "async function sbMergeCloud(", "function _mergeCloudRow(", "function _unsortedSaved(", "function _cloudBase(",
  "function _setCloudBase(", "function _mergeNotes(", "function _notRemoved(", "function mergeCloudSaved(", "function _cloudSavedFor(",
  "function _applyCloudRow(", "async function sbPushMoments(", "function _mergeCloudMoments("];

function device(src, table, { fid = "fest-a", user = "u1", ls = {}, net = {}, lineup = null } = {}) {
  const store = new Map(Object.entries(ls));
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  const q = { select() { return q; }, eq(_, id) { q.id = id; return q; },
    async maybeSingle() { return net.read === false ? { data: null, error: { message: "timeout" } } : { data: structuredClone(table[q.id] || null), error: null }; },
    async upsert(row) { if (net.write === false) return { error: { message: "offline" } }; table[row.user_id] = structuredClone(row); return { error: null }; } };
  const c = { console, structuredClone, localStorage, FESTIVAL_CONFIG: { id: fid }, setTimeout: (f) => setTimeout(f, 0), Event: class {},
    _sb: { from: () => q }, sbGetUser: async () => (user ? { id: user } : null), _MOMENTS_SYNC_BUDGET: 2000000, MOMENT_REMOVED_KEY: "plursky_moment_removed_v1",
    _slimMomentsForSync: (m) => m, _readMomentTombstones: () => ({}), _mergeMomentTombstones: (a) => ({ ...(a || {}) }), _dropRemovedMoments: (m) => ({ moments: m, dropped: 0 }) };
  if (lineup) c.savedInLineup = (ids) => ids.filter(id => lineup.includes(id));
  c.window = { FESTIVAL_CONFIG: c.FESTIVAL_CONFIG, dispatchEvent() {} };
  vm.createContext(c);
  const vars = src.match(/^(let _cloud\w+ = (null|0);.*|const CLOUD_BASE_KEY = .*)$/gm);
  assert.ok(vars && vars.length === 5, "cloud state variables");
  vm.runInContext(vars.join("\n"), c);
  for (const f of FNS) vm.runInContext(part(src, f), c);
  vm.runInContext("function sbUseCloudState(f){_cloudSetState=f}", c);
  const get = (k) => JSON.parse(localStorage.getItem(k) || "null"), set = (k, v) => localStorage.setItem(k, JSON.stringify(v));
  const app = { state: { saved: get(`${fid}_saved_v1`) || [] } };
  const setSaved = (saved) => { app.state = { ...app.state, saved }; set(`${fid}_saved_v1`, saved); };
  c.sbUseCloudState((f) => setSaved(f(app.state).saved));
  return { c, app, get,
    save: (id) => setSaved([...app.state.saved, id]),
    unsave: (id) => { setSaved(app.state.saved.filter(x => x !== id)); set("plursky_removed_at_v1", { ...get("plursky_removed_at_v1"), [id]: new Date().toISOString() }); },
    note: (id, text) => set("artist_notes_v1", { ...get("artist_notes_v1"), [id]: text }),
    reopen: (o = {}) => device(src, table, { fid, user, net, lineup, ls: Object.fromEntries(store), ...o }),
    push: async () => { const r = await c.sbPush(app.state.saved, get("artist_notes_v1") || {}); await new Promise(f => setTimeout(f, 5)); return r; } };
}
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
  await phone.push(); phone.unsave("x"); await new Promise(f => setTimeout(f, 5)); web.save("w"); await web.push();
  await phone.push(); await web.push();
  assert.deepEqual(cloud(t), ["w", "y", "z"], "an un-save survives a newer row from elsewhere");
  assert.deepEqual(shown(web), ["w", "y", "z"], "and reaches the other device");

  t = { u1: ROW() }; d = device(src, t);                   // a push that waited while the merge landed
  const user = d.c.sbGetUser; let go; d.c.sbGetUser = () => new Promise(r => { go = () => r({ id: "u1" }); });
  const early = d.c.sbPush([], {}); d.c.sbGetUser = user;
  await d.c.sbMergeCloud({ id: "u1" }); go(); await early;
  assert.deepEqual(cloud(t), ["k1", "k2"], "an older push does not blank a merge");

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
    "push before merging": ["if (_mergeCloudRow(user, read.row) || ", "if ("],
    "older push after a merge": [" || merges !== _cloudMerges)", ")"],
    "failed read ignored in push": ['  if (read.error) return { error: "unread" };\n', ""],
    "failed write hidden": ['  if (error) return { error: "failed" };\n', ""],
    "newer row not noticed": [" && _cloudSeen.at === at)", ")"],
    "other festivals not restored": ["if (all.length || here !== null)", "if (false)"],
    "un-saves elsewhere ignored": ["return list.filter(id => !base.includes(id) || other.includes(id));", "return list;"],
    "older note wins": ["local[id] === base[id] ? cloud[id] : local[id]", "local[id] ?? cloud[id]"],
    "old list claimed by any festival": ['typeof savedInLineup === "function" ? savedInLineup(loose) : loose', "loose"],
    "old list dropped": ["  if (unsorted.length) row.meta.unsorted_saved = unsorted;\n", ""],
    "old app's list trusted": [" && Date.parse(meta.sorted_at) === Date.parse(row.updated_at)", ""],
  };
  for (const [name, [x, y]] of Object.entries(mutants)) {
    assert.equal(SRC.split(x).length, 2, "mutant does not apply once: " + name);
    let failed = false; try { await run(SRC.replace(x, () => y)); } catch { failed = true; }
    assert.ok(failed, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
  }
}
