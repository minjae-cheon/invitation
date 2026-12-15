import { version } from 'pdfjs-dist/package.json'

const root = new URL(import.meta.env.BASE_URL.replace(/\/?$/, '/') + 'admin/pdf/' + version + '/', location.origin).href
const el = (name: string) => document.getElementById('doc-pdf-' + name)!
const previous = el('prev') as HTMLButtonElement
const next = el('next') as HTMLButtonElement
const zoom = el('zoom')
const page = el('page')
const toolbar = el('tools')
const preview = document.getElementById('doc-preview')!

// One canvas at a time so a multi-page contract fits in a phone's memory.
export async function showPdf(file: Blob, signal: AbortSignal) {
  const fallback = '이 PDF는 새 탭에서 열거나 원본을 저장해 주세요.'
  const container = document.createElement('div')
  container.className = 'pdf-page'
  container.tabIndex = 0
  try {
    const reader: typeof import('pdfjs-dist') = await import(/* @vite-ignore */ root + 'pdf.min.js')
    if (signal.aborted) return
    reader.GlobalWorkerOptions.workerSrc = root + 'pdf.worker.min.js'
    const data = await file.arrayBuffer()
    if (signal.aborted) return
    const loading = reader.getDocument({
      data, cMapUrl: root + 'cmaps/', standardFontDataUrl: root + 'standard_fonts/',
      wasmUrl: root + 'wasm/', iccUrl: root + 'iccs/',
    })
    signal.addEventListener('abort', () => {
      void loading.destroy().catch(() => {})
      container.replaceChildren()
      previous.onclick = next.onclick = zoom.onclick = null
      toolbar.hidden = true
      zoom.setAttribute('aria-pressed', 'false')
      page.textContent = ''
    }, { once: true })
    const pdf = await loading.promise
    if (signal.aborted) return
    let current = 1
    async function render(number: number) {
      if (signal.aborted) return
      previous.disabled = next.disabled = true
      try {
        const sheet = await pdf.getPage(number)
        if (signal.aborted) return
        const bounds = sheet.getViewport({ scale: 1 })
        const viewport = sheet.getViewport({ scale: Math.min(1800 / bounds.width, 2450 / bounds.height, 4) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        canvas.setAttribute('aria-label', 'PDF ' + number + '쪽')
        await sheet.render({ canvas, viewport }).promise
        sheet.cleanup()
        if (signal.aborted) return
        container.replaceChildren(canvas)
        if (!container.isConnected) preview.replaceChildren(container)
        container.scrollTo(0, 0)
      } catch {
        if (signal.aborted) return
        preview.textContent = fallback
      }
      current = number
      page.textContent = number + ' / ' + pdf.numPages
      previous.disabled = number === 1
      next.disabled = number === pdf.numPages
      toolbar.hidden = false
    }
    zoom.onclick = () => {
      const large = container.classList.toggle('zoom')
      zoom.setAttribute('aria-pressed', String(large))
    }
    previous.onclick = () => { void render(current - 1) }
    next.onclick = () => { void render(current + 1) }
    await render(1)
  } catch {
    if (!signal.aborted) preview.textContent = fallback
  }
}
