import { chromium } from "playwright";
import { startSites } from "../../scripts/dev.mjs";
import { story } from "../../demo/story.js";

// Every site plus a browser. The sites start empty of visitors' claims each time.
export async function openWorld() {
  const sites = await startSites({ pause: 0 });
  const browser = await chromium.launch();
  return {
    ...sites,
    browser,
    async visit(settings) {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, ...settings });
      context.setDefaultTimeout(8000);
      const faults = [];
      context.on("weberror", (error) => faults.push(error.error().message));
      const page = await context.newPage();
      await page.goto(`${sites.origins.backtrack}/`);
      await page.locator("#tell-button:enabled").waitFor();
      return { context, page, faults };
    },
    async stop() {
      await browser.close();
      await sites.close();
    },
  };
}

export async function tellStory(page, text = story()) {
  await page.getByLabel("What did you lose").fill(text);
  await page.getByRole("button", { name: "Retrace my day" }).click();
  await page.locator('.ns-consent button[data-d="allow"]').click();
  await page.locator("#next").getByRole("button", { name: "Search these desks" }).waitFor();
}

export async function searchDesks(page) {
  await page.locator("#next").getByRole("button", { name: /Search/ }).click();
  await page.getByRole("button", { name: "Allow all 3 desks" }).click();
  await page.locator('[data-desk="security"]').getByRole("button", { name: "Allow" }).click();
  await page.getByText("Possible match", { exact: true }).waitFor();
}

export const ASHA = {
  "Is anything attached": "a yellow cat key ring",
  "Describe one thing": "grey lenovo laptop",
  "Your name": "Asha Rao",
  Email: "asha@example.com",
};

// Clicks something that ends in the desk opening its own window.
export async function openWindow({ context, page }, button, desk = "security") {
  await button.click();
  const row = page.locator(`[data-desk="${desk}"]`);
  await row.getByRole("button", { name: "Allow" }).click();
  const [popup] = await Promise.all([
    context.waitForEvent("page"),
    row.getByRole("button", { name: "Open their window" }).click(),
  ]);
  await popup.locator("form.desk-form").waitFor();
  return popup;
}

export async function claim(visit, answers = ASHA) {
  const popup = await openWindow(visit, visit.page.getByRole("button", { name: "Claim it" }));
  for (const [label, value] of Object.entries(answers)) await popup.getByLabel(label).fill(value);
  await popup.getByRole("button", { name: "Send my claim" }).click();
  await visit.page.locator(".ticket").waitFor();
  return visit.page.locator(".ticket .ref").first().textContent();
}
