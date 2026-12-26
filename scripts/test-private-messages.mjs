#!/usr/bin/env node
// Direct messages: the real client functions, two friends and a third
// person, against a stand-in for dm_open and dm_send that keeps the same rules.
//   node scripts/test-private-messages.mjs [--self-test]
//   DM_PG="psql -h … -d …" node scripts/test-private-messages.mjs   real Postgres with the functions
import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const SRC = readFileSync(new URL("../supabase.jsx", import.meta.url), "utf8");
const sha = (s) => createHash("sha256").update(s).digest("hex"), idOf = (secret) => "d_" + sha(secret).slice(0, 32);
const wait = () => new Promise(f => setTimeout(f, process.env.DM_PG ? 400 : 5)), plain = (x) => JSON.parse(JSON.stringify(x));
const pg = (sql) => execFileSync("sh", ["-c", `${process.env.DM_PG} -v ON_ERROR_STOP=1 -Atq`], { input: `set role anon;\n${sql};`, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
const q = (s) => s === null ? "null" : `'${String(s).replace(/'/g, "''")}'`;

function server() {
  const s = { rows: [], moved: new Map(), live: new Map(), old: [], up: true, has: true, n: 0 };
  const now = (id) => s.moved.get(id) || id, room = (a, b) => "dm-" + sha("server only" + [a, b].sort().join("|"));
  const tell = s.tell = (name, payload, event = "msg") => { for (const ch of [...(s.live.get(name) || [])]) ch.f[event]?.({ payload }); };
  s.rpc = async (fn, a) => {
    if (!s.up) throw new Error("Failed to fetch");
    if (fn === "crew_thread") return { data: s.old.filter(m => m.room === a.p_code).reverse(), error: null };
    if (!s.has) return { data: null, error: { code: "PGRST202", message: "no function" } };
    if (process.env.DM_PG) try {
      if (fn === "dm_move") { pg(`select public.dm_move(${q(a.p_secret)}, ${q(a.p_old)})`); for (const r of pg("reset role; select distinct topic from realtime.sent where event = 'moved'; delete from realtime.sent").split("\n")) if (r) tell(r, {}, "moved"); return { data: null, error: null }; }
      if (fn === "dm_open") return { data: JSON.parse(pg(`select public.dm_open(${q(a.p_secret)}, ${q(a.p_other)}, ${a.p_limit})`)), error: null };
      const id = +pg(`select public.dm_send(${q(a.p_secret)}, ${q(a.p_other)}, ${q(a.p_name)}, ${q(a.p_body)})`), t = JSON.parse(pg(`select public.dm_open(${q(a.p_secret)}, ${q(a.p_other)}, 100)`));
      tell(t.channel, t.messages.find(m => m.id === id)); return { data: id, error: null };
    } catch (e) { return { data: null, error: { code: /key replaced/.test(e.stderr) ? "28000" : "22023", message: String(e.stderr) } }; }
    if (s.moved.has(idOf(a.p_secret))) return { data: null, error: { code: "28000", message: "key replaced" } };
    if (fn === "dm_move") {
      const n = idOf(a.p_secret), o = idOf(a.p_old); if (o === n || s.moved.has(o)) return { data: null, error: null };
      for (const [k, v] of s.moved) if (v === o) s.moved.set(k, n); s.moved.set(o, n);
      const rooms = new Set(s.rows.filter(m => m.sender_pid === o || m.to === o).map(m => m.room));
      for (const m of s.rows) { if (m.sender_pid === o) m.sender_pid = n; if (m.to === o) m.to = n; m.room = room(m.sender_pid, m.to); }
      for (const r of rooms) tell(r, {}, "moved");
      return { data: null, error: null };
    }
    if (!/^[0-9a-f]{64}$/.test(a.p_secret) || !/^d_[0-9a-f]{32}$/.test(a.p_other)) return { data: null, error: { code: "22023", message: "bad" } };
    const me = idOf(a.p_secret), other = now(a.p_other), r = room(me, other);
    if (fn === "dm_open") return { data: { channel: r, me, other, messages: s.rows.filter(m => m.room === r).map(({ room: _, to: __, ...m }) => m) }, error: null };
    const m = { id: ++s.n, sender_pid: me, sender_name: a.p_name, body: a.p_body, created_at: "2026-12-25T00:00:00Z" };
    s.rows.push({ room: r, to: other, ...m }); tell(r, m); return { data: m.id, error: null };
  };
  s.channel = (name) => { const ch = { f: {}, on(_, { event }, f) { ch.f[event || "msg"] = f; return ch; }, subscribe(cb) { s.live.set(name, [...(s.live.get(name) || []), ch]); setTimeout(() => cb?.("SUBSCRIBED"), 0); return ch; } }; return ch; };
  s.removeChannel = (ch) => { for (const [k, v] of s.live) s.live.set(k, v.filter(c => c !== ch)); };
  s.from = () => ({ insert: async (row) => { if (!s.up) throw new Error("offline"); const m = { id: 900 + s.old.length, room: row.crew_code, ...row }; s.old.push(m); tell(`crew-msgs-${row.crew_code}`, m); return { error: null }; } });
  return s;
}
const fn = (src, sig) => { const i = src.indexOf(sig); assert.ok(i >= 0, "missing: " + sig); return src.slice(i, src.indexOf("\n}\n", i) + 3); };
function phone(src, srv, pid, store = new Map(), disk = { full: false }) {
  const c = vm.createContext({ _sb: srv, crypto: webcrypto, console, setTimeout, TextEncoder, window: { crypto: webcrypto, plurskyNoteNetQueued: v => { c.weak = v; }, plurskyToast: t => { (c.toasts ||= []).push(t); } }, localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => { if (disk.full === true || disk.full === k) throw new Error("full"); if (!disk.leaving) store.set(k, v); }, removeItem: k => store.delete(k) } });
  c._withRoom = (w) => { try { w(); return true; } catch { return false; } }; c._storedKeys = () => [...store.keys()]; c.clearTimeout = clearTimeout; c._sha256Hex = async (t) => sha(t); // the app's own is checked once below: it answers from another thread, at the machine's pace
  vm.runInContext(`let _myLoc = { pid: "${pid}" }; const sent = []; function _broadcastMyLoc() { sent.push(_crewLocPayload(_myLoc)); }\nconst OUTBOX_KEY = "o"; let _outboxDraining = false;\n`
    + src.slice(src.indexOf('const _DM_KEY = "'), src.indexOf("// ─── Live Share links")).replace("_DM_RETRY_MS = 5000", "_DM_RETRY_MS = 5")
    + ["function _crewLocPayload(", "async function sbCrewFetchMessages(", "function sbCrewSubscribeMessages(", "async function sbCrewSendMessage(", "async function _sbCrewInsertRaw(",
      "function sbOutboxList(", "function sbOutboxAdd(", "function sbOutboxRemove(", "function sbOutboxBumpAttempts(", "async function sbOutboxDrain("].map(s => fn(src, s)).join("\n"), c);
  const seen = { rows: [], live: [], ok: true }; c.restarts = 0; c._restart = () => { c.restarts++; disk.leaving = true; };
  return { c, store, disk, pid, seen, ping: () => plain(vm.runInContext("sent.at(-1) || null", c)),
    open: (friend) => c.sbDMThread(pid, friend, r => { seen.rows = [...seen.rows.filter(x => !r.some(y => y.id === x.id)), ...plain(r)]; return seen.ok; }, m => seen.live.push(plain(m))), send: (friend, text) => c.sbDMSend(pid, friend, "N", text).then(plain) };
}

async function run(src) {
  assert.equal(await vm.runInNewContext(`${fn(src, "async function _sha256Hex(")}; _sha256Hex("abc")`, { crypto: webcrypto, TextEncoder, window: { crypto: webcrypto } }), sha("abc"));
  const srv = server(), ann = phone(src, srv, "p_ann"), bo = phone(src, srv, "p_bo"), eve = phone(src, srv, "p_eve");
  for (const p of [ann, bo, eve]) await p.c.sbDMReady();
  const A = { presId: "p_ann", dm: ann.ping().dm }, B = { presId: "p_bo", dm: bo.ping().dm };
  assert.match(A.dm, /^d_[0-9a-f]{32}$/); assert.notEqual(A.dm, B.dm);
  assert.ok(!ann.store.get("plursky_dm_secret_v1").includes(A.dm.slice(2)), "the crew gets the fingerprint, never part of the secret");
  const stop = bo.open(A); ann.open(B); eve.open(A); eve.open(B); await wait(); await wait();
  const hi = await ann.send(B, " hi "); assert.match(hi.id, /^d\d+$/); assert.deepEqual([hi.error, hi.queued], [null, false]); await wait();
  assert.deepEqual(bo.seen.live.map(m => [m.sender_pid, m.body]), [["p_ann", "hi"]], "it arrives live, from the friend the screen knows");
  assert.equal(ann.seen.live[0].sender_pid, "p_ann", "and the sender's own copy is theirs");
  assert.deepEqual([eve.seen.rows, eve.seen.live], [[], []], "a third person sees nothing");
  assert.equal(srv.old.length, 0, "and nothing goes through the shared room");
  assert.ok(![...srv.live.keys()].filter(k => !k.startsWith("crew-msgs-")).some(k => k.includes(A.dm.slice(2)) || k.includes("p_ann")), "the channel has a name of its own");
  stop(); await ann.send(B, "later"); await wait(); assert.equal(bo.seen.live.length, 1, "closed is closed");
  bo.open(A); await wait(); await wait(); assert.deepEqual(bo.seen.rows.map(m => m.body), ["hi", "later"], "and is there on opening");

  srv.up = false; assert.deepEqual(await ann.send(B, "offline"), { error: null, queued: true }); // no signal
  srv.up = true; await ann.c.sbOutboxDrain(); await wait(); assert.equal(bo.seen.live.at(-1).body, "offline", "a waiting message goes out later"); assert.equal(ann.c.sbOutboxList().length, 0);

  const second = phone(src, srv, "p_ann2"), secret = ann.store.get("plursky_dm_secret_v1"); second.c._dmSecret(); // the same account on a new phone
  second.c._dmAdopt(secret); await wait(); assert.equal(second.ping().dm, A.dm, "a new phone takes the account's id");
  second.open(B); await wait(); await wait(); assert.equal(second.seen.rows.length, 3, "and its threads");
  second.c._dmAdopt("nonsense"); assert.equal(second.store.get("plursky_dm_secret_v1"), secret);
  assert.equal(plain(ann.c._crewLocPayload({ pid: "x", dm: "<b>" })).dm, undefined, "a crewmate's malformed id is dropped");

  const old = { presId: "p_old" }; assert.equal((await ann.send(old, "to 1.18")).error, null); // a friend on an older version
  assert.equal(srv.old.at(-1).crew_code, "dm-p_ann-p_old"); ann.seen.rows = []; ann.open(old); await wait(); assert.equal(ann.seen.rows.length, 1);
  srv.has = false; const n0 = srv.old.length; await ann.send(B, "stays private"); assert.deepEqual([srv.old.length, ann.c.sbOutboxList().length], [n0, 1], "a friend reached privately is never written to in the older room");
  await ann.c.sbOutboxDrain(); assert.deepEqual([srv.old.length, ann.c.sbOutboxList().length], [n0, 1], "nor when it is sent again"); ann.open(B); await wait(); ann.c.localStorage.setItem("o", "[]");
  const ivy = phone(src, srv, "p_ivy"); await ivy.c.sbDMReady(); const C = { presId: "p_ivy", dm: ivy.ping().dm };
  const n = srv.old.length; await ann.send(C, "no functions yet"); assert.equal(srv.old.length, n + 1, "and a server without the functions");
  ann.c.sbOutboxAdd({ type: "dm", to: C.dm, pid: "p_ann", presId: "p_ivy", name: "N", body: "was waiting" }); ann.c.sbOutboxAdd({ type: "crew_msg", code: "crew", pid: "p_ann", name: "N", body: "to all" });
  await ann.c.sbOutboxDrain(); assert.deepEqual(srv.old.slice(-2).map(m => [m.crew_code, m.body]), [["dm-p_ann-p_ivy", "was waiting"], ["crew", "to all"]], "also for a message that was waiting, which holds up nothing");
  ann.seen.rows = []; ann.open(C); await wait(); await wait(); assert.equal(ann.seen.rows.length, 2);
}

// Messages caught between versions, people or a weak signal.
async function between(src) {
  const srv = server(), settle = async () => { for (let i = 0; i < 6; i++) await wait(); }, texts = (p) => p.seen.rows.map(m => m.body);
  const ann = phone(src, srv, "p_ann"), bo = phone(src, srv, "p_bo"); for (const p of [ann, bo]) { p.store.set("plursky_pid", p.pid); await p.c.sbDMReady(); }
  const A = { presId: "p_ann", dm: ann.ping().dm }, B = { presId: "p_bo", dm: bo.ping().dm };
  ann.open(B); await settle(); const say = (body) => srv.from().insert({ crew_code: "dm-p_ann-p_bo", sender_pid: "p_bo", sender_name: "N", body, created_at: "2026-12-25T00:00:00Z" });
  await say("older app, chat open"); await settle(); assert.equal(ann.seen.live.at(-1)?.body, "older app, chat open", "a friend still on the older room is heard");
  const shut = ann.open(B); await settle(); shut(); await say("older app, chat closed"); ann.seen.rows = []; ann.open(B); await settle(); assert.ok(texts(ann).includes("older app, chat closed"), "and read on opening again");
  bo.c._dmSeen("p_ann", A.dm); bo.c.sbOutboxAdd({ type: "crew_msg", code: "dm-p_ann-p_bo", pid: "p_bo", name: "N", body: "left by the older app" }); const n = srv.old.length;
  await bo.c.sbOutboxDrain(); await settle(); assert.deepEqual([srv.old.length, ann.seen.live.at(-1).body], [n, "left by the older app"], "a message waiting since the older version goes private");
  bo.c.sbOutboxAdd({ type: "crew_msg", code: "dm-p_ann-p_other", pid: "p_other", name: "N", body: "another person's" }); await bo.c.sbOutboxDrain(); await settle(); assert.equal(srv.old.at(-1).sender_pid, "p_other", "but never under the next person's name");

  const cy = phone(src, srv, "p_cy"), C = { presId: "p_cy" }; await cy.c.sbDMReady(); C.dm = cy.ping().dm; srv.old.push({ id: 50, room: "dm-p_ann-p_cy", sender_pid: "p_ann", body: "first ever", created_at: "2026-12-18T00:00:00Z" });
  await ann.send(C, "now private"); cy.seen.ok = false; let close = cy.open(A); await settle(); close(); cy.seen.ok = true; cy.seen.rows = [];
  close = cy.open(A); await settle(); close(); assert.deepEqual(texts(cy).sort(), ["first ever", "now private"], "older messages there was no room for are asked for again"); cy.seen.rows = []; cy.open(A); await settle(); assert.deepEqual(texts(cy), ["now private"], "and once kept, the older room is done");

  // The live event arrives and the read after it does not.
  srv.rpc = (real => async (fn, a) => { if (fn === "dm_open" && srv.miss > 0 && a.p_secret === bo.store.get("plursky_dm_secret_v1")) { srv.miss--; throw new Error("timeout"); } return real(fn, a); })(srv.rpc);
  bo.open(A); await settle(); bo.seen.rows = []; srv.miss = 2; await ann.send(B, "weak signal"); await settle(); await settle(); assert.ok(texts(bo).includes("weak signal"), "a read that failed is tried again");
  srv.up = false; await ann.send(B, "one"); assert.equal(ann.c.weak, true); srv.up = true; assert.deepEqual(await ann.send(B, "two"), { error: null, queued: true }); await settle(); assert.equal(ann.c.weak, false, "a sent message ends weak-signal mode"); ann.c.weak = true; await ann.send(B, "straight out"); assert.equal(ann.c.weak, false);
  const order = p => srv.rows.map(m => m.body).filter(b => p.test(b)); assert.deepEqual(order(/^(one|two)$/), ["one", "two"], "one written after a waiting one goes after it, and at once"); assert.equal(ann.c.sbOutboxList().length, 0);
  // The first is still on its way when the signal goes, and the next is written.
  const rpc = srv.rpc; let slow = true; srv.rpc = async (f, a) => { if (f === "dm_send" && slow) { slow = false; await settle(); return { data: null, error: { message: "timeout" } }; } return rpc(f, a); };
  const both = await Promise.all([ann.send(B, "o1"), ann.send(B, "o2")]); srv.rpc = rpc; await settle(); await ann.c.sbOutboxDrain(); await settle(); assert.deepEqual([both.map(r => r.queued), order(/^o\d$/)], [[true, true], ["o1", "o2"]], "nor does it pass one on its way");
  srv.up = false; await ann.send(B, "g1"); await settle(); srv.up = true; slow = true; srv.rpc = async (f, a) => { if (f === "dm_send" && slow) { slow = false; await settle(); } return rpc(f, a); };
  const out = ann.c.sbOutboxDrain(); await wait(); await ann.send(B, "g2"); await out; srv.rpc = rpc; assert.deepEqual(order(/^g\d$/), ["g1", "g2"], "one written while the waiting ones go out goes with them");
  // A phone with no room to keep a message says so, for a friend and for the crew.
  srv.up = false; ann.disk.full = "o"; assert.deepEqual([await ann.send(B, "no room"), await ann.c.sbCrewSendMessage("crew", "p_ann", "N", "no room")].map(r => [!!r.error, r.queued]), [[true, false], [true, false]], "a message it could not keep is not called waiting");
  ann.disk.full = false; await ann.send(B, "kept"); ann.disk.full = "o"; assert.equal((await ann.send(B, "no room")).queued, false, "nor behind one that waits"); ann.disk.full = false; ann.disk.leaving = true; assert.equal((await ann.send(B, "no room")).queued, false, "nor while the page is leaving"); ann.disk.leaving = false; await settle();
  srv.up = true; await ann.c.sbOutboxDrain(); await settle(); assert.deepEqual([order(/^(kept|no room)$/), ann.c.sbOutboxList().length], [["kept"], 0]);
  // Written while another person's message is on its way, then someone else signs in.
  const turn = phone(src, srv, "p_turn"), w1 = turn.c._dmSecret(); srv.rpc = async (f, a) => { if (f === "dm_send" && a.p_body === "t1") { turn.store.set("plursky_dm_secret_v1", "9".repeat(64)); } return rpc(f, a); };
  await Promise.all([turn.send(B, "t1"), turn.send(B, "t2")]); srv.rpc = rpc; await settle(); assert.deepEqual(srv.rows.filter(m => /^t\d$/.test(m.body)).map(m => m.sender_pid), [idOf(w1), idOf(w1)], "one waiting its turn stays its writer's");

  // A friend writes on Ann's phone while she is signed out, then she signs in.
  const s1 = "b".repeat(64), s2 = "c".repeat(64), lent = phone(src, srv, "p_l"); lent.store.set("plursky_dm_secret_v1", s1); srv.up = false; await lent.send(B, "from the friend"); srv.up = true;
  lent.store.set("plursky_aside_v1~u1~x~", "1"); lent.c._dmAdopt(s2); lent.disk.leaving = false; await lent.c.sbOutboxDrain(); await settle();
  const as = (s) => srv.rpc("dm_open", { p_secret: s, p_other: B.dm, p_limit: 100 }).then(r => (r.data?.messages || []).map(m => m.body));
  assert.deepEqual([await as(s1), await as(s2)], [["from the friend"], []], "a waiting message is sent as the person who wrote it");
  const same = phone(src, srv, "p_s"), s3 = "d".repeat(64), s4 = "e".repeat(64); same.store.set("plursky_dm_secret_v1", s3); srv.up = false; await same.send(B, "before signing in"); same.c._dmAdopt(s4); await settle(); srv.up = true; await same.c.sbDMReady(); // the move goes first
  for (let i = 0; i < 2; i++) { await same.c.sbOutboxDrain(); await settle(); } assert.deepEqual([await as(s4), same.c.sbOutboxList().length], [["before signing in"], 0], "and follows that person to their account");

  // The account's secret arrives while messages are going out.
  const mid = phone(src, srv, "p_m"), m1 = "1".repeat(64), m2 = "2".repeat(64), real = srv.rpc; mid.store.set("plursky_dm_secret_v1", m1); srv.up = false; for (const t of ["m one", "m two"]) await mid.send(B, t); srv.up = true;
  let once = true; srv.rpc = async (fn, a) => { if (once && fn === "dm_send") { once = false; mid.c._dmAdopt(m2); await mid.c.sbDMReady(); } return real(fn, a); };
  await mid.c.sbOutboxDrain(); await settle(); await mid.c.sbOutboxDrain(); await settle(); assert.deepEqual([await as(m2), mid.c.toasts], [["m one", "m two"], undefined], "none is lost or overtaken when the secret changes on the way");
  const m3 = "3".repeat(64); once = true; srv.rpc = async (fn, a) => { if (once && fn === "dm_send") { once = false; mid.c._dmAdopt("7".repeat(64)); await mid.c.sbDMReady(); mid.c._dmAdopt(m3); await mid.c.sbDMReady(); } return real(fn, a); };
  const three = await mid.send(B, "m three"); srv.rpc = real; assert.deepEqual([three.error, three.queued, (await as(m3)).at(-1)], [null, false, "m three"], "nor one just written");
  // It changes twice on the way, and then the signal goes.
  const m4 = "4".repeat(64), m5 = "5".repeat(64); once = true; srv.rpc = async (fn, a) => { if (once && fn === "dm_send") { once = false; mid.c._dmAdopt(m4); await mid.c.sbDMReady(); mid.c._dmAdopt(m5); await mid.c.sbDMReady(); srv.up = false; } return real(fn, a); };
  assert.deepEqual(await mid.send(B, "m four"), { error: null, queued: true }); assert.equal(mid.c.sbOutboxList()[0].key, m5, "it waits under the last one, which a reload does not change"); srv.rpc = real; srv.up = true; await mid.c.sbOutboxDrain(); await settle(); assert.deepEqual([(await as(m5)).at(-1), mid.c.toasts], ["m four", undefined], "nor when it changes twice");
  // No room to rewrite what waits: the secret does not change yet.
  srv.up = false; await mid.send(B, "m five"); srv.up = true; mid.disk.full = "o"; mid.c._dmAdopt("6".repeat(64)); assert.equal(mid.c._dmSecret(), m5); mid.disk.full = false; await mid.c.sbOutboxDrain(); await settle(); assert.equal((await as(m5)).at(-1), "m five");

  // The secret changes again while the first one's threads are moving.
  const hop = phone(src, srv, "p_h"), h = ["8", "9", "0"].map(x => x.repeat(64)); hop.store.set("plursky_dm_secret_v1", h[0]); await hop.send(B, "from the first"); await hop.c.sbDMReady();
  once = true; srv.rpc = async (fn, a) => { if (once && fn === "dm_move") { once = false; await wait(); hop.c._dmAdopt(h[2]); assert.equal(hop.ping().dm, idOf(h[0])); await wait(); } return real(fn, a); };
  let left = []; hop.c._dmAdopt(h[1]); for (let i = 0; i < 40 && hop.ping().dm === idOf(h[0]); i++) await wait(); left = plain(vm.runInContext("_dmOld()", hop.c)); srv.rpc = real; assert.deepEqual([hop.ping().dm, left], [idOf(h[2]), []], "the last id is announced once all have moved");

  // The page is leaving, and writes are ignored: the move ends all the same.
  hop.c._dmAdopt("a1".repeat(32)); await settle(); hop.store.set("plursky_dm_old_v1", JSON.stringify([hop.c._dmSecret()])); const stay = hop.c.localStorage.removeItem; hop.c.localStorage.removeItem = () => {};
  assert.equal(await vm.runInContext("_dmMoveOld()", hop.c), null); hop.c.localStorage.removeItem = stay;

  // Something said in the older room while it is read for the last time.
  const fay = phone(src, srv, "p_fay"); await fay.c.sbDMReady(); const F = { presId: "p_fay", dm: fay.ping().dm }; await fay.send(A, "private now"); let reads = 0; ann.seen.rows = [];
  srv.rpc = async (fn, a) => { const r = await real(fn, a); if (fn === "crew_thread" && /p_fay/.test(a.p_code) && ++reads === 1) { await srv.from().insert({ crew_code: a.p_code, sender_pid: "p_fay", body: "just before", created_at: "2026-12-25T00:00:00Z" }); } return r; };
  ann.open(F); await settle(); await settle(); srv.rpc = real; assert.ok(texts(ann).includes("just before"), "is not missed"); assert.ok(plain(vm.runInContext("_dmPinOf('p_fay')", ann.c)).back, "and the older room is done after that");

  // A live message the server does not have.
  const dee = phone(src, srv, "p_dee"); await dee.c.sbDMReady(); const D = { presId: "p_dee", dm: dee.ping().dm }; ann.seen.rows = []; ann.seen.live = []; ann.open(D); await settle();
  srv.tell("crew-msgs-dm-p_ann-p_dee", { id: "d1", sender_pid: "p_dee", body: "elsewhere" }); await settle(); assert.ok(![...ann.seen.rows, ...ann.seen.live].some(m => m.body === "elsewhere"), "what the server does not have is not shown");
  let empty = 0; srv.rpc = async (fn, a) => fn === "crew_thread" ? { data: null, error: { message: "timeout" } } : real(fn, a); const off = ann.c.sbDMThread("p_ann", { presId: "p_nobody" }, () => { empty++; }, () => {}); await settle(); assert.equal(empty, 0, "a failed read is not an empty room"); srv.rpc = real; await settle(); assert.ok(empty > 0, "and is tried again"); off();

  // The secret was moved elsewhere at the moment of sending.
  const s5 = "f".repeat(64), gone = phone(src, srv, "p_g"); gone.store.set("plursky_dm_secret_v1", s5); await srv.rpc("dm_move", { p_secret: s4, p_old: s5 });
  const r = await gone.send(B, "too late"); assert.ok(r.error && !r.queued, "a message that cannot be sent says so"); assert.equal(gone.c.restarts, 0, "before the page restarts"); await settle(); assert.equal(gone.c.restarts, 1);
  const twice = phone(src, srv, "p_w"); twice.store.set("plursky_dm_secret_v1", s5); twice.c.sbOutboxAdd({ type: "dm", key: s5, to: B.dm, pid: "p_w", presId: "p_bo", name: "N", body: "x" }); twice.c.sbOutboxAdd({ type: "crew_msg", code: "crew", pid: "p_w", name: "N", body: "to all, once" });
  await twice.c.sbOutboxDrain(); assert.equal(srv.old.filter(m => m.body === "to all, once").length, 0, "nothing goes out that the restart would send again"); await settle();
  twice.disk.leaving = false; await twice.c.sbOutboxDrain(); await settle(); assert.deepEqual([srv.old.filter(m => m.body === "to all, once").length, twice.c.sbOutboxList().length], [1, 0], "and it goes out after");
  const packed = phone(src, srv, "p_k"); packed.store.set("plursky_dm_secret_v1", s5); packed.c.sbOutboxAdd({ type: "dm", key: s5, to: B.dm, pid: "p_k", presId: "p_bo", name: "N", body: "y" }); packed.c.sbOutboxAdd({ type: "crew_msg", code: "crew", pid: "p_k", name: "N", body: "behind it" });
  packed.disk.full = true; await packed.c.sbOutboxDrain(); await settle(); assert.deepEqual([packed.c.restarts, srv.old.filter(m => m.body === "behind it").length], [0, 1], "with no room to start again, the crew still gets theirs");
}

// Who a friend is, when ids change or arrive late.
async function identity(src) {
  const srv = server(), ann = phone(src, srv, "p_ann"), bo = phone(src, srv, "p_bo"), eve = phone(src, srv, "p_eve"), settle = async () => { for (let i = 0; i < 5; i++) await wait(); };
  for (const p of [ann, bo, eve]) await p.c.sbDMReady();
  const a1 = ann.ping().dm, e = eve.ping().dm, A = { presId: "p_ann" }, B = { presId: "p_bo", dm: bo.ping().dm };
  srv.old.push({ id: 7, room: "dm-p_ann-p_bo", crew_code: "dm-p_ann-p_bo", sender_pid: "p_ann", sender_name: "N", body: "last week", created_at: "2026-12-18T00:00:00Z" });
 bo.seen.ok = false; bo.open(A); await settle(); assert.deepEqual(bo.seen.rows.map(m => m.body), ["last week"], "open before the friend's id is known");
  bo.c._dmSeen("p_ann", a1); await settle(); assert.ok(!plain(vm.runInContext("_dmPins()", bo.c)).p_ann.back, "older messages with no room to store them are asked for again"); bo.seen.ok = true; vm.runInContext('_dmReopen("p_ann")', bo.c); await settle(); await ann.send(B, "private"); await settle();
  assert.deepEqual(bo.seen.live.map(m => m.body), ["private"], "it moves to the private thread on its own"); assert.ok(bo.seen.rows.some(m => m.id === 7), "with the older messages");
  bo.c._dmSeen("p_ann", e); bo.c._dmSeen("p_ann", undefined); await settle();
  await bo.send({ ...A, dm: e }, "for Ann"); eve.open(B); await settle(); bo.c._dmSeen("p_many", e); for (let i = 0; i < 260; i++) bo.c._dmSeen("p_x" + i, "d_" + sha("x" + i).slice(0, 32));
  assert.deepEqual([JSON.parse(bo.store.get("plursky_dm_pins_v1")).p_ann.id, Object.keys(JSON.parse(bo.store.get("plursky_dm_pins_v1"))).length], [a1, 201], "a long list pushes no friend out");
  srv.old.push({ id: 8, room: "dm-p_ann-p_bo", crew_code: "dm-p_ann-p_bo", sender_pid: "p_ann", body: "elsewhere", created_at: "2026-12-25T00:00:00Z" }); bo.seen.rows = []; const shut = bo.open(A); await settle(); shut(); assert.ok(!bo.seen.rows.some(m => m.body === "elsewhere"), "nor can the older room add to a private thread");
  srv.old.pop(); assert.deepEqual(eve.seen.rows, [], "a third person gets nothing"); assert.equal(srv.old.length, 1, "and nothing more goes to the older room");

  // Ann signs in to an account that already has a secret, with no signal at first.
  const s0 = ann.store.get("plursky_dm_secret_v1"), acct = "a".repeat(63) + "1", a2 = idOf(acct); srv.up = false; ann.c._dmAdopt(acct); await settle(); await bo.send(A, "waits"); srv.up = true;
  assert.equal(ann.ping().dm, a1, "the new id is announced only once the threads have moved"); let again = 0; vm.runInContext("_dmThreads", ann.c).add({ presId: "p_bo", again: () => again++ });
  srv.has = false; await ann.c.sbOutboxDrain(); await settle(); assert.deepEqual([again, ann.ping().dm], [0, a1], "and nothing reopens for a move that did not happen"); srv.has = true;
  await bo.c.sbOutboxDrain(); await ann.c.sbOutboxDrain(); await settle(); assert.deepEqual([ann.ping().dm, again], [a2, 1]);
  assert.equal(ann.store.has("plursky_dm_old_v1"), false, "the old secret is dropped once its threads are moved");
  ann.seen.rows = []; ann.open(B); await settle(); assert.deepEqual(ann.seen.rows.map(m => m.body).sort(), ["for Ann", "private", "waits"].concat(plain(vm.runInContext("_dmPins()", ann.c)).p_bo?.used ? ["last week"] : []).sort(), "every thread follows the person");
  await bo.send(A, "to the old id"); await settle(); assert.equal(ann.seen.live.at(-1).body, "to the old id", "and so does a message to the id a friend still has");
  bo.seen.live = []; await ann.send(B, "right after the move"); await settle(); assert.deepEqual(bo.seen.live.map(m => m.body).filter(b => b === "right after the move").length, 1, "a chat open during the move goes on");
  vm.runInContext("_dmAsked.clear()", bo.c); bo.c._dmSeen("p_ann", e); await settle(); assert.equal(JSON.parse(bo.store.get("plursky_dm_pins_v1")).p_ann.id, a2, "a change the server confirms is taken");
  bo.seen.live = []; await ann.send(B, "new id"); await settle(); assert.deepEqual(bo.seen.live.map(m => m.body), ["new id"], "in the thread already open");

  // A replaced secret, left on an old phone, opens nothing, and only what the server has is shown.
  const lost = phone(src, srv, "p_ann"); lost.store.set("plursky_dm_secret_v1", s0); lost.store.set("plursky_pid", "p_ann"); lost.open(B); await settle();
  assert.deepEqual([lost.seen.rows.filter(m => m.id !== 7), lost.c.restarts > 0, lost.store.has("plursky_pid"), lost.store.has("plursky_dm_secret_v1") && lost.store.get("plursky_dm_secret_v1") === s0], [[], true, false, false], "a replaced secret reads nothing and the phone starts again");
  lost.disk.leaving = false; lost.c._dmAdopt(s0); assert.notEqual(lost.c._dmSecret(), s0, "nor does it come back from the account");
  const live = bo.seen.live.length; for (const k of srv.live.keys()) if (/^dm-[0-9a-f]{64}$/.test(k)) srv.tell(k, { id: 99999, sender_pid: a2, sender_name: "N", body: "not on the server" }); await settle(); assert.equal(bo.seen.live.length, live, "a live message the server does not have is not shown");

  const pad = phone(src, srv, "p_ann3"); pad.store.set("plursky_dm_secret_v1", acct); pad.open(B); await settle(); await ann.send(B, "from the phone"); await settle();
  assert.deepEqual([pad.seen.live.at(-1).body, pad.seen.live.at(-1).sender_pid], ["from the phone", "p_ann3"], "a person's other phone shows what they sent");

  srv.up = false; const late = phone(src, srv, "p_bo"); for (const [k, v] of bo.store) late.store.set(k, v); late.open(A); await settle(); srv.up = true; await settle(); await settle();
  await ann.send(B, "signal is back"); await settle(); assert.equal(late.seen.live.at(-1)?.body, "signal is back", "a thread opened with no signal opens later");

  const tight = phone(src, srv, "p_t"); tight.disk.full = true; const s1 = tight.c._dmSecret(); assert.equal(tight.c._dmSecret(), s1, "one secret while storage is full");
  await tight.c.sbDMReady(); assert.deepEqual([tight.ping(), vm.runInContext("_dmShown", tight.c)], [null, null], "not announced while a reload would lose it, nor by the next join"); assert.match(SRC, /pingCode, dm: _dmShown, ts/); const nOld = srv.old.length; await tight.send(B, "tight"); assert.equal(srv.old.length, nOld + 1);
  tight.c._dmAdopt(acct); assert.equal(tight.c._dmSecret(), s1, "nor given up while the old one cannot be remembered");
  tight.disk.full = false; tight.c._dmSecret(); assert.equal(tight.store.get("plursky_dm_secret_v1"), s1, "stored once there is room"); await settle(); assert.equal(tight.ping().dm, idOf(s1), "and announced then"); tight.c._dmAdopt(acct); assert.equal(tight.c._dmSecret(), acct);
  vm.runInContext(fn(src, "function _mergeStored("), tight.c); const both = (keepOld) => JSON.parse(tight.c._mergeStored("plursky_dm_pins_v1", '{"p":{"id":"known"}}', '{"p":{"id":"met signed out"},"q":{"id":"new"}}', keepOld));
  assert.deepEqual([both(true).p.id, both(true).q.id, both(false).p.id], ["known", "new", "met signed out"], "signing in keeps the friend already known");
  const lent = phone(src, srv, "p_l"); lent.store.set("plursky_aside_v1~u1~x~", "1"); lent.store.set("plursky_pid", "p_l"); lent.c._dmSecret(); lent.c._dmAdopt(acct); assert.deepEqual([lent.store.has("plursky_pid"), lent.c.restarts, lent.store.get("plursky_dm_secret_v1")], [false, 1, acct], "the account starts under a new crew id, which friends meet afresh"); assert.equal(lent.store.has("plursky_dm_old_v1"), false, "on a phone accounts share, no one's threads are moved to another");
}

// The thread on screen.
function screen(src) {
  const c = vm.createContext({}); vm.runInContext(src.match(/^const _msgNo = .*$/m)[0] + fn(src, "function _joinThread(") + fn(src, "function _isLater("), c); const join = (t, r) => plain(c._joinThread(t, r)), me = (text, o) => ({ from: "me", text, ts: 5, status: "sent", ...o });
  assert.deepEqual(join([me("here")], []), [me("here")], "a reload built before my message keeps it");
  assert.deepEqual(join([{ id: 1, from: "them", text: "old", ts: 1 }], []).length, 1, "an empty answer clears nothing");
  assert.deepEqual(join([me("here", { status: "queued" })], [me("here", { id: "d4" })]), [me("here", { id: "d4" })], "a waiting message becomes its server copy");
  assert.deepEqual(join([me("ok", { id: "d1", ts: 1 }), me("ok", { ts: 9 })], [me("ok", { id: "d1", ts: 1 })]).length, 2, "the same words sent twice are two messages");
  assert.deepEqual(join([me("a", { id: "d1" })], [me("a", { id: "d1" })]).length, 1);
  assert.deepEqual(join([me("mine", { ts: 9 })], [me("from my iPad", { id: "d2", ts: 7 })]).map(m => m.text), ["from my iPad", "mine"], "one from another phone is added, in order");
  assert.equal(join([me("ok", { id: "d1" })], [me("ok", { id: "d2" })]).length, 2, "a later message with the same words is its own");
  assert.equal(join([me("OMW", { ts: 9e8 })], [me("OMW", { id: "d9", ts: 1 })]).length, 2, "last week's quick reply does not replace today's");
  assert.equal(c._joinThread([me("hi", { ts: 9e8 })], [me("hi", { id: "d9", ts: 1 })], true).length, 1, "a live copy counts on a phone with a fast clock");
  vm.runInContext(fn(src, "function _threadAfter("), c); // the numbers decide when known
  assert.deepEqual(plain(c._threadAfter([{ id: 4 }, { id: "d9" }, { id: "d7" }, {}], { "": 0, d: 0 })), { "": 4, d: 9 });
  assert.deepEqual(plain(c._threadAfter([{ id: "d8" }], {})), {}, "a stored thread not read again yet may be behind"); assert.deepEqual(plain(c._threadAfter([{ id: 4 }, { id: "d8" }, {}])), { "": 4, d: 8 });
  assert.equal(join([me("OMW", { ts: 9e8, after: { "": 3 } })], [me("OMW", { id: 4, ts: 1 })]).length, 1, "a fast clock makes no second copy");
  assert.equal(join([me("OMW", { ts: 9, after: { "": 4 } })], [me("OMW", { id: 4, ts: 9 })]).length, 2, "an earlier message is not this one");
  const wait9 = { ts: 9e8, status: "queued", seen: { "": 0, d: 3 } }; assert.equal(join([me("OMW", wait9)], [me("OMW", { id: "d4", ts: 1 })]).length, 1, "nor on a chat not read before");
  assert.equal(join([me("OMW", wait9)], [me("OMW", { id: "d3", ts: 1 })]).length, 2, "one already here is not it");
  assert.equal(join([me("OMW", { ...wait9, seen: plain(c._threadAfter([])) })], [me("OMW", { id: "d4", ts: 1 })]).length, 2, "on a new phone last week's is not it");
  assert.equal(join([me("x", { status: "failed" })], [me("x", { id: "d3" })]).length, 2);
}
const MAP = readFileSync(new URL("../map.jsx", import.meta.url), "utf8"), all = async (src, map) => { await run(src); await identity(src); await between(src); screen(map); };
await all(SRC, MAP); console.log("ok: direct messages stay between two people");
if (process.argv.includes("--self-test")) {
  const mutants = {
    "secret shared as the id": ['id: "d_" + h.slice(0, 32)', 'id: "d_" + secret.slice(0, 32)'],
    "always the shared room": ["if (!to) return older();", "return older();"],
    "private message falls back": ["if (!r.missing || _dmPinOf(friend.presId)?.used) {", "if (!r.missing) {"],
    "waiting message falls back": ["if (_dmPinOf(dm.presId)?.used) { sbOutboxBumpAttempts(e.id); continue; }", ""],
    "older room left too early": ["if (stored && last) {", "if (stored && to) {"],
    "older room not live": ["if (!done()) stopOlder = ", "if (false) stopOlder = "],
    "older queue stays older": ['e.type === "dm" ? e : _dmWaiting(e)', 'e.type === "dm" ? e : null'],
    "older queue sent as the next person": ["|| e.pid !== pid ||", "||"],
    "failed read not retried": ["if (on() && r.error && !r.refused) later(reload);", ""],
    "weak-signal mode stays": ["if (!r.error) { window.plurskyNoteNetQueued?.(false); return", "if (!r.error) { return"],
    "waiting message sent as the next person": ["_dmSendAs(key, { p_other: dm.to", "_dmSendAs(_dmSecret(), { p_other: dm.to"],
    "waiting message left behind": ["!(_dmRekey(was, secret) && ", "!("],
    "a change on the way is not followed": ["if (!r.dead || _dmKeyOf(key) === k) return r;", "return r;"],
    "followed one step only": ["while (key !== _dmSecret()", "if (key !== _dmSecret()"],
    "waits under a replaced secret": ["key: _dmKeyOf(key), to", "key, to"],
    "changed with no room to rewrite": ["JSON.stringify(list.map(e => e.key === from ? { ...e, key: to } : e))))) return false;", "JSON.stringify(list.map(e => e.key === from ? { ...e, key: to } : e)))))\n;"],
    "later message overtakes a waiting one": ["const r = wait(); sbOutboxDrain(); return r;", ""],
    "later message overtakes one on its way": ["(_dmLines.get(friend.presId) || Promise.resolve())", "Promise.resolve()"],
    "waiting for the next round": ["const r = wait(); sbOutboxDrain(); return r;", "return wait();"],
    "written while going out is left": ["sbOutboxList().find(x => !tried.has(x.id))", "(tried.all ||= sbOutboxList()).find(x => !tried.has(x.id))"],
    "lost and called waiting": [" && sbOutboxList().some(e => e.id === id);", ";"],
    "full phone called waiting": ["return _withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))) &&", "_withRoom(() => localStorage.setItem(OUTBOX_KEY, JSON.stringify(list))); return true ||"],
    "full phone, crew message called waiting": ["body: trimmed })) return { error: \"no_room\", queued: false };\n    return { error: null, queued: true };\n  }\n  window", "body: trimmed })) return { error: null, queued: true };\n    return { error: null, queued: true };\n  }\n  window"],
    "a turn taken by the next person": ["const r = await _dmSendAs(key,", "const r = await _dmSendAs(_dmSecret(),"],
    "weak signal never ends": ["sbOutboxRemove(e.id);\n        window.plurskyNoteNetQueued?.(false);", "sbOutboxRemove(e.id);"],
    "crew held up by a full phone": ["continue; // no room to do that yet", "break; // no room to do that yet"],
    "last older read misses one": ["if (again) continue;", ""],
    "sent again after the restart": ["if (_dmRefused(_dmSecret())) break;", "if (_dmRefused(_dmSecret())) continue;"],
    "older live message trusted": ["for (const m of rows) if (heard.delete(m.id)) onMessage(m);", "for (const h of heard) onMessage(rows.find(m => m.id === h) || { id: h, body: \"elsewhere\" }); heard.clear();"],
    "failed read taken as empty": ["if (!rows) { timerOlder", "if (!rows) { onRows([], \"\"); timerOlder"],
    "failed older read not retried": ["timerOlder = setTimeout(older, _DM_RETRY_MS); break;", "break;"],
    "restart before the message is marked": ["if (dead) setTimeout(() => _dmRefused(secret), 0);", "if (dead) _dmRefused(secret);"],
    "refused message shown as waiting": ["/^(22|23|28|42)/", "/^(22|23|42)/"],
    "sent to the shared room": ["  if (to) {\n", "  if (false) {\n"],
    "never the older room": ["if (r.missing && !pin?.used) return older();", "if (r.missing && !pin?.used) return;"],
    "new phone keeps its own id": ["  if (!_withRoom(() => localStorage.setItem(_DM_KEY, secret))) return;\n", ""],
    "waiting message forgotten": ['if (e.type !== "crew_msg" && e.type !== "dm") continue;', 'if (e.type !== "crew_msg") continue;'],
    "stop does not stop": ["return () => { _dmThreads.delete(t); turn++; quiet(); };", "return () => {};"],
    "sender shown as the friend": ["m.sender_pid === me ? myPid : friend.presId", "friend.presId"],
    "any announced id taken": ["const now = r.data?.other;", "const now = id;"],
    "no first id kept": ["return pin ? pin.id : _isDmId", "return _isDmId"],
    "announced with one still to move": ["for (let old; (old = _dmOld()[0]);) {", "for (const old of _dmOld()) {"],
    "old threads left behind": [" && _dmReplaced(was))) return;", ")) return;"],
    "a move with no signal forgotten": ["if (r.error) return null; moved++; }", "}"],
    "open thread keeps the old id": ["if (t.presId === presId) t.again(); }", "; }"],
    "older messages gone": ["rows = await sbCrewFetchMessages(code, 100, true).catch(() => null);", "rows = [];"],
    "no second try": ["if (!r.refused) later(open); return;", "return;"],
    "waiting message stuck": ["sent = await _sbCrewInsertRaw(sbDMRoomCode(e.pid, dm.presId), e.pid, e.name, e.body);", ""],
    "a new secret each time": ["? null : secret;", "? null : null;"],
    "older room read again": ["{ used: 1, back: 1 });", "{ used: 1 });"],
    "friends pushed out": ["filter(k => !all[k].used)", "filter(k => k)"],
    "announced before the move": ["if (moved === null || _dmFull) return;", ""],
    "older messages never stored": ["if (stored && last)", "if (last)"],
    "stored late, never announced": ["{ sbDMReady(); for", "{ for"],
    "old crew id kept on a shared phone": ['{ try { localStorage.removeItem("plursky_pid"); } catch {} return', "{ return"],
    "moved on a shared phone": ["if (!shared && !(_dmRekey(", "if (!(_dmRekey("],
    "newer friend id wins at sign-in": ["keepOld ? { ...b, ...a } : { ...a, ...b }", "{ ...a, ...b }"],
    "live message trusted": ["if (row) onMessage(row);\n      onRows(rows, \"d\")", "if (id) onMessage(row || { id, body: \"elsewhere\" });\n      onRows(rows, \"d\")"],
    "refused secret kept": ["if (dead) setTimeout(() => _dmRefused(secret), 0);", ""],
    "refused secret taken back": ["secret === _dmDead() || ", ""],
    "open chat misses the move": ["() => { if (on()) begin(); })", "() => {})"],
    "malformed id kept": ['/^d_[0-9a-f]{32}$/.test(l.dm || "") ? l.dm : undefined', "l.dm"],
  };
  for (const [name, [a, b]] of Object.entries(mutants)) {
    assert.equal(SRC.split(a).length, 2, "mutant does not apply once: " + name);
    let caught = false; try { await all(SRC.replace(a, () => b), MAP); } catch { caught = true; }
    assert.ok(caught, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
  }
  for (const [name, [a, b]] of Object.entries({
    "sent twice shown once": ["m.id == null && m.from", "m.from"],
    "waiting message shown twice": ["if (i >= 0) out[i] = r; else out.push(r);", "out.push(r);"],
    "an old message takes a new one's place": [" && (live || _isLater(r, m))", ""],
    "a stored number trusted": ["(!heard || n[0] in out)", "true"],
    "a fast clock shows it twice": ["if (after != null) return n[1] > after;", ""],
    "a waiting one shown twice after a wrong clock": [" || (seen != null && n[1] > seen && m.status === \"queued\")", ""],
    "a reload clears the thread": ["return same || m;", "return same || { ...m, from: 0 };"],
  })) {
    assert.equal(MAP.split(a).length, 2, "mutant does not apply once: " + name);
    let caught = false; try { screen(MAP.replace(a, () => b)); } catch { caught = true; }
    assert.ok(caught, "mutant survived: " + name); console.log(`ok: caught "${name}"`);
  }
}
process.exit(0);
