// Shelves of things behind a sheet. One of them can be tied to the sheet's tag.

import { stringTo, wide } from "./campus/string.js";
import { h, svg } from "./dom.js";

export function openShelf(root, panel) {
  const string = svg("path");
  root.after(svg("svg", { class: "cord", "aria-hidden": "true" }, string));
  let stock = [];
  let room = { cell: 90, shelf: 110 };
  let tied = null;

  function drawString() {
    const thing = tied?.isConnected && tied.querySelector("svg").getBoundingClientRect();
    string.setAttribute("d", thing ? stringTo(panel, [thing.x + thing.width / 2, thing.y + thing.height * 0.07]) : "");
  }

  // Sets the things out evenly, on as many shelves as fit. On a phone those end where the
  // sheet begins.
  function setOut() {
    root.style.bottom = wide.matches ? "" : `${panel.offsetHeight}px`;
    const across = Math.max(1, Math.floor(root.clientWidth / room.cell));
    const down = Math.min(Math.floor(root.clientHeight / room.shelf), Math.ceil(stock.length / 3));
    const rows = Math.max(1, Math.ceil(stock.length / across), down);
    if (rows !== root.childElementCount || stock.some((thing) => !thing.isConnected)) {
      const each = Math.ceil(stock.length / rows);
      const focused = stock.find((thing) => thing === document.activeElement);
      root.replaceChildren(...Array.from({ length: rows }, (_, row) => h("div", {}, stock.slice(row * each, (row + 1) * each))));
      focused?.focus({ preventScroll: true });
    }
    tied?.scrollIntoView({ block: "nearest" });
    drawString();
  }
  const observer = new ResizeObserver(setOut);
  observer.observe(root);
  observer.observe(panel);
  root.addEventListener("scroll", drawString);

  return {
    // cell and shelf are the least width and height one thing needs. The string runs to the
    // tied one, if any.
    fill(things, { cell, shelf, to = null }) {
      stock = things;
      room = { cell, shelf };
      tied = to;
      root.style.setProperty("--shelf", `${shelf}px`);
      setOut();
    },
  };
}
