// ═══════════════════════════════════════════════════════════════════════
// UNTOLD 2027 — Cluj-Napoca, Romania
// Thu Aug 5 – Sun Aug 8, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA, Jake 2026-12-23: "Show all four").
// Was a gated preview in data.jsx; added gated in #798.
// The billings and their stages are official; days, set times, hours, a 2027
// map, sun times and a site GPS point are NOT published here and none are
// invented below. Switching it on in the app is a flip: its own PR, on
// Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// untold.com/artists, read 2026-12-22. The page lists 19 rows, each with
// "TO BE ANNOUNCED" for day and time; one name (ȘATRA B.E.N.Z.) is printed
// twice, the second time over the date 05.08.2027, so 18 billings.
// RE-READ 2026-12-27, card by card in the page's own markup: the same 18, and
// each artist's card holds one stage: Main 9, Galaxy 3, Alchemy 6. The Dec 22
// read used flat text, where a stage word could not be tied to a name. The
// second ȘATRA B.E.N.Z. card (05.08.2027) says "To be announced" for its stage,
// so that date is not loaded as a day. The festival watch found the page on its
// first live run (registry names on the page: 21) and the text read agrees.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing; "b2b" stays one
//     act, "&" never splits. id: "untold27-" + slug.
// Counts: 18 billings, 18 distinct, all with a stage, one TBA bucket (no day split).
//
// ── DATES ── Europe/Bucharest is UTC+3 (EEST) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (https://untold.com/, read 2026-11-11).
// NO GPS: the module has no published site point yet; add one with its
// source before a flip. NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  // Names as untold.com/artists prints them on each card. No positions are
  // published, so stages carry none.
  const STAGES = [
    { id: "main", name: "Main", short: "MAIN", color: "#c084fc", size: 1 },
    { id: "galaxy", name: "Galaxy", short: "GALAXY", color: "#60A5FA", size: 1 },
    { id: "alchemy", name: "Alchemy", short: "ALCHEMY", color: "#FBBF24", size: 1 },
  ];
  const AMENITIES = [];
  const OFF = 3;
  const mk = (id, name, stage) => ({
    id, name, genre: "—", country: "—",
    stage, day: 1, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #c084fc, #1e293b)",
    bio: `Playing Untold 2027 on the ${(STAGES.find((s) => s.id === stage) || STAGES[0]).name} stage. Day and set time are not published yet.`,
    provisional: true,
  });
  const ARTISTS = [
    mk("untold27-alan-walker", "Alan Walker", "main"),
    mk("untold27-alexandra-capitanescu", "Alexandra Capitanescu", "main"),
    mk("untold27-dj-snake", "DJ Snake", "main"),
    mk("untold27-guess-who", "Guess Who", "main"),
    mk("untold27-mahmut-orhan", "Mahmut Orhan", "main"),
    mk("untold27-padre-guilherme", "Padre Guilherme", "main"),
    mk("untold27-pitbull", "Pitbull", "main"),
    mk("untold27-theo-rose", "Theo Rose", "main"),
    mk("untold27-timmy-trumpet", "Timmy Trumpet", "main"),
    mk("untold27-boris-brejcha", "Boris Brejcha", "galaxy"),
    mk("untold27-holy-priest", "Holy Priest", "galaxy"),
    mk("untold27-yousuke-yuk1matsu", "¥ØU$UK€ ¥UK1MAT$U", "galaxy"),
    mk("untold27-grasu-xxl", "GRASU XXL", "alchemy"),
    mk("untold27-idk", "IDK", "alchemy"),
    mk("untold27-marko-glass-x-bvcovia", "MARKO GLASS X BVCOVIA", "alchemy"),
    mk("untold27-puya", "Puya", "alchemy"),
    mk("untold27-rava", "RAVA", "alchemy"),
    mk("untold27-satra-b-e-n-z", "ȘATRA B.E.N.Z.", "alchemy"),
  ];

  const CONFIG = {
    id: "untold-2027",
    lineupSource: { url: "https://untold.com/artists", observedAt: "2026-12-27", official: true },
    officialEvent: { website: "https://untold.com/", tickets: "https://tickets.untold.com/", observedAt: "2026-11-11" },
    name: "Untold 2027",
    shortName: "Untold",
    brand: "Untold",
    tagline: "Four nights in the heart of Transylvania",
    location: "Cluj-Napoca, Romania",
    locationShort: "Cluj-Napoca",
    dates: "Aug 5–8, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://untold.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 7, 5, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 7, 9, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "Europe/Bucharest",
    tzAbbr: "EEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 7, d: 5, name: "Aug 5–8", short: "TBA",
           midnightUtc: Date.UTC(2027, 7, 5, -OFF, 0, 0) },
    },
    venue: {name: "Cluj-Napoca",address: "Cluj-Napoca, Romania"},
    // The venue's point, NOT a stage or map position: the row in
    // data/historical/scan-calendar/venues.tsv (Cluj Arena, Central Park Cluj-Napoca; Wikipedia Cluj Arena infobox).
    // The app reads gps for on-site checks and the map's centre.
    gps: { lat: 46.768333, lng: 23.572222, onSiteRadiusMi: 0.6 },
    weatherEndpoint: null,
    mainStageId: null,
    stageScope: "named so far",   // the artists page names only the stages its first acts play
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["untold-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times (flip on Jake's word, 2026-12-23).
    registry: { available: true, scheduleTBA: true, accent: "#c084fc", emoji: "🏰", region: "Europe" },
  };
})();
