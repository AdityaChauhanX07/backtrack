// Puts what the registry and the desks sent back into the case. It arrives as private
// context, so it is checked here: another site wrote it.

import { caseFile } from "./case.js";
import { verifyRecord } from "./olpk/custody.js";
import { isPublicSummary } from "./olpk/disclosure.js";
import { PARTNERS } from "./partners.js";

const byUrl = new Map(Object.values(PARTNERS).map((partner) => [partner.url, partner]));
const MAX_CANDIDATES = 5;

const line = (value, length = 120) => (typeof value === "string" ? value.slice(0, length) : "");

export function applyDeskMap(map) {
  const listed = new Map((map.desks ?? []).map((entry) => [entry.desk, entry]));
  const covers = new Map((map.places ?? []).map(({ place, desk }) => [place, desk]));
  // The runtime keeps private context for the whole chat, so this can be an older journey's.
  if (!caseFile.state.stops.every(({ place }) => covers.has(place))) return;
  const describe = (url) => {
    // The network file names the desks Backtrack may contact, so an unknown one is left out.
    const partner = byUrl.get(url);
    const entry = listed.get(url);
    if (!partner || !entry) return null;
    const next = byUrl.get(entry.transfers_to);
    return {
      id: partner.id,
      name: partner.name,
      holding_days: Number(entry.holding_days),
      after_holding: line(entry.after_holding),
      transfers_to: next ? { id: next.id, name: next.name } : null,
    };
  };
  caseFile.update({
    mapped: true,
    stops: caseFile.state.stops.map((stop) => ({ ...stop, desk: describe(covers.get(stop.place)) })),
  });
}

function readCandidate({ item_ref, summary, status, moved_to, custody, custody_ref }) {
  const next = status === "moved" ? byUrl.get(moved_to?.network) : null;
  return {
    item_ref: line(item_ref, 30),
    summary: line(summary),
    status: status === "moved" ? "moved" : "held",
    custody_ref: line(custody_ref, 30) || null,
    moved_to: next?.id ?? null,
    moved_on: next && custody ? line(custody.moved_on, 30) : null,
  };
}

export function applyResults(id, { candidates, error }) {
  if (error) return caseFile.desk(id, { status: "error", note: line(error, 200), candidates: [] });
  const sent = (Array.isArray(candidates) ? candidates : []).slice(0, MAX_CANDIDATES).map(readCandidate);
  // A summary in anything but public words could be a message to the owner, such as a fee to pay.
  const read = sent.filter(({ summary }) => isPublicSummary(summary));
  if (sent.length && !read.length) {
    return caseFile.desk(id, { status: "error", note: `${PARTNERS[id].name} sent a description that breaks the network's rules, so it isn't shown.`, candidates: [] });
  }
  const status = read.some((candidate) => candidate.status === "held") ? "match" : read.length ? "moved" : "none";
  caseFile.desk(id, { status, candidates: read, note: null, proof: null });
  const record = candidates?.find((candidate) => candidate.custody)?.custody;
  if (record) checkCustody(id, record);
}

// The desk that let go of the item signs for it. Its key is on its own site.
async function checkCustody(id, record) {
  const partner = PARTNERS[id];
  let proof = "unchecked";
  try {
    const response = await fetch(`${new URL(partner.url).origin}/.well-known/olpk-desk.json`, { credentials: "omit" });
    const { keys } = await response.json();
    proof = record.from_desk === partner.url && (await verifyRecord(record, keys)) ? "signed" : "bad";
  } catch {
    // The desk went offline after it answered. The page then says the record wasn't checked.
  }
  caseFile.desk(id, { proof });
}

const CLAIM_STATES = ["submitted", "under_review", "more_evidence", "approved", "rejected", "pickup_booked", "released"];

export function applyReceipt(receipt) {
  if (!Object.hasOwn(PARTNERS, receipt?.desk)) return;
  const { desk } = receipt;
  if (receipt.report_ref) {
    const report = { desk, report_ref: line(receipt.report_ref, 20), expires_on: line(receipt.expires_on, 10) };
    caseFile.update({ reports: [...caseFile.state.reports.filter((made) => made.report_ref !== report.report_ref), report] });
    return;
  }
  if (!CLAIM_STATES.includes(receipt.state)) return;
  const claim = { desk, claim_ref: line(receipt.claim_ref, 20), state: receipt.state };
  for (const [field, length] of Object.entries({ summary: 120, item_ref: 30, slot: 16, code: 8, address: 120 })) {
    if (receipt[field]) claim[field] = line(receipt[field], length);
  }
  caseFile.saveClaim(claim);
}
