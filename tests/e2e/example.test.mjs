import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { demoDay } from "../../demo/story.js";
import { startExample } from "../../scripts/example.mjs";
import { openWorld } from "../support/browser.mjs";

let world;
let example;
before(async () => {
  world = await openWorld();
  example = await startExample(world.origins.transit);
});
after(async () => {
  await example?.close();
  await world.stop();
});

test("a site outside the project searches a desk", async () => {
  const helper = (messages, tools) => {
    if (!tools?.some(({ function: { name } }) => name === "website_describe_loss")) return null;
    const { role, content } = messages.at(-1);
    if (role === "user") return { calls: [{ name: "website_describe_loss", args: { thing: "blue umbrella", day: demoDay(0) } }] };
    const { result, text } = JSON.parse(content);
    return result?.request ? { calls: [{ name: "riverton_transit_desk", args: { request: result.request } }] } : { text };
  };
  const { page, faults, traffic } = await world.visit({ at: example.origin, key: "sk-or-v1-visitor", model: helper });

  await page.locator("#ns-input").fill("I left a blue umbrella on the bus on Monday.");
  await page.locator("#ns-send").click();
  const card = page.locator(".ns-consent");
  await card.getByText("Riverton Transit Lost Property").waitFor();
  const asked = () => traffic.filter(({ origin }) => origin === world.origins.transit);
  assert.deepEqual(asked(), []);
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  await page.locator(".ns-msg.bot").getByText(/has a possible match: Navy umbrella, found Mon/).waitFor();
  assert.ok(asked().some(({ url }) => url.includes("/api/search?") && url.includes("kind=umbrella")));
  assert.deepEqual(faults, []);
});
