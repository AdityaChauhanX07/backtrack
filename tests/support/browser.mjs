import { chromium } from "playwright";
import { startSites } from "../../scripts/dev.mjs";
import { reply } from "../../demo-llm/script.js";
import { eventStream } from "../../demo-llm/stream.js";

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
    // place, returns nothing to leave a turn to the script, or an error status to fail it.
    async visit({ at = sites.origins.backtrack, key, model, prepare, ...settings } = {}) {
      const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, reducedMotion: "reduce", ...settings });
      context.setDefaultTimeout(8000);
      const faults = [];
      const traffic = watch(context);
      const modelCalls = [];
      const answerAsModel = async (route) => {
        const { messages, tools } = route.request().postDataJSON();
        modelCalls.push(route.request().postData());
        const turn = model?.(messages, tools) ?? reply(messages, tools);
        if (turn.status) return route.fulfill({ status: turn.status, json: { error: { message: "High demand." } }, headers: CORS });
        await route.fulfill({ contentType: "text/event-stream", headers: CORS, body: eventStream(turn) });
      };
      await context.route(`${sites.origins["demo-llm"]}/v1/chat/completions`, answerAsModel);
      await context.route("https://generativelanguage.googleapis.com/**", (route) => {
        const { pathname } = new URL(route.request().url());
        if (pathname.endsWith("/chat/completions")) return answerAsModel(route);
        if (pathname.endsWith("/models")) return route.fulfill({ json: { data: [] }, headers: CORS });
        return route.fulfill({ status: 404, body: "", headers: CORS });
      });
      await prepare?.(context);
      context.on("weberror", (error) => faults.push(error.error().message));
      const page = await context.newPage();
      await page.goto(`${at}/`);
      await page.locator("#ns-send:enabled").waitFor({ state: "attached" });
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
  const drawer = page.getByRole("button", { name: "Assistant", exact: true });
  if (await drawer.count()) await drawer.click();
  await page.locator("#ns-key, #ns-model").evaluateAll((inputs) => {
    for (const input of inputs) {
      for (let panel = input.closest("details"); panel; panel = panel.parentElement?.closest("details")) panel.open = true;
    }
  });
  await page.locator("#ns-key").fill(key);
  if (model) await page.locator("#ns-model").fill(model);
  await page.locator("#ns-apply").click();
  await page.waitForFunction(() => window.__nsweb?.engine.mockLLM === false);
  await page.locator("#ns-send:enabled").waitFor({ state: "attached" });
}

// One of the sample things on the tag, or the owner's own words.
export async function tellStory(page, text) {
  if (text) await page.getByLabel("Tell us about that day").fill(text);
  else await page.getByRole("button", { name: "Backpack" }).click();
  await page.getByRole("button", { name: "Retrace my day" }).click();
  await page.getByRole("button", { name: "Ask the registry" }).click();
  await page.locator("#view").getByRole("button", { name: /^Ask \w+ desks?/ }).waitFor();
}

export async function searchDesks(page) {
  await page.getByRole("button", { name: "Ask three desks" }).click();
  await page.getByRole("button", { name: "Ask Campus Security" }).click();
  await page.getByRole("heading", { name: "Campus Security may have it" }).waitFor();
}

// What each desk said, from the page a match opens.
export async function deskRows(page) {
  await page.getByRole("button", { name: "What the desks said" }).click();
  await page.getByRole("heading", { name: "What the desks said" }).waitFor();
  return (id) => page.locator(`#view [data-desk="${id}"]`);
}

// Talks to the assistant in its own drawer, where each site asks for its own OK.
export async function say(page, text) {
  await page.getByRole("button", { name: "Assistant", exact: true }).click();
  await page.locator("#ns-input").fill(text);
  await page.locator("#ns-send").click();
}

export const ASHA = {
  "Is anything attached": "a yellow cat key ring",
  "Describe one thing": "grey kestrel laptop",
  "Your name": "Asha Rao",
  Email: "asha@example.com",
};

// Clicks something that ends in the desk opening its own window.
export async function openWindow({ context, page }, button) {
  await button.click();
  const [popup] = await Promise.all([context.waitForEvent("page"), page.getByRole("button", { name: "Open their window" }).click()]);
  await popup.locator("form.desk-form").waitFor();
  return popup;
}

export async function claim(visit, answers = ASHA) {
  const { page } = visit;
  const popup = await openWindow(visit, page.getByRole("button", { name: "Claim it" }));
  for (const [label, value] of Object.entries(answers)) await popup.getByLabel(label).fill(value);
  await popup.getByRole("button", { name: "Send my claim" }).click();
  await page.getByRole("heading", { name: "A person is checking your answers" }).waitFor();
  return page.locator("#view .ref").textContent();
}
