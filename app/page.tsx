import { query } from '@/lib/db'
import { currentUserId, inSection, listTrackers, outcomes, SECTIONS, sectionName } from '@/lib/tracker'
import { Icon, morph, Status, step } from './ui'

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

  return (
    <div className="app single">
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      <div className="boot" aria-hidden="true">
        {Array.from({ length: 160 }, (_, i) => <i key={i} style={step((i * 73) % 160)} />)}
      </div>
      <header><h1>CAS//HQ</h1></header>
      <main>
        <p className="lead">Your CAS, in one place.</p>
        <ul className="tiles">
          {SECTIONS.map((s, i) => {
            const n = trackers.filter((t) => inSection(t, s)).length
            const word = s === 'project' ? 'project' : 'experience'
            return (
              <li key={s} className="pop" style={step(i)}>
                <a href={`/s/${s}`} className="tile">
                  <Icon name={s} />
                  <h2 style={morph(`s-${s}`)}>{sectionName(s)}</h2>
                  <span className="muted">{n ? `${n} ${word}${n > 1 ? 's' : ''}` : 'none yet'}</span>
                  <span className="blocks" aria-hidden="true">{Array.from({ length: 8 }, (_, j) => <i key={j} style={step(j)} />)}</span>
                </a>
              </li>
            )
          })}
        </ul>
        <section className="coverage pop" style={step(4)}>
          <h2>Learning outcomes with evidence: {covered.length}/{los.length}</h2>
          <ul>
            {los.map((o) => (
              <li key={o.id} className={covered.includes(o.id) ? 'on' : ''}>
                <i aria-hidden="true" />{o.id}. {o.label}<span className="sr">{covered.includes(o.id) ? ': covered' : ': no evidence yet'}</span>
              </li>
            ))}
          </ul>
        </section>
      </main>
      <Status>{trackers.length} TOTAL</Status>
    </div>
  )
}
