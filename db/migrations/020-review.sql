-- Private records are never copied to the generic forms inbox or public audit feed.
CREATE TABLE IF NOT EXISTS sahwa_complaints (
  id uuid PRIMARY KEY,
  is_test boolean NOT NULL,
  submitted_by uuid NOT NULL REFERENCES sahwa_volunteers(id),
  subject_id uuid REFERENCES sahwa_volunteers(id),
  entity text,
  subject_label text NOT NULL,
  about_general boolean NOT NULL,
  details text NOT NULL CHECK (char_length(details) BETWEEN 1 AND 3000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((subject_id IS NULL) <> (entity IS NULL))
);
CREATE INDEX IF NOT EXISTS sahwa_complaints_list_idx ON sahwa_complaints(is_test,created_at DESC);

-- One immutable change per revision. Competing edits cannot occupy the same revision.
CREATE TABLE IF NOT EXISTS sahwa_warning_changes (
  volunteer_id uuid NOT NULL REFERENCES sahwa_volunteers(id),
  is_test boolean NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  active_count integer NOT NULL CHECK (active_count BETWEEN 0 AND 3),
  operation text NOT NULL CHECK (operation IN ('issue','revoke')),
  reason text NOT NULL,
  actor_id uuid NOT NULL,
  actor_label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (is_test,volunteer_id,revision)
);
