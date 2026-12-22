// Reads data/festival-gallery.js (window.PLURSKY_FESTIVAL_GALLERY) for the
// static page generators. Galleries are keyed by festival series: the
// registry id without its year, so every edition of a festival shares one.
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export function loadGallery(root) {
  const file = path.join(root, 'data', 'festival-gallery.js');
  if (!existsSync(file)) return {};
  const m = readFileSync(file, 'utf8').match(/Object\.freeze\(([\s\S]*)\);\s*$/);
  if (!m) throw new Error('data/festival-gallery.js: no Object.freeze({...}) body');
  return JSON.parse(m[1]);
}
export const seriesOf = (id) => String(id).replace(/-\d{4}$/, '');
export function galleryFor(gallery, id) {
  return gallery[seriesOf(id)] || [];
}
// "CC-BY-SA-4.0" -> "CC BY-SA 4.0", "CC0-1.0" -> "CC0 1.0".
export function licenseLabel(id) {
  const s = String(id || '');
  const m = s.match(/^CC-(.+)-(\d\.\d)$/);
  if (m) return `CC ${m[1]} ${m[2]}`;
  return s.replace(/-(\d\.\d)$/, ' $1');
}
