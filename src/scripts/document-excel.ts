import type { SheetPage, SheetRequest } from '../lib/excel-preview'

function renderGrid(data: SheetPage, label: string) {
  const table = document.createElement('table')
  table.setAttribute('aria-label', label)
  const head = table.createTHead().insertRow()
  for (const column of ['', ...data.columns]) {
    const th = document.createElement('th')
    th.scope = 'col'
    th.textContent = column
    head.append(th)
  }
  const body = table.createTBody()
  for (const row of data.rows) {
    const tr = body.insertRow()
    const th = document.createElement('th')
    th.scope = 'row'
    th.textContent = String(row.number)
    tr.append(th)
    for (const cell of row.cells) {
      if (!cell) continue
      const td = tr.insertCell()
      // Workbook HTML and links never become markup or navigation.
      td.textContent = cell.text
      if (cell.numeric) td.className = 'numeric'
      if (cell.width && cell.width > 1) td.colSpan = cell.width
      if (cell.height && cell.height > 1) td.rowSpan = cell.height
    }
  }
  return table
}

export function showExcel(file: Blob, signal: AbortSignal) {
  const panel = document.getElementById('doc-excel')!
  const grid = document.getElementById('doc-grid')!
  const status = document.getElementById('doc-excel-status')!
  const preview = document.getElementById('doc-preview')!
  const error = document.getElementById('doc-error')!
  const sheet = document.querySelector<HTMLSelectElement>('#doc-sheet')!
  const rows = document.querySelector<HTMLSelectElement>('#doc-rows')!
  const columns = document.querySelector<HTMLSelectElement>('#doc-columns')!
  const hint = document.getElementById('doc-scroll-hint')!
  const resize = new ResizeObserver(() => { hint.hidden = grid.scrollWidth <= grid.clientWidth + 1 })
  const controls = [sheet, rows, columns]
  let worker: Worker | undefined
  let timer: number

  function clear() {
    window.clearTimeout(timer)
    worker?.terminate()
    worker = undefined
    resize.disconnect()
    hint.hidden = true
    panel.hidden = true
    status.textContent = ''
    grid.replaceChildren()
    for (const control of controls) {
      control.onchange = null
      control.replaceChildren()
    }
  }

  function fail() {
    if (signal.aborted) return
    clear()
    preview.textContent = ''
    error.textContent = '이 엑셀 파일은 미리볼 수 없어요. 원본을 저장해 엑셀에서 열어 주세요.'
  }

  function request(position: SheetRequest, bytes?: ArrayBuffer) {
    for (const control of controls) control.disabled = true
    timer = window.setTimeout(fail, 30000)
    worker?.postMessage({ ...position, file: bytes }, bytes ? [bytes] : [])
  }

  function setRanges(select: HTMLSelectElement, labels: string[], unit: string) {
    select.hidden = labels.length < 2
    select.replaceChildren(...labels.map(label => new Option(label + unit)))
  }

  signal.addEventListener('abort', clear, { once: true })
  preview.textContent = '엑셀 파일을 읽고 있어요…'
  try {
    // Vite emits a separate same-origin worker. Terminating it releases the
    // workbook even if the user closes the dialog in the middle of parsing.
    worker = new Worker(new URL('./document-excel.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = worker.onmessageerror = fail
    let previousSheet = -1
    worker.onmessage = ({ data }: MessageEvent<SheetPage | null>) => {
      if (signal.aborted || !worker) return
      window.clearTimeout(timer)
      if (!data) return fail()
      if (!sheet.length) sheet.replaceChildren(...data.names.map(name => new Option(name)))
      if (sheet.selectedIndex !== previousSheet) {
        previousSheet = sheet.selectedIndex
        setRanges(rows, data.rowRanges, '행')
        setRanges(columns, data.columnRanges, '열')
      }
      for (const control of controls) control.disabled = false
      sheet.disabled = data.names.length < 2
      status.textContent = data.rowCount.toLocaleString('ko-KR') + '행 · ' + data.columnCount.toLocaleString('ko-KR') + '열'
      grid.toggleAttribute('data-empty', !data.rows.length)
      grid.replaceChildren(data.rows.length ? renderGrid(data, sheet.value) : '표시할 내용이 없는 시트예요.')
      preview.textContent = ''
      panel.hidden = false
      grid.scrollTo(0, 0)
      resize.observe(grid)
      hint.hidden = grid.scrollWidth <= grid.clientWidth + 1
    }
    sheet.onchange = () => request({ sheet: sheet.selectedIndex, row: 0, column: 0 })
    rows.onchange = columns.onchange = () => request({
      sheet: sheet.selectedIndex, row: rows.selectedIndex, column: columns.selectedIndex,
    })
    void file.arrayBuffer().then(bytes => {
      if (!signal.aborted) request({ sheet: 0, row: 0, column: 0 }, bytes)
    }).catch(fail)
  } catch {
    fail()
  }
}
