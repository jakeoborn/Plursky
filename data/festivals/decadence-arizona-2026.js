// ═══════════════════════════════════════════════════════════════════════
// DECADENCE ARIZONA 2026 — Phoenix Raceway · Avondale, AZ
// Dec 30–31, 2026. Relentless Beats.
// ═══════════════════════════════════════════════════════════════════════
// SOURCE set times + stages: decadencearizona.com/schedule, read 2026-12-24:
// 99 sets on seven stages, each with a start and an end. The page's schedule
// data and its per-set structured data agree on all 99. The site marks the
// schedule "Subject to change". Its stage names match the organizer's 2026
// site map; that map is an illustration with no scale, so stages carry no
// positions here and the app shows the real street map.
//
// SOURCE lineup + day split: decadencearizona.com/lineup, read 2026-11-11 —
// "Dec 30–31 · 2026 · Phoenix Raceway". Day 1 lists 16 billed acts plus 3
// support acts, Day 2 lists 18 plus 2 support: 39 rows, each kept exactly as
// printed ("Wankdat (Crankdat + Wooli)", "Disclosure (DJ Set)", "Bunt.").
// Support acts are on the official lineup, so they are rows here too.
// RE-READ 2026-12-13: the same 39 with the same days. "Braydon Terzo"
// is printed that way since; no source ties the act to Nocturnal Wonderland
// 2026's, so the billing stays apart from that record.
// The same read added the page's 60 "Locals & Special Guests". The schedule
// bills all 60, so all are here as printed there ("GRLS CRY", earlier "Girls
// Cry"). Acts no source ties to a profile are marked unlinked: name, stage
// and time, and no borrowed photo.
//
// SOURCE hours, age, re-entry: decadencearizona.com/faq, read 2026-11-11 —
// "Doors open at 6:00PM each day ... The event ends at 3:00 AM on each
// night", "Decadence Arizona is strictly 18+", "Re-entry is not permitted in
// the same day". The page names no separate drinking age, so none is set.
//
// SOURCE gps + address: en.wikipedia.org/wiki/Phoenix_Raceway, read
// 2026-11-10 — 33.374750, -112.311150; 7602 Jimmie Johnson Drive, Avondale,
// AZ 85323. NOT MEASURED: venue footprint (OSM lookups are refused by this
// build environment's proxy), so the map is real tiles around the point.
// sunTimes are COMPUTED (NOAA formula, zenith 90.833°, UTC-7; Arizona keeps
// no DST). Re-check against a lookup before the flip.
//
// Night Print accent not set: the site's theme-color is #0c0420, a near-black
// background, not a chromatic brand accent. Read the site CSS at the flip.
(function () {
  "use strict";

  // Names as the organizer's schedule and site map print them. The two Quiet
  // Quarters channels are one silent disco with a schedule each.
  const STAGES = [
    { id: "grand-palace", name: "Grand Palace", short: "PALACE", color: "#EC4899", size: 1 },
    { id: "royal-ballroom", name: "Royal Ballroom", short: "BALLROOM", color: "#22D3EE", size: 1 },
    { id: "conservatory", name: "The Conservatory", short: "CONSERV", color: "#A855F7", size: 1 },
    { id: "playhouse", name: "The Playhouse", short: "PLAYHOUSE", color: "#F59E0B", size: 1 },
    { id: "quiet-1", name: "Quiet Quarters: Channel 1", short: "QUIET 1", color: "#60A5FA", size: 1 },
    { id: "quiet-2", name: "Quiet Quarters: Channel 2", short: "QUIET 2", color: "#F87171", size: 1 },
    { id: "bazaar", name: "The Bazaar", short: "BAZAAR", color: "#34D399", size: 1 },
  ];
  const AMENITIES = [];
  const SCHEDULE = {
    // SCHEDULE:BEGIN decadence-arizona-2026
    // source: https://decadencearizona.com/schedule · imported 2026-12-24 · 99 of 99 acts
    "daz-donk": ["grand-palace", "18:00", "19:00"],  // DONK
    "daz-a-hundred-drums-b2b-zen-selekta": ["grand-palace", "19:05", "20:05"],  // A Hundred Drums B2B Zen Selekta
    "daz-gorgon-city": ["grand-palace", "20:10", "21:25"],  // Gorgon City
    "daz-roz": ["grand-palace", "21:30", "22:45"],  // RØZ
    "daz-chris-lake": ["grand-palace", "22:50", "00:05"],  // Chris Lake
    "daz-i-hate-models": ["grand-palace", "00:10", "01:40"],  // I Hate Models
    "daz-wankdat": ["grand-palace", "01:45", "03:00"],  // Wankdat (Crankdat + Wooli)
    "daz-zuze": ["royal-ballroom", "18:00", "19:00"],  // ZUZE
    "daz-azzecca": ["royal-ballroom", "19:05", "20:20"],  // Azzecca
    "daz-coone": ["royal-ballroom", "20:25", "21:40"],  // Coone
    "daz-masquerade": ["royal-ballroom", "21:45", "23:00"],  // Masquerade
    "daz-slander": ["royal-ballroom", "23:05", "00:20"],  // Slander
    "daz-polo-and-pan": ["royal-ballroom", "00:25", "01:40"],  // Polo & Pan
    "daz-eli-brown": ["royal-ballroom", "01:45", "03:00"],  // Eli Brown
    "daz-cece": ["conservatory", "18:00", "19:00"],  // CECE
    "daz-ruze": ["conservatory", "19:00", "21:00"],  // Ruze
    "daz-tommy-phillips": ["conservatory", "21:00", "23:00"],  // Tommy Phillips
    "daz-sosa": ["conservatory", "23:00", "01:00"],  // SOSA
    "daz-max-dean-b2b-luke-dean": ["conservatory", "01:00", "03:00"],  // Max Dean B2B Luke Dean
    "daz-finbeatz": ["playhouse", "18:00", "19:00"],  // Finbeatz
    "daz-psytori": ["playhouse", "19:00", "20:00"],  // Psytori
    "daz-chili": ["playhouse", "20:00", "21:00"],  // CHILI
    "daz-sumlite": ["playhouse", "21:00", "22:00"],  // SumLite
    "daz-speckz": ["playhouse", "22:00", "23:00"],  // Speckz
    "daz-southpaw": ["playhouse", "23:00", "00:00"],  // Southpaw
    "daz-spkn": ["playhouse", "00:00", "01:00"],  // SPKN
    "daz-point-zero": ["playhouse", "01:00", "02:00"],  // POINT.ZERO
    "daz-avery-dahl": ["playhouse", "02:00", "03:00"],  // Avery Dahl
    "daz-orchid": ["quiet-1", "18:00", "19:00"],  // Orchid
    "daz-hvllow": ["quiet-1", "19:00", "20:00"],  // HVLLOW
    "daz-cosmix": ["quiet-1", "20:00", "21:00"],  // Cosmix
    "daz-lodezz": ["quiet-1", "21:00", "22:00"],  // Lodezz
    "daz-nyxzara": ["quiet-1", "22:00", "23:00"],  // Nyxzara
    "daz-dark-mark": ["quiet-1", "23:00", "00:00"],  // Dark Mark
    "daz-atlas": ["quiet-1", "00:00", "01:00"],  // Atlas
    "daz-arseniic": ["quiet-1", "01:00", "02:00"],  // ARSENIIC
    "daz-r3nd": ["quiet-1", "02:00", "03:00"],  // R3ND
    "daz-juan-moore": ["quiet-2", "18:00", "19:00"],  // Juan Moore
    "daz-chino-sf": ["quiet-2", "19:00", "20:00"],  // CHINO SF
    "daz-lujan": ["quiet-2", "20:00", "21:00"],  // Lujan
    "daz-ethan-eisner": ["quiet-2", "21:00", "22:00"],  // Ethan Eisner
    "daz-danny-fathom": ["quiet-2", "22:00", "23:00"],  // Danny Fathom
    "daz-dj-freaky-friday": ["quiet-2", "23:00", "00:00"],  // DJ Freaky Friday
    "daz-silent-jay": ["quiet-2", "00:00", "01:00"],  // Silent Jay
    "daz-c808s": ["quiet-2", "01:00", "02:00"],  // c808s
    "daz-moose": ["quiet-2", "02:00", "03:00"],  // Moose
    "daz-posh": ["bazaar", "18:00", "19:30"],  // Posh
    "daz-avitas": ["bazaar", "19:30", "21:00"],  // Avitas
    "daz-migz": ["bazaar", "21:00", "22:30"],  // MIGZ
    "daz-siv": ["bazaar", "22:30", "00:00"],  // SIV
    "daz-karyme": ["bazaar", "00:00", "01:30"],  // Karyme
    "daz-mcwhite": ["bazaar", "01:30", "03:00"],  // McWhite
    "daz-randy-perez": ["grand-palace", "18:00", "18:45"],  // Randy Perez
    "daz-ero808": ["grand-palace", "18:50", "19:50"],  // Ero808
    "daz-starjunk95": ["grand-palace", "19:55", "21:10"],  // Starjunk95
    "daz-steve-aoki": ["grand-palace", "21:15", "22:15"],  // Steve Aoki
    "daz-bunt": ["grand-palace", "22:20", "23:35"],  // Bunt.
    "daz-disclosure-dj-set": ["grand-palace", "23:40", "00:40"],  // Disclosure (DJ Set)
    "daz-isoxo": ["grand-palace", "00:45", "01:45"],  // ISOxo
    "daz-levity": ["grand-palace", "01:50", "03:00"],  // Levity
    "daz-felix-mun": ["royal-ballroom", "18:00", "19:00"],  // Felix Mün
    "daz-jkyl-and-hyde": ["royal-ballroom", "19:05", "20:20"],  // Jkyl & Hyde
    "daz-lyny": ["royal-ballroom", "20:25", "21:40"],  // LYNY
    "daz-daily-bread": ["royal-ballroom", "21:45", "23:00"],  // daily bread
    "daz-zomboy": ["royal-ballroom", "23:05", "00:20"],  // Zomboy
    "daz-kettama": ["royal-ballroom", "00:25", "01:40"],  // KETTAMA
    "daz-beltran": ["royal-ballroom", "01:45", "03:00"],  // Beltran
    "daz-brayden-terzo": ["conservatory", "18:00", "19:00"],  // Braydon Terzo
    "daz-mellizos": ["conservatory", "19:00", "21:00"],  // Mellizos
    "daz-roddy-lima": ["conservatory", "21:00", "23:00"],  // Roddy Lima
    "daz-patrick-topping": ["conservatory", "23:00", "00:30"],  // Patrick Topping
    "daz-beauz": ["conservatory", "00:30", "02:00"],  // Beauz
    "daz-mogul": ["playhouse", "18:00", "19:00"],  // Mogul
    "daz-nurse": ["playhouse", "19:00", "20:00"],  // Nurse
    "daz-no-strings": ["playhouse", "20:00", "21:00"],  // No Strings
    "daz-valencias-field-trip": ["playhouse", "21:00", "22:00"],  // Valencia’s Field Trip
    "daz-dono-smith": ["playhouse", "22:00", "23:30"],  // Dono Smith
    "daz-offlift": ["playhouse", "00:30", "02:00"],  // OFFLIFT
    "daz-kvolx": ["playhouse", "02:00", "03:00"],  // KVOLX
    "daz-slabz": ["quiet-1", "18:00", "19:00"],  // Slabz
    "daz-symbreon": ["quiet-1", "19:00", "20:00"],  // Symbreon
    "daz-gidorah": ["quiet-1", "20:00", "21:00"],  // Gidorah
    "daz-dirty-mind-tricks": ["quiet-1", "21:00", "22:00"],  // Dirty Mind Tricks
    "daz-bmarz": ["quiet-1", "22:00", "23:30"],  // Bmarz
    "daz-nprogress": ["quiet-1", "00:30", "02:00"],  // Nprogress
    "daz-vani": ["quiet-1", "02:00", "03:00"],  // Vâni
    "daz-knuuklz": ["quiet-2", "18:00", "19:00"],  // Knuuklz
    "daz-bpm": ["quiet-2", "19:00", "20:00"],  // BPM
    "daz-james-v": ["quiet-2", "20:00", "21:00"],  // James V.
    "daz-who": ["quiet-2", "21:00", "22:00"],  // WHO?
    "daz-girls-cry": ["quiet-2", "22:00", "23:30"],  // GRLS CRY
    "daz-izzy-neutron": ["quiet-2", "00:30", "02:00"],  // IZZY NEUTRON
    "daz-bedroom-archives": ["quiet-2", "02:00", "03:00"],  // Bedroom Archives
    "daz-lilian": ["bazaar", "18:00", "19:30"],  // Lilian
    "daz-cafe-caderas": ["bazaar", "19:30", "21:00"],  // Cafe Caderas
    "daz-nikita-rising": ["bazaar", "21:00", "22:30"],  // Nikita Rising
    "daz-secktr": ["bazaar", "22:30", "23:30"],  // SECKTR
    "daz-diego-us": ["bazaar", "00:30", "01:30"],  // DIEGO (US)
    "daz-carmona": ["bazaar", "01:30", "03:00"],  // Carmona
    // SCHEDULE:END
  };
  const scheduled = act => {
    const s = SCHEDULE[act.id];
    if (!s) return act;
    const { provisional, ...rest } = act;
    return { ...rest, stage: s[0], start: s[1], end: s[2], day: s[3] ?? act.day,
      bio: "Playing Decadence Arizona 2026." };
  };
  const mk = (id, name, day, unlinked) => scheduled({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #e879f9, #0c0420)",
    bio: "Playing Decadence Arizona 2026 on " +
         (day === 1 ? "December 30" : "December 31") +
         ". Stage and set time are released the week of the event.",
    provisional: true,
    ...(unlinked ? { unlinked } : {}),
  });
  // The page's third section, "Locals & Special Guests" (60, each tile with
  // its day), read 2026-12-13. Tier 1 (the app's "opener" band): billed
  // below the 34 headliners and 5 support acts, which stay tier 2.
  const mkLocal = (id, name, day, unlinked) => ({ ...mk(id, name, day, unlinked), tier: 1 });

  const ARTISTS = [
    // ── Dec 30 (day 1) ── 16 billed + 3 support
    mk("daz-a-hundred-drums-b2b-zen-selekta", "A Hundred Drums B2B Zen Selekta", 1),
    mk("daz-azzecca", "Azzecca", 1),
    mk("daz-chris-lake", "Chris Lake", 1),
    mk("daz-coone", "Coone", 1),
    mk("daz-eli-brown", "Eli Brown", 1),
    mk("daz-gorgon-city", "Gorgon City", 1),
    mk("daz-i-hate-models", "I Hate Models", 1),
    mk("daz-masquerade", "Masquerade", 1),
    mk("daz-max-dean-b2b-luke-dean", "Max Dean B2B Luke Dean", 1),
    mk("daz-polo-and-pan", "Polo & Pan", 1),
    mk("daz-roz", "RØZ", 1),
    mk("daz-ruze", "Ruze", 1),
    mk("daz-slander", "Slander", 1),
    mk("daz-sosa", "SOSA", 1),
    mk("daz-tommy-phillips", "Tommy Phillips", 1),
    mk("daz-wankdat", "Wankdat (Crankdat + Wooli)", 1),
    mk("daz-cece", "CECE", 1),
    mk("daz-donk", "DONK", 1),
    mk("daz-zuze", "ZUZE", 1),

    // ── Dec 31 (day 2) ── 18 billed + 2 support
    mk("daz-beauz", "Beauz", 2),
    mk("daz-beltran", "Beltran", 2),
    mk("daz-brayden-terzo", "Braydon Terzo", 2, "namesake"),
    mk("daz-bunt", "Bunt.", 2),
    mk("daz-daily-bread", "daily bread", 2),
    mk("daz-disclosure-dj-set", "Disclosure (DJ Set)", 2),
    mk("daz-ero808", "Ero808", 2),
    mk("daz-isoxo", "ISOxo", 2),
    mk("daz-jkyl-and-hyde", "Jkyl & Hyde", 2),
    mk("daz-kettama", "KETTAMA", 2),
    mk("daz-levity", "Levity", 2),
    mk("daz-lyny", "LYNY", 2),
    mk("daz-mellizos", "Mellizos", 2),
    mk("daz-patrick-topping", "Patrick Topping", 2),
    mk("daz-roddy-lima", "Roddy Lima", 2),
    mk("daz-starjunk95", "Starjunk95", 2),
    mk("daz-steve-aoki", "Steve Aoki", 2),
    mk("daz-zomboy", "Zomboy", 2),
    mk("daz-felix-mun", "Felix Mün", 2),
    mk("daz-randy-perez", "Randy Perez", 2),
    // Locals & Special Guests, Day 1 (December 30), in page order.
    mkLocal("daz-point-zero", "POINT.ZERO", 1),
    mkLocal("daz-sumlite", "SumLite", 1),
    mkLocal("daz-lodezz", "Lodezz", 1),
    mkLocal("daz-dj-freaky-friday", "DJ Freaky Friday", 1),
    mkLocal("daz-chino-sf", "CHINO SF", 1),
    mkLocal("daz-mcwhite", "McWhite", 1),
    // The rest of Day 1, in schedule order. No source ties these names to a
    // profile, so nothing is looked up by name for them (nameLookupHeld).
    // "namesake" keeps that hold to this festival: our records already have an
    // act by that name (ten of them from earlier Decadence Arizona editions).
    mkLocal("daz-finbeatz", "Finbeatz", 1, true),
    mkLocal("daz-psytori", "Psytori", 1, true),
    mkLocal("daz-chili", "CHILI", 1, true),
    mkLocal("daz-speckz", "Speckz", 1, true),
    mkLocal("daz-southpaw", "Southpaw", 1, "namesake"),
    mkLocal("daz-spkn", "SPKN", 1, true),
    mkLocal("daz-avery-dahl", "Avery Dahl", 1, "namesake"),
    mkLocal("daz-orchid", "Orchid", 1, true),
    mkLocal("daz-hvllow", "HVLLOW", 1, true),
    mkLocal("daz-cosmix", "Cosmix", 1, true),
    mkLocal("daz-nyxzara", "Nyxzara", 1, true),
    mkLocal("daz-dark-mark", "Dark Mark", 1, "namesake"),
    mkLocal("daz-atlas", "Atlas", 1, true),
    mkLocal("daz-arseniic", "ARSENIIC", 1, true),
    mkLocal("daz-r3nd", "R3ND", 1, true),
    mkLocal("daz-juan-moore", "Juan Moore", 1, true),
    mkLocal("daz-lujan", "Lujan", 1, "namesake"),
    mkLocal("daz-ethan-eisner", "Ethan Eisner", 1, "namesake"),
    mkLocal("daz-danny-fathom", "Danny Fathom", 1, true),
    mkLocal("daz-silent-jay", "Silent Jay", 1, "namesake"),
    mkLocal("daz-c808s", "c808s", 1, true),
    mkLocal("daz-moose", "Moose", 1, true),
    mkLocal("daz-posh", "Posh", 1, "namesake"),
    mkLocal("daz-avitas", "Avitas", 1, "namesake"),
    mkLocal("daz-migz", "MIGZ", 1, "namesake"),
    mkLocal("daz-siv", "SIV", 1, true),
    mkLocal("daz-karyme", "Karyme", 1, true),
    // Locals & Special Guests, Day 2 (December 31), in page order.
    mkLocal("daz-dono-smith", "Dono Smith", 2),
    mkLocal("daz-valencias-field-trip", "Valencia’s Field Trip", 2),
    mkLocal("daz-nurse", "Nurse", 2),
    mkLocal("daz-vani", "Vâni", 2),
    mkLocal("daz-dirty-mind-tricks", "Dirty Mind Tricks", 2),
    mkLocal("daz-symbreon", "Symbreon", 2),
    mkLocal("daz-slabz", "Slabz", 2),
    mkLocal("daz-bedroom-archives", "Bedroom Archives", 2),
    mkLocal("daz-girls-cry", "GRLS CRY", 2, true),
    mkLocal("daz-secktr", "SECKTR", 2),
    // The rest of Day 2, in schedule order, held the same way.
    mkLocal("daz-mogul", "Mogul", 2, true),
    mkLocal("daz-no-strings", "No Strings", 2, true),
    mkLocal("daz-offlift", "OFFLIFT", 2, true),
    mkLocal("daz-kvolx", "KVOLX", 2, true),
    mkLocal("daz-gidorah", "Gidorah", 2, true),
    mkLocal("daz-bmarz", "Bmarz", 2, true),
    mkLocal("daz-nprogress", "Nprogress", 2, true),
    mkLocal("daz-knuuklz", "Knuuklz", 2, true),
    mkLocal("daz-bpm", "BPM", 2, true),
    mkLocal("daz-james-v", "James V.", 2, true),
    mkLocal("daz-who", "WHO?", 2, true),
    mkLocal("daz-izzy-neutron", "IZZY NEUTRON", 2, "namesake"),
    mkLocal("daz-lilian", "Lilian", 2, true),
    mkLocal("daz-cafe-caderas", "Cafe Caderas", 2, "namesake"),
    mkLocal("daz-nikita-rising", "Nikita Rising", 2, "namesake"),
    mkLocal("daz-diego-us", "DIEGO (US)", 2, true),
    mkLocal("daz-carmona", "Carmona", 2, true),
  ];

  const CONFIG = {
    id: "decadence-arizona-2026",
    scheduleSource: { url: "https://decadencearizona.com/schedule", observedAt: "2026-12-24", official: true },
    lineupSource: { url: "https://decadencearizona.com/lineup", observedAt: "2026-12-13", official: true },
    name: "Decadence Arizona 2026",
    shortName: "Decadence AZ",
    brand: "Decadence Arizona",
    tagline: "Two nights in the desert to close out the year",
    location: "Phoenix Raceway · Avondale, AZ",
    locationShort: "Phoenix Raceway",
    dates: "Dec 30–31, 2026",
    year: 2026,
    print: { accent: null, source: { url: "https://decadencearizona.com/", observedAt: "2026-11-11" }, note: "Not measured yet; the theme-color meta is a near-black background, so read the site's own CSS before setting a first-party colour." },
    officialEvent: {
      website: "https://decadencearizona.com/",
      tickets: "https://tixr.com/e/182815",
      observedAt: "2026-11-11",
    },
    // Arizona is MST (UTC-7) all year. Hours are published (FAQ, see header).
    startMs: Date.UTC(2026, 11, 31, 1, 0, 0),  // Dec 30 18:00 MST, doors
    endMs: Date.UTC(2027, 0, 1, 10, 0, 0),     // Jan 1 03:00 MST, end of night 2
    tz: "America/Phoenix",
    tzAbbr: "MST",
    utcOffsetHours: -7,
    dayDates: {
      1: { y: 2026, m: 11, d: 30, name: "Wednesday", short: "WED",
           midnightUtc: Date.UTC(2026, 11, 30, 7, 0, 0) },
      2: { y: 2026, m: 11, d: 31, name: "Thursday", short: "NYE",
           midnightUtc: Date.UTC(2026, 11, 31, 7, 0, 0) },
    },
    // Computed (NOAA formula) at the gps point, MST.
    sunTimes: {
      1: { rise: "07:32", set: "17:30" },
      2: { rise: "07:33", set: "17:31" },
    },
    gps: { lat: 33.37475, lng: -112.31115, onSiteRadiusMi: 0.6 },
    venue: {
      name: "Phoenix Raceway",
      address: "7602 Jimmie Johnson Drive, Avondale, AZ 85323",
      terrain: "motor raceway — infield, paved lots and grandstand areas",
    },
    weatherEndpoint: "https://api.weather.gov/points/33.3748,-112.3112",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    policies: { minimumAge: 18, reentry: false },
  };

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["decadence-arizona-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    registry: { available: true, scheduleTBA: false, accent: "#e879f9", emoji: "🏜️", region: "North America" },
  };
})();
