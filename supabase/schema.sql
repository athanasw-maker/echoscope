-- Echoscope Supabase (PostgreSQL) Schema
-- Paste and run this in Supabase Dashboard -> SQL Editor -> New Query

CREATE TABLE IF NOT EXISTS public.users (
  user_id TEXT PRIMARY KEY,
  user_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  last_synced_at BIGINT NOT NULL,
  auth_provider TEXT NOT NULL DEFAULT 'local' CHECK (auth_provider IN ('local', 'google')),
  password_hash TEXT,
  cache_pin_hash TEXT,
  last_analysis_json TEXT,
  created_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  cache_unlocked_until BIGINT NOT NULL DEFAULT 0,
  created_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON public.sessions(user_id);

CREATE TABLE IF NOT EXISTS public.contacts (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  saved_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  call_count INTEGER NOT NULL DEFAULT 0,
  last_call_at BIGINT,
  added_at BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contacts_owner ON public.contacts(owner_user_id);

CREATE TABLE IF NOT EXISTS public.sms_logs (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  contact_id TEXT NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  snippet TEXT NOT NULL,
  timestamp BIGINT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sms_owner ON public.sms_logs(owner_user_id);
CREATE INDEX IF NOT EXISTS idx_sms_contact ON public.sms_logs(contact_id);

CREATE TABLE IF NOT EXISTS public.cache_entries (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  saved_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  category TEXT NOT NULL,
  deleted_at BIGINT NOT NULL,
  days_inactive_at_deletion INTEGER NOT NULL,
  interaction_pct_at_deletion DOUBLE PRECISION NOT NULL,
  total_interactions_at_deletion INTEGER NOT NULL,
  owner_user_name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  timeframe_used_days INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_cache_owner ON public.cache_entries(owner_user_id, deleted_at DESC);

CREATE TABLE IF NOT EXISTS public.recovery_requests (
  id TEXT PRIMARY KEY,
  owner_user_id TEXT NOT NULL REFERENCES public.users(user_id) ON DELETE CASCADE,
  requester_user_name TEXT NOT NULL,
  device_type TEXT NOT NULL CHECK (device_type IN ('iPhone', 'Android')),
  device_model TEXT NOT NULL,
  reason TEXT NOT NULL,
  requested_at BIGINT NOT NULL,
  wait_hours_applied INTEGER NOT NULL,
  unlock_at BIGINT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'released', 'fulfilled')),
  last_clue_searched TEXT,
  matched_count INTEGER
);

CREATE INDEX IF NOT EXISTS idx_recovery_owner ON public.recovery_requests(owner_user_id, requested_at DESC);

-- Enable Row Level Security so public anon browser keys cannot read or mutate user tables directly.
-- The Echoscope backend connects with SUPABASE_SERVICE_ROLE_KEY on the server side only.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sms_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cache_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_requests ENABLE ROW LEVEL SECURITY;
