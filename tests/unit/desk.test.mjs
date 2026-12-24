import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { demoDay } from "../../demo/story.js";
import { connectDesks, openDesks } from "../support/desks.mjs";

const right = { attachment: "yellow cat keychain", contents: "green spiral notebook", brand: "Fjordlight" };
const wrong = { attachment: "red ribbon", contents: "clothes", brand: "Strider" };
const contact = { name: "Asha Rao", email: "asha@example.com" };
const backpack = {
  category: "bag",
  kind: "backpack",
  colour_family: ["blue"],
  lost_from: `${demoDay(0)}T09:00`,
  lost_to: `${demoDay(0)}T18:00`,
};

let desks;
let library;
let security;
let disconnect;

beforeEach(() => {
  desks = openDesks();
  ({ library, security } = desks);
  disconnect = connectDesks(desks);
});

afterEach(() => disconnect());

const lookUp = (desk, query = backpack) => {
  const given = Object.entries(query).filter(([, value]) => value !== undefined);
  return desk.get(`/api/search?${new URLSearchParams(given.map(([key, value]) => [key, String(value)]))}`);
};
const search = async (desk, query) => (await lookUp(desk, query)).json.candidates;

async function claimBackpack(answers = right) {
  const [{ item_ref }] = await search(security);
  return security.post("/api/claims", { item_ref, answers, contact });
}

async function approved() {
  const { json } = await claimBackpack();
  await security.signIn({ refs: [json.claim_ref] });
  await security.get(`/api/staff/claims/${json.claim_ref}`);
  await security.post(`/api/staff/claims/${json.claim_ref}/decision`, { decision: "approve" });
  return json.claim_ref;
}

const booking = (claim_ref, slot, key = "k".repeat(20)) => ({ claim_ref, slot, request_key: key });

async function booked() {
  const ref = await approved();
  const { json } = await security.get(`/api/claims/${ref}/slots`);
  const answer = await security.post("/api/pickups", booking(ref, json.slots[0]));
  return { ref, slots: json.slots, code: answer.json.code };
}

test("the library says where the backpack went, and security has it", async () => {
  const [moved] = await search(library);
  assert.equal(moved.status, "moved");
  assert.equal(moved.moved_to.name, "Hartwell Campus Security");
  const [held] = await search(security);
  assert.equal(held.status, "held");
  assert.equal(held.custody_ref, moved.custody_ref);
  assert.equal(held.item_ref, moved.custody.new_item_ref);
});

test("the transit and café desks have nothing that fits", async () => {
  assert.deepEqual(await search(desks.transit), []);
  assert.deepEqual(await search(desks.cafe), []);
});

test("search refuses fishing trips", async () => {
  const refused = async (change) => (await lookUp(security, { ...backpack, ...change })).status;
  assert.equal(await refused({ category: undefined }), 400);
  assert.equal(await refused({ lost_from: `${demoDay(-20)}T09:00` }), 400);
  assert.equal(await refused({ lost_to: "whenever" }), 400);
  assert.equal(await refused({ olpk: "9" }), 400);
});

test("search stops after 30 an hour", async () => {
  for (let i = 0; i < 30; i++) assert.equal((await lookUp(security)).status, 200);
  const answer = await lookUp(security);
  assert.equal(answer.status, 429);
  assert.match(answer.json.error, /Try again in \d+ minutes/);
});

test("no public answer carries a private detail", async () => {
  const [{ item_ref }] = await search(security);
  const pages = [
    await lookUp(security),
    await lookUp(library),
    await security.get(`/api/items/${item_ref}/questions`),
    await claimBackpack(wrong),
    await security.get("/api/info"),
    await security.get("/.well-known/olpk-desk.json"),
  ];
  for (const { text } of pages) assert.doesNotMatch(text, /keychain|kestrel|spiral|fjordlight/i);
});

test("a copy of the database gives nothing private away", async () => {
  await claimBackpack();
  const { DB } = security.env;
  const tables = (await DB.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()).results;
  const rows = await Promise.all(tables.map(({ name }) => DB.prepare(`SELECT * FROM ${name}`).all()));
  const copy = JSON.stringify(rows);
  assert.match(copy, /backpack/);
  assert.doesNotMatch(copy, /keychain|Fjordlight|notebook|Asha|asha@example/i);
});

test("a claimant hears the same thing whether the answers were right or wrong", async () => {
  const shape = ({ status, json }) => [status, Object.keys(json), json.state];
  assert.deepEqual(shape(await claimBackpack(right)), shape(await claimBackpack(wrong)));
});

test("after three misses the fourth try waits, and staff see an in-person flag", async () => {
  for (let i = 0; i < 3; i++) assert.equal((await claimBackpack(wrong)).status, 201);
  const fourth = await claimBackpack(right);
  assert.equal(fourth.status, 429);
  assert.match(fourth.json.error, /in person/);
  await security.signIn();
  const { json } = await security.get("/api/staff/overview");
  assert.ok(json.items.find((item) => item.summary.startsWith("Navy backpack")).in_person);
});

test("a claim goes from submitted to released, once", async () => {
  const { ref, code } = await booked();
  const release = (body) => security.post(`/api/staff/claims/${ref}/release`, body);
  assert.equal((await release({ code, id_checked: false })).status, 400);
  assert.equal((await release({ code: "000000x", id_checked: true })).status, 403);
  assert.equal((await release({ code, id_checked: true })).json.state, "released");
  assert.equal((await release({ code, id_checked: true })).status, 409);
  assert.equal((await security.get(`/api/claims/${ref}`)).json.state, "released");
});

test("nothing is released before approval and a booking", async () => {
  const { json } = await claimBackpack();
  await security.signIn({ refs: [json.claim_ref] });
  const answer = await security.post(`/api/staff/claims/${json.claim_ref}/release`, { code: "123456", id_checked: true });
  assert.equal(answer.status, 403);
});

test("a pickup is booked once, and a repeat of the same request is harmless", async () => {
  const { ref, slots, code } = await booked();
  const again = await security.post("/api/pickups", booking(ref, slots[1]));
  assert.deepEqual([again.json.code, again.json.slot], [code, slots[0]]);
  const second = await security.post("/api/pickups", booking(ref, slots[1], "another-request-key"));
  assert.equal(second.status, 409);
});

test("staff routes need a session, and a session needs its token", async () => {
  assert.equal((await security.get("/api/staff/overview")).status, 403);
  await security.signIn();
  assert.equal((await security.get("/api/staff/overview")).status, 200);
  const forged = await security.post("/api/staff/items", {}, { "X-CSRF": "guess" });
  assert.equal(forged.status, 403);
});

test("a post from another site is refused", async () => {
  const answer = await security.post("/api/claims", {}, { Origin: "https://elsewhere.example" });
  assert.equal(answer.status, 403);
});

test("a demo session can't read a stranger's claim", async () => {
  const { json } = await claimBackpack();
  await security.signIn();
  assert.equal((await security.get(`/api/staff/claims/${json.claim_ref}`)).status, 404);
  const { text } = await security.get("/api/staff/overview");
  assert.doesNotMatch(text, /asha@example/);
});

test("one visitor's approval changes nothing for the others", async () => {
  const [{ item_ref }] = await search(security);
  const other = (await claimBackpack()).json.claim_ref;
  const first = await approved();

  const later = await security.post("/api/claims", { item_ref, answers: right, contact });
  assert.equal(later.status, 201);
  for (const ref of [other, later.json.claim_ref]) {
    await security.signIn({ refs: [ref] });
    await security.get(`/api/staff/claims/${ref}`);
    assert.equal((await security.post(`/api/staff/claims/${ref}/decision`, { decision: "approve" })).status, 200);
  }
  assert.deepEqual((await search(security)).map((found) => found.item_ref), [item_ref]);
  const { claims } = (await security.get("/api/staff/overview")).json;
  assert.match(claims.find(({ claim_ref }) => claim_ref === first).summary, /^Navy backpack/);
});

test("the nightly reset spares whoever is halfway through", async () => {
  const { DB } = security.env;
  const midnight = () => DB.prepare("UPDATE meta SET value = '2026-01-01' WHERE key = 'upkeep'").run();
  const early = (await claimBackpack()).json.claim_ref;
  const { ref } = await booked();
  await DB.prepare("UPDATE claims SET updated_at = '2026-01-01T00:00:00.000Z' WHERE claim_ref = ?").bind(early).run();

  await midnight();
  assert.equal((await security.get(`/api/claims/${ref}`)).json.state, "pickup_booked");
  assert.equal((await security.get(`/api/claims/${early}`)).status, 404);
  assert.equal((await search(security)).length, 1);

  await security.signIn({ refs: [ref] });
  const { items, claims } = (await security.get("/api/staff/overview")).json;
  assert.equal(items.filter(({ summary }) => summary.startsWith("Navy backpack")).length, 1);
  assert.equal(claims.length, 3);
});

test("a restocked desk doesn't end up with the same backpack twice", async () => {
  const { DB } = security.env;
  const { claim_ref: ref } = (await claimBackpack()).json;
  await DB.batch([
    DB.prepare("UPDATE items SET item_ref = 'itm-OLDER' WHERE kind = 'backpack' AND colour = 'navy' AND status = 'held'"),
    DB.prepare("UPDATE claims SET item_ref = 'itm-OLDER' WHERE claim_ref = ?").bind(ref),
    DB.prepare("UPDATE meta SET value = 'older samples' WHERE key = 'upkeep'"),
  ]);
  const [backpack, ...more] = await search(security);
  assert.deepEqual(more, []);
  assert.notEqual(backpack.item_ref, "itm-OLDER");
  assert.equal((await security.get(`/api/claims/${ref}`)).json.state, "submitted");
});

test("a demo desk restocks as soon as it's published with other samples", async () => {
  const bare = openDesks({ seeds: { cafe: { items: [], claims: [], reports: [] } } }).cafe;
  await bare.signIn();
  assert.deepEqual((await bare.get("/api/staff/overview")).json.items, []);
  const stocked = openDesks({ env: { DB: bare.env.DB } }).cafe;
  await stocked.signIn();
  assert.ok((await stocked.get("/api/staff/overview")).json.items.length > 1);
});

test("staff can ask for more once, and the owner can answer", async () => {
  const { claim_ref } = (await claimBackpack({ attachment: "a cat keychain" })).json;
  await security.signIn({ refs: [claim_ref] });
  const decide = async () => {
    await security.get(`/api/staff/claims/${claim_ref}`);
    return security.post(`/api/staff/claims/${claim_ref}/decision`, { decision: "more_evidence" });
  };
  assert.equal((await decide()).json.state, "more_evidence");
  await security.post(`/api/claims/${claim_ref}/evidence`, { more: "There is an ink stain on the left strap." });
  assert.match((await security.get(`/api/staff/claims/${claim_ref}`)).json.more, /ink stain/);
  assert.equal((await decide()).status, 409);
});

test("moving an item hands it to the next desk with its private details", async () => {
  await library.signIn();
  const { json } = await library.get("/api/staff/overview");
  const headphones = json.items.find((item) => item.summary.startsWith("Green headphones"));
  assert.ok(headphones.due);
  const moved = await library.post(`/api/staff/items/${headphones.item_ref}/move`);
  assert.equal(moved.json.moved_to, "Hartwell Campus Security");
  await security.signIn();
  const { items } = (await security.get("/api/staff/overview")).json;
  const arrived = items.find((item) => item.summary.startsWith("Green headphones"));
  assert.equal(arrived.from_desk, "Hartwell Library Front Desk");
  assert.equal(arrived.details.brand, "Tallis");

  const left = (await library.get("/api/staff/overview")).json.items.find(({ item_ref }) => item_ref === headphones.item_ref);
  assert.deepEqual(left.records.map(({ direction }) => direction), ["out"]);
  assert.deepEqual(arrived.records.map(({ direction }) => direction), ["in"]);
  assert.equal(arrived.records[0].signature, left.records[0].signature);
});

test("a move the next desk refused isn't in the item's history", async () => {
  await library.signIn();
  const find = async () => (await library.get("/api/staff/overview")).json.items.find((item) => item.summary.startsWith("Green headphones"));
  const { item_ref } = await find();
  globalThis.fetch = async () => new Response("{}", { status: 503 });
  assert.equal((await library.post(`/api/staff/items/${item_ref}/move`)).status, 502);
  const kept = await find();
  assert.equal(kept.status, "held");
  assert.deepEqual(kept.records, []);
});

test("a claimed item stays until the claim is decided", async () => {
  const headphones = { category: "electronics", kind: "headphones", lost_from: `${demoDay(0)}T10:00`, lost_to: `${demoDay(0)}T22:00` };
  const [{ item_ref }] = await search(library, headphones);
  const claim = (await library.post("/api/claims", { item_ref, answers: { marking: "clothes" }, contact })).json.claim_ref;
  await library.signIn({ refs: [claim] });
  const move = () => library.post(`/api/staff/items/${item_ref}/move`);
  assert.equal((await move()).status, 409);
  await library.get(`/api/staff/claims/${claim}`);
  await library.post(`/api/staff/claims/${claim}/decision`, { decision: "reject" });
  assert.equal((await move()).status, 200);
});

test("intake turns away strangers, forgeries and altered items", async () => {
  await library.signIn();
  const { items } = (await library.get("/api/staff/overview")).json;
  const bottle = items.find((item) => item.summary.startsWith("Teal water bottle"));
  let sent;
  const connected = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    if (String(input).endsWith("/api/intake")) sent = JSON.parse(init.body);
    return connected(input, init);
  };
  await library.post(`/api/staff/items/${bottle.item_ref}/move`);
  globalThis.fetch = connected;

  const intake = async (body) => (await security.post("/api/intake", body)).status;
  const { record, parcel } = sent;
  const forged = { ...record, custody_ref: "cus-FORGED0000" };
  assert.equal(await intake({ record: forged, parcel }), 403);
  assert.equal(await intake({ record: { ...record, from_desk: "https://stranger.example/desk" }, parcel }), 403);
  assert.equal(await intake({ record, parcel: { ...parcel, colour: "gold" } }), 403);
  assert.equal(await intake({ record, parcel }), 200);
  await security.signIn();
  const held = (await security.get("/api/staff/overview")).json.items.filter((item) => item.summary.startsWith("Teal"));
  assert.equal(held.length, 1);
});

test("logging an item turns up the reports it fits", async () => {
  const report = await security.post("/api/reports", { ...backpack, kind: "tote bag", contact });
  await security.signIn({ refs: [report.json.report_ref] });
  const item = {
    kind: "tote bag",
    colour: "blue",
    area: "Gym",
    found_at: `${demoDay(1)}T10:00`,
    details: { contents: "striped swim towel", marking: "whale print" },
  };
  const logged = await security.post("/api/staff/items", item);
  assert.deepEqual(logged.json.reports, [report.json.report_ref]);
  const vague = await security.post("/api/staff/items", { ...item, details: { contents: "laptop", brand: "Linden" } });
  assert.match(vague.json.error, /easy to guess/);
});

test("a desk outside the demo wants its passphrase", async () => {
  const real = openDesks({ security: { demo: false }, env: { STAFF_PASSPHRASE: "correct horse battery" } }).security;
  assert.equal((await real.signIn({ passphrase: "guess" })).status, 401);
  assert.equal((await real.signIn({ passphrase: "correct horse battery" })).status, 200);
  assert.deepEqual((await real.get("/api/staff/overview")).json.items, []);
});

test("an approved claim nobody comes for lapses, and its contact details go 30 days later", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const wait = (days) => t.mock.timers.tick(days * 86_400_000);
  const env = { STAFF_PASSPHRASE: "correct horse battery" };
  const real = openDesks({ security: { demo: false }, env }).security;
  const signIn = () => real.signIn({ passphrase: env.STAFF_PASSPHRASE });
  await signIn();
  const details = { contents: "striped swim towel", marking: "whale print" };
  const { item_ref } = (await real.post("/api/staff/items", { kind: "tote bag", colour: "blue", area: "Gym", found_at: `${demoDay(1)}T10:00`, details })).json;
  const { claim_ref } = (await real.post("/api/claims", { item_ref, answers: details, contact })).json;
  const state = async () => (await real.get(`/api/claims/${claim_ref}`)).json.state;
  const kept = async () => (await real.env.DB.prepare("SELECT contact_enc FROM claims").first()).contact_enc;

  wait(10);
  await signIn();
  await real.get(`/api/staff/claims/${claim_ref}`);
  await real.post(`/api/staff/claims/${claim_ref}/decision`, { decision: "approve" });
  wait(10);
  assert.equal(await state(), "approved");
  wait(5);
  assert.equal(await state(), "expired");
  assert.ok(await kept());
  wait(31);
  await state();
  assert.equal(await kept(), null);
});
