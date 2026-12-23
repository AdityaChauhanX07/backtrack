import { deskFor, loadDesks } from "./js/find.js";
import { SHORT_NAMES } from "./js/short-names.js";
import { startAssistant } from "./shared/assistant.js";
import { DESK_SPOTS, placeStops, spotAt } from "./shared/campus/places.js";
import { openStage } from "./shared/campus/stage.js";
import { wide } from "./shared/campus/string.js";
import { $, h } from "./shared/dom.js";
import { fillMenu } from "./shared/menu.js";

const BACKTRACK = "@backtrack_origin@/";
const desks = await loadDesks();
const stage = openStage($("#stage"), { panel: $("#sheet") });
const deskSpot = ({ id }) => spotAt(DESK_SPOTS[id]);
const places = desks.flatMap((desk) => desk.covers.map((place) => ({ place, desk }))).sort((a, b) => a.place.localeCompare(b.place));
let opened = null;

function wholeCampus() {
  const spots = desks.map(deskSpot);
  stage.clearSigns();
  desks.forEach(({ id, holding_days: days }, index) => {
    // On a phone the station's sign would hang behind the Assistant button.
    const left = spots[index].left || (id === "transit" && !wide.matches);
    stage.sign(id, spots[index], SHORT_NAMES[id], { left, note: wide.matches ? `keeps things ${days} days` : "" });
  });
  stage.look(spots.flatMap(({ at, sign }) => [at, sign]), { side: wide.matches ? 2 : 1, above: wide.matches ? 3 : 4, left: wide.matches ? 0 : 60 });
}

// Somewhere the map doesn't draw is shown at the desk that covers it.
function showPlace({ place, desk }) {
  const [found] = placeStops([{ place }]);
  const { sign, at, left } = found.id === "meadow" ? deskSpot(desk) : found;
  stage.clearSigns();
  const name = SHORT_NAMES[desk.id];
  stage.sign("place", { sign, left }, place, { note: name === place ? "" : `goes to ${name}`, look: "yes" });
  stage.look([at, sign], { most: 54, side: 3, above: 2.4, left: left ? 90 : 0 });
}

const LONGEST = 63;
const bar = (days) => h("i", { style: `width: ${(days / LONGEST) * 100}%` });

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
  $("#places").replaceChildren(
    ...rows.flatMap((row) => {
      const open = opened === row.place;
      const toggle = () => {
        opened = open ? null : row.place;
        draw();
        [...document.querySelectorAll("#places button")].find((button) => button.firstElementChild.textContent === row.place).focus();
        if (open) wholeCampus();
        else showPlace(row);
      };
      const button = h("button", { type: "button", "aria-expanded": String(open), onclick: toggle }, h("b", {}, row.place), h("span", {}, row.desk.name));
      return open ? [button, about(row.desk)] : [button];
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
wholeCampus();

await startAssistant({ greeting: "Name a bus route, a building or a café and I'll say which desk looks after things left there." });
