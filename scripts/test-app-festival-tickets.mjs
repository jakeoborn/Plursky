#!/usr/bin/env node
// Official festival tickets on the app's Today screen (home.jsx).
//
// The /f/ pages print officialEvent.tickets as "Official tickets", but the
// app never showed it: a phone walk on 2026-12-13 found no ticket link on
// Today for any festival starting within 30 days. Pins: the URL helper
// passes only https; the Before you go row exists, is hidden after the
// festival, and renders as an outbound link (not a button that does nothing);
// and every ticket URL in the data is https, so none is silently dropped.
//
//   node scripts/test-app-festival-tickets.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(ROOT, "home.jsx"), "utf8");
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log(`  ✓ ${msg}`); else { failed++; console.error(`  ✗ ${msg}`); } };
const grab = re => { const m = src.match(re); if (!m) { console.error(`✗ not found in home.jsx: ${re}`); process.exit(1); } return m[0]; };

const helper = grab(/function _officialTicketsUrl\(\) \{[\s\S]*?\n\}\n/);
const url = (oe) => { const ctx = { FESTIVAL_CONFIG: { officialEvent: oe } }; vm.createContext(ctx); vm.runInContext(helper + "globalThis.r = _officialTicketsUrl();", ctx); return ctx.r; };

console.log("Ticket URL");
ok(url({ tickets: "https://thailand.edc.com/en/tickets/" }) === "https://thailand.edc.com/en/tickets/", "an https ticket page is used as is");
ok(url({ tickets: "http://example.com/" }) === null, "http is refused");
ok(url({ tickets: "javascript:alert(1)" }) === null, "javascript: is refused");
ok(url({}) === null && url(undefined) === null, "no ticket page: no row");

console.log("Today wiring");
const row = grab(/\{ id: "tickets",[^\n]*\}/);
ok(/!isPostFestival && _officialTicketsUrl\(\) && \{ id: "tickets"/.test(src), "the Tickets row shows only before and during the festival, and only with a URL");
ok(/href: _officialTicketsUrl\(\)/.test(row), "the row carries the ticket URL as href");
ok(/onClick, href \}\) => \(\{[^\n]*href \}\)\)/.test(src), "utilityLinks passes href through to NpUtility");
const util = grab(/function NpUtility\(\{ eyebrow, links \}\) \{[\s\S]*?\n\}\n/);
ok(/l\.href \? \([\s\S]*?<a [^>]*href=\{l\.href\} target="_blank" rel="noopener noreferrer"/.test(util), "NpUtility renders an href row as an outbound <a target=_blank> (the artist TICKETS pattern)");
ok(/text-decoration:none/.test(readFileSync(join(ROOT, "index.html"), "utf8").match(/\.np-link\{[^}]*\}/)?.[0] || ""), ".np-link drops the link underline, so the row matches its neighbours");

console.log("Ticket URLs in the data");
const files = [join(ROOT, "data.jsx"), ...readdirSync(join(ROOT, "data/festivals")).filter(f => f.endsWith(".js")).map(f => join(ROOT, "data/festivals", f))];
let seen = 0;
for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/officialEvent:\s*\{[^}]*?\btickets:\s*"([^"]*)"/g)) {
  seen++;
  if (url({ tickets: m[1] }) !== m[1]) ok(false, `${f.replace(ROOT + "/", "")}: ${m[1]} would be dropped`);
}
ok(seen >= 10, `${seen} festival ticket URLs checked (floor 10, so a broken scan cannot pass empty)`);

if (failed) { console.error(`✗ app festival tickets: ${failed} failed`); process.exit(1); }
console.log(`✓ app festival tickets: Today links the official ticket page; ${seen} data URLs pass`);
