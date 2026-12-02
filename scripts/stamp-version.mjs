#!/usr/bin/env node
// Stamp the content-hash app version into a copy of the site.
//
//   node scripts/stamp-version.mjs <dir>      # stamp <dir>, print the version
//   node scripts/stamp-version.mjs --print    # print this tree's version only
//
// Used by .github/workflows/pages.yml on the copy it publishes. Never run it on
// the repo itself: the committed files must keep the placeholder (verify checks).
import { resolve } from "node:path";
import { computeVersion, stampVersion } from "./lib/app-version.mjs";

const arg = process.argv[2];
if (!arg) {
  console.error("usage: node scripts/stamp-version.mjs <dir> | --print");
  process.exit(1);
}
if (arg === "--print") {
  console.log(computeVersion(process.cwd()));
} else {
  const dir = resolve(arg);
  if (dir === resolve(process.cwd())) {
    console.error("Refusing to stamp the working tree: stamp a copy (the repo keeps the placeholder).");
    process.exit(1);
  }
  console.log(stampVersion(dir));
}
