import { askArchitect, canPlan, refundCredit, savePlans, takeCredit, weekPlans } from '@/lib/architect'
import { query } from '@/lib/db'
import { LEVELS } from '@/lib/plan'
import { findTracker } from '@/lib/tracker'
import { openWeeks, statusOf, today, weekOf } from '@/lib/weeks'

const fail = (error: string, status = 400) => Response.json({ error }, { status })

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const text = (k: string) => (typeof body?.[k] === 'string' ? body[k].trim() : '')
  const t = await findTracker(text('tracker'))
  if (!t) return fail('Not found', 404)
  if (!canPlan(t)) return fail('Mission Architect plans Creativity and Activity experiences.')
  if (statusOf(t, today()) === 'COMPLETED') return fail('This experience is completed.')

  // Recalibrating reuses the brief saved with the roadmap.
  const remaining = body.mode === 'remaining'
  const brief = remaining ? { goal: t.planGoal ?? '', level: t.planLevel ?? '', gear: t.planGear ?? '' } : { goal: text('goal'), level: text('level'), gear: text('gear') }
  if (remaining && !brief.goal) return fail('Generate a roadmap first.')
  if (brief.goal.length < 5 || brief.goal.length > 300) return fail('Goal must be 5 to 300 characters.')
  if (!LEVELS.includes(brief.level)) return fail('Pick a skill level.')
  if (brief.gear.length > 200) return fail('Gear must be 200 characters or fewer.')
  if (!process.env.GEMINI_API_KEY) return fail('GEMINI_API_KEY is missing. Add it to .env.local, then restart the app.', 503)

  const logs = await query<{ date: string; minutes: number }>('SELECT entry_date::text AS date, minutes FROM log_entries WHERE tracker_id = $1', [t.id])
  const minutes = new Map<number, number>()
  for (const l of logs) {
    const w = weekOf(l.date, t.start, t.end) as number
    minutes.set(w, (minutes.get(w) ?? 0) + l.minutes)
  }
  const all = Array.from({ length: t.weeks }, (_, i) => i + 1)
  const weeks = remaining ? openWeeks(t, today(), new Set(minutes.keys())) : all
  if (!weeks.length) return fail('No empty weeks are left to recalibrate.')
  const plans = remaining ? await weekPlans(t.id) : []
  const history = remaining ? all.filter((w) => !weeks.includes(w))
    .map((w) => ({ week: w, hoursLogged: (minutes.get(w) ?? 0) / 60, objective: plans.find((p) => p.week === w)?.objective ?? null })) : []

  if (!(await takeCredit())) return fail('No AI credits left.', 429)
  // Failures give the credit back. An off-topic goal does not: the model was used.
  try {
    const answer = await askArchitect(t, brief, weeks, history)
    if (!answer) throw new Error('Gemini returned an incomplete roadmap')
    if ('rejected' in answer) return fail(`Not a CAS goal: ${answer.rejected}`, 422)
    await savePlans(t, brief, answer.plans)
    return Response.json({ ok: true })
  } catch (e) {
    await refundCredit()
    console.error('Mission Architect failed:', e instanceof Error ? e.message : e)
    return fail('Gemini did not return a usable roadmap. No credit was used. Try again.', 502)
  }
}
