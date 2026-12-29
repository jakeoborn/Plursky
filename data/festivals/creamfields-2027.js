// ═══════════════════════════════════════════════════════════════════════
// CREAMFIELDS 2027 — Daresbury, Cheshire, UK
// Thu Aug 26 – Sun Aug 29, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA; Jake 2026-12-26 said yes to
// showing the 2027 festivals in the app, lineup only).
// The billings are official; stages, set times, hours, a 2027 map and sun
// times are NOT published here and none are invented below.
//
// ── SOURCE ──
// The organizer's artists page, read 2026-12-23, linked from its lineup page as
// "View announced so far" under "Thu 26 - Sun 29 August 2027". It prints a day
// beside some acts and none beside the rest; those rows have day: null. The
// page also lists "Teletech", an event brand hosting a takeover there, whose
// acts the page lists one by one, so it is not loaded as an act.
// More acts will follow; the festival watch reports each as "lineup-added".
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing. How a billing
//     counts on artist pages is ruled in data/artists/overrides.json.
//     id: "cream27-" + slug.
// Counts: 84 billings, 84 distinct; 41 with a printed day, 43 without.
// RE-READ 2026-12-29: 16 acts added since, none gone, no day changed.
//
// ── DATES ── Europe/London is UTC+1 (BST) on these dates. startMs is
// the first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (read 2026-11-11) and as the page above prints them.
// VENUE: creamfields.com, read 2026-12-27, prints Daresbury.
// GPS is that venue's row in data/historical/scan-calendar/venues.tsv.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 1;
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #a855f7, #1e293b)",
    bio: `Playing Creamfields 2027. ${day ? "Stage and set time are" : "Day, stage and set time are"} not published yet.`,
    provisional: true,
  });
  const ARTISTS = [
    mk("cream27-yousuke-yukimatsu", "¥ØU$UK€ ¥UK1MAT$U", null),
    mk("cream27-aiden", "Aiden", null),
    mk("cream27-alarico", "Alarico", null),
    mk("cream27-alesso", "Alesso", 3),
    mk("cream27-alex-farell", "ALEX FARELL", null),
    mk("cream27-ank", "ANK", null),
    mk("cream27-armand-van-helden", "Armand van Helden", 2),
    mk("cream27-azyr", "Azyr", null),
    mk("cream27-beave", "Beave", 3),
    mk("cream27-bella-claxton", "BELLA CLAXTON", null),
    mk("cream27-bicep", "Bicep", 4),
    mk("cream27-blk-as-dj-2qwik2gruv", "BLK. as DJ 2QWIK2GRUV", null),
    mk("cream27-boss-priester", "Boss Priester", 4),
    mk("cream27-brutalismus3000", "BRUTALISMUS3000", null),
    mk("cream27-carl-cox", "Carl Cox", 2),
    mk("cream27-charlotte-de-witte", "Charlotte de Witte", 3),
    mk("cream27-clouds", "Clouds", null),
    mk("cream27-cult-member", "Cult Member", null),
    mk("cream27-dart", "Dart", null),
    mk("cream27-david-guetta", "David Guetta", 4),
    mk("cream27-dennis-quin", "Dennis Quin", 4),
    mk("cream27-dimitri-vegas", "Dimitri Vegas", 3),
    mk("cream27-duke-dumont", "Duke Dumont", 4),
    mk("cream27-east-end-dubs", "East End Dubs", 3),
    mk("cream27-evian-christ", "Evian Christ", null),
    mk("cream27-ewan-mcvicar", "Ewan McVicar", 3),
    mk("cream27-faster-horses", "Faster Horses", null),
    mk("cream27-fatima-hajji", "Fatima Hajji", null),
    mk("cream27-fleur-shore", "Fleur Shore", 3),
    mk("cream27-franky-rizardo", "Franky Rizardo", 4),
    mk("cream27-funk-tribu", "FUNK TRIBU", null),
    mk("cream27-hannah-laing", "Hannah Laing", 3),
    mk("cream27-hidde-van-wee", "Hidde van Wee", 4),
    mk("cream27-holy-priest", "Holy Priest", null),
    mk("cream27-jamie-fielding", "Jamie Fielding", 4),
    mk("cream27-jamie-jones", "Jamie Jones", 3),
    mk("cream27-job-de-jong", "Job De Jong", 4),
    mk("cream27-joseph-capriati", "Joseph Capriati", 2),
    mk("cream27-josh-baker", "Josh Baker", 2),
    mk("cream27-jowi", "Jowi", null),
    mk("cream27-jwave", "jWave", null),
    mk("cream27-kander", "Kander", null),
    mk("cream27-kepler", "Kepler", 4),
    mk("cream27-kettama", "Kettama", 2),
    mk("cream27-kirsty", "Kirsty", null),
    mk("cream27-kitty-hall", "Kitty Hall", 3),
    mk("cream27-klofama", "Klofama", null),
    mk("cream27-kolter", "Kolter", 3),
    mk("cream27-kruelty", "Kruelty", null),
    mk("cream27-kuko", "KUKO", null),
    mk("cream27-kygo", "Kygo", 3),
    mk("cream27-kyle-starkey", "Kyle Starkey", null),
    mk("cream27-lil-texas", "LIL TEXAS", null),
    mk("cream27-local-dub", "Local Dub", 3),
    mk("cream27-locklead", "Locklead", 3),
    mk("cream27-m-high", "M-HIGH", 4),
    mk("cream27-marco-carola", "Marco Carola", 3),
    mk("cream27-marsolo", "Marsolo", 3),
    mk("cream27-martin-garrix", "Martin Garrix", 3),
    mk("cream27-michael-bibi", "Michael Bibi", 4),
    mk("cream27-mxgn", "MXGN", null),
    mk("cream27-natte-visstick", "Natte Visstick", null),
    mk("cream27-onlynumbers", "Onlynumbers", null),
    mk("cream27-pegassi", "Pegassi", null),
    mk("cream27-prospa", "Prospa", 2),
    mk("cream27-restricted", "Restricted", null),
    mk("cream27-ruze", "Ruze", 3),
    mk("cream27-sammy-virji", "Sammy Virji", 4),
    mk("cream27-samuel-moriero", "Samuel Moriero", null),
    mk("cream27-sara-landry", "SARA LANDRY", null),
    mk("cream27-sebastian-ingrosso", "Sebastian Ingrosso", 3),
    mk("cream27-slvl", "SLVL", null),
    mk("cream27-tdj", "TDJ", null),
    mk("cream27-teedee", "TeeDee", 3),
    mk("cream27-the-prodigy", "The Prodigy", 3),
    mk("cream27-twofaced", "Twofaced", null),
    mk("cream27-ueberrest", "UEBERREST", null),
    mk("cream27-ush", "USH", null),
    mk("cream27-vieze-asbak", "VIEZE ASBAK", null),
    mk("cream27-vivace", "VIVACE", null),
    mk("cream27-winson", "Winson", null),
    mk("cream27-worship", "Worship", 3),
    mk("cream27-x-club", "X CLUB", null),
    mk("cream27-yoshiko", "Yoshiko", null),
  ];

  const CONFIG = {
    id: "creamfields-2027",
    lineupSource: { url: "https://creamfields.com/artists/", observedAt: "2026-12-29", official: true },
    officialEvent: { website: "https://www.creamfields.com/", tickets: "https://creamfields.com/tickets/", observedAt: "2026-11-11" },
    name: "Creamfields 2027",
    shortName: "Creamfields",
    brand: "Creamfields",
    tagline: "Bank holiday weekend in the Cheshire fields",
    location: "Daresbury · Cheshire, UK",
    locationShort: "Daresbury",
    dates: "Aug 26–29, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://www.creamfields.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 7, 26, -OFF, 0, 0),
    endMs:   Date.UTC(2027, 7, 30, 6 - OFF, 0, 0),
    tz: "Europe/London",
    tzAbbr: "BST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 7, d: 26, name: "Thursday", short: "THU", midnightUtc: Date.UTC(2027, 7, 26, -OFF, 0, 0) },
      2: { y: 2027, m: 7, d: 27, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 7, 27, -OFF, 0, 0) },
      3: { y: 2027, m: 7, d: 28, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 7, 28, -OFF, 0, 0) },
      4: { y: 2027, m: 7, d: 29, name: "Sunday", short: "SUN", midnightUtc: Date.UTC(2027, 7, 29, -OFF, 0, 0) },
    },
    // The venue's point, NOT a stage or map position. The app reads it for
    // on-site checks and the map's centre.
    gps: { lat: 53.3402, lng: -2.6332, onSiteRadiusMi: 1.5 },
    venue: { name: "Daresbury", address: "Daresbury, Cheshire, UK" },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["creamfields-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#a855f7", emoji: "🍦", region: "Europe" },
  };
})();
