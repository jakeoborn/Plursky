#!/usr/bin/env node
// The last step of sanity.yml: did the parallel parts of verify.mjs, together,
// run every gate? Reads the receipts the parts left (see lib/verify-shards.mjs).
//   node scripts/check-verify-receipts.mjs <dir> <number of parts>
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { checkReceipts } from "./lib/verify-shards.mjs";

const [dir, parts] = process.argv.slice(2);
const n = Number(parts);
if (!dir || !Number.isInteger(n) || n < 1) { console.error("usage: check-verify-receipts.mjs <dir> <number of parts>"); process.exit(2); }

const receipts = readdirSync(dir, { recursive: true }).filter(f => f.endsWith(".json"))
  .map(f => JSON.parse(readFileSync(join(dir, f), "utf8")));
const problems = checkReceipts(receipts, n);
if (problems.length) {
  for (const p of problems) console.error(`  ✗ ${p}`);
  console.error(`\n✗ the parts did not cover verify.mjs (${problems.length} problem(s))`);
  process.exit(1);
}
const ran = receipts.flatMap(r => r.ran.map(x => ({ ...x, shard: r.shard }))).sort((a, b) => b.seconds - a.seconds);
const total = r => r.ran.reduce((s, x) => s + x.seconds, 0);
console.log(`✓ all ${ran.length} gates ran, each once, across ${n} parts`);
console.log("\nSeconds per part (rebalance in scripts/verify-weights.json when one runs long):");
for (const r of receipts.sort((a, b) => parseInt(a.shard) - parseInt(b.shard))) console.log(`  ${r.shard.padEnd(6)} ${total(r)}`);
console.log("\nSlowest gates:");
for (const x of ran.slice(0, 40)) console.log(`  ${String(x.seconds).padStart(5)}  ${x.key}  (part ${x.shard})`);
