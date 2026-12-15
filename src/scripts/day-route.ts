import { wedding } from '../data/wedding'
import type { Preparation } from '../lib/preparation'

const route = document.getElementById('day-route')!
const list = route.querySelector('ol')!
const dateLabel = route.querySelector('time')!
const dateFormat = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', timeZone: 'Asia/Seoul',
})

export function paintRoute(data: Preparation): string {
  const venue = data.details?.venue?.fields ?? {}
  const makeup = data.details?.makeup?.fields ?? {}
  const travel = data.details?.route?.fields ?? {}
  const date = venue.date ?? wedding.date
  const day = Date.parse(date)
  dateLabel.dateTime = Number.isFinite(day) ? date : ''
  dateLabel.textContent = Number.isFinite(day) ? dateFormat.format(day) : '날짜 미정'
  route.querySelector('[data-route-changing]')!.textContent = travel.changing || '미정'

  const events = [
    { id: 'start', time: makeup.start, name: '헤어·메이크업', place: [makeup.shop, makeup.location].filter(Boolean).join(' · ') },
    { id: 'finish', time: makeup.finish, name: '헤어·메이크업 종료', place: '' },
    { id: 'departure', time: travel.departure, name: '출발', place: travel.transport },
    { id: 'arrival', time: travel.arrival, name: '도착', place: venue.venue ?? wedding.venue },
    { id: 'ceremony', time: venue.time ?? wedding.time, name: '본식', place: venue.hall ?? wedding.hall },
  ]
  // Sort known times while keeping untimed milestones in their usual slots.
  const timed = events.filter(event => event.time).sort((a, b) => a.time.localeCompare(b.time))
  let index = 0
  const rows = events.map(slot => {
    const event = slot.time ? timed[index++] : slot
    const row = list.querySelector<HTMLLIElement>(`[data-route-step="${event.id}"]`)!
    row.toggleAttribute('data-timed', !!event.time)
    row.querySelector('[data-clock]')!.textContent = event.time || '미정'
    row.querySelector('p')!.textContent = event.place || ''
    return row
  })
  list.replaceChildren(...rows)

  const summary = timed.filter(event => event === timed[0] || event.id === 'arrival' || event.id === 'ceremony')
  if (!summary.length) return '당일 시간표'
  if (summary.length === 1 && summary[0].id === 'ceremony') {
    return [summary[0].time + ' 본식', venue.venue ?? wedding.venue].filter(Boolean).join(' · ')
  }
  return summary.map(event => event.time + ' ' + event.name).join(' · ')
}
