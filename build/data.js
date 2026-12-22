var FESTIVAL_CONFIG = {
  id: "edc-lv-2026",
  scheduleSource: {
    url: "https://festivaldust.com/",
    observedAt: "2026-05",
    official: false
  },
  name: "EDC Las Vegas 2026",
  shortName: "EDC LV 2026",
  brand: "EDC",
  tagline: "Three nights under the electric sky",
  location: "Las Vegas Motor Speedway · Las Vegas, NV",
  locationShort: "Las Vegas Motor Speedway",
  dates: "May 15–17, 2026",
  year: 2026,
  guide: [{
    id: "gates",
    icon: "🚪",
    title: "Gates & entry",
    items: ["Gates open 4 PM Friday\u2013Sunday. Music runs 7\u00a0PM\u00a0\u2013\u00a05:30\u00a0AM.", "Bring a valid government-issued photo ID. 18+ event.", "Wristband activates online before you arrive — don't show up with it unpaired.", "One re-entry per day, only between 4 PM and midnight.", "Clear bag, max 12\" × 6\" × 12\". Hydration packs OK if empty."]
  }, {
    id: "lingo",
    icon: "🗣️",
    title: "Words you'll hear",
    items: ["PLUR — Peace, Love, Unity, Respect. The unspoken code.", "Kandi — beaded bracelets. Trade them with strangers.", "Totem — tall flag/sign so your group can find you in the crowd.", "Sunrise set — the legendary final set as the sun comes up at Kinetic Field.", "Headliner — top-billed act, usually 11 PM – 5 AM at the biggest stages.", "B2B — back-to-back DJ set; two artists trading on the decks."]
  }, {
    id: "survive",
    icon: "💧",
    title: "Survive the desert",
    items: ["Drink water before you're thirsty. Free refill stations all over the map (tap the 💧 chip).", "Days are warm (~70°F), nights are cold (~50°F). Bring a light jacket.", "Earplugs. Your future self will thank you.", "Eat real food before headliners. The food halls in Daisy Lane stay open all night.", "If you or a friend feels off, the Ground Control & GroundedSpace tents are no-questions-asked safe spaces."]
  }, {
    id: "travel",
    icon: "🚌",
    title: "Getting there & back",
    items: ["Shuttles run from Strip hotels all night. Last departure ~5:30 AM.", "Driving: lots fill 6–8 PM, exiting at 5 AM is a 90-min crawl.", "Rideshare: Uber/Lyft pickup is the South Lot — tap the 🚗 button on the map for one-tap deep links.", "Phone signal at the venue is unreliable. Set a meeting point with your group BEFORE entering."]
  }, {
    id: "day1",
    icon: "🌅",
    title: "Recommended Day 1",
    items: ["Arrive by 7 PM. Walk the perimeter once to find your bearings — it's huge.", "Hit Kinetic Field for the opening; the stage drop at sundown is the moment.", "Anchor for one full headliner set, then wander. Don't try to chase 12 sets.", "Eat at midnight. Sleep is for after the sunrise set.", "End at Cosmic Meadow, Stereo Bloom, or stay at Kinetic for the sunrise."]
  }],
  print: {
    accent: "#ED3895",
    source: {
      url: "https://lasvegas.edc.com/wp-content/assets/css/edc-las-vegas.min.css?ver=2.2.41",
      observedAt: "2026-10-09",
      seenAs: "Site stylesheet: `a { color:#ed3895 }`, `button { background-color:#ed3895 }`, `.button--outline` border/text; hover darkens to #db187c (10 uses, the most of any non-grey colour).",
      confidence: "high"
    },
    note: "No <meta theme-color> (the only custom property is WordPress's admin default #007cba), so the first-party sheet's link + primary-button colour is the accent."
  },
  officialEvent: {
    website: "https://lasvegas.edc.com/",
    observedAt: "2026-09-10",
    frozenAgainstRollover: true
  },
  startMs: Date.UTC(2026, 4, 16, 0, 0, 0),
  endMs: Date.UTC(2026, 4, 18, 12, 0, 0),
  tz: "America/Los_Angeles",
  tzAbbr: "PDT",
  utcOffsetHours: -7,
  dayDates: {
    1: {
      y: 2026,
      m: 4,
      d: 15,
      name: "Friday",
      short: "FRI",
      midnightUtc: Date.UTC(2026, 4, 15, 7, 0, 0)
    },
    2: {
      y: 2026,
      m: 4,
      d: 16,
      name: "Saturday",
      short: "SAT",
      midnightUtc: Date.UTC(2026, 4, 16, 7, 0, 0)
    },
    3: {
      y: 2026,
      m: 4,
      d: 17,
      name: "Sunday",
      short: "SUN",
      midnightUtc: Date.UTC(2026, 4, 17, 7, 0, 0)
    }
  },
  sunTimes: {
    1: {
      rise: "05:36",
      set: "19:34"
    },
    2: {
      rise: "05:35",
      set: "19:35"
    },
    3: {
      rise: "05:34",
      set: "19:36"
    }
  },
  lastShuttleHHMM: "05:45",
  gps: {
    lat: 36.27370,
    lng: -115.0125,
    onSiteRadiusMi: 0.5
  },
  rideshareGps: {
    lat: 36.258,
    lng: -115.011,
    label: "South Lot · Rideshare Pickup",
    note: "Drivers can't enter the venue. Walk south through the rideshare gate."
  },
  venue: {
    name: "Las Vegas Motor Speedway",
    address: "7000 N Las Vegas Blvd, Las Vegas, NV 89115",
    trackLengthMi: 1.5,
    trackShape: "tri-oval",
    bankingTurnsDeg: 20,
    bankingStraightsDeg: 9,
    ovalBounds: {
      north: 36.27520,
      south: 36.26790,
      west: -115.01700,
      east: -115.00540
    },
    ovalCenter: {
      lat: 36.27155,
      lng: -115.01120
    },
    festivalBounds: {
      north: 36.27780,
      south: 36.26720,
      west: -115.01740,
      east: -115.00500
    },
    footprint: [[36.26972, -115.00983], [36.27166, -115.00693], [36.27282, -115.00580], [36.27430, -115.00576], [36.27543, -115.00693], [36.27567, -115.00873], [36.27535, -115.01057], [36.27469, -115.01232], [36.27360, -115.01363], [36.27164, -115.01474], [36.27014, -115.01479], [36.26900, -115.01363], [36.26874, -115.01182], [36.26951, -115.01015]]
  },
  gpsAnchors: [{
    stageId: "kinetic",
    lat: 36.27512,
    lng: -115.01180,
    src: "poster"
  }, {
    stageId: "cosmic",
    lat: 36.27370,
    lng: -115.01480,
    src: "poster"
  }, {
    stageId: "basspod",
    lat: 36.27075,
    lng: -115.01230,
    src: "poster"
  }, {
    stageId: "quantum",
    lat: 36.27433,
    lng: -115.01026,
    src: "poster"
  }, {
    stageId: "bionic",
    lat: 36.27544,
    lng: -115.01386,
    src: "poster"
  }, {
    stageId: "stereo",
    lat: 36.27404,
    lng: -115.01285,
    src: "poster"
  }, {
    stageId: "neon",
    lat: 36.27218,
    lng: -115.01010,
    src: "poster"
  }, {
    stageId: "waste",
    lat: 36.27179,
    lng: -115.01366,
    src: "poster"
  }, {
    stageId: "circuit",
    lat: 36.27088,
    lng: -115.01068,
    src: "poster"
  }],
  crowdAnchors: [{
    stageId: "kinetic",
    lat: 36.27395,
    lng: -115.00714,
    n: 11,
    nights: 2,
    spreadM: 85,
    soleSetInWindow: true,
    measuredAt: "2026-08-29",
    source: "jake-edc2026-batch1+2"
  }, {
    stageId: "circuit",
    lat: 36.27003,
    lng: -115.01105,
    n: 6,
    nights: 1,
    spreadM: 20,
    soleSetInWindow: true,
    measuredAt: "2026-08-29",
    source: "jake-edc2026-batch2"
  }],
  setClocks: {
    k9: {
      wallZeroMs: 1778930031265,
      spreadMs: 760,
      n: 4,
      recordingMs: 4431000,
      recording: "https://www.youtube.com/watch?v=is834eCbUD4",
      tracklistUrl: "https://www.1001tracklists.com/tracklist/1bjg9vut/charlotte-de-witte-kineticfield-edc-las-vegas-united-states-2026-05-15.html",
      measuredAt: "2026-12-18",
      source: "jake-edc2026-clips"
    },
    k6: {
      wallZeroMs: 1778916719810,
      spreadMs: 880,
      n: 4,
      recordingMs: 4105000,
      recording: "https://www.youtube.com/watch?v=3AQ_Srbe1lQ",
      tracklistUrl: "https://www.1001tracklists.com/tracklist/m7df3c1/the-chainsmokers-kineticfield-edc-las-vegas-united-states-2026-05-15.html",
      measuredAt: "2026-12-18",
      source: "jake-edc2026-clips"
    }
  },
  weatherEndpoint: "https://api.weather.gov/points/36.27,-115.01",
  mainStageId: "kinetic",
  mapImage: "edc-map-2026.jpg",
  mapGeoref: {
    image: "geo-maps/edc-lv-2026.webp",
    bounds: [-115.0149509, 36.2686557, -115.0055499, 36.2757255],
    model: "tps",
    ties: "map-sources/edc-lv-2026-geo-ties.json",
    rmsM: 13.2,
    looRmsM: 13.2
  },
  mapSource: {
    url: "https://lasvegas.edc.com/festival-map/",
    observedAt: "2026-09-24",
    mapYear: 2026
  },
  mapStyle: "image-overlay",
  mapPrintsStageNames: true,
  mapArtIsGeoregistered: false,
  placeLabel: "DAISY LANE",
  gates: [{
    label: "GATE S",
    x: 76,
    y: 10
  }, {
    label: "GATE C/D",
    x: 9,
    y: 44
  }, {
    label: "GATE P",
    x: 18,
    y: 91
  }],
  landmarks: [{
    label: "KINETIC TRAIL",
    x: 38.3,
    y: 21.4,
    rot: -55,
    color: "rgba(251,191,36,0.85)",
    size: 6.8,
    ls: 1.6
  }, {
    label: "MEMORY LANE",
    x: 25.0,
    y: 55.3,
    rot: -90,
    color: "rgba(247,237,224,0.7)",
    size: 6.8,
    ls: 1.6
  }, {
    label: "POWER PATH",
    x: 51.8,
    y: 46.4,
    rot: -90,
    color: "rgba(167,139,250,0.85)",
    size: 6.8,
    ls: 1.6
  }, {
    label: "RAINBOW ROAD",
    x: 47.9,
    y: 67.1,
    rot: -90,
    color: "rgba(244,114,182,0.85)",
    size: 6.8,
    ls: 1.6
  }, {
    label: "ELECTRIC AVENUE",
    x: 35.6,
    y: 71.9,
    rot: 0,
    color: "rgba(252,211,77,0.95)",
    size: 6.8,
    ls: 2.0
  }, {
    label: "BASS LANE",
    x: 44.3,
    y: 82.1,
    rot: -90,
    color: "rgba(96,165,250,0.85)",
    size: 6.5,
    ls: 1.6
  }, {
    label: "NOMADS ALLEY",
    x: 28.7,
    y: 77.1,
    rot: -22,
    color: "rgba(247,237,224,0.7)",
    size: 6.5,
    ls: 1.5
  }, {
    label: "DAISY FIELDS",
    x: 28.2,
    y: 22.4,
    rot: 0,
    color: "rgba(252,211,77,0.85)",
    size: 5.8,
    ls: 1.4
  }, {
    label: "NOMADS LAND",
    x: 32.2,
    y: 87.2,
    rot: 0,
    color: "rgba(252,211,77,0.95)",
    size: 6.5,
    ls: 1.6
  }, {
    label: "RAINBOW BAZAAR",
    x: 34.5,
    y: 46.2,
    rot: 0,
    color: "rgba(255,255,255,0.92)",
    size: 5.8,
    ls: 1.4
  }, {
    label: "DOWNTOWN EDC",
    x: 36.5,
    y: 61.8,
    rot: 0,
    color: "rgba(251,191,36,0.95)",
    size: 6.5,
    ls: 1.6
  }, {
    label: "FLOWER TUNNEL",
    x: 40.8,
    y: 29.2,
    rot: 0,
    color: "rgba(244,114,182,0.9)",
    size: 6.2,
    ls: 1.5
  }, {
    label: "PIXEL FOREST",
    x: 58.3,
    y: 64.0,
    rot: 0,
    color: "rgba(244,114,182,0.85)",
    size: 6.2,
    ls: 1.5
  }, {
    label: "NOMADS PORTAL",
    x: 33.2,
    y: 75.6,
    rot: 0,
    color: "rgba(244,114,182,0.85)",
    size: 5.6,
    ls: 1.4
  }]
};
var FESTIVAL = FESTIVAL_CONFIG;
var FESTIVALS_REGISTRY = [{
  config: FESTIVAL_CONFIG,
  available: true,
  accent: "#e85d2e",
  emoji: "🌵",
  region: "North America"
}, {
  config: {
    id: "electric-forest-2027",
    officialEvent: {
      website: "https://www.electricforest.com/",
      observedAt: "2026-12-04"
    },
    mapSource: {
      url: "https://www.electricforestfestival.com/maps",
      observedAt: "2026-09-24",
      mapYear: 2026
    },
    name: "Electric Forest 2027",
    shortName: "Forest 2027",
    brand: "Electric Forest",
    tagline: "Four days under the electric canopy",
    location: "Double JJ Ranch · Rothbury, MI",
    locationShort: "Double JJ Ranch",
    dates: "Jun 24–27, 2027",
    year: 2027,
    print: {
      accent: "#6244BB",
      source: {
        url: "https://www.electricforestfestival.com/",
        observedAt: "2026-10-09",
        seenAs: "Inline <style> in the homepage HTML: `.c-button.primary { background-color:#6244BB; border:3px solid #6244BB }`, `a:hover { color:#6244BB }`, `.c-primaryButton:hover` text/border (21 uses); the AEG template sheet style.v3.css carries no site colour.",
        confidence: "high"
      },
      note: "No <meta theme-color> and no custom properties; the site-specific inline CSS makes purple #6244BB the primary button and link-hover colour (dark green #2d4031 is used for borders/pass headers, teal #02A1A9 for info bars)."
    }
  },
  available: false,
  accent: "#34d399",
  emoji: "🌲",
  region: "North America"
}, {
  config: {
    id: "das-energi-2027",
    officialEvent: {
      website: "https://dasenergifestival.com/info-faq/",
      observedAt: "2026-12-04"
    },
    name: "Das Energi 2027",
    shortName: "Das Energi",
    brand: "Das Energi",
    tagline: "Three nights on the shore of the Great Salt Lake",
    location: "The Great Saltair · Magna, UT",
    locationShort: "The Great Saltair",
    dates: "Aug 6–8, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://dasenergifestival.com/",
        observedAt: "2026-11-10"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#22d3ee",
  emoji: "⚡",
  region: "North America"
}, {
  config: {
    id: "movement-2027",
    officialEvent: {
      website: "https://movementfestival.com/",
      observedAt: "2026-11-11"
    },
    name: "Movement 2027",
    shortName: "Movement",
    brand: "Movement",
    tagline: "Memorial Day weekend of techno in downtown Detroit",
    location: "Hart Plaza · Detroit, MI",
    locationShort: "Hart Plaza",
    dates: "May 29–31, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://movementfestival.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#94a3b8",
  emoji: "🏙️",
  region: "North America"
}, {
  config: {
    id: "shambhala-2027",
    officialEvent: {
      website: "https://www.shambhalamusicfestival.com/",
      observedAt: "2026-11-11"
    },
    name: "Shambhala 2027",
    shortName: "Shambhala",
    brand: "Shambhala",
    tagline: "Four nights on a family farm in the Kootenays",
    location: "Salmo River Ranch · Salmo, BC",
    locationShort: "Salmo River Ranch",
    dates: "Jul 23–26, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.shambhalamusicfestival.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#4ade80",
  emoji: "🌲",
  region: "North America"
}, {
  config: {
    id: "defqon1-2027",
    officialEvent: {
      website: "https://www.defqon1.com/",
      observedAt: "2026-11-11"
    },
    name: "Defqon.1 2027",
    shortName: "Defqon.1",
    brand: "Defqon.1",
    tagline: "Four days of hardstyle in the Dutch polder",
    location: "Biddinghuizen, Netherlands",
    locationShort: "Biddinghuizen",
    dates: "Jun 24–27, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.defqon1.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#ef4444",
  emoji: "⚔️",
  region: "Europe"
}, {
  config: {
    id: "untold-2027",
    officialEvent: {
      website: "https://untold.com/",
      observedAt: "2026-11-11"
    },
    name: "Untold 2027",
    shortName: "Untold",
    brand: "Untold",
    tagline: "Four nights in the heart of Transylvania",
    location: "Cluj-Napoca, Romania",
    locationShort: "Cluj-Napoca",
    dates: "Aug 5–8, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://untold.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#c084fc",
  emoji: "🏰",
  region: "Europe"
}, {
  config: {
    id: "creamfields-2027",
    officialEvent: {
      website: "https://www.creamfields.com/",
      observedAt: "2026-11-11"
    },
    name: "Creamfields 2027",
    shortName: "Creamfields",
    brand: "Creamfields",
    tagline: "Bank holiday weekend in the Cheshire fields",
    location: "Daresbury · Cheshire, UK",
    locationShort: "Daresbury",
    dates: "Aug 26–29, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.creamfields.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#a855f7",
  emoji: "🍦",
  region: "Europe"
}, {
  config: {
    id: "kappa-futurfestival-2027",
    officialEvent: {
      website: "https://www.kappafuturfestival.it/",
      observedAt: "2026-11-11"
    },
    name: "Kappa FuturFestival 2027",
    shortName: "Kappa FuturFestival",
    brand: "Kappa FuturFestival",
    tagline: "Noon to midnight in a Turin industrial park",
    location: "Parco Dora · Turin, Italy",
    locationShort: "Parco Dora",
    dates: "Jul 2–4, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.kappafuturfestival.it/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#38bdf8",
  emoji: "🏭",
  region: "Europe"
}, {
  config: {
    id: "ultra-europe-2027",
    officialEvent: {
      website: "https://ultraeurope.com/",
      observedAt: "2026-11-11"
    },
    name: "Ultra Europe 2027",
    shortName: "Ultra Europe",
    brand: "Ultra Europe",
    tagline: "Three nights on the Adriatic coast",
    location: "Split, Croatia",
    locationShort: "Split",
    dates: "Jul 9–11, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://ultraeurope.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#3b82f6",
  emoji: "⛵",
  region: "Europe"
}, {
  config: {
    id: "awakenings-2027",
    officialEvent: {
      website: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/",
      observedAt: "2026-11-11"
    },
    name: "Awakenings Festival 2027",
    shortName: "Awakenings",
    brand: "Awakenings",
    tagline: "Three days of techno in the Dutch countryside",
    location: "Hilvarenbeek, Netherlands",
    locationShort: "Hilvarenbeek",
    dates: "Jul 9–11, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.awakenings.com/en/events/2027/07/awakenings-festival-2027/399344/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#e5e7eb",
  emoji: "🌘",
  region: "Europe"
}, {
  config: {
    id: "parookaville-2027",
    officialEvent: {
      website: "https://www.parookaville.com/en/info",
      observedAt: "2026-11-11"
    },
    name: "Parookaville 2027",
    shortName: "Parookaville",
    brand: "Parookaville",
    tagline: "A festival city on a German airfield",
    location: "Airport Weeze · Weeze, Germany",
    locationShort: "Airport Weeze",
    dates: "Jul 16–18, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.parookaville.com/en/info",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#facc15",
  emoji: "🏘️",
  region: "Europe"
}, {
  config: {
    id: "electric-love-2027",
    officialEvent: {
      website: "https://www.electriclove.at/en/electriclove2027/",
      observedAt: "2026-11-11"
    },
    name: "Electric Love 2027",
    shortName: "Electric Love",
    brand: "Electric Love",
    tagline: "Three summer days near Salzburg",
    location: "Salzburg, Austria",
    locationShort: "Salzburg",
    dates: "Jul 8–10, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.electriclove.at/en/electriclove2027/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f43f5e",
  emoji: "💘",
  region: "Europe"
}, {
  config: {
    id: "bass-coast-2027",
    officialEvent: {
      website: "https://basscoast.ca/",
      observedAt: "2026-11-11"
    },
    name: "Bass Coast 2027",
    shortName: "Bass Coast",
    brand: "Bass Coast",
    tagline: "Bass music and art in the BC interior",
    location: "Merritt, BC",
    locationShort: "Merritt",
    dates: "Jul 9–12, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://basscoast.ca/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#14b8a6",
  emoji: "🏔️",
  region: "North America"
}, {
  config: {
    id: "ultra-miami-2027",
    officialEvent: {
      website: "https://ultramusicfestival.com/",
      tickets: "https://ultramusicfestival.com/tickets/miami/",
      observedAt: "2026-12-03"
    },
    name: "Ultra Miami 2027",
    shortName: "Ultra Miami",
    brand: "Ultra",
    tagline: "Three days on Biscayne Bay",
    location: "Bayfront Park · Miami, FL",
    locationShort: "Bayfront Park",
    dates: "Mar 26–28, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://ultramusicfestival.com/",
        observedAt: "2026-12-03"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#2CD0D6",
  emoji: "🌊",
  region: "North America"
}, {
  config: {
    id: "outside-lands-2027",
    officialEvent: {
      website: "https://sfoutsidelands.com/",
      observedAt: "2026-12-03"
    },
    name: "Outside Lands 2027",
    shortName: "Outside Lands",
    brand: "Outside Lands",
    tagline: "Three days of fog in Golden Gate Park",
    location: "Golden Gate Park · San Francisco, CA",
    locationShort: "Golden Gate Park",
    dates: "Aug 6–8, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://sfoutsidelands.com/",
        observedAt: "2026-12-03"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#22c55e",
  emoji: "🌁",
  region: "North America"
}, {
  config: {
    id: "edc-orlando-2027",
    officialEvent: {
      website: "https://orlando.edc.com/",
      observedAt: "2026-12-03"
    },
    name: "EDC Orlando 2027",
    shortName: "EDC Orlando",
    brand: "EDC",
    tagline: "Three nights under the kinetic Florida sky",
    location: "Tinker Field · Orlando, FL",
    locationShort: "Tinker Field",
    dates: "Nov 5–7, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://orlando.edc.com/",
        observedAt: "2026-12-03"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#22c55e",
  emoji: "🌴",
  region: "North America"
}, {
  config: {
    id: "edc-lv-2027",
    officialEvent: {
      website: "https://lasvegas.edc.com/",
      tickets: "https://edclasvegas.frontgatetickets.com/",
      observedAt: "2026-11-16"
    },
    name: "EDC Las Vegas 2027",
    shortName: "EDC Las Vegas",
    brand: "EDC",
    tagline: "Two weekends at Las Vegas Motor Speedway",
    location: "Las Vegas Motor Speedway · Las Vegas, NV",
    locationShort: "Las Vegas Motor Speedway",
    dates: "May 14–16 & 21–23, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://lasvegas.edc.com/",
        observedAt: "2026-11-16"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#ec4899",
  emoji: "🌼",
  region: "North America"
}, {
  config: {
    id: "tomorrowland-brasil-2027",
    officialEvent: {
      website: "https://brasil.tomorrowland.com/",
      observedAt: "2026-11-11"
    },
    name: "Tomorrowland Brasil 2027",
    shortName: "Tomorrowland Brasil",
    brand: "Tomorrowland",
    tagline: "Three days of Tomorrowland in São Paulo state",
    location: "Itu, Brazil",
    locationShort: "Itu",
    dates: "Apr 30 – May 2, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://brasil.tomorrowland.com/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#22c55e",
  emoji: "🦜",
  region: "Latin America"
}, {
  config: {
    id: "primavera-sound-2027",
    officialEvent: {
      website: "https://www.primaverasound.com/en/barcelona",
      observedAt: "2026-11-11"
    },
    name: "Primavera Sound Barcelona 2027",
    shortName: "Primavera Sound",
    brand: "Primavera Sound",
    tagline: "The 25th edition by the sea",
    location: "Parc del Fòrum · Barcelona, Spain",
    locationShort: "Parc del Fòrum",
    dates: "Jun 3–5, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.primaverasound.com/en/barcelona",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f472b6",
  emoji: "🌊",
  region: "Europe"
}, {
  config: {
    id: "boom-festival-2027",
    officialEvent: {
      website: "https://www.boomfestival.org/",
      observedAt: "2026-11-11"
    },
    name: "Boom Festival 2027",
    shortName: "Boom",
    brand: "Boom Festival",
    tagline: "Thirty years by the lake under a full moon",
    location: "Idanha-a-Nova, Portugal",
    locationShort: "Idanha-a-Nova",
    dates: "Jul 18–25, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.boomfestival.org/",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f59e0b",
  emoji: "🌕",
  region: "Europe"
}, {
  config: {
    id: "sziget-2027",
    officialEvent: {
      website: "https://szigetfestival.com/en/festival-info",
      observedAt: "2026-11-11"
    },
    name: "Sziget 2027",
    shortName: "Sziget",
    brand: "Sziget Festival",
    tagline: "Five days on the Island of Freedom",
    location: "Budapest, Hungary",
    locationShort: "Budapest",
    dates: "Aug 10–14, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://szigetfestival.com/en/festival-info",
        observedAt: "2026-11-11"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#ef4444",
  emoji: "🏝️",
  region: "Europe"
}, {
  config: {
    id: "sonar-2027",
    officialEvent: {
      website: "https://sonar.es/en",
      observedAt: "2026-11-12"
    },
    name: "Sónar Barcelona 2027",
    shortName: "Sónar",
    brand: "Sónar",
    tagline: "Music, creativity and technology in Barcelona",
    location: "Barcelona, Spain",
    locationShort: "Barcelona",
    dates: "Jun 17–19, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://sonar.es/en",
        observedAt: "2026-11-12"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#facc15",
  emoji: "🔊",
  region: "Europe"
}, {
  config: {
    id: "ozora-2027",
    officialEvent: {
      website: "https://ozorafestival.eu/",
      observedAt: "2026-11-12"
    },
    name: "O.Z.O.R.A. Festival 2027",
    shortName: "O.Z.O.R.A.",
    brand: "O.Z.O.R.A.",
    tagline: "A week and more of psytrance in the Hungarian countryside",
    location: "Hungary",
    locationShort: "Hungary",
    dates: "Jul 23 – Aug 3, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://ozorafestival.eu/",
        observedAt: "2026-11-12"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#a3e635",
  emoji: "🍄",
  region: "Europe"
}, {
  config: {
    id: "lollapalooza-india-2027",
    officialEvent: {
      website: "https://lollaindia.com/",
      tickets: "https://in.bookmyshow.com/events/lollapalooza-india-2027/ET00513740",
      observedAt: "2026-11-22"
    },
    name: "Lollapalooza India 2027",
    shortName: "Lolla India",
    brand: "Lollapalooza",
    tagline: "Two days of Lollapalooza in Mumbai",
    location: "Mahalaxmi Race Course · Mumbai, India",
    locationShort: "Mahalaxmi Race Course",
    dates: "Jan 23–24, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://lollaindia.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f97316",
  emoji: "🎪",
  region: "Asia"
}, {
  config: {
    id: "lollapalooza-argentina-2027",
    officialEvent: {
      website: "https://www.lollapaloozaar.com/",
      tickets: "https://www.allaccess.com.ar/event/lollapalooza-2027",
      observedAt: "2026-11-22"
    },
    name: "Lollapalooza Argentina 2027",
    shortName: "Lolla Argentina",
    brand: "Lollapalooza",
    tagline: "Three days of Lollapalooza outside Buenos Aires",
    location: "Hipódromo de San Isidro · San Isidro, Argentina",
    locationShort: "Hipódromo de San Isidro",
    dates: "Mar 12–14, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.lollapaloozaar.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#38bdf8",
  emoji: "🎪",
  region: "Latin America"
}, {
  config: {
    id: "ultra-south-africa-2027",
    officialEvent: {
      website: "https://ultrasouthafrica.com/",
      observedAt: "2026-11-15"
    },
    name: "Ultra South Africa 2027",
    shortName: "Ultra SA",
    brand: "Ultra",
    tagline: "Two days of Ultra in South Africa",
    location: "South Africa",
    locationShort: "South Africa",
    dates: "Apr 30 – May 1, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://ultrasouthafrica.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#a855f7",
  emoji: "🌍",
  region: "Africa"
}, {
  config: {
    id: "bottlerock-2027",
    officialEvent: {
      website: "https://www.bottlerocknapavalley.com/",
      observedAt: "2026-11-15"
    },
    name: "BottleRock Napa Valley 2027",
    shortName: "BottleRock",
    brand: "BottleRock",
    tagline: "Music, food and wine in Napa",
    location: "Napa Valley Expo · Napa, CA",
    locationShort: "Napa Valley Expo",
    dates: "May 28–30, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.bottlerocknapavalley.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#dc2626",
  emoji: "🍷",
  region: "North America"
}, {
  config: {
    id: "suenos-2027",
    officialEvent: {
      website: "https://suenosmusicfestival.com/",
      observedAt: "2026-11-15"
    },
    name: "Sueños Music Festival 2027",
    shortName: "Sueños",
    brand: "Sueños",
    tagline: "Chicago's Latin music festival in Grant Park",
    location: "Grant Park · Chicago, IL",
    locationShort: "Grant Park",
    dates: "May 29–30, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://suenosmusicfestival.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#ec4899",
  emoji: "🌺",
  region: "North America"
}, {
  config: {
    id: "bumbershoot-2027",
    officialEvent: {
      website: "https://bumbershoot.com/",
      observedAt: "2026-11-15"
    },
    name: "Bumbershoot 2027",
    shortName: "Bumbershoot",
    brand: "Bumbershoot",
    tagline: "Music and arts at Seattle Center over Labor Day weekend",
    location: "Seattle Center · Seattle, WA",
    locationShort: "Seattle Center",
    dates: "Sep 4–5, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://bumbershoot.com/",
        observedAt: "2026-11-15"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#eab308",
  emoji: "☂️",
  region: "North America"
}, {
  config: {
    id: "world-club-dome-2027",
    officialEvent: {
      website: "https://www.worldclubdome.com/",
      observedAt: "2026-11-17"
    },
    name: "World Club Dome 2027",
    shortName: "World Club Dome",
    brand: "World Club Dome",
    tagline: "Three days of EDM inside Frankfurt's stadium",
    location: "Deutsche Bank Park · Frankfurt, Germany",
    locationShort: "Deutsche Bank Park",
    dates: "Jun 4–6, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.worldclubdome.com/",
        observedAt: "2026-11-17"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#6366f1",
  emoji: "🏟️",
  region: "Europe"
}, {
  config: {
    id: "bass-canyon-2027",
    officialEvent: {
      website: "https://www.basscanyon.com/",
      observedAt: "2026-11-17"
    },
    name: "Bass Canyon 2027",
    shortName: "Bass Canyon",
    brand: "Bass Canyon",
    tagline: "Three nights of Excision and bass at The Gorge",
    location: "Gorge Amphitheatre · George, WA",
    locationShort: "The Gorge",
    dates: "Aug 13–15, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.basscanyon.com/",
        observedAt: "2026-11-17"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#84cc16",
  emoji: "🦖",
  region: "North America"
}, {
  config: {
    id: "medusa-2027",
    officialEvent: {
      website: "https://www.medusasunbeach.com/",
      observedAt: "2026-11-17"
    },
    name: "Medusa Festival 2027",
    shortName: "Medusa",
    brand: "Medusa",
    tagline: "Four days of electronic music on the beach at Cullera",
    location: "Playa de Cullera · Cullera, Spain",
    locationShort: "Playa de Cullera",
    dates: "Aug 13–16, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.medusasunbeach.com/",
        observedAt: "2026-11-17"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#14b8a6",
  emoji: "🐍",
  region: "Europe"
}, {
  config: {
    id: "project-glow-2027",
    officialEvent: {
      website: "https://projectglowfest.com/",
      observedAt: "2026-11-18"
    },
    name: "Project GLOW 2027",
    shortName: "Project GLOW",
    brand: "Project GLOW",
    tagline: "Two days of dance music at the RFK Festival Grounds",
    location: "RFK Festival Grounds · Washington, DC",
    locationShort: "RFK Festival Grounds",
    dates: "Jun 5–6, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://projectglowfest.com/",
        observedAt: "2026-11-18"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#a855f7",
  emoji: "✨",
  region: "North America"
}, {
  config: {
    id: "beyond-wonderland-midwest-2027",
    officialEvent: {
      website: "https://midwest.beyondwonderland.com/",
      observedAt: "2026-11-18"
    },
    name: "Beyond Wonderland Midwest 2027",
    shortName: "Beyond Midwest",
    brand: "Beyond Wonderland",
    tagline: "Beyond Wonderland's Midwest edition, now at Chicagoland Speedway",
    location: "Chicagoland Speedway · Chicago, IL",
    locationShort: "Chicagoland Speedway",
    dates: "Jun 10–13, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://midwest.beyondwonderland.com/",
        observedAt: "2026-11-18"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#ec4899",
  emoji: "🐇",
  region: "North America"
}, {
  config: {
    id: "lost-in-dreams-2027",
    officialEvent: {
      website: "https://www.lostindreamsfestival.com/",
      observedAt: "2026-11-18"
    },
    name: "Lost In Dreams 2027",
    shortName: "Lost In Dreams",
    brand: "Lost In Dreams",
    tagline: "Two days of art, music and lucid dreams",
    location: "LA State Historic Park · Los Angeles, CA",
    locationShort: "LA State Historic Park",
    dates: "Jul 10–11, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.lostindreamsfestival.com/",
        observedAt: "2026-11-18"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#818cf8",
  emoji: "🌙",
  region: "North America"
}, {
  config: {
    id: "wasteland-2027",
    officialEvent: {
      website: "https://www.wastelandfest.com/",
      observedAt: "2026-11-18"
    },
    name: "Wasteland Southern California 2027",
    shortName: "Wasteland",
    brand: "Wasteland",
    tagline: "SoCal's hard dance festival from Basscon, Mutate and Unreal",
    location: "San Bernardino, CA",
    locationShort: "San Bernardino",
    dates: "Sep 3–4, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.wastelandfest.com/",
        observedAt: "2026-11-18"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f97316",
  emoji: "☢️",
  region: "North America"
}, {
  config: {
    id: "veld-2027",
    officialEvent: {
      website: "https://veld.frontgatetickets.com/",
      observedAt: "2026-11-25"
    },
    name: "VELD Music Festival 2027",
    shortName: "VELD",
    brand: "VELD",
    tagline: "Three days of electronic music at Downsview Park",
    location: "Downsview Park · Toronto, ON",
    locationShort: "Downsview Park",
    dates: "Jul 30 – Aug 1, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://veld.frontgatetickets.com/",
        observedAt: "2026-11-25"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#22d3ee",
  emoji: "🍁",
  region: "North America"
}, {
  config: {
    id: "ilesoniq-2027",
    officialEvent: {
      website: "https://ilesoniq.com/en",
      observedAt: "2026-11-27"
    },
    name: "îLESONIQ 2027",
    shortName: "îLESONIQ",
    brand: "îLESONIQ",
    tagline: "Montreal's electronic music festival on Île Sainte-Hélène",
    location: "Parc Jean-Drapeau · Montreal, QC",
    locationShort: "Parc Jean-Drapeau",
    dates: "Aug 7–8, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://ilesoniq.com/en",
        observedAt: "2026-11-27"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#34d399",
  emoji: "🏝️",
  region: "North America"
}, {
  config: {
    id: "wobbleland-2027",
    officialEvent: {
      website: "https://wobbleland.com/",
      observedAt: "2026-11-27"
    },
    name: "Wobbleland 2027",
    shortName: "Wobbleland",
    brand: "Wobbleland",
    tagline: "Two nights of bass music in downtown San Jose",
    location: "San Jose Convention Center · San Jose, CA",
    locationShort: "San Jose Convention Center",
    dates: "Aug 20–21, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://wobbleland.com/",
        observedAt: "2026-11-27"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#a3e635",
  emoji: "🔊",
  region: "North America"
}, {
  config: {
    id: "fvded-2027",
    officialEvent: {
      website: "https://www.frontgatetickets.com/events/fvded-in-the-park",
      observedAt: "2026-12-02"
    },
    name: "FVDED in the Park 2027",
    shortName: "FVDED",
    brand: "FVDED in the Park",
    tagline: "Three days of electronic and hip-hop in Surrey's Holland Park",
    location: "Holland Park · Surrey, BC",
    locationShort: "Holland Park",
    dates: "Jul 9–11, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.frontgatetickets.com/events/fvded-in-the-park",
        observedAt: "2026-12-02"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#f472b6",
  emoji: "🌲",
  region: "North America"
}, {
  config: {
    id: "feq-2027",
    officialEvent: {
      website: "https://www.feq.ca/en",
      observedAt: "2026-12-02"
    },
    name: "Festival d'été de Québec 2027",
    shortName: "FEQ",
    brand: "Festival d'été de Québec",
    tagline: "Eleven days of music in the heart of Quebec City",
    location: "Plains of Abraham · Quebec City, QC",
    locationShort: "Plains of Abraham",
    dates: "Jul 8–18, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.feq.ca/en",
        observedAt: "2026-12-02"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#60a5fa",
  emoji: "⚜️",
  region: "North America"
}, {
  config: {
    id: "mysteryland-2027",
    officialEvent: {
      website: "https://www.mysteryland.nl/info",
      observedAt: "2026-12-02"
    },
    name: "Mysteryland 2027",
    shortName: "Mysteryland",
    brand: "Mysteryland",
    tagline: "The long-running Dutch dance festival returns with a new concept",
    location: "Haarlemmermeer · near Amsterdam, Netherlands",
    locationShort: "Haarlemmermeer",
    dates: "Aug 27–29, 2027",
    year: 2027,
    print: {
      accent: null,
      source: {
        url: "https://www.mysteryland.nl/info",
        observedAt: "2026-12-02"
      },
      note: "Not measured yet; read the site's own CSS before setting a first-party colour."
    }
  },
  available: false,
  accent: "#c084fc",
  emoji: "🌀",
  region: "Europe"
}, {
  config: {
    id: "lost-lands-2026",
    officialEvent: {
      website: "https://www.lostlandsfestival.com/",
      observedAt: "2026-11-11"
    },
    scheduleSource: {
      url: "https://github.com/johnta2000/johnta2000.github.io/blob/01315c1f03c0a01c9a8294132ac8cb6480a49ac3/convex/lostLandsSetTimes.ts",
      observedAt: "2026-09-10",
      official: false
    },
    name: "Lost Lands 2026",
    shortName: "Lost Lands",
    brand: "Lost Lands",
    tagline: "Three nights in Legend Valley",
    location: "Legend Valley · Thornville, OH",
    locationShort: "Legend Valley",
    dates: "Sep 18–20, 2026",
    year: 2026,
    print: {
      accent: "#F8D861",
      source: {
        url: "https://www.lostlandsfestival.com/wp-content/themes/lostlands-2017/css/main.min.css?v=10.349",
        observedAt: "2026-10-09",
        seenAs: "Theme stylesheet: `section h1..h4 { color:#f8d861 }`, content links `a { color:#f8d861 }`, `a:hover { color:#f8d861 }`, `.read-more { background:#f8d861 }`, ticket accordion active/price state (33 uses, the dominant non-grey colour).",
        confidence: "high"
      },
      note: "data.jsx records no official website for this festival, so the well-known official domain lostlandsfestival.com was used; its <meta theme-color> is plain #ffffff, so the theme sheet's heading/link/button yellow is the accent."
    },
    startMs: Date.UTC(2026, 8, 16, 16, 0, 0),
    endMs: Date.UTC(2026, 8, 21, 7, 0, 0),
    tz: "America/New_York",
    tzAbbr: "EDT",
    utcOffsetHours: -4,
    dayDates: {
      1: {
        y: 2026,
        m: 8,
        d: 16,
        name: "Wednesday",
        short: "WED",
        midnightUtc: Date.UTC(2026, 8, 16, 4, 0, 0)
      },
      2: {
        y: 2026,
        m: 8,
        d: 17,
        name: "Thursday",
        short: "THU",
        midnightUtc: Date.UTC(2026, 8, 17, 4, 0, 0)
      },
      3: {
        y: 2026,
        m: 8,
        d: 18,
        name: "Friday",
        short: "FRI",
        midnightUtc: Date.UTC(2026, 8, 18, 4, 0, 0)
      },
      4: {
        y: 2026,
        m: 8,
        d: 19,
        name: "Saturday",
        short: "SAT",
        midnightUtc: Date.UTC(2026, 8, 19, 4, 0, 0)
      },
      5: {
        y: 2026,
        m: 8,
        d: 20,
        name: "Sunday",
        short: "SUN",
        midnightUtc: Date.UTC(2026, 8, 20, 4, 0, 0)
      }
    },
    sunTimes: {
      1: {
        rise: "07:11",
        set: "19:38"
      },
      2: {
        rise: "07:11",
        set: "19:37"
      },
      3: {
        rise: "07:12",
        set: "19:35"
      },
      4: {
        rise: "07:13",
        set: "19:34"
      },
      5: {
        rise: "07:14",
        set: "19:32"
      }
    },
    gps: {
      lat: 39.9403,
      lng: -82.4039,
      onSiteRadiusMi: 1.0
    },
    venue: {
      footprint: [[39.94099, -82.40771], [39.94099, -82.40778], [39.93972, -82.40805], [39.93902, -82.40821], [39.93847, -82.40830], [39.93839, -82.40828], [39.93832, -82.40819], [39.93816, -82.40815], [39.93705, -82.40816], [39.93696, -82.40809], [39.93691, -82.40799], [39.93686, -82.40777], [39.93656, -82.40284], [39.93649, -82.40166], [39.93641, -82.40022], [39.94095, -82.39985], [39.94095, -82.40192], [39.94107, -82.40229], [39.94316, -82.40285], [39.94323, -82.40423], [39.94079, -82.40454], [39.94089, -82.40630], [39.94099, -82.40771]]
    },
    mainStageId: "prehistoric",
    mapMode: "real",
    mapPrintsStageNames: false,
    mapArtIsGeoregistered: false,
    weatherEndpoint: "https://api.weather.gov/points/39.9403,-82.4039"
  },
  available: true,
  accent: "#84cc16",
  emoji: "🦖",
  region: "North America"
}, {
  config: {
    id: "edc-orlando-2026",
    lineupSource: {
      url: "https://orlando.edc.com/lineup/",
      observedAt: "2026-11-04",
      official: true
    },
    scheduleSource: {
      url: "https://orlando.edc.com/lineup/set-times/day-1/",
      observedAt: "2026-11-04",
      official: true,
      dayUrls: {
        1: "https://orlando.edc.com/lineup/set-times/day-1/",
        2: "https://orlando.edc.com/lineup/set-times/day-2/",
        3: "https://orlando.edc.com/lineup/set-times/day-3/"
      }
    },
    name: "EDC Orlando 2026",
    shortName: "EDC Orlando",
    brand: "EDC",
    tagline: "Three nights under the kinetic Florida sky",
    location: "Tinker Field · Orlando, FL",
    locationShort: "Tinker Field",
    dates: "Nov 6–8, 2026",
    year: 2026,
    print: {
      accent: "#FF0100",
      accent2: "#ED3895",
      source: {
        url: "https://orlando.edc.com/wp-content/assets/css/edc-orlando.min.css?ver=2.2.41",
        observedAt: "2026-10-09",
        seenAs: "Site stylesheet: `.custom-form button, .global-footer button { background-color:#ff0100 }`, `.button--outline` border, lineup/nav/tab hover `color:#ff0100` (8 uses); base links stay the shared EDC pink `a { color:#ed3895 }` (7 uses).",
        confidence: "medium"
      },
      note: "No <meta theme-color>; the Orlando sheet overrides the shared EDC theme's buttons and hover states to red #ff0100 while leaving link text pink, so red is the edition-specific accent but the sheet is split between the two."
    },
    officialStages: ["Kinetic Field", "Circuit Grounds", "Neon Garden", "Stereo Bloom", "CASA BACARDÍ"],
    officialEvent: {
      id: 523210,
      url: "https://orlando.electricdaisycarnival.com/",
      website: "https://orlando.edc.com/",
      tickets: "https://edcorlando.frontgatetickets.com/",
      observedAt: "2026-09-10"
    },
    startMs: Date.UTC(2026, 10, 6, 21, 0, 0),
    endMs: Date.UTC(2026, 10, 9, 5, 0, 0),
    tz: "America/New_York",
    tzAbbr: "EST",
    utcOffsetHours: -5,
    dayDates: {
      1: {
        y: 2026,
        m: 10,
        d: 6,
        name: "Friday",
        short: "FRI",
        midnightUtc: Date.UTC(2026, 10, 6, 5, 0, 0)
      },
      2: {
        y: 2026,
        m: 10,
        d: 7,
        name: "Saturday",
        short: "SAT",
        midnightUtc: Date.UTC(2026, 10, 7, 5, 0, 0)
      },
      3: {
        y: 2026,
        m: 10,
        d: 8,
        name: "Sunday",
        short: "SUN",
        midnightUtc: Date.UTC(2026, 10, 8, 5, 0, 0)
      }
    },
    sunTimes: {
      1: {
        rise: "06:38",
        set: "17:35"
      },
      2: {
        rise: "06:39",
        set: "17:34"
      },
      3: {
        rise: "06:40",
        set: "17:33"
      }
    },
    gps: {
      lat: 28.53826,
      lng: -81.40144,
      onSiteRadiusMi: 0.6
    },
    gpsAnchors: [{
      stageId: "kinetic",
      lat: 28.536981,
      lng: -81.400040,
      src: "poster",
      basis: "poster-read, 2026 art, unsurveyed"
    }, {
      stageId: "circuit",
      lat: 28.539796,
      lng: -81.404655,
      src: "poster",
      basis: "poster-read, 2026 art, unsurveyed"
    }, {
      stageId: "neon",
      lat: 28.539150,
      lng: -81.398575,
      src: "poster",
      basis: "poster-read, 2026 art, unsurveyed"
    }, {
      stageId: "stereo",
      lat: 28.536714,
      lng: -81.404781,
      src: "poster",
      basis: "poster-read, 2026 art, unsurveyed"
    }, {
      stageId: "bacardi",
      lat: 28.535824,
      lng: -81.402511,
      src: "poster",
      basis: "poster-read, 2026 art, unsurveyed"
    }],
    mainStageId: "kinetic",
    mapImage: "edco-tinker-2026.webp",
    mapGeoref: {
      image: "geo-maps/edc-orlando-2026.webp",
      bounds: [-81.4059882, 28.5347911, -81.397489, 28.5411997],
      model: "affine",
      ties: "map-sources/edc-orlando-2026-geo-ties.json",
      rmsM: 9.5,
      looRmsM: 41.3
    },
    mapStyle: "image-overlay",
    mapTheme: "park",
    weatherEndpoint: "https://api.weather.gov/points/28.54,-81.41",
    setTimesProvisional: false
  },
  available: true,
  accent: "#22c55e",
  emoji: "🌴",
  region: "North America"
}, {
  config: {
    id: "tomorrowland-2027",
    officialEvent: {
      website: "https://www.tomorrowland.com/",
      observedAt: "2026-12-04"
    },
    name: "Tomorrowland 2027",
    shortName: "Tomorrowland",
    brand: "Tomorrowland",
    tagline: "We are one",
    location: "De Schorre · Boom, Belgium",
    dates: "Jul 16–18 & 23–25, 2027",
    year: 2027,
    print: {
      accent: "#73123A",
      accent2: "#D63A76",
      source: {
        url: "https://belgium.tomorrowland.com/_next/static/css/310ad92fa7d6d932.css",
        observedAt: "2026-10-09",
        seenAs: "Site stylesheet custom property `[data-theme=belgium] { --theme-color:335,73%,26% }` (HSL triplet, converted to hex #73123a); the legacy fallback sheet tml-fallback-2.x.css styles its buttons/bar with a magenta gradient #d63a76 -> #9a0b44 -> #8c0038.",
        confidence: "medium"
      },
      note: "The <meta theme-color> is plain #000000 and the Next.js chunks define eight different per-section `--accent-1-base` values, so the Belgium theme's own `--theme-color` token is the one site-wide accent; the hex is a conversion of an HSL token, not a literal."
    }
  },
  available: false,
  accent: "#fbbf24",
  emoji: "🍄",
  region: "Europe"
}, {
  config: {
    id: "acl-2026",
    officialEvent: {
      website: "https://www.aclfestival.com/",
      observedAt: "2026-11-11"
    },
    scheduleSource: {
      url: "https://www.aclfestival.com/schedule",
      observedAt: "2026-09-30",
      official: true
    },
    name: "Austin City Limits 2026",
    shortName: "ACL 2026",
    brand: "ACL",
    tagline: "Two weekends in Zilker Park",
    location: "Zilker Park · Austin, TX",
    locationShort: "Zilker Park",
    dates: "Oct 2–4 & 9–11, 2026",
    year: 2026,
    print: {
      accent: "#F03250",
      source: {
        url: "https://cdn.prod.website-files.com/67456b412d0e4219d58ef6c2/css/acl-2026.shared.26bfb3548.min.css",
        observedAt: "2026-10-09",
        seenAs: "Site stylesheet custom properties: `--swatches--red:#f03250`, `--button-color--primary:var(--swatches--red)`, `--link-color--default:var(--swatches--red)`; hover `--button-color--primary-hover:#f34b66`, `--link-color--hover:#f34b66`.",
        confidence: "high"
      },
      note: "No <meta theme-color>, but the Webflow sheet names a primary button colour and default link colour and both resolve to the red swatch #f03250."
    },
    startMs: Date.UTC(2026, 9, 2, 17, 0, 0),
    endMs: Date.UTC(2026, 9, 12, 5, 0, 0),
    weekendStartMs: {
      W1: Date.UTC(2026, 9, 2, 17, 0, 0),
      W2: Date.UTC(2026, 9, 9, 17, 0, 0)
    },
    lineupAnnouncedMs: Date.UTC(2026, 4, 5, 5, 0, 0),
    tz: "America/Chicago",
    tzAbbr: "CDT",
    utcOffsetHours: -5,
    dayDates: {
      1: {
        y: 2026,
        m: 9,
        d: 2,
        name: "Friday",
        short: "FRI",
        midnightUtc: Date.UTC(2026, 9, 2, 5, 0, 0)
      },
      2: {
        y: 2026,
        m: 9,
        d: 3,
        name: "Saturday",
        short: "SAT",
        midnightUtc: Date.UTC(2026, 9, 3, 5, 0, 0)
      },
      3: {
        y: 2026,
        m: 9,
        d: 4,
        name: "Sunday",
        short: "SUN",
        midnightUtc: Date.UTC(2026, 9, 4, 5, 0, 0)
      }
    },
    sunTimes: {
      1: {
        rise: "07:19",
        set: "19:09"
      },
      2: {
        rise: "07:20",
        set: "19:08"
      },
      3: {
        rise: "07:21",
        set: "19:07"
      }
    },
    gps: {
      lat: 30.268090,
      lng: -97.767611,
      onSiteRadiusMi: 0.4
    },
    gpsAnchors: [{
      stageId: "amex",
      lat: 30.267233,
      lng: -97.763236,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "miller",
      lat: 30.269017,
      lng: -97.769316,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "tmobile",
      lat: 30.268021,
      lng: -97.770282,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "snapchat",
      lat: 30.266712,
      lng: -97.766540,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "titos",
      lat: 30.267785,
      lng: -97.765064,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "bmi",
      lat: 30.266537,
      lng: -97.769236,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }, {
      stageId: "beatbox",
      lat: 30.265399,
      lng: -97.768634,
      src: "osm",
      assumed: "satellite 2023, assumed for 2026"
    }],
    mainStageId: "amex",
    mapImage: "acl-park-2026.webp",
    mapGeoref: {
      image: "geo-maps/acl-2026.webp",
      bounds: [-97.7722556, 30.2628479, -97.7612848, 30.2704815],
      model: "tps",
      ties: "map-sources/acl-2026-geo-ties.json",
      rmsM: 51.6,
      looRmsM: 51.6,
      approximate: true
    },
    mapSource: {
      url: "https://support.aclfestival.com/hc/en-us/articles/4405399774484-Festival-Map",
      observedAt: "2026-09-25",
      mapYear: 2026
    },
    mapStyle: "image-overlay",
    mapTheme: "park",
    weatherEndpoint: "https://api.weather.gov/points/30.26,-97.77"
  },
  available: true,
  accent: "#e85d2e",
  emoji: "🤠",
  region: "North America"
}, {
  config: {
    id: "beyond-wonderland-socal-2027",
    name: "Beyond Wonderland SoCal 2027",
    shortName: "Beyond SoCal",
    brand: "Beyond Wonderland",
    tagline: "Two days at NOS Events Center",
    location: "NOS Events Center · San Bernardino, CA",
    locationShort: "NOS Events Center",
    dates: "Mar 26–27, 2027",
    year: 2027,
    print: {
      accent: "#00BABC",
      accent2: "#FBD34D",
      source: {
        url: "https://socal.beyondwonderland.com/wp-content/assets/css/pnw-socal-beyond.min.css?ver=2.2.41",
        observedAt: "2026-10-09",
        seenAs: "background-color of the site's primary button rules (.custom-form .button, .global-footer button, .layout-ticketButton-blocks .button; hover #008c8e) and .lineup a:hover; most-used non-grey hex in the site's own stylesheet (8 of 27)",
        confidence: "medium"
      },
      note: "No theme-color meta (only WP admin defaults); the site-specific stylesheet linked from the homepage paints every CTA/button teal #00babc, while the 2027 homepage's inline hero typography uses gold #fbd34d with a purple #4b1b6b stroke (key-art, not UI chrome)."
    },
    officialEvent: {
      id: 550731,
      url: "https://www.insomniac.com/events/beyond-wonderland-southern-california-2027-2027-03-26-san-bernardino-ca/",
      website: "https://socal.beyondwonderland.com/",
      tickets: "https://beyondsocal.frontgatetickets.com/",
      observedAt: "2026-09-10"
    }
  },
  available: false,
  accent: "#c084fc",
  emoji: "🐇",
  region: "North America"
}, {
  config: {
    id: "beyond-wonderland-gorge-2027",
    name: "Beyond Wonderland at The Gorge 2027",
    shortName: "Beyond Gorge",
    brand: "Beyond Wonderland",
    tagline: "A camping weekend at The Gorge",
    location: "Gorge Amphitheatre · George, WA",
    locationShort: "Gorge Amphitheatre",
    dates: "Jun 26–27, 2027",
    year: 2027,
    print: {
      accent: "#00BABC",
      accent2: "#FBD34D",
      source: {
        url: "https://pnw.beyondwonderland.com/wp-content/assets/css/pnw-socal-beyond.min.css?ver=2.2.41",
        observedAt: "2026-10-09",
        seenAs: "background-color of the primary button rules (.custom-form .button, .global-footer button, .layout-ticketButton-blocks .button; hover #008c8e) and .lineup a:hover; PNW's stylesheet is byte-identical to SoCal's (cmp)",
        confidence: "medium"
      },
      note: "No theme-color meta; the shared pnw-socal-beyond.min.css is byte-identical across both Beyond sites and paints every CTA teal #00babc, with the same inline gold #fbd34d / purple #4b1b6b 2027 hero typography as SoCal."
    },
    officialStages: ["Queen's Valley", "Mad Hatter's Castle", "Caterpillar's Garden"],
    officialEvent: {
      id: 566426,
      url: "https://www.insomniac.com/events/beyond-wonderland-at-the-gorge-2027-2027-06-26-george-wa/",
      website: "https://pnw.beyondwonderland.com/",
      tickets: "https://beyondpnw.frontgatetickets.com/",
      observedAt: "2026-09-10"
    }
  },
  available: false,
  accent: "#2dd4bf",
  emoji: "🏔️",
  region: "North America"
}];
var _FESTIVAL_STALE_MS = 7 * 24 * 60 * 60 * 1000;
function _resolveDefaultFestivalId(now) {
  var open = FESTIVALS_REGISTRY.filter(f => f && f.available && f.config && f.config.id);
  var avail = open.some(f => !f.scheduleTBA) ? open.filter(f => !f.scheduleTBA) : open;
  if (!avail.length) return FESTIVALS_REGISTRY[0].config.id;
  var dated = avail.filter(f => typeof f.config.startMs === "number" && typeof f.config.endMs === "number");
  if (!dated.length) return avail[0].config.id;
  var live = dated.filter(f => now >= f.config.startMs && now <= f.config.endMs).sort((a, b) => a.config.startMs - b.config.startMs);
  if (live.length) return live[0].config.id;
  var upcoming = dated.filter(f => f.config.startMs > now).sort((a, b) => a.config.startMs - b.config.startMs);
  if (upcoming.length) return upcoming[0].config.id;
  return dated.slice().sort((a, b) => b.config.endMs - a.config.endMs)[0].config.id;
}
function _festivalEventDates(cfg) {
  var MONTHS = {
    Jan: 1,
    Feb: 2,
    Mar: 3,
    Apr: 4,
    May: 5,
    Jun: 6,
    Jul: 7,
    Aug: 8,
    Sep: 9,
    Oct: 10,
    Nov: 11,
    Dec: 12
  };
  var ymd = (mon, d, y) => `${y}-${String(MONTHS[mon]).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  var m = /^([A-Z][a-z]{2}) (\d+)[–-](\d+)(?: & (\d+)[–-](\d+))?, (\d{4})$/.exec(cfg.dates || "");
  if (m) return {
    start: ymd(m[1], m[2], m[6]),
    end: ymd(m[1], m[5] || m[3], m[6])
  };
  var x = /^([A-Z][a-z]{2}) (\d+), (\d{4}) [–-] ([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (x && MONTHS[x[1]] && MONTHS[x[4]]) return {
    start: ymd(x[1], x[2], x[3]),
    end: ymd(x[4], x[5], x[6])
  };
  var xm = /^([A-Z][a-z]{2}) (\d+) ?[–-] ?([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (xm && MONTHS[xm[1]] && MONTHS[xm[3]] && MONTHS[xm[1]] < MONTHS[xm[3]]) return {
    start: ymd(xm[1], xm[2], xm[5]),
    end: ymd(xm[3], xm[4], xm[5])
  };
  var one = /^([A-Z][a-z]{2}) (\d+), (\d{4})$/.exec(cfg.dates || "");
  if (one && MONTHS[one[1]]) return {
    start: ymd(one[1], one[2], one[3]),
    end: ymd(one[1], one[2], one[3])
  };
  var dd = cfg.dayDates && Object.values(cfg.dayDates);
  if (dd && dd.length) {
    var f = d => `${d.y}-${String(d.m + 1).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
    return {
      start: f(dd[0]),
      end: f(dd[dd.length - 1])
    };
  }
  return null;
}
function _calendarDaysUntil(ymd, now) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd || "")) return null;
  var [y, m, d] = ymd.split("-").map(Number);
  var t = new Date(now);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 86400000);
}
function _festivalDaysToGo(cfg, now) {
  var ev = cfg ? _festivalEventDates(cfg) : null;
  return ev ? _calendarDaysUntil(ev.start, now) : null;
}
function _festivalWindow(c) {
  if (!c) return null;
  if (typeof c.startMs === "number" && typeof c.endMs === "number") return {
    startMs: c.startMs,
    endMs: c.endMs
  };
  var ev = _festivalEventDates(c);
  if (!ev) return null;
  var day = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  return {
    startMs: day(ev.start),
    endMs: day(ev.end) + 86400000 - 1
  };
}
function _festivalEventDays(c) {
  var base = (c && c.dayDates ? Object.values(c.dayDates) : []).map(d => typeof d.midnightUtc === "number" ? d.midnightUtc : Date.UTC(d.y, d.m, d.d)).filter(x => typeof x === "number" && !isNaN(x));
  var out = new Set(base);
  var _loop = function (shift) {
    if (shift > 0) base.forEach(x => out.add(x + shift));
  };
  for (var {
    shift
  } of festivalWeekendShifts(c)) {
    _loop(shift);
  }
  return [...out].sort((a, b) => a - b);
}
function festivalWeekendShifts(c) {
  var wk = c && c.weekendStartMs;
  if (!wk || typeof wk.W1 !== "number") return [{
    weekend: null,
    shift: 0
  }];
  return Object.keys(wk).filter(k => typeof wk[k] === "number" && wk[k] - wk.W1 >= 0).map(k => ({
    weekend: k,
    shift: wk[k] - wk.W1
  })).sort((a, b) => a.shift - b.shift);
}
function actPlaysWeekend(a, weekend) {
  return !weekend || !a.weekend || a.weekend === "both" || a.weekend === weekend;
}
function _festivalPhase(f, now) {
  var c = f && f.config,
    w = _festivalWindow(c);
  if (!w) return "tba";
  if (now > w.endMs) return "ended";
  if (now < w.startMs) return "upcoming";
  if (!(typeof c.startMs === "number" && typeof c.endMs === "number")) return "upcoming";
  var days = _festivalEventDays(c),
    H = 3600000;
  for (var i = 1; i < days.length; i++) {
    if (days[i] - days[i - 1] > 36 * H && now >= days[i - 1] + 30 * H && now < days[i]) return "upcoming";
  }
  return "live";
}
function _sortFestivalsForSwitcher(list, now) {
  var rank = {
    live: 0,
    upcoming: 1,
    tba: 2,
    ended: 3
  };
  var iso = ms => new Date(ms).toISOString().slice(0, 10);
  var cmp = (x, y) => x < y ? -1 : x > y ? 1 : 0;
  return list.map((f, i) => {
    var c = f && f.config,
      w = _festivalWindow(c),
      ev = c && _festivalEventDates(c);
    return {
      f,
      i,
      p: _festivalPhase(f, now),
      w,
      s: ev ? ev.start : w && iso(w.startMs),
      e: ev ? ev.end : w && iso(w.endMs)
    };
  }).sort((a, b) => rank[a.p] - rank[b.p] || (a.p === "ended" ? cmp(b.e, a.e) || b.w.endMs - a.w.endMs : a.p === "tba" ? 0 : cmp(a.s, b.s) || a.w.startMs - b.w.startMs) || a.i - b.i).map(x => x.f);
}
function _plusActiveForResolver() {
  try {
    if (typeof _isPlusSub === "function") return !!_isPlusSub();
    return localStorage.getItem("plursky_plus_active") === "1";
  } catch {
    return false;
  }
}
function festivalCanBeActive(entry) {
  if (!entry || !entry.config) return false;
  if (typeof _DATA_SETS !== "undefined" && !_DATA_SETS[entry.config.id]) return false;
  return !!entry.available || !!entry.previewOnly && _plusActiveForResolver();
}
function getActiveFestivalId() {
  var now = Date.now();
  try {
    var stored = localStorage.getItem("active_festival_id");
    var entry = stored && FESTIVALS_REGISTRY.find(f => f.config.id === stored && festivalCanBeActive(f));
    if (entry) {
      var end = entry.config.endMs;
      var explicit = localStorage.getItem("active_festival_explicit") !== "0";
      if (explicit || typeof end !== "number" || now - end <= _FESTIVAL_STALE_MS) return stored;
    }
  } catch {}
  return _resolveDefaultFestivalId(now);
}
function setActiveFestivalAndReload(id, opts) {
  opts = opts || {};
  window.__plkSwitching = true;
  try {
    sessionStorage.setItem("plk_festival_switch", id);
  } catch {}
  if (opts.push !== false) {
    try {
      var q = new URLSearchParams();
      q.set("f", id);
      if (opts.tab && opts.tab !== "home") q.set("tab", opts.tab);
      if (opts.tab === "past" && opts.edition) q.set("edition", opts.edition);
      var url = window.location.pathname + "?" + q.toString();
      if (typeof window.plurskyNavPush === "function") window.plurskyNavPush(url);else window.history.pushState(null, "", url);
    } catch {}
  }
  window.__plkReloading = true;
  try {
    localStorage.setItem("active_festival_id", id);
    localStorage.setItem("active_festival_explicit", "1");
  } catch {}
  window.location.reload();
}
var STAGES = [{
  id: "kinetic",
  name: "Kinetic Field",
  short: "KIN",
  color: "#e85d2e",
  x: 46.0,
  y: 9.2,
  size: 1.7,
  desc: "Mainstage · headliners, sunrise sets",
  vibe: "Sunrise Cathedral",
  vibeNote: "Park here for the sunrise set. Mainstage scale, screen on screen, and the only place worth standing still.",
  peak: "03:00–05:30"
}, {
  id: "quantum",
  name: "Quantum Valley",
  short: "QNT",
  color: "#38bdf8",
  x: 58.0,
  y: 25.5,
  size: 1.1,
  vibe: "Trance Family",
  vibeNote: "Hands up for ten hours straight. ASOT crowd, melodic, weeping at 4 AM.",
  peak: "01:00–05:00",
  desc: "Trance, psytrance"
}, {
  id: "bionic",
  name: "Bionic Jungle",
  short: "BIO",
  color: "#14b8a6",
  x: 16.5,
  y: 25.2,
  size: 1.0,
  vibe: "Underground Forest",
  vibeNote: "Tucked, leafy, intimate. Where tastemakers go between mainstage acts.",
  peak: "00:00–04:00",
  desc: "House, tech house"
}, {
  id: "stereo",
  name: "Stereo Bloom",
  short: "STR",
  color: "#22c55e",
  x: 28.7,
  y: 31.3,
  size: 0.95,
  vibe: "Deepest Crowd",
  vibeNote: "Smaller stage, heavier heads. Tech house with a real ear in the crowd.",
  peak: "23:30–03:30",
  desc: "Tech house, underground"
}, {
  id: "cosmic",
  name: "Cosmic Meadow",
  short: "CSM",
  color: "#fbbf24",
  x: 17.4,
  y: 51.2,
  size: 1.2,
  vibe: "Wide-Open Vibe",
  vibeNote: "Open-air, art cars, room to breathe. Best stage to wander in and out of.",
  peak: "22:00–02:00",
  desc: "Open-air · big room, legends"
}, {
  id: "neon",
  name: "Neon Garden",
  short: "NEN",
  color: "#ec4899",
  x: 57.9,
  y: 52.4,
  size: 1.05,
  vibe: "House Heads HQ",
  vibeNote: "If you came for house, this is the room. Long blends, deep selectors, tightest crowd of the night.",
  peak: "00:00–04:30",
  desc: "House, deep techno"
}, {
  id: "waste",
  name: "Wasteland",
  short: "WST",
  color: "#f97316",
  x: 17.7,
  y: 90.1,
  size: 1.0,
  vibe: "Hard Dance Pit",
  vibeNote: "Hardstyle, hardcore, raw. Bring earplugs you actually trust. The only stage where the BPM never drops.",
  peak: "23:00–04:00",
  desc: "Dubstep, bass"
}, {
  id: "basspod",
  name: "Basspod",
  short: "BAS",
  color: "#2563eb",
  x: 43.0,
  y: 94.7,
  size: 1.05,
  vibe: "Loudest Drops",
  vibeNote: "Dubstep, riddim, headbang central. Kicks you can feel in your sternum from a quarter-mile out.",
  peak: "23:00–03:30",
  desc: "Dubstep, hard bass"
}, {
  id: "circuit",
  name: "Circuit Grounds",
  short: "CIR",
  color: "#1e40af",
  x: 57.2,
  y: 95.9,
  size: 1.15,
  vibe: "Techno Vault",
  vibeNote: "Industrial techno temple. Drifters from Berghain feel at home. Lasers cut through fog like blades.",
  peak: "01:00–05:00",
  desc: "Techno, big room"
}];
var AMENITIES = [{
  id: "wc1",
  type: "toilet",
  label: "Restrooms — Bionic Jungle",
  x: 13.3,
  y: 21.4
}, {
  id: "wc2",
  type: "toilet",
  label: "Restrooms — Neon Garden",
  x: 70.0,
  y: 69.7
}, {
  id: "wc3",
  type: "toilet",
  label: "VIP Restrooms — Kinetic",
  x: 60.2,
  y: 10.1,
  tier: "VIP"
}, {
  id: "wc4",
  type: "toilet",
  label: "VIP Restrooms — Quantum",
  x: 70.2,
  y: 35.1,
  tier: "VIP"
}, {
  id: "wc5",
  type: "toilet",
  label: "VIP Restrooms — Circuit",
  x: 68.5,
  y: 81.2,
  tier: "VIP"
}, {
  id: "wc6",
  type: "toilet",
  label: "VIP Restrooms — Basspod",
  x: 23.0,
  y: 99.9,
  tier: "VIP"
}, {
  id: "w1",
  type: "water",
  label: "VIP Water — Kinetic",
  x: 53.7,
  y: 6.2,
  tier: "VIP"
}, {
  id: "w2",
  type: "water",
  label: "76 Taps — Quantum",
  x: 64.0,
  y: 15.2
}, {
  id: "w3",
  type: "water",
  label: "VIP Water — Neon",
  x: 69.0,
  y: 40.6,
  tier: "VIP"
}, {
  id: "w4",
  type: "water",
  label: "64 Taps — Cosmic Meadow",
  x: 19.4,
  y: 47.1
}, {
  id: "w5",
  type: "water",
  label: "64 Taps — Memory Lane",
  x: 22.7,
  y: 63.7
}, {
  id: "w6",
  type: "water",
  label: "32 Taps — Camp EDC",
  x: 6.7,
  y: 70.9
}, {
  id: "w7",
  type: "water",
  label: "VIP Water — Circuit",
  x: 60.5,
  y: 76.7,
  tier: "VIP"
}, {
  id: "w8",
  type: "water",
  label: "VIP Water — Wasteland",
  x: 26.5,
  y: 82.8,
  tier: "VIP"
}, {
  id: "md1",
  type: "med",
  label: "First Aid — Kinetic",
  x: 22.6,
  y: 10.1
}, {
  id: "md2",
  type: "med",
  label: "First Aid — Gate S",
  x: 68.2,
  y: 21.4
}, {
  id: "md3",
  type: "med",
  label: "First Aid — Wasteland",
  x: 13.6,
  y: 86.7
}, {
  id: "md4",
  type: "med",
  label: "First Aid — Circuit",
  x: 52.3,
  y: 84.8
}, {
  id: "ch1",
  type: "charge",
  label: "Charging — Stereo Bloom",
  x: 25.5,
  y: 26.8
}, {
  id: "ch2",
  type: "charge",
  label: "Charging — Rainbow Road",
  x: 43.9,
  y: 55.3
}, {
  id: "ch3",
  type: "charge",
  label: "Charging — Bass Lane",
  x: 43.2,
  y: 87.1
}, {
  id: "i1",
  type: "info",
  label: "Info",
  x: 21.2,
  y: 44.1
}, {
  id: "i2",
  type: "info",
  label: "Lost & Found",
  x: 7.0,
  y: 48.5
}, {
  id: "lk1",
  type: "locker",
  label: "Lockers — Quantum Valley",
  x: 55.9,
  y: 20.2
}, {
  id: "f1",
  type: "food",
  label: "General Store — Downtown",
  x: 42.4,
  y: 65.5
}];
var AVATAR_CLEARANCE = 10;
function avatarStartFor(ds) {
  var pins = [...(ds?.stages || []), ...(ds?.amenities || [])].filter(p => Number.isFinite(p.x) && Number.isFinite(p.y));
  var corners = [{
    x: 12,
    y: 88
  }, {
    x: 88,
    y: 88
  }, {
    x: 12,
    y: 12
  }, {
    x: 88,
    y: 12
  }];
  var room = c => pins.length ? Math.min(...pins.map(p => Math.hypot(p.x - c.x, p.y - c.y))) : Infinity;
  return corners.find(c => room(c) >= AVATAR_CLEARANCE) || corners.reduce((a, b) => room(b) > room(a) ? b : a);
}
var FRIENDS = [];
var gradFor = stageId => {
  var s = STAGES.find(st => st.id === stageId);
  return `linear-gradient(135deg, ${s.color}, #1a0a28)`;
};
var mk = (id, name, genre, stage, day, start, end, bio) => {
  var h = parseInt(start.split(':')[0]);
  var tier = h < 6 || h >= 23 ? 3 : h >= 21 ? 2 : 1;
  return {
    id,
    name,
    genre,
    country: "—",
    stage,
    day,
    start,
    end,
    tier,
    img: `linear-gradient(135deg, ${(STAGES.find(s => s.id === stage) || STAGES[0] || {
      color: "#22d3ee"
    }).color}, #1a0a28)`,
    bio: bio || `Playing ${FESTIVAL_CONFIG?.name || "EDC Las Vegas 2026"}.`
  };
};
function actDisplayName(name) {
  var n = String(name || "");
  var members = n.split(/\s+b\d+b\s+/i);
  return members.length > 2 ? `${members[0]} +${members.length - 1}` : n;
}
function fmt12(t) {
  if (t == null || t === "") return "\u2014";
  if (typeof t !== "string") return t;
  var [hStr, mStr] = t.split(":");
  var h = parseInt(hStr, 10);
  if (isNaN(h)) return t;
  var h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
  var ap = h < 12 ? "AM" : "PM";
  return `${h12}:${mStr} ${ap}`;
}
var SET_TIMES_UNCONFIRMED = "Set times unconfirmed";
function _hhmmNightMin(t) {
  var m = /^(\d{1,2}):(\d{2})$/.exec(typeof t === "string" ? t : "");
  if (!m) return null;
  var h = +m[1];
  return (h < 8 ? h + 24 : h) * 60 + +m[2];
}
function setTimeStatus(a) {
  if (!a) return "tba";
  if (a.timeEvidence && a.timeEvidence.status === "unresolved") return "unconfirmed";
  return _hhmmNightMin(a.start) != null ? "confirmed" : "tba";
}
function setTimesUnconfirmed(a) {
  return setTimeStatus(a) === "unconfirmed";
}
var TOP_BILLED = "Top billed";
function isTopBilled(a) {
  return !!a && a.tierSource === "poster" && a.tier === 3;
}
function posterBilled() {
  return !!(typeof FESTIVAL_CONFIG !== "undefined" && FESTIVAL_CONFIG.posterBilling);
}
function topTierLabel(plural = false) {
  return posterBilled() ? TOP_BILLED : plural ? "Headliners" : "Headliner";
}
function setTimeLabel(a) {
  return setTimesUnconfirmed(a) ? SET_TIMES_UNCONFIRMED : fmt12(a && a.start);
}
function setTimingMin(a) {
  if (setTimeStatus(a) !== "confirmed") return null;
  return {
    start: _hhmmNightMin(a.start),
    end: _hhmmNightMin(a.end)
  };
}
function compareSetsByTime(a, b, stages) {
  var ta = setTimingMin(a),
    tb = setTimingMin(b);
  if (ta && tb) return ta.start - tb.start;
  if (ta || tb) return ta ? -1 : 1;
  var order = id => {
    var i = (stages || []).findIndex(s => s.id === id);
    return i < 0 ? Infinity : i;
  };
  var oa = order(a.stage),
    ob = order(b.stage);
  if (oa !== ob) return oa < ob ? -1 : 1;
  return String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0;
}
var ARTISTS = [mk("k1", "Laidback Luke b2b Chuckie", "House", "kinetic", 1, "19:00", "20:00"), mk("k2", "Korolova", "Melodic Techno", "kinetic", 1, "20:00", "21:00"), mk("k3", "Argy", "Melodic Techno", "kinetic", 1, "21:00", "22:00"), mk("k4", "Chris Lorenzo", "Bass House", "kinetic", 1, "22:07", "23:15"), mk("k5", "Sofi Tukker", "House", "kinetic", 1, "23:19", "00:30"), mk("k6", "The Chainsmokers", "Electro Pop", "kinetic", 1, "00:32", "01:42"), mk("k7", "FISHER", "Tech House", "kinetic", 1, "01:47", "02:57"), mk("k8", "Porter Robinson (DJ Set)", "Electronic", "kinetic", 1, "03:01", "04:11"), mk("k9", "Charlotte de Witte", "Techno", "kinetic", 1, "04:14", "05:29", "Techno DJ and producer who started KNTXT as a club night at Fuse in Brussels in 2015."), mk("k10", "AR/CO", "Live Electronic", "kinetic", 2, "19:00", "20:00"), mk("k11", "Hayla", "DnB Vocalist", "kinetic", 2, "20:00", "21:00"), mk("k12", "Sub Focus", "DnB", "kinetic", 2, "21:00", "22:00"), mk("k13", "Steve Aoki", "Electro", "kinetic", 2, "22:07", "23:15"), mk("k14", "Hardwell", "Big Room", "kinetic", 2, "23:19", "00:29"), mk("k15", "John Summit", "Tech House", "kinetic", 2, "00:32", "01:42"), mk("k16", "Subtronics", "Dubstep", "kinetic", 2, "01:47", "02:57"), mk("k17", "Kaskade", "Progressive House", "kinetic", 2, "03:01", "04:11"), mk("k18", "Above & Beyond (Sunrise Set)", "Trance", "kinetic", 2, "04:14", "05:29", "Jono, Tony and Paavo: the trio behind Anjunabeats and the weekly Group Therapy radio show."), mk("k19", "Trace", "DnB", "kinetic", 3, "19:00", "20:00"), mk("k20", "Ship Wrek", "Bass", "kinetic", 3, "20:00", "21:00"), mk("k21", "Layton Giordani", "Techno", "kinetic", 3, "21:00", "22:00"), mk("k22", "Funk Tribu", "Hard Techno", "kinetic", 3, "22:07", "23:15"), mk("k23", "GRiZ b2b Wooli", "Bass / Funk", "kinetic", 3, "23:19", "00:29"), mk("k24", "Zedd", "Electro House", "kinetic", 3, "00:32", "01:42"), mk("k25", "Martin Garrix", "Big Room / Progressive", "kinetic", 3, "01:47", "02:57", "DJ and producer whose 2013 single \"Animals\" launched him to mainstream prominence."), mk("k26", "Cloonee", "Tech House", "kinetic", 3, "03:01", "04:11"), mk("k27", "Armin van Buuren (Sunrise Set)", "Trance", "kinetic", 3, "04:14", "05:29", "Dutch DJ and producer who hosts the weekly A State of Trance show."), mk("cg1", "1991", "DnB", "circuit", 1, "19:00", "20:00"), mk("cg2", "Bou", "DnB", "circuit", 1, "20:00", "21:00"), mk("cg3", "Nico Moreno", "Hard Techno", "circuit", 1, "21:00", "22:00"), mk("cg4", "I Hate Models", "Industrial Techno", "circuit", 1, "22:00", "23:15"), mk("cg5", "Levity", "Melodic Bass", "circuit", 1, "23:15", "00:25"), mk("cg6", "Wooli", "Melodic Bass", "circuit", 1, "00:25", "01:35"), mk("cg7", "The Outlaw", "Hard Techno", "circuit", 1, "01:35", "02:35"), mk("cg8", "Holy Priest", "Hard Techno", "circuit", 1, "02:35", "03:30"), mk("cg9", "Ray Volpe", "Dubstep", "circuit", 1, "03:30", "04:30"), mk("cg10", "Level Up", "Dubstep", "circuit", 1, "04:30", "05:30"), mk("cg11", "DJ Mandy", "House", "circuit", 2, "19:00", "20:00"), mk("cg12", "RØZ", "House", "circuit", 2, "20:00", "21:15"), mk("cg13", "Kettama", "Rave / Breaks", "circuit", 2, "21:15", "22:45"), mk("cg14", "Sammy Virji", "UK Garage", "circuit", 2, "22:45", "00:15"), mk("cg15", "Tiësto", "Big Room", "circuit", 2, "00:15", "01:45"), mk("cg16", "Peggy Gou b2b Ki/Ki", "House / Techno", "circuit", 2, "01:45", "03:15"), mk("cg17", "Boys Noize", "Electro", "circuit", 2, "03:15", "04:30"), mk("cg18", "Lilly Palmer", "Techno", "circuit", 2, "04:30", "05:30"), mk("cg19", "Linska", "Techno", "circuit", 3, "19:00", "20:30"), mk("cg20", "ANNA", "Techno", "circuit", 3, "20:30", "22:00"), mk("cg21", "Beltran", "Tech House", "circuit", 3, "22:00", "23:30"), mk("cg22", "Chris Stussy", "Tech House", "circuit", 3, "23:30", "01:00"), mk("cg23", "Solomun", "Melodic House", "circuit", 3, "01:00", "02:30"), mk("cg24", "Vintage Culture", "Melodic House", "circuit", 3, "02:30", "04:00"), mk("cg25", "Kevin de Vries", "Melodic Techno", "circuit", 3, "04:00", "05:30"), mk("n1", "Anastazja", "Trance / Techno", "neon", 1, "19:00", "20:30"), mk("n2", "Mestiza", "Electronic", "neon", 1, "20:30", "22:00"), mk("n3", "DJ Tennis b2b Chloé Caillet", "House", "neon", 1, "22:00", "23:30"), mk("n4", "Peggy Gou", "House", "neon", 1, "23:30", "01:00"), mk("n5", "Adriatique", "Melodic Techno", "neon", 1, "01:00", "02:30"), mk("n6", "Joseph Capriati", "Techno", "neon", 1, "02:30", "04:00"), mk("n7", "Eli Brown", "Techno", "neon", 1, "04:00", "05:30"), mk("n8", "Mink", "Techno", "neon", 2, "19:00", "20:30"), mk("n9", "Silvie Loto", "Techno", "neon", 2, "20:30", "22:00"), mk("n10", "Ahmed Spins", "Afrohouse", "neon", 2, "22:00", "23:30"), mk("n11", "Luciano", "Tech House", "neon", 2, "23:30", "01:30"), mk("n12", "Prospa", "House", "neon", 2, "01:30", "03:30"), mk("n13", "Josh Baker b2b Kettama b2b Prospa", "Breaks / House", "neon", 2, "03:30", "05:30"), mk("n14", "Bad Beat", "Techno", "neon", 3, "19:00", "20:15"), mk("n21", "Frankie Bones", "Breakbeat", "neon", 3, "20:15", "21:30"), mk("n15", "Adiel", "Techno", "neon", 3, "21:30", "22:50"), mk("n16", "DJ Gigola", "Techno", "neon", 3, "22:50", "00:10"), mk("n20", "999999999", "Hard Techno / Gabber", "neon", 3, "00:10", "01:30"), mk("n17", "Indira Paganotto", "Acid Techno", "neon", 3, "01:30", "02:50"), mk("n18", "Ki/Ki", "Trance / Techno", "neon", 3, "02:50", "04:10"), mk("n19", "Klangkuenstler", "Techno", "neon", 3, "04:10", "05:30"), mk("c2", "Jackie Hollander", "Tech House", "cosmic", 1, "19:00", "19:55"), mk("c3", "Roddy Lima", "House", "cosmic", 1, "19:55", "20:55"), mk("c4", "Westend", "Tech House", "cosmic", 1, "20:55", "21:55"), mk("c5", "Walker & Royce b2b VNSSA", "Tech House", "cosmic", 1, "21:55", "22:55"), mk("c6", "Underworld", "Electronica", "cosmic", 1, "23:10", "00:10", "Electronic duo of Rick Smith and Karl Hyde."), mk("c7", "MEDUZA", "House", "cosmic", 1, "00:25", "01:45"), mk("c8", "Notion", "Bass", "cosmic", 1, "01:47", "02:47"), mk("c9", "MPH", "Bass House", "cosmic", 1, "02:47", "04:02"), mk("c10", "San Pacho", "Afrohouse", "cosmic", 1, "04:02", "05:30"), mk("c11", "Frost Children", "Electronic", "cosmic", 2, "19:00", "20:15"), mk("c12", "Hannah Laing", "Hard House / Techno", "cosmic", 2, "20:15", "21:25"), mk("c13", "Snow Strippers", "Hyperpop / Electronic", "cosmic", 2, "21:25", "22:15"), mk("c14", "VTSS (In The Round)", "Techno", "cosmic", 2, "22:15", "23:30"), mk("c15", "The Prodigy", "Breakbeat / Big Beat", "cosmic", 2, "23:35", "00:35", "The act behind \"Firestarter\"."), mk("c16", "BUNT. (In The Round)", "Folktronica", "cosmic", 2, "00:40", "02:10"), mk("c17", "Interplanetary Criminal", "UK Bass", "cosmic", 2, "02:10", "03:30"), mk("c18", "Malugi", "Techno", "cosmic", 2, "03:30", "04:30"), mk("c19", "DJ Gigola b2b MCR-T", "Techno", "cosmic", 2, "04:30", "05:30"), mk("c20", "Gravagerz", "Bass", "cosmic", 3, "19:00", "20:00"), mk("c21", "Nostalgix", "Bass House", "cosmic", 3, "20:00", "21:00"), mk("c22", "William Black", "Melodic Bass", "cosmic", 3, "21:00", "22:00"), mk("c23", "San Holo (Wholesome Riddim Set)", "Melodic Bass", "cosmic", 3, "22:00", "23:00"), mk("c24", "Dabin", "Melodic Bass", "cosmic", 3, "23:00", "00:05"), mk("c25", "Alison Wonderland", "Future Bass", "cosmic", 3, "00:05", "01:05"), mk("c26", "Seven Lions", "Melodic Bass", "cosmic", 3, "01:05", "02:20"), mk("c27", "Restricted", "Hardstyle", "cosmic", 3, "02:20", "03:20"), mk("c28", "Black Tiger Sex Machine", "Bass House", "cosmic", 3, "03:20", "04:30"), mk("c29", "Nico Moreno b2b Holy Priest", "Hard Techno", "cosmic", 3, "04:30", "05:30"), mk("b2", "Stacy Christine", "House", "bionic", 1, "19:00", "20:00"), mk("b3", "The Carry Nation", "House", "bionic", 1, "20:00", "21:30"), mk("b4", "Massimiliano Pagliara", "House", "bionic", 1, "21:30", "23:00"), mk("b5", "Paramida", "Disco / House", "bionic", 1, "23:00", "00:30"), mk("b6", "Salute b2b Chloé Caillet", "UK Garage", "bionic", 1, "00:30", "02:30"), mk("b7", "Robert Hood", "Detroit Techno", "bionic", 1, "02:30", "04:00", "Detroit techno producer and a founding member of Underground Resistance."), mk("b8", "Avalon Emerson", "Electro / House", "bionic", 1, "04:00", "05:30"), mk("b9", "Spray", "House", "bionic", 2, "20:00", "21:00"), mk("b10", "Bashkka b2b Sedef Adasi", "House", "bionic", 2, "21:00", "22:30"), mk("b11", "HAAi b2b Luke Alessi", "House", "bionic", 2, "22:30", "00:00"), mk("b12", "MCR-T", "Techno", "bionic", 2, "00:00", "01:15"), mk("b13", "Bad Boombox b2b Ollie Lishman", "House", "bionic", 2, "01:15", "02:30"), mk("b14", "Benwal", "House", "bionic", 2, "02:30", "03:30"), mk("b15", "Baugruppe90", "Techno", "bionic", 2, "03:30", "04:30"), mk("b16", "Club Angel", "House", "bionic", 2, "04:30", "05:30"), mk("b17", "Alves", "House", "bionic", 3, "19:00", "20:30"), mk("b18", "Isabella", "Techno", "bionic", 3, "20:30", "22:30"), mk("b19", "Kinahau", "House", "bionic", 3, "22:30", "00:00"), mk("b20", "Tiga", "Electro / House", "bionic", 3, "00:00", "01:30"), mk("b21", "DJ Tennis b2b Red Axes", "House", "bionic", 3, "01:30", "03:30"), mk("b22", "Beltran b2b Simas", "Tech House", "bionic", 3, "03:30", "05:30"), mk("q1", "Sarah de Warren", "Trance Vocalist", "quantum", 1, "19:00", "20:00"), mk("q2", "Matty Ralph", "Trance", "quantum", 1, "20:00", "21:00"), mk("q3", "Cold Blue", "Trance", "quantum", 1, "21:00", "22:00"), mk("q4", "Pegassi", "Psytrance", "quantum", 1, "22:00", "23:00"), mk("q5", "Darude", "Trance", "quantum", 1, "23:00", "00:00"), mk("q6", "Cosmic Gate", "Trance", "quantum", 1, "00:00", "01:00"), mk("q7", "Gareth Emery", "Trance", "quantum", 1, "01:00", "02:00"), mk("q8", "Ilan Bluestone", "Trance", "quantum", 1, "02:00", "03:00"), mk("q9", "Paul van Dyk", "Trance", "quantum", 1, "03:00", "04:00"), mk("q10", "Darren Porter", "Trance", "quantum", 1, "04:00", "05:30"), mk("q11", "Maria Healy", "Trance / Techno", "quantum", 2, "19:00", "20:30"), mk("q12", "Superstrings", "Trance", "quantum", 2, "20:30", "21:30"), mk("q13", "Billy Gillies", "Trance", "quantum", 2, "21:30", "22:30"), mk("q14", "Paul Oakenfold", "Trance", "quantum", 2, "22:30", "23:30"), mk("q15", "Andrew Rayel", "Trance", "quantum", 2, "23:30", "00:30"), mk("q16", "Maddix", "Big Room / Techno", "quantum", 2, "00:30", "01:30"), mk("q17", "Mathame", "Melodic Techno", "quantum", 2, "01:30", "02:30"), mk("q18", "Astrix", "Psytrance", "quantum", 2, "02:30", "03:30"), mk("q19", "T78", "Acid Techno", "quantum", 2, "03:30", "04:30"), mk("q20", "Thomas Schumacher", "Techno", "quantum", 2, "04:30", "05:30"), mk("q21", "Warung", "Melodic House", "quantum", 3, "19:00", "20:00"), mk("q22", "Shingo Nakamura", "Progressive", "quantum", 3, "20:00", "21:00", "Tokyo-based producer known for melodic house and progressive house."), mk("q23", "Rebūke", "Techno", "quantum", 3, "21:00", "22:00"), mk("q24", "Cristoph", "Progressive House", "quantum", 3, "22:00", "23:00"), mk("q25", "Eli & Fur", "Melodic House", "quantum", 3, "23:00", "00:00"), mk("q26", "Tinlicker (DJ Set)", "Melodic House", "quantum", 3, "00:00", "01:00"), mk("q27", "Cassian", "Melodic House", "quantum", 3, "01:00", "02:15"), mk("q28", "Massano", "Melodic Techno", "quantum", 3, "02:15", "03:30"), mk("q29", "Innellea", "Melodic Techno", "quantum", 3, "03:30", "04:30"), mk("q30", "Kream", "Melodic House", "quantum", 3, "04:30", "05:30"), mk("w1", "Dømina", "Hardstyle", "waste", 1, "19:00", "20:30"), mk("w2", "Serafina", "Hardstyle", "waste", 1, "20:30", "21:30"), mk("w3", "Johannes Schuster", "Hardstyle", "waste", 1, "21:30", "22:30"), mk("w4", "Adrian Mills", "Hardstyle", "waste", 1, "22:30", "23:30"), mk("w5", "Cloudy", "Hardstyle", "waste", 1, "23:30", "00:30"), mk("w6", "Kuko", "Hardstyle", "waste", 1, "00:30", "01:30"), mk("w7", "Gravedgr", "Hardstyle", "waste", 1, "01:30", "02:30"), mk("w8", "Rebekah", "Industrial Techno", "waste", 1, "02:30", "03:30"), mk("w9", "Dyen", "Hardstyle", "waste", 1, "03:30", "04:30"), mk("w10", "Stan Christ", "Hardstyle", "waste", 1, "04:30", "05:30"), mk("w11", "Cutdwn", "Hardstyle", "waste", 2, "19:00", "20:30"), mk("w12", "Dead X", "Hard Dance", "waste", 2, "20:30", "21:30"), mk("w13", "The Saints", "Hardcore", "waste", 2, "21:30", "22:30"), mk("w14", "Rob Gee b2b Lenny Dee", "Hardcore", "waste", 2, "22:30", "23:30"), mk("w15", "Lady Faith b2b LNY TNZ", "Hardstyle", "waste", 2, "23:30", "00:30"), mk("w16", "Audiofreq b3b Code Black b3b Toneshifterz", "Hardstyle", "waste", 2, "00:30", "01:30"), mk("w17", "Da Tweekaz", "Hardstyle", "waste", 2, "01:30", "02:30"), mk("w18", "Lil Texas", "Hardcore", "waste", 2, "02:30", "03:30"), mk("w19", "Mish", "Hardstyle", "waste", 2, "03:30", "04:30"), mk("w30", "Alyssa Jolee", "Hardstyle", "waste", 2, "04:30", "05:30"), mk("w20", "Sihk", "Hardstyle", "waste", 3, "19:00", "20:30"), mk("w21", "Clawz", "Hardstyle", "waste", 3, "20:30", "21:30"), mk("w22", "The Purge", "Hardstyle", "waste", 3, "21:30", "22:30"), mk("w23", "Yosuf", "Hardstyle", "waste", 3, "22:30", "23:30"), mk("w24", "DJ Isaac", "Hardstyle", "waste", 3, "23:30", "00:30"), mk("w25", "Vieze Asbak", "Hardcore", "waste", 3, "00:30", "01:30"), mk("w26", "Sub Zero Project", "Hardstyle", "waste", 3, "01:30", "02:30"), mk("w27", "Rooler", "Hardcore / Uptempo", "waste", 3, "02:30", "03:30"), mk("w28", "Warface", "Hardstyle", "waste", 3, "03:30", "04:30"), mk("w29", "Madgrrl b2b Vessel", "Hardstyle", "waste", 3, "04:30", "05:30"), mk("s1", "Abana b2b Juliet Mendoza", "Tech House", "stereo", 1, "19:00", "20:00"), mk("s2", "Slamm", "Tech House", "stereo", 1, "20:00", "21:00"), mk("s3", "Luuk van Dijk", "Tech House", "stereo", 1, "21:00", "22:15"), mk("s4", "Omar+", "House", "stereo", 1, "22:15", "23:30"), mk("s5", "Luke Dean", "Tech House", "stereo", 1, "23:30", "00:45"), mk("s6", "Josh Baker", "Tech House", "stereo", 1, "00:45", "02:00"), mk("s7", "Max Dean", "Tech House", "stereo", 1, "02:00", "03:15"), mk("s8", "Obskür", "Tech House", "stereo", 1, "03:15", "04:30"), mk("s9", "Toman", "Tech House", "stereo", 1, "04:30", "05:30"), mk("s10", "Slugg", "Tech House", "stereo", 2, "19:00", "20:00"), mk("s11", "Discip", "Tech House", "stereo", 2, "21:00", "22:00"), mk("s12", "Omnom", "Bass House", "stereo", 2, "22:00", "23:15"), mk("s13", "Noizu", "Bass House", "stereo", 2, "23:15", "00:30"), mk("s14", "Wax Motif", "Bass House", "stereo", 2, "00:30", "01:45"), mk("s15", "Cid", "Tech House", "stereo", 2, "01:45", "03:00"), mk("s16", "HNTR", "Bass House", "stereo", 2, "03:00", "04:15"), mk("s17", "Bolo (Sunrise Set)", "Tech House", "stereo", 2, "04:15", "05:30"), mk("s18", "KLO", "Tech House", "stereo", 3, "19:00", "20:00"), mk("s19", "Murphy's Law", "Tech House", "stereo", 3, "20:00", "21:15"), mk("s20", "Sidney Charles b2b Bushbaby", "Tech House", "stereo", 3, "21:15", "22:30"), mk("s21", "Skream", "Dubstep / House", "stereo", 3, "22:30", "23:45"), mk("s22", "Hamdi", "UK Bass", "stereo", 3, "23:45", "01:00"), mk("s23", "Chris Lorenzo b2b Bullet Tooth", "Bass House", "stereo", 3, "01:00", "02:15"), mk("s24", "Silva Bumpa", "UK House", "stereo", 3, "02:15", "03:30"), mk("s25", "Morgan Seatree", "Tech House", "stereo", 3, "03:30", "04:30"), mk("s26", "Lu.Re", "Tech House", "stereo", 3, "04:30", "05:30"), mk("bp21", "Riot", "Dubstep", "basspod", 1, "19:00", "19:50"), mk("bp22", "Heyz", "Dubstep", "basspod", 1, "19:50", "20:40"), mk("bp23", "Muzz", "Dubstep", "basspod", 1, "20:40", "21:30"), mk("bp24", "Gorillat", "Dubstep", "basspod", 1, "21:30", "22:30"), mk("bp25", "Ghengar", "Dubstep", "basspod", 1, "22:30", "23:30"), mk("bp26", "Deathpact", "Dubstep", "basspod", 1, "23:30", "00:30"), mk("bp27", "ATLiens", "Dubstep", "basspod", 1, "00:30", "01:30"), mk("bp28", "Kai Wachi", "Dubstep", "basspod", 1, "01:30", "02:30"), mk("bp29", "Adventure Club (Throwback Set)", "Dubstep", "basspod", 1, "02:30", "03:30"), mk("bp30", "Culture Shock", "DnB", "basspod", 1, "03:30", "04:30"), mk("bp31", "Cyclops", "Dubstep", "basspod", 1, "04:30", "05:30"), mk("bp1", "Fallen with MC Dino", "Dubstep", "basspod", 2, "19:00", "19:50"), mk("bp2", "Avello b2b Dennett", "Dubstep", "basspod", 2, "19:50", "20:40"), mk("bp3", "Viperactive", "Dubstep", "basspod", 2, "20:40", "21:30"), mk("bp4", "Hybrid Minds", "Liquid DnB", "basspod", 2, "21:30", "22:30"), mk("bp5", "YDG", "Dubstep", "basspod", 2, "22:30", "23:30"), mk("bp6", "Delta Heavy", "DnB", "basspod", 2, "23:30", "00:30"), mk("bp7", "Getter", "Dubstep", "basspod", 2, "00:30", "01:30"), mk("bp8", "Eptic b2b Space Laces", "Dubstep", "basspod", 2, "01:30", "02:30"), mk("bp9", "Doctor P b2b Flux Pavilion b3b Funtcase", "Dubstep", "basspod", 2, "02:30", "03:30"), mk("bp10", "Hol!", "Dubstep", "basspod", 2, "03:30", "04:30"), mk("bp11", "Mary Droppinz", "Dubstep", "basspod", 2, "04:30", "05:30"), mk("bp12", "Nightstalker with MC Dino", "Dubstep", "basspod", 3, "19:00", "19:50"), mk("bp13", "Sippy", "Dubstep", "basspod", 3, "19:50", "20:40"), mk("bp14", "Eazybaked", "Bass", "basspod", 3, "20:40", "21:30"), mk("bp15", "Infekt b2b Samplifire", "Dubstep", "basspod", 3, "21:30", "22:30"), mk("bp32", "A.M.C w/ Phantom", "DnB", "basspod", 3, "22:30", "23:30"), mk("bp16", "Virtual Riot", "Dubstep", "basspod", 3, "23:30", "00:30"), mk("bp17", "Peekaboo", "Dubstep", "basspod", 3, "00:30", "01:30"), mk("bp18", "Ahee b2b Liquid Stranger", "Dubstep / Bass", "basspod", 3, "01:30", "02:30"), mk("bp19", "Whethan", "Electronic", "basspod", 3, "02:30", "03:30"), mk("bp20", "Boogie T b2b Distinct Motive", "Dubstep", "basspod", 3, "03:30", "04:30"), mk("bp33", "Æon:Mode (Sunrise Set)", "Dubstep / Bass", "basspod", 3, "04:30", "05:30")];
var _STYLIZED_LETTERS = {
  "¥": "y",
  "ø": "o",
  "$": "s",
  "€": "e",
  "1": "i"
};
function foldBilledName(s) {
  return String(s || "").toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[¥ø$€1]/g, c => _STYLIZED_LETTERS[c]).replace(/[^\p{L}\p{N}]+/gu, "");
}
function billedNameMatches(name, query) {
  var q = String(query || "").trim().toLowerCase();
  if (!q) return false;
  if (String(name || "").toLowerCase().includes(q)) return true;
  var fq = foldBilledName(q);
  return !!fq && foldBilledName(name).includes(fq);
}
function resolvedStageAnchors(cfg) {
  var byId = new Map();
  for (var g of cfg?.gpsAnchors || []) {
    if (!g || typeof g.lat !== "number" || typeof g.lng !== "number") continue;
    byId.set(g.stageId, {
      stageId: g.stageId,
      lat: g.lat,
      lng: g.lng,
      anchorSource: g.src || "poster"
    });
  }
  for (var c of cfg?.crowdAnchors || []) {
    if (!c || typeof c.lat !== "number" || typeof c.lng !== "number") continue;
    byId.set(c.stageId, {
      stageId: c.stageId,
      lat: c.lat,
      lng: c.lng,
      anchorSource: "crowd"
    });
  }
  return Array.from(byId.values());
}
function resolvedStageAnchor(cfg, stageId) {
  return resolvedStageAnchors(cfg).find(a => a.stageId === stageId) || null;
}
function _weekendMajorityIsW2(saved) {
  if (!Array.isArray(saved) || !saved.length) return false;
  var all = typeof window !== "undefined" && window.ARTISTS || [];
  var want = new Set(saved);
  var w1 = 0,
    w2 = 0;
  for (var a of all) {
    if (!want.has(a.id)) continue;
    if (a.weekend === "W2") w2++;else if (a.weekend === "W1") w1++;
  }
  return w2 > w1;
}
var _wkMemo = null;
function _w2BeganMs(cfg, w, shift) {
  var nums = Object.keys(cfg && cfg.dayDates || {}).map(Number).sort((a, b) => a - b);
  var d1 = nums.length ? cfg.dayDates[nums[0]] : null;
  if (!d1 || typeof d1.midnightUtc !== "number") return w.W2;
  return Math.min(w.W2, d1.midnightUtc + shift + 8 * 3600000);
}
function _w1WrappedMs(cfg, w, shift) {
  var began = _w2BeganMs(cfg, w, shift);
  var nums = Object.keys(cfg && cfg.dayDates || {}).map(Number).sort((a, b) => a - b);
  var last = nums.length ? cfg.dayDates[nums[nums.length - 1]] : null;
  if (!last || typeof last.midnightUtc !== "number") return began;
  return Math.min(began, last.midnightUtc + 32 * 3600000);
}
function _weekendShiftMs(cfg, nowMs, savedIds) {
  var w = cfg && cfg.weekendStartMs;
  if (!w || typeof w.W1 !== "number" || typeof w.W2 !== "number") return 0;
  var shift = w.W2 - w.W1;
  if (!(shift > 0)) return 0;
  var now = typeof nowMs === "number" ? nowMs : Date.now();
  if (now >= _w1WrappedMs(cfg, w, shift)) return shift;
  var chosen = chosenWeekend(cfg);
  if (chosen) return chosen === "W2" ? shift : 0;
  try {
    if (Array.isArray(savedIds)) return _weekendMajorityIsW2(savedIds) ? shift : 0;
    var raw = localStorage.getItem(`${cfg.id}_saved_v1`) || "[]";
    if (_wkMemo && _wkMemo.fid === cfg.id && _wkMemo.raw === raw) return _wkMemo.shift;
    var out = _weekendMajorityIsW2(JSON.parse(raw)) ? shift : 0;
    _wkMemo = {
      fid: cfg.id,
      raw,
      shift: out
    };
    return out;
  } catch {}
  return 0;
}
function weekendIsUsersChoice(cfg, artists) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  var w = c && c.weekendStartMs;
  if (c.untimedShortlist === false || !w || typeof w.W1 !== "number" || typeof w.W2 !== "number") return false;
  var arts = artists || (typeof _DATA_SETS !== "undefined" && _DATA_SETS[c.id] || {}).artists || [];
  return arts.length > 0 && arts.every(a => !a.weekend || a.weekend === "both");
}
function chosenWeekend(cfg) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  if (!c || !c.id || !c.weekendStartMs) return null;
  try {
    var v = localStorage.getItem(`${c.id}_weekend_v1`);
    return v === "W1" || v === "W2" ? v : null;
  } catch {
    return null;
  }
}
function chooseWeekend(cfg, wk) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  if (!c || !c.id || wk !== "W1" && wk !== "W2" || !weekendIsUsersChoice(c)) return false;
  try {
    localStorage.setItem(`${c.id}_weekend_v1`, wk);
  } catch {
    return false;
  }
  _wkMemo = null;
  _nowCache = null;
  return true;
}
function weekendDatesText(cfg, wk) {
  var c = cfg || FESTIVAL_CONFIG;
  var nums = Object.keys(c && c.dayDates || {}).map(Number).sort((a, b) => a - b);
  if (!nums.length) return "";
  var sh = (festivalWeekendShifts(c).find(s => s.weekend === wk) || {
    shift: 0
  }).shift;
  var M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var at = n => {
    var d = c.dayDates[n];
    return new Date((typeof d.midnightUtc === "number" ? d.midnightUtc : Date.UTC(d.y, d.m, d.d)) + sh);
  };
  var a = at(nums[0]),
    b = at(nums[nums.length - 1]);
  var am = M[a.getUTCMonth()],
    bm = M[b.getUTCMonth()];
  return am === bm ? `${am} ${a.getUTCDate()}–${b.getUTCDate()}, ${b.getUTCFullYear()}` : `${am} ${a.getUTCDate()} – ${bm} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
}
function lineupHasNoTimes(artists) {
  var arts = artists || typeof window !== "undefined" && window.ARTISTS || ARTISTS || [];
  return arts.length > 0 && arts.every(a => !a.start);
}
function shortlistMode(cfg, artists) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  return !!c && c.untimedShortlist !== false && lineupHasNoTimes(artists);
}
function activeWeekend(cfg, nowMs, savedIds) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  if (!c || !c.weekendStartMs) return null;
  return _weekendShiftMs(c, nowMs, savedIds) ? "W2" : "W1";
}
var _lineupMemo = null;
function lineupFor(weekend) {
  var all = typeof window !== "undefined" && window.ARTISTS || ARTISTS || [];
  if (!weekend || weekend === "all") return all;
  if (_lineupMemo && _lineupMemo.src === all && _lineupMemo.wk === weekend) return _lineupMemo.list;
  var list = all.filter(a => actPlaysWeekend(a, weekend));
  _lineupMemo = {
    src: all,
    wk: weekend,
    list
  };
  return list;
}
function activeLineup(savedIds) {
  return lineupFor(activeWeekend(null, undefined, savedIds));
}
function savedInLineup(savedIds) {
  if (!Array.isArray(savedIds) || !savedIds.length) return [];
  var known = new Set(lineupFor("all").map(a => a.id));
  return savedIds.filter(id => known.has(id));
}
var CLASH_KEPT_BOTH_KEY = "plursky_conflicts_kept_both_v1";
var SPLIT_STEP_MIN = 5;
function _l3Read(key, fallback) {
  try {
    var v = JSON.parse(localStorage.getItem(key) || "null");
    return v == null ? fallback : v;
  } catch {
    return fallback;
  }
}
function _l3Changed() {
  try {
    window.dispatchEvent(new CustomEvent("plursky:attend-change"));
  } catch {}
}
function _attendKey(fid) {
  return `${fid || FESTIVAL_CONFIG.id}_attend_v1`;
}
function attendWindows(fid) {
  var v = _l3Read(_attendKey(fid), {});
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}
function nightMinToHHMM(m) {
  var h = Math.floor(m / 60) % 24,
    mm = m % 60;
  return `${String(h).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}
function _attendLineup(fid) {
  var id = fid || FESTIVAL_CONFIG.id;
  if (id === FESTIVAL_CONFIG.id) return lineupFor("all");
  var ds = typeof window !== "undefined" && window._DATA_SETS || {};
  return ds[id] && Array.isArray(ds[id].artists) ? ds[id].artists : [];
}
function _attendFits(a, w) {
  if (!a || !w || typeof w !== "object") return false;
  var s = toNightMin(a.start),
    e = toNightMin(a.end),
    ws = toNightMin(w.start),
    we = toNightMin(w.end);
  return ws >= s && we <= e && ws < we && !(ws === s && we === e);
}
function _attendSameNight(a, b) {
  return a.day === b.day && _attendSameWeekend(a, b);
}
function _attendSameWeekend(a, b) {
  var wa = a.weekend,
    wb = b.weekend;
  return !wa || !wb || wa === "both" || wb === "both" || wa === wb;
}
function attendWindow(a, fid, savedIds) {
  var whole = {
    start: a && a.start,
    end: a && a.end,
    partial: false,
    with: null
  };
  if (!a || !a.start || !a.end) return whole;
  var all = attendWindows(fid),
    w = all[a.id];
  if (!_attendFits(a, w)) return whole;
  if (w.with) {
    var saved = savedIds || _l3Read(`${fid || FESTIVAL_CONFIG.id}_saved_v1`, []);
    if (Array.isArray(saved) && !saved.includes(w.with)) return whole;
    var partner = _attendLineup(fid).find(x => x.id === w.with);
    var back = all[w.with];
    if (!partner || !_attendSameNight(a, partner) || !back || back.with !== a.id || !_attendFits(partner, back)) return whole;
  }
  return {
    start: w.start,
    end: w.end,
    partial: true,
    with: w.with || null
  };
}
function attendWindowLabel(a, win) {
  var w = win || attendWindow(a);
  if (!w.partial) return "";
  var late = w.start !== a.start,
    early = w.end !== a.end;
  if (late && early) return `You're there ${fmt12(w.start)} → ${fmt12(w.end)}`;
  return late ? `You arrive ${fmt12(w.start)} → ${fmt12(a.end)}` : `${fmt12(a.start)} → you leave ${fmt12(w.end)}`;
}
function setAttendWindow(id, start, end, withId, fid) {
  var all = attendWindows(fid);
  all[id] = {
    start,
    end,
    ...(withId ? {
      with: withId
    } : {})
  };
  try {
    localStorage.setItem(_attendKey(fid), JSON.stringify(all));
  } catch {}
  _l3Changed();
}
function resetAttendWindow(id, fid) {
  var all = attendWindows(fid);
  if (!(id in all)) return;
  delete all[id];
  try {
    localStorage.setItem(_attendKey(fid), JSON.stringify(all));
  } catch {}
  _l3Changed();
}
function clashPairKey(idA, idB) {
  return [idA, idB].sort().join("|");
}
function _acceptedPairs() {
  var v = _l3Read(CLASH_KEPT_BOTH_KEY, []);
  return new Set(Array.isArray(v) ? v : []);
}
function clashAccepted(a, b) {
  return !!a && !!b && _acceptedPairs().has(clashPairKey(a.id, b.id));
}
function acceptClash(a, b) {
  var s = _acceptedPairs();
  s.add(clashPairKey(a.id, b.id));
  try {
    localStorage.setItem(CLASH_KEPT_BOTH_KEY, JSON.stringify([...s]));
  } catch {}
  _l3Changed();
}
function attendOverlaps(a, b, fid, savedIds) {
  return overlaps(attendWindow(a, fid, savedIds), attendWindow(b, fid, savedIds));
}
function setsClash(a, b, fid, savedIds) {
  return attendOverlaps(a, b, fid, savedIds) && !clashAccepted(a, b);
}
function setsOverlapAccepted(a, b, fid, savedIds) {
  return attendOverlaps(a, b, fid, savedIds) && clashAccepted(a, b);
}
function splitRange(a, b) {
  if (!a || !b || !a.start || !a.end || !b.start || !b.end) return {
    first: null,
    second: null,
    lo: 0,
    hi: -1,
    def: 0,
    ok: false
  };
  var [first, second] = [a, b].sort((x, y) => toNightMin(x.start) - toNightMin(y.start) || toNightMin(x.end) - toNightMin(y.end) || String(x.id).localeCompare(String(y.id)));
  var lo = Math.max(toNightMin(second.start), toNightMin(first.start) + SPLIT_STEP_MIN);
  var hi = Math.min(toNightMin(first.end), toNightMin(second.end) - SPLIT_STEP_MIN);
  return {
    first,
    second,
    lo,
    hi,
    def: lo,
    ok: lo <= hi
  };
}
function snapSplitSwitch(v, lo, hi) {
  var n = Number(v);
  if (!Number.isFinite(n) || !(lo <= hi)) return lo;
  var top = lo + Math.floor((hi - lo) / SPLIT_STEP_MIN) * SPLIT_STEP_MIN;
  return Math.min(top, Math.max(lo, lo + Math.round((n - lo) / SPLIT_STEP_MIN) * SPLIT_STEP_MIN));
}
function splitBlocker(a, b, fid) {
  var _loop2 = function () {
      if (!x || !other) return 0;
      var w = attendWindow(x, fid);
      if (w.partial && w.with && w.with !== other.id) {
        var partner = _attendLineup(fid).find(p => p.id === w.with);
        if (partner) return {
          v: {
            act: x,
            partner
          }
        };
      }
    },
    _ret;
  for (var [x, other] of [[a, b], [b, a]]) {
    _ret = _loop2();
    if (_ret === 0) continue;
    if (_ret) return _ret.v;
  }
  return null;
}
function splitNight(a, b, switchMin, fid) {
  var {
    first,
    second,
    lo,
    hi,
    ok
  } = splitRange(a, b);
  if (!ok || splitBlocker(a, b, fid)) return false;
  var sw = snapSplitSwitch(switchMin, lo, hi);
  setAttendWindow(first.id, first.start, nightMinToHHMM(sw), second.id, fid);
  setAttendWindow(second.id, nightMinToHHMM(sw), second.end, first.id, fid);
  return true;
}
var CLASH_SPLIT_MIN_MIN = 30;
function _clashName(a) {
  return String(a && a.name || "").trim().toLowerCase();
}
function clashPlaysAgain(a, lineup) {
  if (!a) return null;
  var n = _clashName(a);
  var again = (lineup || []).filter(x => x && x.id !== a.id && x.start && x.end && _clashName(x) === n && x.day > a.day && _attendSameWeekend(a, x));
  return again.sort((x, y) => x.day - y.day || toNightMin(x.start) - toNightMin(y.start) || String(x.id).localeCompare(String(y.id)))[0] || null;
}
function clashSuggestion(a, b, ctx) {
  if (!a || !b || a.id === b.id) return null;
  var c = ctx || {};
  var lineup = c.lineup || _attendLineup(c.fid);
  var matched = new Set(c.matchedIds || _l3Read("spotify_matched_ids_v1", []) || []);
  var dayLabel = c.dayLabel || (d => {
    var x = (typeof DAYS !== "undefined" ? DAYS : []).find(y => y.n === d);
    return x ? x.label : `Day ${d}`;
  });
  var keep = (k, d, rule, reason) => ({
    kind: "keep",
    keepId: k.id,
    dropId: d.id,
    rule,
    reason
  });
  var againA = clashPlaysAgain(a, lineup),
    againB = clashPlaysAgain(b, lineup);
  if (!!againA !== !!againB) {
    var [goes, stays, at] = againA ? [a, b, againA] : [b, a, againB];
    return keep(stays, goes, "plays-again", `Keep ${actDisplayName(stays.name)}. ${actDisplayName(goes.name)} plays again ${dayLabel(at.day)} at ${fmt12(at.start)}.`);
  }
  var mA = matched.has(a.id),
    mB = matched.has(b.id);
  if (mA !== mB) {
    var [k, d] = mA ? [a, b] : [b, a];
    return keep(k, d, "your-music", `Keep ${actDisplayName(k.name)}. It is in your Spotify artists.`);
  }
  var r = splitRange(a, b);
  if (r.ok) {
    var sw = snapSplitSwitch((r.lo + r.hi) / 2, r.lo, r.hi);
    var firstMin = sw - toNightMin(r.first.start),
      secondMin = toNightMin(r.second.end) - sw;
    if (firstMin >= CLASH_SPLIT_MIN_MIN && secondMin >= CLASH_SPLIT_MIN_MIN) {
      return {
        kind: "split",
        firstId: r.first.id,
        secondId: r.second.id,
        switchMin: sw,
        rule: "split",
        reason: `Split: ${actDisplayName(r.first.name)} until ${fmt12(nightMinToHHMM(sw))}, then ${actDisplayName(r.second.name)} (${firstMin} and ${secondMin} min).`
      };
    }
  }
  return null;
}
function useAttendVersion() {
  var [v, setV] = React.useState(0);
  React.useEffect(() => {
    var f = () => setV(x => x + 1);
    window.addEventListener("plursky:attend-change", f);
    return () => window.removeEventListener("plursky:attend-change", f);
  }, []);
  return v;
}
function _alertsKeptKey(fid) {
  return `${fid || FESTIVAL_CONFIG.id}_alerts_kept_v1`;
}
function alertsKeptIds(fid) {
  var v = _l3Read(_alertsKeptKey(fid), []);
  return Array.isArray(v) ? v.filter(x => typeof x === "string") : [];
}
function setAlertsKept(id, on, fid) {
  var cur = alertsKeptIds(fid);
  var next = on ? cur.includes(id) ? cur : [...cur, id] : cur.filter(x => x !== id);
  if (next.length === cur.length && next.every((x, i) => x === cur[i])) return;
  try {
    localStorage.setItem(_alertsKeptKey(fid), JSON.stringify(next));
  } catch {}
  _l3Changed();
}
function pruneAlertsKept(savedIds, fid) {
  var saved = new Set(savedIds || []);
  var cur = alertsKeptIds(fid);
  if (cur.some(id => saved.has(id))) {
    try {
      localStorage.setItem(_alertsKeptKey(fid), JSON.stringify(cur.filter(id => !saved.has(id))));
    } catch {}
    _l3Changed();
  }
}
function reminderSetIds(savedIds, fid) {
  var saved = Array.isArray(savedIds) ? savedIds : [];
  return [...saved, ...alertsKeptIds(fid).filter(id => !saved.includes(id))];
}
var _CLASH_LOSERS = new Set();
function noteClashLoser(id) {
  if (id && !_CLASH_LOSERS.has(id)) {
    _CLASH_LOSERS.add(id);
    _l3Changed();
  }
}
function clashLoserIds() {
  return [..._CLASH_LOSERS];
}
function momentWeekend(takenAt, cfg) {
  var c = cfg || typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  var w = c && c.weekendStartMs;
  if (!w || typeof w.W1 !== "number" || typeof w.W2 !== "number" || !(w.W2 > w.W1)) return null;
  var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(takenAt || ""));
  if (!m) return null;
  var ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - (c.utcOffsetHours || 0) * 3600000;
  return ms >= (w.W1 + w.W2) / 2 ? "W2" : "W1";
}
function momentLineup(m) {
  var wk = momentWeekend(m && m.takenAt);
  return wk ? lineupFor(wk) : activeLineup();
}
function _shiftDayDate(d, shift) {
  if (!d || !shift) return d;
  var at = new Date(d.midnightUtc + shift);
  return {
    ...d,
    midnightUtc: d.midnightUtc + shift,
    m: at.getUTCMonth(),
    d: at.getUTCDate()
  };
}
function dayDateFor(day, nowMs, savedIds) {
  var cfg = typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  var d = cfg && cfg.dayDates && cfg.dayDates[day];
  if (!d) return null;
  return _shiftDayDate(d, _weekendShiftMs(cfg, nowMs, savedIds));
}
function artistDayDate(a, nowMs, savedIds) {
  if (!a) return null;
  var cfg = typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  var d = cfg && cfg.dayDates && cfg.dayDates[a.day];
  if (!d) return null;
  if (a.weekend === "W1") return d;
  if (a.weekend === "W2") {
    var w = cfg && cfg.weekendStartMs;
    var shift = w && typeof w.W1 === "number" && typeof w.W2 === "number" ? w.W2 - w.W1 : 0;
    return _shiftDayDate(d, shift > 0 ? shift : 0);
  }
  return dayDateFor(a.day, nowMs, savedIds);
}
var _tzFmt = {};
var _tzNightShifts = {};
function _utcOffsetMs(tz, ms) {
  var f = _tzFmt[tz] || (_tzFmt[tz] = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }));
  var p = {};
  for (var x of f.formatToParts(new Date(ms))) p[x.type] = x.value;
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - ms;
}
function _wallMs(dayDate, hhmm, tz) {
  var t = /^(\d{1,2}):(\d{2})$/.exec(hhmm || "");
  if (!dayDate || !t) return null;
  var h = +t[1],
    m = +t[2];
  var naive = dayDate.midnightUtc + ((h < 8 ? h + 24 : h) * 60 + m) * 60000;
  if (!tz || typeof Intl === "undefined") return naive;
  try {
    var key = tz + "|" + dayDate.midnightUtc;
    if (!(key in _tzNightShifts)) {
      var _o = _utcOffsetMs(tz, dayDate.midnightUtc);
      _tzNightShifts[key] = _utcOffsetMs(tz, dayDate.midnightUtc + 32 * 3600000) === _o ? null : _o;
    }
    var o0 = _tzNightShifts[key];
    if (o0 === null) return naive;
    var back = _utcOffsetMs(tz, dayDate.midnightUtc + 32 * 3600000) < o0 ? 1000 : 0;
    var ms = naive;
    for (var i = 0; i < 2; i++) ms = naive + o0 - _utcOffsetMs(tz, ms - back);
    return ms;
  } catch {
    return naive;
  }
}
function _cfgActDayDate(cfg, a) {
  var d = cfg && cfg.dayDates && a && cfg.dayDates[a.day];
  if (!d || a.weekend !== "W2") return d || null;
  var w = cfg.weekendStartMs;
  var shift = w && typeof w.W1 === "number" && typeof w.W2 === "number" ? w.W2 - w.W1 : 0;
  return shift > 0 ? _shiftDayDate(d, shift) : d;
}
var ATTEND_GAP_MS = 5 * 60000;
var ATTEND_GRACE_MS = 5 * 60000;
var ATTEND_FULL_SHARE = 0.85;
var ATTEND_FULL_EDGE_MS = 10 * 60000;
var ATTEND_PARTIAL_MS = 15 * 60000;
var ATTEND_PARTIAL_SHARE = 0.25;
var ATTEND_PHOTO_MS = 2 * 60000;
function _haversineMeters(lat1, lng1, lat2, lng2) {
  var R = 6371000;
  var toRad = d => d * Math.PI / 180;
  var dLat = toRad(lat2 - lat1);
  var dLng = toRad(lng2 - lng1);
  var a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
var STAGE_FIX_ATTEND = {
  maxAgeMs: 60000,
  maxAccM: 100,
  maxDistM: 140,
  minMarginM: 35
};
var STAGE_FIX_ATTEND_SAVER = {
  maxAgeMs: 120000,
  maxAccM: 100,
  maxDistM: 140,
  minMarginM: 35
};
var STAGE_FIX_PHOTO = {
  maxAgeMs: Infinity,
  maxAccM: 100,
  maxDistM: 140,
  minMarginM: 35
};
function stageFixGate(anchors, fix, atMs, rules) {
  if (!fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return {
    status: fix && fix.denied ? "denied" : "none"
  };
  var accM = Number.isFinite(fix.accuracy) ? fix.accuracy : null;
  if (!anchors || !anchors.length) return {
    status: "no-anchors",
    accM
  };
  var d = anchors.map(a => ({
    stageId: a.stageId,
    dist: _haversineMeters(fix.lat, fix.lng, a.lat, a.lng)
  })).sort((x, y) => x.dist - y.dist || String(x.stageId).localeCompare(String(y.stageId)));
  var out = {
    accM,
    distM: d[0].dist,
    marginM: d.length > 1 ? d[1].dist - d[0].dist : null
  };
  if (typeof fix.timestamp === "number" && atMs - fix.timestamp > rules.maxAgeMs) return {
    ...out,
    status: "stale"
  };
  if (accM == null || accM > rules.maxAccM) return {
    ...out,
    status: "coarse"
  };
  if (d[0].dist > rules.maxDistM) return {
    ...out,
    status: "outside"
  };
  if (out.marginM != null && out.marginM < rules.minMarginM) return {
    ...out,
    status: "ambiguous"
  };
  return {
    ...out,
    status: "trusted",
    stageId: d[0].stageId
  };
}
function photoFixAccM(m) {
  var a = m && m.gpsAccM;
  return typeof a === "number" && Number.isFinite(a) && a > 0 ? a : null;
}
function photoFixAccClass(acc) {
  if (acc == null) return "unknown";
  return acc <= STAGE_FIX_PHOTO.maxAccM ? "precise" : "coarse";
}
function attendEvidenceAnchors(cfg) {
  var measured = (typeof resolvedStageAnchors === "function" ? resolvedStageAnchors(cfg) : cfg && cfg.gpsAnchors || []).filter(a => {
    var s = a.anchorSource || a.src;
    return s === "osm" || s === "crowd";
  });
  if (!cfg || !cfg.id || typeof stageCalibrationAnchors !== "function") return measured;
  var have = new Set(measured.map(a => a.stageId));
  return measured.concat(stageCalibrationAnchors(cfg, have));
}
function attendQualifyFixes(samples, anchors, rules = STAGE_FIX_ATTEND) {
  var out = [];
  for (var f of samples || []) {
    if (!f) continue;
    var ms = typeof f.timestamp === "number" ? f.timestamp : f.atMs;
    var g = stageFixGate(anchors, f, typeof f.atMs === "number" ? f.atMs : ms, rules);
    if (g.status === "trusted" && typeof ms === "number") out.push({
      ms,
      stageId: g.stageId
    });
  }
  return out;
}
function attendFixesToIntervals(fixes, gapMs = ATTEND_GAP_MS) {
  var ok = (fixes || []).filter(f => f && typeof f.ms === "number" && isFinite(f.ms) && f.stageId != null).slice().sort((x, y) => x.ms - y.ms || String(x.stageId).localeCompare(String(y.stageId)));
  var out = {};
  var run = null;
  for (var f of ok) {
    if (run && run.stageId === f.stageId && f.ms - run.to <= gapMs) {
      run.to = f.ms;
      continue;
    }
    run = {
      stageId: f.stageId,
      from: f.ms,
      to: f.ms
    };
    (out[f.stageId] = out[f.stageId] || []).push(run);
  }
  for (var k of Object.keys(out)) out[k] = out[k].map(r => ({
    from: r.from,
    to: r.to,
    src: "gps"
  }));
  return out;
}
function attendTimeClass(a) {
  if (!a || setTimeStatus(a) !== "confirmed" || _hhmmNightMin(a.end) == null) return "blank";
  return a.sourceClass === "third_party" ? "third_party" : "settled";
}
function attendSetWindowMs(a, cfg, runs) {
  var base = _cfgActDayDate(cfg, a);
  if (!base) return null;
  var win = d => {
    var s = _wallMs(d, a.start, cfg && cfg.tz),
      e = _wallMs(d, a.end, cfg && cfg.tz);
    return s != null && e != null && e > s ? {
      startMs: s,
      endMs: e
    } : null;
  };
  var w1 = win(base);
  var wk = cfg && cfg.weekendStartMs;
  var shift = a.weekend === "W1" || a.weekend === "W2" || !wk ? 0 : typeof wk.W1 === "number" && typeof wk.W2 === "number" ? wk.W2 - wk.W1 : 0;
  if (!(shift > 0) || !w1) return w1;
  var w2 = win(_shiftDayDate(base, shift));
  if (!w2) return w1;
  var score = w => _attendPresenceMs(runs, w) + (runs || []).filter(r => r.src === "photo" && r.from >= w.startMs - ATTEND_GRACE_MS && r.from <= w.endMs + ATTEND_GRACE_MS).length;
  return score(w2) > score(w1) ? w2 : w1;
}
function _attendPresenceMs(runs, w) {
  var ms = 0;
  for (var r of runs || []) if (r.src !== "photo") ms += Math.max(0, Math.min(r.to, w.endMs) - Math.max(r.from, w.startMs));
  return ms;
}
function attendanceVerdict(a, intervals, cfg, opts = {}) {
  var timeClass = attendTimeClass(a);
  var runs = (intervals && a && intervals[a.stage] || []).filter(r => r && typeof r.from === "number" && typeof r.to === "number" && r.to >= r.from);
  var res = (verdict, caught, minutes, setMin, span) => ({
    verdict,
    caught,
    minutes,
    setMin,
    timeClass,
    span: span || null
  });
  var span = rs => rs.length ? {
    from: Math.min(...rs.map(r => r.from)),
    to: Math.max(...rs.map(r => r.to))
  } : null;
  var w = timeClass === "blank" ? null : attendSetWindowMs(a, cfg, runs);
  var setMin = w ? Math.round((w.endMs - w.startMs) / 60000) : null;
  if (opts.manual === "full" || opts.manual === "partial") return res(opts.manual, true, null, setMin, span(runs));
  if (!w) return runs.length ? res("unknown", false, null, null, span(runs)) : res("none", false, null, null, null);
  var lo = w.startMs - ATTEND_GRACE_MS,
    hi = w.endMs + ATTEND_GRACE_MS;
  var inside = runs.filter(r => r.to >= (r.src === "photo" ? lo - ATTEND_PHOTO_MS : lo) && r.from <= (r.src === "photo" ? hi + ATTEND_PHOTO_MS : hi));
  if (!inside.length) return res("none", false, null, setMin, null);
  var gps = inside.filter(r => r.src !== "photo");
  var P = _attendPresenceMs(gps, w),
    L = w.endMs - w.startMs;
  var minutes = Math.round(P / 60000);
  var reached = P >= ATTEND_PARTIAL_MS || P >= ATTEND_PARTIAL_SHARE * L;
  if (timeClass === "third_party") return reached || gps.length < inside.length ? res("unknown", true, minutes, setMin, span(inside)) : res("brief", false, minutes, setMin, span(inside));
  var first = gps.length ? Math.min(...gps.map(r => r.from)) : Infinity;
  var last = gps.length ? Math.max(...gps.map(r => r.to)) : -Infinity;
  var edges = {
    arrivedMin: Math.max(0, Math.round((first - w.startMs) / 60000)),
    leftEarlyMin: Math.max(0, Math.round((w.endMs - last) / 60000))
  };
  if (P >= ATTEND_FULL_SHARE * L && first <= w.startMs + ATTEND_FULL_EDGE_MS && last >= w.endMs - ATTEND_FULL_EDGE_MS) return {
    ...res("full", true, minutes, setMin, span(inside)),
    ...edges
  };
  if (reached) return {
    ...res("partial", true, minutes, setMin, span(inside)),
    ...edges
  };
  if (gps.length < inside.length) return res("unknown", true, minutes, setMin, span(inside));
  return res("brief", false, minutes, setMin, span(inside));
}
function attendanceVerdictLabel(v) {
  if (!v) return "";
  if (v.verdict === "full") return "Full set";
  var r5 = n => Math.max(5, Math.round(n / 5) * 5);
  if (v.verdict === "partial") return v.minutes != null && v.setMin ? `≈ ${r5(v.minutes)} of ${r5(v.setMin)} min` : "Part of the set";
  if (v.verdict === "unknown" && v.caught && v.minutes) return `≈ ${r5(v.minutes)} min`;
  return "";
}
function attendanceReceipt(v) {
  if (!v || v.arrivedMin == null || v.leftEarlyMin == null) return "";
  if (v.verdict === "full") return "start to finish";
  if (v.verdict !== "partial") return "";
  var r5 = n => Math.round(n / 5) * 5;
  var a = r5(v.arrivedMin),
    l = r5(v.leftEarlyMin);
  if (a > 0 && l > 0) return `arrived ${a} min in, left ${l} min early`;
  if (a > 0) return `arrived ${a} min in, stayed to the end`;
  if (l > 0) return `there from the start, left ${l} min early`;
  return "";
}
function setTrackAppend(entry, fix, gapMs = ATTEND_GAP_MS) {
  var e = {
    last: entry && entry.last ? {
      ...entry.last
    } : null,
    runs: {}
  };
  for (var k of Object.keys(entry && entry.runs || {})) e.runs[k] = entry.runs[k].map(r => ({
    from: r.from,
    to: r.to,
    src: r.src
  }));
  if (!fix || typeof fix.ms !== "number" || !isFinite(fix.ms) || fix.stageId == null) return e;
  if (e.last && fix.ms < e.last.ms) return e;
  var runs = e.runs[fix.stageId] = e.runs[fix.stageId] || [];
  var top = runs[runs.length - 1];
  if (e.last && e.last.stageId === fix.stageId && top && fix.ms - top.to <= gapMs) top.to = fix.ms;else runs.push({
    from: fix.ms,
    to: fix.ms,
    src: "gps"
  });
  e.last = {
    stageId: fix.stageId,
    ms: fix.ms
  };
  return e;
}
function setTrackEligibility(cfg, nowMs) {
  if (!cfg) return "no-festival";
  if (!attendEvidenceAnchors(cfg).length) return "no-stages";
  var phase = typeof _festivalPhase === "function" ? _festivalPhase({
    config: cfg
  }, nowMs) : "upcoming";
  return phase === "live" ? "live" : phase === "ended" ? "ended" : "not-live";
}
var SET_TRACK_MERGE_MS = 90 * 60000;
function setTrackWindows(cfg, artists, nowMs) {
  var raw = [];
  var shifts = festivalWeekendShifts(cfg).filter(w => w.shift > 0);
  for (var a of artists || []) {
    if (attendTimeClass(a) === "blank") continue;
    var base = _cfgActDayDate(cfg, a);
    if (!base) continue;
    var days = [base];
    if (a.weekend !== "W1" && a.weekend !== "W2") for (var wk of shifts) days.push(_shiftDayDate(base, wk.shift));
    for (var d of days) {
      var s = _wallMs(d, a.start, cfg && cfg.tz),
        e = _wallMs(d, a.end, cfg && cfg.tz);
      if (s != null && e != null && e > s) raw.push({
        from: s - ATTEND_GRACE_MS,
        to: e + ATTEND_GRACE_MS
      });
    }
  }
  raw.sort((x, y) => x.from - y.from || x.to - y.to);
  var out = [];
  for (var win of raw) {
    var top = out[out.length - 1];
    if (top && win.from - top.to <= SET_TRACK_MERGE_MS) top.to = Math.max(top.to, win.to);else out.push({
      ...win
    });
  }
  return typeof nowMs === "number" ? out.filter(x => x.to >= nowMs) : out;
}
function attendMomentMs(m, cfg) {
  var t = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(m && m.takenAt || "");
  if (!t) return null;
  var naive = Date.UTC(+t[1], +t[2] - 1, +t[3], +t[4], +t[5], +(t[6] || 0));
  var tz = cfg && cfg.tz;
  if (!tz || typeof Intl === "undefined") return naive - (cfg && cfg.utcOffsetHours || 0) * 3600000;
  try {
    return naive - _utcOffsetMs(tz, naive - _utcOffsetMs(tz, naive));
  } catch {
    return null;
  }
}
function attendMomentPoints(moments, cfg, artists) {
  var out = {};
  if (!cfg || !cfg.id) return out;
  var measured = new Set(attendEvidenceAnchors(cfg).map(a => a.stageId));
  var stageOf = new Map((artists || []).map(a => [a.id, a.stage]));
  var all = Array.isArray(moments) ? moments : Object.values(moments || {}).flat();
  for (var m of all) {
    if (!m || m.dateUnverified || m.festivalId !== cfg.id) continue;
    var stageId = null,
      via = null;
    if (m.kind === "checkin") {
      if (m.locationSource === "gps-live" && m.stageId) {
        stageId = m.stageId;
        via = "checkin";
      }
    } else if (m.artistId && m.autoTagged && !m.tagAmbiguous && m.tagSource !== "manual" && /(stage-gps|trusted-gps)/.test(m.matchEvidence || "")) {
      stageId = stageOf.get(m.artistId) || null;
      via = "photo";
    }
    if (!stageId || !measured.has(stageId)) continue;
    var ms = attendMomentMs(m, cfg);
    if (ms == null) continue;
    (out[stageId] = out[stageId] || []).push({
      from: ms,
      to: ms,
      src: "photo",
      via,
      momentId: m.id || null
    });
  }
  for (var k of Object.keys(out)) out[k].sort((x, y) => x.from - y.from || String(x.momentId).localeCompare(String(y.momentId)));
  return out;
}
function attendMergeEvidence(...sources) {
  var out = {};
  for (var src of sources) {
    for (var [stageId, list] of Object.entries(src || {})) {
      var _loop3 = function (r) {
          if (!r || typeof r.from !== "number" || typeof r.to !== "number") return 0;
          var rows = out[stageId] = out[stageId] || [];
          if (r.src === "photo" && rows.some(x => x.src === "photo" && x.from === r.from)) return 0;
          rows.push({
            ...r
          });
        },
        _ret2;
      for (var r of list || []) {
        _ret2 = _loop3(r);
        if (_ret2 === 0) continue;
      }
    }
  }
  for (var k of Object.keys(out)) {
    out[k].sort((x, y) => x.from - y.from || x.to - y.to);
    var merged = [];
    for (var _r of out[k]) {
      var prev = null;
      if (_r.src !== "photo") for (var i = merged.length - 1; i >= 0; i--) if (merged[i].src !== "photo") {
        prev = merged[i];
        break;
      }
      if (prev && _r.from <= prev.to) {
        if (_r.to > prev.to) prev.to = _r.to;
        continue;
      }
      merged.push(_r);
    }
    out[k] = merged;
  }
  return out;
}
function attendEvidenceList(a, intervals, cfg) {
  if (!a || !a.stage) return [];
  var runs = intervals && intervals[a.stage] || [];
  var w = attendTimeClass(a) === "blank" ? null : attendSetWindowMs(a, cfg, runs);
  var lo = w ? w.startMs - ATTEND_GRACE_MS - ATTEND_PHOTO_MS : -Infinity;
  var hi = w ? w.endMs + ATTEND_GRACE_MS + ATTEND_PHOTO_MS : Infinity;
  return runs.filter(r => r.to >= lo && r.from <= hi).map(r => ({
    kind: r.src === "photo" ? r.via || "photo" : "gps",
    from: r.from,
    to: r.to
  }));
}
function _scheduleActs(artists) {
  return (artists || []).map(a => {
    var o = {
      id: a.id,
      name: a.name,
      day: a.day,
      stage: a.stage ?? null,
      start: a.start || "",
      end: a.end || ""
    };
    if (a.weekend != null) o.weekend = a.weekend;
    if (setTimeStatus(a) === "unconfirmed") o.timeStatus = "unconfirmed";
    return o;
  });
}
var _SCHED_KINDS = ["day", "stage", "start", "end", "weekend"];
function _schedSlot(a) {
  var t = v => typeof v === "string" && /^\d:\d\d$/.test(v) ? "0" + v : v || "";
  return {
    day: a.day,
    stage: a.stage ?? null,
    start: t(a.start),
    end: t(a.end),
    weekend: a.weekend ?? null
  };
}
function _schedIndex(acts, side) {
  var m = new Map();
  for (var a of acts || []) {
    if (!a || a.id == null) continue;
    if (m.has(a.id)) throw new Error(`diffSchedule: act ${a.id} appears twice in the ${side} schedule`);
    m.set(a.id, a);
  }
  return m;
}
function diffSchedule(oldActs, newActs, cfg) {
  var before = _schedIndex(oldActs, "old"),
    after = _schedIndex(newActs, "new");
  var counts = {
    day: 0,
    stage: 0,
    start: 0,
    end: 0,
    weekend: 0,
    cancelled: 0,
    added: 0
  };
  var changes = [];
  var at = s => _wallMs(_cfgActDayDate(cfg, s), s.start, cfg && cfg.tz);
  var unchanged = 0;
  var _loop4 = function () {
      var b = _schedSlot(o),
        n = after.get(id);
      if (!n) {
        changes.push({
          id,
          name: o.name,
          kinds: ["cancelled"],
          before: b,
          after: null,
          startDeltaMin: null
        });
        counts.cancelled++;
        return 0;
      }
      var f = _schedSlot(n);
      var kinds = _SCHED_KINDS.filter(k => b[k] !== f[k]);
      if (!kinds.length) {
        unchanged++;
        return 0;
      }
      kinds.forEach(k => counts[k]++);
      var s0 = at(b),
        s1 = at(f);
      changes.push({
        id,
        name: n.name,
        kinds,
        before: b,
        after: f,
        startDeltaMin: s0 != null && s1 != null ? Math.round((s1 - s0) / 60000) : null
      });
    },
    _ret3;
  for (var [id, o] of before) {
    _ret3 = _loop4();
    if (_ret3 === 0) continue;
  }
  for (var [_id2, n] of after) {
    if (before.has(_id2)) continue;
    changes.push({
      id: _id2,
      name: n.name,
      kinds: ["added"],
      before: null,
      after: _schedSlot(n),
      startDeltaMin: null
    });
    counts.added++;
  }
  return {
    changes,
    counts,
    unchanged
  };
}
function _schedMerge(a, c) {
  var o = {
    ...a,
    name: c.name ?? a.name,
    day: c.after.day,
    stage: c.after.stage,
    start: c.after.start,
    end: c.after.end
  };
  if (c.after.weekend != null) o.weekend = c.after.weekend;else delete o.weekend;
  return o;
}
function applyScheduleDiff(acts, diff) {
  var byId = new Map((diff && diff.changes || []).map(c => [c.id, c]));
  var out = [],
    seen = new Set();
  for (var a of acts || []) {
    var c = byId.get(a.id);
    if (!c) {
      out.push(a);
      continue;
    }
    if (!c.after) continue;
    seen.add(a.id);
    out.push(_schedMerge(a, c));
  }
  for (var _c of byId.values()) {
    if (_c.after && !seen.has(_c.id) && _c.kinds.includes("added")) out.push(_schedMerge({
      id: _c.id,
      name: _c.name
    }, _c));
  }
  return out;
}
var _SCHED_OVERLAY_KEY = "plursky_schedule_overlay_v1";
function _scheduleFeedUrl(fid) {
  var own = typeof location !== "undefined" && /^https?:$/.test(location.protocol);
  return (own ? "" : "https://plursky.com/") + `f/${fid}/schedule.json`;
}
async function fetchScheduleFeed(fid) {
  var r = await fetch(_scheduleFeedUrl(fid), {
    cache: "no-store"
  });
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
function _schedFingerprint(acts) {
  var s = JSON.stringify(acts);
  var h = 0x811c9dc5;
  for (var i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0") + ":" + s.length;
}
function _schedOverlays() {
  try {
    var o = JSON.parse(localStorage.getItem(_SCHED_OVERLAY_KEY) || "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}
function _schedOverlaysWrite(o) {
  try {
    if (Object.keys(o).length) localStorage.setItem(_SCHED_OVERLAY_KEY, JSON.stringify(o));else localStorage.removeItem(_SCHED_OVERLAY_KEY);
  } catch {}
}
function _schedFill(a, artists) {
  if (a.genre != null) return a;
  var low = (artists || []).reduce((m, x) => m == null || x.tier > m.tier ? x : m, null) || {};
  return {
    genre: "",
    country: "—",
    tier: low.tier ?? 3,
    img: low.img || "linear-gradient(135deg, #3a3a3a, #111)",
    bio: "",
    ...a
  };
}
function _unresolvedTimeRecord(ev, id) {
  var r = ev && Object.prototype.hasOwnProperty.call(ev, id) ? ev[id] : null;
  return r && r.status === "unresolved" ? r : null;
}
function _pinUnresolvedTimes(acts, ev, attach) {
  if (!ev || !Array.isArray(acts)) return acts;
  return acts.map(a => {
    var r = a && _unresolvedTimeRecord(ev, a.id);
    if (!r) return a;
    var o = {
      ...a,
      start: "",
      end: ""
    };
    if (attach) o.timeEvidence = r;
    return o;
  });
}
function _applyScheduleOverlays(sets) {
  var all = _schedOverlays();
  var dirty = false;
  var _loop5 = function () {
    var ds = sets[fid],
      ov = all[fid];
    if (!ds || !ov || !ov.diff || ov.base !== _schedFingerprint(_scheduleActs(ds.artists))) {
      delete all[fid];
      dirty = true;
      return 1;
    }
    try {
      var bundled = ds.artists;
      ds.artists = _pinUnresolvedTimes(applyScheduleDiff(bundled, ov.diff).map(a => _schedFill(a, bundled)), ds.timeEvidence, true);
      ds.bundledArtists = bundled;
    } catch {
      delete all[fid];
      dirty = true;
    }
  };
  for (var fid of Object.keys(all)) {
    if (_loop5()) continue;
  }
  if (dirty) _schedOverlaysWrite(all);
}
function _schedNightMin(t) {
  var [h, m] = t.split(":").map(Number);
  return (h < 8 ? h + 24 : h) * 60 + m;
}
function _schedClash(a, b) {
  if (a.day !== b.day || !a.start || !a.end || !b.start || !b.end) return false;
  var wa = a.weekend,
    wb = b.weekend;
  if (wa && wb && wa !== "both" && wb !== "both" && wa !== wb) return false;
  return _schedNightMin(a.start) < _schedNightMin(b.end) && _schedNightMin(b.start) < _schedNightMin(a.end);
}
function _schedStartMs(cfg, slot, now, saved) {
  if (!slot || !slot.start || !cfg || !cfg.dayDates) return null;
  var d = slot.weekend === "W1" || slot.weekend === "W2" ? _cfgActDayDate(cfg, slot) : _shiftDayDate(cfg.dayDates[slot.day], _weekendShiftMs(cfg, now, saved));
  return _wallMs(d, slot.start, cfg.tz);
}
function scheduleReview(fid, feed, opts = {}) {
  var ds = _DATA_SETS[fid];
  if (!ds || !feed || feed.festivalId !== fid || !Array.isArray(feed.acts)) return {
    error: "bad-feed"
  };
  var cfg = ds.config;
  var stageIds = new Set((ds.stages || []).map(s => s.id));
  var acts = _pinUnresolvedTimes(feed.acts.map(a => a && a.stage != null && !stageIds.has(a.stage) ? {
    ...a,
    stage: null
  } : a), ds.timeEvidence);
  var now = opts.now ?? Date.now();
  var saved = opts.saved || [];
  var shown = diffSchedule(_scheduleActs(ds.artists), acts, cfg);
  var stored = diffSchedule(_scheduleActs(ds.bundledArtists || ds.artists), acts, cfg);
  var base = {
    fid,
    feedHash: feed.scheduleHash || _schedFingerprint(acts),
    source: feed.source || null,
    shown,
    stored
  };
  if (!shown.changes.length) return {
    ...base,
    upToDate: true,
    savedChanges: [],
    clashes: [],
    reminders: [],
    dropSaved: []
  };
  var mine = new Set(saved);
  var after = applyScheduleDiff(ds.artists, shown);
  var pairs = list => {
    var s = list.filter(a => mine.has(a.id)),
      out = new Set();
    for (var i = 0; i < s.length; i++) for (var j = i + 1; j < s.length; j++) if (_schedClash(s[i], s[j])) out.add([s[i].id, s[j].id].sort().join("|"));
    return out;
  };
  var had = pairs(ds.artists),
    byId = new Map(after.map(a => [a.id, a]));
  var clashes = [...pairs(after)].filter(k => !had.has(k)).map(k => k.split("|").map(id => byId.get(id)));
  var savedChanges = shown.changes.filter(c => mine.has(c.id));
  var lead = (opts.leadMin ?? 15) * 60000;
  var reminders = !opts.remindersOn ? [] : savedChanges.map(c => {
    var t0 = _schedStartMs(cfg, c.before, now, saved),
      t1 = _schedStartMs(cfg, c.after, now, saved);
    var from = t0 != null && t0 > now ? t0 - lead : null,
      to = t1 != null && t1 > now ? t1 - lead : null;
    return from === to ? null : {
      id: c.id,
      name: c.name,
      from,
      to
    };
  }).filter(Boolean);
  return {
    ...base,
    upToDate: false,
    savedChanges,
    clashes,
    reminders,
    dropSaved: savedChanges.filter(c => !c.after).map(c => c.id)
  };
}
function applyScheduleReview(review, saved) {
  var ds = review && _DATA_SETS[review.fid];
  if (!ds) return saved || [];
  var all = _schedOverlays();
  if (review.stored.changes.length) {
    all[review.fid] = {
      base: _schedFingerprint(_scheduleActs(ds.bundledArtists || ds.artists)),
      feedHash: review.feedHash,
      source: review.source,
      appliedAt: Date.now(),
      diff: review.stored
    };
  } else delete all[review.fid];
  _schedOverlaysWrite(all);
  var drop = new Set(review.dropSaved || []);
  return (saved || []).filter(id => !drop.has(id));
}
var _SCHED_WATCH_KEY = "plursky_schedule_watch_v1";
var SCHED_WATCH_EVERY_MS = 30 * 60000;
var SCHED_WATCH_LEAD_MS = 30 * 86400000;
function scheduleWatchState() {
  try {
    var o = JSON.parse(localStorage.getItem(_SCHED_WATCH_KEY) || "{}");
    return o && typeof o === "object" ? o : {};
  } catch {
    return {};
  }
}
function scheduleWatchWrite(fid, rec) {
  var all = scheduleWatchState();
  all[fid] = rec;
  try {
    localStorage.setItem(_SCHED_WATCH_KEY, JSON.stringify(all));
  } catch {}
}
function scheduleWatchDue(cfg, rec, now, force) {
  if (!cfg || cfg.startMs == null || cfg.endMs == null) return false;
  if (now < cfg.startMs - SCHED_WATCH_LEAD_MS || now > cfg.endMs) return false;
  if (!rec || !rec.attemptAt) return true;
  if (force && rec.failedAt && rec.failedAt >= rec.attemptAt) return true;
  return now - rec.attemptAt >= SCHED_WATCH_EVERY_MS;
}
function scheduleWatchDecide(review, rec, now) {
  var prev = rec || {};
  if (!review || review.error) return {
    alert: null,
    rec: {
      ...prev,
      attemptAt: now,
      failedAt: now
    }
  };
  var next = {
    ...prev,
    attemptAt: now,
    checkedAt: now,
    failedAt: null
  };
  if (review.upToDate) return {
    alert: null,
    rec: next
  };
  var saved = review.savedChanges.length,
    clashes = review.clashes.length;
  var key = review.fid + ":" + review.feedHash;
  if (!(saved + clashes) || prev.alertedKey === key) return {
    alert: null,
    rec: next
  };
  return {
    alert: {
      key,
      saved,
      clashes,
      cancelled: (review.dropSaved || []).length
    },
    rec: {
      ...next,
      alertedKey: key
    }
  };
}
function scheduleWatchText(alert, cfg) {
  var name = cfg && (cfg.shortName || cfg.brand) || "The festival";
  var parts = [];
  if (alert.saved) parts.push(`${alert.saved} of your saved set${alert.saved === 1 ? "" : "s"} changed`);
  if (alert.clashes) parts.push(`${alert.clashes} new clash${alert.clashes === 1 ? "" : "es"}`);
  return {
    title: `${name} schedule update`,
    body: parts.join(" · ") + ". Review before anything changes."
  };
}
var SCHED_WATCH_TAP_PARAM = "schedule-review";
var _SCHED_WATCH_PENDING_KEY = "plursky_schedule_review_pending";
function scheduleWatchTapUrl(fid) {
  return "/?" + SCHED_WATCH_TAP_PARAM + "=" + encodeURIComponent(fid);
}
function scheduleWatchTapTarget(from) {
  var fid = null;
  try {
    if (typeof from === "string") fid = new URL(from, "https://plursky.com").searchParams.get(SCHED_WATCH_TAP_PARAM);else fid = from && from.notification && from.notification.extra && from.notification.extra.scheduleReview;
  } catch {
    fid = null;
  }
  return typeof fid === "string" && _DATA_SETS[fid] ? fid : null;
}
function scheduleWatchTapRoute(target, activeFid) {
  if (!target) return null;
  return target === activeFid ? "open" : "switch";
}
function _daysFor(cfg) {
  var months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var shift = _weekendShiftMs(cfg);
  return Object.entries(cfg.dayDates || {}).map(([n, d]) => {
    var at = shift ? new Date(d.midnightUtc + shift) : null;
    var mm = at ? at.getUTCMonth() : d.m;
    var dd = at ? at.getUTCDate() : d.d;
    return {
      n: +n,
      label: d.short,
      date: `${months[mm]} ${dd}`
    };
  });
}
var DAYS = _daysFor(FESTIVAL_CONFIG);
var _nowCache = null;
var _nowCacheAt = 0;
function _computeNow() {
  var utcNow = Date.now();
  if (_nowCache && utcNow >= _nowCacheAt && utcNow - _nowCacheAt < 30000) return _nowCache;
  var localMs = utcNow + FESTIVAL_CONFIG.utcOffsetHours * 3600000;
  var hh = Math.floor(localMs / 3600000) % 24;
  var mm = Math.floor(localMs / 60000) % 60;
  var timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
  function absMs(day, hhmm) {
    var base = dayDateFor(day, utcNow);
    if (!base) return Infinity;
    var ms = _wallMs(base, hhmm, FESTIVAL_CONFIG.tz);
    return ms == null ? NaN : ms;
  }
  var liveNow = activeLineup().filter(a => {
    var s = absMs(a.day, a.start),
      e = absMs(a.day, a.end);
    return utcNow >= s && utcNow < e;
  });
  var currentArtist = liveNow.find(a => a.stage === FESTIVAL_CONFIG.mainStageId) || [...liveNow].sort((a, b) => (b.tier || 0) - (a.tier || 0))[0] || null;
  var nextArtist = activeLineup().filter(a => absMs(a.day, a.start) > utcNow).sort((a, b) => absMs(a.day, a.start) - absMs(b.day, b.start))[0] || null;
  var day = currentArtist?.day || nextArtist?.day || 1;
  var elapsedMin = currentArtist ? Math.max(0, Math.floor((utcNow - absMs(currentArtist.day, currentArtist.start)) / 60000)) : 0;
  var cfgNow = typeof window !== "undefined" && window.FESTIVAL_CONFIG || FESTIVAL_CONFIG;
  var nightNum = Object.keys(cfgNow.dayDates || {}).map(Number).find(n => _nightWindowFlags(n, utcNow).isLive);
  _nowCache = {
    day,
    night: nightNum == null ? null : nightNum,
    time: timeStr,
    currentArtistId: currentArtist?.id || null,
    nextArtistId: nextArtist?.id || null,
    elapsedMin,
    liveIds: liveNow.map(a => a.id)
  };
  _nowCacheAt = utcNow;
  return _nowCache;
}
var NOW = new Proxy({}, {
  get(_, prop) {
    return _computeNow()[prop];
  }
});
function isSetLive(a) {
  return !!a && NOW.liveIds.includes(a.id);
}
function _nightWindowFlags(n, nowMs = Date.now()) {
  var d = dayDateFor(n, nowMs);
  if (!d || typeof d.midnightUtc !== "number") return {
    isPast: false,
    isLive: false
  };
  var open = d.midnightUtc + 8 * 3600000,
    close = open + 86400000;
  return {
    isPast: nowMs >= close,
    isLive: nowMs >= open && nowMs < close
  };
}
function festivalDayNums() {
  return [...(window.DAYS || DAYS)].map(d => d.n).sort((x, y) => x - y);
}
var ALERTS = [];
var ESSENTIALS = [{
  id: "e1",
  icon: "med",
  title: "Medical & Mental Health",
  sub: "3 medic tents · 24/7 roamers",
  tone: "ember"
}, {
  id: "e2",
  icon: "water",
  title: "Water Refill Stations",
  sub: "9 stations · always free",
  tone: "sky"
}, {
  id: "e3",
  icon: "shuttle",
  title: "Shuttles & Rideshare",
  sub: "Last shuttle 5:45 AM · Lot E",
  tone: "dune"
}, {
  id: "e4",
  icon: "lost",
  title: "Lost & Found",
  sub: "Info booth · Daisy Lane",
  tone: "horizon"
}, {
  id: "e5",
  icon: "info",
  title: "Entry Hours & Policies",
  sub: "Gates 4PM–5AM · no re-entry",
  tone: "ink"
}, {
  id: "e6",
  icon: "consent",
  title: "Consent & Reporting",
  sub: "Tap for anonymous report line",
  tone: "ember"
}];
var ACL_STAGES = [{
  id: "amex",
  name: "American Express",
  short: "AMEX",
  color: "#ec4899",
  x: 87.6,
  y: 49.9,
  size: 1.7,
  desc: "East side · headliners",
  vibe: "Main Event",
  vibeNote: "The big stage. Headliners close here every night.",
  peak: "17:00–22:00"
}, {
  id: "snapchat",
  name: "Snapchat Stage",
  short: "SNAPCHAT",
  color: "#facc15",
  x: 51.4,
  y: 52.7,
  size: 1.2,
  desc: "Center · by The Grove",
  vibe: "New for 2026",
  vibeNote: "New sponsor stage in the middle of the park, next to The Grove.",
  peak: "14:00–21:00"
}, {
  id: "titos",
  name: "Tito's Stage",
  short: "TITO'S",
  color: "#f97316",
  x: 67.3,
  y: 36.3,
  size: 1.2,
  desc: "North-east · mid-large stage",
  vibe: "Texas Heat",
  vibeNote: "Austin locals + rising stars. Vodka optional.",
  peak: "13:00–19:00"
}, {
  id: "miller",
  name: "Miller Lite Stage",
  short: "MILLER",
  color: "#38bdf8",
  x: 31.4,
  y: 25.8,
  size: 1.0,
  desc: "North · by Lady Bird Lake",
  vibe: "Chill Vibes",
  vibeNote: "Shade, cold beer, great sound. Closest to the lake.",
  peak: "13:00–19:00"
}, {
  id: "tmobile",
  name: "T-Mobile Stage",
  short: "T-MOBILE",
  color: "#a855f7",
  x: 14.5,
  y: 38.8,
  size: 1.6,
  desc: "West side · co-headliners",
  vibe: "The Other Main",
  vibeNote: "Second headline stage — Skrillex, Lorde and The xx close here.",
  peak: "16:00–22:00"
}, {
  id: "bmi",
  name: "BMI Stage",
  short: "BMI",
  color: "#fbbf24",
  x: 29.2,
  y: 56.7,
  size: 0.9,
  desc: "Center-left · songwriter stage",
  vibe: "Songwriter's Corner",
  vibeNote: "Stripped-down, intimate. Singer-songwriter heaven.",
  peak: "12:00–18:00"
}, {
  id: "beatbox",
  name: "BEATBOX",
  short: "BBX",
  color: "#1e40af",
  x: 27.8,
  y: 72.9,
  size: 0.75,
  desc: "South-west · electronic stage",
  vibe: "Bass Haven",
  vibeNote: "DJs, producers, electronic acts. Near west entrance.",
  peak: "14:00–21:00"
}];
var ACL_GRID_SOURCES_0930 = {
  "W1": {
    "1": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fcc6ad76655bebdac03_ACL26-Schedule-Wk1-Fri-9.30.webp",
    "2": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fd9623ef973aebf98f1_ACL26-Schedule-Wk1-Sat-9.30.webp",
    "3": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp"
  },
  "W2": {
    "1": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fead03949087f72e4c5_ACL26-Schedule-Wk2-Fri-9.30.webp",
    "2": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6ff66f4136d6159bf16d_ACL26-Schedule-Wk2-Sat-9.30.webp",
    "3": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd70001d1b92085a8eedfa_ACL26-Schedule-Wk2-Sun-9.30.webp"
  }
};
var _aclMk = (id, name, genre, stage, day, start, end, wk) => {
  var h = parseInt(start.split(':')[0]);
  var tier = h >= 19 ? 3 : h >= 16 ? 2 : 1;
  return {
    id,
    name,
    genre,
    country: "—",
    stage,
    day,
    start,
    end,
    tier,
    weekend: wk || "both",
    scheduleSources: (wk ? [wk] : ["W1", "W2"]).map(w => ({
      url: ACL_GRID_SOURCES_0930[w][day],
      observedAt: "2026-09-30",
      edition: "2026",
      weekend: w
    })),
    endSource: ["tmobile", "amex"].includes(stage) && parseInt(start) >= 20 ? "existing-22:00-closing-policy; grid-prints-start-only" : "printed-grid",
    img: `linear-gradient(135deg, ${ACL_STAGES.find(s => s.id === stage)?.color || "#e85d2e"}, #1a0a28)`,
    bio: `Playing ACL 2026.${wk ? ` Weekend ${wk} only.` : ""}`
  };
};
var ACL_ARTISTS = [_aclMk("af01", "Asleep At The Wheel", "—", "tmobile", 1, "13:00", "13:45", "W1"), _aclMk("af02", "Happy Landing", "—", "tmobile", 1, "13:00", "13:45", "W2"), _aclMk("af03", "New Constellations", "—", "tmobile", 1, "14:30", "15:15", "W1"), _aclMk("af04", "Bella Kay", "—", "tmobile", 1, "14:30", "15:15", "W2"), _aclMk("af05", "Jesse Welles", "—", "tmobile", 1, "16:15", "17:15"), _aclMk("af06", "Turnstile", "—", "tmobile", 1, "18:15", "19:15"), _aclMk("af07", "Skrillex", "Electronic", "tmobile", 1, "20:15", "22:00", "W1"), _aclMk("af08", "Kings of Leon", "Rock", "tmobile", 1, "20:15", "22:00", "W2"), _aclMk("af09", "Faouzia", "—", "miller", 1, "13:45", "14:30", "W1"), _aclMk("af10", "Radio Free Alice", "—", "miller", 1, "13:45", "14:30", "W2"), _aclMk("af11", "Paris Paloma", "—", "miller", 1, "15:15", "16:15", "W1"), _aclMk("af12", "Sienna Spiro", "—", "miller", 1, "15:30", "16:15", "W2"), _aclMk("af13", "Brandon Flowers", "—", "miller", 1, "17:15", "18:15", "W1"), _aclMk("af14", "Paris Paloma", "—", "miller", 1, "17:15", "18:15", "W2"), _aclMk("af15", "Leon Thomas", "—", "miller", 1, "19:15", "20:15"), _aclMk("af16", "Elle Coves", "—", "bmi", 1, "13:45", "14:30", "W1"), _aclMk("af17", "Leon Knight", "—", "bmi", 1, "13:45", "14:30", "W2"), _aclMk("af18", "Izzy Escobar", "—", "bmi", 1, "15:30", "16:15", "W1"), _aclMk("af19", "Girlfriend", "—", "bmi", 1, "15:30", "16:15", "W2"), _aclMk("af20", "Grocery Bag", "—", "bmi", 1, "17:15", "18:15", "W1"), _aclMk("af21", "Joe Jordan", "—", "bmi", 1, "17:15", "18:15", "W2"), _aclMk("af22", "Night Traveler", "—", "beatbox", 1, "14:00", "14:45", "W1"), _aclMk("af23", "S.G. Goodman", "—", "beatbox", 1, "14:00", "14:45", "W2"), _aclMk("af24", "Marlon Funaki", "—", "beatbox", 1, "15:30", "16:30", "W1"), _aclMk("af25", "World Famous Pets", "—", "beatbox", 1, "15:30", "16:30", "W2"), _aclMk("af26", "Rusowsky", "—", "beatbox", 1, "17:30", "18:30"), _aclMk("af27", "Molly Santana", "—", "beatbox", 1, "19:30", "20:30", "W1"), _aclMk("af28", "Live", "Rock", "beatbox", 1, "19:30", "20:30", "W2"), _aclMk("af29", "The 4411", "—", "titos", 1, "12:45", "13:30", "W1"), _aclMk("af30", "Almost Heaven", "—", "titos", 1, "12:45", "13:30", "W2"), _aclMk("af31", "Solomon Hicks", "—", "titos", 1, "14:00", "14:45", "W1"), _aclMk("af32", "Cassandra Coleman", "—", "titos", 1, "14:00", "14:45", "W2"), _aclMk("af33", "Bo Staloch", "—", "titos", 1, "15:15", "16:00"), _aclMk("af34", "Rebecca Black", "—", "titos", 1, "16:30", "17:30", "W1"), _aclMk("af35", "Natasha Bedingfield", "—", "titos", 1, "16:30", "17:30", "W2"), _aclMk("af36", "Steve Aoki", "Electronic", "titos", 1, "18:30", "19:30"), _aclMk("af37", "Silent Disco", "—", "titos", 1, "20:00", "22:00"), _aclMk("af38", "Elijah Delgado", "—", "snapchat", 1, "14:00", "14:45", "W1"), _aclMk("af39", "Dallas Wax", "—", "snapchat", 1, "14:00", "14:45", "W2"), _aclMk("af40", "LP", "—", "snapchat", 1, "15:30", "16:30"), _aclMk("af41", "BUNT.", "Electronic", "snapchat", 1, "17:30", "18:30"), _aclMk("af42", "The Chainsmokers", "Electronic", "snapchat", 1, "19:30", "20:30"), _aclMk("af43", "Hunx And His Punx", "—", "amex", 1, "13:15", "14:00", "W1"), _aclMk("af44", "Brigitte Calls Me Baby", "—", "amex", 1, "13:15", "14:00", "W2"), _aclMk("af45", "CMAT", "—", "amex", 1, "14:45", "15:30", "W1"), _aclMk("af46", "Faouzia", "—", "amex", 1, "14:45", "15:30", "W2"), _aclMk("af47", "Amyl And The Sniffers", "—", "amex", 1, "16:30", "17:30"), _aclMk("af48", "Labrinth", "—", "amex", 1, "18:30", "19:30"), _aclMk("af49", "Charli XCX", "Pop", "amex", 1, "20:35", "22:00"), _aclMk("as01", "Night Tapes", "—", "tmobile", 2, "13:00", "13:45"), _aclMk("as02", "Balu Brigada", "—", "tmobile", 2, "14:30", "15:15"), _aclMk("as03", "Suki Waterhouse", "—", "tmobile", 2, "16:15", "17:15"), _aclMk("as04", "Bleachers", "—", "tmobile", 2, "18:15", "19:15"), _aclMk("as05", "Lorde", "Pop", "tmobile", 2, "20:15", "22:00"), _aclMk("as06", "Temper City", "—", "miller", 2, "13:45", "14:30"), _aclMk("as07", "Arcy Drive", "—", "miller", 2, "15:15", "16:15", "W1"), _aclMk("as08", "Laszewo", "—", "miller", 2, "15:15", "16:15", "W2"), _aclMk("as09", "Snow Strippers", "Electronic", "beatbox", 2, "19:30", "20:10"), _aclMk("as10", "Levity", "Electronic", "miller", 2, "19:15", "20:15"), _aclMk("as11", "Fightmaster", "—", "bmi", 2, "12:45", "13:15", "W1"), _aclMk("as12", "Macy Todd", "—", "bmi", 2, "12:45", "13:15", "W2"), _aclMk("as13", "Emma Ogier", "—", "bmi", 2, "13:45", "14:30", "W1"), _aclMk("as14", "Damaris Bojor", "—", "bmi", 2, "13:45", "14:30", "W2"), _aclMk("as15", "Coleman Jennings", "—", "bmi", 2, "15:30", "16:15", "W1"), _aclMk("as16", "Common People", "—", "bmi", 2, "15:30", "16:15", "W2"), _aclMk("as17", "Fai Laci", "—", "bmi", 2, "17:15", "18:15", "W1"), _aclMk("as18", "Chloe Qisha", "—", "bmi", 2, "17:15", "18:15", "W2"), _aclMk("as19", "Cure For Paranoia", "—", "beatbox", 2, "15:00", "16:15", "W1"), _aclMk("as20", "LLUVII", "—", "beatbox", 2, "15:30", "16:15", "W2"), _aclMk("as21", "Ryan Beatty", "—", "beatbox", 2, "17:30", "18:30", "W1"), _aclMk("as22", "Arcy Drive", "—", "miller", 2, "17:15", "18:15", "W2"), _aclMk("as23", "Palace", "—", "miller", 2, "17:15", "18:15", "W1"), _aclMk("as24", "Ryan Beatty", "—", "beatbox", 2, "17:30", "18:30", "W2"), _aclMk("as26", "Left Lucid", "—", "titos", 2, "12:45", "13:30", "W1"), _aclMk("as27", "Montclair", "—", "titos", 2, "12:45", "13:30", "W2"), _aclMk("as28", "DJ Cassandra", "—", "titos", 2, "14:00", "14:45"), _aclMk("as30", "Don West", "—", "titos", 2, "15:15", "16:00"), _aclMk("as31", "Rodrigo Y Gabriela", "—", "titos", 2, "16:30", "17:30"), _aclMk("as32", "Yousuke Yukimatsu", "Electronic", "titos", 2, "18:30", "19:30"), _aclMk("as33", "Silent Disco", "—", "titos", 2, "20:00", "22:00"), _aclMk("as34", "Rochelle Jordan", "—", "snapchat", 2, "14:00", "14:45", "W1"), _aclMk("as35", "Gabriel Jacoby", "—", "snapchat", 2, "14:00", "14:45", "W2"), _aclMk("as36", "Skye Newman", "—", "snapchat", 2, "15:30", "16:30"), _aclMk("as37", "It's Murph", "Electronic", "snapchat", 2, "17:30", "18:30"), _aclMk("as38", "Lykke Li", "—", "snapchat", 2, "19:30", "20:30"), _aclMk("as39", "Annie DiRusso", "—", "amex", 2, "13:15", "14:00"), _aclMk("as40", "Finn Wolfhard", "—", "amex", 2, "14:45", "15:30"), _aclMk("as41", "Young Miko", "—", "amex", 2, "16:30", "17:30"), _aclMk("as42", "Lola Young", "—", "amex", 2, "18:30", "19:30"), _aclMk("as43", "Rüfüs Du Sol", "Electronic", "amex", 2, "20:30", "22:00"), _aclMk("au01", "Solya", "—", "tmobile", 3, "13:15", "14:00", "W1"), _aclMk("au02", "Thomas Day", "—", "tmobile", 3, "13:15", "14:00", "W2"), _aclMk("au03", "Stella Lefty", "—", "tmobile", 3, "14:45", "15:30", "W1"), _aclMk("au04", "Charlotte Lawrence", "—", "tmobile", 3, "14:45", "15:30", "W2"), _aclMk("au05", "Audrey Hobert", "—", "tmobile", 3, "16:30", "17:20"), _aclMk("au06", "Geese", "—", "tmobile", 3, "18:20", "19:20"), _aclMk("au07", "The xx", "—", "tmobile", 3, "20:35", "22:00"), _aclMk("au08", "Jess Williamson", "—", "miller", 3, "14:00", "14:45", "W1"), _aclMk("au09", "Joshua Jensen", "—", "miller", 3, "14:00", "14:45", "W2"), _aclMk("au10", "Claire Rosinkranz", "—", "miller", 3, "15:30", "16:30"), _aclMk("au11", "Saint Motel", "—", "miller", 3, "17:20", "18:20"), _aclMk("au12", "Parcels", "—", "miller", 3, "19:20", "20:35"), _aclMk("au-vinny-w1", "Vinny", "—", "bmi", 3, "12:45", "13:15", "W1"), _aclMk("au14", "Marzz", "—", "bmi", 3, "12:45", "13:15", "W2"), _aclMk("au15", "Aaron Rowe", "—", "bmi", 3, "14:00", "14:45", "W1"), _aclMk("au16", "Chelsea Jordan", "—", "bmi", 3, "14:15", "14:45", "W2"), _aclMk("au17", "Fancy Hagood", "—", "bmi", 3, "15:30", "16:15", "W1"), _aclMk("au18", "Vwillz", "—", "bmi", 3, "15:30", "16:15", "W2"), _aclMk("au19", "Lauren Sanderson", "—", "bmi", 3, "17:30", "18:30", "W1"), _aclMk("au-jason-scott-w2", "Jason Scott & The High Heat", "—", "bmi", 3, "18:00", "18:30", "W2"), _aclMk("au21", "Britton", "—", "snapchat", 3, "15:30", "16:30", "W1"), _aclMk("au-flight-by-nothing-w1", "Flight By Nothing", "—", "beatbox", 3, "14:00", "14:45", "W1"), _aclMk("au22", "Kevin Atwater", "—", "beatbox", 3, "14:00", "14:45", "W2"), _aclMk("au23", "Underscores", "—", "beatbox", 3, "15:30", "16:30", "W1"), _aclMk("au24", "Bad Nerves", "—", "beatbox", 3, "15:30", "16:30", "W2"), _aclMk("au25", "Noga Erez", "—", "beatbox", 3, "17:30", "18:30"), _aclMk("au26", "Blood Orange", "—", "beatbox", 3, "19:30", "20:30"), _aclMk("au27", "The Moriah Sisters", "—", "titos", 3, "12:45", "13:30", "W1"), _aclMk("au28", "Huston-Tillotson University Jazz Collective", "—", "titos", 3, "12:45", "13:30", "W2"), _aclMk("au-girlsweetvoiced", "girlsweetvoiced", "—", "titos", 3, "14:00", "14:45"), _aclMk("au30", "Calder Allen", "—", "titos", 3, "15:15", "16:00"), _aclMk("au31", "Rio Kosta", "—", "titos", 3, "16:30", "17:30"), _aclMk("au32", "Fcukers", "—", "titos", 3, "18:30", "19:30"), _aclMk("au33", "Silent Disco", "—", "titos", 3, "20:00", "22:00"), _aclMk("au34", "Sunday (1994)", "—", "snapchat", 3, "14:00", "14:45"), _aclMk("au35", "Grace Ives", "—", "snapchat", 3, "15:30", "16:30", "W2"), _aclMk("au36", "Cannons", "—", "snapchat", 3, "17:30", "18:30", "W1"), _aclMk("au37", "Houndmouth", "—", "snapchat", 3, "17:30", "18:30", "W2"), _aclMk("au38", "The War On Drugs", "—", "snapchat", 3, "19:30", "20:30"), _aclMk("au39", "Villanelle", "—", "amex", 3, "13:15", "14:00", "W1"), _aclMk("au40", "Rum Jungle", "—", "amex", 3, "13:15", "14:00", "W2"), _aclMk("au41", "Dexter And The Moonrocks", "—", "amex", 3, "14:45", "15:30", "W1"), _aclMk("au42", "Ethan Regan", "—", "amex", 3, "14:45", "15:30", "W2"), _aclMk("au43", "Max McNown", "—", "amex", 3, "16:30", "17:30"), _aclMk("au44", "Sofi Tukker", "Electronic", "amex", 3, "18:30", "19:30"), _aclMk("au45", "Twenty One Pilots", "—", "amex", 3, "20:30", "22:00")];
var ACL_REMOVED_FROM_LINEUP = [{
  "id": "as25",
  "name": "Fakemink",
  "lastSeen": "2026-09-04",
  "removedFrom": {
    "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
    "observedAt": "2026-09-30"
  },
  "previousSlot": {
    "id": "as25",
    "name": "Fakemink",
    "genre": "—",
    "stage": "beatbox",
    "day": "2",
    "start": "19:30",
    "end": "20:30",
    "weekend": null
  }
}, {
  "id": "as29",
  "name": "Nat Myers",
  "lastSeen": "2026-09-04",
  "removedFrom": {
    "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6ff66f4136d6159bf16d_ACL26-Schedule-Wk2-Sat-9.30.webp",
    "observedAt": "2026-09-30"
  },
  "previousSlot": {
    "id": "as29",
    "name": "Nat Myers",
    "genre": "—",
    "stage": "titos",
    "day": "2",
    "start": "14:00",
    "end": "14:45",
    "weekend": "W2"
  }
}, {
  "id": "au13",
  "name": "Rubio",
  "lastSeen": "2026-09-04",
  "removedFrom": {
    "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
    "observedAt": "2026-09-30"
  },
  "previousSlot": {
    "id": "au13",
    "name": "Rubio",
    "genre": "—",
    "stage": "bmi",
    "day": "3",
    "start": "12:45",
    "end": "13:15",
    "weekend": "W1"
  }
}, {
  "id": "au20",
  "name": "Sasha Keable",
  "lastSeen": "2026-09-04",
  "removedFrom": {
    "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd70001d1b92085a8eedfa_ACL26-Schedule-Wk2-Sun-9.30.webp",
    "observedAt": "2026-09-30"
  },
  "previousSlot": {
    "id": "au20",
    "name": "Sasha Keable",
    "genre": "—",
    "stage": "bmi",
    "day": "3",
    "start": "18:00",
    "end": "18:30",
    "weekend": "W2"
  }
}, {
  "id": "au29",
  "name": "Paloma Morphy",
  "lastSeen": "2026-09-04",
  "removedFrom": {
    "url": "https://cdn.prod.website-files.com/67456b422d0e4219d58ef713/6abd6fe2a62fc3440b25e577_ACL26-Schedule-Wk1-Sun-9.30.webp",
    "observedAt": "2026-09-30"
  },
  "previousSlot": {
    "id": "au29",
    "name": "Paloma Morphy",
    "genre": "—",
    "stage": "titos",
    "day": "3",
    "start": "14:00",
    "end": "14:45",
    "weekend": null
  }
}];
var ACL_AMENITIES = [{
  id: "aa3",
  type: "food",
  label: "ACL Eats",
  x: 56.8,
  y: 28.3
}, {
  id: "aa4",
  type: "food",
  label: "ACL Eats South",
  x: 43.7,
  y: 73.0
}, {
  id: "ah1",
  type: "water",
  label: "Hydration",
  x: 23.3,
  y: 27.0
}, {
  id: "ah2",
  type: "water",
  label: "Hydration",
  x: 15.1,
  y: 33.0
}, {
  id: "ah3",
  type: "water",
  label: "Hydration",
  x: 53.2,
  y: 25.3
}, {
  id: "ah4",
  type: "water",
  label: "Hydration",
  x: 71.1,
  y: 40.2
}, {
  id: "ah5",
  type: "water",
  label: "Hydration",
  x: 33.4,
  y: 58.5
}, {
  id: "ah6",
  type: "water",
  label: "Hydration",
  x: 59.3,
  y: 43.3
}, {
  id: "ah7",
  type: "water",
  label: "Hydration",
  x: 68.7,
  y: 54.3
}, {
  id: "ah8",
  type: "water",
  label: "Hydration",
  x: 39.8,
  y: 75.7
}, {
  id: "ar1",
  type: "toilet",
  label: "Restrooms",
  x: 16.3,
  y: 33.0
}, {
  id: "ar2",
  type: "toilet",
  label: "Restrooms",
  x: 63.6,
  y: 32.4
}, {
  id: "ar3",
  type: "toilet",
  label: "Restrooms",
  x: 14.7,
  y: 48.6
}, {
  id: "ar4",
  type: "toilet",
  label: "Restrooms",
  x: 82.7,
  y: 42.6
}, {
  id: "ar5",
  type: "toilet",
  label: "Restrooms",
  x: 82.6,
  y: 55.3
}, {
  id: "ar6",
  type: "toilet",
  label: "Restrooms",
  x: 76.7,
  y: 57.8
}, {
  id: "ar7",
  type: "toilet",
  label: "Restrooms",
  x: 49.0,
  y: 73.1
}, {
  id: "am1",
  type: "med",
  label: "Medical",
  x: 20.3,
  y: 37.7
}, {
  id: "am2",
  type: "med",
  label: "Medical",
  x: 26.2,
  y: 69.1
}, {
  id: "am3",
  type: "med",
  label: "Medical",
  x: 48.3,
  y: 50.3
}, {
  id: "am4",
  type: "med",
  label: "Medical",
  x: 91.0,
  y: 46.0
}];
var EDCO_STAGES = [{
  id: "kinetic",
  name: "kineticFIELD",
  short: "KINETIC",
  color: "#f97316",
  x: 70.3,
  y: 63.8,
  size: 1.7,
  desc: "Main stage",
  vibe: "Main Event",
  vibeNote: "Headliners under the electric sky.",
  peak: "18:00–00:00"
}, {
  id: "circuit",
  name: "circuitGROUNDS",
  short: "CIRCUIT",
  color: "#38bdf8",
  x: 15.1,
  y: 25.5,
  size: 1.4,
  desc: "Epic-melody big room",
  vibe: "Big Melodies",
  vibeNote: "Trance, melodic bass, anthem energy.",
  peak: "16:00–00:00"
}, {
  id: "neon",
  name: "neonGARDEN",
  short: "NEON",
  color: "#a855f7",
  x: 87.4,
  y: 37.5,
  size: 1.3,
  desc: "Factory 93 home base",
  vibe: "House & Techno",
  vibeNote: "Factory 93 takeover territory, four-on-the-floor.",
  peak: "15:00–00:00"
}, {
  id: "stereo",
  name: "stereoBLOOM",
  short: "STEREO",
  color: "#f43f5e",
  x: 14.1,
  y: 64.1,
  size: 1.1,
  desc: "Insomniac Records stage",
  vibe: "Label Sounds",
  vibeNote: "Insomniac Records + Dreamstate hosting.",
  peak: "14:00–23:00"
}, {
  id: "bacardi",
  name: "CASA BACARDÍ",
  short: "BACARDÍ",
  color: "#22c55e",
  x: 41.1,
  y: 76.7,
  size: 0.9,
  desc: "Lounge stage",
  vibe: "Lounge Sessions",
  vibeNote: "Day-party energy under the palms.",
  peak: "13:00–20:00"
}];
var EDCO_SCHEDULE = {
  "ecf36": ["kinetic", "13:00", "14:25"],
  "ecf17": ["kinetic", "14:25", "15:25"],
  "ecf13": ["kinetic", "15:25", "16:25"],
  "ecf29": ["kinetic", "16:25", "17:28"],
  "ecf4": ["kinetic", "17:28", "18:43"],
  "ecf21": ["kinetic", "18:47", "19:57"],
  "ecf3": ["kinetic", "20:00", "21:10"],
  "ecf26": ["kinetic", "21:13", "22:28"],
  "ecf12": ["kinetic", "22:31", "23:56"],
  "ecf33": ["circuit", "13:00", "14:15"],
  "ecf6": ["circuit", "14:15", "15:30"],
  "ecf7": ["circuit", "15:30", "16:30"],
  "ecf20": ["circuit", "16:30", "17:30"],
  "ecf2": ["circuit", "17:30", "18:30"],
  "ecf8": ["circuit", "18:30", "19:30"],
  "ecf22": ["circuit", "19:30", "20:30"],
  "ecf34": ["circuit", "20:30", "21:35"],
  "ecf23": ["circuit", "21:35", "22:45"],
  "ecf35": ["circuit", "22:45", "00:00"],
  "ecf25": ["neon", "13:00", "15:00"],
  "ecf15": ["neon", "15:00", "16:30"],
  "ecf5": ["neon", "16:30", "18:00"],
  "ecf44": ["neon", "18:00", "19:30"],
  "ecf28": ["neon", "19:30", "21:00"],
  "ecf9": ["neon", "21:00", "22:30"],
  "ecf18": ["neon", "22:30", "00:00"],
  "ecf32": ["stereo", "13:00", "14:15"],
  "ecf1": ["stereo", "14:15", "15:30"],
  "ecf14": ["stereo", "15:30", "16:30"],
  "ecf19": ["stereo", "16:30", "17:30"],
  "ecf24": ["stereo", "17:30", "18:45"],
  "ecf10": ["stereo", "18:45", "20:00"],
  "ecf16": ["stereo", "20:00", "21:15"],
  "ecf27": ["stereo", "21:15", "22:30"],
  "ecf11": ["stereo", "22:30", "00:00"],
  "ecf37": ["bacardi", "13:00", "14:00"],
  "ecf45": ["bacardi", "14:00", "15:00"],
  "ecf43": ["bacardi", "15:00", "16:30"],
  "ecf42": ["bacardi", "16:30", "17:45"],
  "ecf46": ["bacardi", "17:45", "19:00"],
  "ecf40": ["bacardi", "19:00", "20:15"],
  "ecf39": ["bacardi", "20:15", "21:30"],
  "ecf41": ["bacardi", "21:30", "22:45"],
  "ecf38": ["bacardi", "22:45", "00:00"],
  "ecs28": ["kinetic", "13:00", "13:33"],
  "ecs26": ["kinetic", "13:33", "14:33"],
  "ecs36": ["kinetic", "14:33", "15:33"],
  "ecs1": ["kinetic", "15:33", "16:33"],
  "ecs2": ["kinetic", "16:33", "17:38"],
  "ecs3": ["kinetic", "17:38", "18:53"],
  "ecs29": ["kinetic", "18:57", "20:02"],
  "ecs34": ["kinetic", "20:05", "21:10"],
  "ecs13": ["kinetic", "21:13", "22:28"],
  "ecs20": ["kinetic", "22:31", "00:00"],
  "ecs16": ["circuit", "13:00", "14:30"],
  "ecs23": ["circuit", "14:30", "15:30"],
  "ecs35": ["circuit", "15:30", "16:30"],
  "ecs7": ["circuit", "16:30", "17:30"],
  "ecs19": ["circuit", "17:30", "18:30"],
  "ecs22": ["circuit", "18:30", "19:30"],
  "ecs5": ["circuit", "19:30", "20:30"],
  "ecs30": ["circuit", "20:30", "21:30"],
  "ecs33": ["circuit", "21:35", "22:45"],
  "ecs4": ["circuit", "22:45", "00:00"],
  "ecs24": ["neon", "13:00", "14:30"],
  "ecs21": ["neon", "14:30", "16:00"],
  "ecs27": ["neon", "16:00", "17:30"],
  "ecs42": ["neon", "17:30", "19:00"],
  "ecs32": ["neon", "19:00", "20:30"],
  "ecs10": ["neon", "20:30", "22:00"],
  "ecs15": ["neon", "22:00", "00:00"],
  "ecs6": ["stereo", "13:00", "14:30"],
  "ecs17": ["stereo", "14:30", "15:30"],
  "ecs18": ["stereo", "15:30", "16:30"],
  "ecs14": ["stereo", "16:30", "17:30"],
  "ecs11": ["stereo", "17:30", "18:45"],
  "ecs12": ["stereo", "18:45", "20:00"],
  "ecs31": ["stereo", "20:00", "21:15"],
  "ecs8": ["stereo", "21:15", "22:30"],
  "ecs9": ["stereo", "22:30", "00:00"],
  "ecs39": ["bacardi", "13:00", "14:00"],
  "ecs41": ["bacardi", "14:00", "15:00"],
  "ecs43": ["bacardi", "15:00", "16:30"],
  "ecs37": ["bacardi", "16:30", "18:00"],
  "ecs45": ["bacardi", "18:00", "19:30"],
  "ecs38": ["bacardi", "19:30", "21:00"],
  "ecs40": ["bacardi", "21:00", "22:30"],
  "ecs44": ["bacardi", "22:30", "00:00"],
  "ecu12": ["kinetic", "13:00", "14:35"],
  "ecu4": ["kinetic", "14:35", "15:35"],
  "ecu17": ["kinetic", "15:35", "16:35"],
  "ecu16": ["kinetic", "16:35", "17:35"],
  "ecu33": ["kinetic", "17:35", "18:50"],
  "ecu15": ["kinetic", "18:54", "19:59"],
  "ecu3": ["kinetic", "20:02", "21:12"],
  "ecu13": ["kinetic", "21:15", "22:25"],
  "ecu25": ["kinetic", "22:28", "23:56"],
  "ecu42": ["circuit", "13:00", "13:10"],
  "ecu39": ["circuit", "13:10", "14:25"],
  "ecu1": ["circuit", "14:25", "15:25"],
  "ecu18": ["circuit", "15:25", "16:25"],
  "ecu30": ["circuit", "16:35", "17:25"],
  "ecu27": ["circuit", "17:25", "18:40"],
  "ecu26": ["circuit", "18:40", "19:45"],
  "ecu23": ["circuit", "19:45", "20:45"],
  "ecu10": ["circuit", "20:45", "21:50"],
  "ecu5": ["circuit", "21:50", "22:55"],
  "ecu14": ["circuit", "22:55", "00:00"],
  "ecu36": ["neon", "13:00", "15:00"],
  "ecu31": ["neon", "15:00", "16:30"],
  "ecu2": ["neon", "16:30", "18:00"],
  "ecu24": ["neon", "18:00", "19:30"],
  "ecu7": ["neon", "19:30", "21:00"],
  "ecu19": ["neon", "21:00", "22:30"],
  "ecu20": ["neon", "22:30", "00:00"],
  "ecu22": ["stereo", "13:00", "14:10"],
  "ecu9": ["stereo", "14:10", "15:10"],
  "ecu8": ["stereo", "15:10", "16:10"],
  "ecu28": ["stereo", "16:10", "17:10"],
  "ecu32": ["stereo", "17:10", "18:10"],
  "ecu21": ["stereo", "18:15", "19:20"],
  "ecu34": ["stereo", "19:20", "20:30"],
  "ecu29": ["stereo", "20:30", "21:40"],
  "ecu6": ["stereo", "21:40", "22:50"],
  "ecu35": ["stereo", "22:50", "00:00"],
  "ecu41": ["bacardi", "13:00", "14:00"],
  "ecu45": ["bacardi", "14:00", "15:00"],
  "ecu40": ["bacardi", "15:00", "16:00"],
  "ecu37": ["bacardi", "16:30", "18:00"],
  "ecu43": ["bacardi", "18:00", "19:30"],
  "ecu38": ["bacardi", "19:30", "21:00"],
  "ecu44": ["bacardi", "21:00", "22:30"],
  "ecu46": ["bacardi", "22:30", "00:00"]
};
var _edcoMk = (id, name, genre, day) => {
  var s = EDCO_SCHEDULE[id];
  return {
    id,
    name,
    genre,
    country: "—",
    stage: s ? s[0] : null,
    day,
    start: s ? s[1] : "",
    end: s ? s[2] : "",
    tier: 1,
    img: `linear-gradient(135deg, #22c55e, #04170c)`,
    bio: s ? "Playing EDC Orlando 2026." : "Playing EDC Orlando 2026. Day is official (orlando.edc.com day filters); set time and stage are not on the official schedule."
  };
};
var EDCO_ARTISTS = [_edcoMk("ecf1", "AAT", "Electronic", 1), _edcoMk("ecf2", "Adventure Club (Sunset Set)", "Electronic", 1), _edcoMk("ecf3", "Afrojack", "Electronic", 1), _edcoMk("ecf4", "Alesso (Sunset Set)", "Electronic", 1), _edcoMk("ecf5", "Azzecca", "House", 1), _edcoMk("ecf6", "Benda B2B Vastive", "Electronic", 1), _edcoMk("ecf7", "Big Florida", "Bass", 1), _edcoMk("ecf8", "Bou B2B Kanine", "Electronic", 1), _edcoMk("ecf9", "Brunello", "House", 1), _edcoMk("ecf10", "Bullet Tooth B2B Sidney Charles", "Techno", 1), _edcoMk("ecf11", "Chris Lorenzo", "House", 1), _edcoMk("ecf12", "David Guetta", "Electronic", 1), _edcoMk("ecf13", "HAYLA", "Electronic", 1), _edcoMk("ecf14", "IDEMI", "Electronic", 1), _edcoMk("ecf15", "Inbal", "Electronic", 1), _edcoMk("ecf16", "Interplanetary Criminal", "Electronic", 1), _edcoMk("ecf17", "JOA", "Electronic", 1), _edcoMk("ecf18", "Josh Baker", "House", 1), _edcoMk("ecf19", "Joshwa", "House", 1), _edcoMk("ecf20", "Kompany", "Bass", 1), _edcoMk("ecf21", "KREAM", "Electronic", 1), _edcoMk("ecf22", "Level Up", "Bass", 1), _edcoMk("ecf23", "Levity", "Bass", 1), _edcoMk("ecf24", "MALUGI (Sunset Set)", "Electronic", 1), _edcoMk("ecf25", "Matthias", "Electronic", 1), _edcoMk("ecf26", "Mau P", "Electronic", 1), _edcoMk("ecf27", "MPH", "Electronic", 1), _edcoMk("ecf28", "Omar+", "House", 1), _edcoMk("ecf29", "Pegassi", "Electronic", 1), _edcoMk("ecf32", "RAJE", "Electronic", 1), _edcoMk("ecf33", "Sloth", "Electronic", 1), _edcoMk("ecf34", "Whethan", "Electronic", 1), _edcoMk("ecf35", "Wooli", "Bass", 1), _edcoMk("ecf36", "Zack Martino", "Electronic", 1), _edcoMk("ecs1", "Aaron Hibell", "Electronic", 2), _edcoMk("ecs2", "ACRAZE B2B CID", "Electronic", 2), _edcoMk("ecs3", "Alan Walker (Sunset Set)", "Electronic", 2), _edcoMk("ecs4", "Alison Wonderland", "Bass", 2), _edcoMk("ecs5", "ALLEYCVT", "Bass", 2), _edcoMk("ecs6", "Alves", "Electronic", 2), _edcoMk("ecs7", "AVELLO", "Electronic", 2), _edcoMk("ecs8", "AYYBO", "Electronic", 2), _edcoMk("ecs9", "ChaseWest", "Electronic", 2), _edcoMk("ecs10", "Dennis Cruz", "House", 2), _edcoMk("ecs11", "Devault (Sunset Set)", "Electronic", 2), _edcoMk("ecs12", "Discip", "Electronic", 2), _edcoMk("ecs13", "Disco Lines", "Electronic", 2), _edcoMk("ecs14", "Fallon", "Electronic", 2), _edcoMk("ecs15", "Franky Rizardo", "House", 2), _edcoMk("ecs16", "Fury with MC Dino", "Electronic", 2), _edcoMk("ecs17", "Gabss", "Electronic", 2), _edcoMk("ecs18", "Greg 99", "Electronic", 2), _edcoMk("ecs19", "Jkyl & Hyde", "Bass", 2), _edcoMk("ecs20", "Kaskade", "Electronic", 2), _edcoMk("ecs21", "KinAhau", "House", 2), _edcoMk("ecs22", "LAYZ", "Bass", 2), _edcoMk("ecs23", "MADVKTM", "Electronic", 2), _edcoMk("ecs24", "Mai Iachetti", "Electronic", 2), _edcoMk("ecs26", "Me n ü", "Electronic", 2), _edcoMk("ecs27", "Miguelle & Tons", "Electronic", 2), _edcoMk("ecs28", "Monoky", "Electronic", 2), _edcoMk("ecs29", "Nico Moreno", "Techno", 2), _edcoMk("ecs30", "Ray Volpe", "Bass", 2), _edcoMk("ecs31", "Roddy Lima", "Electronic", 2), _edcoMk("ecs32", "Rossi.", "House", 2), _edcoMk("ecs33", "Skull Machine (Black Tiger Sex Machine x Kai Wachi)", "Electronic", 2), _edcoMk("ecs34", "Steve Aoki", "Electronic", 2), _edcoMk("ecs35", "Subsonic", "Electronic", 2), _edcoMk("ecs36", "Twinsick", "Electronic", 2), _edcoMk("ecu1", "A Little Sound", "Electronic", 3), _edcoMk("ecu2", "Adrián Mills", "Techno", 3), _edcoMk("ecu3", "Alok", "Electronic", 3), _edcoMk("ecu4", "AR/CO", "Electronic", 3), _edcoMk("ecu5", "ATLiens", "Bass", 3), _edcoMk("ecu6", "Boogie T", "Bass", 3), _edcoMk("ecu7", "Boys Noize B2B Brutalismus 3000", "Techno", 3), _edcoMk("ecu8", "Chef Boyarbeatz", "Electronic", 3), _edcoMk("ecu9", "CØNTRA", "Electronic", 3), _edcoMk("ecu10", "Deorro B2B DJ Diesel", "Electronic", 3), _edcoMk("ecu12", "ESSE", "Electronic", 3), _edcoMk("ecu13", "Hardwell", "Electronic", 3), _edcoMk("ecu14", "Holy Priest", "Electronic", 3), _edcoMk("ecu15", "I Hate Models", "Techno", 3), _edcoMk("ecu16", "Ian Asher", "Electronic", 3), _edcoMk("ecu17", "Jessica Audiffred", "Bass", 3), _edcoMk("ecu18", "Kaivon", "Bass", 3), _edcoMk("ecu19", "KI/KI", "Techno", 3), _edcoMk("ecu20", "Klangkuenstler", "Techno", 3), _edcoMk("ecu21", "Know Good", "Electronic", 3), _edcoMk("ecu22", "M81!", "Electronic", 3), _edcoMk("ecu23", "Maddix", "Electronic", 3), _edcoMk("ecu24", "Marlon Hoffstadt (Sunset Set)", "Techno", 3), _edcoMk("ecu25", "Martin Garrix", "Electronic", 3), _edcoMk("ecu26", "Meduza", "Electronic", 3), _edcoMk("ecu27", "Of The Trees (Sunset Set)", "Bass", 3), _edcoMk("ecu28", "phrva", "Electronic", 3), _edcoMk("ecu29", "Ravenscoon", "Electronic", 3), _edcoMk("ecu30", "San Holo (Wholesome Riddim Set)", "Electronic", 3), _edcoMk("ecu31", "SHDW", "Techno", 3), _edcoMk("ecu32", "Sippy", "Bass", 3), _edcoMk("ecu33", "SLANDER (Sunset Set)", "Bass", 3), _edcoMk("ecu34", "Taiki Nulight", "Electronic", 3), _edcoMk("ecu35", "TroyBoi", "Electronic", 3), _edcoMk("ecu36", "Ultrathem", "Electronic", 3), _edcoMk("ecf37", "2AR", "Electronic", 1), _edcoMk("ecf38", "Chantel Jeffries", "Electronic", 1), _edcoMk("ecf39", "Crespo", "Electronic", 1), _edcoMk("ecf40", "Eve Lauren", "Electronic", 1), _edcoMk("ecf41", "Kashovski", "Electronic", 1), _edcoMk("ecf42", "Me n ü", "Electronic", 1), _edcoMk("ecf43", "Night Tales", "Electronic", 1), _edcoMk("ecf44", "Obskûr (Sunset Set)", "Electronic", 1), _edcoMk("ecf45", "Seeing Double", "Electronic", 1), _edcoMk("ecf46", "AAT", "Electronic", 1), _edcoMk("ecs37", "Allnightkev", "Electronic", 2), _edcoMk("ecs38", "CC Love", "Electronic", 2), _edcoMk("ecs39", "JFUSE", "Electronic", 2), _edcoMk("ecs40", "Juos", "Electronic", 2), _edcoMk("ecs41", "Landis", "Electronic", 2), _edcoMk("ecs42", "Luke Dean B2B George Smeddles (Sunset Set)", "Electronic", 2), _edcoMk("ecs43", "RAJE", "Electronic", 2), _edcoMk("ecs44", "Rommii", "Electronic", 2), _edcoMk("ecs45", "Gabss", "Electronic", 2), _edcoMk("ecu37", "Alves", "Electronic", 3), _edcoMk("ecu38", "Andrea Quintero", "Electronic", 3), _edcoMk("ecu39", "Bella Grazia", "Electronic", 3), _edcoMk("ecu40", "BROSA", "Electronic", 3), _edcoMk("ecu41", "Bryan Softwell B2B Chini", "Electronic", 3), _edcoMk("ecu42", "DJ3piece", "Electronic", 3), _edcoMk("ecu43", "Joe Vanditti", "Electronic", 3), _edcoMk("ecu44", "Kofla", "Electronic", 3), _edcoMk("ecu45", "Marian (BR)", "Electronic", 3), _edcoMk("ecu46", "William Kiss", "Electronic", 3)];
var EDCO_AMENITIES = [{
  id: "eom1",
  type: "med",
  label: "First Aid",
  x: 10.6,
  y: 49.0,
  src: "official-2026-map"
}, {
  id: "eom2",
  type: "med",
  label: "First Aid",
  x: 29.1,
  y: 47.5,
  src: "official-2026-map"
}, {
  id: "eom3",
  type: "med",
  label: "First Aid",
  x: 44.2,
  y: 47.0,
  src: "official-2026-map"
}, {
  id: "eom4",
  type: "med",
  label: "First Aid",
  x: 75.9,
  y: 33.5,
  src: "official-2026-map"
}, {
  id: "eoi1",
  type: "info",
  label: "Info",
  x: 38.6,
  y: 46.9,
  src: "official-2026-map"
}, {
  id: "eow1",
  type: "water",
  label: "Water Station · 40 taps",
  x: 9.9,
  y: 56.8,
  src: "official-2026-map"
}, {
  id: "eow2",
  type: "water",
  label: "Water Station · 64 taps",
  x: 50.0,
  y: 76.8,
  src: "official-2026-map"
}, {
  id: "eot1",
  type: "toilet",
  label: "Restrooms",
  x: 30.1,
  y: 38.6,
  src: "official-2026-map"
}, {
  id: "eot2",
  type: "toilet",
  label: "GA+ Restrooms",
  x: 32.5,
  y: 38.6,
  src: "official-2026-map"
}, {
  id: "eot3",
  type: "toilet",
  label: "Restrooms",
  x: 43.6,
  y: 37.3,
  src: "official-2026-map"
}, {
  id: "eot4",
  type: "toilet",
  label: "GA+ Restrooms",
  x: 45.8,
  y: 37.3,
  src: "official-2026-map"
}, {
  id: "eot5",
  type: "toilet",
  label: "Restrooms",
  x: 55.0,
  y: 17.5,
  src: "official-2026-map"
}, {
  id: "eot6",
  type: "toilet",
  label: "GA+ Restrooms",
  x: 81.9,
  y: 49.1,
  src: "official-2026-map"
}, {
  id: "eot7",
  type: "toilet",
  label: "Restrooms",
  x: 81.9,
  y: 52.3,
  src: "official-2026-map"
}, {
  id: "eof1",
  type: "food",
  label: "Food",
  x: 8.1,
  y: 43.6,
  src: "official-2026-map"
}, {
  id: "eof2",
  type: "food",
  label: "Food",
  x: 42.7,
  y: 56.1,
  src: "official-2026-map"
}, {
  id: "eof3",
  type: "food",
  label: "Food",
  x: 72.7,
  y: 36.5,
  src: "official-2026-map"
}, {
  id: "eof4",
  type: "food",
  label: "Food",
  x: 52.2,
  y: 55.8,
  src: "official-2026-map"
}, {
  id: "eof5",
  type: "food",
  label: "Food",
  x: 57.4,
  y: 58.5,
  src: "official-2026-map"
}, {
  id: "eof6",
  type: "food",
  label: "Food",
  x: 52.5,
  y: 63.1,
  src: "official-2026-map"
}];
var LL_STAGES = [{
  id: "prehistoric",
  name: "Prehistoric Paradox",
  short: "PREHISTORIC",
  color: "#f97316",
  size: 2.2,
  desc: "Legend Valley main stage",
  vibe: "Main Energy",
  vibeNote: "The big one. Pyro, lasers, the whole valley answers.",
  peak: "17:00–00:00"
}, {
  id: "wompy-woods",
  name: "Wompy Woods",
  short: "WOMPY",
  color: "#84cc16",
  size: 1.6,
  desc: "Forest-draped second stage",
  vibe: "In The Trees",
  vibeNote: "Wobbles in the woods; fan-favorite for a reason.",
  peak: "14:00–23:00"
}, {
  id: "crater",
  name: "The Crater",
  short: "CRATER",
  color: "#a855f7",
  size: 1.5,
  desc: "360-degree immersive stage",
  vibe: "Surround Sound",
  vibeNote: "Bass in the round - the pre-party home.",
  peak: "14:00–23:00"
}, {
  id: "subsidia",
  name: "Subsidia Stage",
  short: "SUBSIDIA",
  color: "#22d3ee",
  size: 1.3,
  desc: "Excision-label showcase stage",
  vibe: "Label Night",
  vibeNote: "Subsidia Records takeover energy.",
  peak: "14:00–22:00"
}, {
  id: "forest-stage",
  name: "Forest Stage",
  short: "FOREST",
  color: "#34d399",
  size: 1.1,
  desc: "Deep-in-the-trees stage",
  vibe: "Hidden Forest",
  vibeNote: "Small canopy, big wubs.",
  peak: "14:00–22:00"
}, {
  id: "raptor-alley",
  name: "Raptor Alley",
  short: "RAPTOR",
  color: "#ef4444",
  size: 0.9,
  desc: "Late-night after-hours lane",
  vibe: "After Hours",
  vibeNote: "The valley does not sleep.",
  peak: "23:00–04:00"
}, {
  id: "grove",
  name: "The Grove",
  short: "GROVE",
  color: "#eab308",
  size: 0.8,
  desc: "Campground stage",
  vibe: "Campground",
  vibeNote: "Morning-to-late sets where the camps live.",
  peak: "10:00–22:00"
}];
var LL_SCHEDULE = {
  "llw19": ["crater", "13:00", "14:00"],
  "llw13": ["crater", "14:00", "15:00"],
  "llw4": ["crater", "15:00", "16:00"],
  "llw11": ["crater", "16:00", "17:00"],
  "llw15": ["crater", "17:00", "18:00"],
  "llw6": ["crater", "18:00", "19:00"],
  "llw2": ["crater", "19:00", "20:00"],
  "llw17": ["crater", "20:00", "21:00"],
  "llw1": ["crater", "21:00", "22:00"],
  "llw20": ["grove", "13:00", "14:00"],
  "llw14": ["grove", "14:00", "15:00"],
  "llw7": ["grove", "15:00", "15:50"],
  "llw10": ["grove", "15:50", "16:40"],
  "llw9": ["grove", "16:40", "17:30"],
  "llw12": ["grove", "17:30", "18:20"],
  "llw16": ["grove", "18:20", "19:10"],
  "llw18": ["grove", "19:10", "20:00"],
  "llw8": ["grove", "20:00", "20:50"],
  "llw5": ["grove", "20:50", "21:40"],
  "llw3": ["grove", "21:40", "22:30"],
  "llh13": ["crater", "13:00", "14:00"],
  "llh2": ["crater", "14:00", "15:00"],
  "llh14": ["crater", "15:00", "16:00"],
  "llh5": ["crater", "16:00", "17:00"],
  "llh10": ["crater", "17:00", "18:00"],
  "llh4": ["crater", "18:00", "19:00"],
  "llh7": ["grove", "13:00", "14:00"],
  "llh12": ["grove", "14:00", "15:00"],
  "llh9": ["grove", "15:00", "16:00"],
  "llh8": ["grove", "16:00", "17:00"],
  "llh11": ["grove", "17:00", "18:00"],
  "llh3": ["grove", "18:00", "19:00"],
  "llf52": ["prehistoric", "14:00", "15:00"],
  "llf43": ["prehistoric", "15:00", "16:00"],
  "llf24": ["prehistoric", "16:00", "17:00"],
  "llf39": ["prehistoric", "17:00", "18:00"],
  "llf20": ["prehistoric", "18:00", "19:00"],
  "llf19": ["prehistoric", "19:00", "20:00"],
  "llf48": ["prehistoric", "20:00", "21:00"],
  "llf28": ["prehistoric", "21:00", "22:00"],
  "llf60": ["prehistoric", "22:10", "00:00"],
  "llf35": ["wompy-woods", "14:30", "15:30"],
  "llf54": ["wompy-woods", "15:30", "16:30"],
  "llf6": ["wompy-woods", "16:30", "17:30"],
  "llf16": ["wompy-woods", "17:30", "18:30"],
  "llf11": ["wompy-woods", "18:30", "19:30"],
  "llf56": ["wompy-woods", "19:30", "20:30"],
  "llf29": ["wompy-woods", "20:30", "21:30"],
  "llf32": ["wompy-woods", "21:30", "22:45"],
  "llf49": ["wompy-woods", "22:45", "00:00"],
  "llf46": ["wompy-woods", "00:15", "01:10"],
  "llf58": ["wompy-woods", "01:10", "02:05"],
  "llf42": ["wompy-woods", "02:05", "03:00"],
  "llf34": ["wompy-woods", "03:00", "04:00"],
  "llf61": ["crater", "14:00", "15:15"],
  "llf10": ["crater", "15:15", "16:25"],
  "llf3": ["crater", "16:25", "17:30"],
  "llf62": ["crater", "17:30", "18:35"],
  "llf5": ["crater", "18:35", "19:40"],
  "llf13": ["crater", "19:40", "20:45"],
  "llf7": ["crater", "20:45", "21:50"],
  "llf12": ["crater", "21:50", "22:55"],
  "llf50": ["crater", "22:55", "00:00"],
  "llf27": ["subsidia", "15:00", "16:00"],
  "llf37": ["subsidia", "16:00", "17:00"],
  "llf1": ["subsidia", "17:00", "18:00"],
  "llf18": ["subsidia", "18:00", "19:00"],
  "llf17": ["subsidia", "19:00", "20:00"],
  "llf25": ["subsidia", "20:00", "21:00"],
  "llf33": ["subsidia", "21:00", "22:00"],
  "llf53": ["subsidia", "22:00", "23:00"],
  "llf22": ["subsidia", "23:00", "00:00"],
  "llf59": ["subsidia", "00:00", "01:00"],
  "llf26": ["subsidia", "01:00", "02:00"],
  "llf9": ["subsidia", "02:00", "03:00"],
  "llf31": ["subsidia", "03:00", "04:00"],
  "llf15": ["forest-stage", "16:00", "17:00"],
  "llf2": ["forest-stage", "17:00", "18:00"],
  "llf38": ["forest-stage", "18:00", "19:00"],
  "llf8": ["forest-stage", "19:00", "20:00"],
  "llf21": ["forest-stage", "20:00", "21:00"],
  "llf23": ["forest-stage", "21:00", "22:00"],
  "llf57": ["forest-stage", "22:00", "23:00"],
  "llf44": ["forest-stage", "23:00", "00:00"],
  "llf41": ["forest-stage", "00:00", "01:00"],
  "llf30": ["forest-stage", "01:00", "02:00"],
  "llf55": ["forest-stage", "02:00", "03:00"],
  "llf51": ["forest-stage", "03:00", "04:00"],
  "llf63": ["raptor-alley", "00:00", "01:00"],
  "llf45": ["raptor-alley", "01:00", "02:00"],
  "llf47": ["raptor-alley", "02:00", "03:00"],
  "llf4": ["raptor-alley", "03:00", "04:00"],
  "lls44": ["prehistoric", "14:00", "15:00"],
  "lls10": ["prehistoric", "15:00", "16:00"],
  "lls28": ["prehistoric", "16:00", "16:55"],
  "lls20": ["prehistoric", "16:55", "17:50"],
  "lls33": ["prehistoric", "17:50", "18:50"],
  "lls22": ["prehistoric", "18:50", "19:50"],
  "lls61": ["prehistoric", "19:50", "20:50"],
  "lls35": ["prehistoric", "20:50", "21:50"],
  "lls50": ["prehistoric", "21:50", "22:50"],
  "lls30": ["prehistoric", "22:50", "00:00"],
  "lls3": ["wompy-woods", "14:30", "15:30"],
  "lls29": ["wompy-woods", "15:30", "16:30"],
  "lls7": ["wompy-woods", "16:30", "17:30"],
  "lls46": ["wompy-woods", "17:30", "18:30"],
  "lls24": ["wompy-woods", "18:30", "19:30"],
  "lls49": ["wompy-woods", "19:30", "20:30"],
  "lls60": ["wompy-woods", "20:30", "21:30"],
  "lls23": ["wompy-woods", "21:30", "22:45"],
  "lls53": ["wompy-woods", "22:45", "00:00"],
  "lls32": ["wompy-woods", "00:15", "01:10"],
  "lls51": ["wompy-woods", "01:10", "02:05"],
  "lls54": ["wompy-woods", "02:05", "03:00"],
  "lls9": ["wompy-woods", "03:00", "04:00"],
  "lls1": ["crater", "14:00", "15:15"],
  "lls57": ["crater", "15:15", "16:25"],
  "lls52": ["crater", "16:25", "17:30"],
  "lls47": ["crater", "17:30", "18:35"],
  "lls15": ["crater", "18:35", "19:40"],
  "lls36": ["crater", "19:40", "20:45"],
  "lls58": ["crater", "20:45", "21:50"],
  "lls19": ["crater", "21:50", "22:55"],
  "lls21": ["crater", "22:55", "00:00"],
  "lls42": ["subsidia", "15:00", "16:00"],
  "lls26": ["subsidia", "16:00", "17:00"],
  "lls48": ["subsidia", "17:00", "18:00"],
  "lls45": ["subsidia", "18:00", "19:00"],
  "lls11": ["subsidia", "19:00", "20:00"],
  "lls56": ["subsidia", "20:00", "21:00"],
  "lls55": ["subsidia", "21:00", "22:00"],
  "lls37": ["subsidia", "22:00", "23:00"],
  "lls4": ["subsidia", "23:00", "00:00"],
  "lls43": ["subsidia", "00:00", "01:00"],
  "lls59": ["subsidia", "01:00", "02:00"],
  "lls34": ["subsidia", "02:00", "03:00"],
  "lls39": ["subsidia", "03:00", "04:00"],
  "lls14": ["forest-stage", "16:00", "17:00"],
  "lls6": ["forest-stage", "17:00", "18:00"],
  "lls41": ["forest-stage", "18:00", "19:00"],
  "lls17": ["forest-stage", "19:00", "20:00"],
  "lls27": ["forest-stage", "20:00", "21:00"],
  "lls8": ["forest-stage", "21:00", "22:00"],
  "lls40": ["forest-stage", "22:00", "23:00"],
  "lls2": ["forest-stage", "23:00", "00:00"],
  "llf40": ["forest-stage", "00:00", "01:00"],
  "lls18": ["forest-stage", "01:00", "02:00"],
  "lls13": ["forest-stage", "02:00", "03:00"],
  "lls31": ["forest-stage", "03:00", "04:00"],
  "lls38": ["raptor-alley", "00:00", "01:00"],
  "lls25": ["raptor-alley", "01:00", "02:00"],
  "lls16": ["raptor-alley", "02:00", "03:00"],
  "lls5": ["raptor-alley", "03:00", "04:00"],
  "llu44": ["prehistoric", "14:00", "14:55"],
  "llu27": ["prehistoric", "14:55", "15:50"],
  "llu6": ["prehistoric", "15:50", "16:45"],
  "llu18": ["prehistoric", "16:45", "17:40"],
  "llu24": ["prehistoric", "17:40", "18:35"],
  "llu5": ["prehistoric", "19:30", "20:30"],
  "llu2": ["prehistoric", "20:30", "21:30"],
  "llu15": ["prehistoric", "21:40", "22:47"],
  "llu12": ["wompy-woods", "15:00", "16:00"],
  "llu49": ["wompy-woods", "16:00", "17:00"],
  "llu23": ["wompy-woods", "17:00", "18:00"],
  "llu13": ["wompy-woods", "18:00", "19:00"],
  "llu14": ["wompy-woods", "19:00", "19:50"],
  "llu1": ["wompy-woods", "19:50", "20:50"],
  "llu45": ["wompy-woods", "20:50", "21:45"],
  "llu7": ["wompy-woods", "21:45", "23:00"],
  "llu4": ["wompy-woods", "23:15", "00:10"],
  "llu19": ["wompy-woods", "00:10", "01:05"],
  "llu10": ["wompy-woods", "01:05", "02:00"],
  "llu50": ["wompy-woods", "02:00", "03:00"],
  "llu32": ["crater", "14:00", "15:15"],
  "llu26": ["crater", "15:15", "16:25"],
  "llu9": ["crater", "16:25", "17:30"],
  "llu43": ["crater", "17:30", "18:35"],
  "llu38": ["crater", "18:35", "19:40"],
  "llu48": ["crater", "19:40", "20:45"],
  "llu25": ["crater", "20:45", "21:50"],
  "llu8": ["crater", "21:50", "23:00"],
  "llu16": ["subsidia", "16:00", "17:00"],
  "llu40": ["subsidia", "17:00", "18:00"],
  "llu34": ["subsidia", "18:00", "19:00"],
  "llu21": ["subsidia", "19:00", "20:00"],
  "llu20": ["subsidia", "20:00", "21:00"],
  "llu28": ["subsidia", "21:00", "22:00"],
  "llu46": ["subsidia", "22:00", "23:00"],
  "llu51": ["subsidia", "23:00", "00:00"],
  "llu36": ["subsidia", "00:00", "01:00"],
  "llu29": ["subsidia", "01:00", "02:00"],
  "llu30": ["subsidia", "02:00", "03:00"],
  "llu35": ["forest-stage", "16:00", "17:00"],
  "llu11": ["forest-stage", "17:00", "18:00"],
  "llu3": ["forest-stage", "18:00", "19:00"],
  "llu52": ["forest-stage", "19:00", "20:00"],
  "llu42": ["forest-stage", "20:00", "21:00"],
  "llu37": ["forest-stage", "21:00", "22:00"],
  "llu31": ["forest-stage", "22:00", "23:00"],
  "llu47": ["forest-stage", "23:00", "00:00"],
  "llu41": ["forest-stage", "00:00", "01:00"],
  "llu53": ["forest-stage", "01:00", "02:00"],
  "llu17": ["forest-stage", "02:00", "03:00"],
  "llu39": ["raptor-alley", "23:00", "00:00"],
  "llu33": ["raptor-alley", "00:00", "01:00"],
  "llu22": ["raptor-alley", "01:00", "02:00"]
};
var _llMk = (id, name, genre, tier, day) => {
  var s = LL_SCHEDULE[id];
  return {
    id,
    name,
    genre,
    country: "—",
    stage: s ? s[0] : null,
    day,
    start: s ? s[1] : "",
    end: s ? s[2] : "",
    tier,
    img: "linear-gradient(135deg, #84cc16, #0a1a0c)",
    bio: s ? "Playing Lost Lands 2026." : "Playing Lost Lands 2026. Stage and set time drop in the Lost Lands app about a week out."
  };
};
var LL_ARTISTS = [_llMk("llw1", "Barely Alive", "Dubstep", 2, 1), _llMk("llw2", "Calcium B2B Mad Dubz", "Dubstep", 2, 1), _llMk("llw3", "Caspa", "Dubstep", 2, 1), _llMk("llw4", "Chassi", "Bass", 2, 1), _llMk("llw5", "Distinct Motive", "Dubstep", 2, 1), _llMk("llw6", "Emorfik B2B Usaybflow", "Dubstep", 2, 1), _llMk("llw7", "Gardella", "Bass", 2, 1), _llMk("llw8", "Hairitage", "Dubstep", 2, 1), _llMk("llw9", "Hershe", "Bass", 2, 1), _llMk("llw10", "Hydraulix", "Bass", 2, 1), _llMk("llw11", "Izzy Vadim", "Bass", 2, 1), _llMk("llw12", "Jaenga", "Bass", 2, 1), _llMk("llw13", "Mile32", "Bass", 2, 1), _llMk("llw14", "MPORT", "Bass", 2, 1), _llMk("llw15", "Muerte", "Bass", 2, 1), _llMk("llw16", "Nikita, The Wicked", "Bass", 2, 1), _llMk("llw17", "Riot Ten", "Dubstep", 2, 1), _llMk("llw18", "Smoakland", "Bass", 2, 1), _llMk("llw19", "Fresh Meat: NEGAT1VE5PACE", "Bass", 1, 1), _llMk("llw20", "Fresh Meat: Hevnfall", "Bass", 1, 1), _llMk("llh2", "Deadcrow", "Wave", 2, 2), _llMk("llh3", "Dirt Monkey", "Dubstep", 2, 2), _llMk("llh4", "Funtcase", "Dubstep", 2, 2), _llMk("llh5", "Machaki", "Bass", 2, 2), _llMk("llh7", "Mindset", "Bass", 2, 2), _llMk("llh8", "Phrva", "Bass", 2, 2), _llMk("llh9", "Rsun", "Bass", 2, 2), _llMk("llh10", "RZRKT", "Bass", 2, 2), _llMk("llh11", "Super Future", "Bass", 2, 2), _llMk("llh12", "Zen Selekta", "Bass", 2, 2), _llMk("llh13", "Fresh Meat: Keeb", "Bass", 1, 2), _llMk("llh14", "Otsukare", "Bass", 1, 2), _llMk("llf1", "$J", "Bass", 1, 3), _llMk("llf2", "Austeria", "Dubstep", 1, 3), _llMk("llf3", "Badklaat", "Dubstep", 1, 3), _llMk("llf4", "Basstripper", "Drum & Bass", 1, 3), _llMk("llf5", "Bear Grillz", "Dubstep", 2, 3), _llMk("llf6", "Benda", "Dubstep", 1, 3), _llMk("llf7", "Borgore", "Dubstep", 2, 3), _llMk("llf8", "Canabliss", "Bass", 1, 3), _llMk("llf9", "Casey Club", "Bass", 1, 3), _llMk("llf10", "Crizzly", "Dubstep", 2, 3), _llMk("llf11", "Dion Timmer", "Dubstep", 2, 3), _llMk("llf12", "Dirtysnatcha", "Bass", 1, 3), _llMk("llf13", "Doctor P", "Dubstep", 2, 3), _llMk("llf15", "Dr. Ushuu", "Bass", 1, 3), _llMk("llf16", "Drinkurwater", "Dubstep", 1, 3), _llMk("llf17", "Dubscribe", "Bass", 1, 3), _llMk("llf60", "Excision (2 Hour Set)", "Dubstep", 3, 3), _llMk("llf18", "Future Exit", "Bass", 1, 3), _llMk("llf19", "HOL!", "Dubstep", 2, 3), _llMk("llf20", "Infekt B2B Samplifire", "Dubstep", 2, 3), _llMk("llf21", "Ivy Lab", "Bass", 2, 3), _llMk("llf22", "Izadi", "Bass", 1, 3), _llMk("llf23", "Jantsen", "Dubstep", 2, 3), _llMk("llf24", "Jkyl & Hyde", "Dubstep", 1, 3), _llMk("llf25", "Kliptic", "Bass", 2, 3), _llMk("llf26", "Klo", "Bass", 2, 3), _llMk("llf27", "Lazrus", "Bass", 2, 3), _llMk("llf28", "Levity", "Bass", 2, 3), _llMk("llf29", "Liquid Stranger", "Bass", 2, 3), _llMk("llf30", "Lumasi", "Bass", 1, 3), _llMk("llf31", "Neumonic", "Bass", 2, 3), _llMk("llf32", "Nghtmre", "Bass", 3, 3), _llMk("llf33", "Nimda", "Bass", 1, 3), _llMk("llf34", "Oliverse", "Dubstep", 1, 3), _llMk("llf35", "Paper Skies", "Bass", 2, 3), _llMk("llf37", "Poni", "Bass", 1, 3), _llMk("llf38", "Probcause", "Bass", 1, 3), _llMk("llf39", "Ravenscoon", "Bass", 2, 3), _llMk("llf41", "Richard Finger", "Bass", 1, 3), _llMk("llf42", "Riot", "Dubstep", 2, 3), _llMk("llf43", "Seth David", "Bass", 1, 3), _llMk("llf44", "Shlump", "Bass", 2, 3), _llMk("llf45", "Sigma", "Drum & Bass", 2, 3), _llMk("llf46", "Sippy", "Dubstep", 2, 3), _llMk("llf47", "Subsonic", "Drum & Bass", 1, 3), _llMk("llf48", "Sullivan King B2B Ray Volpe", "Dubstep", 3, 3), _llMk("llf49", "The Resistance", "Dubstep", 2, 3), _llMk("llf50", "The Widdler", "Dubstep", 2, 3), _llMk("llf51", "Twopercent", "Bass", 1, 3), _llMk("llf52", "TYNAN", "Dubstep", 1, 3), _llMk("llf53", "Vampa", "Dubstep", 2, 3), _llMk("llf54", "VKTM", "Bass", 1, 3), _llMk("llf55", "Wiley", "Bass", 2, 3), _llMk("llf56", "Wooli (Sunset Set)", "Dubstep", 3, 3), _llMk("llf57", "Xotix", "Bass", 1, 3), _llMk("llf58", "YOOKIE", "Dubstep", 2, 3), _llMk("llf59", "Zero", "Bass", 1, 3), _llMk("llf61", "Shank Aaron", "Bass", 1, 3), _llMk("llf62", "The Frim", "Bass", 1, 3), _llMk("llf63", "Funtcase B2B Doctor P (DnB Set)", "Dubstep", 2, 3), _llMk("lls1", "2DY4", "Dubstep", 1, 4), _llMk("lls2", "AEON:MODE B2B Blossom", "Drum & Bass", 1, 4), _llMk("lls3", "All The Reason", "Bass", 1, 4), _llMk("lls4", "Au5", "Melodic Bass", 2, 4), _llMk("lls5", "Audiofreq", "Hard Dance", 1, 4), _llMk("lls6", "Bella Renee", "Bass", 1, 4), _llMk("lls7", "Big Florida", "Bass", 1, 4), _llMk("lls8", "Bou", "Drum & Bass", 2, 4), _llMk("lls9", "Brainrack", "Bass", 1, 4), _llMk("lls10", "Capochino", "Bass", 1, 4), _llMk("lls11", "Chozen", "Bass", 1, 4), _llMk("lls13", "Craze B2B Dieselboy", "Trap", 1, 4), _llMk("lls14", "Crumb Pit", "Bass", 2, 4), _llMk("lls15", "Cyclops", "Dubstep", 1, 4), _llMk("lls16", "Darksiderz B2B Madgrrl", "Hard Dance", 1, 4), _llMk("lls17", "Delta Heavy", "Drum & Bass", 2, 4), _llMk("lls18", "Dirtyphonics", "Dubstep", 2, 4), _llMk("lls19", "Dr. Fresch", "Bass House", 3, 4), _llMk("lls20", "Effin", "Dubstep", 1, 4), _llMk("lls21", "Flosstradamus", "Trap", 3, 4), _llMk("lls22", "Flux Pavilion", "Dubstep", 3, 4), _llMk("lls23", "Ganja White Night", "Dubstep", 3, 4), _llMk("lls24", "GHENGAR", "Dubstep", 2, 4), _llMk("lls25", "Gladde Paling", "Bass", 1, 4), _llMk("lls26", "Green Matter", "Bass", 1, 4), _llMk("lls27", "Hedex", "Drum & Bass", 2, 4), _llMk("lls28", "Heyz", "Dubstep", 2, 4), _llMk("lls29", "HVDES", "Bass", 1, 4), _llMk("lls30", "Illenium", "Melodic Bass", 3, 4), _llMk("lls31", "Imanu", "Drum & Bass", 2, 4), _llMk("lls32", "Ivory", "Bass", 2, 4), _llMk("lls33", "Jessica Audiffred", "Dubstep", 3, 4), _llMk("lls34", "Josh Teed", "Bass", 1, 4), _llMk("lls35", "Kai Wachi", "Dubstep", 3, 4), _llMk("lls36", "Layz", "Dubstep", 2, 4), _llMk("lls37", "Leotrix", "Bass", 2, 4), _llMk("lls38", "Lil Texas", "Hard Dance", 1, 4), _llMk("lls39", "Lowcation", "Bass", 1, 4), _llMk("lls40", "Mefjus + Daxta MC", "Drum & Bass", 2, 4), _llMk("lls41", "Mozey", "Bass", 2, 4), _llMk("lls42", "Myrias", "Bass", 1, 4), _llMk("lls43", "Mythm", "Bass", 1, 4), _llMk("lls44", "Neotek", "Bass", 1, 4), _llMk("lls45", "Noetika", "Bass", 1, 4), _llMk("lls46", "Phaseone", "Dubstep", 2, 4), _llMk("lls47", "Prosecute", "Bass", 2, 4), _llMk("lls48", "Saint Miller", "Bass", 2, 4), _llMk("lls49", "Seven Lions (Sunset Set)", "Melodic Bass", 3, 4), _llMk("lls50", "Slander", "Melodic Bass", 3, 4), _llMk("lls51", "Space Wizard", "Dubstep", 1, 4), _llMk("lls52", "Stoned Level", "Bass", 1, 4), _llMk("lls53", "Subtronics B2B Level Up", "Dubstep", 3, 4), _llMk("lls54", "Tisoki", "Dubstep", 2, 4), _llMk("lls55", "Tokyo Machine", "Bass", 3, 4), _llMk("lls56", "Truth", "Dubstep", 2, 4), _llMk("lls57", "Whales", "Dubstep", 1, 4), _llMk("lls58", "Whethan", "Bass", 3, 4), _llMk("lls59", "Wraz", "Bass", 1, 4), _llMk("lls60", "Zingara", "Bass", 1, 4), _llMk("lls61", "Zomboy", "Dubstep", 3, 4), _llMk("llf40", "Reaper", "Drum & Bass", 2, 4), _llMk("llu1", "Adventure Club (Throwback Set)", "Melodic Bass", 2, 5), _llMk("llu3", "Arlo", "Bass", 2, 5), _llMk("llu4", "Armnhmr", "Melodic Bass", 2, 5), _llMk("llu5", "Atliens (Sunset Set)", "Dubstep", 2, 5), _llMk("llu6", "Avello", "Dubstep", 1, 5), _llMk("llu7", "Boogie T", "Dubstep", 1, 5), _llMk("llu8", "Champagne Drip", "Bass", 2, 5), _llMk("llu9", "Codd Dubz", "Dubstep", 1, 5), _llMk("llu2", "Crankdat B2B Alleycvt", "Dubstep", 1, 5), _llMk("llu10", "Crystal Skies", "Melodic Bass", 2, 5), _llMk("llu11", "Distant Matter", "Bass", 1, 5), _llMk("llu12", "Dream Takers", "Bass", 1, 5), _llMk("llu13", "Eptic B2B LYNY", "Dubstep", 3, 5), _llMk("llu14", "Excision (Detox Set)", "Dubstep", 3, 5), _llMk("llu15", "Excision B2B Space Laces", "Dubstep", 3, 5), _llMk("llu16", "FINNUH", "Bass", 1, 5), _llMk("llu17", "Ghastly", "Bass House", 2, 5), _llMk("llu18", "Grabbitz", "Bass", 3, 5), _llMk("llu19", "Haliene", "Melodic Bass", 2, 5), _llMk("llu20", "Hostage Situation", "Bass", 2, 5), _llMk("llu21", "Hurtbox", "Bass", 2, 5), _llMk("llu22", "Killmatter", "Bass", 1, 5), _llMk("llu23", "Know Good", "Bass", 1, 5), _llMk("llu24", "Kompany", "Dubstep", 3, 5), _llMk("llu25", "Krewella", "Bass", 3, 5), _llMk("llu26", "Luci", "Bass", 2, 5), _llMk("llu27", "Mad Dubz", "Bass", 1, 5), _llMk("llu28", "Modal Nodes", "Bass", 1, 5), _llMk("llu29", "OG NIXIN", "Bass", 1, 5), _llMk("llu30", "Onara", "Bass", 1, 5), _llMk("llu31", "Passport", "Bass", 1, 5), _llMk("llu32", "Pretty Sweet", "Bass", 1, 5), _llMk("llu33", "Remk", "Bass", 1, 5), _llMk("llu34", "ROI*", "Bass", 1, 5), _llMk("llu35", "Ryns", "Bass", 1, 5), _llMk("llu36", "Sisto", "Bass", 2, 5), _llMk("llu37", "Skilah", "Bass", 1, 5), _llMk("llu38", "Sodown", "Bass", 1, 5), _llMk("llu39", "Sportmode", "Bass", 2, 5), _llMk("llu40", "SQISHI", "Bass", 1, 5), _llMk("llu41", "Stumpi", "Bass House", 1, 5), _llMk("llu42", "Taiki Nulight", "UK Bass", 2, 5), _llMk("llu43", "Trivecta", "Melodic Bass", 2, 5), _llMk("llu44", "Usaybflow", "Bass", 2, 5), _llMk("llu45", "Virtual Riot", "Dubstep", 3, 5), _llMk("llu46", "Warlord", "Bass", 1, 5), _llMk("llu47", "Wax Motif", "Bass House", 2, 5), _llMk("llu48", "William Black", "Melodic Bass", 2, 5), _llMk("llu49", "Wonkywilla", "Bass", 2, 5), _llMk("llu50", "Yetep", "Melodic Bass", 2, 5), _llMk("llu51", "YVM3", "Dubstep", 2, 5), _llMk("llu52", "Zoey808", "Bass", 1, 5), _llMk("llu53", "Black Tiger Sex Machine (Unmasked)", "Bass", 2, 5)];
var LL_AMENITIES = [{
  id: "lla1",
  type: "water",
  label: "Free Water",
  x: 40,
  y: 35
}, {
  id: "lla2",
  type: "water",
  label: "Free Water",
  x: 62,
  y: 58
}, {
  id: "lla3",
  type: "food",
  label: "Food Vendors",
  x: 48,
  y: 30
}, {
  id: "lla4",
  type: "med",
  label: "Nest (Medical)",
  x: 52,
  y: 55
}, {
  id: "lla5",
  type: "info",
  label: "Info & Lost+Found",
  x: 42,
  y: 78
}, {
  id: "lla6",
  type: "toilet",
  label: "Restrooms",
  x: 30,
  y: 40
}, {
  id: "lla7",
  type: "toilet",
  label: "Restrooms",
  x: 68,
  y: 48
}, {
  id: "lla8",
  type: "info",
  label: "Lockers",
  x: 36,
  y: 52
}];
var UNPLACED_STAGE = {
  id: null,
  name: "Stage TBA",
  short: "TBA",
  color: "#8a8580",
  size: 1
};
var _WAVE1_IDS = ["ultra-miami-2026", "governors-ball-2026", "summerfest-2026", "lollapalooza-2026", "outside-lands-2026", "iii-points-2026", "nocturnal-wonderland-2026", "crssd-fall-2026", "portola-2026", "hard-summer-2026", "arc-2026", "escape-halloween-2026", "dreamstate-socal-2026", "decadence-colorado-2026", "countdown-nye-2026", "lights-all-night-2026", "decadence-arizona-2026", "sunset-on-the-river-2027", "dwp-2026", "edc-thailand-2026", "tomorrowland-thailand-2026", "groove-cruise-2027", "day-zero-tulum-2027", "coachella-2027", "time-warp-2027", "tomorrowland-winter-2027", "lollapalooza-brasil-2027", "lollapalooza-chile-2027", "forbidden-kingdom-2027", "ubbi-dubbi-2027", "lightning-in-a-bottle-2027", "edc-mexico-2027"];
var _WAVE1 = typeof window !== "undefined" && window.PLURSKY_FESTIVALS || {};
for (var _id of _WAVE1_IDS) {
  var _f = _WAVE1[_id];
  if (!_f || !_f.config || !_f.stages || !_f.artists) {
    console.warn("[plursky] festival module missing or incomplete:", _id);
    continue;
  }
  FESTIVALS_REGISTRY.push({
    config: _f.config,
    ...(_f.registry || {
      available: false
    })
  });
}
var _regConfig = id => FESTIVALS_REGISTRY.find(f => f.config.id === id).config;
var _regEntry = id => FESTIVALS_REGISTRY.find(f => f && f.config && f.config.id === id) || null;
function isScheduleTBA(id) {
  var e = _regEntry(id || (typeof FESTIVAL_CONFIG !== "undefined" ? FESTIVAL_CONFIG.id : null));
  return !!(e && e.available && e.scheduleTBA);
}
var WALK_TABLE_FESTIVAL_ID = "edc-lv-2026";
var _DATA_SETS = {
  "edc-lv-2026": {
    stages: STAGES,
    artists: ARTISTS,
    amenities: AMENITIES,
    config: FESTIVAL_CONFIG
  },
  "acl-2026": {
    stages: ACL_STAGES,
    artists: ACL_ARTISTS,
    amenities: ACL_AMENITIES,
    removedFromLineup: ACL_REMOVED_FROM_LINEUP,
    config: _regConfig("acl-2026")
  },
  "lost-lands-2026": {
    stages: LL_STAGES,
    artists: LL_ARTISTS,
    amenities: LL_AMENITIES,
    config: _regConfig("lost-lands-2026")
  },
  "edc-orlando-2026": {
    stages: EDCO_STAGES,
    artists: EDCO_ARTISTS,
    amenities: EDCO_AMENITIES,
    config: _regConfig("edc-orlando-2026")
  }
};
for (var _id3 of _WAVE1_IDS) {
  var _f2 = _WAVE1[_id3];
  if (!_f2) continue;
  _DATA_SETS[_id3] = {
    stages: _f2.stages,
    artists: _f2.artists,
    amenities: _f2.amenities,
    config: _f2.config
  };
  if (_f2.timeEvidence) {
    _DATA_SETS[_id3].timeEvidence = _f2.timeEvidence;
    _DATA_SETS[_id3].artists = _pinUnresolvedTimes(_f2.artists, _f2.timeEvidence, true);
  }
}
_applyScheduleOverlays(_DATA_SETS);
for (var _ds of Object.values(_DATA_SETS)) {
  for (var _s of _ds.stages || []) {
    if (_s && _s.code === undefined) {
      _s.code = _s.short;
      _s.short = _s.name || _s.short;
    }
  }
}
var _activeId = getActiveFestivalId();
var _active = _DATA_SETS[_activeId] || _DATA_SETS["edc-lv-2026"];
Object.assign(window, {
  FESTIVAL: _active.config,
  FESTIVAL_CONFIG: _active.config,
  STAGES: _active.stages,
  AMENITIES: _active.amenities,
  AVATAR_START: avatarStartFor(_active),
  avatarStartFor,
  FRIENDS,
  ARTISTS: _active.artists,
  NOW,
  ALERTS,
  ESSENTIALS,
  fmt12,
  FESTIVALS_REGISTRY,
  getActiveFestivalId,
  festivalCanBeActive,
  setActiveFestivalAndReload,
  isScheduleTBA,
  _resolveDefaultFestivalId,
  SET_TIMES_UNCONFIRMED,
  setTimeStatus,
  setTimesUnconfirmed,
  setTimeLabel,
  setTimingMin,
  compareSetsByTime,
  resolvedStageAnchors,
  resolvedStageAnchor,
  dayDateFor,
  _weekendShiftMs,
  _DATA_SETS,
  WALK_TABLE_FESTIVAL_ID
});
var _daysMemo = null;
function _liveDays() {
  var cfg = window.FESTIVAL_CONFIG || _active.config;
  var shift = _weekendShiftMs(cfg);
  if (!_daysMemo || _daysMemo.fid !== cfg.id || _daysMemo.shift !== shift) _daysMemo = {
    fid: cfg.id,
    shift,
    days: _daysFor(cfg)
  };
  return _daysMemo.days;
}
window.DAYS = new Proxy([], {
  get: (_, k) => {
    var d = _liveDays(),
      v = d[k];
    return typeof v === "function" ? v.bind(d) : v;
  },
  has: (_, k) => k in _liveDays(),
  ownKeys: () => Reflect.ownKeys(_liveDays()),
  getOwnPropertyDescriptor: (_, k) => Reflect.getOwnPropertyDescriptor(_liveDays(), k)
});