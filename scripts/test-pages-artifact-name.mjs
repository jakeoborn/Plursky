#!/usr/bin/env node
// Issue #740: the Pages deploy must upload and deploy ONE artifact whose name
// is unique per run attempt, and wait (bounded) for it to be listed before
// deploying. Reads .github/workflows/pages.yml; mutations prove each check bites.
import { readFileSync } from "node:fs";

const SRC = readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");

function problems(y) {
  const out = [];
  const up = y.match(/uses: actions\/upload-pages-artifact@v\d+\n\s+with:\n(?:\s+\w+:.*\n)*?\s+name: (.+)\n/);
  const dep = y.match(/uses: actions\/deploy-pages@v\d+\n\s+with:\n\s+artifact_name: (.+)\n/);
  const wait = y.match(/name: Wait for the artifact to be listed[\s\S]*?NAME: (.+)\n[\s\S]*?seq 1 (\d+)[\s\S]*?exit 1/);
  if (!up) out.push("upload-pages-artifact has no name:");
  if (!dep) out.push("deploy-pages has no artifact_name:");
  if (!wait) out.push("no bounded wait step before deploy");
  const names = [up?.[1], dep?.[1], wait?.[1]].filter(Boolean).map(s => s.trim());
  if (new Set(names).size > 1) out.push(`artifact names differ: ${names.join(" | ")}`);
  for (const n of names) {
    if (!n.includes("github.run_id") || !n.includes("github.run_attempt")) out.push(`name not unique per attempt: ${n}`);
  }
  if (wait && Number(wait[2]) > 60) out.push(`wait is not bounded tightly (${wait[2]} tries)`);
  const iUp = y.indexOf("upload-pages-artifact"), iWait = y.indexOf("Wait for the artifact"), iDep = y.indexOf("deploy-pages@");
  if (!(iUp < iWait && iWait < iDep)) out.push("order must be upload, wait, deploy");
  if (!/permissions:[\s\S]*?actions: read/.test(y)) out.push("missing actions: read permission for the artifact list");
  return out;
}

let fails = 0;
const real = problems(SRC);
for (const p of real) { console.log(`  ✗ ${p}`); fails++; }

const MUT = [
  ["default name on upload", s => s.replace(/(upload-pages-artifact@v\d+\n\s+with:\n\s+path: _site\n)\s+name: .+\n/, "$1")],
  ["deploy without artifact_name", s => s.replace(/\n\s+with:\n\s+artifact_name: .+(?=\n)/, "")],
  ["deploy name differs", s => s.replace(/artifact_name: github-pages-/, "artifact_name: pages-")],
  ["name without attempt", s => s.replaceAll("-${{ github.run_attempt }}", "")],
  ["no wait step", s => s.replace(/      - name: Wait for the artifact to be listed[\s\S]*?(?=      - id: deployment)/, "")],
  ["no actions: read", s => s.replace("  actions: read\n", "")],
];
let caught = 0;
for (const [label, f] of MUT) {
  const m = f(SRC);
  if (m === SRC) { console.log(`  ✗ mutation "${label}" did not apply (vacuous)`); fails++; continue; }
  if (problems(m).length) caught++; else { console.log(`  ✗ mutation "${label}" not caught`); fails++; }
}
if (fails) { console.log(`✗ pages artifact name: ${fails} problem(s)`); process.exit(1); }
console.log(`  ✓ pages artifact name: unique per run attempt, same on upload/wait/deploy, bounded wait; ${caught}/${MUT.length} mutations caught`);
