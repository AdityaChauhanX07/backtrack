// Plays the whole trip on the published sites, from the first message to the handover.
//
//   npm run check-live -- [--browser firefox]
//   OPENROUTER_API_KEY=... npm run check-live -- [--model <id>]
//
// Without a key it uses the guided demo's script. With one, a real model does the talking,
// which takes about 40 of a free key's 50 requests a day.

import { parseArgs } from "node:util";
import playwright from "playwright";
import { addKey, claim, openWindow, searchDesks, tellStory } from "../tests/support/browser.mjs";
import { originsFor } from "./targets.mjs";

const { values } = parseArgs({
  options: { browser: { type: "string", default: "chromium" }, model: { type: "string" }, picture: { type: "string" } },
});
const key = process.env.OPENROUTER_API_KEY;

const browser = await playwright[values.browser].launch();
const context = await browser.newContext({ viewport: { width: 1360, height: 900 } });
context.setDefaultTimeout(key ? 90_000 : 30_000);
const page = await context.newPage();
const security = page.locator('[data-desk="security"]');
const ticket = page.locator(".ticket");
const visit = { context, page };

const faults = [];
let requests = 0;
context.on("weberror", (error) => faults.push(error.error().message));
context.on("response", (response) => {
  if (response.status() >= 400) faults.push(`${response.status()} from ${new URL(response.url()).host}${new URL(response.url()).pathname}`);
  if (response.url().endsWith("/chat/completions")) requests += 1;
});

const started = performance.now();
async function step(name, run) {
  const answer = await run();
  console.log(`${((performance.now() - started) / 1000).toFixed(0).padStart(4)}s  ${name}`);
  return answer;
}

const staffDesk = async (link) => {
  const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: link }).click()]);
  return staff;
};

try {
  await step("the page loads", async () => {
    await page.goto(`${originsFor("live").backtrack}/`);
    await page.locator("#tell-button:enabled").waitFor();
    if (key) await addKey(page, key, values.model);
  });
  await step("the registry names the desks", () => tellStory(page));
  await step("the search follows the move", () => searchDesks(page));
  await step("the library's signature checks out", () => page.locator('[data-desk="library"]').getByText("Signature checked").waitFor());
  await step("the claim is in", () => claim(visit));
  await step("staff approve it", async () => {
    const staff = await staffDesk("Open the staff desk");
    await staff.getByRole("button", { name: "Approve" }).click();
    await staff.getByText("Approved. The owner can book a pickup now.").waitFor();
    await staff.close();
  });
  await step("the owner hears about it", async () => {
    await ticket.getByRole("button", { name: "Check for news" }).click();
    await security.getByRole("button", { name: "Allow" }).click();
    await ticket.getByRole("button", { name: "Book a pickup" }).waitFor();
  });
  const code = await step("the pickup is booked", async () => {
    const popup = await openWindow(visit, ticket.getByRole("button", { name: "Book a pickup" }));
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
