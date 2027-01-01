import { query } from './db'

export type Tracker = { id: string; title: string; start: string; end: string; completed: boolean; weeks: number; goal: number; strands: string[]; project: boolean; planGoal: string | null; planLevel: string | null; planGear: string | null }
export type Outcome = { id: number; label: string }

export const STRANDS = ['creativity', 'activity', 'service']
export const SECTIONS = [...STRANDS, 'project']
export const sectionName = (s: string) => (s === 'project' ? 'CAS Project' : s[0].toUpperCase() + s.slice(1))
export const inSection = (t: Tracker, s: string) => (s === 'project' ? t.project : t.strands.includes(s))

export const isUuid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)

// V2: return the signed-in user's id here.
export const currentUserId = async () => '00000000-0000-4000-8000-000000000001'

export const listTrackers = async () =>
  query<Tracker>(
    `SELECT id, title, start_date::text AS start, end_date::text AS end, completed, week_count AS weeks, weekly_goal_minutes AS goal,
            strands, is_cas_project AS project, plan_goal AS "planGoal", plan_level AS "planLevel", plan_gear AS "planGear"
     FROM trackers WHERE user_id = $1 ORDER BY created_at`,
    [await currentUserId()],
  )

// Only ever returns the current user's trackers.
export const findTracker = async (id: string) => (await listTrackers()).find((t) => t.id === id)

export const outcomes = () => query<Outcome>('SELECT id, label FROM learning_outcomes ORDER BY id')

export const pickOutcomes = (fd: FormData) =>
  [...new Set(fd.getAll('lo').map(Number))].filter((n) => n >= 1 && n <= 7)
