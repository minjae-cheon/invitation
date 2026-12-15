import assert from 'node:assert/strict'
import { changeGuest, emptyPlan, newGuest, guestFromForm, percent } from '../src/lib/plan-edit.ts'
import { planTotals, comparePlan } from '../src/lib/wedding-plan.ts'
import { planCosts } from '../src/lib/plan-costs.ts'
import { groupAmount, whole } from '../src/lib/plan-fields.ts'

// Character-by-character typing in either contract form, including existing separators.
let amount = ''
for (const [i, expected] of ['1', '12', '123', '1,234', '12,345', '123,456', '1,234,567'].entries()) {
  const edit = groupAmount(amount + (i + 1))
  assert.deepEqual(edit, { value: expected, caret: expected.length })
  amount = edit.value
}
assert.equal(whole(amount, '대관료'), 1234567)
assert.equal(whole(groupAmount('').value, '기타 비용'), null)
assert.equal(whole(groupAmount('0').value, '기타 비용'), 0)
assert.deepEqual(groupAmount('1,2934,567', 4), { value: '12,934,567', caret: 4 })
assert.deepEqual(groupAmount('1,2,567', 3), { value: '12,567', caret: 2 })
assert.deepEqual(groupAmount(',000,000', 0), { value: '000,000', caret: 0 })
assert.deepEqual(groupAmount('5000,000', 1), { value: '5,000,000', caret: 1 })
assert.equal(groupAmount('125,678567', 7, '5,678').value, '125,678,567')
for (const pasted of ['1,02', '1,,000', '99,', ',', '-1234', '1.05', '1e6', '9007199254740993']) {
  const edit = groupAmount(pasted, pasted.length, pasted)
  assert.equal(edit.value, pasted)
  assert.throws(() => whole(edit.value, '식대'))
}

function edit(row, changes) {
  const fields = new FormData()
  for (const [key, value] of Object.entries({ ...row, probability: percent(row.probability), ...changes })) {
    fields.set(key, String(value ?? ''))
  }
  return guestFromForm(row, fields)
}

const empty = emptyPlan()
assert.equal(empty.contract.guarantee, null)
const guest = edit(newGuest('bride'), {
  name: '  모의 하객 ', category: '친구', invitation: '실물', copies: '', adults: 2, children: 1, probability: '80%',
})
assert.equal(guest.name, '모의 하객')
assert.equal(guest.gift, null)
assert.equal(guest.probability, 0.8)
assert.equal(edit(guest, { probability: '0' }).probability, 0)
assert.equal(edit(guest, { probability: '' }).probability, null)
assert.equal(edit(guest, { copies: '0' }).copies, 0)
assert.equal(edit({ ...guest, copies: 4 }, { invitation: '모바일' }).copies, null)
assert.equal(edit({ ...guest, probability: 1/3 }, {}).probability, 1/3)
for (const invalid of [
  { name: '  ' }, { probability: 101 }, { probability: -1 }, { adults: 0.5 }, { actualAdults: -1 },
  { actual: '불참', actualChildren: 1 }, { gift: '12,34' }, { side: 'unknown' }, { children: '1e9' },
]) assert.throws(() => edit(guest, invalid))
let plan = changeGuest(empty, null, guest)
assert.equal(empty.rows.length, 0)
assert.deepEqual(planTotals(plan.rows), { people: 3, groups: 1, weighted: 2.4, copies: 1, incomplete: 0 })
plan = changeGuest(plan, null, guest)
const reply = { name: '모의하객', side: 'bride', attending: true, guests: 3, meal: true, review: 'pending' }
assert(comparePlan(plan.rows, [reply]).items.every(r => r.ambiguous))
const [first, second] = plan.rows
const moved = edit(second, { side: 'groom', actual: '참석', actualAdults: 2, actualChildren: 0, gift: '10,000' })
plan = changeGuest(plan, second, moved)
assert.equal(plan.rows[0], first)
assert.equal(second.gift, null)
assert.deepEqual(plan.rows.map(r => [r.side, r.row]), [['bride', 7], ['groom', 7]])
assert.equal(comparePlan(plan.rows,[reply]).items[0].reply, reply)
assert.equal(planCosts(plan).groups.all.missing, 1)
plan = changeGuest(plan, first, edit(first, { actual: '불참', gift: 0 }))
const contract = { ...empty.contract, guarantee: 3, includeChildren: false, adultPrice: 20000, childPrice: 10000 }
plan = { ...plan, contract }
const costs = planCosts(plan)
assert.equal(costs.groups.all.missing, 0)
assert.equal(costs.groups.all.gifts, 10000)
assert.equal(costs.actual.fees.total, 60000)
assert.throws(() => changeGuest(plan, first, null))
plan = changeGuest(plan, plan.rows[1], null)
assert.equal(plan.rows[0].gift, 0)
plan = changeGuest(plan, plan.rows[0], null)
assert.deepEqual(plan.rows, [])
assert.deepEqual(plan.contract, contract)
assert.throws(() => changeGuest({ ...plan, rows: Array(6000).fill(first) }, null, second), /6,000/)
console.log('Verified editable guest table, validation, matching, deletion and settlement updates')
