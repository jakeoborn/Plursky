// Every localStorage key the app's source names, read from the .jsx files.
//
// Four ways a key reaches localStorage in this codebase, all collected:
//   1. a literal or template as the first argument: localStorage.getItem("x")
//   2. a name bound to one: const X_KEY = "x"; localStorage.getItem(X_KEY)
//      (including a function returning a template: function _k(fid) { return `${fid}_x` })
//   3. a local `const key = "x"` read a few lines later by localStorage.*(key)
//   4. a helper whose body passes its own parameter to localStorage.* (data.jsx
//      _l3Read, chrome.jsx _readJsonStore): every call site's first argument
//
// A template's ${...} parts become "*" so a key reads as a glob ("*_saved_v1").
// Comment lines are skipped so a key mentioned only in prose is not counted.
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const LS_CALL = /localStorage\.(?:getItem|setItem|removeItem)\(\s*([^,)]+)/g;
const lit = s => {
  const m = s.trim().match(/^(["'`])((?:\\.|(?!\1).)*)\1$/);
  return m ? m[2].replace(/\$\{[^}]*\}/g, "*") : null;
};
const ENUMERATED = Symbol("enumerated");
const stripComments = src => src.split("\n").map(l => (/^\s*(\/\/|\*|\/\*)/.test(l) ? "" : l)).join("\n");

export function scanStorageKeys(root) {
  const files = readdirSync(root).filter(f => f.endsWith(".jsx")).sort();
  const srcs = Object.fromEntries(files.map(f => [f, stripComments(readFileSync(path.join(root, f), "utf8"))]));
  const all = Object.values(srcs).join("\n");

  // Names bound to a key string, anywhere in the source.
  const bound = new Map();
  for (const m of all.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(["'`][^"'`\n]*["'`])/g)) {
    const v = lit(m[2]); if (v != null && !bound.has(m[1])) bound.set(m[1], v);
  }
  for (const m of all.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{\s*return\s+(`[^`\n]*`)\s*;?\s*\}/g)) {
    const v = lit(m[2]); if (v != null) bound.set(`${m[1]}()`, v);
  }

  // Helpers that hand their own first parameter to localStorage.
  const helpers = new Set(), helperParams = new Set();
  for (const m of all.matchAll(/(?:function\s+([A-Za-z_$][\w$]*)\s*\(\s*([A-Za-z_$][\w$]*)[^)]*\)\s*\{([^]*?)\n\}|const\s+([A-Za-z_$][\w$]*)\s*=\s*\(\s*([A-Za-z_$][\w$]*)\s*\)\s*=>([^\n]*))/g)) {
    const [name, param, body] = m[1] ? [m[1], m[2], m[3]] : [m[4], m[5], m[6]];
    if (new RegExp(`localStorage\\.(?:getItem|setItem|removeItem)\\(\\s*${param.replace(/\$/g, "\\$")}\\s*[,)]`).test(body)) { helpers.add(name); helperParams.add(param); }
  }

  const keys = new Map();   // key -> Set(file)
  const unresolved = [];
  const add = (k, f) => { if (!keys.has(k)) keys.set(k, new Set()); keys.get(k).add(f); };
  const resolve = (arg, src, at) => {
    const a = arg.trim();
    const l = lit(a); if (l != null) return l;
    const call = a.match(/^([A-Za-z_$][\w$]*)\(/); if (call && bound.has(`${call[1]}()`)) return bound.get(`${call[1]}()`);
    // `typeof X !== "undefined" ? X : "fallback"`: the fallback is the key
    const tern = a.match(/\?\s*([A-Za-z_$][\w$]*)\s*:\s*(["'`][^"'`]*["'`])$/);
    if (tern) return lit(tern[2]);
    if (/^[A-Za-z_$][\w$]*$/.test(a)) {
      // The nearest preceding binding of that name in the same file wins over a
      // global one; when it is not a string (`const k = localStorage.key(i)`)
      // the key is dynamic and stays unresolved.
      const before = src.slice(Math.max(0, at - 4000), at);
      const local = [...before.matchAll(new RegExp(`(?:const|let|var)\\s+${a.replace(/\$/g, "\\$")}\\s*=\\s*([^;\\n]*)`, "g"))].pop();
      if (local) return lit(local[1]);
      // `for (const k of keys)` walks keys that already exist: it reads, it
      // never names a new key, so it is neither a key nor unresolved.
      if (new RegExp(`for\\s*\\(\\s*(?:const|let|var)\\s+${a.replace(/\$/g, "\\$")}\\s+(?:of|in)\\b`).test(before)) return ENUMERATED;
      // A global fallback only for constant-style names (X_KEY, _SAVED_KEY):
      // a lowercase `k` here is a callback parameter, not the global `k`.
      if (/^_?[A-Z]/.test(a) && bound.has(a)) return bound.get(a);
    }
    return null;
  };
  for (const [f, src] of Object.entries(srcs)) {
    for (const m of src.matchAll(LS_CALL)) {
      const k = resolve(m[1], src, m.index);
      // removeItem only clears; a dynamic one (a cleanup loop) creates no key.
      if (k === ENUMERATED) continue;
      if (k != null) add(k, f); else if (!/removeItem/.test(m[0]) && !helperParams.has(m[1].trim())) unresolved.push(`${f}: ${m[0].slice(0, 80)}`);
    }
    for (const h of helpers) {
      for (const m of src.matchAll(new RegExp(`(?<![\\w$.])${h.replace(/\$/g, "\\$")}\\(\\s*([^,)]+)`, "g"))) {
        if (/^function\b/.test(src.slice(Math.max(0, m.index - 9), m.index + h.length).trim())) continue;
        const k = resolve(m[1], src, m.index);
        if (k != null && k !== ENUMERATED) add(k, f);
      }
    }
  }
  return { keys, unresolved, helpers: [...helpers] };
}
