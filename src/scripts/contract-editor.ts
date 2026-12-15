import { whole } from '../lib/plan-fields'
import { bindAmounts } from './amount-inputs'
import type { PlanContract } from '../lib/wedding-plan'

type Save = (contract: PlanContract) => Promise<boolean>
type Control = HTMLInputElement | HTMLSelectElement
type TextKey = 'venue' | 'hall' | 'date' | 'time' | 'contact' | 'arrangements'
type AmountKey = Exclude<keyof PlanContract, TextKey | 'includeChildren' | 'originalDate'>
const retry = '저장하지 못했어요. 잠시 후 다시 시도해 주세요.'

function display(value: PlanContract[keyof PlanContract]) {
  return typeof value === 'number' ? value.toLocaleString('ko-KR') : String(value ?? '')
}

// Both editors write the same contract. Only touch fields this form actually
// contains, so editing venue details also preserves the print order allowance.
function bindContractFields(form: HTMLFormElement, error: HTMLElement, reveal?: (field: Control) => void) {
  const fields = form.querySelector('fieldset')!
  const original = fields.querySelector<HTMLElement>('[data-original-date]')!
  const controls = [...fields.querySelectorAll<Control>('input,select')]
  const conflicts = new Map<Control, string>()
  bindAmounts(fields)

  const value = (contract: PlanContract | null, field: Control) =>
    display(contract?.[field.name as keyof PlanContract])
  const dirty = (contract: PlanContract) => controls.some(field => field.value !== value(contract, field))

  function showConflicts() {
    error.textContent = conflicts.size
      ? '다른 곳에서 수정한 항목이 있어요. 저장하면 입력한 내용으로 덮어써요. 취소하면 최신 정보를 불러와요.'
      : ''
  }

  function fill(next: PlanContract | null, previous: PlanContract | null = null) {
    original.hidden = !next?.originalDate
    original.textContent = next?.originalDate ? '기존 명단의 예식 일시 · ' + next.originalDate : ''
    for (const field of controls) {
      const before = value(previous, field)
      const latest = value(next, field)
      if (next && previous && field.value !== before && field.value !== latest) {
        if (before !== latest) {
          conflicts.set(field, latest)
          reveal?.(field)
        }
        continue
      }
      conflicts.delete(field)
      field.value = latest
      field.removeAttribute('aria-invalid')
    }
    showConflicts()
  }

  form.addEventListener('input', event => {
    const field = event.target as Control
    field.removeAttribute('aria-invalid')
    if (field.value === conflicts.get(field)) conflicts.delete(field)
    showConflicts()
  })

  function read(base: PlanContract) {
    const next = { ...base }
    for (const field of controls) {
      if (field.name === 'includeChildren') {
        next.includeChildren = field.value === '' ? null : field.value === 'true'
      } else if (field.inputMode === 'numeric') {
        try {
          next[field.name as AmountKey] = whole(field.value, field.dataset.label!)
        } catch (problem) {
          reveal?.(field)
          field.setAttribute('aria-invalid', 'true')
          error.textContent = (problem as Error).message
          field.focus()
          return null
        }
      } else {
        next[field.name as TextKey] = field.value.trim()
      }
    }
    error.textContent = ''
    return next
  }
  return { fields, fill, read, dirty }
}

export function setupContractEditor(save: Save) {
  const dialog = document.querySelector<HTMLDialogElement>('#contract-dialog')!
  const form = dialog.querySelector('form')!
  const error = form.querySelector<HTMLElement>('#contract-error')!
  const submit = form.querySelector<HTMLButtonElement>('#contract-save')!
  const close = form.querySelector<HTMLButtonElement>('#contract-close')!
  const cancel = form.querySelector<HTMLButtonElement>('#contract-cancel')!
  const editor = bindContractFields(form, error)
  let current: PlanContract | null = null

  function busy(value: boolean) {
    editor.fields.disabled = close.disabled = cancel.disabled = submit.disabled = value
    submit.textContent = value ? '저장 중…' : '계약 정보 저장'
  }

  function clear() {
    current = null
    dialog.close()
    editor.fill(null)
    busy(false)
  }

  function open(contract: PlanContract) {
    current = { ...contract }
    editor.fill(current)
    dialog.showModal()
    dialog.scrollTop = 0
  }

  close.onclick = cancel.onclick = clear
  dialog.oncancel = event => { if (submit.disabled) event.preventDefault() }
  dialog.onclose = () => { if (!dialog.open && current) clear() }
  form.onsubmit = async event => {
    event.preventDefault()
    if (!current || submit.disabled) return
    const initial = current
    const next = editor.read(initial)
    if (!next) return
    busy(true)
    try {
      const saved = await save(next)
      if (current !== initial) return
      if (saved) clear()
      else error.textContent = retry
    } catch (problem) {
      if (current === initial) error.textContent = problem instanceof Error ? problem.message : retry
    } finally {
      if (current === initial) busy(false)
    }
  }
  return { open, clear }
}

export function setupVenueContract(save: Save) {
  const form = document.querySelector<HTMLFormElement>('#venue-contract-form')!
  const toggle = document.querySelector<HTMLButtonElement>('#venue-toggle')!
  const summary = toggle.querySelector<HTMLElement>('#venue-summary')!
  const error = form.querySelector<HTMLElement>('#venue-error')!
  const submit = form.querySelector<HTMLButtonElement>('#venue-contract')!
  const discard = form.querySelector<HTMLButtonElement>('#venue-discard')!
  const more = form.querySelector<HTMLButtonElement>('#venue-terms')!
  const extra = form.querySelector<HTMLElement>('#venue-extra')!
  const editor = bindContractFields(form, error, field => {
    if (extra.contains(field)) expand(more, extra, true)
  })
  let latest: PlanContract | null = null
  let submitting = false

  function expand(button: HTMLButtonElement, panel: HTMLElement, show: boolean) {
    panel.hidden = !show
    button.setAttribute('aria-expanded', String(show))
  }
  toggle.onclick = () => expand(toggle, form, form.hidden)
  more.onclick = () => expand(more, extra, extra.hidden)

  function fill(next: PlanContract | null, reset = false) {
    editor.fill(next, reset ? null : latest)
    latest = next
    summary.textContent = [
      next?.guarantee != null ? '보증 ' + display(next.guarantee) + '명' : '',
      next?.adultPrice != null ? '식대 ' + display(next.adultPrice) + '원' : '',
    ].filter(Boolean).join(' · ')
    if (!next) {
      expand(toggle, form, false)
      expand(more, extra, false)
    }
    editor.fields.disabled = !next || submitting
    discard.hidden = !next || !editor.dirty(next)
    submit.textContent = '계약 저장'
  }

  form.oninput = () => {
    discard.hidden = !latest || !editor.dirty(latest)
    submit.textContent = '계약 저장'
  }
  discard.onclick = () => fill(latest, true)
  form.onsubmit = async event => {
    event.preventDefault()
    if (!latest || submitting || submit.disabled) return
    const initial = latest
    const next = editor.read(initial)
    if (!next) return
    submitting = editor.fields.disabled = true
    submit.textContent = '저장 중…'
    try {
      const saved = await save(next)
      if (!latest) return
      if (saved) {
        // The admin's save callback may already have supplied a fresh snapshot.
        fill(latest === initial ? next : latest, true)
        submit.textContent = '저장됨'
      } else error.textContent = retry
    } catch (problem) {
      if (latest) error.textContent = problem instanceof Error ? problem.message : retry
    } finally {
      submitting = false
      editor.fields.disabled = !latest
      if (error.textContent) submit.textContent = '계약 저장'
    }
  }
  return { fill }
}
