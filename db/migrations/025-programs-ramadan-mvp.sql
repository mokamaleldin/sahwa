-- Modular Program Management & Ramadan Program MVP schema.
-- Supports multiple programs/seasons, daily tasks, auditable points ledger,
-- personal puzzles, streaks, challenges, daily quizzes, educational series,
-- optional football tournament, and community impact challenge.
-- Additive and re-runnable. Statements must not contain semicolons.

CREATE TABLE IF NOT EXISTS sahwa_programs (
  id uuid PRIMARY KEY,
  slug varchar(64) NOT NULL UNIQUE CHECK (slug = lower(slug) AND slug ~ '^[a-z0-9][a-z0-9-]{1,63}$'),
  name varchar(140) NOT NULL,
  subtitle varchar(240) NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  banner_url varchar(500) NOT NULL DEFAULT '',
  accent_color varchar(24) NOT NULL DEFAULT '#752026',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'coming_soon', 'active', 'completed', 'archived', 'hidden')),
  start_date date,
  end_date date,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  timezone varchar(64) NOT NULL DEFAULT 'Europe/Istanbul',
  is_public boolean NOT NULL DEFAULT true,
  show_on_home boolean NOT NULL DEFAULT false,
  show_in_nav boolean NOT NULL DEFAULT true,
  registration_open boolean NOT NULL DEFAULT true,
  submissions_open boolean NOT NULL DEFAULT true,
  rankings_visible boolean NOT NULL DEFAULT true,
  features jsonb NOT NULL DEFAULT '{"tasks":true,"puzzles":true,"streaks":true,"challenges":true,"quizzes":true,"series":true,"football":false,"communityProjects":false}'::jsonb,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_demo boolean NOT NULL DEFAULT false,
  created_by varchar(160) NOT NULL DEFAULT '',
  updated_by varchar(160) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_seasons (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  slug varchar(64) NOT NULL,
  title varchar(120) NOT NULL,
  start_date date,
  end_date date,
  is_current boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('draft', 'active', 'completed', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (program_id, slug)
);
CREATE INDEX IF NOT EXISTS sahwa_program_seasons_current_idx ON sahwa_program_seasons(program_id, is_current);

CREATE TABLE IF NOT EXISTS sahwa_program_participants (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES sahwa_accounts(id) ON DELETE CASCADE,
  university varchar(120) NOT NULL,
  total_points integer NOT NULL DEFAULT 0,
  completed_tasks_count integer NOT NULL DEFAULT 0,
  completed_puzzles_count integer NOT NULL DEFAULT 0,
  current_streak integer NOT NULL DEFAULT 0,
  longest_streak integer NOT NULL DEFAULT 0,
  active_days integer NOT NULL DEFAULT 0,
  last_active_date date,
  share_preferences jsonb NOT NULL DEFAULT '{"showPoints":true,"showRank":true,"showPuzzles":true,"showStreak":true}'::jsonb,
  is_demo boolean NOT NULL DEFAULT false,
  joined_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, account_id)
);
CREATE INDEX IF NOT EXISTS sahwa_program_participants_season_idx ON sahwa_program_participants(season_id, university);
CREATE INDEX IF NOT EXISTS sahwa_program_participants_account_idx ON sahwa_program_participants(account_id);

CREATE TABLE IF NOT EXISTS sahwa_program_task_categories (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  slug varchar(64) NOT NULL,
  title varchar(120) NOT NULL,
  description varchar(300) NOT NULL DEFAULT '',
  sort_order integer NOT NULL DEFAULT 10,
  UNIQUE (program_id, slug)
);

CREATE TABLE IF NOT EXISTS sahwa_program_tasks (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  category_id uuid REFERENCES sahwa_program_task_categories(id) ON DELETE SET NULL,
  title varchar(160) NOT NULL,
  description varchar(600) NOT NULL DEFAULT '',
  points integer NOT NULL DEFAULT 1 CHECK (points >= 0 AND points <= 500),
  available_from date,
  available_to date,
  is_daily boolean NOT NULL DEFAULT true,
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order integer NOT NULL DEFAULT 100,
  puzzle_weight integer NOT NULL DEFAULT 1 CHECK (puzzle_weight >= 0 AND puzzle_weight <= 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_program_tasks_season_idx ON sahwa_program_tasks(season_id, status, sort_order);

CREATE TABLE IF NOT EXISTS sahwa_program_task_completions (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES sahwa_program_participants(id) ON DELETE CASCADE,
  task_id uuid NOT NULL REFERENCES sahwa_program_tasks(id) ON DELETE CASCADE,
  completion_date date NOT NULL,
  points_awarded integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (participant_id, task_id, completion_date)
);
CREATE INDEX IF NOT EXISTS sahwa_program_task_completions_participant_idx ON sahwa_program_task_completions(participant_id, completion_date DESC);

CREATE TABLE IF NOT EXISTS sahwa_program_points_ledger (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  participant_id uuid REFERENCES sahwa_program_participants(id) ON DELETE SET NULL,
  university varchar(120) NOT NULL,
  scope text NOT NULL CHECK (scope IN ('participant', 'university')),
  source_type text NOT NULL CHECK (source_type IN ('task', 'challenge', 'quiz', 'episode', 'series', 'streak', 'football', 'community_project', 'admin_adjustment', 'reversal')),
  source_id uuid,
  points integer NOT NULL,
  activity_date date NOT NULL,
  reason varchar(300) NOT NULL DEFAULT '',
  created_by varchar(160) NOT NULL DEFAULT 'system',
  reversed_of_id uuid REFERENCES sahwa_program_points_ledger(id) ON DELETE SET NULL,
  reversed_at timestamptz,
  is_demo boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_program_points_ledger_rank_idx ON sahwa_program_points_ledger(season_id, university, activity_date);
CREATE INDEX IF NOT EXISTS sahwa_program_points_ledger_participant_idx ON sahwa_program_points_ledger(participant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS sahwa_program_puzzles (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  title varchar(120) NOT NULL,
  image_url varchar(500) NOT NULL DEFAULT '',
  piece_count integer NOT NULL DEFAULT 9 CHECK (piece_count >= 4 AND piece_count <= 36),
  sort_order integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  completion_behavior text NOT NULL DEFAULT 'loop' CHECK (completion_behavior IN ('loop', 'stop')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_puzzle_progress (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES sahwa_program_participants(id) ON DELETE CASCADE,
  puzzle_id uuid NOT NULL REFERENCES sahwa_program_puzzles(id) ON DELETE CASCADE,
  sequence_no integer NOT NULL DEFAULT 1,
  pieces_unlocked integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (participant_id, sequence_no)
);

CREATE TABLE IF NOT EXISTS sahwa_program_challenges (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  challenge_type text NOT NULL CHECK (challenge_type IN ('daily', 'extended')),
  title varchar(160) NOT NULL,
  description varchar(600) NOT NULL DEFAULT '',
  start_date date,
  end_date date,
  metric_type text NOT NULL CHECK (metric_type IN ('tasks_count', 'daily_tasks', 'streak_days', 'episodes_count', 'quizzes_correct')),
  target_count integer NOT NULL DEFAULT 1 CHECK (target_count >= 1 AND target_count <= 1000),
  bonus_points integer NOT NULL DEFAULT 5 CHECK (bonus_points >= 0 AND bonus_points <= 500),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_challenge_completions (
  id uuid PRIMARY KEY,
  challenge_id uuid NOT NULL REFERENCES sahwa_program_challenges(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES sahwa_program_participants(id) ON DELETE CASCADE,
  period_key varchar(32) NOT NULL DEFAULT 'season',
  points_awarded integer NOT NULL DEFAULT 0,
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (challenge_id, participant_id, period_key)
);

CREATE TABLE IF NOT EXISTS sahwa_program_quizzes (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  category varchar(64) NOT NULL DEFAULT 'معرفة عامة',
  question varchar(400) NOT NULL,
  options jsonb NOT NULL,
  correct_index integer NOT NULL CHECK (correct_index >= 0 AND correct_index <= 9),
  explanation varchar(600) NOT NULL DEFAULT '',
  publish_date date NOT NULL,
  closes_at timestamptz,
  points integer NOT NULL DEFAULT 2 CHECK (points >= 0 AND points <= 100),
  max_attempts integer NOT NULL DEFAULT 1 CHECK (max_attempts >= 1 AND max_attempts <= 5),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_program_quizzes_date_idx ON sahwa_program_quizzes(season_id, publish_date DESC);

CREATE TABLE IF NOT EXISTS sahwa_program_quiz_attempts (
  id uuid PRIMARY KEY,
  quiz_id uuid NOT NULL REFERENCES sahwa_program_quizzes(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES sahwa_program_participants(id) ON DELETE CASCADE,
  selected_index integer NOT NULL,
  is_correct boolean NOT NULL,
  points_awarded integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sahwa_program_quiz_attempts_lookup_idx ON sahwa_program_quiz_attempts(quiz_id, participant_id);

CREATE TABLE IF NOT EXISTS sahwa_program_series (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  title varchar(160) NOT NULL,
  description varchar(600) NOT NULL DEFAULT '',
  cover_url varchar(500) NOT NULL DEFAULT '',
  completion_bonus_points integer NOT NULL DEFAULT 10 CHECK (completion_bonus_points >= 0 AND completion_bonus_points <= 500),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'archived')),
  sort_order integer NOT NULL DEFAULT 10,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_episodes (
  id uuid PRIMARY KEY,
  series_id uuid NOT NULL REFERENCES sahwa_program_series(id) ON DELETE CASCADE,
  title varchar(160) NOT NULL,
  episode_order integer NOT NULL DEFAULT 1,
  media_url varchar(500) NOT NULL DEFAULT '',
  content text NOT NULL DEFAULT '',
  question varchar(300) NOT NULL DEFAULT '',
  points integer NOT NULL DEFAULT 2 CHECK (points >= 0 AND points <= 100),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_episode_completions (
  id uuid PRIMARY KEY,
  episode_id uuid NOT NULL REFERENCES sahwa_program_episodes(id) ON DELETE CASCADE,
  series_id uuid NOT NULL REFERENCES sahwa_program_series(id) ON DELETE CASCADE,
  participant_id uuid NOT NULL REFERENCES sahwa_program_participants(id) ON DELETE CASCADE,
  answer_text varchar(600) NOT NULL DEFAULT '',
  points_awarded integer NOT NULL DEFAULT 0,
  completed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (episode_id, participant_id)
);

CREATE TABLE IF NOT EXISTS sahwa_program_tournaments (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  title varchar(160) NOT NULL,
  sport text NOT NULL DEFAULT 'football',
  division text NOT NULL DEFAULT 'youth' CHECK (division IN ('youth', 'women', 'mixed')),
  format text NOT NULL DEFAULT 'league' CHECK (format IN ('league', 'knockout', 'groups')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'active', 'completed', 'hidden')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_teams (
  id uuid PRIMARY KEY,
  tournament_id uuid NOT NULL REFERENCES sahwa_program_tournaments(id) ON DELETE CASCADE,
  university varchar(120) NOT NULL,
  team_name varchar(120) NOT NULL,
  representative_name varchar(120) NOT NULL DEFAULT '',
  representative_account_id uuid REFERENCES sahwa_accounts(id) ON DELETE SET NULL,
  players jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'registered' CHECK (status IN ('registered', 'approved', 'withdrawn')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_matches (
  id uuid PRIMARY KEY,
  tournament_id uuid NOT NULL REFERENCES sahwa_program_tournaments(id) ON DELETE CASCADE,
  round_label varchar(80) NOT NULL DEFAULT 'الجولة الأولى',
  home_team_id uuid REFERENCES sahwa_program_teams(id) ON DELETE SET NULL,
  away_team_id uuid REFERENCES sahwa_program_teams(id) ON DELETE SET NULL,
  match_at timestamptz,
  location varchar(160) NOT NULL DEFAULT '',
  home_score integer,
  away_score integer,
  status text NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'completed', 'approved', 'cancelled')),
  winner_bonus_points integer NOT NULL DEFAULT 0,
  approved_by varchar(160) NOT NULL DEFAULT '',
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_community_projects (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  university varchar(120) NOT NULL,
  title varchar(160) NOT NULL,
  problem_description text NOT NULL DEFAULT '',
  proposed_solution text NOT NULL DEFAULT '',
  objectives text NOT NULL DEFAULT '',
  progress_notes text NOT NULL DEFAULT '',
  evidence_url varchar(500) NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'reviewing', 'approved', 'rejected')),
  approved_points integer NOT NULL DEFAULT 0,
  is_public boolean NOT NULL DEFAULT false,
  submitted_by_account_id uuid REFERENCES sahwa_accounts(id) ON DELETE SET NULL,
  reviewed_by varchar(160) NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sahwa_program_announcements (
  id uuid PRIMARY KEY,
  program_id uuid NOT NULL REFERENCES sahwa_programs(id) ON DELETE CASCADE,
  season_id uuid NOT NULL REFERENCES sahwa_program_seasons(id) ON DELETE CASCADE,
  title varchar(160) NOT NULL,
  body text NOT NULL DEFAULT '',
  is_public boolean NOT NULL DEFAULT true,
  published_at timestamptz NOT NULL DEFAULT now(),
  created_by varchar(160) NOT NULL DEFAULT ''
);

-- Seed default configurable Ramadan program shell (draft/safe default so production stays clean until enabled by admins)
INSERT INTO sahwa_programs(
  id, slug, name, subtitle, description, status, timezone,
  is_public, show_on_home, show_in_nav, registration_open, submissions_open, rankings_visible,
  features, config
) VALUES (
  '7a0e5d4a-1b1a-4c55-9a51-0b0000000001',
  'ramadan',
  'برنامج صحوة الرمضاني',
  'منافسة طلابية يومية تجمع جامعات تركيا في رمضان',
  'مساحة تفاعلية تحوّل أيام رمضان إلى مهام عملية يومية وتحديات محفزة في العبادة والعلم والعطاء وتطوير الذات، حيث يرفع كل إنجاز رصيدك الشخصي ورصيد جامعتك.',
  'active',
  'Europe/Istanbul',
  true,
  true,
  true,
  true,
  true,
  true,
  '{"tasks":true,"puzzles":true,"streaks":true,"challenges":true,"quizzes":true,"series":true,"football":true,"communityProjects":true}'::jsonb,
  '{
    "instructions": [
      "أنشئ حسابك الطلابي أو سجّل الدخول واختر جامعتك.",
      "أنجز مهامك اليومية بنقرة واحدة لتضيف نقاطًا لرصيدك ولرصيد جامعتك.",
      "أكمل قطع البازل الشخصي وحافظ على سلسلتك اليومية للمنافسة على التحديات."
    ],
    "prizes": [
      "تكريم الجامعات المتصدرة في ختام الموسم الرمضاني.",
      "شهادات تقدير وجوائز تشجيعية للطلاب المتميزين (تُعتمد التفاصيل النهائية من إدارة صحوة)."
    ],
    "faq": [
      {"q":"هل المشاركة مجانية ومفتوحة لجميع الطلاب في تركيا؟","a":"نعم، المشاركة مجانية ومتاحة لجميع طلاب الجامعات في تركيا بعد إنشاء حساب طلابي."},
      {"q":"كيف تُحسب نقاط الجامعة؟","a":"كل مهمة يومية أو تحدٍ تنجزه يضيف نقاطًا لرصيدك الشخصي ولرصيد جامعتك في السباق الجامعي."}
    ],
    "streakMilestones": [{"days":7,"bonus":10,"label":"سلسلة ٧ أيام متواصلة"}]
  }'::jsonb
) ON CONFLICT (slug) DO NOTHING;

INSERT INTO sahwa_program_seasons(id, program_id, slug, title, is_current, status)
VALUES (
  '7a0e5d4a-1b1a-4c55-9a51-0b0000000002',
  '7a0e5d4a-1b1a-4c55-9a51-0b0000000001',
  'ramadan-1447',
  'موسم رمضان',
  true,
  'active'
) ON CONFLICT (program_id, slug) DO NOTHING;

INSERT INTO sahwa_program_task_categories(id, program_id, slug, title, description, sort_order) VALUES
  ('7a0e5d4a-1b1a-4c55-9a51-0b0000000011', '7a0e5d4a-1b1a-4c55-9a51-0b0000000001', 'faith', 'الإيمان والعبادة', 'القرآن والأذكار والقيام والطاعات اليومية.', 10),
  ('7a0e5d4a-1b1a-4c55-9a51-0b0000000012', '7a0e5d4a-1b1a-4c55-9a51-0b0000000001', 'knowledge', 'العلم والمعرفة', 'القراءة، السلاسل التعليمية، والمحاضرات النافعة.', 20),
  ('7a0e5d4a-1b1a-4c55-9a51-0b0000000013', '7a0e5d4a-1b1a-4c55-9a51-0b0000000001', 'giving', 'الخير والعطاء', 'مساعدة الزملاء، الصدقة، إفطار صائم، والتطوع.', 30),
  ('7a0e5d4a-1b1a-4c55-9a51-0b0000000014', '7a0e5d4a-1b1a-4c55-9a51-0b0000000001', 'growth', 'تطوير الذات والصحة والرياضة', 'الرياضة، المشي، تنظيم الوقت، والعادات الإيجابية.', 40)
ON CONFLICT (program_id, slug) DO NOTHING
