import test from 'node:test'
import assert from 'node:assert/strict'
import { weekOf, weekRange, isDate, fmtHours } from '../lib/weeks.ts'

const start = '2027-01-04'
const w = (d: string) => weekOf(d, start, 8)

test('weekOf maps dates to weeks', () => {
  assert.equal(w('2027-01-04'), 1)
  assert.equal(w('2027-01-10'), 1)
  assert.equal(w('2027-01-11'), 2)
  assert.equal(w('2027-02-28'), 8)
  assert.equal(w('2027-01-03'), 'PRE')
  assert.equal(w('2027-03-01'), 'POST')
})

test('weekRange gives first and last day', () => {
  assert.deepEqual(weekRange(1, start), ['2027-01-04', '2027-01-10'])
  assert.deepEqual(weekRange(8, start), ['2027-02-22', '2027-02-28'])
})

test('isDate rejects bad dates', () => {
  assert.equal(isDate('2027-02-28'), true)
  assert.equal(isDate('2027-02-30'), false)
  assert.equal(isDate('nope'), false)
  assert.equal(isDate(''), false)
})

test('fmtHours', () => {
  assert.equal(fmtHours(90), '1.5')
  assert.equal(fmtHours(100), '1.7')
  assert.equal(fmtHours(0), '0.0')
})
