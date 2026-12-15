// Shared drag behavior for the page's attachment shelves and the scrollable
// to-do order dialog. The caller only commits a move after a valid drop.
export function bindOrderDrag(
  grip: HTMLElement, row: HTMLElement, index: number, total: number, move: (to: number) => void,
  { tap, viewport }: { tap?: () => void; viewport?: HTMLElement },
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
    const list = row.parentElement!
    const siblings = Array.from(list.children) as HTMLElement[]
    const bounds = list.getBoundingClientRect()
    const slots = siblings.map(item => {
      const rect = item.getBoundingClientRect()
      return { top: rect.top - bounds.top, height: rect.height }
    })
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
      siblings.forEach((el, i) => {
        const shift = i === index ? Math.max(-top, Math.min(rect.height - height - top, dy)) :
          i > index && i <= next ? -height : i < index && i >= next ? height : 0
        el.style.transform = shift ? 'translateY(' + shift + 'px)' : ''
      })
      const area = viewport?.getBoundingClientRect()
      const upper = area?.top ?? offset
      const lower = area?.bottom ?? innerHeight
      const distance = y < upper + 48 && rect.top < upper ? -10 :
        y > lower - 48 && rect.bottom > lower ? 10 : 0
      if (distance && target !== -1) {
        const before = viewport?.scrollTop ?? window.scrollY
        if (viewport) viewport.scrollBy(0, distance)
        else window.scrollBy(0, distance)
        if (before !== (viewport?.scrollTop ?? window.scrollY)) frame = requestAnimationFrame(draw)
      }
    }
    function destination(rect: DOMRect) {
      const y = cursor.clientY - rect.top
      if (cursor.clientX < rect.left - 16 || cursor.clientX > rect.right + 16 ||
          y < -20 || y > rect.height + 20) return -1
      const target = slots.findIndex(slot => y < slot.top + slot.height)
      return target < 0 ? total - 1 : target
    }
    function finish(drop = false) {
      session.abort()
      cancelAnimationFrame(frame)
      if (!dragged) return
      const to = destination(list.getBoundingClientRect())
      row.removeAttribute('data-dragging')
      for (const el of siblings) el.style.transform = ''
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
