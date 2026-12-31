// ═══════════════════════════════════════════════════════════════════════
// LOLLAPALOOZA BERLIN 2027 — Olympiapark Berlin · Berlin, Germany
// Sat Jul 17 – Sun Jul 18, 2027
// ═══════════════════════════════════════════════════════════════════════
// OPEN in the app since 2026-12-31 on Jake's word (main chat, Dec 30 11:05 PM CT). Was gated: New on Plursky. The billings are official;
// days, stages, set times and hours are NOT published and none are invented
// below. Switching it on in the app is a flip: its own PR, on Jake's word
// (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// lollapaloozade.com/en/lineup, read 2026-12-31: "Line-up", 37 names in
// one list, then "and many more". Names exactly as printed. The page sets
// no sizes, so every row is tier 2.
// Counts: 37 billings, 37 distinct, no day printed (day: null).
//
// ── DATES + VENUE ── the same site's title and home page, read 2026-12-31:
// "Lollapalooza Berlin presented by essence | 17 & 18 July 2027", "at
// Olympiapark Berlin on 17 & 18 July 2027". (Instinct's sheet said
// Olympiastadion; the site says Olympiapark, which is used.)
// Europe/Berlin is UTC+2 (CEST). startMs/endMs are calendar bounds.
// GPS: en.wikipedia.org/wiki/Olympiapark_Berlin, read 2026-12-31: 52.516,
// 13.239. NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #f472b6, #0b1020)",
    bio: `Playing Lollapalooza Berlin 2027. ${day ? "Stage and set time are not published yet." : "Day, stage and set time are not published yet."}`,
    provisional: true,
  });
  const ARTISTS = [
    mk("lolber27-robbie-williams", "Robbie Williams", null, 2),
    mk("lolber27-the-strokes", "The Strokes", null, 2),
    mk("lolber27-the-neighbourhood", "The Neighbourhood", null, 2),
    mk("lolber27-sombr", "sombr", null, 2),
    mk("lolber27-alex-warren", "Alex Warren", null, 2),
    mk("lolber27-ellie-goulding", "Ellie Goulding", null, 2),
    mk("lolber27-5-seconds-of-summer", "5 Seconds of Summer", null, 2),
    mk("lolber27-paula-hartmann", "Paula Hartmann", null, 2),
    mk("lolber27-ssio", "SSIO", null, 2),
    mk("lolber27-saint-levant", "Saint Levant", null, 2),
    mk("lolber27-pa69", "PA69", null, 2),
    mk("lolber27-angele", "Angèle", null, 2),
    mk("lolber27-filow", "Filow", null, 2),
    mk("lolber27-white-lies", "White Lies", null, 2),
    mk("lolber27-a-n-i", "A.N.I.", null, 2),
    mk("lolber27-serafina", "Serafina", null, 2),
    mk("lolber27-florence-road", "Florence Road", null, 2),
    mk("lolber27-between-friends", "Between Friends", null, 2),
    mk("lolber27-idiotape", "Idiotape", null, 2),
    mk("lolber27-mcr-t", "MCR-T", null, 2),
    mk("lolber27-mariybu", "Mariybu", null, 2),
    mk("lolber27-dobel", "Dobel", null, 2),
    mk("lolber27-genesis-owusu", "Genesis Owusu", null, 2),
    mk("lolber27-meek", "MEEK", null, 2),
    mk("lolber27-jessie-mazin", "Jessie Mazin", null, 2),
    mk("lolber27-lovehead", "lovehead", null, 2),
    mk("lolber27-radio-free-alice", "Radio Free Alice", null, 2),
    mk("lolber27-villanelle", "Villanelle", null, 2),
    mk("lolber27-bella-barbe", "Bella Barbe", null, 2),
    mk("lolber27-naomi-jon", "Naomi Jon", null, 2),
    mk("lolber27-ceren", "Ceren", null, 2),
    mk("lolber27-eileen-alister", "Eileen Alister", null, 2),
    mk("lolber27-josi-miller", "Josi Miller", null, 2),
    mk("lolber27-falschgeld", "Falschgeld", null, 2),
    mk("lolber27-jolina-louise", "Jolina Louise", null, 2),
    mk("lolber27-marita", "Marita", null, 2),
    mk("lolber27-riona", "RIONA", null, 2),
  ];

  const CONFIG = {
    id: "lollapalooza-berlin-2027",
    lineupSource: { url: "https://www.lollapaloozade.com/en/lineup", observedAt: "2026-12-31", official: true },
    officialEvent: { website: "https://www.lollapaloozade.com/en", tickets: "https://www.lollapaloozade.com/en/tickets", observedAt: "2026-12-31" },
    name: "Lollapalooza Berlin 2027",
    shortName: "Lolla Berlin",
    brand: "Lollapalooza",
    tagline: "Two days in Berlin's Olympiapark",
    location: "Olympiapark Berlin · Berlin, Germany",
    locationShort: "Olympiapark Berlin",
    dates: "Jul 17–18, 2027",
    year: 2027,
    print: { accent: null, source: { url: "https://www.lollapaloozade.com/en", observedAt: "2026-12-31" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 6, 17, -OFF, 0, 0),  // first day 00:00 local
    endMs: Date.UTC(2027, 6, 19, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "Europe/Berlin",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 6, d: 17, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 6, 17, -OFF, 0, 0) },
      2: { y: 2027, m: 6, d: 18, name: "Sunday", short: "SUN", midnightUtc: Date.UTC(2027, 6, 18, -OFF, 0, 0) },
    },
    venue: { name: "Olympiapark Berlin", address: "Berlin, Germany" },
    gps: { lat: 52.516, lng: 13.239, onSiteRadiusMi: 0.8 },
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["lollapalooza-berlin-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: true, scheduleTBA: true, accent: "#f472b6", emoji: "🐻", region: "Europe" },
  };
})();
