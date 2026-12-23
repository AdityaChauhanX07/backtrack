// Where each site lives. Partner addresses are baked into the published network files, so
// a build is always for one target.

import { readFileSync } from "node:fs";

export const ROOT = new URL("../", import.meta.url);
export const DESKS = ["transit", "library", "cafe", "security", "airport"];
export const SITES = ["backtrack", "registry", ...DESKS, "demo-llm"];

// Backtrack is on 127.0.0.1 and the rest on localhost. The runtime mirrors saved keys to a
// cookie on loopback hosts, and cookies ignore ports, so one shared host would hand the
// owner's key to every desk.
const local = {
  backtrack: "http://127.0.0.1:8100",
  "demo-llm": "http://localhost:8105",
  registry: "http://localhost:8110",
  transit: "http://localhost:8121",
  library: "http://localhost:8122",
  cafe: "http://localhost:8123",
  security: "http://localhost:8124",
  airport: "http://localhost:8125",
};

export function originsFor(target) {
  return target === "local" ? local : readJson("deploy.json").origins;
}

export const readJson = (path) => JSON.parse(readFileSync(new URL(path, ROOT), "utf8"));

const peer = (id, origins) => {
  const { name, network } = readJson(`desks/${id}.json`);
  return { name, origin: origins[id], network };
};

export function deskConfig(id, origins) {
  const config = readJson(`desks/${id}.json`);
  return {
    ...config,
    origin: origins[id],
    transfers_to: config.transfers_to && peer(config.transfers_to, origins),
    accepts_from: config.accepts_from.map((from) => peer(from, origins)),
  };
}

export const deskSeed = (id) => readJson(`desks/${id}.seed.json`);
