#!/usr/bin/env node
// build-ultra-map-2026.mjs — the Ultra Miami 2026 ground plate (ultra-2026.svg)
// and every grid x/y the festival ships, made from real-world positions and
// nothing else.
//
//   node scripts/build-ultra-map-2026.mjs          # (re)write ultra-2026.svg, print the x/y table
//   node scripts/build-ultra-map-2026.mjs --check  # the SVG and data x/y match this projection
//
// WHY THIS EXISTS. The old ultra-2026.svg was drawn art: its stage positions
// were placed by eye, so once the 2026-09-06 survey gave the stages real
// coordinates (gpsAnchors, all `osm`), the art put `main` 387 m from where the
// ground says it is. verify.mjs carried an ART_WAIVERS entry for it. This
// script replaces the drawing with a projection, so the art cannot disagree
// with the anchors: one transform makes the plate AND the stage/amenity x/y.
//
// THE FRAME. North up, 7 m per grid unit on both axes (equirectangular about
// the centre below, which is exact to well under a metre over 700 m), so the
// 0-100 square is 700 m on a side, centred on Bayfront Park.
//
// SOURCES, by layer:
//   stages     gpsAnchors in data/festivals/ultra-miami-2026.js (read here, not copied)
//   amenities  icon centres read off the official 2026 site map
//              (map-sources/art/ultra-miami-2026-official.webp, plate pixels)
//              and carried to lat/lng through the thin-plate fit over
//              map-sources/ultra-miami-2026-geo-ties.json (14 ties, LOO RMS 12 m).
//              Torch of Friendship is not on that map; its lat/lng is the
//              OSM position the module shipped before the re-survey, recovered
//              exactly from the old x/y frame.
//   streets    the Biscayne Blvd ties in the same geo-ties file (OSM nodes)
//   park edge  traced off geo-maps/ultra-miami-2026.webp (the same official
//              map, already warped onto the ground), ±15 m. Drawing only:
//              nothing reads a position from it.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA = "data/festivals/ultra-miami-2026.js";
const SVG = "ultra-2026.svg";
const TIES = "map-sources/ultra-miami-2026-geo-ties.json";

export const ULTRA_FRAME = { lat0: 25.77545, lng0: -80.18621, mPerUnit: 7 };
const M_LAT = 111195;                                        // m per degree latitude (spherical)
const M_LNG = M_LAT * Math.cos(ULTRA_FRAME.lat0 * Math.PI / 180);

// lat/lng -> grid. x east, y south, (50, 50) at the frame centre.
export function project(lat, lng, F = ULTRA_FRAME) {
  return {
    x: 50 + (lng - F.lng0) * M_LNG / F.mPerUnit,
    y: 50 - (lat - F.lat0) * M_LAT / F.mPerUnit,
  };
}
const r1 = v => Math.round(v * 10) / 10;

// Amenity ids, types and labels are the module's own; only the position is
// sourced here. `plate` is the icon centre in official-plate pixels.
export const ULTRA_AMENITIES_GEO = {
  ultra1:  { lat: 25.776104, lng: -80.186521, plate: [642, 364],     src: "official map · water station west of the Live Stage bowl" },
  ultra2:  { lat: 25.773866, lng: -80.186591, plate: [961, 384],     src: "official map · water station by UMF Radio" },
  ultra3:  { lat: 25.775822, lng: -80.187459, plate: [676, 504],     src: "official map · first aid by Worldwide, on Biscayne" },
  ultra4:  { lat: 25.774610, lng: -80.186925, plate: [851.5, 426.5], src: "official map · first aid, mid-park west lawn" },
  ultra5:  { lat: 25.776755, lng: -80.185724, plate: [550, 247.5],   src: "official map · restrooms north of the Live Stage" },
  ultra6:  { lat: 25.775115, lng: -80.187180, plate: [780, 463],     src: "official map · restroom block on the Biscayne edge" },
  ultra7:  { lat: 25.775389, lng: -80.186159, plate: [743.5, 325],   src: "official map · food, west of the Main Stage" },
  ultra8:  { lat: 25.774752, lng: -80.186921, plate: [831.5, 426.5], src: "official map · lost & found" },
  ultra9:  { lat: 25.774712, lng: -80.187365, plate: [836, 486],     src: "official map · lockers" },
  ultra10: { lat: 25.774745, lng: -80.186360,                        src: "OSM (pre-survey module position)" },
};

// Park edge, clockwise from the north tip on Biscayne. Drawing only.
const PARK = [[25.778116,-80.187956],[25.778156,-80.187808],[25.778003,-80.187661],[25.777803,-80.187499],[25.777569,-80.187293],[25.777369,-80.187072],[25.777203,-80.186851],[25.777149,-80.186594],[25.777183,-80.186299],[25.777103,-80.185784],[25.776956,-80.185342],[25.776803,-80.184974],[25.776703,-80.184717],[25.77657,-80.184621],[25.776436,-80.184717],[25.77637,-80.184901],[25.775903,-80.185011],[25.775703,-80.185121],[25.775237,-80.185269],[25.77497,-80.185342],[25.774703,-80.185232],[25.774537,-80.185063],[25.77417,-80.185063],[25.773904,-80.18521],[25.77337,-80.18521],[25.772971,-80.18518],[25.772824,-80.185232],[25.772824,-80.186903],[25.772971,-80.186999],[25.77337,-80.18705],[25.773504,-80.187168],[25.774037,-80.187241],[25.774437,-80.187315],[25.77497,-80.187367],[25.775503,-80.187389],[25.77567,-80.187345],[25.776036,-80.187403],[25.776503,-80.187514],[25.776836,-80.187661],[25.777036,-80.187772],[25.777369,-80.187882],[25.777769,-80.187933]];

function loadModule() {
  const window = {};
  vm.runInNewContext(readFileSync(join(ROOT, DATA), "utf8"), { window, console });
  return window.PLURSKY_FESTIVALS["ultra-miami-2026"];
}

export function buildUltraPlate() {
  const mod = loadModule();
  const ties = JSON.parse(readFileSync(join(ROOT, TIES), "utf8")).ties;
  const tie = name => { const t = ties.find(t => t.name === name); if (!t) throw new Error(`tie "${name}" missing from ${TIES}`); return t; };
  const anchor = id => (mod.config.gpsAnchors || []).find(a => a.stageId === id);

  const stages = mod.stages.map(s => {
    const a = anchor(s.id);
    if (!a) throw new Error(`stage ${s.id} has no gpsAnchor to project`);
    const p = project(a.lat, a.lng);
    return { id: s.id, color: s.color, size: s.size, x: r1(p.x), y: r1(p.y) };
  });
  const amenities = mod.amenities.map(a => {
    const g = ULTRA_AMENITIES_GEO[a.id];
    if (!g) throw new Error(`amenity ${a.id} has no sourced position in ULTRA_AMENITIES_GEO`);
    const p = project(g.lat, g.lng);
    return { id: a.id, x: r1(p.x), y: r1(p.y) };
  });

  const f = v => String(Math.round(v * 100) / 100);
  const pt = (lat, lng) => { const p = project(lat, lng); return `${f(p.x)} ${f(p.y)}`; };
  const poly = pts => "M" + pts.map(([la, lo]) => pt(la, lo)).join(" L") + " Z";

  // Biscayne Blvd, north to south, through the surveyed intersections.
  const blvdNames = ["NE 5th St", "NE 4th St", "NE 3rd St", "NE 2nd St", "NE 1st St", "E Flagler St", "SE 1st St", "Chopin Plaza"];
  const blvd = blvdNames.map(n => tie(`Biscayne Blvd x ${n}`));
  const ext = (a, b, k) => [a.lat + (a.lat - b.lat) * k, a.lng + (a.lng - b.lng) * k];
  const blvdPts = [ext(blvd[0], blvd[1], 3), ...blvd.map(t => [t.lat, t.lng]), ext(blvd.at(-1), blvd.at(-2), 4)];
  const blvdPath = "M" + blvdPts.map(([la, lo]) => pt(la, lo)).join(" L");
  // Cross streets run due west from the boulevard to the frame edge.
  const west = ULTRA_FRAME.lng0 - 60 * ULTRA_FRAME.mPerUnit / M_LNG;
  const streets = blvd.slice(0, 7).map(t => `M${pt(t.lat, t.lng)} L${pt(t.lat, west)}`);
  const chopin = tie("Chopin Plaza east end (bay)");
  const chopinPath = `M${pt(blvd[7].lat, blvd[7].lng)} L${pt(chopin.lat, chopin.lng)}`;

  // Downtown: everything west of the boulevard, plus the block south of
  // Chopin Plaza (InterContinental). The bay is the background.
  const bot = blvdPts.at(-1)[0];
  // East edge 40 m past the centreline (under the park), so the far kerb meets the park fence.
  const city = poly([[blvdPts[0][0], west], ...blvdPts.map(([la, lo]) => [la, lo + 0.0004]), [bot, west]]);
  const south = poly([[blvd[7].lat, blvd[7].lng], [chopin.lat, chopin.lng], [bot, chopin.lng], [bot, blvd[7].lng]]);

  const fountain = tie("Mildred and Claude Pepper Fountain (centre)");
  const fp = project(fountain.lat, fountain.lng);
  const amph = tie("Bayfront Park Amphitheater stage roof");
  const ap = project(amph.lat, amph.lng);
  // The amphitheater bowl opens west of the stage: concentric arcs, 12-42 m.
  const arc = r => {
    const a0 = (110 * Math.PI) / 180, a1 = (250 * Math.PI) / 180;
    const p0 = [ap.x + r * Math.cos(a0), ap.y - r * Math.sin(a0)], p1 = [ap.x + r * Math.cos(a1), ap.y - r * Math.sin(a1)];
    return `M${f(p0[0])} ${f(p0[1])} A${f(r)} ${f(r)} 0 0 1 ${f(p1[0])} ${f(p1[1])}`;
  };

  const waves = [];
  for (let y = 6; y < 100; y += 7) waves.push(`<path d="M70 ${y} q 7.5 -1.6 15 0 t 15 0" stroke="#1d5a78" stroke-opacity=".28" stroke-width=".3" fill="none"/>`);

  const glows = stages.map(s => {
    const r = r1(5.5 * (s.size || 1) + 3), g = r1(2.5 * (s.size || 1) + 1.4);
    return `<circle cx="${s.x}" cy="${s.y}" r="${r}" fill="${s.color}" fill-opacity=".2" filter="url(#soft)"/>\n<circle cx="${s.x}" cy="${s.y}" r="${g}" fill="url(#glow)"/>`;
  });

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="1000" viewBox="0 0 100 100">
<title>Ultra Miami 2026 — generated ground plate</title>
<desc>Bayfront Park drawn north-up to scale from the festival's surveyed stage positions and the surrounding streets. Not the official patron map; no festival artwork is reproduced.</desc>
<defs>
  <radialGradient id="glow"><stop offset="0" stop-color="#fff" stop-opacity=".30"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
  <filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.6"/></filter>
</defs>
<rect width="100" height="100" fill="#0d2b3e"/>
${waves.join("\n")}
<path d="${city}" fill="#0a1724"/>
<path d="${south}" fill="#0a1724"/>
${streets.map(d => `<path d="${d}" stroke="#1b2c3d" stroke-width="1.2" fill="none"/>`).join("\n")}
<path d="${chopinPath}" stroke="#1b2c3d" stroke-width="1.2" fill="none"/>
<path d="${poly(PARK)}" fill="#14435c" stroke="#1d5a78" stroke-width=".4" stroke-linejoin="round"/>
<path d="${blvdPath}" stroke="#22374b" stroke-width="3.4" stroke-linejoin="round" fill="none"/>
<path d="${blvdPath}" stroke="#f7ede0" stroke-opacity=".12" stroke-width=".25" stroke-dasharray="1 1" fill="none"/>
<circle cx="${f(fp.x)}" cy="${f(fp.y)}" r="3.6" fill="#0d2b3e" stroke="#1d5a78" stroke-width=".4"/>
${[1.8, 3.4, 5].map(r => `<path d="${arc(r)}" stroke="#f7ede0" stroke-opacity=".10" stroke-width=".45" fill="none"/>`).join("\n")}
${glows.join("\n")}
</svg>
`;
  return { svg, stages, amenities };
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const { svg, stages, amenities } = buildUltraPlate();
  const mod = loadModule();
  const off = [];
  for (const s of stages) { const m = mod.stages.find(x => x.id === s.id); if (m.x !== s.x || m.y !== s.y) off.push(`stage ${s.id} ships ${m.x},${m.y}; projection says ${s.x},${s.y}`); }
  for (const a of amenities) { const m = mod.amenities.find(x => x.id === a.id); if (m.x !== a.x || m.y !== a.y) off.push(`amenity ${a.id} ships ${m.x},${m.y}; projection says ${a.x},${a.y}`); }
  if (process.argv.includes("--check")) {
    const shipped = readFileSync(join(ROOT, SVG), "utf8");
    if (shipped !== svg) off.push(`${SVG} is not what this script generates — rebuild it`);
    if (off.length) { for (const o of off) console.error(`✗ ${o}`); process.exit(1); }
    console.log(`✓ ${SVG} and ${stages.length} stage + ${amenities.length} amenity x/y match the projection (${ULTRA_FRAME.mPerUnit} m/unit, north up)`);
    process.exit(0);
  }
  writeFileSync(join(ROOT, SVG), svg);
  console.log(`wrote ${SVG}`);
  for (const s of stages) console.log(`  stage   ${s.id.padEnd(14)} x: ${s.x}, y: ${s.y}`);
  for (const a of amenities) console.log(`  amenity ${a.id.padEnd(14)} x: ${a.x}, y: ${a.y}`);
  if (off.length) console.log(`\n${off.length} x/y in ${DATA} differ from the projection — update them to the table above.`);
}
