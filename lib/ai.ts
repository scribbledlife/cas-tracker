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

export const fail = (error: string, status = 400) => Response.json({ ok: false, error }, { status })

// Raw status and message from Gemini (ApiError) or Tavily, for the server console.
const detail = (e: unknown) => {
  const status = (e as { status?: unknown })?.status
  return `${status ? `status ${status}: ` : ''}${e instanceof Error ? e.message : String(e)}`
}

// Runs one paid call. A throw, or a null answer, gives the credit back. A rejected goal does not: the model was used.
export async function withCredit(run: () => Promise<{ rejected: string } | object | null>, quotaHint: string) {
  if (!process.env.GEMINI_API_KEY) return fail('GEMINI_API_KEY is missing. Add it to .env.local, then restart the app.', 503)
  if (!(await takeCredit())) return fail('No AI credits left.', 429)
  let answer: Awaited<ReturnType<typeof run>>
  try {
    answer = await run()
  } catch (e) {
    console.error('[ai] call failed:', detail(e))
    await refundCredit()
    return fail((e as { status?: number }).status === 429
      ? `The AI service is over its quota. No credit was used. ${quotaHint}`
      : 'The AI or search service did not return a usable answer. No credit was used. Try again.', 502)
  }
  if (!answer) {
    console.error('[ai] call returned no usable answer')
    await refundCredit()
    return fail('The AI or search service did not return a usable answer. No credit was used. Try again.', 502)
  }
  const remaining = (await credits().catch(() => null))?.remaining ?? null
  return 'rejected' in answer
    ? Response.json({ ok: false, error: `Not a CAS goal: ${answer.rejected}`, remaining }, { status: 422 })
    : Response.json({ ok: true, ...answer, remaining })
}
