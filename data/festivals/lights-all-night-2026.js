// ═══════════════════════════════════════════════════════════════════════
// LIGHTS ALL NIGHT 2026 — Fair Park · Dallas, TX
// Dec 30–31, 2026 (16th edition; LAN began NYE 2010). Disco Presents.
// ═══════════════════════════════════════════════════════════════════════
// LINEUP-ONLY, OPEN (available: true, scheduleTBA: true; Jake 2026-11-11: switch on the festivals with a full lineup). Set times still TBA. No official
// stage assignments, set times or 2026 map are published, so every act is
// unplaced and untimed within its night. Gaps stay empty.
//
// SOURCE lineup + nights: the organizer's poster, embedded on
// lightsallnight.com/lineup (HTTP 200, read 2026-12-15):
// 2026-lightsallnight-com.imgix.net/2026/12/dac358a4-lan-lineup-day-locals-sizes-v4lan-lineup-11x17-1.jpg
// Headings "WEDNESDAY DECEMBER 30TH" and "THURSDAY DECEMBER 31ST"; "ARTIST IN
// ABC ORDER", so poster order is not billing rank and tier stays flat. Each
// main act below carries the night the poster prints it under. The poster's
// local-support acts are listed too (tier 1, the opener tier), as printed and on
// the nights it prints (same poster file, re-read 2026-12-26). WTCHCRFT (from the earlier EDMTunes
// press relay, 2026-07-09) is absent from the organizer's current poster, so
// it is not listed; absent, not cancelled. /schedule and /set-times return
// 404 (read 2026-12-15).
//
// SOURCE dates, venue, hours, age: lightsallnight.com/guide and
// lightsallnight.com/location, read 2026-11-10 — Dec 30 + Dec 31, 2026 at
// Fair Park, 3809 Grand Ave, Dallas, TX 75210; gates 6 PM, event ends 3 AM
// both nights; parking + box office open 5 PM; 18+ entry, 21+ alcohol; three
// stages, all main stages indoors. The guide's dated block reads "Day 2:
// Wednesday, December 31st", but Dec 31, 2026 is a Thursday, so the block is
// not provably this edition's. RE-READ 2026-12-26: the guide now prints "Day 1:
// Wednesday, December 30th" and "Day 2: Thursday, December 31st", gates 6:00 PM
// and event ends 2:00 AM (it said 3 AM in November), so the hours ship.
//
// SOURCE gps: en.wikipedia.org/wiki/Fair_Park infobox, read 2026-11-10 —
// 32°46′55″N 96°45′56″W (32.78194, -96.76556), 277 acres.
// NOT MEASURED: venue footprint. The OSM lookups used for other venues were
// refused by this environment's proxy (2026-11-10), so no surveyed ring is
// declared; the map shows real basemap tiles around the gps point only.
// sunTimes are COMPUTED, not looked up: NOAA solar-position formula, zenith
// 90.833°, at the gps point, UTC-6 (api.sunrise-sunset.org was refused by the
// proxy). Re-check against a lookup before the flip.
(function () {
  "use strict";

  const STAGES = [];
  const AMENITIES = [];
  const SCHEDULE = {};
  const scheduled = act => {
    const s = SCHEDULE[act.id];
    if (!s) return act;
    const { provisional, ...rest } = act;
    return { ...rest, stage: s[0], start: s[1], end: s[2], day: s[3] ?? act.day,
      bio: "Playing Lights All Night 2026." };
  };
  const mk = (id, name, day, tier = 2, unlinked) => scheduled({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #f59e0b, #07031a)",
    bio: "Playing Lights All Night 2026. Stage and set time are not " +
         "published yet.",
    provisional: true,
    ...(unlinked ? { unlinked } : {}),
  });

  const ARTISTS = [
    mk("lan-armnhmr", "ARMNHMR", 1),
    mk("lan-artifakts", "ARTIFAKTS", 1),
    mk("lan-atliens", "ATLiens", 2),
    mk("lan-avello", "AVELLO", 1),
    mk("lan-azyr", "AZYR", 2),
    mk("lan-beauz", "BEAUZ", 1),
    mk("lan-byorn", "BYORN", 2),
    mk("lan-chris-lake", "Chris Lake", 2),
    mk("lan-conrad-taylor", "Conrad Taylor", 2),
    mk("lan-devault", "Devault", 1),
    mk("lan-dj-mandy", "DJ Mandy", 1),
    mk("lan-fly", "FLY", 1),
    mk("lan-gg-magree", "GG Magree", 1),
    mk("lan-gryffin", "Gryffin", 1),
    mk("lan-hershe", "Hershe", 1),
    mk("lan-hhunter", "HHUNTER", 2),
    mk("lan-hydraulix", "Hydraulix", 2),
    mk("lan-i-hate-models", "I Hate Models", 1),
    mk("lan-ian-asher", "Ian Asher", 1),
    mk("lan-jigitz", "JIGITZ", 2),
    mk("lan-jon-casey", "Jon Casey", 1),
    mk("lan-josh-baker", "Josh Baker", 1),
    mk("lan-kettama", "KETTAMA", 1),
    mk("lan-level-up", "Level Up", 2),
    mk("lan-lyny", "LYNY", 1),
    mk("lan-mad-dubz-b2b-vktm", "Mad Dubz b2b VKTM", 2),
    mk("lan-madgrrl", "MADGRRL", 2),
    mk("lan-marie-vaunt", "Marie Vaunt", 2),
    mk("lan-mindset", "Mindset", 1),
    mk("lan-ninajirachi", "Ninajirachi", 2),
    mk("lan-sidequest", "Sidequest", 1),
    mk("lan-skull-machine-black-tiger-sex-machine-x-kai-wachi", "Skull Machine (Black Tiger Sex Machine x Kai Wachi)", 2),
    mk("lan-subtronics", "Subtronics", 2),
    mk("lan-telykast", "Telykast", 2),
    mk("lan-tiesto", "Tiësto", 1),
    mk("lan-william-black", "William Black", 1),
    mk("lan-ydg", "YDG", 2),
    mk("lan-yousuke-yuk1matsu", "YØU$UKE YUK1MAT$U", 2),
    // Local support (poster’s locals rows), tier 1 (the opener tier).
    mk("lan-cjfnctn", "CJFNCTN", 1, 1),
    mk("lan-digital-dre", "DIGITAL DRE", 1, 1),
    mk("lan-director", "DIRECTOR.", 1, 1),
    mk("lan-dj-foxy-b", "DJ FOXY B", 1, 1),
    mk("lan-wu-tsu", "WU-TSU", 1, 1),
    mk("lan-aminal", "AMINAL", 2, 1),
    mk("lan-kuan", "KUAN.", 2, 1),
    mk("lan-project-0mn1", "PROJECT 0MN1", 2, 1),
    // The rest of the locals. No source ties these names to a profile, so
    // nothing is looked up by name for them (nameLookupHeld). "namesake" keeps
    // that hold to this festival: our records already have an act by that name
    // (most of them from earlier Lights All Night editions).
    mk("lan-chambers", "CHAMBERS", 1, 1, true),
    mk("lan-chris-schambacher-b2b-roy-montez-wed", "CHRIS SCHAMBACHER B2B ROY MONTEZ", 1, 1, "namesake"),
    mk("lan-jensen-truly", "JENSEN TRULY", 1, 1, true),
    mk("lan-jessi-kru", "JESSI KRU", 1, 1, true),
    mk("lan-lazy-k", "LAZY K", 1, 1, "namesake"),
    mk("lan-nullpvth-b2b-kitty-trigger", "NULLPVTH B2B KITTY TRIGGER", 1, 1, true),
    mk("lan-prestus", "PRESTUS", 1, 1, true),
    mk("lan-arkiin", "ARKIIN", 2, 1, "namesake"),
    mk("lan-chris-schambacher-b2b-roy-montez-thu", "CHRIS SCHAMBACHER B2B ROY MONTEZ", 2, 1, "namesake"),
    mk("lan-dem1god", "DEM1GOD", 2, 1, "namesake"),
    mk("lan-destroyah", "DESTROYAH", 2, 1, "namesake"),
    mk("lan-digital-ghost", "DIGITAL GHOST", 2, 1, true),
    mk("lan-gamma", "GAMMA", 2, 1, "namesake"),
    mk("lan-korgi", "KORGI", 2, 1, true),
    mk("lan-nabe", "NABE", 2, 1, true),
    mk("lan-skvlez", "SKVLEZ", 2, 1, true),
    mk("lan-talix", "TALIX", 2, 1, true),
    mk("lan-totto", "TOTTO", 2, 1, true),
  ];

  const CONFIG = {
    id: "lights-all-night-2026",
    hours: { label: "Event", open: "18:00", close: "02:00", daily: true, url: "https://lightsallnight.com/guide", dated: "Lights All Night 2026 is underway! Meet us under the lights and join us December 30th & 31st", observedAt: "2026-12-26" },
    lineupSource: { url: "https://lightsallnight.com/lineup", observedAt: "2026-12-26", official: true },
    name: "Lights All Night 2026",
    shortName: "LAN",
    brand: "Lights All Night",
    tagline: "Two nights into the new year in Dallas",
    location: "Fair Park · Dallas, TX",
    locationShort: "Fair Park",
    dates: "Dec 30–31, 2026",
    year: 2026,
    // Night Print accent not measured yet: the site's stylesheet has not been
    // read. accent null means a neutral print until it is sourced.
    print: { accent: null, source: { url: "https://lightsallnight.com/", observedAt: "2026-11-10" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    // Eventim's wl. pages open only with the organizer's own afflky key, as its
    // site links them; without it the page says the event does not exist.
    officialEvent: {
      website: "https://lightsallnight.com/",
      tickets: "https://wl.eventim.us/event/Lights-All-Night-2026/696830?afflky=LightsAllNight",
      observedAt: "2026-12-24",
    },
    startMs: Date.UTC(2026, 11, 31, 0, 0, 0),  // Dec 30 18:00 CST (gates)
    endMs: Date.UTC(2027, 0, 1, 8, 0, 0),      // Jan 1 02:00 CST (end of night 2)
    tz: "America/Chicago",
    tzAbbr: "CST",
    utcOffsetHours: -6,
    // Nights as the organizer's poster prints them (see SOURCE lineup).
    dayDates: {
      1: { y: 2026, m: 11, d: 30, name: "Wednesday", short: "WED",
           midnightUtc: Date.UTC(2026, 11, 30, 6, 0, 0) },
      2: { y: 2026, m: 11, d: 31, name: "Thursday", short: "NYE",
           midnightUtc: Date.UTC(2026, 11, 31, 6, 0, 0) },
    },
    // Computed (NOAA formula) at the gps point for Dec 30 and Dec 31, 2026.
    sunTimes: { 1: { rise: "07:29", set: "17:29" }, 2: { rise: "07:29", set: "17:30" } },
    gps: { lat: 32.78194, lng: -96.76556, onSiteRadiusMi: 0.5 },
    venue: {
      name: "Fair Park",
      address: "3809 Grand Ave, Dallas, TX 75210",
      terrain: "historic fairground — indoor halls, paved plazas and lots",
    },
    weatherEndpoint: "https://api.weather.gov/points/32.7819,-96.7656",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    policies: { minimumAge: 18, alcoholAge: 21 },
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["lights-all-night-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: true, accent: "#f59e0b", emoji: "🎇", region: "North America" },
  };
})();
