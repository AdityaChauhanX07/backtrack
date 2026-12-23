export interface Env {
  DB: D1Database;
  DESK_SECRET: string;
  SIGNING_KEY: string;
  STAFF_PASSPHRASE?: string;
}

export interface PeerDesk {
  name: string;
  origin: string;
  network: string;
}

export interface DeskConfig {
  id: string;
  name: string;
  origin: string;
  network: string;
  claim_prefix: string;
  address: string;
  hours: string;
  timezone: string;
  covers: string[];
  areas: string[];
  holding_days: number;
  after_holding: string;
  transfers_to: PeerDesk | null;
  accepts_from: PeerDesk[];
  pickup: { weekdays: number[]; times: string[] };
  demo: boolean;
}

export type PrivateDetails = Partial<
  Record<"attachment" | "contents" | "marking" | "serial" | "lining" | "brand", string>
>;

export interface ItemRow {
  item_ref: string;
  category: string;
  kind: string;
  colour: string;
  family: string;
  size: string | null;
  area: string;
  found_at: string;
  received_at: string;
  status: "held" | "moved" | "released";
  custody_ref: string | null;
  in_person: number;
  private_enc: string;
  logged_by: string;
}

export type ClaimState =
  | "submitted"
  | "under_review"
  | "more_evidence"
  | "approved"
  | "rejected"
  | "pickup_booked"
  | "released"
  | "expired";

export interface ClaimRow {
  claim_ref: string;
  item_ref: string;
  state: ClaimState;
  evidence: "strong" | "partial" | "weak";
  matched: number;
  asked: number;
  answers_enc: string | null;
  contact_enc: string | null;
  created_at: string;
  updated_at: string;
  expires_at: string;
  seeded: number;
}

export interface CustodyRecord {
  custody_ref: string;
  item_ref: string;
  new_item_ref: string;
  from_desk: string;
  to_desk: string;
  moved_on: string;
  reason: string;
  item_digest: string;
  alg: "Ed25519";
  key_id: string;
  signature: string;
}

// An answer the caller is meant to see, with the status to send it on.
export class Refusal extends Error {
  status: number;
  field?: string;

  constructor(status: number, message: string, field?: string) {
    super(message);
    this.status = status;
    this.field = field;
  }
}
