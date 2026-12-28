#!/usr/bin/env node
// Adds openly licensed Flickr photos a person has looked at to the artist
// photo ledger. Finding them is Openverse's job (api.openverse.org, a free key);
// this script takes the shortlist and records the evidence for each one.
//
//   node scripts/add-flickr-photos.mjs <picks.json> [--reviewer "who, when"]
//   picks.json  [{ "name", "page", "license" }]
//     page     the photo's own Flickr page
//     license  what the search said ("CC-BY-2.0"); it must still match
//
// The license, the author and the file are read again from Flickr's own oEmbed
// answer for the page. A photo whose license is no longer open, whose owner
// took it down, or whose credit does not fit the credit line is refused.
import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import '../data/artist-key.js';
import { validatePhoto } from './lib/artist-photo-ledger.mjs';

const { artistKey } = globalThis.PlurskyArtistKey;
const ROOT = fileURLToPath(new URL('../', import.meta.url));
const LEDGER = join(ROOT, 'data/artist-photos/ledger.json');
const UA = 'ArtistPhotoLedgerBot/1.0 (openly licensed artist portraits; low rate)';

// The license address Flickr gives for a photo, as a ledger license. Flickr has
// NonCommercial and NoDerivatives licenses too: those are not open, so null.
export function flickrLicense(url) {
  const m = /^https?:\/\/(?:www\.)?creativecommons\.org\/(licenses|publicdomain)\/([a-z-]+)\/(\d\.\d)\/?(?:deed\.[a-z-]+)?$/i.exec(url || '');
  if (!m) return null;
  const [, kind, name, version] = m, clean = `https://creativecommons.org/${kind.toLowerCase()}/${name.toLowerCase()}/${version}/`;
  if (kind.toLowerCase() === 'publicdomain') return name === 'zero' ? { license: 'CC0-1.0', licenseUrl: clean } : name === 'mark' ? { license: 'Public-Domain', licenseUrl: clean } : null;
  return ['by', 'by-sa'].includes(name.toLowerCase()) && ['2.0', '4.0'].includes(version) ? { license: `CC-${name.toUpperCase()}-${version}`, licenseUrl: clean } : null;
}

async function main() {
  const [file, flag, reviewer] = process.argv.slice(2);
  if (!file || (flag && flag !== '--reviewer')) throw new Error('usage: add-flickr-photos.mjs <picks.json> [--reviewer "who, when"]');
  const ledger = JSON.parse(readFileSync(LEDGER, 'utf8')), have = new Set(ledger.map(r => artistKey(r.artist)));
  let added = 0;
  for (const p of JSON.parse(readFileSync(file, 'utf8'))) {
    const refuse = why => console.log(`refused: ${p.name} ${p.page}: ${why}`), key = artistKey(p.name);
    if (have.has(key)) { refuse('already has a photo'); continue; }
    const res = await fetch('https://www.flickr.com/services/oembed/?format=json&url=' + encodeURIComponent(p.page), { headers: { 'User-Agent': UA } }).catch(() => null);
    const info = res?.ok ? await res.json().catch(() => null) : null;
    await new Promise(r => setTimeout(r, 1000));
    if (!info || info.type !== 'photo') { refuse(`no answer for the page (${res?.status})`); continue; }
    const lic = flickrLicense(info.license_url);
    if (!lic) { refuse(`license is now ${info.license}`); continue; }
    if (p.license && p.license !== lic.license) { refuse(`license was ${p.license}, now ${lic.license}`); continue; }
    const author = String(info.author_name || '').replace(/\s+/g, ' ').trim(), asset = `artist-photos/${key}.webp`, to = join(ROOT, asset);
    if (existsSync(to)) { refuse('file exists'); continue; }
    const img = await fetch(info.url, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (!img?.ok) { refuse(`photo did not load (${img?.status})`); continue; }
    writeFileSync(to + '.src', Buffer.from(await img.arrayBuffer()));
    try { execFileSync('cwebp', ['-quiet', '-q', '78', ...(info.width > info.height ? ['-resize', '500', '0'] : ['-resize', '0', '500']), '-metadata', 'none', to + '.src', '-o', to]); } finally { unlinkSync(to + '.src'); }
    const row = { artist: p.name, author, source: 'flickr', ...lic, sourceUrl: p.page.replace(/\/?$/, '/'),
      reviewedBy: 'Flickr search: chosen by eye' + (reviewer ? ` (${reviewer})` : ''), reviewedAt: new Date().toISOString(), allowExport: false, asset,
      sha256: createHash('sha256').update(readFileSync(to)).digest('hex'),
      changes: 'Flickr photo resized to 500px and converted to WebP. Display may crop and overlay.', online: true };
    try { validatePhoto(row, ROOT); } catch (e) { unlinkSync(to); refuse(e.message); continue; }
    ledger.push(row); have.add(key); added++;
  }
  writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
  console.log(`added ${added}`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
