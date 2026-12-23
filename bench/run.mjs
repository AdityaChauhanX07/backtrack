// Plays every scenario against the demo desks' real server code and writes the numbers for
// Backtrack's /benchmark page.
//
//   npm run bench
//
// Each scenario runs once with its story read perfectly, which tests the network alone, and
// once for each file in bench/readings, which holds what a real model made of the story.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { mock } from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "../scripts/build.mjs";
import { DESKS, ROOT } from "../scripts/targets.mjs";
import { connectDesks, openDesks } from "../tests/support/desks.mjs";
import { GUESSES, LOOKALIKES, NOW, SCENARIOS } from "./scenarios.js";

const at = (path) => fileURLToPath(new URL(path, ROOT));
const PASSPHRASE = "bench passphrase";
const PLACE = { transit: "Central Station", library: "Hartwell Library", cafe: "Juniper Café", security: "Hartwell campus", airport: "Riverton Airport" };

mock.timers.enable({ apis: ["Date"], now: Date.parse(NOW) });
await build("local");
const { buildQuery, planSearch, readItem, readStops } = await import("../dist/local/backtrack/public/js/plan.js");
const { deskFor } = await import("../dist/local/registry/public/js/find.js");
const { pastDay } = await import("../olpk-spec/when.js");

const listed = JSON.parse(readFileSync(at("dist/local/registry/public/desks.json"), "utf8")).desks;
const byUrl = new Map(listed.map((desk) => [desk.desk, desk]));
const directory = listed.map((desk) => ({ ...desk, transfers_to: byUrl.get(desk.transfers_to) ?? null }));

async function expect(answer) {
  const { status, json } = await answer;
  if (status >= 400) throw new Error(`${status}: ${json.error}`);
  return json;
}

// Staff log every item through the desk's own API, then hand on the ones that were due.
async function stock(desks) {
  for (const id of DESKS) await expect(desks[id].signIn({ passphrase: PASSPHRASE }));
  const held = new Map();
  for (const thing of [...SCENARIOS.filter(({ item }) => item), ...LOOKALIKES]) {
    const [kind, colour, size] = thing.item;
    const desk = desks[thing.desk];
    const { item_ref: ref } = await expect(
      desk.post("/api/staff/items", { kind, colour, size: size ?? undefined, area: thing.area, found_at: thing.found, details: thing.details }),
    );
    if (thing.id) held.set(thing.id, { desk: thing.desk, ref });
    if (!thing.moved) continue;
    const { custody_ref: custody } = await expect(desk.post(`/api/staff/items/${ref}/move`));
    const arrived = await desks.security.env.DB.prepare("SELECT item_ref FROM items WHERE custody_ref = ?").bind(custody).first();
    held.set(thing.id, { desk: "security", ref: arrived.item_ref });
  }
  for (const id of DESKS) desks[id].signOut();
  return held;
}

const from = (visitor) => ({ "CF-Connecting-IP": visitor });

async function askDesk(desk, query, visitor) {
  const given = new URLSearchParams(Object.entries(query).filter(([, value]) => value?.length).map(([key, value]) => [key, String(value)]));
  return (await expect(desk.get(`/api/search?${given}`, from(visitor)))).candidates;
}

// The same steps the page takes: plan, ask, follow a move, and search again while desks are left.
async function lookFor(desks, { item, day, stops }, visitor, { follow = true } = {}) {
  const query = buildQuery({ item, day, stops });
  const placed = stops.map((stop) => ({ ...stop, desk: deskFor(stop.place, directory) }));
  const heard = new Map();
  const ask = async ({ id }) => heard.set(id, await askDesk(desks[id], query, visitor));
  let searches = 0;
  let plan;
  do {
    plan = planSearch({ day, stops: placed, answered: [...heard.keys()] }, Date.now());
    if (!plan.ask.length) break;
    searches += 1;
    for (const desk of plan.ask) await ask(desk);
    const moves = [...heard.values()].flat().filter(({ status }) => status === "moved");
    const movedTo = new Set(moves.map(({ moved_to: to }) => byUrl.get(to.network)?.id));
    if (follow) for (const desk of plan.next) if (movedTo.has(desk.id) && !heard.has(desk.id)) await ask(desk);
  } while (plan.later.length);
  const offered = [...heard].flatMap(([desk, found]) => found.filter(({ status }) => status === "held").map(({ item_ref: ref }) => ({ desk, ref })));
  return { asked: [...heard.keys()], searches, offered };
}

async function evidenceFor(desk, ref, answersFor, visitor) {
  const { questions } = await expect(desk.get(`/api/items/${ref}/questions`, from(visitor)));
  const answers = Object.fromEntries(questions.map(({ kind }) => [kind, answersFor[kind]]).filter(([, answer]) => answer));
  if (!Object.keys(answers).length) return "weak";
  const contact = { name: "Bench Claimant", email: "claimant@example.com" };
  const { claim_ref: claim } = await expect(desk.post("/api/claims", { item_ref: ref, answers, contact }, from(visitor)));
  return (await desk.env.DB.prepare("SELECT evidence FROM claims WHERE claim_ref = ?").bind(claim).first()).evidence;
}

const perfect = ({ lost, route, item, id }) => {
  const [kind, colour, size] = item ?? NOTHING_FOUND[id];
  return { item: readItem({ kind, colour, size }), day: lost, stops: readStops(route.map((desk) => ({ place: PLACE[desk] }))) };
};

// What the owners of the things nobody handed in would have said.
const NOTHING_FOUND = {
  "never-01": ["coat", "white"],
  "never-02": ["backpack", "orange"],
  "never-03": ["bracelet", "silver"],
  "never-04": ["tablet", "green"],
  "never-05": ["car key", "blue"],
};

function asRead(reading) {
  const args = reading?.saved;
  const day = args && pastDay(args.day);
  return day ? { item: readItem(args), day, stops: readStops(args.stops) } : null;
}

async function play(read, scenarios = SCENARIOS) {
  const desks = openDesks({
    ...Object.fromEntries(DESKS.map((id) => [id, { demo: false }])),
    env: { STAFF_PASSPHRASE: PASSPHRASE },
  });
  const disconnect = connectDesks(desks);
  try {
    const held = await stock(desks);
    const outcomes = [];
    for (const [index, scenario] of scenarios.entries()) {
      const { id, item } = scenario;
      const kase = read(scenario);
      const set = id.split("-")[0];
      if (!kase) {
        // A story the model couldn't read is a miss, in the moved count too.
        outcomes.push({ id, set, asked: 0, searches: 0, reached: false, found: false, first: false, wrong: 0, ...(scenario.moved && { withoutLinks: false }) });
        continue;
      }
      const { asked, searches, offered } = await lookFor(desks, kase, id);
      const target = held.get(id);
      const place = offered.findIndex(({ ref }) => ref === target?.ref);
      const outcome = {
        id,
        set,
        asked: asked.length,
        searches,
        reached: Boolean(target) && asked.includes(target.desk),
        found: place >= 0,
        first: place === 0,
        wrong: offered.length - (place >= 0 ? 1 : 0),
      };
      if (item && scenario.moved) {
        const alone = await lookFor(desks, kase, `${id}-alone`, { follow: false });
        outcome.withoutLinks = alone.offered.some(({ ref }) => ref === target.ref);
      }
      if (outcome.found) {
        const stranger = SCENARIOS.filter(({ owner }) => owner).at((index + 7) % 55);
        outcome.owner = await evidenceFor(desks[target.desk], target.ref, scenario.owner, `${id}-owner`);
        outcome.guess = await evidenceFor(desks[target.desk], target.ref, GUESSES, `${id}-guess`);
        outcome.stranger = await evidenceFor(desks[target.desk], target.ref, stranger.owner, `${id}-stranger`);
      }
      outcomes.push(outcome);
    }
    return outcomes;
  } finally {
    disconnect();
  }
}

const count = (list, test) => ({ got: list.filter(test).length, of: list.length });

function measure(outcomes) {
  const real = outcomes.filter(({ set }) => set !== "never");
  const claimed = outcomes.filter(({ owner }) => owner);
  const impostors = claimed.flatMap(({ guess, stranger }) => [guess, stranger]);
  const moved = outcomes.filter(({ withoutLinks }) => withoutLinks !== undefined);
  return {
    reached: count(real, ({ reached }) => reached),
    found: count(real, ({ found }) => found),
    first: count(real, ({ first }) => first),
    moved: count(moved, ({ found }) => found),
    moved_without_links: count(moved, ({ withoutLinks }) => withoutLinks),
    honest: count(outcomes.filter(({ set }) => set === "never"), ({ wrong }) => wrong === 0),
    owners: count(claimed, ({ owner }) => owner !== "weak"),
    impostors: count(impostors, (level) => level === "weak"),
    wrong_per_search: Number((outcomes.reduce((sum, { wrong }) => sum + wrong, 0) / outcomes.length).toFixed(2)),
    desks_per_search: Number((outcomes.reduce((sum, { asked }) => sum + asked, 0) / outcomes.length).toFixed(2)),
  };
}

// What became of each thing, for the page's shelf. A linked one is only found by following
// the desk's record of where it went.
function fates(outcomes) {
  const real = outcomes.filter(({ set }) => set !== "never");
  return Object.fromEntries(real.map(({ id, found, withoutLinks }) => [id, found ? (withoutLinks === false ? "linked" : "found") : "missed"]));
}

const PERFECT = "Perfect reading";
const outcomes = await play(perfect);
const runs = [{ reader: PERFECT, scenarios: outcomes.length, ...measure(outcomes), fates: fates(outcomes) }];
const details = { [PERFECT]: outcomes };
const folder = at("bench/readings");
for (const file of existsSync(folder) ? readdirSync(folder).sort() : []) {
  const { model, readings } = JSON.parse(readFileSync(`${folder}/${file}`, "utf8"));
  const read = SCENARIOS.filter(({ id }) => readings[id]);
  if (!read.length) continue;
  const played = await play(({ id }) => asRead(readings[id]), read);
  const seconds = read.map(({ id }) => readings[id].seconds).sort((a, b) => a - b);
  const fate = fates(played);
  // The kind of thing the model took each missed one for.
  const taken_for = Object.fromEntries(Object.keys(fate).filter((id) => fate[id] === "missed").map((id) => [id, asRead(readings[id])?.item.kind ?? null]));
  runs.push({ reader: model, scenarios: read.length, median_seconds: seconds[Math.floor(seconds.length / 2)], ...measure(played), fates: fate, taken_for });
  details[model] = played;
}

mock.timers.reset();
if (process.argv.includes("--misses")) {
  for (const [reader, list] of Object.entries(details)) {
    for (const one of list) {
      const good = one.set === "never" ? one.wrong === 0 : one.first && one.owner !== "weak" && one.guess === "weak" && one.stranger === "weak";
      if (!good || one.wrong) console.log(reader, JSON.stringify(one));
    }
  }
} else {
  const version = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: at("."), encoding: "utf8" }).trim();
  const things = SCENARIOS.filter(({ item }) => item).map(({ id, story, item: [kind, colour], desk, moved = false }) => ({ id, story, kind, colour, desk, moved }));
  writeFileSync(at("backtrack/site/benchmark/results.json"), `${JSON.stringify({ ran_at: new Date().toISOString(), version, runs, things }, null, 2)}\n`);
}
for (const { reader, fates: _, taken_for: __, ...run } of runs) {
  console.log(`${reader}: ${Object.entries(run).map(([name, value]) => `${name} ${value.of === undefined ? value : `${value.got}/${value.of}`}`).join(", ")}`);
}
