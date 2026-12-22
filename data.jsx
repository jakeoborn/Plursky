// Las Vegas 2026 — real lineup by stage (public lineup info, Plursky is an independent companion app)

// ─────────────────────────────────────────────────────────────
// FESTIVAL_CONFIG — Type Definitions
// ─────────────────────────────────────────────────────────────
/** @typedef {{ y: number, m: number, d: number, name: string, short: string, midnightUtc: number }} DayDate */
/** @typedef {{ rise: string, set: string }} SunTime */
/** @typedef {{ lat: number, lng: number, onSiteRadiusMi: number }} FestivalGps */
/** @typedef {{ lat: number, lng: number, label: string, note: string }} RideshareGps */
/** @typedef {{ north: number, south: number, west: number, east: number }} GeoBounds */
/** @typedef {{ lat: number, lng: number }} GeoPoint */
/** @typedef {{ name: string, address: string, trackLengthMi: number, trackShape: string, bankingTurnsDeg: number, bankingStraightsDeg: number, ovalBounds: GeoBounds, ovalCenter: GeoPoint, festivalBounds: GeoBounds }} Venue */
/**
 * `src` is the anchor's PROVENANCE and it is required — see the provenance
 * gate in scripts/verify.mjs for why. Values, strongest first:
 *   "osm"     — real-world geometry (OpenStreetMap). Independent evidence.
 *   "crowd"   — measured from user GPS pings (see crowdAnchors). Evidence.
 *   "poster"  — read off official festival map art. Constrains the affine,
 *               but art is not a survey, so it is not treated as evidence.
 *   "prov"    — provisional placeholder. Not evidence.
 *   "derived" — back-computed from the affine or the x/y grid. NOT EVIDENCE,
 *               and never permitted in the calibration basis: an anchor
 *               computed from the affine cannot disagree with it, so checking
 *               it proves nothing. This is not hypothetical — Tito's carried
 *               an anchor that was exactly mapToGps(80,31), and the gate
 *               reported "worst 0.06" over a 132 m error for months.
 * @typedef {{ stageId: string, lat: number, lng: number,
 *             src: "osm"|"crowd"|"poster"|"prov"|"derived" }} GpsAnchor
 */
/**
 * @typedef {Object} FestivalConfig
 * @property {string} id - Unique festival identifier (e.g. "edc-lv-2026")
 * @property {string} name - Full display name
 * @property {string} shortName - Compact name for tight spaces
 * @property {string} brand - Festival brand (EDC, ACL, etc.)
 * @property {string} tagline - One-liner descriptor
 * @property {string} location - Full venue + region
 * @property {string} locationShort - Venue name only
 * @property {string} dates - Human-readable date range
 * @property {number} year - Festival year
 * @property {number} startMs - UTC ms timestamp for gates open
 * @property {number} endMs - UTC ms timestamp for festival close
 * @property {number} [lineupAnnouncedMs] - UTC ms for the day this festival's
 *   lineup dropped. Optional, and only ever a SOURCED date — the home
 *   Festival Clock fills its sky from here to gates, and falls back to a
 *   generic window when it is absent rather than assuming one.
 * @property {string} tz - IANA timezone identifier
 * @property {string} tzAbbr - Timezone abbreviation (PDT, CDT, etc.)
 * @property {number} utcOffsetHours - UTC offset in hours
 * @property {Object<number, DayDate>} dayDates - Day number → date metadata
 * @property {Object<number, SunTime>} sunTimes - Day number → sunrise/sunset
 * @property {string} lastShuttleHHMM - Last shuttle clock time (HH:MM)
 * @property {FestivalGps} gps - Festival centroid + radius
 * @property {RideshareGps} rideshareGps - Rideshare pickup zone
 * @property {Venue} venue - Venue physical details
 * @property {GpsAnchor[]} gpsAnchors - Stage GPS calibration points
 * @property {string} weatherEndpoint - Weather API URL
 * @property {string} mainStageId - Default/main stage identifier
 * @property {string} mapImage - Map asset filename
 * @property {string} mapStyle - Map rendering style
 */

// ─────────────────────────────────────────────────────────────
// FESTIVAL_CONFIG
// ─────────────────────────────────────────────────────────────
// Single source of truth for everything festival-specific. Drop
// in another festival's config (Coachella, Tomorrowland, Burning
// Man, etc.) and the entire app re-skins for it. Phase 1 of the
// multi-festival rollout — Phase 2 will introduce a FESTIVALS
// registry + a switcher UI.
/** @type {FestivalConfig} */
const FESTIVAL_CONFIG = {
  // ── Identity ──
  id:           "edc-lv-2026",
  // Where the set times came from (the ARTISTS header): the festivaldust.com
  // lineup release, May 2026. A third-party aggregator, and the day was never
  // recorded, so month precision and official: false. Feeds /f/<id>/schedule.json.
  scheduleSource: { url: "https://festivaldust.com/", observedAt: "2026-05", official: false },
  name:         "EDC Las Vegas 2026",
  shortName:    "EDC LV 2026",
  brand:        "EDC",
  tagline:      "Three nights under the electric sky",
  location:     "Las Vegas Motor Speedway · Las Vegas, NV",
  locationShort:"Las Vegas Motor Speedway",
  dates:        "May 15–17, 2026",
  year:         2026,
  // The Basics sheet's guide: gates, lingo, the desert, shuttles and a first
  // night, from the official EDC Festival Guide and DanceSafe. Festival data,
  // not renderer copy: home.jsx printed this for EVERY festival until round 8
  // (ACL's Basics read "Survive the desert" and "18+ event"). A festival with
  // no `guide` gets the neutral one in home.jsx, built from its own config.
  guide: [
    {
      id: "gates",
      icon: "🚪",
      title: "Gates & entry",
      items: [
        "Gates open 4 PM Friday\u2013Sunday. Music runs 7\u00a0PM\u00a0\u2013\u00a05:30\u00a0AM.",
        "Bring a valid government-issued photo ID. 18+ event.",
        "Wristband activates online before you arrive — don't show up with it unpaired.",
        "One re-entry per day, only between 4 PM and midnight.",
        "Clear bag, max 12\" × 6\" × 12\". Hydration packs OK if empty.",
      ],
    },
    {
      id: "lingo",
      icon: "🗣️",
      title: "Words you'll hear",
      items: [
        "PLUR — Peace, Love, Unity, Respect. The unspoken code.",
        "Kandi — beaded bracelets. Trade them with strangers.",
        "Totem — tall flag/sign so your group can find you in the crowd.",
        "Sunrise set — the legendary final set as the sun comes up at Kinetic Field.",
        "Headliner — top-billed act, usually 11 PM – 5 AM at the biggest stages.",
        "B2B — back-to-back DJ set; two artists trading on the decks.",
      ],
    },
    {
      id: "survive",
      icon: "💧",
      title: "Survive the desert",
      items: [
        "Drink water before you're thirsty. Free refill stations all over the map (tap the 💧 chip).",
        "Days are warm (~70°F), nights are cold (~50°F). Bring a light jacket.",
        "Earplugs. Your future self will thank you.",
        "Eat real food before headliners. The food halls in Daisy Lane stay open all night.",
        "If you or a friend feels off, the Ground Control & GroundedSpace tents are no-questions-asked safe spaces.",
      ],
    },
    {
      id: "travel",
      icon: "🚌",
      title: "Getting there & back",
      items: [
        "Shuttles run from Strip hotels all night. Last departure ~5:30 AM.",
        "Driving: lots fill 6–8 PM, exiting at 5 AM is a 90-min crawl.",
        "Rideshare: Uber/Lyft pickup is the South Lot — tap the 🚗 button on the map for one-tap deep links.",
        "Phone signal at the venue is unreliable. Set a meeting point with your group BEFORE entering.",
      ],
    },
    {
      id: "day1",
      icon: "🌅",
      title: "Recommended Day 1",
      items: [
        "Arrive by 7 PM. Walk the perimeter once to find your bearings — it's huge.",
        "Hit Kinetic Field for the opening; the stage drop at sundown is the moment.",
        "Anchor for one full headliner set, then wander. Don't try to chase 12 sets.",
        "Eat at midnight. Sleep is for after the sunrise set.",
        "End at Cosmic Meadow, Stereo Bloom, or stay at Kinetic for the sunrise.",
      ],
    },
  ],
  // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
  print: { accent: "#ED3895", source: { url: "https://lasvegas.edc.com/wp-content/assets/css/edc-las-vegas.min.css?ver=2.2.41", observedAt: "2026-10-09", seenAs: "Site stylesheet: `a { color:#ed3895 }`, `button { background-color:#ed3895 }`, `.button--outline` border/text; hover darkens to #db187c (10 uses, the most of any non-grey colour).", confidence: "high" }, note: "No <meta theme-color> (the only custom property is WordPress's admin default #007cba), so the first-party sheet's link + primary-button colour is the accent." },
  officialEvent: {
    // Historical record frozen: the official site has rolled to the separate 2027 cycle.
    website: "https://lasvegas.edc.com/", observedAt: "2026-09-10",
    frozenAgainstRollover: true,
  },

  // ── Timing (all instants in UTC ms) ──
  startMs: Date.UTC(2026, 4, 16, 0, 0, 0),  // May 15 17:00 PDT (gates open day 1)
  endMs:   Date.UTC(2026, 4, 18, 12, 0, 0), // May 18 05:00 PDT (sunday close)
  tz:      "America/Los_Angeles",
  tzAbbr:  "PDT",
  utcOffsetHours: -7,

  // Festival day n → calendar date + UTC midnight anchor (used to
  // convert HH:MM clock-times to absolute Date instances)
  dayDates: {
    1: { y: 2026, m: 4, d: 15, name: "Friday",   short: "FRI",
         midnightUtc: Date.UTC(2026, 4, 15, 7, 0, 0) },
    2: { y: 2026, m: 4, d: 16, name: "Saturday", short: "SAT",
         midnightUtc: Date.UTC(2026, 4, 16, 7, 0, 0) },
    3: { y: 2026, m: 4, d: 17, name: "Sunday",   short: "SUN",
         midnightUtc: Date.UTC(2026, 4, 17, 7, 0, 0) },
  },

  // Sunrise / sunset per festival day (clock time in tz)
  sunTimes: {
    1: { rise: "05:36", set: "19:34" },
    2: { rise: "05:35", set: "19:35" },
    3: { rise: "05:34", set: "19:36" },
  },

  // Last-shuttle cutoff per night (clock time in tz)
  lastShuttleHHMM: "05:45",

  // ── Geography ──
  // FESTIVAL_CONFIG.gps is the EDC build centroid (~270m north of the
  // tri-oval geometric center because EDC extends into the LVMS dirt
  // area north of the north turn). 0.5mi radius covers the full
  // festival footprint including South Lot rideshare.
  gps: { lat: 36.27370, lng: -115.0125, onSiteRadiusMi: 0.5 },

  // Rideshare pickup zone (universal-link target for Uber/Lyft)
  rideshareGps: {
    lat: 36.258,
    lng: -115.011,
    label: "South Lot · Rideshare Pickup",
    note:  "Drivers can't enter the venue. Walk south through the rideshare gate.",
  },

  // ── LVMS canonical geometry ──
  // Las Vegas Motor Speedway: 1.500 mi (2.414 km) tri-oval, long axis
  // ~N-S, frontstretch (start/finish) on the south side, 20° banking
  // in turns / 9° on straights. Facility GPS center per Wikipedia /
  // public records: 36.2713 N, -115.0111 W. EDC's festival footprint
  // includes the infield + the dirt area north of the north turn.
  venue: {
    name: "Las Vegas Motor Speedway",
    address: "7000 N Las Vegas Blvd, Las Vegas, NV 89115",
    trackLengthMi: 1.5,
    trackShape: "tri-oval",
    bankingTurnsDeg: 20,
    bankingStraightsDeg: 9,
    // Tri-oval bounding box (paved track only)
    ovalBounds:    { north: 36.27520, south: 36.26790, west: -115.01700, east: -115.00540 },
    ovalCenter:    { lat: 36.27155,   lng: -115.01120 },
    // Full EDC build footprint (oval + dirt extension + south lots)
    festivalBounds:{ north: 36.27780, south: 36.26720, west: -115.01740, east: -115.00500 },

    // MEASURED footprint: the speedway oval itself, as [lat, lng] taken from
    // OpenStreetMap ways 27545411 + 1548033195 + 1548033196 (all named "Las
    // Vegas Motor Speedway"), joined into a closed ring and decimated to 14
    // points. Sanity check on the source: the joined ring measures 2,480 m =
    // 1.541 mi against the nominal 1.5-mile superspeedway.
    // Accessed 2026-08-28 via the Overpass API.
    //
    // This is REAL geometry, unlike the eyeballed boxes above, so scripts/
    // verify.mjs uses it to assert that every gpsAnchor actually falls inside
    // the venue. Three of EDC's nine currently do not — see the anchor gate.
    footprint: [
      [36.26972, -115.00983], [36.27166, -115.00693], [36.27282, -115.00580],
      [36.27430, -115.00576], [36.27543, -115.00693], [36.27567, -115.00873],
      [36.27535, -115.01057], [36.27469, -115.01232], [36.27360, -115.01363],
      [36.27164, -115.01474], [36.27014, -115.01479], [36.26900, -115.01363],
      [36.26874, -115.01182], [36.26951, -115.01015],
    ],
  },

  // ⚠ PROVISIONAL anchors — pending official 2026 EDC site map
  // (Insomniac typically releases ~2 weeks before the festival).
  // Update these once the 2026 map drops; the affine transform in
  // map.jsx auto-retunes the whole GPS→SVG projection.
  //
  // Three anchors (kinetic / cosmic / basspod) were measured during
  // pre-festival site reconnaissance and define the SVG↔GPS affine
  // transform. The other six (quantum / bionic / stereo / neon / waste
  // / circuit) are DERIVED from that transform using their SVG layout
  // coordinates — they snap cleanly to the same projection so adding
  // them doesn't shift any existing math, but it gives the off-stage
  // detector (_matchArtistForPhoto in photo-tag.jsx) a tight reference
  // point near every stage instead of only three. Threshold drops
  // 150m → 80m as a result.
  //
  // Verify by overlaying these on Google Maps satellite view of the
  // Las Vegas Motor Speedway infield — each anchor should land at
  // its stage's apparent center on a previous EDC's footprint
  // (Insomniac re-uses similar layouts year-over-year).
  gpsAnchors: [
    // Calibrated (do not move without re-deriving the others)
    { stageId: "kinetic", lat: 36.27512, lng: -115.01180, src: "poster" },
    { stageId: "cosmic",  lat: 36.27370, lng: -115.01480, src: "poster" },
    { stageId: "basspod", lat: 36.27075, lng: -115.01230, src: "poster" },
    // Derived from the SVG layout via the kinetic/cosmic/basspod affine.
    // RE-DERIVED 2026-08-27: these were labelled "derived" but did not
    // actually satisfy the affine. Feeding each stored anchor back through
    // gpsToMap() should return that stage's own x/y; `neon` came back 6.85
    // grid units out (~85 m on this footprint) — a typo'd longitude, not
    // rounding. It matters beyond the map: photo-tag.jsx attributes photos
    // to a stage by comparing EXIF GPS against these anchors, so a stage
    // sitting 85 m from where the app thinks it is mis-tags the photos
    // taken at it. The rest moved <1 unit (4-decimal rounding, now 5).
    { stageId: "quantum", lat: 36.27433, lng: -115.01026, src: "poster" },
    { stageId: "bionic",  lat: 36.27544, lng: -115.01386, src: "poster" },
    { stageId: "stereo",  lat: 36.27404, lng: -115.01285, src: "poster" },
    { stageId: "neon",    lat: 36.27218, lng: -115.01010, src: "poster" },
    { stageId: "waste",   lat: 36.27179, lng: -115.01366, src: "poster" },
    { stageId: "circuit", lat: 36.27088, lng: -115.01068, src: "poster" },
  ],

  // ── Crowd anchors (MEASURED — the tagger reads these, the map does not) ──
  // gpsAnchors above are POSTER-derived: they answer "where did the artist
  // draw this stage", and three of the nine fall outside the real speedway.
  // These answer a different question — "where does a person STAND to watch
  // this stage" — and they come from replaying real camera-roll GPS against
  // the lineup. The tagger, live stage detection and presence all compare a
  // USER'S position, taken from inside a crowd, so a crowd centroid is the
  // correct target for them, not a compromise.
  //
  // ⛔ THIS IS A SEPARATE FIELD ON PURPOSE. Do NOT "simplify" by writing these
  // into gpsAnchors. MAP_AFFINE (map.jsx) is solved from the FIRST THREE
  // gpsAnchors and kinetic is a0 — measured, moving kinetic here slides the
  // blue dot 13-46 units on a 100-unit grid and drags ~25 mapToGps call sites
  // with it (friends, meetups, landmarks, navigation, the whole RealMap stage
  // layer). Art registration and crowd position are not the same measurement.
  //
  // SHIPPING RULE for any future derivation — all three must hold:
  //   (a) n >= 3        (b) spreadM < 100
  //   (c) exactly ONE saved/attended set live in the window
  // (c) is what keeps blends out: an n=4 cluster at 36.27188,-115.00856 sits
  // between neon and quantum because both were watched from nearly the same
  // spot, so it anchors NEITHER. cosmic is n=1 and also excluded.
  //
  // ⚠️ (a) and (b) are CHECKED by the gate in scripts/verify.mjs. (c) CANNOT
  // BE — it depends on the replay's schedule window, not on anything in this
  // file, and the rejected blend would sail through a pure n/spread test
  // (n=4, tight spread). So (c) is carried as an EXPLICIT ATTESTATION:
  // `soleSetInWindow: true`. The gate cannot verify the claim, but it refuses
  // any anchor that does not make it — which turns a silent omission into a
  // deliberate signature, and stops a future batch script from dumping
  // centroids straight in. The gate also requires each anchor to fall inside
  // venue.footprint.
  crowdAnchors: [
    // 438 m ESE of the poster pin. n=11 over TWO nights and the centroid moved
    // 5.7 m when the second night was added — an independent night agreeing to
    // within six metres is what makes this a measurement and not an anecdote.
    { stageId: "kinetic", lat: 36.27395, lng: -115.00714, n: 11, nights: 2,
      spreadM: 85, soleSetInWindow: true, measuredAt: "2026-08-29",
      source: "jake-edc2026-batch1+2" },
    // Agrees with its poster pin to 100 m, so this one changes little — kept
    // for uniformity and because it is the only pin independently validated.
    { stageId: "circuit", lat: 36.27003, lng: -115.01105, n: 6, nights: 1,
      spreadM: 20, soleSetInWindow: true, measuredAt: "2026-08-29",
      source: "jake-edc2026-batch2" },
  ],

  // ── Set clocks ──
  // When each set's RECORDING actually began, measured, so a tracklist cue
  // (a position in that recording) lands on the right photo: SYNCED, not
  // LIKELY (spotify.jsx _matchSongAtTime). Keyed by artist id, and bound to
  // the tracklist page whose cues were timed against that recording.
  // Measured offline (~/Plursky-private/set-clock) by aligning crowd clips to
  // the official upload: a Shazam prior narrows each clip to +/-90 s, then
  // onset + spectral-shape correlation places it. Shipping rule: >= 3 clips
  // from different parts of the set agreeing within 1.5 s, AND Shazam's own
  // song for each clip falls under the matching cue on this clock.
  // recordingMs is the upload's length: no cue is SYNCED after it ends.
  setClocks: {
    // Charlotte de Witte, kineticFIELD night 1. Four clips (04:39 to 05:25)
    // agree on 04:13:51.3 PDT to 0.76 s; Shazam heard Hi-Gate, Overdrive and
    // GALLO, each inside its 1001tracklists cue window on this clock (3/3).
    // Crowd-to-PA sound delay is NOT corrected (no surveyed PA position):
    // every vote runs late by the same ~0.3-0.5 s, far below a song's length.
    k9: { wallZeroMs: 1778930031265, spreadMs: 760, n: 4, recordingMs: 4431000,
          recording: "https://www.youtube.com/watch?v=is834eCbUD4",
          tracklistUrl: "https://www.1001tracklists.com/tracklist/1bjg9vut/charlotte-de-witte-kineticfield-edc-las-vegas-united-states-2026-05-15.html",
          measuredAt: "2026-12-18", source: "jake-edc2026-clips" },
    // The Chainsmokers, kineticFIELD night 1. Four clips (01:20 to 01:24)
    // agree on 00:31:59.8 PDT to 0.88 s, each decisive on its own (z 25-75,
    // onset and spectral shape agree). Two of them carry a Shazam song, inside
    // its 1001tracklists cue window on this clock: b2b at 48:22 (47:54-49:19)
    // and Choosin' Texas at 51:40 (51:13-53:20). A separate 00:47:55 clip heard
    // Roses, at 15:55 (12:52-18:00); its own alignment was not decisive, so it
    // supports the song check but is not one of the four votes.
    // The upload ends 1:08:25 in, before the set did (recordingMs), so a 01:40
    // photo is never SYNCED. Sound delay as k9: not corrected.
    k6: { wallZeroMs: 1778916719810, spreadMs: 880, n: 4, recordingMs: 4105000,
          recording: "https://www.youtube.com/watch?v=3AQ_Srbe1lQ",
          tracklistUrl: "https://www.1001tracklists.com/tracklist/m7df3c1/the-chainsmokers-kineticfield-edc-las-vegas-united-states-2026-05-15.html",
          measuredAt: "2026-12-18", source: "jake-edc2026-clips" },
  },

  // ── Weather ──
  // NWS endpoint for US festivals (free, keyless). For non-US
  // festivals, swap to OpenWeatherMap or another provider and the
  // useNwsForecast hook can branch on this URL pattern.
  weatherEndpoint: "https://api.weather.gov/points/36.27,-115.01",

  // ── Defaults ──
  mainStageId: "kinetic",
  mapImage: "edc-map-2026.jpg",
  // The same art bent onto the speedway by a thin-plate fit over its own ties
  // (Jake, 2026-11-12: "let's try to get each map overlayed on top of the
  // real ground"): scripts/build-geo-plate.py over map-sources/edc-lv-2026-geo-ties.json.
  // The real map lays this plate down at its bounds; stages stay pending.
  mapGeoref: { image: "geo-maps/edc-lv-2026.webp", bounds: [-115.0149509, 36.2686557, -115.0055499, 36.2757255], model: "tps",
               ties: "map-sources/edc-lv-2026-geo-ties.json", rmsM: 13.2, looRmsM: 13.2 },

  // The festival's OWN map page, linked (never embedded) by the /f/ page:
  // official publication is provenance, not reuse rights. mapYear is the
  // year printed on the map the page showed when checked — the page is already titled 2027 but still shows the 2026 map.
  mapSource: { url: "https://lasvegas.edc.com/festival-map/", observedAt: "2026-09-24", mapYear: 2026 },
  mapStyle: "image-overlay",
  // The poster prints all nine stage names in display type (verified against
  // the asset, 2026-08-27), so Plursky must not echo them a few pixels away.
  mapPrintsStageNames: true,

  // The patron poster is an ILLUSTRATION, not a survey: measured 2026-08-28,
  // the best-fit similarity of its oval onto the real LVMS oval still leaves a
  // 27% worst-case radial residual, and it draws the grandstand at the bottom
  // END of the oval where the real one runs along the NW SIDE (61 deg / 388 m
  // apart). So STAGES x/y (art space) is NOT an affine image of gpsAnchors
  // (world space), and any check that assumes it is will be circular.
  // See ~/Plursky-private/EDC-MAP-REGISTRATION-2026-08-28.md
  mapArtIsGeoregistered: false,

  // ── Named landmarks (walkways, districts, standalone art) ──
  // Places printed on the official patron map that are NOT stages, in the
  // same 0-100 grid the STAGES x/y use. Drawn behind the "Landmark labels"
  // toggle on both map renderers.
  //
  // This list USED to be hardcoded twice inside map.jsx — once in TopDownMap
  // (behind the toggle) and once in RealMap (always on). Both copies were
  // EDC's, with no festival gate, so switching to ACL or Lost Lands drew
  // "KINETIC TRAIL" and "DAISY FIELDS" across Zilker Park and Legend Valley.
  // Per-festival data belongs in the per-festival config: a festival with no
  // `landmarks` key now correctly renders none.
  // The Daisy Lane plaza label and the entrance gates. These lived INLINE in
  // map.jsx behind a `mapTheme !== "park"` guard, which meant every festival
  // that was not themed "park" drew Las Vegas's gates on its own map. Harmless
  // only by luck: every live festival except EDC happened to be "park". Lost
  // Lands (forest) flips 2026-09-18 and Nocturnal Wonderland is forest too, so
  // this was twelve days from shipping. Same defect `landmarks` below already
  // had, same fix — the data belongs to the festival, not to the renderer.
  placeLabel: "DAISY LANE",
  gates: [
    { label: "GATE S",   x: 76, y: 10 },
    { label: "GATE C/D", x:  9, y: 44 },
    { label: "GATE P",   x: 18, y: 91 },
  ],
  landmarks: [
    // Walkways
    { label: "KINETIC TRAIL",   x: 38.3, y: 21.4, rot: -55, color: "rgba(251,191,36,0.85)",  size: 6.8, ls: 1.6 },
    { label: "MEMORY LANE",     x: 25.0, y: 55.3, rot: -90, color: "rgba(247,237,224,0.7)",  size: 6.8, ls: 1.6 },
    { label: "POWER PATH",      x: 51.8, y: 46.4, rot: -90, color: "rgba(167,139,250,0.85)", size: 6.8, ls: 1.6 },
    { label: "RAINBOW ROAD",    x: 47.9, y: 67.1, rot: -90, color: "rgba(244,114,182,0.85)", size: 6.8, ls: 1.6 },
    { label: "ELECTRIC AVENUE", x: 35.6, y: 71.9, rot:   0, color: "rgba(252,211,77,0.95)",  size: 6.8, ls: 2.0 },
    { label: "BASS LANE",       x: 44.3, y: 82.1, rot: -90, color: "rgba(96,165,250,0.85)",  size: 6.5, ls: 1.6 },
    { label: "NOMADS ALLEY",    x: 28.7, y: 77.1, rot: -22, color: "rgba(247,237,224,0.7)",  size: 6.5, ls: 1.5 },
    // Sub-areas / districts
    { label: "DAISY FIELDS",    x: 28.2, y: 22.4, rot:   0, color: "rgba(252,211,77,0.85)",  size: 5.8, ls: 1.4 },
    { label: "NOMADS LAND",     x: 32.2, y: 87.2, rot:   0, color: "rgba(252,211,77,0.95)",  size: 6.5, ls: 1.6 },
    // Inside-plaza landmarks
    { label: "RAINBOW BAZAAR",  x: 34.5, y: 46.2, rot:   0, color: "rgba(255,255,255,0.92)", size: 5.8, ls: 1.4 },
    { label: "DOWNTOWN EDC",    x: 36.5, y: 61.8, rot:   0, color: "rgba(251,191,36,0.95)",  size: 6.5, ls: 1.6 },
    // Standalone landmarks
    { label: "FLOWER TUNNEL",   x: 40.8, y: 29.2, rot:   0, color: "rgba(244,114,182,0.9)",  size: 6.2, ls: 1.5 },
    { label: "PIXEL FOREST",    x: 58.3, y: 64.0, rot:   0, color: "rgba(244,114,182,0.85)", size: 6.2, ls: 1.5 },
    { label: "NOMADS PORTAL",   x: 33.2, y: 75.6, rot:   0, color: "rgba(244,114,182,0.85)", size: 5.6, ls: 1.4 },
  ],
};

// Backwards-compat alias — older code reads `FESTIVAL.name` etc.
// Eventually we can delete this and make every consumer read from
// FESTIVAL_CONFIG directly.
const FESTIVAL = FESTIVAL_CONFIG;

// ─────────────────────────────────────────────────────────────
// FESTIVALS_REGISTRY (Phase 2)
// ─────────────────────────────────────────────────────────────
// All festivals the platform knows about. Currently only EDC LV
// 2026 has full data (STAGES + ARTISTS + AMENITIES). The rest are
// "preview" entries — visible in the festival switcher as "Coming
// soon" so users see the platform's roadmap, but not selectable
// until their data layer is filled in.
const FESTIVALS_REGISTRY = [
  {
    config: FESTIVAL_CONFIG,
    available: true,
    accent: "#e85d2e",
    emoji: "🌵",
    region: "North America",
  },
  {
    // ── Electric Forest 2027 — Double JJ Ranch, Rothbury MI ──
    // ROLLED 2026-08-27 from electric-forest-2026. The 2026 edition ran
    // Jun 25–28 and this entry never flipped to available:true, so its whole
    // data layer (EF_STAGES / EF_ARTISTS / EF_AMENITIES, ~123 acts with
    // PROVISIONAL stage assignments and placeholder set times, plus
    // centroid-guessed gpsAnchors) described a festival that is now in the
    // past. Per AGENTS.md §4 a gated entry whose date has passed never flips,
    // so shipping it forward would only ever mis-tag photos and mis-date
    // JSON-LD. It is deleted here rather than carried: recover the full block
    // with `git show 615fa40:data.jsx` (EF_STAGES ≈ L1271, EF_ARTISTS ≈ L1296,
    // EF_AMENITIES ≈ L1426) when the 2027 flip session rebuilds it against the
    // official 2027 map + lineup.
    //
    // Official 2027 dates (read 2026-12-04 on electricforest.com, the festival's
    // site): "Electric Forest Returns June 24 - 27, 2027" in Rothbury,
    // Michigan; passes on sale Dec 11, 2026. No 2027 lineup yet.
    config: {
      id:        "electric-forest-2027",
      // Official site, checked reachable 2026-09-24. No 2027 lineup yet.
      officialEvent: { website: "https://www.electricforest.com/", observedAt: "2026-12-04" },
      // The festival's OWN map page (2026 map; no 2027 map yet), linked never embedded.
      mapSource: { url: "https://www.electricforestfestival.com/maps", observedAt: "2026-09-24", mapYear: 2026 },
      name:      "Electric Forest 2027",
      shortName: "Forest 2027",
      brand:     "Electric Forest",
      tagline:   "Four days under the electric canopy",
      location:  "Double JJ Ranch · Rothbury, MI",
      locationShort: "Double JJ Ranch",
      dates:     "Jun 24–27, 2027",
      year:      2027,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#6244BB", source: { url: "https://www.electricforestfestival.com/", observedAt: "2026-10-09", seenAs: "Inline <style> in the homepage HTML: `.c-button.primary { background-color:#6244BB; border:3px solid #6244BB }`, `a:hover { color:#6244BB }`, `.c-primaryButton:hover` text/border (21 uses); the AEG template sheet style.v3.css carries no site colour.", confidence: "high" }, note: "No <meta theme-color> and no custom properties; the site-specific inline CSS makes purple #6244BB the primary button and link-hover colour (dark green #2d4031 is used for borders/pass headers, teal #02A1A9 for info bars)." },
    },
    available: false,
    accent:    "#34d399",
    emoji:     "🌲",
    region:    "North America",
  },
  {
    // ── Das Energi 2027 — The Great Saltair, Magna UT ──
    // Added 2026-11-10 as a gated preview. V2 Presents + MASV; the 2026
    // edition ran Aug 7–9 at The Great Saltair.
    //
    // Official 2027 dates (read 2026-12-04 on dasenergifestival.com/info-faq):
    // "August 6th, 7th and 8th at The Saltair in Salt Lake City, Utah".
    config: {
      id:        "das-energi-2027",
      officialEvent: { website: "https://dasenergifestival.com/info-faq/", observedAt: "2026-12-04" },
      name:      "Das Energi 2027",
      shortName: "Das Energi",
      brand:     "Das Energi",
      tagline:   "Three nights on the shore of the Great Salt Lake",
      location:  "The Great Saltair · Magna, UT",
      locationShort: "The Great Saltair",
      dates:     "Aug 6–8, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://dasenergifestival.com/", observedAt: "2026-11-10" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#22d3ee",
    emoji:     "⚡",
    region:    "North America",
  },
  {
    // ── Movement 2027 — Hart Plaza, Detroit MI ──
    // Added 2026-11-11 as a gated preview. Dates from movementfestival.com/faqs,
    // read 2026-11-11: "Movement 2027 will take place Memorial Day Weekend,
    // starting Saturday, May 29 through Monday, May 31, inside Hart Plaza".
    // No 2027 lineup yet.
    config: {
      id:        "movement-2027",
      officialEvent: { website: "https://movementfestival.com/", observedAt: "2026-11-11" },
      name:      "Movement 2027",
      shortName: "Movement",
      brand:     "Movement",
      tagline:   "Memorial Day weekend of techno in downtown Detroit",
      location:  "Hart Plaza · Detroit, MI",
      locationShort: "Hart Plaza",
      dates:     "May 29–31, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://movementfestival.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#94a3b8",
    emoji:     "🏙️",
    region:    "North America",
  },
  {
    // ── Shambhala 2027 — Salmo River Ranch, BC ──
    // Added 2026-11-11 as a gated preview. Dates from the official site's page
    // title, read 2026-11-11: "July 23-26, 2027 | Salmo River Ranch, BC,
    // Canada" (shown as sold out). No 2027 lineup yet.
    config: {
      id:        "shambhala-2027",
      officialEvent: { website: "https://www.shambhalamusicfestival.com/", observedAt: "2026-11-11" },
      name:      "Shambhala 2027",
      shortName: "Shambhala",
      brand:     "Shambhala",
      tagline:   "Four nights on a family farm in the Kootenays",
      location:  "Salmo River Ranch · Salmo, BC",
      locationShort: "Salmo River Ranch",
      dates:     "Jul 23–26, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.shambhalamusicfestival.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#4ade80",
    emoji:     "🌲",
    region:    "North America",
  },
  {
    // ── Defqon.1 2027 — Biddinghuizen, Netherlands ──
    // Added 2026-11-11 as a gated preview. Q-dance. defqon1.com redirects to
    // q-dance.com/l/defqon1-2027, read 2026-11-11: "Defqon.1 Weekend Festival
    // 2027 | June 24 - 27". No 2027 lineup yet.
    config: {
      id:        "defqon1-2027",
      officialEvent: { website: "https://www.defqon1.com/", observedAt: "2026-11-11" },
      name:      "Defqon.1 2027",
      shortName: "Defqon.1",
      brand:     "Defqon.1",
      tagline:   "Four days of hardstyle in the Dutch polder",
      location:  "Biddinghuizen, Netherlands",
      locationShort: "Biddinghuizen",
      dates:     "Jun 24–27, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.defqon1.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#ef4444",
    emoji:     "⚔️",
    region:    "Europe",
  },
  {
    // ── Untold 2027 — Cluj-Napoca, Romania ──
    // Added 2026-11-11 as a gated preview. Dates from untold.com, read
    // 2026-11-11: "5-8 August 2027, Cluj-Napoca, Romania". No 2027 lineup yet.
    config: {
      id:        "untold-2027",
      officialEvent: { website: "https://untold.com/", observedAt: "2026-11-11" },
      name:      "Untold 2027",
      shortName: "Untold",
      brand:     "Untold",
      tagline:   "Four nights in the heart of Transylvania",
      location:  "Cluj-Napoca, Romania",
      locationShort: "Cluj-Napoca",
      dates:     "Aug 5–8, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://untold.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#c084fc",
    emoji:     "🏰",
    region:    "Europe",
  },
  {
    // ── Creamfields 2027 — Daresbury, Cheshire UK ──
    // Added 2026-11-11 as a gated preview. Dates from creamfields.com, read
    // 2026-11-11: "Thu 26 – Sun 29 August 2027, Daresbury Cheshire". No 2027
    // lineup yet.
    config: {
      id:        "creamfields-2027",
      officialEvent: { website: "https://www.creamfields.com/", observedAt: "2026-11-11" },
      name:      "Creamfields 2027",
      shortName: "Creamfields",
      brand:     "Creamfields",
      tagline:   "Bank holiday weekend in the Cheshire fields",
      location:  "Daresbury · Cheshire, UK",
      locationShort: "Daresbury",
      dates:     "Aug 26–29, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.creamfields.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#a855f7",
    emoji:     "🍦",
    region:    "Europe",
  },
  {
    // ── Kappa FuturFestival 2027 — Parco Dora, Turin ──
    // Added 2026-11-11 as a gated preview. Dates and venue from
    // kappafuturfestival.it, read 2026-11-11: "PARCO DORA, TORINO, ITALY 02 - 04
    // JULY 2027 FROM NOON TO MIDNIGHT". No 2027 lineup yet.
    config: {
      id:        "kappa-futurfestival-2027",
      officialEvent: { website: "https://www.kappafuturfestival.it/", observedAt: "2026-11-11" },
      name:      "Kappa FuturFestival 2027",
      shortName: "Kappa FuturFestival",
      brand:     "Kappa FuturFestival",
      tagline:   "Noon to midnight in a Turin industrial park",
      location:  "Parco Dora · Turin, Italy",
      locationShort: "Parco Dora",
      dates:     "Jul 2–4, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.kappafuturfestival.it/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#38bdf8",
    emoji:     "🏭",
    region:    "Europe",
  },
  {
    // ── Ultra Europe 2027 — Split, Croatia ──
    // Added 2026-11-11 as a gated preview. Dates from ultraeurope.com, read
    // 2026-11-11: "July 9, 10, 11 — 2027". No 2027 lineup yet.
    config: {
      id:        "ultra-europe-2027",
      officialEvent: { website: "https://ultraeurope.com/", observedAt: "2026-11-11" },
      name:      "Ultra Europe 2027",
      shortName: "Ultra Europe",
      brand:     "Ultra Europe",
      tagline:   "Three nights on the Adriatic coast",
      location:  "Split, Croatia",
      locationShort: "Split",
      dates:     "Jul 9–11, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://ultraeurope.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#3b82f6",
    emoji:     "⛵",
    region:    "Europe",
  },
  {
    // ── Awakenings 2027 — Hilvarenbeek, Netherlands ──
    // Added 2026-11-11 as a gated preview. Dates from awakenings.com's 2027
    // event page, read 2026-11-11: "Friday July 09 2027 - Sunday July 11
    // 2027 … at Hilvarenbeek". No 2027 lineup yet.
    config: {
      id:        "awakenings-2027",
      officialEvent: { website: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/", observedAt: "2026-11-11" },
      name:      "Awakenings Festival 2027",
      shortName: "Awakenings",
      brand:     "Awakenings",
      tagline:   "Three days of techno in the Dutch countryside",
      location:  "Hilvarenbeek, Netherlands",
      locationShort: "Hilvarenbeek",
      dates:     "Jul 9–11, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#e5e7eb",
    emoji:     "🌘",
    region:    "Europe",
  },
  {
    // ── Parookaville 2027 — Airport Weeze, Germany ──
    // Added 2026-11-11 as a gated preview. Dates and venue from
    // parookaville.com/en/info, read 2026-11-11: "16 to 18 July 2027 at
    // Airport Weeze (NRW, Germany)". No 2027 lineup yet.
    config: {
      id:        "parookaville-2027",
      officialEvent: { website: "https://www.parookaville.com/en/info", observedAt: "2026-11-11" },
      name:      "Parookaville 2027",
      shortName: "Parookaville",
      brand:     "Parookaville",
      tagline:   "A festival city on a German airfield",
      location:  "Airport Weeze · Weeze, Germany",
      locationShort: "Airport Weeze",
      dates:     "Jul 16–18, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.parookaville.com/en/info", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#facc15",
    emoji:     "🏘️",
    region:    "Europe",
  },
  {
    // ── Electric Love 2027 — Salzburg, Austria ──
    // Added 2026-11-11 as a gated preview. Dates from electriclove.at's 2027
    // page, read 2026-11-11: "8 – 10 July 2027, Salzburg, Austria". No 2027
    // lineup yet.
    config: {
      id:        "electric-love-2027",
      officialEvent: { website: "https://www.electriclove.at/en/electriclove2027/", observedAt: "2026-11-11" },
      name:      "Electric Love 2027",
      shortName: "Electric Love",
      brand:     "Electric Love",
      tagline:   "Three summer days near Salzburg",
      location:  "Salzburg, Austria",
      locationShort: "Salzburg",
      dates:     "Jul 8–10, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.electriclove.at/en/electriclove2027/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f43f5e",
    emoji:     "💘",
    region:    "Europe",
  },
  {
    // ── Bass Coast 2027 — Merritt, BC ──
    // Added 2026-11-11 as a gated preview. Dates from basscoast.ca, read
    // 2026-11-11: "July 9-12 · Merritt, British Columbia · 2027". No 2027
    // lineup yet.
    config: {
      id:        "bass-coast-2027",
      officialEvent: { website: "https://basscoast.ca/", observedAt: "2026-11-11" },
      name:      "Bass Coast 2027",
      shortName: "Bass Coast",
      brand:     "Bass Coast",
      tagline:   "Bass music and art in the BC interior",
      location:  "Merritt, BC",
      locationShort: "Merritt",
      dates:     "Jul 9–12, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://basscoast.ca/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#14b8a6",
    emoji:     "🏔️",
    region:    "North America",
  },
  {
    // ── Ultra Miami 2027 — Bayfront Park, Miami FL ──
    // Added 2026-12-03 as a gated preview. SOURCE ultramusicfestival.com,
    // read 2026-12-03: the homepage hero prints "March 26.27.28 · Miami,
    // Bayfront Park" and the Ultra Worldwide list "ULTRA Miami · Mar 26 • 27
    // • 28, 2027 · Miami, FL"; the tickets page's description says "a 3 day
    // music festival taking place in Downtown Miami on Mar. 26, 27, 28,
    // 2027". GA and VIP passes are sold through
    // ultramusicfestival.frontgatetickets.com (links on the tickets page).
    // The site's lineup page shows a Phase 1 lineup (27 billings, no days,
    // stages or set times). It is NOT loaded here: loading it means a
    // festival module (data/festivals/ultra-miami-2027.js) with the billing
    // rules the other lineup-only modules follow, which is its own task.
    // The 2026 lineup (data/festivals/ultra-miami-2026.js) is never reused
    // under this entry.
    config: {
      id:        "ultra-miami-2027",
      officialEvent: { website: "https://ultramusicfestival.com/", tickets: "https://ultramusicfestival.com/tickets/miami/", observedAt: "2026-12-03" },
      name:      "Ultra Miami 2027",
      shortName: "Ultra Miami",
      brand:     "Ultra",
      tagline:   "Three days on Biscayne Bay",
      location:  "Bayfront Park · Miami, FL",
      locationShort: "Bayfront Park",
      dates:     "Mar 26–28, 2027",
      year:      2027,
      // Night Print accent not measured for the 2027 site yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://ultramusicfestival.com/", observedAt: "2026-12-03" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#2CD0D6",
    emoji:     "🌊",
    region:    "North America",
  },
  {
    // ── Outside Lands 2027 — Golden Gate Park, San Francisco CA ──
    // Added 2026-12-03 as a gated preview. SOURCE sfoutsidelands.com, read
    // 2026-12-03: the homepage hero says "SAVE THE DATE! See you in the park
    // August 6-8, 2027", under the OL27 dated logo. No lineup, tickets,
    // stages or set times are announced; the 2026 lineup
    // (data/festivals/outside-lands-2026.js) is never reused under this entry.
    config: {
      id:        "outside-lands-2027",
      officialEvent: { website: "https://sfoutsidelands.com/", observedAt: "2026-12-03" },
      name:      "Outside Lands 2027",
      shortName: "Outside Lands",
      brand:     "Outside Lands",
      tagline:   "Three days of fog in Golden Gate Park",
      location:  "Golden Gate Park · San Francisco, CA",
      locationShort: "Golden Gate Park",
      dates:     "Aug 6–8, 2027",
      year:      2027,
      // Night Print accent not measured for the 2027 site yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://sfoutsidelands.com/", observedAt: "2026-12-03" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#22c55e",
    emoji:     "🌁",
    region:    "North America",
  },
  {
    // ── EDC Orlando 2027 — Tinker Field, Orlando FL ──
    // Added 2026-12-03 as a gated preview. SOURCE orlando.edc.com, read
    // 2026-12-03: the page title is "EDC Orlando | November 5-7, 2027 |
    // Tinker Field" and the site (titled "EDC Orlando 2027") sells GA, GA+
    // and VIP passes. LINEUP NOT ANNOUNCED: no artist is loaded, and the 2026
    // lineup is never reused under this entry.
    config: {
      id:        "edc-orlando-2027",
      officialEvent: { website: "https://orlando.edc.com/", observedAt: "2026-12-03" },
      name:      "EDC Orlando 2027",
      shortName: "EDC Orlando",
      brand:     "EDC",
      tagline:   "Three nights under the kinetic Florida sky",
      location:  "Tinker Field · Orlando, FL",
      locationShort: "Tinker Field",
      dates:     "Nov 5–7, 2027",
      year:      2027,
      // Night Print accent not measured for the 2027 site yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://orlando.edc.com/", observedAt: "2026-12-03" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#22c55e",
    emoji:     "🌴",
    region:    "North America",
  },
  {
    // ── EDC Las Vegas 2027 — Las Vegas Motor Speedway, Las Vegas NV ──
    // Added 2026-11-16 as a gated preview (Jake's field-test target).
    // SOURCE lasvegas.edc.com, read 2026-11-16: two weekends, "Dusk" May
    // 14–16 and "Dawn" May 21–23, 2027, at Las Vegas Motor Speedway, inside
    // the "12 Days of EDC" (May 13–24). Passes on sale through
    // edclasvegas.frontgatetickets.com. LINEUP NOT ANNOUNCED: no artist is
    // loaded, and the 2026 lineup (FESTIVAL_CONFIG / ARTISTS above) is never
    // reused under this entry. No stages, map, hours or set times either;
    // those land in the flip session from the official 2027 sources.
    config: {
      id:        "edc-lv-2027",
      officialEvent: { website: "https://lasvegas.edc.com/", tickets: "https://edclasvegas.frontgatetickets.com/", observedAt: "2026-11-16" },
      name:      "EDC Las Vegas 2027",
      shortName: "EDC Las Vegas",
      brand:     "EDC",
      tagline:   "Two weekends at Las Vegas Motor Speedway",
      location:  "Las Vegas Motor Speedway · Las Vegas, NV",
      locationShort: "Las Vegas Motor Speedway",
      dates:     "May 14–16 & 21–23, 2027",
      year:      2027,
      // Night Print accent not measured for the 2027 site yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://lasvegas.edc.com/", observedAt: "2026-11-16" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#ec4899",
    emoji:     "🌼",
    region:    "North America",
  },
  {
    // ── Tomorrowland Brasil 2027 — Itu, São Paulo, Brazil ──
    // Added 2026-11-11 as a gated preview. Dates from brasil.tomorrowland.com,
    // read 2026-11-11: "April 30 - May 2, 2027 | Itu - São Paulo, Brazil".
    // The site's text names no venue, so none is loaded here.
    config: {
      id:        "tomorrowland-brasil-2027",
      officialEvent: { website: "https://brasil.tomorrowland.com/", observedAt: "2026-11-11" },
      name:      "Tomorrowland Brasil 2027",
      shortName: "Tomorrowland Brasil",
      brand:     "Tomorrowland",
      tagline:   "Three days of Tomorrowland in São Paulo state",
      location:  "Itu, Brazil",
      locationShort: "Itu",
      dates:     "Apr 30 – May 2, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://brasil.tomorrowland.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#22c55e",
    emoji:     "🦜",
    region:    "Latin America",
  },
  {
    // ── Primavera Sound Barcelona 2027 — Parc del Fòrum, Barcelona ──
    // Added 2026-11-11 as a gated preview. Dates from primaverasound.com's
    // early-bird page, read 2026-11-11: "Primavera Sound Barcelona will
    // celebrate the main days of its 25th edition from 3rd to 5th June at
    // Parc del Fòrum." Loaded as the three main days; the city shows around
    // them are not. No full 2027 lineup read yet.
    config: {
      id:        "primavera-sound-2027",
      officialEvent: { website: "https://www.primaverasound.com/en/barcelona", observedAt: "2026-11-11" },
      name:      "Primavera Sound Barcelona 2027",
      shortName: "Primavera Sound",
      brand:     "Primavera Sound",
      tagline:   "The 25th edition by the sea",
      location:  "Parc del Fòrum · Barcelona, Spain",
      locationShort: "Parc del Fòrum",
      dates:     "Jun 3–5, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.primaverasound.com/en/barcelona", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f472b6",
    emoji:     "🌊",
    region:    "Europe",
  },
  {
    // ── Boom Festival 2027 — Idanha-a-Nova, Portugal ──
    // Added 2026-11-11 as a gated preview. Dates from boomfestival.org's own
    // home page text as a web search indexed it on 2026-11-11: "18-25 July
    // 2027 Full Moon Idanha-a-nova lake - Portugal" (the page itself renders
    // the line client-side, so a direct read did not return it; re-check
    // before any flip). The site says 2027 tickets are sold out.
    config: {
      id:        "boom-festival-2027",
      officialEvent: { website: "https://www.boomfestival.org/", observedAt: "2026-11-11" },
      name:      "Boom Festival 2027",
      shortName: "Boom",
      brand:     "Boom Festival",
      tagline:   "Thirty years by the lake under a full moon",
      location:  "Idanha-a-Nova, Portugal",
      locationShort: "Idanha-a-Nova",
      dates:     "Jul 18–25, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.boomfestival.org/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f59e0b",
    emoji:     "🌕",
    region:    "Europe",
  },
  {
    // ── Sziget 2027 — Budapest, Hungary ──
    // Added 2026-11-11 as a gated preview. Dates from szigetfestival.com's
    // festival-info page, read 2026-11-11: "Sziget Festival 2027 is ON from
    // 10–14 August – Tuesday to Saturday". No 2027 lineup yet.
    config: {
      id:        "sziget-2027",
      officialEvent: { website: "https://szigetfestival.com/en/festival-info", observedAt: "2026-11-11" },
      name:      "Sziget 2027",
      shortName: "Sziget",
      brand:     "Sziget Festival",
      tagline:   "Five days on the Island of Freedom",
      location:  "Budapest, Hungary",
      locationShort: "Budapest",
      dates:     "Aug 10–14, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://szigetfestival.com/en/festival-info", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#ef4444",
    emoji:     "🏝️",
    region:    "Europe",
  },
  // time-warp-2027 is a festival module now: data/festivals/time-warp-2027.js
  {
    // ── Sónar Barcelona 2027 — Barcelona, Spain ──
    // Added 2026-11-12 as a gated preview. Dates from sonar.es, read
    // 2026-11-12: "Sónar - 17.18.19 June 2027"; "Sónar by Day on 17th, 18th
    // and 19th June 2027 and ... Sónar by Night on 18th and 19th June 2027".
    // The 2027 format and sites are changing, so no venue is loaded. Only
    // first acts are announced, so no lineup yet.
    config: {
      id:        "sonar-2027",
      officialEvent: { website: "https://sonar.es/en", observedAt: "2026-11-12" },
      name:      "Sónar Barcelona 2027",
      shortName: "Sónar",
      brand:     "Sónar",
      tagline:   "Music, creativity and technology in Barcelona",
      location:  "Barcelona, Spain",
      locationShort: "Barcelona",
      dates:     "Jun 17–19, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://sonar.es/en", observedAt: "2026-11-12" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#facc15",
    emoji:     "🔊",
    region:    "Europe",
  },
  {
    // ── O.Z.O.R.A. Festival 2027 — Hungary ──
    // Added 2026-11-12 as a gated preview. Dates from the official ticket
    // page (ozorafestival.eu → ticket.ozorafestival.eu), read 2026-11-12:
    // "Gate opening: 23 July, Friday at 12:00 noon", "Opening Ceremony: 26
    // July, Monday at 20:00", "Gate closing: 3 August, Tuesday at 12:00
    // noon", with "Ticket prices will remain unchanged for 2027". Loaded as
    // gate opening to gate closing. The page names no site, so only the
    // country is loaded. No lineup yet.
    config: {
      id:        "ozora-2027",
      officialEvent: { website: "https://ozorafestival.eu/", observedAt: "2026-11-12" },
      name:      "O.Z.O.R.A. Festival 2027",
      shortName: "O.Z.O.R.A.",
      brand:     "O.Z.O.R.A.",
      tagline:   "A week and more of psytrance in the Hungarian countryside",
      location:  "Hungary",
      locationShort: "Hungary",
      dates:     "Jul 23 – Aug 3, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://ozorafestival.eu/", observedAt: "2026-11-12" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#a3e635",
    emoji:     "🍄",
    region:    "Europe",
  },
  {
    // ── Lollapalooza India 2027 — Mahalaxmi Race Course, Mumbai ──
    // Added 2026-11-15 as a gated preview. Dates and venue from lollaindia.com, read 2026-11-15: "Lollapalooza
    // India 2027 — 23 & 24 January 2027, Mahalaxmi Race Course, Mumbai". No
    // 2027 lineup in text yet.
    config: {
      id:        "lollapalooza-india-2027",
      officialEvent: { website: "https://lollaindia.com/", tickets: "https://in.bookmyshow.com/events/lollapalooza-india-2027/ET00513740", observedAt: "2026-11-22" },
      name:      "Lollapalooza India 2027",
      shortName: "Lolla India",
      brand:     "Lollapalooza",
      tagline:   "Two days of Lollapalooza in Mumbai",
      location:  "Mahalaxmi Race Course · Mumbai, India",
      locationShort: "Mahalaxmi Race Course",
      dates:     "Jan 23–24, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://lollaindia.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f97316",
    emoji:     "🎪",
    region:    "Asia",
  },
  {
    // ── Lollapalooza Argentina 2027 — Hipódromo de San Isidro ──
    // Added 2026-11-15 as a gated preview. Dates and venue from lollapaloozaar.com, read 2026-11-15: "Hipódromo de
    // San Isidro 12, 13 y 14 de Marzo 2027". No 2027 lineup in text yet.
    config: {
      id:        "lollapalooza-argentina-2027",
      officialEvent: { website: "https://www.lollapaloozaar.com/", tickets: "https://www.allaccess.com.ar/event/lollapalooza-2027", observedAt: "2026-11-22" },
      name:      "Lollapalooza Argentina 2027",
      shortName: "Lolla Argentina",
      brand:     "Lollapalooza",
      tagline:   "Three days of Lollapalooza outside Buenos Aires",
      location:  "Hipódromo de San Isidro · San Isidro, Argentina",
      locationShort: "Hipódromo de San Isidro",
      dates:     "Mar 12–14, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.lollapaloozaar.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#38bdf8",
    emoji:     "🎪",
    region:    "Latin America",
  },
  {
    // ── Ultra South Africa 2027 — Cape Town and Johannesburg ──
    // Added 2026-11-15 as a gated preview. Dates from ultrasouthafrica.com, read 2026-11-15: page title "Ultra
    // South Africa - 30 April, 1 May 2027". The CSV notes Cape Town on 30 April
    // and Johannesburg on 1 May; the page names no venues, so only the
    // country is loaded. No lineup yet.
    config: {
      id:        "ultra-south-africa-2027",
      officialEvent: { website: "https://ultrasouthafrica.com/", observedAt: "2026-11-15" },
      name:      "Ultra South Africa 2027",
      shortName: "Ultra SA",
      brand:     "Ultra",
      tagline:   "Two days of Ultra in South Africa",
      location:  "South Africa",
      locationShort: "South Africa",
      dates:     "Apr 30 – May 1, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://ultrasouthafrica.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#a855f7",
    emoji:     "🌍",
    region:    "Africa",
  },
  {
    // ── BottleRock Napa Valley 2027 — Napa Valley Expo, Napa CA ──
    // Added 2026-11-15 as a gated preview. Dates and venue from bottlerocknapavalley.com/info, read 2026-11-15:
    // "BottleRock 2027 is taking place May 28-30, 2027" at "the Napa Valley
    // Expo in Napa, California". No 2027 lineup yet.
    config: {
      id:        "bottlerock-2027",
      officialEvent: { website: "https://www.bottlerocknapavalley.com/", observedAt: "2026-11-15" },
      name:      "BottleRock Napa Valley 2027",
      shortName: "BottleRock",
      brand:     "BottleRock",
      tagline:   "Music, food and wine in Napa",
      location:  "Napa Valley Expo · Napa, CA",
      locationShort: "Napa Valley Expo",
      dates:     "May 28–30, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.bottlerocknapavalley.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#dc2626",
    emoji:     "🍷",
    region:    "North America",
  },
  {
    // ── Sueños Music Festival 2027 — Grant Park, Chicago IL ──
    // Added 2026-11-15 as a gated preview. Dates and venue from suenosmusicfestival.com/lineup, read 2026-11-15:
    // "La gozadera continúa en Grant Park May 29-30, 2027. Stay tuned for the
    // Year 6 lineup." No lineup yet.
    config: {
      id:        "suenos-2027",
      officialEvent: { website: "https://suenosmusicfestival.com/", observedAt: "2026-11-15" },
      name:      "Sueños Music Festival 2027",
      shortName: "Sueños",
      brand:     "Sueños",
      tagline:   "Chicago's Latin music festival in Grant Park",
      location:  "Grant Park · Chicago, IL",
      locationShort: "Grant Park",
      dates:     "May 29–30, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://suenosmusicfestival.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#ec4899",
    emoji:     "🌺",
    region:    "North America",
  },
  {
    // ── Bumbershoot 2027 — Seattle Center, Seattle WA ──
    // Added 2026-11-15 as a gated preview. Dates and venue from bumbershoot.com, read 2026-11-15: "See you Sept 4 +
    // 5, 2027!" and page title "Bumbershoot - September 4th-5th, 2027 @ Seattle
    // Center". No 2027 lineup yet.
    config: {
      id:        "bumbershoot-2027",
      officialEvent: { website: "https://bumbershoot.com/", observedAt: "2026-11-15" },
      name:      "Bumbershoot 2027",
      shortName: "Bumbershoot",
      brand:     "Bumbershoot",
      tagline:   "Music and arts at Seattle Center over Labor Day weekend",
      location:  "Seattle Center · Seattle, WA",
      locationShort: "Seattle Center",
      dates:     "Sep 4–5, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://bumbershoot.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#eab308",
    emoji:     "☂️",
    region:    "North America",
  },
  {
    // ── World Club Dome 2027 — Deutsche Bank Park, Frankfurt ──
    // Added 2026-11-17 as a gated preview. Dates and venue from worldclubdome.com, read 2026-11-17: page title
    // "World Club Dome 2027 | Frankfurt, 4.–6. Juni" and "World Club Dome Festival
    // 2027 im Deutsche Bank Park Frankfurt". No full 2027 lineup yet.
    config: {
      id:        "world-club-dome-2027",
      officialEvent: { website: "https://www.worldclubdome.com/", observedAt: "2026-11-17" },
      name:      "World Club Dome 2027",
      shortName: "World Club Dome",
      brand:     "World Club Dome",
      tagline:   "Three days of EDM inside Frankfurt's stadium",
      location:  "Deutsche Bank Park · Frankfurt, Germany",
      locationShort: "Deutsche Bank Park",
      dates:     "Jun 4–6, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.worldclubdome.com/", observedAt: "2026-11-17" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#6366f1",
    emoji:     "🏟️",
    region:    "Europe",
  },
  {
    // ── Excision's Bass Canyon 2027 — The Gorge Amphitheatre, George WA ──
    // Added 2026-11-17 as a gated preview. Dates and venue from basscanyon.com, read 2026-11-17: page title "Bass
    // Canyon Festival Featuring Excision | The Gorge Aug 13-14-15, 2027" and "The
    // Gorge Amphitheatre, WA". No 2027 lineup yet.
    config: {
      id:        "bass-canyon-2027",
      officialEvent: { website: "https://www.basscanyon.com/", observedAt: "2026-11-17" },
      name:      "Bass Canyon 2027",
      shortName: "Bass Canyon",
      brand:     "Bass Canyon",
      tagline:   "Three nights of Excision and bass at The Gorge",
      location:  "Gorge Amphitheatre · George, WA",
      locationShort: "The Gorge",
      dates:     "Aug 13–15, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.basscanyon.com/", observedAt: "2026-11-17" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#84cc16",
    emoji:     "🦖",
    region:    "North America",
  },
  {
    // ── Medusa Sunbeach Festival 2027 — Playa de Cullera, Spain ──
    // Added 2026-11-17 as a gated preview. Dates and venue from medusasunbeach.com, read 2026-11-17: "12 Sun Down ·
    // 13, 14, 15 y 16 de agosto de 2027 · Playa de Cullera". The 12th is the Sun
    // Down opening night, so the dates below are the four festival days. No 2027
    // lineup yet.
    config: {
      id:        "medusa-2027",
      officialEvent: { website: "https://www.medusasunbeach.com/", observedAt: "2026-11-17" },
      name:      "Medusa Festival 2027",
      shortName: "Medusa",
      brand:     "Medusa",
      tagline:   "Four days of electronic music on the beach at Cullera",
      location:  "Playa de Cullera · Cullera, Spain",
      locationShort: "Playa de Cullera",
      dates:     "Aug 13–16, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.medusasunbeach.com/", observedAt: "2026-11-17" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#14b8a6",
    emoji:     "🐍",
    region:    "Europe",
  },
  {
    // ── Project GLOW 2027 — RFK Festival Grounds, Washington DC ──
    // Added 2026-11-18 as a gated preview. Dates and venue from projectglowfest.com
    // (page title, read 2026-11-18): "Project GLOW | June 5 + 6, 2027 | RFK Festival
    // Grounds"; insomniac.com's Project Glow page gives "June 5 + 6, 2027 ·
    // Washington, DC". No 2027 lineup yet.
    config: {
      id:        "project-glow-2027",
      officialEvent: { website: "https://projectglowfest.com/", observedAt: "2026-11-18" },
      name:      "Project GLOW 2027",
      shortName: "Project GLOW",
      brand:     "Project GLOW",
      tagline:   "Two days of dance music at the RFK Festival Grounds",
      location:  "RFK Festival Grounds · Washington, DC",
      locationShort: "RFK Festival Grounds",
      dates:     "Jun 5–6, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://projectglowfest.com/", observedAt: "2026-11-18" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#a855f7",
    emoji:     "✨",
    region:    "North America",
  },
  {
    // ── Beyond Wonderland Midwest 2027 — Chicagoland Speedway ──
    // Added 2026-11-18 as a gated preview. Formerly Beyond Wonderland Chicago at
    // Northerly Island. Dates from midwest.beyondwonderland.com (page title, read
    // 2026-11-18): "June 10 + 11 + 12 + 13, 2027". Venue from Insomniac's press
    // release of 2026-06-15 (press.insomniac.com): relocates "to Chicagoland
    // Speedway"; that release gave June 11-13, the site now lists four days.
    // City as insomniac.com lists it: "Chicago, IL". No 2027 lineup yet.
    config: {
      id:        "beyond-wonderland-midwest-2027",
      officialEvent: { website: "https://midwest.beyondwonderland.com/", observedAt: "2026-11-18" },
      name:      "Beyond Wonderland Midwest 2027",
      shortName: "Beyond Midwest",
      brand:     "Beyond Wonderland",
      tagline:   "Beyond Wonderland's Midwest edition, now at Chicagoland Speedway",
      location:  "Chicagoland Speedway · Chicago, IL",
      locationShort: "Chicagoland Speedway",
      dates:     "Jun 10–13, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://midwest.beyondwonderland.com/", observedAt: "2026-11-18" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#ec4899",
    emoji:     "🐇",
    region:    "North America",
  },
  {
    // ── Lost In Dreams 2027 — LA State Historic Park, Los Angeles ──
    // Added 2026-11-18 as a gated preview. Dates and venue from
    // lostindreamsfestival.com (page title, read 2026-11-18): "Lost in Dreams
    // Festival | July 10+11, 2027 | LA State Historic Park". No 2027 lineup yet.
    config: {
      id:        "lost-in-dreams-2027",
      officialEvent: { website: "https://www.lostindreamsfestival.com/", observedAt: "2026-11-18" },
      name:      "Lost In Dreams 2027",
      shortName: "Lost In Dreams",
      brand:     "Lost In Dreams",
      tagline:   "Two days of art, music and lucid dreams",
      location:  "LA State Historic Park · Los Angeles, CA",
      locationShort: "LA State Historic Park",
      dates:     "Jul 10–11, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.lostindreamsfestival.com/", observedAt: "2026-11-18" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#818cf8",
    emoji:     "🌙",
    region:    "North America",
  },
  {
    // ── Wasteland Southern California 2027 — San Bernardino, CA ──
    // Added 2026-11-18 as a gated preview. Dates from wastelandfest.com (page
    // title, read 2026-11-18): "Wasteland Southern California | September 3 + 4,
    // 2027"; insomniac.com's San Bernardino festivals list gives "September 3 + 4,
    // 2027 · San Bernardino, CA". The 2027 venue isn't named yet (2026 was NOS
    // Event Center). No 2027 lineup yet.
    config: {
      id:        "wasteland-2027",
      officialEvent: { website: "https://www.wastelandfest.com/", observedAt: "2026-11-18" },
      name:      "Wasteland Southern California 2027",
      shortName: "Wasteland",
      brand:     "Wasteland",
      tagline:   "SoCal's hard dance festival from Basscon, Mutate and Unreal",
      location:  "San Bernardino, CA",
      locationShort: "San Bernardino",
      dates:     "Sep 3–4, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.wastelandfest.com/", observedAt: "2026-11-18" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f97316",
    emoji:     "☢️",
    region:    "North America",
  },
  {
    // ── VELD Music Festival 2027 — Downsview Park, Toronto ──
    // Added 2026-11-27 as a gated preview. Dates and venue from VELD's official
    // ticket site (veld.frontgatetickets.com, read 2026-11-25): "July 30 – August
    // 1, we return to Downsview Park"; page title "VELD MUSIC FESTIVAL | July 30 -
    // Aug 1, 2027 | DOWNSVIEW PARK". First lineup names posted there (Alesso,
    // Chris Lake, deadmau5 RETRO5PECTIVE, Loud Luxury, Martin Garrix, Zedd, "many
    // more to come"); not entered until the full lineup is out.
    config: {
      id:        "veld-2027",
      officialEvent: { website: "https://veld.frontgatetickets.com/", observedAt: "2026-11-25" },
      name:      "VELD Music Festival 2027",
      shortName: "VELD",
      brand:     "VELD",
      tagline:   "Three days of electronic music at Downsview Park",
      location:  "Downsview Park · Toronto, ON",
      locationShort: "Downsview Park",
      dates:     "Jul 30 – Aug 1, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://veld.frontgatetickets.com/", observedAt: "2026-11-25" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#22d3ee",
    emoji:     "🍁",
    region:    "North America",
  },
  {
    // ── îLESONIQ 2027 — Parc Jean-Drapeau, Montreal ──
    // Added 2026-11-27 as a gated preview. Dates and venue from ilesoniq.com/en
    // (page title, read 2026-11-27): "îLESONIQ 2027 │ August 7-8 at Parc
    // Jean-Drapeau │ August 7: îLESONIQ in the city"; weekend tickets on sale.
    // The 2027 headliners are on an image only; no lineup entered yet.
    config: {
      id:        "ilesoniq-2027",
      officialEvent: { website: "https://ilesoniq.com/en", observedAt: "2026-11-27" },
      name:      "îLESONIQ 2027",
      shortName: "îLESONIQ",
      brand:     "îLESONIQ",
      tagline:   "Montreal's electronic music festival on Île Sainte-Hélène",
      location:  "Parc Jean-Drapeau · Montreal, QC",
      locationShort: "Parc Jean-Drapeau",
      dates:     "Aug 7–8, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://ilesoniq.com/en", observedAt: "2026-11-27" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#34d399",
    emoji:     "🏝️",
    region:    "North America",
  },
  {
    // ── Wobbleland 2027 — San Jose Convention Center, San Jose CA ──
    // Added 2026-11-27 as a gated preview. Dates and venue from wobbleland.com
    // (read 2026-11-27): "August 20 + 21, 2027 · San Jose Convention Center ·
    // San Jose, CA"; 18+, two nights; lineup "coming soon". The 2026 edition is
    // on insomniac.com at the same venue; the 2027 date is on the festival's own
    // site only so far.
    config: {
      id:        "wobbleland-2027",
      officialEvent: { website: "https://wobbleland.com/", observedAt: "2026-11-27" },
      name:      "Wobbleland 2027",
      shortName: "Wobbleland",
      brand:     "Wobbleland",
      tagline:   "Two nights of bass music in downtown San Jose",
      location:  "San Jose Convention Center · San Jose, CA",
      locationShort: "San Jose Convention Center",
      dates:     "Aug 20–21, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://wobbleland.com/", observedAt: "2026-11-27" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#a3e635",
    emoji:     "🔊",
    region:    "North America",
  },
  {
    // ── FVDED in the Park 2027 — Holland Park, Surrey BC ──
    // Added 2026-12-02 as a gated preview. Dates and venue from the festival's
    // official ticket page on Frontgate (read 2026-12-02): "FVDED In The Park
    // is back, July 9-11, 2027 at Holland Park". No 2027 lineup yet.
    config: {
      id:        "fvded-2027",
      officialEvent: { website: "https://www.frontgatetickets.com/events/fvded-in-the-park", observedAt: "2026-12-02" },
      name:      "FVDED in the Park 2027",
      shortName: "FVDED",
      brand:     "FVDED in the Park",
      tagline:   "Three days of electronic and hip-hop in Surrey's Holland Park",
      location:  "Holland Park · Surrey, BC",
      locationShort: "Holland Park",
      dates:     "Jul 9–11, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.frontgatetickets.com/events/fvded-in-the-park", observedAt: "2026-12-02" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#f472b6",
    emoji:     "🌲",
    region:    "North America",
  },
  {
    // ── Festival d'été de Québec 2027 — Plains of Abraham, Quebec City ──
    // Added 2026-12-02 as a gated preview. Dates from feq.ca/en (read
    // 2026-12-02): "See you from July 8 to 18, 2027", "11 days of music in the
    // heart of Quebec City"; its FAQ also lists July 6 to 16, 2028. Venue from
    // feq.ca/en/handy-tips/getting-to-the-festival: the Plains of Abraham hold
    // the Bell Stage, FEQ's biggest, with more stages downtown. Multi-genre; no
    // 2027 lineup yet.
    config: {
      id:        "feq-2027",
      officialEvent: { website: "https://www.feq.ca/en", observedAt: "2026-12-02" },
      name:      "Festival d'été de Québec 2027",
      shortName: "FEQ",
      brand:     "Festival d'été de Québec",
      tagline:   "Eleven days of music in the heart of Quebec City",
      location:  "Plains of Abraham · Quebec City, QC",
      locationShort: "Plains of Abraham",
      dates:     "Jul 8–18, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.feq.ca/en", observedAt: "2026-12-02" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#60a5fa",
    emoji:     "⚜️",
    region:    "North America",
  },
  {
    // ── Mysteryland 2027 — Haarlemmermeer, near Amsterdam ──
    // Added 2026-12-02 as a gated preview. Mysteryland took 2026 off after its
    // 2025 edition and returns with a new concept. Dates from mysteryland.nl/info
    // (read 2026-12-02): "27-28-29 August 2027", 18+, in Haarlemmermeer near
    // Amsterdam; the weekend ticket covers Sat 28 and Sun 29, Friday 27 is sold
    // separately. A city listing shows Aug 20-22; the festival's own page wins.
    // No 2027 lineup yet.
    config: {
      id:        "mysteryland-2027",
      officialEvent: { website: "https://www.mysteryland.nl/info", observedAt: "2026-12-02" },
      name:      "Mysteryland 2027",
      shortName: "Mysteryland",
      brand:     "Mysteryland",
      tagline:   "The long-running Dutch dance festival returns with a new concept",
      location:  "Haarlemmermeer · near Amsterdam, Netherlands",
      locationShort: "Haarlemmermeer",
      dates:     "Aug 27–29, 2027",
      year:      2027,
      // Night Print accent not measured yet (accent null = neutral print).
      print: { accent: null, source: { url: "https://www.mysteryland.nl/info", observedAt: "2026-12-02" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    },
    available: false,
    accent:    "#c084fc",
    emoji:     "🌀",
    region:    "Europe",
  },
  {
    // ── Lost Lands 2026 — Legend Valley, Thornville OH ──
    // Flip 2026-09-11: stage + set time per act come from the Lost Lands app
    // schedule (app v10.0.0, as captured 2026-09-10); the SCHEDULE block
    // below records the source. The map needs no flip work — it is mapMode
    // "real" with no anchors (decided 2026-09-07, see the map block below).
    config: {
      id:        "lost-lands-2026",
      officialEvent: { website: "https://www.lostlandsfestival.com/", observedAt: "2026-11-11" },
      // The SCHEDULE block's source: a public capture of the official Lost
      // Lands app (v10.0.0, captured 2026-09-10) — third-party, so official: false.
      scheduleSource: { url: "https://github.com/johnta2000/johnta2000.github.io/blob/01315c1f03c0a01c9a8294132ac8cb6480a49ac3/convex/lostLandsSetTimes.ts", observedAt: "2026-09-10", official: false },
      name:      "Lost Lands 2026",
      shortName: "Lost Lands",
      brand:     "Lost Lands",
      tagline:   "Three nights in Legend Valley",
      location:  "Legend Valley · Thornville, OH",
      locationShort: "Legend Valley",
      dates:     "Sep 18–20, 2026",
      year:      2026,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#F8D861", source: { url: "https://www.lostlandsfestival.com/wp-content/themes/lostlands-2017/css/main.min.css?v=10.349", observedAt: "2026-10-09", seenAs: "Theme stylesheet: `section h1..h4 { color:#f8d861 }`, content links `a { color:#f8d861 }`, `a:hover { color:#f8d861 }`, `.read-more { background:#f8d861 }`, ticket accordion active/price state (33 uses, the dominant non-grey colour).", confidence: "high" }, note: "data.jsx records no official website for this festival, so the well-known official domain lostlandsfestival.com was used; its <meta theme-color> is plain #ffffff, so the theme sheet's heading/link/button yellow is the accent." },
      startMs: Date.UTC(2026, 8, 16, 16, 0, 0), // Sep 16 noon EDT (early-entry Wed opens)
      endMs:   Date.UTC(2026, 8, 21, 7, 0, 0),  // Sep 21 03:00 EDT (last Sunday-night sets end)
      tz:      "America/New_York",
      tzAbbr:  "EDT",
      utcOffsetHours: -4,
      // Lost Lands runs FIVE program days: Wed–Thu early entry (pre-party,
      // Crater Stage) + Fri–Sun main days.
      dayDates: {
        1: { y: 2026, m: 8, d: 16, name: "Wednesday", short: "WED",
             midnightUtc: Date.UTC(2026, 8, 16, 4, 0, 0) },
        2: { y: 2026, m: 8, d: 17, name: "Thursday",  short: "THU",
             midnightUtc: Date.UTC(2026, 8, 17, 4, 0, 0) },
        3: { y: 2026, m: 8, d: 18, name: "Friday",    short: "FRI",
             midnightUtc: Date.UTC(2026, 8, 18, 4, 0, 0) },
        4: { y: 2026, m: 8, d: 19, name: "Saturday",  short: "SAT",
             midnightUtc: Date.UTC(2026, 8, 19, 4, 0, 0) },
        5: { y: 2026, m: 8, d: 20, name: "Sunday",    short: "SUN",
             midnightUtc: Date.UTC(2026, 8, 20, 4, 0, 0) },
      },
      // sunrise-sunset.org @ venue coords (EDT reads):
      sunTimes: {
        1: { rise: "07:11", set: "19:38" },
        2: { rise: "07:11", set: "19:37" },
        3: { rise: "07:12", set: "19:35" },
        4: { rise: "07:13", set: "19:34" },
        5: { rise: "07:14", set: "19:32" },
      },
      // Venue centroid from OpenStreetMap (Legend Valley, 7585 Kindle Road SE,
      // Thornville OH — OSM way 694134820, amenity=events_venue); NWS points
      // endpoint verified live 2026-08-22.
      gps: { lat: 39.9403, lng: -82.4039, onSiteRadiusMi: 1.0 },
      // Real surveyed parcel boundary, OSM way 694134820, 23 vertices,
      // 758 m N-S x 722 m E-W. Added 2026-09-06 so the venue-footprint gate
      // actually RUNS for this festival — it only checks festivals that
      // declare one, which is why nothing caught that 4 of the 7 anchors
      // deleted below sat OUTSIDE the venue (raptor-alley 173 m out, grove
      // 109 m, wompy-woods 61 m, subsidia 8 m). Whoever adds real anchors at
      // the flip now gets that check for free.
      venue: {
        footprint: [
          [39.94099, -82.40771], [39.94099, -82.40778], [39.93972, -82.40805],
          [39.93902, -82.40821], [39.93847, -82.40830], [39.93839, -82.40828],
          [39.93832, -82.40819], [39.93816, -82.40815], [39.93705, -82.40816],
          [39.93696, -82.40809], [39.93691, -82.40799], [39.93686, -82.40777],
          [39.93656, -82.40284], [39.93649, -82.40166], [39.93641, -82.40022],
          [39.94095, -82.39985], [39.94095, -82.40192], [39.94107, -82.40229],
          [39.94316, -82.40285], [39.94323, -82.40423], [39.94079, -82.40454],
          [39.94089, -82.40630], [39.94099, -82.40771],
        ],
      },
      // ⛔ NO gpsAnchors, and their REMOVAL is the point of this change.
      //
      // Seven `prov` anchors used to sit here — spread around the venue
      // centroid from a general sense of the layout, with no map behind them.
      // The GATED audit added in #73 put the basis affine 690 m out at
      // forest-stage, 312 m at raptor-alley, 220 m at grove and 186 m at
      // subsidia. Checking them against the real OSM parcel then showed FOUR
      // OF SEVEN outside the venue altogether, and reading the official 2025
      // festival map showed several on the wrong SIDE of it: forest-stage was
      // placed south-east when the map has it north-west, raptor-alley
      // north-west when it is north-east, prehistoric south-west when it is
      // the south-east corner. `grove` was the clearest tell — it was put
      // 205 m EAST of centre, inside the grounds, when the camping map has it
      // west of Route 13 entirely, on the far side of the highway.
      //
      // They were not imprecise. They were invented, and three independent
      // checks agreed. Deleting them is the honest state and it is a
      // well-trodden one: MAP_AFFINE goes null, every distance and walk-time
      // readout suppresses itself through the v257/v260 gate, and the blue dot
      // stays on the real-map layer where it is actually true. Same posture as
      // nocturnal-wonderland-2026, iii-points-2026, crssd-fall-2026 and
      // portola-2026.
      //
      // ⛔ THE FLIP SESSION MUST NOT TRY TO GEOREFERENCE THE FESTIVAL MAP.
      // This block used to say "georeference that map onto ortho imagery the
      // way #68 did for EDC Orlando". That was attempted 2026-09-07, ahead of
      // the flip and deliberately not under flip-day pressure, and it does
      // not work. Recording the negative result so nobody spends flip day
      // rediscovering it.
      //
      // WHAT WAS MEASURED. The 2025 official festival map is public and was
      // retrieved (2162x2703):
      //   /wp-content/uploads/2025/09/LL25_Festival-Map-4x5-1.jpg
      //   /wp-content/uploads/2025/09/LL25Camping-Map-4x5updated.jpg
      // Ortho imagery of Legend Valley (ESRI World Imagery z17/z18) was
      // mosaicked and overlaid with OSM. The OSM layer matches the imagery
      // exactly — parcel way 694134820, the internal service-road network
      // (ways 1306723092..1306723110), the pond, the tunnel, the buildings.
      // The GROUND is georeferenced and solid. The ART is not.
      //
      // WHY THE ART CANNOT BE REGISTERED. #68 worked at EDC Orlando because
      // the Tinker Field plate is a plan drawing with real ground features on
      // it. This is not that. The Lost Lands plate is flat-colour illustration
      // — decorative dinosaurs, radial ray graphics, a tree-ring border — with
      // NO terrain, NO scale bar, NO north arrow, NO labelled road and NO
      // water. It shares not one surveyable feature with the imagery, so
      // there is no control point to fit an affine on.
      //
      // It is also not merely unlabelled, it is NON-CONFORMAL. The art puts
      // the main stage (Prehistoric) at the east end of an oval field. Legend
      // Valley's permanent amphitheatre bowl — the one unmistakable stage-
      // shaped structure on the imagery — is in the WEST. No rotation makes
      // the art's entrance axis, field shape and stage ring line up with this
      // ground. It is an artistic arrangement, not a projection. Same finding
      // as the EDC LV poster in PR #36: the poster is art, not a survey.
      //
      // The 2026 map will almost certainly be the same house style, so this
      // applies to it too unless it visibly changes.
      //
      // REAL CONTROL POINTS, if a future on-site survey needs something to
      // key against. All OSM, all confirmed against ortho, all edition-
      // independent — the venue does not move:
      //   pond           39.93716, -82.40300   way 1318886830, elongated N-S
      //   tunnel (RTE13) 39.93978, -82.40814   way 1426291099, west edge
      //   main building  39.93868, -82.40264   way 1318886836
      //   north building 39.94101, -82.40523   way 1318886831
      //   pool           39.93861, -82.40113   way 1318886829
      //
      // SO THE HONEST OPTIONS AT THE FLIP WERE — 2 IS THE ONE TAKEN, see
      // the map block below:
      //   1. Ship gated-map posture (today). No anchors, MAP_AFFINE null,
      //      distance/walk-time readouts suppressed through the v257/v260
      //      gate, blue dot only on the real-map layer where it is true.
      //   2. Switch to mapMode "real" like iii-points / crssd / portola: no
      //      art plate, real basemap, TRUE blue dot, venue footprint drawn.
      //      This needs no 2026 map and no anchors, and it is the only route
      //      to a correct blue dot at Legend Valley. FOUNDER CALL — it is a
      //      visible change to how the festival's map screen looks.
      //   3. Capture anchors on site with the survey tool (>=3, spread
      //      <100 m rejected, attestation required) — only possible in
      //      September, on the ground.
      // What is NOT an option is fitting the art. That is how the seven
      // deleted `prov` anchors got here in the first place.
      mainStageId: "prehistoric",
      // ── THE MAP: mapMode "real" (founder decision 2026-09-07) ──
      // Option 2 from the block above, taken: a correct blue dot today beats
      // waiting on 2026 art that is already known to be unusable.
      //
      // No mapImage, no mapStyle "image-overlay", no gpsAnchors. Real
      // basemap centred on the surveyed venue, the live blue dot, and the
      // OSM parcel outline — all of it true, none of it drawn by us. Same
      // posture as iii-points-2026, crssd-fall-2026 and portola-2026.
      //
      // What this REPLACES is the honest part. lostlands-2026.svg was a
      // generated abstract plate whose shape came from stage coordinates
      // read off the festival art. The art is unregisterable (see above), so
      // those coordinates never meant anything in world space and the plate
      // inherited that. Drawing it under a blue dot would put the dot in a
      // place that is not where the user is. The .svg file stays in the repo
      // but is no longer referenced, so it also comes out of the sw.js LOCAL
      // precache list — a dead entry in an ATOMIC addAll is a real hazard.
      //
      // The affine-vs-poster gate has no poster to check here. Not a waiver:
      // there is genuinely nothing to register.
      mapMode: "real",
      mapPrintsStageNames: false,
      mapArtIsGeoregistered: false,
      weatherEndpoint: "https://api.weather.gov/points/39.9403,-82.4039",
    },
    available: true,
    accent:    "#84cc16",
    emoji:     "🦖",
    region:    "North America",
  },
  // ─── Preview entries (visible in the switcher as "Coming soon") ───
  // These are intentionally minimal — name + dates + brand colors only.
  // To turn one ON: ship a full FESTIVAL_CONFIG (same shape as EDC LV
  // 2026's), plus a STAGES + ARTISTS + AMENITIES data set, then flip
  // `available: true`. See data.jsx top of file for the contract.
  //
  // Why hardcoded vs CMS-driven: each festival's STAGES + ARTISTS is
  // ~500 lines of structured data. Hosting it remote (Supabase table,
  // markdown in repo, etc.) adds load-order complexity for marginal
  // benefit at the current scale. Re-evaluate at festival #5.
  {
    // ── EDC Orlando 2026 — Tinker Field, Orlando FL ──
    // ⛔ GATE (revival wave 2026-08-22): full data set (EDCO_STAGES /
    // EDCO_ARTISTS / EDCO_AMENITIES) is staged below; DATES CORRECTED vs
    // the June preview stub, which carried "Nov 13–15, 2026" — the
    // official dates per the Insomniac press release (2026-06-23) and
    // orlando.edc.com are NOV 6–8, 2026. Day-by-day lineup is REAL
    // (108 acts, official site day filters); set times, per-artist stage
    // assignments, and the official 2026 map are NOT published yet
    // (checked 2026-08-22; Insomniac drops them in the EDC app ~1-2
    // weeks out). Flip `available: true` ONLY after the flip session
    // replaces times/stages/map.
    //
    // THE OFFICIAL 2026 MAP IS IN (2026-10-29): the plate, every stage and
    // amenity x/y and the five gpsAnchors come from the official Festival Map
    // page (orlando.edc.com/guide/map/) — see the block comments below. The
    // flip session now owns only per-artist stage + set times from the
    // official schedule, in one import for all 108 acts.
    config: {
      id:        "edc-orlando-2026",
      // Where the lineup rows came from (the SOURCE note above), as data so the
      // public /f/ page can cite it. observedAt = the date it was read.
      lineupSource: { url: "https://orlando.edc.com/lineup/", observedAt: "2026-11-04", official: true },
      // Each night is its own page; dayUrls lets a set cite the page that prints it.
      scheduleSource: { url: "https://orlando.edc.com/lineup/set-times/day-1/", observedAt: "2026-11-04", official: true,
        dayUrls: { 1: "https://orlando.edc.com/lineup/set-times/day-1/", 2: "https://orlando.edc.com/lineup/set-times/day-2/", 3: "https://orlando.edc.com/lineup/set-times/day-3/" } },
      name:      "EDC Orlando 2026",
      shortName: "EDC Orlando",
      brand:     "EDC",
      tagline:   "Three nights under the kinetic Florida sky",
      location:  "Tinker Field · Orlando, FL",
      locationShort: "Tinker Field",
      dates:     "Nov 6–8, 2026",
      year:      2026,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#FF0100", accent2: "#ED3895", source: { url: "https://orlando.edc.com/wp-content/assets/css/edc-orlando.min.css?ver=2.2.41", observedAt: "2026-10-09", seenAs: "Site stylesheet: `.custom-form button, .global-footer button { background-color:#ff0100 }`, `.button--outline` border, lineup/nav/tab hover `color:#ff0100` (8 uses); base links stay the shared EDC pink `a { color:#ed3895 }` (7 uses).", confidence: "medium" }, note: "No <meta theme-color>; the Orlando sheet overrides the shared EDC theme's buttons and hover states to red #ff0100 while leaving link text pink, so red is the edition-specific accent but the sheet is split between the two." },
      // Five published stages; "Schedule TBA" below is an app placeholder, not a sixth stage.
      officialStages: ["Kinetic Field", "Circuit Grounds", "Neon Garden", "Stereo Bloom", "CASA BACARDÍ"],
      officialEvent: {
        id: 523210, url: "https://orlando.electricdaisycarnival.com/",
        website: "https://orlando.edc.com/",
        tickets: "https://edcorlando.frontgatetickets.com/",
        observedAt: "2026-09-10",
      },
      // NOTE: Nov 6-8 is AFTER US DST ends (Nov 1) — Orlando is EST (UTC-5).
      startMs: Date.UTC(2026, 10, 6, 21, 0, 0), // Nov 6 16:00 EST gates
      endMs:   Date.UTC(2026, 10, 9, 5, 0, 0),  // Nov 9 00:00 EST Sunday close
      tz:      "America/New_York",
      tzAbbr:  "EST",
      utcOffsetHours: -5,
      dayDates: {
        1: { y: 2026, m: 10, d: 6, name: "Friday",   short: "FRI", midnightUtc: Date.UTC(2026, 10, 6, 5, 0, 0) },
        2: { y: 2026, m: 10, d: 7, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2026, 10, 7, 5, 0, 0) },
        3: { y: 2026, m: 10, d: 8, name: "Sunday",   short: "SUN", midnightUtc: Date.UTC(2026, 10, 8, 5, 0, 0) },
      },
      // Early-Nov Orlando approximates (theme guidance only): sunrise
      // ~06:38 / sunset ~17:35 EST, drifting ~1 min/day. Not load-bearing.
      sunTimes: {
        1: { rise: "06:38", set: "17:35" },
        2: { rise: "06:39", set: "17:34" },
        3: { rise: "06:40", set: "17:33" },
      },
      // Grounds centroid, taken 2026-09-06 as the midpoint of four edges:
      // Church St 28.54022 N / SR-408 + W Anderson ~28.5363 S / a west edge
      // at -81.40353 / S Nashville -81.39935 E. That comment called the west
      // edge "S Tampa"; it is not. Checked 2026-09-30 against OpenStreetMap:
      // Tampa Avenue runs at -81.40549 (Church x Tampa 28.54014, -81.40549),
      // and -81.40353 falls inside the stadium's footprint (-81.40393 to
      // -81.40157). The centroid value is kept as it was (founder ruling on
      // #262, 2026-09-30: fix the comment). With Tampa as the west edge the
      // midpoint would sit about 95 m further west. It is not an input to the
      // map's affine, which reads only the first three anchors and their pins.
      // It replaced a Nominatim "Tinker Field Plaza" hit 378 m west of the
      // grounds. onSiteRadiusMi 0.6 clears every anchor with room to spare.
      gps: { lat: 28.53826, lng: -81.40144, onSiteRadiusMi: 0.6 },
      // HISTORY, superseded 2026-10-29 by the 2026 fit further down.
      // Anchors MEASURED 2026-09-06, replacing five venue-centroid offsets
      // that were 170–481 m from the real stage positions. Method: the
      // official EDCO 2025 map (Insomniac; north-up, real street frame)
      // georeferenced onto Esri World Imagery Wayback 2025-09-25 = State of
      // Florida / Orange County orthos, captured 2024-04-25 at 0.08 m/px,
      // via a 7-point least-squares affine on fixed features (Church/Tampa,
      // Tampa/408, Anderson/Nashville, 4 stadium corners). Fit residuals
      // 22–96 m, which is the stylized art's own error, not the ortho's.
      //
      // src is "poster" for ALL FIVE and that is deliberate: these are reads
      // off map ART, not surveyed features, so under the v260 taxonomy they
      // are not evidence. Registration stays unsourced and every distance
      // readout stays withheld — see the distance-readout gate. Do not
      // promote any of these to "osm"/"crowd" without a real measurement.
      //
      // neon/stereo/bacardi were SNAPPED to the festival polygon where the
      // raw fit landed outside the fence. The snap distances below are
      // calculated from the two recorded coordinate sets (raw fit to shipped
      // anchor). Corrected 2026-09-30: this comment used to say ~85 m, ~85 m
      // and ~40 m, and that each snap was inside the art's own 22–96 m
      // residual envelope. neon and stereo are NOT inside it. Raw pre-snap
      // fits, for the record:
      //   kinetic 28.537000,-81.400398 (unsnapped)
      //   circuit 28.539991,-81.402186 (unsnapped)
      //   neon    28.539542,-81.397451 → snapped 118.9 m SW into the practice field
      //   stereo  28.536498,-81.403728 → snapped 108.1 m NE, east of Tampa
      //   bacardi 28.535902,-81.402559 → snapped 78.9 m N of SR-408
      //
      // ⚠ The old note claiming `stereo` was "56.9 grid units off the
      // kinetic/circuit/neon affine" and `bacardi` 13.0 is GONE, not merely
      // stale: it measured the centroid-offset artifact, never a real layout
      // signal. The five stages are internally consistent once measured.
      //
      // THE 2026 FIT (2026-10-29). Every anchor is re-fitted on the official
      // 2026 plate, all five together with the x/y in EDCO_STAGES (the two are
      // derived together, never separately). Four street intersections the
      // 2026 art draws, each read on the plate and matched to OpenStreetMap,
      // least squares with scripts/georef-map.mjs. The points and their
      // sources are map-sources/edco-map-2026-control-points.json; re-run
      //   node scripts/georef-map.mjs fit map-sources/edco-map-2026-control-points.json
      // Residuals 7-12 m (rms 9.5). Each anchor is that fit applied to its
      // stage's measured pin (scripts/build-edco-map-2026.mjs).
      //
      // Why every anchor moved, not only the ones the 2026 layout moved: the
      // #73 values above were fitted on other art and against a west edge
      // that is not Tampa Avenue, and they disagree with this fit by 18 m
      // (neon) to 240 m (circuit; #73 put it inside the stadium's east half).
      // Two checks side with the new fit: the stadium, which the art draws and
      // the fit does not use, lands 11 m from OpenStreetMap's stadium centre;
      // and #262's independent street-corner fit on the 2025 art put kinetic,
      // circuit and neon within 2-21 m of these.
      //
      // basis: every anchor here is a POSTER READ off the official 2026 map
      // art, never surveyed. src stays "poster": a small residual does not
      // promote an anchor. The basis string is DATA so a gate can read it, and
      // detectCurrentArtist (chrome.jsx) refuses any non-evidence anchor, so
      // none of these five can trigger GPS auto-attend. Distances and walk
      // minutes stay withheld.
      gpsAnchors: [
        { stageId: "kinetic", lat: 28.536981, lng: -81.400040, src: "poster", basis: "poster-read, 2026 art, unsurveyed" }, // the diagonal stage, SE field, N of W Anderson
        { stageId: "circuit", lat: 28.539796, lng: -81.404655, src: "poster", basis: "poster-read, 2026 art, unsurveyed" }, // Tinker Field on W Church St, between Tampa Ave and the stadium
        { stageId: "neon",    lat: 28.539150, lng: -81.398575, src: "poster", basis: "poster-read, 2026 art, unsurveyed" }, // practice field EAST of Nashville Ave
        { stageId: "stereo",  lat: 28.536714, lng: -81.404781, src: "poster", basis: "poster-read, 2026 art, unsurveyed" }, // SW corner, E of Tampa Ave
        { stageId: "bacardi", lat: 28.535824, lng: -81.402511, src: "poster", basis: "poster-read, 2026 art, unsurveyed" }, // N of SR-408 (low confidence: the art draws a medallion, no stage)
      ],
      mainStageId: "kinetic",
      // edco-tinker-2026.webp = the official EDC Orlando 2026 festival map
      // (edco_2026_de_festival_map_1080x1350_r02.png, sha256 4d0196f6…): map
      // art cropped out from under the title block and above the legend, then
      // padded to a square, never scaled. Built by
      // scripts/build-edco-map-2026.mjs from the unedited source in
      // map-sources/. It replaces a generated placeholder.
      mapImage: "edco-tinker-2026.webp",
      // The same art fitted to the ground by its own street ties (not stage
      // anchors): scripts/build-geo-plate.py over map-sources/edc-orlando-2026-geo-ties.json.
      // The real map lays this plate down at its bounds; stages stay pending.
      mapGeoref: { image: "geo-maps/edc-orlando-2026.webp", bounds: [-81.4059882, 28.5347911, -81.397489, 28.5411997], model: "affine",
                   ties: "map-sources/edc-orlando-2026-geo-ties.json", rmsM: 9.5, looRmsM: 41.3 },
      mapStyle: "image-overlay",
      mapTheme: "park",
      weatherEndpoint: "https://api.weather.gov/points/28.54,-81.41",
      setTimesProvisional: false,
    },
    // OPEN since 2026-11-04: the official 2026 set times are out
    // (orlando.edc.com/lineup/set-times/day-1..3, 133 sets), imported into
    // EDCO_SCHEDULE in this same change, as the 2026-10-29 ruling requires
    // ("2026 map only, no waiver, and it stays closed until the official 2026
    // set times are out"). The map is the official 2026 map only. Its
    // registration is still poster-class (no OSM polygon matches the fence,
    // so it carries no footprint), so verify reports it unsourced and blind.
    // That is excused by a dated waiver in verify.mjs REGISTRATION_WAIVERS
    // (expires 2026-12-01). It overrides the "no waiver" line for this
    // festival only, because no satellite capture of an EDC build exists.
    // Distance readouts and GPS auto-attend stay off: the anchors are poster
    // reads.
    available: true,
    accent:    "#22c55e",
    emoji:     "🌴",
    region:    "North America",
  },
  {
    // ── Tomorrowland 2027 — De Schorre, Boom BE ──
    // ROLLED 2026-08-27 from tomorrowland-2026 (that edition ran Jul 17–19 &
    // 24–26 and never flipped). Always a registry-only preview entry — no
    // data layer to strip.
    //
    // Official 2027 dates (read 2026-12-04 on tomorrowland.com): "A new
    // Tomorrowland Belgium chapter awaits... July 16–18 and July 23–25, 2027";
    // pre-registration opened Dec 2. No 2027 lineup yet.
    config: {
      id:        "tomorrowland-2027",
      // The Belgium edition's own site, linked from tomorrowland.com (whose
      // 2027 news is Tomorrowland Brasil); client-rendered, so its text could
      // not be read automatically. Checked reachable 2026-09-24.
      officialEvent: { website: "https://www.tomorrowland.com/", observedAt: "2026-12-04" },
      name:      "Tomorrowland 2027",
      shortName: "Tomorrowland",
      brand:     "Tomorrowland",
      tagline:   "We are one",
      location:  "De Schorre · Boom, Belgium",
      dates:     "Jul 16–18 & 23–25, 2027",
      year:      2027,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#73123A", accent2: "#D63A76", source: { url: "https://belgium.tomorrowland.com/_next/static/css/310ad92fa7d6d932.css", observedAt: "2026-10-09", seenAs: "Site stylesheet custom property `[data-theme=belgium] { --theme-color:335,73%,26% }` (HSL triplet, converted to hex #73123a); the legacy fallback sheet tml-fallback-2.x.css styles its buttons/bar with a magenta gradient #d63a76 -> #9a0b44 -> #8c0038.", confidence: "medium" }, note: "The <meta theme-color> is plain #000000 and the Next.js chunks define eight different per-section `--accent-1-base` values, so the Belgium theme's own `--theme-color` token is the one site-wide accent; the hex is a conversion of an HSL token, not a literal." },
    },
    available: false,
    accent:    "#fbbf24",
    emoji:     "🍄",
    region:    "Europe",
  },
  {
    config: {
      id:        "acl-2026",
      officialEvent: { website: "https://www.aclfestival.com/", observedAt: "2026-11-11" },
      // The ACL_ARTISTS header: official posters on aclfestival.com/schedule,
      // refreshed September 30 2026.
      scheduleSource: { url: "https://www.aclfestival.com/schedule", observedAt: "2026-09-30", official: true },
      name:      "Austin City Limits 2026",
      shortName: "ACL 2026",
      brand:     "ACL",
      tagline:   "Two weekends in Zilker Park",
      location:  "Zilker Park · Austin, TX",
      locationShort: "Zilker Park",
      dates:     "Oct 2–4 & 9–11, 2026",
      year:      2026,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#F03250", source: { url: "https://cdn.prod.website-files.com/67456b412d0e4219d58ef6c2/css/acl-2026.shared.26bfb3548.min.css", observedAt: "2026-10-09", seenAs: "Site stylesheet custom properties: `--swatches--red:#f03250`, `--button-color--primary:var(--swatches--red)`, `--link-color--default:var(--swatches--red)`; hover `--button-color--primary-hover:#f34b66`, `--link-color--hover:#f34b66`.", confidence: "high" }, note: "No <meta theme-color>, but the Webflow sheet names a primary button colour and default link colour and both resolve to the red swatch #f03250." },
      startMs: Date.UTC(2026, 9, 2, 17, 0, 0),
      endMs:   Date.UTC(2026, 9, 12, 5, 0, 0),
      weekendStartMs: {
        W1: Date.UTC(2026, 9, 2, 17, 0, 0),
        W2: Date.UTC(2026, 9, 9, 17, 0, 0),
      },
      // Lineup reveal AND on-sale both landed Tue May 5 2026 (teased Apr 30).
      // Day granularity is all the reporting gives, so this is local midnight
      // — not a fabricated clock time. Drives the Festival Clock's sky fill.
      // cbsaustin.com/news/local/acl-music-festival-to-announce-lineup-drop-tickets-next-week
      lineupAnnouncedMs: Date.UTC(2026, 4, 5, 5, 0, 0),
      tz:      "America/Chicago",
      tzAbbr:  "CDT",
      utcOffsetHours: -5,
      dayDates: {
        1: { y: 2026, m: 9, d: 2, name: "Friday",   short: "FRI",
             midnightUtc: Date.UTC(2026, 9, 2, 5, 0, 0) },
        2: { y: 2026, m: 9, d: 3, name: "Saturday", short: "SAT",
             midnightUtc: Date.UTC(2026, 9, 3, 5, 0, 0) },
        3: { y: 2026, m: 9, d: 4, name: "Sunday",   short: "SUN",
             midnightUtc: Date.UTC(2026, 9, 4, 5, 0, 0) },
      },
      sunTimes: {
        1: { rise: "07:19", set: "19:09" },
        2: { rise: "07:20", set: "19:08" },
        3: { rise: "07:21", set: "19:07" },
      },
      // Centre = the centroid of the three satellite-measured anchors below
      // (amex, miller, tmobile; Esri Wayback 2024-11-18 at z19), so the
      // on-site radius covers every measured stage: 431 m to the farthest
      // (amex). The old centre (30.2630, -97.7730) sat south-west of the
      // grounds, 616–1049 m from them, so a real fix at AMEX or Miller Lite
      // read OFF-SITE and the real map opened off the park (#313 item 8, #314).
      gps: { lat: 30.268090, lng: -97.767611, onSiteRadiusMi: 0.4 },
      // ⚠ GPS anchors for Zilker Park — RE-SURVEYED 2026-09-06.
      //
      // The old trio (amex/miller/beatbox) was read off the ACL patron map
      // overlaid on satellite imagery. That poster is not affine-consistent —
      // its local scale wanders between 5.8 and 11.3 m per grid unit — so no
      // single affine could ever register it, which is why derivations off the
      // old basis landed in Lady Bird Lake (titos) and on the Barton Springs
      // Rd bridge (beatbox). Re-measured, the old anchors were 448–539 m out.
      //
      // The three below are SATELLITE measurements: Esri World Imagery
      // Wayback, read at z=19 (~0.26 m/px) against the tile grid. Not poster
      // reads. ⚠ "2024-11-18" here and below is the Wayback RELEASE, not the
      // capture: Esri's metadata for every release since 2024-06-27 gives
      // Zilker's imagery as Nearmap 7.5 cm, captured 2023-10-08, i.e. ACL
      // 2023 weekend-one Sunday (stage roofs, FOH towers, crowds all visible).
      // Stage identities are therefore read against the 2023 patron map
      // (2023 Honda = 2026 T-Mobile footprint; 2023 T-Mobile = the grove).
      // src "osm" is the historical label for these satellite reads.
      gpsAnchors: [
        // Calibrated basis — do NOT reorder; _solveMapAffine() (map.jsx)
        // reads only the first three.
        { stageId: "amex",    lat: 30.267233, lng: -97.763236, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        { stageId: "miller",  lat: 30.269017, lng: -97.769316, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        { stageId: "tmobile", lat: 30.268021, lng: -97.770282, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        // Independent evidence, NOT in the basis: the grove-footprint stage
        // structure, measured on the same Esri Wayback 2024-11-18 capture at
        // z19. The official patron maps run that footprint T-Mobile (2024) ->
        // Lady Bird (2025) -> Snapchat (2026), so the 2024 capture's structure
        // is the stage the 2026 lineup brands Snapchat. First read by the
        // 2026-09-06 desk survey (as "ladybird"); re-anchored to snapchat
        // 2026-10-18 after the 2024/2025 archived patron maps settled the
        // footprint. Centre of the main stage roof.
        { stageId: "snapchat", lat: 30.266712, lng: -97.766540, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        // Tito's, BMI and BEATBOX — measured 2026-11-12 on the same capture
        // (Nearmap 2023-10-08, Wayback release 2026-10-29) at z20-21, each at
        // the centre of the stage roof, identified by roof + front barricade
        // + FOH position + cable run, and named by footprint against the
        // official "MUSIC FEST 2023 MAP" (third-party mirror:
        // https://dulljack.blogspot.com/2023/09/acl-2023-map.html; the same art
        // is in the Internet Archive's 2023 capture of support.aclfestival.com
        // attachment 20003152073748, sha256 a9a126c5…). The official support
        // links now 301 to the help homepage (help.aclfestival.com), so they
        // can't be checked live. The 2026 map (map-sources/
        // acl-map-2026-source.png, sha256 83a95f15…) puts the same stage in the
        // same place relative to the park:
        //   titos   — NE lake edge, west of the Cabanas, facing SW (2023 and
        //             2026 both "Tito's").
        //   bmi     — SW, beside the West VIP lounge (2026 "VIP Grove West" /
        //             Bungalows) above the Barton Springs West entrance; a
        //             cable cover runs from the stage front to a two-box FOH.
        //             ~150 m WEST of the old derived point (30.266404,
        //             -97.767698) dropped 2026-09-23.
        //   beatbox — the south lobe by William Barton Dr; 2023 billed this
        //             footprint "IHG Hotels & Resorts". Roof faces east to a
        //             square FOH.
        // Stages are rebuilt every year: ALL SEVEN ACL anchors are 2023
        // positions taken to hold for 2026, and each carries `assumed` saying
        // so. Each roof is named against the 2023 map (the imagery's year),
        // then carried to the 2026 stage on the same footprint. Names do move
        // between footprints (2023 Honda -> 2026 T-Mobile, 2023 T-Mobile ->
        // 2026 Snapchat); Tito's, BMI and BEATBOX (2023 "IHG") kept theirs.
        // These are 2023 imagery measurements assumed for 2026, not a 2026
        // survey. Proof packet with both maps: PR #460.
        // A crowdAnchors entry for the same stage (measured from 2026 photos)
        // overrides it in resolvedStageAnchors(); test-acl-map-2026 pins that
        // override.
        { stageId: "titos",   lat: 30.267785, lng: -97.765064, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        { stageId: "bmi",     lat: 30.266537, lng: -97.769236, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        { stageId: "beatbox", lat: 30.265399, lng: -97.768634, src: "osm", assumed: "satellite 2023, assumed for 2026" },
        //
        // History of the three anchors above (kept so nobody re-derives them):
        // `bmi` was dropped 2026-09-23 (founder ruling) as derived arithmetic
        // through the basis against the 2025 art, 57 m from the 2026 fit;
        // `titos` + `beatbox` were deleted 2026-09-05 because new-affine
        // derivations off the poster put them in the lake and on a road
        // bridge. Neither problem applies to a satellite read of the stage
        // itself, which is what replaced them on 2026-11-12. Never derive a
        // stage's world position from the poster.
        //
        // `snapchat`: ANCHORED 2026-10-18 (see above), so no longer in this
        // list. The 2026 patron map places it on the art by The Grove; the
        // world anchor is the satellite measurement of that footprint's
        // stage structure, not a poster read — the poster stays art-only.
        //
        // `ladybird` / `bonus`: not stages in the current app model. Bonus
        // Tracks now has September 30 programming in its separate readiness
        // collection, without a surveyed GPS anchor. They showed
        // up as anchor targets in the 2026-09-06 desk survey, and `ladybird`
        // is where that survey's "independent 34 m cross-check" lived — a real
        // measurement against a stage this lineup does not have, so it cannot
        // carry ACL's case then. Settled 2026-10-18: the archived 2024 and
        // 2025 patron maps show the same grove footprint (T-Mobile 2024,
        // Lady Bird 2025, Snapchat 2026), so that survey's structure
        // measurement is Snapchat's anchor and the registration waiver is
        // gone.
        // ⚠ For whoever reconciles this next: the comment replaced here (dated
        // 2026-09-04) recorded both as real park stages with zero programmed
        // sets, while Instinct records `ladybird` as 2024-only and `bonus` as
        // a label borrowed from the Lollapalooza module. The two accounts
        // disagree; the action is identical either way.
      ],
      // Was "honda", which this pass deletes. amex is the app's own biggest
      // stage (size 1.7, "headliners close here every night") and the 2026
      // grid agrees — Charli XCX, Rüfüs Du Sol and Twenty One Pilots close it.
      mainStageId: "amex",
      // acl-park-2026.webp = the official ACL 2026 patron map
      // (ACL26_Patron.Map_Horizontal_09.21.png, sha256 83a95f15…), legend
      // panel cropped off and padded to a square, never scaled or stretched,
      // so the whole park shows (T-Mobile to AMEX) and stage x/y map
      // directly. Built by scripts/build-acl-map-2026.mjs from the unedited
      // source in map-sources/.
      mapImage: "acl-park-2026.webp",
      // The same art bent onto Zilker Park by a thin-plate fit pinned at every
      // measured road, path and shoreline tie (Jake, 2026-11-12: "I think we can make it work with event map over the location it's being held at").
      // The art is out of proportion, ~52 m between ties: an APPROXIMATE fit,
      // labelled so. scripts/build-geo-plate.py over map-sources/acl-2026-geo-ties.json.
      mapGeoref: { image: "geo-maps/acl-2026.webp", bounds: [-97.7722556, 30.2628479, -97.7612848, 30.2704815], model: "tps",
                   ties: "map-sources/acl-2026-geo-ties.json", rmsM: 51.6, looRmsM: 51.6, approximate: true },

      // The festival's OWN map page, linked (never embedded) by the /f/ page:
      // official publication is provenance, not reuse rights. mapYear is the
      // year of the map the page showed when checked. 2026, read 2026-09-25 through the help centre's JSON API
      // (/api/v2/help_center/en-us/articles/4405399774484.json; the HTML page answers automated reads with a
      // Cloudflare 403): the article, edited 2026-09-23T16:31Z, is headed "2026 Festival Map" and embeds one
      // image, ACL26_Patron.Map_Horizontal_09.22.png (attachment 53859674183572, Last-Modified 2026-09-23
      // 16:31:03Z). The image itself prints no year; it prints "25 YEARS", which is 2026 (first festival 2002).
      // Link only: the in-app ACL map stays blind under the registration waiver until 2026-10-19.
      mapSource: { url: "https://support.aclfestival.com/hc/en-us/articles/4405399774484-Festival-Map", observedAt: "2026-09-25", mapYear: 2026 },
      mapStyle: "image-overlay",
      mapTheme: "park",
      weatherEndpoint: "https://api.weather.gov/points/30.26,-97.77",
    },
    available: true,
    accent:    "#e85d2e",
    emoji:     "🤠",
    region:    "North America",
  },
  // coachella-2027 is a festival module now: data/festivals/coachella-2027.js
  // (registered through _WAVE1_IDS below). Never re-add a stub here.
  // ── Registry stubs from #113 (Tiers 2–3): dates + venue ONLY ──
  // No lineup, no stages, no module. Every fact below was re-read on the
  // festival's OWN site on 2026-09-10. ⚠ All three Insomniac lineup pages
  // checked (EDC Mexico, BW SoCal, BW Gorge) carry a 2027 page TITLE over
  // the 2026 LINEUP — a scraper that trusts the title ships last year's acts.
  // Scaffold each one from its own lineup page only after that page says 2027.
  // edc-mexico-2027 is a festival module now: data/festivals/edc-mexico-2027.js.
  // Re-read 2026-11-24, its page flipped the other way: the day lists are dated
  // Feb 19-21, 2027 while the <title> still says 2026. Trust the dated lists,
  // never the title. BW SoCal's list still matches its 2026 bill (129 of 139).
  {
    // SOURCE socal.beyondwonderland.com: "March 26+27, 2027". /hours-and-info/:
    // "NOS Events Center, 689 S. E St, San Bernardino, CA 92408", hours TBA,
    // 18+. Artists not announced (/lineup/ is headed "2026 Lineup").
    config: {
      id:        "beyond-wonderland-socal-2027",
      name:      "Beyond Wonderland SoCal 2027",
      shortName: "Beyond SoCal",
      brand:     "Beyond Wonderland",
      tagline:   "Two days at NOS Events Center",
      location:  "NOS Events Center · San Bernardino, CA",
      locationShort: "NOS Events Center",
      dates:     "Mar 26–27, 2027",
      year:      2027,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#00BABC", accent2: "#FBD34D", source: { url: "https://socal.beyondwonderland.com/wp-content/assets/css/pnw-socal-beyond.min.css?ver=2.2.41", observedAt: "2026-10-09", seenAs: "background-color of the site's primary button rules (.custom-form .button, .global-footer button, .layout-ticketButton-blocks .button; hover #008c8e) and .lineup a:hover; most-used non-grey hex in the site's own stylesheet (8 of 27)", confidence: "medium" }, note: "No theme-color meta (only WP admin defaults); the site-specific stylesheet linked from the homepage paints every CTA/button teal #00babc, while the 2027 homepage's inline hero typography uses gold #fbd34d with a purple #4b1b6b stroke (key-art, not UI chrome)." },
      officialEvent: { id: 550731, url: "https://www.insomniac.com/events/beyond-wonderland-southern-california-2027-2027-03-26-san-bernardino-ca/", website: "https://socal.beyondwonderland.com/", tickets: "https://beyondsocal.frontgatetickets.com/", observedAt: "2026-09-10" },
    },
    available: false,
    accent:    "#c084fc",
    emoji:     "🐇",
    region:    "North America",
  },
  {
    // SOURCE Insomniac's press release: the festival days are "Saturday, June
    // 26 and Sunday, June 27, 2027" — those two ship. pnw.beyondwonderland.com
    // bills "June 25+26+27, 2027" because June 25 is camping arrival (camping
    // passes cover the weekend); it is not a festival day, so it is not in
    // `dates` (ruled 2026-09-10). /hours-and-info/ still
    // carries 2026 hours; its venue line is "Gorge Amphitheatre, 754 Silica Rd
    // NW, George, WA 98848". Artists not announced (/lineup/ is the 2026 list).
    config: {
      id:        "beyond-wonderland-gorge-2027",
      name:      "Beyond Wonderland at The Gorge 2027",
      shortName: "Beyond Gorge",
      brand:     "Beyond Wonderland",
      tagline:   "A camping weekend at The Gorge",
      location:  "Gorge Amphitheatre · George, WA",
      locationShort: "Gorge Amphitheatre",
      dates:     "Jun 26–27, 2027",
      year:      2027,
      // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
      print: { accent: "#00BABC", accent2: "#FBD34D", source: { url: "https://pnw.beyondwonderland.com/wp-content/assets/css/pnw-socal-beyond.min.css?ver=2.2.41", observedAt: "2026-10-09", seenAs: "background-color of the primary button rules (.custom-form .button, .global-footer button, .layout-ticketButton-blocks .button; hover #008c8e) and .lineup a:hover; PNW's stylesheet is byte-identical to SoCal's (cmp)", confidence: "medium" }, note: "No theme-color meta; the shared pnw-socal-beyond.min.css is byte-identical across both Beyond sites and paints every CTA teal #00babc, with the same inline gold #fbd34d / purple #4b1b6b 2027 hero typography as SoCal." },
      officialStages: ["Queen's Valley", "Mad Hatter's Castle", "Caterpillar's Garden"],
      officialEvent: { id: 566426, url: "https://www.insomniac.com/events/beyond-wonderland-at-the-gorge-2027-2027-06-26-george-wa/", website: "https://pnw.beyondwonderland.com/", tickets: "https://beyondpnw.frontgatetickets.com/", observedAt: "2026-09-10" },
    },
    available: false,
    accent:    "#2dd4bf",
    emoji:     "🏔️",
    region:    "North America",
  },
];

// Read the user's chosen festival from localStorage. Defaults to the
// first registered festival. Switching festivals reloads the page so
// the new FESTIVAL_CONFIG takes effect cleanly.
// A stored pick keeps working for a week past the festival's end — that is
// the window where someone is still tagging photos and re-watching the
// weekend, and yanking the app to the next event mid-recap would be worse
// than showing a finished festival. After that, move on.
const _FESTIVAL_STALE_MS = 7 * 24 * 60 * 60 * 1000;

// Which festival should a fresh install open on?
//
// This used to be `FESTIVALS_REGISTRY[0]`, which is registry ORDER, not time:
// entry 0 is edc-lv-2026, and it ended in May. Every fresh install after that
// rooted on a finished festival, so onboarding greeted new users with
// "Built for EDC Las Vegas 2026" and a lineup that already happened.
//
// Ordering is by date, but the candidate set is `available` ONLY. The two
// nearest events today are lost-lands (18d) and edc-orlando (69d) and BOTH
// are gated — a pure nearest-by-date pick would select one and effectively
// flip it, which AGENTS.md §4 says only its own PR may do.
//
// Entries with no startMs/endMs (a registry stub that carries a `dates` string but
// no timestamps; "Dates TBA" entries carry neither) are not comparable and
// are skipped rather than sorted as 0 — treating a missing date as the epoch
// would rank an unannounced festival ahead of every real one.
function _resolveDefaultFestivalId(now) {
  const open = FESTIVALS_REGISTRY.filter(f => f && f.available && f.config && f.config.id);
  // A festival whose set times are not published yet is OPENABLE (founder
  // call 2026-09-15: show the lineup, don't hold the festival back) but must
  // never WIN the default. Dropping a first-time user onto a lineup with no
  // times, ahead of a festival that has a real schedule, would make the app
  // worse for a change that was only ever about access. Prefer a published
  // schedule; fall back to the pending ones only if that is all there is.
  const avail = open.some(f => !f.scheduleTBA) ? open.filter(f => !f.scheduleTBA) : open;
  if (!avail.length) return FESTIVALS_REGISTRY[0].config.id;
  const dated = avail.filter(f =>
    typeof f.config.startMs === "number" && typeof f.config.endMs === "number");
  if (!dated.length) return avail[0].config.id;

  // In progress wins outright — you are AT it.
  const live = dated
    .filter(f => now >= f.config.startMs && now <= f.config.endMs)
    .sort((a, b) => a.config.startMs - b.config.startMs);
  if (live.length) return live[0].config.id;

  // Otherwise the soonest one still ahead.
  const upcoming = dated
    .filter(f => f.config.startMs > now)
    .sort((a, b) => a.config.startMs - b.config.startMs);
  if (upcoming.length) return upcoming[0].config.id;

  // Nothing ahead: the most RECENTLY ended, which is the one whose photos are
  // still on the phone. Registry order would have picked an arbitrary entry.
  return dated.slice().sort((a, b) => b.config.endMs - a.config.endMs)[0].config.id;
}

// The registry's VISIBLE `dates` string → { start, end } as "YYYY-MM-DD", or
// null. One parser for the /f/ pages (gen-festival-pages.mjs, which explains
// why pages read `dates` and not startMs/endMs) and the festival switcher.
// Handles "Sep 18–20, 2026" and "Oct 2–4 & 9–11, 2026". A span that crosses a
// month or a year names both ends in full ("Dec 31, 2026 – Jan 1, 2027",
// Countdown NYE); without that branch it parsed as NO DATES (#109). A span
// that crosses a month inside one year may print the year once ("Jul 30 –
// Aug 1, 2027", VELD); a span printed that way whose end month comes first
// would cross a year, so it is ambiguous and parses as nothing. Anything
// else falls back to dayDates.
function _festivalEventDates(cfg) {
  const MONTHS = { Jan:1, Feb:2, Mar:3, Apr:4, May:5, Jun:6, Jul:7, Aug:8, Sep:9, Oct:10, Nov:11, Dec:12 };
  const ymd = (mon, d, y) => `${y}-${String(MONTHS[mon]).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const m = /^([A-Z][a-z]{2}) (\d+)[–-](\d+)(?: & (\d+)[–-](\d+))?, (\d{4})$/.exec(cfg.dates || "");
  if (m) return { start: ymd(m[1], m[2], m[6]), end: ymd(m[1], m[5] || m[3], m[6]) };
  const x = /^([A-Z][a-z]{2}) (\d+), (\d{4}) [–-] ([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (x && MONTHS[x[1]] && MONTHS[x[4]]) return { start: ymd(x[1], x[2], x[3]), end: ymd(x[4], x[5], x[6]) };
  const xm = /^([A-Z][a-z]{2}) (\d+) ?[–-] ?([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (xm && MONTHS[xm[1]] && MONTHS[xm[3]] && MONTHS[xm[1]] < MONTHS[xm[3]]) return { start: ymd(xm[1], xm[2], xm[5]), end: ymd(xm[3], xm[4], xm[5]) };
  // One-night events print one date ("Apr 3, 2027").
  const one = /^([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (one && MONTHS[one[1]]) return { start: ymd(one[1], one[2], one[3]), end: ymd(one[1], one[2], one[3]) };
  const dd = cfg.dayDates && Object.values(cfg.dayDates);
  if (dd && dd.length) {
    const f = (d) => `${d.y}-${String(d.m + 1).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    return { start: f(dd[0]), end: f(dd[dd.length - 1]) };
  }
  return null;
}

// Whole calendar days from the viewer's today to a festival's first printed
// day: 0 = starts today, 1 = tomorrow, null = no dates. Every "In N days"
// label counts with this (board W02). startMs cannot be the input: it is gates
// where a festival published hours (Tomorrowland Thailand, 13:00 ICT) and
// local midnight where it did not (DWP), so subtracting it put two festivals
// with the same printed dates a day apart. Same rule as the static /f/ pages'
// "N days to go": the printed date against the viewer's own calendar.
function _calendarDaysUntil(ymd, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || "")) return null;
  const [y, m, d] = ymd.split("-").map(Number);
  const t = new Date(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
}
function _festivalDaysToGo(cfg, now) {
  const ev = cfg ? _festivalEventDates(cfg) : null;
  return ev ? _calendarDaysUntil(ev.start, now) : null;
}

// A festival's window for ordering: its real startMs/endMs when it has both,
// else whole UTC days from its printed `dates` (a 2027 stub announces dates
// long before gate times exist). null = dates TBA, never sorted as epoch 0.
function _festivalWindow(c) {
  if (!c) return null;
  if (typeof c.startMs === "number" && typeof c.endMs === "number") return { startMs: c.startMs, endMs: c.endMs };
  const ev = _festivalEventDates(c);
  if (!ev) return null;
  const day = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return { startMs: day(ev.start), endMs: day(ev.end) + 86400000 - 1 };
}

// Festival switcher order (Jake 2026-09-13): live first, then upcoming
// (soonest first), then dates TBA (registry order), then ended last (most
// recently ended first).
// The local midnights a festival actually runs on: its dayDates, plus a copy
// of them per later weekend when weekendStartMs says the days repeat (ACL's
// dayDates describe weekend one only). Sorted; [] without dayDates.
function _festivalEventDays(c) {
  const base = (c && c.dayDates ? Object.values(c.dayDates) : [])
    .map(d => (typeof d.midnightUtc === "number" ? d.midnightUtc : Date.UTC(d.y, d.m, d.d)))
    .filter(x => typeof x === "number" && !isNaN(x));
  const out = new Set(base);
  for (const { shift } of festivalWeekendShifts(c)) if (shift > 0) base.forEach(x => out.add(x + shift));
  return [...out].sort((a, b) => a - b);
}
// Each weekend a festival runs and how far its days sit from the dayDates
// (which describe weekend one). A single-weekend festival gets one entry,
// { weekend: null, shift: 0 }, so callers walk the same loop either way.
function festivalWeekendShifts(c) {
  const wk = c && c.weekendStartMs;
  if (!wk || typeof wk.W1 !== "number") return [{ weekend: null, shift: 0 }];
  return Object.keys(wk).filter(k => typeof wk[k] === "number" && wk[k] - wk.W1 >= 0)
    .map(k => ({ weekend: k, shift: wk[k] - wk.W1 })).sort((a, b) => a.shift - b.shift);
}
// Does this act play on `weekend`? The one rule for every weekend filter: the
// active lineup, the retag picker and photo tagging. Untagged and "both" acts
// play every weekend; no weekend (a single-weekend festival) keeps them all.
function actPlaysWeekend(a, weekend) {
  return !weekend || !a.weekend || a.weekend === "both" || a.weekend === weekend;
}

function _festivalPhase(f, now) {
  const c = f && f.config, w = _festivalWindow(c);
  if (!w) return "tba";
  if (now > w.endMs) return "ended";
  if (now < w.startMs) return "upcoming";
  // Only an entry with real gate times can be live. A dates-only stub
  // (e.g. a two-weekend "Apr 9–18" string with no dayDates) is unbuilt, and
  // its printed span can't say which days it runs (Codex's third P2 on #183).
  if (!(typeof c.startMs === "number" && typeof c.endMs === "number")) return "upcoming";
  // Inside the startMs..endMs envelope, a festival that runs in blocks (ACL's
  // two weekends, Summerfest's three Thu–Sat runs) is live only on its event
  // days; the gap between blocks is upcoming (two Codex P2s on #183). A day
  // counts until 06:00 the next morning, for sets past midnight.
  const days = _festivalEventDays(c), H = 3600000;
  for (let i = 1; i < days.length; i++) {
    if (days[i] - days[i - 1] > 36 * H && now >= days[i - 1] + 30 * H && now < days[i]) return "upcoming";
  }
  return "live";
}

// Within a phase, order by the PRINTED date the row shows, not the window:
// Decadence's doors (Dec 30 17:00 MST) are Dec 31 00:00Z, the same instant as
// Countdown NYE's printed-only Dec 31, so an instant-only key listed Dec 31
// above Dec 30. The real instant only breaks a same-day tie.
function _sortFestivalsForSwitcher(list, now) {
  const rank = { live: 0, upcoming: 1, tba: 2, ended: 3 };
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0);
  return list
    .map((f, i) => {
      const c = f && f.config, w = _festivalWindow(c), ev = c && _festivalEventDates(c);
      return { f, i, p: _festivalPhase(f, now), w,
        s: ev ? ev.start : w && iso(w.startMs), e: ev ? ev.end : w && iso(w.endMs) };
    })
    .sort((a, b) => rank[a.p] - rank[b.p]
      || (a.p === "ended" ? cmp(b.e, a.e) || b.w.endMs - a.w.endMs
        : a.p === "tba"   ? 0
        : cmp(a.s, b.s) || a.w.startMs - b.w.startMs)
      || a.i - b.i)
    .map(x => x.f);
}

// Can this festival BE the active one? The same answer every door gives:
// open festivals for everyone, early-access (previewOnly) ones for Plus.
// The resolver used to accept `available` only, so the switcher, the landing
// and ?f= all let a subscriber pick an early-access festival, wrote the id,
// reloaded — and this resolver threw the pick away and opened the previous
// festival instead. It also needs a data set: an id with nothing to load
// would resolve and then silently render EDC.
//
// spotify.jsx (which owns _isPlusSub) loads AFTER this file and the resolver
// runs at eval time, so the bare name is not defined yet on boot; read the
// same key it reads. At runtime the function wins, so a test (or a later
// entitlement source) that replaces it is honoured.
function _plusActiveForResolver() {
  try {
    if (typeof _isPlusSub === "function") return !!_isPlusSub();
    return localStorage.getItem("plursky_plus_active") === "1";
  } catch { return false; }
}
function festivalCanBeActive(entry) {
  if (!entry || !entry.config) return false;
  if (typeof _DATA_SETS !== "undefined" && !_DATA_SETS[entry.config.id]) return false;
  return !!entry.available || (!!entry.previewOnly && _plusActiveForResolver());
}
function getActiveFestivalId() {
  const now = Date.now();
  try {
    const stored = localStorage.getItem("active_festival_id");
    const entry = stored && FESTIVALS_REGISTRY.find(f => f.config.id === stored && festivalCanBeActive(f));
    if (entry) {
      const end = entry.config.endMs;
      // An EXPLICIT pick outranks staleness, forever. Without this the switcher
      // did not work at all for any finished festival: you picked one, the page
      // reloaded, and this resolver immediately auto-advanced you off it because
      // its endMs was more than a week old. Nothing was written back, so the
      // bounce repeated on every single load — the pick could never take.
      // setActiveFestivalAndReload stamps the flag below; a stored id with no
      // flag predates it and is grandfathered as explicit, because that setter
      // has always been the only writer of active_festival_id, so the value can
      // only have come from a user tapping a festival.
      const explicit = localStorage.getItem("active_festival_explicit") !== "0";
      // Undated stored pick: honour it. We cannot call it stale without a date,
      // and it was an explicit user choice.
      if (explicit || typeof end !== "number" || now - end <= _FESTIVAL_STALE_MS) return stored;
      // Not explicit and stale — fall through and auto-advance. Deliberately NOT
      // written back: the stored key stays the user's choice, so this stays a
      // resolution rule and never silently overwrites what they picked.
    }
  } catch {}
  return _resolveDefaultFestivalId(now);
}
// opts.tab: the screen to land on inside the festival. opts.push === false
// leaves the address alone (the boot's own ?f= switch has already edited it).
function setActiveFestivalAndReload(id, opts) {
  opts = opts || {};
  // Analytics (analytics.js): the next load reports festival_opened with
  // source "switch", and the page view this pushState would log is dropped,
  // since the reload logs the real one.
  window.__plkSwitching = true;
  try { sessionStorage.setItem("plk_festival_switch", id); } catch {}
  // Screen links: the switch becomes a history entry of its own, so Back
  // returns to the screen it was made from. Written before the reload, and
  // before __plkReloading stops any further address writes for this page.
  if (opts.push !== false) {
    try {
      const q = new URLSearchParams();
      q.set("f", id);
      if (opts.tab && opts.tab !== "home") q.set("tab", opts.tab);
      if (opts.tab === "past" && opts.edition) q.set("edition", opts.edition);
      const url = window.location.pathname + "?" + q.toString();
      if (typeof window.plurskyNavPush === "function") window.plurskyNavPush(url);
      else window.history.pushState(null, "", url);
    } catch {}
  }
  // The outgoing page must not write its OWN festival back into the address
  // while the reload is in flight: the next boot would read that ?f= and
  // switch straight back.
  window.__plkReloading = true;
  try {
    localStorage.setItem("active_festival_id", id);
    // Marks this as a deliberate choice so getActiveFestivalId honours it even
    // after the festival ends. Written as a flag rather than inferred from the
    // id so that any future NON-user writer of active_festival_id (a deep link,
    // a migration) can set "0" and keep the auto-advance behaviour.
    localStorage.setItem("active_festival_explicit", "1");
  } catch {}
  window.location.reload();
}

// Stage positions on the LVMS infield. The tri-oval's long axis runs
// roughly N-S; kineticFIELD sits near the north end, basspod near the
// south, cosmic anchors the west side, and neon the east.
//
// Stage colours mirror the official EDC poster's zone palette:
//   kineticFIELD    — ember red (mainstage)
//   quantumVALLEY   — sky cyan (trance)
//   bionicJUNGLE    — teal (jungle/house)
//   stereoBLOOM     — green
//   cosmicMEADOW    — yellow
//   neonGARDEN      — hot pink
//   wasteLAND       — orange (desert)
//   bassPOD         — royal blue
//   circuitGROUNDS  — navy blue (paired blue zone with bassPOD)
// Stage x/y coords calibrated to Insomniac's official EDC LV 2026
// site map (north-up orientation, 0-100 SVG grid). Validated May 2026.
// Constrained to fit inside the tri-oval infield (inner radius ~31
// around 50,50).
const STAGES = [
  { id: "kinetic", name: "Kinetic Field",   short: "KIN", color: "#e85d2e", x: 46.0, y: 9.2, size: 1.7,  desc: "Mainstage · headliners, sunrise sets",
    vibe: "Sunrise Cathedral",  vibeNote: "Park here for the sunrise set. Mainstage scale, screen on screen, and the only place worth standing still.",  peak: "03:00–05:30" },
  { id: "quantum", name: "Quantum Valley",  short: "QNT", color: "#38bdf8", x: 58.0, y: 25.5, size: 1.1,
    vibe: "Trance Family",      vibeNote: "Hands up for ten hours straight. ASOT crowd, melodic, weeping at 4 AM.",                                       peak: "01:00–05:00",
    desc: "Trance, psytrance" },
  { id: "bionic",  name: "Bionic Jungle",   short: "BIO", color: "#14b8a6", x: 16.5, y: 25.2, size: 1.0,
    vibe: "Underground Forest", vibeNote: "Tucked, leafy, intimate. Where tastemakers go between mainstage acts.",                                        peak: "00:00–04:00",
    desc: "House, tech house" },
  { id: "stereo",  name: "Stereo Bloom",    short: "STR", color: "#22c55e", x: 28.7, y: 31.3, size: 0.95,
    vibe: "Deepest Crowd",      vibeNote: "Smaller stage, heavier heads. Tech house with a real ear in the crowd.",                                       peak: "23:30–03:30",
    desc: "Tech house, underground" },
  { id: "cosmic",  name: "Cosmic Meadow",   short: "CSM", color: "#fbbf24", x: 17.4, y: 51.2, size: 1.2,
    vibe: "Wide-Open Vibe",     vibeNote: "Open-air, art cars, room to breathe. Best stage to wander in and out of.",                                     peak: "22:00–02:00",
    desc: "Open-air · big room, legends" },
  { id: "neon",    name: "Neon Garden",     short: "NEN", color: "#ec4899", x: 57.9, y: 52.4, size: 1.05,
    vibe: "House Heads HQ",     vibeNote: "If you came for house, this is the room. Long blends, deep selectors, tightest crowd of the night.",            peak: "00:00–04:30",
    desc: "House, deep techno" },
  { id: "waste",   name: "Wasteland",       short: "WST", color: "#f97316", x: 17.7, y: 90.1, size: 1.0,
    vibe: "Hard Dance Pit",     vibeNote: "Hardstyle, hardcore, raw. Bring earplugs you actually trust. The only stage where the BPM never drops.",        peak: "23:00–04:00",
    desc: "Dubstep, bass" },
  { id: "basspod", name: "Basspod",         short: "BAS", color: "#2563eb", x: 43.0, y: 94.7, size: 1.05,
    vibe: "Loudest Drops",      vibeNote: "Dubstep, riddim, headbang central. Kicks you can feel in your sternum from a quarter-mile out.",                peak: "23:00–03:30",
    desc: "Dubstep, hard bass" },
  { id: "circuit", name: "Circuit Grounds", short: "CIR", color: "#1e40af", x: 57.2, y: 95.9, size: 1.15,
    vibe: "Techno Vault",       vibeNote: "Industrial techno temple. Drifters from Berghain feel at home. Lasers cut through fog like blades.",            peak: "01:00–05:00",
    desc: "Techno, big room" },
];

const AMENITIES = [
  // MEASURED off the official EDC LV 2026 patron map (edc-map-2026.jpg), not
  // estimated. Every entry below is a badge that was located by template-
  // matching the poster's own legend icons against detected icon discs, then
  // confirmed by eye — see ~/Plursky-private/EDC-MAP-REGISTRATION-2026-08-28.md.
  // The previous list was largely invented ("these track the obvious crowd
  // arteries"), which is why it carried 2 restrooms against the poster's 6.
  //
  // Coordinates are the same 0-100 grid the STAGES x/y use, derived from the
  // poster pixel position as x = px * 100/1080, y = px * 100/1080 - 12.5
  // (the cover-fit extent of a 1080x1350 asset in the 100x100 box).
  //
  // NOTE the poster distinguishes GA from VIP for restrooms and water; both
  // collapse to the app's single `toilet` / `water` type, with the tier kept
  // in the label so the UI can say which is which.

  // ── Restrooms (poster: 2 GA + 4 VIP badges) ──
  { id: "wc1", type: "toilet", label: "Restrooms — Bionic Jungle",   x: 13.3, y: 21.4 },
  { id: "wc2", type: "toilet", label: "Restrooms — Neon Garden",     x: 70.0, y: 69.7 },
  { id: "wc3", type: "toilet", label: "VIP Restrooms — Kinetic",     x: 60.2, y: 10.1, tier: "VIP" },
  { id: "wc4", type: "toilet", label: "VIP Restrooms — Quantum",     x: 70.2, y: 35.1, tier: "VIP" },
  { id: "wc5", type: "toilet", label: "VIP Restrooms — Circuit",     x: 68.5, y: 81.2, tier: "VIP" },
  { id: "wc6", type: "toilet", label: "VIP Restrooms — Basspod",     x: 23.0, y: 99.9, tier: "VIP" },

  // ── Water: droplet badges + the numbered "TAPS" refill banks ──
  { id: "w1", type: "water", label: "VIP Water — Kinetic",     x: 53.7, y:  6.2, tier: "VIP" },
  { id: "w2", type: "water", label: "76 Taps — Quantum",       x: 64.0, y: 15.2 },
  { id: "w3", type: "water", label: "VIP Water — Neon",        x: 69.0, y: 40.6, tier: "VIP" },
  { id: "w4", type: "water", label: "64 Taps — Cosmic Meadow", x: 19.4, y: 47.1 },
  { id: "w5", type: "water", label: "64 Taps — Memory Lane",   x: 22.7, y: 63.7 },
  { id: "w6", type: "water", label: "32 Taps — Camp EDC",      x:  6.7, y: 70.9 },
  { id: "w7", type: "water", label: "VIP Water — Circuit",     x: 60.5, y: 76.7, tier: "VIP" },
  { id: "w8", type: "water", label: "VIP Water — Wasteland",   x: 26.5, y: 82.8, tier: "VIP" },

  // ── First aid ──
  { id: "md1", type: "med", label: "First Aid — Kinetic",   x: 22.6, y: 10.1 },
  { id: "md2", type: "med", label: "First Aid — Gate S",    x: 68.2, y: 21.4 },
  { id: "md3", type: "med", label: "First Aid — Wasteland", x: 13.6, y: 86.7 },
  { id: "md4", type: "med", label: "First Aid — Circuit",   x: 52.3, y: 84.8 },

  // ── Charging (chargeFUZE banks) ──
  { id: "ch1", type: "charge", label: "Charging — Stereo Bloom",    x: 25.5, y: 26.8 },
  { id: "ch2", type: "charge", label: "Charging — Rainbow Road",    x: 43.9, y: 55.3 },
  { id: "ch3", type: "charge", label: "Charging — Bass Lane",       x: 43.2, y: 87.1 },

  // ── Info / lost & found ──
  { id: "i1", type: "info", label: "Info",          x: 21.2, y: 44.1 },
  { id: "i2", type: "info", label: "Lost & Found",  x:  7.0, y: 48.5 },

  // ── Lockers · General store ──
  { id: "lk1", type: "locker", label: "Lockers — Quantum Valley", x: 55.9, y: 20.2 },
  { id: "f1",  type: "food",   label: "General Store — Downtown", x: 42.4, y: 65.5 },
];

// The off-site demo "YOU" marker starts in a corner of the box it wanders in
// (map.jsx clamps it to 12-88), never on a pin: founder ruling 2026-09-23,
// after the old fleet-wide {x: 50, y: 52} landed on ACL 2026's Snapchat tent.
// The first corner with no stage or amenity within AVATAR_CLEARANCE wins; if
// every corner is crowded, the one farthest from any pin.
const AVATAR_CLEARANCE = 10;
function avatarStartFor(ds) {
  const pins = [...(ds?.stages || []), ...(ds?.amenities || [])].filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  const corners = [{ x: 12, y: 88 }, { x: 88, y: 88 }, { x: 12, y: 12 }, { x: 88, y: 12 }];
  const room = c => pins.length ? Math.min(...pins.map(p => Math.hypot(p.x - c.x, p.y - c.y))) : Infinity;
  return corners.find(c => room(c) >= AVATAR_CLEARANCE) || corners.reduce((a, b) => room(b) > room(a) ? b : a);
}

const FRIENDS = [];

// Real artists + official set times from EDC Las Vegas 2026 schedule
// (festivaldust.com lineup release, May 2026). Stages outside the 9
// stages we render (Beatbox Art Car / Forest House / YeeDC / Casa
// Bacardi / Insomniac Fridays) are omitted.
const gradFor = (stageId) => {
  const s = STAGES.find(st => st.id === stageId);
  return `linear-gradient(135deg, ${s.color}, #1a0a28)`;
};

const mk = (id, name, genre, stage, day, start, end, bio) => {
  const h = parseInt(start.split(':')[0]);
  // tier: 3=headliner (23:00-05:59), 2=prime time (21:00-22:59), 1=opener (19:00-20:59)
  const tier = (h < 6 || h >= 23) ? 3 : (h >= 21) ? 2 : 1;
  return {
    id, name, genre, country: "—", stage, day, start, end, tier,
    // `|| STAGES[0]` matches what every wave-1 module's mk() already does.
    // Without it an artist whose stage id has no matching stage — or any
    // festival with an empty STAGES list — throws on `.color` at eval time,
    // which kills the data layer before the app ever renders.
    img: `linear-gradient(135deg, ${(STAGES.find(s=>s.id===stage) || STAGES[0] || { color: "#22d3ee" }).color}, #1a0a28)`,
    bio: bio || `Playing ${FESTIVAL_CONFIG?.name || "EDC Las Vegas 2026"}.`
  };
};

// How an act is NAMED in a row, a block, a pill or a card (lane ruling
// 2026-09-26). An artist name is never truncated: no ellipsis, no clamp, no
// character cut. The one shortening allowed is for a chain of 3+ artists,
// which would break any row: the first artist + "+N" ("Audiofreq b3b Code
// Black b3b Toneshifterz" → "Audiofreq +2"). A b2b stays in full. The artist
// page and anything that IS the act's own title keep the full name.
function actDisplayName(name) {
  const n = String(name || "");
  const members = n.split(/\s+b\d+b\s+/i);
  return members.length > 2 ? `${members[0]} +${members.length - 1}` : n;
}

// 24h "HH:MM" → 12h "H:MM AM/PM" for display. Sort/diff logic still uses raw a.start.
function fmt12(t) {
  // A gated festival ships real acts with NO set time yet (start: ""), and 53
  // call sites render `{stage.short} \u00b7 {fmt12(a.start)}`. Returning "" there
  // printed a dangling separator — "MYSTIC \u00b7" with nothing after it — on every
  // Today card for Nocturnal Wonderland 2026. Returning an em dash makes the
  // absence read as deliberate, and fixes all 53 at once rather than guarding
  // each one. Non-empty strings that simply do not parse still pass through
  // unchanged, so a malformed time is still visible as itself.
  if (t == null || t === "") return "\u2014";
  if (typeof t !== "string") return t;
  const [hStr, mStr] = t.split(":");
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return t;
  const h12 = h === 0 ? 12 : (h > 12 ? h - 12 : h);
  const ap  = h < 12 ? "AM" : "PM";
  return `${h12}:${mStr} ${ap}`;
}

// ── Set-time status: one answer every surface asks ──────────────────────────
//   "confirmed"   — the act has a start time.
//   "tba"         — no time yet and nothing disputed (a gated festival's acts):
//                   today's behaviour, the em dash from fmt12.
//   "unconfirmed" — the festival module's timeEvidence says the sources disagree
//                   (Summerfest's School of Rock showcases). The act ships with
//                   start "" / end "", and a surface prints SET_TIMES_UNCONFIRMED:
//                   never a dash, a range, a duration or a live state.
// Evidence is checked FIRST, so a time that reaches an unresolved act some other
// way (a feed, a stored overlay) can never read as confirmed. timeEvidence rides
// on the act object itself, attached per edition in the _DATA_SETS loop, so two
// festivals that share an id can never borrow each other's record.
const SET_TIMES_UNCONFIRMED = "Set times unconfirmed";
function _hhmmNightMin(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(typeof t === "string" ? t : "");
  if (!m) return null;
  const h = +m[1];
  return (h < 8 ? h + 24 : h) * 60 + +m[2];
}
function setTimeStatus(a) {
  if (!a) return "tba";
  if (a.timeEvidence && a.timeEvidence.status === "unresolved") return "unconfirmed";
  return _hhmmNightMin(a.start) != null ? "confirmed" : "tba";
}
function setTimesUnconfirmed(a) { return setTimeStatus(a) === "unconfirmed"; }
// Item 4: "Top billed" is a claim about the festival's own poster, so it is
// made only where the tier came from it (a module's BILLING block, see
// scripts/build-poster-billing.mjs) — never from the set-time tier guess.
const TOP_BILLED = "Top billed";
function isTopBilled(a) { return !!a && a.tierSource === "poster" && a.tier === 3; }
// Jake, Oct 18: "Top billed" wherever the tier comes from the poster. A
// festival tiered from its official graphic names tier 3 that way on every
// surface (23 acts a night share the top size at III Points: none is "the"
// headliner); a set-time-tiered festival keeps "Headliner".
function posterBilled() { return !!(typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG.posterBilling); }
function topTierLabel(plural = false) { return posterBilled() ? TOP_BILLED : plural ? "Headliners" : "Headliner"; }
// A row's start, as text: the words for an unconfirmed set, otherwise exactly
// what fmt12(a.start) printed before (an em dash for TBA).
function setTimeLabel(a) { return setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : fmt12(a && a.start); }
// Night minutes for anything that does precise timing (live/next, stars, grid
// placement, gaps). null unless the act is "confirmed"; end is null if absent.
function setTimingMin(a) {
  if (setTimeStatus(a) !== "confirmed") return null;
  return { start: _hhmmNightMin(a.start), end: _hhmmNightMin(a.end) };
}
// The one order for a list of sets: timed sets by start (equal starts keep
// their input order, as every list did before), then untimed ones by stage
// order and id — deterministic whatever order they arrive in, and never a NaN
// comparison (a comparator that answers NaN lets the engine order them
// arbitrarily). `stages` is the festival's stage list; day grouping is the caller's.
function compareSetsByTime(a, b, stages) {
  const ta = setTimingMin(a), tb = setTimingMin(b);
  if (ta && tb) return ta.start - tb.start;
  if (ta || tb) return ta ? -1 : 1;
  const order = id => { const i = (stages || []).findIndex(s => s.id === id); return i < 0 ? Infinity : i; };
  const oa = order(a.stage), ob = order(b.stage);
  if (oa !== ob) return oa < ob ? -1 : 1;
  return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
}

const ARTISTS = [
  // ─────────────────────────── KINETIC FIELD ───────────────────────────
  // FRI
  mk("k1",  "Laidback Luke b2b Chuckie","House",                 "kinetic", 1, "19:00", "20:00"),
  mk("k2",  "Korolova",                "Melodic Techno",         "kinetic", 1, "20:00", "21:00"),
  mk("k3",  "Argy",                    "Melodic Techno",         "kinetic", 1, "21:00", "22:00"),
  mk("k4",  "Chris Lorenzo",           "Bass House",             "kinetic", 1, "22:07", "23:15"),
  mk("k5",  "Sofi Tukker",             "House",                  "kinetic", 1, "23:19", "00:30"),
  mk("k6",  "The Chainsmokers",        "Electro Pop",            "kinetic", 1, "00:32", "01:42"),
  mk("k7",  "FISHER",                  "Tech House",             "kinetic", 1, "01:47", "02:57"),
  mk("k8",  "Porter Robinson (DJ Set)","Electronic",             "kinetic", 1, "03:01", "04:11"),
  mk("k9",  "Charlotte de Witte",      "Techno",                 "kinetic", 1, "04:14", "05:29", "Techno DJ and producer who started KNTXT as a club night at Fuse in Brussels in 2015."),
  // SAT
  mk("k10", "AR/CO",                   "Live Electronic",        "kinetic", 2, "19:00", "20:00"),
  mk("k11", "Hayla",                   "DnB Vocalist",           "kinetic", 2, "20:00", "21:00"),
  mk("k12", "Sub Focus",               "DnB",                    "kinetic", 2, "21:00", "22:00"),
  mk("k13", "Steve Aoki",              "Electro",                "kinetic", 2, "22:07", "23:15"),
  mk("k14", "Hardwell",                "Big Room",               "kinetic", 2, "23:19", "00:29"),
  mk("k15", "John Summit",             "Tech House",             "kinetic", 2, "00:32", "01:42"),
  mk("k16", "Subtronics",              "Dubstep",                "kinetic", 2, "01:47", "02:57"),
  mk("k17", "Kaskade",                 "Progressive House",      "kinetic", 2, "03:01", "04:11"),
  mk("k18", "Above & Beyond (Sunrise Set)","Trance",             "kinetic", 2, "04:14", "05:29", "Jono, Tony and Paavo: the trio behind Anjunabeats and the weekly Group Therapy radio show."),
  // SUN
  mk("k19", "Trace",                   "DnB",                    "kinetic", 3, "19:00", "20:00"),
  mk("k20", "Ship Wrek",               "Bass",                   "kinetic", 3, "20:00", "21:00"),
  mk("k21", "Layton Giordani",         "Techno",                 "kinetic", 3, "21:00", "22:00"),
  mk("k22", "Funk Tribu",              "Hard Techno",            "kinetic", 3, "22:07", "23:15"),
  mk("k23", "GRiZ b2b Wooli",          "Bass / Funk",            "kinetic", 3, "23:19", "00:29"),
  mk("k24", "Zedd",                    "Electro House",          "kinetic", 3, "00:32", "01:42"),
  mk("k25", "Martin Garrix",           "Big Room / Progressive", "kinetic", 3, "01:47", "02:57", "DJ and producer whose 2013 single \"Animals\" launched him to mainstream prominence."),
  mk("k26", "Cloonee",                 "Tech House",             "kinetic", 3, "03:01", "04:11"),
  mk("k27", "Armin van Buuren (Sunrise Set)","Trance",           "kinetic", 3, "04:14", "05:29", "Dutch DJ and producer who hosts the weekly A State of Trance show."),

  // ─────────────────────────── CIRCUIT GROUNDS ─────────────────────────
  // FRI
  mk("cg1", "1991",                    "DnB",                    "circuit", 1, "19:00", "20:00"),
  mk("cg2", "Bou",                     "DnB",                    "circuit", 1, "20:00", "21:00"),
  mk("cg3", "Nico Moreno",             "Hard Techno",            "circuit", 1, "21:00", "22:00"),
  mk("cg4", "I Hate Models",           "Industrial Techno",      "circuit", 1, "22:00", "23:15"),
  mk("cg5", "Levity",                  "Melodic Bass",           "circuit", 1, "23:15", "00:25"),
  mk("cg6", "Wooli",                   "Melodic Bass",           "circuit", 1, "00:25", "01:35"),
  mk("cg7", "The Outlaw",              "Hard Techno",            "circuit", 1, "01:35", "02:35"),
  mk("cg8", "Holy Priest",             "Hard Techno",            "circuit", 1, "02:35", "03:30"),
  mk("cg9", "Ray Volpe",               "Dubstep",                "circuit", 1, "03:30", "04:30"),
  mk("cg10","Level Up",                "Dubstep",                "circuit", 1, "04:30", "05:30"),
  // SAT
  mk("cg11","DJ Mandy",                "House",                  "circuit", 2, "19:00", "20:00"),
  mk("cg12","RØZ",                     "House",                  "circuit", 2, "20:00", "21:15"),
  mk("cg13","Kettama",                 "Rave / Breaks",          "circuit", 2, "21:15", "22:45"),
  mk("cg14","Sammy Virji",             "UK Garage",              "circuit", 2, "22:45", "00:15"),
  mk("cg15","Tiësto",                  "Big Room",               "circuit", 2, "00:15", "01:45"),
  mk("cg16","Peggy Gou b2b Ki/Ki",     "House / Techno",         "circuit", 2, "01:45", "03:15"),
  mk("cg17","Boys Noize",              "Electro",                "circuit", 2, "03:15", "04:30"),
  mk("cg18","Lilly Palmer",            "Techno",                 "circuit", 2, "04:30", "05:30"),
  // SUN
  mk("cg19","Linska",                  "Techno",                 "circuit", 3, "19:00", "20:30"),
  mk("cg20","ANNA",                    "Techno",                 "circuit", 3, "20:30", "22:00"),
  mk("cg21","Beltran",                 "Tech House",             "circuit", 3, "22:00", "23:30"),
  mk("cg22","Chris Stussy",            "Tech House",             "circuit", 3, "23:30", "01:00"),
  mk("cg23","Solomun",                 "Melodic House",          "circuit", 3, "01:00", "02:30"),
  mk("cg24","Vintage Culture",         "Melodic House",          "circuit", 3, "02:30", "04:00"),
  mk("cg25","Kevin de Vries",          "Melodic Techno",         "circuit", 3, "04:00", "05:30"),

  // ─────────────────────────── NEON GARDEN ─────────────────────────────
  // FRI
  mk("n1",  "Anastazja",               "Trance / Techno",        "neon",    1, "19:00", "20:30"),
  mk("n2",  "Mestiza",                 "Electronic",             "neon",    1, "20:30", "22:00"),
  mk("n3",  "DJ Tennis b2b Chloé Caillet","House",               "neon",    1, "22:00", "23:30"),
  mk("n4",  "Peggy Gou",               "House",                  "neon",    1, "23:30", "01:00"),
  mk("n5",  "Adriatique",              "Melodic Techno",         "neon",    1, "01:00", "02:30"),
  mk("n6",  "Joseph Capriati",         "Techno",                 "neon",    1, "02:30", "04:00"),
  mk("n7",  "Eli Brown",               "Techno",                 "neon",    1, "04:00", "05:30"),
  // SAT
  mk("n8",  "Mink",                    "Techno",                 "neon",    2, "19:00", "20:30"),
  mk("n9",  "Silvie Loto",             "Techno",                 "neon",    2, "20:30", "22:00"),
  mk("n10", "Ahmed Spins",             "Afrohouse",              "neon",    2, "22:00", "23:30"),
  mk("n11", "Luciano",                 "Tech House",             "neon",    2, "23:30", "01:30"),
  mk("n12", "Prospa",                  "House",                  "neon",    2, "01:30", "03:30"),
  mk("n13", "Josh Baker b2b Kettama b2b Prospa","Breaks / House","neon",    2, "03:30", "05:30"),
  // SUN
  mk("n14", "Bad Beat",                "Techno",                 "neon",    3, "19:00", "20:15"),
  mk("n21", "Frankie Bones",           "Breakbeat",              "neon",    3, "20:15", "21:30"),
  mk("n15", "Adiel",                   "Techno",                 "neon",    3, "21:30", "22:50"),
  mk("n16", "DJ Gigola",               "Techno",                 "neon",    3, "22:50", "00:10"),
  mk("n20", "999999999",               "Hard Techno / Gabber",   "neon",    3, "00:10", "01:30"),
  mk("n17", "Indira Paganotto",        "Acid Techno",            "neon",    3, "01:30", "02:50"),
  mk("n18", "Ki/Ki",                   "Trance / Techno",        "neon",    3, "02:50", "04:10"),
  mk("n19", "Klangkuenstler",          "Techno",                 "neon",    3, "04:10", "05:30"),

  // ─────────────────────────── COSMIC MEADOW ───────────────────────────
  // FRI
  mk("c2",  "Jackie Hollander",        "Tech House",             "cosmic",  1, "19:00", "19:55"),
  mk("c3",  "Roddy Lima",              "House",                  "cosmic",  1, "19:55", "20:55"),
  mk("c4",  "Westend",                 "Tech House",             "cosmic",  1, "20:55", "21:55"),
  mk("c5",  "Walker & Royce b2b VNSSA","Tech House",             "cosmic",  1, "21:55", "22:55"),
  mk("c6",  "Underworld",              "Electronica",            "cosmic",  1, "23:10", "00:10", "Electronic duo of Rick Smith and Karl Hyde."),
  mk("c7",  "MEDUZA",                  "House",                  "cosmic",  1, "00:25", "01:45"),
  mk("c8",  "Notion",                  "Bass",                   "cosmic",  1, "01:47", "02:47"),
  mk("c9",  "MPH",                     "Bass House",             "cosmic",  1, "02:47", "04:02"),
  mk("c10", "San Pacho",               "Afrohouse",              "cosmic",  1, "04:02", "05:30"),
  // SAT
  mk("c11", "Frost Children",          "Electronic",             "cosmic",  2, "19:00", "20:15"),
  mk("c12", "Hannah Laing",            "Hard House / Techno",    "cosmic",  2, "20:15", "21:25"),
  mk("c13", "Snow Strippers",          "Hyperpop / Electronic",  "cosmic",  2, "21:25", "22:15"),
  mk("c14", "VTSS (In The Round)",     "Techno",                 "cosmic",  2, "22:15", "23:30"),
  mk("c15", "The Prodigy",             "Breakbeat / Big Beat",   "cosmic",  2, "23:35", "00:35", "The act behind \"Firestarter\"."),
  mk("c16", "BUNT. (In The Round)",    "Folktronica",            "cosmic",  2, "00:40", "02:10"),
  mk("c17", "Interplanetary Criminal", "UK Bass",                "cosmic",  2, "02:10", "03:30"),
  mk("c18", "Malugi",                  "Techno",                 "cosmic",  2, "03:30", "04:30"),
  mk("c19", "DJ Gigola b2b MCR-T",     "Techno",                 "cosmic",  2, "04:30", "05:30"),
  // SUN
  mk("c20", "Gravagerz",               "Bass",                   "cosmic",  3, "19:00", "20:00"),
  mk("c21", "Nostalgix",               "Bass House",             "cosmic",  3, "20:00", "21:00"),
  mk("c22", "William Black",           "Melodic Bass",           "cosmic",  3, "21:00", "22:00"),
  mk("c23", "San Holo (Wholesome Riddim Set)","Melodic Bass",    "cosmic",  3, "22:00", "23:00"),
  mk("c24", "Dabin",                   "Melodic Bass",           "cosmic",  3, "23:00", "00:05"),
  mk("c25", "Alison Wonderland",       "Future Bass",            "cosmic",  3, "00:05", "01:05"),
  mk("c26", "Seven Lions",             "Melodic Bass",           "cosmic",  3, "01:05", "02:20"),
  mk("c27", "Restricted",              "Hardstyle",              "cosmic",  3, "02:20", "03:20"),
  mk("c28", "Black Tiger Sex Machine", "Bass House",             "cosmic",  3, "03:20", "04:30"),
  mk("c29", "Nico Moreno b2b Holy Priest","Hard Techno",         "cosmic",  3, "04:30", "05:30"),

  // ─────────────────────────── BIONIC JUNGLE ───────────────────────────
  // FRI
  mk("b2",  "Stacy Christine",         "House",                  "bionic",  1, "19:00", "20:00"),
  mk("b3",  "The Carry Nation",        "House",                  "bionic",  1, "20:00", "21:30"),
  mk("b4",  "Massimiliano Pagliara",   "House",                  "bionic",  1, "21:30", "23:00"),
  mk("b5",  "Paramida",                "Disco / House",          "bionic",  1, "23:00", "00:30"),
  mk("b6",  "Salute b2b Chloé Caillet","UK Garage",              "bionic",  1, "00:30", "02:30"),
  mk("b7",  "Robert Hood",             "Detroit Techno",         "bionic",  1, "02:30", "04:00", "Detroit techno producer and a founding member of Underground Resistance."),
  mk("b8",  "Avalon Emerson",          "Electro / House",        "bionic",  1, "04:00", "05:30"),
  // SAT
  mk("b9",  "Spray",                   "House",                  "bionic",  2, "20:00", "21:00"),
  mk("b10", "Bashkka b2b Sedef Adasi", "House",                  "bionic",  2, "21:00", "22:30"),
  mk("b11", "HAAi b2b Luke Alessi",    "House",                  "bionic",  2, "22:30", "00:00"),
  mk("b12", "MCR-T",                   "Techno",                 "bionic",  2, "00:00", "01:15"),
  mk("b13", "Bad Boombox b2b Ollie Lishman","House",             "bionic",  2, "01:15", "02:30"),
  mk("b14", "Benwal",                  "House",                  "bionic",  2, "02:30", "03:30"),
  mk("b15", "Baugruppe90",             "Techno",                 "bionic",  2, "03:30", "04:30"),
  mk("b16", "Club Angel",              "House",                  "bionic",  2, "04:30", "05:30"),
  // SUN
  mk("b17", "Alves",                   "House",                  "bionic",  3, "19:00", "20:30"),
  mk("b18", "Isabella",                "Techno",                 "bionic",  3, "20:30", "22:30"),
  mk("b19", "Kinahau",                 "House",                  "bionic",  3, "22:30", "00:00"),
  mk("b20", "Tiga",                    "Electro / House",        "bionic",  3, "00:00", "01:30"),
  mk("b21", "DJ Tennis b2b Red Axes",  "House",                  "bionic",  3, "01:30", "03:30"),
  mk("b22", "Beltran b2b Simas",       "Tech House",             "bionic",  3, "03:30", "05:30"),

  // ─────────────────────────── QUANTUM VALLEY ──────────────────────────
  // FRI
  mk("q1",  "Sarah de Warren",         "Trance Vocalist",        "quantum", 1, "19:00", "20:00"),
  mk("q2",  "Matty Ralph",             "Trance",                 "quantum", 1, "20:00", "21:00"),
  mk("q3",  "Cold Blue",               "Trance",                 "quantum", 1, "21:00", "22:00"),
  mk("q4",  "Pegassi",                 "Psytrance",              "quantum", 1, "22:00", "23:00"),
  mk("q5",  "Darude",                  "Trance",                 "quantum", 1, "23:00", "00:00"),
  mk("q6",  "Cosmic Gate",             "Trance",                 "quantum", 1, "00:00", "01:00"),
  mk("q7",  "Gareth Emery",            "Trance",                 "quantum", 1, "01:00", "02:00"),
  mk("q8",  "Ilan Bluestone",          "Trance",                 "quantum", 1, "02:00", "03:00"),
  mk("q9",  "Paul van Dyk",            "Trance",                 "quantum", 1, "03:00", "04:00"),
  mk("q10", "Darren Porter",           "Trance",                 "quantum", 1, "04:00", "05:30"),
  // SAT
  mk("q11", "Maria Healy",             "Trance / Techno",        "quantum", 2, "19:00", "20:30"),
  mk("q12", "Superstrings",            "Trance",                 "quantum", 2, "20:30", "21:30"),
  mk("q13", "Billy Gillies",           "Trance",                 "quantum", 2, "21:30", "22:30"),
  mk("q14", "Paul Oakenfold",          "Trance",                 "quantum", 2, "22:30", "23:30"),
  mk("q15", "Andrew Rayel",            "Trance",                 "quantum", 2, "23:30", "00:30"),
  mk("q16", "Maddix",                  "Big Room / Techno",      "quantum", 2, "00:30", "01:30"),
  mk("q17", "Mathame",                 "Melodic Techno",         "quantum", 2, "01:30", "02:30"),
  mk("q18", "Astrix",                  "Psytrance",              "quantum", 2, "02:30", "03:30"),
  mk("q19", "T78",                     "Acid Techno",            "quantum", 2, "03:30", "04:30"),
  mk("q20", "Thomas Schumacher",       "Techno",                 "quantum", 2, "04:30", "05:30"),
  // SUN
  mk("q21", "Warung",                  "Melodic House",          "quantum", 3, "19:00", "20:00"),
  mk("q22", "Shingo Nakamura",         "Progressive",            "quantum", 3, "20:00", "21:00", "Tokyo-based producer known for melodic house and progressive house."),
  mk("q23", "Rebūke",                  "Techno",                 "quantum", 3, "21:00", "22:00"),
  mk("q24", "Cristoph",                "Progressive House",      "quantum", 3, "22:00", "23:00"),
  mk("q25", "Eli & Fur",               "Melodic House",          "quantum", 3, "23:00", "00:00"),
  mk("q26", "Tinlicker (DJ Set)",      "Melodic House",          "quantum", 3, "00:00", "01:00"),
  mk("q27", "Cassian",                 "Melodic House",          "quantum", 3, "01:00", "02:15"),
  mk("q28", "Massano",                 "Melodic Techno",         "quantum", 3, "02:15", "03:30"),
  mk("q29", "Innellea",                "Melodic Techno",         "quantum", 3, "03:30", "04:30"),
  mk("q30", "Kream",                   "Melodic House",          "quantum", 3, "04:30", "05:30"),

  // ─────────────────────────── WASTELAND ───────────────────────────────
  // FRI
  mk("w1",  "Dømina",                  "Hardstyle",              "waste",   1, "19:00", "20:30"),
  mk("w2",  "Serafina",                "Hardstyle",              "waste",   1, "20:30", "21:30"),
  mk("w3",  "Johannes Schuster",       "Hardstyle",              "waste",   1, "21:30", "22:30"),
  mk("w4",  "Adrian Mills",            "Hardstyle",              "waste",   1, "22:30", "23:30"),
  mk("w5",  "Cloudy",                  "Hardstyle",              "waste",   1, "23:30", "00:30"),
  mk("w6",  "Kuko",                    "Hardstyle",              "waste",   1, "00:30", "01:30"),
  mk("w7",  "Gravedgr",                "Hardstyle",              "waste",   1, "01:30", "02:30"),
  mk("w8",  "Rebekah",                 "Industrial Techno",      "waste",   1, "02:30", "03:30"),
  mk("w9",  "Dyen",                    "Hardstyle",              "waste",   1, "03:30", "04:30"),
  mk("w10", "Stan Christ",             "Hardstyle",              "waste",   1, "04:30", "05:30"),
  // SAT
  mk("w11", "Cutdwn",                  "Hardstyle",              "waste",   2, "19:00", "20:30"),
  mk("w12", "Dead X",                  "Hard Dance",             "waste",   2, "20:30", "21:30"),
  mk("w13", "The Saints",              "Hardcore",               "waste",   2, "21:30", "22:30"),
  mk("w14", "Rob Gee b2b Lenny Dee",   "Hardcore",               "waste",   2, "22:30", "23:30"),
  mk("w15", "Lady Faith b2b LNY TNZ",  "Hardstyle",              "waste",   2, "23:30", "00:30"),
  mk("w16", "Audiofreq b3b Code Black b3b Toneshifterz","Hardstyle","waste",2, "00:30", "01:30"),
  mk("w17", "Da Tweekaz",              "Hardstyle",              "waste",   2, "01:30", "02:30"),
  mk("w18", "Lil Texas",               "Hardcore",               "waste",   2, "02:30", "03:30"),
  mk("w19", "Mish",                    "Hardstyle",              "waste",   2, "03:30", "04:30"),
  mk("w30", "Alyssa Jolee",            "Hardstyle",              "waste",   2, "04:30", "05:30"),
  // SUN
  mk("w20", "Sihk",                    "Hardstyle",              "waste",   3, "19:00", "20:30"),
  mk("w21", "Clawz",                   "Hardstyle",              "waste",   3, "20:30", "21:30"),
  mk("w22", "The Purge",               "Hardstyle",              "waste",   3, "21:30", "22:30"),
  mk("w23", "Yosuf",                   "Hardstyle",              "waste",   3, "22:30", "23:30"),
  mk("w24", "DJ Isaac",                "Hardstyle",              "waste",   3, "23:30", "00:30"),
  mk("w25", "Vieze Asbak",             "Hardcore",               "waste",   3, "00:30", "01:30"),
  mk("w26", "Sub Zero Project",        "Hardstyle",              "waste",   3, "01:30", "02:30"),
  mk("w27", "Rooler",                  "Hardcore / Uptempo",     "waste",   3, "02:30", "03:30"),
  mk("w28", "Warface",                 "Hardstyle",              "waste",   3, "03:30", "04:30"),
  mk("w29", "Madgrrl b2b Vessel",      "Hardstyle",              "waste",   3, "04:30", "05:30"),

  // ─────────────────────────── STEREO BLOOM ────────────────────────────
  // FRI
  mk("s1",  "Abana b2b Juliet Mendoza","Tech House",             "stereo",  1, "19:00", "20:00"),
  mk("s2",  "Slamm",                   "Tech House",             "stereo",  1, "20:00", "21:00"),
  mk("s3",  "Luuk van Dijk",           "Tech House",             "stereo",  1, "21:00", "22:15"),
  mk("s4",  "Omar+",                   "House",                  "stereo",  1, "22:15", "23:30"),
  mk("s5",  "Luke Dean",               "Tech House",             "stereo",  1, "23:30", "00:45"),
  mk("s6",  "Josh Baker",              "Tech House",             "stereo",  1, "00:45", "02:00"),
  mk("s7",  "Max Dean",                "Tech House",             "stereo",  1, "02:00", "03:15"),
  mk("s8",  "Obskür",                  "Tech House",             "stereo",  1, "03:15", "04:30"),
  mk("s9",  "Toman",                   "Tech House",             "stereo",  1, "04:30", "05:30"),
  // SAT
  mk("s10", "Slugg",                   "Tech House",             "stereo",  2, "19:00", "20:00"),
  mk("s11", "Discip",                  "Tech House",             "stereo",  2, "21:00", "22:00"),
  mk("s12", "Omnom",                   "Bass House",             "stereo",  2, "22:00", "23:15"),
  mk("s13", "Noizu",                   "Bass House",             "stereo",  2, "23:15", "00:30"),
  mk("s14", "Wax Motif",               "Bass House",             "stereo",  2, "00:30", "01:45"),
  mk("s15", "Cid",                     "Tech House",             "stereo",  2, "01:45", "03:00"),
  mk("s16", "HNTR",                    "Bass House",             "stereo",  2, "03:00", "04:15"),
  mk("s17", "Bolo (Sunrise Set)",      "Tech House",             "stereo",  2, "04:15", "05:30"),
  // SUN
  mk("s18", "KLO",                     "Tech House",             "stereo",  3, "19:00", "20:00"),
  mk("s19", "Murphy's Law",            "Tech House",             "stereo",  3, "20:00", "21:15"),
  mk("s20", "Sidney Charles b2b Bushbaby","Tech House",          "stereo",  3, "21:15", "22:30"),
  mk("s21", "Skream",                  "Dubstep / House",        "stereo",  3, "22:30", "23:45"),
  mk("s22", "Hamdi",                   "UK Bass",                "stereo",  3, "23:45", "01:00"),
  mk("s23", "Chris Lorenzo b2b Bullet Tooth","Bass House",       "stereo",  3, "01:00", "02:15"),
  mk("s24", "Silva Bumpa",             "UK House",               "stereo",  3, "02:15", "03:30"),
  mk("s25", "Morgan Seatree",          "Tech House",             "stereo",  3, "03:30", "04:30"),
  mk("s26", "Lu.Re",                   "Tech House",             "stereo",  3, "04:30", "05:30"),

  // ─────────────────────────── BASSPOD ─────────────────────────────────
  // FRI
  mk("bp21","Riot",                    "Dubstep",                "basspod", 1, "19:00", "19:50"),
  mk("bp22","Heyz",                    "Dubstep",                "basspod", 1, "19:50", "20:40"),
  mk("bp23","Muzz",                    "Dubstep",                "basspod", 1, "20:40", "21:30"),
  mk("bp24","Gorillat",                "Dubstep",                "basspod", 1, "21:30", "22:30"),
  mk("bp25","Ghengar",                 "Dubstep",                "basspod", 1, "22:30", "23:30"),
  mk("bp26","Deathpact",               "Dubstep",                "basspod", 1, "23:30", "00:30"),
  mk("bp27","ATLiens",                 "Dubstep",                "basspod", 1, "00:30", "01:30"),
  mk("bp28","Kai Wachi",               "Dubstep",                "basspod", 1, "01:30", "02:30"),
  mk("bp29","Adventure Club (Throwback Set)","Dubstep",          "basspod", 1, "02:30", "03:30"),
  mk("bp30","Culture Shock",           "DnB",                    "basspod", 1, "03:30", "04:30"),
  mk("bp31","Cyclops",                 "Dubstep",                "basspod", 1, "04:30", "05:30"),
  // SAT
  mk("bp1", "Fallen with MC Dino",     "Dubstep",                "basspod", 2, "19:00", "19:50"),
  mk("bp2", "Avello b2b Dennett",      "Dubstep",                "basspod", 2, "19:50", "20:40"),
  mk("bp3", "Viperactive",             "Dubstep",                "basspod", 2, "20:40", "21:30"),
  mk("bp4", "Hybrid Minds",            "Liquid DnB",             "basspod", 2, "21:30", "22:30"),
  mk("bp5", "YDG",                     "Dubstep",                "basspod", 2, "22:30", "23:30"),
  mk("bp6", "Delta Heavy",             "DnB",                    "basspod", 2, "23:30", "00:30"),
  mk("bp7", "Getter",                  "Dubstep",                "basspod", 2, "00:30", "01:30"),
  mk("bp8", "Eptic b2b Space Laces",   "Dubstep",                "basspod", 2, "01:30", "02:30"),
  mk("bp9", "Doctor P b2b Flux Pavilion b3b Funtcase","Dubstep", "basspod", 2, "02:30", "03:30"),
  mk("bp10","Hol!",                    "Dubstep",                "basspod", 2, "03:30", "04:30"),
  mk("bp11","Mary Droppinz",           "Dubstep",                "basspod", 2, "04:30", "05:30"),
  // SUN
  mk("bp12","Nightstalker with MC Dino","Dubstep",               "basspod", 3, "19:00", "19:50"),
  mk("bp13","Sippy",                   "Dubstep",                "basspod", 3, "19:50", "20:40"),
  mk("bp14","Eazybaked",               "Bass",                   "basspod", 3, "20:40", "21:30"),
  mk("bp15","Infekt b2b Samplifire",   "Dubstep",                "basspod", 3, "21:30", "22:30"),
  mk("bp32","A.M.C w/ Phantom",        "DnB",                    "basspod", 3, "22:30", "23:30"),
  mk("bp16","Virtual Riot",            "Dubstep",                "basspod", 3, "23:30", "00:30"),
  mk("bp17","Peekaboo",                "Dubstep",                "basspod", 3, "00:30", "01:30"),
  mk("bp18","Ahee b2b Liquid Stranger","Dubstep / Bass",         "basspod", 3, "01:30", "02:30"),
  mk("bp19","Whethan",                 "Electronic",             "basspod", 3, "02:30", "03:30"),
  mk("bp20","Boogie T b2b Distinct Motive","Dubstep",            "basspod", 3, "03:30", "04:30"),
  mk("bp33","Æon:Mode (Sunrise Set)",  "Dubstep / Bass",         "basspod", 3, "04:30", "05:30"),
];

// Day chips for any festival config. The window export at the bottom of
// this file re-derives DAYS from the ACTIVE config — this const is only
// the EDC default for anything that reads it before the switch runs.
// Resolve the anchor set the TAGGER should use: a measured crowd anchor where
// one exists, otherwise the poster-derived pin. Every entry carries where it
// came from, because a match decided against a poster pin is a weaker claim
// than one decided against a measured position and the UI has to say so.
//
// ⚠️ This is deliberately NOT used by map.jsx's MAP_AFFINE. The affine
// registers ART to the world and must keep reading gpsAnchors directly — see
// the crowdAnchors comment in FESTIVAL_CONFIG for the measured blast radius.
//
// Falling back to a known-skewed poster pin (rather than refusing to match)
// is the deliberate call: for the six stages with no measurement yet, a
// flagged guess beats tagging nothing at all.
// Folds a billed name for search: accents dropped, case ignored, and the
// stylized letters festivals bill with read as the letters they stand for
// (III Points bills Yousuke Yukimatsu as "¥ØU$UK€ ¥UK1MAT$U"). Spaces and
// punctuation are dropped, so "yuki matsu" and "Yukimatsu" both match.
// Apply it to BOTH sides of a comparison.
const _STYLIZED_LETTERS = { "¥": "y", "ø": "o", "$": "s", "€": "e", "1": "i" };
function foldBilledName(s) {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "")
    .replace(/[¥ø$€1]/g, c => _STYLIZED_LETTERS[c]).replace(/[^\p{L}\p{N}]+/gu, "");
}
// Does `query` find `name`? A plain substring, or the folded forms.
function billedNameMatches(name, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return false;
  if (String(name || "").toLowerCase().includes(q)) return true;
  const fq = foldBilledName(q);
  return !!fq && foldBilledName(name).includes(fq);
}
function resolvedStageAnchors(cfg) {
  const byId = new Map();
  for (const g of (cfg?.gpsAnchors || [])) {
    if (!g || typeof g.lat !== "number" || typeof g.lng !== "number") continue;
    // Was hardcoded "poster" for every gpsAnchor, which was a placeholder from
    // before anchors recorded where they came from. Now that they do, pass it
    // through: an OSM-sourced anchor is genuinely more trustworthy than one
    // eyeballed off map art, and photo-tag.jsx keys its ambiguity flag on this.
    byId.set(g.stageId, { stageId: g.stageId, lat: g.lat, lng: g.lng, anchorSource: g.src || "poster" });
  }
  for (const c of (cfg?.crowdAnchors || [])) {
    if (!c || typeof c.lat !== "number" || typeof c.lng !== "number") continue;
    byId.set(c.stageId, { stageId: c.stageId, lat: c.lat, lng: c.lng, anchorSource: "crowd" });
  }
  return Array.from(byId.values());
}
function resolvedStageAnchor(cfg, stageId) {
  return resolvedStageAnchors(cfg).find(a => a.stageId === stageId) || null;
}

// ── Two-weekend festivals: WHICH weekend is this user's? ─────────────────
// ACL runs Oct 2-4 AND Oct 9-11, but `dayDates` describes WEEKEND ONE only.
// Every day -> timestamp conversion in the app read that table directly and
// never consulted the act's `weekend` field, so on Oct 9-11 every computed
// set window landed ~7 days in the PAST: `liveNow` matched nothing, the Today
// screen's now-playing died for the whole festival, and an ICS export put the
// user's entire weekend in their calendar a week early.
//
// The tell that this was a bug and not a decision: preEventCountdown()
// already inferred the user's weekend and counted down correctly to Oct 9,
// while every other surface rendered W1. Two halves of the app disagreeing.
//
// Founder ruling 2026-09-08 — clock first, saved-acts as the pre-event
// fallback — with its gap-week clause replaced by the 2026-09-29 ruling:
//   · Once W1 has wrapped the clock decides: the gap week and all of W2 are
//     W2. The clock cannot be wrong while you are standing in Zilker Park,
//     and after W1's last night there is no W1 left to show.
//   · Before then (pre-event and during W1) fall back to the same saved-acts
//     majority preEventCountdown already uses, so W1 is covered by what the
//     user saved.
//   · Anything else is W1, which is the historical behaviour.
// No new UI and no copy, by design.
//
// The shift is DERIVED (W2 - W1), never hardcoded to 7 days, so a festival
// whose weekends sit a fortnight apart works without touching this.
// savedIds: pass the list you are actually acting on. The persisted list is
// only the FALLBACK, and the two are not always the same — the lineup modal
// hands the ICS export its in-progress `local` set, which is not written to
// storage until Save. Inferring the weekend from storage while exporting that
// set reads one list and acts on another.
function _weekendMajorityIsW2(saved) {
  if (!Array.isArray(saved) || !saved.length) return false;
  const all = (typeof window !== "undefined" && window.ARTISTS) || [];
  const want = new Set(saved);                         // O(n), not O(n·m)
  let w1 = 0, w2 = 0;
  for (const a of all) {
    if (!want.has(a.id)) continue;
    if (a.weekend === "W2") w2++; else if (a.weekend === "W1") w1++;
  }
  return w2 > w1;
}

// Memoised on the RAW storage string. absMs calls this from inside a sort
// comparator, so the parse-plus-scan below was running O(n log n) times per
// NOW recompute — 137 ACL acts against every saved id, a thousand times over.
// Reading the string is cheap; parsing and scanning it is not.
let _wkMemo = null;                                    // { fid, raw, shift }
// When W2 "has begun" for the ruling above: its first festival DAY opens, at
// 08:00 local on its date (the night window _nightWindowFlags uses), not at
// weekendStartMs.W2, which is the first set. Between the two, W2 Friday
// morning resolved to W1: Oct 2-4 dates, no next set, no night, on the day
// itself. Falls back to W2 when there are no day dates to read.
function _w2BeganMs(cfg, w, shift) {
  const nums = Object.keys((cfg && cfg.dayDates) || {}).map(Number).sort((a, b) => a - b);
  const d1 = nums.length ? cfg.dayDates[nums[0]] : null;
  if (!d1 || typeof d1.midnightUtc !== "number") return w.W2;
  return Math.min(w.W2, d1.midnightUtc + shift + 8 * 3600000);
}
// When W1 has wrapped (ruling 2026-09-29): its last festival night closes at
// 08:00 local the morning after its last day (the same night window), so a
// Sunday-night after-party still reads W1. Never later than W2 beginning.
// Falls back to _w2BeganMs when there are no day dates to read.
function _w1WrappedMs(cfg, w, shift) {
  const began = _w2BeganMs(cfg, w, shift);
  const nums = Object.keys((cfg && cfg.dayDates) || {}).map(Number).sort((a, b) => a - b);
  const last = nums.length ? cfg.dayDates[nums[nums.length - 1]] : null;
  if (!last || typeof last.midnightUtc !== "number") return began;
  return Math.min(began, last.midnightUtc + 32 * 3600000);
}
function _weekendShiftMs(cfg, nowMs, savedIds) {
  const w = cfg && cfg.weekendStartMs;
  if (!w || typeof w.W1 !== "number" || typeof w.W2 !== "number") return 0;
  const shift = w.W2 - w.W1;
  if (!(shift > 0)) return 0;
  const now = typeof nowMs === "number" ? nowMs : Date.now();
  if (now >= _w1WrappedMs(cfg, w, shift)) return shift; // clock wins outright
  const chosen = chosenWeekend(cfg);                   // else: the weekend they picked
  if (chosen) return chosen === "W2" ? shift : 0;
  try {                                                // else: what did they save?
    if (Array.isArray(savedIds)) return _weekendMajorityIsW2(savedIds) ? shift : 0;
    const raw = localStorage.getItem(`${cfg.id}_saved_v1`) || "[]";
    if (_wkMemo && _wkMemo.fid === cfg.id && _wkMemo.raw === raw) return _wkMemo.shift;
    const out = _weekendMajorityIsW2(JSON.parse(raw)) ? shift : 0;
    _wkMemo = { fid: cfg.id, raw, shift: out };
    return out;
  } catch {}
  return 0;
}

// ── A weekend the USER picks ──
// When every act plays both weekends (Coachella 2027's announced lineup: the
// same acts on the same weekday, W1 and W2), the lineup cannot say which
// weekend someone is going to, and the saved-majority rule above has nothing
// to count — it would silently answer W1. Then the weekend is the user's
// choice, stored per festival in `${fid}_weekend_v1` ("W1" | "W2"); unset
// means not chosen yet, and the lineup ASKS. A festival whose acts are tagged
// per weekend (ACL) is not a choice festival: nothing writes the key for it,
// so the clock-then-majority resolver above is unchanged there.
// One saved id = one billing on whichever weekend is chosen: switching the
// weekend never adds, drops or duplicates a save.
function weekendIsUsersChoice(cfg, artists) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  const w = c && c.weekendStartMs;
  if (c.untimedShortlist === false || !w || typeof w.W1 !== "number" || typeof w.W2 !== "number") return false;
  const arts = artists || ((typeof _DATA_SETS !== "undefined" && _DATA_SETS[c.id]) || {}).artists || [];
  return arts.length > 0 && arts.every(a => !a.weekend || a.weekend === "both");
}
function chosenWeekend(cfg) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  if (!c || !c.id || !c.weekendStartMs) return null;
  try { const v = localStorage.getItem(`${c.id}_weekend_v1`); return v === "W1" || v === "W2" ? v : null; }
  catch { return null; }
}
function chooseWeekend(cfg, wk) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  if (!c || !c.id || (wk !== "W1" && wk !== "W2") || !weekendIsUsersChoice(c)) return false;
  try { localStorage.setItem(`${c.id}_weekend_v1`, wk); } catch { return false; }
  _wkMemo = null; _nowCache = null;
  return true;
}
// "Apr 16–18, 2027": a weekend's own dates, from dayDates + its shift.
function weekendDatesText(cfg, wk) {
  const c = cfg || FESTIVAL_CONFIG;
  const nums = Object.keys((c && c.dayDates) || {}).map(Number).sort((a, b) => a - b);
  if (!nums.length) return "";
  const sh = (festivalWeekendShifts(c).find(s => s.weekend === wk) || { shift: 0 }).shift;
  const M = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const at = n => { const d = c.dayDates[n]; return new Date((typeof d.midnightUtc === "number" ? d.midnightUtc : Date.UTC(d.y, d.m, d.d)) + sh); };
  const a = at(nums[0]), b = at(nums[nums.length - 1]);
  const am = M[a.getUTCMonth()], bm = M[b.getUTCMonth()];
  return am === bm ? `${am} ${a.getUTCDate()}–${b.getUTCDate()}, ${b.getUTCFullYear()}`
                   : `${am} ${a.getUTCDate()} – ${bm} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
}
// A lineup with NO published set time at all (announced lineup, schedule to
// come). Timing-dependent doors — the timetable, Build My Night, calendar
// export, a printed schedule — have nothing true to say, and the saved list
// is a SHORTLIST, not a plan.
function lineupHasNoTimes(artists) {
  // weekend-exempt: "is any set timed at all" spans both weekends; one timed
  // set on either weekend ends the shortlist for the whole festival.
  const arts = artists || (typeof window !== "undefined" && window.ARTISTS) || ARTISTS || [];
  return arts.length > 0 && arts.every(a => !a.start);
}
// The shortlist experience (weekend choice, Shortlist chip, text share, no
// My night/Calendar) applies to EVERY lineup with no set time yet; a festival
// opts out with config.untimedShortlist: false.
function shortlistMode(cfg, artists) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  return !!c && c.untimedShortlist !== false && lineupHasNoTimes(artists);
}

// Which weekend is active, as a label. Null when the festival has only one.
function activeWeekend(cfg, nowMs, savedIds) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  if (!c || !c.weekendStartMs) return null;
  return _weekendShiftMs(c, nowMs, savedIds) ? "W2" : "W1";
}

// ── THE ACTIVE LINEUP — one filtered source, not a guard per consumer ──
//
// Three review rounds each surfaced another unfiltered read path (now/next,
// starting-soon and the ICS export; then the reminder scheduler; then GPS
// auto-attendance and the set-starting cinematic) because a per-act guard
// had to be REMEMBERED at every call site. An AST scan of the .jsx settled
// how far that goes: 42 reads search the lineup by day/start/end. Six had
// been named. Enumeration was never going to converge — so the read paths
// take a filtered source instead of carrying a filter.
//
// ARTISTS itself stays whole, deliberately. 76 further reads look an artist
// up BY ID — a saved id, an attended id, moment.artistId — to put a name on
// a memory or a recap card. The resolver above is clock-first by founder
// ruling, so from W1's wrap (Oct 5, 08:00) it answers "W2" for good;
// filtering the global would leave a Weekend 1 attendee's memories
// permanently nameless. Identity
// reads the whole lineup. The SCHEDULE reads this.
//
// Single-weekend festivals get the SAME ARRAY BACK — identical reference, not
// merely equal — so the other 18 festivals cannot be affected by any of it.
let _lineupMemo = null;                                // { src, wk, list }
function lineupFor(weekend) {
  const all = (typeof window !== "undefined" && window.ARTISTS) || ARTISTS || [];
  if (!weekend || weekend === "all") return all;
  if (_lineupMemo && _lineupMemo.src === all && _lineupMemo.wk === weekend) return _lineupMemo.list;
  const list = all.filter(a => actPlaysWeekend(a, weekend));
  _lineupMemo = { src: all, wk: weekend, list };
  return list;
}

// The lineup for the weekend the user is actually on. savedIds: pass the list
// you are acting on when it is not the persisted one — the lineup modal hands
// Build My Night and the ICS export an in-progress selection that is not
// written to storage until Save, and inferring from storage while acting on
// that selection reads one list and acts on another.
function activeLineup(savedIds) {
  return lineupFor(activeWeekend(null, undefined, savedIds));
}

// ── SAVED SETS THE LINEUP STILL CARRIES — one view for every saved-set surface ──
//
// A saved id outlives its act: an official lineup can drop a set after
// someone saved it (CRSSD Fall 2026 lost Skepta Más Tiempo between two
// official renderings). Storage and the cloud row keep EVERY id, orphans
// included, until an explicit data-retention decision: an act that comes back
// comes back saved, and a sign-in union merges what each side holds. What the
// user SEES and COUNTS is this view: ids the active festival's whole lineup
// (both weekends, identity, not schedule) still carries, in saved order.
// Counts, empty states, Search, Saved by day, sharing and crew broadcasts
// read it; toggles, storage and cloud sync write the raw list.
function savedInLineup(savedIds) {
  if (!Array.isArray(savedIds) || !savedIds.length) return [];
  const known = new Set(lineupFor("all").map(a => a.id));
  return savedIds.filter(id => known.has(id));
}

// ── Split the night (L3, Oct 16 spec) ─────────────────────────────────────
// A saved set can carry an ATTEND WINDOW: the part of it the user plans to be
// there for ("Vintage Culture 2:00–3:00, then PAWSA 3:00–4:00"). Clashes are
// computed over those windows, so a split that removes the overlap clears the
// clash everywhere. "Keep both" accepts a pair: it still overlaps, but it is a
// choice, not an alarm. ONE predicate (setsClash) answers "is this a clash?"
// for every door: Lineup chips and day counts, Tonight's plan, its banner and
// resolver, alerts, the switcher's per-festival count.
// Stores: `${fid}_attend_v1` = { setId: { start, end, with } } (with = the set
// it was split against, so the row can reopen that split); accepted pairs keep
// the v141 key plursky_conflicts_kept_both_v1 so earlier "Keep both" taps hold.
// v1 scope: device only — no share card, crew, recap or server sync.
const CLASH_KEPT_BOTH_KEY = "plursky_conflicts_kept_both_v1";
const SPLIT_STEP_MIN = 5;
function _l3Read(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key) || "null"); return v == null ? fallback : v; } catch { return fallback; }
}
function _l3Changed() { try { window.dispatchEvent(new CustomEvent("plursky:attend-change")); } catch {} }
function _attendKey(fid) { return `${fid || FESTIVAL_CONFIG.id}_attend_v1`; }
function attendWindows(fid) {
  const v = _l3Read(_attendKey(fid), {});
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
// Minutes on the festival night → "HH:MM" (folds past midnight back to 00–07).
function nightMinToHHMM(m) {
  const h = Math.floor(m / 60) % 24, mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
// The lineup a festival carries now (identity, every weekend): the active
// festival's from window ARTISTS, any other from its own data set (bare
// ARTISTS is always the ACTIVE festival's, CLAUDE.md §5).
function _attendLineup(fid) {
  const id = fid || FESTIVAL_CONFIG.id;
  if (id === FESTIVAL_CONFIG.id) return lineupFor("all");
  const ds = (typeof window !== "undefined" && window._DATA_SETS) || {};
  return (ds[id] && Array.isArray(ds[id].artists)) ? ds[id].artists : [];
}
// A stored window is usable for `a` when it is a non-empty part of the set's
// published time and not the whole of it. Malformed state (null, a string,
// missing or non-"HH:MM" ends) reads NaN and fails every comparison.
function _attendFits(a, w) {
  if (!a || !w || typeof w !== "object") return false;
  const s = toNightMin(a.start), e = toNightMin(a.end), ws = toNightMin(w.start), we = toNightMin(w.end);
  return ws >= s && we <= e && ws < we && !(ws === s && we === e);
}
// Same festival night: the act's festival day (its night, so a 01:00 set
// belongs to the evening before) and a weekend both play, the rule
// _schedClash and the plan status use. Not calendar dates.
function _attendSameNight(a, b) {
  return a.day === b.day && _attendSameWeekend(a, b);
}
// Both can be seen on one weekend: untagged, "both", or the same tag.
function _attendSameWeekend(a, b) {
  const wa = a.weekend, wb = b.weekend;
  return !wa || !wb || wa === "both" || wb === "both" || wa === wb;
}
// The part of `a` the user will be at: their window while it still sits inside
// the set's published time, else the whole set. A schedule change that moves
// the set out from under a window drops the window rather than trusting it.
// `savedIds` stands in for the stored saves when a screen previews a selection
// it has not written yet (Build My Night: Codex P2 on #335).
function attendWindow(a, fid, savedIds) {
  const whole = { start: a && a.start, end: a && a.end, partial: false, with: null };
  if (!a || !a.start || !a.end) return whole;
  const all = attendWindows(fid), w = all[a.id];
  if (!_attendFits(a, w)) return whole;
  // A split only holds while BOTH halves do. The partner must still be saved
  // (drop "Keep this", an unsave or a sync of the partner, and the window goes
  // with it), still in this festival's lineup (a schedule update can drop the
  // act while its raw saved id stays, see savedInLineup), still on the same
  // festival night (an update can move it to another night or weekend while
  // its clock times still contain the old half: Codex P2 on #335), and still
  // carry its own valid half pointing back here. Otherwise the user's plan for this set
  // is the whole set again: clash, status and reminders follow it. The stored
  // windows are kept, not deleted, the way an orphan saved id is kept.
  if (w.with) {
    const saved = savedIds || _l3Read(`${fid || FESTIVAL_CONFIG.id}_saved_v1`, []);
    if (Array.isArray(saved) && !saved.includes(w.with)) return whole;
    const partner = _attendLineup(fid).find(x => x.id === w.with);
    const back = all[w.with];
    if (!partner || !_attendSameNight(a, partner) || !back || back.with !== a.id || !_attendFits(partner, back)) return whole;
  }
  return { start: w.start, end: w.end, partial: true, with: w.with || null };
}
// The row line for a partial window: "2:00 AM → you leave 3:00 AM" (you leave
// early), "you arrive 3:00 AM" (you come late), or both ends when it is both.
function attendWindowLabel(a, win) {
  const w = win || attendWindow(a);
  if (!w.partial) return "";
  const late = w.start !== a.start, early = w.end !== a.end;
  if (late && early) return `You're there ${fmt12(w.start)} → ${fmt12(w.end)}`;
  return late ? `You arrive ${fmt12(w.start)} → ${fmt12(a.end)}` : `${fmt12(a.start)} → you leave ${fmt12(w.end)}`;
}
function setAttendWindow(id, start, end, withId, fid) {
  const all = attendWindows(fid);
  all[id] = { start, end, ...(withId ? { with: withId } : {}) };
  try { localStorage.setItem(_attendKey(fid), JSON.stringify(all)); } catch {}
  _l3Changed();
}
function resetAttendWindow(id, fid) {
  const all = attendWindows(fid);
  if (!(id in all)) return;
  delete all[id];
  try { localStorage.setItem(_attendKey(fid), JSON.stringify(all)); } catch {}
  _l3Changed();
}
function clashPairKey(idA, idB) { return [idA, idB].sort().join("|"); }
function _acceptedPairs() { const v = _l3Read(CLASH_KEPT_BOTH_KEY, []); return new Set(Array.isArray(v) ? v : []); }
function clashAccepted(a, b) { return !!a && !!b && _acceptedPairs().has(clashPairKey(a.id, b.id)); }
function acceptClash(a, b) {
  const s = _acceptedPairs(); s.add(clashPairKey(a.id, b.id));
  try { localStorage.setItem(CLASH_KEPT_BOTH_KEY, JSON.stringify([...s])); } catch {}
  _l3Changed();
}
// Overlap of what the user will actually attend.
function attendOverlaps(a, b, fid, savedIds) { return overlaps(attendWindow(a, fid, savedIds), attendWindow(b, fid, savedIds)); }
// THE clash predicate: the attend windows overlap and the pair is not accepted.
function setsClash(a, b, fid, savedIds) { return attendOverlaps(a, b, fid, savedIds) && !clashAccepted(a, b); }
// Kept both: they still overlap, by the user's choice.
function setsOverlapAccepted(a, b, fid, savedIds) { return attendOverlaps(a, b, fid, savedIds) && clashAccepted(a, b); }
// The split of an overlapping pair at `switchMin`: the set that starts first
// keeps [its start, switch), the other keeps [switch, its end]. Both halves
// must be non-empty or attendWindow drops the window and the clash survives
// the confirm (Codex P1 on #335: two sets starting together made a zero-length
// first half). So the range is [max(later start, first start + step),
// min(earlier end, second end - step)]; `ok` is false when no such split
// exists (or either set is missing or untimed) and no split is offered.
// Default: the low end.
function splitRange(a, b) {
  if (!a || !b || !a.start || !a.end || !b.start || !b.end) return { first: null, second: null, lo: 0, hi: -1, def: 0, ok: false };
  // Same start and end: the lower id goes first, so argument order never
  // decides which set keeps the early half (a tie-break is a policy).
  const [first, second] = [a, b].sort((x, y) => toNightMin(x.start) - toNightMin(y.start) || toNightMin(x.end) - toNightMin(y.end) || String(x.id).localeCompare(String(y.id)));
  const lo = Math.max(toNightMin(second.start), toNightMin(first.start) + SPLIT_STEP_MIN);
  const hi = Math.min(toNightMin(first.end), toNightMin(second.end) - SPLIT_STEP_MIN);
  return { first, second, lo, hi, def: lo, ok: lo <= hi };
}
// THE switch grid, one rule for the slider, its preview, the confirm and what
// is saved: 5-minute steps anchored at `lo` (the range input's own step base),
// never past `hi`. Rounding from midnight instead saved 22:10 for a previewed
// 22:12 when lo was 22:07 (Codex P2 on #335). Anything unreadable is `lo`.
function snapSplitSwitch(v, lo, hi) {
  const n = Number(v);
  if (!Number.isFinite(n) || !(lo <= hi)) return lo;
  const top = lo + Math.floor((hi - lo) / SPLIT_STEP_MIN) * SPLIT_STEP_MIN;
  return Math.min(top, Math.max(lo, lo + Math.round((n - lo) / SPLIT_STEP_MIN) * SPLIT_STEP_MIN));
}
// One split per act: each act stores one window with one partner, so
// splitting it again with a different act would overwrite the first split and
// bring its cleared clash back (Codex P1 on #335). The new split is refused
// instead and the first one kept; the user resets the first split to choose
// another partner. "Paired" is attendWindow's answer, so
// a partner that was unsaved or left the lineup locks nothing; re-splitting
// the same pair adjusts it. Returns { act, partner } for the blocking split,
// or null when the pair may be split.
function splitBlocker(a, b, fid) {
  for (const [x, other] of [[a, b], [b, a]]) {
    if (!x || !other) continue;
    const w = attendWindow(x, fid);
    if (w.partial && w.with && w.with !== other.id) {
      const partner = _attendLineup(fid).find(p => p.id === w.with);
      if (partner) return { act: x, partner };
    }
  }
  return null;
}
// Writes both halves or nothing; true when the split was saved.
function splitNight(a, b, switchMin, fid) {
  const { first, second, lo, hi, ok } = splitRange(a, b);
  if (!ok || splitBlocker(a, b, fid)) return false;
  const sw = snapSplitSwitch(switchMin, lo, hi);
  setAttendWindow(first.id, first.start, nightMinToHHMM(sw), second.id, fid);
  setAttendWindow(second.id, nightMinToHHMM(sw), second.end, first.id, fid);
  return true;
}
// ── Clash solver ─────────────────────────────────────────────────────────
// One suggestion per clashing pair, with the reason that decided it, or null
// when nothing on record tells the two apart: the solver never guesses. The
// rules run in order and the first one that separates the pair decides:
//   1. plays again: only one of the two has another timed set on a LATER
//      night the user can reach (same weekend), so keeping the other loses
//      nothing. Later only: an earlier night may already be over;
//   2. your music: only one is in the Spotify matches;
//   3. split: a switch exists that gives each set CLASH_SPLIT_MIN_MIN or more;
//      the switch is the middle of the split range, on the 5-minute grid.
// No rule ranks by tier: most lineups derive it from the start hour
// (data.jsx _aclMk, the EDC builder), so it is a time slot, not a billing,
// and "headline" would be a claim the data does not make.
// Pure for a given ctx { lineup, matchedIds, dayLabel }, and the answer is the
// same for (a, b) and (b, a): a tie-break is a policy, never argument order.
const CLASH_SPLIT_MIN_MIN = 30;
function _clashName(a) { return String((a && a.name) || "").trim().toLowerCase(); }
function clashPlaysAgain(a, lineup) {
  if (!a) return null;
  const n = _clashName(a);
  const again = (lineup || []).filter(x => x && x.id !== a.id && x.start && x.end && _clashName(x) === n
    && x.day > a.day && _attendSameWeekend(a, x));
  return again.sort((x, y) => x.day - y.day || toNightMin(x.start) - toNightMin(y.start) || String(x.id).localeCompare(String(y.id)))[0] || null;
}
function clashSuggestion(a, b, ctx) {
  if (!a || !b || a.id === b.id) return null;
  const c = ctx || {};
  const lineup = c.lineup || _attendLineup(c.fid);
  const matched = new Set(c.matchedIds || _l3Read("spotify_matched_ids_v1", []) || []);
  const dayLabel = c.dayLabel || (d => { const x = (typeof DAYS !== "undefined" ? DAYS : []).find(y => y.n === d); return x ? x.label : `Day ${d}`; });
  const keep = (k, d, rule, reason) => ({ kind: "keep", keepId: k.id, dropId: d.id, rule, reason });
  // 1. plays again
  const againA = clashPlaysAgain(a, lineup), againB = clashPlaysAgain(b, lineup);
  if (!!againA !== !!againB) {
    const [goes, stays, at] = againA ? [a, b, againA] : [b, a, againB];
    return keep(stays, goes, "plays-again", `Keep ${actDisplayName(stays.name)}. ${actDisplayName(goes.name)} plays again ${dayLabel(at.day)} at ${fmt12(at.start)}.`);
  }
  // 2. your music
  const mA = matched.has(a.id), mB = matched.has(b.id);
  if (mA !== mB) {
    const [k, d] = mA ? [a, b] : [b, a];
    return keep(k, d, "your-music", `Keep ${actDisplayName(k.name)}. It is in your Spotify artists.`);
  }
  // 3. split
  const r = splitRange(a, b);
  if (r.ok) {
    const sw = snapSplitSwitch((r.lo + r.hi) / 2, r.lo, r.hi);
    const firstMin = sw - toNightMin(r.first.start), secondMin = toNightMin(r.second.end) - sw;
    if (firstMin >= CLASH_SPLIT_MIN_MIN && secondMin >= CLASH_SPLIT_MIN_MIN) {
      return { kind: "split", firstId: r.first.id, secondId: r.second.id, switchMin: sw, rule: "split",
        reason: `Split: ${actDisplayName(r.first.name)} until ${fmt12(nightMinToHHMM(sw))}, then ${actDisplayName(r.second.name)} (${firstMin} and ${secondMin} min).` };
    }
  }
  return null;
}

// Re-renders a screen when a window or an accepted pair changes (any screen,
// any tab). Read it into a memo's deps so counts recompute.
function useAttendVersion() {
  const [v, setV] = React.useState(0);
  React.useEffect(() => {
    const f = () => setV(x => x + 1);
    window.addEventListener("plursky:attend-change", f);
    return () => window.removeEventListener("plursky:attend-change", f);
  }, []);
  return v;
}

// ── Keep alerts (L5) ──────────────────────────────────────────────────────
// A set that loses a clash ("Keep this" on the other one) is unsaved, so the
// saved-set reminder for it goes silent. The user can keep its reminder, per
// set: `${fid}_alerts_kept_v1` = [setId]. Keeping alerts is NOT a save: the
// set stays out of `saved`, so clashes, the banner, counts and the resolver
// never see it. Only the reminder paths read it, through reminderSetIds.
// Changes fire plursky:attend-change so the app's reschedule effect re-runs.
// Losers are remembered for this session only (a quiet offer at resolve time);
// what the user keeps is persisted.
function _alertsKeptKey(fid) { return `${fid || FESTIVAL_CONFIG.id}_alerts_kept_v1`; }
function alertsKeptIds(fid) {
  const v = _l3Read(_alertsKeptKey(fid), []);
  return Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
}
function setAlertsKept(id, on, fid) {
  const cur = alertsKeptIds(fid);
  const next = on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter(x => x !== id);
  if (next.length === cur.length && next.every((x, i) => x === cur[i])) return;
  try { localStorage.setItem(_alertsKeptKey(fid), JSON.stringify(next)); } catch {}
  _l3Changed();
}
// A set saved again is reminded as a saved set; its keep-alerts entry goes so
// a later unsave silences it, the way an unsave always has.
function pruneAlertsKept(savedIds, fid) {
  const saved = new Set(savedIds || []);
  const cur = alertsKeptIds(fid);
  if (cur.some(id => saved.has(id))) {
    try { localStorage.setItem(_alertsKeptKey(fid), JSON.stringify(cur.filter(id => !saved.has(id)))); } catch {}
    _l3Changed();
  }
}
// THE reminder list: saved sets, then alerts-kept sets not saved. Every
// reminder path (native, web, in-app) reads this; clashes never do.
function reminderSetIds(savedIds, fid) {
  const saved = Array.isArray(savedIds) ? savedIds : [];
  return [...saved, ...alertsKeptIds(fid).filter(id => !saved.includes(id))];
}
const _CLASH_LOSERS = new Set();
function noteClashLoser(id) { if (id && !_CLASH_LOSERS.has(id)) { _CLASH_LOSERS.add(id); _l3Changed(); } }
function clashLoserIds() { return [..._CLASH_LOSERS]; }

// The weekend a MOMENT belongs to, read off its own capture time — the
// moment's datum, the way artistDayDate reads the act's. The session resolver
// is clock-first, so from W1's wrap (Oct 5) it answers W2 for good, and a
// Weekend 1 photo retagged after that was offered Weekend 2's acts only
// (round 5). takenAt is a wall-clock "YYYY-MM-DD HH:MM[:SS]"; the cut is the midpoint between the two
// weekend starts, days from either, so a few hours of zone slack cannot flip
// it. Null for a single-weekend festival or an unreadable date.
function momentWeekend(takenAt, cfg) {
  const c = cfg || (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  const w = c && c.weekendStartMs;
  if (!w || typeof w.W1 !== "number" || typeof w.W2 !== "number" || !(w.W2 > w.W1)) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(takenAt || ""));
  if (!m) return null;
  const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - (c.utcOffsetHours || 0) * 3600000;
  return ms >= (w.W1 + w.W2) / 2 ? "W2" : "W1";
}

// The lineup a moment's retag picker offers: the weekend it was captured in,
// or the session's when the moment carries no readable capture time.
function momentLineup(m) {
  const wk = momentWeekend(m && m.takenAt);
  return wk ? lineupFor(wk) : activeLineup();
}

// The one place day -> date is resolved. Returns the dayDates entry shifted
// onto the user's actual weekend, with m/d re-derived from the shifted
// instant so LABELS move with the timestamps instead of drifting apart.
// Reads window.FESTIVAL_CONFIG at CALL time so it follows a festival switch.
function _shiftDayDate(d, shift) {
  if (!d || !shift) return d;
  const at = new Date(d.midnightUtc + shift);
  return { ...d, midnightUtc: d.midnightUtc + shift, m: at.getUTCMonth(), d: at.getUTCDate() };
}

function dayDateFor(day, nowMs, savedIds) {
  const cfg = (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  const d = cfg && cfg.dayDates && cfg.dayDates[day];
  if (!d) return null;
  return _shiftDayDate(d, _weekendShiftMs(cfg, nowMs, savedIds));
}

// Dates for the weekend a given ACT actually plays.
//
// dayDateFor answers for the SESSION; this answers for the act, and an act
// that carries a weekend tag needs nothing inferred — a W1-only set is on
// Weekend 1's dates and a W2-only set is on Weekend 2's, whatever the session
// resolved to. That is what closes the calendar-export hole: threading a
// saved-id list through date resolution so the inference could be steered was
// plumbing around a question the datum already answers. Untagged and
// both-weekend acts have no answer of their own, so they take the session's.
function artistDayDate(a, nowMs, savedIds) {
  if (!a) return null;
  const cfg = (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  const d = cfg && cfg.dayDates && cfg.dayDates[a.day];
  if (!d) return null;
  if (a.weekend === "W1") return d;                    // the base dates ARE W1
  if (a.weekend === "W2") {
    const w = cfg && cfg.weekendStartMs;
    const shift = (w && typeof w.W1 === "number" && typeof w.W2 === "number") ? w.W2 - w.W1 : 0;
    return _shiftDayDate(d, shift > 0 ? shift : 0);
  }
  return dayDateFor(a.day, nowMs, savedIds);
}

// ── Festival wall-clock → UTC instant ──────────────────────────────────────
// THE conversion from "HH:MM on festival day n" to an absolute time. Before
// 08:00 is still the same festival night (toNightMin's rule), so it lands on
// the next calendar day. The tz step matters on a DST night: Escape's
// Oct 31 → Nov 1 falls back at 02:00, and midnightUtc + hours put every later
// set an hour late. A night with no transition (every live festival today)
// returns that plain sum. Null for a blank (TBA) time or an unknown day.
// On a FALL-BACK night the transition wall time itself (02:00) is read as the
// end of the first pass, i.e. the transition instant: Escape's "Festival Hours
// 4PM-2AM" close is 02:00 PDT = 09:00Z, not 02:00 PST an hour later (lane
// ruling 2026-10-26). 01:xx stays the first (PDT) pass; 02:01 on is PST.
const _tzFmt = {};
const _tzNightShifts = {};
function _utcOffsetMs(tz, ms) {
  const f = _tzFmt[tz] || (_tzFmt[tz] = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit" }));
  const p = {};
  for (const x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
}
function _wallMs(dayDate, hhmm, tz) {
  const t = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  if (!dayDate || !t) return null;
  const h = +t[1], m = +t[2];
  const naive = dayDate.midnightUtc + ((h < 8 ? h + 24 : h) * 60 + m) * 60000;
  if (!tz || typeof Intl === "undefined") return naive;
  try {
    const key = tz + "|" + dayDate.midnightUtc;
    if (!(key in _tzNightShifts)) {
      const o0 = _utcOffsetMs(tz, dayDate.midnightUtc);
      _tzNightShifts[key] = _utcOffsetMs(tz, dayDate.midnightUtc + 32 * 3600000) === o0 ? null : o0;
    }
    const o0 = _tzNightShifts[key];
    if (o0 === null) return naive;
    // Fall-back night (the offset drops overnight): read the offset one
    // second before the candidate instant, so the 02:00 boundary keeps the
    // pre-transition offset. A whole second, because _utcOffsetMs works in
    // whole seconds. A spring-forward night keeps the exact-instant read.
    const back = _utcOffsetMs(tz, dayDate.midnightUtc + 32 * 3600000) < o0 ? 1000 : 0;
    let ms = naive;
    for (let i = 0; i < 2; i++) ms = naive + o0 - _utcOffsetMs(tz, ms - back);
    return ms;
  } catch { return naive; }
}

// artistDayDate for ANY festival's config, not just the active one: the base
// dates, shifted a week for a W2-only act. The schedule diff reads feeds of
// festivals that are not active, so it cannot go through window.FESTIVAL_CONFIG.
function _cfgActDayDate(cfg, a) {
  const d = cfg && cfg.dayDates && a && cfg.dayDates[a.day];
  if (!d || a.weekend !== "W2") return d || null;
  const w = cfg.weekendStartMs;
  const shift = w && typeof w.W1 === "number" && typeof w.W2 === "number" ? w.W2 - w.W1 : 0;
  return shift > 0 ? _shiftDayDate(d, shift) : d;
}

// ── Set-level attendance: presence intervals → full / partial verdict ──────
// Pure logic only (set-attendance spec PR 1): nothing here reads GPS, stores
// anything or renders. What was observed is a list of presence intervals per
// stage; the verdict is DERIVED from them and the set's published window,
// never stored on its own. Every surface asks attendanceVerdict, none
// re-derives it (one policy, many doors).
//   full     presence ≥ 85% of the set, and within 10 min of BOTH ends
//   partial  ≥ 15 min or ≥ 25% of the set, not full ("≈ 30 of 60 min")
//   brief    less than that: not caught, not shown
//   unknown  caught, length not claimable: a photo point only, or a
//            third_party window (an unverified time never earns full/partial)
//   none     no evidence at this stage
// Blank times (TBA or an unresolved time) never claim the set: the verdict
// is "unknown", caught false, and only the stage + clock span is reported.
const ATTEND_GAP_MS = 5 * 60000;          // a fix gap longer than this closes a run
const ATTEND_GRACE_MS = 5 * 60000;        // late starts and walk-ups, either side
const ATTEND_FULL_SHARE = 0.85;
const ATTEND_FULL_EDGE_MS = 10 * 60000;
const ATTEND_PARTIAL_MS = 15 * 60000;
const ATTEND_PARTIAL_SHARE = 0.25;
const ATTEND_PHOTO_MS = 2 * 60000;        // a photo is a point, capture time ± 2 min

// Great-circle distance in meters. Here, not in photo-tag.jsx, because the
// stage fix gate below needs it and data.jsx loads first.
function _haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// The one fix gate (set-attendance spec PR 2): a GPS fix → a trusted stage,
// or the reason there isn't one. Stale, coarse (no accuracy counts as
// coarse), outside the radius, or too close to call between two stages all
// give no stage, and the measurements come back either way. Live Set Check-in
// and the attendance geofence both ask this; only their rules differ.
// Attendance: LIVE is the map's freshness (60 s, 120 s in battery saver), the
// radius stays today's 140 m, accuracy and margin are Check-in's.
const STAGE_FIX_ATTEND = { maxAgeMs: 60000, maxAccM: 100, maxDistM: 140, minMarginM: 35 };
const STAGE_FIX_ATTEND_SAVER = { maxAgeMs: 120000, maxAccM: 100, maxDistM: 140, minMarginM: 35 };
// The photo tagger (SPEC-179): the same accuracy, radius and margin, with no
// freshness rule, because a photo's fix is read at the moment it was taken.
const STAGE_FIX_PHOTO = { maxAgeMs: Infinity, maxAccM: 100, maxDistM: 140, minMarginM: 35 };
function stageFixGate(anchors, fix, atMs, rules) {
  if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return { status: fix && fix.denied ? "denied" : "none" };
  const accM = Number.isFinite(fix.accuracy) ? fix.accuracy : null;
  if (!anchors || !anchors.length) return { status: "no-anchors", accM };
  const d = anchors.map(a => ({ stageId: a.stageId, dist: _haversineMeters(fix.lat, fix.lng, a.lat, a.lng) }))
    .sort((x, y) => x.dist - y.dist || String(x.stageId).localeCompare(String(y.stageId)));
  const out = { accM, distM: d[0].dist, marginM: d.length > 1 ? d[1].dist - d[0].dist : null };
  if (typeof fix.timestamp === "number" && atMs - fix.timestamp > rules.maxAgeMs) return { ...out, status: "stale" };
  if (accM == null || accM > rules.maxAccM) return { ...out, status: "coarse" };
  if (d[0].dist > rules.maxDistM) return { ...out, status: "outside" };
  if (out.marginM != null && out.marginM < rules.minMarginM) return { ...out, status: "ambiguous" };
  return { ...out, status: "trusted", stageId: d[0].stageId };
}

// A moment's capture accuracy (metres, the ~68% radius) as recorded, or null
// when none was. Never defaulted: a missing value stays unknown. Every surface
// that draws a photo's fix (the Memories lens, the real map) asks these two,
// so the precise/coarse line is the tagger's own maxAccM, in one place.
function photoFixAccM(m) {
  const a = m && m.gpsAccM;
  return typeof a === "number" && Number.isFinite(a) && a > 0 ? a : null;
}
function photoFixAccClass(acc) {
  if (acc == null) return "unknown";
  return acc <= STAGE_FIX_PHOTO.maxAccM ? "precise" : "coarse";
}
// Only measured stage positions (osm / crowd) may fire automatic attendance.
// A poster read, a provisional pin or a derived point is a guess about where
// a stage is, and a guess must not mark a set (founder, 2026-10-20).
// A stage this phone calibrated on site (two agreeing taps, chrome.jsx
// stageCalibrationAnchors) also counts, on this phone only, and only for a
// stage with no measured position. Those come back only once every stage with
// a set has one, so a fix near an unplaced stage is never pinned to its
// neighbour.
function attendEvidenceAnchors(cfg) {
  const measured = ((typeof resolvedStageAnchors === "function") ? resolvedStageAnchors(cfg) : ((cfg && cfg.gpsAnchors) || []))
    .filter(a => { const s = a.anchorSource || a.src; return s === "osm" || s === "crowd"; });
  if (!cfg || !cfg.id || typeof stageCalibrationAnchors !== "function") return measured;
  const have = new Set(measured.map(a => a.stageId));
  return measured.concat(stageCalibrationAnchors(cfg, have));
}

// Raw samples ({ lat, lng, accuracy, timestamp, atMs }) → the qualifying
// fixes attendFixesToIntervals takes. atMs is when the app received the
// sample (freshness); the fix counts at its own timestamp. A sample the gate
// does not trust is dropped, never guessed onto a stage.
function attendQualifyFixes(samples, anchors, rules = STAGE_FIX_ATTEND) {
  const out = [];
  for (const f of samples || []) {
    if (!f) continue;
    const ms = typeof f.timestamp === "number" ? f.timestamp : f.atMs;
    const g = stageFixGate(anchors, f, typeof f.atMs === "number" ? f.atMs : ms, rules);
    if (g.status === "trusted" && typeof ms === "number") out.push({ ms, stageId: g.stageId });
  }
  return out;
}

// Qualifying GPS fixes ({ ms, stageId }, already through the fix gate) →
// runs per stage. Sorted by time then stage, so the input's array order can
// never decide a run (a tie-break is a policy). A fix for another stage, or a
// gap over gapMs, closes the run; a lone fix is a zero-length run.
function attendFixesToIntervals(fixes, gapMs = ATTEND_GAP_MS) {
  const ok = (fixes || []).filter(f => f && typeof f.ms === "number" && isFinite(f.ms) && f.stageId != null)
    .slice().sort((x, y) => x.ms - y.ms || String(x.stageId).localeCompare(String(y.stageId)));
  const out = {};
  let run = null;
  for (const f of ok) {
    if (run && run.stageId === f.stageId && f.ms - run.to <= gapMs) { run.to = f.ms; continue; }
    run = { stageId: f.stageId, from: f.ms, to: f.ms };
    (out[f.stageId] = out[f.stageId] || []).push(run);
  }
  for (const k of Object.keys(out)) out[k] = out[k].map(r => ({ from: r.from, to: r.to, src: "gps" }));
  return out;
}

// How far a set's published time can be trusted. Live lineups are the
// festival's own; a historical row carries its gather class (sourceClass).
function attendTimeClass(a) {
  if (!a || setTimeStatus(a) !== "confirmed" || _hhmmNightMin(a.end) == null) return "blank";
  return a.sourceClass === "third_party" ? "third_party" : "settled";
}

// The set's window as instants, on the weekend the evidence says. A W1/W2
// tag answers it; a both-weekend act on a two-weekend festival takes the
// weekend its presence falls in (more presence wins, W1 when there is none).
function attendSetWindowMs(a, cfg, runs) {
  const base = _cfgActDayDate(cfg, a);
  if (!base) return null;
  const win = d => {
    const s = _wallMs(d, a.start, cfg && cfg.tz), e = _wallMs(d, a.end, cfg && cfg.tz);
    return s != null && e != null && e > s ? { startMs: s, endMs: e } : null;
  };
  const w1 = win(base);
  const wk = cfg && cfg.weekendStartMs;
  const shift = a.weekend === "W1" || a.weekend === "W2" || !wk ? 0
    : (typeof wk.W1 === "number" && typeof wk.W2 === "number" ? wk.W2 - wk.W1 : 0);
  if (!(shift > 0) || !w1) return w1;
  const w2 = win(_shiftDayDate(base, shift));
  if (!w2) return w1;
  // A photo point counts as one millisecond here, so photo-only evidence on
  // Weekend 2 still picks Weekend 2.
  const score = w => _attendPresenceMs(runs, w) + (runs || []).filter(r => r.src === "photo" && r.from >= w.startMs - ATTEND_GRACE_MS && r.from <= w.endMs + ATTEND_GRACE_MS).length;
  return score(w2) > score(w1) ? w2 : w1;
}

function _attendPresenceMs(runs, w) {
  let ms = 0;
  for (const r of runs || []) if (r.src !== "photo") ms += Math.max(0, Math.min(r.to, w.endMs) - Math.max(r.from, w.startMs));
  return ms;
}

// intervals: { [stageId]: [{ from, to, src: "gps" | "photo" }] }.
// opts.manual ("full" | "partial") always wins and GPS never downgrades it.
function attendanceVerdict(a, intervals, cfg, opts = {}) {
  const timeClass = attendTimeClass(a);
  const runs = ((intervals && a && intervals[a.stage]) || []).filter(r => r && typeof r.from === "number" && typeof r.to === "number" && r.to >= r.from);
  const res = (verdict, caught, minutes, setMin, span) => ({ verdict, caught, minutes, setMin, timeClass, span: span || null });
  const span = rs => rs.length ? { from: Math.min(...rs.map(r => r.from)), to: Math.max(...rs.map(r => r.to)) } : null;
  const w = timeClass === "blank" ? null : attendSetWindowMs(a, cfg, runs);
  const setMin = w ? Math.round((w.endMs - w.startMs) / 60000) : null;
  if (opts.manual === "full" || opts.manual === "partial") return res(opts.manual, true, null, setMin, span(runs));
  if (!w) return runs.length ? res("unknown", false, null, null, span(runs)) : res("none", false, null, null, null);
  const lo = w.startMs - ATTEND_GRACE_MS, hi = w.endMs + ATTEND_GRACE_MS;
  const inside = runs.filter(r => r.to >= (r.src === "photo" ? lo - ATTEND_PHOTO_MS : lo) && r.from <= (r.src === "photo" ? hi + ATTEND_PHOTO_MS : hi));
  if (!inside.length) return res("none", false, null, setMin, null);
  const gps = inside.filter(r => r.src !== "photo");
  const P = _attendPresenceMs(gps, w), L = w.endMs - w.startMs;
  const minutes = Math.round(P / 60000);
  const reached = P >= ATTEND_PARTIAL_MS || P >= ATTEND_PARTIAL_SHARE * L;
  if (timeClass === "third_party") return reached || gps.length < inside.length ? res("unknown", true, minutes, setMin, span(inside)) : res("brief", false, minutes, setMin, span(inside));
  const first = gps.length ? Math.min(...gps.map(r => r.from)) : Infinity;
  const last = gps.length ? Math.max(...gps.map(r => r.to)) : -Infinity;
  // When you got there and when you left, as minutes into the set and before
  // its end: the receipt's only inputs. Never a time of day.
  const edges = { arrivedMin: Math.max(0, Math.round((first - w.startMs) / 60000)), leftEarlyMin: Math.max(0, Math.round((w.endMs - last) / 60000)) };
  if (P >= ATTEND_FULL_SHARE * L && first <= w.startMs + ATTEND_FULL_EDGE_MS && last >= w.endMs - ATTEND_FULL_EDGE_MS) return { ...res("full", true, minutes, setMin, span(inside)), ...edges };
  if (reached) return { ...res("partial", true, minutes, setMin, span(inside)), ...edges };
  if (gps.length < inside.length) return res("unknown", true, minutes, setMin, span(inside));   // a photo lifts it to caught, never to full
  return res("brief", false, minutes, setMin, span(inside));
}

// "Full set" / "≈ 30 of 60 min": the minutes round to 5 and always say ≈.
function attendanceVerdictLabel(v) {
  if (!v) return "";
  if (v.verdict === "full") return "Full set";
  const r5 = n => Math.max(5, Math.round(n / 5) * 5);
  if (v.verdict === "partial") return v.minutes != null && v.setMin ? `≈ ${r5(v.minutes)} of ${r5(v.setMin)} min` : "Part of the set";
  if (v.verdict === "unknown" && v.caught && v.minutes) return `≈ ${r5(v.minutes)} min`;
  return "";
}

// The set receipt: how the minutes fell, beside the label. "start to finish"
// / "arrived 25 min in, left 5 min early". Rounded to 5 like the label, and
// never a time of day or a place, so a screenshot shows neither. Only a full
// or part set the evidence timed carries arrivedMin, so a correction, an
// unknown length or a brief pass gets nothing.
function attendanceReceipt(v) {
  if (!v || v.arrivedMin == null || v.leftEarlyMin == null) return "";
  if (v.verdict === "full") return "start to finish";
  if (v.verdict !== "partial") return "";
  const r5 = n => Math.round(n / 5) * 5;
  const a = r5(v.arrivedMin), l = r5(v.leftEarlyMin);
  if (a > 0 && l > 0) return `arrived ${a} min in, left ${l} min early`;
  if (a > 0) return `arrived ${a} min in, stayed to the end`;
  if (l > 0) return `there from the start, left ${l} min early`;
  return "";
}

// Set tracking (spec PR 3) keeps runs one fix at a time; chrome.jsx owns the
// store and the watcher, these two pure rules live beside the engine.
// One qualifying fix ({ ms, stageId }) onto a festival's entry. The same rule
// as attendFixesToIntervals, one fix at a time: it extends the newest run when
// that run is this stage and the gap is ≤ gapMs; a fix at another stage or a
// longer gap starts a new run. A fix older than the last one is dropped (the
// watch delivers in order; a repeat must not reopen a closed run).
function setTrackAppend(entry, fix, gapMs = ATTEND_GAP_MS) {
  const e = { last: entry && entry.last ? { ...entry.last } : null, runs: {} };
  for (const k of Object.keys((entry && entry.runs) || {})) e.runs[k] = entry.runs[k].map(r => ({ from: r.from, to: r.to, src: r.src }));
  if (!fix || typeof fix.ms !== "number" || !isFinite(fix.ms) || fix.stageId == null) return e;
  if (e.last && fix.ms < e.last.ms) return e;
  const runs = (e.runs[fix.stageId] = e.runs[fix.stageId] || []);
  const top = runs[runs.length - 1];
  if (e.last && e.last.stageId === fix.stageId && top && fix.ms - top.to <= gapMs) top.to = fix.ms;
  else runs.push({ from: fix.ms, to: fix.ms, src: "gps" });
  e.last = { stageId: fix.stageId, ms: fix.ms };
  return e;
}
// Can sets be timed for this festival right now? "no-stages" means none of
// its stages has a measured position, so tracking is never offered for it.
function setTrackEligibility(cfg, nowMs) {
  if (!cfg) return "no-festival";
  if (!attendEvidenceAnchors(cfg).length) return "no-stages";
  const phase = typeof _festivalPhase === "function" ? _festivalPhase({ config: cfg }, nowMs) : "upcoming";
  return phase === "live" ? "live" : phase === "ended" ? "ended" : "not-live";
}
// Set hours, as the iPhone's screen-locked session takes them (SPEC-192
// option B): every timed set's window (± ATTEND_GRACE_MS) on each weekend it
// plays, merged when the gap between sets is short, so a day is one window
// from its first set to its last. A set with no confirmed time adds nothing;
// with no timed sets there are no hours and the session never holds a fix.
// Windows that ended before nowMs are dropped.
const SET_TRACK_MERGE_MS = 90 * 60000;
function setTrackWindows(cfg, artists, nowMs) {
  const raw = [];
  const shifts = festivalWeekendShifts(cfg).filter(w => w.shift > 0);
  for (const a of artists || []) {
    if (attendTimeClass(a) === "blank") continue;
    const base = _cfgActDayDate(cfg, a);
    if (!base) continue;
    const days = [base];
    if (a.weekend !== "W1" && a.weekend !== "W2") for (const wk of shifts) days.push(_shiftDayDate(base, wk.shift));
    for (const d of days) {
      const s = _wallMs(d, a.start, cfg && cfg.tz), e = _wallMs(d, a.end, cfg && cfg.tz);
      if (s != null && e != null && e > s) raw.push({ from: s - ATTEND_GRACE_MS, to: e + ATTEND_GRACE_MS });
    }
  }
  raw.sort((x, y) => x.from - y.from || x.to - y.to);
  const out = [];
  for (const win of raw) {
    const top = out[out.length - 1];
    if (top && win.from - top.to <= SET_TRACK_MERGE_MS) top.to = Math.max(top.to, win.to);
    else out.push({ ...win });
  }
  return typeof nowMs === "number" ? out.filter(x => x.to >= nowMs) : out;
}

// ── Set attendance evidence (SPEC-200 Build 2) ─────────────────────────────
// Points of evidence beside the GPS runs: a Live Set Check-in, a photo the
// tagger placed by a trusted fix, and a "Still here" tap. The engine reads
// every point one way (src "photo"): it makes a set caught, never full and
// never a length. Nothing here changes a threshold.

// A moment's capture instant. takenAt is the festival's local wall clock
// ("YYYY-MM-DD HH:MM[:SS]"), so it is read in the festival's zone, never the
// phone's. Null without a takenAt: an import time is not a capture time.
function attendMomentMs(m, cfg) {
  const t = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec((m && m.takenAt) || "");
  if (!t) return null;
  const naive = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +(t[6] || 0));
  const tz = cfg && cfg.tz;
  if (!tz || typeof Intl === "undefined") return naive - ((cfg && cfg.utcOffsetHours) || 0) * 3600000;
  try { return naive - _utcOffsetMs(tz, naive - _utcOffsetMs(tz, naive)); } catch { return null; }
}

// Which moments say you were at a stage, as points per stage:
// { [stageId]: [{ from, to, src: "photo", via: "checkin" | "photo", momentId }] }.
//  - a Live Set Check-in whose fix the gate trusted (locationSource "gps-live")
//  - a photo or video the tagger placed by a trusted fix ("stage-gps" or
//    "trusted-gps" evidence), not flagged ambiguous, and not retagged by hand
//    (a hand tag says which set, not where the phone was)
// Only this festival's moments, and only at a stage with a measured position:
// a poster-placed stage never marks a set. A capture time the importer could
// not confirm (dateUnverified) is not evidence. No coordinate is read.
function attendMomentPoints(moments, cfg, artists) {
  const out = {};
  if (!cfg || !cfg.id) return out;
  const measured = new Set(attendEvidenceAnchors(cfg).map(a => a.stageId));
  const stageOf = new Map((artists || []).map(a => [a.id, a.stage]));
  const all = Array.isArray(moments) ? moments : Object.values(moments || {}).flat();
  for (const m of all) {
    if (!m || m.dateUnverified || m.festivalId !== cfg.id) continue;
    let stageId = null, via = null;
    if (m.kind === "checkin") {
      if (m.locationSource === "gps-live" && m.stageId) { stageId = m.stageId; via = "checkin"; }
    } else if (m.artistId && m.autoTagged && !m.tagAmbiguous && m.tagSource !== "manual"
      && /(stage-gps|trusted-gps)/.test(m.matchEvidence || "")) {
      stageId = stageOf.get(m.artistId) || null; via = "photo";
    }
    if (!stageId || !measured.has(stageId)) continue;
    const ms = attendMomentMs(m, cfg);
    if (ms == null) continue;
    (out[stageId] = out[stageId] || []).push({ from: ms, to: ms, src: "photo", via, momentId: m.id || null });
  }
  for (const k of Object.keys(out)) out[k].sort((x, y) => x.from - y.from || String(x.momentId).localeCompare(String(y.momentId)));
  return out;
}

// GPS runs plus points, per stage, in time order. The same point twice
// (a re-imported photo, a double tap) counts once: duplicates never add up.
function attendMergeEvidence(...sources) {
  const out = {};
  for (const src of sources) {
    for (const [stageId, list] of Object.entries(src || {})) {
      for (const r of list || []) {
        if (!r || typeof r.from !== "number" || typeof r.to !== "number") continue;
        const rows = (out[stageId] = out[stageId] || []);
        if (r.src === "photo" && rows.some(x => x.src === "photo" && x.from === r.from)) continue;
        rows.push({ ...r });
      }
    }
  }
  for (const k of Object.keys(out)) {
    out[k].sort((x, y) => x.from - y.from || x.to - y.to);
    // Overlapping runs from two sources are one stretch of time, not two.
    const merged = [];
    for (const r of out[k]) {
      // The last GPS run so far (a loop, not findLast: iOS 15.4+ only).
      let prev = null;
      if (r.src !== "photo") for (let i = merged.length - 1; i >= 0; i--) if (merged[i].src !== "photo") { prev = merged[i]; break; }
      if (prev && r.from <= prev.to) { if (r.to > prev.to) prev.to = r.to; continue; }
      merged.push(r);
    }
    out[k] = merged;
  }
  return out;
}

// The "why" behind a verdict: the evidence at this set's stage inside its
// window (with the engine's own grace), as times and kinds only, never a place.
function attendEvidenceList(a, intervals, cfg) {
  if (!a || !a.stage) return [];
  const runs = (intervals && intervals[a.stage]) || [];
  const w = attendTimeClass(a) === "blank" ? null : attendSetWindowMs(a, cfg, runs);
  const lo = w ? w.startMs - ATTEND_GRACE_MS - ATTEND_PHOTO_MS : -Infinity;
  const hi = w ? w.endMs + ATTEND_GRACE_MS + ATTEND_PHOTO_MS : Infinity;
  return runs.filter(r => r.to >= lo && r.from <= hi)
    .map(r => ({ kind: r.src === "photo" ? (r.via || "photo") : "gps", from: r.from, to: r.to }));
}

// ── Schedule Sync: the feed shape, the diff, the replay ────────────────────
// The schedule as f/<id>/schedule.json publishes it and as the diff reads it.
// gen-festival-pages calls this same function, so the feed and the app's own
// copy can never be shaped differently.
function _scheduleActs(artists) {
  return (artists || []).map(a => {
    const o = { id: a.id, name: a.name, day: a.day, stage: a.stage ?? null, start: a.start || "", end: a.end || "" };
    if (a.weekend != null) o.weekend = a.weekend;   // ACL: "both" / W1 / W2
    // Only on a disputed act, so every other festival's feed (and its
    // fingerprint) is byte-for-byte what it was. The diff ignores the key.
    if (setTimeStatus(a) === "unconfirmed") o.timeStatus = "unconfirmed";
    return o;
  });
}

const _SCHED_KINDS = ["day", "stage", "start", "end", "weekend"];
function _schedSlot(a) {
  const t = v => (typeof v === "string" && /^\d:\d\d$/.test(v) ? "0" + v : (v || ""));
  return { day: a.day, stage: a.stage ?? null, start: t(a.start), end: t(a.end), weekend: a.weekend ?? null };
}
function _schedIndex(acts, side) {
  const m = new Map();
  for (const a of acts || []) {
    if (!a || a.id == null) continue;
    if (m.has(a.id)) throw new Error(`diffSchedule: act ${a.id} appears twice in the ${side} schedule`);
    m.set(a.id, a);
  }
  return m;
}

// What changed between two copies of one festival's schedule. Pure — no
// storage, no clock — so the overlay and scripts/test-schedule-diff.mjs call
// it the same way. One row per changed act carrying EVERY kind that applies,
// so "moved stage and time" is one line, not two:
//   day · stage · start · end · weekend · cancelled · added
// A blank start/end is TBA and a null stage is unassigned. Both are values:
// TBA → 21:00 is a start change, and so is 21:00 → TBA. The same clock time
// on another day is a day change only. startDeltaMin is real elapsed minutes
// via _wallMs (post-midnight and DST aware); null if either side is TBA.
// A rename alone is not a change; the row carries the new name.
function diffSchedule(oldActs, newActs, cfg) {
  const before = _schedIndex(oldActs, "old"), after = _schedIndex(newActs, "new");
  const counts = { day: 0, stage: 0, start: 0, end: 0, weekend: 0, cancelled: 0, added: 0 };
  const changes = [];
  const at = s => _wallMs(_cfgActDayDate(cfg, s), s.start, cfg && cfg.tz);
  let unchanged = 0;
  for (const [id, o] of before) {
    const b = _schedSlot(o), n = after.get(id);
    if (!n) {
      changes.push({ id, name: o.name, kinds: ["cancelled"], before: b, after: null, startDeltaMin: null });
      counts.cancelled++;
      continue;
    }
    const f = _schedSlot(n);
    const kinds = _SCHED_KINDS.filter(k => b[k] !== f[k]);
    if (!kinds.length) { unchanged++; continue; }
    kinds.forEach(k => counts[k]++);
    const s0 = at(b), s1 = at(f);
    changes.push({ id, name: n.name, kinds, before: b, after: f,
      startDeltaMin: s0 != null && s1 != null ? Math.round((s1 - s0) / 60000) : null });
  }
  for (const [id, n] of after) {
    if (before.has(id)) continue;
    changes.push({ id, name: n.name, kinds: ["added"], before: null, after: _schedSlot(n), startDeltaMin: null });
    counts.added++;
  }
  return { changes, counts, unchanged };
}

// Replays a diff onto a schedule (bare feed acts or full artist objects —
// fields the diff does not own are kept). Idempotent: an added act already
// present is replaced, not appended, and a cancelled one stays gone, so the
// same feed fetched twice cannot stack its changes.
function _schedMerge(a, c) {
  const o = { ...a, name: c.name ?? a.name, day: c.after.day, stage: c.after.stage, start: c.after.start, end: c.after.end };
  if (c.after.weekend != null) o.weekend = c.after.weekend; else delete o.weekend;
  return o;
}
function applyScheduleDiff(acts, diff) {
  const byId = new Map(((diff && diff.changes) || []).map(c => [c.id, c]));
  const out = [], seen = new Set();
  for (const a of acts || []) {
    const c = byId.get(a.id);
    if (!c) { out.push(a); continue; }
    if (!c.after) continue;                       // cancelled
    seen.add(a.id);
    out.push(_schedMerge(a, c));
  }
  for (const c of byId.values()) {
    if (c.after && !seen.has(c.id) && c.kinds.includes("added")) out.push(_schedMerge({ id: c.id, name: c.name }, c));
  }
  return out;
}

// ── Schedule Sync: overlay + impact review ─────────────────────────────────
// A feed's changes reach the lineup only after the user confirms them on the
// review sheet (lineup.jsx ScheduleReviewSheet). What is STORED is the diff
// from the BUNDLED schedule to the feed, keyed by a fingerprint of that
// bundle: a new app version ships new data, the fingerprint moves, and the
// overlay is dropped rather than replayed onto a schedule it was not computed
// against. It is applied once at boot, before the window export, so every
// read (lineup, reminders, now/next, .ics, auto-tag) sees ONE lineup — nothing
// is patched live, which is why confirming reloads.
const _SCHED_OVERLAY_KEY = "plursky_schedule_overlay_v1";
function _scheduleFeedUrl(fid) {
  const own = typeof location !== "undefined" && /^https?:$/.test(location.protocol);
  return (own ? "" : "https://plursky.com/") + `f/${fid}/schedule.json`;
}
async function fetchScheduleFeed(fid) {
  const r = await fetch(_scheduleFeedUrl(fid), { cache: "no-store" });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
function _schedFingerprint(acts) {
  const s = JSON.stringify(acts);
  let h = 0x811c9dc5;                                  // FNV-1a
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, "0") + ":" + s.length;
}
function _schedOverlays() {
  try { const o = JSON.parse(localStorage.getItem(_SCHED_OVERLAY_KEY) || "{}"); return o && typeof o === "object" ? o : {}; }
  catch { return {}; }
}
function _schedOverlaysWrite(o) {
  try {
    if (Object.keys(o).length) localStorage.setItem(_SCHED_OVERLAY_KEY, JSON.stringify(o));
    else localStorage.removeItem(_SCHED_OVERLAY_KEY);
  } catch {}
}
// An act the feed ADDS carries schedule fields only, and the lineup reads
// genre / tier / img / bio unguarded (search calls a.genre.toLowerCase()), so
// it takes the festival's plainest values instead of undefined.
function _schedFill(a, artists) {
  if (a.genre != null) return a;
  const low = (artists || []).reduce((m, x) => (m == null || x.tier > m.tier ? x : m), null) || {};
  return { genre: "", country: "—", tier: low.tier ?? 3, img: low.img || "linear-gradient(135deg, #3a3a3a, #111)", bio: "", ...a };
}
// A disputed act's time can only come back through a source-reviewed edit of its
// festival module (its timeEvidence, header list and row, in one diff). A feed or
// a stored overlay carries no source proof — an old schedule.json, a stale CDN
// copy or a hand-made overlay could all say 12:00 — so their times are pinned
// back to blank for every id the edition's timeEvidence lists as unresolved.
// Stage moves and cancellations still go through review as before; only start
// and end are pinned. `attach` puts the record on the act (lineup objects); a
// feed's bare acts stay bare.
function _unresolvedTimeRecord(ev, id) {
  const r = ev && Object.prototype.hasOwnProperty.call(ev, id) ? ev[id] : null;
  return r && r.status === "unresolved" ? r : null;
}
function _pinUnresolvedTimes(acts, ev, attach) {
  if (!ev || !Array.isArray(acts)) return acts;
  return acts.map(a => {
    const r = a && _unresolvedTimeRecord(ev, a.id);
    if (!r) return a;
    const o = { ...a, start: "", end: "" };
    if (attach) o.timeEvidence = r;
    return o;
  });
}
function _applyScheduleOverlays(sets) {
  const all = _schedOverlays();
  let dirty = false;
  for (const fid of Object.keys(all)) {
    const ds = sets[fid], ov = all[fid];
    if (!ds || !ov || !ov.diff || ov.base !== _schedFingerprint(_scheduleActs(ds.artists))) {
      delete all[fid]; dirty = true; continue;
    }
    try {
      const bundled = ds.artists;
      ds.artists = _pinUnresolvedTimes(applyScheduleDiff(bundled, ov.diff).map(a => _schedFill(a, bundled)), ds.timeEvidence, true);
      ds.bundledArtists = bundled;
    } catch { delete all[fid]; dirty = true; }
  }
  if (dirty) _schedOverlaysWrite(all);
}

// Same night, a weekend both play, and the times cross — the lineup's
// overlaps() rule, which only ever sees one day of one weekend's lineup.
function _schedNightMin(t) { const [h, m] = t.split(":").map(Number); return (h < 8 ? h + 24 : h) * 60 + m; }
function _schedClash(a, b) {
  if (a.day !== b.day || !a.start || !a.end || !b.start || !b.end) return false;
  const wa = a.weekend, wb = b.weekend;
  if (wa && wb && wa !== "both" && wb !== "both" && wa !== wb) return false;
  return _schedNightMin(a.start) < _schedNightMin(b.end) && _schedNightMin(b.start) < _schedNightMin(a.end);
}
// The instant a slot starts for THIS user: a weekend-tagged act plays its own
// weekend's dates; an untagged one takes the weekend the session resolved to.
function _schedStartMs(cfg, slot, now, saved) {
  if (!slot || !slot.start || !cfg || !cfg.dayDates) return null;
  const d = slot.weekend === "W1" || slot.weekend === "W2" ? _cfgActDayDate(cfg, slot)
          : _shiftDayDate(cfg.dayDates[slot.day], _weekendShiftMs(cfg, now, saved));
  return _wallMs(d, slot.start, cfg.tz);
}

// What confirming a feed would do. Rows are described against the lineup the
// user sees NOW (an earlier overlay included); `stored` is always bundle →
// feed, so a second update replaces the first instead of stacking on it.
//   savedChanges — changed acts in the user's plan (cancelled ones included)
//   clashes      — saved pairs that overlap after and did not before
//   reminders    — saved acts whose reminder time moves, appears or goes
//   dropSaved    — cancelled saved ids; confirming takes them out of the plan
// A feed stage the bundle has never heard of reads as unassigned: the old
// app has no name, colour or map pin for it.
function scheduleReview(fid, feed, opts = {}) {
  const ds = _DATA_SETS[fid];
  if (!ds || !feed || feed.festivalId !== fid || !Array.isArray(feed.acts)) return { error: "bad-feed" };
  const cfg = ds.config;
  const stageIds = new Set((ds.stages || []).map(s => s.id));
  const acts = _pinUnresolvedTimes(feed.acts.map(a => (a && a.stage != null && !stageIds.has(a.stage) ? { ...a, stage: null } : a)), ds.timeEvidence);
  const now = opts.now ?? Date.now();
  const saved = opts.saved || [];
  const shown = diffSchedule(_scheduleActs(ds.artists), acts, cfg);
  const stored = diffSchedule(_scheduleActs(ds.bundledArtists || ds.artists), acts, cfg);
  const base = { fid, feedHash: feed.scheduleHash || _schedFingerprint(acts), source: feed.source || null, shown, stored };
  if (!shown.changes.length) return { ...base, upToDate: true, savedChanges: [], clashes: [], reminders: [], dropSaved: [] };

  const mine = new Set(saved);
  const after = applyScheduleDiff(ds.artists, shown);
  const pairs = list => {
    const s = list.filter(a => mine.has(a.id)), out = new Set();
    for (let i = 0; i < s.length; i++)
      for (let j = i + 1; j < s.length; j++)
        if (_schedClash(s[i], s[j])) out.add([s[i].id, s[j].id].sort().join("|"));
    return out;
  };
  const had = pairs(ds.artists), byId = new Map(after.map(a => [a.id, a]));
  const clashes = [...pairs(after)].filter(k => !had.has(k)).map(k => k.split("|").map(id => byId.get(id)));
  const savedChanges = shown.changes.filter(c => mine.has(c.id));
  const lead = (opts.leadMin ?? 15) * 60000;
  const reminders = !opts.remindersOn ? [] : savedChanges.map(c => {
    const t0 = _schedStartMs(cfg, c.before, now, saved), t1 = _schedStartMs(cfg, c.after, now, saved);
    const from = t0 != null && t0 > now ? t0 - lead : null, to = t1 != null && t1 > now ? t1 - lead : null;
    return from === to ? null : { id: c.id, name: c.name, from, to };
  }).filter(Boolean);
  return { ...base, upToDate: false, savedChanges, clashes, reminders,
           dropSaved: savedChanges.filter(c => !c.after).map(c => c.id) };
}

// Confirm: store bundle → feed (or clear the overlay when the feed is back to
// the bundle) and hand back the saved list minus cancelled acts. The caller
// writes that list and reloads; the reload is how reminders get rebuilt.
function applyScheduleReview(review, saved) {
  const ds = review && _DATA_SETS[review.fid];
  if (!ds) return saved || [];
  const all = _schedOverlays();
  if (review.stored.changes.length) {
    all[review.fid] = { base: _schedFingerprint(_scheduleActs(ds.bundledArtists || ds.artists)),
                        feedHash: review.feedHash, source: review.source, appliedAt: Date.now(), diff: review.stored };
  } else delete all[review.fid];
  _schedOverlaysWrite(all);
  const drop = new Set(review.dropSaved || []);
  return (saved || []).filter(id => !drop.has(id));
}

// ── Schedule Watch: Plursky+ watches the published schedule (#115) ─────────
// Free keeps the manual "Updates" check in the lineup. Plus adds the watch:
// from 30 days before a festival opens until it ends, the app re-reads the
// feed at most every 30 minutes (on launch, on return to the app, and as soon
// as the connection comes back after a failed check). It raises ONE alert per
// published schedule, and only when that schedule touches the plan: a saved
// set changes or a new clash appears. Nothing changes until the user applies
// the update on the same review sheet as the manual check. The parts below are
// pure (storage aside), so scripts/test-schedule-watch.mjs drives them.
const _SCHED_WATCH_KEY = "plursky_schedule_watch_v1";
const SCHED_WATCH_EVERY_MS = 30 * 60000;
const SCHED_WATCH_LEAD_MS = 30 * 86400000;
function scheduleWatchState() {
  try { const o = JSON.parse(localStorage.getItem(_SCHED_WATCH_KEY) || "{}"); return o && typeof o === "object" ? o : {}; }
  catch { return {}; }
}
function scheduleWatchWrite(fid, rec) {
  const all = scheduleWatchState();
  all[fid] = rec;
  try { localStorage.setItem(_SCHED_WATCH_KEY, JSON.stringify(all)); } catch {}
}
// force: the connection just came back. It skips the 30-minute wait only when
// the last attempt failed, so going on and offline cannot hammer the feed.
function scheduleWatchDue(cfg, rec, now, force) {
  if (!cfg || cfg.startMs == null || cfg.endMs == null) return false;
  if (now < cfg.startMs - SCHED_WATCH_LEAD_MS || now > cfg.endMs) return false;
  if (!rec || !rec.attemptAt) return true;
  if (force && rec.failedAt && rec.failedAt >= rec.attemptAt) return true;
  return now - rec.attemptAt >= SCHED_WATCH_EVERY_MS;
}
// review: scheduleReview's result, or null when the feed could not be read.
// The alert key is the festival plus the feed's hash, so one published
// schedule alerts once, however often it is re-read or dismissed.
function scheduleWatchDecide(review, rec, now) {
  const prev = rec || {};
  if (!review || review.error) return { alert: null, rec: { ...prev, attemptAt: now, failedAt: now } };
  const next = { ...prev, attemptAt: now, checkedAt: now, failedAt: null };
  if (review.upToDate) return { alert: null, rec: next };
  const saved = review.savedChanges.length, clashes = review.clashes.length;
  const key = review.fid + ":" + review.feedHash;
  if (!(saved + clashes) || prev.alertedKey === key) return { alert: null, rec: next };
  return { alert: { key, saved, clashes, cancelled: (review.dropSaved || []).length }, rec: { ...next, alertedKey: key } };
}
function scheduleWatchText(alert, cfg) {
  const name = (cfg && (cfg.shortName || cfg.brand)) || "The festival";
  const parts = [];
  if (alert.saved) parts.push(`${alert.saved} of your saved set${alert.saved === 1 ? "" : "s"} changed`);
  if (alert.clashes) parts.push(`${alert.clashes} new clash${alert.clashes === 1 ? "" : "es"}`);
  return { title: `${name} schedule update`, body: parts.join(" · ") + ". Review before anything changes." };
}

// Tapping the alert opens the review sheet for the festival it came from.
// Web: the notification carries data.url and sw.js navigates there. Native:
// the same data rides in extra, read on localNotificationActionPerformed.
// A tap for another festival switches to it; the sheet then opens there.
const SCHED_WATCH_TAP_PARAM = "schedule-review";
const _SCHED_WATCH_PENDING_KEY = "plursky_schedule_review_pending";
function scheduleWatchTapUrl(fid) {
  return "/?" + SCHED_WATCH_TAP_PARAM + "=" + encodeURIComponent(fid);
}
function scheduleWatchTapTarget(from) {
  let fid = null;
  try {
    if (typeof from === "string") fid = new URL(from, "https://plursky.com").searchParams.get(SCHED_WATCH_TAP_PARAM);
    else fid = from && from.notification && from.notification.extra && from.notification.extra.scheduleReview;
  } catch { fid = null; }
  return typeof fid === "string" && _DATA_SETS[fid] ? fid : null;
}
function scheduleWatchTapRoute(target, activeFid) {
  if (!target) return null;
  return target === activeFid ? "open" : "switch";
}

function _daysFor(cfg) {
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const shift = _weekendShiftMs(cfg);
  return Object.entries(cfg.dayDates || {}).map(([n, d]) => {
    const at = shift ? new Date(d.midnightUtc + shift) : null;
    const mm = at ? at.getUTCMonth() : d.m;
    const dd = at ? at.getUTCDate()  : d.d;
    return { n: +n, label: d.short, date: `${months[mm]} ${dd}` };
  });
}
const DAYS = _daysFor(FESTIVAL_CONFIG);

// NOW is a live-computed Proxy — every access reflects the real clock.
// All existing NOW.xxx consumers continue working without any changes.
let _nowCache = null;
let _nowCacheAt = 0;
function _computeNow() {
  const utcNow = Date.now();
  // 30-second cache — fast for repeated accesses in a single render pass.
  // A clock that moved BACKWARDS (device clock fix, a pinned test clock) misses.
  if (_nowCache && utcNow >= _nowCacheAt && utcNow - _nowCacheAt < 30000) return _nowCache;

  // Current time in festival tz (PDT = UTC-7)
  const localMs = utcNow + FESTIVAL_CONFIG.utcOffsetHours * 3600000;
  const hh = Math.floor(localMs / 3600000) % 24;
  const mm = Math.floor(localMs / 60000) % 60;
  const timeStr = `${String(hh).padStart(2,"0")}:${String(mm).padStart(2,"0")}`;

  // Convert HH:MM to absolute UTC ms for a given festival day (_wallMs owns
  // the before-08:00 rule and the DST night).
  function absMs(day, hhmm) {
    // dayDateFor, not dayDates — on a two-weekend festival this is the whole
    // difference between "now playing" working and returning nothing all weekend.
    const base = dayDateFor(day, utcNow);
    if (!base) return Infinity;
    const ms = _wallMs(base, hhmm, FESTIVAL_CONFIG.tz);
    return ms == null ? NaN : ms;
  }

  // Find artists currently on stage
  const liveNow = activeLineup().filter(a => {
    const s = absMs(a.day, a.start), e = absMs(a.day, a.end);
    return utcNow >= s && utcNow < e;
  });

  // Featured: prefer main stage, then highest tier
  const currentArtist = liveNow.find(a => a.stage === FESTIVAL_CONFIG.mainStageId)
    || [...liveNow].sort((a, b) => (b.tier || 0) - (a.tier || 0))[0]
    || null;

  // Next upcoming
  const nextArtist = activeLineup()
    .filter(a => absMs(a.day, a.start) > utcNow)
    .sort((a, b) => absMs(a.day, a.start) - absMs(b.day, b.start))[0]
    || null;

  const day = currentArtist?.day || nextArtist?.day || 1;
  const elapsedMin = currentArtist
    ? Math.max(0, Math.floor((utcNow - absMs(currentArtist.day, currentArtist.start)) / 60000))
    : 0;

  // night: the festival day whose REAL night (08:00 → 08:00 next morning) is
  // running now, else null. `day` above is not that: it falls back to the
  // NEXT set's day, so before the festival, after it and between two weekends
  // it still names a day. Anything that means "tonight" compares against
  // night; clock-of-day math (toNightMin(NOW.time)) is only valid inside it.
  const cfgNow = (typeof window !== "undefined" && window.FESTIVAL_CONFIG) || FESTIVAL_CONFIG;
  const nightNum = Object.keys(cfgNow.dayDates || {}).map(Number)
    .find(n => _nightWindowFlags(n, utcNow).isLive);
  _nowCache = { day, night: nightNum == null ? null : nightNum, time: timeStr,
    currentArtistId: currentArtist?.id || null, nextArtistId: nextArtist?.id || null, elapsedMin,
    liveIds: liveNow.map(a => a.id) };
  _nowCacheAt = utcNow;
  return _nowCache;
}
const NOW = new Proxy({}, { get(_, prop) { return _computeNow()[prop]; } });

// Is this set on stage RIGHT NOW? Answers from liveNow, which compares real
// dates. The LIVE pills used to compare `a.day === NOW.day` plus the time of
// day, and NOW.day falls back to the NEXT set's day, so every day before the
// festival (and every day between two weekends) lit Day 1's pills at the
// matching clock time. Never rebuild this from NOW.time; the verify
// live-set gate fails any `isLive` computed from the clock.
function isSetLive(a) {
  return !!a && NOW.liveIds.includes(a.id);
}

// Night-level flags for festival day n, from the real date. A night runs
// 08:00 on its date to 08:00 the next morning, toNightMin's convention, and
// dayDateFor follows the user's weekend on a two-weekend festival.
function _nightWindowFlags(n, nowMs = Date.now()) {
  const d = dayDateFor(n, nowMs);
  if (!d || typeof d.midnightUtc !== "number") return { isPast: false, isLive: false };
  const open = d.midnightUtc + 8 * 3600000, close = open + 86400000;
  return { isPast: nowMs >= close, isLive: nowMs >= open && nowMs < close };
}

// The active festival's day numbers, in order: [1, 2, 3] for EDC, [1..4] for
// Forest and Lollapalooza. Loops over "every day" read this, never a literal.
// window.DAYS, not the bare name: in this file `DAYS` is the load-time const,
// and window.DAYS is the live proxy that follows the active festival.
function festivalDayNums() {
  return [...(window.DAYS || DAYS)].map(d => d.n).sort((x, y) => x - y);
}

// Live notifications feed (populated at runtime from saved sets / crew / safety alerts)
const ALERTS = [];

// Essentials — safety/info drawer
const ESSENTIALS = [
  { id: "e1", icon: "med",     title: "Medical & Mental Health",  sub: "3 medic tents · 24/7 roamers",   tone: "ember" },
  { id: "e2", icon: "water",   title: "Water Refill Stations",     sub: "9 stations · always free",        tone: "sky" },
  { id: "e3", icon: "shuttle", title: "Shuttles & Rideshare",      sub: "Last shuttle 5:45 AM · Lot E",    tone: "dune" },
  { id: "e4", icon: "lost",    title: "Lost & Found",              sub: "Info booth · Daisy Lane",         tone: "horizon" },
  { id: "e5", icon: "info",    title: "Entry Hours & Policies",    sub: "Gates 4PM–5AM · no re-entry",     tone: "ink" },
  { id: "e6", icon: "consent", title: "Consent & Reporting",       sub: "Tap for anonymous report line",   tone: "ember" },
];

// ─────────────────────────────────────────────────────────────
// ACL 2026 — Austin City Limits at Zilker Park
// ─────────────────────────────────────────────────────────────
// Stage x/y are measured on acl-park-2026.webp, the square derivative of the
// official ACL 2026 patron map (ACL26_Patron.Map_Horizontal_09.21.png, 2305 x
// 1441, sha256 83a95f15…, support.aclfestival.com article 4405399774484,
// updated 2026-09-22). x = 100·px/1765, y = 100·py/1765, at the centre of each
// stage STRUCTURE (not its label). The pixel table and the crop/pad that make
// the derivative live in scripts/build-acl-map-2026.mjs, and verify gate
// test-acl-map-2026.mjs fails if a value here drifts from it.
// North-up: Lady Bird Lake top-right, Barton Springs Rd bottom, Andrew Zilker
// Rd left. These answer "where is it on the map ART" only. The poster is not
// a survey, so none of them is a GPS anchor (see gpsAnchors in the registry).
const ACL_STAGES = [
  { id: "amex",    name: "American Express",  short: "AMEX", color: "#ec4899", x: 87.6, y: 49.9, size: 1.7, desc: "East side · headliners",        vibe: "Main Event",       vibeNote: "The big stage. Headliners close here every night.",             peak: "17:00–22:00" },
  // NEW for 2026 (Live Nation sponsor stage, 15 sets on the official grid).
  // Placed from the official 2026 patron map: the dark tent labelled SNAPCHAT
  // in the middle of the park, beside The Grove. That fixes where it is on the
  // map art ONLY. It still has no gpsAnchor, and must not get one from this
  // poster: a world position needs a survey, not artwork.
  { id: "snapchat",name: "Snapchat Stage",    short: "SNAPCHAT",color: "#facc15", x: 51.4, y: 52.7, size: 1.2, desc: "Center · by The Grove", vibe: "New for 2026", vibeNote: "New sponsor stage in the middle of the park, next to The Grove.", peak: "14:00–21:00" },
  { id: "titos",   name: "Tito's Stage",      short: "TITO'S",color: "#f97316", x: 67.3, y: 36.3, size: 1.2, desc: "North-east · mid-large stage",  vibe: "Texas Heat",        vibeNote: "Austin locals + rising stars. Vodka optional.",                 peak: "13:00–19:00" },
  { id: "miller",  name: "Miller Lite Stage", short: "MILLER",color: "#38bdf8", x: 31.4, y: 25.8, size: 1.0, desc: "North · by Lady Bird Lake",     vibe: "Chill Vibes",       vibeNote: "Shade, cold beer, great sound. Closest to the lake.",           peak: "13:00–19:00" },
  { id: "tmobile", name: "T-Mobile Stage",    short: "T-MOBILE",color: "#a855f7", x: 14.5, y: 38.8, size: 1.6, desc: "West side · co-headliners",   vibe: "The Other Main",   vibeNote: "Second headline stage — Skrillex, Lorde and The xx close here.", peak: "16:00–22:00" },
  { id: "bmi",     name: "BMI Stage",         short: "BMI",  color: "#fbbf24", x: 29.2, y: 56.7, size: 0.9, desc: "Center-left · songwriter stage", vibe: "Songwriter's Corner",vibeNote: "Stripped-down, intimate. Singer-songwriter heaven.",           peak: "12:00–18:00" },
  { id: "beatbox", name: "BEATBOX",           short: "BBX",  color: "#1e40af", x: 27.8, y: 72.9, size: 0.75,desc: "South-west · electronic stage",  vibe: "Bass Haven",        vibeNote: "DJs, producers, electronic acts. Near west entrance.",          peak: "14:00–21:00" },
];

const ACL_GRID_SOURCES_0930 = {
  "W1": {
    "1": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fcc6ad76655bebdac03_ACL26-Schedule-Wk1-Fri-9.30.webp",
    "2": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fd9623ef973aebf98f1_ACL26-Schedule-Wk1-Sat-9.30.webp",
    "3": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp"
  },
  "W2": {
    "1": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fead03949087f72e4c5_ACL26-Schedule-Wk2-Fri-9.30.webp",
    "2": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6ff66f4136d6159bf16d_ACL26-Schedule-Wk2-Sat-9.30.webp",
    "3": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd70001d1b92085a8eedfa_ACL26-Schedule-Wk2-Sun-9.30.webp"
  }
};
const _aclMk = (id, name, genre, stage, day, start, end, wk) => {
  const h = parseInt(start.split(':')[0]);
  const tier = h >= 19 ? 3 : h >= 16 ? 2 : 1;
  return { id, name, genre, country: "—", stage, day, start, end, tier, weekend: wk || "both",
    scheduleSources: (wk ? [wk] : ["W1", "W2"]).map(w => ({ url: ACL_GRID_SOURCES_0930[w][day], observedAt: "2026-09-30", edition: "2026", weekend: w })),
    endSource: (["tmobile", "amex"].includes(stage) && parseInt(start) >= 20) ? "existing-22:00-closing-policy; grid-prints-start-only" : "printed-grid",
    img: `linear-gradient(135deg, ${ACL_STAGES.find(s=>s.id===stage)?.color || "#e85d2e"}, #1a0a28)`,
    bio: `Playing ACL 2026.${wk ? ` Weekend ${wk} only.` : ""}` };
};

// ── ACL 2026 lineup — OFFICIAL per-day schedule grid ────────────────
// Transcribed from the official posters on aclfestival.com/schedule
// (CDN assets ACL26-Schedule-Wk1/Wk2-...-9.30), September 30 2026;
// corroborated by CultureMap (Aug 17) and TEENS Media (Aug 18). This
// REPLACES the previous 2025-estimated grid.
//
// Conventions carried from the posters:
//  · An act on the same stage AND slot both weekends = ONE entry, no wk tag.
//  · One-weekend-only, or different slot/stage per weekend = paired W1/W2
//    entries (Faouzia, Paris Paloma, Arcy Drive, Ryan Beatty).
//  · Posters print START times only for nightly closers; end is 22:00 per
//    CultureMap ("will close things out... at 10 pm").
//  · "Silent Disco" (Tito's, 20:00-22:00 nightly) is a real poster slot.
//  · Kiddie Limits / side-stage strip excluded — not in the app stage model.
//
// 136 music entries across 7 programmed stages — which is now every stage the app
// defines for ACL music. The official September 30 grids now publish Bonus
// Tracks programming, recorded separately in data/programming/acl-2026.json
// (20 events, including three unnamed placeholders). That collection is data
// readiness only: no app consumer, stage coordinates or GPS anchor is added.
// Lady Bird remains an entrance/box office, not a programmed stage.
const ACL_ARTISTS = [
  // ── FRIDAY (day 1) ──
  // T-Mobile
  _aclMk("af01","Asleep At The Wheel","—","tmobile",1,"13:00","13:45","W1"),
  _aclMk("af02","Happy Landing","—","tmobile",1,"13:00","13:45","W2"),
  _aclMk("af03","New Constellations","—","tmobile",1,"14:30","15:15","W1"),
  _aclMk("af04","Bella Kay","—","tmobile",1,"14:30","15:15","W2"),
  _aclMk("af05","Jesse Welles","—","tmobile",1,"16:15","17:15"),
  _aclMk("af06","Turnstile","—","tmobile",1,"18:15","19:15"),
  _aclMk("af07","Skrillex","Electronic","tmobile",1,"20:15","22:00","W1"),
  _aclMk("af08","Kings of Leon","Rock","tmobile",1,"20:15","22:00","W2"),
  // Miller Lite
  _aclMk("af09","Faouzia","—","miller",1,"13:45","14:30","W1"),
  _aclMk("af10","Radio Free Alice","—","miller",1,"13:45","14:30","W2"),
  _aclMk("af11","Paris Paloma","—","miller",1,"15:15","16:15","W1"),
  _aclMk("af12","Sienna Spiro","—","miller",1,"15:30","16:15","W2"),
  _aclMk("af13","Brandon Flowers","—","miller",1,"17:15","18:15","W1"),
  _aclMk("af14","Paris Paloma","—","miller",1,"17:15","18:15","W2"),
  _aclMk("af15","Leon Thomas","—","miller",1,"19:15","20:15"),
  // BMI
  _aclMk("af16","Elle Coves","—","bmi",1,"13:45","14:30","W1"),
  _aclMk("af17","Leon Knight","—","bmi",1,"13:45","14:30","W2"),
  _aclMk("af18","Izzy Escobar","—","bmi",1,"15:30","16:15","W1"),
  _aclMk("af19","Girlfriend","—","bmi",1,"15:30","16:15","W2"),
  _aclMk("af20","Grocery Bag","—","bmi",1,"17:15","18:15","W1"),
  _aclMk("af21","Joe Jordan","—","bmi",1,"17:15","18:15","W2"),
  // Beatbox
  _aclMk("af22","Night Traveler","—","beatbox",1,"14:00","14:45","W1"),
  _aclMk("af23","S.G. Goodman","—","beatbox",1,"14:00","14:45","W2"),
  _aclMk("af24","Marlon Funaki","—","beatbox",1,"15:30","16:30","W1"),
  _aclMk("af25","World Famous Pets","—","beatbox",1,"15:30","16:30","W2"),
  _aclMk("af26","Rusowsky","—","beatbox",1,"17:30","18:30"),
  _aclMk("af27","Molly Santana","—","beatbox",1,"19:30","20:30","W1"),
  _aclMk("af28","Live","Rock","beatbox",1,"19:30","20:30","W2"),
  // Tito's
  _aclMk("af29","The 4411","—","titos",1,"12:45","13:30","W1"),
  _aclMk("af30","Almost Heaven","—","titos",1,"12:45","13:30","W2"),
  _aclMk("af31","Solomon Hicks","—","titos",1,"14:00","14:45","W1"),
  _aclMk("af32","Cassandra Coleman","—","titos",1,"14:00","14:45","W2"),
  _aclMk("af33","Bo Staloch","—","titos",1,"15:15","16:00"),
  _aclMk("af34","Rebecca Black","—","titos",1,"16:30","17:30","W1"),
  _aclMk("af35","Natasha Bedingfield","—","titos",1,"16:30","17:30","W2"),
  _aclMk("af36","Steve Aoki","Electronic","titos",1,"18:30","19:30"),
  _aclMk("af37","Silent Disco","—","titos",1,"20:00","22:00"),
  // Snapchat
  _aclMk("af38","Elijah Delgado","—","snapchat",1,"14:00","14:45","W1"),
  _aclMk("af39","Dallas Wax","—","snapchat",1,"14:00","14:45","W2"),
  _aclMk("af40","LP","—","snapchat",1,"15:30","16:30"),
  _aclMk("af41","BUNT.","Electronic","snapchat",1,"17:30","18:30"),
  _aclMk("af42","The Chainsmokers","Electronic","snapchat",1,"19:30","20:30"),
  // American Express
  _aclMk("af43","Hunx And His Punx","—","amex",1,"13:15","14:00","W1"),
  _aclMk("af44","Brigitte Calls Me Baby","—","amex",1,"13:15","14:00","W2"),
  _aclMk("af45","CMAT","—","amex",1,"14:45","15:30","W1"),
  _aclMk("af46","Faouzia","—","amex",1,"14:45","15:30","W2"),
  _aclMk("af47","Amyl And The Sniffers","—","amex",1,"16:30","17:30"),
  _aclMk("af48","Labrinth","—","amex",1,"18:30","19:30"),
  _aclMk("af49","Charli XCX","Pop","amex",1,"20:35","22:00"),
  // ── SATURDAY (day 2) ──
  // T-Mobile
  _aclMk("as01","Night Tapes","—","tmobile",2,"13:00","13:45"),
  _aclMk("as02","Balu Brigada","—","tmobile",2,"14:30","15:15"),
  _aclMk("as03","Suki Waterhouse","—","tmobile",2,"16:15","17:15"),
  _aclMk("as04","Bleachers","—","tmobile",2,"18:15","19:15"),
  _aclMk("as05","Lorde","Pop","tmobile",2,"20:15","22:00"),
  // Miller Lite
  _aclMk("as06","Temper City","—","miller",2,"13:45","14:30"),
  _aclMk("as07","Arcy Drive","—","miller",2,"15:15","16:15","W1"),
  _aclMk("as08","Laszewo","—","miller",2,"15:15","16:15","W2"),
  _aclMk("as09","Snow Strippers","Electronic","beatbox",2,"19:30","20:10"),
  _aclMk("as10","Levity","Electronic","miller",2,"19:15","20:15"),
  // BMI
  _aclMk("as11","Fightmaster","—","bmi",2,"12:45","13:15","W1"),
  _aclMk("as12","Macy Todd","—","bmi",2,"12:45","13:15","W2"),
  _aclMk("as13","Emma Ogier","—","bmi",2,"13:45","14:30","W1"),
  _aclMk("as14","Damaris Bojor","—","bmi",2,"13:45","14:30","W2"),
  _aclMk("as15","Coleman Jennings","—","bmi",2,"15:30","16:15","W1"),
  _aclMk("as16","Common People","—","bmi",2,"15:30","16:15","W2"),
  _aclMk("as17","Fai Laci","—","bmi",2,"17:15","18:15","W1"),
  _aclMk("as18","Chloe Qisha","—","bmi",2,"17:15","18:15","W2"),
  // Beatbox
  _aclMk("as19","Cure For Paranoia","—","beatbox",2,"15:00","16:15","W1"),
  _aclMk("as20","LLUVII","—","beatbox",2,"15:30","16:15","W2"),
  _aclMk("as21","Ryan Beatty","—","beatbox",2,"17:30","18:30","W1"),
  _aclMk("as22","Arcy Drive","—","miller",2,"17:15","18:15","W2"),
  _aclMk("as23","Palace","—","miller",2,"17:15","18:15","W1"),
  _aclMk("as24","Ryan Beatty","—","beatbox",2,"17:30","18:30","W2"),
  // Tito's
  _aclMk("as26","Left Lucid","—","titos",2,"12:45","13:30","W1"),
  _aclMk("as27","Montclair","—","titos",2,"12:45","13:30","W2"),
  _aclMk("as28","DJ Cassandra","—","titos",2,"14:00","14:45"),
  _aclMk("as30","Don West","—","titos",2,"15:15","16:00"),
  _aclMk("as31","Rodrigo Y Gabriela","—","titos",2,"16:30","17:30"),
  _aclMk("as32","Yousuke Yukimatsu","Electronic","titos",2,"18:30","19:30"),
  _aclMk("as33","Silent Disco","—","titos",2,"20:00","22:00"),
  // Snapchat
  _aclMk("as34","Rochelle Jordan","—","snapchat",2,"14:00","14:45","W1"),
  _aclMk("as35","Gabriel Jacoby","—","snapchat",2,"14:00","14:45","W2"),
  _aclMk("as36","Skye Newman","—","snapchat",2,"15:30","16:30"),
  _aclMk("as37","It's Murph","Electronic","snapchat",2,"17:30","18:30"),
  _aclMk("as38","Lykke Li","—","snapchat",2,"19:30","20:30"),
  // American Express
  _aclMk("as39","Annie DiRusso","—","amex",2,"13:15","14:00"),
  _aclMk("as40","Finn Wolfhard","—","amex",2,"14:45","15:30"),
  _aclMk("as41","Young Miko","—","amex",2,"16:30","17:30"),
  _aclMk("as42","Lola Young","—","amex",2,"18:30","19:30"),
  _aclMk("as43","Rüfüs Du Sol","Electronic","amex",2,"20:30","22:00"),
  // ── SUNDAY (day 3) ──
  // T-Mobile
  _aclMk("au01","Solya","—","tmobile",3,"13:15","14:00","W1"),
  _aclMk("au02","Thomas Day","—","tmobile",3,"13:15","14:00","W2"),
  _aclMk("au03","Stella Lefty","—","tmobile",3,"14:45","15:30","W1"),
  _aclMk("au04","Charlotte Lawrence","—","tmobile",3,"14:45","15:30","W2"),
  _aclMk("au05","Audrey Hobert","—","tmobile",3,"16:30","17:20"),
  _aclMk("au06","Geese","—","tmobile",3,"18:20","19:20"),
  _aclMk("au07","The xx","—","tmobile",3,"20:35","22:00"),
  // Miller Lite
  _aclMk("au08","Jess Williamson","—","miller",3,"14:00","14:45","W1"),
  _aclMk("au09","Joshua Jensen","—","miller",3,"14:00","14:45","W2"),
  _aclMk("au10","Claire Rosinkranz","—","miller",3,"15:30","16:30"),
  _aclMk("au11","Saint Motel","—","miller",3,"17:20","18:20"),
  _aclMk("au12","Parcels","—","miller",3,"19:20","20:35"),
  // BMI
  _aclMk("au-vinny-w1","Vinny","—","bmi",3,"12:45","13:15","W1"),
  _aclMk("au14","Marzz","—","bmi",3,"12:45","13:15","W2"),
  _aclMk("au15","Aaron Rowe","—","bmi",3,"14:00","14:45","W1"),
  _aclMk("au16","Chelsea Jordan","—","bmi",3,"14:15","14:45","W2"),
  _aclMk("au17","Fancy Hagood","—","bmi",3,"15:30","16:15","W1"),
  _aclMk("au18","Vwillz","—","bmi",3,"15:30","16:15","W2"),
  _aclMk("au19","Lauren Sanderson","—","bmi",3,"17:30","18:30","W1"),
  // Beatbox
  _aclMk("au-jason-scott-w2","Jason Scott & The High Heat","—","bmi",3,"18:00","18:30","W2"),
  _aclMk("au21","Britton","—","snapchat",3,"15:30","16:30","W1"),
  _aclMk("au-flight-by-nothing-w1","Flight By Nothing","—","beatbox",3,"14:00","14:45","W1"),
  _aclMk("au22","Kevin Atwater","—","beatbox",3,"14:00","14:45","W2"),
  _aclMk("au23","Underscores","—","beatbox",3,"15:30","16:30","W1"),
  _aclMk("au24","Bad Nerves","—","beatbox",3,"15:30","16:30","W2"),
  _aclMk("au25","Noga Erez","—","beatbox",3,"17:30","18:30"),
  _aclMk("au26","Blood Orange","—","beatbox",3,"19:30","20:30"),
  // Tito's
  _aclMk("au27","The Moriah Sisters","—","titos",3,"12:45","13:30","W1"),
  _aclMk("au28","Huston-Tillotson University Jazz Collective","—","titos",3,"12:45","13:30","W2"),
  _aclMk("au-girlsweetvoiced","girlsweetvoiced","—","titos",3,"14:00","14:45"),
  _aclMk("au30","Calder Allen","—","titos",3,"15:15","16:00"),
  _aclMk("au31","Rio Kosta","—","titos",3,"16:30","17:30"),
  _aclMk("au32","Fcukers","—","titos",3,"18:30","19:30"),
  _aclMk("au33","Silent Disco","—","titos",3,"20:00","22:00"),
  // Snapchat
  _aclMk("au34","Sunday (1994)","—","snapchat",3,"14:00","14:45"),
  _aclMk("au35","Grace Ives","—","snapchat",3,"15:30","16:30","W2"),
  _aclMk("au36","Cannons","—","snapchat",3,"17:30","18:30","W1"),
  _aclMk("au37","Houndmouth","—","snapchat",3,"17:30","18:30","W2"),
  _aclMk("au38","The War On Drugs","—","snapchat",3,"19:30","20:30"),
  // American Express
  _aclMk("au39","Villanelle","—","amex",3,"13:15","14:00","W1"),
  _aclMk("au40","Rum Jungle","—","amex",3,"13:15","14:00","W2"),
  _aclMk("au41","Dexter And The Moonrocks","—","amex",3,"14:45","15:30","W1"),
  _aclMk("au42","Ethan Regan","—","amex",3,"14:45","15:30","W2"),
  _aclMk("au43","Max McNown","—","amex",3,"16:30","17:30"),
  _aclMk("au44","Sofi Tukker","Electronic","amex",3,"18:30","19:30"),
  _aclMk("au45","Twenty One Pilots","—","amex",3,"20:30","22:00"),
];

const ACL_REMOVED_FROM_LINEUP = [
  {
    "id": "as25",
    "name": "Fakemink",
    "lastSeen": "2026-09-04",
    "removedFrom": {
      "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
      "observedAt": "2026-09-30"
    },
    "previousSlot": {
      "id": "as25",
      "name": "Fakemink",
      "genre": "—",
      "stage": "beatbox",
      "day": "2",
      "start": "19:30",
      "end": "20:30",
      "weekend": null
    }
  },
  {
    "id": "as29",
    "name": "Nat Myers",
    "lastSeen": "2026-09-04",
    "removedFrom": {
      "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6ff66f4136d6159bf16d_ACL26-Schedule-Wk2-Sat-9.30.webp",
      "observedAt": "2026-09-30"
    },
    "previousSlot": {
      "id": "as29",
      "name": "Nat Myers",
      "genre": "—",
      "stage": "titos",
      "day": "2",
      "start": "14:00",
      "end": "14:45",
      "weekend": "W2"
    }
  },
  {
    "id": "au13",
    "name": "Rubio",
    "lastSeen": "2026-09-04",
    "removedFrom": {
      "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
      "observedAt": "2026-09-30"
    },
    "previousSlot": {
      "id": "au13",
      "name": "Rubio",
      "genre": "—",
      "stage": "bmi",
      "day": "3",
      "start": "12:45",
      "end": "13:15",
      "weekend": "W1"
    }
  },
  {
    "id": "au20",
    "name": "Sasha Keable",
    "lastSeen": "2026-09-04",
    "removedFrom": {
      "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd70001d1b92085a8eedfa_ACL26-Schedule-Wk2-Sun-9.30.webp",
      "observedAt": "2026-09-30"
    },
    "previousSlot": {
      "id": "au20",
      "name": "Sasha Keable",
      "genre": "—",
      "stage": "bmi",
      "day": "3",
      "start": "18:00",
      "end": "18:30",
      "weekend": "W2"
    }
  },
  {
    "id": "au29",
    "name": "Paloma Morphy",
    "lastSeen": "2026-09-04",
    "removedFrom": {
      "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
      "observedAt": "2026-09-30"
    },
    "previousSlot": {
      "id": "au29",
      "name": "Paloma Morphy",
      "genre": "—",
      "stage": "titos",
      "day": "3",
      "start": "14:00",
      "end": "14:45",
      "weekend": null
    }
  }
];

// Amenities measured on acl-park-2026.webp like the stages: each pin sits on
// the one 2026 map symbol it names, at the symbol's centre. ACL Eats and ACL
// Eats South are the legend's numbered food courts (1) and (2), so each maps
// to exactly one marker.
//
// The eight pins this list used to carry were round numbers that matched no
// symbol on the 2025 or 2026 map; they are gone. Founder ruling 2026-09-23:
// pin EVERY printed hydration, restroom and medical badge, measured like the
// stages; leave guest services ("i") and anything ambiguous off until it is
// verified against the printed map.
const ACL_AMENITIES = [
  { id: "aa3", type: "food",   label: "ACL Eats",       x: 56.8, y: 28.3 },
  { id: "aa4", type: "food",   label: "ACL Eats South", x: 43.7, y: 73.0 },
  // Every hydration, restroom and medical badge printed on the 2026 map,
  // measured on the glyph (scripts/build-acl-map-2026.mjs). No guest services.
  { id: "ah1", type: "water",  label: "Hydration", x: 23.3, y: 27.0 },
  { id: "ah2", type: "water",  label: "Hydration", x: 15.1, y: 33.0 },
  { id: "ah3", type: "water",  label: "Hydration", x: 53.2, y: 25.3 },
  { id: "ah4", type: "water",  label: "Hydration", x: 71.1, y: 40.2 },
  { id: "ah5", type: "water",  label: "Hydration", x: 33.4, y: 58.5 },
  { id: "ah6", type: "water",  label: "Hydration", x: 59.3, y: 43.3 },
  { id: "ah7", type: "water",  label: "Hydration", x: 68.7, y: 54.3 },
  { id: "ah8", type: "water",  label: "Hydration", x: 39.8, y: 75.7 },
  { id: "ar1", type: "toilet", label: "Restrooms", x: 16.3, y: 33.0 },
  { id: "ar2", type: "toilet", label: "Restrooms", x: 63.6, y: 32.4 },
  { id: "ar3", type: "toilet", label: "Restrooms", x: 14.7, y: 48.6 },
  { id: "ar4", type: "toilet", label: "Restrooms", x: 82.7, y: 42.6 },
  { id: "ar5", type: "toilet", label: "Restrooms", x: 82.6, y: 55.3 },
  { id: "ar6", type: "toilet", label: "Restrooms", x: 76.7, y: 57.8 },
  { id: "ar7", type: "toilet", label: "Restrooms", x: 49.0, y: 73.1 },
  { id: "am1", type: "med",    label: "Medical",   x: 20.3, y: 37.7 },
  { id: "am2", type: "med",    label: "Medical",   x: 26.2, y: 69.1 },
  { id: "am3", type: "med",    label: "Medical",   x: 48.3, y: 50.3 },
  { id: "am4", type: "med",    label: "Medical",   x: 91.0, y: 46.0 },
];

// ── Multi-festival data switching ──────────────────────────────────
// Registry-keyed data sets (v228, was a two-festival ternary): when the
// active festival changes, STAGES / ARTISTS / AMENITIES / FESTIVAL_CONFIG
// / DAYS resolve to the right set. The rest of the app reads from
// window.STAGES etc. and doesn't care which festival is active. Adding a
// festival = one entry here + its data above + a registry config.
// Re-evaluate CMS-hosted data at festival #5 (see registry note).
// NOTE: _DATA_SETS is also exported on window — spotify.jsx's
// _artistsForFestival reads it so ARCHIVED festivals resolve their
// ORIGINAL lineups (bare ARTISTS here gets overwritten with the active
// set by the Object.assign below, so it can't serve archives).

// ══════════════════════ EDC ORLANDO 2026 (revival scaffold 2026-08-22) ══════
// Lineup + DAY SPLITS are REAL (official orlando.edc.com/lineup day
// filters, 108 acts; audited vs Insomniac press release 2026-06-23).
// Flipped 2026-11-04: set times + stages come from the official set-times
// pages (EDCO_SCHEDULE), and the lineup was re-diffed the same day (133
// entries). The official 2026 map is in. Stage names verified from
// orlando.edc.com/experience/stages (incl. 5th stage CASA BACARDÍ).

// Stage x/y are a 0–100 GRID, and since v264 they are DERIVED from the
// measured gpsAnchors above, not eyeballed. One isotropic scale (5.62 m per
// grid unit) so the abstract layout is honest about relative position AND
// relative distance: worst pairwise inter-stage error is 3.9 %, and that is
// integer rounding, nothing else. The previous grid put kinetic at y=24 —
// far NORTH — when the measured main stage is the SOUTH-EASTERN one.
//
// ⚠ Do not "square up" this grid by stretching it to fill 10..90 on both
// axes. The east span (450 m) is 1.20x the north span (376 m), so filling
// both would apply a 20 % vertical stretch and push worst pairwise error to
// 9.6 %. The map space in map.jsx is 0–100 SQUARE, so a per-axis scale is a
// real distortion, not a viewport artifact. The n/s margin is the honest
// cost of preserving aspect.
//
// ⚠ SUPERSEDED 2026-10-29. Everything above describes the abstract grid that
// sat over the plasma placeholder. With the official 2026 map as the plate,
// x/y are where each stage is DRAWN on that plate: its measured pin in
// scripts/build-edco-map-2026.mjs as a percentage of the 960 px square, to
// 0.1. The five gpsAnchors are the same pins through the street-corner fit,
// so the map's 3-anchor affine and the art agree by construction.
const EDCO_STAGES = [
  { id: "kinetic", name: "kineticFIELD",   short: "KINETIC",  color: "#f97316", x: 70.3, y: 63.8, size: 1.7, desc: "Main stage",               vibe: "Main Event",      vibeNote: "Headliners under the electric sky.",                 peak: "18:00–00:00" },
  { id: "circuit", name: "circuitGROUNDS", short: "CIRCUIT",  color: "#38bdf8", x: 15.1, y: 25.5, size: 1.4, desc: "Epic-melody big room",     vibe: "Big Melodies",    vibeNote: "Trance, melodic bass, anthem energy.",               peak: "16:00–00:00" },
  { id: "neon",    name: "neonGARDEN",     short: "NEON",     color: "#a855f7", x: 87.4, y: 37.5, size: 1.3, desc: "Factory 93 home base",     vibe: "House & Techno",  vibeNote: "Factory 93 takeover territory, four-on-the-floor.",  peak: "15:00–00:00" },
  { id: "stereo",  name: "stereoBLOOM",    short: "STEREO",   color: "#f43f5e", x: 14.1, y: 64.1, size: 1.1, desc: "Insomniac Records stage",  vibe: "Label Sounds",    vibeNote: "Insomniac Records + Dreamstate hosting.",            peak: "14:00–23:00" },
  { id: "bacardi", name: "CASA BACARDÍ",   short: "BACARDÍ",  color: "#22c55e", x: 41.1, y: 76.7, size: 0.9, desc: "Lounge stage",             vibe: "Lounge Sessions", vibeNote: "Day-party energy under the palms.",                  peak: "13:00–20:00" },
];

// The flip fills this block from the OFFICIAL schedule:
//   node scripts/fetch-insomniac-settimes.mjs https://orlando.edc.com/lineup/set-times --days 3 --out sheet.tsv
//   node scripts/import-set-times.mjs edc-orlando-2026 sheet.tsv --source <official-url>
// id → [stageId, start, end]. An act the sheet does not name keeps stage null.
const EDCO_SCHEDULE = {
  // SCHEDULE:BEGIN edc-orlando-2026
  // source: https://orlando.edc.com/lineup/set-times/ · imported 2026-11-04 · 133 of 133 acts
  "ecf36": ["kinetic", "13:00", "14:25"],  // Zack Martino
  "ecf17": ["kinetic", "14:25", "15:25"],  // JOA
  "ecf13": ["kinetic", "15:25", "16:25"],  // HAYLA
  "ecf29": ["kinetic", "16:25", "17:28"],  // Pegassi
  "ecf4": ["kinetic", "17:28", "18:43"],  // Alesso (Sunset Set)
  "ecf21": ["kinetic", "18:47", "19:57"],  // KREAM
  "ecf3": ["kinetic", "20:00", "21:10"],  // Afrojack
  "ecf26": ["kinetic", "21:13", "22:28"],  // Mau P
  "ecf12": ["kinetic", "22:31", "23:56"],  // David Guetta
  "ecf33": ["circuit", "13:00", "14:15"],  // Sloth
  "ecf6": ["circuit", "14:15", "15:30"],  // Benda B2B Vastive
  "ecf7": ["circuit", "15:30", "16:30"],  // Big Florida
  "ecf20": ["circuit", "16:30", "17:30"],  // Kompany
  "ecf2": ["circuit", "17:30", "18:30"],  // Adventure Club (Sunset Set)
  "ecf8": ["circuit", "18:30", "19:30"],  // Bou B2B Kanine
  "ecf22": ["circuit", "19:30", "20:30"],  // Level Up
  "ecf34": ["circuit", "20:30", "21:35"],  // Whethan
  "ecf23": ["circuit", "21:35", "22:45"],  // Levity
  "ecf35": ["circuit", "22:45", "00:00"],  // Wooli
  "ecf25": ["neon", "13:00", "15:00"],  // Matthias
  "ecf15": ["neon", "15:00", "16:30"],  // Inbal
  "ecf5": ["neon", "16:30", "18:00"],  // Azzecca
  "ecf44": ["neon", "18:00", "19:30"],  // Obskûr (Sunset Set)
  "ecf28": ["neon", "19:30", "21:00"],  // Omar+
  "ecf9": ["neon", "21:00", "22:30"],  // Brunello
  "ecf18": ["neon", "22:30", "00:00"],  // Josh Baker
  "ecf32": ["stereo", "13:00", "14:15"],  // RAJE
  "ecf1": ["stereo", "14:15", "15:30"],  // AAT
  "ecf14": ["stereo", "15:30", "16:30"],  // IDEMI
  "ecf19": ["stereo", "16:30", "17:30"],  // Joshwa
  "ecf24": ["stereo", "17:30", "18:45"],  // MALUGI (Sunset Set)
  "ecf10": ["stereo", "18:45", "20:00"],  // Bullet Tooth B2B Sidney Charles
  "ecf16": ["stereo", "20:00", "21:15"],  // Interplanetary Criminal
  "ecf27": ["stereo", "21:15", "22:30"],  // MPH
  "ecf11": ["stereo", "22:30", "00:00"],  // Chris Lorenzo
  "ecf37": ["bacardi", "13:00", "14:00"],  // 2AR
  "ecf45": ["bacardi", "14:00", "15:00"],  // Seeing Double
  "ecf43": ["bacardi", "15:00", "16:30"],  // Night Tales
  "ecf42": ["bacardi", "16:30", "17:45"],  // Me n ü
  "ecf46": ["bacardi", "17:45", "19:00"],  // AAT
  "ecf40": ["bacardi", "19:00", "20:15"],  // Eve Lauren
  "ecf39": ["bacardi", "20:15", "21:30"],  // Crespo
  "ecf41": ["bacardi", "21:30", "22:45"],  // Kashovski
  "ecf38": ["bacardi", "22:45", "00:00"],  // Chantel Jeffries
  "ecs28": ["kinetic", "13:00", "13:33"],  // Monoky
  "ecs26": ["kinetic", "13:33", "14:33"],  // Me n ü
  "ecs36": ["kinetic", "14:33", "15:33"],  // Twinsick
  "ecs1": ["kinetic", "15:33", "16:33"],  // Aaron Hibell
  "ecs2": ["kinetic", "16:33", "17:38"],  // ACRAZE B2B CID
  "ecs3": ["kinetic", "17:38", "18:53"],  // Alan Walker (Sunset Set)
  "ecs29": ["kinetic", "18:57", "20:02"],  // Nico Moreno
  "ecs34": ["kinetic", "20:05", "21:10"],  // Steve Aoki
  "ecs13": ["kinetic", "21:13", "22:28"],  // Disco Lines
  "ecs20": ["kinetic", "22:31", "00:00"],  // Kaskade
  "ecs16": ["circuit", "13:00", "14:30"],  // Fury with MC Dino
  "ecs23": ["circuit", "14:30", "15:30"],  // MADVKTM
  "ecs35": ["circuit", "15:30", "16:30"],  // Subsonic
  "ecs7": ["circuit", "16:30", "17:30"],  // AVELLO
  "ecs19": ["circuit", "17:30", "18:30"],  // Jkyl & Hyde
  "ecs22": ["circuit", "18:30", "19:30"],  // LAYZ
  "ecs5": ["circuit", "19:30", "20:30"],  // ALLEYCVT
  "ecs30": ["circuit", "20:30", "21:30"],  // Ray Volpe
  "ecs33": ["circuit", "21:35", "22:45"],  // Skull Machine (Black Tiger Sex Machine x Kai Wachi)
  "ecs4": ["circuit", "22:45", "00:00"],  // Alison Wonderland
  "ecs24": ["neon", "13:00", "14:30"],  // Mai Iachetti
  "ecs21": ["neon", "14:30", "16:00"],  // KinAhau
  "ecs27": ["neon", "16:00", "17:30"],  // Miguelle & Tons
  "ecs42": ["neon", "17:30", "19:00"],  // Luke Dean B2B George Smeddles (Sunset Set)
  "ecs32": ["neon", "19:00", "20:30"],  // Rossi.
  "ecs10": ["neon", "20:30", "22:00"],  // Dennis Cruz
  "ecs15": ["neon", "22:00", "00:00"],  // Franky Rizardo
  "ecs6": ["stereo", "13:00", "14:30"],  // Alves
  "ecs17": ["stereo", "14:30", "15:30"],  // Gabss
  "ecs18": ["stereo", "15:30", "16:30"],  // Greg 99
  "ecs14": ["stereo", "16:30", "17:30"],  // Fallon
  "ecs11": ["stereo", "17:30", "18:45"],  // Devault (Sunset Set)
  "ecs12": ["stereo", "18:45", "20:00"],  // Discip
  "ecs31": ["stereo", "20:00", "21:15"],  // Roddy Lima
  "ecs8": ["stereo", "21:15", "22:30"],  // AYYBO
  "ecs9": ["stereo", "22:30", "00:00"],  // ChaseWest
  "ecs39": ["bacardi", "13:00", "14:00"],  // JFUSE
  "ecs41": ["bacardi", "14:00", "15:00"],  // Landis
  "ecs43": ["bacardi", "15:00", "16:30"],  // RAJE
  "ecs37": ["bacardi", "16:30", "18:00"],  // Allnightkev
  "ecs45": ["bacardi", "18:00", "19:30"],  // Gabss
  "ecs38": ["bacardi", "19:30", "21:00"],  // CC Love
  "ecs40": ["bacardi", "21:00", "22:30"],  // Juos
  "ecs44": ["bacardi", "22:30", "00:00"],  // Rommii
  "ecu12": ["kinetic", "13:00", "14:35"],  // ESSE
  "ecu4": ["kinetic", "14:35", "15:35"],  // AR/CO
  "ecu17": ["kinetic", "15:35", "16:35"],  // Jessica Audiffred
  "ecu16": ["kinetic", "16:35", "17:35"],  // Ian Asher
  "ecu33": ["kinetic", "17:35", "18:50"],  // SLANDER (Sunset Set)
  "ecu15": ["kinetic", "18:54", "19:59"],  // I Hate Models
  "ecu3": ["kinetic", "20:02", "21:12"],  // Alok
  "ecu13": ["kinetic", "21:15", "22:25"],  // Hardwell
  "ecu25": ["kinetic", "22:28", "23:56"],  // Martin Garrix
  "ecu42": ["circuit", "13:00", "13:10"],  // DJ3piece
  "ecu39": ["circuit", "13:10", "14:25"],  // Bella Grazia
  "ecu1": ["circuit", "14:25", "15:25"],  // A Little Sound
  "ecu18": ["circuit", "15:25", "16:25"],  // Kaivon
  "ecu30": ["circuit", "16:35", "17:25"],  // San Holo (Wholesome Riddim Set)
  "ecu27": ["circuit", "17:25", "18:40"],  // Of The Trees (Sunset Set)
  "ecu26": ["circuit", "18:40", "19:45"],  // Meduza
  "ecu23": ["circuit", "19:45", "20:45"],  // Maddix
  "ecu10": ["circuit", "20:45", "21:50"],  // Deorro B2B DJ Diesel
  "ecu5": ["circuit", "21:50", "22:55"],  // ATLiens
  "ecu14": ["circuit", "22:55", "00:00"],  // Holy Priest
  "ecu36": ["neon", "13:00", "15:00"],  // Ultrathem
  "ecu31": ["neon", "15:00", "16:30"],  // SHDW
  "ecu2": ["neon", "16:30", "18:00"],  // Adrián Mills
  "ecu24": ["neon", "18:00", "19:30"],  // Marlon Hoffstadt (Sunset Set)
  "ecu7": ["neon", "19:30", "21:00"],  // Boys Noize B2B Brutalismus 3000
  "ecu19": ["neon", "21:00", "22:30"],  // KI/KI
  "ecu20": ["neon", "22:30", "00:00"],  // Klangkuenstler
  "ecu22": ["stereo", "13:00", "14:10"],  // M81!
  "ecu9": ["stereo", "14:10", "15:10"],  // CØNTRA
  "ecu8": ["stereo", "15:10", "16:10"],  // Chef Boyarbeatz
  "ecu28": ["stereo", "16:10", "17:10"],  // phrva
  "ecu32": ["stereo", "17:10", "18:10"],  // Sippy
  "ecu21": ["stereo", "18:15", "19:20"],  // Know Good
  "ecu34": ["stereo", "19:20", "20:30"],  // Taiki Nulight
  "ecu29": ["stereo", "20:30", "21:40"],  // Ravenscoon
  "ecu6": ["stereo", "21:40", "22:50"],  // Boogie T
  "ecu35": ["stereo", "22:50", "00:00"],  // TroyBoi
  "ecu41": ["bacardi", "13:00", "14:00"],  // Bryan Softwell B2B Chini
  "ecu45": ["bacardi", "14:00", "15:00"],  // Marian (BR)
  "ecu40": ["bacardi", "15:00", "16:00"],  // BROSA
  "ecu37": ["bacardi", "16:30", "18:00"],  // Alves
  "ecu43": ["bacardi", "18:00", "19:30"],  // Joe Vanditti
  "ecu38": ["bacardi", "19:30", "21:00"],  // Andrea Quintero
  "ecu44": ["bacardi", "21:00", "22:30"],  // Kofla
  "ecu46": ["bacardi", "22:30", "00:00"],  // William Kiss
  // SCHEDULE:END
};
const _edcoMk = (id, name, genre, day) => {
  // ⚠ NO SET TIMES ON PURPOSE — see _llMk. Every act used to carry the same
  // placeholder "12:00"-"13:00", which is honest in intent but still renders
  // as a schedule. Blank is the form the UI already understands.
  // EDCO_SCHEDULE above is the only way a time gets in.
  const s = EDCO_SCHEDULE[id];
  return { id, name, genre, country: "—", stage: s ? s[0] : null, day, start: s ? s[1] : "", end: s ? s[2] : "", tier: 1,
    img: `linear-gradient(135deg, #22c55e, #04170c)`,
    bio: s ? "Playing EDC Orlando 2026."
           : "Playing EDC Orlando 2026. Day is official (orlando.edc.com day filters); set time and stage are not on the official schedule." };
};

// Official day-by-day lineup (orlando.edc.com/lineup day filters, audited
// 2026-08-22; re-diffed 2026-09-13 against the page's day <li> elements:
// Fri 36 / Sat 36 / Sun 36 = 108 acts, name-for-name; re-diffed again
// 2026-11-04: Fri 43 / Sat 43 / Sun 45 + 2 same-day repeat sets = 133). id prefix:
// ecf Fri Nov 6 / ecs Sat Nov 7 / ecu Sun Nov 8. Genre tags agent-assigned
// for the press-release groupings, default "Electronic" otherwise.
const EDCO_ARTISTS = [
  _edcoMk("ecf1", "AAT",                                      "Electronic", 1),
  _edcoMk("ecf2", "Adventure Club (Sunset Set)",              "Electronic", 1),
  _edcoMk("ecf3", "Afrojack",                                 "Electronic", 1),
  _edcoMk("ecf4", "Alesso (Sunset Set)",                      "Electronic", 1),
  _edcoMk("ecf5", "Azzecca",                                  "House", 1),
  _edcoMk("ecf6", "Benda B2B Vastive",                        "Electronic", 1),
  _edcoMk("ecf7", "Big Florida",                              "Bass", 1),
  _edcoMk("ecf8", "Bou B2B Kanine",                           "Electronic", 1),
  _edcoMk("ecf9", "Brunello",                    "House", 1),
  _edcoMk("ecf10", "Bullet Tooth B2B Sidney Charles",          "Techno", 1),
  _edcoMk("ecf11", "Chris Lorenzo",                            "House", 1),
  _edcoMk("ecf12", "David Guetta",                             "Electronic", 1),
  _edcoMk("ecf13", "HAYLA",                                    "Electronic", 1),
  _edcoMk("ecf14", "IDEMI",                                    "Electronic", 1),
  _edcoMk("ecf15", "Inbal",                                    "Electronic", 1),
  _edcoMk("ecf16", "Interplanetary Criminal",                  "Electronic", 1),
  _edcoMk("ecf17", "JOA",                                      "Electronic", 1),
  _edcoMk("ecf18", "Josh Baker",                               "House", 1),
  _edcoMk("ecf19", "Joshwa",                                   "House", 1),
  _edcoMk("ecf20", "Kompany",                                  "Bass", 1),
  _edcoMk("ecf21", "KREAM",                                    "Electronic", 1),
  _edcoMk("ecf22", "Level Up",                                 "Bass", 1),
  _edcoMk("ecf23", "Levity",                                   "Bass", 1),
  _edcoMk("ecf24", "MALUGI (Sunset Set)",                      "Electronic", 1),
  _edcoMk("ecf25", "Matthias",                                 "Electronic", 1),
  _edcoMk("ecf26", "Mau P",                                    "Electronic", 1),
  _edcoMk("ecf27", "MPH",                                      "Electronic", 1),
  _edcoMk("ecf28", "Omar+",                                    "House", 1),
  _edcoMk("ecf29", "Pegassi",                                  "Electronic", 1),
  _edcoMk("ecf32", "RAJE",                                     "Electronic", 1),
  _edcoMk("ecf33", "Sloth",                                    "Electronic", 1),
  _edcoMk("ecf34", "Whethan",                                  "Electronic", 1),
  _edcoMk("ecf35", "Wooli",                                    "Bass", 1),
  _edcoMk("ecf36", "Zack Martino",                             "Electronic", 1),
  _edcoMk("ecs1", "Aaron Hibell",                             "Electronic", 2),
  _edcoMk("ecs2", "ACRAZE B2B CID",                           "Electronic", 2),
  _edcoMk("ecs3", "Alan Walker (Sunset Set)",                 "Electronic", 2),
  _edcoMk("ecs4", "Alison Wonderland",                        "Bass", 2),
  _edcoMk("ecs5", "ALLEYCVT",                                 "Bass", 2),
  _edcoMk("ecs6", "Alves",                                    "Electronic", 2),
  _edcoMk("ecs7", "AVELLO",                                   "Electronic", 2),
  _edcoMk("ecs8", "AYYBO",                                    "Electronic", 2),
  _edcoMk("ecs9", "ChaseWest",                                "Electronic", 2),
  _edcoMk("ecs10", "Dennis Cruz",                              "House", 2),
  _edcoMk("ecs11", "Devault (Sunset Set)",                     "Electronic", 2),
  _edcoMk("ecs12", "Discip",                                   "Electronic", 2),
  _edcoMk("ecs13", "Disco Lines",                              "Electronic", 2),
  _edcoMk("ecs14", "Fallon",                                   "Electronic", 2),
  _edcoMk("ecs15", "Franky Rizardo",                           "House", 2),
  _edcoMk("ecs16", "Fury with MC Dino",                        "Electronic", 2),
  _edcoMk("ecs17", "Gabss",                                    "Electronic", 2),
  _edcoMk("ecs18", "Greg 99",                                  "Electronic", 2),
  _edcoMk("ecs19", "Jkyl & Hyde",                              "Bass", 2),
  _edcoMk("ecs20", "Kaskade",                                  "Electronic", 2),
  _edcoMk("ecs21", "KinAhau",                                  "House", 2),
  _edcoMk("ecs22", "LAYZ",                                     "Bass", 2),
  _edcoMk("ecs23", "MADVKTM",                                  "Electronic", 2),
  _edcoMk("ecs24", "Mai Iachetti",                             "Electronic", 2),
  _edcoMk("ecs26", "Me n ü",                                   "Electronic", 2),
  _edcoMk("ecs27", "Miguelle & Tons",                          "Electronic", 2),
  _edcoMk("ecs28", "Monoky",                                   "Electronic", 2),
  _edcoMk("ecs29", "Nico Moreno",                              "Techno", 2),
  _edcoMk("ecs30", "Ray Volpe",                                "Bass", 2),
  _edcoMk("ecs31", "Roddy Lima",                               "Electronic", 2),
  _edcoMk("ecs32", "Rossi.",                      "House", 2),
  _edcoMk("ecs33", "Skull Machine (Black Tiger Sex Machine x Kai Wachi)", "Electronic", 2),
  _edcoMk("ecs34", "Steve Aoki",                               "Electronic", 2),
  _edcoMk("ecs35", "Subsonic",                                 "Electronic", 2),
  _edcoMk("ecs36", "Twinsick",                                 "Electronic", 2),
  _edcoMk("ecu1", "A Little Sound",                           "Electronic", 3),
  _edcoMk("ecu2", "Adrián Mills",                             "Techno", 3),
  _edcoMk("ecu3", "Alok",                                     "Electronic", 3),
  _edcoMk("ecu4", "AR/CO",                                    "Electronic", 3),
  _edcoMk("ecu5", "ATLiens",                                  "Bass", 3),
  _edcoMk("ecu6", "Boogie T",                                 "Bass", 3),
  _edcoMk("ecu7", "Boys Noize B2B Brutalismus 3000",          "Techno", 3),
  _edcoMk("ecu8", "Chef Boyarbeatz",                          "Electronic", 3),
  _edcoMk("ecu9", "CØNTRA",                                   "Electronic", 3),
  _edcoMk("ecu10", "Deorro B2B DJ Diesel",                     "Electronic", 3),
  _edcoMk("ecu12", "ESSE",                                     "Electronic", 3),
  _edcoMk("ecu13", "Hardwell",                                 "Electronic", 3),
  _edcoMk("ecu14", "Holy Priest",                              "Electronic", 3),
  _edcoMk("ecu15", "I Hate Models",                            "Techno", 3),
  _edcoMk("ecu16", "Ian Asher",                                "Electronic", 3),
  _edcoMk("ecu17", "Jessica Audiffred",                        "Bass", 3),
  _edcoMk("ecu18", "Kaivon",                                   "Bass", 3),
  _edcoMk("ecu19", "KI/KI",                                    "Techno", 3),
  _edcoMk("ecu20", "Klangkuenstler",                           "Techno", 3),
  _edcoMk("ecu21", "Know Good",                                "Electronic", 3),
  _edcoMk("ecu22", "M81!",                                     "Electronic", 3),
  _edcoMk("ecu23", "Maddix",                                   "Electronic", 3),
  _edcoMk("ecu24", "Marlon Hoffstadt (Sunset Set)",            "Techno", 3),
  _edcoMk("ecu25", "Martin Garrix",                            "Electronic", 3),
  _edcoMk("ecu26", "Meduza",                                   "Electronic", 3),
  _edcoMk("ecu27", "Of The Trees (Sunset Set)",                "Bass", 3),
  _edcoMk("ecu28", "phrva",                                    "Electronic", 3),
  _edcoMk("ecu29", "Ravenscoon",                               "Electronic", 3),
  _edcoMk("ecu30", "San Holo (Wholesome Riddim Set)",          "Electronic", 3),
  _edcoMk("ecu31", "SHDW",                                     "Techno", 3),
  _edcoMk("ecu32", "Sippy",                                    "Bass", 3),
  _edcoMk("ecu33", "SLANDER (Sunset Set)",                     "Bass", 3),
  _edcoMk("ecu34", "Taiki Nulight",                            "Electronic", 3),
  _edcoMk("ecu35", "TroyBoi",                                  "Electronic", 3),
  _edcoMk("ecu36", "Ultrathem",                                "Electronic", 3),
  // ── Re-diffed 2026-11-04 against orlando.edc.com/lineup/ (day lists
  // Fri 43 / Sat 43 / Sun 45) and the official set-times pages: these acts
  // joined the official lineup after the 09-13 audit (mostly CASA BACARDÍ).
  // A second same-day entry with the SAME name is that act's repeat set
  // (AAT Fri, Gabss Sat each play Stereo Bloom and CASA BACARDÍ).
  _edcoMk("ecf37", "2AR",                                        "Electronic", 1),
  _edcoMk("ecf38", "Chantel Jeffries",                           "Electronic", 1),
  _edcoMk("ecf39", "Crespo",                                     "Electronic", 1),
  _edcoMk("ecf40", "Eve Lauren",                                 "Electronic", 1),
  _edcoMk("ecf41", "Kashovski",                                  "Electronic", 1),
  _edcoMk("ecf42", "Me n ü",                                     "Electronic", 1),
  _edcoMk("ecf43", "Night Tales",                                "Electronic", 1),
  _edcoMk("ecf44", "Obskûr (Sunset Set)",                        "Electronic", 1),
  _edcoMk("ecf45", "Seeing Double",                              "Electronic", 1),
  _edcoMk("ecf46", "AAT",                                        "Electronic", 1),
  _edcoMk("ecs37", "Allnightkev",                                "Electronic", 2),
  _edcoMk("ecs38", "CC Love",                                    "Electronic", 2),
  _edcoMk("ecs39", "JFUSE",                                      "Electronic", 2),
  _edcoMk("ecs40", "Juos",                                       "Electronic", 2),
  _edcoMk("ecs41", "Landis",                                     "Electronic", 2),
  _edcoMk("ecs42", "Luke Dean B2B George Smeddles (Sunset Set)", "Electronic", 2),
  _edcoMk("ecs43", "RAJE",                                       "Electronic", 2),
  _edcoMk("ecs44", "Rommii",                                     "Electronic", 2),
  _edcoMk("ecs45", "Gabss",                                      "Electronic", 2),
  _edcoMk("ecu37", "Alves",                                      "Electronic", 3),
  _edcoMk("ecu38", "Andrea Quintero",                            "Electronic", 3),
  _edcoMk("ecu39", "Bella Grazia",                               "Electronic", 3),
  _edcoMk("ecu40", "BROSA",                                      "Electronic", 3),
  _edcoMk("ecu41", "Bryan Softwell B2B Chini",                   "Electronic", 3),
  _edcoMk("ecu42", "DJ3piece",                                   "Electronic", 3),
  _edcoMk("ecu43", "Joe Vanditti",                               "Electronic", 3),
  _edcoMk("ecu44", "Kofla",                                      "Electronic", 3),
  _edcoMk("ecu45", "Marian (BR)",                                "Electronic", 3),
  _edcoMk("ecu46", "William Kiss",                               "Electronic", 3),
];

// Every First Aid, Info, Water Station, Restroom / GA+ Restroom and Food
// badge printed on the official 2026 map, measured on the glyph
// (scripts/build-edco-map-2026.mjs, 2026-10-29). They replace eight
// unsourced pins placed on the 2026-08-22 scaffold over the plasma
// placeholder. VIP-only badges, bars, lockers and the rest of the legend are
// not pinned. `src` is DATA so test-georef-map.mjs can refuse an amenity
// that loses its label.
const EDCO_AMENITIES = [
  { id: "eom1", type: "med",   label: "First Aid",                 x: 10.6, y: 49.0, src: "official-2026-map" },
  { id: "eom2", type: "med",   label: "First Aid",                 x: 29.1, y: 47.5, src: "official-2026-map" },
  { id: "eom3", type: "med",   label: "First Aid",                 x: 44.2, y: 47.0, src: "official-2026-map" },
  { id: "eom4", type: "med",   label: "First Aid",                 x: 75.9, y: 33.5, src: "official-2026-map" },
  { id: "eoi1", type: "info",  label: "Info",                      x: 38.6, y: 46.9, src: "official-2026-map" },
  { id: "eow1", type: "water", label: "Water Station · 40 taps",   x: 9.9, y: 56.8, src: "official-2026-map" },
  { id: "eow2", type: "water", label: "Water Station · 64 taps",   x: 50.0, y: 76.8, src: "official-2026-map" },
  { id: "eot1", type: "toilet", label: "Restrooms",                 x: 30.1, y: 38.6, src: "official-2026-map" },
  { id: "eot2", type: "toilet", label: "GA+ Restrooms",             x: 32.5, y: 38.6, src: "official-2026-map" },
  { id: "eot3", type: "toilet", label: "Restrooms",                 x: 43.6, y: 37.3, src: "official-2026-map" },
  { id: "eot4", type: "toilet", label: "GA+ Restrooms",             x: 45.8, y: 37.3, src: "official-2026-map" },
  { id: "eot5", type: "toilet", label: "Restrooms",                 x: 55.0, y: 17.5, src: "official-2026-map" },
  { id: "eot6", type: "toilet", label: "GA+ Restrooms",             x: 81.9, y: 49.1, src: "official-2026-map" },
  { id: "eot7", type: "toilet", label: "Restrooms",                 x: 81.9, y: 52.3, src: "official-2026-map" },
  { id: "eof1", type: "food",  label: "Food",                      x: 8.1, y: 43.6, src: "official-2026-map" },
  { id: "eof2", type: "food",  label: "Food",                      x: 42.7, y: 56.1, src: "official-2026-map" },
  { id: "eof3", type: "food",  label: "Food",                      x: 72.7, y: 36.5, src: "official-2026-map" },
  { id: "eof4", type: "food",  label: "Food",                      x: 52.2, y: 55.8, src: "official-2026-map" },
  { id: "eof5", type: "food",  label: "Food",                      x: 57.4, y: 58.5, src: "official-2026-map" },
  { id: "eof6", type: "food",  label: "Food",                      x: 52.5, y: 63.1, src: "official-2026-map" },
];

// ── Lost Lands 2026 — Legend Valley, Thornville OH (Sep 18–20; early entry Sep 16–17) ──
// Day-by-day lineup = official daily-lineups poster (lostlandsfestival.com,
// aug 2026; mirrored day assignments cross-checked against festivaldust 2026-08-22).
// ⛔ SET TIMES + STAGES NOT PUBLISHED (official app schedule drops ~1 week out):
// every start/end, per-artist stage, stage x/y, and genre label below is
// PROVISIONAL placeholder grid. Do NOT flip `available: true` until the flip
// session replaces them with the official schedule + official 2026 patron map.
// Stage x/y are read off the OFFICIAL 2025 Lost Lands festival map
// (lostlandsfestival.com, "LL25_Festival-Map"), re-derived 2026-09-06. They
// replace an eyeballed grid that had the layout substantially wrong — it put
// Forest Stage in the SOUTH-WEST when the official map has it NORTH-WEST, and
// Prehistoric Paradox mid-valley when it is the SOUTH-EAST corner stage.
//
// ── THE MAP IS PUBLIC, AND HERE IS THE URL (verified 2026-09-07) ──
// This art was originally founder-supplied, which made every future session
// depend on it being re-supplied. It is not a private asset — both 2025 maps
// are linked from lostlandsfestival.com/info/ and served at:
//   festival  /wp-content/uploads/2025/09/LL25_Festival-Map-4x5-1.jpg
//             HTTP 200, 2.4 MB, 2162 x 2703 px  (the "1486 x 1103" above is
//             the STAGE FIELD sub-region of this image, not the whole plate)
//   camping   /wp-content/uploads/2025/09/LL25Camping-Map-4x5updated.jpg
// They are RELATIVE hrefs in the page source, which is why an asset scan that
// only matches absolute "//host/..." URLs comes back empty and looks like
// "no map exists". It is the georeferencing input #75 asked for, so that
// blocker is gone — what remains is the ortho work, not the source hunt.
// ⚠ Still NO 2026 map: /info/ says box office locations "will be shown on the
// festival maps closer to the event". Nocturnal has no published patron map
// in ANY year — its /guide/ points at the in-app one — so its #76 georeference
// stays blocked where this one no longer is.
//
// ORIENTATION IS ESTABLISHED, not assumed. The companion 2025 CAMPING map
// carries real road labels — I-70 along the top, Boundaries Rd along the
// bottom, Licking Trails Rd west, Route 13 / Jacksontown Rd running north-
// south — which fixes it as north-up, and the two maps agree on the shared
// landmarks (Village Marketplace west, festival + VIP entrances on the west
// edge north of the Jurassic Glamping blocks). So on this grid, up IS north.
//
// ONE isotropic scale (poster pixels → grid units), so relative distance
// survives as well as relative bearing. The stage field is taller than it is
// wide (1486 × 1103 poster px), which is why the north and south margins are
// tight and the east/west ones are not. Do NOT stretch each axis to fill
// 10..90 — see #73 for why that is a real distortion in a square map space.
//
// ⚠ THIS IS LAYOUT, NOT REGISTRATION. The map is stylized art with no survey
// frame, so it yields no world coordinates and the module ships NO gpsAnchors
// (see the config block). Never derive lat/lng from these numbers — that is
// the exact defect PR #36 removed from EDC LV.
//
// ⚠ THE GROVE HAS NO POSITION, deliberately. It is a CAMPGROUND stage: the
// 2025 camping map puts it west of Route 13, by Village Marketplace and RV
// Camping — the far side of the highway from the festival grounds this plate
// draws. It does not belong anywhere on this field, and map.jsx's
// PLACED_STAGES filter drops a stage with no numeric x/y rather than drawing
// a pin at NaN. Its artists still appear in the lineup. Same call as
// Nocturnal's Rave Cave.
const LL_STAGES = [
  { id: "prehistoric",  name: "Prehistoric Paradox", short: "PREHISTORIC", color: "#f97316", size: 2.2, desc: "Legend Valley main stage", vibe: "Main Energy", vibeNote: "The big one. Pyro, lasers, the whole valley answers.", peak: "17:00–00:00" },
  { id: "wompy-woods",  name: "Wompy Woods",         short: "WOMPY",      color: "#84cc16", size: 1.6, desc: "Forest-draped second stage", vibe: "In The Trees", vibeNote: "Wobbles in the woods; fan-favorite for a reason.", peak: "14:00–23:00" },
  { id: "crater",       name: "The Crater",          short: "CRATER",     color: "#a855f7", size: 1.5, desc: "360-degree immersive stage", vibe: "Surround Sound", vibeNote: "Bass in the round - the pre-party home.", peak: "14:00–23:00" },
  { id: "subsidia",     name: "Subsidia Stage",      short: "SUBSIDIA",   color: "#22d3ee", size: 1.3, desc: "Excision-label showcase stage", vibe: "Label Night", vibeNote: "Subsidia Records takeover energy.", peak: "14:00–22:00" },
  { id: "forest-stage", name: "Forest Stage",        short: "FOREST",     color: "#34d399", size: 1.1, desc: "Deep-in-the-trees stage", vibe: "Hidden Forest", vibeNote: "Small canopy, big wubs.", peak: "14:00–22:00" },
  { id: "raptor-alley", name: "Raptor Alley",        short: "RAPTOR",     color: "#ef4444", size: 0.9, desc: "Late-night after-hours lane", vibe: "After Hours", vibeNote: "The valley does not sleep.", peak: "23:00–04:00" },
  { id: "grove",        name: "The Grove",           short: "GROVE",      color: "#eab308", size: 0.8, desc: "Campground stage", vibe: "Campground", vibeNote: "Morning-to-late sets where the camps live.", peak: "10:00–22:00" },
];

// Tier from curated headliner list (schedule-independent). Genres were best-
// known guesses defaulting to "Bass" until the flip (2026-09-11), which took
// each scheduled act's genre from the official app schedule.
//
// ⚠ NO STAGE ASSIGNMENTS ON PURPOSE, for the same reason as the set times
// below. All 201 acts used to carry a concrete stage - 80 subsidia, 69
// wompy-woods, 29 crater, 23 prehistoric - and NONE of that split was
// published. It was inferred from tier and day, then rendered as fact: the
// lineup screen drew a stage chip in that stage's colour, the map filtered
// by it, and only an artist-bio string said "provisional".
//
// The split was not merely unsourced, it was CONTRADICTED. Checked
// 2026-09-07: lostlandsfestival.com/lineup/ publishes two lineup graphics
// (main days + early entry) and no stage breakdown at all, and published
// coverage of the early-entry pre-party names THREE stages - Prehistoric,
// The Crater AND The Grove - where this data had Wednesday and Thursday
// entirely on The Crater. It also names ~11 Grove artists (Caspa, Dirt
// Monkey, Distinct Motive, HerShe, Hydraulix, Jaenga, Nikita The Wicked,
// Phrva, Smoakland, Super Future, Zen Selekta) that this file had on The
// Crater - which is also why The Grove and Raptor Alley read as "zero acts,
// probably an artifact". They were not an artifact. The acts were on the
// wrong stage.
//
// So: stage null for every act, which is the house form for an unpublished
// stage (III Points 218 acts, Escape Halloween 83). LL_STAGES keeps all
// seven - the stages are real, the ASSIGNMENT was not. The flip session
// (~Sep 12, when the official schedule drops in the Lost Lands app) fills
// stage and set time together from the official source, NOT from press.
//
// The flip fills this block from a sheet transcribed off the OFFICIAL schedule:
//   node scripts/import-set-times.mjs lost-lands-2026 <sheet.tsv> --source <official-url>
// id → [stageId, start, end], festival-local "HH:MM" (before 08:00 = after
// midnight). Every row is validated before a byte is written. An act absent
// here keeps stage null and blank times: TBA is a real answer, and a partial
// import ships only what the source shows.
const LL_SCHEDULE = {
  // SCHEDULE:BEGIN lost-lands-2026
  // source: https://github.com/johnta2000/johnta2000.github.io/blob/01315c1f03c0a01c9a8294132ac8cb6480a49ac3/convex/lostLandsSetTimes.ts · imported 2026-09-11 · 206 of 210 acts
  "llw19": ["crater", "13:00", "14:00"],  // Fresh Meat: NEGAT1VE5PACE
  "llw13": ["crater", "14:00", "15:00"],  // Mile32
  "llw4": ["crater", "15:00", "16:00"],  // Chassi
  "llw11": ["crater", "16:00", "17:00"],  // Izzy Vadim
  "llw15": ["crater", "17:00", "18:00"],  // Muerte
  "llw6": ["crater", "18:00", "19:00"],  // Emorfik B2B Usaybflow
  "llw2": ["crater", "19:00", "20:00"],  // Calcium B2B Mad Dubz
  "llw17": ["crater", "20:00", "21:00"],  // Riot Ten
  "llw1": ["crater", "21:00", "22:00"],  // Barely Alive
  "llw20": ["grove", "13:00", "14:00"],  // Fresh Meat: Hevnfall
  "llw14": ["grove", "14:00", "15:00"],  // MPORT
  "llw7": ["grove", "15:00", "15:50"],  // Gardella
  "llw10": ["grove", "15:50", "16:40"],  // Hydraulix
  "llw9": ["grove", "16:40", "17:30"],  // Hershe
  "llw12": ["grove", "17:30", "18:20"],  // Jaenga
  "llw16": ["grove", "18:20", "19:10"],  // Nikita, The Wicked
  "llw18": ["grove", "19:10", "20:00"],  // Smoakland
  "llw8": ["grove", "20:00", "20:50"],  // Hairitage
  "llw5": ["grove", "20:50", "21:40"],  // Distinct Motive
  "llw3": ["grove", "21:40", "22:30"],  // Caspa
  "llh13": ["crater", "13:00", "14:00"],  // Fresh Meat: Keeb
  "llh2": ["crater", "14:00", "15:00"],  // Deadcrow
  "llh14": ["crater", "15:00", "16:00"],  // Otsukare
  "llh5": ["crater", "16:00", "17:00"],  // Machaki
  "llh10": ["crater", "17:00", "18:00"],  // RZRKT
  "llh4": ["crater", "18:00", "19:00"],  // Funtcase
  "llh7": ["grove", "13:00", "14:00"],  // Mindset
  "llh12": ["grove", "14:00", "15:00"],  // Zen Selekta
  "llh9": ["grove", "15:00", "16:00"],  // Rsun
  "llh8": ["grove", "16:00", "17:00"],  // Phrva
  "llh11": ["grove", "17:00", "18:00"],  // Super Future
  "llh3": ["grove", "18:00", "19:00"],  // Dirt Monkey
  "llf52": ["prehistoric", "14:00", "15:00"],  // TYNAN
  "llf43": ["prehistoric", "15:00", "16:00"],  // Seth David
  "llf24": ["prehistoric", "16:00", "17:00"],  // Jkyl & Hyde
  "llf39": ["prehistoric", "17:00", "18:00"],  // Ravenscoon
  "llf20": ["prehistoric", "18:00", "19:00"],  // Infekt B2B Samplifire
  "llf19": ["prehistoric", "19:00", "20:00"],  // HOL!
  "llf48": ["prehistoric", "20:00", "21:00"],  // Sullivan King B2B Ray Volpe
  "llf28": ["prehistoric", "21:00", "22:00"],  // Levity
  "llf60": ["prehistoric", "22:10", "00:00"],  // Excision (2 Hour Set)
  "llf35": ["wompy-woods", "14:30", "15:30"],  // Paper Skies
  "llf54": ["wompy-woods", "15:30", "16:30"],  // VKTM
  "llf6": ["wompy-woods", "16:30", "17:30"],  // Benda
  "llf16": ["wompy-woods", "17:30", "18:30"],  // Drinkurwater
  "llf11": ["wompy-woods", "18:30", "19:30"],  // Dion Timmer
  "llf56": ["wompy-woods", "19:30", "20:30"],  // Wooli (Sunset Set)
  "llf29": ["wompy-woods", "20:30", "21:30"],  // Liquid Stranger
  "llf32": ["wompy-woods", "21:30", "22:45"],  // Nghtmre
  "llf49": ["wompy-woods", "22:45", "00:00"],  // The Resistance
  "llf46": ["wompy-woods", "00:15", "01:10"],  // Sippy
  "llf58": ["wompy-woods", "01:10", "02:05"],  // YOOKIE
  "llf42": ["wompy-woods", "02:05", "03:00"],  // Riot
  "llf34": ["wompy-woods", "03:00", "04:00"],  // Oliverse
  "llf61": ["crater", "14:00", "15:15"],  // Shank Aaron
  "llf10": ["crater", "15:15", "16:25"],  // Crizzly
  "llf3": ["crater", "16:25", "17:30"],  // Badklaat
  "llf62": ["crater", "17:30", "18:35"],  // The Frim
  "llf5": ["crater", "18:35", "19:40"],  // Bear Grillz
  "llf13": ["crater", "19:40", "20:45"],  // Doctor P
  "llf7": ["crater", "20:45", "21:50"],  // Borgore
  "llf12": ["crater", "21:50", "22:55"],  // Dirtysnatcha
  "llf50": ["crater", "22:55", "00:00"],  // The Widdler
  "llf27": ["subsidia", "15:00", "16:00"],  // Lazrus
  "llf37": ["subsidia", "16:00", "17:00"],  // Poni
  "llf1": ["subsidia", "17:00", "18:00"],  // $J
  "llf18": ["subsidia", "18:00", "19:00"],  // Future Exit
  "llf17": ["subsidia", "19:00", "20:00"],  // Dubscribe
  "llf25": ["subsidia", "20:00", "21:00"],  // Kliptic
  "llf33": ["subsidia", "21:00", "22:00"],  // Nimda
  "llf53": ["subsidia", "22:00", "23:00"],  // Vampa
  "llf22": ["subsidia", "23:00", "00:00"],  // Izadi
  "llf59": ["subsidia", "00:00", "01:00"],  // Zero
  "llf26": ["subsidia", "01:00", "02:00"],  // Klo
  "llf9": ["subsidia", "02:00", "03:00"],  // Casey Club
  "llf31": ["subsidia", "03:00", "04:00"],  // Neumonic
  "llf15": ["forest-stage", "16:00", "17:00"],  // Dr. Ushuu
  "llf2": ["forest-stage", "17:00", "18:00"],  // Austeria
  "llf38": ["forest-stage", "18:00", "19:00"],  // Probcause
  "llf8": ["forest-stage", "19:00", "20:00"],  // Canabliss
  "llf21": ["forest-stage", "20:00", "21:00"],  // Ivy Lab
  "llf23": ["forest-stage", "21:00", "22:00"],  // Jantsen
  "llf57": ["forest-stage", "22:00", "23:00"],  // Xotix
  "llf44": ["forest-stage", "23:00", "00:00"],  // Shlump
  "llf41": ["forest-stage", "00:00", "01:00"],  // Richard Finger
  "llf30": ["forest-stage", "01:00", "02:00"],  // Lumasi
  "llf55": ["forest-stage", "02:00", "03:00"],  // Wiley
  "llf51": ["forest-stage", "03:00", "04:00"],  // Twopercent
  "llf63": ["raptor-alley", "00:00", "01:00"],  // Funtcase B2B Doctor P (DnB Set)
  "llf45": ["raptor-alley", "01:00", "02:00"],  // Sigma
  "llf47": ["raptor-alley", "02:00", "03:00"],  // Subsonic
  "llf4": ["raptor-alley", "03:00", "04:00"],  // Basstripper
  "lls44": ["prehistoric", "14:00", "15:00"],  // Neotek
  "lls10": ["prehistoric", "15:00", "16:00"],  // Capochino
  "lls28": ["prehistoric", "16:00", "16:55"],  // Heyz
  "lls20": ["prehistoric", "16:55", "17:50"],  // Effin
  "lls33": ["prehistoric", "17:50", "18:50"],  // Jessica Audiffred
  "lls22": ["prehistoric", "18:50", "19:50"],  // Flux Pavilion
  "lls61": ["prehistoric", "19:50", "20:50"],  // Zomboy
  "lls35": ["prehistoric", "20:50", "21:50"],  // Kai Wachi
  "lls50": ["prehistoric", "21:50", "22:50"],  // Slander
  "lls30": ["prehistoric", "22:50", "00:00"],  // Illenium
  "lls3": ["wompy-woods", "14:30", "15:30"],  // All The Reason
  "lls29": ["wompy-woods", "15:30", "16:30"],  // HVDES
  "lls7": ["wompy-woods", "16:30", "17:30"],  // Big Florida
  "lls46": ["wompy-woods", "17:30", "18:30"],  // Phaseone
  "lls24": ["wompy-woods", "18:30", "19:30"],  // GHENGAR
  "lls49": ["wompy-woods", "19:30", "20:30"],  // Seven Lions (Sunset Set)
  "lls60": ["wompy-woods", "20:30", "21:30"],  // Zingara
  "lls23": ["wompy-woods", "21:30", "22:45"],  // Ganja White Night
  "lls53": ["wompy-woods", "22:45", "00:00"],  // Subtronics B2B Level Up
  "lls32": ["wompy-woods", "00:15", "01:10"],  // Ivory
  "lls51": ["wompy-woods", "01:10", "02:05"],  // Space Wizard
  "lls54": ["wompy-woods", "02:05", "03:00"],  // Tisoki
  "lls9": ["wompy-woods", "03:00", "04:00"],  // Brainrack
  "lls1": ["crater", "14:00", "15:15"],  // 2DY4
  "lls57": ["crater", "15:15", "16:25"],  // Whales
  "lls52": ["crater", "16:25", "17:30"],  // Stoned Level
  "lls47": ["crater", "17:30", "18:35"],  // Prosecute
  "lls15": ["crater", "18:35", "19:40"],  // Cyclops
  "lls36": ["crater", "19:40", "20:45"],  // Layz
  "lls58": ["crater", "20:45", "21:50"],  // Whethan
  "lls19": ["crater", "21:50", "22:55"],  // Dr. Fresch
  "lls21": ["crater", "22:55", "00:00"],  // Flosstradamus
  "lls42": ["subsidia", "15:00", "16:00"],  // Myrias
  "lls26": ["subsidia", "16:00", "17:00"],  // Green Matter
  "lls48": ["subsidia", "17:00", "18:00"],  // Saint Miller
  "lls45": ["subsidia", "18:00", "19:00"],  // Noetika
  "lls11": ["subsidia", "19:00", "20:00"],  // Chozen
  "lls56": ["subsidia", "20:00", "21:00"],  // Truth
  "lls55": ["subsidia", "21:00", "22:00"],  // Tokyo Machine
  "lls37": ["subsidia", "22:00", "23:00"],  // Leotrix
  "lls4": ["subsidia", "23:00", "00:00"],  // Au5
  "lls43": ["subsidia", "00:00", "01:00"],  // Mythm
  "lls59": ["subsidia", "01:00", "02:00"],  // Wraz
  "lls34": ["subsidia", "02:00", "03:00"],  // Josh Teed
  "lls39": ["subsidia", "03:00", "04:00"],  // Lowcation
  "lls14": ["forest-stage", "16:00", "17:00"],  // Crumb Pit
  "lls6": ["forest-stage", "17:00", "18:00"],  // Bella Renee
  "lls41": ["forest-stage", "18:00", "19:00"],  // Mozey
  "lls17": ["forest-stage", "19:00", "20:00"],  // Delta Heavy
  "lls27": ["forest-stage", "20:00", "21:00"],  // Hedex
  "lls8": ["forest-stage", "21:00", "22:00"],  // Bou
  "lls40": ["forest-stage", "22:00", "23:00"],  // Mefjus + Daxta MC
  "lls2": ["forest-stage", "23:00", "00:00"],  // AEON:MODE B2B Blossom
  "llf40": ["forest-stage", "00:00", "01:00"],  // Reaper
  "lls18": ["forest-stage", "01:00", "02:00"],  // Dirtyphonics
  "lls13": ["forest-stage", "02:00", "03:00"],  // Craze B2B Dieselboy
  "lls31": ["forest-stage", "03:00", "04:00"],  // Imanu
  "lls38": ["raptor-alley", "00:00", "01:00"],  // Lil Texas
  "lls25": ["raptor-alley", "01:00", "02:00"],  // Gladde Paling
  "lls16": ["raptor-alley", "02:00", "03:00"],  // Darksiderz B2B Madgrrl
  "lls5": ["raptor-alley", "03:00", "04:00"],  // Audiofreq
  "llu44": ["prehistoric", "14:00", "14:55"],  // Usaybflow
  "llu27": ["prehistoric", "14:55", "15:50"],  // Mad Dubz
  "llu6": ["prehistoric", "15:50", "16:45"],  // Avello
  "llu18": ["prehistoric", "16:45", "17:40"],  // Grabbitz
  "llu24": ["prehistoric", "17:40", "18:35"],  // Kompany
  "llu5": ["prehistoric", "19:30", "20:30"],  // Atliens (Sunset Set)
  "llu2": ["prehistoric", "20:30", "21:30"],  // Crankdat B2B Alleycvt
  "llu15": ["prehistoric", "21:40", "22:47"],  // Excision B2B Space Laces
  "llu12": ["wompy-woods", "15:00", "16:00"],  // Dream Takers
  "llu49": ["wompy-woods", "16:00", "17:00"],  // Wonkywilla
  "llu23": ["wompy-woods", "17:00", "18:00"],  // Know Good
  "llu13": ["wompy-woods", "18:00", "19:00"],  // Eptic B2B LYNY
  "llu14": ["wompy-woods", "19:00", "19:50"],  // Excision (Detox Set)
  "llu1": ["wompy-woods", "19:50", "20:50"],  // Adventure Club (Throwback Set)
  "llu45": ["wompy-woods", "20:50", "21:45"],  // Virtual Riot
  "llu7": ["wompy-woods", "21:45", "23:00"],  // Boogie T
  "llu4": ["wompy-woods", "23:15", "00:10"],  // Armnhmr
  "llu19": ["wompy-woods", "00:10", "01:05"],  // Haliene
  "llu10": ["wompy-woods", "01:05", "02:00"],  // Crystal Skies
  "llu50": ["wompy-woods", "02:00", "03:00"],  // Yetep
  "llu32": ["crater", "14:00", "15:15"],  // Pretty Sweet
  "llu26": ["crater", "15:15", "16:25"],  // Luci
  "llu9": ["crater", "16:25", "17:30"],  // Codd Dubz
  "llu43": ["crater", "17:30", "18:35"],  // Trivecta
  "llu38": ["crater", "18:35", "19:40"],  // Sodown
  "llu48": ["crater", "19:40", "20:45"],  // William Black
  "llu25": ["crater", "20:45", "21:50"],  // Krewella
  "llu8": ["crater", "21:50", "23:00"],  // Champagne Drip
  "llu16": ["subsidia", "16:00", "17:00"],  // FINNUH
  "llu40": ["subsidia", "17:00", "18:00"],  // SQISHI
  "llu34": ["subsidia", "18:00", "19:00"],  // ROI*
  "llu21": ["subsidia", "19:00", "20:00"],  // Hurtbox
  "llu20": ["subsidia", "20:00", "21:00"],  // Hostage Situation
  "llu28": ["subsidia", "21:00", "22:00"],  // Modal Nodes
  "llu46": ["subsidia", "22:00", "23:00"],  // Warlord
  "llu51": ["subsidia", "23:00", "00:00"],  // YVM3
  "llu36": ["subsidia", "00:00", "01:00"],  // Sisto
  "llu29": ["subsidia", "01:00", "02:00"],  // OG NIXIN
  "llu30": ["subsidia", "02:00", "03:00"],  // Onara
  "llu35": ["forest-stage", "16:00", "17:00"],  // Ryns
  "llu11": ["forest-stage", "17:00", "18:00"],  // Distant Matter
  "llu3": ["forest-stage", "18:00", "19:00"],  // Arlo
  "llu52": ["forest-stage", "19:00", "20:00"],  // Zoey808
  "llu42": ["forest-stage", "20:00", "21:00"],  // Taiki Nulight
  "llu37": ["forest-stage", "21:00", "22:00"],  // Skilah
  "llu31": ["forest-stage", "22:00", "23:00"],  // Passport
  "llu47": ["forest-stage", "23:00", "00:00"],  // Wax Motif
  "llu41": ["forest-stage", "00:00", "01:00"],  // Stumpi
  "llu53": ["forest-stage", "01:00", "02:00"],  // Black Tiger Sex Machine (Unmasked)
  "llu17": ["forest-stage", "02:00", "03:00"],  // Ghastly
  "llu39": ["raptor-alley", "23:00", "00:00"],  // Sportmode
  "llu33": ["raptor-alley", "00:00", "01:00"],  // Remk
  "llu22": ["raptor-alley", "01:00", "02:00"],  // Killmatter
  // SCHEDULE:END
};
const _llMk = (id, name, genre, tier, day) => {
  // ⚠ NEVER SYNTHESISE A TIME HERE. Pre-flip these were derived from tier,
  // which produced 3 distinct start/end pairs across 201 acts that read as a
  // real schedule. LL_SCHEDULE above (written by scripts/import-set-times.mjs
  // from the app schedule) is the only way a time gets in, and verify.mjs
  // refuses a live festival where any act is left blank.
  const s = LL_SCHEDULE[id];
  return { id, name, genre, country: "—", stage: s ? s[0] : null, day, start: s ? s[1] : "", end: s ? s[2] : "", tier,
    img: "linear-gradient(135deg, #84cc16, #0a1a0c)",
    bio: s ? "Playing Lost Lands 2026."
           : "Playing Lost Lands 2026. Stage and set time drop in the Lost Lands app about a week out." };
};

const LL_ARTISTS = [
  // ── WEDNESDAY (day 1 - early entry pre-party) ──
  _llMk("llw1", "Barely Alive", "Dubstep", 2, 1),
  _llMk("llw2", "Calcium B2B Mad Dubz", "Dubstep", 2, 1),
  _llMk("llw3", "Caspa", "Dubstep", 2, 1),
  _llMk("llw4", "Chassi", "Bass", 2, 1),
  _llMk("llw5", "Distinct Motive", "Dubstep", 2, 1),
  _llMk("llw6", "Emorfik B2B Usaybflow", "Dubstep", 2, 1),
  _llMk("llw7", "Gardella", "Bass", 2, 1),
  _llMk("llw8", "Hairitage", "Dubstep", 2, 1),
  _llMk("llw9", "Hershe", "Bass", 2, 1),
  _llMk("llw10", "Hydraulix", "Bass", 2, 1),
  _llMk("llw11", "Izzy Vadim", "Bass", 2, 1),
  _llMk("llw12", "Jaenga", "Bass", 2, 1),
  _llMk("llw13", "Mile32", "Bass", 2, 1),
  _llMk("llw14", "MPORT", "Bass", 2, 1),
  _llMk("llw15", "Muerte", "Bass", 2, 1),
  _llMk("llw16", "Nikita, The Wicked", "Bass", 2, 1),
  _llMk("llw17", "Riot Ten", "Dubstep", 2, 1),
  _llMk("llw18", "Smoakland", "Bass", 2, 1),
  // Added at the flip: in the official app schedule, not on the lineup poster.
  _llMk("llw19", "Fresh Meat: NEGAT1VE5PACE", "Bass", 1, 1),
  _llMk("llw20", "Fresh Meat: Hevnfall", "Bass", 1, 1),
  // ── THURSDAY (day 2 - early entry) ──
  // Dropped at the flip: Alienpark and MEGA B2B2B2B PRE-PARTY (llh1, llh6) are
  // on the poster but in no slot of the app schedule, and verify.mjs refuses a
  // live festival with some acts timed and some blank.
  _llMk("llh2", "Deadcrow", "Wave", 2, 2),
  _llMk("llh3", "Dirt Monkey", "Dubstep", 2, 2),
  _llMk("llh4", "Funtcase", "Dubstep", 2, 2),
  _llMk("llh5", "Machaki", "Bass", 2, 2),
  _llMk("llh7", "Mindset", "Bass", 2, 2),
  _llMk("llh8", "Phrva", "Bass", 2, 2),
  _llMk("llh9", "Rsun", "Bass", 2, 2),
  _llMk("llh10", "RZRKT", "Bass", 2, 2),
  _llMk("llh11", "Super Future", "Bass", 2, 2),
  _llMk("llh12", "Zen Selekta", "Bass", 2, 2),
  // Added at the flip: in the official app schedule, not on the lineup poster.
  _llMk("llh13", "Fresh Meat: Keeb", "Bass", 1, 2),
  _llMk("llh14", "Otsukare", "Bass", 1, 2),
  // ── FRIDAY (day 3) ──
  _llMk("llf1", "$J", "Bass", 1, 3),
  _llMk("llf2", "Austeria", "Dubstep", 1, 3),
  _llMk("llf3", "Badklaat", "Dubstep", 1, 3),
  _llMk("llf4", "Basstripper", "Drum & Bass", 1, 3),
  _llMk("llf5", "Bear Grillz", "Dubstep", 2, 3),
  _llMk("llf6", "Benda", "Dubstep", 1, 3),
  _llMk("llf7", "Borgore", "Dubstep", 2, 3),
  _llMk("llf8", "Canabliss", "Bass", 1, 3),
  _llMk("llf9", "Casey Club", "Bass", 1, 3),
  _llMk("llf10", "Crizzly", "Dubstep", 2, 3),
  _llMk("llf11", "Dion Timmer", "Dubstep", 2, 3),
  _llMk("llf12", "Dirtysnatcha", "Bass", 1, 3),
  _llMk("llf13", "Doctor P", "Dubstep", 2, 3),
  // Dropped at the flip: Dodge & Fuski (llf14) and Pegboard Nerds (llf36), same
  // reason as the Thursday pair above.
  _llMk("llf15", "Dr. Ushuu", "Bass", 1, 3),
  _llMk("llf16", "Drinkurwater", "Dubstep", 1, 3),
  _llMk("llf17", "Dubscribe", "Bass", 1, 3),
  _llMk("llf60", "Excision (2 Hour Set)", "Dubstep", 3, 3),
  _llMk("llf18", "Future Exit", "Bass", 1, 3),
  _llMk("llf19", "HOL!", "Dubstep", 2, 3),
  _llMk("llf20", "Infekt B2B Samplifire", "Dubstep", 2, 3),
  _llMk("llf21", "Ivy Lab", "Bass", 2, 3),
  _llMk("llf22", "Izadi", "Bass", 1, 3),
  _llMk("llf23", "Jantsen", "Dubstep", 2, 3),
  _llMk("llf24", "Jkyl & Hyde", "Dubstep", 1, 3),
  _llMk("llf25", "Kliptic", "Bass", 2, 3),
  _llMk("llf26", "Klo", "Bass", 2, 3),
  _llMk("llf27", "Lazrus", "Bass", 2, 3),
  _llMk("llf28", "Levity", "Bass", 2, 3),
  _llMk("llf29", "Liquid Stranger", "Bass", 2, 3),
  _llMk("llf30", "Lumasi", "Bass", 1, 3),
  _llMk("llf31", "Neumonic", "Bass", 2, 3),
  _llMk("llf32", "Nghtmre", "Bass", 3, 3),
  _llMk("llf33", "Nimda", "Bass", 1, 3),
  _llMk("llf34", "Oliverse", "Dubstep", 1, 3),
  _llMk("llf35", "Paper Skies", "Bass", 2, 3),
  _llMk("llf37", "Poni", "Bass", 1, 3),
  _llMk("llf38", "Probcause", "Bass", 1, 3),
  _llMk("llf39", "Ravenscoon", "Bass", 2, 3),
  _llMk("llf41", "Richard Finger", "Bass", 1, 3),
  _llMk("llf42", "Riot", "Dubstep", 2, 3),
  _llMk("llf43", "Seth David", "Bass", 1, 3),
  _llMk("llf44", "Shlump", "Bass", 2, 3),
  _llMk("llf45", "Sigma", "Drum & Bass", 2, 3),
  _llMk("llf46", "Sippy", "Dubstep", 2, 3),
  _llMk("llf47", "Subsonic", "Drum & Bass", 1, 3),
  _llMk("llf48", "Sullivan King B2B Ray Volpe", "Dubstep", 3, 3),
  _llMk("llf49", "The Resistance", "Dubstep", 2, 3),
  _llMk("llf50", "The Widdler", "Dubstep", 2, 3),
  _llMk("llf51", "Twopercent", "Bass", 1, 3),
  _llMk("llf52", "TYNAN", "Dubstep", 1, 3),
  _llMk("llf53", "Vampa", "Dubstep", 2, 3),
  _llMk("llf54", "VKTM", "Bass", 1, 3),
  _llMk("llf55", "Wiley", "Bass", 2, 3),
  _llMk("llf56", "Wooli (Sunset Set)", "Dubstep", 3, 3),
  _llMk("llf57", "Xotix", "Bass", 1, 3),
  _llMk("llf58", "YOOKIE", "Dubstep", 2, 3),
  _llMk("llf59", "Zero", "Bass", 1, 3),
  // Added at the flip: in the official app schedule, not on the lineup poster.
  _llMk("llf61", "Shank Aaron", "Bass", 1, 3),
  _llMk("llf62", "The Frim", "Bass", 1, 3),
  _llMk("llf63", "Funtcase B2B Doctor P (DnB Set)", "Dubstep", 2, 3),
  // ── SATURDAY (day 4) ──
  _llMk("lls1", "2DY4", "Dubstep", 1, 4),
  _llMk("lls2", "AEON:MODE B2B Blossom", "Drum & Bass", 1, 4),
  _llMk("lls3", "All The Reason", "Bass", 1, 4),
  _llMk("lls4", "Au5", "Melodic Bass", 2, 4),
  _llMk("lls5", "Audiofreq", "Hard Dance", 1, 4),
  _llMk("lls6", "Bella Renee", "Bass", 1, 4),
  _llMk("lls7", "Big Florida", "Bass", 1, 4),
  _llMk("lls8", "Bou", "Drum & Bass", 2, 4),
  _llMk("lls9", "Brainrack", "Bass", 1, 4),
  _llMk("lls10", "Capochino", "Bass", 1, 4),
  _llMk("lls11", "Chozen", "Bass", 1, 4),
  _llMk("lls13", "Craze B2B Dieselboy", "Trap", 1, 4),
  _llMk("lls14", "Crumb Pit", "Bass", 2, 4),
  _llMk("lls15", "Cyclops", "Dubstep", 1, 4),
  _llMk("lls16", "Darksiderz B2B Madgrrl", "Hard Dance", 1, 4),
  _llMk("lls17", "Delta Heavy", "Drum & Bass", 2, 4),
  _llMk("lls18", "Dirtyphonics", "Dubstep", 2, 4),
  _llMk("lls19", "Dr. Fresch", "Bass House", 3, 4),
  _llMk("lls20", "Effin", "Dubstep", 1, 4),
  _llMk("lls21", "Flosstradamus", "Trap", 3, 4),
  _llMk("lls22", "Flux Pavilion", "Dubstep", 3, 4),
  _llMk("lls23", "Ganja White Night", "Dubstep", 3, 4),
  _llMk("lls24", "GHENGAR", "Dubstep", 2, 4),
  _llMk("lls25", "Gladde Paling", "Bass", 1, 4),
  _llMk("lls26", "Green Matter", "Bass", 1, 4),
  _llMk("lls27", "Hedex", "Drum & Bass", 2, 4),
  _llMk("lls28", "Heyz", "Dubstep", 2, 4),
  _llMk("lls29", "HVDES", "Bass", 1, 4),
  _llMk("lls30", "Illenium", "Melodic Bass", 3, 4),
  _llMk("lls31", "Imanu", "Drum & Bass", 2, 4),
  _llMk("lls32", "Ivory", "Bass", 2, 4),
  _llMk("lls33", "Jessica Audiffred", "Dubstep", 3, 4),
  _llMk("lls34", "Josh Teed", "Bass", 1, 4),
  _llMk("lls35", "Kai Wachi", "Dubstep", 3, 4),
  _llMk("lls36", "Layz", "Dubstep", 2, 4),
  _llMk("lls37", "Leotrix", "Bass", 2, 4),
  _llMk("lls38", "Lil Texas", "Hard Dance", 1, 4),
  _llMk("lls39", "Lowcation", "Bass", 1, 4),
  _llMk("lls40", "Mefjus + Daxta MC", "Drum & Bass", 2, 4),
  _llMk("lls41", "Mozey", "Bass", 2, 4),
  _llMk("lls42", "Myrias", "Bass", 1, 4),
  _llMk("lls43", "Mythm", "Bass", 1, 4),
  _llMk("lls44", "Neotek", "Bass", 1, 4),
  _llMk("lls45", "Noetika", "Bass", 1, 4),
  _llMk("lls46", "Phaseone", "Dubstep", 2, 4),
  _llMk("lls47", "Prosecute", "Bass", 2, 4),
  _llMk("lls48", "Saint Miller", "Bass", 2, 4),
  _llMk("lls49", "Seven Lions (Sunset Set)", "Melodic Bass", 3, 4),
  _llMk("lls50", "Slander", "Melodic Bass", 3, 4),
  _llMk("lls51", "Space Wizard", "Dubstep", 1, 4),
  _llMk("lls52", "Stoned Level", "Bass", 1, 4),
  _llMk("lls53", "Subtronics B2B Level Up", "Dubstep", 3, 4),
  _llMk("lls54", "Tisoki", "Dubstep", 2, 4),
  _llMk("lls55", "Tokyo Machine", "Bass", 3, 4),
  _llMk("lls56", "Truth", "Dubstep", 2, 4),
  _llMk("lls57", "Whales", "Dubstep", 1, 4),
  _llMk("lls58", "Whethan", "Bass", 3, 4),
  _llMk("lls59", "Wraz", "Bass", 1, 4),
  _llMk("lls60", "Zingara", "Bass", 1, 4),
  _llMk("lls61", "Zomboy", "Dubstep", 3, 4),
  // Moved at the flip: the poster had Reaper on Friday, the official app has
  // him on Saturday night (Forest, 00:00). The id keeps its Friday prefix so
  // any existing save still resolves.
  _llMk("llf40", "Reaper", "Drum & Bass", 2, 4),
  // ── SUNDAY (day 5) ──
  _llMk("llu1", "Adventure Club (Throwback Set)", "Melodic Bass", 2, 5),
  _llMk("llu3", "Arlo", "Bass", 2, 5),
  _llMk("llu4", "Armnhmr", "Melodic Bass", 2, 5),
  _llMk("llu5", "Atliens (Sunset Set)", "Dubstep", 2, 5),
  _llMk("llu6", "Avello", "Dubstep", 1, 5),
  _llMk("llu7", "Boogie T", "Dubstep", 1, 5),
  _llMk("llu8", "Champagne Drip", "Bass", 2, 5),
  _llMk("llu9", "Codd Dubz", "Dubstep", 1, 5),
  _llMk("llu2", "Crankdat B2B Alleycvt", "Dubstep", 1, 5),
  _llMk("llu10", "Crystal Skies", "Melodic Bass", 2, 5),
  _llMk("llu11", "Distant Matter", "Bass", 1, 5),
  _llMk("llu12", "Dream Takers", "Bass", 1, 5),
  _llMk("llu13", "Eptic B2B LYNY", "Dubstep", 3, 5),
  _llMk("llu14", "Excision (Detox Set)", "Dubstep", 3, 5),
  _llMk("llu15", "Excision B2B Space Laces", "Dubstep", 3, 5),
  _llMk("llu16", "FINNUH", "Bass", 1, 5),
  _llMk("llu17", "Ghastly", "Bass House", 2, 5),
  _llMk("llu18", "Grabbitz", "Bass", 3, 5),
  _llMk("llu19", "Haliene", "Melodic Bass", 2, 5),
  _llMk("llu20", "Hostage Situation", "Bass", 2, 5),
  _llMk("llu21", "Hurtbox", "Bass", 2, 5),
  _llMk("llu22", "Killmatter", "Bass", 1, 5),
  _llMk("llu23", "Know Good", "Bass", 1, 5),
  _llMk("llu24", "Kompany", "Dubstep", 3, 5),
  _llMk("llu25", "Krewella", "Bass", 3, 5),
  _llMk("llu26", "Luci", "Bass", 2, 5),
  _llMk("llu27", "Mad Dubz", "Bass", 1, 5),
  _llMk("llu28", "Modal Nodes", "Bass", 1, 5),
  _llMk("llu29", "OG NIXIN", "Bass", 1, 5),
  _llMk("llu30", "Onara", "Bass", 1, 5),
  _llMk("llu31", "Passport", "Bass", 1, 5),
  _llMk("llu32", "Pretty Sweet", "Bass", 1, 5),
  _llMk("llu33", "Remk", "Bass", 1, 5),
  _llMk("llu34", "ROI*", "Bass", 1, 5),
  _llMk("llu35", "Ryns", "Bass", 1, 5),
  _llMk("llu36", "Sisto", "Bass", 2, 5),
  _llMk("llu37", "Skilah", "Bass", 1, 5),
  _llMk("llu38", "Sodown", "Bass", 1, 5),
  _llMk("llu39", "Sportmode", "Bass", 2, 5),
  _llMk("llu40", "SQISHI", "Bass", 1, 5),
  _llMk("llu41", "Stumpi", "Bass House", 1, 5),
  _llMk("llu42", "Taiki Nulight", "UK Bass", 2, 5),
  _llMk("llu43", "Trivecta", "Melodic Bass", 2, 5),
  _llMk("llu44", "Usaybflow", "Bass", 2, 5),
  _llMk("llu45", "Virtual Riot", "Dubstep", 3, 5),
  _llMk("llu46", "Warlord", "Bass", 1, 5),
  _llMk("llu47", "Wax Motif", "Bass House", 2, 5),
  _llMk("llu48", "William Black", "Melodic Bass", 2, 5),
  _llMk("llu49", "Wonkywilla", "Bass", 2, 5),
  _llMk("llu50", "Yetep", "Melodic Bass", 2, 5),
  _llMk("llu51", "YVM3", "Dubstep", 2, 5),
  _llMk("llu52", "Zoey808", "Bass", 1, 5),
  // Added at the flip: in the official app schedule, not on the lineup poster.
  _llMk("llu53", "Black Tiger Sex Machine (Unmasked)", "Bass", 2, 5),
];

const LL_AMENITIES = [
  { id: "lla1", type: "water", label: "Free Water", x: 40, y: 35 },
  { id: "lla2", type: "water", label: "Free Water", x: 62, y: 58 },
  { id: "lla3", type: "food", label: "Food Vendors", x: 48, y: 30 },
  { id: "lla4", type: "med", label: "Nest (Medical)", x: 52, y: 55 },
  { id: "lla5", type: "info", label: "Info & Lost+Found", x: 42, y: 78 },
  { id: "lla6", type: "toilet", label: "Restrooms", x: 30, y: 40 },
  { id: "lla7", type: "toilet", label: "Restrooms", x: 68, y: 48 },
  { id: "lla8", type: "info", label: "Lockers", x: 36, y: 52 },
];

// ── Multi-festival wave 1 — five retrospective 2026 builds ───────────
// Ultra Miami, Governors Ball, Summerfest, Lollapalooza and Outside Lands.
// Their data layers live in data/festivals/<id>.js rather than here: between
// them they carry ~1,000 set times, which would more than double this file and
// make every future lineup edit a merge hazard in the one file every screen
// imports. Each module is an IIFE that leaks nothing and registers itself on
// window.PLURSKY_FESTIVALS, so the only contract is "load before data.jsx" —
// enforced in index.html, mirrored in sw.js's precache list and in
// scripts/verify.mjs's probe.
//
// Registration is defensive on purpose. A module that failed to load (stale
// service-worker cache mid-deploy, a 404 on a renamed file) drops that one
// festival out of the switcher with a console warning; it does not throw and
// take the whole app's data layer down with it. The existing four festivals
// above are untouched — moving them out is a separate, riskier change.
// ⚠️ THIS IS AN ALLOW-LIST, NOT A SCAN. A module can register itself on
// window.PLURSKY_FESTIVALS, load cleanly, parse in the verify gate, and still
// never appear in the app if its id is missing here — it fails silently, with
// no warning, because the loop never asks for it. (Caught 2026-08-29 when
// iii-points-2026 booted straight back to EDC.) Adding a festival module means
// adding its id HERE as well as to index.html and sw.js.
// ── Unplaced acts ─────────────────────────────────────────────────────────
// A festival can ship artists whose STAGE IS NOT PUBLISHED YET: Escape
// Halloween 2026 announces its lineup by day months before it says who plays
// where, and III Points 2026 carries 218 acts with no stage at all. Those
// artists have `stage: null`, so every STAGES.find() below can miss.
//
// It used to crash. `stage.color` at the artist row threw "Cannot read
// properties of undefined (reading 'color')" and the whole Lineup screen fell
// through to the error boundary. Nobody saw it because both affected
// festivals are gated — III Points would have crashed the moment it flipped
// on Oct 16.
//
// ⚠ color MUST be a real hex, not a CSS var: this file builds colours by
// string concatenation (`${stage.color}1a`), which silently produces garbage
// for `var(--x)1a`.
const UNPLACED_STAGE = { id: null, name: "Stage TBA", short: "TBA", color: "#8a8580", size: 1 };

const _WAVE1_IDS = [
  "ultra-miami-2026", "governors-ball-2026", "summerfest-2026",
  "lollapalooza-2026", "outside-lands-2026",
  "iii-points-2026", "nocturnal-wonderland-2026", "crssd-fall-2026",
  "portola-2026",
  "hard-summer-2026", "arc-2026", "escape-halloween-2026",
  "dreamstate-socal-2026",
  "decadence-colorado-2026",
  "countdown-nye-2026",
  "lights-all-night-2026",
  "decadence-arizona-2026",
  "sunset-on-the-river-2027",
  "dwp-2026",
  "edc-thailand-2026",
  "tomorrowland-thailand-2026",
  "groove-cruise-2027",
  "day-zero-tulum-2027",
  "coachella-2027",
  "time-warp-2027",
  "tomorrowland-winter-2027",
  "lollapalooza-brasil-2027",
  "lollapalooza-chile-2027",
  "forbidden-kingdom-2027",
  "ubbi-dubbi-2027",
  "lightning-in-a-bottle-2027",
  "edc-mexico-2027",
];
const _WAVE1 = (typeof window !== "undefined" && window.PLURSKY_FESTIVALS) || {};
for (const _id of _WAVE1_IDS) {
  const _f = _WAVE1[_id];
  if (!_f || !_f.config || !_f.stages || !_f.artists) {
    console.warn("[plursky] festival module missing or incomplete:", _id);
    continue;
  }
  FESTIVALS_REGISTRY.push({ config: _f.config, ...(_f.registry || { available: false }) });
}

const _regConfig = (id) => FESTIVALS_REGISTRY.find(f => f.config.id === id).config;

// The registry entry for a festival, and the one question the UI asks of it:
// is this festival open with its set times still unpublished? `scheduleTBA`
// lives on the REGISTRY entry, not on FESTIVAL_CONFIG, so every screen that
// wants it would otherwise repeat the same .find() — which is how app.jsx,
// data.jsx and spotify.jsx each grew their own copy.
const _regEntry = (id) => FESTIVALS_REGISTRY.find(f => f && f.config && f.config.id === id) || null;
function isScheduleTBA(id) {
  const e = _regEntry(id || (typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG.id : null));
  return !!(e && e.available && e.scheduleTBA);
}
// The ONE festival whose stage-to-stage walk minutes are hand-measured
// (map.jsx WALK_PAIRS, home.jsx _WALK_MIN). Both tables are keyed by BARE
// stage id — "kinetic", "circuit", "neon", "stereo" — and EDC Orlando reuses
// four of exactly those ids for stages 2,000 miles away, so an unguarded
// lookup hands Las Vegas Motor Speedway minutes to a phone in Tinker Field.
//
// It lives here, on the lookup, and not in a live-festival check, because
// getActiveFestivalId() requires festivalCanBeActive (open, or early access
// for Plus): a GATED festival can never become the active one, so nothing
// that reasons about the active festival can see this. EDC Orlando is gated today and un-gates at the Nov 6-8 flip.
//
// A festival earns a table by measuring its own geometry against an official
// patron map — #97. That fleet-wide bar is a trust policy, not a founder
// ruling: the founder ruling behind it is ACL-specific (no distance claims
// until ACL's geometry is verified), and applying the same bar to every
// festival is ours. Don't re-attribute it.
const WALK_TABLE_FESTIVAL_ID = "edc-lv-2026";

const _DATA_SETS = {
  "edc-lv-2026":          { stages: STAGES,     artists: ARTISTS,     amenities: AMENITIES,     config: FESTIVAL_CONFIG },
  "acl-2026":             { stages: ACL_STAGES, artists: ACL_ARTISTS, amenities: ACL_AMENITIES, removedFromLineup: ACL_REMOVED_FROM_LINEUP, config: _regConfig("acl-2026") },
  "lost-lands-2026":      { stages: LL_STAGES,  artists: LL_ARTISTS,  amenities: LL_AMENITIES,  config: _regConfig("lost-lands-2026") },
  "edc-orlando-2026":     { stages: EDCO_STAGES, artists: EDCO_ARTISTS, amenities: EDCO_AMENITIES, config: _regConfig("edc-orlando-2026") },
};
for (const _id of _WAVE1_IDS) {
  const _f = _WAVE1[_id];
  if (!_f) continue;
  _DATA_SETS[_id] = { stages: _f.stages, artists: _f.artists, amenities: _f.amenities, config: _f.config };
  // Edition-scoped: the record and the acts it marks come from the same module.
  if (_f.timeEvidence) {
    _DATA_SETS[_id].timeEvidence = _f.timeEvidence;
    _DATA_SETS[_id].artists = _pinUnresolvedTimes(_f.artists, _f.timeEvidence, true);
  }
}
// Confirmed schedule updates, BEFORE anything reads a lineup (see scheduleReview).
_applyScheduleOverlays(_DATA_SETS);
// Stages are shown by their FULL name everywhere (lane ruling 2026-09-26: a
// code like KIN or QNT means nothing to a first-time user). Every display
// site reads `stage.short`, so it is normalised once, here, for every
// festival: `short` becomes the name, and the old code survives as `code`
// for the machine uses (the ?stage= deep link). A new call site that reads
// `.short` gets the full name for free.
for (const _ds of Object.values(_DATA_SETS)) {
  for (const _s of _ds.stages || []) {
    if (_s && _s.code === undefined) { _s.code = _s.short; _s.short = _s.name || _s.short; }
  }
}
const _activeId = getActiveFestivalId();
const _active = _DATA_SETS[_activeId] || _DATA_SETS["edc-lv-2026"];

Object.assign(window, {
  FESTIVAL: _active.config, FESTIVAL_CONFIG: _active.config,
  STAGES: _active.stages, AMENITIES: _active.amenities, AVATAR_START: avatarStartFor(_active), avatarStartFor, FRIENDS, ARTISTS: _active.artists,
  NOW, ALERTS, ESSENTIALS, fmt12,
  FESTIVALS_REGISTRY, getActiveFestivalId, festivalCanBeActive, setActiveFestivalAndReload, isScheduleTBA,
  _resolveDefaultFestivalId,
  SET_TIMES_UNCONFIRMED, setTimeStatus, setTimesUnconfirmed, setTimeLabel, setTimingMin, compareSetsByTime,
  resolvedStageAnchors, resolvedStageAnchor, dayDateFor, _weekendShiftMs,
  _DATA_SETS, WALK_TABLE_FESTIVAL_ID,
});
// DAYS must follow the ACTIVE festival (Forest runs 4 days Thu–Sun; EDC/ACL
// run 3 Fri–Sun). The top-level const was derived from the EDC config at eval
// time and showed EDC dates on ACL, so it is re-derived from the active one.
//
// It is derived AFTER the Object.assign above, not inside it, and that
// ordering is load-bearing: _daysFor asks _weekendShiftMs which weekend the
// user is on, and the saved-acts half of that answer looks the saved IDs up in
// window.ARTISTS. Every value inside an object literal is evaluated BEFORE the
// assign lands, so computing DAYS there searched the PREVIOUS festival's
// lineup, matched none of the saved ACL ids, and permanently exported Weekend
// 1 labels while every later resolver call correctly answered Weekend 2.
//
// And it stays LIVE, the way NOW is (round 5). Deriving it once froze the
// labels at activation: pre-event the weekend comes from the saved-acts
// majority, so saving a few Weekend 2 acts flipped every resolver to W2 while
// DAYS kept printing Oct 2/3/4. The proxy re-derives on read, memoised on the
// shift, so an access costs one cheap storage read and hands back the SAME
// array until the weekend actually changes. No call site changes.
let _daysMemo = null;                                  // { fid, shift, days }
function _liveDays() {
  const cfg = window.FESTIVAL_CONFIG || _active.config;
  const shift = _weekendShiftMs(cfg);
  if (!_daysMemo || _daysMemo.fid !== cfg.id || _daysMemo.shift !== shift)
    _daysMemo = { fid: cfg.id, shift, days: _daysFor(cfg) };
  return _daysMemo.days;
}
window.DAYS = new Proxy([], {
  get: (_, k) => { const d = _liveDays(), v = d[k]; return typeof v === "function" ? v.bind(d) : v; },
  has: (_, k) => k in _liveDays(),
  ownKeys: () => Reflect.ownKeys(_liveDays()),
  getOwnPropertyDescriptor: (_, k) => Reflect.getOwnPropertyDescriptor(_liveDays(), k),
});
