#!/usr/bin/env node
// Issue #740: the Pages deploy must upload and deploy ONE artifact whose name
// is unique per run attempt, and wait for it to be listed before deploying,
// bounded in wall-clock time (step timeout, loop deadline, per-call timeout,
// short sleep) with a transient list error retried, never fatal on its own. Reads .github/workflows/pages.yml; mutations prove each check bites.
import { readFileSync } from "node:fs";

const SRC = readFileSync(new URL("../.github/workflows/pages.yml", import.meta.url), "utf8");

function problems(y) {
  const out = [];
  const up = y.match(/uses: actions\/upload-pages-artifact@v\d+\n\s+with:\n(?:\s+\w+:.*\n)*?\s+name: (.+)\n/);
  const dep = y.match(/uses: actions\/deploy-pages@v\d+\n\s+with:\n\s+artifact_name: (.+)\n/);
  const step = (y.match(/      - name: Wait for the artifact to be listed\n[\s\S]*?(?=      - id: deployment)/) || [""])[0];
  const wait = step.match(/NAME: (.+)\n[\s\S]*?exit 1/);
  if (!up) out.push("upload-pages-artifact has no name:");
  if (!dep) out.push("deploy-pages has no artifact_name:");
  if (!wait) out.push("no bounded wait step before deploy");
  const names = [up?.[1], dep?.[1], wait?.[1]].filter(Boolean).map(s => s.trim());
  if (new Set(names).size > 1) out.push(`artifact names differ: ${names.join(" | ")}`);
  for (const n of names) {
    if (!n.includes("github.run_id") || !n.includes("github.run_attempt")) out.push(`name not unique per attempt: ${n}`);
  }
  if (wait) {
    const num = re => { const m = step.match(re); return m ? Number(m[1]) : null; };
    const stepMin = num(/timeout-minutes: (\d+)/), deadline = num(/deadline=\$\(\(SECONDS \+ (\d+)\)\)/),
      call = num(/timeout (\d+) gh api/), sleep = num(/sleep (\d+)/);
    if (stepMin === null || stepMin > 5) out.push(`wait step has no hard timeout-minutes of at most 5 (${stepMin})`);
    if (deadline === null || deadline > 300) out.push(`wait loop has no deadline of at most 300 s (${deadline})`);
    if (call === null || call > 30) out.push(`list call has no timeout of at most 30 s (${call})`);
    if (sleep === null || sleep > 10) out.push(`sleep between tries is not at most 10 s (${sleep})`);
    if (stepMin !== null && deadline !== null && deadline + (call || 0) > stepMin * 60) out.push("loop deadline plus one call outlives the step timeout");
    if (!/if n=\$\(timeout \d+ gh api[\s\S]*?else[\s\S]*?retrying/.test(step)) out.push("a failed list call is not retried (transient API error must not be fatal)");
  }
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
  ["no step timeout", s => s.replace("        timeout-minutes: 3\n", "")],
  ["sleep raised to 500 s", s => s.replace("sleep 5", "sleep 500")],
  ["loop deadline an hour", s => s.replace("SECONDS + 120", "SECONDS + 3600")],
  ["list call unbounded", s => s.replace("timeout 15 gh api", "gh api")],
  ["list error fatal", s => s.replace(/if n=\$\((timeout 15 gh api[^\n]*)\); then/, "n=$($1)\n            if true; then")],
];
let caught = 0;
for (const [label, f] of MUT) {
  const m = f(SRC);
  if (m === SRC) { console.log(`  ✗ mutation "${label}" did not apply (vacuous)`); fails++; continue; }
  if (problems(m).length) caught++; else { console.log(`  ✗ mutation "${label}" not caught`); fails++; }
}
if (fails) { console.log(`✗ pages artifact name: ${fails} problem(s)`); process.exit(1); }
console.log(`  ✓ pages artifact name: unique per run attempt, same on upload/wait/deploy, bounded wait; ${caught}/${MUT.length} mutations caught`);
