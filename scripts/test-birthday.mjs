#!/usr/bin/env node
// "Who played on your birthday?" (/birthday/).
//   1. Every last set in birthday/data.json is read again from careers.json by
//      code that shares nothing with the generator: it exists on that date and
//      stage, and nobody starts later there that night. Three mutations prove
//      that reading can fail.
//   2. The page in a browser: today, a picked date, a date with nothing on it,
//      a shared link, the picture and the link to share, and a failed load.
//      node scripts/test-birthday.mjs [--shots <dir>]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
const J = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
let bad = 0, n = 0;
const check = (ok, m) => { n++; if (!ok) { bad++; if (bad < 30) console.log(`  ✗ ${m}`); } return ok; };

const careers = J('data/artists/careers.json'), data = J('birthday/data.json');
const mins = t => { const [h, m] = t.split(':').map(Number); return (h < 8 ? h + 24 : h) * 60 + m; };
const latest = new Map();
for (const a of Object.values(careers.artists)) for (const r of a.b) if (r[2] && r[3] && r[4]) {
  const k = [careers.festivals[r[1]].id, r[2], r[3]].join('|'); latest.set(k, Math.max(latest.get(k) || 0, mins(r[4])));
}
function problems(day, year, fest, [keys, stage, start]) {
  const out = [], date = `${year}-${day}`;
  for (const k of keys) {
    const a = careers.artists[k];
    if (!a || a.n !== data.acts[k]?.[0]) { out.push(`${k}: no such act or another name`); continue; }
    if (!a.b.some(r => careers.festivals[r[1]].id === fest && r[2] === date && r[3] === stage && r[4] === start)) out.push(`${k}: not in the records`);
  }
  if (latest.get([fest, date, stage].join('|')) !== mins(start)) out.push('somebody starts later on that stage');
  return out;
}
let sets = 0;
for (const [day, rows] of Object.entries(data.days)) for (const [year, fest, list] of rows) {
  check(list.length > 0 && list.length <= 3, `${day} ${fest}: ${list.length} sets`);
  for (const s of list) { sets++; const p = problems(day, year, fest, s); check(!p.length, `${year}-${day} ${fest} ${s[0]}: ${p.join('; ')}`); }
}
check(sets > 3000 && Object.keys(data.days).length > 250, `only ${sets} last sets on ${Object.keys(data.days).length} days`);
for (const [id, [name, page]] of Object.entries(data.fests)) check(careers.festivals.some(f => f.id === id && f.name === name) && !!page === fs.existsSync(path.join(ROOT, 'past', id, 'index.html')), `${id}: name or page`);
for (const [k, [, page]] of Object.entries(data.acts)) if (page) check(fs.existsSync(path.join(ROOT, 'artists', k, 'index.html')), `links /artists/${k}/, which has no page`);
{
  const [day, rows] = Object.entries(data.days)[100], [year, fest, [s]] = rows[0];
  for (const [m, d, x] of [['a wrong start', day, [s[0], s[1], '11:11']], ['a wrong day', '02-30', s], ['an act that was not there', day, [['nobody-at-all'], s[1], s[2]]]]) check(problems(d, year, fest, x).length > 0, `control: ${m} should fail`);
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, d) => { r.writeHead(e || !f.startsWith(ROOT) ? 404 : 200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); r.end(e ? '' : d); });
});
await new Promise(ok => server.listen(0, '127.0.0.1', ok));
const BASE = `http://127.0.0.1:${server.address().port}/birthday/`;
const executablePath = [process.env.CHROME_PATH, '/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium'].find(p => p && fs.existsSync(p));
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const EMPTY = ['01-01', '02-01', '02-02', '02-03', '11-30', '12-01', '12-24', '12-25'].find(d => !data.days[d]);
try {
  for (const width of [320, 1280]) {
    const ctx = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce', serviceWorkers: 'block', permissions: ['clipboard-read', 'clipboard-write'] });
    await ctx.route(u => u.hostname !== '127.0.0.1', r => r.abort());
    const page = await ctx.newPage(), T = s => page.textContent(s), tag = `@${width}`;
    page.on('pageerror', e => check(false, `${tag} page error: ${e.message}`));
    await page.clock.setFixedTime(new Date('2027-08-05T12:00:00'));
    await page.goto(BASE); await page.waitForSelector('#list .night');
    check(/August 5\.$/.test(await T('#res-h')) && await page.inputValue('#m') === '8' && await page.inputValue('#d') === '5', `${tag} opens on today: ${await T('#res-h')}`);
    check(await page.locator('#list .night').count() === Math.min(6, data.days['08-05'].length), `${tag} six festivals first`);
    await page.selectOption('#m', '12'); await page.selectOption('#d', '31');
    check(/on your birthday\.$/.test(await T('#res-h')) && page.url().endsWith('#1231'), `${tag} a picked date is yours: ${await T('#res-h')} ${page.url()}`);
    await page.click('#more'); check(await page.locator('#list .night').count() === data.days['12-31'].length, `${tag} shows every festival on request`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${tag} nothing runs off the side`);
    await page.waitForFunction(() => !document.getElementById('send').disabled);
    const card = await page.evaluate(async () => { const i = document.getElementById('card'); await i.decode(); return [i.naturalWidth, i.naturalHeight, i.alt]; });
    check(card[0] === 1080 && card[1] === 1920 && /December 31/.test(card[2]), `${tag} the picture: ${card}`);
    if (shots) { await page.screenshot({ path: path.join(shots, `page-${width}.png`), fullPage: true }); fs.writeFileSync(path.join(shots, 'card.png'), Buffer.from(await page.evaluate(async () => { const b = await (await fetch(document.getElementById('card').src)).arrayBuffer(); let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); }), 'base64')); }
    await page.click('#copy'); await page.waitForFunction(() => document.getElementById('said').textContent);
    check(await page.evaluate(() => navigator.clipboard.readText()) === 'https://plursky.com/birthday/#1231', `${tag} the link opens this date`);
    // February has 29 days to pick, and a date with nothing on it says so.
    await page.selectOption('#m', '2'); check(await page.locator('#d option').count() === 29 && await page.inputValue('#d') === '29', `${tag} February ends on the 29th`);
    await page.goto('about:blank'); await page.goto(`${BASE}#${EMPTY.replace('-', '')}`); await page.waitForSelector('#list .night');
    check(/closest day/.test(await T('#res-n')) && !/your birthday/.test(await T('#res-h')), `${tag} ${EMPTY} has no festival and says so: ${await T('#res-n')}`);
    const before = await T('#res-h'); await page.click('#next'); check(await T('#res-h') !== before && !/closest day/.test(await T('#res-n')), `${tag} the next day with a festival`);
    for (const h of ['#9999', '#0230', '#x']) { await page.goto('about:blank'); await page.goto(BASE + h); await page.waitForSelector('#list .night'); check(/August 5/.test(await T('#res-h')), `${tag} ${h} falls back to today`); }
    await page.route('**/birthday/data.json', r => r.abort()); await page.goto('about:blank'); await page.goto(BASE);
    await page.waitForFunction(() => /didn't load/.test(document.getElementById('res-h').textContent)); check(!await page.isVisible('#out'), `${tag} a failed load says so`);
    await ctx.close();
  }
} finally { await browser.close(); server.close(); }
if (bad) { console.error(`✗ birthday: ${bad} of ${n} checks failed`); process.exit(1); }
console.log(`✓ birthday: ${n} checks, ${sets} last sets read again from the records`);
