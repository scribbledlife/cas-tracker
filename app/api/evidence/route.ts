import { insertEvidence, MAX_BYTES, MIME, parseEvidence, UserError } from '@/lib/evidence'
import { removeStored, saveFile } from '@/lib/storage'
import { findTracker } from '@/lib/tracker'

const see = (location: string) => new Response(null, { status: 303, headers: { Location: location } })

export async function POST(req: Request) {
  // The tracker id is in the URL so an oversize upload can be refused before reading the body.
  const t = await findTracker(new URL(req.url).searchParams.get('t') ?? '')
  if (!t) return new Response('Not found', { status: 404 })
  const go = (params: Record<string, string>) => see(`/t/${t.id}/locker?${new URLSearchParams(params)}`)
  try {
    // 1MB of slack covers the text fields around the file
    if (Number(req.headers.get('content-length')) > MAX_BYTES + 1024 * 1024) throw new UserError('File is over 100 MB. Add it as a link.')
    const fd = await req.formData()
    const v = parseEvidence(fd)
    const file = fd.get('file')
    if (!(file instanceof File) || !file.size) throw new UserError('Pick a file that is not empty.')
    if (file.size > MAX_BYTES) throw new UserError('File is over 100 MB. Add it as a link.')
    const ext = file.name.split('.').pop()!.toLowerCase()
    if (!Object.hasOwn(MIME, ext)) throw new UserError(`.${ext} files are not allowed. Put it in a ZIP.`)

    const key = `${crypto.randomUUID()}.${ext}`
    await saveFile(key, new Uint8Array(await file.arrayBuffer()))
    try {
      const id = await insertEvidence(t, 'file', { ...v, url: null }, { key, name: file.name, mime: MIME[ext], size: file.size })
      return go({ sel: id, ok: 'Evidence saved' })
    } catch (e) {
      await removeStored(key)
      throw e
    }
  } catch (e) {
    if (e instanceof UserError) return go({ add: 'file', err: e.message })
    throw e
  }
}
