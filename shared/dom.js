// h("p", { class: "note" }, "text", child) builds an element. Text is always text, so
// nothing a desk or an owner wrote can become markup.
export function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (name.startsWith("on")) element.addEventListener(name.slice(2), value);
    else if (name in element && typeof value !== "string") element[name] = value;
    else element.setAttribute(name, value === true ? "" : value);
  }
  element.append(...children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

const SVG = "http://www.w3.org/2000/svg";

export function svg(tag, props = {}, ...children) {
  const element = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(props)) if (value !== undefined) element.setAttribute(name, value);
  element.append(...children.flat(Infinity).filter(Boolean));
  return element;
}

export const $ = (selector, root = document) => root.querySelector(selector);

let fieldCount = 0;

// A labelled control with its hint and its error line, wired up for screen readers.
export function field(label, control, { hint, optional } = {}) {
  const id = control.id || `f${++fieldCount}`;
  control.id = id;
  const error = h("p", { class: "field-error", id: `${id}-error`, hidden: true });
  const described = [hint && `${id}-hint`, `${id}-error`].filter(Boolean).join(" ");
  control.setAttribute("aria-describedby", described);
  return h(
    "div",
    { class: "field" },
    h("label", { for: id }, label, optional && h("span", { class: "optional" }, " optional")),
    hint && h("p", { class: "hint", id: `${id}-hint` }, hint),
    control,
    error,
  );
}

export function showError(form, message, name) {
  for (const line of form.querySelectorAll(".field-error")) line.hidden = true;
  for (const control of form.elements) control.removeAttribute("aria-invalid");
  const general = $(".form-error", form);
  if (general) general.hidden = true;
  if (!message) return;
  const control = name && form.elements[name];
  const line = control?.id && $(`#${control.id}-error`, form);
  if (line) {
    line.textContent = message;
    line.hidden = false;
    control.setAttribute("aria-invalid", "true");
    control.focus();
  } else {
    general.textContent = message;
    general.hidden = false;
  }
}

export const options = (values, blank) => [
  blank !== undefined && h("option", { value: "" }, blank),
  ...values.map((value) => h("option", { value }, value[0].toUpperCase() + value.slice(1))),
];
