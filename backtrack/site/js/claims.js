import { $, h } from "../shared/dom.js";
import { caseFile } from "./case.js";
import { live } from "./live.js";
import { sayMoment } from "./olpk/when.js";
import { PARTNERS } from "./partners.js";

const STEPS = ["Sent", "Being checked", "Approved", "Pickup booked", "Collected"];
const REACHED = { submitted: 1, under_review: 2, more_evidence: 2, rejected: 2, expired: 2, approved: 3, pickup_booked: 4, released: 5 };

// A claim can end at the second step. That step then says how.
const ENDED = { rejected: "Not approved", expired: "Expired" };

const act = (text, message, look = "button quiet") =>
  h("button", { class: look, type: "button", disabled: live.busy, onclick: () => live.say(message) }, text);

function nextStep({ desk, state, slot, code, address }) {
  const { name, url } = PARTNERS[desk];
  const page = h("a", { href: `${new URL(url).origin}/#claim`, target: "_blank", rel: "noopener" }, `${name}'s page`);
  switch (state) {
    case "submitted":
    case "under_review":
      return [h("p", {}, "Staff compare your answers with the item. They decide, not Backtrack."), act("Check for news", `Any update on my claim at ${name}?`)];
    case "more_evidence":
      return h("p", {}, "Staff want one more detail. Add it on ", page, ", with your claim reference.");
    case "approved":
      return [h("p", {}, "It's yours. Pick a time to collect it."), act("Book a pickup", `Book a pickup at ${name} for Saturday at 11:00.`, "button tagged")];
    case "rejected":
      return h("p", {}, "Staff couldn't match your answers. You can still bring proof to the desk in person: ", page, ".");
    case "expired":
      return h("p", {}, "The claim waited too long and closed. Search again to see if they still have it.");
    case "pickup_booked":
      return h(
        "div",
        { class: "slip" },
        code && h("p", { class: "code" }, h("span", {}, "Pickup code"), h("span", { class: "ref" }, code)),
        h("p", {}, slot ? `${sayMoment(slot)}, ${address}.` : "Your pickup is booked.", " Bring photo ID."),
      );
    default:
      return h("p", {}, "Collected. Welcome back to it.");
  }
}

function ticket(claim) {
  const reached = REACHED[claim.state];
  return h(
    "li",
    { class: "ticket" },
    h("div", { class: "ticket-head" }, h("h3", {}, claim.summary ?? "Your claim"), h("p", {}, PARTNERS[claim.desk].name, " ", h("span", { class: "ref" }, claim.claim_ref))),
    h(
      "ol",
      { class: "steps" },
      STEPS.map((step, index) =>
        h("li", { class: index < reached ? "done" : "", "aria-current": index === reached - 1 ? "step" : undefined }, (index === 1 && ENDED[claim.state]) || step),
      ),
    ),
    h("div", { class: "ticket-next" }, nextStep(claim)),
  );
}

export function renderClaims() {
  const { claims } = caseFile.state;
  $("#claims").hidden = !claims.length;
  $("#tickets").replaceChildren(...claims.toReversed().map(ticket));
}
