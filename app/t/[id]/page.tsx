import { notFound } from 'next/navigation'
import { credits } from '@/lib/ai'
import { weekPlans } from '@/lib/architect'
import { query } from '@/lib/db'
import { allEvidence, CATEGORIES, MIME } from '@/lib/evidence'
import { findTracker, outcomes, sectionName } from '@/lib/tracker'
import { fmtDay, fmtHours, fmtWeek, openWeeks, statusOf, today, weekOf, weekRange } from '@/lib/weeks'
import { deleteLog, saveLog, saveReflection } from '../../actions'
import { ArchitectForm, ConfirmButton, GuardedForm, MinutesField, Recalibrate, ResetCredits, SourceField, WeekKeys } from '../../client'
import { EvidenceCard, Header, Leds, Meter, OutcomeBoxes, OutcomeList, Status, Strands, telemetry, TrackerNav, type Params } from '../../ui'

export const dynamic = 'force-dynamic'

type Log = { id: string; date: string; minutes: number; work: string }
type Reflection = { body: string; stamp: string; lo: number[] }

export default async function TrackerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Params }) {
  const sp = await searchParams
  const t = await findTracker((await params).id)
  if (!t) notFound()
  const base = `/t/${t.id}`
  const now = today()
  const current = weekOf(now, t.start, t.end)
  const status = statusOf(t, now)
  const asked = Number(sp.week)
  const week = asked >= 1 && asked <= t.weeks && Number.isInteger(asked) ? asked : status === 'COMPLETED' ? t.weeks : typeof current === 'number' ? current : 1
  const [first, last] = weekRange(week, t.start, t.end)

  const logs = await query<Log>(
    'SELECT id, entry_date::text AS date, minutes, work_done AS work FROM log_entries WHERE tracker_id = $1 ORDER BY entry_date DESC, created_at DESC', [t.id])
  const minutesIn = (w: number) => logs.filter((l) => weekOf(l.date, t.start, t.end) === w).reduce((s, l) => s + l.minutes, 0)
  const rows = logs.filter((l) => l.date >= first && l.date <= last)
  const evidence = (await allEvidence(t)).filter((e) => !e.trashed && e.week === week)
  const reflect = sp.tab === 'reflect'
  const editing = logs.find((l) => l.id === sp.edit)

  const [ref] = await query<Reflection>(
    `SELECT body, updated_at::text AS stamp,
            ARRAY(SELECT outcome_id::int FROM reflection_outcomes WHERE reflection_id = r.id) AS lo
     FROM reflections r WHERE tracker_id = $1 AND week_no = $2`, [t.id, week])

  const los = await outcomes()
  const tagged = [...(ref?.lo ?? []), ...evidence.flatMap((e) => e.lo)]

  const state = (w: number) => {
    if (minutesIn(w) >= t.goal) return ['met', '[COMPLETE]']
    if (current === 'POST' || (current !== 'PRE' && w < current)) return ['under', '[SHORT]']
    if (w === current || minutesIn(w) > 0) return ['current', '[IN PROGRESS]']
    return ['future', 'UPCOMING']
  }
  const tel = await telemetry([t])

  const ai = await credits()
  const plans = await weekPlans(t.id)
  const plan = plans.find((p) => p.week === week)
  const plannable = status !== 'COMPLETED'
  const open = openWeeks(t, now, new Set(logs.map((l) => weekOf(l.date, t.start, t.end) as number)))
  const here = `${base}?week=${week}${reflect ? '&tab=reflect' : ''}`

  return (
    <div className="app">
      <Header title={t.title} crumbs={[['CAS', '/'], [sectionName(t.strands[0]), `/s/${t.strands[0]}`], [t.title]]} tel={tel}>
        <TrackerNav id={t.id} tab="tracker" />
      </Header>
      <WeekKeys week={week} weeks={Math.min(8, t.weeks)} base={base} tab={reflect ? '&tab=reflect' : ''} />
      <aside aria-label="Weeks" className="module">
        <h2>Week selector <small>[W01-{fmtWeek(t.weeks)}]</small></h2>
        <ul className="weeks">
          {Array.from({ length: t.weeks }, (_, i) => i + 1).map((w) => {
            const [cls, text] = state(w)
            const [from, to] = weekRange(w, t.start, t.end)
            return (
              <li key={w}>
                <a href={`${base}?week=${w}${reflect ? '&tab=reflect' : ''}`} className={`wk ${cls}`} aria-current={w === week ? 'true' : undefined}>
                  <span className="wk-row"><b>{w <= 8 && <kbd className="key" aria-hidden="true">{w}</kbd>} {fmtWeek(w)}{w === current && <span className="now">NOW</span>}</b><span className="pill">{text}</span></span>
                  <span className="wk-row"><span>{fmtDay(from)} - {fmtDay(to)}</span><span>{fmtHours(minutesIn(w))}H</span></span>
                  <span className="meter" aria-hidden="true"><Leds minutes={minutesIn(w)} goal={t.goal} max={8} /></span>
                </a>
              </li>
            )
          })}
        </ul>
      </aside>
      <main className="work">
        <div className="bar module">
          <h2>Week {String(week).padStart(2, '0')} <small>{fmtDay(first)} - {fmtDay(last)}</small></h2>
          {plannable && (
            <div className="ai">
              <a href={sp.plan ? here : `${here}&plan=1`} className="btn" aria-expanded={Boolean(sp.plan)}>Mission Architect</a>
              <span className="label">AI credits: <b>{ai.remaining}/{ai.total}</b></span>
              <ResetCredits />
            </div>
          )}
          <Meter minutes={minutesIn(week)} goal={t.goal} label="This week" />
        </div>
        {plannable && sp.plan && (
          <section className="architect module" aria-labelledby="architect">
            <h2 id="architect">Mission Architect <small>[{t.weeks} week{t.weeks === 1 ? '' : 's'} / {fmtHours(t.goal)}H each]</small></h2>
            <ArchitectForm tracker={t.id} done={`${here}&ok=Roadmap+saved`} credits={ai.remaining} replaces={plans.length > 0}
              brief={{ goal: t.planGoal ?? '', level: t.planLevel ?? '', gear: t.planGear ?? '' }}>
              <a href={here} className="btn">Close</a>
            </ArchitectForm>
            <p className="muted">{ai.remaining ? 'Uses 1 credit, also when a goal is rejected as not CAS.' : 'No AI credits left.'} Sent to Google Gemini: these answers, the experience title and strands, and when recalibrating, hours per week. Session notes, reflections and evidence are not sent.</p>
          </section>
        )}
        <div className="session module">
        {plan && (
          <section className="objective" aria-labelledby="objective">
            <h2 id="objective">Weekly objective <small>[{fmtWeek(week)}]</small></h2>
            <p>{plan.objective}</p>
            <dl>
              <div><dt>Evidence</dt><dd>{plan.evidence}</dd></div>
              <div><dt>Target</dt><dd>{plan.outcome ? `LO${plan.outcome} ${los.find((o) => o.id === plan.outcome)!.label}` : 'Any outcome'}</dd></div>
            </dl>
            {plannable && <Recalibrate tracker={t.id} done={`${here}&ok=Remaining+weeks+recalibrated`} credits={ai.remaining} weeks={open.length} />}
          </section>
        )}
        <div className="bar">
          <nav aria-label="Week" className="tabs sub">
            <a href={`${base}?week=${week}`} aria-current={reflect ? undefined : 'page'}>Log session</a>
            <a href={`${base}?week=${week}&tab=reflect`} aria-current={reflect ? 'page' : undefined}>Reflections</a>
          </nav>
        </div>

        {reflect ? (
          <GuardedForm action={saveReflection} key={`${week}-${ref?.stamp}`} className="stack">
            <input type="hidden" name="tracker" value={t.id} />
            <input type="hidden" name="week" value={week} />
            <label htmlFor="body">What happened? What did you learn? What next?</label>
            <textarea id="body" name="body" rows={14} defaultValue={ref?.body} required />
            <OutcomeBoxes all={los} picked={ref?.lo ?? []} />
            <div><button className="primary">Save reflection</button></div>
          </GuardedForm>
        ) : (
          <>
            <form action={saveLog} key={`${week}-${logs.length}`} className="row log-form">
              <input type="hidden" name="tracker" value={t.id} />
              <input type="hidden" name="week" value={week} />
              <label>Date <input type="date" name="date" required min={t.start} max={t.end} defaultValue={week === current ? now : first} /></label>
              <MinutesField />
              <label className="grow">Task / build activity <input name="work" required /></label>
              <button className="primary">Commit to log</button>
            </form>
            <div className="log">
              <table>
                <thead><tr><th>Date</th><th>Time</th><th>Task / build activity</th><th>Tags</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {rows.map((l) => (
                    <tr key={l.id}>
                      {l === editing ? (
                        <>
                          <td><input form="edit" type="date" name="date" aria-label="Date" required min={t.start} max={t.end} defaultValue={l.date} /></td>
                          <td><input form="edit" type="number" name="minutes" aria-label="Minutes" required min={1} max={1440} defaultValue={l.minutes} /></td>
                          <td className="wide"><input form="edit" name="work" aria-label="Task / build activity" required autoFocus defaultValue={l.work} /></td>
                        </>
                      ) : (
                        <>
                          <td>{fmtDay(l.date)}</td>
                          <td>{l.minutes}m</td>
                          <td className="wide">{l.work}</td>
                        </>
                      )}
                      <td><Strands t={t} /></td>
                      {/* Verified = the week has at least one piece of evidence behind it. */}
                      <td>{evidence.length ? <span className="good">[VERIFIED]</span> : <span className="muted">[NO EVIDENCE]</span>}</td>
                      <td>
                        <form id={l === editing ? 'edit' : undefined} action={l === editing ? saveLog : deleteLog} className="actions">
                          <input type="hidden" name="tracker" value={t.id} />
                          <input type="hidden" name="id" value={l.id} />
                          <input type="hidden" name="week" value={week} />
                          {l === editing ? (
                            <>
                              <button className="act">[SAVE]</button>
                              <a href={`${base}?week=${week}`} className="act">[CANCEL]</a>
                            </>
                          ) : (
                            <>
                              <a href={`${base}?week=${week}&edit=${l.id}`} className="act">[EDIT]</a>
                              <ConfirmButton ask="Delete this entry? This cannot be undone." className="act danger">[DELETE]</ConfirmButton>
                            </>
                          )}
                        </form>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr className="none"><td colSpan={6}>No sessions logged in {fmtWeek(week)} yet</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
        </div>

        <div className="dock">
          <section aria-labelledby="ev" className="module">
            <div className="dock-head">
              <h2 id="ev">Evidence vault <small>[{fmtWeek(week)}]</small></h2>
              <a href={`${base}/locker?week=${week}`}>Open locker</a>
            </div>
            <ul className="ecards">
              {evidence.map((e) => <li key={e.id}><EvidenceCard e={e} href={`${base}/locker?week=${week}&sel=${e.id}`} /></li>)}
              <li className="attach">
                <details open={sp.add === '1'}>
                  <summary>[+ ATTACH NEW EVIDENCE]</summary>
                  <form action={`/api/evidence?${new URLSearchParams({ t: t.id, week: String(week), tab: reflect ? 'reflect' : '' })}`} method="post" encType="multipart/form-data" className="quick">
                    <label>Title <input name="title" required /></label>
                    <SourceField accept={Object.keys(MIME).map((x) => `.${x}`).join(',')} />
                    <div className="pair">
                      <label>Date <input type="date" name="date" required min={first} max={last} defaultValue={week === current ? now : first} /></label>
                      <label>Category{' '}
                        <select name="category" required defaultValue="">
                          <option value="" disabled>Pick one</option>
                          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                        </select>
                      </label>
                    </div>
                    <div className="chips" role="group" aria-label="Learning outcomes">
                      <span className="muted">Outcomes</span>
                      {los.map((o) => <label key={o.id} title={o.label}><input type="checkbox" name="lo" value={o.id} aria-label={`${o.id}. ${o.label}`} />{o.id}</label>)}
                    </div>
                    <button>Add to {fmtWeek(week)}</button>
                  </form>
                </details>
              </li>
            </ul>
          </section>
          <section aria-labelledby="lo" className="module">
            <h2 id="lo">IB learning outcomes <small>[{new Set(tagged).size}/{los.length}] {fmtWeek(week)}</small></h2>
            <OutcomeList all={los} lit={tagged} />
          </section>
        </div>
      </main>
      <Status err={sp.err} ok={sp.ok} tel={tel} />
    </div>
  )
}
