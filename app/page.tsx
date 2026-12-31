import { query } from '@/lib/db'
import { currentUserId, inSection, listTrackers, outcomes, SECTIONS, sectionName } from '@/lib/tracker'
import { fmtDay, fmtHours, fmtWeek, today, weekOf } from '@/lib/weeks'
import { Icon, OutcomeList, Status, step, totalMinutes } from './ui'

export const dynamic = 'force-dynamic'

// Cover of pixel blocks that clears away. Shown once per browser session; any key or click skips it.
const BOOT = `(function(){var h=document.documentElement,skip=function(){h.classList.add('booted')}
try{if(sessionStorage.casBoot)return skip();sessionStorage.casBoot=1}catch(e){}
addEventListener('pointerdown',skip,{once:true});addEventListener('keydown',skip,{once:true});setTimeout(skip,1000)})()`

export default async function Home() {
  const trackers = await listTrackers()
  const los = await outcomes()
  const covered = (
    await query<{ id: number }>(
      `SELECT DISTINCT o.outcome_id::int AS id FROM evidence_outcomes o
       JOIN evidence e ON e.id = o.evidence_id JOIN trackers t ON t.id = e.tracker_id
       WHERE t.user_id = $1 AND e.deleted_at IS NULL`, [await currentUserId()])
  ).map((r) => r.id)

  // Active = running or not started yet. Experiences can start on different days, so weeks can differ.
  const active = trackers
    .map((t) => ({ t, week: weekOf(today(), t.start, t.weeks) }))
    .filter((a) => a.week !== 'POST')
    .sort((a, b) => a.t.start.localeCompare(b.t.start))
  const running = active.filter((a) => a.week !== 'PRE')
  const minutes = (await Promise.all(active.map((a) => totalMinutes(a.t.id)))).reduce((s, m) => s + m, 0)
  const week = running.length
    ? `${fmtWeek(running[0].week)}/${String(running[0].t.weeks).padStart(2, '0')}${running.length > 1 ? ` +${running.length - 1}` : ''}`
    : active.length ? `Starts ${fmtDay(active[0].t.start)}` : '--'

  const projects = trackers.filter((t) => t.project).length
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

  return (
    <div className="app single">
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      <div className="boot" aria-hidden="true">
        {Array.from({ length: 160 }, (_, i) => <i key={i} style={step((i * 73) % 160)} />)}
      </div>
      <header>
        <h1>CAS//HQ</h1>
        <dl className="readout">
          <div><dt>Week</dt><dd>{week}</dd></div>
          <div><dt>Logged</dt><dd>{fmtHours(minutes)}H</dd></div>
          <div><dt>Active</dt><dd>{active.length}</dd></div>
        </dl>
      </header>
      <main>
        <p className="lead">Your CAS, in one place.</p>
        <ul className="tiles">
          {SECTIONS.map((s) => {
            const n = trackers.filter((t) => inSection(t, s)).length
            const word = s === 'project' ? 'project' : 'experience'
            return (
              <li key={s}>
                <a href={`/s/${s}`} className={`tile bracket ${n ? '' : 'idle'}`}>
                  <Icon name={s} />
                  <h2>{sectionName(s)}</h2>
                  <span className="muted">{n ? count(n, word) : 'none yet'}</span>
                  <span className="blocks" aria-hidden="true">{Array.from({ length: 8 }, (_, j) => <i key={j} style={step(j)} />)}</span>
                </a>
              </li>
            )
          })}
        </ul>
        <section className="coverage">
          <h2>Learning outcomes with evidence: {covered.length}/{los.length}</h2>
          <OutcomeList all={los} lit={covered} />
        </section>
      </main>
      <Status>{count(trackers.length, 'experience')} / {count(projects, 'CAS project')}</Status>
    </div>
  )
}
