// Follows the agents while they work: which desk is being asked, what needs the owner's
// OK, and what came back.

import { applyDeskMap, applyReceipt, applyResults } from "./answers.js";
import { caseFile } from "./case.js";
import { PARTNERS, REGISTRY } from "./partners.js";
import { REQUESTS } from "./plan.js";

const sites = [{ ...REGISTRY, id: "registry" }, ...Object.values(PARTNERS)];
const byHost = new Map(sites.map((site) => [new URL(site.url).host, site]));
const byName = new Map(sites.map((site) => [site.name, site]));

class Live extends EventTarget {
  ready = false;
  busy = false;
  // A press that came before the agents had loaded.
  early = null;
  // Sends a chat message. The assistant puts its own here once it has loaded.
  say = () => false;
  // What the owner pressed: search, claim, status, pickup or report. The words went to the
  // chat, and it takes the agents a moment to get to the same thing.
  sent = null;
  // The desk whose own window is open.
  opened = null;
  // A step the owner went back to, until the agents start on something else.
  detour = null;
  // Ids of the sites being asked right now.
  asking = new Set();
  // Site id -> the chat card waiting for the owner's answer.
  prompts = new Map();
  // Desks the owner agreed to ask, in these exact words.
  allowed = { desks: [], request: null };
  lastAnswer = "";
  // The last turn died partway, and took what the desks had sent back with it.
  broke = false;

  changed() {
    this.dispatchEvent(new Event("change"));
  }

  follow({ engine, trace }) {
    this.engine = engine;
    this.arrived = new Set();
    this.calls = new Map();
    trace.addEventListener("event", ({ detail }) => this.note(detail));
    // The network file allows private context by field, not by desk. This keeps what was
    // prepared for one desk from reaching another, even one the owner always allows.
    const ask = engine.requestConsent.bind(engine);
    engine.requestConsent = async (info, composition) => (this.planned(byHost.get(info.peerOrigin)) ? ask(info, composition) : "decline");
    this.watchChat();
    this.ready = true;
    this.early?.();
  }

  // One press on the page can cover the consent cards it leads to, because the page named the
  // desks and showed the words first. A card for any other desk or words still waits.
  send(sent, message, { desks = [], request = null } = {}) {
    if (!this.ready) {
      this.early = () => this.send(sent, message, { desks, request });
      return;
    }
    if (!this.say(message)) return;
    this.sent = sent;
    this.allowed = { desks, request };
    this.detour = null;
    this.changed();
  }

  // The runtime drops private context when a turn breaks or the page reloads, so the places are
  // handed over again.
  askRegistry() {
    if (!this.ready) {
      this.early = () => this.askRegistry();
      return;
    }
    const places = caseFile.places();
    this.engine.slyData.journey_places = places;
    caseFile.update({ outgoing: { journey_places: places } });
    this.send("registry", "Ask the registry which desks cover my day.", { desks: ["registry"], request: REQUESTS.places });
  }

  visit(step) {
    this.detour = step;
    this.changed();
  }

  // What the agents are working on now, or null.
  get doing() {
    if (!this.busy) return this.sent;
    return caseFile.state.outgoing?.step ?? this.sent ?? "story";
  }

  planned(site) {
    return site?.id === "registry" || Boolean(caseFile.state.outgoing?.desks?.includes(site?.id));
  }

  note(event) {
    const site = byHost.get(event.peerOrigin);
    if (event.kind === "consent" && event.decision === "declined" && site) {
      if (site.id !== "registry" && this.planned(site)) caseFile.desk(site.id, { status: "declined", candidates: [] });
    } else if (event.kind === "remote_fetch" && site) {
      if (event.phase === "start") this.asking.add(site.id);
      if (event.phase === "end" && event.status === "error") this.failed(site);
    } else if (event.kind === "remote_call" && site) {
      if (event.phase === "start") this.asked(event, site);
      if (event.phase === "end") this.answered(event, site);
    } else if (event.kind === "sly_data_accepted" && site) {
      for (const key of event.keys) this.arrived.add(key);
    } else if (event.kind === "run" && event.phase === "end") {
      this.asking.clear();
      this.broke = event.status === "error";
      this.allowed = { desks: [], request: null };
      this.opened = null;
      this.collect();
      // A report leaves nothing to do next, so the owner goes back to where they left it.
      if (this.sent === "report") this.detour = "answers";
    } else {
      return;
    }
    this.changed();
  }

  asked(event, site) {
    this.asking.add(site.id);
    const { outgoing } = caseFile.state;
    const sent = Object.keys(event.requestPayload?.sly_data ?? {}).filter((key) => key in (outgoing ?? {}));
    const entry = caseFile.record({
      site: site.id,
      at: new Date().toISOString(),
      request: event.requestPayload?.user_message?.text ?? "",
      sent: Object.fromEntries(sent.map((key) => [key, outgoing[key]])),
      reply: null,
    });
    this.calls.set(event.id, entry);
  }

  answered(event, site) {
    this.asking.delete(site.id);
    const entry = this.calls.get(event.id);
    if (entry) {
      entry.reply = event.status === "error" ? "No answer" : event.responsePreview;
      caseFile.changed();
    }
    if (event.status === "error") this.failed(site);
    // The desk's own words stand in until the turn ends and its results can be read.
    else if (site.id !== "registry" && "search_query" in (entry?.sent ?? {})) caseFile.desk(site.id, { status: "replied", note: event.responsePreview, candidates: [] });
  }

  failed(site) {
    this.asking.delete(site.id);
    if (site.id !== "registry") caseFile.desk(site.id, { status: "error", note: null, candidates: [] });
  }

  // The runtime hands over what the desks sent back once the whole turn is done. It also
  // keeps earlier turns' answers, so only what arrived in this one is read.
  collect() {
    const { slyData } = this.engine;
    for (const key of this.arrived) {
      const id = key.match(/^results_(\w+)$/)?.[1];
      if (!(key in slyData)) continue;
      if (key === "desk_map") applyDeskMap(slyData[key]);
      else if (key === "claim_receipt") applyReceipt(slyData[key]);
      else if (Object.hasOwn(PARTNERS, id ?? "")) applyResults(id, slyData[key]);
    }
    this.arrived.clear();
  }

  watchChat() {
    const messages = document.querySelector("#ns-msgs");
    const bar = document.querySelector(".ns-inputbar");
    const read = () => {
      this.prompts.clear();
      for (const card of messages.querySelectorAll(".ns-consent")) {
        const site = byName.get(card.querySelector("b")?.textContent);
        if (!site || !card.querySelector("button")) continue;
        this.prompts.set(site.id, { kind: card.matches(".ns-action-window") ? "window" : "contact", card });
      }
      for (const id of this.prompts.keys()) if (this.allowedAlready(id)) return this.answer(id, "allow");
      const answer = [...messages.querySelectorAll(".ns-msg.bot:not(.ns-consent, .ns-turn-status, .ns-private-note)")].at(-1);
      this.lastAnswer = answer?.textContent.replace(/^⚠️ /, "") ?? "";
      const busy = bar.dataset.turnActive === "true";
      if (busy && !this.busy) this.began();
      if (!busy && this.busy) this.sent = null;
      this.busy = busy;
      this.changed();
    };
    const watcher = new MutationObserver(read);
    watcher.observe(messages, { childList: true, subtree: true });
    watcher.observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
    read();
  }

  // Nothing prepared in an earlier turn may leave in this one, except the places: the
  // registry can be asked about those again.
  began() {
    this.detour = null;
    this.broke = false;
    const { journey_places: places } = caseFile.state.outgoing ?? {};
    caseFile.state.outgoing = places ? { journey_places: places } : null;
  }

  // The words on a card, without its quotation marks.
  words(id) {
    return this.prompts.get(id)?.card.querySelector(".ns-consent-req")?.textContent.replace(/^“|”$/g, "") ?? "";
  }

  allowedAlready(id) {
    return this.prompts.get(id).kind === "contact" && this.allowed.desks.includes(id) && this.words(id) === this.allowed.request;
  }

  // Answers the card in the chat, so the chat and the page never disagree.
  answer(id, decision) {
    if (decision === "open") this.opened = id;
    this.prompts.get(id)?.card.querySelector(`button[data-d="${decision}"]`)?.click();
  }
}

export const live = new Live();
