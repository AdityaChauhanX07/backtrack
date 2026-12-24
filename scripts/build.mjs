// Builds every site into dist/<target>/<site>. Usage: node scripts/build.mjs [local|live]

import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { headerRules, headersFile } from "./headers.mjs";
import { bridgeModules, preloadPages } from "./preload.mjs";
import { DESKS, ROOT, deskConfig, deskSeed, originsFor } from "./targets.mjs";

export const MODEL = "gemini-3.5-flash-lite";
const TEXT = /\.(html|css|js|hocon|svg|json)$/;

const source = (path) => fileURLToPath(new URL(path, ROOT));
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

export const distFor = (target, site) => source(`dist/${target}/${site}/`);

function fill(text, tokens, name) {
  return text.replace(/@([a-z_]+)@/g, (_, token) => {
    if (!(token in tokens)) throw new Error(`${name}: nothing to put in place of @${token}@`);
    return tokens[token];
  });
}

function copyFilled(from, to, tokens) {
  cpSync(from, to, { recursive: true });
  for (const entry of readdirSync(to, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || !TEXT.test(entry.name)) continue;
    const path = `${entry.parentPath}/${entry.name}`;
    const text = readFileSync(path, "utf8");
    const filled = fill(text, tokens, path);
    if (filled !== text) writeFileSync(path, filled);
  }
}

function manifest({ brand, network, front, primary, actions, peers, hocon }, origins) {
  const { description, sample_queries } = hocon.metadata;
  return {
    brand,
    networks: [
      { name: network, front_man: front, hocon: `./${network}.network.json`, description, tags: ["lost-property", "olpk"], sample_queries },
    ],
    llm_router: {
      base_url: `${origins["demo-llm"]}/v1`,
      mock: true,
      byok_router: "https://generativelanguage.googleapis.com/v1beta/openai",
    },
    allowed_peers: peers,
    peer_policy: {
      mode: "closed",
      deny_origins: [],
      note: peers.length
        ? "Calls only the registry and the desks in allowed_peers, each after the owner agrees."
        : "Calls no other site.",
    },
    agent_mcp: {
      protocol: "nsdeploy-agent-mcp/v1",
      network,
      front_man: front,
      available: false,
      reason: "This is a static site; a public MCP facade requires an application host.",
    },
    theme: { primary },
    linking: {
      protocol: "nsdeploy-link/v1",
      exports: [{ network, front_man: front, aliases: [network, front], url: network }],
      imports: [],
      link_updates: { mode: "browser-local" },
    },
    deployment: {
      mode: "static",
      self_contained_runtime: true,
      browser_mock: false,
      direct_byok: true,
      direct_mcp_requires_cors: true,
      public_mcp_facade: false,
    },
    actions: { version: 1, module: "./site-actions.js", bridge: "./bridge/action-bridge.html", agentTools: actions },
  };
}

async function publish(site, target, origins, { from, hocon, tokens, generated = {}, feeds = [], ...details }) {
  const { network, front, peers } = details;
  const home = distFor(target, site);
  const out = `${home}public/`;
  rmSync(home, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  copyFilled(source(from), out, tokens);
  cpSync(source("shared"), `${out}shared`, { recursive: true });
  cpSync(source("olpk-spec"), `${out}js/olpk`, { recursive: true, filter: (path) => !/schemas|\.md$/.test(path) });
  cpSync(source("demo/story.js"), `${out}js/story.js`);
  cpSync(source("vendor/agentify/runtime"), `${out}runtime`, { recursive: true });
  for (const [path, content] of Object.entries(generated)) writeFileSync(out + path, content);

  const networkSource = fill(readFileSync(source(hocon), "utf8"), tokens, hocon);
  const { parseHocon } = await import("../vendor/agentify/runtime/hocon.js");
  const parsed = parseHocon(networkSource);
  const own = new Set(parsed.tools.flatMap(({ tools = [] }) => tools).filter((tool) => tool.startsWith("website_")));
  const actions = [...own].map((tool) => tool.slice("website_".length));
  writeFileSync(`${out}${network}.hocon`, networkSource);
  writeFileSync(`${out}agent-manifest.json`, json(manifest({ ...details, actions, hocon: parsed }, origins)));
  writeFileSync(`${out}links.json`, json({ version: 1, networks: { [network]: {} } }));

  preloadPages(out);
  const rules = headerRules({ network, modelOrigin: origins["demo-llm"], partners: peers, feeds, bridge: bridgeModules(out) });
  writeFileSync(`${out}_headers`, headersFile(rules));
  writeFileSync(`${home}headers.json`, json(rules));

  const report = execFileSync(
    process.execPath,
    [source("vendor/agentify/scripts/build_network.mjs"), `${out}${network}.hocon`, "--manifest", `${out}agent-manifest.json`],
    { encoding: "utf8" },
  );
  const warnings = report.split("\n").filter((line) => /warning/i.test(line));
  console.log(`${site}: ${network}, ${front}${warnings.length ? `\n  ${warnings.join("\n  ")}` : ""}`);
}

const networkUrl = ({ origin, network }) => `${origin}/${network}`;
const inWords = (names, type) => new Intl.ListFormat("en-GB", { type }).format(names);

function registryEntry(desk) {
  const { id, name, covers, matches, address, hours, holding_days, after_holding, transfers_to } = desk;
  return {
    desk: networkUrl(desk),
    id,
    name,
    page: `${desk.origin}/`,
    address,
    hours,
    covers,
    matches,
    holding_days,
    after_holding,
    transfers_to: transfers_to && networkUrl(transfers_to),
  };
}

export const workerName = (origin) => new URL(origin).hostname.split(".")[0];

function wranglerConfig(site, target, origins, databases) {
  const name = target === "local" ? site : workerName(origins[site]);
  return {
    name,
    compatibility_date: "2026-12-01",
    // Desks on one account call each other when an item moves.
    compatibility_flags: ["global_fetch_strictly_public"],
    ...(site !== "demo-llm" && { assets: { directory: "./public", html_handling: "auto-trailing-slash" } }),
    ...(DESKS.includes(site) && {
      main: "./worker.ts",
      assets: { directory: "./public", binding: "ASSETS", run_worker_first: ["/api/*", "/.well-known/olpk-desk.json"] },
      d1_databases: [{ binding: "DB", database_name: `${name}-desk`, database_id: databases[site] ?? "local" }],
    }),
    ...(site === "demo-llm" && { main: "./worker.js" }),
    // Desks log faults only. A log of every request would hold claim references.
    observability: DESKS.includes(site) ? { enabled: true, logs: { enabled: true, invocation_logs: false } } : { enabled: false },
  };
}

export async function build(target = "local", { databases = {} } = {}) {
  const origins = originsFor(target);
  const desks = DESKS.map((id) => deskConfig(id, origins));
  const registry = { name: "Open Lost Property Registry", origin: origins.registry, network: "lost_property_registry" };
  const partner = ({ id, name, short_name, origin, network, theme }) => ({
    id, name, short_name, origin, tool: network, url: `${origin}/${network}`, theme,
  });

  await publish("registry", target, origins, {
    from: "registry/site",
    hocon: "registry/network.hocon",
    network: registry.network,
    front: "registry",
    brand: registry.name,
    primary: "#1b1b1a",
    peers: [],
    tokens: { model: MODEL, backtrack_origin: origins.backtrack },
    generated: {
      "desks.json": json({ olpk: "0.1", registry: networkUrl(registry), desks: desks.map(registryEntry) }),
      "js/short-names.js": `export const SHORT_NAMES = ${JSON.stringify(Object.fromEntries(desks.map(({ id, short_name }) => [id, short_name])))};\n`,
    },
    feeds: ["/desks.json", "/schemas/*"],
  });
  cpSync(source("olpk-spec/schemas"), `${distFor(target, "registry")}public/schemas`, { recursive: true });

  for (const desk of desks) {
    const { matches, heading, tagline, short_name, theme, claim_prefix, ...config } = desk;
    await publish(desk.id, target, origins, {
      from: "desk-kit/site",
      hocon: "desk-kit/network.hocon",
      network: desk.network,
      front: "desk",
      brand: desk.name,
      primary: theme.primary,
      peers: [],
      tokens: {
        ...desk,
        model: MODEL,
        primary: theme.primary,
        covers: desk.covers.join(", "),
        backtrack_origin: origins.backtrack,
        registry_origin: origins.registry,
      },
      generated: {
        "js/desk.js": `export const DESK = ${JSON.stringify(
          { ...config, short_name, theme, areas: undefined, accepts_from: undefined, callers: [origins.backtrack], backtrack: origins.backtrack, registry: origins.registry },
          null,
          2,
        )};\n`,
      },
    });
    const home = distFor(target, desk.id);
    writeFileSync(`${home}desk.json`, json({ ...config, claim_prefix }));
    writeFileSync(`${home}seed.json`, json(desk.demo ? deskSeed(desk.id) : null));
    writeFileSync(
      `${home}worker.ts`,
      `import { serveDesk } from "../../../desk-kit/server/worker.ts";
import config from "./desk.json";
import seed from "./seed.json";

export default serveDesk(config, seed);
`,
    );
    writeFileSync(`${home}wrangler.json`, json(wranglerConfig(desk.id, target, origins, databases)));
  }

  await publish("backtrack", target, origins, {
    from: "backtrack/site",
    hocon: "backtrack/network.hocon",
    network: "backtrack_assistant",
    front: "backtrack",
    brand: "Backtrack",
    primary: "#1b1b1a",
    peers: [registry, ...desks].map(({ origin }) => origin),
    tokens: {
      model: MODEL,
      registry_url: networkUrl(registry),
      registry_origin: origins.registry,
      desk_labels: desks.map((desk) => `"${networkUrl(desk)}": ${JSON.stringify(desk.name)}`).join(",\n        "),
      desk_tools: desks.map((desk) => `"${networkUrl(desk)}"`).join(",\n                "),
      desk_results: desks.map(({ id }) => `"results_${id}"`).join(", "),
      every_desk: inWords(desks.map(({ network }) => network), "conjunction"),
      one_desk: inWords(desks.map(({ network }) => network), "disjunction"),
    },
    generated: {
      "js/partners.js": `export const REGISTRY = ${JSON.stringify({ ...registry, url: networkUrl(registry), tool: registry.network }, null, 2)};

export const PARTNERS = ${JSON.stringify(Object.fromEntries(desks.map((desk) => [desk.id, partner(desk)])), null, 2)};
`,
    },
  });

  for (const site of ["backtrack", "registry"]) {
    writeFileSync(`${distFor(target, site)}wrangler.json`, json(wranglerConfig(site, target, origins, databases)));
  }
  const model = distFor(target, "demo-llm");
  rmSync(model, { recursive: true, force: true });
  mkdirSync(model, { recursive: true });
  writeFileSync(`${model}worker.js`, `export { default } from "../../../demo-llm/worker.js";\n`);
  writeFileSync(`${model}wrangler.json`, json(wranglerConfig("demo-llm", target, origins, databases)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await build(process.argv[2]);
