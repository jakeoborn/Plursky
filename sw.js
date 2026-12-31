const CACHE      = 'plursky-v0000000000';
// Tile cache is intentionally separate from the app cache so map tiles
// survive APP_VER bumps. Tiles for a given (z, x, y) are immutable, so
// cache-first forever is correct.
const TILE_CACHE = 'plursky-tiles-v1';
const APP_VER    = 'v0000000000';

// Own-origin app files â€” versioned to match what index.html requests.
// Pages, scripts and data install all or nothing; pictures one by one.
const LOCAL = [
  './',
  './index.html',
  './manifest.json',
  './callback.html',
  './share.html',
  './og.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  // The board's faces: offline, a missing one falls back to the system stack.
  './fonts/anton-latin.woff2',
  './fonts/anton-latin-ext.woff2',
  './fonts/space-grotesk-latin.woff2',
  './fonts/space-grotesk-latin-ext.woff2',
  './fonts/instrument-serif-latin.woff2',
  './fonts/instrument-serif-latin-ext.woff2',
  './fonts/instrument-serif-italic-latin.woff2',
  './fonts/instrument-serif-italic-latin-ext.woff2',
  './fonts/martian-mono-latin.woff2',
  './fonts/martian-mono-latin-ext.woff2',
  // The app's two faces: Chivo (titles) and Geologica (everything else), OFL.
  './fonts/chivo-latin.woff2',
  './fonts/chivo-latin-ext.woff2',
  './fonts/geologica-latin.woff2',
  './fonts/geologica-latin-ext.woff2',
  // Wave-1 festival data modules. Must be cached alongside data.jsx and must
  // load before it — index.html enforces the order; this list only has to make
  // sure they are all present offline. A missing one drops that festival from
  // the switcher (data.jsx warns and skips) rather than breaking the app.
  `./data/festivals/ultra-miami-2026.js?v=${APP_VER}`,
  `./data/festivals/governors-ball-2026.js?v=${APP_VER}`,
  `./data/festivals/summerfest-2026.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-2026.js?v=${APP_VER}`,
  `./data/festivals/outside-lands-2026.js?v=${APP_VER}`,
  `./data/festivals/iii-points-2026.js?v=${APP_VER}`,
  `./data/festivals/nocturnal-wonderland-2026.js?v=${APP_VER}`,
  `./data/festivals/crssd-fall-2026.js?v=${APP_VER}`,
  `./data/festivals/portola-2026.js?v=${APP_VER}`,
  `./data/festivals/hard-summer-2026.js?v=${APP_VER}`,
  `./data/festivals/arc-2026.js?v=${APP_VER}`,
  `./data/festivals/escape-halloween-2026.js?v=${APP_VER}`,
  `./data/festivals/dreamstate-socal-2026.js?v=${APP_VER}`,
  `./data/festivals/decadence-colorado-2026.js?v=${APP_VER}`,
  `./data/festivals/jackpot-2026.js?v=${APP_VER}`,
  `./data/festivals/countdown-nye-2026.js?v=${APP_VER}`,
  `./data/festivals/lights-all-night-2026.js?v=${APP_VER}`,
  `./data/festivals/decadence-arizona-2026.js?v=${APP_VER}`,
  `./data/festivals/sunset-on-the-river-2027.js?v=${APP_VER}`,
  `./data/festivals/dwp-2026.js?v=${APP_VER}`,
  `./data/festivals/edc-thailand-2026.js?v=${APP_VER}`,
  `./data/festivals/tomorrowland-thailand-2026.js?v=${APP_VER}`,
  `./data/festivals/groove-cruise-2027.js?v=${APP_VER}`,
  `./data/festivals/day-zero-tulum-2027.js?v=${APP_VER}`,
  `./data/festivals/coachella-2027.js?v=${APP_VER}`,
  `./data/festivals/time-warp-2027.js?v=${APP_VER}`,
  `./data/festivals/tomorrowland-winter-2027.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-brasil-2027.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-chile-2027.js?v=${APP_VER}`,
  `./data/festivals/forbidden-kingdom-2027.js?v=${APP_VER}`,
  `./data/festivals/ubbi-dubbi-2027.js?v=${APP_VER}`,
  `./data/festivals/lightning-in-a-bottle-2027.js?v=${APP_VER}`,
  `./data/festivals/edc-mexico-2027.js?v=${APP_VER}`,
  `./data/festivals/ultra-miami-2027.js?v=${APP_VER}`,
  `./data/festivals/untold-2027.js?v=${APP_VER}`,
  `./data/festivals/world-club-dome-2027.js?v=${APP_VER}`,
  `./data/festivals/bass-coast-2027.js?v=${APP_VER}`,
  `./data/festivals/awakenings-2027.js?v=${APP_VER}`,
  `./data/festivals/sonar-2027.js?v=${APP_VER}`,
  `./data/festivals/creamfields-2027.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-india-2027.js?v=${APP_VER}`,
  `./data/festivals/primavera-sound-2027.js?v=${APP_VER}`,
  `./data/festivals/tomorrowland-brasil-2027.js?v=${APP_VER}`,
  `./data/festivals/electric-forest-2027.js?v=${APP_VER}`,
  `./data/festivals/sziget-2027.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-argentina-2027.js?v=${APP_VER}`,
  `./data/festivals/movement-2027.js?v=${APP_VER}`,
  `./data/festivals/veld-2027.js?v=${APP_VER}`,
  `./data/festivals/crssd-spring-2027.js?v=${APP_VER}`,
  `./data/festivals/glastonbury-2027.js?v=${APP_VER}`,
  `./data/festivals/jazz-fest-2027.js?v=${APP_VER}`,
  `./data/festivals/lollapalooza-berlin-2027.js?v=${APP_VER}`,
  `./data/festivals/let-it-roll-2027.js?v=${APP_VER}`,
  `./data/festivals/m3f-2027.js?v=${APP_VER}`,
  // Licensed artist-photo ledger runtime (data/artist-photos/ledger.json → build-artist-photo-ledger.mjs).
  `./data/artist-photos.js?v=${APP_VER}`,
  // One artist key for the photo lookup and the registry (artist repository M3).
  `./data/artist-key.js?v=${APP_VER}`,
  // Festival-art ledger (Item 6): official tile art, data/festival-art.js.
  `./data/festival-art.js?v=${APP_VER}`,
  // Festival photo galleries: Commons credits ledger (the photos load on demand).
  `./data/festival-gallery.js?v=${APP_VER}`,
  // Each festival's own safety page (Me tab, Safety & care).
  `./data/festival-safety.js?v=${APP_VER}`,
  // Public plan-share payload contract (#74): the in-app link builds through it.
  `./data/plan-share-contract.js?v=${APP_VER}`,
  // Ground plates (mapImage targets). Not every festival module has one: ARC,
  // III Points, CRSSD and Portola ship mapMode "real" and no plate.
  //
  // ⚠ THE SCRIPTS, DATA AND FONTS IN THIS LIST ARE ATOMIC. The install handler
  // below uses cache.addAll() for them, which rejects as a unit — ONE entry that
  // 404s and no phone gets a new offline copy. It only console.warn()s, so the
  // symptom is invisible until someone is on a festival field with no signal.
  // That is why the "precache integrity" gate in scripts/verify.mjs asserts, in
  // both directions, that every mapImage is listed here and every own-origin
  // entry here exists on disk and is tracked in git.
  //
  // Born from: acl-park.webp, edc-map-2026.jpg and edco-tinker-2026.jpg were all
  // rendered by the app but never added here — ACL (Oct 9), EDC and EDC Orlando
  // (Nov 6-8) each had no offline map, which is the point of the app on a field.
  './ultra-2026.svg',
  './govball-2026.svg',
  './summerfest-2026.svg',
  './lolla-2026.svg',
  './osl-2026.svg',
  './nocturnal-2026.svg',
  './hard-summer-2026.webp',
  './escape-2025-map.webp',
  './acl-park-2026.webp',
  './iiip-map-2026.webp',
  './edc-map-2026.jpg',
  './night-booth.webp',
  './edco-tinker-2026.webp',
  './dreamstate-socal-2026-map.webp',
  // Official map art fitted to each venue (scripts/build-geo-plate.py).
  './geo-maps/acl-2026.webp',
  './geo-maps/crssd-fall-2026.webp',
  './geo-maps/dreamstate-socal-2026.webp',
  './geo-maps/edc-orlando-2026.webp',
  './geo-maps/edc-lv-2026.webp',
  './geo-maps/escape-halloween-2026.webp',
  './geo-maps/governors-ball-2026.webp',
  './geo-maps/hard-summer-2026.webp',
  './geo-maps/iii-points-2026.webp',
  './geo-maps/lollapalooza-2026.webp',
  './geo-maps/outside-lands-2026.webp',
  './geo-maps/summerfest-2026.webp',
  './geo-maps/ultra-miami-2026.webp',
  './artist-photos/afrojack.webp',
  './artist-photos/alan-walker.webp',
  './artist-photos/alesso.webp',
  './artist-photos/alok.webp',
  './artist-photos/amyl-and-the-sniffers.webp',
  './artist-photos/bleachers.webp',
  './artist-photos/boys-noize.webp',
  './artist-photos/brandon-flowers.webp',
  './artist-photos/cascada.webp',
  './artist-photos/charli-xcx.webp',
  './artist-photos/chuckie.webp',
  './artist-photos/da-tweekaz.webp',
  './artist-photos/danny-brown.webp',
  './artist-photos/deorro.webp',
  './artist-photos/dj-harvey.webp',
  './artist-photos/dj-snake.webp',
  './artist-photos/floating-points.webp',
  './artist-photos/flying-lotus.webp',
  './artist-photos/hardwell.webp',
  './artist-photos/honey-dijon.webp',
  './artist-photos/john-summit.webp',
  './artist-photos/kaskade.webp',
  './artist-photos/kelela.webp',
  './artist-photos/laidback-luke.webp',
  './artist-photos/lane-8.webp',
  './artist-photos/lil-kim.webp',
  './artist-photos/lorde.webp',
  './artist-photos/marco-carola.webp',
  './artist-photos/marshmello.webp',
  './artist-photos/men-i-trust.webp',
  './artist-photos/nina-kraviz.webp',
  './artist-photos/parcels.webp',
  './artist-photos/rebecca-black.webp',
  './artist-photos/seth-troxler.webp',
  './artist-photos/skrillex.webp',
  './artist-photos/slander.webp',
  './artist-photos/steve-aoki.webp',
  './artist-photos/the-chainsmokers.webp',
  './artist-photos/the-war-on-drugs.webp',
  './artist-photos/tiesto.webp',
  './artist-photos/tricky.webp',
  // Block prints (chrome.jsx FESTIVAL_PRINTS), made for Plursky: festival-prints/README.md. The rest are
  // kept as they are first shown, so a first visit does not download all of them.
  './festival-prints/decadence-arizona.webp',
  './festival-prints/decadence-colorado.webp',
  './festival-prints/lights-all-night.webp',
  './festival-art/acl-2026.webp',
  './festival-art/arc-2026.webp',
  './festival-art/awakenings-2027.webp',
  './festival-art/bass-coast-2027.webp',
  './festival-art/beyond-wonderland-gorge-2027.webp',
  './festival-art/beyond-wonderland-socal-2027.webp',
  './festival-art/boom-festival-2027.webp',
  './festival-art/coachella-2027.webp',
  './festival-art/countdown-nye-2026.webp',
  './festival-art/creamfields-2027.webp',
  './festival-art/crssd-fall-2026.webp',
  './festival-art/das-energi-2027.webp',
  './festival-art/decadence-arizona-2026.webp',
  './festival-art/decadence-colorado-2026.webp',
  './festival-art/defqon1-2027.webp',
  './festival-art/dreamstate-socal-2026.webp',
  './festival-art/dwp-2026.webp',
  './festival-art/edc-lv-2026.webp',
  './festival-art/edc-mexico-2027.webp',
  './festival-art/edc-orlando-2026.webp',
  './festival-art/edc-thailand-2026.webp',
  './festival-art/electric-forest-2027.webp',
  './festival-art/electric-love-2027.webp',
  './festival-art/escape-halloween-2026.webp',
  './festival-art/forbidden-kingdom-2027.webp',
  './festival-art/fvded-2027.webp',
  './festival-art/governors-ball-2026.webp',
  './festival-art/hard-summer-2026.webp',
  './festival-art/iii-points-2026.webp',
  './festival-art/jackpot-2026.webp',
  './festival-art/kappa-futurfestival-2027.webp',
  './festival-art/lights-all-night-2026.webp',
  './festival-art/jazz-fest-2027.webp',
  './festival-art/lollapalooza-2026.webp',
  './festival-art/lost-lands-2026.webp',
  './festival-art/movement-2027.webp',
  './festival-art/nocturnal-wonderland-2026.webp',
  './festival-art/outside-lands-2026.webp',
  './festival-art/parookaville-2027.webp',
  './festival-art/portola-2026.webp',
  './festival-art/primavera-sound-2027.webp',
  './festival-art/shambhala-2027.webp',
  './festival-art/summerfest-2026.webp',
  './festival-art/sunset-on-the-river-2027.webp',
  './festival-art/sziget-2027.webp',
  './festival-art/tomorrowland-2027.webp',
  './festival-art/tomorrowland-brasil-2027.webp',
  './festival-art/tomorrowland-thailand-2026.webp',
  './festival-art/ubbi-dubbi-2027.webp',
  './festival-art/ultra-europe-2027.webp',
  './festival-art/ultra-miami-2026.webp',
  './festival-art/ultra-miami-2027.webp',
  './festival-art/feq-2027.webp',
  './festival-art/mysteryland-2027.webp',
  './festival-art/untold-2027.webp',
  './festival-art/groove-cruise-2027.webp',
  './festival-art/ozora-2027.webp',
  './festival-art/lollapalooza-argentina-2027.webp',
  './festival-art/lollapalooza-brasil-2027.webp',
  './festival-art/lollapalooza-chile-2027.webp',
  './festival-art/ultra-south-africa-2027.webp',
  './festival-art/rolling-loud-florida-2027.webp',
  './festival-art/lollapalooza-berlin-2027.webp',
  './festival-art/let-it-roll-2027.webp',
  './festival-art/elements-2027.webp',
  './festival-art/ultra-japan-2027.webp',
  './festival-art/seismic-2027.webp',
  './festival-art/glastonbury-2027.webp',
  './festival-art/m3f-2027.webp',
  './festival-art/lightning-in-a-bottle-2027.webp',
  './festival-art/world-club-dome-2027.webp',
  './festival-art/bumbershoot-2027.webp',
  './festival-art/bottlerock-2027.webp',
  './festival-art/sonar-2027.webp',
  './festival-art/time-warp-2027.webp',
  './festival-art/edc-lv-2027.webp',
  './festival-art/day-zero-tulum-2027.webp',
  './festival-art/lollapalooza-india-2027.webp',
  './festival-art/suenos-2027.webp',
  './festival-art/bass-canyon-2027.webp',
  './festival-art/medusa-2027.webp',
  './festival-art/project-glow-2027.webp',
  './festival-art/beyond-wonderland-midwest-2027.webp',
  './festival-art/lost-in-dreams-2027.webp',
  './festival-art/wasteland-2027.webp',
  './festival-art/veld-2027.webp',
  './festival-art/ilesoniq-2027.webp',
  './festival-art/wobbleland-2027.webp',
  './festival-art/tomorrowland-winter-2027.webp',
  './festival-art/tiles/acl-2026.webp',
  './festival-art/tiles/jackpot-2026.webp',
  './festival-art/tiles/edc-thailand-2027.webp',
  './festival-art/tiles/crssd-spring-2027.webp',
  './festival-art/tiles/rolling-loud-florida-2027.webp',
  './festival-art/tiles/lollapalooza-berlin-2027.webp',
  './festival-art/tiles/let-it-roll-2027.webp',
  './festival-art/tiles/elements-2027.webp',
  './festival-art/tiles/ultra-japan-2027.webp',
  './festival-art/tiles/seismic-2027.webp',
  './festival-art/tiles/glastonbury-2027.webp',
  './festival-art/tiles/m3f-2027.webp',
  './festival-art/tiles/arc-2026.webp',
  './festival-art/tiles/awakenings-2027.webp',
  './festival-art/tiles/bass-coast-2027.webp',
  './festival-art/tiles/beyond-wonderland-gorge-2027.webp',
  './festival-art/tiles/beyond-wonderland-socal-2027.webp',
  './festival-art/tiles/boom-festival-2027.webp',
  './festival-art/tiles/coachella-2027.webp',
  './festival-art/tiles/countdown-nye-2026.webp',
  './festival-art/tiles/creamfields-2027.webp',
  './festival-art/tiles/crssd-fall-2026.webp',
  './festival-art/tiles/das-energi-2027.webp',
  './festival-art/tiles/decadence-arizona-2026.webp',
  './festival-art/tiles/decadence-colorado-2026.webp',
  './festival-art/tiles/defqon1-2027.webp',
  './festival-art/tiles/dreamstate-socal-2026.webp',
  './festival-art/tiles/dwp-2026.webp',
  './festival-art/tiles/edc-lv-2026.webp',
  './festival-art/tiles/edc-mexico-2027.webp',
  './festival-art/tiles/edc-orlando-2026.webp',
  './festival-art/tiles/edc-orlando-2027.webp',
  './festival-art/tiles/edc-thailand-2026.webp',
  './festival-art/tiles/electric-forest-2027.webp',
  './festival-art/tiles/electric-love-2027.webp',
  './festival-art/tiles/escape-halloween-2026.webp',
  './festival-art/tiles/forbidden-kingdom-2027.webp',
  './festival-art/tiles/fvded-2027.webp',
  './festival-art/tiles/governors-ball-2026.webp',
  './festival-art/tiles/hard-summer-2026.webp',
  './festival-art/tiles/iii-points-2026.webp',
  './festival-art/tiles/kappa-futurfestival-2027.webp',
  './festival-art/tiles/lights-all-night-2026.webp',
  './festival-art/tiles/jazz-fest-2027.webp',
  './festival-art/tiles/lollapalooza-2026.webp',
  './festival-art/tiles/lost-lands-2026.webp',
  './festival-art/tiles/movement-2027.webp',
  './festival-art/tiles/nocturnal-wonderland-2026.webp',
  './festival-art/tiles/outside-lands-2026.webp',
  './festival-art/tiles/parookaville-2027.webp',
  './festival-art/tiles/portola-2026.webp',
  './festival-art/tiles/primavera-sound-2027.webp',
  './festival-art/tiles/shambhala-2027.webp',
  './festival-art/tiles/summerfest-2026.webp',
  './festival-art/tiles/sunset-on-the-river-2027.webp',
  './festival-art/tiles/sziget-2027.webp',
  './festival-art/tiles/tomorrowland-2027.webp',
  './festival-art/tiles/tomorrowland-brasil-2027.webp',
  './festival-art/tiles/tomorrowland-thailand-2026.webp',
  './festival-art/tiles/ubbi-dubbi-2027.webp',
  './festival-art/tiles/ultra-europe-2027.webp',
  './festival-art/tiles/ultra-miami-2026.webp',
  './festival-art/tiles/ultra-miami-2027.webp',
  './festival-art/tiles/outside-lands-2027.webp',
  './festival-art/tiles/feq-2027.webp',
  './festival-art/tiles/mysteryland-2027.webp',
  './festival-art/tiles/untold-2027.webp',
  './festival-art/tiles/groove-cruise-2027.webp',
  './festival-art/tiles/ozora-2027.webp',
  './festival-art/tiles/lollapalooza-argentina-2027.webp',
  './festival-art/tiles/lollapalooza-brasil-2027.webp',
  './festival-art/tiles/lollapalooza-chile-2027.webp',
  './festival-art/tiles/ultra-south-africa-2027.webp',
  './festival-art/tiles/lightning-in-a-bottle-2027.webp',
  './festival-art/tiles/world-club-dome-2027.webp',
  './festival-art/tiles/bumbershoot-2027.webp',
  './festival-art/tiles/bottlerock-2027.webp',
  './festival-art/tiles/sonar-2027.webp',
  './festival-art/tiles/time-warp-2027.webp',
  './festival-art/tiles/edc-lv-2027.webp',
  './festival-art/tiles/day-zero-tulum-2027.webp',
  './festival-art/tiles/lollapalooza-india-2027.webp',
  './festival-art/tiles/suenos-2027.webp',
  './festival-art/tiles/bass-canyon-2027.webp',
  './festival-art/tiles/medusa-2027.webp',
  './festival-art/tiles/project-glow-2027.webp',
  './festival-art/tiles/beyond-wonderland-midwest-2027.webp',
  './festival-art/tiles/lost-in-dreams-2027.webp',
  './festival-art/tiles/wasteland-2027.webp',
  './festival-art/tiles/veld-2027.webp',
  './festival-art/tiles/ilesoniq-2027.webp',
  './festival-art/tiles/wobbleland-2027.webp',
  './festival-art/tiles/tomorrowland-winter-2027.webp',
  `./analytics.js?v=${APP_VER}`,
  `./build/ios-frame.js?v=${APP_VER}`,
  `./build/data.js?v=${APP_VER}`,
  `./build/supabase.js?v=${APP_VER}`,
  `./build/machine.js?v=${APP_VER}`,
  `./build/native-location.js?v=${APP_VER}`,
  `./build/chrome.js?v=${APP_VER}`,
  `./build/home.js?v=${APP_VER}`,
  `./build/map.js?v=${APP_VER}`,
  `./build/survey.js?v=${APP_VER}`,
  `./build/lineup.js?v=${APP_VER}`,
  `./build/artist.js?v=${APP_VER}`,
  `./build/photo-tag.js?v=${APP_VER}`,
  `./build/spotify-api.js?v=${APP_VER}`,
  `./build/taste-mix.js?v=${APP_VER}`,
  `./build/recap-engine.js?v=${APP_VER}`,
  `./build/historical.js?v=${APP_VER}`,
  `./build/artists.js?v=${APP_VER}`,
  `./build/landing.js?v=${APP_VER}`,
  `./build/home-hub.js?v=${APP_VER}`,
  `./build/poster.js?v=${APP_VER}`,
  `./build/spotify.js?v=${APP_VER}`,
  `./build/app.js?v=${APP_VER}`,
];

// Third-party CDN scripts â€” pinned exact versions, content is immutable.
// Precached so the app boots with zero connectivity at the EDC venue.
// Each is caught individually so a CDN hiccup doesn't abort SW install.
const CDN = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js',
  'https://unpkg.com/react@18.3.1/umd/react.production.min.js',
  'https://unpkg.com/react-dom@18.3.1/umd/react-dom.production.min.js',
  // The real map's library (map.jsx PACK_LIB, same pinned URLs). It used to
  // load on first Map open only, which failed on festival 5G and left
  // III Points with no map surface (M1, Oct 16). test-maplibre-field-load.mjs
  // fails if PACK_LIB names a URL that is not in this list.
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js',
  'https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.css',
  'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Geist:wght@300;400;500;600;700&family=Geist+Mono:wght@400;500&display=swap',
];

const CDN_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

// Map basemap providers used by the Real Map (BETA). Vector tiles + style
// JSON + glyphs + sprites from OpenFreeMap; raster satellite imagery from
// Esri. Cached opportunistically: pan around the LVMS area while online
// and the tiles you visit get stored, then work offline at the festival.
const TILE_HOSTS = ['tiles.openfreemap.org', 'server.arcgisonline.com'];

// Never intercept live API calls â€” let them fail naturally when offline.
// An offline-pack download (map.jsx, marked plursky-pack=1) passes through
// too: the pack keeps its own copy in IndexedDB, and letting this worker also
// file its tiles in TILE_CACHE and MapLibre in the app cache would change the
// active festival's cache for another festival's download.
function isPassThrough(url) {
  return url.includes('plursky-pack=1')         ||
         url.includes('accounts.spotify.com') ||
         url.includes('api.spotify.com')       ||
         // Spotify photos and their addresses live 24 h at most; a copy here has no expiry.
         /^https:\/\/(open\.spotify\.com\/oembed|i\.scdn\.co\/|[a-z0-9-]+\.spotifycdn\.com\/)/.test(url) ||
         url.includes('api.music.apple.com')   ||
         url.includes('anthropic.com')          ||
         url.includes('/v1/messages')           ||
         url.includes('.supabase.co')          ||
         url.includes('i.posthog.com');
}

function isCDN(url) {
  return CDN_HOSTS.some(h => url.includes(h));
}

function isTile(url) {
  return TILE_HOSTS.some(h => url.includes(h));
}

// What the app cannot open without: pages, compiled scripts, festival data and
// fonts. Pictures are the other 60% of the bytes and the app reads without them.
const PICTURE = /\.(webp|jpe?g|png|svg)$/;
// How long an install waits for pictures. On a crawl the app itself is worth
// having now; a picture that did not make it is saved the first time it is seen.
const PICTURES_WAIT_MS = 120000;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const older = (await caches.keys()).filter(k => k.startsWith('plursky-') && k !== CACHE && k !== TILE_CACHE);
    const c = await caches.open(CACHE);
    // Every deploy is a new CACHE, and activating it deletes the last one. So a
    // worker that could not fetch the whole app must not replace one that has
    // it: that left a phone at the venue with nothing saved. Failing the install
    // keeps the old worker and its copy, and the browser tries again on the next
    // open. With no older copy there is nothing to protect, so it carries on and
    // saves files as they are used.
    try {
      await c.addAll(LOCAL.filter(u => !PICTURE.test(u)).map(u => new Request(u, { cache: 'no-store' })));
    } catch (err) {
      console.warn('[sw] local precache fail', err);
      if (older.length) { await caches.delete(CACHE); throw err; }
    }
    // Artist and festival pictures and pinned CDN files carry over from the last
    // version instead of being downloaded again on every deploy; one changed in
    // place refreshes the next time it is shown (ownOrigin asks the network
    // first). Maps are downloaded: a redrawn map must match its new pins. The
    // last version's copy stands in when that fails.
    const carry = async url => {
      for (const k of older) {
        const had = await (await caches.open(k)).match(url);
        if (had) { await c.put(url, had); return true; }
      }
      return false;
    };
    const save = async (url, init) => {
      const settled = /^(https:|\.\/(artist-photos|festival-art)\/)/.test(url);
      try {
        if (settled && await carry(url)) return;
        await c.add(new Request(url, init));
      } catch (err) {
        console.warn('[sw] precache miss', url, err);
        if (!settled) await carry(url).catch(() => {});
      }
    };
    await Promise.all(CDN.map(u => save(u, { mode: 'cors', credentials: 'omit' })));
    const pictures = Promise.all(LOCAL.filter(u => PICTURE.test(u)).map(u => save(u, { cache: 'no-store' })));
    await Promise.race([pictures, new Promise(r => setTimeout(r, PICTURES_WAIT_MS))]);
  })());
});

self.addEventListener('activate', e => {
  // Keep both the current app cache and the tile cache. Drop only old
  // plursky-* caches from previous versions. Tile cache survives bumps so
  // users don't re-download the LVMS area on every deploy.
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(k => k !== CACHE && k !== TILE_CACHE && k.startsWith('plursky-'))
            .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (isPassThrough(req.url)) return;
  // Film and audio: the browser asks for it in byte ranges, which a cached whole file
  // cannot answer. It goes straight to the network; offline, the still shows.
  if (/\.(mp4|mp3)(\?|$)/.test(req.url)) return;

  // Map tiles + style + glyphs + sprites: cache-first into the dedicated
  // tile cache. Tiles for a given (z, x, y) are immutable so we never need
  // to revalidate; first visit while online stores it forever (or until
  // browser evicts the cache under storage pressure).
  if (isTile(req.url)) {
    e.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req, { mode: 'cors', credentials: 'omit' }).then(resp => keep(e, TILE_CACHE, req, resp));
      })
    );
    return;
  }

  // CDN + fonts: cache-first (immutable pinned versions; woff2 cached on first use)
  if (isCDN(req.url)) {
    e.respondWith(
      caches.match(req).then(cached => {
        if (cached) return cached;
        return fetch(req, { mode: 'cors', credentials: 'omit' }).then(resp => keep(e, CACHE, req, resp));
      })
    );
    return;
  }

  e.respondWith(ownOrigin(e, req));
});

// Own-origin: network-first so deploys propagate, with a deadline once a saved
// copy exists. cache:'no-store' bypasses the browser HTTP cache so GH-Pages
// max-age=600 can't pin users to a stale index.html between SW updates.
//
// The deadline is the slow-signal fix. A festival connection rarely FAILS; it
// crawls, and the old path only fell back to the cache on a failure, so a
// reopened lineup waited ~90 s on emulated slow 3G with every byte already
// cached (#458 matrix). Now, when a saved copy exists and the network has not
// delivered the WHOLE response within OWN_DEADLINE_MS, the saved copy answers
// and the download carries on in the background to refresh the cache for the
// next open. The whole body is awaited, not just the headers: on a slow link
// headers arrive in about a second and the body is what crawls.
//
// 3 s: the largest own-origin file (build/spotify.js, ~560 KB) arrives in
// well under a second on ordinary 4G/Wi-Fi, so a healthy connection still
// gets the fresh copy and deploys still propagate; on slow 3G (~50 KB/s) that
// one file alone needs 10 s+. Versions stay coherent: every script URL carries
// ?v=, so a stale index.html asks for its own (cached) versions, and a fresh
// index.html asks for URLs that are not cached yet, which take the
// no-deadline path below.
const OWN_DEADLINE_MS = 3000;

// Save a copy and hand the response on. The copy is taken now: once the page
// starts reading the response it can no longer be copied.
function keep(e, name, req, resp) {
  if (resp && resp.status === 200) {
    const copy = resp.clone();
    e.waitUntil(caches.open(name).then(c => c.put(req, copy)).catch(() => {}));
  }
  return resp;
}

async function ownOrigin(e, req) {
  // A file asked for by this version never changes: the saved copy is the file.
  if (new URL(req.url).searchParams.get('v') === APP_VER) {
    const same = await caches.match(req);
    if (same) return same;
  }
  let saved = null;
  const net = fetch(req, { cache: 'no-store' }).then(async resp => {
    if (!resp || resp.status !== 200) return resp;
    // Read the body here so "arrived" means all of it. A rebuilt Response
    // also drops the redirected flag a navigation must not answer with.
    const body = await resp.arrayBuffer();
    const init = { status: resp.status, statusText: resp.statusText, headers: resp.headers };
    saved = caches.open(CACHE).then(c => c.put(req, new Response(body, init)));
    return new Response(body, init);
  });
  // The background refresh must outlive the response we hand back.
  e.waitUntil(net.then(() => saved).catch(() => {}));

  const cached = await caches.match(req);
  if (!cached) {
    // Nothing saved for this URL (first visit, or a new deploy's files): wait
    // for the network as before; offline falls back to the app shell.
    try { return await net; }
    catch {
      // The signal died between a new index.html and its scripts: the last
      // version of the same file, never the page's HTML in place of a script.
      const last = await caches.match(req, { ignoreSearch: true });
      if (last) return last;
      if (req.mode !== 'navigate' && /\.(js|css|json)$/.test(new URL(req.url).pathname)) return Response.error();
      return (await caches.match('./index.html')) || Response.error();
    }
  }
  let timer;
  const deadline = new Promise(r => { timer = setTimeout(() => r(null), OWN_DEADLINE_MS); });
  try {
    const first = await Promise.race([net, deadline]);
    return first || cached;
  } catch {
    return cached;
  } finally {
    clearTimeout(timer);
  }
}

// â”€â”€ Push (server-driven) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch {
    try { data = { title: 'Plursky', body: e.data ? e.data.text() : '' }; } catch {}
  }
  e.waitUntil(self.registration.showNotification(data.title || 'Plursky', {
    body:    data.body  || '',
    icon:    data.icon  || '/og.svg',
    badge:   data.badge || '/og.svg',
    tag:     data.tag   || 'plursky',
    data:    { url: data.url || '/' },
    vibrate: [80, 40, 80],
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const target = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(list => {
      const existing = list.find(c => c.url.includes(self.location.origin));
      if (existing) { existing.focus(); return existing.navigate?.(target); }
      return self.clients.openWindow(target);
    })
  );
});

self.addEventListener('sync', e => {
  if (e.tag === 'flush-location-queue') e.waitUntil(Promise.resolve());
});
