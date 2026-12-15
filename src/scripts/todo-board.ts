import { wedding } from '../data/wedding'
import { tasks } from '../data/preparation'
import {
  checkTodo, describe, progress, removeTodo, restoreTodos, saveTodo, setTodoResult, setTodoSchedule, todoMonth,
  removeMemo, type PrepMemo, type PrepTodo, type Preparation, type timeline,
} from '../lib/preparation'

type Change = (data: Preparation) => void
type Context = {
  list: HTMLElement
  add: HTMLButtonElement
  error: HTMLElement
  scope?: string
}
type Entry = ReturnType<typeof timeline>[number]
type Draft = { value: string; original: string; error: string }
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById('todo-' + id) as T
const clone = (name: string) => get<HTMLTemplateElement>(name).content.firstElementChild!.cloneNode(true) as HTMLElement
const day = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', weekday: 'short', timeZone: 'Asia/Seoul' })
const seoul = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' })

export function todoText(todo: PrepTodo, data: Preparation) {
  return todo.builtin && !todo.edited ? describe(todo.text, data, wedding.venue) : todo.text
}

export function setupTodoBoard(commit: (action: Change) => Promise<boolean>, openPrep: (id: string) => void) {
  const panel = get('panel')
  const list = get('list')
  const add = get<HTMLButtonElement>('add')
  const filters = panel.querySelectorAll<HTMLButtonElement>('[data-show]')
  const category = get<HTMLSelectElement>('category')
  const removed = get<HTMLDetailsElement>('removed')
  const recover = removed.querySelector('div')!
  const dialog = get<HTMLDialogElement>('editor')
  const form = dialog.querySelector('form')!
  const fields = form.querySelector('fieldset')!
  const task = get<HTMLSelectElement>('task')
  const text = get<HTMLInputElement>('text')
  const date = get<HTMLInputElement>('date')
  const time = get<HTMLInputElement>('time')
  const clearDate = get<HTMLButtonElement>('clear-date')
  const cancel = get<HTMLButtonElement>('cancel')
  const submit = get<HTMLButtonElement>('save')
  const keepNote = get<HTMLInputElement>('keep-note')
  let fromNote: PrepMemo | undefined
  const board: Context = { list, add, error: get('failure') }
  const groups = tasks.map(group => {
    const root = document.querySelector<HTMLElement>('[data-inline="' + group.id + '"]')!
    const section: Context & { scope: string } = {
      list: root.querySelector('[data-inline-list]')!,
      add: root.querySelector('[data-inline-add]')!,
      error: root.querySelector('[data-inline-error]')!,
      scope: group.id,
    }
    const restore = root.querySelector<HTMLButtonElement>('[data-inline-recover]')!
    section.add.onclick = () => openEditor(section)
    restore.onclick = async () => {
      if (await save(draft => restoreTodos(draft, group), section)) section.add.focus({ preventScroll: true })
    }
    return { section, restore, empty: root.querySelector<HTMLElement>('[data-inline-empty]')! }
  })
  let origin = board
  let saved: Preparation | null = null
  let filter = 'open'
  let editing: Entry | undefined
  let deleting = false
  let cleared = false
  let busy = true
  // Drafts live only for this signed-in session. Switching tabs or saving an
  // unrelated task rebuilds the rows but must not discard a half-written result.
  const drafts = new Map<string, Draft>()
  // Measure once the row is actually visible (including newly opened details).
  const sizes = new ResizeObserver(changes => {
    for (const { target } of changes) {
      if (!target.clientHeight || target.classList.contains('expanded')) continue
      const more = target.nextElementSibling as HTMLButtonElement
      more.hidden = target.scrollHeight <= target.clientHeight + 1
    }
  })
  const recent = get('recent')
  const record = get<HTMLButtonElement>('record')
  let recentTimer = 0

  function dismissRecent() {
    window.clearTimeout(recentTimer)
    recent.hidden = true
    record.onclick = null
  }
  get('dismiss').onclick = dismissRecent

  // A check in "remaining" removes the row immediately. Let the couple still
  // record the answer without hunting for the task in the completed list.
  function justCompleted(id: string) {
    dismissRecent()
    recent.hidden = false
    record.onclick = () => {
      dismissRecent()
      filter = 'done'
      paintBoard()
      const row = rows(board).find(el => el.dataset.todo === id)
      const input = row?.querySelector<HTMLTextAreaElement>('[data-result-input]')
      if (input) input.focus()
      else row?.querySelector<HTMLButtonElement>('[data-result-toggle]')?.click()
    }
    recentTimer = window.setTimeout(() => {
      if (!recent.matches(':focus-within')) dismissRecent()
    }, 8500)
  }

  function setBusy(value: boolean) {
    busy = value
    add.disabled = cancel.disabled = submit.disabled = record.disabled = value
    fields.disabled = value || deleting
    for (const button of panel.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLFieldSetElement>(
      '[data-step], [data-edit], [data-delete], [data-recover], [data-result-toggle], [data-result-form] fieldset, .timing',
    )) button.disabled = value
  }

  function makeRow(entry: Entry, data: Preparation, today: string, context = board) {
    const { todo, task, skipped } = entry
    const item = clone('entry')
    item.dataset.todo = todo.id
    const title = todoText(todo, data)
    item.querySelector('[data-text]')!.textContent = title
    const step = item.querySelector('input')!
    step.dataset.step = todo.id
    step.checked = todo.checked
    step.onchange = async () => {
      const checked = step.checked
      const index = position(context, todo.id)
      const ok = await save(draft => checkTodo(draft, task, todo.id, checked), context)
      if (ok && context === board && filter === 'open' && checked && !todo.result) justCompleted(todo.id)
      if (document.activeElement === document.body) focusRow(context, todo.id, index, '[data-step]')
    }
    const link = item.querySelector<HTMLButtonElement>('[data-link]')!
    link.querySelector('span')!.textContent = task.title + (skipped ? ' · 생략' : '')
    link.setAttribute('aria-label', task.title + ' 준비 정보 열기')
    link.onclick = () => openPrep(task.id)
    const timing = item.querySelector<HTMLButtonElement>('.timing')!
    const urgent = !!todo.date && todo.date <= today && !todo.checked && !skipped
    timing.toggleAttribute('data-urgent', urgent)
    timing.querySelector('[data-when]')!.textContent = todo.date ? day.format(Date.parse(todo.date)) : todo.when || '날짜 미정'
    timing.querySelector('small')!.textContent = [todo.time, urgent ? (todo.date === today ? '오늘' : '기한 지남') : ''].filter(Boolean).join(' · ')
    const edit = item.querySelector<HTMLButtonElement>('[data-edit]')!
    const remove = item.querySelector<HTMLButtonElement>('[data-delete]')!
    edit.setAttribute('aria-label', title + ' 수정 · ' + [...timing.children].map(el => el.textContent).join(' '))
    remove.setAttribute('aria-label', title + ' 삭제')
    if (context.scope) {
      item.classList.add('inline')
      link.remove()
      if (!todo.when && !todo.date) timing.remove()
    }
    timing.setAttribute('aria-label', title + ' 일정 수정 · ' + timing.textContent)
    timing.onclick = edit.onclick = () => openEditor(context, entry)
    remove.onclick = () => openEditor(context, entry, true)
    renderResult(item, entry, context, title)
    return item
  }

  function resultRows(id: string) {
    return document.querySelectorAll<HTMLElement>('[data-todo="' + CSS.escape(id) + '"]')
  }

  function refreshResult(id: string) {
    const entry = entries.find(e => e.todo.id === id)
    if (!entry || !saved) return
    for (const row of resultRows(id)) {
      const context = panel.contains(row) ? board : groups.find(g => g.section.scope === entry.task.id)!.section
      renderResult(row, entry, context, todoText(entry.todo, saved))
    }
  }

  function renderResult(row: HTMLElement, { task, todo }: Entry, context: Context, title: string) {
    const id = todo.id
    const draft = drafts.get(id)
    const toggle = row.querySelector<HTMLButtonElement>('[data-result-toggle]')!
    const box = row.querySelector<HTMLElement>('.result')!
    const value = box.querySelector<HTMLElement>('[data-result-value]')!
    const more = box.querySelector<HTMLButtonElement>('[data-result-more]')!
    const result = todo.result ?? ''
    const label = result ? '결과 수정' : '결과 기록'
    const changed = draft && draft.original !== result
    box.querySelector('form')?.remove()
    box.id = (context === board ? 'timeline-' : 'prep-') + id
    box.hidden = !draft && !result
    value.textContent = result
    value.hidden = !result || (!!draft && !changed)
    value.id = box.id + '-value'
    sizes.unobserve(value)
    more.hidden = true
    more.setAttribute('aria-controls', value.id)
    function expand(open: boolean) {
      value.classList.toggle('expanded', open)
      more.setAttribute('aria-expanded', String(open))
      more.querySelector('span')!.textContent = open ? '접기' : '더 보기'
    }
    expand(false)
    more.onclick = () => expand(!value.classList.contains('expanded'))
    if (!value.hidden) sizes.observe(value)
    toggle.querySelector('span')!.textContent = draft ? '기록 중' : label
    toggle.setAttribute('aria-label', title + ' ' + label)
    toggle.setAttribute('aria-controls', box.id)
    toggle.setAttribute('aria-expanded', String(!!draft))
    toggle.onclick = () => {
      if (busy) return
      if (!draft) {
        drafts.set(id, { value: result, original: result, error: '' })
        refreshResult(id)
      }
      box.querySelector('textarea')!.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    }
    if (!draft) return
    const editor = clone('result') as HTMLFormElement
    const input = editor.querySelector('textarea')!
    input.setAttribute('aria-label', title + ' 결과')
    input.value = draft.value
    box.append(editor)
    const warning = changed ? '저장된 결과가 바뀌었어요. 확인 후 저장하면 작성 중인 내용으로 바뀌어요.' : ''
    editor.querySelector<HTMLElement>('[data-result-error]')!.textContent = draft.error || warning
    input.oninput = () => {
      draft.value = input.value
      draft.error = ''
      // Keep the other view in sync without replacing the focused textarea.
      for (const item of resultRows(id)) {
        const other = item.querySelector<HTMLTextAreaElement>('[data-result-input]')
        if (!other) continue
        if (other !== input) other.value = draft.value
        item.querySelector<HTMLElement>('[data-result-error]')!.textContent = warning
        updateResultButtons(item, todo, draft.value)
      }
    }
    updateResultButtons(row, todo, draft.value)
    const cancel = editor.querySelector<HTMLButtonElement>('[data-result-cancel]')!
    cancel.onclick = () => {
      drafts.delete(id)
      refreshResult(id)
      toggle.focus({ preventScroll: true })
    }
    input.onkeydown = event => {
      if (event.isComposing || busy) return
      if (event.key === 'Escape') cancel.click()
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
        event.preventDefault()
        editor.querySelector<HTMLButtonElement>('[data-result-save]')!.click()
      }
    }
    editor.onsubmit = async event => {
      event.preventDefault()
      if (busy || !saved) return
      const done = event.submitter?.hasAttribute('data-result-done')
      const text = draft.value.trim()
      if (!text && (!result || done)) return
      const index = position(context, id)
      try {
        if (text !== result || done) {
          const ok = await commit(data => {
            setTodoResult(data, task, id, text)
            if (done) checkTodo(data, task, id, true)
          })
          if (!ok) return
        }
        drafts.delete(id)
        refreshResult(id)
        focusRow(context, id, index, '[data-result-toggle]')
      } catch (err) {
        draft.error = err instanceof Error ? err.message : '결과를 저장하지 못했어요.'
        refreshResult(id)
        focusRow(context, id, index, '[data-result-input]')
      }
    }
  }

  function updateResultButtons(row: HTMLElement, todo: PrepTodo, text: string) {
    const save = row.querySelector<HTMLButtonElement>('[data-result-save]')!
    const complete = row.querySelector<HTMLButtonElement>('[data-result-done]')!
    const empty = !text.trim()
    save.disabled = empty && !todo.result
    save.textContent = empty && todo.result ? '결과 지우기' : '저장'
    complete.hidden = todo.checked || !!(empty && todo.result)
    complete.disabled = empty
  }

  // Use the same entries, ordering, editor and revision for both views. Filters only
  // affect the timeline. A preparation checklist always includes completed items.
  let entries: Entry[] = []
  function paint(data: Preparation | null, agenda: Entry[], reload = false) {
    sizes.disconnect()
    saved = data
    entries = data ? agenda : []
    for (const [id, draft] of drafts) {
      if (reload) draft.error = ''
      if (!entries.some(e => e.todo.id === id)) drafts.delete(id)
    }
    const today = seoul.format(new Date())
    for (const { section, restore, empty } of groups) {
      const items = entries.filter(e => e.task.id === section.scope)
      section.list.replaceChildren(...(data ? items.map(e => makeRow(e, data, today, section)) : []))
      empty.hidden = !!items.length || !data
      restore.hidden = !data?.details?.[section.scope]?.removed?.length
      section.error.textContent = ''
    }
    paintBoard()
  }

  function paintBoard() {
    dismissRecent()
    const data = saved
    filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === filter)))
    for (const value of list.querySelectorAll('[data-result-value]')) sizes.unobserve(value)
    list.replaceChildren()
    recover.replaceChildren()
    removed.hidden = get('empty').hidden = true
    get('count').textContent = ''
    if (!data) return
    const today = seoul.format(new Date())
    const visible = entries.filter(e => !category.value || category.value === e.task.id)
      .filter(e => filter === 'all' || (filter === 'recorded' ? !!e.todo.result :
        filter === 'done' ? e.todo.checked : !e.todo.checked && !e.skipped))
    get('count').textContent = visible.length + '개'
    get('empty').hidden = visible.length > 0
    get('empty').textContent = filter === 'done' ? '아직 완료한 일이 없어요.' :
      filter === 'recorded' ? '할 일에 결과를 기록하면 여기에 모여요.' :
      filter === 'open' ? '남은 할 일이 없어요.' : '등록된 할 일이 없어요.'
    const months = new Map<string, HTMLElement>()
    for (const entry of visible) {
      const key = entry.todo.when === '지금' ? '지금' : todoMonth(entry.todo) || '날짜 미정'
      let section = months.get(key)
      if (!section) {
        section = clone('month')
        const [year, month] = key.split('-')
        section.querySelector('h3 span')!.textContent = month ? year + '년 ' + Number(month) + '월' : key
        months.set(key, section)
      }
      section.querySelector('ul')!.append(makeRow(entry, data, today))
    }
    for (const section of months.values()) {
      section.querySelector('h3 small')!.textContent = section.querySelector('ul')!.childElementCount + '개'
      list.append(section)
    }
    for (const { task, canRestore } of progress(data).items) {
      if (!canRestore || (category.value && category.value !== task.id)) continue
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.recover = task.id
      button.textContent = task.title + ' 복원'
      button.onclick = async () => {
        if (await save(draft => restoreTodos(draft, task))) show(category.value)
      }
      recover.append(button)
    }
    removed.hidden = !recover.childElementCount
    if (removed.hidden) removed.open = false
    setBusy(busy)
  }

  function rows(context: Context) {
    return [...context.list.querySelectorAll<HTMLElement>('[data-todo]')]
  }
  function position(context: Context, id: string) {
    return rows(context).findIndex(item => item.dataset.todo === id)
  }
  function focusRow(context: Context, id: string, index: number, selector: string, scroll = false) {
    if (!saved || dialog.open || !context.list.getClientRects().length) return
    const items = rows(context)
    const target = items.find(item => item.dataset.todo === id) ?? items[Math.min(index, items.length - 1)]
    const control = target?.querySelector<HTMLElement>(selector) ?? context.add
    control.focus({ preventScroll: true })
    if (scroll) target?.scrollIntoView({ block: 'center' })
  }

  function show(scope: string, id?: string) {
    category.value = scope
    filter = 'all'
    paintBoard()
    if (id) focusRow(board, id, 0, '[data-edit]', true)
    else category.focus({ preventScroll: true })
  }

  async function save(change: Change, context = board) {
    context.error.textContent = get('error').textContent = ''
    try {
      return await commit(change)
    } catch (error) {
      const feedback = dialog.open ? get('error') : context.error
      feedback.textContent = error instanceof Error ? error.message : '저장하지 못했어요.'
      return false
    }
  }

  function scheduleHint() {
    const hint = !cleared && editing?.todo.when
    get('hint').textContent = date.value ? '시간은 비워 둬도 돼요.' : hint ? '예정 시기 · ' + hint : '날짜를 비워 두면 미정으로 표시해요.'
    clearDate.hidden = !date.value && !hint
    if (!date.value) time.value = ''
    time.disabled = !date.value
  }

  function fromMemo(scope: string, memo: PrepMemo) {
    const group = groups.find(g => g.section.scope === scope)
    if (group) openEditor(group.section, undefined, false, memo)
  }

  function openEditor(context: Context, entry?: Entry, remove = false, memo?: PrepMemo) {
    if (!saved || busy) return
    origin = context
    editing = entry
    fromNote = memo
    get('keep').hidden = !memo
    keepNote.checked = !!memo && (memo.text.length > text.maxLength || memo.text.includes('\n'))
    deleting = remove
    cleared = false
    get('error').textContent = ''
    get('title').textContent = remove ? '할 일을 삭제할까요?' : entry ? '할 일 수정' : '할 일 추가'
    if (memo) get('title').textContent = '메모를 할 일로 옮기기'
    task.value = entry?.task.id || context.scope || category.value || tasks[0].id
    task.disabled = !!entry || !!context.scope
    text.value = entry ? todoText(entry.todo, saved) : memo?.text.replace(/\s+/g, ' ').slice(0, text.maxLength) ?? ''
    date.value = entry?.todo.date ?? ''
    time.value = entry?.todo.time ?? ''
    scheduleHint()
    fields.disabled = fields.hidden = remove
    get('quote').hidden = !remove
    const losesResult = entry && !entry.todo.builtin && (entry.todo.result || drafts.get(entry.todo.id)?.value)
    get('quote').textContent = remove ? text.value + (losesResult ? '\n결과 기록도 함께 삭제되며 복원할 수 없어요.' : '') : ''
    submit.textContent = remove ? '삭제' : entry || memo ? '저장' : '추가'
    dialog.showModal()
    if (remove) cancel.focus()
    else text.focus()
  }

  function close() {
    dialog.close()
    editing = undefined
    fromNote = undefined
    form.reset()
    get('quote').textContent = get('hint').textContent = get('error').textContent = ''
  }
  cancel.onclick = close
  dialog.oncancel = event => { event.preventDefault(); if (!busy) close() }
  date.oninput = () => { if (!date.value) cleared = true; scheduleHint() }
  clearDate.onclick = () => { date.value = ''; cleared = true; scheduleHint(); date.focus() }
  form.onsubmit = async event => {
    event.preventDefault()
    const group = tasks.find(t => t.id === task.value)
    if (!group || !saved || busy) return
    const old = editing?.todo
    const original = old && todoText(old, saved)
    let id = old?.id ?? ''
    const context = origin
    const index = position(context, id)
    const ok = await save(draft => {
      if (deleting) return removeTodo(draft, group, id)
      // A date-only edit must not turn a dynamic venue/studio name into fixed text.
      if (!old || text.value.trim() !== original) id = saveTodo(draft, group, text.value, old?.id)
      if (date.value || old?.date || cleared) setTodoSchedule(draft, group, id, date.value, time.value)
      if (fromNote && !keepNote.checked) removeMemo(draft, group, fromNote.id)
    }, context)
    if (!ok) return
    close()
    if (context === board && !old && position(context, id) < 0) show(category.value ? group.id : '', id)
    else focusRow(context, id, index, '[data-edit]', !deleting && (!old || position(context, id) !== index))
  }
  add.onclick = () => openEditor(board)
  filters.forEach(b => { b.onclick = () => { filter = b.dataset.show!; paintBoard() } })
  category.onchange = paintBoard
  function clear() {
    close()
    category.value = ''
    filter = 'open'
    removed.open = false
    get('failure').textContent = ''
    setBusy(true)
    paint(null, [])
  }
  function showOpen() {
    category.value = ''
    filter = 'open'
    paintBoard()
    filters[0].focus({ preventScroll: true })
  }
  return { paint, clear, setBusy, fromMemo, showOpen }
}
