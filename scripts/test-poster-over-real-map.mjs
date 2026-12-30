#!/usr/bin/env node
// The real map is the default map, with the festival's own map laid over it,
// and how strongly that art shows is a claim about how well it fits the ground.
//
// Jake's ruling (2026-10-13): "Real map + poster overlay becomes the default
// everywhere. Poster shows at full strength ONLY where alignment is checked and
// close (Summerfest, Lollapalooza, Outside Lands today). Everywhere else it
// shows faded with a 'not to scale' label until anchors are measured."
//
// The contract this gate holds:
//   1. POSTER_TIER is posterTierFor(cfg, affine, geometryVerifiedFor(id)): the
//      one geometry predicate decides "checked", not a second list. The fleet
//      table below pins today's answer so a festival changing tier is a diff
//      somebody reads, never a silent drift.
//   2. Pins (stages, landmarks, Water/Medical dots) only where the geometry is
//      CHECKED (REAL_MAP_PLACES_CHECKED = affine + geometryVerifiedFor). #313
//      review, Instinct's lane: "Stage pins OFF on unchecked festivals ... pins
//      off, full stop." An unchecked affine still turns poster art into
//      coordinates (Ultra's landed up to 387 m off before its 2026-12-09
//      redraw), and with no affine at all mapToGps() returns the venue centre.
//      A FITTED festival pins each stage where its fitted art draws it
//      (mapGeoref.stages, built by build-geo-plate.py; Jake, 2026-12-29: each
//      map must "match the map graphic overlayed on top of actual
//      cooridinates"), never from its x/y; landmarks and amenities stay off.
//   3. MapScreen hands RealMap the tier's stages and poster; the poster's
//      opacity follows the tier; the posture label names it.
//   4. The real map is on unless the user chose the art map ("0"), or it
//      failed this session; a failure never erases the user's own choice.
//   5. (#313 item 7) No TARGET from poster art on the real map: every stage's
//      x/y on an unchecked festival (a stage id with a fitted spot aside) gives _realMapTarget() null (no meet pin,
//      crew marker or route end), and _meetTargetFor() turns a stage / midpoint
//      / rally without lat/lng into a text-only target with no position. Raw
//      GPS still places; checked festivals still place their stages.
//   6. (#313 item 8) The no-pin opening camera frames the grounds from
//      real-world sources (_groundsLngLats), and every festival's centre +
//      on-site radius covers its measured anchors (ACL's did not, #314).
//   f73: the demo "you" dot shows only where checked geometry places it.
//
// Runs the REAL compiled code (build/data.js + build/map.js) in a vm, plus
// source checks on MapScreen, each proven live by a mutation of the compiled
// source in memory (nothing on disk is rewritten).
import vm from "node:vm";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const MODS = execFileSync("git", ["ls-files", "data/festivals/*.js"], { cwd: ROOT })
  .toString().trim().split("\n").filter(Boolean).map(f => readFileSync(join(ROOT, f), "utf8")).join("\n");
const DATA = readFileSync(join(ROOT, "build", "data.js"), "utf8");
const MAP = readFileSync(join(ROOT, "build", "map.js"), "utf8");
const noop = () => {};
const el = () => ({ style: {}, setAttribute: noop, appendChild: noop, addEventListener: noop, classList: { add: noop, remove: noop } });

function load(fid, mapSrc = MAP) {
  const store = { onboarded: "v1", active_festival_id: fid, active_festival_explicit: "1" };
  const ctx = {
    console: { log: noop, warn: noop, error: noop }, Date, Math, JSON, Object, Array, Promise,
    String, Number, Boolean, Set, Map, WeakMap, Symbol, Proxy, Reflect, RegExp, Error, isNaN, parseInt, parseFloat, isFinite, Intl,
    setTimeout: noop, clearTimeout: noop, setInterval: noop, clearInterval: noop, requestAnimationFrame: noop,
    fetch: () => new Promise(noop), URLSearchParams, URL, location: { search: "", hash: "", pathname: "/", href: "http://x/", protocol: "http:" },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: noop, removeItem: noop },
    navigator: { userAgent: "node", geolocation: {}, vibrate: noop, onLine: true },
    document: { addEventListener: noop, removeEventListener: noop, documentElement: { style: {} }, body: el(),
                createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
                head: { appendChild: noop } },
    React: new Proxy(function () {}, { get: () => () => null, apply: () => null }),
    ReactDOM: { createRoot: () => ({ render: noop }), createPortal: () => null },
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx;
  ctx.addEventListener = noop; ctx.removeEventListener = noop;
  ctx.matchMedia = () => ({ matches: false, addEventListener: noop, addListener: noop });
  vm.createContext(ctx);
  vm.runInContext(MODS, ctx);
  vm.runInContext(DATA, ctx, { filename: "build/data.js" });
  vm.runInContext(mapSrc, ctx, { filename: "build/map.js" });
  return vm.runInContext(`({ id: FESTIVAL_CONFIG.id, DS: _DATA_SETS, tier: POSTER_TIER, affine: MAP_AFFINE,
    realStages: REAL_MAP_STAGES, placed: PLACED_STAGES, posterTierFor, _solveMapAffine, geometryVerifiedFor,
    placesChecked: REAL_MAP_PLACES_CHECKED, realAmenities: REAL_MAP_AMENITIES, amenities: AMENITIES,
    unchecked: POSTER_OPACITY_UNCHECKED, fittedOpacity: POSTER_OPACITY_FITTED, cfg: FESTIVAL_CONFIG, stagesAll: STAGES,
    artGeorefFor, artGeoref: ART_GEOREF, officialSrc: OFFICIAL_MAP_SRC, maxRms: ARTFIT_MAX_RMS_M, maxApproxRms: ARTFIT_APPROX_MAX_RMS_M,
    _realMapTarget, _meetTargetFor, _groundsLngLats, _showYou, distMiles, _stageGps })`, ctx);
}

// Today's answer. A festival moves up ONLY by measured anchors (first-party
// evidence per anchor); edit this table in the same PR that registers them.
const EXPECTED = {
  // Ultra Miami joined 2026-12-09: its plate and x/y are now projected from its
  // seven osm anchors (scripts/build-ultra-map-2026.mjs), so they agree.
  checked:   ["summerfest-2026", "lollapalooza-2026", "outside-lands-2026", "ultra-miami-2026"],
  unchecked: [],
  // The festival's own art fitted to the ground by street ties
  // (scripts/build-geo-plate.py, map-sources/<id>-geo-ties.json). The ART is
  // placed, and the same fit places each drawn stage (mapGeoref.stages).
  // Jake, 2026-11-12: "let's try to get each map overlayed on top of the real
  // ground" added Ultra, EDC LV, Dreamstate and CRSSD (CRSSD keeps its real
  // basemap and lays its fitted art on it). Jake, 2026-11-12: "I think we can
  // make it work with event map over the location it's being held at" added
  // Escape, ACL and Gov Ball as APPROXIMATE fits (art too far out of
  // proportion to agree within 15 m, pinned at every tie).
  fitted:    ["edc-orlando-2026", "hard-summer-2026", "iii-points-2026",
              "edc-lv-2026", "dreamstate-socal-2026", "crssd-fall-2026",
              "escape-halloween-2026", "acl-2026", "governors-ball-2026"],
};
// Festivals whose own official art is fitted to the streets, whatever their
// tier: the real map lays the warped plate at its measured bounds. A checked
// festival keeps its stage pins; the art placement is separate (Jake,
// 2026-11-11: "use the map we do it for other festivals").
const GEOREFFED = [...EXPECTED.fitted, "summerfest-2026", "lollapalooza-2026", "outside-lands-2026", "ultra-miami-2026"];
const expectedTier = id => EXPECTED.checked.includes(id) ? "checked" : EXPECTED.unchecked.includes(id) ? "unchecked"
  : EXPECTED.fitted.includes(id) ? "fitted" : "none";

function fleet(mapSrc) {
  const fails = [];
  const ok = (c, msg) => { if (!c) fails.push(msg); };
  const P = load("summerfest-2026", mapSrc);
  const ids = Object.keys(P.DS);
  ok(ids.length >= 19, `only ${ids.length} festivals in _DATA_SETS (loader broke?)`);
  for (const id of ids) {
    const { config: cfg, stages } = P.DS[id];
    const aff = P._solveMapAffine(cfg, stages);
    const ver = P.geometryVerifiedFor(id);
    const t = P.posterTierFor(cfg, aff, ver);
    ok(t === expectedTier(id), `${id}: tier "${t}", expected "${expectedTier(id)}"`);
    ok((t === "checked") === ver, `${id}: "checked" must mean geometryVerifiedFor() passes (tier ${t}, verified ${ver})`);
    if (cfg.mapMode === "real") ok(t === "none" || (t === "fitted" && !!P.artGeorefFor(cfg)), `${id}: mapMode "real" lays only fitted art (tier ${t})`);
    if (t === "fitted") ok(!!P.artGeorefFor(cfg), `${id}: "fitted" needs a mapGeoref that passes artGeorefFor()`);
    ok(!!(t !== "none" && P.artGeorefFor(cfg)) === GEOREFFED.includes(id), `${id}: fitted art placement ${!!P.artGeorefFor(cfg)} (tier ${t}), expected ${GEOREFFED.includes(id)}`);
  }
  // A loose fit never places art: the rms ceiling is the claim "fits within metres".
  {
    const g = { image: "geo-maps/x.webp", bounds: [-1, 1, 1, 2], rmsM: 4 };
    ok(!!P.artGeorefFor({ mapGeoref: g }), "artGeorefFor: control — a tight fit is accepted");
    ok(!P.artGeorefFor({ mapGeoref: { ...g, rmsM: P.maxRms + 1 } }), `artGeorefFor: a fit looser than ${P.maxRms} m is accepted`);
    ok(!P.artGeorefFor({ mapGeoref: { ...g, rmsM: undefined } }), "artGeorefFor: a fit with no rms is accepted");
    ok(!P.artGeorefFor({ mapGeoref: { ...g, bounds: [1, 1, -1, 2] } }), "artGeorefFor: inverted bounds are accepted");
    // An approximate fit gets the looser ceiling, and only when flagged exactly.
    ok(P.maxApproxRms > P.maxRms, `artGeorefFor: approximate ceiling ${P.maxApproxRms} m must be looser than ${P.maxRms} m`);
    ok(!!P.artGeorefFor({ mapGeoref: { ...g, rmsM: P.maxRms + 1, approximate: true } }), "artGeorefFor: control — an approximate fit past 15 m is accepted");
    ok(!P.artGeorefFor({ mapGeoref: { ...g, rmsM: P.maxApproxRms + 1, approximate: true } }), `artGeorefFor: an approximate fit looser than ${P.maxApproxRms} m is accepted`);
    ok(!P.artGeorefFor({ mapGeoref: { ...g, rmsM: P.maxRms + 1, approximate: "true" } }), "artGeorefFor: a fit flagged approximate by a string is accepted");
  }
  // The active-festival constants agree with the function (one policy).
  // EDC Orlando is gated (it cannot be the active festival); its tier is pinned above.
  for (const id of ["summerfest-2026", "lollapalooza-2026", "outside-lands-2026", "ultra-miami-2026", "acl-2026", "governors-ball-2026",
                    "edc-lv-2026", "escape-halloween-2026", "iii-points-2026", "hard-summer-2026",
                    "dreamstate-socal-2026", "crssd-fall-2026"]) {
    const A = load(id, mapSrc);
    ok(A.id === id, `active festival is ${A.id}, not ${id} (a gated id silently loads the default)`);
    ok(A.tier === expectedTier(id), `${id} active: POSTER_TIER "${A.tier}", expected "${expectedTier(id)}"`);
    const checked = expectedTier(id) === "checked";
    if (GEOREFFED.includes(id)) {
      ok(A.artGeoref && A.officialSrc === A.artGeoref.image, `${id}: fitted art, so the real map lays the fitted plate (src ${A.officialSrc})`);
    } else {
      ok(!A.artGeoref && A.officialSrc === A.cfg.mapImage, `${id}: not fitted, so the real map lays the art itself (src ${A.officialSrc})`);
    }
    ok(A.placesChecked === checked, `${id}: pins placed=${A.placesChecked}, expected ${checked} (only checked geometry places pins)`);
    if (checked) {
      ok(A.realStages.length === A.placed.length && A.placed.length > 0, `${id}: checked, so the real map pins all ${A.placed.length} placed stages (got ${A.realStages.length})`);
      ok(A.realAmenities.length === A.amenities.length && A.amenities.some(a => a.type === "water") && A.amenities.some(a => a.type === "med"),
        `${id}: checked, so Water and Medical are on the real map (${A.realAmenities.length}/${A.amenities.length} amenities)`);
    } else {
      const drawn = A.artGeoref?.stages || {};
      // Escape lays its 2025 map, which draws five of its seven 2026 stages: the
      // other two have no position anywhere and stay unpinned.
      const n0 = id === "escape-halloween-2026" ? 5 : A.stagesAll.length;
      ok(A.realStages.length === n0 && n0 > 0, `${id}: fitted, so the real map pins all ${n0} drawn stages (got ${A.realStages.length})`);
      const [w, s, e, n] = A.artGeoref?.bounds || [];
      for (const st of A.realStages) {
        const at = A._stageGps(st), d = drawn[st.id];
        ok(d && at.lat === d[0] && at.lng === d[1], `${id}/${st.id}: pinned at ${at.lat},${at.lng}, the fitted art draws it at ${d}`);
        ok(at.lat > s && at.lat < n && at.lng > w && at.lng < e, `${id}/${st.id}: pinned off its own map`);
      }
      ok(A.realAmenities.length === 0, `${id}: not checked, so no amenity dots from poster positions (got ${A.realAmenities.length})`);
    }
  }
  ok(P.unchecked > 0 && P.unchecked <= 0.5, `unchecked poster opacity ${P.unchecked} must read as faded (0 < o <= 0.5)`);
  ok(P.fittedOpacity > P.unchecked && P.fittedOpacity < 1, `fitted art opacity ${P.fittedOpacity} must read stronger than unchecked and keep the ground visible`);
  return fails;
}

// Source contract on the compiled MapScreen / RealMap.
const SRC = [
  ["RealMap gets the tier's stages", /stages:\s*REAL_MAP_STAGES/],
  ["RealMap gets the poster only when the tier places it", /officialMap:\s*POSTER_TIER !== "none"/],
  ["poster opacity follows the tier", /"raster-opacity":\s*POSTER_TIER === "checked"[\s\S]{0,120}POSTER_TIER === "fitted" \? POSTER_OPACITY_FITTED : POSTER_OPACITY_UNCHECKED/],
  ["fitted art is laid at its own bounds, not the stage affine", /coordinates = ART_GEOREF \? _geoPlateCorners\(ART_GEOREF\) : _officialMapCorners/],
  ["fitted art places itself without stage anchors", /if \(!MAP_AFFINE && !ART_GEOREF\) return;/],
  ["real map is on unless the user chose \"0\"", /localStorage\.getItem\("plursky_use_realmap"\) !== "0"/],
  ["a failed real map holds for the session", /sessionStorage\.getItem\("plursky_realmap_failed"\) === "1"\) return false/],
  ["a failure does not erase the user's choice", s => !/removeItem\("plursky_use_realmap"\)/.test(s)],
  ["the toggle records both choices", /setItem\("plursky_use_realmap", v \? "1" : "0"\)/],
  ["posture: unplaced pins on the real map read NO STAGE PINS", /REAL_MAP_ONLY \|\| useRealMap && !REAL_MAP_PLACES_CHECKED \? useRealMap && POSTER_TIER === "fitted" \? \(ART_GEOREF && ART_GEOREF\.approximate \? "APPROX MAP" : "OFFICIAL MAP"\) \+ \(REAL_MAP_STAGES\.length \? "" : " · NO STAGE PINS"\) : useRealMap && POSTER_TIER === "unchecked" \? "NOT TO SCALE · NO STAGE PINS" : "VENUE MAP · NO STAGE PINS"/],
  ["landmarks need checked placement", /SUB_LANDMARKS = REAL_MAP_PLACES_CHECKED \?/],
  ["the route ends on the drawn stage", /picked \? \{\s*x: picked\.x,\s*y: picked\.y,\s*stageId: picked\.id\s*\} : null/],
  ["RealMap gets the checked amenities", /amenities:\s*REAL_MAP_AMENITIES/],
  ["Water/Medical chips follow the map on screen", /has = t => mapAmenities\.some/],
  ["the real map's zoom buttons drive the real map", s => /zoomIn = \(\) => useRealMap \? realMapCtl\.current\?\.zoomIn\(\)/.test(s) && /zoomOut = \(\) => useRealMap \? realMapCtl\.current\?\.zoomOut\(\)/.test(s) && /controlRef:\s*realMapCtl/.test(s)],
  ["a failed overlay is latched off", s => /if \(officialMapFailedRef\.current\) return;/.test(s) && /sourceId === "official-map"\) \{\s*officialMapFailedRef\.current = true;/.test(s)],
  // MapLibre cannot decode SVG (createImageBitmap); six festivals ship SVG art.
  ["an SVG map is rasterised before MapLibre sees it", /toDataURL\("image\/png"\)/],
  ["the image source loads the rasterised URL", /(?:const|var) src = dims\.url \|\| OFFICIAL_MAP_SRC/],
  ["both maps get only a placeable meet pin", s => (s.match(/meetTarget:\s*meetPin/g) || []).length === 2],
  ["every meet target is built through _meetTargetFor (only the drawn map's own click sets one raw)", s => (s.match(/setMeetTarget\(\{/g) || []).length === 1 && !/setMeetTarget\(target\)/.test(s) && /setMeet = t => setMeetTarget\(_meetTargetFor\(t, useRealMap\)\)/.test(s)],
  ["GO HERE only where the map can place the stage", /onGoHere:\s*canRouteToStage \? goToStage : null/],
  ["GO HERE asks about the selected stage, not the festival", /canRouteToStage = \(useRealMap \? REAL_MAP_STAGES : PLACED_STAGES\)\.some\(s => s\.id === selectedStage\)/],
  // CRSSD's stages have no x/y, so only the stage id says the target moved.
  ["the meet pin follows a stage with no grid position", /\[loaded, meetTarget\?\.stageId, meetTarget\?\.x/],
  ["a text-only target is never rallied", /meetPin && isSharing/],
  ["a failed map overlay is dropped, not an error card", /e\.sourceId === "official-map"\)[\s\S]{0,240}removeSource\("official-map"\)[\s\S]{0,40}return;/],
];
function source(s) {
  return SRC.filter(([, t]) => !(typeof t === "function" ? t(s) : t.test(s))).map(([n]) => `source: ${n}`);
}

// 5 + 6: targets and grounds, on the real compiled code.
function targets(mapSrc = MAP) {
  const out = [];
  const T = { lat: 25.7765, lng: -80.1866 };     // a raw fix (Bayfront Park)
  for (const fid of ["edc-lv-2026", "acl-2026", "iii-points-2026", "governors-ball-2026"]) {
    const P = load(fid, mapSrc);
    if (P.id !== fid) { out.push(`${fid}: loaded ${P.id}`); continue; }
    // A festival with no stage x/y at all gets a forced grid point (it would land on the venue centre).
    let st = P.stagesAll.filter(s => Number.isFinite(s.x) && Number.isFinite(s.y));
    if (!st.length) st = [{ id: "grid-centre", name: "Main Room", x: 50, y: 50 }];
    const leaked = st.filter(s => P._realMapTarget({ x: s.x, y: s.y }) || P._realMapTarget({ x: s.x, y: s.y, stageId: "no-such-stage", label: s.name }));
    if (leaked.length) out.push(`${fid}: poster x/y reaches a real-map target (${leaked.map(s => s.id).join(",")})`);
    if (st[0]) {
      const m = P._meetTargetFor({ x: st[0].x, y: st[0].y, label: st[0].name }, true);
      if (!m || !m.textOnly || "x" in m || "y" in m || m.label !== st[0].name) out.push(`${fid}: a target with only a poster position is not text-only on the real map (${JSON.stringify(m)})`);
      const d = P.artGeoref?.stages?.[st[0].id] || [], at = P._realMapTarget({ x: st[0].x, y: st[0].y, stageId: st[0].id });
      if (!at || at.lat !== d[0] || at.lng !== d[1]) out.push(`${fid}: meet at ${st[0].id} stands at ${JSON.stringify(at)}, the fitted art draws it at ${d}`);
      const mid = P._meetTargetFor({ x: 50, y: 50, label: "Meet Ava" }, true);
      if (!mid?.textOnly) out.push(`${fid}: a grid midpoint keeps a position on the real map`);
      const drawn = P._meetTargetFor({ x: st[0].x, y: st[0].y, label: st[0].name }, false);
      if (drawn?.textOnly || drawn?.x !== st[0].x) out.push(`${fid}: the drawn map lost its own art target`);
    }
    const raw = P._realMapTarget({ x: 1, y: 1, gps: T });
    if (!raw || raw.lat !== T.lat || raw.lng !== T.lng) out.push(`${fid}: raw GPS no longer places (${JSON.stringify(raw)})`);
    const rally = P._meetTargetFor({ x: 1, y: 1, gps: T, label: "Rally" }, true);
    if (rally?.textOnly) out.push(`${fid}: a rally that carries lat/lng was stripped`);
    if (P._realMapTarget({ x: 50, y: 50, gps: { lat: 91, lng: 0 } })) out.push(`${fid}: an out-of-range fix placed`);
  }
  // Positive control: checked geometry still places stages (else the above is vacuous).
  for (const fid of ["summerfest-2026", "lollapalooza-2026", "ultra-miami-2026"]) {
    const P = load(fid, mapSrc);
    const st = P.stagesAll.filter(s => Number.isFinite(s.x));
    const placed = st.filter(s => P._realMapTarget({ x: s.x, y: s.y }));
    if (!P.placesChecked || placed.length !== st.length || !st.length) out.push(`${fid}: control — checked stages place ${placed.length}/${st.length}`);
    const m = P._meetTargetFor({ x: st[0].x, y: st[0].y, label: st[0].name }, true);
    if (m?.textOnly) out.push(`${fid}: control — a checked stage meet went text-only`);
  }
  // 6: grounds. ACL frames its three surveyed anchors, and its configured
  // centre lies outside them (what made the old camera open off the grounds).
  {
    const P = load("acl-2026", mapSrc);
    const g = P._groundsLngLats(P.cfg);
    if (g.length < 3) out.push(`acl-2026: grounds from ${g.length} point(s), expected its 3 anchors`);
    const inBox = (lng, lat) => g.length && lat >= Math.min(...g.map(p => p[1])) && lat <= Math.max(...g.map(p => p[1])) && lng >= Math.min(...g.map(p => p[0])) && lng <= Math.max(...g.map(p => p[0]));
    // #314: the centre was 616–1049 m off its grounds; it is now their measured centroid.
    if (!inBox(P.cfg.gps.lng, P.cfg.gps.lat)) out.push(`acl-2026: configured centre ${P.cfg.gps.lat},${P.cfg.gps.lng} is off the grounds`);
  }
  for (const fid of ["iii-points-2026", "ultra-miami-2026"]) {
    const P = load(fid, mapSrc);
    if (P._groundsLngLats(P.cfg).length < 2) out.push(`${fid}: no grounds to frame`);
  }
  // 8 (root cause, #314): every festival's on-site radius covers every
  // measured anchor, so a real fix on a measured stage reads on-site.
  {
    const P0 = load("acl-2026", mapSrc);
    for (const [fid, ds] of Object.entries(P0.DS)) {
      const c = ds.FESTIVAL_CONFIG || ds.config || ds, g = c && c.gps;
      if (!g) continue;
      const far = (c.gpsAnchors || []).filter(a => Number.isFinite(a.lat) && P0.distMiles(g.lat, g.lng, a.lat, a.lng) > (g.onSiteRadiusMi || 0));
      if (far.length) out.push(`${fid}: anchors outside the on-site radius: ${far.map(a => a.stageId).join(",")}`);
    }
  }
  // f73 ruling: the demo dot shows only where checked geometry places it.
  {
    const el = () => { const e = { style: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } }; return e; };
    // ACL stands in for the unchecked case since Ultra's plate became a projection (2026-12-09).
    const U = load("acl-2026", mapSrc), Sf = load("summerfest-2026", mapSrc);
    const a = el(); U._showYou(a, { x: 40, y: 60 });
    if (a.style.display !== "none") out.push("acl: the demo dot shows at a poster position");
    const b = el(); U._showYou(b, { x: 40, y: 60, live: true, gps: { lat: 30.2669, lng: -97.7705 } });
    if (b.style.display === "none") out.push("acl: a live fix is hidden");
    const c = el(); Sf._showYou(c, { x: 40, y: 60 });
    if (c.style.display === "none") out.push("summerfest: control — the demo dot hides on checked geometry");
  }
  return out;
}

let checks = 0, failed = 0;
const report = (fails, label) => { checks++; if (fails.length) { failed++; console.log(`  ✗  ${label}:\n     ` + fails.join("\n     ")); } };
report(fleet(MAP), "fleet table");
report(targets(MAP), "targets and grounds (#313 items 7, 8)");
for (const [n] of SRC) { checks++; }
const srcFails = source(MAP);
if (srcFails.length) { failed++; console.log("  ✗  " + srcFails.join("\n  ✗  ")); }

// Mutations: each must turn the gate red. A mutation that does not apply is a
// broken gate, not a pass.
const MUT = [
  ["tier ignores verification", "if (affine && verified) return \"checked\";", "if (affine) return \"checked\";", "fleet"],
  ["tier ignores the affine", "return affine ? \"unchecked\" : \"none\";", "return \"unchecked\";", "fleet"],
  ["fitted art ignored", "if (artGeorefFor(cfg)) return \"fitted\";", "", "fleet"],
  ["a loose fit places art", ": ARTFIT_MAX_RMS_M;", ": 1e9;", "fleet"],
  ["an approximate fit places art at any error", "g.approximate === true ? ARTFIT_APPROX_MAX_RMS_M", "g.approximate === true ? 1e9", "fleet"],
  ["an approximate fit needs no flag", "g.approximate === true ?", "true ?", "fleet"],
  ["approximate art reads OFFICIAL MAP", "ART_GEOREF.approximate ? \"APPROX MAP", "false ? \"APPROX MAP", "src"],
  ["fitted art placed through the stage affine", "coordinates = ART_GEOREF ? _geoPlateCorners(ART_GEOREF) :", "coordinates = false ? _geoPlateCorners(ART_GEOREF) :", "src"],
  ["fitted art loads the raw poster", "OFFICIAL_MAP_SRC = ART_GEOREF ? ART_GEOREF.image : FESTIVAL_CONFIG.mapImage;", "OFFICIAL_MAP_SRC = FESTIVAL_CONFIG.mapImage;", "fleet"],
  ["fitted pins follow the poster x/y", "return _fittedStageGps(s.id) || mapToGps(s.x, s.y);", "return mapToGps(s.x, s.y);", "fleet"],
  ["fitted festivals pin nothing again", ".filter(s => !!_fittedStageGps(s.id))", ".filter(s => false)", "fleet"],
  ["meet at a fitted stage goes text-only", "if (drawn) return drawn;", "", "targets"],
  ["the route end ignores the drawn stage", "stageId: picked.id", "stageId: null", "src"],
  ["placement ignores verification", "REAL_MAP_PLACES_CHECKED = !!MAP_AFFINE && !!MAP_REGISTRATION_SOURCED;", "REAL_MAP_PLACES_CHECKED = !!MAP_AFFINE;", "fleet"],
  ["amenities pinned from unchecked art", "REAL_MAP_AMENITIES = REAL_MAP_PLACES_CHECKED &&", "REAL_MAP_AMENITIES = true &&", "fleet"],
  ["RealMap gets no amenities", "amenities: REAL_MAP_AMENITIES", "amenities: []", "src"],
  ["chips art-map only again", "has = t => mapAmenities.some", "has = t => !useRealMap && mapAmenities.some", "src"],
  ["zoom drives the art map only", "useRealMap ? realMapCtl.current?.zoomIn()", "false ? realMapCtl.current?.zoomIn()", "src"],
  ["overlay failure not latched", "if (officialMapFailedRef.current) return;", "", "src"],
  ["RealMap back on all placed stages", "stages: REAL_MAP_STAGES", "stages: PLACED_STAGES", "src"],
  ["poster whenever there is art", "officialMap: POSTER_TIER !== \"none\"", "officialMap: !!FESTIVAL_CONFIG.mapImage", "src"],
  ["opt-in default restored", "localStorage.getItem(\"plursky_use_realmap\") !== \"0\"", "localStorage.getItem(\"plursky_use_realmap\") === \"1\"", "src"],
  ["landmarks on unchecked anchors", "SUB_LANDMARKS = REAL_MAP_PLACES_CHECKED ?", "SUB_LANDMARKS = MAP_AFFINE ?", "src"],
  ["SVG handed to MapLibre raw", "src = dims.url || OFFICIAL_MAP_SRC", "src = OFFICIAL_MAP_SRC", "src"],
  ["poster x/y reaches a real-map target", "if (!REAL_MAP_PLACES_CHECKED || !Number.isFinite(p.x)", "if (!Number.isFinite(p.x)", "targets"],
  ["meet target keeps its art position", "if (!t || t.textOnly || !onRealMap || _realMapTarget(t)) return t;", "return t;", "targets"],
  ["grounds ignore the anchors", "return an.length >= 2 ? an.map(a => [a.lng, a.lat]) : [];", "return [];", "targets"],
  ["demo dot always shown", "el.style.display = shown ? \"\" : \"none\";", "el.style.display = \"\";", "targets"],
  ["maps draw a text-only target", "meetTarget: meetPin", "meetTarget: meetTarget", "src"],
  ["GO HERE on every map", "canRouteToStage ? goToStage : null", "goToStage", "src"],
  ["GO HERE to a stage the map does not draw", ".some(s => s.id === selectedStage)", ".length > 0", "src"],
  ["the meet pin ignores a new stage", "meetTarget?.stageId, meetTarget?.x", "meetTarget?.x", "src"],
  ["stage meet built raw", "setMeet({", "setMeetTarget({", "src"],
  ["overlay failure becomes the error card", "e.sourceId === \"official-map\"", "e.sourceId === \"never\"", "src"],
];
let caught = 0;
for (const [name, a, b, kind] of MUT) {
  checks++;
  if (!MAP.includes(a)) { failed++; console.log(`  ✗  mutation "${name}" did not apply (needle missing from build/map.js)`); continue; }
  const m = MAP.split(a).join(b);
  const red = kind === "fleet" ? fleet(m).length > 0 : kind === "targets" ? targets(m).length > 0 : source(m).length > 0;
  if (red) caught++; else { failed++; console.log(`  ✗  mutation "${name}" was NOT caught`); }
}
if (failed) { console.log(`✗ poster over real map: ${failed} of ${checks} checks failed`); process.exit(1); }
console.log(`  ✓ poster over real map: ${checks} checks (fleet table ${Object.values(EXPECTED).flat().length} tiered + the rest none; ${caught}/${MUT.length} mutations caught)`);
