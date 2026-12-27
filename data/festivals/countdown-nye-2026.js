// ═══════════════════════════════════════════════════════════════════════
// COUNTDOWN NYE 2026 — NOS Events Center · San Bernardino, CA
// Dec 31, 2026–Jan 1, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP + NIGHT SPLIT. The official lineup page names the artists and the
// night each plays and, since December 2026, its stage. No set times or 2026
// site map are published. Those gaps stay empty rather than guessed.
//
// SOURCE poster (the record until 2026-11-08), embedded on
// countdownnye.com/, uploaded 2026-09-21:
// https://d3vhc53cl8e8km.cloudfront.net/hello-staging/wp-content/uploads/sites/59/2026/09/21114928/lineup.png
// Parsed and visually checked 2026-09-21: 71 billed rows. Collaboration,
// project and takeover text is preserved as one billing exactly as printed.
//
// SOURCE night split, now the source of record for the rows:
// countdownnye.com/lineup/ "By Day", re-read 2026-11-08. The stale "2025
// LINEUP" heading seen on 2026-09-21 is gone. It lists 70 acts:
// "Thursday, December 31" 35 and "Friday, January 01" 35, with no act on
// both nights. Thursday Dec 31 + Friday Jan 1 is this edition's calendar.
// Lane ruling 2026-11-08: the official page wins where it differs from the
// poster. Against the 71 poster rows that means:
//   + Of The Trees (Jan 1), on the page but not the poster;
//   - Bassrush Experience and Insomniac Records Takeover, poster billings
//     the page lists on neither night (kept in git history, not deleted data);
//   spelling as the page prints it: S.Y.N (Svdden Death, yvm3, NIMDA); SINCERA.
// The page keeps the poster's B2B billings (HEYZ B2B Tynan, LYNY B2B
// Peekaboo, Mija B2B sim0ne) as single rows.
//
// SOURCE dates + venue: countdownnye.com/ and Insomniac's official event page,
// read 2026-09-21 — Dec 31 + Jan 1, 2027, San Bernardino; official homepage
// names NOS Events Center. Official April announcement confirms two days,
// five covered stages and 75+ individual artists. The poster's 71 billings can
// contain multiple artists, so those counts do not conflict.
// SOURCE hours + age: countdownnye.com/hours-and-info/, read 2026-09-21 —
// NOS Events Center, 689 S E St., 4 PM–2 AM, 18+ entry and 21+ alcohol. That
// page's dated block reads "Thursday, December 31, 2025 + Friday, January 1"
// (re-read 2026-09-24). The weekday fits 2026 but the year says 2025, so the
// block was not provably this edition's (lane ruling 2026-09-24: no hours field
// until it is). RE-READ 2026-12-26: it now reads "Thursday, December 31, 2026 +
// Friday, January 1, 2027", Festival Hours 4:00pm – 2:00am, so the hours ship.
// SOURCE venue geometry: OpenStreetMap way 563078901, legal name "National
// Orange Show & Event Center". The same surveyed venue data already used by
// Escape 2026 is reused here; no festival layout is inferred from it.
// RE-READ 2026-12-17 (countdownnye.com/lineup/, cache-busted): 79 acts,
// "Thursday, December 31" 41 and "Friday, January 01" 38, none on both
// nights. All 69 rows here sit on the night the page gives them. New on the
// page: Awsumo, Baauer, Cardo, CHVPMAN, ELLA, JRuiz, Lyøn, NAR, Ronald,
// Valentina Soto. Added: Baauer (the registry's Baauer, billed at Countdown
// NYE 2016) and Lyøn (no artist record, no exact-name Spotify artist).
// The other eight were held because nothing ties these names to the profile
// the app would show. RE-READ 2026-12-26: the page still bills all eight, so
// they are listed as printed and marked unlinked: name and night, and no
// borrowed photo. NAR is a "namesake": III Points 2019 bills another Nar.
// The page now also lists acts by stage.
// RE-READ 2026-12-27 (cache-busted, twice): 79 acts, each on a night and a
// stage. NICK ROSE is new and "Discovery Project" is gone: it has the night and
// stage that slot had (Thursday, The Mothership), so the slot's row became this act's.
// 33 Below is still on neither list and its bio says so.
// RE-READ 2026-12-19 (cache-busted): the same 10 new names and 33 Below
// still absent; nothing else changed since Dec 17.
//
// NOT PUBLISHED: set times, stage positions and the 2026 map (/map/ still
// shows 2025's). Every act sits on its night and stage, untimed.
// The app uses real basemap tiles and the surveyed venue footprint.
(function () {
  "use strict";

  // Names as the lineup page's "By Stage" headings print them. The page gives
  // no positions, so stages carry none.
  const STAGES = [
    { id: "mothership", name: "The Mothership", short: "MOTHERSHIP", color: "#A78BFA", size: 1 },
    { id: "nebula", name: "Nebula", short: "NEBULA", color: "#F472B6", size: 1 },
    { id: "area51", name: "Area 51", short: "AREA 51", color: "#4ADE80", size: 1 },
    { id: "twilight", name: "Twilight Zone", short: "TWILIGHT", color: "#60A5FA", size: 1 },
    { id: "beatbox", name: "Beatbox Stage", short: "BEATBOX", color: "#FBBF24", size: 1,
      desc: "Also lists ECCHI.MP4, ESSE, Jev, Kelland and SINCERA" },
  ];
  const AMENITIES = [];
  // Stage per act from countdownnye.com/lineup/ "By Stage", read 2026-12-27:
  // 79 acts. Five are listed on two stages. An act holds one stage here, so
  // the first one is used and the bio names both, until set times say when
  // each one plays where.
  const STAGE_OF = {
    "cdny-acraze": ["nebula"],
    "cdny-ahee": ["area51"],
    "cdny-alesso": ["mothership"],
    "cdny-archie-hamilton": ["twilight"],
    "cdny-arlo": ["mothership"],
    "cdny-awsumo": ["beatbox"],
    "cdny-aych": ["area51"],
    "cdny-baauer": ["nebula"],
    "cdny-blaise-bracic": ["twilight"],
    "cdny-borne": ["nebula"],
    "cdny-brandon": ["nebula"],
    "cdny-bunt": ["mothership"],
    "cdny-bushbaby": ["twilight"],
    "cdny-cardo": ["beatbox"],
    "cdny-chozen": ["area51"],
    "cdny-chvpman": ["beatbox"],
    "cdny-crumb-pit": ["area51"],
    "cdny-deathpact": ["area51"],
    "cdny-dj-diesel": ["area51"],
    "cdny-dj-guestlist": ["twilight"],
    "cdny-dj-snake": ["mothership"],
    "cdny-dmina": ["twilight"],
    "cdny-ecchi-mp4": ["nebula", "beatbox"],
    "cdny-ella": ["beatbox"],
    "cdny-esse": ["nebula", "beatbox"],
    "cdny-flosstradamus": ["nebula"],
    "cdny-ghengar": ["area51"],
    "cdny-gordo": ["mothership"],
    "cdny-gorillat": ["area51"],
    "cdny-gravedgr": ["twilight"],
    "cdny-green-matter": ["area51"],
    "cdny-heyz-b2b-tynan": ["area51"],
    "cdny-hills": ["nebula"],
    "cdny-hol": ["area51"],
    "cdny-jaden-bojsen": ["nebula"],
    "cdny-james-hype": ["mothership"],
    "cdny-jessica-audiffred": ["area51"],
    "cdny-jev": ["mothership", "beatbox"],
    "cdny-joshwa": ["twilight"],
    "cdny-jruiz": ["beatbox"],
    "cdny-kelland": ["mothership", "beatbox"],
    "cdny-khrome": ["twilight"],
    "cdny-kloud": ["twilight"],
    "cdny-lavern": ["mothership"],
    "cdny-loud-luxury": ["mothership"],
    "cdny-lucky": ["area51"],
    "cdny-lyny-b2b-peekaboo": ["area51"],
    "cdny-lyon": ["beatbox"],
    "cdny-madvktm": ["area51"],
    "cdny-marshmello": ["mothership"],
    "cdny-matroda": ["nebula"],
    "cdny-mija-b2b-sim0ne": ["twilight"],
    "cdny-nar": ["beatbox"],
    "cdny-nghtmre": ["nebula"],
    "cdny-nick-rose": ["mothership"],
    "cdny-noise-mafia": ["twilight"],
    "cdny-of-the-trees": ["area51"],
    "cdny-oliver-heldens": ["nebula"],
    "cdny-r3hab": ["mothership"],
    "cdny-ranger-trucco": ["twilight"],
    "cdny-rinzen": ["nebula"],
    "cdny-ronald": ["beatbox"],
    "cdny-rz": ["mothership"],
    "cdny-s-y-n-svdden-death-yvm3-nimda": ["area51"],
    "cdny-seven-lions": ["nebula"],
    "cdny-sincera": ["twilight", "beatbox"],
    "cdny-skilah": ["mothership"],
    "cdny-smoakland": ["area51"],
    "cdny-space-laces": ["area51"],
    "cdny-subtronics": ["mothership"],
    "cdny-taiki-nulight": ["nebula"],
    "cdny-tchami": ["mothership"],
    "cdny-tobehonest": ["twilight"],
    "cdny-tokimonsta": ["nebula"],
    "cdny-troyboi": ["nebula"],
    "cdny-valentina-soto": ["beatbox"],
    "cdny-walker-and-royce": ["nebula"],
    "cdny-wax-motif": ["mothership"],
    "cdny-zingara": ["area51"],
  };
  const stageNames = ids => STAGES.filter(s => ids.includes(s.id)).map(s => s.name).join(" and ");
  const SCHEDULE = {};
  const scheduled = act => {
    const s = SCHEDULE[act.id];
    if (!s) return act;
    const { provisional, ...rest } = act;
    return { ...rest, stage: s[0], start: s[1], end: s[2], day: s[3] ?? act.day,
      bio: "Playing Countdown NYE 2026." };
  };
  const mk = (id, name, day, unlinked) => scheduled({
    id, name, genre: "—", country: "—",
    stage: (STAGE_OF[id] || [null])[0], day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #06b6d4, #07031a)",
    bio: STAGE_OF[id]
      ? `Playing Countdown NYE 2026, listed at ${stageNames(STAGE_OF[id])}. Set time is not published yet.`
      : "Playing Countdown NYE 2026 according to its poster. The festival's lineup page did not list this act on December 27, 2026.",
    provisional: true,
    ...(unlinked ? { unlinked } : {}),
  });

  const ARTISTS = [
    // 33 Below: not on the organizer's lineup as of Dec 17, 2026 (neither
    // night nor any stage list). Kept: a name leaving the page is not a
    // cancellation; remove only when the organizer or the act confirms.
    mk("cdny-33-below", "33 Below", 2),
    mk("cdny-acraze", "ACRAZE", 1),
    mk("cdny-ahee", "AHEE", 1),
    mk("cdny-alesso", "Alesso", 2),
    mk("cdny-archie-hamilton", "Archie Hamilton", 2),
    mk("cdny-arlo", "Arlo", 2),
    mk("cdny-aych", "AYCH", 2),
    mk("cdny-baauer", "Baauer", 2),
    mk("cdny-blaise-bracic", "Blaise Bracic", 2),
    mk("cdny-borne", "borne", 2),
    mk("cdny-brandon", "Brandon", 1),
    mk("cdny-bunt", "BUNT.", 2),
    mk("cdny-bushbaby", "Bushbaby", 2),
    mk("cdny-chozen", "CHOZEN", 2),
    mk("cdny-crumb-pit", "Crumb Pit", 1),
    mk("cdny-deathpact", "Deathpact", 1),
    mk("cdny-dj-diesel", "DJ Diesel", 1),
    mk("cdny-dj-guestlist", "DJ Guestlist", 1),
    mk("cdny-dj-snake", "DJ Snake", 1),
    mk("cdny-dmina", "DØMINA", 1),
    mk("cdny-ecchi-mp4", "ECCHI.MP4", 2),
    mk("cdny-esse", "ESSE", 1),
    mk("cdny-flosstradamus", "Flosstradamus", 2),
    mk("cdny-ghengar", "Ghengar", 2),
    mk("cdny-gordo", "Gordo", 2),
    mk("cdny-gorillat", "GorillaT", 2),
    mk("cdny-gravedgr", "GRAVEDGR", 1),
    mk("cdny-green-matter", "Green Matter", 1),
    mk("cdny-heyz-b2b-tynan", "HEYZ B2B Tynan", 2),
    mk("cdny-hills", "Hills", 1),
    mk("cdny-hol", "HOL!", 1),
    mk("cdny-jaden-bojsen", "Jaden Bojsen", 1),
    mk("cdny-james-hype", "James Hype", 1),
    mk("cdny-jessica-audiffred", "Jessica Audiffred", 2),
    mk("cdny-jev", "Jev", 2),
    mk("cdny-joshwa", "Joshwa", 2),
    mk("cdny-kelland", "Kelland", 2),
    mk("cdny-khrome", "KHROME", 1),
    mk("cdny-kloud", "Kloud", 1),
    mk("cdny-lavern", "Lavern", 1),
    mk("cdny-loud-luxury", "Loud Luxury", 2),
    mk("cdny-lucky", "Lucky", 1),
    mk("cdny-lyny-b2b-peekaboo", "LYNY B2B Peekaboo", 2),
    mk("cdny-lyon", "Lyøn", 2),
    mk("cdny-madvktm", "MADVKTM", 2),
    mk("cdny-marshmello", "Marshmello", 2),
    mk("cdny-matroda", "Matroda", 1),
    mk("cdny-mija-b2b-sim0ne", "Mija B2B sim0ne", 1),
    mk("cdny-nghtmre", "NGHTMRE", 2),
    mk("cdny-noise-mafia", "Noise Mafia", 1),
    mk("cdny-of-the-trees", "Of The Trees", 2),
    mk("cdny-oliver-heldens", "Oliver Heldens", 1),
    mk("cdny-r3hab", "R3HAB", 1),
    mk("cdny-ranger-trucco", "Ranger Trucco", 2),
    mk("cdny-rinzen", "Rinzen", 1),
    mk("cdny-rz", "RØZ", 1),
    mk("cdny-seven-lions", "Seven Lions", 2),
    mk("cdny-sincera", "SINCERA", 2),
    mk("cdny-skilah", "Skilah", 1),
    mk("cdny-smoakland", "Smoakland", 1),
    mk("cdny-space-laces", "Space Laces", 2),
    mk("cdny-subtronics", "Subtronics", 1),
    mk("cdny-s-y-n-svdden-death-yvm3-nimda", "S.Y.N (Svdden Death, yvm3, NIMDA)", 1),
    mk("cdny-taiki-nulight", "Taiki Nulight", 2),
    mk("cdny-tchami", "Tchami", 1),
    mk("cdny-tobehonest", "TOBEHONEST", 2),
    mk("cdny-tokimonsta", "TOKiMONSTA", 2),
    mk("cdny-troyboi", "TroyBoi", 2),
    mk("cdny-walker-and-royce", "Walker & Royce", 1),
    mk("cdny-wax-motif", "Wax Motif", 2),
    mk("cdny-zingara", "Zingara", 1),
    // Billed on the lineup page; no source ties these names to a profile, so
    // nothing is looked up by name for them (nameLookupHeld).
    mk("cdny-awsumo", "Awsumo", 1, true),
    mk("cdny-cardo", "Cardo", 1, true),
    mk("cdny-chvpman", "CHVPMAN", 1, true),
    mk("cdny-ella", "ELLA", 1, true),
    mk("cdny-nar", "NAR", 1, "namesake"),
    mk("cdny-nick-rose", "NICK ROSE", 1, true),
    mk("cdny-valentina-soto", "Valentina Soto", 1, true),
    mk("cdny-jruiz", "JRuiz", 2, true),
    mk("cdny-ronald", "Ronald", 2, true),
  ];

  const CONFIG = {
    id: "countdown-nye-2026",
    hours: { label: "Festival", open: "16:00", close: "02:00", daily: true, url: "https://countdownnye.com/guide/hours-and-info/", dated: "Thursday, December 31, 2026 + Friday, January 1, 2027", observedAt: "2026-12-26" },
    // Where the lineup rows came from (the SOURCE note above), as data so the
    // public /f/ page can cite it. observedAt = the date it was read.
    lineupSource: { url: "https://countdownnye.com/lineup/", observedAt: "2026-12-27", official: true },
    name: "Countdown NYE 2026",
    shortName: "Countdown",
    brand: "Countdown",
    tagline: "Five stages into the new year",
    location: "NOS Events Center · San Bernardino, CA",
    locationShort: "NOS Events Center",
    dates: "Dec 31, 2026 – Jan 1, 2027",
    year: 2026,
    // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
    print: { accent: "#6000DF", source: { url: "https://countdownnye.com/wp-content/assets/css/countdown.min.css?ver=2.2.41", observedAt: "2026-10-09", seenAs: "a{color}, .button{background-color}, active nav link, blockquote, .card__category (15 uses)", confidence: "high" }, note: "The per-festival stylesheet of Insomniac's shared 'festival' theme sets every link, primary button and category label to this violet; no theme-color meta." },
    officialEvent: {
      id: 554480,
      url: "https://www.insomniac.com/events/our-world/countdown/",
      website: "https://countdownnye.com/",
      tickets: "https://countdownnye.frontgatetickets.com/",
      observedAt: "2026-09-21",
    },
    startMs: Date.UTC(2027, 0, 1, 0, 0, 0),  // Dec 31 16:00 PST
    endMs: Date.UTC(2027, 0, 2, 10, 0, 0),   // Jan 2 02:00 PST
    tz: "America/Los_Angeles",
    tzAbbr: "PST",
    utcOffsetHours: -8,
    // Night split from countdownnye.com/lineup/ "By Day", read 2026-11-08:
    // 35 acts on Thursday, December 31 and 35 on Friday, January 01.
    // name is the WEEKDAY, as every other festival: the page generator prints
    // "<name[0:3]>, <Mon> <D>" and the app shows it as the night ("gates open
    // Thursday", lineup and map headers, recap). Dates made "Jan, Jan 1".
    // The organizer's headings: "Thursday, December 31", "Friday, January 01".
    dayDates: {
      1: { y: 2026, m: 11, d: 31, name: "Thursday", short: "NYE",
           midnightUtc: Date.UTC(2026, 11, 31, 8, 0, 0) },
      2: { y: 2027, m: 0, d: 1, name: "Friday", short: "FRI",
           midnightUtc: Date.UTC(2027, 0, 1, 8, 0, 0) },
    },
    // api.sunrise-sunset.org at the surveyed venue centroid, read 2026-11-08.
    // Dec 31 and Jan 1 are identical to the minute at both ends.
    sunTimes: { 1: { rise: "06:54", set: "16:50" }, 2: { rise: "06:54", set: "16:50" } },
    gps: { lat: 34.085405, lng: -117.292632, onSiteRadiusMi: 0.5 },
    venue: {
      name: "NOS Events Center",
      address: "689 S. E St, San Bernardino, CA 92408",
      terrain: "flat fairground — paved lots, exhibition halls and grass",
      // The footprint is the festival grounds (the events center grounds the festival fills), so the real map
      // masks everything outside it.
      footprintIsGrounds: true,
      footprint: [
        [34.0919499,-117.2939607],[34.0889253,-117.2939574],[34.0882510,-117.2938318],[34.0880895,-117.2938060],[34.0880485,-117.2938228],[34.0875780,-117.2937319],[34.0872993,-117.2936883],[34.0869375,-117.2936495],[34.0860440,-117.2936557],[34.0860471,-117.2936286],[34.0858136,-117.2936083],[34.0858109,-117.2936386],[34.0855076,-117.2935946],[34.0855014,-117.2923447],[34.0839807,-117.2923422],[34.0837217,-117.2925021],[34.0827894,-117.2924415],[34.0826157,-117.2926259],[34.0825001,-117.2928187],[34.0824426,-117.2929744],[34.0823809,-117.2931736],[34.0823303,-117.2934148],[34.0822738,-117.2937917],[34.0819100,-117.2938239],[34.0815023,-117.2938256],[34.0814870,-117.2937922],[34.0814855,-117.2929290],[34.0814885,-117.2925513],[34.0815218,-117.2925318],[34.0815363,-117.2910087],[34.0815101,-117.2910057],[34.0815159,-117.2907388],[34.0823581,-117.2907465],[34.0823682,-117.2898196],[34.0861679,-117.2898114],[34.0906740,-117.2897916],[34.0916264,-117.2897863],[34.0916275,-117.2904588],[34.0920349,-117.2904585],[34.0920212,-117.2938722],[34.0919499,-117.2939607]
      ],
    },
    weatherEndpoint: "https://api.weather.gov/points/34.0854,-117.2926",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    policies: { minimumAge: 18, alcoholAge: 21 },
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["countdown-nye-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: true, accent: "#60a5fa", emoji: "🎆", region: "North America" },
  };
})();
