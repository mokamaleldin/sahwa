-- A versioned financial aggregate per realm. Each command commits its state and audit entry atomically.
CREATE TABLE IF NOT EXISTS sahwa_finance_state (is_test boolean PRIMARY KEY, revision integer NOT NULL DEFAULT 0 CHECK(revision>=0), data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'), updated_at timestamptz NOT NULL DEFAULT now());
INSERT INTO sahwa_finance_state(is_test,data) VALUES (false,'{}'::jsonb),(true,'{}'::jsonb) ON CONFLICT(is_test) DO NOTHING;
