// The forms where a person proves something is theirs. They only ever run on the desk's
// own origin: in a dialog on its page, or in the window another site's assistant opens.
// Each returns what the desk answered, or null when the person backs out.

import { DeskError, api } from "./api.js";
import { DESK } from "./desk.js";
import { $, field, h, options, showError } from "../shared/dom.js";
import { drawThing, thingIn, wearColour } from "../shared/things.js";
import { CATEGORIES, COLOUR_FAMILIES, KINDS } from "./olpk/vocab.js";
import { pickSlot, sayDay, sayMoment } from "./olpk/when.js";

const hostOf = (origin) => (origin ? new URL(origin).host : null);

const privacyNote = (caller) =>
  h(
    "p",
    { class: "privacy" },
    caller
      ? `${hostOf(caller)} asked us to open this form. What you type goes to ${DESK.short_name} only. That site gets a reference back, and no AI model sees your answers.`
      : `What you type goes to ${DESK.short_name} only. No AI model sees it.`,
  );

const contactFields = () =>
  h(
    "div",
    { class: "fields" },
    field("Your name", h("input", { name: "name", autocomplete: "name", maxlength: 80 })),
    field("Email", h("input", { name: "email", type: "email", autocomplete: "email", maxlength: 120 })),
  );

function formShell({ title, lead, caller, body, submit }) {
  return h(
    "form",
    { class: "desk-form", novalidate: true },
    h("h1", { tabindex: "-1" }, title),
    lead,
    h("p", { class: "form-error", role: "alert", hidden: true }),
    body,
    privacyNote(caller),
    h("div", { class: "send" }, h("button", { class: "go" }, submit), h("button", { class: "link", type: "button", value: "cancel" }, "Cancel")),
  );
}

function onTheCounter(summary) {
  const { kind, colour } = thingIn(summary);
  wearColour(colour);
  return h("div", { class: "held" }, drawThing(kind, colour, 92), h("p", {}, summary));
}

// Shows a form and settles once the desk has accepted it or the person has cancelled.
function ask(surface, form, send) {
  return new Promise((resolve, reject) => {
    surface.show(form, () => resolve(null));
    $("button[value=cancel]", form).addEventListener("click", () => {
      surface.close();
      resolve(null);
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      showError(form, null);
      const button = $("button:not([type=button])", form);
      button.disabled = true;
      try {
        const answer = await send(new FormData(form));
        if (!answer) return;
        await surface.done(answer.message);
        resolve(answer.made);
      } catch (error) {
        if (!(error instanceof DeskError)) return reject(error);
        showError(form, error.message, error.field);
      } finally {
        button.disabled = false;
      }
    });
  });
}

export function deskForms(surface) {
  return {
    async claim(ref, caller) {
      const { summary, questions } = await api(`items/${encodeURIComponent(ref)}/questions`);
      const form = formShell({
        title: "Show us it's yours",
        lead: onTheCounter(summary),
        caller,
        body: [
          h("p", { class: "lead" }, "Answer what you can. Staff compare your answers with the item, and they decide."),
          ...questions.map(({ kind, question }) => field(question, h("input", { name: kind, maxlength: 200, autocomplete: "off" }))),
          contactFields(),
        ],
        submit: "Send my claim",
      });
      return ask(surface, form, async (data) => {
        const answers = Object.fromEntries(questions.map(({ kind }) => [kind, data.get(kind)]));
        const contact = { name: data.get("name"), email: data.get("email") };
        const made = await api("claims", { body: { item_ref: ref, answers, contact } });
        return {
          made,
          message: [h("h1", {}, "Claim sent"), h("p", {}, "Your reference is"), h("p", { class: "code ref" }, made.claim_ref), h("p", {}, "Staff will check it against the item.")],
        };
      });
    },

    async report(query, caller) {
      const form = formShell({
        title: "Report something lost",
        lead: h("p", { class: "lead" }, "If it's handed in later, staff will see your report beside it and write to you."),
        caller,
        body: [
          h(
            "div",
            { class: "fields" },
            field("What is it?", h("select", { name: "kind" }, CATEGORIES.map((category) => h("optgroup", { label: category }, options(KINDS[category]))))),
            field("Main colour", h("select", { name: "colour_family" }, options(Object.keys(COLOUR_FAMILIES), "Not sure"))),
          ),
          h(
            "div",
            { class: "fields" },
            field("Lost after", h("input", { name: "lost_from", type: "datetime-local" })),
            field("Lost before", h("input", { name: "lost_to", type: "datetime-local" })),
          ),
          contactFields(),
        ],
        submit: "Leave this report",
      });
      if (query) {
        form.elements.kind.value = query.kind ?? KINDS[query.category]?.[0] ?? "other";
        form.elements.colour_family.value = query.colour_family?.[0] ?? "";
        form.elements.lost_from.value = query.lost_from;
        form.elements.lost_to.value = query.lost_to;
      }
      return ask(surface, form, async (data) => {
        const kind = data.get("kind");
        const made = await api("reports", {
          body: {
            category: CATEGORIES.find((category) => KINDS[category].includes(kind)),
            kind,
            colour_family: [data.get("colour_family")].filter(Boolean),
            lost_from: data.get("lost_from"),
            lost_to: data.get("lost_to"),
            contact: { name: data.get("name"), email: data.get("email") },
          },
        });
        return {
          made,
          message: [h("h1", {}, "Report saved"), h("p", { class: "code ref" }, made.report_ref), h("p", {}, `We'll keep it until ${sayDay(made.expires_on)}.`)],
        };
      });
    },

    async pickup(ref, when, caller) {
      const { slots, address } = await api(`claims/${encodeURIComponent(ref)}/slots`);
      const wanted = pickSlot(when, slots);
      const days = Map.groupBy(slots, (slot) => slot.slice(0, 10));
      const requestKey = crypto.randomUUID();
      const choice = h(
        "fieldset",
        { class: "slots" },
        h("legend", { class: "visually-hidden" }, "Pick a time"),
        ...[...days].map(([day, times]) =>
          h(
            "div",
            { class: "slot-day" },
            h("p", {}, sayDay(day)),
            h(
              "div",
              { class: "times" },
              times.map((slot) => h("label", {}, h("input", { type: "radio", name: "slot", value: slot, checked: slot === wanted, "aria-label": sayMoment(slot) }), slot.slice(11))),
            ),
          ),
        ),
      );
      const form = formShell({
        title: "Book your pickup",
        lead: h("p", { class: "lead" }, address),
        caller,
        body: choice,
        submit: "Continue",
      });
      const submit = $("button:not([type=button])", form);
      const back = h("button", { class: "link", type: "button" }, "Pick another time");
      const confirm = h("p", { class: "confirm", role: "alert" });
      let settled = null;
      back.addEventListener("click", () => {
        settled = null;
        confirm.replaceWith(choice);
        back.remove();
        submit.textContent = "Continue";
      });
      return ask(surface, form, async (data) => {
        if (!settled) {
          settled = data.get("slot");
          if (!settled) throw new DeskError("Pick a pickup time.");
          confirm.textContent = `Book ${sayMoment(settled)}. This cannot be undone.`;
          choice.replaceWith(confirm);
          submit.textContent = "Confirm pickup";
          submit.after(back);
          return null;
        }
        const made = await api("pickups", { body: { claim_ref: ref, slot: settled, request_key: requestKey } });
        return {
          made,
          message: [
            h("h1", {}, "Pickup booked"),
            h("p", {}, sayMoment(made.slot)),
            h("p", {}, "Your pickup code is"),
            h("p", { class: "code ref" }, made.code),
            h("p", {}, "Bring it with photo ID."),
          ],
        };
      });
    },
  };
}

// The desk's own page: the form sits in a dialog until the person closes it.
export function dialogSurface() {
  const box = h("dialog", { class: "form-dialog" });
  document.body.append(box);
  let whenClosed = null;
  box.addEventListener("close", () => whenClosed?.());
  return {
    show(form, onClose) {
      whenClosed = onClose;
      box.replaceChildren(form);
      box.showModal();
      $("h1", form).focus();
    },
    close: () => box.close(),
    async done(message) {
      whenClosed = null;
      box.replaceChildren(h("div", { class: "form-done", role: "status" }, message, h("button", { class: "go", onclick: () => box.close() }, "Done")));
    },
  };
}

const READING_TIME_MS = 2500;

// The window another site opened. It belongs to that site's assistant, which closes it as
// soon as the action returns, so the last message stays up for a moment first.
export function windowSurface() {
  return {
    show(form) {
      document.title = `${$("h1", form).textContent} · ${DESK.name}`;
      import("../shared/look.js");
      const sheet = (path) => h("link", { rel: "stylesheet", href: new URL(path, import.meta.url).href });
      document.head.append(
        // The bridge page is written to load unseen, so it never says to fit a phone.
        h("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }),
        sheet("../shared/base.css"),
        sheet("../styles.css"),
      );
      document.body.classList.add("form-window");
      document.body.replaceChildren(
        h(
          "header",
          {},
          h("p", { class: "synthetic", hidden: !DESK.demo }, "Demo data. These organizations are fictional."),
          h("p", { class: "window-head" }, DESK.name),
        ),
        h("main", {}, form),
      );
      $("h1", form).focus();
    },
    close() {},
    async done(message) {
      $("main").replaceChildren(h("div", { class: "form-done", role: "status" }, message, h("p", { class: "hint" }, "This window closes by itself.")));
      await new Promise((resolve) => setTimeout(resolve, READING_TIME_MS));
    },
  };
}
