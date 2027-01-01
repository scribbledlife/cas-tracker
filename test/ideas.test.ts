import test from 'node:test'
import assert from 'node:assert/strict'
import { parseIdeas } from '../lib/ideas.ts'

const results = [{ url: 'https://a.test/food', title: 'Food Bank' }, { url: 'https://b.test/lib', title: 'Library' }]
const idea = (title: string, more = {}) => ({ title, strand: 'service', organization: 'Org', summary: 'Sort food', unpaid: true, genuineNeed: 'Hunger', outcomes: [5, 9, 2, 5], sourceUrls: ['https://a.test/food'], ...more })
const answer = (ideas: unknown) => JSON.stringify({ isCas: true, reason: '', ideas })
const ideas = (r: ReturnType<typeof parseIdeas>) => (r && 'ideas' in r ? r.ideas : [])

test('keeps sources only when they match a real search result', () => {
  const got = ideas(parseIdeas(answer([
    idea('One', { sourceUrls: ['https://a.test/food', 'https://made-up.test/x'] }),
    idea('Two', { sourceUrls: ['https://invented.test'] }),
    idea('Three', { sourceUrls: ['https://b.test/lib'], strand: 'activity' }),
  ]), 'project', results))
  assert.deepEqual(got.map((x) => x.title), ['One', 'Three'])
  assert.deepEqual(got[0].sources, [{ uri: 'https://a.test/food', title: 'Food Bank' }])
  assert.equal(got[1].strand, 'activity')
  assert.deepEqual(got[0].outcomes, [2, 5])
})

test('refuses answers with no usable idea', () => {
  assert.equal(parseIdeas(answer([idea('One', { sourceUrls: ['https://nope.test'] })]), 'service', results), null)
  assert.equal(parseIdeas(answer([null, 'text', 7]), 'service', results), null)
  assert.equal(parseIdeas('{"isCas":true', 'service', results), null)
  assert.equal(parseIdeas('{"isCas":true,"reason":"","ideas":"x"}', 'service', results), null)
})

test('fills missing text with safe fallbacks and collects unique sources', () => {
  const r = parseIdeas(answer([idea('', { organization: '', summary: '', genuineNeed: undefined, sourceUrls: ['https://a.test/food'] }), idea('Two', { sourceUrls: ['https://a.test/food'] })]), 'service', results)
  assert.ok(r && 'ideas' in r)
  assert.deepEqual(r.ideas[0], { title: 'Food Bank', strand: 'service', organization: 'Food Bank', summary: 'Open the source for details.', unpaid: true, need: '', outcomes: [2, 5], sources: [{ uri: 'https://a.test/food', title: 'Food Bank' }] })
  assert.deepEqual(r.sources, [{ uri: 'https://a.test/food', title: 'Food Bank' }])
})

test('reports a rejected search and caps at four ideas', () => {
  assert.deepEqual(parseIdeas('{"isCas":false,"reason":"No","ideas":[]}', 'service', results), { rejected: 'No' })
  assert.equal(ideas(parseIdeas(answer(['A', 'B', 'C', 'D', 'E'].map((x) => idea(x))), 'service', results)).length, 4)
})
