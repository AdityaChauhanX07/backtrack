import { renderMenu } from "../js/menu.js";
import { PARTNERS } from "../js/partners.js";
import { longDay } from "../js/words.js";
import { wide } from "../shared/campus/string.js";
import { $, h } from "../shared/dom.js";
import { openShelf } from "../shared/shelf.js";
import { drawThing } from "../shared/things.js";

const READERS = {
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemma-4-26b-a4b-it": "Gemma 4 26B",
  "nvidia/nemotron-3-ultra-550b-a55b:free": "Nemotron 3 Ultra",
  "Perfect reading": "No AI, a perfect reading",
};
const SUMS = [["owners", "Real owners matched"], ["impostors", "Wrong claims caught"], ["honest", "Never handed in, and we said so"]];
const MORE = [
  ["first", "Showed it first"],
  ["wrong_per_search", "Wrong things shown, per story"],
  ["desks_per_search", "Desks asked, per story"],
  ["median_seconds", "Seconds to read a story"],
];

const { ran_at: ranAt, version, runs, things } = await (await fetch("results.json")).json();
const shelf = openShelf($("#shelf"), $("#sheet"));
const buttons = new Map();
let run = runs.find(({ reader }) => reader === "gemini-3.5-flash-lite") ?? runs[0];
let chosen = "moved-01";

const shown = () => things.filter(({ id }) => id in run.fates);
const found = ({ id }) => run.fates[id] === "found" || (run.fates[id] === "linked" && $("#follow").checked);
const a = (kind) => `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`;

function why({ id, kind, desk }) {
  if (run.fates[id] === "linked") return `It had moved on from ${PARTNERS[desk].short_name}`;
  const took = run.taken_for?.[id];
  if (!took) return "The AI couldn't make sense of the story";
  return took === kind ? "The AI got part of the story wrong" : `The AI looked for ${a(took)}. It was ${a(kind)}.`;
}

const rows = (list) => list.map(([name, text]) => h("div", {}, h("dt", {}, name), h("dd", {}, text)));

function draw(thing) {
  const on = thing.id === chosen;
  const button = buttons.get(thing.id);
  button.setAttribute("aria-pressed", String(on));
  button.replaceChildren(drawThing(thing.kind, thing.colour, wide.matches ? 84 : 36, { quiet: !on }));
}

function tell() {
  const thing = things.find(({ id }) => id === chosen);
  const { story, desk, moved } = thing;
  const where = PARTNERS[moved ? "security" : desk].name;
  $("#one").replaceChildren(
    h("p", { class: "quote" }, `“${story}”`),
    h("dl", { class: "log" }, rows(found(thing) ? [["Found at", where], ...(moved ? [["Moved from", PARTNERS[desk].name]] : [])] : [["Not found", why(thing)]])),
  );
}

function count() {
  const list = shown();
  $("#score").textContent = `${list.filter(found).length} of ${list.length} lost things found`;
  for (const thing of list) {
    const button = buttons.get(thing.id);
    button.classList.toggle("missed", !found(thing));
    button.setAttribute("aria-label", `${thing.colour} ${thing.kind}, ${found(thing) ? "found" : "not found"}`);
  }
}

function choose(id) {
  const before = things.find((thing) => thing.id === chosen);
  chosen = id;
  draw(before);
  draw(things.find((thing) => thing.id === id));
  tell();
}

function stock() {
  const list = shown();
  if (!list.some(({ id }) => id === chosen)) chosen = list[0].id;
  buttons.clear();
  for (const thing of list) {
    buttons.set(thing.id, h("button", { type: "button", onclick: () => choose(thing.id) }));
    draw(thing);
  }
  const sum = ({ got, of }) => `${got} of ${of}`;
  $("#sums").replaceChildren(...rows(SUMS.map(([name, label]) => [label, sum(run[name])])));
  $("#more").replaceChildren(...rows(MORE.filter(([name]) => name in run).map(([name, label]) => [label, run[name].of ? sum(run[name]) : String(run[name])])));
  count();
  tell();
  shelf.fill([...buttons.values()], wide.matches ? { cell: 72, shelf: 128 } : { cell: 44, shelf: 46 });
}

renderMenu();
$("#reader").append(
  ...Object.entries(READERS)
    .map(([reader, name]) => [runs.find((one) => one.reader === reader), name])
    .filter(([one]) => one)
    .map(([one, name]) => h("option", { value: one.reader, selected: one === run }, one.scenarios < 60 ? `${name}, ${one.scenarios} stories so far` : name)),
);
$("#reader").addEventListener("change", ({ target }) => {
  run = runs.find(({ reader }) => reader === target.value);
  stock();
});
$("#follow").addEventListener("change", () => {
  count();
  tell();
});
wide.addEventListener("change", stock);
$("#ran").textContent = `Run on ${longDay(ranAt)}, version ${version}.`;
stock();
