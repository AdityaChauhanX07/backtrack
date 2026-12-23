import { renderBoard } from "./js/board.js";
import { caseFile } from "./js/case.js";
import { renderClaims } from "./js/claims.js";
import { renderGuide, staffLink } from "./js/guide.js";
import { live } from "./js/live.js";
import { PARTNERS } from "./js/partners.js";
import { renderSeen } from "./js/seen.js";
import { startAssistant } from "./shared/assistant.js";
import { $, h } from "./shared/dom.js";

const STATUS_WORDS = {
  match: "has a possible match",
  moved: "moved it on",
  none: "has no match",
  error: "didn't answer",
  declined: "wasn't asked",
};
let announced = {};

// Screen readers hear about a desk once, when its answer changes.
function announce() {
  const { desks } = caseFile.state;
  const news = Object.keys(desks).filter((id) => STATUS_WORDS[desks[id].status] && announced[id] !== desks[id].status);
  announced = Object.fromEntries(Object.keys(desks).map((id) => [id, desks[id].status]));
  if (news.length) $("#announce").textContent = news.map((id) => `${PARTNERS[id].name} ${STATUS_WORDS[desks[id].status]}.`).join(" ");
}

// A new request for the owner's OK may be further down the page, above all on a phone.
let prompted = new Set();
function showNewPrompt() {
  const fresh = [...live.prompts.keys()].find((id) => !prompted.has(id));
  prompted = new Set(live.prompts.keys());
  if (!fresh) return;
  const row = $(`[data-desk="${fresh}"]`);
  const place = $("#next button.tagged") ? $("#next") : row;
  place?.scrollIntoView({ block: "nearest" });
}

function renderStaffMenu() {
  $("#staff-links").replaceChildren(
    ...Object.values(PARTNERS).map(({ id, name }) => {
      const link = staffLink(id, name);
      link.className = "";
      return h("li", {}, link);
    }),
  );
}

let queued = false;
function render() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    renderGuide();
    renderBoard();
    renderClaims();
    renderSeen();
    renderStaffMenu();
    announce();
    showNewPrompt();
    $("#tell-button").disabled = !live.ready || live.busy;
    $("#last-answer").textContent = live.lastAnswer;
    document.body.classList.toggle("has-case", Boolean(caseFile.state.item));
  });
}

caseFile.addEventListener("change", render);
live.addEventListener("change", render);
render();

$("#tell-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("#story").value.trim();
  if (text) live.say(text);
  else $("#story").focus();
});

const handle = $("#sheet-handle");
handle.addEventListener("click", () => {
  const open = $("#assistant").classList.toggle("open");
  handle.setAttribute("aria-expanded", String(open));
});

const assistant = await startAssistant({
  greeting: "Tell me what you lost and where you went that day. I'll work out which desks to ask, and ask them only when you say so.",
  status: $("#assistant-status"),
});
if (assistant) {
  live.say = assistant.say;
  live.ready = true;
  live.follow(assistant);
  $("#assistant-status").textContent = "";
}
render();
