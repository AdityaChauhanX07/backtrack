// Drawing part of the page again throws away the button someone just pressed. This puts
// them back on it, or beside whatever needs them next. Beside, never on: a second press of
// Enter mustn't agree to something they haven't read.

import { $ } from "../shared/dom.js";
import { live } from "./live.js";

const REGIONS = "#guide-step, #next, #tell, #claims, [data-desk]";
// Where the pressed button was, until there's something to go to.
let left = null;

const address = ({ id, dataset }) => (dataset.desk ? `[data-desk="${dataset.desk}"]` : `#${id}`);

export function waitingRegion(from = "") {
  const [site] = live.prompts.keys();
  if (!site) return null;
  const row = $(`[data-desk="${site}"]`);
  return !row || (!from.startsWith("[data-desk") && $("#next button.tagged")) ? $("#next") : row;
}

function land(element) {
  if (!element.matches("button, a")) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

export function keepFocus(draw) {
  const held = document.activeElement;
  const region = held.closest(REGIONS);
  draw();
  if (held.isConnected && !held.disabled) {
    if (held !== document.body) left = null;
  } else if (region) {
    const home = address(region);
    const same = held === region ? $(home) : [...document.querySelectorAll(`${home} :is(button:enabled, a)`)].find((control) => control.textContent === held.textContent);
    if (same) return land(same);
    left = home;
  }
  if (!left) return;
  const place = $(`${left} button:enabled`) ? $(left) : waitingRegion(left) ?? (live.busy ? null : $(left));
  if (!place) return;
  land(place);
  left = null;
}
