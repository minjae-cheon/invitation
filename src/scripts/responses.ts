import { supabase, closedNotice } from '../lib/supabase'
import { keys, newKey, readResponse, saveResponse, temporaryKeys, type Saved } from '../lib/rsvp-guest'

const demo = !supabase
const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const openButton = document.querySelector<HTMLButtonElement>('[data-open="rsvp"]')!
const dialog = get<HTMLDialogElement>('response-dialog')
const heading = get('response-heading')
const loading = get('response-loading')
const list = get('response-list')
const items = get('response-items')
const back = get<HTMLButtonElement>('response-back')
const error = get('response-error')
const done = get('response-done')
const form = get<HTMLFormElement>('rsvp-form')
const message = get<HTMLTextAreaElement>('rsvp-message')
const details = get<HTMLFieldSetElement>('attendance-details')
const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!
const fields = (name: string) => form.elements.namedItem(name) as HTMLInputElement | RadioNodeList
let currentKey = ''
let version = 0
let loadingId = 0
let busy = false
let closed = ''

get('response-demo').hidden = !demo
get('response-privacy').hidden = demo

function syncButton() {
  openButton.disabled = !!closed || busy
  openButton.textContent = closed || (keys().length ? '응답 확인·수정하기' : '참석 여부 전하기')
}
syncButton()
window.addEventListener('storage', syncButton)
window.addEventListener('pageshow', syncButton)
void closedNotice('rsvp').then(notice => {
  closed = notice ?? ''
  syncButton()
})

function show(panel: HTMLElement | null, title: string) {
  for (const section of [loading, form, list, done]) section.hidden = section !== panel
  back.hidden = true
  error.textContent = ''
  heading.textContent = title
  dialog.scrollTop = 0
  heading.focus({ preventScroll: true })
}

function toggleDetails() {
  details.disabled = details.hidden = fields('attending').value === 'no'
}
function syncMessage() {
  get('message-count').textContent = String(message.value.length)
  submit.textContent = version ? '수정한 응답 보내기'
    : message.value.trim() ? '축하 인사와 함께 보내기' : '참석 여부 보내기'
}
form.addEventListener('change', toggleDetails)
message.addEventListener('input', syncMessage)

function compose(key: string, saved?: Saved) {
  form.reset()
  currentKey = key
  version = saved?.version ?? 0
  if (saved) {
    fields('name').value = saved.name
    fields('side').value = saved.side
    fields('attending').value = saved.attending ? 'yes' : 'no'
    if (saved.attending) {
      fields('guests').value = String(saved.guests)
      fields('meal').value = saved.meal ? 'yes' : 'no'
    }
    message.value = saved.message ?? ''
  }
  toggleDetails()
  syncMessage()
  show(form, saved ? '응답 수정하기' : '참석 여부와 축하 인사')
  back.hidden = !items.childElementCount
  back.textContent = '응답 목록으로'
}

function editButton(key: string, saved: Saved) {
  const button = document.createElement('button')
  button.type = 'button'
  button.dataset.edit = ''
  const label = document.createElement('span')
  label.textContent = saved.name + (saved.side === 'groom' ? ' · 신랑 측' : ' · 신부 측')
  const summary = document.createElement('small')
  summary.textContent = saved.attending
    ? '참석 ' + saved.guests + '명 · ' + (saved.meal ? '식사' : '식사 안 함') : '불참'
  label.append(summary)
  button.append(label)
  button.addEventListener('click', () => compose(key, saved))
  return button
}

async function load() {
  const request = ++loadingId
  items.replaceChildren()
  const refs = keys()
  if (!refs.length) return compose('')
  show(loading, '내 응답 확인')
  try {
    const records = await Promise.all(refs.map(key => readResponse(key)))
    if (request !== loadingId || !dialog.open) return
    // A pending key can be empty when the network failed before the first write.
    let unused = ''
    records.forEach((row, index) => {
      if (row === null) {
        unused = refs[index]
      } else if (row === 'excluded') {
        const info = document.createElement('p')
        info.className = 'help'
        info.textContent = '집계에서 제외된 응답이 있어요. 변경하려면 신랑·신부에게 문의해 주세요.'
        items.append(info)
      } else {
        items.append(editButton(refs[index], row))
      }
    })
    if (!items.childElementCount) return compose(unused)
    show(list, '내 응답 확인')
  } catch (cause) {
    if (request !== loadingId || !dialog.open) return
    show(null, '내 응답 확인')
    error.textContent = cause instanceof Error ? cause.message : '응답을 확인하지 못했어요.'
    back.textContent = '다시 확인하기'
    back.hidden = false
  }
}

back.addEventListener('click', load)
dialog.querySelector('[data-new]')!.addEventListener('click', () => compose(newKey()))
openButton.addEventListener('click', () => {
  if (busy || dialog.open) return
  dialog.showModal()
  void load()
})
dialog.addEventListener('close', () => {
  loadingId++
  items.replaceChildren()
  form.reset()
  currentKey = ''
})
dialog.querySelectorAll('[data-dismiss]').forEach(b => b.addEventListener('click', () => dialog.close()))
dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close() })

form.addEventListener('submit', async event => {
  event.preventDefault()
  if (busy || form.hidden) return
  const name = fields('name').value.trim()
  if (!name) {
    error.textContent = '이름을 입력해 주세요.'
    return
  }
  // If another tab submitted while the first form was open, reuse its key.
  // Version zero cannot overwrite a response, even when two submits race.
  if (!currentKey) currentKey = keys()[0] ?? newKey()
  const attending = fields('attending').value === 'yes'
  const note = message.value.trim()
  busy = form.inert = submit.disabled = true
  syncButton()
  submit.textContent = '보내는 중…'
  error.textContent = ''
  try {
    await saveResponse(currentKey, {
      name, side: fields('side').value === 'bride' ? 'bride' : 'groom', attending,
      guests: attending ? Number(fields('guests').value) : 0,
      meal: attending && fields('meal').value === 'yes',
      message: note || null,
    }, version)
    if (!dialog.open) return
    form.reset()
    show(done, demo ? '미리보기 완료' : '감사합니다')
    get('response-result').textContent = demo ? '실제로 전송되지 않았어요.' : version
      ? '응답을 수정했어요.' : note ? '참석 여부와 축하 인사를 잘 전달했어요.' : '참석 여부를 잘 전달했어요.'
    get('response-help').textContent = demo ? '이 탭에서 응답 수정과 추가를 연습할 수 있어요.'
      : temporaryKeys() ? '브라우저 저장이 제한돼 있어 창을 닫으면 수정하지 못할 수 있어요.'
      : '접수 기간에는 이 브라우저에서 응답을 수정하거나 다른 분의 응답을 추가할 수 있어요.'
  } catch (cause) {
    if (!dialog.open) return
    error.textContent = cause instanceof Error ? cause.message : '전송하지 못했어요. 다시 시도해 주세요.'
    back.hidden = !keys().length
    back.textContent = '응답 다시 확인하기'
    error.scrollIntoView({ block: 'nearest' })
  } finally {
    busy = form.inert = submit.disabled = false
    syncButton()
    syncMessage()
  }
})
