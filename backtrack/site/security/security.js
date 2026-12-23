import { renderMenu } from "../js/menu.js";
import { PARTNERS } from "../js/partners.js";
import { longDay } from "../js/words.js";
import { block, lettering, shadow, southWall } from "../shared/campus/draw.js";
import { DESK_SPOTS, spotAt } from "../shared/campus/places.js";
import { openStage } from "../shared/campus/stage.js";
import { wide } from "../shared/campus/string.js";
import { $, h, svg } from "../shared/dom.js";
import { wearColour } from "../shared/things.js";

const SEES = [
  ["The registry", "The places you went. Not what you lost, or who you are."],
  ["Each desk you allow", "The kind of thing, its colour and the hours. Not where else you went."],
  ["The desk you claim from", "Your answers, name and email, typed in its own window."],
  ["The AI model", "Your story and the rough matches. Not your answers, contact details or code."],
  ["Our own server", "Nothing. It only serves files."],
];
const WHO = "Who sees what";

const LODGE = spotAt("lodge");
const AT_LODGE = { x: LODGE.at[0] + 0.2, y: LODGE.at[1] };

// Where each group plays out: who's trying it, where the backpack is, and what the map shows.
// room keeps the left of a phone's screen clear for the signs that hang that way.
const SCENES = {
  "Bad desk": { from: { sign: [22.6, 9.8, 1.35], left: true }, bag: { x: 15.3, y: 6.9 }, to: { sign: [15.3, 6.9, 1.4] }, points: [[21, 10.9], [15.3, 6.9, 2], [22.6, 9.8, 1.4]] },
  Thief: { mover: { x: 13.9, y: 21.4 }, from: { sign: [13.9, 21.4, 1.4] }, bag: AT_LODGE, to: { sign: LODGE.sign }, points: [[13, 21.7], [9.9, 22.2, 2.4], [15, 20]] },
  "Break-in": { mover: { x: 8.6, y: 26 }, from: { sign: [8.6, 26, 1.4], left: true }, bag: AT_LODGE, to: LODGE, points: [[8.6, 26], [12, 21.7], [9.9, 22.2, 2.4]], room: 130 },
};

const { ran_at: ranAt, groups } = await (await fetch("results.json")).json();
const stage = openStage($("#stage"), { panel: $("#sheet") });

function rogueDesk() {
  const [x0, y0, x1, y1, height] = [21.1, 8.9, 24, 10.9, 1.35];
  return svg(
    "g",
    { class: "landmark" },
    shadow(x0, y0, x1, y1, height),
    block(x0, y0, x1, y1, height, 0, ["rogue", "rogue", "rogue"]),
    southWall(y1, 21.4, 22.3, 0.2, 0.75, "rogue-sign"),
    southWall(y1, 22.8, 23.4, 0, 0.8, "rogue-sign"),
    lettering("south", [21.35, y1, 0.92], "LOST & FOUND", 0.32, { "font-weight": 700, class: "m-rogue-sign" }),
  );
}

const rows = (list) => h("dl", { class: "log" }, list.map(([name, text]) => h("div", {}, h("dt", {}, name), h("dd", {}, text))));
const verdict = (passed) => h("span", { class: passed ? "" : "failed" }, passed ? "held" : "failed");

function wholeCampus(note) {
  const spots = Object.entries(DESK_SPOTS).map(([id, spot]) => [id, spotAt(spot)]);
  for (const [id, spot] of spots) stage.sign(id, spot, PARTNERS[id].short_name, { note: wide.matches ? note?.(id) : "", left: spot.left || (id === "transit" && !wide.matches) });
  stage.look(spots.flatMap(([, { at, sign }]) => [at, sign]), { side: wide.matches ? 2 : 1, above: wide.matches ? 3 : 4, left: wide.matches ? 0 : 60 });
}

function showTries({ title, how, tests }) {
  const { mover, from, bag, to, points, room = 0 } = SCENES[title];
  stage.show({ mover: mover ?? null });
  stage.hold({ kind: "backpack", colour: "navy" }, bag, wide.matches ? 66 : 48);
  if (title === "Bad desk") stage.setExtras(rogueDesk());
  stage.look(points, { most: 58, side: wide.matches || room ? 2.4 : 4.4, above: 2.4, left: wide.matches ? 0 : room });
  const list = h("div", { class: "list" });

  function open(chosen) {
    list.replaceChildren(
      ...tests.flatMap((test) => [
        h("button", { type: "button", "aria-expanded": String(test === chosen), onclick: () => { open(test); list.querySelector('[aria-expanded="true"]').focus(); } }, h("b", {}, test.tries), verdict(test.passed)),
        test === chosen && h("p", { class: "more" }, `${test.instead}.`),
      ].filter(Boolean)),
    );
    stage.sign("tries", from, chosen.tries, { look: "long" });
    stage.sign("instead", to, chosen.instead, { look: "yes long" });
  }
  open(tests[0]);
  return [h("p", { class: "lead" }, how), list];
}

function show(title) {
  for (const tab of $("#tabs").children) tab.setAttribute("aria-pressed", String(tab.textContent === title));
  stage.clearSigns();
  stage.setExtras();
  stage.show({ mover: null, token: null });
  const group = groups.find((one) => one.title === title);
  if (title in SCENES) return $("#view").replaceChildren(...showTries(group));
  if (group) {
    const passes = (id) => (group.tests.find(({ site }) => site === id).passed ? "passes" : "fails");
    wholeCampus(passes);
    return $("#view").replaceChildren(h("p", { class: "lead" }, group.how), rows(group.tests.map(({ name, passed }) => [name, passed ? "Pass" : "Fail"])));
  }
  wholeCampus();
  $("#view").replaceChildren(rows(SEES));
}

renderMenu();
wearColour("navy");
const tests = groups.flatMap((group) => group.tests);
const held = tests.filter(({ passed }) => passed).length;
$("#summary").textContent = `${held === tests.length ? "All" : `${held} of`} ${tests.length} checks held on ${longDay(ranAt)}.`;
$("#tabs").append(...[...groups.map(({ title }) => title), WHO].map((title) => h("button", { type: "button", onclick: () => show(title) }, title)));
show(groups[0].title);
