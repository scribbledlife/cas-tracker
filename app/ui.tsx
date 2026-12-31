import type { CSSProperties, ReactNode } from 'react'
import { query } from '@/lib/db'
import { sectionName, type Outcome, type Tracker } from '@/lib/tracker'
import { fmtHours } from '@/lib/weeks'

export type Params = Promise<Record<string, string | undefined>>

export const step = (i: number) => ({ '--i': i }) as CSSProperties

export function Meter({ minutes, goal, label }: { minutes: number; goal: number; label: string }) {
  const segments = Math.min(32, Math.max(1, Math.ceil(goal / 30)))
  const lit = Math.floor(Math.min(1, minutes / goal) * segments)
  const extra = minutes - goal
  return (
    <div className="meter-wrap">
      <span className="label">{label}</span>
      <span className={`meter ${extra >= 0 ? 'met' : ''}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(minutes, goal)} aria-valuetext={`${fmtHours(minutes)} of ${fmtHours(goal)} hours`}>
        {Array.from({ length: segments }, (_, i) => <i key={i} className={i < lit ? 'on' : ''} style={step(i)} />)}
      </span>
      <span className="num">{fmtHours(minutes)}/{fmtHours(goal)}H{extra > 0 && <b> +{fmtHours(extra)}</b>}</span>
    </div>
  )
}

export async function totalMinutes(trackerId: string) {
  const [{ total }] = await query<{ total: number }>('SELECT coalesce(sum(minutes), 0)::int AS total FROM log_entries WHERE tracker_id = $1', [trackerId])
  return total
}

export async function Header({ t, tab }: { t: Tracker; tab: 'tracker' | 'locker' }) {
  const strand = t.strands[0]
  return (
    <header>
      <div>
        <nav aria-label="Breadcrumb" className="crumbs">
          <a href="/">CAS</a> &gt; <a href={`/s/${strand}`}>{sectionName(strand)}</a>
        </nav>
        <h1>{t.title}</h1>
      </div>
      <nav aria-label="Main" className="main-nav">
        <a href={`/t/${t.id}`} aria-current={tab === 'tracker' ? 'page' : undefined}>Tracker</a>
        <a href={`/t/${t.id}/locker`} aria-current={tab === 'locker' ? 'page' : undefined}>Locker</a>
      </nav>
      <Meter minutes={await totalMinutes(t.id)} goal={t.goal * t.weeks} label="Total" />
    </header>
  )
}

export function Status({ err, ok, children }: { err?: string; ok?: string; children?: ReactNode }) {
  return (
    <footer>
      <span role="status" className={err ? 'bad' : 'good'}>{err ? `ERROR: ${err}` : ok ?? 'READY'}</span>
      <span>{children}</span>
    </footer>
  )
}

export function OutcomeList({ all, lit }: { all: Outcome[]; lit: number[] }) {
  return (
    <ul className="outcomes">
      {all.map((o) => (
        <li key={o.id} className={lit.includes(o.id) ? 'on' : ''}>
          <i aria-hidden="true" />{o.id}. {o.label}<span className="sr">{lit.includes(o.id) ? ': tagged' : ': not tagged yet'}</span>
        </li>
      ))}
    </ul>
  )
}

export function OutcomeBoxes({ all, picked }: { all: Outcome[]; picked: number[] }) {
  return (
    <fieldset>
      <legend>Learning outcomes</legend>
      {all.map((o) => (
        <label key={o.id} className="check">
          <input type="checkbox" name="lo" value={o.id} defaultChecked={picked.includes(o.id)} />
          {o.id}. {o.label}
        </label>
      ))}
    </fieldset>
  )
}

// Original 8x8 pixel icons.
const ICONS: Record<string, string> = {
  creativity: '..####..|.#....#.|#..##..#|#.#..#.#|.#.##.#.|..####..|..#..#..|..####..',
  activity: '....##..|...##...|..##....|.######.|....##..|...##...|..##....|..#.....',
  service: '.##..##.|########|########|########|.######.|..####..|...##...|........',
  project: '.#......|.######.|.#####..|.######.|.#......|.#......|.#......|####....',
}

export function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 8 8" width="64" height="64" shapeRendering="crispEdges" aria-hidden="true" className="icon">
      {ICONS[name].split('|').flatMap((row, y) => [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)))}
    </svg>
  )
}
