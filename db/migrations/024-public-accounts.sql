-- Unified public student accounts, international phone login, email verification,
-- password recovery tokens, and controlled university addition requests.
-- Additive and re-runnable. Statements must not contain semicolons.

ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS account_type text NOT NULL DEFAULT 'volunteer' CHECK (account_type IN ('owner', 'volunteer', 'student'));
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS phone_e164 varchar(24);
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS pending_email varchar(254);
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS university varchar(120) NOT NULL DEFAULT '';
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS gender text CHECK (gender IS NULL OR gender IN ('شاب', 'بنت'));
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false;
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;
ALTER TABLE sahwa_accounts ADD COLUMN IF NOT EXISTS is_demo boolean NOT NULL DEFAULT false;

UPDATE sahwa_accounts SET account_type = 'owner' WHERE is_owner = true AND account_type <> 'owner';
UPDATE sahwa_accounts SET account_type = 'volunteer' WHERE volunteer_id IS NOT NULL AND is_owner = false AND account_type = 'student';
UPDATE sahwa_accounts SET email_verified_at = COALESCE(email_verified_at, created_at) WHERE email IS NOT NULL AND (is_owner = true OR volunteer_id IS NOT NULL);

CREATE UNIQUE INDEX IF NOT EXISTS sahwa_accounts_phone_e164_unique ON sahwa_accounts(phone_e164) WHERE phone_e164 IS NOT NULL;
CREATE INDEX IF NOT EXISTS sahwa_accounts_type_idx ON sahwa_accounts(account_type, status);

CREATE TABLE IF NOT EXISTS sahwa_auth_tokens (
  token_hash char(64) PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES sahwa_accounts(id) ON DELETE CASCADE,
  purpose text NOT NULL CHECK (purpose IN ('verify_email', 'change_email', 'reset_password')),
  target_email varchar(254),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_auth_tokens_account_idx ON sahwa_auth_tokens(account_id, purpose);

CREATE TABLE IF NOT EXISTS sahwa_university_requests (
  id uuid PRIMARY KEY,
  university_name varchar(160) NOT NULL,
  city varchar(80) NOT NULL DEFAULT '',
  requester_account_id uuid REFERENCES sahwa_accounts(id) ON DELETE SET NULL,
  requester_email varchar(254) NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by varchar(160) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_university_requests_status_idx ON sahwa_university_requests(status, created_at DESC)
