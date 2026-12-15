import assert from 'node:assert/strict'
import { utils, write } from 'xlsx'
import { openWorkbook } from '../src/lib/excel-preview.ts'

const first = { sheet: 0, row: 0, column: 0 }
const book = utils.book_new()
const estimate = utils.aoa_to_sheet([
  ['예식 견적'],
  ['예식일', '식대', '확인', '번호', '합계'],
  [{ t: 'n', v: 46550, z: 'yyyy-mm-dd' }, { t: 'n', v: 70000, z: '#,##0"원"' },
    false, { t: 'n', v: 21, z: '00000' }, { t: 'n', f: 'B3*2', v: 140000 }],
  ['<b>할인</b>', 0],
])
estimate['!merges'] = [utils.decode_range('A1:E1')]
utils.book_append_sheet(book, estimate, '견적서')
const large = utils.aoa_to_sheet(Array.from({ length: 105 }, (_, row) =>
  Array.from({ length: 35 }, (_, col) => row + ',' + col)))
large['!rows'] = [{ hidden: true }]
large['!cols'] = [{ hidden: true }]
utils.book_append_sheet(book, large, '목록')
utils.book_append_sheet(book, utils.aoa_to_sheet([]), '빈 시트')
utils.book_append_sheet(book, utils.aoa_to_sheet([['숨김']]), '비공개')
utils.book_set_sheet_visibility(book, 3, 1)

for (const bookType of ['xlsx', 'xls']) {
  const bytes = write(book, { type: 'array', bookType })
  const page = openWorkbook(bytes)
  const result = page(first)
  assert.deepEqual(result.names, ['견적서', '목록', '빈 시트'])
  assert.equal(result.rows[0].cells[0].width, 5)
  assert.equal(result.rows[0].cells[1], null)
  assert.deepEqual(result.rows[2].cells.map(c => c.text), ['2027-06-12', '70,000원', 'FALSE', '00021', '140000'])
  assert.equal(result.rows[3].cells[0].text, '<b>할인</b>')
  assert.equal(result.rows[3].cells[1].text, '0')
  const listing = page({ ...first, sheet: 1 })
  assert.equal(listing.rows.length, 100)
  assert.equal(listing.columns.length, 32)
  assert.equal(listing.rowRanges.length, 2)
  assert.equal(listing.columnRanges.length, 2)
  assert.equal(page({ sheet: 1, row: 1, column: 1 }).rows.at(-1).cells.at(-1).text, '104,34')
  assert.equal(page({ ...first, sheet: 2 }).rows.length, 0)
  assert.deepEqual(page(first), result)
  if (bookType === 'xlsx') {
    assert.equal(listing.rows[0].number, 2)
    assert.equal(listing.columns[0], 'B')
  }
}
assert.throws(() => openWorkbook(new TextEncoder().encode('not an Excel file').buffer))
assert.throws(() => openWorkbook(Uint8Array.of(80, 75, 3, 4, 0).buffer))
console.log('Verified Excel previews, sheet switching, number formats, merged cells, paging and invalid files')
