import { tasks, todoLinks, type PrepTask, type TodoLink } from '../data/preparation.ts'
import { whole } from './plan-fields.ts'
import { year } from '../data/wedding.ts'
import type { DocumentLayout } from './document-layout.ts'

export type PrepMemo = { id: string; text: string }
type Schedule = { date: string; time?: string }
export type PrepTodo = PrepMemo & Partial<Schedule> & {
  when?: string
  result?: string
  resultImages?: string[]
  resultField?: { label: string; type: 'time' | 'text' | 'date'; value: string; section: string }
  related?: PrepTask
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
  resultImages?: Record<string, string[]>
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
  // Preserve this field in old snapshots. Only individual to-dos use check marks now.
  completed?: string[]
  details?: Record<string, TaskDetails>
  documentLayouts?: Record<string, DocumentLayout>
  todoOrder?: string[]
  todoLinks?: Record<string, TodoLink>
  // Original custom rows also mark the one-time review consolidation.
  venueReviewHistory?: (PrepMemo & {
    index: number; order?: number; checked?: true; schedule?: Schedule | null
    result?: string; photos?: string[]; link?: TodoLink
  })[]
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

// A deadline is distinct from the booked date. Structured answers live
// in the relevant preparation field, not in a second copy on the checklist.
const resultFields = new Map<string, [string, string]>([
  ['venue.arrival', ['route', 'arrival']],
  ['dress.change', ['route', 'changing']],
  ['makeup.finish', ['makeup', 'finish']],
  ['guests.guarantee', ['guests', 'deadline']],
  ['tasting.reserve', ['tasting', 'date']],
  ['family.replace', ['family', 'replace']],
  ['studio.schedule', ['studio', 'shootDate']],
  ['studio.jpg', ['studio', 'originalsDate']],
  ['studio.finish', ['studio', 'retouchDate']],
  ['dress.fitting', ['dress', 'shop']],
  ['dress.alter', ['dress', 'alterDate']],
  ['makeup.reserve', ['makeup', 'start']],
  ['cards.order', ['cards', 'orderDate']],
  ['cards.send', ['cards', 'sendDate']],
  ['meeting.date', ['meeting', 'date']],
  ['meeting.place', ['meeting', 'place']],
  ['trip.place', ['trip', 'destination']],
  ['ceremony.host', ['ceremony', 'host']],
  ['ceremony.song', ['ceremony', 'song']],
  ['ceremony.order', ['ceremony', 'order']],
  ['flowers.choose', ['flowers', 'shop']],
])

const byId = new Map(tasks.map(task => [task.id, task]))

export function resultField(id: string) {
  const link = resultFields.get(id)
  if (!link) return
  const task = byId.get(link[0])!
  const field = task.fields.find(item => item.key === link[1])!
  const section = id === 'makeup.finish' ? 'route' : task.id
  return { task, field, section }
}

// Keep the original IDs, even when a to-do belongs with a different vendor.
// Only the display owner counts the task. Related sections hold shortcuts.
function placement(data: Preparation, id: string, source: PrepTask) {
  const link = data.todoLinks?.[id] ?? todoLinks[id]
  const owner = byId.get(link?.[0]) ?? source
  const related = byId.get(link?.[1])
  return { owner, related: owner !== related ? related : undefined }
}

export function setTodoLink(data: Preparation, id: string, owner: string, related: string) {
  const source = byId.get(id.split('.')[0])
  if (!source || !byId.has(owner) || (related && (!byId.has(related) || owner === related))) {
    throw new Error('준비 항목과 연결할 항목을 확인해 주세요.')
  }
  findTodo(data, source, id)
  const [base, target] = todoLinks[id] ?? [source.id, '']
  if (base === owner && target === related) {
    delete data.todoLinks?.[id]
  } else {
    const links = data.todoLinks ??= {}
    links[id] = [owner, related]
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
    const photos = extra?.resultImages?.[todo.id]?.filter(isResultImagePath)
    if (photos?.length) todo.resultImages = photos
    const link = resultField(todo.id)
    if (link) todo.resultField = {
      section: link.section,
      label: link.field.label,
      type: link.field.type === 'time' || link.field.type === 'date' ? link.field.type : 'text',
      value: fieldValue(data, link.task, link.field.key),
    }
  }
  return todos
}

// Validate both the stable storage key and the requested category. A shortcut
// alone never grants ownership or causes a second copy to be written.
function findTodo(data: Preparation, task: PrepTask, id: string) {
  const source = byId.get(id.split('.')[0])
  if (source && (source.id === task.id || placement(data, id, source).owner.id === task.id)) {
    const extra = data.details?.[source.id]
    const custom = extra?.todos?.find(todo => todo.id === id)
    if (custom || (!extra?.removed?.includes(id) && source.steps.some(([key]) => stepKey(source, key) === id))) {
      return { source, custom }
    }
  }
  throw new Error('해당 할 일을 찾을 수 없어요.')
}

export function saveTodo(data: Preparation, task: PrepTask, value: string, id?: string) {
  const text = value.trim()
  if (!text || text.length > 200) throw new Error('할 일은 1~200자로 입력해 주세요.')
  if (id === undefined) {
    id = stepKey(task, crypto.randomUUID())
    const todos = details(data, task).todos ??= []
    todos.push({ id, text })
  } else {
    const { source, custom } = findTodo(data, task, id)
    if (custom) custom.text = text
    else {
      const edits = details(data, source).edits ??= {}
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
// Keep binaries in the private document bucket. The record holds only opaque paths.
export function isResultImagePath(path: string) {
  return /^todo\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.(?:jpe?g|png|webp|heic|heif)$/.test(path)
}

export function hasResult(todo: PrepTodo) {
  return !!(todo.result || todo.resultImages?.length || todo.resultField?.value)
}

export function setResultImages(data: Preparation, task: PrepTask, id: string, paths: string[]) {
  const { source } = findTodo(data, task, id)
  if (!paths.every(isResultImagePath)) throw new Error('결과에 첨부할 사진을 확인해 주세요.')
  if (paths.length) {
    const images = details(data, source).resultImages ??= {}
    images[id] = [...new Set(paths)]
  } else {
    delete data.details?.[source.id]?.resultImages?.[id]
  }
}

export const resultLimit = 500
export function setTodoResult(data: Preparation, task: PrepTask, id: string, value: string) {
  const { source } = findTodo(data, task, id)
  const text = value.trim()
  if (text.length > resultLimit) throw new Error('결과는 ' + resultLimit + '자 이내로 적어 주세요.')
  if (text) {
    const results = details(data, source).results ??= {}
    results[id] = text
  } else {
    delete data.details?.[source.id]?.results?.[id]
  }
}

export function setTodoSchedule(data: Preparation, task: PrepTask, id: string, date: string, time: string) {
  const { source, custom } = findTodo(data, task, id)
  if (date && !isDate(date)) throw new Error('마감일을 확인해 주세요.')
  if (time && !date) throw new Error('마감 시간을 지정하려면 마감일을 먼저 선택해 주세요.')
  if (time && !isTime(time)) throw new Error('마감 시간을 확인해 주세요.')
  if (!date && custom) {
    delete data.details?.[source.id]?.schedules?.[id]
    return
  }
  const schedules = details(data, source).schedules ??= {}
  schedules[id] = !date ? null : time ? { date, time } : { date }
}

export function removeTodo(data: Preparation, task: PrepTask, id: string) {
  const { source, custom } = findTodo(data, task, id)
  const extra = details(data, source)
  if (!custom) {
    // Keep archived v1 records intact. The tombstone prevents defaults reappearing.
    extra.removed = toggle(extra.removed ?? [], id, true)
  } else {
    extra.todos = extra.todos?.filter(entry => entry.id !== id)
    if (data.todoOrder) data.todoOrder = data.todoOrder.filter(key => key !== id)
    delete data.todoLinks?.[id]
    delete extra.schedules?.[id]
    delete extra.results?.[id]
    delete extra.resultImages?.[id]
    data.checked = toggle(data.checked, id, false)
  }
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

// Only these built-in steps moved. The itinerary, its notes, and any tasks the
// couple added there keep their original storage keys.
const routeMoves = [['venue', 'arrival'], ['dress', 'change'], ['makeup', 'finish']] as const

export function organizeRoute(data: Preparation): Preparation {
  const next = structuredClone(data)
  const from = next.details?.route
  for (const [scope, key] of routeMoves) {
    const old = 'route.' + key
    const id = scope + '.' + key
    if (next.checked.includes(old)) next.checked = toggle(toggle(next.checked, old, false), id, true)
    if (!from) continue
    if (from.removed?.includes(old)) {
      from.removed = from.removed.filter(step => step !== old)
      const target = next.details![scope] ??= {}
      target.removed = toggle(target.removed ?? [], id, true)
    }
    for (const field of ['edits', 'schedules', 'results', 'resultImages'] as const) {
      const source = from[field]
      if (!source || !Object.hasOwn(source, old)) continue
      const target = next.details![scope] ??= {}
      const records = target[field] ??= {}
      if (!Object.hasOwn(records, id)) Object.assign(records, { [id]: source[old] })
      delete source[old]
    }
  }
  return next
}

export function progress(data: Preparation) {
  const byOwner = new Map(tasks.map(task => [task.id, [] as PrepTodo[]]))
  for (const source of tasks) {
    for (const todo of taskTodos(data, source)) {
      const { owner, related } = placement(data, todo.id, source)
      if (related) todo.related = related
      byOwner.get(owner.id)!.push(todo)
    }
  }
  const items = tasks.map(task => {
    const todos = byOwner.get(task.id)!
    const memos = taskMemos(data, task)
    const optional = !!task.optional
    const skipped = optional && data.skipped.includes(task.id)
    const count = todos.filter(todo => todo.checked).length
    const todo = todos.find(todo => !todo.checked)
    const next: PrepTask['steps'][number] | undefined = todo && [todo.id.slice(todo.id.indexOf('.') + 1), todo.text, todo.date ?? todo.when]
    return { task, optional, skipped, next, count, todos, memos }
  })
  return { items }
}

// Sort suggested windows within the undated list without inventing deadlines.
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

function hintOrder(todo: PrepTodo) {
  if (todo.before) return todo.before
  if (todo.when === '지금') return ''
  const period = todo.when && windows[todo.when]
  if (!period) return 'undated'
  return year + '-' + period[0] + '-' + String(period[1]).padStart(2, '0')
}

// Check the hall's required arrival time before booking the morning appointment.
const firstChecks: Record<string, number> = { 'venue.contract': 0, 'venue.arrival': 1, 'makeup.reserve': 2 }

export function timeline(data: Preparation) {
  return progress(data).items.flatMap(({ task, todos, skipped }) =>
    todos.map(todo => ({ task, todo, skipped }))
  ).sort(({ todo: a }, { todo: b }) => {
    // A date without a time stays open through the end of the day.
    if (a.date && b.date) return a.date.localeCompare(b.date) || (a.time ?? '24:00').localeCompare(b.time ?? '24:00')
    if (a.date) return -1
    if (b.date) return 1
    if (a.when === '지금' && b.when === '지금') return (firstChecks[a.id] ?? 3) - (firstChecks[b.id] ?? 3)
    return hintOrder(a).localeCompare(hintOrder(b))
  })
}

type Entry = ReturnType<typeof timeline>[number]

// Keep the timeline chronological for reminders. Only the two checklists use
// this order. Newly added rows follow the existing list until moved.
export function orderedTodos(data: Preparation, agenda = timeline(data)) {
  if (!data.todoOrder?.length) return agenda
  const rank = new Map(data.todoOrder.map((id, i) => [id, i]))
  const position = ({ todo }: Entry) => rank.get(todo.id) ?? rank.size
  return [...agenda].sort((a, b) => position(a) - position(b))
}

// An inline checklist or filtered board can move just its own
// rows. Leave the slots occupied by all other categories and filters alone.
export function setTodoOrder(data: Preparation, ids: string[]) {
  const selected = new Set(ids)
  let index = 0
  const order = orderedTodos(data).map(({ todo }) => selected.has(todo.id) ? ids[index++] : todo.id)
  if (ids.length < 2 || selected.size !== ids.length || index !== ids.length) {
    throw new Error('목록이 바뀌었어요. 할 일 순서를 다시 확인해 주세요.')
  }
  data.todoOrder = order
}

// Older boards showed a special folded review event. Collapse only its
// custom venue rows once, retaining the first displayed row as a normal to-do.
// This projection is persisted with the next edit, never by opening the page.
export function mergeVenueReviews(data: Preparation): Preparation {
  if (data.venueReviewHistory || !data.details?.venue?.todos?.length) return data
  const agenda = timeline(data)
  const reviews = orderedTodos(data, agenda).filter(({ task, todo }) =>
    task.id === 'venue' && !todo.builtin && todo.id.startsWith('venue.') &&
    /후기|리뷰|(?:블로그|카페|인스타).*(?:작성|올리|게시|포스팅|인증)/.test(todo.text))
  if (reviews.length < 2) return data

  const next = structuredClone(data)
  const source = next.details!.venue
  const ids = new Set(reviews.map(({ todo }) => todo.id))
  const complete = reviews.every(({ todo }) => todo.checked)
  const due = agenda.find(({ todo }) => ids.has(todo.id) && todo.date && (complete || !todo.checked))?.todo
  const [{ task, todo: first }] = reviews
  next.venueReviewHistory = reviews.map(({ todo: { id, text, checked } }) => {
    const order = data.todoOrder?.indexOf(id) ?? -1
    return {
      id, text, index: source.todos!.findIndex(row => row.id === id), order: order < 0 ? undefined : order,
      checked: checked || undefined, schedule: source.schedules?.[id], result: source.results?.[id],
      photos: source.resultImages?.[id], link: next.todoLinks?.[id],
    }
  })

  let result = ''
  const images = new Set<string>()
  const history: PrepMemo[] = []
  for (const { todo } of reviews) {
    const { id, text, date, time, checked } = todo
    if (todo.result) {
      const combined = [result, todo.result].filter(Boolean).join('\n')
      if (combined.length <= resultLimit) result = combined
      else history.push({ id: id + '.result', text: todo.result })
    }
    for (const path of todo.resultImages ?? []) images.add(path)
    const oldDue = date && (date !== due?.date || time !== due?.time) ? [date, time].filter(Boolean).join(' ') : ''
    const status = checked && !complete ? '완료' : ''
    if (oldDue || status) history.push({ id: id + '.review', text: [text, oldDue, status].filter(Boolean).join(' · ') })
    if (id !== first.id) removeTodo(next, task, id)
  }
  if (history.length) (source.memos ??= []).push(...history)
  saveTodo(next, task, '웨딩홀 후기 쓰기', first.id)
  checkTodo(next, task, first.id, complete)
  setTodoSchedule(next, task, first.id, due?.date ?? '', due?.time ?? '')
  setTodoResult(next, task, first.id, result)
  setResultImages(next, task, first.id, [...images])
  const related = reviews.find(({ todo }) => todo.related)?.todo.related
  if (related) setTodoLink(next, first.id, 'venue', related.id)
  return next
}

export function describe(text: string, data: Preparation, venue: string) {
  const values = {
    venue: data.details?.venue?.fields?.venue || venue,
    studio: data.studio || '스튜디오',
    guarantee: data.guarantee == null ? '' : ' ' + data.guarantee + '명',
  }
  return text.replace(/\{(venue|studio|guarantee)\}/g, (_, key: keyof typeof values) => values[key])
}

const seoulClock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  hourCycle: 'h23', hour: '2-digit', minute: '2-digit',
})

export function seoulNow(at = new Date()) {
  const parts = Object.fromEntries(seoulClock.formatToParts(at).map(({ type, value }) => [type, value]))
  return { date: parts.year + '-' + parts.month + '-' + parts.day, time: parts.hour + ':' + parts.minute }
}

export function deadlineStatus(todo: PrepTodo, now: ReturnType<typeof seoulNow>) {
  if (!todo.date) return 'undated'
  if (todo.date < now.date) return 'overdue'
  if (todo.date > now.date) return 'upcoming'
  return todo.time && todo.time < now.time ? 'overdue' : 'today'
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
