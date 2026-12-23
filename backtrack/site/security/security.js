import { $, h } from "../shared/dom.js";

const { ran_at: ranAt, version, groups } = await (await fetch("results.json")).json();
const tests = groups.flatMap((group) => group.tests);
const passed = tests.filter((test) => test.passed).length;
const day = new Date(ranAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const capital = (text) => text[0].toUpperCase() + text.slice(1);

$("#summary").replaceChildren(h("strong", {}, `${passed} of ${tests.length} checks passed`), ` on ${day}, version ${version}.`);
$("#groups").append(
  ...groups.map(({ title, how, tests: checks }) =>
    h(
      "section",
      {},
      h("h2", {}, title),
      h("p", {}, how),
      h(
        "ul",
        { class: "checks" },
        checks.map(({ name, passed: ok }) => h("li", { class: ok ? "passed" : "failed" }, h("span", { class: "outcome" }, ok ? "Passed" : "Failed"), capital(name))),
      ),
    ),
  ),
);
