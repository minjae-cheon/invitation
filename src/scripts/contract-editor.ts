import { whole } from '../lib/plan-fields'
import type { PlanContract } from '../lib/wedding-plan'

type AmountKey = Exclude<keyof PlanContract, 'venue' | 'date' | 'includeChildren'>

export function setupContractEditor(save: (contract: PlanContract) => Promise<boolean>) {
  const dialog = document.querySelector<HTMLDialogElement>('#contract-dialog')!
  const form = dialog.querySelector('form')!
  const fields = form.querySelector('fieldset')!
  const error = form.querySelector<HTMLElement>('#contract-error')!
  const submit = form.querySelector<HTMLButtonElement>('#contract-save')!
  const close = form.querySelector<HTMLButtonElement>('#contract-close')!
  const cancel = form.querySelector<HTMLButtonElement>('#contract-cancel')!
  const input = (key: keyof PlanContract) => form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement
  const amounts = fields.querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]')
  let current: PlanContract | null = null

  function busy(value: boolean) {
    fields.disabled = close.disabled = cancel.disabled = submit.disabled = value
    submit.textContent = value ? '저장 중…' : '계약 정보 저장'
  }

  function clearError() {
    error.textContent = ''
    for (const field of amounts) field.removeAttribute('aria-invalid')
  }

  function clear() {
    current = null
    dialog.close()
    form.reset()
    clearError()
    busy(false)
  }

  function open(contract: PlanContract) {
    current = { ...contract }
    for (const field of fields.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) {
      const value = contract[field.name as keyof PlanContract]
      field.value = typeof value === 'number' ? value.toLocaleString('ko-KR') : String(value ?? '')
    }
    dialog.showModal()
    dialog.scrollTop = 0
  }

  close.onclick = cancel.onclick = clear
  dialog.oncancel = event => { if (submit.disabled) event.preventDefault() }
  dialog.onclose = () => { if (!dialog.open && current) clear() }
  form.oninput = clearError
  form.onsubmit = async event => {
    event.preventDefault()
    if (!current || submit.disabled) return
    const initial = current
    const include = input('includeChildren').value
    const next = {
      ...initial, venue: input('venue').value.trim(), date: input('date').value.trim(),
      includeChildren: include === '' ? null : include === 'true',
    }
    clearError()
    for (const field of amounts) {
      try {
        next[field.name as AmountKey] = whole(field.value, field.dataset.label!)
      } catch (problem) {
        field.setAttribute('aria-invalid', 'true')
        field.focus()
        error.textContent = (problem as Error).message
        return
      }
    }
    busy(true)
    try {
      const saved = await save(next)
      if (current !== initial) return
      if (saved) clear()
      else error.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
    } catch (problem) {
      if (current === initial) error.textContent = problem instanceof Error ? problem.message : '계약 정보를 저장하지 못했어요.'
    } finally {
      if (current === initial) busy(false)
    }
  }
  return { open, clear }
}
