// ═══════════════════════════════════════════════════════════════════════
// VELD MUSIC FESTIVAL 2027 — Downsview Park, Toronto
// Fri Jul 30 – Sun Aug 1, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA) on Jake's word, 2026-12-24:
// add each announced 2027 lineup "and show it in the app". Was a gated preview in data.jsx
// (added 2026-11-27). The billings are official; days, stages, set times,
// hours and a 2027 map are NOT published and none are invented below.
// Switching it on in the app is a flip: its own PR, on Jake's word
// (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// veldmusicfestival.com, read 2026-12-25 in a browser: the homepage's lineup
// is a poster image, "VELD MUSIC FESTIVAL 2027 · JULY 30 · 31 · AUGUST 1 ·
// DOWNSVIEW PARK | TORONTO | ALL AGES · IN ALPHABETICAL ORDER", 44 names in
// large type and 8 in a small line under them. No days or stages.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing. Where the artist registry already
//     knows the act the row uses the registry's spelling; otherwise exactly
//     as printed. "(Club Set)", "(retro5pective)" and "(DJ)" stay on the
//     billing, as printed. id: "veld27-" + key.
//   - tier: 2 for the large type, 1 (opener in the app) for the small line.
// Counts: 52 billings (44 + 8), one TBA bucket (no day split).
//
// ── DATES ── America/Toronto is UTC-4 (EDT) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours.
// GPS: en.wikipedia "Downsview Park" prints 43.7437°N 79.4800°W (area 2.4 km²),
// 0.6 mi radius.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -4;
  const mk = (id, name, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier,
    img: "linear-gradient(135deg, #22d3ee, #0b1020)",
    bio: "Playing VELD Music Festival 2027 at Downsview Park. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("veld27-alan-walker", "Alan Walker", 2),
    mk("veld27-alesso", "Alesso", 2),
    mk("veld27-alleycvt", "Alleycvt", 2),  // printed "ALLEYCVT"
    mk("veld27-armnhmr", "Armnhmr", 2),  // printed "ARMNHMR"
    mk("veld27-ayybo", "Ayybo", 2),  // printed "AYYBO"
    mk("veld27-bob-moses-club-set", "Bob Moses Club Set", 2),  // printed "Bob Moses (Club Set)"
    mk("veld27-bunt", "Bunt.", 2),  // printed "BUNT."
    mk("veld27-camelphat", "Camelphat", 2),  // printed "CamelPhat"
    mk("veld27-chris-lake", "Chris Lake", 2),
    mk("veld27-costa", "Costa", 2),
    mk("veld27-deadmau5-retro5pective", "deadmau5 (retro5pective)", 2),  // printed "DEADMAU5 (RETRO5PECTIVE)": the show is a set tag, see the ruling in overrides.json
    mk("veld27-devault", "Devault", 2),
    mk("veld27-excision", "Excision", 2),
    mk("veld27-gravagerz", "Gravagerz", 2),
    mk("veld27-green-velvet", "Green Velvet", 2),
    mk("veld27-gryffin", "Gryffin", 2),
    mk("veld27-i-hate-models", "I Hate Models", 2),
    mk("veld27-ian-asher", "Ian Asher", 2),
    mk("veld27-jessica-audiffred", "Jessica Audiffred", 2),
    mk("veld27-joa", "JOA", 2),  // printed "Joa"
    mk("veld27-lavern", "Lavern", 2),
    mk("veld27-layz", "Layz", 2),  // printed "LAYZ"
    mk("veld27-loud-luxury", "Loud Luxury", 2),
    mk("veld27-martin-garrix", "Martin Garrix", 2),
    mk("veld27-meduza", "Meduza", 2),
    mk("veld27-nghtmre", "Nghtmre", 2),  // printed "NGHTMRE"
    mk("veld27-nico-moreno", "Nico Moreno", 2),
    mk("veld27-novah", "Novah", 2),
    mk("veld27-richard-finger", "Richard Finger", 2),
    mk("veld27-roz", "Roz", 2),  // printed "RØZ"
    mk("veld27-seven-lions-b2b-dabin", "Seven Lions B2B Dabin", 2),
    mk("veld27-sippy", "Sippy", 2),
    mk("veld27-space-92", "Space 92", 2),
    mk("veld27-sullivan-king", "Sullivan King", 2),
    mk("veld27-tinlicker-dj", "TINLICKER (DJ)", 2),  // as printed: "(DJ)" is the set tag, see the ruling in overrides.json
    mk("veld27-tomas-grey", "Tomas Grey", 2),
    mk("veld27-trivecta", "Trivecta", 2),
    mk("veld27-twinsick", "Twinsick", 2),
    mk("veld27-tynan", "Tynan", 2),
    mk("veld27-william-black", "William Black", 2),
    mk("veld27-wooli", "Wooli", 2),
    mk("veld27-youna", "Youna", 2),
    mk("veld27-zachh", "ZACHH", 2),
    mk("veld27-zedd", "Zedd", 2),
    mk("veld27-cpark", "CPARK", 1),
    mk("veld27-deecee-b2b-quim", "Deecee B2B Quim", 1),
    mk("veld27-dirtyhappy", "Dirtyhappy", 1),
    mk("veld27-lukav", "Lukav", 1),
    mk("veld27-manzone-and-strong", "Manzone & Strong", 1),
    mk("veld27-nader", "Nader", 1),
    mk("veld27-nunchux", "Nunchux", 1),
    mk("veld27-pedro", "Pedro", 1),
  ];

  const CONFIG = {
    id: "veld-2027",
    lineupSource: { url: "https://veldmusicfestival.com/", observedAt: "2026-12-25", official: true },
    officialEvent: { website: "https://veldmusicfestival.com/", tickets: "https://veld.frontgatetickets.com/", observedAt: "2026-12-25" },
    name: "VELD Music Festival 2027",
    shortName: "VELD",
    brand: "VELD",
    tagline: "Three days of electronic music at Downsview Park",
    location: "Downsview Park · Toronto, ON",
    locationShort: "Downsview Park",
    dates: "Jul 30 – Aug 1, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://veld.frontgatetickets.com/", observedAt: "2026-11-25" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 6, 30, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 7, 2, 6 - OFF, 0, 0),   // morning after the last day, 06:00 local (bound)
    tz: "America/Toronto",
    tzAbbr: "EDT",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 6, d: 30, name: "Jul 30 – Aug 1", short: "TBA",
           midnightUtc: Date.UTC(2027, 6, 30, -OFF, 0, 0) },
    },
    venue: { name: "Downsview Park", address: "70 Canuck Ave, Toronto, ON, Canada" },
    gps: { lat: 43.7437, lng: -79.48, onSiteRadiusMi: 0.6 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["veld-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#22d3ee", emoji: "🍁", region: "North America" },
  };
})();
