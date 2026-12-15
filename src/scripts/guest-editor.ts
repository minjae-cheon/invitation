import { guestFromForm, newGuest, percent, withoutInvitation, type GuestList } from '../lib/plan-edit'
import { bindAmounts } from './amount-inputs'
import { hasActual, normalizeName, type PlanRow, type PlanSide } from '../lib/wedding-plan'

type Change = (selected: PlanRow | null, next: PlanRow | null, list: GuestList) => Promise<boolean>
const categories = ['가족', '친척', '부모님 지인', '친구', '직장', '기타']

export function setupGuestEditor(save: Change) {
  const dialog = document.querySelector<HTMLDialogElement>('#guest-dialog')!
  const el = <T extends HTMLElement = HTMLElement>(key: string) => dialog.querySelector<T>('#guest-' + key)!
  const form = el<HTMLFormElement>('form')
  const field = (key: keyof PlanRow) => form.elements.namedItem(key) as HTMLInputElement | HTMLSelectElement
  bindAmounts(el('settlement'))
  const error = el('error')
  const submit = el<HTMLButtonElement>('save')
  const confirmation = el('confirmation')
  const invitation = field('invitation')
  let selection: { row: PlanRow | null; draft: PlanRow; list: GuestList } | null = null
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
    el('linked').textContent = el('question').textContent = error.textContent = ''
    busy(false)
  }
  function confirmDelete(remove: boolean) {
    el('actions').hidden = remove
    confirmation.hidden = !remove
    error.textContent = ''
    if (remove) {
      const row = selection?.row
      el('question').textContent = (row?.name || '선택한 그룹') + (selection?.list === 'actual'
        ? '의 당일 참석·식사·축의금 기록을 지울까요? 예상 명단과 응답은 유지돼요.'
        : '을 예상 명단에서 뺄까요? 청첩장 응답과 당일 기록은 유지돼요.')
      el('keep').focus()
    }
  }
  function update() {
    const name = normalizeName(field('name').value)
    el('duplicate').hidden = !name || !others.has(field('side').value + '/' + name)
    dialog.querySelector<HTMLElement>('.copies')!.hidden = invitation.value !== '실물'
  }

  function blank(side: PlanSide, list: GuestList) {
    const row = newGuest(side)
    return list === 'actual' ? { ...withoutInvitation(row), actual: '참석' } : row
  }

  function open(rows: PlanRow[], row: PlanRow | null, side: PlanSide, list: GuestList) {
    const actual = list === 'actual'
    const draft = row ?? blank(side, list)
    const linked = !!(actual && row && !row.actualOnly && row.name)
    const recorded = row && hasActual(row)
    selection = { row, draft, list }
    el('title').textContent = actual ? recorded ? '당일 기록 편집' : row ? '당일 기록' : '하객 추가'
      : row ? '예상 하객 편집' : '예상 하객 추가'
    el('identity').hidden = linked
    el('forecast').hidden = actual
    el('settlement').hidden = !actual
    el('linked').hidden = !linked && !(!actual && recorded)
    el('linked').textContent = linked ? [draft.name, draft.side === 'groom' ? '신랑 측' : '신부 측', draft.category].filter(Boolean).join(' · ')
      : '이름·구분·분류를 수정하면 연결된 당일 기록에도 반영돼요.'
    submit.textContent = !row ? '하객 추가' : actual ? '기록 저장' : '변경 저장'
    el('confirm').textContent = actual ? '기록 삭제' : '명단에서 삭제'
    el('delete').hidden = actual ? !recorded : !row
    el('continue').hidden = !!row
    confirmDelete(false)
    others = new Set(rows.filter(r => r !== row).map(r => r.side + '/' + normalizeName(r.name)))
    const choices = new Set([...categories, ...rows.map(r => r.category).filter(Boolean)])
    el('categories').replaceChildren(...Array.from(choices, c => new Option(c,c)))
    for (const input of form.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input,select')) {
      const key = input.name as keyof PlanRow
      const value = key === 'probability' ? percent(draft.probability) : String(draft[key] ?? '')
      if (input instanceof HTMLSelectElement && ![...input.options].some(o => o.value === value)) {
        // Keep imported rates between presets without rounding the stored value.
        const rate = key === 'probability'
        const extra = new Option(rate ? value + '%' : value, value)
        extra.dataset.extra = ''
        const below = rate && [...input.options].find(o => o.value !== '' && Number(o.value) < Number(value))
        input.add(extra, below || null)
      }
      input.value = value
    }
    if (actual && !recorded) field('actual').value = '참석'
    update()
    dialog.showModal()
    dialog.scrollTop = 0

  }

  async function commit(remove: boolean, keepAdding = false) {
    const current = selection
    if (!current || submit.disabled) return
    error.textContent = ''
    try {
      const next = remove ? null : guestFromForm(current.draft, new FormData(form), current.list)
      busy(true)
      const saved = await save(current.row, next, current.list)
      if (selection !== current) return
      if (saved && next && keepAdding) {
        busy(false)
        others.add(next.side + '/' + normalizeName(next.name))
        const draft = blank(next.side, current.list)
        selection = { row: null, draft, list: current.list }
        form.reset()
        field('side').value = next.side
        field('category').value = next.category
        field('adults').value = String(draft.adults ?? '')
        field('children').value = String(draft.children ?? '')
        field('actual').value = draft.actual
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
