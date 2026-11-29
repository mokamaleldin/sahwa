ALTER TABLE sahwa_account_sessions ADD COLUMN IF NOT EXISTS preview_volunteer_id uuid;
ALTER TABLE sahwa_account_sessions ADD COLUMN IF NOT EXISTS preview_expires_at timestamptz;
