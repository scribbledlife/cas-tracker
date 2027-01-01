CREATE TABLE IF NOT EXISTS users (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email        text NOT NULL UNIQUE,
  display_name text NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now()
);

-- One row = one CAS experience or project
CREATE TABLE IF NOT EXISTS trackers (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title               text NOT NULL,
  strands             text[] NOT NULL CHECK (cardinality(strands) >= 1
                        AND strands <@ ARRAY['creativity','activity','service']),
  is_cas_project      boolean NOT NULL DEFAULT false,
  start_date          date NOT NULL,
  week_count          smallint NOT NULL CHECK (week_count BETWEEN 1 AND 104),
  weekly_goal_minutes integer NOT NULL CHECK (weekly_goal_minutes > 0),
  created_at          timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trackers_user ON trackers (user_id);
-- Added after V1. Older rows get the end date their week count implied.
ALTER TABLE trackers ADD COLUMN IF NOT EXISTS end_date date;
ALTER TABLE trackers ADD COLUMN IF NOT EXISTS completed boolean NOT NULL DEFAULT false;  -- marked by hand
UPDATE trackers SET end_date = start_date + week_count * 7 - 1 WHERE end_date IS NULL;
-- What the roadmap was generated from, reused when recalibrating
ALTER TABLE trackers ADD COLUMN IF NOT EXISTS plan_goal text;
ALTER TABLE trackers ADD COLUMN IF NOT EXISTS plan_level text;
ALTER TABLE trackers ADD COLUMN IF NOT EXISTS plan_gear text;

CREATE TABLE IF NOT EXISTS ai_credits (
  user_id           uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  credits_remaining integer NOT NULL DEFAULT 10 CHECK (credits_remaining >= 0),
  credits_total     integer NOT NULL DEFAULT 10
);

CREATE TABLE IF NOT EXISTS log_entries (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_id uuid NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  minutes    integer NOT NULL CHECK (minutes BETWEEN 1 AND 1440),
  work_done  text NOT NULL CHECK (length(trim(work_done)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS log_entries_tracker_date ON log_entries (tracker_id, entry_date);

CREATE TABLE IF NOT EXISTS reflections (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_id uuid NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  week_no    smallint NOT NULL CHECK (week_no >= 1),
  body       text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tracker_id, week_no)
);

CREATE TABLE IF NOT EXISTS evidence (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tracker_id    uuid NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  item_type     text NOT NULL CHECK (item_type IN ('file','link','note')),
  category      text NOT NULL CHECK (category IN
                  ('photo','video','circuit','code','document','supervisor','other')),
  title         text NOT NULL CHECK (length(trim(title)) > 0),
  description   text NOT NULL DEFAULT '',
  evidence_date date NOT NULL,
  url           text CHECK (url ~* '^https?://'),
  original_name text,
  storage_key   text UNIQUE,
  mime_type     text,
  size_bytes    bigint CHECK (size_bytes > 0),
  created_at    timestamptz NOT NULL DEFAULT now(),
  deleted_at    timestamptz,  -- set = in Trash
  CHECK (item_type <> 'link' OR url IS NOT NULL),
  CHECK (item_type <> 'file' OR (storage_key IS NOT NULL AND original_name IS NOT NULL
         AND mime_type IS NOT NULL AND size_bytes IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS evidence_tracker_date ON evidence (tracker_id, evidence_date);

CREATE TABLE IF NOT EXISTS learning_outcomes (
  id    smallint PRIMARY KEY,
  label text NOT NULL
);

-- Planned milestone for one week. Weeks without a row have no plan.
CREATE TABLE IF NOT EXISTS week_plans (
  tracker_id         uuid NOT NULL REFERENCES trackers(id) ON DELETE CASCADE,
  week_no            smallint NOT NULL CHECK (week_no >= 1),
  objective          text NOT NULL,
  suggested_evidence text NOT NULL,
  target_outcome     smallint REFERENCES learning_outcomes(id),
  PRIMARY KEY (tracker_id, week_no)
);

CREATE TABLE IF NOT EXISTS reflection_outcomes (
  reflection_id uuid NOT NULL REFERENCES reflections(id) ON DELETE CASCADE,
  outcome_id    smallint NOT NULL REFERENCES learning_outcomes(id),
  PRIMARY KEY (reflection_id, outcome_id)
);

CREATE TABLE IF NOT EXISTS evidence_outcomes (
  evidence_id uuid NOT NULL REFERENCES evidence(id) ON DELETE CASCADE,
  outcome_id  smallint NOT NULL REFERENCES learning_outcomes(id),
  PRIMARY KEY (evidence_id, outcome_id)
);
