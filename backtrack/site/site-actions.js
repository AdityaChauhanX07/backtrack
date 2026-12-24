// What Backtrack's agents can do on this page. The runtime calls registerActions.

import { applyDeskMap } from "./js/answers.js";
import { caseFile } from "./js/case.js";
import { PARTNERS } from "./js/partners.js";
import { REQUESTS, buildQuery, prepareSearch, readItem, readStops } from "./js/plan.js";
import { CATEGORIES, SIZES } from "./js/olpk/vocab.js";
import { pastDay, sayDay } from "./js/olpk/when.js";

const refuse = (reason) => ({ ok: false, reason });
const text = (description, maxLength) => ({ type: "string", maxLength, description });
const thing = ({ colour, said }) => [colour, said].filter(Boolean).join(" ");

const saveCase = {
  name: "save_case",
  description:
    "Save what the owner lost and the places they went that day, in order. Call it when they tell you, and again if they correct something. Pass the day as they said it, such as \"Monday\" or \"14 December\"; the page works out the date. Leave out marks, contents, serial numbers and names.",
  effect: "write",
  slyData: { writes: ["journey_places"] },
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["category", "kind", "day", "stops"],
    properties: {
      category: { type: "string", enum: CATEGORIES, description: "The closest category." },
      kind: text("What it is, in one or two words, such as backpack or house keys.", 40),
      colour: text("Its main colour, if they said.", 20),
      size: { type: "string", enum: SIZES, description: "Only if they said." },
      day: text("The day it was lost, in the owner's words.", 40),
      stops: {
        type: "array",
        minItems: 1,
        maxItems: 8,
        description: "Each place they went, in order. List a bus twice if they took it twice.",
        items: {
          type: "object",
          additionalProperties: false,
          required: ["place"],
          properties: {
            place: text("The place or route, such as Hartwell Library or Bus 42.", 60),
            from: text("When they got there, as HH:MM, if known.", 12),
            to: text("When they left, as HH:MM, if known.", 12),
          },
        },
      },
    },
  },
  execute(args) {
    const day = pastDay(args.day);
    if (!day) return refuse(`"${args.day}" isn't a past day this page understands. If the owner isn't writing in English, save the case again with every value in English. Otherwise ask which day it was.`);
    const item = readItem(args);
    const stops = readStops(args.stops);
    // Small models can save the same story again halfway through. The desks' answers stay.
    if (caseFile.state.mapped && caseFile.tells(item, day, stops)) {
      return { ok: true, saved: "Nothing changed.", next: "The desks for this day are already known. Carry on with what the owner just asked." };
    }
    caseFile.start(item, day, stops);
    const places = caseFile.places();
    caseFile.update({ outgoing: { journey_places: places } });
    return {
      ok: true,
      saved: `${thing(item)}, lost ${sayDay(day)}`,
      places,
      next: "Ask lost_property_registry which desks cover these places.",
      sly_data: { journey_places: places },
    };
  },
};

const getCase = {
  name: "get_case",
  description: "Read the case so far: what was lost, the day, each stop with its desk, what each desk said and the state of any claim. Changes nothing.",
  effect: "read",
  inputSchema: { type: "object", additionalProperties: false, properties: {} },
  execute() {
    const { item, day, stops, desks, claims } = caseFile.state;
    if (!item) return { ok: true, note: "Nothing is saved yet. Ask what they lost, the day, and where they went." };
    return {
      ok: true,
      lost: `${thing(item)}, ${sayDay(day)}`,
      stops: stops.map(({ place, desk }) => ({ place, desk: desk?.name ?? "no desk found yet" })),
      desks: Object.entries(desks).map(([id, { status, candidates = [] }]) => ({
        desk: PARTNERS[id].name,
        status,
        items: candidates.map(({ summary }) => summary),
      })),
      claims: claims.map(({ desk, state, summary }) => ({ desk: PARTNERS[desk].name, state, item: summary })),
    };
  },
};

const planSearchAction = {
  name: "plan_search",
  description: "Work out which desks to ask, from the owner's stops and how long each desk keeps things. Returns each desk's tool name with the exact request to send. Call it once, before asking any desk.",
  effect: "read",
  // journey_places is for the front agent, which asks the registry. This agent can't send it.
  slyData: { reads: ["desk_map"], writes: ["search_query", "journey_places"] },
  inputSchema: { type: "object", additionalProperties: false, properties: {} },
  execute(args, { slyData }) {
    if (!caseFile.state.item) return refuse("There is no saved case yet.");
    if (!caseFile.state.mapped && slyData?.desk_map) applyDeskMap(slyData.desk_map);
    const { mapped, desks } = caseFile.state;
    if (!mapped) {
      const places = caseFile.places();
      caseFile.update({ outgoing: { journey_places: places } });
      return { ...refuse("Nobody has asked the registry which desks cover these places yet. Ask lost_property_registry first."), sly_data: { journey_places: places } };
    }
    const plan = prepareSearch(caseFile.search(), caseFile.answered(), caseFile.leads());
    if (!plan.ask.length) return refuse("No listed desk covers any of the owner's stops, or the owner unticked them all.");
    const { query, request } = plan;
    const ask = ({ id }) => ({ desk: PARTNERS[id].name, tool: PARTNERS[id].tool, request });
    caseFile.update({
      desks: Object.fromEntries(plan.keep.map((id) => [id, desks[id]])),
      outgoing: { step: "search", search_query: query, request, desks: [...plan.ask, ...plan.next].map(({ id }) => id) },
    });
    return {
      ok: true,
      ask: plan.ask.map(ask),
      if_moved: plan.next.filter(({ id }) => PARTNERS[id]).map(ask),
      ...(plan.later.length && { later: `Not asked this time: ${plan.later.map(({ name }) => name).join(", ")}. The owner can search again.` }),
      sly_data: { search_query: query },
    };
  },
};

const prepareClaim = {
  name: "prepare_claim",
  description: "Get ready to ask one desk about a claim. Returns the desk tool to call and the exact request. Use step claim to claim the matched item, status to check a claim, pickup to book a time for an approved claim, or report to leave a lost report at a desk.",
  effect: "write",
  slyData: { writes: ["claim_context"] },
  inputSchema: {
    type: "object",
    additionalProperties: false,
    required: ["step"],
    properties: {
      step: { type: "string", enum: ["claim", "status", "pickup", "report"], description: "What the owner wants to do." },
      desk: { type: "string", enum: Object.keys(PARTNERS), description: "Only if they named a desk." },
      when: text("For a pickup, the day and time they asked for, in their words.", 40),
    },
  },
  execute({ step, desk, when }) {
    const plan = claimStep(step, desk, when);
    if (plan.reason) return refuse(plan.reason);
    const { name, tool } = PARTNERS[plan.desk];
    caseFile.update({ outgoing: { step, claim_context: plan.context, request: plan.request, desks: [plan.desk] } });
    return { ok: true, desk: name, tool, request: plan.request, sly_data: { claim_context: plan.context } };
  },
};

function claimStep(step, desk, when) {
  if (step === "claim") {
    const item = caseFile.claimable().find((candidate) => !desk || candidate.desk === desk);
    if (!item) return { reason: "No desk has a possible match to claim yet." };
    return {
      desk: item.desk,
      context: { item_ref: item.item_ref },
      request: REQUESTS.claim,
    };
  }
  if (step === "report") {
    const { item, desks } = caseFile.state;
    if (!item) return { reason: "There is no saved case yet." };
    const reported = caseFile.state.reports.map((report) => report.desk);
    const target = desk ?? Object.keys(desks).find((id) => desks[id].status === "none" && !reported.includes(id));
    if (!target) return { reason: "Every desk without a match already has a report. Ask which desk they mean." };
    return {
      desk: target,
      context: { report: buildQuery(caseFile.search()) },
      request: REQUESTS.report,
    };
  }
  const claim = caseFile.state.claims.findLast((made) => !desk || made.desk === desk);
  if (!claim) return { reason: "There is no claim yet." };
  if (step === "status") {
    return { desk: claim.desk, context: { claim_ref: claim.claim_ref }, request: REQUESTS.status };
  }
  return {
    desk: claim.desk,
    context: { claim_ref: claim.claim_ref, ...(when && { when }) },
    request: REQUESTS.pickup,
  };
}

export function registerActions(actions) {
  for (const action of [saveCase, getCase, planSearchAction, prepareClaim]) actions.register(action);
}
