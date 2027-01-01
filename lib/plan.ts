export const LEVELS = ['beginner', 'intermediate', 'advanced']

export type WeekPlan = { week: number; objective: string; evidence: string; outcome: number | null }

// The model's answer is untrusted: accept it only when it covers exactly the weeks that were asked for.
export function parsePlan(text: string, weeks: number[]): { rejected: string } | { plans: WeekPlan[] } | null {
  let data
  try { data = JSON.parse(text) } catch { return null }
  if (data?.isCas === false) return { rejected: String(data.reason || 'This is not a CAS goal.').slice(0, 200) }
  if (data?.isCas !== true || !Array.isArray(data.weeks) || data.weeks.length !== weeks.length) return null
  const clean = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 400) : '')
  const plans: WeekPlan[] = weeks.flatMap((week) => {
    const w = data.weeks.find((x: { week?: unknown } | null) => x?.week === week)
    const objective = clean(w?.objective), evidence = clean(w?.suggestedEvidence), lo = w?.targetOutcome
    return objective && evidence ? [{ week, objective, evidence, outcome: Number.isInteger(lo) && lo >= 1 && lo <= 7 ? lo : null }] : []
  })
  return plans.length === weeks.length ? { plans } : null
}
