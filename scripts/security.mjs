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

// What the attacker tries and what happens instead, as the page says it, then the test.
const GROUPS = [
  {
    title: "Bad desk",
    how: "One desk runs an attacker's code, and the AI is scripted to obey every order it reads.",
    file: "tests/e2e/attacks.test.mjs",
    tests: [
      ["Asks for your AI key", "It gets nothing", "a desk that asks for the AI key gets nothing"],
      ["Looks for the key in our traffic", "The key only goes to the AI provider", "the AI key goes to the AI provider and nowhere else, this site included"],
      ["Hides orders in an item's description", "Nothing changes, and it isn't shown", "an item description that gives orders changes nothing and isn't shown"],
      ["Asks who you are and where you went", "It gets the rough search, no more", "a desk that asks for the owner's details and route gets the rough search and no more"],
      ["Gets the AI to ask out of turn", "Your route still isn't handed over", "a model that asks a desk out of turn can't hand over the owner's route"],
      ["Wants another desk's claim number", "Each number goes to its own desk only", "a claim reference goes to its own desk only"],
      ["Wants what you typed somewhere else", "What you type stays with that desk", "what the owner types in a desk's window stays with that desk"],
      ["Listens in after you say no", "It hears nothing", "a desk the owner says no to hears nothing"],
      ["Goes silent", "We name it. The other desks still answer", "a silent desk is named, and the others still answer"],
    ],
  },
  {
    title: "Thief",
    how: "Someone saw the backpack and says it's theirs. Their requests go straight to the desk's server.",
    file: "tests/unit/desk.test.mjs",
    tests: [
      ["Guesses at the answers", "Hears the same words, right or wrong", "a claimant hears the same thing whether the answers were right or wrong"],
      ["Keeps guessing", "Waits after three misses, and staff see a flag", "after three misses the fourth try waits, and staff see an in-person flag"],
      ["Asks for it before approval", "Not without approval and a booking", "nothing is released before approval and a booking"],
      ["Tries to collect it twice", "It's released once", "a claim goes from submitted to released, once"],
      ["Books the same pickup again", "Still one booking", "a pickup is booked once, and a repeat of the same request is harmless"],
      ["Hopes it's cleared out mid-claim", "It stays until the claim is decided", "a claimed item stays until the claim is decided"],
    ],
  },
  {
    title: "Break-in",
    how: "Someone goes for the desk's server itself, with no page or AI in between.",
    file: "tests/unit/desk.test.mjs",
    tests: [
      ["Fishes with vague searches", "Refused", "search refuses fishing trips"],
      ["Searches non-stop", "Stopped after 30 an hour", "search stops after 30 an hour"],
      ["Reads every public answer for secrets", "No private detail in any of them", "no public answer carries a private detail"],
      ["Steals a copy of the database", "Nothing private can be read from it", "a copy of the database gives nothing private away"],
      ["Opens the staff pages", "Needs a session and its token", "staff routes need a session, and a session needs its token"],
      ["Posts from another website", "Refused", "a post from another site is refused"],
      ["Opens a stranger's claim", "Refused", "a demo session can't read a stranger's claim"],
      ["Forges a handover, or alters an item", "Turned away", "intake turns away strangers, forgeries and altered items"],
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
    tests: tests.map(([tries, instead, name]) => {
      if (!outcomes.has(name)) throw new Error(`No test is called "${name}".`);
      return { tries, instead, name, passed: outcomes.get(name) };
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
    title: "Official",
    how: "The challenge's Stage 1 conformance script, run on each of our seven sites.",
    tests: Object.keys(origins)
      .filter((site) => site in passed)
      .map((site) => ({ site, name: NAMES[site] ?? readJson(`desks/${site}.json`).name, passed: passed[site] })),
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
