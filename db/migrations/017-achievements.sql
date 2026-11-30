ALTER TABLE sahwa_events ADD COLUMN IF NOT EXISTS contribution_team jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(contribution_team)='array');
CREATE TABLE IF NOT EXISTS sahwa_contributions (
 id uuid PRIMARY KEY,
 volunteer_id uuid NOT NULL REFERENCES sahwa_volunteers(id) ON DELETE RESTRICT,
 record_type text NOT NULL CHECK(record_type IN ('work','honor')),
 category text NOT NULL,
 title varchar(160) NOT NULL,
 occurred_on date NOT NULL,
 unit jsonb NOT NULL CHECK(jsonb_typeof(unit)='object'),
 note varchar(600) NOT NULL DEFAULT '',
 is_test boolean NOT NULL DEFAULT false,
 approved_by varchar(160) NOT NULL,
 approved_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 revoked_reason varchar(600)
);
CREATE UNIQUE INDEX IF NOT EXISTS sahwa_contribution_work_unique ON sahwa_contributions(is_test,volunteer_id,occurred_on,lower(trim(title))) WHERE record_type='work' AND revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS sahwa_contribution_honor_unique ON sahwa_contributions(is_test,volunteer_id,category) WHERE record_type='honor' AND revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS sahwa_contribution_person_idx ON sahwa_contributions(is_test,volunteer_id,occurred_on DESC);
