#!/usr/bin/env node
// Official tickets in the festival page hero (gen-festival-pages.mjs).
//
// A phone walk on 2026-12-13 found the only ticket link on /f/<id>/ was a
// 19px-tall text link about two screens down, in the facts grid. The hero now
// carries an "Official tickets" button. Pins, over every generated page: a
// page whose facts grid links official tickets has the hero button with the
// SAME href, a page without one has no button, and no past page has either
// (the generator drops ticketsUrl for past editions).
//
//   node scripts/test-f-hero-tickets.mjs
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let failed = 0, withTix = 0, pages = 0;
const bad = (m) => { failed++; console.error(`  ✗ ${m}`); };
for (const id of readdirSync(join(ROOT, "f"))) {
  const p = join(ROOT, "f", id, "index.html");
  if (!existsSync(p)) continue;
  pages++;
  const html = readFileSync(p, "utf8");
  const facts = [...html.matchAll(/<a href="([^"]+)" rel="noopener" data-plk-ticket="official">Official tickets<\/a>/g)].map(m => m[1]);
  const go = html.match(/<p class="go">([\s\S]*?)<\/p>/)?.[1] || "";
  const hero = [...go.matchAll(/<a class="btn" href="([^"]+)" rel="noopener" data-hero-tickets data-plk-ticket="official">Official tickets<\/a>/g)].map(m => m[1]);
  const past = /^<span class="chip chip-past">/.test(html.match(/<p class="meta">(.*)/)?.[1] || ""); // the page's own status: the FIRST meta line (later ones are past-edition cards)
  if (facts.length) withTix++;
  if (past && (facts.length || hero.length)) bad(`${id}: a past page links tickets`);
  if (facts.length && !(hero.length === 1 && hero[0] === facts[0])) bad(`${id}: facts link ${facts[0]} but the hero has ${hero.join(", ") || "no button"}`);
  if (!facts.length && hero.length) bad(`${id}: hero tickets button without a facts link`);
  if (hero.length && !/^https:\/\//.test(hero[0])) bad(`${id}: hero ticket link is not https`);
}
if (pages < 50) bad(`only ${pages} pages read (floor 50)`);
if (withTix < 20) bad(`only ${withTix} pages with tickets (floor 20, so a broken scan cannot pass empty)`);
if (failed) { console.error(`✗ hero tickets: ${failed} failed`); process.exit(1); }
console.log(`✓ hero tickets: ${withTix} of ${pages} festival pages carry an Official tickets button matching their facts link`);
