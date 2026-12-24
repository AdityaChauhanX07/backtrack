import assert from "node:assert/strict";
import { after, before, describe, test } from "node:test";
import { devices } from "playwright";
import { reply } from "../../demo-llm/script.js";
import { demoDay } from "../../demo/story.js";
import { claim, deskRows, openWindow, openWorld, searchDesks, tellStory } from "../support/browser.mjs";

let world;
before(async () => {
  world = await openWorld();
});
after(() => world.stop());

test("a backpack finds its way home", async (t) => {
  const visit = await world.visit();
  const { context, page, faults } = visit;

  await t.test("the registry names a desk for every stop", async () => {
    await page.getByRole("button", { name: "Backpack" }).click();
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.getByRole("heading", { name: "Is this your day?" }).waitFor();
    assert.deepEqual(await page.locator(".stop .place").allTextContents(), ["Bus 42", "Hartwell Library", "Juniper Café", "Bus 42"]);
    await page.getByRole("button", { name: "Ask the registry" }).click();
    for (const name of ["Riverton Transit", "Hartwell Library", "Juniper Café"]) await page.getByRole("checkbox", { name, checked: true }).waitFor();
  });

  await t.test("the search follows the move and checks the library's signature", async () => {
    await page.getByRole("button", { name: "Ask three desks" }).click();
    await page.getByText("Hartwell Library keeps things 3 days, then passes them on.").waitFor();
    await page.getByRole("button", { name: "Ask Campus Security" }).click();
    const desk = await deskRows(page);
    assert.match(await desk("transit").textContent(), /Not here/);
    assert.match(await desk("library").textContent(), /Passed on to Campus Security/);
    await desk("library").getByText("Signature checked").waitFor();
    await page.getByRole("button", { name: "Back to the match" }).click();
  });

  await t.test("the claim is made in the desk's own window", async () => {
    assert.match(await claim(visit), /^HS-/);
  });

  await t.test("staff compare the answers and approve", async () => {
    const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Be the desk staff" }).click()]);
    await staff.getByRole("heading", { name: "Is this Asha's navy backpack?" }).waitFor();
    await staff.getByRole("button", { name: "Yes, approve 2 of 3 match" }).click();
    await staff.getByText("Approved. The owner can book a pickup now.").waitFor();
    await staff.close();
  });

  let code;
  await t.test("the owner books a pickup and gets a code", async () => {
    await page.getByRole("button", { name: "Check for news" }).click();
    const popup = await openWindow(visit, page.getByRole("button", { name: "Choose a time" }));
    await popup.getByText("11:00").first().click();
    await popup.getByRole("button", { name: "Continue" }).click();
    assert.match(await popup.locator(".confirm").textContent(), /^Book \w{3} .*11:00\. This cannot be undone\.$/);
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

describe("other days", { concurrency: 3 }, () => {
  test("a lost report waits at the desk until something fits it", async () => {
    const visit = await world.visit();
    const { context, page, faults, modelCalls } = visit;
    await tellStory(page);
    await searchDesks(page);

    const desk = await deskRows(page);
    const popup = await openWindow(visit, desk("cafe").getByRole("button", { name: "Leave a report" }));
    await popup.getByLabel("Your name").fill("Asha Rao");
    await popup.getByLabel("Email").fill("asha@example.com");
    await popup.getByRole("button", { name: "Leave this report" }).click();
    await desk("cafe").getByText("Your report is with them.").waitFor();
    assert.ok(modelCalls.length && modelCalls.every((call) => !call.includes("asha@example.com")));

    const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Desk staff" }).click()]);
    const report = staff.locator("#reports li", { hasText: "asha@example.com" });
    await report.getByText("Nothing like it yet").waitFor();
    await staff.getByRole("button", { name: "Log a found item" }).click();
    await staff.getByLabel("What is it?").selectOption("backpack");
    await staff.getByLabel("Main colour").selectOption("navy");
    await staff.getByLabel("Found at").fill(`${demoDay(1)}T10:00`);
    await staff.getByLabel("Attached to it").fill("yellow cat keychain");
    await staff.getByLabel("Inside it").fill("green notebook");
    await staff.getByRole("button", { name: "Save item" }).click();
    await report.getByText(/Could be: Navy backpack/).waitFor();
    assert.deepEqual(faults, []);
  });

  test("the window a desk opens fits a phone", async () => {
    const visit = await world.visit(devices["Pixel 7"]);
    const { page } = visit;
    await tellStory(page);
    await searchDesks(page);
    const popup = await openWindow(visit, page.getByRole("button", { name: "Claim it" }));
    // Playwright takes the size asked for in window.open, where a phone gives the whole screen.
    await popup.setViewportSize(page.viewportSize());
    const { width } = page.viewportSize();
    assert.deepEqual(await popup.evaluate(() => [innerWidth, document.documentElement.scrollWidth]), [width, width]);
  });

  test("the shelf of samples stays inside its card", async () => {
    for (const viewport of [{ width: 1280, height: 633 }, { width: 1360, height: 900 }, { width: 390, height: 664 }]) {
      const { page } = await world.visit({ viewport });
      const spare = await page.locator("#tag").evaluate((tag) => tag.clientWidth - tag.scrollWidth);
      assert.equal(spare, 0, `${viewport.width} by ${viewport.height}`);
    }
  });

  test("the search and the claim need no mouse", async () => {
    const { context, page, faults } = await world.visit();
    const heading = (name) => page.getByRole("heading", { name });
    const tabTo = async (name) => {
      for (let presses = 0; presses < 16; presses++) {
        await page.keyboard.press("Tab");
        if (await page.evaluate((text) => document.activeElement.textContent.startsWith(text), name)) return;
      }
      assert.fail(`Tab never reached "${name}"`);
    };
    // The next step takes the focus to its heading, so a second Enter can't agree to it.
    const press = async (name, next) => {
      await tabTo(name);
      await page.keyboard.press("Enter");
      await heading(next).waitFor();
      await page.waitForFunction((text) => document.activeElement.textContent === text, next);
    };

    await tabTo("Umbrella");
    await tabTo("Headphones");
    await page.keyboard.press("Enter");
    assert.match(await page.getByLabel("Tell us about that day").inputValue(), /green headphones/);
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Enter");
    await press("Retrace my day", "Is this your day?");
    await page.keyboard.press("Enter");
    await heading("Is this your day?").waitFor();
    await press("Ask the registry", "Where did you last have it?");
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("#view [data-desk]").count(), 0, "a second Enter agreed to something");
    await press("Ask", "Campus Security may have it now");
    await press("Ask Campus Security", "Campus Security may have it");
    await press("Claim it", "Campus Security has a few questions");
    assert.match(await page.locator("#announce").textContent(), /Hartwell Campus Security is ready to open its window/);
    await tabTo("Open their window");
    const [popup] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
    await popup.locator("form.desk-form").waitFor();
    assert.deepEqual(faults, []);
  });

  test("only the desks from where the owner last had it are asked", async () => {
    const { page, traffic } = await world.visit();
    await tellStory(page);
    const slider = page.getByRole("slider", { name: "Where you last had it" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    assert.equal(await slider.getAttribute("aria-valuetext"), "Juniper Café, 13:00");
    assert.equal(await page.getByRole("checkbox", { name: "Hartwell Library" }).isChecked(), false);
    await page.getByRole("checkbox", { name: "Riverton Transit" }).uncheck();
    await page.getByText("lost Mon", { exact: false }).getByText("from 13:00").waitFor();
    await page.getByRole("button", { name: "Ask one desk" }).click();
    await page.getByRole("heading", { name: "Nobody has it yet" }).waitFor();
    const called = (site) => traffic.some(({ origin }) => origin === world.origins[site]);
    assert.deepEqual(["transit", "library", "cafe", "security"].filter(called), ["cafe"]);
  });

  test("the day plays on the map, and Skip ends it", async () => {
    const { page, faults } = await world.visit({ reducedMotion: "no-preference" });
    await page.getByRole("button", { name: "Suitcase" }).click();
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.locator("#where", { hasText: "Bus 7" }).waitFor();
    assert.match(await page.locator("#time").textContent(), /^10:/);
    await page.getByRole("button", { name: "Skip" }).click();
    await page.getByRole("heading", { name: "Is this your day?" }).waitFor();
    assert.deepEqual(faults, []);
  });

  for (const [thing, desk] of [["Umbrella", "Riverton Transit"], ["Headphones", "Hartwell Library"], ["Suitcase", "Riverton Airport"]]) {
    test(`the sample ${thing.toLowerCase()} is at ${desk}`, async () => {
      const { page } = await world.visit();
      await page.getByRole("button", { name: thing }).click();
      await page.getByRole("button", { name: "Retrace my day" }).click();
      await page.getByRole("button", { name: "Ask the registry" }).click();
      await page.getByRole("button", { name: "Ask three desks" }).click();
      const found = page.getByRole("heading", { name: `${desk} may have it` });
      await found.or(page.getByRole("button", { name: "Ask Campus Security" })).first().waitFor();
      if (!(await found.count())) await page.getByRole("button", { name: "Ask Campus Security" }).click();
      await found.waitFor();
    });
  }

  test("a suitcase left at the airport is claimed there", async () => {
    const visit = await world.visit();
    const { context, page, faults } = visit;
    await page.getByRole("button", { name: "Suitcase" }).click();
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.getByRole("button", { name: "Ask the registry" }).click();
    await page.getByText("No listed desk covers Museum.").waitFor();
    await page.getByRole("button", { name: "Ask three desks" }).click();
    const reference = await claim(visit, {
      "Is anything attached": "leather name tag",
      "Describe one thing": "striped scarf",
      "Your name": "Lena Fischer",
      Email: "lena@example.com",
    });
    assert.match(reference, /^RA-/);
    const [staff] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "Be the desk staff" }).click()]);
    await staff.getByRole("heading", { name: "Is this Lena's orange suitcase?" }).waitFor();
    await staff.getByRole("button", { name: "Yes, approve 2 of 3 match" }).click();
    await page.getByRole("button", { name: "Check for news" }).click();
    await page.getByRole("heading", { name: "It's yours. When will you come?" }).waitFor();
    assert.deepEqual(faults, []);
  });

  test("the registry says who hasn't joined yet", async () => {
    const { context } = await world.visit();
    const page = await context.newPage();
    await page.goto(`${world.origins.registry}/`);
    await page.getByLabel("Where did you lose it?").fill("the stadium");
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: "Arena no desk yet", expanded: true }).waitFor();
    await page.getByRole("link", { name: "Anyone who does can add it" }).waitFor();
    assert.equal(await page.locator(".flag").textContent(), "Arenano desk yet");
    await context.close();
  });

  test("a day with four desks takes two searches", async () => {
    const day = {
      category: "umbrella",
      kind: "umbrella",
      colour: "pink",
      day: "yesterday",
      stops: ["Bus 42", "Hartwell Library", "Juniper Café", "Lecture hall"].map((place) => ({ place })),
    };
    const model = (messages) => (/^I lost my umbrella/.test(messages.at(-1).content) ? { calls: [{ name: "website_save_case", args: day }] } : null);
    const { page } = await world.visit({ model });
    const heard = (id) => page.locator(`#view [data-desk="${id}"]`).getByText("Not here").waitFor();
    await tellStory(page, "I lost my umbrella yesterday.");
    await page.getByRole("button", { name: "Ask three desks, then 1 more" }).click();
    await page.getByRole("heading", { name: "Nobody has it yet" }).waitFor();
    for (const id of ["transit", "library", "cafe"]) await heard(id);
    await page.getByRole("button", { name: "Ask the rest" }).click();
    for (const id of ["transit", "library", "cafe", "security"]) await heard(id);
    await page.getByRole("button", { name: "Leave a report" }).first().waitFor();
  });

  test("a model that saves the same story twice doesn't start the search over", async () => {
    let story, answer;
    const model = (messages, tools) => {
      if (!tools?.some((tool) => tool.function.name === "website_save_case")) return null;
      const last = messages.at(-1);
      const turn = reply(messages, tools);
      story ??= turn.calls?.find(({ name }) => name === "website_save_case");
      if (/^Search/.test(last.content) && !answer) return { calls: [story] };
      if (last.role !== "tool" || !/^Search/.test(messages.at(-3).content)) return turn;
      answer = last.content;
      return reply(messages.slice(0, -2), tools);
    };
    const { page } = await world.visit({ model });
    await tellStory(page);
    await page.getByRole("button", { name: "Ask three desks" }).click();
    await page.getByRole("heading", { name: "Campus Security may have it now" }).waitFor();
    assert.match(answer, /already known/);
  });

  test("the page follows a moved item when the model forgets to", async () => {
    let forgot = false;
    const model = (messages, tools) => {
      const searching = tools?.some((tool) => tool.function.name === "hartwell_security_desk");
      if (forgot || !searching || !messages.some(({ role, content }) => role === "tool" && /moved to/i.test(content))) return null;
      forgot = true;
      return { text: "Hartwell Library moved it to Hartwell Campus Security." };
    };
    const { page } = await world.visit({ model });
    await tellStory(page);
    await page.getByRole("checkbox", { name: "Juniper Café" }).uncheck();
    await page.getByRole("button", { name: "Ask two desks" }).click();
    await page.getByRole("heading", { name: "Campus Security may have it now" }).waitFor();
    await page.locator("#view [data-desk=library]").getByText("Signature checked").waitFor();
    assert.ok(forgot);

    const saved = await page.evaluate(() => sessionStorage.getItem("backtrack-case"));
    await page.getByRole("button", { name: "Ask Campus Security" }).click();
    await page.getByRole("heading", { name: "Campus Security may have it", exact: true }).waitFor();
    const desk = await deskRows(page);
    assert.match(await desk("library").textContent(), /Passed on to Campus Security/);
    assert.equal(await desk("cafe").textContent(), "Juniper CaféNot asked");

    // The same, with a lookalike at the café.
    const lookalike = { item_ref: "itm-LOOKALIKE1", summary: "Navy backpack, small, found Mon 14 Dec, evening", status: "held", moved_to: null };
    const { desks, ...rest } = JSON.parse(saved);
    const kept = JSON.stringify({ ...rest, desks: { ...desks, cafe: { status: "match", candidates: [lookalike] } } });
    await page.evaluate((state) => sessionStorage.setItem("backtrack-case", state), kept);
    await page.reload();
    await page.getByText("Campus Security may have one too.").waitFor();
    assert.equal(await page.getByRole("button", { name: "Watch it move" }).count(), 0);
    await page.getByRole("button", { name: "Ask them" }).click();
    await page.getByText("Hartwell Campus Security would be told").waitFor();
    await page.getByRole("button", { name: "Ask Campus Security" }).click();
    await page.getByRole("heading", { name: "Two things like yours" }).waitFor();
  });

  test("a press before the agents have loaded isn't lost", async () => {
    const { page } = await world.visit();
    await page.getByRole("button", { name: "Backpack" }).click();
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.getByRole("button", { name: "Ask the registry" }).waitFor();
    let load;
    const held = new Promise((resolve) => (load = resolve));
    await page.route("**/runtime/**", async (route) => {
      await held;
      await route.continue();
    });
    await page.reload({ waitUntil: "commit" });
    await page.getByRole("button", { name: "Ask the registry" }).click();
    load();
    await page.getByRole("button", { name: "Ask three desks" }).waitFor();
  });

  test("a busy AI provider costs one more press, not the search", async () => {
    let fail = null;
    // Fails the front agent's last call, once everything it asked for is already back.
    const model = (messages) => {
      if (!fail || messages.at(-1).role !== "tool" || !fail.test(messages.at(-1).content)) return null;
      fail = null;
      return { status: 503 };
    };
    const { page } = await world.visit({ model });
    const excuse = page.locator("#reply").getByText("busy or unavailable");

    fail = /covers Bus 42/;
    await page.getByRole("button", { name: "Umbrella" }).click();
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.getByRole("button", { name: "Ask the registry" }).click();
    await excuse.waitFor();
    await page.getByRole("button", { name: "Ask the registry" }).click();
    await page.getByRole("heading", { name: "Where did you last have it?" }).waitFor();
    await excuse.waitFor({ state: "hidden" });

    fail = /Riverton Transit .* has a possible match.*Juniper Café/;
    await page.getByRole("button", { name: "Ask three desks" }).click();
    await page.getByRole("heading", { name: "That search didn't finish" }).waitFor();
    await excuse.waitFor();
    await page.getByRole("button", { name: "Ask again" }).click();
    await page.getByRole("heading", { name: "Riverton Transit may have it" }).waitFor();
  });

  test("a pasted Google key gets a model its free tier can carry", async () => {
    const { page, modelCalls } = await world.visit({ key: "AQ.visitor" });
    await tellStory(page);
    assert.deepEqual([...new Set(modelCalls.map((body) => JSON.parse(body).model))], ["gemini-3.5-flash-lite"]);
  });

  test("a story in another language is saved in English", async () => {
    const told = "Perdí mi mochila azul marino ayer en la biblioteca.";
    const spanish = { category: "bag", kind: "mochila", colour: "azul marino", day: "ayer", stops: [{ place: "biblioteca" }] };
    const english = { category: "bag", kind: "backpack", colour: "navy", day: "yesterday", stops: [{ place: "Hartwell Library" }] };
    const model = (messages) => {
      const { role, content } = messages.at(-1);
      const args = content === told ? spanish : role === "tool" && content.includes("in English") ? english : null;
      return args && { calls: [{ name: "website_save_case", args }] };
    };
    const { page } = await world.visit({ model });
    await page.getByLabel("Tell us about that day").fill(told);
    await page.getByRole("button", { name: "Retrace my day" }).click();
    await page.getByText(/^Navy backpack, lost/).waitFor();
  });
});
