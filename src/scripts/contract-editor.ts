import { groupAmount, whole, wholePattern } from '../lib/plan-fields'
import type { PlanContract } from '../lib/wedding-plan'

type AmountKey = Exclude<keyof PlanContract, 'venue' | 'date' | 'includeChildren'>

function bindAmounts(fields: HTMLFieldSetElement) {
  const amounts = fields.querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]')
  for (const field of amounts) {
    function format(event: Event) {
      if (event instanceof InputEvent && event.isComposing) return
      const inserted = event instanceof InputEvent ? event.data : null
      const next = groupAmount(field.value, field.selectionStart ?? field.value.length, inserted)
      if (next.value === field.value) return
      field.value = next.value
      field.setSelectionRange(next.caret, next.caret)
    }
    field.addEventListener('beforeinput', event => {
      // Skip the generated separator so Backspace and Delete remove a digit.
      const pos = field.selectionStart
      if (!event.cancelable || event.isComposing || pos === null || pos !== field.selectionEnd) return
      const back = event.inputType === 'deleteContentBackward' && field.value[pos - 1] === ','
      const forward = event.inputType === 'deleteContentForward' && field.value[pos] === ','
      if ((!back && !forward) || !wholePattern.test(field.value)) return
      event.preventDefault()
      field.setRangeText('', back ? Math.max(0, pos - 2) : pos, back ? pos : pos + 2, 'start')
      field.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: event.inputType }))
    })
    field.addEventListener('input', format)
    field.addEventListener('compositionend', format)
  }
  return amounts
}

export function setupContractEditor(save: (contract: PlanContract) => Promise<boolean>) {
  const dialog = document.querySelector<HTMLDialogElement>('#contract-dialog')!
  const form = dialog.querySelector('form')!
  const fields = form.querySelector('fieldset')!
  const error = form.querySelector<HTMLElement>('#contract-error')!
  const submit = form.querySelector<HTMLButtonElement>('#contract-save')!
  const close = form.querySelector<HTMLButtonElement>('#contract-close')!
  const cancel = form.querySelector<HTMLButtonElement>('#contract-cancel')!
  const input = (key: keyof PlanContract) => form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement
  const amounts = bindAmounts(fields)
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

// The venue summary edits the financial fields of the very same contract used
// by the guest list and settlement. Keep unrelated fields (e.g. print extras).
export function setupVenueContract(save: (contract: PlanContract) => Promise<boolean>) {
  const form = document.querySelector<HTMLFormElement>('#venue-contract-form')!
  const fields = form.querySelector('fieldset')!
  const error = form.querySelector<HTMLElement>('#venue-error')!
  const submit = form.querySelector<HTMLButtonElement>('#venue-contract')!
  const discard = form.querySelector<HTMLButtonElement>('#venue-discard')!
  const more = form.querySelector<HTMLButtonElement>('#venue-terms')!
  const extra = form.querySelector<HTMLElement>('#venue-extra')!
  const controls = [...fields.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')]
  bindAmounts(fields)
  let latest: PlanContract | null = null
  let submitting = false
  const display = (v: PlanContract[keyof PlanContract]) =>
    typeof v === 'number' ? v.toLocaleString('ko-KR') : String(v ?? '')
  const key = (field: HTMLInputElement | HTMLSelectElement) => field.name as keyof PlanContract
  function expand(show: boolean) {
    extra.hidden = !show
    more.setAttribute('aria-expanded', String(show))
  }
  more.onclick = () => expand(extra.hidden)

  function fill(next: PlanContract | null, reset = false) {
    const before = latest
    latest = next
    let conflict = false
    for (const field of controls) {
      const old = display(before?.[key(field)])
      const value = display(next?.[key(field)])
      if (!reset && before && next && field.value !== old && field.value !== value) {
        if (old !== value) conflict = true
      } else {
        field.value = value
        field.removeAttribute('aria-invalid')
      }
    }
    fields.disabled = !next || submitting
    if (!next) expand(false)
    discard.hidden = !next || controls.every(field => field.value === display(next[key(field)]))
    submit.textContent = '계약 저장'
    error.textContent = conflict ? '다른 곳에서 수정한 금액이 있어요. 취소하면 최신 계약을 불러와요.' : ''
  }
  form.oninput = event => {
    if (event.target instanceof Element) event.target.removeAttribute('aria-invalid')
    error.textContent = ''
    discard.hidden = false
    submit.textContent = '계약 저장'
  }
  discard.onclick = () => fill(latest, true)
  form.onsubmit = async event => {
    event.preventDefault()
    if (!latest || submitting) return
    const next = { ...latest }
    for (const field of controls) {
      if (field.name === 'includeChildren') {
        next.includeChildren = field.value === '' ? null : field.value === 'true'
        continue
      }
      try {
        next[field.name as AmountKey] = whole(field.value, field.dataset.label!)
      } catch (problem) {
        if (extra.contains(field)) expand(true)
        field.setAttribute('aria-invalid', 'true')
        error.textContent = (problem as Error).message
        field.focus()
        return
      }
    }
    submitting = fields.disabled = true
    error.textContent = ''
    try {
      if (await save(next)) {
        fill(next, true)
        submit.textContent = '저장됨'
      } else if (latest) error.textContent = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'
    } catch (problem) {
      if (latest) error.textContent = problem instanceof Error ? problem.message : '계약 정보를 저장하지 못했어요.'
    } finally {
      submitting = false
      fields.disabled = !latest
    }
  }
  return { fill }
}
