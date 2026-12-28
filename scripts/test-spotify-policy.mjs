#!/usr/bin/env node
// Spotify's Developer Terms and Policy, the parts code can break. A review for
// wider access refuses an app over any of these:
//   1. "Wrapped" is Spotify's trademark and may not be used at all.
//   2. No Spotify song or preview is played by us or put to video.
//   3. Spotify's numbers (popularity, followers, genres, plays) are not read,
//      kept, or turned into scores and profiles.
//   4. Only the permissions the matching and the one playlist need are asked for, and the stored
//      profile is id, name and picture.
//   5. Disconnect deletes everything that came from Spotify, and the profile
//      never goes to the account's cloud copy.
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = f => readFileSync(join(ROOT, f), "utf8");
const app = readdirSync(ROOT).filter(f => f.endsWith(".jsx") || f === "callback.html" || f === "index.html");
// A whole-line comment may name what is gone.
const code = src => src.split("\n").filter(l => !/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)).join("\n");
const SRC = Object.fromEntries(app.map(f => [f, code(read(f))]));

const SCOPES = ["playlist-modify-private", "user-follow-read", "user-library-read", "user-top-read"];
const RULES = [
  ["the Wrapped name", /(["'`>][^"'`<\n]*\bwrapped\b[^"'`<\n]*["'`<])|<em>Wrapped/i, s => s.replace(/className="[^"]*"/g, ""), "x = <>Your <em>Wrapped</em></>"],
  ["a Spotify song preview", /preview_url\b(?!s)|fetchPreviewUrl|mp3-preview/, s => s, "const u = track.preview_url;"],
  ["Spotify popularity or followers", /\bspotifyStats\b|SPOTIFY POPULARITY|SPOTIFY FOLLOWERS|\.followers\?*\.total|_spotifyArtistCache|\bspotifyPop\b/, s => s, "n = a.followers?.total"],
  ["a taste score built on Spotify data", /\banalyzeGenres\b|\bgetDiscoveries\b|Harmony score|music DNA/, s => s, "analyzeGenres(x)"],
  ["a wider Spotify permission", /user-read-email|user-read-private|user-read-recently-played|playlist-read-private/, s => s, 'const s = "user-read-email";'],
  ["the Spotify profile in the cloud copy", /meta\.spotify\s*=[^=]/, s => s, "row.meta.spotify = JSON.parse(raw);"],
];

const bad = [];
for (const [what, re, prep, control] of RULES) {
  if (!re.test(prep(control))) bad.push(`the check for ${what} matches nothing (control)`);
  for (const f of app) {
    const hit = prep(SRC[f]).split("\n").find(l => re.test(l));
    if (hit) bad.push(`${f} has ${what}: ${hit.trim().slice(0, 110)}`);
  }
}

const api = read("spotify-api.jsx");
const scopes = (api.match(/const SPOTIFY_SCOPES\s*=\s*"([^"]*)"/) || [])[1] || "";
if (scopes.split(/\s+/).sort().join() !== SCOPES.join()) bad.push(`SPOTIFY_SCOPES is "${scopes}", expected only ${SCOPES.join(" ")}`);

// Every place that saves the profile, saves the same three fields.
let profiles = 0;
for (const f of ["spotify-api.jsx", "callback.html"]) for (const m of read(f).matchAll(/\{\s*id: p\.id,[\s\S]*?\}/g)) {
  profiles++;
  const keys = [...m[0].matchAll(/(\w+): p\./g)].map(k => k[1]).sort().join();
  if (keys !== "id,image,name") bad.push(`${f} saves these Spotify profile fields: ${keys}`);
}
if (profiles < 3) bad.push(`found ${profiles} places that save the Spotify profile, expected 3 or more (control)`);

// Run the real Disconnect against a full store.
const from = api.indexOf("const _SPOTIFY_DATA_KEYS"), to = api.indexOf("// Left by older versions");
if (from < 0 || to < from) bad.push("disconnectSpotify is not where this check looks (control)");
else {
  const used = new Set(Object.values(SRC).join("\n").match(/["'`](spotify_[a-z0-9_]+|preview_urls_v1)["'`]/g).map(s => s.slice(1, -1)));
  for (const k of used) if (k.startsWith("spotify_pkce_")) used.delete(k);   // sign-in strings of ours, needed by a reconnect
  const store = new Map([...used, "saved_artists", "am_user_token"].map(k => [k, "x"]));
  let state = { spotifyConnected: true, spotifyProfile: { id: 1 }, saved: [1] };
  const box = { localStorage: { removeItem: k => store.delete(k) }, set: fn => { state = fn(state); } };
  vm.runInNewContext(api.slice(from, to) + "\ndisconnectSpotify(set);", box);
  const left = [...store.keys()].filter(k => used.has(k));
  if (left.length) bad.push(`Disconnect leaves ${left.join(", ")}`);
  if (!store.has("saved_artists") || !store.has("am_user_token")) bad.push("Disconnect removed something that is not Spotify's");
  if (state.spotifyConnected || state.spotifyProfile || state.saved.length !== 1) bad.push(`Disconnect left the wrong state: ${JSON.stringify(state)}`);
  if (used.size < 5) bad.push(`only ${used.size} Spotify storage keys found (control)`);
}
if (/ensureSpotifyProfile/.test(SRC["supabase.jsx"])) bad.push("supabase.jsx reads the Spotify profile again: the crew's live name goes to the server");
if (!/delete row\.meta\.spotify/.test(read("supabase.jsx"))) bad.push("a push no longer takes the old Spotify profile out of the account");

if (bad.length) {
  console.log(`✗ spotify policy: ${bad.length} problem(s)`);
  for (const b of bad) console.log(`  ✗ ${b}`);
  process.exit(1);
}
console.log(`✓ spotify policy: ${app.length} files, ${RULES.length} rules, ${SCOPES.length} permissions, Disconnect deletes every Spotify key`);
