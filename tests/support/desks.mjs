import { generateKeyPairSync, randomBytes } from "node:crypto";
import { handle } from "../../desk-kit/server/app.ts";
import { DESKS, deskConfig, deskSeed, originsFor } from "../../scripts/targets.mjs";
import { openD1 } from "./d1.mjs";

export function newSigningKey(kid) {
  const { privateKey } = generateKeyPairSync("ed25519");
  return JSON.stringify({ ...privateKey.export({ format: "jwk" }), kid });
}

// Every demo desk in one process, reaching each other through a stand-in for fetch.
export function openDesks(changes = {}) {
  const origins = originsFor("local");
  const desks = {};
  for (const id of DESKS) {
    const config = { ...deskConfig(id, origins), ...changes[id] };
    const env = {
      DB: openD1(),
      DESK_SECRET: randomBytes(32).toString("hex"),
      SIGNING_KEY: newSigningKey(`${id}-test`),
      ...changes.env,
    };
    desks[id] = { id, config, env, ...client(config, env, changes.seeds?.[id] ?? deskSeed(id)) };
  }
  return desks;
}

function client(config, env, seed) {
  let cookie = "";
  let csrf = "";
  const request = async (method, path, body, headers = {}) => {
    const answer = await handle(
      new Request(`${config.origin}${path}`, {
        method,
        headers: {
          ...(method === "GET" ? {} : { Origin: config.origin, "Content-Type": "application/json" }),
          ...(cookie ? { Cookie: cookie } : {}),
          ...(csrf ? { "X-CSRF": csrf } : {}),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
      env,
      config,
      config.demo ? seed : null,
    );
    const text = await answer.text();
    return { status: answer.status, headers: answer.headers, text, json: JSON.parse(text) };
  };
  return {
    request,
    get: (path, headers) => request("GET", path, undefined, headers),
    post: (path, body = {}, headers) => request("POST", path, body, headers),
    async signIn(body = {}) {
      const answer = await request("POST", "/api/staff/session", body);
      cookie = answer.headers.get("Set-Cookie")?.split(";")[0] ?? "";
      csrf = answer.json.csrf ?? "";
      return answer;
    },
    signOut() {
      cookie = "";
      csrf = "";
    },
  };
}

export function connectDesks(desks) {
  const real = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    const { origin } = new URL(request.url);
    const desk = Object.values(desks).find(({ config }) => config.origin === origin);
    if (!desk) throw new TypeError("fetch failed");
    return handle(request, desk.env, desk.config, desk.config.demo ? deskSeed(desk.id) : null);
  };
  return () => {
    globalThis.fetch = real;
  };
}
