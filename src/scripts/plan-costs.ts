import { resolveVenue } from './preparation'
import { planCosts } from '../lib/plan-costs'
import { whole } from '../lib/plan-fields'
import { bindAmounts } from './amount-inputs'
import type { WeddingPlan } from '../lib/wedding-plan'

const panel = document.querySelector<HTMLElement>('#cost-panel')!
const fmt = (n: number) => n.toLocaleString('ko-KR')
const money = (n: number | null) => n === null ? '미입력' : fmt(n) + '원'
const people = (n: number | null) => n === null ? '미입력' : fmt(n) + '명'
const set = (id: string, value: string) => { document.getElementById(id)!.textContent = value }

const allowance = panel.querySelector<HTMLFormElement>('#print-allowance')!
const copies = allowance.querySelector<HTMLInputElement>('#print-extra')!
const error = allowance.querySelector<HTMLElement>('#print-error')!
let printCount: number | null | undefined

function showAllowance(count: number | null | undefined) {
  printCount = count
  copies.value = count == null ? '' : fmt(count)
  error.textContent = ''
}

// This preference shares the saved snapshot with the contract, but never
// submits venue terms, including unsaved drafts in the preparation panel.
export function setupPrintAllowance(save: (count: number | null) => Promise<boolean>) {
  bindAmounts(allowance)
  copies.oninput = () => { error.textContent = '' }
  allowance.onsubmit = async event => {
    event.preventDefault()
    if (printCount === undefined || copies.disabled) return
    error.textContent = ''
    try {
      const next = whole(copies.value, '인쇄 여분')
      if (next === printCount) return showAllowance(next)
      copies.disabled = true
      if (await save(next)) showAllowance(next)
      else if (printCount !== undefined) error.textContent = '잠시 후 다시 시도해 주세요.'
    } catch (problem) {
      if (printCount !== undefined) error.textContent = problem instanceof Error ? problem.message : '여분을 저장하지 못했어요.'
    } finally {
      copies.disabled = false
    }
  }
}

function append(id: string, title: string, ...values: string[]) {
  const body = document.getElementById(id) as HTMLTableSectionElement
  const tr = body.insertRow()
  const heading = document.createElement('th')
  heading.scope = 'row'
  heading.textContent = title
  tr.append(heading)
  for (const value of values) tr.insertCell().textContent = value
}

export function renderCosts(plan: WeddingPlan | null) {
  panel.querySelector<HTMLElement>('#cost-empty')!.hidden = !!plan
  panel.querySelector<HTMLElement>('#cost-content')!.hidden = !plan
  for (const el of panel.querySelectorAll('tbody,.summary strong,.summary p,#cost-venue,#cost-rates dd,#cost-order')) {
    el.replaceChildren()
  }
  if (!plan) return showAllowance(undefined)
  const { forecast, actual, groups, cards, order } = planCosts(plan)
  const { venue, hall, date, time, guarantee, adultPrice, childPrice, includeChildren,
    rent, extras, discount, prepaid, extraCopies = null } = resolveVenue(plan.contract)
  if (printCount !== extraCopies) showAllowance(extraCopies)
  set('cost-venue', [venue, hall, date, time].filter(Boolean).join(' · '))
  set('cost-guarantee', people(guarantee))
  set('cost-children', includeChildren === null ? '미정' : includeChildren ? '1명으로 포함' : '미포함')
  set('cost-adult-price', money(adultPrice))
  set('cost-child-price', money(childPrice))
  set('cost-rent', money(rent))
  set('cost-extras', money(extras))
  set('cost-discount', money(discount))
  set('cost-prepaid', money(prepaid))
  const results = [forecast, actual]
  panel.querySelectorAll<HTMLElement>('.summary > div').forEach((block, i) => {
    const { fees, reason } = results[i]
    const amount = block.querySelector('strong')!
    amount.toggleAttribute('data-wait', !fees)
    amount.textContent = fees ? money(fees.total) : '집계 대기'
    block.querySelector('p')!.textContent = !fees ? reason :
      fees.overpaid ? '초과 납부 ' + money(fees.overpaid) : '남은 결제액 ' + money(fees.due)
  })
  function line(title: string, key: keyof NonNullable<typeof forecast.fees>, format = money) {
    append('cost-lines', title, ...results.map(({ fees }) => fees ? format(fees[key]) : '—'))
  }
  line('대인 식사', 'adults', people)
  line('소인 식사', 'children', people)
  line('보증 미달', 'shortfall', people)
  line('식대', 'meal')
  line('총비용', 'total')
  if (results.some(r => r.fees?.overpaid)) line('초과 납부', 'overpaid')
  line('남은 결제액', 'due')

  function gifts(title: string, group: typeof groups.all) {
    append('cost-gifts', title, people(group.forecast), people(group.meals),
      fmt(group.missing) + '건', group.entered ? money(group.gifts) : '—')
  }
  gifts('부부', groups.couple)
  gifts('신랑 측 부모님', groups.groom)
  gifts('신부 측 부모님', groups.bride)
  gifts('합계', groups.all)

  set('cost-order', '여분 ' + fmt(extraCopies ?? 0) + '부 포함 · 주문 예상 ' + fmt(order) + '부')
  function print(title: string, card: typeof cards.all) {
    append('cost-cards', title, ...[card.printed, card.mobile, card.undecided].map(n => fmt(n) + '건'), fmt(card.copies) + '부')
  }
  print('신랑 측', cards.groom)
  print('신부 측', cards.bride)
  print('합계', cards.all)
}
