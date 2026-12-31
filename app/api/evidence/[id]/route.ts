import { query } from '@/lib/db'
import { opensInline } from '@/lib/evidence'
import { readStored } from '@/lib/storage'
import { currentUserId, isUuid } from '@/lib/tracker'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const [item] = isUuid(id)
    ? await query<{ storage_key: string | null; mime_type: string | null; original_name: string | null }>(
        `SELECT e.storage_key, e.mime_type, e.original_name FROM evidence e JOIN trackers t ON t.id = e.tracker_id
         WHERE e.id = $1 AND t.user_id = $2`, [id, await currentUserId()])
    : []
  if (!item?.storage_key) return new Response('Not found', { status: 404 })
  const bytes = await readStored(item.storage_key).catch(() => null)
  if (!bytes) return new Response('The file is missing from the data folder.', { status: 404 })
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': item.mime_type!,
      'Content-Disposition': `${opensInline(item.mime_type) ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(item.original_name!)}`,
      'X-Content-Type-Options': 'nosniff',
      ...(item.mime_type === 'image/svg+xml' && { 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:" }),
      'Cache-Control': 'private, no-store',
    },
  })
}
