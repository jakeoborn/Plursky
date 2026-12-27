function plurskyNativeGeolocation(plugin) {
  var watches = new Map();
  var nextId = 1,
    last = null,
    heard = false,
    started = false;
  var on = "";
  var err = (code, message) => ({
    code,
    message,
    PERMISSION_DENIED: 1,
    POSITION_UNAVAILABLE: 2,
    TIMEOUT: 3
  });
  var tell = (fn, x) => {
    if (typeof fn === "function") {
      try {
        fn(x);
      } catch (e) {
        setTimeout(() => {
          throw e;
        }, 0);
      }
    }
  };
  var heardFix = w => {
    w.heard = true;
    if (w.wait) {
      clearTimeout(w.wait);
      w.wait = null;
    }
  };
  var arm = w => {
    if (w.timeout > 0 && w.timeout < Infinity && !w.wait && !w.heard) w.wait = setTimeout(() => {
      w.wait = null;
      w.heard = true;
      tell(w.no, err(3, "timeout"));
    }, w.timeout);
  };
  var listen = () => {
    if (heard) return;
    heard = true;
    plugin.addListener("started", () => {
      started = true;
      for (var w of watches.values()) arm(w);
    });
    plugin.addListener("position", p => {
      var {
        timestamp,
        ...c
      } = p;
      last = {
        coords: {
          altitude: null,
          altitudeAccuracy: null,
          heading: null,
          speed: null,
          ...c
        },
        timestamp
      };
      var age = Date.now() - timestamp;
      for (var w of [...watches.values()]) if (age <= Math.max(w.maxAge, 10000)) {
        heardFix(w);
        tell(w.ok, last);
      }
    });
    plugin.addListener("error", e => {
      for (var w of [...watches.values()]) {
        heardFix(w);
        tell(w.no, err(e.code, e.message));
      }
    });
  };
  var sync = () => {
    var want = watches.size ? [...watches.values()].some(w => w.precise) ? "precise" : "coarse" : "";
    if (want === on) return;
    on = want;
    if (!want) started = false;
    (want ? plugin.start({
      enableHighAccuracy: want === "precise"
    }) : plugin.stop()).catch(() => {
      if (want) for (var w of [...watches.values()]) tell(w.no, err(2, "unavailable"));
    });
  };
  var recent = o => last && o?.maximumAge > 0 && Date.now() - last.timestamp <= o.maximumAge ? last : null;
  var watchPosition = (ok, no, o) => {
    listen();
    var id = nextId++,
      w = {
        ok,
        no,
        precise: !!o?.enableHighAccuracy,
        timeout: o?.timeout,
        maxAge: o?.maximumAge || 0,
        wait: null,
        heard: false
      };
    watches.set(id, w);
    if (started) arm(w);
    var seen = recent(o);
    if (seen) setTimeout(() => {
      if (watches.get(id) === w) {
        heardFix(w);
        tell(ok, seen);
      }
    }, 0);
    if (on) on = "again";
    sync();
    return id;
  };
  var clearWatch = id => {
    var w = watches.get(id);
    if (!w) return;
    heardFix(w);
    watches.delete(id);
    sync();
  };
  var getCurrentPosition = (ok, no, o) => {
    var seen = recent(o);
    if (seen) {
      setTimeout(() => tell(ok, seen), 0);
      return;
    }
    var id = 0;
    var once = fn => x => {
      clearWatch(id);
      tell(fn, x);
    };
    id = watchPosition(once(ok), once(no), {
      ...o,
      maximumAge: 0
    });
  };
  return {
    watchPosition,
    clearWatch,
    getCurrentPosition
  };
}
(function () {
  var cap = window.Capacitor;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.("PlurskyLocation") || !cap.Plugins?.PlurskyLocation) return;
  try {
    cap.Plugins.PlurskyLocation.stop().catch(() => {});
  } catch {}
  try {
    Object.defineProperty(navigator, "geolocation", {
      configurable: true,
      value: plurskyNativeGeolocation(cap.Plugins.PlurskyLocation)
    });
  } catch {}
})();