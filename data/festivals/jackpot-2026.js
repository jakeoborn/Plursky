// ═══════════════════════════════════════════════════════════════════════
// JACKPOT FESTIVAL 2026 — The Llama Lot · Downtown Las Vegas, NV
// Sat Dec 26 – Sun Dec 27, 2026
// ═══════════════════════════════════════════════════════════════════════
// LINEUP-ONLY, OPEN (available: true, scheduleTBA: true). The organizer names the acts and
// the day each plays. No stage names, stage assignments, set times or site map
// are published, so those stay empty and none are inferred.
// When they publish, set scheduleTBA: false in the same PR as the times.
//
// UNLINKED ACTS (the `true` in mk): no source ties the name to a profile, so the
// app does not look the act up by name (nameLookupHeld in chrome.jsx). It shows
// initials and the lineup facts instead of a stranger's face, songs or gigs.
// "namesake" marks a name our records already give to another artist, so the
// hold applies at this festival only and that artist keeps their photo elsewhere.
// Drop the flag for an act once a first-party page links it to a profile.
//
// ── SOURCE lineup + day split ──
// jackpotfestlv.com/lineup/, read 2026-12-23. The page prints the lineup only
// as art, "Jackpot_2026_LineupByDay":
// https://jackpotfestlv.com/wp-content/uploads/2026/11/Jackpot_2026_LineupByDay_1080x1920.jpg
// Its key is by colour: purple = Saturday, pink = Sunday. Each name's colour
// was measured on the image, not judged by eye: the Saturday key is hue 288 and
// its 17 names read 288-289; the Sunday key is hue 325 and its 17 names read
// 327-331. No name falls between and none is printed on both days.
// Counts: 34 billings, 34 distinct, 17 Saturday + 17 Sunday.
// Names are logos, so each was read enlarged and its spelling checked against
// two text listings of the same 34 acts (Edmtrain and RaveFAM, read
// 2026-12-23). XAEBOR's logo reads like "YAEBOR"; both listings print Xaebor.
// Order below is the art's own: it prints each tier "in alphabetical order".
//
// NOT IN THIS FILE: the official afters (jackpotfestlv.com/afters/), which are
// separately ticketed club nights at four other venues.
//
// ── SOURCE dates, venue, hours, age ──
// jackpotfestlv.com/frequently-asked-questions/, read 2026-12-23: December 26 +
// 27, 2026; Llama Lot, 900 E Fremont St, Las Vegas, NV 89101; "5PM–1AM each
// day"; 18+.
// SOURCE venue geometry: OpenStreetMap way 255442885, "The Llama Lot", a
// surface lot. It is the lot's outline, not a festival layout.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -8;
  const mk = (id, name, day, unlinked) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #ff2d95, #1b0628)",
    bio: "Playing Jackpot Festival 2026. Stage and set time are not published yet.",
    ...(unlinked ? { unlinked } : {}),
  });
  const ARTISTS = [
    // Saturday, December 26
    mk("jp26-crankdat", "Crankdat", 1),
    mk("jp26-ganja-white-night", "Ganja White Night", 1),
    mk("jp26-alleycvt", "ALLEYCVT", 1),
    mk("jp26-cutdwn", "CUTDWN", 1),
    mk("jp26-gothparade", "gothparade", 1, true),
    mk("jp26-hurtbox", "HURTBOX", 1),
    mk("jp26-jkyl-and-hyde", "JKYL & HYDE", 1),
    mk("jp26-junkie-kid", "JUNKIE KID", 1),
    mk("jp26-shogun", "Shogun", 1, "namesake"),
    mk("jp26-tynan", "TYNAN", 1),
    mk("jp26-xaebor", "XAEBOR", 1),
    mk("jp26-crunchi", "CRUNCHi", 1, true),
    mk("jp26-christian-huerta", "Christian Huerta", 1, true),
    mk("jp26-dubstep-degenerates", "Dubstep Degenerates", 1, true),
    mk("jp26-hollow", "hollow", 1, true),
    mk("jp26-pharma", "PHARMA", 1, true),
    mk("jp26-stellar", "stellar", 1, "namesake"),
    // Sunday, December 27
    mk("jp26-griz", "GRiZ", 2),
    mk("jp26-levity", "Levity", 2),
    mk("jp26-whethan", "Whethan", 2),
    mk("jp26-7l", "7L", 2),
    mk("jp26-automhate", "AUTOMHATE", 2),
    mk("jp26-hershe", "HerShe", 2),
    mk("jp26-izzy-vadim", "IZZY VADIM", 2),
    mk("jp26-mary-droppinz", "MARY DROPPINZ", 2),
    mk("jp26-mongrel", "mongrel", 2),
    mk("jp26-otsukare", "otsukare", 2),
    mk("jp26-richard-finger", "RICHARD FINGER", 2),
    mk("jp26-urboin8", "URBOIN8", 2, true),
    mk("jp26-aint-that-miller", "AIN'T THAT MILLER", 2, true),
    mk("jp26-echoes-lab", "ECHOES LAB", 2, true),
    mk("jp26-kredose", "KREDOSE", 2, true),
    mk("jp26-monstr", "MONSTR", 2, true),
    mk("jp26-zodlz", "ZODLZ", 2, true),
  ];

  const CONFIG = {
    id: "jackpot-2026",
    lineupSource: { url: "https://jackpotfestlv.com/lineup/", observedAt: "2026-12-23", official: true },
    // Eventim's wl. pages open only with the organizer's own afflky key, as its
    // site links them; without it the page says the event does not exist.
    officialEvent: { website: "https://jackpotfestlv.com/", tickets: "https://wl.eventim.us/event/RVLTN-Presents-JACKPOT-18/704183?afflky=RVLTNEvents", observedAt: "2026-12-24" },
    name: "Jackpot Festival 2026",
    shortName: "Jackpot",
    brand: "Jackpot Festival",
    tagline: "Two nights of bass in Downtown Las Vegas",
    location: "The Llama Lot · Las Vegas, NV",
    locationShort: "The Llama Lot",
    dates: "Dec 26–27, 2026",
    year: 2026,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://jackpotfestlv.com/", observedAt: "2026-12-23" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2026, 11, 26, 17 - OFF, 0, 0),  // Dec 26 17:00 PST
    endMs: Date.UTC(2026, 11, 28, 1 - OFF, 0, 0),     // Dec 28 01:00 PST
    tz: "America/Los_Angeles",
    tzAbbr: "PST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2026, m: 11, d: 26, name: "Saturday", short: "SAT",
           midnightUtc: Date.UTC(2026, 11, 26, -OFF, 0, 0) },
      2: { y: 2026, m: 11, d: 27, name: "Sunday", short: "SUN",
           midnightUtc: Date.UTC(2026, 11, 27, -OFF, 0, 0) },
    },
    // api.sunrise-sunset.org at the venue, read 2026-12-23.
    sunTimes: { 1: { rise: "06:49", set: "16:32" }, 2: { rise: "06:50", set: "16:33" } },
    hours: { label: "Festival", open: "17:00", close: "01:00", daily: true, url: "https://jackpotfestlv.com/frequently-asked-questions/", dated: "two nights, December 26 + 27, 2026", observedAt: "2026-12-23" },
    gps: { lat: 36.167627, lng: -115.135194, onSiteRadiusMi: 0.25 },
    venue: {
      name: "The Llama Lot",
      address: "900 E Fremont St, Las Vegas, NV 89101",
      // The organizer's FAQ prints the street address; the /f/ page and its event
      // markup show it only where this field is set.
      streetAddress: "900 E Fremont St", postalCode: "89101",
      terrain: "paved downtown lot",
      footprint: [
        [36.1673318, -115.1359580], [36.1683066, -115.1353480], [36.1679329, -115.1344345], [36.1669378, -115.1350352], [36.1673318, -115.1359580],
      ],
    },
    weatherEndpoint: "https://api.weather.gov/points/36.1676,-115.1352",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
    policies: { minimumAge: 18, reentry: false },
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["jackpot-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: true, accent: "#ff2d95", emoji: "🎰", region: "North America" },
  };
})();
