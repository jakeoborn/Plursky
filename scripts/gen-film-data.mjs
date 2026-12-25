#!/usr/bin/env node
// The film page's data, cut from careers.json at deploy: one small file per
// group of artists (two hex digits of the key's hash) and one name list, so a
// phone fetches about 100 KB instead of the whole archive. Never committed.
//   node scripts/gen-film-data.mjs <site dir>
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), site = process.argv[2] || ROOT, dir = join(site, "film/d");
const C = JSON.parse(readFileSync(join(ROOT, "data/artists/careers.json"), "utf8")); mkdirSync(dir, { recursive: true });
const shard = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return ((h >>> 0) & 255).toString(16).padStart(2, "0"); };
const out = {}, names = [];
for (const [k, a] of Object.entries(C.artists)) { (out[shard(k)] ||= {})[k] = { n: a.n, b: a.b.map(r => r.slice(0, 9)) }; names.push([a.b.length, k, a.n]); }
let max = 0;
for (const [s, o] of Object.entries(out)) { const used = [...new Set(Object.values(o).flatMap(a => a.b.map(r => r[1])))], at = new Map(used.map((x, i) => [x, i])); for (const a of Object.values(o)) for (const r of a.b) r[1] = at.get(r[1]); const j = JSON.stringify({ festivals: used.map(i => C.festivals[i]), artists: o }); max = Math.max(max, j.length); writeFileSync(join(dir, s + ".json"), j); }
names.sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1));
writeFileSync(join(dir, "names.json"), JSON.stringify(names.map(x => (x[2].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") === x[1] ? x[2] : [x[2], x[1]]))));
console.log(`[film] ${names.length} artists in ${Object.keys(out).length} files, largest ${Math.round(max / 1024)} KB`);
