import { tasks, type PrepTask } from '../data/preparation.ts'
import { whole } from './plan-fields.ts'
import { year } from '../data/wedding.ts'
import type { DocumentLayout } from './document-layout.ts'

export type PrepMemo = { id: string; text: string }
type Schedule = { date: string; time?: string }
export type PrepTodo = PrepMemo & Partial<Schedule> & {
  when?: string
  result?: string
  // A related deadline used for sorting only. This is never saved as an appointment.
  before?: string
  builtin: boolean
  edited: boolean
  checked: boolean
}
type TaskDetails = {
  fields?: Record<string, string>
  todos?: PrepMemo[]
  edits?: Record<string, string>
  results?: Record<string, string>
  // Absence keeps the suggested timing. A null override explicitly clears it.
  schedules?: Record<string, Schedule | null>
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
  // Absent in legacy snapshots that inferred completion from the checklist.
  completed?: string[]
  details?: Record<string, TaskDetails>
  documentLayouts?: Record<string, DocumentLayout>
}
export type PrepSnapshot = { revision: number; updated_at: string | null; prep: Preparation | null }

export function initialPrep(params = new URLSearchParams()): Preparation {
  const headcount = params.get('guarantee') ?? ''
  return {
    version: 1, checked: [], skipped: [], notes: {}, completed: [],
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

function isDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000') &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value)

export function setField(data: Preparation, task: PrepTask, key: string, value: string) {
  const field = task.fields.find(f => f.key === key)
  if (!field) throw new Error('준비 항목의 입력란을 확인해 주세요.')
  const text = field.type === 'number' ? String(whole(value, field.label) ?? '') : value.trim()
  const max = key === 'studio' ? 40 : 200
  if (text.length > max) throw new Error(field.label + ' 입력란에 ' + max + '자 이내로 적어 주세요.')
  if (field.type === 'date' && text && !isDate(text)) {
    throw new Error(field.label + ' 입력란에 올바른 날짜를 입력해 주세요.')
  }
  if (field.type === 'time' && text && !isTime(text)) {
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
    const override = extra?.schedules?.[id]
    const suggested = task.due && task.dueStep === key ? { date: year + '-' + task.due } : { when }
    const schedule = override === undefined ? suggested : override
    todos.push({ id, text: edit ?? template, ...schedule, builtin: true, edited: edit !== undefined, checked: data.checked.includes(id) })
  }
  // Follow a rescheduled visit/application without assigning its date to the
  // preparatory work. Explicit dates and intentionally cleared hints take priority.
  if (task.dueStep) {
    const dueId = stepKey(task, task.dueStep)
    const deadline = todos.find(todo => todo.id === dueId)?.date
    for (const todo of todos) {
      if (todo.when !== '시식 전' && todo.when !== '신청 전') continue
      if (deadline) todo.before = deadline
      else delete todo.when
    }
  }
  for (const todo of extra?.todos ?? []) {
    todos.push({ ...todo, ...extra?.schedules?.[todo.id], builtin: false, edited: false, checked: data.checked.includes(todo.id) })
  }
  for (const todo of todos) {
    const result = extra?.results?.[todo.id]
    if (result) todo.result = result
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

// Results stay tied to the task, independent of renaming, scheduling or reopening it.
export const resultLimit = 500
export function setTodoResult(data: Preparation, task: PrepTask, id: string, value: string) {
  findTodo(data, task, id)
  const text = value.trim()
  if (text.length > resultLimit) throw new Error('결과는 ' + resultLimit + '자 이내로 적어 주세요.')
  if (text) {
    const results = details(data, task).results ??= {}
    results[id] = text
  } else {
    delete data.details?.[task.id]?.results?.[id]
  }
}

export function setTodoSchedule(data: Preparation, task: PrepTask, id: string, date: string, time: string) {
  const custom = findTodo(data, task, id)
  if (date && !isDate(date)) throw new Error('할 일의 날짜를 확인해 주세요.')
  if (time && !date) throw new Error('시간을 지정하려면 날짜를 먼저 선택해 주세요.')
  if (time && !isTime(time)) throw new Error('할 일의 시간을 확인해 주세요.')
  if (!date && custom) {
    delete data.details?.[task.id]?.schedules?.[id]
    return
  }
  const schedules = details(data, task).schedules ??= {}
  schedules[id] = !date ? null : time ? { date, time } : { date }
}

export function removeTodo(data: Preparation, task: PrepTask, id: string) {
  const custom = findTodo(data, task, id)
  const extra = details(data, task)
  if (!custom) {
    // Keep edits, schedule, result and check so restoring a default is lossless.
    extra.removed = toggle(extra.removed ?? [], id, true)
  } else {
    extra.todos = extra.todos?.filter(entry => entry.id !== id)
    delete extra.schedules?.[id]
    delete extra.results?.[id]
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

// Freeze the old checklist-derived statuses before the first edit. Merely
// opening a shared record never writes to the server or advances its revision.
function completedIds(data: Preparation) {
  if (Array.isArray(data.completed)) return data.completed
  return tasks.filter(task => {
    const todos = taskTodos(data, task)
    return todos.length > 0 && todos.every(todo => todo.checked)
  }).map(task => task.id)
}

export function withCompletion(data: Preparation): Preparation {
  return { ...data, completed: completedIds(data) }
}

export function setPreparationDone(data: Preparation, task: PrepTask, done: boolean) {
  if (task.phase === 3 && data.skipped.includes(task.id)) {
    throw new Error('생략한 항목은 다시 검토한 뒤 완료할 수 있어요.')
  }
  data.completed = toggle(completedIds(data), task.id, done)
}

export function progress(data: Preparation) {
  const marked = completedIds(data)
  const items = tasks.map(task => {
    const todos = taskTodos(data, task)
    const memos = taskMemos(data, task)
    const optional = task.phase === 3
    const skipped = optional && data.skipped.includes(task.id)
    const count = todos.filter(todo => todo.checked).length
    const done = !skipped && marked.includes(task.id)
    const canRestore = !!data.details?.[task.id]?.removed?.length
    const todo = todos.find(todo => !todo.checked)
    const next: PrepTask['steps'][number] | undefined = todo && [todo.id.slice(task.id.length + 1), todo.text, todo.date ?? todo.when]
    return { task, optional, skipped, done, next, count, todos, memos, canRestore }
  })
  const core = items.filter(item => !item.optional)
  const completed = core.filter(item => item.done).length
  return { items, completed, total: core.length }
}

// Sort rough windows alongside dated tasks without inventing calendar deadlines.
// These ranks are only used for comparison within the month, never displayed.
const windows: Record<string, [month: string, rank: number]> = {
  '3월부터': ['03', 0], '3월': ['03', 0], '3~4월': ['03', 0], '3월까지': ['03', 32],
  '4월부터': ['04', 0], '4월쯤': ['04', 0], '4월 말~5월 중순': ['04', 21],
  '5월': ['05', 0], '5월 초까지': ['05', 10], '5월 중순 발송 전': ['05', 14], '5월 중순 이후': ['05', 16],
}

export function todoMonth(todo: PrepTodo) {
  const anchor = todo.date ?? todo.before
  if (anchor) return anchor.slice(0, 7)
  const month = todo.when && windows[todo.when]?.[0]
  return month ? year + '-' + month : ''
}

function order(todo: PrepTodo) {
  if (todo.before) return todo.before
  if (todo.date) return todo.date + 'T' + (todo.time ?? '')
  if (todo.when === '지금') return ''
  const period = todo.when && windows[todo.when]
  if (!period) return 'undated'
  return year + '-' + period[0] + '-' + String(period[1]).padStart(2, '0')
}

// The wedding-day itinerary belongs with the final arrangements, but the hall's
// required arrival time is needed before booking the morning appointment.
const firstChecks: Record<string, number> = { 'venue.contract': 0, 'route.arrival': 1, 'makeup.reserve': 2 }

export function timeline(data: Preparation) {
  return progress(data).items.flatMap(({ task, todos, skipped }) =>
    todos.map(todo => ({ task, todo, skipped }))
  ).sort(({ todo: a }, { todo: b }) => {
    if (a.when === '지금' && b.when === '지금') return (firstChecks[a.id] ?? 3) - (firstChecks[b.id] ?? 3)
    return order(a).localeCompare(order(b))
  })
}

export function describe(text: string, data: Preparation, venue: string) {
  const values = {
    venue: data.details?.venue?.fields?.venue || venue,
    studio: data.studio || '스튜디오',
    guarantee: data.guarantee == null ? '' : ' ' + data.guarantee + '명',
  }
  return text.replace(/\{(venue|studio|guarantee)\}/g, (_, key: keyof typeof values) => values[key])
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
