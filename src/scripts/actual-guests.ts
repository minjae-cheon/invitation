import { actualMeals, hasActual, normalizeName, type PlanRow } from '../lib/wedding-plan'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById('actual-' + id) as T
const search = el<HTMLInputElement>('query')
const side = el<HTMLSelectElement>('side')
const filter = el<HTMLSelectElement>('filter')
const template = el<HTMLTemplateElement>('item')
const fmt = (n: number) => n.toLocaleString('ko-KR')
const limit = 40
let page = 0

export function renderActual(rows: PlanRow[] | null, edit: (row: PlanRow | null) => void, reset: boolean) {
  const list = el('list')
  el('content').hidden = el('add').hidden = !rows
  el('error').hidden = !!rows
  if (reset || !rows) {
    search.value = side.value = filter.value = ''
    page = 0
  }
  if (!rows) {
    list.replaceChildren()
    for (const id of ['total','people','meals','meal-detail','gifts','gift-total','hint','count','page']) el(id).textContent = ''
    for (const id of ['add','pending','reset','prev','next']) el(id).onclick = null
    search.oninput = side.onchange = filter.onchange = null
    return
  }

  const recorded = rows.filter(hasActual)
  const pending = rows.filter(r => !r.actualOnly && !hasActual(r))
  let attending = 0, people = 0, unknown = 0, adults = 0, children = 0, gifts = 0, amount = 0
  for (const row of recorded) {
    if (row.actual === '참석') {
      attending++
      if (row.actualCount == null) unknown++
      else people += row.actualCount
    }
    const meals = actualMeals(row)
    adults += meals?.adults ?? 0
    children += meals?.children ?? 0
    if (row.gift != null) {
      gifts++
      amount += row.gift
    }
  }
  el('total').textContent = fmt(attending) + '그룹'
  el('people').textContent = unknown ? '인원 미입력 ' + unknown + '건' : fmt(people) + '명'
  el('meals').textContent = fmt(adults + children) + '명'
  el('meal-detail').textContent = '대인 ' + fmt(adults) + ' · 소인 ' + fmt(children)
  el('gifts').textContent = fmt(gifts) + '건'
  el('gift-total').textContent = fmt(amount) + '원'

  function render(row: PlanRow) {
    const li = template.content.firstElementChild!.cloneNode(true) as HTMLElement
    const put = (selector: string, value: string) => { li.querySelector(selector)!.textContent = value }
    put('bdi', row.name || '이름 미입력')
    put('.person small', [row.side === 'bride' ? '신부' : '신랑', row.category || '미분류',
      row.actualOnly ? '예상 명단 외' : '명단 ' + row.row].join(' · '))
    const meals = actualMeals(row)
    put('.presence span', row.actual === '참석' && row.actualCount != null ? '참석 ' + fmt(row.actualCount) + '명' : row.actual || '확인 전')
    put('.presence small', meals ? '식사 ' + fmt(meals.adults + meals.children) + '명' : hasActual(row) ? '식사 미기록' : '')
    put('.gift', row.gift != null ? fmt(row.gift) + '원' : hasActual(row) ? '축의금 미기록' : '기록하기')
    li.querySelector('button')!.onclick = () => edit(row)
    return li
  }

  function show() {
    const term = normalizeName(search.value)
    const choosing = filter.value === 'pending'
    const source = choosing ? pending : recorded
    const selected = source.filter(row => {
      if (side.value && side.value !== row.side) return false
      if (term && !normalizeName(row.name + '/' + row.category).includes(term)) return false
      switch (filter.value) {
        case 'attended': return row.actual === '참석'
        case 'declined': return row.actual === '불참'
        case 'walkin': return row.actualOnly
        case 'incomplete': return !actualMeals(row)
        case 'missing': return row.gift == null
        default: return true
      }
    })
    el('pending').querySelector('span')!.textContent = choosing ? '당일 기록 보기' : '예상 명단에서 찾기 · ' + fmt(pending.length)
    el('pending').setAttribute('aria-pressed', String(choosing))
    el('hint').textContent = choosing ? '아직 기록이 없는 일행이에요. 이름을 눌러 참석 여부와 식사, 축의금을 기록하세요.'
      : '예상 명단에 없는 분은 ‘하객 추가’를 눌러 등록하세요.'
    el('heading').textContent = choosing ? '미기록' : '당일 기록'
    el('count').textContent = fmt(selected.length) + '건'
    el('empty').hidden = selected.length > 0
    el('empty').querySelector('p')!.textContent = source.length ? '조건에 맞는 하객이 없어요.' :
      choosing ? '기록할 예상 하객이 없어요.' : '아직 당일 기록이 없어요.'
    el('reset').hidden = !choosing && !term && !side.value && !filter.value
    const pages = Math.max(1, Math.ceil(selected.length / limit))
    page = Math.min(page, pages - 1)
    list.replaceChildren(...selected.slice(page * limit, (page + 1) * limit).map(render))
    el('pages').hidden = pages === 1
    el('page').textContent = (page + 1) + ' / ' + pages
    el<HTMLButtonElement>('prev').disabled = page === 0
    el<HTMLButtonElement>('next').disabled = page + 1 === pages
  }
  function first() { page = 0; show() }
  function changePage(step: number) {
    page += step
    show()
    el('filters').scrollIntoView({ block: 'start' })
  }
  el('add').onclick = () => edit(null)
  el('pending').onclick = () => {
    filter.value = filter.value === 'pending' ? '' : 'pending'
    first()
  }
  el('reset').onclick = () => { search.value = side.value = filter.value = ''; first() }
  el('prev').onclick = () => changePage(-1)
  el('next').onclick = () => changePage(1)
  search.oninput = side.onchange = filter.onchange = first
  show()
}
