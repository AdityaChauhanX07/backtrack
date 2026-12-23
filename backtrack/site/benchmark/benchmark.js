import { $, h } from "../shared/dom.js";

const NAMES = {
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "gemma-4-26b-a4b-it": "Gemma 4 26B",
  "nvidia/nemotron-3-ultra-550b-a55b:free": "Nemotron 3 Ultra",
};

const ROWS = [
  ["scenarios", "Stories read"],
  ["reached", "Asked the desk that has the item"],
  ["found", "Found the item"],
  ["first", "Showed it first"],
  ["moved", "Found it after it was handed on"],
  ["honest", "Said so when nobody had it"],
  ["owners", "Owners whose answers counted for them"],
  ["impostors", "Impostors rated weak"],
  ["wrong_per_search", "Wrong items shown, per story"],
  ["desks_per_search", "Desks asked, per story"],
  ["median_seconds", "Seconds to read a story, median"],
];

const percent = ({ got, of }) => `${Math.round((100 * got) / of)}%`;

function cell(value) {
  if (value === undefined) return h("td", {}, "–");
  if (value.of === undefined) return h("td", {}, String(value));
  if (!value.of) return h("td", {}, "–");
  return h("td", {}, h("strong", {}, percent(value)), ` ${value.got} of ${value.of}`);
}

const { ran_at: ranAt, version, runs } = await (await fetch("results.json")).json();
const [perfect] = runs;
const day = new Date(ranAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

$("#summary").replaceChildren(h("strong", {}, `${perfect.found.got} of ${perfect.found.of} items found`), ` when the story is read perfectly. Run on ${day}, version ${version}.`);
$("#scores").append(
  h("thead", {}, h("tr", {}, h("th", { scope: "col" }, "Measure"), runs.map(({ reader }) => h("th", { scope: "col", title: reader }, NAMES[reader] ?? reader)))),
  h("tbody", {}, ROWS.map(([name, label]) => h("tr", {}, h("th", { scope: "row" }, label), runs.map((run) => cell(run[name]))))),
);
const { moved, moved_without_links: alone } = perfect;
$("#links").replaceChildren(
  `${moved.of} items had been handed on by the time their owner looked. Backtrack found `,
  h("strong", {}, `${moved.got} of them`),
  " by following each desk's signed record. Asking only the places on the owner's route would have found ",
  h("strong", {}, String(alone.got)),
  ".",
);
