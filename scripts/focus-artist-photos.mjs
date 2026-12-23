#!/usr/bin/env node
// Measures where the face is in every artist photo and records it on the ledger
// row (`face`: [x, y, w, h, aspect], and `group` where the wide header fits more of a band), so the app crops to the face instead of
// cutting a head off (Dec 2026: the fixed crop cut or crowded faces the photos
// themselves showed whole). Mac only (Apple's Vision face detector); the app and
// CI only read the result. Rows with no findable face carry no box and keep the
// fixed crop.
//   node scripts/focus-artist-photos.mjs [--check]
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// One face, or as many of the group as fit one square. "The group" is every face at least
// 0.6 the size of the largest; of the squares that hold the most of them, the one nearest
// the middle of the group wins, so a band is never cropped to one member at its edge.
// With `aspect` the frame is that wide instead of square (the artist page's header).
export const BANNER = 390 / 330;
export function pickFace(boxes, width, height, aspect = 1) {
  const best = pick(boxes, width, height, aspect);
  return best && best.box;
}
// The wider header's own box, only when it holds more of the group than the square does:
// Above & Beyond are three, and a square has room for two of them.
export function pickGroup(boxes, width, height) {
  const square = pick(boxes, width, height, 1), wide = pick(boxes, width, height, BANNER);
  return wide && wide.held > square.held ? wide.box : null;
}
function pick(boxes, width, height, aspect) {
  const fw = Math.min(width, height * aspect), fh = Math.min(height, width / aspect);
  const min = Math.min(width, height), px = b => b[2] * width;
  const list = boxes.filter(b => px(b) >= min * 0.03).sort((a, b) => px(b) - px(a));
  if (!list.length) return null;
  const group = list.filter(b => px(b) >= px(list[0]) * 0.6);
  const union = g => {
    const x = Math.min(...g.map(b => b[0])), y = Math.min(...g.map(b => b[1]));
    return [x, y, Math.max(...g.map(b => b[0] + b[2])) - x, Math.max(...g.map(b => b[1] + b[3])) - y];
  };
  const fits = u => u[2] * width <= fw * 0.94 && u[3] * height <= fh * 0.94;
  const all = union(group), mid = (all[0] + all[2] / 2) * width;
  const off = u => Math.abs((u[0] + u[2] / 2) * width - mid);
  const across = [...group].sort((a, b) => a[0] - b[0]);
  let box = list[0], held = 1;
  for (let i = 0; i < across.length; i++) for (let k = across.length; k > i + 1; k--) {
    const u = union(across.slice(i, k));
    if (fits(u) && (k - i > held || (k - i === held && off(u) < off(box)))) { box = u; held = k - i; }
  }
  const c = v => Math.min(1, Math.max(0, v)), r = v => Math.round(v * 1000) / 1000;
  const [bx, by] = [c(box[0]), c(box[1])];
  return { held, box: [r(bx), r(by), r(Math.min(box[2], 1 - bx)), r(Math.min(box[3], 1 - by)), r(width / height)] };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('../', import.meta.url)), path = join(root, 'data/artist-photos/ledger.json');
  const ledger = JSON.parse(readFileSync(path, 'utf8')), dir = mkdtempSync(join(tmpdir(), 'faces-'));
  try {
    execFileSync('swiftc', ['-O', join(root, 'scripts/focus-artist-photos.swift'), '-o', join(dir, 'faces')]);
    const out = execFileSync(join(dir, 'faces'), ledger.map(r => r.asset), { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
    const found = new Map(out.trim().split('\n').map(l => { const [f, w, h, ...b] = l.split('\t'); const boxes = b.map(s => s.split(',').map(Number)); return [f, { face: pickFace(boxes, +w, +h), group: pickGroup(boxes, +w, +h) }]; }));
    let n = 0, moved = 0;
    for (const r of ledger) {
      if (!found.has(r.asset)) throw new Error('unreadable photo: ' + r.asset);
      const { face, group } = found.get(r.asset);
      if (JSON.stringify([face, group]) !== JSON.stringify([r.face ?? null, r.group ?? null])) moved++;
      if (group) r.group = group; else delete r.group;
      if (face) { r.face = face; n++; } else delete r.face;
    }
    console.log(`faces: ${n} of ${ledger.length} photos, ${moved} rows changed`);
    if (process.argv.includes('--check')) process.exitCode = moved ? 1 : 0;
    else writeFileSync(path, JSON.stringify(ledger, null, 2) + '\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
