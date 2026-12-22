// ═══════════════════════════════════════════════════════════════════════
// EDC THAILAND 2026 — Rhythm Park · Phuket, Thailand
// Dec 18–20, 2026. Insomniac. Second Thai edition of the year.
// ═══════════════════════════════════════════════════════════════════════
// Organizer lineup and timetable, checked 2026-12-13: 127 billings across
// Dec 18–20, 2026, six stages in the published main-festival web grids.
// https://thailand.edc.com/en/lineup/
// https://thailand.edc.com/en/set-times/
// The site formats encoded wall clocks through UTC; the displayed times are
// ICT. Keep the original show day and roll the local calendar after midnight.
// The latest edition pages omit ALLEYCVT and Yanamaste; this list reflects the
// latest published billing, not a cancellation claim. No artist identity join
// with the earlier Sachi Moki printing is inferred.
// Stage labels are from the timetable only. No map geometry was supplied.
// SOURCE hours: NOT OFFICIAL. ra.co/events/2466189, read 2026-11-11, lists
// "Fri 15:00 - Mon 01:00". The official site published no hours page that
// this build could read (its FAQ path 404s). startMs/endMs use the RA span;
// re-check against the official hours before the flip.
// SOURCE gps + address: NOT OFFICIAL. evephuket.com venue listing for
// "Rhythm Park | EDC Thailand", read 2026-11-11 — map point 8.008681,
// 98.315498; "Bandon-Cherngtalay Rd, Bang Tao Beach, Choeng Thale, Thalang
// District, Phuket 83110". A third-party map point, not a survey.
// NO AGE POLICY loaded: none read from an official page.
// NO WEATHER: api.weather.gov covers the US only, so weatherEndpoint is null.
// sunTimes are COMPUTED (NOAA formula, zenith 90.833°, UTC+7).
(function () {
  "use strict";

  const STAGES = [
    { id: "kinetic-field", name: "Kinetic Field", short: "KINETIC", color: "#2dd4bf", size: 1 },
    { id: "circuit-grounds", name: "Circuit Grounds", short: "CIRCUIT", color: "#2dd4bf", size: 1 },
    { id: "neon-garden", name: "Neon Garden", short: "NEON", color: "#2dd4bf", size: 1 },
    { id: "stereo-bloom", name: "Stereo Bloom", short: "STEREO", color: "#2dd4bf", size: 1 },
    { id: "bionic-jungle", name: "Bionic Jungle", short: "BIONIC", color: "#2dd4bf", size: 1 },
    { id: "boombox-stage", name: "Boombox Stage", short: "BOOMBOX", color: "#2dd4bf", size: 1 },
  ];
  const AMENITIES = [];
  const SCHEDULE = {
    // SCHEDULE:BEGIN edc-thailand-2026
    // source: https://thailand.edc.com/en/set-times/ · imported 2026-12-19 · 126 of 126 acts
    "edcth-hanky": ["kinetic-field", "15:30", "17:09"],  // Hanky
    "edcth-sabai": ["kinetic-field", "17:09", "18:09"],  // SABAI
    "edcth-wujackers": ["kinetic-field", "18:09", "19:09"],  // Wujackers
    "edcth-funk-tribu": ["kinetic-field", "19:09", "20:09"],  // Funk Tribu
    "edcth-above-and-beyond": ["kinetic-field", "20:09", "21:24"],  // Above & Beyond
    "edcth-dom-dolla": ["kinetic-field", "21:24", "22:54"],  // Dom Dolla
    "edcth-charlotte-de-witte": ["kinetic-field", "23:02", "00:30"],  // Charlotte de Witte
    "edcth-nghtshift": ["circuit-grounds", "15:30", "17:05"],  // Nghtshift
    "edcth-kamiko": ["circuit-grounds", "17:05", "18:10"],  // Kamiko
    "edcth-dennett": ["circuit-grounds", "18:10", "19:10"],  // Dennett
    "edcth-basstripper": ["circuit-grounds", "19:10", "20:10"],  // Basstripper
    "edcth-peekaboo": ["circuit-grounds", "20:10", "21:10"],  // Peekaboo
    "edcth-andy-c": ["circuit-grounds", "21:10", "22:10"],  // Andy C
    "edcth-atliens": ["circuit-grounds", "22:10", "23:10"],  // ATLiens
    "edcth-leveltronics-subtronics-b2b-level-up": ["circuit-grounds", "23:15", "00:30"],  // Leveltronics (Subtronics B2B Level Up)
    "edcth-ana-rova": ["neon-garden", "15:30", "18:30"],  // Ana Rova
    "edcth-and-friends": ["neon-garden", "18:30", "20:00"],  // &friends
    "edcth-whomadewho-hybrid-dj-set": ["neon-garden", "20:30", "21:00"],  // WhoMadeWho (Hybrid DJ Set)
    "edcth-camelphat": ["neon-garden", "21:30", "23:00"],  // CamelPhat
    "edcth-whomadewho-b2b-rafael": ["neon-garden", "23:00", "02:00"],  // WhoMadeWho B2B Rafael
    "edcth-guide": ["stereo-bloom", "15:30", "17:00"],  // Guide
    "edcth-coop": ["stereo-bloom", "17:00", "18:00"],  // Coop
    "edcth-jackie-hollander": ["stereo-bloom", "18:00", "19:15"],  // Jackie Hollander
    "edcth-omnom": ["stereo-bloom", "19:15", "20:30"],  // OMNOM
    "edcth-kream": ["stereo-bloom", "20:30", "21:45"],  // KREAM
    "edcth-korolova": ["stereo-bloom", "21:45", "23:00"],  // Korolova
    "edcth-odd-mob": ["stereo-bloom", "23:00", "00:30"],  // Odd Mob
    "edcth-jwp": ["bionic-jungle", "15:30", "17:15"],  // JWP.
    "edcth-pnny-collective": ["bionic-jungle", "17:15", "18:30"],  // Pnny Collective
    "edcth-peterblue": ["bionic-jungle", "18:30", "20:00"],  // PETERBLUE
    "edcth-barbara-lago": ["bionic-jungle", "20:00", "21:30"],  // Barbara Lago
    "edcth-adiel-b2b-anne": ["bionic-jungle", "21:30", "23:00"],  // Adiel B2B Annē
    "edcth-noise-mafia-b2b-afem-syko": ["bionic-jungle", "23:00", "00:30"],  // Noise Mafia B2B Afem Syko
    "edcth-b-set-b2b-ex-dee": ["boombox-stage", "16:00", "17:15"],  // B-Set B2B Ex-Dee
    "edcth-sean-fortune": ["boombox-stage", "17:15", "18:30"],  // Sean Fortune
    "edcth-bazerx": ["boombox-stage", "18:30", "19:30"],  // BAZERX
    "edcth-hi3nd": ["boombox-stage", "19:30", "20:30"],  // HI3ND
    "edcth-baiyia": ["boombox-stage", "20:30", "21:30"],  // Baiyia
    "edcth-l33": ["boombox-stage", "21:30", "22:30"],  // l33
    "edcth-siren-th": ["boombox-stage", "22:30", "23:30"],  // Siren (TH)
    "edcth-tini-space": ["boombox-stage", "23:30", "00:30"],  // Tini Space
    "edcth-am-not-joy": ["kinetic-field", "15:30", "17:15"],  // Am Not Joy
    "edcth-kikie": ["kinetic-field", "17:15", "18:30"],  // Kikie
    "edcth-subtronics-sunset-set": ["kinetic-field", "18:30", "19:30"],  // Subtronics (Sunset Set)
    "edcth-kaskade": ["kinetic-field", "19:35", "20:39"],  // Kaskade
    "edcth-james-hype": ["kinetic-field", "20:39", "21:39"],  // James Hype
    "edcth-mau-p": ["kinetic-field", "21:44", "23:04"],  // Mau P
    "edcth-martin-garrix": ["kinetic-field", "23:12", "00:30"],  // Martin Garrix
    "edcth-jaidee": ["circuit-grounds", "15:30", "17:00"],  // Jaidee
    "edcth-kaku": ["circuit-grounds", "17:00", "18:15"],  // Kaku
    "edcth-taiki-nulight": ["circuit-grounds", "18:15", "19:15"],  // Taiki Nulight
    "edcth-space-92-x-popof-present-turbulences": ["circuit-grounds", "19:15", "20:30"],  // Space 92 x Popof Present: Turbulences
    "edcth-kanine-b2b-sota": ["circuit-grounds", "20:30", "21:45"],  // Kanine B2B Sota
    "edcth-restricted": ["circuit-grounds", "21:45", "23:00"],  // Restricted
    "edcth-i-hate-models": ["circuit-grounds", "23:00", "00:30"],  // I Hate Models
    "edcth-noon": ["neon-garden", "15:30", "17:15"],  // NOON
    "edcth-nakadia": ["neon-garden", "17:15", "18:30"],  // Nakadia
    "edcth-supergloss": ["neon-garden", "18:30", "20:00"],  // Supergloss
    "edcth-horsegiirl": ["neon-garden", "20:00", "21:30"],  // horsegiirL
    "edcth-vtss": ["neon-garden", "21:30", "23:00"],  // VTSS
    "edcth-afem-syko-b2b-funk-tribu": ["neon-garden", "23:00", "00:30"],  // Afem Syko B2B Funk Tribu
    "edcth-thanac": ["stereo-bloom", "15:30", "17:00"],  // Thanac
    "edcth-daxson": ["stereo-bloom", "17:00", "18:00"],  // Daxson
    "edcth-alpha-9": ["stereo-bloom", "18:00", "19:00"],  // ALPHA 9
    "edcth-giuseppe-ottaviani": ["stereo-bloom", "19:00", "20:00"],  // Giuseppe Ottaviani
    "edcth-andrew-rayel": ["stereo-bloom", "20:00", "21:00"],  // Andrew Rayel
    "edcth-paul-van-dyk": ["stereo-bloom", "21:00", "22:00"],  // Paul van Dyk
    "edcth-hannah-laing": ["stereo-bloom", "22:00", "23:15"],  // Hannah Laing
    "edcth-marlo": ["stereo-bloom", "23:15", "00:30"],  // MaRLo
    "edcth-ekanan": ["bionic-jungle", "15:30", "17:15"],  // Ekanan
    "edcth-gudfella": ["bionic-jungle", "17:15", "18:30"],  // GUDFELLA
    "edcth-omri": ["bionic-jungle", "18:30", "20:00"],  // OMRI.
    "edcth-alex-wann": ["bionic-jungle", "20:00", "21:30"],  // Alex Wann
    "edcth-rafael": ["bionic-jungle", "21:30", "23:00"],  // Rafael
    "edcth-chasewest": ["bionic-jungle", "23:00", "00:30"],  // ChaseWest
    "edcth-lee-on": ["boombox-stage", "16:00", "17:10"],  // LEE:ON
    "edcth-n-sense": ["boombox-stage", "17:10", "18:05"],  // NØ Sense
    "edcth-certified": ["boombox-stage", "18:05", "19:00"],  // Certified
    "edcth-xulalit": ["boombox-stage", "19:00", "19:55"],  // Xulalit
    "edcth-elsss": ["boombox-stage", "19:55", "20:50"],  // ELSSS
    "edcth-fazad": ["boombox-stage", "20:50", "21:45"],  // Fazad
    "edcth-lisitsyn": ["boombox-stage", "21:45", "22:40"],  // Lisitsyn
    "edcth-yann-lawyer": ["boombox-stage", "22:40", "23:35"],  // Yann Lawyer
    "edcth-sam-linden": ["boombox-stage", "23:35", "00:30"],  // Sam Linden
    "edcth-bravery": ["kinetic-field", "15:30", "17:10"],  // Bravery
    "edcth-juntaro": ["kinetic-field", "17:10", "18:24"],  // Juntaro
    "edcth-carta": ["kinetic-field", "18:24", "19:24"],  // Carta
    "edcth-miss-monique": ["kinetic-field", "19:24", "20:24"],  // Miss Monique
    "edcth-worship": ["kinetic-field", "20:24", "21:39"],  // Worship
    "edcth-green-velvet-b2b-steve-angello": ["kinetic-field", "21:39", "23:09"],  // Steve Angello
    "edcth-dj-snake": ["kinetic-field", "23:17", "00:30"],  // DJ Snake
    "edcth-sundaysundae": ["circuit-grounds", "15:30", "17:00"],  // SundaySundae
    "edcth-osmosis-jones": ["circuit-grounds", "17:00", "18:15"],  // Osmosis Jones
    "edcth-roz": ["circuit-grounds", "18:15", "19:30"],  // RØZ
    "edcth-hamdi": ["circuit-grounds", "19:30", "20:45"],  // Hamdi
    "edcth-sofi-tukker": ["circuit-grounds", "20:45", "22:00"],  // Sofi Tukker
    "edcth-max-styler": ["circuit-grounds", "22:00", "23:15"],  // Max Styler
    "edcth-tiesto": ["circuit-grounds", "23:15", "00:30"],  // Tiësto
    "edcth-mr-sour-b2b-sacha-muki": ["neon-garden", "15:30", "17:15"],  // Mr. Sour B2B Sacha Muki
    "edcth-fifi": ["neon-garden", "17:15", "18:30"],  // FIFI
    "edcth-dean-turnley": ["neon-garden", "18:30", "20:00"],  // Dean Turnley
    "edcth-omar-plus": ["neon-garden", "20:00", "21:30"],  // Omar+
    "edcth-loco-dice": ["neon-garden", "21:30", "23:00"],  // Loco Dice
    "edcth-jamie-jones": ["neon-garden", "23:00", "00:30"],  // Jamie Jones
    "edcth-sihk": ["stereo-bloom", "15:30", "17:15"],  // Sihk
    "edcth-anderex": ["stereo-bloom", "17:15", "18:30"],  // Anderex
    "edcth-coone": ["stereo-bloom", "18:30", "19:30"],  // Coone
    "edcth-showtek-hardstyle-set": ["stereo-bloom", "19:30", "20:30"],  // Showtek Hardstyle Set
    "edcth-darren-styles": ["stereo-bloom", "20:30", "21:30"],  // Darren Styles
    "edcth-sickmode": ["stereo-bloom", "21:30", "22:30"],  // Sickmode
    "edcth-da-tweekaz": ["stereo-bloom", "22:30", "23:30"],  // Da Tweekaz
    "edcth-lil-texas": ["stereo-bloom", "23:30", "00:30"],  // Lil Texas
    "edcth-oxyboy": ["bionic-jungle", "15:30", "17:15"],  // Oxyboy
    "edcth-genji": ["bionic-jungle", "17:15", "18:30"],  // Genji
    "edcth-bella-claxton-b2b-kyle-starkey": ["bionic-jungle", "18:30", "20:00"],  // Bella Claxton B2B Kyle Starkey
    "edcth-quest": ["bionic-jungle", "20:00", "21:30"],  // Quest
    "edcth-noise-mafia-b2b-supergloss": ["bionic-jungle", "21:30", "22:00"],  // Noise Mafia B2B Supergloss
    "edcth-clara-cuve": ["bionic-jungle", "23:00", "00:30"],  // Clara Cuvé
    "edcth-sweetheatt": ["boombox-stage", "16:00", "17:15"],  // Sweetheatt
    "edcth-nobiblack": ["boombox-stage", "17:15", "18:30"],  // Nobiblack
    "edcth-jojoh": ["boombox-stage", "18:30", "19:30"],  // Jojoh
    "edcth-karlie": ["boombox-stage", "19:30", "20:30"],  // Karlie
    "edcth-yao": ["boombox-stage", "20:30", "21:30"],  // YAO
    "edcth-thanawisut-yotmek": ["boombox-stage", "21:30", "22:30"],  // Thanawisut Yotmek
    "edcth-anti-headliner": ["boombox-stage", "22:30", "23:30"],  // Anti Headliner
    "edcth-brenda": ["boombox-stage", "23:30", "00:30"],  // Brenda
    // SCHEDULE:END
  };
  const scheduled = act => {
    const s = SCHEDULE[act.id];
    if (!s) return act;
    const { provisional, ...rest } = act;
    return { ...rest, stage: s[0], start: s[1], end: s[2], day: s[3] ?? act.day,
      bio: "Playing EDC Thailand 2026." };
  };
  const DAY_NAME = { 1: "December 18", 2: "December 19", 3: "December 20" };
  const mk = (id, name, day) => scheduled({
    id, name, genre: "—", country: "—",
    stage: null, day, start: "", end: "", tier: 2,
    img: "linear-gradient(135deg, #2dd4bf, #0b1a2e)",
    bio: "Playing EDC Thailand 2026 on " + DAY_NAME[day] +
         ". Stage and set time have not been verified for this listing.",
    provisional: true,
  });

  const ARTISTS = [
    mk("edcth-and-friends", "&friends", 1),
    mk("edcth-above-and-beyond", "Above & Beyond", 1),
    mk("edcth-adiel-b2b-anne", "Adiel B2B Annē", 1),
    mk("edcth-ana-rova", "Ana Rova", 1),
    mk("edcth-andy-c", "Andy C", 1),
    mk("edcth-atliens", "ATLiens", 1),
    mk("edcth-b-set-b2b-ex-dee", "B-Set B2B Ex-Dee", 1),
    mk("edcth-baiyia", "Baiyia", 1),
    mk("edcth-barbara-lago", "Barbara Lago", 1),
    mk("edcth-basstripper", "Basstripper", 1),
    mk("edcth-bazerx", "BAZERX", 1),
    mk("edcth-camelphat", "CamelPhat", 1),
    mk("edcth-charlotte-de-witte", "Charlotte de Witte", 1),
    mk("edcth-coop", "Coop", 1),
    mk("edcth-dennett", "Dennett", 1),
    mk("edcth-dom-dolla", "Dom Dolla", 1),
    mk("edcth-funk-tribu", "Funk Tribu", 1),
    mk("edcth-guide", "Guide", 1),
    mk("edcth-hanky", "Hanky", 1),
    mk("edcth-hi3nd", "HI3ND", 1),
    mk("edcth-jackie-hollander", "Jackie Hollander", 1),
    mk("edcth-jwp", "JWP.", 1),
    mk("edcth-kamiko", "Kamiko", 1),
    mk("edcth-korolova", "Korolova", 1),
    mk("edcth-kream", "KREAM", 1),
    mk("edcth-l33", "l33", 1),
    mk("edcth-leveltronics-subtronics-b2b-level-up", "Leveltronics (Subtronics B2B Level Up)", 1),
    mk("edcth-nghtshift", "Nghtshift", 1),
    mk("edcth-noise-mafia-b2b-afem-syko", "Noise Mafia B2B Afem Syko", 1),
    mk("edcth-odd-mob", "Odd Mob", 1),
    mk("edcth-omnom", "OMNOM", 1),
    mk("edcth-peekaboo", "Peekaboo", 1),
    mk("edcth-peterblue", "PETERBLUE", 1),
    mk("edcth-pnny-collective", "Pnny Collective", 1),
    mk("edcth-sabai", "SABAI", 1),
    mk("edcth-sean-fortune", "Sean Fortune", 1),
    mk("edcth-siren-th", "Siren (TH)", 1),
    mk("edcth-tini-space", "Tini Space", 1),
    mk("edcth-whomadewho-hybrid-dj-set", "WhoMadeWho (Hybrid DJ Set)", 1),
    // RE-READ 2026-12-19 (festival live, cache-busted): the organizer's day-1
    // set times bill Neon Garden 23:00-02:00 as "WhoMadeWho B2B Rafael", one
    // act. Plursky had no row for it. Rafael's solo day-2 Bionic Jungle set is
    // unchanged.
    // https://thailand.edc.com/en/set-times/day-1/
    mk("edcth-whomadewho-b2b-rafael", "WhoMadeWho B2B Rafael", 1),
    mk("edcth-wujackers", "Wujackers", 1),
    mk("edcth-afem-syko-b2b-funk-tribu", "Afem Syko B2B Funk Tribu", 2),
    mk("edcth-alex-wann", "Alex Wann", 2),
    mk("edcth-alpha-9", "ALPHA 9", 2),
    mk("edcth-am-not-joy", "Am Not Joy", 2),
    mk("edcth-andrew-rayel", "Andrew Rayel", 2),
    mk("edcth-certified", "Certified", 2),
    mk("edcth-chasewest", "ChaseWest", 2),
    mk("edcth-daxson", "Daxson", 2),
    mk("edcth-ekanan", "Ekanan", 2),
    mk("edcth-elsss", "ELSSS", 2),
    mk("edcth-fazad", "Fazad", 2),
    mk("edcth-giuseppe-ottaviani", "Giuseppe Ottaviani", 2),
    mk("edcth-gudfella", "GUDFELLA", 2),
    mk("edcth-hannah-laing", "Hannah Laing", 2),
    mk("edcth-horsegiirl", "horsegiirL", 2),
    mk("edcth-i-hate-models", "I Hate Models", 2),
    mk("edcth-jaidee", "Jaidee", 2),
    mk("edcth-james-hype", "James Hype", 2),
    mk("edcth-kaku", "Kaku", 2),
    mk("edcth-kanine-b2b-sota", "Kanine B2B Sota", 2),
    mk("edcth-kaskade", "Kaskade", 2),
    mk("edcth-kikie", "Kikie", 2),
    mk("edcth-lee-on", "LEE:ON", 2),
    mk("edcth-lisitsyn", "Lisitsyn", 2),
    mk("edcth-marlo", "MaRLo", 2),
    mk("edcth-martin-garrix", "Martin Garrix", 2),
    mk("edcth-mau-p", "Mau P", 2),
    mk("edcth-nakadia", "Nakadia", 2),
    mk("edcth-noon", "NOON", 2),
    mk("edcth-n-sense", "NØ Sense", 2),
    mk("edcth-omri", "OMRI.", 2),
    mk("edcth-paul-van-dyk", "Paul van Dyk", 2),
    mk("edcth-rafael", "Rafael", 2),
    mk("edcth-restricted", "Restricted", 2),
    mk("edcth-sam-linden", "Sam Linden", 2),
    mk("edcth-space-92-x-popof-present-turbulences", "Space 92 x Popof Present: Turbulences", 2),
    mk("edcth-subtronics-sunset-set", "Subtronics (Sunset Set)", 2),
    mk("edcth-supergloss", "Supergloss", 2),
    mk("edcth-taiki-nulight", "Taiki Nulight", 2),
    mk("edcth-thanac", "Thanac", 2),
    mk("edcth-vtss", "VTSS", 2),
    mk("edcth-xulalit", "Xulalit", 2),
    mk("edcth-yann-lawyer", "Yann Lawyer", 2),
    mk("edcth-anderex", "Anderex", 3),
    mk("edcth-anti-headliner", "Anti Headliner", 3),
    mk("edcth-bella-claxton-b2b-kyle-starkey", "Bella Claxton B2B Kyle Starkey", 3),
    mk("edcth-bravery", "Bravery", 3),
    mk("edcth-brenda", "Brenda", 3),
    mk("edcth-carta", "Carta", 3),
    mk("edcth-clara-cuve", "Clara Cuvé", 3),
    mk("edcth-coone", "Coone", 3),
    mk("edcth-da-tweekaz", "Da Tweekaz", 3),
    mk("edcth-darren-styles", "Darren Styles", 3),
    mk("edcth-dean-turnley", "Dean Turnley", 3),
    mk("edcth-dj-snake", "DJ Snake", 3),
    mk("edcth-fifi", "FIFI", 3),
    mk("edcth-genji", "Genji", 3),
    // RE-READ 2026-12-18 (festival live): the organizer's lineup and day-3
    // set times now bill this Kinetic Field slot (Sun 21:39-23:09, unchanged)
    // as Steve Angello alone; Green Velvet is on neither page. The id is kept
    // so saved picks carry over (same rule as III Points #318).
    // https://thailand.edc.com/en/lineup/
    // https://thailand.edc.com/en/set-times/day-3/
    // Not a cancellation claim for Green Velvet.
    mk("edcth-green-velvet-b2b-steve-angello", "Steve Angello", 3),
    mk("edcth-hamdi", "Hamdi", 3),
    mk("edcth-jamie-jones", "Jamie Jones", 3),
    mk("edcth-jojoh", "Jojoh", 3),
    mk("edcth-juntaro", "Juntaro", 3),
    mk("edcth-karlie", "Karlie", 3),
    mk("edcth-lil-texas", "Lil Texas", 3),
    mk("edcth-loco-dice", "Loco Dice", 3),
    mk("edcth-max-styler", "Max Styler", 3),
    mk("edcth-miss-monique", "Miss Monique", 3),
    mk("edcth-mr-sour-b2b-sacha-muki", "Mr. Sour B2B Sacha Muki", 3),
    mk("edcth-nobiblack", "Nobiblack", 3),
    mk("edcth-noise-mafia-b2b-supergloss", "Noise Mafia B2B Supergloss", 3),
    mk("edcth-omar-plus", "Omar+", 3),
    mk("edcth-osmosis-jones", "Osmosis Jones", 3),
    mk("edcth-oxyboy", "Oxyboy", 3),
    mk("edcth-quest", "Quest", 3),
    mk("edcth-roz", "RØZ", 3),
    // Showtek: the organizer prints this set bare; the "Hardstyle Set" tag in
    // the id and name was lifted by ruling (kept as the stable id).
    mk("edcth-showtek-hardstyle-set", "Showtek Hardstyle Set", 3),
    mk("edcth-sickmode", "Sickmode", 3),
    mk("edcth-sihk", "Sihk", 3),
    mk("edcth-sofi-tukker", "Sofi Tukker", 3),
    mk("edcth-sundaysundae", "SundaySundae", 3),
    mk("edcth-sweetheatt", "Sweetheatt", 3),
    mk("edcth-thanawisut-yotmek", "Thanawisut Yotmek", 3),
    mk("edcth-tiesto", "Tiësto", 3),
    mk("edcth-worship", "Worship", 3),
    mk("edcth-yao", "YAO", 3),
  ];

  const CONFIG = {
    id: "edc-thailand-2026",
    lineupSource: { url: "https://thailand.edc.com/en/lineup/", observedAt: "2026-12-13", official: true },
    scheduleSource: { url: "https://thailand.edc.com/en/set-times/", observedAt: "2026-12-13", official: true },
    name: "EDC Thailand 2026",
    shortName: "EDC Thailand",
    brand: "EDC Thailand",
    tagline: "Under the Electric Sky in Phuket",
    location: "Rhythm Park · Phuket, Thailand",
    locationShort: "Rhythm Park",
    dates: "Dec 18–20, 2026",
    year: 2026,
    print: { accent: null, source: { url: "https://thailand.edc.com/en/", observedAt: "2026-11-11" }, note: "Not measured yet; read the site's own CSS before setting a first-party colour." },
    officialEvent: {
      website: "https://thailand.edc.com/en/",
      tickets: "https://thailand.edc.com/en/tickets/",
      observedAt: "2026-11-22",
    },
    // Thailand is ICT (UTC+7), no DST. Hours from RA, not official (header).
    startMs: Date.UTC(2026, 11, 18, 8, 0, 0),   // Dec 18 15:00 ICT
    endMs: Date.UTC(2026, 11, 20, 18, 0, 0),    // Dec 21 01:00 ICT
    tz: "Asia/Bangkok",
    tzAbbr: "ICT",
    utcOffsetHours: 7,
    dayDates: {
      1: { y: 2026, m: 11, d: 18, name: "Friday", short: "FRI",
           midnightUtc: Date.UTC(2026, 11, 17, 17, 0, 0) },
      2: { y: 2026, m: 11, d: 19, name: "Saturday", short: "SAT",
           midnightUtc: Date.UTC(2026, 11, 18, 17, 0, 0) },
      3: { y: 2026, m: 11, d: 20, name: "Sunday", short: "SUN",
           midnightUtc: Date.UTC(2026, 11, 19, 17, 0, 0) },
    },
    // Computed (NOAA formula) at the gps point, ICT.
    sunTimes: {
      1: { rise: "06:33", set: "18:13" },
      2: { rise: "06:34", set: "18:13" },
      3: { rise: "06:34", set: "18:14" },
    },
    gps: { lat: 8.008681, lng: 98.315498, onSiteRadiusMi: 0.4 },
    venue: {
      name: "Rhythm Park",
      address: "Bandon-Cherngtalay Rd, Bang Tao Beach, Choeng Thale, Thalang District, Phuket 83110, Thailand",
      terrain: "open festival grounds near Bang Tao Beach",
    },
    weatherEndpoint: null,
    mainStageId: null,
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    // A secondary planner reports a "Binary Beach" program outside the six
    // published timetable grids; no first-party December timetable for it was
    // found, so the stage count is scoped to the published timetable.
    stageScope: "in its published timetable",
    setTimesProvisional: false,
  };

  // Acts the organizer billed and then dropped. Both were on the day-1 set
  // times when Plursky imported them on 2026-12-16; the cache-busted re-read
  // on 2026-12-19 lists neither on the lineup or any set-times day. Day 1
  // Neon Garden now runs Ana Rova 15:30-18:30, then WhoMadeWho B2B Rafael
  // from 23:00. Kept OUT of ARTISTS so no screen, count or search shows them;
  // kept HERE so a re-bill is a one-line re-add with the same id, which
  // brings any saved pick back with it. Not a cancellation claim.
  const SETTIMES_D1 = "https://thailand.edc.com/en/set-times/day-1/";
  const REMOVED_FROM_LINEUP = [
    { id: "edcth-baggi", name: "Baggi", lastSeen: "2026-12-16", removedFrom: { url: SETTIMES_D1, observedAt: "2026-12-19", evidence: "Day-1 Neon Garden 17:15-18:30 now part of Ana Rova's 15:30-18:30; also absent from https://thailand.edc.com/en/lineup/" } },
    { id: "edcth-vintage-culture", name: "Vintage Culture", lastSeen: "2026-12-16", removedFrom: { url: SETTIMES_D1, observedAt: "2026-12-19", evidence: "Day-1 Neon Garden 23:00 slot now billed WhoMadeWho B2B Rafael; also absent from https://thailand.edc.com/en/lineup/" } },
  ].map(r => ({ ...r, reAdd: `mk("${r.id}", "${r.name}", 1)` }));

  window.PLURSKY_FESTIVALS = window.PLURSKY_FESTIVALS || {};
  window.PLURSKY_FESTIVALS["edc-thailand-2026"] = {
    config: CONFIG, stages: STAGES, artists: ARTISTS, amenities: AMENITIES,
    removedFromLineup: REMOVED_FROM_LINEUP,
    registry: { available: true, scheduleTBA: false, accent: "#2dd4bf", emoji: "🏝️", region: "Asia" },
  };
})();
