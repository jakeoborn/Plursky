// ═══════════════════════════════════════════════════════════════════════
// SZIGET 2027 — Óbuda Island, Budapest
// Tue Aug 10 – Sat Aug 14, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA) on Jake's word, 2026-12-24:
// add each announced 2027 lineup "and show it in the app". Was gated: Was a gated preview in data.jsx
// (added 2026-11-11). Names and days are official; stages, set times, hours
// and a 2027 map are NOT published and none are invented below. Switching it
// on in the app is a flip: its own PR, on Jake's word (AGENTS.md
// "Festival flips").
//
// ── SOURCE ──
// szigetfestival.com/en/programs-lineup, read 2026-12-24 in a browser (the
// page builds the list in JavaScript), title "Lineup - #SZIGET2027", header
// "10 - 14 AUG BUDAPEST". 42 names under "All"; each day filter (Tuesday 10
// to Saturday 14) lists its own, and the five day lists add up to the same
// 42 with no name on two days. More waves will follow.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing, in the registry's spelling where it
//     already knows the act, otherwise as printed. id: "sz27-" + key.
//   - tier: the "All" view lists the acts in three runs, each A–Z (five
//     headliners, then 16, then 21); tier 3/2/1 follows those runs (3 is a headliner
//     in the app, 1 an opener).
// Counts: Tue 8, Wed 7, Thu 15, Fri 7, Sat 5 = 42.
//
// ── DATES ── Europe/Budapest is UTC+2 (CEST) in August. Day boundaries are
// 00:00 local; endMs is the morning after the last day 06:00 local, a bound,
// NOT published hours.
// GPS: the scan calendar's Óbuda Island (Hajógyári Island) row, 1 mi radius.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name, day, tier) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier,
    img: "linear-gradient(135deg, #ef4444, #0b1020)",
    bio: "Playing Sziget 2027 on Óbuda Island. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("sz27-gogol-bordello", "Gogol Bordello", 1, 2),
    mk("sz27-ki-ki", "Ki/Ki", 1, 2),  // printed "KI/KI"
    mk("sz27-nothing-but-thieves", "Nothing But Thieves", 1, 2),
    mk("sz27-palaye-royale", "Palaye Royale", 1, 2),
    mk("sz27-royal-blood", "Royal Blood", 1, 2),
    mk("sz27-arielle-free", "Arielle Free", 1, 1),
    mk("sz27-meek", "MEEK", 1, 1),
    mk("sz27-unpeople", "unpeople", 1, 1),
    mk("sz27-katseye", "Katseye", 2, 3),  // printed "KATSEYE"
    mk("sz27-bicep-live", "Bicep live", 2, 2),
    mk("sz27-chris-stassy", "CHRIS STASSY", 2, 2),
    mk("sz27-idles", "Idles", 2, 2),  // printed "IDLES"
    mk("sz27-nina-kraviz", "Nina Kraviz", 2, 2),
    mk("sz27-tones-and-i", "Tones And I", 2, 2),
    mk("sz27-tove-lo", "Tove Lo", 2, 2),
    mk("sz27-artbat", "Artbat", 3, 2),  // printed "ARTBAT"
    mk("sz27-royel-otis", "Royel Otis", 3, 2),
    mk("sz27-adiel", "Adiel", 3, 1),
    mk("sz27-ben-ufo", "Ben UFO", 3, 1),
    mk("sz27-brina-knauss", "Brina Knauss", 3, 1),
    mk("sz27-elli-acula", "Elli Acula", 3, 1),
    mk("sz27-florence-road", "Florence Road", 3, 1),
    mk("sz27-kasablanca", "Kasablanca", 3, 1),
    mk("sz27-kevin-de-vries", "Kevin de Vries", 3, 1),
    mk("sz27-ogazon", "Ogazón", 3, 1),
    mk("sz27-perc", "Perc", 3, 1),
    mk("sz27-quest", "Quest", 3, 1),
    mk("sz27-randomer", "Randomer", 3, 1),
    mk("sz27-rikas", "Rikas", 3, 1),
    mk("sz27-villanelle", "Villanelle", 3, 1),
    mk("sz27-joji", "Joji", 4, 3),
    mk("sz27-pitbull", "Pitbull", 4, 3),
    mk("sz27-kelis", "Kelis", 4, 2),
    mk("sz27-mahmut-orhan", "Mahmut Orhan", 4, 2),
    mk("sz27-sofi-tukker", "Sofi Tukker", 4, 2),
    mk("sz27-krubi", "Krúbi", 4, 1),
    mk("sz27-peces-raros", "Peces Raros", 4, 1),
    mk("sz27-fontaines-d-c", "Fontaines D.C.", 5, 3),
    mk("sz27-lola-young", "Lola Young", 5, 3),
    mk("sz27-cruz-beckham-and-the-breakers", "Cruz Beckham and The Breakers", 5, 1),  // printed "Cruz Beckham & The Breakers"
    mk("sz27-genesis-owusu", "Genesis Owusu", 5, 1),
    mk("sz27-radio-free-alice", "Radio Free Alice", 5, 1),
  ];
  const day = (d, name, short) => ({ y: 2027, m: 7, d, name, short, midnightUtc: Date.UTC(2027, 7, d, -OFF, 0, 0) });
  const CONFIG = {
    id: "sziget-2027",
    lineupSource: { url: "https://szigetfestival.com/en/programs-lineup", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://szigetfestival.com/en/festival-info", tickets: "https://szigetfestival.com/en/tickets", observedAt: "2026-11-11" },
    name: "Sziget 2027",
    shortName: "Sziget",
    brand: "Sziget Festival",
    tagline: "Five days on the Island of Freedom",
    location: "Óbuda Island · Budapest, Hungary",
    locationShort: "Óbuda Island",
    dates: "Aug 10–14, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://szigetfestival.com/en/festival-info", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 7, 10, -OFF, 0, 0),     // Tue Aug 10 00:00 local
    endMs:   Date.UTC(2027, 7, 15, 6 - OFF, 0, 0),  // Sun Aug 15 06:00 local, a bound
    tz: "Europe/Budapest",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: day(10, "Tuesday", "TUE"),
      2: day(11, "Wednesday", "WED"),
      3: day(12, "Thursday", "THU"),
      4: day(13, "Friday", "FRI"),
      5: day(14, "Saturday", "SAT"),
    },
    venue: { name: "Óbuda Island", address: "Hajógyári-sziget, Budapest, Hungary" },
    gps: { lat: 47.55389, lng: 19.055, onSiteRadiusMi: 1 },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["sziget-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#ef4444", emoji: "🏝️", region: "Europe" },
  };
})();
