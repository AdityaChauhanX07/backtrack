import { addEvidence, bookPickup, claimQuestions, claimState, pickupOptions, reportLost, submitClaim } from "./claims.ts";
import { networkUrl, type Context } from "./context.ts";
import { Vault } from "./crypto.ts";
import { deskProfile, takeIn } from "./custody.ts";
import type { Seed } from "./demo.ts";
import { allowHourly } from "./limits.ts";
import { readQuery, searchItems } from "./search.ts";
import { staffApi } from "./staff.ts";
import { Refusal, type DeskConfig, type Env } from "./types.ts";
import { dailyUpkeep } from "./upkeep.ts";

const MAX_BODY = 16_000;
const vaults = new Map<string, Promise<Vault>>();

function vaultFor(secret: string): Promise<Vault> {
  let vault = vaults.get(secret);
  if (!vault) vaults.set(secret, (vault = Vault.open(secret)));
  return vault;
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > MAX_BODY) throw new Refusal(413, "That request is too large.");
  try {
    const body = JSON.parse(text || "{}");
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new Refusal(400, "Send a JSON object.");
}

function deskInfo(config: DeskConfig) {
  return {
    name: config.name,
    address: config.address,
    hours: config.hours,
    covers: config.covers,
    holding_days: config.holding_days,
    after_holding: config.after_holding,
    page: `${config.origin}/`,
    demo: config.demo,
  };
}

async function route(context: Context, path: string, seed: Seed | null): Promise<Response> {
  const { request, db, visitor, config } = context;
  const { method } = request;
  if (method === "GET" && path === "info") return Response.json(deskInfo(config));

  // Browsers always send Origin on a POST. Only another desk's server may leave it out.
  const origin = request.headers.get("Origin");
  if (method !== "GET" && path !== "intake" && origin !== config.origin) {
    throw new Refusal(403, "This desk only takes requests from its own pages.");
  }

  await dailyUpkeep(context, seed);
  const body = method === "POST" ? await readBody(request) : {};
  if (path.startsWith("staff/")) return staffApi(context, method, path.slice("staff/".length), body);

  const [thing, ref, verb] = path.split("/");
  switch (`${method} ${verb ? `${thing}/:ref/${verb}` : ref ? `${thing}/:ref` : thing}`) {
    case "GET search": {
      await allowHourly(db, `search:${visitor}`, 30, "searches");
      const { colour_family: families, ...query } = Object.fromEntries(context.url.searchParams);
      const candidates = await searchItems(db, readQuery({ ...query, colour_family: families?.split(",") }), config);
      return Response.json({ desk: networkUrl(config), candidates });
    }
    case "GET items/:ref/questions":
      return Response.json(await claimQuestions(context, ref));
    case "POST claims":
      return Response.json(await submitClaim(context, body), { status: 201 });
    case "GET claims/:ref":
      return Response.json(await claimState(context, ref));
    case "GET claims/:ref/slots":
      return Response.json(await pickupOptions(context, ref));
    case "POST claims/:ref/evidence":
      return Response.json(await addEvidence(context, ref, body));
    case "POST pickups":
      return Response.json(await bookPickup(context, body), { status: 201 });
    case "POST reports":
      return Response.json(await reportLost(context, body), { status: 201 });
    case "POST intake":
      return Response.json(await takeIn(context, body));
    default:
      throw new Refusal(404, "There is nothing here.");
  }
}

export async function handle(request: Request, env: Env, config: DeskConfig, seed: Seed | null = null): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/.well-known/olpk-desk.json") {
    return Response.json(deskProfile(config, env), { headers: { "Access-Control-Allow-Origin": "*" } });
  }
  let response: Response;
  try {
    const vault = await vaultFor(env.DESK_SECRET);
    const address = request.headers.get("CF-Connecting-IP") ?? "local";
    const visitor = (await vault.mac(`visitor:${address}`)).slice(0, 22);
    const context: Context = { request, url, env, db: env.DB, config, vault, visitor };
    response = await route(context, url.pathname.replace(/^\/api\//, "").replace(/\/$/, ""), seed);
  } catch (error) {
    if (!(error instanceof Refusal)) {
      console.error(error);
      return Response.json({ error: "The desk had a problem. Try again in a minute." }, { status: 500 });
    }
    response = Response.json({ error: error.message, field: error.field }, { status: error.status });
  }
  response.headers.set("Cache-Control", "no-store");
  // Searching is open to every site, refusals included, so other assistants can say why.
  if (request.method === "GET" && url.pathname === "/api/search") response.headers.set("Access-Control-Allow-Origin", "*");
  return response;
}
