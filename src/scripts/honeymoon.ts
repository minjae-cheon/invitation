import { editTrip, tripDate, tripDays, type TripEntry } from '../lib/honeymoon'

const get = <T extends HTMLElement = HTMLElement>(name: string) => document.getElementById('trip-' + name) as T
const clone = (name: string) => get<HTMLTemplateElement>(name).content.firstElementChild!.cloneNode(true) as HTMLElement

export function setupHoneymoon(save: (items: TripEntry[]) => Promise<boolean>, openTrip: () => void) {
  const add = get<HTMLButtonElement>('add')
  const dialog = get<HTMLDialogElement>('dialog')
  const form = get<HTMLFormElement>('form')
  const controls = form.querySelector('fieldset')!
  const error = get('error')
  const remove = get('delete')
  const list = get('days')
  let items: TripEntry[] | null = null
  let selection: TripEntry | null = null
  let serial = 0

  function confirmation(active: boolean) {
    get('question').hidden = get('confirm').hidden = !active
    get('save').hidden = active
    remove.hidden = active || !selection
    error.textContent = ''
    if (active) get('cancel').focus()
  }
  function close() {
    serial++
    selection = null
    dialog.close()
    form.reset()
    get('title').textContent = error.textContent = ''
    controls.disabled = false
  }
  function open(current: TripEntry | null, date = '') {
    if (!items || dialog.open) return
    selection = current
    get('title').textContent = current ? '일정 수정' : '일정 추가'
    confirmation(false)
    for (const input of form.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('[name]')) {
      input.value = current?.[input.name as keyof TripEntry] ?? (input.name === 'date' ? date : input.name === 'type' ? '기타' : '')
    }
    dialog.showModal()
    dialog.scrollTop = 0
  }
  async function commit(deleting: boolean) {
    if (!items || controls.disabled) return
    const ticket = serial
    try {
      const next = editTrip(items, selection, deleting ? null : new FormData(form))
      controls.disabled = true
      error.textContent = ''
      const saved = await save(next)
      if (ticket !== serial) return
      if (saved) close()
      else error.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
    } catch (problem) {
      if (ticket === serial) error.textContent = problem instanceof Error ? problem.message : '저장하지 못했어요.'
    } finally {
      if (ticket === serial) controls.disabled = false
    }
  }

  function paint(next: TripEntry[] | null, fields: Record<string, string>) {
    items = next
    const { start, end, days, length, invalid } = tripDays(items ?? [], fields)
    add.disabled = !items
    add.onclick = () => open(null, start)
    get('destination').textContent = fields.destination || '여행지 미정'
    const range = get('range')
    if (invalid) range.textContent = '여행 정보에서 출발일과 귀국일을 확인해 주세요.'
    else if (length === 1) range.textContent = tripDate(start) + ' · 당일'
    else if (length) {
      const until = tripDate(end, start.slice(0, 4) !== end.slice(0, 4))
      range.textContent = tripDate(start) + ' – ' + until + ' · ' + (length - 1) + '박 ' + length + '일'
    } else range.textContent = start ? tripDate(start) + ' 출발' : end ? tripDate(end) + ' 귀국' : '여행 날짜 미정'
    const bookings = document.querySelector<HTMLDListElement>('#honeymoon-panel dl')!
    bookings.hidden = true
    for (const dd of bookings.querySelectorAll<HTMLElement>('[data-booking]')) {
      const value = fields[dd.dataset.booking!] || ''
      dd.textContent = value
      dd.parentElement!.hidden = !value
      if (value) bookings.hidden = false
    }
    get('hint').textContent = !items ? '일정을 불러오지 못했어요. 새로고침해 주세요.'
      : !days.length ? '가고 싶은 곳부터 일정에 추가해 보세요. 날짜와 시간은 나중에 정해도 돼요.'
        : '여행지의 현지 시간 기준이에요. 일정을 누르면 수정할 수 있어요.'

    list.replaceChildren()
    if (!items) return
    for (const day of days) {
      const section = clone('day')
      section.dataset.tripDay = day.date
      const title = tripDate(day.date) || '날짜 미정'
      section.querySelector('[data-day-number]')!.textContent = day.outside ? '기간 외' : day.number ? day.number + '일차' : ''
      section.querySelector('[data-day-label]')!.textContent = title
      const button = section.querySelector<HTMLButtonElement>('[data-add-date]')!
      button.dataset.addDate = day.date
      button.setAttribute('aria-label', title + ' 일정 추가')
      button.onclick = () => open(null, day.date)
      const entries = section.querySelector('ol')!
      for (const item of day.entries) {
        const row = clone('entry')
        const edit = row.querySelector('button')!
        edit.dataset.tripEntry = item.id
        edit.onclick = () => open(item)
        row.querySelector('[data-time]')!.textContent = item.time || '미정'
        row.querySelector('[data-title]')!.textContent = item.title
        row.querySelector('[data-type]')!.textContent = item.type
        row.querySelector('[data-memo]')!.textContent = item.memo
        row.querySelector('[data-place]')!.textContent = item.place
        row.querySelector<HTMLElement>('.place')!.hidden = !item.place
        entries.append(row)
      }
      list.append(section)
    }
  }

  get('info').onclick = openTrip
  get('close').onclick = close
  get('cancel').onclick = () => get('confirm').hidden ? close() : confirmation(false)
  remove.onclick = () => confirmation(true)
  get('confirm').onclick = () => { void commit(true) }
  form.oninput = () => confirmation(false)
  form.onsubmit = event => {
    event.preventDefault()
    if (get('confirm').hidden) void commit(false)
  }
  dialog.oncancel = event => {
    event.preventDefault()
    if (!controls.disabled) close()
  }
  return {
    paint,
    clear() {
      close()
      paint(null, {})
    },
  }
}
