import assert from 'node:assert/strict'
import { phases, tasks } from '../src/data/preparation.ts'
import { wedding } from '../src/data/wedding.ts'
import { arrangeDocuments, nextDocumentLayout, validateDocumentName } from '../src/lib/document-layout.ts'
import {
  checkTodo, describe, dueText, fieldValue, initialPrep, progress, removeMemo, removeTodo,
  saveMemo, saveTodo, setField, setTodoResult, setTodoSchedule, stepKey,
  deadlineStatus, organizeRoute, seoulNow, timeline, todoMonth, toggle,
  hasResult, resultField, setResultImages, mergeVenueReviews, orderedTodos, setTodoOrder, setTodoLink,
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
assert.deepEqual(phases, ['예약과 계약', '미리 준비할 일', '3월', '3~4월', '5월', '본식 당일'])
const groups = [
  ['venue', 'studio', 'dress', 'makeup', 'hair', 'snap'],
  ['trip', 'home'],
  ['meeting', 'guests', 'cards', 'ceremony'],
  ['suit', 'hanbok', 'formal'],
  ['tasting', 'family', 'flowers'],
  ['route'],
]
assert.deepEqual(tasks.map(t => t.id), groups.flat())
assert.deepEqual(phases.map((_, i) => tasks.filter(t => t.phase === i).map(t => t.id)), groups)
assert.deepEqual(tasks.filter(t => t.optional).map(t => t.id), ['hair', 'snap'])
const route = tasks.at(-1)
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
assert(!Object.hasOwn(data, 'completed'))
assert.deepEqual(Object.keys(progress(data)), ['items'])
data.checked = toggle(data.checked, keys[0], true)
assert.equal(progress(data).items[0].next[0], venue.steps[1][0])

// Category order and visibility are independent of to-do checks or legacy completion flags.
const legacy = { ...data, checked: keys.map(key => oldRouteIds[key] ?? key), skipped: ['hair', 'snap', venue.id] }
const upgraded = organizeRoute(legacy)
assert(!Object.hasOwn(upgraded, 'completed'))
assert.deepEqual(progress(upgraded).items.map(item => item.task.id), groups.flat())
assert.deepEqual(progress(upgraded).items.filter(item => item.skipped).map(item => item.task.id), ['hair', 'snap'])
assert(progress(upgraded).items.every(item => item.todos.every(todo => todo.checked)))
assert(progress(upgraded).items.every(item => !Object.hasOwn(item, 'done')))
checkTodo(upgraded, venue, keys[0], false)
assert.equal(progress(upgraded).items[0].next[0], venue.steps[0][0])
const prior = organizeRoute({ ...upgraded, completed: ['venue', 'studio'] })
assert.deepEqual(progress(prior), progress(upgraded))
checkTodo(prior, venue, keys[0], true)
assert.deepEqual(prior.completed, ['venue', 'studio'])

// Empty categories still accept new follow-ups.
const booking = initialPrep()
for (const { id } of progress(booking).items[0].todos) removeTodo(booking, venue, id)
assert.equal(progress(booking).items[0].todos.length, 0)
const followUp = saveTodo(booking, venue, '최종 인원 전달')
setTodoSchedule(booking, venue, followUp, '2027-05-01', '')
setTodoResult(booking, venue, followUp, '담당자 확인 중')
const pending = timeline(booking).find(e => e.todo.id === followUp)
assert(!pending.skipped && !pending.todo.checked)
assert.equal(pending.todo.date, '2027-05-01')
assert.equal(pending.todo.result, '담당자 확인 중')
const optional = tasks.find(t => t.id === 'hair')
booking.skipped = toggle(booking.skipped, optional.id, true)
assert(timeline(booking).find(e => e.task === optional).skipped)
booking.skipped = toggle(booking.skipped, optional.id, false)
assert(!timeline(booking).find(e => e.task === optional).skipped)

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
  if (task !== venue && task.id !== 'home') assert(task.infoTitle)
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

// Removing a default leaves its tombstone and existing records intact.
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
assert.equal(item(studio).count, 0)
assert(draft.details.studio.removed.includes(original))
assert.throws(() => checkTodo(draft, studio, original, true))
assert.throws(() => setTodoResult(draft, studio, original, '숨긴 할 일'))
const todo = saveTodo(draft, studio, '휴가 신청')
assert.equal(item(studio).next[1], '휴가 신청')
checkTodo(draft, studio, todo, true)
assert.equal(item(studio).count, 1)
assert.equal(item(studio).next, undefined)
const same = saveTodo(draft, studio, '휴가 신청')
setTodoResult(draft, studio, todo, '첫 번째 신청')
setTodoResult(draft, studio, same, '두 번째 신청')
assert.deepEqual(item(studio).todos.map(t => t.result), ['첫 번째 신청', '두 번째 신청'])
assert.equal(item(studio).next[0], same.slice(studio.id.length + 1))
assert.equal(saveTodo(draft, studio, '휴가 확인', todo), todo)
assert.deepEqual(item(studio).todos.map(t => t.checked), [true, false])
assert.throws(() => removeTodo(draft, guests, todo))
assert.throws(() => saveTodo(draft, studio, ''))
assert.throws(() => saveTodo(draft, studio, '가'.repeat(201)))
removeTodo(draft, studio, todo)
assert(!Object.hasOwn(draft.details.studio.results, todo))
assert(!draft.checked.includes(todo))
assert(!item(studio).todos.some(todo => todo.id === original))
assert(draft.checked.includes(original))
assert.equal(draft.details.studio.edits[original], '촬영일 조정')
assert.equal(draft.details.studio.results[original], '일정 확인\n보정본은 별도 문의')
setTodoSchedule(draft, studio, same, '2027-03-05', '')
setTodoResult(draft, studio, same, '승인됨')
checkTodo(draft, studio, same, true)
checkTodo(draft, studio, same, false)
assert.equal(timeline(draft).find(e => e.todo.id === same).todo.result, '승인됨')
setTodoResult(draft, studio, same, '  ')
assert.equal(item(studio).todos.at(-1).result, undefined)
assert.equal(item(studio).todos.at(-1).date, '2027-03-05')
assert.equal(item(studio).todos.at(-1).id, same)
assert.equal(item(studio).todos.length, 1)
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
assert(!Object.hasOwn(routeDraft, 'completed'))
assert.deepEqual(organizeRoute(routeDraft), routeDraft)
assert.deepEqual(organizeRoute({ ...previousRoute, completed: ['dress'] }).completed, ['dress'])
assert(routeDraft.details.makeup.removed.includes('makeup.finish'))
assert.equal(routeDraft.details.makeup.results['makeup.finish'], '8시까지')
assert.deepEqual(previousRoute, routeBefore)

// Record the answer once. The appointment and the task's deadline are independent.
const linkedRoute = structuredClone(routeDraft)
delete linkedRoute.details.makeup.removed
for (const [id, value] of [['venue.arrival', '09:15'], ['dress.change', '메이크업 숍'], ['makeup.finish', '08:40']]) {
  const { task, field } = resultField(id)
  setField(linkedRoute, task, field.key, value)
  const todo = timeline(linkedRoute).find(e => e.todo.id === id).todo
  assert.equal(todo.resultField.value, value)
  assert(hasResult(todo))
  assert.equal(todo.date, routeEntry(id)?.date)
}
assert(!resultField('venue.contract'))
assert.equal(routeEntry('venue.arrival').resultField.value, '09:30')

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
assert.deepEqual(illustrated.details.venue.resultImages[photoStep], [a, b])
assert(illustrated.checked.includes(photoStep))
delete illustrated.details.venue.removed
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

// Hidden defaults keep their original checks, edits and time. Removing custom entries also clears their schedules.
saveTodo(schedule, studio, '촬영 일정 확정', 'studio.schedule')
removeTodo(schedule, studio, 'studio.schedule')
assert.equal(entry('studio.schedule'), undefined)
assert.throws(() => setTodoSchedule(schedule, studio, 'studio.schedule', '', ''))
assert.equal(schedule.details.studio.edits['studio.schedule'], '촬영 일정 확정')
assert.equal(schedule.details.studio.schedules['studio.schedule'].time, '09:05')
assert(schedule.checked.includes('studio.schedule'))
setTodoSchedule(schedule, venue, event, '', '')
assert.equal(entry(event).todo.date, undefined)
setTodoSchedule(schedule, venue, event, '2028-02-29', '00:00')
assert.equal(entry(event).todo.time, '00:00')
assert.deepEqual(timeline(JSON.parse(JSON.stringify(schedule))), timeline(schedule))
removeTodo(schedule, venue, event)
assert.equal(entry(event), undefined)
assert(!JSON.stringify(schedule).includes(event))

// Keep existing home data but show only the move task and any manually added rows.
const home = tasks.find(task => task.id === 'home')
assert.deepEqual(home.steps, [['move', '이사 여부 협의하기']])
const homeData = initialPrep()
setField(homeData, home, 'goods', '기존 혼수 정보')
saveMemo(homeData, home, '입주 메모')
removeTodo(homeData, home, 'home.move')
const homeExtra = saveTodo(homeData, home, '주소 변경 신청')
const priorHome = progress(organizeRoute(homeData)).items.find(row => row.task === home)
assert.deepEqual(priorHome.todos.map(todo => todo.id), [homeExtra])
assert.equal(priorHome.memos[0].text, '입주 메모')
assert.equal(fieldValue(homeData, home, 'goods'), '기존 혼수 정보')

// A contact task has one owner, keeps its original storage key, and links
// back to the category that needs the answer. No writes on first load.
const connected = {
  ...initialPrep(), checked: ['tasting.reserve'],
  details: { tasting: {
    edits: { 'tasting.reserve': '예약한 날짜 다시 묻기' },
    schedules: { 'tasting.reserve': { date: '2027-04-13', time: '12:30' } },
    resultImages: { 'tasting.reserve': [routePhoto] },
    results: { 'tasting.reserve': '문자 답변' },
  } },
  todoOrder: ['tasting.reserve', 'guests.guarantee'],
}
const unmodified = structuredClone(connected)
const linked = id => timeline(connected).find(e => e.todo.id === id)
for (const [id, section] of Object.entries({
  'tasting.reserve': 'tasting', 'guests.guarantee': 'guests', 'family.replace': 'family', 'family.apply': 'family',
})) {
  assert.equal(linked(id).task, venue)
  assert.equal(linked(id).todo.related.id, section)
  assert.equal(timeline(connected).filter(e => e.todo.id === id).length, 1)
}
assert.deepEqual(orderedTodos(connected).slice(0, 2).map(e => e.todo.id), connected.todoOrder)
assert.equal(linked('studio.rush').todo.related.id, 'cards')
assert.equal(linked('flowers.choose').todo.related.id, 'dress')
assert.equal(linked('tasting.visit').task, tasting)
assert.equal(linked('tasting.reserve').todo.text, '예약한 날짜 다시 묻기')
assert.equal(linked('tasting.reserve').todo.result, '문자 답변')
assert.equal(linked('tasting.reserve').todo.time, '12:30')
assert(linked('tasting.reserve').todo.checked)
assert.deepEqual(linked('tasting.reserve').todo.resultImages, [routePhoto])
assert.deepEqual(connected, unmodified)
for (const [id, field, value] of [
  ['tasting.reserve', 'date', '2027-04-22'], ['guests.guarantee', 'deadline', '2027-06-03'],
  ['family.replace', 'replace', '가족 1명 대체 가능'], ['studio.finish', 'retouchDate', '2027-05-10'],
]) {
  const target = resultField(id)
  assert.equal(target.field.key, field)
  setField(connected, target.task, field, value)
  assert.equal(linked(id).todo.resultField.value, value)
}
assert.equal(linked('tasting.reserve').todo.date, '2027-04-13')
setTodoResult(connected, venue, 'tasting.reserve', '통화 완료')
removeTodo(connected, venue, 'tasting.reserve')
assert(!linked('tasting.reserve'))
assert(connected.details.tasting.removed.includes('tasting.reserve'))
assert.equal(connected.details.tasting.results['tasting.reserve'], '통화 완료')
assert(connected.checked.includes('tasting.reserve'))
assert.deepEqual(connected.details.tasting.resultImages['tasting.reserve'], [routePhoto])
const relinked = saveTodo(connected, guests, '웨딩홀 연락')
assert.equal(linked(relinked).task, guests)
setTodoLink(connected, relinked, 'venue', 'guests')
assert.equal(linked(relinked).task, venue)
assert.equal(linked(relinked).todo.related, guests)
checkTodo(connected, venue, relinked, true)
setTodoSchedule(connected, venue, relinked, '2027-05-23', '')
setTodoResult(connected, venue, relinked, '도착 시간 조율')
assert.equal(linked(relinked).todo.result, '도착 시간 조율')
assert.equal(linked(relinked).todo.date, '2027-05-23')
assert(linked(relinked).todo.checked)
assert.throws(() => setTodoLink(connected, relinked, 'venue', 'venue'))
assert.throws(() => setTodoLink(connected, relinked, 'venue', 'invalid'))
setTodoLink(connected, relinked, 'guests', '')
assert.equal(linked(relinked).task, guests)
assert(!linked(relinked).todo.related)
assert(!connected.todoLinks[relinked])
setTodoLink(connected, relinked, 'studio', 'venue')
removeTodo(connected, studio, relinked)
assert(!connected.todoLinks[relinked] && !linked(relinked))
assert.deepEqual(timeline(JSON.parse(JSON.stringify(connected))), timeline(connected))

// Presentation-only ordering is independent of deadlines, IDs and photo references.
const orderData = initialPrep()
const one = saveTodo(orderData, venue, '블로그에 웨딩홀 계약 후기 작성')
const unrelated = saveTodo(orderData, venue, '주차 안내 받기')
const two = saveTodo(orderData, venue, '카페에 후기 올리기')
const three = saveTodo(orderData, venue, '리뷰 링크 전달')
const otherReview = saveTodo(orderData, studio, '촬영 후기 작성')
setTodoSchedule(orderData, venue, one, '2027-02-03', '17:00')
setTodoSchedule(orderData, venue, two, '2027-04-13', '')
setTodoResult(orderData, venue, two, '승인 완료')
checkTodo(orderData, venue, two, true)
setResultImages(orderData, venue, two, [a])
const chronological = timeline(orderData)
assert.deepEqual(orderedTodos(orderData), chronological)
const ids = list => list.map(e => e.todo.id)
const previousOrder = ids(chronological)
const requested = [three, two, one, unrelated, 'venue.contract']
setTodoOrder(orderData, requested)
assert.deepEqual(timeline(orderData), chronological)
assert.deepEqual(ids(orderedTodos(orderData)).filter(id => requested.includes(id)), requested)
assert.deepEqual(orderedTodos(JSON.parse(JSON.stringify(orderData))), orderedTodos(orderData))
for (const [index, id] of previousOrder.entries()) {
  if (!requested.includes(id)) assert.equal(orderData.todoOrder[index], id)
}
assert.throws(() => setTodoOrder(orderData, [one, one]))
assert.throws(() => setTodoOrder(orderData, [one, 'unknown']))
assert.deepEqual(ids(orderedTodos(orderData)).filter(id => requested.includes(id)), requested)
setTodoOrder(orderData, [two, three, one])
saveTodo(orderData, venue, '리뷰 등록 확인', two)
// Only the old multi-part venue event is combined, with the same manual slot.
const oldReviews = structuredClone(orderData)
const merged = mergeVenueReviews(orderData)
assert.deepEqual(orderData, oldReviews)
const mergedRow = data => orderedTodos(data).find(e => e.todo.id === two)?.todo
assert.equal(mergedRow(merged).text, '웨딩홀 후기 쓰기')
assert.equal(mergedRow(merged).date, '2027-02-03')
assert.equal(mergedRow(merged).time, '17:00')
assert(!mergedRow(merged).checked)
assert.equal(mergedRow(merged).result, '승인 완료')
assert.deepEqual(mergedRow(merged).resultImages, [a])
assert.deepEqual(merged.todoOrder, orderData.todoOrder.filter(id => id !== one && id !== three))
assert(!merged.checked.includes(two))
assert.equal(merged.details.venue.memos.at(-1).text, '리뷰 등록 확인 · 2027-04-13 · 완료')
assert.deepEqual(merged.details.studio, orderData.details.studio)
assert.equal(merged.venueReviewHistory.length, 3)
assert.deepEqual(merged.venueReviewHistory[0].photos, [a])
assert.deepEqual(merged.venueReviewHistory[0].schedule, { date: '2027-04-13' })
assert.deepEqual(mergeVenueReviews(merged), merged)
const mergedAgain = JSON.parse(JSON.stringify(merged))
saveTodo(mergedAgain, venue, '내 후기 일정', two)
const later = saveTodo(mergedAgain, venue, '블로그 후기 요청')
assert.deepEqual(mergeVenueReviews(mergedAgain), mergedAgain)
assert.equal(mergedRow(mergedAgain).text, '내 후기 일정')
removeTodo(mergedAgain, venue, two)
assert(!mergedRow(mergeVenueReviews(mergedAgain)))
assert(timeline(mergedAgain).some(e => e.todo.id === later))

const plain = initialPrep()
assert.deepEqual(mergeVenueReviews(plain), initialPrep())
const firstReview = saveTodo(plain, venue, '인스타에 사진 올리기')
const moveReview = saveTodo(plain, venue, '스튜디오 후기')
setTodoLink(plain, moveReview, 'studio', 'venue')
saveTodo(plain, venue, '예식장 후기 상담', 'venue.contract')
assert.deepEqual(mergeVenueReviews(plain), plain)
const secondReview = saveTodo(plain, venue, '웨딩홀 리뷰 링크 보내기')
const simplified = mergeVenueReviews(plain)
assert(!simplified.details.venue.memos)
assert(!simplified.details.venue.results)
assert.equal(simplified.details.venue.todos.length, 2)
assert.equal(simplified.details.venue.todos[0].id, firstReview)
assert.equal(simplified.details.venue.todos[1].id, moveReview)
assert.equal(timeline(simplified).find(e => e.todo.id === 'venue.contract').todo.text, '예식장 후기 상담')
checkTodo(plain, venue, firstReview, true)
checkTodo(plain, venue, secondReview, true)
setResultImages(plain, venue, firstReview, [a])
setResultImages(plain, venue, secondReview, [a, b])
setTodoResult(plain, venue, firstReview, '작성함')
setTodoResult(plain, venue, secondReview, '전달함')
const doneReviews = mergeVenueReviews(plain)
assert.deepEqual(doneReviews.checked, [firstReview])
assert.deepEqual(doneReviews.details.venue.resultImages, { [firstReview]: [a, b] })
assert.deepEqual(doneReviews.details.venue.results, { [firstReview]: '작성함\n전달함' })
assert(!doneReviews.details.venue.memos)
setTodoResult(plain, venue, secondReview, '가'.repeat(500))
const longReviews = mergeVenueReviews(plain)
assert.equal(longReviews.details.venue.results[firstReview], '작성함')
assert.equal(longReviews.details.venue.memos.at(-1).text, '가'.repeat(500))

const more = saveTodo(orderData, venue, '식권 단가 확인')
assert.equal(orderedTodos(orderData).at(-1).todo.id, more)
removeTodo(orderData, venue, two)
assert(!orderData.todoOrder.includes(two))
assert(orderedTodos(orderData).some(e => e.todo.id === otherReview))
console.log('Verified chronological preparation categories, v1 compatibility, venue, fields, timeline, edits, linked records, archived checks, deadlines, manual order and one-time review consolidation')
