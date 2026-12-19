-- Buki D1 Schema (Zero-Waste Digital Bouquet Simulator)
-- Privacy-first: raw IP addresses are never stored; only daily salted SHA-256 hashes.

CREATE TABLE IF NOT EXISTS bouquets (
  id TEXT PRIMARY KEY,
  config_json TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  recipient_name TEXT NOT NULL DEFAULT '',
  sender_name TEXT NOT NULL DEFAULT '',
  flower_count INTEGER NOT NULL CHECK (flower_count >= 1 AND flower_count <= 14),
  views INTEGER NOT NULL DEFAULT 0,
  loves INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_bouquets_created_at ON bouquets (created_at DESC);

CREATE TABLE IF NOT EXISTS global_stats (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total_bouquets INTEGER NOT NULL DEFAULT 0,
  total_flowers_saved INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

INSERT OR IGNORE INTO global_stats (id, total_bouquets, total_flowers_saved)
VALUES (1, 0, 0);

CREATE TABLE IF NOT EXISTS rate_limits (
  ip_hash TEXT NOT NULL,
  window_key TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (ip_hash, window_key)
);

CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits (window_key);
