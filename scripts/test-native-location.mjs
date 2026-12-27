#!/usr/bin/env node
// The iPhone app's navigator.geolocation (native-location.jsx), on a fake plugin:
// the same callbacks, errors and timeouts callers get from a browser, one native
// request however many are watching, and nothing running once nobody is.
// The web keeps the browser's own. The Swift half is checked for its shape only.
//
//   node scripts/test-native-location.mjs
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const SRC = read("build/native-location.js");
const wait = ms => new Promise(r => setTimeout(r, ms));
function boot({ native = true, plugin = true } = {}) {
  const calls = [], hear = {};
  const P = { start: async o => { calls.push(o.enableHighAccuracy ? "precise" : "coarse"); }, stop: async () => { calls.push("stop"); }, addListener: (n, f) => { hear[n] = f; } };
  const own = { own: true }, navigator = { geolocation: own };
  const window = { Capacitor: { isNativePlatform: () => native, isPluginAvailable: () => plugin, Plugins: { PlurskyLocation: P } } };
  vm.runInNewContext(SRC, { window, navigator, setTimeout, clearTimeout, Date, console });
  const say = (n, d = {}) => hear[n]?.(d);
  return { g: navigator.geolocation, own, calls, say, fix: (o = {}) => say("position", { latitude: 1, longitude: 2, accuracy: 5, timestamp: Date.now(), ...o }) };
}

// Only the iPhone app with the plugin is changed.
for (const o of [{ native: false }, { plugin: false }]) { const b = boot(o); assert.equal(b.g, b.own, "the browser's own location stays"); }

const b = boot(), got = [], bad = [];
assert.deepEqual(b.calls, ["stop"], "a reload stops what the last page asked for");
const a = b.g.watchPosition(p => got.push(p), e => bad.push(e.code), { enableHighAccuracy: false, timeout: 60 });
assert.equal(b.calls.at(-1), "coarse");
await wait(120);
assert.deepEqual(bad, [], "no timeout while the permission question is open");
b.say("started"); b.fix();
await wait(120);
assert.deepEqual([got.length, bad.length], [1, 0], "a fix before the timeout ends it");
assert.deepEqual({ ...got[0].coords }, { altitude: null, altitudeAccuracy: null, heading: null, speed: null, latitude: 1, longitude: 2, accuracy: 5 });
const c = b.g.watchPosition(() => {}, () => {}, { enableHighAccuracy: true });
assert.equal(b.calls.at(-1), "precise", "one precise watcher makes the request precise");
b.g.clearWatch(c);
assert.equal(b.calls.at(-1), "coarse", "and it goes back");
const n = b.calls.length;
b.g.clearWatch(a);
assert.deepEqual(b.calls.slice(n), ["stop"], "nobody watching: stopped");
b.fix(); assert.equal(got.length, 1, "a cleared watcher hears nothing");

// One fix: a recent one is reused, else it asks once and stops.
let one = 0; b.g.getCurrentPosition(() => one++, null, { maximumAge: 10000 }); await wait(5);
assert.deepEqual([one, b.calls.length], [1, n + 1], "a recent fix needs no request");
b.g.getCurrentPosition(() => one++, null, { maximumAge: 0 }); b.say("started"); b.fix(); b.fix();
assert.equal(one, 2, "one answer"); assert.equal(b.calls.at(-1), "stop");
let late; b.g.getCurrentPosition(() => {}, e => { late = e.code; }, { timeout: 30 }); b.say("started"); await wait(60);
assert.equal(late, 3, "no fix in time is a timeout"); assert.equal(b.calls.at(-1), "stop");
const old = []; const h = b.g.watchPosition(p => old.push(p.timestamp), null, { maximumAge: 3600e3 }); let fresh = 0;
b.g.getCurrentPosition(() => fresh++, null, {}); b.fix({ timestamp: Date.now() - 1800e3 });
assert.deepEqual([old.length, fresh], [1, 0], "an old first fix goes only to a caller that takes one that old");
b.fix(); assert.equal(fresh, 1); b.g.clearWatch(h);
let no; b.g.getCurrentPosition(() => {}, e => { no = e.code; }, {}); b.say("error", { code: 1, message: "denied" });
assert.equal(no, 1, "a denial is code 1");

const swift = read("ios/App/App/LocationPlugin.swift");
assert.ok(/jsName = "PlurskyLocation"/.test(swift) && /requestWhenInUseAuthorization/.test(swift));
assert.ok(!/allowsBackgroundLocationUpdates|requestAlwaysAuthorization|write\(to/.test(swift), "in front only, and no fix is kept");
assert.ok(/registerPluginInstance\(LocationPlugin\(\)\)/.test(read("ios/App/App/PlurskyBridgeViewController.swift")), "the app registers the plugin");
assert.equal(read("ios/App/App.xcodeproj/project.pbxproj").split("LocationPlugin.swift").length - 1, 6, "Xcode builds the file");
console.log("ok: the app's location answers like the browser's, asks once and stops when nobody is watching");
