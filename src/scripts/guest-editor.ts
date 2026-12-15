import { guestFromForm, newGuest, percent } from '../lib/plan-edit'
import { normalizeName, type PlanRow, type PlanSide } from '../lib/wedding-plan'

type Change = (selected: PlanRow | null, next: PlanRow | null) => Promise<boolean>
const categories = ['가족', '친척', '부모님 지인', '친구', '직장', '기타']

export function setupGuestEditor(save: Change) {
  const dialog = document.querySelector<HTMLDialogElement>('#guest-dialog')!
  const el = <T extends HTMLElement = HTMLElement>(key: string) => dialog.querySelector<T>('#guest-' + key)!
  const form = el<HTMLFormElement>('form')
  const field = (key: keyof PlanRow) => form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement
  const settlement = el<HTMLDetailsElement>('settlement')
  const error = el('error')
  const submit = el<HTMLButtonElement>('save')
  const confirmation = el('confirmation')
  const invitation = field('invitation')
  let selection: { row: PlanRow | null; draft: PlanRow } | null = null
  let others = new Set<string>()

  function busy(value: boolean) {
    form.querySelector('fieldset')!.disabled = value
    form.querySelectorAll('button').forEach(b => { b.disabled = value })
  }
  function clear() {
    selection = null
    others.clear()
    dialog.close()
    form.reset()
    el('categories').replaceChildren()
    dialog.querySelectorAll('[data-extra]').forEach(o => o.remove())
    el('question').textContent = error.textContent = ''
    busy(false)
  }
  function confirmDelete(remove: boolean) {
    el('actions').hidden = remove
    confirmation.hidden = !remove
    error.textContent = ''
    if (remove) {
      el('question').textContent = (selection?.row?.name || '선택한 그룹') + '의 명단과 정산 기록을 삭제할까요? 모바일 청첩장 응답은 남아요.'
      el('keep').focus()
    }
  }
  function update() {
    const name = normalizeName(field('name').value)
    el('duplicate').hidden = !name || !others.has(field('side').value + '/' + name)
    dialog.querySelector<HTMLElement>('.copies')!.hidden = invitation.value !== '실물'
  }

  function open(rows: PlanRow[], row: PlanRow | null, side: PlanSide, showCosts: boolean) {
    const draft = row ?? newGuest(side)
    selection = { row, draft }
    el('title').textContent = row ? '하객 편집' : '하객 추가'
    submit.textContent = row ? '변경 저장' : '하객 추가'
    el('delete').hidden = !row
    el('continue').hidden = !!row
    confirmDelete(false)
    others = new Set(rows.filter(r => r !== row).map(r => r.side + '/' + normalizeName(r.name)))
    const choices = new Set([...categories, ...rows.map(r => r.category).filter(Boolean)])
    el('categories').replaceChildren(...Array.from(choices, c => new Option(c,c)))
    for (const input of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')) {
      const key = input.name as keyof PlanRow
      const value = key === 'probability' ? percent(draft.probability) : String(draft[key] ?? '')
      if (input instanceof HTMLSelectElement && ![...input.options].some(o => o.value === value)) {
        const extra = new Option(value, value)
        extra.dataset.extra = ''
        input.add(extra)
      }
      input.value = value
    }
    settlement.open = showCosts || !!draft.actual || draft.gift !== null || draft.actualAdults !== null || draft.actualChildren !== null
    update()
    dialog.showModal()
    dialog.scrollTop = 0
    if (showCosts && row) settlement.scrollIntoView({ block: 'nearest' })
  }

  async function commit(remove: boolean, keepAdding = false) {
    const current = selection
    if (!current || submit.disabled) return
    error.textContent = ''
    try {
      const next = remove ? null : guestFromForm(current.draft, new FormData(form))
      busy(true)
      const saved = await save(current.row, next)
      if (selection !== current) return
      if (saved && next && keepAdding) {
        busy(false)
        others.add(next.side + '/' + normalizeName(next.name))
        const draft = newGuest(next.side)
        selection = { row: null, draft }
        form.reset()
        field('side').value = next.side
        field('category').value = next.category
        field('adults').value = String(draft.adults)
        field('children').value = String(draft.children)
        update()
        field('name').focus()
        dialog.scrollTop = 0
      } else if (saved) clear()
      else error.textContent = '잠시 후 다시 시도해 주세요.'
    } catch (problem) {
      if (selection === current) error.textContent = problem instanceof Error ? problem.message : '저장하지 못했어요.'
    } finally {
      if (selection === current) busy(false)
    }
  }
  form.oninput = () => {
    confirmDelete(false)
    update()
  }
  form.onsubmit = event => {
    event.preventDefault()
    if (confirmation.hidden) void commit(false, event.submitter === el('continue'))
  }
  el('close').onclick = el('cancel').onclick = clear
  el('delete').onclick = () => confirmDelete(true)
  el('keep').onclick = () => confirmDelete(false)
  el('confirm').onclick = () => { void commit(true) }
  dialog.oncancel = event => { if (submit.disabled) event.preventDefault() }
  dialog.onclose = () => { if (!dialog.open && selection) clear() }
  return { open, clear }
}
