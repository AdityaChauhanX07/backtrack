// Follows the agents while they work: which desk is being asked, what needs the owner's
// OK, and what came back.

import { applyDeskMap, applyReceipt, applyResults } from "./answers.js";
import { caseFile } from "./case.js";
import { PARTNERS, REGISTRY } from "./partners.js";

const sites = [{ ...REGISTRY, id: "registry" }, ...Object.values(PARTNERS)];
const byHost = new Map(sites.map((site) => [new URL(site.url).host, site]));
const byName = new Map(sites.map((site) => [site.name, site]));

class Live extends EventTarget {
  ready = false;
  busy = false;
  // Sends a chat message. The assistant puts its own here once it has loaded.
  say = () => false;
  // Ids of the sites being asked right now.
  asking = new Set();
  // Site id -> the chat card waiting for the owner's answer.
  prompts = new Map();
  // Desks the owner allowed in one go, for one exact request.
  allowed = { desks: [], request: null };
  lastAnswer = "";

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
      this.allowed = { desks: [], request: null };
      this.collect();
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
    if (site.id !== "registry") caseFile.desk(site.id, { status: "error", note: `${site.name} didn't answer.`, candidates: [] });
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
      this.lastAnswer = answer?.textContent ?? "";
      this.busy = bar.dataset.turnActive === "true";
      this.changed();
    };
    const watcher = new MutationObserver(read);
    watcher.observe(messages, { childList: true, subtree: true });
    watcher.observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
    read();
  }

  // The runtime shows its cards one after another. "Allow all" covers the desks it named
  // and the words it showed, so a card that says anything else still waits for the owner.
  allowAll({ desks, request }) {
    this.allowed = { desks, request };
    for (const id of this.prompts.keys()) if (this.allowedAlready(id)) this.answer(id, "allow");
  }

  allowedAlready(id) {
    const { kind, card } = this.prompts.get(id);
    const words = card.querySelector(".ns-consent-req")?.textContent.replace(/^“|”$/g, "");
    return kind === "contact" && this.allowed.desks.includes(id) && words === this.allowed.request;
  }

  // Answers the card in the chat, so the chat and the page never disagree.
  answer(id, decision) {
    this.prompts.get(id)?.card.querySelector(`button[data-d="${decision}"]`)?.click();
  }
}

export const live = new Live();
