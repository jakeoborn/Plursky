#!/usr/bin/env node
// Measures where the face is in every artist photo and records it on the ledger
// row (`face`: [x, y, w, h, aspect]), so the app crops to the face instead of
// cutting a head off (Dec 2026: the fixed crop cut or crowded faces the photos
// themselves showed whole). Mac only (Apple's Vision face detector); the app and
// CI only read the result. Rows with no findable face carry no box and keep the
// fixed crop.
//   node scripts/focus-artist-photos.mjs [--check] [--new]
// --new measures only the photos without a box, so another macOS version's detector
// never nudges boxes already looked at (commons-photos.yml, args `--faces`).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// A face against the edge of the photo cannot be brought into the avatar, however the
// app crops: better the plain crop than one aimed at the edge.
export function centred(u, W, H) {
  const side = Math.min(1, Math.max(0.5, Math.max(u[2] * W, u[3] * H) * 2.4));
  const X = Math.min(W - side, Math.max(0, (u[0] + u[2] / 2) * W - side / 2)), Y = Math.min(H - side, Math.max(0, (u[1] + u[3] / 2) * H - side * 0.46));
  return [((u[0] + u[2] / 2) * W - X) / side, ((u[1] + u[3] / 2) * H - Y) / side].every(v => v > 0.1 && v < 0.9);
}

// One face, or as many of the group as fit one round avatar. "The group" is every face at least
// 0.6 the size of the largest; of the crops that hold the most of them, the one nearest
// the middle of the group wins, so a band is never cropped to one member at its edge.
export function pickFace(boxes, width, height) {
  const min = Math.min(width, height), px = b => b[2] * width;
  const list = boxes.filter(b => px(b) >= min * 0.03).sort((a, b) => px(b) - px(a));
  if (!list.length) return null;
  const group = list.filter(b => px(b) >= px(list[0]) * 0.6);
  const union = g => {
    const x = Math.min(...g.map(b => b[0])), y = Math.min(...g.map(b => b[1]));
    return [x, y, Math.max(...g.map(b => b[0] + b[2])) - x, Math.max(...g.map(b => b[1] + b[3])) - y];
  };
  // The crop the app makes for a box (artistFaceStyle in chrome.jsx), then whether every
  // face in it lands inside the circle cut from that crop: its middle 60%, each way. All of
  // it would drop one half of a duo (Deep Dish) to save the edge of an ear.
  const MOST = 0.3;
  const W = width / min, H = height / min;
  const fits = (u, faces) => {
    const side = Math.min(1, Math.max(0.5, Math.max(u[2] * W, u[3] * H) * 2.4));
    const X = Math.min(W - side, Math.max(0, (u[0] + u[2] / 2) * W - side / 2)), Y = Math.min(H - side, Math.max(0, (u[1] + u[3] / 2) * H - side * 0.46));
    const inside = (x, y) => Math.hypot((x * W - X) / side - 0.5, (y * H - Y) / side - 0.5) <= 0.49;
    return faces.every(([x, y, w, h]) => [[-1, 0], [1, 0], [0, -1], [0, 1]].every(([i, k]) => inside(x + w / 2 + i * w * MOST, y + h / 2 + k * h * MOST)));
  };
  const all = union(group), mid = (all[0] + all[2] / 2) * width;
  const off = u => Math.abs((u[0] + u[2] / 2) * width - mid);
  const across = [...group].sort((a, b) => a[0] - b[0]);
  // No two fit: the member nearest the middle, or the larger of two about as near.
  const near = Math.min(...group.map(off));
  let box = group.find(b => off(b) <= near + min * 0.1), held = 1;
  for (let i = 0; i < across.length; i++) for (let k = across.length; k > i + 1; k--) {
    const u = union(across.slice(i, k));
    if (fits(u, across.slice(i, k)) && (k - i > held || (k - i === held && off(u) < off(box)))) { box = u; held = k - i; }
  }
  const c = v => Math.min(1, Math.max(0, v)), r = v => Math.round(v * 1000) / 1000;
  const [bx, by] = [c(box[0]), c(box[1])];
  return [r(bx), r(by), r(Math.min(box[2], 1 - bx)), r(Math.min(box[3], 1 - by)), r(width / height)];
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const root = fileURLToPath(new URL('../', import.meta.url)), path = join(root, 'data/artist-photos/ledger.json');
  const all = JSON.parse(readFileSync(path, 'utf8')), dir = mkdtempSync(join(tmpdir(), 'faces-'));
  const ledger = process.argv.includes('--new') ? all.filter(r => !r.face) : all;
  try {
    execFileSync('swiftc', ['-O', join(root, 'scripts/focus-artist-photos.swift'), '-o', join(dir, 'faces')]);
    const out = execFileSync(join(dir, 'faces'), ledger.map(r => r.asset), { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
    const found = new Map(out.trim().split('\n').map(l => { const [f, w, h, ...b] = l.split('\t'); return [f, pickFace(b.map(s => s.split(',').map(Number)), +w, +h)]; }));
    let n = 0, moved = 0;
    for (const r of ledger) {
      if (!found.has(r.asset)) throw new Error('unreadable photo: ' + r.asset);
      let face = found.get(r.asset);
      if (face && !centred(face, Math.max(face[4], 1), Math.max(1 / face[4], 1))) face = null;
      if (JSON.stringify(face ?? undefined) !== JSON.stringify(r.face)) moved++;
      if (face) { r.face = face; n++; } else delete r.face;
    }
    console.log(`faces: ${n} of ${ledger.length} photos, ${moved} rows changed`);
    if (process.argv.includes('--check')) process.exitCode = moved ? 1 : 0;
    else writeFileSync(path, JSON.stringify(all, null, 2) + '\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
