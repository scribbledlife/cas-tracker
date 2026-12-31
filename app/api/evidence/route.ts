import { insertEvidence, MAX_BYTES, MIME, parseEvidence, UserError } from '@/lib/evidence'
import { removeStored, saveFile } from '@/lib/storage'
import { findTracker } from '@/lib/tracker'

export async function POST(req: Request) {
  // Ids are in the URL so an oversize upload can be refused before reading the body.
  const url = new URL(req.url).searchParams
  const t = await findTracker(url.get('t') ?? '')
  if (!t) return new Response('Not found', { status: 404 })
  // A week means the quick form on the tracker page: go back there, and a link is allowed in place of a file.
  const week = url.get('week')
  const go = (to: Record<string, string>) => {
    const query = week ? { week, tab: url.get('tab') ?? '', ...(to.err ? { add: '1', err: to.err } : { ok: to.ok }) } : to
    return new Response(null, { status: 303, headers: { Location: `/t/${t.id}${week ? '' : '/locker'}?${new URLSearchParams(query)}` } })
  }
  try {
    // 1MB of slack covers the text fields around the file
    if (Number(req.headers.get('content-length')) > MAX_BYTES + 1024 * 1024) throw new UserError('File is over 100 MB. Add it as a link.')
    const fd = await req.formData()
    const v = parseEvidence(fd)
    const file = fd.get('file')
    if (week && !(file instanceof File && file.name)) {
      if (!v.url) throw new UserError('Choose a file or paste a link.')
      return go({ sel: await insertEvidence(t, 'link', v), ok: 'Evidence saved' })
    }
    if (!(file instanceof File) || !file.size) throw new UserError('Pick a file that is not empty.')
    if (v.url) throw new UserError('Add a file or a link, not both.')
    if (file.size > MAX_BYTES) throw new UserError('File is over 100 MB. Add it as a link.')
    const ext = file.name.split('.').pop()!.toLowerCase()
    if (!Object.hasOwn(MIME, ext)) throw new UserError(`.${ext} files are not allowed. Put it in a ZIP.`)

    const key = `${crypto.randomUUID()}.${ext}`
    await saveFile(key, new Uint8Array(await file.arrayBuffer()))
    try {
      const id = await insertEvidence(t, 'file', v, { key, name: file.name, mime: MIME[ext], size: file.size })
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
