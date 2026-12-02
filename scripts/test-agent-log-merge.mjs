#!/usr/bin/env node
// Self-test for scripts/lib/agent-log-merge.mjs and scripts/resolve-agent-log.mjs.
// Part 1 checks the merge on small fixtures, including every case where it must
// refuse. Part 2 makes a real conflict in a throwaway git repo and runs the
// script the way a person would, so git's own conflict stages are the input.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mergeAgentLog } from "./lib/agent-log-merge.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
let checks = 0;
const fail = (m) => { console.error(`✗ agent-log merge: ${m}`); process.exit(1); };
const eq = (a, b, m) => { checks++; if (a !== b) fail(`${m}\n  want: ${JSON.stringify(b)}\n  got:  ${JSON.stringify(a)}`); };

const e = (ts, text) => `- 2026-${ts} CT | Author: Claude | Lane: Test | ${text}`;
const log = (entries, { format = "Entries are reverse chronological.", tail = ["## Spec Tracker", "", "- row"] } = {}) =>
  ["# Agent Log", "", "## Format", "", format, "", "## Entries", ...entries, "", ...tail, ""].join("\n");
const entriesOf = (text) => { const L = text.split("\n"); const s = L.indexOf("## Entries"); const out = [];
  for (let i = s + 1; i < L.length && !L[i].startsWith("## "); i++) if (L[i].trim()) out.push(L[i]); return out; };

const A = e("11-01 09:00", "base A"), B0 = e("10-30 08:00", "base B");
const base = log([A, B0]);
const ours1 = e("11-02 10:00", "ours new"), theirs1 = e("11-03 11:00", "theirs newer");

// 1. Theirs adds a newer entry than ours: it goes on top.
let r = mergeAgentLog(base, log([ours1, A, B0]), log([theirs1, A, B0]));
eq(r.ok, true, "both sides add: merges");
eq(entriesOf(r.text).join("\n"), [theirs1, ours1, A, B0].join("\n"), "newer incoming entry lands above ours");
eq(r.added, 1, "one incoming entry counted");

// 2. Theirs adds an older entry than ours: it goes below ours, above the base.
const theirsOld = e("11-01 12:00", "theirs older");
r = mergeAgentLog(base, log([ours1, A, B0]), log([theirsOld, A, B0]));
eq(entriesOf(r.text).join("\n"), [ours1, theirsOld, A, B0].join("\n"), "older incoming entry lands below ours");

// 3. Same timestamp: ours stays first.
const tie = e("11-02 10:00", "theirs same minute");
r = mergeAgentLog(base, log([ours1, A, B0]), log([tie, A, B0]));
eq(entriesOf(r.text).join("\n"), [ours1, tie, A, B0].join("\n"), "equal timestamps keep ours first");

// 4. Incoming entry older than everything: goes last in Entries, before the blank line and next heading.
const ancient = e("01-01 00:00", "theirs ancient");
r = mergeAgentLog(base, log([ours1, A, B0]), log([A, B0, ancient]));
eq(entriesOf(r.text).at(-1), ancient, "oldest incoming entry goes last");
eq(r.text.includes(`${ancient}\n\n## Spec Tracker`), true, "blank line before the next heading is kept");

// 5. The same new entry on both sides appears once.
r = mergeAgentLog(base, log([ours1, A, B0]), log([ours1, A, B0]));
eq(entriesOf(r.text).filter((l) => l === ours1).length, 1, "identical entry on both sides kept once");

// 6. Hard stops: an existing entry edited or removed on either side.
const edited = A.replace("base A", "base A, edited");
r = mergeAgentLog(base, log([ours1, A, B0]), log([theirs1, edited, B0]));
eq(r.ok, false, "theirs edited an entry: refuses");
r = mergeAgentLog(base, log([ours1, edited, B0]), log([theirs1, A, B0]));
eq(r.ok, false, "ours edited an entry: refuses");
r = mergeAgentLog(base, log([ours1, A]), log([theirs1, A, B0]));
eq(r.ok, false, "ours removed an entry: refuses");
r = mergeAgentLog(base, log([ours1, A, B0]), log([theirs1, A]));
eq(r.ok, false, "theirs removed an entry: refuses");

// 7. Text outside Entries: a one-sided change merges, a two-sided clash refuses.
r = mergeAgentLog(base, log([ours1, A, B0]), log([theirs1, A, B0], { tail: ["## Spec Tracker", "", "- row", "- theirs row"] }));
eq(r.ok && r.text.includes("- theirs row"), true, "one-sided change outside Entries is merged");
r = mergeAgentLog(base, log([ours1, A, B0], { format: "ours wording" }), log([theirs1, A, B0], { format: "theirs wording" }));
eq(r.ok, false, "both sides changed the same outer line: refuses");

// 8. Input that is already out of order, or a non-entry line, refuses.
r = mergeAgentLog(base, log([A, ours1, B0]), log([theirs1, A, B0]));
eq(r.ok, false, "ours not newest first: refuses");
r = mergeAgentLog(base, log([ours1, A, B0]), log(["stray note", A, B0]));
eq(r.ok, false, "incoming non-entry line: refuses");

// Part 2: the real script against git's conflict stages.
const repo = mkdtempSync(join(tmpdir(), "agent-log-resolve-"));
try {
  const g = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  g("init", "-q", "-b", "main");
  g("config", "user.email", "test@example.invalid"); g("config", "user.name", "test");
  g("config", "commit.gpgsign", "false");
  const write = (t) => writeFileSync(join(repo, "AGENT_LOG.md"), t);
  const run = () => spawnSync(process.execPath, [join(HERE, "resolve-agent-log.mjs")], { cwd: repo, encoding: "utf8" });
  write(base); g("add", "."); g("commit", "-qm", "base");
  g("checkout", "-qb", "branch"); write(log([ours1, A, B0])); g("commit", "-qam", "ours");
  g("checkout", "-q", "main"); write(log([theirs1, A, B0])); g("commit", "-qam", "theirs");
  g("checkout", "-q", "branch");
  checks++; if (spawnSync("git", ["merge", "-q", "main"], { cwd: repo }).status === 0) fail("fixture merge should conflict");
  const ok = run();
  eq(ok.status, 0, `script resolves a real conflict (stderr: ${ok.stderr.trim()})`);
  eq(entriesOf(readFileSync(join(repo, "AGENT_LOG.md"), "utf8")).join("\n"), [theirs1, ours1, A, B0].join("\n"), "script writes newest-first entries");
  eq(g("diff", "--name-only", "--diff-filter=U").trim(), "", "script stages the file");
  g("commit", "-qm", "merge");

  // An edit on the incoming side: exit 2, file left conflicted.
  g("checkout", "-q", "main"); write(log([theirs1, edited, B0])); g("commit", "-qam", "theirs edits");
  g("checkout", "-q", "branch"); write(log([e("11-04 09:00", "ours later"), theirs1, ours1, A, B0])); g("commit", "-qam", "ours again");
  spawnSync("git", ["merge", "-q", "main"], { cwd: repo });
  const before = readFileSync(join(repo, "AGENT_LOG.md"), "utf8");
  const stop = run();
  eq(stop.status, 2, "script stops on an edited entry");
  eq(readFileSync(join(repo, "AGENT_LOG.md"), "utf8"), before, "a stop leaves the file untouched");
  eq(g("diff", "--name-only", "--diff-filter=U").trim(), "AGENT_LOG.md", "a stop leaves the conflict for a person");
} finally {
  rmSync(repo, { recursive: true, force: true });
}

console.log(`✓ agent-log merge: ${checks} checks (newest-first placement, ties, one-sided outer edits, hard stops on any edited entry, real git conflict end to end)`);
