import { DeskError, api, search } from "./js/api.js";
import { STATES } from "./js/actions.js";
import { DESK } from "./js/desk.js";
import { deskForms, dialogSurface } from "./js/forms.js";
import { CATEGORIES, COLOUR_FAMILIES, KINDS } from "./js/olpk/vocab.js";
import { sayMoment, today } from "./js/olpk/when.js";
import { startAssistant } from "./shared/assistant.js";
import { $, field, h, options, showError } from "./shared/dom.js";

const forms = deskForms(dialogSurface());
$("#synthetic").hidden = !DESK.demo;

const daysAgo = (days) => new Date(Date.parse(today()) - days * 86_400_000).toISOString().slice(0, 10);

$("#search-thing").append(
  field("What did you lose?", h("select", { name: "kind" }, CATEGORIES.map((category) => h("optgroup", { label: category }, options(KINDS[category]))))),
  field("Main colour", h("select", { name: "colour" }, options(Object.keys(COLOUR_FAMILIES), "Any colour"))),
);
$("#search-when").append(
  field("Lost on or after", h("input", { type: "date", name: "from", value: daysAgo(9), max: today() })),
  field("Lost on or before", h("input", { type: "date", name: "to", value: today(), max: today() })),
);

const searchForm = $("#search-form");
searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError(searchForm, null);
  const { kind, colour, from, to } = Object.fromEntries(new FormData(searchForm));
  try {
    const { candidates } = await search({
      category: CATEGORIES.find((category) => KINDS[category].includes(kind)),
      kind,
      colour_family: colour,
      lost_from: `${from}T00:00`,
      lost_to: `${to}T23:59`,
    });
    $("#found").replaceChildren(
      h("p", {}, candidates.length ? "These could be yours. We keep the telling details to ourselves until you claim." : `Nothing like that so far. ${DESK.after_holding}`),
      h("ul", {}, candidates.map(foundItem)),
    );
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    showError(searchForm, error.message, { lost_from: "from", lost_to: "to" }[error.field]);
  }
});

function foundItem({ item_ref: ref, summary, status, moved_to: next }) {
  return h(
    "li",
    {},
    h("span", { class: "tag" }, summary),
    status === "moved"
      ? h("a", { href: `${new URL(next.network).origin}/` }, `Now at ${next.name}`)
      : h("button", { class: "button quiet", type: "button", onclick: () => openForm(() => forms.claim(ref), "#found") }, "This is mine"),
  );
}

// Some forms never open, such as one for an item that has just been collected.
async function openForm(open, near) {
  try {
    return await open();
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    $(near).append(h("p", { class: "form-error", role: "alert" }, error.message));
    return null;
  }
}

$("#report-button").addEventListener("click", () => openForm(() => forms.report(null), "#report"));

const claimForm = $("#claim-form");
$("#claim-field").append(field("Claim reference", h("input", { name: "claim_ref", autocomplete: "off", maxlength: 20, spellcheck: "false" })));
claimForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError(claimForm, null);
  const ref = claimForm.elements.claim_ref.value.trim();
  if (!ref) return showError(claimForm, "Enter the reference you got when you claimed.", "claim_ref");
  try {
    showClaim(await api(`claims/${encodeURIComponent(ref)}`));
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    showError(claimForm, error.message, "claim_ref");
  }
});

function showClaim({ claim_ref: ref, state }) {
  const next = [];
  if (state === "approved") {
    const book = async () => {
      const made = await openForm(() => forms.pickup(ref), "#claim-answer");
      if (made) $("#claim-answer").replaceChildren(h("p", {}, `Pickup booked for ${sayMoment(made.slot)}. Your code is `, h("span", { class: "ref" }, made.code), "."));
    };
    next.push(h("button", { class: "button", type: "button", onclick: book }, "Book a pickup"));
  }
  if (state === "more_evidence") next.push(moreEvidence(ref));
  $("#claim-answer").replaceChildren(h("p", {}, h("span", { class: "ref" }, ref), ` is ${STATES[state]}.`), ...next);
}

function moreEvidence(ref) {
  const form = h(
    "form",
    { class: "form", novalidate: true },
    h("p", { class: "form-error", role: "alert", hidden: true }),
    field("What else shows it's yours?", h("textarea", { name: "more", rows: 3, maxlength: 500 })),
    h("div", { class: "actions" }, h("button", { class: "button" }, "Send to staff")),
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      showClaim(await api(`claims/${encodeURIComponent(ref)}/evidence`, { body: { more: form.elements.more.value } }));
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      showError(form, error.message, error.field);
    }
  });
  return form;
}

await startAssistant({
  greeting: `This is ${DESK.name}. Tell me what you lost and when, and I'll look. I can also open a claim, take a report or book a pickup.`,
  status: $("#assistant-status"),
});
