import { supabase, type RSVP } from './supabase'
import { demoEntries, reviewDemo } from './rsvp-demo'

export const demo = !supabase
export type Review = 'pending' | 'distinct' | 'excluded'
export type AdminRow = RSVP & {
  id: string
  created_at: string
  updated_at: string
  review: Review
  suspected: boolean
}

export class AdminLoginError extends Error {}

export async function signIn(email: string, password: string) {
  if (!supabase) return
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw new AdminLoginError('로그인하지 못했어요. 이메일과 비밀번호를 확인해 주세요.')
}

export async function signOut() {
  if (supabase) await supabase.auth.signOut({ scope: 'local' })
}

async function fail(code?: string): Promise<never> {
  if (['42501', 'PGRST301', 'PGRST303'].includes(code ?? '')) {
    await signOut()
    throw new AdminLoginError('접근 권한이 없거나 로그인이 만료됐어요. 등록된 관리자 계정으로 로그인해 주세요.')
  }
  throw new Error('처리하지 못했어요. 새로고침해서 최신 응답을 확인해 주세요.')
}

export async function listResponses(): Promise<AdminRow[]> {
  if (!supabase) return demoList()
  const { data, error } = await supabase.rpc('list_rsvps')
  if (error || !Array.isArray(data)) return fail(error?.code)
  return data as AdminRow[]
}

export async function setReview(row: AdminRow, review: Review) {
  if (!supabase) {
    const sample = samples.find(s => s.id === row.id)
    if (sample) {
      sample.review = review
      sample.updated_at = new Date().toISOString()
    } else reviewDemo(row.id, review)
    return
  }
  const { error } = await supabase.rpc('review_rsvp', {
    p_id: row.id, p_review: review, p_updated_at: row.updated_at,
  })
  if (error) return fail(error.code)
}

// Fictional, resettable examples for the unconnected invitation only.
function fixtures(): AdminRow[] {
  const sample = (i: number, name: string, side: RSVP['side'], guests: number, meal: boolean, message: string | null = null): AdminRow => {
    const at = new Date(Date.now() - i * 87_300_000).toISOString()
    return { id: 'example-' + i, name, side, guests, meal, attending: guests > 0,
      message, created_at: at, updated_at: at, review: 'pending', suspected: false }
  }
  return [
    sample(1, '김민수', 'groom', 2, true, '결혼 축하해! 예식 날 만나자.'),
    sample(2, '이서연', 'bride', 1, true),
    sample(3, '최유진', 'bride', 0, false, '멀리서도 두 사람의 행복을 응원할게요.'),
    sample(4, '한지호', 'groom', 3, false),
    sample(5, '김민수', 'groom', 1, true),
    sample(6, '김민수', 'bride', 1, true),
  ]
}
let samples = demo ? fixtures() : []
export function resetSamples() { if (demo) samples = fixtures() }

function demoList(): AdminRow[] {
  const rows = [...demoEntries(), ...samples]
  const group = (r: RSVP) => r.side + '/' + r.name.normalize('NFC').replace(/\s+/g, '').toLowerCase()
  const counts = new Map<string, number>()
  for (const r of rows) {
    if (r.review !== 'excluded') counts.set(group(r), 1 + (counts.get(group(r)) ?? 0))
  }
  return rows.map(r => ({ ...r, suspected: r.review === 'pending' && (counts.get(group(r)) ?? 0) > 1 }))
}
