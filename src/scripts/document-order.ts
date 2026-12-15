import { bindOrderDrag } from './order-drag'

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

  function toggle(open: boolean) {
    actions.hidden = !open
    grip.setAttribute('aria-expanded', String(open))
  }
  grip.onkeydown = event => {
    if (event.key === 'Escape') toggle(false)
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    move(index + (event.key === 'ArrowUp' ? -1 : 1))
  }
  bindOrderDrag(grip, row, index, total, move, { tap: () => toggle(actions.hidden) })
}
