import { inSection, listTrackers, outcomes, SECTIONS, sectionName } from '@/lib/tracker'
import { fmtHours } from '@/lib/weeks'
import { Header, Icon, Leds, OutcomeList, Status, step, telemetry, totalMinutes } from './ui'

export const dynamic = 'force-dynamic'

// Cover of pixel blocks that clears away. Shown once per browser session; any key or click skips it.
const BOOT = `(function(){var h=document.documentElement,skip=function(){h.classList.add('booted')}
try{if(sessionStorage.casBoot)return skip();sessionStorage.casBoot=1}catch(e){}
addEventListener('pointerdown',skip,{once:true});addEventListener('keydown',skip,{once:true});setTimeout(skip,1000)})()`

export default async function Home() {
  const trackers = await listTrackers()
  const los = await outcomes()
  const tel = await telemetry(trackers)
  const hours = new Map(await Promise.all(trackers.map(async (t) => [t.id, await totalMinutes(t.id)] as const)))

  const projects = trackers.filter((t) => t.project).length
  const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

  return (
    <div className="app single">
      <script dangerouslySetInnerHTML={{ __html: BOOT }} />
      <div className="boot" aria-hidden="true">
        {Array.from({ length: 160 }, (_, i) => <i key={i} style={step((i * 73) % 160)} />)}
      </div>
      <Header title="CAS" crumbs={[['CAS']]} tel={tel} />
      <main>
        <div className="lead"><p>Your CAS, in one place.</p><span className="muted">{count(trackers.length, 'experience')} / {count(projects, 'CAS project')}</span></div>
        <ul className="tiles">
          {SECTIONS.map((s) => {
            const mine = trackers.filter((t) => inSection(t, s))
            const n = mine.length
            const minutes = mine.reduce((sum, t) => sum + hours.get(t.id)!, 0)
            const goal = mine.reduce((sum, t) => sum + t.goal * t.weeks, 0)
            const word = s === 'project' ? 'project' : 'experience'
            return (
              <li key={s}>
                <a href={`/s/${s}`} className={`tile module ${n ? '' : 'idle'}`}>
                  <Icon name={s} />
                  <h2>{sectionName(s)}</h2>
                  <span className="muted">{n ? `${count(n, word)} / ${fmtHours(minutes)}H` : 'none yet'}</span>
                  <span className="meter" aria-hidden="true"><Leds minutes={minutes} goal={goal || 480} max={16} /></span>
                </a>
              </li>
            )
          })}
        </ul>
        <section className="coverage module">
          <h2>IB learning outcomes [{tel.covered.length}/{los.length}]</h2>
          <OutcomeList all={los} lit={tel.covered} />
        </section>
      </main>
      <Status tel={tel} />
    </div>
  )
}
