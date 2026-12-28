-- Organizational history timeline: notes and end_reason on role assignments,
-- and nullable joined_on date on volunteers (never inventing fake dates).
-- Additive and re-runnable. Statements must not contain semicolons.

ALTER TABLE sahwa_role_assignments ADD COLUMN IF NOT EXISTS notes varchar(500) NOT NULL DEFAULT '';
ALTER TABLE sahwa_role_assignments ADD COLUMN IF NOT EXISTS end_reason varchar(200) NOT NULL DEFAULT '';
ALTER TABLE sahwa_volunteers ADD COLUMN IF NOT EXISTS joined_on date
