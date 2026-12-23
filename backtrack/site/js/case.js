// One owner's search: what they lost, where they went, what each desk said, and any claim.
// Kept for this tab only, so a reload doesn't lose a claim reference.

const STORE = "backtrack-case";

const blank = () => ({
  item: null,
  day: null,
  stops: [],
  // Whether the registry has said which desk covers each stop.
  mapped: false,
  desks: {},
  chosen: null,
  claims: [],
  reports: [],
  // What the page last handed to the agents to send out, for the "what each desk saw" list.
  outgoing: null,
  ledger: [],
});

export class CaseFile extends EventTarget {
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

  reset() {
    this.update(blank());
  }

  desk(id, change) {
    this.state.desks[id] = { ...this.state.desks[id], ...change };
    this.changed();
  }

  answered() {
    const { desks } = this.state;
    return Object.keys(desks).filter((id) => ["match", "moved", "none"].includes(desks[id].status));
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
    else claims.push(receipt);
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
