import { tasks, type PrepTask } from '../data/preparation.ts'

export type PrepMemo = { id: string; text: string }
export type PrepTodo = PrepMemo & { when?: string; builtin: boolean; edited: boolean; checked: boolean }
type TaskDetails = {
  fields?: Record<string, string>
  todos?: PrepMemo[]
  edits?: Record<string, string>
  removed?: string[]
  memos?: PrepMemo[]
}

export type Preparation = {
  version: 1
  checked: string[]
  skipped: string[]
  notes: Record<string, string>
  studio: string
  guarantee: number | null
  // Original v1 snapshots only contain the properties above.
  details?: Record<string, TaskDetails>
}
export type PrepSnapshot = { revision: number; updated_at: string | null; prep: Preparation | null }

export function initialPrep(params = new URLSearchParams()): Preparation {
  const headcount = params.get('guarantee') ?? ''
  return {
    version: 1, checked: [], skipped: [], notes: {},
    studio: (params.get('studio') ?? '').trim().slice(0, 40),
    guarantee: /^\d{1,5}$/.test(headcount) ? Number(headcount) : null,
  }
}

export const stepKey = (task: PrepTask, step: string) => task.id + '.' + step

// Mutations are applied to a draft. Only publish it after a successful revision check.
function details(data: Preparation, task: PrepTask): TaskDetails {
  data.details ??= {}
  return data.details[task.id] ??= {}
}

export function fieldValue(data: Preparation, task: PrepTask, key: string) {
  if (task.id === 'studio' && key === 'studio') return data.studio
  if (task.id === 'guests' && key === 'guarantee') return data.guarantee?.toString() ?? ''
  return data.details?.[task.id]?.fields?.[key] ?? ''
}

export function setField(data: Preparation, task: PrepTask, key: string, value: string) {
  const field = task.fields.find(f => f.key === key)
  if (!field) throw new Error('준비 항목의 입력란을 확인해 주세요.')
  const text = value.trim()
  const max = key === 'studio' ? 40 : 200
  if (text.length > max) throw new Error(field.label + ' 입력란에 ' + max + '자 이내로 적어 주세요.')
  if (field.type === 'number' && text && (!/^\d+$/.test(text) || !Number.isSafeInteger(Number(text)))) {
    throw new Error(field.label + '에 0 이상의 정수를 입력해 주세요.')
  }
  if (field.type === 'date' && text && (!/^\d{4}-\d\d-\d\d$/.test(text) ||
    !Number.isFinite(Date.parse(text)) || new Date(text).toISOString().slice(0, 10) !== text)) {
    throw new Error(field.label + ' 입력란에 올바른 날짜를 입력해 주세요.')
  }
  if (field.type === 'time' && text && !/^([01]\d|2[0-3]):[0-5]\d$/.test(text)) {
    throw new Error(field.label + ' 입력란에 올바른 시간을 입력해 주세요.')
  }
  if (task.id === 'studio' && key === 'studio') {
    data.studio = text
  } else if (task.id === 'guests' && key === 'guarantee') {
    if (Number(text) > 99999) throw new Error('성인 보증 인원은 99,999명까지 입력할 수 있어요.')
    data.guarantee = text ? Number(text) : null
  } else if (text) {
    const fields = details(data, task).fields ??= {}
    fields[key] = text
  } else {
    delete data.details?.[task.id]?.fields?.[key]
  }
}

function taskTodos(data: Preparation, task: PrepTask): PrepTodo[] {
  const extra = data.details?.[task.id]
  const todos: PrepTodo[] = []
  for (const [key, template, when] of task.steps) {
    const id = stepKey(task, key)
    if (extra?.removed?.includes(id)) continue
    const edit = extra?.edits?.[id]
    todos.push({ id, text: edit ?? template, when, builtin: true, edited: edit !== undefined, checked: data.checked.includes(id) })
  }
  for (const todo of extra?.todos ?? []) {
    todos.push({ ...todo, builtin: false, edited: false, checked: data.checked.includes(todo.id) })
  }
  return todos
}

// Only the visible defaults and this task's own additions may be changed.
function findTodo(data: Preparation, task: PrepTask, id: string) {
  const extra = data.details?.[task.id]
  const custom = extra?.todos?.find(todo => todo.id === id)
  if (custom) return custom
  if (!extra?.removed?.includes(id) && task.steps.some(([key]) => stepKey(task, key) === id)) return null
  throw new Error('해당 할 일을 찾을 수 없어요.')
}

export function saveTodo(data: Preparation, task: PrepTask, value: string, id?: string) {
  const text = value.trim()
  if (!text || text.length > 200) throw new Error('할 일은 1~200자로 입력해 주세요.')
  const extra = details(data, task)
  if (id === undefined) {
    id = stepKey(task, crypto.randomUUID())
    const todos = extra.todos ??= []
    todos.push({ id, text })
  } else {
    const custom = findTodo(data, task, id)
    if (custom) custom.text = text
    else {
      const edits = extra.edits ??= {}
      edits[id] = text
    }
  }
  return id
}

export function checkTodo(data: Preparation, task: PrepTask, id: string, checked: boolean) {
  findTodo(data, task, id)
  data.checked = toggle(data.checked, id, checked)
}

export function removeTodo(data: Preparation, task: PrepTask, id: string) {
  const custom = findTodo(data, task, id)
  const extra = details(data, task)
  if (!custom) {
    // Keep any edits and previous check so restoring a default is lossless.
    extra.removed = toggle(extra.removed ?? [], id, true)
  } else {
    extra.todos = extra.todos?.filter(entry => entry.id !== id)
    data.checked = toggle(data.checked, id, false)
  }
}

export function restoreTodos(data: Preparation, task: PrepTask) {
  delete data.details?.[task.id]?.removed
}

function taskMemos(data: Preparation, task: PrepTask): PrepMemo[] {
  const original = data.notes[task.id]
  const memos = data.details?.[task.id]?.memos ?? []
  return original ? [{ id: task.id, text: original }, ...memos] : memos
}

export function saveMemo(data: Preparation, task: PrepTask, value: string, id?: string) {
  const text = value.trim()
  if (!text || text.length > 500) throw new Error('메모는 1~500자로 입력해 주세요.')
  if (id === undefined) {
    id = stepKey(task, crypto.randomUUID())
    const memos = details(data, task).memos ??= []
    memos.push({ id, text })
  } else if (id === task.id && data.notes[task.id]) {
    data.notes[task.id] = text
  } else {
    const memo = data.details?.[task.id]?.memos?.find(entry => entry.id === id)
    if (!memo) throw new Error('해당 메모를 찾을 수 없어요.')
    memo.text = text
  }
  return id
}

export function removeMemo(data: Preparation, task: PrepTask, id: string) {
  if (id === task.id) delete data.notes[task.id]
  else {
    const extra = data.details?.[task.id]
    if (extra?.memos) extra.memos = extra.memos.filter(entry => entry.id !== id)
  }
}

export function progress(data: Preparation) {
  const items = tasks.map(task => {
    const todos = taskTodos(data, task)
    const memos = taskMemos(data, task)
    const optional = task.phase === 3
    const skipped = optional && data.skipped.includes(task.id)
    const count = todos.filter(todo => todo.checked).length
    const done = !skipped && todos.length > 0 && count === todos.length
    const canRestore = !!data.details?.[task.id]?.removed?.length
    const todo = todos.find(todo => !todo.checked)
    const next: PrepTask['steps'][number] | undefined = todo && [todo.id.slice(task.id.length + 1), todo.text, todo.when]
    return { task, optional, skipped, done, next, count, todos, memos, canRestore }
  })
  const core = items.filter(item => !item.optional)
  const completed = core.filter(item => item.done).length
  return { items, completed, total: core.length }
}

export function describe(text: string, data: Preparation, venue: string) {
  return text.replace('{venue}', () => venue)
    .replace('{studio}', () => data.studio || '스튜디오')
    .replace('{guarantee}', data.guarantee == null ? '' : ' ' + data.guarantee + '명')
}

export function dueText(iso: string, today: string) {
  // Compare calendar dates in Seoul, not elapsed time from the current hour.
  const days = (Date.parse(iso) - Date.parse(today)) / 86400000
  if (days === 0) return '오늘 마감'
  return days < 0 ? '기한 지남' : days + '일 남음'
}

export function toggle(list: string[], id: string, value: boolean) {
  const values = new Set(list)
  if (value) values.add(id)
  else values.delete(id)
  return [...values]
}
