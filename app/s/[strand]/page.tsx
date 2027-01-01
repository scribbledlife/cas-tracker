import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { inSection, listTrackers, SECTIONS, sectionName, STRANDS, type Tracker } from '@/lib/tracker'
import { fmtDay, statusOf, today } from '@/lib/weeks'
import { deleteTracker, saveTracker, setCompleted } from '../../actions'
import { ConfirmButton, RangeFields } from '../../client'
import { Header, Meter, StatePill, Status, telemetry, totalMinutes, type Params } from '../../ui'

export const dynamic = 'force-dynamic'

function Form({ section, t, title, strand }: { section: string; t?: Tracker; title?: string; strand?: string }) {
  return (
    <form action={saveTracker} className="stack module" key={t?.id ?? 'new'}>
      <h2>{t ? `Edit ${t.title}` : 'New experience'}</h2>
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="tracker" value={t?.id ?? ''} />
      <label>Title <input name="title" required maxLength={60} defaultValue={t?.title ?? title} /></label>
      <fieldset>
        <legend>Strands</legend>
        {STRANDS.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" name="strand" value={s} defaultChecked={t ? t.strands.includes(s) : s === section || s === strand} />
            {sectionName(s)}
          </label>
        ))}
        <label className="check">
          <input type="checkbox" name="project" defaultChecked={t ? t.project : section === 'project'} />
          This is a CAS project (collaborative, at least one month)
        </label>
      </fieldset>
      <div className="row flush">
        {t
          ? <label>Weekly goal (hours) <input type="number" name="hours" required min={0.5} max={40} step="any" defaultValue={t.goal / 60} /></label>
          : <RangeFields initial={today()} />}
      </div>
      <div className="actions">
        <button className="primary">{t ? 'Save' : 'Create'}</button>
        <a href={`/s/${section}`} className="btn">Cancel</a>
        {t && <ConfirmButton ask={`Delete ${t.title}? This cannot be undone.`} formAction={deleteTracker} formNoValidate className="danger">Delete</ConfirmButton>}
      </div>
    </form>
  )
}

export default async function SectionPage({ params, searchParams }: { params: Promise<{ strand: string }>; searchParams: Params }) {
  const { strand: section } = await params
  if (!SECTIONS.includes(section)) notFound()
  const sp = await searchParams
  const all = await listTrackers()
  const list = all.filter((t) => inSection(t, section))
  const editing = all.find((t) => t.id === sp.edit)

  const cards = await Promise.all(list.map(async (t) => {
    const [{ items }] = await query<{ items: number }>('SELECT count(*)::int AS items FROM evidence WHERE tracker_id = $1 AND deleted_at IS NULL', [t.id])
    return { t, items, minutes: await totalMinutes(t.id) }
  }))

  const tel = await telemetry(list)

  return (
    <div className="app single">
      <Header title={sectionName(section)} crumbs={[['CAS', '/'], [sectionName(section)]]} tel={tel} />
      <main>
        <div className="bar module">
          <a href="/" className="btn">&lt; Home</a>
          <a href={`/s/${section}?add=1`} className="btn primary">+ New experience</a>
        </div>
        {sp.add ? <Form section={section} title={sp.title} strand={sp.strand} /> : editing && <Form section={section} t={editing} />}
        {cards.length ? (
          <ul className="cards">
            {cards.map(({ t, items, minutes }) => (
              <li key={t.id}>
                <a href={`/t/${t.id}`} className="card module">
                  <span className="card-top"><h2>{t.title}</h2><StatePill t={t} /></span>
                  <span className="muted">{fmtDay(t.start)} - {fmtDay(t.end)} / {t.weeks} week{t.weeks === 1 ? '' : 's'} / {items} evidence{t.project && ' / CAS project'}</span>
                  <Meter minutes={minutes} goal={t.goal * t.weeks} label="Hours" />
                </a>
                <form action={setCompleted} className="card-actions">
                  <input type="hidden" name="tracker" value={t.id} />
                  <input type="hidden" name="section" value={section} />
                  <a href={`/s/${section}?edit=${t.id}`} className="btn">Edit<span className="sr"> {t.title}</span></a>
                  {t.completed
                    ? <button name="completed" value="0">Reopen<span className="sr"> {t.title}</span></button>
                    : statusOf(t, today()) !== 'COMPLETED' && <button name="completed" value="1">Mark completed<span className="sr"> {t.title}</span></button>}
                </form>
              </li>
            ))}
          </ul>
        ) : <div className="void"><span className="void-tag">[ EMPTY ]</span><p>Nothing in {sectionName(section)} yet. Create your first experience.</p></div>}
      </main>
      <Status err={sp.err} ok={sp.ok} tel={tel} />
    </div>
  )
}
