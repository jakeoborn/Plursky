#!/usr/bin/env node
// Draws og-card.png (1200 x 630), the picture shown when a plursky.com link is
// texted or shared, from scripts/templates/og-card.html: the welcome page's
// headline over the same dusk field. Also first/og.png, for /first/, from
// scripts/templates/og-first.html, and birthday/og.png from og-birthday.html.
//
//     node scripts/gen-og-card.mjs
//
// Needs Playwright and a Chromium (CHROME_PATH overrides which one).
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const [from, to] of [['og-card.html', 'og-card.png'], ['og-first.html', 'first/og.png'], ['og-birthday.html', 'birthday/og.png']]) {
  await page.goto(pathToFileURL(path.join(root, 'scripts/templates', from)).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  if (!await page.evaluate(() => document.fonts.check('800 100px Chivo') && [...document.fonts].some((f) => f.family === 'Chivo' && f.status === 'loaded'))) throw new Error('Chivo did not load');
  await page.screenshot({ path: path.join(root, to) });
  console.log(`[og-card] wrote ${to}`);
  }
} finally { await browser.close(); }
