import { actualMeals, estimate, partySize, type PlanContract, type PlanRow, type WeddingPlan } from './wedding-plan.ts'

function mealCounts(rows: PlanRow[], actual: boolean) {
  let adults = 0, children = 0, pending = 0, recorded = 0
  for (const row of rows) {
    if (!actual && row.actualOnly) continue
    // Sheet column R ignores a named, zero-person group without any actual entries.
    if (actual && row.name && !partySize(row) && !row.actual &&
      row.actualAdults === null && row.actualChildren === null && row.gift === null) continue
    const meals = actual ? actualMeals(row) : estimate(row)
    if (!meals) {
      pending++
      continue
    }
    recorded++
    // Sum in tenths before rounding up each category, avoiding floating-point extra seats.
    adults += Math.round(meals.adults * 10)
    children += Math.round(meals.children * 10)
  }
  return { adults: Math.ceil(adults / 10), children: Math.ceil(children / 10), pending, recorded }
}

function invoice(contract: PlanContract, counts: ReturnType<typeof mealCounts>, label: string) {
  const { adults, children, pending, recorded } = counts
  const { adultPrice, childPrice, guarantee, includeChildren } = contract
  if (pending) return { reason: label + ' 확인 ' + pending + '건', fees: null }
  if (!recorded) return { reason: label + ' 입력 필요', fees: null }
  if (adultPrice === null || guarantee === null) return { reason: '대인 식대와 보증 인원을 확인해 주세요.', fees: null }
  if (includeChildren === null) return { reason: '소인 포함 여부를 선택해 주세요.', fees: null }
  if (children && childPrice === null) return { reason: '소인 식대를 입력해 주세요.', fees: null }
  const shortfall = Math.max(guarantee - adults - (includeChildren ? children : 0), 0)
  const meal = (adults + shortfall) * adultPrice + children * (childPrice ?? 0)
  const fixed = (contract.rent ?? 0) + (contract.extras ?? 0)
  const discount = contract.discount ?? 0
  const total = meal + fixed - discount
  const prepaid = contract.prepaid ?? 0
  const due = Math.max(total - prepaid, 0), overpaid = Math.max(prepaid - total, 0)
  return { reason: '', fees: { adults, children, shortfall, meal, fixed, discount, total, prepaid, due, overpaid } }
}

const parents = new Set(['가족', '친척', '부모님 지인'])

export function planCosts({ rows, contract }: WeddingPlan) {
  const forecast = invoice(contract, mealCounts(rows, false), '예상 명단')
  const actual = invoice(contract, mealCounts(rows, true), '실제 참석·식사')
  const gifts = () => ({ forecast: 0, meals: 0, gifts: 0, entered: 0, missing: 0 })
  const print = () => ({ printed: 0, mobile: 0, undecided: 0, copies: 0 })
  const groups = { couple: gifts(), groom: gifts(), bride: gifts(), all: gifts() }
  const cards = { groom: print(), bride: print(), all: print() }
  for (const row of rows) {
    if (!row.name) continue
    const expected = estimate(row), eaten = actualMeals(row)
    for (const group of [groups[parents.has(row.category) ? row.side : 'couple'], groups.all]) {
      if (expected) group.forecast += expected.adults + expected.children
      if (eaten) group.meals += eaten.adults + eaten.children
      if (row.gift === null) group.missing++
      else {
        group.entered++
        group.gifts += row.gift
      }
    }
    if (row.actualOnly) continue
    for (const card of [cards[row.side], cards.all]) {
      if (row.invitation === '실물') {
        card.printed++
        card.copies += row.copies ?? 1
      } else if (row.invitation === '모바일') card.mobile++
      else card.undecided++
    }
  }
  for (const group of Object.values(groups)) group.forecast = Math.round(group.forecast * 10) / 10
  return { forecast, actual, cards, groups, order: cards.all.copies + (contract.extraCopies ?? 0) }
}
