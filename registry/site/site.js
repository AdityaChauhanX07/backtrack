import { deskFor, loadDesks } from "./js/find.js";
import { SHORT_NAMES } from "./js/short-names.js";
import { startAssistant } from "./shared/assistant.js";
import { DESK_SPOTS, WITHOUT_DESK, spotAt, spotOf } from "./shared/city/places.js";
import { openStage } from "./shared/city/stage.js";
import { wide } from "./shared/city/string.js";
import { $, h } from "./shared/dom.js";
import { fillMenu } from "./shared/menu.js";

const BACKTRACK = "@backtrack_origin@/";
const RUN_A_DESK = "https://github.com/AdityaChauhanX07/open_agentic_web_challenge/blob/main/docs/run-a-desk.md";
const desks = await loadDesks();
const stage = openStage($("#stage"), { panel: $("#sheet") });
const deskSpot = ({ id }) => spotAt(DESK_SPOTS[id]);
const places = desks.flatMap((desk) => desk.covers.map((place) => ({ place, desk }))).sort((a, b) => a.place.localeCompare(b.place));
const waiting = WITHOUT_DESK.map(([spot, place]) => ({ spot, place }));
let opened = null;

function wholeCity() {
  stage.clearSigns();
  for (const { spot, place } of waiting) stage.sign(spot, spotAt(spot), place, { look: "off small" });
  for (const desk of desks) stage.sign(desk.id, deskSpot(desk), SHORT_NAMES[desk.id]);
  stage.overview();
}

// Somewhere the map doesn't draw is shown at the desk that covers it.
function showPlace({ place, desk, spot }) {
  const { sign, at, left, closest = 54 } = spot ? spotAt(spot) : (spotOf(place) ?? deskSpot(desk));
  const name = desk && SHORT_NAMES[desk.id];
  stage.clearSigns();
  stage.sign("place", { sign, left }, place, { note: !desk ? "no desk yet" : name === place ? "" : `goes to ${name}`, look: desk ? "yes" : "" });
  stage.fly(1200, [at, sign], { most: Math.min(closest, desk ? 54 : 34), side: 3, above: 2.4, left: left ? 90 : 0 });
}

const LONGEST = 63;
const bar = (days) => h("i", { style: `width: ${(days / LONGEST) * 100}%` });

const joining = () =>
  h("div", { class: "more" }, h("p", {}, "Nobody runs a desk here yet, so the network can't say what was handed in. ", h("a", { href: RUN_A_DESK }, "Anyone who does can add it")));

function about(desk) {
  const next = desks.find(({ desk: url }) => url === desk.transfers_to);
  return h(
    "div",
    { class: "more" },
    h("p", {}, `${desk.address}. ${desk.hours}.`),
    h("div", { class: "keep", "aria-hidden": "true" }, bar(desk.holding_days), next && bar(next.holding_days)),
    h("p", {}, `${desk.holding_days} days here, then ${next ? `${next.holding_days} more at ${next.name}` : "to charity"}. `, h("a", { href: desk.page }, "Open its site")),
  );
}

function draw() {
  const said = $("#place").value.trim();
  const typed = said.toLowerCase();
  const rows = places.filter(({ place, desk }) => `${place} ${desk.name}`.toLowerCase().includes(typed));
  // "Bus 42" isn't on the list by name, and still has a desk.
  const covering = typed && !rows.length && deskFor(said, desks);
  if (covering) rows.push({ place: said[0].toUpperCase() + said.slice(1), desk: covering });
  const nearest = typed && !covering && spotOf(said)?.id;
  rows.push(...waiting.filter(({ spot, place }) => place.toLowerCase().includes(typed) || spot === nearest));
  $("#places").replaceChildren(
    ...rows.flatMap((row) => {
      const open = opened === row.place;
      const toggle = () => {
        opened = open ? null : row.place;
        draw();
        [...document.querySelectorAll("#places button")].find((button) => button.firstElementChild.textContent === row.place).focus();
        if (open) wholeCity();
        else showPlace(row);
      };
      const button = h("button", { type: "button", class: row.desk ? "" : "waiting", "aria-expanded": String(open), onclick: toggle }, h("b", {}, row.place), h("span", {}, row.desk?.name ?? "no desk yet"));
      return open ? [button, row.desk ? about(row.desk) : joining()] : [button];
    }),
  );
  $("#answer").textContent = rows.length ? "" : `No listed desk covers ${said} yet.`;
}

$("#place").addEventListener("input", draw);
$("#lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  $('#places [aria-expanded="false"]')?.click();
});
fillMenu($("#menu"), [
  ["The network", [["Lost Property Registry", "./"], ["Backtrack", BACKTRACK]]],
  ["Listed desks", desks.map(({ name, page }) => [name, page])],
]);
draw();
wholeCity();

await startAssistant({ greeting: "Name a bus route, a building or a café and I'll say which desk looks after things left there." });
