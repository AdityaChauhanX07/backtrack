// One owner's search: what they lost, where they went, what each desk said, and any claim.
// Kept for this tab only, so a reload doesn't lose a claim reference.

const STORE = "backtrack-case";

const blank = () => ({
  item: null,
  day: null,
  stops: [],
  // Whether the registry has said which desk covers each stop.
  mapped: false,
  // The stop where the owner last had it, and the desks they don't want asked.
  last: 0,
  skip: [],
  desks: {},
  chosen: null,
  claims: [],
  // The claim this search led to.
  claim: null,
  reports: [],
  // Which parts of the map's story have played.
  retraced: false,
  followed: false,
  // What the page last handed to the agents to send out, for the "what each desk saw" list.
  outgoing: null,
  ledger: [],
});

class CaseFile extends EventTarget {
  constructor(store = globalThis.sessionStorage) {
    super();
    this.store = store;
    this.state = blank();
    try {
      const saved = JSON.parse(store?.getItem(STORE) ?? "null");
      if (saved) this.state = { ...blank(), ...saved };
    } catch {
      // A case this version can't read is dropped.
    }
  }

  update(change) {
    Object.assign(this.state, change);
    this.changed();
  }

  start(item, day, stops) {
    // Claims outlive the search that led to them.
    const { claims, reports, ledger } = this.state;
    this.update({ ...blank(), claims, reports, ledger, item, day, stops });
  }

  // Whether this is the story already on file, whatever the registry has added to it since.
  tells(item, day, stops) {
    const story = (thing, date, places) => JSON.stringify([thing, date, places.map(({ place, from, to }) => [place, from, to])]);
    return story(item, day, stops) === story(this.state.item, this.state.day, this.state.stops);
  }

  // What the owner is after now: the thing in their claim, or the one they're looking for.
  thing() {
    return this.current()?.thing ?? this.state.item;
  }

  // The part of the day the thing could have gone missing in, at the desks the owner ticked.
  search({ last, skip } = this.state) {
    const { item, day, stops } = this.state;
    return { item, day, stops: stops.slice(last).map((stop) => (skip.includes(stop.desk?.id) ? { ...stop, desk: null } : stop)) };
  }

  places() {
    return [...new Set(this.state.stops.map(({ place }) => place))];
  }

  current() {
    return this.state.claims.find(({ claim_ref: ref }) => ref === this.state.claim);
  }

  desk(id, change) {
    this.state.desks[id] = { ...this.state.desks[id], ...change };
    this.changed();
  }

  answered() {
    const { desks } = this.state;
    return Object.keys(desks).filter((id) => ["match", "moved", "none"].includes(desks[id].status));
  }

  // Desks that something like it was passed on to, and that haven't answered yet.
  leads() {
    const heard = this.answered();
    const next = Object.values(this.state.desks).flatMap(({ candidates = [] }) => candidates.map(({ moved_to: id }) => id));
    return [...new Set(next)].filter((id) => id && !heard.includes(id));
  }

  record(entry) {
    this.state.ledger = [...this.state.ledger, entry].slice(-40);
    this.changed();
    return entry;
  }

  // The items a claim can be made on now, the one the owner picked first.
  claimable() {
    const held = Object.entries(this.state.desks).flatMap(([desk, { candidates = [] }]) =>
      candidates.filter(({ status }) => status === "held").map((candidate) => ({ desk, ...candidate })),
    );
    const { chosen } = this.state;
    return held.sort((a, b) => Number(b.item_ref === chosen) - Number(a.item_ref === chosen));
  }

  saveClaim(receipt) {
    const { claims } = this.state;
    const known = claims.find(({ claim_ref }) => claim_ref === receipt.claim_ref);
    if (known) Object.assign(known, receipt);
    else claims.push({ ...receipt, thing: this.state.item });
    this.state.claim = receipt.claim_ref;
    this.changed();
  }

  changed() {
    try {
      this.store?.setItem(STORE, JSON.stringify(this.state));
    } catch {
      // Private windows can refuse storage. The case then lasts until a reload.
    }
    this.dispatchEvent(new Event("change"));
  }
}

export const caseFile = new CaseFile();
