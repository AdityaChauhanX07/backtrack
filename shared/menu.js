import { h } from "./dom.js";

const LOOKS = { auto: "Auto", day: "Day", night: "Night" };

// groups is [heading, links], and a link is [name, address] or an element of its own.
export function fillMenu(menu, groups) {
  const chosen = document.documentElement.dataset.lookChoice;
  menu.replaceChildren(
    ...groups.map(([heading, links]) => [
      h("h2", {}, heading),
      h("ul", {}, links.map((link) => h("li", {}, Array.isArray(link) ? menuLink(link) : link))),
    ]).flat(),
    h(
      "fieldset",
      { class: "looks" },
      h("legend", {}, "Look"),
      Object.entries(LOOKS).map(([value, name]) => h("label", {}, h("input", { type: "radio", name: "look", value, checked: value === chosen }), name)),
    ),
  );
}

function menuLink([name, address]) {
  const here = new URL(address, location).pathname === location.pathname && new URL(address, location).origin === location.origin;
  return h("a", { href: address, "aria-current": here ? "page" : undefined }, name);
}
