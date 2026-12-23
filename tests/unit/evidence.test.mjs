import assert from "node:assert/strict";
import { test } from "node:test";
import { questionsFor, weigh } from "../../desk-kit/server/evidence.ts";

const backpack = {
  attachment: "yellow cat keychain",
  contents: "grey Kestrel laptop, green spiral notebook",
  brand: "Fjordlight",
};

const level = (answers, details = backpack) => weigh(answers, details).level;

test("an owner who remembers two details has strong evidence", () => {
  assert.equal(level({ attachment: "a yellow cat", contents: "my green notebook" }), "strong");
  assert.equal(level({ attachment: "cat key ring", brand: "fjordlihgt" }), "strong");
});

test("one detail is partial and none is weak", () => {
  assert.equal(level({ attachment: "a cat keychain", contents: "books" }), "partial");
  assert.equal(level({ attachment: "nothing", contents: "clothes", brand: "Strider" }), "weak");
});

test("guesses that fit any backpack earn nothing", () => {
  assert.equal(level({ attachment: "a keychain", contents: "a laptop", brand: "Jansport" }), "weak");
  assert.equal(level({ attachment: "keys", contents: "laptop, charger, books, water bottle" }), "weak");
});

test("a serial number needs all four characters", () => {
  const phone = { serial: "C39XK7M2", marking: "cracked top left corner" };
  assert.deepEqual(weigh({ serial: "k7m2" }, phone).matched, ["serial"]);
  assert.deepEqual(weigh({ serial: "M2" }, phone).matched, []);
  assert.deepEqual(weigh({ serial: "K7M3" }, phone).matched, []);
});

test("a wrong number is never a spelling slip", () => {
  const keys = { marking: "number 14114", attachment: "blue bottle opener" };
  assert.deepEqual(weigh({ marking: "number 14115" }, keys).matched, []);
});

test("questions name the kind of detail, never its value", () => {
  const questions = questionsFor(backpack);
  assert.equal(questions.length, 3);
  const asked = questions.map(({ question }) => question.toLowerCase()).join(" ");
  for (const word of ["yellow", "cat", "kestrel", "green", "fjordlight"]) assert.ok(!asked.includes(word), word);
});
