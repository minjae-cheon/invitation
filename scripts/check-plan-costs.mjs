import assert from 'node:assert/strict'
import { planCosts } from '../src/lib/plan-costs.ts'

const contract = {
  venue: '', date: '', guarantee: 6, includeChildren: false,
  adultPrice: 50_000, childPrice: 20_000, rent: 200_000, extras: 10_000,
  discount: 30_000, prepaid: 100_000, extraCopies: 4,
}
const family = {
  side: 'groom', row: 7, name: '예시 가족', category: '가족',
  adults: 3, children: 1, probability: .5, actual: '참석', actualAdults: 2, actualChildren: 1,
  invitation: '실물', copies: null, gift: 50_000,
}
const friend = { ...family, side: 'bride', name: '예시 친구', category: '친구',
  adults: 1, children: null, probability: .8, invitation: '모바일', copies: 8,
  actual: '불참', actualAdults: null, actualChildren: null, gift: 0 }
const relation = { ...friend, row: 8, category: '부모님 지인', invitation: '실물', copies: 0, probability: 0, gift: null }
const rows = [family, friend, relation]
const price = (values = {}, records = rows) => planCosts({ version: 1, contract: { ...contract, ...values }, rows: records })
const result = price()
assert.deepEqual(result.forecast.fees, {
  adults: 3, children: 1, shortfall: 3, meal: 320_000, fixed: 210_000,
  discount: 30_000, total: 500_000, prepaid: 100_000, due: 400_000, overpaid: 0,
})
assert.equal(result.actual.fees.adults, 2)
assert.equal(result.actual.fees.shortfall, 4)
const included = price({ includeChildren: true, prepaid: 475_000 })
assert.equal(included.forecast.fees.total, 450_000)
assert.equal(included.actual.fees.due, 0)
assert.equal(included.actual.fees.overpaid, 25_000)
assert.equal(price({ guarantee: 0 }).actual.fees.meal, 120_000)
assert.equal(result.groups.groom.gifts, 50_000)
assert.equal(result.groups.couple.entered, 1)
assert.equal(result.groups.bride.missing, 1)
assert.deepEqual(result.groups.all, { forecast: 2.8, meals: 3, gifts: 50_000, entered: 2, missing: 1 })
assert.deepEqual(result.cards.all, { printed: 2, mobile: 1, undecided: 0, copies: 1 })
assert.equal(result.order, 5)

const incomplete = row => price({}, [{ ...family, ...row }])
assert.equal(incomplete({ actual: '미확인' }).actual.fees, null)
assert.equal(incomplete({ actual: '불참' }).actual.fees, null)
assert.equal(incomplete({ actualAdults: null, actualChildren: null }).actual.fees, null)
assert.equal(incomplete({ probability: null }).forecast.fees, null)
assert.equal(incomplete({ probability: null }).actual.fees.adults, 2)
assert.equal(price({ includeChildren: null }).forecast.fees, null)
assert.equal(price({ childPrice: null }).actual.fees, null)
assert.equal(price({ childPrice: null }, [friend]).actual.fees.shortfall, 6)
assert.equal(price({}, []).forecast.fees, null)
const emptyParty = { ...relation, adults: 0, actual: '' }
assert.equal(price({}, [friend, emptyParty]).actual.fees.shortfall, 6)
assert.equal(price({}, [emptyParty]).actual.fees, null)

// All rows, including those beyond the original contract sheet's limited ranges.
const many = Array.from({ length: 100 }, (_, i) => ({ ...friend, row: i + 7, probability: .8 }))
assert.equal(price({}, many).forecast.fees.adults, 80)
assert.equal(price({}, many.concat(friend)).forecast.fees.adults, 81)
console.log('Verified contract totals, missing entries, family gifts and print counts')
