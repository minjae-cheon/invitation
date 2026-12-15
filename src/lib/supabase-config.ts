export const supabaseUrl = (import.meta.env.PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '')
export const supabaseKey = (import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim()
