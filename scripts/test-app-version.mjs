#!/usr/bin/env node
// Self-test for scripts/lib/app-version.mjs (the content-hash app version).
// Part 1 uses a tiny fixture site, so each claim is checked in isolation.
// Part 2 checks the real tree: placeholder only where it belongs, and a stamped
// copy of the real shell files comes out whole.
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACEHOLDER, VERSION_RE, STAMPED, shellFiles, computeVersion, stampVersion, checkPlaceholders } from "./lib/app-version.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0;
const fail = (m) => { console.error(`✗ app version: ${m}`); process.exit(1); };
const ok = (c, m) => { checks++; if (!c) fail(m); };
const throws = (fn, re, m) => { checks++; try { fn(); } catch (e) { if (re.test(e.message)) return; fail(`${m}: wrong error ${e.message}`); } fail(`${m}: did not throw`); };

// ── Part 1: fixture site ────────────────────────────────────────────────────
const site = (files) => {
  const d = mkdtempSync(join(tmpdir(), "app-version-"));
  for (const [f, t] of Object.entries(files)) { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); }
  return d;
};
const base = {
  "index.html": `<script src="build/app.js?v=${PLACEHOLDER}"></script><link href="style.css?v=${PLACEHOLDER}"><script src="https://cdn.example/x.js?v=9"></script>\n<script>const APP_VERSION = '${PLACEHOLDER}';</script>`,
  "sw.js": `const CACHE = 'plursky-${PLACEHOLDER}';\nconst APP_VER = '${PLACEHOLDER}';\nconst LOCAL = [\n  './',\n  './icon.png',\n  \`./data/a.js?v=\${APP_VER}\`,\n];\n`,
  "app.jsx": `const v = { version: "${PLACEHOLDER}" };`,
  "build/app.js": `var v = { version: "${PLACEHOLDER}" };`,
  "style.css": "body{}", "icon.png": "png", "data/a.js": "a", "docs/notes.md": "notes",
};
const dirs = [];
try {
  const d = site(base); dirs.push(d);
  const files = shellFiles(d);
  ok(JSON.stringify(files) === JSON.stringify(["build/app.js", "data/a.js", "icon.png", "index.html", "style.css", "sw.js"]),
    `shell = index.html's versioned assets + sw.js LOCAL, no CDN, no docs: ${files}`);
  const v0 = computeVersion(d);
  ok(VERSION_RE.test(v0) && v0 !== PLACEHOLDER, `version format v+10 hex: ${v0}`);
  ok(computeVersion(d) === v0, "same tree, same version");

  // Moves when a shell file changes, by any route; stays put otherwise.
  const moved = (edit, label) => { const e = site({ ...base, ...edit }); dirs.push(e); return computeVersion(e) !== v0; };
  ok(moved({ "data/a.js": "a2" }), "a precached data file changes the version");
  ok(moved({ "build/app.js": base["build/app.js"] + "\n" }), "a loaded script changes the version");
  ok(moved({ "style.css": "body{x}" }), "a stylesheet changes the version");
  ok(moved({ "index.html": base["index.html"] + "\n" }), "index.html changes the version");
  ok(moved({ "sw.js": base["sw.js"] + "\n" }), "sw.js changes the version");
  ok(!moved({ "docs/notes.md": "other notes" }), "a file the app never loads does NOT change the version");
  ok(!moved({ "app.jsx": base["app.jsx"] + "\n" }), "an uncompiled source the page never loads does NOT change it");
  throws(() => { const e = site({ ...base }); dirs.push(e); rmSync(join(e, "icon.png")); computeVersion(e); }, /missing: icon\.png/, "a missing shell file refuses");

  // Stamping.
  const s = site(base); dirs.push(s);
  const v = stampVersion(s);
  ok(v === v0, "stamp uses the computed version");
  for (const f of STAMPED) {
    const t = readFileSync(join(s, f), "utf8");
    ok(!t.includes(PLACEHOLDER) && t.includes(v), `${f}: placeholder replaced by ${v}`);
  }
  ok(readFileSync(join(s, "index.html"), "utf8").split(v).length - 1 === 3, "every occurrence in a file is stamped");
  throws(() => stampVersion(s, v), /no v0000000000 to stamp/, "stamping twice refuses");
  throws(() => stampVersion(site(base), "v123"), /not a stamp/, "a malformed version refuses");
  throws(() => stampVersion(site(base), PLACEHOLDER), /not a stamp/, "the placeholder itself refuses");
  const partial = site(base); dirs.push(partial); rmSync(join(partial, "app.jsx"));
  ok(stampVersion(partial, v) === v, "dist-style copy without app.jsx still stamps");
  const noSw = site(base); dirs.push(noSw); rmSync(join(noSw, "sw.js"));
  throws(() => stampVersion(noSw, v), /sw\.js is missing/, "a copy without sw.js refuses");

  // The committed-files check catches a hand-written version in each spot.
  const read = (over) => (f) => over[f] ?? base[f];
  ok(checkPlaceholders(read({})).length === 0, "control: the fixture passes the check");
  for (const [f, bad] of [
    ["index.html", base["index.html"].replace(`app.js?v=${PLACEHOLDER}`, "app.js?v=v698")],
    ["index.html", base["index.html"].replace(`APP_VERSION = '${PLACEHOLDER}'`, "APP_VERSION = 'v698'")],
    ["sw.js", base["sw.js"].replace(`plursky-${PLACEHOLDER}`, "plursky-v698")],
    ["app.jsx", base["app.jsx"].replace(PLACEHOLDER, "v698")],
    ["build/app.js", `${base["build/app.js"]}\nvar s = "Plursky · v3f9a2c10ab";`],
  ]) ok(checkPlaceholders(read({ [f]: bad })).some((p) => p.startsWith(f)), `check catches a hand-written version in ${f}: ${bad.slice(0, 60)}`);
  ok(checkPlaceholders(read({ "app.jsx": base["app.jsx"] + "\n// shipped in (v196)" })).length === 0, "a historical version in a comment is not flagged");
} finally {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
}

// ── Part 2: the real tree ───────────────────────────────────────────────────
const problems = checkPlaceholders((f) => readFileSync(join(ROOT, f), "utf8"));
ok(problems.length === 0, `committed files: ${problems.join("; ")}`);
const carriers = execFileSync("git", ["grep", "-l", "-F", PLACEHOLDER, "--", ".", ":!scripts/lib/app-version.mjs", ":!scripts/test-app-version.mjs", ":!.github/workflows/pages.yml", ":!scripts/memory/build-memory-index.mjs", ":!*.md"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n").sort();
ok(JSON.stringify(carriers) === JSON.stringify([...STAMPED].sort()), `the placeholder lives only in ${STAMPED}: found in ${carriers}`);
const real = computeVersion(ROOT);
ok(VERSION_RE.test(real), `the real tree computes a version: ${real}`);
const copy = mkdtempSync(join(tmpdir(), "app-version-real-"));
try {
  for (const f of STAMPED) { mkdirSync(dirname(join(copy, f)), { recursive: true }); copyFileSync(join(ROOT, f), join(copy, f)); }
  stampVersion(copy, real);
  for (const f of STAMPED) {
    const before = readFileSync(join(ROOT, f), "utf8").split(PLACEHOLDER).length - 1;
    const t = readFileSync(join(copy, f), "utf8");
    ok(!t.includes(PLACEHOLDER) && t.split(real).length - 1 === before, `real ${f}: all ${before} placeholder(s) stamped`);
  }
} finally {
  rmSync(copy, { recursive: true, force: true });
}

console.log(`✓ app version: ${checks} checks (shell = loaded files only, moves on any shell change and on nothing else, stamps every spot, refuses double/malformed stamps, catches hand-written versions; this tree deploys as ${real})`);
