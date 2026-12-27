#!/usr/bin/env node
// Acts a festival lists with `unlinked: true` have no source tying the name to
// a profile. An exact-name match can still be a stranger, so the app must not
// look them up by name: no face, no player, no gigs. Every other act keeps its
// lookups. The photo function is stubbed to offer a face for EVERY name, so a
// missing hold shows up as a photo.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
let checks = 0, failed = 0;
const check = (ok, msg) => { checks++; if (!ok) { failed++; console.log(`  ✗  ${msg}`); } };
const FID = "jackpot-2026", STUB_ID = "4tZwfgrHOc3mvqYlEYSvVi", FACE = "https://i.scdn.co/image/stub";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PORT = await new Promise((ok, no) => { const s = createServer(); s.once("error", no); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
  const ctx = await browser.newContext({ serviceWorkers: "block", viewport: { width: 393, height: 844 } });
  await wireVendor(ctx);
  const asked = [];
  // Any other site: record it, answer empty. Nothing leaves this machine.
  await ctx.route(u => !["127.0.0.1", "localhost"].includes(u.hostname) && !/unpkg|jsdelivr|cdnjs|googleapis|gstatic/.test(u.hostname), r => { asked.push(decodeURIComponent(r.request().url())); r.fulfill({ status: 200, contentType: "application/json", body: "{}" }); });
  await ctx.route("https://i.scdn.co/**", r => r.fulfill({ status: 200, contentType: "image/png", body: PNG }));
  await ctx.route("**/spotify-artist-image*", r => {
    asked.push(decodeURIComponent(r.request().url()));
    r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ url: FACE, spotifyId: STUB_ID }) });
  });
  await ctx.addInitScript(fid => {
    window.__plurskyPhotoProxyInTests = true;
    for (const [k, v] of Object.entries({ onboarded: "v1", active_festival_id: fid, active_festival_explicit: "1", cloud_nudge_seen: "1" })) localStorage.setItem(k, v);
  }, FID);
  const page = await ctx.newPage();
  await page.clock.setFixedTime(new Date("2026-12-24T18:00:00Z"));
  const errors = []; page.on("pageerror", e => errors.push(e.message));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?f=${FID}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(fid => window.FESTIVAL_CONFIG?.id === fid && window.ARTISTS?.length && typeof window._pushNav === "function", FID, { timeout: 60000 });

  const acts = await page.evaluate(() => window.ARTISTS.map(a => ({ id: a.id, name: a.name, day: a.day, unlinked: !!a.unlinked, held: window.nameLookupHeld(a.name) })));
  const held = acts.filter(a => a.unlinked), free = acts.filter(a => !a.unlinked);
  check(acts.length === 34 && [1, 2].every(d => acts.filter(a => a.day === d).length === 17), `34 acts, 17 a day (got ${acts.length})`);
  check(held.length > 0 && free.length > 0, "control: the festival has both unlinked and linked acts");
  check(acts.every(a => a.held === a.unlinked), `the hold covers exactly the unlinked acts (${acts.filter(a => a.held !== a.unlinked).map(a => a.name).join(", ")})`);
  check(await page.evaluate(n => window.nameLookupHeld(n.toLowerCase()) && !window.nameLookupHeld("") && !window.nameLookupHeld("Fisher"), held[0].name), "the hold ignores letter case and leaves other names alone");

  // The listener's own top artists can cache a namesake's face.
  await page.evaluate(([n, u]) => window.putArtistImage(n, u, "spotify", { spotifyId: "x" }), [held[0].name, FACE]);
  check(await page.evaluate(n => window.getArtistImage(n) === null, held[0].name), "a namesake's cached face is not shown for an unlinked act");

  const probe = await page.evaluate(async ([h, f]) => ({
    h: await Promise.all(h.map(n => window._fetchProxyPhoto(n))), f: await window._fetchProxyPhoto(f),
    match: window._spotifyExactArtist([{ name: h[0] }], h[0]), matchFree: !!window._spotifyExactArtist([{ name: f }], f),
  }), [held.map(a => a.name), free[0].name]);
  check(probe.h.every(x => x === null), "the photo function is never asked for an unlinked act");
  check(probe.f?.url === FACE && probe.matchFree, "control: a linked act still gets its photo");
  check(probe.match === null, "an exact-name Spotify result is refused for an unlinked act");

  // A namesake in the listener's library is not a match.
  const lib = await page.evaluate(([h, f]) => matchLineupArtists([{ name: h }, { name: f }]).map(a => a.name), [held[0].name, free[0].name]);
  check(lib.includes(free[0].name) && !lib.includes(held[0].name), `library match keeps the linked act and skips the unlinked one (got ${lib.join(", ")})`);

  // The hold belongs to the billing: at another festival, a name our records
  // give to someone else is looked up again; a name only Jackpot bills is not.
  const away = await page.evaluate(() => {
    const was = window.FESTIVAL_CONFIG; window.FESTIVAL_CONFIG = window._DATA_SETS["acl-2026"].config;
    const acts = window._DATA_SETS["jackpot-2026"].artists.filter(a => a.unlinked);
    const out = acts.map(a => ({ name: a.name, namesake: a.unlinked === "namesake", held: window.nameLookupHeld(a.name) }));
    window.FESTIVAL_CONFIG = was; return out;
  });
  check(away.some(a => a.namesake) && away.every(a => a.held === !a.namesake), `at another festival only names with no other artist stay held (${away.filter(a => a.held === a.namesake).map(a => a.name).join(", ")})`);

  // The act sheet, with the player tapped.
  const sheet = async act => {
    asked.length = 0;
    await page.evaluate(id => window._pushNav({ artist: id }), act.id);
    await page.locator("[data-spotify-player]").first().waitFor({ timeout: 15000 });
    const b = page.locator("[data-spotify-player] button").first();
    if (await b.count()) { await b.scrollIntoViewIfNeeded(); await b.click(); }
    await page.waitForFunction(() => /playing|missing|unlinked/.test(document.querySelector("[data-spotify-player]")?.dataset.spotifyPlayer || ""), null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
    const out = await page.evaluate(() => ({ phase: document.querySelector("[data-spotify-player]")?.dataset.spotifyPlayer, text: document.body.innerText, mixes: !!document.querySelector("[data-mixcloud-search]") }));
    const word = act.name.toLowerCase().split(/\W+/)[0];
    const hits = asked.filter(u => u.toLowerCase().includes(word));
    await page.evaluate(() => window._popNav && window._popNav()); await page.waitForTimeout(300);
    return { ...out, hits };
  };
  const h = await sheet(held.find(a => /hollow/i.test(a.name)) || held[0]);
  check(h.phase === "unlinked", `unlinked act: the player offers a search, not a namesake's songs (got ${h.phase})`);
  check(/confirmed which Spotify profile/i.test(h.text) && !/couldn't find|no setlists documented|no upcoming shows/i.test(h.text), "unlinked act: the sheet never reports a search it did not make");
  check(h.mixes, "unlinked act: the Mixcloud section offers its search, not a bare heading");
  check(!/day tba|day, stage/i.test(h.text), "the act sheet shows the published day, not Day TBA");
  check(h.hits.length === 0, `unlinked act: its sheet looks nothing up by name (${h.hits.slice(0, 3).join(" ")})`);
  // Two acts billed on their own share one printed slot (CUTDWN B2B Shogun):
  // one set, so no clash, both on the board, and neither plays "before" the other.
  const by = n => acts.find(a => a.name === n).id;
  const near = async n => {
    await page.evaluate(id => window._pushNav({ artist: id }), by(n));
    await page.locator("[data-artist-stage-night]").waitFor({ timeout: 15000 });
    await page.waitForFunction(n => [...document.querySelectorAll("[data-artist-stage-night] button")].some(b => b.getAttribute("aria-label").startsWith(`This set: ${n},`)), n, { timeout: 5000 });
    const out = await page.locator("[data-artist-stage-night] button").evaluateAll(bs => bs.map(b => b.getAttribute("aria-label").split(",")[0]));
    await page.evaluate(() => window._popNav && window._popNav()); await page.waitForTimeout(300);
    return out.join(" / ");
  };
  for (const [n, want] of Object.entries({
    CUTDWN: "Before: gothparade / This set: CUTDWN / Same set: Shogun / After: JUNKIE KID",
    Shogun: "Before: gothparade / This set: Shogun / Same set: CUTDWN / After: JUNKIE KID",
    gothparade: "Before: CRUNCHi / This set: gothparade / After: CUTDWN / After: Shogun",
  })) { const got = await near(n); check(got === want, `${n}: who plays around it (got ${got})`); }
  const clash = await page.evaluate(([c, s, l]) => {
    const f = id => window.ARTISTS.find(a => a.id === id);
    return [setsClash(f(c), f(s)), _schedClash(f(c), f(s)), setsClash(f(l), f(s)), _schedClash(f(l), f(s)), sameSet({ ...f(c), stage: null }, { ...f(s), stage: null })];
  }, [by("CUTDWN"), by("Shogun"), by("ALLEYCVT")]);
  check(!clash[0] && !clash[1], "two acts in one shared set do not clash");
  check(clash[2] && clash[3], "control: two overlapping sets on different stages still clash");
  check(!clash[4], "acts with no stage are never taken for one set");
  // A split someone saved between the two halves, before they were read as one set.
  const split = await page.evaluate(([c, s, l]) => {
    const f = id => window.ARTISTS.find(a => a.id === id), key = "jackpot-2026_attend_v1", was = localStorage.getItem(key);
    const saved = [c, s, l], win = x => { const w = attendWindow(f(x), undefined, saved); return `${w.start}-${w.end} ${w.partial}`; };
    localStorage.setItem(key, JSON.stringify({ [c]: { start: "22:00", end: "22:30", with: s }, [s]: { start: "22:30", end: "23:00", with: c } }));
    const old = [win(c), win(s)];
    localStorage.removeItem(key);
    const refused = splitNight(f(c), f(s), 22 * 60 + 30) === false && !localStorage.getItem(key);
    const real = splitNight(f(l), f(s), 22 * 60 + 20) && win(l);
    if (was == null) localStorage.removeItem(key); else localStorage.setItem(key, was);
    return { old, refused, real };
  }, [by("CUTDWN"), by("Shogun"), by("ALLEYCVT")]);
  check(split.old.every(w => w === "22:00-23:00 false"), `an old split inside a shared set no longer holds (got ${split.old.join(", ")})`);
  check(split.refused, "a shared set cannot be split between its own two acts");
  check(split.real === "21:50-22:20 true", `control: two different sets still split (got ${split.real})`);
  // My saved sets: BOTH acts of the shared slot carry the clash with a third set.
  const rows = await page.evaluate(ids => {
    const host = document.createElement("div"); document.body.append(host);
    const root = ReactDOM.createRoot(host), st = { saved: ids, artist: null };
    ReactDOM.flushSync(() => root.render(React.createElement(SavedByDay, { state: st, setState: () => {}, savedIds: ids })));
    const out = Object.fromEntries([...host.querySelectorAll("[data-saved-row]")].map(r => [r.dataset.savedRow, (r.innerText.match(/Clashes with ([^·]+) ·/) || [])[1] || null]));
    root.unmount(); host.remove(); return out;
  }, [by("ALLEYCVT"), by("CUTDWN"), by("Shogun"), by("gothparade")]);
  check(rows[by("CUTDWN")] === "ALLEYCVT" && rows[by("Shogun")] === "ALLEYCVT" && rows[by("gothparade")] === null, `both acts of a shared set name the third set they clash with (got ${JSON.stringify(rows)})`);
  await page.clock.setFixedTime(new Date("2026-12-27T06:15:00Z"));
  const board = await page.evaluate(() => { try { _nowCache = null; } catch {} return duoStageNowNext().find(r => r.stage.name === "The Vault"); });
  check(board?.onAll?.map(a => a.name).sort().join() === "CUTDWN,Shogun" && board.nextAll.map(a => a.name).join() === "JUNKIE KID", `the stage board names both acts of a shared set (got ${JSON.stringify(board?.onAll?.map(a => a.name))})`);
  // The strip, the plan card and the map card, with only the second act saved: both are named, the saved one first.
  const shown = async (at, saved) => { await page.clock.setFixedTime(new Date(at)); return page.evaluate(([saved, stage]) => {
    try { _nowCache = null; } catch {}
    const draw = (C, props) => { const host = document.createElement("div"); document.body.append(host); const root = ReactDOM.createRoot(host); let to = null;
      ReactDOM.flushSync(() => root.render(React.createElement(C, { state: { saved }, setState: s => { to = s.artist; }, ...props })));
      return { host, tap: el => { ReactDOM.flushSync(() => el.click()); return to; }, end: () => { root.unmount(); host.remove(); } }; };
    const vault = STAGES.find(s => s.name === stage), a = draw(LiveAcrossStrip, { strip: liveAcrossStages() }), b = draw(DuoPlanCard, { plan: [], onOpenNight() {} });
    const cell = [...a.host.querySelectorAll("button")][STAGES.indexOf(vault)], card = b.host.querySelector("[data-duo-plan]"), main = card.querySelector("button[aria-label*='Vault']");
    const out = { strip: cell.innerText.replace(/\s+/g, " "), opens: a.tap(cell), plan: main?.innerText.replace(/\s+/g, " "), label: main?.getAttribute("aria-label"), faces: main?.querySelector("[data-pair]")?.dataset.pair };
    a.end(); b.end(); return out;
  }, [saved, "The Vault"]); };
  const onNow = await shown("2026-12-27T06:15:00Z", [by("Shogun")]), soon = await shown("2026-12-27T05:45:00Z", [by("Shogun")]), alone = await shown("2026-12-27T07:15:00Z", [by("JUNKIE KID")]);
  check(/Shogun \+ CUTDWN/.test(onNow.strip) && onNow.opens === by("Shogun"), `the live strip names both and opens the saved one (got ${JSON.stringify(onNow)})`);
  check(/Shogun \+ CUTDWN/.test(onNow.plan) && /^Shogun \+ CUTDWN, The Vault, live/.test(onNow.label) && onNow.faces === "Shogun + CUTDWN", "the plan card names both, with both faces");
  check(/Shogun \+ CUTDWN/.test(soon.plan), `and before it starts (got ${soon.plan})`);
  check(/JUNKIE KID/.test(alone.strip) && !/\+/.test(alone.strip + alone.plan) && !alone.faces, `control: a set of one act names one (got ${JSON.stringify(alone)})`);
  // A long billing is shortened on the card and read out in full.
  const long = await page.evaluate(id => {
    const a = ARTISTS.find(x => x.id === id), was = a.name; a.name = "Aa b3b Bb b3b Cc";
    try { const host = document.createElement("div"), root = ReactDOM.createRoot(host); ReactDOM.flushSync(() => root.render(React.createElement(DuoPlanCard, { state: { saved: [id] }, setState() {}, plan: [], onOpenNight() {} })));
      const el = host.querySelector("button[aria-label^='Aa']"), out = [el?.getAttribute("aria-label").split(",")[0], el?.querySelector(".duo-name")?.textContent]; root.unmount(); return out; } finally { a.name = was; }
  }, by("JUNKIE KID"));
  check(long[0] === "Aa b3b Bb b3b Cc" && long[1] !== long[0], `a long billing is read out in full (got ${long.join(" | ")})`);
  await page.clock.setFixedTime(new Date("2026-12-27T06:15:00Z"));
  const mapCard = await page.evaluate(([c, s]) => {
    try { _nowCache = null; } catch {}
    const host = document.createElement("div"); document.body.append(host); const root = ReactDOM.createRoot(host), no = () => {}; let to = null;
    ReactDOM.flushSync(() => root.render(React.createElement(StageLineupSheet, { stage: STAGES.find(x => x.name === "The Vault"), nowAtStage: ARTISTS.find(a => a.id === c), walk: { lo: 1, hi: 2 }, dist: 1, distM: null, peek: false, setPeek: no, onClose: no, onOpenArtist: id => { to = id; }, onGoHere: no, stageSaved: false, onToggleSave: no, state: { saved: [s] }, setState: no })));
    const el = host.querySelector("[data-on-stage-now]"), text = el?.innerText.replace(/\s+/g, " "); el?.click(); root.unmount(); host.remove(); return { text, to };
  }, [by("CUTDWN"), by("Shogun")]);
  check(/Shogun \+ CUTDWN/.test(mapCard.text) && mapCard.to === by("Shogun"), `the map's card for the stage names both (got ${JSON.stringify(mapCard)})`);
  await page.clock.setFixedTime(new Date("2026-12-24T18:00:00Z"));

  // The guide says "Save the acts you want to see": saving works.
  await page.evaluate(id => window._pushNav({ artist: id }), free[0].id);
  await page.getByRole("button", { name: /add to lineup/i }).first().click();
  await page.waitForFunction(([k, id]) => (localStorage.getItem(k) || "").includes(id), [`${FID}_saved_v1`, free[0].id], { timeout: 5000 }).catch(() => {});
  check(await page.evaluate(([k, id]) => (localStorage.getItem(k) || "").includes(id), [`${FID}_saved_v1`, free[0].id]), "an act can be saved");
  await page.evaluate(() => window._popNav && window._popNav()); await page.waitForTimeout(300);
  const f = await sheet(free.find(a => /whethan/i.test(a.name)) || free[0]);
  check(f.phase === "playing" && f.hits.length > 0, `control: a linked act's sheet still looks up and plays (got ${f.phase}, ${f.hits.length} lookups)`);

  // The sheet stays mounted between artists: a slow answer for a linked act
  // must not fill the unlinked act opened after it.
  await ctx.route("https://api.mixcloud.com/**", async r => { await new Promise(ok => setTimeout(ok, 1200)); await r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ data: [{ key: "/x/late/", name: "LATE MIX", user: { name: lateAct }, play_count: 5, audio_length: 60, created_time: "2026-01-01T00:00:00Z", pictures: {} }] }) }).catch(() => {}); });
  let lateAct = ""; // the mix is by the act it was looked up for
  const late = async (first, then) => {
    lateAct = first.name;
    await page.evaluate(id => window._pushNav({ artist: id }), first.id);
    await page.waitForTimeout(250);
    if (then) await page.evaluate(id => window._pushNav({ artist: id }), then.id);
    await page.waitForTimeout(2600);
    const seen = await page.evaluate(() => document.body.innerText.includes("LATE MIX"));
    await page.evaluate(n => { for (let i = 0; i < n; i++) window._popNav(); }, then ? 2 : 1); await page.waitForTimeout(300);
    return seen;
  };
  const fresh = free.filter(a => a !== free[0] && !/whethan/i.test(a.name));
  // A mix is an act's own only when its title or its uploader carries the whole
  // name: "Dj Kofland" is not Kofla, and accents and "&" do not hide a match.
  const own = await page.evaluate(() => [
    [{ name: "Summer set", user: { name: "Dj Kofland" } }, "Kofla", false], [{ name: "Kofla at EDC", user: { name: "x" } }, "Kofla", true],
    [{ name: "x", user: { name: "TIËSTO" } }, "Tiesto", true], [{ name: "Above and Beyond, Group Therapy", user: null }, "Above & Beyond", true],
    [{ name: "Chris at Lake Como", user: { name: "x" } }, "Chris Lake", false],
    [{ name: "Radio 12", user: { name: "ChrisLake" } }, "Chris Lake", true], [{ name: "Radio 12", user: { name: "BBR", username: "chrislake" } }, "Chris Lake", true],
    [{ name: "ASAP Rocky live", user: { name: "x" } }, "A$AP Rocky", true], [{ name: "MO at Roskilde", user: { name: "x" } }, "MØ", true], [{ name: "x", user: { name: "ChrisLakeFans" } }, "Chris Lake", false], [{ name: "anything", user: { name: "x" } }, "", false],
  ].filter(([it, act, want]) => _mixNames(it, act) !== want).map(([it, act]) => `${act}: ${it.name} / ${it.user?.name}`));
  check(own.length === 0, `a mix belongs to the act it names (${own.join("; ")})`);
  check(await late(fresh[0]), "control: a linked act's sheet shows its mix when the answer arrives");
  check(!(await late(fresh[1], held[1])), "an unlinked act never shows the previous act's late answer");

  // Previews: one visit, one sound. Leaving stops it, and an answer from an
  // earlier visit to the same act never starts by itself.
  await page.evaluate(() => {
    window.__sounds = [];
    window.Audio = class { constructor(u) { this.on = false; this.volume = 1; window.__sounds.push(this); } play() { this.on = true; return Promise.resolve(); } pause() { this.on = false; } };
    window.fetchPreviewUrl = n => new Promise(ok => setTimeout(() => ok({ url: "data:,", name: n }), 700));
    localStorage.setItem("spotify_token", "test"); localStorage.setItem("spotify_expires", String(Date.now() + 3600000));
  });
  const go = a => page.evaluate(id => window._pushNav({ artist: id }), a.id);
  const sounding = () => page.evaluate(() => window.__sounds.filter(s => s.on).length);
  const play = page.getByRole("button", { name: "Play preview" });
  await go(fresh[2]); await play.click(); await page.waitForTimeout(1000);
  check(await sounding() === 1, "control: the preview plays on a linked act");
  await go(held[1]); await page.waitForTimeout(700);
  await page.waitForFunction(() => !window.__sounds.some(s => s.on) && !document.querySelector('[aria-label="Pause preview"]'), null, { timeout: 8000 }).catch(() => {});
  check(await sounding() === 0 && await page.getByRole("button", { name: "Pause preview" }).count() === 0, "moving to an unlinked act stops the preview and its Pause button");
  await go(fresh[3]); await play.click(); await go(held[1]); await page.waitForTimeout(100); await go(fresh[3]); await page.waitForTimeout(1100);
  check(await sounding() === 0, "an abandoned request does not start playing on the next visit");
  await page.evaluate(() => { for (let i = 0; i < 5; i++) window._popNav(); localStorage.removeItem("spotify_token"); }); await page.waitForTimeout(300);

  // Last.fm's similar artists: a namesake is not the unlinked act.
  const similar = (a, names) => page.evaluate(([a, names]) => {
    const key = `lfm_${a.name.toLowerCase().replace(/\W+/g, "_")}_v2`;
    localStorage.setItem(key, JSON.stringify({ fetchedAt: Date.now(), data: { listeners: 5, playcount: 5, tags: [], bio: "", similar: names.map(name => ({ name })), topTrackNames: [], url: null } }));
  }, [a, names]);
  await similar(fresh[4], [held[0].name, "Hollow", free[0].name]);
  await go(fresh[4]); await page.waitForTimeout(700);
  const web = await page.evaluate(() => document.body.innerText.match(/(\d+) also at/i)?.[1]);
  check(web === "1", `the similar-artists web links the linked act only (got ${web})`);
  await page.evaluate(() => window._popNav()); await page.waitForTimeout(300);

  // The recap reads cached Spotify numbers by name, and the playlist message
  // speaks only for acts it searched.
  const words = await page.evaluate(([h, f]) => {
    localStorage.setItem("spotify_artist_data_v1", JSON.stringify({ [h.name.toLowerCase()]: { popularity: 9 }, [f.name.toLowerCase()]: { popularity: 50 } }));
    window.markAttended(String(h.day), h.id); window.markAttended(String(f.day), f.id);
    const r = _computeRecap({ saved: [] });
    const msg = skipped => appleMusicFailureMessage({ ok: false, reason: "no_tracks", skipped });
    return { caught: r.caughtArtists?.length, gem: r.hiddenGem?.name, top: r.topByPop?.name, msg: msg([{ name: "Held", reason: "unlinked" }, { name: "Asked", reason: "no_match" }]), none: appleMusicFailureMessage({ ok: false, reason: "unlinked" }) };
  }, [held[0], free[0]]);
  check(words.gem === free[0].name && words.top === free[0].name, `the recap ignores a namesake's popularity (got ${JSON.stringify(words)})`);
  check(/credited to Asked\.$/.test(words.msg) && /haven't confirmed/.test(words.none), `the playlist message names only acts it searched (got ${words.msg})`);
  check(errors.length === 0, `no page errors (got ${JSON.stringify(errors.slice(0, 3))})`);
  if (process.argv[2]) {   // screenshots, by hand only
    const shot = async n => { await page.waitForTimeout(700); await page.screenshot({ path: join(process.argv[2], n + ".png") }); };
    await shot("today");
    await page.evaluate(id => window._pushNav({ artist: id }), held.find(a => /hollow/i.test(a.name)).id); await shot("sheet");
    await page.evaluate(() => window._popNav()); await page.waitForTimeout(300);
    await page.getByText(/^lineup$/i).last().click().catch(() => {}); await shot("lineup");
    await page.getByText(/^map$/i).last().click().catch(() => {}); await page.waitForTimeout(1500); await shot("map");
  }
  // An act our records already hold from another edition keeps its lookups
  // there: only "namesake" limits the hold to one festival.
  {
    const reg = JSON.parse(readFileSync(join(ROOT, "data/artists/registry.json"), "utf8")), recs = Array.isArray(reg) ? reg : Object.values(reg.artists || reg);
    const known = new Map(); for (const r of recs) for (const b of r.billings || []) known.set(b, r.billings.length);
    const flagged = await page.evaluate(() => Object.entries(window._DATA_SETS).flatMap(([f, d]) => (d.artists || []).filter(a => a.unlinked).map(a => ({ key: `${f}:${a.id}`, name: a.name, wide: a.unlinked !== "namesake" }))));
    const wrong = flagged.filter(a => a.wide && known.get(a.key) > 1);
    check(flagged.length > 40 && wrong.length === 0, `acts with other billings are held at one festival only (${wrong.map(a => a.name).join(", ")})`);
  }
  // The act sheet's B2B tabs look up one half at a time: an unlinked pair holds both.
  const pair = await page.evaluate(() => {
    const was = window.FESTIVAL_CONFIG; window.FESTIVAL_CONFIG = window._DATA_SETS["lights-all-night-2026"].config;
    const out = ["NULLPVTH B2B KITTY TRIGGER", "NULLPVTH", "KITTY TRIGGER", "Tiësto"].map(n => window.nameLookupHeld(n));
    window.FESTIVAL_CONFIG = was; return out.join();
  });
  check(pair === "true,true,true,false", `an unlinked B2B holds each half too, and nobody else (${pair})`);
  // Stages with no position are counted, never drawn in the map's corner.
  {
    const p2 = await ctx.newPage(); p2.on("pageerror", e => errors.push(e.message));
    await p2.addInitScript(() => localStorage.setItem("active_festival_id", "decadence-arizona-2026"));
    await p2.goto(`http://127.0.0.1:${PORT}/index.html?f=decadence-arizona-2026`, { waitUntil: "domcontentloaded" });
    await p2.waitForFunction(() => window.FESTIVAL_CONFIG?.id === "decadence-arizona-2026" && typeof MemoriesMapLens === "function", null, { timeout: 60000 });
    const r = await p2.evaluate(async () => {
      const draw = async moments => { const el = document.body.appendChild(document.createElement("div")); ReactDOM.createRoot(el).render(React.createElement(MemoriesMapLens, { moments })); await new Promise(ok => setTimeout(ok, 300)); return { pins: el.querySelectorAll("circle").length, text: el.textContent }; };
      const acts = ARTISTS.filter(a => a.stage), one = acts[0], two = acts.find(a => a.stage !== one.stage);
      const m = [one, two].map((a, i) => ({ id: "m" + i, photoId: "p" + i, artistId: a.id }));
      const none = await draw(m); STAGES.find(s => s.id === one.stage).x = 40; STAGES.find(s => s.id === one.stage).y = 60;
      return { none, some: await draw(m) };
    });
    check(r.none.pins === 0 && /NO LOCATED MOMENTS/.test(r.none.text), `no pin is drawn for a stage without a position (${r.none.pins})`);
    check(r.some.pins === 2 && /\+1 MOMENT NOT ON THE MAP/.test(r.some.text), `a placed stage draws its pin and the other is counted (${JSON.stringify(r.some)})`);
    await p2.close();
  }
  await browser.close();
} finally { server.kill(); }
console.log(`  ${failed ? "✗" : "✓"}  unlinked acts: ${checks - failed}/${checks} checks`);
process.exit(failed ? 1 : 0);
