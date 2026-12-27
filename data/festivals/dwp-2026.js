// ═══════════════════════════════════════════════════════════════════════
// DJAKARTA WAREHOUSE PROJECT 2026 — JIExpo Kemayoran · Jakarta, Indonesia
// Dec 11–13, 2026. Ismaya.
// ═══════════════════════════════════════════════════════════════════════
// LINEUP-ONLY, OPEN (available: true, scheduleTBA: true; Jake 2026-11-11: switch on the festivals with a full lineup). The festival is
// over. Every act has its night; no page we may read prints the whole timetable
// as text, so stages and set times stay empty.
//
// SOURCE lineup: dwpfest.com/lineup, read 2026-11-11 — "In alphabetical
// order", 25 acts, each kept exactly as printed ("Adnan Veron x HBRP",
// "Axwell B2B Sebastian Ingrosso", "W.w"). Re-read 2026-11-16: 27 acts; the
// page now also lists ALZENA and NENSHIN (page text as served; the site
// uppercases every name in CSS), added in their alphabetical places. RE-READ
// 2026-12-27: the page grew to 66 names. All are here except "Back In The Days"
// and "Give it to me Harder" (party nights; no source gives their night), and
// LTN, which it prints twice, is one row.
// SOURCE nights: eventguide.id 2026/12/11 "Ini Jadwal Lengkapnya" (the acts per
// day) and lineupscout.com/djakarta-warehouse-project (every act per day), read
// 2026-12-27. They agree on every act both list. The official page does not list
// Dipha Barus, nor the VIP Park sets by Bobby Suryadi and Winky Wiryawan:
// eventguide.id and surabayainside.com/48116 both do. eventguide.id calls Syber
// Saturday's stage host. ARTBAT and R3hab are two names on the official page and
// played back to back. lineupscout.com gives a stage and time for 14 acts only,
// too few for a timetable, so none are used.
// Local acts no source ties to a profile are marked unlinked. HRT is a "namesake"
// (Ultra Europe 2026 bills another) and so is TRISTAN:
// Dreamstate SoCal 2025 and Primavera Sound 2027 bill another.
// SOURCE dates: dwpfest.com, read 2026-11-11 — "11 • 12 • 13 DEC 2026
// JAKARTA, INDONESIA".
// SOURCE venue: the official pages name only Jakarta. JIExpo Kemayoran is
// from premiertickets.co's event page, read 2026-11-11 ("at Jakarta
// International Expo (JIExpo) Kemayoran"), and fits the official site's
// travel packages, all at Kemayoran hotels including the Holiday Inn Express
// "Jakarta International Expo". Confirm on an official page before the flip.
// SOURCE gps + address: en.wikipedia.org/wiki/Jakarta_International_Expo,
// read 2026-11-11 — 6.146701°S 106.845681°E; Jalan Benyamin Sueb,
// Pademangan, North Jakarta (the house number was not readable).
// NO HOURS: none published for 2026 (the FAQ still describes the 2025 Bali
// edition). startMs/endMs bound the three calendar days in Jakarta time, not
// doors-to-close. NO AGE POLICY loaded for the same reason.
// NO WEATHER: api.weather.gov covers the US only, so weatherEndpoint is null.
// sunTimes are COMPUTED (NOAA formula, zenith 90.833°, UTC+7).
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
      bio: "Playing DWP 2026." };
  };
  const mk = (id, name, day, unlinked) => scheduled({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #22d3ee, #0a0f1f)",
    bio: "On the Djakarta Warehouse Project 2026 lineup. We have the night, " +
         "not the stage or set time.",
    provisional: true,
    ...(unlinked ? { unlinked } : {}),
  });

  const ARTISTS = [
    mk("dwp-adnan-veron-x-hbrp", "Adnan Veron x HBRP", 2),
    mk("dwp-afrojack", "Afrojack", 3),
    mk("dwp-agents-of-time", "Agents of Time", 1),
    mk("dwp-alok", "Alok", 2),
    mk("dwp-alzena", "ALZENA", 2),
    mk("dwp-angger-dimas", "Angger Dimas", 2),
    mk("dwp-anton-wirjono-b2b-hogi-wirjono", "ANTON WIRJONO B2B HOGI WIRJONO", 3, true),
    mk("dwp-aprilia-sky", "APRILIA SKY", 1, true),
    mk("dwp-aria", "ARIA", 3, true),
    mk("dwp-aristo-b2b-tanner", "ARISTO B2B TANNER", 1, true),
    mk("dwp-artbat", "ARTBAT", 1),
    mk("dwp-axwell-b2b-sebastian-ingrosso", "Axwell B2B Sebastian Ingrosso", 2),
    mk("dwp-bank", "BANK", 3),
    mk("dwp-billy-gillies", "Billy Gillies", 2),
    mk("dwp-bobby-suryadi", "Bobby Suryadi", 2, true),
    mk("dwp-broertjes", "BROERTJES", 3),
    mk("dwp-christina-novelli", "Christina Novelli", 1),
    mk("dwp-cosmic-gate", "Cosmic Gate", 2),
    mk("dwp-deokeyz", "DEOKEYZ", 1),
    mk("dwp-devarra", "DEVARRA", 3),
    mk("dwp-dimension", "Dimension", 1),
    mk("dwp-dimitri-vegas", "Dimitri Vegas", 1),
    mk("dwp-dipha-barus", "Dipha Barus", 2),
    mk("dwp-ditto", "Ditto", 1, true),
    mk("dwp-downey", "Downey", 1, true),
    mk("dwp-east-blake", "EAST BLAKE", 2, true),
    mk("dwp-echobee", "ECHOBEE", 3, true),
    mk("dwp-eli-and-fur", "Eli & Fur", 3),
    mk("dwp-ely-oaks", "Ely Oaks", 2),
    mk("dwp-gil-glaze", "Gil Glaze", 3),
    mk("dwp-gish", "GISH", 2),
    mk("dwp-halo", "HALO", 3),
    mk("dwp-heru", "Heru", 1, true),
    mk("dwp-hrt", "HRT", 3, "namesake"),
    mk("dwp-ian-asher", "Ian Asher", 3),
    mk("dwp-jody-mhr", "JODY MHR", 1),
    mk("dwp-josiah", "Josiah", 2),
    mk("dwp-karty-b2b-yao", "KARTY B2B YAO", 3),
    mk("dwp-kya", "KYA", 3),
    mk("dwp-lilly-palmer", "Lilly Palmer", 3),
    mk("dwp-ltn", "LTN", 1),
    mk("dwp-lyonne", "LYONNE", 3, true),
    mk("dwp-maddix", "Maddix", 2),
    mk("dwp-mandy", "MANDY", 3),
    mk("dwp-marlo", "Marlo", 1),
    mk("dwp-marshall", "MARSHALL", 3, true),
    mk("dwp-mayo", "Mayo", 1, true),
    mk("dwp-mezty-mez", "MEZTY MEZ", 1, true),
    mk("dwp-nathalie", "NATHALIE", 2, true),
    mk("dwp-nenshin", "NENSHIN", 2),
    mk("dwp-nikki-frazetta-b2b-nico-cranxx", "NIKKI FRAZETTA B2B NICO CRANXX", 1),
    mk("dwp-onfaya", "ONFAYA", 1),
    mk("dwp-oschie", "OSCHIE", 1),
    mk("dwp-pixiee", "PIXIEE", 2, true),
    mk("dwp-plastik-funk", "PLASTIK FUNK", 3),
    mk("dwp-r3hab", "R3hab", 1),
    mk("dwp-rey-putra", "REY PUTRA", 1),
    mk("dwp-ride-x-misslee", "RIDE X MISSLEE", 2, true),
    mk("dwp-sihk-b2b-jourdy-cox", "SIHK B2B JOURDY COX", 1),
    mk("dwp-six-pratama-b2b-arief-ayip", "SIX PRATAMA B2B ARIEF AYIP", 2),
    mk("dwp-syber", "Syber", 2),
    mk("dwp-trance-n-dance", "Trance N Dance", 1, true),
    mk("dwp-tristan", "TRISTAN", 3, "namesake"),
    mk("dwp-tye-turner", "Tye Turner", 2),
    mk("dwp-w-w", "W.w", 3),
    mk("dwp-whisnu-santika", "Whisnu Santika", 1),
    mk("dwp-winky-wiryawan", "Winky Wiryawan", 3, true),
  ];

  const CONFIG = {
    id: "dwp-2026",
    lineupSource: { url: "https://dwpfest.com/lineup", observedAt: "2026-12-27", official: true },
    name: "Djakarta Warehouse Project 2026",
    shortName: "DWP",
    brand: "Djakarta Warehouse Project",
    tagline: "Three nights of dance music in Jakarta",
    location: "JIExpo Kemayoran · Jakarta, Indonesia",
    locationShort: "JIExpo Kemayoran",
    dates: "Dec 11–13, 2026",
    year: 2026,
    print: { accent: null, source: { url: "https://dwpfest.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    officialEvent: {
      website: "https://dwpfest.com/",
      observedAt: "2026-11-11",
    },
    // Calendar-day bounds in WIB (UTC+7), not published hours (see header).
    startMs: Date.UTC(2026, 11, 10, 17, 0, 0),  // Dec 11 00:00 WIB
    endMs: Date.UTC(2026, 11, 13, 17, 0, 0),    // Dec 14 00:00 WIB
    tz: "Asia/Jakarta",
    tzAbbr: "WIB",
    utcOffsetHours: 7,
    dayDates: {
      1: { y: 2026, m: 11, d: 11, name: "Friday", short: "FRI",
           midnightUtc: Date.UTC(2026, 11, 10, 17, 0, 0) },
      2: { y: 2026, m: 11, d: 12, name: "Saturday", short: "SAT",
           midnightUtc: Date.UTC(2026, 11, 11, 17, 0, 0) },
      3: { y: 2026, m: 11, d: 13, name: "Sunday", short: "SUN",
           midnightUtc: Date.UTC(2026, 11, 12, 17, 0, 0) },
    },
    // Computed (NOAA formula) at the gps point for Dec 11, 12 and 13.
    sunTimes: { 1: { rise: "05:32", set: "18:00" }, 2: { rise: "05:32", set: "18:00" }, 3: { rise: "05:33", set: "18:01" } },
    gps: { lat: -6.146701, lng: 106.845681, onSiteRadiusMi: 0.4 },
    venue: {
      name: "Jakarta International Expo (JIExpo) Kemayoran",
      address: "Jalan Benyamin Sueb, Pademangan, North Jakarta, Indonesia",
      terrain: "expo grounds on the former Kemayoran Airport site — halls and open lots",
    },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["dwp-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: true, accent: "#22d3ee", emoji: "🌃", region: "Asia" },
  };
})();
