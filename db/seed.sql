INSERT INTO learning_outcomes (id, label) VALUES
  (1, 'Strengths and areas for growth'),
  (2, 'Challenges taken on, new skills'),
  (3, 'Initiated and planned'),
  (4, 'Commitment and perseverance'),
  (5, 'Working collaboratively'),
  (6, 'Issues of global significance'),
  (7, 'Ethics of choices and actions')
ON CONFLICT DO NOTHING;

WITH u AS (
  INSERT INTO users (id, email, display_name) VALUES
    ('00000000-0000-4000-8000-000000000001', 'me@localhost', 'Me')
  ON CONFLICT DO NOTHING RETURNING id)
INSERT INTO trackers (id, user_id, title, strands, is_cas_project, start_date, end_date, week_count, weekly_goal_minutes)
SELECT '00000000-0000-4000-8000-000000000002'::uuid, id, 'Electronics', '{creativity}'::text[], true, '2027-01-04'::date, '2027-02-28'::date, 8, 120 FROM u
ON CONFLICT DO NOTHING;

INSERT INTO ai_credits (user_id) SELECT id FROM users ON CONFLICT DO NOTHING;
