import assert from 'node:assert/strict'
import { tasks } from '../src/data/preparation.ts'
import { describe, dueText, initialPrep, progress, stepKey, toggle } from '../src/lib/preparation.ts'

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
console.log('Verified preparation groups, progress, optional tasks, settings and calendar deadlines')
