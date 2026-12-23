// Plays the whole trip on the published sites, from the first message to the handover. Then it
// loses a second thing and finds it across the city.
//
//   npm run check-live -- [--browser firefox]
//   MODEL_KEY=... npm run check-live -- [--model <id>] [--pause 60]
//   npm run check-live -- --at http://127.0.0.1:8100
//
// Without a key it uses the guided demo's script. With one, a real model does the talking,
// which takes about 70 requests. Free Google keys allow 15 a minute, and the search alone takes
// 14, so give those a pause between steps. OpenRouter's allow 50 a day.

import { setTimeout as wait } from "node:timers/promises";
import { parseArgs } from "node:util";
import playwright from "playwright";
import { THINGS, story } from "../demo/story.js";
import { addKey, claim, deskRows, openWindow, tellStory } from "../tests/support/browser.mjs";
import { originsFor } from "./targets.mjs";

const { values } = parseArgs({
  options: {
    at: { type: "string", default: originsFor("live").backtrack },
    browser: { type: "string", default: "chromium" },
    model: { type: "string" },
    pause: { type: "string", default: "0" },
    picture: { type: "string" },
  },
});
const key = process.env.MODEL_KEY;

const browser = await playwright[values.browser].launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
context.setDefaultTimeout(key ? 90_000 : 30_000);
const page = await context.newPage();
const visit = { context, page };

const faults = [];
let requests = 0;
context.on("weberror", (error) => faults.push(error.error().message));
context.on("response", async (response) => {
  const { host, pathname } = new URL(response.url());
  const model = pathname.endsWith("/chat/completions");
  if (model) requests += 1;
  if (response.status() < 400) return;
  const reason = model ? `: ${(await response.text().catch(() => "")).match(/"message":\s*"([^"]*)/)?.[1]}` : "";
  faults.push(`${response.status()} from ${host}${pathname}${reason}`);
});

const started = performance.now();
async function step(name, run) {
  if (requests) await wait(Number(values.pause) * 1000);
  const answer = await run();
  console.log(`${((performance.now() - started) / 1000).toFixed(0).padStart(4)}s  ${name}`);
  return answer;
}

// A real model may reword a request, and then the page asks about that desk again.
async function search() {
  const match = page.getByRole("heading", { name: /may have it$/ });
  const ask = page.locator("#view").getByRole("button", { name: /^Ask / });
  for (let asked = 0; asked < 8; asked += 1) {
    await match.or(ask).first().waitFor();
    if (await match.count()) return;
    await ask.first().click();
    await wait(500);
  }
  throw new Error("The search keeps asking and finds nothing.");
}

const staffDesk = async (link) => {
  const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: link }).click()]);
  return staff;
};

try {
  await step("the page loads", async () => {
    await page.goto(`${values.at}/`);
    await page.locator("#ns-send:enabled").waitFor({ state: "attached" });
    if (key) await addKey(page, key, values.model);
  });
  await step("the registry names the desks", () => tellStory(page));
  await step("the search follows the move", search);
  await step("the library's signature checks out", async () => {
    const desk = await deskRows(page);
    await desk("library").getByText("Signature checked").waitFor();
    await page.getByRole("button", { name: "Back to the match" }).click();
  });
  await step("the claim is in", () => claim(visit));
  await step("staff approve it", async () => {
    const staff = await staffDesk("Be the desk staff");
    await staff.getByRole("button", { name: /^Yes, approve/ }).click();
    await staff.getByText("Approved. The owner can book a pickup now.").waitFor();
    await staff.close();
  });
  await step("the owner hears about it", async () => {
    await page.getByRole("button", { name: "Check for news" }).click();
    await page.getByRole("button", { name: "Choose a time" }).waitFor();
  });
  const code = await step("the pickup is booked", async () => {
    const popup = await openWindow(visit, page.getByRole("button", { name: "Choose a time" }));
    await popup.getByText("11:00").first().click();
    await popup.getByRole("button", { name: "Continue" }).click();
    await popup.getByRole("button", { name: "Confirm pickup" }).click();
    return page.locator(".code .ref").textContent();
  });
  await step("staff hand it over", async () => {
    const staff = await staffDesk("Hand it over as staff");
    await staff.getByLabel("Pickup code").fill(code);
    await staff.getByLabel("I checked their photo ID").check();
    await staff.getByRole("button", { name: "Hand it over" }).click();
    await staff.getByText("This item can't be released again.").waitFor();
    await staff.close();
  });
  await step("the owner loses a suitcase too", async () => {
    await page.getByRole("button", { name: "Lose something else" }).click();
    await tellStory(page, story(THINGS.find(({ kind }) => kind === "suitcase")));
  });
  await step("the airport has the suitcase", async () => {
    await search();
    await page.getByRole("heading", { name: "Riverton Airport may have it" }).waitFor();
  });
} catch (error) {
  faults.push(error.message.split("\n")[0]);
  console.log(`The assistant's last words: ${(await page.locator("#ns-msgs > .ns-msg").last().innerText()).slice(0, 300)}`);
  if (values.picture) await page.screenshot({ path: values.picture, fullPage: true });
}
await browser.close();
if (key) console.log(`${requests} model requests`);
for (const fault of faults) console.log(`FAULT  ${fault}`);
process.exit(faults.length ? 1 : 0);
