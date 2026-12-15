import { demo, type AdminRow, type PlanSnapshot } from '../lib/rsvp-admin'
import { actualMeals, comparePlan, normalizeName, partySize, planTotals, type PlanRow } from '../lib/wedding-plan'
import { emptyPlan } from '../lib/plan-edit'
import { renderCosts } from './plan-costs'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const search = el<HTMLInputElement>('plan-query')
const side = el<HTMLSelectElement>('plan-side')
const filter = el<HTMLSelectElement>('plan-filter')
const sheet = el('plan-sheet')
const labels = { groom: '신랑', bride: '신부' }
const fmt = (n: number) => n.toLocaleString('ko-KR')
const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const summary = (r: AdminRow) => r.attending ? r.guests + '명 · ' + (r.meal ? '식사' : '식사 안 함') : '불참'
const limit = 40
let page = 0

export function renderBoard(snapshot: PlanSnapshot | null, responses: AdminRow[], review: (r: AdminRow) => void,
  edit: (row: PlanRow | null) => void, reset = false, added = false) {
  const plan = snapshot?.plan ?? emptyPlan()
  const board = el<HTMLTableSectionElement>('plan-list')
  if (reset || added) {
    search.value = side.value = filter.value = ''
    el<HTMLDetailsElement>('unmatched').open = false
    page = added ? Math.floor((plan.rows.length - 1) / limit) : 0
    if (reset) sheet.dataset.mode = 'invites'
  }
  renderCosts(snapshot ? plan : null)
  el('plan-content').hidden = !snapshot
  el('plan-empty').hidden = !!snapshot
  el('plan-remove').hidden = !snapshot?.plan || demo
  el('plan-add').hidden = el('cost-edit').hidden = !snapshot
  el('plan-time').textContent = snapshot?.updated_at && snapshot.plan
    ? (demo ? '이 화면에서만 적용' : '저장') + ' · ' + time.format(new Date(snapshot.updated_at))
    : demo && snapshot ? '예시 데이터' : ''
  el('demo-text').textContent = demo && snapshot?.revision
    ? '수정한 명단은 이 화면에만 남아요. 새로고침하면 초기화돼요.'
    : '가상 명단과 예시 응답을 보고 있어요.'
  board.replaceChildren()
  el('unmatched-list').replaceChildren()
  search.oninput = side.onchange = filter.onchange = null
  for (const id of ['plan-add','see-checks','plan-first','plan-prev','plan-next','plan-invites','plan-results']) el(id).onclick = null
  if (!snapshot) {
    for (const id of ['plan-total','plan-groups','plan-expected','plan-paper','plan-checks','plan-orphans','plan-count','plan-warning','plan-page']) el(id).textContent = ''
    return
  }
  el('plan-add').onclick = () => edit(null)
  const totals = planTotals(plan.rows)
  const { items, unmatched } = comparePlan(plan.rows, responses)
  const reviews = items.filter(item => item.reason).length
  el('plan-total').textContent = fmt(totals.people)
  el('plan-groups').textContent = fmt(totals.groups) + '그룹'
  el('plan-expected').textContent = fmt(totals.weighted)
  el('plan-paper').textContent = fmt(totals.copies)
  el('plan-checks').textContent = fmt(reviews)
  el('plan-warning').hidden = !totals.incomplete
  el('plan-warning').textContent = '입력이 덜 된 ' + totals.incomplete + '건은 예상 참석 인원에서 빠져요.'
  el('unmatched').hidden = !unmatched.length || !items.length
  el('plan-orphans').textContent = fmt(unmatched.length)

  function responseLink(r: AdminRow) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'ref-button'
    button.setAttribute('aria-haspopup', 'dialog')
    button.textContent = labels[r.side] + ' 측 · ' + r.name + ' · ' + summary(r) + ' · ' + time.format(new Date(r.updated_at)) + ' ›'
    button.onclick = () => review(r)
    return button
  }
  el('unmatched-list').replaceChildren(...unmatched.map(responseLink))
  const template = el<HTMLTemplateElement>('plan-item')
  function render(item: typeof items[number]) {
    const { row, candidates, reason, reply, ambiguous } = item
    const node = template.content.firstElementChild!.cloneNode(true) as HTMLTableRowElement
    const find = (selector: string) => node.querySelector<HTMLElement>(selector)!
    const name = row.name || '이름 미입력'
    find('bdi').textContent = name
    find('small').textContent = labels[row.side] + ' · ' + (row.category || '미분류')
    find('.who').onclick = find('[data-edit]').onclick = () => edit(row)
    find('[data-edit]').setAttribute('aria-label', name + ' 편집')
    find('.size').textContent = row.adults == null && row.children == null ? '미정' : fmt(partySize(row)) + '명'
    node.querySelectorAll('.prob').forEach(n => { n.textContent = row.probability == null ? '미정' : fmt(row.probability * 100) + '%' })
    find('.paper').textContent = row.invitation === '실물' ? '실물 ' + fmt(row.copies ?? 1) + '부' : row.invitation || '미정'
    find('.reply').textContent = reply ? summary(reply) : ambiguous ? candidates.length + '건' : '응답 없음'
    find('.verdict').textContent = reason
    const button = node.querySelector<HTMLButtonElement>('.reference')!
    button.disabled = candidates.length === 0
    button.onclick = () => {
      const open = button.getAttribute('aria-expanded') === 'true'
      button.setAttribute('aria-expanded', String(!open))
      if (open) return node.nextElementSibling?.remove()
      const detail = document.createElement('tr')
      detail.className = 'reply-detail invite'
      const cell = detail.insertCell()
      cell.colSpan = window.matchMedia('(max-width: 740px)').matches ? 4 : 6
      if (ambiguous) cell.append('같은 이름의 하객이 있어요. 각 응답을 확인해 주세요.')
      cell.append(...candidates.map(responseLink))
      node.after(detail)
    }
    const meals = actualMeals(row)
    find('.actual').textContent = row.actual || '확인 전'
    find('.eaten').textContent = meals ? '식사 ' + (meals.adults + meals.children) + '명' : '미기록'
    find('.adult').textContent = row.actualAdults !== null || meals ? fmt(row.actualAdults ?? 0) + '명' : '—'
    find('.child').textContent = row.actualChildren !== null || meals ? fmt(row.actualChildren ?? 0) + '명' : '—'
    find('.gift').textContent = row.gift === null ? '미기록' : fmt(row.gift) + '원'
    return node
  }
  function show() {
    const text = normalizeName(search.value)
    const filtered = items.filter(({ row, candidates, ambiguous, reason }) => {
      if (side.value && side.value !== row.side) return false
      if (text && !normalizeName(row.name + '/' + row.category).includes(text)) return false
      switch (filter.value) {
        case 'check': return !!reason
        case 'ambiguous': return ambiguous
        case 'response': return !!candidates.length
        case 'none': return !candidates.length
        case 'paper': return row.invitation === '실물'
        case 'missing': return row.gift === null
        default: return true
      }
    })
    const pages = Math.max(1, Math.ceil(filtered.length / limit))
    page = Math.min(page, pages - 1)
    el('plan-count').textContent = fmt(filtered.length) + '건'
    el('plan-no-result').hidden = filtered.length > 0
    el('plan-no-result').querySelector('p')!.textContent = items.length ? '조건에 맞는 그룹이 없어요.' : '아직 명단에 등록한 하객이 없어요.'
    el('plan-first').textContent = items.length ? '전체 보기' : '첫 하객 추가'
    el('plan-pages').hidden = pages === 1
    el('plan-page').textContent = (page + 1) + ' / ' + pages
    el<HTMLButtonElement>('plan-prev').disabled = page === 0
    el<HTMLButtonElement>('plan-next').disabled = page + 1 >= pages
    board.replaceChildren(...filtered.slice(page * limit, (page + 1) * limit).map(render))
    el('see-checks').textContent = filter.value === 'check' ? '전체 보기' : '모아 보기'
    const costs = sheet.dataset.mode === 'results'
    el('plan-invites').setAttribute('aria-pressed', String(!costs))
    el('plan-results').setAttribute('aria-pressed', String(costs))
    el('plan-help').textContent = costs ? '실제 식사 인원과 축의금은 비용·정산에 반영돼요.' :
      '모바일 청첩장 응답은 비교용이에요. 명단과 정산은 직접 편집한 내용으로 계산해요.'
  }
  function resetSearch() { page = 0; show() }
  function changePage(delta: number) {
    page += delta
    show()
    sheet.scrollIntoView({ block: 'start' })
  }
  el('plan-first').onclick = () => {
    if (!items.length) return edit(null)
    search.value = side.value = filter.value = ''
    resetSearch()
  }
  el('plan-invites').onclick = () => { sheet.dataset.mode = 'invites'; show() }
  el('plan-results').onclick = () => { sheet.dataset.mode = 'results'; show() }
  el('plan-prev').onclick = () => changePage(-1)
  el('plan-next').onclick = () => changePage(1)
  el('see-checks').onclick = () => {
    search.value = side.value = ''
    filter.value = filter.value === 'check' ? '' : 'check'
    sheet.dataset.mode = 'invites'
    resetSearch()
    filter.focus()
  }
  search.oninput = side.onchange = filter.onchange = resetSearch
  show()
}
