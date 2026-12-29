#!/usr/bin/env node
// Copies the static SPA into dist/ for Capacitor to bundle into the iOS app.
//
// Since v253 the app loads COMPILED js from build/, not raw .jsx, so this
// runs the compile first. Pages serves build/ straight out of the repo and
// the iOS shell bundles dist/build/ — one output directory, two consumers,
// and neither can drift because both come from this one step.
import { cp, mkdir, rm, readdir, readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeVersion, stampVersion } from './lib/app-version.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');

const COPY = [
  'index.html',
  'callback.html',
  'privacy.html',
  'photo-credits.html',
  'manifest.json',
  'sw.js',
  // Loaded by index.html; in the app it only defines a no-op plurskyTrack.
  'analytics.js',
  'apple-touch-icon.png',
  'icon-192.png',
  'icon-512.png',
  'og.svg',
  'data/artist-photos.js',
  'data/artist-key.js',
  'data/festival-art.js',
  // Credits ledger only: festival-gallery/ photos are not bundled; the app
  // loads them from plursky.com (home.jsx festivalGallerySrc).
  'data/festival-gallery.js',
  'data/festival-safety.js',
  'data/world-dots.js',
  'data/plan-share-contract.js',
  // The Artists directory and career slices: shipped, loaded on demand, never precached.
  'data/artists/directory.json',
  'data/artists/careers.json',
  'data/artists/climbing.json',
];

execFileSync(process.execPath, [path.join(root, 'scripts', 'build-artist-photo-ledger.mjs')],
  { cwd: root, stdio: 'inherit' });

// Compile FIRST — dist/ must never carry a build/ older than the sources.
execFileSync(process.execPath, [path.join(root, 'scripts', 'compile.mjs')],
  { cwd: root, stdio: 'inherit' });

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

const entries = await readdir(root, { withFileTypes: true });
// .jsx sources are deliberately NOT copied: nothing loads them any more, and
// shipping them would put ~1.7MB of dead weight in the iOS bundle.
// Image assets (map artwork, etc.) so the iOS bundle has them too — without
// this, image-overlay maps (EDC aerial, ACL park) are blank in the native app.
const imgFiles = entries
  .filter(e => e.isFile() && /\.(webp|jpe?g|png|gif|svg|mp4)$/i.test(e.name))
  .map(e => e.name);

// Per-festival data modules (data/festivals/*.js). These are loaded by
// index.html BEFORE data.jsx and every festival they carry disappears from the
// switcher without them — and it disappears QUIETLY, because data.jsx skips a
// missing module with a console warning rather than throwing. The copy loop
// above only walks the repo root, so nested directories have to be named here;
// anything else added under a subdirectory needs the same treatment.
const dataFiles = existsSync(path.join(root, 'data', 'festivals'))
  ? (await readdir(path.join(root, 'data', 'festivals')))
      .filter(f => f.endsWith('.js')).map(f => path.join('data', 'festivals', f))
  : [];

// Compiled output. This is what index.html and sw.js actually reference now,
// so a miss here is a blank app in the native shell, not a slow one.
const festivalArtFiles = existsSync(path.join(root, 'festival-art'))
  ? (await readdir(path.join(root, 'festival-art')))
      .filter(f => /\.(webp|jpe?g|png)$/i.test(f)).map(f => path.join('festival-art', f))
      // The list tiles (Item 6) live one level down; data/festival-art.js names them.
      .concat(existsSync(path.join(root, 'festival-art', 'tiles'))
        ? (await readdir(path.join(root, 'festival-art', 'tiles'))).filter(f => /\.webp$/i.test(f)).map(f => path.join('festival-art', 'tiles', f))
        : [])
  : [];
// Block prints of the places (chrome.jsx FESTIVAL_PRINTS).
const festivalPrintFiles = (await readdir(path.join(root, 'festival-prints')))
  .filter(f => f.endsWith('.webp')).map(f => path.join('festival-prints', f));

// Past Festivals library (historical.jsx fetches these on demand; never
// precached). Only the index, the edition files, each festival's artist history and the scan calendar (every
// festival year's dates and venue, for the past-photo scan) ship: sheets,
// ledgers, review manifests and the calendar's TSV sources are build inputs
// and provenance, not runtime data.
const historicalFiles = existsSync(path.join(root, 'data', 'historical', 'editions'))
  ? ['data/historical/index.json', 'data/historical/scan-calendar.json', 'data/historical/climbs.json', ...(await readdir(path.join(root, 'data', 'historical', 'editions')))
      .filter(f => f.endsWith('.json')).map(f => path.join('data', 'historical', 'editions', f)),
    // each festival's artist history (the poster bill and "Also here" years)
    ...(existsSync(path.join(root, 'data', 'historical', 'history'))
      ? (await readdir(path.join(root, 'data', 'historical', 'history'))).filter(f => f.endsWith('.json')).map(f => path.join('data', 'historical', 'history', f))
      : [])]
  : [];

// Self-hosted type (Michroma labels, Martian Mono data; SIL OFL, licences
// alongside). The native app has no network at first paint, so a font that is
// not in dist/ silently falls back to SF.
const fontFiles = existsSync(path.join(root, 'fonts'))
  ? (await readdir(path.join(root, 'fonts')))
      .filter(f => /\.(woff2|txt)$/i.test(f)).map(f => path.join('fonts', f))
  : [];

const buildFiles = existsSync(path.join(root, 'build'))
  ? (await readdir(path.join(root, 'build')))
      .filter(f => f.endsWith('.js')).map(f => path.join('build', f))
  : [];
if (!buildFiles.length) {
  console.error('[build] build/ is empty — compile.mjs produced nothing');
  process.exit(1);
}

// Festival map art fitted to its venue (scripts/build-geo-plate.py). The real
// map loads these by path, so a plate missing here is a map with no art offline.
const geoPlateFiles = existsSync(path.join(root, 'geo-maps'))
  ? (await readdir(path.join(root, 'geo-maps'))).filter(f => /\.webp$/i.test(f)).map(f => path.join('geo-maps', f)) : [];

// Whole-catalog photos (`online` ledger rows) stay on plursky.com: the native app
// loads them from there (getPermanentArtistImage), so they don't double its size.
const onlinePhotos = new Set(JSON.parse(await readFile(path.join(root, 'data/artist-photos/ledger.json'), 'utf8')).filter(r => r.online).map(r => r.asset));
const artistPhotoFiles = existsSync(path.join(root, 'artist-photos'))
  ? (await readdir(path.join(root, 'artist-photos'))).filter(f => /\.(webp|png|jpg)$/.test(f)).map(f => path.join('artist-photos', f)).filter(f => !onlinePhotos.has(f)) : [];
// Each act's exact Spotify artist, one small file per letter (chrome.jsx knownSpotifyIds).
const spotifyIdFiles = (await readdir(path.join(root, 'data/artists/spotify-ids'))).filter(f => f.endsWith('.json')).map(f => path.join('data/artists/spotify-ids', f));
const allFiles = [...new Set([...COPY, ...buildFiles, ...imgFiles, ...dataFiles, ...festivalArtFiles, ...festivalPrintFiles, ...historicalFiles, ...fontFiles, ...geoPlateFiles, ...artistPhotoFiles, ...spotifyIdFiles])];
for (const file of allFiles) {
  const src = path.join(root, file);
  if (!existsSync(src)) {
    console.warn(`[build] skip missing: ${file}`);
    continue;
  }
  const dest = path.join(dist, file);
  await mkdir(path.dirname(dest), { recursive: true });
  await cp(src, dest);
}

// Guard: index.html must not reference a local file the copy above missed. A
// 404 on a data module is silent in the app (the festival just vanishes), so
// catch it here where it is loud.
{
  const html = (await import('node:fs')).readFileSync(path.join(root, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="(?!https?:|data:|#)([^"?]+)(?:\?[^"]*)?"/g)]
    .map(m => m[1].replace(/^\.\//, ''))
    .filter(f => !f.startsWith('/') && /\.(js|jsx|css|json|svg|png|webp|jpe?g|woff2)$/i.test(f));
  const missing = [...new Set(refs)].filter(f => !existsSync(path.join(dist, f)));
  if (missing.length) {
    console.error(`[build] index.html references files missing from dist/: ${missing.join(', ')}`);
    process.exit(1);
  }
}
// Same guard for the festival-art ledger: FestivalThumb loads every tile and
// card it names at runtime, and the Item 6 tiles (one directory down) were
// missed by the copy above while index.html still looked complete.
{
  const led = (await import('node:fs')).readFileSync(path.join(root, 'data', 'festival-art.js'), 'utf8');
  const refs = [...led.matchAll(/(?:tile|card): "([^"]+)"/g)].map(m => m[1]);
  const missing = [...new Set(refs)].filter(f => !existsSync(path.join(dist, f)));
  if (!refs.length || missing.length) {
    console.error(`[build] data/festival-art.js names files missing from dist/: ${missing.join(', ') || '(no paths parsed)'}`);
    process.exit(1);
  }
}

// The repo carries a placeholder version; the native bundle gets the same
// content-hash version the web deploy computes for this tree.
const appVersion = stampVersion(dist, computeVersion(root));
console.log(`[build] dist/ ready (${allFiles.length} files, version ${appVersion})`);
