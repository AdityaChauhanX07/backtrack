import { caseFile } from "./js/case.js";
import { live } from "./js/live.js";
import { renderMenu } from "./js/menu.js";
import { PARTNERS, REGISTRY } from "./js/partners.js";
import { renderScene } from "./js/scene.js";
import { renderSeen } from "./js/seen.js";
import { renderSheet } from "./js/sheet.js";
import { currentStep } from "./js/steps.js";
import { THINGS, story } from "./js/story.js";
import { startAssistant } from "./shared/assistant.js";
import { $, h } from "./shared/dom.js";
import { drawThing, wearColour } from "./shared/things.js";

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

const box = $("#story");
const mayTell = () => live.ready && !live.doing && box.value.trim() !== "";
const checkButton = () => {
  $("#tell-button").disabled = !mayTell();
};

let picked = null;
function renderThings() {
  $("#things").replaceChildren(
    ...THINGS.map((thing) => {
      const { kind, colour } = thing;
      const pick = () => {
        picked = thing;
        box.value = story(thing);
        wearColour(colour);
        renderThings();
        checkButton();
        $('#things [aria-pressed="true"]').focus();
      };
      return h("button", { type: "button", "aria-pressed": String(thing === picked), onclick: pick }, drawThing(kind, colour, 66, { quiet: thing !== picked }), kind[0].toUpperCase() + kind.slice(1));
    }),
  );
}

// A new search doesn't lose an earlier claim, or its pickup code.
function renderEarlier() {
  $("#earlier").replaceChildren(
    ...caseFile.state.claims.map(({ claim_ref: ref, desk }) =>
      h("button", { class: "link", type: "button", onclick: () => caseFile.update({ claim: ref }) }, `Your claim at ${PARTNERS[desk].short_name}`),
    ),
  );
}

let step = null;
// The step the agents set out from. If they end up on it again, or stop before the registry
// has answered, their words say why.
let setOut = null;
let reply = "";
let queued = false;

function render() {
  if (queued) return;
  queued = true;
  requestAnimationFrame(() => {
    queued = false;
    const before = step;
    step = currentStep();
    if (live.doing) {
      setOut ??= before;
      reply = "";
    } else if (setOut) {
      reply = live.broke || setOut === step || step === "places" ? live.lastAnswer : "";
      setOut = null;
    } else if (step !== before) {
      reply = "";
    }
    renderSheet(step, reply);
    renderScene(step);
    renderMenu();
    renderSeen();
    renderEarlier();
    checkButton();
    announce();
  });
}

$("#tell").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!mayTell()) return;
  // The story on the page is the only one, so the last one's search ends here.
  if (caseFile.state.item) caseFile.start(null, null, []);
  live.send("story", box.value.trim());
});
box.addEventListener("input", () => {
  if (picked && box.value !== story(picked)) {
    picked = null;
    renderThings();
  }
  checkButton();
});
$("#assistant").addEventListener("toggle", ({ newState }) => {
  if (newState !== "open") return;
  $("#ns-msgs")?.scrollTo(0, $("#ns-msgs").scrollHeight);
  $("#ns-input")?.focus();
});

caseFile.addEventListener("change", render);
live.addEventListener("change", render);
renderThings();
render();

const assistant = await startAssistant({
  greeting: "Tell me what you lost and where you went that day. I'll work out which desks to ask, and ask them only when you say so.",
});
$("#assistant-status").textContent = assistant?.engine.mockLLM === false ? "with your AI key" : "";
if (assistant) {
  live.say = assistant.say;
  live.ready = true;
  live.follow(assistant);
} else {
  reply = "The assistant couldn't load, and it does the searching. Reload the page to try again.";
}
render();
