// ═══════════════════════════════════════════════════════════════════════
// WORLD CLUB DOME 2027 — Deutsche Bank Park, Frankfurt
// Fri Jun 4 – Sun Jun 6, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA, Jake 2026-12-23: "Show all four").
// Was a gated preview in data.jsx; added gated in #798.
// The billings are official; days, stages, set times, hours, a 2027 map,
// sun times and a site GPS point are NOT published here and none are
// invented below. Switching it on in the app is a flip: its own PR, on
// Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// worldclubdome.com/de/lineup, titled "Line-up – World Club Dome 2027" over
// "Frankfurt · 04 — 06.06.2027", read 2026-12-22: 43 artist tiles, no days,
// stages or set times. The festival watch found it on its first live run
// (37 registry names on the page) and the text read agrees.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing; "b2b" stays one
//     act, "&" never splits. id: "wcd27-" + slug.
// Counts: 43 billings, 43 distinct, one TBA bucket (no day split).
//
// ── DATES ── Europe/Berlin is UTC+2 (CEST) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (https://www.worldclubdome.com/, read 2026-11-17).
// NO GPS: the module has no published site point yet; add one with its
// source before a flip. NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #6366f1, #1e293b)",
    bio: "Playing World Club Dome 2027. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("wcd27-klangkuenstler", "Klangkuenstler"),
    mk("wcd27-boris-brejcha", "Boris Brejcha"),
    mk("wcd27-the-bausa", "The Bausa"),
    mk("wcd27-cascada", "Cascada"),
    mk("wcd27-dj-torke-b2b-lokimitdermaske", "DJ Törke b2b Lokimitdermaske"),
    mk("wcd27-kuko", "KUKO"),
    mk("wcd27-anime", "AniMe"),
    mk("wcd27-kobosil", "Kobosil"),
    mk("wcd27-deborah-de-luca", "Deborah De Luca"),
    mk("wcd27-schrotthagen", "Schrotthagen"),
    mk("wcd27-mandy", "MANDY"),
    mk("wcd27-sub-zero-project", "Sub Zero Project"),
    mk("wcd27-w-w", "W&W"),
    mk("wcd27-sickmode", "Sickmode"),
    mk("wcd27-alok", "Alok"),
    mk("wcd27-anna-reusch", "Anna Reusch"),
    mk("wcd27-paracek", "Paraçek"),
    mk("wcd27-harris-ford", "Harris & Ford"),
    mk("wcd27-unicorn-on-k", "Unicorn on K"),
    mk("wcd27-dj-dreckisch", "DJ Dreckisch"),
    mk("wcd27-lost-identity", "Lost Identity"),
    mk("wcd27-winson", "Winson"),
    mk("wcd27-felix-krocher", "Felix Kröcher"),
    mk("wcd27-johannes-schuster", "Johannes Schuster"),
    mk("wcd27-dr-rude", "Dr. Rude"),
    mk("wcd27-krowdexx", "Krowdexx"),
    mk("wcd27-dr-donk-stvw-pres-punk-zaag", "Dr Donk & STVW pres. \"Punk Zaag\""),
    mk("wcd27-nachtigaller-b2b-kotorri", "Nachtigaller b2b Kotorri"),
    mk("wcd27-teletimmy", "Teletimmy"),
    mk("wcd27-le-shuuk", "Le Shuuk"),
    mk("wcd27-saika", "Saika"),
    mk("wcd27-big-tim", "Big Tim"),
    mk("wcd27-prada2000", "PRADA2000"),
    mk("wcd27-the-straikerz", "The Straikerz"),
    mk("wcd27-davyboi", "Davyboi"),
    mk("wcd27-lavinia", "Lavinia"),
    mk("wcd27-lola-cerise", "Lola Cerise"),
    mk("wcd27-caro-van-ee", "Caro van Ee"),
    mk("wcd27-noel-holler", "Noel Holler"),
    mk("wcd27-kheli", "Kheli"),
    mk("wcd27-nell", "Nell"),
    mk("wcd27-yann-hendriksen", "Yann Hendriksen"),
    mk("wcd27-jetset-jourdain", "Jetset Jourdain"),
  ];

  const CONFIG = {
    id: "world-club-dome-2027",
    lineupSource: { url: "https://worldclubdome.com/de/lineup", observedAt: "2026-12-22", official: true },
    officialEvent: { website: "https://www.worldclubdome.com/", tickets: "https://www.worldclubdome.com/en/tickets", observedAt: "2026-11-17" },
    name: "World Club Dome 2027",
    shortName: "World Club Dome",
    brand: "World Club Dome",
    tagline: "Three days of EDM inside Frankfurt's stadium",
    location: "Deutsche Bank Park · Frankfurt, Germany",
    locationShort: "Deutsche Bank Park",
    dates: "Jun 4–6, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://www.worldclubdome.com/", observedAt: "2026-11-17" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 5, 4, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 5, 7, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "Europe/Berlin",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 5, d: 4, name: "Jun 4–6", short: "TBA",
           midnightUtc: Date.UTC(2027, 5, 4, -OFF, 0, 0) },
    },
    venue: {name: "Deutsche Bank Park",address: "Frankfurt, Germany"},
    // The venue's point, NOT a stage or map position: the row in
    // data/historical/scan-calendar/venues.tsv (Deutsche Bank Park (Waldstadion), Frankfurt; Wikipedia infobox).
    // The app reads gps for on-site checks and the map's centre.
    gps: { lat: 50.068056, lng: 8.645806, onSiteRadiusMi: 0.6 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["world-club-dome-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times (flip on Jake's word, 2026-12-23).
    registry: { available: true, scheduleTBA: true, accent: "#6366f1", emoji: "🏟️", region: "Europe" },
  };
})();
