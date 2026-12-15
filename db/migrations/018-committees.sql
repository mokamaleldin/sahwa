CREATE TABLE IF NOT EXISTS sahwa_committee_records (
  id uuid PRIMARY KEY,
  team text NOT NULL CHECK (team IN ('programs','expansion')),
  kind text NOT NULL,
  data jsonb NOT NULL,
  is_test boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_committee_records_team_idx
  ON sahwa_committee_records (is_test,team,updated_at DESC);
