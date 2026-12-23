// The day as a route map. The owner's own line runs down the stops, and a second, amber
// line shows where the lost thing went after it left them.

import { $, h } from "../shared/dom.js";
import { caseFile } from "./case.js";
import { live } from "./live.js";
import { PARTNERS, REGISTRY } from "./partners.js";
import { likelyMoved } from "./plan.js";
import { sayDay } from "./olpk/when.js";

const itemName = ({ colour, said }) => [colour, said].filter(Boolean).join(" ");
const capital = (text) => text[0].toUpperCase() + text.slice(1);

function button(text, message, look = "button") {
  return h("button", { class: look, type: "button", disabled: live.busy, onclick: () => live.say(message) }, text);
}

function prompt(id) {
  const { kind } = live.prompts.get(id);
  const { name } = PARTNERS[id];
  const answer = (decision) => () => live.answer(id, decision);
  if (kind === "window") {
    return [
      h("p", {}, `${name} opens its own window for this. What you type there stays with them.`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "button tagged", type: "button", onclick: answer("open") }, "Open their window"),
        h("button", { class: "button quiet", type: "button", onclick: answer("cancel") }, "Not now"),
      ),
    ];
  }
  return [
    h("p", {}, caseFile.state.stops.some(({ desk }) => desk?.id === id) ? "OK to ask this desk?" : "Your things may have been moved here. OK to ask this desk too?"),
    h(
      "div",
      { class: "actions" },
      h("button", { class: "button", type: "button", onclick: answer("allow") }, "Allow"),
      h("button", { class: "button quiet", type: "button", onclick: answer("decline") }, "Don't ask them"),
    ),
  ];
}

const PROOFS = {
  signed: "Signature checked against the desk's own key.",
  bad: "The signature on this record doesn't check out. Call the desk before you rely on it.",
  unchecked: "The record's signature couldn't be checked just now.",
};

function answerOf(id) {
  const { desks, claims, reports } = caseFile.state;
  const { status, candidates = [], note, proof } = desks[id] ?? {};
  const { name } = PARTNERS[id];
  switch (status) {
    case "match":
      return candidates
        .filter((candidate) => candidate.status === "held")
        .map((candidate) => {
          const claimed = claims.some(({ desk, item_ref: ref }) => desk === id && ref === candidate.item_ref);
          const claim = () => {
            caseFile.update({ chosen: candidate.item_ref });
            live.say(`I'd like to claim the ${itemName(caseFile.state.item)} at ${name}.`);
          };
          return h(
            "div",
            { class: "found" },
            h("p", { class: "verdict" }, "Possible match"),
            h("p", { class: "tag" }, candidate.summary),
            claimed
              ? h("p", {}, "You've claimed this. See below.")
              : h("button", { class: "button", type: "button", disabled: live.busy, onclick: claim }, "Claim it"),
          );
        });
    case "moved":
      return candidates.map(({ summary, moved_to: next, moved_on: when }) => [
        h("p", { class: "verdict" }, `Moved to ${next ? PARTNERS[next].short_name : "another desk"}${when ? ` on ${sayDay(when)}` : ""}`),
        h("p", {}, summary),
        proof && h("p", { class: `proof ${proof}` }, PROOFS[proof]),
      ]);
    case "none": {
      const reported = reports.some(({ desk }) => desk === id);
      return [
        h("p", { class: "verdict" }, "No match"),
        reported
          ? h("p", {}, "Your lost report is with them.")
          : h("p", {}, button("Leave a lost report", `Leave a lost report at ${name}.`, "link-button")),
      ];
    }
    case "replied":
      return h("p", {}, note);
    case "declined":
      return h("p", { class: "verdict" }, "Not asked, as you wished");
    case "error":
      return [h("p", { class: "verdict" }, "No usable answer"), h("p", {}, note)];
    default:
      return null;
  }
}

function deskCell(id, { holding_days: days, transfers_to: next } = {}, day) {
  const { name, url } = PARTNERS[id];
  let body = answerOf(id);
  if (live.prompts.has(id)) body = [body, prompt(id)];
  else if (live.asking.has(id)) body = h("p", { class: "asking" }, "Asking them now…");
  else if (!body && days) {
    body = h(
      "p",
      { class: "keeps" },
      likelyMoved({ holding_days: days, transfers_to: next }, day)
        ? `Keeps things ${days} days, so it may be with ${next.name} by now.`
        : `Keeps things ${days} days.`,
    );
  }
  return [h("h3", {}, h("a", { href: `${new URL(url).origin}/`, target: "_blank", rel: "noopener" }, name)), body];
}

export function renderBoard() {
  const { item, day, stops, desks, mapped } = caseFile.state;
  const section = $("#day");
  section.hidden = !item;
  if (!item) return;
  $("#day-heading").replaceChildren(h("span", { class: "tag" }, capital(itemName(item))), ` lost ${sayDay(day)}`);

  const rows = [];
  const placed = new Map();
  for (const { place, from, desk } of stops) {
    const again = desk && placed.get(desk.id);
    rows.push({
      id: again ? null : desk?.id,
      time: from ?? "",
      place,
      body: again
        ? h("p", { class: "keeps" }, `Same desk as ${again}.`)
        : desk
          ? deskCell(desk.id, desk, day)
          : h("p", { class: "keeps" }, mapped ? "No listed desk covers this place." : live.busy ? "Finding who looks after this place…" : "Not looked up yet."),
    });
    if (desk && !again) placed.set(desk.id, from ?? place);
  }
  const elsewhere = Object.keys(PARTNERS).filter((id) => !placed.has(id) && (desks[id] || live.asking.has(id) || live.prompts.has(id)));
  for (const id of elsewhere) rows.push({ id, time: "", place: "", later: true, body: deskCell(id) });

  const from = rows.findIndex(({ id }) => desks[id]?.status === "moved");
  const to = rows.findIndex(({ id }) => id && id === desks[rows[from]?.id]?.candidates[0]?.moved_to);
  const [top, bottom] = [Math.min(from, to), Math.max(from, to)];
  const track = (index) => {
    if (from < 0 || to < 0 || index < top || index > bottom) return "";
    return index === from ? "leaves" : index === to ? "arrives" : "passes";
  };

  $("#route").replaceChildren(
    ...rows.map(({ id, time, place, later, body }, index) =>
      h(
        "li",
        { class: ["stop", later && "later", track(index), desks[id]?.status].filter(Boolean).join(" "), "data-desk": id },
        h("span", { class: "time" }, time),
        h("span", { class: "track", "aria-hidden": "true" }),
        h("span", { class: "place" }, place || "Where it went"),
        h("div", { class: "desk" }, body),
      ),
    ),
  );

  const { desks: planned = [], request } = caseFile.state.outgoing ?? {};
  const covered = planned.filter((id) => placed.has(id) && !desks[id] && !live.asking.has(id));
  const waiting = covered.some((id) => live.prompts.has(id)) ? covered : [];
  const next = $("#next");
  const searched = Object.keys(desks).length > 0;
  if (live.prompts.has("registry")) {
    next.replaceChildren(
      h("p", {}, `The ${REGISTRY.name} knows which desk looks after each place. It gets the list of places, and nothing about you or what you lost.`),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "button tagged", type: "button", onclick: () => live.answer("registry", "allow") }, "Ask the registry"),
        h("button", { class: "button quiet", type: "button", onclick: () => live.answer("registry", "decline") }, "Not now"),
      ),
    );
  } else if (waiting.length > 1) {
    const names = new Intl.ListFormat("en-GB").format(waiting.map((id) => PARTNERS[id].name));
    next.replaceChildren(
      h("p", {}, `${names} will each be told: “${request}” Not your name, and not where else you went.`),
      h("button", { class: "button tagged", type: "button", onclick: () => live.allowAll({ desks: waiting, request }) }, `Allow all ${waiting.length} desks`),
    );
  } else if (mapped && !live.busy && stops.some(({ desk }) => desk)) {
    const unasked = stops.some(({ desk }) => desk && !desks[desk.id]);
    const label = !searched ? "Search these desks" : unasked ? "Search the rest" : "Search again";
    next.replaceChildren(button(label, "Search these desks.", unasked ? "button tagged" : "button quiet"));
  } else {
    next.replaceChildren();
  }
}
