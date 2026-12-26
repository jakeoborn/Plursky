// ═══════════════════════════════════════════════════════════════════════
// ULTRA MIAMI 2027 — Bayfront Park, Miami FL
// Fri Mar 26 – Sun Mar 28, 2027
// ═══════════════════════════════════════════════════════════════════════
// LINEUP ONLY, OPEN (available + scheduleTBA, Jake 2026-12-23: "Show all four").
// Was a gated preview in data.jsx; added gated in #798.
// The billings are official; days, stages, set times, hours, a 2027 map and
// sun times are NOT published and none are invented below. Switching it on
// in the app is a flip: its own PR, on Jake's word (AGENTS.md "Festival flips").
//
// ── SOURCE (observed 2026-12-22) ──
// ultramusicfestival.com/lineup, titled "Ultra Miami 2027 Lineup", headed
// "Ultra Miami 2027 · Phase 2 Lineup". Found by the festival watch
// (scripts/festival-watch.mjs) on its first live run; read twice, through the
// watch's GitHub runner (109 registry names) and as text (the 87 rows below),
// and the two agree. The page prints 37 billings with a tag line above each
// ("Exclusive", "Exclusive U.S. Debut", "Sunset", "DJ Set Exclusive"...),
// then 50 more A–Z. The tag lines are not part of a billing and are dropped.
// Rechecked 2026-12-25 in a browser: the A–Z list ends at "Seth David"
// until the page's "Load more" button is pressed, which shows 8 more
// (Sick Individuals to Z3LLA). Those 8 were missing here and are now added.
// No day split: every act sits in one TBA bucket.
//
// ── HOW THE ROSTER WAS ACCEPTED ──
//   - name: exactly as printed (the page's own case), one row per printed
//     billing. "b2b" billings stay one act; "Presents" and "AKA" stay in.
//     Zero-width spaces the page puts before "b2b"/"Presents" are removed.
//   - id: "ultra27-" + slug.
// Counts: 95 billings, 95 distinct.
//
// ── DATES ──
// Miami is on EDT (UTC-4) from Mar 14, 2027. startMs is Fri Mar 26 00:00
// local, endMs Mon Mar 29 06:00 local: calendar bounds, NOT published hours.
// GPS, venue and weather point: Bayfront Park, as in ultra-miami-2026.js.
(function () {
  "use strict";
  const STAGES = [];
  const AMENITIES = [];
  const EDT = -4;
  const mk = (id, name) => ({
    id, name, genre: "—", country: "—",
    stage: null, day: 1, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #2CD0D6, #0b1e2e)",
    bio: "Playing Ultra Miami 2027 at Bayfront Park. Day, stage and set time are not published yet.",
    provisional: true,
  });
  const ARTISTS = [
    mk("ultra27-2manydjs", "2MANYDJS"),
    mk("ultra27-adam-beyer", "Adam Beyer"),
    mk("ultra27-afrojack", "Afrojack"),
    mk("ultra27-alison-wonderland-b2b-tiffany-day", "Alison Wonderland b2b Tiffany Day"),
    mk("ultra27-armin-van-buuren", "Armin van Buuren"),
    mk("ultra27-artbat-b2b-r3hab", "ARTBAT b2b R3HAB"),
    mk("ultra27-boris-brejcha-b2b-eric-prydz-presents-cirezd", "Boris Brejcha b2b Eric Prydz Presents CirezD"),
    mk("ultra27-boys-noize", "Boys Noize"),
    mk("ultra27-bunt", "Bunt"),
    mk("ultra27-calvin-harris", "Calvin Harris"),
    mk("ultra27-deorro-b2b-dj-diesel", "Deorro b2b DJ Diesel"),
    mk("ultra27-dimension", "Dimension"),
    mk("ultra27-dj-pee-wee-aka-anderson-paak", "DJ Pee .Wee AKA Anderson .Paak"),
    mk("ultra27-dom-dolla", "Dom Dolla"),
    mk("ultra27-galantis", "Galantis"),
    mk("ultra27-holy-priest", "Holy Priest"),
    mk("ultra27-i-hate-models", "I Hate Models"),
    mk("ultra27-indira-paganotto", "Indira Paganotto"),
    mk("ultra27-it-s-murph", "It's Murph"),
    mk("ultra27-james-hype-b2b-oliver-heldens", "James Hype b2b Oliver Heldens"),
    mk("ultra27-kaskade", "Kaskade"),
    mk("ultra27-klangkuenstler", "Klangkuenstler"),
    mk("ultra27-korolova", "Korolova"),
    mk("ultra27-liquid-stranger", "Liquid Stranger"),
    mk("ultra27-marshmello-b2b-subtronics", "Marshmello b2b Subtronics"),
    mk("ultra27-martin-garrix", "Martin Garrix"),
    mk("ultra27-mau-p", "Mau P"),
    mk("ultra27-mersiv-b2b-tape-b", "Mersiv b2b Tape B"),
    mk("ultra27-michael-bibi", "Michael Bibi"),
    mk("ultra27-miss-monique-presents-biorhythm", "Miss Monique Presents Biorhythm"),
    mk("ultra27-nico-moreno-b2b-novah", "Nico Moreno b2b Novah"),
    mk("ultra27-pretty-lights", "Pretty Lights"),
    mk("ultra27-romy", "ROMY"),
    mk("ultra27-sara-landry-divine-intervention", "Sara Landry Divine Intervention"),
    mk("ultra27-sofi-tukker-presents-animal-talk", "SOFI TUKKER Presents Animal Talk"),
    mk("ultra27-steve-aoki", "Steve Aoki"),
    mk("ultra27-sub-zero-project-b2b-timmy-trumpet", "Sub Zero Project b2b Timmy Trumpet"),
    mk("ultra27-adventure-club", "Adventure Club"),
    mk("ultra27-agents-of-time", "Agents Of Time"),
    mk("ultra27-ali-rq", "ALI RQ"),
    mk("ultra27-amy-wiles", "AMY WILES"),
    mk("ultra27-animato", "ANIMATO"),
    mk("ultra27-bart-skils", "Bart Skils"),
    mk("ultra27-benny-benassi", "Benny Benassi"),
    mk("ultra27-billy-gillies", "Billy Gillies"),
    mk("ultra27-bradeazy", "BRADEAZY"),
    mk("ultra27-charles-d-b2b-weska", "Charles D b2b Weska"),
    mk("ultra27-chris-avantgarde-b2b-marco-faraone", "Chris Avantgarde b2b Marco Faraone"),
    mk("ultra27-citadelle", "CITADELLE"),
    mk("ultra27-coexist", "Coexist"),
    mk("ultra27-dash-berlin", "Dash Berlin"),
    mk("ultra27-dylan-brady-b2b-nick-leon", "Dylan Brady b2b Nick Leon"),
    mk("ultra27-eera", "Eera"),
    mk("ultra27-eurohead", "EUROHEAD"),
    mk("ultra27-genesi-b2b-linska", "Genesi b2b Linska"),
    mk("ultra27-giuseppe-ottaviani-b2b-morten", "Giuseppe Ottaviani b2b MORTEN"),
    mk("ultra27-halo", "HALŌ"),
    mk("ultra27-infected-mushroom", "Infected Mushroom"),
    mk("ultra27-inji", "INJI"),
    mk("ultra27-jay-sync", "JAY SYNC"),
    mk("ultra27-jersey", "JERSEY"),
    mk("ultra27-julian-jordan", "Julian Jordan"),
    mk("ultra27-juos-b2b-rommii", "JUOS b2b ROMMII"),
    mk("ultra27-justin-mylo", "Justin Mylo"),
    mk("ultra27-kapuchon", "Kapuchon"),
    mk("ultra27-kasia", "Kasia"),
    mk("ultra27-kaufmann-b2b-victor-ruiz", "Kaufmann b2b Victor Ruiz"),
    mk("ultra27-kimj", "KIMJ"),
    mk("ultra27-kobosil", "Kobosil"),
    mk("ultra27-lavern", "LAVERN"),
    mk("ultra27-lucky", "LUCKY"),
    mk("ultra27-maddix-b2b-the-rocketman", "Maddix b2b The Rocketman"),
    mk("ultra27-malugi", "Malugi"),
    mk("ultra27-mcr-t-b2b-salome", "MCR-T b2b SALOME"),
    mk("ultra27-mykris", "Mykris"),
    mk("ultra27-noam-leshem", "Noam Leshem"),
    mk("ultra27-nome", "Nome"),
    mk("ultra27-nrg2000", "NRG2000"),
    mk("ultra27-olswel", "OLSWEL"),
    mk("ultra27-omiki", "Omiki"),
    mk("ultra27-oscar-l-b2b-sam-wolfe", "Oscar L b2b Sam Wolfe"),
    mk("ultra27-party-monster", "Party Monster"),
    mk("ultra27-perfect-stranger", "Perfect Stranger"),
    mk("ultra27-plastik-funk", "Plastik Funk"),
    mk("ultra27-ranyo", "RANYO"),
    mk("ultra27-roz", "RØZ"),
    mk("ultra27-seth-david", "Seth David"),
    mk("ultra27-sick-individuals", "Sick Individuals"),
    mk("ultra27-solance", "SOLANCE"),
    mk("ultra27-syzy", "SYZY"),
    mk("ultra27-telykast", "TELYKAST"),
    mk("ultra27-vermont", "VERMONT"),
    mk("ultra27-vini-vici", "Vini Vici"),
    mk("ultra27-volkoder", "Volkoder"),
    mk("ultra27-z3lla", "Z3LLA"),
  ];

  const CONFIG = {
    id: "ultra-miami-2027",
    lineupSource: { url: "https://ultramusicfestival.com/lineup", observedAt: "2026-12-22", official: true },
    officialEvent: { website: "https://ultramusicfestival.com/", tickets: "https://ultramusicfestival.com/tickets/miami/", observedAt: "2026-12-03" },
    name: "Ultra Miami 2027",
    shortName: "Ultra Miami",
    brand: "Ultra",
    tagline: "Three days on Biscayne Bay",
    location: "Bayfront Park · Miami, FL",
    locationShort: "Bayfront Park",
    dates: "Mar 26–28, 2027",
    year: 2027,
    // Night Print accent not measured for the 2027 site yet (accent null = neutral print).
    print: { accent: null, source: { url: "https://ultramusicfestival.com/", observedAt: "2026-12-03" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    startMs: Date.UTC(2027, 2, 26, -EDT, 0, 0),    // Fri Mar 26 00:00 local
    endMs:   Date.UTC(2027, 2, 29, 6 - EDT, 0, 0), // Mon Mar 29 06:00 local (bound, not a closing time)
    tz: "America/New_York",
    tzAbbr: "EDT",
    utcOffsetHours: EDT,
    dayDates: {
      1: { y: 2027, m: 2, d: 26, name: "Mar 26–28", short: "TBA",
           midnightUtc: Date.UTC(2027, 2, 26, -EDT, 0, 0) },
    },
    gps: { lat: 25.7752, lng: -80.1866, onSiteRadiusMi: 0.35 },
    venue: {
      name: "Bayfront Park",
      address: "301 Biscayne Blvd, Miami, FL 33132",
      terrain: "downtown bayfront park, outdoors",
    },
    weatherEndpoint: "https://api.weather.gov/points/25.78,-80.19",
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    setTimesProvisional: true,
  };
  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["ultra-miami-2027"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    // Open as lineup-only: available + scheduleTBA, no set times (flip on Jake's word, 2026-12-23).
    registry: { available: true, scheduleTBA: true, accent: "#2CD0D6", emoji: "🌊", region: "North America" },
  };
})();
