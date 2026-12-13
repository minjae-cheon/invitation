import { createClient } from '@supabase/supabase-js'

export const supabaseUrl = (import.meta.env.PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
export const supabaseKey = (import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()

// Never attach a dashboard user's session to a public invitation request.
export const supabase = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  : null

export type RSVP = {
  name: string
  side: 'groom' | 'bride'
  attending: boolean
  guests: number
  meal: boolean
}

export type GuestMessage = {
  id: string
  name: string
  message: string
  created_at: string
}

type WindowKind = 'rsvp' | 'guestbook' | 'snap'
type CollectionWindow = { kind: WindowKind; enabled: boolean; opens_at: string; closes_at: string }

// This is for display. Database policies enforce the actual cutoff using server time.
export async function closedNotices() {
  const notices: Partial<Record<WindowKind, string>> = {}
  if (!supabase) return notices
  const { data } = await supabase.from('invitation_windows')
    .select('kind, enabled, opens_at, closes_at').overrideTypes<CollectionWindow[], { merge: false }>()
  const now = Date.now()
  const dateFormat = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit'
  })
  for (const row of data ?? []) {
    const opens = Date.parse(row.opens_at)
    if (!row.enabled || now >= Date.parse(row.closes_at)) {
      notices[row.kind] = row.kind === 'guestbook' ? '방명록 작성을 마감했어요.' : '접수를 마감했어요.'
    } else if (now < opens) {
      notices[row.kind] = dateFormat.format(opens) + '부터 접수할 수 있어요.'
    }
  }
  return notices
}

function client() {
  if (!supabase) throw new Error('아직 초대장에 저장소가 연결되지 않았어요.')
  return supabase
}

export async function submitRSVP({ name, side, attending, guests, meal }: RSVP): Promise<void> {
  const { error } = await client().from('rsvps').insert({
    name: name.trim(), side, attending, guests: attending ? guests : 0, meal: attending && meal,
  })
  if (error) throw new Error('참석 의사를 전하지 못했어요. 접수 기간과 입력 내용을 확인해 주세요.')
}

export async function addMessage(name: string, message: string): Promise<void> {
  const { error } = await client().from('guestbook').insert({
    name: name.trim(), message: message.trim(),
  })
  if (error) throw new Error('축하 글을 남기지 못했어요. 작성 기간과 입력 내용을 확인해 주세요.')
}

export async function listMessages(): Promise<GuestMessage[]> {
  const { data, error } = await client().rpc('latest_guest_messages')
  if (error) throw new Error('방명록을 불러오지 못했어요.')
  return data ?? []
}
