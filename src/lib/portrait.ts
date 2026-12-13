import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// Give revised portraits a fresh URL even when a guest has cached the old cover.
export function portraitUrl(filename: string) {
  const path = 'images/' + filename
  const revision = createHash('sha256').update(readFileSync('public/' + path)).digest('hex').slice(0, 12)
  return import.meta.env.BASE_URL + path + '?v=' + revision
}
