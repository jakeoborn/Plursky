// ═══════════════════════════════════════════════════════════════════════
// M3F 2027 — Steele Indian School Park · Phoenix, AZ
// Fri Mar 5 – Sat Mar 6, 2027
// ═══════════════════════════════════════════════════════════════════════
// GATED (available: false). New festival, first edition on Plursky. The lineup,
// day split, stages and set times below are all official; switching it on in
// the app is a flip: its own PR, on Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE lineup + days ──
// m3ffest.com/lineup-by-day, read 2026-12-31: two day posters, "FRIDAY"
// (15 billings) and "SATURDAY" (16 billings). m3ffest.com/music, read the same
// day, lists the same 31 plus Antoine Bourachot, who is on neither day poster,
// so his row has day: null. Names follow the music page's spelling except two
// it misprints against both day posters and the set times: "Barret" (posters
// print BARRETT) and "Blondish" (posters print BLOND:ISH). "TIGA B2B AYYBO" is
// one billing, as the Saturday poster and the music page print it; the set
// times print it "AYYBO B2B TIGA". tier 3 = the top line of each day poster.
// Counts: 32 billings, 32 distinct; 15 Friday, 16 Saturday, 1 without a day.
//
// ── SOURCE stages + set times ──
// m3ffest.com/set-times, read 2026-12-31: two pictures,
// M3F27_SetTimes_Web_Friday_2400x1600.jpg ("SET TIMES · 03.05.27 FRIDAY") and
// M3F27_SetTimes_Web_Saturday_2400x1600V2.png ("SET TIMES · 03.06.27
// SATURDAY", "ALL TIMES PM · SUBJECT TO CHANGE"), each a grid of three stages:
// Vista, Day Dream, Cosmic. 29 sets carry a name and a start and end, each
// read enlarged. Five slots print a time bar with no name (Friday: two on
// Vista, one on Cosmic; Saturday: one on Vista, one on Day Dream); they are
// not acts and nobody is placed in them. DASI DASI (Friday), ROI TURBO
// (Saturday) and Antoine Bourachot are billed but not on a grid, so they keep
// a blank stage and time.
//
// ── DATES, HOURS, VENUE ──
// m3ffest.com/faqs, read 2026-12-31: "Open Festival Weekend: Friday 12pm-11pm
// & Saturday 11am-11pm at Steele Indian School Park: 300 E. Indian School Road
// Phoenix, AZ 85012"; no re-entry; children 12 and under free with an adult
// (no minimum age). The same FAQ says "Friday, March 5 and Saturday, March 6,
// 2026": a year misprint. The page's own title and description, the lineup
// page ("Friday and Saturday, March 5–6"), the set-time pictures (03.05.27,
// 03.06.27) and the ticket link all say 2027, and Mar 5, 2027 is a Friday.
// America/Phoenix keeps MST (UTC-7) all year.
// GPS: en.wikipedia.org/wiki/Steele_Indian_School_Park, read 2026-12-31:
// 33.497781, -112.069731.
(function () {
  "use strict";
  const STAGES = [
    { id:  "vista", name:  "Vista", short:  "VISTA", color:  "#FACC15", size:  1 },
    { id:  "day-dream", name:  "Day Dream", short:  "DAY DREAM", color:  "#EC4899", size:  1 },
    { id:  "cosmic", name:  "Cosmic", short:  "COSMIC", color:  "#A78BFA", size:  1 },
  ];
  const AMENITIES = [];
  const OFF = -7;
  const SCHEDULE = {
    // SCHEDULE:BEGIN m3f-2027
    // source: https://www.m3ffest.com/set-times · imported 2026-12-31 · 29 of 32 acts
    "m3f27-brunello": ["vista", "17:00", "18:15"],  // Brunello
    "m3f27-sammy-virji": ["vista", "19:00", "20:15"],  // Sammy Virji
    "m3f27-fisher": ["vista", "21:30", "23:00"],  // Fisher
    "m3f27-jules-duke": ["day-dream", "13:15", "14:00"],  // Jules Duke
    "m3f27-gelli-haha": ["day-dream", "14:45", "15:30"],  // Gelli Haha
    "m3f27-temper-city": ["day-dream", "16:30", "17:15"],  // Temper City
    "m3f27-thundercat": ["day-dream", "18:00", "19:15"],  // Thundercat
    "m3f27-joji": ["day-dream", "20:00", "21:15"],  // Joji
    "m3f27-livviep": ["cosmic", "14:00", "15:00"],  // LIVVIEP
    "m3f27-mu": ["cosmic", "15:00", "16:00"],  // Mu
    "m3f27-young-and-sick": ["cosmic", "16:00", "17:00"],  // YOUNG & SICK
    "m3f27-stryv": ["cosmic", "17:00", "18:00"],  // Stryv
    "m3f27-dj-heartstring": ["cosmic", "18:00", "19:00"],  // DJ Heartstring
    "m3f27-flying-lotus": ["cosmic", "20:00", "21:00"],  // FLYING LOTUS
    "m3f27-omlet": ["vista", "12:45", "13:15"],  // Omlet
    "m3f27-oxis": ["vista", "15:30", "16:30"],  // Oxis
    "m3f27-sidepiece": ["vista", "17:15", "18:15"],  // SIDEPIECE
    "m3f27-blond-ish": ["vista", "19:00", "20:15"],  // BLOND:ISH
    "m3f27-disco-lines": ["vista", "21:30", "23:00"],  // Disco Lines
    "m3f27-suntwist": ["day-dream", "13:15", "14:00"],  // SunTwist
    "m3f27-between-friends": ["day-dream", "16:30", "17:15"],  // Between Friends
    "m3f27-balu-brigada": ["day-dream", "18:00", "19:15"],  // Balu Brigada
    "m3f27-lola-young": ["day-dream", "20:00", "21:15"],  // Lola Young
    "m3f27-barrett": ["cosmic", "14:00", "15:00"],  // Barrett
    "m3f27-brainwreck": ["cosmic", "15:00", "16:00"],  // Brainwreck
    "m3f27-dean-turnley": ["cosmic", "16:00", "17:00"],  // Dean Turnley
    "m3f27-fifi": ["cosmic", "17:00", "18:00"],  // FIFI
    "m3f27-tiga-b2b-ayybo": ["cosmic", "18:00", "19:30"],  // TIGA B2B AYYBO
    "m3f27-ian-asher": ["cosmic", "20:00", "21:00"],  // Ian Asher
    // SCHEDULE:END
  };
  const scheduled = act => {
    const s = SCHEDULE[act.id];
    if (!s) return act;
    const { provisional, ...rest } = act;
    return { ...rest, stage: s[0], start: s[1], end: s[2], day: s[3] ?? act.day,
      bio: "Playing M3F 2027." };
  };
  const mk = (id, name, day, tier) => scheduled({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #facc15, #0b1020)",
    bio: `Playing M3F 2027. ${day ? "Stage and set time are not published yet." : "Day, stage and set time are not published yet."}`,
    provisional: true,
  });
  const ARTISTS = [
    mk("m3f27-fisher", "Fisher", 1, 3),
    mk("m3f27-joji", "Joji", 1, 3),
    mk("m3f27-sammy-virji", "Sammy Virji", 1, 3),
    mk("m3f27-thundercat", "Thundercat", 1, 2),
    mk("m3f27-flying-lotus", "FLYING LOTUS", 1, 2),
    mk("m3f27-stryv", "Stryv", 1, 2),
    mk("m3f27-gelli-haha", "Gelli Haha", 1, 2),
    mk("m3f27-dj-heartstring", "DJ Heartstring", 1, 2),
    mk("m3f27-brunello", "Brunello", 1, 2),
    mk("m3f27-mu", "Mu", 1, 2),
    mk("m3f27-young-and-sick", "YOUNG & SICK", 1, 2),
    mk("m3f27-temper-city", "Temper City", 1, 2),
    mk("m3f27-jules-duke", "Jules Duke", 1, 2),
    mk("m3f27-dasi-dasi", "DASI DASI", 1, 2),
    mk("m3f27-livviep", "LIVVIEP", 1, 2),
    mk("m3f27-disco-lines", "Disco Lines", 2, 3),
    mk("m3f27-lola-young", "Lola Young", 2, 3),
    mk("m3f27-ian-asher", "Ian Asher", 2, 2),
    mk("m3f27-blond-ish", "BLOND:ISH", 2, 2),
    mk("m3f27-balu-brigada", "Balu Brigada", 2, 2),
    mk("m3f27-tiga-b2b-ayybo", "TIGA B2B AYYBO", 2, 2),
    mk("m3f27-fifi", "FIFI", 2, 2),
    mk("m3f27-between-friends", "Between Friends", 2, 2),
    mk("m3f27-sidepiece", "SIDEPIECE", 2, 2),
    mk("m3f27-oxis", "Oxis", 2, 2),
    mk("m3f27-roi-turbo", "ROI TURBO", 2, 2),
    mk("m3f27-omlet", "Omlet", 2, 2),
    mk("m3f27-brainwreck", "Brainwreck", 2, 2),
    mk("m3f27-suntwist", "SunTwist", 2, 2),
    mk("m3f27-dean-turnley", "Dean Turnley", 2, 2),
    mk("m3f27-barrett", "Barrett", 2, 2),
    mk("m3f27-antoine-bourachot", "Antoine Bourachot", null, 2),
  ];

  const CONFIG = {
    id: "m3f-2027",
    lineupSource: { url: "https://www.m3ffest.com/lineup-by-day", observedAt: "2026-12-31", official: true },
    scheduleSource: { url: "https://www.m3ffest.com/set-times", observedAt: "2026-12-31", official: true },
    officialEvent: { website: "https://www.m3ffest.com/", tickets: "https://www.tixr.com/groups/m3f/events/m3f-music-festival-2027-190489", observedAt: "2026-12-31" },
    name: "M3F 2027",
    shortName: "M3F",
    brand: "M3F",
    tagline: "Two days of music and art in central Phoenix",
    location: "Steele Indian School Park · Phoenix, AZ",
    locationShort: "Steele Indian School Park",
    dates: "Mar 5–6, 2027",
    year: 2027,
    print: { accent: null, source: { url: "https://www.m3ffest.com/", observedAt: "2026-12-31" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 2, 5, 12 - OFF, 0, 0),  // Fri 12:00 MST
    endMs: Date.UTC(2027, 2, 6, 23 - OFF, 0, 0),  // Sat 23:00 MST
    tz: "America/Phoenix",
    tzAbbr: "MST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 2, d: 5, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 2, 5, -OFF, 0, 0) },
      2: { y: 2027, m: 2, d: 6, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 2, 6, -OFF, 0, 0) },
    },
    hours: { label: "Festival", open: "11:00", close: "23:00", daily: false, url: "https://www.m3ffest.com/faqs", dated: "Mar 5–6, 2027 (Friday 12pm-11pm, Saturday 11am-11pm; the FAQ itself misprints the year as 2026)", observedAt: "2026-12-31" },
    venue: { name: "Steele Indian School Park", address: "300 E Indian School Rd, Phoenix, AZ 85012", streetAddress: "300 E Indian School Rd", postalCode: "85012" },
    gps: { lat: 33.497781, lng: -112.069731, onSiteRadiusMi: 0.4 },
    weatherEndpoint: "https://api.weather.gov/points/33.4978,-112.0697",
    mainStageId: "vista",
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    policies: { reentry: false },
  };
  // Billed, but the official set-time grids name no set for them (each grid
  // has unnamed time bars; nothing official says whose they are).
  const TIME_EVIDENCE = {
    "m3f27-dasi-dasi": {
      status: "unresolved",
      disputed: ["start", "end"],
      sources: [
        { url: "https://www.m3ffest.com/lineup-by-day", observedAt: "2026-12-31", says: "Billed on the Friday poster." },
        { url: "https://www.m3ffest.com/set-times", observedAt: "2026-12-31", says: "Not named on the Friday grid." },
      ],
      reason: "The Friday poster bills this act and the official set times name no set for it.",
    },
    "m3f27-roi-turbo": {
      status: "unresolved",
      disputed: ["start", "end"],
      sources: [
        { url: "https://www.m3ffest.com/lineup-by-day", observedAt: "2026-12-31", says: "Billed on the Saturday poster." },
        { url: "https://www.m3ffest.com/set-times", observedAt: "2026-12-31", says: "Not named on the Saturday grid." },
      ],
      reason: "The Saturday poster bills this act and the official set times name no set for it.",
    },
    "m3f27-antoine-bourachot": {
      status: "unresolved",
      disputed: ["start", "end"],
      sources: [
        { url: "https://www.m3ffest.com/music", observedAt: "2026-12-31", says: "Billed on the music page." },
        { url: "https://www.m3ffest.com/set-times", observedAt: "2026-12-31", says: "Not named on either grid." },
      ],
      reason: "The music page bills this act; neither day poster nor either set-time grid names it.",
    },
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["m3f-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES, timeEvidence: TIME_EVIDENCE,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: false, accent: "#facc15", emoji: "☁️", region: "North America" },
  };
})();
