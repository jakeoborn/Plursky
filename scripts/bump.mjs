#!/usr/bin/env node
// The cache-bust version is no longer bumped by hand.
//
// It used to be a vNNN string moved in lockstep across index.html, sw.js and
// app.jsx. Every PR bumped it, so two open PRs always conflicted on it (212 of
// 470 conflicted catch-up merges since Oct 1 were that number alone). Now the
// repo carries the placeholder from scripts/lib/app-version.mjs and the deploy
// (.github/workflows/pages.yml) and the native build (scripts/build.mjs) stamp
// a hash of the app shell in its place.
//
//   node scripts/bump.mjs           # print the version this tree would deploy as
//   node scripts/bump.mjs --check   # CI: the committed files carry the placeholder
//                                   #     and no hand-written vNNN version
//   node scripts/bump.mjs --next    # old habit: does nothing, says why
//
// Kept under this name because CI, package.json ("npm run bump") and older
// branches' habits all call it.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { PLACEHOLDER, STAMPED, computeVersion, checkPlaceholders } from "./lib/app-version.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");

const arg = process.argv[2];
if (arg === "--check") {
  const problems = checkPlaceholders(read);
  if (problems.length) {
    console.error("✗ app version check:\n  " + problems.join("\n  "));
    process.exit(1);
  }
  console.log(`✓ app version: ${STAMPED.join(", ")} carry ${PLACEHOLDER}; this tree deploys as ${computeVersion(ROOT)}`);
} else if (arg === undefined) {
  console.log(computeVersion(ROOT));
} else {
  console.log(`Nothing to bump: the deploy stamps the version from the app's content (this tree: ${computeVersion(ROOT)}). Keep ${PLACEHOLDER} in the files.`);
}
