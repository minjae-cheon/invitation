export const wholePattern = /^(?:\d+|\d{1,3}(?:,\d{3})+)$/

// Regroup the digits without moving the caret to the end on a mid-field edit.
// Keep invalid or out-of-range input intact for whole() to report on save.
export function groupAmount(raw: string, caret = raw.length, inserted?: string | null) {
  if (inserted?.includes(',') && !wholePattern.test(inserted.trim())) return { value: raw, caret }
  const digits = raw.trim().replaceAll(',', '')
  if (!digits) return { value: '', caret: 0 }
  if (digits.length > 16 || !/^\d+$/.test(digits) || !Number.isSafeInteger(Number(digits))) return { value: raw, caret }
  // Retain trailing positions when replacing the first digit of e.g. 1,000,000.
  const value = digits.replace(/\B(?=(\d{3})+$)/g, ',')
  if (raw === value) return { value, caret }
  const right = raw.slice(caret).replace(/\D/g, '').length
  let position = Math.max(0, value.length - right - Math.floor(right / 3))
  if (raw[caret - 1] === ',' && value[position] === ',') position++
  return { value, caret: position }
}

// Empty cells are deliberately not converted to 0 (especially gifts and attendance).
export function whole(cell: unknown, address: string) {
  const value = String(cell ?? '').trim()
  if (!value) return null
  const n = Number(value.replaceAll(',', ''))
  if (!wholePattern.test(value) || !Number.isSafeInteger(n)) {
    throw new Error(`${address}에 0 이상의 정수를 입력해 주세요.`)
  }
  return n
}
