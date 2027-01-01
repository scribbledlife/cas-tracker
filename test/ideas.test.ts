import test from 'node:test'
import assert from 'node:assert/strict'
import { parseIdeas } from '../lib/ideas.ts'

const idea = (title: string, more = {}) => ({ title, strand: 'activity', organization: 'Org', summary: 'Do it', unpaid: true, genuineNeed: 'Need', outcomes: [5, 9, 2, 5], sourceSite: '', ...more })
const answer = (ideas: unknown) => JSON.stringify({ isCas: true, reason: '', ideas })
const chunks = [{ web: { uri: 'https://g.test/a', title: 'a.org' } }, { web: { uri: 'https://g.test/b', title: 'b.org' } }, { web: { uri: 'javascript:alert(1)', title: 'bad.org' } }]
const ideas = (r: ReturnType<typeof parseIdeas>) => (r && 'ideas' in r ? r.ideas : [])

test('links each idea to the pages cited inside its own text', () => {
  const text = answer([idea('Caf\u00e9 \u00e9\u00e9\u00e9\u00e9'), idea('Two')])
  const second = Buffer.byteLength(text.slice(0, text.indexOf('"Two"')))
  const got = ideas(parseIdeas(text, 'service', chunks, [
    { segment: { endIndex: second - 5 }, groundingChunkIndices: [0] },
    { segment: { startIndex: second + 1, endIndex: second + 20 }, groundingChunkIndices: [1, 2] },
  ]))
  assert.deepEqual(got.map((x) => x.sources.map((s) => s.title)), [['a.org'], ['b.org']])
  assert.deepEqual(got[0].outcomes, [2, 5])
  assert.equal(got[0].strand, 'service')
})

test('falls back to the site name, and never uses an address from the model', () => {
  const got = ideas(parseIdeas(answer([idea('One', { sourceSite: 'https://www.b.org/x' }), idea('Two', { sourceSite: 'made-up.org' })]), 'project', chunks))
  assert.deepEqual(got.map((x) => x.sources.map((s) => s.uri)), [['https://g.test/b'], []])
  assert.equal(got[0].strand, 'activity')
})

test('refuses answers without search results or without ideas', () => {
  assert.equal(parseIdeas(answer([idea('One')]), 'service', []), null)
  assert.equal(parseIdeas(answer([idea('One')]), 'service', [chunks[2]]), null)
  assert.equal(parseIdeas(answer([null, idea('')]), 'service', chunks), null)
  assert.equal(parseIdeas('{"isCas":true', 'service', chunks), null)
  assert.deepEqual(parseIdeas('{"isCas":false,"reason":"No","ideas":[]}', 'service'), { rejected: 'No' })
  assert.equal(ideas(parseIdeas(answer(['A', 'B', 'C', 'D', 'E'].map((x) => idea(x))), 'service', chunks)).length, 4)
})
