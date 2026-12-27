// Plursky web analytics: anonymous page views plus seven named events (EVENTS),
// sent to PostHog (US cloud). Plain JS, loaded by index.html and by the
// generated /f/, /artists/, /genres/ and /welcome/ pages.
//
// What it does NOT do, by construction (privacy.html describes this):
//  - Nothing runs in the iOS app. The App Store privacy label says the app
//    collects no data, so the native shell gets a no-op plurskyTrack.
//  - No cookies and no localStorage. PostHog keeps its random visitor id in
//    sessionStorage, so it lives for one browser tab and is gone when the tab
//    closes: a visit can be counted, a person cannot be followed across visits.
//  - Two kinds of link tap are counted, and no other click: a ticket link
//    (marked data-plk-ticket) and a link to Plursky on the App Store. Only the
//    kind of link and the kind of page go with the count, never the link's
//    text or address.
//  - No person profiles, no session recording, no autocapture of clicks or
//    text, no heatmaps, no surveys, no feature flags, and no extra scripts
//    fetched from PostHog's servers (the no-external bundle, pinned with SRI).
//  - Query strings are stripped from every URL it sends except the handful of
//    screen parameters below; a ?lineup= crew link or a Spotify code never
//    leaves the page. Event properties are allowlisted primitives only.
//  - Browsers that send Global Privacy Control or Do Not Track are skipped,
//    and localStorage plursky_analytics = "off" turns it off on one device.
//
// Other hosts (localhost, previews) send nothing unless localStorage
// plursky_analytics = "on" or the address has ?plursky_analytics=on (one load
// only); those events carry debug: true so they can be filtered out.
(function () {
  "use strict";
  var w = window;
  if (w.plurskyTrack) return;

  var TOKEN = "phc_osU6PfNRt88oFhZokz9TSK6AN97x2roaAMRcPJtvywBy";
  var API_HOST = "https://us.i.posthog.com";
  var SDK = "https://cdn.jsdelivr.net/npm/posthog-js@1.451.2/dist/array.no-external.js";
  var SDK_SRI = "sha384-tuemWW2FyWa+k++axbD1NvacH+4isvEhTyrjpyYyD1A6RV1tRnWL0pqg1vM8aSKy";
  var PROD_HOSTS = ["plursky.com", "www.plursky.com"];
  // Screen parameters worth keeping in a page URL (see _PLK_ROUTE_PARAMS in
  // app.jsx). lineup= and crew= carry friends' share ids, so they go.
  var KEEP_PARAMS = ["f", "festival", "tab", "artist", "edition", "stage", "day", "utm_source", "utm_medium", "utm_campaign"];
  var EVENT_PROPS = ["festival_id", "source", "surface", "files", "mode", "product_id", "trigger", "page_type"];
  var EVENTS = ["festival_opened", "lineup_viewed", "photo_scan_started", "plus_paywall_viewed", "plus_checkout_started", "ticket_link_tapped", "app_store_link_tapped"];

  var queue = [];
  var ph = null; // the PostHog instance, once loaded
  var noop = function () {};

  function pref() { try { return w.localStorage.getItem("plursky_analytics"); } catch (e) { return null; } }

  function enabledHere() {
    try {
      if (w.Capacitor && typeof w.Capacitor.isNativePlatform === "function" && w.Capacitor.isNativePlatform()) return false;
    } catch (e) { return false; }
    var nav = w.navigator || {};
    if (nav.globalPrivacyControl === true || nav.doNotTrack === "1" || w.doNotTrack === "1") return false;
    var p = pref();
    var q = null;
    try { q = new URLSearchParams(w.location.search).get("plursky_analytics"); } catch (e) {}
    if (p === "off" || q === "off") return false;
    if (PROD_HOSTS.indexOf(w.location.hostname) !== -1) return true;
    return p === "on" || q === "on";
  }

  // Keeps origin + path and only the allowlisted screen parameters. Anything
  // that does not parse as a URL is dropped rather than sent as-is.
  function cleanUrl(u, keepQuery) {
    if (typeof u !== "string" || !u || u === "$direct") return u;
    try {
      var url = new URL(u);
      var out = new URLSearchParams();
      if (keepQuery) {
        url.searchParams.forEach(function (v, k) { if (KEEP_PARAMS.indexOf(k) !== -1) out.set(k, v); });
      }
      var q = out.toString();
      return url.origin + url.pathname + (q ? "?" + q : "");
    } catch (e) { return null; }
  }

  function scrub(ev) {
    if (!ev) return ev;
    // A festival switch pushes its address and then reloads (data.jsx); the
    // reload logs the page view, so the one before it would count twice.
    if (ev.event === "$pageview" && w.__plkSwitching) return null;
    [ev.properties, ev.$set, ev.$set_once].forEach(function (bag) {
      if (!bag) return;
      // By suffix, not exact name: the SDK also copies the entry page into
      // $session_entry_url / _referrer / _pathname and $prev_pageview_*.
      Object.keys(bag).forEach(function (k) {
        var v = bag[k];
        if (/url$/i.test(k)) bag[k] = cleanUrl(v, true);
        else if (/referrer$/i.test(k)) bag[k] = cleanUrl(v, false);
        else if (/pathname$/i.test(k) && typeof v === "string") bag[k] = v.split("?")[0].split("#")[0];
        else if (k === "$initial_person_info" && v && typeof v === "object") {
          if ("u" in v) v.u = cleanUrl(v.u, true);
          if ("r" in v) v.r = cleanUrl(v.r, false);
        }
      });
    });
    return ev;
  }

  function cleanProps(props) {
    var out = {};
    if (!props) return out;
    EVENT_PROPS.forEach(function (k) {
      var v = props[k];
      if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") out[k] = v;
    });
    return out;
  }

  // Public: window.plurskyTrack("lineup_viewed", { festival_id: "..." }).
  // Only the events in EVENTS are sent; anything else is ignored.
  function track(name, props) {
    if (EVENTS.indexOf(name) === -1) return;
    var clean = cleanProps(props);
    if (ph) { try { ph.capture(name, clean); } catch (e) {} }
    else if (queue.length < 50) queue.push([name, clean]);
  }

  if (!enabledHere()) { w.plurskyTrack = noop; return; }
  w.plurskyTrack = track;

  // Purchases are native-only today (StoreKit); spotify.jsx's Plus adapter
  // announces paywall and purchase steps on this DOM event.
  try {
    w.addEventListener("plursky:plus-event", function (e) {
      var d = (e && e.detail) || {};
      if (d.name === "plus_paywall_view") track("plus_paywall_viewed", { surface: d.entry_feature, trigger: d.trigger || d.rescue_trigger });
      else if (d.name === "plus_purchase_start") track("plus_checkout_started", { product_id: d.product_id, trigger: d.trigger || d.rescue_trigger });
    });
  } catch (e) {}

  // "/f/edc-lv-2027/" is a festival page, "/" is the app itself.
  function pageType() {
    var first = String(w.location.pathname || "/").split("/")[1];
    return { f: "festival", past: "past", artists: "artist", genres: "genre", welcome: "welcome", first: "first", birthday: "birthday" }[first] || "app";
  }
  function festivalId() {
    var m = /^\/f\/([a-z0-9-]+)\//.exec(w.location.pathname || "");
    if (m) return m[1];
    return pageType() === "app" && w.FESTIVAL_CONFIG && w.FESTIVAL_CONFIG.id || null;
  }
  // Listens on the way down, so a handler that stops the event cannot hide a
  // tap. Never prevents or delays the link.
  function onLinkTap(e) {
    try {
      if (e.type === "auxclick" && e.button !== 1) return; // middle click opens a tab, right click does not
      var a = e.target && e.target.closest && e.target.closest("a[href]");
      if (!a) return;
      var kind = a.getAttribute("data-plk-ticket");
      if (kind) track("ticket_link_tapped", { source: kind, page_type: pageType(), festival_id: festivalId() });
      else if (a.hostname === "apps.apple.com" && /\/id6768888507$/.test(a.pathname)) track("app_store_link_tapped", { page_type: pageType(), festival_id: festivalId() });
    } catch (err) {}
  }
  w.document.addEventListener("click", onLinkTap, true);
  w.document.addEventListener("auxclick", onLinkTap, true);

  var started = false;
  function start() {
    if (started) return;
    started = true;
    var s = w.document.createElement("script");
    s.src = SDK;
    s.integrity = SDK_SRI;
    s.crossOrigin = "anonymous";
    s.async = true;
    s.onload = function () {
      var sdk = w.posthog;
      if (!sdk || typeof sdk.init !== "function") return;
      var debug = PROD_HOSTS.indexOf(w.location.hostname) === -1;
      sdk.init(TOKEN, {
        api_host: API_HOST,
        defaults: "2026-08-30",
        persistence: "sessionStorage",
        person_profiles: "never",
        capture_pageview: "history_change",
        capture_pageleave: true,
        autocapture: false,
        rageclick: false,
        capture_dead_clicks: false,
        capture_heatmaps: false,
        capture_exceptions: false,
        capture_performance: false,
        disable_session_recording: true,
        enable_recording_console_log: false,
        disable_surveys: true,
        disable_product_tours: true,
        disable_conversations: true,
        disable_web_experiments: true,
        advanced_disable_flags: true,
        disable_external_dependency_loading: true,
        before_send: scrub,
        loaded: function (inst) {
          // app: plursky separates this site's events inside a shared project.
          inst.register({ app: "plursky", debug: debug });
          ph = inst;
          var q = queue; queue = [];
          q.forEach(function (it) { try { inst.capture(it[0], it[1]); } catch (e) {} });
        }
      });
    };
    (w.document.head || w.document.documentElement).appendChild(s);
  }

  // After the page has painted: analytics never competes with first render.
  if (w.document.readyState === "complete") setTimeout(start, 0);
  else w.addEventListener("load", function () { setTimeout(start, 0); });
})();
