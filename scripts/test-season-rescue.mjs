#!/usr/bin/env node
// test-season-rescue.mjs — the $9.99 Season Pass rescue (spotify.jsx PlusGate)
// shows only on its two triggers and fails closed everywhere else.
//
// A mocked Capacitor bridge stands in for StoreKit/RevenueCat. The app code
// under test is the real compiled build: the mock only answers the calls
// PlusGate makes (getOfferings, purchasePackage, restorePurchases, ...), with
// the same shapes @revenuecat/purchases-capacitor 9.x returns, including the
// cancel error ({ code: "1", userCancelled: true }).
//
// It proves:
//   - the first native paywall view shows no rescue; the second does;
//   - only the Plus SHEET counts as a view (lane ruling 2026-09-23): inline
//     gates never add to the count, but show the card once a user qualifies,
//     and a full-price cancel started from an inline gate still qualifies;
//   - cancelling the FULL-PRICE Season Pass shows the rescue at once;
//   - a monthly cancel, a store error and a timeout do not;
//   - the web build and an active Plus never count a view or show a card;
//   - no offering, the remote switch off, no promo product, no price, or a
//     failed lookup all fail closed to the normal, working paywall;
//   - the card's price and button read the store's priceString (a non-USD
//     string proves nothing is hardcoded) and the tap buys the promo package
//     from the "season_rescue" offering;
//   - a rescue purchase unlocks Plus only through the `plus` entitlement;
//     full-price, monthly and restore still work;
//   - each event fires once at its transition, with allowlisted keys only;
//   - the sandbox override stands in for the remote switch only, and only on a
//     debug/TestFlight channel with the device opted in (plursky://?rescueSandbox=1).
//
//   PLURSKY_RESCUE_SHOTS=<dir> node scripts/test-season-rescue.mjs   # 393pt @3x shots
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { serverReady } from "./lib/server-ready.mjs";
import { wireVendor } from "./lib/vendor-cdn.mjs";

const ROOT = process.cwd();
const SHOTS = process.env.PLURSKY_RESCUE_SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const fails = [];
let checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const port = () => new Promise((res, rej) => { const s = createServer(); s.once("error", rej); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });

const SEASON = "plursky_season_pass_2026", MONTHLY = "plursky_plus_monthly", PROMO = "plursky_season_pass_2026_promo";
const ALLOWED = new Set(["name", "at", "entry_feature", "view_number", "is_native", "storefront", "rescue_eligible",
  "rescue_trigger", "product_id", "displayed_price", "trigger", "discount_product_id", "result"]);

// Runs in the page before any app script. `cfg` shapes the store for one scenario.
function installBridge(cfg) {
  if (!cfg.native) return;
  const S = k => JSON.parse(sessionStorage.getItem("__rc_" + k) || "null");
  const W = (k, v) => sessionStorage.setItem("__rc_" + k, JSON.stringify(v));
  const pkg = (id, price) => ({ identifier: id, product: { identifier: id, priceString: price, currencyCode: "USD" } });
  const info = () => ({ entitlements: { active: S("plus") ? { plus: { identifier: "plus" } } : {} } });
  const Purchases = {
    configure: async () => ({}),
    getAppUserID: async () => ({ appUserID: "$RCAnonymousID:test" }),
    getCustomerInfo: async () => ({ customerInfo: info() }),
    addCustomerInfoUpdateListener: async () => "listener",
    getOfferings: async () => {
      if (cfg.offeringsFail) throw { code: "10", message: "Network error" };
      const current = { identifier: "default", availablePackages: [pkg(SEASON_ID, "$14.99"), pkg(MONTHLY_ID, "$4.99")] };
      const all = { default: current };
      if (cfg.rescueOffering) all.season_rescue = {
        identifier: "season_rescue", metadata: cfg.metadata === undefined ? { rescue_enabled: true } : cfg.metadata,
        availablePackages: cfg.promo ? [pkg(PROMO_ID, cfg.price)] : [],
      };
      return { current, all };
    },
    purchasePackage: async ({ aPackage }) => {
      const id = aPackage.product.identifier;
      const calls = S("calls") || []; calls.push(id); W("calls", calls);
      const how = (S("next") || {})[id] || "cancel";
      if (how === "cancel") throw { code: "1", userCancelled: true, message: "Purchase was cancelled." };
      if (how === "error") throw { code: "2", userCancelled: false, message: "There was a problem with the App Store." };
      if (how === "timeout") throw new Error("StoreKit purchase sheet timed out after 45s");
      W("plus", true);
      return { customerInfo: info(), productIdentifier: id };
    },
    restorePurchases: async () => { if (S("owned")) W("plus", true); return { customerInfo: info() }; },
  };
  const stub = new Proxy({}, { get: (_, k) => k === "then" ? undefined : async () => ({ remove() {} }) });
  // The native build channel (ShazamPlugin.buildChannel). Unset = the generic
  // stub, which answers no channel, like a build older than the method.
  const plugins = { Purchases };
  if (cfg.channel !== undefined) plugins.ShazamPlugin = { buildChannel: async () => {
    if (cfg.channel === "reject") throw new Error("ShazamPlugin.buildChannel() is not implemented on ios");
    return { channel: cfg.channel };
  } };
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", isPluginAvailable: n => n === "Purchases",
    Plugins: new Proxy(plugins, { get: (t, k) => t[k] || stub }) };
  if (cfg.sandboxKey !== undefined && !sessionStorage.getItem("__sbk")) {
    sessionStorage.setItem("__sbk", "1");
    localStorage.setItem("plursky_rescue_sandbox_v1", cfg.sandboxKey);
  }
}

const PORT = await port();
const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], { cwd: ROOT, stdio: "ignore" });
let browser;
try {
  await serverReady(`http://127.0.0.1:${PORT}/index.html`);
  const executablePath = ["/opt/google/chrome/chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync);
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  // One scenario = one fresh context (fresh storage), configured store.
  const open = async (cfg, { plus = false, next = {}, owned = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: SHOTS ? 3 : 1,
      timezoneId: "America/Chicago", serviceWorkers: "block" });
    // React, ReactDOM and supabase come from scripts/vendor/ (SRI-checked), not a live CDN:
    // an unpkg stall left React undefined and failed the rescue scenarios (f16).
    await wireVendor(ctx);
    const src = installBridge.toString().replace(/SEASON_ID/g, JSON.stringify(SEASON)).replace(/MONTHLY_ID/g, JSON.stringify(MONTHLY)).replace(/PROMO_ID/g, JSON.stringify(PROMO));
    await ctx.addInitScript(`(${src})(${JSON.stringify(cfg)})`);
    await ctx.addInitScript(({ plus, next, owned }) => {
      if (sessionStorage.getItem("__seeded")) return;
      sessionStorage.setItem("__seeded", "1");
      localStorage.setItem("onboarded", "v1"); localStorage.setItem("user_name", "Test");
      localStorage.setItem("active_festival_id", "edc-lv-2026"); localStorage.setItem("active_festival_explicit", "1");
      localStorage.setItem("cloud_nudge_seen", "1");
      if (plus) { localStorage.setItem("plursky_plus_active", "1"); sessionStorage.setItem("__rc_plus", "true"); }
      sessionStorage.setItem("__rc_next", JSON.stringify(next));
      if (owned) sessionStorage.setItem("__rc_owned", "true");
    }, { plus, next, owned });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    // A navigation that stalls before the page exists is retried once, logged: CI run
    // 43670407725 hung 30 s here on a local file before any check ran (its sibling run
    // passed all 102). A second stall still fails, and no check runs on a missing page.
    for (let attempt = 1; ; attempt++) {
      try { await page.goto(`http://127.0.0.1:${PORT}/?tab=me`, { waitUntil: "domcontentloaded", timeout: 30000 }); break; }
      catch (e) {
        if (attempt >= 2 || e.name !== "TimeoutError") throw e;
        console.log(`  (navigation retry: ${String(e.message).split("\n")[0]})`);
      }
    }
    // mountInline calls ReactDOM.createRoot itself, so React and ReactDOM must be on
    // window too, not only the app's functions. Verify on 2026-11-28 failed here with
    // "ReactDOM is not defined" under load and passed alone.
    await page.waitForFunction(() => typeof PlusGate === "function" && typeof _rescueOffer === "function"
      && typeof React === "object" && typeof ReactDOM === "object" && typeof ReactDOM.createRoot === "function", null, { timeout: 30000 });
    await sleep(600);
    return { ctx, page, errors };
  };
  const row = page => page.getByRole("button", { name: /Plursky Plus — see what's included/ });
  const dialog = page => page.getByRole("dialog", { name: "Plursky+" });
  const openPaywall = async (page, { plans = true } = {}) => {
    await row(page).click();
    await dialog(page).waitFor({ timeout: 10000 });
    if (plans) { await page.getByRole("button", { name: "See plans" }).click(); await page.getByRole("radiogroup", { name: "Choose a plan" }).waitFor(); }
    await sleep(400); // the offer lookup is async
  };
  const closePaywall = async page => { await page.getByRole("button", { name: "Close" }).click(); await dialog(page).waitFor({ state: "detached" }); };
  const card = page => page.getByRole("region", { name: "Festival launch price" });
  const events = page => page.evaluate(() => JSON.parse(localStorage.getItem("plursky_plus_events") || "[]"));
  const rescueRec = page => page.evaluate(() => JSON.parse(localStorage.getItem("plursky_rescue_v1") || "{}"));
  const calls = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("__rc_calls") || "[]"));
  const shot = async (page, name) => { if (SHOTS) { await sleep(300); await page.screenshot({ path: join(SHOTS, `${name}.png`) }); } };
  const LIVE = { native: true, rescueOffering: true, promo: true, price: "$9.99" };
  // Mounts the real PlusGate with its default (inline) layout, the way the
  // trading-cards export does, into its own host. The second name stands for
  // any later inline gate, to tell two gates' events apart.
  const INLINE = ["trading cards export", "a second inline gate"];
  const inlineHost = page => page.locator("#inline-gate-host");
  const mountInline = async (page, feature) => {
    await page.evaluate(f => {
      const el = document.createElement("div"); el.id = "inline-gate-host"; document.body.appendChild(el);
      window.__inlineRoot = ReactDOM.createRoot(el);
      window.__inlineRoot.render(React.createElement(PlusGate, { feature: f }, React.createElement("div", null, "unlocked")));
    }, feature);
    await inlineHost(page).getByRole("button", { name: "Get the Season Pass" }).waitFor({ timeout: 10000 });
    await sleep(400); // the offer lookup is async
  };
  const unmountInline = page => page.evaluate(() => { window.__inlineRoot.unmount(); document.getElementById("inline-gate-host").remove(); });
  const scopedRec = async page => (await rescueRec(page))["rc:$RCAnonymousID:test"] || {};

  // ── 1+2. second native view ──
  {
    const { ctx, page, errors } = await open(LIVE);
    await openPaywall(page);
    ok(await card(page).count() === 0, "first native paywall view showed the rescue");
    await shot(page, "1-first-view");
    await closePaywall(page);
    await openPaywall(page);
    ok(await card(page).count() === 1, "second native paywall view did not show the rescue");
    ok(await card(page).getByText("Season Pass · $9.99 one time").count() === 1, "rescue title does not carry the store price");
    ok(await card(page).getByRole("button", { name: "Get Season Pass for $9.99" }).count() === 1, "rescue CTA does not read 'Get Season Pass for {price}'");
    ok(await page.getByRole("radiogroup", { name: "Choose a plan" }).getByRole("radio").count() === 2, "the normal Season Pass and Monthly choices are gone under the rescue");
    ok(await page.getByRole("button", { name: "Restore purchases" }).count() === 1, "Restore is missing under the rescue");
    ok(!/\b(ends?|left|hurry|today|tonight|last chance|limited|expires?|only \d+)\b/i.test(await card(page).innerText()), "rescue implies scarcity or a deadline");
    await shot(page, "2-second-view-rescue");
    const rec = await rescueRec(page);
    const scoped = rec["rc:$RCAnonymousID:test"];
    ok(scoped?.paywallViewCount === 2 && scoped.rescueTrigger === "second_view" && scoped.firstPaywallAt && scoped.rescueEligibleAt,
      `eligibility not recorded per RevenueCat App User ID: ${JSON.stringify(rec)}`);
    const ev = await events(page);
    const views = ev.filter(e => e.name === "plus_paywall_view");
    ok(views.length === 2 && views[0].view_number === 1 && views[1].view_number === 2 && views[0].is_native === true && views[1].rescue_eligible === true,
      `plus_paywall_view trace wrong: ${JSON.stringify(views)}`);
    const rv = ev.filter(e => e.name === "plus_inline_rescue_view");
    ok(rv.length === 1 && rv[0].trigger === "second_view" && rv[0].discount_product_id === PROMO && rv[0].displayed_price === "$9.99",
      `plus_inline_rescue_view trace wrong: ${JSON.stringify(rv)}`);
    ok(ev.every(e => Object.keys(e).every(k => ALLOWED.has(k))) && !/receipt|transaction|customerInfo|appUserID/i.test(JSON.stringify(ev)),
      "an event carries a key outside the allowlist or purchase payload");

    // ── 9. buy the rescue: promo package from season_rescue, Plus via entitlement ──
    await page.evaluate(() => sessionStorage.setItem("__rc_next", JSON.stringify({ plursky_season_pass_2026_promo: "success" })));
    await Promise.all([page.waitForEvent("load"), card(page).getByRole("button", { name: /Get Season Pass for/ }).click()]);
    await page.waitForFunction(() => typeof PlusGate === "function", null, { timeout: 30000 });
    ok((await calls(page)).join() === PROMO, `rescue tap bought ${JSON.stringify(await calls(page))}, not the promo package`);
    ok(await page.evaluate(() => localStorage.getItem("plursky_plus_active")) === "1", "rescue purchase did not unlock Plus");
    const ev2 = await events(page);
    const tail = ev2.filter(e => /purchase|entitlement/.test(e.name)).map(e => `${e.name}:${e.product_id}:${e.result || ""}:${e.rescue_trigger}`);
    ok(JSON.stringify(tail) === JSON.stringify([`plus_purchase_start:${PROMO}::second_view`, `plus_purchase_result:${PROMO}:success:second_view`, `plus_entitlement_active:${PROMO}::second_view`]),
      `rescue purchase trace wrong: ${JSON.stringify(tail)}`);
    ok(ev2.find(e => e.name === "plus_purchase_start")?.displayed_price === "$9.99", "purchase_start did not record the displayed price");
    ok((await rescueRec(page))["rc:$RCAnonymousID:test"]?.rescuePurchased === true, "rescue purchase not recorded");
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    await ctx.close();
  }

  // ── 3. full-price Season Pass cancel → rescue at once ──
  {
    const { ctx, page } = await open(LIVE);
    await openPaywall(page);
    await page.getByRole("button", { name: "Get the Season Pass" }).click();
    await card(page).waitFor({ timeout: 5000 }).catch(() => {});
    ok(await card(page).count() === 1, "cancelling the full-price Season Pass did not show the rescue");
    ok(await page.getByRole("alert").count() === 0, "a user cancel was reported as an error");
    await shot(page, "3-cancel-rescue");
    const ev = await events(page);
    const res = ev.filter(e => e.name === "plus_purchase_result");
    ok(res.length === 1 && res[0].result === "cancel" && res[0].product_id === SEASON && res[0].rescue_trigger === null, `season cancel result wrong: ${JSON.stringify(res)}`);
    const rv = ev.filter(e => e.name === "plus_inline_rescue_view");
    ok(rv.length === 1 && rv[0].trigger === "season_purchase_cancel", `cancel-trigger rescue view wrong: ${JSON.stringify(rv)}`);
    ok(ev.filter(e => e.name === "plus_paywall_view").length === 1, "the cancel path counted an extra paywall view");
    await ctx.close();
  }

  // ── only the Plus sheet counts as a paywall view ──
  {
    const src = await (await fetch(`http://127.0.0.1:${PORT}/spotify.jsx`)).text();
    ok(src.includes(`<PlusGate feature="${INLINE[0]}">`), "an inline gate call site changed; the inline-mount scenarios no longer mirror production");
  }
  {
    // a. two inline mounts leave the user ineligible
    const { ctx, page, errors } = await open(LIVE);
    for (const f of INLINE) { await mountInline(page, f); await unmountInline(page); }
    let rec = await scopedRec(page);
    ok(!rec.paywallViewCount && !rec.rescueEligibleAt, `two inline gate mounts counted as paywall views: ${JSON.stringify(rec)}`);
    let views = (await events(page)).filter(e => e.name === "plus_paywall_view");
    ok(views.length === 2 && views.every(v => v.view_number === null && v.rescue_eligible === false && v.is_native === true) && views.map(v => v.entry_feature).join() === INLINE.join(),
      `inline plus_paywall_view trace wrong: ${JSON.stringify(views)}`);
    // b. a first sheet view plus an inline mount leaves the user ineligible
    await openPaywall(page); await closePaywall(page);
    await mountInline(page, INLINE[0]);
    ok(await inlineHost(page).getByRole("region", { name: "Festival launch price" }).count() === 0, "an inline gate showed the rescue before the user qualified");
    await unmountInline(page);
    rec = await scopedRec(page);
    ok(rec.paywallViewCount === 1 && !rec.rescueEligibleAt, `a sheet view plus an inline mount made the user eligible: ${JSON.stringify(rec)}`);
    // c. a second sheet view makes the user eligible
    await openPaywall(page);
    ok(await card(page).count() === 1, "the second sheet view (after inline mounts) did not show the rescue");
    rec = await scopedRec(page);
    ok(rec.paywallViewCount === 2 && rec.rescueTrigger === "second_view", `second sheet view not recorded: ${JSON.stringify(rec)}`);
    await closePaywall(page);
    // once qualified, the card may show on an inline gate too, without counting
    await mountInline(page, INLINE[1]);
    ok(await inlineHost(page).getByRole("region", { name: "Festival launch price" }).count() === 1, "a qualified user saw no rescue on an inline gate");
    ok((await scopedRec(page)).paywallViewCount === 2, "an inline mount counted after the user qualified");
    views = (await events(page)).filter(e => e.name === "plus_paywall_view");
    const last = views[views.length - 1];
    ok(last.entry_feature === INLINE[1] && last.view_number === null && last.rescue_eligible === true && last.rescue_trigger === "second_view",
      `inline view after qualifying should carry the stored record: ${JSON.stringify(last)}`);
    ok(!errors.length, `page errors: ${errors.join(" | ")}`);
    await ctx.close();
  }
  {
    // d. a cancel of the $14.99 sheet started from an inline gate qualifies
    const { ctx, page } = await open(LIVE);
    await mountInline(page, INLINE[0]);
    await inlineHost(page).getByRole("button", { name: "Get the Season Pass" }).click();
    const inlineCard = inlineHost(page).getByRole("region", { name: "Festival launch price" });
    await inlineCard.waitFor({ timeout: 5000 }).catch(() => {});
    ok(await inlineCard.count() === 1, "cancelling the full-price Season Pass from an inline gate did not show the rescue");
    const rec = await scopedRec(page);
    ok(rec.rescueTrigger === "season_purchase_cancel" && rec.rescueEligibleAt && !rec.paywallViewCount,
      `inline-gate season cancel not recorded as the cancel trigger: ${JSON.stringify(rec)}`);
    await ctx.close();
  }

  // ── 4+5. monthly cancel, store error, timeout: no rescue ──
  for (const [label, choose, how] of [["monthly cancel", "Monthly", "cancel"], ["season error", null, "error"], ["season timeout", null, "timeout"]]) {
    const { ctx, page } = await open(LIVE, { next: { [SEASON]: how, [MONTHLY]: how } });
    await openPaywall(page);
    if (choose) await page.getByRole("radio", { name: new RegExp(choose) }).click();
    await page.getByRole("button", { name: choose ? "Start Monthly" : "Get the Season Pass" }).click();
    await sleep(800);
    ok(await card(page).count() === 0, `${label} showed the rescue`);
    ok(!(await rescueRec(page))["rc:$RCAnonymousID:test"]?.rescueEligibleAt, `${label} made the account rescue-eligible`);
    const res = (await events(page)).filter(e => e.name === "plus_purchase_result");
    ok(res.length === 1 && res[0].result === how, `${label}: purchase_result should be "${how}", got ${JSON.stringify(res)}`);
    if (how !== "cancel") ok(await page.getByRole("alert").count() === 1, `${label} left no error line`);
    if (choose) ok((await events(page)).some(e => e.name === "plus_plan_select" && e.product_id === MONTHLY && e.displayed_price === "$4.99" && e.rescue_eligible === false), "plus_plan_select missing for Monthly");
    await ctx.close();
  }

  // ── 6. fail closed: no offering / switch off / no product / no price / lookup fails ──
  for (const [label, cfg] of [
    ["no season_rescue offering", { ...LIVE, rescueOffering: false }],
    ["remote switch absent", { ...LIVE, metadata: {} }],
    ["remote switch 'true' as a string", { ...LIVE, metadata: { rescue_enabled: "true" } }],
    ["promo product missing", { ...LIVE, promo: false }],
    ["no priceString", { ...LIVE, price: "" }],
    ["offerings lookup fails", { ...LIVE, offeringsFail: true }],
  ]) {
    const { ctx, page } = await open(cfg);
    await openPaywall(page, { plans: false }); await closePaywall(page);
    await openPaywall(page);
    ok(await card(page).count() === 0, `${label}: rescue shown without a live, enabled promo product`);
    if (!cfg.offeringsFail) ok(await page.getByRole("button", { name: "Get the Season Pass" }).isEnabled(), `${label}: the normal paywall stopped working`);
    ok(!(await events(page)).some(e => e.name === "plus_inline_rescue_view"), `${label}: rescue_view fired for a card never shown`);
    await ctx.close();
  }

  // ── sandbox override (#224 option (a)): stands in for the remote switch only,
  //    and only on a debug/TestFlight channel with the device opted in ──
  const OFF = { ...LIVE, metadata: { rescue_enabled: false } };
  for (const [label, cfg, want] of [
    ["TestFlight + opted in", { ...OFF, channel: "testflight", sandboxKey: "1" }, true],
    ["debug + opted in", { ...OFF, channel: "debug", sandboxKey: "1" }, true],
    ["App Store build + opted in", { ...OFF, channel: "appstore", sandboxKey: "1" }, false],
    ["TestFlight, not opted in", { ...OFF, channel: "testflight" }, false],
    ["TestFlight, key 'true' not '1'", { ...OFF, channel: "testflight", sandboxKey: "true" }, false],
    ["build without the channel method", { ...OFF, sandboxKey: "1" }, false],
    ["channel method rejects", { ...OFF, channel: "reject", sandboxKey: "1" }, false],
    ["TestFlight + opted in, promo product missing", { ...OFF, channel: "testflight", sandboxKey: "1", promo: false }, false],
    ["TestFlight + opted in, no season_rescue offering", { ...OFF, channel: "testflight", sandboxKey: "1", rescueOffering: false }, false],
  ]) {
    const { ctx, page, errors } = await open(cfg);
    await openPaywall(page, { plans: false }); await closePaywall(page);
    await openPaywall(page);
    ok(await card(page).count() === (want ? 1 : 0), `sandbox override, ${label}: rescue ${want ? "not shown" : "shown"}`);
    if (want && await card(page).count() === 1) {
      ok(await card(page).getByText("Sandbox test · remote switch is off").count() === 1, `sandbox override, ${label}: card does not say it is a sandbox test`);
      ok(await card(page).getByRole("button", { name: "Get Season Pass for $9.99" }).count() === 1, `sandbox override, ${label}: CTA does not carry the store price`);
      if (label.startsWith("TestFlight")) await shot(page, "12-sandbox-override");
      await page.evaluate(() => sessionStorage.setItem("__rc_next", JSON.stringify({ plursky_season_pass_2026_promo: "success" })));
      await Promise.all([page.waitForEvent("load"), card(page).getByRole("button", { name: /Get Season Pass for/ }).click()]);
      await page.waitForFunction(() => typeof PlusGate === "function", null, { timeout: 30000 });
      ok((await calls(page)).join() === PROMO && await page.evaluate(() => localStorage.getItem("plursky_plus_active")) === "1",
        `sandbox override, ${label}: tap did not buy the promo package through Apple's sheet and unlock Plus`);
    }
    ok(!errors.length, `sandbox override, ${label}: page errors: ${errors.join(" | ")}`);
    await ctx.close();
  }
  {
    // with the remote switch ON, the card is the live one (no sandbox line)
    const { ctx, page } = await open({ ...LIVE, channel: "testflight", sandboxKey: "1" });
    await openPaywall(page, { plans: false }); await closePaywall(page); await openPaywall(page);
    ok(await card(page).count() === 1 && await card(page).getByText(/Sandbox test/).count() === 0, "a live rescue card was labelled as a sandbox test");
    await ctx.close();
  }
  // opting in and out by link writes only on a sandbox channel
  for (const [channel, writes] of [["testflight", true], ["debug", true], ["appstore", false], ["reject", false]]) {
    const { ctx, page } = await open({ ...LIVE, channel });
    const r = await page.evaluate(async () => {
      const out = [];
      out.push(await _rescueSandboxApplyUrl("plursky://?rescueSandbox=1"), localStorage.getItem("plursky_rescue_sandbox_v1"));
      out.push(await _rescueSandboxApplyUrl("plursky://?tab=me"), localStorage.getItem("plursky_rescue_sandbox_v1"));
      out.push(await _rescueSandboxApplyUrl("plursky://?rescueSandbox=0"), localStorage.getItem("plursky_rescue_sandbox_v1"));
      return out;
    });
    const want = writes ? [true, "1", null, "1", false, null] : [null, null, null, null, null, null];
    ok(JSON.stringify(r) === JSON.stringify(want), `opt-in link on channel ${channel}: got ${JSON.stringify(r)}, want ${JSON.stringify(want)}`);
    await ctx.close();
  }

  // ── the price is the store's string, never a literal ──
  {
    const { ctx, page } = await open({ ...LIVE, price: "€10,99" });
    await openPaywall(page, { plans: false }); await closePaywall(page); await openPaywall(page);
    ok(await card(page).getByRole("button", { name: "Get Season Pass for €10,99" }).count() === 1 && await card(page).getByText(/\$9\.99/).count() === 0,
      "the rescue shows a hardcoded $9.99 instead of the store's priceString");
    await ctx.close();
  }

  // ── 7. web: no StoreKit, no count, no card ──
  {
    const { ctx, page } = await open({ native: false });
    await openPaywall(page, { plans: false }); await closePaywall(page); await openPaywall(page, { plans: false });
    ok(await card(page).count() === 0, "the web build showed the rescue");
    ok(Object.keys(await rescueRec(page)).length === 0, "the web build counted a rescue view");
    const views = (await events(page)).filter(e => e.name === "plus_paywall_view");
    ok(views.length === 2 && views.every(v => v.is_native === false && v.view_number === null), `web paywall_view wrong: ${JSON.stringify(views)}`);
    await ctx.close();
  }

  // ── 8. active Plus: no paywall, no rescue ──
  {
    const { ctx, page } = await open(LIVE, { plus: true });
    ok(await row(page).count() === 0, "an active Plus user still sees the Plursky+ upsell row");
    ok(!(await events(page)).some(e => e.name === "plus_paywall_view"), "an active Plus user logged a paywall view");
    await ctx.close();
  }

  // ── 11. full price, monthly and restore still work ──
  for (const [label, choose, cta, id] of [["full-price Season Pass", null, "Get the Season Pass", SEASON], ["Monthly", "Monthly", "Start Monthly", MONTHLY]]) {
    const { ctx, page } = await open(LIVE, { next: { [id]: "success" } });
    await openPaywall(page);
    if (choose) await page.getByRole("radio", { name: new RegExp(choose) }).click();
    await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: cta }).click()]);
    await page.waitForFunction(() => typeof PlusGate === "function", null, { timeout: 30000 });
    ok((await calls(page)).join() === id && await page.evaluate(() => localStorage.getItem("plursky_plus_active")) === "1", `${label} purchase no longer unlocks Plus`);
    await ctx.close();
  }
  {
    const { ctx, page } = await open(LIVE, { owned: true });
    await openPaywall(page);
    await Promise.all([page.waitForEvent("load"), page.getByRole("button", { name: "Restore purchases" }).click()]);
    await page.waitForFunction(() => typeof PlusGate === "function", null, { timeout: 30000 });
    ok(await page.evaluate(() => localStorage.getItem("plursky_plus_active")) === "1", "Restore no longer unlocks Plus");
    await ctx.close();
  }
} finally {
  try { await browser?.close(); } catch {}
  server.kill();
}
if (fails.length) { fails.forEach(f => console.error(`  ✗ ${f}`)); console.error(`  ${fails.length} of ${checks} Season Pass rescue checks failed`); process.exit(1); }
console.log(`  ✓ Season Pass rescue: two triggers only, sheet-only view count, fail-closed on 6 store states, sandbox override on debug/TestFlight opt-in only, live price, promo package, full-price/monthly/restore intact, ${checks} checks`);
