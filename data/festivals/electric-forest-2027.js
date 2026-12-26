// ═══════════════════════════════════════════════════════════════════════
// ELECTRIC FOREST 2027 — Double JJ Ranch, Rothbury, MI
// Thu Jun 24 – Sun Jun 27, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA) on Jake's word, 2026-12-24:
// add each announced 2027 lineup "and show it in the app". Was gated: Was a gated preview in data.jsx
// (rolled forward from electric-forest-2026 on 2026-08-27). The billings are
// official; days, stages, set times, hours and a 2027 map are NOT published
// and none are invented below. Switching it on in the app is a flip: its own
// PR, on Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE ──
// electricforest.com/lineup/, read 2026-12-24 in a browser (the page builds
// the list in JavaScript): header "June 24 - 27, 2027", page title
// "Electric Forest 2027", 100 names in an A–Z grid with no days or stages.
// Only 5 of the 100 are on the 2026 edition's lineup, so this is the new
// 2027 lineup, not last year's left in place.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: one row per printed billing. Where the artist registry already
//     knows the act (74 of 100) the row uses the registry's spelling;
//     otherwise exactly as printed. "(Live)" and "(DJ Set)" stay on the
//     billing; "Porter Robinson (DJ Set)" and "Porter Robinson b2b
//     Ninajirachi" are two billings, as the page lists them. id: "ef27-" + key.
// Counts: 100 billings, one TBA bucket (no day split).
//
// ── DATES ── America/Detroit is UTC-4 (EDT) on these dates. startMs is the
// first day 00:00 local, endMs the morning after the last day 06:00 local:
// calendar bounds, NOT published hours.
// GPS: the scan calendar's Double JJ Resort row (Wikipedia), 1 mi radius.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const OFF = -4;
  const mk = (id, name) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #34d399, #1e293b)",
    bio: "Playing Electric Forest 2027. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("ef27-2charm", "2charm"),
    mk("ef27-3oh-3", "3OH!3"),
    mk("ef27-alex-wood", "Alex Wood"),
    mk("ef27-alison-wonderland", "Alison Wonderland"),
    mk("ef27-aluna", "Aluna"),
    mk("ef27-artifakts", "ARTIFAKTS"),
    mk("ef27-atliens", "ATLiens"),
    mk("ef27-big-gigantic-live", "Big Gigantic (Live)"),
    mk("ef27-blond-ish", "Blond:ish"),
    mk("ef27-blookah", "Blookah"),
    mk("ef27-bon-entendeur", "Bon Entendeur"),
    mk("ef27-boogie-t", "Boogie T"),
    mk("ef27-boogie-t-rio", "Boogie T.Rio"),
    mk("ef27-boys-noize", "Boys Noize"),
    mk("ef27-camoufly", "Camoufly"),
    mk("ef27-cassian", "Cassian"),
    mk("ef27-charlotte-adigery-and-bolis-pupul", "Charlotte Adigéry & Bolis Pupul"),
    mk("ef27-chris-lorenzo", "Chris Lorenzo"),
    mk("ef27-cid", "Cid"),
    mk("ef27-clozee", "CloZee"),
    mk("ef27-collect-200", "Collect 200"),
    mk("ef27-crankdat", "Crankdat"),
    mk("ef27-daggz", "Daggz"),
    mk("ef27-detox-unit", "Detox Unit"),
    mk("ef27-disco-dom", "Disco Dom"),
    mk("ef27-dixon-s-violin", "Dixon's Violin"),
    mk("ef27-dizgo", "Dizgo"),
    mk("ef27-ellie-goulding", "Ellie Goulding"),
    mk("ef27-emmit-fenn", "Emmit Fenn"),
    mk("ef27-g-jones", "G Jones"),
    mk("ef27-girl-talk", "Girl Talk"),
    mk("ef27-glass-beams", "Glass Beams"),
    mk("ef27-glizz", "GLIZZ"),
    mk("ef27-green-velvet", "Green Velvet"),
    mk("ef27-griz-chasing-the-golden-hour", "GRIZ - Chasing the Golden Hour"),
    mk("ef27-gryffin", "Gryffin"),
    mk("ef27-gudfella", "GUDFELLA"),
    mk("ef27-hills", "Hills"),
    mk("ef27-hol", "Hol!"),
    mk("ef27-ian-asher", "Ian Asher"),
    mk("ef27-ibibio-sound-machine", "Ibibio Sound Machine"),
    mk("ef27-icona-pop", "Icona Pop"),
    mk("ef27-infected-mushroom", "Infected Mushroom"),
    mk("ef27-inzo", "Inzo"),
    mk("ef27-islandman", "Islandman"),
    mk("ef27-j-worra", "J. Worra"),
    mk("ef27-jon-casey", "Jon Casey"),
    mk("ef27-kasablanca", "Kasablanca"),
    mk("ef27-kaskade", "Kaskade"),
    mk("ef27-know-good", "Know Good"),
    mk("ef27-koastle", "KOASTLE"),
    mk("ef27-kraak-and-smaak-live", "KRAAK & SMAAK (Live)"),
    mk("ef27-levee-one-soundsystem", "Levee One Soundsystem"),
    mk("ef27-level-up", "Level Up"),
    mk("ef27-lilyisthatyou", "LILYISTHATYOU"),
    mk("ef27-little-stranger", "Little Stranger"),
    mk("ef27-lyny", "Lyny"),
    mk("ef27-martin-garrix", "Martin Garrix"),
    mk("ef27-mary-droppinz", "Mary Droppinz"),
    mk("ef27-mau-p", "Mau P"),
    mk("ef27-max-styler", "Max Styler"),
    mk("ef27-mickman", "Mickman"),
    mk("ef27-mind-splitter", "Mind Splitter"),
    mk("ef27-modal-nodes", "Modal Nodes"),
    mk("ef27-moses-yoofee-trio", "Moses Yoofee Trio"),
    mk("ef27-n3ptune", "N3PTUNE"),
    mk("ef27-nimino", "Nimino"),
    mk("ef27-ninajirachi-dj-set", "Ninajirachi (DJ Set)"),
    mk("ef27-noizu", "Noizu"),
    mk("ef27-nostalgix", "Nostalgix"),
    mk("ef27-oskar-med-k", "Oskar Med K"),
    mk("ef27-phrva", "Phrva"),
    mk("ef27-pigeons-playing-ping-pong", "Pigeons Playing Ping Pong"),
    mk("ef27-player-dave", "Player Dave"),
    mk("ef27-porter-robinson-dj-set", "Porter Robinson (DJ Set)"),
    mk("ef27-porter-robinson-b2b-ninajirachi", "Porter Robinson b2b Ninajirachi"),
    mk("ef27-pretty-lights", "Pretty Lights"),
    mk("ef27-pushback", "PUSHBACK"),
    mk("ef27-roddy-lima", "Roddy Lima"),
    mk("ef27-roya", "ROYA"),
    mk("ef27-seth-david", "Seth David"),
    mk("ef27-sqwerv", "Sqwerv"),
    mk("ef27-strawbry", "Strawbry"),
    mk("ef27-sts9", "STS9"),
    mk("ef27-subtronics", "Subtronics"),
    mk("ef27-super-future", "Super Future"),
    mk("ef27-supertask", "Supertask"),
    mk("ef27-tape-b", "Tape B"),
    mk("ef27-the-string-cheese-incident", "The String Cheese Incident"),
    mk("ef27-the-werks", "The Werks"),
    mk("ef27-thought-process-live-band", "Thought Process Live Band"),
    mk("ef27-tinzo-jojo", "Tinzo + Jojo"),
    mk("ef27-troyboi", "TroyBoi"),
    mk("ef27-walker-and-royce", "Walker & Royce"),
    mk("ef27-wonky-llama", "Wonky Llama"),
    mk("ef27-ydg", "YDG"),
    mk("ef27-yes-boone", "Yes Boone"),
    mk("ef27-young-franco", "Young Franco"),
    mk("ef27-z3lla", "Z3lla"),
    mk("ef27-zero", "Zero"),
  ];

  const CONFIG = {
    id: "electric-forest-2027",
    lineupSource: { url: "https://www.electricforest.com/lineup/", observedAt: "2026-12-24", official: true },
    officialEvent: { website: "https://www.electricforest.com/", tickets: "https://www.electricforest.com/know-before-you-buy/", observedAt: "2026-12-04" },
    // The festival's OWN map page (2026 map; no 2027 map yet), linked never embedded.
    mapSource: { url: "https://www.electricforestfestival.com/maps", observedAt: "2026-09-24", mapYear: 2026 },
    name: "Electric Forest 2027",
    shortName: "Forest 2027",
    brand: "Electric Forest",
    tagline: "Four days under the electric canopy",
    location: "Double JJ Ranch · Rothbury, MI",
    locationShort: "Double JJ Ranch",
    dates: "Jun 24–27, 2027",
    year: 2027,
    // Night Print accent: the festival's own first-party colour (ledger: scripts/test-night-print.mjs)
    print: { accent: "#6244BB", source: { url: "https://www.electricforestfestival.com/", observedAt: "2026-10-09", seenAs: "Inline <style> in the homepage HTML: `.c-button.primary { background-color:#6244BB; border:3px solid #6244BB }`, `a:hover { color:#6244BB }`, `.c-primaryButton:hover` text/border (21 uses); the AEG template sheet style.v3.css carries no site colour.", confidence: "high" }, note: "No <meta theme-color> and no custom properties; the site-specific inline CSS makes purple #6244BB the primary button and link-hover colour (dark green #2d4031 is used for borders/pass headers, teal #02A1A9 for info bars)." },
    startMs: Date.UTC(2027, 5, 24, -OFF, 0, 0),     // first day 00:00 local
    endMs:   Date.UTC(2027, 5, 28, 6 - OFF, 0, 0),  // morning after the last day, 06:00 local (bound)
    tz: "America/Detroit",
    tzAbbr: "EDT",
    utcOffsetHours: OFF,
    dayDates: {
      1: { y: 2027, m: 5, d: 24, name: "Jun 24–27", short: "TBA",
           midnightUtc: Date.UTC(2027, 5, 24, -OFF, 0, 0) },
    },
    venue: { name: "Double JJ Ranch", address: "Rothbury, MI, USA" },
    gps: { lat: 43.53862, lng: -86.3674, onSiteRadiusMi: 1 },
    weatherEndpoint: "https://api.weather.gov/points/43.5386,-86.3674",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["electric-forest-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times.
    registry: { available: true, scheduleTBA: true, accent: "#34d399", emoji: "🌲", region: "North America" },
  };
})();
