import { createClient } from '@supabase/supabase-js'
import { supabaseKey, supabaseUrl } from './supabase-config'

// Loaded only by the organizer. Keep the SDK session in this tab, never in
// localStorage. In restricted browsers Supabase can still sign in using memory.
function createAdminClient() {
  if (!supabaseUrl || !supabaseKey) return null
  const storageKey = ['invitation-admin', import.meta.env.BASE_URL, supabaseUrl].join(':')
  let storage: Storage | undefined
  try {
    const probe = storageKey + ':check'
    window.sessionStorage.setItem(probe, '1')
    window.sessionStorage.removeItem(probe)
    storage = window.sessionStorage
  } catch { /* Session storage is disabled. Don't fall back to persistent storage. */ }

  return createClient(supabaseUrl, supabaseKey, {
    auth: { storageKey, storage, persistSession: !!storage, autoRefreshToken: true, detectSessionInUrl: false },
  })
}

export const supabase = createAdminClient()
