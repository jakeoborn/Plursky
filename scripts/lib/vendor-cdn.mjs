// The app's libraries (React, ReactDOM and supabase-js from index.html; the
// MapLibre script and stylesheet map.jsx injects at runtime). They ship with
// the app in vendor/, so it opens with no internet, and vendor/manifest.json
// records where each came from and its sha384. Every copy is checked against
// that pin before a gate uses it, so a library can never change unnoticed.
//
// They used to load from unpkg and jsDelivr. On a phone with no signal and
// nothing cached (the iPhone app has no service worker) that was a blank
// screen, and in the gates a CDN stall read as an app fault. The wireVendor
// name stays: about 90 browser gates call it, and it now makes sure the
// libraries are answered from disk even under an "abort everything" route.
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VENDOR_DIR = join(ROOT, 'vendor');
export const MANIFEST = join(VENDOR_DIR, 'manifest.json');
const JS = 'application/javascript; charset=utf-8', CSS = 'text/css; charset=utf-8';
export const readManifest = () => existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : {};

const asset = (src, pin, manifest) => {
  const name = src.replace(/^\.\/vendor\//, '');
  const m = manifest[name] || {};
  return { url: src, route: `**/vendor/${name}*`, name, from: m.from || null, integrity: m.integrity || null,
    type: /\.css$/.test(name) ? CSS : JS, file: join(VENDOR_DIR, name), pin };
};

// The libraries index.html loads. An outside script tag is refused: it would
// put the network back in the way of the app opening.
export function cdnScripts(indexHtml = join(ROOT, 'index.html')) {
  const html = readFileSync(indexHtml, 'utf8');
  const live = [...html.matchAll(/<script[^>]*\ssrc="(https?:\/\/[^"]+)"/g)].map(m => m[1]);
  if (live.length) throw new Error(`vendor-cdn: ${indexHtml} loads ${live.join(', ')} from an outside server — ship it in vendor/`);
  const manifest = readManifest();
  const out = [...html.matchAll(/<script src="(\.\/vendor\/[^"]+)"/g)].map(m => asset(m[1], 'index.html', manifest));
  if (!out.length) throw new Error(`vendor-cdn: no <script src="./vendor/…"> in ${indexHtml}`);
  return out;
}

// The assets map.jsx injects when the real map opens (PACK_LIB).
export function runtimeAssets(mapJsx = join(ROOT, 'map.jsx')) {
  const src = readFileSync(mapJsx, 'utf8');
  const m = src.match(/const PACK_LIB = \{\s*js: "(\.\/vendor\/[^"]+)",\s*css: "(\.\/vendor\/[^"]+)",?\s*\}/);
  if (!m) throw new Error(`vendor-cdn: PACK_LIB { js, css } in vendor/ not found in ${mapJsx}`);
  const manifest = readManifest();
  return [m[1], m[2]].map(u => asset(u, 'map.jsx', manifest));
}

export const allAssets = (indexHtml, mapJsx) => cdnScripts(indexHtml).concat(runtimeAssets(mapJsx));

export const sha384 = (buf) => 'sha384-' + createHash('sha384').update(buf).digest('base64');

// The library bodies, verified. Throws naming the file and the fix when a
// copy is missing, unpinned, or no longer matches its pin.
export function vendoredScripts(indexHtml, mapJsx) {
  return allAssets(indexHtml, mapJsx).map((s) => {
    if (!s.integrity) throw new Error(`vendor-cdn: ${s.name} is not pinned in vendor/manifest.json`);
    if (!existsSync(s.file)) throw new Error(`vendor-cdn: ${s.file} is missing — run node scripts/vendor-cdn.mjs`);
    const body = readFileSync(s.file);
    const got = sha384(body);
    if (got !== s.integrity) throw new Error(`vendor-cdn: ${s.file} is ${got}, vendor/manifest.json pins ${s.integrity} — run node scripts/vendor-cdn.mjs`);
    return { ...s, body };
  });
}

// Answers the libraries from disk on a Playwright context. Register it AFTER
// any broader route (Playwright tries the last-registered handler first).
export async function wireVendor(ctx, indexHtml, mapJsx) {
  const scripts = vendoredScripts(indexHtml, mapJsx);
  for (const s of scripts) {
    await ctx.route(s.route, (route) => route.fulfill({
      status: 200, body: s.body,
      headers: { 'content-type': s.type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' },
    }));
  }
  return scripts.map((s) => s.url);
}
