import type { APIRoute } from 'astro'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

export const GET: APIRoute = () => {
  const reader = dirname(createRequire(import.meta.url).resolve('xlsx'))
  const license = readFileSync(join(reader, 'LICENSE'), 'utf8')
  return new Response('SheetJS Community Edition © 2013-present SheetJS\n\n' + license, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
