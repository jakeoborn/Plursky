// ═══════════════════════════════════════════════════════════════════════
// LET IT ROLL 2027 — Lake Most · Most, Czech Republic
// Thu Aug 5 – Sat Aug 7, 2027
// ═══════════════════════════════════════════════════════════════════════
// OPEN in the app since 2026-12-31 on Jake's word (main chat, Dec 30 11:05 PM CT). Was gated: New on Plursky. The billings are official;
// stages, set times and hours are NOT published and none are invented below.
// Switching it on in the app is a flip: its own PR, on Jake's word
// (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// letitroll.cz, read 2026-12-31 in a browser: "5. 8. – 7. 8. 2027 | Jezero
// Most", and the phase 1 lineup carousel ("1 / 30" to "30 / 30"), one card per
// act with a country. Two cards carry a day: "FRIDAY HEADLINER SUB FOCUS" and
// "SATURDAY HEADLINER NOISIA" (day 2 and 3; day 1 is Thursday); the other 28
// have day: null. Two cards print a line above the name: "ED RUSH & AUDIO"
// over "KILLBOX" (their project) and "CLASSICS SET" over "TC"; the rows
// use the card's name line. tier 3 = the two headliners.
// The page's news post "Let It Roll 2027: První jména jsou venku!" calls this
// the first wave; more will follow.
// Counts: 30 billings, 30 distinct.
//
// ── DATES ── Europe/Prague is UTC+2 (CEST). startMs/endMs are calendar bounds.
// GPS: en.wikipedia.org/wiki/Most_Lake, read 2026-12-31: 50.53694, 13.64444
// (the lake; the festival sits on its shore). NO WEATHER: api.weather.gov
// covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #ef4444, #0b1020)",
    bio: `Playing Let It Roll 2027. ${day ? "Stage and set time are not published yet." : "Day, stage and set time are not published yet."}`,
    provisional: true,
  });
  const ARTISTS = [
    mk("lir27-sub-focus", "SUB FOCUS", 2, 3),
    mk("lir27-noisia", "NOISIA", 3, 3),
    mk("lir27-anais", "ANAÏS", null, 2),
    mk("lir27-black-sun-empire", "BLACK SUN EMPIRE", null, 2),
    mk("lir27-burr-oak", "BURR OAK", null, 2),
    mk("lir27-crossy", "CROSSY", null, 2),
    mk("lir27-eskei83", "ESKEI83", null, 2),
    mk("lir27-gray", "GRAY", null, 2),
    mk("lir27-jade-venom", "JADE VENOM", null, 2),
    mk("lir27-john-b", "JOHN B", null, 2),
    mk("lir27-killbox", "KILLBOX", null, 2),
    mk("lir27-mandidextrous", "MANDIDEXTROUS", null, 2),
    mk("lir27-matrix-and-futurebound", "MATRIX & FUTUREBOUND", null, 2),
    mk("lir27-merikan", "MERIKAN", null, 2),
    mk("lir27-mndscp", "MNDSCP", null, 2),
    mk("lir27-mob-tactics", "MOB TACTICS", null, 2),
    mk("lir27-monrroe", "MONRROE", null, 2),
    mk("lir27-natty-lou", "NATTY LOU", null, 2),
    mk("lir27-neonlight", "NEONLIGHT", null, 2),
    mk("lir27-ohkay", "OHKAY", null, 2),
    mk("lir27-pirapus", "PIRAPUS", null, 2),
    mk("lir27-prolix", "PROLIX", null, 2),
    mk("lir27-pythius", "PYTHIUS", null, 2),
    mk("lir27-t-and-sugah", "T & SUGAH", null, 2),
    mk("lir27-tc", "TC", null, 2),
    mk("lir27-teddy-killerz", "TEDDY KILLERZ", null, 2),
    mk("lir27-tom-finster", "TOM FINSTER", null, 2),
    mk("lir27-vici", "VICI", null, 2),
    mk("lir27-youphoria", "YOUPHORIA", null, 2),
    mk("lir27-zombie-cats", "ZOMBIE CATS", null, 2),
  ];

  const CONFIG = {
    id: "let-it-roll-2027",
    lineupSource: { url: "https://letitroll.cz/", observedAt: "2026-12-31", official: true },
    officialEvent: { website: "https://letitroll.cz/", tickets: "https://tickets.letitroll.cz/festival/2027-czk/", observedAt: "2026-12-31" },
    name: "Let It Roll 2027",
    shortName: "Let It Roll",
    brand: "Let It Roll",
    tagline: "Drum and bass on the shore of Lake Most",
    location: "Lake Most · Most, Czech Republic",
    locationShort: "Lake Most",
    dates: "Aug 5–7, 2027",
    year: 2027,
    print: { accent: null, source: { url: "https://letitroll.cz/", observedAt: "2026-12-31" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 7, 5, -OFF, 0, 0),  // first day 00:00 local
    endMs: Date.UTC(2027, 7, 8, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "Europe/Prague",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 7, d: 5, name: "Thursday", short: "THU", midnightUtc: Date.UTC(2027, 7, 5, -OFF, 0, 0) },
      2: { y: 2027, m: 7, d: 6, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 7, 6, -OFF, 0, 0) },
      3: { y: 2027, m: 7, d: 7, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 7, 7, -OFF, 0, 0) },
    },
    venue: { name: "Lake Most", address: "Most, Czech Republic" },
    gps: { lat: 50.53694, lng: 13.64444, onSiteRadiusMi: 0.8 },
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["let-it-roll-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Gated: the lineup feeds the /f/ page and artist pages; the app picker waits for a flip PR.
    registry: { available: true, scheduleTBA: true, accent: "#ef4444", emoji: "🤖", region: "Europe" },
  };
})();
