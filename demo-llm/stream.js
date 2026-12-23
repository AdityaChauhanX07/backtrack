// Writes one model turn, words or tool calls, as an OpenAI-style event stream.

export const MODEL = "backtrack-demo-script";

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

export const eventStream = (turn) => `${chunks(turn).map((chunk) => `data: ${JSON.stringify(chunk)}\n\n`).join("")}data: [DONE]\n\n`;
