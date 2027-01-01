export type Source = { uri: string; title: string }
export type Idea = { title: string; strand: string; organization: string; summary: string; unpaid: boolean; need: string; outcomes: number[]; sources: Source[] }
type Chunk = { web?: { uri?: string; title?: string } }
type Support = { segment?: { startIndex?: number; endIndex?: number }; groundingChunkIndices?: number[] }

// Links come only from Google's search metadata. Addresses the model writes itself can be invented.
export function parseIdeas(text: string, strand: string, chunks: Chunk[] = [], supports: Support[] = []): { rejected: string } | { ideas: Idea[]; sources: Source[] } | null {
  let data
  try { data = JSON.parse(text) } catch { return null }
  if (data?.isCas === false) return { rejected: String(data.reason || 'This is not a CAS search.').slice(0, 200) }
  const links = chunks.map((c) => (/^https?:\/\//i.test(c.web?.uri ?? '') ? { uri: c.web!.uri!, title: c.web!.title || 'Source' } : null))
  if (data?.isCas !== true || !Array.isArray(data.ideas) || !links.some(Boolean)) return null

  const clean = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max).trim() : '')
  // Citations are byte ranges of the raw answer: an idea owns the bytes from its title to the next title.
  let from = 0
  const starts: number[] = data.ideas.map((x: { title?: unknown } | null) => {
    const at = typeof x?.title === 'string' ? text.indexOf(JSON.stringify(x.title), from) : -1
    if (at < 0) return -1
    from = at + 1
    return Buffer.byteLength(text.slice(0, at))
  })
  const ideas: Idea[] = data.ideas.flatMap((x: Record<string, unknown> | null, i: number) => {
    const title = clean(x?.title, 60), organization = clean(x?.organization, 100), summary = clean(x?.summary), need = clean(x?.genuineNeed)
    if (!title || !organization || !summary || !need) return []
    const start = starts[i], end = starts.slice(i + 1).find((s) => s >= 0) ?? Infinity
    const cited = new Set(start < 0 ? [] : supports.filter((s) => (s.segment?.startIndex ?? 0) < end && (s.segment?.endIndex ?? 0) > start).flatMap((s) => s.groundingChunkIndices ?? []))
    const site = clean(x?.sourceSite).toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '').split('/')[0]
    return [{
      title, organization, summary, need, unpaid: x?.unpaid === true,
      strand: ['creativity', 'activity', 'service'].find((s) => s === strand || (strand === 'project' && s === x?.strand)) ?? 'service',
      outcomes: Array.isArray(x?.outcomes) ? [...new Set<number>(x.outcomes)].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort() : [],
      sources: links.filter((l, k): l is Source => l !== null && (cited.has(k) || (site.includes('.') && l.title.toLowerCase().replace(/^www\./, '') === site))),
    }]
  }).slice(0, 4)
  return ideas.length ? { ideas, sources: links.filter((l) => l !== null) } : null
}
