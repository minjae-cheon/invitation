// Empty cells are deliberately not converted to 0 (especially gifts and attendance).
export function whole(cell: unknown, address: string) {
  const value = String(cell ?? '').trim()
  if (!value) return null
  const n = Number(value.replaceAll(',', ''))
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(value) || !Number.isSafeInteger(n)) {
    throw new Error(`${address}에 0 이상의 정수를 입력해 주세요.`)
  }
  return n
}
