// ═══════════════════════════════════════════════════════════════════════
// PRIMAVERA SOUND BARCELONA 2027 — Parc del Fòrum · Barcelona, Spain
// Thu Jun 3 – Sat Jun 5, 2027 (the main days)
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY. The billing names and their days are official; stages, set
// times, a 2027 map and sun times are NOT published and none are invented
// below. Was a gated preview in data.jsx (added 2026-11-11).
//
// ── SOURCE (observed 2026-12-24) ──
// primaverasound.com/en/lineup, the festival's own lineup page, which lists
// every act under its day ("THURSDAY, JUNE 3, 2027 | Parc del Fòrum") with
// time and stage "TBD". The page builds its list in the browser; it was read
// as text through a rendered copy on 2026-12-24. The lineup was announced on
// 2026-10-05 and split by day on 2026-11-02 (the festival's news posts).
// Loaded: the three main days at the Parc del Fòrum, 50/48/47 billings. Left
// out, as for earlier Primavera years in Plursky: the free Opening Day on
// Wed Jun 2 (CHVRCHES, FADES, Mushka, Underworld) and the Primavera Bits
// closing party on Sun Jun 6 (Dixon, Four Tet, Richie Hawtin).
// UNRESOLVED, LEFT OUT: Friday's act printed as "@". The artist registry
// folds that name to the same key as an unrelated act ("x"), so it is not
// loaded until a ruling keeps it apart.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing, verbatim, with its printed suffix
//     ("BICEP live", "Oceanic live A/V"), as earlier Primavera years print
//     them. b2b, "&" and "and" billings are kept whole.
//   - day: the day the page lists the act under.
//   - id: "pv27-" + the registry key of the printed name. "DJ Stingray 313
//     live" is listed Thursday and Saturday, so its rows carry -d<day>.
//
// ── DATES ──
// Barcelona (Europe/Madrid) is on CEST, UTC+2, in June. startMs is Thu Jun 3
// 00:00 local; endMs is Sun Jun 6 07:00 local, a bound for the last night,
// NOT a published closing time.
// GPS: the park's point, NOT a stage: the scan calendar's Parc del Fòrum row
// (Wikipedia infobox): 41.411319, 2.224603.
// NO WEATHER: api.weather.gov covers the US only, so weatherEndpoint is null.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const CEST = 2;
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #f472b6, #0b1020)",
    bio: "Playing Primavera Sound Barcelona 2027 at the Parc del Fòrum. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("pv27-alemeda", "Alemeda", 1),
    mk("pv27-alex-vs-alex", "aLex vs aLex", 1),
    mk("pv27-al-lergiques-al-pol-len", "Al·lèrgiques al pol·len", 1),
    mk("pv27-atlas-sound", "Atlas Sound", 1),
    mk("pv27-axolotes-mexicanos", "Axolotes Mexicanos", 1),
    mk("pv27-bad-gyal", "Bad Gyal", 1),
    mk("pv27-blackhaine", "Blackhaine", 1),
    mk("pv27-blaya", "BLAYA", 1),
    mk("pv27-brutalismus-3000-b2b-isoxo", "Brutalismus 3000 b2b ISOxo", 1),
    mk("pv27-carmen-villain-live", "Carmen Villain live", 1),
    mk("pv27-castle-rat", "Castle Rat", 1),
    mk("pv27-dame-area", "Dame Area", 1),
    mk("pv27-decoder", "Decoder", 1),
    mk("pv27-dj-fra", "DJ Fra", 1),
    mk("pv27-dj-stingray-313-live-d1", "DJ Stingray 313 live", 1),
    mk("pv27-ear", "ear", 1),
    mk("pv27-eden-aurelius", "Eden Aurelius", 1),
    mk("pv27-fontaines-d-c", "Fontaines D.C.", 1),
    mk("pv27-friko", "Friko", 1),
    mk("pv27-gilla-band", "Gilla Band", 1),
    mk("pv27-greg-freeman", "Greg Freeman", 1),
    mk("pv27-guillem-gisbert", "Guillem Gisbert", 1),
    mk("pv27-haute-and-freddy", "Haute & Freddy", 1),
    mk("pv27-headache", "Headache", 1),
    mk("pv27-ibrahim-alfa-jnr", "Ibrahim Alfa Jnr", 1),
    mk("pv27-jersey", "Jersey", 1),
    mk("pv27-joy-orbison", "Joy Orbison", 1),
    mk("pv27-juana-molina", "Juana Molina", 1),
    mk("pv27-kim-petras", "Kim Petras", 1),
    mk("pv27-madra-salach", "Madra Salach", 1),
    mk("pv27-massive-attack", "Massive Attack", 1),
    mk("pv27-metrika", "Metrika", 1),
    mk("pv27-metronomy", "Metronomy", 1),
    mk("pv27-napa", "NAPA", 1),
    mk("pv27-pavement", "Pavement", 1),
    mk("pv27-pole-1-2-3-live", "Pole 1 2 3 live", 1),
    mk("pv27-robyn", "Robyn", 1),
    mk("pv27-snow-strippers", "Snow Strippers", 1),
    mk("pv27-sophia-stel", "Sophia Stel", 1),
    mk("pv27-tatyana-jane", "Tatyana Jane", 1),
    mk("pv27-tracey", "Tracey", 1),
    mk("pv27-trickpony", "trickpony", 1),
    mk("pv27-tristan", "TRISTÁN!", 1),
    mk("pv27-ttssfu", "TTSSFU", 1),
    mk("pv27-turnstile", "Turnstile", 1),
    mk("pv27-underscores", "underscores", 1),
    mk("pv27-verushka-b2b-acidheaven", "Verushka b2b Acidheaven", 1),
    mk("pv27-viva-belgrado", "Viva Belgrado", 1),
    mk("pv27-wallows", "Wallows", 1),
    mk("pv27-westside-cowboy", "Westside Cowboy", 1),
    mk("pv27-aeronave-adolescente", "Aeronave Adolescente", 2),
    mk("pv27-akriila", "AKRIILA", 2),
    mk("pv27-angine-de-poitrine", "Angine de Poitrine", 2),
    mk("pv27-anohni", "ANOHNI", 2),
    mk("pv27-bicep-live", "BICEP live", 2),
    mk("pv27-bleachers", "Bleachers", 2),
    mk("pv27-boy-harsher", "Boy Harsher", 2),
    mk("pv27-carlos-de-jacoba-and-ciutat", "Carlos de Jacoba & Ciutat", 2),
    mk("pv27-carre", "Carré", 2),
    mk("pv27-converge", "Converge", 2),
    mk("pv27-don-caballero", "Don Caballero", 2),
    mk("pv27-el-buen-hijo", "El Buen Hijo", 2),
    mk("pv27-english-teacher", "English Teacher", 2),
    mk("pv27-fka-twigs", "FKA twigs", 2),
    mk("pv27-full-of-hell", "Full Of Hell", 2),
    mk("pv27-have-a-nice-life", "Have A Nice Life", 2),
    mk("pv27-irenegarry", "Irenegarry", 2),
    mk("pv27-isaiah-rashad", "Isaiah Rashad", 2),
    mk("pv27-john-talabot", "John Talabot", 2),
    mk("pv27-jt", "JT", 2),
    mk("pv27-julien-baker", "Julien Baker", 2),
    mk("pv27-kelsey-lu", "Kelsey Lu", 2),
    mk("pv27-klara-lewis", "Klara Lewis", 2),
    mk("pv27-lip-critic", "Lip Critic", 2),
    mk("pv27-los-punsetes", "Los Punsetes", 2),
    mk("pv27-lux-lisbon", "Lux Lisbon", 2),
    mk("pv27-mabe-fratti", "Mabe Fratti", 2),
    mk("pv27-mad-miran-b2b-dj-zero", "mad miran b2b DJ Zero", 2),
    mk("pv27-malibu", "Malibu", 2),
    mk("pv27-mark-fell-and-rp-boo", "Mark Fell and RP Boo", 2),
    mk("pv27-memory-palace", "Memory Palace", 2),
    mk("pv27-mishima", "Mishima", 2),
    mk("pv27-naone", "Naone", 2),
    mk("pv27-oceanic-live-a-v", "Oceanic live A/V", 2),
    mk("pv27-pablopablo", "pablopablo", 2),
    mk("pv27-perfecto-miserable", "Perfecto Miserable", 2),
    mk("pv27-phoebe-bridgers", "Phoebe Bridgers", 2),
    mk("pv27-picture-live", "Picture live", 2),
    mk("pv27-piss", "PISS", 2),
    mk("pv27-polygonia-live", "Polygonia live", 2),
    mk("pv27-racing-mount-pleasant", "Racing Mount Pleasant", 2),
    mk("pv27-roly-porter", "Roly Porter", 2),
    mk("pv27-s-a-s-s-saoirse-moxie-peach-shanti-celeste", "S.A.S.S (Saoirse, Moxie, Peach, Shanti Celeste)", 2),
    mk("pv27-sky-h1-live", "Sky H1 live", 2),
    mk("pv27-the-chemical-brothers", "The Chemical Brothers", 2),
    mk("pv27-tinashe", "Tinashe", 2),
    mk("pv27-vashti-bunyan", "Vashti Bunyan", 2),
    mk("pv27-weyes-blood", "Weyes Blood", 2),
    mk("pv27-abhir", "ABHIR", 3),
    mk("pv27-adela", "ADÉLA", 3),
    mk("pv27-alcala-norte", "Alcalá Norte", 3),
    mk("pv27-andy-stott", "Andy Stott", 3),
    mk("pv27-arca", "Arca", 3),
    mk("pv27-b0yg1rl", "B0YG1RL", 3),
    mk("pv27-bae-bae", "BAE BAE", 3),
    mk("pv27-bashkka-b2b-mike-servito", "BASHKKA b2b Mike Servito", 3),
    mk("pv27-blanco-palamera", "Blanco Palamera", 3),
    mk("pv27-bonnie-prince-billy", 'Bonnie "Prince" Billy', 3),
    mk("pv27-caroline-polachek", "Caroline Polachek", 3),
    mk("pv27-dani-dicostas", "dani dicostas", 3),
    mk("pv27-diiv", "DIIV", 3),
    mk("pv27-dinosaur-jr", "Dinosaur Jr.", 3),
    mk("pv27-dj-rupture", "DJ /rupture", 3),
    mk("pv27-doechii", "Doechii", 3),
    mk("pv27-dove-ellis", "Dove Ellis", 3),
    mk("pv27-dulce", "Dulce", 3),
    mk("pv27-erin-lecount", "Erin LeCount", 3),
    mk("pv27-esdeekid", "EsDeeKid", 3),
    mk("pv27-gazella", "Gazella", 3),
    mk("pv27-hayley-williams", "Hayley Williams", 3),
    mk("pv27-hearts2hearts", "Hearts2Hearts", 3),
    mk("pv27-jesu", "Jesu", 3),
    mk("pv27-jump-source-live", "Jump Source live", 3),
    mk("pv27-king-gizzard-and-the-lizard-wizard", "King Gizzard & The Lizard Wizard", 3),
    mk("pv27-livwutang-b2b-konduku", "Livwutang b2b Konduku", 3),
    mk("pv27-lola-young", "Lola Young", 3),
    mk("pv27-loradeniz", "Loradeniz", 3),
    mk("pv27-marta-salogni-live", "Marta Salogni live", 3),
    mk("pv27-mori", "mori", 3),
    mk("pv27-muna", "MUNA", 3),
    mk("pv27-plo-man", "PLO Man", 3),
    mk("pv27-prospa", "Prospa", 3),
    mk("pv27-prostitute", "Prostitute", 3),
    mk("pv27-rebe", "Rebe", 3),
    mk("pv27-santiago-motorizado", "Santiago Motorizado", 3),
    mk("pv27-shygirl", "Shygirl", 3),
    mk("pv27-simian-mobile-disco", "Simian Mobile Disco", 3),
    mk("pv27-skrillex-b2b-ninajirachi", "Skrillex b2b Ninajirachi", 3),
    mk("pv27-sonido-underground-dngdngdng-and-phran", "Sonido Underground: DNGDNGDNG & Phran", 3),
    mk("pv27-dj-stingray-313-live-d3", "DJ Stingray 313 live", 3),
    mk("pv27-theodora", "Theodora", 3),
    mk("pv27-tirzah", "Tirzah", 3),
    mk("pv27-twisted-teens", "Twisted Teens", 3),
    mk("pv27-victoryland", "Victoryland", 3),
    mk("pv27-warning", "Warning", 3),
  ];
  const day = (d, name, short) => ({ y: 2027, m: 5, d, name, short, midnightUtc: Date.UTC(2027, 5, d, -CEST, 0, 0) });
  const CONFIG = {
    id: "primavera-sound-2027",
    lineupSource: { url: "https://www.primaverasound.com/en/lineup", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://www.primaverasound.com/en/barcelona", tickets: "https://www.primaverasound.com/en/barcelona/tickets-barcelona", observedAt: "2026-11-11" },
    name: "Primavera Sound Barcelona 2027",
    shortName: "Primavera Sound",
    brand: "Primavera Sound",
    tagline: "The 25th edition by the sea",
    location: "Parc del Fòrum · Barcelona, Spain",
    locationShort: "Parc del Fòrum",
    dates: "Jun 3–5, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://www.primaverasound.com/en/barcelona", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 5, 3, -CEST, 0, 0),     // Thu Jun 3 00:00 local
    endMs: Date.UTC(2027, 5, 6, 7 - CEST, 0, 0),    // Sun Jun 6 07:00 local, a bound
    tz: "Europe/Madrid",
    tzAbbr: "CEST",
    utcOffsetHours: CEST,
    dayDates: {
      1: day(3, "Thursday", "THU"),
      2: day(4, "Friday", "FRI"),
      3: day(5, "Saturday", "SAT"),
    },
    gps: { lat: 41.411319, lng: 2.224603, onSiteRadiusMi: 0.5 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["primavera-sound-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: false, accent: "#f472b6", emoji: "🌊", region: "Europe" },
  };
})();
