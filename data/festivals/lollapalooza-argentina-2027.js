// ═══════════════════════════════════════════════════════════════════════
// LOLLAPALOOZA ARGENTINA 2027 — Hipódromo de San Isidro
// Fri Mar 12 – Sun Mar 14, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA) on Jake's word, 2026-12-24:
// add each announced 2027 lineup "and show it in the app". Was gated: Was a gated preview in data.jsx
// (added 2026-11-15). Names and days are official; stages, set times, hours
// and a 2027 map are NOT published and none are invented below. Switching it
// on in the app is a flip: its own PR, on Jake's word (AGENTS.md
// "Festival flips").
//
// ── SOURCE ──
// lollapaloozaar.com/lineup, read 2026-12-24 in a browser: the page's only
// lineup is a poster image, "12, 13 y 14 de Marzo 2027 · Hipódromo de San
// Isidro", with three day blocks (Viernes 12, Sábado 13, Domingo 14). Each
// name below was transcribed from close-ups of that poster.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing. Where the artist registry already
//     knows the act, the row uses the registry's spelling; otherwise exactly
//     as printed (the poster prints all caps). "TINI" is the Argentine
//     singer, not the techno DJ the registry knows as tINI: a billing ruling
//     gives her her own key (tini-stoessel). id: "lar27-" + key.
//   - tier: 3 (headliner in the app) for each day's top line (the poster's
//     big type), else 2.
// Counts: Fri 25, Sat 25, Sun 25 = 75.
//
// ── DATES ── America/Argentina/Buenos_Aires is UTC-3 all year. Day
// boundaries are 00:00 local; endMs is the morning after the last day 06:00
// local, a bound, NOT published hours.
// GPS: the scan calendar's Hipódromo de San Isidro row (Wikidata), 0.6 mi.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -3;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #38bdf8, #0b1020)",
    bio: "Playing Lollapalooza Argentina 2027 at the Hipódromo de San Isidro. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("lar27-the-killers", "The Killers", 1, 3),  // printed "THE KILLERS"
    mk("lar27-the-neighbourhood", "The Neighbourhood", 1, 3),  // printed "THE NEIGHBOURHOOD"
    mk("lar27-fontaines-d-c", "Fontaines D.C.", 1, 3),  // printed "FONTAINES D.C."
    mk("lar27-the-prodigy", "The Prodigy", 1, 3),  // printed "THE PRODIGY"
    mk("lar27-dillom", "Dillom", 1, 2),  // printed "DILLOM"
    mk("lar27-malcolm-todd", "Malcolm Todd", 1, 2),  // printed "MALCOLM TODD"
    mk("lar27-raye", "RAYE", 1, 2),
    mk("lar27-adela", "Adéla", 1, 2),  // printed "ADÉLA"
    mk("lar27-marlon-hoffstadt", "Marlon Hoffstadt", 1, 2),  // printed "MARLON HOFFSTADT"
    mk("lar27-boys-noize", "Boys Noize", 1, 2),  // printed "BOYS NOIZE"
    mk("lar27-midnight-generation", "Midnight Generation", 1, 2),  // printed "MIDNIGHT GENERATION"
    mk("lar27-mind-enterprises", "Mind Enterprises", 1, 2),  // printed "MIND ENTERPRISES"
    mk("lar27-ayybo", "Ayybo", 1, 2),  // printed "AYYBO"
    mk("lar27-ela-taubert", "ELA TAUBERT", 1, 2),
    mk("lar27-princesa-alba", "Princesa Alba", 1, 2),  // printed "PRINCESA ALBA"
    mk("lar27-folgar", "FOLGAR", 1, 2),
    mk("lar27-santos-bravos", "SANTOS BRAVOS", 1, 2),
    mk("lar27-kchiporros", "KCHIPORROS", 1, 2),
    mk("lar27-natalia-lacunza", "Natalia Lacunza", 1, 2),  // printed "NATALIA LACUNZA"
    mk("lar27-joaco-burgos", "JOACO BURGOS", 1, 2),
    mk("lar27-mai-lawson", "MAI LAWSON", 1, 2),
    mk("lar27-varese", "VARESE", 1, 2),
    mk("lar27-sol-porro", "SOL PORRO", 1, 2),
    mk("lar27-pato-mallet", "PATO MALLET", 1, 2),
    mk("lar27-las-sombras", "LAS SOMBRAS", 1, 2),
    mk("lar27-travis-scott", "Travis Scott", 2, 3),  // printed "TRAVIS SCOTT"
    mk("lar27-tini-stoessel", "TINI", 2, 3),  // the Argentine singer, not the DJ tINI: see the ruling in overrides.json
    mk("lar27-queens-of-the-stone-age", "Queens of the Stone Age", 2, 3),  // printed "QUEENS OF THE STONE AGE"
    mk("lar27-rawayana", "Rawayana", 2, 3),  // printed "RAWAYANA"
    mk("lar27-geese", "Geese", 2, 2),  // printed "GEESE"
    mk("lar27-slayyyter", "Slayyyter", 2, 2),  // printed "SLAYYYTER"
    mk("lar27-un-poco-de-ruido", "UN POCO DE RUIDO", 2, 2),
    mk("lar27-four-tet", "Four Tet", 2, 2),  // printed "FOUR TET"
    mk("lar27-angine-de-poitrine", "Angine De Poitrine", 2, 2),  // printed "ANGINE DE POITRINE"
    mk("lar27-carlita", "Carlita", 2, 2),  // printed "CARLITA"
    mk("lar27-sammy-virji", "Sammy Virji", 2, 2),  // printed "SAMMY VIRJI"
    mk("lar27-julia-wolf", "Julia Wolf", 2, 2),  // printed "JULIA WOLF"
    mk("lar27-die-spitz", "Die Spitz", 2, 2),  // printed "DIE SPITZ"
    mk("lar27-mateo-dufour-live", "MATEO DUFOUR LIVE", 2, 2),
    mk("lar27-yorghaki", "YORGHAKI", 2, 2),
    mk("lar27-juana-rozas", "Juana Rozas", 2, 2),  // printed "JUANA ROZAS"
    mk("lar27-francisca-valenzuela", "Francisca Valenzuela", 2, 2),  // printed "FRANCISCA VALENZUELA"
    mk("lar27-broke-carrey", "BROKE CARREY", 2, 2),
    mk("lar27-tiga", "Tiga", 2, 2),  // printed "TIGA"
    mk("lar27-lolu-menayed", "LOLU MENAYED", 2, 2),
    mk("lar27-sofia-mora", "SOFIA MORA", 2, 2),
    mk("lar27-ara", "ARA", 2, 2),
    mk("lar27-palo", "PALO", 2, 2),
    mk("lar27-fabrizio", "FABRIZIO", 2, 2),
    mk("lar27-hellolola", "HELLOLOLA", 2, 2),
    mk("lar27-charli-xcx", "Charli XCX", 3, 3),  // printed "CHARLI XCX"
    mk("lar27-david-guetta", "David Guetta", 3, 3),  // printed "DAVID GUETTA"
    mk("lar27-sombr", "Sombr", 3, 3),  // printed "SOMBR"
    mk("lar27-dominic-fike", "Dominic Fike", 3, 2),  // printed "DOMINIC FIKE"
    mk("lar27-cage-the-elephant", "Cage The Elephant", 3, 2),  // printed "CAGE THE ELEPHANT"
    mk("lar27-lola-young", "Lola Young", 3, 2),  // printed "LOLA YOUNG"
    mk("lar27-tomora", "TOMORA", 3, 2),
    mk("lar27-k4os", "K4OS", 3, 2),
    mk("lar27-leon-bridges", "Leon Bridges", 3, 2),  // printed "LEON BRIDGES"
    mk("lar27-usted-senalemelo", "Usted Señalemelo", 3, 2),  // printed "USTED SEÑALEMELO"
    mk("lar27-snow-strippers", "Snow Strippers", 3, 2),  // printed "SNOW STRIPPERS"
    mk("lar27-ninajirachi", "Ninajirachi", 3, 2),  // printed "NINAJIRACHI"
    mk("lar27-the-avalanches", "The Avalanches", 3, 2),  // printed "THE AVALANCHES"
    mk("lar27-rivo", "Rivo", 3, 2),  // printed "RIVO"
    mk("lar27-boy-harsher", "Boy Harsher", 3, 2),  // printed "BOY HARSHER"
    mk("lar27-amaia", "Amaia", 3, 2),  // printed "AMAIA"
    mk("lar27-juan-hansen-live", "JUAN HANSEN LIVE", 3, 2),
    mk("lar27-violet-grohl", "Violet Grohl", 3, 2),  // printed "VIOLET GROHL"
    mk("lar27-enzocerobulto", "ENZOCEROBULTO", 3, 2),
    mk("lar27-daniela-spalla", "DANIELA SPALLA", 3, 2),
    mk("lar27-ze-pequena", "ZÉ PEQUEÑA", 3, 2),
    mk("lar27-dandara", "DANDÁRA", 3, 2),
    mk("lar27-hana-fox", "HANA FOX", 3, 2),
    mk("lar27-molle", "MOLLE", 3, 2),
    mk("lar27-la-ramona", "LA RAMONA", 3, 2),
  ];
  const day = (d, name, short) => ({ y: 2027, m: 2, d, name, short, midnightUtc: Date.UTC(2027, 2, d, -OFF, 0, 0) });
  const CONFIG = {
    id: "lollapalooza-argentina-2027",
    lineupSource: { url: "https://www.lollapaloozaar.com/lineup", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://www.lollapaloozaar.com/", tickets: "https://www.allaccess.com.ar/event/lollapalooza-2027", observedAt: "2026-11-22" },
    name: "Lollapalooza Argentina 2027",
    shortName: "Lolla Argentina",
    brand: "Lollapalooza",
    tagline: "Three days of Lollapalooza outside Buenos Aires",
    location: "Hipódromo de San Isidro · San Isidro, Argentina",
    locationShort: "Hipódromo de San Isidro",
    dates: "Mar 12–14, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://www.lollapaloozaar.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 2, 12, -OFF, 0, 0),     // Fri Mar 12 00:00 local
    endMs:   Date.UTC(2027, 2, 15, 6 - OFF, 0, 0),  // Mon Mar 15 06:00 local, a bound
    tz: "America/Argentina/Buenos_Aires",
    tzAbbr: "ART",
    utcOffsetHours: OFF,
    dayDates: {
      1: day(12, "Friday", "FRI"),
      2: day(13, "Saturday", "SAT"),
      3: day(14, "Sunday", "SUN"),
    },
    gps: { lat: -34.483058, lng: -58.519072, onSiteRadiusMi: 0.6 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["lollapalooza-argentina-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#38bdf8", emoji: "🎪", region: "Latin America" },
  };
})();
