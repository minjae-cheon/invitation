import { read, utils, type CellObject, type WorkSheet } from 'xlsx'

// Keep large workbooks in the worker. Pass only a small rectangle to the DOM.
const pageRows = 100
const pageColumns = 32
export type SheetRequest = { sheet: number; row: number; column: number }
type Value = { text: string; numeric: boolean; height?: number; width?: number }
export type SheetPage = {
  names: string[]
  rowCount: number
  columnCount: number
  rowRanges: string[]
  columnRanges: string[]
  columns: string[]
  rows: { number: number; cells: (Value | null)[] }[]
}

function value(cell?: CellObject): Value {
  // Use Excel's saved display values, including date formats and leading zeros.
  // A formula without a cached result is shown as inert text.
  const text = cell?.v == null && cell?.f ? '=' + cell.f : cell?.w ?? String(cell?.v ?? '')
  return { text, numeric: cell?.t === 'n' }
}

function ranges(values: number[], step: number, label: (value: number) => string) {
  const labels: string[] = []
  for (let i = 0; i < values.length; i += step) {
    const start = label(values[i])
    const end = label(values[Math.min(i + step, values.length) - 1])
    labels.push(start === end ? start : start + '–' + end)
  }
  return labels
}

function indexes(sheet: WorkSheet) {
  const rows = new Set<number>()
  const columns = new Set<number>()
  // A workbook's declared range can include many thousands of blank styled
  // cells. Only index cells with content, retaining their Excel coordinates.
  for (const key of Object.keys(sheet)) {
    if (key.startsWith('!')) continue
    const cell: CellObject = sheet[key]
    if (cell.v == null && !cell.f) continue
    const { r, c } = utils.decode_cell(key)
    if (sheet['!rows']?.[r]?.hidden || sheet['!cols']?.[c]?.hidden) continue
    rows.add(r)
    columns.add(c)
  }
  const sorted = (set: Set<number>) => [...set].sort((a, b) => a - b)
  const rr = sorted(rows)
  const cc = sorted(columns)
  return { rows: rr, columns: cc, rowRanges: ranges(rr, pageRows, r => String(r + 1)),
    columnRanges: ranges(cc, pageColumns, utils.encode_col) }
}

export function openWorkbook(bytes: ArrayBuffer) {
  // Reject other content before the reader can treat a non-Excel file as CSV.
  const header = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 8))
  const starts = (...prefix: number[]) => prefix.every((v, i) => header[i] === v)
  if (!starts(0x50, 0x4b, 3, 4) && !starts(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1)
    && !(header[0] === 9 && [0, 2, 4, 8].includes(header[1]))) throw new Error('Invalid workbook')
  const book = read(bytes, {
    type: 'array', cellHTML: false, cellStyles: true, dateNF: 'yyyy-mm-dd', nodim: true,
  })
  const names = book.SheetNames.filter((name, i) =>
    !book.Workbook?.Sheets?.[i]?.Hidden && book.Sheets[name] && (!book.Sheets[name]['!type'] || book.Sheets[name]['!type'] === 'sheet'))
  if (!names.length) throw new Error('No visible worksheets')
  let current: WorkSheet | undefined
  let index: ReturnType<typeof indexes>
  return ({ sheet, row, column }: SheetRequest): SheetPage => {
    const source = book.Sheets[names[sheet]]
    if (source !== current) {
      current = source
      index = indexes(source)
    }
    const rr = index.rows.slice(row * pageRows, (row + 1) * pageRows)
    const cc = index.columns.slice(column * pageColumns, (column + 1) * pageColumns)
    const columns = cc.map(c => utils.encode_col(c))
    const rows: SheetPage['rows'] = rr.map(r => ({
      number: r + 1, cells: columns.map(letter => value(source[letter + (r + 1)])),
    }))
    // Clip merges to this page; never read an anchor from a hidden row/column.
    for (const { s, e } of source['!merges'] ?? []) {
      if (!rr.length || e.r < rr[0] || s.r > rr.at(-1)! || e.c < cc[0] || s.c > cc.at(-1)!) continue
      if (source['!rows']?.[s.r]?.hidden || source['!cols']?.[s.c]?.hidden) continue
      const top = rr.findIndex(r => r >= s.r)
      const left = cc.findIndex(c => c >= s.c)
      if (rr[top] > e.r || cc[left] > e.c) continue
      const width = cc.filter(c => c >= s.c && c <= e.c).length
      const height = rr.filter(r => r >= s.r && r <= e.r).length
      for (let r = top; r < top + height; r++) rows[r].cells.fill(null, left, left + width)
      rows[top].cells[left] = { ...value(source[utils.encode_cell(s)]), width, height }
    }
    return {
      names, rows, columns, rowCount: index.rows.length, columnCount: index.columns.length,
      rowRanges: index.rowRanges, columnRanges: index.columnRanges,
    }
  }
}
