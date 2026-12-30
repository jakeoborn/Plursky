#!/usr/bin/env node
// The verify gate — the one CLAUDE.md §2 and AGENTS.md §2 rule 2 demand.
//
// `scripts/build.mjs` only COPIES files. A green "[build] dist/ ready" means
// nothing was validated, so every change has needed a manual Babel transform
// plus a manual headless mount probe. Manual means skippable, and it means the
// local check and CI can drift apart. This is that check as code, run by both.
//
//   node scripts/verify.mjs              # parse gate + mount probe
//   node scripts/verify.mjs --parse-only # skip the browser (no network needed)
//   VERIFY_SHARD=3/10 node scripts/verify.mjs  # one of ten parallel parts (CI)
//
// Exits non-zero on the first failure.

import * as fs from "node:fs";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync as execFileSyncRaw } from "node:child_process";
import { transformAsync, parseSync, traverse } from "@babel/core";
import { shardedExec } from "./lib/verify-shards.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FESTIVAL_MODULES = readdirSync(join(ROOT, "data", "festivals"))
  .filter(f => f.endsWith(".js")).sort();
// Every gate below starts through this, which is what lets CI run them in
// parallel parts and prove that none was skipped (scripts/lib/verify-shards.mjs).
const execFileSync = shardedExec(execFileSyncRaw, {
  shard: process.env.VERIFY_SHARD,
  weights: JSON.parse(readFileSync(join(ROOT, "scripts/verify-weights.json"), "utf8")),
});
const fail = m => { console.error(`\n✗ ${m}`); process.exit(1); };
// Why a gate's child process failed, ahead of its output. A gate that printed
// every check green and then hit its timeout or was killed must not read like
// a failed check (2026-12-02: two such runs looked like real ✗ and passed alone).
const gateDetail = e => {
  const why = e?.code === "ETIMEDOUT" ? `gate timeout, killed by ${e.signal || "signal"}`
    : e?.signal ? `killed by ${e.signal}`
    : typeof e?.status === "number" ? `exit ${e.status}`
    : e?.code ? String(e.code) : String(e?.message || "").split("\n")[0];
  const out = [e?.stdout, e?.stderr].filter(Boolean).join("\n").trim();
  return [why && `[${why}]`, out].filter(Boolean).join(" ");
};

// ── Disk preflight ─────────────────────────────────────────────────────────
// On 2026-12-01 a full disk made a later gate die with ENOSPC deep in the
// run, which read like a flaky test rather than "the machine is full". Gates
// write fixtures and browser profiles to the temp dir, so check both it and
// the repo's volume up front and stop with one plain message.
// VERIFY_MIN_FREE_GB overrides the floor (and lets the fail path be tested).
{
  const minGb = Number(process.env.VERIFY_MIN_FREE_GB ?? 2);
  // Node before 18.15 has no statfsSync (package.json allows >=18): skip, never crash.
  for (const dir of typeof fs.statfsSync === "function" ? [...new Set([ROOT, tmpdir()])] : []) {
    const s = fs.statfsSync(dir);
    const freeGb = (s.bavail * s.bsize) / 2 ** 30;
    if (freeGb < minGb) {
      fail(`Disk preflight: ${freeGb.toFixed(1)} GB free on the volume holding ${dir}; ` +
        `verify needs at least ${minGb} GB. Free space first, or later gates fail with ENOSPC.`);
    }
  }
}

execFileSync(process.execPath, ["scripts/build-artist-photo-ledger.mjs", "--check"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-artist-photo-ledger.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-commons-photos.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-map-mask-grounds.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-artist-bio-sources.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-poster-billing.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-no-stray-jsx-comments.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-qa-press.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-agent-log-merge.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-app-version.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-welcome-page.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-analytics.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-content-readiness.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-tm-affiliate.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-get-app-banner.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-app-festival-tickets.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-f-hero-tickets.mjs"], { cwd: ROOT, stdio: "inherit" });
execFileSync(process.execPath, ["scripts/test-weather-endpoint.mjs"], { cwd: ROOT, stdio: "inherit" });

// ── 0. Tracked-symlink gate ────────────────────────────────────────────────
// A symlink committed at the repo root killed the GitHub Pages deploy on
// 2026-08-29: `git add -A` picked up a `node_modules` symlink because
// .gitignore said `node_modules/`, and a trailing slash matches DIRECTORIES
// ONLY. Its target was an absolute path outside the repo, so on the runner it
// dangled and `actions/upload-pages-artifact`'s `tar --dereference` exited 1
// with "File removed before we read it". The deploy failed on two consecutive
// merges while plursky.com kept serving the build from before them.
//
// Nothing caught it: sanity.yml is green on a tree that cannot deploy, because
// every gate reads FILES and this is a property of the INDEX. So the check is
// on the index. It is deliberately absolute — the repo ships no symlinks and
// has no reason to, and a "symlinks that resolve" rule would still pass
// locally (where the target exists) and fail on the runner, which is exactly
// the failure being prevented.
const symlinks = execFileSync("git", ["ls-files", "-s"], { cwd: ROOT, maxBuffer: 64 << 20 })
  .toString().trim().split("\n").filter(Boolean)
  .filter(l => l.startsWith("120000"))
  .map(l => l.split("\t").slice(1).join("\t"));
console.log("▸ Tracked-symlink gate — the index must contain no symlinks");
if (symlinks.length) {
  for (const f of symlinks) console.log(`  ✗  ${f}`);
  fail(
    `${symlinks.length} symlink(s) tracked in git — this breaks the Pages ` +
    `deploy (tar --dereference cannot follow them on the runner). ` +
    `Remove with: git rm --cached ${symlinks.join(" ")}`
  );
}
console.log("  ✓ none");

// ── 0b. Podfile path gate ──────────────────────────────────────────────────
// Second face of the same symlink bug. `npx cap sync ios` REWRITES every pod
// path from the resolved realpath of node_modules, so running it in a
// worktree whose node_modules is a symlink emits
// `:path => '../../../wtmap/node_modules/@capacitor/ios'` — a path outside
// the repo, pointing at a scratchpad that exists on exactly one machine.
// Committed, that breaks `pod install` for every clean checkout and CI.
// Caught by hand on 2026-08-29 while preparing the 1.12 (24) resubmit; a
// gate is cheaper than catching it by hand twice.
const podfile = join(ROOT, "ios/App/Podfile");
console.log("▸ Podfile path gate — pod paths must stay inside the repo");
if (existsSync(podfile)) {
  const bad = readFileSync(podfile, "utf8").split("\n")
    .filter(l => /:path\s*=>|require_relative/.test(l))
    .filter(l => !/(\.\.\/){1,2}node_modules\//.test(l) && /node_modules/.test(l));
  if (bad.length) {
    for (const l of bad) console.log(`  ✗  ${l.trim()}`);
    fail(
      `${bad.length} pod path(s) escape the repo — re-run \`npx cap sync ios\` ` +
      `in a worktree where node_modules is a REAL directory, not a symlink.`
    );
  }
  console.log("  ✓ all pod paths repo-relative");
} else console.log("  – no Podfile");

// ── 0b2. iOS focus-zoom floor ──────────────────────────────────────────────
// iOS zooms the WebView when a focused field's font is under 16px, and the
// zoom stays after the keyboard closes. Most text fields set 10–14px inline,
// and on a fresh install the onboarding sheet came back cropped with SKIP
// off-screen (map-3d-edc-lv, iPhone 17, 2026-09-12). One index.html rule
// floors every field at 16px on iOS; this keeps it from being dropped.
console.log("▸ iOS focus-zoom floor — form fields stay ≥16px on iOS");
{
  const css = readFileSync(join(ROOT, "index.html"), "utf8");
  const rule = /@supports\s*\(\s*-webkit-touch-callout\s*:\s*none\s*\)\s*\{\s*input\s*,\s*textarea\s*,\s*select\s*\{\s*font-size\s*:\s*(\d+)px\s*!important/;
  const m = css.match(rule);
  if (!m || Number(m[1]) < 16) {
    fail("index.html lost the iOS input font-size floor (@supports -webkit-touch-callout → input,textarea,select{font-size:16px!important}); " +
      "without it iOS zooms on focus and fresh-install onboarding renders cropped");
  }
  console.log(`  ✓ input,textarea,select floored at ${m[1]}px on iOS`);
}

// ── 0b2a. AGENT_LOG order ─────────────────────────────────────────────────
// Agents read the top of AGENT_LOG at session start, and the file says its
// entries are reverse chronological. Entries appended at the bottom hid the
// newest blocker below two days of older ones (Codex, #200). An entry with
// no time counts as 00:00 that day; equal timestamps keep file order.
console.log("▸ AGENT_LOG order — Entries stay newest first");
{
  const log = readFileSync(join(ROOT, "AGENT_LOG.md"), "utf8").split("\n");
  const start = log.indexOf("## Entries");
  if (start < 0) fail("AGENT_LOG.md has no '## Entries' section");
  let prev = null, n = 0;
  for (let i = start + 1; i < log.length && !log[i].startsWith("## "); i++) {
    if (!log[i].trim()) continue;
    // Any other row in Entries must be a well-formed entry: a row the regex
    // can't read would otherwise drop out of the order check unseen.
    // The whole row, not a prefix: a real date, a real time, and the
    // Author/Lane routing fields the log's readers rely on.
    const m = /^- (\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))? CT \| Author: (?:Claude|Instinct) \| Lane: [^|]*\S[^|]* \| \S/.exec(log[i]);
    const [y, mo, d] = m ? m[1].split("-").map(Number) : [];
    const realDate = m && mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate();
    const realTime = m && (!m[2] || (+m[2].slice(0, 2) <= 23 && +m[2].slice(3) <= 59));
    if (!m || !realDate || !realTime) fail(`AGENT_LOG.md line ${i + 1} is not a well-formed entry ("- YYYY-MM-DD HH:MM CT | Author: Claude or Instinct | Lane: … | …", a real date and time): ${log[i].slice(0, 80)}`);
    const key = `${m[1]} ${m[2] || "00:00"}`;
    if (prev && key > prev) fail(`AGENT_LOG.md line ${i + 1} (${key}) is newer than the entry above it (${prev}); entries are reverse chronological, so new entries go at the TOP of '## Entries'`);
    prev = key; n++;
  }
  console.log(`  ✓ ${n} entries, newest first`);
}

// ── 0b3. Duplicate-global gate ────────────────────────────────────────────
// Every .jsx loads as a classic script, so a top-level declaration is a
// GLOBAL and a later file's copy silently replaces an earlier one. home.jsx
// declared ShareLineupButton({ savedIds }), the friend-link share, and
// lineup.jsx declared ShareLineupButton({ state }), the export menu. lineup
// loads later, so Home's pre-festival SHARE ran the menu with no state and
// every option threw "Cannot read properties of undefined (reading 'saved')"
// (found 2026-09-12). One top-level name, one file.
// Names come from Babel's program-scope bindings, not a line regex, so a
// later declarator (`const A = 1, B = 2`), a destructured name, a
// `function*`, and a `var` hoisted out of a top-level block all count.
console.log("▸ Duplicate-global gate — no top-level name declared in two .jsx files");
{
  const seen = new Map();
  for (const f of readdirSync(ROOT).filter(f => f.endsWith(".jsx")).sort()) {
    const ast = parseSync(readFileSync(join(ROOT, f), "utf8"), { filename: f,
      presets: [["@babel/preset-react", {}]], babelrc: false, configFile: false, ast: true, code: false });
    traverse(ast, {
      Program(p) {
        for (const [name, b] of Object.entries(p.scope.bindings)) {
          if (!seen.has(name)) seen.set(name, []);
          seen.get(name).push(`${f}:${b.identifier.loc.start.line}`);
        }
        p.stop();
      },
    });
  }
  const dups = [...seen].filter(([, at]) => new Set(at.map(a => a.split(":")[0])).size > 1);
  if (dups.length) {
    for (const [n, at] of dups) console.log(`  ✗  ${n} — ${at.join(", ")}`);
    fail(`${dups.length} top-level name(s) declared in more than one .jsx file; the later script silently replaces the earlier one. Rename one.`);
  }
  console.log(`  ✓ ${seen.size} top-level names, each declared in one file`);
}

// ── 0c. Precompile gates (v253) ────────────────────────────────────────────
// The app no longer transpiles in the browser. Three ways that can rot:
// index.html slipping back to text/babel, build/ going stale against the
// sources it was compiled from, and sw.js precaching URLs nobody requests
// (which strands offline users on the previous version).
{
  console.log("▸ Precompile gate — no in-browser Babel, build/ current");
  const html = readFileSync(join(ROOT, "index.html"), "utf8");

  if (/type="text\/babel"/.test(html))
    fail("index.html still has a text/babel script — the browser would need Babel again");
  if (/@babel\/standalone/.test(html))
    fail("index.html still loads babel-standalone");
  for (const dev of ["react.development.js", "react-dom.development.js"])
    if (html.includes(dev)) fail(`index.html ships ${dev} — production builds only`);

  const { compileTargets, compileOne, hostileSyntax } = await import("./compile.mjs");
  const names = compileTargets(html);
  if (names.length < 10) fail(`only ${names.length} compile target(s) found in index.html`);

  // Byte-compare the committed output against a fresh in-memory compile. A
  // stale build/ is invisible at runtime — the app boots happily on last
  // week's code — so it has to be caught here.
  let stale = [];
  for (const n of names) {
    const out = join(ROOT, "build", `${n}.js`);
    if (!existsSync(out)) { stale.push(`${n}.js (missing)`); continue; }
    const fresh = await compileOne(n);
    if (hostileSyntax(fresh).length) fail(`${n}.js contains iOS-hostile syntax`);
    if (readFileSync(out, "utf8") !== fresh) stale.push(`${n}.js`);
  }
  if (stale.length)
    fail(`build/ is stale vs sources: ${stale.join(", ")} — run node scripts/compile.mjs`);

  // sw.js precaches by URL. A missed file fails addAll ATOMICALLY, which
  // wedges an updating user on the old service worker.
  const sw = readFileSync(join(ROOT, "sw.js"), "utf8");
  const swBuilt = [...sw.matchAll(/`\.\/build\/([A-Za-z0-9._-]+)\.js\?v=/g)].map(m => m[1]);
  const missingSw = names.filter(n => !swBuilt.includes(n));
  const extraSw  = swBuilt.filter(n => !names.includes(n));
  if (missingSw.length) fail(`sw.js precache is missing: ${missingSw.join(", ")}`);
  if (extraSw.length)   fail(`sw.js precaches files index.html does not load: ${extraSw.join(", ")}`);
  if (/@babel\/standalone/.test(sw)) fail("sw.js still precaches babel-standalone");

  // The check above compares the WORKING TREE against a fresh compile, which
  // catches "forgot to recompile". It cannot catch "committed a stale build/",
  // because CI runs build.mjs before this and would have silently regenerated
  // it. So also require that build/ be clean against the index — in CI the
  // checkout starts clean, so any diff here means the commit was stale.
  // Locally that is just uncommitted work in progress, hence warn-only.
  const dirty = execFileSync("git", ["status", "--porcelain", "--", "build"], { cwd: ROOT })
    .toString().trim();
  if (dirty) {
    if (process.env.CI)
      fail(`build/ differs from the commit — recompile and commit:\n${dirty}`);
    console.log(`  ! build/ has uncommitted changes (fine locally, fatal in CI)`);
  }

  console.log(`  ✓ ${names.length} compiled file(s) current, sw.js mirrors index.html`);
}

// ── 0d. Module-resolution gate ─────────────────────────────────────────────
// There is NO BUNDLER (CLAUDE.md §5). A dynamic import() of a BARE SPECIFIER is
// therefore resolved as a RELATIVE URL against the page origin — on device that
// is capacitor://localhost/ — so it 404s and the promise rejects. It parses, it
// compiles, it ships, and it fails only on a real device, inside a catch.
//
// Born from: `await import("@revenuecat/purchases-capacitor")` in spotify.jsx.
// FOUR call sites, every one of them dead since the day IAP was wired, so
// RevenueCat was never configured and no purchase ever reached StoreKit. It
// cost an App Review rejection (Guideline 2.1(b), 2026-09-07) and it stayed
// invisible because the catch logged the Error object, which the Capacitor
// console bridge serialises to "{}".
//
// A native plugin is reached through window.Capacitor.Plugins.<jsName>, where
// jsName is what the plugin's CAP_PLUGIN macro declares. See _rcPlugin().
{
  // Comments must be stripped before scanning: the fix in spotify.jsx QUOTES the
  // banned pattern to explain why it is banned, and a naive text scan flagged
  // the explanation. Strings are tracked so a // inside one is not a comment.
  const stripComments = (src) => {
    let out = "", i = 0, line = false, block = false, quote = null;
    while (i < src.length) {
      const c = src[i], d = src[i + 1];
      if (line)        { if (c === "\n") { line = false; out += c; } else out += " "; i++; continue; }
      if (block)       { if (c === "*" && d === "/") { block = false; out += "  "; i += 2; }
                         else { out += c === "\n" ? c : " "; i++; } continue; }
      if (quote)       { if (c === "\\") { out += c + (d ?? ""); i += 2; continue; }
                         if (c === quote) quote = null;
                         out += c; i++; continue; }
      if (c === "/" && d === "/") { line = true; out += "  "; i += 2; continue; }
      if (c === "/" && d === "*") { block = true; out += "  "; i += 2; continue; }
      if (c === "'" || c === '"' || c === "`") quote = c;
      out += c; i++;
    }
    return out;
  };

  const mods = execFileSync("git", ["ls-files", "*.jsx", "build/*.js", ":!ios/**"], { cwd: ROOT })
    .toString().trim().split("\n").filter(Boolean);
  console.log(`▸ Module-resolution gate — no bare-specifier import() across ${mods.length} files`);
  const bare = [];
  for (const rel of mods) {
    stripComments(readFileSync(join(ROOT, rel), "utf8")).split("\n").forEach((line, i) => {
      for (const m of line.matchAll(/\bimport\s*\(\s*(['"`])([^'"`]*)\1\s*\)/g)) {
        const spec = m[2];
        // Relative, root-absolute, or carrying its own scheme — all resolvable.
        if (/^(\.{1,2}\/|\/|[a-z][a-z0-9+.-]*:)/i.test(spec)) continue;
        bare.push(`${rel}:${i + 1}  import("${spec}")`);
      }
    });
  }
  if (bare.length) {
    for (const b of bare) console.log(`  ✗ ${b}`);
    fail(`${bare.length} bare-specifier dynamic import(s) — nothing resolves them at runtime. ` +
         `Reach a native plugin via window.Capacitor.Plugins.<jsName> instead.`);
  }
  console.log(`  ✓ every dynamic import() is relative, root-absolute or schemed`);
}

// ── 1. Parse gate ──────────────────────────────────────────────────────────
// Babel with the react preset — the same transform the browser applies to each
// <script type="text/babel">. tsc's syntax pass does NOT cover JSX semantics
// the preset rejects, which is why this runs in addition to it.
const jsx = execFileSync("git", ["ls-files", "*.jsx", ":!ios/**"], { cwd: ROOT })
  .toString().trim().split("\n").filter(Boolean);

console.log(`▸ Parse gate — @babel/preset-react over ${jsx.length} files`);
let bad = 0;
for (const f of jsx) {
  try {
    await transformAsync(readFileSync(join(ROOT, f), "utf8"), {
      filename: f, presets: [["@babel/preset-react", {}]], babelrc: false, configFile: false,
    });
  } catch (e) {
    console.error(`  ✗ ${f}: ${e.message.split("\n")[0]}`);
    bad++;
  }
}
if (bad) fail(`${bad} file(s) failed the react-preset transform`);
console.log(`  ✓ all ${jsx.length} parsed`);

// The wave-1 festival data modules are plain .js, so the *.jsx glob above skips
// them — but they are loaded by index.html and a syntax error in one would take
// data.jsx's registry down with it. Same transform, same gate.
const fdata = FESTIVAL_MODULES.map(f => `data/festivals/${f}`);
if (fdata.length) {
  console.log(`▸ Parse gate — festival data modules (${fdata.length})`);
  let fbad = 0;
  for (const f of fdata) {
    try {
      await transformAsync(readFileSync(join(ROOT, f), "utf8"), {
        filename: f, presets: [["@babel/preset-react", {}]], babelrc: false, configFile: false,
      });
    } catch (e) { console.error(`  ✗ ${f}: ${e.message.split("\n")[0]}`); fbad++; }
  }
  if (fbad) fail(`${fbad} festival data module(s) failed to parse`);
  console.log(`  ✓ all ${fdata.length} parsed`);
}

// ── Festival registration gate ───────────────────────────────────────────
// A module in data/festivals/ has to be named in THREE places or it is dead
// weight: index.html's script tags (or the browser never loads it), sw.js's
// LOCAL precache (or the festival vanishes offline), and _WAVE1_IDS in
// data.jsx (or data.jsx never reads it into the registry). Miss one and the
// failure is SILENT — that is the iii-points lesson, and CLAUDE.md's build
// bar has carried "registered in ALL THREE" as a manual checklist item ever
// since. A recurring manual check is a design bug, so it is a gate now.
{
  console.log(`▸ Festival registration gate — every module named in all three places`);
  const html = readFileSync(join(ROOT, "index.html"), "utf8");
  const sw   = readFileSync(join(ROOT, "sw.js"), "utf8");
  const djsx = readFileSync(join(ROOT, "data.jsx"), "utf8");
  const waveBlock = (djsx.match(/const _WAVE1_IDS = \[([\s\S]*?)\];/) || [, ""])[1];
  let rbad = 0;
  for (const file of FESTIVAL_MODULES) {
    const id = file.replace(/\.js$/, "");
    const missing = [];
    if (!html.includes(`data/festivals/${file}?v=`))          missing.push("index.html <script>");
    if (!sw.includes(`./data/festivals/${file}?v=`))          missing.push("sw.js LOCAL precache");
    if (!waveBlock.includes(`"${id}"`))                       missing.push("_WAVE1_IDS in data.jsx");
    if (missing.length) { console.log(`  ✗ ${id.padEnd(26)} missing from ${missing.join(" + ")}`); rbad++; }
    else console.log(`  ok ${id.padEnd(26)} index.html + sw.js + _WAVE1_IDS`);
  }
  if (rbad) fail(`${rbad} festival module(s) not registered in all three places`);
  console.log(`  ✓ ${FESTIVAL_MODULES.length} module(s) fully registered`);
}

// ── Generated-page freshness gate ────────────────────────────────────────
// /f/<id>/index.html and sitemap.xml are GENERATED from the registry by
// scripts/gen-festival-pages.mjs. They are the only real HTML a crawler ever
// sees, because plursky.com is a client-rendered SPA whose #root is empty on
// arrival — so when they go stale, the stale copy IS the public site.
//
// Born from PR #106: Portola flipped to available:true and shipped, nobody
// re-ran the generator, and /f/portola-2026/ went on telling visitors and
// crawlers "not switchable in the app yet — it goes live once the official
// schedule is published" about a festival that was, by then, live. A public
// and provably false claim, produced by a correct code change, caught by
// nothing. The registration gate above proves a module is WIRED; this proves
// what the world can READ was regenerated after it.
//
// Two ways these rot, and they are NOT the same job:
//   change-driven  a registry edit (a flip, a lineup, a new festival). The PR
//                  author's to fix, so it blocks the PR. That is this gate.
//   time-driven    nothing changes but the calendar — a festival ends and its
//                  page should start saying so. No commit exists to hang that
//                  on, and failing an unrelated PR for it teaches everyone to
//                  ignore a red tick. Owned by .github/workflows/page-freshness.yml,
//                  which runs the same script daily with --check-strict and,
//                  when only the date moved, refreshes main itself
//                  (refresh-calendar-pages.mjs); otherwise it opens a PR.
//
// So this gate deliberately runs the CALENDAR-TOLERANT --check: it renders each
// stub on both sides of its end date and accepts either, which means a registry
// edit still fails here while Sep 21 arriving does not. The first cut of this
// gate did not make that distinction, and an unchanged tree that was green on
// Sep 9 went red on Sep 20 when Lost Lands and Nocturnal ended.
{
  console.log("▸ Generated-page freshness gate — /f/ and sitemap must match the registry");
  try {
    const out = execFileSync("node", ["scripts/gen-festival-pages.mjs", "--check"],
                             { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  " + out.trim().replace(/\n/g, "\n  "));
  } catch (e) {
    const detail = gateDetail(e);
    if (detail) console.log("  " + detail.replace(/\n/g, "\n  "));
    fail("generated festival pages are stale — run: node scripts/gen-festival-pages.mjs");
  }
}

// ── Festival-status freshness gate ───────────────────────────────────────
// docs/qa/INSTINCT-QUEUE.md is the tracker both agents plan from. Its live and
// gated counts were typed by hand and read "9 live" while the registry had 12
// (found 2026-09-12). The table between the festival-status markers is now
// generated from FESTIVALS_REGISTRY + _DATA_SETS, and a flip, a new entry or a
// lineup change that does not regenerate it fails here.
{
  console.log("▸ Festival-status gate — the queue's live/gated table must match the registry");
  try {
    const out = execFileSync("node", ["scripts/festival-status.mjs", "--check"],
                             { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  " + out.trim());
  } catch (e) {
    const detail = gateDetail(e);
    if (detail) console.log("  " + detail.replace(/\n/g, "\n  "));
    fail("the festival status table is stale — run: node scripts/festival-status.mjs");
  }
}

// ── Set-time importer gate ───────────────────────────────────────────────
// Every gated festival flips through import-set-times.mjs. It must write into
// the festival's own module, take days from the sheet for a lineup that
// publishes none, place null-day acts, and refuse a sheet it cannot place.
// The test runs against the real modules in a throwaway copy.
{
  console.log("▸ Set-time importer gate — module target, sheet days, refusals");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-import-set-times.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  " + out.trim());
  } catch (e) {
    const detail = gateDetail(e);
    if (detail) console.log("  " + detail.replace(/\n/g, "\n  "));
    fail("the set-time importer failed its test — see above");
  }
}

// ── Festival switcher order gate ─────────────────────────────────────────
// The switcher lists live → upcoming → TBA → ended (Jake 2026-09-13). The
// test runs data.jsx's _sortFestivalsForSwitcher on fixtures and the registry.
{
  console.log("▸ Festival switcher order gate — live, upcoming, TBA, ended");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-switcher-order.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  " + out.trim());
  } catch (e) {
    const detail = gateDetail(e);
    if (detail) console.log("  " + detail.replace(/\n/g, "\n  "));
    fail("the festival switcher order failed its test — see above");
  }
}

// ── Lineup removals gate ─────────────────────────────────────────────────
// An act an official lineup billed and then dropped stays OUT of the lineup,
// and its module record keeps a cited, one-line re-add (III Points 2026).
{
  console.log("▸ Lineup removals gate — dropped acts out, cited, re-addable");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-lineup-removals.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    console.log("  " + out.trim());
  } catch (e) {
    const detail = gateDetail(e);
    if (detail) console.log("  " + detail.replace(/\n/g, "\n  "));
    fail("a dropped act is back in a lineup, or its record is incomplete — see above");
  }
}

// ── Precache integrity gate ──────────────────────────────────────────────
// sw.js installs its own-origin files with cache.addAll(), and addAll is
// ATOMIC: it rejects as a unit. One entry that 404s and NOTHING in LOCAL gets
// cached — the whole app stops working offline, not just the missing file.
// The install handler only console.warn()s on that rejection, so there is no
// symptom until someone is standing on a festival field with no signal, which
// is the exact moment the app is supposed to earn its place.
//
// Born from acl-park.webp: ACL's ground plate has been the rendered mapImage
// since the map was built, and was never added to LOCAL. Same for
// edc-map-2026.jpg and edco-tinker-2026.jpg. Three festivals — ACL (Oct 9),
// EDC and EDC Orlando (Nov 6-8) — had no offline map, and nothing said so.
//
// The Festival registration gate above already does this for the data MODULES.
// This is the same idea for the ASSETS, in both directions:
//   forward  every mapImage in the resolved registry appears in LOCAL
//   reverse  every own-origin LOCAL entry exists on disk AND is tracked in git
// The reverse half is the one that protects the atomic addAll — a path that is
// merely present in someone's working tree is not present on the deploy.
{
  console.log(`▸ Precache integrity gate — LOCAL is atomic, so every entry must resolve`);
  const swSrc = readFileSync(join(ROOT, "sw.js"), "utf8");
  const localBlock = (swSrc.match(/const LOCAL = \[([\s\S]*?)\n\];/) || [, ""])[1];
  if (!localBlock.trim()) fail("could not read the LOCAL array out of sw.js");
  // Entries are './x' or `./x?v=${APP_VER}`. Take the path, drop the query.
  const listed = new Set();
  for (const m of localBlock.matchAll(/['"`]\.\/([^'"`?]*)(?:\?[^'"`]*)?['"`]/g)) listed.add(m[1]);

  // reverse: everything listed must actually be deployable
  const tracked = new Set(
    execFileSync("git", ["ls-files"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }).split("\n").filter(Boolean));
  let pbad = 0;
  for (const rel of [...listed].sort()) {
    if (rel === "") continue;                       // './' is the directory index
    const why = [];
    if (!existsSync(join(ROOT, rel))) why.push("not on disk");
    else if (!tracked.has(rel))      why.push("on disk but UNTRACKED — absent from a fresh checkout");
    if (why.length) { console.log(`  ✗ ${rel.padEnd(38)} ${why.join(", ")}`); pbad++; }
  }
  if (pbad) fail(`${pbad} sw.js LOCAL entr(y/ies) will 404 — addAll is atomic, so this drops the ENTIRE offline cache`);

  // forward: every ground plate the app renders must be listed
  const vm = await import("node:vm");
  const ctx = { window:{}, console, Date, Math, JSON, Object, Array, String, Number,
    isNaN, parseInt, parseFloat, fetch:()=>{},
    localStorage:{ getItem:()=>null, setItem:()=>{}, removeItem:()=>{} } };
  vm.createContext(ctx);
  const pmods = FESTIVAL_MODULES
    .map(f => readFileSync(join(ROOT, "data", "festivals", f), "utf8")).join("\n");
  vm.runInContext(pmods + "\n" + readFileSync(join(ROOT, "data.jsx"), "utf8") +
    "\n;__o={REG:FESTIVALS_REGISTRY,DS:_DATA_SETS};", ctx);
  const PREG = ctx.__o.REG || [], PDS = ctx.__o.DS || {};
  let mbad = 0, mseen = 0;
  for (const f of PREG) {
    const cfg = f.config || f;
    const id  = cfg.id || f.id || "?";
    const img = cfg.mapImage;
    if (!img) continue;                              // mapMode "real" — no plate, nothing to cache
    mseen++;
    if (!listed.has(img)) { console.log(`  ✗ ${id.padEnd(26)} renders ${img} — not in sw.js LOCAL`); mbad++; }
    else console.log(`  ok ${id.padEnd(26)} ${img}`);
  }
  // The real map lays a fitted plate (mapGeoref.image) in place of the art itself.
  for (const f of PREG) {
    const cfg = f.config || f;
    const g = cfg.mapGeoref;
    if (!g || !g.image) continue;
    mseen++;
    if (!listed.has(g.image)) { console.log(`  ✗ ${(cfg.id || "?").padEnd(26)} lays ${g.image} — not in sw.js LOCAL`); mbad++; }
    else console.log(`  ok ${(cfg.id || "?").padEnd(26)} ${g.image}`);
  }
  if (mbad) fail(`${mbad} festival(s) render a map plate that is not precached — no offline map on the field`);
  console.log(`  ✓ ${listed.size} LOCAL entr(ies) resolve; ${mseen} map plate(s) precached`);

  // ── Fitted-art gate (Jake, 2026-11-10: each festival's own map "overlaid on
  // top of the geo coordinates" of its venue). A config's mapGeoref is a copy
  // of what scripts/build-geo-plate.py measured; it must agree with the ties
  // file it names, and the ties file must still produce the bytes on disk.
  // A hand-edited bound or rms would move the art with no measurement behind it.
  console.log(`▸ Fitted-art gate — every mapGeoref is the build of its ties file`);
  let gbad = 0, gseen = 0;
  for (const f of PREG) {
    const cfg = f.config || f;
    const g = cfg.mapGeoref, id = cfg.id || "?";
    if (!g) continue;
    gseen++;
    const tp = join(ROOT, g.ties || "");
    if (!g.ties || !existsSync(tp)) { console.log(`  ✗ ${id.padEnd(26)} names ties ${g.ties} — missing`); gbad++; continue; }
    const T = JSON.parse(readFileSync(tp, "utf8")), O = T.output || {};
    const B = O.bounds || {};
    const why = [];
    if (T.festivalId !== id) why.push(`ties are for ${T.festivalId}`);
    if (O.image !== g.image) why.push(`image ${g.image} != built ${O.image}`);
    if (!Array.isArray(g.bounds) || g.bounds.length !== 4 || [B.w, B.s, B.e, B.n].some((v, i) => Math.abs(v - g.bounds[i]) > 1e-7)) why.push("bounds differ from the build");
    if (g.rmsM !== O.rmsM || g.looRmsM !== O.looRmsM) why.push(`rms ${g.rmsM}/${g.looRmsM} != built ${O.rmsM}/${O.looRmsM}`);
    if (g.model !== T.model) why.push(`model ${g.model} != ${T.model}`);
    // Stage pins (Jake, 2026-12-29: each map must "match the map graphic
    // overlayed on top of actual cooridinates"). A pin stands where the fitted
    // art draws that stage: from mapGeoref.stages, or, where the anchors are the
    // pins, from gpsAnchors. Either way it is the build's own number.
    if (O.stages) {
      // Every placed stage is on the fitted map. One the map does not draw
      // (Escape's two new 2026 stages on its 2025 map) carries no x/y either.
      const all = PDS[id]?.stages || [];
      for (const s of all) if (Number.isFinite(s.x) && !O.stages[s.id]) why.push(`${s.id} is placed but not on the fitted map`);
      for (const sid of Object.keys(O.stages)) if (!all.some(s => s.id === sid)) why.push(`${sid} on the fitted map is not a stage of the festival`);
      const pins = g.stages || Object.fromEntries((cfg.gpsAnchors || []).map(a => [a.stageId, [a.lat, a.lng]]));
      for (const [sid, ll] of Object.entries(O.stages)) {
        const p = pins[sid];
        if (!p || Math.abs(p[0] - ll[0]) > 1e-6 || Math.abs(p[1] - ll[1]) > 1e-6) why.push(`${sid} is pinned at ${p}, drawn at ${ll}`);
      }
    } else if (g.stages) why.push("pins stages the ties file never placed");
    // An approximate fit (Jake, 2026-11-12) is a choice made in the ties file and
    // measured by the build; the config may not claim or drop it on its own.
    if ((g.approximate === true) !== (O.approximate === true) || (O.approximate === true) !== (T.approximate === true)) why.push(`approximate ${g.approximate} != built ${O.approximate} / ties ${T.approximate}`);
    // The plate is the festival's own art: either its mapImage, or the official
    // map kept as a source under map-sources/art/ (Jake, 2026-11-11: "use the
    // map we do it for other festivals") with the first-party page it came from.
    const artPlate = typeof T.plate === "string" && T.plate.startsWith("map-sources/art/");
    if (!(T.plate && (T.plate === cfg.mapImage || artPlate))) why.push(`fitted plate ${T.plate} is neither the festival's mapImage ${cfg.mapImage} nor official art under map-sources/art/`);
    else if (!existsSync(join(ROOT, T.plate))) why.push(`fitted plate ${T.plate} is missing`);
    if (artPlate && !/^https:\/\//.test(T.source || "")) why.push(`official art ${T.plate} names no https source page`);
    if (why.length) { console.log(`  ✗ ${id.padEnd(26)} ${why.join("; ")}`); gbad++; }
    else console.log(`  ok ${id.padEnd(26)} ${T.model} over ${T.ties.length} ties · rms ${O.rmsM} m · leave-one-out ${O.looRmsM} m${O.approximate ? " · approximate" : ""}`);
  }
  // The check needs numpy. The python3 first on PATH can lack it (Homebrew's,
  // on this Mac: TestFlight run 2026-11-20 died here), so use the first
  // interpreter that imports it, and name a missing numpy as what it is,
  // not as a map that fails its ties.
  const py = ["python3", "/usr/bin/python3"].find(p => { try { execFileSync(p, ["-c", "import numpy"], { stdio: "ignore" }); return true; } catch { return false; } });
  if (!py) fail("no python3 with numpy found (tried python3 and /usr/bin/python3): build-geo-plate.py check cannot run");
  try {
    execFileSync(py, [join(ROOT, "scripts", "build-geo-plate.py"), "check"], { cwd: ROOT, stdio: "inherit" });
  } catch { gbad++; }
  if (gbad) fail(`${gbad} fitted map(s) do not match their measured ties — rerun python3 scripts/build-geo-plate.py build <id> and copy its mapGeoref`);
  console.log(`  ✓ ${gseen} festival map(s) fitted to their venue from measured ties`);
}

// ── Day-count gate ───────────────────────────────────────────────────────
// Born from a real defect, shipped and live: home.jsx printed the night
// counter as `NIGHT ${day} / 3` — a hardcoded denominator. It renders ONLY
// during a festival, so for as long as every shipped festival was still in
// the future nobody could see it. The moment ARC 2026 (Sep 4–7) went live
// it read "NIGHT 3 / 3" on a four-night festival, and the same literal was
// already wrong for Summerfest (9 days → "NIGHT 7 / 3") and Lollapalooza
// (4 days), both available.
//
// Day counts are per-festival and switch with the active config, so ANY
// numeric literal as the denominator of a day/night counter is a bug.
// Read the count off DAYS (data.jsx re-derives it from the active config).
{
  console.log(`▸ Day-count gate — no hardcoded day/night denominators`);
  const SRC = readdirSync(ROOT).filter(f => f.endsWith(".jsx")).sort();
  // `NIGHT ${x} / 3`, `DAY ${x} of 3`, `${x} / 3 nights` and friends.
  const PATTERNS = [
    /(?:NIGHT|DAY)\s+\$\{[^}]+\}\s*(?:\/|of)\s*\d+/gi,
    /\$\{[^}]+\}\s*(?:\/|of)\s*\d+\s*(?:nights?|days?)\b/gi,
  ];
  let dbad = 0;
  for (const f of SRC) {
    const lines = readFileSync(join(ROOT, f), "utf8").split("\n");
    lines.forEach((ln, i) => {
      if (ln.trim().startsWith("//")) return;          // the comment above cites the old form
      for (const re of PATTERNS) {
        re.lastIndex = 0;
        const m = re.exec(ln);
        if (m) { console.log(`  ✗ ${f}:${i + 1}  ${m[0].trim()}`); dbad++; return; }
      }
    });
  }
  if (dbad) fail(`${dbad} hardcoded day/night denominator(s) — read the count off DAYS.length`);
  console.log(`  ✓ ${SRC.length} source file(s) — every day/night counter reads its total from the active config`);
}

// ── Day-list and live-set gate ───────────────────────────────────────────
// Two siblings of the day-count defect, both live on main at v289:
//  • Loops over "every day" written as [1, 2, 3] dropped day 4 of Forest and
//    Lollapalooza from the Build My Night share, the copied schedule, the
//    recap and the teasers. Read festivalDayNums() (data.jsx) instead.
//  • LIVE flags computed from the clock (`a.day === NOW.day` plus the time of
//    day) lit Day 1's pills on every day before the festival and between two
//    weekends, because NOW.day falls back to the NEXT set's day. isSetLive(a)
//    answers from real dates.
//  • "Tonight" read off NOW.day (#124 review): the live strip, Tonight's Plan
//    (DONE a week early), the map stars, the set-starting cinematic and the
//    grid now-line all compared `a.day === NOW.day`. NOW.day is the NEXT
//    set's day, not tonight. NOW.night (data.jsx) is the real festival night
//    or null, and clock-of-day math is only valid inside it.
// A literal [1, 2, 3] that is not a day list takes `not-days: <why>` on the
// same line or the line above; a NOW.day comparison that truly means "the
// default day", `inferred-day-ok: <why>`. The Real-date gate below proves
// the behaviour at pinned instants; this one stops the pattern at the source.
{
  console.log(`▸ Day-list and live-set gate — no literal day lists, no clock-built LIVE flags, no "tonight" from NOW.day`);
  const SRC = readdirSync(ROOT).filter(f => f.endsWith(".jsx")).sort();
  const DAY_LIST = /\[\s*1\s*,\s*2\s*,\s*3\s*\]\s*\.\s*(?:map|flatMap|forEach|filter|includes|some|every)\s*\(/;
  // `live` as well as `isLive`: the live strip's selector was `const live =`.
  // is…Live too: NowPlayingBar's isFestivalLive was a fixed 19:00-05:30 window
  // over the base dayDates, so the bar never showed at a daytime set or on
  // ACL Weekend 2. A fixed hour off midnightUtc, and the device's getHours(),
  // are the same clock-built test in other clothes.
  const LIVE_DEF = /\b(?:is\w*Live|live)\s*[:=](?!=)/;
  const CLOCK = /NOW\??\.time|\bnowMin\b|toNightMin\s*\(|midnightUtc\s*\+[^;\n]*3600000|\.getHours\s*\(/;
  // Real-date evidence: the statement, or the 15 lines above it, reads
  // NOW.night or isSetLive — the enclosing selection is scoped to tonight.
  const REAL = /NOW\??\.night|isSetLive\s*\(/;
  // NOW.day and its `now.day` alias, compared either way round.
  const INFERRED = /\b(?:NOW|now)\??\.day\s*[!=]==|[!=]==\s*(?:window\.)?(?:NOW|now)\??\.day\b/;
  const bad = [];
  let lists = 0, lives = 0, inferred = 0;
  for (const f of SRC) {
    const lines = readFileSync(join(ROOT, f), "utf8").split("\n");
    lines.forEach((ln, i) => {
      if (ln.trim().startsWith("//")) return;
      if (DAY_LIST.test(ln)) {
        if (/not-days:/.test(ln) || /not-days:/.test(lines[i - 1] || "")) return;
        bad.push(`${f}:${i + 1}  literal day list — use festivalDayNums()`); lists++;
      }
      if (INFERRED.test(ln) && !/inferred-day-ok:/.test(ln) && !/inferred-day-ok:/.test(lines[i - 1] || "")) {
        bad.push(`${f}:${i + 1}  "tonight" compared against NOW.day (the NEXT set's day) — use NOW.night`); inferred++;
      }
      if (LIVE_DEF.test(ln)) {
        // The definition runs to its statement end; an IIFE spans a few lines.
        let stmt = ln.slice(ln.search(LIVE_DEF));
        if (/=>\s*\{\s*$/.test(stmt.trimEnd())) {
          // A hook or IIFE body (`useMemo(() => {`): read to its close, `}, [deps])`
          // or `})()`. Its first `;` is inside the body, not the statement end.
          for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
            stmt += "\n" + lines[j];
            if (/^\s*\}\s*(?:,\s*\[[^\]]*\]\s*)?\)/.test(lines[j])) break;
          }
        } else {
          for (let j = i + 1; j < Math.min(lines.length, i + 6) && !/[;,]\s*$|\}\)\(\);?\s*$/.test(stmt.trimEnd()); j++) stmt += "\n" + lines[j];
        }
        const above = lines.slice(Math.max(0, i - 15), i).join("\n");
        if (CLOCK.test(stmt) && !REAL.test(stmt) && !REAL.test(above)) { bad.push(`${f}:${i + 1}  LIVE flag built from the clock — use isSetLive(a)`); lives++; }
      }
    });
  }
  // A hook that selects the map stars must re-run as sets end. Its other
  // deps (saved, stages) do not change then, so the deps must name a tick
  // (#124 review: both star hooks memoised on [saved] / [loaded, saved, stages]).
  let stale = 0;
  for (const f of SRC) {
    const lines = readFileSync(join(ROOT, f), "utf8").split("\n");
    lines.forEach((ln, i) => {
      if (!/savedStarsByStage\s*\(/.test(ln) || /^\s*(?:\/\/|function\s)/.test(ln)) return;
      const hookAbove = lines.slice(Math.max(0, i - 4), i + 1).join("\n");
      if (!/React\.use(?:Memo|Effect)\s*\(/.test(hookAbove)) return;       // a plain call, not a hook body
      let deps = null;
      for (let j = i; j < Math.min(lines.length, i + 60) && deps == null; j++) {
        const m = /\}?\s*,\s*(\[[^\]]*\])\s*\)\s*;?\s*$/.exec(lines[j]);
        if (m) deps = m[1];
      }
      if (!deps || !/tick/i.test(deps)) { bad.push(`${f}:${i + 1}  star selection memoised on ${deps || "(no deps found)"} — add a minute tick (useTick)`); stale++; }
    });
  }
  for (const b of bad) console.log(`  ✗ ${b}`);
  if (bad.length) fail(`${lists} literal day list(s), ${lives} clock-built LIVE flag(s), ${inferred} NOW.day "tonight" comparison(s), ${stale} star hook(s) without a tick`);
  console.log(`  ✓ ${SRC.length} source file(s) — day loops follow the active festival; LIVE and "tonight" use real dates`);
}

// ── Artist background gate ───────────────────────────────────────────────
// `artist.img` is consumed directly as CSS `background`, so raw URLs are
// invalid shorthand and silently erase the intended art behind white text.
{
  console.log("▸ Artist background gate — img values must be CSS backgrounds, not raw URLs");
  const offenders = [];
  for (const f of FESTIVAL_MODULES) {
    const src = readFileSync(join(ROOT, "data", "festivals", f), "utf8");
    for (const m of src.matchAll(/\bimg\s*:\s*["'`](https?:\/\/[^"'`]+)["'`]/g))
      offenders.push(`${f}: ${m[1]}`);
  }
  if (offenders.length) {
    offenders.forEach(x => console.log(`  ✗ ${x}`));
    fail(`${offenders.length} artist img value(s) are raw URLs — keep img CSS-safe and use photoUrl for image assets`);
  }
  console.log(`  ✓ ${FESTIVAL_MODULES.length} festival module(s) have CSS-safe img values`);
}

// ── Real-date gate ───────────────────────────────────────────────────────
// Behaviour, not text: runs the REAL compiled data/lineup/home/map build in a
// vm with the clock PINNED, on ACL 2026 (two weekends), and asks the three
// paths the #124 review named what they show at seven instants. Before the
// festival, between the weekends and after it, nothing is live, nothing is
// "up next", Tonight's Plan is empty (it used to mark a future set DONE) and
// no map star is drawn. On a real night the saved set is live everywhere,
// and after it ends it is DONE and its star is gone.
{
  console.log(`▸ Real-date gate — nothing live, next or done outside a real festival night`);
  const vmR = (await import("node:vm")).default;
  const FID = "acl-2026";
  const mods = execFileSync("git", ["ls-files", "data/festivals/*.js"], { cwd: ROOT })
    .toString().trim().split("\n").filter(Boolean).map(f => readFileSync(join(ROOT, f), "utf8")).join("\n");
  const BUILD = ["data", "lineup", "home", "map"].map(n => [n, readFileSync(join(ROOT, `build/${n}.js`), "utf8")]);
  const boot = (nowMs, saved) => {
    const store = { active_festival_id: FID, active_festival_explicit: "1", [`${FID}_saved_v1`]: JSON.stringify(saved || []) };
    const noop = () => {};
    const RealDate = Date;
    class PinnedDate extends RealDate {
      constructor(...a) { super(...(a.length ? a : [nowMs])); }
      static now() { return nowMs; }
    }
    const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop, classList: { add: noop, remove: noop } });
    const ctx = {
      console: { log: noop, warn: noop, error: noop }, Date: PinnedDate, Math, JSON, Object, Array, Promise,
      String, Number, Boolean, Set, Map, WeakMap, Symbol, Proxy, Reflect, RegExp, Error, isNaN, parseInt, parseFloat, isFinite,
      setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop,
      fetch: () => new Promise(noop), URLSearchParams, URL, location: { search: "", hash: "", pathname: "/", href: "http://x/" },
      localStorage: { getItem: k => (k in store ? store[k] : null),
                      setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      navigator: { userAgent: "node", geolocation: {}, vibrate: noop },
      document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} }, body: el(),
                  createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
                  head: { appendChild: noop } },
      React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
      ReactDOM: { createRoot: () => ({ render: noop }) },
    };
    ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
    ctx.addEventListener = noop; ctx.removeEventListener = noop;
    ctx.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
    vmR.createContext(ctx);
    vmR.runInContext(mods, ctx);
    for (const [n, src] of BUILD) {
      try { vmR.runInContext(src, ctx, { filename: `build/${n}.js` }); }
      catch (e) { fail(`Real-date gate: build/${n}.js did not load in the vm — ${e.message}`); }
    }
    return ctx;
  };
  const c0 = boot(Date.now(), []);
  if (c0.FESTIVAL_CONFIG?.id !== FID) fail(`Real-date gate: booted ${c0.FESTIVAL_CONFIG?.id}, wanted ${FID}`);
  for (const fn of ["liveAcrossStages", "buildTonightsPlan", "savedStarsByStage", "isSetLive", "toNightMin"])
    if (typeof c0[fn] !== "function") fail(`Real-date gate: ${fn} is not a global function`);
  const cfg = c0.FESTIVAL_CONFIG;
  // One act on Day 1, on both weekends, playing an evening slot.
  const act = c0.ARTISTS
    .filter(a => a.day === 1 && (!a.weekend || a.weekend === "both") && a.stage && /^(1[2-9]|2[01]):/.test(a.start))
    .sort((a, b) => (b.tier || 0) - (a.tier || 0) || a.id.localeCompare(b.id))[0];
  if (!act) fail("Real-date gate: no both-weekend Day 1 evening act in ACL to pin against");
  const hm = s => { const [h, m] = s.split(":").map(Number); return (h < 8 ? 24 + h : h) * 3600000 + m * 60000; };
  const d1 = cfg.dayDates[1].midnightUtc, shift = cfg.weekendStartMs.W2 - cfg.weekendStartMs.W1;
  const inSet = d1 + hm(act.start) + 5 * 60000, afterSet = d1 + hm(act.end) + 30 * 60000;
  const DAY = 86400000;
  const CASES = [
    ["a week before, during the set's clock time", inSet - 7 * DAY, "quiet"],
    ["a week before, after the set's clock end",   afterSet - 7 * DAY, "quiet"],
    ["Weekend 1 night, during the set",            inSet, "live"],
    ["Weekend 1 night, after the set",             afterSet, "done"],
    ["between the weekends, the set's clock time", inSet + 4 * DAY, "quiet"],
    ["Weekend 2 night, during the set",            inSet + shift, "live"],
    ["a week after, the set's clock time",         inSet + shift + 7 * DAY, "quiet"],
  ];
  const bad = [];
  for (const [label, t, want] of CASES) {
    const c = boot(t, [act.id]);
    const strip = c.liveAcrossStages();
    const liveN = strip.filter(x => x.artist).length, nextN = strip.filter(x => x.upcoming).length;
    const plan = c.buildTonightsPlan({ saved: [act.id] });
    const row = plan.find(p => p.artist.id === act.id);
    const stars = c.savedStarsByStage([act.id]);
    const got = `strip live=${liveN} next=${nextN} · plan=${plan.length}${row ? (row.isLive ? " LIVE" : row.isPast ? " DONE" : " upcoming") : ""} · stars=${Object.keys(stars).length}`;
    const why = [];
    if (want === "quiet") {
      if (liveN) why.push(`${liveN} stage(s) live`);
      if (nextN) why.push(`${nextN} stage(s) "up next"`);
      if (plan.length) why.push(`Tonight's Plan has ${plan.length} set(s)${row?.isPast ? " marked DONE" : ""}`);
      if (Object.keys(stars).length) why.push(`${Object.keys(stars).length} map star(s)`);
    } else if (want === "live") {
      if (!strip.some(x => x.artist?.id === act.id)) why.push("the live strip does not show the set");
      if (!row || !row.isLive || row.isPast) why.push("Tonight's Plan does not show the set LIVE");
      if (!stars[act.stage]?.isLive) why.push("no live map star on its stage");
    } else {
      if (!row || !row.isPast || row.isLive) why.push("Tonight's Plan does not show the set DONE");
      if (stars[act.stage]?.artist?.id === act.id) why.push("its map star is still drawn");
    }
    console.log(`  ${why.length ? "✗" : "ok"} ${label.padEnd(44)} ${got}`);
    if (why.length) bad.push(`${label}: ${why.join("; ")}`);
  }
  if (bad.length) fail(`Real-date gate: ${bad.length} instant(s) wrong —\n    ${bad.join("\n    ")}`);
  console.log(`  ✓ ${CASES.length} pinned instants on ${FID} (${act.name}, Day 1 ${act.start}) — live strip, Tonight's Plan and map stars follow real dates`);
}

// ── Set-time honesty gate ────────────────────────────────────────────────
// Born from a real defect found 2026-09-07, gated but 11 days from shipping.
// Lost Lands 2026 SYNTHESISED a set time for every act from its tier — t3
// 22:30-00:00, t2 20:00-21:30, else 17:00-18:30 — producing 201 concrete
// clock times off 3 distinct pairs. Nothing in the app or the build said
// they were invented; only an artist-bio string did. EDC Orlando carried the
// same class with one uniform "12:00"-"13:00" pair across 109 acts.
//
// The founder's standing rule for the festival queue is "real set times are
// load-bearing", and the flip checklists all say "replace the provisional
// set times" — but a checklist is a manual check, and a recurring manual
// check is a design bug. A flip PR that flips `available: true` and forgets
// step 1 ships a fabricated schedule to users. This makes that state
// unrepresentable instead of merely discouraged.
//
// The two honest states, and nothing between them:
//   ALL BLANK  — the schedule is not published. Every act carries start ""
//                and end "". Nocturnal / III Points / CRSSD / Escape.
//   REAL       — every act has a time, and the times are DIVERSE.
// The forbidden middle is the fabrication class: concrete times drawn from a
// handful of templates, or a half-finished flip where some acts got real
// times and the rest kept placeholders.
//
// The diversity floor is measured, not guessed. Distinct start/end pairs per
// act, on the data as it stands:
//   shipping festivals   0.182 (acl) .. 0.921 (outside-lands), 9 of 9
//   real gated schedule  0.938 (portola)
//   fabricated           0.015 (lost-lands) / 0.009 (edc-orlando)
// 0.05 sits 3.6x below the lowest real schedule and 2.6x above the highest
// fabricated one, so it separates the two classes from both directions
// rather than being tuned to today's numbers.
{
  console.log(`▸ Set-time honesty gate — no fabricated schedules`);
  const FLOOR = 0.05;
  const vm = await import("node:vm");
  const sctx = { window: {}, console: { log(){}, warn(){}, error(){} }, Date, Math, JSON,
    Object, Array, String, Number, isNaN, parseInt, parseFloat, fetch: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} } };
  vm.createContext(sctx);
  const smods = FESTIVAL_MODULES
    .map(f => readFileSync(join(ROOT, "data", "festivals", f), "utf8")).join("\n");
  vm.runInContext(smods + "\n" + readFileSync(join(ROOT, "data.jsx"), "utf8") +
    "\n;__o={REG:FESTIVALS_REGISTRY,DS:_DATA_SETS};", sctx);
  const { REG: SREG, DS: SDS } = sctx.__o;
  let sbad = 0, ssbad = 0;
  for (const f of SREG) {
    const id = f.id || (f.config && f.config.id);
    const acts = ((SDS[id] || {}).artists) || [];
    if (!acts.length) { console.log(`  ok ${String(id).padEnd(26)} no acts yet`); continue; }
    // A DECLARED blank is an act whose module records why its times are
    // withheld (timeEvidence, status "unresolved": the sources disagree) and
    // which is blank on BOTH sides. It is honest, not half-filled. Anything
    // else blank — including a half-timed act that has a record — still counts.
    let blank = 0, declared = 0;
    const pairs = new Set();
    for (const a of acts) {
      const st = a.start || "", en = a.end || "";
      if (!st && !en && a.timeEvidence && a.timeEvidence.status === "unresolved") { declared++; continue; }
      if (!st || !en) blank++;
      pairs.add(st + "→" + en);
    }
    const ratio = pairs.size / acts.length;
    const live  = f.available === true;
    const label = String(id).padEnd(26);
    if (blank + declared === acts.length) {
      // Schedule not published. There are now TWO honest shapes here, and the
      // difference must be DECLARED, never inferred:
      //   gated          — the festival is simply waiting its turn.
      //   open + pending — the lineup is published and switchable, and the
      //                    app says "set times pending" (founder call
      //                    2026-09-15: open the festival, don't hold it back).
      // An open festival that forgets the flag is still the original defect:
      // live, no times, and nothing anywhere admitting it. That stays fatal.
      if (live && f.scheduleTBA !== true) {
        console.log(`  ✗ ${label} available:true with NO set times and no scheduleTBA (${acts.length} acts all blank)`);
        sbad++;
      } else if (live) {
        console.log(`  ok ${label} open, lineup published, set times pending (${acts.length} acts)`);
      } else {
        console.log(`  ok ${label} gated, schedule unpublished (${acts.length} acts, all blank)`);
      }
      continue;
    }
    // The reverse of the above, and the failure mode a flip actually has: the
    // real schedule lands, someone forgets to clear the flag, and the app goes
    // on telling users the times are pending while showing them.
    if (f.scheduleTBA === true) {
      console.log(`  ✗ ${label} scheduleTBA still set, but ${acts.length - blank}/${acts.length} acts carry times — clear the flag`);
      sbad++;
      continue;
    }
    if (blank > 0) {
      console.log(`  ✗ ${label} ${blank}/${acts.length} acts blank, the rest timed — half-filled schedule`);
      sbad++;
      continue;
    }
    if (ratio < FLOOR) {
      console.log(`  ✗ ${label} ${acts.length} acts share only ${pairs.size} distinct start/end pair(s) ` +
                  `(${ratio.toFixed(3)} < ${FLOOR}) — times look synthesised, not scheduled`);
      sbad++;
      continue;
    }
    // A live schedule names where it came from, because /f/<id>/schedule.json
    // carries that to users (#115 Schedule Sync). Copied from the module's own
    // SOURCE note; `official: false` marks a secondary or third-party capture.
    const ss = (f.config || f).scheduleSource;
    // A pending festival has no schedule to cite yet, so it is exempt — it
    // never reaches here anyway, since all-blank continues above.
    if (live && f.scheduleTBA !== true
        && !(ss && /^https:\/\//.test(ss.url || "") && /^\d{4}-\d{2}(-\d{2})?$/.test(ss.observedAt || "")
                  && typeof ss.official === "boolean")) {
      console.log(`  ✗ ${label} live schedule with no scheduleSource { url, observedAt, official }`);
      ssbad++;
      continue;
    }
    console.log(`  ok ${label} real schedule (${acts.length} acts, ${pairs.size} distinct times, ${ratio.toFixed(3)})${ss ? (ss.official ? "" : " · secondary source") : ""}${declared ? ` · ${declared} declared unconfirmed` : ""}`);
  }
  if (sbad) fail(`${sbad} festival(s) carry fabricated or half-filled set times — blank them, or fill them from the official schedule`);
  if (ssbad) fail(`${ssbad} live festival(s) have no scheduleSource — add { url, observedAt, official } from the module's SOURCE note`);
  console.log(`  ✓ ${SREG.length} festival(s) — every schedule is either published-and-real or honestly blank`);
}

// ── Unplaced-stage gate ──────────────────────────────────────────────────
// A festival can ship artists whose STAGE IS NOT PUBLISHED YET. Escape
// Halloween 2026 announces its lineup by day long before it says who plays
// where; III Points 2026 carries 218 acts with no stage at all. Those
// artists have `stage: null`, so STAGES.find(...) returns undefined.
//
// Dereferencing that CRASHED THE WHOLE LINEUP SCREEN — "Cannot read
// properties of undefined (reading 'color')" at the artist row, straight to
// the error boundary. It went unseen because both festivals are gated and
// the mount probe only ever renders the Today screen. III Points would have
// taken it live at its Oct 16 flip.
//
// This checks the DEREFERENCE, not the lookup: most call sites already do
// `stage?.name` or `stage ? stage.name : ...` and are fine. Only a bare
// `stage.x` on a value that can be undefined is a crash. An earlier version
// flagged every lookup and produced 38 hits, ~90% of them false — a gate
// that cries wolf is a gate someone deletes.
{
  console.log(`▸ Unplaced-stage gate — artist stage lookups must survive stage: null`);
  const SRC = readdirSync(ROOT).filter(f => f.endsWith(".jsx")).sort();
  const DECL = /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*\(?STAGES\.find\(\s*s\s*=>\s*s\.id\s*===\s*([A-Za-z_$][\w$]*)\.stage\s*\)(\s*\|\|[^;\n]*)?/g;
  const FROM_STAGES = new Set(["stageFilter", "activeStage"]);
  let ubad = 0, checked = 0;
  for (const f of SRC) {
    const src = readFileSync(join(ROOT, f), "utf8");
    let m;
    DECL.lastIndex = 0;
    while ((m = DECL.exec(src)) !== null) {
      const [, varName, keyVar, fallback] = m;
      if (FROM_STAGES.has(keyVar)) continue;
      checked++;
      if (fallback) continue;                       // `|| UNPLACED_STAGE` — always defined
      // Scan the rest of the enclosing block for a BARE dereference.
      // Bound the scan to the DECLARATION'S OWN BLOCK by brace balance. A
      // flat line-window or "until the name is redeclared" runs off the end
      // of the function and picks up an unrelated `stage`/`st` hundreds of
      // lines later — that produced two false positives on the first cut.
      const after = src.slice(m.index + m[0].length);
      let depth = 0, endIdx = after.length;
      for (let i = 0; i < after.length; i++) {
        const ch = after[i];
        if (ch === "{" || ch === "(" || ch === "[") depth++;
        else if (ch === "}" || ch === ")" || ch === "]") {
          if (depth === 0) { endIdx = i; break; }
          depth--;
        }
      }
      const body = after.slice(0, endIdx);
      const bare = new RegExp(`(?<![?.\\w$])${varName}\\.[A-Za-z_$]`, "g");
      // A hit on a line that ALSO tests the variable (`stage ? stage.name : x`,
      // `stage && stage.color`, `!stage`) is already guarded — skip it.
      const guardOnLine = new RegExp(`(?:!\\s*${varName}\\b|\\b${varName}\\s*(?:\\?[^.]|&&|\\|\\|))`);
      const hits = [];
      let probe;
      while ((probe = bare.exec(body)) !== null) {
        // Look at the hit's line AND the three before it: JSX guards the
        // dereference from a previous line (`{stage && (` ... `stage.color`).
        let ls = body.lastIndexOf("\n", probe.index) + 1;
        let le = body.indexOf("\n", probe.index); if (le < 0) le = body.length;
        let ctx = ls;
        for (let k = 0; k < 3 && ctx > 0; k++) ctx = body.lastIndexOf("\n", ctx - 2) + 1;
        if (guardOnLine.test(body.slice(ctx, le))) continue;
        hits.push(probe.index);
      }
      // Report EVERY unguarded hit in the block, not just the first — fixing
      // one and re-running to discover the next is how a five-site fix turns
      // into five round trips.
      for (const hi of hits) {
        const ln = src.slice(0, m.index + m[0].length + hi).split("\n").length;
        const prop = body.slice(hi + varName.length + 1, hi + varName.length + 12).match(/^[A-Za-z_$]+/)[0];
        console.log(`  ✗ ${f}:${ln}  bare ${varName}.${prop} — crashes when the stage is unpublished`);
        ubad++;
      }
    }
  }
  if (ubad) fail(`${ubad} unguarded artist stage dereference(s) — use ?. or || UNPLACED_STAGE`);
  console.log(`  ✓ ${checked} artist stage lookup(s) across ${SRC.length} source file(s) — every dereference is guarded`);
}

// ── Weekend-filter gate ────────────────────────────────────────────────────
// A two-weekend festival pairs its W1 and W2 acts into the SAME day+stage+slot
// — ACL 2026 has 40 such collisions across 137 acts. Every read that searches
// the lineup by day/start/end therefore finds the W1 act first, because it is
// earlier in the array, and a Weekend 2 attendee is shown Weekend 1's festival.
//
// This gate exists because the FIX kept leaking. Guarding each consumer took
// three review rounds and still missed sites: now/next, starting-soon and the
// ICS export; then the reminder scheduler; then GPS auto-attendance and the
// set-starting cinematic; and an AST scan afterwards found 42 such reads in
// all, against six that had been named. A guard you must REMEMBER at 42 call
// sites is not a fix, it is a standing invitation. activeLineup() (data.jsx)
// is the filtered source; this makes reaching around it fail the build, so the
// next read path inherits the filter instead of waiting to be found.
//
// Identity reads are deliberately NOT covered: 76 more sites look an artist up
// by id — a saved id, an attended id, moment.artistId — to name a memory or a
// recap card, and those must see BOTH weekends or a Weekend 1 attendee's
// memories go blank the moment the clock rolls into Weekend 2.
//
// To exempt a genuinely weekend-blind read, put `// weekend-exempt: <why>` on
// the line above it. The reason is the point — it is printed on every run.
// ── Lookup-name gate ──────────────────────────────────────────────────────
// artist.jsx's _lookupName strips a printed SET NOTE before an act is looked up
// on setlist.fm / Spotify / YouTube, and must never strip IDENTITY: "Sunday
// (1994)", "KAUFMANN (DE)", "Small (danny g luvs u B2B Bori)". Its first cut
// stripped every parenthetical (#123 review). _b2bParts must not split inside
// a parenthetical either ("Small (danny g luvs u B2B Bori)" is ONE act). This
// evaluates the REAL functions against fixed tables, then reports what the rule
// does to every parenthetical in the registry, so a new identity is seen.
{
  console.log(`▸ Lookup-name gate — set notes stripped, identities kept`);
  const vmod = (await import("node:vm")).default;
  const art = readFileSync(join(ROOT, "artist.jsx"), "utf8");
  const pick = (re, what) => { const m = re.exec(art); if (!m) fail(`could not find ${what} in artist.jsx`); return m[0]; };
  const code = pick(/const _LOOKUP_SET_NOTE = [^\n]+\nfunction _lookupName\(s\) \{[\s\S]*?\n\}/, "_LOOKUP_SET_NOTE + _lookupName")
    + "\n" + pick(/function _b2bParts\(name\) \{[\s\S]*?\n\}/, "_b2bParts");
  const lc = {}; vmod.createContext(lc);
  vmod.runInContext(code.replace("const _LOOKUP_SET_NOTE", "var _LOOKUP_SET_NOTE") + "\n;this.f = _lookupName; this.b = _b2bParts;", lc);
  const TABLE = [
    ["Excision (Detox)", "Excision"], ["Excision (2 Hour Set)", "Excision"], ["Wooli (Sunset Set)", "Wooli"],
    ["4 Strings (Classics Set)", "4 Strings"], ["Above & Beyond (Anjunabeats Classics)", "Above & Beyond"],
    ["Porter Robinson (DJ Set)", "Porter Robinson"], ["GROOVE ARMADA (dj set)", "GROOVE ARMADA"],
    ["res_ (live)", "res_"], ["VTSS (In The Round)", "VTSS"], ["Teddy Pain (T-Pain Bass Set)", "Teddy Pain"],
    ["Sunday (1994)", "Sunday (1994)"], ["KAUFMANN (DE)", "KAUFMANN (DE)"],
    ["Small (danny g luvs u B2B Bori)", "Small (danny g luvs u B2B Bori)"],
    ["DOG BLOOD (SKRILLEX + BOYS NOIZE)", "DOG BLOOD (SKRILLEX + BOYS NOIZE)"],
    ["Skull Machine (Black Tiger Sex Machine x Kai Wachi)", "Skull Machine (Black Tiger Sex Machine x Kai Wachi)"],
    ["GZA performing Liquid Swords", "GZA"],
    ["Levity", "Levity"], ["", ""],
  ];
  const SPLIT = [
    ["Small (danny g luvs u B2B Bori)", ["Small (danny g luvs u B2B Bori)"]],
    ["Calcium B2B Mad Dubz", ["Calcium", "Mad Dubz"]], ["Sullivan King B2B Ray Volpe", ["Sullivan King", "Ray Volpe"]],
    ["Crankdat B2B Alleycvt", ["Crankdat", "Alleycvt"]], ["Levity", ["Levity"]],
  ];
  // Every B2B split in the app goes through _b2bParts. A bare split(/ b2b /i)
  // cuts "Small (danny g luvs u B2B Bori)" in two; seven of them existed when
  // this gate was written (#123 review round 2).
  const naive = [];
  for (const fn of readdirSync(ROOT).filter(x => x.endsWith(".jsx")).sort())
    readFileSync(join(ROOT, fn), "utf8").split("\n").forEach((l, i) => {
      if (/\.split\(\s*\/[^/]*b2b/i.test(l) && !l.includes("(?![^()]*\\))")) naive.push(`${fn}:${i + 1}`);
    });
  for (const n of naive) console.log(`  ✗ naive B2B split at ${n} — use _b2bParts(name)`);
  if (naive.length) fail(`${naive.length} B2B split(s) bypass _b2bParts and can cut a parenthetical`);
  const wrong = TABLE.filter(([i, o]) => lc.f(i) !== o);
  const wrongSplit = SPLIT.filter(([i, o]) => JSON.stringify(lc.b(i)) !== JSON.stringify(o));
  for (const [i, o] of wrong) console.log(`  ✗ _lookupName(${JSON.stringify(i)}) = ${JSON.stringify(lc.f(i))}, expected ${JSON.stringify(o)}`);
  for (const [i, o] of wrongSplit) console.log(`  ✗ _b2bParts(${JSON.stringify(i)}) = ${JSON.stringify(lc.b(i))}, expected ${JSON.stringify(o)}`);
  if (wrong.length || wrongSplit.length)
    fail(`${wrong.length + wrongSplit.length} lookup-name case(s) wrong — a set note survived, an identity was stripped, or a B2B split cut a parenthetical`);
  const nctx = { window: {}, console, Date, Math, JSON, Object, Array, String, Number, isNaN, parseInt, parseFloat,
    fetch: () => {}, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  vmod.createContext(nctx);
  const nmods = readdirSync(join(ROOT, "data", "festivals")).filter(x => x.endsWith(".js")).sort()
    .map(x => readFileSync(join(ROOT, "data", "festivals", x), "utf8")).join("\n");
  vmod.runInContext(nmods + "\n" + readFileSync(join(ROOT, "data.jsx"), "utf8") + "\n;__o=_DATA_SETS;", nctx);
  const kept = new Set(), stripped = new Set();
  for (const ds of Object.values(nctx.__o)) for (const a of ds.artists || [])
    for (const p of a.name.matchAll(/\(([^)]*)\)/g)) (lc.f(a.name).includes(p[0]) ? kept : stripped).add(p[1].trim());
  console.log(`  ✓ ${TABLE.length} name + ${SPLIT.length} split cases hold; registry: ${stripped.size} set note(s) stripped, ${kept.size} identity parenthetical(s) kept`);
  console.log(`    kept: ${[...kept].sort().join(" · ")}`);
}

{
  console.log(`▸ Weekend-filter gate — schedule reads take the filtered lineup`);
  const SRC = readdirSync(ROOT).filter(f => f.endsWith(".jsx")).sort();
  const ARR = new Set(["find","filter","some","every","forEach","map","sort","reduce","findIndex","flatMap","findLast"]);
  const TIME = new Set(["day","start","end"]);
  const isArtists = n => {
    if (!n) return false;
    if (n.type === "Identifier") return n.name === "ARTISTS";
    if ((n.type === "MemberExpression" || n.type === "OptionalMemberExpression") && !n.computed)
      return n.property.name === "ARTISTS";
    if (n.type === "ArrayExpression" && n.elements.length === 1 && n.elements[0]?.type === "SpreadElement")
      return isArtists(n.elements[0].argument);
    if (n.type === "LogicalExpression") return isArtists(n.left) || isArtists(n.right);
    if (n.type === "ConditionalExpression") return isArtists(n.consequent) || isArtists(n.alternate);
    return false;
  };
  const timeProps = path => {                       // does this callback read the clock?
    const seen = new Set();
    path.traverse({
      MemberExpression(q) { if (!q.node.computed && q.node.property?.name) seen.add(q.node.property.name); },
      OptionalMemberExpression(q) { if (!q.node.computed && q.node.property?.name) seen.add(q.node.property.name); },
    });
    return [...seen].filter(x => TIME.has(x));
  };
  // The resolvers a schedule read may go through. momentLineup (round 5): a
  // moment's retag picker reads the weekend the moment was CAPTURED in.
  const RESOLVERS = ["activeLineup", "lineupFor", "momentLineup"];
  // A memo whose body calls a resolver with a component value must list that
  // value in its deps, or it keeps serving the weekend it was first computed
  // for — flip the WEEKEND toggle and the counts, genres and conflict list stay
  // put. Round 5 found five such memos by review; this makes a sixth a failure.
  const isMemoCall = c => (c.type === "Identifier" && (c.name === "useMemo" || c.name === "useCallback"))
    || (c.type === "MemberExpression" && !c.computed && c.object?.name === "React"
        && (c.property?.name === "useMemo" || c.property?.name === "useCallback"));
  const hasFilteredCall = n => {                     // does this expression go through the resolver?
    let found = false;
    const walk = x => {
      if (!x || typeof x !== "object" || found) return;
      if (x.type === "CallExpression" && x.callee?.type === "Identifier"
          && RESOLVERS.includes(x.callee.name)) { found = true; return; }
      for (const k of Object.keys(x)) {
        const v = x[k];
        if (Array.isArray(v)) v.forEach(walk);
        else if (v && typeof v.type === "string") walk(v);
      }
    };
    walk(n);
    return found;
  };
  let raw = [], filtered = 0, exempt = [], staleMemo = [], memosChecked = 0;
  for (const f of SRC) {
    const src = readFileSync(join(ROOT, f), "utf8");
    const lines = src.split("\n");
    const exemptOn = ln => {                        // `// weekend-exempt: why` above it
      for (let i = ln - 2; i >= 0 && i >= ln - 4; i--) {
        const m = /^\s*\/\/\s*weekend-exempt:\s*(.+)$/.exec(lines[i] || "");
        if (m) return m[1].trim();
        if ((lines[i] || "").trim() && !/^\s*\/\//.test(lines[i])) break;
      }
      return null;
    };
    const ast = parseSync(src, { filename: f, presets: [["@babel/preset-react", {}]],
                                 babelrc: false, configFile: false, ast: true, code: false });
    traverse(ast, {
      CallExpression(p) {
        const c = p.node.callee;
        if (isMemoCall(c) && p.node.arguments[0] && p.node.arguments[1]?.type === "ArrayExpression") {
          const fn = p.get("arguments.0");
          const deps = new Set(p.node.arguments[1].elements.filter(e => e?.type === "Identifier").map(e => e.name));
          const need = new Set();
          fn.traverse({
            CallExpression(q) {
              const k = q.node.callee;
              if (k.type !== "Identifier" || !RESOLVERS.includes(k.name)) return;
              for (const a of q.node.arguments) {
                if (a.type !== "Identifier") continue;
                const b = q.scope.getBinding(a.name);
                // Module-level values are not deps, and a value bound INSIDE
                // the memo is recomputed with it anyway.
                if (!b || b.scope.path.isProgram() || b.path.findParent(x => x.node === fn.node)) continue;
                need.add(a.name);
              }
            },
          });
          if (need.size) memosChecked++;
          for (const x of need) if (!deps.has(x))
            staleMemo.push(`${f}:${p.node.loc.start.line}  memo calls a weekend resolver with \`${x}\` but its deps omit it`);
          return;
        }
        if ((c.type !== "MemberExpression" && c.type !== "OptionalMemberExpression") || c.computed) return;
        if (!ARR.has(c.property.name)) return;
        const obj = c.object;
        const viaFilter = obj.type === "CallExpression" && obj.callee.type === "Identifier"
          && RESOLVERS.includes(obj.callee.name);
        const viaFilterSpread = obj.type === "ArrayExpression" && obj.elements[0]?.type === "SpreadElement"
          && obj.elements[0].argument.type === "CallExpression"
          && RESOLVERS.includes(obj.elements[0].argument.callee?.name);
        if (viaFilter || viaFilterSpread) { if (p.node.arguments[0] && timeProps(p.get("arguments.0")).length) filtered++; return; }
        if (!isArtists(obj)) return;
        if (!p.node.arguments[0]) return;
        const t = timeProps(p.get("arguments.0"));
        if (!t.length) return;                      // identity read — not this gate's business
        const ln = p.node.loc.start.line;
        const why = exemptOn(ln);
        if (why) exempt.push(`${f}:${ln}  ${why}`);
        else raw.push(`${f}:${ln}  ARTISTS.${c.property.name}(… a.${t.join("/a.")} …)`);
      },
      // Binding the lineup to a local first is the same read with a name on
      // it — two of the leaks this gate was built for took exactly that shape.
      VariableDeclarator(p) {
        if (p.node.id.type !== "Identifier" || !isArtists(p.node.init)) return;
        if (hasFilteredCall(p.node.init)) return;
        const b = p.scope.getBinding(p.node.id.name);
        if (!b) return;
        for (const ref of b.referencePaths) {
          const call = ref.parentPath?.parentPath;
          let t = [];
          if (call?.isCallExpression?.() && call.node.callee?.property
              && ARR.has(call.node.callee.property.name) && call.node.arguments[0])
            t = timeProps(call.get("arguments.0"));
          else if (ref.parentPath?.isForOfStatement?.())
            t = timeProps(ref.parentPath.get("body"));
          if (!t.length) continue;
          const ln = ref.node.loc.start.line;
          const why = exemptOn(ln) || exemptOn(p.node.loc.start.line);
          if (why) exempt.push(`${f}:${ln}  ${why}`);
          else raw.push(`${f}:${ln}  ${p.node.id.name} = ARTISTS … (… a.${t.join("/a.")} …)`);
        }
      },
    });
  }
  for (const r of raw) console.log(`  ✗ ${r}`);
  for (const s of staleMemo) console.log(`  ✗ ${s}`);
  for (const e of exempt) console.log(`  · ${e}`);
  if (raw.length) fail(`${raw.length} schedule read(s) search ARTISTS directly — use activeLineup() `
    + `(or lineupFor(weekendFilter) where the user picks the weekend), or mark it \`// weekend-exempt: <why>\``);
  if (staleMemo.length) fail(`${staleMemo.length} memo(s) call a weekend resolver with a value missing from `
    + `their deps — add it, or the memo keeps the weekend it was first computed for`);
  console.log(`  ✓ ${filtered} schedule read(s) take the filtered lineup; ${exempt.length} exempted, each with a reason`);
  console.log(`  ✓ ${memosChecked} memo(s) call a weekend resolver, and every one lists its weekend input in deps`);
}

let REG_LIVE = [];
// Live festivals that carry a stage LAYOUT GRID but too few anchors to enter
// REG_LIVE. Hoisted for the same reason REG_LIVE is: the registry lives in a
// vm sandbox further down. See the distance-readout gate for why they get
// their own row instead of being skipped in silence.
let REG_GRID_NO_AFFINE = [];
// Mirrors MAP_REGISTRATION_TOL_M in map.jsx. The readout gate asserts the
// two are equal, so this copy cannot silently drift from the shipped one.
const REGISTRATION_TOL_M = 25;

// ── 1b. GPS anchor self-consistency ────────────────────────────────────────
// Every festival's gpsAnchors comment says the non-calibration anchors were
// "derived from the SVG layout via the <trio> affine". Nothing enforced it, and
// on 2026-08-27 none of the five festivals actually satisfied it — EDC LV's
// `neon` was 6.9 grid units out, ACL's `tmobile` 28.7, EDC Orlando's `stereo`
// 56.9 (over half the footprint). These anchors are not decorative: map.jsx
// projects the official map and every dot through them, and photo-tag.jsx
// attributes a photo to a stage by matching EXIF GPS against them, so a bad
// anchor silently mis-tags real memories.
//
// The check: push each stored anchor back through the affine its own first
// three anchors define. It must land on that stage's x/y. Fatal for a LIVE
// festival; a warning for a gated one, whose whole data layer is provisional
// by construction and is re-measured at its flip session.
//
// ⚠️ WHAT THIS CHECK CANNOT SEE (learned 2026-08-28). It is CIRCULAR whenever
// the anchors were themselves "derived from the SVG layout via the affine",
// which is exactly how most of them were produced: derive anchors from x/y
// through an affine, then assert they satisfy that affine, and it passes by
// construction no matter how wrong the anchors are in the real world. EDC LV
// passed this gate for months while three of its nine anchors — including
// Kinetic Field, the main stage — sat OUTSIDE the speedway oval, on the track
// banking. Deriving world coordinates from poster coordinates is the bug, not
// the fix: a stylised poster is not a projection of the ground.
//
// So two things now happen. Festivals whose config says
// `mapArtIsGeoregistered: false` skip the affine check entirely (its premise
// is false for them), and EVERY festival that declares `venue.footprint` gets
// checked against REAL geometry instead: each anchor must fall inside the
// venue polygon. That one is not circular — it can only be satisfied by
// anchors that are actually in the right place.
{
  const vm = await import("node:vm");
  const ctx = { window:{}, console, Date, Math, JSON, Object, Array, String, Number,
    isNaN, parseInt, parseFloat, fetch:()=>{},
    localStorage:{ getItem:()=>null, setItem:()=>{}, removeItem:()=>{} } };
  vm.createContext(ctx);
  // The wave-1 festivals register themselves on window.PLURSKY_FESTIVALS, so
  // their modules have to run before data.jsx here exactly as they do in the
  // browser — otherwise the gate silently checks four festivals instead of nine.
  // Read the DIRECTORY, not `git ls-files`. This used to be the git index, and
  // that quietly excluded any module that was not yet staged — so a brand-new
  // festival was invisible to EVERY gate below on the run that mattered most,
  // the first one. Caught on hard-summer-2026 (2026-09-06): the footprint gate
  // reported 13 festivals and looked clean while the 14th, the one just
  // written, had never been loaded. Same silent-drop class as iii-points.
  // gen-festival-pages.mjs already reads the directory; these two must agree
  // on what "the festival modules" means, so they now do it the same way.
  const modFiles = FESTIVAL_MODULES;
  const mods = modFiles.map(f => readFileSync(join(ROOT, "data", "festivals", f), "utf8")).join("\n");
  vm.runInContext(mods + "\n" + readFileSync(join(ROOT,"data.jsx"),"utf8") +
    "\n;__o={REG:FESTIVALS_REGISTRY,DS:_DATA_SETS};", ctx);
  const { REG, DS } = ctx.__o;
  const TOL = 1.5;   // grid units on the 0-100 layout; ~20 m at EDC's scale

  // ── Anchor provenance gate ───────────────────────────────────────────────
  // Every gpsAnchor must say where its lat/lng came from, and an anchor that
  // was computed FROM the map grid may never be used to validate that grid.
  //
  // This exists because the affine gate below cannot tell the difference on
  // its own. Tito's anchor was exactly mapToGps(80,31) — back-computed from a
  // stage position that was itself ~132 m wrong — and because a derived value
  // reproduces its own affine perfectly, the gate reported ACL at "worst 0.06"
  // and stayed green. The check was real; its input was circular.
  //
  // Inference cannot recover this after the fact: the same Tito's anchor,
  // re-derived and rounded to six decimal places, now shows a residual of
  // 0.004 — indistinguishable from a genuine measurement at that scale. So
  // provenance has to be DECLARED at the point the number is written down,
  // which is the only moment anyone actually knows it.
  const VALID_SRC = new Set(["osm", "crowd", "poster", "prov", "derived"]);
  const EVIDENCE_SRC = new Set(["osm", "crowd"]);
  {
    console.log("▸ Anchor provenance gate — every anchor declares its source");
    let undeclared = 0, badSrc = 0, inBasis = 0, total = 0;
    const tally = {};
    for (const f of REG) {
      const cfg = f.config, an = cfg.gpsAnchors || [];
      an.forEach((a, i) => {
        total++;
        tally[a.src || "(none)"] = (tally[a.src || "(none)"] || 0) + 1;
        if (a.src == null) {
          console.log(`  ✗  ${cfg.id} / ${a.stageId} — no src`);
          undeclared++;
        } else if (!VALID_SRC.has(a.src)) {
          console.log(`  ✗  ${cfg.id} / ${a.stageId} — src "${a.src}" is not a known provenance`);
          badSrc++;
        }
        // A derived anchor in the leading triple would mean the affine is
        // solved from a number the affine produced. Fatal regardless of
        // whether the festival is live — a gated festival flips eventually.
        if (i < 3 && a.src === "derived" && cfg.mapArtIsGeoregistered !== false) {
          console.log(`  ✗  ${cfg.id} / ${a.stageId} — derived anchor in the calibration basis`);
          inBasis++;
        }
      });
    }
    console.log(`  ${Object.entries(tally).sort().map(([k,v]) => `${k}=${v}`).join("  ")}`);
    if (undeclared) fail(`${undeclared} gpsAnchor(s) do not declare src — see the GpsAnchor typedef in data.jsx`);
    if (badSrc) fail(`${badSrc} gpsAnchor(s) declare an unknown src`);
    if (inBasis) fail(`${inBasis} calibration-basis anchor(s) are derived — the affine would be validating itself`);
    console.log(`  ✓ ${total} anchor(s), all declared; no derived anchor in any calibration basis`);
  }

  // One date for every waiver in this file — two clocks is one clock too many.
  const TODAY = new Date().toISOString().slice(0, 10);
  console.log("▸ GPS anchor gate — anchors must satisfy their own affine");
  let hard = 0, soft = 0, checked = 0, blind = 0, unsourced = 0;
  // ── Waiver: art that provably cannot carry an affine ──────────────────
  // Different in kind from every other waiver in this file, because the
  // defect is in the ART, not the anchors: measured anchors that the drawn
  // map is not an affine image of. No better survey fixes that, only
  // redrawing the map (or re-deriving x/y) does.
  //
  // Ultra Miami 2026 was the first entry (founder call 2026-09-06: adopt the
  // measured anchors now, redraw later). It cleared 2026-12-09: ultra-2026.svg
  // and every Ultra x/y are now projected from the anchors by
  // scripts/build-ultra-map-2026.mjs, gated by its --check further down.
  //
  // Closed in both directions, like the registration waivers below: an
  // uncovered failure is fatal, an expired waiver is fatal, and a waiver
  // naming a festival that now PASSES is fatal too — so this entry cannot
  // outlive the redraw it is standing in for.
  const ART_WAIVERS = {
    // ACL joined 2026-10-18, when the snapchat anchor landed: the basis is
    // satellite-measured and snapchat is an independent osm measurement, so
    // the registration findings are gone — and what they reveal is that the
    // 2026 patron art is not an affine image of Zilker Park around The
    // Grove. The measured stage structure sits 5.19 grid units (~35 m) from
    // where the basis affine draws SNAPCHAT; the desk survey found the same
    // 34 m on 2026-09-06. The defect is in the ART, not the anchors, so
    // this is the same kind of waiver Ultra's was (cleared 2026-12-09).
    // Distance readouts stay off either way: snapchat is 35 m out, past the 25 m readout gate.
    // Clears by re-measuring the plate (a redraw is not ours to make — the
    // art is the festival's own patron map) or by re-deriving stage x/y so
    // the shipped art coordinates agree with the measured world.
    "acl-2026": {
      expires: "2027-09-01",
      // Re-dated 2026-11-13 (was 2026-12-01): ACL 2027 dates are not announced;
      // assumed early October, as in 2026. Re-check when they are announced.
      // 2026-11-12: titos/bmi/beatbox joined as satellite reads, 76/101/96 m
      // from where the basis affine draws them (anchor-residuals.mjs): the art
      // is distorted at its NE and S edges too, the same defect that put
      // poster-derived positions in the lake. Same waiver, same fix.
      note: "acl-park-2026.webp art is locally distorted (The Grove, NE lake edge, S lobe); the satellite-measured snapchat/titos/bmi/beatbox anchors sit 35-101 m off the affine. Re-derive stage x/y against the measured anchors, then delete this waiver.",
    },
  };
  const artWaived = new Set();

  // Per-festival findings, so the waiver pass below can name the exact
  // condition it excuses instead of excusing a festival wholesale.
  const regFindings = [];
  for (const f of REG) {
    const cfg = f.config, stages = DS[cfg.id]?.stages || [];
    const an = cfg.gpsAnchors || [];
    if (an.length < 3 || !stages.length) continue;
    const at = (id) => stages.find(s => s.id === id);
    if (cfg.mapArtIsGeoregistered === false) {
      console.log(`  –  ${cfg.id.padEnd(22)} affine check skipped — map art is not georegistered`);
      continue;
    }
    const [a0,a1,a2] = an;
    if (!at(a0.stageId) || !at(a1.stageId) || !at(a2.stageId)) continue;
    const A={lat:a0.lat,lng:a0.lng,mx:at(a0.stageId).x,my:at(a0.stageId).y};
    const B={lat:a1.lat,lng:a1.lng,mx:at(a1.stageId).x,my:at(a1.stageId).y};
    const C={lat:a2.lat,lng:a2.lng,mx:at(a2.stageId).x,my:at(a2.stageId).y};
    const det=A.lat*(B.lng-C.lng)-A.lng*(B.lat-C.lat)+(B.lat*C.lng-C.lat*B.lng);
    if (Math.abs(det) < 1e-12) continue;
    const sol=(v1,v2,v3)=>[
      (v1*(B.lng-C.lng)-A.lng*(v2-v3)+(C.lng*v2-B.lng*v3))/det,
      (A.lat*(v2-v3)-v1*(B.lat-C.lat)+(B.lat*v3-C.lat*v2))/det,
      (A.lat*(B.lng*v3-C.lng*v2)-A.lng*(B.lat*v3-C.lat*v2)+v1*(B.lat*C.lng-C.lat*B.lng))/det];
    const X=sol(A.mx,B.mx,C.mx), Y=sol(A.my,B.my,C.my);
    // Residuals are only EVIDENCE for anchors that could have disagreed.
    //  · the leading three ARE the affine — their residual is zero by
    //    construction and always was.
    //  · a "derived" anchor was back-computed from this same affine, so it
    //    also cannot disagree. Counting it is a self-check.
    // Tito's was exactly mapToGps(80,31) — 0 m from its own prediction — and
    // this gate printed "worst 0.06" over a 132 m error until someone looked
    // at the map. The number was never wrong; it was answering a question
    // nobody should have asked.
    let worst = 0, who = "", evidence = 0;
    const notEvidence = [];
    for (let i = 0; i < an.length; i++) {
      const a = an[i], st = at(a.stageId); if (!st) continue;
      const e = Math.hypot(X[0]*a.lat+X[1]*a.lng+X[2]-st.x, Y[0]*a.lat+Y[1]*a.lng+Y[2]-st.y);
      if (i < 3) continue;                                  // is the affine
      if (!EVIDENCE_SRC.has(a.src)) { notEvidence.push(`${a.stageId}:${a.src}`); continue; }
      evidence++;
      if (e > worst) { worst = e; who = a.stageId; }
    }
    checked++;
    const bad = evidence > 0 && worst > TOL;
    const tag = !bad ? "  ok" : (f.available ? "  ✗ " : "  ! ");
    // The basis IS the registration. If none of the three came from outside
    // the app, every distance the map reports is a guess propagated with
    // great precision — which is a separate failure from having no
    // cross-check, and the more serious one.
    const basisSrc = [a0, a1, a2].map(a => a.src);
    const basisSourced = basisSrc.some(x => EVIDENCE_SRC.has(x));
    const detail = evidence
      ? `worst ${worst.toFixed(2)} (${who}) over ${evidence} independent anchor(s)`
      : notEvidence.length
        ? `no cross-check — all ${notEvidence.length} non-basis anchor(s) are ${[...new Set(notEvidence.map(x=>x.split(":")[1]))].join("/")}`
        : `no cross-check — ${an.length} anchor(s), all of them the basis`;
    console.log(`${tag} ${cfg.id.padEnd(22)} basis ${basisSrc.join("/")} · ${detail}`);
    const conds = [];
    if (!basisSourced) conds.push("unsourced");
    if (!evidence) conds.push("blind");
    if (conds.length) regFindings.push({ id: cfg.id, live: !!f.available, conds });
    if (!basisSourced && f.available) unsourced++;
    if (!evidence && f.available) blind++;
    if (bad && f.available) {
      const w = ART_WAIVERS[cfg.id];
      if (!w) hard++;
      else if (w.expires < TODAY) {
        console.log(`  ✗  ${cfg.id} — art waiver EXPIRED ${w.expires} (today ${TODAY}); redraw the map or re-date it deliberately`);
        // Counts as USED even though it is not honoured, so the staleness
        // sweep below does not then report the opposite ("no longer fails").
        artWaived.add(cfg.id);
        hard++;
      } else {
        artWaived.add(cfg.id);
        console.log(`     waived until ${w.expires} — ${w.note}`);
      }
    }
    else if (bad) soft++;
  }
  // A waiver for art that now fits is an excuse nobody is paying for.
  for (const [id, w] of Object.entries(ART_WAIVERS)) {
    if (!artWaived.has(id)) fail(`art waiver for ${id} is STALE: it no longer fails the affine check (expires ${w.expires}). Delete the entry.`);
  }
  if (!checked) console.log("  (no festival has both anchors and stages)");
  if (soft) console.log(`  ${soft} gated festival(s) inconsistent — re-derive at the flip session`);
  if (hard) fail(`${hard} LIVE festival(s) have gpsAnchors that do not satisfy their own affine`);
  console.log(`  ✓ ${checked} festival(s) checked; where independent anchors exist they agree within ${TOL} grid units`);

  // ── Registration provenance is a GATE now, not a warning ─────────────
  // Two findings used to print ⚠ and pass:
  //   · unsourced — no osm/crowd anchor anywhere in the calibration basis, so
  //     the whole grid-to-world registration is somebody reading poster art
  //   · blind     — no independent anchor outside the basis, so nothing in
  //     the data can contradict the affine even when it is wrong
  // Both are now fatal for a LIVE festival (founder call 2026-09-05). A
  // festival flipping available:true from here on gets NO waiver and has to
  // arrive with a sourced basis — which is the point: what remains below is
  // grandfathered breakage, and everything after it is a choice.
  //
  // THE EXPIRY IS THE MECHANISM. The footprint waiver above has none and has
  // already outlived several sessions; a waiver without a date is a quieter
  // spelling of the warning it replaced. On its expiry date this gate goes
  // red and someone has to either do the survey or consciously re-date it,
  // which is a decision with a name on it rather than a line nobody reads.
  //
  // Same closure as the footprint waiver, in both directions: a condition no
  // waiver excuses is fatal, AND a waiver excusing a condition the festival
  // no longer has is fatal, because an excuse that outlives its defect is how
  // a repo ends up carrying apologies for bugs it already fixed.
  const REGISTRATION_WAIVERS = {
    // All three were re-surveyed at a desk on 2026-09-06 (issue #57), so the
    // `unsourced` half of each of these waivers is GONE — every basis below
    // is measured now. What survives is `blind`: a basis can be perfectly
    // sourced and still have nothing independent to check it against, and
    // that is the condition that keeps distance readouts off.
    // ultra-miami-2026 is NO LONGER HERE. Its basis is measured and it has
    // four independent osm anchors, so it has neither registration finding;
    // since 2026-12-09 its art is projected from them, so it passes the
    // affine gate above too.
    "governors-ball-2026": {
      excuses: ["blind"],
      // Re-dated 2026-10-18 (was 2026-10-19): the dated-out half of the
      // problem is solved, what remains is structural. The snapchat
      // north/south conflict (737 m) is SETTLED — the official 2026 patron
      // map (GOV26-PatronMap-5.26, support.govball.com, updated 2026-06-02;
      // plate map-sources/govball-2026-patron-map.png) puts snapchat on the
      // south lawn by Meadow Lake Bridge, agreeing with the 2025-map-fitted
      // anchor and the satellite-measured grove. Esri Wayback re-checked the
      // same day: no in-event capture exists (all four 2026 releases carry
      // byte-identical NYC tiles), so no satellite measurement can clear this.
      // `blind` here is structural and re-sourcing cannot fix it: Governor's
      // Ball has three stages, so all three anchors ARE the basis and no
      // fourth anchor exists to disagree with them. The one way out is a
      // non-stage landmark tie point (the Unisphere, 40.746396/-73.845074),
      // which needs a schema change, since gpsAnchors are stageId-keyed.
      // The expiry forces that schema work into the same quiet-window batch
      // as the art waivers above.
      expires: "2027-05-01",
      // Re-dated 2026-11-13 (was 2026-12-01): Gov Ball 2027 dates are not
      // announced; assumed early June, as in 2026. Re-check when they are announced.
      note: "3 anchors, all of them the basis — structurally uncheckable " +
            "until a landmark tie point exists. grove is satellite-measured; " +
            "verizon and snapchat agree with the official 2026 patron map " +
            "(snapchat N/S conflict settled 2026-10-18)",
    },
    "edc-orlando-2026": {
      excuses: ["unsourced", "blind"],
      // Added 2026-11-04, when the official 2026 set times opened the
      // festival (#262). This overrides the 2026-10-29 "no waiver" line for
      // this festival only (ruled in the PR thread, 2026-11-04). All five
      // anchors are poster reads off the official 2026 map (street-corner
      // fit, rms 9.5 m), so they cannot be evidence. Esri Wayback was
      // checked the same day: Tinker Field has only three captures
      // (2021-01-28, 2023-02-06, 2024-04-26, State of Florida 7.6 cm), none
      // during an EDC build, and the 2026 stages go up the week of the
      // festival (Nov 6-8). No published imagery can measure them in time.
      // While this stands, distance readouts and GPS auto-attend stay OFF,
      // because both refuse poster anchors. Clears with a measured basis
      // plus one independent anchor, from a post-festival capture or an
      // on-site survey. Delete it then, or let it expire and gate the
      // festival again.
      expires: "2027-10-01",
      // Re-dated 2026-11-13 (was 2026-12-01): about five weeks before EDC
      // Orlando 2027 (Nov 5-7, 2027). Re-check if those dates change.
      note: "all 5 anchors are poster reads off the official 2026 map; no " +
            "satellite capture shows an EDC Orlando build (Esri Wayback at " +
            "Tinker Field: 2021-01-28, 2023-02-06, 2024-04-26 only). " +
            "Distance readouts and GPS auto-attend stay off.",
    },
  };
  const regProblems = [];
  const waived = new Set();
  for (const f of regFindings) {
    if (!f.live) continue;              // gated festivals are provisional by construction
    const w = REGISTRATION_WAIVERS[f.id];
    const uncovered = f.conds.filter(c => !w || !w.excuses.includes(c));
    if (uncovered.length) {
      regProblems.push(`  ✗  ${f.id} — ${uncovered.join(", ")} with no waiver`);
      continue;
    }
    if (w.expires < TODAY) {
      regProblems.push(`  ✗  ${f.id} — waiver EXPIRED ${w.expires} (today ${TODAY}); re-survey it or re-date it deliberately`);
      continue;
    }
    waived.add(f.id);
    console.log(`  !  ${f.id.padEnd(22)} ${f.conds.join(" + ")} — WAIVED until ${w.expires}`);
    console.log(`     ${w.note}`);
  }
  // A waiver that no longer excuses anything, or names a festival with no
  // live finding at all, is stale — fatal, same as the footprint gate.
  for (const [id, w] of Object.entries(REGISTRATION_WAIVERS)) {
    const found = regFindings.find(f => f.id === id && f.live);
    if (!found) {
      regProblems.push(`  ✗  ${id} — waiver is STALE: no live registration finding at all. Delete the entry.`);
      continue;
    }
    const stale = w.excuses.filter(c => !found.conds.includes(c));
    if (stale.length) {
      regProblems.push(`  ✗  ${id} — waiver is STALE: ${stale.join(", ")} no longer applies. Drop it from excuses.`);
    }
  }
  if (regProblems.length) {
    regProblems.forEach(l => console.log(l));
    fail(`${regProblems.length} LIVE festival(s) have an unsourced or uncheckable map registration — see above`);
  }
  console.log(`  ✓ registration provenance: ${unsourced} unsourced, ${blind} blind — all ${waived.size} covered by a dated waiver`);

  // Handed to the distance-readout gate below so it checks the app against
  // the SAME provenance the anchor gate just read, not a second opinion.
  // `sourced` is BOTH halves of MAP_REGISTRATION_SOURCED, computed here
  // independently of map.jsx so the readout gate below is a real cross-check
  // and not the app agreeing with itself:
  //
  //   provenance    — the basis rests on a measurement, and
  //   corroboration — at least one SOURCED anchor OUTSIDE the basis lands
  //                   within MAP_REGISTRATION_TOL_M of where the affine
  //                   actually draws its stage.
  //
  // Provenance alone shipped for one PR and was not enough. _solveMapAffine()
  // fits the first three anchors exactly, so a basis can never disagree with
  // itself; art whose local scale wanders (ACL's runs 5.8-11.3 m/unit) yields
  // a transform that looks perfect at the three basis stages and puts the rest
  // in a lake. Measured 2026-09-06: all three re-surveyed festivals passed
  // provenance and would have switched their readouts back on.
  const _mToGps = (X, Y, x, y) => {
    const det = X[0]*Y[1] - X[1]*Y[0];
    if (Math.abs(det) < 1e-12) return null;
    return { lat: ( Y[1]*(x-X[2]) - X[1]*(y-Y[2])) / det,
             lng: (-Y[0]*(x-X[2]) + X[0]*(y-Y[2])) / det };
  };
  const _hav = (la1, lo1, la2, lo2) => {
    const R = 6371000, r = Math.PI/180;
    const h = Math.sin((la2-la1)*r/2)**2 +
              Math.cos(la1*r)*Math.cos(la2*r)*Math.sin((lo2-lo1)*r/2)**2;
    return 2*R*Math.asin(Math.sqrt(h));
  };
  REG_GRID_NO_AFFINE = REG
    .filter(f => f.available && (f.config.gpsAnchors || []).length < 3 &&
                 ((DS[f.config.id] || {}).stages || []).some(st => typeof st.x === "number"))
    .map(f => ({ id: f.config.id, anchors: (f.config.gpsAnchors || []).length }));
  REG_LIVE = REG.filter(f => f.available && (f.config.gpsAnchors || []).length >= 3)
    .map(f => {
      const an = f.config.gpsAnchors, stages = (DS[f.config.id] || {}).stages || [];
      const provenance = an.slice(0, 3).some(a => EVIDENCE_SRC.has(a.src));
      const st = id => stages.find(x => x.id === id);
      const [a0, a1, a2] = an;
      let corroborated = false;
      if (provenance && st(a0.stageId) && st(a1.stageId) && st(a2.stageId)) {
        const A = { lat: a0.lat, lng: a0.lng, mx: st(a0.stageId).x, my: st(a0.stageId).y };
        const B = { lat: a1.lat, lng: a1.lng, mx: st(a1.stageId).x, my: st(a1.stageId).y };
        const C = { lat: a2.lat, lng: a2.lng, mx: st(a2.stageId).x, my: st(a2.stageId).y };
        const det = A.lat*(B.lng-C.lng) - A.lng*(B.lat-C.lat) + (B.lat*C.lng - C.lat*B.lng);
        if (Math.abs(det) > 1e-12) {
          const sol = (v1, v2, v3) => [
            (v1*(B.lng-C.lng) - A.lng*(v2-v3) + (C.lng*v2 - B.lng*v3)) / det,
            (A.lat*(v2-v3) - v1*(B.lat-C.lat) + (B.lat*v3 - C.lat*v2)) / det,
            (A.lat*(B.lng*v3-C.lng*v2) - A.lng*(B.lat*v3-C.lat*v2) + v1*(B.lat*C.lng-C.lat*B.lng)) / det];
          const X = sol(A.mx, B.mx, C.mx), Y = sol(A.my, B.my, C.my);
          corroborated = an.slice(3).some(a => {
            if (!EVIDENCE_SRC.has(a.src)) return false;
            const s = st(a.stageId); if (!s) return false;
            const g = _mToGps(X, Y, s.x, s.y); if (!g) return false;
            return _hav(a.lat, a.lng, g.lat, g.lng) <= REGISTRATION_TOL_M;
          });
        }
      }
      return { id: f.config.id, sourced: provenance && corroborated };
    });

  // ── Anchors must fall inside the real venue ──────────────────────────────
  // Not circular: `venue.footprint` is surveyed geometry (OSM), so this can
  // only pass if the anchors are genuinely in the right place. A festival
  // listed below is a KNOWN, MEASURED defect awaiting ground truth, not a
  // bypass — deleting the entry is the one-line change once it is resolved.
  //
  // A waiver names the EXACT anchors it excuses, never the festival. The
  // first version waived by festival id, which quietly meant "edc-lv may
  // have any anchors anywhere": a fourth stage drifting out of the oval, or
  // one of the six good ones going bad in a later edit, would have printed
  // the same reassuring PENDING line. A waiver that grows to cover new
  // breakage is not a waiver, it is a disabled gate. So the set is closed in
  // both directions — an unlisted anchor outside the venue is still fatal,
  // and a listed anchor that has come back INSIDE fails too, because a
  // waiver outliving its defect is how a repo ends up carrying excuses for
  // bugs it already fixed.
  //
  // Not switched to a wider `festivalBounds` polygon: no surveyed bounds for
  // the EDC build exist, so any polygon drawn big enough to contain these
  // three would be sized FROM the anchors it is meant to test — the same
  // derive-then-assert circularity that let the main stage sit on the track
  // banking for months. A gate you widen until it passes tests nothing.
  const ANCHORS_PENDING_GROUND_TRUTH = {
    // Empty since 2026-12-29. EDC LV was here (kinetic, cosmic, bionic outside
    // the oval) until its positions came from the official map's fit to the
    // speedway instead of three poster reads; all nine are inside now.
  };
  const inside = (lat, lng, poly) => {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [yi, xi] = poly[i], [yj, xj] = poly[j];
      if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  // OSM park boundaries, verify-only (SPEC-192 ws2, 2026-11-11). For a
  // festival with measured anchors but no surveyed festival footprint, the
  // park the festival is held in is still a real, sourced outline, and an
  // anchor outside it is wrong. Deliberately NOT venue.footprint: the app
  // reads that for the opening camera, the offline pack and the 3D mask, and
  // a park is bigger than the grounds (Zilker is 397 acres; ACL uses a
  // corner). The app never loads this file. See its _about.
  const PARK_BOUNDARIES = JSON.parse(readFileSync(join(ROOT, "map-sources", "osm-park-boundaries.json"), "utf8")).boundaries;
  const parkUsed = new Set();
  console.log("▸ Venue footprint gate — anchors must fall inside the real venue");
  let fpHard = 0, fpChecked = 0, fpWaived = 0, fpArmed = 0, fpUnbounded = 0, fpReal = 0;
  for (const f of REG) {
    const cfg = f.config, poly = cfg.venue?.footprint;
    const an = cfg.gpsAnchors || [];
    // Arming must be VISIBLE (Instinct ruling, 2026-09-06). These two states
    // used to `continue` silently, so a festival that had armed the gate but
    // never measured anything, and a festival whose anchors no polygon can
    // bound, both read exactly like a festival that passed. That is the same
    // blind-spot class as the `available === true` gap and as the residuals
    // gap before it: the audit looked clean because it was not looking.
    // Both states are REPORTED, neither FAILS — declaring one half of the
    // pair is a legitimate waypoint, it just must not masquerade as done.
    if (poly?.length && !an.length) {
      // mapMode "real" draws actual basemap tiles, so it needs no anchors by
      // design and is not "unmeasured" in any meaningful sense. Counting it
      // alongside a festival that genuinely has not been surveyed would
      // overstate the problem, which is its own kind of dishonest report.
      if (cfg.mapMode === "real") {
        fpReal++;
        console.log(`  ·  ${cfg.id.padEnd(22)} footprint declared (${poly.length} vertices) — real basemap, no anchors needed`);
      } else {
        fpArmed++;
        console.log(`  ·  ${cfg.id.padEnd(22)} footprint declared (${poly.length} vertices), 0 anchors — ARMED, unmeasured`);
        console.log(`     layout only — no registration until the flip adds anchors`);
      }
      continue;
    }
    // An ESTIMATED footprint (`venue.footprintInferred`) is not a survey: one
    // drawn around the anchors would pass them by construction (#326 review).
    // It guards nothing, so the anchors read as unguarded, never as checked.
    if (poly?.length && an.length && cfg.venue?.footprintInferred) {
      fpUnbounded++;
      console.log(`  ·  ${cfg.id.padEnd(22)} ${an.length} anchor(s), footprint INFERRED (not surveyed) — UNGUARDED by this gate`);
      continue;
    }
    if (!poly?.length && an.length && PARK_BOUNDARIES[cfg.id]) {
      const pb = PARK_BOUNDARIES[cfg.id];
      parkUsed.add(cfg.id);
      // A park OSM splits into parcels (Grant Park: 20, cut by the interior
      // streets the festival closes) is `rings` + `streetToleranceM`: an
      // anchor passes inside any parcel, or within that many metres of one.
      // The tolerance is capped and must say why, and every anchor that
      // passes only by it is NAMED, so it can never hide a typo silently.
      const rings = pb.rings || [pb.ring];
      const tol = pb.rings ? pb.streetToleranceM : 0;
      if (pb.rings && !(tol > 0 && tol <= 25 && typeof pb.toleranceWhy === "string" && pb.toleranceWhy.length > 40)) {
        fpHard++;
        console.log(`  ✗  ${cfg.id.padEnd(22)} multi-parcel park needs streetToleranceM in (0, 25] and a toleranceWhy`);
        continue;
      }
      const edgeM = (lat, lng, ring) => {
        const kx = 111320 * Math.cos(lat * Math.PI / 180), ky = 110540;
        let best = Infinity;
        for (let i = 0; i < ring.length - 1; i++) {
          const ax = (ring[i][1] - lng) * kx, ay = (ring[i][0] - lat) * ky, bx = (ring[i + 1][1] - lng) * kx, by = (ring[i + 1][0] - lat) * ky;
          const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy;
          const t = L ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L)) : 0;
          best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
        }
        return best;
      };
      const viaTol = [], outPark = [];
      for (const a of an) {
        if (rings.some(r => inside(a.lat, a.lng, r))) continue;
        const d = tol ? Math.min(...rings.map(r => edgeM(a.lat, a.lng, r))) : Infinity;
        if (d <= tol) viaTol.push(`${a.stageId} ${Math.round(d)} m`); else outPark.push(a.stageId);
      }
      fpChecked++;
      if (outPark.length) {
        fpHard++;
        console.log(`  ✗  ${cfg.id.padEnd(22)} ${outPark.length}/${an.length} anchor(s) OUTSIDE ${pb.name} (OSM ${pb.osm}): ${outPark.join(", ")}`);
      } else {
        console.log(`  ok ${cfg.id.padEnd(22)} all ${an.length} anchors inside ${pb.name} (OSM ${pb.osm}) — park boundary, not a festival footprint`);
        if (viaTol.length) console.log(`     ${viaTol.length} on an interior street, within ${tol} m of a parcel: ${viaTol.join(", ")}`);
      }
      continue;
    }
    if (!poly?.length && an.length) {
      fpUnbounded++;
      console.log(`  ·  ${cfg.id.padEnd(22)} ${an.length} anchor(s), NO footprint — UNGUARDED by this gate`);
      continue;
    }
    if (!poly?.length || !an.length) continue;
    fpChecked++;
    const out = an.filter(a => !inside(a.lat, a.lng, poly)).map(a => a.stageId);
    const waiver = ANCHORS_PENDING_GROUND_TRUTH[cfg.id];
    const excused = new Set(waiver?.stageIds || []);
    // Anchors outside the venue that NO waiver covers — the real finding.
    const unexcused = out.filter(id => !excused.has(id));
    // Anchors a waiver still excuses that are no longer outside — the waiver
    // has outlived the defect and must shrink.
    const stale = (waiver?.stageIds || []).filter(id => !out.includes(id));

    if (!out.length && !waiver) { console.log(`  ok ${cfg.id.padEnd(22)} all ${an.length} anchors inside`); continue; }

    // A pending waiver carries a re-check date, and the date is the
    // mechanism: without one it is a warning nobody reads (see the
    // REGISTRATION_WAIVERS comment above).
    if (waiver && !/^\d{4}-\d{2}-\d{2}$/.test(waiver.recheckBy || "")) {
      fpHard++;
      console.log(`  ✗  ${cfg.id.padEnd(22)} pending waiver has no recheckBy date (YYYY-MM-DD)`);
      continue;
    }
    if (waiver && waiver.recheckBy <= TODAY) {
      fpHard++;
      console.log(`  ✗  ${cfg.id.padEnd(22)} pending waiver EXPIRED ${waiver.recheckBy} (today ${TODAY}) — re-measure ${waiver.stageIds.join(", ")} or re-date it deliberately`);
      continue;
    }
    if (waiver && !unexcused.length && !stale.length) {
      fpWaived++;
      console.log(`  !  ${cfg.id.padEnd(22)} ${out.length}/${an.length} OUTSIDE (${out.join(", ")}) — PENDING, re-check by ${waiver.recheckBy}`);
      console.log(`     ${waiver.note}`);
    } else if (waiver && stale.length) {
      fpHard++;
      console.log(`  ✗  ${cfg.id.padEnd(22)} waiver is STALE — ${stale.join(", ")} now inside the venue`);
      console.log(`     Drop ${stale.map(s => `"${s}"`).join(", ")} from ANCHORS_PENDING_GROUND_TRUTH["${cfg.id}"].stageIds.`);
    } else if (waiver) {
      fpHard++;
      console.log(`  ✗  ${cfg.id.padEnd(22)} ${unexcused.length} UNWAIVED anchor(s) outside (${unexcused.join(", ")})`);
      console.log(`     The waiver covers ${[...excused].join(", ")} only. Measure these, do not extend the waiver.`);
    } else {
      // HARD regardless of `available` (Instinct ruling, 2026-09-06). This
      // branch used to warn-and-pass for a gated festival, which inverted the
      // whole point of the pre-flip lane: a basis authored weeks out surfaced
      // as a warning, and the hard failure landed in flip week when there is
      // no time to re-survey. Proven by experiment before the change — an
      // anchor 11 km outside Glen Helen on gated Nocturnal printed `— gated`
      // and verify still exited 0.
      //
      // Declaring BOTH a footprint and anchors is the opt-in: a festival with
      // no footprint yet, or no anchors yet, still `continue`s above. So this
      // cannot fail a festival that has not claimed to be georeferenced.
      fpHard++;
      const when = f.available ? "" : " (gated — fix before the flip, not during)";
      console.log(`  ✗  ${cfg.id.padEnd(22)} ${out.length}/${an.length} OUTSIDE (${out.join(", ")})${when}`);
    }
  }
  if (!fpChecked && !fpArmed && !fpUnbounded && !fpReal) console.log("  (no festival declares venue.footprint yet)");
  for (const id of Object.keys(PARK_BOUNDARIES)) {
    if (!parkUsed.has(id)) {
      console.log(`  ✗  ${id.padEnd(22)} park boundary is STALE — the festival is gone, has a surveyed footprint now, or has no anchors. Remove it from map-sources/osm-park-boundaries.json.`);
      fpHard++;
    }
  }
  if (fpHard) fail(`${fpHard} festival(s) failed the venue footprint gate — see above`);
  if (fpWaived) console.log(`  ${fpWaived} festival(s) waived pending ground truth — see notes above`);
  if (fpReal) console.log(`  ${fpReal} festival(s) on a real basemap — anchors not applicable`);
  if (fpArmed) console.log(`  ${fpArmed} festival(s) ARMED but unmeasured — the gate cannot vouch for them`);
  if (fpUnbounded) console.log(`  ${fpUnbounded} festival(s) carry anchors no footprint bounds — this gate is silent on them`);
  console.log(`  ✓ ${fpChecked} festival(s) actually checked against a real venue polygon`);

  // ── Layout-only gate ─────────────────────────────────────────────────────
  // Instinct ruling, 2026-09-06: layout-only is the DEFAULT posture for a
  // gated festival. No new poster-class anchors pre-flip — while provenance
  // stays FAIL the readouts are withheld either way, so they buy nothing and
  // cost a basis that later has to be argued with. Lost Lands is the case
  // that earned this: seven `prov` anchors that failed three independent
  // checks and had to be deleted, not adjusted.
  //
  // Recorded as a gate rather than a comment because a comment is exactly
  // what the next flip session will not read. EDC Orlando is grandfathered:
  // its five poster anchors are already authored and internally consistent
  // (3 m / 7 m off their own affine), so they stand as the calibration set
  // for whenever a real osm/crowd source lands. That is the last batch.
  const LAYOUT_ONLY_GRANDFATHERED = new Set(["edc-orlando-2026"]);
  const LO_EVIDENCE = EVIDENCE_SRC;
  console.log("▸ Layout-only gate — no new poster-class anchors on a gated festival");
  let loHard = 0, loOk = 0;
  for (const f of REG) {
    if (f.available === true) continue;              // live festivals are out of scope
    const cfg = f.config, an = cfg.gpsAnchors || [];
    if (!an.length) { loOk++; continue; }            // layout only — the default, silently fine
    const weak = an.filter(a => !LO_EVIDENCE.has(a.src)).map(a => `${a.stageId}(${a.src})`);
    if (!weak.length) {
      loOk++;
      console.log(`  ok ${cfg.id.padEnd(22)} ${an.length} anchor(s), all evidence-class`);
    } else if (LAYOUT_ONLY_GRANDFATHERED.has(cfg.id)) {
      loOk++;
      console.log(`  ok ${cfg.id.padEnd(22)} ${weak.length} poster-class anchor(s) — GRANDFATHERED calibration set`);
    } else {
      loHard++;
      console.log(`  ✗  ${cfg.id.padEnd(22)} ${weak.length} new poster-class anchor(s): ${weak.join(", ")}`);
      console.log(`     Gated festivals are layout-only. Delete these, or land an osm/crowd source first.`);
    }
  }
  if (loHard) fail(`${loHard} gated festival(s) carry poster-class anchors — see above`);
  console.log(`  ✓ ${loOk} gated festival(s) hold the layout-only default`);

  // ── Crowd-anchor gate ────────────────────────────────────────────────────
  // crowdAnchors are MEASURED positions, so unlike gpsAnchors there is no
  // waiver here and none should ever be added: a crowd centroid that falls
  // outside the venue is not "pending ground truth", it is wrong.
  //
  // Honest about what this can and cannot prove. n >= 3, spread < 100 m, and
  // in-venue are CHECKED. The third shipping condition — exactly one
  // saved/attended set live in the window — is NOT checkable here: it depends
  // on the replay's schedule window, and the neon/quantum blend rejected this
  // round (n=4, tight spread) would pass a pure n/spread test. So it is
  // carried as an explicit attestation, `soleSetInWindow: true`, and the gate
  // refuses any anchor that omits it. That does not verify the claim — it
  // forces someone to make it, which is what stops a future batch script from
  // dumping centroids in silently. cosmic (n=1) IS caught mechanically.
  console.log("▸ Crowd-anchor gate — measured anchors, no waivers");
  let caHard = 0, caTotal = 0, caFest = 0;
  for (const f of REG) {
    const cfg = f.config, poly = cfg.venue?.footprint;
    const ca = cfg.crowdAnchors || [];
    if (!ca.length) continue;
    caFest++;
    const stages = DS[cfg.id]?.stages || [];
    for (const a of ca) {
      caTotal++;
      const problems = [];
      if (stages.length && !stages.some(s => s.id === a.stageId)) problems.push("unknown stageId");
      if (!(typeof a.n === "number" && a.n >= 3)) problems.push(`n=${a.n} (need >= 3)`);
      if (!(typeof a.spreadM === "number" && a.spreadM < 100)) problems.push(`spreadM=${a.spreadM} (need < 100)`);
      if (!a.measuredAt || !a.source) problems.push("missing provenance (measuredAt/source)");
      if (a.soleSetInWindow !== true) problems.push("missing soleSetInWindow attestation (blend check)");
      if (poly?.length && !inside(a.lat, a.lng, poly)) problems.push("OUTSIDE the venue footprint");
      if (problems.length) {
        caHard++;
        console.log(`  ✗  ${cfg.id}/${a.stageId} — ${problems.join("; ")}`);
      } else {
        console.log(`  ok ${cfg.id.padEnd(16)} ${String(a.stageId).padEnd(9)} n=${String(a.n).padEnd(3)} nights=${a.nights} spread=${a.spreadM}m  ${a.source}`);
      }
    }
  }
  if (!caFest) console.log("  (no festival declares crowdAnchors yet)");
  if (caHard) fail(`${caHard} crowd anchor(s) violate the shipping rule (n >= 3, spread < 100 m, in-venue, soleSetInWindow attested)`);
  if (caTotal) console.log(`  ✓ ${caTotal} crowd anchor(s) across ${caFest} festival(s) — all measured, all in-venue`);
}

// ── 1c. Distance-readout suppression ───────────────────────────────────────
// The gate above establishes WHICH festivals have an unsourced registration.
// This one establishes that the app then declines to quote distances on them,
// which is the half a user actually experiences. Without it the two can drift:
// someone re-sources a basis, or adds a fourth walk readout that formats
// lo/hi itself, and the data says one thing while the screen says another.
//
// It runs the REAL compiled build/map.js against the REAL festival config in
// a vm, and checks both directions per festival — suppressed for a live
// position on an unsourced grid, and NOT suppressed anywhere else, because a
// gate that only ever asserts absence would pass just as happily if the whole
// map went blank.
{
  const vm = await import("node:vm");
  const load = (fid) => {
    const store = { active_festival_id: fid, active_festival_explicit: "1" };
    const noop = () => {};
    const ctx = {
      console: { log: noop, warn: noop, error: noop }, Date, Math, JSON, Object, Array,
      String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite,
      setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
      fetch: () => new Promise(noop), URLSearchParams, location: { search: "" },
      localStorage: { getItem: k => (k in store ? store[k] : null),
                      setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
      navigator: { userAgent: "node", geolocation: {} },
      document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} },
                  createElement: () => ({ style: {}, setAttribute: noop }), getElementById: () => null,
                  querySelector: () => null, head: { appendChild: noop } },
      React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
      ReactDOM: { createRoot: () => ({ render: noop }) },
    };
    ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
    ctx.window.addEventListener = noop; ctx.window.removeEventListener = noop;
    ctx.window.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
    vm.createContext(ctx);
    const mods = execFileSync("git", ["ls-files", "data/festivals/*.js"], { cwd: ROOT })
      .toString().trim().split("\n").filter(Boolean)
      .map(f => readFileSync(join(ROOT, f), "utf8")).join("\n");
    vm.runInContext(mods, ctx);
    vm.runInContext(readFileSync(join(ROOT, "build/data.js"), "utf8"), ctx);
    vm.runInContext(readFileSync(join(ROOT, "build/map.js"), "utf8"), ctx);
    vm.runInContext(readFileSync(join(ROOT, "build/survey.js"), "utf8"), ctx);
    return ctx;
  };

  console.log("▸ Distance-readout gate — no metres or minutes off an unsourced grid");
  let rdHard = 0, rdChecked = 0;
  for (const f of REG_LIVE) {
    const c = load(f.id);
    if (c.MAP_REGISTRATION_TOL_M !== REGISTRATION_TOL_M) {
      fail(`map.jsx MAP_REGISTRATION_TOL_M=${c.MAP_REGISTRATION_TOL_M} but verify.mjs uses ${REGISTRATION_TOL_M} — one number, two copies, already drifted`);
    }
    const sourced = c.MAP_REGISTRATION_SOURCED;
    if (sourced !== f.sourced) {
      console.log(`  ✗  ${f.id} — map.jsx says registration sourced=${sourced}, the anchor data says ${f.sourced}`);
      rdHard++; continue;
    }
    const stage = (c.STAGES || [])[1];
    if (!stage) continue;
    rdChecked++;
    const d = Math.hypot(stage.x - 50, stage.y - 50);
    const demo = { x: 50, y: 50 };
    const live = { x: 50, y: 50, live: true };
    const probes = {
      walk:   a => c.walkMinsLabel(c.computeWalkRange(a, stage, d, "22:00")) != null,
      mins:   a => c.distToMins(d, a) != null,
      away:   a => c.minsAwaySuffix(d, a) !== "",
      metres: a => c.gridDistMeters(50, 50, stage.x, stage.y, a) != null,
    };
    const bad = [];
    for (const [name, probe] of Object.entries(probes)) {
      // ⛔ NO DEMO EXCEPTION. This gate used to REQUIRE the demo avatar to keep
      // its numbers, on the reasoning that a simulation may simulate. That was
      // wrong, and it was wrong in the direction that reaches a real person: a
      // PLANNING view has no GPS by definition, so the demo branch is the one
      // an attendee actually reads while building their night days before the
      // gates open. Blind ACL was handing out grid-derived minutes there the
      // whole time. The predicate is asked about the FESTIVAL now, in every
      // state, so demo and live must give the same answer.
      if (probe(demo) !== sourced) {
        bad.push(sourced ? `${name} suppressed for the DEMO avatar on a SOURCED map`
                         : `${name} still quoted for a DEMO avatar on unverified geometry`);
      }
      if (probe(live) !== sourced) {
        bad.push(sourced ? `${name} suppressed on a SOURCED map` : `${name} still quoted from a LIVE position`);
      }
    }
    if (bad.length) { rdHard++; console.log(`  ✗  ${f.id} — ${bad.join("; ")}`); }
    else console.log(`  ok ${f.id.padEnd(22)} ${sourced ? "sourced — readouts quoted" : "unsourced — 4/4 readouts withheld from a live position"}`);
  }
  if (rdHard) fail(`${rdHard} festival(s) quote distances they cannot support — see above`);
  // A LIVE festival with a stage grid but FEWER THAN 3 ANCHORS never enters
  // REG_LIVE, so the loop above skips it in silence. hard-summer-2026 is the
  // first such config: available, seven registered stage x/y read off the
  // official patron map, zero gpsAnchors. It is structurally safe — with no
  // affine there is nothing for the app to quote a distance FROM — but
  // "structurally safe" and "not looked at" print identically when the row
  // is simply absent, which is the blind spot the arming rulings closed on
  // the footprint gate. So say it out loud.
  // "Structurally safe" is a claim, so PROVE it rather than print it: run the
  // same four probes from a LIVE position and require all four to withhold.
  for (const f of REG_GRID_NO_AFFINE) {
    const c = load(f.id);
    const stage = (c.STAGES || []).find(st => typeof st.x === "number");
    if (!stage) continue;
    const d = Math.hypot(stage.x - 50, stage.y - 50);
    const live = { x: 50, y: 50, live: true };
    const quoted = [];
    if (c.walkMinsLabel(c.computeWalkRange(live, stage, d, "22:00")) != null) quoted.push("walk");
    if (c.distToMins(d, live) != null)                                        quoted.push("mins");
    if (c.minsAwaySuffix(d, live) !== "")                                     quoted.push("away");
    if (c.gridDistMeters(50, 50, stage.x, stage.y, live) != null)             quoted.push("metres");
    if (quoted.length) {
      rdHard++;
      console.log(`  ✗  ${f.id.padEnd(22)} ${f.anchors} anchor(s) and NO affine, yet quotes ${quoted.join(", ")} from a live position`);
    } else {
      console.log(`  ok ${f.id.padEnd(22)} grid, ${f.anchors} anchor(s), no affine — 4/4 readouts withheld`);
    }
  }
  if (rdHard) fail(`${rdHard} festival(s) quote distances they cannot support — see above`);
  console.log(`  ✓ ${rdChecked} live festival(s): every grid readout matches its registration provenance`);
  if (REG_GRID_NO_AFFINE.length)
    console.log(`  ✓ ${REG_GRID_NO_AFFINE.length} more carry a layout grid with no affine — checked, not assumed`);

  // ── The FOURTH walk readout ────────────────────────────────────────────
  // The gate above guards map.jsx, which asks readoutHonest() before it
  // quotes anything. home.jsx had its own walk readout that asked nothing:
  // stageWalkMinutes() fell through to `hypot(x, y) * 0.4` on the STAGE GRID
  // for every pair outside its hand-measured EDC table — 12 of the 13
  // festivals with stages. ACL shipped "amex → beatbox = 29 min" and a
  // LEAVE BY time off poster pixels, to a phone standing in Zilker Park.
  //
  // That is precisely the drift this gate's own header predicted: "someone
  // adds a fourth walk readout that formats lo/hi itself, and the data says
  // one thing while the screen says another." So the rule is now enforced at
  // the source: a stage-to-stage minute count comes from a MEASURED table or
  // it does not exist. Coordinate arithmetic inside that function is banned.
  console.log("▸ Walk-readout gate — stage minutes come from a measured table or not at all");
  {
    // ⚠ These read the COMPILED build, not the .jsx sources, and that is
    // deliberate. compile.mjs transforms with `comments: false`, so the build
    // carries code and no prose. Grepping the source instead made this gate
    // fail on its OWN comment — the paragraph in map.jsx that records why the
    // `dist * 0.4` fallback must never come back quotes the expression, and a
    // gate that greps prose cannot tell an explanation from a regression. The
    // only way to go green would have been to DELETE the documentation, which
    // is precisely backwards. The build is also what actually ships, and the
    // precompile gate above already guarantees it is not stale.
    const hbuild = readFileSync(join(ROOT, "build/home.js"), "utf8");
    const COORD = /Math\.hypot|Math\.sqrt/;
    // Whole-file, not just the one function: the bug this gate exists for was
    // a SECOND readout growing in a different place, so checking only
    // stageWalkMinutes would repeat the mistake that let it through twice.
    // home.jsx has no legitimate coordinate arithmetic at all (measured: zero
    // occurrences), so the broad net costs nothing and catches the next one.
    if (COORD.test(hbuild)) {
      fail("home.jsx derives a distance from stage COORDINATES (Math.hypot/Math.sqrt). " +
           "Those x/y are art, not a survey (#97) — home.jsx has no honest use for them. " +
           "A stage-to-stage minute comes from a MEASURED table or it does not exist.");
    }
    const fn = /function stageWalkMinutes\s*\([^)]*\)\s*\{([\s\S]*?)\n\}/.exec(hbuild);
    if (!fn) fail("build/home.js: stageWalkMinutes() not found — the walk-readout gate cannot check what it cannot see");
    if (!/WALK_TABLE_FESTIVAL_ID/.test(fn[1])) {
      fail("home.jsx stageWalkMinutes() does not check WHICH festival is asking. " +
           "The table is keyed by BARE stage id and EDC Orlando reuses four of them, " +
           "so an unguarded lookup quotes Las Vegas minutes in Tinker Field.");
    }
    // The route line in TopDownMap had its OWN copy of the fabrication and
    // this gate could not see it, because the gate only ever read one
    // function in one file. `dist * 0.4` is that fallback's signature.
    const mbuild = readFileSync(join(ROOT, "build/map.js"), "utf8");
    if (/dist\s*\*\s*0\.4/.test(mbuild)) {
      fail("map.jsx converts a GRID DISTANCE straight into minutes (`dist * 0.4`). " +
           "That constant was measured at EDC Las Vegas and the coordinates are art (#97). " +
           "Send the readout through computeWalkRange()/walkMinsLabel() like every other one.");
    }

    // ── Behaviour, not source text ──────────────────────────────────────
    // The static half above is why the first two attempts at this gate
    // passed a build that still fabricated: a regex over one function body
    // cannot see a table keyed by BARE stage id being read on a festival it
    // never measured. EDC Orlando reuses kinetic/circuit/neon/stereo, which
    // is 6 colliding pairs of Las Vegas Motor Speedway minutes waiting to
    // land in Tinker Field.
    //
    // It also cannot be checked through the live registry: getActiveFestivalId
    // requires `.available`, so a gated festival can NEVER be made active and
    // every live-festival probe skips the one festival that actually collides.
    // So walk _DATA_SETS, which holds gated festivals too, and pass the id in.
    const vmw = await import("node:vm");
    const loadW = (fid) => {
      const store = { active_festival_id: fid, active_festival_explicit: "1" };
      const noop = () => {};
      const ctx = {
        console: { log: noop, warn: noop, error: noop }, Date, Math, JSON, Object, Array,
        String, Number, Boolean, Set, Map, isNaN, parseInt, parseFloat, isFinite,
        setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop,
        fetch: () => new Promise(noop), URLSearchParams, location: { search: "" },
        localStorage: { getItem: k => (k in store ? store[k] : null),
                        setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        navigator: { userAgent: "node", geolocation: {} },
        document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} },
                    createElement: () => ({ style: {}, setAttribute: noop }), getElementById: () => null,
                    querySelector: () => null, head: { appendChild: noop } },
        React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
        ReactDOM: { createRoot: () => ({ render: noop }) },
      };
      ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
      ctx.window.addEventListener = noop; ctx.window.removeEventListener = noop;
      ctx.window.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
      vmw.createContext(ctx);
      const wmods = execFileSync("git", ["ls-files", "data/festivals/*.js"], { cwd: ROOT })
        .toString().trim().split("\n").filter(Boolean)
        .map(f => readFileSync(join(ROOT, f), "utf8")).join("\n");
      vmw.runInContext(wmods, ctx);
      // index.html order: data → … → home → map.
      vmw.runInContext(readFileSync(join(ROOT, "build/data.js"), "utf8"), ctx);
      vmw.runInContext(readFileSync(join(ROOT, "build/home.js"), "utf8"), ctx);
      vmw.runInContext(readFileSync(join(ROOT, "build/map.js"), "utf8"), ctx);
      return ctx;
    };

    const wc = loadW("edc-lv-2026");
    const TABLE_FID = wc.WALK_TABLE_FESTIVAL_ID;
    if (!TABLE_FID) fail("data.jsx must export WALK_TABLE_FESTIVAL_ID — the walk tables are one festival's measurements and nothing says which");
    if (typeof wc.stageWalkMinutes !== "function") fail("home.jsx stageWalkMinutes() is not reachable from the compiled build — this gate would silently check nothing");
    const WDS = wc._DATA_SETS || {};
    if (!Object.keys(WDS).length) fail("_DATA_SETS is empty in the vm — the walk gate cannot enumerate festivals");

    if (typeof wc.geometryVerifiedFor !== "function") {
      fail("map.jsx must export geometryVerifiedFor(festivalId) — one predicate governs every numeric distance claim");
    }
    let wBad = 0, wFests = 0, wPairs = 0;
    for (const [fid, ds] of Object.entries(WDS)) {
      const ids = (ds.stages || []).map(s => s.id);
      if (ids.length < 2) continue;
      wFests++;
      const bad = [];
      const verified = wc.geometryVerifiedFor(fid);
      for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
          wPairs++;
          const m = wc.stageWalkMinutes(ids[i], ids[j], fid);
          // Festival IDENTITY is not evidence. A measured table says somebody
          // walked it; only the predicate says the geometry was checked.
          if (!verified && m != null && m !== 0) bad.push(`${ids[i]}~${ids[j]}=${m}min`);
        }
      }
      if (bad.length) {
        wBad++;
        console.log(`  ✗  ${fid.padEnd(26)} quotes minutes on UNVERIFIED geometry: ${bad.slice(0, 6).join(", ")}${bad.length > 6 ? ` +${bad.length - 6} more` : ""}`);
      } else {
        console.log(`  ok ${fid.padEnd(26)} ${String(ids.length).padStart(2)} stages — ${verified ? "geometry verified, minutes allowed" : "blind, no minutes in any state"}`);
      }
    }
    if (wBad) {
      fail(`${wBad} festival(s) quote walk minutes on geometry nobody verified — see above. ` +
           `One predicate governs every numeric distance claim: geometryVerifiedFor(festivalId), ` +
           `asked per festival and never about the avatar.`);
    }
    console.log(`  ✓ ${wFests} festival(s), ${wPairs} stage pair(s) — no minutes on unverified geometry, gated festivals included`);

    // ── POSITIVE CONTROL ──────────────────────────────────────────────
    // Every row above is a silence, and a gate that can only assert silence
    // would pass just as happily if the feature had been deleted outright. So
    // flip the predicate's memo for the one festival that actually HAS a
    // measured table, prove the minutes come back, and prove the flip was
    // undone — otherwise every later gate in this run would be reading a
    // doctored predicate.
    //
    // ⚠ This comment used to open "NO festival in the fleet is verified
    // today". Measured false on 2026-09-17: geometryVerifiedFor() is TRUE for
    // summerfest-2026, lollapalooza-2026 and outside-lands-2026. The control
    // still has to synthesise its subject, but for a narrower reason — those
    // three carry no measured walk table (0 of 45, 36 and 21 pairs) while
    // edc-lv-2026 has all 36 and is blind. Verified geometry and a measured
    // table are separate properties and nothing has both yet, which is also
    // why `before` is asserted false below rather than assumed: the day a
    // verified festival gains a table, that assertion is what tells us to
    // re-point the control instead of silently testing nothing.
    {
      const lvIds = ((WDS[TABLE_FID] || {}).stages || []).map(s => s.id);
      const countPairs = () => {
        let n = 0;
        for (let i = 0; i < lvIds.length; i++)
          for (let j = i + 1; j < lvIds.length; j++)
            if (wc.stageWalkMinutes(lvIds[i], lvIds[j], TABLE_FID) != null) n++;
        return n;
      };
      const before = wc.geometryVerifiedFor(TABLE_FID);
      if (before) fail(`${TABLE_FID} reports VERIFIED geometry — this control assumes it is blind; re-point the control`);
      wc._geomVerifiedMemo[TABLE_FID] = true;
      const back = countPairs();
      wc._geomVerifiedMemo[TABLE_FID] = before;
      if (back !== 36) {
        fail(`Walk-readout control: with ${TABLE_FID} marked verified the measured table must quote all 36 pairs, got ${back}. ` +
             `Without this the gate cannot tell "correctly blind" from "the feature is dead".`);
      }
      if (countPairs() !== 0) fail("Walk-readout control: the memo did not restore — later gates would read a doctored predicate");
      console.log(`  ✓ control: marking ${TABLE_FID} verified restores all 36 measured pairs; blind restored after`);
    }
    console.log("  ✓ compiled build: no coordinate arithmetic in home.js, no `dist * 0.4` in map.js");
  }

  // ── The capture path must emit what the crowd-anchor gate accepts ──────
  // survey.jsx exists to produce crowdAnchors rows, and the gate above
  // decides whether a crowdAnchors row may ship. Those two rules living in
  // different files is how a founder gets to a festival, records three
  // stages, and finds out on the way home that the export is rejected. So
  // the tool's output is round-tripped through the gate's own conditions
  // here, on synthetic dwells, every run.
  console.log("▸ Survey export gate — captured anchors must satisfy the shipping rule");
  {
    const c = load(REG_LIVE[0] ? REG_LIVE[0].id : "acl-2026");
    const fid = c.FESTIVAL_CONFIG.id;
    const st = (c.STAGES || [])[0];
    const dwell = (stageId, n, spread, day) => ({
      festivalId: fid, stageId, soleSet: true, startedAt: Date.UTC(2026, 9, day, 20),
      samples: Array.from({ length: n }, (_, i) => ({
        lat: 30.2669 + Math.sin(i * 2.4) * spread, lng: -97.7729 + Math.cos(i * 2.4) * spread,
        acc: 8, ts: i,
      })),
    });
    const seed = (rows) => c.localStorage.setItem("plursky_survey_v1", JSON.stringify(rows));
    const bad = [];
    // Good dwell ships; the three ways of being unshippable do not.
    seed([dwell(st.id, 9, 0.00025, 9)]);
    const roll = c.surveyRollup(fid);
    if (!roll[0] || !roll[0].ok) bad.push("a clean 9-fix dwell was not shippable");
    for (const [why, rows] of [
      ["n<3",              [dwell(st.id, 2, 0.00025, 9)]],
      ["spread>=100m",     [dwell(st.id, 6, 0.0020, 9)]],
      ["unattested",       [{ ...dwell(st.id, 6, 0.00025, 9), soleSet: null }]],
    ]) {
      seed(rows);
      const r = c.surveyRollup(fid)[0];
      if (r && r.ok) bad.push(`${why} was allowed to ship`);
      if (c.surveyExportBlock(fid) !== "") bad.push(`${why} still produced an export block`);
    }
    // And the shipping row has to satisfy the crowd-anchor gate field for field.
    seed([dwell(st.id, 9, 0.00025, 9), dwell(st.id, 5, 0.00025, 10)]);
    const block = c.surveyExportBlock(fid);
    let rows = [];
    try { rows = vm.runInContext(`(function(){ return ({ ${block.replace(/^\s*\/\/.*$/gm, "")} }).crowdAnchors; })()`, c); }
    catch (e) { bad.push(`export block does not parse: ${e.message}`); }
    for (const a of rows) {
      if (!(c.STAGES || []).some(x => x.id === a.stageId)) bad.push("export names an unknown stageId");
      if (!(typeof a.n === "number" && a.n >= 3)) bad.push("export n < 3");
      if (!(typeof a.spreadM === "number" && a.spreadM < 100)) bad.push("export spreadM >= 100");
      if (!a.measuredAt || !a.source) bad.push("export missing measuredAt/source");
      if (a.soleSetInWindow !== true) bad.push("export missing the soleSetInWindow attestation");
      if (!(typeof a.lat === "number" && typeof a.lng === "number")) bad.push("export lat/lng not numeric");
    }
    if (rows.length && rows[0].nights !== 2) bad.push(`two dwells on different days gave nights=${rows[0].nights}`);
    if (bad.length) { bad.forEach(b => console.log(`  ✗  ${b}`)); fail(`survey export violates the crowd-anchor shipping rule`); }
    console.log(`  ✓ export round-trips the gate; n<3, spread>=100 m and an unanswered attestation each refuse to ship`);
  }
}

console.log("▸ ACL September30 stable-identity and source gate");
try { console.log(execFileSync(process.execPath, ["scripts/test-acl-september30.mjs"], {cwd:ROOT,encoding:"utf8"})); }
catch(e) { fail("ACL September30 regression: " + gateDetail(e)); }
console.log("▸ ACL programming readiness - independent event identities and source-only vendor map");
try {
  console.log(execFileSync(process.execPath, ["scripts/test-acl-programming-readiness.mjs"], { cwd: ROOT }).toString().trim());
} catch (e) { fail("ACL programming readiness: " + gateDetail(e)); }

if (process.argv.includes("--parse-only")) process.exit(0);

// ── 1z. Mixed-import toast regression ─────────────────────────────────────
{
  console.log("▸ Mixed-import toast gate — landed and failed files stay honest");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-import-toast.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`mixed-import regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-i. EDC photo import, end to end (#226) ───────────────────────────
// One EXIF-dated EDC LV photo imports from Me, tags Peggy Gou (n4) from its
// capture time, and shows under YOUR MOMENTS on her artist screen.
{
  console.log("▸ Photo import gate — EDC EXIF photo tags its set and shows on the artist");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-import.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`EDC photo import regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-v. Native picker video batch ──────────────────────────────────────
// Twenty clips land through the web input AND through the mocked PHPicker
// bridge one fetch at a time; a failed SAVE is not reported as unreadable.
// A mock, not iPhone evidence: real-device QA stays on the device lane.
for (const [script, label] of [
  ["scripts/test-video-batch-20.mjs", "20-video batch (web + native mock, one in flight)"],
  ["scripts/test-video-native-failures.mjs", "native read vs save failures"],
]) {
  console.log(`▸ Video import gate — ${label}`);
  try {
    const out = execFileSync(process.execPath, [script],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`${label} regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a. iPhone video GPS (QuickTime mdta) ───────────────────────────────
{
  console.log("▸ Video GPS gate — iPhone mdta location + accuracy reach the tagger");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-video-mdta.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`video mdta GPS regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a1. Song estimates: the moment's own festival, never EXACT ─────────
{
  console.log("▸ Song estimate gate — own festival, per-festival cache, zone-proof, tracklist cue is LIKELY");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-song-confidence.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`song estimate regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a1b. Set clock: measured clock re-places cues, fails closed ────────
{
  console.log("▸ Set clock gate — SYNCED only on the measured recording, away from cues, after 0:00");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-clock.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set clock regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a2. setlist.fm fallback fails closed ───────────────────────────────
// A setlist counts only on the requested festival's own day dates at a venue
// its own metadata names; no other festival's venue, no first-row default.
{
  console.log("▸ setlist.fm fallback gate — requested edition only, no setlists[0] default");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-setlist-fallback.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`setlist.fm fallback regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a2a. setlist 404s: only setlist.fm's own empty is cached ─────────────
// A missing or unavailable proxy route is a 404 too; it stays retryable.
{
  console.log("▸ setlist 404 gate — upstream no-result cached, route-missing retryable");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-setlist-404.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`setlist 404 regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a2b. Apple Music playlists use credited songs only ─────────────────
// The real createAppleMusicPlaylist against a stubbed Apple API: a song is
// used only when the catalog credits the act (or the moment's artist and
// title), an unmatched act is skipped and named, and every failure reason
// reaches the user as a sentence and the log as [plursky:applemusic].
{
  console.log("▸ Apple Music playlist gate — credited songs only, every failure has a reason");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-apple-music-playlist.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Apple Music playlist regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a2c. Attendance is festival-scoped ─────────────────────────────────
// Night keys are bare day numbers, so one shared map leaked every festival's
// night-N sets into every other's. Legacy rows migrate by artist id.
{
  console.log("▸ Attended scope gate — each festival reads only its own attendance");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-attended-scope.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`attended scope regression failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-a3. Capture-time trust answers with a boolean ──────────────────────
// "Is this a real festival capture time?" is a TRUST question, and it must not
// be answered with a festival identity nobody can justify. The old
// _anyFestivalNight walked _allDataSets() and returned {festivalId, night} from
// the FIRST claimant, which broke in two different directions:
//
//   · LATENT — 10 of the 53 night windows are claimed by two festivals running
//     the same weekend (lost-lands/nocturnal, lollapalooza/hard-summer,
//     crssd/portola). On those, "first wins" reports _DATA_SETS declaration
//     order as a fact. No caller read the id, so nothing was wrong on screen —
//     it was a wrong answer sitting in the return type waiting to be believed.
//   · LIVE — _allDataSets() filters to registry-`available`. Correct for
//     _resolveFestivalForPhoto, which ATTRIBUTES (a gated id strands a moment,
//     since getActiveFestivalId() also requires `available`); wrong for a trust
//     question, where availability is a UI concern. edc-orlando-2026 is gated
//     and is the only gated festival with a data module, so a genuine EDC
//     Orlando capture time was rejected as junk and the clip imported as
//     no-date.
//
// The gate gives the predicate a gated-only instant, an unclaimed instant, a
// two-festival instant and the active festival's own, and requires a boolean
// every time — so neither "trust nothing" nor "trust everything" can buy a
// pass, and no invented id can come back. It also asserts the old name is gone
// from source, because the point of the rename is that the mis-attribution path
// is unreachable rather than merely unused.
// Photo tagging respects a two-weekend festival (lane ruling 2026-09-23, #225):
// a weekend-2 photo gets its night and its weekend's acts, a weekend-1 photo
// never lands on a weekend-2-only act, and single-weekend festivals return
// exactly what main returned. Runs the compiled matcher.
{
  console.log("▸ Weekend photo-tag gate — ACL weekends resolve, wrong-weekend acts never match");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-weekend-photo-tag.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`weekend photo tagging failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Scan my weekend (v513): the photo-library scan asks only for festival
// nights, keeps every act-time asset, and tags it exactly as the EXIF path
// tags the same instant, with the library's GPS fix carried through.
{
  console.log("▸ Scan my weekend gate — night ranges, keep rules, same tags as EXIF");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-scan-my-weekend.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Scan my weekend failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Scan diagnostic (build 39): read-only, allowlisted, size-capped export of
// the moment store and every write, so a device can name the write that
// collapsed a scan. Never repairs.
{
  console.log("▸ Scan diagnostic gate — before snapshot, read-only, allowlist, size cap");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-scan-diagnostic.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Scan diagnostic failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Scan hours + confidence gate — set-time windows ±15 min, stage/off-venue GPS beats a saved guess, picker cancel");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-scan-hours-confidence.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Scan hours + confidence failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Multi-pass scan gate — real app, 3 scans, limited→full, failed exports retried, hand choices + cloud restore survive");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-scan-multi-pass.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 420000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Multi-pass scan failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Past-edition scan gate — real app, on-site photos only, filed under their edition, shown on its page, rescan adds nothing");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-past-edition-scan.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 420000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Past-edition scan failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Onboarding scan gate — a new user's first screen scans photos and videos; found → Memories imports, nothing found → next festival");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-onboarding-scan.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Onboarding scan failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Shazam reasons gate — library clips say why they failed, stale path retried from IndexedDB, never the mic");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-shazam-reasons.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Shazam reasons failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Tagger trusted-GPS gate — GPS names a stage only through the fix gate; Fix-it searches the clip's festival, stylized names folded");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-tagger-trusted-gps.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Tagger trusted-GPS failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Lightbox retag search — a III Points clip under ACL: real input, own-festival matches and stage labels, the pick shows the act");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-lightbox-retag-search.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Lightbox retag search failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Share-moment gate — poster first, 8 s prep cap, native sheet first, every failure has words");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-share-moment.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Share-moment failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Toast-over-modals gate — the share-failure toast is drawn above the open lightbox");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-toast-over-modals.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Toast-over-modals failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Error-toast duration gate — a share failure stays on screen long enough to read (f26)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-error-toast-duration.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Error-toast duration failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Paywall events — ship off, carry no identity, match their table (SPEC-183 E1)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-paywall-events.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Paywall events failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Plursky+ intent — locked surfaces open the paywall, benefit rows name only what ships (#115)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-plus-intent.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Plursky+ intent failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Sheet host — portalled sheets open in the app column, not across a desktop window");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-sheet-host.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Sheet host failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Moment tombstones — a moment deleted on one device stays deleted after sync (board M27)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-moment-tombstones.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Moment tombstones failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Cloud backup gate — a device merges the account's row before it writes over it");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-cloud-backup.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Cloud backup failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Cloud backup in the app — the account's saves arrive, a tap and an un-save reach it, then it goes quiet");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-cloud-backup-app.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Cloud backup in the app failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Share mark — plursky.com on exported cards reads at feed size (board M24)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-share-mark.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Share mark failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Promo-code redeem — offer-code entry ships off, fits the paywall row, re-reads the entitlement (SPEC-183 2b)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-promo-code-redeem.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Promo-code redeem failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ ACL W2 now-playing — real grid at real W2 times, W2 begins when its first day opens");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-acl-w2-now.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`ACL W2 now-playing failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Capture-time trust gate — boolean answer, gated festivals counted, no invented festival id");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-capture-time-trust.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`capture-time trust failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b. Spotify is read-only ────────────────────────────────────────────
// Spotify can't build playlists for Plursky: no playlist-modify scope is
// requested and no source writes to the Spotify Web API. Apple Music keeps its
// playlist builder, and the read scopes the listening import needs stay.
{
  console.log("▸ Spotify playlist write gate — one private playlist, nothing else written");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-no-spotify-playlist-write.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`spotify playlist write gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b0. Spotify's Developer Policy, the parts code can break ───────────
// What a Spotify review refuses an app for: their "Wrapped" name, songs or
// previews put to video, their numbers kept or turned into scores, more
// permissions than are used, and data that outlives a disconnect.
{
  console.log("▸ Spotify playlist gate — preview link, one private playlist, exact artists, permission, disconnect");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-spotify-playlist.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`spotify playlist gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Spotify policy gate — no Wrapped, no previews, no stats kept, smallest scopes, disconnect deletes");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-spotify-policy.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`spotify policy gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b1. Apple Music signs in natively in the iPhone app ────────────────
// Inside the app the MusicKit web sign-in can't post back to
// capacitor://localhost, so the AppleMusicNative plugin supplies both tokens.
// Every Apple Music call must carry the token the plugin returned, a restart
// must recover it without a prompt, and the web path must stay as it was.
{
  console.log("▸ Apple Music native gate — native tokens on every call, silent restart, web unchanged");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-apple-music-native.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`apple music native gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b1b. The taste playlist picks acts and songs by its rules ──────────
{
  console.log("▸ Taste mix gate — new acts near each favorite, no guessed names, best songs, order, a different mix next time");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-taste-mix.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`taste mix gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b2. Schedule Sync diff engine ──────────────────────────────────────
// diffSchedule reports each change kind exactly, TBA and null stages are
// values, DST nights resolve to the real instant, every live festival's
// bundled schedule diffs to zero against its committed feed, and replaying a
// diff is idempotent.
{
  console.log("▸ Schedule-diff gate — change kinds exact, DST-safe, bundle = feed, replay idempotent");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-schedule-diff.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`schedule diff engine failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Festival calendar gate — every .ics event = its page row, link iff file, mutants caught");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-ics.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival calendars failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b2a. Official set-times fetcher ────────────────────────────────────
// fetch-insomniac-settimes.mjs turns the official /lineup/set-times/day-N/
// pages into the importer's sheet. Its parser must drop the Full Schedule
// repeats, keep B2B billings whole, decode accents, and read the epochs as
// the printed wall clock (UTC), or a flip imports wrong times.
{
  console.log("▸ Set-times fetcher gate — official page markup → sheet rows");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-insomniac-settimes.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write("  " + out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set-times fetcher parser failed${detail ? ` — ${detail}` : ""}`);
  }
}

// SPEC-212 W2: the daily set-times watch (settimes-watch.yml). Its self-test
// serves the real fetcher a local site: 404 stays green, while published
// times, a site error and an unparsable page each turn it red. No network.
{
  console.log("▸ Set-times watch gate — pending stays green, published or broken turns red");
  try {
    const out = execFileSync(process.execPath, ["scripts/watch-settimes.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write("  " + out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set-times watch self-test failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The hourly festival watch (festival-watch.yml): reads official lineup and
// set-times pages and reports announcements and changes. Its self-test proves
// each verdict offline: an announcement, last year's lineup left up, a teaser,
// added and dropped names, a timetable going up and moving, and the cadence.
{
  console.log("▸ Festival watch gate — announcements, changes and last year's pages told apart");
  try {
    const out = execFileSync(process.execPath, ["scripts/festival-watch.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 120000 });
    process.stdout.write("  " + out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival watch self-test failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The daily live-site watchdog (site-watchdog.yml) walks every sitemap that
// robots.txt names on plursky.com. Its offline test serves it a local site:
// clean passes, and each planted defect (404, redirect, broken link or asset,
// noindex in a sitemap, canonical, title, description, og:image, icon) is caught.
{
  console.log("▸ Site watchdog gate — clean site passes, every planted defect is named");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-site-watchdog.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write("  " + out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`site watchdog test failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b3. Offline festival packs ─────────────────────────────────────────
// The saved area covers the radius, footprint and pan bounds; the style
// rewrite leaves nothing remote; the downloader and the pack:// protocol agree
// on every key; status none/ready/stale/over. (The network half is
// scripts/e2e-offline-packs.mjs, run by hand — it needs OpenFreeMap + unpkg.)
{
  console.log("▸ Offline-pack gate — area, style rewrite, key agreement, status");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-offline-packs.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`offline packs failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b3b. Real map draws raw GPS ────────────────────────────────────────
// With no affine (III Points: mapMode "real", no gpsAnchors) every fix used to
// collapse onto the venue centroid. The avatar, the meet pin and the route
// ends are placed from their own raw lat/lng; affine festivals unchanged. (The
// MapLibre walk is scripts/e2e-real-map-raw-gps.mjs, run by hand — network.)
{
  console.log("▸ Real-map raw GPS gate — live fixes and meet pins drawn where they are");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-real-map-raw-gps.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`real map raw GPS failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b3b2. SVG map: no live dot on unregistered art (#311) ──────────────
// With poster art and no gpsAnchors (Escape, Nocturnal, HARD Summer) gpsToMap()
// returns the grid centre for every fix, so a live fix was drawn mid-poster
// and labelled LIVE. The SVG map now draws no "you" there and the pill reads
// ON SITE. No browser: compiled code in a vm plus map.jsx source checks.
{
  console.log("▸ Unregistered-art live fix gate — no YOU dot, no LIVE, on art no affine registers");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-unregistered-art-live-fix.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`unregistered-art live fix failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b3c. Poster over the real map ──────────────────────────────────────
// The real map is the default; the festival's art shows at full strength only
// where geometryVerifiedFor() passes, faded and labelled NOT TO SCALE where
// anchors place it unchecked, and not at all where nothing places it. Stage
// pins, landmarks and Water/Medical dots only where geometry is checked (#313
// review: pins off, full stop); SVG art is rasterised for MapLibre; a failed
// overlay stays off; the zoom column drives the real map. Fleet table pinned.
{
  console.log("▸ Poster over real map gate — art strength follows checked alignment");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-poster-over-real-map.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`poster over real map failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b4. Schedule Sync review + overlay ─────────────────────────────────
// Every committed feed reviews as current; a mutated feed names exactly the
// changed saved sets, new clashes, moved reminders and cancelled saves; the
// confirmed overlay IS the feed after a relaunch, replaces rather than
// stacks, and is dropped when the bundle moves; native reminders cancel the
// persisted slate after a relaunch.
{
  console.log("▸ Schedule-review gate — impact exact, overlay replaces not stacks, reminders cancel after relaunch");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-schedule-review.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`schedule review failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b4w. Schedule Watch (Plursky+) ─────────────────────────────────────
// The automatic check behind the Updates sheet: due 30 days out through the
// end, at most every 30 minutes; alerts once per published schedule that
// touches the plan; Plus-only, and it applies nothing without the sheet.
{
  console.log("▸ Schedule-watch gate — due window + throttle, one alert per feed, Plus-only, applies nothing itself");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-schedule-watch.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`schedule watch failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5. Sitemap content fingerprint ────────────────────────────────────
// sitemap <lastmod> is a fingerprint of each page's own indexable content, so
// a rendered field missing from that fingerprint freezes the date while the
// page moves — telling a crawler "nothing changed here" about a page that did.
// Mutants prove each render-driving field class moves exactly its own url,
// unrendered fields move none, and the generator's render path cannot grow a
// field the fingerprint does not see. This is a regression gate on the hash,
// NOT a second freshness gate: the clock stays --check-strict's alone.
{
  console.log("▸ Sitemap-fingerprint gate — rendered fields move one url, unrendered move none, coverage complete");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-sitemap-fingerprint.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`sitemap fingerprint failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b4m. Map edition label ─────────────────────────────────────────────
// A plate drawn for another edition (`mapArtYear`) is named wherever that art
// is on screen, inside main's posture label; Escape Halloween 2026 ships its
// 2025 map. Fixture rule on ACL plus Escape as shipped, 280–393 px.
{
  console.log("▸ Map edition label — another edition's art names its year wherever it is on screen");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-map-edition-label.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`map edition label failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5a. Sitemap commit rows ───────────────────────────────────────────
// The homepage, terms and privacy fingerprints come from committed files only,
// so plain --check (the freshness gate above) must hold them to the committed
// ledger and <lastmod>. A cache-bust that skipped the regenerate used to pass
// here and turn the scheduled --check-strict job red after the merge. Runs the
// real generator in scratch copies, with festival-row controls.
{
  console.log("▸ Sitemap commit-row gate — a stale homepage/terms/privacy fingerprint fails plain --check");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-sitemap-commit-rows.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`sitemap commit rows failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The daily refresh that pushes date-only page changes to main by itself.
{
  console.log("▸ Calendar refresh gate — only date-driven page changes reach main without a person");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-refresh-calendar-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`calendar refresh failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Issue #740: the Pages deploy names its artifact per run attempt, waits
// (bounded) for it to be listed, and deploys that same name.
{
  console.log("▸ Pages artifact gate — one name per run attempt on upload, wait and deploy");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-pages-artifact-name.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`pages artifact name failed${detail ? ` — ${detail}` : ""}`);
  }
}

// gen-festival-pages.mjs reads sitemap-lastmod.json before it clears f/: a
// ledger a merge left conflicted must stop the build with every page intact
// (one such merge dropped all 75 pages). Real generator, scratch copy.
{
  console.log("▸ Pages safe-clear gate — a conflicted sitemap-lastmod.json stops gen with f/ intact");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-gen-pages-safe-clear.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`gen pages safe clear failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b6. Memories grouping reachability ─────────────────────────────────
// Every moment the TIMELINE lens COUNTS must be REACHABLE, exactly once, in
// exactly one rendered group. Before this gate, a truthy artistId the ACTIVE
// festival could not resolve fell out of BOTH groups — the set spine filtered
// it (no matching artist) and "Between sets" never took it (its artistId is
// truthy) — so it rendered nowhere while the day header's "N MOMENTS" and the
// peak window still counted it. Fixtures cover an active set, a stale id, an
// untagged clip, a stage-only clip, and a REAL cross-festival id pulled from
// another entry in _DATA_SETS. The test runs build/spotify.js in a vm, so it
// grades the shipped function rather than a re-implementation of it.
{
  console.log("▸ Memories-grouping gate — every counted moment reachable exactly once");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-memories-grouping.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`memories grouping failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5b. Memories v2 organized library ─────────────────────────────────
// Four contracts the v2 design wave introduces, graded against build/spotify.js
// in a vm:
//   · PEAK SEMANTICS — the analysis window and the OBSERVED capture span are
//     two different numbers. The old card hardcoded "N moments in 20 minutes",
//     so five clips shot inside one minute claimed twenty minutes of events.
//   · MEDIA-IDENTITY DEDUPE — two RECORDS pointing at one piece of media must
//     not inflate a count or render twice.
//   · NO DUPLICATE HERO — _GroupHeroThumb drew the cover, then the cover was
//     prepended to orderedMoments and drawn AGAIN as a full row.
//   · REACHABILITY SURVIVES DEDUPE — #210's invariant is that every counted
//     record is reachable exactly once, so a de-duplicated record has to stay
//     reachable rather than becoming a new orphan.
{
  console.log("▸ Memories-library gate — bounded set cards, one hero, honest peak copy");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-memories-library.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`memories library failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5c. General Landing + saved festivals ─────────────────────────────
// Three stores have to stay apart or one festival's state shows up on
// another's screen: the explicit SAVED list, the ACTIVE festival id, and
// whether this load lands on General Home. The gate also pins the landing's
// counting rule — a festival card counts UNIQUE media whose festivalId is
// EXACTLY that festival, so an unstamped legacy moment is surfaced separately
// instead of being attributed to whichever card happens to be on screen.
{
  console.log("▸ Landing-state gate — saved is not active, and a card counts only its own festival");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-landing-saved-festivals.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`landing state failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Registry text gate — dates name the year once, locations name city and region (W04/W05)");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-registry-text.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`registry text failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Landing finder gate — regions and months add up, every region filters to itself");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-landing-finder.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`landing finder failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Festival title gate — Lineup and Map name their festival and switch it, Me stamps every festival you marked");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-title.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival title failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Days to go — every \"In N days\" counts calendar days to the first printed day");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-days-to-go.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`days to go failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Festival photo galleries: openly licensed Commons photos, credited.
{
  console.log("▸ Festival gallery — Commons photos credited on /f/ pages and the Today page");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-gallery.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival gallery failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Climbing now: the right acts on the right upcoming /f/ pages, none on ended ones.
{
  console.log("▸ Climbing now — each act on every upcoming festival it is billed at");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-climbing-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`climbing now failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Insider guides: the Listen button on /f/ pages plays, and a stale guide hides.
{
  console.log("▸ Insider guides — Listen plays the recording, words on the page, stale guides hide");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-insider-guides.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`insider guides failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Photo pages: reviewed photos only under names, tiles filled, the archive folds, the guide plays");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-photo-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`photo pages failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Climbing now in the app: right acts on the right day, both sets shown, worded as a pattern");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-climbing-app.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`climbing in the app failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Safety & care on the Me tab opens the active festival's own page (board C54).
{
  console.log("▸ Safety links — each festival opens its own safety page, and no row without a source");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-safety-links.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`safety links failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Home and Today stand on a block print whose sky follows the festival's clock.
{
  console.log("▸ Block prints — Home and Today: files, skies, the hour, fallbacks, small phones");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-block-prints.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`block prints failed${detail ? ` — ${detail}` : ""}`);
  }
}
// The web pages open on a field at night: the pixels behind each line.
{
  console.log("▸ Night pages — text on the scenes, titles, posters and fonts on 16 pages");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-night-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`night pages failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Item 6: festival list rows carry official art from the festival-art ledger
// (or a tile in the festival's own accent) and a right-aligned state chip.
{
  console.log("▸ Festival art — ledger tiles, tinted fallbacks, state chips, 390 and 320");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-art.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival art failed${detail ? ` — ${detail}` : ""}`);
  }
}

// L4: the artist page's colour pops. Accent stat numbers (AA on their card),
// brand dots on unchanged link pills, accent-outline genre chips, and an empty
// moments row that invites without showing fake content. Both modes, 390/320.
{
  console.log("▸ Artist pop — accent stats, brand dots, accent chips, empty-moments invitation");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-pop.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist pop failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Memories film strip names ─────────────────────────────────────────────
// Every frame names its artist in full (wrapped to the frame, never sliced);
// same class as #247's chip names. Real renderer, recorded fillText.
{
  console.log("▸ Film strip names — every frame's artist in full, within the frame's width");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-film-strip-names.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`film strip names failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Past breakages no other gate looks at ─────────────────────────────────
// ops/regressions.json lists every breakage shipped and the check that stops
// each one; the cases here are the ones only a running screen can show.
{
  console.log("▸ Past breakages — calendar times, covered buttons, search by day, the map's style button");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-past-breakages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`past breakages failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artist screen: an act with no day ─────────────────────────────────────
// A billed act no official schedule has placed renders ("DAY + SET TIME NOT
// PUBLISHED") instead of crashing on DAYS.find(...).label. Fixture acts, so
// the gate survives Escape's set times publishing.
{
  console.log("▸ Artist no-day — a billed, unplaced act renders instead of crashing");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-no-day.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist no-day failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artist Spotify player ─────────────────────────────────────────────────
// Each artist sheet plays the act's top songs through Spotify's embed: idle
// until tapped, the act's own id when tapped, a search (never another act's
// songs) when Spotify does not have it. The photo function is stubbed.
{
  console.log("▸ Artist Spotify player — tap-to-load embed for the act, search when missing");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-spotify-player.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist spotify player failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Recap clip draw ───────────────────────────────────────────────────────
// A video clip fills its frame in the recap video, wide and tall, with and
// without the Plus layer.
{
  console.log("▸ Recap clip draw — a video clip fills its frame in the recap video");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-recap-clip-draw.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`recap clip draw failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Unlinked acts ─────────────────────────────────────────────────────────
// An act no source ties to a profile is never looked up by name: no
// namesake's face, songs or gigs. The photo function is stubbed.
{
  console.log("▸ Unlinked acts — no namesake's face, player or gigs; linked acts keep theirs");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-unlinked-acts.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`unlinked acts failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Practice walk ─────────────────────────────────────────────────────────
// Testers' link and pretend festival: nobody else sees it, a locked phone
// times all four sets, and the spots never leave the phone.
{
  console.log("▸ Practice walk — testers only, times a locked phone, leaves no place behind");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-practice-walk.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`practice walk failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Lineup's first day ────────────────────────────────────────────────────
// Before a day split is out, Lineup opens on a day that has acts, or on TBA.
{
  console.log("▸ Lineup first day — never opens on an empty day while acts are listed");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-lineup-first-day.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`lineup first day failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artist photo reach ────────────────────────────────────────────────────
// The batch 5 licensed portraits resolve by printed act name (the artist
// screen's lookup), decode, are precached and show on their artist screen.
// That every ledger row is shown by a reachable lineup is today print's job.
{
  console.log("▸ Artist photo reach — batch 5 portraits resolve, decode, precache and show");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-photo-reach.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist photo reach failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── /f/ page status chip ─────────────────────────────────────────────────
// A festival whose day split is unpublished (one dayDates bucket, a two-day
// printed range) is "Happening now" on every printed day; a festival that
// runs in blocks is not in its gap. Real registry festivals at pinned dates.
{
  console.log("▸ Page status — single-bucket festivals stay live through their last day; gaps are not live");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-page-status.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`page status failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Map: HTML labels sit on the SVG points they name ─────────────────────
// The YOU label and the stage pills are HTML over an SVG map. In a portrait
// container the HTML layer applied the map's vertical centring twice, so the
// YOU label rendered ~85 px off its dot. Measured against the SVG's own
// transform; pills come from a fixture so the gate does not depend on which
// live festival's art prints its own stage names.
{
  console.log("▸ Map overlay registration — the YOU label and stage pills sit on their points");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-map-overlay-registration.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`map overlay registration failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Map: the DEFAULT real map, rendered ──────────────────────────────────
// The visual map gates above pin the drawn art map, so this is the one that
// renders what a user opens: pins only where geometry is checked (Summerfest
// pins; Ultra and III Points read STAGES PENDING), the +/−/Reset column moves
// the real map, a failed overlay stays off, Summerfest's opening pills never
// overlap or sit under the style switch, Water/Medical chips show their dots.
// MapLibre from unpkg (pinned); basemap tiles stubbed.
{
  console.log("▸ Real map default — the map a user opens, rendered");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-real-map-default.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`real map default failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Item 5: Today's saved rows carry the act's face (ledger, pair, initials).
{
  console.log("▸ Set row faces — Today's saved rows, both modes, 390 and 320");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-row-faces.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set row faces failed${detail ? ` — ${detail}` : ""}`);
  }
}

// M1: the SW precaches MapLibre (PACK_LIB), and on a mapMode:"real" festival a
// failed load keeps a persistent error card whose RETRY really reloads the map.
{
  console.log("▸ MapLibre field load — precache + persistent card + RETRY");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-maplibre-field-load.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`maplibre field load failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The service worker on a slow-but-alive link: a warm app opens from its saved
// copy when the network has not delivered within the deadline, a fast network
// still wins (deploys propagate), a slow one refreshes the cache behind it, and
// main's previous network-first handler fails the same open (negative control).
{
  console.log("▸ Service worker slow link — saved copy on a held network, fresh on a fast one");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-sw-slow-link.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300000 });
    process.stdout.write(out.split("\n").filter(l => /✗|^✓/.test(l.trim())).join("\n") + "\n");
  } catch (e) {
    const detail = gateDetail(e);
    fail(`sw slow link failed${detail ? ` — ${detail}` : ""}`);
  }
}

// SPEC-178: your tagged photos/videos pinned at capture GPS on the real map.
// No GPS = no pin; coordinates never leave the device (cloud backup strips
// them, no request carries one); a tap opens the item with night/stage/artist
// and never moves the camera.
// Memories PHOTOS lens: real GPS only. A moment sits at its own capture fix
// (one scale, true bearings); no stage fallback, no jitter, no poster x/y.
// Imported videos: no coordinate leaves the device. The backup uploads a copy
// with every capture fix redacted (or holds the clip back), and the moments
// backup drops a video's parsedGps/gpsAccM/heading/headingRef.
for (const [label, file] of [
  ["Map pins — selection + cloud backup strips coordinates", "scripts/test-map-pins.mjs"],
  ["Map pins — real map: pins, clusters, tap, no coords on the wire", "scripts/test-map-pins-browser.mjs"],
  ["Memories GPS lens — real fixes only, true scale and bearing, mutations", "scripts/test-memories-gps-lens.mjs"],
  ["Memories GPS lens — real app: only GPS moments render, empty state, no coords on the wire", "scripts/test-memories-gps-lens-browser.mjs"],
  ["Video GPS strip — every fix redacted, fail closed, moments backup", "scripts/test-video-gps-strip.mjs"],
  ["Video GPS strip — real backup flow, nothing on the wire carries a coordinate", "scripts/test-video-gps-backup-browser.mjs"],
]) {
  console.log(`▸ ${label}`);
  try {
    const out = execFileSync(process.execPath, [file],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`${file} failed${detail ? ` — ${detail}` : ""}`);
  }
}

// L3: Split the night — a split clears the clash everywhere, persists and
// resets; Keep both accepts; the banner counts clashes and tight transitions apart.
{
  console.log("▸ Split the night — attend windows, kept-both, banner");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-split-the-night.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`split the night failed${detail ? ` — ${detail}` : ""}`);
  }
}

// L5: Keep alerts — a clash loser can keep its reminder without being saved;
// it fires at the lead, one tap cancels, a reload keeps it, Keep both adds none.
{
  console.log("▸ Keep alerts — reminders for unpicked sets, opt-in per set");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-keep-alerts.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`keep alerts failed${detail ? ` — ${detail}` : ""}`);
  }
}

// L7: "Show me on the map" + "Works with no signal" only where the festival's
// map is on the device (plate in the worker's cache, or a saved pack), and the
// offline notes say offline. Real service worker, context.setOffline.
{
  console.log("▸ Map no signal — locate affordance + honest offline copy");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-map-no-signal.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`map no signal failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── III Points 2026: each act's day is the official day graphic's ─────────
// The lineup-by-day graphic is transcribed in docs/qa/reports/iii-points-2026-
// day-split/graphic.tsv; the list page is the lineup. Both directions of the
// join, B2B order as billed, and no stage or time anywhere.
{
  console.log("▸ III Points day split — every act on the official graphic's day, B2B as billed");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-iii-points-days.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`III Points day split failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Coachella 2027: the official roster, and nothing the source doesn't say ──
// 155 billings from coachella.com's lineup widget, days confirmed by its public
// BY DAY view, no time/stage/sun time, gps = the venue row, two PDT weekends
// with Apr 12-15 never live, one id across both weekends, saved ids stable
// across a source reorder, open lineup-only; 13 mutations must each go red.
{
  console.log("▸ Coachella 2027 — 155 official billings, no placeholder times, two weekends, open lineup-only");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-coachella-2027.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Coachella 2027 gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Coachella 2027 shortlist: the untimed lineup a fan can use ───────────
// Real index.html with the open module as committed: weekend
// choice, folded search, save/shortlist/reload, honest share (cancel is not a
// success, no share sheet copies), orphan + W1-only fixture, deep link vs
// root, ACL/Dreamstate/LAN unchanged, warm offline reopen, cold offline.
{
  console.log("▸ Coachella 2027 shortlist — weekend choice, save, share, offline, deep link");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-coachella-shortlist.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out.split("\n").filter(l => !/^\s+✓ /.test(l) || /coachella shortlist:/.test(l)).join("\n"));
  } catch (e) {
    const detail = gateDetail({ status: e?.status, signal: e?.signal, code: e?.code, message: e?.message, stdout: [e?.stdout, e?.stderr].filter(Boolean).join("\n").split("\n").filter(l => /✗|Error/.test(l)).join("\n").trim() });
    // The filtered lines can hide a startup error (CI printed only "name: 'Error'"), so print the child's full stderr too.
    if (e?.stderr) process.stdout.write(`  shortlist gate stderr:\n${e.stderr}\n`);
    fail(`Coachella shortlist gate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Escape Halloween 2026: the official set times, as shipped ────────────
// 118 sets on 7 stages (Fri 58, Sat 60) from escapehalloween.com's per-day
// set-times pages; every set's instant in PDT, the 02:00 close on the
// fall-back night included; names as printed; EDC cross-billings agree.
{
  console.log("▸ Escape 2026 set times — 118 official sets, PDT instants, names as printed");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-escape-set-times.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Escape set times failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Saved sets the lineup still carries ──────────────────────────────────
// Every saved-set surface reads savedInLineup(); storage, cloud push and the
// sign-in union keep orphan ids (lane ruling 2026-09-27: no deletion until a
// data-retention decision). Removed, removed-then-readded, union merge, zero
// live; plus a detector for raw saved-list counts.
{
  console.log("▸ Saved-set view — counts and screens read the lineup; storage keeps every id");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-saved-set-lineup-view.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`saved-set view failed${detail ? ` — ${detail}` : ""}`);
  }
}

// CRSSD Fall 2026's flip drops Skepta Más Tiempo (Codex P2 on #249): the REAL
// orphan id against the REAL flipped lineup. Counts, Search, Build My Night and
// its share, crew showdown read zero for it; storage and the cloud push keep
// it; re-billing the act brings it back saved.
{
  console.log("▸ CRSSD saved orphan — Skepta Más Tiempo reads zero, stays stored, returns if re-billed");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crssd-saved-orphan.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`CRSSD saved orphan failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Summerfest 2026 pulls su24, the wrong-stage copy of Stephan Jenkins (su45):
// a saved su24 reads zero but stays stored and pushed, a moment tagged su24
// lands in Needs Review, and re-adding the row brings both back.
{
  console.log("▸ Summerfest su24 removal — saved pick reads zero, stays stored; its moment goes to Needs Review");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-summerfest-su24-removal.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Summerfest su24 removal failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Summerfest time evidence — ten disputed showcase times ship blank, pinned, edition-scoped, tier 1");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-summerfest-time-evidence.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Summerfest time evidence failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Summerfest School of Rock runtime — no surface leaks a disputed time; star, notice and saved data hold");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-summerfest-sor-runtime.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Summerfest School of Rock runtime failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5c3. Lineup list for humans ──────────────────────────────────────
// A downward scroll folds the WHOLE filter header into one compact bar that
// names the selection; an upward scroll or a tap brings it back; the list
// never jumps and a resize-clamped scroll is not read as the user (GRID used
// to oscillate open/closed). Rows: artist name loudest, no "· —" placeholder,
// no "Weekend N" with one weekend selected, AA meta contrast, 44px centred
// save buttons. The clock is pinned to a live ACL evening.
{
  console.log("▸ Lineup readability gate — header folds to one bar, rows read");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-lineup-readability.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`lineup readability failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Lineup stage hues (Item 3a, Jake's pick A) ──
// Six lane tokens >= 3:1 on paper and s3 in both modes, one door
// (stageLaneHue), and the capture-only options B and C stay deleted.
{
  console.log("▸ Lineup stage-hue gate — six lanes >= 3:1, one door, B and C gone");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-lineup-stage-hues.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`lineup stage hues failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Screen layout: the board's Me and Today (before the festival) ──
// An empty account asks for a name (never a dash), Plan / Memories / Crew /
// Badges are four round actions on one row with no zero counts, the
// Plursky+ entry stays fully on screen at the top, festival rows keep their
// title on one line at 320. Both modes, 393 and 320, empty and populated.
{
  console.log("▸ Screen layout gate — Me and Today before the festival, on the board");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-screen-layout.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`screen layout failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artist registry (artist repository, M1) ──
// Every billing row (live lineups + archived editions) maps to artist keys or
// is excluded with its reason; set tags come off identity, b2b splits, "&"
// never does, presents makes a project, unclear rows go to review and are
// never guessed; the generated data/artists files are current.
{
  console.log("▸ Artist registry gate — every billing maps, identity rules hold");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-registry.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist registry failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── House-style filing (fan timetables) ──
// A fan timetable's house-style billing ("Diplo (Moombahton/…)") is filed
// under its ruled name only on the edition whose timetable the ruling cites;
// b2b and guests are spelled as a lineup prints them.
{
  console.log("▸ House-style filing gate — per-edition, mutation-tested");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-house-style-filing.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`house-style filing failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artists directory (artist repository, M5) ──
// Opens from Me; windowed (a few dozen rows of ~2,500 in the DOM); every name
// in full at 393 and 320 in both modes; scrubber, search, the sheet equals the
// registry's billings; a key under review never reads as one career; the
// slice ships but is never precached.
{
  console.log("▸ Artists directory gate — windowed, names in full, sheet = registry");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-directory.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artists directory failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Career arc (artist repository M6): every claim on an artist page traces
// to a billing id, untimed billings never feed a slot or closing claim, a
// single billing has no axis, a pending key shows nothing comparative.
{
  console.log("▸ Career arc gate — every claim traces to a billing");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-career.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`career arc failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-tp0. Today print hero retry (f4): a timed-out hero render gets one
// retry on a fresh boot; a second timeout or any other throw fails, and every
// hero must still be measured. Pure, no browser: runs before the gate it guards.
{
  console.log("▸ Today print retry — one retry for a timed-out hero, never a loosening");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-retry-once.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 600000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`today print retry failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-tp. Today print: the ticket / journey Today and the artist hero under
// the approved chalk/charcoal direction (2026-10-12). Every lifecycle
// state at 390 and 320 in both modes: chalk/charcoal sheet, the verified accent
// a thin rule, Chivo and Geologica rendered at the approved scale, AA on real pixels, the
// stamp upright, every control 44px, the four steps routed, every ledger hero.
{
  console.log("▸ Today print gate — chalk/charcoal, Chivo + Geologica, every state, both modes, 390 and 320");
  // The longest gate by far, so it runs as sections that CI can spread out: the
  // Today states, then the artist heroes in parts. Together they are the whole test.
  const HERO_PARTS = 4;
  for (const section of ["states", ...Array.from({ length: HERO_PARTS }, (_, i) => `heroes:${i + 1}/${HERO_PARTS}`)]) {
    try {
      const out = execFileSync(process.execPath, ["scripts/test-today-print.mjs", section],
        { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      process.stdout.write(out);
    } catch (e) {
      const detail = gateDetail(e);
      fail(`today print (${section}) failed${detail ? ` — ${detail}` : ""}`);
    }
  }
}

// Item 3 option B: III Points accent pops. The ledger accent fills the Today
// hero's fold band and stamp, rules the section headers, marks the map header
// and the picked stage chip, for a festival whose print row opts in; AA on
// every fill in both modes at 390/320; EDC Las Vegas (no opt-in) stays the base.
{
  console.log("▸ III Points accent pops — ledger-gated, AA both modes, non-opted festival unchanged");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-iiip-accent-pops.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`III Points accent pops failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-ap. Appearance: one system, two modes ──
// Lane ruling 2026-09-26: Dark by default, System follows the iPhone, a pick
// in Me (System / Dark / Light) wins and sticks; colours only. Every screen is
// checked in BOTH modes, each loaded in one and toggled into the other: text
// contrast (WCAG AA) against what is really behind it, text on a photo keeps
// one colour, no colour left behind by a toggle (settled pixel diff on every
// screenful), artist names never truncated (3+ chains as "First +N"), stages
// never shown as codes, and the resolver rules. A mode-specific break fails.
{
  console.log("▸ Appearance gate — every screen in Dark and Light, names in full");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-appearance.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`appearance failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5c1b. Festival truth audit self-test (offline, under a second) ──
// The audit itself fetches official pages, so it runs by hand, not here. Its
// --self-test does not fetch: it plants a defect for every check (dates,
// empty days, waivers, and a venue page that names only the city) and fails
// if any check misses it. Without this line, a broken audit stays green until
// someone runs it before a festival.
{
  console.log("▸ Festival truth audit self-test — every check fires on a planted defect");
  try {
    const out = execFileSync(process.execPath, ["scripts/audit-festival-truth.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival truth audit self-test failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5c2. Spotify artist images: attributed, temporary, never exported ──
// Spotify's Developer Terms allow only temporary caching of Spotify cover art
// and the Design Guidelines forbid cropping or overlaying it and require the
// Spotify logo linking back. The gate pins: one helper owns artist_images_v1
// and records each entry's source and fetch time; a Spotify entry is shown for
// 24 h and then dropped; an unknown legacy entry is never shown or exported;
// the recap hero card never draws a Spotify image; and a Spotify-sourced
// artist hero is uncropped, un-overlaid and carries the linked full logo.
{
  console.log("▸ Spotify image gate — attributed, uncropped, 24 h, never in a share card");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-spotify-image-compliance.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`spotify image compliance failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Spotify photos on the public artist pages (artist-face.js): a photo only
// for a confirmed artist, whole, with Spotify's logo and link; and the name a
// billing's photo is looked up by.
{
  console.log("▸ Artist page faces — the right artist's Spotify photo or the letter");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-face.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist page faces failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Artist photo machine (machine.jsx): the swatch hook and the artist hero
// share one table. Exhaustive (every state × event pair handled or a written-
// down no-op), every rule stepped, a write during a lookup comes up with no
// second lookup and the late answer is dropped, a name change re-asks, and
// the app runs with no machine warnings.
{
  console.log("▸ Artist photo machine — one table for the swatch and the hero");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-artist-photo-machine.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist photo machine failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5d. Media state machine, in the running app ───────────────────────
// useMomentPhoto used to hold `url = null` forever when the local lookup AND
// the cloud restore both came back empty, and every thumbnail reads "no url
// yet" as "still loading" — so a photo this device will never have shimmered
// until the user gave up. Three runs cover the three outcomes: no cloud path,
// a cloud call that REJECTS (offline-retryable) and a cloud call that answers
// "no" (genuinely unavailable). The rejecting run stays NOMINALLY ONLINE on
// purpose, so an "offline" verdict can only have come from the request result
// and never from navigator.onLine.
{
  console.log("▸ Media-state gate — a failed lookup reaches a designed terminal state, never a permanent shimmer");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-media-state.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`media state failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e. Root routing, deep links and the live count contract ──────────
// The companion to the landing-state gate: that one proves the RULES, this one
// proves the running app obeys them. A plain launch renders General Home with
// no festival-scoped chrome mounted underneath; ?tab= and ?f= still name their
// destination (?f= reloads, so the sentinel that survives the reload is part
// of what is graded); entering a festival does not save it and saving does not
// navigate; and a day header never claims a number its sections do not
// contain. Both surfaces are also checked for horizontal pan at 320 CSS px.
{
  console.log("▸ Landing-routing gate — General Home at root, deep links intact, header counts honest");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-landing-routing.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`landing routing failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e2. Screen links ─────────────────────────────────────────────────
// Every screen has its own address: a deep link is rewritten to the full
// address rather than stripped, Back and Forward follow it, an in-app back
// steps BACK through history instead of stacking an entry, a refresh reopens
// the same screen, and a festival switch is one Back away without bouncing.
{
  console.log("▸ Screen-links gate — addresses, Back, refresh and festival switches agree");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-screen-links.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`screen links failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e3. Wide layout ──────────────────────────────────────────────────
// On a computer the tab bar is a side rail, reading screens sit in a centred
// column, the map is full width and nothing scrolls sideways; a phone keeps
// its bottom bar with four tabs and none of the rail's extras.
{
  console.log("▸ Wide-layout gate — side rail on a computer, phone unchanged");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-wide-layout.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`wide layout failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e4. Festival page poster ─────────────────────────────────────────
// The /f/ pages' poster cover, facts, regulars, year ribbon and numbers fit a
// phone and a computer, read AA on the cream stock, count down in the reader's
// calendar, and every link they add lands on a real section or page.
{
  console.log("▸ Festival poster gate — /f/ pages at 320, 390 and 1280");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-poster.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival poster failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e5. Festival page data links ─────────────────────────────────────
// Every /f/ page links each year Plursky holds for its festival (the page's
// own finished year included) and its artist links land on real pages.
{
  console.log("▸ Festival data links gate — every /f/ page links its years");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-data-links.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival data links failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5e6. Festival page facts ──────────────────────────────────────────
// Ages, camping and tickets on the 2027 pages come from each festival's
// official site, each linking the page that says so; no other page shows them.
{
  console.log("▸ Festival facts gate — ages, camping and tickets link their official source");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-facts.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival facts failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5f. Memories v2 / Landing accessibility + large text ──────────────
// Target size, accessible names, heading structure, horizontal pan, clipping,
// text-over-text and reduced motion, at 393 and 320 CSS px and again with
// every font size doubled. The doubling is a PROXY for iOS Dynamic Type at
// 200%, past the 135% the app follows the iPhone to today (1z-b5g), and it is
// what surfaced the px line-heights that made a scaled title print through
// the eyebrow above it.
{
  console.log("▸ Memories-a11y gate — 44x44, headings, no pan/clip/overlap, at normal and 200% type");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-memories-a11y.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`memories a11y failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b5g. Text follows the iPhone's text size ───────────────────────────
// Eight screens at 393 and 320px, at the default step and the top of the
// standard slider: reading text grows, the tab bar does not, nothing pans,
// clips or breaks inside a word, and a fitted name is never scaled twice.
{
  console.log("▸ Text-size gate — reading text follows the iPhone's setting on every main screen");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-text-size.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`text size failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── MomentCard right-edge bleed ──────────────────────────────────────────
// A text moment holding an unbroken run (a pasted link) printed past its
// card's right edge at 390 and 320 px; ancestors clip overflow-x, so the pan
// checks above cannot see it. The note must wrap inside its own box.
{
  console.log("▸ MomentCard bleed gate — a note with an unbroken link wraps inside its card");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-momentcard-bleed.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`momentcard bleed failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b6a. Legacy festival attribution ───────────────────────────────────
// A legacy (pre-v204) moment gets its festivalId from its OWN capture time, not
// from whichever festival happened to be on screen when the app next booted.
// The old sweep stamped every unstamped moment `lastSeen || cur` at once: with
// ACL active on a first load, a clip shot 2026-05-15 (EDC Las Vegas) and one
// shot 2026-11-06 (EDC Orlando) were both stamped `acl-2026`, whose window is
// Oct 2-4 & 9-11. _activeMoments() keeps a moment only when its festivalId is
// the current one, so neither was reachable from the festival it was shot at,
// and the pointer advanced in the same pass — destroying the `lastSeen` evidence
// a later load would have needed to correct it.
//
// The gate checks the shape of the claim, not the implementation: a record
// presented as attributed must be claimed by that festival's night windows, a
// record that cannot be proved must SAY so, and — so the flag cannot buy a
// trivial pass — every provable record must come back evidence-backed. It also
// covers the gated case (edc-orlando-2026 is invisible to photo-tag's
// registry-filtered _allDataSets) and the once-per-load flag that used to be
// burned by an early return before FESTIVAL_CONFIG was ready.
{
  console.log("▸ Festival-migration gate — legacy moments attributed from their own capture time");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-migration.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival migration failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b7. Festival FAQ structured data ───────────────────────────────────
// A festival page's FAQPage JSON-LD may never claim something the page does
// not visibly say. Google treats that mismatch as a structured-data violation
// and the penalty lands on the whole site's rich-result eligibility, not just
// the offending page — the same rule the generator's `performer` block has
// always followed. The visible <dl> and the JSON-LD are built from ONE array,
// so they cannot disagree today; this gate is what keeps that true when
// someone later edits one render path and not the other. It also enforces the
// honesty the array encodes: a stage-count answer needs a rendered stage list,
// "Yes, times are published" needs a rendered schedule grid, "Not yet" needs
// the absence of one, and a stated artist count must equal the printed one.
{
  console.log("▸ Festival FAQ gate — structured data never outruns the rendered page");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-faq.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival FAQ structured data failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8. Festival capability claims ─────────────────────────────────────
// A festival page may not claim a capability the data behind that page does
// not prove. One sentence used to promise "a live map … with every stage,
// water station and amenity" on all 15 stage-bearing pages: three separate
// claims, and the fleet supports none of them uniformly — geometryVerifiedFor()
// is true for 3 festivals, 6 carry ZERO amenities, and ACL is deliberately
// blind because its stage coordinates are poster art. The gate asks map.jsx's
// OWN predicate (loaded from the compiled build) rather than a second copy of
// its logic, and it asserts that predicate DISCRIMINATES, so the map rule can
// never pass by being unsatisfiable.
{
  console.log("▸ Festival claims gate — no page claims what its data cannot prove");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-claims.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival capability claims failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8a. Festival full pages ───────────────────────────────────────────
// Each /f/<id>/ page carries every section its data backs and nothing its data
// does not: a map section iff a Plursky plate or a recorded official map page,
// no patron-map art embedded (provenance is not reuse rights), every positioned
// stage numbered on the plate, no walk or distance claim on unverified
// geometry, every lineup name, every set row per weekend, noindex while a
// lineup is empty. It mutates pages in memory to prove it catches an embedded
// official map, a dropped act and a walk-time sentence.
{
  console.log("▸ Festival pages gate — every section backed, nothing unbacked");
  try {
    execFileSync(process.execPath, ["scripts/test-iii-points-stage-programming.mjs"], { cwd: ROOT, stdio: "pipe" });
    const out = execFileSync(process.execPath, ["scripts/test-festival-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival pages failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8a2. Public artist pages (SPEC-206 B) ─────────────────────────────
// artists/ is generated from data/artists/careers.json: --check fails on a
// stale page, an orphan or a stale sitemap-artists.xml, and the gate holds
// the thin-content rule, every billing as a row, the snapshot labels, the
// banned words and the photo-licence rule, each against a mutation.
{
  console.log("▸ Artist pages gate — one page per qualifying artist, every billing, no unlicensed photo");
  try {
    execFileSync(process.execPath, ["scripts/gen-artist-pages.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const out = execFileSync(process.execPath, ["scripts/test-artist-pages.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
    // The career look-back: every time, move and count traced to the rows.
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-career-lookback.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
    // Releases and background: every fact traced to data/artists/facts.json.
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-artist-facts.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`artist pages failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8b. Official embeds on festival pages ────────────────────────────
// Watch & listen shows only the festival's OWN posts: the official site links
// the account, the platform names that account as the author, the post is
// live and from this edition, and the caps hold (1 YouTube, 3 social across
// Instagram + X, 1 Spotify). Players are youtube-nocookie / Spotify embed,
// lazy, no autoplay; the Instagram/X scripts load once, late. Also pins the
// "for humans" fold: 20 lineup rows, then Show all.
{
  console.log("▸ Official embeds gate — official, live, capped, lazy");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-official-embeds.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`official embeds failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Public plan-share link (#74, PM spec v2 row 4) ───────────────────────
// The payload allowlist + expiry contract (one file the app and Node share),
// its in-memory server adapter, the in-app link (preview is network-free; the
// link carries exactly the previewed payload and turns off), and plan.html,
// the never-indexed public page that re-projects every row through the contract.
for (const [label, file] of [["contract", "scripts/test-public-plan-share.mjs"], ["service (in-memory)", "scripts/test-public-plan-share-service.mjs"], ["in-app link", "scripts/test-plan-share-stage1.mjs"], ["public page", "scripts/test-plan-share-page.mjs"]]) {
  console.log(`▸ Plan-share ${label} gate`);
  try {
    const out = execFileSync(process.execPath, [file], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`plan-share ${label} failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8b. Social embeds are tap-to-load ────────────────────────────────
// Instagram and X posts on /f/ pages load only when the reader taps one:
// a real browser renders and scrolls the page and asserts zero requests to
// either platform, then taps and asserts exactly the tapped post loads.
{
  console.log("▸ Embeds tap-to-load gate — no Instagram/X request before a tap");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-embeds-tap.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`embeds tap-to-load failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8c. Day-after cards (row 9) ──────────────────────────────────────
// "The story of the night" on a festival page: link-only to official recap
// posts already verified for that festival and day; renders only when
// published with Instinct's claim check and the approval sign-off, from 08:00
// festival-local the morning after; a bad record of any status stops the
// build. A real browser checks the cards at 320/393 × Dark/Light with zero
// platform requests.
{
  console.log("▸ Day-after cards gate — link-only, official, signed off, morning after");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-day-after.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`day-after cards failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8c. Official maps and hours, exactly as ruled ─────────────────────
// Every map link and hours value carries its first-party URL and the date it
// was read; a festival with no published value has no field, and the held
// ones (Portola, EDC Orlando, Decadence, Beyond SoCal, Countdown NYE, Outside
// Lands) stay empty. Edition gate: hours print only from the official page's
// dated block for THIS edition (editionHours()).
{
  console.log("▸ Maps & hours gate — every value sourced and dated, nothing inferred");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-maps-hours.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`maps & hours failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8d. Server readiness probes read their bodies ─────────────────────
// A probe that checks a fetch's status without reading its body can
// crash Node's fetch from a socket event (CI run 36089778095, embeds tap gate).
{
  console.log("▸ Readiness-probe gate — every server probe reads its body");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-readiness-probe.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`readiness probe failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b8e. Genre hub pages (SPEC-206 A) ─────────────────────────────────
// genres/ is generated from the EDC Las Vegas 2026 lineup's own genre tags
// (the only festival ruled in): --check fails on a stale page, an orphan or a
// stale sitemap-genres.xml, and the gate holds the allowlist, exact act lists
// and the "Checked on" stamp, each against a mutation.
{
  console.log("▸ Genre pages gate — EDC only, own tags only, nothing guessed");
  try {
    execFileSync(process.execPath, ["scripts/gen-genre-pages.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const out = execFileSync(process.execPath, ["scripts/test-genre-pages.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`genre pages failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8e2. Photo credits page ──────────────────────────────────────────
// Pictures carry no credit line, so photo-credits.html must name every
// photographer, source and licence the three photo ledgers hold.
{
  console.log("▸ Photo credits gate — every shown photo has its row, no line on a picture");
  try {
    execFileSync(process.execPath, ["scripts/gen-photo-credits.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const out = execFileSync(process.execPath, ["scripts/test-photo-credits.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`photo credits failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8f. Past festival year pages ──────────────────────────────────────
// past/ is generated from the Past Festivals library: --check fails on a stale
// page, an orphan or a stale sitemap-past.xml, and the test holds every set and
// act against the edition file, the named source, links, sitemap and robots,
// each main check against a mutation.
{
  console.log("▸ Past pages gate — every set and act, source named, links resolve");
  try {
    execFileSync(process.execPath, ["scripts/gen-past-pages.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const out = execFileSync(process.execPath, ["scripts/test-past-pages.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`past pages failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8g. Who did you see first (/first/) ───────────────────────────────
// first/data.json is generated from data/artists/careers.json: --check fails
// when it is stale, and the test reads every line again from the records, then
// picks, removes, shares and opens a shared list in a browser.
{
  console.log("▸ Saw-first gate — every early and later set is in the records, picks stay yours");
  try {
    execFileSync(process.execPath, ["scripts/gen-saw-first.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-saw-first.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`saw first failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8h. Who played on your birthday (/birthday/) ──────────────────────
// birthday/data.json is generated from data/artists/careers.json: the test
// reads every last set again from the records, then picks dates in a browser.
{
  console.log("▸ Birthday gate — every last set is in the records, any date gives an answer");
  try {
    execFileSync(process.execPath, ["scripts/gen-birthday.mjs", "--check"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-birthday.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`birthday page failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8b. 404 page ──────────────────────────────────────────────────────
// GitHub Pages serves 404.html at every missing path: noindex, root-absolute
// links that resolve, and the install path (banner + App Store link).
{
  console.log("▸ 404 page gate — noindex, every link resolves from any path");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-404-page.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`404 page failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8b2. Desktop App Store QR ─────────────────────────────────────────
// Festival pages offer desktop visitors a QR to the App Store. The SVG is
// pinned to the bytes that were decoded; the figure is desktop-only.
{
  console.log("▸ App QR gate — decoded file pinned, every festival page, desktop only");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-app-qr.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`app QR failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8b3. App Store campaigns on the website ──────────────────────────
// Every clickable App Store link on a public page carries Plursky's provider
// token and a campaign naming the page (web-fest-<id>, web-artist, …).
{
  console.log("▸ App Store campaigns gate — every website App Store link carries pt + its page's ct");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-app-store-campaigns.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`App Store campaigns failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b8c. App Store rating asks ────────────────────────────────────────
// One throttle for recap / 10th saved set / Plus purchase: native only, one
// app-side ask per 120 days, Recap from its 2nd visit.
{
  console.log("▸ Rating asks gate — native only, one ask per 120 days");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-rating-ask.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`rating asks failed${detail ? ` — ${detail.split("\n").slice(0, 6).join(" | ")}` : ""}`);
  }
}

// ── 1z-b9. Shell portability ──────────────────────────────────────────────
// Every push in this repo goes through scripts/verify-and-push.sh, and that
// wrapper shipped with `#!/bin/zsh` until #211. On a box without zsh the kernel
// cannot exec the interpreter and returns 126 — which a caller reads as "the
// gate ran and failed", not "the gate never started". That is the same
// false-success shape as a piped exit code, one layer further down, and it is
// invisible to every other gate here because they all run under node.
{
  console.log("▸ Shell portability gate — an executable script starts on a box that is not this one");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-shell-portability.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`shell portability failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b9b. Board freshness (Stop hook) ───────────────────────────────────
// Live Work Board freshness gate: the Stop hook that keeps the board current
// must name every PR move, block a stop once, and never trap or fail a session.
{
  console.log("▸ Board-freshness gate — a stale Live Work Board blocks a stop once, names what moved, never loops");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-plur-board-state.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`board freshness failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-b10. Session note (SessionStart hook) ─────────────────────────────
// .claude/settings.json runs scripts/session-note.mjs at every new session.
// It must stay short, read-only, offline, credential-safe, and never fail.
{
  console.log("▸ Session-note gate — the SessionStart note is short, read-only, offline and never fails");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-session-note.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`session note failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c4. Historical editions (Past Festivals) ─────────────────────────
// Past editions are frozen facts read from archived OFFICIAL pages. Each one
// must validate (days, stages, times, provenance, review manifest), equal what
// its reviewed sheet builds, and stay out of the live registry, schedule and
// precache. The gate also proves every rule by mutating a real edition.
{
  console.log("▸ Historical-editions gate — archived official schedules are valid, reviewed and isolated");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-historical-editions.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`historical editions failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Coverage census — occurred needs a post-event dated source; no assumed occurrence");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-coverage-census.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`coverage census failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Scan calendar — every festival year since 2010 the past-photo scan looks for: dated, located, never a canceled year");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-scan-calendar.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`scan calendar failed${detail ? ` — ${detail}` : ""}`);
  }
}
// Memory index + handoff format: fixture self-tests only. The live --check
// reads a home-dir memory store and GitHub, so it runs locally at close-out,
// never in CI.
{
  console.log("▸ Memory index gate — generated from source, one line per file, check 0/1/2, no credential values");
  for (const s of ["scripts/memory/build-memory-index.mjs", "scripts/memory/check-handoff.mjs"]) {
    try {
      const out = execFileSync(process.execPath, [s, "--self-test"],
        { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 60000 });
      process.stdout.write(out);
    } catch (e) {
      const detail = gateDetail(e);
      fail(`memory self-test failed (${s})${detail ? ` — ${detail}` : ""}`);
    }
  }
}

// ── 1z-c5b. Festival career model ────────────────────────────────────────
// The Past Festivals passport, in Node: which photos and seen sets make a
// festival year, which name an act, and the "this week" pick.
{
  console.log("▸ Festival career gate — only photos placed at a festival and sets marked seen make your festival years");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-fan-career.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Festival career failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c6. Past Festivals UI ─────────────────────────────────────────────
// The library screens at 393pt, driven through the switcher: every count and
// row comes from data/historical, a lineup_only edition renders names with no
// times (a route-intercepted fixture), a failed fetch retries, nothing scrolls
// sideways, and browsing never moves the active festival or the saved plan.
{
  console.log("▸ Past Festivals UI gate — the archived library renders from its files, read-only");
  try {
    // In CI the year covers' screenshots ride along with the wide-layout
    // shots artifact (WIDE_SHOTS), so a design change shows its pixels.
    const pastShots = process.env.PLURSKY_PAST_SHOTS || (process.env.WIDE_SHOTS ? join(process.env.WIDE_SHOTS, "past-festivals") : "");
    const out = execFileSync(process.execPath, ["scripts/test-past-festivals-ui.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...(pastShots && { PLURSKY_PAST_SHOTS: pastShots }) } });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Past Festivals UI failed${detail ? ` — ${detail}` : ""}`);
  }
}
{
  console.log("▸ Past look-backs gate — a gated festival opens its past edition as a labelled look-back, or stays gated");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-past-lookbacks.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Past look-backs failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c7. Season Pass rescue ─────────────────────────────────────────────
// The $9.99 rescue card (spotify.jsx PlusGate) against a mocked StoreKit
// bridge: it shows only on the second native paywall view or a cancelled
// full-price Season Pass, fails closed on six store states, reads the store's
// priceString, buys the promo package from its own offering, and leaves the
// full-price, monthly and restore paths working. Events are allowlisted.
{
  console.log("▸ Season Pass rescue gate — two triggers, fail-closed, live price");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-season-rescue.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Season Pass rescue failed${detail ? ` — ${detail}` : ""}`);
  }
}

// MusicKit token renewal (SPEC-212 W5): sign-musickit-token.mjs --write on
// throwaway keys and a temp copy of spotify-api.jsx. Keeps the live kid,
// verifies its own signature, stays in Apple's 6-month cap, and refuses a
// key file naming another KEY_ID, a non-P-256 key, or a file with no token line.
{
  console.log("▸ MusicKit renew gate — sign + write in one command, self-verified, throwaway keys only");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-musickit-renew.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`MusicKit renew failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c8. Monthly win-back (SPEC-212 W4) ─────────────────────────────────
// Lapsed Monthly subscribers (90 days or less, US storefront) see Apple's own
// win-back offer, priced only from the store's strings. Eligibility fixtures
// (active, lapsed in/out of window, non-US), nine fail-closed store states,
// one discount at a time with the rescue, and the plan rows at 200% text.
{
  console.log("▸ Monthly win-back gate — eligibility fixtures, fail-closed, store prices only");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-monthly-winback.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Monthly win-back failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Save and cancel states (SPEC-212 W4): an active subscriber's Me row says
// whether Plus renews, ends (the save message) or has a billing issue, from
// fixture receipts; every button is Apple's own subscription page.
{
  console.log("▸ Plus renewal gate — renewing, ending (save message), billing, Season Pass");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-plus-renewal.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Plus renewal states failed${detail ? ` — ${detail}` : ""}`);
  }
}

// TestFlight uploads stay internal-only: the export plist sets
// testFlightInternalTestingOnly, and an external beta group or public link
// stops build-upload-testflight.mjs before anything uploads.
{
  console.log("▸ TestFlight internal-only guard — no external group, no public link, internal-only export");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-testflight-guard.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`TestFlight internal-only guard failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c. Video thumbnails ────────────────────────────────────────────────
// A library tile shows a stored poster <img>, never a live <video>. The old
// "poster" was <video preload="metadata" src="...#t=0.1">: one decoder per
// tile, and a black box on iOS. Players (lightbox, reel, tap-to-play, the add
// form's preview) mount on user action and never carry either marker.
{
  console.log("▸ Video-thumbnail gate — no live <video> used as a poster");
  const bad = [];
  for (const f of readdirSync(ROOT).filter(n => n.endsWith(".jsx"))) {
    const src = readFileSync(join(ROOT, f), "utf8");
    const lines = src.split("\n");
    lines.forEach((line, i) => {
      const t = line.trim();
      if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
      if (/#t=\d/.test(line)) bad.push(`${f}:${i + 1} #t= poster fragment`);
      const at = line.indexOf("<video");
      if (at < 0) return;
      const rest = src.slice(src.indexOf(line) + at).split("/>")[0];
      if (/preload=["']metadata["']/.test(rest)) bad.push(`${f}:${i + 1} <video preload="metadata">`);
    });
  }
  // Poster extraction reads and decodes a whole clip, so in the library it runs
  // only through the idle queue, never on tile mount (the import path makes
  // posters before any tile exists and is the one other caller). Thumbnails
  // stay lazy + async-decoded.
  const sp = readFileSync(join(ROOT, "spotify.jsx"), "utf8");
  const ens = (sp.match(/function _ensurePoster\([\s\S]*?\n}\n/) || [""])[0];
  if (!ens) bad.push("spotify.jsx: _ensurePoster not found");
  else if (!/_posterIdle\(async \(\) => \{[^}]*_videoPosterBlob\(/.test(ens) || (ens.match(/_videoPosterBlob\(/g) || []).length !== 1)
    bad.push("spotify.jsx: _ensurePoster decodes a clip outside _posterIdle (a scroll would decode)");
  const thumbImg = (sp.match(/function _ThumbMedia\([\s\S]*?<img [^>]*>/) || [""])[0];
  if (!/loading="lazy"/.test(thumbImg) || !/decoding="async"/.test(thumbImg))
    bad.push("spotify.jsx: _ThumbMedia <img> lost loading=\"lazy\" / decoding=\"async\"");
  if (bad.length) fail(`live <video> thumbnails are back (${bad.length}): ${bad.join(" · ")}`);
  console.log(`  ✓ 0 poster-style <video> elements across the app's .jsx files; posters extract only via the idle queue; thumbnails lazy + async`);
}

// ── 1z-c1. Archive recovery attributes from the clip's own capture time ───
// A video pulled back out of the archive by fingerprint must take its festival
// AND its night from its own capture time, not from whichever festival is on
// screen. _recoverCurrentVideoMomentsFromArchive copies the archived record's
// real takenAt onto the moment and then used to ignore it three times over:
// `needsRecovery` was judged by _photoFestivalNight(parsed) with no config (so
// it fell back to the ACTIVE festival, and a clip from any other festival was
// unplaceable by definition and always looked broken); `recoveredNight` was
// computed the same way, so the night bucket inherited the assumption; and the
// attribution itself was `if (!m.festivalId) m.festivalId = cur;`.
//
// The lookup only searches archive[cur].moments, so `= cur` PROPAGATED that
// bucket's prior attribution rather than inventing a fresh one — but the bucket
// was filled by whichever festival was on screen, which #213 established is not
// evidence. Measured with acl-2026 active: a clip whose recovered capture time
// is claimed by edc-lv-2026 and nothing else was stamped acl-2026, with
// festivalAttribution null — not a declared guess, a fact-shaped stamp.
//
// The gate's night fixture uses the attributed festival's LAST night against a
// seeded bucket of 1, and the archived record carries no `night`, so a night
// computed against the wrong config cannot pass by coincidence. An existing
// festivalId is still never re-stamped (#213's rule), so this corrects future
// recoveries, not moments already mis-stamped.
{
  console.log("▸ Archive-recovery gate — recovered clips attributed from their own capture time");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-archive-recovery-attribution.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`archive recovery attribution failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c2. Post-import review ─────────────────────────────────────────────
// Who needs review, what each retag writes, that a write touches exactly the
// moments it names (never another festival's), that the lineup offered is the
// moment's own festival/night/weekend, and that an explicit Unknown survives
// the archive-recovery pass.
{
  console.log("▸ Import-review gate — needs-review rule, exact writes, own-festival lineup, Unknown stays");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-import-review.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`import review failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c3. Live Set Check-in (TestFlight trial) ───────────────────────────
// The timestamp + GPS + schedule resolver on real festival data, the saved
// moment's shape (metadata only, no coordinates, Shazam never names the
// performer), the trial gate, and the native plugin's cancel/re-entry/
// background guarantees.
{
  console.log("▸ Live check-in gate — resolver, GPS thresholds, moment privacy, trial gate, native mic lifecycle");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-live-set-checkin.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`live check-in failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c3b. Set-level attendance verdict (spec PR 1, logic only) ─────────
// Presence intervals → full / partial / brief / unknown on synthetic fixtures:
// threshold boundaries, midnight, W2, time class, photo points, manual wins,
// and a mutation pass that must catch every threshold nudge.
{
  console.log("▸ Set attendance gate — full/partial boundaries, windows, time class, photo points, mutations");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-attendance.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set attendance failed${detail ? ` — ${detail}` : ""}`);
  }

  // SPEC-212 W6: a camera roll through the shipped tagger and verdict. The
  // synthetic EDC corpus must give exactly 13/15, and five broken fixtures
  // (moved photos, no time, wrong truth both ways, a shifted clock) must move it.
  console.log("▸ Photo-album replay gate: EDC reference corpus 13/15, broken fixtures caught");
  try {
    const out = execFileSync(process.execPath, ["scripts/replay-photo-albums.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`photo-album replay failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Set evidence gate: check-ins, GPS-placed photos, Still here taps, stage calibration, corrections that say so, No record");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-evidence.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set evidence failed${detail ? `: ${detail}` : ""}`);
  }

  console.log("▸ Set receipt gate: start to finish / arrived N min in, no clock or place; runs become receipts 30 days after a festival ends");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-receipt.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set receipt failed${detail ? `: ${detail}` : ""}`);
  }

  console.log("▸ Your weekend gate: caught sets only, marks clipped to the set, the 08:00 night rule, behind a flag, never Missed");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-your-weekend.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`your weekend failed${detail ? `: ${detail}` : ""}`);
  }

  console.log("▸ Set-tracking gate — opt-in, foreground, measured stages, runs equal the engine's, no coordinates stored");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-tracking.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set tracking failed${detail ? ` — ${detail}` : ""}`);
  }

  // SPEC-212 W3: the opt-in is per festival; a legacy global yes moves to
  // the festival active at upgrade and nowhere else.
  console.log("▸ Set-tracking per-festival gate — a yes for one festival is not a yes for the next");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-tracking-per-festival.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set tracking per festival failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Set-tracking B gate — screen-locked session: When In Use only, set windows, drain through the one gate, internal-only battery test");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-set-track-bg.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`set tracking B failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Signal-aware gate — 2G/Data Saver/queued sends = weak signal, heartbeat 60s, strip + card, export key, mutations");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-signal-aware.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`signal-aware failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Account export gate — every stored key sorted, only mine + settings leave, no token or other people, mutations, signed-out download");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-account-export.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`account export failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c3c. Set-clash solver (15-feature program #1) ─────────────────────
// One suggestion per clashing pair, with its reason, or none: plays again on a
// later night, your Spotify match, or a split of 30+ min each. Both argument
// orders agree; every rule nudge in the compiled source must be caught.
{
  console.log("▸ Clash solver gate — plays again, your music, split 30+ min, no guess, both orders, mutations");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-clash-solver.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`clash solver failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c3d. Crew meetups (15-feature program #3) ─────────────────────────
// A meetup goes to the crew thread on the user's tap, stage and time only, and
// comes back as a card that adds it to my meetups once. Body round trip,
// app send + thread render with Supabase blocked, and mutations.
{
  console.log("▸ Crew meetups gate — tap to send, stage + time only, card adds once, other festival not added, mutations");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crew-meetups.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`crew meetups failed${detail ? ` — ${detail}` : ""}`);
  }

  console.log("▸ Crew beacon gate — tap to send, stage + time only, live 15 min, reply once, report/block, mutations");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crew-beacon.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`crew beacon failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c4b. Map chat quick replies name the artist in full ────────────────
// A smart chip ("<ARTIST> LIVE", "<ARTIST> 12M") carries the whole name and
// wraps inside the row at 320px instead of cutting at 8 characters.
{
  console.log("▸ Map quick replies gate — smart chips name the artist in full, fit the row at 320px");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-map-quick-replies.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`map quick replies failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c5. ACL 2026 map: art coordinates are not world coordinates ────────
// The plate is the verified first-party 2026 patron map, every stage/amenity
// x/y is a measured row on it, the four satellite anchors are untouched and
// in order, and nothing (Snapchat, Tito's, Beatbox) is anchored off a poster.
{
  console.log("▸ ACL 2026 map gate — verified plate, measured pins, satellite anchors untouched, no poster anchors");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-acl-map-2026.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`ACL 2026 map failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Ultra Miami 2026 ground plate is a projection, not a drawing ─────────
// ultra-2026.svg and every Ultra stage/amenity x/y come out of one transform
// (scripts/build-ultra-map-2026.mjs). A hand edit to either, or an anchor
// moved without rerunning the script, fails here: that drift is exactly what
// the retired ART_WAIVERS entry for this festival was excusing.
{
  console.log("▸ Ultra plate gate — ultra-2026.svg and Ultra x/y are the projection of its anchors");
  try {
    const out = execFileSync(process.execPath, ["scripts/build-ultra-map-2026.mjs", "--check"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Ultra plate failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Lollapalooza and Outside Lands 2026: the same rule for their plates ──
{
  console.log("▸ Park plate gate — lolla-2026.svg, osl-2026.svg and their x/y are the projection of the official maps");
  try {
    const out = execFileSync(process.execPath, ["scripts/build-park-maps-2026.mjs", "--check"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`Park plates failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Georeference tool + EDC Orlando 2026 map pipeline ─────────────────────
// scripts/georef-map.mjs re-derives the grid, scale and centroid edc-orlando
// ships from its own anchors, and build-edco-map-2026.mjs may ship only the
// placeholder until an official 2026 map is pinned by hash.
{
  console.log("▸ Georef gate — EDC Orlando grid re-derived from its anchors; no unpinned map ships");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-georef-map.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`georef failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-c8. An existing festival stamp is corrected only on proof ──────────
// Capture time can show a stamp is wrong; only festivalStampSource can show the
// machine wrote it. A proven fallback stamp with one contradicting claimant is
// corrected (festivalId, night and bucket together). Every other contradiction
// keeps the stamp and goes to Needs Review. tagSource is never the evidence.
{
  console.log("▸ Festival stamp provenance gate — only proven machine stamps corrected, the rest to Needs Review");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-festival-stamp-provenance.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`festival stamp provenance failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Crew radar (15-feature program #2) ───────────────────────────────────
// Share with crew is stage-only: no GPS option, no public link, no
// live_shares writes; crew loc payloads carry no coordinates either way, and
// the stage headcount counts me only while I share. The Crew chip groups my
// crew by stage.
{
  console.log("▸ Crew radar gate — stage-only crew share, radar grouped by stage, expiry across tabs, festival-scoped crew channel");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crew-radar.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`crew radar failed${detail ? ` — ${detail}` : ""}`);
  }
}

// A crew lasts from Join until Leave, across tabs and reloads, and Leave stops
// this phone sending its name and picks.
{
  console.log("▸ Crew membership gate — Join to Leave, across tabs and reloads; nothing sent after Leave");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crew-membership.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`crew membership failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The iPhone app's location goes through its own plugin, so iOS asks once and by name.
{
  console.log("▸ Native location gate — one request, the browser's callbacks, nothing left running");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-native-location.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`native location failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── What other people can send ───────────────────────────────────────────
{
  console.log("▸ Crew chat gate — a room loads by its code and hears only its own channel");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-crew-chat.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`crew chat failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Direct message gate — only the two people in a thread can open it or hear it");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-private-messages.mjs", "--self-test"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`direct messages failed${detail ? ` — ${detail}` : ""}`);
  }
}

{
  console.log("▸ Outside input gate — an invitation link asks first, a crewmate name stays text, sign-in uses pkce");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-outside-input.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 180000 });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`outside input failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 1z-qn. Quick name before sign-in ─────────────────────────────────────
// Opening Me on a fresh install asks "What should Plursky call you?" once
// (skippable, a skip is remembered). The answer is plursky_display_name, and
// crew presence, the picks a crew join shares and the crew recaps carry it
// signed out. Apple sign-in keeps a typed name and fills only an empty one.
{
  console.log("▸ Quick-name gate — local name asked once, shown on every crew door, kept by sign-in");
  try {
    const out = execFileSync(process.execPath, ["scripts/test-quick-name.mjs"],
      { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    process.stdout.write(out);
  } catch (e) {
    const detail = gateDetail(e);
    fail(`quick name failed${detail ? ` — ${detail}` : ""}`);
  }
}

// Browser gates that boot the app serve React/ReactDOM/supabase from
// scripts/vendor/, never the live CDN (f16: a CDN stall failed Season Pass rescue).
{
  console.log("▸ Vendor wired — app-booting browser gates use scripts/vendor/");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-vendor-wired.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`vendor wired failed${detail ? ` — ${detail}` : ""}`);
  }
}

// The parallel split itself: every gate lands in exactly one part, and a gap,
// a repeat or a missing part is caught by the last CI job.
{
  console.log("▸ Verify parts — every gate runs in exactly one part, gaps are caught");
  try {
    process.stdout.write(execFileSync(process.execPath, ["scripts/test-verify-shards.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (e) {
    const detail = gateDetail(e);
    fail(`verify parts failed${detail ? ` — ${detail}` : ""}`);
  }
}

// ── 2. Mount probe ─────────────────────────────────────────────────────────
// scripts/test-mount-probe.mjs: the real index.html in headless Chrome, with
// the pinned CDN scripts served from scripts/vendor/ (no network). Output is
// inherited so its readings and its ✗ line print here unchanged.
try {
  execFileSync(process.execPath, ["scripts/test-mount-probe.mjs"], { cwd: ROOT, stdio: "inherit" });
} catch { fail("mount probe failed (its ✗ line is above)"); }

if (process.env.VERIFY_RECEIPT) fs.writeFileSync(process.env.VERIFY_RECEIPT, JSON.stringify(execFileSync.receipt()));
console.log(process.env.VERIFY_SHARD ? `\n✓ verify part ${process.env.VERIFY_SHARD} passed` : "\n✓ verify gate passed");
