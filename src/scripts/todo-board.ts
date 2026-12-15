import { wedding } from '../data/wedding'
import { tasks } from '../data/preparation'
import {
  checkTodo, describe, removeTodo, saveTodo, setTodoResult, setTodoSchedule, deadlineStatus, seoulNow, dueText,
  groupReviews, orderedTodos, setTodoOrder, setTodoLink,
  removeMemo, hasResult, setResultImages, resultField, setField, type PrepMemo, type PrepTodo, type Preparation, type timeline,
} from '../lib/preparation'
import { validatePhoto } from '../lib/admin-documents'
import type { ResultPhotos } from './admin-documents'
import { setupTodoOrder } from './todo-order'

type Change = (data: Preparation) => void | Promise<void>
type Context = {
  list: HTMLElement
  add: HTMLButtonElement
  order: HTMLButtonElement
  error: HTMLElement
  scope?: string
}
type Entry = ReturnType<typeof timeline>[number]
const reviewsTitle = '웨딩홀 후기 쓰기'
type Draft = {
  value: string
  original: string
  answer: string
  originalAnswer: string
  images: (string | File)[]
  originalImages: string[]
  error: string
}
const sameImages = (a: Draft['images'], b: string[]) => a.length === b.length && a.every((path, i) => path === b[i])
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById('todo-' + id) as T
const clone = (name: string) => get<HTMLTemplateElement>(name).content.firstElementChild!.cloneNode(true) as HTMLElement
type Clock = ReturnType<typeof seoulNow>

// The short label is shared with the two deadline shortcuts on 결혼 준비.
export function deadlineLabel(todo: PrepTodo, now: Clock, active = true) {
  const state = deadlineStatus(todo, now)
  if (!todo.date) return {
    label: todo.when ? '권장 · ' + todo.when : '마감일 설정',
    detail: '', urgent: false,
  }
  const date = (todo.date.slice(0, 4) === now.date.slice(0, 4) ? todo.date.slice(5) : todo.date.slice(2)).replaceAll('-', '.')
  const label = [date, todo.time].filter(Boolean).join(' ') + '까지'
  const detail = !active ? '' : state === 'overdue' ? '기한 지남' : dueText(todo.date, now.date)
  return { label, detail, urgent: active && (state === 'overdue' || state === 'today') }
}

function deadlineGroup(todo: PrepTodo, now: Clock, open: boolean) {
  if (!todo.date) return { key: 'undated', title: '마감일 미정' }
  const state = deadlineStatus(todo, now)
  if (open && state === 'overdue') return { key: state, title: '기한 지남' }
  if (open && state === 'today') return { key: state, title: '오늘 마감' }
  const key = todo.date.slice(0, 7)
  return { key, title: key.slice(0, 4) + '년 ' + Number(key.slice(5)) + '월 마감' }
}

export function todoText(todo: PrepTodo, data: Preparation) {
  return todo.builtin && !todo.edited ? describe(todo.text, data, wedding.venue) : todo.text
}

export function setupTodoBoard(commit: (action: Change) => Promise<boolean>, openPrep: (id: string, todoId?: string) => void, photos: ResultPhotos) {
  const panel = get('panel')
  const list = get('list')
  const add = get<HTMLButtonElement>('add')
  const filters = panel.querySelectorAll<HTMLButtonElement>('[data-show]')
  const category = get<HTMLSelectElement>('category')
  const orderEditor = setupTodoOrder()
  const sort = get<HTMLButtonElement>('sort')
  let byDeadline = false
  const dialog = get<HTMLDialogElement>('editor')
  const form = dialog.querySelector('form')!
  const fields = form.querySelector('fieldset')!
  const task = get<HTMLSelectElement>('task')
  const related = get<HTMLSelectElement>('related')
  const text = get<HTMLInputElement>('text')
  const date = get<HTMLInputElement>('date')
  const time = get<HTMLInputElement>('time')
  const clearDate = get<HTMLButtonElement>('clear-date')
  const cancel = get<HTMLButtonElement>('cancel')
  const submit = get<HTMLButtonElement>('save')
  const keepNote = get<HTMLInputElement>('keep-note')
  let fromNote: PrepMemo | undefined
  const board: Context = { list, add, order: get<HTMLButtonElement>('order'), error: get('failure') }
  const groups = tasks.map(group => {
    const root = document.querySelector<HTMLElement>('[data-inline="' + group.id + '"]')!
    const section: Context & { scope: string } = {
      list: root.querySelector('[data-inline-list]')!,
      add: root.querySelector('[data-inline-add]')!,
      order: root.querySelector('[data-inline-order]')!,
      error: root.querySelector('[data-inline-error]')!,
      scope: group.id,
    }
    section.order.onclick = () => editOrder(section, groupReviews(entries.filter(e => e.task.id === section.scope)))
    section.add.onclick = () => openEditor(section)
    return {
      section, empty: root.querySelector<HTMLElement>('[data-inline-empty]')!,
      connections: root.querySelector<HTMLElement>('[data-connections]')!,
    }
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
      revealReview(row)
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
    add.disabled = board.order.disabled = sort.disabled = cancel.disabled = submit.disabled = record.disabled = value
    fields.disabled = value || deleting
    for (const button of panel.querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLFieldSetElement>(
      '[data-step], [data-edit], [data-delete], [data-review-order], [data-result-toggle], [data-result-form] fieldset, .timing',
    )) button.disabled = value
  }

  function editOrder(context: Context, items: Entry[][], reviewsOnly = false) {
    const data = saved
    if (!data || busy || items.length < 2) return
    // A collapsed group moves as one row. Within it, each step is separately movable.
    const ids = new Map(items.map(group => [group[0].todo.id, group.map(entry => entry.todo.id)]))
    const rows = items.map(group => {
      const { task, todo } = group[0]
      const due = todo.date ? [todo.date, todo.time].filter(Boolean).join(' ') + '까지' : ''
      return {
        id: todo.id,
        title: group.length > 1 ? reviewsTitle : todoText(todo, data),
        detail: group.length > 1 ? group.length + '개 항목' :
          [!context.scope && !reviewsOnly && task.title, due].filter(Boolean).join(' · '),
      }
    })
    orderEditor.open(rows, async keys => {
      const ok = await commit(draft => setTodoOrder(draft, keys.flatMap(key => ids.get(key)!)))
      if (ok && byDeadline) {
        byDeadline = false
        paintBoard()
      }
      return ok
    }, reviewsOnly ? '후기 순서 편집' : '할 일 순서 편집')
  }

  function revealReview(row?: HTMLElement) {
    const details = row?.closest<HTMLDetailsElement>('details[data-reviews]')
    if (details) details.open = true
  }

  function makeItem(group: Entry[], data: Preparation, now: Clock, context: Context, expanded: boolean) {
    if (group.length === 1) return makeRow(group[0], data, now, context)
    const item = clone('reviews')
    const details = item.querySelector('details')!
    details.open = expanded || group.some(e => drafts.has(e.todo.id))
    const remaining = group.filter(e => !e.todo.checked).length
    const count = remaining === group.length ? remaining + '개' : remaining ? remaining + '개 남음' : group.length + '개 완료'
    const next = agenda.find(e => group.includes(e) && !e.todo.checked && e.todo.date)
    const due = next && deadlineLabel(next.todo, now)
    const summary = details.querySelector('small')!
    summary.toggleAttribute('data-urgent', !!due?.urgent)
    summary.textContent = count
    if (due) {
      const date = document.createElement('time')
      date.textContent = due.label
      date.dateTime = [next.todo.date, next.todo.time].filter(Boolean).join('T')
      summary.append(date)
    }
    details.querySelector('ul')!.append(...group.map(entry => makeRow(entry, data, now, context)))
    details.querySelector<HTMLButtonElement>('[data-review-order]')!.onclick =
      () => editOrder(context, group.map(entry => [entry]), true)
    return item
  }

  function makeRow(entry: Entry, data: Preparation, now: Clock, context = board) {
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
      if (ok && context === board && filter === 'open' && checked && !hasResult(todo)) justCompleted(todo.id)
      if (document.activeElement === document.body) focusRow(context, todo.id, index, '[data-step]')
    }
    const link = item.querySelector<HTMLButtonElement>('[data-link]')!
    link.querySelector('span')!.textContent = task.title + (skipped ? ' · 생략' : '')
    link.setAttribute('aria-label', task.title + ' 준비 정보 열기')
    link.onclick = () => openPrep(task.id, todo.id)
    const target = todo.related ?? (todo.resultField?.section === 'route' && task.id !== 'route' ? tasks.find(t => t.id === 'route') : undefined)
    if (target) {
      const jump = item.querySelector<HTMLButtonElement>('[data-related-task]')!
      jump.hidden = false
      jump.dataset.relatedTask = target.id
      jump.querySelector('span')!.textContent = target.title
      jump.setAttribute('aria-label', target.title + ' 준비 정보 열기')
      jump.onclick = () => openPrep(target.id)
    }
    const timing = item.querySelector<HTMLButtonElement>('.timing')!
    const { label, detail, urgent } = deadlineLabel(todo, now, !todo.checked && !skipped)
    timing.toggleAttribute('data-urgent', urgent)
    timing.toggleAttribute('data-due', !!todo.date)
    timing.querySelector('[data-when]')!.textContent = label
    timing.querySelector('small')!.textContent = detail
    const edit = item.querySelector<HTMLButtonElement>('[data-edit]')!
    const remove = item.querySelector<HTMLButtonElement>('[data-delete]')!
    edit.setAttribute('aria-label', title + ' 수정 · ' + [...timing.children].map(el => el.textContent).join(' '))
    remove.setAttribute('aria-label', title + ' 삭제')
    if (context.scope) {
      item.classList.add('inline')
      link.remove()
    }
    timing.setAttribute('aria-label', [title, todo.date ? '마감 변경' : '마감일 설정', label, detail].filter(Boolean).join(' · '))
    timing.onclick = () => openEditor(context, entry, false, undefined, true)
    edit.onclick = () => openEditor(context, entry)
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
    const paths = todo.resultImages ?? []
    const label = hasResult(todo) ? '결과 수정' : '결과 기록'
    const answer = todo.resultField?.value ?? ''
    const answerText = box.querySelector<HTMLElement>('[data-result-answer]')!
    // A field edit may reach this draft from a different preparation form.
    if (draft && draft.answer === draft.originalAnswer) draft.answer = draft.originalAnswer = answer
    const changed = draft && (draft.original !== result || !sameImages(draft.originalImages, paths) || draft.originalAnswer !== answer)
    answerText.hidden = !answer || (!!draft && !changed)
    answerText.textContent = answer ? todo.resultField!.label + ' · ' + answer : ''
    box.querySelector('form')?.remove()
    box.id = (context === board ? 'timeline-' : 'prep-') + id
    box.hidden = !draft && !hasResult(todo)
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
        drafts.set(id, {
          value: result, original: result, answer, originalAnswer: answer,
          images: [...paths], originalImages: paths, error: '',
        })
        refreshResult(id)
      }
      box.querySelector('textarea')!.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    }
    // Fetch the private original only when requested, even on a long list of results.
    const images = box.querySelector<HTMLElement>('[data-result-images]')!
    images.replaceChildren(...(draft?.images ?? paths).map((image, index) => {
      const chip = clone('photo')
      const preview = chip.querySelector<HTMLButtonElement>('[data-result-preview]')!
      const remove = chip.querySelector<HTMLButtonElement>('[data-result-remove]')!
      const name = '사진 ' + (index + 1)
      preview.querySelector('span')!.textContent = name
      preview.setAttribute('aria-label', title + ' ' + name + ' 보기')
      preview.onclick = () => photos.open(image)
      if (draft) {
        remove.hidden = false
        remove.setAttribute('aria-label', name + ' 첨부 해제')
        remove.onclick = () => {
          if (busy) return
          draft.images.splice(index, 1)
          draft.error = ''
          refreshResult(id)
          box.querySelector<HTMLButtonElement>('[data-result-add]')!.focus({ preventScroll: true })
        }
      }
      return chip
    }))
    if (!draft) return
    const editor = clone('result') as HTMLFormElement
    const input = editor.querySelector('textarea')!
    input.setAttribute('aria-label', title + ' 결과')
    input.value = draft.value
    box.append(editor)
    const files = editor.querySelector<HTMLInputElement>('[data-result-files]')!
    const addImage = editor.querySelector<HTMLButtonElement>('[data-result-add]')!
    const hint = editor.querySelector<HTMLElement>('[data-result-hint]')!
    if (paths.some(path => !draft.images.includes(path))) hint.textContent = '첨부를 빼도 원본은 할 일의 첨부파일에 남아요.'
    addImage.onclick = () => files.click()
    files.onchange = () => {
      const selected = Array.from(files.files ?? [])
      files.value = ''
      if (busy || !selected.length) return
      try {
        selected.forEach(validatePhoto)
        draft.images.push(...selected)
        draft.error = ''
      } catch (error) {
        draft.error = error instanceof Error ? error.message : '사진을 첨부하지 못했어요.'
      }
      refreshResult(id)
      box.querySelector<HTMLButtonElement>('[data-result-add]')!.focus({ preventScroll: true })
    }
    const warning = changed ? '저장된 결과가 바뀌었어요. 확인 후 저장하면 작성 중인 내용으로 바뀌어요.' : ''
    editor.querySelector<HTMLElement>('[data-result-error]')!.textContent = draft.error || warning
    const field = editor.querySelector<HTMLInputElement>('[data-result-field]')!
    if (todo.resultField) {
      field.closest<HTMLElement>('.answer')!.hidden = false
      field.previousElementSibling!.textContent = todo.resultField.label
      const section = tasks.find(t => t.id === todo.resultField!.section)!
      editor.querySelector('[data-result-target]')!.textContent = section.title + '에 반영돼요.'
      field.disabled = false
      field.type = todo.resultField.type
      field.value = draft.answer
    }
    field.oninput = input.oninput = () => {
      draft.value = input.value
      draft.answer = field.value
      draft.error = ''
      // Keep the other view in sync without replacing the focused textarea.
      for (const item of resultRows(id)) {
        const other = item.querySelector<HTMLTextAreaElement>('[data-result-input]')
        if (!other) continue
        if (other !== input) {
          other.value = draft.value
          item.querySelector<HTMLInputElement>('[data-result-field]')!.value = draft.answer
        }
        item.querySelector<HTMLElement>('[data-result-error]')!.textContent = warning
        updateResultButtons(item, todo, draft)
      }
    }
    updateResultButtons(row, todo, draft)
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
      if (!text && !draft.answer.trim() && !draft.images.length && (!hasResult(todo) || done)) return
      const index = position(context, id)
      try {
        if (text !== result || draft.answer.trim() !== answer || !sameImages(draft.images, paths) || done) {
          const ok = await commit(async data => {
            setTodoResult(data, task, id, text)
            const link = resultField(id)
            if (link && draft.answer.trim() !== answer) setField(data, link.task, link.field.key, draft.answer)
            // Replace each staged file with its private key once. If a later
            // upload or the revision check fails, retry won't duplicate files.
            const uploaded: string[] = []
            for (const [i, image] of draft.images.entries()) {
              if (typeof image !== 'string') hint.textContent = '사진 저장 중… ' + (i + 1) + ' / ' + draft.images.length
              const path = typeof image === 'string' ? image : await photos.upload(image)
              draft.images[i] = path
              uploaded.push(path)
            }
            setResultImages(data, task, id, uploaded)
            if (done) checkTodo(data, task, id, true)
          })
          if (!ok) return
        }
        drafts.delete(id)
        refreshResult(id)
        focusRow(context, id, index, '[data-result-toggle]')
      } catch (err) {
        draft.error = err instanceof Error ? err.message : '결과를 저장하지 못했어요.'
        if (draft.images.some(image => typeof image === 'string' && !paths.includes(image))) {
          draft.error += ' 업로드한 사진은 할 일의 첨부파일에 보관했어요.'
        }
        refreshResult(id)
        focusRow(context, id, index, '[data-result-input]')
      }
    }
  }

  function updateResultButtons(row: HTMLElement, todo: PrepTodo, draft: Draft) {
    const save = row.querySelector<HTMLButtonElement>('[data-result-save]')!
    const complete = row.querySelector<HTMLButtonElement>('[data-result-done]')!
    const empty = !draft.value.trim() && !draft.answer.trim() && !draft.images.length
    save.disabled = empty && !hasResult(todo)
    save.textContent = empty && hasResult(todo) ? '결과 지우기' : '저장'
    complete.hidden = todo.checked || (empty && hasResult(todo))
    complete.disabled = empty
  }

  // Shortcuts read the live record and open its editor in the owning
  // category. Never add a second checkbox or count it in another summary.
  function connection({ task, todo, skipped }: Entry, data: Preparation, now: Clock) {
    const row = clone('connection')
    const button = row.querySelector<HTMLButtonElement>('[data-related-todo]')!
    button.dataset.relatedTodo = todo.id
    const due = todo.date && deadlineLabel(todo, now).label
    const status = skipped ? '생략' : todo.checked ? '완료' : due || '진행 중'
    button.querySelector('[data-owner]')!.textContent = task.title + ' · ' + status
    button.querySelector('.subject')!.textContent = todoText(todo, data)
    const result = button.querySelector<HTMLElement>('[data-answer]')!
    result.textContent = [
      todo.resultField?.value && todo.resultField.label + ' ' + todo.resultField.value,
      todo.resultImages?.length && '사진 ' + todo.resultImages.length + '장',
      todo.result,
    ].filter(Boolean).join(' · ')
    result.hidden = !result.textContent
    button.onclick = () => openPrep(task.id, todo.id)
    return row
  }

  // Use the same entries, ordering, editor and revision for both views. Filters only
  // affect the timeline. A preparation checklist always includes completed items.
  let agenda: Entry[] = []
  let entries: Entry[] = []
  function paint(data: Preparation | null, chronological: Entry[], reload = false) {
    sizes.disconnect()
    saved = data
    agenda = data ? chronological : []
    entries = data ? orderedTodos(data, agenda) : []
    for (const [id, draft] of drafts) {
      if (reload) draft.error = ''
      if (!entries.some(e => e.todo.id === id)) drafts.delete(id)
    }
    const now = seoulNow()
    for (const { section, empty, connections } of groups) {
      const items = groupReviews(entries.filter(e => e.task.id === section.scope))
      if (section.scope === 'route') section.list.closest('fieldset')!.hidden = !items.length
      const expanded = !!section.list.querySelector('[data-reviews][open]')
      section.order.hidden = items.length < 2
      section.list.replaceChildren(...(data ? items.map(group => makeItem(group, data, now, section, expanded)) : []))
      const links = entries.filter(e => e.todo.related?.id === section.scope && !e.skipped)
      connections.replaceChildren(...(data ? links.map(entry => connection(entry, data, now)) : []))
      connections.parentElement!.hidden = !links.length
      empty.hidden = !!items.length || !!links.length || !data
      section.error.textContent = ''
    }
    paintBoard()
  }

  function paintBoard() {
    dismissRecent()
    const data = saved
    filters.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === filter)))
    for (const value of list.querySelectorAll('[data-result-value]')) sizes.unobserve(value)
    const expanded = !!list.querySelector('[data-reviews][open]')
    list.replaceChildren()
    get('empty').hidden = board.order.hidden = sort.hidden = true
    get('count').textContent = ''
    if (!data) {
      board.order.onclick = null
      return
    }
    const now = seoulNow()
    const manual = !!data.todoOrder?.length && !byDeadline
    const visible = (manual ? entries : agenda).filter(e => !category.value || category.value === e.task.id)
      .filter(e => filter === 'all' || (filter === 'recorded' ? hasResult(e.todo) :
        filter === 'done' ? e.todo.checked : !e.todo.checked && !e.skipped))
    get('count').textContent = visible.length + '개'
    get('empty').hidden = visible.length > 0
    get('empty').textContent = filter === 'done' ? '아직 완료한 일이 없어요.' :
      filter === 'recorded' ? '할 일에 결과를 기록하면 여기에 모여요.' :
      filter === 'open' ? '남은 할 일이 없어요.' : '등록된 할 일이 없어요.'
    const items = groupReviews(visible)
    board.order.hidden = items.length < 2
    board.order.onclick = () => editOrder(board, items)
    sort.hidden = !data.todoOrder?.length || visible.length < 2
    sort.textContent = manual ? '마감일순 보기' : '내 순서 보기'
    const months = new Map<string, HTMLElement>()
    for (const group of items) {
      const { key, title } = manual ? { key: 'manual', title: '내 순서' } : deadlineGroup(group[0].todo, now, filter === 'open')
      let section = months.get(key)
      if (!section) {
        section = clone('month')
        section.dataset.group = key
        section.querySelector('h3 span')!.textContent = title
        months.set(key, section)
      }
      section.querySelector('ul')!.append(makeItem(group, data, now, board, expanded))
    }
    for (const section of months.values()) {
      section.querySelector('h3 small')!.textContent = section.querySelectorAll('[data-todo]').length + '개'
      list.append(section)
    }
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
    revealReview(target)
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
    get('hint').textContent = date.value
      ? time.value ? '한국 시간 기준이에요.' : '시간을 비우면 한국 시간으로 당일 밤 11시 59분까지예요.'
      : hint ? '마감일 미정 (권장 시기 ' + hint + ')' : '언제까지 끝내야 하나요? 정해지지 않았다면 비워 두세요.'
    clearDate.textContent = date.value ? '마감 해제' : '권장 시기 삭제'
    clearDate.hidden = !date.value && !hint
    if (!date.value) time.value = ''
    time.disabled = !date.value
  }

  function fromMemo(scope: string, memo: PrepMemo) {
    const group = groups.find(g => g.section.scope === scope)
    if (group) openEditor(group.section, undefined, false, memo)
  }

  function syncRelated(previous?: string) {
    // Moving to the linked category swaps the two sides of that connection.
    if (related.value === task.value) related.value = previous && previous !== 'route' ? previous : ''
    for (const option of related.options) option.disabled = option.value === task.value
    task.dataset.previous = task.value
  }
  task.onchange = () => syncRelated(task.dataset.previous)

  function openEditor(context: Context, entry?: Entry, remove = false, memo?: PrepMemo, focusDate = false) {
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
    related.value = entry?.todo.related?.id ?? ''
    syncRelated()
    text.value = entry ? todoText(entry.todo, saved) : memo?.text.replace(/\s+/g, ' ').slice(0, text.maxLength) ?? ''
    date.value = entry?.todo.date ?? ''
    time.value = entry?.todo.time ?? ''
    scheduleHint()
    fields.disabled = fields.hidden = remove
    get('quote').hidden = !remove
    const note = entry && drafts.get(entry.todo.id)
    const quote = get('quote')
    quote.textContent = ''
    if (remove && entry) {
      const hasRecord = hasResult(entry.todo) || note?.value || note?.images.length
      quote.textContent = text.value + '\n\n' + (hasRecord ? '할 일과 결과 기록을 ' : '할 일을 ') + '목록에서 지우면 되돌릴 수 없어요.'
      if (entry.todo.resultField?.value) quote.textContent += ' 준비 항목에 저장한 정보는 유지돼요.'
      if (entry.todo.resultImages?.length) quote.textContent += ' 사진 원본은 할 일의 첨부파일에 남아요.'
    }
    submit.textContent = remove ? '삭제' : entry || memo ? '저장' : '추가'
    dialog.showModal()
    if (remove) cancel.focus()
    else if (focusDate) date.focus()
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
  time.oninput = scheduleHint
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-due-days]')) {
    button.onclick = () => {
      date.valueAsNumber = Date.parse(seoulNow().date) + Number(button.dataset.dueDays) * 86400000
      scheduleHint()
    }
  }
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
    const previous = editing?.task ?? group
    const moved = editing ? previous !== group : context.scope && context.scope !== group.id
    const ok = await save(draft => {
      if (deleting) return removeTodo(draft, previous, id)
      // A date-only edit must not turn a dynamic venue/studio name into fixed text.
      if (!old || text.value.trim() !== original) id = saveTodo(draft, previous, text.value, old?.id)
      if (date.value || old?.date || cleared) setTodoSchedule(draft, previous, id, date.value, time.value)
      setTodoLink(draft, id, group.id, related.value)
      if (fromNote && !keepNote.checked) removeMemo(draft, tasks.find(t => t.id === context.scope)!, fromNote.id)
    }, context)
    if (!ok) return
    close()
    if (context.scope && moved && !deleting) openPrep(group.id, id)
    else if (context === board && (!old || moved) && position(context, id) < 0) show(category.value ? group.id : '', id)
    else focusRow(context, id, index, '[data-edit]', !deleting && (!old || position(context, id) !== index))
  }
  add.onclick = () => openEditor(board)
  filters.forEach(b => { b.onclick = () => { filter = b.dataset.show!; paintBoard() } })
  category.onchange = paintBoard
  sort.onclick = () => { byDeadline = !byDeadline; paintBoard() }
  function clear() {
    orderEditor.clear()
    byDeadline = false
    close()
    category.value = ''
    filter = 'open'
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
  const hasDraftPhoto = (path: string) => [...drafts.values()].some(draft => draft.images.includes(path))
  return { paint, clear, setBusy, fromMemo, showOpen, hasDraftPhoto }
}
