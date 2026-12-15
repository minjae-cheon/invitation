// Only the handle takes over touch scrolling. Tapping it opens an alternative
// to dragging, usable with a keyboard, a screen reader or one finger.
export function bindDocumentOrder(
  row: HTMLElement, name: string, index: number, total: number, move: (to: number) => void,
) {
  const grip = row.querySelector<HTMLButtonElement>('[data-doc-grip]')!
  grip.hidden = total < 2
  if (grip.hidden) return
  const actions = row.querySelector<HTMLElement>('[data-doc-order]')!
  const up = actions.querySelector<HTMLButtonElement>('[data-doc-up]')!
  const down = actions.querySelector<HTMLButtonElement>('[data-doc-down]')!
  grip.setAttribute('aria-label', name + ' 순서 변경 · ' + (index + 1) + ' / ' + total)
  up.toggleAttribute('data-edge', index === 0)
  down.toggleAttribute('data-edge', index === total - 1)
  up.onclick = () => move(index - 1)
  down.onclick = () => move(index + 1)

  let dragged = false
  function toggle(open: boolean) {
    actions.hidden = !open
    grip.setAttribute('aria-expanded', String(open))
  }
  grip.onclick = event => {
    if (!dragged || !event.detail) toggle(actions.hidden)
    dragged = false
  }
  grip.onkeydown = event => {
    if (event.key === 'Escape') toggle(false)
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    move(index + (event.key === 'ArrowUp' ? -1 : 1))
  }
  grip.onpointerdown = start => {
    if (!start.isPrimary || start.button !== 0) return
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
    // document keeps its place in the DOM until a valid drop is confirmed.
    function draw() {
      frame = 0
      if (!list.isConnected || grip.disabled || !row.getClientRects().length) return finish()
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
      const distance = y < offset + 48 && rect.top < offset ? -10 :
        y > innerHeight - 48 && rect.bottom > innerHeight ? 10 : 0
      if (distance && target !== -1) {
        const before = window.scrollY
        window.scrollBy(0, distance)
        if (before !== window.scrollY) frame = requestAnimationFrame(draw)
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
      if (drop && to >= 0 && to !== index && !grip.disabled && row.isConnected) move(to)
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
