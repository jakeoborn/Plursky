// Reads data/festival-safety.js (window.PLURSKY_FESTIVAL_SAFETY) for the gate
// and the live link check.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function loadSafety(root) {
  const ctx = { window: {} };
  vm.runInNewContext(readFileSync(path.join(root, 'data', 'festival-safety.js'), 'utf8'), ctx);
  return JSON.parse(JSON.stringify(ctx.window.PLURSKY_FESTIVAL_SAFETY));
}
