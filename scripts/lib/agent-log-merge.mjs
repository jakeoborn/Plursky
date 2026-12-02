// Three-way merge for AGENT_LOG.md, used after a conflicted catch-up merge
// (scripts/resolve-agent-log.mjs). Both branches add entries at the top of
// "## Entries", so git sees two edits of the same lines and stops. This merge
// keeps every new entry from both sides and puts each one where the
// newest-first order gate in verify.mjs expects it.
//
// It refuses, and leaves the conflict for a person, when it cannot be sure:
// - either side edited or removed an entry that is in the base (union-style
//   merging would keep the old and new copies side by side, unseen);
// - the text outside "## Entries" conflicts;
// - any side's Entries section is not already newest first.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ENTRY = /^- (\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))? CT \| /;
const PLACEHOLDER = "<<AGENT_LOG ENTRIES>>";

export const entryKey = (line) => {
  const m = ENTRY.exec(line);
  return m ? `${m[1]} ${m[2] || "00:00"}` : null;
};

// Split into the text around the Entries section and the section's own lines.
export function splitLog(text) {
  const lines = text.split("\n");
  const start = lines.indexOf("## Entries");
  if (start < 0) return null;
  let end = start + 1;
  while (end < lines.length && !lines[end].startsWith("## ")) end++;
  // Trailing blank lines before the next heading belong to the outer text, so
  // a new entry is never inserted after them.
  while (end > start + 1 && lines[end - 1] === "") end--;
  return {
    outer: [...lines.slice(0, start + 1), PLACEHOLDER, ...lines.slice(end)].join("\n"),
    entries: lines.slice(start + 1, end),
  };
}

const sorted = (section) => {
  let prev = null;
  for (const l of section) {
    const k = entryKey(l);
    if (k === null) continue;
    if (prev !== null && k > prev) return false;
    prev = k;
  }
  return true;
};

function merge3(base, ours, theirs) {
  const dir = mkdtempSync(join(tmpdir(), "agent-log-merge-"));
  try {
    const [b, o, t] = ["base", "ours", "theirs"].map((n) => join(dir, n));
    writeFileSync(b, base); writeFileSync(o, ours); writeFileSync(t, theirs);
    const r = spawnSync("git", ["merge-file", "-p", o, b, t], { encoding: "utf8", maxBuffer: 1 << 28 });
    return r.status === 0 ? r.stdout : null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function mergeAgentLog(base, ours, theirs) {
  const [B, O, T] = [base, ours, theirs].map(splitLog);
  if (!B || !O || !T) return { ok: false, reason: "a side has no '## Entries' section" };
  for (const [name, s] of [["base", B], ["ours", O], ["theirs", T]]) {
    if (!sorted(s.entries)) return { ok: false, reason: `${name} is not newest first already` };
  }
  const oursSet = new Set(O.entries), theirsSet = new Set(T.entries), baseSet = new Set(B.entries);
  // An existing entry edited on EITHER side always stops: this merge only
  // ever adds whole new entries, and an edit is a person's call.
  for (const [name, set] of [["ours", oursSet], ["theirs", theirsSet]]) {
    const changed = B.entries.filter((l) => entryKey(l) !== null && !set.has(l));
    if (changed.length) {
      return { ok: false, reason: `${name} edited or removed ${changed.length} existing entr${changed.length === 1 ? "y" : "ies"}: ${changed[0].slice(0, 60)}` };
    }
  }
  const outer = merge3(B.outer, O.outer, T.outer);
  if (outer === null) return { ok: false, reason: "the text outside '## Entries' conflicts" };

  // Start from ours and insert each entry only theirs added, before the first
  // strictly older entry, so equal timestamps keep ours first.
  const result = [...O.entries];
  let added = 0;
  for (const line of T.entries) {
    if (baseSet.has(line) || oursSet.has(line)) continue;
    const k = entryKey(line);
    if (k === null) {
      if (line.trim()) return { ok: false, reason: `theirs added a line that is not an entry: ${line.slice(0, 60)}` };
      continue;
    }
    let at = result.findIndex((l) => entryKey(l) !== null && entryKey(l) < k);
    if (at < 0) at = result.length;
    result.splice(at, 0, line);
    added++;
  }
  return { ok: true, added, text: outer.replace(PLACEHOLDER, result.join("\n")) };
}
