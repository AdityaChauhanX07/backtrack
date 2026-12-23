// Has a real model read the stories on the real page, and keeps what it saved.
//
//   MODEL_KEY=... npm run bench:read -- [--cap 40] [--model <id>]
//
// The key can be for any provider the settings panel knows. A story costs one request, or two
// when the page turns the first try down. The turn stops once the case is saved, so a free
// key's 50 requests a day go a long way. Stories already in bench/readings are skipped, so run
// it again tomorrow for the rest.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright";
import { MODEL } from "../scripts/build.mjs";
import { startSites } from "../scripts/dev.mjs";
import { ROOT } from "../scripts/targets.mjs";
import { addKey } from "../tests/support/browser.mjs";
import { NOW, SCENARIOS } from "./scenarios.js";

const TRIES = 2;
const AT_ONCE = 3;
// Free keys take 15 to 20 requests a minute.
const GAP = 5000;
const PATIENCE = 60_000;

const { values } = parseArgs({ options: { model: { type: "string", default: MODEL }, cap: { type: "string", default: "40" } } });
const { model } = values;
const cap = Number(values.cap);
const key = process.env.MODEL_KEY;
if (!key) {
  console.error("Set MODEL_KEY to a key from OpenRouter, Google AI Studio or another provider in the settings panel.");
  process.exit(2);
}

const folder = fileURLToPath(new URL("bench/readings/", ROOT));
const file = `${folder}${model.replace(/[^a-z0-9.]+/gi, "-")}.json`;
const kept = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { model, readings: {} };

let used = 0;
let blocked = null;

// The arguments of the save the page accepted, from the conversation so far.
function acceptedSave(messages) {
  for (const { role, tool_call_id: id, content } of messages) {
    if (role !== "tool" || !/"ok":\s*true/.test(content)) continue;
    const call = messages.flatMap(({ tool_calls: calls }) => calls ?? []).find((made) => made.id === id);
    if (call?.function.name === "website_save_case") return JSON.parse(call.function.arguments);
  }
  return null;
}

async function read(browser, address, story) {
  const context = await browser.newContext();
  context.setDefaultTimeout(8000);
  try {
    await context.clock.setFixedTime(NOW);
    const page = await context.newPage();
    const answers = Promise.withResolvers();
    let tries = 0;
    await context.route("**/chat/completions", (route) => {
      const saved = acceptedSave(route.request().postDataJSON().messages);
      if (saved) answers.resolve({ saved });
      if (saved || blocked || used >= cap || tries >= TRIES) return route.abort();
      used += 1;
      tries += 1;
      return route.continue();
    });
    context.on("response", async (response) => {
      if (!response.url().endsWith("/chat/completions") || response.ok()) return;
      const reason = await response.text().catch(() => "");
      if (/per-?day/i.test(reason)) blocked = "The key's requests for today are used up.";
      answers.resolve({ error: `HTTP ${response.status()}` });
    });
    await page.goto(`${address}/`);
    await page.locator("#ns-send:enabled").waitFor({ state: "attached" });
    await addKey(page, key, model);

    const started = performance.now();
    await page.getByLabel("Tell us about that day").fill(story);
    await page.getByRole("button", { name: "Retrace my day" }).click();
    const ended = page
      .waitForFunction(() => window.__nsweb.trace.events.some(({ kind, phase }) => kind === "run" && phase === "end"), null, { timeout: PATIENCE })
      .then(async () => ({ said: (await page.locator("#ns-msgs > .ns-msg").last().innerText()).slice(0, 300) }))
      .catch(() => ({ error: "No answer in time" }));
    const answer = await Promise.race([answers.promise, ended]);
    return { ...answer, tries, seconds: Number(((performance.now() - started) / 1000).toFixed(1)) };
  } finally {
    await context.close();
  }
}

// Every seventh story, so a part-finished file still has some from each set.
const order = SCENARIOS.map((_, index) => SCENARIOS[(index * 7) % SCENARIOS.length]);
const queue = order.filter(({ id }) => !kept.readings[id]);

const sites = await startSites({ pause: 0 });
const browser = await chromium.launch();
mkdirSync(folder, { recursive: true });

async function work(turn) {
  await wait(turn * GAP);
  while (queue.length && !blocked && used < cap) {
    const { id, story } = queue.shift();
    const next = wait(AT_ONCE * GAP);
    const { error, ...reading } = await read(browser, sites.origins.backtrack, story);
    if (error) {
      console.log(`${id}: ${error}, left for next time`);
    } else {
      kept.readings[id] = reading;
      writeFileSync(file, `${JSON.stringify(kept, null, 2)}\n`);
      console.log(`${id}: ${reading.saved ? JSON.stringify(reading.saved) : `no case saved. It said: ${reading.said}`}`);
    }
    await next;
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, (_, turn) => work(turn)));

await browser.close();
await sites.close();
if (blocked) console.log(blocked);
console.log(`${used} requests used. ${Object.keys(kept.readings).length} of ${SCENARIOS.length} stories read by ${model}.`);
