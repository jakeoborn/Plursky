// defqon-2016-schedule.mjs — Defqon.1's own festival timetable for 2016
// (defqon1.nl/en/timetable/, a WordPress page), read from an archived
// capture. Format "defqon-2016".
//
// The page prints the whole weekend at once, one <article class="lineup__area
// lineup__area--<key> …"> per area, its logo naming the area (<img … alt="Red"
// title="Red">), and under it one box per day: the day ("Saturday 25 June", no
// year), the area's music for that day (<h3>Raw Hardstyle</h3>) and a list,
// one <dd> per line: the act and its range on the 24-hour clock
// ("11:00-12:00"), plus the area's host ("Hosted by Villain", no time), who is
// its MC, never a set.
//
// Friday is The Gathering: one article whose boxes name the area they play in
// ("Hardstyle at Blue", "Hardcore at Black"); that area is the stage. The
// articles printed after the page's "Night-Party" heading are Saturday's
// night-party areas (Blue, White), played after midnight; their stage is
// their area, as by day.
//
// A line the page marks as a part of the show (<dd class="power-hour">,
// "the-endshow", "the-closing-ceromony") prints a range but no act: it is
// returned in `segments`, never as a set.
//
// Each day's weekday must fall on its date in the edition's year; the page's
// title must name the year's festival. Times before the rollover hour are that
// night's.
//
// A range printed with a dot for the colon ("16.30-17.30") or spaces round its
// dash ("11:30 - 12:00") reads as the same clock times and is recorded in
// `respelled`.
//
// Throws on anything it cannot confirm: a title that is not the edition's
// timetable, an area with no logo name, a box with no dated day, a Gathering
// box that names no area, an untimed line that is not a host, a timed host, a
// range that is not HH:MM-HH:MM, or a stage's sets printed out of order or
// overlapping.

const ENT = { "&amp;": "&", "&quot;": '"', "&#39;": "'", "&#039;": "'", "&lt;": "<", "&gt;": ">", "&nbsp;": " ",
  "&#8211;": "–", "&#8216;": "‘", "&#8217;": "’", "&#8220;": "“", "&#8221;": "”" };
const unent = s => String(s).replace(/&#?\w+;/g, e => ENT[e] ?? (/^&#(\d+);$/.test(e) ? String.fromCodePoint(+e.slice(2, -1)) : e));
export const plain = s => unent(String(s).replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const pad = n => String(n).padStart(2, "0");
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const HOST = /^Hosted by \S/i;
export const SEGMENT_CLASSES = ["power-hour", "the-endshow", "the-closing-ceromony"];

// A box's day ("Saturday 25 June") as its date in `year`, or null: the
// weekday must fall on that date.
export function boxDate(printed, year) {
  const m = /^([A-Z][a-z]+) (\d{1,2}) ([A-Z][a-z]+)$/.exec(String(printed || "").trim());
  if (!m || !MONTHS.includes(m[3]) || !WEEKDAYS.includes(m[1])) return null;
  const date = `${year}-${pad(MONTHS.indexOf(m[3]) + 1)}-${pad(+m[2])}`;
  const d = new Date(date + "T12:00:00Z");
  return d.toISOString().slice(0, 10) === date && WEEKDAYS[d.getUTCDay()] === m[1] ? date : null;
}

export function parseDefqon2016(html, { year, rolloverHour = 6 } = {}) {
  const text = String(html);
  const title = plain(/<title>([\s\S]*?)<\/title>/i.exec(text)?.[1] || "");
  if (title !== `Timetable | Defqon.1 ${year}`) throw new Error(`defqon-2016: the page is titled "${title}", not the Defqon.1 ${year} timetable`);
  const nightAt = text.search(/<h2[^>]*>\s*<span>Night-Party<\/span>\s*<\/h2>/);
  const arts = [...text.matchAll(/<article class="lineup__area lineup__area--([a-z0-9-]+) content__detail__content">([\s\S]*?)<\/article>/g)];
  if (!arts.length) throw new Error("defqon-2016: no area");
  const days = [], areas = [], hosts = [], segments = [], respelled = [];
  const mins = t => { const [h, m] = t.split(":").map(Number); return (h < rolloverHour ? h + 24 : h) * 60 + m; };
  for (const a of arts) {
    const [, key, body] = a;
    const section = nightAt >= 0 && a.index > nightAt ? "Night-Party" : key === "the-gathering" ? "The Gathering" : "Weekend";
    const logo = /<div class="lineup__area__icon">[\s\S]*?<img [^>]*\balt="([^"]+)"/.exec(body);
    if (!logo) throw new Error(`defqon-2016: the area "${key}" has no logo name`);
    const printedArea = plain(logo[1]);
    // A night-party area is the same area as by day: it takes the day's name
    // for it (the White's night-party logo is titled "white").
    const sameKey = section === "Night-Party" && areas.find(x => x.key === key && x.section !== "Night-Party");
    if (section === "Night-Party" && !sameKey) throw new Error(`defqon-2016: the night-party area "${printedArea}" is no area of the day`);
    const area = sameKey ? sameKey.area : printedArea;
    const boxes = body.split(/<div class="lineup__area__artist lineup__area__artist--(?:half|full)">/).slice(1);
    if (!boxes.length) throw new Error(`defqon-2016: ${area} prints no day`);
    for (const box of boxes) {
      const label = plain(/<span class="lineup__area__artist__day">([\s\S]*?)<\/span>/.exec(box)?.[1] || "");
      const date = boxDate(label, year);
      if (!date) throw new Error(`defqon-2016: ${area}'s day "${label}" is not a date in ${year}`);
      const heading = plain(/<h3>([\s\S]*?)<\/h3>/.exec(box)?.[1] || "");
      let stage = area;
      if (section === "The Gathering") {
        const at = /^(.+) at ([A-Z][a-z]+)$/.exec(heading);
        if (!at) throw new Error(`defqon-2016: The Gathering's box "${heading}" names no area`);
        stage = at[2];
      }
      let day = days.find(d => d.date === date);
      if (!day) days.push(day = { date, label, sets: [] });
      if (day.label !== label) throw new Error(`defqon-2016: ${date} is headed "${day.label}" and "${label}"`);
      areas.push({ date, stage, area, key, section, heading, ...(printedArea !== area && { printedArea }) });
      const lines = [...box.matchAll(/<dd class="([^"]*)">\s*<div class="lineup__area__artist__holder">\s*<span>([\s\S]*?)<\/span>\s*<span class="lineup__area__artist__holder__time">([\s\S]*?)<\/span>\s*<\/div>\s*<\/dd>/g)];
      const dl = /<dl>([\s\S]*?)<\/dl>/.exec(box)?.[1] ?? "";
      if ((dl.match(/<dd\b/g) || []).length !== lines.length) throw new Error(`defqon-2016: ${stage} on ${label} prints a line this reader cannot read`);
      const sets = [];
      for (const [, cls, rawName, rawTime] of lines) {
        const name = plain(rawName), time = plain(rawTime);
        if (!time) {
          if (!HOST.test(name) || cls) throw new Error(`defqon-2016: "${name}" on ${stage} on ${label} prints no time and is not its host`);
          hosts.push({ date, stage, host: name.replace(/^Hosted by /i, "") });
          continue;
        }
        if (HOST.test(name)) throw new Error(`defqon-2016: the host line "${name}" on ${stage} prints a time`);
        // A few ranges print a dot for the colon ("16.30-17.30", "19:00-19.45")
        // or spaces round the dash ("11:30 - 12:00"): the same clock times,
        // recorded in `respelled`.
        const t = /^(\d{2})[:.](\d{2}) ?- ?(\d{2})[:.](\d{2})$/.exec(time);
        const r = t && [time, `${t[1]}:${t[2]}`, `${t[3]}:${t[4]}`];
        if (!r || !HHMM.test(r[1]) || !HHMM.test(r[2])) throw new Error(`defqon-2016: "${name} ${time}" on ${stage} is not printed HH:MM-HH:MM`);
        if (time !== `${r[1]}-${r[2]}`) respelled.push({ date, stage, artist: name, printed: time });
        if (!name) throw new Error(`defqon-2016: a line on ${stage} at ${r[1]} names no act`);
        if (cls && !SEGMENT_CLASSES.includes(cls)) throw new Error(`defqon-2016: "${name}" on ${stage} is marked "${cls}", which this reader does not know`);
        sets.push({ stage, start: r[1], end: r[2], artist: name, ...(cls && { segment: cls }) });
      }
      if (!sets.length) throw new Error(`defqon-2016: ${stage} on ${label} prints no timed line`);
      // In order and never overlapping, on the night's clock.
      for (const [i, x] of sets.entries()) {
        if (mins(x.end) <= mins(x.start)) throw new Error(`defqon-2016: ${x.artist} on ${stage} ends ${x.end}, not after its start ${x.start}`);
        if (i && mins(x.start) < mins(sets[i - 1].end)) throw new Error(`defqon-2016: ${x.artist} on ${stage} starts ${x.start}, before ${sets[i - 1].artist} ends ${sets[i - 1].end}`);
      }
      for (const x of sets) {
        if (x.segment) segments.push({ date, stage, start: x.start, end: x.end, printed: x.artist, mark: x.segment });
        else day.sets.push({ stage, start: x.start, end: x.end, artist: x.artist });
      }
    }
  }
  // One stage's day may be printed in two boxes (Saturday's Blue by day and
  // at the night-party): their sets may not overlap either.
  for (const d of days) {
    for (const st of new Set(d.sets.map(x => x.stage))) {
      const s = d.sets.filter(x => x.stage === st).sort((x, y) => mins(x.start) - mins(y.start));
      for (let i = 1; i < s.length; i++) if (mins(s[i].start) < mins(s[i - 1].end)) throw new Error(`defqon-2016: ${s[i].artist} on ${st} on ${d.label} starts ${s[i].start}, before ${s[i - 1].artist} ends ${s[i - 1].end}`);
    }
  }
  days.sort((x, y) => x.date.localeCompare(y.date));
  return { title, days, areas, hosts, segments, respelled, stages: [...new Set(areas.map(a => a.stage))] };
}
