import { wedding, start } from '../data/wedding'
import { demoEntries, saveDemo } from './rsvp-demo'
import { supabase, supabaseUrl, type RSVP } from './supabase'

export type Saved = RSVP & { version: number }
const slot = ['invite', import.meta.env.BASE_URL, wedding.date, supabaseUrl || 'demo', 'edit'].join(':')
const retentionEnd = start.getTime() + 30 * 86400000

// In the connected version, only opaque edit keys persist here. Each member of a
// household gets a separate key. Never put one in a link, the DOM, or an error.
function availableStorage() {
  for (const area of supabase ? ['localStorage', 'sessionStorage'] as const : ['sessionStorage'] as const) {
    try {
      const storage = window[area]
      storage.setItem(slot + ':test', '1')
      storage.removeItem(slot + ':test')
      return storage
    } catch { /* A webview can disallow persistent storage. */ }
  }
}

let storage = availableStorage()
let memory: string[] = []
export function temporaryKeys() {
  try { return !storage || storage !== window.localStorage } catch { return true }
}
export function keys(): string[] {
  if (!supabase) return demoEntries().map(row => row.id)
  if (!storage) return memory
  try {
    if (Date.now() > retentionEnd) storage.removeItem(slot)
    const raw: unknown = JSON.parse(storage.getItem(slot) ?? '[]')
    return Array.isArray(raw) ? raw.filter(k => typeof k === 'string' && /^[0-9a-f]{64}$/.test(k)) : []
  } catch { return memory }
}

export function newKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')
}

// Reserve before sending so a retry after an interrupted request or reload
// can find the same response even if the first acknowledgement was lost.
function reserve(key: string) {
  const current = keys()
  if (current.includes(key)) return
  memory = [key, ...current]
  try { storage?.setItem(slot, JSON.stringify(memory)) } catch { storage = undefined }
}

function fail(reason: string): never {
  switch (reason) {
    case 'rsvp_closed': throw new Error('지금은 접수 기간이 아니에요.')
    case 'rsvp_conflict': throw new Error('다른 창에서 응답이 바뀌었어요. 목록에서 최신 응답을 확인해 주세요.')
    case 'rsvp_excluded': throw new Error('집계에서 제외된 응답이에요. 신랑·신부에게 문의해 주세요.')
    default: throw new Error('요청을 완료하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.')
  }
}

export async function readResponse(key: string): Promise<Saved | 'excluded' | null> {
  if (!supabase) {
    const row = demoEntries().find(entry => entry.id === key)
    return row?.review === 'excluded' ? 'excluded' : row ?? null
  }
  const { data, error } = await supabase.rpc('read_rsvp', { p_key: key })
  if (error?.message === 'rsvp_excluded') return 'excluded'
  if (error) fail(error.message)
  return data as Saved | null
}

export async function saveResponse(key: string, value: RSVP, version: number) {
  if (!supabase) return saveDemo(key, value, version)
  reserve(key)
  const { data, error } = await supabase.rpc('save_rsvp', {
    p_key: key, p_name: value.name, p_side: value.side, p_attending: value.attending,
    p_guests: value.guests, p_meal: value.meal, p_message: value.message, p_version: version,
  })
  if (error || !Number.isInteger(data) || data < 1) fail(error?.message ?? '')
}
