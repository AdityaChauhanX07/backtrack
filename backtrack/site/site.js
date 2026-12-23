import { renderBoard } from "./js/board.js";
import { caseFile } from "./js/case.js";
import { renderClaims } from "./js/claims.js";
import { keepFocus, waitingRegion } from "./js/focus.js";
import { renderGuide, staffLink } from "./js/guide.js";
import { live } from "./js/live.js";
import { PARTNERS, REGISTRY } from "./js/partners.js";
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
let announced = new Set();

// Screen readers hear each piece of news once: an answer, or a site that needs an OK.
function announce() {
  const { desks } = caseFile.state;
  const lines = [
    ...Object.keys(desks)
      .filter((id) => STATUS_WORDS[desks[id].status])
      .map((id) => `${PARTNERS[id].name} ${STATUS_WORDS[desks[id].status]}.`),
    ...[...live.prompts].map(([id, { kind }]) => {
      const { name } = PARTNERS[id] ?? REGISTRY;
      return kind === "window" ? `${name} is ready to open its window.` : `${name} needs your OK.`;
    }),
  ];
  const news = lines.filter((line) => !announced.has(line));
  announced = new Set(lines);
  if (news.length) $("#announce").textContent = news.join(" ");
}

// A new request for the owner's OK may be further down the page, above all on a phone.
let prompted = new Set();
function showNewPrompt() {
  const fresh = [...live.prompts.keys()].some((id) => !prompted.has(id));
  prompted = new Set(live.prompts.keys());
  if (fresh) waitingRegion()?.scrollIntoView({ block: "nearest" });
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
    keepFocus(() => {
      renderGuide();
      renderBoard();
      renderClaims();
      renderSeen();
      renderStaffMenu();
      $("#tell-button").disabled = !live.ready || live.busy;
    });
    announce();
    showNewPrompt();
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
