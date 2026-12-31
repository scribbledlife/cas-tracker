import { notFound } from 'next/navigation'
import { allEvidence, CATEGORIES, filterEvidence, isImage, MIME, type Evidence } from '@/lib/evidence'
import { findTracker, outcomes, type Outcome } from '@/lib/tracker'
import { fmtDay, fmtWeek, today } from '@/lib/weeks'
import { purgeEvidence, restoreEvidence, saveEvidence, trashEvidence } from '../../../actions'
import { ConfirmButton } from '../../../client'
import { Header, OutcomeBoxes, Status, type Params } from '../../../ui'

export const dynamic = 'force-dynamic'

function Fields({ tracker, type, e, all }: { tracker: string; type: string; e?: Evidence; all: Outcome[] }) {
  return (
    <>
      <input type="hidden" name="tracker" value={tracker} />
      <input type="hidden" name="id" value={e?.id ?? ''} />
      <input type="hidden" name="type" value={type} />
      {type === 'file' && !e && <label>File (max 100 MB) <input type="file" name="file" required accept={Object.keys(MIME).map((x) => `.${x}`).join(',')} /></label>}
      {type === 'link' && <label>Link <input type="url" name="url" required placeholder="https://" defaultValue={e?.url ?? ''} /></label>}
      <label>Title <input name="title" required defaultValue={e?.title} /></label>
      <div className="row flush">
        <label>Date it happened <input type="date" name="date" required defaultValue={e?.date ?? today()} /></label>
        <label>Category{' '}
          <select name="category" required defaultValue={e?.category ?? ''}>
            <option value="" disabled>Pick one</option>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <label>What does it show? <textarea name="description" rows={4} defaultValue={e?.description} /></label>
      <OutcomeBoxes all={all} picked={e?.lo ?? []} />
      <div className="actions">
        <button className="primary">Save</button>
        <a href={`/t/${tracker}/locker${e ? `?sel=${e.id}` : ''}`} className="btn">Cancel</a>
      </div>
    </>
  )
}

export default async function LockerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Params }) {
  const sp = await searchParams
  const t = await findTracker((await params).id)
  if (!t) notFound()
  const base = `/t/${t.id}/locker`
  const los = await outcomes()
  const everything = await allEvidence(t)
  const active = everything.filter((e) => !e.trashed)
  const trash = everything.filter((e) => e.trashed)
  const inTrash = sp.trash === '1'
  const items = inTrash ? trash : filterEvidence(active, sp)
  const sel = everything.find((e) => e.id === sp.sel)
  const add = ['file', 'link', 'note'].find((x) => x === sp.add)

  const link = (change: Record<string, string>) => {
    const next = { cat: sp.cat ?? '', week: sp.week ?? '', lo: sp.lo ?? '', q: sp.q ?? '', ...change }
    return new URLSearchParams(Object.entries(next).filter(([, v]) => v)).toString()
  }

  return (
    <div className="app">
      <Header t={t} tab="locker" />
      <aside aria-label="Filters">
        <h2>Category</h2>
        <ul className="rail">
          {['', ...CATEGORIES].map((c) => (
            <li key={c}>
              <a href={`${base}?${link({ cat: c })}`} aria-current={!inTrash && (sp.cat ?? '') === c ? 'true' : undefined}>
                <span>{c || 'all'}</span>
                <span>{c ? active.filter((e) => e.category === c).length : active.length}</span>
              </a>
            </li>
          ))}
        </ul>
        <h2>Outcomes</h2>
        <ul className="rail">
          {los.map((o) => {
            const n = active.filter((e) => e.lo.includes(o.id)).length
            const on = sp.lo === String(o.id)
            return (
              <li key={o.id}>
                <a href={`${base}?${link({ lo: on ? '' : String(o.id) })}`} className={n ? 'met' : 'under'} aria-current={on ? 'true' : undefined}>
                  <span>{o.id}. {o.label}</span>
                  <span>{n || 'NONE'}</span>
                </a>
              </li>
            )
          })}
        </ul>
        <ul className="rail">
          <li><a href={`${base}?trash=1`} aria-current={inTrash ? 'true' : undefined}><span>Trash</span><span>{trash.length}</span></a></li>
        </ul>
      </aside>
      <main>
        <div className="bar">
          <div className="actions">
            <a href={`${base}?add=file`} className="btn">+ File</a>
            <a href={`${base}?add=link`} className="btn">+ Link</a>
            <a href={`${base}?add=note`} className="btn">+ Note</a>
          </div>
          {!inTrash && <a href={`/api/pack?t=${t.id}&${link({})}`} className="btn primary">Download pack ({items.length})</a>}
        </div>

        {add ? (
          add === 'file'
            ? <form action={`/api/evidence?t=${t.id}`} method="post" encType="multipart/form-data" className="stack"><Fields tracker={t.id} type={add} all={los} /></form>
            : <form action={saveEvidence} key={add} className="stack"><Fields tracker={t.id} type={add} all={los} /></form>
        ) : (
          <>
            {!inTrash && (
              <form className="row" method="get" key={link({})}>
                {sp.cat && <input type="hidden" name="cat" value={sp.cat} />}
                {sp.lo && <input type="hidden" name="lo" value={sp.lo} />}
                <label>Week{' '}
                  <select name="week" defaultValue={sp.week ?? ''}>
                    <option value="">All</option>
                    <option value="PRE">Before start</option>
                    {Array.from({ length: t.weeks }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}
                    <option value="POST">After end</option>
                  </select>
                </label>
                <label className="grow">Find <input type="search" name="q" defaultValue={sp.q} /></label>
                <button>Filter</button>
                <a href={base} className="btn">Clear</a>
              </form>
            )}

            {sel && (
              <section className="detail" aria-label="Selected item">
                {sp.edit === '1' ? (
                  <form action={saveEvidence} key={sel.id} className="stack"><Fields tracker={t.id} type={sel.item_type} e={sel} all={los} /></form>
                ) : (
                  <>
                    <h2>{sel.title}</h2>
                    <p className="muted">{sel.date} / {fmtWeek(sel.week)} / {sel.category}{sel.original_name && ` / ${sel.original_name} (${(sel.size! / 1048576).toFixed(2)} MB)`}</p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {isImage(sel.mime_type) && <img src={`/api/evidence/${sel.id}`} alt={sel.title} />}
                    {sel.description && <p className="pre">{sel.description}</p>}
                    <p className="muted">{sel.lo.map((n) => los.find((o) => o.id === n)!).map((o) => `${o.id}. ${o.label}`).join(' / ') || 'No outcomes tagged'}</p>
                    <form className="actions">
                      <input type="hidden" name="tracker" value={t.id} />
                      <input type="hidden" name="id" value={sel.id} />
                      {sel.storage_key && <a href={`/api/evidence/${sel.id}`} target="_blank" className="btn">Open file</a>}
                      {sel.url && <a href={sel.url} target="_blank" rel="noreferrer" className="btn">Open link</a>}
                      {sel.trashed ? (
                        <>
                          <button formAction={restoreEvidence}>Restore</button>
                          <ConfirmButton ask="Delete forever? The file is erased and cannot be recovered." formAction={purgeEvidence} className="danger">Delete forever</ConfirmButton>
                        </>
                      ) : (
                        <>
                          <a href={`${base}?sel=${sel.id}&edit=1`} className="btn">Edit</a>
                          <button formAction={trashEvidence} className="danger">Trash</button>
                        </>
                      )}
                    </form>
                  </>
                )}
              </section>
            )}

            {items.length ? (
              <table>
                <thead><tr><th>Date</th><th>Type</th><th>Title</th><th>LO</th><th>Week</th></tr></thead>
                <tbody>
                  {items.map((e) => (
                    <tr key={e.id} className={e.id === sel?.id ? 'selected' : ''}>
                      <td>{fmtDay(e.date)}</td>
                      <td>{e.category}</td>
                      <td className="wide"><a href={`${base}?${inTrash ? 'trash=1' : link({})}&sel=${e.id}`}>{e.title}</a></td>
                      <td>{e.lo.join(',') || '-'}</td>
                      <td>{fmtWeek(e.week)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="empty">{inTrash ? 'Trash is empty.' : active.length ? 'Nothing matches these filters.' : 'No evidence yet. Add a file, link or note.'}</p>}
          </>
        )}
      </main>
      <Status err={sp.err} ok={sp.ok}>{los.filter((o) => active.some((e) => e.lo.includes(o.id))).length}/7 OUTCOMES COVERED</Status>
    </div>
  )
}
