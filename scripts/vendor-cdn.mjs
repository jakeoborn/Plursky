// Refreshes vendor/ (the libraries the app ships) from where each came from,
// checking every download against its pin in vendor/manifest.json. To move to a
// new version: add the file name, its `from` URL and its sha384 to the
// manifest, point index.html or map.jsx and sw.js at the new name, run this.
// `--check` only verifies what is on disk.
import { writeFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { allAssets, sha384, VENDOR_DIR, readManifest } from './lib/vendor-cdn.mjs';

const check = process.argv.includes('--check');
let bad = 0;
const used = new Set();
for (const s of allAssets()) {
  used.add(s.name);
  if (!s.integrity) { console.log(`  ✗ ${s.name} is not pinned in vendor/manifest.json`); bad++; continue; }
  let body;
  if (check) {
    if (!existsSync(s.file)) { console.log(`  ✗ missing ${s.file}`); bad++; continue; }
    body = readFileSync(s.file);
  } else {
    const res = await fetch(s.from);
    if (!res.ok) { console.log(`  ✗ ${res.status} ${s.from}`); bad++; continue; }
    body = Buffer.from(await res.arrayBuffer());
  }
  const got = sha384(body);
  if (got !== s.integrity) { console.log(`  ✗ ${s.name}: ${got} does not match the pin ${s.integrity}`); bad++; continue; }
  if (!check) writeFileSync(s.file, body);
  console.log(`  ✓ ${check ? 'verified' : 'vendored'} ${s.name} (${body.length} bytes)`);
}
// A library nobody loads is dead weight in the iPhone app.
const listed = [...Object.keys(readManifest()), ...readdirSync(VENDOR_DIR).filter(f => /\.(js|css)$/.test(f))];
for (const f of new Set(listed)) if (!used.has(f)) { console.log(`  ✗ ${f} is in vendor/ but nothing loads it`); bad++; }
if (bad) { console.log(`✗ vendor-cdn: ${bad} problem(s)`); process.exit(1); }
console.log(`✓ vendor-cdn: ${allAssets().length} pinned libraries ${check ? 'verified' : 'vendored'} in vendor/`);
