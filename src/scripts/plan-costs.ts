import { resolveVenue } from './preparation'
import { planCosts } from '../lib/plan-costs'
import type { WeddingPlan } from '../lib/wedding-plan'

const panel = document.querySelector<HTMLElement>('#cost-panel')!
const fmt = (n: number) => n.toLocaleString('ko-KR')
const money = (n: number | null) => n === null ? '미입력' : fmt(n) + '원'
const people = (n: number | null) => n === null ? '미입력' : fmt(n) + '명'
const set = (id: string, value: string) => { document.getElementById(id)!.textContent = value }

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
  for (const el of panel.querySelectorAll('tbody,.summary strong,.summary p,#cost-venue,#cost-rates,#cost-order')) {
    el.replaceChildren()
  }
  if (!plan) return
  const { forecast, actual, groups, cards, order } = planCosts(plan)
  const { venue, hall, date, time, guarantee, adultPrice, childPrice, includeChildren, extraCopies } = resolveVenue(plan.contract)
  const rule = includeChildren === null ? '소인 포함 여부 미정' : includeChildren ? '소인 포함' : '소인 제외'
  set('cost-venue', [venue, hall, date, time].filter(Boolean).join(' · '))
  const rates = document.getElementById('cost-rates')!
  for (const text of ['보증 ' + people(guarantee) + ' (' + rule + ')', '대인 ' + money(adultPrice), '소인 ' + money(childPrice)]) {
    const item = document.createElement('span')
    item.textContent = text
    rates.append(item)
  }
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
  line('대관료·기타', 'fixed')
  line('할인액', 'discount')
  line('기납부액', 'prepaid')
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
