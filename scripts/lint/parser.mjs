// The JSX parser ESLint uses, plus one rename in the syntax tree only.
//
// This codebase names private components `_Lightbox` and private hooks
// `_useFanCareer`. eslint-plugin-react-hooks recognises neither spelling, so it
// would skip exactly those functions. Before the rules run, `_Lightbox` is read
// as `Lightbox_` and `_useX` as `useX_`. The source is not touched.
import * as espree from "espree";

const rename = name =>
  /^_+[A-Z][A-Za-z0-9]*[a-z]/.test(name) || /^_+use[A-Z]/.test(name) ? name.replace(/^_+/, "") + "_" : name;

function walk(node) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) { for (const n of node) walk(n); return; }
  if (typeof node.type !== "string") return;
  if (node.type === "Identifier" || node.type === "JSXIdentifier") node.name = rename(node.name);
  for (const key of Object.keys(node)) if (key !== "parent" && key !== "loc" && key !== "range") walk(node[key]);
}

export function parseForESLint(code, options) {
  const ast = espree.parse(code, {
    ...options, ecmaVersion: "latest", sourceType: "script", ecmaFeatures: { jsx: true },
    loc: true, range: true, tokens: true, comment: true,
  });
  walk(ast.body);
  return { ast };
}
export const meta = { name: "plursky-jsx", version: "1" };
