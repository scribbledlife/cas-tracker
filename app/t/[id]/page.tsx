import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { allEvidence } from '@/lib/evidence'
import { findTracker, outcomes } from '@/lib/tracker'
import { daysBetween, fmtDay, fmtHours, fmtWeek, today, weekOf, weekRange } from '@/lib/weeks'
import { deleteLog, saveLog, saveReflection } from '../../actions'
import { ConfirmButton, GuardedForm } from '../../client'
import { Header, Meter, OutcomeBoxes, Status, type Params } from '../../ui'

export const dynamic = 'force-dynamic'

type Log = { id: string; date: string; minutes: number; work: string }
type Reflection = { body: string; stamp: string; lo: number[] }

export default async function TrackerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Params }) {
  const sp = await searchParams
  const t = await findTracker((await params).id)
  if (!t) notFound()
  const base = `/t/${t.id}`
  const now = today()
  const current = weekOf(now, t.start, t.weeks)
  const asked = Number(sp.week)
  const week = asked >= 1 && asked <= t.weeks && Number.isInteger(asked) ? asked : current === 'PRE' ? 1 : current === 'POST' ? t.weeks : current
  const [first, last] = weekRange(week, t.start)
  const end = weekRange(t.weeks, t.start)[1]

  const logs = await query<Log>(
    'SELECT id, entry_date::text AS date, minutes, work_done AS work FROM log_entries WHERE tracker_id = $1 ORDER BY entry_date DESC, created_at DESC', [t.id])
  const minutesIn = (w: number) => logs.filter((l) => weekOf(l.date, t.start, t.weeks) === w).reduce((s, l) => s + l.minutes, 0)
  const rows = logs.filter((l) => l.date >= first && l.date <= last)
  const evidence = (await allEvidence(t)).filter((e) => !e.trashed && e.week === week).length
  const reflect = sp.tab === 'reflect'
  const editing = logs.find((l) => l.id === sp.edit)

  const [ref] = await query<Reflection>(
    `SELECT body, updated_at::text AS stamp,
            ARRAY(SELECT outcome_id::int FROM reflection_outcomes WHERE reflection_id = r.id) AS lo
     FROM reflections r WHERE tracker_id = $1 AND week_no = $2`, [t.id, week])

  const state = (w: number) => {
    if (minutesIn(w) >= t.goal) return ['met', 'goal met']
    if (w === current) return ['current', 'current week']
    if (current === 'POST' || (current !== 'PRE' && w < current)) return ['under', 'under goal']
    return ['future', 'upcoming']
  }

  const note =
    current === 'PRE' ? `STARTS IN ${daysBetween(now, t.start)} DAY(S)`
    : current === 'POST' ? `FINISHED: ${fmtHours(logs.reduce((s, l) => s + l.minutes, 0))}H LOGGED`
    : `DAYS LEFT IN WEEK: ${daysBetween(now, weekRange(current, t.start)[1])}`

  return (
    <div className="app">
      <Header t={t} tab="tracker" />
      <aside aria-label="Weeks">
        <h2>Weeks</h2>
        <ul className="rail">
          {Array.from({ length: t.weeks }, (_, i) => i + 1).map((w) => {
            const [cls, text] = state(w)
            const filled = Math.floor(Math.min(1, minutesIn(w) / t.goal) * 4)
            return (
              <li key={w}>
                <a href={`${base}?week=${w}${reflect ? '&tab=reflect' : ''}`} className={cls} aria-current={w === week ? 'true' : undefined}>
                  <span>{fmtWeek(w)} {w === current && <b className="now">NOW</b>}</span>
                  <span className="blocks" aria-hidden="true">{[0, 1, 2, 3].map((i) => <i key={i} className={i < filled ? 'on' : ''} />)}</span>
                  <span className="sr">{text}</span>
                  <span>{fmtHours(minutesIn(w))}H</span>
                </a>
              </li>
            )
          })}
        </ul>
      </aside>
      <main>
        <div className="bar">
          <h2>Week {String(week).padStart(2, '0')} <small>{fmtDay(first)} - {fmtDay(last)}</small></h2>
          <Meter minutes={minutesIn(week)} goal={t.goal} label="This week" />
        </div>
        <div className="bar">
          <nav aria-label="Week" className="sub">
            <a href={`${base}?week=${week}`} aria-current={reflect ? undefined : 'page'}>Log</a>
            <a href={`${base}?week=${week}&tab=reflect`} aria-current={reflect ? 'page' : undefined}>Reflect</a>
          </nav>
          <a href={`${base}/locker?week=${week}`}>Evidence: {evidence} item(s) &gt;</a>
        </div>

        {reflect ? (
          <GuardedForm action={saveReflection} key={`${week}-${ref?.stamp}`} className="stack">
            <input type="hidden" name="tracker" value={t.id} />
            <input type="hidden" name="week" value={week} />
            <label htmlFor="body">What happened? What did you learn? What next?</label>
            <textarea id="body" name="body" rows={14} defaultValue={ref?.body} required />
            <OutcomeBoxes all={await outcomes()} picked={ref?.lo ?? []} />
            <div><button className="primary">Save reflection</button></div>
          </GuardedForm>
        ) : (
          <>
            <form action={saveLog} key={editing?.id ?? `new-${week}-${logs.length}`} className="row">
              <input type="hidden" name="tracker" value={t.id} />
              <input type="hidden" name="id" value={editing?.id ?? ''} />
              <input type="hidden" name="week" value={week} />
              <label>Date <input type="date" name="date" required min={t.start} max={end} defaultValue={editing?.date ?? (week === current ? now : first)} /></label>
              <label>Minutes <input type="number" name="minutes" required min={1} max={1440} defaultValue={editing?.minutes ?? 60} /></label>
              <label className="grow">Built / worked on <input name="work" required defaultValue={editing?.work} /></label>
              <button className="primary">{editing ? 'Update' : 'Save'}</button>
              {editing && <a href={`${base}?week=${week}`} className="btn">Cancel</a>}
            </form>
            {rows.length ? (
              <table>
                <thead><tr><th>Date</th><th>Time</th><th>Work</th><th><span className="sr">Actions</span></th></tr></thead>
                <tbody>
                  {rows.map((l) => (
                    <tr key={l.id}>
                      <td>{fmtDay(l.date)}</td>
                      <td>{l.minutes}m</td>
                      <td className="wide">{l.work}</td>
                      <td>
                        <form action={deleteLog} className="actions">
                          <input type="hidden" name="tracker" value={t.id} />
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="week" value={week} />
                          <a href={`${base}?week=${week}&edit=${l.id}`} className="btn">Edit</a>
                          <ConfirmButton ask="Delete this entry? This cannot be undone." className="danger">Delete</ConfirmButton>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">No work logged this week.</p>}
          </>
        )}
      </main>
      <Status err={sp.err} ok={sp.ok}>{note}</Status>
    </div>
  )
}
