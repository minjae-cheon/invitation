import { bindOrderDrag } from './order-drag'

const handle = document.getElementById('todo-handle') as HTMLTemplateElement

// Use the rendered rows so a filtered list only replaces its own slots and
// the deadline view can span multiple month sections.
export function bindTodoOrder(list: HTMLElement, save: (ids: string[]) => Promise<boolean>) {
  const rows = [...list.querySelectorAll<HTMLElement>('[data-todo]')]
  if (rows.length < 2) return
  const ids = rows.map(row => row.dataset.todo!)
  rows.forEach((row, index) => {
    row.prepend(handle.content.cloneNode(true))
    const grip = row.querySelector<HTMLButtonElement>('[data-order-grip]')!
    const actions = row.querySelector<HTMLElement>('[data-order-actions]')!
    const up = actions.querySelector<HTMLButtonElement>('[data-move-up]')!
    const down = actions.querySelector<HTMLButtonElement>('[data-move-down]')!
    const name = row.querySelector('[data-text]')!.textContent
    grip.setAttribute('aria-label', name + ' 순서 변경 · ' + (index + 1) + ' / ' + rows.length)
    up.hidden = index === 0
    down.hidden = index === rows.length - 1

    function toggle(open: boolean) {
      actions.hidden = !open
      grip.setAttribute('aria-expanded', String(open))
    }

    async function move(to: number, focus = false) {
      if (to < 0 || to >= rows.length || to === index || grip.matches(':disabled')) return
      toggle(false)
      const next = ids.slice()
      next.splice(index, 1)
      next.splice(to, 0, ids[index])
      const target = rows[to]
      const chronological = !!row.closest('[data-group]:not([data-group="manual"])')
      const anchor = target.getBoundingClientRect().top + window.scrollY
      // Show the drop right away. The normal save flow repaints from the
      // accepted snapshot, or restores the previous one on failure.
      if (to < index) target.before(row)
      else target.after(row)
      const ok = await save(next)
      if (!list.getClientRects().length) return
      const moved = list.querySelector<HTMLButtonElement>('[data-todo="' + CSS.escape(ids[index]) + '"] [data-order-grip]')
      if (!moved) return
      if (focus) {
        moved.focus({ preventScroll: true })
        moved.scrollIntoView({ block: 'nearest' })
      } else if (ok && chronological) {
        // Entering manual order removes the month headings above this row.
        const delta = moved.closest('li')!.getBoundingClientRect().top + window.scrollY - anchor
        if (Math.abs(delta) > 1) window.scrollBy(0, delta)
      }
    }

    up.onclick = () => move(index - 1, true)
    down.onclick = () => move(index + 1, true)
    grip.oncontextmenu = event => event.preventDefault()
    grip.onkeydown = event => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      if (!row.hasAttribute('data-dragging')) void move(index + (event.key === 'ArrowUp' ? -1 : 1), true)
    }
    row.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !actions.hidden) {
        toggle(false)
        grip.focus()
      }
    })
    row.addEventListener('focusout', event => {
      if (!actions.contains(event.relatedTarget as Node | null) && event.relatedTarget !== grip) toggle(false)
    })
    bindOrderDrag(grip, row, index, rows.length, move, {
      timeline: { list, rows },
      tap: () => {
        if (actions.hidden) grip.focus({ preventScroll: true })
        toggle(actions.hidden)
      },
    })
  })
}
