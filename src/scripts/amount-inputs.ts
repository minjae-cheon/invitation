import { groupAmount, wholePattern } from '../lib/plan-fields'

export function bindAmounts(fields: HTMLElement) {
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
