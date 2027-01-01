export type Source = { uri: string; title: string }
export type Idea = { title: string; strand: string; organization: string; summary: string; unpaid: boolean; need: string; outcomes: number[]; sources: Source[] }
export type Found = { ideas: Idea[]; sources: Source[] }
type Result = { url: string; title: string }

const clean = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '')

// Sources come only from the search results we sent. A URL the model writes itself is dropped,
// and so is an idea with no real source. Missing text gets a safe fallback instead of failing the whole answer.
export function parseIdeas(text: string, strand: string, results: Result[]): { rejected: string } | Found | null {
  let data: unknown
  try { data = JSON.parse(text) } catch { return null }
  if (!data || typeof data !== 'object') return null
  const d = data as Record<string, unknown>
  if (d.isCas === false) return { rejected: clean(d.reason, 200) || 'This is not a CAS search.' }
  if (d.isCas !== true || !Array.isArray(d.ideas)) return null

  const ideas: Idea[] = d.ideas.flatMap((x: unknown) => {
    if (!x || typeof x !== 'object') return []
    const o = x as Record<string, unknown>
    const asked = Array.isArray(o.sourceUrls) ? o.sourceUrls.map(String) : []
    const sources = results.filter((r) => asked.includes(r.url)).map((r) => ({ uri: r.url, title: r.title || 'Source' }))
    if (!sources.length) return []
    return [{
      title: clean(o.title, 60) || sources[0].title,
      organization: clean(o.organization, 100) || sources[0].title,
      summary: clean(o.summary) || 'Open the source for details.',
      need: clean(o.genuineNeed) || '',
      unpaid: o.unpaid === true,
      strand: ['creativity', 'activity', 'service'].find((s) => s === strand || (strand === 'project' && s === o.strand)) ?? 'service',
      outcomes: Array.isArray(o.outcomes) ? [...new Set<number>(o.outcomes)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort() : [],
      sources,
    }]
  }).slice(0, 4)
  if (!ideas.length) return null

  const seen = new Set<string>()
  const sources = ideas.flatMap((i) => i.sources).filter((s) => !seen.has(s.uri) && seen.add(s.uri))
  return { ideas, sources }
}
