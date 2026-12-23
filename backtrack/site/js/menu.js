import { $, h } from "../shared/dom.js";
import { fillMenu } from "../shared/menu.js";
import { caseFile } from "./case.js";
import { PARTNERS, REGISTRY } from "./partners.js";

const HOME = new URL("../", import.meta.url).href;

// A demo desk shows a visitor only their own claims, so the link carries their numbers.
function staffAddress(id) {
  const { claims, reports } = caseFile.state;
  const refs = [...claims.map(({ desk, claim_ref: ref }) => [desk, ref]), ...reports.map(({ desk, report_ref: ref }) => [desk, ref])].filter(([desk]) => desk === id);
  const hash = new URLSearchParams([["from", "owner"], ...refs.map(([, ref]) => ["ref", ref])]);
  return `${new URL(PARTNERS[id].url).origin}/staff/#${hash}`;
}

export const staffLink = (id, text, { note } = {}) =>
  h("a", { class: "go", href: staffAddress(id), target: "_blank" }, h("span", {}, text), note && h("small", {}, note));

// The desk whose staff have something of the owner's to look at.
function busyDesk() {
  const { reports, desks } = caseFile.state;
  return caseFile.current()?.desk ?? reports.at(-1)?.desk ?? Object.keys(desks).find((id) => desks[id].status === "match") ?? "security";
}

export function renderMenu() {
  const partner = ({ id, name, url }) => [h("a", { href: `${new URL(url).origin}/` }, name), h("a", { href: staffAddress(id), target: "_blank", "aria-label": `${name}, desk staff` }, "staff")];
  fillMenu($("#menu"), [
    ["Backtrack", [["Find something", HOME], ["Benchmark", `${HOME}benchmark/`], ["Security tests", `${HOME}security/`]]],
    ["Other organizations' sites", [[REGISTRY.name, `${REGISTRY.origin}/`], ...Object.values(PARTNERS).map((one) => h("span", { class: "pair" }, partner(one)))]],
  ]);
  const staff = $("#staff-link");
  if (staff) staff.href = staffAddress(busyDesk());
}
