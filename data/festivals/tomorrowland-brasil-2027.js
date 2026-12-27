// ═══════════════════════════════════════════════════════════════════════
// TOMORROWLAND BRASIL 2027 — Parque Maeda · Itu, São Paulo, Brazil
// Fri Apr 30 – Sun May 2, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY. The billing names and their days are official;
// stages, set times, a 2027 map and sun times are NOT published and none are
// invented below. Was a gated preview in data.jsx (added 2026-11-11).
//
// ── SOURCE (observed 2026-12-27) ──
// brasil.tomorrowland.com/en/line-up/, the festival's own page. The page opens
// on "FRI 30 APR" and keeps the other nights behind the "SAT 1 MAY" and
// "SUN 2 MAY" buttons, which the 2026-12-24 read never pressed, so this file
// said they were not announced. They are. It is built in the browser: open each
// day button in a real one, then the "ARTISTS" button for the A to Z check.
// Counts: Friday 41, Saturday 36, Sunday 41, all loaded. The A to Z names no one the
// day lists lack.
// An act billed on more than one day has a row per day (ids -d2/-d3).
// Sunday prints "Ekanta & Swarup + Special Surprise Act"; the unnamed guest is
// not an act, so the row is Ekanta & Swarup.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing, verbatim. b2b billings stay whole;
//     "Smash The House Take Over: ..." keeps the host label as printed.
//   - day: 1, 2 or 3 for the FRIDAY, SATURDAY and SUNDAY lists.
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
    // Saturday, 36 billings (Symphony of Unity is above).
    mk("tmb27-amber-broos", "Amber Broos", 2),
    mk("tmb27-antdot", "Antdot", 2),
    mk("tmb27-bhaskar", "Bhaskar", 2),
    mk("tmb27-brina-knauss", "Brina Knauss", 2),
    mk("tmb27-bruna-strait", "Bruna Strait", 2),
    mk("tmb27-cat-dealers", "Cat Dealers", 2),
    mk("tmb27-chelina-manuhutu", "Chelina Manuhutu", 2),
    mk("tmb27-deer-jade", "Deer Jade", 2),
    mk("tmb27-dimitri-vegas", "Dimitri Vegas", 2),
    mk("tmb27-dino-lenny", "Dino Lenny", 2),
    mk("tmb27-eli-iwasa", "Eli Iwasa", 2),
    mk("tmb27-enrico-sangiuliano", "Enrico Sangiuliano", 2),
    mk("tmb27-jackson", "Jackson", 2),
    mk("tmb27-k-motionz", "K Motionz", 2),
    mk("tmb27-kevin-de-vries", "Kevin de Vries", 2),
    mk("tmb27-krewella", "Krewella", 2),
    mk("tmb27-kris-kross-amsterdam", "Kris Kross Amsterdam", 2),
    mk("tmb27-lilly-palmer", "Lilly Palmer", 2),
    mk("tmb27-marian", "Marian", 2),
    mk("tmb27-mc-stretch-d2", "MC STRETCH", 2),
    mk("tmb27-meduza", "Meduza", 2),
    mk("tmb27-merow", "Merow", 2),
    mk("tmb27-miss-monique", "Miss Monique", 2),
    mk("tmb27-nervo", "Nervo", 2),
    mk("tmb27-nghtmre", "NGHTMRE", 2),
    mk("tmb27-novah", "Novah", 2),
    mk("tmb27-oscar-and-the-wolf", "Oscar and the Wolf", 2),
    mk("tmb27-pendulum-dj-set", "Pendulum (DJ-set)", 2),
    mk("tmb27-ray-volpe", "Ray Volpe", 2),
    mk("tmb27-scorsi", "Scorsi", 2),
    mk("tmb27-silvio-soul", "Silvio Soul", 2),
    mk("tmb27-steve-aoki", "Steve Aoki", 2),
    mk("tmb27-unfazed", "Unfazed", 2),
    mk("tmb27-vegas", "Vegas", 2),
    mk("tmb27-viot", "Viot", 2),
    // Sunday, 41 billings (Symphony of Unity is above).
    mk("tmb27-999999999", "999999999", 3),
    mk("tmb27-adalamoon", "Adalamoon", 3),
    mk("tmb27-aline-rocha-b2b-ratier", "Aline Rocha b2b Ratier", 3),
    mk("tmb27-alok-d3", "Alok", 3),
    mk("tmb27-andromedik", "Andromedik", 3),
    mk("tmb27-ashibah", "Ashibah", 3),
    mk("tmb27-astrix", "Astrix", 3),
    mk("tmb27-bauhouse-b2b-simo-not-simon", "Bauhouse b2b simo not simon", 3),
    mk("tmb27-bebe-rexha", "Bebe Rexha", 3),
    mk("tmb27-blazy", "Blazy", 3),
    mk("tmb27-camila-jun", "Camila Jun", 3),
    mk("tmb27-carola-b2b-lp-giobbi", "Carola b2b LP Giobbi", 3),
    mk("tmb27-d-nox", "D-Nox", 3),
    mk("tmb27-delcu", "Delcu", 3),
    mk("tmb27-ekanta-and-swarup", "Ekanta & Swarup", 3),
    mk("tmb27-emilija", "Emilija", 3),
    mk("tmb27-fernanda-pistelli", "Fernanda Pistelli", 3),
    mk("tmb27-ferry-corsten-b2b-marsh", "Ferry Corsten b2b Marsh", 3),
    mk("tmb27-fezzo", "Fezzo", 3),
    mk("tmb27-gareth-emery", "Gareth Emery", 3),
    mk("tmb27-halo", "HALŌ", 3),
    mk("tmb27-illenium", "Illenium", 3),
    mk("tmb27-jord", "Jørd", 3),
    mk("tmb27-mad-maxx-b2b-stryker", "Mad Maxx b2b Stryker", 3),
    mk("tmb27-maddix", "Maddix", 3),
    mk("tmb27-mandy", "MANDY", 3),
    mk("tmb27-marie-vaunt-b2b-space-92", "Marie Vaunt b2b Space 92", 3),
    mk("tmb27-maz", "Maz", 3),
    mk("tmb27-mc-stretch-d3", "MC STRETCH", 3),
    mk("tmb27-me-n-u", "me n ü", 3),
    mk("tmb27-omiki", "Omiki", 3),
    mk("tmb27-phaxe", "Phaxe", 3),
    mk("tmb27-riascode", "Riascode", 3),
    mk("tmb27-sara-landry", "Sara Landry", 3),
    mk("tmb27-sub-zero-project", "Sub Zero Project", 3),
    mk("tmb27-the-chainsmokers", "The Chainsmokers", 3),
    mk("tmb27-timmy-trumpet", "Timmy Trumpet", 3),
    mk("tmb27-vermont", "Vermont", 3),
    mk("tmb27-volkoder", "Volkoder", 3),
    mk("tmb27-zac", "Zac", 3),
  ];
  const day = (y, m, d, name, short) => ({ y, m, d, name, short, midnightUtc: Date.UTC(y, m, d, -BRT, 0, 0) });
  const CONFIG = {
    id: "tomorrowland-brasil-2027",
    lineupSource: { url: "https://brasil.tomorrowland.com/en/line-up/", observedAt: "2026-12-27", official: true },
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
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#22c55e", emoji: "🦜", region: "Latin America" },
  };
})();
