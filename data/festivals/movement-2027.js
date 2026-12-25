// ═══════════════════════════════════════════════════════════════════════
// MOVEMENT 2027 — Hart Plaza, Detroit, MI
// Sat May 29 – Mon May 31, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA) on Jake's word, 2026-12-24:
// add each announced 2027 lineup "and show it in the app". Was a gated preview in data.jsx
// (added 2026-11-11). The billings are official; days, stages, set times,
// hours and a 2027 map are NOT published and none are invented below.
// Switching it on in the app is a flip: its own PR, on Jake's word
// (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// movementfestival.com, read 2026-12-25 in a browser: the homepage's image
// "Movement 2027 lineup teaser" reads "LINEUP TEASER A-Z", 18 billings, then
// "STAY TUNED FOR MORE · 115+ ACTS · 6 STAGES · 3 DAYS". This is a first
// wave, not the full lineup. No days or stages.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing. Where the artist registry already
//     knows the act the row uses the registry's spelling; otherwise exactly
//     as printed. "Carl Craig B2B Seth Troxler" is one billing, as printed.
//     id: "mov27-" + key.
//   - tier: 2 for every row (the teaser prints one size, A-Z).
// Counts: 18 billings, one TBA bucket (no day split).
//
// ── DATES ── America/Detroit is UTC-4 (EDT) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours.
// GPS: the scan calendar's Hart Plaza row (Wikidata Q5265938), 0.2 mi radius.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -4;
  const mk = (id, name, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier,
    img: "linear-gradient(135deg, #94a3b8, #0b1020)",
    bio: "Playing Movement 2027 at Hart Plaza in Detroit. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("mov27-and-me", "&ME", 2),
    mk("mov27-adam-beyer", "Adam Beyer", 2),
    mk("mov27-amelie-lens", "Amelie Lens", 2),
    mk("mov27-beltran", "Beltran", 2),
    mk("mov27-carl-craig-b2b-seth-troxler", "Carl Craig B2B Seth Troxler", 2),
    mk("mov27-cloonee", "Cloonee", 2),
    mk("mov27-dj-minx", "DJ Minx", 2),
    mk("mov27-dj-dave", "DJ_Dave", 2),
    mk("mov27-fatima-hajji", "Fatima Hajji", 2),
    mk("mov27-honey-dijon", "Honey Dijon", 2),
    mk("mov27-interplanetary-criminal", "Interplanetary Criminal", 2),
    mk("mov27-kettama", "Kettama", 2),
    mk("mov27-kevin-saunderson", "Kevin Saunderson", 2),
    mk("mov27-mk", "MK", 2),
    mk("mov27-richie-hawtin", "Richie Hawtin", 2),
    mk("mov27-rodhad", "Rødhåd", 2),
    mk("mov27-takuya-nakamura", "Takuya Nakamura", 2),
    mk("mov27-yanamaste", "Yanamaste", 2),
  ];

  const CONFIG = {
    id: "movement-2027",
    lineupSource: { url: "https://movementfestival.com/", observedAt: "2026-12-25", official: true },
    officialEvent: { website: "https://movementfestival.com/", tickets: "https://movementfestival.com/tickets", observedAt: "2026-12-25" },
    name: "Movement 2027",
    shortName: "Movement",
    brand: "Movement",
    tagline: "Memorial Day weekend of techno in downtown Detroit",
    location: "Hart Plaza · Detroit, MI",
    locationShort: "Hart Plaza",
    dates: "May 29–31, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://movementfestival.com/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 4, 29, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 5, 1, 6 - OFF, 0, 0),   // morning after the last day, 06:00 local (bound)
    tz: "America/Detroit",
    tzAbbr: "EDT",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 4, d: 29, name: "May 29–31", short: "TBA",
           midnightUtc: Date.UTC(2027, 4, 29, -OFF, 0, 0) },
    },
    venue: { name: "Hart Plaza", address: "Detroit, MI, USA" },
    gps: { lat: 42.3275, lng: -83.0444, onSiteRadiusMi: 0.2 },
    weatherEndpoint: "https://api.weather.gov/points/42.3275,-83.0444",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["movement-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#94a3b8", emoji: "🏙️", region: "North America" },
  };
})();
