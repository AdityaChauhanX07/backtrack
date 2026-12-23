import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { claim, openWindow, openWorld, searchDesks, tellStory } from "../support/browser.mjs";

let world;
before(async () => {
  world = await openWorld();
});
after(() => world.stop());

test("a backpack finds its way home", async (t) => {
  const visit = await world.visit();
  const { context, page, faults } = visit;
  const desk = (id) => page.locator(`[data-desk="${id}"]`);

  await t.test("the registry names a desk for every stop", async () => {
    await tellStory(page);
    assert.deepEqual(await page.locator(".stop .place").allTextContents(), ["Bus 42", "Hartwell Library", "Juniper Café", "Bus 42"]);
    assert.match(await desk("library").textContent(), /may be with Hartwell Campus Security/);
  });

  await t.test("the search follows the move and checks the library's signature", async () => {
    await searchDesks(page);
    assert.match(await desk("transit").textContent(), /No match/);
    assert.match(await desk("library").textContent(), /Moved to Campus Security/);
    await desk("library").getByText("Signature checked").waitFor();
  });

  await t.test("the claim is made in the desk's own window", async () => {
    assert.match(await claim(visit), /^HS-/);
  });

  await t.test("staff compare the answers and approve", async () => {
    const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Open the staff desk" }).click()]);
    await staff.locator("#review").getByText("2 of 3 details match").waitFor();
    await staff.getByRole("button", { name: "Approve" }).click();
    await staff.getByText("Approved. The owner can book a pickup now.").waitFor();
    await staff.close();
  });

  let code;
  await t.test("the owner books a pickup and gets a code", async () => {
    await page.locator(".ticket").getByRole("button", { name: "Check for news" }).click();
    await desk("security").getByRole("button", { name: "Allow" }).click();
    const popup = await openWindow(visit, page.locator(".ticket").getByRole("button", { name: "Book a pickup" }));
    await popup.getByRole("button", { name: "Continue" }).click();
    assert.match(await popup.locator(".confirm").textContent(), /^Book Sat .*11:00\. This cannot be undone\.$/);
    await popup.getByRole("button", { name: "Confirm pickup" }).click();
    code = await page.locator(".code .ref").textContent();
    assert.match(code, /^\d{6}$/);
  });

  await t.test("staff hand it over once", async () => {
    const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Hand it over as staff" }).click()]);
    await staff.getByLabel("Pickup code").fill(code);
    await staff.getByRole("button", { name: "Hand it over" }).click();
    await staff.getByText("Check the person's ID first.").waitFor();
    await staff.getByLabel("I checked their photo ID").check();
    await staff.getByRole("button", { name: "Hand it over" }).click();
    await staff.getByText("This item can't be released again.").waitFor();
  });

  assert.deepEqual(faults, []);
});

test("a day with four desks takes two searches", async () => {
  const day = {
    category: "umbrella",
    kind: "umbrella",
    day: "yesterday",
    stops: ["Bus 42", "Hartwell Library", "Juniper Café", "Lecture hall"].map((place) => ({ place })),
  };
  const model = (messages) => (/^I lost my umbrella/.test(messages.at(-1).content) ? { calls: [{ name: "website_save_case", args: day }] } : null);
  const { page } = await world.visit({ model });
  const heard = (id) => page.locator(`[data-desk="${id}"]`).getByText(/No match|Possible match/).waitFor();
  await tellStory(page, "I lost my umbrella yesterday.");
  await page.locator("#next").getByRole("button", { name: "Search these desks" }).click();
  await page.getByRole("button", { name: "Allow all 3 desks" }).click();
  for (const id of ["transit", "library", "cafe"]) await heard(id);
  await page.locator("#next").getByRole("button", { name: "Search the rest" }).click();
  await page.locator('[data-desk="security"]').getByRole("button", { name: "Allow" }).click();
  for (const id of ["transit", "library", "cafe", "security"]) await heard(id);
  await page.locator("#next").getByRole("button", { name: "Search again" }).waitFor();
});
