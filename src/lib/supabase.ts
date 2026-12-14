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
  message: string | null
}

// This is for display. Database policies enforce the actual cutoff using server time.
export async function closedNotice(kind: 'rsvp' | 'snap'): Promise<string | undefined> {
  if (!supabase) return
  const { data } = await supabase.from('invitation_windows')
    .select('enabled, opens_at, closes_at')
    .eq('kind', kind)
    .maybeSingle<{ enabled: boolean; opens_at: string; closes_at: string }>()
  if (!data) return
  const now = Date.now()
  if (!data.enabled || now >= Date.parse(data.closes_at)) return '접수를 마감했어요.'
  const opens = Date.parse(data.opens_at)
  if (now < opens) {
    const dateFormat = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
    })
    return dateFormat.format(opens) + '부터 접수할 수 있어요.'
  }
}
