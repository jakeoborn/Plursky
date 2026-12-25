// ═══════════════════════════════════════════════════════════════════════
// TOMORROWLAND BRASIL 2027 — Parque Maeda · Itu, São Paulo, Brazil
// Fri Apr 30 – Sun May 2, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, FIRST DAY. The billing names and their days are official;
// stages, set times, a 2027 map and sun times are NOT published and none are
// invented below. Was a gated preview in data.jsx (added 2026-11-11).
//
// ── SOURCE (observed 2026-12-24) ──
// brasil.tomorrowland.com/en/line-up/, the festival's own page: "Discover
// the artists who will lead another unforgettable chapter of Tomorrowland
// Brasil, from April 30 to May 2, 2027", then one day block, "FRIDAY", with
// the names separated by dots. The page builds this in the browser; it was
// read through a rendered copy. Saturday and Sunday are not announced yet.
// Symphony of Unity: the same page says the orchestra plays "on all three
// festival days", so it is loaded on each day (ids -d1/-d2/-d3).
// Counts: 41 Friday billings, all loaded, plus Symphony of Unity on Saturday
// and Sunday.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing, verbatim. b2b billings stay whole;
//     "Smash The House Take Over: ..." keeps the host label as printed.
//   - day: 1 for the FRIDAY block.
//   - id: "tmb27-" + the registry key of the printed name.
//
// ── DATES ──
// São Paulo (America/Sao_Paulo) is UTC-3 all year (no daylight time since
// 2019). startMs is Fri Apr 30 00:00 local; endMs is Mon May 3 06:00 local,
// a bound for the last night, NOT a published closing time.
// GPS: the park's point, NOT a stage: the scan calendar's Parque Maeda row
// (pt.wikipedia infobox), the venue named in the festival's own text
// ("Parque Maeda in Itu, São Paulo").
// NO WEATHER: api.weather.gov covers the US only, so weatherEndpoint is null.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const BRT = -3;
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #22c55e, #0b1020)",
    bio: "Playing Tomorrowland Brasil 2027 at Parque Maeda. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("tmb27-agents-of-time", "Agents of Time", 1),
    mk("tmb27-alan-walker", "Alan Walker", 1),
    mk("tmb27-alok", "Alok", 1),
    mk("tmb27-axwell", "Axwell", 1),
    mk("tmb27-bella-claxton-b2b-paige-tomlinson", "Bella Claxton b2b Paige Tomlinson", 1),
    mk("tmb27-bibi-seck", "Bibi Seck", 1),
    mk("tmb27-cyril", "Cyril", 1),
    mk("tmb27-dj-gigola-b2b-haai", "DJ Gigola b2b HAAi", 1),
    mk("tmb27-dubdogz", "Dubdogz", 1),
    mk("tmb27-dubvision", "Dubvision", 1),
    mk("tmb27-due", "Due", 1),
    mk("tmb27-dyzen", "Dyzen", 1),
    mk("tmb27-elfigo", "ELFIGO", 1),
    mk("tmb27-etta", "Etta", 1),
    mk("tmb27-fisher", "Fisher", 1),
    mk("tmb27-funk-tribu", "Funk Tribu", 1),
    mk("tmb27-illusionize", "Illusionize", 1),
    mk("tmb27-kolsch", "Kölsch", 1),
    mk("tmb27-korolova", "Korolova", 1),
    mk("tmb27-liu", "Liu", 1),
    mk("tmb27-lost-frequencies", "Lost Frequencies", 1),
    mk("tmb27-m4ri-carrilho", "M4RI Carrilho", 1),
    mk("tmb27-malive", "Malive", 1),
    mk("tmb27-malu", "Malu", 1),
    mk("tmb27-massano-b2b-volkoder", "Massano b2b Volkoder", 1),
    mk("tmb27-mathame", "Mathame", 1),
    mk("tmb27-matisse-and-sadko-present-melodicca", "Matisse & Sadko present Melodicca", 1),
    mk("tmb27-mc-stretch", "MC STRETCH", 1),
    mk("tmb27-mila-journee", "Mila Journée", 1),
    mk("tmb27-morten", "Morten", 1),
    mk("tmb27-nico-moreno", "Nico Moreno", 1),
    mk("tmb27-pacs", "Pacs", 1),
    mk("tmb27-r3hab", "R3hab", 1),
    mk("tmb27-renato-cohen", "Renato Cohen", 1),
    mk("tmb27-shee", "SHEE", 1),
    mk("tmb27-smash-the-house-take-over-bassjackers", "Smash The House Take Over: Bassjackers", 1),
    mk("tmb27-smash-the-house-take-over-dimitri-vegas-b2b-lilly-palmer", "Smash The House Take Over: Dimitri Vegas b2b Lilly Palmer", 1),
    mk("tmb27-stephani-b", "Stephani B", 1),
    mk("tmb27-symphony-of-unity-d1", "Symphony of Unity", 1),
    mk("tmb27-symphony-of-unity-d2", "Symphony of Unity", 2),
    mk("tmb27-symphony-of-unity-d3", "Symphony of Unity", 3),
    mk("tmb27-third-party", "Third Party", 1),
    mk("tmb27-yves-v", "Yves V", 1),
  ];
  const day = (y, m, d, name, short) => ({ y, m, d, name, short, midnightUtc: Date.UTC(y, m, d, -BRT, 0, 0) });
  const CONFIG = {
    id: "tomorrowland-brasil-2027",
    lineupSource: { url: "https://brasil.tomorrowland.com/en/line-up/", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://brasil.tomorrowland.com/", tickets: "https://brasil.tomorrowland.com/en/tickets/", observedAt: "2026-11-11" },
    name: "Tomorrowland Brasil 2027",
    shortName: "Tomorrowland Brasil",
    brand: "Tomorrowland",
    tagline: "Three days of Tomorrowland in São Paulo state",
    location: "Parque Maeda · Itu, Brazil",
    locationShort: "Parque Maeda",
    dates: "Apr 30 – May 2, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://brasil.tomorrowland.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 3, 30, -BRT, 0, 0),    // Fri Apr 30 00:00 local
    endMs: Date.UTC(2027, 4, 3, 6 - BRT, 0, 0),    // Mon May 3 06:00 local, a bound
    tz: "America/Sao_Paulo",
    tzAbbr: "BRT",
    utcOffsetHours: BRT,
    dayDates: {
      1: day(2027, 3, 30, "Friday", "FRI"),
      2: day(2027, 4, 1, "Saturday", "SAT"),
      3: day(2027, 4, 2, "Sunday", "SUN"),
    },
    gps: { lat: -23.340319, lng: -47.345958, onSiteRadiusMi: 1 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["tomorrowland-brasil-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: false, accent: "#22c55e", emoji: "🦜", region: "Latin America" },
  };
})();
