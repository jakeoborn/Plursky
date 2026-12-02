// The web app's cache-bust version, derived from content instead of committed.
//
// The repo carries a fixed placeholder (PLACEHOLDER) everywhere the version
// appears: index.html's ?v= query strings and APP_VERSION, sw.js's cache name
// and APP_VER, and the version shown in app.jsx (and its compiled build/app.js).
// At deploy (.github/workflows/pages.yml) and at native build (build.mjs), the
// placeholder is replaced by "v" + 10 hex digits of a hash over the APP SHELL:
// index.html, sw.js and every file they load or precache. So the version moves
// exactly when a file the app runs changes, and a docs- or data-only merge never
// makes every installed copy wipe its cache and reload.
//
// Because the committed value never changes, two branches can no longer
// conflict over it (measured: 212 of 470 catch-up merge conflicts since Oct 1
// came from the hand-bumped number alone).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export const PLACEHOLDER = "v0000000000";
export const VERSION_RE = /^v[0-9a-f]{10}$/;
// Files that carry the placeholder. stampVersion refuses if any lacks it, and
// the self-test fails if the placeholder turns up anywhere else.
export const STAMPED = ["index.html", "sw.js", "app.jsx", "build/app.js"];

const local = (p) => {
  const clean = p.replace(/^\.\//, "").split("?")[0].split("#")[0];
  if (!clean || /^[a-z][a-z0-9+.-]*:/i.test(clean) || clean.startsWith("//")) return null;
  return clean === "" ? "index.html" : clean;
};

// Every own-origin file the shell loads: index.html's versioned src/href
// attributes, and sw.js's LOCAL precache list. Sorted, deduplicated.
export function shellFiles(root) {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const sw = readFileSync(join(root, "sw.js"), "utf8");
  const files = new Set(["index.html", "sw.js"]);
  for (const m of html.matchAll(/(?:src|href)=["']([^"']+)\?v=[^"']*["']/g)) {
    const p = local(m[1]); if (p) files.add(p);
  }
  const block = sw.match(/const LOCAL = \[([\s\S]*?)\n\];/);
  if (!block) throw new Error("sw.js: no `const LOCAL = [ … ];` precache list found");
  for (const m of block[1].matchAll(/['`](\.\/[^'`]*)['`]/g)) {
    const p = m[1] === "./" ? "index.html" : local(m[1]);
    if (p) files.add(p);
  }
  return [...files].sort();
}

// Hash of the shell as committed (placeholder in place), so the same tree
// always gives the same version on any machine.
export function computeVersion(root) {
  const h = createHash("sha256");
  for (const f of shellFiles(root)) {
    const abs = join(root, f);
    if (!existsSync(abs)) throw new Error(`app shell file is missing: ${f}`);
    h.update(f).update("\0").update(readFileSync(abs)).update("\0");
  }
  return "v" + h.digest("hex").slice(0, 10);
}

// Replace the placeholder in every STAMPED file under root. Returns the version.
// A partial copy (dist/ for iOS has no app.jsx) may lack a STAMPED source file,
// but never index.html or sw.js: those two are the shell.
export function stampVersion(root, version = computeVersion(root)) {
  if (!VERSION_RE.test(version) || version === PLACEHOLDER) throw new Error(`not a stamp: ${version}`);
  for (const f of STAMPED) {
    const abs = join(root, f);
    if (!existsSync(abs)) {
      if (f === "index.html" || f === "sw.js") throw new Error(`${f} is missing from ${root}`);
      continue;
    }
    const text = readFileSync(abs, "utf8");
    if (!text.includes(PLACEHOLDER)) throw new Error(`${f} has no ${PLACEHOLDER} to stamp (already stamped, or the placeholder was edited out)`);
    writeFileSync(abs, text.split(PLACEHOLDER).join(version));
  }
  return version;
}

// Comments are not version tokens: app.jsx and spotify.jsx carry historical
// "(v196)" / "// vNNN" notes. Blanked, not deleted, so line numbers stay true;
// `(?<!:)` keeps "https://" from opening a comment.
const stripComments = (src) =>
  src
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/\S/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/\S/g, " "))
    .replace(/(?<!:)\/\/[^\n]*/g, (m) => m.replace(/\S/g, " "));

// The committed files must carry the placeholder and no hand-written version.
// read(f) returns a STAMPED file's text. Returns a list of problems.
export function checkPlaceholders(read) {
  const problems = [];
  for (const f of STAMPED) {
    const src = read(f);
    if (!src.includes(PLACEHOLDER)) problems.push(`${f}: no ${PLACEHOLDER} placeholder`);
    const code = stripComments(src);
    for (const m of code.matchAll(/(?:\?v=|plursky-|APP_VER(?:SION)?\s*=\s*['"]|version:\s*["']|Plursky · )(v(?!0000000000\b)[0-9a-f]{3,10})\b/g)) {
      const line = code.slice(0, m.index).split("\n").length;
      problems.push(`${f}:${line}: hand-written version ${m[1]} (use ${PLACEHOLDER}; the deploy stamps it)`);
    }
  }
  return problems;
}
