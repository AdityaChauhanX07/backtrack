// "What each desk saw": every message that left this page for another site, word for word.

import { $, h } from "../shared/dom.js";
import { caseFile } from "./case.js";
import { PARTNERS, REGISTRY } from "./partners.js";

const FIELD_NAMES = {
  journey_places: "Places you went",
  search_query: "Search",
  claim_context: "Claim",
};

const clock = (iso) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function spell(value) {
  if (Array.isArray(value)) return value.map(spell).join(", ");
  if (value && typeof value === "object") {
    return Object.entries(value)
      .map(([key, part]) => `${key.replaceAll("_", " ")}: ${spell(part)}`)
      .join("; ");
  }
  return String(value);
}

function entryRow({ site, at, request, sent, reply }) {
  const { name, url } = site === "registry" ? REGISTRY : PARTNERS[site];
  const fields = Object.entries(sent).filter(([, value]) => !Array.isArray(value) || value.length);
  return h(
    "li",
    {},
    h("h3", {}, name, h("span", { class: "hint" }, ` ${new URL(url).host}, allowed by you at ${clock(at)}`)),
    h(
      "dl",
      {},
      h("div", {}, h("dt", {}, "Asked"), h("dd", {}, request)),
      ...fields.map(([key, value]) => h("div", {}, h("dt", {}, FIELD_NAMES[key] ?? key), h("dd", {}, spell(value)))),
      h("div", {}, h("dt", {}, "Answered"), h("dd", {}, reply ?? "Waiting…")),
    ),
  );
}

export function renderSeen() {
  const { ledger } = caseFile.state;
  $("#ledger").replaceChildren(...(ledger.length ? ledger.toReversed().map(entryRow) : [h("li", {}, "Nothing yet.")]));
}
