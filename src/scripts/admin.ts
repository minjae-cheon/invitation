import {
  demo, signIn, signOut, listResponses, setReview, resetSamples, AdminLoginError,
  type AdminRow, type Review,
} from '../lib/rsvp-admin'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const login = get<HTMLFormElement>('login')
const email = get<HTMLInputElement>('email')
const password = get<HTMLInputElement>('password')
const dashboard = get('dashboard')
const list = get('responses-list')
const search = get<HTMLInputElement>('search')
const side = get<HTMLSelectElement>('side')
const status = get<HTMLSelectElement>('status')
const dialog = get<HTMLDialogElement>('detail')
const matches = get<HTMLDetailsElement>('matches')
const badgeText = { suspected: '중복 의심', pending: '집계 포함', distinct: '동명이인', excluded: '집계 제외' }
const normal = (name: string) => name.normalize('NFC').replace(/\s+/g, '').toLowerCase()
const date = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})
let rows: AdminRow[] = []
let current: AdminRow | undefined
let busy = false
let timeout: number

function notify(message: string, success = false) {
  window.clearTimeout(timeout)
  get('notice').textContent = message
  if (success) timeout = window.setTimeout(() => { get('notice').textContent = '' }, 3200)
}

function clearDetail() {
  current = undefined
  get('selected').replaceChildren()
  get('others').replaceChildren()
  get('detail-error').textContent = ''
  get('impact').textContent = ''
}

function lock() {
  rows = []
  dialog.close()
  clearDetail()
  list.replaceChildren()
  search.value = side.value = status.value = ''
  for (const id of ['responses', 'headcount', 'meals', 'suspected', 'count']) get(id).textContent = ''
  dashboard.hidden = get('logout').hidden = true
  login.reset()
  login.hidden = false
  notify('')
}

// Do not restore a signed-in list or open message from the back/forward cache.
if (!demo) {
  window.addEventListener('pagehide', lock)
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
}

async function run(action: () => Promise<void>) {
  if (busy) return
  busy = true
  const controls = document.querySelectorAll<HTMLButtonElement>('[data-request], #logout')
  controls.forEach(button => { button.disabled = true })
  notify('')
  get('detail-error').textContent = ''
  try {
    await action()
  } catch (error) {
    if (!demo && error instanceof AdminLoginError) lock()
    const message = error instanceof Error ? error.message : '요청을 마치지 못했어요. 다시 시도해 주세요.'
    if (dialog.open) get('detail-error').textContent = message
    else notify(message)
  } finally {
    controls.forEach(button => { button.disabled = false })
    busy = false
  }
}

// Only static templates contain markup. Guest names and messages are plain text.
function render(row: AdminRow, template: 'entry' | 'record') {
  const el = get<HTMLTemplateElement>(template).content.firstElementChild!.cloneNode(true) as HTMLElement
  const att = row.attending ? '참석 ' + row.guests + '명' : '불참'
  const food = row.meal ? '식사 ' + row.guests + '명' : '식사 안 함'
  el.querySelector('[data-name]')!.textContent = row.name
  el.querySelector('[data-side]')!.textContent = row.side === 'groom' ? '신랑 측' : '신부 측'
  const badge = el.querySelector<HTMLElement>('.badge')!
  const state = row.suspected ? 'suspected' : row.review
  badge.dataset.state = state
  badge.textContent = badgeText[state]
  const time = el.querySelector('time')!
  time.dateTime = row.updated_at
  time.textContent = date.format(new Date(row.updated_at))
  if (template === 'entry') {
    el.querySelector('[data-attending]')!.textContent = att
    el.querySelector('[data-meal]')!.textContent = row.attending ? food : '—'
    el.querySelector<HTMLElement>('[data-note]')!.hidden = !row.message
    el.querySelector('button')!.onclick = () => { if (!busy) openReview(row) }
  } else {
    time.textContent = '접수 ' + date.format(new Date(row.created_at)) +
      (row.updated_at === row.created_at ? '' : ' · 수정 ' + time.textContent)
    el.querySelector('.party')!.textContent = row.attending ? att + ' · ' + food : att
    const note = el.querySelector<HTMLElement>('.note')!
    note.hidden = !row.message
    note.textContent = row.message
  }
  return el
}

function showRows() {
  const term = normal(search.value)
  const filtered = rows.filter(row => {
    if ((side.value && row.side !== side.value) || !normal(row.name).includes(term)) return false
    switch (status.value) {
      case 'suspected': return row.suspected
      case 'distinct': case 'excluded': return row.review === status.value
      case 'active': return row.review !== 'excluded'
      case 'attending': return row.attending && row.review !== 'excluded'
      case 'declined': return !row.attending && row.review !== 'excluded'
      case 'message': return !!row.message
      default: return true
    }
  })
  get('count').textContent = filtered.length + '건'
  get('empty').hidden = filtered.length > 0
  get('empty').textContent = rows.length ? '조건에 맞는 응답이 없어요.' : '아직 도착한 응답이 없어요.'
  list.replaceChildren(...filtered.map(row => render(row, 'entry')))
}

async function refresh() {
  rows = await listResponses()
  rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const included = rows.filter(row => row.review !== 'excluded')
  get('responses').textContent = String(included.length)
  get('headcount').textContent = String(included.reduce((n, row) => n + row.guests, 0))
  get('meals').textContent = String(included.reduce((n, row) => n + (row.meal ? row.guests : 0), 0))
  get('suspected').textContent = String(included.filter(row => row.suspected).length)
  showRows()
  login.hidden = true
  dashboard.hidden = false
  get('demo').hidden = !demo
  get('logout').hidden = demo
}

function openReview(row: AdminRow) {
  current = row
  const others = rows.filter(other =>
    other.id !== row.id && other.side === row.side && normal(other.name) === normal(row.name))
  get('selected').replaceChildren(render(row, 'record'))
  matches.hidden = !others.length
  matches.open = row.suspected && others.length <= 2
  matches.querySelector('summary')!.textContent = '같은 측·같은 이름의 다른 응답 ' + others.length + '건'
  get('others').replaceChildren(...others.map(other => render(other, 'record')))
  get('undo').hidden = row.review === 'pending'
  get('undo').textContent = row.review === 'excluded' ? '집계에 다시 포함' : '동명이인 확인 취소'
  get('exclude').hidden = row.review === 'excluded'
  get('distinct').hidden = !row.suspected
  get('actions').hidden = false
  get('confirm').hidden = true
  dialog.showModal()
  dialog.scrollTop = 0
}

function review(value: Review) {
  const row = current
  if (!row) return
  void run(async () => {
    await setReview(row, value)
    dialog.close()
    await refresh()
    notify(value === 'excluded' ? '선택한 응답을 집계에서 제외했어요.'
      : value === 'distinct' ? '선택한 응답을 동명이인으로 확인했어요.' : '확인 전 상태로 되돌렸어요.', true)
  })
}
get('exclude').onclick = () => {
  if (!current) return
  get('actions').hidden = true
  get('confirm').hidden = false
  const target = current.name + ' 님의 ' + date.format(new Date(current.updated_at)) + ' 응답'
  get('impact').textContent = target + (current.attending
    ? '을 제외하면 참석 ' + current.guests + '명, 식사 ' + (current.meal ? current.guests : 0) + '명이 집계에서 빠져요.'
    : '을 집계에서 제외할까요?')
  get('cancel').focus()
}
get('cancel').onclick = () => {
  get('confirm').hidden = true
  get('actions').hidden = false
  get('exclude').focus()
}
get('apply').onclick = () => review('excluded')
get('distinct').onclick = () => review('distinct')
get('undo').onclick = () => review('pending')
get('close').onclick = () => dialog.close()
dialog.onclose = () => { if (!dialog.open) clearDetail() }

search.oninput = side.onchange = status.onchange = showRows
get('refresh').onclick = () => run(async () => {
  await refresh()
  notify('최근 응답을 불러왔어요.', true)
})
get('reset').onclick = () => run(async () => {
  resetSamples()
  search.value = side.value = status.value = ''
  await refresh()
  notify('예시 응답을 처음 상태로 되돌렸어요.', true)
})
login.onsubmit = event => {
  event.preventDefault()
  void run(async () => {
    const request = signIn(email.value.trim(), password.value)
    password.value = ''
    await request
    await refresh()
    login.reset()
  })
}
get('logout').onclick = () => run(async () => {
  lock()
  await signOut()
})
if (demo) void run(refresh)
else login.hidden = false
