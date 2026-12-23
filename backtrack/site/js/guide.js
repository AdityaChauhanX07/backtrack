// The guided demo. The step comes from the case itself, so it can't get ahead of what has
// really happened, whichever way the visitor gets there.

import { $, h } from "../shared/dom.js";
import { caseFile } from "./case.js";
import { live } from "./live.js";
import { PARTNERS } from "./partners.js";
import { story } from "./story.js";

const STEPS = 6;
let followed = false;

const say = (text, message) =>
  h("button", { class: "button tagged", type: "button", disabled: live.busy, onclick: () => live.say(message) }, text);

export function staffLink(id, text) {
  const refs = [
    ...caseFile.state.claims.filter(({ desk }) => desk === id).map(({ claim_ref: ref }) => ref),
    ...caseFile.state.reports.filter(({ desk }) => desk === id).map(({ report_ref: ref }) => ref),
  ];
  const hash = refs.length ? `#${new URLSearchParams(refs.map((ref) => ["ref", ref]))}` : "";
  return h("a", { class: "button", href: `${new URL(PARTNERS[id].url).origin}/staff/${hash}`, target: "_blank" }, text);
}

function currentStep() {
  const { item, desks, claims } = caseFile.state;
  const claim = claims.at(-1);
  if (claim) {
    const { name } = PARTNERS[claim.desk];
    if (claim.state === "approved") {
      return [6, "Collect it", "Approved. Book a time at the desk's own window.", say("Book Saturday at 11:00", `Book a pickup at ${name} for Saturday at 11:00.`)];
    }
    if (claim.state === "pickup_booked" || claim.state === "released") {
      return [7, "That's the whole trip", "One story, three desks and a move between two of them. The staff desk can now check your code and hand the backpack over.", staffLink(claim.desk, "Hand it over as staff")];
    }
    return [
      5,
      "Now be the staff",
      `Switch sides: open ${name}'s staff desk, compare the answers and approve. Then come back and check for news.`,
      staffLink(claim.desk, "Open the staff desk"),
      say("Check for news", `Any update on my claim at ${name}?`),
    ];
  }
  const match = Object.keys(desks).find((id) => desks[id].status === "match");
  const moved = Object.keys(desks).some((id) => desks[id].status === "moved");
  if (match && moved && !followed) {
    const next = () => {
      followed = true;
      renderGuide();
      $(`[data-desk="${match}"]`)?.scrollIntoView({ block: "center", behavior: "smooth" });
    };
    return [
      3,
      "Follow the backpack",
      "The library handed it on after three days and signed a record saying so. Backtrack checked the signature and asked the next desk.",
      h("button", { class: "button tagged", type: "button", onclick: next }, "Got it"),
    ];
  }
  if (match) {
    const { name } = PARTNERS[match];
    return [
      4,
      "Prove it's hers",
      "Claim it, then answer the desk's questions in its own window. Asha would say: a yellow cat keychain hangs from the zip, and a grey Lenovo laptop was inside.",
      say("Claim the backpack", `I'd like to claim the navy backpack at ${name}.`),
    ];
  }
  if (live.prompts.has("registry")) {
    return [
      2,
      "Find the right desks",
      "The registry is a separate site that lists which desk covers which place. Like every other site here, it hears from Backtrack only if you say so.",
      h("button", { class: "button tagged", type: "button", onclick: () => live.answer("registry", "allow") }, "Ask the registry"),
    ];
  }
  if (item && live.prompts.size) {
    return [2, "Your call", "Each desk is its own organization, so each one needs your OK. You can see exactly what it will be told."];
  }
  if (item) {
    return [2, "Ask the desks", "The registry says who looks after each stop. Nothing is sent to a desk until you allow it.", say("Search these desks", "Search these desks.")];
  }
  const tell = () => {
    $("#story").value = story();
    live.say(story());
  };
  return [
    1,
    "Tell the story",
    "Asha lost her backpack somewhere between two bus rides. Send her story and watch her day appear.",
    h("button", { class: "button tagged", type: "button", disabled: live.busy || !live.ready, onclick: tell }, "Send Asha's story"),
  ];
}

export function renderGuide() {
  const [step, title, text, ...controls] = currentStep();
  const again = () => {
    followed = false;
    caseFile.reset();
    $("#ns-newchat")?.click();
    $("#story").value = "";
  };
  $("#guide-step").replaceChildren(
    h("p", { class: "count" }, step > STEPS ? "Done" : `Step ${step} of ${STEPS}`),
    h("div", {}, h("h2", {}, title), h("p", {}, text)),
    h("div", { class: "actions" }, controls, step > 1 && h("button", { class: "link-button", type: "button", disabled: live.busy, onclick: again }, "Start over")),
  );
  $("#guide-progress").value = Math.min(step, STEPS);
}
