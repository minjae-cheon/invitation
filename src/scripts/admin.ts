import {
  demo, signIn, signOut, hasSession, onSessionEnd, listResponses, setReview, resetSamples, AdminLoginError,
  type AdminRow, type Review, readSnapshot, saveSnapshot, type PlanSnapshot,
} from '../lib/rsvp-admin'

import { renderBoard } from './plan-board'
import { setupHoneymoon } from './honeymoon'
import { setupPrintAllowance } from './plan-costs'
import { setupDocuments } from './admin-documents'
import { setupGallery } from './admin-gallery'
import { setupPreparation, tripFields, loadPreparation, clearPreparation, resolveVenue, setVenueContract, setPrepBusy } from './preparation'
import { captureTransfer, setupSource, closeSource, sourceError } from './plan-source'
import { setupGuestEditor } from './guest-editor'
import { setupVenueContract } from './contract-editor'
import { importVenue, canImportTerms } from '../lib/venue-contract'
import { emptyPlan, changeGuest, removeFromList, replaceInvitations } from '../lib/plan-edit'
import { normalizeName as normal, type PlanRow, type WeddingPlan } from '../lib/wedding-plan'

let snapshot: PlanSnapshot | null = null
let importedDemo = false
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
const date = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'long', day: 'numeric',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})
let rows: AdminRow[] = []
let current: AdminRow | undefined
let busy = false
let session = 0
let timeout: number

const panels = [...dashboard.querySelectorAll<HTMLButtonElement>('button[data-panel]')]
const documents = setupDocuments(() => {
  lock()
  notify('첨부 파일 접근 권한을 확인할 수 없어요. 관리자 계정으로 다시 로그인해 주세요.')
  void signOut()
})
const gallery = setupGallery(() => {
  lock()
  notify('갤러리 접근 권한을 확인할 수 없어요. 관리자 계정으로 다시 로그인해 주세요.')
  void signOut()
}, {
  paths: () => snapshot?.plan?.snapFavorites ?? [],
  async set(path, liked) {
    if (!snapshot) throw new Error('저장된 하트를 불러올 수 없어요. 새로고침해 주세요.')
    const plan = snapshot.plan ?? emptyPlan()
    const paths = new Set(plan.snapFavorites)
    if (liked) paths.add(path)
    else paths.delete(path)
    if (!await saveEdit({ ...plan, snapFavorites: [...paths] }, '', false, true)) {
      throw new Error('하트를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.')
    }
  },
})

const honeymoon = setupHoneymoon(itinerary => {
  return saveEdit({ ...(snapshot?.plan ?? emptyPlan()), itinerary }, '여행 일정을 저장했어요.')
}, () => openPreparation('trip'))

function showItinerary() {
  honeymoon.paint(snapshot ? snapshot.plan?.itinerary ?? [] : null, tripFields())
}

function switchPanel(id: string, updateUrl = false) {
  if (dashboard.dataset.view === 'gallery-panel' && id !== 'gallery-panel') gallery.clear()
  dashboard.dataset.view = id
  for (const button of panels) {
    const active = button.dataset.panel === id
    button.setAttribute('aria-pressed', String(active))
    get(button.dataset.panel!).hidden = !active
  }
  if (updateUrl) history.replaceState(null, '', '#' + id.replace(/-panel$/, ''))
  if (id === 'gallery-panel') void gallery.load()
  if (id === 'honeymoon-panel') showItinerary()
  if (window.scrollY > dashboard.offsetTop) window.scrollTo(0, dashboard.offsetTop)
}

function openRequestedPanel() {
  const requested = location.hash.slice(1) + '-panel'
  switchPanel(panels.some(b => b.dataset.panel === requested) ? requested : 'prep-panel')
}
for (const button of panels) button.onclick = () => {
  if (button.dataset.panel !== dashboard.dataset.view) switchPanel(button.dataset.panel!, true)
}
window.addEventListener('hashchange', () => {
  const transfer = captureTransfer()
  if (dashboard.hidden || document.querySelector('dialog[open]')) return
  openRequestedPanel()
  if (transfer && !busy) previewTransfer()
})

function notify(message: string, success = false) {
  window.clearTimeout(timeout)
  get('notice').toggleAttribute('data-success', success)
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
  session++
  rows = []
  snapshot = null
  importedDemo = false
  closeSource()
  guestEditor.clear()
  honeymoon.clear()
  venueContract.fill(null, true)
  documents.clear()
  clearPreparation()
  renderBoard(null, [], openReview, openGuest, true)
  switchPanel('prep-panel')
  dialog.close()
  clearDetail()
  list.replaceChildren()
  search.value = side.value = status.value = ''
  for (const id of ['responses', 'headcount', 'meals', 'suspected', 'count']) get(id).textContent = ''
  dashboard.hidden = get('admin-tools').hidden = true
  login.reset()
  login.hidden = false
  notify('')
}

// A demo can contain a real local file too. Clear both views before caching.
window.addEventListener('pagehide', lock)
window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })

async function run(action: () => Promise<void>) {
  if (busy) return
  busy = true
  setPrepBusy(true)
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
    else if (!sourceError(message)) notify(message)
  } finally {
    controls.forEach(button => { button.disabled = false })
    setPrepBusy(false)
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

async function refresh({ loadPlan = false, reset = false } = {}) {
  const ticket = session
  const nextRows = await listResponses(!demo || !importedDemo)
  if (ticket !== session) return false
  let warning = ''
  if (loadPlan && (!demo || !snapshot || reset)) {
    try {
      const plan = await readSnapshot()
      if (ticket !== session) return false
      snapshot = plan
    } catch (error) {
      if (error instanceof AdminLoginError) throw error
      warning = error instanceof Error ? error.message : '하객 명단을 불러오지 못했어요.'
    }
  }
  if (ticket !== session) return false
  const firstLoad = dashboard.hidden
  if (firstLoad) await loadPreparation()
  if (ticket !== session) return false
  syncContract()
  rows = nextRows
  rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at))
  const included = rows.filter(row => row.review !== 'excluded')
  get('responses').textContent = String(included.length)
  get('headcount').textContent = String(included.reduce((n, row) => n + row.guests, 0))
  get('meals').textContent = String(included.reduce((n, row) => n + (row.meal ? row.guests : 0), 0))
  get('suspected').textContent = String(included.filter(row => row.suspected).length)
  showRows()
  login.hidden = true
  dashboard.hidden = false
  get('admin-tools').hidden = false
  get('demo').hidden = !demo
  get('logout').hidden = demo
  renderBoard(snapshot, rows, openReview, openGuest, reset)
  if (firstLoad) {
    openRequestedPanel()
    void documents.load()
    if (!get('plan-panel').hidden) previewTransfer()
  }
  if (warning) notify(warning)
  return !warning
}

// Reuse the existing admin-only snapshot and its revision for all edits.
// Keep a failed edit in the form. The database rejects stale revisions.
async function saveEdit(plan: WeddingPlan, message: string, added = false, favoritesOnly = false) {
  if (busy || !snapshot) return false
  let saved = false
  let failure: unknown
  await run(async () => {
    if (!snapshot) return
    const base = snapshot
    try {
      const result = await saveSnapshot(base.revision, plan)
      if (snapshot !== base || dashboard.hidden) return
      // Updating a heart leaves open forms and the row references they edit intact.
      if (favoritesOnly) {
        snapshot = { ...result, plan }
        saved = true
        return
      }
      snapshot = result
      syncContract()
      renderBoard(snapshot, rows, openReview, openGuest, false, added)
      notify(demo ? '이 화면에서만 변경했어요.' : message, true)
      saved = true
    } catch (error) {
      if (error instanceof AdminLoginError) throw error
      failure = error
    }
  })
  if (failure) throw failure
  return saved
}
const guestEditor = setupGuestEditor((selected, next, list) => {
  const record = !next && selected ? removeFromList(selected, list) : next
  const plan = changeGuest(snapshot?.plan ?? emptyPlan(), selected, record)
  if (list === 'actual') return saveEdit(plan, next ? '당일 기록을 저장했어요.' : '당일 기록을 지웠어요.', !selected)
  return saveEdit(plan, !next ? '명단에서 삭제했어요.' : selected ? '변경 내용을 저장했어요.' : '하객을 추가했어요.', !selected)
})
const saveContract = (contract: WeddingPlan['contract']) =>
  saveEdit({ ...(snapshot?.plan ?? emptyPlan()), contract }, '계약 정보를 저장했어요.')
const venueContract = setupVenueContract(saveContract)
setupPrintAllowance(extraCopies => {
  const plan = snapshot?.plan ?? emptyPlan()
  return saveEdit({ ...plan, contract: { ...plan.contract, extraCopies } }, '청첩장 여분을 저장했어요.')
})
function syncContract() {
  if (dashboard.dataset.view === 'honeymoon-panel') showItinerary()
  const contract = snapshot ? resolveVenue((snapshot.plan ?? emptyPlan()).contract) : null
  setVenueContract(contract)
  venueContract.fill(contract)
  if (!snapshot) get('venue-error').textContent = '계약 정보를 불러오지 못했어요. 새로고침해 주세요.'
}
function openGuest(row: PlanRow | null) {
  if (busy || !snapshot) return
  const actual = dashboard.dataset.view === 'actual-panel'
  const side = get<HTMLSelectElement>(actual ? 'actual-side' : 'plan-side').value === 'bride' ? 'bride' : 'groom'
  guestEditor.open(snapshot.plan?.rows ?? [], row, side, actual ? 'actual' : 'expected')
}
function openPreparation(item: 'venue' | 'trip') {
  switchPanel('prep-panel', true)
  const section = document.querySelector<HTMLDetailsElement>('details[data-task="' + item + '"]')!
  section.open = true
  const target = item === 'venue' ? get('venue-toggle') : section.querySelector('summary')!
  if (item === 'venue' && target.getAttribute('aria-expanded') !== 'true') target.click()
  target.focus({ preventScroll: true })
  section.scrollIntoView({ block: 'start' })
}
get('cost-venue-link').onclick = () => openPreparation('venue')
const startTransfer = setupSource(() => snapshot, plan => run(async () => {
  if (!snapshot) return
  const base = snapshot
  const existing = base.plan ?? emptyPlan()
  const next = replaceInvitations(existing, plan?.rows ?? [])
  if (plan && canImportTerms(existing.contract)) {
    next.contract = importVenue(plan.contract, resolveVenue(existing.contract))
    if (existing.contract.extraCopies != null) next.contract.extraCopies = existing.contract.extraCopies
  }
  const result = await saveSnapshot(base.revision, next)
  if (snapshot !== base || dashboard.hidden) return
  snapshot = result
  closeSource()
  // Keep live RSVP filters. When previewing a real file hide fictional replies.
  if (demo) {
    importedDemo = true
    search.value = side.value = status.value = ''
    await refresh({ reset: true })
  } else {
    syncContract()
    renderBoard(snapshot, rows, openReview, openGuest, true)
  }
  notify(!plan ? '예상 하객 명단을 삭제했어요.' : demo ? '명단을 이 화면에 적용했어요.' : '새 하객 명단을 저장했어요.', true)
}))

function previewTransfer() {
  const skipped = startTransfer()
  if (skipped) notify(skipped, true)
}

function openReview(row: AdminRow) {
  if (busy) return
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
    if (!await refresh()) return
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
setupPreparation(run, id => switchPanel(id, true), documents.resultPhotos)
get('refresh').onclick = () => {
  void run(async () => {
    const ticket = session
    const view = dashboard.dataset.view
    await loadPreparation(view !== 'prep-panel' && view !== 'todo-panel')
    if (session !== ticket) return
    void documents.load()
    if (view === 'todo-panel') return
    if (view === 'prep-panel' || view === 'gallery-panel') {
      if (!demo) {
        const next = await readSnapshot()
        if (session !== ticket) return
        snapshot = next
        syncContract()
        renderBoard(snapshot, rows, openReview, openGuest)
      }
      if (dashboard.dataset.view === 'gallery-panel') void gallery.load()
      return
    }
    if (await refresh({ loadPlan: true })) notify(demo ? '이 탭의 응답을 새로고침했어요.' : '저장한 명단과 응답을 불러왔어요.', true)
  })
}
get('reset').onclick = () => run(async () => {
  if (snapshot?.revision && !window.confirm('이 화면의 명단·계약·여행 일정과 하트 표시를 지우고 예시로 돌아갈까요?')) return
  resetSamples()
  importedDemo = false
  snapshot = null
  search.value = side.value = status.value = ''
  await refresh({ loadPlan: true, reset: true })
  switchPanel('plan-panel', true)
  notify('예시 명단과 응답으로 돌아왔어요.', true)
})
login.onsubmit = event => {
  event.preventDefault()
  void run(async () => {
    const request = signIn(email.value.trim(), password.value)
    password.value = ''
    await request
    await refresh({ loadPlan: true, reset: true })
    login.reset()
  })
}
get('logout').onclick = () => run(async () => {
  lock()
  await signOut()
})
onSessionEnd(() => {
  if (dashboard.hidden) return
  lock()
  notify('로그인이 만료됐어요. 다시 로그인해 주세요.')
})
void run(async () => {
  const checking = get('session-check')
  try {
    if (!demo && !await hasSession()) return
    checking.hidden = false
    await refresh({ loadPlan: true })
  } finally {
    checking.hidden = true
    login.hidden = !dashboard.hidden
  }
})
