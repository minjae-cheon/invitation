import assert from 'node:assert/strict'
import { tasks } from '../src/data/preparation.ts'
import {
  checkTodo, describe, dueText, fieldValue, initialPrep, progress, removeMemo, removeTodo,
  restoreTodos, saveMemo, saveTodo, setField, stepKey, toggle,
} from '../src/lib/preparation.ts'

assert.equal(tasks.length, 18)
assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length)
assert.deepEqual(tasks.filter(t => t.phase === 3).map(t => t.id), ['hair', 'snap'])
assert.deepEqual(tasks.filter(t => t.due).map(t => t.due), ['05-12', '05-15'])
const keys = tasks.flatMap(t => t.steps.map(([step]) => stepKey(t, step)))
assert.equal(new Set(keys).size, keys.length)
assert(tasks.every(t => t.steps.length))

const data = initialPrep(new URLSearchParams({ studio: ' 예시 작가 ', guarantee: '80' }))
assert.equal(data.studio, '예시 작가')
assert.equal(initialPrep().guarantee, null)
assert.equal(initialPrep(new URLSearchParams({ guarantee: '-2' })).guarantee, null)
assert.equal(describe('{studio} · {venue} · 보증{guarantee}', data, '예식장'), '예시 작가 · 예식장 · 보증 80명')
for (const task of tasks) for (const [, line] of task.steps) assert(!describe(line, data, '홀').includes('{'))
assert.equal(progress(data).total, 16)
assert.equal(progress(data).completed, 0)
const first = tasks[0]
data.checked = toggle(data.checked, keys[0], true)
assert.equal(progress(data).items[0].next[0], first.steps[1][0])
assert.equal(progress(data).completed, 0)
data.checked = keys
data.skipped = ['hair', 'snap', first.id]
assert.equal(progress(data).completed, 16)
assert.equal(progress(data).items.filter(item => item.skipped).length, 2)
data.checked = toggle(data.checked, keys[0], false)
assert.equal(progress(data).completed, 15)
assert.equal(progress(data).items[0].next[0], first.steps[0][0])
assert.equal(dueText('2027-05-12', '2027-05-11'), '1일 남음')
assert.equal(dueText('2027-05-12', '2027-05-12'), '오늘 마감')
assert.equal(dueText('2027-05-12', '2027-05-13'), '기한 지남')

// Opening a v1 record with a single old memo must not write or migrate it.
const old = {
  version: 1, checked: ['studio.schedule'], skipped: ['hair'],
  studio: '이전 스튜디오', guarantee: 0, notes: { studio: '남긴 메모' },
}
const draft = structuredClone(old)
const guests = tasks.find(task => task.id === 'guests')
const item = task => progress(draft).items.find(row => row.task === task)
assert.equal(item(first).todos[0].checked, true)
assert.deepEqual(item(first).memos, [{ id: 'studio', text: '남긴 메모' }])
assert.equal(fieldValue(draft, first, 'studio'), old.studio)
assert.equal(fieldValue(draft, guests, 'guarantee'), '0')
assert.deepEqual(draft, old)

for (const task of tasks) {
  const keys = task.fields.map(f => f.key)
  assert(keys.length >= 3 && keys.length <= 6)
  assert.equal(new Set(keys).size, keys.length)
  for (const field of task.fields) {
    const value = { number: '2', date: '2027-05-01', time: '08:30' }[field.type] ?? '예약 완료'
    setField(draft, task, field.key, ' ' + value + ' ')
    assert.equal(fieldValue(draft, task, field.key), value)
    setField(draft, task, field.key, ' ')
    assert.equal(fieldValue(draft, task, field.key), '')
  }
}
assert.equal(draft.guarantee, null)
setField(draft, guests, 'guarantee', '250')
setField(draft, first, 'studio', '새 스튜디오')
assert.equal(draft.guarantee, 250)
assert.equal(draft.studio, '새 스튜디오')
assert.throws(() => setField(draft, first, 'unknown', '내용'))
assert.throws(() => setField(draft, first, 'studio', '일'.repeat(41)))
assert.throws(() => setField(draft, first, 'shootDate', '2027-02-29'))
assert.throws(() => setField(draft, first, 'shootTime', '24:00'))
for (const number of ['-1', '2.5', '100000', '1e2']) {
  assert.throws(() => setField(draft, guests, 'guarantee', number))
}
assert.equal(draft.guarantee, 250)

const memo = saveMemo(draft, first, '추가한 메모')
const second = saveMemo(draft, first, '추가한 메모')
assert.notEqual(memo, second)
assert.equal(saveMemo(draft, first, '편집한 메모', 'studio'), 'studio')
assert.equal(saveMemo(draft, first, '두 번째', memo), memo)
assert.deepEqual(item(first).memos.map(m => m.text), ['편집한 메모', '두 번째', '추가한 메모'])
removeMemo(draft, first, 'studio')
removeMemo(draft, first, memo)
assert.deepEqual(item(first).memos, [{ id: second, text: '추가한 메모' }])
assert.throws(() => saveMemo(draft, guests, '엉뚱한 항목', second))
assert.throws(() => saveMemo(draft, first, ' '))
assert.throws(() => saveMemo(draft, first, '가'.repeat(501)))

// Default steps can be renamed, removed and restored. Custom steps use their own IDs.
const original = item(first).todos[0].id
assert.equal(saveTodo(draft, first, '촬영일 조정', original), original)
assert.equal(item(first).todos[0].text, '촬영일 조정')
assert(item(first).todos[0].edited && item(first).todos[0].checked)
for (const todo of item(first).todos) removeTodo(draft, first, todo.id)
assert.equal(item(first).todos.length, 0)
assert.equal(item(first).done, false)
assert.equal(item(first).count, 0)
assert(item(first).canRestore)
assert.throws(() => checkTodo(draft, first, original, true))
const todo = saveTodo(draft, first, '휴가 신청')
assert.equal(item(first).next[1], '휴가 신청')
checkTodo(draft, first, todo, true)
assert(item(first).done)
assert.equal(progress(draft).completed, 1)
const same = saveTodo(draft, first, '휴가 신청')
assert.equal(progress(draft).completed, 0)
assert.equal(saveTodo(draft, first, '휴가 확인', todo), todo)
assert.deepEqual(item(first).todos.map(t => t.checked), [true, false])
assert.throws(() => removeTodo(draft, guests, todo))
assert.throws(() => saveTodo(draft, first, ''))
assert.throws(() => saveTodo(draft, first, '가'.repeat(201)))
removeTodo(draft, first, todo)
assert(!draft.checked.includes(todo))
restoreTodos(draft, first)
assert.equal(item(first).canRestore, false)
assert(item(first).todos[0].checked)
assert.equal(item(first).todos[0].text, '촬영일 조정')
assert.equal(item(first).todos.at(-1).id, same)
assert.equal(item(first).todos.length, first.steps.length + 1)
assert.deepEqual(progress(JSON.parse(JSON.stringify(draft))), progress(draft))
assert.deepEqual(item(guests).memos, [])
assert.deepEqual(old.notes, { studio: '남긴 메모' })
console.log('Verified preparation fields, checklist edits, progress, memo compatibility and calendar deadlines')
