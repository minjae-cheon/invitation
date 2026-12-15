import { wedding } from '../data/wedding.ts'
import { whole } from './plan-fields.ts'
import type { PlanRow, PlanSide, WeddingPlan } from './wedding-plan.ts'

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

export function guestFromForm(current: PlanRow, fields: FormData): PlanRow {
  const text = (name: keyof PlanRow) => String(fields.get(name) ?? '').trim()
  const name = text('name')
  if (!name) throw new Error('성함이나 그룹명을 입력해 주세요.')
  const side = text('side')
  if (side !== 'bride' && side !== 'groom') throw new Error('신랑 측 또는 신부 측을 선택해 주세요.')
  const rate = text('probability').replace(/%$/, '').trim()
  if (rate && (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(rate) || Number(rate) > 100)) {
    throw new Error('참석 확률은 0부터 100까지 입력해 주세요.')
  }
  const invitation = text('invitation')
  const actual = text('actual')
  const actualAdults = whole(text('actualAdults'), '실제 대인')
  const actualChildren = whole(text('actualChildren'), '실제 소인')
  if (actual === '불참' && (actualAdults || actualChildren)) {
    throw new Error('불참이라면 실제 식사 인원을 비우거나 0으로 바꿔 주세요.')
  }
  return {
    ...current, side, name, category: text('category'), invitation,
    copies: invitation === '실물' ? whole(text('copies'), '실물 부수') :
      current.invitation === invitation ? current.copies : null,
    probability: rate === percent(current.probability) ? current.probability : (rate ? Number(rate) / 100 : null),
    adults: whole(text('adults'), '대인'), children: whole(text('children'), '소인'),
    actual, actualAdults, actualChildren, gift: whole(text('gift'), '축의금'),
  }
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
