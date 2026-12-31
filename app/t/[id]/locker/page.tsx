import { notFound } from 'next/navigation'
import { allEvidence, CATEGORIES, filterEvidence, isImage, MIME, type Evidence } from '@/lib/evidence'
import { findTracker, outcomes, type Outcome } from '@/lib/tracker'
import { fmtDay, fmtWeek, today } from '@/lib/weeks'
import { purgeEvidence, restoreEvidence, saveEvidence, trashEvidence } from '../../../actions'
import { ConfirmButton } from '../../../client'
import { Header, OutcomeBoxes, OutcomeList, Status, type Params } from '../../../ui'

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
  const inspect = (id: string) => `${base}?${[inTrash ? 'trash=1' : link({}), `sel=${id}`].filter(Boolean).join('&')}`

  const filtered = Boolean(sp.cat || sp.week || sp.lo || sp.q)
  const files = items.filter((e) => e.storage_key)
  const bytes = files.reduce((s, e) => s + (e.size ?? 0), 0)
  const covered = new Set(items.flatMap((e) => e.lo)).size
  const emptyText = inTrash ? 'Trash is empty.' : active.length ? 'Nothing matches these filters.' : 'No evidence yet. Add a file, link or note.'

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
      <main className="lk">
        <section className="lk-list" aria-label="Evidence">
          <div className="bar">
            <div className="actions">
              <a href={`${base}?add=file`} className="btn">+ File</a>
              <a href={`${base}?add=link`} className="btn">+ Link</a>
              <a href={`${base}?add=note`} className="btn">+ Note</a>
            </div>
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

              {items.length ? (
                <ul className="ecards">
                  {items.map((e) => (
                    <li key={e.id}>
                      <a href={inspect(e.id)} className="bracket ecard" aria-current={e.id === sel?.id ? 'true' : undefined}>
                        {isImage(e.mime_type) && <img src={`/api/evidence/${e.id}`} alt="" loading="lazy" className="thumb" />}
                        <span className="ecard-top"><span>{e.category}</span><span>{fmtWeek(e.week)}</span></span>
                        <span className="ecard-title">{e.title}</span>
                        <span className="muted">{fmtDay(e.date)}{e.original_name && ` / ${e.original_name}`}</span>
                        <span className="ecard-lo">
                          {e.lo.length ? e.lo.map((n) => <span key={n} className="tag">LO{n}</span>) : <span className="muted">No outcome tagged</span>}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : <div className="void"><span className="void-tag">[ EMPTY ]</span><p>{emptyText}</p></div>}
            </>
          )}
        </section>

        <aside className="dock lk-side" aria-label="Inspector">
          <section>
            {!sel ? (
              <div className="void"><span className="void-tag">[ NO SELECTION ]</span><p>Select an item to see its details, outcomes and file.</p></div>
            ) : sp.edit === '1' ? (
              <form key={sel.id} action={saveEvidence} className="stack"><Fields tracker={t.id} type={sel.item_type} e={sel} all={los} /></form>
            ) : (
              <div className="insp">
                <h2>{sel.title}</h2>
                <p className="muted">{sel.date} / {fmtWeek(sel.week)} / {sel.category}</p>
                {sel.original_name && <p className="muted">{sel.original_name} ({(sel.size! / 1048576).toFixed(2)} MB)</p>}
                {sel.trashed && <p className="bad">In Trash</p>}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {isImage(sel.mime_type) && <img src={`/api/evidence/${sel.id}`} alt={sel.title} />}
                {sel.description && <p className="pre">{sel.description}</p>}
                <p className="label">Outcomes</p>
                <OutcomeList all={los} lit={sel.lo} />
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
              </div>
            )}
          </section>

          <section className="bracket" aria-labelledby="pk">
            <h2 id="pk">Pack preview</h2>
            {inTrash ? (
              <p className="muted">Trash is not in packs. Restore items to include them.</p>
            ) : (
              <>
                <dl className="kv">
                  <div><dt>Items</dt><dd>{items.length}</dd></div>
                  <div><dt>Files</dt><dd>{files.length} ({(bytes / 1048576).toFixed(1)} MB)</dd></div>
                  <div><dt>Links</dt><dd>{items.filter((e) => e.item_type === 'link').length}</dd></div>
                  <div><dt>Notes</dt><dd>{items.filter((e) => e.item_type === 'note').length}</dd></div>
                  <div><dt>Outcomes</dt><dd>{covered}/7</dd></div>
                  <div><dt>Includes</dt><dd>{filtered ? 'index.md' : 'index.md, journal.md'}</dd></div>
                </dl>
                {items.length > 0 && (
                  <ul className="pk-list">
                    {items.slice(0, 6).map((e) => <li key={e.id}>{e.title}</li>)}
                    {items.length > 6 && <li className="muted">+ {items.length - 6} more</li>}
                  </ul>
                )}
                {items.length ? (
                  <a href={`/api/pack?t=${t.id}&${link({})}`} className="btn primary">Compile pack ({items.length})</a>
                ) : <p className="muted">Nothing to compile.</p>}
              </>
            )}
          </section>
        </aside>
      </main>
      <Status err={sp.err} ok={sp.ok}>{los.filter((o) => active.some((e) => e.lo.includes(o.id))).length}/7 OUTCOMES COVERED</Status>
    </div>
  )
}
