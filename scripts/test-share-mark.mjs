#!/usr/bin/env node
// The plursky.com mark on exported cards reads at feed size (board M24).
//
// A 1080-wide card shows about 393pt wide on a phone. The floor, defined once
// in recap-engine.jsx: 30px per 1080px of canvas width, bold, 90% ink or more.
//   A. _shareMarkPx/_drawShareMark (compiled build/recap-engine.js, in a vm
//      with a recording canvas) hold the floor at 540, 1080 and 2070 wide,
//      draw bold, restore the context, and honour a larger size;
//   B. every _drawShareMark call in recap-engine.jsx passes W and an ink of
//      90% or more (default ink counts);
//   C. any plursky.com text drawn WITHOUT the helper is at least 30px under an
//      opaque or 90%+ fill (today: the video end card's 48px white line).
// Mutations at the end prove each check can fail.
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const JSX = readFileSync(join(ROOT, "recap-engine.jsx"), "utf8");
const BUILT = readFileSync(join(ROOT, "build", "recap-engine.js"), "utf8");

function decl(src, name) {
  src = "\n" + src;
  const f = src.match(new RegExp(`\\n(function ${name}\\([\\s\\S]*?\\n}\\n)`));
  if (f) return f[1];
  const v = src.match(new RegExp(`\\n(var ${name} = [^\\n]*;)\\n`));
  if (v) return v[1];
  throw new Error(`harness: ${name} not found`);
}
const alphaOf = (c) => {
  const m = /rgba\([^)]*,\s*([\d.]+)\s*\)/.exec(c || "");
  return m ? Number(m[1]) : 1;
};

let checks = 0, failed = 0;
const fails = [];
const check = (ok, msg) => { checks++; if (!ok) { failed++; fails.push(msg); } };

function suite(jsx, built) {
  checks = 0; failed = 0; fails.length = 0;
  // ── A ──
  const ctxVm = { Math };
  vm.createContext(ctxVm);
  vm.runInContext(["SHARE_MARK_PX_PER_1080", "_shareMarkPx", "_drawShareMark"].map(n => decl(built, n)).join("\n"), ctxVm);
  for (const W of [540, 1080, 2070]) {
    const want = Math.ceil(30 * Math.min(W, 1080) / 1080);
    const log = [];
    const fake = { save: () => log.push("save"), restore: () => log.push("restore"), fillText: (t) => log.push(["text", t, fake.font, fake.fillStyle]) };
    ctxVm._drawShareMark(fake, "plursky.com", 0, 0, { W });
    const t = log.find(x => Array.isArray(x));
    const px = Number((/(\d+)px/.exec(t?.[2] || "") || [])[1]);
    check(px >= want, `A. ${W}-wide mark is ${px}px, floor ${want}px`);
    check(/^700 /.test(t?.[2] || ""), `A. ${W}-wide mark is bold`);
    check(alphaOf(t?.[3]) >= 0.9, `A. ${W}-wide default ink is ${t?.[3]}`);
    check(log[0] === "save" && log.at(-1) === "restore", `A. ${W}-wide mark saves and restores the context`);
  }
  check(ctxVm._shareMarkPx(1080, 44) === 44, "A. a larger requested size is kept");
  // ── B ──
  const calls = [...jsx.matchAll(/_drawShareMark\(ctx,([^\n]*)\);/g)].map(m => m[1]);
  check(calls.length >= 9, `B. harness: ${calls.length} _drawShareMark calls, expected every card (9+)`);
  for (const c of calls) {
    check(/\{\s*W\b/.test(c), `B. a mark call does not pass W: ${c.trim().slice(0, 60)}`);
    const ink = /ink:\s*"([^"]+)"/.exec(c);
    if (ink) check(alphaOf(ink[1]) >= 0.9, `B. a mark call's ink is under 90%: ${ink[1]}`);
  }
  // ── C ──
  const lines = jsx.split("\n");
  lines.forEach((l, i) => {
    if (!/fillText\([^)]*plursky\.com/i.test(l) || /_drawShareMark/.test(l)) return;
    let font = null, fill = null;
    for (let j = i; j >= Math.max(0, i - 20) && (!font || !fill); j--) {
      if (!font) { const f = /ctx\.font = [`"]([^`"]+)[`"]/.exec(lines[j]); if (f) font = f[1]; }
      if (!fill) { const f = /ctx\.fillStyle = "([^"]+)"/.exec(lines[j]); if (f) fill = f[1]; }
    }
    const px = Number((/(\d+)px/.exec(font || "") || [])[1]);
    check(px >= 30 && alphaOf(fill) >= 0.9, `C. recap-engine.jsx:${i + 1} draws plursky.com at ${px || "?"}px, fill ${fill} without _drawShareMark`);
  });
  return failed;
}

const real = suite(JSX, BUILT);
for (const f of fails) console.log(`  ✗  ${f}`);
const realChecks = checks;
const MUTANTS = [
  ["floor lowered", (j, b) => [j, b.replace("SHARE_MARK_PX_PER_1080 = 30", "SHARE_MARK_PX_PER_1080 = 20")]],
  ["helper drops bold", (j, b) => [j, b.replace("`700 ${_shareMarkPx", "`400 ${_shareMarkPx")]],
  ["faint ink on a call", (j, b) => [j.replace('ink: "rgba(26,18,13,0.9)"', 'ink: "rgba(26,18,13,0.6)"'), b]],
  ["raw small mark", (j, b) => [j.replace('_drawShareMark(ctx, "plursky.com", W - 60, H - 55, { W, align: "right" });',
    'ctx.fillStyle = "rgba(247,237,224,0.7)";\n  ctx.font = "italic 400 24px serif";\n  ctx.fillText("plursky.com", W - 60, H - 55);'), b]],
];
let killed = 0;
for (const [name, mut] of MUTANTS) {
  const [j, b] = mut(JSX, BUILT);
  if (j === JSX && b === BUILT) { console.log(`  ✗  mutant did not apply: ${name}`); continue; }
  let f; try { f = suite(j, b); } catch { f = 1; }
  if (f > 0) killed++; else console.log(`  ✗  mutant survived: ${name}`);
}
console.log(`share mark: ${realChecks - real}/${realChecks} checks, ${killed}/${MUTANTS.length} mutants killed`);
process.exit(real || killed !== MUTANTS.length ? 1 : 0);
