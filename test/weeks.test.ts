import test from 'node:test'
import assert from 'node:assert/strict'
import { openWeeks, weekCount, weekOf, weekRange, statusOf, isDate, fmtHours } from '../lib/weeks.ts'

const start = '2027-01-04'
const end = '2027-02-28'
const w = (d: string) => weekOf(d, start, end)

test('weekOf maps dates to weeks', () => {
  assert.equal(w('2027-01-04'), 1)
  assert.equal(w('2027-01-10'), 1)
  assert.equal(w('2027-01-11'), 2)
  assert.equal(w('2027-02-28'), 8)
  assert.equal(w('2027-01-03'), 'PRE')
  assert.equal(w('2027-03-01'), 'POST')
})

test('weekRange gives first and last day', () => {
  assert.deepEqual(weekRange(1, start, end), ['2027-01-04', '2027-01-10'])
  assert.deepEqual(weekRange(8, start, end), ['2027-02-22', '2027-02-28'])
})

test('length follows from the dates', () => {
  assert.equal(weekCount(start, end), 8)
  assert.equal(weekCount('2026-10-01', '2026-12-20'), 12)
  assert.equal(weekCount(start, start), 1)
})

test('a part week at the end stops on the end date', () => {
  assert.deepEqual(weekRange(12, '2026-10-01', '2026-12-20'), ['2026-12-17', '2026-12-20'])
  assert.equal(weekOf('2026-12-20', '2026-10-01', '2026-12-20'), 12)
  assert.equal(weekOf('2026-12-21', '2026-10-01', '2026-12-20'), 'POST')
})

test('status follows today, unless completed by hand', () => {
  const t = { start, end, completed: false }
  assert.equal(statusOf(t, '2027-01-03'), 'UPCOMING')
  assert.equal(statusOf(t, start), 'ACTIVE')
  assert.equal(statusOf(t, end), 'ACTIVE')
  assert.equal(statusOf(t, '2027-03-01'), 'COMPLETED')
  assert.equal(statusOf({ ...t, completed: true }, start), 'COMPLETED')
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

test('openWeeks skips weeks that are over or have sessions', () => {
  const t = { start, end }
  assert.deepEqual(openWeeks(t, '2026-12-31', new Set([2])), [1, 3, 4, 5, 6, 7, 8])
  assert.deepEqual(openWeeks(t, '2027-02-15', new Set([8])), [7])
  assert.deepEqual(openWeeks(t, '2027-03-01', new Set()), [])
})
