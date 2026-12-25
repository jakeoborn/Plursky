#!/usr/bin/env node
// The parallel split of verify.mjs (lib/verify-shards.mjs): whatever the number
// of parts and whatever is in verify-weights.json, every gate runs in exactly
// one part, and the receipt check fails on a gap, a repeat or a missing part.
import { readFileSync } from "node:fs";
import { shardedExec, checkReceipts, partition, parsePart } from "./lib/verify-shards.mjs";

let checks = 0; const problems = [];
const check = (ok, msg) => { checks++; if (!ok) problems.push(msg); };
const throws = (fn) => { try { fn(); return false; } catch { return true; } };
const node = process.execPath;

// A stand-in for verify.mjs: gates in order, some weighed, some new, one run twice.
const GATES = [...Array.from({ length: 23 }, (_, i) => [node, [`scripts/test-g${i}.mjs`]]),
  ["node", ["scripts/gen.mjs", "--check"]], [node, ["scripts/gen.mjs", "--self-test"]], [node, ["scripts/test-g3.mjs"]]];
const weights = { "scripts/test-g3.mjs": 400, "scripts/test-g7.mjs": 90, "scripts/gen.mjs --check": 50, "scripts/removed.mjs": 70 };
const walk = (shard, gates = GATES) => {
  const started = [];
  const run = shardedExec((cmd, args) => { started.push([cmd, ...args].join(" ")); return "out"; }, { shard, weights, log: () => {} });
  run("git", ["ls-files"]);
  for (const [c, a] of gates) run(c, a);
  return { started, receipt: run.receipt() };
};

for (const n of [1, 2, 3, 10, 40]) {
  const parts = Array.from({ length: n }, (_, i) => walk(`${i + 1}/${n}`));
  const started = parts.flatMap(p => p.started.filter(s => !s.startsWith("git"))).sort();
  check(JSON.stringify(started) === JSON.stringify(GATES.map(([c, a]) => [c, ...a].join(" ")).sort()), `${n} parts: the gates started are not the gates listed`);
  check(parts.every(p => p.started.includes("git ls-files")), `${n} parts: a git call was skipped in some part`);
  const problemsN = checkReceipts(parts.map(p => p.receipt), n);
  check(!problemsN.length, `${n} parts: a complete run was refused: ${problemsN.join("; ")}`);
}
const whole = walk(undefined);
check(whole.receipt.ran.length === GATES.length, "with no VERIFY_SHARD, every gate runs");

// A gate that fails must throw through, never read as a skip.
check(throws(() => shardedExec(() => { throw new Error("red"); }, { shard: "1/1", log: () => {} })(node, ["scripts/x.mjs"])), "a failing gate did not throw");
for (const bad of ["0/3", "4/3", "3", "a/b", "1/0", " 1/3"]) check(throws(() => parsePart(bad)), `"${bad}" was accepted as a part`);

// The receipt check catches each way coverage could be lost.
const good = () => [1, 2, 3].map(k => structuredClone(walk(`${k}/3`).receipt));
const heavy = good().findIndex(r => r.ran.length > 0);
const BROKEN = [
  ["a part missing", r => r.slice(1)],
  ["a part twice", r => [r[0], r[0], r[2]]],
  ["a gate nobody ran", r => { r[heavy].ran.pop(); return r; }],
  ["a gate run twice", r => { r[(heavy + 1) % 3].ran.push(r[heavy].ran[0]); return r; }],
  ["parts that saw different lists", r => { r[1].seen.pop(); return r; }],
  ["nothing seen", r => r.map(x => ({ ...x, seen: [], ran: [] }))],
  ["receipts from another split", r => r.map((x, i) => ({ ...x, shard: `${i + 1}/4` }))],
];
let caught = 0;
for (const [name, brk] of BROKEN) { const hit = checkReceipts(brk(good()), 3).length > 0; check(hit, `not caught: ${name}`); if (hit) caught++; }

// The real weights: positive numbers, each for a script that exists.
const real = JSON.parse(readFileSync(new URL("./verify-weights.json", import.meta.url), "utf8"));
for (const [k, w] of Object.entries(real)) {
  check(Number.isFinite(w) && w > 0, `verify-weights.json: ${k} weighs ${w}`);
  check(!throws(() => readFileSync(new URL(`../${k.split(" ")[0]}`, import.meta.url))), `verify-weights.json: ${k} names no script`);
}
const items = Array.from({ length: 17 }, (_, i) => i);
check(partition(items, 4, i => i).flat().sort((a, b) => a - b).join() === items.join(), "partition lost or repeated an item");

if (problems.length) {
  console.error(`✗ verify parts: ${problems.length} of ${checks} checks failed`);
  for (const p of problems) console.error(`  ✗ ${p}`);
  process.exit(1);
}
console.log(`  ✓ verify parts: ${checks} checks — every gate in exactly one part, ${caught}/${BROKEN.length} coverage gaps caught`);
