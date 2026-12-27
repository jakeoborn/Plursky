#!/usr/bin/env node
// What a festival link looks like when it is texted: the festival's own picture
// and, for a shared plan, its own name (board M14).
//
//     node scripts/gen-share-cards.mjs            # draw what changed, write plan pages
//     node scripts/gen-share-cards.mjs --check    # exit 1 if anything is stale (no browser)
//
// Two outputs, one per registry festival:
//   share-cards/<id>.jpg   1200 x 630, name, dates and place over Plursky's own
//                          dusk field (scripts/templates/share-card.html). No
//                          festival art: none of it is licensed to us.
//   plan/<id>/index.html   plan.html with that festival's title and card. Chat
//                          apps read a page without running its script, so one
//                          shared page could only ever say "A festival plan".
// share-cards/cards.json holds a hash of what each card was drawn from, so
// --check needs no browser and an unchanged card is never redrawn. plan.html
// itself stays: links already sent, and the iPhone app until its next build,
// point there.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadRegistry } from './lib/load-registry.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const ORIGIN = 'https://plursky.com';
const TEMPLATE = path.join(root, 'scripts/templates/share-card.html');
const LEDGER = path.join(root, 'share-cards/cards.json');
const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

const festivals = loadRegistry(root).REG.map((e) => ({
  id: e.config.id,
  name: e.config.name,
  dates: e.config.dates || '',
  place: e.config.locationShort || e.config.location || '',
  accent: /^#[0-9a-f]{6}$/i.test(e.accent || '') ? e.accent : '#88D7C8',
}));
const template = readFileSync(TEMPLATE, 'utf8');
const hashOf = (f) => createHash('sha256').update(JSON.stringify(f) + template).digest('hex').slice(0, 16);

const planHtml = readFileSync(path.join(root, 'plan.html'), 'utf8');
function planPage(f, source = planHtml) {
  const swap = (html, from, to) => {
    if (html.split(from).length !== 2) throw new Error(`plan.html should hold this once: ${from}`);
    return html.replace(from, () => to);
  };
  const title = `A plan for ${f.name}`, card = `${ORIGIN}/share-cards/${f.id}.jpg`;
  const about = `See which ${f.name} sets your friend is catching, night by night.`;
  let h = source;
  // Every path in plan.html is relative to the site root.
  h = swap(h, '<meta charset="UTF-8">', '<meta charset="UTF-8">\n<base href="/">');
  h = swap(h, '<title>A festival plan · Plursky</title>', `<title>${esc(title)} · Plursky</title>`);
  for (const k of ['property="og:', 'name="twitter:']) {
    h = swap(h, `<meta ${k}title" content="A festival plan · Plursky">`, `<meta ${k}title" content="${esc(title)}">`);
    h = swap(h, `<meta ${k}description" content="See which sets your friend is catching, night by night.">`, `<meta ${k}description" content="${esc(about)}">`);
    h = swap(h, `<meta ${k}image" content="${ORIGIN}/og-card.png">`, `<meta ${k}image" content="${card}">`);
  }
  return h;
}

const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {};
const cardFile = (id) => path.join(root, 'share-cards', `${id}.jpg`);
const planFile = (id) => path.join(root, 'plan', id, 'index.html');
const staleCards = festivals.filter((f) => ledger[f.id] !== hashOf(f) || !existsSync(cardFile(f.id)));
const stalePlans = festivals.filter((f) => !existsSync(planFile(f.id)) || readFileSync(planFile(f.id), 'utf8') !== planPage(f));

if (check) {
  if (staleCards.length || stalePlans.length) {
    console.error(`✗ share cards: ${staleCards.length} card(s) and ${stalePlans.length} plan page(s) are stale (${[...new Set([...staleCards, ...stalePlans].map((f) => f.id))].slice(0, 5).join(', ')}). Run: node scripts/gen-share-cards.mjs`);
    process.exit(1);
  }
  console.log(`✓ share cards: ${festivals.length} festivals, each with its card and plan page`);
} else {
  for (const f of stalePlans) { mkdirSync(path.dirname(planFile(f.id)), { recursive: true }); writeFileSync(planFile(f.id), planPage(f)); }
  if (staleCards.length) {
    mkdirSync(path.dirname(LEDGER), { recursive: true });
    const { chromium } = await import('playwright');
    const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
    try {
      const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(TEMPLATE).href, { waitUntil: 'load' });
      for (const f of staleCards) {
        const fit = await page.evaluate(async (c) => {
          const q = (s) => document.querySelector(s), h1 = q('h1');
          document.body.style.setProperty('--accent', c.accent);
          h1.textContent = c.name; q('.when').textContent = c.dates; q('.where').textContent = c.place;
          await document.fonts.ready;
          // The longest names step down until they clear the wordmark and the edge.
          for (let px = 118; px >= 56; px -= 4) {
            h1.style.fontSize = `${px}px`;
            if (q('.name').getBoundingClientRect().top >= 120 && h1.scrollWidth <= h1.clientWidth) break;
          }
          const fonts = [...document.fonts].filter((x) => x.status === 'loaded').map((x) => x.family);
          return fonts.includes('Chivo') && fonts.includes('Geologica') && q('.name').getBoundingClientRect().top >= 110;
        }, f);
        if (!fit) throw new Error(`${f.id}: the words do not fit the card, or a font did not load`);
        await page.screenshot({ path: cardFile(f.id), type: 'jpeg', quality: 82 });
        ledger[f.id] = hashOf(f);
      }
    } finally { await browser.close(); }
    // Pages and cards are never deleted: a link someone sent keeps working.
    writeFileSync(LEDGER, `${JSON.stringify(Object.fromEntries(Object.entries(ledger).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`);
  }
  console.log(`[share-cards] drew ${staleCards.length} card(s), wrote ${stalePlans.length} plan page(s), ${festivals.length} festivals`);
}
