import { defineConfig } from 'astro/config'
import tailwindcss from '@tailwindcss/vite'

// Both values ship to guests. Stop before building a partial configuration or
// publishing a database connection string or a server-only key.
const publicSupabase = {
  name: 'validate-public-supabase',
  configResolved({ env }) {
    const url = env.PUBLIC_SUPABASE_URL?.trim()
    const key = env.PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim()
    if (!url && !key) return
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url ?? '') || !/^sb_publishable_[\w-]+$/.test(key ?? '')) {
      throw new Error('Supabase Connect → Framework의 Project URL과 Publishable key를 함께 설정하세요.')
    }
  },
}

export default defineConfig({
  site: 'https://minjae-cheon.github.io',
  base: process.env.NODE_ENV === 'development' ? '/' : '/invitation/',
  trailingSlash: 'always',
  output: 'static',
  devToolbar: { enabled: false },
  vite: { plugins: [tailwindcss(), publicSupabase] },
})
