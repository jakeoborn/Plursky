// ═══════════════════════════════════════════════════════════════════════
// BASS COAST 2027 — Merritt, BC
// Fri Jul 9 – Mon Jul 12, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA, Jake 2026-12-23: "Show all four").
// Was a gated preview in data.jsx; added gated in #798.
// The billings are official; days, stages, set times, hours, a 2027 map,
// sun times and a site GPS point are NOT published here and none are
// invented below. Switching it on in the app is a flip: its own PR, on
// Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// basscoast.ca home page, read 2026-12-22: "July 9-12 · Merritt, British
// Columbia · 2027 · Twenty 27 · First wave", then 28 names in one block with
// no days, stages or set times. The block prints the names side by side, so
// each row below is one name as the block spaces them, checked against the
// registry names the festival watch read on the page (39 on its first live
// run). More waves will follow; the watch reports each as "lineup-added".
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing; "b2b" stays one
//     act, "&" never splits. id: "bc27-" + slug.
// Counts: 28 billings, 28 distinct, one TBA bucket (no day split).
//
// ── DATES ── America/Vancouver is UTC-7 (PDT) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (https://basscoast.ca/, read 2026-11-11).
// NO GPS: the module has no published site point yet; add one with its
// source before a flip. NO WEATHER: api.weather.gov does not cover Canada.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -7;
  const mk = (id, name) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #14b8a6, #1e293b)",
    bio: "Playing Bass Coast 2027. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("bc27-1morning", "1morning"),
    mk("bc27-1tbsp", "1tbsp"),
    mk("bc27-ahadadream", "Ahadadream"),
    mk("bc27-alix-perez", "Alix Perez"),
    mk("bc27-carre", "Carré"),
    mk("bc27-conducta", "Conducta"),
    mk("bc27-dj-swisha", "DJ Swisha"),
    mk("bc27-identified-patient", "Identified Patient"),
    mk("bc27-justin-martin", "Justin Martin"),
    mk("bc27-jyoty", "Jyoty"),
    mk("bc27-kia", "Kia"),
    mk("bc27-ladymonix", "LADYMONIX"),
    mk("bc27-lamsi", "Lamsi"),
    mk("bc27-lazy-syrup-orchestra", "Lazy Syrup Orchestra"),
    mk("bc27-machinedrum", "Machinedrum"),
    mk("bc27-madam-x", "Madam X"),
    mk("bc27-musclecars", "musclecars"),
    mk("bc27-numa-crew", "Numa Crew"),
    mk("bc27-oppidan", "Oppidan"),
    mk("bc27-player-dave", "Player Dave"),
    mk("bc27-saturna", "SATURNA"),
    mk("bc27-skiitour", "SkiiTour"),
    mk("bc27-sully", "Sully"),
    mk("bc27-the-funk-hunters", "The Funk Hunters"),
    mk("bc27-the-librarian", "The Librarian"),
    mk("bc27-verraco", "Verraco"),
    mk("bc27-vnssa", "VNSSA"),
    mk("bc27-wraz", "Wraz"),
  ];

  const CONFIG = {
    id: "bass-coast-2027",
    lineupSource: { url: "https://basscoast.ca/", observedAt: "2026-12-22", official: true },
    officialEvent: { website: "https://basscoast.ca/", tickets: "https://basscoast.ca/pages/buy-tickets-2027", observedAt: "2026-11-11" },
    name: "Bass Coast 2027",
    shortName: "Bass Coast",
    brand: "Bass Coast",
    tagline: "Bass music and art in the BC interior",
    location: "Merritt, BC",
    locationShort: "Merritt",
    dates: "Jul 9–12, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://basscoast.ca/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 6, 9, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 6, 13, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "America/Vancouver",
    tzAbbr: "PDT",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 6, d: 9, name: "Jul 9–12", short: "TBA",
           midnightUtc: Date.UTC(2027, 6, 9, -OFF, 0, 0) },
    },
    venue: {name: "Merritt",address: "Merritt, BC, Canada"},
    // The venue's point, NOT a stage or map position: the row in
    // data/historical/scan-calendar/venues.tsv (Bass Coast Festival Grounds, Merritt BC; basscoast.ca gates-directions-map page).
    // The app reads gps for on-site checks and the map's centre.
    gps: { lat: 50.0870721, lng: -120.8014773, onSiteRadiusMi: 1 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["bass-coast-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times (flip on Jake's word, 2026-12-23).
    registry: { available: true, scheduleTBA: true, accent: "#14b8a6", emoji: "🏔️", region: "North America" },
  };
})();
