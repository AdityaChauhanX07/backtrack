import { chromium } from "playwright";
import { startSites } from "../../scripts/dev.mjs";
import { reply } from "../../demo-llm/script.js";
import { eventStream } from "../../demo-llm/stream.js";
import { story } from "../../demo/story.js";

// Reaches this machine like localhost does, but the runtime treats it as a published site.
export const PUBLIC_NAME = "http://backtrack.localhost:8100";

// Every site plus a browser. The sites start empty of visitors' claims each time.
export async function openWorld() {
  const sites = await startSites({ pause: 0 });
  const browser = await chromium.launch();
  return {
    ...sites,
    browser,
    // key signs the visitor in with their own AI key. model answers in the scripted model's
    // place, or returns nothing to leave a turn to the script.
    async visit({ at = sites.origins.backtrack, key, model, prepare, ...settings } = {}) {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, ...settings });
      context.setDefaultTimeout(8000);
      const faults = [];
      const traffic = watch(context);
      const modelCalls = [];
      const answerAsModel = async (route) => {
        const { messages, tools } = route.request().postDataJSON();
        modelCalls.push(route.request().postData());
        const turn = model?.(messages, tools) ?? reply(messages, tools);
        await route.fulfill({ contentType: "text/event-stream", headers: CORS, body: eventStream(turn) });
      };
      await context.route(`${sites.origins["demo-llm"]}/v1/chat/completions`, answerAsModel);
      await context.route("https://openrouter.ai/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname.endsWith("/chat/completions")) return answerAsModel(route);
        if (pathname.endsWith("/models")) return route.fulfill({ json: { data: [] }, headers: CORS });
        return route.fulfill({ status: 404, body: "", headers: CORS });
      });
      await prepare?.(context);
      context.on("weberror", (error) => faults.push(error.error().message));
      const page = await context.newPage();
      await page.goto(`${at}/`);
      await page.locator("#tell-button:enabled, body:not(:has(#tell-button)) #ns-send").waitFor();
      if (key) await addKey(page, key);
      return { context, page, faults, traffic, modelCalls };
    },
    async stop() {
      await browser.close();
      await sites.close();
    },
  };
}

const CORS = { "Access-Control-Allow-Origin": "*" };

// Everything the browser sends and gets back, from every frame and window.
function watch(context) {
  const traffic = [];
  context.on("request", (request) => {
    traffic.push({
      origin: new URL(request.url()).origin,
      method: request.method(),
      url: request.url(),
      sent: `${request.url()}\n${JSON.stringify(request.headers())}\n${request.postData() ?? ""}`,
    });
  });
  context.on("requestfinished", async (request) => {
    const entry = traffic.find(({ url, got }) => url === request.url() && got === undefined);
    const response = await request.response();
    const body = await response?.text().catch(() => "");
    if (entry) entry.got = body ?? "";
  });
  return traffic;
}

export async function addKey(page, key, model) {
  await page.locator("#ns-key, #ns-model").evaluateAll((inputs) => {
    for (const input of inputs) {
      for (let panel = input.closest("details"); panel; panel = panel.parentElement?.closest("details")) panel.open = true;
    }
  });
  await page.locator("#ns-key").fill(key);
  if (model) await page.locator("#ns-model").fill(model);
  await page.locator("#ns-apply").click();
  await page.waitForFunction(() => window.__nsweb?.engine.mockLLM === false);
  await page.locator("#ns-send:enabled").waitFor();
}

export async function tellStory(page, text = story()) {
  await page.getByLabel("What did you lose").fill(text);
  await page.getByRole("button", { name: "Retrace my day" }).click();
  await page.locator("#next").getByRole("button", { name: "Ask the registry" }).click();
  await page.locator("#next").getByRole("button", { name: "Search these desks" }).waitFor();
}

export async function searchDesks(page) {
  await page.locator("#next").getByRole("button", { name: /Search/ }).click();
  await page.getByRole("button", { name: "Allow all 3 desks" }).click();
  await page.locator('[data-desk="security"]').getByRole("button", { name: "Allow" }).click();
  await page.getByText("Possible match", { exact: true }).first().waitFor();
}

export const ASHA = {
  "Is anything attached": "a yellow cat key ring",
  "Describe one thing": "grey kestrel laptop",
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
