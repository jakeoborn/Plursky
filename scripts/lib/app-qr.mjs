// The desktop App Store QR on festival pages: one file, pinned by hash.
// app-qr.svg was decoded (jsQR, at full size and at the 112 px it renders) to
// https://apps.apple.com/us/app/plursky-live/id6768888507. A QR that does not
// scan is worse than none: regenerate it, decode it again, then update the hash.
// Shared by test-app-qr.mjs (placement) and test-festival-pages.mjs, whose
// "own plate only" image rule admits this one path ONLY while the bytes match
// (Jake 2026-11-29, option (a): "A if you agree" in the Slack thread, "Yes" in the terminal).
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const APP_QR_SRC = '/app-qr.svg';
export const APP_QR_SHA256 = '4d1159ebd6b7a08af8266ee0f1d9b35477ab13118c6505a7e395e7ad047d756f';

export function appQrIsPinned(root) {
  const p = join(root, APP_QR_SRC.slice(1));
  return existsSync(p) && createHash('sha256').update(readFileSync(p)).digest('hex') === APP_QR_SHA256;
}
