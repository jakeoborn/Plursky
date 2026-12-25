#!/usr/bin/env node
// Crew chat client: the thread is read with crew_thread(code), oldest first,
// and new messages arrive on the room's own channel. Runs the real functions
// sliced from supabase.jsx against a fake Supabase client.
//   node scripts/test-crew-chat.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../supabase.jsx", import.meta.url), "utf8");
const slice = (sig) => {
  const i = src.indexOf(sig); assert.ok(i >= 0, `missing: ${sig}`);
  return src.slice(i, src.indexOf("\n}\n", i) + 3);
};
const calls = [];
let reply = { data: [], error: null }, handler = null, removed = 0;
const chan = { on(type, filter, cb) { calls.push(["on", type, filter]); handler = cb; return this; }, subscribe() { return this; } };
const _sb = {
  rpc: async (fn, args) => { calls.push(["rpc", fn, args]); return reply; },
  from: () => { throw new Error("the client must not read the table"); },
  channel: (name) => { calls.push(["channel", name]); return chan; },
  removeChannel: () => { removed++; },
};
const ctx = vm.createContext({ _sb });
vm.runInContext(["async function sbCrewFetchMessages(", "function sbCrewSubscribeMessages(", "function sbDMRoomCode(", "async function sbDMFetchMessages("].map(slice).join("\n"), ctx);
const plain = (x) => JSON.parse(JSON.stringify(x));

reply = { data: [{ id: 2, body: "b" }, { id: 1, body: "a" }], error: null };
assert.deepEqual(plain(await ctx.sbCrewFetchMessages("ROOMAA")), [{ id: 1, body: "a" }, { id: 2, body: "b" }]);
assert.deepEqual(plain(calls.at(-1)), ["rpc", "crew_thread", { p_code: "ROOMAA", p_limit: 50 }]);
await ctx.sbDMFetchMessages("p_2", "p_1");
assert.deepEqual(plain(calls.at(-1)), ["rpc", "crew_thread", { p_code: "dm-p_1-p_2", p_limit: 100 }]);
reply = { data: null, error: { message: "x" } };
assert.deepEqual(plain(await ctx.sbCrewFetchMessages("ROOMAA")), []);
assert.deepEqual(plain(await ctx.sbCrewFetchMessages("")), []);

const got = [];
const stop = ctx.sbCrewSubscribeMessages("ROOMAA", (m) => got.push(m));
assert.deepEqual(plain(calls.slice(-2)), [["channel", "crew-msgs-ROOMAA"], ["on", "broadcast", { event: "msg" }]]);
handler({ type: "broadcast", event: "msg", payload: { id: 7, sender_pid: "p", body: "hi" } });
handler({ type: "broadcast", event: "msg", payload: {} });
handler({ type: "broadcast", event: "msg" });
assert.deepEqual(got.map((m) => m.id), [7]);
stop(); assert.equal(removed, 1);
console.log("Crew chat client: 9 checks passed");
