import { demo, type AdminRow, type PlanSnapshot } from '../lib/rsvp-admin'
import { actualMeals, comparePlan, normalizeName, partySize, planTotals } from '../lib/wedding-plan'
import { renderCosts } from './plan-costs'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const search = el<HTMLInputElement>('plan-query')
const side = el<HTMLSelectElement>('plan-side')
const filter = el<HTMLSelectElement>('plan-filter')
const labels = { groom: '신랑', bride: '신부' }
const fmt = (n: number) => n.toLocaleString('ko-KR')
const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const summary = (r: AdminRow) => r.attending ? r.guests + '명 · ' + (r.meal ? '식사' : '식사 안 함') : '불참'

const views = document.querySelectorAll<HTMLButtonElement>('button[data-panel]')
export function switchPanel(id: string) {
  el('dashboard').dataset.view = id
  for (const button of views) {
    const active = button.dataset.panel === id
    button.setAttribute('aria-pressed', String(active))
    el(button.dataset.panel!).hidden = !active
  }
}
for (const button of views) button.onclick = () => {
  const panel = button.dataset.panel!
  switchPanel(panel)
  if (panel === 'prep-panel' || location.hash === '#prep') {
    history.replaceState(null, '', location.pathname + location.search + (panel === 'prep-panel' ? '#prep' : ''))
  }
}

export function renderBoard(snapshot: PlanSnapshot | null, responses: AdminRow[], review: (r: AdminRow) => void, reset = false) {
  const plan = snapshot?.plan ?? null
  const board = el('plan-list')
  if (reset) {
    search.value = side.value = filter.value = ''
    el<HTMLDetailsElement>('unmatched').open = false
  }
  renderCosts(plan)
  el('plan-content').hidden = !plan
  el('plan-empty').hidden = !!plan
  el('plan-remove').hidden = !plan || demo
  el('plan-open').hidden = !snapshot
  el('plan-time').textContent = snapshot?.updated_at && plan
    ? (demo ? '이 화면에서만 적용' : '저장') + ' · ' + time.format(new Date(snapshot.updated_at))
    : demo && plan ? '예시 데이터' : '구글 시트 · 엑셀'
  el('demo-text').textContent = demo && snapshot?.revision
    ? '불러온 명단은 페이지를 새로 열면 사라져요. 예시 응답은 숨겼어요.'
    : '가상 명단과 예시 응답을 보고 있어요.'
  board.replaceChildren()
  el('unmatched-list').replaceChildren()
  search.oninput = side.onchange = filter.onchange = null
  el('see-checks').onclick = null
  if (!plan) {
    for (const id of ['plan-total','plan-groups','plan-expected','plan-paper','plan-checks','plan-orphans','plan-count','plan-warning']) el(id).textContent = ''
    return
  }

  const totals = planTotals(plan.rows)
  const { items, unmatched } = comparePlan(plan.rows, responses)
  const reviews = items.filter(item => item.reason).length
  el('plan-total').textContent = fmt(totals.people)
  el('plan-groups').textContent = fmt(totals.groups) + '개 그룹'
  el('plan-expected').textContent = fmt(totals.weighted)
  el('plan-paper').textContent = fmt(totals.copies)
  el('plan-checks').textContent = fmt(reviews)
  el('plan-warning').hidden = !totals.incomplete
  el('plan-warning').textContent = '기준 입력이 덜 된 ' + totals.incomplete + '건은 예상 참석 인원에서 빠져요.'
  el('unmatched').hidden = !unmatched.length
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
    const node = template.content.firstElementChild!.cloneNode(true) as HTMLDetailsElement
    const find = (selector: string) => node.querySelector<HTMLElement>(selector)!
    find('bdi').textContent = row.name || '이름 미입력'
    find('small').textContent = labels[row.side] + ' 측 · ' + (row.category || '미분류')
    find('.size').textContent = row.adults == null && row.children == null ? '미입력' : fmt(partySize(row)) + '명'
    find('.prob').textContent = row.probability == null ? '확률 미입력' : fmt(row.probability * 100) + '%'
    find('.reply').textContent = reply ? summary(reply) : ambiguous ? candidates.length + '건 · 연결 보류' : ''
    find('.verdict').dataset.state = reason ? 'check' : reply ? 'found' : 'none'
    find('.verdict').textContent = reason || (reply ? '이름 일치' : '응답 없음')
    const invitation = row.invitation === '실물' ? '실물 ' + (row.copies ?? 1) + '부' : row.invitation || '전달 방식 미정'
    find('[data-source]').textContent = labels[row.side] + '측명단 ' + row.row + '행 · 대인 ' + (row.adults ?? 0) + '명 · 소인 ' + (row.children ?? 0) + '명 · ' + invitation
    const meals = actualMeals(row)
    find('[data-record]').textContent = '실제 ' + (meals ? (row.actual === '불참' ? '불참' : '식사 ' + (meals.adults + meals.children) + '명') : '확인 전') +
      ' · 축의금 ' + (row.gift === null ? '미기록' : fmt(row.gift) + '원')
    // Avoid materializing multiple copies of every same-name reply on initial load.
    node.ontoggle = () => {
      const links = find('[data-replies]')
      links.replaceChildren()
      if (node.open) {
        if (ambiguous) links.append('같은 측에 같은 이름이 여러 번 있어요. 아래 응답을 각각 확인해 주세요.')
        links.append(...candidates.map(responseLink))
      }
    }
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
        default: return true
      }
    })
    el('plan-count').textContent = fmt(filtered.length) + '건'
    el('plan-no-result').hidden = filtered.length > 0
    board.replaceChildren(...filtered.map(render))
    el('see-checks').textContent = filter.value === 'check' ? '전체 보기' : '모아 보기'
  }
  el('see-checks').onclick = () => {
    search.value = side.value = ''
    filter.value = filter.value === 'check' ? '' : 'check'
    show()
    filter.focus()
  }
  search.oninput = side.onchange = filter.onchange = show
  show()
}
