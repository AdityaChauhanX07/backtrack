#!/usr/bin/env node
// Checks any lost-property desk against OLPK 0.1, from outside, the way a stranger sees it.
//
//   node desk-checker/check.mjs https://desk.example/ [--canary <text>] [--json]
//
// It makes about 20 searches, so a desk that limits visitors to 30 an hour can be checked once
// an hour. With --canary, first put that text in an item's private details at your desk. The
// check fails if it turns up in anything public.

import { readFileSync, readdirSync } from "node:fs";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import Ajv from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { verifyRecord } from "../olpk-spec/custody.js";
import { isPublicSummary } from "../olpk-spec/disclosure.js";
import { CATEGORIES } from "../olpk-spec/vocab.js";

const DAY = 86_400_000;
const SCHEMAS = new URL("../olpk-spec/schemas/", import.meta.url);

const ajv = new Ajv({ allErrors: true, strictRequired: false, allowUnionTypes: true });
addFormats(ajv);
for (const file of readdirSync(SCHEMAS)) ajv.addSchema(JSON.parse(readFileSync(new URL(file, SCHEMAS), "utf8")));

export function problemsWith(name, value) {
  const validate = ajv.getSchema(`urn:olpk:0.1:${name}`);
  return validate(value) ? [] : validate.errors.map(({ instancePath, message, params }) => `${instancePath || "/"} ${message} ${params.additionalProperty ?? ""}`.trim());
}

const daysAgo = (days, time) => `${new Date(Date.now() - days * DAY).toISOString().slice(0, 10)}T${time}`;

export async function checkDesk(address, { canary, fetch: get = fetch } = {}) {
  const results = [];
  const pages = [];
  const note = (rule, problems) => results.push({ rule, passed: problems.length === 0, problems });

  async function read(url) {
    const response = await get(url, { headers: { Origin: "https://olpk-check.example" }, signal: AbortSignal.timeout(15_000) });
    const text = await response.text();
    pages.push({ url: String(url), text });
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {}
    return { status: response.status, body, open: response.headers.get("Access-Control-Allow-Origin") === "*" };
  }

  const profile = await read(new URL("/.well-known/olpk-desk.json", address)).catch((error) => ({ failure: error.message }));
  const about = profile.body;
  note("The desk publishes its profile", about ? problemsWith("desk-profile", about) : [profile.failure ?? `The profile answered ${profile.status}.`]);
  if (!results[0].passed) return results;
  note("Any site can read the profile", profile.open ? [] : ["Send Access-Control-Allow-Origin: * with it."]);

  const { origin } = new URL(address);
  const network = await read(`${about.desk}.network.json`);
  const manifest = await read(`${origin}/agent-manifest.json`);
  const listed = manifest.body?.networks?.some(({ name }) => about.desk.endsWith(`/${name}`));
  note("Its agent network is published for other assistants", [
    ...(network.body?.tools?.length ? [] : [`${about.desk}.network.json has no agents.`]),
    ...(network.open ? [] : ["Other sites can't read the network file."]),
    ...(listed ? [] : ["agent-manifest.json doesn't list the network."]),
  ]);

  const search = (query) => {
    const url = new URL(about.search);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    return read(url);
  };
  const lately = { lost_from: daysAgo(13, "00:00"), lost_to: daysAgo(0, "23:59") };
  const refusals = {
    "with no category": { ...lately },
    "with a made-up category": { ...lately, category: "everything" },
    "over more than 14 days": { category: "bag", lost_from: daysAgo(40, "00:00"), lost_to: daysAgo(0, "23:59") },
    "with no dates": { category: "bag" },
  };
  const allowed = [];
  for (const [how, query] of Object.entries(refusals)) {
    const { status } = await search(query);
    if (status < 400 || status >= 500) allowed.push(`It answered ${status} to a search ${how}.`);
  }
  note("It refuses searches that fish for its inventory", allowed);

  const answers = [];
  for (const category of CATEGORIES) answers.push({ category, ...(await search({ ...lately, category })) });
  const limited = answers.filter(({ status }) => status === 429);
  if (limited.length) {
    note("It answers a proper search", [`${limited.length} searches were over its limit. Wait an hour and check again.`]);
    return results;
  }
  note("It answers a proper search", answers.flatMap(({ category, status, body }) => (status === 200 ? problemsWith("desk-results", body).map((problem) => `${category}: ${problem}`) : [`${category}: answered ${status}.`])));
  note("Any site can search it", answers.every(({ open }) => open) ? [] : ["Send Access-Control-Allow-Origin: * with search answers."]);

  const candidates = answers.flatMap(({ body }) => body?.candidates ?? []);
  note(
    "Its summaries use public words only",
    candidates.filter(({ summary }) => !isPublicSummary(summary)).map(({ summary }) => `"${summary}" says more than colour, kind, size, day and part of day.`),
  );
  const moved = candidates.filter(({ custody }) => custody);
  const unproven = [];
  for (const { custody } of moved) {
    if (custody.from_desk !== about.desk || !(await verifyRecord(custody, about.keys))) unproven.push(`${custody.custody_ref} isn't signed by a key in the profile.`);
  }
  note(`Its custody records are signed (${moved.length} seen)`, unproven);

  if (canary) {
    await read(about.page);
    note("The canary stays private", pages.filter(({ text }) => text.includes(canary)).map(({ url }) => `It appears at ${url}.`));
  }
  return results;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { canary: { type: "string" }, json: { type: "boolean" } } });
  if (!URL.canParse(positionals[0])) {
    console.error("Usage: node desk-checker/check.mjs https://desk.example/ [--canary <text>] [--json]");
    process.exit(2);
  }
  const results = await checkDesk(positionals[0], values);
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else {
    for (const { rule, passed, problems } of results) console.log([`${passed ? "PASS" : "FAIL"}  ${rule}`, ...problems.map((problem) => `      ${problem}`)].join("\n"));
  }
  process.exit(results.every(({ passed }) => passed) ? 0 : 1);
}
