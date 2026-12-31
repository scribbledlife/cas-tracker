import { strToU8, zipSync, type Zippable } from 'fflate'
import { query } from '@/lib/db'
import { allEvidence, filterEvidence } from '@/lib/evidence'
import { readStored } from '@/lib/storage'
import { findTracker, outcomes } from '@/lib/tracker'
import { fmtHours, fmtWeek, today, weekOf } from '@/lib/weeks'

// shortcut: builds the whole ZIP in memory, stream it once a tracker passes about 1 GB
export async function GET(req: Request) {
  const f = Object.fromEntries(new URL(req.url).searchParams)
  const t = await findTracker(f.t ?? '')
  if (!t) return new Response('Not found', { status: 404 })
  const labels = new Map((await outcomes()).map((o) => [o.id, o.label]))
  const items = filterEvidence((await allEvidence(t)).filter((e) => !e.trashed), f).reverse()
  const filtered = [f.cat, f.week, f.lo, f.q].some(Boolean)
  const loText = (lo: number[]) => lo.map((n) => `LO${n} ${labels.get(n)}`).join('; ') || 'none tagged'

  const zip: Zippable = {}
  const index = [`# ${t.title}: evidence`, '', `Exported ${today()}. ${items.length} item(s).`, '']
  for (const [i, e] of items.entries()) {
    index.push(`## ${i + 1}. ${e.title}`, '', `- Date: ${e.date} (${fmtWeek(e.week)})`, `- Category: ${e.category}`, `- Outcomes: ${loText(e.lo)}`)
    if (e.url) index.push(`- Link: ${e.url}`)
    if (e.storage_key) {
      const name = `files/${String(i + 1).padStart(3, '0')}_${e.original_name!.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')}`
      const bytes = await readStored(e.storage_key).catch(() => null)
      if (bytes) zip[name] = [new Uint8Array(bytes), { level: 0 }]
      index.push(`- File: ${bytes ? name : `MISSING FROM DISK (${e.original_name})`}`)
    }
    if (e.description) index.push('', e.description)
    index.push('')
  }
  zip['index.md'] = strToU8(index.join('\n'))

  if (!filtered) {
    const logs = await query<{ date: string; minutes: number; work: string }>(
      'SELECT entry_date::text AS date, minutes, work_done AS work FROM log_entries WHERE tracker_id = $1 ORDER BY entry_date, created_at', [t.id])
    const refs = await query<{ week: number; body: string; lo: number[] }>(
      `SELECT week_no AS week, body, ARRAY(SELECT outcome_id::int FROM reflection_outcomes WHERE reflection_id = r.id ORDER BY 1) AS lo
       FROM reflections r WHERE tracker_id = $1 ORDER BY week_no`, [t.id])
    const total = logs.reduce((s, l) => s + l.minutes, 0)
    const journal = [`# ${t.title}: journal`, '', `Total: ${fmtHours(total)} of ${fmtHours(t.goal * t.weeks)} hours`, '']
    for (let w = 1; w <= t.weeks; w++) {
      const r = refs.find((x) => x.week === w)
      journal.push(`## Week ${w}`, '', ...logs.filter((l) => weekOf(l.date, t.start, t.weeks) === w).map((l) => `- ${l.date}, ${l.minutes} min: ${l.work}`), '')
      if (r) journal.push('### Reflection', '', r.body, '', `Outcomes: ${loText(r.lo)}`, '')
    }
    zip['journal.md'] = strToU8(journal.join('\n'))
  }

  return new Response(new Uint8Array(zipSync(zip)), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="cas-pack-${today()}.zip"` },
  })
}
