// `npm run lint`. Every rule here is on because it would have stopped a bug this
// app shipped (scripts/lint/rules.mjs, ops/regressions.json). Style is not
// linted. Findings that predate a rule sit in eslint-suppressions.json, counted
// per file: a new one fails, and a fixed one has to leave the list.
import { readFileSync } from "node:fs";
import hooks from "eslint-plugin-react-hooks";
import * as parser from "./scripts/lint/parser.mjs";
import { loadRegistry } from "./scripts/lib/load-registry.mjs";
import plursky from "./scripts/lint/rules.mjs";

// Names that belong to one festival: every stage or festival name of two words
// or more that only one brand uses ("Quantum Valley", not "Main Stage").
const { REG, DS } = loadRegistry(import.meta.dirname);
const owners = {};
for (const { config: c } of REG) for (const n of [c.name, ...(DS[c.id]?.stages || []).map(s => s.name)])
  if (/\S\s+\S/.test(n || "") && n.length > 7 && !/^(?:the )?(?:main|second|side|silent disco|festival|all|beach|club|forest) ?(?:stage)?$/i.test(n)) (owners[n] ??= new Set()).add(c.brand);
const names = Object.keys(owners).filter(n => owners[n].size === 1);

const keys = JSON.parse(readFileSync(new URL("./scripts/lint/storage-keys.json", import.meta.url), "utf8"));

export default [
  // Only the app's own source: build/, dist/ and the iOS copy are its output.
  { ignores: ["*/**"] },
  {
    files: ["*.jsx"],
    languageOptions: { parser, sourceType: "script" },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    plugins: { "react-hooks": hooks, plursky },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
      "plursky/no-unchecked-find": "error",
      "plursky/no-detached-native": "error",
      "plursky/no-unguarded-api": "error",
      "plursky/no-silent-http-failure": "error",
      "plursky/no-unbounded-wait": "error",
      "plursky/no-stale-spread": "error",
      "plursky/no-festival-literal": ["error", { names }],
      "plursky/no-registry-order": "error",
      "plursky/no-device-clock": "error",
      "plursky/no-unknown-storage-key": ["error", { keys }],
      "plursky/no-fixed-ink": "error",
      "array-callback-return": "error",
      "no-async-promise-executor": "error",
      "no-constant-binary-expression": "error",
      "no-dupe-args": "error",
      "no-dupe-else-if": "error",
      "no-dupe-keys": "error",
      "no-duplicate-case": "error",
      "no-fallthrough": "error",
      "no-func-assign": "error",
      "no-self-assign": "error",
      "no-self-compare": "error",
      "no-unreachable": "error",
      "no-unsafe-finally": "error",
      "no-unsafe-negation": "error",
      "use-isnan": "error",
      "valid-typeof": "error",
    },
  },
  // Festival facts are supposed to be here.
  { files: ["data.jsx"], rules: { "plursky/no-festival-literal": "off" } },
];
