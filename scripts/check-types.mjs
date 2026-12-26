#!/usr/bin/env node
// Type-checks the app (tsconfig.json) and allows only the errors that were
// already there when type checking was switched on.
//
//   node scripts/check-types.mjs             fail on a new error or a stale list
//   node scripts/check-types.mjs --update    take fixed errors off the list
//   node scripts/check-types.mjs --tolerate-stale   deploy: only new errors fail
//
// The list (scripts/lint/known-type-errors.json) counts errors per file, code
// and the piece of code they sit on, not per line, so moving or reformatting
// code does not disturb it. Codes in NEVER cannot be listed at all: they are
// the ones that crash.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

export const NEVER = {
  2304: "a name that does not exist", 2552: "a misspelled name", 2300: "a name declared twice", 2451: "a name declared twice", 2393: "a function declared twice",
  2448: "a const used before it is set", 2454: "a variable used before it is set", 2554: "the wrong number of arguments", 2555: "too few arguments",
  2551: "a misspelled property", 2367: "a comparison that is never true", 2588: "writing to a const", 1117: "a key written twice",
};

const chain = m => (typeof m === "string" ? m : m.messageText + (m.next || []).map(n => " " + chain(n)).join(""));

/**
 * TypeScript lets JavaScript leave any argument out. That is a crash when the
 * function then reads a field of it with no check, so report exactly that.
 */
export function droppedArguments(program) {
  const checker = program.getTypeChecker(), found = [], needs = new Map(), globals = new Map();
  const app = program.getSourceFiles().filter(f => f.fileName.endsWith(".jsx"));
  for (const f of app) for (const s of f.statements) if (ts.isFunctionDeclaration(s) && s.name) globals.set(s.name.text, s);
  // `window._share?.(x)` is the same global function, though its type is lost.
  const callee = call => {
    const e = call.expression;
    if (ts.isPropertyAccessExpression(e) && e.expression.getText() === "window") return globals.get(e.name.text);
    return checker.getResolvedSignature(call)?.declaration;
  };
  // Which parameters does this function read a field of, and never test?
  const needed = fn => {
    if (needs.has(fn)) return needs.get(fn);
    const params = fn.parameters.map(p => (ts.isIdentifier(p.name) && !p.initializer && !p.dotDotDotToken && !p.questionToken ? p.name.text : null));
    needs.set(fn, []);   // a function that calls itself
    const read = new Set(), tested = new Set(), passed = [];
    (function walk(n) {
      if (ts.isIdentifier(n) && params.includes(n.text) && n.parent !== fn && !ts.isParameter(n.parent)) {
        const p = n.parent;
        if (ts.isPropertyAccessExpression(p) && p.name === n) return;
        if (ts.isPropertyAccessExpression(p) && p.expression === n && !p.questionDotToken) read.add(n.text);
        else if (ts.isCallExpression(p) && p.arguments.includes(n)) passed.push([n.text, p, p.arguments.indexOf(n)]);
        else if (!(ts.isCallExpression(p) || ts.isPropertyAssignment(p) || ts.isShorthandPropertyAssignment(p) || ts.isJsxExpression(p))) tested.add(n.text);
      }
      ts.forEachChild(n, walk);
    })(fn.body);
    // Handed on to a function that reads a field of it.
    for (const [name, call, i] of passed) { const to = callee(call); if (to?.body && ts.isFunctionLike(to) && needed(to)[i]) read.add(name); }
    const out = params.map(p => (p && read.has(p) && !tested.has(p) ? p : null));
    needs.set(fn, out);
    return out;
  };
  for (const file of app) (function walk(n) {
    if (ts.isCallExpression(n) && !n.arguments.some(ts.isSpreadElement)) {
      const fn = callee(n);
      if (fn && ts.isFunctionLike(fn) && fn.body) needed(fn).forEach((p, i) => {
        if (p && i >= n.arguments.length) found.push({ file, start: n.expression.getStart(), length: n.expression.getWidth(), code: 2554, messageText: `${n.expression.getText().slice(0, 60)}() is called without \`${p}\`, and it reads a field of ${p} without checking it` });
      });
    }
    ts.forEachChild(n, walk);
  })(file);
  return found;
}

/** One diagnostic as the entries it stands for: a component left without two props is two. */
function entries(d) {
  const code = d.code, full = chain(d.messageText), text = ts.flattenDiagnosticMessageText(d.messageText, " ").replace(/\s+/g, " ").slice(0, 260);
  if (!d.file) return [{ file: "tsconfig.json", line: 1, code, text, key: `tsconfig TS${code}` }];
  const file = path.basename(path.dirname(d.file.fileName)) === "festivals" ? `data/festivals/${path.basename(d.file.fileName)}` : path.basename(d.file.fileName);
  const line = d.file.getLineAndCharacterOfPosition(d.start).line + 1;
  const at = d.file.text.slice(d.start, d.start + d.length).split("\n")[0].replace(/\s+/g, " ").slice(0, 48);
  if ([2322, 2739, 2740, 2741].includes(code) && /^[A-Z_]\w*$/.test(at) && d.file.text[d.start - 1] === "<") {
    const one = /Property '([\w-]+)' is missing in type/.exec(full), many = /missing the following properties from type [^]*: ([\w, ]+?)(?:, and \d+ more\.?)?$/.exec(full);
    const props = one ? [one[1]] : many ? many[1].split(", ") : null;
    if (props) return props.map(p => ({ file, line, code, prop: true, key: `<${at}> without ${p}`, text: `<${at}> is used without \`${p}\`. Pass it, or give it a default in ${at} if it is optional` }));
  }
  return [{ file, line, code, text, key: `${file} TS${code} ${at}` }];
}

export function typeErrors(root, tsconfig = "tsconfig.json") {
  const cfg = ts.readConfigFile(path.join(root, tsconfig), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config || {}, ts.sys, root);
  const program = ts.createProgram(parsed.fileNames, parsed.options);
  const files = program.getSourceFiles().filter(f => f.fileName.endsWith(".jsx")).length;
  return { files, errors: [...(cfg.error ? [cfg.error] : []), ...parsed.errors, ...ts.getPreEmitDiagnostics(program), ...droppedArguments(program)].flatMap(entries) };
}

/** The errors in one made-up app file, for scripts/test-guardrails.mjs. */
export function typeErrorsIn(root, source) {
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile).config, ts.sys, root);
  const file = path.join(root, "guardrail-fixture.jsx"), host = ts.createCompilerHost(options), real = host.getSourceFile.bind(host);
  host.getSourceFile = (f, ...rest) => (f === file ? ts.createSourceFile(f, source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.JSX) : real(f, ...rest));
  const program = ts.createProgram([path.join(root, "types/plursky.d.ts"), file], options, host);
  return [...ts.getPreEmitDiagnostics(program), ...droppedArguments(program)].flatMap(entries);
}

// A prop some caller already leaves out is optional however often it is left out.
const count = errors => { const n = {}; for (const e of errors) n[e.key] = e.prop ? 1 : (n[e.key] || 0) + 1; return n; };
const anywhere = k => k.slice(k.indexOf(" ") + 1);

/** New errors, and list entries that no longer have one. */
export function compare(errors, known) {
  const now = count(errors), fresh = [], stale = {};
  for (const k in known) if ((now[k] || 0) < known[k]) stale[k] = known[k] - (now[k] || 0);
  // An error that left one file and turned up in another is code that moved.
  const moved = {}, seen = {};
  for (const k in stale) moved[anywhere(k)] = (moved[anywhere(k)] || 0) + stale[k];
  for (const e of errors) {
    if (NEVER[e.code] || e.file === "tsconfig.json") { fresh.push(e); continue; }
    if (e.prop) { if (!known[e.key] && !seen[e.key]) fresh.push(e); seen[e.key] = 1; continue; }
    seen[e.key] = (seen[e.key] || 0) + 1;
    if (seen[e.key] <= (known[e.key] || 0)) continue;
    if (moved[anywhere(e.key)] > 0) { moved[anywhere(e.key)]--; continue; }
    fresh.push(e);
  }
  return { fresh, stale };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), listPath = path.join(root, "scripts/lint/known-type-errors.json");
  const { files, errors } = typeErrors(root);
  if (files < 15) { console.error(`✗ types: only ${files} app files were read, so nothing was checked`); process.exit(1); }
  const create = process.argv.includes("--create");
  const known = create ? count(errors) : JSON.parse(readFileSync(listPath, "utf8"));
  const { fresh, stale } = compare(errors, known);
  for (const e of fresh) console.log(`✗ ${e.file}:${e.line} TS${e.code} ${e.text}${NEVER[e.code] ? ` [${NEVER[e.code]}]` : ""}`);
  if (fresh.length) { console.error(`\n✗ types: ${fresh.length} new error(s). Fix them; the list of old ones only shrinks.`); process.exit(1); }
  const left = Object.values(stale).reduce((a, b) => a + b, 0);
  if (process.argv.includes("--update") || create) {
    writeFileSync(listPath, JSON.stringify(Object.fromEntries(Object.entries(count(errors)).sort(([a], [b]) => (a < b ? -1 : 1))), null, 1) + "\n");
    console.log(`✓ types: ${errors.length} old error(s) listed`);
  } else if (left && !process.argv.includes("--tolerate-stale")) {
    for (const k in stale) console.log(`  gone: ${k}`);
    console.error(`✗ types: ${left} old error(s) are fixed or moved. Run \`npm run check:update\` and commit the shorter list.`);
    process.exit(1);
  } else console.log(`✓ types: no new errors (${errors.length} old ones still listed)`);
}
