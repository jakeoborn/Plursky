#!/usr/bin/env node
// build-park-maps-2026.mjs — the Lollapalooza and Outside Lands 2026 ground
// plates (lolla-2026.svg, osl-2026.svg) and every grid x/y those two ship.
//
//   node scripts/build-park-maps-2026.mjs          # (re)write the SVGs, print the x/y tables
//   node scripts/build-park-maps-2026.mjs --check  # SVGs, anchors and data x/y match this projection
//
// WHY THIS EXISTS. Both festivals shipped stage positions placed by hand from a
// written description of the site. Laid over the real ground beside the
// festival's own patron map they were 104-1,125 m out at Lollapalooza (T-Mobile
// and Bud Light sat at each other's end of Grant Park) and 54-399 m out at
// Outside Lands. Same cure as scripts/build-ultra-map-2026.mjs: positions come
// from the official map through its measured fit, and one transform makes the
// plate AND the x/y, so the two cannot disagree.
//
// SOURCES, by layer:
//   stages, amenities  output.stages / output.amenities of the festival's
//                      map-sources/<id>-geo-ties.json: icon centres on the
//                      official patron map, carried to lat/lng by the fit
//                      build-geo-plate.py measured (rms 4.4 m and 13.4 m)
//   ground             map-sources/<id>-osm.json: streets, paths, water, park
//                      edge, simplified. © OpenStreetMap contributors, ODbL
//
// North up, the same metres per grid unit on both axes.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const M_LAT = 111195;                                        // m per degree latitude (spherical)

// amenities: module id -> icon on the official map (ties "amenities" key).
export const PLATES = {
  "lollapalooza-2026": {
    svg: "lolla-2026.svg", title: "Lollapalooza 2026", place: "Grant Park",
    frame: { lat0: 41.8750, lng0: -87.6198, mPerUnit: 14 },
    ground: "#131a24",
  },
  "outside-lands-2026": {
    svg: "osl-2026.svg", title: "Outside Lands 2026", place: "Golden Gate Park",
    frame: { lat0: 37.7695, lng0: -122.4890, mPerUnit: 13 },
    ground: "#131a24",
  },
};

export function project(lat, lng, F) {
  const mLng = M_LAT * Math.cos(F.lat0 * Math.PI / 180);
  return { x: 50 + (lng - F.lng0) * mLng / F.mPerUnit, y: 50 - (lat - F.lat0) * M_LAT / F.mPerUnit };
}
const r1 = v => Math.round(v * 10) / 10;
const json = p => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

function loadModule(id) {
  const window = {};
  vm.runInNewContext(readFileSync(join(ROOT, `data/festivals/${id}.js`), "utf8"), { window, console });
  return window.PLURSKY_FESTIVALS[id];
}

export function buildPlate(id) {
  const P = PLATES[id], F = P.frame, mod = loadModule(id);
  const out = json(`map-sources/${id}-geo-ties.json`).output, G = json(`map-sources/${id}-osm.json`);
  const at = ll => { const p = project(ll[0], ll[1], F); return { x: r1(p.x), y: r1(p.y) }; };
  const stages = mod.stages.map(s => {
    if (!out.stages[s.id]) throw new Error(`stage ${s.id} is not on the fitted map of ${id}`);
    return { id: s.id, color: s.color, size: s.size, ll: out.stages[s.id], ...at(out.stages[s.id]) };
  });
  const amenities = Object.entries(out.amenities).map(([k, ll]) => ({ id: k, ...at(ll) }));

  // A line is drawn only where it crosses the square, one <path> per layer.
  const line = (pts, close) => {
    const q = pts.map(ll => project(ll[0], ll[1], F));
    if (!close && !q.some(p => p.x > -5 && p.x < 105 && p.y > -5 && p.y < 105)) return "";
    return "M" + q.map(p => `${r1(p.x)} ${r1(p.y)}`).join("L") + (close ? "Z" : "");
  };
  const layer = (list, close) => (list || []).map(l => line(l, close)).join("");
  const glows = stages.map(s => {
    const r = r1(4 * (s.size || 1) + 2), g = r1(1.8 * (s.size || 1) + 1);
    return `<circle cx="${s.x}" cy="${s.y}" r="${r}" fill="${s.color}" fill-opacity=".22" filter="url(#soft)"/>\n<circle cx="${s.x}" cy="${s.y}" r="${g}" fill="url(#glow)"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100">
<title>${P.title} — generated ground plate</title>
<desc>${P.place} drawn north-up to scale. Streets, paths, water and park edge © OpenStreetMap contributors (ODbL). Not the official patron map; no festival artwork is reproduced.</desc>
<defs>
  <radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
</defs>
<rect width="100" height="100" fill="${P.ground}"/>
<path d="${layer(G.park, true)}" fill="#153a22"/>
<path d="${layer(G.fields, true)}" fill="#1c4a2c"/>
<path d="${layer(G.water, true)}" fill="#14435c"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round">
<path d="${layer(G.paths)}" stroke="#f7ede0" stroke-opacity=".13" stroke-width=".25"/>
<path d="${layer(G.streets)}" stroke="#2b3a49" stroke-width=".8"/>
<path d="${layer(G.roads)}" stroke="#3a4a5a" stroke-width="1.3"/>
</g>
${glows.join("\n")}
</svg>
`;
  return { mod, svg, stages, amenities };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check"), off = [];
  for (const id of Object.keys(PLATES)) {
    const { mod, svg, stages, amenities } = buildPlate(id), name = PLATES[id].svg;
    if (!check) { writeFileSync(join(ROOT, name), svg); console.log(`wrote ${name} (${svg.length} bytes)`); }
    else if (readFileSync(join(ROOT, name), "utf8") !== svg) off.push(`${name} is not what this script generates — rebuild it`);
    for (const s of stages) {
      const m = mod.stages.find(x => x.id === s.id), a = mod.config.gpsAnchors.find(x => x.stageId === s.id);
      if (m.x !== s.x || m.y !== s.y) off.push(`${id} stage ${s.id} ships ${m.x},${m.y}; projection says ${s.x},${s.y}`);
      if (!a || a.lat !== s.ll[0] || a.lng !== s.ll[1]) off.push(`${id} anchor ${s.id} ships ${a && [a.lat, a.lng]}; the fitted map says ${s.ll}`);
      if (!check) console.log(`  stage   ${s.id.padEnd(12)} x: ${s.x}, y: ${s.y}`);
    }
    for (const a of mod.amenities) {
      const p = amenities.find(q => q.id === a.plate);
      if (!p) off.push(`${id} amenity ${a.id} names no icon on the official map ("${a.plate}")`);
      else if (a.x !== p.x || a.y !== p.y) off.push(`${id} amenity ${a.id} ships ${a.x},${a.y}; projection says ${p.x},${p.y}`);
    }
    if (!check) for (const a of amenities) console.log(`  amenity ${a.id.padEnd(12)} x: ${a.x}, y: ${a.y}`);
    if (check && !off.length) console.log(`✓ ${name}: ${stages.length} stage + ${mod.amenities.length} amenity x/y are the projection of the official map (${PLATES[id].frame.mPerUnit} m/unit, north up)`);
  }
  if (off.length) { for (const o of off) console.error(`✗ ${o}`); if (check) process.exit(1); }
}
