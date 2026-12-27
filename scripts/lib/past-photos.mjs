// The photo a festival's tile on /past/ is made from: its first gallery photo,
// else its card photo, never key art or a logo. The app's festivalPhotoFor
// (home.jsx) picks the same way when no year is asked for.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const cache = new Map();
function ledgers(root) {
  if (!cache.has(root)) {
    const w = {}; w.window = w; vm.createContext(w);
    for (const f of ['data/festival-gallery.js', 'data/festival-art.js']) vm.runInContext(readFileSync(path.join(root, f), 'utf8'), w);
    cache.set(root, w);
  }
  return cache.get(root);
}
export function pastPhotoSource(root, fid) {
  const w = ledgers(root), pic = (w.PLURSKY_FESTIVAL_GALLERY[fid] || [])[0];
  if (pic) return pic.file;
  const art = w.PLURSKY_FESTIVAL_ART, id = Object.keys(art).filter(k => k.replace(/-\d{4}$/, '') === fid && art[k].kind === 'photo').sort().pop();
  return (id && art[id].card) || null;
}
