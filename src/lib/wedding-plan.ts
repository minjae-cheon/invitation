// Only the source columns used by the dashboard. Never store an uploaded workbook.
import type { TripEntry } from './honeymoon'

export type PlanSide = 'groom' | 'bride'
export type PlanRow = {
  side: PlanSide
  row: number  // source sheet row number, not a stable person identifier
  name: string
  category: string
  invitation: string
  copies: number | null
  probability: number | null
  adults: number | null
  children: number | null
  actualOnly?: boolean  // day-of registration without an invitation
  actualCount?: number | null  // confirmed arrivals, independent of meal counts
  actual: string
  actualAdults: number | null
  actualChildren: number | null
  gift: number | null
}
export type PlanContract = {
  venue: string
  date: string
  time?: string
  hall?: string
  contact?: string
  arrangements?: string
  originalDate?: string
  adultPrice: number | null
  childPrice: number | null
  guarantee: number | null
  includeChildren: boolean | null
  rent: number | null
  extras: number | null
  discount: number | null
  prepaid: number | null
  extraCopies?: number | null
}
export type WeddingPlan = {
  version: 1
  rows: PlanRow[]
  contract: PlanContract
  snapFavorites?: string[]
  itinerary?: TripEntry[]
}

type Meals = { adults: number; children: number }

// Sheet columns O/P round each group's contribution before summing.
export function estimate(row: PlanRow): Meals | null {
  const { probability, adults, children } = row
  if (row.actualOnly || !row.name || !row.category || probability == null || (adults == null && children == null)) return null
  const weight = (n: number | null) => Math.round((n ?? 0) * probability * 10) / 10
  return { adults: weight(adults), children: weight(children) }
}

export function hasActual(row: PlanRow) {
  return !!row.actual || row.actualCount != null || row.actualAdults != null || row.actualChildren != null || row.gift != null
}

export function actualMeals(row: PlanRow): Meals | null {
  const { actual, actualAdults, actualChildren } = row
  if (!row.name) return null
  const adults = actualAdults ?? 0, children = actualChildren ?? 0
  if (actual === '불참' && adults + children === 0) return { adults, children }
  if (actual !== '참석' || (actualAdults == null && actualChildren == null)) return null
  return { adults, children }
}

type ResponseRef = {
  side: PlanSide
  name: string
  attending: boolean
  guests: number
  meal: boolean
  review: string
}

export function normalizeName(name: string) {
  return name.normalize('NFC').replace(/\s+/g, '').toLowerCase()
}

export const partySize = (row: PlanRow) => (row.adults ?? 0) + (row.children ?? 0)

export function planTotals(rows: PlanRow[]) {
  let people = 0, weighted = 0, incomplete = 0, copies = 0, groups = 0
  for (const row of rows) {
    if (row.actualOnly) continue
    if (row.name) {
      people += partySize(row)
      groups++
      if (row.invitation === '실물') copies += row.copies ?? 1
    }
    const meals = estimate(row)
    if (!meals) incomplete++
    else weighted += meals.adults + meals.children
  }
  return { people, weighted: Math.round(weighted * 10) / 10, incomplete, copies, groups }
}

// Suggestions are rebuilt on every refresh. Never persist a guessed identity,
// apportion a party across rows, or use a guest's answers to update the sheet.
export function comparePlan<T extends ResponseRef>(plan: PlanRow[], responses: T[]) {
  const key = (r: PlanRow | ResponseRef) => r.side + '/' + normalizeName(r.name)
  const counts = new Map<string, number>()
  const replies = new Map<string, T[]>()
  const expected = plan.filter(row => !row.actualOnly)
  for (const row of expected) {
    if (row.name) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1)
  }
  for (const r of responses) {
    if (r.review === 'excluded') continue
    const group = replies.get(key(r))
    if (group) group.push(r)
    else replies.set(key(r), [r])
  }
  const items = expected.map(row => {
    const candidates = row.name ? replies.get(key(row)) ?? [] : []
    const ambiguous = candidates.length > 1 || (candidates.length === 1 && counts.get(key(row)) !== 1)
    const reply = ambiguous ? undefined : candidates[0]
    let reason = ''
    if (!estimate(row)) reason = '기준 입력 필요'
    else if (ambiguous) reason = '동명이인 확인'
    else if (reply) {
      if (reply.attending && row.probability === 0) reason = '참석 확인'
      else if (!reply.attending && row.probability !== 0) reason = '불참 확인'
      else if (reply.attending && reply.guests !== partySize(row)) reason = '인원 차이'
      else if (reply.attending && !reply.meal) reason = '식사 안 함'
    }
    return { row, candidates, ambiguous, reply, reason }
  })
  const unmatched = responses.filter(r => r.review !== 'excluded' && !counts.has(key(r)))
  return { items, unmatched }
}
