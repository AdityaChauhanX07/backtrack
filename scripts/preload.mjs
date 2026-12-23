// Finds every module a page will load. Announcing them up front lets the browser fetch them
// together, where following the imports would take a round trip for each level.

import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { posix } from "node:path";

const IMPORTS = /(?:^\s*(?:import|export)\b[^"';(]*?|\bimport\()["'](\.{1,2}\/[^"']+)["']/gm;
const ENTRY = /^([ \t]*)<script type="module" src="([^"]+)"><\/script>/m;

function modulesFrom(root, entries) {
  const found = new Set();
  const visit = (path) => {
    if (found.has(path) || !existsSync(root + path)) return;
    found.add(path);
    for (const [, next] of readFileSync(root + path, "utf8").matchAll(IMPORTS)) visit(posix.join(posix.dirname(path), next));
  };
  entries.forEach(visit);
  return [...found];
}

export function preloadPages(root) {
  for (const entry of readdirSync(root, { recursive: true })) {
    if (!entry.endsWith("index.html")) continue;
    const page = readFileSync(root + entry, "utf8");
    const [script, indent, src] = page.match(ENTRY) ?? [];
    if (!script) continue;
    const folder = posix.dirname(entry);
    const links = modulesFrom(root, [posix.join(folder, src)]).map((path) => `${indent}<link rel="modulepreload" href="${posix.relative(folder, path)}">`);
    writeFileSync(root + entry, page.replace(script, [...links, script].join("\n")));
  }
}

// The organizers' bridge page isn't ours to edit, so its modules go in a header.
export const bridgeModules = (root) => modulesFrom(root, ["runtime/action-bridge.js", "bridge/bridge-actions.js"]).map((path) => `/${path}`);
