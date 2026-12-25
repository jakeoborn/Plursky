// ═══════════════════════════════════════════════════════════════════════
// LOLLAPALOOZA INDIA 2027 — Mahalaxmi Race Course · Mumbai, India
// Sat Jan 23 – Sun Jan 24, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY. The billing names and their days are official; stages, set
// times, a 2027 map and sun times are NOT published and none are invented
// below. Was a gated preview in data.jsx (added 2026-11-15). Open lineup-only
// (available + scheduleTBA) on Jake's word, 2026-12-23: add each announced
// 2027 lineup "and show it in the app".
//
// ── SOURCE (observed 2026-12-24) ──
// The official per-day poster on the lollaindia.com homepage (the hero image
// under "DAY-WISE TICKETS LIVE NOW!"), read in a browser on 2026-12-24 and
// every row re-read at 2x zoom. The site prints no names in text. The poster
// heads two day blocks, "SATURDAY - 23 JANUARY" and "SUNDAY - 24 JANUARY",
// names separated by a dot. The lineup itself was announced on 2026-09-03
// (Live Nation's C3 Presents release, "Olivia Dean, Limp Bizkit, KATSEYE and
// Fontaines D.C. to headline Lollapalooza India 2027").
// Counts: 45 billings, 23 Saturday and 22 Sunday, all loaded.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing. "&" never splits ("STEWART COPELAND
//     & RICKY KEJ" and "DOHNRAJ & THE PECULIARS" are one act each); "RANJ X
//     CLIFR" stays one billing as printed.
//   - NAME CASING: the poster prints every name in capitals. A name is
//     written the way the artist registry already spells it (13), else as
//     printed (32). Rows whose casing differs from the poster note the
//     printed form.
//   - day: the day block the name is printed in.
//   - id: "lin27-" + the registry key of the printed name.
//
// ── DATES ──
// Mumbai (Asia/Kolkata) is UTC+5:30 all year. startMs is Sat Jan 23 00:00
// local. endMs is Mon Jan 25 06:00 local: a bound that keeps the last night
// inside the window, NOT a published closing time.
// GPS: the racecourse's point, NOT a stage: the scan calendar's Mahalaxmi
// Racecourse row (data/historical/scan-calendar/venues.tsv, en.wikipedia
// infobox): 18.984, 72.82.
// NO WEATHER: api.weather.gov covers the US only, so weatherEndpoint is null.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const IST_MIN = 330; // UTC+5:30, in minutes
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #f97316, #0b1020)",
    bio: "Playing Lollapalooza India 2027 at Mahalaxmi Race Course. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("lin27-limp-bizkit", "Limp Bizkit", 1),  // printed "LIMP BIZKIT"
    mk("lin27-fontaines-d-c", "Fontaines D.C.", 1),  // printed "FONTAINES D.C."
    mk("lin27-5-seconds-of-summer", "5 Seconds of Summer", 1),  // printed "5 SECONDS OF SUMMER"
    mk("lin27-you-uk-yuk1mat-u", "¥ØU$UK€ ¥UK1MAT$U", 1),
    mk("lin27-anuv-jain", "ANUV JAIN", 1),
    mk("lin27-stewart-copeland-and-ricky-kej", "STEWART COPELAND & RICKY KEJ", 1),
    mk("lin27-zulan", "Zulan", 1),  // printed "ZULAN"
    mk("lin27-indian-ocean", "INDIAN OCEAN", 1),
    mk("lin27-blackstratblues", "BLACKSTRATBLUES", 1),
    mk("lin27-ecca-vandal", "Ecca Vandal", 1),  // printed "ECCA VANDAL"
    mk("lin27-maneesh-on-the-beat", "MANEESH ON THE BEAT", 1),
    mk("lin27-isyana-sarasvati", "ISYANA SARASVATI", 1),
    mk("lin27-ranj-x-clifr", "RANJ X CLIFR", 1),
    mk("lin27-varijashree-venugopal", "VARIJASHREE VENUGOPAL", 1),
    mk("lin27-shanka-tribe", "SHANKA TRIBE", 1),
    mk("lin27-curtain-blue", "CURTAIN BLUE", 1),
    mk("lin27-run-it-s-the-kid", "RUN IT'S THE KID", 1),
    mk("lin27-janisht-joshi", "JANISHT JOSHI", 1),
    mk("lin27-the-lightyears-explode", "THE LIGHTYEARS EXPLODE", 1),
    mk("lin27-calcutta-cowboy", "CALCUTTA COWBOY", 1),
    mk("lin27-dohnraj-and-the-peculiars", "DOHNRAJ & THE PECULIARS", 1),
    mk("lin27-noni-mouse", "NONI-MOUSE", 1),
    mk("lin27-shriya-rao", "SHRIYA RAO", 1),
    mk("lin27-olivia-dean", "Olivia Dean", 2),  // printed "OLIVIA DEAN"
    mk("lin27-katseye", "Katseye", 2),  // printed "KATSEYE"
    mk("lin27-st-vincent", "St. Vincent", 2),  // printed "ST. VINCENT"
    mk("lin27-steve-angello", "Steve Angello", 2),  // printed "STEVE ANGELLO"
    mk("lin27-aditya-gadhvi", "ADITYA GADHVI", 2),
    mk("lin27-the-manganiyar-seduction", "THE MANGANIYAR SEDUCTION", 2),
    mk("lin27-2manydjs", "2manydjs", 2),  // printed "2MANYDJS"
    mk("lin27-rachel-chinouriri", "Rachel Chinouriri", 2),  // printed "RACHEL CHINOURIRI"
    mk("lin27-kayan", "Kayan", 2),  // printed "KAYAN"
    mk("lin27-rhea-raj", "RHEA RAJ", 2),
    mk("lin27-alain-johannes", "ALAIN JOHANNES", 2),
    mk("lin27-pinkshift", "PINKSHIFT", 2),
    mk("lin27-scribe", "SCRIBE", 2),
    mk("lin27-swadesi", "SWADESI", 2),
    mk("lin27-yashraj", "YASHRAJ", 2),
    mk("lin27-donn-bhat", "DONN BHAT", 2),
    mk("lin27-rafiki", "RAFIKI", 2),
    mk("lin27-meewakching", "MEEWAKCHING", 2),
    mk("lin27-anoushka-maskey", "ANOUSHKA MASKEY", 2),
    mk("lin27-rasa", "RASA", 2),
    mk("lin27-karshni", "KARSHNI", 2),
    mk("lin27-raj", "RAJ", 2),
  ];
  const day = (d, name, short) => ({ y: 2027, m: 0, d, name, short, midnightUtc: Date.UTC(2027, 0, d, 0, -IST_MIN, 0) });
  const CONFIG = {
    id: "lollapalooza-india-2027",
    lineupSource: { url: "https://lollaindia.com/", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://lollaindia.com/", tickets: "https://in.bookmyshow.com/events/lollapalooza-india-2027/ET00513740", observedAt: "2026-11-22" },
    name: "Lollapalooza India 2027",
    shortName: "Lolla India",
    brand: "Lollapalooza",
    tagline: "Two days of Lollapalooza in Mumbai",
    location: "Mahalaxmi Race Course · Mumbai, India",
    locationShort: "Mahalaxmi Race Course",
    dates: "Jan 23–24, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://lollaindia.com/", observedAt: "2026-11-15" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 0, 23, 0, -IST_MIN, 0),    // Sat Jan 23 00:00 local
    endMs: Date.UTC(2027, 0, 25, 6, -IST_MIN, 0),      // Mon Jan 25 06:00 local, a bound
    tz: "Asia/Kolkata",
    tzAbbr: "IST",
    utcOffsetHours: 5.5,
    dayDates: {
      1: day(23, "Saturday", "SAT"),
      2: day(24, "Sunday", "SUN"),
    },
    gps: { lat: 18.984, lng: 72.82, onSiteRadiusMi: 0.5 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["lollapalooza-india-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#f97316", emoji: "🎪", region: "Asia" },
  };
})();
