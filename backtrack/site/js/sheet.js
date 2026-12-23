// What the tag says at each step, and the one thing to do next.

import { $, h } from "../shared/dom.js";
import { drawThing } from "../shared/things.js";
import { caseFile } from "./case.js";
import { live } from "./live.js";
import { staffLink } from "./menu.js";
import { PARTNERS } from "./partners.js";
import { REQUESTS, prepareSearch } from "./plan.js";
import { glide, lastHadAt, signDesks } from "./scene.js";
import { heldAt, movedFrom, sender } from "./steps.js";
import { THINGS } from "./story.js";
import { sayDay, sayMoment } from "./olpk/when.js";
import { both, capital, count, longDay, shortName, thingName } from "./words.js";

const heading = (text) => h("h2", {}, text);
const lead = (...text) => h("p", { class: "lead" }, text);
const told = (...text) => h("p", { class: "told" }, text);
const links = (...all) => h("div", { class: "links" }, all);
const link = (text, onclick, more) => h("button", { class: "link", type: "button", onclick, ...more }, text);

const go = (text, note, onclick, { disabled = Boolean(live.doing), second } = {}) =>
  h("button", { class: second ? "go second" : "go", type: "button", disabled, onclick }, h("span", {}, text), note && h("small", {}, note));

const log = (rows) =>
  h("dl", { class: "log" }, rows.filter(Boolean).map(([term, detail, { look, desk } = {}]) => h("div", { "data-desk": desk }, h("dt", {}, term), h("dd", { class: look }, detail))));

const short = (id) => PARTNERS[id].short_name;
const deskPage = (id, hash = "") => `${new URL(PARTNERS[id].url).origin}/${hash}`;

function startAgain() {
  caseFile.start(null, null, []);
  $("#ns-newchat")?.click();
  $("#story").value = "";
  live.visit(null);
}

// Asks for one desk's attention. The button already says which desk and what for.
const askDesk = (step, id, message) => live.send(step, message, { desks: [id], request: REQUESTS[step] });

function sendSearch({ ask, request }) {
  live.send("search", "Search these desks.", { desks: ask.map(({ id }) => id), request });
}

const PROOFS = {
  signed: "Signature checked",
  bad: "The signature on this record doesn't check out. Call the desk before you rely on it.",
  unchecked: "The record's signature couldn't be checked just now.",
};

function answerRow(id) {
  const { desks, reports } = caseFile.state;
  const { status, candidates = [], note, proof } = desks[id] ?? {};
  const row = (detail, look) => [short(id), detail, { look, desk: id }];
  if (live.asking.has(id) || (live.doing === "search" && !status && caseFile.search().stops.some(({ desk }) => desk?.id === id))) return row("Asking", "waiting");
  switch (status) {
    case "match":
      return row("Has one like it", "hit");
    case "moved": {
      const [{ moved_to: next, moved_on: when }] = candidates;
      return row([`Passed on to ${next ? short(next) : "another desk"}${when ? `, ${sayDay(when)}` : ""}. `, proof && h("span", { class: "proof" }, PROOFS[proof])], "hit");
    }
    case "none":
      if (reports.some(({ desk }) => desk === id)) return row("Not here. Your report is with them.");
      return row(["Not here", !live.doing && link("Leave a report", () => askDesk("report", id, `Leave a lost report at ${PARTNERS[id].name}.`))]);
    case "replied":
      return row("Answered");
    case "error":
      return row(note ?? "Didn't answer");
    default:
      return row("Not asked", "waiting");
  }
}

const desksOnRoute = () => [...new Map(caseFile.state.stops.filter(({ desk }) => desk).map(({ desk }) => [desk.id, desk])).values()];
const answerRows = () => {
  const ids = new Set([...desksOnRoute().map(({ id }) => id), ...Object.keys(caseFile.state.desks), ...live.asking]);
  ids.delete("registry");
  return log([...ids].map(answerRow));
};

// "found Mon 14 Dec, afternoon", from the desk's own summary.
const foundOn = (summary) => capital(summary.match(/found (.+)$/)?.[1] ?? summary);

function trail(id, summary) {
  const from = movedFrom();
  const { desks, day } = caseFile.state;
  const [moved] = from ? desks[from].candidates : [];
  return [
    day && ["Lost", longDay(day)],
    moved?.moved_to === id
      ? ["Handed in", `${short(from)}, ${foundOn(moved.summary)}`]
      : ["Handed in", foundOn(summary)],
    moved?.moved_to === id && ["Moved", [moved.moved_on ? `${longDay(moved.moved_on)}. ` : "", h("span", { class: "proof" }, PROOFS[desks[from].proof] ?? "Checking the signature")], { desk: from }],
  ];
}

const claimIt = ({ desk, item_ref: ref }) => {
  caseFile.update({ chosen: ref });
  askDesk("claim", desk, `I'd like to claim the ${thingName(caseFile.state.item)} at ${PARTNERS[desk].name}.`);
};

function sampleAnswers() {
  const { kind, colour } = caseFile.state.item ?? {};
  const { answers } = THINGS.find((thing) => thing.kind === kind && thing.colour === colour) ?? {};
  return answers && told("In this demo you're Asha. She'd say: ", h("b", {}, answers), ".");
}

const searchAgain = () => link("Change where I last had it", () => live.visit("ask"));

function claimViews({ desk, claim_ref: ref, summary, slot, code, address }) {
  const { name } = PARTNERS[desk];
  const facts = (...more) => log([...(summary ? [["Item", summary]] : []), ["Desk", name, { desk }], ["Claim", h("span", { class: "ref" }, ref)], ...more]);
  const news = (more) => go("Check for news", `asks ${short(desk)}`, () => askDesk("status", desk, `Any update on my claim at ${name}?`), more);
  return {
    waiting: () => [
      heading("A person is checking your answers"),
      facts(),
      staffLink(desk, "Be the desk staff", { note: "decide this claim" }),
      news({ second: true }),
    ],
    evidence: () => [
      heading("They want one more detail"),
      facts(),
      h("a", { class: "go", href: deskPage(desk, "#claim"), target: "_blank", rel: "noopener" }, h("span", {}, "Add it on their page"), h("small", {}, "have your claim number ready")),
      news({ second: true }),
    ],
    refused: () => [
      heading("They couldn't match it to you"),
      lead("You can still bring proof to the desk in person."),
      facts(),
      h("a", { class: "go", href: deskPage(desk), target: "_blank", rel: "noopener" }, h("span", {}, "See where they are"), h("small", {}, "and when they're open")),
      links(link("Lose something else", startAgain)),
    ],
    expired: () => [
      heading("This claim waited too long and closed"),
      facts(),
      go("Search again", null, () => caseFile.update({ claim: null, desks: {} })),
      links(link("Lose something else", startAgain)),
    ],
    approved: () => [
      heading("It's yours. When will you come?"),
      facts(),
      go("Choose a time", "in their window", () => askDesk("pickup", desk, `Book a pickup at ${name}.`)),
    ],
    booked: () => [
      heading("Say this code at the desk"),
      code && h("p", { class: "code" }, h("span", { class: "ref" }, code)),
      log([["Collect", slot && sayMoment(slot)], ["Where", address ?? name, { desk }], ["Bring", "Photo ID"]].filter(([, detail]) => detail)),
      staffLink(desk, "Hand it over as staff", { note: "the last step" }),
      links(link("Lose something else", startAgain)),
    ],
    collected: () => [heading("It's back with you"), facts(), go("Lose something else", null, startAgain)],
  };
}

const views = {
  reading: () => [heading("Reading your story"), lead("Working out what you lost, the day, and everywhere you went.")],

  day: () => [
    h("h2", { class: "visually-hidden" }, "Retracing your day"),
    h("div", { class: "clock" }, h("b", { id: "time" }), h("span", { id: "where" }, "On the way"), link("Skip", () => caseFile.update({ retraced: true }))),
  ],

  places() {
    const { item, day, stops } = caseFile.state;
    const setTime = (index) => (event) =>
      caseFile.update({ stops: stops.map((stop, n) => (n === index ? { ...stop, from: event.target.value || null } : stop)) });
    const waiting = live.prompts.has("registry");
    const asking = live.asking.has("registry") || (live.sent === "registry" && !waiting);
    const ask = () => (waiting ? live.answer("registry", "allow") : live.askRegistry());
    const back = () => {
      live.answer("registry", "decline");
      live.visit("tell");
    };
    return [
      heading("Is this your day?"),
      lead(`${capital(thingName(item))}, lost ${longDay(day)}`),
      h(
        "ol",
        { class: "stops" },
        stops.map(({ place, from }, index) =>
          h("li", { class: "stop" }, from ? h("span", { class: "time" }, from) : h("input", { class: "time", type: "time", "aria-label": `When were you at ${place}?`, onchange: setTime(index) }), h("span", { class: "place" }, place)),
        ),
      ),
      told("The registry knows which desk looks after each place. It hears these places, and nothing about you or what you lost."),
      go(asking ? "Asking the registry" : "Ask the registry", !asking && "who looks after them", ask, { disabled: asking || (live.busy && !waiting) }),
      links(link("Change my story", back, { disabled: asking })),
    ];
  },

  ask() {
    const { item, stops } = caseFile.state;
    const desks = desksOnRoute();
    const uncovered = [...new Set(stops.filter(({ desk }) => !desk).map(({ place }) => place))];
    const missing = uncovered.length > 0 && told(`No listed desk covers ${both(uncovered)}.`);
    const change = links(link("Change my story", () => live.visit("tell")));
    if (!desks.length) return [heading("No desk covers these places"), lead("The registry only knows desks that have joined it. Try the places on the map."), change];

    // What's here is the owner's until they press Ask, so nothing is saved while they drag.
    let { last } = caseFile.state;
    const ticked = new Set(desks.map(({ id }) => id).filter((id) => !caseFile.state.skip.includes(id)));
    const boxes = desks.map(({ id }) => h("input", { type: "checkbox", value: id, onchange: ({ target }) => (target.checked ? ticked.add(id) : ticked.delete(id), show(last)) }));
    const names = stops.map(({ place, from }) => h("div", {}, shortName(place), h("span", {}, from ?? "")));
    const words = h("b", {});
    const next = h("small", {});
    const button = h("button", { class: "go", type: "button", onclick: ask }, h("span", {}, "Ask"), next);
    const slider = h("input", { class: "drag", id: "last", type: "range", min: "0", max: String(stops.length - 1), step: "0.02", "aria-label": "Where you last had it" });

    const skipped = () => desks.map(({ id }) => id).filter((id) => !ticked.has(id));
    // Answers about another part of the day don't count for this one.
    const plan = () => prepareSearch(caseFile.search({ last, skip: skipped() }), last === caseFile.state.last ? caseFile.answered() : []);
    function ask() {
      const search = plan();
      caseFile.update({ skip: skipped(), last, ...(!search.keep.length && { desks: {} }) });
      sendSearch(search);
    }
    function show(at) {
      const { ask: first, later, request } = plan();
      for (const box of boxes) box.checked = ticked.has(box.value);
      names.forEach((name, index) => name.classList.toggle("past", index < at - 0.5));
      slider.setAttribute("aria-valuetext", [stops[last].place, stops[last].from].filter(Boolean).join(", "));
      words.textContent = `“${request}”`;
      next.textContent = first.length ? `${count(first.length, "desk")}${later.length ? `, then ${later.length} more` : ""}` : "tick a desk";
      button.disabled = !first.length || Boolean(live.doing);
      lastHadAt(at);
      signDesks([...ticked]);
    }
    // Desks from before that point can't have it, so they come unticked.
    function moveTo(stop) {
      if (stop === last) return;
      last = stop;
      ticked.clear();
      for (const { desk } of stops.slice(last)) if (desk) ticked.add(desk.id);
    }
    slider.addEventListener("input", () => {
      moveTo(Math.round(slider.value));
      show(Number(slider.value));
    });
    slider.addEventListener("change", () => {
      glide(Number(slider.value), last, (at) => {
        slider.value = at;
        show(at);
      });
    });
    slider.addEventListener("keydown", (event) => {
      const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
      if (!by) return;
      event.preventDefault();
      moveTo(Math.max(0, Math.min(stops.length - 1, last + by)));
      slider.value = last;
      show(last);
    });

    slider.value = last;
    const picture = drawThing(item.said, item.colour, 100);
    picture.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    slider.style.setProperty("--thing", `url("data:image/svg+xml,${encodeURIComponent(picture.outerHTML).replaceAll("'", "%27")}")`);
    slider.style.setProperty("--stops", stops.length);
    requestAnimationFrame(() => show(last));
    return [
      heading(stops.length > 1 ? "Where did you last have it?" : "Shall we ask them?"),
      stops.length > 1 && h("div", { class: "dayrow", style: `--stops: ${stops.length}`, "aria-hidden": "true" }, names),
      stops.length > 1 && slider,
      h("div", { class: "desks" }, desks.map(({ id }, index) => h("label", {}, boxes[index], h("span", {}, short(id))))),
      told("They're each told: ", words),
      missing,
      button,
    ];
  },

  asking() {
    return [heading("Asking the desks"), answerRows()];
  },

  permission() {
    const [id] = live.prompts.keys();
    const { name, short_name: brief } = PARTNERS[id];
    const from = caseFile.state.stops.some(({ desk }) => desk?.id === id) ? null : sender(id);
    const { holding_days: days } = desksOnRoute().find((desk) => desk.id === from) ?? {};
    return [
      heading(from ? `${brief} may have it now` : `OK to ask ${brief}?`),
      from && lead(`${short(from)} keeps things ${days} days, then passes them on.`),
      from && answerRows(),
      told(`${name} would be told: `, h("b", {}, `“${live.words(id)}”`)),
      go(`Ask ${brief}`, from && "too", () => live.answer(id, "allow"), { disabled: false }),
      links(link("Don't ask them", () => live.answer(id, "decline"))),
    ];
  },

  window() {
    const [id] = live.prompts.keys();
    const doing = live.doing;
    const brief = short(id);
    const titles = { pickup: "Choose a time in their window", report: `Leave your report with ${brief}` };
    return [
      heading(titles[doing] ?? `${brief} has a few questions`),
      lead(`${PARTNERS[id].name} opens its own window for this. What you type there stays with them.`),
      doing === "claim" && sampleAnswers(),
      go("Open their window", null, () => live.answer(id, "open"), { disabled: false }),
      links(link("Not now", () => live.answer(id, "cancel"))),
    ];
  },

  typing() {
    if (!live.opened) return [heading("Asking for their form"), lead("The desk is getting its window ready.")];
    return [heading("Carry on in their window"), lead(`Come back here once you've sent it to ${short(live.opened)}.`), live.doing === "claim" && sampleAnswers()];
  },

  moving() {
    return [heading("It was moved"), answerRows(), links(link("Skip", () => caseFile.update({ followed: true })))];
  },

  found() {
    const held = caseFile.claimable();
    const [{ desk, summary }] = held;
    const silent = Object.keys(caseFile.state.desks).filter((id) => caseFile.state.desks[id].status === "error");
    const several = held.length > 1;
    const leads = caseFile.leads();
    // This view doesn't show what they'd be told, so their own cards ask first.
    const askLeads = () => live.send("search", "Search these desks.");
    return [
      heading(several ? `${capital(count(held.length, "thing"))} like yours` : `${short(desk)} may have it`),
      several
        ? h("div", { class: "list" }, held.map((one) => h("button", { type: "button", disabled: Boolean(live.doing), onclick: () => claimIt(one) }, h("b", {}, one.summary), h("span", {}, short(one.desk)))))
        : log(trail(desk, summary)),
      several ? told("Tap the one you think is yours. Its desk checks before you get it.") : go("Claim it", "staff check it's yours", () => claimIt(held[0])),
      leads.length > 0 && told(`${both(leads.map(short))} may have one too. `, link("Ask them", askLeads, { disabled: Boolean(live.doing) })),
      silent.length > 0 && told(`${both(silent.map(short))} gave no answer we can use.`),
      links(movedFrom() && link("Watch it move", () => caseFile.update({ followed: false })), link("What the desks said", () => live.visit("answers"))),
    ];
  },

  answers() {
    const { desks, reports, last } = caseFile.state;
    const heard = caseFile.answered();
    const held = heldAt();
    const leads = caseFile.leads();
    // A desk the thing went to comes before the ones the owner unticked.
    const skip = leads.length ? caseFile.state.skip : [];
    const everyone = prepareSearch(caseFile.search({ last, skip }), heard, leads);
    const left = everyone.ask.filter(({ id }) => !heard.includes(id));
    const names = both(left.map(({ id }) => short(id)));
    const unreported = Object.keys(desks).find((id) => desks[id].status === "none" && !reports.some(({ desk }) => desk === id));
    const askRest = () => {
      caseFile.update({ skip });
      sendSearch(everyone);
    };
    const report = () => askDesk("report", unreported, `Leave a lost report at ${PARTNERS[unreported].name}.`);
    const nobody = live.broke ? "That search didn't finish" : heard.length ? "Nobody has it yet" : "No desk answered";
    return [
      heading(held ? "What the desks said" : leads.length ? `${both(leads.map(short))} may have it now` : nobody),
      answerRows(),
      left.length > 0 && told("They'd be told: ", h("b", {}, `“${everyone.request}”`)),
      left.length > 0
        ? go(...(left.length === leads.length ? [`Ask ${names}`, "too"] : [heard.length ? "Ask the rest" : "Ask again", names]), askRest)
        : !held && unreported
          ? go("Leave a report", `with ${short(unreported)}`, report)
          : !held && go("Ask them all again", null, askRest),
      held ? links(link("Back to the match", () => live.visit(null))) : links(searchAgain(), link("Lose something else", startAgain)),
    ];
  },
};

let shown = null;

// These two keep what they're showing: the clock is running, or the owner is dragging.
const HOLDS_STILL = ["day", "ask"];

const nameOf = (control) => control.getAttribute("aria-label") ?? control.textContent;

// Puts the step on the tag. Someone using it keeps their place: focus moves to a new heading
// only when the step itself changes.
export function renderSheet(step, reply) {
  const view = $("#view");
  const fresh = step !== shown;
  const held = document.activeElement;
  const inside = $("#sheet").contains(held) || held === document.body;
  $("#tell").hidden = step !== "tell";
  view.hidden = step === "tell";
  if (step === "tell") view.replaceChildren();
  else if (fresh || !HOLDS_STILL.includes(step)) {
    const draw = views[step] ?? claimViews(caseFile.current())[step];
    const label = nameOf(held);
    const had = view.contains(held);
    view.replaceChildren(...draw().filter(Boolean));
    if (!fresh && had && !view.contains(held)) {
      const same = [...view.querySelectorAll("button:enabled, a, input, h2")].find((control) => nameOf(control) === label);
      land(same ?? $("h2", view));
    }
  }
  const answer = $("#reply");
  answer.textContent = reply;
  answer.hidden = !reply;
  if (fresh) {
    $("#tag").scrollTop = 0;
    if (inside && shown) land($(step === "tell" ? "#tell h1" : "#view h2"));
    shown = step;
  }
}

// Never onto a button: a second press of Enter mustn't agree to something unread.
function land(element) {
  if (!element) return;
  if (!element.matches("button, a, input")) element.tabIndex = -1;
  element.focus({ preventScroll: true });
}
