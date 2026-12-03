// calendar-only-fixture.mjs: the "year with no lineup yet" the photo-scan
// browser tests use (test-past-edition-scan, test-onboarding-scan).
//
// A calendar-only year is a row in data/historical/scan-calendar.json with no
// edition in data/historical/index.json. The backfill keeps adding lineups, so
// a hard-coded year goes stale (Das Energi 2019, then EDC Mexico 2019). The
// fixture is picked from the data instead: the newest calendar-only year whose
// first day falls before Lollapalooza 2025's (2025-07-31), so it always lists
// after Lollapalooza 2025. When none is left the tests must say so, not pass.
import { readFileSync } from "node:fs";

export const LOLLA_2025_DAY1 = "2025-07-31";

export function calendarOnlyFixture(root = ".") {
  const held = new Set(JSON.parse(readFileSync(`${root}/data/historical/index.json`, "utf8")).editions.map(e => e.id));
  const rows = JSON.parse(readFileSync(`${root}/data/historical/scan-calendar.json`, "utf8")).editions
    .filter(e => !held.has(e.id) && e.gps && e.venue && e.days?.[0]?.date && e.days[0].date < LOLLA_2025_DAY1)
    .sort((a, b) => b.days[0].date.localeCompare(a.days[0].date));
  const row = rows[0];
  if (!row) return null;
  return { id: row.id, name: row.name, venue: row.venue, day1: row.days[0].date };
}

export const reEscape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
