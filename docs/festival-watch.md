# Festival watch

Keeps Plursky current on every upcoming festival's lineup, stages and set
times, and says so the hour an organizer publishes. Script:
`scripts/festival-watch.mjs` (logic in `scripts/lib/festival-watch.mjs`).
Workflow: `.github/workflows/festival-watch.yml`, hourly.

## Where festivals publish first

| What | First place | Checkable from a job? | How the watch reads it |
| --- | --- | --- | --- |
| Lineup announcement | Official Instagram / X / TikTok post, the same minute as the official site's lineup page | Social: no (sign-in walls, terms). Site: yes | The official lineup page (`data/watch/sources.json`) |
| Lineup phases and changes | Official lineup page; drops and cancellations often only there | Yes | Same page, compared with the last read and with Plursky's acts |
| Stages | With the set times (Insomniac, Tomorrowland, Clashfinder), or a stage-by-day lineup page | Yes | The timetable reads below; stage matching stays with the importer |
| Set times | Official app first, official site set-times page the same day (Insomniac `/lineup/set-times/day-N/` carries machine-readable epochs) | Site: yes. App: no | Set-times / timetable pages; exact sets on Insomniac sites |
| Set times (fast second) | Clashfinder, usually within hours | Yes | Used by import threads as a labelled secondary source, never as the trigger |
| Ticketing pages | Lineup images and dates | Rarely parseable | Not watched |

News write-ups are never a source: they arrive later and copy the official page.

## How it decides

Each page becomes a signal: the **known artists it prints** (matched word for
word against the ~27,000 names in `data/artists/registry.json`), how many
**clock times** it prints, and which **years** it mentions. Matching against the
registry instead of each site's markup means one reader works on every site;
the three site-specific parsers in `audit-lineup-drift.mjs` stay for exact diffs.

A full name ("Chris Lake") counts wherever a block of the page prints it,
whatever separates it from the next one. Two exceptions. Prose names nobody: a
biography or a news item mentions acts that are not on the bill. And many artists
are named after ordinary words ("Movement"), so a one-word name counts only as an
entry of its own, in a block that is mostly names. Where it is the whole block, the
page must bill it: another act under the same tag, or a link to its own page
(`/artists/movement/`). A heading over a wellness paragraph is not an act, and a
heading right over a list of acts may be a stage.

A few acts are named after labels a page prints ("HEALTH", "Wednesday", "April",
"Merchandise"). They count only linked to an artist page, in a B2B, or as one more
name of a bill: a line of acts with the same mark on both sides, or a list that holds
a full name and is mostly acts. A day header, a date or a shop link does not.

A one-word name the page prints without clearly billing it is kept as `unclear`: a
label anywhere else, a heading over several acts, a menu link that shares an act's
name. No rule can always tell the stage Nebula from the act Nebula, so the reader's
guess never decides alone:

- `lineup-added` (three new names) and `lineup-announced` (twelve) need at least one
  name of several words, or an act linked to its own artist page. Stages, cities and
  footer words are not enough, nor is an everyday phrase an act is named
  after ("New York", "Doors Open"; the list is `PHRASES`).
- `lineup-dropped` needs the same: an act that only an unlinked one-word name stood for
  is listed to check instead. So are one-word names with only spaces between them
  ("Diplo Kaskade Subtronics", or a bill set in lowercase: "diplo kaskade subtronics").
- Any other change to a one-word name is listed in full in the report as
  names-to-check, for a person to look at, and is never an alert: a new one, one that
  counts now, and one of Plursky's acts that is no longer clearly billed or is gone.
  A page that lost most of its names broke, and lists none of Plursky's acts as gone.

When these rules change, raise
`READER` in `scripts/lib/festival-watch.mjs`: names added and set times moved
between the two reads are still reported, but names the new rules no longer read
are not reported as dropped.

A one-word link in the site's own menu (inside `<nav>`, or a WordPress menu item)
is not an act, nor is a copy of it in the footer (same words, same address): Day
Zero's menu links its Brazil edition, "Milagres", and an act has that name. Only
the link is dropped, so the same name on the bill still counts. A menu link to an act's
own page stays, however few there are. A `<nav>` that is
itself a list of acts is read as the bill.

A page's music player is skipped: Insomniac's sites list a playlist's artists on the
lineup page, and most of them are not on the bill.

A form's country or phone-code picker is skipped too: "Afghanistan", "Jordan" and "Indian Ocean"
are all acts. A run of forty or more countries is a picker, never a bill.

A short introduction ("The first DJs to join us are:") is read apart from the list after it.
Acts named for an act's taste or past ("For fans of Kaskade") are not billed.

A page that lists everyone who ever played (an artist archive) is not a source
for one edition's lineup. Leave it out of the sources file and pin the entry.

| Event | Rule |
| --- | --- |
| lineup-announced | An edition Plursky has no lineup for newly prints 12+ known artists, and the page is not last edition's bill (mentions the edition's year; on first sight, under half the names match the last edition in `data/historical`) |
| lineup-added | 3+ known artists new since the last read that Plursky does not list |
| lineup-dropped | Acts Plursky lists that the page printed last time and no longer does (ignored if the page lost 40%+ of its names: that is a broken page, not a change) |
| names-to-check | Information only: a one-word name new on the page that may be an act or only a word |
| set-times-published | An edition with no set times: a page with the lineup now prints 20+ clock times (it printed under 10) |
| set-times-changed | Imported set times: the page's printed times changed |
| insomniac-set-times | An Insomniac-platform set-times page went live with this edition's dates |
| old-lineup-on-page | Information only: the page still shows last edition's lineup |

Which edition a page is about comes from the page's own words, in this order:
"coming soon / stay tuned / to be announced" next to lineup or set times
(another edition); an Insomniac active day button or set-time epochs against
the edition's dates; a heading or title pairing a year with lineup / set times
("2026 Lineup"); bare years in h1-h3 (never the `<title>` alone, which is often
a template: lasvegas.edc.com showed last May's set times under "Set Times – EDC
Las Vegas 2027" on 2026-12-22). Footer years ("© 2026") are never read.

The first read of a page is "already there", never an alert, so turning the
watch on does not flood anyone.

## Pages built in JavaScript

Some official lineup pages (Primavera Sound, Sziget, Lollapalooza Argentina and India, Kappa FuturFestival, Parookaville, Mysteryland, ILESONIQ) send an empty page and fill the lineup in with JavaScript, so a plain read finds no names; until 2026-12-24 the watch missed lineups those festivals had already announced. When a plain read finds fewer than 3 known artists, the watch now opens the page once in headless Chromium (the runner's own Google Chrome driven by playwright-core, installed in the workflow outside the repo's dependencies) and reads the rendered page if it shows more names. The first rendered read of a page is a first read ("already there"), never an announcement. If the browser can't be installed or a page won't render, the plain read stands. A page last read rendered that then gives almost no names counts as a failed read: the last good one is kept, so names added in between are still reported.

## Lineups printed as a picture

Lights All Night, VELD, Ubbi Dubbi, Movement and several Lollapaloozas publish the bill, and sometimes the set times, as an image, so the page holds no names to read. The watch keeps the file names of lineup, poster and set-times images on each page it reads, and reports `poster-new` when one it has not seen goes up. One image in several sizes counts once, and an image that comes back is not news. A site whose file names say nothing ("FEED.avif") has `"everyImage": true` in `data/watch/sources.json`, which keeps all of its images. A person still reads the picture: the watch only says that there is one.

## Cadence

Runs hourly; each edition is read only when due:

| Edition | Every |
| --- | --- |
| No lineup yet, starts within 240 days | 2 h |
| Lineup, no set times, starts within 30 days | 1 h |
| Lineup, no set times, within 90 days | 6 h |
| Set times in, within 14 days or on now | 1 h |
| Anything else | 12 h |

At most one request per second per site. The repository is public, so the
Actions minutes cost nothing; no Claude task runs on a schedule for this.

## Review before anything goes live

The watch only reports. Festival data still lands through
`fetch-insomniac-settimes.mjs` / `import-set-times.mjs` (every row validated
against the lineup) or a lineup edit, in a PR that passes sanity. A bad read
can never overwrite good data.

## Alerts

Off at the moment. When on, a run that finds something new opens one
issue labelled `festival-watch` that mentions the repository owner; GitHub
delivers it by email and as a push in the GitHub app. Set the repository
variable `FESTIVAL_WATCH_ALERTS` to `off` to stop them. Everything is also in each run's summary and on the `watch-state`
branch (`latest-report.md`).

## Sources file

`data/watch/sources.json` lists, per edition, the lineup and set-times pages
to read. `node scripts/festival-watch.mjs --discover` rebuilds it by probing the
registry's `officialEvent.website`, `lineupSource.url` and the usual paths
(`/lineup`, `/line-up`, `/en/line-up/`, `/lineup/set-times/day-1/`, `/timetable`…),
keeping each distinct page that loads. Review the diff; `"pinned": true` keeps a
hand-edited entry. A new festival in the registry needs a `--discover` run (a
PR touching the watch runs one live and attaches the result).

## Proving it

- `node scripts/festival-watch.mjs --self-test`: every rule, offline (verify runs it).
- `node scripts/festival-watch.mjs --replay before.html after.html --edition <id> [--as-stub]`:
  one comparison on saved pages, e.g. an archived lineup page from before and
  after a real announcement.
