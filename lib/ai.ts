import { query } from './db'
import { currentUserId } from './tracker'

// gemini-2.5-flash was retired on 2026-12-01. Google points to this model instead.
export const MODEL = 'gemini-3.5-flash-lite'

export type Credits = { remaining: number; total: number }

export async function credits() {
  const [row] = await query<Credits>('SELECT credits_remaining AS remaining, credits_total AS total FROM ai_credits WHERE user_id = $1', [await currentUserId()])
  return row ?? { remaining: 0, total: 0 }
}

// Taken before the call and in one statement, so parallel requests cannot spend the same credit.
const takeCredit = async () =>
  (await query('UPDATE ai_credits SET credits_remaining = credits_remaining - 1 WHERE user_id = $1 AND credits_remaining > 0 RETURNING user_id', [await currentUserId()])).length > 0
const refundCredit = async () =>
  query('UPDATE ai_credits SET credits_remaining = least(credits_total, credits_remaining + 1) WHERE user_id = $1', [await currentUserId()])

export const fail = (error: string, status = 400) => Response.json({ error }, { status })

// Runs one paid call. Failures (a throw or null) give the credit back. A rejected goal does not: the model was used.
export async function withCredit(run: () => Promise<{ rejected: string } | object | null>, quotaHint: string) {
  if (!process.env.GEMINI_API_KEY) return fail('GEMINI_API_KEY is missing. Add it to .env.local, then restart the app.', 503)
  if (!(await takeCredit())) return fail('No AI credits left.', 429)
  try {
    const answer = await run()
    if (!answer) throw new Error('Gemini returned an incomplete answer')
    const { remaining } = await credits()
    return 'rejected' in answer
      ? Response.json({ error: `Not a CAS goal: ${answer.rejected}`, remaining }, { status: 422 })
      : Response.json({ ...answer, remaining })
  } catch (e) {
    await refundCredit()
    console.error('Gemini call failed:', e instanceof Error ? e.message : e)
    return fail((e as { status?: number }).status === 429
      ? `The AI service is over its quota. No credit was used. ${quotaHint}`
      : 'The AI or search service did not return a usable answer. No credit was used. Try again.', 502)
  }
}
