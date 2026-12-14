import assert from 'node:assert/strict'
import { planFromSheets, readPlan } from '../src/lib/plan-import.ts'

// Fictional input cells only. No source workbook is needed by the build.
const venue = Array.from({ length: 21 }, () => [])
for (const [row, label, value] of [
  [6, '웨딩홀명', '예시 홀'], [7, '예식일시', new Date('2030-01-01T11:00:00Z')],
  [8, '담당자·연락처', 'OMIT'], [11, '대인 식대(원)', '10,000'], [12, '소인 식대(원)', 0],
  [13, '보증인원(명)', 60], [14, '소인 보증인원 산입', '미포함'],
  [18, '대관료(원)', 100], [19, '기타 비용(원)', 200], [20, '할인액(원)', 300], [21, '계약금·기납부액(원)', 400],
]) venue[row - 1] = [null, label, null, null, value]

const header = ['No', '측', '분류', '하객명·그룹명', '청첩장 종류', '실물 전달 시 부수', '참석확률',
  '대인', '소인', '실제 참석', '실제 대인', '실제 소인', '축의금(원)', '비고']
const empty = [[], [], [], [], [], header]
const first = [1, '신랑', '친구', '예시', '실물', 2, '80%', 3, 0, '참석', 1, 0, 0, 'OMIT', 'OMIT']
const groom = [...empty, first, [], [2, '신랑', '친구', '예시', '모바일', null, 0, 1]]
const bride = [...empty, [null, null, '직장'], [1, '신부', '가족', '예시', '실물', null, 0.5, 2, 1]]
const summary = []
summary[43] = [null, 'OMIT', null, null, null, 999, null, '여분(부)', 5]
const plan = planFromSheets(venue, groom, bride, summary)
assert.deepEqual(plan.rows.map(r => [r.side, r.row, r.name]), [
  ['groom', 7, '예시'], ['groom', 9, '예시'], ['bride', 7, ''], ['bride', 8, '예시'],
])
assert.deepEqual(plan.rows[0], {
  side: 'groom', row: 7, category: '친구', name: '예시', invitation: '실물', copies: 2,
  probability: 0.8, adults: 3, children: 0, actual: '참석', actualAdults: 1, actualChildren: 0, gift: 0,
})
assert.equal(plan.rows[1].gift, null)
assert.equal(plan.rows[1].probability, 0)
assert.equal(plan.rows[2].probability, null)
assert.equal(plan.rows[3].probability, 0.5)
assert.deepEqual(plan.contract, {
  venue: '예시 홀', date: '2030-01-01 11:00', adultPrice: 10000, childPrice: 0,
  guarantee: 60, includeChildren: false, rent: 100, extras: 200, discount: 300, prepaid: 400, extraCopies: 5,
})
assert(!JSON.stringify(plan).includes('OMIT'))
assert.equal(planFromSheets(venue, groom, empty).contract.extraCopies, null)
assert.throws(() => planFromSheets(venue, empty, empty), /하객명/)
assert.throws(() => planFromSheets(venue, groom, []), /신부측명단.*6행/)
assert.throws(() => planFromSheets([], groom, bride), /웨딩홀 계약정보/)
for (const [column, value, ref] of [[6, '120%', /G7/], [7, -1, /H7/], [12, '1,0', /M7/]]) {
  const broken = [...first]
  broken[column] = value
  assert.throws(() => planFromSheets(venue, [...empty, broken], empty), ref)
}
await assert.rejects(readPlan(new File(['bad'], 'broken.xlsx')), /엑셀 파일을 읽지 못했어요/)
await assert.rejects(readPlan(new File(['bad'], 'broken.xls')), /xlsx/)
await assert.rejects(readPlan(new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'large.xlsx')), /5MB/)
console.log('Verified sheet mapping, empty cells, original row numbers, private fields, and import errors.')
