// ═══════════════════════════════════════════════════════════════════════
// SÓNAR BARCELONA 2027 — Barcelona, Spain
// Thu Jun 17 – Sat Jun 19, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA; Jake 2026-12-26 said yes to
// showing the 2027 festivals in the app, lineup only).
// The billings are official; stages, set times, hours, a 2027 map and sun
// times are NOT published here and none are invented below.
//
// ── SOURCE ──
// The organizer's line-up page, read 2026-12-23: "17.18.19 June 2027", "Lineup
// 2027", "Discover the first names of Sónar 2027". It says every act plays
// Sónar by Night except Cornelius, who plays Sónar by Day, but gives no dates
// per act, so every row has day: null.
// More acts will follow; the festival watch reports each as "lineup-added".
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing. How a billing
//     counts on artist pages is ruled in data/artists/overrides.json.
//     id: "sonar27-" + slug.
// Counts: 29 billings, 29 distinct; 0 with a printed day, 29 without.
//
// ── DATES ── Europe/Madrid is UTC+2 (CEST) on these dates. startMs is
// the first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (read 2026-11-12) and as the page above prints them.
// VENUE: sonar.es/en/tickets, read 2026-12-27: "three days and two nights ... at Fira Gran Via".
// GPS is that venue's row in data/historical/scan-calendar/venues.tsv.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #facc15, #1e293b)",
    bio: "Playing Sónar Barcelona 2027. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("sonar27-adriana-lopez-presents-suut", "Adriana Lopez presents Suut", null),
    mk("sonar27-aurora-halal-live", "Aurora Halal live", null),
    mk("sonar27-bonobo", "Bonobo", null),
    mk("sonar27-busy-p-b2b-girl-ultra", "Busy P b2b Girl Ultra", null),
    mk("sonar27-carl-cox", "Carl Cox", null),
    mk("sonar27-collabs3000-chris-liebing-and-speedy-j", "Collabs3000 (Chris Liebing & Speedy J)", null),
    mk("sonar27-cornelius", "Cornelius", null),
    mk("sonar27-disobey-sound-system", "Disobey Sound System", null),
    mk("sonar27-donato-dozzy-and-batu", "Donato Dozzy & Batu", null),
    mk("sonar27-drizzyclare", "Drizzyclare", null),
    mk("sonar27-ehua-and-flore", "Ehua & Flore", null),
    mk("sonar27-frost-children", "Frost Children", null),
    mk("sonar27-funk-assault", "Funk Assault", null),
    mk("sonar27-goldie-live", "Goldie live", null),
    mk("sonar27-honey-dijon-presents-sinister", "Honey Dijon presents Sinister", null),
    mk("sonar27-jessie-ware", "Jessie Ware", null),
    mk("sonar27-job-jobse", "Job Jobse", null),
    mk("sonar27-kaitlyn-aurelia-smith", "Kaitlyn Aurelia Smith", null),
    mk("sonar27-ki-ki", "KI/KI", null),
    mk("sonar27-kristina", "Kristina", null),
    mk("sonar27-opal-sunn", "Opal Sunn", null),
    mk("sonar27-oscar-mulero", "Oscar Mulero", null),
    mk("sonar27-peggy-gou", "Peggy Gou", null),
    mk("sonar27-romy-dj-set", "Romy DJ set", null),
    mk("sonar27-salome", "SALOME", null),
    mk("sonar27-tk-mami", "TK MAMI", null),
    mk("sonar27-tokischa", "Tokischa", null),
    mk("sonar27-yu-su", "Yu Su", null),
    mk("sonar27-yung-lean", "Yung Lean", null),
  ];

  const CONFIG = {
    id: "sonar-2027",
    lineupSource: { url: "https://sonar.es/en/programme/line-up", observedAt: "2026-12-23", official: true },
    officialEvent: { website: "https://sonar.es/en", tickets: "https://sonar.es/en/tickets", observedAt: "2026-11-12" },
    name: "Sónar Barcelona 2027",
    shortName: "Sónar",
    brand: "Sónar",
    tagline: "Music, creativity and technology in Barcelona",
    location: "Barcelona, Spain",
    locationShort: "Barcelona",
    dates: "Jun 17–19, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://sonar.es/en", observedAt: "2026-11-12" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 5, 17, -OFF, 0, 0),
    endMs:   Date.UTC(2027, 5, 20, 6 - OFF, 0, 0),
    tz: "Europe/Madrid",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 5, d: 17, name: "Thursday", short: "THU", midnightUtc: Date.UTC(2027, 5, 17, -OFF, 0, 0) },
      2: { y: 2027, m: 5, d: 18, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 5, 18, -OFF, 0, 0) },
      3: { y: 2027, m: 5, d: 19, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 5, 19, -OFF, 0, 0) },
    },
    // The venue's point, NOT a stage or map position. The app reads it for
    // on-site checks and the map's centre.
    gps: { lat: 41.352222, lng: 2.130833, onSiteRadiusMi: 0.7 },
    venue: { name: "Fira Gran Via", address: "Fira Gran Via, Barcelona, Spain" },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["sonar-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#facc15", emoji: "🔊", region: "Europe" },
  };
})();
