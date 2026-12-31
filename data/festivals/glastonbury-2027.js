// ═══════════════════════════════════════════════════════════════════════
// GLASTONBURY FESTIVAL 2027 — Worthy Farm · Pilton, Somerset, UK
// Wed Jun 23 – Sun Jun 27, 2027
// ═══════════════════════════════════════════════════════════════════════
// OPEN in the app since 2026-12-31 on Jake's word (main chat, Dec 30 11:05 PM CT). Was gated: New on Plursky. The billings are official;
// days, stages, set times and hours are NOT published and none are invented
// below. Switching it on in the app is a flip: its own PR, on Jake's word
// (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// glastonburyfestivals.co.uk/news/glastonbury-2027-line-up-so-far/, read
// 2026-12-31: "Here is our first Glastonbury Festival 2027 line-up poster. Many
// more acts and attractions still to be announced." (posted 18 November 2026),
// with the poster's names as text in three tiers: 4, 8 and 53. Names exactly
// as printed, including "JOSH BAKER B2B KETTAMA B2B PROSPA" as one billing.
// tier 3 = the poster's top line, 2 = the rest.
// Counts: 65 billings, 65 distinct, no day printed (day: null).
//
// ── DATES ── glastonburyfestivals.co.uk/news/glastonbury-2027-ticket-information-
// confirmed/, read 2026-12-31: General Admission "valid from Wednesday 23rd
// June to Sunday 27th June, 2027". Europe/London is UTC+1 (BST). startMs/endMs
// are calendar bounds, NOT published hours. (The site's home description still
// says 2025; the news posts above are dated and say 2027.)
// GPS: en.wikipedia.org/wiki/Glastonbury_Festival, read 2026-12-31: 51°08′59″N
// 2°35′13″W. NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 1;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #34d399, #0b1020)",
    bio: `Playing Glastonbury 2027. ${day ? "Stage and set time are not published yet." : "Day, stage and set time are not published yet."}`,
    provisional: true,
  });
  const ARTISTS = [
    mk("glasto27-sam-fender", "SAM FENDER", null, 3),
    mk("glasto27-harry-styles", "HARRY STYLES", null, 3),
    mk("glasto27-billie-eilish", "BILLIE EILISH", null, 3),
    mk("glasto27-cher", "CHER", null, 3),
    mk("glasto27-massive-attack", "MASSIVE ATTACK", null, 2),
    mk("glasto27-sombr", "SOMBR", null, 2),
    mk("glasto27-little-simz", "LITTLE SIMZ", null, 2),
    mk("glasto27-chase-and-status", "CHASE & STATUS", null, 2),
    mk("glasto27-the-xx", "THE XX", null, 2),
    mk("glasto27-lily-allen", "LILY ALLEN", null, 2),
    mk("glasto27-ezra-collective", "EZRA COLLECTIVE", null, 2),
    mk("glasto27-kraftwerk", "KRAFTWERK", null, 2),
    mk("glasto27-adela", "ADÉLA", null, 2),
    mk("glasto27-angine-de-poitrine", "ANGINE DE POITRINE", null, 2),
    mk("glasto27-atarashii-gakko", "ATARASHII GAKKO!", null, 2),
    mk("glasto27-the-avalanches", "THE AVALANCHES", null, 2),
    mk("glasto27-basement-jaxx", "BASEMENT JAXX", null, 2),
    mk("glasto27-blood-orange", "BLOOD ORANGE", null, 2),
    mk("glasto27-bonobo", "BONOBO", null, 2),
    mk("glasto27-christine-and-the-queens", "CHRISTINE AND THE QUEENS", null, 2),
    mk("glasto27-chvrches", "CHVRCHES", null, 2),
    mk("glasto27-confidence-man", "CONFIDENCE MAN", null, 2),
    mk("glasto27-crowded-house", "CROWDED HOUSE", null, 2),
    mk("glasto27-de-la-soul", "DE LA SOUL", null, 2),
    mk("glasto27-dinosaur-jr", "DINOSAUR JR.", null, 2),
    mk("glasto27-ecca-vandal", "ECCA VANDAL", null, 2),
    mk("glasto27-ellie-goulding", "ELLIE GOULDING", null, 2),
    mk("glasto27-fat-freddys-drop", "FAT FREDDY’S DROP", null, 2),
    mk("glasto27-fka-twigs", "FKA TWIGS", null, 2),
    mk("glasto27-flo", "FLO", null, 2),
    mk("glasto27-florence-road", "FLORENCE ROAD", null, 2),
    mk("glasto27-getdown-services", "GETDOWN SERVICES", null, 2),
    mk("glasto27-hot-chip", "HOT CHIP", null, 2),
    mk("glasto27-jamie-t", "JAMIE T", null, 2),
    mk("glasto27-josh-baker-b2b-kettama-b2b-prospa", "JOSH BAKER B2B KETTAMA B2B PROSPA", null, 2),
    mk("glasto27-kacey-musgraves", "KACEY MUSGRAVES", null, 2),
    mk("glasto27-keo", "KEO", null, 2),
    mk("glasto27-kingfishr", "KINGFISHR", null, 2),
    mk("glasto27-king-gizzard-and-the-lizard-wizard", "KING GIZZARD AND THE LIZARD WIZARD", null, 2),
    mk("glasto27-leon-bridges", "LEON BRIDGES", null, 2),
    mk("glasto27-lianne-la-havas", "LIANNE LA HAVAS", null, 2),
    mk("glasto27-lola-young", "LOLA YOUNG", null, 2),
    mk("glasto27-mike-d-5d", "MIKE D 5D", null, 2),
    mk("glasto27-moonchild-sanelly", "MOONCHILD SANELLY", null, 2),
    mk("glasto27-nao", "NAO", null, 2),
    mk("glasto27-nia-archives", "NIA ARCHIVES", null, 2),
    mk("glasto27-primal-scream", "PRIMAL SCREAM", null, 2),
    mk("glasto27-robyn", "ROBYN", null, 2),
    mk("glasto27-saint-etienne", "SAINT ETIENNE", null, 2),
    mk("glasto27-sammy-virji", "SAMMY VIRJI", null, 2),
    mk("glasto27-sienna-spiro", "SIENNA SPIRO", null, 2),
    mk("glasto27-skye-newman", "SKYE NEWMAN", null, 2),
    mk("glasto27-thee-sacred-souls", "THEE SACRED SOULS", null, 2),
    mk("glasto27-the-streets", "THE STREETS", null, 2),
    mk("glasto27-teddy-swims", "TEDDY SWIMS", null, 2),
    mk("glasto27-texas", "TEXAS", null, 2),
    mk("glasto27-thundercat", "THUNDERCAT", null, 2),
    mk("glasto27-tinariwen", "TINARIWEN", null, 2),
    mk("glasto27-underscores", "UNDERSCORES", null, 2),
    mk("glasto27-underworld", "UNDERWORLD", null, 2),
    mk("glasto27-the-war-on-drugs", "THE WAR ON DRUGS", null, 2),
    mk("glasto27-westside-cowboy", "WESTSIDE COWBOY", null, 2),
    mk("glasto27-the-womack-sisters", "THE WOMACK SISTERS", null, 2),
    mk("glasto27-wunderhorse", "WUNDERHORSE", null, 2),
    mk("glasto27-young-fathers", "YOUNG FATHERS", null, 2),
  ];

  const CONFIG = {
    id: "glastonbury-2027",
    lineupSource: { url: "https://www.glastonburyfestivals.co.uk/news/glastonbury-2027-line-up-so-far/", observedAt: "2026-12-31", official: true },
    officialEvent: { website: "https://www.glastonburyfestivals.co.uk/", tickets: "https://glastonbury.seetickets.com/", observedAt: "2026-12-31" },
    name: "Glastonbury 2027",
    shortName: "Glastonbury",
    brand: "Glastonbury Festival",
    tagline: "Five days on Worthy Farm in Somerset",
    location: "Worthy Farm · Pilton, Somerset, UK",
    locationShort: "Worthy Farm",
    dates: "Jun 23–27, 2027",
    year: 2027,
    print: { accent: null, source: { url: "https://www.glastonburyfestivals.co.uk/", observedAt: "2026-12-31" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 5, 23, -OFF, 0, 0),  // first day 00:00 local
    endMs: Date.UTC(2027, 5, 28, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "Europe/London",
    tzAbbr: "BST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 5, d: 23, name: "Wednesday", short: "WED", midnightUtc: Date.UTC(2027, 5, 23, -OFF, 0, 0) },
      2: { y: 2027, m: 5, d: 24, name: "Thursday", short: "THU", midnightUtc: Date.UTC(2027, 5, 24, -OFF, 0, 0) },
      3: { y: 2027, m: 5, d: 25, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 5, 25, -OFF, 0, 0) },
      4: { y: 2027, m: 5, d: 26, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 5, 26, -OFF, 0, 0) },
      5: { y: 2027, m: 5, d: 27, name: "Sunday", short: "SUN", midnightUtc: Date.UTC(2027, 5, 27, -OFF, 0, 0) },
    },
    venue: { name: "Worthy Farm", address: "Pilton, Somerset, UK" },
    gps: { lat: 51.14972, lng: -2.58694, onSiteRadiusMi: 1.2 },
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["glastonbury-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: true, scheduleTBA: true, accent: "#34d399", emoji: "🌳", region: "Europe" },
  };
})();
