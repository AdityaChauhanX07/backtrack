// Publishes the sites to Cloudflare Workers, using the account wrangler is signed in to.
//
//   node scripts/deploy.mjs                 every site
//   node scripts/deploy.mjs backtrack cafe  only these
//
// Each origin in deploy.json is https://<worker name>.<your subdomain>.workers.dev. The first
// run creates each desk's database and secrets. The secrets go straight to Cloudflare and are
// kept nowhere else, and later runs leave them alone.

import { execFileSync } from "node:child_process";
import { generateKeyPairSync, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, distFor, workerName } from "./build.mjs";
import { DESKS, ROOT, SITES } from "./targets.mjs";

const at = (path) => fileURLToPath(new URL(path, ROOT));

function wrangler(args, { quiet = false } = {}) {
  return execFileSync("npx", ["wrangler", ...args], {
    cwd: at("."),
    encoding: "utf8",
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: ["ignore", "pipe", quiet ? "ignore" : "inherit"],
  });
}

function databasesFor(desks, origins) {
  const known = JSON.parse(wrangler(["d1", "list", "--json"]));
  return Object.fromEntries(
    desks.map((desk) => {
      const name = `${workerName(origins[desk])}-desk`;
      const found = known.find((database) => database.name === name);
      if (found) return [desk, found.uuid];
      console.log(`Creating the database ${name}`);
      const [id] = wrangler(["d1", "create", name]).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/);
      return [desk, id];
    }),
  );
}

function secretsOf(config) {
  try {
    return JSON.parse(wrangler(["secret", "list", "-c", config, "--format", "json"], { quiet: true })).map(({ name }) => name);
  } catch {
    // The worker doesn't exist until its first deploy.
    return [];
  }
}

function newSecrets(desk, config) {
  const set = secretsOf(config);
  const { privateKey } = generateKeyPairSync("ed25519");
  const made = {
    DESK_SECRET: randomBytes(32).toString("base64url"),
    SIGNING_KEY: JSON.stringify({ ...privateKey.export({ format: "jwk" }), kid: `${desk}-${new Date().toISOString().slice(0, 7)}` }),
  };
  return Object.fromEntries(Object.entries(made).filter(([name]) => !set.includes(name)));
}

function publish(site) {
  const config = `${distFor("live", site)}wrangler.json`;
  const args = ["deploy", "-c", config];
  if (!DESKS.includes(site)) return wrangler(args);

  wrangler(["d1", "execute", "DB", "-c", config, "--remote", "--yes", "--file", at("desk-kit/schema.sql")]);
  const secrets = newSecrets(site, config);
  if (!Object.keys(secrets).length) return wrangler(args);
  const folder = mkdtempSync(join(tmpdir(), "desk-"));
  try {
    writeFileSync(join(folder, "secrets.json"), JSON.stringify(secrets), { mode: 0o600 });
    return wrangler([...args, "--secrets-file", join(folder, "secrets.json")]);
  } finally {
    rmSync(folder, { recursive: true });
  }
}

const chosen = process.argv.slice(2);
const unknown = chosen.filter((site) => !SITES.includes(site));
if (unknown.length) {
  console.error(`No site is called ${unknown.join(" or ")}. Choose from ${SITES.join(", ")}.`);
  process.exit(2);
}
const sites = chosen.length ? chosen : SITES;
const { origins } = JSON.parse(readFileSync(at("deploy.json"), "utf8"));
await build("live", { databases: databasesFor(sites.filter((site) => DESKS.includes(site)), origins) });
for (const site of sites) {
  publish(site);
  console.log(`${site.padEnd(10)} ${origins[site]}/`);
}
