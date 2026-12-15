import { wedding } from '../data/wedding'
import { demo, readPrep, savePrep, AdminLoginError } from '../lib/rsvp-admin'
import { describe, dueText, initialPrep, progress, stepKey, toggle, type Preparation, type PrepSnapshot } from '../lib/preparation'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const panel = get('prep-panel')
const settings = get('prep-settings')
const form = get<HTMLFormElement>('prep-config')
const studio = form.querySelector<HTMLInputElement>('[name=studio]')!
const guarantee = form.querySelector<HTMLInputElement>('[name=guarantee]')!
const status = get('prep-status')
const warning = get('prep-warning')
const filters = panel.querySelectorAll<HTMLButtonElement>('[data-filter]')
const todayInSeoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const presetUrl = location.hash.startsWith('#prep?')
const preset = initialPrep(presetUrl ? new URLSearchParams(location.hash.slice(6)) : undefined)
if (presetUrl) history.replaceState(null, '', '#prep')

let saved: PrepSnapshot | null = null
let selected = 'all'
let sheetCount: number | null = null
let serial = 0

function updateWarning(data: Preparation) {
  warning.hidden = data.guarantee === null || sheetCount === null || data.guarantee === sheetCount
  warning.textContent = warning.hidden ? '' : '준비 목록은 성인 ' + data.guarantee + '명, 계약 정보는 보증 ' + sheetCount +
    '명이에요. 여율리에 최종 인원을 확인해 주세요. 정산에는 계약 정보를 사용해요.'
}

export function setContractCount(count: number | null) {
  sheetCount = count
  if (saved) updateWarning(saved.prep ?? preset)
}

function showForm(open: boolean) {
  settings.setAttribute('aria-expanded', String(open))
  form.hidden = !open
  if (open) {
    const data = saved?.prep ?? preset
    studio.value = data.studio
    guarantee.value = data.guarantee?.toString() ?? ''
    studio.focus()
  }
}

function filterList() {
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === selected)))
  let visible = 0
  for (const phase of panel.querySelectorAll<HTMLElement>('[data-phase]')) {
    let count = 0
    for (const row of phase.querySelectorAll<HTMLDetailsElement>('details')) {
      row.hidden = selected !== 'all' && (selected === 'optional' ? phase.dataset.phase !== '3' : row.dataset.state !== selected)
      if (!row.hidden) count++
    }
    visible += count
    phase.hidden = !count
    phase.querySelector('h3 small')!.textContent = count + '개'
  }
  get('prep-empty').hidden = visible > 0
  get('prep-empty').textContent = selected === 'done' ? '아직 완료한 항목이 없어요.' : '남은 준비가 없어요.'
}

function noteSummary(note?: string) {
  return note ? (note.length > 55 ? note.slice(0, 54) + '…' : note) : ''
}

function paint(data: Preparation, reloadNotes = false) {
  const { completed, total, items } = progress(data)
  const today = todayInSeoul.format(new Date())
  get('prep-profile').textContent = [data.studio, data.guarantee === null ? '' : '성인 보증 ' + data.guarantee + '명'].filter(Boolean).join(' · ')
  get('prep-total').textContent = String(total)
  get('prep-done').textContent = String(completed)
  const bar = get<HTMLProgressElement>('prep-progress')
  bar.max = total
  bar.value = completed
  for (const { task, done, skipped, count, next } of items) {
    const row = panel.querySelector<HTMLDetailsElement>('[data-task="' + task.id + '"]')!
    row.dataset.state = skipped ? 'skipped' : done ? 'done' : 'todo'
    row.querySelector('.count')!.textContent = skipped ? '생략' : done ? '완료' : count + ' / ' + task.steps.length
    row.querySelector('.next')!.textContent = skipped ? '이번에는 진행하지 않아요' : done ? noteSummary(data.notes[task.id]) :
      (next[2] ? next[2] + ' · ' : '') + describe(next[1], data, wedding.venue)
    for (const [key, text] of task.steps) {
      const input = row.querySelector<HTMLInputElement>('[data-step="' + stepKey(task, key) + '"]')!
      input.checked = data.checked.includes(input.dataset.step!)
      input.disabled = !saved
      input.nextElementSibling!.querySelector('[data-label]')!.textContent = describe(text, data, wedding.venue)
    }
    const skip = row.querySelector('button[data-skip]')
    if (skip) skip.textContent = skipped ? '다시 검토하기' : '이번엔 생략'
    const note = data.notes[task.id] ?? ''
    row.querySelector<HTMLElement>('[data-has-note]')!.hidden = !note
    if (reloadNotes) row.querySelector('textarea')!.value = note
    if (task.due) {
      const jump = panel.querySelector<HTMLButtonElement>('[data-jump="' + task.id + '"]')!
      const iso = wedding.date.slice(0, 4) + '-' + task.due
      jump.querySelector('small')!.textContent = done ? '완료' : dueText(iso, today)
      jump.dataset.state = done ? 'done' : iso <= today ? 'urgent' : 'todo'
    }
  }
  updateWarning(data)
  filterList()
}

function syncStatus() {
  status.textContent = saved?.updated_at ? '저장됨 · ' + time.format(new Date(saved.updated_at)) : '선택 사항은 완료율에서 제외돼요.'
}

export function clearPreparation() {
  serial++
  saved = null
  sheetCount = null
  selected = 'all'
  form.reset()
  showForm(false)
  panel.querySelectorAll('details').forEach(row => { row.open = false })
  paint(initialPrep(), true)
  status.textContent = ''
}

export async function loadPreparation() {
  const ticket = ++serial
  get('prep-mode').textContent = demo ? '체크와 메모는 이 브라우저에만 저장돼요. 공용 기기에서는 개인 정보를 적지 마세요.' :
    '두 관리자가 함께 보는 목록이에요. 체크는 바로 저장되고 메모는 저장 버튼으로 남겨요.'
  try {
    let next = await readPrep()
    if (ticket !== serial) return
    // Only initialize an empty local preview. Opening a link never writes to Supabase.
    if (demo && !next.prep && (preset.studio || preset.guarantee !== null)) {
      next = await savePrep(next.revision, preset)
    }
    if (ticket !== serial) return
    saved = next
    showForm(false)
    paint(next.prep ?? preset, true)
    syncStatus()
  } catch (error) {
    if (error instanceof AdminLoginError) throw error
    if (ticket !== serial) return
    saved = null
    paint(initialPrep(), true)
    status.textContent = error instanceof Error ? error.message : '목록을 읽지 못했어요.'
  }
}

export function setPrepBusy(busy: boolean) {
  for (const control of panel.querySelectorAll<HTMLInputElement | HTMLButtonElement>('[data-step], [data-request], #prep-settings')) {
    control.disabled = busy || !saved
  }
}

export function setupPreparation(run: (action: () => Promise<void>) => Promise<void>) {
  async function commit(change: (data: Preparation) => void, after?: () => void) {
    const current = saved
    if (!current) return
    const next = structuredClone(current.prep ?? preset)
    change(next)
    const ticket = serial
    await run(async () => {
      status.textContent = '저장 중…'
      panel.setAttribute('aria-busy', 'true')
      try {
        const result = await savePrep(current.revision, next)
        if (ticket !== serial) return
        saved = result
        paint(next)
        syncStatus()
        after?.()
      } catch (error) {
        if (ticket === serial) {
          paint(current.prep ?? preset)
          status.textContent = '저장되지 않았어요.'
        }
        throw error
      } finally {
        panel.removeAttribute('aria-busy')
      }
    })
  }
  settings.onclick = () => showForm(form.hidden)
  form.onsubmit = event => {
    event.preventDefault()
    void commit(data => {
      data.studio = studio.value.trim()
      data.guarantee = guarantee.value === '' ? null : guarantee.valueAsNumber
    }, () => { showForm(false); settings.focus() })
  }
  for (const input of panel.querySelectorAll<HTMLInputElement>('[data-step]')) {
    input.onchange = () => {
      const key = input.dataset.step!
      const checked = input.checked
      void commit(data => { data.checked = toggle(data.checked, key, checked) })
    }
  }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-skip]')) {
    button.onclick = () => void commit(data => {
      const key = button.dataset.skip!
      data.skipped = toggle(data.skipped, key, !data.skipped.includes(key))
    })
  }
  for (const memo of panel.querySelectorAll<HTMLFormElement>('[data-memo]')) {
    const text = memo.querySelector('textarea')!
    memo.onsubmit = event => {
      event.preventDefault()
      const key = memo.dataset.memo!
      const value = text.value.trim()
      void commit(data => {
        if (value) data.notes[key] = value
        else delete data.notes[key]
      }, () => {
        if (text.value.trim() === value) text.value = value
        const button = memo.querySelector('button')!
        button.textContent = '저장됨'
        setTimeout(() => { button.textContent = '메모 저장' }, 1800)
      })
    }
  }
  for (const button of filters) button.onclick = () => { selected = button.dataset.filter!; filterList() }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-jump]')) {
    button.onclick = () => {
      selected = 'all'
      filterList()
      const row = panel.querySelector<HTMLDetailsElement>('[data-task="' + button.dataset.jump + '"]')!
      row.open = true
      row.querySelector('summary')!.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'start' })
    }
  }
}
