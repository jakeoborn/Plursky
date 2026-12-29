#!/usr/bin/env node
// Each act's exact Spotify artist, for the app's artist page
// (knownSpotifyIds, chrome.jsx). Cut from data/artist-photos/spotify-ids.json by
// the first letter of the artist key, so a page reads a few KB, not all of it.
//   { "<artist key>": "<Spotify id>[ <its other profiles>]" }
// "" is an act that shares a better-known act's name (hold.json) and has no
// matched artist yet: it is never looked up by name.
//   node scripts/gen-spotify-id-slices.mjs [--check]
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..'), DIR = path.join(ROOT, 'data/artists/spotify-ids');
const json = f => JSON.parse(readFileSync(path.join(ROOT, f), 'utf8'));
const ids = json('data/artist-photos/spotify-ids.json'), slices = {};
const put = (key, v) => { (slices[/^[a-z]/.test(key) ? key[0] : '0'] ||= {})[key] = v; };
for (const [key, v] of Object.entries(ids)) put(key, [v.id, ...(v.also || [])].join(' '));
for (const key of json('data/artist-photos/hold.json').keys) if (!ids[key]) put(key, '');
const want = new Map([...'0abcdefghijklmnopqrstuvwxyz'].map(c => [`${c}.json`,
  JSON.stringify(Object.fromEntries(Object.entries(slices[c] || {}).sort(([a], [b]) => (a < b ? -1 : 1)))) + '\n']));
const have = existsSync(DIR) ? readdirSync(DIR) : [];
const stale = [...want].filter(([f, t]) => !have.includes(f) || readFileSync(path.join(DIR, f), 'utf8') !== t).map(([f]) => f), extra = have.filter(f => !want.has(f));
if (process.argv.includes('--check')) {
  if (stale.length || extra.length) { console.error(`data/artists/spotify-ids is stale (${[...stale, ...extra].join(', ')}): run node scripts/gen-spotify-id-slices.mjs`); process.exit(1); }
} else {
  mkdirSync(DIR, { recursive: true });
  for (const f of stale) writeFileSync(path.join(DIR, f), want.get(f));
  for (const f of extra) rmSync(path.join(DIR, f));
  console.log(`[spotify-ids] ${Object.keys(ids).length} acts in ${want.size} files (${stale.length} rewritten)`);
}
