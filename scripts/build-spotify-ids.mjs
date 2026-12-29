#!/usr/bin/env node
// Which Spotify artist each act is (data/artist-photos/spotify-ids.json), so an
// artist page can show Spotify's photo of the right person (artist-face.js).
//
//   node scripts/build-spotify-ids.mjs --extract <artist.tar.xz> --cache <file>   (about 5 minutes)
//   node scripts/build-spotify-ids.mjs --cache <file>
//
// <artist.tar.xz> is from https://data.metabrainz.org/pub/musicbrainz/data/json-dumps/
// (check SHA256SUMS). MusicBrainz links an artist to its Spotify page, and that
// link is CC0 core data. Only the link is kept: no photo, and nothing from Spotify.
//
// Runs by hand, never in CI. Whose photo it is matters more than having one, so
// an act gets a link only through a MusicBrainz artist already tied to it:
//   facts    the match its page's facts use (data/artists/facts.json, and see
//            scripts/build-artist-facts.mjs for the four ways a match is made);
//   checked  a person matched it by eye (data/artist-photos/spotify-confirm.json).
//   linked   a promoter that books the act links its Spotify page (same file).
// A link Wikidata gave (find-commons-photos.mjs) is kept as it is. A Spotify
// artist claimed by two acts goes to neither, unless a person checked them: two
// billings can be one act ("MK" and "MK (Marc Kinchen)").
import { createReadStream, createWriteStream, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';

const FILE = 'data/artist-photos/spotify-ids.json';
const json = f => JSON.parse(readFileSync(f, 'utf8'));
const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };

/** An artist's Spotify ids, from its MusicBrainz links. */
export const spotifyLinks = a => [...new Set((a.relations || [])
  .filter(r => r['target-type'] === 'url' && !r.ended)
  .map(r => /^https?:\/\/open\.spotify\.com\/artist\/([A-Za-z0-9]{22})\/?$/.exec(r.url.resource)?.[1]).filter(Boolean))];

/** hold.json's shared names, less those a person has since matched to the exact act. */
export const stillHeld = (keys, confirm) => new Set(keys.filter(k => !confirm[k]));

/**
 * `ids` with a link for every matched act that had none. `links`: MusicBrainz id
 * to Spotify ids. `linked`: key to { spotify, source }, checked by a person.
 */
export function merge(ids, matches, links, held, linked = {}) {
  const kept = Object.fromEntries(Object.entries(ids).filter(([, v]) => v.wikidata)), found = {}, owners = {};
  for (const v of Object.values(kept)) owners[v.id] = 'wikidata';
  for (const [key, mb] of Object.entries(matches)) {
    const sp = links.get(mb);
    if (!sp?.length || kept[key] || linked[key] || held.has(key)) continue;
    found[key] = { id: sp[0], ...(sp.length > 1 ? { also: sp.slice(1) } : {}), mb };
    for (const s of sp) owners[s] = owners[s] ? 'two' : key;
  }
  const out = { ...kept }, shared = [];
  for (const [key, v] of Object.entries(found)) if ([v.id, ...(v.also || [])].every(s => owners[s] === key)) out[key] = v; else shared.push(key);
  for (const [key, v] of Object.entries(linked)) if (!kept[key] && !held.has(key)) out[key] = { id: v.spotify, source: v.source };
  return { ids: Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1))), shared };
}

const matchesNow = () => ({
  ...json('data/artist-photos/spotify-confirm.json').confirm,
  ...Object.fromEntries(Object.entries(json('data/artists/facts.json').artists).map(([k, f]) => [k, f.mb])),
});

async function extract(tar, cache) {
  const want = new Set(Object.values(matchesNow())), out = createWriteStream(cache);
  const p = spawn('sh', ['-c', 'xz -T0 -dc "$1" | tar xOf - mbdump/artist', 'sh', tar], { stdio: ['ignore', 'pipe', 'inherit'] });
  const done = new Promise((ok, no) => p.on('close', c => (c ? no(new Error(`${tar}: exit ${c}`)) : ok())));
  for await (const l of readline.createInterface({ input: p.stdout, crlfDelay: Infinity })) {
    const a = JSON.parse(l), sp = want.has(a.id) ? spotifyLinks(a) : [];
    if (sp.length) out.write(JSON.stringify({ id: a.id, sp }) + '\n');
  }
  await done; await new Promise(r => out.end(r));
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const cache = arg('--cache');
  if (!cache) { console.error('needs --cache <file>'); process.exit(1); }
  if (arg('--extract')) await extract(arg('--extract'), cache);
  const links = new Map();
  for await (const l of readline.createInterface({ input: createReadStream(cache), crlfDelay: Infinity })) if (l) { const a = JSON.parse(l); if (a.sp?.length) links.set(a.id, a.sp); }
  const checked = json('data/artist-photos/spotify-confirm.json'), before = json(FILE), { ids, shared } = merge(before, matchesNow(), links, stillHeld(json('data/artist-photos/hold.json').keys, checked.confirm), checked.linked);
  writeFileSync(FILE, JSON.stringify(ids, null, 1) + '\n');
  execFileSync(process.execPath, ['scripts/gen-spotify-id-slices.mjs'], { stdio: 'inherit' }); // the app's copy
  console.log(`${Object.keys(ids).length} acts with a Spotify link (was ${Object.keys(before).length}); ${shared.length} left out because two acts claim one artist`);
}
