#!/usr/bin/env node
// Cloud backup: a device that has not read the account's row never overwrites
// it, a failed read or write is never called saved, and every festival's saves
// are kept. Runs the real functions sliced from supabase.jsx against an
// in-memory user_data table.
//   node scripts/test-cloud-backup.mjs
//   node scripts/test-cloud-backup.mjs --self-test   each mutant must fail
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../supabase.jsx", import.meta.url), "utf8");
const part = (src, sig) => { const i = src.indexOf(sig); assert.ok(i >= 0, `missing: ${sig}`); return src.slice(i, src.indexOf("\n}\n", i) + 3); };

function device(src, table, { fid = "fest-a", user = "u1", ls = {}, net = {} } = {}) {
  const store = new Map(Object.entries(ls));
  const localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    key: (i) => [...store.keys()][i] ?? null, get length() { return store.size; } };
  const q = { select() { return q; }, eq(_, id) { q.id = id; return q; }, async maybeSingle() { return net.read === false ? { data: null, error: { message: "timeout" } } : { data: structuredClone(table[q.id] || null), error: null }; },
    async upsert(row) { if (net.write === false) return { error: { message: "offline" } }; table[row.user_id] = structuredClone(row); return { error: null }; } };
  const c = { console, structuredClone, localStorage, FESTIVAL_CONFIG: { id: fid }, setTimeout: (f) => setTimeout(f, 0), Event: class {},
    _sb: { from: () => q }, sbGetUser: async () => (user ? { id: user } : null), _MOMENTS_SYNC_BUDGET: 2000000, MOMENT_REMOVED_KEY: "plursky_moment_removed_v1",
    _slimMomentsForSync: (m) => m, _readMomentTombstones: () => ({}), _mergeMomentTombstones: (a) => ({ ...(a || {}) }), _dropRemovedMoments: (m) => ({ moments: m, dropped: 0 }) };
  c.window = { FESTIVAL_CONFIG: c.FESTIVAL_CONFIG, dispatchEvent() {} };
  vm.createContext(c);
  const vars = src.match(/^let _cloud\w+ = null;.*$/gm); assert.ok(vars && vars.length === 4, "cloud state variables");
  vm.runInContext(vars.join("\n"), c);
  for (const f of ["async function sbPush(", "async function _readCloudRow(", "function _openFestivalId(", "function _savedByFestival(", "function _readLocalSaved(", "function sbMergeCloud(", "async function _mergeCloudOnce(", "function mergeCloudSaved(", "function _cloudSavedFor(", "function _applyCloudRow(", "async function sbPushMoments(", "function _mergeCloudMoments("]) vm.runInContext(part(src, f), c);
  vm.runInContext("function sbUseCloudState(f){_cloudSetState=f}", c);
  const app = { state: { saved: JSON.parse(localStorage.getItem(`${fid}_saved_v1`) || "[]") } };
  c.sbUseCloudState((f) => { app.state = f(app.state); localStorage.setItem(`${fid}_saved_v1`, JSON.stringify(app.state.saved)); });
  return { c, app, get: (k) => JSON.parse(localStorage.getItem(k) || "null"), push: () => c.sbPush(app.state.saved, JSON.parse(localStorage.getItem("artist_notes_v1") || "{}")) };
}
const plain = (x) => JSON.parse(JSON.stringify(x));
const ROW = () => ({ user_id: "u1", artist_ids: ["k1", "k2"], notes: { k1: "front left" }, meta: { moments: { 1: [{ id: "m1" }] } }, updated_at: "2026-12-01T00:00:00Z" });

async function run(src) {
  let t = { u1: ROW() };                                   // new browser, empty, signs in
  let d = device(src, t);
  assert.deepEqual(plain(await d.push()), { error: null });
  assert.deepEqual(plain(t.u1.artist_ids).sort(), ["k1", "k2"], "cloud saves survive a new browser");
  assert.deepEqual(plain(t.u1.notes), { k1: "front left" }, "and the notes");
  assert.equal(t.u1.meta.moments[1][0].id, "m1", "and the moments");
  assert.deepEqual(plain(d.app.state.saved).sort(), ["k1", "k2"], "and reach the new browser");

  d.app.state.saved = ["k1"]; await d.push();              // un-saving still propagates
  assert.deepEqual(plain(t.u1.artist_ids), ["k1"]);

  t = { u1: ROW() }; const net = { read: false };          // one failed read
  d = device(src, t, { ls: { "fest-a_saved_v1": '["n1"]' }, net });
  assert.ok((await d.push()).error, "a failed read is reported");
  assert.deepEqual(plain(t.u1), ROW(), "and changes nothing in the cloud");
  net.read = true; await d.push();
  assert.deepEqual(plain(t.u1.artist_ids).sort(), ["k1", "k2", "n1"], "the next push merges");
  net.read = false; assert.ok((await d.push()).error); assert.equal(t.u1.meta.moments[1].length, 1, "a later failed read is safe too");
  net.read = true; net.write = false; assert.ok((await d.push()).error, "a failed write is reported");

  t = {};                                                  // two festivals, then a new phone
  d = device(src, t, { ls: { "fest-a_saved_v1": '["a1","a2"]' } }); await d.push();
  d = device(src, t, { fid: "fest-b", ls: { "fest-a_saved_v1": '["a1","a2"]', "fest-b_saved_v1": '["b9"]' } }); await d.push();
  assert.deepEqual(plain(t.u1.artist_ids), ["b9"], "one festival's list does not leak into another's");
  assert.deepEqual(plain(t.u1.meta.saved_by_festival), { "fest-a": ["a1", "a2"], "fest-b": ["b9"] });
  d = device(src, t, { fid: "fest-c" }); await d.push();
  assert.deepEqual(d.get("fest-a_saved_v1"), ["a1", "a2"], "both come back on a new phone");
  assert.deepEqual(d.get("fest-b_saved_v1"), ["b9"]);
  assert.deepEqual(plain(d.app.state.saved), [], "and the open festival stays its own");
  d = device(src, t, { user: null }); assert.equal((await d.push()).error, "signin");
}
await run(SRC); console.log("ok: cloud backup keeps what it holds");
if (process.argv.includes("--self-test")) {
  const mutants = {
    "push before reading": [/  if \(_cloudMergedFor !== user\.id\)[^\n]*\n/, ""],
    "failed read ignored in push": [/  if \(read\.error\) return \{ error: "unread" \};\n/, ""],
    "failed read counts as merged": [/  if \(error\) return false;\n/, ""],
    "failed write hidden": [/return \{ error: error \? "failed" : null \};/, "return { error: null };"],
    "other festivals not restored": [/if \(all\.length > here\.length\)/, "if (false)"],
    "flat list claimed by any festival": [/!whose \|\| whose === fid/, "true"],
  };
  for (const [name, [x, y]] of Object.entries(mutants)) {
    const m = SRC.replace(x, y); assert.notEqual(m, SRC, "mutant did not apply: " + name);
    let failed = false; try { await run(m); } catch { failed = true; }
    assert.ok(failed, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
  }
}
