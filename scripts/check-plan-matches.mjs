import assert from 'node:assert/strict'
import { comparePlan, planTotals } from '../src/lib/wedding-plan.ts'
import { planCosts } from '../src/lib/plan-costs.ts'

const friend = { row: 7, name: '김하늘', side: 'groom', category: '친구', adults: 2, children: 1,
  probability: 0.8, invitation: '실물', copies: null, actual: '', actualAdults: null, actualChildren: null, gift: null }
const relative = { ...friend, side: 'bride', invitation: '모바일', category: '친척', probability: 0 }
const rows = [friend, relative]
const one = { name: '김 하늘', side: 'groom', guests: 1, attending: true, meal: true, review: 'pending' }
const two = { ...one, side: 'bride', guests: 0, attending: false, meal: false }
const other = { ...one, name: '이서현' }
const excluded = { ...one, review: 'excluded' }
const before = structuredClone(rows)
const plan = { rows, contract: { adultPrice: 1, childPrice: 1, guarantee: 1, includeChildren: false } }
const costs = planCosts(plan)

const diff = comparePlan(rows, [one, two, excluded, other])
assert.equal(diff.items[0].reason, '인원 차이')
assert.equal(diff.items[0].reply, one)
assert.equal(diff.items[1].reply, two)
assert.equal(diff.items[1].reason, '')
assert.deepEqual(diff.unmatched, [other])
assert.equal(comparePlan([friend], [excluded]).items[0].candidates.length, 0)
assert.equal(comparePlan([friend], [{ ...one, guests: 3, meal: false }]).items[0].reason, '식사 안 함')
assert.equal(comparePlan([friend], [{ ...two, side: 'groom' }]).items[0].reason, '불참 확인')
assert.equal(comparePlan([relative], [{ ...one, side: 'bride' }]).items[0].reason, '참석 확인')
for (const result of [
  comparePlan([friend, { ...friend, row: 10 }], [one]),
  comparePlan([friend], [one, { ...one, review: 'distinct' }]),
]) {
  for (const item of result.items) {
    assert(item.ambiguous)
    assert.equal(item.reply, undefined)
  }
}
const partial = comparePlan([{ ...friend, name: '' }], [one])
assert.equal(partial.items[0].reason, '기준 입력 필요')
assert.deepEqual(partial.unmatched, [one])
assert.deepEqual(rows, before)
assert.deepEqual(planTotals(rows), { groups: 2, people: 6, weighted: 2.4, copies: 1, incomplete: 0 })
assert.deepEqual(planCosts(plan), costs)
assert.equal(costs.actual.fees, null)
console.log('Verified guest suggestions, missing inputs, ambiguous groups and separate master totals')
