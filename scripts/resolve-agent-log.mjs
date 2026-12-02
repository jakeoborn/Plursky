#!/usr/bin/env node
// Resolve an AGENT_LOG.md conflict after merging main into a branch:
//
//   git merge origin/main          # stops on AGENT_LOG.md
//   node scripts/resolve-agent-log.mjs
//
// It reads the three versions git kept for the conflict (base, ours, theirs),
// keeps every new entry from both sides in newest-first order, writes the file
// and stages it. When it cannot be sure (an existing entry was edited on the
// incoming side, or the text around the entries conflicts) it changes nothing
// and exits 2, and you merge by hand as before.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { mergeAgentLog } from "./lib/agent-log-merge.mjs";

const FILE = "AGENT_LOG.md";
const git = (...a) => execFileSync("git", a, { encoding: "utf8", maxBuffer: 1 << 28 });
const root = git("rev-parse", "--show-toplevel").trim();
const stage = (n) => {
  try { return git("show", `:${n}:${FILE}`); } catch { return null; }
};
const [base, ours, theirs] = [1, 2, 3].map(stage);
if (ours === null || theirs === null) {
  console.error(`${FILE} is not in a conflicted merge here; nothing to resolve.`);
  process.exit(1);
}
const r = mergeAgentLog(base ?? "", ours, theirs);
if (!r.ok) {
  console.error(`Not resolved: ${r.reason}. Merge ${FILE} by hand.`);
  process.exit(2);
}
writeFileSync(join(root, FILE), r.text);
git("add", "--", FILE);
console.log(`${FILE} resolved: ${r.added} incoming entr${r.added === 1 ? "y" : "ies"} placed newest first, and staged.`);
