// Runs every site on this machine, each on its own port, with SQLite in place of D1.

import { createServer } from "node:http";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { extname } from "node:path";
import { fileURLToPath } from "node:url";
import demoModel from "../demo-llm/worker.js";
import { handle } from "../desk-kit/server/app.ts";
import { openD1 } from "../tests/support/d1.mjs";
import { newSigningKey } from "../tests/support/desks.mjs";
import { build, distFor } from "./build.mjs";
import { headersFor } from "./headers.mjs";
import { DESKS, SITES, originsFor } from "./targets.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".hocon": "text/plain; charset=utf-8",
};

export function serveFile(folder, pathname, rules = []) {
  const root = folder.replace(/\/$/, "");
  let path = decodeURIComponent(pathname);
  if (path.includes("..") || path === "/_headers") return new Response("Not found", { status: 404 });
  if (statSync(root + path, { throwIfNoEntry: false })?.isDirectory()) path = `${path.replace(/\/$/, "")}/index.html`;
  if (!statSync(root + path, { throwIfNoEntry: false })?.isFile()) return new Response("Not found", { status: 404 });
  return new Response(readFileSync(root + path), {
    headers: { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": "no-cache", ...headersFor(rules, pathname) },
  });
}

async function toRequest(incoming, origin) {
  const body = [];
  for await (const chunk of incoming) body.push(chunk);
  return new Request(new URL(incoming.url, origin), {
    method: incoming.method,
    headers: Object.entries(incoming.headers).filter(([name]) => !name.startsWith(":")),
    body: ["GET", "HEAD"].includes(incoming.method) ? undefined : Buffer.concat(body),
  });
}

export function listen(origin, answer) {
  const { hostname, port } = new URL(origin);
  const server = createServer(async (incoming, outgoing) => {
    let response;
    try {
      response = await answer(await toRequest(incoming, origin));
    } catch (error) {
      console.error(error);
      response = new Response("The dev server failed. See its log.", { status: 500 });
    }
    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    outgoing.end(Buffer.from(await response.arrayBuffer()));
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(Number(port), hostname, () => resolve(server));
  });
}

const parse = (path) => JSON.parse(readFileSync(path, "utf8"));

// data is a folder for the desks' databases, or null to keep them in memory. pause is how
// long the scripted model waits before each answer.
export async function startSites({ data = null, pause } = {}) {
  await build("local");
  const origins = originsFor("local");
  const envs = {};
  const servers = [];
  if (data) mkdirSync(data, { recursive: true });
  for (const site of SITES) {
    if (site === "demo-llm") {
      servers.push(await listen(origins[site], (request) => demoModel.fetch(request, { PAUSE_MS: pause })));
      continue;
    }
    const home = distFor("local", site);
    const rules = parse(`${home}headers.json`);
    let desk = null;
    if (DESKS.includes(site)) {
      envs[site] = {
        DB: openD1(data ? `${data}/${site}.sqlite` : ":memory:"),
        DESK_SECRET: `local-desk-secret-for-${site}-0123456789`,
        SIGNING_KEY: await newSigningKey(site),
        STAFF_PASSPHRASE: process.env.STAFF_PASSPHRASE,
      };
      const config = parse(`${home}desk.json`);
      const seed = parse(`${home}seed.json`);
      desk = (request) => handle(request, envs[site], config, seed);
    }
    servers.push(
      await listen(origins[site], (request) => {
        const { pathname } = new URL(request.url);
        if (desk && (pathname.startsWith("/api/") || pathname === "/.well-known/olpk-desk.json")) return desk(request);
        return serveFile(`${home}public`, pathname, rules);
      }),
    );
  }
  return { origins, envs, close: () => Promise.all(servers.map((server) => new Promise((done) => server.close(done)))) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { origins } = await startSites();
  for (const [site, origin] of Object.entries(origins)) console.log(`${site.padEnd(10)} ${origin}/`);
}
