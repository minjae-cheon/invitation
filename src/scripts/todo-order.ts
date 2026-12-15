import { bindOrderDrag } from './order-drag'

type Item = { id: string; title: string; detail?: string }

export function setupTodoOrder() {
  const dialog = document.querySelector<HTMLDialogElement>('#todo-order-dialog')!
  const title = dialog.querySelector('h2')!
  const viewport = dialog.querySelector<HTMLElement>('.scroll')!
  const list = dialog.querySelector('ol')!
  const template = dialog.querySelector('template')!
  const status = dialog.querySelector('[role=status]')!
  const error = dialog.querySelector('[role=alert]')!
  const cancel = dialog.querySelector<HTMLButtonElement>('#todo-order-cancel')!
  const submit = dialog.querySelector<HTMLButtonElement>('#todo-order-save')!

  function clear() {
    dialog.close()
    list.replaceChildren()
    status.textContent = error.textContent = ''
    submit.onclick = null
    submit.disabled = true
    list.inert = cancel.disabled = false
  }
  cancel.onclick = clear
  dialog.oncancel = event => {
    event.preventDefault()
    if (!cancel.disabled) clear()
  }

  function open(items: Item[], save: (ids: string[]) => Promise<boolean>, label = '할 일 순서 변경') {
    if (dialog.open || items.length < 2) return
    title.textContent = label
    const rows = items.map(({ title, detail }) => {
      const row = template.content.firstElementChild!.cloneNode(true) as HTMLLIElement
      row.querySelector('bdi')!.textContent = title
      row.querySelector('small')!.textContent = detail ?? ''
      row.querySelector('[data-order-up]')!.setAttribute('aria-label', title + ' 위로')
      row.querySelector('[data-order-down]')!.setAttribute('aria-label', title + ' 아래로')
      return row
    })
    // Reuse the same nodes when moving. No request until the user saves.
    const order = [...rows]
    function bind() {
      submit.disabled = order.every((row, i) => row === rows[i])
      order.forEach((row, i) => {
        const up = row.querySelector<HTMLButtonElement>('[data-order-up]')!
        const down = row.querySelector<HTMLButtonElement>('[data-order-down]')!
        up.disabled = i === 0
        down.disabled = i === order.length - 1
        function move(to: number) {
          if (to === i || !order[to] || list.inert) return
          order.splice(i, 1)
          order.splice(to, 0, row)
          list.insertBefore(row, order[to + 1] ?? null)
          bind()
          const focus = down.disabled || (to < i && !up.disabled) ? up : down
          focus.focus({ preventScroll: true })
          row.scrollIntoView({ block: 'nearest' })
          status.textContent = row.querySelector('bdi')!.textContent + ' · ' + (to + 1) + ' / ' + order.length
        }
        up.onclick = () => move(i - 1)
        down.onclick = () => move(i + 1)
        row.onkeydown = event => {
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          move(i + (event.key === 'ArrowUp' ? -1 : 1))
        }
        bindOrderDrag(row.querySelector('[data-order-grip]')!, row, i, order.length, move, { viewport })
      })
    }
    list.replaceChildren(...order)
    bind()
    dialog.showModal()
    viewport.scrollTop = 0
    submit.onclick = async () => {
      error.textContent = ''
      submit.disabled = list.inert = cancel.disabled = true
      try {
        const saved = await save(order.map(row => items[rows.indexOf(row)].id))
        if (!list.contains(rows[0])) return
        if (saved) return clear()
        error.textContent = '순서를 저장하지 못했어요. 닫고 최신 목록을 확인해 주세요.'
        cancel.disabled = false
        cancel.focus()
      } catch (err) {
        if (!list.contains(rows[0])) return
        error.textContent = err instanceof Error ? err.message : '순서를 저장하지 못했어요.'
        submit.disabled = list.inert = cancel.disabled = false
        submit.focus()
      }
    }
  }

  return { open, clear }
}
