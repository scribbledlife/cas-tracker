import type { CSSProperties, ReactNode } from 'react'
import { query } from '@/lib/db'
import { isImage, type Evidence } from '@/lib/evidence'
import { peekStored } from '@/lib/storage'
import { sectionName, type Outcome, type Tracker } from '@/lib/tracker'
import { fmtDay, fmtHours, fmtWeek, statusOf, today, weekOf } from '@/lib/weeks'

export type Params = Promise<Record<string, string | undefined>>

export const step = (i: number) => ({ '--i': i }) as CSSProperties

// Green = finished segment, amber = the one being worked on (once any time is logged), dark = empty.
export function Leds({ minutes, goal, max = 32 }: { minutes: number; goal: number; max?: number }) {
  const count = Math.min(max, Math.max(1, Math.ceil(goal / 30)))
  const size = goal / count
  const state = (i: number) => (minutes >= (i + 1) * size && goal ? 'done' : minutes && minutes >= i * size ? 'part' : '')
  return <>{Array.from({ length: count }, (_, i) => <i key={i} className={state(i)} style={step(i)} />)}</>
}

export function Meter({ minutes, goal, label, max, percent }: { minutes: number; goal: number; label: string; max?: number; percent?: boolean }) {
  const extra = minutes - goal
  return (
    <div className="meter-wrap">
      <span className="label">{label}</span>
      <span className="meter" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={goal} aria-valuenow={Math.min(minutes, goal)} aria-valuetext={`${fmtHours(minutes)} of ${fmtHours(goal)} hours`}>
        <Leds minutes={minutes} goal={goal} max={max} />
      </span>
      <span className="num">
        {fmtHours(minutes)}/{fmtHours(goal)}H
        {percent ? ` ${goal ? Math.round((minutes / goal) * 100) : 0}%` : extra > 0 && <b> +{fmtHours(extra)}</b>}
      </span>
    </div>
  )
}

export async function totalMinutes(trackerId: string, [from, to] = ['-infinity', 'infinity']) {
  const [{ total }] = await query<{ total: number }>(
    'SELECT coalesce(sum(minutes), 0)::int AS total FROM log_entries WHERE tracker_id = $1 AND entry_date BETWEEN $2::text::date AND $3::text::date', [trackerId, from, to])
  return total
}

// Week and hours cover experiences that are not completed (all of them once every one has). Outcomes count tags on evidence and reflections, across all.
export async function telemetry(trackers: Tracker[]) {
  const live = trackers
    .filter((t) => statusOf(t, today()) !== 'COMPLETED')
    .map((t) => ({ t, week: weekOf(today(), t.start, t.end) }))
    .sort((a, b) => a.t.start.localeCompare(b.t.start))
  const running = live.filter((a) => a.week !== 'PRE')
  const counted = live.length ? live.map((a) => a.t) : trackers
  const minutes = (await Promise.all(counted.map((t) => totalMinutes(t.id)))).reduce((sum, m) => sum + m, 0)
  const covered = await query<{ id: number }>(
    `SELECT o.outcome_id::int AS id FROM evidence_outcomes o JOIN evidence e ON e.id = o.evidence_id
     WHERE e.tracker_id = ANY($1::uuid[]) AND e.deleted_at IS NULL
     UNION SELECT o.outcome_id::int FROM reflection_outcomes o JOIN reflections r ON r.id = o.reflection_id
     WHERE r.tracker_id = ANY($1::uuid[])`, [trackers.map((t) => t.id)])
  const week = running.length
    ? `${fmtWeek(running[0].week)}/${String(running[0].t.weeks).padStart(2, '0')}${running.length > 1 ? ` +${running.length - 1}` : ''}`
    : live.length ? `Starts ${fmtDay(live[0].t.start)}` : trackers.length ? 'Completed' : '--'
  return { week, minutes, goal: counted.reduce((sum, t) => sum + t.goal * t.weeks, 0), covered: covered.map((r) => r.id) }
}
type Telemetry = Awaited<ReturnType<typeof telemetry>>

export function Header({ title, crumbs, tel, children }: { title: string; crumbs: [string, string?][]; tel: Telemetry; children?: ReactNode }) {
  return (
    <header className="module">
      <div className="brand">
        <Icon name="chip" size={32} />
        <div>
          <a href="/" className="logo">CAS//HQ</a>
          <h1>// {title} workstation</h1>
        </div>
      </div>
      <div className="center">
        <nav aria-label="Breadcrumb" className="crumbs">
          {crumbs.map(([name, href], i) => (
            <span key={name}>{i > 0 && <span aria-hidden="true">&gt; </span>}{href ? <a href={href}>{name}</a> : <span aria-current="page">{name}</span>}</span>
          ))}
        </nav>
        {children}
      </div>
      <dl className="readout">
        <div><dt>Week</dt><dd>{tel.week}</dd></div>
        <div><dt className="sr">Total</dt><dd><Meter minutes={tel.minutes} goal={tel.goal} label="Total" max={16} percent /></dd></div>
        <div><dt>Outcomes</dt><dd>{tel.covered.length}/7</dd></div>
      </dl>
      <span className="badge">ID: IB-2027-ELX</span>
    </header>
  )
}

export function StatePill({ t }: { t: Tracker }) {
  const state = statusOf(t, today())
  return <span className={`pill ${state.toLowerCase()}`}>[{state}]</span>
}

export const Strands = ({ t }: { t: Tracker }) => t.strands.map((x) => <abbr key={x} title={sectionName(x)} className="strand">[{x[0].toUpperCase()}]</abbr>)

export function TrackerNav({ id, tab }: { id: string; tab: 'tracker' | 'locker' }) {
  return (
    <nav aria-label="Main" className="tabs main-nav">
      <a href={`/t/${id}`} aria-current={tab === 'tracker' ? 'page' : undefined}>Tracker</a>
      <a href={`/t/${id}/locker`} aria-current={tab === 'locker' ? 'page' : undefined}>Locker</a>
    </nav>
  )
}

// Every page reads the database before this renders, so "connected" is true whenever it is on screen.
export function Status({ err, ok, tel }: { err?: string; ok?: string; tel: Telemetry }) {
  return (
    <footer>
      <span>System status: <span role="status" className={err ? 'bad' : 'good'}>{err ? `ERROR: ${err}` : ok ?? 'READY'}</span></span>
      <span>SQL persistence: <span className="good">Connected (local DB)</span></span>
      <span>CAS hours: {fmtHours(tel.minutes)} / {fmtHours(tel.goal)}H</span>
    </footer>
  )
}

export async function EvidenceCard({ e, href, selected }: { e: Evidence; href: string; selected?: boolean }) {
  const code = e.item_type === 'link' ? e.url : e.item_type === 'note' ? e.description || e.title
    : /^(text\/plain|application\/octet-stream)$/.test(e.mime_type ?? '') ? await peekStored(e.storage_key!) : ''
  return (
    <a href={href} className="ecard" aria-current={selected ? 'true' : undefined}>
      {isImage(e.mime_type) ? <img src={`/api/evidence/${e.id}`} alt="" loading="lazy" className="thumb" />
        : code && !code.includes('\0') ? <pre className="thumb">{code}</pre>
        : <span className="thumb ext">.{e.original_name?.split('.').pop()}</span>}
      <span className="ecard-top"><b>[{e.category}]</b><span>{fmtWeek(e.week)}</span></span>
      <span className="ecard-title">{e.title}</span>
      <span className="ecard-file">{e.original_name ?? `${fmtDay(e.date)} / ${e.item_type}`}</span>
      <span className="ecard-lo">{e.lo.length ? e.lo.map((n) => <span key={n} className="tag">LO{n}</span>) : 'No outcome'}</span>
    </a>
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
  chip: '..#..#..|.######.|##....##|.#.##.#.|.#.##.#.|##....##|.######.|..#..#..',
  creativity: '..####..|.#....#.|#..##..#|#.#..#.#|.#.##.#.|..####..|..#..#..|..####..',
  activity: '....##..|...##...|..##....|.######.|....##..|...##...|..##....|..#.....',
  service: '.##..##.|########|########|########|.######.|..####..|...##...|........',
  project: '.#......|.######.|.#####..|.######.|.#......|.#......|.#......|####....',
}

export function Icon({ name, size = 64 }: { name: string; size?: number }) {
  return (
    <svg viewBox="0 0 8 8" width={size} height={size} shapeRendering="crispEdges" aria-hidden="true" className="icon">
      {ICONS[name].split('|').flatMap((row, y) => [...row].map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null)))}
    </svg>
  )
}
