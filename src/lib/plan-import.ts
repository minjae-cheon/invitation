import { readSheet, SheetNotFoundError, type SheetData } from 'read-excel-file/browser'
import type { PlanContract, PlanRow, PlanSide, WeddingPlan } from './wedding-plan'

const hall = '웨딩홀 계약정보'
const lists = { groom: '신랑측명단', bride: '신부측명단' }
// Only input columns C:M. B is derived from the tab, N is a private memo.
const headers = ['분류', '하객명·그룹명', '청첩장 종류', '실물 전달 시 부수', '참석확률',
  '대인', '소인', '실제 참석', '실제 대인', '실제 소인', '축의금(원)']

function text(value: unknown) {
  return String(value ?? '').trim()
}

// Empty cells are deliberately not converted to 0 (especially gifts and attendance).
function whole(cell: unknown, address: string) {
  const value = text(cell)
  if (!value) return null
  const n = Number(value.replaceAll(',', ''))
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) || !Number.isSafeInteger(n)) {
    throw new Error(`${address}에 0 이상의 정수를 입력해 주세요.`)
  }
  return n
}

function probability(cell: unknown, address: string) {
  const value = text(cell)
  if (!value) return null
  const n = value.endsWith('%') ? Number(value.slice(0, -1)) / 100 : Number(value)
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)%?$/.test(value) || n > 1) {
    throw new Error(`${address}의 참석확률을 0~1 또는 0~100%로 입력해 주세요.`)
  }
  return n
}

function guests(data: SheetData, side: PlanSide) {
  const tab = lists[side]
  if (!headers.every((label, i) => text(data[5]?.[i + 2]) === label)) {
    throw new Error(`${tab}의 6행 열 제목과 순서를 원본 양식과 맞춰 주세요.`)
  }
  const rows: PlanRow[] = []
  for (let i = 6; i < data.length; i++) {
    const cells = data[i]
    if (!cells.slice(2, 13).some(cell => text(cell))) continue
    const row = i + 1
    const number = (column: number) => whole(cells[column], `${tab} ${String.fromCharCode(65 + column)}${row}`)
    rows.push({
      side, row, category: text(cells[2]), name: text(cells[3]), invitation: text(cells[4]),
      copies: number(5), probability: probability(cells[6], `${tab} G${row}`),
      adults: number(7), children: number(8), actual: text(cells[9]),
      actualAdults: number(10), actualChildren: number(11), gift: number(12),
    })
  }
  return rows
}

function contract(data: SheetData, summary: SheetData): PlanContract {
  function field(row: number, label: string) {
    if (text(data[row - 1]?.[1]) !== label) {
      throw new Error(`${hall} B${row}에 ‘${label}’ 항목이 있는지 확인해 주세요.`)
    }
    return data[row - 1][4]
  }
  const number = (row: number, label: string) => whole(field(row, label), `${hall} E${row}`)
  const date = field(7, '예식일시')
  if (date instanceof Date && !Number.isFinite(date.getTime())) {
    throw new Error(`${hall} E7의 예식일시를 확인해 주세요.`)
  }
  const children = text(field(14, '소인 보증인원 산입'))
  if (children && children !== '미포함' && children !== '1명으로 포함') {
    throw new Error(`${hall} E14에서 소인 보증인원 산입 여부를 선택해 주세요.`)
  }
  return {
    venue: text(field(6, '웨딩홀명')),
    date: date instanceof Date ? date.toISOString().slice(0, 16).replace('T', ' ').replace(/ 00:00$/, '') : text(date),
    adultPrice: number(11, '대인 식대(원)'), childPrice: number(12, '소인 식대(원)'),
    guarantee: number(13, '보증인원(명)'), includeChildren: children ? children === '1명으로 포함' : null,
    rent: number(18, '대관료(원)'), extras: number(19, '기타 비용(원)'),
    discount: number(20, '할인액(원)'), prepaid: number(21, '계약금·기납부액(원)'),
    // This is the sole manual field on the optional summary sheet.
    extraCopies: text(summary[43]?.[7]) === '여분(부)' ? whole(summary[43][8], '요약 I44') : null,
  }
}

export function planFromSheets(venue: SheetData, groom: SheetData, bride: SheetData, summary: SheetData = []): WeddingPlan {
  const rows = [...guests(groom, 'groom'), ...guests(bride, 'bride')]
  if (!rows.some(row => row.name)) throw new Error('양측 명단에 하객명이나 그룹명을 한 건 이상 입력해 주세요.')
  if (rows.length > 6000) throw new Error('양측 명단을 합쳐 6,000행까지 불러올 수 있어요.')
  return { version: 1, rows, contract: contract(venue, summary) }
}

export async function readPlan(file: File): Promise<WeddingPlan> {
  if (!/\.xlsx$/i.test(file.name)) throw new Error('구글 시트에서 Microsoft Excel(.xlsx)로 다운로드해 주세요.')
  if (file.size > 5 * 1024 * 1024) throw new Error('5MB 이하의 엑셀 파일을 선택해 주세요.')
  async function sheet(name: string) {
    try {
      return await readSheet(file, name)
    } catch (error) {
      if (error instanceof SheetNotFoundError) {
        if (name === '요약') return []
        throw new Error(`‘${name}’ 시트가 있는 파일을 선택해 주세요.`)
      }
      throw new Error('엑셀 파일을 읽지 못했어요. 구글 시트에서 .xlsx 파일을 다시 다운로드해 주세요.')
    }
  }
  return planFromSheets(await sheet(hall), await sheet(lists.groom), await sheet(lists.bride), await sheet('요약'))
}
