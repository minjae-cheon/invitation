import assert from 'node:assert/strict'
import { phases, tasks } from '../src/data/preparation.ts'
import { wedding } from '../src/data/wedding.ts'
import { arrangeDocuments, nextDocumentLayout, validateDocumentName } from '../src/lib/document-layout.ts'
import {
  checkTodo, describe, dueText, fieldValue, initialPrep, progress, removeMemo, removeTodo,
  restoreTodos, saveMemo, saveTodo, setField, setPreparationDone, setTodoResult, setTodoSchedule, stepKey,
  deadlineStatus, organizeRoute, seoulNow, timeline, todoMonth, toggle, withCompletion,
  hasResult, routeField, setResultImages,
} from '../src/lib/preparation.ts'

// The private object key stays stable when its visible label or position changes.
const pdf = { file_path: 'venue/first.pdf', original_name: 'scan.PDF' }
const textFile = { file_path: 'venue/second.txt', original_name: '안내.txt' }
const added = { file_path: 'venue/third.jpg', original_name: '사진.jpg' }
const name = validateDocumentName(' 홀 계약서 ', pdf.original_name)
assert.equal(name, '홀 계약서.PDF')
for (const badName of ['', '   ', '../test', 'a/b', '.test', 'test.', '가'.repeat(101)]) {
  assert.throws(() => validateDocumentName(badName, '원본.pdf'))
}
const layout = nextDocumentLayout('venue', [pdf, textFile], undefined, { path: pdf.file_path, name })
const moved = nextDocumentLayout('venue', [textFile, pdf], layout)
assert.deepEqual(arrangeDocuments([added, pdf, textFile], moved), [added, textFile, { ...pdf, original_name: name }])
assert.equal(pdf.original_name, 'scan.PDF')
assert.deepEqual(arrangeDocuments([textFile], moved), [textFile])
assert.deepEqual(nextDocumentLayout('venue', [textFile], moved), [[textFile.file_path]])
assert.throws(() => nextDocumentLayout('venue', [pdf], layout, { path: pdf.file_path, name: '계약서.jpg' }))
assert.throws(() => nextDocumentLayout('venue', [pdf, pdf]))
assert.throws(() => nextDocumentLayout('studio', [pdf]))

assert.equal(tasks.length, 19)
const venue = tasks[0]
assert.equal(venue.id, 'venue')
for (const key of ['venue', 'hall', 'date', 'time']) {
  assert.equal(venue.fields.find(field => field.key === key).placeholder, wedding[key])
}
assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length)
assert.deepEqual(tasks.filter(t => t.phase === 3).map(t => t.id), ['hair', 'snap'])
const route = tasks.find(t => t.id === 'route')
assert.equal(phases[2], '본식 전 최종 확인')
assert.equal(tasks.filter(t => t.phase === 2).at(-1), route)
assert.deepEqual(route.fields.map(f => f.key), ['changing', 'transport', 'departure', 'arrival'])
assert.deepEqual(route.steps, [])
assert.deepEqual(tasks.filter(t => t.due).map(t => t.due), ['05-12', '05-15'])
const keys = tasks.flatMap(t => t.steps.map(([step]) => stepKey(t, step)))
assert.equal(new Set(keys).size, keys.length)
assert(tasks.every(t => t === route || t.steps.length))
const oldRouteIds = { 'venue.arrival': 'route.arrival', 'dress.change': 'route.change', 'makeup.finish': 'route.finish' }
for (const id of Object.keys(oldRouteIds)) assert(keys.includes(id))

const data = initialPrep(new URLSearchParams({ studio: ' 예시 작가 ', guarantee: '80' }))
assert.equal(data.studio, '예시 작가')
assert.equal(initialPrep().guarantee, null)
assert.equal(initialPrep(new URLSearchParams({ guarantee: '-2' })).guarantee, null)
assert.equal(describe('{studio} · {venue} · 보증{guarantee}', data, '예식장'), '예시 작가 · 예식장 · 보증 80명')
for (const task of tasks) for (const [, line] of task.steps) assert(!describe(line, data, '홀').includes('{'))
assert.equal(progress(data).total, 17)
assert.equal(progress(data).completed, 0)
assert.deepEqual(data.completed, [])
data.checked = toggle(data.checked, keys[0], true)
assert.equal(progress(data).items[0].next[0], venue.steps[1][0])
assert.equal(progress(data).completed, 0)
data.checked = keys
assert.equal(progress(data).completed, 0)

// Preserve v1 auto-completions once, before any edits to the checklist.
const legacy = { ...data, checked: keys.map(key => oldRouteIds[key] ?? key), skipped: ['hair', 'snap', venue.id] }
delete legacy.completed
const upgraded = organizeRoute(legacy)
assert(!Object.hasOwn(legacy, 'completed'))
assert.equal(progress(upgraded).completed, 17)
assert.equal(progress(upgraded).items.filter(item => item.skipped).length, 2)
assert(progress(upgraded).items.every(item => item.todos.every(todo => todo.checked)))
assert.deepEqual(organizeRoute({ ...legacy, checked: ['venue.contract', 'venue.options', 'venue.parking'] }).completed, ['venue'])
checkTodo(upgraded, venue, keys[0], false)
assert.equal(progress(upgraded).completed, 17)
assert.equal(progress(upgraded).items[0].next[0], venue.steps[0][0])
checkTodo(upgraded, venue, keys[0], true)
const checkedBeforeReopening = [...upgraded.checked]
setPreparationDone(upgraded, venue, false)
assert.equal(progress(withCompletion(JSON.parse(JSON.stringify(upgraded)))).completed, 16)
assert.deepEqual(upgraded.checked, checkedBeforeReopening)

// Completing a booking without any steps is allowed. New follow-ups stay on the agenda.
const booking = initialPrep()
for (const [step] of venue.steps) removeTodo(booking, venue, stepKey(venue, step))
setPreparationDone(booking, venue, true)
setPreparationDone(booking, venue, true)
assert.deepEqual(booking.completed, [venue.id])
assert.equal(progress(booking).items[0].done, true)
const followUp = saveTodo(booking, venue, '최종 인원 전달')
setTodoSchedule(booking, venue, followUp, '2027-05-01', '')
setTodoResult(booking, venue, followUp, '담당자 확인 중')
assert.equal(progress(booking).completed, 1)
const pending = timeline(booking).find(e => e.todo.id === followUp)
assert(!pending.skipped && !pending.todo.checked)
assert.equal(pending.todo.date, '2027-05-01')
setPreparationDone(booking, venue, false)
assert.equal(progress(booking).completed, 0)
assert.deepEqual(timeline(booking).find(e => e.todo.id === followUp).todo, pending.todo)

const optional = tasks.find(t => t.id === 'hair')
setPreparationDone(booking, optional, true)
assert(progress(booking).items.find(i => i.task === optional).done)
assert.equal(progress(booking).completed, 0)
booking.skipped = [optional.id]
assert.equal(progress(booking).items.find(i => i.task === optional).done, false)
assert(timeline(booking).find(e => e.task === optional).skipped)
assert.throws(() => setPreparationDone(booking, optional, true), /생략/)

assert.equal(dueText('2027-05-12', '2027-05-11'), '1일 남음')
assert.equal(dueText('2027-05-12', '2027-05-12'), '오늘 마감')
assert.equal(dueText('2027-05-12', '2027-05-13'), '기한 지남')

// A deadline includes the entire selected minute, or all of the selected day in Seoul.
const lastMinute = seoulNow(new Date('2027-05-12T14:59:59.999Z'))
const midnight = seoulNow(new Date('2027-05-12T15:00:00Z'))
assert.deepEqual(lastMinute, { date: '2027-05-12', time: '23:59' })
assert.deepEqual(midnight, { date: '2027-05-13', time: '00:00' })
const due = { date: '2027-05-12' }
assert.equal(deadlineStatus(due, lastMinute), 'today')
assert.equal(deadlineStatus(due, midnight), 'overdue')
assert.equal(deadlineStatus({ ...due, time: '23:59' }, lastMinute), 'today')
assert.equal(deadlineStatus({ ...due, time: '23:58' }, lastMinute), 'overdue')
assert.equal(deadlineStatus({ date: '2027-05-13', time: '00:00' }, lastMinute), 'upcoming')
assert.equal(deadlineStatus({ when: '시식 전', before: due.date }, midnight), 'undated')

// Opening a v1 record with a single old memo must not write or migrate it.
const old = {
  version: 1, checked: ['studio.schedule'], skipped: ['hair'],
  studio: '이전 스튜디오', guarantee: 0, notes: { studio: '남긴 메모' },
}
const draft = structuredClone(old)
const studio = tasks.find(task => task.id === 'studio')
const guests = tasks.find(task => task.id === 'guests')
const item = task => progress(draft).items.find(row => row.task === task)
assert.equal(item(studio).todos[0].checked, true)
assert.deepEqual(item(studio).memos, [{ id: 'studio', text: '남긴 메모' }])
assert.equal(fieldValue(draft, studio, 'studio'), old.studio)
assert.equal(fieldValue(draft, guests, 'guarantee'), '0')
assert.deepEqual(draft, old)

for (const task of tasks) {
  const keys = task.fields.map(f => f.key)
  const main = task.fields.filter(f => !f.extra)
  assert(main.length >= 3 && main.length <= 6)
  if (task !== venue) assert(task.infoTitle)
  const additional = task.fields.filter(f => f.extra)
  if (additional.length) assert.deepEqual(additional.map(f => f.key), ['contact', 'contractTotal', 'prepaid'])
  assert.equal(new Set(keys).size, keys.length)
  for (const field of task.fields) {
    const value = { number: '2', date: '2027-05-01', time: '08:30' }[field.type] ?? '예약 완료'
    setField(draft, task, field.key, ' ' + value + ' ')
    assert.equal(fieldValue(draft, task, field.key), value)
    setField(draft, task, field.key, ' ')
    assert.equal(fieldValue(draft, task, field.key), '')
  }
}
const vendor = structuredClone(old)
setField(vendor, studio, 'contractTotal', '2,100,000')
setField(vendor, studio, 'prepaid', '0')
assert.equal(fieldValue(vendor, studio, 'contractTotal'), '2100000')
assert.equal(fieldValue(vendor, studio, 'prepaid'), '0')
assert.throws(() => setField(vendor, studio, 'contractTotal', '55,00'))
assert.equal(fieldValue(vendor, studio, 'contractTotal'), '2100000')
assert.equal(fieldValue(vendor, studio, 'studio'), old.studio)
assert.deepEqual(vendor.notes, old.notes)
setField(draft, venue, 'venue', '새 예식장')
assert.equal(describe('{venue}', draft, '기존 예식장'), '새 예식장')
assert.equal(draft.guarantee, null)
setField(draft, guests, 'guarantee', '250')
setField(draft, studio, 'studio', '새 스튜디오')
assert.equal(draft.guarantee, 250)
assert.equal(draft.studio, '새 스튜디오')
assert.throws(() => setField(draft, studio, 'unknown', '내용'))
assert.throws(() => setField(draft, studio, 'studio', '일'.repeat(41)))
assert.throws(() => setField(draft, studio, 'shootDate', '2027-02-29'))
assert.throws(() => setField(draft, studio, 'shootTime', '24:00'))
for (const number of ['-1', '2.5', '100000', '1e2']) {
  assert.throws(() => setField(draft, guests, 'guarantee', number))
}
assert.equal(draft.guarantee, 250)

const memo = saveMemo(draft, studio, '추가한 메모')
const second = saveMemo(draft, studio, '추가한 메모')
assert.notEqual(memo, second)
assert.equal(saveMemo(draft, studio, '편집한 메모', 'studio'), 'studio')
assert.equal(saveMemo(draft, studio, '두 번째', memo), memo)
assert.deepEqual(item(studio).memos.map(m => m.text), ['편집한 메모', '두 번째', '추가한 메모'])
removeMemo(draft, studio, 'studio')
removeMemo(draft, studio, memo)
assert.deepEqual(item(studio).memos, [{ id: second, text: '추가한 메모' }])
assert.throws(() => saveMemo(draft, guests, '엉뚱한 항목', second))
assert.throws(() => saveMemo(draft, studio, ' '))
assert.throws(() => saveMemo(draft, studio, '가'.repeat(501)))

// Default steps can be renamed, removed and restored. Custom steps use their own IDs.
const original = item(studio).todos[0].id
setTodoResult(draft, studio, original, '  일정 확인\n보정본은 별도 문의  ')
assert.equal(item(studio).todos[0].result, '일정 확인\n보정본은 별도 문의')
assert.throws(() => setTodoResult(draft, guests, original, '잘못된 항목'))
assert.throws(() => setTodoResult(draft, studio, original, '가'.repeat(501)))
assert.equal(saveTodo(draft, studio, '촬영일 조정', original), original)
assert.equal(item(studio).todos[0].text, '촬영일 조정')
assert(item(studio).todos[0].edited && item(studio).todos[0].checked)
for (const todo of item(studio).todos) removeTodo(draft, studio, todo.id)
assert.equal(item(studio).todos.length, 0)
assert.equal(item(studio).done, false)
assert.equal(item(studio).count, 0)
assert(item(studio).canRestore)
assert.throws(() => checkTodo(draft, studio, original, true))
assert.throws(() => setTodoResult(draft, studio, original, '숨긴 할 일'))
const todo = saveTodo(draft, studio, '휴가 신청')
assert.equal(item(studio).next[1], '휴가 신청')
checkTodo(draft, studio, todo, true)
assert(item(studio).done)
assert.equal(progress(draft).completed, 1)
const same = saveTodo(draft, studio, '휴가 신청')
setTodoResult(draft, studio, todo, '첫 번째 신청')
setTodoResult(draft, studio, same, '두 번째 신청')
assert.deepEqual(item(studio).todos.map(t => t.result), ['첫 번째 신청', '두 번째 신청'])
assert.equal(progress(draft).completed, 0)
assert.equal(saveTodo(draft, studio, '휴가 확인', todo), todo)
assert.deepEqual(item(studio).todos.map(t => t.checked), [true, false])
assert.throws(() => removeTodo(draft, guests, todo))
assert.throws(() => saveTodo(draft, studio, ''))
assert.throws(() => saveTodo(draft, studio, '가'.repeat(201)))
removeTodo(draft, studio, todo)
assert(!Object.hasOwn(draft.details.studio.results, todo))
assert(!draft.checked.includes(todo))
restoreTodos(draft, studio)
assert.equal(item(studio).canRestore, false)
assert(item(studio).todos[0].checked)
assert.equal(item(studio).todos[0].text, '촬영일 조정')
assert.equal(item(studio).todos[0].result, '일정 확인\n보정본은 별도 문의')
setTodoSchedule(draft, studio, same, '2027-03-05', '')
setTodoResult(draft, studio, same, '승인됨')
checkTodo(draft, studio, same, true)
checkTodo(draft, studio, same, false)
assert.equal(timeline(draft).find(e => e.todo.id === same).todo.result, '승인됨')
setTodoResult(draft, studio, same, '  ')
assert.equal(item(studio).todos.at(-1).result, undefined)
assert.equal(item(studio).todos.at(-1).date, '2027-03-05')
assert.equal(item(studio).todos.at(-1).id, same)
assert.equal(item(studio).todos.length, studio.steps.length + 1)
assert.deepEqual(progress(JSON.parse(JSON.stringify(draft))), progress(draft))
assert.deepEqual(item(guests).memos, [])
assert.deepEqual(old.notes, { studio: '남긴 메모' })

// Only built-ins move to their owners. Preserve the old checklist's results,
// including hidden steps, photos, custom times and explicit null overrides.
const routePhoto = 'todo/00000000-0000-0000-0000-000000000000.png'
const previousRoute = {
  ...old, checked: ['route.arrival', 'route.change', 'route.saved'], notes: { route: '동선 확인' },
  details: { route: {
    fields: { changing: '드레스숍', transport: '택시', departure: '08:45', arrival: '09:30' },
    edits: { 'route.arrival': '도착 장소 재확인', 'route.change': '피팅실 문의' },
    results: { 'route.finish': '8시까지', 'route.saved': '예약했어요' },
    resultImages: { 'route.change': [routePhoto] },
    schedules: { 'route.arrival': null, 'route.change': { date: '2027-04-07', time: '15:00' } },
    removed: ['route.finish'], todos: [{ id: 'route.saved', text: '픽업 문의' }],
  } },
}
const routeBefore = structuredClone(previousRoute)
const routeDraft = organizeRoute(previousRoute)
const routeEntry = id => timeline(routeDraft).find(row => row.todo.id === id)?.todo
assert.equal(routeEntry('venue.arrival').text, '도착 장소 재확인')
assert(routeEntry('venue.arrival').checked && routeEntry('dress.change').checked)
assert.equal(routeEntry('venue.arrival').when, undefined)
assert.equal(routeEntry('dress.change').date, '2027-04-07')
assert.equal(routeEntry('dress.change').time, '15:00')
assert.equal(routeEntry('dress.change').when, undefined)
assert.equal(routeEntry('dress.change').text, '피팅실 문의')
assert.deepEqual(routeEntry('dress.change').resultImages, [routePhoto])
assert.equal(routeEntry('makeup.finish'), undefined)
assert.equal(routeEntry('route.saved').text, '픽업 문의')
assert.equal(routeEntry('route.saved').result, '예약했어요')
assert(routeEntry('route.saved').checked)
assert.equal(fieldValue(routeDraft, route, 'arrival'), '09:30')
assert.equal(progress(routeDraft).items.find(row => row.task === route).memos[0].text, '동선 확인')
assert.deepEqual(routeDraft.completed, ['route'])
assert.deepEqual(organizeRoute(routeDraft), routeDraft)
assert.deepEqual(organizeRoute({ ...previousRoute, completed: ['dress'] }).completed, ['dress'])
restoreTodos(routeDraft, tasks.find(t => t.id === 'makeup'))
assert.equal(routeEntry('makeup.finish').result, '8시까지')
assert.deepEqual(previousRoute, routeBefore)

// Record the answer once. The appointment and the task's deadline are independent.
const linkedRoute = structuredClone(routeDraft)
for (const [id, value] of [['venue.arrival', '09:15'], ['dress.change', '메이크업 숍'], ['makeup.finish', '08:40']]) {
  const { task, field } = routeField(id)
  setField(linkedRoute, task, field.key, value)
  const todo = timeline(linkedRoute).find(e => e.todo.id === id).todo
  assert.equal(todo.routeField.value, value)
  assert(hasResult(todo))
  assert.equal(todo.date, routeEntry(id).date)
}
assert(!routeField('venue.contract'))
assert.equal(routeEntry('venue.arrival').routeField.value, '09:30')

// Private photo links behave like text results without embedding any file contents.
const illustrated = initialPrep()
const a = 'todo/5e43fb39-9ec0-4368-a12f-88ee66666666.jpeg'
const b = 'todo/71c073a6-8a28-460d-bf1a-555555555555.heic'
const photoStep = 'venue.contract'
const photoTodo = () => timeline(illustrated).find(e => e.todo.id === photoStep)?.todo
assert(!hasResult(photoTodo()))
for (const bad of [a.replace('todo/', 'venue/'), a.replace('jpeg', 'pdf'), 'https://example.com/a.png', 'data:image/png;base64,foo']) {
  assert.throws(() => setResultImages(illustrated, venue, photoStep, [bad]))
}
setResultImages(illustrated, venue, photoStep, [a, b, a])
assert.deepEqual(photoTodo().resultImages, [a, b])
assert(hasResult(photoTodo()))
setTodoResult(illustrated, venue, photoStep, '확인')
checkTodo(illustrated, venue, photoStep, true)
removeTodo(illustrated, venue, photoStep)
assert(!photoTodo())
restoreTodos(illustrated, venue)
assert.deepEqual(photoTodo().resultImages, [a, b])
assert(photoTodo().checked)
setResultImages(illustrated, venue, photoStep, [])
assert(!photoTodo().resultImages)
assert.equal(photoTodo().result, '확인')
const customPhoto = saveTodo(illustrated, venue, '사진만 저장')
setResultImages(illustrated, venue, customPhoto, [a])
assert.deepEqual(timeline(JSON.parse(JSON.stringify(illustrated))), timeline(illustrated))
removeTodo(illustrated, venue, customPhoto)
assert(!JSON.stringify(illustrated).includes(a))

// Only explicit deadlines come first. The other tasks retain their suggested order.
const schedule = structuredClone(old)
const tasting = tasks.find(task => task.id === 'tasting')
const entry = id => timeline(schedule).find(({ todo }) => todo.id === id)
const sequence = () => timeline(schedule).map(({ todo }) => todo.id)
const inOrder = (...ids) => assert.deepEqual(sequence().filter(id => ids.includes(id)), ids)
const defaults = timeline(schedule)
assert.deepEqual(defaults.filter(row => row.todo.date).map(({ todo }) => [todo.id, todo.date]), [
  ['tasting.visit', '2027-05-12'], ['family.apply', '2027-05-15'],
])
assert.equal(entry('studio.schedule').todo.checked, true)
assert.equal(entry('hair.visit').skipped, true)
assert.equal(entry('snap.decide').skipped, false)
assert.deepEqual(defaults.slice(0, 2).map(e => e.todo.id), ['tasting.visit', 'family.apply'])
assert.equal(defaults[2].todo.when, '지금')
inOrder('venue.contract', 'venue.arrival', 'makeup.reserve', 'dress.alter', 'dress.change', 'makeup.finish')
inOrder('studio.schedule', 'studio.rush', 'studio.jpg', 'studio.finish', 'cards.send')
inOrder('dress.reserve', 'dress.fitting', 'dress.alter')
inOrder('tasting.visit', 'family.apply', 'tasting.reserve', 'family.replace', 'family.time')
assert.equal(entry('venue.arrival').todo.when, '지금')
assert.equal(entry('dress.change').todo.when, '4월 말~5월 중순')
assert.equal(entry('makeup.finish').todo.when, '4월 말~5월 중순')
assert.equal(entry('tasting.reserve').todo.when, '시식 전')
assert.equal(entry('family.replace').todo.when, '신청 전')
assert.equal(entry('family.time').todo.when, '신청 전')
assert.equal(todoMonth(entry('tasting.reserve').todo), '2027-05')
assert.equal(todoMonth(entry('family.time').todo), '2027-05')
assert.equal(todoMonth(entry('dress.alter').todo), '2027-04')
assert.equal(todoMonth(entry('venue.contract').todo), '')
for (const { todo } of defaults) {
  if (todo.when && todo.when !== '지금') assert(todoMonth(todo), 'Unknown planning window: ' + todo.when)
}
assert.deepEqual(schedule, old)

// Changes only affect the requested step. Same-day entries without a time come last.
const event = saveTodo(schedule, venue, '홀 방문')
setTodoSchedule(schedule, venue, event, '2027-05-12', '16:30')
setTodoSchedule(schedule, studio, 'studio.schedule', '2027-05-12', '09:05')
setTodoSchedule(schedule, venue, 'venue.contract', '2026-12-31', '')
setTodoSchedule(schedule, venue, 'venue.parking', '2027-02-01', '')
inOrder('venue.contract', 'venue.parking', 'venue.arrival', 'meeting.date')
inOrder('studio.schedule', event, 'tasting.visit', 'family.apply', 'studio.jpg', 'tasting.reserve', 'studio.finish')
assert.equal(entry('studio.schedule').todo.checked, true)
assert.equal(entry('studio.schedule').todo.edited, false)
assert.deepEqual(schedule.notes, old.notes)
setTodoSchedule(schedule, tasting, 'tasting.visit', '2027-04-19', '11:30')
assert.equal(todoMonth(entry('tasting.visit').todo), '2027-04')
assert.equal(entry('tasting.visit').todo.when, undefined)
assert.equal(todoMonth(entry('tasting.reserve').todo), '2027-04')
assert.equal(entry('tasting.reserve').todo.date, undefined)
inOrder('tasting.visit', 'tasting.reserve', 'studio.jpg')
setTodoSchedule(schedule, tasting, 'tasting.visit', '', '')
assert.equal(entry('tasting.visit').todo.date, undefined)
assert.equal(entry('tasting.visit').todo.time, undefined)
assert.equal(entry('tasting.visit').todo.when, undefined)
assert.equal(entry('tasting.reserve').todo.when, undefined)
assert.equal(todoMonth(entry('tasting.reserve').todo), '')
const family = tasks.find(task => task.id === 'family')
setTodoSchedule(schedule, family, 'family.replace', '2027-03-07', '12:15')
setTodoSchedule(schedule, family, 'family.time', '', '')
setTodoSchedule(schedule, family, 'family.apply', '2027-04-20', '')
assert.equal(entry('family.replace').todo.date, '2027-03-07')
assert.equal(entry('family.replace').todo.time, '12:15')
assert.equal(entry('family.time').todo.when, undefined)
assert.equal(todoMonth(entry('family.time').todo), '')
setTodoSchedule(schedule, studio, 'studio.jpg', '', '')
assert.equal(entry('studio.jpg').todo.when, undefined)
const cleared = timeline(schedule)
const undated = cleared.findIndex(({ todo }) => !todo.date && !todo.when)
assert(undated > cleared.findIndex(({ todo }) => todo.id === 'family.apply'))
assert(cleared.slice(undated).every(({ todo }) => !todo.date && !todo.when))

const valid = structuredClone(schedule)
for (const [date, time] of [['', '12:00'], ['2027-02-29', ''], ['2027-04-31', ''], ['2027-01-01', '24:00'],
  ['2027-02-01', '10:60'], ['2027-02-01', '9:00'], ['2027-01-01T12:00', ''], ['0000-01-01', '']]) {
  assert.throws(() => setTodoSchedule(schedule, venue, event, date, time))
}
assert.throws(() => setTodoSchedule(schedule, studio, event, '2027-01-01', ''))
assert.deepEqual(schedule, valid)

// Restore hidden defaults with their original checks, edits and time. Removing custom entries also clears their schedules.
saveTodo(schedule, studio, '촬영 일정 확정', 'studio.schedule')
removeTodo(schedule, studio, 'studio.schedule')
assert.equal(entry('studio.schedule'), undefined)
assert.throws(() => setTodoSchedule(schedule, studio, 'studio.schedule', '', ''))
restoreTodos(schedule, studio)
assert.equal(entry('studio.schedule').todo.text, '촬영 일정 확정')
assert.equal(entry('studio.schedule').todo.time, '09:05')
assert(entry('studio.schedule').todo.checked)
setTodoSchedule(schedule, venue, event, '', '')
assert.equal(entry(event).todo.date, undefined)
setTodoSchedule(schedule, venue, event, '2028-02-29', '00:00')
assert.equal(entry(event).todo.time, '00:00')
assert.deepEqual(timeline(JSON.parse(JSON.stringify(schedule))), timeline(schedule))
removeTodo(schedule, venue, event)
assert.equal(entry(event), undefined)
assert(!JSON.stringify(schedule).includes(event))
console.log('Verified independent preparation completion, v1 compatibility, venue, fields, timeline, edits, restored checks and deadlines')
