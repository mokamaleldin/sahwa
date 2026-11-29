ALTER TABLE sahwa_form_submissions ADD COLUMN IF NOT EXISTS relation_access jsonb NOT NULL DEFAULT '{}'::jsonb;
