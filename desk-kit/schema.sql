-- Columns ending in _enc hold AES-GCM ciphertext. No public endpoint selects them.

CREATE TABLE IF NOT EXISTS items (
  item_ref     TEXT PRIMARY KEY,
  category     TEXT NOT NULL,
  kind         TEXT NOT NULL,
  colour       TEXT NOT NULL,
  family       TEXT NOT NULL,
  size         TEXT,
  area         TEXT NOT NULL,
  found_at     TEXT NOT NULL,
  received_at  TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'held',
  custody_ref  TEXT,
  in_person    INTEGER NOT NULL DEFAULT 0,
  private_enc  TEXT NOT NULL,
  logged_by    TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS items_search ON items (category, found_at);

CREATE TABLE IF NOT EXISTS custody (
  custody_ref  TEXT PRIMARY KEY,
  item_ref     TEXT NOT NULL,
  direction    TEXT NOT NULL,
  record       TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claims (
  claim_ref    TEXT PRIMARY KEY,
  item_ref     TEXT NOT NULL,
  state        TEXT NOT NULL DEFAULT 'submitted',
  evidence     TEXT NOT NULL,
  matched      INTEGER NOT NULL,
  asked        INTEGER NOT NULL,
  answers_enc  TEXT,
  contact_enc  TEXT,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  seeded       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS claims_item ON claims (item_ref);

CREATE TABLE IF NOT EXISTS reports (
  report_ref   TEXT PRIMARY KEY,
  category     TEXT NOT NULL,
  kind         TEXT,
  family       TEXT,
  lost_from    TEXT NOT NULL,
  lost_to      TEXT NOT NULL,
  contact_enc  TEXT NOT NULL,
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  seeded       INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS pickups (
  claim_ref    TEXT PRIMARY KEY,
  slot         TEXT NOT NULL,
  code_hash    TEXT NOT NULL,
  request_key  TEXT NOT NULL,
  state        TEXT NOT NULL DEFAULT 'booked'
);

CREATE TABLE IF NOT EXISTS limits (
  bucket         TEXT PRIMARY KEY,
  count          INTEGER NOT NULL,
  window_start   INTEGER NOT NULL,
  cooldown_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL,
  actor   TEXT NOT NULL,
  action  TEXT NOT NULL,
  ref     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
