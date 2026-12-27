// Location in the iPhone app. WebKit asks for location in the name of the page's
// address, which is "localhost" there, on top of the iPhone's own question. This
// puts the same navigator.geolocation in front of the app's own plugin
// (LocationPlugin.swift), so every caller stays as it is and iOS asks once, for
// Plursky. The web, and an app build without the plugin, keep the browser's own.
function plurskyNativeGeolocation(plugin) {
  const watches = new Map();   // id → { ok, no, precise, timeout, maxAge, wait, heard }
  let nextId = 1, last = null, heard = false, started = false;
  let on = "";   // "", "coarse" or "precise": what the plugin was last asked for
  const err = (code, message) => ({ code, message, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3 });
  const tell = (fn, x) => { if (typeof fn === "function") { try { fn(x); } catch (e) { setTimeout(() => { throw e; }, 0); } } };
  const heardFix = w => { w.heard = true; if (w.wait) { clearTimeout(w.wait); w.wait = null; } };
  // A timeout counts from permission, not while the question is on screen.
  const arm = w => {
    if (w.timeout > 0 && w.timeout < Infinity && !w.wait && !w.heard) w.wait = setTimeout(() => { w.wait = null; w.heard = true; tell(w.no, err(3, "timeout")); }, w.timeout);
  };
  const listen = () => {
    if (heard) return;
    heard = true;
    plugin.addListener("started", () => { started = true; for (const w of watches.values()) arm(w); });
    plugin.addListener("position", p => {
      const { timestamp, ...c } = p;
      last = { coords: { altitude: null, altitudeAccuracy: null, heading: null, speed: null, ...c }, timestamp };
      // iOS may start with where the phone was a while ago; a caller waits for a
      // fix as new as it asked for, give or take ten seconds.
      const age = Date.now() - timestamp;
      for (const w of [...watches.values()]) if (age <= Math.max(w.maxAge, 10000)) { heardFix(w); tell(w.ok, last); }
    });
    plugin.addListener("error", e => { for (const w of [...watches.values()]) { heardFix(w); tell(w.no, err(e.code, e.message)); } });
  };
  // One request for everyone who is watching: precise if any of them needs it.
  const sync = () => {
    const want = watches.size ? ([...watches.values()].some(w => w.precise) ? "precise" : "coarse") : "";
    if (want === on) return;
    on = want;
    if (!want) started = false;
    (want ? plugin.start({ enableHighAccuracy: want === "precise" }) : plugin.stop())
      .catch(() => { if (want) for (const w of [...watches.values()]) tell(w.no, err(2, "unavailable")); });
  };
  const recent = o => last && o?.maximumAge > 0 && Date.now() - last.timestamp <= o.maximumAge ? last : null;
  const watchPosition = (ok, no, o) => {
    listen();
    const id = nextId++, w = { ok, no, precise: !!o?.enableHighAccuracy, timeout: o?.timeout, maxAge: o?.maximumAge || 0, wait: null, heard: false };
    watches.set(id, w);
    if (started) arm(w);
    const seen = recent(o);
    if (seen) setTimeout(() => { if (watches.get(id) === w) { heardFix(w); tell(ok, seen); } }, 0);
    // A second watcher that starts after a denial hears it too.
    if (on) on = "again";
    sync();
    return id;
  };
  const clearWatch = id => {
    const w = watches.get(id);
    if (!w) return;
    heardFix(w);
    watches.delete(id);
    sync();
  };
  const getCurrentPosition = (ok, no, o) => {
    const seen = recent(o);
    if (seen) { setTimeout(() => tell(ok, seen), 0); return; }
    let id = 0;
    const once = fn => x => { clearWatch(id); tell(fn, x); };
    id = watchPosition(once(ok), once(no), { ...o, maximumAge: 0 });
  };
  return { watchPosition, clearWatch, getCurrentPosition };
}
(function () {
  const cap = window.Capacitor;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.("PlurskyLocation") || !cap.Plugins?.PlurskyLocation) return;
  try { cap.Plugins.PlurskyLocation.stop().catch(() => {}); } catch {}   // a reload leaves no one watching
  try { Object.defineProperty(navigator, "geolocation", { configurable: true, value: plurskyNativeGeolocation(cap.Plugins.PlurskyLocation) }); } catch {}
})();
