import type { Preparation, PrepSnapshot } from './preparation'
import { wedding } from '../data/wedding'
import type { PlanRow, PlanSide, WeddingPlan } from './wedding-plan'
import type { RSVP } from './supabase'
import { supabase } from './supabase-admin'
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

// This only indicates whether to try loading. list_rsvps checks admin access
// on the server before the dashboard can be displayed.
export async function hasSession() {
  if (!supabase) return false
  const { data, error } = await supabase.auth.getSession()
  if (error) throw new Error('로그인을 확인하지 못했어요. 연결을 확인하고 새로고침해 주세요.')
  return !!data.session
}

export function onSessionEnd(lock: () => void) {
  const auth = supabase?.auth
  if (!auth) return
  auth.onAuthStateChange(event => {
    if (event !== 'SIGNED_OUT') return
    // Events can also come from other tabs. Check this tab after the auth
    // callback returns, so we never await the SDK inside its own callback.
    window.setTimeout(() => {
      void hasSession().then(active => { if (!active) lock() }, lock)
    }, 0)
  })
}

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

export async function listResponses(includeSamples = true): Promise<AdminRow[]> {
  if (!supabase) return demoList(includeSamples)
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

function demoList(includeSamples: boolean): AdminRow[] {
  const rows = [...demoEntries(), ...(includeSamples ? samples : [])]
  const group = (r: RSVP) => r.side + '/' + r.name.normalize('NFC').replace(/\s+/g, '').toLowerCase()
  const counts = new Map<string, number>()
  for (const r of rows) {
    if (r.review !== 'excluded') counts.set(group(r), 1 + (counts.get(group(r)) ?? 0))
  }
  return rows.map(r => ({ ...r, suspected: r.review === 'pending' && (counts.get(group(r)) ?? 0) > 1 }))
}

export type PlanSnapshot = {
  revision: number
  updated_at: string | null
  plan: WeddingPlan | null
}

export async function readSnapshot(): Promise<PlanSnapshot> {
  if (!supabase) return { revision: 0, updated_at: null, plan: samplePlan() }
  const { data, error } = await supabase.rpc('get_wedding_plan')
  if (error?.code === 'PGRST202') throw new Error('하객 명단을 사용하려면 Supabase에서 최신 setup.sql을 적용해 주세요.')
  if (error || !data) return fail(error?.code)
  return data
}

export async function saveSnapshot(revision: number, plan: WeddingPlan | null): Promise<PlanSnapshot> {
  if (!supabase) return { revision: revision + 1, updated_at: new Date().toISOString(), plan }
  const { data, error } = await supabase.rpc('save_wedding_plan', { p_revision: revision, p_plan: plan })
  if (error?.message === 'plan_conflict') throw new Error('다른 화면에서 변경 사항을 저장했어요. 새로고침 후 다시 시도해 주세요.')
  if (error?.message === 'plan_invalid') throw new Error('저장 형식과 크기를 확인해 주세요. 명단은 최대 6,000행, 관리 데이터는 총 5MB까지 저장할 수 있어요.')
  if (error || !data) return fail(error?.code)
  return data
}

// Deliberately fictional names and contract values for the preview.
function samplePlan(): WeddingPlan {
  const group = (side: PlanSide, row: number, name: string, category: string,
    adults: number, children: number, probability: number): PlanRow => ({
    side, row, name, category, adults, children, probability,
    invitation: category === '친구' ? '모바일' : '실물', copies: null,
    actual: '', actualAdults: null, actualChildren: null, gift: null,
  })
  return { version: 1, rows: [
    group('groom', 7, '김민수', '친구', 1, 0, 1),
    group('bride', 7, '이서연', '친구', 2, 0, 1),
    group('groom', 8, '한지호', '직장', 2, 1, 0.8),
    group('bride', 8, '최유진', '직장', 1, 0, 0),
    group('groom', 9, '이하늘 가족', '친척', 4, 1, 1),
    group('bride', 9, '박수현', '부모님 지인', 2, 0, 0.5),
  ], contract: {
    venue: '예시 웨딩홀', date: '', adultPrice: 60000, childPrice: 30000,
    guarantee: 12, includeChildren: false, rent: 500000, extras: 0, discount: 0, prepaid: 100000,
  } }
}

// Only the preview's checklist is local. No guest names, sheet or session data
// go into this slot, and connected builds never load it.
const prepKey = 'wedding-prep:' + import.meta.env.BASE_URL + wedding.date
const stale = '다른 화면에서 준비 목록이 바뀌었어요. 새로고침으로 최신 내용을 확인한 뒤 다시 시도해 주세요.'

function localPrep(): PrepSnapshot {
  try {
    const saved = localStorage.getItem(prepKey)
    if (!saved) return { revision: 0, updated_at: null, prep: null }
    const result = JSON.parse(saved)
    const data = result.prep
    if (Number.isInteger(result.revision) && data?.version === 1 && Array.isArray(data.checked)
      && Array.isArray(data.skipped) && data.notes && typeof data.studio === 'string') return result
  } catch { /* Report a storage problem rather than overwriting an existing list. */ }
  throw new Error('이 브라우저에서 준비 기록을 읽지 못했어요. 사이트 저장 공간을 확인해 주세요.')
}

export async function readPrep(): Promise<PrepSnapshot> {
  if (!supabase) return localPrep()
  const { data, error } = await supabase.rpc('get_wedding_prep')
  if (error?.code === 'PGRST202') throw new Error('결혼 준비를 저장하려면 Supabase에서 최신 setup.sql을 적용해 주세요.')
  if (error || !data) return fail(error?.code)
  return data
}

export async function savePrep(revision: number, prep: Preparation): Promise<PrepSnapshot> {
  if (!supabase) {
    if (localPrep().revision !== revision) throw new Error(stale)
    const result = { revision: revision + 1, updated_at: new Date().toISOString(), prep }
    // Demo files live in memory only. Don't leave broken photo links on a later visit.
    try { localStorage.setItem(prepKey, JSON.stringify(result, (key, value) => key === 'resultImages' ? undefined : value)) }
    catch { throw new Error('저장하지 못했어요. 이 브라우저의 사이트 저장 공간을 확인해 주세요.') }
    return result
  }
  const { data, error } = await supabase.rpc('save_wedding_prep', { p_revision: revision, p_prep: prep })
  if (error?.message === 'prep_conflict') throw new Error(stale)
  if (error?.message === 'prep_invalid') throw new Error('준비 기록의 입력값과 전체 용량(최대 32KB)을 확인해 주세요. 긴 메모는 줄여서 다시 시도해 주세요.')
  if (error || !data) return fail(error?.code)
  return data
}
