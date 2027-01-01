export type Week = number | 'PRE' | 'POST'

const DAY = 86_400_000
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`)
const toDate = (ms: number) => new Date(ms).toISOString().slice(0, 10)

export function isDate(d: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(toMs(d)) && toDate(toMs(d)) === d
}

export function daysBetween(a: string, b: string) {
  return (toMs(b) - toMs(a)) / DAY
}

// Weeks run from the start date. The last one is shorter when the range is not a whole number of weeks.
export const weekCount = (start: string, end: string) => Math.floor(daysBetween(start, end) / 7) + 1

export function weekOf(date: string, start: string, end: string): Week {
  return date < start ? 'PRE' : date > end ? 'POST' : weekCount(start, date)
}

export function weekRange(week: number, start: string, end: string): [string, string] {
  const first = toMs(start) + (week - 1) * 7 * DAY
  const last = toDate(first + 6 * DAY)
  return [toDate(first), last < end ? last : end]
}

export type State = 'ACTIVE' | 'UPCOMING' | 'COMPLETED'
export const statusOf = (t: { start: string; end: string; completed: boolean }, now: string): State =>
  t.completed || now > t.end ? 'COMPLETED' : now < t.start ? 'UPCOMING' : 'ACTIVE'

// Weeks a new plan may replace: not over yet, and nothing logged in them.
export const openWeeks = (t: { start: string; end: string }, now: string, logged: Set<number>) =>
  Array.from({ length: weekCount(t.start, t.end) }, (_, i) => i + 1).filter((w) => !logged.has(w) && weekRange(w, t.start, t.end)[1] >= now)

// Local calendar date. toISOString() alone would give tomorrow's date in the evening.
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmtHours = (minutes: number) => (minutes / 60).toFixed(1)
export const fmtWeek = (w: Week) => (typeof w === 'number' ? `W${String(w).padStart(2, '0')}` : w)
export const fmtDay = (d: string) =>
  new Date(toMs(d)).toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' }).toUpperCase()
