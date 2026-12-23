// An OpenAI-style chat endpoint for the guided demo. It keeps nothing and logs nothing.

import { reply } from "./script.js";
import { MODEL, eventStream } from "./stream.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-Nsdeploy-LLM-Route",
};
const MAX_BODY = 400_000;

// Long enough to see each desk being asked.
const PAUSE_MS = 350;

export default {
  async fetch(request, env = {}) {
    const { pathname } = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method === "GET" && pathname === "/v1/models") {
      return Response.json({ object: "list", data: [{ id: MODEL, object: "model" }] }, { headers: CORS });
    }
    if (request.method !== "POST" || pathname !== "/v1/chat/completions") {
      return new Response("This is the scripted model behind Backtrack's guided demo.", { status: 404, headers: CORS });
    }
    const body = await request.text();
    let messages, tools;
    try {
      ({ messages, tools } = JSON.parse(body.slice(0, MAX_BODY)));
    } catch {}
    if (!Array.isArray(messages) || !messages.length) {
      return Response.json({ error: { message: "Send an OpenAI chat request." } }, { status: 400, headers: CORS });
    }
    await new Promise((resolve) => setTimeout(resolve, env.PAUSE_MS ?? PAUSE_MS));
    return new Response(eventStream(reply(messages, tools)), {
      headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Nsdeploy-LLM-Route": "mock" },
    });
  },
};
