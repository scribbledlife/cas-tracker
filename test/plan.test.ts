import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePlan } from '../lib/plan.ts'

const week = (n: number, more = {}) => ({ week: n, objective: ' Build it ', suggestedEvidence: 'Photo', targetOutcome: 2, ...more })
const answer = (weeks: unknown) => JSON.stringify({ isCas: true, reason: '', weeks })

test('parsePlan keeps a complete plan and drops bad outcomes', () => {
  assert.deepEqual(parsePlan(answer([week(4, { targetOutcome: 9 }), week(3)]), [3, 4]), {
    plans: [{ week: 3, objective: 'Build it', evidence: 'Photo', outcome: 2 }, { week: 4, objective: 'Build it', evidence: 'Photo', outcome: null }],
  })
})

test('parsePlan refuses anything that does not match the weeks', () => {
  for (const bad of ['', '{"isCas":true', 'null', '{}', answer('x'), answer([week(3)]), answer([week(3), week(3)]), answer([week(3), week(5)]), answer([week(3), null]), answer([week(3), week(4, { objective: ' ' })])]) {
    assert.equal(parsePlan(bad, [3, 4]), null, bad)
  }
})

test('parsePlan reports a rejected goal', () => {
  assert.deepEqual(parsePlan('{"isCas":false,"reason":"Homework","weeks":[]}', [1]), { rejected: 'Homework' })
})
