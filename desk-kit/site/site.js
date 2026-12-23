import { DeskError, api, search } from "./js/api.js";
import { STATES } from "./js/actions.js";
import { DESK } from "./js/desk.js";
import { deskForms, dialogSurface } from "./js/forms.js";
import { CATEGORIES, COLOUR_FAMILIES, KINDS } from "./js/olpk/vocab.js";
import { sayMoment, today } from "./js/olpk/when.js";
import { startAssistant } from "./shared/assistant.js";
import { DESK_SPOTS, spotAt } from "./shared/city/places.js";
import { openStage } from "./shared/city/stage.js";
import { $, field, h, options, showError } from "./shared/dom.js";
import { fillMenu } from "./shared/menu.js";
import { drawThing, thingIn, wearColour } from "./shared/things.js";

const forms = deskForms(dialogSurface());
$("#synthetic").hidden = !DESK.demo;

const daysAgo = (days) => new Date(Date.parse(today()) - days * 86_400_000).toISOString().slice(0, 10);

$("#search-fields").append(
  field("What is it?", h("select", { name: "kind" }, CATEGORIES.map((category) => h("optgroup", { label: category }, options(KINDS[category]))))),
  field("Main colour", h("select", { name: "colour" }, options(Object.keys(COLOUR_FAMILIES), "Any colour"))),
  field("Lost on or after", h("input", { type: "date", name: "from", value: daysAgo(9), max: today() })),
  field("Lost on or before", h("input", { type: "date", name: "to", value: today(), max: today() })),
);
fillMenu($("#menu"), [
  [DESK.short_name, [["Find something", "./"], ["Desk staff", "staff/"]]],
  ["Other organizations' sites", [["Backtrack", `${DESK.backtrack}/`], ["Lost Property Registry", `${DESK.registry}/`]]],
]);

// The demo desks have a building on the map. Any other desk goes without one.
const spot = DESK.id in DESK_SPOTS ? spotAt(DESK_SPOTS[DESK.id]) : null;
const stage = spot && openStage($("#stage"), { panel: $("#sheet") });
stage?.sign("desk", spot, "Lost property", { look: "yes" });
stage?.look([spot.at, spot.sign], { most: spot.closest ?? 80, side: 3.4, above: 1.6 });

// Shows the best answer standing at the desk's door.
function putOnTheMap(candidate) {
  const thing = candidate && thingIn(candidate.summary);
  wearColour(thing?.colour);
  if (thing) stage?.hold(thing, { x: spot.at[0], y: spot.at[1] }, 72);
  else stage?.show({ token: null });
}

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
    const none = [h("h2", {}, "Nothing like it yet"), h("p", {}, "Things can take a few days to reach us. You can leave a report below.")];
    const some = [h("h2", {}, candidates.length === 1 ? "This could be yours" : "These could be yours"), h("ul", {}, candidates.map(foundItem))];
    $("#found").replaceChildren(...(candidates.length ? some : none));
    putOnTheMap(candidates.find(({ status }) => status === "held"));
    $("#found").scrollIntoView({ block: "nearest" });
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    showError(searchForm, error.message, { lost_from: "from", lost_to: "to" }[error.field]);
  }
});

function foundItem({ item_ref: ref, summary, status, moved_to: next }) {
  return h(
    "li",
    {},
    drawThing(thingIn(summary).kind, thingIn(summary).colour, 56, { quiet: status === "moved" }),
    h("p", {}, summary),
    status === "moved"
      ? h("a", { class: "link", href: `${new URL(next.network).origin}/` }, `Now at ${next.name}`)
      : h("button", { class: "link", type: "button", onclick: () => openForm(() => forms.claim(ref), "#found") }, "This is mine"),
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
    next.push(h("button", { class: "go", type: "button", onclick: book }, "Book a pickup"));
  }
  if (state === "more_evidence") next.push(moreEvidence(ref));
  $("#claim-answer").replaceChildren(h("p", {}, h("span", { class: "ref" }, ref), ` is ${STATES[state]}.`), ...next);
}

function moreEvidence(ref) {
  const form = h(
    "form",
    { novalidate: true },
    h("p", { class: "form-error", role: "alert", hidden: true }),
    field("What else shows it's yours?", h("textarea", { name: "more", rows: 3, maxlength: 500 })),
    h("button", { class: "go" }, "Send to staff"),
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

// Another site can send an owner straight to their claim.
if (location.hash === "#claim") {
  $("#claim").open = true;
  claimForm.elements.claim_ref.focus();
}

await startAssistant({
  greeting: `This is ${DESK.name}. Tell me what you lost and when, and I'll look. I can also open a claim, take a report or book a pickup.`,
  status: $("#assistant-status"),
});
