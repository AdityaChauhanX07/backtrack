import { DeskError, api } from "../js/api.js";
import { DESK } from "../js/desk.js";
import { COLOURS, KINDS, PRIVATE_DETAILS, SIZES } from "../js/olpk/vocab.js";
import { sayDay, sayMoment } from "../js/olpk/when.js";
import { $, field, h, options, showError } from "../shared/dom.js";
import { fillMenu } from "../shared/menu.js";
import { openShelf } from "../shared/shelf.js";
import { wide } from "../shared/campus/string.js";
import { drawThing, thingIn, wearColour } from "../shared/things.js";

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

const shelf = openShelf($("#shelf"), $("#sheet"));
let csrf;
let desk;
let store = { items: [], claims: [], reports: [] };
// What the tag is about: a claim, an item, or one of the lists.
let open = { list: "claims" };

const staff = (path, settings) => api(`staff/${path}`, { ...settings, csrf });

function say(message, bad = false) {
  const notice = $("#notice");
  notice.textContent = message;
  notice.className = bad ? "bad" : "";
  if (message) $("#tag").scrollTop = 0;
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
  ({ desk, ...store } = await staff("overview"));
  await render();
}

const held = () => store.items.filter(({ status }) => status === "held");
const passedOn = () => store.items.filter(({ status }) => status === "moved");
const plain = (summary) => summary.split(",")[0].toLowerCase();

const LISTS = {
  claims: { name: "Claims", count: () => store.claims.filter(({ state }) => ["submitted", "under_review", "pickup_booked"].includes(state)).length, draw: claimList },
  reports: { name: "Lost reports", count: () => store.reports.length, draw: reportList },
  moved: { name: "Passed on", count: () => passedOn().length, draw: movedList },
};

// Shows a claim, an item or a list, and puts the focus on its heading.
async function show(next) {
  const before = open;
  open = next;
  say("");
  try {
    await render();
  } catch (error) {
    if (!(error instanceof DeskError)) throw error;
    open = before;
    return say(error.message, true);
  }
  $("#tag").scrollTop = 0;
  $("#view h2").focus({ preventScroll: true });
}

async function render() {
  const { claim: ref, item: itemRef } = open;
  let about = null;
  let view;
  if (ref) {
    const claim = await staff(`claims/${ref}`);
    about = claim.item_ref;
    view = claimView(ref, claim);
  } else if (itemRef) {
    about = itemRef;
    view = itemView(store.items.find((item) => item.item_ref === itemRef));
  } else {
    view = LISTS[open.list].draw();
  }
  $("#view").replaceChildren(...view.filter(Boolean));
  $("#view h2").tabIndex = -1;
  $("#tabs").replaceChildren(
    ...Object.entries(LISTS)
      .filter(([list, { count }]) => list === "claims" || count())
      .map(([list, { name, count }]) => h("button", { type: "button", "aria-pressed": String(open.list === list), onclick: () => show({ list }) }, `${name} ${count() || ""}`)),
    h("button", { type: "button", onclick: openLogForm }, "Log a found item"),
  );
  stock(about);
}

// Everything the desk holds, longest kept first. Only the thing the tag is about has colour.
function stock(about) {
  const things = held().sort((a, b) => b.days_held - a.days_held);
  const tall = wide.matches ? 104 : 70;
  const chosen = things.find(({ item_ref: ref }) => ref === about);
  wearColour(chosen ? thingIn(chosen.summary).colour : null);
  const buttons = things.map(({ item_ref: ref, summary, days_held: days, due }) => {
    const { kind, colour } = thingIn(summary);
    const left = desk.holding_days - days;
    const note = due ? (desk.transfers_to ? "pass it on" : "time's up") : `${left} ${left === 1 ? "day" : "days"} left`;
    return h(
      "button",
      { type: "button", class: due ? "due" : "", "aria-label": `${summary}, ${note}`, "aria-pressed": String(ref === about), onclick: () => show({ item: ref }) },
      drawThing(kind, colour, tall, { quiet: ref !== about }),
      h("small", {}, note),
    );
  });
  shelf.fill(buttons, { ...(wide.matches ? { cell: 118, shelf: 170 } : { cell: 82, shelf: 112 }), to: buttons[things.indexOf(chosen)] });
}

const score = ({ matched, asked }) => `${matched} of ${asked} match`;

function claimList() {
  const claims = store.claims.toSorted((a, b) => RANK[a.state] - RANK[b.state]);
  if (!claims.length) return [h("h2", {}, "No claims to decide"), h("p", { class: "lead" }, "Tap anything on the shelves to see what we know about it.")];
  return [
    h("h2", {}, "Claims"),
    h(
      "div",
      { class: "list" },
      claims.map((claim) =>
        h("button", { type: "button", onclick: () => show({ claim: claim.claim_ref }) }, h("b", {}, claim.summary), h("span", {}, STATES[claim.state]), h("span", { class: "ref" }, claim.claim_ref), h("span", {}, score(claim))),
      ),
    ),
  ];
}

function claimView(ref, claim) {
  const thing = plain(claim.summary);
  const { kind } = thingIn(claim.summary);
  const first = claim.contact?.name.split(" ")[0] ?? "The owner";
  const titles = {
    under_review: `Is this ${first}'s ${thing}?`,
    pickup_booked: `Hand ${first} the ${thing}`,
    approved: `Waiting for ${first} to pick a time`,
    released: `${first} has the ${thing} back`,
  };
  return [
    h("h2", {}, titles[claim.state] ?? claim.summary),
    h("p", { class: "lead" }, h("span", { class: "ref" }, ref), titles[claim.state] ? "" : `, ${STATES[claim.state].toLowerCase()}`, claim.contact && `. ${claim.contact.name}, ${claim.contact.email}`),
    claim.in_person && h("p", { class: "warning" }, "Several wrong tries on this item. Check this owner in person."),
    claim.state === "pickup_booked"
      ? handover(ref, claim.slot)
      : h(
          "ul",
          { class: "check" },
          h("li", { class: "names", "aria-hidden": "true" }, h("small", {}, `${first} says`), h("small", {}, `On the ${kind}`)),
          claim.comparison.map(({ question, answer, stored, matches }) =>
            h(
              "li",
              {},
              h("small", { class: "asked" }, question),
              h("p", {}, h("span", { class: "visually-hidden" }, `${first} says: `), answer ?? "No answer"),
              h("p", {}, h("span", { class: "visually-hidden" }, `On the ${kind}: `), stored),
              h("b", { class: matches ? "" : "no" }, matches ? "Match" : "Differs"),
            ),
          ),
        ),
    claim.more && h("p", { class: "told" }, h("b", {}, "They added: "), claim.more),
    ...(claim.state === "under_review" ? decision(ref, claim) : []),
  ];
}

function decision(ref, claim) {
  const decide = (choice, message) => () => act(() => staff(`claims/${ref}/decision`, { body: { decision: choice } }), message);
  return [
    h(
      "div",
      { class: "pick" },
      h("button", { class: "go second", type: "button", onclick: decide("reject", "Refused. They can still bring proof to the desk.") }, "No"),
      h("button", { class: "go", type: "button", onclick: decide("approve", "Approved. The owner can book a pickup now.") }, h("span", {}, "Yes, approve"), h("small", {}, score(claim))),
    ),
    h("div", { class: "links" }, h("button", { class: "link", type: "button", onclick: decide("more_evidence", "Asked the owner for more.") }, "Ask for one more detail")),
  ];
}

function handover(ref, slot) {
  const form = h(
    "form",
    { class: "handover", novalidate: true },
    h("p", { class: "lead" }, `Booked for ${sayMoment(slot)}.`),
    h("p", { class: "form-error", role: "alert", hidden: true }),
    field("Pickup code", h("input", { name: "code", inputmode: "numeric", autocomplete: "off", maxlength: 8 })),
    h("label", {}, h("input", { type: "checkbox", name: "id_checked" }), "I checked their photo ID"),
    h("button", { class: "go" }, "Hand it over"),
  );
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    showError(form, null);
    try {
      await staff(`claims/${ref}/release`, { body: { code: form.elements.code.value, id_checked: form.elements.id_checked.checked } });
      await refresh();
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

const facts = (rows) => h("dl", { class: "log" }, rows.map(([term, detail]) => h("div", {}, h("dt", {}, term), h("dd", {}, detail))));

function itemView(item) {
  const move = () => act(() => staff(`items/${item.item_ref}/move`, { body: {} }), ({ moved_to: to }) => `Moved to ${to}. Both desks hold the signed record.`);
  return [
    h("h2", {}, item.summary),
    facts(Object.entries(item.details).map(([kind, value]) => [DETAIL_LABELS[kind], value])),
    h("p", { class: "told" }, "Only staff see these. An owner is asked about them, and never told."),
    h("ol", { class: "open history" }, shelfStory(item)),
    item.status === "held" && desk.transfers_to && h("button", { class: item.due ? "go" : "go second", type: "button", onclick: move }, `Move to ${desk.transfers_to}`),
  ];
}

function movedList() {
  return [
    h("h2", {}, "Passed on"),
    h("ul", { class: "open" }, passedOn().map((item) => h("li", {}, h("b", {}, item.summary), h("ol", { class: "history" }, shelfStory(item))))),
  ];
}

function reportList() {
  const names = new Map(store.items.map(({ item_ref: ref, summary }) => [ref, summary]));
  return [
    h("h2", {}, "Lost reports"),
    h(
      "ul",
      { class: "open", id: "reports" },
      store.reports.map((report) => {
        const fits = report.matches.map((ref) => names.get(ref)).filter(Boolean);
        return h(
          "li",
          {},
          h("b", {}, report.summary),
          h("p", { class: "hint" }, `Lost ${sayDay(report.lost_from)}. ${report.contact.name}, ${report.contact.email}`),
          h("p", {}, fits.length ? `Could be: ${fits.join("; ")}` : "Nothing like it yet"),
        );
      }),
    ),
  ];
}

function openLogForm() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  const dialog = $("#log-dialog");
  const form = h(
    "form",
    { class: "desk-form", novalidate: true },
    h("h1", {}, "Log a found item"),
    h("p", { class: "form-error", role: "alert", hidden: true }),
    h(
      "div",
      { class: "fields" },
      field("What is it?", h("select", { name: "kind" }, Object.entries(KINDS).map(([category, kinds]) => h("optgroup", { label: category }, options(kinds))))),
      field("Main colour", h("select", { name: "colour" }, options(COLOURS))),
      field("Size", h("select", { name: "size" }, options(SIZES, "Not needed"))),
    ),
    h(
      "div",
      { class: "fields" },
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
    h("div", { class: "send" }, h("button", { class: "go" }, "Save item"), h("button", { class: "link", type: "button", onclick: () => dialog.close() }, "Cancel")),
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
      if (reports.length) open = { list: "reports" };
      await refresh();
      say(reports.length ? `Saved. It fits ${reports.length} open ${reports.length === 1 ? "report" : "reports"}.` : "Saved. No open report fits it.");
    } catch (error) {
      if (!(error instanceof DeskError)) throw error;
      showError(form, error.message, error.field === "contents" ? "detail_contents" : error.field);
    }
  });
  dialog.replaceChildren(form);
  dialog.showModal();
}

$("#synthetic").hidden = !DESK.demo;
fillMenu($("#menu"), [
  [DESK.short_name, [["Public page", "../"], ["Desk staff", "./"]]],
  ["Other organizations' sites", [["Backtrack", `${DESK.backtrack}/`], ["Lost Property Registry", `${DESK.registry}/`]]],
]);
wide.addEventListener("change", () => desk && render());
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
const hash = new URLSearchParams(location.hash.slice(1));
const refs = hash.getAll("ref");
history.replaceState(null, "", location.pathname);
// The owner's search is in the tab this one was opened from, so closing this goes back to it.
if (hash.has("from")) $("#owner-view").addEventListener("click", () => window.close());
try {
  if (DESK.demo) {
    const claim = refs.findLast((ref) => !/^..R-/.test(ref));
    if (claim) open = { claim };
    else if (refs.length) open = { list: "reports" };
    await signIn({ refs });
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
