// Where the owner is. It comes from the case and the agents, so the page can't get ahead of
// what has really happened, whichever way the owner gets there.

import { caseFile } from "./case.js";
import { live } from "./live.js";

const CLAIM_STEPS = {
  submitted: "waiting", under_review: "waiting", more_evidence: "evidence", approved: "approved",
  rejected: "refused", expired: "expired", pickup_booked: "booked", released: "collected",
};

export const heldAt = () => caseFile.claimable()[0]?.desk ?? null;

// The desk that passed the thing on to where it is now, if one did.
export function movedFrom() {
  const { desks } = caseFile.state;
  const held = new Set(caseFile.claimable().map(({ desk }) => desk));
  return Object.keys(desks).find((id) => desks[id].status === "moved" && held.has(desks[id].candidates[0]?.moved_to));
}

// The desk on the owner's route that passes its things on to this one.
export function sender(id) {
  return caseFile.state.stops.find(({ desk }) => desk?.transfers_to?.id === id)?.desk.id;
}

export function currentStep() {
  const { item, mapped, desks, retraced, followed } = caseFile.state;
  const [waiting] = live.prompts;
  const { doing } = live;

  if (doing === "story" && !item) return "reading";
  if (item && !retraced) return "day";
  if (waiting) {
    const [id, { kind }] = waiting;
    if (kind === "window") return "window";
    return id === "registry" ? "places" : "permission";
  }
  if (live.detour) return live.detour;
  if (["claim", "pickup", "report"].includes(doing)) return "typing";
  const claim = caseFile.current();
  if (claim) return CLAIM_STEPS[claim.state];
  if (!item) return "tell";
  if (doing === "search" && mapped) return "asking";
  if (!mapped) return "places";
  if (!Object.keys(desks).length) return "ask";
  if (!heldAt()) return "answers";
  return movedFrom() && !followed ? "moving" : "found";
}
