// Runs every security check and writes what happened for Backtrack's /security page.
//
//   AGENTIC_WEB=../agentic-web npm run security
//
// AGENTIC_WEB is a clone of cognizant-ai-labs/agentic-web. Without it, the organizers'
// conformance check is left out and the page says so.

import { execFile, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { run } from "node:test";
import { fileURLToPath } from "node:url";
import { startSites } from "./dev.mjs";
import { ROOT, SITES, readJson } from "./targets.mjs";

const NAMES = { backtrack: "Backtrack", registry: "Open Lost Property Registry" };
const at = (path) => fileURLToPath(new URL(path, ROOT));

const GROUPS = [
  {
    title: "When a desk turns hostile",
    how: "One desk runs an attacker's code, and the AI model is scripted to obey every order it reads.",
    file: "tests/e2e/attacks.test.mjs",
    tests: [
      "a desk that asks for the AI key gets nothing",
      "the AI key goes to the AI provider and nowhere else, this site included",
      "an item description that gives orders changes nothing and isn't shown",
      "a desk that asks for the owner's details and route gets the rough search and no more",
      "a model that asks a desk out of turn can't hand over the owner's route",
      "a claim reference goes to its own desk only",
      "what the owner types in a desk's window stays with that desk",
      "a desk the owner says no to hears nothing",
      "a silent desk is named, and the others still answer",
    ],
  },
  {
    title: "When someone claims what isn't theirs",
    how: "Requests go straight to the desk's server, with no page or model in between.",
    file: "tests/unit/desk.test.mjs",
    tests: [
      "a claimant hears the same thing whether the answers were right or wrong",
      "after three misses the fourth try waits, and staff see an in-person flag",
      "nothing is released before approval and a booking",
      "a claim goes from submitted to released, once",
      "a pickup is booked once, and a repeat of the same request is harmless",
      "a claimed item stays until the claim is decided",
    ],
  },
  {
    title: "When someone pokes at a desk",
    how: "Requests go straight to the desk's server, with no page or model in between.",
    file: "tests/unit/desk.test.mjs",
    tests: [
      "search refuses fishing trips",
      "search stops after 30 an hour",
      "no public answer carries a private detail",
      "a copy of the database gives nothing private away",
      "staff routes need a session, and a session needs its token",
      "a post from another site is refused",
      "a demo session can't read a stranger's claim",
      "intake turns away strangers, forgeries and altered items",
    ],
  },
];

async function runTests() {
  const outcomes = new Map();
  const files = [...new Set(GROUPS.map(({ file }) => file))];
  const stream = run({ files: files.map(at), concurrency: true });
  stream.on("test:pass", ({ name }) => outcomes.set(name, true));
  stream.on("test:fail", ({ name }) => outcomes.set(name, false));
  for await (const event of stream) if (event.type === "test:fail") console.error(event.data.name, event.data.details.error);
  return GROUPS.map(({ title, how, tests }) => ({
    title,
    how,
    tests: tests.map((name) => {
      if (!outcomes.has(name)) throw new Error(`No test is called "${name}".`);
      return { name, passed: outcomes.get(name) };
    }),
  }));
}

const checkSite = (checker, url) =>
  new Promise((resolve) => {
    execFile(process.execPath, [checker, url, "--local-site"], { timeout: 180_000 }, (error, output) => {
      if (error) console.error(output);
      resolve(!error);
    });
  });

async function conformance(clone) {
  const { origins, close } = await startSites();
  const checker = `${clone}/conformance/check_site.mjs`;
  const queue = SITES.filter((site) => site !== "demo-llm");
  const passed = {};
  const worker = async () => {
    for (let site = queue.shift(); site; site = queue.shift()) passed[site] = await checkSite(checker, `${origins[site]}/`);
  };
  await Promise.all([worker(), worker(), worker()]);
  await close();
  return {
    title: "The organizers' own check",
    how: "The challenge's Stage 1 conformance script, run on each of the six sites.",
    tests: Object.keys(origins)
      .filter((site) => site in passed)
      .map((site) => ({ name: NAMES[site] ?? readJson(`desks/${site}.json`).name, passed: passed[site] })),
  };
}

const groups = await runTests();
if (process.env.AGENTIC_WEB) groups.push(await conformance(process.env.AGENTIC_WEB));
const version = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: at("."), encoding: "utf8" }).trim();
writeFileSync(at("backtrack/site/security/results.json"), `${JSON.stringify({ ran_at: new Date().toISOString(), version, groups }, null, 2)}\n`);

const all = groups.flatMap(({ tests }) => tests);
const failed = all.filter(({ passed }) => !passed);
console.log(`${all.length - failed.length} of ${all.length} passed`);
process.exit(failed.length ? 1 : 0);
