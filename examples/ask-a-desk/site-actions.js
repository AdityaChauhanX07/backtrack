import { OLPK_VERSION, categoryOf, colourFamily, kindOf } from "./olpk/vocab.js";
import { pastDay, sayDay } from "./olpk/when.js";

const describeLoss = {
  name: "describe_loss",
  description: "Turn what the guest lost into a search. Returns the exact request to send to the desk.",
  effect: "read",
  slyData: { writes: ["search_query"] },
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["thing", "day"],
    properties: {
      thing: { type: "string", maxLength: 60, description: "What it is, with its colour, such as blue umbrella." },
      day: { type: "string", maxLength: 40, description: "The day it was lost, in the guest's words." },
    },
  },
  execute({ thing, day }) {
    const kind = kindOf(thing);
    const lost = pastDay(day);
    if (!kind) return { ok: false, reason: "The desk doesn't have a word for that. Ask for a simpler one." };
    if (!lost) return { ok: false, reason: "That isn't a past day. Ask which day it was." };
    const family = colourFamily(thing);
    return {
      ok: true,
      request: `Search found items: ${thing}, lost ${sayDay(lost)}. Rough matches only.`,
      sly_data: {
        search_query: {
          olpk: OLPK_VERSION,
          category: categoryOf(kind),
          kind,
          colour_family: family ? [family] : [],
          lost_from: `${lost}T00:00`,
          lost_to: `${lost}T23:59`,
        },
      },
    };
  },
};

export function registerActions(actions) {
  actions.register(describeLoss);
}
