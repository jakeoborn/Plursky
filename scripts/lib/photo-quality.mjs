// Which photos are good enough to show (the owner's rule, Dec 29 2026: "only an
// actually objective good photo can be used"). Two halves:
//   * data/artist-photos/rejected.json: Commons files a person looked at and
//     turned down (blurry, grainy, too dark, washed in one stage color, face
//     hidden or tiny). No script may add one again;
//   * a size floor. An artist page fills a phone's width, about 1,180 device
//     pixels, so a small original is stretched soft however good the picture is.
// A photo that fails either is not used. The page then shows Spotify's photo of
// the matched artist, or the act's initials.
import { readFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

export const WIDTH = 960;      // the Wikimedia thumbnail size photos are made from
export const MIN_SIDE = 700;   // shortest side of an original, for a new photo
const FILE = new URL('../../data/artist-photos/rejected.json', import.meta.url);
export const fileName = t => { let s = String(t).replace(/^.*\/wiki\//, '').replace(/^File:/, ''); try { s = decodeURIComponent(s); } catch {} return s.replace(/_/g, ' '); };
const REJECTED = new Set(Object.keys(JSON.parse(readFileSync(FILE, 'utf8')).files).map(fileName));
export const isRejected = title => REJECTED.has(fileName(title));
export const bigEnough = (w, h) => Math.min(w, h) >= MIN_SIDE;

// Portrait photos are stored 800 wide, landscape 960: both fill the artist
// page's photo at about its real size, for half the weight of a 1,280 copy.
// `crop` is a part of the picture as fractions: [left, top, width, height].
export function toWebp(src, out, w, h, crop) {
  const part = crop ? ['-crop', ...[crop[0] * w, crop[1] * h, crop[2] * w, crop[3] * h].map(n => String(Math.floor(n)))] : [];
  if (crop) [w, h] = [Math.floor(crop[2] * w), Math.floor(crop[3] * h)];
  const size = crop && h <= w && w > WIDTH ? ['-resize', String(WIDTH), '0'] : h > w && w > 800 ? ['-resize', '800', '0'] : [];
  try { execFileSync('cwebp', ['-quiet', '-q', '74', '-metadata', 'none', ...part, ...size, src, '-o', out]); } finally { unlinkSync(src); }
}
// Width and height out of a WebP file's header (lossy, lossless or extended).
export function webpSize(buf) {
  const kind = buf.toString('latin1', 12, 16);
  if (kind === 'VP8 ') return [buf.readUInt16LE(26) & 0x3fff, buf.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') { const b = buf.readUInt32LE(21); return [(b & 0x3fff) + 1, ((b >> 14) & 0x3fff) + 1]; }
  if (kind === 'VP8X') return [buf.readUIntLE(24, 3) + 1, buf.readUIntLE(27, 3) + 1];
  throw new Error('not a WebP file');
}
