import { fail, withCredit } from '@/lib/ai'
import { askScout } from '@/lib/scout'
import { SECTIONS } from '@/lib/tracker'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const text = (k: string) => (typeof body?.[k] === 'string' ? body[k].trim() : '')
  const search = { strand: text('strand'), city: text('city'), interests: text('interests'), availability: text('availability') }
  if (!SECTIONS.includes(search.strand)) return fail('Pick a strand.')
  if (search.city.length < 2 || search.city.length > 80) return fail('City must be 2 to 80 characters.')
  if (search.interests.length < 2 || search.interests.length > 200) return fail('Interests must be 2 to 200 characters.')
  if (search.availability.length > 100) return fail('Availability must be 100 characters or fewer.')
  return withCredit(() => askScout(search), 'Google Search is not in the free tier: turn on billing for this API key in Google AI Studio.')
}
