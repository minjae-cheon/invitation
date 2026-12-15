import { set_cptable } from 'xlsx'
import * as codepages from 'xlsx/dist/cpexcel.full.mjs'
import { openWorkbook, type SheetRequest } from '../lib/excel-preview'

// Legacy binary .xls files can use Korean code pages rather than Unicode.
set_cptable(codepages)
let page: ReturnType<typeof openWorkbook>
self.onmessage = ({ data }: MessageEvent<SheetRequest & { file?: ArrayBuffer }>) => {
  try {
    if (data.file) page = openWorkbook(data.file)
    self.postMessage(page(data))
  } catch {
    self.postMessage(null)
  }
}
