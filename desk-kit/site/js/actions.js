// What an assistant can do at this desk. The desk's own chat uses these on the page, and
// other sites' assistants use the same ones through the bridge.
//
// When another site asks, the details arrive as private context (search_query,
// claim_context) and the answers leave the same way (results_*, claim_receipt). No model
// reads a claim reference or a pickup code.

import { DeskError, api, search } from "./api.js";
import { DESK } from "./desk.js";
import { CATEGORIES, OLPK_VERSION, categoryOf, colourFamily, kindOf } from "./olpk/vocab.js";
import { pastDay, sayDay, sayMoment, span, today } from "./olpk/when.js";

const text = (description, maxLength) => ({ type: "string", maxLength, description });

const lossFields = {
  thing: text("What it is, such as black umbrella.", 60),
  day: text("The day it was lost, in the person's words, such as yesterday or Monday.", 40),
  from: text("Earliest time, as HH:MM, if known.", 12),
  to: text("Latest time, as HH:MM, if known.", 12),
};

const shape = (properties, required) => ({ type: "object", additionalProperties: false, properties, ...(required && { required }) });

function readLoss({ thing, day, from, to }) {
  const kind = kindOf(thing);
  const category = kind ? categoryOf(kind) : CATEGORIES.find((name) => String(thing ?? "").toLowerCase().includes(name));
  if (!category) return { reason: "Say what kind of thing it is, such as an umbrella or a phone." };
  const lost = day ? pastDay(day) : null;
  if (day && !lost) return { reason: `"${day}" isn't a past day. Ask which day it was lost.` };
  const hours = span(from, to);
  const family = colourFamily(thing);
  return {
    query: {
      olpk: OLPK_VERSION,
      category,
      ...(kind && { kind }),
      colour_family: family ? [family] : [],
      lost_from: `${lost ?? pastDay("13 days ago")}T${(lost && hours.from) || "00:00"}`,
      lost_to: `${lost ?? today()}T${(lost && hours.to) || "23:59"}`,
    },
  };
}

// A refusal is an answer, so it goes back as one. Anything else is a fault in this page.
const refusing = (run) => async (args, context = {}) => {
  try {
    return await run(args, context.slyData ?? {}, context);
  } catch (error) {
    if (error instanceof DeskError) return { ok: false, reason: error.message };
    throw error;
  }
};

const searchFound = {
  name: "search_found",
  description: "Search found items by kind, colour and when it was lost. Gives rough matches only, never private details. With no arguments it uses the search another site's assistant sent along.",
  effect: "read",
  slyData: { reads: ["search_query"], writes: [`results_${DESK.id}`] },
  inputSchema: shape(lossFields),
  execute: refusing(async (args, { search_query: sent }) => {
    const { query = sent, reason } = sent ? {} : readLoss(args);
    if (reason) return { ok: false, reason };
    const results = `results_${DESK.id}`;
    try {
      const { desk, candidates } = await search(query);
      return {
        ok: true,
        possible_matches: candidates.map(({ summary, status, moved_to: next, item_ref }) => ({
          item: summary,
          where: status === "moved" ? `moved to ${next.name}` : "held here",
          ...(!sent && status === "held" && { item_ref }),
        })),
        note: candidates.length ? "Only possible until staff have checked it." : `Nothing like that has been handed in. ${DESK.after_holding}`,
        sly_data: { [results]: { desk, candidates } },
      };
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      return { ok: false, reason: error.message, sly_data: { [results]: { desk: `${DESK.origin}/${DESK.network}`, error: error.message } } };
    }
  }),
};

const deskInfo = {
  name: "desk_info",
  description: "Read this desk's address, opening hours, what it covers, how long it keeps items and where they go after that. Changes nothing.",
  effect: "read",
  inputSchema: shape({}),
  execute: refusing(async () => ({ ok: true, ...(await api("info")) })),
};

const claimStatus = {
  name: "claim_status",
  description: "Check the state of a claim. With no arguments it uses the claim another site's assistant sent along. Changes nothing.",
  effect: "read",
  slyData: { reads: ["claim_context"], writes: ["claim_receipt"] },
  inputSchema: shape({ claim_ref: text("The claim reference, if the person typed it here.", 20) }),
  execute: refusing(async (args, { claim_context: sent }) => {
    const ref = sent?.claim_ref ?? args.claim_ref;
    if (!ref) return { ok: false, reason: "Ask for the claim reference, such as RT-7Q2KX-9M4TB." };
    const { claim_ref, state } = await api(`claims/${encodeURIComponent(ref)}`);
    return { ok: true, state: STATES[state], sly_data: { claim_receipt: { desk: DESK.id, claim_ref, state } } };
  }),
};

export const STATES = {
  submitted: "waiting for staff to look at it",
  under_review: "being checked by staff",
  more_evidence: "staff asked for one more detail, which the owner adds on the desk's own page",
  approved: "approved, so a pickup can be booked",
  rejected: "not approved. The owner can still bring proof to the desk in person",
  pickup_booked: "approved, with a pickup booked",
  released: "collected",
  expired: "closed because it waited too long. The owner can claim again",
};

const closed = { ok: false, reason: "The person closed the form. Nothing was sent." };

function writes(forms) {
  return [
    {
      name: "start_claim",
      description: "Open this desk's claim form for one found item. The person answers the ownership questions there. With no arguments it uses the item another site's assistant sent along.",
      effect: "write",
      slyData: { reads: ["claim_context"], writes: ["claim_receipt"] },
      inputSchema: shape({ item_ref: text("item_ref from website_search_found.", 40) }),
      execute: refusing(async (args, { claim_context: sent }, context) => {
        const ref = sent?.item_ref ?? args.item_ref;
        if (!ref) return { ok: false, reason: "Search first, so there is an item to claim." };
        const made = await forms.claim(ref, context.callerOrigin);
        if (!made) return closed;
        return {
          ok: true,
          item: made.summary,
          state: STATES[made.state],
          note: "The answers stayed with the desk. The person can see the claim reference on their screen.",
          sly_data: { claim_receipt: { desk: DESK.id, item_ref: ref, ...made } },
        };
      }),
    },
    {
      name: "report_lost",
      description: "Open this desk's lost-report form, so staff can match the thing if it turns up later. The person types their contact details there.",
      effect: "write",
      slyData: { reads: ["claim_context"], writes: ["claim_receipt"] },
      inputSchema: shape(lossFields),
      execute: refusing(async (args, { claim_context: sent }, context) => {
        const made = await forms.report(sent?.report ?? readLoss(args).query, context.callerOrigin);
        if (!made) return closed;
        return {
          ok: true,
          note: `The report is open until ${sayDay(made.expires_on)}. Staff see it when something like it is handed in.`,
          sly_data: { claim_receipt: { desk: DESK.id, ...made } },
        };
      }),
    },
    {
      name: "book_pickup",
      description: "Open this desk's pickup form for an approved claim. The person picks a time and confirms it there. It can't be undone.",
      effect: "irreversible",
      slyData: { reads: ["claim_context"], writes: ["claim_receipt"] },
      inputSchema: shape({
        claim_ref: text("The claim reference, if the person typed it here.", 20),
        when: text("The day and time they asked for, in their words.", 40),
      }),
      execute: refusing(async (args, { claim_context: sent }, context) => {
        const { claim_ref: ref, when } = sent ?? args;
        if (!ref) return { ok: false, reason: "Ask for the claim reference first." };
        const made = await forms.pickup(ref, when, context.callerOrigin);
        if (!made) return closed;
        return {
          ok: true,
          pickup: sayMoment(made.slot),
          where: made.address,
          note: "The person can see the pickup code on their screen. They need it and photo ID.",
          sly_data: { claim_receipt: { desk: DESK.id, ...made } },
        };
      }),
    },
  ];
}

export const deskActions = (forms) => ({ reads: [searchFound, deskInfo, claimStatus], writes: writes(forms) });
