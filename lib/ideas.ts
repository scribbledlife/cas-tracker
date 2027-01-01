export type Source = { uri: string; title: string }
export type Idea = { title: string; strand: string; organization: string; summary: string; unpaid: boolean; need: string; outcomes: number[]; sources: Source[] }
type Result = { url: string; title: string }

// Sources come only from the search results we sent. A URL the model writes itself is dropped.
export function parseIdeas(text: string, strand: string, results: Result[]): { rejected: string } | { ideas: Idea[] } | null {
  let data
  try { data = JSON.parse(text) } catch { return null }
  if (data?.isCas === false) return { rejected: String(data.reason || 'This is not a CAS search.').slice(0, 200) }
  if (data?.isCas !== true || !Array.isArray(data.ideas)) return null

  const clean = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '')
  const ideas: Idea[] = data.ideas.flatMap((x: Record<string, unknown> | null) => {
    const title = clean(x?.title, 60), organization = clean(x?.organization, 100), summary = clean(x?.summary), need = clean(x?.genuineNeed)
    if (!title || !organization || !summary || !need) return []
    const asked = Array.isArray(x?.sourceUrls) ? x.sourceUrls.map(String) : []
    const sources = results.filter((r) => asked.includes(r.url)).map((r) => ({ uri: r.url, title: r.title || 'Source' }))
    if (!sources.length) return []
    return [{
      title, organization, summary, need, sources, unpaid: x?.unpaid === true,
      strand: ['creativity', 'activity', 'service'].find((s) => s === strand || (strand === 'project' && s === x?.strand)) ?? 'service',
      outcomes: Array.isArray(x?.outcomes) ? [...new Set<number>(x.outcomes)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort() : [],
    }]
  }).slice(0, 4)
  return ideas.length ? { ideas } : null
}
