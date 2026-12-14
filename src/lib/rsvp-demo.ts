import type { RSVP } from './supabase'
import type { Review, AdminRow } from './rsvp-admin'
import { wedding } from '../data/wedding'

// The demo never leaves this tab. No example names are accessible via the guest API.
type Entry = Omit<AdminRow, 'suspected'> & { version: number }
const slot = 'demo-responses:' + import.meta.env.BASE_URL + wedding.date
let fallback: Entry[] = []
export function demoEntries(): Entry[] {
  try {
    const data = JSON.parse(sessionStorage.getItem(slot) ?? '[]')
    if (Array.isArray(data)) return data
  } catch { /* Private browsing may disable storage. */ }
  return fallback
}

function store(rows: Entry[]) {
  fallback = rows
  try { sessionStorage.setItem(slot, JSON.stringify(rows)) } catch { /* page only */ }
}

export function saveDemo(id: string, input: RSVP, version: number) {
  const rows = demoEntries()
  const prev = rows.find(row => row.id === id)
  if (prev?.review === 'excluded') throw new Error('이 응답은 집계에서 제외됐어요. 신랑·신부에게 문의해 주세요.')
  if ((prev?.version ?? 0) !== version) throw new Error('응답이 변경됐어요. 다시 열어 확인해 주세요.')
  const now = new Date().toISOString()
  const review = prev?.side === input.side && prev.name === input.name ? prev.review : 'pending'
  store([{ ...input, id, review, created_at: prev?.created_at ?? now, updated_at: now,
    version: version + 1 }, ...rows.filter(row => row.id !== id)])
}

export function reviewDemo(id: string, review: Review) {
  store(demoEntries().map(row => row.id === id
    ? { ...row, review, updated_at: new Date().toISOString() } : row))
}
