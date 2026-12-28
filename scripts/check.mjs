#!/usr/bin/env node
// `npm run check`: the fast half of CI. Types, lint, festival data and iPhone
// settings in about ten seconds with no browser, so there is no reason not to
// run it before a push. CI runs it on every pull request (sanity.yml) and again
// before plursky.com is published (pages.yml), which also covers a direct push.
//
//   npm run check                       everything, all failures shown
//   npm run check:update                take fixed problems off the known lists
//   node scripts/check.mjs --deploy     as CI, but a stale known list only warns
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const update = process.argv.includes("--update"), deploy = process.argv.includes("--deploy");
const eslint = path.join(root, "node_modules/eslint/bin/eslint.js");
const CHECKS = [
  ["types", ["scripts/check-types.mjs", ...(update ? ["--update"] : deploy ? ["--tolerate-stale"] : [])]],
  ["lint", [eslint, "*.jsx", ...(update ? ["--prune-suppressions"] : deploy ? ["--pass-on-unpruned-suppressions"] : [])]],
  ["festival data", ["scripts/check-festival-data.mjs"]],
  ["platform", ["scripts/check-platform.mjs"]],
  ["guardrails", ["scripts/test-guardrails.mjs"]],
  ["design guide", ["scripts/test-design-guide.mjs"]],
];
const run = ([name, args]) => new Promise(done => {
  let out = "";
  const p = spawn(process.execPath, args, { cwd: root });
  p.stdout.on("data", d => { out += d; }); p.stderr.on("data", d => { out += d; });
  p.on("error", e => done({ name, ok: false, out: String(e) }));
  p.on("close", code => done({ name, ok: code === 0, out }));
});

const results = await Promise.all(CHECKS.map(run));
for (const r of results) console.log(r.out.trim() || `${r.ok ? "✓" : "✗"} ${r.name}`);
const failed = results.filter(r => !r.ok).map(r => r.name);
if (failed.length) { console.error(`\n✗ check failed: ${failed.join(", ")}`); process.exit(1); }
console.log("✓ check passed");
