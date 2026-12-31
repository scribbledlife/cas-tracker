import { query } from './db'
import type { Tracker } from './tracker'
import { pickOutcomes } from './tracker'
import { isDate, weekOf, type Week } from './weeks'

export const CATEGORIES = ['photo', 'video', 'circuit', 'code', 'document', 'supervisor', 'other']
export const MAX_BYTES = 100 * 1024 * 1024

// Allowlist. HTML is left out on purpose: it can run scripts inside this app.
// SVG can too, so it is only ever shown through <img> (scripts never run there) and downloads when opened.
export const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', heic: 'image/heic', svg: 'image/svg+xml',
  mp4: 'video/mp4', mov: 'video/quicktime', pdf: 'application/pdf', zip: 'application/zip',
  doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
}
for (const ext of ['txt', 'md', 'csv', 'ino', 'c', 'h', 'cpp', 'py', 'js', 'ts', 'json', 'asc', 'gbr']) MIME[ext] = 'text/plain'
for (const ext of ['sch', 'brd', 'fzz', 'kicad_sch', 'kicad_pcb', 'kicad_pro']) MIME[ext] = 'application/octet-stream'

export const isImage = (mime: string | null) => /^image\/(jpeg|png|gif|webp|svg\+xml)$/.test(mime ?? '')
export const opensInline = (mime: string | null) => (isImage(mime) && mime !== 'image/svg+xml') || mime === 'video/mp4' || mime === 'application/pdf'

export type Evidence = {
  id: string
  item_type: 'file' | 'link' | 'note'
  category: string
  title: string
  description: string
  date: string
  url: string | null
  original_name: string | null
  storage_key: string | null
  mime_type: string | null
  size: number | null
  trashed: boolean
  lo: number[]
  week: Week
}

export async function allEvidence(t: Tracker) {
  const rows = await query<Evidence>(
    `SELECT id, item_type, category, title, description, evidence_date::text AS date, url, original_name,
            storage_key, mime_type, size_bytes::float8 AS size, deleted_at IS NOT NULL AS trashed,
            ARRAY(SELECT outcome_id::int FROM evidence_outcomes WHERE evidence_id = e.id ORDER BY 1) AS lo
     FROM evidence e WHERE tracker_id = $1 ORDER BY evidence_date DESC, created_at DESC`,
    [t.id],
  )
  return rows.map((e) => ({ ...e, week: weekOf(e.date, t.start, t.weeks) }))
}

export type Filters = { cat?: string; week?: string; lo?: string; q?: string }

export function filterEvidence(items: Evidence[], f: Filters) {
  const q = f.q?.trim().toLowerCase()
  return items.filter(
    (e) =>
      (!f.cat || e.category === f.cat) &&
      (!f.week || String(e.week) === f.week) &&
      (!f.lo || e.lo.includes(Number(f.lo))) &&
      (!q || `${e.title} ${e.description} ${e.original_name ?? ''}`.toLowerCase().includes(q)),
  )
}

export function parseEvidence(fd: FormData) {
  const text = (k: string) => String(fd.get(k) ?? '').trim()
  const v = {
    title: text('title'), description: text('description'), date: text('date'),
    category: text('category'), url: text('url') || null, lo: pickOutcomes(fd),
  }
  if (!v.title) throw new UserError('Title is required.')
  if (!isDate(v.date)) throw new UserError('Date is not valid.')
  if (!CATEGORIES.includes(v.category)) throw new UserError('Pick a category.')
  if (v.url && !(/^https?:\/\//i.test(v.url) && URL.canParse(v.url))) {
    throw new UserError('Link must start with http:// or https://')
  }
  return v
}

export class UserError extends Error {}

type StoredFile = { key: string; name: string; mime: string; size: number }

export async function insertEvidence(t: Tracker, type: Evidence['item_type'], v: ReturnType<typeof parseEvidence>, file?: StoredFile) {
  const id = crypto.randomUUID()
  await query(
    `WITH e AS (
       INSERT INTO evidence (id, tracker_id, item_type, category, title, description, evidence_date, url,
                             storage_key, original_name, mime_type, size_bytes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id)
     INSERT INTO evidence_outcomes SELECT e.id, unnest($13::smallint[]) FROM e`,
    [id, t.id, type, v.category, v.title, v.description, v.date, v.url,
      file?.key ?? null, file?.name ?? null, file?.mime ?? null, file?.size ?? null, v.lo],
  )
  return id
}
