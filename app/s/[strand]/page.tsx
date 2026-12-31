import { notFound } from 'next/navigation'
import { query } from '@/lib/db'
import { inSection, listTrackers, SECTIONS, sectionName, STRANDS, type Tracker } from '@/lib/tracker'
import { fmtDay, today, weekRange } from '@/lib/weeks'
import { deleteTracker, saveTracker } from '../../actions'
import { ConfirmButton } from '../../client'
import { Meter, morph, Status, step, totalMinutes, type Params } from '../../ui'

export const dynamic = 'force-dynamic'

function Form({ section, t }: { section: string; t?: Tracker }) {
  return (
    <form action={saveTracker} className="stack panel" key={t?.id ?? 'new'}>
      <h2>{t ? `Edit ${t.title}` : 'New experience'}</h2>
      <input type="hidden" name="section" value={section} />
      <input type="hidden" name="tracker" value={t?.id ?? ''} />
      <label>Title <input name="title" required maxLength={60} defaultValue={t?.title} /></label>
      <fieldset>
        <legend>Strands</legend>
        {STRANDS.map((s) => (
          <label key={s} className="check">
            <input type="checkbox" name="strand" value={s} defaultChecked={t ? t.strands.includes(s) : s === section} />
            {sectionName(s)}
          </label>
        ))}
        <label className="check">
          <input type="checkbox" name="project" defaultChecked={t ? t.project : section === 'project'} />
          This is a CAS project (collaborative, at least one month)
        </label>
      </fieldset>
      <div className="row flush">
        {!t && <label>Start date <input type="date" name="start" required defaultValue={today()} /></label>}
        {!t && <label>Weeks <input type="number" name="weeks" required min={1} max={104} defaultValue={8} /></label>}
        <label>Weekly goal (hours) <input type="number" name="hours" required min={0.5} max={40} step="any" defaultValue={t ? t.goal / 60 : 2} /></label>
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
    return { t, items, minutes: await totalMinutes(t.id), end: weekRange(t.weeks, t.start)[1] }
  }))

  return (
    <div className="app single">
      <header>
        <div>
          <nav aria-label="Breadcrumb" className="crumbs"><a href="/">CAS</a> &gt;</nav>
          <h1 style={morph(`s-${section}`)}>{sectionName(section)}</h1>
        </div>
      </header>
      <main>
        <div className="bar">
          <a href="/" className="btn">&lt; Home</a>
          <a href={`/s/${section}?add=1`} className="btn primary">+ New experience</a>
        </div>
        {sp.add ? <Form section={section} /> : editing && <Form section={section} t={editing} />}
        {cards.length ? (
          <ul className="cards">
            {cards.map(({ t, items, minutes, end }, i) => (
              <li key={t.id} className="pop" style={step(Math.min(i, 4))}>
                <a href={`/t/${t.id}`} className="card">
                  <h2 style={morph(`t-${t.id}`)}>{t.title}</h2>
                  <span className="muted">{fmtDay(t.start)} - {fmtDay(end)} / {items} evidence{t.project && ' / CAS project'}</span>
                  <Meter minutes={minutes} goal={t.goal * t.weeks} label="Hours" />
                </a>
                <a href={`/s/${section}?edit=${t.id}`} className="btn">Edit<span className="sr"> {t.title}</span></a>
              </li>
            ))}
          </ul>
        ) : <p className="empty">Nothing here yet. Create your first experience.</p>}
      </main>
      <Status err={sp.err} ok={sp.ok} />
    </div>
  )
}
