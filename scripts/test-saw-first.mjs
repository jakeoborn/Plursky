#!/usr/bin/env node
// "Who did you see first?" (/first/).
//   1. Every line in first/data.json is read again from careers.json, by code
//      that shares nothing with the generator: both sets exist, their order on
//      the stage is right, and the festival counts before and since are right.
//      Four mutations prove that reading can fail.
//   2. The page in a browser: pick years, see the acts, remove one, share, and
//      open a shared list without losing your own.
//      node scripts/test-saw-first.mjs          both
//      node scripts/test-saw-first.mjs data     the first part only
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
let bad = 0, n = 0;
const check = (ok, m) => { n++; if (!ok) { bad++; if (bad < 30) console.log(`  ✗ ${m}`); } return ok; };

const careers = J('data/artists/careers.json'), facts = J('data/artists/facts.json').artists, data = J('first/data.json');
const mins = t => { const [h, m] = t.split(':').map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').replace(/(.)stage$/, '$1');
const stageNights = new Map();
for (const a of Object.values(careers.artists)) for (const r of a.b) if (r[2] && r[4] && r[3] && r[2] < data.asOf) {
  const k = [careers.festivals[r[1]].name, r[2], fold(r[3])].join('|');
  stageNights.set(k, (stageNights.get(k) || new Set()).add(mins(r[4])));
}
const nameOf = new Map(careers.festivals.map(f => [f.id, f.name]));
function problems(id, f, act) {
  const [key, date, stage, start, pos, of, before, since, li] = f, out = [], a = careers.artists[key], late = act?.late?.[li];
  if (!a || a.pending || !late) return ['no such act, act under review, or no later set'];
  if (a.n !== act.n) out.push('name');
  const rows = a.b.filter(r => r[2] && r[2] < data.asOf), place = (fest, d, s, t) => { const o = [...(stageNights.get([fest, d, fold(s)].join('|')) || [])].sort((x, y) => x - y); return [o.indexOf(mins(t)) + 1, o.length]; };
  if (!rows.some(r => careers.festivals[r[1]].id === id && r[2] === date && r[3] === stage && r[4] === start)) out.push('the early set is not in the records');
  if (String(place(nameOf.get(id), date, stage, start)) !== String([pos, of])) out.push('the early set is out of order');
  if (pos / of > 0.6 || of < 4 || before > 3 || since < 8) out.push('not early by the page\'s own rule');
  const fests = when => new Set(rows.filter(r => careers.festivals[r[1]].id !== id && when(r[2])).map(r => r[1]));
  const was = fests(d => d < date), firsts = [...fests(d => d > date)].filter(i => !was.has(i));
  if (was.size !== before || firsts.length !== since) out.push(`festivals before and since are ${was.size} and ${firsts.length}, the page says ${before} and ${since}`);
  const then = rows.filter(r => careers.festivals[r[1]].name === late[0] && r[3] === late[1] && r[4] === late[2] && r[2] > date);
  if (!then.some(r => String(place(late[0], r[2], late[1], late[2])) === String([late[3], late[4]]))) out.push('the later set is not in the records');
  if (late[3] < late[4] - 1) out.push('the later set is not a last or next to last set');
  const rel = facts[key]?.first?.[2];
  if (rel && +id.slice(-4) - rel > 6) out.push('first release is too old for "early"');
  return out;
}
let lines = 0;
for (const s of data.series) for (const [id, year, list] of s.eds) {
  check(nameOf.has(id) || !list.length, `${id} is not in the records`);
  check(id.endsWith(String(year)) || !/\d{4}$/.test(id), `${id} is listed as ${year}`);
  for (const f of list) { lines++; const p = problems(id, f, data.acts[f[0]]); check(!p.length, `${id} ${f[0]}: ${p.join('; ')}`); }
}
check(lines > 1000, `only ${lines} early sets in the data`);
for (const [k, a] of Object.entries(data.acts)) if (a.p) check(fs.existsSync(path.join(ROOT, 'artists', k, 'index.html')), `links /artists/${k}/, which has no page`);
{
  const [id, , list] = data.series.flatMap(s => s.eds).find(e => e[2].length), f = list[0], act = data.acts[f[0]];
  const mut = (m, g, a = act) => check(problems(id, g, a).length > 0, `control: ${m} should fail`);
  mut('a wrong start time', f.map((v, i) => i === 3 ? '04:44' : v));
  mut('a wrong place in the order', f.map((v, i) => i === 4 ? v + 1 : v));
  mut('a wrong count since', f.map((v, i) => i === 7 ? v + 1 : v));
  mut('a later set that never was', f, { ...act, late: act.late.map(l => [l[0], 'No Such Stage', ...l.slice(2)]) });
}

// "Before they blew up": every climb is one of the early sets above, in the
// first third of its night, with a last set 3 hours further into a later night.
const climbs = J('data/historical/climbs.json'), listed = new Map(data.series.flatMap(s => s.eds).map(e => [e[0], e[2]]));
function climbProblems(id, [key, stage, start, pos, of, fest2, stage2, start2, pos2, of2]) {
  const out = [], a = careers.artists[key], f = listed.get(id)?.find(x => x[0] === key);
  if (!a || !f) return ['not one of the early sets'];
  if (String([stage, start, pos, of]) !== String(f.slice(2, 6))) out.push('not the early set /first/ shows');
  if (pos / of > 1 / 3 + 1e-9) out.push('not in the first third');
  if (pos2 !== of2 || mins(start2) - mins(start) < 180) out.push('not a last set three hours further into the night');
  const later = a.b.filter(r => careers.festivals[r[1]].name === fest2 && r[3] === stage2 && r[4] === start2 && r[2] > f[1] && r[2] < data.asOf);
  if (!later.some(r => { const o = stageNights.get([fest2, r[2], fold(stage2)].join('|')); return o?.size === of2 && Math.max(...o) === mins(start2); })) out.push('the later set is not a last set in the records');
  const rel = facts[key]?.first?.[2]; if (rel && +id.slice(-4) - rel > 4) out.push('first release is too old for "blew up"');
  return out;
}
const ups = Object.entries(climbs).flatMap(([id, l]) => l.map(r => [id, r]));
for (const [id, r] of ups) { const p = climbProblems(id, r); check(!p.length, `climb ${id} ${r[0]}: ${p.join('; ')}`); }
check(ups.length > 200, `only ${ups.length} climbs`);
for (const [m, i, v] of [['a later slot', 3, 9], ['a later set that was not last', 8, 1], ['a stage it never closed', 6, 'No Such Stage']]) check(climbProblems(ups[0][0], ups[0][1].map((x, j) => j === i ? v : x)).length > 0, `control: ${m} should fail`);
check(data.top.length === 24 && new Set(data.top.map(t => t[1])).size === 24, 'the opening list has 24 different acts');
for (const [id, key, li] of data.top) {
  const r = climbs[id]?.find(x => x[0] === key); check(r && String(data.acts[key].late[li]) === String(r.slice(5)), `top ${id} ${key} is not in climbs.json with the same later set`);
  // The same act on the past page: marked in the schedule and in the list.
  const f = path.join(ROOT, 'past', id, 'index.html'), h = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  check(!h || (h.includes('id="blew-h"') && h.includes('class="up"') && h.includes(`<b class="hot">${r?.[7]}</b>`)), `/past/${id}/ does not show ${key}`);
}

// "Catch them next": each act's counts, both sets and every festival ahead,
// read again from careers.json.
const back = (d, y) => `${+d.slice(0, 4) - y}${d.slice(4)}`;
function nextProblems([key, name, page, before, count, then, latest, ahead]) {
  const out = [], a = careers.artists[key]; if (!a || a.pending) return ['no such act, or under review'];
  if (a.n !== name || (page && !fs.existsSync(path.join(ROOT, 'artists', key, 'index.html')))) out.push('name or page');
  if (a.b.some(r => r[2] && r[2] < back(data.asOf, 5))) out.push('on the records for more than five years');
  const solo = a.b.filter(r => r[2] && r[2] < data.asOf && r[3] && r[4] && r[7] === 'performer' && !r[6]).map(r => { const o = [...stageNights.get([careers.festivals[r[1]].name, r[2], fold(r[3])].join('|'))].sort((x, y) => x - y); return { f: careers.festivals[r[1]].name, r, at: o.indexOf(mins(r[4])) + 1, of: o.length }; }).filter(s => s.of >= 4);
  const span = (from, to) => solo.filter(s => s.r[2] >= from && s.r[2] < to), fests = l => new Set(l.map(s => s.f)).size, avg = l => l.reduce((t, s) => t + s.at / s.of, 0) / l.length;
  const now = span(back(data.asOf, 1), data.asOf), was = span(back(data.asOf, 3), back(data.asOf, 1));
  if (fests(now) !== count || fests(span(back(data.asOf, 2), back(data.asOf, 1))) !== before || count < 4 || count <= before) out.push('festival counts');
  if (!(avg(now) - avg(was) >= .05)) out.push('its slots are not getting later');
  const has = (l, s) => l.some(x => String([x.f, x.r[3], x.r[4], x.at, x.of]) === String(s));
  if (!has(was, then) || !has(now, latest) || mins(latest[2]) <= mins(then[2])) out.push('the two sets');
  if (!ahead.length) out.push('nowhere to see it');
  for (const [id, fest, date, linked] of ahead) {
    const rows = a.b.filter(r => careers.festivals[r[1]].id === id && careers.festivals[r[1]].name === fest);
    if (!rows.some(r => (r[2] || '') === date) || (date && date < data.asOf)) out.push(`${id} is not ahead`);
    if (linked && !fs.existsSync(path.join(ROOT, 'f', id, 'index.html'))) out.push(`${id} has no page`);
  }
  return out;
}
for (const p of data.next) { const e = nextProblems(p); check(!e.length, `next ${p[0]}: ${e.join('; ')}`); }
// An earlier year's picks must be the same when nothing after that day exists.
{
  const { picksOn, ODDS_YEARS } = await import('./lib/saw-first.mjs');
  let picked = 0;
  for (const y of ODDS_YEARS) {
    const day = `${y}-01-01`, then = { ...careers, artists: Object.fromEntries(Object.entries(careers.artists).map(([k, a]) => [k, { ...a, b: a.b.filter(r => r[2] && r[2] < day) }])) };
    const keys = c => picksOn(c, day).map(p => p.key).join(), all = keys(careers); picked += all.split(',').length;
    check(all === keys(then), `the ${y} picks lean on what happened later`);
  }
  check(picked === data.odds[1], `the page says ${data.odds[1]} past picks, the rule makes ${picked}`);
}
check(data.next.length >= 5, `only ${data.next.length} acts to catch next`);
for (const [m, i, v] of [['a wrong festival count', 4, 99], ['a set it never played', 5, ['Nowhere 2024', 'Main', '12:00', 1, 5]], ['a festival it is not billed at', 7, [['no-fest-2027', 'No Fest 2027', '2027-01-01']]]]) check(nextProblems(data.next[0].map((x, j) => j === i ? v : x)).length > 0, `control: ${m} should fail`);
check(data.odds[0] > 0 && data.odds[0] < data.odds[1] && data.odds[1] >= 50, `the page's track record (${data.odds}) rests on too few acts`);

if (process.argv[2] !== 'data') {
  const { chromium } = await import('playwright');
  const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
  const server = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    fs.readFile(f, (e, d) => { r.writeHead(e || !f.startsWith(ROOT) ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  const BASE = `http://127.0.0.1:${server.address().port}/first/`;
  const executablePath = [process.env.CHROME_PATH, '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  try {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 640 }, reducedMotion: 'reduce', serviceWorkers: 'block' });
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    const page = await ctx.newPage();
    page.on('pageerror', e => check(false, `page error: ${e.message}`));
    const names = () => page.$$eval('#list h3', hs => hs.map(h => h.textContent));
    const NOW = '2027-03-01'; await page.clock.setFixedTime(new Date(`${NOW}T12:00:00`));
    await page.goto(BASE); await page.waitForSelector('#fests li');
    check(await page.locator('#blew .find').count() === 3 && !await page.isVisible('#results'), 'opens on three artists before they blew up, with no results yet');
    await page.click('#ups-all'); check(await page.locator('#blew .find').count() === 24, 'shows all 24 on request');
    const [upId, upKey] = data.top[0], was = page.locator(`#ups [data-key="${upKey}"]`);
    await was.click(); check(await was.textContent() === 'Added' && (await page.evaluate(() => JSON.parse(localStorage.getItem('plursky_saw_first_v1')).p.join())) === upId && (await names()).includes(data.acts[upKey].n), '"I was there" adds that festival to yours');
    await was.click(); check(await was.textContent() === 'I was there' && !await page.isVisible('#results'), 'a second tap takes it back');
    check(await page.locator('#fests li').count() === 8, 'opens on eight festivals');
    // Catch them next, on a day when some of its festivals have passed.
    await page.click('#tab-next'); const more = page.locator('#ups-all'); if (await more.isVisible()) await more.click();
    check((await page.textContent('#blew-h')) === 'Catch them next' && await page.locator('#ups .find').count() === data.next.filter(p => p[7].some(f => !f[2] || f[2] >= NOW)).length, 'the Next tab lists every act with a festival ahead');
    check(!(await page.locator('#ups .see').allTextContents()).some(t => data.next.some(p => p[7].some(f => f[2] && f[2] < NOW && t.includes(f[1])))), 'a festival that has passed is not offered');
    check(await page.locator('#ups .see a[href^="/f/"]').count() > 3 && (await page.textContent('#odds')).includes(`of the ${data.odds[1]} artists`), 'festivals link to their pages, and the track record is printed');
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the Next tab fits a 320 px phone');
    await page.click('#tab-ups'); check((await page.textContent('#blew-h')) === 'Before they blew up', 'and back');
    await page.fill('#q', 'edc 2'); check(/No festival/.test(await page.textContent('#none')), 'says when no festival matches');
    await page.fill('#q', 'dwp'); check((await page.textContent('#fests')).includes('Djakarta'), 'finds a festival by its short name');
    await page.fill('#q', 'edclv'); await page.fill('#q', 'edc las');
    await page.click('[aria-label="EDC Las Vegas 2011"]');
    check(await page.getAttribute('[aria-label="EDC Las Vegas 2011"]', 'aria-pressed') === 'true', 'a picked year reads as pressed');
    const ed = data.series.flatMap(s => s.eds).find(e => e[0] === 'edc-las-vegas-2011');
    check((await page.textContent('#bar-n')) === `${ed[2].length} artists caught early`, 'the bar counts the acts in the data');
    await page.fill('#q', ''); await page.click('#see');
    check((await page.textContent('#res-h')).includes(`${ed[2].length} artists`), 'the heading counts the same');
    if (await page.isVisible('#more')) await page.click('#more');
    const all = await names(); check(all.length === ed[2].length && new Set(all).size === all.length, 'lists every act once');
    await page.click('#list .drop'); check(!(await names()).includes(all[0]), 'a missed act leaves the list');
    await page.waitForFunction(() => !document.getElementById('send').disabled, null, { timeout: 15000 });
    const card = await page.evaluate(async () => { const i = document.getElementById('card'); await i.decode(); return { w: i.naturalWidth, h: i.naturalHeight, alt: i.alt }; });
    check(card.w === 1080 && card.h === 1920 && !card.alt.includes(all[0]) && card.alt.includes(all[1]), 'the picture is 1080 x 1920 and shows the acts left');
    await page.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__copied = t; return Promise.resolve(); } }, configurable: true }); });
    await page.click('#copy'); const link = await page.evaluate(() => window.__copied);
    check(/^https:\/\/plursky\.com\/first\/#p=edc-las-vegas-2011&x=/.test(link), `the link carries the list after the # (${link})`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'fits a 320 px phone');
    check(await page.evaluate(() => [...document.querySelectorAll('button,.btn')].filter(b => b.checkVisibility()).every(b => b.getBoundingClientRect().height >= 44)), 'every button is at least 44 px tall');
    await page.reload(); await page.waitForSelector('#list h3'); check(!(await names()).includes(all[0]), 'picks and removals survive a reload');
    // A friend's link: their list, read only, and yours untouched.
    await page.goto('about:blank'); await page.goto(`${BASE}#p=coachella-2012`); await page.waitForSelector('#list h3');
    check(/^They caught/.test(await page.textContent('#res-h')) && !await page.isVisible('#pick') && !await page.isVisible('#blew') && !await page.isVisible('.drop'), 'a shared link opens their list, read only');
    await page.click('#mine'); check(/^You caught/.test(await page.textContent('#res-h')) && (await page.textContent('#res-n')).includes('EDC Las Vegas 2011') && !(await page.textContent('#res-n')).includes('Coachella'), 'your own picks are still yours');
    await page.goBack(); await page.waitForFunction(() => /^They/.test(document.getElementById('res-h').textContent)); await page.goForward();
    check(await page.waitForFunction(() => /^You caught/.test(document.getElementById('res-h').textContent), null, { timeout: 5000 }).then(() => true, () => false), 'Back then Forward returns to your own list');
    await page.goto('about:blank'); await page.goto(`${BASE}#add=coachella-2012`); await page.waitForSelector('#list h3');
    check(/EDC Las Vegas 2011, Coachella 2012/.test(await page.textContent('#res-n')) && !page.url().includes('#'), 'a past festival page adds its year to yours');
    await page.goto('about:blank'); await page.goto(`${BASE}#how`); await page.waitForSelector('#fests li');
    check(await page.isVisible('#odds') && await page.evaluate(() => { const r = document.getElementById('how').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 'a link to the rules opens them');
    await page.goto('about:blank'); await page.goto(`${BASE}#next`); await page.waitForSelector('#fests li'); check((await page.textContent('#blew-h')) === 'Catch them next', '#next opens the climbing list');
    await page.goto('about:blank'); await page.goto(`${BASE}#p=no-such-festival,<img>`); await page.waitForSelector('#fests li');
    check(await page.isVisible('#pick'), 'a broken link opens the normal page');
    await page.route('**/first/data.json', r => r.abort()); await page.goto('about:blank'); await page.goto(BASE);
    await page.waitForFunction(() => /didn't load/.test(document.getElementById('none').textContent)); check(await page.isVisible('#none'), 'says so when the data does not load');
  } finally { await browser.close(); server.close(); }
}
if (bad) { console.log(`✗ saw first: ${bad} of ${n} checks failed`); process.exit(1); }
console.log(`✓ saw first: ${n} checks, ${lines} early sets read again from the records`);
