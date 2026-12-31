import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.CAS_DATA_DIR || 'data')
const FILES = path.join(DATA_DIR, 'files')

export async function saveFile(key: string, bytes: Uint8Array) {
  await mkdir(FILES, { recursive: true })
  await writeFile(path.join(FILES, key), bytes, { flag: 'wx' })
}
export const readStored = (key: string) => readFile(path.join(FILES, key))
export const removeStored = (key: string) => rm(path.join(FILES, key), { force: true })

// First bytes only, so a preview never loads a 100 MB file.
export async function peekStored(key: string, bytes = 300) {
  const file = await open(path.join(FILES, key)).catch(() => null)
  if (!file) return ''
  try {
    const { buffer, bytesRead } = await file.read(Buffer.alloc(bytes), 0, bytes, 0)
    return buffer.toString('utf8', 0, bytesRead)
  } finally {
    await file.close()
  }
}
