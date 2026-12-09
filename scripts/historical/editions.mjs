// editions.mjs — the fixed facts about each historical edition that are NOT
// read from a schedule row: identity, official dates, time zone, and the hour
// before which a wall time belongs to the previous festival night.
//
// `dates` are the edition's official days. Each one was read off the archived
// page itself (Insomniac day tabs, or the header printed on each official
// graphic), and the ledger holds the capture that shows it.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { slug } from "./lib.mjs";

const TML_THREE_WEEKEND_LABELS = ["Weekend 1 · Friday", "Weekend 1 · Saturday", "Weekend 1 · Sunday",
  "Weekend 2 · Friday", "Weekend 2 · Saturday", "Weekend 2 · Sunday", "Weekend 3 · Friday", "Weekend 3 · Saturday", "Weekend 3 · Sunday"];
const ACL_WEEKEND_LABELS = ["Weekend 1 · Friday", "Weekend 1 · Saturday", "Weekend 1 · Sunday",
  "Weekend 2 · Friday", "Weekend 2 · Saturday", "Weekend 2 · Sunday"];

// Editions whose lineup comes from an unofficial source (unofficial.mjs):
// one JSON file per festival in data/historical/unofficial/, mapping each
// edition id to its entry. Their dates are the census's dated run for the
// year (the ledger's datesFrom); method is "unofficial_lineup" (a lineup) or
// "unofficial_schedule" (set times, from <cache>/schedule/<id>/). An id may
// not also be registered below.
const UNOFFICIAL_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "historical", "unofficial");
const UNOFFICIAL = Object.assign({}, ...(existsSync(UNOFFICIAL_DIR) ? readdirSync(UNOFFICIAL_DIR).filter(f => f.endsWith(".json")).sort() : [])
  .map(f => JSON.parse(readFileSync(join(UNOFFICIAL_DIR, f), "utf8"))));

// An id registered below as well keeps its official entry; the test fails it.
export const UNOFFICIAL_IDS = Object.keys(UNOFFICIAL);
export const EDITIONS = {
  ...UNOFFICIAL,
  // Governors Ball 2024: three official daily grids (official_image_transcription).
  // The page also embeds one Bud Light Backyard sheet for all three days; it
  // prints weekdays without dates and starts without ends, so it is not read.
  "governors-ball-2024": { festivalId: "governors-ball", name: "Governors Ball 2024", year: 2024,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2024-06-07", "Friday"], ["2024-06-08", "Saturday"], ["2024-06-09", "Sunday"]],
    coverage: { asOf: "2026-11-19", missing: [{ stage: "BUD LIGHT BACKYARD", days: [1, 2, 3], when: "a separate partner sheet that prints weekdays without dates and starts without ends" }] } },
  "governors-ball-2025": { festivalId: "governors-ball", name: "Governors Ball 2025", year: 2025,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2025-06-06", "Friday"], ["2025-06-07", "Saturday"], ["2025-06-08", "Sunday"]] },
  // Shambhala 2011-2016: the official shambhalamusicfestival.com schedule
  // page, one table per day tab (format "shambhala-table",
  // shambhala-schedule.mjs), one archived page per year, each captured after
  // the festival. Each day runs from late morning to the next morning; the
  // rollover hour sits between a day's last morning start and the next day's
  // first start (2011 and 2013 print sets as late as 11:00 the next morning).
  "shambhala-2011": { festivalId: "shambhala", name: "Shambhala 2011", year: 2011, timezone: "America/Vancouver", rolloverHour: 12, method: "official_sources", dates: [["2011-08-04","Thursday"],["2011-08-05","Friday"],["2011-08-06","Saturday"],["2011-08-07","Sunday"]] },
  "shambhala-2012": { festivalId: "shambhala", name: "Shambhala 2012", year: 2012, timezone: "America/Vancouver", rolloverHour: 11, method: "official_sources", dates: [["2012-08-09","Thursday"],["2012-08-10","Friday"],["2012-08-11","Saturday"],["2012-08-12","Sunday"]] },
  "shambhala-2013": { festivalId: "shambhala", name: "Shambhala 2013", year: 2013, timezone: "America/Vancouver", rolloverHour: 12, method: "official_sources", dates: [["2013-08-08","Thursday"],["2013-08-09","Friday"],["2013-08-10","Saturday"],["2013-08-11","Sunday"]] },
  "shambhala-2014": { festivalId: "shambhala", name: "Shambhala 2014", year: 2014, timezone: "America/Vancouver", rolloverHour: 11, method: "official_sources", dates: [["2014-08-07","Thursday"],["2014-08-08","Friday"],["2014-08-09","Saturday"],["2014-08-10","Sunday"]] },
  "shambhala-2015": { festivalId: "shambhala", name: "Shambhala 2015", year: 2015, timezone: "America/Vancouver", rolloverHour: 11, method: "official_sources", dates: [["2015-08-06","Thursday"],["2015-08-07","Friday"],["2015-08-08","Saturday"],["2015-08-09","Sunday"]] },
  "shambhala-2016": { festivalId: "shambhala", name: "Shambhala 2016", year: 2016, timezone: "America/Vancouver", rolloverHour: 11, method: "official_sources", dates: [["2016-08-04","Thursday"],["2016-08-05","Friday"],["2016-08-06","Saturday"],["2016-08-07","Sunday"]] },
  // Shambhala 2024-2025: the festival's own set-times pages, one per weekday
  // (format "shambhala-webflow"). A page prints its weekday and no date; the
  // dates are the run the festival's dated announcement prints ("July 26-29,
  // 2024", Friday to Monday), its Thursday the night before. The day runs
  // from 10 AM, where every page's hour axis starts.
  "shambhala-2024": { festivalId: "shambhala", name: "Shambhala 2024", year: 2024, timezone: "America/Vancouver", rolloverHour: 10, method: "official_sources", dates: [["2024-07-25","Thursday"],["2024-07-26","Friday"],["2024-07-27","Saturday"],["2024-07-28","Sunday"]] },
  "shambhala-2025": { festivalId: "shambhala", name: "Shambhala 2025", year: 2025, timezone: "America/Vancouver", rolloverHour: 10, method: "official_sources", dates: [["2025-07-24","Thursday"],["2025-07-25","Friday"],["2025-07-26","Saturday"],["2025-07-27","Sunday"]] },
  // Outside Lands 2010-2011: the official schedule planner on
  // myscheduler.sfoutsidelands.com, one archived page per year that writes
  // every set as data (format "myscheduler-data", myscheduler-schedule.mjs).
  // 2010 was two days.
  "outside-lands-2010": { festivalId: "outside-lands", name: "Outside Lands 2010", year: 2010, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2010-08-14","Saturday"],["2010-08-15","Sunday"]] },
  "outside-lands-2011": { festivalId: "outside-lands", name: "Outside Lands 2011", year: 2011, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2011-08-12","Friday"],["2011-08-13","Saturday"],["2011-08-14","Sunday"]] },
  // Outside Lands 2012-2017: the official lineup.sfoutsidelands.com schedule
  // grid, one archived page per day (format "dostuff-grid",
  // dostuff-schedule.mjs). The grid prints no am/pm; each day's meridiem is
  // read off one act's own page on the same site. Music runs from noon to
  // 10 PM in Golden Gate Park, so no set crosses midnight.
  "outside-lands-2012": { festivalId: "outside-lands", name: "Outside Lands 2012", year: 2012, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2012-08-10","Friday"],["2012-08-11","Saturday"],["2012-08-12","Sunday"]] },
  "outside-lands-2013": { festivalId: "outside-lands", name: "Outside Lands 2013", year: 2013, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2013-08-09","Friday"],["2013-08-10","Saturday"],["2013-08-11","Sunday"]] },
  "outside-lands-2014": { festivalId: "outside-lands", name: "Outside Lands 2014", year: 2014, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2014-08-08","Friday"],["2014-08-09","Saturday"],["2014-08-10","Sunday"]] },
  "outside-lands-2015": { festivalId: "outside-lands", name: "Outside Lands 2015", year: 2015, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2015-08-07","Friday"],["2015-08-08","Saturday"],["2015-08-09","Sunday"]] },
  "outside-lands-2016": { festivalId: "outside-lands", name: "Outside Lands 2016", year: 2016, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2016-08-05","Friday"],["2016-08-06","Saturday"],["2016-08-07","Sunday"]] },
  "outside-lands-2017": { festivalId: "outside-lands", name: "Outside Lands 2017", year: 2017, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2017-08-11","Friday"],["2017-08-12","Saturday"],["2017-08-13","Sunday"]] },
  // Outside Lands 2018 and 2019, from the official lineup widget
  // (sfosl.dostff.co, sfosl19.dostff.co), Golden Gate Park as every year.
  "outside-lands-2018": { festivalId: "outside-lands", name: "Outside Lands 2018", year: 2018, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2018-08-10","Friday"],["2018-08-11","Saturday"],["2018-08-12","Sunday"]] },
  "outside-lands-2019": { festivalId: "outside-lands", name: "Outside Lands 2019", year: 2019, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2019-08-09","Friday"],["2019-08-10","Saturday"],["2019-08-11","Sunday"]] },
  // Outside Lands 2022-2025: the official lineup page (sfoutsidelands.com/
  // lineup/) loads a DoStuff widget whose embed script carries every set
  // with its start, end and stage (format "dostuff-embed",
  // dostuff-embed-schedule.mjs). One post-festival capture per year, each
  // taken seconds after the official page that loads it. Cocktail Magic,
  // the food-and-drink stage (2022-2023), is excluded as GastroMagic is.
  "outside-lands-2022": { festivalId: "outside-lands", name: "Outside Lands 2022", year: 2022, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2022-08-05","Friday"],["2022-08-06","Saturday"],["2022-08-07","Sunday"]] },
  "outside-lands-2023": { festivalId: "outside-lands", name: "Outside Lands 2023", year: 2023, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2023-08-11","Friday"],["2023-08-12","Saturday"],["2023-08-13","Sunday"]] },
  "outside-lands-2024": { festivalId: "outside-lands", name: "Outside Lands 2024", year: 2024, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2024-08-09","Friday"],["2024-08-10","Saturday"],["2024-08-11","Sunday"]] },
  "outside-lands-2025": { festivalId: "outside-lands", name: "Outside Lands 2025", year: 2025, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources", dates: [["2025-08-08","Friday"],["2025-08-09","Saturday"],["2025-08-10","Sunday"]] },
  // Lightning in a Bottle 2018 (Lake San Antonio) and 2019 (Buena Vista
  // Lake, the festival's own homepage for each year): the official lineup
  // page (lightninginabottle.org/lineup/) loads the same DoStuff widget
  // (format "dostuff-embed"), one script host per year (lib2018.dostff.co,
  // lib2019.dostff.co), each captured after the festival. The widget's run
  // includes gate days with no music (2018's Wednesday arrival day), so the
  // edition's days are the run's days it prints sets on. 2019's Wednesday
  // carries one late set (YoHm at Beacon). Its options hide set titles, so
  // each 2019 set is billed as the act it is drawn under. The yoga and
  // meditation stages hold classes and are excluded rows.
  "lightning-in-a-bottle-2018": { festivalId: "lightning-in-a-bottle", name: "Lightning in a Bottle 2018", year: 2018, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2018-05-24", "Thursday"], ["2018-05-25", "Friday"], ["2018-05-26", "Saturday"], ["2018-05-27", "Sunday"]] },
  "lightning-in-a-bottle-2019": { festivalId: "lightning-in-a-bottle", name: "Lightning in a Bottle 2019", year: 2019, timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-05-08", "Wednesday"], ["2019-05-09", "Thursday"], ["2019-05-10", "Friday"], ["2019-05-11", "Saturday"], ["2019-05-12", "Sunday"]] },
  // Governors Ball 2011-2012: the official governorsballmusicfestival.com
  // schedule page (/lineup/schedule/, a WordPress template, format
  // "govball-wp", govball-wp-schedule.mjs), one archived page per year, each
  // captured after the festival. Every time prints its own am or pm. 2011 was
  // one day on Governors Island, dated by the page's own description; 2012
  // moved to Randall's Island and prints each day's heading ("SATURDAY
  // 6/23"). Music ends by 11 PM.
  "governors-ball-2011": { festivalId: "governors-ball", name: "Governors Ball 2011", year: 2011,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2011-06-18", "Saturday"]] },
  "governors-ball-2012": { festivalId: "governors-ball", name: "Governors Ball 2012", year: 2012,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2012-06-23", "Saturday"], ["2012-06-24", "Sunday"]] },
  // Governors Ball 2013: the official lineup.governorsballmusicfestival.com
  // day grids (format "dostuff-grid", dostuff-schedule.mjs, the same DoStuff
  // site as Outside Lands' and Lollapalooza 2012's), one page per day, each
  // captured after the festival. Friday was cut short by rain: the grid still
  // prints Kings of Leon closing Friday, but the festival's own homepage posts
  // moved them to Saturday at 6:45 PM, the slot the Saturday grid prints, so
  // Friday's block is excluded as moved (movedSets, checked against that page).
  "governors-ball-2013": { festivalId: "governors-ball", name: "Governors Ball 2013", year: 2013,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2013-06-07", "Friday"], ["2013-06-08", "Saturday"], ["2013-06-09", "Sunday"]],
    movedSets: [{ date: "2013-06-07", stage: "GOV BALL NYC STAGE", start: "21:30", artist: "KINGS OF LEON",
      to: { date: "2013-06-08", stage: "GOV BALL NYC STAGE", start: "18:45" },
      source: { url: "https://governorsballmusicfestival.com/", captureTimestamp: "20130721210049" },
      quotes: ["Kings of Leon will be performing today at the Gov Ball NYC Stage at 6:45pm", "coming back on Saturday"] }],
    notes: [{ asOf: "2026-11-18", days: [1, 2], text: "Friday was cut short by rain. Kings of Leon, printed as Friday's closer, played Saturday at 6:45 PM instead, as the festival's own posts said, so they are listed on Saturday only.",
      source: "https://web.archive.org/web/20130721210049/https://governorsballmusicfestival.com/" }] },
  // Governors Ball 2014-2015: the same lineup site and format, each day's grid
  // captured after the festival. 2015's Saturday anchor is Marina And The
  // Diamonds: Deadmau5's page, captured before the festival, prints 9:15 PM,
  // which the final grid moved to 9:30.
  "governors-ball-2014": { festivalId: "governors-ball", name: "Governors Ball 2014", year: 2014,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2014-06-06", "Friday"], ["2014-06-07", "Saturday"], ["2014-06-08", "Sunday"]] },
  "governors-ball-2015": { festivalId: "governors-ball", name: "Governors Ball 2015", year: 2015,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2015-06-05", "Friday"], ["2015-06-06", "Saturday"], ["2015-06-07", "Sunday"]] },
  // Primavera Sound 2012: the official primaverasound.es timetable for Parc
  // del Fòrum on its older template (format "primavera-horarios", template
  // "2012"), one archived page per day in Spanish, each captured in July
  // 2012. The tabs print Thursday 31 May to Saturday 2 June with no year.
  // Every block prints its start alone, so every set is open-ended; the
  // night runs to 6:30 AM. The city shows are on other pages and are not
  // loaded. 2013's pages survive after the festival for two of its four
  // days only, so 2013 is not loaded.
  "primavera-sound-2012": { festivalId: "primavera-sound", name: "Primavera Sound 2012", year: 2012,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2012-05-31", "Thursday"], ["2012-06-01", "Friday"], ["2012-06-02", "Saturday"]] },
  // Primavera Sound 2015: the official primaverasound.es timetable for Parc
  // del Fòrum (/horarios?d=N&l=forum, format "primavera-horarios",
  // primavera-horarios-schedule.mjs), one archived page per day, each
  // captured after the festival. The page's day tabs print Wednesday 27 May
  // (an opening night on the ATP stage alone) and the three main days, with
  // no year; every set prints its range on the 24-hour clock. The city shows
  // (Primavera a la Ciutat) are on other pages and are not loaded. The night
  // runs to 5:30 AM.
  "primavera-sound-2015": { festivalId: "primavera-sound", name: "Primavera Sound 2015", year: 2015,
    timezone: "Europe/Madrid", rolloverHour: 6, method: "official_sources",
    dates: [["2015-05-27", "Wednesday"], ["2015-05-28", "Thursday"], ["2015-05-29", "Friday"], ["2015-05-30", "Saturday"]] },
  // Primavera Sound 2016: the official full timetable ("Horarios completos",
  // format "primavera-completos", primavera-completos-schedule.mjs), one
  // archived page per day, each captured after the festival. The page prints
  // the whole week, Parc del Fòrum beside the city venues; only the Fòrum's
  // stages are this edition's. Wednesday 1 June is one free concert on the
  // Fòrum's Primavera stage, printed "Primavera (concierto gratuito)". The
  // last sets of a night run to 06:00 and the first of the next start at
  // 12:00, so the day runs from 10 AM.
  "primavera-sound-2016": { festivalId: "primavera-sound", name: "Primavera Sound 2016", year: 2016,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2016-06-01", "Wednesday"], ["2016-06-02", "Thursday"], ["2016-06-03", "Friday"], ["2016-06-04", "Saturday"]] },
  // Primavera Sound 2017: the same full timetable, its tabs printed "MIÉ-31"
  // and listing only the season's days with shows. Wednesday 31 May is the
  // Fòrum's free opening (the Heineken Hidden Stage and the Primavera stage,
  // printed "Primavera (concierto gratuito)"); the day runs from 10 AM.
  "primavera-sound-2017": { festivalId: "primavera-sound", name: "Primavera Sound 2017", year: 2017,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2017-05-31", "Wednesday"], ["2017-06-01", "Thursday"], ["2017-06-02", "Friday"], ["2017-06-03", "Saturday"]] },
  // Primavera Sound 2018: the same full timetable, its tabs printing whole
  // dates (Monday 28 May to Sunday 3 June), captured in October 2018.
  // Wednesday 30 May is the Fòrum's opening on three stages; the day runs
  // from 10 AM.
  "primavera-sound-2018": { festivalId: "primavera-sound", name: "Primavera Sound 2018", year: 2018,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2018-05-30", "Wednesday"], ["2018-05-31", "Thursday"], ["2018-06-01", "Friday"], ["2018-06-02", "Saturday"]] },
  // Primavera Sound 2019: the same full timetable, headed "Set times", its
  // tabs printing whole dates (Monday 27 May to Sunday 2 June). Wednesday 29
  // May is the Fòrum's opening night on the Primavera and Night Pro stages;
  // Sunday 2 June is the city's alone. The day runs from 10 AM.
  "primavera-sound-2019": { festivalId: "primavera-sound", name: "Primavera Sound 2019", year: 2019,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2019-05-29", "Wednesday"], ["2019-05-30", "Thursday"], ["2019-05-31", "Friday"], ["2019-06-01", "Saturday"]] },
  // Sónar Barcelona 2016-2019 and 2022: the festival's own timetable page
  // (sonar.es/en/<year>/schedules, format "sonar-calendar",
  // sonar-schedule.mjs), one archived page per year, captured after the
  // festival. It prints every session as a dated calendar: Sónar by Day
  // (from 1 PM at Fira Montjuïc) and Sónar by Night (8 PM to 7 or 8 AM at
  // Fira Gran Via), plus the concerts the festival programmes in the city
  // on its opening and closing nights (L'Auditori, Teatre Grec, Capella
  // MACBA, 2017's Björk opening night). A night set after midnight is that
  // night's: the day runs from 10 AM. 2022's Sónar+D stages (talks,
  // masterclasses, installations) are printed on the same page and excluded.
  "sonar-2016": { festivalId: "sonar", name: "Sónar Barcelona 2016", year: 2016,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2016-06-16", "Thursday"], ["2016-06-17", "Friday"], ["2016-06-18", "Saturday"]] },
  "sonar-2017": { festivalId: "sonar", name: "Sónar Barcelona 2017", year: 2017,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2017-06-14", "Wednesday"], ["2017-06-15", "Thursday"], ["2017-06-16", "Friday"], ["2017-06-17", "Saturday"], ["2017-06-18", "Sunday"]] },
  "sonar-2018": { festivalId: "sonar", name: "Sónar Barcelona 2018", year: 2018,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2018-06-14", "Thursday"], ["2018-06-15", "Friday"], ["2018-06-16", "Saturday"], ["2018-06-17", "Sunday"]] },
  "sonar-2019": { festivalId: "sonar", name: "Sónar Barcelona 2019", year: 2019,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2019-07-18", "Thursday"], ["2019-07-19", "Friday"], ["2019-07-20", "Saturday"], ["2019-07-21", "Sunday"]] },
  "sonar-2022": { festivalId: "sonar", name: "Sónar Barcelona 2022", year: 2022,
    timezone: "Europe/Madrid", rolloverHour: 10, method: "official_sources",
    dates: [["2022-06-16", "Thursday"], ["2022-06-17", "Friday"], ["2022-06-18", "Saturday"]] },
  // Sziget 2010-2011: the festival's own day-by-day programme
  // (sziget.hu/festival_english/programs/-/days?day=<date>, format
  // "sziget-days", sziget-days-schedule.mjs), one archived page per day, each
  // drawing the five big stages its address selects (Main Stage, World Music,
  // A38-WAN2, the rock-metal stage and the Party Arena). The week's tabs are
  // the edition's days, the two warm-up days before the main five included.
  // Each set prints its start alone, so every set is an open end; a set
  // after midnight is that night's. The programme's own stage picker lists
  // the festival's other stages and venues (13 and 6 in 2010, 26 and 6 in
  // 2011: smaller music stages beside theatre, circus and arts sites); they
  // are counted in coverage, their days not read. 2012's and 2013's day pages
  // survive only after the programme was taken down ("Soon!") or as a
  // redirect, so those years are not built.
  "sziget-2010": { festivalId: "sziget", name: "Sziget 2010", year: 2010,
    timezone: "Europe/Budapest", rolloverHour: 8, method: "official_sources",
    dates: [["2010-08-09", "Monday"], ["2010-08-10", "Tuesday"], ["2010-08-11", "Wednesday"], ["2010-08-12", "Thursday"], ["2010-08-13", "Friday"], ["2010-08-14", "Saturday"], ["2010-08-15", "Sunday"]],
    coverage: { asOf: "2026-11-18", missing: [{ stage: "13 other stages and 6 venues", days: [1, 2, 3, 4, 5, 6, 7], when: "listed in the programme, days not read" }] } },
  "sziget-2011": { festivalId: "sziget", name: "Sziget 2011", year: 2011,
    timezone: "Europe/Budapest", rolloverHour: 8, method: "official_sources",
    dates: [["2011-08-08", "Monday"], ["2011-08-09", "Tuesday"], ["2011-08-10", "Wednesday"], ["2011-08-11", "Thursday"], ["2011-08-12", "Friday"], ["2011-08-13", "Saturday"], ["2011-08-14", "Sunday"]],
    coverage: { asOf: "2026-11-18", missing: [{ stage: "26 other stages and 6 venues", days: [1, 2, 3, 4, 5, 6, 7], when: "listed in the programme, days not read" }] } },
  // Defqon.1 2013: the festival's own timetable page (defqon1.nl/timetable/,
  // format "defqon-grid", defqon-grid-lineup.mjs), captured the week before.
  // It draws each act as a block on an hour axis and prints no time, so the
  // edition is a lineup: day and area per act. Friday is The Gathering at the
  // Blue; Sunday's Closing is drawn across the areas, so its acts carry no area.
  "defqon1-2013": { festivalId: "defqon1", name: "Defqon.1 2013", year: 2013,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2013-06-21", "Friday"], ["2013-06-22", "Saturday"], ["2013-06-23", "Sunday"]] },
  // Defqon.1 2014: the festival's own timetable (defqon1.nl/nl/timetable/,
  // format "defqon-logos", defqon-logos-schedule.mjs), one page for the whole
  // weekend, one box per area and day, captured six weeks after it. Friday
  // is The Gathering and the Orange; Saturday night's After is Saturday's.
  // The Dutch page never translated Saturday's Orange ("alleen beschikbaar in
  // English"), and no English capture survives, so its sets are unknown.
  // Saturday's Black prints the Neophyte Records takeover as one range
  // (16:00 till 20:00) over eight acts with no time of their own, so they
  // are not placed as sets.
  "defqon1-2014": { festivalId: "defqon1", name: "Defqon.1 2014", year: 2014,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_sources",
    dates: [["2014-06-27", "Friday"], ["2014-06-28", "Saturday"], ["2014-06-29", "Sunday"]],
    coverage: { asOf: "2026-11-25", missing: [
      { stage: "Orange", days: [2], when: "Saturday; the Dutch timetable page prints only that the area is available in English" }] },
    notes: [{ asOf: "2026-11-25", days: [2], text: "Saturday's Black from 16:00 till 20:00 was the Neophyte Records takeover (Neophyte, Panic, The Viper, Evil Activities, Endymion, Furyan, Tieum and Kasparov). The timetable prints one range for all eight with no time of their own, so they are not shown as sets.",
      source: "https://web.archive.org/web/20140812030225/http://www.defqon1.nl/nl/timetable/" }] },
  // Defqon.1 2015: the festival's own timetable (defqon1.nl/en/timetable/,
  // format "defqon-areas", defqon-schedule.mjs), one page for the whole
  // weekend, captured two days after it. Friday is The Gathering, Saturday
  // night's afterparty is Saturday's. Sunday's closing on the Red prints one
  // range (20:00 till 23:00) over three acts with no time of their own, so
  // they are not placed as sets.
  "defqon1-2015": { festivalId: "defqon1", name: "Defqon.1 2015", year: 2015,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_sources",
    dates: [["2015-06-19", "Friday"], ["2015-06-20", "Saturday"], ["2015-06-21", "Sunday"]],
    coverage: { asOf: "2026-11-19", missing: [{ stage: "Closing", days: [3], when: "Sunday 20:00 till 23:00 at the Red; the page lists its acts without their own times" }] } },
  // Governors Ball 2017-2019: the official governorsballmusicfestival.com
  // schedule grid, the same C3 page as ACL's and Lolla's (format "acl-grid"),
  // one archived page per year, each captured after the festival.
  "governors-ball-2017": { festivalId: "governors-ball", name: "Governors Ball 2017", year: 2017,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2017-06-02", "Friday"], ["2017-06-03", "Saturday"], ["2017-06-04", "Sunday"]] },
  "governors-ball-2018": { festivalId: "governors-ball", name: "Governors Ball 2018", year: 2018,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2018-06-01", "Friday"], ["2018-06-02", "Saturday"], ["2018-06-03", "Sunday"]] },
  "governors-ball-2019": { festivalId: "governors-ball", name: "Governors Ball 2019", year: 2019,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2019-05-31", "Friday"], ["2019-06-01", "Saturday"], ["2019-06-02", "Sunday"]],
    notes: [{ asOf: "2026-11-11", days: [3], text: "Sunday was evacuated for storms. The schedule shown is the revised one the official page printed after the festival, with gates reopening in the evening; acts that were canceled are not listed.",
      source: "https://web.archive.org/web/20190709043321/https://www.governorsballmusicfestival.com/schedule/" }] },
  "iii-points-2014": { festivalId: "iii-points", name: "III Points 2014", year: 2014,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2014-10-10", "Friday"], ["2014-10-11", "Saturday"], ["2014-10-12", "Sunday"]] },
  "ultra-miami-2016": { festivalId: "ultra-miami", name: "Ultra Miami 2016", year: 2016,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2016-03-18", "Friday"], ["2016-03-19", "Saturday"], ["2016-03-20", "Sunday"]] },
  "ultra-miami-2017": { festivalId: "ultra-miami", name: "Ultra Miami 2017", year: 2017,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2017-03-24", "Friday"], ["2017-03-25", "Saturday"], ["2017-03-26", "Sunday"]] },
  "ultra-miami-2019": { festivalId: "ultra-miami", name: "Ultra Miami 2019", year: 2019,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2019-03-29", "Friday"], ["2019-03-30", "Saturday"], ["2019-03-31", "Sunday"]] },
  "ultra-miami-2022": { festivalId: "ultra-miami", name: "Ultra Miami 2022", year: 2022,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2022-03-25", "Friday"], ["2022-03-26", "Saturday"], ["2022-03-27", "Sunday"]] },
  "ultra-miami-2023": { festivalId: "ultra-miami", name: "Ultra Miami 2023", year: 2023,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2023-03-24", "Friday"], ["2023-03-25", "Saturday"], ["2023-03-26", "Sunday"]] },
  "ultra-miami-2024": { festivalId: "ultra-miami", name: "Ultra Miami 2024", year: 2024,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2024-03-22", "Friday"], ["2024-03-23", "Saturday"], ["2024-03-24", "Sunday"]],
    notes: [{ asOf: "2026-11-19", days: [1], text: "Friday was stopped early by severe weather (reported by the press at about 9:00 PM; Ultra's own archived pages carry no notice), so the sets printed for 9:00 PM or later on the Friday grid are not listed. Ultra re-issued the Saturday grid as a complete schedule, and it lists several of those Friday acts on Saturday.",
           source: "https://web.archive.org/web/20240327233123/https://ultramusicfestival.com/set-times/" }] },
  "ultra-miami-2025": { festivalId: "ultra-miami", name: "Ultra Miami 2025", year: 2025,
    timezone: "America/New_York", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2025-03-28", "Friday"], ["2025-03-29", "Saturday"], ["2025-03-30", "Sunday"]] },
  "lollapalooza-2021": { festivalId: "lollapalooza", name: "Lollapalooza 2021", year: 2021,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2021-07-29", "Thursday"], ["2021-07-30", "Friday"], ["2021-07-31", "Saturday"], ["2021-08-01", "Sunday"]],
    notes: [
      { asOf: "2026-11-19", days: [1], text: "Thursday's times are read off Lollapalooza's own Thursday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20211205165625/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/610312d5cdacfba4938a1a9a_LP21-GRID-V15_01-Thurs-01.png" },
      { asOf: "2026-11-19", days: [2], text: "Friday's times are read off Lollapalooza's own Friday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20211126225138/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/61045e1ea63e4eae86ba4e4a_LP21-GRID-V15_02-Fri%20(1).png" },
      { asOf: "2026-11-19", days: [3], text: "Saturday's times are read off Lollapalooza's own Saturday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20211205182449/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/6105b66e2f3ee98b2039445a_LP21-GRID-V15_03-Sat%20(2).png" },
      { asOf: "2026-11-19", days: [4], text: "Sunday's times are read off Lollapalooza's own Sunday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20210730010655/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/61001c57066f2e518d546704_LP21-GRID-V12_04-Sun.png" }] },
  "lollapalooza-2022": { festivalId: "lollapalooza", name: "Lollapalooza 2022", year: 2022,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2022-07-28", "Thursday"], ["2022-07-29", "Friday"], ["2022-07-30", "Saturday"], ["2022-07-31", "Sunday"]],
    notes: [
      { asOf: "2026-11-19", days: [1], text: "Thursday's times are read off Lollapalooza's own Thursday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20221215005501/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/62e2a47ad6dca96b7b20ba94_LOL22-Grid-0728-THURSDAY_Web-Opt-1080x1350.jpg" },
      { asOf: "2026-11-19", days: [2], text: "Friday's times are read off Lollapalooza's own Friday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20221215005547/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/62e41b0c6c8bceee87e0789f_LOL22-Grid-0727-FRIDAY_Post.png" },
      { asOf: "2026-11-19", days: [3], text: "Saturday's times are read off Lollapalooza's own Saturday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20221215005549/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/62e4421385270ae9ea26b826_LOL22-Grid-0729_Sat-1350X1080.png" },
      { asOf: "2026-11-19", days: [4], text: "Sunday's times are read off Lollapalooza's own Sunday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20221215005549/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/62e6e4c4d40fd8519539c8e0_LOL22-Grid-0731SUN_1350X1080.png" }] },
  "lollapalooza-2023": { festivalId: "lollapalooza", name: "Lollapalooza 2023", year: 2023,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2023-08-03", "Thursday"], ["2023-08-04", "Friday"], ["2023-08-05", "Saturday"], ["2023-08-06", "Sunday"]],
    notes: [
      { asOf: "2026-11-19", days: [1], text: "Thursday's times are read off Lollapalooza's own Thursday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20231003154901/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/64c7e7bcf81b3f4e9dfa2c8a_L23_Grid-07.28_Aug3.png" },
      { asOf: "2026-11-19", days: [2], text: "Friday's times are read off Lollapalooza's own Friday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20231003154913/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/64c7e7c8bfd0c5d5d677a526_L23_Grid-07.28_Aug4.png" },
      { asOf: "2026-11-19", days: [3], text: "Saturday's times are read off Lollapalooza's own Saturday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20231003155734/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/64c7e7da3d44c9e295350142_L23_Grid-07.28_Aug5.png" },
      { asOf: "2026-11-19", days: [4], text: "Sunday's times are read off Lollapalooza's own Sunday grid, the image its schedule page embedded.",
        source: "https://web.archive.org/web/20231003161151/https://assets-global.website-files.com/5e927ba01e4ad56ae5465eb8/64cbc3a0dc2e7500c4aaea70_L23_Grid-08.01_Aug6-1080x1350.png" }] },
  "lollapalooza-2024": { festivalId: "lollapalooza", name: "Lollapalooza 2024", year: 2024,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2024-08-01", "Thursday"], ["2024-08-02", "Friday"], ["2024-08-03", "Saturday"], ["2024-08-04", "Sunday"]] },
  "lollapalooza-2025": { festivalId: "lollapalooza", name: "Lollapalooza 2025", year: 2025,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2025-07-31", "Thursday"], ["2025-08-01", "Friday"], ["2025-08-02", "Saturday"], ["2025-08-03", "Sunday"]] },
  // Lollapalooza 2012: the official lineup.lollapalooza.com day grids, the
  // same DoStuff page as Outside Lands' (format "dostuff-grid",
  // dostuff-schedule.mjs). The grid prints no am/pm; each day's meridiem is
  // read off one act's own page on the same site. Music runs from 11 AM to
  // 10:45 PM in Grant Park, so no set crosses midnight.
  "lollapalooza-2011": { festivalId: "lollapalooza", name: "Lollapalooza 2011", year: 2011,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2011-08-05", "Friday"], ["2011-08-06", "Saturday"], ["2011-08-07", "Sunday"]] },
  "lollapalooza-2012": { festivalId: "lollapalooza", name: "Lollapalooza 2012", year: 2012,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2012-08-03", "Friday"], ["2012-08-04", "Saturday"], ["2012-08-05", "Sunday"]],
    notes: [{ asOf: "2026-11-17", days: [2], text: "Saturday's schedule changed during the festival. The official grid printed after the festival moves the evening sets later, to 10:45 PM, and no longer lists eight afternoon sets that its earlier version did. The times shown are that later grid's.",
      source: "https://web.archive.org/web/20120807041117/http://lineup.lollapalooza.com:80/events/2012/08/04" }] },
  // Lollapalooza 2013-2017 and 2019 (2018: see below): the official lollapalooza.com schedule
  // grid, the same C3 page as ACL's (format "acl-grid"), one archived page per
  // year, each start read off the page's own hour axis.
  "lollapalooza-2013": { festivalId: "lollapalooza", name: "Lollapalooza 2013", year: 2013,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2013-08-02", "Friday"], ["2013-08-03", "Saturday"], ["2013-08-04", "Sunday"]],
    // Saturday prints one range that disagrees with its own block
    // ("5:30-4:15" on a 75-minute block), so that day cannot be read off its
    // axis: its lineup ships as printed, without times.
    untimedDays: [2],
    notes: [{ asOf: "2026-11-11", days: [2], text: "The official schedule misprints one Saturday set time (Lukas Nelson & P.O.T.R. as 5:30-4:15), so Saturday's set times cannot be confirmed from the page. The lineup is as that page printed it; School of Rock's two Kidzapalooza sets that day are listed once.",
      source: "https://web.archive.org/web/20131221052257/http://www.lollapalooza.com:80/2013-schedule/" }] },
  "lollapalooza-2014": { festivalId: "lollapalooza", name: "Lollapalooza 2014", year: 2014,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2014-08-01", "Friday"], ["2014-08-02", "Saturday"], ["2014-08-03", "Sunday"]] },
  "lollapalooza-2015": { festivalId: "lollapalooza", name: "Lollapalooza 2015", year: 2015,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2015-07-31", "Friday"], ["2015-08-01", "Saturday"], ["2015-08-02", "Sunday"]] },
  "lollapalooza-2016": { festivalId: "lollapalooza", name: "Lollapalooza 2016", year: 2016,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2016-07-28", "Thursday"], ["2016-07-29", "Friday"], ["2016-07-30", "Saturday"], ["2016-07-31", "Sunday"]] },
  "lollapalooza-2017": { festivalId: "lollapalooza", name: "Lollapalooza 2017", year: 2017,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2017-08-03", "Thursday"], ["2017-08-04", "Friday"], ["2017-08-05", "Saturday"], ["2017-08-06", "Sunday"]] },
  // Lollapalooza 2018: no archived schedule grid was captured that summer.
  // The official lineup page's act cards (format "lolla-cards",
  // lolla-lineup.mjs) print each set's day, start and stage, but the only
  // capture that holds them is June 14, seven weeks before the festival, so
  // its lineup ships and its times do not (as 2019).
  "lollapalooza-2018": { festivalId: "lollapalooza", name: "Lollapalooza 2018", year: 2018,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2018-08-02", "Thursday"], ["2018-08-03", "Friday"], ["2018-08-04", "Saturday"], ["2018-08-05", "Sunday"]],
    untimedDays: [1, 2, 3, 4],
    notes: [{ asOf: "2026-11-18", days: [1, 2, 3, 4], text: "The only archived 2018 lineup with stages was captured June 14, before the festival, so set times are not confirmed. The lineup and stages are as that page printed them. School of Rock AllStars' Sunday set was not shown on the page, so it is not listed.",
      source: "https://web.archive.org/web/20180614021223/https://www.lollapalooza.com/lineup/" }] },
  "lollapalooza-2019": { festivalId: "lollapalooza", name: "Lollapalooza 2019", year: 2019,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2019-08-01", "Thursday"], ["2019-08-02", "Friday"], ["2019-08-03", "Saturday"], ["2019-08-04", "Sunday"]],
    // The only archived 2019 grid was captured July 30, before the festival:
    // its lineup ships, its times do not (as ACL 2017's Weekend 2).
    untimedDays: [1, 2, 3, 4],
    notes: [{ asOf: "2026-11-11", days: [1, 2, 3, 4], text: "The only archived 2019 schedule was captured July 30, before the festival, so set times are not confirmed. The lineup is as that page printed it.",
      source: "https://web.archive.org/web/20190730190925/https://www.lollapalooza.com/schedule/" }] },
  "hard-summer-2025": { festivalId: "hard-summer", name: "HARD Summer 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2025-08-02", "Saturday"], ["2025-08-03", "Sunday"]] },
  "edc-las-vegas-2025": { festivalId: "edc-lv", name: "EDC Las Vegas 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "structured_html",
    dates: [["2025-05-16", "Friday"], ["2025-05-17", "Saturday"], ["2025-05-18", "Sunday"]] },
  "edc-las-vegas-2024": { festivalId: "edc-lv", name: "EDC Las Vegas 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "structured_html",
    dates: [["2024-05-17", "Friday"], ["2024-05-18", "Saturday"], ["2024-05-19", "Sunday"]] },
  "edc-las-vegas-2022": { festivalId: "edc-lv", name: "EDC Las Vegas 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "structured_html",
    dates: [["2022-05-20", "Friday"], ["2022-05-21", "Saturday"], ["2022-05-22", "Sunday"]] },
  "beyond-wonderland-socal-2026": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "structured_html",
    dates: [["2026-03-27", "Friday"], ["2026-03-28", "Saturday"]] },
  "beyond-wonderland-gorge-2026": { festivalId: "beyond-wonderland-gorge", name: "Beyond Wonderland at The Gorge 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "structured_html",
    dates: [["2026-06-27", "Saturday"], ["2026-06-28", "Sunday"]] },
  "acl-2021": { festivalId: "acl", name: "Austin City Limits 2021", year: 2021,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2021-10-01", "Friday"], ["2021-10-02", "Saturday"], ["2021-10-03", "Sunday"],
      ["2021-10-08", "Friday"], ["2021-10-09", "Saturday"], ["2021-10-10", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2023": { festivalId: "acl", name: "Austin City Limits 2023", year: 2023,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2023-10-06", "Friday"], ["2023-10-07", "Saturday"], ["2023-10-08", "Sunday"],
      ["2023-10-13", "Friday"], ["2023-10-14", "Saturday"], ["2023-10-15", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2022": { festivalId: "acl", name: "Austin City Limits 2022", year: 2022,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2022-10-07", "Friday"], ["2022-10-08", "Saturday"], ["2022-10-09", "Sunday"],
      ["2022-10-14", "Friday"], ["2022-10-15", "Saturday"], ["2022-10-16", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2024": { festivalId: "acl", name: "Austin City Limits 2024", year: 2024,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2024-10-04", "Friday"], ["2024-10-05", "Saturday"], ["2024-10-06", "Sunday"],
      ["2024-10-11", "Friday"], ["2024-10-12", "Saturday"], ["2024-10-13", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2025": { festivalId: "acl", name: "Austin City Limits 2025", year: 2025,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2025-10-03", "Friday"], ["2025-10-04", "Saturday"], ["2025-10-05", "Sunday"],
      ["2025-10-10", "Friday"], ["2025-10-11", "Saturday"], ["2025-10-12", "Sunday"]],
    dayLabels: ["Weekend 1 · Friday", "Weekend 1 · Saturday", "Weekend 1 · Sunday",
      "Weekend 2 · Friday", "Weekend 2 · Saturday", "Weekend 2 · Sunday"] },
  // ACL 2011 and 2012: the official lineup.aclfestival.com day grids, the
  // same DoStuff site as Outside Lands and Lollapalooza (format
  // "dostuff-grid"), the grid's times with no am/pm fixed by one act's own
  // page per day.
  "acl-2011": { festivalId: "acl", name: "Austin City Limits 2011", year: 2011,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2011-09-16", "Friday"], ["2011-09-17", "Saturday"], ["2011-09-18", "Sunday"]] },
  "acl-2012": { festivalId: "acl", name: "Austin City Limits 2012", year: 2012,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources",
    dates: [["2012-10-12", "Friday"], ["2012-10-13", "Saturday"], ["2012-10-14", "Sunday"]] },
  // ACL 2014-2016, 2018, 2019: the official aclfestival.com schedule grid, one
  // archived page per weekend (format "acl-grid", acl-schedule.mjs). The grid
  // prints ranges with no am/pm; each start is read off the page's own printed
  // hour axis by the block's position (ruling A, 2026-11-04).
  // ACL 2013's Weekend 2 Sunday (Oct 13) was cancelled by flooding: the final
  // official W2 page still prints its grid under a cancellation banner. The
  // edition has no such day (Instinct's ruling, 2026-11-04): the importer
  // proves the banner and that the sheet excludes every block of that day.
  "acl-2013": { festivalId: "acl", name: "Austin City Limits 2013", year: 2013,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2013-10-04", "Friday"], ["2013-10-05", "Saturday"], ["2013-10-06", "Sunday"], ["2013-10-11", "Friday"], ["2013-10-12", "Saturday"]],
    dayLabels: ACL_WEEKEND_LABELS.slice(0, 5),
    cancelledDays: [{ date: "2013-10-13", weekday: "Sunday", banner: "Sunday Performances Have Been Canceled Due To Flooding" }],
    notes: [{ asOf: "2026-11-04", text: "Weekend 2 Sunday (October 13) was cancelled because of flooding, so it has no sets here. The official Weekend 2 schedule printed: “Sunday Performances Have Been Canceled Due To Flooding”.",
      source: "https://web.archive.org/web/20140215094751/http://www.aclfestival.com/2013-schedule/weekend-two/" }] },
  "acl-2014": { festivalId: "acl", name: "Austin City Limits 2014", year: 2014,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2014-10-03", "Friday"], ["2014-10-04", "Saturday"], ["2014-10-05", "Sunday"], ["2014-10-10", "Friday"], ["2014-10-11", "Saturday"], ["2014-10-12", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2015": { festivalId: "acl", name: "Austin City Limits 2015", year: 2015,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2015-10-02", "Friday"], ["2015-10-03", "Saturday"], ["2015-10-04", "Sunday"], ["2015-10-09", "Friday"], ["2015-10-10", "Saturday"], ["2015-10-11", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2016": { festivalId: "acl", name: "Austin City Limits 2016", year: 2016,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2016-09-30", "Friday"], ["2016-10-01", "Saturday"], ["2016-10-02", "Sunday"], ["2016-10-07", "Friday"], ["2016-10-08", "Saturday"], ["2016-10-09", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // ACL 2017's Weekend 2 survives only in a capture from Oct 9, four days
  // before that weekend: its lineup ships, its times do not (Instinct's
  // ruling, 2026-11-04). Those days are untimed: sets carry no start or end.
  "acl-2017": { festivalId: "acl", name: "Austin City Limits 2017", year: 2017,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2017-10-06", "Friday"], ["2017-10-07", "Saturday"], ["2017-10-08", "Sunday"], ["2017-10-13", "Friday"], ["2017-10-14", "Saturday"], ["2017-10-15", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS, untimedDays: [4, 5, 6],
    notes: [{ asOf: "2026-11-04", days: [4, 5, 6], text: "The only archived Weekend 2 schedule was captured October 9, before that weekend, so set times are not confirmed. The lineup is as that page printed it.",
      source: "https://web.archive.org/web/20171009063627/https://www.aclfestival.com/schedule-weekend-two/?goal=0_59b0a4eaa1-57b082a223-155739397&mc_cid=57b082a223&mc_eid=217da620b6" }] },
  "acl-2018": { festivalId: "acl", name: "Austin City Limits 2018", year: 2018,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2018-10-05", "Friday"], ["2018-10-06", "Saturday"], ["2018-10-07", "Sunday"], ["2018-10-12", "Friday"], ["2018-10-13", "Saturday"], ["2018-10-14", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "acl-2019": { festivalId: "acl", name: "Austin City Limits 2019", year: 2019,
    timezone: "America/Chicago", rolloverHour: 6, method: "official_sources", dates: [["2019-10-04", "Friday"], ["2019-10-05", "Saturday"], ["2019-10-06", "Sunday"], ["2019-10-11", "Friday"], ["2019-10-12", "Saturday"], ["2019-10-13", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // Tomorrowland: the official timetable page prints every stage and set of
  // both weekends (tml-schedule.mjs, format "tml-stages"), read from one
  // archived capture per year; the Thursday Gathering is not a festival day.
  // Electric Forest's own "Artist Schedule" (set-times.php, All Days view):
  // every day of the festival on one 15-minute grid, Thursday to Sunday.
  "electric-forest-2012": { festivalId: "electric-forest", name: "Electric Forest 2012", year: 2012,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_sources",
    dates: [["2012-06-28", "Thursday"], ["2012-06-29", "Friday"], ["2012-06-30", "Saturday"], ["2012-07-01", "Sunday"]] },
  "electric-forest-2013": { festivalId: "electric-forest", name: "Electric Forest 2013", year: 2013,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_sources",
    dates: [["2013-06-27", "Thursday"], ["2013-06-28", "Friday"], ["2013-06-29", "Saturday"], ["2013-06-30", "Sunday"]] },
  // 2014 and 2015 read from the festival's own Scheduler (format
  // "ef-scheduler"): one row per stage, each set a block on a minute scale.
  "electric-forest-2014": { festivalId: "electric-forest", name: "Electric Forest 2014", year: 2014,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_sources",
    dates: [["2014-06-26", "Thursday"], ["2014-06-27", "Friday"], ["2014-06-28", "Saturday"], ["2014-06-29", "Sunday"]] },
  "electric-forest-2015": { festivalId: "electric-forest", name: "Electric Forest 2015", year: 2015,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_sources",
    dates: [["2015-06-25", "Thursday"], ["2015-06-26", "Friday"], ["2015-06-27", "Saturday"], ["2015-06-28", "Sunday"]] },
  // 2011 and 2016: the schedules survive only as graphics, so these come from
  // the festival's own lineup page (ef-lineup.mjs, extract-ef-lineup.mjs,
  // format "ef-lineup"): every billed act, with no day, stage or time.
  // 2011's title prints its run; 2016's dates are the census's dated run.
  "electric-forest-2011": { festivalId: "electric-forest", name: "Electric Forest 2011", year: 2011,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_lineup_html", undated: true,
    dates: [["2011-06-30", "Thursday"], ["2011-07-01", "Friday"], ["2011-07-02", "Saturday"], ["2011-07-03", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The festival's own lineup page printed no days and no stages, so this is who was billed, as that page listed them the day after the festival, not when or where each act played.",
      source: "https://web.archive.org/web/20110704150422/http://electricforestfestival.com/lineup/artists" }] },
  "electric-forest-2016": { festivalId: "electric-forest", name: "Electric Forest 2016", year: 2016,
    timezone: "America/Detroit", rolloverHour: 6, method: "official_lineup_html", undated: true,
    dates: [["2016-06-23", "Thursday"], ["2016-06-24", "Friday"], ["2016-06-25", "Saturday"], ["2016-06-26", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The festival's own lineup page printed no days and no stages, so this is who was billed, as that page listed them three weeks after the festival, not when or where each act played.",
      source: "https://web.archive.org/web/20160715174507/http://www.electricforestfestival.com/experience/lineup/" }] },
  // Coachella's own lineup page (coachella.com/lineup/): one card per act
  // with each set's date, start and stage, and no end time, so every set is
  // open-ended. 2016's page prints both weekends; 2014's and 2015's print
  // one weekend per view (?weekend=1, ?weekend=2; the default view is the
  // weekend the site last showed).
  // 2012's page prints each act's sets in a hidden overlay (format
  // "coachella-overlays"), start times only.
  "coachella-2012": { festivalId: "coachella", name: "Coachella 2012", year: 2012,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2012-04-13", "Friday"], ["2012-04-14", "Saturday"], ["2012-04-15", "Sunday"], ["2012-04-20", "Friday"], ["2012-04-21", "Saturday"], ["2012-04-22", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "coachella-2014": { festivalId: "coachella", name: "Coachella 2014", year: 2014,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2014-04-11", "Friday"], ["2014-04-12", "Saturday"], ["2014-04-13", "Sunday"], ["2014-04-18", "Friday"], ["2014-04-19", "Saturday"], ["2014-04-20", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS,
    // Not every stage: review of merged #440 (2026-11-12) found these on the
    // official set-times page but not imported. Label first, data later.
    coverage: { asOf: "2026-11-12", missing: [{ stage: "Heineken House", days: [1, 2, 3, 4, 5, 6], when: "both weekends" }, { stage: "Do Lab", days: [1, 2, 3], when: "Weekend 1" }] } },
  "coachella-2015": { festivalId: "coachella", name: "Coachella 2015", year: 2015,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2015-04-10", "Friday"], ["2015-04-11", "Saturday"], ["2015-04-12", "Sunday"], ["2015-04-17", "Friday"], ["2015-04-18", "Saturday"], ["2015-04-19", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS,
    // Not every stage: review of merged #440 (2026-11-12) found these on the
    // official set-times page but not imported. Label first, data later.
    coverage: { asOf: "2026-11-12", missing: [{ stage: "Heineken House", days: [1, 2, 3, 4, 5, 6], when: "both weekends" }] } },
  "coachella-2016": { festivalId: "coachella", name: "Coachella 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2016-04-15", "Friday"], ["2016-04-16", "Saturday"], ["2016-04-17", "Sunday"], ["2016-04-22", "Friday"], ["2016-04-23", "Saturday"], ["2016-04-24", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS,
    // Not every stage: review of merged #440 (2026-11-12) found these on the
    // official set-times page but not imported. Label first, data later.
    coverage: { asOf: "2026-11-12", missing: [{ stage: "Heineken House", days: [1, 2, 3, 4, 5, 6], when: "both weekends" }] } },
  // 2017's page holds the lineup as data (format "coachella-data"): start and
  // end where it has them; a set with no end is open-ended.
  "coachella-2017": { festivalId: "coachella", name: "Coachella 2017", year: 2017,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2017-04-14", "Friday"], ["2017-04-15", "Saturday"], ["2017-04-16", "Sunday"], ["2017-04-21", "Friday"], ["2017-04-22", "Saturday"], ["2017-04-23", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // 2010: one official set-times graphic per day on coachella.com/event/set-times
  // (coachella.com/images/2010fri.jpg …). Each graphic prints its day and date.
  // Five stages; one weekend.
  "coachella-2010": { festivalId: "coachella", name: "Coachella 2010", year: 2010,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2010-04-16", "Friday"], ["2010-04-17", "Saturday"], ["2010-04-18", "Sunday"]] },
  // 2011: one official set-times graphic per day on coachella.com/event/set-times
  // (coachella.com/images/ie6/800fri.jpg …). Six stages with the Oasis Dome; one
  // weekend. The graphics print no date; the official poster does. Do LaB and
  // the Heineken Dome were page text, not a graphic, and are not read.
  "coachella-2011": { festivalId: "coachella", name: "Coachella 2011", year: 2011,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2011-04-15", "Friday"], ["2011-04-16", "Saturday"], ["2011-04-17", "Sunday"]] },
  // 2022: one official set-times graphic per day on coachella.com/schedule
  // (media-prd.coachella.com), Weekend 1 then Weekend 2. Seven stages; Do
  // LaB is not on the grids.
  "coachella-2022": { festivalId: "coachella", name: "Coachella 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2022-04-15", "Friday"], ["2022-04-16", "Saturday"], ["2022-04-17", "Sunday"], ["2022-04-22", "Friday"], ["2022-04-23", "Saturday"], ["2022-04-24", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // 2023: one official set-times graphic per day on coachella.com/schedule
  // (coachella.com/coachella-2023/images/), Weekend 1 then Weekend 2. Seven
  // stages; Do LaB and Despacio ("all weekend long") carry no timed grid.
  "coachella-2023": { festivalId: "coachella", name: "Coachella 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2023-04-14", "Friday"], ["2023-04-15", "Saturday"], ["2023-04-16", "Sunday"], ["2023-04-21", "Friday"], ["2023-04-22", "Saturday"], ["2023-04-23", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // 2024: one official set-times graphic per day on coachella.com/schedule
  // (media-prd.coachella.com), Weekend 1 then Weekend 2. Eight stages: Quasar
  // joins the seven.
  "coachella-2024": { festivalId: "coachella", name: "Coachella 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2024-04-12", "Friday"], ["2024-04-13", "Saturday"], ["2024-04-14", "Sunday"], ["2024-04-19", "Friday"], ["2024-04-20", "Saturday"], ["2024-04-21", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // 2025: one official set-times graphic per day, embedded by
  // coachella.com/schedule from AEG's blob store (aegwebprod, folder
  // content/coachella2025/), Weekend 1 then Weekend 2. Eight stages, as in 2024.
  "coachella-2025": { festivalId: "coachella", name: "Coachella 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2025-04-11", "Friday"], ["2025-04-12", "Saturday"], ["2025-04-13", "Sunday"], ["2025-04-18", "Friday"], ["2025-04-19", "Saturday"], ["2025-04-20", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // 2026: as 2025, folder content/coachella-2026/. The lineup check reads
  // the lineup app coachella.com/lineup embeds (check-insomniac-lineup.mjs).
  "coachella-2026": { festivalId: "coachella", name: "Coachella 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_image_transcription",
    dates: [["2026-04-10", "Friday"], ["2026-04-11", "Saturday"], ["2026-04-12", "Sunday"], ["2026-04-17", "Friday"], ["2026-04-18", "Saturday"], ["2026-04-19", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // Tomorrowland 2013-2016: the official tomorrowland.com day timetables (a
  // Drupal page per day, format "tml-drupal", tml-drupal-schedule.mjs), each
  // captured after the festival. The page names each stage by its host that
  // day ("Q-dance", "Woody Weekend"), which is how the stages are kept. Times
  // are 24-hour and every slot's width and gap on the page's own hour axis
  // must agree with its printed range. 2014 ran two weekends.
  // Tomorrowland 2010 to 2012: the festival's own line-up page per day
  // (tomorrowland.be, format "tml-cms", tml-cms-schedule.mjs), each captured
  // after the festival. Every stage prints its sets with a 24-hour range; the
  // day is the page's own tab ("Saturday 24 july"), no year. 2010 ran two days.
  "tomorrowland-2010": { festivalId: "tomorrowland", name: "Tomorrowland 2010", year: 2010,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2010-07-24", "Saturday"], ["2010-07-25", "Sunday"]] },
  "tomorrowland-2011": { festivalId: "tomorrowland", name: "Tomorrowland 2011", year: 2011,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2011-07-22", "Friday"], ["2011-07-23", "Saturday"], ["2011-07-24", "Sunday"]] },
  "tomorrowland-2012": { festivalId: "tomorrowland", name: "Tomorrowland 2012", year: 2012,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2012-07-27", "Friday"], ["2012-07-28", "Saturday"], ["2012-07-29", "Sunday"]] },
  "tomorrowland-2013": { festivalId: "tomorrowland", name: "Tomorrowland 2013", year: 2013,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2013-07-26", "Friday"], ["2013-07-27", "Saturday"], ["2013-07-28", "Sunday"]] },
  "tomorrowland-2014": { festivalId: "tomorrowland", name: "Tomorrowland 2014", year: 2014,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2014-07-18", "Friday"], ["2014-07-19", "Saturday"], ["2014-07-20", "Sunday"], ["2014-07-25", "Friday"], ["2014-07-26", "Saturday"], ["2014-07-27", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "tomorrowland-2015": { festivalId: "tomorrowland", name: "Tomorrowland 2015", year: 2015,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2015-07-24", "Friday"], ["2015-07-25", "Saturday"], ["2015-07-26", "Sunday"]] },
  "tomorrowland-2016": { festivalId: "tomorrowland", name: "Tomorrowland 2016", year: 2016,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2016-07-22", "Friday"], ["2016-07-23", "Saturday"], ["2016-07-24", "Sunday"]] },
  "tomorrowland-2017": { festivalId: "tomorrowland", name: "Tomorrowland 2017", year: 2017,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2017-07-21", "Friday"], ["2017-07-22", "Saturday"], ["2017-07-23", "Sunday"], ["2017-07-28", "Friday"], ["2017-07-29", "Saturday"], ["2017-07-30", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "tomorrowland-2018": { festivalId: "tomorrowland", name: "Tomorrowland 2018", year: 2018,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2018-07-20", "Friday"], ["2018-07-21", "Saturday"], ["2018-07-22", "Sunday"], ["2018-07-27", "Friday"], ["2018-07-28", "Saturday"], ["2018-07-29", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "tomorrowland-2019": { festivalId: "tomorrowland", name: "Tomorrowland 2019", year: 2019,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2019-07-19", "Friday"], ["2019-07-20", "Saturday"], ["2019-07-21", "Sunday"], ["2019-07-26", "Friday"], ["2019-07-27", "Saturday"], ["2019-07-28", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "tomorrowland-2022": { festivalId: "tomorrowland", name: "Tomorrowland 2022", year: 2022,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2022-07-15", "Friday"], ["2022-07-16", "Saturday"], ["2022-07-17", "Sunday"], ["2022-07-22", "Friday"], ["2022-07-23", "Saturday"], ["2022-07-24", "Sunday"], ["2022-07-29", "Friday"], ["2022-07-30", "Saturday"], ["2022-07-31", "Sunday"]],
    dayLabels: TML_THREE_WEEKEND_LABELS },
  // The day timetables of 2024 were never archived. The festival's own
  // lineup page was (extract-tml-lineup.mjs): who played each stage on each of
  // the six days, as printed in May 2024, with no times.
  "tomorrowland-2024": { festivalId: "tomorrowland", name: "Tomorrowland 2024", year: 2024,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2024-07-19", "Friday"], ["2024-07-20", "Saturday"], ["2024-07-21", "Sunday"], ["2024-07-26", "Friday"], ["2024-07-27", "Saturday"], ["2024-07-28", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS,
    notes: [{ asOf: "2026-11-19", text: "The lineup as the festival's own page printed it on 13 May 2024, two months before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20240513185007/https://www.tomorrowland.com/en/festival/line-up/stages/friday-19-july-2024" }] },
  // Time Warp Germany (Mannheim, Maimarkthalle): the festival's own lineup
  // page for each edition (timewarp-lineup.mjs, extract-timewarp-lineup.mjs),
  // which lists who plays each night A-Z with no stage and no time. Until 2020
  // and in 2023, 2025 it was one night (Saturday into Sunday; 2015's was Easter
  // Sunday into Monday); 2021, 2022 and 2024 ran two. The 2014-2018 page prints
  // the night only until it has happened, so those lineups are as printed
  // shortly before it. 2020 was canceled (COVID); no archived lineup page
  // of 2010 or 2011 was found.
  "time-warp-2012": { festivalId: "time-warp", name: "Time Warp Germany 2012", year: 2012,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2012-03-31", "Saturday"]] },
  "time-warp-2013": { festivalId: "time-warp", name: "Time Warp Germany 2013", year: 2013,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2013-04-06", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 3 April 2013, three days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20130403040651/http://www.time-warp.de/mannheim/line-up/index_eng.html" }] },
  "time-warp-2014": { festivalId: "time-warp", name: "Time Warp Germany 2014", year: 2014,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2014-04-05", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 3 April 2014, two days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20140403223236/http://www.time-warp.de/germany/line-up/index_ger.html" }] },
  "time-warp-2015": { festivalId: "time-warp", name: "Time Warp Germany 2015", year: 2015,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-04-05", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 3 April 2015, two days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20150403145418/http://www.time-warp.de/germany/line-up/index_eng.html" }] },
  "time-warp-2016": { festivalId: "time-warp", name: "Time Warp Germany 2016", year: 2016,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2016-04-02", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 16 March 2016, 17 days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20160316151418/http://www.time-warp.de/germany/line-up/index_eng.html" }] },
  "time-warp-2017": { festivalId: "time-warp", name: "Time Warp Germany 2017", year: 2017,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2017-04-01", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 3 March 2017, four weeks before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20170303114714/http://www.time-warp.de/germany/line-up?utm_source=e_mail&utm_medium=newsletter&utm_campaign=lineup1" }] },
  "time-warp-2018": { festivalId: "time-warp", name: "Time Warp Germany 2018", year: 2018,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2018-04-07", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 4 April 2018, three days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20180404200905/http://www.time-warp.de/germany/line-up/index_eng.html" }] },
  "time-warp-2019": { festivalId: "time-warp", name: "Time Warp Germany 2019", year: 2019,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2019-04-06", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 31 March 2019, six days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20190331170135/https://www.time-warp.de/germany/lineup/index_eng.html" }] },
  // 2021: the autumn "Two Days / One Stage" edition, after the spring date
  // was postponed (COVID).
  "time-warp-2021": { festivalId: "time-warp", name: "Time Warp Germany 2021", year: 2021,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2021-10-29", "Friday"], ["2021-10-30", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 25 October 2021, four days before the festival. Late changes after that day are not shown.",
      source: "https://web.archive.org/web/20211025163116/https://www.time-warp.de/21/lineup" }] },
  // 2022: the autumn "Two Days | Two Stages" edition (the April date was
  // called off for COVID). Its lineup survives only in a Feb 2023 capture of
  // its own /22/lineup address.
  "time-warp-2022": { festivalId: "time-warp", name: "Time Warp Germany 2022", year: 2022,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-10-28", "Friday"], ["2022-10-29", "Saturday"]] },
  "time-warp-2023": { festivalId: "time-warp", name: "Time Warp Germany 2023", year: 2023,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2023-04-01", "Saturday"]] },
  "time-warp-2024": { festivalId: "time-warp", name: "Time Warp Germany 2024", year: 2024,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2024-04-05", "Friday"], ["2024-04-06", "Saturday"]] },
  "time-warp-2025": { festivalId: "time-warp", name: "Time Warp Germany 2025", year: 2025,
    timezone: "Europe/Berlin", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2025-04-05", "Saturday"]] },
  // Awakenings Festival 2010-2012 (one Saturday at Spaarnwoude): the
  // festival's own party page on its old site (awakenings-lineup.mjs,
  // extract-awakenings-lineup.mjs), which prints the date and lists every
  // set under its area tab ("C", "W (air)"). From 2013 the lineup was loaded
  // by script and never archived; from 2016 the site is awakenings.com.
  "awakenings-2010": { festivalId: "awakenings", name: "Awakenings Festival 2010", year: 2010,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2010-06-26", "Saturday"]] },
  "awakenings-2011": { festivalId: "awakenings", name: "Awakenings Festival 2011", year: 2011,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2011-06-25", "Saturday"]] },
  "awakenings-2012": { festivalId: "awakenings", name: "Awakenings Festival 2012", year: 2012,
    timezone: "Europe/Amsterdam", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2012-06-30", "Saturday"]] },
  // Creamfields 2017-2019 and 2021 (Daresbury, Thursday to Sunday): the
  // festival's own /artists page (creamfields-artists.mjs,
  // extract-creamfields.mjs), which lists every act with the weekdays it
  // plays and, where it pairs them, its stage. The page prints weekdays
  // only; the dates are the run the census's dated post-event report gives
  // for that year, and the page's four weekdays must be that run's.
  "creamfields-2017": { festivalId: "creamfields", name: "Creamfields 2017", year: 2017,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2017-08-24", "Thursday"], ["2017-08-25", "Friday"], ["2017-08-26", "Saturday"], ["2017-08-27", "Sunday"]] },
  "creamfields-2018": { festivalId: "creamfields", name: "Creamfields 2018", year: 2018,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2018-08-23", "Thursday"], ["2018-08-24", "Friday"], ["2018-08-25", "Saturday"], ["2018-08-26", "Sunday"]] },
  "creamfields-2019": { festivalId: "creamfields", name: "Creamfields 2019", year: 2019,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2019-08-22", "Thursday"], ["2019-08-23", "Friday"], ["2019-08-24", "Saturday"], ["2019-08-25", "Sunday"]] },
  "creamfields-2021": { festivalId: "creamfields", name: "Creamfields 2021", year: 2021,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2021-08-26", "Thursday"], ["2021-08-27", "Friday"], ["2021-08-28", "Saturday"], ["2021-08-29", "Sunday"]] },
  // From 2022 the site's own /lineup/ page (creamfields-lineup.mjs,
  // extract-creamfields-lineup.mjs) lists each day's stages and who plays
  // them. 2022 prints weekdays only, dated like 2017-2021 by the census; from
  // 2024 each day also prints its date, which must be the census's too. No
  // capture of 2023's page was taken near the festival.
  "creamfields-2022": { festivalId: "creamfields", name: "Creamfields 2022", year: 2022,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-08-25", "Thursday"], ["2022-08-26", "Friday"], ["2022-08-27", "Saturday"], ["2022-08-28", "Sunday"]] },
  "creamfields-2024": { festivalId: "creamfields", name: "Creamfields 2024", year: 2024,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2024-08-22", "Thursday"], ["2024-08-23", "Friday"], ["2024-08-24", "Saturday"], ["2024-08-25", "Sunday"]] },
  "creamfields-2025": { festivalId: "creamfields", name: "Creamfields 2025", year: 2025,
    timezone: "Europe/London", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2025-08-21", "Thursday"], ["2025-08-22", "Friday"], ["2025-08-23", "Saturday"], ["2025-08-24", "Sunday"]],
    notes: [{ asOf: "2026-11-25", text: "The lineup as the festival's own page printed it the day after the festival. Five stage lists (Arc and APEX on Friday, APEX on Sunday, drip Hospitality on Friday and Saturday) ended \"+ more\" and were never completed, so some acts on those stages are not shown.",
      source: "https://web.archive.org/web/20250825010416/https://creamfields.com/lineup/" }] },
  // Lollapalooza Brasil 2014-2019 (São Paulo): the festival's own lineup
  // pages on lollapaloozabr.com (lollabr-lineup.mjs,
  // extract-lollabr-lineup.mjs), each read from the last capture taken before
  // or during the festival. 2014-2016 list each day's acts under the site's
  // dated header; 2017 and 2019 are the C3 schedule grid, which also names
  // each act's stage (its printed times are not kept); 2018 is the
  // interactive lineup's cards, one day title per act. Nothing names a stage
  // in 2014-2016 or 2018.
  "lollapalooza-brasil-2014": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2014", year: 2014,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2014-04-05", "Saturday"], ["2014-04-06", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 27 February 2014, five weeks before the festival. Changes after that day are not shown.",
      source: "https://web.archive.org/web/20140227001309/http://www.lollapaloozabr.com/2014-line-up-por-dia" }] },
  "lollapalooza-brasil-2015": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2015", year: 2015,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-03-28", "Saturday"], ["2015-03-29", "Sunday"]] },
  "lollapalooza-brasil-2016": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2016", year: 2016,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2016-03-12", "Saturday"], ["2016-03-13", "Sunday"]] },
  "lollapalooza-brasil-2017": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2017", year: 2017,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2017-03-25", "Saturday"], ["2017-03-26", "Sunday"]] },
  "lollapalooza-brasil-2018": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2018", year: 2018,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2018-03-23", "Friday"], ["2018-03-24", "Saturday"], ["2018-03-25", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 1 February 2018, seven weeks before the festival. Changes after that day are not shown.",
      source: "https://web.archive.org/web/20180201215248/https://www.lollapaloozabr.com/lineup/2018-interativo/" }] },
  "lollapalooza-brasil-2019": { festivalId: "lollapalooza-brasil", name: "Lollapalooza Brasil 2019", year: 2019,
    timezone: "America/Sao_Paulo", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2019-04-05", "Friday"], ["2019-04-06", "Saturday"], ["2019-04-07", "Sunday"]] },
  // Lollapalooza Chile 2014-2016 (Parque O'Higgins, Santiago) and
  // Lollapalooza Argentina 2015-2016 (Hipódromo de San Isidro): the
  // festivals' own day-by-day lineup pages on lollapaloozacl.com and
  // lollapaloozaar.com, the same template as Brasil's (lollabr-lineup.mjs,
  // extract-lollabr-lineup.mjs), each read from the last capture taken before
  // or during the festival. The site header (or the title) prints the run with
  // its year; each list is headed by its day. Only Chile 2016 names a stage:
  // a Kidzapalooza list under each day.
  "lollapalooza-chile-2014": { festivalId: "lollapalooza-chile", name: "Lollapalooza Chile 2014", year: 2014,
    timezone: "America/Santiago", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2014-03-29", "Saturday"], ["2014-03-30", "Sunday"]] },
  "lollapalooza-chile-2015": { festivalId: "lollapalooza-chile", name: "Lollapalooza Chile 2015", year: 2015,
    timezone: "America/Santiago", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-03-14", "Saturday"], ["2015-03-15", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own page printed it on 14 February 2015, four weeks before the festival. Changes after that day are not shown.",
      source: "https://web.archive.org/web/20150214040606/http://www.lollapaloozacl.com/lineupdiario2015" }] },
  "lollapalooza-chile-2016": { festivalId: "lollapalooza-chile", name: "Lollapalooza Chile 2016", year: 2016,
    timezone: "America/Santiago", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2016-03-19", "Saturday"], ["2016-03-20", "Sunday"]] },
  "lollapalooza-argentina-2015": { festivalId: "lollapalooza-argentina", name: "Lollapalooza Argentina 2015", year: 2015,
    timezone: "America/Argentina/Buenos_Aires", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-03-21", "Saturday"], ["2015-03-22", "Sunday"]] },
  "lollapalooza-argentina-2016": { festivalId: "lollapalooza-argentina", name: "Lollapalooza Argentina 2016", year: 2016,
    timezone: "America/Argentina/Buenos_Aires", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2016-03-18", "Friday"], ["2016-03-19", "Saturday"]] },
  // Ultra Europe 2013 (Poljud Stadium, Split): the festival's own /artists/
  // page (ultra-europe-artists.mjs, extract-ultra-europe.mjs) lists each act
  // with its numbered day and stage. The page's countdown opens on the first
  // day; the dates are the census's dated run. The page's Day 3 is Ultra
  // Beach on Hvar, a separate event, and is not a day of this edition.
  "ultra-europe-2013": { festivalId: "ultra-europe", name: "Ultra Europe 2013", year: 2013,
    timezone: "Europe/Zagreb", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2013-07-12", "Friday"], ["2013-07-13", "Saturday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own Artists page printed it a week after the festival: the acts it featured, each with its day and stage, not every act that played. Its third day, Ultra Beach on Hvar, was a separate event and is not listed.",
      source: "https://web.archive.org/web/20130720070946/http://ultraeurope.com:80/artists/" }] },
  // UNTOLD 2024 and 2025 (Cluj-Napoca, Thursday to Sunday): the festival's
  // own /artists page (untold-artists.mjs, extract-untold.mjs), whose
  // embedded data lists every performance with its festival day's date, a
  // numbered day label and its stage. The page's dates must be the census's
  // dated run. Earlier years' pages load their lineup by script.
  "untold-2024": { festivalId: "untold", name: "Untold 2024", year: 2024,
    timezone: "Europe/Bucharest", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2024-08-08", "Thursday"], ["2024-08-09", "Friday"], ["2024-08-10", "Saturday"], ["2024-08-11", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own Artists page printed it on 4 August 2024, four days before the festival. Changes after that day are not shown.",
      source: "https://web.archive.org/web/20240804135444/https://untold.com/artists" }] },
  "untold-2025": { festivalId: "untold", name: "Untold 2025", year: 2025,
    timezone: "Europe/Bucharest", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2025-08-07", "Thursday"], ["2025-08-08", "Friday"], ["2025-08-09", "Saturday"], ["2025-08-10", "Sunday"]],
    notes: [{ asOf: "2026-11-27", text: "The lineup as the festival's own Artists page printed it on 25 July 2025, thirteen days before the festival. Changes after that day are not shown.",
      source: "https://web.archive.org/web/20250725172515/https://untold.com/artists" }] },
  // BottleRock Napa Valley 2015, 2017 and 2022 (Napa Valley Expo, Friday to
  // Sunday): the festival's own Artists page (bottlerock-artists.mjs,
  // extract-bottlerock.mjs), which lists every act under the weekday filter
  // of the day it plays, and no stage. The page prints weekdays (in 2015
  // with the day of the month); the dates are the run the census's dated
  // post-event report gives for that year, and any run the page prints for
  // the year (2015's footer, 2017's description) must be the same.
  "bottlerock-2015": { festivalId: "bottlerock", name: "BottleRock Napa Valley 2015", year: 2015,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-05-29", "Friday"], ["2015-05-30", "Saturday"], ["2015-05-31", "Sunday"]] },
  "bottlerock-2017": { festivalId: "bottlerock", name: "BottleRock Napa Valley 2017", year: 2017,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2017-05-26", "Friday"], ["2017-05-27", "Saturday"], ["2017-05-28", "Sunday"]] },
  "bottlerock-2022": { festivalId: "bottlerock", name: "BottleRock Napa Valley 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-05-27", "Friday"], ["2022-05-28", "Saturday"], ["2022-05-29", "Sunday"]] },
  "tomorrowland-2023": { festivalId: "tomorrowland", name: "Tomorrowland 2023", year: 2023,
    timezone: "Europe/Brussels", rolloverHour: 6, method: "official_sources", dates: [["2023-07-21", "Friday"], ["2023-07-22", "Saturday"], ["2023-07-23", "Sunday"], ["2023-07-28", "Friday"], ["2023-07-29", "Saturday"], ["2023-07-30", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  // Escape: no single archived source covers most years. Each day lists its
  // sources (an archived official page, or an official graphic re-hosted by
  // the festival's X account or EDM Identity, ruling A) in ledger/<id>.json.
  "escape-halloween-2017": { festivalId: "escape-halloween", name: "Escape Halloween 2017", year: 2017,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2017-10-27", "Friday"], ["2017-10-28", "Saturday"]] },
  "escape-halloween-2019": { festivalId: "escape-halloween", name: "Escape Halloween 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-10-25", "Friday"], ["2019-10-26", "Saturday"]] },
  "escape-halloween-2021": { festivalId: "escape-halloween", name: "Escape Halloween 2021", year: 2021,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2021-10-29", "Friday"], ["2021-10-30", "Saturday"]] },
  "escape-halloween-2022": { festivalId: "escape-halloween", name: "Escape Halloween 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2022-10-28", "Friday"], ["2022-10-29", "Saturday"]] },
  "escape-halloween-2024": { festivalId: "escape-halloween", name: "Escape Halloween 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2024-10-25", "Friday"], ["2024-10-26", "Saturday"]] },
  "escape-halloween-2025": { festivalId: "escape-halloween", name: "Escape Halloween 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2025-10-31", "Friday"], ["2025-11-01", "Saturday"]] },
  "edc-orlando-2017": { festivalId: "edc-orlando", name: "EDC Orlando 2017", year: 2017,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2017-11-10", "Friday"], ["2017-11-11", "Saturday"]] },
  "edc-orlando-2019": { festivalId: "edc-orlando", name: "EDC Orlando 2019", year: 2019,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2019-11-08", "Friday"], ["2019-11-09", "Saturday"], ["2019-11-10", "Sunday"]] },
  "edc-orlando-2021": { festivalId: "edc-orlando", name: "EDC Orlando 2021", year: 2021,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2021-11-12", "Friday"], ["2021-11-13", "Saturday"], ["2021-11-14", "Sunday"]] },
  "edc-orlando-2022": { festivalId: "edc-orlando", name: "EDC Orlando 2022", year: 2022,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2022-11-11", "Friday"], ["2022-11-12", "Saturday"], ["2022-11-13", "Sunday"]] },
  "edc-orlando-2023": { festivalId: "edc-orlando", name: "EDC Orlando 2023", year: 2023,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2023-11-10", "Friday"], ["2023-11-11", "Saturday"], ["2023-11-12", "Sunday"]] },
  "edc-orlando-2024": { festivalId: "edc-orlando", name: "EDC Orlando 2024", year: 2024,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2024-11-08", "Friday"], ["2024-11-09", "Saturday"], ["2024-11-10", "Sunday"]] },
  "edc-orlando-2025": { festivalId: "edc-orlando", name: "EDC Orlando 2025", year: 2025,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2025-11-07", "Friday"], ["2025-11-08", "Saturday"], ["2025-11-09", "Sunday"]] },
  "nocturnal-wonderland-2017": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2017", year: 2017,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2017-09-15", "Friday"], ["2017-09-16", "Saturday"]] },
  "nocturnal-wonderland-2018": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2018", year: 2018,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2018-09-14", "Friday"], ["2018-09-15", "Saturday"]] },
  "nocturnal-wonderland-2019": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-09-14", "Saturday"], ["2019-09-15", "Sunday"]] },
  "nocturnal-wonderland-2021": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2021", year: 2021,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2021-09-18", "Saturday"], ["2021-09-19", "Sunday"]] },
  "nocturnal-wonderland-2022": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2022-09-17", "Saturday"], ["2022-09-18", "Sunday"]] },
  "nocturnal-wonderland-2024": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2024-09-14", "Saturday"], ["2024-09-15", "Sunday"]],
    // Announced, scheduled, then canceled before it opened (the Line Fire). The
    // rows stay as the archive printed them; the library and the artist
    // registry skip a canceled edition, so no one is credited with a set that
    // never happened. Two dated sources, each published before the first day.
    status: "canceled",
    canceled: { announced: "2024-09-11", reason: "Canceled before it opened because of the Line Fire near the venue.",
      sources: [
        { publisher: "Moon Lvnding", published: "2024-09-11", fetched: "2026-11-06",
          url: "https://moonlvnding.com/featured/breaking-nocturnal-wonderland-2024-canceled-as-wildfires-threaten-venue/" },
        { publisher: "Billboard", published: "2024-09-12", fetched: "2026-11-06",
          url: "https://www.billboard.com/pro/nocturnal-wonderland-2024-canceled-southern-california-wildfires/" }] } },  "dreamstate-socal-2016": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2016-11-25", "Friday"], ["2016-11-26", "Saturday"]] },
  "dreamstate-socal-2019": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-11-22", "Friday"], ["2019-11-23", "Saturday"]] },
  "dreamstate-socal-2023": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2023-11-17", "Friday"], ["2023-11-18", "Saturday"]] },
  "dreamstate-socal-2024": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2024-11-22", "Friday"], ["2024-11-23", "Saturday"]] },
  "dreamstate-socal-2025": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2025-11-21", "Friday"], ["2025-11-22", "Saturday"]] },
  // Lineup only: these editions' set-times pages were never archived, so the
  // library carries their official lineup page (billing, and the day and
  // stage it printed) and no times (extract-insomniac-lineup.mjs).
  "nocturnal-wonderland-2025": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2025-09-13", "Saturday"], ["2025-09-14", "Sunday"]] },
  "beyond-wonderland-socal-2025": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2025", year: 2025,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2025-03-28", "Friday"], ["2025-03-29", "Saturday"]] },
  "beyond-wonderland-socal-2022": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-03-25", "Friday"], ["2022-03-26", "Saturday"]] },
  "beyond-wonderland-socal-2024": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2024-03-22", "Friday"], ["2024-03-23", "Saturday"]] },
  "nocturnal-wonderland-2023": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2023-09-16", "Saturday"], ["2023-09-17", "Sunday"]] },
  // HARD Summer 2012: the festival's own home page (hardfest.com/hardsummer/,
  // format "hard-wp", hard-wp-schedule.mjs), captured after the festival. It
  // draws both days as a grid, one column per stage, each set a block with a
  // range that prints no am or pm; the dates are the run the page's own
  // essential info prints ("Friday, August 3rd & Saturday, August 4th, 2012").
  "hard-summer-2012": { festivalId: "hard-summer", name: "HARD Summer 2012", year: 2012,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2012-08-03", "Friday"], ["2012-08-04", "Saturday"]] },
  "hard-summer-2018": { festivalId: "hard-summer", name: "HARD Summer 2018", year: 2018,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2018-08-04", "Saturday"], ["2018-08-05", "Sunday"]] },
  "hard-summer-2019": { festivalId: "hard-summer", name: "HARD Summer 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-08-03", "Saturday"], ["2019-08-04", "Sunday"]] },
  "hard-summer-2022": { festivalId: "hard-summer", name: "HARD Summer 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-07-29", "Friday"], ["2022-07-30", "Saturday"], ["2022-07-31", "Sunday"]] },
  "hard-summer-2023": { festivalId: "hard-summer", name: "HARD Summer 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2023-08-05", "Saturday"], ["2023-08-06", "Sunday"]] },
  "hard-summer-2024": { festivalId: "hard-summer", name: "HARD Summer 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2024-08-03", "Saturday"], ["2024-08-04", "Sunday"]] },
  "escape-halloween-2023": { festivalId: "escape-halloween", name: "Escape Halloween 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2023-10-27", "Friday"], ["2023-10-28", "Saturday"]] },
  "edc-las-vegas-2019": { festivalId: "edc-lv", name: "EDC Las Vegas 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2019-05-17", "Friday"], ["2019-05-18", "Saturday"], ["2019-05-19", "Sunday"]] },
  "edc-las-vegas-2021": { festivalId: "edc-lv", name: "EDC Las Vegas 2021", year: 2021,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2021-10-22", "Friday"], ["2021-10-23", "Saturday"], ["2021-10-24", "Sunday"]] },
  "edc-las-vegas-2023": { festivalId: "edc-lv", name: "EDC Las Vegas 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2023-05-19", "Friday"], ["2023-05-20", "Saturday"], ["2023-05-21", "Sunday"]] },
  "edc-orlando-2015": { festivalId: "edc-orlando", name: "EDC Orlando 2015", year: 2015,
    timezone: "America/New_York", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-11-06", "Friday"], ["2015-11-07", "Saturday"]] },
  "edc-orlando-2016": { festivalId: "edc-orlando", name: "EDC Orlando 2016", year: 2016,
    timezone: "America/New_York", rolloverHour: 6, method: "official_sources",
    dates: [["2016-11-04", "Friday"], ["2016-11-05", "Saturday"]] },
  // EDC Las Vegas 2012-2013: the festival's own music page (format
  // "insomniac-music", insomniac-music-schedule.mjs), one archived page per
  // year that prints every day by stage, captured after the festival. Each
  // day's heading prints its weekday and date with no year; the year is the
  // page's own title (2012) or description (2013). Music runs from the
  // evening to 5:30 AM, so a time before noon is the night of the day above.
  "edc-las-vegas-2012": { festivalId: "edc-lv", name: "EDC Las Vegas 2012", year: 2012,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "official_sources",
    dates: [["2012-06-08", "Friday"], ["2012-06-09", "Saturday"], ["2012-06-10", "Sunday"]] },
  "edc-las-vegas-2013": { festivalId: "edc-lv", name: "EDC Las Vegas 2013", year: 2013,
    timezone: "America/Los_Angeles", rolloverHour: 12, method: "official_sources",
    dates: [["2013-06-21", "Friday"], ["2013-06-22", "Saturday"], ["2013-06-23", "Sunday"]] },
  "edc-las-vegas-2016": { festivalId: "edc-lv", name: "EDC Las Vegas 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2016-06-17", "Friday"], ["2016-06-18", "Saturday"], ["2016-06-19", "Sunday"]] },
  "edc-las-vegas-2017": { festivalId: "edc-lv", name: "EDC Las Vegas 2017", year: 2017,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2017-06-16", "Friday"], ["2017-06-17", "Saturday"], ["2017-06-18", "Sunday"]] },
  "edc-orlando-2018": { festivalId: "edc-orlando", name: "EDC Orlando 2018", year: 2018,
    timezone: "America/New_York", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2018-11-09", "Friday"], ["2018-11-10", "Saturday"]] },
  "edc-mexico-2020": { festivalId: "edc-mexico", name: "EDC Mexico 2020", year: 2020,
    timezone: "America/Mexico_City", rolloverHour: 6, method: "official_sources",
    dates: [["2020-02-28", "Friday"], ["2020-02-29", "Saturday"], ["2020-03-01", "Sunday"]] },
  "beyond-wonderland-socal-2019": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-03-22", "Friday"], ["2019-03-23", "Saturday"]] },
  "countdown-nye-2015": { festivalId: "countdown-nye", name: "Countdown NYE 2015", year: 2015,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2015-12-31", "Thursday"]] },
  "countdown-nye-2016": { festivalId: "countdown-nye", name: "Countdown NYE 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2016-12-30", "Friday"], ["2016-12-31", "Saturday"]] },
  "countdown-nye-2019": { festivalId: "countdown-nye", name: "Countdown NYE 2019", year: 2019,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2019-12-31", "Tuesday"]] },
  "countdown-nye-2024": { festivalId: "countdown-nye", name: "Countdown NYE 2024", year: 2024,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2024-12-31", "Tuesday"]] },
  "countdown-nye-2022": { festivalId: "countdown-nye", name: "Countdown NYE 2022", year: 2022,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2022-12-30", "Friday"], ["2022-12-31", "Saturday"]] },
  "countdown-nye-2023": { festivalId: "countdown-nye", name: "Countdown NYE 2023", year: 2023,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2023-12-30", "Saturday"], ["2023-12-31", "Sunday"]] },
  "escape-halloween-2015": { festivalId: "escape-halloween", name: "Escape Halloween 2015", year: 2015,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-10-30", "Friday"], ["2015-10-31", "Saturday"]] },
  "nocturnal-wonderland-2015": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2015", year: 2015,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2015-09-04", "Friday"], ["2015-09-05", "Saturday"], ["2015-09-06", "Sunday"]] },
  "nocturnal-wonderland-2016": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_lineup_html",
    dates: [["2016-09-02", "Friday"], ["2016-09-03", "Saturday"], ["2016-09-04", "Sunday"]] },
  "beyond-wonderland-socal-2016": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2016", year: 2016,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "official_sources",
    dates: [["2016-03-18", "Friday"], ["2016-03-19", "Saturday"]] },
  "nocturnal-wonderland-2011": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2011", year: 2011,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2011-09-23", "Friday"], ["2011-09-24", "Saturday"]] },
  "beyond-wonderland-socal-2012": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2012", year: 2012,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2012-03-17", "Saturday"]] },
  "nocturnal-wonderland-2012": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2012", year: 2012,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2012-09-21", "Friday"], ["2012-09-22", "Saturday"]] },
  "nocturnal-wonderland-2013": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2013", year: 2013,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2013-09-21", "Saturday"]] },
  "beyond-wonderland-socal-2013": { festivalId: "beyond-wonderland-socal", name: "Beyond Wonderland SoCal 2013", year: 2013,
    timezone: "America/Los_Angeles", rolloverHour: 6, method: "structured_html",
    dates: [["2013-03-16", "Saturday"]] },
  // 2026 editions read from the app's own finished 2026 dataset (method
  // "live_dataset", live-dataset.mjs): `dataset` is the registry id of the
  // live festival (data/festivals/<id>.js or data.jsx) the edition is
  // derived from, row for row; extract-live-dataset.mjs writes the sheet and
  // the verify gate re-derives it from the live dataset and fails on any
  // difference. Dates, day labels and timezone are the live registry's; the
  // rollover hour is the app's own night rule (08:00).
  "edc-las-vegas-2026": { festivalId: "edc-lv", name: "EDC Las Vegas 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "edc-lv-2026",
    dates: [["2026-05-15", "Friday"], ["2026-05-16", "Saturday"], ["2026-05-17", "Sunday"]] },
  "edc-orlando-2026": { festivalId: "edc-orlando", name: "EDC Orlando 2026", year: 2026,
    timezone: "America/New_York", rolloverHour: 8, method: "live_dataset", dataset: "edc-orlando-2026",
    dates: [["2026-11-06", "Friday"], ["2026-11-07", "Saturday"], ["2026-11-08", "Sunday"]] },
  "ultra-miami-2026": { festivalId: "ultra-miami", name: "Ultra Miami 2026", year: 2026,
    timezone: "America/New_York", rolloverHour: 8, method: "live_dataset", dataset: "ultra-miami-2026",
    dates: [["2026-03-27", "Friday"], ["2026-03-28", "Saturday"], ["2026-03-29", "Sunday"]] },
  "governors-ball-2026": { festivalId: "governors-ball", name: "Governors Ball 2026", year: 2026,
    timezone: "America/New_York", rolloverHour: 8, method: "live_dataset", dataset: "governors-ball-2026",
    dates: [["2026-06-05", "Friday"], ["2026-06-06", "Saturday"], ["2026-06-07", "Sunday"]] },
  "summerfest-2026": { festivalId: "summerfest", name: "Summerfest 2026", year: 2026,
    timezone: "America/Chicago", rolloverHour: 8, method: "live_dataset", dataset: "summerfest-2026",
    dates: [["2026-06-18", "Thursday"], ["2026-06-19", "Friday"], ["2026-06-20", "Saturday"],
      ["2026-06-25", "Thursday"], ["2026-06-26", "Friday"], ["2026-06-27", "Saturday"],
      ["2026-07-02", "Thursday"], ["2026-07-03", "Friday"], ["2026-07-04", "Saturday"]],
    dayLabels: ["Weekend 1 · Thursday", "Weekend 1 · Friday", "Weekend 1 · Saturday",
      "Weekend 2 · Thursday", "Weekend 2 · Friday", "Weekend 2 · Saturday",
      "Weekend 3 · Thursday", "Weekend 3 · Friday", "Weekend 3 · Saturday"] },
  "lollapalooza-2026": { festivalId: "lollapalooza", name: "Lollapalooza 2026", year: 2026,
    timezone: "America/Chicago", rolloverHour: 8, method: "live_dataset", dataset: "lollapalooza-2026",
    dates: [["2026-07-30", "Thursday"], ["2026-07-31", "Friday"], ["2026-08-01", "Saturday"],
      ["2026-08-02", "Sunday"]] },
  "outside-lands-2026": { festivalId: "outside-lands", name: "Outside Lands 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "outside-lands-2026",
    dates: [["2026-08-07", "Friday"], ["2026-08-08", "Saturday"], ["2026-08-09", "Sunday"]] },
  "hard-summer-2026": { festivalId: "hard-summer", name: "HARD Summer 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "hard-summer-2026",
    dates: [["2026-08-01", "Saturday"], ["2026-08-02", "Sunday"]] },
  "arc-2026": { festivalId: "arc", name: "ARC Music Festival 2026", year: 2026,
    timezone: "America/Chicago", rolloverHour: 8, method: "live_dataset", dataset: "arc-2026",
    dates: [["2026-09-04", "Friday"], ["2026-09-05", "Saturday"], ["2026-09-06", "Sunday"],
      ["2026-09-07", "Monday"]] },
  "lost-lands-2026": { festivalId: "lost-lands", name: "Lost Lands 2026", year: 2026,
    timezone: "America/New_York", rolloverHour: 8, method: "live_dataset", dataset: "lost-lands-2026",
    dates: [["2026-09-16", "Wednesday"], ["2026-09-17", "Thursday"], ["2026-09-18", "Friday"],
      ["2026-09-19", "Saturday"], ["2026-09-20", "Sunday"]] },
  "nocturnal-wonderland-2026": { festivalId: "nocturnal-wonderland", name: "Nocturnal Wonderland 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "nocturnal-wonderland-2026",
    dates: [["2026-09-19", "Saturday"], ["2026-09-20", "Sunday"]] },
  "crssd-fall-2026": { festivalId: "crssd-fall", name: "CRSSD Fest Fall 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "crssd-fall-2026",
    dates: [["2026-09-26", "Saturday"], ["2026-09-27", "Sunday"]] },
  "portola-2026": { festivalId: "portola", name: "Portola 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "portola-2026",
    dates: [["2026-09-26", "Saturday"], ["2026-09-27", "Sunday"]] },
  "acl-2026": { festivalId: "acl", name: "Austin City Limits 2026", year: 2026,
    timezone: "America/Chicago", rolloverHour: 8, method: "live_dataset", dataset: "acl-2026",
    dates: [["2026-10-02", "Friday"], ["2026-10-03", "Saturday"], ["2026-10-04", "Sunday"],
      ["2026-10-09", "Friday"], ["2026-10-10", "Saturday"], ["2026-10-11", "Sunday"]],
    dayLabels: ACL_WEEKEND_LABELS },
  "iii-points-2026": { festivalId: "iii-points", name: "III Points 2026", year: 2026,
    timezone: "America/New_York", rolloverHour: 8, method: "live_dataset", dataset: "iii-points-2026",
    dates: [["2026-10-16", "Friday"], ["2026-10-17", "Saturday"]] },
  "escape-halloween-2026": { festivalId: "escape-halloween", name: "Escape Halloween 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "escape-halloween-2026",
    dates: [["2026-10-30", "Friday"], ["2026-10-31", "Saturday"]] },
  "dreamstate-socal-2026": { festivalId: "dreamstate-socal", name: "Dreamstate SoCal 2026", year: 2026,
    timezone: "America/Los_Angeles", rolloverHour: 8, method: "live_dataset", dataset: "dreamstate-socal-2026",
    dates: [["2026-11-20", "Friday"], ["2026-11-21", "Saturday"]] },
};

// Rows the official schedule prints that are NOT part of the library (founder
// rulings on #221, 2026-09-22). They are dropped at build time: stored neither
// as artists nor as events, so they cannot enter an artist's history, search
// or a count. The sheets and review manifests keep them as the audit trail of
// what was printed, and build-editions.mjs records every dropped row, with its
// reason, in ledger/<id>.json. Locked by test-historical-editions.mjs.
// A rule matches the printed billing (`test`) or the whole stage (`stage`).
// Stage rules are checked first, so every row on a dropped stage carries the
// stage's reason.
export const DROP_RULES = [
  { category: "bonus-tracks-stage", stage: /^bonus tracks$/i,
    reason: "Bonus Tracks stage: talks, activations and host sessions, not part of the historical lineup" },
  // Escape 2022 printed its silent disco as a whole stage ("DANSE MACABRE -
  // SILENT DISCO"); the Silent Disco ruling drops it as a stage too.
  { category: "operational", stage: /\bsilent disco\b/i,
    reason: "operational programming, not a billed performance" },
  // Escape 2024 printed its after-party (THE CAULDRON, 2AM-6AM) on a separate
  // "AFTER PARTY SET TIMES" graphic, after the festival's close.
  { category: "after-party", stage: /^after party\b/i,
    reason: "after-party: printed separately, after the festival's close, not part of the festival schedule" },
  { category: "operational", test: /^(fireworks|closing fireworks|(opening|closing) ceremony(:.*)?|silent disco( powered by .+)?|changeover)$/i,
    reason: "operational programming, not a billed performance" },
  // EDC Orlando's Kinetic Field prints its show between sets: intermezzos,
  // named interludes (2019 "NATURAL ENERGY", 2022 "GROW", "BLOSSOM") and the
  // closing segment. Scoped to that stage, so the same word elsewhere stays.
  { category: "show-segment", stage: /^kinetic ?field$/i,
    test: /^(intermezzo\b.*|kinetic (experience|celebration|bloom)\b.*|(natural|kinetic|industrial|spiritual) energy|grow|blossom|pollinate|closing)$/i,
    reason: "Kinetic Field show segment (an interlude, ceremony or fireworks printed between sets), not a billed performance" },
  // Ultra Miami 2016 and 2017 printed the Arcadia Spider stage show as a
  // timed row each day ("ARCADIA LANDING SHOW", 8:25 PM or 8:30 PM) on the
  // RESISTANCE (2016) and ARCADIA THE SPIDER (2017) stage. Scoped to that
  // exact billing on those two stages.
  { category: "show-segment", stage: /^(resistance|arcadia the spider)$/i, test: /^arcadia landing show$/i,
    reason: "Arcadia stage show printed between sets, not a billed performance" },
  // Electric Forest 2013 printed contest slots before their winners were
  // named ("Discovery Project Winner") and a "Secret Set".
  // UNTOLD 2024's Artists page lists a "LOCAL ARTIST" on the Main stage.
  { category: "unnamed-slot", test: /^(special guest|surprise guest|secret guest|secret set|tba|tbd|to be announced|coming soon!*|discovery project winners?|mystery headliner|local artist)$/i,
    reason: "unnamed slot: no performer was billed" },
  // UNTOLD 2025's Artists page lists three Main stage moments that name no
  // performer: two broadcasters' anniversaries and a folk interlude.
  { category: "show-segment", stage: /^main$/i, test: /^(traditional romanian moment|pro tv 30 years anniversary|digi fm 10 years)$/i,
    reason: "a Main stage show moment that names no performer (a broadcaster's anniversary, a traditional interlude), not a billed performance" },
  // A bare "Discovery Project" in a printed stage slot is the contest set
  // before its winner was named (EDC Orlando 2022, 2024). A lineup list's
  // stageless "Discovery Project" entry is left to the live lineup.
  { category: "unnamed-slot", stage: /\S/, test: /^discovery project$/i,
    reason: "unnamed slot: no performer was billed" },
];

// Stage names kept exactly as printed although a drop rule's words match them.
// In 2012 and 2013 Insomniac's lineup.php pages printed "Discovery Project" as
// a whole stage of named, billed DJs (Danny Avila, Dr. Fresch, Crizzly), not
// as an unnamed contest slot. Jake's ruling, 2026-11-10: keep the stage and
// its sets. Only the stage name is exempt: a bare "Discovery Project" billing
// is still an unnamed slot, on this stage or any other.
export const KEPT_STAGES = {
  "nocturnal-wonderland-2012": ["Discovery Project"],
  "nocturnal-wonderland-2013": ["Discovery Project"],
  "beyond-wonderland-socal-2013": ["Discovery Project"],
  // EDC Las Vegas 2013's music.php printed the same named-DJ stage.
  "edc-las-vegas-2013": ["Discovery Project"],
};

// Non-music activities (talks, bingo, drag shows, classes, food, podcast
// tapings, brand activations), billed exactly as printed. The Bonus Tracks
// stage rule already drops them where they were printed; this list keeps the
// billing itself out of an edition wherever it might reappear. Kids-stage
// acts are real billed acts and stay (including the named
// "SPECIAL GUEST: THE HAPPINESS CLUB").
export const ACTIVITIES = {
  "acl-2025": [
    "STRETCH BEFORE THE SET", "LOS TACOS DE ACL FEST", "JAPANESE BREAKFAST X SUPERMUSH", "LP GIOBBI X SUPERMUSH",
    "ANTONI POROWSKI ON FOOD & CONNECTION", "EXTRAGRAMS PRESENTS DRAG BINGO!", "CIRQUE DU SLAY: A DRAG SHOW!",
    "MIXED-TAPE: A DRAG SHOW!", "A CONVERSATION WITH LUCIUS", "MATTHEW MCCONAUGHEY X BRENÉ BROWN",
  ],
  // Printed on the official 2026 lineup list and the Beatbox set times, but a
  // class, not a set (the rule above: classes are activities).
  "beyond-wonderland-socal-2026": ["Line Dancing with The Redheaded Cowgirl"],
  "lollapalooza-2025": [
    "BOB'S DANCE SHOP", "THE BINGO-GO-GO", "THE SECOND CITY: COMEDY MIXTAPE VOL. 59",
    "KATSEYE INTERVIEW WITH DAVIS BURLESON", "HOW LONG GONE WITH THE DARE", "HOW LONG GONE WITH THE BEAR'S COREY HENDRIX",
  ],
};
// Sets the official page prints longer than 8 hours, each also drawn that
// long on the page's own hour axis, so the length is not a cross-day misread.
// Keyed by edition: "<billing>|<start>|<end>", times as the edition stores them.
export const PRINTED_LONG_SETS = {
  // Markus Schulz hosting his own stage, one slot from 13:00 to 01:00, 720
  // minutes wide on Tomorrowland's Friday 26 July 2013 timetable.
  "tomorrowland-2013": ["Markus Schulz|13:00|01:00"],
  // Skream & Friends closing the AMP, 12:30 AM to 9:00 AM (510 minutes), on
  // Shambhala's Saturday 2025 set-times page.
  "shambhala-2025": ["Skream & Friends (Ft. Sgt. Pokes, Coki, Distinct Motive & more.......)|00:30|09:00"],
  // Two art cars hosted all night, 7:00 PM to 5:30 AM (630 minutes), on EDC
  // Las Vegas 2017's Friday set-times tab (capture 20170620151156).
  "edc-las-vegas-2017": ["Desert Hearts|19:00|05:30", "Brownies & Lemonade|19:00|05:30"],
};
// Billings whose non-Latin letters are the artist's own styling, as the
// festival's structured page printed them (not OCR). Each one was read on
// the archived page; the look-alike rule in validate.mjs still applies to
// every other billing and stage.
export const PRINTED_NON_LATIN = {
  // Printed in the fan timetables in the artists' own scripts (Ukrainian, Thai).
  "primavera-sound-2025": ["Heinali & Andriana-Yaroslava Saienko present Гільдеґарда"],
  "sonar-2025": ["ญาบอยฮานอย yaboihanoi"],
  // The Cyrillic Я is the act's own styling, as the fan timetable printed it.
  "primavera-sound-2026": ["GЯEG"],
  "beyond-wonderland-socal-2026": ["Cntrl Alt DΞLΞTΞ"],
  // The Greek Λ is the act's own styling of MAGNVZ, as the fan timetable printed it.
  "defqon1-2024": ["MΛGNVZ"],
  // Read by eye on the official graphic (review/escape-halloween-2024.json).
  "escape-halloween-2024": ["DAKЯΣD"],
  // The duo's own Greek lambda, in the page's artist_data list.
  "edc-las-vegas-2016": ["Axwell Λ Ingrosso"],
  "edc-las-vegas-2017": ["Axwell Λ Ingrosso"],
  // The same lambda on Tomorrowland's own day timetables.
  "tomorrowland-2015": ["Axwell Λ Ingrosso"],
  "tomorrowland-2016": ["Axwell Λ Ingrosso"],
  // The same lambda on Creamfields' own 2018 Artists page.
  "creamfields-2018": ["Axwell Λ Ingrosso"],
  // The same lambda on Ultra's own 2017 set-times graphic, read by eye
  // (review/ultra-miami-2017.json).
  "ultra-miami-2017": ["AXWELL Λ INGROSSO"],
  // The same lambda on Governors Ball's own 2014 lineup-site grid.
  "governors-ball-2014": ["Axwell Λ Ingrosso"],
  // The trio's own Greek lambda, as Coachella's 2012 lineup page prints it.
  "coachella-2012": ["NOISIΛ"],
  // The act's own kanji, in the JSON of Sónar's 2018 timetable page.
  "sonar-2018": ["DITC 音"],
};

const ACTIVITY_REASON = "non-music Bonus Tracks activity";

// Electric Forest's schedule printed its non-music programme in the same
// stage columns as the sets: classes, workshops, talks, its own hoop troupe
// and brand experiences. Billed exactly as printed; dropped like ACTIVITIES.
export const PROGRAMME = {
  "electric-forest-2012": ["Yoga with KK Ledford wildmoonwisdom", "Hula Hoop Workshop with Luna Breeze", "African Drum Workshop",
    "Storytelling with Wally Wojak", "Electric Forest Hoop Troupe Showcase", "Kyle Hollingsworth's Brewru Experience"],
  "electric-forest-2013": ["Love Bomb Yoga Flow with Mary Clare Sweet", "Magic Breath with Mary Clare Sweet", "Cosmic Con with Mary Clare Sweet",
    "Drum Workshop w/ Kodi", "Luna Breeze's Hula Hoop Workshop", "Hoop Troupe Showcase", "Bell's presents Kyle Hollingsworth's Brewru Experience",
    "Atmospheric Entertainment by Quixotic"],
  "electric-forest-2014": ["Kyle Hollingsworth's Brewru Experience", "Hoop Troupe Showcase"],
  "electric-forest-2015": ["Yoga with Hannah Muse", "Hoop Troupe Showcase", "Group Hug World Record Attempt Hosted by Lafa Taylor",
    "Bell's Brewery Tasting at Sherwood Court Bar"],
  // 2016's lineup page lists the yoga teacher among the acts.
  "electric-forest-2016": ["Hannah Muse (YOGA)"],
  // Shambhala's schedule tables print its programme in the same stage
  // columns as the sets: ceremonies, classes, workshops, a fashion show, a
  // band changeover and a circus act, each read on the archived page.
  "shambhala-2011": ["Labyrinth Experience", "Inner Journeys Ecstatic Dance"],
  "shambhala-2012": ["Opening Ceremony with Luciterra", "Labyrinth Experience", "Inner Journeys Ecstatic Dance", "Ableton Workshop w/ Vespers", "Closing Circle"],
  "shambhala-2013": ["Opening Ceremony with Soul Fire Dance", "Dance Church w/ Emma Star & Bernice Rabbis", "Church of Reggae Yoga: Adam Tree & DJ Caçadora"],
  "shambhala-2014": ["Opening Ceremony with Soul Fire Dance", "Fashion Show w/ Sam Demoe"],
  "shambhala-2015": ["JoaqoPelli (Flute Ceremony, 11:11AM)", "JoaqoPelli (Flute Ceremony)", "Hoola (Band Changeover)", "Opening Ceremony w/ Soul Fire Dance", "Fashion Show"],
  "shambhala-2016": ["Classical Hour", "Yoga of Bass w/ FreQ Nasty & Claire", "Hosted by Def3 & ThinkTank", "Opening Ceremony with Soul Fire Dance", "SubPac Sound Healing w/ FreQ Nasty", "iLoveHoolaHoops Workshop with FunkConscious", "iLoveHoolaHoops Workshop with Dubconscious", "Fashion Fiasco Fantastico w/ DJ Faiith", "Circus Acts Insomniacs"],
  // 2024-2025: the Secret Garden's daytime classes and talks, and a yoga
  // class in the Living Room, in the same columns as the night's DJ sets.
  "shambhala-2024": ["Church of Central Raving", "Fly With Me Acro Yoga - John Early & Brenna Bote", "Music, Healing and the History of Dance Culture",
    "Kali Yoga Flow - Danya Buac", "Transformational Reset Yoga - Matthew Yausie", "Astro Herbalism - House of Origins",
    "Pratyahara Blindfold Yoga - Brenna Bote & John Early", "Flipped Perspective Inversions - Matthew Yausie",
    "Deep Bass Breathwork - Mala Wellness Collective", "Yoga w/ Celeste"],
  "shambhala-2025": ["Church of Central Raving with Giovanni Jaft", "Fly with Friends Acro Yoga with John Early & Brenna Bote",
    "Inhabit Your Body in Contact Dance with Peta Thompson & Siovhan Williamson", "Music, Healing, and the History of Dance Culture with Brent Boychuck",
    "Restorative Qi Gong with Shakya", "Sound Healing with The Troy Story 3", "Rooted in Ritual Yoga with Gina Bukovnik",
    "Getting High on Your Own Supply with Cody Crawford", "Hula Hoop Playshop with Amanda Panda", "Documentary Storytelling with Daniel Pierce",
    "Mindful Moon Sound Healing", "Ascend - Ecstatic Yoga with Matthew Yausie", "Soften Your Senses - Blindfolded Yoga with Brenna Bote",
    "Assomatic Release Twerkshop with The Troy Story 3", "Sacred Plant Medicines with Evolved Alchemy", "Warrior Qi Gong with Shakya"],
};
const PROGRAMME_REASON = "non-music programming (a class, workshop, talk, showcase or brand experience), not a billed performance";

// Entries that print a whole curated event as one block: its title, then
// several acts and extras ("... Beach Bash / With Music From ... and Very
// Special Guests! / Featuring a Live Interactive Grafitti Wall"). No one act
// is the billing, and which names played is not sourced, so the block is
// not a set. (An event title billing one act is a billing ruling instead.)
export const EVENT_BLOCKS = {
  "electric-forest-2012": [
    "Elm & Oak and Paper Diamond Present The Wagon Wheel Beach Bash / / With Music From Two Fresh Raw Russ and Very Special Guests! / / Featuring a Live Interactive Grafitti Wall",
    "Prime Social Group Presents Unplugged at the Wagon Wheel Featuring Pierce Fulton and Special Guests With Sets By Tony Desaro, Attak & Karma and more TBA!",
    "Movement Electric Music Festival Presents a Detroit Dance Party Featuring: / / Chuck Flask & Keith Kemp / / Ataxia / / Secrets",
    "Wagon Wheel Closing Party Featuring / / Up Until Now / Human Agency / and THE UNSHEATHED!",
  ],
  // Shambhala's recurring hosted sessions (the Ragga Jungle Rinse Out, the
  // Fractal Funk Jam, the Hip Hop Showcase, sunrise jams) print a session
  // title, with its hosts or several acts or none, as one block.
  "shambhala-2011": ["Reggae Jam", "Hip Hop Showcase: Click thru for full line up", "Fractal Funk Jam", "Giant Panda Showcase: The Mighty Party All Night Dance Adventure, The Vortex Ensemble, Wholesome Jones", "Freakers Corner with Tippy A GoGo & the Beach Mystic"],
  "shambhala-2012": ["PK & friends Ragga Jungle Rinse Out", "Hip Hop Showcase", "Fractal Funk Jam w/ Smalltown DJs & friends"],
  "shambhala-2013": ["PK & Friends present the Ragga Jungle Rinse Out, hosted by Hush", "Hip Hop Showcase - Hosted by Erica Dee", "Fractal Funk Jam, with hosts Smalltown DJs", "The Pride: Hoola & Special Closing Set by Lion-S"],
  "shambhala-2014": ["Ragga Jungle Rinse Out", "Hip Hop Showcase - Hosted by Emotionz w/ Blockparents, Vs. Lyndi Lysh & Digs, Northwest Division", "Hip Hop Showcase w/ Grhymes & Attikus, Ashleigh Eymann, Fresh Kils, Degree One (B-Boy Jam)", "Hip Hop Showcase w/ Scott Jackson, Pigeon Hole, Sweatshop Union, Emotionz LIVE BAND SET", "Liquid Soul Sessions w/ PK & Friends", "Fractal Funk Jam Hosted by Smalltown DJs"],
  "shambhala-2015": ["Ragga Jungle Rinse Out - Hosted by Hush", "Hip Hop Showcase ft. Grouch & Eligh", "Liquid Sunrise Jam", "Fractal Funk Jam - Hosted by Smalltown DJs"],
  "shambhala-2016": ["Ragga Jungle Rinse Out", "Hip Hop Showcase", "Sunrise Liquid Jam", "Fractal Funk Jam - Hosted by Smalltown DJs"],
  "shambhala-2024": ["Village Rinse Out Hosted by John Rolodex", "DNB Girls Takeover Hosted By Crystal Fresh", "Fractal Funk Jam (Hosted by Smalltown DJS)",
    "The Chillage - Ill.Gates, Mr. Bill, Shmani, Slowform", "Afternoon Saloon with Marin & Friends", "The Pride W/ Lion-S & Hoola"],
  "shambhala-2025": ["Village Rinse Out Hosted by John Rolodex", "#WOMBTANG - Ladies DnB Takeover (Hosted by Crystal Fresh)",
    "Fractal Funk Jam Hosted by Smalltown DJs featuring DJ Jazzy Jeff", "Hoola & We Love Lamp Showcase"],
};
const EVENT_BLOCK_REASON = "a curated event printed as one block (an event title with several acts and extras), not one billed performance";

// Why a printed row (billing on stage) is dropped, or null if it is a set.
// Compared case-folded and by slug, so an id segment or a re-cased billing
// is caught too.
// A past edition's lineup page (no stage, no time) that prints a bare
// "Discovery Project" is the contest slot before its winner was named, as on
// a printed stage: in the library it is an unnamed slot. The live lineup's
// stageless entry stays (dropReason alone leaves it).
export function lineupDropReason(billing, stage = "") {
  return dropReason(billing, stage) || (!String(stage).trim() && /^discovery project$/i.test(String(billing).trim())
    ? { category: "unnamed-slot", reason: "unnamed slot: no performer was billed" } : null);
}

export function dropReason(billing, stage = "") {
  const name = String(billing).trim(), st = String(stage).trim();
  const hits = (re, x) => re.test(x) || re.test(x.replace(/-/g, " "));
  for (const r of DROP_RULES) if (r.stage && !r.test && hits(r.stage, st)) return { category: r.category, reason: r.reason };
  for (const r of DROP_RULES) if (r.test && (!r.stage || hits(r.stage, st)) && hits(r.test, name)) return { category: r.category, reason: r.reason };
  const k = slug(name);
  if (k && Object.values(ACTIVITIES).flat().some(a => slug(a) === k)) return { category: "activity", reason: ACTIVITY_REASON };
  if (k && Object.values(PROGRAMME).flat().some(a => slug(a) === k)) return { category: "activity", reason: PROGRAMME_REASON };
  if (k && Object.values(EVENT_BLOCKS).flat().some(a => slug(a) === k)) return { category: "event-block", reason: EVENT_BLOCK_REASON };
  return null;
}
