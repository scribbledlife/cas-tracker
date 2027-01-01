'use client'

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { Found, Idea, Source } from '@/lib/ideas'
import { LEVELS } from '@/lib/plan'
import { isDate, weekCount } from '@/lib/weeks'
import { resetCredits } from './actions'

export function ConfirmButton({ ask, ...props }: { ask: string } & ComponentProps<'button'>) {
  return <button {...props} onClick={(e) => { if (!confirm(ask)) e.preventDefault() }} />
}

// Warns before leaving with unsaved text. Works because the app navigates with plain <a> links.
export function GuardedForm(props: ComponentProps<'form'>) {
  const dirty = useRef(false)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty.current) e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [])
  return <form {...props} onChange={() => { dirty.current = true }} onSubmit={() => { dirty.current = false }} />
}

// The real input covers the whole box, so click, keyboard and drag-and-drop all still work.
export function FileField({ accept, label, disabled }: { accept: string; label: string; disabled?: boolean }) {
  const [name, setName] = useState('')
  return (
    <label>{label}
      <span className="picker">
        <span className="btn" aria-hidden="true">Choose file</span>
        <span className="picker-name">{name || 'No file selected'}</span>
        <input type="file" name="file" required accept={accept} disabled={disabled} onChange={(e) => {
          const file = e.target.files?.[0]
          setName(file?.name ?? '')
          const category = e.target.form!.elements.namedItem('category') as HTMLSelectElement
          if (file?.type.startsWith('image/') && !category.value) category.value = 'photo'
        }} />
      </span>
    </label>
  )
}

// The unused field is disabled, so the browser neither checks it nor sends it.
export function SourceField({ accept }: { accept: string }) {
  const [link, setLink] = useState(false)
  return (
    <>
      <div className="actions" role="group" aria-label="Evidence source">
        <button type="button" aria-pressed={!link} onClick={() => setLink(false)}>File</button>
        <button type="button" aria-pressed={link} onClick={() => setLink(true)}>Link</button>
      </div>
      <div hidden={link}><FileField label="File (max 100 MB)" accept={accept} disabled={link} /></div>
      <label hidden={!link}>Link <input type="url" name="url" required disabled={!link} placeholder="https://" /></label>
    </>
  )
}

export function MinutesField() {
  const [value, setValue] = useState('')
  return (
    <div className="minutes">
      <label>Minutes <input type="number" name="minutes" required min={1} max={1440} value={value} onChange={(e) => setValue(e.target.value)} /></label>
      <div className="presets" role="group" aria-label="Duration presets">
        {[30, 60, 90, 120].map((m) => (
          <button key={m} type="button" aria-label={`Add ${m} minutes`} onClick={() => setValue((v) => String(Math.min(1440, (Number(v) || 0) + m)))}>+{m}m</button>
        ))}
      </div>
    </div>
  )
}

// Length and target follow from the dates, so they are shown and never typed.
export function RangeFields({ initial }: { initial: string }) {
  const [start, setStart] = useState(initial)
  const [end, setEnd] = useState('')
  const [hours, setHours] = useState('2')
  const weeks = isDate(start) && isDate(end) && end >= start ? weekCount(start, end) : 0
  return (
    <>
      <label>Start date <input type="date" name="start" required value={start} onChange={(e) => setStart(e.target.value)} /></label>
      <label>End date <input type="date" name="end" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} /></label>
      <label>Weekly goal (hours) <input type="number" name="hours" required min={0.5} max={40} step="any" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
      <output className="target">{weeks ? `${weeks} week${weeks === 1 ? '' : 's'} / ${(weeks * Number(hours)).toFixed(1)}H target` : 'Pick an end date'}</output>
    </>
  )
}

// Keeps the open week in view when the list is long enough to scroll.
// Keys 1-8 jump to a week. Ignored while typing or with a modifier held.
export function WeekKeys({ week, weeks, base, tab }: { week: number; weeks: number; base: string; tab: string }) {
  useEffect(() => {
    const card = document.querySelector('.wk[aria-current]')!, list = card.closest('.weeks')!
    const a = card.getBoundingClientRect(), b = list.getBoundingClientRect()
    list.scrollBy({ top: a.top - b.top - (b.height - a.height) / 2, left: a.left - b.left - (b.width - a.width) / 2, behavior: 'instant' })
  }, [week])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target instanceof Element ? e.target : null
      if (e.metaKey || e.ctrlKey || e.altKey || el?.closest('input, textarea, select, [contenteditable]')) return
      const n = Number(e.key)
      if (!Number.isInteger(n) || n < 1 || n > weeks) return
      location.assign(`${base}?week=${n}${tab}`)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [weeks, base, tab])
  return null
}

// One AI request. With `done`, success reloads that page so the new data comes from the database.
function useAi(path: string, done?: string) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (body: Record<string, string>): Promise<Record<string, unknown> | null> => {
    setBusy(true)
    setError('')
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (res?.ok && done) {
      location.assign(done)
      return data
    }
    if (!res?.ok) setError(typeof data?.error === 'string' ? data.error : 'The app did not answer. Is it still running?')
    setBusy(false)
    return data
  }
  return { busy, error, setError, run }
}

type ArchitectProps = { tracker: string; done: string; credits: number; brief: { goal: string; level: string; gear: string }; replaces: boolean; children: ReactNode }

export function ArchitectForm({ tracker, done, credits, brief, replaces, children }: ArchitectProps) {
  const [level, setLevel] = useState(brief.level || 'beginner')
  const { busy, error, run } = useAi('/api/architect', done)
  return (
    <form className="stack" onSubmit={(e) => {
      e.preventDefault()
      if (replaces && !confirm('Replace the whole roadmap? Your logs, reflections and evidence stay as they are.')) return
      const fd = new FormData(e.currentTarget)
      run({ tracker, mode: 'all', level, goal: String(fd.get('goal')), gear: String(fd.get('gear')) })
    }}>
      <label>Goal / focus <input name="goal" required minLength={5} maxLength={300} defaultValue={brief.goal} placeholder="Arduino Uno to ESP32 progression, sensors & telemetry" /></label>
      <div className="actions" role="group" aria-label="Current skill level">
        {LEVELS.map((x) => <button key={x} type="button" aria-pressed={level === x} onClick={() => setLevel(x)}>{x}</button>)}
      </div>
      <label>Available gear / constraints (optional) <input name="gear" maxLength={200} defaultValue={brief.gear} /></label>
      <div className="actions">
        <button className="primary" disabled={busy || !credits}>{busy ? 'Generating...' : 'Generate roadmap'}</button>
        {children}
      </div>
      <p role="alert" className="bad">{error}</p>
    </form>
  )
}

export function Recalibrate({ tracker, done, credits, weeks }: { tracker: string; done: string; credits: number; weeks: number }) {
  const { busy, error, run } = useAi('/api/architect', done)
  return (
    <>
      <button type="button" disabled={busy || !credits || !weeks} onClick={() => {
        if (confirm(`Plan ${weeks} empty week${weeks === 1 ? '' : 's'} again? Uses 1 AI credit. Weeks that are over or have sessions stay as they are.`)) run({ tracker, mode: 'remaining' })
      }}>{busy ? 'Recalibrating...' : 'Recalibrate remaining'}</button>
      <p role="alert" className="bad">{error}</p>
    </>
  )
}

// Dev only (the server refuses it outside development too).
export function ResetCredits() {
  if (process.env.NODE_ENV !== 'development') return null
  return (
    <button type="button" className="dev-reset" onClick={async (e) => {
      e.preventDefault()
      e.stopPropagation()
      await resetCredits()
      location.reload()
    }}>[ RESET ]</button>
  )
}

const text = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const links = (v: unknown): Source[] => (Array.isArray(v) ? v : []).flatMap((s: Partial<Source> | null) =>
  typeof s?.uri === 'string' && /^https?:\/\//i.test(s.uri) ? [{ uri: s.uri, title: text(s.title, 'Source') }] : [])

// Checks an answer from /api/scout before anything renders. Returns null if it is not usable.
function toFound(data: Record<string, unknown>): Found | null {
  if (!Array.isArray(data.ideas)) return null
  const ideas = data.ideas.flatMap((x: Partial<Idea> | null): Idea[] => x && typeof x === 'object' ? [{
    title: text(x.title, 'Untitled'), organization: text(x.organization), summary: text(x.summary), need: text(x.need),
    unpaid: x.unpaid === true, strand: text(x.strand, 'service'), sources: links(x.sources),
    outcomes: (Array.isArray(x.outcomes) ? x.outcomes : []).filter((n): n is number => typeof n === 'number'),
  }] : [])
  return { ideas, sources: links(data.sources) }
}

const Sources = ({ list }: { list: Source[] }) => list.map((s) => <a key={s.uri} href={s.uri} target="_blank" rel="noopener">{s.title}</a>)

// Results stay in this page only and are not saved.
export function Scout({ credits, total, strands }: { credits: number; total: number; strands: [string, string][] }) {
  const [strand, setStrand] = useState('service')
  const [left, setLeft] = useState(credits)
  const [found, setFound] = useState<Found & { section: string }>()
  const { busy, error, setError, run } = useAi('/api/scout')
  return (
    <details className="scout module">
      <summary><span className="btn">Scout terminal</span><span className="label">AI credits: <b>{left}/{total}</b></span><ResetCredits /></summary>
      <form className="stack" onSubmit={async (e) => {
        e.preventDefault()
        const fd = new FormData(e.currentTarget)
        setFound(undefined)
        const data = await run({ strand, city: String(fd.get('city')), interests: String(fd.get('interests')), availability: String(fd.get('availability')) })
        if (typeof data?.remaining === 'number') setLeft(data.remaining)
        if (data?.ok !== true) return
        const next = toFound(data)
        if (next) setFound({ ...next, section: strand })
        else setError('Scout returned an answer the page could not read. Try again.')
      }}>
        <div className="actions" role="group" aria-label="Strand">
          {strands.map(([id, name]) => <button key={id} type="button" aria-pressed={strand === id} onClick={() => setStrand(id)}>{name}</button>)}
        </div>
        <div className="scout-fields">
          <label>City / region <input name="city" required minLength={2} maxLength={80} placeholder="Brampton, ON" /></label>
          <label>Interests / skills <input name="interests" required minLength={2} maxLength={200} placeholder="Electronics, teaching kids" /></label>
          <label>Weekly availability (optional) <input name="availability" maxLength={100} placeholder="3 hours, Saturdays" /></label>
        </div>
        <div><button className="primary" disabled={busy || !left}>{busy ? 'Scouting...' : 'Run scout'}</button></div>
        {error && <p role="alert" className="scout-error"><b>ERROR</b> {error}</p>}
        <p className="muted">{left ? 'Uses 1 credit, also when a search is rejected as not CAS.' : 'No AI credits left.'} Your answers are sent to Google and Tavily (search). Leave out your name, school and address.</p>
      </form>
      {found && !found.ideas.length && <p className="muted">Scout found no usable ideas for this search. Try other interests or a wider city.</p>}
      {found && found.ideas.length > 0 && (
        <section aria-label="Scout results" aria-live="polite" className="found">
          <ul className="ideas">
            {found.ideas.map((x, i) => (
              <li key={i} className="idea">
                <h3>{x.title}</h3>
                <p className="muted">{x.organization}</p>
                <p>{x.summary}</p>
                <dl>
                  <div><dt>Unpaid</dt><dd className={x.unpaid ? 'good' : 'bad'}>{x.unpaid ? '[YES]' : '[CHECK]'}</dd></div>
                  <div><dt>Need</dt><dd>{x.need}</dd></div>
                  <div><dt>Outcomes</dt><dd>{x.outcomes.length ? x.outcomes.map((n) => <span key={n} className="tag">LO{n}</span>) : 'None matched'}</dd></div>
                  <div><dt>Sources</dt><dd>{x.sources.length ? <Sources list={x.sources} /> : 'Not linked to one page. See all sources below.'}</dd></div>
                </dl>
                <a href={`/s/${found.section}?${new URLSearchParams({ add: '1', title: x.title, strand: x.strand })}`} target="_blank" className="btn primary">Initialize tracker<span className="sr"> for {x.title}, opens in a new tab</span></a>
              </li>
            ))}
          </ul>
          <p className="all-sources"><span className="label">All sources</span> <Sources list={found.sources} /></p>
          <p className="muted">The compliance check is an AI estimate. Confirm the details with the organization, and the fit with your CAS coordinator. Leaving this page clears the results.</p>
        </section>
      )}
    </details>
  )
}
