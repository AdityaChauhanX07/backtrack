// Stands in for a model in the guided demo, so it runs without a key. It follows the same
// rules the agents' instructions give a real model, and every fact in its answers comes
// from a tool result, so the networks, the consent cards and the desks all really run.

import { THINGS } from "../demo/story.js";
import { categoryOf } from "../olpk-spec/vocab.js";

const call = (name, args = {}) => ({ calls: [{ name, args }] });
const say = (text) => ({ text });

export const NOT_IN_DEMO =
  "This demo runs on a script, not an AI model, so it only knows the five sample stories. Pick one of the things on the tag, or open the Assistant and add your own AI key to type anything you like.";

function parse(content) {
  try {
    return JSON.parse(content);
  } catch {
    return content;
  }
}

// The current turn: what was asked, and what each tool has answered since.
function readTurn(messages) {
  const start = messages.findLastIndex(({ role }) => role === "user");
  const names = new Map();
  const results = [];
  for (const message of messages.slice(start + 1)) {
    for (const { id, function: fn } of message.tool_calls ?? []) names.set(id, fn.name);
    if (message.role !== "tool") continue;
    const answer = parse(message.content);
    const failed = typeof answer === "string" || answer?.status === "unknown" || answer?.status === "cancelled";
    results.push({
      name: names.get(message.tool_call_id) ?? message.name,
      // Website actions answer with a receipt, other agents with { cruse, text }.
      value: answer?.result ?? answer,
      text: typeof answer === "string" ? answer : answer?.text ?? "",
      failed,
    });
  }
  return { asked: String(messages[start]?.content ?? ""), results, last: results.at(-1) };
}

const reasonFrom = ({ value, text }) => value?.reason ?? value?.error ?? (text || "Something went wrong, and I can't tell whether it worked.");

function readStory(text) {
  const lost = THINGS.find(({ kind }) => text.toLowerCase().includes(kind));
  if (!lost || !/\blost\b/i.test(text) || !/bus 42/i.test(text)) return null;
  return {
    category: categoryOf(lost.kind),
    kind: lost.kind,
    colour: lost.colour,
    day: text.match(/\b(?:monday|yesterday|tuesday|wednesday|thursday|friday|saturday|sunday)\b(?: \d{1,2} [a-z]+)?/i)?.[0] ?? "Monday",
    stops: [
      { place: "Bus 42", from: "09:00", to: "09:30" },
      { place: "Hartwell Library", from: "09:30", to: "13:00" },
      { place: "Juniper Café", from: "13:00", to: "14:00" },
      { place: "Bus 42", from: "14:00" },
    ],
  };
}

const WHO_COVERS = "Which desks cover the places on this journey?";

function backtrack({ asked, last }) {
  if (!last) {
    const story = readStory(asked);
    if (story) return call("website_save_case", story);
    if (/ask the registry/i.test(asked)) return call("lost_property_registry", { request: WHO_COVERS });
    if (/search (these|the|those|my) desks|search again/i.test(asked)) return call("finder", { request: "Search the desks" });
    if (/claim|pick ?up|collect|report|approved|update/i.test(asked)) return call("claims", { request: asked });
    if (/my case|so far/i.test(asked)) return call("website_get_case");
    return say(NOT_IN_DEMO);
  }
  if (last.failed || last.value.ok === false) return say(reasonFrom(last));
  if (last.name === "website_save_case") {
    return call("lost_property_registry", { request: WHO_COVERS });
  }
  if (last.name === "website_get_case") {
    const { lost, note, claims = [] } = last.value;
    return say(note ?? `You're looking for: ${lost}. ${claims.length ? `Your claim at ${claims.at(-1).desk} is ${claims.at(-1).state.replaceAll("_", " ")}.` : "There's no claim yet."}`);
  }
  if (last.name === "lost_property_registry") return say(`${last.text} Say where you last had it, and I'll ask them.`);
  return say(last.text || reasonFrom(last));
}

function finder({ results, last }) {
  if (!last) return call("website_plan_search");
  const plan = results.find(({ name }) => name === "website_plan_search");
  if (!plan.value.ok) return say(reasonFrom(plan));

  const asks = [...plan.value.ask, ...(plan.value.if_moved ?? [])];
  const answered = new Map(results.filter(({ name }) => asks.some(({ tool }) => tool === name)).map((result) => [result.name, result]));
  if (!answered.size) return { calls: plan.value.ask.map(({ tool, request }) => ({ name: tool, args: { request } })) };
  const moved = [...answered.values()].map(({ text }) => text).join(" ");
  const next = (plan.value.if_moved ?? []).filter(({ tool, desk }) => !answered.has(tool) && moved.includes(`moved to ${desk}`));
  if (next.length) return { calls: next.map(({ tool, request }) => ({ name: tool, args: { request } })) };
  return say(
    asks
      .filter(({ tool }) => answered.has(tool))
      .map(({ tool, desk }) => {
        const { text } = answered.get(tool);
        return /^(The user declined|Skipped|Error from)/.test(text) || !text ? `${desk} did not answer.` : text;
      })
      .join(" "),
  );
}

const DESK_NAMES = { transit: /transit/i, library: /library/i, cafe: /caf[eé]/i, security: /security/i };

function claims({ asked, last }) {
  if (!last) {
    const desk = Object.keys(DESK_NAMES).find((id) => DESK_NAMES[id].test(asked));
    const time = asked.match(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b[^.]*?\d{1,2}(?::\d{2})?/i)?.[0];
    const step = /report/i.test(asked) ? "report" : /pick ?up|collect/i.test(asked) ? "pickup" : /approved|update|status|check/i.test(asked) ? "status" : "claim";
    return call("website_prepare_claim", { step, ...(desk && { desk }), ...(step === "pickup" && time && { when: time }) });
  }
  if (last.name === "website_prepare_claim") {
    return last.value.ok ? call(last.value.tool, { request: last.value.request }) : say(reasonFrom(last));
  }
  return say(last.text || "The desk's window closed before it answered, so I can't tell whether it went through. Check your claim before you try again.");
}

function registry({ last }) {
  if (!last) return call("website_find_desks");
  if (!last.value.ok) return say(reasonFrom(last));
  const { places, desks } = last.value;
  if (desks) return say(`${desks.length} desks are listed: ${desks.map(({ desk, keeps_items_for: keeps }) => `${desk} (${keeps})`).join(", ")}.`);
  const byDesk = Map.groupBy(places, ({ desk }) => desk);
  return say(`${[...byDesk].map(([desk, covered]) => `${desk} covers ${[...new Set(covered.map(({ place }) => place))].join(" and ")}`).join(". ")}.`);
}

const DESK_ASKS = [
  [/pick ?up|collect/i, "website_book_pickup"],
  [/state|status|check/i, "website_claim_status"],
  [/report/i, "website_report_lost"],
  [/start a claim|claim window|is mine|claim (it|that|this)/i, "website_start_claim"],
  [/how long|open|hours|where|address/i, "website_desk_info"],
  [/search|handed in|lost|found/i, "website_search_found"],
];

function desk({ asked, last }, messages) {
  const name = messages[0].content.match(/lost-property desk of ([^.]+)\./)?.[1] ?? "This desk";
  if (!last) {
    const tool = DESK_ASKS.find(([pattern]) => pattern.test(asked))?.[1];
    if (!tool) return say(NOT_IN_DEMO);
    if (tool !== "website_search_found" || /Rough matches only/.test(asked)) return call(tool);
    return call(tool, { thing: asked.slice(0, 60), ...(/yesterday/i.test(asked) && { day: "yesterday" }) });
  }
  const { value } = last;
  if (last.failed || !value.ok) return say(`${name}: ${reasonFrom(last)}`);
  switch (last.name) {
    case "website_search_found": {
      const { possible_matches: matches, note } = value;
      if (!matches.length) return say(`${name} has nothing like it.`);
      const lines = matches.map(({ item, where }) => (where === "held here" ? `has a possible match: ${item}` : `had one like it (${item}), ${where}`));
      return say(`${name} ${lines.join(", and ")}. ${matches.some(({ where }) => where === "held here") ? note : ""}`.trim());
    }
    case "website_desk_info":
      return say(`${name} is at ${value.address}. ${value.hours}. It keeps things ${value.holding_days} days. ${value.after_holding}`);
    case "website_claim_status":
      return say(`Your claim at ${name} is ${value.state}.`);
    case "website_start_claim":
      return say(`Your claim is with ${name}. Staff will check your answers against the item.`);
    case "website_report_lost":
      return say(`${name} has your report. ${value.note}`);
    default:
      return say(`Your pickup at ${name} is booked for ${value.pickup}. Bring your code and photo ID.`);
  }
}

// Each agent offers different tools, so its tools say which agent is asking.
export function reply(messages, tools = []) {
  const offered = new Set(tools.map((tool) => tool.function.name));
  const turn = readTurn(messages);
  if (offered.has("website_save_case")) return backtrack(turn);
  if (offered.has("website_plan_search")) return finder(turn);
  if (offered.has("website_prepare_claim")) return claims(turn);
  if (offered.has("website_find_desks")) return registry(turn);
  if (offered.has("website_search_found")) return desk(turn, messages);
  return say(NOT_IN_DEMO);
}
