import { demo, type PlanSnapshot } from '../lib/rsvp-admin'
import { planTotals, type WeddingPlan } from '../lib/wedding-plan'

const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const modal = el<HTMLDialogElement>('plan-dialog')
const file = el<HTMLInputElement>('plan-file')
const link = el<HTMLInputElement>('plan-url')
const form = el<HTMLFormElement>('plan-link')
const apply = el<HTMLButtonElement>('plan-apply')
const cancel = el<HTMLButtonElement>('plan-cancel')
const close = el<HTMLButtonElement>('plan-close')
const feedback = el('plan-error')
let preview: WeddingPlan | null | undefined
let request: AbortController | undefined
let saving = false
const approve = el<HTMLInputElement>('plan-approve')
// The shared sheet ID stays out of the public bundle, server requests to Pages and saved bookmarks.
let transfer: string | undefined
export function captureTransfer() {
  const id = location.hash.match(/^#plan[?]sheet=([A-Za-z0-9_-]{15,120})$/)?.[1]
  if (!id) return false
  history.replaceState(null, '', '#plan')
  if (document.querySelector('dialog[open]')) return false
  transfer = id
  return true
}
captureTransfer()

// Send only the spreadsheet ID to Google. Never persist the URL, request
// credentials, load a script from the sheet, or use a third-party proxy.
async function fetchFile(value: string, signal: AbortSignal) {
  const url = new URL(value)
  const id = url.pathname.match(/^\/spreadsheets\/(?:u\/\d+\/)?d\/([A-Za-z0-9_-]+)(?:\/|$)/)?.[1]
  if (url.origin !== 'https://docs.google.com' || !id) throw new Error('구글 스프레드시트의 공유 링크를 확인해 주세요.')
  try {
    const response = await fetch('https://docs.google.com/spreadsheets/d/' + id + '/export?format=xlsx', {
      credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal,
    })
    if (!response.ok || response.headers.get('Content-Type')?.includes('text/html')) throw new Error()
    const data = await response.blob()
    return new File([data], 'sheet.xlsx')
  } catch {
    throw new Error('링크로 읽을 수 없어요. 공유 설정은 그대로 두고 .xlsx 파일을 선택해 주세요.')
  }
}

function clear() {
  request?.abort()
  request = undefined
  preview = undefined
  link.value = file.value = ''
  apply.disabled = true
  approve.checked = false
  el('plan-replace').hidden = true
  el('plan-input').hidden = false
  el('plan-preview').hidden = true
  for (const id of ['plan-error', 'plan-preview-count', 'plan-preview-diff', 'plan-disclosure']) el(id).textContent = ''
}

export function closeSource() {
  transfer = undefined
  modal.close()
  clear()
}

export function sourceError(message: string) {
  if (!modal.open) return false
  feedback.textContent = message
  return true
}

export function setupSource(current: () => PlanSnapshot | null, commit: (plan: WeddingPlan | null) => Promise<void>) {
  function open(remove: boolean) {
    if (!current()) return
    clear()
    el('plan-title').textContent = remove ? '저장한 하객 명단 삭제' : '기존 시트 이관'
    apply.textContent = remove ? '명단 삭제' : demo ? '이 화면에 적용' : '하객 명단 저장'
    if (remove) {
      preview = null
      el('plan-input').hidden = true
      el('plan-preview').hidden = false
      el('plan-preview-count').textContent = '두 관리자에게 보이는 명단과 정산 내역을 지울까요?'
      el('plan-disclosure').textContent = '하객 명단과 함께 웨딩홀 계약 정보도 삭제돼요. 예식 일시, 담당자 연락처와 정산 금액이 포함돼요. 계약서 파일, 구글 시트 원본, 모바일 청첩장 응답은 그대로 남아요.'
      apply.disabled = false
    }
    modal.showModal()
    modal.scrollTop = 0
    if (remove) cancel.focus()
  }
  async function load(source: File | string) {
    clear()
    const task = new AbortController()
    request = task
    feedback.textContent = '시트의 명단과 계약 정보를 읽고 있어요…'
    const timer = window.setTimeout(() => task.abort(), 30000)
    try {
      const input = typeof source === 'string' ? await fetchFile(source, task.signal) : source
      const { readPlan } = await import('../lib/plan-import')
      const plan = await readPlan(input)
      if (task.signal.aborted || !modal.open) return
      const before = current()?.plan
      const data = planTotals(plan.rows)
      const groom = plan.rows.filter(r => r.side === 'groom' && r.name).length
      el('plan-preview-count').textContent = '신랑 측 ' + groom + '그룹 · 신부 측 ' + (data.groups - groom) + '그룹 · 총 ' + data.people + '명'
      el('plan-preview-diff').textContent = (before ? '기존 ' + planTotals(before.rows).groups + '개 그룹을 교체해요. ' : '') +
        (data.incomplete ? '입력이 덜 된 ' + data.incomplete + '건은 예상에서 빠져요. ' : '') + '모바일 청첩장 응답은 유지돼요.'
      el('plan-disclosure').textContent = demo
        ? '이 화면에서만 명단과 비용을 확인해요. 가상 응답은 숨기고 이 탭에서 보낸 응답만 비교해요. 새로고침하면 초기화돼요.'
        : '하객명, 초대·참석 정보, 축의금과 계약 금액이 관리자 전용 DB에 저장돼요. 원본 파일과 링크, 시트의 비고·연락처는 가져오지 않아요. 계약 정보에 직접 적은 연락처는 유지돼요.'
      feedback.textContent = ''
      preview = plan
      el('plan-replace').hidden = demo || !before
      apply.disabled = !el('plan-replace').hidden
      if (apply.disabled) apply.textContent = '명단과 계약 정보 교체'
      el('plan-input').hidden = true
      el('plan-preview').hidden = false
      cancel.focus()
    } catch (error) {
      if (request === task) feedback.textContent = error instanceof Error ? error.message : '파일을 읽지 못했어요.'
    } finally {
      clearTimeout(timer)
      if (request === task && task.signal.aborted) feedback.textContent = '시트를 읽는 시간이 길어졌어요. 엑셀 파일을 선택해 주세요.'
    }
  }
  el('plan-open').onclick = () => open(false)
  el('plan-remove').onclick = () => open(true)
  file.onchange = () => { if (file.files?.[0]) void load(file.files[0]) }
  form.onsubmit = e => { e.preventDefault(); void load(link.value.trim()) }
  cancel.onclick = close.onclick = closeSource
  modal.oncancel = event => { if (saving) event.preventDefault() }
  modal.onclose = () => { if (!modal.open) clear() }
  approve.onchange = () => { apply.disabled = !approve.checked }
  apply.onclick = async () => {
    if (preview === undefined || saving || (!el('plan-replace').hidden && !approve.checked)) return
    saving = close.disabled = cancel.disabled = apply.disabled = true
    feedback.textContent = ''
    try { await commit(preview) } finally {
      saving = close.disabled = cancel.disabled = false
      apply.disabled = preview === undefined || (!el('plan-replace').hidden && !approve.checked)
    }
  }
  // Only show a preview for an empty plan. Saving always needs a separate action.
  return () => {
    const id = transfer
    transfer = undefined
    if (!id || demo || !current()) return
    if (current()?.plan) return '이미 저장된 명단과 계약 정보가 있어 그대로 열었어요.'
    open(false)
    void load('https://docs.google.com/spreadsheets/d/' + id + '/edit')
  }
}
