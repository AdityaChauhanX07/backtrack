// Response headers for each site's static files. The build writes them to _headers for
// Cloudflare, and the dev server applies the same rules, so both behave alike.

// Providers the runtime's settings panel offers. A key can only be sent to one of these.
const ROUTERS = [
  "https://openrouter.ai",
  "https://api.otari.ai",
  "https://eu.api.otari.ai",
  "https://generativelanguage.googleapis.com",
  "https://api.groq.com",
  "https://api.openai.com",
  "https://api.anthropic.com",
];

const SANDBOX_POLICY = "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

function pagePolicy(modelOrigin, partners) {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "worker-src 'self'",
    // The reference runtime styles its chat with inline styles.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${["'self'", modelOrigin, ...ROUTERS, ...partners].join(" ")}`,
    `frame-src ${["'self'", ...partners].join(" ")}`,
    "form-action 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "require-trusted-types-for 'script'",
    "trusted-types agentify-website",
  ].join("; ");
}

// Long enough to cover one visit, short enough that a deploy shows up soon after.
const KEEP = "public, max-age=600";

export function headerRules({ network, modelOrigin, partners = [], feeds = [], bridge = [] }) {
  const open = { "Access-Control-Allow-Origin": "*" };
  const shared = [
    "/agent-manifest.json",
    `/${network}.network.json`,
    "/links.json",
    "/agent-mcp.json",
    "/.well-known/nsdeploy.json",
    "/.well-known/nsdeploy-agent.json",
    ...feeds,
  ];
  return [
    {
      path: "/*",
      set: {
        "Content-Security-Policy": pagePolicy(modelOrigin, partners),
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "strict-origin-when-cross-origin",
      },
    },
    // Partner sites load bridge/ in a hidden frame, so only the pages people use are closed to framing.
    ...["/", "/index.html", "/staff/*"].map((path) => ({ path, set: { "X-Frame-Options": "DENY" } })),
    ...shared.map((path) => ({ path, set: open })),
    ...["/runtime/*", "/shared/*", "/js/*"].map((path) => ({ path, set: { "Cache-Control": KEEP } })),
    // Cloudflare serves the page without its .html, and the dev server with it.
    ...["/bridge/action-bridge", "/bridge/action-bridge.html"].map((path) => ({
      path,
      set: { Link: bridge.map((module) => `<${module}>; rel=modulepreload`).join(", ") },
    })),
    {
      path: "/runtime/sandbox-worker.js",
      unset: ["Content-Security-Policy"],
      set: { "Content-Security-Policy": SANDBOX_POLICY },
    },
  ];
}

export function headersFile(rules) {
  return rules
    .map(({ path, unset = [], set }) =>
      [path, ...unset.map((name) => `  ! ${name}`), ...Object.entries(set).map(([name, value]) => `  ${name}: ${value}`)].join("\n"),
    )
    .join("\n\n")
    .concat("\n");
}

export function headersFor(rules, pathname) {
  const headers = {};
  for (const { path, unset = [], set } of rules) {
    if (path.endsWith("*") ? !pathname.startsWith(path.slice(0, -1)) : path !== pathname) continue;
    for (const name of unset) delete headers[name];
    Object.assign(headers, set);
  }
  return headers;
}
