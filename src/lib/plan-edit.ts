import { wedding } from '../data/wedding.ts'
import { whole } from './plan-fields.ts'
import { hasActual, type PlanRow, type PlanSide, type WeddingPlan } from './wedding-plan.ts'

export function emptyPlan(): WeddingPlan {
  return {
    version: 1, rows: [],
    contract: {
      venue: wedding.venue, date: wedding.date + ' ' + wedding.time,
      adultPrice: null, childPrice: null, guarantee: null, includeChildren: null,
      rent: null, extras: null, discount: null, prepaid: null, extraCopies: null,
    },
  }
}

export function newGuest(side: PlanSide): PlanRow {
  return {
    side, row: 0, name: '', category: '', invitation: '', copies: null, probability: null,
    adults: 1, children: 0, actual: '', actualAdults: null, actualChildren: null, gift: null,
  }
}

export function percent(value: number | null) {
  return value === null ? '' : String(Number((value * 100).toFixed(10)))
}

export type GuestList = 'expected' | 'actual'

export function guestFromForm(current: PlanRow, fields: FormData, list?: GuestList): PlanRow {
  const text = (name: keyof PlanRow) => String(fields.get(name) ?? '').trim()
  const next = { ...current }
  if (list !== 'actual' || current.actualOnly || !current.name) {
    const name = text('name')
    if (!name) throw new Error('성함이나 그룹명을 입력해 주세요.')
    const side = text('side')
    if (side !== 'bride' && side !== 'groom') throw new Error('신랑 측 또는 신부 측을 선택해 주세요.')
    next.side = side
    next.name = name
    next.category = text('category')
  }
  if (list !== 'actual') {
    const rate = text('probability').replace(/%$/, '').trim()
    if (rate && (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rate) || Number(rate) > 100)) {
      throw new Error('참석 확률은 0부터 100까지 입력해 주세요.')
    }
    next.invitation = text('invitation')
    next.copies = next.invitation === '실물' ? whole(text('copies'), '실물 부수') :
      current.invitation === next.invitation ? current.copies : null
    next.probability = rate === percent(current.probability) ? current.probability : (rate ? Number(rate) / 100 : null)
    next.adults = whole(text('adults'), '대인')
    next.children = whole(text('children'), '소인')
  }
  if (list !== 'expected') {
    next.actual = text('actual')
    next.actualAdults = whole(text('actualAdults'), '식사 대인')
    next.actualChildren = whole(text('actualChildren'), '식사 소인')
    next.gift = whole(text('gift'), '축의금')
    if (fields.has('actualCount')) next.actualCount = whole(text('actualCount'), '참석 인원')
    if (next.actual === '불참' && (next.actualAdults || next.actualChildren || next.actualCount)) {
      throw new Error('불참이라면 참석·식사 인원을 비우거나 0으로 바꿔 주세요.')
    }
    if (next.actual === '참석' && next.actualCount === 0) throw new Error('참석 인원을 1명 이상 입력하거나 미정으로 비워 주세요.')
    if (list === 'actual' && !hasActual(next)) throw new Error('참석 여부나 축의금을 기록해 주세요.')
  }
  return next
}

export function withoutActual(row: PlanRow): PlanRow {
  return { ...row, actual: '', actualCount: null, actualAdults: null, actualChildren: null, gift: null }
}

export function withoutInvitation(row: PlanRow): PlanRow {
  return { ...row, actualOnly: true, invitation: '', copies: null, adults: null, children: null, probability: null }
}

// Each editor can only remove its own record. Keep shared identity when the other list still uses it.
export function removeFromList(row: PlanRow, list: GuestList) {
  if (list === 'expected') return hasActual(row) ? withoutInvitation(row) : null
  return row.actualOnly ? null : withoutActual(row)
}

// A new workbook has no durable identifiers. Never attach old attendance or money
// to another person by a guessed match. Preserve the independent day-of ledger.
export function replaceInvitations(plan: WeddingPlan, incoming: PlanRow[]) {
  const recorded = plan.rows.filter(hasActual).map(withoutInvitation)
  const expected = recorded.length ? incoming.map(withoutActual) : incoming
  if (recorded.length + expected.length > 6000) throw new Error('예상 명단과 기존 당일 기록을 합쳐 6,000행까지 저장할 수 있어요.')
  return { ...plan, rows: [...expected, ...recorded] }
}

// Only change the selected object in this revision. Names and source row numbers can repeat.
export function changeGuest(plan: WeddingPlan, selected: PlanRow | null, next: PlanRow | null): WeddingPlan {
  const rows = [...plan.rows]
  const index = selected ? rows.indexOf(selected) : rows.length
  if (index < 0 || (!selected && !next)) throw new Error('명단이 바뀌었어요. 최신 명단에서 다시 선택해 주세요.')
  if (next) {
    if (index >= 6000) throw new Error('명단은 양측을 합쳐 6,000행까지 저장할 수 있어요.')
    const row = selected?.side === next.side ? selected.row :
      rows.reduce((last, r) => r.side === next.side ? Math.max(last, r.row) : last, 6) + 1
    rows[index] = { ...next, row }
  } else rows.splice(index, 1)
  return { ...plan, rows }
}
