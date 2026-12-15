// Attachment shelves and checklists commit only after a valid drop.
// A timeline may span multiple lists separated by month headings.
export function bindOrderDrag(
  grip: HTMLElement, row: HTMLElement, index: number, total: number, move: (to: number) => void,
  { tap, timeline }: { tap?: () => void; timeline?: { list: HTMLElement; rows: HTMLElement[] } },
) {
  const unavailable = () => grip.matches(':disabled') || !!grip.closest('[inert]')
  let dragged = false
  if (tap) grip.onclick = event => {
    if (!dragged || !event.detail) tap()
    dragged = false
  }
  grip.onpointerdown = start => {
    if (!start.isPrimary || start.button !== 0 || unavailable()) return
    dragged = false
    grip.setPointerCapture(start.pointerId)
    const list = timeline?.list ?? row.parentElement!
    const siblings = timeline?.rows ?? Array.from(list.children) as HTMLElement[]
    const grouped = siblings[0].parentElement !== siblings[total - 1].parentElement
    const bounds = list.getBoundingClientRect()
    const slots = siblings.map(item => {
      const rect = item.getBoundingClientRect()
      return { top: rect.top - bounds.top, height: rect.height }
    })
    const first = slots[0].top
    const last = slots[total - 1].top + slots[total - 1].height
    const session = new AbortController()
    const { signal } = session
    const offset = parseFloat(getComputedStyle(list).getPropertyValue('--admin-offset')) || 0
    let cursor = start
    let frame = 0

    // Measure against the original slots, not the moving rows. The source
    // item keeps its place in the DOM until a valid drop is confirmed.
    function draw() {
      frame = 0
      if (!list.isConnected || unavailable() || !row.getClientRects().length) return finish()
      const rect = list.getBoundingClientRect()
      const y = cursor.clientY
      const target = destination(rect)
      const next = target < 0 ? index : target
      const dy = y - start.clientY + bounds.top - rect.top
      const { top, height } = slots[index]
      const travel = Math.max(first - top, Math.min(last - height - top, dy))
      row.style.transform = 'translateY(' + travel + 'px)'
      siblings.forEach((el, i) => {
        if (i === index) return
        // Across month boundaries, mark the insertion point without shifting
        // the other tasks over their date headings.
        if (grouped) {
          if (i === next) el.dataset.drop = i < index ? 'before' : 'after'
          else el.removeAttribute('data-drop')
          return
        }
        const shift = i > index && i <= next ? -height : i < index && i >= next ? height : 0
        el.style.transform = shift ? 'translateY(' + shift + 'px)' : ''
      })
      const distance = y < offset + 48 && rect.top + first < offset ? -10 :
        y > innerHeight - 48 && rect.top + last > innerHeight ? 10 : 0
      if (distance && target !== -1) {
        const before = window.scrollY
        window.scrollBy(0, distance)
        if (before !== window.scrollY) frame = requestAnimationFrame(draw)
      }
    }
    function destination(rect: DOMRect) {
      const y = cursor.clientY - rect.top
      if (cursor.clientX < rect.left - 16 || cursor.clientX > rect.right + 16 ||
          y < first - 20 || y > last + 20) return -1
      const target = slots.findIndex(slot => y < slot.top + slot.height)
      return target < 0 ? total - 1 : target
    }
    function finish(drop = false) {
      session.abort()
      cancelAnimationFrame(frame)
      if (!dragged) return
      const to = destination(list.getBoundingClientRect())
      row.removeAttribute('data-dragging')
      for (const el of siblings) {
        el.style.transform = ''
        el.removeAttribute('data-drop')
      }
      if (drop && to >= 0 && to !== index && !unavailable() && row.isConnected) move(to)
    }
    grip.addEventListener('pointermove', event => {
      if (event.pointerId !== start.pointerId) return
      if (!dragged && Math.abs(event.clientY - start.clientY) < 5) return
      cursor = event
      dragged = true
      row.setAttribute('data-dragging', '')
      if (!frame) frame = requestAnimationFrame(draw)
    }, { signal })
    grip.addEventListener('pointerup', event => {
      if (event.pointerId !== start.pointerId) return
      cursor = event
      finish(true)
    }, { signal })
    grip.addEventListener('lostpointercapture', () => finish(), { signal })
    grip.addEventListener('pointercancel', () => finish(), { signal })
    window.addEventListener('blur', () => finish(), { signal })
    window.addEventListener('keydown', event => { if (event.key === 'Escape') finish() }, { signal })
  }
}
