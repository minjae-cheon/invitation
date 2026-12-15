import assert from 'node:assert/strict'
import { editTrip, tripDate, tripDays } from '../src/lib/honeymoon.ts'

const form = (values = {}) => {
  const data = new FormData()
  for (const [k, v] of Object.entries({ title: '산책', type: '휴식', ...values })) data.set(k, v)
  return data
}
const outbound = '2028-02-28'
const trip = { departure: outbound, return: '2028-03-01' }
const [idea] = editTrip([], null, form({ title: '  바닷가  ', memo: '아침에' }))
assert.equal(idea.title, '바닷가')
assert.equal(tripDays([idea], {}).days[0].date, '')
assert.match(tripDate('2028-02-29'), /2월 29일/)
assert.equal(tripDate('2027-02-29'), '')
const [first] = editTrip([idea], idea, form({ date: outbound, time: '23:25' }))
assert.equal(first.id, idea.id)
assert.equal(idea.date, '')
const [, morning] = editTrip([first], null, form({ date: outbound, time: '01:10' }))
const [, free] = editTrip([first], null, form({ date: outbound }))
const data = [idea, free, first, morning]
const grouped = tripDays(data, trip)
assert.deepEqual(grouped.days.map(day => day.date), [outbound, '2028-02-29', '2028-03-01', ''])
assert.deepEqual(grouped.days[0].entries.map(entry => entry.time), ['01:10', '23:25', ''])
assert.deepEqual(grouped.days.map(day => day.number), [1, 2, 3, null])
assert.equal(grouped.days[1].entries.length, 0)
assert.equal(data[0].date, '')
const moved = tripDays(data, { ...trip, departure: '2028-02-29' })
assert.equal(moved.days[0].outside, true)
assert.equal(moved.days[0].entries.length, 3)
assert.equal(moved.days[1].number, 1)
assert.equal(tripDays([], { departure: '2028-01-20', return: '2028-01-01' }).invalid, true)
assert.equal(tripDays([], { ...trip, return: '9999-12-31' }).days.length, 2)
assert.deepEqual(editTrip([first, morning], first, null), [morning])
assert.throws(() => editTrip([first], idea, null), /변경/)
assert.throws(() => editTrip([], idea, form()), /변경/)
for (const input of [{ time: '24:00' }, { date: '2027-02-29' }, { title: ' ' }, { type: '' }, { memo: 'a'.repeat(1001) }]) {
  assert.throws(() => editTrip([], null, form(input)))
}
console.log('Verified local honeymoon dates, itinerary changes, sorting and saved ideas')
