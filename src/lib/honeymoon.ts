// Calendar days and clock times are local to each stop. Keep them as plain strings,
// even when the couple opens the itinerary in a different time zone.
export type TripEntry = {
  id: string
  date: string
  time: string
  type: string
  title: string
  place: string
  memo: string
}

export const tripTypes = ['이동', '숙소', '관광', '식사', '휴식', '기타']
const dayMs = 86_400_000
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC',
})

function validDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000') &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

export function tripDate(value: string, includeYear = true) {
  if (!validDate(value)) return ''
  return (includeYear ? value.slice(0, 4) + '년 ' : '') + dateFormat.format(Date.parse(value))
}

export function editTrip(items: TripEntry[], current: TripEntry | null, fields: FormData | null) {
  const updated = items.slice()
  const index = current ? items.findIndex(item => item.id === current.id) : items.length
  if (current && (index < 0 || (Object.keys(current) as (keyof TripEntry)[]).some(k => items[index][k] !== current[k]))) {
    throw new Error('일정이 변경됐어요. 최신 일정을 다시 열어 주세요.')
  }
  if (!fields) {
    if (!current) throw new Error('삭제할 일정을 선택해 주세요.')
    updated.splice(index, 1)
    return updated
  }
  const read = (key: string) => String(fields.get(key) ?? '').trim()
  const date = read('date'), time = read('time'), type = read('type')
  const title = read('title'), place = read('place'), memo = read('memo')
  if (!title || title.length > 100) throw new Error('일정 이름을 100자 이내로 적어 주세요.')
  if (place.length > 200 || memo.length > 1000) throw new Error('장소는 200자, 메모는 1,000자 이내로 적어 주세요.')
  if (!tripTypes.includes(type)) throw new Error('일정 종류를 선택해 주세요.')
  if (date && !validDate(date)) throw new Error('날짜를 확인해 주세요.')
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('시각을 확인해 주세요.')
  updated[index] = { id: current?.id ?? crypto.randomUUID(), title, date, time, type, place, memo }
  return updated
}

export function tripDays(items: TripEntry[], fields: Record<string, string>) {
  const start = validDate(fields.departure) ? fields.departure : ''
  const end = validDate(fields.return) ? fields.return : ''
  const length = start && end ? (Date.parse(end) - Date.parse(start)) / dayMs + 1 : null
  const invalid = length !== null && length < 1
  const buckets = new Map<string, TripEntry[]>()
  // Show empty days as planning slots, without rendering years of blank rows
  // when a year was mistyped or the itinerary spans several months.
  if (start) buckets.set(start, [])
  if (end) buckets.set(end, [])
  if (length && length <= 35) {
    for (let i = 1; i < length - 1; i++) {
      buckets.set(new Date(Date.parse(start) + i * dayMs).toISOString().slice(0, 10), [])
    }
  }
  for (const item of items) {
    const key = item.date || ''
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(item)
  }
  const order = (a: string, b: string) => a === b ? 0 : (a || '~') > (b || '~') ? 1 : -1
  const days = [...buckets].sort(([a], [b]) => order(a, b)).map(([date, entries]) => {
    const outside = !!date && !invalid && (!!start && date < start || !!end && date > end)
    return {
      date, outside,
      number: date && start && !outside && !invalid ? (Date.parse(date) - Date.parse(start)) / dayMs + 1 : null,
      entries: entries.sort((a, b) => order(a.time, b.time)),
    }
  })
  return { start, end, length, invalid, days }
}
