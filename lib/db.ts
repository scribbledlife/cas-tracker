import { mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { DATA_DIR } from './storage'

// Kept on globalThis: dev hot reload re-runs this module, and opening the folder twice corrupts it.
const g = globalThis as unknown as { casDb?: Promise<PGlite> }

async function open() {
  mkdirSync(DATA_DIR, { recursive: true })
  const db = await PGlite.create(path.join(DATA_DIR, 'db'))
  await db.exec(readFileSync('db/schema.sql', 'utf8'))
  await db.exec(readFileSync('db/seed.sql', 'utf8'))
  return db
}

export async function query<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  const db = await (g.casDb ??= open())
  return (await db.query<T>(sql, params)).rows
}
