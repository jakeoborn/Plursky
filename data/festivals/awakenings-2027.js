// ═══════════════════════════════════════════════════════════════════════
// AWAKENINGS FESTIVAL 2027 — Hilvarenbeek, Netherlands
// Fri Jul 9 – Sun Jul 11, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA; Jake 2026-12-26 said yes to
// showing the 2027 festivals in the app, lineup only).
// The billings are official; stages, set times, hours, a 2027 map and sun
// times are NOT published here and none are invented below.
//
// ── SOURCE ──
// The organizer's 2027 event page, read 2026-12-23: "Friday July 09 2027 -
// Sunday July 11 2027", "First artists announcement", then the acts under
// Friday, Saturday and Sunday, and "& MANY MORE TO BE ANNOUNCED". Each act is
// one block; the page joins two names in a block with "&".
// More acts will follow; the festival watch reports each as "lineup-added".
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed, one row per printed billing. How a billing
//     counts on artist pages is ruled in data/artists/overrides.json.
//     id: "awk27-" + slug.
// Counts: 24 billings, 24 distinct; 24 with a printed day, 0 without.
//
// ── DATES ── Europe/Amsterdam is UTC+2 (CEST) on these dates. startMs is
// the first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours. Dates as the gated preview had them
// (read 2026-11-11) and as the page above prints them.
// VENUE: awakenings.com/en/customer-support, read 2026-12-27: "Awakenings Festival 2027 ... at Hilvarenbeek", campsite "at the Beekse Bergen".
// GPS is that venue's row in data/historical/scan-calendar/venues.tsv.
// NO WEATHER: api.weather.gov covers the US only.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = 2;
  const mk = (id, name, day) => ({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #e5e7eb, #1e293b)",
    bio: "Playing Awakenings Festival 2027. Stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("awk27-999999999", "999999999", 1),
    mk("awk27-ben-klock-and-marcel-dettmann", "Ben Klock & Marcel Dettmann", 1),
    mk("awk27-cloonee", "Cloonee", 1),
    mk("awk27-colin-benders-live", "Colin Benders (live)", 1),
    mk("awk27-gaskin-and-l-p-rhythm", "Gaskin & L.P. Rhythm", 1),
    mk("awk27-jamback", "Jamback", 1),
    mk("awk27-ki-ki", "KI/KI", 1),
    mk("awk27-otta", "ØTTA", 1),
    mk("awk27-pegassi", "Pegassi", 1),
    mk("awk27-riordan", "Riordan", 1),
    mk("awk27-adam-beyer-and-joris-voorn", "Adam Beyer & Joris Voorn", 2),
    mk("awk27-adriatique", "Adriatique", 2),
    mk("awk27-chris-stassy", "Chris Stassy", 2),
    mk("awk27-dj-rush", "DJ Rush", 2),
    mk("awk27-joseph-capriati", "Joseph Capriati", 2),
    mk("awk27-maceo-plex", "Maceo Plex", 2),
    mk("awk27-miss-monique", "Miss Monique", 2),
    mk("awk27-alarico-and-freddy-k", "Alarico & Freddy K", 3),
    mk("awk27-charlotte-de-witte", "Charlotte de Witte", 3),
    mk("awk27-daria-kolosova-and-dax-j", "Daria Kolosova & Dax J", 3),
    mk("awk27-max-dean-and-seth-troxler", "Max Dean & Seth Troxler", 3),
    mk("awk27-miguelle-and-tons", "Miguelle & Tons", 3),
    mk("awk27-ueberrest", "Ueberrest", 3),
    mk("awk27-yanamaste-live", "Yanamaste (live)", 3),
  ];

  const CONFIG = {
    id: "awakenings-2027",
    lineupSource: { url: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/", observedAt: "2026-12-23", official: true },
    officialEvent: { website: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/", tickets: "https://shop.awakenings.com/en/awakenings-festival-2027", observedAt: "2026-11-11" },
    name: "Awakenings Festival 2027",
    shortName: "Awakenings",
    brand: "Awakenings",
    tagline: "Three days of techno in the Dutch countryside",
    location: "Hilvarenbeek, Netherlands",
    locationShort: "Hilvarenbeek",
    dates: "Jul 9–11, 2027",
    year: 2027,
    // Night Print accent not measured yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 6, 9, -OFF, 0, 0),
    endMs:   Date.UTC(2027, 6, 12, 6 - OFF, 0, 0),
    tz: "Europe/Amsterdam",
    tzAbbr: "CEST",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 6, d: 9, name: "Friday", short: "FRI", midnightUtc: Date.UTC(2027, 6, 9, -OFF, 0, 0) },
      2: { y: 2027, m: 6, d: 10, name: "Saturday", short: "SAT", midnightUtc: Date.UTC(2027, 6, 10, -OFF, 0, 0) },
      3: { y: 2027, m: 6, d: 11, name: "Sunday", short: "SUN", midnightUtc: Date.UTC(2027, 6, 11, -OFF, 0, 0) },
    },
    // The venue's point, NOT a stage or map position. The app reads it for
    // on-site checks and the map's centre.
    gps: { lat: 51.519444, lng: 5.109444, onSiteRadiusMi: 1.5 },
    venue: { name: "Beekse Bergen", address: "Beekse Bergen 1, Hilvarenbeek, Netherlands" },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["awakenings-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#e5e7eb", emoji: "🌘", region: "Europe" },
  };
})();
