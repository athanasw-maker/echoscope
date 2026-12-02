CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,
  user_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  last_synced_at INTEGER NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local', 'google')),
  password_hash TEXT,
  cache_pin_hash TEXT,
  last_analysis_json TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  cache_unlocked_until INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);

CREATE TABLE IF NOT EXISTS contacts (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  saved_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0,
  last_call_at INTEGER,
  added_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contacts_owner ON contacts(owner_user_id);

CREATE TABLE IF NOT EXISTS sms_logs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  contact_id TEXT NOT NULL REFERENCES contacts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  snippet TEXT NOT NULL,
  timestamp INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sms_owner ON sms_logs(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_sms_contact ON sms_logs(contact_id);

CREATE TABLE IF NOT EXISTS cache_entries (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  saved_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  deleted_at INTEGER NOT NULL,
  days_inactive_at_deletion INTEGER NOT NULL,
  interaction_pct_at_deletion REAL NOT NULL,
  total_interactions_at_deletion INTEGER NOT NULL,
  owner_user_name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  timeframe_used_days INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cache_owner ON cache_entries(owner_user_id, deleted_at DESC);

CREATE TABLE IF NOT EXISTS recovery_requests (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  requester_user_name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  reason TEXT NOT NULL,
  requested_at INTEGER NOT NULL,
  wait_hours_applied INTEGER NOT NULL,
  unlock_at INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'released', 'fulfilled')),
  last_clue_searched TEXT,
  matched_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_recovery_owner ON recovery_requests(owner_user_id, requested_at DESC);
