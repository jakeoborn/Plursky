// Lint rules written from bugs Plursky has already shipped. Each one names the
// bugs it comes from; ops/regressions.json holds the full list, and
// scripts/test-guardrails.mjs proves every rule fires on the original mistake.
//
// To allow a deliberate exception, say why on the line:
//   // eslint-disable-next-line plursky/<rule> -- <reason>

const fnTypes = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const enclosingFn = node => { let n = node.parent; while (n && !fnTypes.has(n.type)) n = n.parent; return n; };
const propName = m => m?.type === "MemberExpression" ? (m.computed ? (m.property.type === "Literal" ? String(m.property.value) : null) : m.property.name) : null;
const unwrap = n => n?.type === "ChainExpression" ? unwrap(n.expression) : n;
const some = (node, test) => {
  let hit = false;
  (function walk(n) {
    if (hit || !n || typeof n !== "object") return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (typeof n.type !== "string") return;
    if (test(n)) { hit = true; return; }
    for (const k of Object.keys(n)) if (k !== "parent") walk(n[k]);
  })(node);
  return hit;
};
const rule = (description, create) => ({ meta: { type: "problem", docs: { description }, schema: [{ type: "object" }] }, create });

// `list.find(…).label` throws the first time nothing matches.
const noUncheckedFind = rule("a find() result may be undefined", ctx => ({
  MemberExpression(node) {
    if (node.optional) return;
    const call = unwrap(node.object);
    if (node.object.type === "ChainExpression") return;
    if (call?.type === "CallExpression" && propName(call.callee) === "find")
      ctx.report({ node, message: "find() returns undefined when nothing matches; use `?.` or handle the miss (#253: the artist page crashed on an act with no day)." });
  },
}));

// `(crypto?.getRandomValues || noop)(a)` and `const f = crypto.getRandomValues`
// lose `this`, and WebKit throws.
const NATIVE = new Set(["crypto", "navigator", "localStorage", "sessionStorage", "document", "performance", "history", "speechSynthesis"]);
const noDetachedNative = rule("a browser method called without its object", ctx => {
  const native = n => { n = unwrap(n); return n?.type === "MemberExpression" && !n.computed
    && ((n.object.type === "Identifier" && NATIVE.has(n.object.name)) || (n.object.type === "MemberExpression" && NATIVE.has(propName(n.object)))) && /^(?:get|set|request|share|canShare|vibrate|digest|write|query|random|now|remove)/.test(n.property.name || ""); };
  return { CallExpression(node) {
    const c = unwrap(node.callee);
    if ((c.type === "LogicalExpression" && (native(c.left) || native(c.right))) || (c.type === "ConditionalExpression" && (native(c.consequent) || native(c.alternate))))
      ctx.report({ node, message: "This calls a browser method without its object; WebKit throws. Call it as object.method() (Sign in with Apple, May 2026)." });
  } };
});

// Some Safari and in-app browsers do not have these at all.
const noUnguardedApi = rule("a browser API some Safaris lack", ctx => ({
  MemberExpression(node) {
    const o = node.object;
    if (node.optional || o.type !== "MemberExpression" || o.computed) return;
    const path = o.object.type === "Identifier" ? `${o.object.name}.${o.property.name}` : o.object.type === "MemberExpression" && propName(o.object) ? `${propName(o.object)}.${o.property.name}` : "";
    if (!["crypto.subtle", "navigator.clipboard", "navigator.serviceWorker", "navigator.permissions", "navigator.storage", "navigator.mediaDevices"].includes(path)) return;
    // Guarded when an enclosing if / && / ?: / try, or an early return in the
    // same function, names the API.
    const key = path.split(".")[1];
    for (let n = node.parent, from = node; n; from = n, n = n.parent) {
      if (n.type === "TryStatement" && n.block === from) return;
      if ((n.type === "IfStatement" || n.type === "ConditionalExpression") && from !== n.test && some(n.test, x => propName(x) === key || (x.type === "Literal" && x.value === key))) return;
      if (n.type === "LogicalExpression" && from === n.right && some(n.left, x => propName(x) === key || (x.type === "Literal" && x.value === key))) return;
      if (fnTypes.has(n.type) && n.body.type === "BlockStatement" && n.body.body.some(s => s.range[1] <= node.range[0] && s.type === "IfStatement" && some(s.test, x => propName(x) === key || (x.type === "Literal" && x.value === key)))) return;
    }
    ctx.report({ node, message: `${path} is missing in some Safari and in-app browsers; check it first or use \`?.\` (Spotify connect crashed on iPhone).` });
  },
}));

// A failed request that answers like an empty one hides the failure.
const noSilentHttpFailure = rule("an HTTP failure returned as an empty result", ctx => {
  const empty = n => !n || (n.type === "Literal" && (n.value === null || n.value === false)) || (n.type === "ArrayExpression" && !n.elements.length) || (n.type === "ObjectExpression" && !n.properties.length) || (n.type === "Identifier" && n.name === "undefined");
  return { IfStatement(node) {
    const t = node.test;
    const neg = n => (n.type === "UnaryExpression" && n.operator === "!" && propName(unwrap(n.argument)) === "ok") || (n.type === "LogicalExpression" && (neg(n.left) || neg(n.right)));
    if (!neg(t)) return;
    const s = node.consequent.type === "BlockStatement" ? node.consequent.body : [node.consequent];
    if (s.length === 1 && s[0].type === "ReturnStatement" && empty(s[0].argument))
      ctx.report({ node, message: "A failed request is returned as an empty answer, so the screen says there is nothing. Throw, or return a value that says it failed (playlist \"0 tracks added\"; setlists cached as empty, #775)." });
  } };
});

// `new Promise` that only an event can settle hangs forever when the event
// never comes. iOS does this with video frames and StoreKit.
const EVENTS = /^on(?:load|error|seeked|loadeddata|loadedmetadata|canplay|ended|message|success|abort|complete)/;
const noUnboundedWait = rule("a promise only an event can settle", ctx => ({
  // The App Store side of a purchase can simply never answer.
  AwaitExpression(node) {
    const call = unwrap(node.argument);
    if (call?.type === "CallExpression" && unwrap(call.callee).type === "MemberExpression" && /^Purchases$/.test(unwrap(call.callee).object.name || ""))
      ctx.report({ node, message: "The store may never answer this, and the paywall then hangs. Wrap it: await _withTimeout(Purchases.…, ms, label) (App Review freeze, #98)." });
  },
  NewExpression(node) {
    if (node.callee.name !== "Promise" || !fnTypes.has(node.arguments[0]?.type)) return;
    const body = node.arguments[0].body;
    const waits = some(body, n => (n.type === "AssignmentExpression" && EVENTS.test(propName(n.left) || "")) || (n.type === "CallExpression" && propName(n.callee) === "addEventListener"));
    if (!waits) return;
    // IndexedDB requests always settle; everything else needs a deadline.
    if (some(body, n => n.type === "Identifier" && /^(?:indexedDB|IDB|tx|req)/.test(n.name)) || some(body, n => /^(?:objectStore|transaction)$/.test(propName(n) || ""))) return;
    if (some(body, n => n.type === "Identifier" && n.name === "setTimeout")) return;
    // A picture or a file read always reports load or error. Video does not.
    if (some(body, n => n.type === "NewExpression" && /^(?:Image|FileReader)$/.test(n.callee.name)) && some(body, n => n.type === "AssignmentExpression" && propName(n.left) === "onerror")) return;
    const outer = node.parent?.type === "ArrayExpression" ? node.parent.parent : null;
    if (outer?.type === "CallExpression" && propName(outer.callee) === "race") return;
    ctx.report({ node, message: "Only an event can settle this promise, so it can wait forever. Add a setTimeout that settles it (share stuck on \"Preparing…\", #386; App Review freeze, #98)." });
  },
}));

// `setState({ ...state, saved })` drops whatever changed since the last render.
const noStaleSpread = rule("a state update built from the rendered state", ctx => ({
  CallExpression(node) {
    const m = /^set([A-Z]\w*)$/.exec(node.callee.type === "Identifier" ? node.callee.name : "");
    const arg = node.arguments[0];
    if (!m || !arg) return;
    const name = m[1][0].toLowerCase() + m[1].slice(1);
    const spread = (arg.type === "ObjectExpression" ? arg.properties : arg.type === "ArrayExpression" ? arg.elements : [])
      .some(p => p?.type === "SpreadElement" && p.argument.type === "Identifier" && p.argument.name === name);
    if (spread) ctx.report({ node, message: `Build this from the latest value: ${node.callee.name}(${name[0]} => …). Spreading \`${name}\` loses a change made since the last render (saved sets were lost, May 2026).` });
  },
}));

// A festival's name, place, dates or hours typed into a shared screen shows up
// on every other festival.
const LITERAL = /\b(?:EDC|Las Vegas|Electric Daisy|Speedway|Kinetic|LVMS|Zilker|Austin City|my-edc)\b|\b(?:MAY|OCT|NOV)\s\d{1,2}\s?[–-]\s?\d{1,2}\b|^(?:FREQ=YEARLY|TZOFFSET(?:FROM|TO):)|^(?:America|Europe|Asia)\/[A-Z]/;
const WEEKDAY = /^(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?$/i;
const noFestivalLiteral = rule("one festival's details typed into a shared screen", ctx => {
  // Stage and festival names, read from the registry by eslint.config.mjs, so a
  // festival added tomorrow is covered.
  const names = ctx.options[0]?.names || [];
  const check = (node, text) => {
    if (!LITERAL.test(text) && !names.some(n => text.includes(n))) return;
    // Festival ids and lookups (`"edc-lv-2026"`) are keys, not copy.
    if (/^[a-z0-9]+(?:-[a-z0-9]+)+$/.test(text)) return;
    for (let n = node.parent; n; n = n.parent) if (n.type === "BinaryExpression" && /^[!=]==?$/.test(n.operator)) return;
    ctx.report({ node, message: `"${text.trim().slice(0, 40)}" belongs to one festival. Read it from FESTIVAL_CONFIG, STAGES or DAYS (ACL showed EDC's name, dates and speedway).` });
  };
  return {
    JSXText(node) { check(node, node.value); },
    Literal(node) { if (typeof node.value === "string" && !(node.parent.type === "Property" && node.parent.key === node)) check(node, node.value); },
    TemplateElement(node) { check(node, node.value.raw); },
    // ["FRI", "SAT", "SUN"][day - 1]: a festival's days are whatever it says they are.
    ArrayExpression(node) {
      if (node.elements.length > 1 && node.elements.length < 7 && node.elements.every(e => e?.type === "Literal" && WEEKDAY.test(e.value)))
        ctx.report({ node, message: "Festival days are not always these. Use DAYS or dayDates (Lost Lands opens on a Wednesday)." });
    },
    ObjectExpression(node) {
      if (node.properties.length > 1 && node.properties.length < 7 && node.properties.every(p => p.type === "Property" && p.key.type === "Literal" && typeof p.key.value === "number" && p.value.type === "Literal" && WEEKDAY.test(p.value.value)))
        ctx.report({ node, message: "Festival days are not always these. Use DAYS or dayDates (Lost Lands opens on a Wednesday)." });
    },
  };
});

// FESTIVALS_REGISTRY[0] is whichever festival was added first, not the next one.
const noRegistryOrder = rule("a festival chosen by its place in the file", ctx => ({
  MemberExpression(node) {
    if (node.computed && node.property.type === "Literal" && typeof node.property.value === "number" && /(?:^|_)(?:FESTIVALS_REGISTRY|REGISTRY|FESTIVALS)$/.test(node.object.name || propName(node.object) || ""))
      ctx.report({ node, message: "Registry order is file order, not time. Use _resolveDefaultFestivalId() (new users opened on a festival that had ended, #49)." });
  },
}));

// The phone's own time zone and hour are not the festival's.
const noDeviceClock = rule("the device's time zone used for festival time", ctx => ({
  CallExpression(node) {
    const p = propName(node.callee);
    if (/^(?:getHours|getDay|getDate|getMonth|setHours)$/.test(p || "") && !node.callee.optional)
      ctx.report({ node, message: `${p}() reads the device's time zone. Use the festival's (dayDateFor, isSetLive, FESTIVAL_CONFIG.tz) (#41 mis-tagged videos, #167 hid the now-playing bar).` });
    if (node.callee.type === "Identifier" && node.callee.name === "_festivalTzOffsetHours" && !node.arguments.length)
      ctx.report({ node, message: "Pass the festival's id: with none this uses whichever festival is on screen (#41)." });
  },
}));

// Every stored key is listed once, so two spellings of one store cannot exist.
const noUnknownStorageKey = rule("a localStorage key that is not on the list", ctx => {
  const known = new Set(ctx.options[0]?.keys || []);
  return { CallExpression(node) {
    if (!/^(?:getItem|setItem|removeItem)$/.test(propName(node.callee) || "")) return;
    const store = node.callee.object;
    if (!/^(?:localStorage|sessionStorage)$/.test(store.name || propName(store) || "")) return;
    const a = node.arguments[0];
    if (a?.type === "Literal" && typeof a.value === "string" && !known.has(a.value))
      ctx.report({ node: a, message: `"${a.value}" is not in scripts/lint/storage-keys.json. Reuse the existing key, or add a new one there (live captures were saved under a second spelling and never shown).` });
  } };
});

// Text painted with a colour that only works in one appearance.
const noFixedInk = rule("a shade that does not follow Dark and Light", ctx => ({
  ObjectExpression(node) {
    const get = k => node.properties.find(p => p.type === "Property" && (p.key.name || p.key.value) === k)?.value;
    const val = n => n?.type === "Literal" ? String(n.value) : n?.type === "TemplateLiteral" && !n.expressions.length ? n.quasis[0].value.raw : "";
    // A `var(--name, …)` background picks its own shade per mode.
    const ink = val(get("color")), bg = val(get("background")) || val(get("backgroundColor"));
    if (!ink || !bg) return;
    const follows = s => /var\(--(?:ink|paper|sf|line|bg)/.test(s), fixed = s => !/^var\(/.test(s.trim()) && (/^(?:#|rgba?\((?!\s*var)|white|black)/.test(s.trim()) || /var\(--shade-rgb\)/.test(s));
    if ((follows(ink) && fixed(bg)) || (fixed(ink) && follows(bg)))
      ctx.report({ node, message: `color ${ink} on ${bg}: one follows Dark/Light and the other does not, so one mode is unreadable (OFFLINE badge, #359, 1.18:1).` });
  },
}));

export default { meta: { name: "plursky" }, rules: {
  "no-unchecked-find": noUncheckedFind,
  "no-detached-native": noDetachedNative,
  "no-unguarded-api": noUnguardedApi,
  "no-silent-http-failure": noSilentHttpFailure,
  "no-unbounded-wait": noUnboundedWait,
  "no-stale-spread": noStaleSpread,
  "no-festival-literal": noFestivalLiteral,
  "no-registry-order": noRegistryOrder,
  "no-device-clock": noDeviceClock,
  "no-unknown-storage-key": noUnknownStorageKey,
  "no-fixed-ink": noFixedInk,
} };
