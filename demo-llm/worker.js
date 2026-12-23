// An OpenAI-style chat endpoint for the guided demo. It keeps nothing and logs nothing.

import { reply } from "./script.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Expose-Headers": "X-Nsdeploy-LLM-Route",
};
const MODEL = "backtrack-demo-script";
const MAX_BODY = 400_000;

// Long enough to see each desk being asked.
const PAUSE_MS = 350;

function chunks({ text = "", calls = [] }) {
  const id = `demo-${crypto.randomUUID()}`;
  const chunk = (delta, finish = null) => ({ id, object: "chat.completion.chunk", model: MODEL, choices: [{ index: 0, delta, finish_reason: finish }] });
  if (calls.length) {
    const toolCalls = calls.map(({ name, args }, index) => ({
      index,
      id: `call_${index}_${id.slice(5, 13)}`,
      type: "function",
      function: { name, arguments: JSON.stringify(args) },
    }));
    return [chunk({ role: "assistant", content: null, tool_calls: toolCalls }), chunk({}, "tool_calls")];
  }
  return [chunk({ role: "assistant", content: text }), chunk({}, "stop")];
}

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
    const events = chunks(reply(messages, tools)).map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`);
    return new Response(`${events.join("")}data: [DONE]\n\n`, {
      headers: { ...CORS, "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Nsdeploy-LLM-Route": "mock" },
    });
  },
};
