import { wedding } from '../data/wedding'
import { tasks } from '../data/preparation'
import { demo, readPrep, savePrep, AdminLoginError } from '../lib/rsvp-admin'
import {
  describe, dueText, initialPrep, progress, toggle, fieldValue, setField, saveTodo, removeTodo, restoreTodos,
  checkTodo, saveMemo, removeMemo, type Preparation, type PrepSnapshot, type PrepTodo, type PrepMemo,
} from '../lib/preparation'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const panel = get('prep-panel')
const status = get('prep-status')
const warning = get('prep-warning')
const dialog = get<HTMLDialogElement>('prep-edit')
const text = get<HTMLTextAreaElement>('prep-text')
const filters = panel.querySelectorAll<HTMLButtonElement>('[data-filter]')
const todayInSeoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })
const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const presetUrl = location.hash.startsWith('#prep?')
const preset = initialPrep(presetUrl ? new URLSearchParams(location.hash.slice(6)) : undefined)
if (presetUrl) history.replaceState(null, '', '#prep')

const views = tasks.map(task => {
  const row = panel.querySelector<HTMLDetailsElement>('[data-task="' + task.id + '"]')!
  const form = row.querySelector<HTMLFormElement>('[data-fields]')!
  const inputs = [...form.querySelectorAll('input')]
  return { task, row, form, inputs }
})
type View = typeof views[number]
type Kind = 'todo' | 'memo'
type Edit = { view: View; kind: Kind; id: string; remove: boolean; opener: HTMLButtonElement }
let edit: Edit | null = null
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

function todoText(todo: PrepTodo, data: Preparation) {
  return todo.builtin && !todo.edited ? describe(todo.text, data, wedding.venue) : todo.text
}

function renderList(row: HTMLDetailsElement, kind: Kind, entries: PrepMemo[], data: Preparation) {
  const list = row.querySelector<HTMLElement>('[data-list=' + kind + ']')!
  const template = get<HTMLTemplateElement>('prep-entry')
  const name = kind === 'todo' ? '할 일' : '메모'
  // Keep existing controls when an unrelated entry changes.
  const existing = new Map([...list.querySelectorAll<HTMLElement>('[data-item]')].map(node => [node.dataset.item, node]))
  const nodes = entries.map((entry, index) => {
    const item = existing.get(entry.id) ?? template.content.firstElementChild!.cloneNode(true) as HTMLElement
    item.dataset.item = entry.id
    const body = item.querySelector('[data-text]')!
    if (kind === 'todo') {
      const label = item.querySelector('label')!
      const todo = entry as PrepTodo
      const checkbox = label.querySelector('input')!
      checkbox.dataset.step = todo.id
      checkbox.checked = todo.checked
      body.textContent = todoText(todo, data)
      label.querySelector('small')!.textContent = todo.when ?? ''
    } else {
      body.textContent = entry.text
      item.querySelector('label')?.replaceWith(body)
    }
    const prefix = name + ' ' + (index + 1)
    item.querySelector('[data-edit]')!.setAttribute('aria-label', prefix + ' 수정')
    item.querySelector('[data-delete]')!.setAttribute('aria-label', prefix + ' 삭제')
    return item
  })
  if (nodes.length !== list.children.length || nodes.some((node, i) => node !== list.children[i])) {
    list.replaceChildren(...nodes)
  }
}

function fillFields({task, inputs, form}: View, data: Preparation) {
  for (const input of inputs) input.value = fieldValue(data, task, input.name)
  form.querySelector('button')!.textContent = '정보 저장'
}

function paint(data: Preparation, reload = false) {
  const { completed, total, items } = progress(data)
  const today = todayInSeoul.format(new Date())
  const diff = (Date.parse(wedding.date) - Date.parse(today)) / 86400000
  get('prep-countdown').textContent = diff === 0 ? 'D-Day' : 'D' + (diff > 0 ? '−' : '+') + Math.abs(diff)
  get('prep-total').textContent = String(total)
  get('prep-done').textContent = String(completed)
  const bar = get<HTMLProgressElement>('prep-progress')
  bar.max = total
  bar.value = completed
  for (const [index, { task, done, skipped, count, todos, memos, canRestore }] of items.entries()) {
    const view = views[index]
    const { row } = view
    const next = todos.find(todo => !todo.checked)
    row.dataset.state = skipped ? 'skipped' : done ? 'done' : 'todo'
    row.querySelector('.count')!.textContent = skipped ? '생략' : done ? '완료' : count + ' / ' + todos.length
    row.querySelector('.next')!.textContent = skipped ? '이번에는 진행하지 않아요' :
      next ? (next.when ? next.when + ' · ' : '') + todoText(next, data) :
      done ? memos[0]?.text ?? '할 일을 모두 마쳤어요.' : '할 일을 추가해 주세요.'
    const skip = row.querySelector('button[data-skip]')
    if (skip) skip.textContent = skipped ? '다시 검토하기' : '이번엔 생략'
    row.querySelector<HTMLElement>('[data-has-note]')!.hidden = !memos.length
    row.querySelector<HTMLButtonElement>('[data-restore]')!.hidden = !canRestore
    if (reload) {
      fillFields(view, data)
      row.querySelectorAll<HTMLFormElement>('form[data-add]').forEach(form => form.reset())
      row.querySelector('[data-feedback]')!.textContent = ''
    }
    renderList(row, 'todo', todos, data)
    renderList(row, 'memo', memos, data)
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
  status.textContent = saved?.updated_at ? time.format(new Date(saved.updated_at)) + ' 저장됨' : ''
}

function closeEdit() {
  dialog.close()
  edit = null
  text.value = ''
  get('prep-quote').textContent = get('prep-error').textContent = ''
}

export function clearPreparation() {
  serial++
  saved = null
  sheetCount = null
  selected = 'all'
  closeEdit()
  for (const {row} of views) row.open = false
  paint(initialPrep(), true)
  status.textContent = ''
}

export async function loadPreparation() {
  const ticket = ++serial
  get('prep-mode').hidden = !demo
  get('prep-mode').textContent = '미리보기의 준비 기록은 이 브라우저에만 저장돼요.'
  try {
    let next = await readPrep()
    if (ticket !== serial) return
    // Only initialize an empty local preview. Opening a link never writes to Supabase.
    if (demo && !next.prep && (preset.studio || preset.guarantee !== null)) {
      next = await savePrep(next.revision, preset)
    }
    if (ticket !== serial) return
    saved = next
    paint(next.prep ?? preset, true)
    syncStatus()
  } catch (error) {
    if (error instanceof AdminLoginError) throw error
    if (ticket !== serial) return
    if (!saved) paint(initialPrep(), true)
    status.textContent = error instanceof Error ? error.message : '목록을 읽지 못했어요.'
  }
}

export function setPrepBusy(busy: boolean) {
  for (const group of panel.querySelectorAll<HTMLFieldSetElement>('fieldset')) group.disabled = busy || !saved
  for (const button of dialog.querySelectorAll('button')) button.disabled = busy
  text.readOnly = busy
}

export function setupPreparation(run: (action: () => Promise<void>) => Promise<void>) {
  async function commit(view: View, change: (data: Preparation) => void, after?: (data: Preparation) => void) {
    const current = saved
    if (!current) return
    const ticket = serial
    const feedback = view.row.querySelector<HTMLElement>('[data-feedback]')!
    const focused = edit?.opener ?? document.activeElement
    const nearby = focused?.closest('li')?.nextElementSibling?.querySelector<HTMLElement>('[data-edit]')
      ?? focused?.closest('li')?.previousElementSibling?.querySelector<HTMLElement>('[data-edit]')
      ?? focused?.closest('.entries')?.querySelector<HTMLElement>('[data-add] button')
    const origin = focused?.closest('form, .entries')
    await run(async () => {
      status.textContent = '저장 중…'
      feedback.textContent = get('prep-error').textContent = ''
      panel.setAttribute('aria-busy', 'true')
      try {
        const next = structuredClone(current.prep ?? preset)
        change(next)
        const result = await savePrep(current.revision, next)
        if (ticket !== serial) return
        saved = result
        const persisted = result.prep ?? next
        paint(persisted)
        syncStatus()
        after?.(persisted)
      } catch (error) {
        if (ticket !== serial) return
        if (error instanceof AdminLoginError) throw error
        paint(current.prep ?? preset)
        const message = error instanceof Error ? error.message : '다시 시도해 주세요.'
        status.textContent = '저장되지 않았어요. ' + message
        if (dialog.open) get('prep-error').textContent = message
        else {
          if (origin && view.row.contains(origin)) origin.after(feedback)
          feedback.textContent = message
        }
      } finally {
        panel.removeAttribute('aria-busy')
      }
    })
    // Disabling the fieldset temporarily blurs the focused control.
    if (ticket !== serial || panel.hidden || dialog.open || document.activeElement !== document.body) return
    if (focused instanceof HTMLElement && view.row.contains(focused) && !focused.hidden) {
      focused.focus({ preventScroll: true })
    } else if (nearby?.isConnected) {
      nearby.focus({ preventScroll: true })
    }
  }

  for (const view of views) {
    const { task, row, form, inputs } = view
    form.oninput = () => {
      form.querySelector('button')!.textContent = '변경 저장'
    }
    form.onsubmit = event => {
      event.preventDefault()
      void commit(view, data => {
        for (const input of inputs) setField(data, task, input.name, input.value)
      }, data => {
        fillFields(view, data)
        form.querySelector('button')!.textContent = '저장됨'
      })
    }
    for (const add of row.querySelectorAll<HTMLFormElement>('form[data-add]')) {
      const input = add.querySelector<HTMLInputElement | HTMLTextAreaElement>('input, textarea')!
      add.onsubmit = event => {
        event.preventDefault()
        const insert = add.dataset.add === 'todo' ? saveTodo : saveMemo
        void commit(view, data => insert(data, task, input.value), () => add.reset())
      }
    }
    row.onchange = event => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || !input.dataset.step) return
      const id = input.dataset.step
      const checked = input.checked
      void commit(view, data => checkTodo(data, task, id, checked))
    }
    row.onclick = event => {
      if (!(event.target instanceof Element)) return
      const button = event.target.closest('button')
      if (!button) return
      if (button.hasAttribute('data-skip')) {
        void commit(view, data => { data.skipped = toggle(data.skipped, task.id, !data.skipped.includes(task.id)) })
      } else if (button.hasAttribute('data-restore')) {
        void commit(view, data => restoreTodos(data, task))
      } else if (button.matches('[data-edit], [data-delete]')) {
        const item = button.closest<HTMLElement>('[data-item]')!
        const kind = item.closest<HTMLElement>('[data-list]')!.dataset.list as Kind
        const remove = button.hasAttribute('data-delete')
        const label = kind === 'todo' ? '할 일' : '메모'
        edit = { view, kind, id: item.dataset.item!, remove, opener: button }
        const value = item.querySelector('[data-text]')!.textContent ?? ''
        get('prep-title').textContent = remove ? (kind === 'todo' ? '할 일을 삭제할까요?' : '메모를 삭제할까요?') : label + ' 수정'
        get('prep-quote').textContent = remove ? value : ''
        get('prep-confirm').textContent = remove ? '삭제' : '저장'
        text.hidden = text.disabled = remove
        text.value = remove ? '' : value
        text.setAttribute('aria-label', label)
        text.maxLength = kind === 'todo' ? 200 : 500
        dialog.showModal()
        if (remove) get('prep-cancel').focus()
        else text.focus()
      }
    }
  }
  dialog.oncancel = event => {
    event.preventDefault()
    if (!panel.hasAttribute('aria-busy')) closeEdit()
  }
  get('prep-cancel').onclick = closeEdit
  dialog.querySelector('form')!.onsubmit = event => {
    event.preventDefault()
    if (!edit) return
    const { view, kind, id, remove } = edit
    // Leaving a suggested task unchanged must retain its studio/venue placeholders.
    if (!remove && text.value.trim() === edit.opener.closest('[data-item]')?.querySelector('[data-text]')?.textContent) {
      closeEdit()
      return
    }
    void commit(view, data => {
      if (remove) (kind === 'todo' ? removeTodo : removeMemo)(data, view.task, id)
      else (kind === 'todo' ? saveTodo : saveMemo)(data, view.task, text.value, id)
    }, closeEdit)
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
