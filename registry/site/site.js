import { deskFor, loadDesks } from "./js/find.js";
import { startAssistant } from "./shared/assistant.js";
import { $, h } from "./shared/dom.js";

function deskRow(desk, desks) {
  const next = desks.find(({ desk: url }) => url === desk.transfers_to);
  return h(
    "li",
    { id: desk.id },
    h("h3", {}, h("a", { href: desk.page }, desk.name)),
    h("div", { class: "covers" }, h("p", {}, desk.covers.join(", ")), h("p", { class: "ref" }, desk.desk)),
    h("p", { class: "keeps" }, `Keeps items ${desk.holding_days} days.`, " ", next ? h("a", { href: `#${next.id}` }, `Then ${next.name}.`) : "Then charity."),
  );
}

const desks = await loadDesks();
$("#desks").append(...desks.map((desk) => deskRow(desk, desks)));

$("#lookup").addEventListener("submit", (event) => {
  event.preventDefault();
  const place = $("#place").value.trim();
  if (!place) return $("#place").focus();
  const desk = deskFor(place, desks);
  $("#answer").replaceChildren(
    ...(desk
      ? [`${place} is covered by `, h("a", { href: desk.page }, desk.name), `. It keeps items ${desk.holding_days} days.`]
      : [`No listed desk covers ${place} yet.`]),
  );
});

await startAssistant({ greeting: "Name a bus route, a building or a café and I'll say which desk looks after things left there." });
