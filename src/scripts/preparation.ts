import { wedding } from '../data/wedding'
import { tasks } from '../data/preparation'
import { demo, readPrep, savePrep, AdminLoginError } from '../lib/rsvp-admin'
import {
  dueText, initialPrep, progress, toggle, fieldValue, setField, timeline, setPreparationDone, withCompletion,
  saveMemo, removeMemo, type Preparation, type PrepSnapshot, type PrepMemo,
} from '../lib/preparation'
import { bindAmounts } from './amount-inputs'
import { whole, groupAmount } from '../lib/plan-fields'
import { setupTodoBoard, todoText } from './todo-board'
import type { Attachment } from '../lib/admin-documents'
import { nextDocumentLayout, type Rename, type DocumentLayout } from '../lib/document-layout'

let board: ReturnType<typeof setupTodoBoard>
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const panel = get('prep-panel')
const status = get('prep-status')
const followups = get<HTMLButtonElement>('prep-followups')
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
  const complete = row.parentElement!.querySelector<HTMLButtonElement>('[data-complete]')!
  const form = row.querySelector<HTMLFormElement>('[data-fields]')!
  const inputs = [...form.querySelectorAll('input')]
  const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!
  const discard = form.querySelector<HTMLButtonElement>('[data-discard]')!
  const balance = form.querySelector<HTMLElement>('[data-balance]')
  bindAmounts(form)
  return { task, row, form, inputs, submit, discard, balance, complete }
})
type View = typeof views[number]
type Edit = { view: View; id: string; remove: boolean; opener: HTMLButtonElement }
let edit: Edit | null = null
let saved: PrepSnapshot | null = null
let selected = 'all'
let sheetCount: number | null = null
let serial = 0
const previewLayouts = new Map<string, DocumentLayout>()
let commitPreparation: (change: (data: Preparation) => void) => Promise<boolean>

export function documentLayout(scope: string) {
  return demo ? previewLayouts.get(scope) : saved?.prep?.documentLayouts?.[scope]
}

export async function saveDocumentLayout(scope: string, ordered: Attachment[], rename?: Rename) {
  if (!saved) throw new Error('준비 정보를 불러온 뒤 다시 시도해 주세요.')
  if (demo) {
    previewLayouts.set(scope, nextDocumentLayout(scope, ordered, previewLayouts.get(scope), rename))
    return true
  }
  return commitPreparation(data => {
    const layouts = data.documentLayouts ??= {}
    if (!ordered.length) delete layouts[scope]
    else layouts[scope] = nextDocumentLayout(scope, ordered, layouts[scope], rename)
  })
}

function updateWarning(data: Preparation) {
  warning.hidden = data.guarantee === null || sheetCount === null || data.guarantee === sheetCount
  warning.textContent = warning.hidden ? '' : '준비 목록은 성인 ' + data.guarantee + '명, 계약 정보는 보증 ' + sheetCount +
    '명이에요. 웨딩홀에 최종 인원을 확인해 주세요. 정산에는 계약 정보를 사용해요.'
}

export function setContractCount(count: number | null) {
  sheetCount = count
  if (saved) updateWarning(saved.prep ?? preset)
}

function focusFilter() {
  panel.querySelector<HTMLButtonElement>('[data-filter][aria-pressed=true]')?.focus({ preventScroll: true })
}

function filterList(keepOpen = false) {
  filters.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === selected)))
  let visible = 0
  for (const phase of panel.querySelectorAll<HTMLElement>('[data-phase]')) {
    let count = 0
    for (const row of phase.querySelectorAll<HTMLDetailsElement>('details[data-task]')) {
      // Changing completion must not hide an open form mid-edit.
      // Apply the filter again when the section closes or a filter is selected.
      if (keepOpen && row.open && !row.hidden) {
        count++
        continue
      }
      const hide = selected !== 'all' && (selected === 'optional' ? phase.dataset.phase !== '3' : row.dataset.state !== selected)
      if (hide && row.parentElement!.contains(document.activeElement)) focusFilter()
      row.hidden = hide
      if (!row.hidden) count++
    }
    visible += count
    phase.hidden = !count
    const finished = phase.querySelectorAll('details[data-state=done]').length
    phase.querySelector('h3 small')!.textContent = selected === 'all' && phase.dataset.phase !== '3'
      ? finished + ' / ' + count + '개 완료' : count + '개'
  }
  get('prep-empty').hidden = visible > 0
  get('prep-empty').textContent = selected === 'done' ? '아직 완료한 항목이 없어요.' : '남은 준비가 없어요.'
}

function renderMemos(row: HTMLDetailsElement, entries: PrepMemo[]) {
  row.querySelector('[data-note-count]')!.textContent = entries.length + '개'
  const list = row.querySelector<HTMLElement>('[data-list=memo]')!
  const template = get<HTMLTemplateElement>('prep-entry')
  // Keep existing controls when an unrelated entry changes.
  const existing = new Map([...list.querySelectorAll<HTMLElement>('[data-item]')].map(node => [node.dataset.item, node]))
  const nodes = entries.map((entry, index) => {
    const item = existing.get(entry.id) ?? template.content.firstElementChild!.cloneNode(true) as HTMLElement
    item.dataset.item = entry.id
    const content = item.querySelector<HTMLElement>('[data-text]')!
    if (content.textContent !== entry.text) {
      const firstBreak = entry.text.indexOf('\n')
      if (firstBreak > 0 && firstBreak <= 40) {
        // Keep the newline in textContent for editing and converting to a task.
        const title = document.createElement('strong')
        title.textContent = entry.text.slice(0, firstBreak)
        content.replaceChildren(title, entry.text.slice(firstBreak))
      } else content.textContent = entry.text
    }
    const prefix = '메모 ' + (index + 1)
    item.querySelector('[data-to-task]')!.setAttribute('aria-label', prefix + ' 할 일로 옮기기')
    item.querySelector('[data-edit]')!.setAttribute('aria-label', prefix + ' 수정')
    item.querySelector('[data-delete]')!.setAttribute('aria-label', prefix + ' 삭제')
    return item
  })
  if (nodes.length !== list.children.length || nodes.some((node, i) => node !== list.children[i])) {
    list.replaceChildren(...nodes)
  }
}

const venueDefaults: Record<string, string> = {
  venue: wedding.venue, hall: wedding.hall, date: wedding.date, time: wedding.time,
}
function showBalance({ balance, form }: View) {
  if (!balance) return
  balance.textContent = ''
  const read = (key: string) => whole((form.elements.namedItem(key) as HTMLInputElement).value, key)
  try {
    const total = read('contractTotal')
    const paid = read('prepaid')
    if (total === null || paid === null) return
    balance.textContent = paid > total ? '기납부액이 계약 금액보다 커요' :
      '잔금 ' + (total - paid).toLocaleString('ko-KR') + '원'
  } catch {
    // Incomplete input is validated on submit.
  }
}

function fillFields(view: View, data: Preparation) {
  const { task, form, inputs, submit, discard } = view
  const defaults = task.id === 'venue' && !data.details?.venue?.fields
  for (const input of inputs) {
    const raw = fieldValue(data, task, input.name) || (defaults ? venueDefaults[input.name] ?? '' : '')
    input.value = input.inputMode === 'numeric' ? groupAmount(raw).value : raw
    input.removeAttribute('aria-invalid')
  }
  showBalance(view)
  discard.hidden = true
  delete form.dataset.dirty
  submit.textContent = '정보 저장'
}

function nextDates(data: Preparation, today: string, agenda: ReturnType<typeof timeline>) {
  const upcoming = agenda.filter(e => !e.skipped && !e.todo.checked && e.todo.date)
  panel.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((button, index) => {
    const entry = upcoming[index]
    const date = entry?.todo.date
    button.hidden = !date
    button.dataset.jump = entry?.task.id ?? ''
    button.dataset.id = entry?.todo.id ?? ''
    button.querySelector('b')!.textContent = date ? date.slice(5).replace('-', '.') : ''
    button.querySelector('small')!.textContent = date ? entry.todo.time || dueText(date, today) : ''
    button.querySelector('.due-title')!.textContent = date ? todoText(entry.todo, data) : ''
    button.dataset.state = date && date <= today ? 'urgent' : 'todo'
  })
}

function paint(data: Preparation, reload = false, preserveDrafts = false) {
  const { completed, total, items } = progress(data)
  const agenda = timeline(data)
  const today = todayInSeoul.format(new Date())
  const diff = (Date.parse(wedding.date) - Date.parse(today)) / 86400000
  get('prep-countdown').textContent = diff === 0 ? 'D-Day' : 'D' + (diff > 0 ? '−' : '+') + Math.abs(diff)
  get('prep-total').textContent = String(total)
  get('prep-done').textContent = String(completed)
  const bar = get<HTMLProgressElement>('prep-progress')
  bar.max = total
  bar.value = completed
  const pending = agenda.filter(entry => !entry.skipped && !entry.todo.checked).length
  followups.hidden = !pending
  followups.querySelector('b')!.textContent = pending + '개'
  for (const [index, { task, done, skipped, count, todos, memos }] of items.entries()) {
    const view = views[index]
    const { row } = view
    const next = agenda.find(e => e.task === task && !e.todo.checked)?.todo
    row.dataset.state = skipped ? 'skipped' : done ? 'done' : 'todo'
    const remaining = todos.length - count
    row.toggleAttribute('data-unstarted', !count && !done)
    const skippedLabel = row.parentElement!.querySelector<HTMLElement>('.skipped')
    if (skippedLabel) skippedLabel.hidden = !skipped
    view.complete.hidden = skipped
    view.complete.setAttribute('aria-pressed', String(done))
    view.complete.title = task.title + (done ? ' 완료 취소' : ' 준비 완료')
    row.querySelector('.count')!.textContent = skipped || !todos.length ? '' :
      remaining ? '할 일 ' + remaining + '개 남음' : '할 일 모두 완료'
    const details = task.fields.filter(field => !field.extra && field.type !== 'tel' && field.key !== 'arrangements')
      .map(field => {
        const value = fieldValue(data, task, field.key)
        if (!value || field.type !== 'number') return value
        return groupAmount(value).value + (field.label.match(/\((.)\)$/)?.[1] ?? '')
      }).filter(Boolean).slice(0, 4)
    if (task.id === 'venue' && !details.length) details.push(wedding.venue, wedding.hall)
    if (task.id === 'venue') {
      const fields = data.details?.venue?.fields ?? venueDefaults
      row.querySelector('[data-fields-summary]')!.textContent = [fields.date, fields.time].filter(Boolean).join('  ')
    }
    const when = next?.date ? [next.date.slice(5).replace('-', '.'), next.time].filter(Boolean).join(' ') : next?.when
    const hint = next ? (when ? when + ' · ' : '') + todoText(next, data) :
      done ? (todos.length ? '' : '준비 완료') : '준비가 끝났다면 완료를 눌러 주세요.'
    row.querySelector('.next')!.textContent = skipped ? '이번에는 진행하지 않아요' :
      details.join(' · ') || memos[0]?.text || hint
    row.querySelector('[data-remaining]')!.textContent = skipped ? '생략' :
      remaining ? remaining + '개 남음' : todos.length ? '모두 완료' : ''
    const skip = row.querySelector('button[data-skip]')
    if (skip) skip.textContent = skipped ? '다시 검토하기' : '이번엔 생략'
    row.querySelector<HTMLElement>('[data-has-note]')!.hidden = !memos.length
    if (reload && (!preserveDrafts || !view.form.dataset.dirty)) fillFields(view, data)
    if (reload && !preserveDrafts) {
      row.querySelectorAll<HTMLFormElement>('form[data-add]').forEach(form => form.reset())
      row.querySelector('[data-feedback]')!.textContent = ''
    }
    renderMemos(row, memos)
  }
  panel.querySelector<HTMLButtonElement>('[data-arrival]')!.hidden =
    !items.some(item => item.todos.some(t => t.id === 'route.arrival' && !t.checked))
  updateWarning(data)
  nextDates(data, today, agenda)
  filterList(!reload || preserveDrafts)
  board.paint(saved ? data : null, agenda, reload && !preserveDrafts)
}

function syncStatus(message?: string) {
  status.textContent = get('todo-status').textContent = message ??
    (saved?.updated_at ? time.format(new Date(saved.updated_at)) + ' 저장됨' : '')
}

function closeEdit() {
  dialog.close()
  edit = null
  text.value = ''
  get('prep-quote').textContent = get('prep-error').textContent = ''
}

export function clearPreparation() {
  serial++
  previewLayouts.clear()
  saved = null
  sheetCount = null
  selected = 'all'
  closeEdit()
  for (const {row} of views) {
    row.open = false
    for (const button of row.querySelectorAll<HTMLButtonElement>('[data-fields-toggle], [data-note-toggle]')) {
      button.setAttribute('aria-expanded', 'false')
      get(button.getAttribute('aria-controls')!).hidden = true
    }
  }
  paint(initialPrep(), true)
  board.clear()
  syncStatus('')
}

export async function loadPreparation(preserveForms = false) {
  const ticket = ++serial
  get('todo-failure').textContent = ''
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
    saved = next.prep ? { ...next, prep: withCompletion(next.prep) } : next
    paint(saved.prep ?? preset, true, preserveForms)
    syncStatus()
  } catch (error) {
    if (error instanceof AdminLoginError) throw error
    if (ticket !== serial) return
    if (!saved) paint(initialPrep(), true)
    syncStatus(error instanceof Error ? error.message : '목록을 읽지 못했어요.')
  }
}

export function setPrepBusy(busy: boolean) {
  board.setBusy(busy || !saved)
  for (const view of views) view.complete.disabled = busy || !saved
  for (const group of panel.querySelectorAll<HTMLFieldSetElement>('[data-prep-form]')) group.disabled = busy || !saved
  for (const button of dialog.querySelectorAll('button')) button.disabled = busy
  text.readOnly = busy
}

export function setupPreparation(
  run: (action: () => Promise<void>) => Promise<void>,
  switchPanel: (id: string) => void,
  notify: (message: string, success?: boolean) => void,
) {
  // Both views share a single server revision. Only publish the draft after a successful write.
  async function save(change: (data: Preparation) => void) {
    const current = saved
    if (!current) return false
    const ticket = serial
    let ok = false
    let failure: Error | undefined
    await run(async () => {
      syncStatus('저장 중…')
      panel.setAttribute('aria-busy', 'true')
      try {
        const next = structuredClone(current.prep ?? preset)
        change(next)
        const result = await savePrep(current.revision, next)
        if (ticket !== serial) return
        saved = result
        paint(result.prep ?? next)
        syncStatus()
        ok = true
      } catch (error) {
        if (ticket !== serial) return
        if (error instanceof AdminLoginError) throw error
        paint(current.prep ?? preset)
        failure = error instanceof Error ? error : new Error('다시 시도해 주세요.')
        syncStatus('저장되지 않았어요. ' + failure.message)
      } finally {
        panel.removeAttribute('aria-busy')
      }
    })
    if (failure) throw failure
    return ok && ticket === serial
  }

  function openTask(id: string, todoId?: string) {
    const view = views.find(v => v.task.id === id)
    if (!view) return
    selected = 'all'
    filterList()
    if (panel.hidden) switchPanel('prep-panel')
    view.row.open = true
    const linked = todoId && [...view.row.querySelectorAll<HTMLElement>('[data-todo]')].find(el => el.dataset.todo === todoId)
    const target = linked ? linked.querySelector<HTMLButtonElement>('[data-edit]')! : view.row.querySelector('summary')!
    target.focus({ preventScroll: true })
    if (linked) linked.scrollIntoView({ block: 'center' })
    else view.row.scrollIntoView({ block: 'start' })
  }
  commitPreparation = save
  board = setupTodoBoard(save, openTask)
  followups.onclick = () => {
    switchPanel('todo-panel')
    board.showOpen()
  }

  async function toggleCompletion({ task, row, complete }: View) {
    const done = complete.getAttribute('aria-pressed') !== 'true'
    const ticket = serial
    try {
      if (!await save(data => setPreparationDone(data, task, done))) return
      const suffix = done ? ' 준비를 완료했어요.' : ' 준비를 다시 열었어요.'
      notify(task.title + suffix, true)
    } catch (error) {
      notify(error instanceof Error ? error.message : '준비 상태를 저장하지 못했어요.')
    }
    if (ticket !== serial || panel.hidden || document.activeElement !== document.body) return
    if (row.hidden) focusFilter()
    else complete.focus({ preventScroll: true })
  }

  async function commit(view: View, change: (data: Preparation) => void, after?: (data: Preparation) => void) {
    const ticket = serial
    const feedback = view.row.querySelector<HTMLElement>('[data-feedback]')!
    const focused = edit?.opener ?? document.activeElement
    const nearby = focused?.closest('li')?.nextElementSibling?.querySelector<HTMLElement>('[data-edit]')
      ?? focused?.closest('li')?.previousElementSibling?.querySelector<HTMLElement>('[data-edit]')
      ?? focused?.closest('.entries')?.querySelector<HTMLElement>('[data-add] button')
    const origin = focused?.closest('form, .entries')
    feedback.textContent = get('prep-error').textContent = ''
    try {
      if (await save(change)) after?.(saved?.prep ?? preset)
    } catch (error) {
      const message = error instanceof Error ? error.message : '다시 시도해 주세요.'
      if (dialog.open) get('prep-error').textContent = message
      else {
        if (origin && view.row.contains(origin)) origin.after(feedback)
        if (origin === view.form) view.form.querySelector<HTMLInputElement>('[aria-invalid]')?.focus()
        feedback.textContent = message
      }
    }
    // Disabling the fieldset temporarily blurs the focused control.
    if (ticket !== serial || panel.hidden || dialog.open || document.activeElement !== document.body) return
    if (focused instanceof HTMLElement && view.row.contains(focused) && !focused.hidden) {
      focused.focus({ preventScroll: true })
    } else if (nearby?.isConnected) {
      nearby.focus({ preventScroll: true })
    }
  }

  for (const view of views) {
    const { task, row, form, inputs, submit, discard } = view
    view.complete.onclick = () => void toggleCompletion(view)
    for (const button of row.querySelectorAll<HTMLButtonElement>('[data-fields-toggle], [data-note-toggle]')) {
      const section = get(button.getAttribute('aria-controls')!)
      button.onclick = event => {
        section.hidden = !section.hidden
        button.setAttribute('aria-expanded', String(!section.hidden))
        if (!section.hidden && event.detail === 0 && form.contains(button)) {
          section.querySelector('input')?.focus()
        }
      }
    }
    row.ontoggle = () => {
      if (!row.open && (selected === 'todo' || selected === 'done')) filterList(true)
    }
    discard.onclick = () => {
      if (!saved) return
      fillFields(view, saved.prep ?? preset)
      row.querySelector('[data-feedback]')!.textContent = ''
      submit.focus({ preventScroll: true })
    }
    form.oninput = event => {
      if (event.target instanceof HTMLInputElement) event.target.removeAttribute('aria-invalid')
      showBalance(view)
      discard.hidden = false
      form.dataset.dirty = 'true'
      submit.textContent = '변경 저장'
    }
    form.onsubmit = event => {
      event.preventDefault()
      void commit(view, data => {
        for (const input of inputs) {
          try {
            setField(data, task, input.name, input.value)
          } catch (error) {
            const group = input.closest<HTMLElement>('[id][hidden]')
            if (group && form.contains(group)) {
              group.hidden = false
              form.querySelector('[data-fields-toggle]')?.setAttribute('aria-expanded', 'true')
            }
            input.setAttribute('aria-invalid', 'true')
            throw error
          }
        }
      }, data => {
        fillFields(view, data)
        submit.textContent = '저장됨'
      })
    }
    const add = row.querySelector<HTMLFormElement>('form[data-add=memo]')!
    add.onsubmit = event => {
      event.preventDefault()
      void commit(view, data => saveMemo(data, task, add.querySelector('textarea')!.value), () => add.reset())
    }
    row.onclick = event => {
      if (!(event.target instanceof Element)) return
      const button = event.target.closest('button')
      if (!button) return
      if (button.hasAttribute('data-skip')) {
        void commit(view, data => { data.skipped = toggle(data.skipped, task.id, !data.skipped.includes(task.id)) })
      } else if (button.hasAttribute('data-arrival')) {
        openTask('route', 'route.arrival')
      } else if (button.matches('[data-edit], [data-delete], [data-to-task]')) {
        const item = button.closest<HTMLElement>('[data-item]')
        if (!item) return
        if (button.hasAttribute('data-to-task')) {
          board.fromMemo(task.id, { id: item.dataset.item!, text: item.querySelector('[data-text]')!.textContent ?? '' })
          return
        }
        const remove = button.hasAttribute('data-delete')
        edit = { view, id: item.dataset.item!, remove, opener: button }
        const value = item.querySelector('[data-text]')!.textContent ?? ''
        get('prep-title').textContent = remove ? '메모를 삭제할까요?' : '메모 수정'
        get('prep-quote').textContent = remove ? value : ''
        get('prep-confirm').textContent = remove ? '삭제' : '저장'
        text.hidden = text.disabled = remove
        text.value = remove ? '' : value
        text.setAttribute('aria-label', '메모')
        text.maxLength = 500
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
    const { view, id, remove } = edit
    if (!remove && text.value.trim() === edit.opener.closest('[data-item]')?.querySelector('[data-text]')?.textContent) {
      closeEdit()
      return
    }
    void commit(view, data => {
      if (remove) removeMemo(data, view.task, id)
      else saveMemo(data, view.task, text.value, id)
    }, closeEdit)
  }
  for (const button of filters) button.onclick = () => { selected = button.dataset.filter!; filterList() }
  for (const button of panel.querySelectorAll<HTMLButtonElement>('[data-jump]')) {
    button.onclick = () => openTask(button.dataset.jump!, button.dataset.id)
  }
}
