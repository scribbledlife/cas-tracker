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

export function weekOf(date: string, start: string, count: number): Week {
  const week = Math.floor(daysBetween(start, date) / 7) + 1
  return week < 1 ? 'PRE' : week > count ? 'POST' : week
}

export function weekRange(week: number, start: string): [string, string] {
  const first = toMs(start) + (week - 1) * 7 * DAY
  return [toDate(first), toDate(first + 6 * DAY)]
}

// Local calendar date. toISOString() alone would give tomorrow's date in the evening.
export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const fmtHours = (minutes: number) => (minutes / 60).toFixed(1)
export const fmtWeek = (w: Week) => (typeof w === 'number' ? `W${String(w).padStart(2, '0')}` : w)
export const fmtDay = (d: string) =>
  new Date(toMs(d)).toLocaleDateString('en-US', { month: 'short', day: '2-digit', timeZone: 'UTC' }).toUpperCase()
