import { tasks, type PrepTask } from '../data/preparation.ts'

export type Preparation = {
  version: 1
  checked: string[]
  skipped: string[]
  notes: Record<string, string>
  studio: string
  guarantee: number | null
}
export type PrepSnapshot = { revision: number; updated_at: string | null; prep: Preparation | null }

export function initialPrep(params = new URLSearchParams()): Preparation {
  const headcount = params.get('guarantee') ?? ''
  return {
    version: 1, checked: [], skipped: [], notes: {},
    studio: (params.get('studio') ?? '').trim().slice(0, 40),
    guarantee: /^\d{1,5}$/.test(headcount) ? Number(headcount) : null,
  }
}

export const stepKey = (task: PrepTask, step: string) => task.id + '.' + step
export function progress(data: Preparation) {
  const items = tasks.map(task => {
    const steps = task.steps.filter(([key]) => !data.checked.includes(stepKey(task, key)))
    const optional = task.phase === 3
    const skipped = optional && data.skipped.includes(task.id)
    const done = !skipped && !steps.length
    return { task, optional, skipped, done, next: steps[0], count: task.steps.length - steps.length }
  })
  const core = items.filter(item => !item.optional)
  const completed = core.filter(item => item.done).length
  return { items, completed, total: core.length }
}

export function describe(text: string, data: Preparation, venue: string) {
  return text.replace('{venue}', () => venue)
    .replace('{studio}', () => data.studio || '스튜디오')
    .replace('{guarantee}', data.guarantee == null ? '' : ' ' + data.guarantee + '명')
}

export function dueText(iso: string, today: string) {
  // Compare calendar dates in Seoul, not elapsed time from the current hour.
  const days = (Date.parse(iso) - Date.parse(today)) / 86400000
  if (days === 0) return '오늘 마감'
  return days < 0 ? '기한 지남' : days + '일 남음'
}

export function toggle(list: string[], id: string, value: boolean) {
  const values = new Set(list)
  if (value) values.add(id)
  else values.delete(id)
  return [...values]
}
