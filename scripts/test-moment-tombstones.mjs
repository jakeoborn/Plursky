#!/usr/bin/env node
// Moment deletions sync as tombstones (board M27).
//
// Before: a moment deleted on one phone came back. The sign-in restore adds
// every cloud moment the device lacks, and a second device still holding the
// moment pushed it back up with its next write. This runs the COMPILED code
// (build/supabase.js, build/spotify.js) in a vm with a fake Supabase row:
//   A. tombstone helpers: union keeps the later time, the cap keeps the newest,
//      ids are recorded once, junk is ignored;
//   B. the restore skips a tombstoned cloud moment, and still adds the rest;
//   C. sbPush unions the server's and the device's tombstones, and leaves every
//      tombstoned moment out of meta.moments, even one this device still holds;
//   D. every delete path in spotify.jsx records its ids before the write that
//      schedules the push (lightbox delete, list delete, storage purge).
// Mutations at the end prove each check can fail.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SB = readFileSync(join(ROOT, "build", "supabase.js"), "utf8");
const SP = readFileSync(join(ROOT, "build", "spotify.js"), "utf8");

// A top-level declaration from the compiled file: `function name(` up to the
// first column-0 `}`, or a one-line `var name = ...;`.
function decl(src, name) {
  const f = src.match(new RegExp(`\\n((?:async )?function ${name}\\([\\s\\S]*?\\n}(?:\\n|$))`));
  if (f) return f[1];
  const v = src.match(new RegExp(`\\n(var ${name} = [^\\n]*;)\\n`));
  if (v) return v[1];
  throw new Error(`harness: ${name} not found in compiled source`);
}
const NAMES = ["MOMENT_REMOVED_KEY", "_MOMENT_TOMBSTONE_CAP", "_MOMENT_LOCAL_FIELDS", "_MOMENTS_SYNC_BUDGET",
  "_readMomentTombstones", "_mergeMomentTombstones", "sbMarkMomentsRemoved", "_dropRemovedMoments",
  "_mergeCloudMoments", "_slimMomentsForSync", "_readCloudRow", "_openFestivalId", "_savedByFestival", "_readLocalSaved",
  "_readMarks", "_localMarks", "_savedMarks", "_rowTime", "_fromOlderApp", "_freshList", "mergeCloudSaved", "_mergeFestival", "_mergeNotes", "_accountMoments", "_writeCloudRow", "sbPush"];

function harness(sbSrc) {
  const store = new Map();
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
    key: i => [...store.keys()][i] ?? null,
    get length() { return store.size; },
  };
  const fake = { row: null, upserts: [] };
  const _sb = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: fake.row, error: null }) }) }),
      insert: async r => { fake.upserts.push(JSON.parse(JSON.stringify(r))); fake.row = r; return {}; },
      update: r => { const u = { eq: () => u, is: () => u, select: async () => { fake.upserts.push(JSON.parse(JSON.stringify(r))); fake.row = r; return { data: [{}] }; } }; return u; },
    }),
  };
  const ctx = { localStorage, _sb, sbGetUser: async () => ({ id: "u1" }), console, JSON, Date, Object, Array, Set, Map,
    // Merging before a push is test-cloud-backup.mjs's subject; here it has happened.
    _cloudSetState: () => {}, _cloudPush: null, _unstored: { removed: {}, saved: {} }, _cloudSeen: null, _mergeCloudRow: () => false, _claimDevice: () => true, _stillTheirs: () => true, _finishAppleName: () => {}, _leaving: false, _isDmSecret: () => false, _dmSecret: () => "s", _dmAdopt: () => {} };
  vm.createContext(ctx);
  vm.runInContext(NAMES.map(n => decl(sbSrc, n)).join("\n"), ctx);
  return { ctx, store, fake };
}

let checks = 0, failed = 0;
const fails = [];
function check(ok, msg) { checks++; if (!ok) { failed++; fails.push(msg); } }

async function suite(sbSrc, spSrc) {
  checks = 0; failed = 0; fails.length = 0;
  // ── A. helpers ──
  {
    const { ctx, store } = harness(sbSrc);
    const m = ctx._mergeMomentTombstones({ a: "2026-01-01T00:00:00.000Z", b: "2026-01-02T00:00:00.000Z" },
      { a: "2026-03-01T00:00:00.000Z", c: 7 }, null, ["x"]);
    check(m.a === "2026-03-01T00:00:00.000Z", "A. union keeps the later time per id");
    check(m.b && !("c" in m) && !("0" in m), "A. union keeps every valid id and drops junk values");
    const big = {};
    for (let i = 0; i < ctx._MOMENT_TOMBSTONE_CAP + 10; i++) big[`m${i}`] = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
    const capped = ctx._mergeMomentTombstones(big);
    check(Object.keys(capped).length === ctx._MOMENT_TOMBSTONE_CAP && !("m0" in capped) && (`m${ctx._MOMENT_TOMBSTONE_CAP + 9}` in capped),
      "A. the cap keeps the newest tombstones");
    ctx.sbMarkMomentsRemoved(["m_1", "", null, "m_2"]);
    ctx.sbMarkMomentsRemoved(new Set(["m_3"]));
    const saved = JSON.parse(store.get("plursky_moment_removed_v1") || "{}");
    check(Object.keys(saved).sort().join() === "m_1,m_2,m_3", "A. sbMarkMomentsRemoved records each real id (array or Set)");
    const d = ctx._dropRemovedMoments({ 1: [{ id: "m_1" }, { id: "k" }], 2: [{ id: "m_2" }] }, saved);
    check(d.dropped === 2 && d.moments[1].length === 1 && d.moments[1][0].id === "k" && d.moments[2].length === 0,
      "A. _dropRemovedMoments drops exactly the tombstoned ids");
    const same = { 1: [{ id: "k" }] };
    check(ctx._dropRemovedMoments(same, saved).moments === same, "A. nothing to drop returns the same object");
  }
  // ── B. restore ──
  {
    const { ctx } = harness(sbSrc);
    const local = { 1: [{ id: "keep" }] };
    const cloud = { 1: [{ id: "keep" }, { id: "gone" }, { id: "new1" }], 2: [{ id: "new2" }] };
    const r = ctx._mergeCloudMoments(local, cloud, { gone: "2026-12-01T00:00:00.000Z" });
    const ids = Object.values(r.local).flat().map(m => m.id).sort().join();
    check(r.added === 2 && ids === "keep,new1,new2", `B. restore skips the tombstoned moment and adds the rest (got ${ids})`);
    const r2 = ctx._mergeCloudMoments(local, cloud);
    check(r2.added === 3, "B. restore without tombstones still adds every missing moment");
  }
  // ── C. push ──
  {
    const { ctx, store, fake } = harness(sbSrc);
    fake.row = { artist_ids: ["a1"], notes: {}, meta: { moment_removed: { other: "2026-11-01T00:00:00.000Z" } } };
    store.set("plursky_moments_v1", JSON.stringify({ 1: [{ id: "keep", parsedGps: { lat: 1 } }, { id: "other" }, { id: "mine" }] }));
    store.set("plursky_moment_removed_v1", JSON.stringify({ mine: "2026-12-01T00:00:00.000Z" }));
    await ctx.sbPush(null);
    const up = fake.upserts.at(-1) || {};
    const tomb = up.meta?.moment_removed || {};
    check(tomb.other && tomb.mine, "C. push carries the server's and the device's tombstones");
    const pushed = Object.values(up.meta?.moments || {}).flat().map(m => m.id).join();
    check(pushed === "keep", `C. push leaves every tombstoned moment out (pushed ${pushed})`);
    check(!("parsedGps" in ((up.meta?.moments || {})[1]?.[0] || {})), "C. push still slims device-only fields");
    check(JSON.stringify(up.artist_ids) === '["a1"]', "C. a moment push keeps the saved list from the server");
  }
  // ── D. delete paths ──
  {
    const lightbox = spSrc.match(/(?:const|var) deleteMomentMedia = async[\s\S]*?\n  };/)?.[0] || "";
    check(/sbMarkMomentsRemoved\?\.\(\[\.\.\.gone\]\)[\s\S]*_writeMoments\(next\)/.test(lightbox), "D. lightbox delete tombstones before its write");
    const list = spSrc.match(/(?:const|var) handleDelete = async[\s\S]*?\n  };/)?.[0] || "";
    check(/sbMarkMomentsRemoved\?\.\(\[moment\.id\]\)[\s\S]*_writeMoments\(next\)/.test(list), "D. list delete tombstones before its write");
    const purge = spSrc.match(/async function _purgeVisibleMoments[\s\S]*?\n}\n/)?.[0] || "";
    check(/sbMarkMomentsRemoved[\s\S]*_writeMoments\(all\)/.test(purge), "D. storage purge tombstones before its write");
  }
  return failed;
}

const realFailed = await suite(SB, SP);
for (const f of fails) console.log(`  ✗  ${f}`);
const realChecks = checks;

// Mutations: each must make the suite fail.
const MUTANTS = [
  ["restore ignores tombstones", s => s.replace("&& !gone[m.id]", "")],
  ["push keeps tombstoned moments", s => s.replace("_dropRemovedMoments(JSON.parse(momentsRaw), momentRemoved).moments", "JSON.parse(momentsRaw)")],
  ["push drops the server's tombstones", s => s.replace("_mergeMomentTombstones(serverMeta.moment_removed, _readMomentTombstones())", "_readMomentTombstones()")],
  ["union keeps the earlier time", s => s.replace("if (!out[id] || ts > out[id]) out[id] = ts;", "if (!out[id]) out[id] = ts;")],
  ["cap keeps the oldest", s => s.replace("ids.slice(0, _MOMENT_TOMBSTONE_CAP)", "ids.slice(-_MOMENT_TOMBSTONE_CAP)")],
];
let killed = 0;
for (const [name, mut] of MUTANTS) {
  const m = mut(SB);
  if (m === SB) { console.log(`  ✗  mutant "${name}" did not apply`); continue; }
  let f;
  try { f = await suite(m, SP); } catch { f = 1; }
  if (f > 0) killed++; else console.log(`  ✗  mutant survived: ${name}`);
}
const spMut = SP.replace("window.sbMarkMomentsRemoved?.([moment.id])", "void 0");
if ((await suite(SB, spMut)) > 0) killed++; else console.log("  ✗  mutant survived: list delete without tombstone");

const totalMut = MUTANTS.length + 1;
console.log(`moment tombstones: ${realChecks - realFailed}/${realChecks} checks, ${killed}/${totalMut} mutants killed`);
process.exit(realFailed || killed !== totalMut ? 1 : 0);
