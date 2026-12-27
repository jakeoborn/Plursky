// ═══════════════════════════════════════════════════════════════════════
// JACKPOT FESTIVAL 2026 — The Llama Lot · Downtown Las Vegas, NV
// Sat Dec 26 – Sun Dec 27, 2026
// ═══════════════════════════════════════════════════════════════════════
// SOURCE set times + stages: jackpotfestlv.com/lineup/ ("Set Times"), read
// 2026-12-26. The page prints one picture, "Jackpot Festival set times for
// December 26 and 27, 2026":
// https://jackpotfestlv.com/wp-content/uploads/2026/12/download-10.jpg
// It gives each night two stages, "High Limit Mainstage" and "The Vault", with
// eight sets each, every set with a start and an end: 32 sets in all. A 12:00 AM
// row is after midnight, at the end of that night (the app's toNightMin rule).
// Two sets are B2B pairings of billed acts:
//   Saturday, The Vault, 10:00-11:00 PM: "CUTDWN B2B SHOGUN".
//   Sunday, The Vault, 6:00-7:00 PM: "ATM B2B KREDOSE". The picture prints
//   only "ATM". AIN'T THAT MILLER is the one Sunday billing the picture names
//   nowhere else, so ATM is read as that act; no first-party text spells it out.
// Each half of a pairing keeps its own billed row and gets the pair's stage
// and times, so all 34 billings stay as the lineup prints them.
// The page names no stage positions and no site map, so stages carry none.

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
  // Names as the organizer's set times print them.
  const STAGES = [
    { id: "high-limit", name: "High Limit Mainstage", short: "HIGH LIMIT", color: "#FF2D95", size: 1 },
    { id: "vault", name: "The Vault", short: "VAULT", color: "#A855F7", size: 1 },
  ];
  const AMENITIES = [];
  const OFF = -8;
  const SCHEDULE = {
    // SCHEDULE:BEGIN jackpot-2026
    // source: https://jackpotfestlv.com/lineup/ · imported 2026-12-26 · 32 of 34 acts
    "jp26-dubstep-degenerates": ["high-limit", "17:00", "17:41"],  // Dubstep Degenerates
    "jp26-xaebor": ["high-limit", "17:42", "18:42"],  // XAEBOR
    "jp26-hurtbox": ["high-limit", "18:43", "19:43"],  // HURTBOX
    "jp26-tynan": ["high-limit", "19:44", "20:44"],  // TYNAN
    "jp26-jkyl-and-hyde": ["high-limit", "20:45", "21:45"],  // JKYL & HYDE
    "jp26-alleycvt": ["high-limit", "21:50", "22:50"],  // ALLEYCVT
    "jp26-ganja-white-night": ["high-limit", "22:55", "23:55"],  // Ganja White Night
    "jp26-crankdat": ["high-limit", "00:00", "01:00"],  // Crankdat
    "jp26-stellar": ["vault", "17:00", "18:00"],  // stellar
    "jp26-christian-huerta": ["vault", "18:00", "19:00"],  // Christian Huerta
    "jp26-hollow": ["vault", "19:00", "20:00"],  // hollow
    "jp26-crunchi": ["vault", "20:00", "21:00"],  // CRUNCHi
    "jp26-gothparade": ["vault", "21:00", "22:00"],  // gothparade
    "jp26-cutdwn": ["vault", "22:00", "23:00"],  // CUTDWN
    "jp26-junkie-kid": ["vault", "23:00", "00:00"],  // JUNKIE KID
    "jp26-pharma": ["vault", "00:00", "01:00"],  // PHARMA
    "jp26-echoes-lab": ["high-limit", "17:00", "17:22"],  // ECHOES LAB
    "jp26-urboin8": ["high-limit", "17:22", "18:22"],  // URBOIN8
    "jp26-hershe": ["high-limit", "18:23", "19:23"],  // HerShe
    "jp26-mary-droppinz": ["high-limit", "19:24", "20:24"],  // MARY DROPPINZ
    "jp26-richard-finger": ["high-limit", "20:25", "21:25"],  // RICHARD FINGER
    "jp26-whethan": ["high-limit", "21:30", "22:30"],  // Whethan
    "jp26-levity": ["high-limit", "22:35", "23:35"],  // Levity
    "jp26-griz": ["high-limit", "23:45", "01:00"],  // GRiZ
    "jp26-monstr": ["vault", "17:00", "18:00"],  // MONSTR
    "jp26-kredose": ["vault", "18:00", "19:00"],  // KREDOSE
    "jp26-mongrel": ["vault", "19:00", "20:00"],  // mongrel
    "jp26-otsukare": ["vault", "20:00", "21:00"],  // otsukare
    "jp26-7l": ["vault", "21:00", "22:00"],  // 7L
    "jp26-automhate": ["vault", "22:00", "23:00"],  // AUTOMHATE
    "jp26-izzy-vadim": ["vault", "23:00", "00:00"],  // IZZY VADIM
    "jp26-zodlz": ["vault", "00:00", "01:00"],  // ZODLZ
    // SCHEDULE:END
  };
  // The other half of each printed B2B, read from the same picture. The
  // importer takes one billed act per row, so the pair's second act is here.
  const B2B = {
    "jp26-shogun": ["vault", "22:00", "23:00", "CUTDWN"],
    "jp26-aint-that-miller": ["vault", "18:00", "19:00", "KREDOSE"],
  };
  const B2B_OF = { "jp26-cutdwn": "Shogun", "jp26-kredose": "AIN'T THAT MILLER" };
  const scheduled = act => {
    const s = SCHEDULE[act.id] || B2B[act.id];
    if (!s) return act;
    const partner = B2B[act.id] ? B2B[act.id][3] : B2B_OF[act.id];
    return { ...act, stage: s[0], start: s[1], end: s[2],
      bio: "Playing Jackpot Festival 2026" + (partner ? ", B2B with " + partner : "") + "." };
  };
  const mk = (id, name, day, unlinked) => scheduled({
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
    scheduleSource: { url: "https://jackpotfestlv.com/lineup/", observedAt: "2026-12-26", official: true },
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
    mainStageId: "high-limit",
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    policies: { minimumAge: 18, reentry: false },
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["jackpot-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: false, accent: "#ff2d95", emoji: "🎰", region: "North America" },
  };
})();
