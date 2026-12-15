import type { APIRoute } from 'astro'
import { readdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { version } from 'pdfjs-dist/package.json'

// Ship the reader and its fonts, including Korean CMaps, from our own origin.
// Only bundled library assets are emitted here. Documents never enter the build.
const root = dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json'))

export function getStaticPaths() {
  const assets = [
    'LICENSE', 'legacy/build/pdf.min.mjs', 'legacy/build/pdf.worker.min.mjs',
    ...['cmaps', 'standard_fonts', 'iccs', 'wasm'].flatMap(dir =>
      readdirSync(join(root, dir)).filter(name => !name.startsWith('quickjs-')).map(name => dir + '/' + name)),
  ]
  return assets.map(source => ({
    params: { file: version + '/' + source.replace('legacy/build/', '').replace(/\.mjs$/, '.js') },
    props: { source },
  }))
}

export const GET: APIRoute = ({ props }) => {
  const type = props.source.endsWith('.js') || props.source.endsWith('.mjs') ? 'text/javascript' :
    props.source.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream'
  return new Response(readFileSync(join(root, props.source)), { headers: { 'Content-Type': type } })
}
