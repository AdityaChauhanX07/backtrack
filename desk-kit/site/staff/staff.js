import { DeskError, api } from "../js/api.js";
import { DESK } from "../js/desk.js";
import { COLOURS, KINDS, PRIVATE_DETAILS, SIZES } from "../js/olpk/vocab.js";
import { sayDay, sayMoment } from "../js/olpk/when.js";
import { $, field, h, options, showError } from "../shared/dom.js";

const STATES = {
  submitted: "New",
  under_review: "Under review",
  more_evidence: "Waiting for more from the owner",
  approved: "Approved, no pickup yet",
  rejected: "Rejected",
  pickup_booked: "Pickup booked",
  released: "Collected",
  expired: "Expired",
};
// Opening a new claim puts it under review, so those two share a rank and the list keeps still.
const RANK = { submitted: 0, under_review: 0, pickup_booked: 1, approved: 2, more_evidence: 3, rejected: 4, released: 5, expired: 6 };
const DETAIL_LABELS = {
  attachment: "Attached to it",
  contents: "Inside it",
  marking: "Marks",
  serial: "Serial number",
  lining: "Lining colour",
  brand: "Brand",
};

let csrf;
let desk;
let reviewing;

const staff = (path, settings) => api(`staff/${path}`, { ...settings, csrf });

function say(message, bad = false) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.className = bad ? "form-error" : "notice";
}

// Runs a staff action, then shows the desk as it now stands.
async function act(run, message) {
  try {
    const answer = await run();
    await refresh();
    say(typeof message === "function" ? message(answer) : message);
    return true;
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    say(error.message, true);
    $("#notice").scrollIntoView({ block: "nearest" });
    return false;
  }
}

async function signIn(body) {
  ({ csrf } = await api("staff/session", { body }));
  $("#sign-in").hidden = true;
  await refresh();
  $("#desk").hidden = false;
}

async function refresh() {
  const { desk: about, items, claims, reports } = await staff("overview");
  desk = about;
  $("#claims").replaceChildren(
    ...claims.sort((a, b) => RANK[a.state] - RANK[b.state]).map(claimRow),
    ...(claims.length ? [] : [h("li", { class: "none" }, "No claims yet.")]),
  );
  $("#shelf").replaceChildren(...items.sort((a, b) => Number(b.due) - Number(a.due)).map(shelfRow));
  $("#reports").replaceChildren(
    ...reports.map((report) => reportRow(report, items)),
    ...(reports.length ? [] : [h("li", { class: "none" }, "No open reports.")]),
  );
}

const evidenceLine = ({ evidence, matched, asked }) =>
  h("span", { class: `evidence ${evidence}` }, `${matched} of ${asked} details match`);

function claimRow(claim) {
  return h(
    "li",
    {},
    h(
      "button",
      { class: "claim-row", "aria-current": claim.claim_ref === reviewing ? "true" : undefined, onclick: () => review(claim.claim_ref) },
      h("span", { class: "claim-item" }, claim.summary),
      h("span", { class: "ref" }, claim.claim_ref),
      h("span", { class: "claim-state" }, STATES[claim.state], " ", evidenceLine(claim)),
    ),
  );
}

async function review(ref) {
  let claim;
  try {
    claim = await staff(`claims/${ref}`);
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    return say(error.message, true);
  }
  reviewing = ref;
  const heading = h("h2", { tabindex: "-1" }, claim.summary);
  $("#review").replaceChildren(
    heading,
    h("p", {}, h("span", { class: "ref" }, ref), `, ${STATES[claim.state].toLowerCase()}`),
    claim.in_person ? h("p", { class: "warning" }, "Several wrong tries on this item. Check this owner in person.") : "",
    claim.contact ? h("p", {}, `${claim.contact.name}, ${claim.contact.email}`) : "",
    h(
      "table",
      { class: "comparison" },
      h("caption", {}, evidenceLine(claim)),
      h("thead", {}, h("tr", {}, ["Question", "They said", "We recorded"].map((name) => h("th", { scope: "col" }, name)))),
      h(
        "tbody",
        {},
        claim.comparison.map(({ question, answer, stored, matches }) =>
          h(
            "tr",
            { class: matches ? "match" : "miss" },
            h("th", { scope: "row" }, question),
            h("td", {}, answer ?? "No answer"),
            h("td", {}, stored, h("span", { class: "verdict" }, matches ? "Matches" : "Doesn't match")),
          ),
        ),
      ),
    ),
    claim.more ? h("p", {}, h("strong", {}, "They added: "), claim.more) : "",
    nextStep(ref, claim),
  );
  heading.focus();
  return refresh();
}

function nextStep(ref, { state, slot }) {
  if (state === "under_review") {
    const decide = (decision, message) => async () => {
      if (await act(() => staff(`claims/${ref}/decision`, { body: { decision } }), message)) await review(ref);
    };
    return h(
      "div",
      { class: "actions" },
      h("button", { class: "button", onclick: decide("approve", "Approved. The owner can book a pickup now.") }, "Approve"),
      h("button", { class: "button quiet", onclick: decide("more_evidence", "Asked the owner for more.") }, "Ask for more"),
      h("button", { class: "button quiet", onclick: decide("reject", "Rejected.") }, "Reject"),
    );
  }
  if (state === "pickup_booked") return handover(ref, slot);
  if (state === "approved") return h("p", {}, "Waiting for the owner to pick a time. Nothing can be handed over before that.");
  return "";
}

function handover(ref, slot) {
  const form = h(
    "form",
    { class: "form handover", novalidate: true },
    h("p", {}, `Pickup booked for ${sayMoment(slot)}.`),
    h("p", { class: "form-error", role: "alert", hidden: true }),
    field("Pickup code", h("input", { name: "code", inputmode: "numeric", autocomplete: "off", maxlength: 8 })),
    h("label", { class: "check" }, h("input", { type: "checkbox", name: "id_checked" }), "I checked their photo ID"),
    h("div", { class: "actions" }, h("button", { class: "button" }, "Hand it over")),
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError(form, null);
    try {
      await staff(`claims/${ref}/release`, { body: { code: form.elements.code.value, id_checked: form.elements.id_checked.checked } });
      await review(ref);
      say("Handed over. This item can't be released again.");
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      showError(form, error.message, error.field);
    }
  });
  return form;
}

const signature = ({ custody_ref: ref, key_id: key }) => h("span", { class: "hint" }, "Record ", h("span", { class: "ref" }, ref), key && `, signed with key ${key}`);

function shelfStory({ found_at: found, area, from_desk: from, received_at: received, custody_ref: ref, records }) {
  const arrival = records.find(({ direction }) => direction === "in");
  const departure = records.find(({ direction }) => direction === "out");
  return [
    h("li", {}, `Found ${sayMoment(found)}, ${area}`),
    from && h("li", {}, `Received from ${from}, ${sayMoment(received)}`, signature(arrival ?? { custody_ref: ref })),
    departure && h("li", {}, `Moved to ${desk.transfers_to}, ${sayDay(departure.moved_on)}. ${departure.reason}`, signature(departure)),
  ];
}

function shelfRow(item) {
  const facts = [
    item.from_desk ? `from ${item.from_desk}` : item.area,
    item.status === "moved" ? `moved to ${desk.transfers_to}` : `here ${item.days_held} ${item.days_held === 1 ? "day" : "days"}`,
  ];
  const move = () => act(() => staff(`items/${item.item_ref}/move`, { body: {} }), ({ moved_to: to }) => `Moved to ${to}. Both desks hold the signed record.`);
  return h(
    "li",
    { class: item.status },
    h("div", {}, h("p", { class: "claim-item" }, item.summary), h("p", { class: "hint" }, facts.join(", "))),
    h(
      "div",
      {},
      h(
        "details",
        {},
        h("summary", {}, "Private details"),
        h("dl", {}, Object.entries(item.details).map(([kind, value]) => h("div", {}, h("dt", {}, DETAIL_LABELS[kind]), h("dd", {}, value)))),
      ),
      h("details", {}, h("summary", {}, "History"), h("ol", { class: "history" }, shelfStory(item))),
    ),
    item.status === "held" && desk.transfers_to
      ? h("button", { class: item.due ? "button tagged" : "button quiet", onclick: move }, `Move to ${desk.transfers_to}`)
      : "",
  );
}

function reportRow(report, items) {
  const matching = items.filter(({ item_ref: ref }) => report.matches.includes(ref));
  return h(
    "li",
    {},
    h(
      "div",
      {},
      h("p", { class: "claim-item" }, report.summary),
      h("p", { class: "hint" }, `Lost ${sayDay(report.lost_from)}. ${report.contact.name}, ${report.contact.email}`),
    ),
    matching.length ? h("p", { class: "tag" }, `Could be: ${matching.map(({ summary }) => summary).join("; ")}`) : h("p", { class: "hint" }, "Nothing like it yet"),
  );
}

function openLogForm() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const dialog = $("#log-dialog");
  const form = h(
    "form",
    { class: "form desk-form", novalidate: true },
    h("h1", {}, "Log a found item"),
    h("p", { class: "form-error", role: "alert", hidden: true }),
    h(
      "div",
      { class: "field-row" },
      field("What is it?", h("select", { name: "kind" }, Object.entries(KINDS).map(([category, kinds]) => h("optgroup", { label: category }, options(kinds))))),
      field("Main colour", h("select", { name: "colour" }, options(COLOURS))),
      field("Size", h("select", { name: "size" }, options(SIZES, "Not needed"))),
    ),
    h(
      "div",
      { class: "field-row" },
      field("Found in", h("select", { name: "area" }, options(desk.areas))),
      field("Found at", h("input", { type: "datetime-local", name: "found_at", value: local })),
    ),
    h(
      "fieldset",
      { class: "private-details" },
      h("legend", {}, "Private details"),
      h("p", { class: "hint" }, "At least two. These never leave the desk's server; claimants are asked about them."),
      ...Object.keys(PRIVATE_DETAILS).map((kind) => field(DETAIL_LABELS[kind], h("input", { name: `detail_${kind}`, maxlength: 200, autocomplete: "off" }))),
    ),
    h("div", { class: "actions" }, h("button", { class: "button" }, "Save item"), h("button", { class: "button quiet", type: "button", onclick: () => dialog.close() }, "Cancel")),
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError(form, null);
    const fields = Object.fromEntries(new FormData(form));
    const details = Object.fromEntries(Object.keys(PRIVATE_DETAILS).map((kind) => [kind, fields[`detail_${kind}`]]));
    const { kind, colour, size, area, found_at } = fields;
    try {
      const { reports } = await staff("items", { body: { kind, colour, size, area, found_at, details } });
      dialog.close();
      await refresh();
      say(reports.length ? `Saved. It fits ${reports.length} open ${reports.length === 1 ? "report" : "reports"}; see below.` : "Saved. No open report fits it.");
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      showError(form, error.message, error.field === "contents" ? "detail_contents" : error.field);
    }
  });
  dialog.replaceChildren(form);
  dialog.showModal();
}

$("#synthetic").hidden = !DESK.demo;
$("#log-button").addEventListener("click", openLogForm);
$("#passphrase").append(field("Passphrase", h("input", { type: "password", name: "passphrase", autocomplete: "current-password" })));
$("#sign-in").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await signIn({ passphrase: form.elements.passphrase.value });
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    showError(form, error.message, error.field);
  }
});

// Backtrack puts the owner's own claim references after the #, which browsers never send
// to a server, so a visitor playing both parts finds their claim here.
const refs = new URLSearchParams(location.hash.slice(1)).getAll("ref");
history.replaceState(null, "", location.pathname);
try {
  if (DESK.demo) {
    await signIn({ refs });
    const claim = refs.findLast((ref) => !/^..R-/.test(ref));
    if (claim) await review(claim);
  } else {
    ({ csrf } = await api("staff/session"));
    await refresh();
    $("#desk").hidden = false;
  }
} catch (error) {
  if (!(error instanceof DeskError)) throw error;
  if (DESK.demo) say(error.message, true);
  $("#desk").hidden = !DESK.demo;
  $("#sign-in").hidden = DESK.demo;
}
$("#loading").hidden = true;
