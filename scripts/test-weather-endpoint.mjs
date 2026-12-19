#!/usr/bin/env node
// NWS weather lookups (home.jsx fetchEdcForecast / fetchHourlyForecast).
//
// api.weather.gov covers the US only, so festivals abroad carry
// weatherEndpoint: null. Before this gate, fetch(null) asked the site for
// "/null" and logged a 404 on every open of EDC Thailand, Day Zero Tulum and
// DWP (seen live 2026-12-13). Pins: no endpoint -> no request at all; a US
// endpoint -> the request goes to that exact URL; and every endpoint in the
// data passes the guard, so it can never silence a real US forecast.
//
//   node scripts/test-weather-endpoint.mjs
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = readFileSync(join(ROOT, "home.jsx"), "utf8");
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log(`  ✓ ${msg}`); else { failed++; console.error(`  ✗ ${msg}`); } };
const grab = re => { const m = src.match(re); if (!m) { console.error(`✗ not found in home.jsx: ${re}`); process.exit(1); } return m[0]; };

const code = [
  grab(/function _nwsEndpoint\(\) \{[\s\S]*?\n\}\n/),
  grab(/async function fetchEdcForecast\(\) \{[\s\S]*?\n\}\n/),
  grab(/async function fetchHourlyForecast\(\) \{[\s\S]*?\n\}\n/),
  "globalThis.out = { _nwsEndpoint, fetchEdcForecast, fetchHourlyForecast };",
].join("\n");

async function run(endpoint) {
  const calls = [];
  const store = new Map();
  const ctx = {
    FESTIVAL_CONFIG: { id: "x", weatherEndpoint: endpoint },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    fetch: async (u) => { calls.push(String(u)); return { ok: false, json: async () => null }; },
    Date, JSON, console,
  };
  vm.createContext(ctx); vm.runInContext(code, ctx);
  const a = await ctx.out.fetchEdcForecast();
  const b = await ctx.out.fetchHourlyForecast();
  return { calls, a, b, guard: ctx.out._nwsEndpoint() };
}

console.log("Weather lookups");
for (const [label, ep] of [["null", null], ["missing", undefined], ["empty", ""], ["not NWS", "https://example.com/points/1,2"]]) {
  const r = await run(ep);
  ok(r.calls.length === 0 && r.a === null && r.b === null, `${label} endpoint: no request, both lookups return null (requests: ${r.calls.join(", ") || "none"})`);
}
const US = "https://api.weather.gov/points/34.0854,-117.2926";
const r = await run(US);
ok(r.calls.length === 2 && r.calls.every(u => u === US), `US endpoint: both lookups request it (${r.calls.length} requests)`);

console.log("Every endpoint in the data passes the guard");
const files = [join(ROOT, "data.jsx"), ...readdirSync(join(ROOT, "data/festivals")).filter(f => f.endsWith(".js")).map(f => join(ROOT, "data/festivals", f))];
let seen = 0;
for (const f of files) for (const m of readFileSync(f, "utf8").matchAll(/weatherEndpoint:\s*"([^"]*)"/g)) {
  seen++;
  const g = await run(m[1]);
  if (g.guard !== m[1]) ok(false, `${f.replace(ROOT + "/", "")}: ${m[1]} would be skipped`);
}
ok(seen >= 10, `${seen} US endpoints checked (floor 10, so a broken scan cannot pass empty)`);

if (failed) { console.error(`✗ weather endpoint: ${failed} failed`); process.exit(1); }
console.log(`✓ weather endpoint: no request without a US endpoint; ${seen} data endpoints pass`);
