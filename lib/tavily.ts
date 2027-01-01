export type Result = { title: string; url: string; content: string }

export async function tavilySearch(query: string): Promise<Result[]> {
  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.TAVILY_API_KEY}` },
    body: JSON.stringify({ query, search_depth: 'basic', max_results: 6 }),
    signal: AbortSignal.timeout(20_000),
  })
  if (!res.ok) throw new Error(`Tavily search failed with status ${res.status}`)
  const data = await res.json()
  return (data.results ?? [])
    .filter((r: { url?: unknown }) => /^https?:\/\//i.test(String(r.url ?? '')))
    .map((r: { title?: unknown; url: string; content?: unknown }) => ({
      title: String(r.title ?? 'Source').slice(0, 200),
      url: r.url,
      content: String(r.content ?? '').slice(0, 500),
    }))
}
