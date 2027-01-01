'use server'

import { redirect } from 'next/navigation'
import { query } from '@/lib/db'
import { insertEvidence, parseEvidence, UserError } from '@/lib/evidence'
import { removeStored } from '@/lib/storage'
import { currentUserId, findTracker, pickOutcomes, SECTIONS, STRANDS } from '@/lib/tracker'
import { isDate, weekCount, weekOf } from '@/lib/weeks'

const str = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim()

// Dev only: refills the AI credits for local testing.
export async function resetCredits() {
  if (process.env.NODE_ENV !== 'development') return
  await query('UPDATE ai_credits SET credits_remaining = credits_total WHERE user_id = $1', [await currentUserId()])
}

async function own(fd: FormData) {
  const t = await findTracker(str(fd, 'tracker'))
  if (!t) redirect('/')
  return t
}

export async function saveLog(fd: FormData) {
  const t = await own(fd)
  const id = str(fd, 'id')
  const date = str(fd, 'date')
  const minutes = Number(str(fd, 'minutes'))
  const work = str(fd, 'work')
  const week = isDate(date) ? weekOf(date, t.start, t.end) : 'PRE'

  const err =
    typeof week !== 'number' ? 'Date must be inside the project weeks.'
    : !Number.isInteger(minutes) || minutes < 1 || minutes > 1440 ? 'Time must be 1 to 1440 minutes.'
    : !work ? 'Say what you built.'
    : ''
  if (err) redirect(`/t/${t.id}?${new URLSearchParams({ week: str(fd, 'week'), edit: id, err })}`)

  if (id) {
    await query(
      `UPDATE log_entries SET entry_date = $3, minutes = $4, work_done = $5, updated_at = now()
       WHERE id = $1 AND tracker_id = $2`,
      [id, t.id, date, minutes, work],
    )
  } else {
    await query('INSERT INTO log_entries (tracker_id, entry_date, minutes, work_done) VALUES ($1,$2,$3,$4)', [t.id, date, minutes, work])
  }
  redirect(`/t/${t.id}?week=${week}&ok=Entry+saved`)
}

export async function deleteLog(fd: FormData) {
  const t = await own(fd)
  await query('DELETE FROM log_entries WHERE id = $1 AND tracker_id = $2', [str(fd, 'id'), t.id])
  redirect(`/t/${t.id}?${new URLSearchParams({ week: str(fd, 'week'), ok: 'Entry deleted' })}`)
}

export async function saveReflection(fd: FormData) {
  const t = await own(fd)
  const week = Number(str(fd, 'week'))
  if (!Number.isInteger(week) || week < 1 || week > t.weeks) redirect(`/t/${t.id}`)
  await query(
    `WITH r AS (
       INSERT INTO reflections (tracker_id, week_no, body) VALUES ($1,$2,$3)
       ON CONFLICT (tracker_id, week_no) DO UPDATE SET body = EXCLUDED.body, updated_at = now() RETURNING id),
     d AS (DELETE FROM reflection_outcomes WHERE reflection_id IN (SELECT id FROM r) AND outcome_id <> ALL($4::smallint[]))
     INSERT INTO reflection_outcomes SELECT r.id, unnest($4::smallint[]) FROM r ON CONFLICT DO NOTHING`,
    [t.id, week, str(fd, 'body'), pickOutcomes(fd)],
  )
  redirect(`/t/${t.id}?week=${week}&tab=reflect&ok=Reflection+saved`)
}

export async function saveEvidence(fd: FormData) {
  const t = await own(fd)
  let id = str(fd, 'id')
  const type = str(fd, 'type')
  let to: Record<string, string>
  try {
    const v = parseEvidence(fd)
    if (type === 'link' && !v.url) throw new UserError('Link is required.')
    if (id) {
      await query(
        `WITH e AS (
           UPDATE evidence SET category = $3, title = $4, description = $5, evidence_date = $6, url = $7
           WHERE id = $1 AND tracker_id = $2 RETURNING id),
         d AS (DELETE FROM evidence_outcomes WHERE evidence_id IN (SELECT id FROM e) AND outcome_id <> ALL($8::smallint[]))
         INSERT INTO evidence_outcomes SELECT e.id, unnest($8::smallint[]) FROM e ON CONFLICT DO NOTHING`,
        [id, t.id, v.category, v.title, v.description, v.date, v.url, v.lo],
      )
    } else {
      id = await insertEvidence(t, type === 'link' ? 'link' : 'note', v)
    }
    to = { sel: id, ok: 'Evidence saved' }
  } catch (e) {
    if (!(e instanceof UserError)) throw e
    to = id ? { sel: id, edit: '1', err: e.message } : { add: type, err: e.message }
  }
  redirect(`/t/${t.id}/locker?${new URLSearchParams(to)}`)
}

export async function trashEvidence(fd: FormData) {
  const t = await own(fd)
  await query('UPDATE evidence SET deleted_at = now() WHERE id = $1 AND tracker_id = $2', [str(fd, 'id'), t.id])
  redirect(`/t/${t.id}/locker?ok=Moved+to+Trash`)
}

export async function restoreEvidence(fd: FormData) {
  const t = await own(fd)
  const id = str(fd, 'id')
  await query('UPDATE evidence SET deleted_at = NULL WHERE id = $1 AND tracker_id = $2', [id, t.id])
  redirect(`/t/${t.id}/locker?${new URLSearchParams({ sel: id, ok: 'Restored' })}`)
}

export async function purgeEvidence(fd: FormData) {
  const t = await own(fd)
  const [gone] = await query<{ storage_key: string | null }>(
    'DELETE FROM evidence WHERE id = $1 AND tracker_id = $2 AND deleted_at IS NOT NULL RETURNING storage_key',
    [str(fd, 'id'), t.id],
  )
  if (gone?.storage_key) await removeStored(gone.storage_key)
  redirect(`/t/${t.id}/locker?trash=1&ok=Deleted+forever`)
}

const sectionOf = (fd: FormData) => (SECTIONS.includes(str(fd, 'section')) ? str(fd, 'section') : 'creativity')

export async function saveTracker(fd: FormData) {
  const id = str(fd, 'tracker')
  const section = sectionOf(fd)
  const old = id ? await own(fd) : undefined
  const title = str(fd, 'title')
  const strands = STRANDS.filter((x) => fd.getAll('strand').includes(x))
  const goal = Math.round(Number(str(fd, 'hours')) * 60)
  // Dates are fixed after creation, so existing logs never fall outside the range.
  const start = old?.start ?? str(fd, 'start')
  const end = old?.end ?? str(fd, 'end')
  const weeks = weekCount(start, end)

  const err =
    !title || title.length > 60 ? 'Title must be 1 to 60 characters.'
    : !strands.length ? 'Pick at least one strand.'
    : !(goal >= 30 && goal <= 2400) ? 'Weekly goal must be 0.5 to 40 hours.'
    : !isDate(start) ? 'Start date is not valid.'
    : !isDate(end) || end < start ? 'End date must be on or after the start date.'
    : weeks > 104 ? 'An experience can last up to 104 weeks.'
    : ''
  if (err) redirect(`/s/${section}?${new URLSearchParams({ ...(id ? { edit: id } : { add: '1' }), err })}`)

  const fields = [await currentUserId(), title, strands, fd.has('project'), goal]
  if (old) {
    await query(
      'UPDATE trackers SET title = $2, strands = $3, is_cas_project = $4, weekly_goal_minutes = $5 WHERE user_id = $1 AND id = $6',
      [...fields, old.id],
    )
    redirect(`/s/${section}?ok=Experience+saved`)
  }
  const [made] = await query<{ id: string }>(
    `INSERT INTO trackers (user_id, title, strands, is_cas_project, weekly_goal_minutes, start_date, end_date, week_count)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [...fields, start, end, weeks],
  )
  redirect(`/t/${made.id}?ok=Experience+created`)
}

export async function setCompleted(fd: FormData) {
  const t = await own(fd)
  const done = str(fd, 'completed') === '1'
  await query('UPDATE trackers SET completed = $2 WHERE id = $1', [t.id, done])
  redirect(`/s/${sectionOf(fd)}?ok=${done ? 'Marked+completed' : 'Reopened'}`)
}

// One DELETE is atomic, and the foreign keys cascade to logs, reflections, evidence, weeks and outcome links.
// Uploaded files are removed from disk after the rows are gone, so a failed delete never orphans the rows.
export async function deleteTracker(fd: FormData) {
  const t = await own(fd)
  const section = sectionOf(fd)
  const keys = (await query<{ storage_key: string }>('SELECT storage_key FROM evidence WHERE tracker_id = $1 AND storage_key IS NOT NULL', [t.id])).map((r) => r.storage_key)
  try {
    await query('DELETE FROM trackers WHERE id = $1', [t.id])
  } catch (e) {
    console.error('[delete] experience delete failed:', e instanceof Error ? e.message : e)
    redirect(`/s/${section}?${new URLSearchParams({ edit: t.id, err: 'Could not delete. Nothing was removed. Try again.' })}`)
  }
  const failed = (await Promise.allSettled(keys.map(removeStored))).filter((r) => r.status === 'rejected')
  failed.forEach((r) => console.error('[delete] file not removed:', r.reason))
  redirect(`/s/${section}?${new URLSearchParams(failed.length
    ? { err: `Experience deleted, but ${failed.length} uploaded file${failed.length === 1 ? '' : 's'} could not be removed from disk.` }
    : { ok: 'Experience deleted' })}`)
}
