#!/usr/bin/env node
// Browser-launch gate: every Playwright browser launched by a verify gate
// must use the runner's system Chrome when one exists.
//
// CI has Google Chrome but no Playwright headless shell, so a bare
// `chromium.launch()` passes on a Mac (Playwright's own build is installed
// there) and dies on CI with "Executable doesn't exist at …/chrome-headless-shell".
// It happened three times: #408 (2026-11-09), #461 (2026-11-13, sanity runs
// 43499467412, 43512467096, 43512456027) and #464 (2026-11-14, run 43576377000). A local green never exercises the
// CI path, so the check has to be static.
//
// The repo's launch, as in test-acl-w2-now.mjs:
//   const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
//   chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })
// `channel: "chrome"` also resolves to the system Chrome, so it passes too.
//
// Scope: every scripts/test-*.mjs, plus every scripts/ file that verify.mjs
// names on a code line (comment lines name hand-run e2e scripts, which are
// out of scope).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

// Every `<engine>.launch(…)` / `.launchPersistentContext(…)` call in a source,
// with its argument text (balanced parentheses, strings skipped).
export function launchCalls(src) {
  const out = [];
  const re = /\b(chromium|webkit|firefox)\s*\.\s*(launch|launchPersistentContext)\s*\(/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 1, q = null;
    for (; i < src.length && depth; i++) {
      const c = src[i];
      if (q) { if (c === "\\") i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === "`") q = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
    }
    out.push({ line: src.slice(0, m.index).split("\n").length, call: `${m[1]}.${m[2]}`, args: src.slice(m.index + m[0].length, i - 1) });
  }
  return out;
}
export const usesSystemChrome = args => /\bexecutablePath\b/.test(args) || /\bchannel\s*:\s*["'](chrome|msedge)/.test(args);

// ── self-test: the checker must tell the two apart, or a pass means nothing ──
const FIXTURES = [
  ["the repo's launch", 'const b = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });', true],
  ["channel chrome", 'await chromium.launch({ channel: "chrome", headless: true })', true],
  ["bare launch (#461)", "const browser = await chromium.launch();", false],
  ["headless only (#408)", "chromium.launch({ headless: true })", false],
  ["persistent context, no path", 'chromium.launchPersistentContext(dir, { headless: true })', false],
  // passes only if the ")" inside the string does not end the argument text
  ["a ')' inside a string", 'chromium.launch({ args: ["--x=)"], headless: true, executablePath })', true],
];
let selfFail = 0;
for (const [name, src, want] of FIXTURES) {
  const calls = launchCalls(src);
  const got = calls.length === 1 && usesSystemChrome(calls[0].args);
  if (calls.length !== 1 || got !== want) { selfFail++; console.log(`  ✗ self-test "${name}": expected ${want ? "pass" : "flag"}, got ${calls.length} call(s), ${got ? "pass" : "flag"}`); }
}
if (selfFail) { console.error(`\n✗ browser-launch gate: ${selfFail} self-test fixture(s) misread`); process.exit(1); }

// ── the scan ──
const scripts = join(ROOT, "scripts");
const walk = d => readdirSync(d).flatMap(n => {
  const p = join(d, n);
  return statSync(p).isDirectory() ? (n === "node_modules" || n === "vendor" ? [] : walk(p)) : [p];
});
const verifyCode = readFileSync(join(scripts, "verify.mjs"), "utf8").split("\n")
  .filter(l => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
const named = new Set([...verifyCode.matchAll(/scripts\/([A-Za-z0-9_./-]+\.(?:mjs|cjs|js))/g)].map(m => join(scripts, m[1])));
const files = walk(scripts).filter(f => /\.(m?js|cjs)$/.test(f))
  .filter(f => /(^|\/)test-[^/]+\.mjs$/.test(f) || named.has(f))
  .filter(f => f !== fileURLToPath(import.meta.url));   // its own fixtures are strings, not launches
const missingNamed = [...named].filter(f => !existsSync(f));

let calls = 0;
const bad = [];
for (const f of files) {
  for (const c of launchCalls(readFileSync(f, "utf8"))) {
    calls++;
    if (!usesSystemChrome(c.args)) bad.push(`${relative(ROOT, f)}:${c.line}  ${c.call}(${c.args.replace(/\s+/g, " ").trim().slice(0, 60)})`);
  }
}
// A scan that finds nothing has not checked anything.
if (calls < 20) { console.error(`\n✗ browser-launch gate: only ${calls} launch call(s) found in ${files.length} file(s); the scan is broken`); process.exit(1); }
if (bad.length) {
  for (const b of bad) console.log(`  ✗ ${b}`);
  console.error(`\n✗ ${bad.length} browser launch(es) skip the system Chrome — CI has no Playwright headless shell. ` +
    `Use: const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync); ` +
    `chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) })`);
  process.exit(1);
}
console.log(`  ✓ browser launch: ${calls} launch call(s) in ${files.length} gate file(s) use the system Chrome when present · ${FIXTURES.length} self-test fixtures read right` +
  (missingNamed.length ? ` · ${missingNamed.length} name(s) in verify.mjs are not files (ignored)` : ""));
