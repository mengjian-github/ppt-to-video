-- Ppt to Video backend tables (D1).

CREATE TABLE IF NOT EXISTS pay_orders (
  id TEXT PRIMARY KEY,
  ref TEXT UNIQUE,
  user_sub TEXT,
  email TEXT,
  tier_id TEXT NOT NULL,
  period TEXT NOT NULL,
  amount_usd REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  mode TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'stripe',
  provider_session TEXT,
  provider_customer TEXT,
  provider_subscription TEXT,
  provider_payment TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  paid_at TEXT,
  current_period_end TEXT
);

CREATE TABLE IF NOT EXISTS shipsite_plans (
  client_ref TEXT PRIMARY KEY,
  tier TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  current_period_end TEXT,
  order_id TEXT,
  mode TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS pay_events (
  id TEXT PRIMARY KEY,
  kind TEXT,
  order_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pay_refunds (
  id TEXT PRIMARY KEY,
  order_id TEXT,
  amount_usd REAL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS export_usage (
  export_id TEXT PRIMARY KEY,
  user_sub TEXT NOT NULL,
  plan_at_time TEXT NOT NULL,
  pages INTEGER NOT NULL,
  height_px INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_export_usage_user ON export_usage(user_sub, created_at);

CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  email TEXT,
  message TEXT NOT NULL,
  path TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shipsite_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  path TEXT,
  props TEXT,
  created_at TEXT NOT NULL
);
