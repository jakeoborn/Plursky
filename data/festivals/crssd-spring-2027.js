// ═══════════════════════════════════════════════════════════════════════
// CRSSD FEST SPRING 2027 — Waterfront Park · San Diego, CA
// Sat Mar 13 – Sun Mar 14, 2027
// ═══════════════════════════════════════════════════════════════════════
// OPEN in the app since 2026-12-31 on Jake's word (main chat, Dec 30 11:05 PM CT). Was gated: The spring edition, new on Plursky (CRSSD Fest
// Fall is crssd-fall-*). The billings are official; days, stages, set times
// and hours are NOT published and none are invented below. Switching it on
// in the app is a flip: its own PR, on Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// crssdfest.com (the lineup page answers at /), read 2026-12-31 in a browser:
// "SPRG CRSSD 2027 · 03.13 & 03.14 · Waterfront Park/San Diego 21+", then an
// "A - Z" lineup in three unlabelled groups of 13, 17 and 16 names, then
// "+ more to be announced". The first group ends "+special guest Boris
// Brejcha"; he is a row like the others. Billings kept as printed, B2Bs as
// one billing each ("ALISHA b2b Julian Fijma"), "Digitalism live" as printed.
// tier 3 = the first line of each group, which the page sets larger.
// Counts: 46 billings, 46 distinct, no day printed (day: null).
// The page also carries a ticket-help block still full of "[DATE — TBC]"
// placeholders; nothing is taken from it.
//
// ── DATES ── America/Los_Angeles: Saturday Mar 13 is PST (UTC-8); clocks go
// to PDT (UTC-7) at 02:00 on Sunday Mar 14, 2027. No set times are loaded, so
// the single offset below only bounds the calendar days.
// VENUE + GPS: Waterfront Park, the row the CRSSD Fall editions already use in
// data/historical/scan-calendar/venues.tsv (32.72204, -117.17210).
// AGE: 21+, as the page prints it.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -8;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #60a5fa, #0b1020)",
    bio: `Playing CRSSD Fest Spring 2027. ${day ? "Stage and set time are not published yet." : "Day, stage and set time are not published yet."}`,
    provisional: true,
  });
  const ARTISTS = [
    mk("crssds27-disco-lines", "Disco Lines", null, 3),
    mk("crssds27-eric-prydz", "Eric Prydz", null, 3),
    mk("crssds27-1tbsp", "1tbsp", null, 2),
    mk("crssds27-arlo", "Arlo", null, 2),
    mk("crssds27-cid", "CID", null, 2),
    mk("crssds27-digitalism-live", "Digitalism live", null, 2),
    mk("crssds27-eliza-rose", "Eliza Rose", null, 2),
    mk("crssds27-kasablanca", "Kasablanca", null, 2),
    mk("crssds27-noga-erez", "Noga Erez", null, 2),
    mk("crssds27-rz", "RØZ", null, 2),
    mk("crssds27-sophia-stel", "Sophia Stel", null, 2),
    mk("crssds27-toro-y-moi", "Toro y Moi", null, 2),
    mk("crssds27-boris-brejcha", "Boris Brejcha", null, 2),
    mk("crssds27-dennis-cruz", "Dennis Cruz", null, 3),
    mk("crssds27-dj-tennis", "DJ Tennis", null, 3),
    mk("crssds27-joseph-capriati", "Joseph Capriati", null, 2),
    mk("crssds27-josh-baker", "Josh Baker", null, 2),
    mk("crssds27-luciano", "Luciano", null, 2),
    mk("crssds27-matroda", "Matroda", null, 2),
    mk("crssds27-max-dean", "Max Dean", null, 2),
    mk("crssds27-riordan", "Riordan", null, 2),
    mk("crssds27-sosa", "Sosa", null, 2),
    mk("crssds27-alisha-b2b-julian-fijma", "ALISHA b2b Julian Fijma", null, 2),
    mk("crssds27-cam-stockman", "Cam Stockman", null, 2),
    mk("crssds27-gaskin", "Gaskin", null, 2),
    mk("crssds27-joss-dean", "Joss Dean", null, 2),
    mk("crssds27-kidoo", "Kidoo", null, 2),
    mk("crssds27-mella-dee", "Mella Dee", null, 2),
    mk("crssds27-prunk", "Prunk", null, 2),
    mk("crssds27-ranger-trucco", "Ranger Trucco", null, 2),
    mk("crssds27-adam-beyer", "Adam Beyer", null, 3),
    mk("crssds27-dubfire-b2b-nicole-moudaber", "Dubfire b2b Nicole Moudaber", null, 3),
    mk("crssds27-indira-paganotto", "Indira Paganotto", null, 2),
    mk("crssds27-maceo-plex", "Maceo Plex", null, 2),
    mk("crssds27-mahmut-orhan", "Mahmut Orhan", null, 2),
    mk("crssds27-sven-vath", "Sven Väth", null, 2),
    mk("crssds27-benwal", "Benwal", null, 2),
    mk("crssds27-dirty-south", "Dirty South", null, 2),
    mk("crssds27-dj-heartstring", "DJ HEARTSTRING", null, 2),
    mk("crssds27-dj-hell", "DJ Hell", null, 2),
    mk("crssds27-ellen-allien-b2b-marcel-dettmann", "Ellen Allien b2b Marcel Dettmann", null, 2),
    mk("crssds27-loukeman", "Loukeman", null, 2),
    mk("crssds27-tta", "ØTTA", null, 2),
    mk("crssds27-sistek", "Sistek", null, 2),
    mk("crssds27-sofia-kourtesis-b2b-anish-kumar", "Sofia Kourtesis b2b Anish Kumar", null, 2),
    mk("crssds27-strawbry", "STRAWBRY", null, 2),
  ];

  const CONFIG = {
    id: "crssd-spring-2027",
    lineupSource: { url: "https://www.crssdfest.com/", observedAt: "2026-12-31", official: true },
    officialEvent: { website: "https://www.crssdfest.com/", tickets: "https://laylo.com/crssdfest/S27-presale", observedAt: "2026-12-31" },
    name: "CRSSD Fest Spring 2027",
    shortName: "CRSSD Spring",
    brand: "CRSSD Fest",
    tagline: "House and techno on the San Diego waterfront",
    location: "Waterfront Park · San Diego, CA",
    locationShort: "Waterfront Park",
    dates: "Mar 13–14, 2027",
    year: 2027,
    print: { accent: null, source: { url: "https://www.crssdfest.com/", observedAt: "2026-12-31" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 2, 13, -OFF, 0, 0),  // first day 00:00 local
    endMs: Date.UTC(2027, 2, 15, 6 - OFF - 1, 0, 0),  // Mon 06:00 PDT (bound)
    tz: "America/Los_Angeles",
    tzAbbr: "PST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 2, d: 13, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 2, 13, -OFF, 0, 0) },
      2: { y: 2027, m: 2, d: 14, name: "Sunday", short: "SUN", midnightUtc: Date.UTC(2027, 2, 14, -OFF, 0, 0) },
    },
    venue: { name: "Waterfront Park", address: "1600 Pacific Hwy, San Diego, CA 92101" },
    gps: { lat: 32.72204, lng: -117.17210, onSiteRadiusMi: 0.3 },
    weatherEndpoint: "https://api.weather.gov/points/32.722,-117.1721",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
    policies: { minimumAge: 21 },
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["crssd-spring-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: true, scheduleTBA: true, accent: "#60a5fa", emoji: "🌼", region: "North America" },
  };
})();
